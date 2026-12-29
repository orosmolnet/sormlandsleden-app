// Downloads Sweden's timetable (GTFS Sverige 2 from Trafiklab) and writes data/tidtabell.json.
// Run: npm run hamta-tidtabell. The key is read from GTFS_KEY and never printed.
// The default tier allows 50 downloads a month. If you already have the file: node scripts/hamta-tidtabell.mjs sweden.zip
import { spawn, execFileSync } from 'node:child_process';
import { createWriteStream, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { gzipSync } from 'node:zlib';
import { buildTimetable, parseRow } from './timetable.mjs';

const here = (f) => new URL(f, import.meta.url);
const stop = (text) => { console.error(text); process.exit(1); };

async function download(file) {
  const key = process.env.GTFS_KEY?.trim();
  if (!key) stop('Hittar ingen GTFS_KEY. Lägg den i .env, se .env-example.');
  let response;
  try {
    response = await fetch(`https://api.resrobot.se/gtfs/sweden.zip?key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(300000) });
  } catch (error) { stop(`Kunde inte nå Trafiklab (${error.name}).`); } // never the address: it contains the key
  if (!response.ok) stop(`Trafiklab svarade ${response.status}. Kontrollera att nyckeln gäller GTFS Sverige 2.`);
  await pipeline(Readable.fromWeb(response.body), createWriteStream(file));
}

const temp = mkdtempSync(join(tmpdir(), 'tidtabell-'));
process.on('exit', () => rmSync(temp, { recursive: true, force: true }));
let zip = process.argv[2];
if (!zip) {
  zip = join(temp, 'sweden.zip');
  console.log('Hämtar tidtabellen …');
  await download(zip);
}
let files;
try {
  files = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n');
} catch { stop('Det som hämtades är inte en zip-fil. Kontrollera nyckeln.'); }

async function* table(name, columns) {
  const file = `${name}.txt`;
  if (!files.includes(file)) {
    if (name.startsWith('calendar')) return; // one of the two is enough
    throw new Error(`${file} saknas`);
  }
  const unzip = spawn('unzip', ['-p', zip, file], { stdio: ['ignore', 'pipe', 'inherit'] });
  const done = new Promise((resolve, reject) => { unzip.on('error', reject); unzip.on('close', resolve); });
  let index = null;
  for await (const row of createInterface({ input: unzip.stdout, crlfDelay: Infinity })) {
    if (!row) continue;
    const cells = parseRow(row);
    if (index) yield index.map((i) => cells[i] ?? '');
    else {
      const head = cells.map((c) => c.replace(/^\uFEFF/, '').trim());
      index = columns.map((c) => head.indexOf(c));
    }
  }
  if (await done) throw new Error(`${file} gick inte att läsa`);
}

const { stages } = JSON.parse(readFileSync(here('../data/etapper.json'), 'utf8'));
const stops = [...new Map(stages.flatMap((s) => s.stops).map((s) => [`${s.mode} ${s.pos}`, s])).values()];
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
const from = new Date(Date.parse(`${today}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);

console.log('Plockar ut våra hållplatser …');
const result = await buildTimetable({ stops, table, from });
const has = (s) => Boolean(result.stops[`${s.mode} ${s.pos.join(' ')}`]);
const own = stops.filter((s) => !s.sl); // the stops that have no times at all without this file
const found = own.filter(has).length;
// A broken or partial file must never replace a working one.
if (found < own.length / 2) stop(`Bara ${found} av ${own.length} hållplatser hittades. Behåller den gamla filen.`);
const json = `${JSON.stringify(result)}\n`;
const target = here('../data/tidtabell.json');
writeFileSync(here('../data/tidtabell.json.ny'), json);
renameSync(here('../data/tidtabell.json.ny'), target);
console.log(`${found} av ${own.length} hållplatser utanför SL, och ${stops.filter((s) => s.sl && has(s)).length} hos SL med andra bolag, ${Math.round(json.length / 1024)} kB (${Math.round(gzipSync(json).length / 1024)} kB komprimerat)`);
const missing = own.filter((s) => !has(s));
if (missing.length) console.log(`Saknas: ${missing.map((s) => s.name).join(', ')}`);
