// Avgångar från SL:s öppna tjänst (via Trafiklab). Kräver ingen nyckel, men täcker bara SL.
import { distance } from './geo.js';
import { readSaved, remember, save } from './cache.js';

const API = 'https://transport.integration.sl.se/v1';
const MODES = { METRO: 'Tunnelbana', TRAIN: 'Pendeltåg', BUS: 'Buss', TRAM: 'Spårvagn', SHIP: 'Båt', FERRY: 'Färja' };
const LOOK_AHEAD = 1190; // minuter: på landet går nästa buss ibland först nästa morgon. Över 1200 svarar SL tomt.

/** SL har egna nummer på hållplatserna, så vi letar upp rätt med hjälp av namn och plats. */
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

// SL blandar alla trafikslag på samma hållplats. Visa det som hör till ikonen man tryckte på,
// men hellre något annat än ingenting: när tågen står stilla kan bussarna vara ersättningstrafik.
function ofMode(departures, mode) {
  const wanted = departures.filter((d) => (d.line.transport_mode === 'BUS') === (mode === 'bus'));
  return wanted.length ? wanted : departures;
}

const todayInSweden = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });

/** '' för i dag, annars 'i morgon' eller till exempel 'måndag 4 januari'. */
export function dayLabel(date, today) {
  if (date <= today) return '';
  if (Date.parse(date) - Date.parse(today) === 86400000) return 'i morgon';
  return new Date(date).toLocaleDateString('sv-SE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
}

/** Gör om SL:s svar till de sex närmaste avgångarna, färdiga att visa. */
export function upcoming({ departures }, mode, today = todayInSweden()) {
  const when = (d) => d.expected ?? d.scheduled;
  return [...ofMode(departures, mode)]
    .sort((a, b) => when(a).localeCompare(when(b)))
    .slice(0, 6)
    .map((d) => ({
      time: when(d).slice(11, 16),
      planned: d.scheduled.slice(11, 16),
      text: `${MODES[d.line.transport_mode] ?? 'Linje'} ${d.line.designation} mot ${d.destination}`,
      cancelled: d.state === 'CANCELLED',
      day: dayLabel(when(d).slice(0, 10), today),
    }));
}

const ATTEMPTS = 3;
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Hämtar från SL. Är tjänsten upptagen (429) väntar vi lite och försöker igen. get och wait byts ut i testerna. */
export async function getJson(path, get = fetch, wait = pause) {
  for (let attempt = 1; ; attempt++) {
    const response = await get(`${API}${path}`, { signal: AbortSignal.timeout(15000) });
    if (response.ok) return response.json();
    const busy = response.status === 429;
    if (!busy || attempt === ATTEMPTS) throw Object.assign(new Error(`HTTP ${response.status}`), { busy });
    await wait(attempt * 1500);
  }
}

/** SL svarar ibland tomt eller trasigt fast det finns avgångar. Därför frågar vi en gång till innan vi tror på det. */
export async function getLiveDepartures(path, get = fetch, wait = pause) {
  let answer = await getJson(path, get, wait);
  if (!answer.departures?.length) {
    await wait(1500);
    answer = await getJson(path, get, wait);
  }
  if (!Array.isArray(answer.departures)) throw Object.assign(new Error('SL svarade utan avgångar'), { busy: true });
  return answer;
}

// SL:s lista över hållplatser är stor och ändras sällan, så den sparas i mobilen en vecka.
const WEEK = 7 * 86400000;
const getSites = remember(WEEK, async (path) => {
  const saved = await readSaved(path);
  if (saved && Date.now() - saved.time < WEEK) return saved.data;
  const sites = await getJson(path);
  await save(path, sites);
  return sites;
});
// Öppnar man samma hållplats igen inom en minut används förra svaret.
const getLive = remember(55000, (path) => getLiveDepartures(path));

export async function getDepartures(stop) {
  const site = matchSite(stop, await getSites('/sites'));
  return site ? upcoming(await getLive(`/sites/${site.id}/departures?forecast=${LOOK_AHEAD}`), stop.mode) : null;
}
