/**
 * Groups points that are closer than radius pixels to the first point of the group.
 * Measuring from the first point, not the nearest neighbour, keeps a long row from becoming a single group.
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
