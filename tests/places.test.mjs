import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickPlaces } from '../scripts/places.mjs';

const line = [[59, 18], [59.01, 18]];
const node = (id, tags, lat = 59.005, lon = 18.001) => ({ type: 'node', id, lat, lon, tags });
const kinds = (...elements) => pickPlaces(elements, line).map((p) => p.kind);

test('känner igen eldstad, vatten och vindskydd', () => {
  assert.deepEqual(kinds(node(1, { leisure: 'firepit' })), ['fire']);
  assert.deepEqual(kinds(node(1, { amenity: 'bbq' })), ['fire']);
  assert.deepEqual(kinds(node(1, { tourism: 'picnic_site', fireplace: 'yes' })), ['fire']);
  assert.deepEqual(kinds(node(1, { man_made: 'water_tap', drinking_water: 'yes' })), ['water']);
  assert.deepEqual(kinds(node(1, { natural: 'spring' })), ['water']);
  assert.deepEqual(kinds(node(1, { amenity: 'shelter', shelter_type: 'lean_to' })), ['shelter']);
});
test('ett vindskydd med eldstad visas som båda', () => assert.deepEqual(kinds(node(1, { amenity: 'shelter', shelter_type: 'lean_to', fireplace: 'yes' })).sort(), ['fire', 'shelter']));
test('tar inte med busskurer, fontäner eller vatten som inte går att dricka', () => {
  assert.deepEqual(kinds(node(1, { amenity: 'shelter', shelter_type: 'public_transport' }), node(2, { amenity: 'fountain', drinking_water: 'no' }), node(3, { man_made: 'water_tap', drinking_water: 'no' }), node(4, { man_made: 'water_tap' })), []);
});
test('tar inte med platser där det är förbjudet eller privat', () => {
  assert.deepEqual(kinds(node(1, { leisure: 'firepit', description: "using this fire pit is against the area's regulations" }), node(2, { leisure: 'firepit', access: 'private' })), []);
});
test('ett skydd utan angiven sort tas med, men inte om det är en byggnad', () => {
  const r = pickPlaces([node(1, { amenity: 'shelter' }), node(2, { amenity: 'shelter', name: 'Skutans vindskydd' }, 59.002), node(3, { amenity: 'shelter', building: 'yes' }, 59.008)], line);
  assert.deepEqual(r.map((p) => p.info), [[], ['Oklart vilken sorts skydd det är.']]);
});
test('skiljer på kran, källa och källa med okänt vatten', () => {
  const water = (tags) => pickPlaces([node(1, tags)], line)[0].water;
  assert.equal(water({ man_made: 'water_tap', drinking_water: 'yes' }), 'tap');
  assert.equal(water({ natural: 'spring', drinking_water: 'yes' }), 'spring');
  assert.equal(water({ natural: 'spring' }), 'unknown');
  assert.equal(water({ amenity: 'toilets', drinking_water: 'yes' }), 'other');
});
test('högst 300 m från leden', () => assert.deepEqual(kinds(node(1, { amenity: 'bbq' }, 59.005, 18.0051), node(2, { amenity: 'bbq' }, 59.005, 18.0054)), ['fire']));
test('två eldstäder intill varandra blir en, och den med namn behålls', () => {
  const r = pickPlaces([node(1, { leisure: 'firepit' }), node(2, { tourism: 'picnic_site', fireplace: 'yes', name: 'Skogshyddan' }, 59.0051)], line);
  assert.deepEqual(r.map((p) => p.name), ['Skogshyddan']);
});

test('fakta om platsen blir svensk text', () => {
  const [p] = pickPlaces([node(1, { amenity: 'bbq', covered: 'yes', fuel: 'charcoal', wood_provided: 'no', wheelchair: 'yes' })], line);
  assert.deepEqual(p.info, ['Under tak.', 'Grill för kol.', 'Ta med eget bränsle.', 'Tillgänglig med rullstol.']);
});
test('saknas fakta är info tom', () => assert.deepEqual(pickPlaces([node(1, { leisure: 'firepit' })], line)[0].info, []));
test('egna noteringar kommer först', () => assert.deepEqual(pickPlaces([node(1, { amenity: 'bbq', covered: 'yes' })], line, { 'node/1': 'Vid sjön.' })[0].info, ['Vid sjön.', 'Under tak.']));
test('fakta från en dubblett följer med', () => assert.deepEqual(pickPlaces([node(1, { leisure: 'firepit' }), node(2, { amenity: 'bbq', fuel: 'charcoal' })], line)[0].info, ['Grill för kol.']));

test('etapp 1 har kranen, Sandakällan och eldstäder, men inte den förbjudna', () => {
  const { places } = JSON.parse(readFileSync(new URL('../data/etapper.json', import.meta.url))).stages.find((s) => s.ref === '1');
  const ids = places.map((p) => p.id);
  assert.ok(ids.includes('node/9952607410') && ids.includes('node/652065750'));
  assert.ok(places.some((p) => p.kind === 'fire'));
  assert.ok(!ids.includes('node/4525373285'));
});
test('ett vindskydd är värt en längre omväg än en eldstad', () => {
  const shelter = { amenity: 'shelter', shelter_type: 'lean_to' };
  assert.deepEqual(kinds(node(1, shelter, 59.005, 18.03), node(2, shelter, 59.005, 18.04), node(3, { amenity: 'bbq' }, 59.005, 18.03)), ['shelter']); // 1,7 och 2,3 km
});
