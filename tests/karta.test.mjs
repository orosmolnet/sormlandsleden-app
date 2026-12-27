import test from 'node:test';
import assert from 'node:assert/strict';
import { tileAt, stageTiles } from '../scripts/karta.mjs';
import { saveLabel, saveTiles } from '../js/savemap.js';

const line = [[59, 17], [59.05, 17]]; // cirka 5,6 km rakt norrut, bara två punkter

test('rutan för en känd plats', () => {
  assert.deepEqual(tileAt([0, 0], 1), [1, 1]);
  assert.deepEqual(tileAt([59.3293, 18.0686], 10), [563, 301]); // Stockholm
});
test('alla rutor längs linjen är med, även mellan punkter som ligger långt isär', () => {
  const tiles = new Set(stageTiles(line));
  for (let i = 0; i <= 50; i++) for (const z of [13, 14]) assert.ok(tiles.has(`${z}/${tileAt([59 + i * 0.001, 17], z).join('/')}`), `${z} ${i}`);
});
test('en kilometer åt sidan är med på närmaste nivån, men inte fem', () => {
  const tiles = new Set(stageTiles(line));
  assert.ok(tiles.has(`14/${tileAt([59.02, 17.017], 14).join('/')}`));
  assert.ok(!tiles.has(`14/${tileAt([59.02, 17.09], 14).join('/')}`));
});
test('alla nivåer från 0 till 14 är med, och ingen ruta två gånger', () => {
  const tiles = stageTiles(line);
  assert.deepEqual([...new Set(tiles.map((t) => Number(t.split('/')[0])))].sort((a, b) => a - b), Array.from({ length: 15 }, (_, i) => i));
  assert.equal(new Set(tiles).size, tiles.length);
});

const store = (...saved) => { const m = new Map(saved.map((t) => [t, 'gammal'])); return { m, has: async (t) => m.has(t), put: async (t, d) => { m.set(t, d); } }; };
test('hämtar bara det som saknas och rapporterar förloppet till slut', async () => {
  const s = store('a'); const asked = []; const seen = [];
  await saveTiles(['a', 'b', 'c'], { ...s, get: async (t) => { asked.push(t); return t; }, onProgress: (p) => seen.push(p) });
  assert.deepEqual(asked.sort(), ['b', 'c']);
  assert.deepEqual([...s.m.keys()].sort(), ['a', 'b', 'c']);
  assert.equal(seen.at(-1), 1);
});
test('misslyckas en ruta blir det ett fel, men resten sparas till nästa försök', async () => {
  const s = store();
  await assert.rejects(saveTiles(['a', 'b', 'c'], { ...s, get: async (t) => { if (t === 'a') throw new Error('nät'); return t; }, onProgress() {} }));
  assert.deepEqual([...s.m.keys()].sort(), ['b', 'c']);
});

test('spara-knappens korta text och hela namnet för skärmläsare', () => {
  assert.deepEqual(saveLabel({ ref: '1', bytes: 3120000 }), { text: 'Spara karta', name: 'Spara karta för etapp 1, 3,1 MB' });
  assert.equal(saveLabel({ ref: '1', bytes: 1, part: 0.559 }).text, '55 %');
  assert.equal(saveLabel({ ref: '1', bytes: 1, saved: true }).text, '✓ Sparad');
  assert.equal(saveLabel({ ref: '1', bytes: 1, failed: true }).text, 'Försök igen');
  for (const state of [{ part: 0.5 }, { saved: true }, { failed: true }]) {
    const { text, name } = saveLabel({ ref: '1', bytes: 1, ...state });
    assert.ok(name.startsWith(text)); // röststyrning går på det man ser
  }
});
