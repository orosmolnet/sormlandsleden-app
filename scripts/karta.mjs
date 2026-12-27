// Räknar ut vilka kartrutor en etapp behöver. En ruta skrivs "nivå/x/y".
import { distance } from '../js/geo.js';

export const DETAIL = 14; // närmaste nivån. Appen förstorar den när man zoomar in mer.
export const OVERVIEW = 12; // hit finns hela området, sedan bara nära leden
const NEAR = 1200; // meter åt varje håll på de närmaste nivåerna
const AROUND = 3000; // meter runt hela etappen på översiktsnivåerna
const STEP = 200; // meter mellan punkterna vi kollar
const LAT_DEGREE = 111320; // meter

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
