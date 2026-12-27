import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTimetable, parseRow } from '../scripts/timetable.mjs';
import { nextDepartures, isValid } from '../js/timetable.js';
import { dayLabel, matchSite } from '../js/departures.js';

// En liten tidtabell i GTFS-format. 28 dec 2026 är en måndag.
const gtfs = {
  stops: [
    { stop_id: 'flen', stop_name: 'Flen station', stop_lat: '59.0570', stop_lon: '16.5880' },
    { stop_id: 'byn', stop_name: 'Byn', stop_lat: '59.1000', stop_lon: '16.6000' },
    { stop_id: 'slut', stop_name: 'Eskilstuna', stop_lat: '59.3700', stop_lon: '16.5000' },
  ],
  agency: [{ agency_id: 'm', agency_name: 'Mälartåg AB' }, { agency_id: 's', agency_name: 'Sörmland' }],
  routes: [
    { route_id: 'tåg', agency_id: 'm', route_short_name: '2168', route_type: '100' },
    { route_id: 'buss', agency_id: 's', route_short_name: '430', route_type: '700' },
    { route_id: 'taxi', agency_id: 's', route_short_name: '900', route_type: '1501' },
  ],
  trips: [
    { trip_id: 't1', route_id: 'tåg', service_id: 'vardag', trip_headsign: 'Västerås' },
    { trip_id: 'b1', route_id: 'buss', service_id: 'vardag', trip_headsign: '' },
    { trip_id: 'b2', route_id: 'buss', service_id: 'extra', trip_headsign: 'Malmköping' },
    { trip_id: 'x1', route_id: 'taxi', service_id: 'extra', trip_headsign: 'Byn' },
  ],
  stop_times: [
    { trip_id: 't1', stop_id: 'flen', stop_sequence: '1', departure_time: '08:10:00', pickup_type: '0' },
    { trip_id: 't1', stop_id: 'slut', stop_sequence: '2', departure_time: '09:00:00', pickup_type: '0' },
    { trip_id: 'b1', stop_id: 'flen', stop_sequence: '1', departure_time: '07:30:00', pickup_type: '0' },
    { trip_id: 'b1', stop_id: 'byn', stop_sequence: '2', departure_time: '07:45:00', pickup_type: '' },
    { trip_id: 'b1', stop_id: 'slut', stop_sequence: '3', departure_time: '08:30:00', pickup_type: '0' },
    { trip_id: 'b2', stop_id: 'flen', stop_sequence: '1', departure_time: '24:20:00', pickup_type: '0' },
    { trip_id: 'b2', stop_id: 'byn', stop_sequence: '2', departure_time: '24:40:00', pickup_type: '0' },
    { trip_id: 'x1', stop_id: 'flen', stop_sequence: '1', departure_time: '10:00:00', pickup_type: '2' },
    { trip_id: 'x1', stop_id: 'byn', stop_sequence: '2', departure_time: '10:20:00', pickup_type: '1' },
    { trip_id: 'x1', stop_id: 'slut', stop_sequence: '3', departure_time: '11:00:00', pickup_type: '1' },
  ],
  calendar: [{ service_id: 'vardag', monday: '1', tuesday: '1', wednesday: '1', thursday: '1', friday: '1', saturday: '0', sunday: '0', start_date: '20261201', end_date: '20270601' }],
  calendar_dates: [
    { service_id: 'vardag', date: '20261229', exception_type: '2' },
    { service_id: 'extra', date: '20261228', exception_type: '1' },
  ],
};
async function* table(name, columns) { for (const row of gtfs[name] ?? []) yield columns.map((c) => row[c] ?? ''); }
const station = { name: 'Flen', mode: 'train', pos: [59.057, 16.588] };
const busStop = { name: 'Flen station', mode: 'bus', pos: [59.0571, 16.5881] };
const village = { name: 'Byn', mode: 'bus', pos: [59.1, 16.6] };
const built = () => buildTimetable({ stops: [station, busStop, village], table, from: '2026-12-27' });
const at = async (stop, date, minutes) => nextDepartures(await built(), stop, { date, minutes });
const short = (list) => list.map((d) => `${d.day} ${d.time} ${d.text}`.trim());

test('stationen visar tåg och busshållplatsen bussar, fast de har samma nummer', async () => {
  assert.deepEqual(short(await at(station, '2026-12-28', 480)).slice(0, 1), ['08:10 Mälartåg 2168 mot Västerås']);
  assert.deepEqual(short(await at(busStop, '2026-12-28', 420)).slice(0, 1), ['07:30 Buss 430 mot Eskilstuna']);
});
test('saknas mål används turens sista hållplats', async () => assert.match((await at(village, '2026-12-28', 0))[0].text, /mot Eskilstuna$/));
test('undantag gäller: ingen tur på tisdag, nästa är på onsdag', async () => {
  assert.deepEqual(short(await at(station, '2026-12-28', 500)).slice(0, 1), ['onsdag 30 december 08:10 Mälartåg 2168 mot Västerås']);
});
test('tur efter midnatt hör till nästa dygn', async () => {
  assert.deepEqual(short(await at(busStop, '2026-12-28', 1400)).slice(0, 1), ['i morgon 00:20 Buss 430 mot Malmköping']);
  assert.deepEqual(short(await at(busStop, '2026-12-29', 5)).slice(0, 1), ['00:20 Buss 430 mot Malmköping']);
});
test('tur som måste förbeställas märks', async () => {
  const taxi = (await at(busStop, '2026-12-28', 590))[0];
  assert.deepEqual([taxi.time, taxi.book], ['10:00', true]);
});
test('där man bara får kliva av, och på ändhållplatsen, visas inget', async () => {
  const list = short(await at(village, '2026-12-28', 0));
  assert.ok(!list.some((d) => d.includes('10:20') || d.includes('00:40')), list.join('; '));
});
test('högst sex, och högst en vecka framåt', async () => {
  const list = await at(station, '2026-12-28', 0);
  assert.equal(list.length, 4); // mån, ons, tors, fre. Nästa måndag är för långt bort.
});
test('hållplats som inte finns i tidtabellen ger null', async () => assert.equal(await at({ name: 'X', mode: 'bus', pos: [1, 1] }, '2026-12-28', 0), null));
test('tidtabellen gäller i 30 dagar, sedan är den för gammal', async () => {
  const t = await built();
  assert.deepEqual(['2026-12-26', '2026-12-28', '2027-01-26', '2027-01-27'].map((d) => isValid(t, d)), [false, true, true, false]);
});

test('rad med citattecken och kommatecken delas rätt', () => assert.deepEqual(parseRow('1,"Flen, station","säg ""hej""",'), ['1', 'Flen, station', 'säg "hej"', '']));
test('dagens namn', () => assert.deepEqual(['2026-12-28', '2026-12-29', '2026-12-31'].map((d) => dayLabel(d, '2026-12-28')), ['', 'i morgon', 'torsdag 31 december']));
test('Nyköping C är samma som Nyköping Centralstation', () => {
  const sites = [{ id: 1, name: 'Tullgatan', lat: 58.755, lon: 16.996 }, { id: 2, name: 'Nyköping Centralstation', lat: 58.7565, lon: 16.996 }];
  assert.equal(matchSite({ name: 'Nyköping C', pos: [58.755, 16.996] }, sites).id, 2);
});
