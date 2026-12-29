// Icons for stops, and the popup with departures.
import { getDepartures, LOOK_AHEAD } from './departures.js';
import { getTimetable } from './timetable.js';
import { el, link, iconMarker, svgIcon } from './dom.js';

const REFRESH = 60000;
const PATIENCE = 3000; // the live times should not wait longer than this for the timetable

const WHEELS = '<path d="M8 21l1.5-3M16 21l-1.5-3" />';
const KINDS = {
  bus: { title: 'Buss', svg: '<rect x="5" y="4" width="14" height="13" rx="2" /><path d="M5 11h14M8 20v-3M16 20v-3" />' },
  train: { title: 'Tåg', svg: `<rect x="6" y="3" width="12" height="15" rx="3" /><path d="M6 11h12M12 3v8" />${WHEELS}` },
  tram: { title: 'Spårvagn', svg: `<rect x="6" y="5" width="12" height="13" rx="2" /><path d="M6 12h12M9 2h6M12 2v3" />${WHEELS}` },
  metro: { title: 'Tunnelbana', svg: '<path d="M5 6h14M12 6v13" />' },
};

/** fetched is the day the timetable was downloaded, or null if the times are live from SL. */
function showDepartures(box, list, fetched = null) {
  box.replaceChildren();
  if (!list?.length) {
    el('p', list ? `Inga avgångar ${fetched ? 'den närmaste veckan' : 'de närmaste 20 timmarna'}.` : 'Hittar inga avgångstider för den här hållplatsen.', box);
    return;
  }
  const live = !fetched;
  const ul = el('ul', '', box);
  for (const d of list) {
    const li = el('li', '', ul);
    el('b', d.time, li);
    el('span', d.text, li);
    if (d.day) el('small', d.day, li);
    if (live && d.timetable) el('small', 'enligt tidtabell', li);
    if (d.book) el('em', 'Måste beställas i förväg', li);
    if (d.cancelled) {
      li.className = 'cancelled';
      el('em', 'Inställd', li);
    } else if (d.time !== d.planned) el('small', `tidtabell ${d.planned}`, li);
  }
  const now = new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
  const source = el('p', fetched
    ? `Enligt tidtabell, hämtad ${fetched}. Förseningar och inställda turer syns inte. Källa: `
    : `Uppdaterat ${now}. Källa: SL via `, box);
  source.className = 'source';
  link('Trafiklab.se', 'https://www.trafiklab.se', source);
}

// Near the county border other companies also stop at SL's stops. Without a timetable SL's own times are shown.
function othersAt(stop) {
  const late = new Promise((resolve) => { setTimeout(resolve, PATIENCE, []); });
  return Promise.race([getTimetable(stop, LOOK_AHEAD).then(({ list }) => list ?? [], () => []), late]);
}

export function stopIcon(stop, where) {
  const { title, svg } = KINDS[stop.mode];
  const label = `${title}: ${stop.name}`;
  const marker = iconMarker(stop.pos, label, 'stop', svgIcon(svg));

  const content = document.createElement('div');
  marker.bindPopup(content, { minWidth: 220, maxWidth: 260 });
  let timer = null;
  let load = null;
  // The phone may have been locked for a long time.
  const wake = () => { if (!document.hidden) load(); };
  marker.on('popupopen', () => {
    content.replaceChildren();
    el('strong', label, content);
    el('p', where(stop), content);
    const box = el('div', '', content);
    const [lat, lon] = stop.pos;
    link('Planera resa i Google Maps', `https://www.google.com/maps/dir/?api=1&origin=${lat},${lon}&travelmode=transit`, el('p', '', content));

    let shown = false;
    load = async () => {
      try {
        if (stop.sl) showDepartures(box, await getDepartures(stop, await othersAt(stop)));
        else {
          const { list, fetched } = await getTimetable(stop);
          showDepartures(box, list, fetched);
        }
        shown = true;
      } catch (error) {
        // Old times are better than none, as long as it is clear that they are old.
        if (shown) {
          if (!box.querySelector('.old')) el('p', 'Kunde inte uppdatera. Tiderna kan vara gamla.', box).className = 'old';
        } else {
          box.replaceChildren();
          el('p', error.expired ? 'Den sparade tidtabellen är för gammal. Öppna appen igen när du har täckning.' : error.busy
            ? 'SL:s tjänst är upptagen just nu. Appen försöker igen om en minut.'
            : 'Kunde inte hämta avgångar. Kontrollera täckningen och öppna rutan igen.', box);
        }
      }
      if (marker.isPopupOpen()) marker.getPopup().update();
    };
    el('p', 'Hämtar avgångar …', box);
    load();
    timer = setInterval(wake, REFRESH);
    document.addEventListener('visibilitychange', wake);
    marker.getPopup().update();
  });
  marker.on('popupclose remove', () => { clearInterval(timer); document.removeEventListener('visibilitychange', wake); });
  return { category: 'transit', label, marker };
}
