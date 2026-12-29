// Keeps answers for a while, so that we do not ask the same thing over and over.

/** Wraps get(key) so that the same answer is reused for ttl milliseconds. Errors are not kept. */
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

// Large answers are kept in the phone's cache and survive closing the app. The name has a different prefix
// than the one in sw.js, so they also survive app updates.
const STORE = 'hamtat';
export async function readSaved(url) {
  try {
    const response = await (await caches.open(STORE)).match(url);
    return response ? await response.json() : null; // { time, data }
  } catch { return null; }
}
export async function save(url, data) {
  try { await (await caches.open(STORE)).put(url, new Response(JSON.stringify({ time: Date.now(), data }))); } catch { /* still usable */ }
}
