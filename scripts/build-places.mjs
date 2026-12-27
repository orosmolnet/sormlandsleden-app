// Användning: node scripts/build-places.mjs <overpass.json> <etapp.json> <noteringar.json> <utfil>
// Indata hämtas från Overpass API med taggarna i scripts/places.mjs och "out center tags;"
import { readFileSync, writeFileSync } from 'node:fs';
import { pickPlaces } from './places.mjs';

const [input, trailFile, notesFile, output] = process.argv.slice(2);
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const data = read(input);
const places = pickPlaces(data.elements, read(trailFile).points, read(notesFile));
writeFileSync(output, JSON.stringify({ fetched: data.osm3s.timestamp_osm_base.slice(0, 10), places }, null, 1) + '\n');
for (const p of places) console.log(p.kind, p.along, `${p.offset} m`, p.name ?? '', p.id, p.info.join(' '));
