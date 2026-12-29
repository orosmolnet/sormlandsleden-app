// Checks which departures Trafiklab has along the trail outside SL. Run: npm run prova-trafiklab
// The key is read from .env (TRAFIKLAB_KEY=...) and never printed.
const API = 'https://realtime-api.trafiklab.se/v1';
const PLACES = ['Flen', 'Nyköping', 'Katrineholm', 'Malmköping', 'Trosa', 'Norrköping']; // 18 calls, the limit is 25 per minute
const key = process.env.TRAFIKLAB_KEY?.trim();
if (!key) {
  console.error('Hittar ingen TRAFIKLAB_KEY i .env');
  process.exit(1);
}

async function get(path) {
  const response = await fetch(`${API}${path}?key=${encodeURIComponent(key)}`, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`svar ${response.status}`); // never the address: it contains the key
  return response.json();
}
const tomorrow = new Date(Date.now() + 86400000).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });

for (const place of PLACES) {
  try {
    const { stop_groups: groups } = await get(`/stops/name/${encodeURIComponent(place)}`);
    const group = groups?.[0];
    if (!group) { console.log(`\n${place}: ingen träff`); continue; }
    console.log(`\n${place}: ${group.name} (${group.id}), ${group.transport_modes?.join(', ')}`);
    for (const [label, time] of [['nu', ''], ['i morgon 08', `/${tomorrow}T08:00`]]) {
      const { departures = [] } = await get(`/departures/${group.id}${time}`);
      const live = departures.filter((d) => d.is_realtime).length;
      const operators = [...new Set(departures.map((d) => d.agency?.name))].join(', ');
      console.log(`  ${label}: ${departures.length} avgångar, ${live} med realtid. ${operators}`);
      for (const d of departures.slice(0, 2)) console.log(`    ${d.scheduled?.slice(11, 16)} ${d.route?.transport_mode} ${d.route?.designation ?? ''} mot ${d.route?.direction}`);
    }
  } catch (error) {
    console.log(`\n${place}: gick inte (${error.message})`);
  }
}
