import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dropDeadLinks, pickServices, formatHours } from '../scripts/services.mjs';

const line = [[59, 18], [59.01, 18]];
let id = 0;
const node = (tags, lon = 18.001, lat = 59.005) => ({ type: 'node', id: ++id, lat, lon, tags });
const types = (...e) => pickServices(e, line).map((s) => `${s.kind}:${s.type}`);

test('recognises food and lodging', () => {
  assert.deepEqual(types(node({ amenity: 'cafe' })), ['food:cafe']);
  assert.deepEqual(types(node({ shop: 'supermarket' })), ['food:supermarket']);
  assert.deepEqual(types(node({ tourism: 'hostel' })), ['sleep:hostel']);
  assert.deepEqual(types(node({ tourism: 'camp_site', backcountry: 'yes' })), ['sleep:tent_site']);
});
test('a hotel with a restaurant is listed under both food and sleep', () => assert.deepEqual(types(node({ tourism: 'hotel', amenity: 'restaurant' })).sort(), ['food:restaurant', 'sleep:hotel']));
test('restaurants within 1 km, shops and lodging within 2 km', () => {
  // 0.01 degrees of longitude is about 570 m here.
  assert.deepEqual(types(node({ amenity: 'cafe' }, 18.02), node({ shop: 'supermarket' }, 18.02), node({ tourism: 'hotel' }, 18.03)).sort(), ['food:supermarket', 'sleep:hotel']);
  assert.deepEqual(types(node({ shop: 'supermarket' }, 18.04), node({ tourism: 'hotel' }, 18.04)), []);
});
test('private places are excluded', () => assert.deepEqual(types(node({ tourism: 'camp_site', access: 'private' }), node({ tourism: 'wilderness_hut', access: 'no' })), []));
test('the same place mapped twice becomes one', () => assert.equal(types(node({ tourism: 'hostel', name: 'STF Gården' }), node({ tourism: 'hostel', name: 'STF gården' }, 18.0015)).length, 1));
test('two different places next to each other are kept', () => assert.equal(types(node({ amenity: 'cafe', name: 'A' }), node({ amenity: 'cafe', name: 'B' })).length, 2));

const one = (tags) => pickServices([node({ amenity: 'cafe', ...tags })], line)[0];
test('website: only http and https, and https is added if missing', () => {
  assert.equal(one({ website: 'https://a.se/x' }).web, 'https://a.se/x');
  assert.equal(one({ 'contact:website': 'www.a.se' }).web, 'https://www.a.se/');
  assert.equal(one({ website: 'javascript:alert(1)' }).web, undefined);
  assert.equal(one({ website: 'finns ej' }).web, undefined);
});
test('phone: the first number if there are several', () => {
  assert.equal(one({ phone: '+46 8 123 45 67; +46 70 111 22 33' }).phone, '+46 8 123 45 67');
  assert.equal(one({ phone: 'fråga i kassan' }).phone, undefined);
});

test('opening hours become Swedish', () => {
  assert.deepEqual(formatHours('Mo-Fr 07:00-23:00; Sa,Su 08:00-22:00; PH off'), ['mån–fre 07:00–23:00', 'lör, sön 08:00–22:00', 'helgdagar stängt']);
  assert.deepEqual(formatHours('May-Sep: Mo 10:00-16:00'), ['maj–sep: mån 10:00–16:00']);
  assert.deepEqual(formatHours('24/7'), ['Dygnet runt']);
});
test('opening hours that cannot be parsed safely are not shown at all', () => {
  for (const raw of [undefined, '', 'sunrise-sunset', 'Mo-Fr 10:00-12:00 "ring först"', 'Mo[1] 10:00-12:00']) assert.equal(formatHours(raw), null);
});

test('the data: stage 1 has food and there are hostels along the trail', () => {
  const { stages } = JSON.parse(readFileSync(new URL('../data/etapper.json', import.meta.url)));
  assert.ok(stages.find((s) => s.ref === '1').services?.some((s) => s.kind === 'food'));
  assert.ok(stages.some((s) => s.services?.some((x) => x.type === 'hostel')));
});
test('links to domains that no longer exist are dropped, but not because of a temporary fault', async () => {
  const fail = (code) => { throw Object.assign(new Error(code), { code }); };
  const lookup = async (host) => ({ 'gone.se': () => fail('ENOTFOUND'), 'empty.se': () => fail('ENODATA'), 'busy.se': () => fail('ESERVFAIL'), 'works.se': () => ['1.2.3.4'] })[host]();
  const services = ['gone', 'empty', 'busy', 'works'].map((name) => ({ name, web: `https://${name}.se/` }));
  const dropped = await dropDeadLinks([{ services: [...services, { name: 'none' }] }], lookup);
  assert.deepEqual(dropped.sort(), ['empty.se', 'gone.se']);
  assert.deepEqual(services.map((s) => 'web' in s), [false, false, true, true]);
});
