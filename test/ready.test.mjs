// An SOS on the page: how it comes in, who can hear one, and what the sender sees of each friend. In a real Chrome.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { crew, at, MIN } from './cloud.mjs';
import { start, stop, world, open, wait, until, seatOf } from './browser.mjs';

const HOME = [39.36, 22.94], TOKEN = 'dXyz_123-abc:APA91bExample-Token_of_a_phone';
const chrome = await start();
const need = { skip: chrome ? false : 'needs Chrome, see CHROME in test/browser.mjs', timeout: 90000 };
after(async () => { await stop(); setTimeout(() => process.exit(), 50).unref(); });

const said = (p, what) => p.evaluate((w) => __said.filter((x) => x[0] === w).map((x) => x.slice(1)), what);
/** Inside the Android app, version 7. */
async function app(cloud, net, who, state = {}, more = {}) {
  const seat = seatOf(who);
  Object.assign(seat.seats[0], { asked: 1, ...more });
  const p = await open(net, { storage: seat, native: { v: 7, app: 7, full: true, dnd: false, limited: false, crash: false, ...state }, at: null });
  assert.ok(await until(() => p.locator('.self').count()), 'the group is on the screen');
  return p;
}

test('a friend\'s SOS in the Android app: the phone makes the sound, the page says that it shows it, and closing it means that this one has been seen', need, async () => {
  const { cloud, net } = await world(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία'), p = await app(cloud, net, nikos, {}, { bg: true, link: 'x' });
  await anna.say('sos', { on: true, loc: at(...HOME) });
  assert.ok(await until(() => p.locator('.sosdlg').count()));
  assert.deepEqual([await said(p, 'shows'), await said(p, 'sound'), await said(p, 'ring')], [[[`sos-${anna.id}`]], [[5 * MIN]], []]);
  assert.deepEqual(anna.me.rang, [nikos.id]);
  // Another friend, while the first one hasn't been looked at.
  await maria.say('sos', { on: true, loc: at(...HOME) });
  assert.ok(await until(async () => (await p.locator('.sosdlg').count()) === 2), 'both are on the screen');
  await p.locator('.sosdlg').last().locator('[data-do=close]').click();
  await until(() => maria.me.saw.length);
  assert.deepEqual([maria.me.saw, anna.me.saw, await said(p, 'saw')], [[nikos.id], [], [[`sos-${maria.id}`]]]);
  assert.deepEqual(await said(p, 'hush'), [], 'that would stop the other one as well');
  await p.locator('.sosdlg [data-do=close]').click();
  await until(() => anna.me.saw.length);
  assert.deepEqual([anna.me.saw, (await said(p, 'saw')).length], [[nikos.id], 2]);
  assert.deepEqual(p.errors, []);
});

test('"Do not disturb" is on: the page shows it, but doesn\'t tell anybody that it rang', need, async () => {
  const { cloud, net } = await world(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), p = await app(cloud, net, nikos, { dnd: true }, { bg: true, link: 'x' });
  await anna.say('sos', { on: true, loc: at(...HOME) });
  assert.ok(await until(() => p.locator('.sosdlg').count()));
  await wait(400);
  assert.deepEqual(anna.me.rang, []);
  await p.locator('.sosdlg [data-do=close]').click();
  await until(() => anna.me.saw.length);
  assert.deepEqual(anna.me.saw, [nikos.id], 'but whoever has closed it has seen it');
});

test('"I\'m OK" ends my own SOS and leaves a friend\'s alone', need, async () => {
  const { cloud, net } = await world(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), p = await app(cloud, net, nikos, {}, { bg: true, link: 'x' });
  await nikos.say('sos', { on: true });
  assert.ok(await until(() => p.locator('.note.sos').count()));
  await anna.say('sos', { on: true, loc: at(...HOME) });
  assert.ok(await until(() => p.locator('.sosdlg').count()));
  await p.evaluate(() => document.querySelector('.note.sos [data-do=sosEnd]').click());
  assert.ok(await until(() => !nikos.me.sos));
  assert.deepEqual([await said(p, 'hush'), await said(p, 'saw'), anna.me.saw], [[], [], []]);
});

test('in a browser: five minutes without a gap, then again and again until it is closed', need, async () => {
  const { cloud, net } = await world(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), p = await open(net, { storage: seatOf(nikos), at: null });
  await until(() => p.locator('.self').count());
  await anna.say('sos', { on: true, loc: at(...HOME) });
  assert.ok(await until(() => p.locator('.sosdlg').count()));
  const n = () => p.evaluate(() => __sounds.length);
  const first = await n();
  assert.ok(first >= 1);
  await p.clock.fastForward(4 * MIN);
  assert.equal(await n(), first, 'the first one is still sounding');
  await p.clock.fastForward(3.6 * MIN);
  assert.equal(await n(), first + 1, 'after a pause it sounds again');
  await p.locator('.sosdlg [data-do=close]').click();
  await p.clock.fastForward(20 * MIN);
  assert.equal(await n(), first + 1);
});

test('who can hear an SOS: each of them, and exactly what is missing. This phone too, with the button that puts it right', need, async () => {
  const { cloud, net } = await world(), [anna, nikos, maria, kostas, eleni] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία', 'Κώστας', 'Ελένη');
  for (const [x, lack] of [[nikos, 'full'], [kostas, '']]) { await x.link(); await x.listen(7); await x.report({ _type: 'token', token: TOKEN + x.id }); await x.line.send(JSON.stringify({ _type: 'alive', lack })); await x.close(); }
  await maria.subscribe();
  for (const s of cloud.group(anna.seat.gid).sessions.values()) if (s.mid === maria.id) s.push.endpoint = 'https://web.push.apple.com/abc';
  await maria.close();
  await eleni.close();
  const p = await app(cloud, net, anna, { full: false, dnd: true }, { bg: true, link: 'x' });
  await p.evaluate(() => { location.hash = '#ready'; });
  assert.ok(await until(async () => /Κώστας/.test(await p.text('dialog'))));
  await until(async () => /iPhone/.test(await p.text('dialog')));
  const text = await p.text('dialog');
  assert.match(text, /Κώστας\s+Χτυπάει δυνατά, και στο αθόρυβο/);
  assert.match(text, /Νίκος\s+Χτυπάει, αλλά δεν ανάβει η κόκκινη οθόνη/);
  assert.match(text, /Μαρία\s+iPhone: μπορεί να μην ακουστεί σε σίγαση/);
  assert.match(text, /Ελένη\s+χωρίς ειδοποιήσεις/);
  assert.match(text, /Είναι ανοιχτό το «Μην ενοχλείτε»/);
  assert.doesNotMatch(text, /Ένα SOS χτυπάει δυνατά εδώ/);
  await p.click('dialog [data-do=nativeAsk][data-v=full]');
  assert.deepEqual(await said(p, 'ask'), [['full']]);
  await p.evaluate(() => { __state.full = true; __state.dnd = false; nativeChanged(); });
  assert.ok(await until(async () => /Ένα SOS χτυπάει δυνατά εδώ, και στο αθόρυβο/.test(await p.text('dialog'))));
  assert.match(await p.text('dialog'), /Όχι με «Μην ενοχλείτε», χωρίς ίντερνετ/, 'and when not');
  assert.deepEqual(p.errors, []);
});

test('while my SOS is on: for each friend whether it has gone out, rings, has been seen, or can\'t ring and why', need, async () => {
  const { cloud, net } = await world(), [anna, nikos, maria, kostas, eleni] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία', 'Κώστας', 'Ελένη');
  for (const x of [nikos, kostas, eleni]) { await x.link(); await x.listen(7); await x.report({ _type: 'token', token: TOKEN + x.id }); cloud.google.set(TOKEN + x.id, () => {}); await x.line.send(JSON.stringify({ _type: 'alive', ...(x === eleni ? { deaf: true, lack: 'dnd' } : { lack: '' }) })); await x.close(); }
  await maria.subscribe();
  for (const s of cloud.group(anna.seat.gid).sessions.values()) if (s.mid === maria.id) s.push.endpoint = 'https://web.push.apple.com/abc';
  await maria.close();
  const p = await app(cloud, net, anna, {}, { bg: true, link: 'x' });
  await anna.say('sos', { on: true, loc: at(...HOME) });
  assert.ok(await until(async () => /Δεν έφτασε ακόμα/.test(await p.text('.note.sos'))));
  assert.match(await p.text('.note.sos'), /Δεν μπορεί να χτυπήσει σε: Ελένη \(«Μην ενοχλείτε»\)/);
  await nikos.report({ _type: 'got', of: anna.id });
  await kostas.report({ _type: 'saw', of: anna.id });
  await cloud.fetch('/api/live?g=x');
  cloud.group(anna.seat.gid).got(maria.id, cloud.group(anna.seat.gid).members.get(anna.id), false);
  await until(async () => /ίσως χωρίς ήχο, σε: Μαρία/.test(await p.text('.note.sos')));
  const note = await p.text('.note.sos');
  assert.match(note, /Το είδε: Κώστας/);
  assert.match(note, /Χτυπάει σε: Νίκος\./);
  await p.click('.note.sos [data-do=ready]');
  assert.ok(await until(async () => /Πού έφτασε το SOS σου/.test(await p.text('dialog'))));
  const text = await p.text('dialog');
  assert.match(text, /Κώστας\s+Το είδε/);
  assert.match(text, /Νίκος\s+Χτυπάει\. Δεν το είδε ακόμα/);
  assert.match(text, /Μαρία\s+Βγήκε η ειδοποίηση\. iPhone: μπορεί να μην ακουστεί σε σίγαση/);
  assert.match(text, /Ελένη\s+Έχει ανοιχτό το «Μην ενοχλείτε»/);
  await eleni.line.send(JSON.stringify({ _type: 'alive', lack: '' }));     // she has switched it off
  await cloud.settle();
  assert.ok(await until(async () => /Ελένη\s+Στάλθηκε/.test(await p.text('dialog'))), 'it changes as things change');
  assert.deepEqual(p.errors, []);
});

test('trying it out here: ten seconds, then what a friend would see, and after how long it rang', need, async () => {
  const { cloud, net } = await world(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), p = await app(cloud, net, nikos, {}, { bg: true, link: 'x' });
  await p.evaluate(() => { location.hash = '#ready'; });
  await p.click('dialog [data-do=trial]');
  assert.ok(await until(async () => /Σε \d+… Κλείδωσε το κινητό/.test(await p.text('dialog'))));
  assert.ok(await until(async () => /Έφυγε, περιμένω/.test(await p.text('dialog')), 15000));
  assert.equal(await p.locator('.sosdlg').count(), 0, 'the Android app shows it by itself');
  const ts = nikos.last('trial').ts;
  await nikos.link();
  await nikos.report({ _type: 'rang', of: nikos.id, ts });
  await nikos.report({ _type: 'news' });
  assert.ok(await until(async () => /Χτύπησε εδώ, σε \d.*Το ξύπνημα από την Google ήρθε σε \d/s.test(await p.text('dialog'))));
  // The same in a browser: there the page is all there is.
  const b = await open(net, { storage: seatOf(anna), at: null });
  await until(() => b.locator('.self').count());
  await anna.say('trial');
  assert.ok(await until(async () => /Έτσι έρχεται ένα SOS/.test(await b.text('.sosdlg')), 15000));
  assert.ok((await b.evaluate(() => __sounds.length)) >= 1);
  await b.click('.sosdlg [data-do=close]');
  assert.equal(anna.me?.sos || 0, 0);
  assert.deepEqual([p.errors, b.errors], [[], []]);
});

test('nothing is shared in the background: the app gets a link all the same, only for an SOS, unless its owner says no', need, async () => {
  const { cloud, net } = await world(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), p = await app(cloud, net, nikos, { on: false, line: false });
  const alarms = () => said(p, 'alarms').then((l) => l.map((x) => x[0]));
  assert.ok(await until(async () => (await alarms()).at(-1)?.includes('/ot/')), JSON.stringify(await alarms()));
  const [link, key] = (await alarms()).at(-1).split('\t');
  assert.match(link, /\/ot\/\w+\/[\w-]+$/);
  assert.equal(Buffer.from(key, 'base64url').length, 65);
  assert.deepEqual(await said(p, 'begin'), [], 'no position goes out');
  assert.equal(anna.sees(nikos).bg, false);
  await cloud.fetch(link.replace(/^https?:\/\/[^/]+/, ''), { body: { _type: 'token', token: TOKEN } });
  const m = () => cloud.group(anna.seat.gid).members.get(nikos.id);
  assert.equal(m().prefs.fcm, TOKEN);
  await p.evaluate(() => { location.hash = '#ready'; });
  await p.click('dialog [data-do=sosShut]');
  assert.ok(await until(() => !m().ot));
  assert.deepEqual([(await alarms()).at(-1), m().prefs.fcm], ['', undefined]);
  await p.click('dialog [data-do=sosShut]');
  assert.ok(await until(async () => (await alarms()).at(-1) !== ''));
  await p.click('dialog [data-do=close]');
  // Sharing in the background is switched on: from then on it has a line of its own.
  await p.evaluate(() => { __state.on = true; });
  await p.click('[data-do=settings]');
  await p.click('dialog [data-do=background]');
  await p.click('dialog [data-do=bgSwitch]');
  assert.ok(await until(async () => (await said(p, 'begin')).length));
  assert.equal((await alarms()).at(-1), '');
  await p.click('dialog [data-do=bgSwitch]');                                // and off again: only for an SOS, with another link
  assert.ok(await until(async () => (await alarms()).at(-1).includes('/ot/')));
  assert.equal(m().pinged, 0);
  assert.deepEqual(p.errors, []);
});

test('what my own phone sounds when my SOS has gone out doesn\'t depend on how loud music is: in the Android app it is an alarm too', need, async () => {
  const { cloud, net } = await world(), [nikos] = await crew(cloud, 'Νίκος', 'Άννα');
  for (const v of [7, 6]) {
    const p = await app(cloud, net, nikos, { v, app: v }, { bg: true, link: 'x' });
    await p.evaluate(() => { window.__gain = 0; const real = AudioParam.prototype.linearRampToValueAtTime; AudioParam.prototype.linearRampToValueAtTime = function f(x, t) { __gain = Math.max(__gain, x); return real.call(this, x, t); }; });
    await p.click('[data-do=sos]');
    const box = await p.locator('#hold').boundingBox();
    await p.mouse.move(box.x + 50, box.y + 30); await p.mouse.down();
    assert.ok(await until(async () => { await p.clock.runFor(200); return nikos.me?.sos || cloud.group(nikos.seat.gid).members.get(nikos.id).sos; }));
    await p.mouse.up();
    assert.ok(await until(async () => (await said(p, 'ring')).length), `version ${v}`);
    assert.deepEqual([await said(p, 'ring'), await p.evaluate(() => __gain)], [[[true]], 0], 'the page itself stays silent, because that would be as loud as music is');
    await p.context().close();
    await nikos.open(); await nikos.say('sos', { on: false }); await nikos.close();
  }
});
