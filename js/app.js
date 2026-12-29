import { measure, locate, progress, slice } from './geo.js';
import { assess, OFF_TRAIL } from './status.js';
import { placeIcon } from './places.js';
import { stopIcon } from './stops.js';
import { serviceIcon } from './services.js';
import { createIcons } from './icons.js';
import { allItems } from './items.js';
import { CATEGORIES, readFilter } from './filter.js';
import { readDone } from './done.js';
import { createStageList } from './stagelist.js';
import { loadTimetable } from './timetable.js';
import { addBasemap, addSaveButton } from './basemap.js';
import { GREEN, isSide, trailStyle } from './trailstyle.js';
import { barText, createPanel, WARNINGS } from './panel.js';

const L = window.L;
const $ = (id) => document.getElementById(id);
const LAST_STAGE = 'senaste-etapp';
const FILTER = 'visa-pa-kartan';
const DONE = 'gangna-etapper';
const SHOW_DONE = 'visa-gangna';
const PANEL = 'panel-utfalld';
const FORGET_AFTER = 10 * 60 * 1000; // efter en lång paus säger förra platsen inget om var man är nu

// Först av allt, så att appen sparas i mobilen även om något annat strular.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

async function loadStages() {
  try {
    const response = await fetch('data/etapper.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()).stages;
  } catch (error) {
    $('status').textContent = 'Leden kunde inte laddas. Kontrollera täckningen och försök igen.';
    $('status').classList.add('warning');
    $('announce').textContent = $('bar-info').textContent = $('status').textContent;
    $('bar-info').classList.add('warning');
    $('locate').textContent = 'Försök igen';
    $('locate').addEventListener('click', () => location.reload());
    $('reverse').disabled = $('stage').disabled = true;
    throw error;
  }
}
const stages = await loadStages();
for (const s of stages) {
  s.cum = measure(s.points);
  s.total = s.cum.at(-1);
}

const km = (m) => `${(m / 1000).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;

// Den valda etappen. Sätts av selectStage.
let trail; let points; let cum; let total;

// --- Val som sparas i mobilen, ett par per etapp ---
let settings = { startAlong: null, reversed: false };
function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; /* privat läge eller trasig data */ }
}
function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; /* fungerar ändå, men minns inte */ }
}
function loadSettings() {
  const saved = load(`etapp-${trail.ref}`);
  const valid = typeof saved?.startAlong === 'number' && saved.startAlong >= 0 && saved.startAlong <= total;
  settings = { startAlong: valid ? saved.startAlong : null, reversed: saved?.reversed === true };
}
const save = () => store(`etapp-${trail.ref}`, settings);

// --- Karta ---
const map = L.map('map', { zoomControl: false });
L.control.zoom({ position: 'topright', zoomInTitle: 'Zooma in', zoomOutTitle: 'Zooma ut' }).addTo(map);
map.attributionControl.setPrefix(false);
addBasemap(map);
// Leaflet ritar om texten i hörnet ibland, så klicket fångas på behållaren.
map.attributionControl.getContainer().addEventListener('click', (event) => {
  if (event.target.id === 'open-about') $('about').showModal();
});
const showSaveButton = addSaveButton(map, (text) => { $('announce').textContent = text; });
// Hela leden som tunna linjer under den valda etappen. Tryck på en för att välja den.
map.createPane('others').style.zIndex = 390;
const others = L.canvas({ pane: 'others', tolerance: 12 });
for (const s of stages) {
  s.outline = L.polyline(s.points, { renderer: others, pane: 'others', ...trailStyle(s, {}) }).addTo(map).bindPopup(() => {
    const box = document.createElement('div');
    box.appendChild(document.createElement('strong')).textContent = `${isSide(s) ? 'Sidoetapp' : 'Etapp'} ${s.ref}`;
    box.appendChild(document.createElement('p')).textContent = `${s.from} → ${s.to}, ${km(s.total)}`;
    if (done.has(s.ref)) box.appendChild(document.createElement('p')).textContent = '✓ Gången';
    if (s !== trail) {
      const button = box.appendChild(document.createElement('button'));
      button.type = 'button';
      button.textContent = 'Välj etappen';
      button.addEventListener('click', () => { map.closePopup(); selectStage(s.ref); });
    }
    return box;
  });
}
const casing = L.polyline([], { color: '#fff', weight: 9, opacity: 0.9, interactive: false }).addTo(map);
const line = L.polyline([], { interactive: false }).addTo(map);
const walkedLine = L.polyline([], { color: GREEN, weight: 7, interactive: false }).addTo(map);

const endMarker = (point) => L.circleMarker(point, { radius: 7, color: '#1c241f', weight: 3, fillColor: '#fff', fillOpacity: 1, interactive: false })
  .bindTooltip('', { permanent: true, direction: 'top', offset: [0, -6] }).addTo(map);
const firstEnd = endMarker([59, 17]);
const lastEnd = endMarker([59, 17]);
// Egen nivå ovanför ikonerna, så att en eldstad aldrig döljer den blå pricken.
map.createPane('me').style.zIndex = 620;
map.getPane('me').style.pointerEvents = 'none';
const accuracyCircle = L.circle([59, 17], { radius: 0, color: '#1d4ed8', weight: 1, fillOpacity: 0.12, interactive: false });
const me = L.circleMarker([59, 17], { pane: 'me', radius: 9, color: '#fff', weight: 3, fillColor: '#1d4ed8', fillOpacity: 1, interactive: false });

// --- Ikoner och filter ---
const icons = createIcons(map, () => { follow = false; });
const filter = readFilter(load(FILTER));
CATEGORIES.forEach(({ key, label }) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `chip chip-${key}`;
  button.textContent = label;
  button.setAttribute('aria-pressed', filter.has(key));
  button.addEventListener('click', () => {
    if (!filter.delete(key)) filter.add(key);
    button.setAttribute('aria-pressed', filter.has(key));
    store(FILTER, [...filter]);
    icons.show(filter);
  });
  $('filter').append(button);
});

// --- Gångna etapper ---
const done = readDone(load(DONE), stages);
let showDone = load(SHOW_DONE) !== false;
const stageList = createStageList({ stages, done, km, onChange: setDone });
function setDone(refs, walked) {
  for (const ref of refs) if (walked) done.add(ref); else done.delete(ref);
  const saved = store(DONE, [...done]);
  navigator.storage?.persist?.().catch(() => {}); // be webbläsaren att inte rensa kryssen
  drawDone();
  render();
  return saved;
}
function drawDone() {
  for (const s of stages) {
    s.outline.setStyle(trailStyle(s, { green: showDone && done.has(s.ref) }));
  }
  stageList.update();
}
$('show-done').checked = showDone;
$('show-done').addEventListener('change', (event) => {
  showDone = event.target.checked;
  store(SHOW_DONE, showDone);
  drawDone();
  render();
});
$('done').addEventListener('click', () => {
  const saved = setDone([trail.ref], !done.has(trail.ref));
  $('announce').textContent = saved ? '' : 'Kunde inte spara i mobilen.';
});

// --- Position ---
let fix = null; // senaste positionen från mobilen
let along = null; // senaste säkra platsen på leden
let alongTime = 0;
let problem = null; // 'denied' eller 'unavailable'
let watchId = null;
let refreshing = false;
let follow = false;
let zoomToMe = false;
let stageView = null; // zoomen när kartan visar hela etappen, null när man flyttat den
let wantStart = false; // "Börja här" är tryckt, men man är inte på leden än
let nearest = null; // en annan etapp som ligger närmare
let lastKind = '';

// Är man nära leden visas platsen på nära håll, annars både platsen och hela leden.
function showMe() {
  stageView = null;
  if (fix.offset > 1000) map.fitBounds(line.getBounds().extend(fix.pos), { padding: [24, 24] });
  else map.setView(fix.pos, Math.max(map.getZoom(), 15));
}

// Räknar ut var på den valda etappen man är. Körs för varje ny position och när man byter etapp.
function placeOnTrail() {
  const prev = fix.time - alongTime < FORGET_AFTER ? along : null;
  const hit = locate(points, cum, fix.pos, prev);
  fix.offset = hit.offset;
  if (assess({ ...fix, ageMs: Date.now() - fix.time }) === 'ok') {
    along = hit.along;
    alongTime = fix.time;
    if (wantStart) {
      wantStart = false;
      if (settings.startAlong == null) { settings.startAlong = along; save(); }
    }
  }
  nearest = null;
  if (hit.offset > OFF_TRAIL) {
    for (const s of stages) {
      const { offset } = locate(s.points, s.cum, fix.pos);
      if (!nearest || offset < nearest.offset) nearest = { ref: s.ref, offset };
    }
    // Föreslå bara ett byte om det gör tydlig skillnad.
    if (nearest.ref === trail.ref || nearest.offset > hit.offset - 100) nearest = null;
  }
}

function onPosition({ coords, timestamp }) {
  // Mobilen kan skicka en sparad position. Därför gäller dess egen tid, inte tiden vi fick den.
  const now = Math.min(Date.now(), timestamp);
  if (fix && now < fix.time) return;
  problem = null;
  const pos = [coords.latitude, coords.longitude];
  fix = { pos, accuracy: coords.accuracy, offset: 0, time: now };
  placeOnTrail();
  me.setLatLng(pos).addTo(map);
  accuracyCircle.setLatLng(pos).setRadius(coords.accuracy).addTo(map);
  if (zoomToMe) showMe();
  else if (follow && fix.offset <= 1000) map.panTo(pos); // behåll zoomen som användaren valt
  zoomToMe = false;
  render();
}

function onError(error) {
  problem = error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable';
  if (problem === 'denied') wantStart = false;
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
const metres = (m) => (m < 1000 ? `${Math.round(m)} m` : km(m));
const age = (ms) => (ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60000)} min`);

// Sidan körs i webbläsaren, så det är webbläsaren som måste få tillåtelsen.
const DENIED = `Webbläsaren får inte se din plats. ${
  /iPhone|iPad/.test(navigator.userAgent)
    ? 'Öppna Inställningar → Integritet och säkerhet → Platstjänster, välj Safari-webbplatser (eller din webbläsare) och ”När appen används”.'
    : 'Tryck på symbolen till vänster om adressen och tillåt Plats.'
} Tryck sedan på positionsknappen igen.`;

function describe() {
  if (problem === 'denied') return ['denied', DENIED];
  if (fix) {
    const ageMs = Date.now() - fix.time;
    const kind = assess({ ...fix, ageMs });
    const gps = `GPS ±${Math.round(fix.accuracy)} m`;
    return [kind, {
      ok: `Du är på etapp ${trail.ref}. ${gps}`,
      off: `Du är ${metres(fix.offset)} från etapp ${trail.ref}. ${gps}`,
      inaccurate: fix.accuracy > 1000
        ? 'Mobilen ger bara en ungefärlig plats. Slå på ”Exakt plats” för webbläsaren i mobilens inställningar.'
        : `Osäker position (±${metres(fix.accuracy)}). Vänta en stund, gärna där himlen är fri.`,
      stale: `Positionen är ${age(ageMs)} gammal. Söker en ny …`,
    }[kind]];
  }
  if (problem) return ['unavailable', 'Hittar ingen position. Kontrollera att platstjänster är på, och försök igen där himlen är fri.'];
  if (watchId != null) return ['waiting', 'Söker din position …'];
  return ['idle', ''];
}

function render() {
  const { reversed } = settings;
  const [kind, text] = describe();
  const startAlong = settings.startAlong ?? (reversed ? total : 0);

  $('status').textContent = text;
  $('status').hidden = !text;
  $('status').classList.toggle('warning', WARNINGS.includes(kind));
  // Skärmläsare får bara höra när läget ändras, inte varje ny meter.
  if (kind !== lastKind && kind !== 'idle') $('announce').textContent = text;
  lastKind = kind;

  let numbers = { walked: null, remaining: null };
  if (along != null) {
    const { walked, remaining } = progress({ along, total, startAlong, reversed });
    numbers = { walked: km(walked), remaining: km(remaining) };
    $('walked').textContent = numbers.walked;
    $('remaining').textContent = numbers.remaining;
    walkedLine.setLatLngs(walked > 0 ? slice(points, cum, Math.min(startAlong, along), Math.max(startAlong, along)) : []);
  } else {
    $('walked').textContent = $('remaining').textContent = '–';
    walkedLine.setLatLngs([]);
  }
  $('numbers').hidden = along == null; // inget att visa förrän platsen är känd
  $('numbers').classList.toggle('frozen', along != null && kind !== 'ok');

  const route = reversed ? `${trail.to} → ${trail.from}` : `${trail.from} → ${trail.to}`;
  $('route').textContent = `${isSide(trail) ? 'Sidoetapp' : 'Huvudled'} · ${km(total)}${reversed ? ` · mot ${trail.from}` : ''}`;
  $('bar-title').textContent = $('stage-title').textContent = `${trail.ref}. ${route}`;
  const bar = barText({ kind, text, ...numbers, length: km(total) });
  $('bar-info').textContent = bar.text;
  $('bar-info').classList.toggle('warning', bar.warning);
  const isDone = done.has(trail.ref);
  $('done').textContent = isDone ? '✓ Gången' : 'Markera som gången';
  $('done').setAttribute('aria-pressed', isDone);
  // Går man en avklarad etapp igen visas dagens vandring i stället: orange kvar, grönt gått.
  const green = showDone && isDone && along == null;
  line.setStyle(trailStyle(trail, { green, selected: true }));
  $('nearest').hidden = kind !== 'off' || !nearest;
  if (nearest) $('nearest').textContent = `Byt till etapp ${nearest.ref} (${metres(nearest.offset)} bort)`;
  firstEnd.setTooltipContent(reversed ? 'Mål' : 'Start');
  lastEnd.setTooltipContent(reversed ? 'Start' : 'Mål');
  $('show-numbers').hidden = kind !== 'idle';
  $('start').textContent = settings.startAlong != null ? 'Räkna hela etappen' : wantStart ? 'Börjar när du är på leden' : 'Börja här';
}

$('locate').addEventListener('click', () => {
  follow = true;
  zoomToMe = !fix;
  problem = null;
  if (fix) showMe();
  watch();
  render();
});
$('show-numbers').addEventListener('click', () => $('locate').click());
$('start').addEventListener('click', () => {
  if (settings.startAlong != null) settings.startAlong = null;
  else if (describe()[0] === 'ok') settings.startAlong = along;
  else {
    // Inte på leden än: hämta positionen och börja räkna när man är framme. Ett tryck till ångrar.
    wantStart = !wantStart;
    if (wantStart) $('locate').click();
  }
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
map.on('dragstart popupopen', () => { follow = false; stageView = null; });
// En lång ruta får rulla i stället för att sticka ut utanför kartan.
map.on('popupopen', ({ popup }) => {
  popup.options.maxHeight = Math.max(120, map.getSize().y - 70);
  popup.update();
});
new ResizeObserver(() => map.invalidateSize()).observe($('map'));
createPanel({
  panel: $('panel'),
  toggle: $('toggle'),
  open: load(PANEL) === true,
  onChange(open) {
    store(PANEL, open);
    map.invalidateSize();
    // Har man inte rört kartan ska etappen fortsätta fylla den.
    if (map.getZoom() === stageView) fitStage();
  },
});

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

// Hur långt är det till en eldstad eller vatten?
function where({ along: target, offset }, stage) {
  const aside = offset > 20 ? `, ${metres(offset)} från leden` : '';
  if (stage !== trail) return `Etapp ${stage.ref}: ${km(target)} från etappens start${aside}`;
  if (along == null) return `${km(settings.reversed ? total - target : target)} från etappens start${aside}`;
  const ahead = settings.reversed ? along - target : target - along;
  if (Math.abs(ahead) < 50) return `Här${aside}`;
  return `${metres(Math.abs(ahead))} ${ahead > 0 ? 'framåt' : 'bakåt'} längs leden${aside}`;
}

// --- Byta etapp ---
const CREATE = { place: placeIcon, stop: stopIcon, service: serviceIcon };
function fitStage() {
  // Upptill behövs plats för etiketten Start eller Mål, och för namnet på kartan när det syns.
  const top = 50 + ($('brand').offsetHeight && $('brand').offsetHeight + 10);
  map.fitBounds(line.getBounds(), { paddingTopLeft: [24, top], paddingBottomRight: [24, 24], animate: false });
  stageView = map.getZoom();
}
function selectStage(ref) {
  trail = stages.find((s) => s.ref === ref) ?? stages[0];
  ({ points, cum, total } = trail);
  along = null;
  alongTime = 0;
  follow = false;
  loadSettings();
  store(LAST_STAGE, trail.ref);
  $('stage').value = trail.ref;
  $('note').hidden = !trail.officialKm;
  if (trail.officialKm) {
    $('note').textContent = `Osäker sträckning: linjen är ${km(total)}, men föreningen anger ${trail.officialKm.toLocaleString('sv-SE')} km. Följ markeringarna.`;
  }
  casing.setLatLngs(points);
  line.setLatLngs(points);
  firstEnd.setLatLng(points[0]);
  lastEnd.setLatLng(points.at(-1));
  fitStage(); // före ikonerna, som behöver en färdig kartvy
  icons.set(allItems(stages, trail).map(({ type, category, item, stage }) => ({
    category, pos: item.pos, create: () => CREATE[type](item, (x) => where(x, stage)),
  })));
  icons.show(filter);
  showSaveButton(trail.ref);
  if (fix) placeOnTrail();
  render();
}
for (const [label, side] of [['Huvudleden', false], ['Sidoetapper', true]]) {
  const group = document.createElement('optgroup');
  group.label = label;
  for (const s of stages) if (isSide(s) === side) group.append(new Option(`${s.ref}. ${s.from} → ${s.to}`, s.ref));
  $('stage').append(group);
}
$('stage').addEventListener('change', (event) => selectStage(event.target.value));
$('nearest').addEventListener('click', () => { selectStage(nearest.ref); $('locate').click(); });
selectStage(load(LAST_STAGE));
drawDone();
stageList.checkLink();

// Hämtas i bakgrunden, så att tiderna finns kvar i mobilen utan täckning.
loadTimetable().catch(() => {});

// Har man redan gett tillåtelse behöver man inte trycka på knappen igen.
try {
  const permission = await navigator.permissions.query({ name: 'geolocation' });
  if (permission.state === 'granted') $('locate').click();
  // Ändrar man tillåtelsen medan appen är öppen ska felet försvinna av sig självt.
  permission.addEventListener('change', () => {
    if (problem !== 'denied' || permission.state === 'denied') return;
    problem = null;
    if (permission.state === 'granted') watch();
    else if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; } // man får frågan igen vid nästa tryck
    render();
  });
} catch { /* äldre webbläsare: knappen fungerar ändå */ }
