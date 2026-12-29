// The base map: our own tiles (karta/) drawn in a hiking style.
import { readSaved, save } from './cache.js';
import { isOld, isSaved, readTile, saveLabel, saveMap } from './savemap.js';

const L = window.L;
const P = window.protomapsL;
const INDEX = 'karta/index.json';
const SAVED_FROM = 'karta/sparad'; // stage -> the day its saved map was built

// --- Style ---
const kind = (...kinds) => (z, f) => kinds.includes(f.props.kind);
const area = (dataLayer, fill, filter, pattern) => ({ dataLayer, filter, symbolizer: new P.PolygonSymbolizer({ fill, pattern }) });
const stroke = (dataLayer, color, width, filter, more) => ({ dataLayer, filter, symbolizer: new P.LineSymbolizer({ color, width, ...more }) });
const wide = (...stops) => P.exp(1.6, stops); // [zoom, width in pixels]

function pattern(background, draw) {
  return P.createPattern(16, 16, (canvas, ctx) => {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, 16, 16);
    draw(ctx);
  });
}
function rules() {
  const marsh = pattern('#c9dfc0', (ctx) => {
    ctx.fillStyle = '#4a90b8';
    ctx.fillRect(2, 4, 7, 1.2);
    ctx.fillRect(8, 12, 7, 1.2);
  });
  const rock = pattern('#dedbd2', (ctx) => {
    ctx.fillStyle = '#b5b0a4';
    for (const [x, y] of [[3, 4], [10, 2], [7, 9], [13, 12], [2, 13]]) ctx.fillRect(x, y, 1.8, 1.8);
  });
  const path = wide([12, 0.7], [14, 1.1], [16, 1.8], [18, 3]);
  return [
    area('earth', '#f3efe4'),
    area('landcover', '#c3dcb4', kind('forest')),
    area('landuse', '#e2dfda', kind('residential', 'neighbourhood')),
    area('landuse', '#f1ebc4', kind('farmland', 'farm', 'orchard')),
    area('landuse', '#e0eabf', kind('meadow', 'grassland', 'grass', 'park', 'pitch', 'golf_course', 'recreation_ground')),
    area('landuse', '#b9d6a8', kind('forest', 'wood')),
    area('landuse', '#cfe0b2', kind('scrub')),
    area('landuse', '#f4e6b8', kind('sand', 'beach')),
    area('landuse', '#dedbd2', kind('bare_rock', 'scree'), rock),
    area('landuse', '#c9dfc0', kind('wetland'), marsh),
    area('water', '#9ccbe2', (z, f) => f.geomType === P.GeomType.Polygon),
    stroke('water', '#6fb0d2', wide([11, 0.5], [14, 1.2], [18, 4]), (z, f) => f.geomType === P.GeomType.Line),
    stroke('landuse', '#3f8f4f', 1.5, kind('nature_reserve', 'national_park', 'protected_area'), { opacity: 0.6 }),
    area('buildings', '#a89f94'),
    { ...stroke('roads', '#5d4a36', path, (z, f) => f.props.kind === 'path' && f.props.kind_detail !== 'track', { dash: [5, 3], dashColor: '#5d4a36', dashWidth: path, skip: true }), minzoom: 12 },
    stroke('roads', '#7a6a55', wide([12, 0.8], [14, 1.6], [17, 4]), (z, f) => f.props.kind_detail === 'track'),
    stroke('roads', '#8f887c', wide([11, 0.8], [14, 2.4], [17, 8]), kind('minor_road')),
    stroke('roads', '#fff', wide([11, 0.3], [14, 1.5], [17, 6.5]), kind('minor_road')),
    stroke('roads', '#a8875a', wide([6, 0.8], [12, 3], [15, 6], [18, 16]), kind('major_road', 'highway')),
    stroke('roads', '#ffe2a0', wide([6, 0.4], [12, 2], [15, 4.6], [18, 14]), kind('major_road')),
    stroke('roads', '#f5b87a', wide([6, 0.5], [12, 2], [15, 4.6], [18, 14]), kind('highway')),
    stroke('roads', '#555', wide([8, 0.6], [14, 1.6], [18, 4]), kind('rail')),
    stroke('boundaries', '#9a86a8', 1, undefined, { dash: [6, 4], opacity: 0.5 }),
  ];
}

// --- Tiles ---
let index = null;
let known = null; // the tiles that exist, so that we never ask for others
async function loadIndex() {
  const saved = (await readSaved(INDEX))?.data;
  const fresh = (async () => {
    const response = await fetch(INDEX, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    await save(INDEX, data);
    return data;
  })();
  if (saved) fresh.catch(() => {}); // the new one is used next time
  index = saved ?? await fresh;
  known = new Set(index.tiles);
}
let ready = loadIndex().catch(() => {});

// The library asks for one tile at a time through getZxy.
const source = {
  async getZxy(z, x, y, signal) {
    await ready;
    const tile = `${z}/${x}/${y}`;
    if (known && !known.has(tile)) return undefined;
    const packed = await readTile(tile, signal);
    return { data: await new Response(packed.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() };
  },
};

export function addBasemap(map) {
  const layer = P.leafletLayer({
    url: source, flavor: 'light', lang: 'sv', maxDataZoom: 14, maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <button type="button" id="open-about">Om kartan (inofficiell)</button>',
  });
  layer.paintRules = rules(); // after flavor, which would otherwise pick its own style. The labels on the map are kept from it.
  layer.backgroundColor = '#f3efe4';
  layer.addTo(map);
  window.addEventListener('online', () => {
    if (!index) ready = loadIndex().catch(() => {});
    layer.redraw(); // tiles that were missing without coverage
  });
}

// --- The save button ---
/** Adds the button to the map. Returns a function that switches stage. */
export function addSaveButton(map, announce) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'save-map';
  button.hidden = true;
  const control = L.control({ position: 'bottomleft' });
  control.onAdd = () => { L.DomEvent.disableClickPropagation(button); return button; };
  control.addTo(map);

  let current = null;
  const saving = new Map(); // stage -> share done. The user can switch stage while one is being saved.
  const failed = new Map(); // stage -> 'network' or 'full'
  const oldOnes = new Set(); // stages whose saved map should be updated
  const tilesOf = (ref) => index.stages[ref].tiles.map((i) => index.tiles[i]);

  function write(state) {
    const { text, name } = saveLabel(state);
    button.textContent = text;
    button.setAttribute('aria-label', name);
    button.title = name;
  }
  async function show(ref) {
    current = ref;
    await ready;
    const stage = index?.stages[ref];
    if (!stage) { button.hidden = true; return; }
    const saved = !saving.has(ref) && await isSaved(tilesOf(ref));
    const from = saved && (await readSaved(SAVED_FROM))?.data?.[ref];
    const old = saved && isOld(from || undefined, index.built);
    if (old) oldOnes.add(ref); else oldOnes.delete(ref);
    if (current !== ref) return; // the user switched stage in the meantime
    button.hidden = false;
    button.disabled = (saved && !old) || saving.has(ref);
    write({ ref, bytes: stage.bytes, part: saving.get(ref), saved, old, failed: failed.get(ref) });
  }

  button.addEventListener('click', async () => {
    const ref = current;
    if (saving.has(ref)) return;
    failed.delete(ref);
    const again = oldOnes.has(ref);
    saving.set(ref, 0);
    show(ref);
    navigator.storage?.persist?.().catch(() => {});
    try {
      await saveMap(tilesOf(ref), (part) => {
        saving.set(ref, part);
        if (current === ref) write({ ref, part });
      }, again);
      await save(SAVED_FROM, { ...(await readSaved(SAVED_FROM))?.data, [ref]: index.built });
      announce(`Kartan för etapp ${ref} är sparad i mobilen.`);
    } catch (error) {
      const full = error.name === 'QuotaExceededError';
      failed.set(ref, full ? 'full' : 'network');
      announce(`Kartan kunde inte sparas. ${full ? 'Minnet i mobilen är fullt. Frigör plats' : 'Kontrollera täckningen'} och försök igen.`);
    }
    saving.delete(ref);
    if (current) show(current);
  });
  window.addEventListener('online', () => { if (current) show(current); });
  return show;
}
