// Small helpers for building popups and icons.
const L = window.L;

export function el(tag, text, parent) {
  const node = document.createElement(tag);
  node.textContent = text; // never HTML: the text comes from open databases
  parent.appendChild(node);
  return node;
}
export function link(text, href, parent) {
  const a = el('a', text, parent);
  a.href = href;
  a.target = '_blank';
  a.rel = 'noopener';
  return a;
}
/** An icon on the map. html is always our own code, never text from a database. */
export function iconMarker(pos, label, className, html) {
  const marker = L.marker(pos, { icon: L.divIcon({ className: `place ${className}`, iconSize: [44, 44], popupAnchor: [0, -14], html }) });
  // The element is created anew each time the icon is added to the map.
  return marker.on('add', () => marker.getElement().setAttribute('aria-label', label));
}
export const svgIcon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
