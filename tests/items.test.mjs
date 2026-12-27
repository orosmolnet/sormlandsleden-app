import test from 'node:test';
import assert from 'node:assert/strict';
import { allItems } from '../js/items.js';

const shelter = { id: 'node/1', kind: 'shelter', pos: [59, 17], along: 900 };
const stages = [
  { ref: '1', places: [], stops: [{ name: 'Torget', pos: [59, 18] }], services: [] },
  { ref: '2', places: [shelter], stops: [], services: [{ kind: 'food', type: 'cafe', pos: [59, 17.5] }, { kind: 'sleep', type: 'hostel', pos: [59, 17.5] }] },
  { ref: '3', places: [{ ...shelter, along: 10 }], stops: [], services: [] },
];
test('alla etappers platser är med, även när en annan etapp är vald', () => {
  assert.deepEqual(allItems(stages, stages[0]).map((i) => `${i.stage.ref} ${i.category}`), ['1 transit', '2 shelter', '2 food', '2 sleep']);
});
test('en plats som hör till två etapper visas en gång, och räknas från den valda', () => {
  const found = allItems(stages, stages[2]).filter((i) => i.category === 'shelter');
  assert.equal(found.length, 1);
  assert.equal(found[0].stage.ref, '3');
  assert.equal(found[0].item.along, 10);
});
