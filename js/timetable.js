// Departures from the saved timetable, for stops and companies that SL has no times for.
import { dayLabel } from './departures.js';
import { readSaved, save } from './cache.js';

const FILE = 'data/tidtabell.json';
const DAY = 1440; // minutes
const AHEAD = 7 * DAY;
const SHOWN = 6;

export const stopKey = (stop) => `${stop.mode} ${stop.pos.join(' ')}`;
const utc = (date) => Date.parse(`${date}T00:00:00Z`);
const addDays = (date, n) => new Date(utc(date) + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** The first day in the file is the day before it was downloaded. It is included for trips that run past midnight. */
export function isValid(table, date) {
  const index = daysBetween(table.from, date);
  return index >= 0 && index < table.days;
}

/** The next six departures, or null if the stop is missing. now is { date, minutes } in Swedish time, and ahead is in minutes. */
export function nextDepartures(table, stop, now, ahead = AHEAD) {
  const rows = table.stops[stopKey(stop)];
  if (!rows) return null;
  const today = daysBetween(table.from, now.date);
  const found = [];
  for (const [minutes, line, days, book] of rows) {
    for (let day = Math.max(0, today - 1); day < Math.min(table.days, today + 8); day++) {
      // days has one bit per day: bit 0 is the first day in the file.
      if (!((days >>> day) & 1)) continue;
      const wait = (day - today) * DAY + minutes - now.minutes;
      if (wait >= 0 && wait < ahead) found.push({ wait, minutes, day, line, book: Boolean(book) });
    }
  }
  return found.sort((a, b) => a.wait - b.wait).slice(0, SHOWN).map(({ minutes, day, line, book }) => {
    const time = clock(minutes % DAY);
    const date = addDays(table.from, day + Math.floor(minutes / DAY)); // 24:20 is 00:20 the day after
    return { at: `${date}T${time}`, time, planned: time, text: table.lines[line], cancelled: false, day: dayLabel(date, now.date), book, timetable: true };
  });
}

function swedishNow() {
  const [date, time] = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm' }).split(' ');
  const [h, m] = time.split(':').map(Number);
  return { date, minutes: h * 60 + m };
}

async function download() {
  const response = await fetch(FILE, { priority: 'low', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const table = await response.json();
  await save(FILE, table);
  return table;
}

let loading = null;
/** Runs when the app starts, so that the timetable is on the phone before coverage is lost. */
export function loadTimetable() {
  loading ??= (async () => {
    const saved = (await readSaved(FILE))?.data;
    const fresh = download();
    // A saved timetable is used right away, until the new one has been downloaded.
    if (saved && isValid(saved, swedishNow().date)) {
      fresh.then((table) => { loading = Promise.resolve(table); }, () => {});
      return saved;
    }
    return fresh;
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

/** { list, fetched }. list is null if the stop is missing from the timetable. */
export async function getTimetable(stop, ahead) {
  const table = await loadTimetable();
  const now = swedishNow();
  if (!isValid(table, now.date)) throw Object.assign(new Error('för gammal'), { expired: true });
  return { list: nextDepartures(table, stop, now, ahead), fetched: addDays(table.from, 1) };
}
