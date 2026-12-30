import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRoute, replaceStart } from '../scripts/route.mjs';
import { distance, measure } from '../js/geo.js';

// Points along a straight line north, about 111 m apart.
const p = (n, east = 0) => [59 + n / 1000, 18 + east / 1000];
const metres = (r) => Math.round(measure(r.points).at(-1) / 111.2);

test('pieces in the wrong order and direction become one line', () => {
  const r = buildRoute([[p(2), p(3)], [p(1), p(0)], [p(2), p(1)]], p(0));
  assert.deepEqual(r.points, [p(0), p(1), p(2), p(3)]);
  assert.deepEqual(r.gaps, []);
});
test('starts at the end nearest the starting point', () => assert.deepEqual(buildRoute([[p(0), p(1)], [p(1), p(2)]], p(2, 0.1)).points[0], p(2)));
test('a small spur is removed', () => {
  const r = buildRoute([[p(0), p(5)], [p(5), p(9)], [p(5), p(5, 1)]], p(0));
  assert.equal(metres(r), 9);
  assert.ok(r.dropped > 50 && r.dropped < 60);
});
test('a piece joining the middle of another piece is found', () => assert.equal(metres(buildRoute([[p(0), p(3), p(5)], [p(3), p(3, 2), p(3, 20)]], p(0))) > 10, true));
test('a loop goes all the way round', () => {
  const r = buildRoute([[p(0), p(2), p(2, 4)], [p(2, 4), p(0, 4), p(0)]], p(0));
  assert.deepEqual(r.points[0], r.points.at(-1));
});
test('a gap is reported, not hidden', () => {
  const r = buildRoute([[p(0), p(3)], [p(4), p(8)]], p(0));
  assert.equal(r.gaps.length, 1);
  assert.ok(Math.abs(r.gaps[0][1] - r.gaps[0][0] - distance(p(3), p(4))) < 1);
  assert.equal(metres(r), 8);
});
test('a detached ring beside the trail is skipped', () => {
  const r = buildRoute([[p(0), p(5)], [p(5), p(9)], [p(9, 3), p(10, 3), p(10, 4), p(9, 3)]], p(0));
  assert.deepEqual(r.gaps, []);
  assert.deepEqual(r.points, [p(0), p(5), p(9)]);
});
test('a new start replaces everything before the point where it joins the route', () => {
  const route = [p(0), p(1), p(2), p(3)];
  assert.deepEqual(replaceStart(route, [p(2, 5), p(2, 2), p(2)]), [p(2, 5), p(2, 2), p(2), p(3)]);
  assert.throws(() => replaceStart(route, [p(2, 9), p(2, 5)]), /ansluter inte/);
});
