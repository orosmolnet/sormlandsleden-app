import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { distance, measure } from '../js/geo.js';

const { stages } = JSON.parse(readFileSync(new URL('../data/etapper.json', import.meta.url)));
const get = (ref) => stages.find((s) => s.ref === ref);

test('all 62 main stages exist, and every stage has a name and a unique number', () => {
  for (let i = 1; i <= 62; i++) assert.ok(get(String(i)), `etapp ${i} saknas`);
  assert.equal(new Set(stages.map((s) => s.ref)).size, stages.length);
  for (const s of stages) assert.ok(s.from && s.to, s.ref);
});
test('the main stages connect, finish to start', () => {
  for (let i = 1; i < 62; i++) {
    const d = distance(get(String(i)).points.at(-1), get(String(i + 1)).points[0]);
    assert.ok(d < 100, `${i} till ${i + 1}: ${Math.round(d)} m`);
  }
});
test('the main trail has a reasonable length', () => {
  const km = stages.filter((s) => !s.ref.includes(':')).reduce((sum, s) => sum + measure(s.points).at(-1), 0) / 1000;
  assert.ok(km > 560 && km < 640, `${km} km`);
});
test('a stage says so if its length differs a lot from what the association states', () => {
  assert.equal(get('45:1').officialKm, 12);
  assert.equal(get('1').officialKm, undefined);
});
test('stage 1 starts at the starting point given by the association and is about 8.5 km', () => {
  assert.ok(distance(get('1').points[0], [59.291883, 18.116867]) < 30);
  const km = measure(get('1').points).at(-1) / 1000;
  assert.ok(km > 8.3 && km < 8.7, `${km} km`);
});
test('stage 55:1 starts at Vagnhärad station, since the part from Sillekrog was removed in 2026', () => {
  const { from, points, officialKm } = get('55:1');
  assert.equal(from, 'Vagnhärads station');
  assert.ok(distance(points[0], [58.94559, 17.49774]) < 100);
  const km = measure(points).at(-1) / 1000;
  assert.ok(km > 7 && km < 7.5, `${km} km`);
  assert.equal(officialKm, undefined);
});
