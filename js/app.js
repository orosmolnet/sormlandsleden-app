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
const FORGET_AFTER = 10 * 60 * 1000; // after a long pause, the previous spot says nothing about where you are now

// First of all, so that the app is saved on the phone even if something else fails.
// It waits for the page to load, because saving the files would otherwise compete with showing the map.
if ('serviceWorker' in navigator) {
  const saveApp = () => navigator.serviceWorker.register('sw.js').catch(() => {});
  if (document.readyState === 'complete') saveApp();
  else window.addEventListener('load', saveApp, { once: true });
}

async function loadStages() {
  try {
    const response = await fetch('data/etapper.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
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
const { stages, fetched } = await loadStages();
if (fetched) $('data-date').textContent = ` Leden och platserna hämtades ${new Date(`${fetched}T12:00`).toLocaleDateString('sv-SE', { day: 'numeric', month: 'long', year: 'numeric' })}.`;
for (const s of stages) {
  s.cum = measure(s.points);
  s.total = s.cum.at(-1);
}

const km = (m) => `${(m / 1000).toLocaleString('sv-SE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`;

// The selected stage. Set by selectStage.
let trail; let points; let cum; let total;

// --- Choices saved on the phone, one pair per stage ---
let settings = { startAlong: null, reversed: false };
function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; /* private mode or corrupt data */ }
}
function store(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; /* still works, but will not remember */ }
}
function loadSettings() {
  const saved = load(`etapp-${trail.ref}`);
  const valid = typeof saved?.startAlong === 'number' && saved.startAlong >= 0 && saved.startAlong <= total;
  settings = { startAlong: valid ? saved.startAlong : null, reversed: saved?.reversed === true };
}
const save = () => store(`etapp-${trail.ref}`, settings);

// --- Map ---
const map = L.map('map', { zoomControl: false });
L.control.zoom({ position: 'topright', zoomInTitle: 'Zooma in', zoomOutTitle: 'Zooma ut' }).addTo(map);
map.attributionControl.setPrefix(false);
addBasemap(map);
// Leaflet sometimes redraws the text in the corner, so the click is caught on its container.
map.attributionControl.getContainer().addEventListener('click', (event) => {
  if (event.target.id === 'open-about') $('about').showModal();
});
const showSaveButton = addSaveButton(map, (text) => { $('announce').textContent = text; });
// The whole trail as thin lines below the selected stage. Tap one to select it.
map.createPane('others').style.zIndex = 390;
const others = L.canvas({ pane: 'others', tolerance: 12 });
for (const s of stages) {
  s.outline = L.polyline(s.points, { renderer: others, pane: 'others', ...trailStyle(s, {}) }).addTo(map).bindPopup(() => {
    const box = document.createElement('div');
    box.appendChild(document.createElement('strong')).textContent = `${isSide(s) ? 'Sidoetapp' : 'Etapp'} ${s.ref}`;
    box.appendChild(document.createElement('p')).textContent = `${s.from} → ${s.to}, ${km(s.total)}`;
    if (done.has(s.ref)) box.appendChild(document.createElement('p')).textContent = '✓ Genomförd';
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
// A pane of its own above the icons, so that a fire place never hides the blue dot.
map.createPane('me').style.zIndex = 620;
map.getPane('me').style.pointerEvents = 'none';
const accuracyCircle = L.circle([59, 17], { radius: 0, color: '#1d4ed8', weight: 1, fillOpacity: 0.12, interactive: false });
const me = L.circleMarker([59, 17], { pane: 'me', radius: 9, color: '#fff', weight: 3, fillColor: '#1d4ed8', fillOpacity: 1, interactive: false });

// --- Icons and filter ---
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

// --- Completed stages ---
const done = readDone(load(DONE), stages);
let showDone = load(SHOW_DONE) !== false;
const stageList = createStageList({ stages, done, km, onChange: setDone });
function setDone(refs, walked) {
  for (const ref of refs) if (walked) done.add(ref); else done.delete(ref);
  const saved = store(DONE, [...done]);
  navigator.storage?.persist?.().catch(() => {}); // ask the browser not to evict the ticks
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
let fix = null; // latest position from the phone
let along = null; // latest reliable spot along the trail
let alongTime = 0;
let problem = null; // 'denied' or 'unavailable'
let watchId = null;
let refreshing = false;
let follow = false;
let zoomToMe = false;
let stageView = null; // the zoom when the map shows the whole stage, null once the user has moved it
let wantStart = false; // "Börja här" (start here) is pressed, but the user is not on the trail yet
let nearest = null; // another stage that is closer
let lastKind = '';

// Close to the trail, show the position up close. Otherwise show both the position and the whole stage.
function showMe() {
  stageView = null;
  // pad(0) gives a copy, since extend would otherwise change the bounds of the line itself.
  if (fix.offset > 1000) map.fitBounds(line.getBounds().pad(0).extend(fix.pos), { padding: [24, 24] });
  else map.setView(fix.pos, Math.max(map.getZoom(), 15));
}

// Works out where on the selected stage the user is. Runs for each new position and when the stage changes.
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
    // Only suggest a switch if it makes a clear difference.
    if (nearest.ref === trail.ref || nearest.offset > hit.offset - 100) nearest = null;
  }
}

function onPosition({ coords, timestamp }) {
  // The phone may send a cached position, so its own timestamp counts, not the time we received it.
  const now = Math.min(Date.now(), timestamp);
  if (fix && now < fix.time) return;
  problem = null;
  const pos = [coords.latitude, coords.longitude];
  fix = { pos, accuracy: coords.accuracy, offset: 0, time: now };
  placeOnTrail();
  me.setLatLng(pos).addTo(map);
  accuracyCircle.setLatLng(pos).setRadius(coords.accuracy).addTo(map);
  if (zoomToMe) showMe();
  else if (follow && fix.offset <= 1000) map.panTo(pos); // keep the zoom the user has chosen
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
// Some phones go quiet when standing still. Then we ask for a new position ourselves.
function refresh() {
  if (refreshing) return;
  refreshing = true;
  navigator.geolocation.getCurrentPosition(
    (p) => { refreshing = false; onPosition(p); },
    (e) => { refreshing = false; onError(e); },
    options,
  );
}

// --- Text and buttons ---
const metres = (m) => (m < 1000 ? `${Math.round(m)} m` : km(m));
const age = (ms) => (ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.round(ms / 60000)} min`);

// The page runs in the browser, so the browser is what needs the permission.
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
  // Screen readers only hear when the state changes, not every new metre.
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
  $('numbers').hidden = along == null; // nothing to show until the spot is known
  $('numbers').classList.toggle('frozen', along != null && kind !== 'ok');

  const route = reversed ? `${trail.to} → ${trail.from}` : `${trail.from} → ${trail.to}`;
  $('route').textContent = `${isSide(trail) ? 'Sidoetapp' : 'Huvudled'} · ${km(total)}${reversed ? ` · mot ${trail.from}` : ''}`;
  $('bar-title').textContent = $('stage-title').textContent = `${trail.ref}. ${route}`;
  const bar = barText({ kind, text, ...numbers, length: km(total) });
  $('bar-info').textContent = bar.text;
  $('bar-info').classList.toggle('warning', bar.warning);
  const isDone = done.has(trail.ref);
  $('done').textContent = isDone ? '✓ Genomförd' : 'Markera som genomförd';
  $('done').setAttribute('aria-pressed', isDone);
  // When walking a completed stage again, show today's walk instead: orange remaining, green walked.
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
    // Not on the trail yet: get the position and start counting on arrival. Another press cancels.
    wantStart = !wantStart;
    if (wantStart) $('locate').click();
  }
  save();
  render();
});
$('reverse').addEventListener('click', () => {
  settings.reversed = !settings.reversed;
  // Turning around after "Börja här" restarts the count from the spot where you turned.
  // Until the position is known, the saved spot is kept.
  if (settings.startAlong != null && along != null) settings.startAlong = along;
  save();
  render();
});
map.on('dragstart popupopen', () => { follow = false; stageView = null; });
// A long popup scrolls instead of sticking out of the map.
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
    // If the map has not been moved, the stage should keep filling it.
    if (map.getZoom() === stageView) fitStage();
  },
});

setInterval(() => {
  if (watchId == null || document.hidden) return;
  if (fix && Date.now() - fix.time > 20000) refresh();
  render();
}, 5000);
document.addEventListener('visibilitychange', () => {
  if (watchId == null) return; // the user has not asked for their position
  // The position is only used while the app is visible on the screen.
  if (document.hidden) navigator.geolocation.clearWatch(watchId);
  else { watch(); render(); }
});

// How far is it to a fire place or water?
function where({ along: target, offset }, stage) {
  const aside = offset > 20 ? `, ${metres(offset)} från leden` : '';
  if (stage !== trail) return `Etapp ${stage.ref}: ${km(target)} från etappens start${aside}`;
  if (along == null) return `${km(settings.reversed ? total - target : target)} från etappens start${aside}`;
  const ahead = settings.reversed ? along - target : target - along;
  if (Math.abs(ahead) < 50) return `Här${aside}`;
  return `${metres(Math.abs(ahead))} ${ahead > 0 ? 'framåt' : 'bakåt'} längs leden${aside}`;
}

// --- Switching stage ---
const CREATE = { place: placeIcon, stop: stopIcon, service: serviceIcon };
function fitStage() {
  // The top needs room for the Start or Mål label, and for the name on the map when it is visible.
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
  fitStage(); // before the icons, which need the map view to be set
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

// Fetched in the background, so that the times are on the phone when there is no coverage.
loadTimetable().catch(() => {});

// If permission is already granted, there is no need to press the button again.
try {
  const permission = await navigator.permissions.query({ name: 'geolocation' });
  if (permission.state === 'granted') $('locate').click();
  // If the permission changes while the app is open, the error should go away by itself.
  permission.addEventListener('change', () => {
    if (problem !== 'denied' || permission.state === 'denied') return;
    problem = null;
    if (permission.state === 'granted') watch();
    else if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; } // the browser asks again on the next press
    render();
  });
} catch { /* older browsers: the button still works */ }
