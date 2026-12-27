// Bakgrundskartan: egna rutor (karta/) som ritas i en stil för vandring.
import { readSaved, save } from './cache.js';
import { readTile, isSaved, saveMap } from './savemap.js';

const L = window.L;
const P = window.protomapsL;
const INDEX = 'karta/index.json';

// --- Stil ---
const kind = (...kinds) => (z, f) => kinds.includes(f.props.kind);
const area = (dataLayer, fill, filter, pattern) => ({ dataLayer, filter, symbolizer: new P.PolygonSymbolizer({ fill, pattern }) });
const stroke = (dataLayer, color, width, filter, more) => ({ dataLayer, filter, symbolizer: new P.LineSymbolizer({ color, width, ...more }) });
const wide = (...stops) => P.exp(1.6, stops); // [zoom, bredd i pixlar]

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

// --- Rutor ---
let index = null;
let known = null; // rutorna som finns, så att vi inte frågar efter andra
async function loadIndex() {
  const saved = (await readSaved(INDEX))?.data;
  const fresh = (async () => {
    const response = await fetch(INDEX, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    await save(INDEX, data);
    return data;
  })();
  if (saved) fresh.catch(() => {}); // den nya gäller nästa gång
  index = saved ?? await fresh;
  known = new Set(index.tiles);
}
const ready = loadIndex().catch(() => {});

// Biblioteket frågar efter en ruta i taget genom getZxy.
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
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, <a href="https://protomaps.com">Protomaps</a>',
  });
  layer.paintRules = rules(); // efter flavor, som annars väljer sin egen stil. Namnen på kartan behåller vi därifrån.
  layer.backgroundColor = '#f3efe4';
  layer.addTo(map);
  window.addEventListener('online', () => layer.redraw()); // rutor som saknades utan täckning
}

// --- Spara-knappen ---
/** Lägger knappen på kartan. Returnerar en funktion som byter etapp. */
export function addSaveButton(map, announce) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'save-map';
  button.hidden = true;
  const control = L.control({ position: 'bottomleft' });
  control.onAdd = () => { L.DomEvent.disableClickPropagation(button); return button; };
  control.addTo(map);

  let current = null;
  const saving = new Map(); // etapp -> andel klar. Man kan byta etapp medan en sparas.
  const failed = new Set();
  const tilesOf = (ref) => index.stages[ref].tiles.map((i) => index.tiles[i]);

  async function show(ref) {
    current = ref;
    await ready;
    const stage = index?.stages[ref];
    if (!stage) { button.hidden = true; return; }
    const saved = !saving.has(ref) && await isSaved(tilesOf(ref));
    if (current !== ref) return; // man hann byta etapp
    const mb = (stage.bytes / 1e6).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    button.hidden = false;
    button.disabled = saved || saving.has(ref);
    if (saving.has(ref)) button.textContent = `Sparar kartan ${Math.floor(saving.get(ref) * 100)} %`;
    else if (saved) button.textContent = '✓ Kartan är sparad';
    else button.textContent = failed.has(ref) ? 'Avbröts. Försök igen' : `Spara kartan (${mb} MB)`;
  }

  button.addEventListener('click', async () => {
    const ref = current;
    if (saving.has(ref)) return;
    failed.delete(ref);
    saving.set(ref, 0);
    show(ref);
    navigator.storage?.persist?.().catch(() => {});
    try {
      await saveMap(tilesOf(ref), (part) => {
        saving.set(ref, part);
        if (current === ref) button.textContent = `Sparar kartan ${Math.floor(part * 100)} %`;
      });
      announce(`Kartan för etapp ${ref} är sparad i mobilen.`);
    } catch {
      failed.add(ref);
      announce('Kartan kunde inte sparas. Kontrollera täckningen och försök igen.');
    }
    saving.delete(ref);
    if (current) show(current);
  });
  return show;
}
