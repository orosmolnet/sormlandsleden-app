// Extracts our stops from Sweden's timetable (GTFS) and makes a small file of them.
import { distance } from '../js/geo.js';
import { matchSite } from '../js/departures.js';
import { stopKey } from '../js/timetable.js';

const DAYS = 31; // fits as bits in an integer
const NEAR = 600; // metres, same as matchSite
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** Splits a CSV row. Most rows have no quotes, and then split is enough. */
export function parseRow(row) {
  if (!row.includes('"')) return row.split(',');
  return [...`,${row}`.matchAll(/,(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => (m[1] !== undefined ? m[1].replaceAll('""', '"') : m[2]));
}

// The route types in GTFS: simple numbers (2 train, 3 bus) or extended (100–199 train, 1500s taxi).
function modeOf(type) {
  const n = Number(type);
  if (n === 2 || (n >= 100 && n < 200)) return 'train';
  if (n === 1 || (n >= 400 && n < 700)) return 'metro';
  if (n === 0 || (n >= 900 && n < 1000)) return 'tram';
  if (n === 3 || (n >= 200 && n < 300) || (n >= 700 && n < 900) || (n >= 1500 && n < 1600)) return 'bus';
  return null;
}
// SL's own departures are fetched live, so they are left out at the stops that SL has.
const SL = /^(SL|(AB )?Storstockholms Lokaltrafik)$/i;
const isTaxi = (type) => Number(type) >= 1500 && Number(type) < 1600;

function minutesOf(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/**
 * table(name, columns) returns the rows of a GTFS file as lists with just those columns.
 * stop_times has millions of rows, so it is read once and only rows near our stops are kept.
 */
export async function buildTimetable({ stops, table, from }) {
  const dates = Array.from({ length: DAYS }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 86400000));
  const dayIndex = new Map(dates.map((d, i) => [d.toISOString().slice(0, 10).replaceAll('-', ''), i]));

  const stopNames = new Map();
  const siteOf = new Map(); // platform -> stop
  const sites = new Map();
  for await (const [id, name, lat, lon, parent] of table('stops', ['stop_id', 'stop_name', 'stop_lat', 'stop_lon', 'parent_station'])) {
    stopNames.set(id, name);
    const pos = [Number(lat), Number(lon)];
    if (!stops.some((s) => Math.abs(s.pos[0] - pos[0]) < 0.01 && distance(s.pos, pos) < NEAR)) continue;
    const site = parent || id;
    siteOf.set(id, site);
    if (!sites.has(site) || site === id) sites.set(site, { id: site, name: name.replace(/ \(.*\)$/, ''), lat: pos[0], lon: pos[1], byMode: {} });
  }

  const last = new Map(); // trip -> [sequence, stop] for the last stop of the trip
  const calls = [];
  for await (const [trip, stop, seqText, time, pickup] of table('stop_times', ['trip_id', 'stop_id', 'stop_sequence', 'departure_time', 'pickup_type'])) {
    const seq = Number(seqText);
    const end = last.get(trip);
    if (!end) last.set(trip, [seq, stop]);
    else if (seq > end[0]) { end[0] = seq; end[1] = stop; }
    // pickup_type 1: drop-off only. 2 and 3: the trip must be booked.
    if (siteOf.has(stop) && time && pickup !== '1') calls.push({ trip, site: siteOf.get(stop), seq, minutes: minutesOf(time), book: pickup === '2' || pickup === '3' });
  }

  const wanted = new Set(calls.map((c) => c.trip));
  const trips = new Map();
  const services = new Map();
  for await (const [id, route, service, headsign] of table('trips', ['trip_id', 'route_id', 'service_id', 'trip_headsign'])) {
    if (!wanted.has(id)) continue;
    trips.set(id, { route, service, headsign });
    services.set(service, 0);
  }
  const agencies = new Map();
  for await (const [id, name] of table('agency', ['agency_id', 'agency_name'])) agencies.set(id, name.replace(/ (AB|Sverige AB)$/, ''));
  const routes = new Map();
  for await (const [id, agency, name, type] of table('routes', ['route_id', 'agency_id', 'route_short_name', 'route_type'])) {
    const mode = modeOf(type);
    if (mode) routes.set(id, { mode, sl: SL.test(agencies.get(agency)), taxi: isTaxi(type), title: `${mode === 'train' ? agencies.get(agency) ?? 'Tåg' : isTaxi(type) ? 'Taxi' : 'Buss'} ${name}`.trim() });
  }

  // One bit for each day the trip runs.
  for await (const [service, start, end, ...week] of table('calendar', ['service_id', 'start_date', 'end_date', ...WEEKDAYS])) {
    if (!services.has(service)) continue;
    let days = 0;
    for (const [date, i] of dayIndex) if (date >= start && date <= end && week[dates[i].getUTCDay()] === '1') days |= 1 << i;
    services.set(service, days);
  }
  for await (const [service, date, type] of table('calendar_dates', ['service_id', 'date', 'exception_type'])) {
    const i = dayIndex.get(date);
    if (i === undefined || !services.has(service)) continue;
    services.set(service, type === '1' ? services.get(service) | (1 << i) : services.get(service) & ~(1 << i));
  }

  const lines = new Map();
  for (const c of calls) {
    const trip = trips.get(c.trip);
    const route = trip && routes.get(trip.route);
    const days = trip && services.get(trip.service);
    const [lastSeq, lastStop] = last.get(c.trip);
    if (!route || !days || c.seq === lastSeq) continue; // nobody boards at the terminus
    const text = `${route.title} mot ${trip.headsign || stopNames.get(lastStop)}`;
    if (!lines.has(text)) lines.set(text, lines.size);
    // The same trip may occur several times, from different sources or for different days.
    const mode = (sites.get(c.site).byMode[route.mode === 'bus' ? 'bus' : 'rail'] ??= new Map());
    const key = `${c.minutes} ${lines.get(text)}`;
    const row = mode.get(key) ?? [c.minutes, lines.get(text), 0, 0, route.sl];
    row[2] |= days;
    if (c.book || route.taxi) row[3] = 1;
    mode.set(key, row);
  }

  const result = {};
  for (const stop of stops) {
    const kind = stop.mode === 'bus' ? 'bus' : 'rail';
    const site = matchSite(stop, [...sites.values()].filter((s) => s.byMode[kind]));
    if (!site) continue;
    const rows = [...site.byMode[kind].values()].filter((row) => !(stop.sl && row[4])).sort((a, b) => a[0] - b[0]);
    if (rows.length || !stop.sl) result[stopKey(stop)] = rows;
  }
  // Keep only the lines that are used, renumbered.
  const texts = [...lines.keys()];
  const used = [...new Set(Object.values(result).flatMap((rows) => rows.map((r) => r[1])))].sort((a, b) => a - b);
  const renumber = new Map(used.map((old, i) => [old, i]));
  for (const [key, rows] of Object.entries(result)) result[key] = rows.map(([m, l, d, b]) => (b ? [m, renumber.get(l), d, 1] : [m, renumber.get(l), d]));
  return { from, days: DAYS, lines: used.map((i) => texts[i]), stops: result };
}
