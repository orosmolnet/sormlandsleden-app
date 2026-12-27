// Avgör hur mycket man kan lita på en position. Ordningen är viktig:
// är positionen gammal eller osäker säger avståndet till leden ingenting.
export const OFF_TRAIL = 50; // meter
export const MAX_AGE = 30000; // millisekunder

export function assess({ accuracy, offset, ageMs }) {
  if (ageMs > MAX_AGE) return 'stale';
  if (accuracy > OFF_TRAIL) return 'inaccurate';
  if (offset > OFF_TRAIL) return 'off';
  return 'ok';
}
