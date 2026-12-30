// Builds data/etapper.json, all the data the app needs, from OpenStreetMap.
// Usage: node scripts/build.mjs <trail.json> <places.json> <stops.json> <services.json> <sl.json>
// The first four come from the Overpass API (https://overpass-api.de/api/interpreter):
//   trail:    [out:json];rel["route"="hiking"]["name"~"Sörmlandsleden"];out body geom;
//   places:   [out:json][bbox:58.45,15.6,59.45,18.4];(nwr["amenity"~"^(shelter|drinking_water|bbq)$"];
//            nwr["leisure"="firepit"];nwr["fireplace"="yes"];nwr["openfire"="yes"];
//            nwr["natural"="spring"];nwr["drinking_water"="yes"];);out center tags;
//   stops:    [out:json][bbox:58.55,16.1,59.42,18.35];(node["highway"="bus_stop"];
//            nwr["railway"~"^(station|halt)$"];);out center tags;
//   services: [out:json][bbox:58.45,15.6,59.45,18.4];(nwr["amenity"~"^(cafe|restaurant|fast_food|pub)$"];
//            nwr["shop"~"^(supermarket|convenience|bakery|farm)$"];
//            nwr["tourism"~"^(hostel|hotel|guest_house|motel|camp_site|chalet|wilderness_hut|alpine_hut)$"];);out center tags;
// sl.json is https://transport.integration.sl.se/v1/sites and is only used to mark
// which stops SL has departures for. None of its content is stored.
import { resolve4, resolve6 } from 'node:dns/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import { distance } from '../js/geo.js';
import { pickPlaces } from './places.mjs';
import { buildRoute, replaceStart } from './route.mjs';
import { pickStops } from './stops.mjs';
import { dropDeadLinks, pickServices } from './services.mjs';
import { matchSite } from '../js/departures.js';

const MAX_GAP = 50; // larger gaps than this must be reviewed by a human
const here = (f) => new URL(f, import.meta.url);
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
const [trailFile, placesFile, stopsFile, serviceFile, slFile] = process.argv.slice(2);
const trail = read(trailFile);
const { elements } = read(placesFile);
const stopElements = read(stopsFile).elements;
const serviceElements = read(serviceFile).elements;
const slSites = read(slFile);
const notes = read(here('../data/noteringar.json'));

const stages = read(here('etapper.json')).map(({ ref, relation: id, from, to, start, opening, officialKm }) => {
  const relation = trail.elements.find((e) => e.id === id);
  const ways = relation.members
    .filter((m) => m.type === 'way' && m.geometry && !['alternative', 'excursion'].includes(m.role))
    .map((m) => m.geometry.map((p) => [p.lat, p.lon]));
  const route = buildRoute(ways, start);
  const gap = route.gaps.find(([a, b]) => b - a > MAX_GAP);
  if (gap) throw new Error(`Etapp ${ref} har en lucka på ${Math.round(gap[1] - gap[0])} m`);
  // opening: 55:1 lost its first part, from Sillekrog, in 2026 (sormlandsleden.se). Remove it when OpenStreetMap has the new route.
  const line = opening ? replaceStart(route.points, opening) : route.points;
  const points = line.map((p) => p.map((n) => Number(n.toFixed(5))));
  const near = (list) => list.filter((e) => distance([e.lat ?? e.center.lat, e.lon ?? e.center.lon], points[0]) < 40000);
  const stops = pickStops(near(stopElements), points).map((s) => ({ ...s, sl: matchSite(s, slSites) !== null }));
  return { ref, from, to, relation: id, officialKm, points, places: pickPlaces(near(elements), points, notes), stops, services: pickServices(near(serviceElements), points) };
});

// ENODATA means that the domain exists but has no IPv4 address. It may still have an IPv6 address.
const lookup = (host) => resolve4(host).catch((error) => { if (error.code === 'ENODATA') return resolve6(host); throw error; });
const dead = await dropDeadLinks(stages, lookup);
if (dead.length) console.log(`Länkar till domäner som inte finns är borttagna: ${dead.join(', ')}`);
const fetched = trail.osm3s.timestamp_osm_base.slice(0, 10);
writeFileSync(here('../data/etapper.json'), JSON.stringify({ fetched, stages }) + '\n');
const count = (kind) => new Set(stages.flatMap((s) => s.places.filter((p) => p.kind === kind).map((p) => p.id))).size;
console.log(`${stages.length} etapper, ${count('shelter')} vindskydd, ${count('fire')} eldstäder, ${count('water')} vatten, ${stages.reduce((n, s) => n + s.stops.length, 0)} hållplatser, ${stages.reduce((n, s) => n + s.services.length, 0)} ställen för mat och sömn`);
