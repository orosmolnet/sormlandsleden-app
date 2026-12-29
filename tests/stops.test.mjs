import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickStops } from '../scripts/stops.mjs';
import * as departures from '../js/departures.js';

const { matchSite, upcoming } = departures;

// The trail runs 10 km due north. 0.001 degrees of latitude is about 111 m.
const line = [[59, 18], [59.09, 18]];
let id = 0;
const bus = (name, lat, lon = 18.001, more = {}) => ({ type: 'node', id: ++id, lat, lon, tags: { highway: 'bus_stop', name, ...more } });
const station = (name, lat, lon, more = {}) => ({ type: 'node', id: ++id, lat, lon, tags: { railway: 'station', name, ...more } });
const names = (...e) => pickStops(e, line).map((s) => s.name);

test('two platforms with the same name become one stop', () => assert.deepEqual(names(bus('Byn', 59.001), bus('Byn', 59.0015)), ['Byn']));
test('a stop without a name is excluded', () => assert.deepEqual(names(bus(undefined, 59.001)), []));
test('the stop nearest the start and finish is included even some way off, but not beyond 4 km', () => {
  assert.deepEqual(names(bus('Start', 58.98), bus('Längre bort', 58.975), bus('Mål', 59.12)), ['Start', 'Mål']);
  assert.deepEqual(names(bus('För långt', 58.95)), []);
});
test('along the trail: at most 500 m away and at least 1 km between the buses', () => {
  assert.deepEqual(names(bus('A', 59.001), bus('Tätt', 59.036), bus('B', 59.04, 18.0001), bus('Långt från', 59.06, 18.02), bus('C', 59.089)), ['A', 'B', 'C']);
});
test('stations within 2 km are included and get the right kind', () => {
  const r = pickStops([station('Tåget', 59.05, 18.02), station('T-banan', 59.03, 18.02, { station: 'subway' })], line);
  assert.deepEqual(r.map((s) => [s.name, s.mode]), [['T-banan', 'metro'], ['Tåget', 'train']]);
});
test('heritage railways and closed stations are excluded', () => assert.deepEqual(names(station('Museum', 59.05, 18.001, { usage: 'tourism' }), station('Nedlagd', 59.05, 18.001, { disused: 'yes' })), []));

const sites = [{ id: 1, name: 'Björkhagen', lat: 59.291, lon: 18.115 }, { id: 2, name: 'Malmövägen', lat: 59.2912, lon: 18.1161 }];
test('finds the SL stop with the same name, even if another one is closer', () => assert.equal(matchSite({ name: 'Björkhagen', pos: [59.2912, 18.116] }, sites).id, 1));
test('otherwise the nearest within 200 m, and none if it is farther', () => {
  assert.equal(matchSite({ name: 'Annat', pos: [59.2912, 18.116] }, sites).id, 2);
  assert.equal(matchSite({ name: 'Björkhagen', pos: [59.35, 18.2] }, sites), null);
});
const dep = (over) => ({ destination: 'Skarpnäck', display: '3 min', state: 'EXPECTED', scheduled: '2026-12-27T20:44:30', expected: '2026-12-27T20:46:10', line: { designation: '17', transport_mode: 'METRO' }, ...over });
test('a departure shows expected time, line and destination', () => assert.deepEqual(upcoming({ departures: [dep()] }, 'metro', '2026-12-27'), [{ time: '20:46', planned: '20:44', text: 'Tunnelbana 17 mot Skarpnäck', cancelled: false, day: '' }]));
test('a cancelled departure is marked, and the time is the planned one', () => {
  const [d] = upcoming({ departures: [dep({ state: 'CANCELLED', expected: undefined })] });
  assert.deepEqual([d.time, d.cancelled], ['20:44', true]);
});
test('sorts by time and shows at most six', () => {
  const r = upcoming({ departures: [9, 3, 8, 1, 7, 2, 5].map((m) => dep({ expected: `2026-12-27T21:0${m}:00` })) });
  assert.deepEqual(r.map((d) => d.time), ['21:01', '21:02', '21:03', '21:05', '21:07', '21:08']);
});

const mixed = { departures: [dep(), dep({ line: { designation: '161', transport_mode: 'BUS' }, destination: 'Bagarmossen', expected: '2026-12-27T21:30:00' })] };
test('a bus stop shows buses and a station shows rail, although SL mixes them', () => {
  assert.deepEqual(upcoming(mixed, 'bus').map((d) => d.text), ['Buss 161 mot Bagarmossen']);
  assert.deepEqual(upcoming(mixed, 'metro').map((d) => d.text), ['Tunnelbana 17 mot Skarpnäck']);
});
test('if no trains run the buses are shown, as they may be replacements', () => {
  assert.deepEqual(upcoming({ departures: [mixed.departures[1]] }, 'train').map((d) => d.text), ['Buss 161 mot Bagarmossen']);
});
test('a departure the next day is marked, so that 08:40 is not mistaken for today', () => {
  const r = upcoming({ departures: [dep(), dep({ expected: '2026-12-28T08:40:00' })] }, 'metro', '2026-12-27');
  assert.deepEqual(r.map((d) => d.day), ['', 'i morgon']);
});
test('names that differ only in case are the same station', () => assert.deepEqual(names(station('Södertälje Syd', 59.05, 18.001), station('Södertälje syd', 59.0505, 18.001)), ['Södertälje Syd']));
test('heritage stations not tagged as such in OpenStreetMap are excluded', () => {
  assert.deepEqual(names({ ...station('Marielund', 59.05, 18.001), id: 4455561985 }, { ...station('Läggesta nedre', 59.06, 18.001), id: 8957687346 }), []);
});

test('stage 1 has the Björkhagen metro station', () => {
  const { stages } = JSON.parse(readFileSync(new URL('../data/etapper.json', import.meta.url)));
  assert.ok(stages.find((s) => s.ref === '1').stops?.some((s) => s.name === 'Björkhagen' && s.mode === 'metro'));
});

// Pretends to be SL: answers with the codes in turn.
const server = (...codes) => {
  const calls = [];
  return { calls, get: async (url) => { calls.push(url); const status = codes[calls.length - 1]; return { ok: status === 200, status, json: async () => 'svar' }; } };
};
const noWait = async () => {};
test('if SL says there are too many calls, the app tries again', async () => {
  const sl = server(429, 200);
  assert.equal(await departures.getJson('/x', sl.get, noWait), 'svar');
  assert.equal(sl.calls.length, 2);
});
test('after three attempts the app gives up and says that SL is busy', async () => {
  const sl = server(429, 429, 429, 200);
  await assert.rejects(departures.getJson('/x', sl.get, noWait), { busy: true });
  assert.equal(sl.calls.length, 3);
});
test('other errors are not retried', async () => {
  const sl = server(500, 200);
  await assert.rejects(departures.getJson('/x', sl.get, noWait), { busy: false });
  assert.equal(sl.calls.length, 1);
});

// SL sometimes answers 200 with an empty or broken body although there are departures.
const answers = (...bodies) => {
  let calls = 0;
  return { count: () => calls, get: async () => ({ ok: true, status: 200, json: async () => bodies[calls++] }) };
};
test('an empty or broken answer is checked once more', async () => {
  for (const bad of [{ departures: [] }, { message: 'fel' }]) {
    const sl = answers(bad, { departures: ['buss'] });
    assert.deepEqual(await departures.getLiveDepartures('/x', sl.get, noWait), { departures: ['buss'] });
  }
});
test('if the answer is empty twice there are no buses, and the app stops asking', async () => {
  const sl = answers({ departures: [] }, { departures: [] }, { departures: ['nej'] });
  assert.deepEqual(await departures.getLiveDepartures('/x', sl.get, noWait), { departures: [] });
  assert.equal(sl.count(), 2);
});
test('if the answer is broken twice it is an error, not "no departures"', async () => {
  const sl = answers({}, {});
  await assert.rejects(departures.getLiveDepartures('/x', sl.get, noWait), { busy: true });
});
test('departures from other companies are merged by time, and replace the buses at a station', () => {
  const other = (at, text) => ({ at, time: at.slice(11), planned: at.slice(11), text, cancelled: false, day: '', timetable: true });
  const bus = dep({ line: { designation: '161', transport_mode: 'BUS' }, destination: 'Bagarmossen' });
  const list = (departures, ...others) => upcoming({ departures }, 'train', '2026-12-27', others).map((d) => `${d.time} ${d.text}`);
  assert.deepEqual(list([bus], other('2026-12-27T21:00', 'Mälartåg 2168 mot Västerås')), ['21:00 Mälartåg 2168 mot Västerås']);
  assert.deepEqual(list([dep(), bus], other('2026-12-27T20:30', 'SJ 400 mot Göteborg')), ['20:30 SJ 400 mot Göteborg', '20:46 Tunnelbana 17 mot Skarpnäck']);
  // The same trip in both sources is shown once, with the live time.
  assert.deepEqual(list([dep()], other('2026-12-27T20:44', 'Tåg 17 mot Skarpnäck')), ['20:46 Tunnelbana 17 mot Skarpnäck']);
  assert.deepEqual(list([bus]), ['20:46 Buss 161 mot Bagarmossen']);
});
