// Works out which map tiles a stage needs. A tile is written "level/x/y".
import { distance } from '../js/geo.js';

export const DETAIL = 14; // the closest level. The app enlarges it when zooming in further.
export const OVERVIEW = 12; // the whole area is included up to this level, then only near the trail
const NEAR = 1200; // metres in each direction on the closest levels
const AROUND = 3000; // metres around the whole stage on the overview levels
const STEP = 200; // metres between the points we check
const LAT_DEGREE = 111320; // metres

export function tileAt([lat, lon], z) {
  const n = 2 ** z;
  return [
    Math.floor(((lon + 180) / 360) * n),
    Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n),
  ];
}

function addBox(tiles, z, [south, west, north, east], margin) {
  const dLat = margin / LAT_DEGREE;
  const dLon = dLat / Math.cos((south * Math.PI) / 180);
  const [x1, y1] = tileAt([north + dLat, west - dLon], z);
  const [x2, y2] = tileAt([south - dLat, east + dLon], z);
  for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) tiles.add(`${z}/${x}/${y}`);
}

export function stageTiles(points) {
  const tiles = new Set();
  const lats = points.map((p) => p[0]);
  const lons = points.map((p) => p[1]);
  const box = [Math.min(...lats), Math.min(...lons), Math.max(...lats), Math.max(...lons)];
  for (let z = 0; z <= OVERVIEW; z++) addBox(tiles, z, box, AROUND);
  points.forEach((p, i) => {
    const next = points[i + 1] ?? p;
    const steps = Math.max(1, Math.ceil(distance(p, next) / STEP));
    for (let s = 0; s < steps; s++) {
      const lat = p[0] + ((next[0] - p[0]) * s) / steps;
      const lon = p[1] + ((next[1] - p[1]) * s) / steps;
      for (let z = OVERVIEW + 1; z <= DETAIL; z++) addBox(tiles, z, [lat, lon, lat, lon], NEAR);
    }
  });
  return [...tiles];
}
