import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickPlaces } from '../scripts/places.mjs';

const line = [[59, 18], [59.01, 18]];
const node = (id, tags, lat = 59.005, lon = 18.001) => ({ type: 'node', id, lat, lon, tags });
const kinds = (...elements) => pickPlaces(elements, line).map((p) => p.kind);

test('recognises fire places, water and shelters', () => {
  assert.deepEqual(kinds(node(1, { leisure: 'firepit' })), ['fire']);
  assert.deepEqual(kinds(node(1, { amenity: 'bbq' })), ['fire']);
  assert.deepEqual(kinds(node(1, { tourism: 'picnic_site', fireplace: 'yes' })), ['fire']);
  assert.deepEqual(kinds(node(1, { man_made: 'water_tap', drinking_water: 'yes' })), ['water']);
  assert.deepEqual(kinds(node(1, { natural: 'spring' })), ['water']);
  assert.deepEqual(kinds(node(1, { amenity: 'shelter', shelter_type: 'lean_to' })), ['shelter']);
});
test('a shelter with a fire place is shown as both', () => assert.deepEqual(kinds(node(1, { amenity: 'shelter', shelter_type: 'lean_to', fireplace: 'yes' })).sort(), ['fire', 'shelter']));
test('excludes bus shelters, fountains and water that is not drinkable', () => {
  assert.deepEqual(kinds(node(1, { amenity: 'shelter', shelter_type: 'public_transport' }), node(2, { amenity: 'fountain', drinking_water: 'no' }), node(3, { man_made: 'water_tap', drinking_water: 'no' }), node(4, { man_made: 'water_tap' })), []);
});
test('excludes places that are forbidden or private', () => {
  assert.deepEqual(kinds(node(1, { leisure: 'firepit', description: "using this fire pit is against the area's regulations" }), node(2, { leisure: 'firepit', access: 'private' })), []);
});
test('a shelter without a type is included, but not if it is a building', () => {
  const r = pickPlaces([node(1, { amenity: 'shelter' }), node(2, { amenity: 'shelter', name: 'Skutans vindskydd' }, 59.002), node(3, { amenity: 'shelter', building: 'yes' }, 59.008)], line);
  assert.deepEqual(r.map((p) => p.info), [[], ['Oklart vilken sorts skydd det är.']]);
});
test('tells apart taps, springs and springs with unknown water', () => {
  const water = (tags) => pickPlaces([node(1, tags)], line)[0].water;
  assert.equal(water({ man_made: 'water_tap', drinking_water: 'yes' }), 'tap');
  assert.equal(water({ natural: 'spring', drinking_water: 'yes' }), 'spring');
  assert.equal(water({ natural: 'spring' }), 'unknown');
  assert.equal(water({ amenity: 'toilets', drinking_water: 'yes' }), 'other');
});
test('at most 300 m from the trail', () => assert.deepEqual(kinds(node(1, { amenity: 'bbq' }, 59.005, 18.0051), node(2, { amenity: 'bbq' }, 59.005, 18.0054)), ['fire']));
test('two adjacent fire places become one, and the named one is kept', () => {
  const r = pickPlaces([node(1, { leisure: 'firepit' }), node(2, { tourism: 'picnic_site', fireplace: 'yes', name: 'Skogshyddan' }, 59.0051)], line);
  assert.deepEqual(r.map((p) => p.name), ['Skogshyddan']);
});

test('facts about the place become Swedish text', () => {
  const [p] = pickPlaces([node(1, { amenity: 'bbq', covered: 'yes', fuel: 'charcoal', wood_provided: 'no', wheelchair: 'yes' })], line);
  assert.deepEqual(p.info, ['Under tak.', 'Grill för kol.', 'Ta med eget bränsle.', 'Tillgänglig med rullstol.']);
});
test('without facts, info is empty', () => assert.deepEqual(pickPlaces([node(1, { leisure: 'firepit' })], line)[0].info, []));
test('our own notes come first', () => assert.deepEqual(pickPlaces([node(1, { amenity: 'bbq', covered: 'yes' })], line, { 'node/1': 'Vid sjön.' })[0].info, ['Vid sjön.', 'Under tak.']));
test('facts from a duplicate are carried over', () => assert.deepEqual(pickPlaces([node(1, { leisure: 'firepit' }), node(2, { amenity: 'bbq', fuel: 'charcoal' })], line)[0].info, ['Grill för kol.']));

test('stage 1 has the tap, the Sandakällan spring and fire places, but not the forbidden one', () => {
  const { places } = JSON.parse(readFileSync(new URL('../data/etapper.json', import.meta.url))).stages.find((s) => s.ref === '1');
  const ids = places.map((p) => p.id);
  assert.ok(ids.includes('node/9952607410') && ids.includes('node/652065750'));
  assert.ok(places.some((p) => p.kind === 'fire'));
  assert.ok(!ids.includes('node/4525373285'));
});
test('a shelter is worth a longer detour than a fire place', () => {
  const shelter = { amenity: 'shelter', shelter_type: 'lean_to' };
  assert.deepEqual(kinds(node(1, shelter, 59.005, 18.03), node(2, shelter, 59.005, 18.04), node(3, { amenity: 'bbq' }, 59.005, 18.03)), ['shelter']); // 1.7 and 2.3 km
});
