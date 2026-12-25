import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import request from 'supertest';
import app from '../src/app.js';
import { disconnectDatabase } from '../src/config/database.js';
import { startTestDatabase, stopTestDatabase } from './helpers/testDatabase.js';

before(startTestDatabase);
after(stopTestDatabase);

test('GET /api/health returns 200 when the database is connected', async () => {
  const res = await request(app).get('/api/health');

  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { status: 'ok', database: 'connected' });
});

test('GET /api/health returns 503 when the database is disconnected', async () => {
  await disconnectDatabase();
  const res = await request(app).get('/api/health');

  assert.equal(res.status, 503);
  assert.deepEqual(res.body, { status: 'unavailable', database: 'disconnected' });
});
