import assert from 'node:assert/strict';
import { test } from 'node:test';
import express from 'express';
import request from 'supertest';
import app from '../src/app.js';
import { AppError } from '../src/middleware/AppError.js';
import { errorHandler } from '../src/middleware/errorHandler.js';

function appThatThrows(error) {
  const testApp = express();
  testApp.get('/', async () => {
    throw error;
  });
  testApp.use(errorHandler);
  return testApp;
}

test('unknown routes return 404 in the standard error format', async () => {
  const res = await request(app).get('/api/nope');

  assert.equal(res.status, 404);
  assert.deepEqual(res.body, {
    error: { message: 'Route not found: GET /api/nope', details: null },
  });
});

test('malformed JSON returns 400', async () => {
  const res = await request(app)
    .post('/api/health')
    .set('Content-Type', 'application/json')
    .send('{"name":');

  assert.equal(res.status, 400);
  assert.equal(res.body.error.message, 'Request body is not valid JSON');
});

test('AppError keeps its status, message and details', async () => {
  const error = new AppError(409, 'Already running', { id: '1' });
  const res = await request(appThatThrows(error)).get('/');

  assert.equal(res.status, 409);
  assert.deepEqual(res.body, { error: { message: 'Already running', details: { id: '1' } } });
});

test('unexpected errors return 500 without leaking the message or stack', async (t) => {
  t.mock.method(console, 'error', () => {});
  const res = await request(appThatThrows(new Error('secret detail'))).get('/');

  assert.equal(res.status, 500);
  assert.deepEqual(res.body, { error: { message: 'Internal server error', details: null } });
});
