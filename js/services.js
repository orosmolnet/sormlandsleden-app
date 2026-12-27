// Ikoner och rutor för mat och övernattning.
import { el, link, iconMarker, svgIcon } from './dom.js';

const CUP = '<path d="M5 9h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z" /><path d="M16 11h2a2 2 0 0 1 0 4h-2M9 3v3M12 3v3" />';
const CUTLERY = '<path d="M7 3v18M4 3v5a3 3 0 0 0 6 0V3M17 21V3c-3 2-4 5-4 9h4" />';
const BASKET = '<path d="M3 10h18l-2 10H5zM8 10l3-6M16 10l-3-6" />';
const BED = '<path d="M3 5v14M3 16h18v3M21 16v-2a4 4 0 0 0-4-4h-6v6" /><circle cx="7" cy="12" r="1.5" />';
const TENT = '<path d="M12 5 3 19h18zM12 11l-4 8M12 11l4 8" />';
const CABIN = '<path d="M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6" />';

const TYPES = {
  cafe: ['Fik', CUP], restaurant: ['Restaurang', CUTLERY], fast_food: ['Snabbmat', CUTLERY], pub: ['Pub', CUTLERY],
  supermarket: ['Mataffär', BASKET], convenience: ['Närbutik', BASKET], farm: ['Gårdsbutik', BASKET], bakery: ['Bageri', BASKET],
  hostel: ['Vandrarhem', BED], hotel: ['Hotell', BED], guest_house: ['Pensionat', BED],
  camp_site: ['Camping', TENT], tent_site: ['Tältplats', TENT], chalet: ['Stuga', CABIN], hut: ['Enkel stuga', CABIN],
};
const ADVICE = {
  food: 'Uppgifterna kan vara gamla. Kontrollera att det är öppet innan du går dit.',
  sleep: 'Uppgifterna kan vara gamla. Kontrollera att det är öppet och om du behöver boka.',
};

export function serviceIcon(service, where) {
  const [title, svg] = TYPES[service.type];
  const label = service.name ? `${title}: ${service.name}` : title;
  const marker = iconMarker(service.pos, label, `place-${service.kind}`, svgIcon(svg));
  marker.bindPopup(() => {
    const box = document.createElement('div');
    el('strong', label, box);
    el('p', where(service), box);
    if (service.hours) {
      const hours = el('p', 'Öppettider:', box);
      for (const row of service.hours) el('small', row, hours);
    } else if (service.kind === 'food') el('p', 'Öppettider saknas.', box);
    const contact = el('p', '', box);
    contact.className = 'contact';
    if (service.web) link('Webbplats', service.web, contact);
    if (service.phone) el('a', service.phone, contact).href = `tel:${service.phone.replace(/[^\d+]/g, '')}`;
    if (!contact.childElementCount) contact.remove();
    el('p', ADVICE[service.kind], box).className = 'source';
    return box;
  }, { maxWidth: 260 });
  return { category: service.kind, label, marker };
}
