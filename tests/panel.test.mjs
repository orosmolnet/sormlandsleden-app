import test from 'node:test';
import assert from 'node:assert/strict';
import { barText, swipe } from '../js/panel.js';

const base = { kind: 'idle', text: 'Tryck på knappen', walked: null, remaining: null, length: '8,5 km' };
test('innan man visat sin position står etappens längd', () => {
  assert.deepEqual(barText(base), { text: '8,5 km', warning: false });
});
test('på leden står gått och kvar', () => {
  assert.deepEqual(barText({ ...base, kind: 'ok', walked: '2,1 km', remaining: '6,4 km' }), { text: 'Gått 2,1 km · Kvar 6,4 km', warning: false });
});
test('medan mobilen söker syns det', () => {
  assert.deepEqual(barText({ ...base, kind: 'waiting', text: 'Söker din position …' }), { text: 'Söker din position …', warning: false });
});
test('varningar går före gått och kvar, så att de syns i infällt läge', () => {
  for (const kind of ['denied', 'unavailable', 'off', 'inaccurate', 'stale']) {
    assert.deepEqual(barText({ ...base, kind, text: 'Fel', walked: '2,1 km', remaining: '6,4 km' }), { text: 'Fel', warning: true }, kind);
  }
});
test('svep uppåt fäller ut, neråt fäller in, och en liten rörelse är ett tryck', () => {
  assert.equal(swipe(500, 440), true);
  assert.equal(swipe(440, 500), false);
  assert.equal(swipe(500, 490), null);
});
test('en rörelse mest åt sidan är inget svep', () => {
  assert.equal(swipe(500, 460, 90), null);
  assert.equal(swipe(500, 400, 30), true);
});
