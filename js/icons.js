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
  let groups = []; // { list, number }, där number finns om flera ikoner slagits ihop

  // Ikonen skapas först när den ska synas. Hela leden har över tusen.
  function markerOf(icon) {
    if (!icon.marker) {
      Object.assign(icon, icon.create());
      icon.marker.on('popupclose', () => { if (lifted.delete(icon)) icon.marker.remove(); });
    }
    return icon.marker;
  }

  function openGroup(group, number) {
    const bounds = L.latLngBounds(group.map((i) => i.pos));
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
      markerOf(icon); // ger också ikonen sitt namn
      const button = el('button', icon.label, box);
      button.type = 'button';
      button.addEventListener('click', () => {
        lifted.add(icon);
        icon.marker.addTo(map).openPopup();
      });
    }
    number.bindPopup(box, { maxWidth: 260, maxHeight: 260 }).openPopup();
  }

  // Räknar om vilka ikoner som slås ihop. Behövs när zoomen, etappen eller filtret ändras.
  function draw() {
    numbers.clearLayers();
    for (const icon of icons) if (!visible.has(icon.category)) { lifted.delete(icon); icon.marker?.remove(); }
    const shown = icons.filter((i) => visible.has(i.category));
    for (const icon of shown) Object.assign(icon, map.project(icon.pos));
    groups = cluster(shown, RADIUS).map((list) => ({ list, number: null }));
    for (const { list } of groups) {
      if (list.length === 1) { lifted.delete(list[0]); continue; }
      for (const icon of list) {
        // En öppen ruta ska inte försvinna bara för att man zoomar ut.
        if (icon.marker?.isPopupOpen()) lifted.add(icon);
        else { lifted.delete(icon); icon.marker?.remove(); }
      }
    }
    place();
  }
  // Lägger ut det som syns i kartan just nu, plus en bit utanför kanten.
  function place() {
    const area = map.getBounds().pad(0.3);
    for (const group of groups) {
      const { list } = group;
      const inside = area.contains(list[0].pos);
      if (list.length === 1) {
        if (inside) markerOf(list[0]).addTo(map);
        else if (!list[0].marker?.isPopupOpen()) list[0].marker?.remove();
      } else if (inside) {
        if (!group.number) {
          group.number = iconMarker(list[0].pos, `${list.length} platser tätt ihop. Visa dem.`, 'place-number', `<span>${list.length}</span>`);
          group.number.on('click', () => openGroup(list, group.number));
        }
        group.number.addTo(numbers);
      } else if (group.number && !group.number.isPopupOpen()) numbers.removeLayer(group.number);
    }
  }
  map.on('zoomend', draw);
  map.on('moveend', place);

  return {
    /** Byter ut alla ikoner. Varje ikon är { category, pos, create }, där create ger { label, marker }. */
    set(next) {
      for (const icon of icons) icon.marker?.remove();
      lifted.clear();
      icons = next;
      draw();
    },
    show(categories) {
      visible = categories;
      draw();
    },
  };
}
