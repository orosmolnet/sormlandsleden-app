// Sparar kartrutor i mobilen, så att kartan fungerar utan täckning.
const AT_ONCE = 6; // samtidiga hämtningar
const CACHE = 'karta'; // börjar inte som i sw.js, så rutorna ligger kvar när appen uppdateras

/**
 * Hämtar och sparar rutorna som saknas. Går någon fel sparas ändå resten, så att nästa försök fortsätter där.
 * has, get och put byts ut i testerna. onProgress får andelen klara, 0 till 1.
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

const urlOf = (tile) => `karta/${tile}.bin`;
const openCache = () => caches.open(CACHE);

async function fetchTile(tile, signal) {
  const response = await fetch(urlOf(tile), { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response;
}

/** En ruta som packad data: den sparade om den finns, annars från nätet. */
export async function readTile(tile, signal) {
  let saved = null;
  try { saved = await (await openCache()).match(urlOf(tile)); } catch { /* privat läge: hämta i stället */ }
  return (saved ?? await fetchTile(tile, signal)).body;
}

export async function isSaved(tiles) {
  try {
    const saved = new Set((await (await openCache()).keys()).map((request) => new URL(request.url).pathname));
    return tiles.every((tile) => saved.has(new URL(urlOf(tile), document.baseURI).pathname));
  } catch { return false; }
}

export async function saveMap(tiles, onProgress) {
  const cache = await openCache();
  await saveTiles(tiles, {
    has: async (tile) => Boolean(await cache.match(urlOf(tile))),
    get: (tile) => fetchTile(tile, AbortSignal.timeout(30000)),
    put: (tile, response) => cache.put(urlOf(tile), response),
    onProgress,
  });
}
