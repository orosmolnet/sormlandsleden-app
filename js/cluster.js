/**
 * Slår ihop punkter som ligger närmare än radius pixlar från gruppens första punkt.
 * Att mäta från den första, inte från närmaste granne, hindrar en lång rad från att bli en enda grupp.
 */
export function cluster(items, radius) {
  const groups = [];
  for (const item of items) {
    const group = groups.find(([first]) => Math.hypot(first.x - item.x, first.y - item.y) < radius);
    if (group) group.push(item);
    else groups.push([item]);
  }
  return groups;
}
