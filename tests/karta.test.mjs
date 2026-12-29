import test from 'node:test';
import assert from 'node:assert/strict';
import { tileAt, stageTiles } from '../scripts/karta.mjs';
import { isOld, saveLabel, saveTiles } from '../js/savemap.js';

const line = [[59, 17], [59.05, 17]]; // about 5.6 km due north, just two points

test('the tile of a known place', () => {
  assert.deepEqual(tileAt([0, 0], 1), [1, 1]);
  assert.deepEqual(tileAt([59.3293, 18.0686], 10), [563, 301]); // Stockholm
});
test('all tiles along the line are included, even between points far apart', () => {
  const tiles = new Set(stageTiles(line));
  for (let i = 0; i <= 50; i++) for (const z of [13, 14]) assert.ok(tiles.has(`${z}/${tileAt([59 + i * 0.001, 17], z).join('/')}`), `${z} ${i}`);
});
test('one kilometre to the side is included at the closest level, but not five', () => {
  const tiles = new Set(stageTiles(line));
  assert.ok(tiles.has(`14/${tileAt([59.02, 17.017], 14).join('/')}`));
  assert.ok(!tiles.has(`14/${tileAt([59.02, 17.09], 14).join('/')}`));
});
test('all levels from 0 to 14 are included, and no tile twice', () => {
  const tiles = stageTiles(line);
  assert.deepEqual([...new Set(tiles.map((t) => Number(t.split('/')[0])))].sort((a, b) => a - b), Array.from({ length: 15 }, (_, i) => i));
  assert.equal(new Set(tiles).size, tiles.length);
});

const store = (...saved) => { const m = new Map(saved.map((t) => [t, 'gammal'])); return { m, has: async (t) => m.has(t), put: async (t, d) => { m.set(t, d); } }; };
test('fetches only what is missing and reports progress to the end', async () => {
  const s = store('a'); const asked = []; const seen = [];
  await saveTiles(['a', 'b', 'c'], { ...s, get: async (t) => { asked.push(t); return t; }, onProgress: (p) => seen.push(p) });
  assert.deepEqual(asked.sort(), ['b', 'c']);
  assert.deepEqual([...s.m.keys()].sort(), ['a', 'b', 'c']);
  assert.equal(seen.at(-1), 1);
});
test('a failed tile gives an error, but the rest are saved for the next attempt', async () => {
  const s = store();
  await assert.rejects(saveTiles(['a', 'b', 'c'], { ...s, get: async (t) => { if (t === 'a') throw new Error('nät'); return t; }, onProgress() {} }));
  assert.deepEqual([...s.m.keys()].sort(), ['b', 'c']);
});

test('the short text of the save button and its full name for screen readers', () => {
  assert.deepEqual(saveLabel({ ref: '1', bytes: 3120000 }), { text: 'Spara karta', name: 'Spara karta för etapp 1, 3,1 MB' });
  assert.equal(saveLabel({ ref: '1', bytes: 1, part: 0.559 }).text, '55 %');
  assert.equal(saveLabel({ ref: '1', bytes: 1, saved: true }).text, '✓ Sparad');
  assert.equal(saveLabel({ ref: '1', bytes: 1, failed: 'network' }).text, 'Försök igen');
  assert.equal(saveLabel({ ref: '1', bytes: 1, failed: 'full' }).text, 'Minnet är fullt');
  assert.equal(saveLabel({ ref: '1', bytes: 1, saved: true, old: true }).text, 'Uppdatera karta');
  assert.equal(saveLabel({ ref: '1', bytes: 1, saved: true, old: true, failed: 'network' }).text, 'Försök igen');
  for (const state of [{ part: 0.5 }, { saved: true }, { failed: 'network' }, { failed: 'full' }, { saved: true, old: true }]) {
    const { text, name } = saveLabel({ ref: '1', bytes: 1, ...state });
    assert.ok(name.startsWith(text)); // voice control goes by what is visible
  }
});
test('a saved map is old when the new one is at least three months newer', () => {
  assert.equal(isOld('2026-12-27', '2027-02-01'), false);
  assert.equal(isOld('2026-12-27', '2027-04-01'), true);
  assert.equal(isOld(undefined, '2027-04-01'), true); // saved before the date was kept, so from the first map
  assert.equal(isOld(undefined, '2027-01-02'), false);
});
