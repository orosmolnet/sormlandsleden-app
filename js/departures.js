// Departures from SL's open API (through Trafiklab). Needs no key, but only covers SL, Stockholm's public transport.
import { distance } from './geo.js';
import { readSaved, remember, save } from './cache.js';

const API = 'https://transport.integration.sl.se/v1';
const MODES = { METRO: 'Tunnelbana', TRAIN: 'Pendeltåg', BUS: 'Buss', TRAM: 'Spårvagn', SHIP: 'Båt', FERRY: 'Färja' };
export const LOOK_AHEAD = 1190; // minutes: in the countryside the next bus may leave the next morning. Above 1200 SL returns nothing.

/** SL has its own stop numbers, so we find the right one by name and position. */
export function matchSite(stop, sites) {
  const near = sites
    .filter((s) => s.lat != null)
    .map((site) => ({ site, d: distance(stop.pos, [site.lat, site.lon]) }))
    .filter(({ d }) => d < 600)
    .sort((a, b) => a.d - b.d);
  const plain = (name) => name.toLowerCase().replace(/ (station|stn|t-bana|c|central|centralstation)$/, '').trim();
  const sameName = near.find(({ site }) => plain(site.name) === plain(stop.name));
  return (sameName ?? near.find(({ d }) => d < 200))?.site ?? null;
}

// SL mixes all modes at the same stop. Show those that match the icon the user pressed,
// but rather something else than nothing: when trains are not running, the buses may be replacements.
function ofMode(departures, mode, others) {
  const wanted = departures.filter((d) => (d.line.transport_mode === 'BUS') === (mode === 'bus'));
  return wanted.length || others.length ? wanted : departures;
}

const todayInSweden = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });

/** '' for today, otherwise 'i morgon' (tomorrow) or for example 'måndag 4 januari'. */
export function dayLabel(date, today) {
  if (date <= today) return '';
  if (Date.parse(date) - Date.parse(today) === 86400000) return 'i morgon';
  return new Date(date).toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/**
 * Turns SL's answer into the next six departures, ready to show.
 * others are departures from the timetable, for companies that SL does not have.
 */
export function upcoming({ departures }, mode, today = todayInSweden(), others = []) {
  const when = (d) => d.expected ?? d.scheduled;
  // A trip that is in both sources is shown once, with the live time from SL.
  const known = new Set(departures.map((d) => `${d.scheduled.slice(0, 16)} ${d.line.designation}`));
  const extra = others.filter((d) => !known.has(`${d.at} ${d.text.match(/(\S+) mot /)?.[1]}`));
  return ofMode(departures, mode, extra)
    .map((d) => ({
      at: when(d),
      time: when(d).slice(11, 16),
      planned: d.scheduled.slice(11, 16),
      text: `${MODES[d.line.transport_mode] ?? 'Linje'} ${d.line.designation} mot ${d.destination}`,
      cancelled: d.state === 'CANCELLED',
      day: dayLabel(when(d).slice(0, 10), today),
    }))
    .concat(extra)
    .sort((a, b) => a.at.localeCompare(b.at))
    .slice(0, 6)
    .map(({ at, ...d }) => d);
}

const ATTEMPTS = 3;
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Fetches from SL. If the service is busy (429) we wait a little and retry. Tests replace get and wait. */
export async function getJson(path, get = fetch, wait = pause) {
  for (let attempt = 1; ; attempt++) {
    const response = await get(`${API}${path}`, { signal: AbortSignal.timeout(15000) });
    if (response.ok) return response.json();
    const busy = response.status === 429;
    if (!busy || attempt === ATTEMPTS) throw Object.assign(new Error(`HTTP ${response.status}`), { busy });
    await wait(attempt * 1500);
  }
}

/** SL sometimes returns an empty or broken answer although there are departures, so we ask once more before trusting it. */
export async function getLiveDepartures(path, get = fetch, wait = pause) {
  let answer = await getJson(path, get, wait);
  if (!answer.departures?.length) {
    await wait(1500);
    answer = await getJson(path, get, wait);
  }
  if (!Array.isArray(answer.departures)) throw Object.assign(new Error('SL svarade utan avgångar'), { busy: true });
  return answer;
}

// SL's list of stops is large and rarely changes, so it is kept on the phone for a week.
const WEEK = 7 * 86400000;
const getSites = remember(WEEK, async (path) => {
  const saved = await readSaved(path);
  if (saved && Date.now() - saved.time < WEEK) return saved.data;
  const sites = await getJson(path);
  await save(path, sites);
  return sites;
});
// Opening the same stop again within a minute reuses the previous answer.
const getLive = remember(55000, (path) => getLiveDepartures(path));

/** others are departures from the timetable, see upcoming. */
export async function getDepartures(stop, others = []) {
  const site = matchSite(stop, await getSites('/sites'));
  return site ? upcoming(await getLive(`/sites/${site.id}/departures?forecast=${LOOK_AHEAD}`), stop.mode, undefined, others) : null;
}
