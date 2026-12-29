// How the trail lines are drawn. Dashes and colour together, so that the difference is visible to colour-blind users too.
export const GREEN = '#17603a'; // always means "walked"
const ORANGE = '#c2410c'; // the main trail
const PURPLE = '#7e22ce'; // side stages

/** Side stages have a colon in their number, for example 5:1. */
export const isSide = (stage) => stage.ref.includes(':');

export function trailStyle(stage, { green = false, selected = false }) {
  const side = isSide(stage);
  const dash = selected ? '12 6' : '7 5';
  return {
    color: green ? GREEN : side ? PURPLE : ORANGE,
    weight: (selected ? 5 : 3) + (green ? 2 : 0),
    opacity: selected || green ? 1 : side ? 0.85 : 0.6,
    dashArray: side ? dash : null,
    lineCap: side ? 'butt' : 'round', // round caps would fill the gaps
  };
}
