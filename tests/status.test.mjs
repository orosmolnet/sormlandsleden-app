import test from 'node:test';
import assert from 'node:assert/strict';
import { assess } from '../js/status.js';

const good = { accuracy: 10, offset: 5, ageMs: 1000 };
test('bra position på leden', () => assert.equal(assess(good), 'ok'));
test('50 m från leden räknas som på leden, 51 m gör det inte', () => {
  assert.equal(assess({ ...good, offset: 50 }), 'ok');
  assert.equal(assess({ ...good, offset: 51 }), 'off');
});
test('osäker GPS går före avståndet till leden', () => assert.equal(assess({ ...good, accuracy: 51, offset: 200 }), 'inaccurate'));
test('en position äldre än 30 s är gammal, oavsett kvalitet', () => assert.equal(assess({ ...good, ageMs: 30001 }), 'stale'));
