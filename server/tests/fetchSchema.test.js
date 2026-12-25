import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { fetchSchema } from '../src/services/fetchSchema.js';
import { startFakeApi } from './helpers/fakeApi.js';

let api;
before(async () => {
  api = await startFakeApi();
});
beforeEach(() => {
  process.env.ALLOW_LOCAL_URLS = 'true';
  api.requestCount = 0;
});
after(() => api.stop());

test('returns the structure, status and response time', async () => {
  api.respondWith({ id: 1 });
  const outcome = await fetchSchema(api.url);

  assert.deepEqual(outcome.schema.properties[0].name, 'id');
  assert.equal(outcome.httpStatus, 200);
  assert.equal(outcome.errorMessage, null);
  assert.ok(Number.isInteger(outcome.responseTimeMs));
});

test('reports a non-2xx response', async () => {
  api.respondWith({ message: 'down' }, 500);
  const outcome = await fetchSchema(api.url);

  assert.equal(outcome.schema, null);
  assert.equal(outcome.httpStatus, 500);
  assert.equal(outcome.errorMessage, 'API returned HTTP 500');
});

test('reports invalid JSON without quoting the response', async () => {
  api.respondWith('secret-value');
  const outcome = await fetchSchema(api.url);

  assert.equal(outcome.schema, null);
  assert.equal(outcome.errorMessage, 'Response is not valid JSON');
});

test('reports an empty body as invalid JSON', async () => {
  api.handler = (req, res) => res.writeHead(204).end();
  assert.equal((await fetchSchema(api.url)).errorMessage, 'Response is not valid JSON');
});

test('times out when no response arrives', async () => {
  api.handler = () => {};
  const outcome = await fetchSchema(api.url, { timeoutMs: 100 });

  assert.equal(outcome.errorMessage, 'Request timed out after 0.1 seconds');
});

test('times out when the body never finishes', async () => {
  api.handler = (req, res) => res.write('{"id":');
  const outcome = await fetchSchema(api.url, { timeoutMs: 100 });

  assert.equal(outcome.errorMessage, 'Request timed out after 0.1 seconds');
});

test('accepts a body at the size limit and rejects one byte more', async () => {
  api.respondWith('"12345678"');

  assert.equal((await fetchSchema(api.url, { maxBytes: 10 })).errorMessage, null);
  assert.match((await fetchSchema(api.url, { maxBytes: 9 })).errorMessage, /larger than 9 bytes/);
});

test('does not follow redirects', async () => {
  api.handler = (req, res) => res.writeHead(302, { Location: '/other' }).end();
  const outcome = await fetchSchema(api.url);

  assert.equal(outcome.httpStatus, 302);
  assert.match(outcome.errorMessage, /redirects are not followed/);
  assert.equal(api.requestCount, 1);
});

test('reports a refused connection', async () => {
  const stopped = await startFakeApi();
  await stopped.stop();
  assert.equal((await fetchSchema(stopped.url)).errorMessage, 'Request failed: ECONNREFUSED');
});

test('does not send a request to a blocked address', async () => {
  process.env.ALLOW_LOCAL_URLS = 'false';
  const outcome = await fetchSchema(api.url);

  assert.equal(outcome.errorMessage, 'URL points to a private or local address');
  assert.equal(api.requestCount, 0);
});
