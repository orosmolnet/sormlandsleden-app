// Ikoner för hållplatser, och rutan med avgångar.
import { getDepartures } from './departures.js';
import { el, link, iconMarker, svgIcon } from './dom.js';

const REFRESH = 30000;

const WHEELS = '<path d="M8 21l1.5-3M16 21l-1.5-3" />';
const KINDS = {
  bus: { title: 'Buss', svg: '<rect x="5" y="4" width="14" height="13" rx="2" /><path d="M5 11h14M8 20v-3M16 20v-3" />' },
  train: { title: 'Tåg', svg: `<rect x="6" y="3" width="12" height="15" rx="3" /><path d="M6 11h12M12 3v8" />${WHEELS}` },
  tram: { title: 'Spårvagn', svg: `<rect x="6" y="5" width="12" height="13" rx="2" /><path d="M6 12h12M9 2h6M12 2v3" />${WHEELS}` },
  metro: { title: 'Tunnelbana', svg: '<path d="M5 6h14M12 6v13" />' },
};

function showDepartures(box, list) {
  box.replaceChildren();
  if (!list?.length) {
    el('p', list ? 'Inga avgångar de närmaste 20 timmarna.' : 'Hittar inga avgångstider för den här hållplatsen.', box);
    return;
  }
  const ul = el('ul', '', box);
  for (const d of list) {
    const li = el('li', '', ul);
    el('b', d.time, li);
    el('span', d.text, li);
    if (d.tomorrow) el('small', 'i morgon', li);
    if (d.cancelled) {
      li.className = 'cancelled';
      el('em', 'Inställd', li);
    } else if (d.time !== d.planned) el('small', `tidtabell ${d.planned}`, li);
  }
  const now = new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  const source = el('p', `Uppdaterat ${now}. Källa: SL via `, box);
  source.className = 'source';
  link('Trafiklab.se', 'https://www.trafiklab.se', source);
}

export function stopIcon(stop, where) {
  const { title, svg } = KINDS[stop.mode];
  const label = `${title}: ${stop.name}`;
  const marker = iconMarker(stop.pos, label, 'stop', svgIcon(svg));

  const content = document.createElement('div');
  marker.bindPopup(content, { minWidth: 220, maxWidth: 260 });
  let timer = null;
  marker.on('popupopen', () => {
    content.replaceChildren();
    el('strong', label, content);
    el('p', where(stop), content);
    const box = el('div', '', content);
    const [lat, lon] = stop.pos;
    link('Planera resa i Google Maps', `https://www.google.com/maps/dir/?api=1&origin=${lat},${lon}&travelmode=transit`, el('p', '', content));

    const load = async () => {
      try {
        const list = await getDepartures(stop);
        showDepartures(box, list);
      } catch (error) {
        box.replaceChildren();
        el('p', error.busy
          ? 'SL:s tjänst är upptagen just nu. Appen försöker igen om en halv minut.'
          : 'Kunde inte hämta avgångar. Kontrollera täckningen och öppna rutan igen.', box);
      }
      if (marker.isPopupOpen()) marker.getPopup().update();
    };
    if (stop.sl) {
      el('p', 'Hämtar avgångar …', box);
      load();
      timer = setInterval(() => { if (!document.hidden) load(); }, REFRESH);
    } else {
      el('p', 'Avgångstider finns bara för SL-trafiken än så länge.', box);
    }
    marker.getPopup().update();
  });
  marker.on('popupclose remove', () => clearInterval(timer));
  return { category: 'transit', label, marker };
}
