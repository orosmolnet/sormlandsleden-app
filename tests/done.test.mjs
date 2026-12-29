import test from 'node:test';
import assert from 'node:assert/strict';
import { readDone, summary, backupLink, readBackup } from '../js/done.js';

const stages = [{ ref: '1', total: 8000 }, { ref: '2', total: 6000 }, { ref: '5:1', total: 3000 }];

test('nothing saved, or junk, gives no completed stages', () => {
  for (const saved of [null, 'skräp', { a: 1 }, [null, 7]]) assert.deepEqual([...readDone(saved, stages)], []);
});
test('stages that do not exist are ignored', () => assert.deepEqual([...readDone(['2', '99'], stages)], ['2']));
test('main and side stages are counted separately, in number and metres', () => {
  assert.deepEqual(summary(stages, new Set(['1', '5:1'])), {
    main: { count: 1, of: 2, metres: 8000, ofMetres: 14000 },
    side: { count: 1, of: 1, metres: 3000, ofMetres: 3000 },
  });
});
test('the backup can be read back', () => {
  const link = backupLink('https://x.se/app/', new Set(['1', '5:1']));
  assert.deepEqual(readBackup(link, stages), ['1', '5:1']);
});
test('the link works with text around it, or with the colon escaped by another app', () => {
  assert.deepEqual(readBackup('Mina etapper: https://x.se/app/#klara=1,5%3A1 hej', stages), ['1', '5:1']);
});
test('text that is not a backup gives null, and unknown stages are removed', () => {
  for (const text of ['', 'https://x.se/app/', '#klara=', '#klara=99', '#klara=%E0%A4%A']) assert.equal(readBackup(text, stages), null);
  assert.deepEqual(readBackup('#klara=1,99,1', stages), ['1']);
});
