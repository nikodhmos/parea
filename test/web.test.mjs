// The web app in a real Chrome, against the real server code: npm run test:web
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { crew, at, stroll, clock, MIN, HOUR } from './cloud.mjs';
import { start, stop, world, open, seatOf, until, wait } from './browser.mjs';

const HOME = [39.36, 22.94];
const chrome = await start();
const need = { skip: chrome ? false : 'needs Chrome, see CHROME in test/browser.mjs', timeout: 60000 };
after(async () => { await stop(); setTimeout(() => process.exit(), 50).unref(); });
const has = (page, where, re, ms) => until(async () => re.test(await page.text(where)), ms);

test('1. an old position says why it is old, in the list and on the person', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.link();
  await b.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 9, tst: clock() / 1000 });
  await b.report({ _type: 'gps', why: 'off' });
  const p = await open(net, { storage: seatOf(a) });
  assert.ok(await has(p, '#panel', /Νίκος/));
  assert.ok(await p.locator(`.person.old[data-id="${b.id}"]`).count(), 'greyed out at once, not after five minutes');
  await p.locator(`.person[data-id="${b.id}"]`).click();
  assert.ok(await has(p, '#panel', /Η τοποθεσία είναι κλειστή στο κινητό/), await p.text('#panel'));
});

test('known only by its cell tower: the list and the map say roughly where, and not a house', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.link(false);
  await b.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 1400, tst: clock() / 1000 });
  const p = await open(net, { storage: seatOf(a) });
  assert.ok(await has(p, '#panel', /Κάπου εδώ, σε 1,4 χλμ/), await p.text('#panel'));
  await cloud.pass(5000);
  await b.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 20, tst: clock() / 1000 });
  assert.ok(await until(async () => !/Κάπου εδώ/.test(await p.text('#panel'))));
});

test('2. during an SOS the screen says "exact", and that a pause waits for "I\'m OK"', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(b) });
  assert.ok(await until(() => a.sees(b).loc));
  await b.say('sos', { on: true });
  assert.ok(await has(p, '#notes', /SOS είναι ανοιχτό/), await p.text('#notes'));
  await p.locator('.self .chip').click();
  assert.ok(await has(p, 'dialog', /ισχύει μόλις πατήσεις «Είμαι καλά»/), await p.text('dialog'));
  await p.locator('dialog [data-do=pause][data-v="0"]').click();
  await wait(1500);
  assert.ok(a.sees(b).loc, 'friends still see them');
  assert.ok(await has(p, '.self', /φαίνεται ακριβώς πού είσαι/), await p.text('.self'));
  assert.deepEqual((await p.saved()).todo, {}, 'the server has the choice, so the phone stops repeating it');
  await p.locator('dialog [data-do=close]').click();
  await p.locator('[data-do=sosEnd]').click();
  assert.ok(await until(() => a.sees(b).mode === 'paused' && !a.sees(b).loc), 'the pause begins now');
});

test('3. "1 hour" pressed without a signal, signal found two hours later: seen again, and nothing is repeated', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(b) });
  assert.ok(await until(() => a.sees(b).loc));
  net.cut();
  await p.locator('.self .chip').click();
  await p.locator('dialog [data-do=pause][data-v="1"]').click();
  await p.locator('dialog [data-do=close]').click();
  assert.ok(await has(p, '.self', /Δεν ισχύει ακόμα η παύση/, 7000), await p.text('.self'));
  await cloud.pass(2 * HOUR);
  await p.clock.fastForward(2 * HOUR);
  assert.ok(await until(async () => !/Δεν ισχύει ακόμα/.test(await p.text('.self')), 7000), `the hour is long over, but it still says: ${await p.text('.self')}`);
  const n = net.sent.length;
  net.mend();
  assert.ok(await until(() => a.sees(b).mode === 'precise' && a.sees(b).loc?.ts > clock() - 20e3, 20000), JSON.stringify(a.sees(b)));
  await wait(7000);
  const repeats = net.sent.slice(n).filter((s) => s.body?.t === 'mode').length;
  assert.ok(repeats <= 2, `${repeats} times the same message in a few seconds`);
});

test('5. the sender reads where it rang and who has seen it, as two different things', need, async () => {
  const { cloud, net } = await world(), [a, b, c] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await b.link();
  await b.listen(3);
  const p = await open(net, { storage: seatOf(a) });
  assert.ok(await has(p, '#panel', /Νίκος/));
  await a.say('sos', { on: true });
  await b.line.send(JSON.stringify({ _type: 'got', of: a.id }));
  assert.ok(await has(p, '.note.sos', /Χτυπάει σε: Νίκος/), await p.text('.note.sos'));
  assert.doesNotMatch(await p.text('.note.sos'), /Το είδε/);
  await b.line.send(JSON.stringify({ _type: 'saw', of: a.id }));
  assert.ok(await has(p, '.note.sos', /Το είδε: Νίκος/), await p.text('.note.sos'));
  assert.match(await p.text('.note.sos'), /Δεν έφτασε ακόμα: Μαρία/);
});

test('5. a friend\'s SOS on the screen counts as seen only after a tap, and sounds again until then', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(b) });
  assert.ok(await has(p, '#panel', /Άννα/));
  await a.say('sos', { on: true, loc: at(...HOME) });
  assert.ok(await has(p, 'dialog', /Άννα: χρειάζεται βοήθεια/));
  assert.ok(await until(() => a.me.rang.length));
  assert.deepEqual(a.me.saw, []);
  const n = await p.evaluate(() => __sounds.length);
  await p.clock.fastForward(8 * MIN);                                      // the first five minutes are without a gap
  assert.ok(await until(async () => (await p.evaluate(() => __sounds.length)) > n), 'sounds again after some minutes');
  await p.locator('dialog [data-do=close]').click();
  assert.ok(await until(() => a.me.saw.length));
});

const strangers = async (cloud) => { const [boss, anna] = await crew(cloud, 'Άγνωστος', 'Άννα'); await anna.say('ticket', { home: true }); return { boss, anna, ticket: anna.last('ticket').ticket }; };

test('6. somebody else\'s sign-in link: not one position goes out before the button is pressed', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Φίλος', 'Νίκος'), { boss, anna, ticket } = await strangers(cloud);
  const p = await open(net, { storage: seatOf(b) });
  assert.ok(await until(() => a.sees(b).loc), 'their own group sees them');
  await p.goto(`${net.base}/#t=${ticket}`);
  await wait(2500);
  assert.equal(boss.sees(anna).loc, null, 'one tap on a link gave the position to strangers');
  assert.match(await p.text('#steps'), /Παρέα[\s\S]*Άννα[\s\S]*βλέπουν/, 'the question says which group, as whom, and what they will see');
  await p.locator('[data-do=stepBack]').first().click();
  assert.equal((await p.saved()).seats.length, 1, '"back" leaves everything as it was');
  await p.goto(`${net.base}/#t=${ticket}`);
  await p.locator('[data-form=claim] .btn.main').click();
  assert.ok(await until(() => boss.sees(anna).loc), 'after a yes it works as before');
});

test('6. in the Android app: a new group can ring at once, but gets no position with the phone locked until that is switched on for it', need, async () => {
  const { cloud, net } = await world(), [, b] = await crew(cloud, 'Φίλος', 'Νίκος'), [boss] = await crew(cloud, 'Άλλος'), mine = b.seat.gid, other = boss.seat.gid;
  const p = await open(net, { storage: seatOf(b, { bg: true }), native: true });
  /** group → what the phone was last told to send there by itself */
  const told = async () => Object.fromEntries(((await p.evaluate(() => __said.filter((s) => s[0] === 'begin' || s[0] === 'modes').at(-1)?.[1])) || '').split('\n').filter(Boolean).map((l) => l.split('\t')).map(([url, how]) => [url.match(/\/ot\/(\w+)\//)[1], how]));
  assert.ok(await until(async () => (await told())[mine] === 'precise'), 'switched on before the update: still on');
  await p.goto(`${net.base}/#join=${boss.state.group.code}`);
  await p.fill('#whoName', 'Νίκος');
  await p.locator('[data-form=join] .btn.main').click();
  assert.ok(await until(async () => (await told())[other]), 'an SOS from there can ring on this phone');
  assert.deepEqual(await told(), { [mine]: 'precise', [other]: 'paused' }, 'the phone reports to the new group with the screen locked, and nobody asked');
  assert.ok(await has(p, 'dialog', /Να σε βλέπει η παρέα/), await p.text('dialog'));
  await p.locator('dialog [data-do=setupNot]').click();
  assert.equal((await told())[other], 'paused', '"not now" means no');
  await p.locator('#sosBtn, [data-do=sos]').first().click();
  await p.locator('#hold').dispatchEvent('keydown', { key: 'Enter' });
  assert.ok(await until(async () => (await p.evaluate(() => __said.filter((s) => s[0] === 'sos').at(-1)))?.[2] === true), 'an SOS shows the real spot there too, with the app closed as well');
  await p.locator('[data-do=sosEnd]').click();
  assert.ok(await until(async () => (await p.evaluate(() => __said.filter((s) => s[0] === 'sos').at(-1)))[2] === false));
  assert.equal((await told())[other], 'paused', 'and nothing any more after "I\'m OK"');
  await p.locator('.away .btn').click();
  await p.locator('dialog [data-do=setupYes]').click();
  assert.ok(await until(async () => (await told())[other] === 'precise'), 'after a yes it does');
  await p.locator('[data-do=settings]').click();
  await p.locator('dialog [data-do=background]').click();
  assert.ok(await has(p, 'dialog', /μόνο για την παρέα/), await p.text('dialog'));
  await p.locator('dialog [data-do=bgSwitch]').click();
  assert.ok(await until(async () => (await told())[other] === 'paused'), 'and with one tap it doesn\'t any more');
  assert.equal((await told())[mine], 'precise', 'the first group keeps its own switch');
});

test('7. paused, then an SOS in the app: the phone sees to the SOS itself and is never told to go on sharing after it', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.say('mode', { mode: 'paused' });
  const p = await open(net, { storage: seatOf(b, { bg: true }), native: true }), said = (what) => p.evaluate((w) => __said.filter((s) => s[0] === w), what);
  const how = async () => ((await p.evaluate(() => __said.filter((s) => s[0] === 'begin' || s[0] === 'modes').at(-1)?.[1])) || '').split('\t')[1];
  assert.ok(await until(async () => (await how()) === 'paused'));
  await p.locator('[data-do=sos]').first().click();
  await p.locator('#hold').dispatchEvent('keydown', { key: 'Enter' });
  assert.ok(await until(() => a.sees(b).sos));
  assert.ok(await until(async () => (await said('sos')).some((s) => s[2] === true)), 'the phone takes over');
  await wait(1000);
  assert.equal(await how(), 'paused', 'the app is closed now, "I\'m OK" is pressed on the notice, and the phone goes on sending');
});

test('22. the list says that an SOS ended by itself', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.say('sos', { on: true });
  await b.close();
  await cloud.pass(12.3 * HOUR);
  const p = await open(net, { storage: seatOf(a) });
  await p.locator('[data-do=tab][data-v=activity]').click();
  assert.ok(await has(p, '#panel', /Το SOS έκλεισε μόνο του.*Νίκος.*Δεν πάτησε «Είμαι καλά»/s), await p.text('#panel'));
});

test('23. a check-in and an emoji without a signal survive closing the app', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος'), words = () => a.log.filter((m) => m.t === 'event' && ['checkin', 'emoji'].includes(m.e.type)).map((m) => m.e);
  const p = await open(net, { storage: seatOf(b) });
  assert.ok(await until(() => a.sees(b).loc));
  net.cut();
  await p.locator('[data-do=checkin]').first().click();
  await p.locator('dialog [data-do=say][data-v="Έφτασα σπίτι"]').click();
  await p.locator(`.person[data-id="${a.id}"]`).click();
  await p.locator('.emojis [data-do=emoji]').first().click();
  assert.ok(await has(p, 'body', /Δεν έφυγε ακόμα/, 8000), 'it says that nothing has gone out');
  const context = p.context();
  await p.close();
  await cloud.pass(40 * MIN);
  net.mend();
  const again = await open(net, { context });
  assert.ok(await until(() => words().length === 2, 8000), `written without a signal, the app closed: ${words().length} of 2 arrived`);
  assert.ok(words().every((e) => Math.abs(clock() - e.ts - 40 * MIN) < 2 * MIN), 'with the time they were written');
  await again.reload();
  await wait(2500);
  assert.equal(words().length, 2, 'once each');
});

const look = (p, on) => p.evaluate((v) => { Object.defineProperty(document, 'hidden', { value: !v, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, on);

test('25. an SOS that came in while the page was hidden sounds as soon as somebody looks', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(a) });
  assert.ok(await has(p, '#panel', /Νίκος/));
  await look(p, false);
  await b.say('sos', { on: true });
  assert.ok(await has(p, 'dialog', /χρειάζεται βοήθεια/));
  await wait(800);
  assert.equal(await p.evaluate(() => __sounds.length), 0);
  await look(p, true);
  assert.ok(await until(() => p.evaluate(() => __sounds.length > 0), 3000), 'they come back to the tab, and it stays silent');
  await p.locator('dialog [data-do=close]').click();
  assert.ok(await until(async () => !(await p.locator('dialog').count())));
  const n = await p.evaluate(() => __sounds.length);
  await look(p, false);
  await look(p, true);
  await wait(800);
  assert.equal(await p.evaluate(() => __sounds.length), n, 'seen: no more of it');
});

/** What a push service does: hand a message to the service worker, whether the page is open or not. */
async function pushes(p) {
  const cdp = await p.context().newCDPSession(p), ids = [];
  cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => ids.push(...e.registrations.filter((r) => !r.isDeleted).map((r) => r.registrationId)));
  await cdp.send('ServiceWorker.enable');
  assert.ok(await until(() => ids.length), 'the service worker is there');
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => 1));
  return { push: (d) => cdp.send('ServiceWorker.deliverPushMessage', { origin: new URL(p.url()).origin, registrationId: ids[0], data: JSON.stringify(d) }),
    shown: () => p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.tag).sort()),
    titles: () => p.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.title).sort()) };
}

test('33. "I\'m OK" takes the SOS notice away, on an iPhone and on a computer too', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(a), sw: true, permissions: ['geolocation', 'notifications'] }), s = await pushes(p), sos = `sos-${b.id}`, safe = `safe-${b.id}`;
  await s.push({ type: 'sos', tag: sos, title: 'SOS', body: '…', url: '/' });
  assert.ok(await until(async () => (await s.shown()).includes(sos)));
  await s.push({ type: 'safe', tag: safe, title: 'OK', body: '…', url: '/' });
  assert.ok(await until(async () => (await s.titles()).includes('OK')));
  assert.deepEqual(await s.titles(), ['OK'], 'both are there: help is needed, and all is well');
  await b.say('sos', { on: true });
  await s.push({ type: 'sos', tag: sos, title: 'SOS', body: '…', url: '/' });
  assert.ok(await until(async () => (await s.shown()).includes(sos)));
  await b.say('sos', { on: false });                                       // with the page open no alert comes
  assert.ok(await until(async () => !(await s.shown()).includes(sos)), 'the page is open and knows that it is over, but the notice stays');
});

test('an SOS, "I\'m OK" and another SOS come in one after the other, as they do when a phone finds its connection again: the last one stays', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(a), sw: true, permissions: ['geolocation', 'notifications'] }), s = await pushes(p), sos = `sos-${b.id}`, safe = `safe-${b.id}`;
  await b.say('sos', { on: true });
  for (let i = 0, ts = clock(); i < 12; i++, ts += 9000) {
    await Promise.all([s.push({ type: 'sos', tag: sos, title: 'SOS', body: '1', url: '/', ts }), s.push({ type: 'safe', tag: safe, title: 'OK', body: '…', url: '/', ts: ts + 1000 }), s.push({ type: 'sos', tag: sos, title: 'SOS', body: '2', url: '/', ts: ts + 2000 })]);
    await wait(250);
    assert.ok((await s.titles()).includes('SOS'), `time ${i + 1}: the second SOS has been taken away`);
  }
});

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

test('26. only the rough location is allowed: the screen says so, and asks for the exact one', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(b, { bg: true }), native: { exact: false } });
  assert.ok(await has(p, '.self', /μόνο περίπου/), `it says: ${await p.text('.self')}`);
  await p.locator('.card [data-do=nativeAsk][data-v=location]').click();
  assert.ok((await p.evaluate(() => __said)).some((s) => s[0] === 'ask' && s[1] === 'location'));
  await b.say('sos', { on: true });
  assert.ok(await has(p, '#notes', /μόνο περίπου πού είσαι/), 'and an SOS does not pretend either');
  await p.evaluate(() => { __state.exact = true; nativeChanged(); });
  assert.ok(await has(p, '#notes', /Βλέπουν πού είσαι/));
  const i = await open(net, { storage: seatOf(a), agent: IPHONE, acc: 3000 });
  assert.ok(await until(() => a.sees(a).loc));
  await i.clock.fastForward(30e3);
  assert.ok(await has(i, '.self', /μόνο περίπου/, 8000), `on an iPhone it says: ${await i.text('.self')}`);
  assert.ok(await has(i, '.card', /Ακριβή/), await i.text('.card'));
});

test('31. every Android app older than the newest one hears that there is a new one, whatever its version', need, async () => {
  const { cloud, net } = await world(), [, b] = await crew(cloud, 'Άννα', 'Νίκος'), card = /Βγήκε νέα έκδοση/;
  const { LATEST } = await import('../public/version.js').catch(() => ({ LATEST: 3 }));
  const old = await open(net, { storage: seatOf(b, { bg: true }), native: { v: 2, app: undefined } });
  assert.ok(await has(old, '.card', card), `version 2.0 hears nothing: ${await old.text('.card')}`);
  assert.match(await old.locator('.card a.main').getAttribute('href'), /parea\.apk/);
  await old.locator('.card [data-do=later][data-v=app]').click();
  assert.ok(await until(async () => !card.test(await old.text('.card'))), 'it can wait');
  await old.clock.fastForward(25 * HOUR);
  assert.ok(await has(old, '.card', card), 'for a day');
  const p = await open(net, { storage: seatOf(b, { bg: true }), native: { app: LATEST } });
  assert.ok(await has(p, '#panel', /Άννα/));
  assert.doesNotMatch(await p.text('.card'), card);
  // the next version comes out while this page is open
  const g = cloud.group(b.seat.gid), state = g.state.bind(g);
  g.state = (...x) => ({ ...state(...x), apk: LATEST + 1 });
  net.cut();
  await wait(300);
  net.mend();
  assert.ok(await has(p, '.card', card, 15000), 'a page that has been open for days hears it from the server');
});

test('32. whoever can\'t hear an SOS is asked again every few days, also in the Android app and on an iPhone', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος'), days = (n) => clock() - n * 24 * HOUR, card = /SOS/;
  const allowed = (what) => `Object.defineProperty(Notification, 'permission', { get: () => '${what}' })`;
  const asks = async (o, re = card) => { const p = await open(net, { permissions: ['geolocation'], ...o }); await has(p, '#panel', /Νίκος|Άννα/); return { p, shown: !!(await has(p, '.card', re, 2500)) }; };
  // a computer: "Later" was pressed once
  let r = await asks({ storage: seatOf(a, { later: { push: days(1), bg: days(0) } }), script: allowed('default') });
  assert.equal(r.shown, false, 'not every day');
  r = await asks({ storage: seatOf(a, { later: { push: days(4), bg: days(0) } }), script: allowed('default') });
  assert.ok(r.shown, '"Later" meant "never"');
  assert.ok(await r.p.locator('.card [data-do=alertsOn]').count());
  // the Android app, with its notices switched off in Android's settings
  r = await asks({ storage: seatOf(b, { bg: true }), native: { alerts: false } });
  assert.ok(r.shown, 'nothing says that no SOS can ring here');
  await r.p.locator('.card [data-do=nativeAsk][data-v=alerts]').click();
  assert.ok((await r.p.evaluate(() => __said)).some((s) => s[0] === 'ask' && s[1] === 'alerts'));
  await r.p.locator('.card [data-do=later][data-v=push]').click();
  assert.ok(await until(async () => !card.test(await r.p.text('.card'))));
  await r.p.clock.fastForward(4 * 24 * HOUR);
  assert.ok(await has(r.p, '.card', card));
  // an iPhone in Safari: only from the home screen can it ring
  r = await asks({ storage: seatOf(a, { later: { bg: days(0) } }), agent: IPHONE, script: 'delete window.PushManager' });
  assert.ok(r.shown);
  await r.p.locator('.card [data-do=install]').click();
  assert.ok(await has(r.p, 'dialog', /οθόνη Αφετηρίας/));
});

test('reach: the SOS screen says whom it can\'t ring, before anything is sent', need, async () => {
  const { cloud, net } = await world(), [a, b, c] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await b.link();
  await b.listen(3);
  await b.close();
  const p = await open(net, { storage: seatOf(a) });
  assert.ok(await has(p, '#panel', /Μαρία/));
  await p.locator('[data-do=sos]').first().click();
  assert.ok(await has(p, 'dialog', /Φτάνει σε όλους, αλλά όχι παντού σαν ξυπνητήρι/), await p.text('dialog'));   // an old version of the app, and an open page
  for (const x of [b, c]) { if (x === c) await c.link(); await x.listen(7); await x.report({ _type: 'token', token: `address-of-the-phone-of-${x.id}` }); }
  await c.close();
  await p.locator('dialog [data-do=close]').first().click();
  await p.locator('[data-do=sos]').first().click();
  assert.ok(await has(p, 'dialog', /Μπορεί να χτυπήσει σε όλους/), await p.text('dialog'));
  await c.open(); await c.say('ot', { on: false }); await c.close();
  await p.locator('dialog [data-do=close]').first().click();
  await p.locator('[data-do=sos]').first().click();
  assert.ok(await has(p, 'dialog', /Δεν μπορεί να χτυπήσει σε: Μαρία \(χωρίς ειδοποιήσεις\)/), await p.text('dialog'));
  await b.open(); await b.say('ot', { on: false }); await b.close();
  await p.locator('dialog [data-do=close]').first().click();
  await p.locator('[data-do=sos]').first().click();
  assert.ok(await has(p, 'dialog', /δεν μπορεί να χτυπήσει σε κανέναν/i), await p.text('dialog'));
  assert.equal(a.sees(a)?.sos || 0, 0, 'and nothing has been sent');
});

test('drill: pressed in the SOS screen, it shows who it rang for; on an open page it says "test" and sounds once', need, async () => {
  const { cloud, net } = await world(), [a, b, c] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await c.close();
  const p = await open(net, { storage: seatOf(a) }), q = await open(net, { storage: seatOf(b) });
  assert.ok(await has(p, '#panel', /Μαρία/) && await has(q, '#panel', /Μαρία/));
  await p.locator('[data-do=sos]').first().click();
  await p.locator('dialog [data-do=drill]').click();
  assert.ok(await has(p, 'dialog', /ΔΟΚΙΜΗ/), 'it explains what will happen first');
  assert.equal(b.log.filter((m) => m.t === 'event').length, 0 + b.log.filter((m) => m.t === 'event' && m.e.type !== 'drill').length);
  await p.locator('dialog [data-do=drillNow]').click();
  assert.ok(await has(q, 'body', /ΔΟΚΙΜΗ SOS.*Άννα/s), await q.text('body'));
  assert.ok(await until(() => q.evaluate(() => __sounds.length > 0)));
  assert.equal(await q.locator('.sosdlg').count(), 0, 'no alarm');
  assert.ok(await has(p, 'dialog', /Νίκος\s*Χτύπησε/), await p.text('dialog'));
  assert.ok(await has(p, 'dialog', /Μαρία\s*Δεν μπορεί να χτυπήσει/), await p.text('dialog'));
  assert.equal(b.sees(a).sos, 0);
});

// ───────────── the history, and standing still on the map ─────────────

const CAFE = [39.3555, 22.9445];
/** Nikos was at home for three hours, walked to the café, and has been there for an hour. */
async function afternoon(cloud, b) {
  for (let i = 0; i < 18; i++) { await b.say('loc', at(...HOME, { spd: 0 })); await cloud.pass(10 * MIN); }
  await stroll(cloud, b, HOME, CAFE, 5);
  for (let i = 0; i < 6; i++) { await b.say('loc', at(...CAFE, { spd: 0 })); await cloud.pass(10 * MIN); }
  await b.say('loc', at(...CAFE, { spd: 0 }));
}

test('history: a tap on somebody shows no route; its own button does, with a bar of how long they were where', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await a.say('place', { name: 'Σπίτι', icon: 'home', lat: HOME[0], lon: HOME[1], r: 100 });
  await b.say('me', { prefs: { days: 5 } });
  await afternoon(cloud, b);
  const p = await open(net, { storage: seatOf(a), script: () => { window.__test = 1; } });
  assert.ok(await has(p, '#panel', /Νίκος/));
  await p.locator(`.person[data-id="${b.id}"]`).click();
  assert.ok(await has(p, '#panel', /Ιστορικό/));
  await wait(400);
  assert.equal(net.sent.filter((s) => s.body?.t === 'route').length, 0, 'a simple tap asks for the route');
  assert.equal(await p.locator('.line, .daybar').count(), 0, 'and shows it');
  await p.locator('[data-do=history]').click();
  assert.ok(await has(p, '.hist', /Σπίτι[\s\S]*3 ώρ\./), await p.text('#panel'));
  const list = (await p.text('.hist')).replace(/\s+/g, ' ');
  assert.match(list, /Στάση|Εδώ τώρα/, 'a stop at no known place');
  assert.match(list, /1 ώρ\./); assert.match(list, /Με τα πόδια, 640 μ\.|Με τα πόδια, 6[0-9]0 μ\.|Με τα πόδια, 5[0-9]0 μ\./);
  assert.equal(await p.locator('.daybar .stay').count(), 2);
  assert.equal(await p.locator('.daybar .way').count(), 1);
  const [home, cafe] = await p.locator('.daybar .stay rect').evaluateAll((l) => l.map((x) => +x.getAttribute('width')));
  assert.ok(home / cafe > 2.7 && home / cafe < 3.3, `three hours and one hour, but ${home} and ${cafe} wide`);
  assert.equal(await p.locator('[data-do=histDay]').count(), 5, 'five days to choose from');
  await p.locator('[data-do=histDay][data-v="2"]').click();
  assert.ok(await has(p, '#panel', /Δεν υπάρχει κάτι για αυτή τη μέρα/), await p.text('#panel'));
  await p.locator('[data-do=histDay][data-v="0"]').click();
  assert.ok(await has(p, '.hist', /Σπίτι/));
  await p.locator('.daybar .stay').first().click();
  assert.ok(await until(() => p.locator('.hist .stop.on').count()), 'a tap on the bar marks the stop in the list');
  await p.locator('[data-do=back]').click();
  assert.ok(await has(p, '#panel', /Ρώτα πού είναι/), 'back to the person first');
  assert.equal(await p.locator('.line').count(), 0);
  assert.deepEqual(p.errors, []);
});

test('history: whoever joined while it was 24 hours is asked once, and only a yes makes it five days', need, async () => {
  for (const [v, want, chips] of [['5', 5, 5], ['1', 1, 2]]) {
    const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
    const p = await open(net, { storage: seatOf(b, { later: { bg: clock(), push: clock() } }) });
    assert.ok(await has(p, '#panel', /Ιστορικό 5 ημερών;/), await p.text('#panel'));
    assert.equal(a.sees(b).days, 1, 'nothing changes before they answer');
    await p.locator(`[data-do=keep][data-v="${v}"]`).click();
    assert.ok(await until(() => cloud.group(b.seat.gid).members.get(b.id).prefs.days === want));
    assert.ok(await until(async () => !/Ιστορικό 5 ημερών;/.test(await p.text('#panel'))), 'the question goes away');
    await p.locator('.self .hit').click(); await p.locator('[data-do=history]').click();
    assert.ok(await until(async () => await p.locator('[data-do=histDay]').count() === chips), `${await p.locator('[data-do=histDay]').count()} days to choose from`);
    await p.reload();
    assert.ok(await has(p, '#panel', /Νίκος|Άννα/)); await wait(500);
    assert.ok(!/Ιστορικό 5 ημερών;/.test(await p.text('#panel')), 'asked again');
  }
});

test('I stand still too, however much the satellites drift indoors', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.say('loc', at(HOME[0], HOME[1] + 200 / 86091, { spd: 0 }));
  const p = await open(net, { storage: seatOf(a) });
  await p.locator(`.person[data-id="${b.id}"]`).click();
  assert.ok(await has(p, '.facts', /Από σένα\s*200 μ\./), await p.text('.facts'));
  const far = [];
  for (const [dx, dy, acc] of [[18, -9, 30], [-22, 14, 35], [180, 260, 60], [9, 21, 25], [-24, -18, 40], [26, 3, 30]]) {
    p.at = [HOME[0] + dy / 110540, HOME[1] + dx / 86091]; p.acc = acc;
    await wait(1700);
    far.push(+(await p.text('.facts')).match(/Από σένα\s*(\d+)/)[1]);
  }
  assert.ok(Math.max(...far) - Math.min(...far) <= 20, `from the same chair their friend is ${far.join(', ')} m away`);
});

test('13. a window that nobody has touched for a while no longer keeps everybody\'s phone awake', need, async () => {
  const { cloud, net } = await world(), [a] = await crew(cloud, 'Άννα', 'Νίκος'), p = await open(net, { storage: seatOf(a) });
  assert.ok(await has(p, '#panel', /Νίκος/));
  const looks = () => net.sent.filter((s) => s.body?.t === 'look').length, steps = async (m) => { for (let i = 0; i < m; i++) { await p.clock.runFor(MIN); await wait(20); } };
  await steps(5);
  const five = looks();
  assert.ok(five >= 5, `${five} times in five minutes`);
  await steps(15); const n = looks(); await steps(20);
  assert.equal(looks(), n, 'forgotten on a desk, it goes on asking');
  await p.locator('#panel').click({ position: { x: 5, y: 5 } });
  assert.ok(await until(() => looks() > n), 'one touch and it is live again');
});

test('refresh: a phone that answers has answered, also when its answer is "somewhere else, says the wifi"', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  for (let i = 0; i < 4; i++) { await b.say('loc', at(...HOME, { spd: 0 })); await cloud.pass(20e3); }
  const p = await open(net, { storage: seatOf(a) });
  assert.ok(await has(p, '#panel', /Νίκος/));
  await wait(600);
  await p.locator('[data-do=refresh]').first().click();
  assert.ok(await until(() => b.last('fix')), 'his phone is asked');
  await b.say('loc', at(HOME[0] + 0.003, HOME[1], { acc: 60 }));
  assert.ok(await has(p, '.toast', /Ενημερώθηκαν όλοι|Δεν απάντησε/, 12000));
  assert.match(await p.text('.toast'), /Ενημερώθηκαν όλοι/);
  assert.ok(near(a.sees(b).loc), 'and he has not moved');
});
const near = (l) => Math.hypot((l.lat - HOME[0]) * 110540, (l.lon - HOME[1]) * 86091) < 30;

// ───────────── version 2.2 ─────────────

test('16. a stranger hears at once that a new group is not for them; whoever is in one starts another as before', need, async () => {
  const { cloud, net } = await world(), [a] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net);
  await p.locator('[data-do=create]').click();
  assert.ok(await has(p, '#steps', /Ζήτα πρόσκληση/), await p.text('#steps'));
  assert.equal(await p.locator('[data-form=create]').count(), 0, 'and not after filling in a form');
  const q = await open(net, { storage: seatOf(a) });
  await has(q, '#panel', /Νίκος/);
  await q.locator('[data-do=groups]').click();
  await q.locator('dialog [data-do=create]').click();
  await q.fill('#groupName', 'Δεύτερη');
  await q.locator('[data-form=create] .btn.main').click();
  assert.ok(await has(q, '#top', /Δεύτερη/), await q.text('#steps'));
});

test('20. on somebody\'s card the admin finds a switch for a second admin, and nobody else does', need, async () => {
  const { cloud, net } = await world(), [a, b, c] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await cloud.pass(1000); await b.say('loc', at(...HOME));
  const p = await open(net, { storage: seatOf(a) }), q = await open(net, { storage: seatOf(c) });
  for (const x of [p, q]) { await has(x, '#panel', /Νίκος/); await x.locator(`.person[data-id="${b.id}"]`).click(); await has(x, '#panel', /Ιστορικό/); }
  assert.equal(await q.locator('[data-do=boss]').count(), 0);
  await p.locator('[data-do=boss]').click();
  assert.ok(await until(() => b.me.admin));
  assert.ok(await until(async () => (await p.locator('[data-do=boss]').getAttribute('aria-checked')) === 'true'));
  await p.locator('[data-do=boss]').click();
  assert.ok(await until(() => !b.me.admin));
});

test('28. somebody else\'s place is there to look at, and one\'s own can be changed', need, async () => {
  const { cloud, net } = await world(), [a, b, c] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await b.say('place', { name: 'Σχολή', icon: 'school', lat: HOME[0], lon: HOME[1], r: 150 });
  const p = await open(net, { storage: seatOf(c) }), q = await open(net, { storage: seatOf(b) }), boss = await open(net, { storage: seatOf(a) });
  for (const x of [p, q, boss]) { await has(x, '#panel', /Μαρία|Νίκος/); await x.locator('[data-do=tab][data-v=places]').click(); await has(x, '#panel', /Σχολή/); await x.locator('[data-do=placeOpen]').click(); }
  assert.ok(await until(async () => /το αλλάζει μόνο όποιος το έβαλε \(Νίκος\)/.test(await p.text('body'))), 'it says whose it is');
  for (const x of [q, boss]) assert.ok(await until(() => x.locator('#placeName').count()));
  assert.equal(await p.locator('#placeName').count(), 0);
});

test('the circle of a place: down to twenty metres, the number is the real one, and nothing changes by itself', need, async () => {
  const { cloud, net } = await world(), [a] = await crew(cloud, 'Άννα'), r = (n) => a.last('places').list.find((p) => p.name === n)?.r;
  for (const [name, size] of [['Σπίτι', 75], ['Σχολή', 225]]) await a.say('place', { name, icon: 'home', lat: HOME[0], lon: HOME[1], r: size });
  const p = await open(net, { storage: seatOf(a) }), set = (v) => p.locator('#placeSize').evaluate((el, x) => { el.value = x === 'least' ? el.min : x; el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  await has(p, '#panel', /Άννα|Εσύ/); await p.locator('[data-do=tab][data-v=places]').click(); await has(p, '#panel', /Σχολή/);
  for (const [name, size] of [['Σπίτι', 75], ['Σχολή', 225]]) {           // sizes from before, that the slider itself doesn't have
    await p.locator('[data-do=placeOpen]', { hasText: name }).click();
    assert.ok(await has(p, '.form output', new RegExp(`^${size} μ\\.$`)), await p.text('.form'));
    await p.locator('[data-do=savePlace]').click();
    assert.ok(await until(async () => !(await p.locator('#placeSize').count())));
    await wait(200);
    assert.equal(r(name), size, 'opened and saved: still as big as it was');
  }
  await p.locator('[data-do=placeOpen]', { hasText: 'Σπίτι' }).click();
  await set('least');
  assert.ok(await has(p, '.form output', /^20 μ\.$/), await p.text('.form'));
  assert.equal(await p.locator('#placeSize').getAttribute('aria-valuetext'), '20 μ.');
  const sizes = [], n = +(await p.locator('#placeSize').getAttribute('max'));
  for (let i = 0; i <= n; i++) { await set(i); await wait(20); sizes.push(await p.text('.form output')); }
  assert.equal(new Set(sizes).size, n + 1, `every step says something else: ${sizes}`);
  assert.ok(sizes.filter((x) => parseInt(x, 10) < 80 && /μ/.test(x)).length >= 8, `and there is a choice below 80 metres: ${sizes}`);
  await set('least'); await p.locator('[data-do=savePlace]').click();
  assert.ok(await until(() => r('Σπίτι') === 20), `${r('Σπίτι')}`);
  assert.deepEqual(p.errors, []);
});

test('30. a lost phone is signed out from the settings of another one', need, async () => {
  const { cloud, net } = await world(), [, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.say('ticket');
  const p = await open(net, { path: `/#t=${b.last('ticket').ticket}` });
  await p.locator('[data-form=claim] .btn.main').click();
  assert.ok(await has(p, '#panel', /Άννα/));
  await p.locator('[data-do=settings]').click();
  await p.locator('dialog [data-do=alone]').click();
  assert.ok(await until(async () => /σε όλες τις άλλες συσκευές/.test(await p.text('dialog'))));
  await p.locator('dialog .btn.bad').click();
  assert.ok(await until(() => b.ws.closed === 4001));
  assert.ok(await has(p, '#panel', /Άννα/), 'this one stays');
  assert.ok(await until(async () => !(await p.locator('dialog [data-do=alone]').count())), 'nothing left to sign out');
});

test('24. a pause chosen without a signal is handed to the app at once, with the time it was chosen, until the server has it', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(b, { bg: true }), native: true });
  const last = async () => ((await p.evaluate(() => __said.filter((s) => s[0] === 'begin' || s[0] === 'modes').at(-1)?.[1])) || '').split('\t').slice(1);
  assert.ok(await until(async () => (await last())[0] === 'precise'));
  assert.equal((await last()).length, 3, 'nothing is waiting');
  net.cut();
  await wait(200);
  await p.locator('[data-do=mode]').first().click();
  await p.locator('dialog [data-do=pause][data-v="1"]').click();
  assert.ok(await until(async () => (await last())[4] === 'paused'), JSON.stringify(await last()));
  const [how, until_, back, chosen, , till] = await last(), now = await p.evaluate(() => Date.now());
  assert.deepEqual([how, back], ['paused', 'precise']);
  assert.ok(now - chosen < 10e3 && Math.abs(till - now - HOUR) < 60e3 && till === until_);
  net.mend();
  assert.ok(await until(() => a.sees(b).mode === 'paused', 15000));
  assert.ok(await until(async () => (await last()).length === 3), 'and once the server has it, nothing is waiting any more');
});

test('24. chosen here without a signal, and later elsewhere: the later one counts, and this page gives up its own', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(b) });
  assert.ok(await until(() => a.sees(b).loc));
  net.cut();
  await wait(200);
  await p.locator('[data-do=mode]').first().click();
  await p.locator('dialog [data-do=pause][data-v="0"]').click();
  await p.clock.fastForward(20e3); await cloud.pass(20e3);
  await b.say('mode', { mode: 'approx' });                                  // from the computer, which has a connection
  await cloud.pass(5e3);
  net.mend();
  assert.ok(await until(async () => !(await p.saved()).todo[b.seat.gid], 15000), JSON.stringify((await p.saved()).todo));
  assert.equal(a.sees(b).mode, 'approx');
});

test('27. another app makes this phone\'s position up: the page doesn\'t pass it on', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(b, { bg: true }), native: { mock: true } });
  await has(p, '#panel', /Άννα/);
  await wait(2500);
  assert.equal(a.sees(b).loc, null);
  await p.evaluate(() => { __state.mock = false; });
  assert.ok(await until(() => a.sees(b).loc, 8000));
});

test('an iPhone whose OwnTracks says nothing for hours: friends read why, and its owner reads what to tap', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος'), fix = (m) => ({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 10, tst: clock() / 1000, m });
  await b.link(false); await b.report(fix(1));
  await cloud.pass(3 * HOUR);
  const p = await open(net, { storage: seatOf(a) });
  await has(p, '#panel', /Νίκος/);
  await p.locator(`.person[data-id="${b.id}"]`).click();
  assert.ok(await has(p, '#panel', /Αυτό το iPhone στέλνει μόνο όταν μετακινηθεί πάνω από 500 μέτρα.*Move/s), await p.text('#panel'));
  const i = await open(net, { storage: seatOf(b, { geo: false }), agent: IPHONE, at: null });
  await i.evaluate(() => { window.__none = 1; });
  assert.ok(await has(i, '#panel', /Άννα/));
  await i.locator('[data-do=settings]').click();
  await i.locator('dialog [data-do=background]').click();
  const move = i.locator('dialog .item', { hasText: 'στο «Move»' });
  assert.ok(await until(async () => /Δεν είναι στο «Move»\s*Πάτα «Move» πάνω στον χάρτη του/.test(await move.innerText().catch(() => ''))), `one report is not enough to say that it works: ${await i.text('dialog')}`);
  assert.equal(await move.locator('.ok').count(), 0);
  await b.report(fix(2));                                                  // tapped
  assert.ok(await until(async () => (await move.locator('.ok').count()) === 1), await i.text('dialog'));
  assert.doesNotMatch(await move.innerText(), /Πάτα/);
  assert.equal(a.sees(b).slow, undefined);
  await cloud.pass(HOUR); await p.clock.fastForward(HOUR);
  assert.ok(await has(p, '#panel', /έκλεισε το OwnTracks/), `in that mode an hour of silence means something else: ${await p.text('#panel')}`);
});

test('a new private link silences the OwnTracks that has the old one, so it is asked about first', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος'), fix = () => ({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 10, tst: clock() / 1000, m: 2 });
  await b.link(false); await b.report(fix());
  const i = await open(net, { storage: seatOf(b), agent: IPHONE }), setup = async () => { await i.locator('[data-do=settings]').click(); await i.locator('dialog [data-do=background]').click(); };
  await cloud.pass(3 * MIN);
  assert.ok(await has(i, '#panel', /Άννα/)); await i.locator('[data-do=settings]').click();
  assert.ok(await has(i, 'dialog', /τελευταίο σήμα (πριν|τώρα)/), await i.text('dialog'));
  await i.locator('dialog [data-do=background]').click();
  await i.locator('dialog summary', { hasText: 'Με το χέρι' }).click();
  await i.locator('[data-do=copyOt]').click();
  assert.ok(await has(i, 'dialog[open]:last-of-type, dialog', /σταματάει να στέλνει/), 'it says what will happen');
  await i.locator('dialog button', { hasText: 'Άκυρο' }).click(); await wait(300);
  assert.equal((await b.report(fix())).status, 200, 'nothing has changed');
  await i.locator('[data-do=copyOt]').click(); await i.locator('dialog button', { hasText: 'Φτιάξε νέο link' }).last().click();
  assert.ok(await until(async () => (await b.report(fix())).status === 404), 'now the old one is worth nothing');
  assert.ok(a.sees(b).loc);
  assert.deepEqual(i.errors, []);
});

test('OwnTracks was swiped away: whoever opens Parea on that iPhone reads it, until it reports again', need, async () => {
  const { cloud, net } = await world(), [, b] = await crew(cloud, 'Άννα', 'Νίκος'), fix = () => ({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 10, tst: clock() / 1000, m: 2 });
  await b.link(false); await b.report(fix());
  const p = await open(net, { storage: seatOf(b), agent: IPHONE });
  assert.ok(await has(p, '#panel', /Άννα/));
  await wait(300); assert.doesNotMatch(await p.text('#panel'), /σταμάτησε/);
  await cloud.pass(50 * MIN); await p.clock.fastForward(50 * MIN);
  assert.ok(await has(p, '.card', /Το OwnTracks σταμάτησε[\s\S]*χωρίς να το κλείσεις[\s\S]*πριν 50 λεπ\.(?!\.)/, 8000), await p.text('#panel'));
  await b.report(fix());
  assert.ok(await until(async () => !/σταμάτησε/.test(await p.text('#panel')), 8000), await p.text('#panel'));
  assert.deepEqual(p.errors, []);
});

test('the owner of such an iPhone gets a card about it, and can put it off for a week', need, async () => {
  const { cloud, net } = await world(), [, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.link(false); await b.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 10, tst: clock() / 1000, m: 1 });
  const p = await open(net, { storage: seatOf(b), agent: IPHONE });
  assert.ok(await has(p, '.card', /ώρες πίσω[\s\S]*Move/), await p.text('.card'));
  await p.locator('.card [data-do=later][data-v=slow]').click();
  assert.ok(await until(async () => !/ώρες πίσω/.test(await p.text('.card'))));
});

test('an iPhone is set up with one link: where to report, "Move", a minute or 40 metres; and it says what is still missing', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const i = await open(net, { storage: seatOf(b), agent: IPHONE }), dialog = () => i.text('dialog'), row = (name) => i.locator('dialog .item', { hasText: name }), ok = async (name) => (await row(name).locator('.ok').count()) === 1;
  assert.ok(await has(i, '.away', /Σε βλέπουν μόνο όσο είναι ανοιχτό/), await i.text('#panel'));
  await i.locator('.away button').click();
  assert.ok(await has(i, 'dialog', /Allow external configuration/), await dialog());
  assert.equal(await i.locator('dialog .item').count(), 0, 'nothing is known about it yet');
  await i.locator('dialog [data-do=tune]').click();
  const link = i.locator('dialog a#tune');
  assert.ok(await until(async () => (await link.count()) === 1), 'the link is there, for whoever has to tap again');
  const { url, ...cfg } = JSON.parse(Buffer.from(new URL(await link.getAttribute('href')).searchParams.get('inline'), 'base64').toString());
  assert.deepEqual(cfg, { _type: 'configuration', mode: 3, auth: false, monitoring: 2, locatorInterval: 60, locatorDisplacement: 40, downgrade: 0, adapt: 0, cmd: true, tid: 'p1' });
  // OwnTracks reports there, and tells what it may do because it has been asked.
  b.url = new URL(url).pathname;
  const fix = (more) => b.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 10, tst: clock() / 1000, m: 2, tid: cfg.tid, ...more }), may = (x) => b.report({ _type: 'status', iOS: { locationManagerAuthorizationStatus: `kCLAuthorizationStatusAuthorized${x}` } });
  assert.deepEqual((await fix()).body, [{ _type: 'cmd', action: 'status' }]);
  assert.ok(await until(() => ok('Στέλνει')), await dialog());
  assert.ok(await ok('Είναι στο «Move»') && await ok('Ακριβής τοποθεσία') && !(await ok('Τοποθεσία πάντα')), `not known yet: ${await dialog()}`);
  await may('WhenInUse');
  assert.ok(await until(async () => /Ρυθμίσεις iPhone.*Πάντα/.test(await row('Τοποθεσία πάντα').innerText())), await dialog());
  assert.ok(await has(i, '.away', /μόνο όσο είναι ανοιχτό: λείπει το «Πάντα»/), await i.text('#panel'));
  await may('Always');
  assert.ok(await until(() => ok('Τοποθεσία πάντα')), await dialog());
  assert.ok(await has(i, '.away', /Σε βλέπουν και με κλειστή εφαρμογή/), await i.text('#panel'));
  await fix({ acc: 4000 });
  assert.ok(await has(i, '.away', /Λείπει η «Ακριβής τοποθεσία»/), await i.text('#panel'));
  assert.doesNotMatch(await i.text('#panel'), /πιο συχνά/, 'and nobody asks for the same again');
  assert.ok(a.sees(b).loc);
  assert.deepEqual(i.errors, []);
});

test('an iPhone that was set up before reports every three minutes: its owner is told once that it can do better', need, async () => {
  const { cloud, net } = await world(), [, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.link(false); await b.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 10, tst: clock() / 1000, m: 2 });
  const url = `https://parea.test${b.url}`, seat = { gid: b.seat.gid, mid: b.seat.mid, token: b.seat.token, name: 'Παρέα', share: true, own: url };
  const i = await open(net, { storage: seatOf(b, { seats: [seat] }), agent: IPHONE });
  assert.ok(await has(i, '.card', /πιο συχνά[\s\S]*ένα λεπτό/), await i.text('#panel'));
  await i.locator('.card [data-do=background]').click();
  const link = i.locator('dialog a#tune');
  assert.ok(await until(async () => (await link.count()) === 1), 'with the link it already has');
  assert.equal(JSON.parse(Buffer.from(new URL(await link.getAttribute('href')).searchParams.get('inline'), 'base64').toString()).url, url);
  await link.click(); await i.locator('dialog [data-do=close]').first().click();
  assert.match(await i.text('.card'), /πιο συχνά/, 'a tap alone has not set anything up');
  assert.equal((await b.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 10, tst: clock() / 1000, m: 2, tid: 'p1' })).status, 200, 'nothing was cut off');
  assert.ok(await until(async () => !/πιο συχνά/.test(await i.text('.card'))), 'OwnTracks reports with the new settings');
});

test('a page that has been open for days, as on a home screen: it takes the new version by itself, once, and never in the middle of something', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  // Last version: another number, and another word on the first tab. The server is of the same version.
  const Group = Object.getPrototypeOf(cloud.group(a.seat.gid)), real = Group.state;
  Group.state = function older(...x) { return { ...real.apply(this, x), web: 1 }; };
  net.other = { '/web.js': (s) => s.replace(/WEB = \d+/, 'WEB = 1'), '/sw.js': (s) => s.replace(/parea-\d+/, 'parea-1'), '/i18n.js': (s) => s.replace("people: 'Άτομα'", "people: 'Παλιά'") };
  try {
    const p = await open(net, { storage: seatOf(a), sw: true }), tab = () => p.text('#tabs'), loads = () => p.evaluate(() => performance.timeOrigin), caches = () => p.evaluate(() => window.caches.keys());
    assert.ok(await has(p, '#tabs', /Παλιά/), await tab());
    assert.ok(await until(async () => (await caches()).join() === 'parea-1'), `${await caches()}`);
    await p.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await p.reload();   // from here on the service worker answers
    assert.ok(await has(p, '#tabs', /Παλιά/), await tab());
    const first = await loads();
    await p.locator('[data-do=settings]').click();
    // Now the new version is out: the line breaks, as it does with every deployment, and comes back.
    net.other = null; Group.state = real;
    net.cut(); await wait(300); net.mend();
    await wait(4000);
    assert.equal(await loads(), first, 'not while they are in the settings');
    await b.say('sos', { on: true });
    await p.evaluate(() => document.querySelectorAll('dialog').forEach((d) => d.close()));
    await wait(2500);
    assert.equal(await loads(), first, 'nor while somebody needs help');
    await b.say('sos', { on: false });
    await p.evaluate(() => document.querySelectorAll('dialog').forEach((d) => d.close()));
    assert.ok(await until(async () => /Άτομα/.test(await tab()), 30e3), `${await tab()}`);
    assert.ok(await until(async () => /^parea-(?!1$)\d+$/.test((await caches()).join())), `the old files are gone: ${await caches()}`);
    const second = await loads();
    await wait(2500); assert.equal(await loads(), second, 'once');
    // And without a connection it opens with the new files.
    net.cut(); await p.reload().catch(() => {});
    assert.ok(await has(p, '#tabs', /Άτομα/), await tab());
    assert.deepEqual(p.errors, []);
  } finally { Group.state = real; }
});

test('the forty-first place, and a link for OwnTracks without a connection: they are told why nothing happens', need, async () => {
  const { net, cloud } = await world(), [a] = await crew(cloud, 'Άννα');
  for (let i = 0; i < 40; i++) { await a.say('place', { name: `Μέρος ${i}`, icon: 'home', lat: 39.3 + i / 100, lon: 22.9, r: 100 }); await cloud.pass(300); }
  assert.equal(a.last('places').list.length, 40);
  const p = await open(net, { storage: seatOf(a), agent: IPHONE });
  assert.ok(await has(p, '#panel', /Εσύ/));
  await p.locator('[data-do=tab][data-v=places]').click();
  await p.locator('[data-do=addPlace]').click();
  await p.locator('#placeName').fill('Ένα ακόμα'); await p.locator('[data-do=savePlace]').click();
  assert.ok(await has(p, '.toast', /ήδη 40 μέρη/), await p.text('.toast'));
  await p.locator('[data-do=tab][data-v=people]').click();
  await p.locator('.away button').click();
  net.cut();
  await p.locator('dialog [data-do=tune]').click();
  assert.ok(await has(p, '.toast', /Δεν υπάρχει σύνδεση/, 9000), await p.text('.toast'));
  assert.deepEqual(p.errors, []);
});
