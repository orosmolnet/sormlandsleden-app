// Pure geometry: nothing here knows about the map or the browser, so everything can be tested on its own.
// A point is [latitude, longitude]. "along" is metres along the stage, counted from its start.

const RAD = Math.PI / 180;
const EARTH_DIAMETER = 12742000;

// How far along the trail one can reasonably have moved between two positions.
const WINDOW = 300;
// How much farther away the likely part of the trail may be than the nearest part.
const TOLERANCE = 25;

/** Distance in metres between two points (haversine, which accounts for the earth being round). */
export function distance(a, b) {
  const x =
    Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2 +
    Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2;
  return EARTH_DIAMETER * Math.asin(Math.sqrt(x));
}

/** Metres from the start for each point on the line. The last value is the full length. */
export function measure(points) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + distance(points[i - 1], points[i]));
  return cum;
}

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** The nearest point on the segment a–b. */
function project(a, b, pos) {
  // A degree of longitude gets shorter farther north. cos(latitude) corrects for that.
  const k = Math.cos(pos[0] * RAD);
  const dx = (b[1] - a[1]) * k;
  const dy = b[0] - a[0];
  const length2 = dx * dx + dy * dy;
  const raw = length2 ? ((pos[1] - a[1]) * k * dx + (pos[0] - a[0]) * dy) / length2 : 0;
  const t = Math.min(1, Math.max(0, raw));
  return { t, point: mix(a, b, t) };
}

/**
 * Where on the trail is the user? The nearest point wins, but where the trail passes close to itself
 * the part next to the previous position (prevAlong) is chosen.
 */
export function locate(points, cum, pos, prevAlong) {
  let best = null;
  let nearby = null;
  for (let i = 1; i < points.length; i++) {
    const { t, point } = project(points[i - 1], points[i], pos);
    const hit = { along: cum[i - 1] + (cum[i] - cum[i - 1]) * t, offset: distance(pos, point), point };
    if (!best || hit.offset < best.offset) best = hit;
    if (prevAlong != null && Math.abs(hit.along - prevAlong) <= WINDOW && (!nearby || hit.offset < nearby.offset)) {
      nearby = hit;
    }
  }
  return nearby && nearby.offset <= best.offset + TOLERANCE ? nearby : best;
}

/** Metres walked and remaining. startAlong is where the user started. */
export function progress({ along, total, startAlong, reversed }) {
  const walked = reversed ? startAlong - along : along - startAlong;
  return { walked: Math.max(0, walked), remaining: reversed ? along : total - along };
}

/** The part of the line between two distances from the start. */
export function slice(points, cum, from, to) {
  const at = (m) => {
    let i = cum.findIndex((c) => c >= m);
    if (i < 0) i = cum.length - 1;
    if (i === 0) return points[0];
    return mix(points[i - 1], points[i], Math.min(1, (m - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)));
  };
  return [at(from), ...points.filter((_, i) => cum[i] > from && cum[i] < to), at(to)];
}
