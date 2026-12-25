import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { formatRelative, pluralize } from '../src/format.js';

// Pinned so formatRelative's output depends only on the delta, not the wall clock.
const NOW = Date.UTC(2026, 0, 15, 12, 0, 0);
const secondsAgo = (n) => NOW - n * 1000;

beforeEach(() => mock.timers.enable({ apis: ['Date'], now: NOW }));
afterEach(() => mock.timers.reset());

test('formatRelative: "just now" covers the future through 9 seconds ago', () => {
  assert.equal(formatRelative(NOW + 10_000), 'just now');
  assert.equal(formatRelative(NOW), 'just now');
  assert.equal(formatRelative(secondsAgo(9)), 'just now');
});

test('formatRelative: switches to seconds at 10 seconds ago', () => {
  assert.equal(formatRelative(secondsAgo(10)), '10 seconds ago');
  assert.equal(formatRelative(secondsAgo(59)), '59 seconds ago');
});

test('formatRelative: switches to minutes at 60 seconds ago', () => {
  assert.equal(formatRelative(secondsAgo(60)), '1 minute ago');
});

test('formatRelative: stays in minutes just before the hour boundary', () => {
  assert.equal(formatRelative(secondsAgo(3599)), '59 minutes ago');
});

test('formatRelative: switches to hours at 3600 seconds ago', () => {
  assert.equal(formatRelative(secondsAgo(3600)), '1 hour ago');
});

test('formatRelative: stays in hours just before the day boundary', () => {
  assert.equal(formatRelative(secondsAgo(86_399)), '23 hours ago');
});

test('formatRelative: switches to days at 86,400 seconds ago', () => {
  // Intl's numeric: "auto" renders -1 day as "yesterday" in English.
  assert.equal(formatRelative(secondsAgo(86_400)), 'yesterday');
  assert.equal(formatRelative(secondsAgo(172_800)), '2 days ago');
});

test('pluralize: 0, 1 and 2', () => {
  assert.equal(pluralize(0, 'minute'), '0 minutes');
  assert.equal(pluralize(1, 'minute'), '1 minute');
  assert.equal(pluralize(2, 'minute'), '2 minutes');
});
