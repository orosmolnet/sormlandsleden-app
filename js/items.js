// Alla platser längs hela leden, så att ikonerna syns var man än tittar på kartan.
const itemsOf = (stage) => [
  ...stage.places.map((item) => ({ type: 'place', category: item.kind, item, stage })),
  ...stage.stops.map((item) => ({ type: 'stop', category: 'transit', item, stage })),
  ...stage.services.map((item) => ({ type: 'service', category: item.kind, item, stage })),
];

/** En plats nära två etapper tas med en gång. Den valda etappen går först, så att avståndet räknas längs den. */
export function allItems(stages, selected) {
  const found = new Map();
  for (const stage of [selected, ...stages.filter((s) => s !== selected)]) {
    for (const entry of itemsOf(stage)) {
      const key = `${entry.category} ${entry.item.pos}`;
      if (!found.has(key)) found.set(key, entry);
    }
  }
  return [...found.values()];
}
