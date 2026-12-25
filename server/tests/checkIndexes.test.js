import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Check } from '../src/models/Check.js';
import { startTestDatabase, stopTestDatabase } from './helpers/testDatabase.js';

before(async () => {
  await startTestDatabase();
  await Check.init();
});
after(() => stopTestDatabase());

test('checks collection expires documents 30 days after checkedAt', async () => {
  const indexes = await Check.collection.indexes();
  const ttl = indexes.find((index) => index.expireAfterSeconds !== undefined);

  assert.ok(ttl, 'a TTL index is defined on the checks collection');
  assert.deepEqual(ttl.key, { checkedAt: 1 });
  assert.equal(ttl.expireAfterSeconds, 30 * 24 * 60 * 60);
});

test('keeps the (monitorId, checkedAt desc) index for listing history', async () => {
  const indexes = await Check.collection.indexes();
  const compound = indexes.find(
    (index) => index.key.monitorId === 1 && index.key.checkedAt === -1,
  );

  assert.ok(compound, 'the (monitorId, checkedAt desc) index is still present');
});
