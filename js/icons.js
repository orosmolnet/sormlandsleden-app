// Shows the icons of the selected kinds and merges those that are close together into a number.
import { cluster } from './cluster.js';
import { el, iconMarker } from './dom.js';

const L = window.L;
const RADIUS = 28; // roughly the width of an icon in pixels
const CLOSEST = 18; // zooming in further than this does not help
const SAME_SPOT = 10; // metres

/** onZoom runs when zooming in on a number. Returns { set, show }. */
export function createIcons(map, onZoom) {
  const numbers = L.layerGroup().addTo(map);
  const lifted = new Set(); // icons that are really merged, but whose popup is open
  let icons = [];
  let visible = new Set();
  let groups = []; // { list, number }, where number is set if several icons were merged

  // The icon is not created until it is about to be shown. The whole trail has over a thousand.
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
    // Zooming cannot separate them. Let the user pick from a list instead.
    const box = document.createElement('div');
    el('strong', `${group.length} platser här`, box);
    for (const icon of group) {
      markerOf(icon); // also gives the icon its label
      const button = el('button', icon.label, box);
      button.type = 'button';
      button.addEventListener('click', () => {
        lifted.add(icon);
        icon.marker.addTo(map).openPopup();
      });
    }
    number.bindPopup(box, { maxWidth: 260, maxHeight: 260 }).openPopup();
  }

  // Recomputes which icons are merged. Needed when the zoom, stage or filter changes.
  function draw() {
    numbers.clearLayers();
    for (const icon of icons) if (!visible.has(icon.category)) { lifted.delete(icon); icon.marker?.remove(); }
    const shown = icons.filter((i) => visible.has(i.category));
    for (const icon of shown) Object.assign(icon, map.project(icon.pos));
    groups = cluster(shown, RADIUS).map((list) => ({ list, number: null }));
    for (const { list } of groups) {
      if (list.length === 1) { lifted.delete(list[0]); continue; }
      for (const icon of list) {
        // An open popup should not disappear just because the user zooms out.
        if (icon.marker?.isPopupOpen()) lifted.add(icon);
        else { lifted.delete(icon); icon.marker?.remove(); }
      }
    }
    place();
  }
  // Places what is visible on the map right now, plus a margin outside the edge.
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
    /** Replaces all icons. Each icon is { category, pos, create }, where create returns { label, marker }. */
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
