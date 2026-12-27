// Gör om en etapp från OpenStreetMap till en enda sammanhängande linje.
// Användning: node scripts/build-trail.mjs <overpass.json> <relation-id> <utfil>
// Indata hämtas från Overpass API med: rel(<relation-id>);out body geom;
import { readFileSync, writeFileSync } from 'node:fs';

const [input, id, output] = process.argv.slice(2);
const data = JSON.parse(readFileSync(input, 'utf8'));
const relation = data.elements.find((e) => e.id === Number(id));
if (!relation) throw new Error(`Relation ${id} finns inte i ${input}`);

const ways = relation.members
  .filter((m) => m.type === 'way' && m.geometry)
  .map((m) => m.geometry.map((p) => [p.lat, p.lon]));
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

// Prova att börja i båda ändarna av första biten, och lägg sedan bit till bit.
function join(first) {
  const line = [...first];
  for (const way of ways.slice(1)) {
    if (same(line.at(-1), way[0])) line.push(...way.slice(1));
    else if (same(line.at(-1), way.at(-1))) line.push(...way.toReversed().slice(1));
    else return null;
  }
  return line;
}
const line = join(ways[0]) ?? join(ways[0].toReversed());
if (!line) throw new Error('Etappen har en lucka eller ligger i fel ordning i OpenStreetMap');

const { ref, name, from, to } = relation.tags;
const points = line.map((p) => p.map((n) => Number(n.toFixed(6))));
const fetched = data.osm3s.timestamp_osm_base.slice(0, 10);
writeFileSync(output, JSON.stringify({ ref, name, from, to, osmRelation: relation.id, fetched, points }) + '\n');
console.log(`${name}: ${points.length} punkter, ${from} till ${to}`);
