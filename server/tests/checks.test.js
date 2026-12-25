import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import request from 'supertest';
import app from '../src/app.js';
import { Check } from '../src/models/Check.js';
import { Monitor } from '../src/models/Monitor.js';
import { MAX_STORED_CHANGES } from '../src/services/checkService.js';
import { MAX_DEPTH } from '../src/services/inferSchema.js';
import { startFakeApi } from './helpers/fakeApi.js';
import { startTestDatabase, stopTestDatabase } from './helpers/testDatabase.js';

const MISSING_ID = '507f1f77bcf86cd799439011';
const ORIGINAL = { products: [{ id: 1, price: 5 }] };
const SAFE = { products: [{ id: 1, price: 5, rating: 4 }] };
const BREAKING = { products: [{ id: '1', cost: 5 }] };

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

async function createMonitor() {
  const res = await request(app).post('/api/monitors').send({ name: 'Products', url: api.url });
  assert.equal(res.status, 201);
  return res.body._id;
}
const check = (id) => request(app).post(`/api/monitors/${id}/check`);
const accept = (id) => request(app).post(`/api/monitors/${id}/accept-baseline`);
const history = (id, query = {}) => request(app).get(`/api/monitors/${id}/checks`).query(query);

// Makes the fake API hold its response, and waits until the request has reached it.
function holdNextResponse() {
  let release;
  const arrived = new Promise((resolve) => {
    api.handler = (req, res) => {
      release = () => res.end(JSON.stringify(ORIGINAL));
      resolve();
    };
  });
  return { arrived, release: () => release() };
}

test('full flow: baseline, healthy, safe, breaking, accept baseline, healthy', async () => {
  const id = await createMonitor();

  api.respondWith(ORIGINAL);
  const first = await check(id);
  assert.equal(first.status, 200);
  assert.equal(first.body.monitor.status, 'healthy');
  assert.equal(first.body.monitor.baselineSchema.properties[0].name, 'products');
  const originalBaseline = first.body.monitor.baselineSchema;

  api.respondWith({ products: [{ id: 2, price: 99 }] });
  assert.equal((await check(id)).body.monitor.status, 'healthy');

  api.respondWith(SAFE);
  const safe = await check(id);
  assert.equal(safe.body.monitor.status, 'safe_drift');
  assert.deepEqual(safe.body.monitor.currentChanges, [
    { path: 'products[].rating', kind: 'field_added', severity: 'SAFE', before: null, after: 'number' },
  ]);

  api.respondWith(BREAKING);
  const breaking = await check(id);
  assert.equal(breaking.body.monitor.status, 'breaking_drift');
  assert.deepEqual(
    breaking.body.monitor.currentChanges.map((c) => [c.path, c.kind, c.severity]),
    [
      ['products[].id', 'type_changed', 'BREAKING'],
      ['products[].price', 'field_removed', 'BREAKING'],
      ['products[].cost', 'field_added', 'SAFE'],
    ],
  );
  assert.deepEqual(breaking.body.monitor.baselineSchema, originalBaseline);

  const accepted = await accept(id);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.body.monitor.status, 'healthy');
  assert.deepEqual(accepted.body.monitor.currentChanges, []);
  assert.notDeepEqual(accepted.body.monitor.baselineSchema, originalBaseline);

  assert.equal((await check(id)).body.monitor.status, 'healthy');

  const { body } = await history(id);
  assert.deepEqual(
    body.checks.map((item) => item.result),
    ['healthy', 'healthy', 'breaking_drift', 'safe_drift', 'healthy', 'healthy'],
  );
});

test('an API error keeps the baseline and known changes, and is not drift', async () => {
  const id = await createMonitor();
  api.respondWith(ORIGINAL);
  await check(id);
  api.respondWith(BREAKING);
  const before = (await check(id)).body.monitor;

  api.respondWith({ message: 'down' }, 500);
  const res = await check(id);

  assert.equal(res.status, 200);
  assert.equal(res.body.monitor.status, 'error');
  assert.equal(res.body.monitor.lastError, 'API returned HTTP 500');
  assert.deepEqual(res.body.monitor.baselineSchema, before.baselineSchema);
  assert.deepEqual(res.body.monitor.currentChanges, before.currentChanges);
  assert.equal(res.body.check.result, 'error');
  assert.equal(res.body.check.httpStatus, 500);
  assert.deepEqual(res.body.check.changes, []);
});

test('the next successful check clears the error', async () => {
  const id = await createMonitor();
  api.respondWith('not json');
  const failed = await check(id);
  assert.equal(failed.body.monitor.status, 'error');
  assert.equal(failed.body.monitor.baselineSchema, null);

  api.respondWith(ORIGINAL);
  const { monitor } = (await check(id)).body;
  assert.equal(monitor.status, 'healthy');
  assert.equal(monitor.lastError, null);
  assert.ok(monitor.baselineSchema);
});

test('accept baseline returns 502 and keeps the baseline when the API fails', async () => {
  const id = await createMonitor();
  api.respondWith(ORIGINAL);
  const { baselineSchema } = (await check(id)).body.monitor;

  api.respondWith({}, 503);
  const res = await accept(id);

  assert.equal(res.status, 502);
  assert.deepEqual(res.body.error.details, { reason: 'API returned HTTP 503' });
  assert.deepEqual((await Monitor.findById(id)).baselineSchema, baselineSchema);
});

test('returns 409 while a check is running, then allows checks again', async () => {
  const id = await createMonitor();
  const held = holdNextResponse();
  const running = check(id).then((res) => res);
  await held.arrived;

  const second = await check(id);
  assert.equal(second.status, 409);
  assert.equal(second.body.error.message, 'A check is already running for this monitor');
  assert.equal((await accept(id)).status, 409);
  assert.equal((await check(id.toUpperCase())).status, 409);

  held.release();
  assert.equal((await running).status, 200);
  assert.equal(await Check.countDocuments(), 1);

  api.respondWith(ORIGINAL);
  assert.equal((await check(id)).status, 200);
});

test('an edit made during a check is kept', async () => {
  const id = await createMonitor();
  const held = holdNextResponse();
  const running = check(id).then((res) => res);
  await held.arrived;

  await request(app).patch(`/api/monitors/${id}`).send({ name: 'Renamed', isActive: false });
  held.release();
  const { monitor } = (await running).body;

  assert.equal(monitor.name, 'Renamed');
  assert.equal(monitor.isActive, false);
  assert.equal(monitor.status, 'healthy');
});

test('deleting a monitor during a check leaves no check behind', async () => {
  const id = await createMonitor();
  const held = holdNextResponse();
  const running = check(id).then((res) => res);
  await held.arrived;

  await request(app).delete(`/api/monitors/${id}`);
  held.release();

  assert.equal((await running).status, 404);
  assert.equal(await Check.countDocuments(), 0);
});

test('stores at most the maximum number of changes, breaking ones first', async () => {
  const id = await createMonitor();
  api.respondWith({ old: 1 });
  await check(id);

  const manyFields = Array.from({ length: MAX_STORED_CHANGES + 50 }, (_, i) => [`field${i}`, 1]);
  api.respondWith(Object.fromEntries(manyFields));
  const { monitor } = (await check(id)).body;

  assert.equal(monitor.status, 'breaking_drift');
  assert.equal(monitor.currentChanges.length, MAX_STORED_CHANGES);
  assert.equal(monitor.currentChanges[0].path, 'old');
});

test('MongoDB can store the deepest baseline that inferSchema allows', async () => {
  const id = await createMonitor();
  let response = 1;
  for (let level = 1; level < MAX_DEPTH; level += 1) response = { child: response };
  api.respondWith(response);

  assert.equal((await check(id)).body.monitor.status, 'healthy');
});

test('MongoDB can store the baseline of a response close to 1 MB', async () => {
  const id = await createMonitor();
  const fields = Array.from({ length: 100_000 }, (_, i) => [i.toString(36), 1]);
  api.respondWith(Object.fromEntries(fields));

  assert.equal((await check(id)).body.monitor.status, 'healthy');
});

test('history is paginated, newest first', async () => {
  const id = await createMonitor();
  const checks = Array.from({ length: 5 }, (_, i) => ({
    monitorId: id,
    result: 'healthy',
    checkedAt: new Date(Date.now() - (5 - i) * 60_000), // recent, so the TTL index keeps them
    responseTimeMs: i + 1,
  }));
  await Check.create([...checks, { monitorId: MISSING_ID, result: 'healthy' }]);

  const { body } = await history(id, { page: 2, limit: 2 });

  assert.deepEqual(body.checks.map((item) => item.responseTimeMs), [3, 2]);
  assert.deepEqual([body.page, body.limit, body.total, body.totalPages], [2, 2, 5, 3]);
});

test('history rejects invalid paging and caps the limit', async () => {
  const id = await createMonitor();

  assert.equal((await history(id, { page: 0 })).status, 400);
  assert.equal((await history(id, { limit: 'abc' })).status, 400);
  assert.equal((await history(id, { limit: 5000 })).body.limit, 100);
});

test('check routes return 400 for a bad ID and 404 for a missing monitor', async () => {
  for (const send of [check, accept, history]) {
    assert.equal((await send('not-an-id')).status, 400);
    assert.equal((await send(MISSING_ID)).status, 404);
  }
});
