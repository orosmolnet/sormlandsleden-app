import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const modules = readdirSync(new URL('../js', import.meta.url)).map((file) => `js/${file}`).sort();
const site = 'https://etappkartan.se/';

test('all modules are preloaded, so that the browser does not find them one import at a time', () => {
  const preloaded = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);
  assert.deepEqual(preloaded.sort(), modules.filter((file) => file !== 'js/app.js'));
});
test('the service worker saves every module, and every file it saves exists', () => {
  const files = [...read('sw.js').match(/FILES = \[(.*?)\];/s)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(files.filter((file) => file.startsWith('js/')).sort(), modules);
  for (const file of files) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), file);
});
test('other websites are not told where the visitor came from', () => {
  for (const page of [html, read('404.html')]) assert.match(page, /<meta name="referrer" content="no-referrer">/);
});
test('the content policy starts from nothing and closes what does not fall back to default-src', () => {
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  for (const rule of ["default-src 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'none'"]) assert.ok(policy.includes(rule), rule);
  assert.doesNotMatch(policy, /unsafe|\*/);
});
test('robots.txt, the sitemap and the page agree on the address', () => {
  assert.ok(read('robots.txt').includes(`Sitemap: ${site}sitemap.xml`));
  assert.ok(read('sitemap.xml').includes(`<loc>${site}</loc>`));
  assert.ok(html.includes(`<link rel="canonical" href="${site}">`));
});
test('the 404 page says in Swedish what happened and links to the map', () => {
  const page = read('404.html');
  assert.match(page, /<html lang="sv">/);
  assert.match(page, /<title>Sidan finns inte/);
  assert.match(page, /<h1>Sidan finns inte<\/h1>/);
  assert.match(page, /<a href="\/">/);
  const text = page.match(/<main>(.*?)<\/main>/s)[1].replace(/<a .*?<\/a>/gs, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  assert.ok(text.length >= 150, `${text.length} characters`);
});
test('the new files are published, also those in a folder that starts with a dot', () => {
  const workflow = read('.github/workflows/publicera.yml');
  for (const file of ['404.html', 'robots.txt', 'sitemap.xml']) assert.match(workflow, new RegExp(`cp -r .*${file}`));
  assert.match(workflow, /\.well-known\/security\.txt/);
  assert.match(workflow, /include-hidden-files: true/);
});
test('each publication gets its own version, so that phones always receive the update', () => {
  const [, version] = read('sw.js').match(/const CACHE = '(etapp-1-[^']+)'/);
  assert.equal(version, 'etapp-1-local');
  const workflow = read('.github/workflows/publicera.yml');
  assert.ok(workflow.includes('sed -i "s/etapp-1-local/etapp-1-${GITHUB_SHA::12}/" ut/sw.js'));
  assert.ok(workflow.includes('grep -q "etapp-1-${GITHUB_SHA::12}" ut/sw.js'));
});
test('a cache is only saved after a successful build, and its key covers everything the result depends on', () => {
  const workflow = read('.github/workflows/publicera.yml');
  assert.doesNotMatch(workflow, /uses: actions\/cache@/);
  for (const id of ['hamta', 'bygg']) assert.ok(workflow.includes(`if: steps.${id}.outputs.ok == 'true'`), id);
  const importsOf = (file, seen = new Set()) => {
    if (seen.has(file)) return seen;
    seen.add(file);
    for (const [, path] of read(file).matchAll(/^import .* from '(\.[^']+)';/gm)) importsOf(new URL(path, `file:///${file}`).pathname.slice(1), seen);
    return seen;
  };
  const keys = [...workflow.matchAll(/ key: (.*)/g)].map((m) => m[1]);
  for (const [prefix, script] of [['tidtabell-', 'scripts/hamta-tidtabell.mjs'], ['karta-', 'scripts/bygg-karta.mjs']]) {
    const mine = keys.filter((key) => key.startsWith(prefix));
    assert.ok(mine.length);
    for (const key of mine) for (const file of importsOf(script)) assert.ok(key.includes(`'${file}'`), `${prefix} ${file}`);
  }
});
test('screen readers hear messages also while the panel is folded', () => {
  assert.doesNotMatch(html.slice(html.indexOf('<main'), html.indexOf('</main>')), /id="announce"/);
  assert.match(html, /<p id="announce" class="visually-hidden" role="status">/);
});
