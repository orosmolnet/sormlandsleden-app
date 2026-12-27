import test from 'node:test';
import assert from 'node:assert/strict';
import { CATEGORIES, readFilter } from '../js/filter.js';
import { cluster } from '../js/cluster.js';

test('bara vatten är på från början', () => assert.deepEqual([...readFilter(null)], ['water']));
test('sparat val gäller, även om allt är avstängt', () => {
  assert.deepEqual([...readFilter(['food', 'sleep'])], ['food', 'sleep']);
  assert.deepEqual([...readFilter([])], []);
});
test('trasigt eller okänt sparat val ignoreras', () => {
  assert.deepEqual([...readFilter('skräp')], ['water']);
  assert.deepEqual([...readFilter(['food', 'finns-inte'])], ['food']);
});
test('sex kategorier, i den ordning de visas', () => assert.deepEqual(CATEGORIES.map((c) => c.key), ['water', 'shelter', 'fire', 'transit', 'food', 'sleep']));

const at = (x, y) => ({ x, y });
test('punkter som ligger tätt slås ihop, andra är ensamma', () => {
  const [a, b, c] = [at(0, 0), at(10, 0), at(100, 0)];
  assert.deepEqual(cluster([a, b, c], 28), [[a, b], [c]]);
});
test('en lång rad blir flera grupper, inte en enda', () => assert.equal(cluster([0, 20, 40, 60, 80].map((x) => at(x, 0)), 28).length, 3));
test('punkter på exakt samma ställe hamnar ihop', () => assert.equal(cluster([at(5, 5), at(5, 5)], 28).length, 1));
