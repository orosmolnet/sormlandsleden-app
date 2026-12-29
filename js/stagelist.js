// The "Mina etapper" (my stages) dialog: progress bar, checkboxes and backup.
import { summary, backupLink, readBackup } from './done.js';
import { el } from './dom.js';
import { isSide } from './trailstyle.js';

const $ = (id) => document.getElementById(id);
const wholeKm = (m) => Math.round(m / 1000).toLocaleString('sv-SE');
const plural = (n) => (n === 1 ? '1 etapp' : `${n} etapper`);

/** onChange(refs, walked) runs when the user ticks a box or restores a backup. It returns false if saving failed. */
export function createStageList({ stages, done, km, onChange }) {
  const boxes = new Map();
  let offered = null; // stages from a link, waiting for a yes

  const say = (text) => { $('done-message').textContent = text; };
  const change = (refs, walked, message) => {
    const saved = onChange(refs, walked);
    say(saved ? message : 'Kunde inte spara i mobilen. Kryssen försvinner när du stänger appen.');
  };

  for (const [id, side] of [['main-stages', false], ['side-stages', true]]) {
    for (const s of stages.filter((x) => isSide(x) === side)) {
      const label = el('label', '', el('li', '', $(id)));
      const box = el('input', '', label);
      box.type = 'checkbox';
      box.addEventListener('change', () => change([s.ref], box.checked, ''));
      el('span', `${s.ref}. ${s.from} → ${s.to}`, label);
      el('small', km(s.total), label);
      boxes.set(s.ref, box);
    }
  }

  function add(refs) {
    const fresh = refs.filter((ref) => !done.has(ref));
    if (fresh.length) change(fresh, true, `${plural(fresh.length)} lades till.`);
    else say('Alla etapper i säkerhetskopian är redan ikryssade.');
  }

  $('copy').addEventListener('click', async () => {
    if (!done.size) return say('Kryssa i minst en etapp först.');
    const link = backupLink(location.origin + location.pathname, done);
    try {
      await navigator.clipboard.writeText(link);
      say('Länken är kopierad. Spara den till exempel i en anteckning eller mejla den till dig själv.');
    } catch {
      $('backup').value = link;
      $('restore').open = true;
      $('backup').select();
      say('Kunde inte kopiera själv. Markera länken i rutan och kopiera den.');
    }
  });
  $('restore-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const refs = readBackup($('backup').value, stages);
    if (!refs) return say('Det här är inte en säkerhetskopia. Klistra in hela länken.');
    $('backup').value = '';
    add(refs);
  });
  $('offer-yes').addEventListener('click', () => { $('offer').hidden = true; add(offered); });
  $('offer-no').addEventListener('click', () => { $('offer').hidden = true; });
  $('open-list').addEventListener('click', () => { say(''); $('stage-list').showModal(); });

  // When a link with a backup is opened we ask first: it may come from someone else.
  function checkLink() {
    const refs = readBackup(location.hash, stages);
    if (!refs) return;
    offered = refs;
    history.replaceState(null, '', location.pathname + location.search);
    $('offer-text').textContent = `Länken innehåller ${plural(offered.length)}. Vill du lägga till ${offered.length === 1 ? 'den' : 'dem'} bland dina?`;
    $('offer').hidden = false;
    say('');
    if (!$('stage-list').open) $('stage-list').showModal();
  }
  window.addEventListener('hashchange', checkLink);

  function update() {
    const { main, side } = summary(stages, done);
    for (const [ref, box] of boxes) box.checked = done.has(ref);
    $('done-short').textContent = `${main.count} av ${main.of}`;
    for (const id of ['done-bar-small', 'done-bar']) Object.assign($(id), { max: main.of, value: main.count });
    $('main-summary').textContent = `Huvudleden: ${main.count} av ${main.of} etapper, ${wholeKm(main.metres)} av ${wholeKm(main.ofMetres)} km`;
    $('side-summary').textContent = `Sidoetapper: ${side.count} av ${side.of}`;
  }
  return { update, checkLink };
}
