// Små hjälpare för att bygga rutor och ikoner.
const L = window.L;

export function el(tag, text, parent) {
  const node = document.createElement(tag);
  node.textContent = text; // aldrig HTML: texten kommer från öppna databaser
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
/** En ikon på kartan. html är alltid vår egen kod, aldrig text ur en databas. */
export function iconMarker(pos, label, className, html) {
  const marker = L.marker(pos, { icon: L.divIcon({ className: `place ${className}`, iconSize: [44, 44], popupAnchor: [0, -14], html }) });
  // Elementet skapas på nytt varje gång ikonen läggs på kartan.
  return marker.on('add', () => marker.getElement().setAttribute('aria-label', label));
}
export const svgIcon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
