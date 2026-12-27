// Sparar svar en stund, så att vi inte frågar samma sak om och om igen.

/** Gör om get(key) så att samma svar återanvänds i ttl millisekunder. Fel sparas inte. */
export function remember(ttl, get, now = Date.now) {
  const saved = new Map();
  return (key) => {
    const hit = saved.get(key);
    if (hit && now() - hit.time < ttl) return hit.answer;
    const answer = get(key);
    saved.set(key, { time: now(), answer });
    answer.catch(() => saved.delete(key));
    return answer;
  };
}

// Stora svar sparas i mobilens cache och finns kvar när appen stängs. Namnet börjar inte som i sw.js,
// så de ligger kvar när appen uppdateras.
const STORE = 'hamtat';
export async function readSaved(url) {
  try {
    const response = await (await caches.open(STORE)).match(url);
    return response ? await response.json() : null; // { time, data }
  } catch { return null; }
}
export async function save(url, data) {
  try { await (await caches.open(STORE)).put(url, new Response(JSON.stringify({ time: Date.now(), data }))); } catch { /* går att använda ändå */ }
}
