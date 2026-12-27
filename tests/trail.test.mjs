import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { distance, measure } from '../js/geo.js';

const trail = JSON.parse(readFileSync(new URL('../data/etapp-1.json', import.meta.url)));

test('etapp 1 är cirka 8,5 km', () => {
  const km = measure(trail.points).at(-1) / 1000;
  assert.ok(km > 8.3 && km < 8.7, `${km} km`);
});
test('linjen har inga hopp', () => {
  for (let i = 1; i < trail.points.length; i++) assert.ok(distance(trail.points[i - 1], trail.points[i]) < 300, `hopp vid ${i}`);
});
test('börjar vid föreningens startpunkt i Björkhagen', () => {
  assert.ok(distance(trail.points[0], [59.291883, 18.116867]) < 30);
  assert.equal(trail.from, 'Björkhagen');
});
