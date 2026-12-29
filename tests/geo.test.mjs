import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, measure, locate, progress, slice } from '../js/geo.js';

// A straight line due north: 0.001 degrees of latitude is about 111 metres.
const line = [[59, 18], [59.001, 18], [59.002, 18]];
const cum = measure(line);
const total = cum.at(-1);
const near = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} är inte nära ${b}`);

test('distance: 0.001 degrees of latitude is about 111 m', () => near(distance(line[0], line[1]), 111.2));
test('measure returns accumulated metres', () => { assert.equal(cum[0], 0); near(total, 222.4); });
test('at the beginning the user is at 0 m', () => near(locate(line, cum, [59, 18]).along, 0));
test('at the end the user is at the full length', () => near(locate(line, cum, [59.002, 18]).along, total));
test('between two points the distance into the segment is counted', () => near(locate(line, cum, [59.0005, 18]).along, 55.6));
test('the distance to the trail is measured at a right angle', () => {
  const r = locate(line, cum, [59.001, 18.001]);
  near(r.offset, 57.3, 1);
  near(r.along, 111.2);
});

// Hairpin: north and then back south about 11 m to the side.
const hairpin = [[59, 18], [59.005, 18], [59.005, 18.0002], [59, 18.0002]];
const hc = measure(hairpin);
test('without history the nearest part is chosen', () => near(locate(hairpin, hc, [59.001, 18.00012]).along, hc[2] + 444.8, 2));
test('with history the position does not jump to the other part of the trail', () => near(locate(hairpin, hc, [59.001, 18.00012], 100).along, 111.2, 2));
test('history does not hold on to someone who really is somewhere else', () => near(locate(line, cum, [59.002, 18], 0).along, total));
test('someone clearly closer to a distant part is placed there despite history', () => {
  const u = [[59, 18], [59.005, 18], [59.005, 18.002], [59, 18.002]];
  const c = measure(u);
  near(locate(u, c, [59.001, 18.002], 100).along, c[2] + 444.8, 2);
});

test('walked and remaining from the start', () => assert.deepEqual(progress({ along: 300, total: 1000, startAlong: 0, reversed: false }), { walked: 300, remaining: 700 }));
test('reversed direction from the other end', () => assert.deepEqual(progress({ along: 300, total: 1000, startAlong: 1000, reversed: true }), { walked: 700, remaining: 300 }));
test('"Börja här" counts from that spot', () => assert.deepEqual(progress({ along: 500, total: 1000, startAlong: 400, reversed: false }), { walked: 100, remaining: 500 }));
test('walked is never negative', () => {
  assert.equal(progress({ along: 300, total: 1000, startAlong: 400, reversed: false }).walked, 0);
  assert.equal(progress({ along: 500, total: 1000, startAlong: 400, reversed: true }).walked, 0);
});

test('slice cuts in the middle of segments', () => {
  const s = slice(line, cum, 55.6, 166.8);
  assert.equal(s.length, 3);
  near(distance(s[0], line[0]), 55.6);
  near(distance(s[2], line[0]), 166.8);
});
