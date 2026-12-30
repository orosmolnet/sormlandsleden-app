// Puts the pieces from OpenStreetMap together like a jigsaw into a single line from start to finish.
// The pieces may be in the wrong order, reversed, have spurs or lack a link between them.
import { distance, locate, measure } from '../js/geo.js';

const key = (p) => `${p[0]},${p[1]}`;
const lengthOf = (g) => measure(g).at(-1);

/** Splits pieces where another piece starts or ends, so that every junction is at an end. */
function splitWays(ways) {
  const ends = new Set(ways.flatMap((g) => [key(g[0]), key(g.at(-1))]));
  return ways.flatMap((g) => {
    const parts = [];
    let from = 0;
    for (let i = 1; i < g.length; i++) {
      if (i === g.length - 1 || ends.has(key(g[i]))) {
        parts.push(g.slice(from, i + 1));
        from = i;
      }
    }
    return parts;
  });
}

const degrees = (edges) => {
  const d = new Map();
  for (const e of edges) for (const k of [e.a, e.b]) d.set(k, (d.get(k) ?? 0) + 1);
  return d;
};

function componentOf(edges, start) {
  const seen = new Set([start]);
  for (let grew = true; grew;) {
    grew = false;
    for (const e of edges) if (seen.has(e.a) !== seen.has(e.b)) { seen.add(e.a).add(e.b); grew = true; }
  }
  return seen;
}

/** Connects loose parts with the shortest link, and remembers that the link is a gap. */
function bridge(edges, pos) {
  for (;;) {
    const first = componentOf(edges, edges[0].a);
    const deg = degrees(edges);
    const all = [...deg.keys()];
    const outside = all.filter((k) => !first.has(k));
    if (!outside.length) return;
    let best = null;
    for (const a of first) for (const b of outside) {
      // Rather between two loose ends than in the middle of a piece.
      const cost = distance(pos.get(a), pos.get(b)) + (deg.get(a) % 2 ? 0 : 200) + (deg.get(b) % 2 ? 0 : 200);
      if (!best || cost < best.cost) best = { a, b, cost };
    }
    const g = [pos.get(best.a), pos.get(best.b)];
    edges.push({ a: best.a, b: best.b, g, length: lengthOf(g), gap: true });
  }
}

function shortestPath(edges, from, to) {
  const best = new Map([[from, { cost: 0, path: [] }]]);
  const queue = new Set([from]);
  while (queue.size) {
    const k = [...queue].reduce((x, y) => (best.get(y).cost < best.get(x).cost ? y : x));
    queue.delete(k);
    if (k === to) return best.get(k);
    for (const e of edges) {
      const next = e.a === k ? e.b : e.b === k ? e.a : null;
      if (next == null) continue;
      const cost = best.get(k).cost + e.length;
      if (cost < (best.get(next)?.cost ?? Infinity)) {
        best.set(next, { cost, path: [...best.get(k).path, e] });
        queue.add(next);
      }
    }
  }
  return null;
}

/** Walks every piece exactly once (Hierholzer's algorithm for an Eulerian path). */
function trail(edges, start) {
  const left = new Set(edges);
  const walk = (from) => {
    const out = [];
    for (let k = from; ;) {
      const e = [...left].find((x) => x.a === k || x.b === k);
      if (!e) return out;
      left.delete(e);
      const forward = e.a === k;
      out.push({ e, from: k, g: forward ? e.g : e.g.toReversed() });
      k = forward ? e.b : e.a;
    }
  };
  const steps = walk(start);
  for (let i = 0; i < steps.length; i++) {
    const detour = walk(steps[i].from);
    if (detour.length) { steps.splice(i, 0, ...detour); i--; }
  }
  return { steps, complete: left.size === 0 };
}

/**
 * ways: lists of [lat, lon]. startNear: approximate starting point.
 * Returns { points, gaps: [[from, to] in metres], dropped: removed spurs in metres }.
 */
export function buildRoute(ways, startNear) {
  const pos = new Map();
  let edges = splitWays(ways).map((g) => {
    const e = { a: key(g[0]), b: key(g.at(-1)), g, length: lengthOf(g) };
    pos.set(e.a, g[0]).set(e.b, g.at(-1));
    return e;
  });
  // A detached ring next to the trail, for example around a rest area, is not part of the walk.
  const deg = degrees(edges);
  const isRing = (e) => [...componentOf(edges, e.a)].every((k) => deg.get(k) % 2 === 0);
  const open = edges.filter((e) => !isRing(e));
  if (open.length) edges = open;
  bridge(edges, pos);

  // A line has exactly two loose ends, a loop has none. If there are more, the rest are spurs:
  // remove as little as possible until two ends remain.
  let dropped = 0;
  const odd = () => [...degrees(edges)].filter(([, d]) => d % 2).map(([k]) => k);
  while (odd().length > 2) {
    const ends = odd();
    let best = null;
    for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) {
      const s = shortestPath(edges, ends[i], ends[j]);
      const rest = edges.filter((e) => !s.path.includes(e));
      if (!rest.length || componentOf(rest, rest[0].a).size !== degrees(rest).size) continue;
      if (!best || s.cost < best.cost) best = { ...s, rest };
    }
    if (!best) throw new Error('Kan inte lägga bitarna till en linje');
    dropped += best.cost;
    edges = best.rest;
  }

  const candidates = odd().length ? odd() : [...degrees(edges).keys()];
  const start = candidates.reduce((x, y) => (distance(pos.get(y), startNear) < distance(pos.get(x), startNear) ? y : x));
  const { steps, complete } = trail(edges, start);
  if (!complete) throw new Error('Alla bitar kom inte med');

  const points = [steps[0].g[0]];
  const gaps = [];
  let along = 0;
  for (const { e, g } of steps) {
    points.push(...g.slice(1));
    if (e.gap) gaps.push([along, along + e.length]);
    along += e.length;
  }
  return { points, gaps, dropped };
}

/** Used when a stage has been given a new start that OpenStreetMap does not have yet. The last point of opening is on the route. */
export function replaceStart(points, opening) {
  const cum = measure(points);
  const { along, offset } = locate(points, cum, opening.at(-1));
  if (offset > 5) throw new Error(`Den nya starten ansluter inte till leden (${Math.round(offset)} m bort)`);
  return [...opening, ...points.filter((_, i) => cum[i] > along + 1)];
}
