// Picks stops and stations along a stage from OpenStreetMap data.
import { distance, locate, measure } from '../js/geo.js';

const SAME_STOP = 300; // platforms with the same name this close together are the same stop
const TO_ENDS = 4000; // the nearest stop is shown up to this far from the start or finish
const STATION_OFFSET = 2000;
const BUS_OFFSET = 500;
const BUS_SPACING = 1000; // otherwise bus stops fill the map in towns
// The heritage railway at Mariefred, whose stations are not tagged as such in OpenStreetMap.
const MUSEUM_STATIONS = new Set([4455561985, 4455572189, 8957687340, 8957687346]);
const MUSEUM = /museum|museijärnväg|Östra Södermanlands järnväg/i;

function modeOf(t) {
  if (t.highway === 'bus_stop') return 'bus';
  if (t.usage === 'tourism' || t.disused === 'yes' || t.abandoned === 'yes' || MUSEUM.test(`${t.operator ?? ''} ${t.network ?? ''}`)) return null;
  if (t.station === 'subway' || t.subway === 'yes') return 'metro';
  if (['light_rail', 'tram'].includes(t.station) || t.light_rail === 'yes' || t.tram === 'yes') return 'tram';
  return 'train';
}

export function pickStops(elements, points) {
  const cum = measure(points);
  const stops = [];
  for (const e of elements) {
    const mode = modeOf(e.tags);
    const { name } = e.tags;
    if (!mode || !name || MUSEUM_STATIONS.has(e.id)) continue;
    const pos = [e.lat ?? e.center.lat, e.lon ?? e.center.lon];
    if (stops.some((s) => s.name.toLowerCase() === name.toLowerCase() && s.mode === mode && distance(s.pos, pos) < SAME_STOP)) continue;
    const { along, offset } = locate(points, cum, pos);
    if (offset > TO_ENDS) continue;
    stops.push({ name, mode, pos, along: Math.round(along), offset: Math.round(offset) });
  }

  const chosen = new Set(stops.filter((s) => s.mode !== 'bus' && s.offset <= STATION_OFFSET));
  for (const end of [points[0], points.at(-1)]) {
    const near = stops.filter((s) => distance(s.pos, end) <= TO_ENDS).sort((a, b) => distance(a.pos, end) - distance(b.pos, end));
    if (near.length) chosen.add(near[0]);
  }
  for (const s of stops.filter((x) => x.mode === 'bus' && x.offset <= BUS_OFFSET).sort((a, b) => a.offset - b.offset)) {
    const crowded = [...chosen].some((c) => c.mode === 'bus' && Math.abs(c.along - s.along) < BUS_SPACING);
    if (!crowded) chosen.add(s);
  }
  return [...chosen].sort((a, b) => a.along - b.along);
}
