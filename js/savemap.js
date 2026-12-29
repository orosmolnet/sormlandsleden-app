// Saves map tiles on the phone, so that the map works without coverage.
const AT_ONCE = 6; // simultaneous downloads
const CACHE = 'karta'; // a different prefix than in sw.js, so that the tiles survive app updates

/**
 * Fetches and saves the missing tiles. If one fails the rest are still saved, so that the next attempt continues from there.
 * Tests replace has, get and put. onProgress receives the share done, 0 to 1.
 */
export async function saveTiles(tiles, { has, get, put, onProgress }) {
  const queue = [...tiles];
  let ready = 0;
  let failure = null;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    for (let tile = queue.shift(); tile !== undefined; tile = queue.shift()) {
      try {
        if (!(await has(tile))) await put(tile, await get(tile));
        onProgress(++ready / tiles.length);
      } catch (error) { failure = error; }
    }
  }));
  if (failure) throw failure;
}

/** Short text on the button, and a full name for screen readers. part is the share done while saving. */
export function saveLabel({ ref, bytes, part, saved, old, failed }) {
  const stage = `för etapp ${ref}`;
  if (part != null) {
    const text = `${Math.floor(part * 100)} %`;
    return { text, name: `${text} av kartan ${stage} är sparad` };
  }
  if (saved && !old) return { text: '✓ Sparad', name: `✓ Sparad karta ${stage}` };
  if (failed === 'full') return { text: 'Minnet är fullt', name: `Minnet är fullt. Frigör plats och försök igen att spara kartan ${stage}` };
  if (failed) return { text: 'Försök igen', name: `Försök igen att spara kartan ${stage}` };
  if (saved) return { text: 'Uppdatera karta', name: `Uppdatera karta ${stage}` };
  const mb = (bytes / 1e6).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return { text: 'Spara karta', name: `Spara karta ${stage}, ${mb} MB` };
}

const FIRST_MAP = '2026-12-27'; // maps saved before the date was kept come from this one
const OLD = 90; // days. The map is rebuilt every month, but trails and roads rarely change that fast.
/** savedFrom and built are the days that the saved map and the newest map were built. */
export const isOld = (savedFrom, built) => (Date.parse(built) - Date.parse(savedFrom ?? FIRST_MAP)) / 86400000 >= OLD;

const urlOf = (tile) => `karta/${tile}.bin`;
const openCache = () => caches.open(CACHE);

async function fetchTile(tile, signal) {
  const response = await fetch(urlOf(tile), { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

/** A tile as compressed data: the saved one if there is one, otherwise from the network. */
export async function readTile(tile, signal) {
  let saved = null;
  try { saved = await (await openCache()).match(urlOf(tile)); } catch { /* private mode: fetch instead */ }
  return (saved ?? await fetchTile(tile, signal)).body;
}

export async function isSaved(tiles) {
  try {
    const saved = new Set((await (await openCache()).keys()).map((request) => new URL(request.url).pathname));
    return tiles.every((tile) => saved.has(new URL(urlOf(tile), document.baseURI).pathname));
  } catch { return false; }
}

/** again = true replaces the tiles that are already saved. */
export async function saveMap(tiles, onProgress, again = false) {
  const cache = await openCache();
  await saveTiles(tiles, {
    has: async (tile) => !again && Boolean(await cache.match(urlOf(tile))),
    get: (tile) => fetchTile(tile, AbortSignal.timeout(30000)),
    put: (tile, response) => cache.put(urlOf(tile), response),
    onProgress,
  });
}
