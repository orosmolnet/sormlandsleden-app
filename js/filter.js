// Vilka sorters ikoner som visas på kartan.
export const CATEGORIES = [
  { key: 'water', label: 'Vatten' },
  { key: 'shelter', label: 'Vindskydd' },
  { key: 'fire', label: 'Eldstad' },
  { key: 'transit', label: 'Buss & tåg' },
  { key: 'food', label: 'Mat' },
  { key: 'sleep', label: 'Sova' },
];
const DEFAULT = ['water'];

/** Det sparade valet som en mängd, eller standardvalet om inget (eller skräp) är sparat. */
export function readFilter(saved) {
  const keys = Array.isArray(saved) ? saved : DEFAULT;
  return new Set(CATEGORIES.map((c) => c.key).filter((key) => keys.includes(key)));
}
