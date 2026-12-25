import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inferSchema, MAX_DEPTH } from '../src/services/inferSchema.js';

function nest(levels) {
  let value = 1;
  for (let i = 1; i < levels; i += 1) value = { child: value };
  return value;
}

test('infers each primitive type', () => {
  assert.deepEqual(inferSchema('text'), { types: ['string'] });
  assert.deepEqual(inferSchema(1.5), { types: ['number'] });
  assert.deepEqual(inferSchema(false), { types: ['boolean'] });
  assert.deepEqual(inferSchema(null), { types: ['null'] });
});

test('infers nested objects with required properties', () => {
  assert.deepEqual(inferSchema({ user: { city: 'Pune' } }), {
    types: ['object'],
    properties: [
      {
        name: 'user',
        optional: false,
        schema: {
          types: ['object'],
          properties: [{ name: 'city', optional: false, schema: { types: ['string'] } }],
        },
      },
    ],
  });
});

test('an empty object has no properties', () => {
  assert.deepEqual(inferSchema({}), { types: ['object'], properties: [] });
});

test('an empty array has unknown items', () => {
  assert.deepEqual(inferSchema([]), { types: ['array'], items: null });
});

test('mixed arrays keep every type once, in a fixed order', () => {
  const expected = { types: ['array'], items: { types: ['string', 'number', 'null'] } };

  assert.deepEqual(inferSchema([1, 'a', null, 2]), expected);
  assert.deepEqual(inferSchema([null, 'a', 1]), expected);
});

test('a property missing from some array items is optional', () => {
  const schema = inferSchema([{ id: 1, tag: 'a' }, { id: 2 }, { id: 3, tag: 'b' }]);

  assert.deepEqual(schema.items.properties, [
    { name: 'id', optional: false, schema: { types: ['number'] } },
    { name: 'tag', optional: true, schema: { types: ['string'] } },
  ]);
});

test('a null item does not make object properties optional', () => {
  const schema = inferSchema([{ id: 1 }, null]);

  assert.deepEqual(schema.items, {
    types: ['object', 'null'],
    properties: [{ name: 'id', optional: false, schema: { types: ['number'] } }],
  });
});

test('merges nested arrays, ignoring empty ones', () => {
  const schema = inferSchema([{ tags: [] }, { tags: ['a'] }]);

  assert.deepEqual(schema.items.properties[0].schema, {
    types: ['array'],
    items: { types: ['string'] },
  });
});

test('optional fields inside nested arrays stay optional after merging', () => {
  const schema = inferSchema([[{ a: 1 }, {}], [{ a: 2 }]]);

  assert.equal(schema.items.items.properties[0].optional, true);
});

test('never stores response values', () => {
  const schema = inferSchema({ password: 'secret-value', list: ['secret-value'] });

  assert.ok(!JSON.stringify(schema).includes('secret-value'));
});

test('rejects JSON nested deeper than the limit', () => {
  assert.doesNotThrow(() => inferSchema(nest(MAX_DEPTH)));
  assert.throws(() => inferSchema(nest(MAX_DEPTH + 1)), /nested more than 30 levels/);
});
