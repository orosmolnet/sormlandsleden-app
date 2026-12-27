// Ikoner och rutor för vindskydd, eldstäder och vatten.
const L = window.L;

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

// Bara enheter med mus får en ruta vid hovring. På mobilen gäller tryck.
const canHover = window.matchMedia('(hover: hover)').matches;

/** Ritar platserna i lagret. where(place) ger texten om hur långt det är dit, räknat när rutan öppnas. */
export function addPlaces(layer, places, where) {
  for (const place of places) {
    const { title, svg } = KINDS[place.kind];
    const label = place.name ? `${title}: ${place.name}` : title;
    const marker = L.marker(place.pos, {
      icon: L.divIcon({
        className: `place place-${place.kind}`,
        iconSize: [44, 44],
        popupAnchor: [0, -14],
        html: `<svg viewBox="0 0 24 24" aria-hidden="true">${svg}</svg>`,
      }),
    }).addTo(layer);
    marker.getElement().setAttribute('aria-label', label);
    const content = () => {
      // textContent i stället för HTML: namnen kommer från en öppen databas som vem som helst kan ändra.
      const box = document.createElement('div');
      for (const [tag, text] of [['strong', label], ['p', place.info.join(' ')], ['p', where(place)], ['p', advice(place)]]) {
        if (text) box.appendChild(document.createElement(tag)).textContent = text;
      }
      return box;
    };
    marker.bindPopup(content, { maxWidth: 240 });
    if (canHover) {
      marker.bindTooltip(content, { className: 'place-tip', direction: 'top', offset: [0, -14], opacity: 1 });
      // Är rutan redan öppen efter ett klick behövs inte samma text en gång till.
      const hideTip = () => { if (marker.isPopupOpen()) marker.closeTooltip(); };
      marker.on('popupopen tooltipopen', hideTip);
    }
  }
}
