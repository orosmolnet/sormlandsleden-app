// Picks places to eat, shop and sleep along a stage from OpenStreetMap data.
import { distance, locate, measure } from '../js/geo.js';

const FOOD_OFFSET = 1000; // metres from the trail
const SHOP_OFFSET = 2000; // supplies and a bed are worth a longer detour
const SLEEP_OFFSET = 2000;
const SAME_PLACE = 150; // the same name this close together is the same place, mapped twice

const FOOD = ['cafe', 'restaurant', 'fast_food', 'pub'];
const SHOPS = ['supermarket', 'convenience', 'farm', 'bakery'];
const SLEEP = { hostel: 'hostel', hotel: 'hotel', motel: 'hotel', guest_house: 'guest_house', camp_site: 'camp_site', chalet: 'chalet', wilderness_hut: 'hut', alpine_hut: 'hut' };

function kindsOf(t) {
  if (['private', 'no'].includes(t.access)) return [];
  const kinds = [];
  if (FOOD.includes(t.amenity)) kinds.push({ kind: 'food', type: t.amenity, max: FOOD_OFFSET });
  else if (SHOPS.includes(t.shop)) kinds.push({ kind: 'food', type: t.shop, max: SHOP_OFFSET });
  if (SLEEP[t.tourism]) {
    const type = t.tourism === 'camp_site' && t.backcountry === 'yes' ? 'tent_site' : SLEEP[t.tourism];
    kinds.push({ kind: 'sleep', type, max: SLEEP_OFFSET });
  }
  return kinds;
}

const WORDS = {
  Mo: 'mån', Tu: 'tis', We: 'ons', Th: 'tors', Fr: 'fre', Sa: 'lör', Su: 'sön', PH: 'helgdagar', off: 'stängt', closed: 'stängt',
  Jan: 'jan', Feb: 'feb', Mar: 'mar', Apr: 'apr', May: 'maj', Jun: 'jun', Jul: 'jul', Aug: 'aug', Sep: 'sep', Oct: 'okt', Nov: 'nov', Dec: 'dec',
};

/** Opening hours in Swedish, one line per rule. Null if something cannot be parsed: rather nothing than wrong. */
export function formatHours(raw) {
  if (!raw || /["|[\]()]/.test(raw)) return null;
  if (raw.trim() === '24/7') return ['Dygnet runt'];
  let known = true;
  const text = raw.replace(/\p{L}+/gu, (word) => WORDS[word] ?? (known = false, word));
  if (!known) return null;
  return text.replace(/\s*-\s*/g, '–').replace(/,\s*/g, ', ').split(';').map((row) => row.trim()).filter(Boolean);
}

// Anyone can edit OpenStreetMap, so an address only gets through if it is an ordinary web address.
function webOf(t) {
  const raw = (t.website ?? t['contact:website'] ?? '').trim();
  try {
    const url = new URL(/^www\./i.test(raw) ? `https://${raw}` : raw);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch { return undefined; }
}
function phoneOf(t) {
  const first = (t.phone ?? t['contact:phone'] ?? '').split(/[;,/]/)[0].trim();
  return /^\+?[\d\s()-]{5,}$/.test(first) ? first : undefined;
}

export function pickServices(elements, points) {
  const cum = measure(points);
  const kept = [];
  for (const e of elements) {
    const kinds = kindsOf(e.tags);
    if (!kinds.length) continue;
    const pos = [e.lat ?? e.center.lat, e.lon ?? e.center.lon];
    const { along, offset } = locate(points, cum, pos);
    const name = e.tags.name;
    for (const { kind, type, max } of kinds) {
      if (offset > max) continue;
      if (name && kept.some((k) => k.kind === kind && k.name?.toLowerCase() === name.toLowerCase() && distance(k.pos, pos) < SAME_PLACE)) continue;
      // Missing fields become undefined and are then left out of the file.
      kept.push({
        kind, type, name, pos: pos.map((n) => Number(n.toFixed(5))), along: Math.round(along), offset: Math.round(offset),
        hours: formatHours(e.tags.opening_hours) ?? undefined, phone: phoneOf(e.tags), web: webOf(e.tags),
      });
    }
  }
  return kept.sort((a, b) => a.along - b.along);
}

/** Removes links whose domain is gone, since anyone could register it. Changes stages and returns the hosts. */
export async function dropDeadLinks(stages, lookup) {
  const linked = stages.flatMap((s) => s.services).filter((s) => s.web);
  const hosts = [...new Set(linked.map((s) => new URL(s.web).hostname))];
  const dead = new Set();
  await Promise.all(hosts.map(async (host) => {
    // Other errors may be temporary, and then the link stays.
    try { await lookup(host); } catch (error) { if (['ENOTFOUND', 'ENODATA'].includes(error.code)) dead.add(host); }
  }));
  for (const s of linked) if (dead.has(new URL(s.web).hostname)) delete s.web;
  return [...dead];
}
