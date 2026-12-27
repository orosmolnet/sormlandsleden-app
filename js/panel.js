// Panelen under kartan. På stående mobil är den infälld till en låg rad, så att kartan får plats.
const SWIPE = 24; // pixlar. Mindre än så räknas som ett tryck.
export const WARNINGS = ['denied', 'unavailable', 'off', 'inaccurate', 'stale'];

/** Vad som står i raden när resten är infällt. */
export function barText({ kind, text, walked, remaining, length }) {
  if (WARNINGS.includes(kind)) return { text, warning: true };
  if (kind === 'waiting') return { text, warning: false };
  return { text: walked == null ? length : `Gått ${walked} · Kvar ${remaining}`, warning: false };
}

/** true = fäll ut, false = fäll in, null = inget svep. */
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
    toggle.setPointerCapture(event.pointerId); // så att svepet räknas även när det slutar utanför raden
  });
  toggle.addEventListener('pointerup', (event) => {
    const wanted = from == null ? null : swipe(from, event.clientY);
    from = null;
    if (wanted == null) return;
    swiped = true; // efter ett svep kan det också komma ett klick, som inte ska fälla tillbaka
    set(wanted);
  });
  toggle.addEventListener('pointercancel', () => { from = null; });
  toggle.addEventListener('click', (event) => {
    if (swiped && event.detail > 0) { swiped = false; return; } // detail 0 = tangentbord
    set(!open);
  });
  // Svep var som helst på panelen. Raden med toggle sköter sig själv ovan.
  let touch = null;
  panel.addEventListener('touchstart', (event) => {
    // Är listan rullad betyder ett svep neråt att man vill rulla tillbaka.
    const usable = event.touches.length === 1 && panel.scrollTop <= 0 && !toggle.contains(event.target);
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
