import test from 'node:test';
import assert from 'node:assert/strict';
import { readDone, summary, backupLink, readBackup } from '../js/done.js';

const stages = [{ ref: '1', total: 8000 }, { ref: '2', total: 6000 }, { ref: '5:1', total: 3000 }];

test('inget eller trasigt sparat ger inga gångna etapper', () => {
  for (const saved of [null, 'skräp', { a: 1 }, [null, 7]]) assert.deepEqual([...readDone(saved, stages)], []);
});
test('etapper som inte finns ignoreras', () => assert.deepEqual([...readDone(['2', '99'], stages)], ['2']));
test('huvudetapper och sidoetapper räknas var för sig, i antal och meter', () => {
  assert.deepEqual(summary(stages, new Set(['1', '5:1'])), {
    main: { count: 1, of: 2, metres: 8000, ofMetres: 14000 },
    side: { count: 1, of: 1, metres: 3000, ofMetres: 3000 },
  });
});
test('säkerhetskopian går att läsa in igen', () => {
  const link = backupLink('https://x.se/app/', new Set(['1', '5:1']));
  assert.deepEqual(readBackup(link, stages), ['1', '5:1']);
});
test('länken fungerar även med text runt, eller med kolon omskrivet av en annan app', () => {
  assert.deepEqual(readBackup('Mina etapper: https://x.se/app/#klara=1,5%3A1 hej', stages), ['1', '5:1']);
});
test('text som inte är en säkerhetskopia ger null, och okända etapper tas bort', () => {
  for (const text of ['', 'https://x.se/app/', '#klara=', '#klara=99', '#klara=%E0%A4%A']) assert.equal(readBackup(text, stages), null);
  assert.deepEqual(readBackup('#klara=1,99,1', stages), ['1']);
});
