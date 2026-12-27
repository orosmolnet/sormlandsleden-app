// Avgångar från SL:s öppna tjänst (via Trafiklab). Kräver ingen nyckel, men täcker bara SL.
import { distance } from './geo.js';

const API = 'https://transport.integration.sl.se/v1';
const MODES = { METRO: 'Tunnelbana', TRAIN: 'Pendeltåg', BUS: 'Buss', TRAM: 'Spårvagn', SHIP: 'Båt', FERRY: 'Färja' };
const LOOK_AHEAD = 1200; // minuter: på landet går nästa buss ibland först nästa morgon

/** SL har egna nummer på hållplatserna, så vi letar upp rätt med hjälp av namn och plats. */
export function matchSite(stop, sites) {
  const near = sites
    .filter((s) => s.lat != null)
    .map((site) => ({ site, d: distance(stop.pos, [site.lat, site.lon]) }))
    .filter(({ d }) => d < 600)
    .sort((a, b) => a.d - b.d);
  const plain = (name) => name.toLowerCase().replace(/ (station|stn|t-bana)$/, '').trim();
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
      tomorrow: when(d).slice(0, 10) > today,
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

let sites = null; // hämtas en gång, första gången någon trycker på en hållplats
export async function getDepartures(stop) {
  sites ??= getJson('/sites').catch((error) => { sites = null; throw error; });
  const site = matchSite(stop, await sites);
  return site ? upcoming(await getJson(`/sites/${site.id}/departures?forecast=${LOOK_AHEAD}`), stop.mode) : null;
}
