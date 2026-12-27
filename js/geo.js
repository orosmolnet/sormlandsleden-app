// Ren geometri: inget här känner till kartan eller webbläsaren, så allt kan testas för sig.
// En punkt är [latitud, longitud]. "along" är meter längs leden, räknat från Björkhagen.

const RAD = Math.PI / 180;
const EARTH_DIAMETER = 12742000;

// Så långt längs leden får man rimligen ha flyttat sig mellan två positioner.
const WINDOW = 300;
// Så mycket längre bort får den troliga delen av leden ligga jämfört med den närmaste.
const TOLERANCE = 25;

/** Avstånd i meter mellan två punkter (haversine, tar hänsyn till att jorden är rund). */
export function distance(a, b) {
  const x =
    Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2 +
    Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2;
  return EARTH_DIAMETER * Math.asin(Math.sqrt(x));
}

/** Meter från start för varje punkt på linjen. Sista värdet är hela längden. */
export function measure(points) {
  const cum = [0];
  for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + distance(points[i - 1], points[i]));
  return cum;
}

const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Närmaste punkt på sträckan a–b. */
function project(a, b, pos) {
  // En longitudgrad är kortare ju längre norrut man är. cos(latitud) rättar till det.
  const k = Math.cos(pos[0] * RAD);
  const dx = (b[1] - a[1]) * k;
  const dy = b[0] - a[0];
  const length2 = dx * dx + dy * dy;
  const raw = length2 ? ((pos[1] - a[1]) * k * dx + (pos[0] - a[0]) * dy) / length2 : 0;
  const t = Math.min(1, Math.max(0, raw));
  return { t, point: mix(a, b, t) };
}

/**
 * Var på leden är man? Närmaste punkten vinner, men om leden går nära sig själv
 * väljs den del som ligger intill förra positionen (prevAlong).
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

/** Meter gått och kvar. startAlong är platsen man började på. */
export function progress({ along, total, startAlong, reversed }) {
  const walked = reversed ? startAlong - along : along - startAlong;
  return { walked: Math.max(0, walked), remaining: reversed ? along : total - along };
}

/** Den del av linjen som ligger mellan två avstånd från start. */
export function slice(points, cum, from, to) {
  const at = (m) => {
    let i = cum.findIndex((c) => c >= m);
    if (i < 0) i = cum.length - 1;
    if (i === 0) return points[0];
    return mix(points[i - 1], points[i], Math.min(1, (m - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)));
  };
  return [at(from), ...points.filter((_, i) => cum[i] > from && cum[i] < to), at(to)];
}
