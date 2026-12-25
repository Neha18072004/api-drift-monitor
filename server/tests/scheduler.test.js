import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { Check } from '../src/models/Check.js';
import { Monitor } from '../src/models/Monitor.js';
import { runCheck } from '../src/services/checkService.js';
import { isDue, runDueChecks } from '../src/services/scheduler.js';
import { startFakeApi } from './helpers/fakeApi.js';
import { startTestDatabase, stopTestDatabase } from './helpers/testDatabase.js';

const now = new Date('2026-01-01T12:00:00Z');
const minutesAgo = (minutes) => new Date(now - minutes * 60_000);

let api;
before(async () => {
  process.env.ALLOW_LOCAL_URLS = 'true';
  api = await startFakeApi();
  await startTestDatabase();
});
after(async () => {
  await api.stop();
  await stopTestDatabase();
});
afterEach(() => Promise.all([Monitor.deleteMany(), Check.deleteMany()]));

test('isDue compares the last check with the interval', () => {
  assert.equal(isDue({ lastCheckedAt: null, intervalMinutes: 5 }, now), true);
  assert.equal(isDue({ lastCheckedAt: minutesAgo(5), intervalMinutes: 5 }, now), true);
  assert.equal(isDue({ lastCheckedAt: minutesAgo(4), intervalMinutes: 5 }, now), false);
});

test('checks only monitors that are active and due', async () => {
  api.respondWith({ id: 1 });
  await Monitor.create([
    { name: 'new', url: api.url },
    { name: 'due', url: api.url, lastCheckedAt: minutesAgo(6) },
    { name: 'recent', url: api.url, lastCheckedAt: minutesAgo(1) },
    { name: 'paused', url: api.url, isActive: false },
  ]);

  await runDueChecks(now);

  const checked = await Monitor.find({ status: 'healthy' }).sort('name');
  assert.deepEqual(checked.map((monitor) => monitor.name), ['due', 'new']);
  assert.equal(await Check.countDocuments(), 2);
});

test('a failing API or an unexpected exception does not stop other monitors', async (t) => {
  t.mock.method(console, 'error', () => {});
  api.respondWith({ id: 1 });
  const [crashing] = await Monitor.create([
    { name: 'crashes', url: api.url },
    { name: 'bad url', url: 'http://[invalid' },
    { name: 'works', url: api.url },
  ]);
  const findById = Monitor.findById.bind(Monitor);
  t.mock.method(Monitor, 'findById', (id) => {
    if (String(id) === crashing.id) throw new Error('unexpected');
    return findById(id);
  });

  await runDueChecks(now);

  const statuses = Object.fromEntries((await Monitor.find()).map((m) => [m.name, m.status]));
  assert.deepEqual(statuses, { crashes: 'pending', 'bad url': 'error', works: 'healthy' });
  assert.equal(console.error.mock.callCount(), 1);
});

test('skips a monitor whose check is still running', async () => {
  let release;
  const arrived = new Promise((resolve) => {
    api.handler = (req, res) => {
      release = () => res.end('{}');
      resolve();
    };
  });
  const monitor = await Monitor.create({ name: 'slow', url: api.url });
  const running = runCheck(monitor.id);
  await arrived;

  await runDueChecks(now);
  release();
  await running;

  assert.equal(await Check.countDocuments(), 1);
});
