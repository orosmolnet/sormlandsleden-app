import test from 'node:test';
import assert from 'node:assert/strict';
import { barText, swipe } from '../js/panel.js';

const base = { kind: 'idle', text: 'Tryck på knappen', walked: null, remaining: null, length: '8,5 km' };
test('before the position is shown, the length of the stage is displayed', () => {
  assert.deepEqual(barText(base), { text: '8,5 km', warning: false });
});
test('on the trail, walked and remaining are displayed', () => {
  assert.deepEqual(barText({ ...base, kind: 'ok', walked: '2,1 km', remaining: '6,4 km' }), { text: 'Gått 2,1 km · Kvar 6,4 km', warning: false });
});
test('it is visible that the phone is searching', () => {
  assert.deepEqual(barText({ ...base, kind: 'waiting', text: 'Söker din position …' }), { text: 'Söker din position …', warning: false });
});
test('warnings go before walked and remaining, so that they are visible while folded', () => {
  for (const kind of ['denied', 'unavailable', 'off', 'inaccurate', 'stale']) {
    assert.deepEqual(barText({ ...base, kind, text: 'Fel', walked: '2,1 km', remaining: '6,4 km' }), { text: 'Fel', warning: true }, kind);
  }
});
test('swiping up unfolds, down folds, and a small movement is a tap', () => {
  assert.equal(swipe(500, 440), true);
  assert.equal(swipe(440, 500), false);
  assert.equal(swipe(500, 490), null);
});
test('a mostly sideways movement is not a swipe', () => {
  assert.equal(swipe(500, 460, 90), null);
  assert.equal(swipe(500, 400, 30), true);
});
