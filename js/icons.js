// Visar ikonerna för de valda sorterna och slår ihop dem som ligger tätt till en siffra.
import { cluster } from './cluster.js';
import { el, iconMarker } from './dom.js';

const L = window.L;
const RADIUS = 28; // ungefär en ikons bredd i pixlar
const CLOSEST = 18; // längre in än så hjälper det inte att zooma
const SAME_SPOT = 10; // meter

/** onZoom körs när man zoomar in på en siffra. Returnerar { set, show }. */
export function createIcons(map, onZoom) {
  const numbers = L.layerGroup().addTo(map);
  const lifted = new Set(); // ikoner som egentligen är hopslagna, men vars ruta är öppen
  let icons = [];
  let visible = new Set();

  function openGroup(group, number) {
    const bounds = L.latLngBounds(group.map((i) => i.marker.getLatLng()));
    const spread = map.distance(bounds.getSouthWest(), bounds.getNorthEast());
    if (map.getZoom() < CLOSEST && spread > SAME_SPOT) {
      onZoom();
      const zoom = Math.max(map.getZoom() + 1, Math.min(CLOSEST, map.getBoundsZoom(bounds, false, L.point(80, 80))));
      map.setView(bounds.getCenter(), zoom);
      return;
    }
    // Zoom kan inte skilja dem åt. Då får man välja i en lista.
    const box = document.createElement('div');
    el('strong', `${group.length} platser här`, box);
    for (const icon of group) {
      const button = el('button', icon.label, box);
      button.type = 'button';
      button.addEventListener('click', () => {
        lifted.add(icon);
        icon.marker.addTo(map).openPopup();
      });
    }
    number.bindPopup(box, { maxWidth: 260, maxHeight: 260 }).openPopup();
  }

  function draw() {
    numbers.clearLayers();
    const shown = icons.filter((i) => visible.has(i.category));
    for (const icon of icons) if (!visible.has(icon.category)) { lifted.delete(icon); icon.marker.remove(); }
    for (const icon of shown) Object.assign(icon, map.project(icon.marker.getLatLng()));
    for (const group of cluster(shown, RADIUS)) {
      if (group.length === 1) {
        lifted.delete(group[0]);
        group[0].marker.addTo(map);
        continue;
      }
      for (const icon of group) {
        // En öppen ruta ska inte försvinna bara för att man zoomar ut.
        if (icon.marker.isPopupOpen()) lifted.add(icon);
        else { lifted.delete(icon); icon.marker.remove(); }
      }
      const number = iconMarker(group[0].marker.getLatLng(), `${group.length} platser tätt ihop. Visa dem.`, 'place-number', `<span>${group.length}</span>`);
      number.on('click', () => openGroup(group, number)).addTo(numbers);
    }
  }
  map.on('zoomend', draw);

  return {
    /** Byter ut alla ikoner. Varje ikon är { category, label, marker }. */
    set(next) {
      for (const icon of icons) icon.marker.remove();
      lifted.clear();
      icons = next;
      for (const icon of icons) icon.marker.on('popupclose', () => { if (lifted.delete(icon)) icon.marker.remove(); });
      draw();
    },
    show(categories) {
      visible = categories;
      draw();
    },
  };
}
