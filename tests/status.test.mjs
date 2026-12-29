import test from 'node:test';
import assert from 'node:assert/strict';
import { assess } from '../js/status.js';

const good = { accuracy: 10, offset: 5, ageMs: 1000 };
test('a good position on the trail', () => assert.equal(assess(good), 'ok'));
test('50 m from the trail counts as on it, 51 m does not', () => {
  assert.equal(assess({ ...good, offset: 50 }), 'ok');
  assert.equal(assess({ ...good, offset: 51 }), 'off');
});
test('inaccurate GPS goes before the distance to the trail', () => assert.equal(assess({ ...good, accuracy: 51, offset: 200 }), 'inaccurate'));
test('a position older than 30 s is stale, whatever its quality', () => assert.equal(assess({ ...good, ageMs: 30001 }), 'stale'));
