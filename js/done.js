// Vilka etapper man har gått. Ren logik, så att den kan testas utan webbläsare.
import { isSide } from './trailstyle.js';

const KEY = 'klara=';

const only = (refs, stages) => stages.map((s) => s.ref).filter((ref) => refs.includes(ref));

/** Det sparade som en mängd etappnummer. Skräp och okända etapper ignoreras. */
export const readDone = (saved, stages) => new Set(Array.isArray(saved) ? only(saved, stages) : []);

/** Antal och meter. Sidoetapper (med kolon i numret) räknas för sig, så att huvudleden kan bli 100 %. */
export function summary(stages, done) {
  const count = (list) => {
    const walked = list.filter((s) => done.has(s.ref));
    const metres = (l) => l.reduce((sum, s) => sum + s.total, 0);
    return { count: walked.length, of: list.length, metres: metres(walked), ofMetres: metres(list) };
  };
  return { main: count(stages.filter((s) => !isSide(s))), side: count(stages.filter(isSide)) };
}

// Kryssen ligger efter # i länken. Den delen skickar webbläsaren aldrig till servern.
export const backupLink = (page, done) => `${page}#${KEY}${[...done].join(',')}`;

/** Etapperna i en säkerhetskopia, eller null om texten inte innehåller någon. */
export function readBackup(text, stages) {
  const found = text.match(/#klara=(\S+)/);
  if (!found) return null;
  try {
    const refs = only(decodeURIComponent(found[1]).split(','), stages);
    return refs.length ? refs : null;
  } catch { return null; /* trasig kodning */ }
}
