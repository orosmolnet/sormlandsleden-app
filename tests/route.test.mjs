import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRoute } from '../scripts/route.mjs';
import { distance, measure } from '../js/geo.js';

// Punkter längs en rak linje norrut, cirka 111 m isär.
const p = (n, east = 0) => [59 + n / 1000, 18 + east / 1000];
const metres = (r) => Math.round(measure(r.points).at(-1) / 111.2);

test('bitar i fel ordning och riktning blir en linje', () => {
  const r = buildRoute([[p(2), p(3)], [p(1), p(0)], [p(2), p(1)]], p(0));
  assert.deepEqual(r.points, [p(0), p(1), p(2), p(3)]);
  assert.deepEqual(r.gaps, []);
});
test('börjar i den ände som ligger närmast startpunkten', () => assert.deepEqual(buildRoute([[p(0), p(1)], [p(1), p(2)]], p(2, 0.1)).points[0], p(2)));
test('en liten avstickare tas bort', () => {
  const r = buildRoute([[p(0), p(5)], [p(5), p(9)], [p(5), p(5, 1)]], p(0));
  assert.equal(metres(r), 9);
  assert.ok(r.dropped > 50 && r.dropped < 60);
});
test('en bit som ansluter mitt på en annan bit hittas', () => assert.equal(metres(buildRoute([[p(0), p(3), p(5)], [p(3), p(3, 2), p(3, 20)]], p(0))) > 10, true));
test('en rundslinga går hela varvet', () => {
  const r = buildRoute([[p(0), p(2), p(2, 4)], [p(2, 4), p(0, 4), p(0)]], p(0));
  assert.deepEqual(r.points[0], r.points.at(-1));
});
test('en lucka redovisas och döljs inte', () => {
  const r = buildRoute([[p(0), p(3)], [p(4), p(8)]], p(0));
  assert.equal(r.gaps.length, 1);
  assert.ok(Math.abs(r.gaps[0][1] - r.gaps[0][0] - distance(p(3), p(4))) < 1);
  assert.equal(metres(r), 8);
});
test('en lös ring bredvid leden hoppas över', () => {
  const r = buildRoute([[p(0), p(5)], [p(5), p(9)], [p(9, 3), p(10, 3), p(10, 4), p(9, 3)]], p(0));
  assert.deepEqual(r.gaps, []);
  assert.deepEqual(r.points, [p(0), p(5), p(9)]);
});
