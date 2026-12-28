// Being seen with the app closed: whoever carries the phone is taken through it once and says yes, sees what is missing, and friends read why a position is old.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { crew, clock, MIN, HOUR } from './cloud.mjs';
import { start, stop, world, open, seatOf, until, wait } from './browser.mjs';

const HOME = [39.36, 22.94], chrome = await start();
const need = { skip: chrome ? false : 'needs Chrome, see CHROME in test/browser.mjs', timeout: 60000 };
after(async () => { await stop(); setTimeout(() => process.exit(), 50).unref(); });
const has = (page, where, re, ms) => until(async () => re.test(await page.text(where)), ms);
const said = (p, what) => p.evaluate((w) => __said.filter((s) => s[0] === w), what);
const BARE = { on: false, line: false, loc: 'none', exact: false, battery: false, alerts: false };
/** What somebody allows on the pages that Android opens; afterwards the app is on the screen again. */
const allow = (p, state) => p.evaluate((s) => { Object.assign(__state, s); nativeChanged(); }, state);

test('somebody joins with the Android app: one step after the other, and nothing is reported before they have said yes', need, async () => {
  const { cloud, net } = await world(), [a] = await crew(cloud, 'Άννα');
  const p = await open(net, { native: BARE, storage: { who: { name: '', color: 'blue', photo: null }, seats: [], lang: 'el' } });
  await p.goto(`${net.base}/#join=${a.state.group.code}`);
  await p.fill('#whoName', 'Νίκος');
  await p.locator('[data-form=join] .btn.main').click();
  assert.ok(await has(p, 'dialog', /Βήμα 1 από 6[\s\S]*Τοποθεσία[\s\S]*Ακριβής/, 8000), await p.text('dialog'));
  await p.locator('dialog .btn.main').click();
  assert.deepEqual((await said(p, 'ask')).at(-1), ['ask', 'location']);
  await allow(p, { loc: 'while', exact: true });
  assert.ok(await has(p, 'dialog', /Βήμα 2 από 6[\s\S]*πάντα/i), await p.text('dialog'));
  await p.locator('dialog .btn.main').click();
  assert.deepEqual((await said(p, 'ask')).at(-1), ['ask', 'always']);
  await allow(p, { loc: 'always' });
  assert.ok(await has(p, 'dialog', /Βήμα 3 από 6[\s\S]*Ειδοποιήσεις/), await p.text('dialog'));
  await p.locator('dialog [data-do=setupSkip]').click();                   // this one they'd rather not
  assert.ok(await has(p, 'dialog', /Βήμα 4 από 6[\s\S]*μπαταρία/), await p.text('dialog'));
  await p.locator('dialog .btn.main').click();
  assert.deepEqual((await said(p, 'ask')).at(-1), ['ask', 'battery']);
  await allow(p, { battery: true });
  assert.ok(await has(p, 'dialog', /Βήμα 5 από 6[\s\S]*Samsung/), await p.text('dialog'));
  await p.locator('dialog [data-do=setupSkip]').click();
  assert.ok(await has(p, 'dialog', /Βήμα 6 από 6[\s\S]*Παρέα[\s\S]*και με κλειστή εφαρμογή/), await p.text('dialog'));
  assert.equal((await said(p, 'begin')).length, 0, 'it has begun to report, and nobody has said yes');
  await p.locator('dialog .btn.main').click();
  assert.ok(await until(async () => (await said(p, 'begin')).at(-1)?.[1].split('\t')[1] === 'precise'));
  await allow(p, { on: true, line: true });
  assert.ok(await until(async () => !(await p.locator('dialog').count())));
  assert.ok(await has(p, '.away', /ειδοποιήσεις[\s\S]*SOS/), `what they skipped stays there to read: ${await p.text('.away')}`);
  await allow(p, { alerts: true });
  assert.ok(await has(p, '.away', /Σε βλέπουν και με κλειστή εφαρμογή/), await p.text('.away'));
  assert.deepEqual(p.errors, []);
});

test('"not now": it is not asked again, nothing is reported with the app closed, and a line says so with the way back', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος'), p = await open(net, { storage: seatOf(b), native: { on: false, maker: 'Google' } });
  assert.ok(await has(p, 'dialog', /Να σε βλέπει η παρέα «Παρέα» και με κλειστή εφαρμογή;/, 8000), 'whoever was in the group before the update is asked once as well');
  await p.locator('dialog [data-do=setupNot]').click();
  assert.ok(await has(p, '.away', /μόνο όσο είναι ανοιχτό το Parea/), await p.text('.away'));
  await p.reload();
  assert.ok(await has(p, '.away', /μόνο όσο είναι ανοιχτό το Parea/, 8000));
  await wait(2500);
  assert.equal(await p.locator('dialog').count(), 0, 'once is enough');
  assert.equal((await said(p, 'begin')).length, 0);
  await p.locator('.away .btn').click();
  assert.ok(await has(p, 'dialog', /Να σε βλέπει η παρέα/), 'everything is allowed already: only the last question is left');
  await p.locator('dialog .btn.main').click();
  assert.ok(await until(async () => (await said(p, 'begin')).length > 0));
  assert.ok(a.sees(b));
});

test('a second group, on a phone that already reports to the first: only the question whether they may see it too', need, async () => {
  const { cloud, net } = await world(), [boss] = await crew(cloud, 'Μαρία'), [, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(b, { bg: true }), native: true });
  assert.ok(await until(async () => (await said(p, 'begin')).length > 0));
  await p.goto(`${net.base}/#join=${boss.state.group.code}`);
  await p.fill('#whoName', 'Νίκος');
  await p.locator('[data-form=join] .btn.main').click();
  assert.ok(await has(p, 'dialog', /Να σε βλέπει η παρέα/, 8000), await p.text('dialog'));
  assert.doesNotMatch(await p.text('dialog'), /Βήμα/);
  const mine = async () => (await p.evaluate(() => __said.filter((x) => x[0] === 'begin' || x[0] === 'modes').at(-1)))[1].split('\n').find((l) => l.includes(`/ot/${boss.seat.gid}/`))?.split('\t')[1];
  assert.notEqual(await mine(), 'precise');
  await p.locator('dialog .btn.main').click();
  assert.ok(await until(async () => (await mine()) === 'precise'));
});

test('Android has taken something away again: the line says what, and its button leads to the right page', need, async () => {
  const { cloud, net } = await world(), [, b] = await crew(cloud, 'Άννα', 'Νίκος'), p = await open(net, { storage: seatOf(b, { bg: true }), native: true });
  assert.ok(await has(p, '.away', /Σε βλέπουν και με κλειστή εφαρμογή/));
  for (const [state, text, ask] of [[{ battery: false }, /μπαταρία/, 'battery'], [{ battery: true, limited: true }, /περιορίζει/, 'app'], [{ limited: false, loc: 'while' }, /«Πάντα»/, 'always'], [{ loc: 'while', exact: false }, /«Ακριβής τοποθεσία»/, 'location'], [{ loc: 'none', exact: false, on: false }, /δεν σε βλέπει κανείς/, 'location'], [{ loc: 'always', exact: true, on: true, alerts: false }, /SOS/, 'alerts']]) {
    await allow(p, state);
    assert.ok(await has(p, '.away', text), `${JSON.stringify(state)}: ${await p.text('.away')}`);
    await p.locator('.away .btn').click();
    assert.deepEqual((await said(p, 'ask')).at(-1), ['ask', ask]);
  }
  await allow(p, { alerts: true, on: false });
  assert.ok(await has(p, '.away', /σταμάτησε/), await p.text('.away'));
  const n = (await said(p, 'begin')).length;
  await p.locator('.away .btn').click();
  assert.ok(await until(async () => (await said(p, 'begin')).length > n), 'started again');
  await allow(p, { on: true });
  assert.ok(await has(p, '.away', /Σε βλέπουν και με κλειστή εφαρμογή/));
});

test('Android had stopped it during the night: they read from when to when, and what helps against it', need, async () => {
  const { cloud, net } = await world(), [, b] = await crew(cloud, 'Άννα', 'Νίκος'), from = clock() - 5 * HOUR;
  const p = await open(net, { storage: seatOf(b, { bg: true }), native: { gapFrom: from, gapTo: from + 3 * HOUR } }), at = (ts) => new Date(ts).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Europe/Athens' });
  assert.ok(await has(p, '.away', new RegExp(`${at(from)}[\\s\\S]*${at(from + 3 * HOUR)}`)), await p.text('.away'));
  await p.locator('.away .btn').click();
  assert.ok(await has(p, 'dialog', /Samsung|Εφαρμογές που δεν κοιμούνται/), await p.text('dialog'));
});

test('paused, by hand, or on a computer: no such line', need, async () => {
  const { cloud, net } = await world(), [, b, c] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await b.say('mode', { mode: 'paused' });
  const p = await open(net, { storage: seatOf(b, { bg: true }), native: true }), q = await open(net, { storage: seatOf(c), at: null, agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140 Safari/537.36' });
  assert.ok(await has(p, '#panel', /Άννα/) && await has(q, '#panel', /Άννα/));
  assert.deepEqual([await p.locator('.away').count(), await q.locator('.away').count()], [0, 0]);
});

// ───────────── what friends read ─────────────

test('a phone that lies still: since when they are there, and that it is active, are two different things', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.link(); await b.close(); await b.listen(4);
  for (let i = 0; i < 4; i++) { await b.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 9, tst: clock() / 1000 }); await cloud.pass(3 * MIN); }
  await b.line.send('ping');
  await cloud.pass(MIN);
  const p = await open(net, { storage: seatOf(a) });
  await p.locator(`.person[data-id="${b.id}"]`).click();
  assert.ok(await has(p, '#panel h2 + .sub', /από τις \d\d:\d\d · ενεργό πριν 60 δευτ|από τις \d\d:\d\d · ενεργό πριν 1 λεπ/), await p.text('#panel'));
  assert.match(await p.text('#panel .facts'), /Θέση[\s\S]*πριν 4 λεπ/, 'measured four minutes ago');
});

test('a phone that no longer answers: the list and the card say so, and not only how old the position is', need, async () => {
  const { cloud, net } = await world(), [a, b, c] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await b.link(); await b.close(); await b.listen(4);
  await b.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 9, tst: clock() / 1000 });
  await c.say('loc', { lat: HOME[0], lon: HOME[1] + 0.01, acc: 9, ts: clock() }); await c.close();
  b.line.wire.dead = true;
  await cloud.pass(50 * MIN);
  const p = await open(net, { storage: seatOf(a) });
  assert.ok(await has(p, `.person[data-id="${b.id}"]`, /Δεν απαντάει/, 40000), await p.text('#panel'));
  assert.doesNotMatch(await p.text(`.person[data-id="${c.id}"]`), /Δεν απαντάει/, 'hers never reported by itself');
  await p.locator(`.person[data-id="${b.id}"]`).click();
  assert.ok(await has(p, '.stale', /Το κινητό δεν απαντάει από τις \d\d:\d\d/), await p.text('.stale'));
  await p.locator('[data-do=back]').click();
  await p.locator(`.person[data-id="${c.id}"]`).click();
  assert.ok(await has(p, '.stale', /μόνο όσο έχει ανοιχτό το Parea/), await p.text('.stale'));
});
