// When a friend's SOS sounds on an Android phone, and when it doesn't: one test for
// every situation. The app's own code on a pretend phone, against the real server code.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, clock, MIN } from './cloud.mjs';
import { build, network, Phone } from './android/phone.mjs';

const HOME = [39.36, 22.94], SEC = 1000;
const classes = build('alarm');
const need = { skip: classes ? false : 'needs Java and the Android library, see test/android/build.sh', timeout: 180000 };
const open = [];
after(async () => { for (const x of open) { await x.p.bin(); x.net.close(); } });

/** Anna is about to press SOS; Nikos has the Android app. Nothing about his phone is special. */
async function pocket(options = {}) {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία'), net = await network(cloud), p = new Phone(classes, cloud, net, options);
  await nikos.link();
  await nikos.close();
  await maria.close();
  open.push({ p, net });
  await p.on();
  if (options.first) await p.do(options.first);
  await p.share({ url: nikos.url, ...options.share });
  await p.hears();
  await p.pass(2 * SEC, SEC);
  return { cloud, anna, nikos, maria, net, p, tag: `sos-${anna.id}`, sos: (on = true) => anna.say('sos', { on, ...(on && { loc: at(...HOME) }) }) };
}
const volume = async (p) => +(await p.ask('volume', /^VOLUME/)).split(' ')[1];
/** The times between which it could be heard: [[from, to], …], the last one open if it still sounds. */
function sounded(p, from = 0) {
  const all = [];
  for (const l of p.log.slice(from)) {
    const on = l.match(/^HEARD loop from=(\d+)/), off = l.match(/^HEARD to=(\d+)/);
    if (on) all.push([+on[1]]); else if (off && all.length && all.at(-1).length === 1) all.at(-1).push(+off[1]);
  }
  return all;
}
const sounds = (p, from) => sounded(p, from).at(-1)?.length === 1;

// ───────────── silent, vibrating, volumes at zero ─────────────

test('a phone in a pocket, on silent or not: it sounds as an alarm does, at full volume, and the volume is as before afterwards', need, async () => {
  const { anna, nikos, p, tag, sos } = await pocket();
  await p.do('volume 6');
  const t0 = clock();
  await sos();
  await p.pass(SEC, SEC);
  const [[from]] = sounded(p);
  assert.ok(from - t0 < 2000, `${from - t0} ms after it was pressed`);
  assert.match(p.seen(/^SIREN loop/)[0], /volume=15/);
  assert.match(p.seen(/^SOUND/)[0], /sos/);
  assert.deepEqual(anna.me.rang, [nikos.id]);
  await p.do(`press ${tag}:2|Σταμάτα τον ήχο`);
  assert.ok(!sounds(p));
  assert.equal(await volume(p), 6);
});

test('the alarm volume is at zero or low: up as far as it goes, and back', need, async () => {
  for (const v of [0, 1, 14]) {
    const { p, sos } = await pocket();
    await p.do(`volume ${v}`);
    await sos();
    await p.pass(SEC, SEC);
    assert.match(p.seen(/^SIREN loop/)[0], /volume=15/);
    await sos(false);
    await p.pass(SEC, SEC);
    assert.ok(!sounds(p));
    assert.equal(await volume(p), v);
  }
});

test('turned down with the buttons while it sounds: it goes up again within a second, and only "stop the sound" stops it', need, async () => {
  const { p, tag, sos } = await pocket();
  await p.do('volume 5');
  await sos();
  await p.pass(3 * SEC, SEC);
  await p.do('volume 0');
  await p.pass(1100, 1100);
  assert.equal(await volume(p), 15);
  await p.do('volume 3');
  await p.pass(1100, 1100);
  assert.equal(await volume(p), 15);
  await p.do(`press ${tag}:2|Σταμάτα τον ήχο`);
  assert.equal(await volume(p), 5, 'what it was before the SOS, not what somebody turned it to in fright');
  const n = p.mark();
  await p.pass(3 * MIN);
  assert.equal(p.seen(/^SIREN/, n).length, 0);
});

// ───────────── the app is closed, locked, a game is open ─────────────

test('locked, with the app closed: it sounds, and fills the screen in red over the lock', need, async () => {
  const { p, tag, sos } = await pocket();
  await p.do('lock');
  await p.do('swipe');
  await sos();
  await p.pass(SEC, SEC);
  assert.ok(sounds(p));
  const [shade] = p.seen(new RegExp(`^NOTIFY ${tag} `));
  assert.match(shade, /FULLSCREEN/);
  assert.match(shade, /<Σταμάτα τον ήχο>/);
  await p.do(`full ${tag}:2`);
  assert.match(await p.ask('screen', /^SCREEN/), /SOS · Άννα/);
});

test('Android has stopped the app altogether: Google wakes it up, and it sounds within ten seconds', need, async () => {
  const { anna, nikos, p, sos } = await pocket();
  await p.off();
  await anna.say('look');
  await p.on();                                                            // the process is started for the message, not because of a restart
  await p.do('clock 0');
  const n = p.mark(), t0 = clock();
  await sos();
  await p.pass(2 * SEC, SEC);
  const [[from] = []] = sounded(p, n);
  assert.ok(from - t0 < 10e3, `${from - t0} ms`);
  assert.equal(p.woken > 0, true);
  assert.deepEqual(anna.me.rang, [nikos.id]);
  assert.match(await p.ask('state', /^STATE/), /service=true/, 'and sharing goes on, too');
});

test('in deep sleep, with a line that has died: Google wakes it up, and it sounds within ten seconds', need, async () => {
  const { net, p, sos } = await pocket();
  await p.do('doze on');
  await p.pass(2 * MIN);
  net.swallow();
  await p.pass(MIN);
  const n = p.mark(), t0 = clock();
  await sos();
  await p.pass(12 * SEC, SEC);
  const [[from] = []] = sounded(p, n);
  assert.ok(from - t0 < 10e3, `${from - t0} ms`);
});

test('the same without Google\'s services: as before, at the next sign of life', need, async () => {
  const { net, p, sos } = await pocket({ first: 'google off' });
  await p.do('doze on');
  await p.pass(2 * MIN);
  net.swallow();
  const n = p.mark(), t0 = clock();
  await sos();
  await p.pass(14 * MIN);
  const [[from] = []] = sounded(p, n);
  assert.ok(from - t0 > 30e3 && from - t0 < 13 * MIN, `${Math.round((from - t0) / SEC)} s`);
});

test('our own page is open, and stuck: Android makes the sound by itself, and shows the notice when the page doesn\'t say that it shows it', need, async () => {
  const { anna, nikos, p, tag, sos } = await pocket();
  await p.do('front true');
  const t0 = clock();
  await sos();
  await p.pass(SEC, SEC);
  assert.ok(sounded(p)[0]?.[0] - t0 < 2000);
  assert.deepEqual(anna.me.rang, [nikos.id]);
  assert.equal(p.seen(new RegExp(`^NOTIFY ${tag}`)).length, 0, 'the page has a moment to show it');
  await p.pass(3 * SEC, SEC);
  assert.equal(p.seen(new RegExp(`^NOTIFY ${tag}`)).length, 1);
});

test('our own page is open, and shows it: no notice on top, one sound, and closing it there stops it', need, async () => {
  const { anna, nikos, p, tag, sos } = await pocket();
  await p.do('front true');
  await sos();
  await p.pass(500, 500);
  await p.do(`shows ${tag}`);
  await p.pass(20 * SEC, SEC);
  assert.equal(p.seen(new RegExp(`^NOTIFY ${tag}`)).length, 0);
  assert.equal(p.seen(/^SIREN loop/).length, 1);
  await p.do('seen');
  assert.ok(!sounds(p));
  const n = p.mark();
  await p.pass(4 * MIN);
  assert.equal(p.seen(/^SIREN|^NOTIFY sos/, n).length, 0);
});

// ───────────── "Do not disturb" ─────────────

test('"Do not disturb": no sound, only the notice, and whoever sent it sees why. Switched off while the SOS is on: it sounds at once', need, async () => {
  const { anna, nikos, p, tag, sos } = await pocket();
  await p.do('dnd on');
  await p.pass(2 * MIN);
  await sos();
  await p.pass(30 * SEC, 5 * SEC);
  assert.equal(p.seen(/^SIREN/).length, 0);
  assert.equal(p.seen(new RegExp(`^NOTIFY ${tag}`)).length > 0, true);
  assert.deepEqual(anna.me.rang, [], 'nobody is told that it rang');
  assert.deepEqual(anna.me.cant.map((x) => [x.id, x.why]).filter(([id]) => id === nikos.id), [[nikos.id, 'dnd']]);
  await p.do('dnd off');
  const t0 = clock();
  await p.pass(3 * SEC, SEC);
  assert.ok(sounded(p)[0]?.[0] - t0 < 2000);
  assert.deepEqual(anna.me.rang, [nikos.id], 'and now they are');
});

test('"Do not disturb" is switched on while it sounds: quiet at once, and again when it is switched off', need, async () => {
  const { p, sos } = await pocket();
  await sos();
  await p.pass(3 * SEC, SEC);
  await p.do('dnd on');
  await p.pass(1100, 1100);
  assert.ok(!sounds(p));
  await p.pass(20 * SEC, 5 * SEC);
  assert.ok(!sounds(p));
  await p.do('dnd off');
  await p.pass(2 * SEC, SEC);
  assert.ok(sounds(p));
});

// ───────────── no connection ─────────────

test('no internet: as soon as there is, if the SOS is still on. If it is over by then, not a sound', need, async () => {
  const { net, p, sos } = await pocket();
  net.cut();
  await sos();
  await p.pass(4 * MIN);
  assert.equal(sounded(p).length, 0);
  net.mend();
  await p.do('net');
  const t0 = clock();
  await p.pass(4 * SEC, SEC);
  assert.ok(sounded(p)[0]?.[0] - t0 < 5000);
  await sos(false);
  await p.pass(2 * SEC, SEC);
  net.cut();
  await p.pass(3 * MIN);
  const n = p.mark();
  await sos();
  await p.pass(5 * MIN);
  await sos(false);
  net.mend();
  await p.do('net');
  await p.pass(MIN);
  assert.equal(sounded(p, n).length, 0);
});

test('the connection is gone after the first sound: it goes on by itself for five minutes without a gap, and then with pauses', need, async () => {
  const { net, p, tag, sos } = await pocket();
  const t0 = clock();
  await sos();
  await p.pass(2 * SEC, SEC);
  net.cut();
  await p.pass(33 * MIN, 5 * SEC);
  const all = sounded(p);
  assert.equal(all.length > 4, true, `${all.length} times`);
  assert.ok(all[0][0] - t0 < 2000);
  assert.ok(all[0][1] - all[0][0] >= 5 * MIN - 2000, `the first time for ${Math.round((all[0][1] - all[0][0]) / SEC)} s`);
  for (const [i, [from, to]] of all.slice(1).entries()) {
    assert.ok(from - all[i][1] < 3.5 * MIN, `silent for ${Math.round((from - all[i][1]) / SEC)} s`);
    if (to) assert.ok(to - from >= 60e3 && to - from < 2 * MIN);
  }
  assert.match(p.seen(new RegExp(`^NOTIFY ${tag}.*LOOP`)).at(-1), /<Σταμάτα τον ήχο>/);
  await p.do(`press ${tag}:2|${sounds(p) ? 'Σταμάτα τον ήχο' : 'Το είδα'}`);
  const n = p.mark();
  await p.pass(12 * MIN);
  assert.equal(sounded(p, n).length, 0);
});

test('nobody looks at it, with a connection: five minutes without a gap, then again and again. Whoever stops it has peace', need, async () => {
  const { p, tag, sos } = await pocket();
  await sos();
  await p.pass(14 * MIN, 5 * SEC);
  const all = sounded(p);
  assert.ok(all[0][1] - all[0][0] >= 5 * MIN - 2000, `${Math.round((all[0][1] - all[0][0]) / SEC)} s`);
  assert.ok(all.length >= 3, `${all.length} times in 14 minutes`);
  await p.do(`press ${tag}:2|${sounds(p) ? 'Σταμάτα τον ήχο' : 'Το είδα'}`);
  const n = p.mark();
  await p.pass(20 * MIN);
  assert.equal(sounded(p, n).length, 0);
});

// ───────────── headphones, music, a phone call ─────────────

test('headphones: out of the phone\'s own speaker, or more softly on a phone that can\'t choose', need, async () => {
  for (const [sdk, how] of [[34, / out=2$/], [26, / soft$/]]) {
    const { p, sos } = await pocket({ sdk });
    await p.do('out 1 2 8');
    await sos();
    await p.pass(SEC, SEC);
    assert.match(p.seen(/^SIREN loop/)[0], how, `Android ${sdk}`);
  }
  const { p, sos } = await pocket();
  await sos();
  await p.pass(SEC, SEC);
  assert.doesNotMatch(p.seen(/^SIREN loop/)[0], / out=| soft/, 'without headphones nothing is changed');
  await p.do('out 1 2 4');                                                 // put on while it sounds, perhaps to hear better what is going on
  await p.pass(3 * SEC, SEC);
  assert.deepEqual(p.seen(/^OUT/), ['OUT 2']);
  assert.equal(p.seen(/^SIREN loop/).length, 1);
});

test('music waits while it sounds, and goes on afterwards', need, async () => {
  const { p, tag, sos } = await pocket();
  await p.do('music on');
  await sos();
  await p.pass(SEC, SEC);
  assert.deepEqual(p.seen(/^MUSIC/), ['MUSIC waits']);
  await p.do(`press ${tag}:2|Σταμάτα τον ήχο`);
  assert.deepEqual(p.seen(/^MUSIC/), ['MUSIC waits', 'MUSIC again']);
});

test('during a phone call: no noise in somebody\'s ear, but it shakes and shows. It sounds when the call is over', need, async () => {
  const { anna, nikos, p, tag, sos } = await pocket();
  await p.do('talk 2');
  await sos();
  await p.pass(10 * SEC, SEC);
  assert.equal(p.seen(/^SIREN/).length, 0);
  assert.ok(p.seen(/^SHAKE/).length >= 5);
  assert.match(p.seen(new RegExp(`^NOTIFY ${tag}`))[0], /FULLSCREEN/);
  assert.deepEqual(anna.me.rang, [nikos.id], 'a phone in somebody\'s hand that shakes: they notice');
  await p.do('talk 0');
  await p.pass(1100, 1100);
  assert.ok(sounds(p));
});

test('a call on the loudspeaker, or a voice chat during a game: nobody has it at their ear, so it sounds', need, async () => {
  const { p, sos } = await pocket();
  await p.do('talk -3');
  await sos();
  await p.pass(2 * SEC, SEC);
  assert.ok(sounds(p));
});

// ───────────── the volume always comes back ─────────────

test('the phone goes off in the middle, or Android stops the app: the volume is as it was once it is on again', need, async () => {
  const { p, sos } = await pocket();
  await p.do('volume 4');
  await sos();
  await p.pass(3 * SEC, SEC);
  assert.equal(await volume(p), 15);
  await p.off();
  await p.on();
  await p.do('volume 15');                                                 // Android remembers what we have set
  await p.do('boot');
  assert.equal(await volume(p), 4);
});

test('two SOS at once: one sound until both have been seen, and then the volume of before', need, async () => {
  const { cloud, anna, nikos, maria, p, tag, sos } = await pocket();
  await maria.open();
  await p.do('volume 4');
  await sos();
  await p.pass(3 * SEC, SEC);
  await maria.say('sos', { on: true, loc: at(...HOME) });
  await p.pass(2 * SEC, SEC);
  const shade = await (async () => { const n = p.mark(); await p.do('shade'); return p.seen(/^SHADE sos/, n); })();
  assert.equal(shade.length, 2, 'both can be seen');
  await p.do(`press ${tag}:2|Σταμάτα τον ήχο`);
  assert.ok(sounds(p), 'the other one hasn\'t been seen');
  assert.equal(await volume(p), 15);
  await p.do(`press sos-${maria.id}:2|Σταμάτα τον ήχο`);
  assert.ok(!sounds(p));
  assert.equal(await volume(p), 4);
  assert.deepEqual([anna.me.saw, maria.me.saw], [[nikos.id], [nikos.id]]);
  void cloud;
});

// ───────────── both ways at once ─────────────

test('the same SOS over the line and through Google: one notice, one sound', need, async () => {
  const { p, tag, sos } = await pocket();
  await sos();
  await p.pass(20 * SEC, SEC);
  assert.ok(p.woken >= 1);
  assert.equal(p.seen(/^SIREN loop/).length, 1);
  assert.equal(p.seen(new RegExp(`^NOTIFY ${tag}`)).length, 1);
});

test('somebody is looking for this phone, and then there is an SOS: "found it" doesn\'t stop the SOS', need, async () => {
  const { anna, nikos, p, tag, sos } = await pocket();
  await anna.say('buzz', { to: nikos.id });
  await p.pass(2 * SEC, SEC);
  assert.match(p.seen(/^SOUND/).at(-1), /ring/);
  await sos();
  await p.pass(2 * SEC, SEC);
  assert.match(p.seen(/^SOUND/).at(-1), /sos/);
  await p.do(`press buzz-${anna.id}:2|Το βρήκα`);
  await p.pass(2 * SEC, SEC);
  assert.ok(sounds(p));
  await p.do(`press ${tag}:2|Σταμάτα τον ήχο`);
  assert.ok(!sounds(p));
});

test('a possible crash while a friend\'s SOS sounds: the question comes first, and then the SOS goes on', need, async () => {
  const { p, tag, sos } = await pocket();
  await sos();
  await p.pass(2 * SEC, SEC);
  await p.do('ask');
  await p.pass(2 * SEC, SEC);
  assert.match(p.seen(/^SOUND/).at(-1), /ring/);
  await p.do('ok');
  await p.pass(2 * SEC, SEC);
  assert.match(p.seen(/^SOUND/).at(-1), /sos/);
  assert.ok(sounds(p));
  await p.do(`press ${tag}:2|Σταμάτα τον ήχο`);
  assert.ok(!sounds(p));
});

test('an SOS comes in while the phone asks "are you OK?" after a possible crash: it sounds as soon as that is answered', need, async () => {
  const { p, sos } = await pocket();
  await p.do('ask');
  await p.pass(2 * SEC, SEC);
  assert.match(p.seen(/^SOUND/).at(-1), /ring/);
  await sos();
  await p.pass(3 * SEC, SEC);
  assert.match(p.seen(/^SOUND/).at(-1), /ring/, 'first the question');
  await p.do('ok');
  await p.pass(2 * SEC, SEC);
  assert.match(p.seen(/^SOUND/).at(-1), /sos/);
  assert.ok(sounds(p));
});

test('a second SOS by the same person, after the first was over, sounds again', need, async () => {
  const { p, tag, sos } = await pocket();
  await sos();
  await p.pass(5 * SEC, SEC);
  await p.do(`press ${tag}:2|Σταμάτα τον ήχο`);
  await sos(false);
  await p.pass(20 * SEC, 5 * SEC);
  const n = p.mark(), t0 = clock();
  await sos();
  await p.pass(2 * SEC, SEC);
  assert.ok(sounded(p, n)[0]?.[0] - t0 < 2000);
});

test('Google wakes the phone up before it has a connection: it asks again a moment later', need, async () => {
  const { nikos, net, p, sos } = await pocket();
  net.cut();
  await sos();
  await p.pass(SEC, SEC);
  const t0 = clock();
  await p.do(`woken ${nikos.seat.gid}`);
  await p.pass(2 * SEC, 500);
  assert.equal(sounded(p).length, 0);
  net.up = true;                                                           // the radio is on. Its own line hasn't noticed yet
  await p.pass(3 * SEC, 500);
  assert.ok(sounded(p)[0]?.[0] - t0 < 6000, `${sounded(p)[0]?.[0] - t0} ms`);
});

test('a message from Google that has nothing behind it: nothing happens', need, async () => {
  const { nikos, p } = await pocket(), n = p.mark();
  await p.do(`woken ${nikos.seat.gid}`);
  await p.do('woken nobody1');
  await p.pass(5 * SEC, SEC);
  assert.equal(p.seen(/^SIREN|^NOTIFY|CRASH/, n).length, 0);
});

test('an SOS from a second group, while the lines to both are dead: it sounds, and each group hears only its own', need, async () => {
  const { cloud, anna, nikos, net, p } = await pocket(), [kostas, same] = await crew(cloud, 'Κώστας', 'Νίκος');
  await same.link();
  await same.close();
  await p.share({ url: nikos.url }, { url: same.url });
  await p.hears();
  await p.pass(3 * SEC, SEC);
  await p.do('doze on');
  net.swallow();
  await p.pass(MIN);
  const t0 = clock(), n = p.mark();
  await kostas.say('sos', { on: true, loc: at(...HOME) });
  await p.pass(12 * SEC, SEC);
  assert.ok(sounded(p, n)[0]?.[0] - t0 < 10e3);
  assert.match(p.seen(/^NOTIFY sos-/, n)[0], /SOS · Κώστας/);
  assert.deepEqual([kostas.me.rang, anna.me.rang], [[same.id], []]);
  await p.do('doze off');
  await anna.say('sos', { on: true, loc: at(...HOME) });                   // and the first group as well, at the same time
  await p.pass(12 * SEC, SEC);
  await p.do(`press sos-${kostas.id}:2|Σταμάτα τον ήχο`);
  assert.ok(sounds(p), 'Anna\'s hasn\'t been seen');
  await p.do(`press sos-${anna.id}:2|Σταμάτα τον ήχο`);
  assert.ok(!sounds(p));
  await p.pass(5 * SEC, SEC);
  assert.deepEqual([kostas.me.saw, anna.me.saw], [[same.id], [nikos.id]]);
});

test('Wi-Fi gives way to mobile data while an SOS sounds: it goes on, and "seen" still gets through', need, async () => {
  const { anna, nikos, net, p, tag, sos } = await pocket();
  await p.do('wifi on');
  await sos();
  await p.pass(5 * SEC, SEC);
  net.lose();                                                              // the old connection is gone with the wifi
  await p.do('wifi off');
  await p.pass(10 * SEC, SEC);
  assert.ok(sounds(p));
  assert.equal(p.seen(/^SIREN loop/).length, 1);
  await p.do(`press ${tag}:2|Σταμάτα τον ήχο`);
  await p.pass(10 * SEC, SEC);
  assert.deepEqual(anna.me.saw, [nikos.id]);
});

// ───────────── only for an SOS ─────────────

test('somebody who doesn\'t share in the background: an SOS sounds there all the same, and nothing else happens', need, async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), net = await network(cloud), p = new Phone(classes, cloud, net);
  open.push({ p, net });
  await nikos.link();
  await nikos.close();
  const key = JSON.parse(cloud.sql(anna.seat.gid, "SELECT v FROM meta WHERE k = 'keys'")[0].v).pub;
  await p.on();
  await p.do(`alarms ${net.base}${nikos.url}\\t${key}`);
  await p.pass(3 * SEC, SEC);
  assert.match(await p.ask('state', /^STATE/), /service=false/);
  assert.equal(anna.sees(nikos).loc, null);
  await anna.say('reach');
  assert.deepEqual(anna.last('reach').list, [], 'Anna is not told that he can\'t be reached');
  const t0 = clock();
  await anna.say('sos', { on: true, loc: at(...HOME) });
  await p.pass(3 * SEC, SEC);
  assert.ok(sounded(p)[0]?.[0] - t0 < 5000, `${sounded(p)[0]?.[0] - t0} ms`);
  assert.ok(p.seen(/^START Alarm/).length, 'something has to keep the app alive while it sounds');
  assert.deepEqual(anna.me.rang, [nikos.id]);
  assert.match(await p.ask('state', /^STATE/), /service=false/, 'no position goes out');
  await p.do(`press sos-${anna.id}:2|Σταμάτα τον ήχο`);
  await p.pass(3 * SEC, SEC);
  assert.ok(!sounds(p));
  assert.deepEqual(anna.me.saw, [nikos.id]);
  assert.equal(anna.sees(nikos).loc, null);
  const n = p.mark(), sent = net.sent.length;
  await p.pass(30 * MIN);
  assert.equal(p.seen(/^SIREN|^NOTIFY/, n).length, 0);
  assert.equal(net.sent.length - sent, 0, 'and it asks nothing of anybody');
});

test('the same, with "Do not disturb" on: something keeps the app alive until that is switched off, and then it sounds', need, async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), net = await network(cloud), p = new Phone(classes, cloud, net);
  open.push({ p, net });
  await nikos.link();
  await nikos.close();
  await p.on();
  await p.do(`alarms ${net.base}${nikos.url}\\t${JSON.parse(cloud.sql(anna.seat.gid, "SELECT v FROM meta WHERE k = 'keys'")[0].v).pub}`);
  await p.pass(3 * SEC, SEC);
  await p.do('dnd on');
  await anna.say('sos', { on: true, loc: at(...HOME) });
  await p.pass(5 * SEC, SEC);
  assert.deepEqual([p.seen(/^SIREN/).length, p.seen(/^START Alarm/).length, anna.me.rang], [0, 1, []]);
  await p.pass(2 * MIN);
  await p.do('dnd off');
  await p.pass(2 * SEC, SEC);
  assert.ok(sounds(p));
  await p.pass(2 * SEC, SEC);
  assert.deepEqual(anna.me.rang, [nikos.id]);
  await anna.say('sos', { on: false });
  await p.pass(12 * SEC, SEC);
  assert.ok(!sounds(p), 'over');
});

// ───────────── what could get in the way ─────────────

test('the phone says what could get in the way of an SOS: battery limits, the full screen, "Do not disturb"', need, async () => {
  const { anna, nikos, p } = await pocket();
  assert.equal(await p.ask('lack', /^LACK/), 'LACK ');
  await p.do('fullscreen off');
  assert.equal(await p.ask('lack', /^LACK/), 'LACK full');
  await p.do('dnd on');
  assert.equal(await p.ask('lack', /^LACK/), 'LACK dnd,full');
  await p.do('tick');
  await p.pass(2 * MIN);
  await anna.say('reach');
  const r = anna.last('reach');
  assert.deepEqual([r.list.find((x) => x.id === nikos.id)?.why, r.soft[nikos.id]], ['dnd', ['full']]);
});

test('trying it out on one\'s own phone: like the real thing, also on silent, for a minute or until it is stopped', need, async () => {
  const { anna, nikos, p } = await pocket();
  await nikos.open();
  await p.do('volume 0');
  await nikos.say('trial');
  await p.pass(12 * SEC, SEC);
  assert.ok(sounds(p));
  assert.equal(await volume(p), 15);
  assert.match(p.seen(/^NOTIFY trial-/)[0], /Έτσι χτυπάει ένα SOS εδώ.*Σταμάτα τον ήχο.*FULLSCREEN/);
  assert.equal(typeof nikos.last('trial').rang, 'number', 'the page hears that it rang');
  await p.pass(65 * SEC, 5 * SEC);
  assert.ok(!sounds(p));
  assert.equal(await volume(p), 0);
  await nikos.say('trial');
  await p.pass(12 * SEC, SEC);
  assert.ok(sounds(p));
  await p.do(`press trial-${nikos.id}:2|Σταμάτα τον ήχο`);
  const n = p.mark();
  await p.pass(3 * MIN);
  assert.equal(sounded(p, n).length, 0);
  assert.ok(!anna.me.sos && !anna.sees(nikos).sos);
});

test('our own page showed it, and is put away while it still sounds: the notice is there again', need, async () => {
  const { p, tag, sos } = await pocket();
  await p.do('front true');
  await sos();
  await p.do(`shows ${tag}`);
  await p.pass(5 * SEC, SEC);
  assert.equal(p.seen(new RegExp(`^NOTIFY ${tag}`)).length, 0);
  await p.do('left');
  assert.match(p.seen(new RegExp(`^NOTIFY ${tag}`))[0], /Σταμάτα τον ήχο.*FULLSCREEN/);
  assert.ok(sounds(p));
});

test('an SOS couldn\'t be heard here for more than an hour: whoever carries the phone is told, quietly and once', need, async () => {
  const { p } = await pocket();
  await p.do('dnd on');
  await p.pass(50 * MIN, 5 * MIN);
  assert.equal(p.seen(/δεν ακούγεται εδώ/).length, 0);
  await p.pass(25 * MIN, 5 * MIN);
  assert.equal(p.seen(/^NOTIFY null \[share\] Ένα SOS από φίλο δεν ακούγεται εδώ/).length, 1);
  await p.pass(6 * 60 * MIN, 10 * MIN);
  await p.do('dnd off');
  await p.pass(5 * MIN);
  await p.do('dnd on');
  await p.pass(3 * 60 * MIN, 10 * MIN);
  assert.equal(p.seen(/^NOTIFY null \[share\] Ένα SOS/).length, 1, 'some switch it on every night: once is enough');
});
