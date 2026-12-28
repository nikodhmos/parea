// Things that have to agree with each other when a new version goes out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('31. the version the server calls the newest is the one in the APK, and the code here is that one or the next, which is still being tried out', async () => {
  const { LATEST } = await import('../public/version.js'), code = +read('android/AndroidManifest.xml').match(/versionCode="(\d+)"/)[1];
  assert.ok(code === LATEST || code === LATEST + 1, `${code}, and everybody is offered ${LATEST}`);
  const r = spawnSync('aapt', ['dump', 'badging', 'public/parea.apk'], { encoding: 'utf8', cwd: new URL('..', import.meta.url) });
  if (!r.error) assert.equal(+r.stdout.match(/versionCode='(\d+)'/)[1], LATEST, 'public/parea.apk is an older one: run android/build.sh');
});

test('34. neither the signing key nor its password is in the repo', () => {
  const r = spawnSync('git', ['ls-files'], { encoding: 'utf8', cwd: new URL('..', import.meta.url) }), files = r.stdout?.split('\n') || [];
  assert.deepEqual(files.filter((f) => /keystore|\.jks$|\.pass$/.test(f)), []);
  assert.doesNotMatch(read('android/build.sh'), /pass(word)?[: =]+["']?pareapass/, 'written into the script');
  assert.match(read('.gitignore'), /^keystore\.pass$/m);
});

test('the service worker keeps every file the page needs to open without a connection', () => {
  // live.js is another page, for somebody outside the group: it shows nothing without a connection anyway.
  const shell = read('public/sw.js').match(/SHELL = \[([^\]]+)\]/)[1];
  for (const f of readdirSync(new URL('../public/', import.meta.url)).filter((x) => /\.(js|css)$/.test(x) && !['sw.js', 'live.js'].includes(x))) assert.ok(shell.includes(`'/${f}'`), f);
});

test('every text is there in both languages', async () => {
  globalThis.document ??= { documentElement: {} };
  const { missing } = await import('../public/i18n.js');
  assert.deepEqual(missing(), [[], []]);
});

test('the page, the service worker and the server mean the same version of the web app', async () => {
  const { WEB } = await import('../public/web.js');
  assert.equal(+read('public/sw.js').match(/CACHE = 'parea-(\d+)'/)[1], WEB, 'with the old number the files from before stay in the cache');
});

test('no text is written over by another one of the same name', () => {
  const s = read('public/i18n.js').replace(/^\s*\/\/.*$/gm, '').replace(/'(?:\\.|[^'\\])*'/g, "''").replace(/\w+: \{[^{}]*\}/g, (x) => `${x.split(':')[0]}: ''`);
  for (const lang of ['EN', 'EL']) {
    const keys = [...s.slice(s.indexOf(`const ${lang} = {`) + 12, s.indexOf('\n};', s.indexOf(`const ${lang} = {`))).matchAll(/(?:^|[,{])\s*(\w+):/gm)].map((m) => m[1]);
    assert.ok(keys.length > 300, `${keys.length}`);
    assert.deepEqual(keys.filter((k, i) => keys.indexOf(k) !== i), [], lang);
  }
});
