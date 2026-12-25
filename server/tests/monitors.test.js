import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import request from 'supertest';
import app from '../src/app.js';
import { Check } from '../src/models/Check.js';
import { Monitor } from '../src/models/Monitor.js';
import { startTestDatabase, stopTestDatabase } from './helpers/testDatabase.js';

const MISSING_ID = '507f1f77bcf86cd799439011';
// A public IP address, so creating a monitor needs no real DNS lookup.
const validMonitor = { name: 'Products API', url: 'http://8.8.8.8/products' };

before(startTestDatabase);
after(stopTestDatabase);
afterEach(() => Promise.all([Monitor.deleteMany(), Check.deleteMany()]));

const post = (body) => request(app).post('/api/monitors').send(body);

test('creates a monitor with default values', async () => {
  const res = await post(validMonitor);

  assert.equal(res.status, 201);
  assert.equal(res.body.name, 'Products API');
  assert.equal(res.body.intervalMinutes, 5);
  assert.equal(res.body.isActive, true);
  assert.equal(res.body.status, 'pending');
  assert.equal(res.body.baselineSchema, null);
  assert.deepEqual(res.body.currentChanges, []);
  assert.equal(await Monitor.countDocuments(), 1);
});

test('reports every invalid field at once', async () => {
  const res = await post({ name: '  ', intervalMinutes: 0 });

  assert.equal(res.status, 400);
  assert.equal(res.body.error.message, 'Validation failed');
  assert.deepEqual(Object.keys(res.body.error.details).sort(), ['intervalMinutes', 'name', 'url']);
  assert.equal(await Monitor.countDocuments(), 0);
});

for (const [label, body] of [
  ['a fractional interval', { ...validMonitor, intervalMinutes: 1.5 }],
  ['an interval sent as text', { ...validMonitor, intervalMinutes: '5' }],
  ['a name over 100 characters', { ...validMonitor, name: 'a'.repeat(101) }],
  ['a field the client may not set', { ...validMonitor, status: 'healthy' }],
  ['a private URL', { ...validMonitor, url: 'http://192.168.1.1' }],
  ['a body that is an array', [validMonitor]],
]) {
  test(`create rejects ${label}`, async () => {
    const res = await post(body);
    assert.equal(res.status, 400);
    assert.ok(res.body.error.message);
  });
}

test('create rejects a missing body', async () => {
  const res = await request(app).post('/api/monitors');
  assert.equal(res.status, 400);
});

test('lists newest first, without the baseline structure', async () => {
  await post({ ...validMonitor, name: 'First' });
  await post({ ...validMonitor, name: 'Second' });
  const res = await request(app).get('/api/monitors');

  assert.equal(res.status, 200);
  assert.deepEqual(res.body.map((monitor) => monitor.name), ['Second', 'First']);
  assert.ok(!('baselineSchema' in res.body[0]));
});

test('searches name and URL as plain text and filters by status', async () => {
  await Monitor.create([
    { name: 'Orders', url: 'http://8.8.8.8/a', status: 'healthy' },
    { name: 'Users', url: 'http://8.8.8.8/orders', status: 'error' },
    { name: 'Other', url: 'http://8.8.8.8/b', status: 'healthy' },
  ]);
  const names = async (query) => {
    const res = await request(app).get('/api/monitors').query(query);
    return res.body.map((monitor) => monitor.name).sort();
  };

  assert.deepEqual(await names({ search: 'ORDERS' }), ['Orders', 'Users']);
  assert.deepEqual(await names({ status: 'healthy' }), ['Orders', 'Other']);
  assert.deepEqual(await names({ search: 'orders', status: 'error' }), ['Users']);
  assert.deepEqual(await names({ search: '.*' }), []);
});

test('rejects an unknown status filter', async () => {
  const res = await request(app).get('/api/monitors?status=broken');
  assert.equal(res.status, 400);
});

test('gets one monitor', async () => {
  const created = await post(validMonitor);
  const res = await request(app).get(`/api/monitors/${created.body._id}`);

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, created.body);
});

test('updates name, interval and isActive', async () => {
  const { body } = await post(validMonitor);
  const update = { name: 'Renamed', intervalMinutes: 10, isActive: false };
  const res = await request(app).patch(`/api/monitors/${body._id}`).send(update);

  assert.equal(res.status, 200);
  assert.equal(res.body.name, 'Renamed');
  assert.equal(res.body.intervalMinutes, 10);
  assert.equal(res.body.isActive, false);
});

test('update rejects other fields and empty updates', async () => {
  const { body } = await post(validMonitor);
  const patch = (update) => request(app).patch(`/api/monitors/${body._id}`).send(update);

  assert.equal((await patch({ url: 'http://8.8.4.4' })).status, 400);
  assert.equal((await patch({ name: 'New', status: 'healthy' })).status, 400);
  assert.equal((await patch({})).status, 400);
  assert.equal((await Monitor.findById(body._id)).name, 'Products API');
});

test('delete removes the monitor and only its own checks', async () => {
  const { body } = await post(validMonitor);
  await Check.create([
    { monitorId: body._id, result: 'healthy' },
    { monitorId: MISSING_ID, result: 'healthy' },
  ]);
  const res = await request(app).delete(`/api/monitors/${body._id}`);

  assert.equal(res.status, 204);
  assert.equal(await Monitor.countDocuments(), 0);
  assert.equal(await Check.countDocuments({ monitorId: body._id }), 0);
  assert.equal(await Check.countDocuments(), 1);
});

for (const method of ['get', 'patch', 'delete']) {
  test(`${method.toUpperCase()} returns 400 for a bad ID and 404 for a missing monitor`, async () => {
    const send = (id) => request(app)[method](`/api/monitors/${id}`).send({ name: 'x' });

    assert.equal((await send('not-an-id')).status, 400);
    assert.equal((await send(MISSING_ID)).status, 404);
  });
}

test('stats count monitors by status, including zeros', async () => {
  await Monitor.create([
    { ...validMonitor, status: 'healthy' },
    { ...validMonitor, status: 'healthy' },
    { ...validMonitor, status: 'error' },
  ]);
  const res = await request(app).get('/api/stats');

  assert.deepEqual(res.body, {
    total: 3, pending: 0, healthy: 2, safe_drift: 0, breaking_drift: 0, error: 1,
  });
});

test('checks have an index on monitorId and checkedAt', async () => {
  await Check.init();
  const indexes = await Check.collection.indexes();
  assert.ok(indexes.some(({ key }) => key.monitorId === 1 && key.checkedAt === -1));
});
