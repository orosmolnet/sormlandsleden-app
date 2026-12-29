// Which kinds of icons are shown on the map.
export const CATEGORIES = [
  { key: 'water', label: 'Vatten' },
  { key: 'shelter', label: 'Vindskydd' },
  { key: 'fire', label: 'Eldstad' },
  { key: 'transit', label: 'Buss & tåg' },
  { key: 'food', label: 'Mat' },
  { key: 'sleep', label: 'Boende' },
];
const DEFAULT = ['water'];

/** The saved choice as a set, or the default if nothing (or junk) is saved. */
export function readFilter(saved) {
  const keys = Array.isArray(saved) ? saved : DEFAULT;
  return new Set(CATEGORIES.map((c) => c.key).filter((key) => keys.includes(key)));
}
