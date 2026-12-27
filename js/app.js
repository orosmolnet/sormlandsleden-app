import { measure, locate, progress, slice } from './geo.js';
import { assess } from './status.js';
import { addPlaces } from './places.js';

const L = window.L;
const $ = (id) => document.getElementById(id);
const STORAGE_KEY = 'etapp-1';
const FORGET_AFTER = 10 * 60 * 1000; // efter en lång paus säger förra platsen inget om var man är nu

// Först av allt, så att appen sparas i mobilen även om något annat strular.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

async function loadTrail() {
  try {
    const response = await fetch('data/etapp-1.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } catch (error) {
    $('status').textContent = 'Leden kunde inte laddas. Kontrollera täckningen och försök igen.';
    $('status').classList.add('warning');
    $('announce').textContent = $('status').textContent;
    $('locate').textContent = 'Försök igen';
    $('locate').addEventListener('click', () => location.reload());
    $('reverse').disabled = true;
    throw error;
  }
}
const trail = await loadTrail();
const { points } = trail;
const cum = measure(points);
const total = cum.at(-1);

// --- Val som sparas i mobilen ---
const settings = { startAlong: null, reversed: false };
try {
  const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  if (saved?.startAlong >= 0 && saved.startAlong <= total) settings.startAlong = saved.startAlong;
  settings.reversed = saved?.reversed === true;
} catch { /* privat läge eller trasig data: börja om med standardvalen */ }
function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* fungerar ändå, men minns inte */ }
}

// --- Karta ---
const map = L.map('map', { zoomControl: false });
L.control.zoom({ position: 'topright', zoomInTitle: 'Zooma in', zoomOutTitle: 'Zooma ut' }).addTo(map);
map.attributionControl.setPrefix(false);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
}).addTo(map);
L.polyline(points, { color: '#fff', weight: 9, opacity: 0.9, interactive: false }).addTo(map);
const line = L.polyline(points, { color: '#c2410c', weight: 5, interactive: false }).addTo(map);
const walkedLine = L.polyline([], { color: '#17603a', weight: 7, interactive: false }).addTo(map);
map.fitBounds(line.getBounds(), { padding: [24, 24] });

const endMarker = (point) => L.circleMarker(point, { radius: 7, color: '#1c241f', weight: 3, fillColor: '#fff', fillOpacity: 1, interactive: false })
  .bindTooltip('', { permanent: true, direction: 'top', offset: [0, -6] }).addTo(map);
const firstEnd = endMarker(points[0]);
const lastEnd = endMarker(points.at(-1));
// Egen nivå ovanför ikonerna, så att en eldstad aldrig döljer den blå pricken.
map.createPane('me').style.zIndex = 620;
map.getPane('me').style.pointerEvents = 'none';
const accuracyCircle = L.circle(points[0], { radius: 0, color: '#1d4ed8', weight: 1, fillOpacity: 0.12, interactive: false });
const me = L.circleMarker(points[0], { pane: 'me', radius: 9, color: '#fff', weight: 3, fillColor: '#1d4ed8', fillOpacity: 1, interactive: false });

// --- Position ---
let fix = null; // senaste positionen från mobilen
let along = null; // senaste säkra platsen på leden
let alongTime = 0;
let problem = null; // 'denied' eller 'unavailable'
let watchId = null;
let refreshing = false;
let follow = false;
let zoomToMe = false;
let lastKind = '';

// Är man nära leden visas platsen på nära håll, annars både platsen och hela leden.
function showMe() {
  if (fix.offset > 1000) map.fitBounds(line.getBounds().extend(fix.pos), { padding: [24, 24] });
  else map.setView(fix.pos, Math.max(map.getZoom(), 15));
}

function onPosition({ coords, timestamp }) {
  // Mobilen kan skicka en sparad position. Därför gäller dess egen tid, inte tiden vi fick den.
  const now = Math.min(Date.now(), timestamp);
  if (fix && now < fix.time) return;
  problem = null;
  const prev = now - alongTime < FORGET_AFTER ? along : null;
  const pos = [coords.latitude, coords.longitude];
  const hit = locate(points, cum, pos, prev);
  fix = { pos, accuracy: coords.accuracy, offset: hit.offset, time: now };
  if (assess({ ...fix, ageMs: Date.now() - now }) === 'ok') {
    along = hit.along;
    alongTime = now;
  }
  me.setLatLng(pos).addTo(map);
  accuracyCircle.setLatLng(pos).setRadius(coords.accuracy).addTo(map);
  if (zoomToMe) showMe();
  else if (follow && hit.offset <= 1000) map.panTo(pos); // behåll zoomen som användaren valt
  zoomToMe = false;
  render();
}

function onError(error) {
  problem = error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable';
  render();
}

const options = { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 };
function watch() {
  if (!navigator.geolocation) {
    problem = 'unavailable';
    return render();
  }
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = navigator.geolocation.watchPosition(onPosition, onError, options);
}
// Vissa mobiler tystnar när man står still. Då frågar vi själva efter en ny position.
function refresh() {
  if (refreshing) return;
  refreshing = true;
  navigator.geolocation.getCurrentPosition(
    (p) => { refreshing = false; onPosition(p); },
    (e) => { refreshing = false; onError(e); },
    options,
  );
}

// --- Text och knappar ---
const km = (m) => `${(m / 1000).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;
const metres = (m) => (m < 1000 ? `${Math.round(m)} m` : km(m));
const age = (ms) => (ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60000)} min`);

function describe() {
  if (problem === 'denied') return ['denied', 'Appen får inte se din plats. Tillåt platsåtkomst för webbläsaren i mobilens inställningar och försök igen.'];
  if (fix) {
    const ageMs = Date.now() - fix.time;
    const kind = assess({ ...fix, ageMs });
    const gps = `GPS ±${Math.round(fix.accuracy)} m`;
    return [kind, {
      ok: `Du är på leden. ${gps}`,
      off: `Du är ${metres(fix.offset)} från leden. ${gps}`,
      inaccurate: fix.accuracy > 1000
        ? 'Mobilen ger bara en ungefärlig plats. Slå på ”Exakt plats” för webbläsaren i mobilens inställningar.'
        : `Osäker position (±${metres(fix.accuracy)}). Vänta en stund, gärna där himlen är fri.`,
      stale: `Positionen är ${age(ageMs)} gammal. Söker en ny …`,
    }[kind]];
  }
  if (problem) return ['unavailable', 'Hittar ingen position. Kontrollera att platstjänster är på, och försök igen där himlen är fri.'];
  if (watchId != null) return ['waiting', 'Söker din position …'];
  return ['idle', 'Tryck på knappen för att se var på leden du är.'];
}

function render() {
  const { reversed } = settings;
  const [kind, text] = describe();
  const startAlong = settings.startAlong ?? (reversed ? total : 0);

  $('status').textContent = text;
  $('status').classList.toggle('warning', ['denied', 'unavailable', 'off', 'inaccurate', 'stale'].includes(kind));
  // Skärmläsare får bara höra när läget ändras, inte varje ny meter.
  if (kind !== lastKind && kind !== 'idle') $('announce').textContent = text;
  lastKind = kind;

  if (along != null) {
    const { walked, remaining } = progress({ along, total, startAlong, reversed });
    $('walked').textContent = km(walked);
    $('remaining').textContent = km(remaining);
    walkedLine.setLatLngs(walked > 0 ? slice(points, cum, Math.min(startAlong, along), Math.max(startAlong, along)) : []);
  }
  $('numbers').classList.toggle('frozen', along != null && kind !== 'ok');

  $('route').textContent = reversed ? `${trail.to} → ${trail.from}` : `${trail.from} → ${trail.to}`;
  firstEnd.setTooltipContent(reversed ? 'Mål' : 'Start');
  lastEnd.setTooltipContent(reversed ? 'Start' : 'Mål');
  $('start').textContent = settings.startAlong == null ? 'Börja här' : 'Räkna hela etappen';
  $('start').disabled = settings.startAlong == null && kind !== 'ok';
}

$('locate').addEventListener('click', () => {
  follow = true;
  zoomToMe = !fix;
  problem = null;
  if (fix) showMe();
  watch();
  render();
});
$('start').addEventListener('click', () => {
  settings.startAlong = settings.startAlong == null ? along : null;
  save();
  render();
});
$('reverse').addEventListener('click', () => {
  settings.reversed = !settings.reversed;
  // Vänder man efter "Börja här" börjar räkningen om från platsen där man vände.
  if (settings.startAlong != null) settings.startAlong = along;
  save();
  render();
});
map.on('dragstart popupopen', () => { follow = false; });
new ResizeObserver(() => map.invalidateSize()).observe($('map'));

setInterval(() => {
  if (watchId == null || document.hidden) return;
  if (fix && Date.now() - fix.time > 20000) refresh();
  render();
}, 5000);
document.addEventListener('visibilitychange', () => {
  if (watchId == null) return; // användaren har inte bett om sin position
  // Positionen används bara när appen syns på skärmen.
  if (document.hidden) navigator.geolocation.clearWatch(watchId);
  else { watch(); render(); }
});

render();

// Hur långt är det till en eldstad eller vatten?
function where({ along: target, offset }) {
  const aside = offset > 20 ? `, ${offset} m från leden` : '';
  if (along == null) return `${km(settings.reversed ? total - target : target)} från etappens start${aside}`;
  const ahead = settings.reversed ? along - target : target - along;
  if (Math.abs(ahead) < 50) return `Här${aside}`;
  return `${metres(Math.abs(ahead))} ${ahead > 0 ? 'framåt' : 'bakåt'} längs leden${aside}`;
}
try {
  const { places } = await (await fetch('data/etapp-1-platser.json')).json();
  addPlaces(map, places, where);
} catch { /* kartan och positionen fungerar även utan ikonerna */ }

// Har man redan gett tillåtelse behöver man inte trycka på knappen igen.
try {
  const permission = await navigator.permissions.query({ name: 'geolocation' });
  if (permission.state === 'granted') $('locate').click();
} catch { /* äldre webbläsare: knappen fungerar ändå */ }
