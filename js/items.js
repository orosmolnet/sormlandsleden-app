// All places along the whole trail, so that the icons are visible wherever the user looks on the map.
const itemsOf = (stage) => [
  ...stage.places.map((item) => ({ type: 'place', category: item.kind, item, stage })),
  ...stage.stops.map((item) => ({ type: 'stop', category: 'transit', item, stage })),
  ...stage.services.map((item) => ({ type: 'service', category: item.kind, item, stage })),
];

/** A place near two stages is included once. The selected stage goes first, so that distances are counted along it. */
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
