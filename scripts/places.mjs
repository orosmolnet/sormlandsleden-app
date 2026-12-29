// Picks shelters, fire places and water along a stage from OpenStreetMap data.
import { distance, locate, measure } from '../js/geo.js';

const MAX_OFFSET = 300; // metres from the trail
const SHELTER_OFFSET = 2000; // a roof over your head is worth a longer detour
const SAME_PLACE = 50; // two of the same kind this close together count as one place
const FORBIDDEN = /against .*(regulation|rule)|not allowed|prohibited|förbjud/i;

function kindsOf(t) {
  if (['private', 'no'].includes(t.access) || FORBIDDEN.test(`${t.description ?? ''} ${t.note ?? ''}`)) return [];
  const kinds = [];
  if (t.amenity === 'shelter' && (['lean_to', 'weather_shelter', 'basic_hut'].includes(t.shelter_type) || (!t.shelter_type && !t.building))) kinds.push('shelter');
  if (t.leisure === 'firepit' || t.amenity === 'bbq' || t.fireplace === 'yes' || t.openfire === 'yes') kinds.push('fire');
  // A tap must be tagged as drinking water. A spring is included unless something says otherwise.
  if (t.drinking_water !== 'no' && (t.amenity === 'drinking_water' || t.drinking_water === 'yes' || t.natural === 'spring')) kinds.push('water');
  return kinds;
}

const isUnclearShelter = (t) => t.amenity === 'shelter' && !t.shelter_type && !/vindskydd/i.test(`${t.name ?? ''} ${t.description ?? ''}`);

function waterOf(t) {
  if (t.natural === 'spring') return t.drinking_water === 'yes' ? 'spring' : 'unknown';
  return t.man_made === 'water_tap' || t.amenity === 'drinking_water' ? 'tap' : 'other';
}

function factsOf(t) {
  return [
    isUnclearShelter(t) && 'Oklart vilken sorts skydd det är.',
    t.covered === 'yes' && 'Under tak.',
    t.fuel === 'charcoal' && 'Grill för kol.',
    t.wood_provided === 'no' && 'Ta med eget bränsle.',
    t.wood_provided === 'yes' && 'Ved brukar finnas.',
    t.wheelchair === 'yes' && 'Tillgänglig med rullstol.',
  ].filter(Boolean);
}

/** notes: our own notes, for example { "node/123": "Vid sjön." } */
export function pickPlaces(elements, points, notes = {}) {
  const cum = measure(points);
  const places = [];
  for (const e of elements) {
    const pos = [e.lat ?? e.center.lat, e.lon ?? e.center.lon];
    const { along, offset } = locate(points, cum, pos);
    const id = `${e.type}/${e.id}`;
    const info = [notes[id], ...factsOf(e.tags)].filter(Boolean);
    for (const kind of kindsOf(e.tags)) {
      if (offset > (kind === 'shelter' ? SHELTER_OFFSET : MAX_OFFSET)) continue;
      places.push({
        id, kind, name: e.tags.name ?? null, pos,
        along: Math.round(along), offset: Math.round(offset),
        ...(kind === 'water' && { water: waterOf(e.tags) }), info,
      });
    }
  }
  // Named places first, so that they win over unnamed duplicates.
  places.sort((a, b) => Boolean(b.name) - Boolean(a.name));
  const kept = [];
  for (const p of places) {
    const twin = kept.find((q) => q.kind === p.kind && distance(p.pos, q.pos) < SAME_PLACE);
    if (twin) twin.info = [...new Set([...twin.info, ...p.info])];
    else kept.push({ ...p });
  }
  return kept.sort((a, b) => a.along - b.along);
}
