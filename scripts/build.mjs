// Bygger data/etapper.json, all data som appen behöver, ur OpenStreetMap.
// Användning: node scripts/build.mjs <leden.json> <platser.json>
// Båda hämtas från Overpass API (https://overpass-api.de/api/interpreter):
//   leden:   [out:json];rel["route"="hiking"]["name"~"Sörmlandsleden"];out body geom;
//   platser: [out:json][bbox:58.45,15.6,59.45,18.4];(nwr["amenity"~"^(shelter|drinking_water|bbq)$"];
//            nwr["leisure"="firepit"];nwr["fireplace"="yes"];nwr["openfire"="yes"];
//            nwr["natural"="spring"];nwr["drinking_water"="yes"];);out center tags;
import { readFileSync, writeFileSync } from 'node:fs';
import { distance } from '../js/geo.js';
import { pickPlaces } from './places.mjs';
import { buildRoute } from './route.mjs';

const MAX_GAP = 50; // större luckor än så ska granskas av en människa
const here = (f) => new URL(f, import.meta.url);
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const [trailFile, placesFile] = process.argv.slice(2);
const trail = read(trailFile);
const { elements } = read(placesFile);
const notes = read(here('../data/noteringar.json'));

const stages = read(here('etapper.json')).map(({ ref, relation: id, from, to, start, officialKm }) => {
  const relation = trail.elements.find((e) => e.id === id);
  const ways = relation.members
    .filter((m) => m.type === 'way' && m.geometry && !['alternative', 'excursion'].includes(m.role))
    .map((m) => m.geometry.map((p) => [p.lat, p.lon]));
  const route = buildRoute(ways, start);
  const gap = route.gaps.find(([a, b]) => b - a > MAX_GAP);
  if (gap) throw new Error(`Etapp ${ref} har en lucka på ${Math.round(gap[1] - gap[0])} m`);
  const points = route.points.map((p) => p.map((n) => Number(n.toFixed(5))));
  const near = elements.filter((e) => distance([e.lat ?? e.center.lat, e.lon ?? e.center.lon], points[0]) < 40000);
  return { ref, from, to, relation: id, officialKm, points, places: pickPlaces(near, points, notes) };
});

const fetched = trail.osm3s.timestamp_osm_base.slice(0, 10);
writeFileSync(here('../data/etapper.json'), JSON.stringify({ fetched, stages }) + '\n');
const count = (kind) => new Set(stages.flatMap((s) => s.places.filter((p) => p.kind === kind).map((p) => p.id))).size;
console.log(`${stages.length} etapper, ${count('shelter')} vindskydd, ${count('fire')} eldstäder, ${count('water')} vatten`);
