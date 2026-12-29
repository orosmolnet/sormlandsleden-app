// Builds karta/ from Protomaps' daily map, which is made from OpenStreetMap data.
// Needs the pmtiles program (https://github.com/protomaps/go-pmtiles) and "npm ci".
// Run: npm run bygg-karta. If pmtiles is not in PATH: PMTILES=/path/to/pmtiles npm run bygg-karta
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { PMTiles } from 'pmtiles';
import { DETAIL, OVERVIEW, stageTiles, tileAt } from './karta.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const pmtiles = process.env.PMTILES ?? 'pmtiles';
const { stages } = JSON.parse(readFileSync(join(root, 'data/etapper.json'), 'utf8'));

// Each daily map is named after its date, and only the last week is kept.
async function newest() {
  for (let back = 0; back < 7; back++) {
    const day = new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);
    const url = `https://build.protomaps.com/${day.replaceAll('-', '')}.pmtiles`;
    if ((await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(20000) })).ok) return { day, url };
  }
  throw new Error('Hittar ingen karta hos Protomaps från den senaste veckan');
}

const wanted = new Map(stages.map((s) => [s.ref, stageTiles(s.points)]));
const temp = mkdtempSync(join(tmpdir(), 'karta-'));
process.on('exit', () => rmSync(temp, { recursive: true, force: true }));

// The area for the details: every level 14 tile that some stage needs, as a small square.
const n = 2 ** DETAIL;
const lon = (x) => (x / n) * 360 - 180;
const lat = (y) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
const inset = 0.1; // stay inside the edge, otherwise the neighbouring tiles are included
const near = new Set([...wanted.values()].flat().filter((t) => t.startsWith(`${DETAIL}/`)));
const coordinates = [...near].map((t) => {
  const [, x, y] = t.split('/').map(Number);
  const [w, e, no, so] = [lon(x + inset), lon(x + 1 - inset), lat(y + inset), lat(y + 1 - inset)];
  return [[[w, so], [e, so], [e, no], [w, no], [w, so]]];
});
writeFileSync(join(temp, 'omrade.json'), JSON.stringify({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates } }));
const points = stages.flatMap((s) => s.points);
const min = (i) => points.reduce((m, p) => Math.min(m, p[i]), Infinity);
const max = (i) => points.reduce((m, p) => Math.max(m, p[i]), -Infinity);
const bbox = [min(1) - 0.2, min(0) - 0.1, max(1) + 0.2, max(0) + 0.1];

const { day, url } = await newest();
console.log(`Hämtar kartan från ${day} …`);
const extract = (file, ...options) => execFileSync(pmtiles, ['extract', url, join(temp, file), ...options], { stdio: ['ignore', 'ignore', 'inherit'] });
extract('oversikt.pmtiles', `--bbox=${bbox.join(',')}`, `--maxzoom=${OVERVIEW}`);
extract('detaljer.pmtiles', `--region=${join(temp, 'omrade.json')}`, `--maxzoom=${DETAIL}`);

async function openMap(file) {
  const handle = await open(join(temp, file));
  return new PMTiles({
    getKey: () => file,
    getBytes: async (offset, length) => {
      const { buffer, bytesRead } = await handle.read(Buffer.alloc(length), 0, length, offset);
      return { data: buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + bytesRead) };
    },
  });
}
const maps = { overview: await openMap('oversikt.pmtiles'), detail: await openMap('detaljer.pmtiles') };

const candidates = new Set([...wanted.values()].flat());
for (let z = 0; z <= OVERVIEW; z++) {
  const [x1, y1] = tileAt([bbox[3], bbox[0]], z);
  const [x2, y2] = tileAt([bbox[1], bbox[2]], z);
  for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) candidates.add(`${z}/${x}/${y}`);
}

const fresh = join(root, 'karta.ny');
rmSync(fresh, { recursive: true, force: true });
const size = new Map();
for (const tile of candidates) {
  const [z, x, y] = tile.split('/').map(Number);
  const found = await maps[z <= OVERVIEW ? 'overview' : 'detail'].getZxy(z, x, y);
  if (!found) continue;
  const packed = gzipSync(Buffer.from(found.data), { level: 9 });
  const file = join(fresh, `${tile}.bin`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, packed);
  size.set(tile, packed.length);
}

const tiles = [...size.keys()];
const number = new Map(tiles.map((t, i) => [t, i]));
const index = { built: day, tiles, stages: {} };
for (const [ref, list] of wanted) {
  const mine = list.filter((t) => size.has(t));
  if (mine.length < list.length * 0.9) throw new Error(`Etapp ${ref} saknar ${list.length - mine.length} av ${list.length} rutor`);
  index.stages[ref] = { bytes: mine.reduce((sum, t) => sum + size.get(t), 0), tiles: mine.map((t) => number.get(t)) };
}
writeFileSync(join(fresh, 'index.json'), JSON.stringify(index));
// Swap only when everything is done, so that half a map never replaces a whole one.
const target = join(root, 'karta');
if (existsSync(target)) rmSync(target, { recursive: true });
renameSync(fresh, target);
const mb = (b) => (b / 1e6).toFixed(1);
const sizes = Object.values(index.stages).map((s) => s.bytes).sort((a, b) => a - b);
console.log(`${tiles.length} rutor, ${mb([...size.values()].reduce((a, b) => a + b, 0))} MB. Per etapp: ${mb(sizes[0])}–${mb(sizes.at(-1))} MB, oftast ${mb(sizes[sizes.length >> 1])} MB`);
