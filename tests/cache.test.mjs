import test from 'node:test';
import assert from 'node:assert/strict';
import { remember } from '../js/cache.js';

test('the same question within the time gives a single call, then it is fetched again', async () => {
  let time = 0; let calls = 0;
  const get = remember(60000, async (key) => `${key}${++calls}`, () => time);
  assert.deepEqual([await get('a'), await get('a'), await get('b')], ['a1', 'a1', 'b2']);
  time = 60000;
  assert.equal(await get('a'), 'a3');
});
test('a failed call is not kept', async () => {
  let calls = 0;
  const get = remember(60000, async () => { if (++calls === 1) throw new Error('nej'); return 'ok'; }, () => 0);
  await assert.rejects(get('a'));
  assert.equal(await get('a'), 'ok');
});
