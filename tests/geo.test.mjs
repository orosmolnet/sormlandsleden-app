import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, measure, locate, progress, slice } from '../js/geo.js';

// En rak linje rakt norrut: 0,001 grader latitud är cirka 111 meter.
const line = [[59, 18], [59.001, 18], [59.002, 18]];
const cum = measure(line);
const total = cum.at(-1);
const near = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) <= tol, `${a} är inte nära ${b}`);

test('avstånd: 0,001 grader latitud är cirka 111 m', () => near(distance(line[0], line[1]), 111.2));
test('measure ger ackumulerade meter', () => { assert.equal(cum[0], 0); near(total, 222.4); });
test('i början är man på 0 m', () => near(locate(line, cum, [59, 18]).along, 0));
test('i slutet är man på hela längden', () => near(locate(line, cum, [59.002, 18]).along, total));
test('mellan två punkter räknas sträckan in på segmentet', () => near(locate(line, cum, [59.0005, 18]).along, 55.6));
test('avståndet till leden mäts vinkelrätt', () => {
  const r = locate(line, cum, [59.001, 18.001]);
  near(r.offset, 57.3, 1);
  near(r.along, 111.2);
});

// Hårnål: ut norrut och tillbaka söderut cirka 11 m bredvid.
const hairpin = [[59, 18], [59.005, 18], [59.005, 18.0002], [59, 18.0002]];
const hc = measure(hairpin);
test('utan historik väljs närmaste delen', () => near(locate(hairpin, hc, [59.001, 18.00012]).along, hc[2] + 444.8, 2));
test('med historik hoppar man inte till ledens andra del', () => near(locate(hairpin, hc, [59.001, 18.00012], 100).along, 111.2, 2));
test('historik håller inte fast en om man verkligen är någon annanstans', () => near(locate(line, cum, [59.002, 18], 0).along, total));
test('är man klart närmare en avlägsen del väljs den trots historik', () => {
  const u = [[59, 18], [59.005, 18], [59.005, 18.002], [59, 18.002]];
  const c = measure(u);
  near(locate(u, c, [59.001, 18.002], 100).along, c[2] + 444.8, 2);
});

test('gått och kvar från start', () => assert.deepEqual(progress({ along: 300, total: 1000, startAlong: 0, reversed: false }), { walked: 300, remaining: 700 }));
test('omvänd riktning från andra änden', () => assert.deepEqual(progress({ along: 300, total: 1000, startAlong: 1000, reversed: true }), { walked: 700, remaining: 300 }));
test('Börja här räknar från platsen', () => assert.deepEqual(progress({ along: 500, total: 1000, startAlong: 400, reversed: false }), { walked: 100, remaining: 500 }));
test('gått blir aldrig negativt', () => {
  assert.equal(progress({ along: 300, total: 1000, startAlong: 400, reversed: false }).walked, 0);
  assert.equal(progress({ along: 500, total: 1000, startAlong: 400, reversed: true }).walked, 0);
});

test('slice klipper mitt i segment', () => {
  const s = slice(line, cum, 55.6, 166.8);
  assert.equal(s.length, 3);
  near(distance(s[0], line[0]), 55.6);
  near(distance(s[2], line[0]), 166.8);
});
