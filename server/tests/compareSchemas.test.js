import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareSchemas } from '../src/services/compareSchemas.js';
import { inferSchema } from '../src/services/inferSchema.js';

function compare(before, after) {
  return compareSchemas(inferSchema(before), inferSchema(after));
}

function change(path, kind, severity, before, after) {
  return { path, kind, severity, before, after };
}

test('identical structures with different values are not drift', () => {
  const before = { id: 1, user: { name: 'A' }, tags: ['x'] };
  const after = { id: 99, user: { name: 'B' }, tags: ['y', 'z'] };

  assert.deepEqual(compare(before, after), []);
});

test('property order is not drift', () => {
  assert.deepEqual(compare({ a: 1, b: 'x' }, { b: 'x', a: 1 }), []);
});

test('field removed is BREAKING', () => {
  assert.deepEqual(compare({ user: { address: { city: 'Pune' } } }, { user: { address: {} } }), [
    change('user.address.city', 'field_removed', 'BREAKING', 'string', null),
  ]);
});

test('type changed is one BREAKING change', () => {
  assert.deepEqual(compare({ items: [{ price: 5 }] }, { items: [{ price: '5' }] }), [
    change('items[].price', 'type_changed', 'BREAKING', 'number', 'string'),
  ]);
});

test('an object replaced by another type does not also list its fields', () => {
  assert.deepEqual(compare({ user: { id: 1 } }, { user: 'A' }), [
    change('user', 'type_changed', 'BREAKING', 'object', 'string'),
  ]);
});

test('a new possible type is BREAKING', () => {
  assert.deepEqual(compare([1], [1, 'a']), [
    change('[]', 'type_added', 'BREAKING', 'number', 'string | number'),
  ]);
});

test('a field that can now be null is BREAKING', () => {
  assert.deepEqual(compare([{ name: 'A' }], [{ name: 'A' }, { name: null }]), [
    change('[].name', 'type_added', 'BREAKING', 'string', 'string | null'),
  ]);
});

test('required field became optional is BREAKING', () => {
  assert.deepEqual(compare([{ id: 1 }, { id: 2 }], [{ id: 1 }, {}]), [
    change('[].id', 'became_optional', 'BREAKING', 'required', 'optional'),
  ]);
});

test('field added is SAFE', () => {
  assert.deepEqual(compare({ id: 1 }, { id: 1, name: 'A' }), [
    change('name', 'field_added', 'SAFE', null, 'string'),
  ]);
});

test('optional field became required is SAFE', () => {
  assert.deepEqual(compare([{ id: 1 }, {}], [{ id: 1 }, { id: 2 }]), [
    change('[].id', 'became_required', 'SAFE', 'optional', 'required'),
  ]);
});

test('a possible type that no longer appears is SAFE', () => {
  assert.deepEqual(compare([1, null], [1]), [
    change('[]', 'type_removed', 'SAFE', 'number | null', 'number'),
  ]);
});

test('one type added and another gone reports both', () => {
  const kinds = compare([1, null], [1, 'a']).map((item) => item.kind);

  assert.deepEqual(kinds, ['type_added', 'type_removed']);
});

test('unknown array items report no change in either direction', () => {
  assert.deepEqual(compare({ list: [] }, { list: [{ id: 1 }] }), []);
  assert.deepEqual(compare({ list: [{ id: 1 }] }, { list: [] }), []);
});

test('a rename is one removed and one added field', () => {
  assert.deepEqual(compare({ price: 5 }, { cost: 5 }), [
    change('price', 'field_removed', 'BREAKING', 'number', null),
    change('cost', 'field_added', 'SAFE', null, 'number'),
  ]);
});

test('fields are still compared when the object also becomes nullable', () => {
  assert.deepEqual(compare([{ id: 1 }], [{ id: 'a' }, null]), [
    change('[]', 'type_added', 'BREAKING', 'object', 'object | null'),
    change('[].id', 'type_changed', 'BREAKING', 'number', 'string'),
  ]);
});

test('a type change at the top level uses the path (root)', () => {
  assert.deepEqual(compare({ id: 1 }, [1]), [
    change('(root)', 'type_changed', 'BREAKING', 'object', 'array'),
  ]);
});

test('comparing does not modify either schema', () => {
  const baseline = inferSchema([{ a: 1 }]);
  const current = inferSchema([{ b: 1 }]);
  const copies = structuredClone([baseline, current]);

  compareSchemas(baseline, current);
  assert.deepEqual([baseline, current], copies);
});

test('handles a very large number of changes', () => {
  const makeResponse = (prefix) => ({
    data: Object.fromEntries(Array.from({ length: 90000 }, (_, i) => [prefix + i, 1])),
  });

  assert.equal(compare(makeResponse('a'), makeResponse('b')).length, 180000);
});
