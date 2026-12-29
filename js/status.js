// Decides how far a position can be trusted. The order matters:
// if the position is old or inaccurate, the distance to the trail says nothing.
export const OFF_TRAIL = 50; // metres
export const MAX_AGE = 30000; // milliseconds

export function assess({ accuracy, offset, ageMs }) {
  if (ageMs > MAX_AGE) return 'stale';
  if (accuracy > OFF_TRAIL) return 'inaccurate';
  if (offset > OFF_TRAIL) return 'off';
  return 'ok';
}
