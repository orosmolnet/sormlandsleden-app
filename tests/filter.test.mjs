import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, readFilter } from '../js/filter.js';
import { cluster } from '../js/cluster.js';

test('only water is on from the start', () => assert.deepEqual([...readFilter(null)], ['water']));
test('a saved choice applies, even if everything is off', () => {
  assert.deepEqual([...readFilter(['food', 'sleep'])], ['food', 'sleep']);
  assert.deepEqual([...readFilter([])], []);
});
test('a broken or unknown saved choice is ignored', () => {
  assert.deepEqual([...readFilter('skräp')], ['water']);
  assert.deepEqual([...readFilter(['food', 'finns-inte'])], ['food']);
});
test('six categories, in the order they are shown', () => assert.deepEqual(CATEGORIES.map((c) => c.key), ['water', 'shelter', 'fire', 'transit', 'food', 'sleep']));

const at = (x, y) => ({ x, y });
test('points close together are merged, others stay alone', () => {
  const [a, b, c] = [at(0, 0), at(10, 0), at(100, 0)];
  assert.deepEqual(cluster([a, b, c], 28), [[a, b], [c]]);
});
test('a long row becomes several groups, not a single one', () => assert.equal(cluster([0, 20, 40, 60, 80].map((x) => at(x, 0)), 28).length, 3));
test('points at exactly the same spot end up together', () => assert.equal(cluster([at(5, 5), at(5, 5)], 28).length, 1));
