// Avgångar ur den sparade tidtabellen, för hållplatser där SL inte har tider.
import { dayLabel } from './departures.js';
import { readSaved, save } from './cache.js';

const FILE = 'data/tidtabell.json';
const DAY = 1440; // minuter
const AHEAD = 7 * DAY;
const SHOWN = 6;

export const stopKey = (stop) => `${stop.mode} ${stop.pos.join(' ')}`;
const utc = (date) => Date.parse(`${date}T00:00:00Z`);
const addDays = (date, n) => new Date(utc(date) + n * 86400000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 86400000);
const clock = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Första dagen i filen är gårdagen när den hämtades. Den är med för turer som går efter midnatt. */
export function isValid(table, date) {
  const index = daysBetween(table.from, date);
  return index >= 0 && index < table.days;
}

/** De sex nästa avgångarna, eller null om hållplatsen saknas. now är { date, minutes } i svensk tid. */
export function nextDepartures(table, stop, now) {
  const rows = table.stops[stopKey(stop)];
  if (!rows) return null;
  const today = daysBetween(table.from, now.date);
  const found = [];
  for (const [minutes, line, days, book] of rows) {
    for (let day = Math.max(0, today - 1); day < Math.min(table.days, today + 8); day++) {
      // days har en bit per dag: bit 0 är första dagen i filen.
      if (!((days >>> day) & 1)) continue;
      const wait = (day - today) * DAY + minutes - now.minutes;
      if (wait >= 0 && wait < AHEAD) found.push({ wait, minutes, day, line, book: Boolean(book) });
    }
  }
  return found.sort((a, b) => a.wait - b.wait).slice(0, SHOWN).map(({ minutes, day, line, book }) => {
    const time = clock(minutes % DAY);
    const date = addDays(table.from, day + Math.floor(minutes / DAY)); // 24:20 är 00:20 dagen efter
    return { time, planned: time, text: table.lines[line], cancelled: false, day: dayLabel(date, now.date), book };
  });
}

function swedishNow() {
  const [date, time] = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Stockholm' }).split(' ');
  const [h, m] = time.split(':').map(Number);
  return { date, minutes: h * 60 + m };
}

async function download() {
  const response = await fetch(FILE, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const table = await response.json();
  await save(FILE, table);
  return table;
}

let loading = null;
/** Körs när appen startar, så att tidtabellen finns i mobilen innan täckningen försvinner. */
export function loadTimetable() {
  loading ??= (async () => {
    const saved = (await readSaved(FILE))?.data;
    const fresh = download();
    // En sparad tidtabell används direkt. Den nya gäller nästa gång appen öppnas.
    if (saved && isValid(saved, swedishNow().date)) { fresh.catch(() => {}); return saved; }
    return fresh;
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

/** { list, fetched }. list är null om hållplatsen saknas i tidtabellen. */
export async function getTimetable(stop) {
  const table = await loadTimetable();
  const now = swedishNow();
  if (!isValid(table, now.date)) throw Object.assign(new Error('för gammal'), { expired: true });
  return { list: nextDepartures(table, stop, now), fetched: addDays(table.from, 1) };
}
