// Icons and popups for shelters, fire places and water.
import { iconMarker, svgIcon } from './dom.js';

const KINDS = {
  shelter: { title: 'Vindskydd', svg: '<path d="M3 19 5 8l16-3v14" /><path d="M2 9 22 4" /><path d="M9 19v-5h7v5" />' },
  fire: { title: 'Eldstad', svg: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z" /><path d="M5 21h14" />' },
  water: { title: 'Vatten', svg: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" /><path d="M9 14a3 3 0 0 0 3 3" />' },
};

function advice(place) {
  if (place.kind === 'fire') return 'Kontrollera eldningsförbud och lokala regler innan du eldar.';
  if (place.kind === 'water') {
    return {
      tap: 'Kran med dricksvatten. Kan vara avstängd på vintern.',
      spring: 'Källvatten. Kvaliteten är inte garanterad, så koka om du är osäker.',
      unknown: 'Källa. Det är okänt om vattnet går att dricka, så koka eller rena det.',
      other: 'Dricksvatten enligt OpenStreetMap.',
    }[place.water];
  }
  return '';
}

// Only devices with a mouse get a tooltip on hover. On phones it is taps that count.
const canHover = window.matchMedia('(hover: hover)').matches;

/** where(place) returns the text about how far away it is, computed when the popup opens. */
export function placeIcon(place, where) {
  const { title, svg } = KINDS[place.kind];
  const label = place.name ? `${title}: ${place.name}` : title;
  const marker = iconMarker(place.pos, label, `place-${place.kind}`, svgIcon(svg));
  const content = () => {
    // textContent instead of HTML: the names come from an open database that anyone can edit.
    const box = document.createElement('div');
    for (const [tag, text] of [['strong', label], ['p', place.info.join(' ')], ['p', where(place)], ['p', advice(place)]]) {
      if (text) box.appendChild(document.createElement(tag)).textContent = text;
    }
    return box;
  };
  marker.bindPopup(content, { maxWidth: 240 });
  if (canHover) {
    marker.bindTooltip(content, { className: 'place-tip', direction: 'top', offset: [0, -14], opacity: 1 });
    // If the popup is already open after a click, the same text is not needed twice.
    const hideTip = () => { if (marker.isPopupOpen()) marker.closeTooltip(); };
    marker.on('popupopen tooltipopen', hideTip);
  }
  return { category: place.kind, label, marker };
}
