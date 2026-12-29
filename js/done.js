// Which stages have been walked. Pure logic, so that it can be tested without a browser.
import { isSide } from './trailstyle.js';

const KEY = 'klara=';

const only = (refs, stages) => stages.map((s) => s.ref).filter((ref) => refs.includes(ref));

/** The saved value as a set of stage numbers. Junk and unknown stages are ignored. */
export const readDone = (saved, stages) => new Set(Array.isArray(saved) ? only(saved, stages) : []);

/** Count and metres. Side stages (with a colon in the number) are counted separately, so that the main trail can reach 100 %. */
export function summary(stages, done) {
  const count = (list) => {
    const walked = list.filter((s) => done.has(s.ref));
    const metres = (l) => l.reduce((sum, s) => sum + s.total, 0);
    return { count: walked.length, of: list.length, metres: metres(walked), ofMetres: metres(list) };
  };
  return { main: count(stages.filter((s) => !isSide(s))), side: count(stages.filter(isSide)) };
}

// The ticks come after # in the link. Browsers never send that part to the server.
export const backupLink = (page, done) => `${page}#${KEY}${[...done].join(',')}`;

/** The stages in a backup, or null if the text contains none. */
export function readBackup(text, stages) {
  const found = text.match(/#klara=(\S+)/);
  if (!found) return null;
  try {
    const refs = only(decodeURIComponent(found[1]).split(','), stages);
    return refs.length ? refs : null;
  } catch { return null; /* broken encoding */ }
}
