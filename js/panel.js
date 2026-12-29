// The panel below the map. On a phone in portrait it is folded to a low bar, to leave room for the map.
const SWIPE = 24; // pixels. Anything less counts as a tap.
export const WARNINGS = ['denied', 'unavailable', 'off', 'inaccurate', 'stale'];

/** What the bar says while the rest is folded. */
export function barText({ kind, text, walked, remaining, length }) {
  if (WARNINGS.includes(kind)) return { text, warning: true };
  if (kind === 'waiting') return { text, warning: false };
  return { text: walked == null ? length : `Gått ${walked} · Kvar ${remaining}`, warning: false };
}

/** true = unfold, false = fold, null = not a swipe. */
export function swipe(from, to, sideways = 0) {
  const moved = Math.abs(to - from);
  return moved < SWIPE || moved < Math.abs(sideways) ? null : to < from;
}

export function createPanel({ panel, toggle, open, onChange }) {
  let from = null;
  let swiped = false;
  function set(value) {
    if (value === open) return;
    open = value;
    draw();
    onChange(open);
  }
  function draw() {
    panel.classList.toggle('folded', !open);
    toggle.setAttribute('aria-expanded', open);
  }
  toggle.addEventListener('pointerdown', (event) => {
    from = event.clientY;
    swiped = false;
    toggle.setPointerCapture(event.pointerId); // so that the swipe counts even if it ends outside the bar
  });
  toggle.addEventListener('pointerup', (event) => {
    const wanted = from == null ? null : swipe(from, event.clientY);
    from = null;
    if (wanted == null) return;
    swiped = true; // a click may follow a swipe, and must not undo it
    set(wanted);
  });
  toggle.addEventListener('pointercancel', () => { from = null; });
  toggle.addEventListener('click', (event) => {
    if (swiped && event.detail > 0) { swiped = false; return; } // detail 0 = keyboard
    set(!open);
  });
  // Swipes anywhere on the panel. The bar with the toggle is handled above.
  let touch = null;
  panel.addEventListener('touchstart', (event) => {
    // In landscape the bar is hidden and nothing can be folded. If the list is scrolled, a downward swipe means scrolling back.
    const usable = event.touches.length === 1 && toggle.offsetHeight > 0 && panel.scrollTop <= 0 && !toggle.contains(event.target);
    touch = usable ? event.touches[0] : null;
  }, { passive: true });
  panel.addEventListener('touchend', (event) => {
    if (!touch) return;
    const end = event.changedTouches[0];
    const wanted = swipe(touch.clientY, end.clientY, end.clientX - touch.clientX);
    touch = null;
    if (wanted != null) set(wanted);
  }, { passive: true });
  panel.addEventListener('touchcancel', () => { touch = null; }, { passive: true });
  draw();
}
