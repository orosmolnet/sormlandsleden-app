import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickStops } from '../scripts/stops.mjs';
import * as departures from '../js/departures.js';

const { matchSite, upcoming } = departures;

// Leden går 10 km rakt norrut. 0,001 grader latitud är cirka 111 m.
const line = [[59, 18], [59.09, 18]];
let id = 0;
const bus = (name, lat, lon = 18.001, more = {}) => ({ type: 'node', id: ++id, lat, lon, tags: { highway: 'bus_stop', name, ...more } });
const station = (name, lat, lon, more = {}) => ({ type: 'node', id: ++id, lat, lon, tags: { railway: 'station', name, ...more } });
const names = (...e) => pickStops(e, line).map((s) => s.name);

test('två hållplatslägen med samma namn blir en hållplats', () => assert.deepEqual(names(bus('Byn', 59.001), bus('Byn', 59.0015)), ['Byn']));
test('hållplats utan namn tas inte med', () => assert.deepEqual(names(bus(undefined, 59.001)), []));
test('närmaste hållplats till start och mål tas med även en bit bort, men inte över 4 km', () => {
  assert.deepEqual(names(bus('Start', 58.98), bus('Längre bort', 58.975), bus('Mål', 59.12)), ['Start', 'Mål']);
  assert.deepEqual(names(bus('För långt', 58.95)), []);
});
test('längs leden: högst 500 m bort och minst 1 km mellan bussarna', () => {
  assert.deepEqual(names(bus('A', 59.001), bus('Tätt', 59.036), bus('B', 59.04, 18.0001), bus('Långt från', 59.06, 18.02), bus('C', 59.089)), ['A', 'B', 'C']);
});
test('stationer inom 2 km tas med och får rätt sort', () => {
  const r = pickStops([station('Tåget', 59.05, 18.02), station('T-banan', 59.03, 18.02, { station: 'subway' })], line);
  assert.deepEqual(r.map((s) => [s.name, s.mode]), [['T-banan', 'metro'], ['Tåget', 'train']]);
});
test('museibanor och nedlagda stationer tas inte med', () => assert.deepEqual(names(station('Museum', 59.05, 18.001, { usage: 'tourism' }), station('Nedlagd', 59.05, 18.001, { disused: 'yes' })), []));

const sites = [{ id: 1, name: 'Björkhagen', lat: 59.291, lon: 18.115 }, { id: 2, name: 'Malmövägen', lat: 59.2912, lon: 18.1161 }];
test('hittar SL-hållplatsen med samma namn, även om en annan är närmare', () => assert.equal(matchSite({ name: 'Björkhagen', pos: [59.2912, 18.116] }, sites).id, 1));
test('annars den närmaste inom 200 m, och ingen om det är längre', () => {
  assert.equal(matchSite({ name: 'Annat', pos: [59.2912, 18.116] }, sites).id, 2);
  assert.equal(matchSite({ name: 'Björkhagen', pos: [59.35, 18.2] }, sites), null);
});
const dep = (over) => ({ destination: 'Skarpnäck', display: '3 min', state: 'EXPECTED', scheduled: '2026-12-27T20:44:30', expected: '2026-12-27T20:46:10', line: { designation: '17', transport_mode: 'METRO' }, ...over });
test('avgång visar förväntad tid, linje och mål', () => assert.deepEqual(upcoming({ departures: [dep()] }, 'metro', '2026-12-27'), [{ time: '20:46', planned: '20:44', text: 'Tunnelbana 17 mot Skarpnäck', cancelled: false, day: '' }]));
test('inställd avgång märks, och tiden är den planerade', () => {
  const [d] = upcoming({ departures: [dep({ state: 'CANCELLED', expected: undefined })] });
  assert.deepEqual([d.time, d.cancelled], ['20:44', true]);
});
test('sorterar på tid och visar högst sex', () => {
  const r = upcoming({ departures: [9, 3, 8, 1, 7, 2, 5].map((m) => dep({ expected: `2026-12-27T21:0${m}:00` })) });
  assert.deepEqual(r.map((d) => d.time), ['21:01', '21:02', '21:03', '21:05', '21:07', '21:08']);
});

const mixed = { departures: [dep(), dep({ line: { designation: '161', transport_mode: 'BUS' }, destination: 'Bagarmossen', expected: '2026-12-27T21:30:00' })] };
test('en busshållplats visar bussar och en station visar spårtrafik, fast SL blandar dem', () => {
  assert.deepEqual(upcoming(mixed, 'bus').map((d) => d.text), ['Buss 161 mot Bagarmossen']);
  assert.deepEqual(upcoming(mixed, 'metro').map((d) => d.text), ['Tunnelbana 17 mot Skarpnäck']);
});
test('går inga tåg visas bussarna, som kan vara ersättningstrafik', () => {
  assert.deepEqual(upcoming({ departures: [mixed.departures[1]] }, 'train').map((d) => d.text), ['Buss 161 mot Bagarmossen']);
});
test('avgång nästa dag märks, så att 08:40 inte tas för i dag', () => {
  const r = upcoming({ departures: [dep(), dep({ expected: '2026-12-28T08:40:00' })] }, 'metro', '2026-12-27');
  assert.deepEqual(r.map((d) => d.day), ['', 'i morgon']);
});
test('namn som bara skiljer i stor bokstav är samma station', () => assert.deepEqual(names(station('Södertälje Syd', 59.05, 18.001), station('Södertälje syd', 59.0505, 18.001)), ['Södertälje Syd']));
test('museistationer som saknar märkning i OpenStreetMap tas inte med', () => {
  assert.deepEqual(names({ ...station('Marielund', 59.05, 18.001), id: 4455561985 }, { ...station('Läggesta nedre', 59.06, 18.001), id: 8957687346 }), []);
});

test('etapp 1 har Björkhagens tunnelbana', () => {
  const { stages } = JSON.parse(readFileSync(new URL('../data/etapper.json', import.meta.url)));
  assert.ok(stages.find((s) => s.ref === '1').stops?.some((s) => s.name === 'Björkhagen' && s.mode === 'metro'));
});

// Låtsas vara SL: svarar med koderna i tur och ordning.
const server = (...codes) => {
  const calls = [];
  return { calls, get: async (url) => { calls.push(url); const status = codes[calls.length - 1]; return { ok: status === 200, status, json: async () => 'svar' }; } };
};
const noWait = async () => {};
test('säger SL att det är för många anrop försöker appen igen', async () => {
  const sl = server(429, 200);
  assert.equal(await departures.getJson('/x', sl.get, noWait), 'svar');
  assert.equal(sl.calls.length, 2);
});
test('efter tre försök ger appen upp och säger att SL är upptaget', async () => {
  const sl = server(429, 429, 429, 200);
  await assert.rejects(departures.getJson('/x', sl.get, noWait), { busy: true });
  assert.equal(sl.calls.length, 3);
});
test('andra fel försöker inte igen', async () => {
  const sl = server(500, 200);
  await assert.rejects(departures.getJson('/x', sl.get, noWait), { busy: false });
  assert.equal(sl.calls.length, 1);
});

// SL svarar ibland 200 med ett tomt eller trasigt svar, fast det finns avgångar.
const answers = (...bodies) => {
  let calls = 0;
  return { count: () => calls, get: async () => ({ ok: true, status: 200, json: async () => bodies[calls++] }) };
};
test('ett tomt eller trasigt svar kollas en gång till', async () => {
  for (const bad of [{ departures: [] }, { message: 'fel' }]) {
    const sl = answers(bad, { departures: ['buss'] });
    assert.deepEqual(await departures.getLiveDepartures('/x', sl.get, noWait), { departures: ['buss'] });
  }
});
test('är svaret tomt två gånger går det inga bussar, och då slutar appen fråga', async () => {
  const sl = answers({ departures: [] }, { departures: [] }, { departures: ['nej'] });
  assert.deepEqual(await departures.getLiveDepartures('/x', sl.get, noWait), { departures: [] });
  assert.equal(sl.count(), 2);
});
test('är svaret trasigt två gånger blir det ett fel, inte "inga avgångar"', async () => {
  const sl = answers({}, {});
  await assert.rejects(departures.getLiveDepartures('/x', sl.get, noWait), { busy: true });
});
