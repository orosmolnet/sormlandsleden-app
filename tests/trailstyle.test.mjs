import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isSide, trailStyle } from '../js/trailstyle.js';

const { stages } = JSON.parse(readFileSync(new URL('../data/etapper.json', import.meta.url), 'utf8'));
test('62 main stages and 30 side stages', () => {
  assert.equal(stages.filter((s) => !isSide(s)).length, 62);
  assert.equal(stages.filter(isSide).length, 30);
});
const main = { ref: '5' }; const side = { ref: '5:1' };
test('main and side stages differ in both colour and dashes', () => {
  for (const selected of [false, true]) {
    const a = trailStyle(main, { selected }); const b = trailStyle(side, { selected });
    assert.notEqual(a.color, b.color);
    assert.equal(a.dashArray, null);
    assert.ok(b.dashArray);
  }
});
test('completed ones are green, but the side stage is still dashed', () => {
  const a = trailStyle(main, { green: true }); const b = trailStyle(side, { green: true });
  assert.equal(a.color, b.color);
  assert.notEqual(a.color, trailStyle(main, {}).color);
  assert.equal(a.dashArray, null);
  assert.ok(b.dashArray);
});
