// Hur ledens linjer ritas. Streck och färg tillsammans, så att skillnaden syns även för färgblinda.
export const GREEN = '#17603a'; // betyder alltid "gått"
const ORANGE = '#c2410c'; // huvudleden
const PURPLE = '#7e22ce'; // sidoetapper

/** Sidoetapper har kolon i numret, till exempel 5:1. */
export const isSide = (stage) => stage.ref.includes(':');

export function trailStyle(stage, { green = false, selected = false }) {
  const side = isSide(stage);
  const dash = selected ? '12 6' : '7 5';
  return {
    color: green ? GREEN : side ? PURPLE : ORANGE,
    weight: (selected ? 5 : 3) + (green ? 2 : 0),
    opacity: selected || green ? 1 : side ? 0.85 : 0.6,
    dashArray: side ? dash : null,
    lineCap: side ? 'butt' : 'round', // runda ändar fyller igen mellanrummen
  };
}
