// The Android app's own code, on a pretend phone, against the real server code: npm run test:android
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, clock, MIN, HOUR } from './cloud.mjs';
import { build, network, Phone } from './android/phone.mjs';
import { spot, dice } from './walks.mjs';
import { dist } from '../public/geo.js';

const HOME = [39.36, 22.94];
const classes = build();
const need = { skip: classes ? false : 'needs Java and the Android library, see test/android/build.sh', timeout: 180000 };
const open = [];
after(async () => { for (const x of open) { await x.p.bin(); x.net.close(); } });

/** Anna has the app open and looks; Nikos has an Android phone in his pocket that reports in the background. */
async function pocket(options = {}) {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), net = await network(cloud), p = new Phone(classes, cloud, net, options);
  await nikos.link();
  if (options.mode) await nikos.say('mode', options.mode);
  await nikos.close();
  open.push({ p, net });
  await p.on();
  if (options.first) await p.do(options.first);
  await p.share({ url: nikos.url, ...options.share });
  await p.hears();
  return { cloud, anna, nikos, net, p };
}
const positions = (net, from = 0) => net.sent.slice(from).filter((s) => [s.body].flat().some((d) => d?._type === 'location'));

// ───────────── 1. an old position never goes out as a new one ─────────────

test('1. location switched off, then an hour away: friends see the old place with its old time, and why', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.walk(8 * MIN, () => HOME);
  const last = clock();
  assert.ok(anna.sees(nikos).loc.ts > last - 11 * MIN);
  await p.do('location off');
  for (let i = 0; i < 12; i++) { await p.do('stir'); await p.pass(5 * MIN); }
  const seen = anna.sees(nikos);
  assert.ok(seen.loc.ts <= last, `the position is ${Math.round((clock() - last) / MIN)} min old, but is shown as ${Math.round((clock() - seen.loc.ts) / MIN)} min old`);
  assert.equal(seen.lost, 'off');
});

test('1. the same with an SOS on', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.walk(8 * MIN, () => HOME);
  const last = clock();
  await p.do('location off');
  await p.do('stir');
  await p.do('widget');
  await p.do('tap 3');
  for (let i = 0; i < 8; i++) { await p.pass(5 * MIN); await p.do('stir'); }
  const seen = anna.sees(nikos);
  assert.ok(seen.sos, 'the SOS is on');
  assert.ok(seen.loc.ts <= last, `an SOS shows a place from ${Math.round((clock() - last) / MIN)} min ago as ${Math.round((clock() - seen.loc.ts) / MIN)} min old`);
  assert.equal(seen.lost, 'off');
});

test('1. the signal is lost on the road: the last point stays old', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.walk(5 * MIN, (s) => [HOME[0] + s * 1.2e-4, HOME[1], 13]);
  const last = clock();
  await p.pass(40 * MIN);                                                  // a garage: not a single position, and nothing says "standing still"
  const seen = anna.sees(nikos);
  assert.ok(seen.loc.ts <= last, `shown as ${Math.round((clock() - seen.loc.ts) / MIN)} min old after 40 min without a signal`);
  assert.equal(seen.lost, 'signal');
  await p.walk(2 * MIN, () => [39.4, 22.9]);
  assert.ok(Math.abs(anna.sees(nikos).loc.lat - 39.4) < 1e-4);
  assert.equal(anna.sees(nikos).lost, null, 'and all is well once there is a position again');
});

test('1. asleep at home with the location on: still "now", because nothing has moved the phone', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.walk(8 * MIN, () => HOME);
  await p.pass(3 * HOUR);
  assert.ok(clock() - anna.sees(nikos).loc.ts < 13 * MIN);
  assert.ok(!anna.sees(nikos).lost);
});

// ───────────── 4. the line that an SOS comes in on is known to be alive ─────────────

test('4. a sign of life every 12 minutes, even when Android puts ordinary alarms off by an hour', need, async () => {
  const { net, p } = await pocket();
  await p.do(`late ${50 * MIN}`);
  await p.pass(12 * MIN, 5 * MIN);
  const n = net.signs.length, from = clock();
  await p.pass(3 * HOUR, 5 * MIN);
  const gaps = [from, ...net.signs.slice(n)].map((t, i, all) => (i ? t - all[i - 1] : 0));
  assert.ok(net.signs.length - n >= 13 && Math.max(...gaps) < 18 * MIN, `${net.signs.length - n} in three hours, up to ${Math.round(Math.max(...gaps) / MIN)} min apart`);
});

test('4. the line has died without a word: noticed at the next sign of life, and the SOS rings', need, async () => {
  const { anna, net, p } = await pocket();
  await p.pass(MIN);
  net.swallow();
  await anna.say('sos', { on: true, loc: at(...HOME) });
  await p.pass(14 * MIN);
  assert.ok(p.seen(/^NOTIFY sos-/).length, 'a quarter of an hour later it still has not rung');
});

// ───────────── 5. it rings until somebody has really seen it ─────────────

test('5. silent after a while, then it rings again, until the friend does something about it', need, async () => {
  const { anna, nikos, net, p } = await pocket();
  await anna.say('sos', { on: true, loc: at(...HOME) });
  await p.pass(10 * MIN, 15e3);
  const rings = p.seen(/^NOTIFY sos-.*LOOP/).length;
  assert.ok(rings >= 4, `rang ${rings} time(s) in ten minutes`);
  assert.deepEqual([anna.me.rang, anna.me.saw], [[nikos.id], []]);
  await p.do(`press sos-${anna.id}:2|Σταμάτα τον ήχο`);
  await p.pass(5e3);
  assert.deepEqual(anna.me.saw, [nikos.id]);
  const n = p.mark();
  await p.pass(10 * MIN);
  assert.equal(p.seen(/LOOP/, n).length, 0, 'seen: it is quiet now');
  assert.ok(net.sent.some((s) => s.body?._type === 'saw'));
});

test('5. stopped in a tunnel: that SOS does not ring again there, and the news goes out later', need, async () => {
  const { anna, nikos, net, p } = await pocket();
  await anna.say('sos', { on: true, loc: at(...HOME) });
  await p.pass(10e3);
  net.cut();
  await p.do('lock');
  await p.do(`full sos-${anna.id}:2`);
  await p.do('tap 3');                                                     // "stop the sound", on the red screen
  const n = p.mark();
  await p.pass(MIN);
  net.mend();
  await p.do('net');
  await p.pass(6 * MIN);
  assert.equal(p.seen(/LOOP/, n).length, 0);
  assert.deepEqual(anna.me.saw, [nikos.id]);
});

// ───────────── 6. each group has its own switch for the background ─────────────

test('6. a group that is not switched on: it rings here, gets no position, and can\'t make the GPS run', need, async () => {
  const { cloud, nikos, net, p } = await pocket(), [boss, same] = await crew(cloud, 'Άλλος', 'Νίκος');
  await same.link();
  await same.close();
  await p.share({ url: nikos.url }, { url: same.url, how: 'paused' });
  await p.walk(8 * MIN, () => HOME);
  await p.pass(30 * MIN);
  const before = p.ask('asked', /ASKED/), n = p.mark();
  await boss.say('look');
  await boss.say('fix', { of: same.id });
  await p.pass(20e3);
  assert.equal(await p.ask('asked', /ASKED/), await before, 'somebody there looks at the map, and the GPS runs for it');
  assert.equal(boss.sees(same).loc, null);
  assert.ok(!positions(net).some((s) => s.url?.includes(same.seat.gid)));
  await boss.say('sos', { on: true, loc: at(...HOME) });
  await p.pass(5e3);
  assert.ok(p.seen(/^NOTIFY sos-.*LOOP/, n).length, 'but an SOS from there rings');
});

// ───────────── 7. an SOS is not forgotten when the app starts again ─────────────

const PAUSED = { mode: { mode: 'paused' }, share: { how: 'paused' } };
const call = async (p) => +(await p.ask('state', /^STATE/)).match(/call=(\d)/)[1];
/** The battery is out, or Android has killed the app. Some time later it starts again. */
async function again(cloud, p, away) { await p.off(); await cloud.pass(away); await p.on(); await p.do('boot'); await p.pass(1000); }

test('7. the app starts again 20 minutes into an SOS: friends go on seeing where, although there was a pause before', need, async () => {
  const { cloud, anna, nikos, net, p } = await pocket(PAUSED);
  await p.do('widget');
  await p.do('tap 3');                                                     // "send it now"
  await p.walk(5 * MIN, () => HOME);
  assert.ok(anna.sees(nikos).sos && anna.sees(nikos).loc);
  await again(cloud, p, 15 * MIN);
  await p.hears();
  const n = net.sent.length;
  await p.walk(20 * MIN, (s) => [HOME[0] + s * 1.2e-4, HOME[1], 13]);
  assert.ok(positions(net, n).length > 20, `${positions(net, n).length} positions in 20 minutes on the road, while friends still read "SOS"`);
  assert.ok(clock() - anna.sees(nikos).loc.ts < MIN);
  assert.equal(await call(p), 3);
  await p.do('shade');
  assert.ok(p.seen(/^SHADE mine.*Το SOS είναι ανοιχτό/).length, 'and the notice with "I\'m OK" is back');
});

test('7. ended from another device while the phone was off: it does not start again, and the pause is a pause', need, async () => {
  const { cloud, anna, nikos, net, p } = await pocket(PAUSED);
  await p.do('widget');
  await p.do('tap 3');
  await p.walk(MIN, () => HOME);
  assert.ok(anna.sees(nikos).sos);
  await p.off();
  await nikos.open();
  await nikos.say('sos', { on: false });
  await nikos.close();
  await cloud.pass(5 * MIN);
  await p.on();
  await p.do('boot');
  await p.hears();
  await p.pass(20e3);
  const n = net.sent.length;
  await p.walk(5 * MIN, (s) => [HOME[0] + s * 1.2e-4, HOME[1], 13]);
  assert.equal(anna.log.filter((m) => m.t === 'event' && m.e.type === 'sos').length, 1, 'it went off a second time by itself');
  assert.deepEqual([anna.sees(nikos).sos, await call(p), positions(net, n).length], [0, 0, 0]);
});

test('7. an SOS that never got out does not go off half an hour later, but the phone says so', need, async () => {
  const { cloud, anna, nikos, net, p } = await pocket();
  net.cut();
  await p.do('widget');
  await p.do('tap 3');
  await p.pass(MIN);
  const pressed = new Date(clock() - MIN).toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit', hour12: false });
  await p.off();
  net.mend();
  await cloud.pass(30 * MIN);
  await p.on();
  const n = p.mark();
  await p.do('boot');
  await p.hears();
  await p.pass(MIN);
  assert.equal(anna.sees(nikos).sos, 0);
  assert.equal(await call(p), 0);
  assert.ok(p.seen(/NOTIFY .*δεν στάλθηκε/, n).length, `nothing on the phone says that the SOS of ${pressed} never went out`);
});

test('7. "I\'m OK" pressed where there is no signal for a long time: friends hear it as soon as there is', need, async () => {
  const { anna, nikos, net, p } = await pocket(PAUSED);
  await p.do('widget');
  await p.do('tap 3');
  await p.walk(MIN, () => HOME);
  assert.ok(anna.sees(nikos).sos);
  net.cut();
  await p.do('press mine:3|Είμαι καλά');
  await p.pass(25 * MIN);
  assert.ok(anna.sees(nikos).sos, 'the server can\'t know yet');
  net.mend();
  await p.do('net');
  await p.hears();
  await p.pass(MIN);
  assert.deepEqual([anna.sees(nikos).sos, await call(p)], [0, 0]);
  assert.equal(anna.log.filter((m) => m.t === 'event' && m.e.type === 'sos').length, 1);
});

test('7. SOS sent from the computer, with the phone paused in the pocket: friends see where the phone is', need, async () => {
  const { anna, nikos, net, p } = await pocket(PAUSED);
  await nikos.open();
  await nikos.say('sos', { on: true });
  await p.pass(1000);
  await p.walk(2 * MIN, () => HOME);
  assert.ok(anna.sees(nikos).loc, 'the phone does not know about it, so nobody can see where it is');
  await nikos.say('sos', { on: false });
  await p.pass(1000);
  const n = net.sent.length;
  await p.walk(2 * MIN, () => HOME);
  assert.deepEqual([await call(p), positions(net, n).length], [0, 0], 'and paused again afterwards');
});

// ───────────── 8. "I'm OK" can only come from somebody who can unlock the phone ─────────────

for (const sdk of [34, 29]) {
  test(`8. the phone is in the wrong hands, locked, Android ${sdk === 34 ? 14 : 10}: "I'm OK" needs the PIN, in the notice and on the red screen`, need, async () => {
    const { anna, nikos, p } = await pocket({ sdk }), on = async () => { await p.pass(5e3); return !!anna.sees(nikos).sos; };
    await p.do('widget');
    await p.do('tap 3');
    await p.do('lock');
    assert.ok(await on());
    await p.do('press mine:3|Είμαι καλά');
    assert.ok(await on(), 'ended from the notice on the locked screen');
    await p.do('back');
    await p.do('tap 2');
    assert.ok(await on(), 'ended on the red screen, over the lock');
    assert.ok(p.seen(/PIN\?/).length >= 2, 'it asks for the PIN both times');
    await p.do('back');
    await p.pass(20e3);
    await p.do('unlock');
    assert.ok(await on(), 'they gave up. Unlocking the phone later is not "I\'m OK"');
    await p.do('lock');
    await p.do('tap 2');
    await p.do('pin');
    assert.ok(!(await on()), 'with the PIN it ends');
  });
}

test('8. from the notice, with the PIN: over at once. On a phone without a PIN too', need, async () => {
  for (const order of ['pin', 'pinless']) {
    const { anna, nikos, p } = await pocket();
    if (order === 'pinless') await p.do('pinless');
    await p.do('widget');
    await p.do('tap 3');
    await p.do('lock');
    await p.pass(5e3);
    assert.ok(anna.sees(nikos).sos);
    await p.do('press mine:3|Είμαι καλά');
    if (order === 'pin') await p.do('pin');
    await p.pass(5e3);
    assert.ok(!anna.sees(nikos).sos, order);
  }
});

test('8. pressed by accident on the locked phone: the countdown is cancelled without a PIN, and nothing goes out', need, async () => {
  const { anna, nikos, net, p } = await pocket();
  await p.do('lock');
  await p.do('press null:1|SOS');
  await p.pass(2e3);
  await p.do('press mine:3|Άκυρο');
  await p.pass(10e3);
  assert.equal(p.seen(/PIN\?/).length, 0);
  assert.ok(!anna.sees(nikos).sos && !net.sent.some((s) => s.body?.on === true));
});

test('26. only the rough location is allowed: the notices don\'t claim more than friends can see', need, async () => {
  const { p } = await pocket();
  await p.do('deny android.permission.ACCESS_FINE_LOCATION');
  await p.pass(2 * MIN);
  await p.do('shade');
  assert.ok(p.seen(/^SHADE null:1.*βλέπουν περίπου/).length, p.seen(/^SHADE null:1/).at(-1));
  await p.do('widget');
  await p.do('tap 3');
  await p.pass(5e3);
  assert.match(await p.ask('screen', /^SCREEN/), /μόνο περίπου πού είσαι/);
});

// ───────────── can it ring here at all? ─────────────

test('reach: the phone tells the server when Android shows none of its notices, and when it does again', need, async () => {
  const { anna, nikos, p } = await pocket(), why = async () => { await anna.say('reach'); return anna.last('reach')?.list.find((x) => x.id === nikos.id)?.why; };
  await p.pass(MIN);
  assert.equal(await why(), undefined);
  await p.do('alerts false');
  await p.pass(2 * MIN);
  assert.equal(await why(), 'off');
  await p.do('alerts true');
  await p.pass(2 * MIN);
  assert.equal(await why(), undefined);
});

test('drill: a test sounds like the real thing, but once and without the red screen, and the phone says that it rang', need, async () => {
  const { anna, nikos, p } = await pocket();
  await anna.say('drill');
  await p.pass(5e3);
  const l = p.seen(/^NOTIFY drill-/);
  assert.equal(l.length, 1);
  assert.match(l[0], /\[sos\d*\].*ΔΟΚΙΜΗ/, 'on the channel that sounds for an SOS');
  assert.doesNotMatch(l[0], /LOOP|FULLSCREEN/);
  assert.deepEqual(anna.last('drill').got, [nikos.id]);
  await p.pass(10 * MIN);
  assert.equal(p.seen(/^NOTIFY drill-/).length, 1);
  assert.ok(!p.seen(/^NOTIFY sos-/).length);
});

test('the alarm volume is at nothing: an SOS and a test ring as loud as the phone can, and then the volume is as it was', need, async () => {
  const { anna, p } = await pocket();
  await p.do('volume 0');
  await anna.say('drill');
  await p.pass(1000);
  assert.deepEqual(p.seen(/^SIREN/), ['SIREN once volume=15']);
  await p.pass(6000);
  assert.equal(await p.ask('volume', /^VOLUME/), 'VOLUME 0');
  const n = p.mark();
  await anna.say('sos', { on: true });
  await p.pass(3000);
  assert.deepEqual(p.seen(/^SIREN/, n), ['SIREN loop volume=15']);
  await anna.say('sos', { on: false });
  await p.pass(3000);
  assert.equal(p.seen(/^SIREN/, n).at(-1), 'SIREN off');
  assert.equal(await p.ask('volume', /^VOLUME/), 'VOLUME 0');
});

test('"Do not disturb": no sound, the notice is there, and nobody is told that it rang', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.do('dnd on');
  await anna.say('drill');
  await p.pass(2000);
  assert.deepEqual([p.seen(/^SIREN/), p.seen(/^NOTIFY drill-/).length], [[], 1]);
  assert.ok(!anna.last('drill').got.includes(nikos.id));
});

test('notices are switched off: the SOS sounds all the same', need, async () => {
  const { anna, p } = await pocket();
  await p.do('alerts false');
  await anna.say('sos', { on: true });
  await p.pass(3000);
  assert.match(p.seen(/^SIREN/)[0], /loop volume=15/);
});

// ───────────── standing still ─────────────

const step = (x, y) => [HOME[0] + y / 110540, HOME[1] + x / 86091];
const metres = (d, [la, lo]) => Math.hypot((d.lat - la) * 110540, (d.lon - lo) * 86091);
const told = (net, from = 0) => positions(net, from).flatMap((s) => [s.body].flat()).filter((d) => d._type === 'location');
const wifi = (p, [la, lo], acc = 40) => p.do(`at ${la.toFixed(6)} ${lo.toFixed(6)} ${acc} -1 fused`);
/** Satellites, as they come in indoors: all around the spot. */
const drift = (s) => step(9 * Math.sin(s / 7), 9 * Math.cos(s / 5));
const asked = async (p) => (await p.ask('asked', /^ASKED/));

test('at rest: wifi that names another street makes the phone look, but nobody is told that it went there', need, async () => {
  const { net, p } = await pocket();
  await p.walk(5 * MIN, drift);
  await p.pass(3 * MIN);
  assert.doesNotMatch(await asked(p), /gps/, 'at rest');
  const n = net.sent.length, ghost = step(310, 120);
  await wifi(p, ghost);
  await p.pass(1000);
  assert.match(await asked(p), /gps/, 'it does look whether that is true');
  await p.walk(70e3, drift, { every: 5e3 });
  assert.doesNotMatch(await asked(p), /gps/, 'satellites say it is not, and that is that');
  for (let i = 0; i < 3; i++) { await p.pass(10 * MIN); await p.do('tick'); await wifi(p, step(312, 118)); await p.pass(2000); assert.doesNotMatch(await asked(p), /gps/, 'the same mistake again is no reason to look again'); }
  const far = told(net, n).filter((d) => metres(d, HOME) > 40);
  assert.deepEqual(far, [], 'a position from the wrong street was sent');
  assert.ok(told(net, n).length >= 3, 'but it goes on saying that it is there');
});

test('at rest, wifi names another street and no satellite answers: one short look, whatever wifi goes on to say. If somebody has touched it, it looks properly', need, async () => {
  const { net, p } = await pocket();
  await p.walk(5 * MIN, drift);
  await p.pass(3 * MIN);
  const n = net.sent.length, ghost = step(310, 120), other = step(-240, 260);
  await wifi(p, ghost);
  await p.pass(1000);
  assert.match(await asked(p), /gps/, 'it lies there as before, so wifi must be wrong; but satellites may say so');
  for (let i = 0; i < 28; i++) { await p.pass(5e3, 5e3); await wifi(p, ghost); }
  assert.doesNotMatch(await asked(p), /gps/, 'none answers, and nothing has touched it: that was enough');
  for (let i = 0; i < 3; i++) { await p.pass(10 * MIN); await p.do('tick'); await wifi(p, ghost); await p.pass(2000); assert.doesNotMatch(await asked(p), /gps/, 'and once is enough'); }
  await wifi(p, HOME);
  await p.do('pose 0 6 7');
  await p.pass(4000);
  await wifi(p, other);
  await p.pass(1000);
  assert.match(await asked(p), /gps/, 'somebody has touched it: it does look whether that is true');
  await p.pass(2 * MIN, 5e3);
  assert.match(await asked(p), /gps/, 'and goes on for longer');
  await p.walk(70e3, drift, { every: 5e3 });
  assert.doesNotMatch(await asked(p), /gps/, 'satellites say it is not, and that is that');
  assert.deepEqual(told(net, n).filter((d) => metres(d, HOME) > 40), [], 'a position from the wrong street was sent');
  assert.ok(told(net, n).length >= 3, 'but it goes on saying that it is there');
});

test('somebody lifts the phone and puts it down again: satellites for a minute, not for four', need, async () => {
  const { p } = await pocket();
  await p.walk(5 * MIN, drift);
  await p.pass(3 * MIN);
  await p.do('stir');
  assert.match(await asked(p), /gps/);
  await p.walk(65e3, drift, { every: 5e3 });
  assert.doesNotMatch(await asked(p), /gps/);
});

test('a friend looks at a phone that stands still: a sign of life every quarter of a minute, without asking for a single position', need, async () => {
  const { anna, nikos, net, p } = await pocket();
  await p.walk(5 * MIN, drift);
  await p.pass(5 * MIN);
  await anna.say('look');
  await p.walk(80e3, drift, { every: 5e3 });
  const n = net.sent.length;
  await anna.say('look');
  await p.pass(2 * MIN, 5e3);
  await anna.say('look');
  await p.pass(1 * MIN, 5e3);
  assert.doesNotMatch(await asked(p), /gps|=(1000|3000|15000)\b/, 'no satellites, and wifi not every few seconds either');
  const signs = told(net, n);
  assert.ok(signs.length >= 8, `${signs.length} signs of life in three minutes`);
  assert.equal(new Set(signs.map((d) => `${d.lat},${d.lon}`)).size, 1, 'always the same spot');
  assert.ok(clock() - anna.sees(nikos).loc.ts < 20e3, 'so their friend sees "now"');
});

test('leaving for good: on the way after a few steps, and at rest at the new spot, not at the old one', need, async () => {
  const { anna, nikos, net, p } = await pocket();
  await p.walk(5 * MIN, drift);
  await p.pass(5 * MIN);
  await p.do('stir');
  const from = clock();
  await p.walk(6 * MIN, (s) => [...step(s * 1.3, 0), 1.3], { every: 5e3 });
  const first = positions(net).find((s) => s.at > from && metres([s.body].flat().at(-1), HOME) > 40);
  assert.ok(first && first.at - from < 60e3, 'told within a minute');
  assert.equal(anna.sees(nikos).loc.mv, 'walk');
  const there = step(6 * 60 * 1.3, 0);
  await p.walk(5 * MIN, (s) => { const [la, lo] = drift(s); return [la + there[0] - HOME[0], lo + there[1] - HOME[1]]; });
  assert.doesNotMatch(await asked(p), /gps/, 'at rest');
  await p.pass(12 * MIN); await p.do('tick'); await p.pass(1000);
  assert.ok(metres(told(net).at(-1), there) < 15, `${Math.round(metres(told(net).at(-1), there))} m from the new spot`);
  assert.ok(metres(anna.sees(nikos).loc, there) < 20);
});

test('no satellites for minutes, and wifi says elsewhere: then wifi is believed again', need, async () => {
  const { net, p } = await pocket();
  await p.walk(5 * MIN, drift);
  await p.pass(3 * MIN);
  const start = clock(), n = net.sent.length;
  await p.do('stir');
  for (let i = 0; i < 11; i++) { await wifi(p, step(900 + i, 400 - i)); await p.pass(30e3); }    // underground, and out again somewhere else
  const far = positions(net, n).filter((s) => metres([s.body].flat().at(-1), step(905, 395)) < 30);
  assert.ok(far.length, 'the group hears about it');
  assert.ok(far[0].at - start >= 75e3, 'but not before satellites have had their chance');
  assert.ok(far[0].at - start <= 2.5 * MIN, `after ${Math.round((far[0].at - start) / 1000)} s`);
});

test('21. the phone\'s clock is set back two hours: it goes on reporting', need, async () => {
  const { net, p } = await pocket();
  await p.walk(3 * MIN, (s) => [...step(s * 1.3, 0), 1.3]);
  await p.do(`clock ${-2 * HOUR}`);
  const n = net.sent.length;
  await p.walk(5 * MIN, (s) => [...step(234 + s * 1.3, 0), 1.3]);
  assert.ok(told(net, n).length >= 5, `${told(net, n).length} positions in five minutes`);
});

// ───────────── a phone in a drawer: the processor sleeps, and only what holds it awake gets anything done ─────────────

const rings = (p, from) => p.seen(/^NOTIFY sos-/, from).length > 0;

test('asleep: the line dies without a word, again and again. A quarter of an hour later the phone can be reached again', need, async () => {
  const { anna, nikos, net, p } = await pocket();
  await p.walk(5 * MIN, () => HOME);
  await p.do('doze on');
  await p.pass(30 * MIN);
  net.swallow();
  await p.pass(26 * MIN);
  const n = p.mark();
  await anna.say('sos', { on: true });
  await p.pass(30e3, 5e3);
  assert.ok(rings(p, n), 'an SOS does not get to a phone that has been asleep for an hour');
  await anna.say('sos', { on: false });
  for (let i = 0; i < 6; i++) { net.swallow(); await p.pass(26 * MIN); const from = p.mark(); await anna.say('nudge', { to: nikos.id }); await p.pass(20e3, 5e3); assert.ok(p.seen(/^NOTIFY nudge-/, from).length, `the ${i + 1}. time it stays dead`); }
  assert.ok(clock() - anna.sees(nikos).loc.ts < 14 * MIN, 'and friends see that it is still there');
});

test('asleep: the server restarts, and the first tries to come back fail', need, async () => {
  const { anna, net, p } = await pocket();
  await p.walk(5 * MIN, () => HOME);
  await p.do('doze on');
  await p.pass(20 * MIN);
  net.cut();
  await p.pass(12e3, 2e3);
  net.mend();
  await p.pass(MIN, 5e3);
  const n = p.mark();
  await anna.say('sos', { on: true });
  await p.pass(20e3, 5e3);
  assert.ok(rings(p, n), 'a line that was cut is back within a minute, without waiting for the next alarm');
});

test('asleep: as long as a friend looks, it says every few seconds that it is still there', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.walk(5 * MIN, () => HOME);
  await p.do('doze on');
  await p.pass(30 * MIN);
  await anna.say('look');
  await p.pass(30e3, 5e3);
  let oldest = 0;
  for (let i = 0; i < 48; i++) {
    if (i % 8 === 0) await anna.say('look');
    await p.pass(5e3, 5e3);
    oldest = Math.max(oldest, clock() - anna.sees(nikos).loc.ts);
  }
  assert.ok(oldest < 25e3, `on the open map the position gets up to ${Math.round(oldest / 1000)} s old`);
  await p.pass(20 * MIN);
  assert.equal(await p.ask('awake', /^AWAKE/), 'AWAKE false', 'and then it may sleep again');
});

test('the phone changes networks: the line is looked at right away, not in twelve minutes', need, async () => {
  const { anna, net, p } = await pocket();
  await p.walk(5 * MIN, () => HOME);
  await p.do('doze on');
  await p.pass(13 * MIN);
  net.swallow();
  await p.do('net');
  await p.pass(40e3, 5e3);
  const n = p.mark();
  await anna.say('sos', { on: true });
  await p.pass(20e3, 5e3);
  assert.ok(rings(p, n));
});

test('the server has no line from a phone that sends positions: it hears so, and opens one', need, async () => {
  const { anna, net, p } = await pocket();
  await p.walk(MIN, (s) => [HOME[0] + s * 1.2e-4, HOME[1], 13]);
  net.lose();
  await p.walk(2 * MIN, (s) => [HOME[0] + 0.0072 + s * 1.2e-4, HOME[1], 13]);
  const n = p.mark();
  await anna.say('sos', { on: true });
  await p.pass(10e3, 5e3);
  assert.ok(rings(p, n), 'it only has to look at the answer');
});

test('Android has stopped the app and does not let it start again: it keeps trying, and says so once', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.walk(5 * MIN, () => HOME);
  await p.off();
  await p.on();
  await p.do('refuse on');
  await p.do('tick');
  await p.pass(40 * MIN);
  assert.ok(p.seen(/^REFUSED/).length >= 4, `tried ${p.seen(/^REFUSED/).length} time(s) in 40 minutes`);
  assert.equal(new Set(p.seen(/^NOTIFY null .*σταμάτησε/)).size, 1, 'whoever carries it can see that it has stopped');
  await p.do('refuse off');
  await p.pass(13 * MIN);
  await p.hears();
  assert.ok(!(await p.ask('shade', /σταμάτησε/)), 'that is over now');
  assert.ok(clock() - anna.sees(nikos).loc.ts < 70 * MIN);
});

test('only "while the app is open" is allowed: Parea can\'t come back by itself, and says so', need, async () => {
  const { p } = await pocket();
  await p.off();
  await p.on();
  await p.do('deny android.permission.ACCESS_BACKGROUND_LOCATION');
  await p.do('tick');
  assert.ok(p.seen(/^NOTIFY null .*σταμάτησε/).length);
  await p.do('boot');
  assert.ok(!p.seen(/^START/).length || !p.seen(/CRASH/).length);
});

test('the alarm is lost: Android\'s own list of jobs brings it back', need, async () => {
  const { net, p } = await pocket();
  await p.walk(5 * MIN, () => HOME);
  await p.do('lose');
  const n = net.signs.length;
  await p.pass(30 * MIN);
  assert.equal(net.signs.length, n, 'nothing left that wakes it up');
  await p.do('job');
  await p.pass(30 * MIN);
  assert.ok(net.signs.length >= n + 3);
  const m = p.mark();
  await p.do('job');
  assert.equal(p.seen(/^ALARM/, m).length, 0, 'while all is well it changes nothing');
  await p.do('end');
  assert.equal(await p.ask('job', /JOB/), 'NOJOB', 'nothing is shared any more: nothing comes by');
});

test('swiped away from the list of open apps: it looks right away whether it is still running', need, async () => {
  const { net, p } = await pocket();
  await p.pass(2 * MIN);
  const n = net.signs.length;
  await p.do('swipe');
  await p.pass(10e3, 5e3);
  assert.equal(net.signs.length, n + 1);
});

test('refresh is pressed while the phone can\'t be reached: it answers as soon as it is back', need, async () => {
  const { anna, nikos, net, p } = await pocket();
  await p.walk(8 * MIN, () => HOME);
  await p.do('doze on');
  await p.pass(20 * MIN);
  net.swallow();
  const from = clock();
  await anna.say('fix', { of: nikos.id });
  await p.pass(14 * MIN);
  assert.ok(anna.sees(nikos).loc.ts > from);
});

test('refresh, indoors, where not a single position can be had: it has not been moved, so it is still there, and that is an answer', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.walk(8 * MIN, () => HOME);
  await p.do('doze on');
  await p.pass(30 * MIN);
  let from = clock();
  await anna.say('fix', { of: nikos.id });
  await p.pass(12e3, 2e3);
  assert.ok(anna.sees(nikos).loc.ts > from, 'answered within twelve seconds');
  await p.pass(10 * MIN);
  assert.equal(anna.sees(nikos).lost, null, 'looking and finding nothing doesn\'t mean that it has lost its way');
  await p.do('stir');                                                      // but now somebody has taken it along
  from = clock();
  await anna.say('fix', { of: nikos.id });
  await p.pass(5 * MIN);
  assert.ok(anna.sees(nikos).loc.ts <= from, 'and then it does not know');
  assert.equal(anna.sees(nikos).lost, 'signal');
});

test('the battery saver hides the position while the screen is off: friends hear that, and not "no signal"', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.walk(8 * MIN, () => HOME);
  await p.do('saver 2');
  await p.do('stir');
  await p.pass(10 * MIN);
  assert.equal(anna.sees(nikos).lost, 'saver');
  assert.match((await p.ask('shade', /^SHADE null:1/)), /[Εε]ξοικονόμηση/);
  await p.do('saver 3');                                                   // this kind does nothing to an app like ours
  await p.do('stir');
  await p.pass(10 * MIN);
  assert.equal(anna.sees(nikos).lost, 'signal');
});

test('no satellites at all, in a bag on the bus: after two or three minutes friends see it go along, and then where it got off', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.walk(8 * MIN, () => HOME);
  await p.pass(30 * MIN);
  await p.do('doze on');
  await p.do('stir');
  const wrong = (lat) => (anna.sees(nikos).loc.lat - lat) * 110540, seen = [];
  for (let t = 0; t < 900; t += 20) {                                      // 40 km/h for a quarter of an hour, and wifi says roughly where
    const lat = HOME[0] + 11 * t / 110540;
    await p.do(`at ${(lat + (t % 60 ? 3e-4 : -4e-4)).toFixed(6)} ${HOME[1]} ${40 + t % 50} -1 fused`);
    await p.pass(20e3, 10e3);
    seen.push([t, Math.round(Math.abs(wrong(lat)))]);
  }
  assert.ok(seen.filter(([t]) => t >= 200).every(([, m]) => m < 900), JSON.stringify(seen));
  for (let t = 0; t < 1200; t += 60) { await p.do(`at ${(HOME[0] + 9900 / 110540 + (t % 120 ? 1e-4 : -1e-4)).toFixed(6)} ${HOME[1]} 40 -1 fused`); await p.pass(MIN); }
  assert.ok(Math.abs(wrong(HOME[0] + 9900 / 110540)) < 60, `${Math.round(wrong(HOME[0] + 9900 / 110540))} m from where it is`);
  assert.equal(anna.sees(nikos).loc.mv, null);
});

test('the motion sensor has slept through it, and the owner opens the app somewhere else: friends see where that is', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.walk(8 * MIN, () => HOME);
  await p.do('doze on');
  await p.pass(40 * MIN);
  const there = [HOME[0] + 0.01, HOME[1]];
  await p.do('doze off');
  await p.do('open');
  assert.match(await p.ask('asked', /^ASKED/), /gps=1000/, 'it asks satellites, every second');
  await p.walk(90e3, () => there, { every: 2e3 });
  assert.ok(Math.abs(anna.sees(nikos).loc.lat - there[0]) < 3e-4, 'a minute and a half later friends know');
  await p.do('shut');
  await p.walk(6 * MIN, () => there);
  assert.doesNotMatch(await p.ask('asked', /^ASKED/), /gps/, 'and then satellites are off again');
});

test('Parea is opened after Android had stopped it: it goes on', need, async () => {
  const { p } = await pocket();
  await p.off();
  await p.on();
  await p.do('open');
  await p.hears();
});

test('24. paused where there is no signal, and Parea is closed or even the phone restarted: friends hear it as soon as there is a signal', need, async () => {
  const { anna, nikos, net, p } = await pocket(), url = net.base + nikos.url;
  await p.walk(5 * MIN, () => HOME);
  net.cut();
  await p.walk(3 * MIN, (s) => [HOME[0] + s * 1e-4, HOME[1], 11]);          // these wait on the phone
  const chosen = clock();
  await p.do(`modes ${url}\\tpaused\\t0\\tprecise\\t${chosen}\\tpaused\\t0`);
  await p.pass(40 * MIN);
  await p.off(); await p.on(); await p.do('boot');
  await p.pass(5 * MIN);
  assert.equal(anna.sees(nikos).mode, 'precise', 'they can\'t know yet');
  const n = net.sent.length;
  net.mend();
  await p.do('net');
  await p.pass(MIN, 5e3);
  assert.deepEqual([anna.sees(nikos).mode, anna.sees(nikos).loc], ['paused', null]);
  const told = () => net.sent.slice(n).map((s) => s.body).filter((b) => b?._type === 'mode');
  assert.equal(told().length, 1);
  assert.ok(Math.abs(told()[0].age - 45 * 60) < 120, `chosen ${Math.round(told()[0].age / 60)} minutes ago`);
  await p.pass(30 * MIN);
  await p.off(); await p.on(); await p.do('boot'); await p.pass(15 * MIN);
  assert.equal(told().length, 1, 'said once');
});

test('27. an app that makes the position up is running: friends hear so, and see the last real one, in an SOS too', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.walk(8 * MIN, () => HOME);
  const last = clock();
  for (let i = 0; i < 30; i++) { await p.do('mock 48.85 2.35 5 0 gps'); await p.pass(10e3, 10e3); }
  let seen = anna.sees(nikos);
  assert.deepEqual([seen.lost, Math.round(seen.loc.lat * 100) / 100], ['mock', 39.36]);
  assert.ok(seen.loc.ts <= last);
  assert.match(await p.ask('shade', /^SHADE null:1/), /ψεύτικη/, 'and whoever carries it reads why');
  await p.do('widget'); await p.do('tap 3');
  for (let i = 0; i < 12; i++) { await p.do('mock 48.85 2.35 5 0 gps'); await p.pass(10e3, 10e3); }
  seen = anna.sees(nikos);
  assert.ok(seen.sos);
  assert.ok(Math.abs(seen.loc.lat - 39.36) < 0.01, `an SOS from ${seen.loc.lat}`);
  await p.walk(MIN, () => [39.37, 22.94, 0]);                               // the other app is closed
  assert.equal(anna.sees(nikos).lost, null);
  assert.ok(Math.abs(anna.sees(nikos).loc.lat - 39.37) < 1e-3);
});

// ───────────── the phone and the server together: nobody stays behind on the map ─────────────

const sat = (d, x = 0, y = 0, spd = 0) => ({ ...spot(x + d.bell(3), y + d.bell(3)), acc: 8, spd }), air = (d, x = 0, y = 0, acc = 20) => ({ ...spot(x + d.bell(5), y + d.bell(5)), acc });
/** Lets Anna look at the map all the time, or not at all, and tells when she sees Nikos at that spot. */
function watch(anna, nikos, looks, where, near = 60) {
  const start = clock(), r = { at: null, lies: 0, oldest: 0 };
  let last = 0;
  r.each = async (t) => {
    if (looks && t % 30 === 0) await anna.say('look');
    const { loc } = anna.sees(nikos);
    if (loc.ts !== last && loc.ts > start + 90e3 && dist(loc, where) > near) r.lies++;   // the old spot, with a new time
    last = loc.ts;
    if (r.at === null && dist(loc, where) <= near) { r.at = (clock() - start) / MIN; return false; }
    return true;
  };
  return r;
}

for (const looks of [true, false]) for (const every of [10, 20, 30, 60]) for (const [how, v] of [['on foot', 1.3], ['by car', 12]]) {
  test(`satellites every ${every} seconds, ${how}, ${looks ? 'a friend looks' : 'nobody looks'}: they are seen to go along`, need, async () => {
    const { anna, nikos, p } = await pocket(), d = dice(every);
    await p.live(5 * MIN, { gps: () => sat(d) });
    await p.do('stir');
    let far = 0, n = 0, last = -99;
    await p.live(12 * MIN, {
      gps: (t) => (t - last >= every ? sat(d, (last = t) * v, 0, v) : null),
      each: async (t) => {
        if (looks && t % 30 === 0) await anna.say('look');
        if (t % 120 === 0) await p.do('stir');
        if (t < 3 * Math.max(every, 20) + 30) return;                      // until it is certain that they have left
        n++;
        if (dist(anna.sees(nikos).loc, spot(t * v, 0)) > 60 + v * (every + 30)) far++;
      },
    });
    assert.ok(far <= n * 0.02, `left behind for ${far} of ${n} seconds`);
  });
}

for (const looks of [true, false]) {
  test(`taken 1.5 km away without the motion sensor noticing, and only wifi there; ${looks ? 'a friend looks: seen within three minutes' : 'nobody looks: within a quarter of an hour'}`, need, async () => {
    const { anna, nikos, p } = await pocket(), d = dice(5), there = spot(1500, 0);
    await p.live(10 * MIN, { gps: () => sat(d), wifi: () => air(d) });
    await p.do('pose 6 7 2');                                              // it lies differently now
    const seen = watch(anna, nikos, looks, there);
    await p.live((looks ? 6 : 40) * MIN, { wifi: () => air(d, 1500), each: seen.each });
    assert.ok(seen.at !== null && seen.at <= (looks ? 3 : 15), seen.at === null ? 'never seen there' : `after ${seen.at.toFixed(1)} min`);
    assert.equal(seen.lies, 0, 'told that it is still at the old spot, with a new time');
  });

  test(`Android had stopped the app, and it comes back 1.5 km away with only wifi; ${looks ? 'a friend looks' : 'nobody looks'}: seen within three minutes`, need, async () => {
    const { anna, nikos, p } = await pocket(), d = dice(6), there = spot(1500, 0);
    await p.live(10 * MIN, { gps: () => sat(d), wifi: () => air(d) });
    await p.again(20 * MIN);
    await p.do('pose 6 7 2');
    await p.hears();
    const seen = watch(anna, nikos, looks, there);
    await p.live(10 * MIN, { wifi: () => air(d, 1500), each: seen.each });
    assert.ok(seen.at !== null && seen.at <= 3, seen.at === null ? 'never seen there' : `after ${seen.at.toFixed(1)} min`);
    assert.equal(seen.lies, 0);
  });
}

for (const looks of [true, false]) {
  test(`from one table to another 1.5 km away, flat on both, without the motion sensor noticing, and only wifi there; ${looks ? 'a friend looks: seen within three minutes' : 'nobody looks: within a quarter of an hour'}`, need, async () => {
    const { anna, nikos, p } = await pocket(), d = dice(15), there = spot(1500, 0);
    await p.live(10 * MIN, { gps: () => sat(d), wifi: () => air(d) });
    await p.do('compass -8 21 -39');                                      // it points somewhere else now, and that is all there is to feel
    const seen = watch(anna, nikos, looks, there);
    await p.live((looks ? 6 : 40) * MIN, { wifi: () => air(d, 1500), each: seen.each });
    assert.ok(seen.at !== null && seen.at <= (looks ? 3 : 15), seen.at === null ? 'never seen there' : `after ${seen.at.toFixed(1)} min`);
    assert.equal(seen.lies, 0);
  });
}

for (const m of [60, 100, 1500]) for (const long of [true, false]) test(`${m} m further it lies exactly as before, so that nothing can be felt, and nobody looks: exact wifi is a reason to ask satellites, within a quarter of an hour, ${long ? 'after an hour' : 'after ten minutes'} at home`, need, async () => {
  const { anna, nikos, p } = await pocket(), d = dice(m + 1), there = spot(m, 0);
  await p.live(10 * MIN, { gps: () => sat(d), wifi: () => air(d) });
  if (long) await p.live(HOUR, { wifi: () => air(d) });
  const seen = watch(anna, nikos, false, there, 25);
  await p.live(40 * MIN, { gps: () => sat(d, m), wifi: () => air(d, m), each: seen.each });
  assert.ok(seen.at !== null && seen.at <= 15, seen.at === null ? 'never seen there' : `after ${seen.at.toFixed(1)} min`);
});

test('1.5 km further it lies exactly as before, so that nothing can be felt, and there is only wifi: whoever opens the map sees it there within five minutes', need, async () => {
  const { anna, nikos, p } = await pocket(), d = dice(31), there = spot(1500, 0);
  await p.live(10 * MIN, { gps: () => sat(d), wifi: () => air(d) });
  await p.live(30 * MIN, { wifi: () => air(d) });
  await p.live(25 * MIN, { wifi: () => air(d, 1500) });                      // nobody looks, and it takes the word of its sensors for it
  const seen = watch(anna, nikos, true, there);
  await p.live(10 * MIN, { wifi: () => air(d, 1500), each: seen.each });
  assert.ok(seen.at !== null && seen.at <= 5, seen.at === null ? 'never seen there' : `after ${seen.at.toFixed(1)} min`);
});

for (const [what, how] of [['has no compass', 'absent'], ['has a compass that never answers', 'none']]) test(`a phone that ${what}: it is not waited for, and everything else goes on as ever`, need, async () => {
  const { anna, nikos, p } = await pocket({ first: `compass ${how}` }), d = dice(21), there = spot(1500, 0);
  await p.live(10 * MIN, { gps: () => sat(d), wifi: () => air(d) });
  await p.live(HOUR, { step: 5, wifi: () => air(d) });
  assert.ok(p.seen(/^NORTH/).length <= 3, `asked ${p.seen(/^NORTH/).length} times`);
  await p.do('pose 6 7 2');
  const seen = watch(anna, nikos, false, there);
  await p.live(20 * MIN, { wifi: () => air(d, 1500), each: seen.each });
  assert.ok(seen.at !== null && seen.at <= 15 && seen.lies === 0, `after ${seen.at} min, ${seen.lies} lies`);
});

for (const m of [60, 85, 115]) for (const looks of [true, false]) {
  test(`carried ${m} m further without the motion sensor noticing, ${looks ? 'a friend looks' : 'nobody looks'}: satellites get to say where it is`, need, async () => {
    const { anna, nikos, p } = await pocket(), d = dice(m), there = spot(m, 0);
    await p.live(10 * MIN, { gps: () => sat(d), wifi: () => air(d) });
    await p.do('pose 0 9.7 1');
    const seen = watch(anna, nikos, looks, there, 25);
    await p.live((looks ? 5 : 40) * MIN, { gps: () => sat(d, m), wifi: () => air(d, m), each: seen.each });
    assert.ok(seen.at !== null && seen.at <= (looks ? 3 : 15), seen.at === null ? 'never seen there' : `after ${seen.at.toFixed(1)} min`);
    assert.equal(seen.lies, 0);
  });
}

test('lying on the table for three hours while wifi names wrong streets all the time: one short look for each, and friends see it at home, now', need, async () => {
  const { anna, nikos, p } = await pocket(), d = dice(8), GHOSTS = [[310, 120], [-240, 260], [1400, -300]];
  let story = [0, 0], until = 0;
  await p.live(8 * MIN, { gps: () => sat(d), wifi: () => air(d) });
  let far = 0, old = 0;
  const on = await p.live(3 * HOUR, {
    step: 5,
    wifi: (t) => { if (t >= until) { story = d.next() < 0.5 ? [0, 0] : d.one(GHOSTS); until = t + d.between(5, 1500); } return air(d, ...story); },
    each: (t) => { const { loc } = anna.sees(nikos); if (dist(loc, spot(0, 0)) > 25) far += 5; if (t > 900 && clock() - loc.ts > 15 * MIN) old += 5; },
  });
  assert.deepEqual([far, old], [0, 0]);
  assert.ok(on <= GHOSTS.length * 85, `GPS was on for ${on} s, although nothing had moved the phone`);
});

for (const router of [true, false]) test(`picked up and put down all evening, indoors, and wifi lies now and then, ${router ? 'connected to a router at home' : 'on mobile data'}: at home, and no news`, need, async () => {
  const { anna, nikos, p } = await pocket(), d = dice(9), GHOSTS = [[310, 120], [-240, 260], [900, -300]];
  if (router) await p.do('wifi on');
  await anna.say('place', { name: 'Σπίτι', icon: 'home', lat: spot(0, 0).lat, lon: spot(0, 0).lon, r: 60 });
  let story = [0, 0], until = 0;
  await p.live(8 * MIN, { gps: () => sat(d), wifi: () => air(d) });
  await p.live(HOUR, { wifi: () => air(d) });
  const n = anna.log.length;
  let far = 0;
  await p.live(3 * HOUR, {
    step: 5,
    wifi: (t) => { if (t >= until) { story = d.next() < 0.75 ? [0, 0] : d.one(GHOSTS); until = t + d.between(20, 170); } return air(d, ...story, 25); },
    each: async (t) => {
      if (t % 1200 === 600) await p.do(`pose ${d.between(-9, 9).toFixed(1)} ${d.between(-9, 9).toFixed(1)} 3`);
      if (t % 2400 === 1200) await p.do('stir');
      if (t % 60 === 0 && t % 7200 < 3600) await anna.say('look');
      if (dist(anna.sees(nikos).loc, spot(0, 0)) > 60) far += 5;
    },
  });
  assert.ok(far <= (router ? 0 : 0.03) * 3 * 3600, `away from home for ${far} s`);   // the first time it can't know that this is a lie
  assert.deepEqual(anna.log.slice(n).filter((m) => m.t === 'event').map((m) => m.e.type), []);
});

// ───────────── how often it says that it is there, and that this costs nothing ─────────────

const gaps = (net, from, to = clock()) => { const l = [from, ...net.signs.filter((t) => t >= from && t <= to), to]; return l.slice(1).map((t, i) => t - l[i]); };
const written = (cloud) => [...cloud.objects.values()].reduce((n, o) => n + o.ctx.rows.written, 0);

test('on the charger all night with the screen off: a sign of life every minute, no GPS, and hardly a row written', need, async () => {
  const { cloud, anna, nikos, net, p } = await pocket(), d = dice(3);
  await p.live(8 * MIN, { gps: () => sat(d), wifi: () => air(d) });
  await p.do('charger on');
  await p.do('doze on');
  await p.pass(3 * MIN);
  const from = clock(), n = written(cloud);
  await p.pass(4 * HOUR);
  assert.ok(Math.max(...gaps(net, from)) <= 75e3, `up to ${Math.round(Math.max(...gaps(net, from)) / 1000)} s apart`);
  assert.doesNotMatch(await asked(p), /gps/);
  assert.ok(written(cloud) - n <= 4 * 5 * 2 + 4, `${written(cloud) - n} rows in four hours`);
  await anna.say('look');
  assert.ok(clock() - new Map(anna.last('alive').list).get(nikos.id) < 75e3);
  await p.do('charger off');
  await p.pass(5 * MIN);
  const off = clock(), m = net.signs.length;
  await p.pass(HOUR);
  assert.ok(net.signs.length - m <= 6, `${net.signs.length - m} in an hour without the charger: every 12 minutes, or it would cost battery`);
  assert.ok(Math.max(...gaps(net, off)) < 14 * MIN);
  assert.equal(await p.ask('awake', /^AWAKE/), 'AWAKE false');
});

test('in somebody\'s hand: a sign of life every minute', need, async () => {
  const { net, p } = await pocket(), d = dice(3);
  await p.live(8 * MIN, { gps: () => sat(d), wifi: () => air(d) });
  await p.do('display on');
  const from = clock();
  await p.pass(30 * MIN);
  assert.ok(Math.max(...gaps(net, from)) <= 75e3, `up to ${Math.round(Math.max(...gaps(net, from)) / 1000)} s apart`);
});

test('a night on the table, without the charger, and wifi that names wrong streets half of the time: never older than a quarter of an hour, and one short look for each of them', need, async () => {
  const { anna, nikos, p } = await pocket(), d = dice(12);
  let story = [0, 0], until = 0, old = 0, far = 0;
  await p.live(8 * MIN, { gps: () => sat(d), wifi: () => air(d) });
  await p.do('doze on');
  const on = await p.live(8 * HOUR, {
    step: 20,
    wifi: (t) => { if (t >= until) { story = d.next() < 0.5 ? [0, 0] : d.one([[310, 120], [-240, 260], [1400, -300]]); until = t + d.between(60, 2400); } return air(d, ...story); },
    each: (t) => { const { loc, ts = loc.ts } = anna.sees(nikos); if (t > 900 && clock() - ts > 15 * MIN) old += 20; if (dist(loc, spot(0, 0)) > 25) far += 20; },
  });
  assert.deepEqual([old, far], [0, 0]);
  assert.ok(on <= 2 * 3 * 100, `GPS was on for ${on} s in eight hours`);     // a wrong place is remembered for six
});

test('a night on the table where wifi tells no lies: no GPS at all', need, async () => {
  const { anna, nikos, p } = await pocket(), d = dice(14);
  let old = 0;
  await p.live(8 * MIN, { gps: () => sat(d), wifi: () => air(d) });
  await p.do('doze on');
  const on = await p.live(8 * HOUR, { step: 20, wifi: () => air(d), each: (t) => { if (t > 900 && clock() - anna.sees(nikos).loc.ts > 15 * MIN) old += 20; } });
  assert.deepEqual([old, on], [0, 0]);
});

test('an update of the app: it goes on by itself, and knows where it was', need, async () => {
  const { anna, nikos, p } = await pocket(), d = dice(2);
  await p.live(8 * MIN, { gps: () => sat(d), wifi: () => air(d) });
  await p.off(); await p.cloud.pass(40e3); p.asked = undefined; await p.on();
  await p.do('updated');
  await p.hears();
  await p.pass(1000);
  await wifi(p, [spot(18, -12).lat, spot(18, -12).lon], 24);
  await p.pass(4000);
  assert.ok(dist(anna.sees(nikos).loc, spot(0, 0)) < 8 && clock() - anna.sees(nikos).loc.ts < 10e3, 'one word from wifi is enough: it is where satellites had measured it');
});

test('Android had stopped it for hours: whoever carries the phone can read from when to when. Not after a restart, and not when they had switched it off', need, async () => {
  const { nikos, p } = await pocket(), gap = async () => +(await p.ask('gap', /^GAP/)).split(' ')[1] / MIN;
  await p.pass(30 * MIN);
  await p.off(); await p.cloud.pass(3 * HOUR); await p.on();
  await p.do('boot'); await p.hears(); await p.pass(1000);
  assert.equal(await gap(), 0, 'the phone itself was off');
  await p.pass(30 * MIN);
  await p.off(); await p.cloud.pass(MIN); await p.on();
  await p.do(`pass ${4 * HOUR}`); await p.cloud.pass(4 * HOUR);            // the phone is on, but Android lets nothing of the app run
  await p.do('tick'); await p.hears(); await p.pass(1000);
  assert.ok(Math.abs(await gap() - 4 * 60) < 15, `${await gap()} min`);
  await p.do('end');
  await p.pass(3 * HOUR);
  const was = await gap();
  await p.share({ url: nikos.url });
  await p.pass(1000);
  assert.equal(await gap(), was, 'they had switched it off themselves');
});

test('switched off by its owner, or because they are out of the group: where the phone stood is forgotten, and later there is no talk of a gap', need, async () => {
  const { cloud, nikos, p } = await pocket(), base = async () => (await p.ask('base', /^BASE/)).split(' ')[1], gap = async () => +(await p.ask('gap', /^GAP/)).split(' ')[1], d = dice(7);
  const home = async () => { await p.live(8 * MIN, { gps: () => sat(d), wifi: () => air(d) }); await p.do('tick'); await p.pass(2000); };
  await home();
  assert.equal(await base(), 'kept', 'so that it knows its way after a restart');
  await p.do('end'); await p.pass(1000);
  assert.equal(await base(), 'none', 'switched off');
  await nikos.open(); await nikos.link(); await nikos.close();
  await p.share({ url: nikos.url }); await p.hears(); await home();
  assert.equal(await base(), 'kept');
  await nikos.open(); await nikos.say('ot', { on: false });                // the link is worth nothing any more
  for (let i = 0; i < 40 && await base() !== 'none'; i++) await p.pass(MIN);
  assert.equal(await base(), 'none', 'out of the group');
  await p.pass(3 * HOUR);
  await nikos.link(); await p.share({ url: nikos.url }); await p.pass(1000);
  assert.equal(await gap(), 0, 'three hours later they are in again: nobody had stopped anything');
});

for (const [how, v] of [['on foot', 1.2], ['by car', 12]]) test(`${how} with nobody looking: never silent for more than 30 seconds, and with a friend looking a position every one to three`, need, async () => {
  const { anna, net, p } = await pocket(), d = dice(5), longest = (from) => { const l = positions(net, from).map((s) => s.at); return Math.max(...l.slice(1).map((t, i) => t - l[i])) / 1000; };
  await p.live(5 * MIN, { gps: () => sat(d) });
  await p.do('stir');
  await p.live(2 * MIN, { gps: (t) => sat(d, t * v, 0, v) });
  const n = net.sent.length;
  await p.live(6 * MIN, { gps: (t) => sat(d, (120 + t) * v, 0, v) });
  assert.ok(longest(n) <= 30, `up to ${longest(n)} s`);
  await anna.say('look');
  await p.live(20e3, { gps: (t) => sat(d, (480 + t) * v, 0, v) });
  const m = net.sent.length;
  await p.live(MIN, { gps: (t) => sat(d, (500 + t) * v, 0, v), each: async (t) => { if (t === 20) await anna.say('look'); } });
  assert.ok(longest(m) <= 3, `up to ${longest(m)} s with somebody looking`);
});

// ───────────── friends: messages, a lost phone ─────────────

test('messages: one notice for each conversation with all that is new in it, and an answer from the notice itself', need, async () => {
  const { anna, nikos, p, net } = await pocket();
  await anna.say('chat', { text: 'Πού είσαι;', to: nikos.id });
  await anna.say('chat', { text: 'Πάμε για καφέ;' });
  await anna.say('chat', { text: 'Άκου', to: nikos.id });
  await p.pass(3000);
  const mine = `chat-${anna.id}`, l = p.seen(/^NOTIFY chat-/);
  assert.equal(l.length, 3);
  assert.match(l[0], /\] Άννα \| Πού είσαι; <Απάντηση>/); assert.match(l[1], /\] Παρέα \| Άννα: Πάμε για καφέ;/);
  assert.match(l[2], /LINES Πού είσαι; \/ Άκου/, 'the second one doesn\'t hide the first');
  await p.do(`reply ${mine}:2|Έρχομαι`);
  await p.pass(2000);
  const got = anna.log.filter((d) => d.t === 'chat' && d.e.mid === nikos.id).map((d) => [d.e.text, d.e.to]);
  assert.deepEqual(got, [['Έρχομαι', anna.id]], 'only to her');
  assert.match(p.seen(/^NOTIFY chat-/).at(-1), /\[share\] Άννα \| Εσύ: Έρχομαι.*LINES Πού είσαι; \/ Άκου \/ Εσύ: Έρχομαι/, 'and without another sound');
  // To everybody, and without a signal.
  net.cut();
  await p.do(`reply chat-${anna.seat.gid}:2|Ναι!`);
  const when = clock();
  await p.pass(6 * MIN);
  net.mend();
  await p.pass(2 * MIN);
  const e = anna.log.filter((d) => d.t === 'chat').at(-1).e;
  assert.deepEqual([e.text, e.to], ['Ναι!', undefined]);
  assert.ok(Math.abs(e.ts - when) < 31e3, `with the time when it was written (the two clocks here go in steps of 30 s), not ${(e.ts - when) / 1000} s off`);
  await p.do(`read ${mine}`);
  assert.equal(p.seen(/^CANCEL chat-/).at(-1), `CANCEL ${mine}`, 'read in the app: the notice goes');
  await anna.say('chat', { text: 'κι άλλο', to: nikos.id });
  await p.pass(2000);
  assert.doesNotMatch(p.seen(/^NOTIFY chat-/).at(-1), /LINES/, 'and what has been read doesn\'t come back');
});

test('somebody looks for the phone: it rings at full volume, but not like an SOS, until it is found or for half a minute', need, async () => {
  const { anna, nikos, p } = await pocket();
  await p.do('volume 0');
  await anna.say('buzz', { to: nikos.id });
  await p.pass(1000);
  assert.deepEqual([p.seen(/^SOUND/), p.seen(/^SIREN/)], [['SOUND ring'], ['SIREN loop volume=15']]);
  assert.deepEqual([anna.last('buzzed').ok, anna.last('buzzed').why], [true, '']);
  await p.do(`press buzz-${anna.id}:2|Το βρήκα`);
  await p.pass(500);
  assert.equal(p.seen(/^SIREN/).at(-1), 'SIREN off');
  assert.equal(await p.ask('volume', /^VOLUME/), 'VOLUME 0');
  await p.pass(2 * MIN);
  let n = p.mark();
  await anna.say('buzz', { to: nikos.id });
  await p.pass(28e3, 1000); assert.ok(!p.seen(/^SIREN off/, n).length);
  await p.pass(5e3, 1000); assert.ok(p.seen(/^SIREN off/, n).length, 'nobody is there');
  await p.pass(2 * MIN);
  n = p.mark();
  await anna.say('buzz', { to: nikos.id });
  await p.pass(1000);
  await anna.say('sos', { on: true });
  await p.pass(1000);
  assert.equal(p.seen(/^SOUND/, n).at(-1), 'SOUND sos', 'an SOS matters more');
  await p.do(`press buzz-${anna.id}:2|Το βρήκα`); await anna.say('sos', { on: false });
  await p.pass(2 * MIN);
  await p.do('dnd on');
  n = p.mark();
  await anna.say('buzz', { to: nikos.id });
  await p.pass(1000);
  assert.deepEqual([p.seen(/^SIREN/, n), p.seen(/^NOTIFY buzz/, n).length], [[], 1]);
});

// ───────────── in a car ─────────────

/** A trip to the north: `legs` are [seconds, km/h at the end of them]. What satellites say about it, second by second. */
function trip(legs, start = HOME) {
  const v = [0], y = [0];
  for (const [secs, kmh] of legs) { const from = v.at(-1), to = kmh / 3.6; for (let i = 1; i <= secs; i++) { v.push(from + ((to - from) * i) / secs); y.push(y.at(-1) + (v.at(-1) + v.at(-2)) / 2); } }
  const d = dice(7), gps = (t) => { const i = Math.min(v.length - 1, Math.round(t)); return { lat: start[0] + y[i] / 110540, lon: start[1], acc: 6, spd: +Math.max(0, v[i] + (v[i] ? d.bell(0.15) : 0)).toFixed(2) }; };
  return { gps, secs: v.length - 1, km: y.at(-1) / 1000 };
}
const TOWN = [[14, 50], [60, 50], [15, 0], [25, 0], [13, 52], [80, 52]];
const wants = async (nikos) => { await nikos.open(); await nikos.say('me', { prefs: { drive: true } }); await nikos.close(); };
const report = async (anna, nikos) => { await anna.say('drives', { of: nikos.id }); return anna.last('drives')?.list; };

test('a drive: how far, how fast, hard braking and fast starts, told once it is over and not before', need, async () => {
  const { anna, nikos, net, p } = await pocket({ share: { drive: true } });
  await wants(nikos);
  await p.walk(3 * MIN, () => HOME, { every: 10e3 });
  await p.do('stir');
  // Through the town, two hard stops, one start like at a race, a stretch of motorway, and home.
  const r = trip([...TOWN, [4, 0], [20, 0], [6, 75], [60, 75], [5, 5], [10, 30], [30, 138], [95, 138], [30, 60], [60, 60], [14, 0]]);
  const n = net.sent.length;
  await p.live(r.secs * 1000, { gps: r.gps });
  assert.match(await asked(p), /gps=1000\b/, 'every second while it lasts');
  assert.ok(!net.sent.slice(n).some((s) => [s.body].flat().some((d) => d?._type === 'drive')), 'nothing while it lasts');
  await p.live(7 * MIN, { gps: () => ({ ...r.gps(r.secs), spd: 0 }) });
  const list = await report(anna, nikos);
  assert.equal(list?.length, 1, JSON.stringify(list));
  const [d] = list;
  assert.ok(Math.abs(d.km - r.km) < r.km * 0.05 + 0.1, `${d.km} km instead of ${r.km}`);
  assert.ok(Math.abs(d.top - 138) <= 2, `${d.top} km/h`);
  assert.deepEqual([d.brakes, d.jumps, d.hand], [2, 1, 0]);
  assert.ok(d.fast >= 90 && d.fast <= 110, `${d.fast} s over 130`);
  assert.ok(Math.abs(d.min - r.secs / 60) <= 1.5, `${d.min} min instead of ${(r.secs / 60).toFixed(1)}`);
  assert.doesNotMatch(await asked(p), /gps=1000\b/, 'and then the satellites get a rest');
});

test('who has not switched it on is not measured, and a bicycle is not a car', need, async () => {
  for (const [share, legs] of [[{}, [...TOWN, [10, 0]]], [{ drive: true }, [[10, 20], [90, 24], [90, 27], [60, 22], [8, 0]]]]) {
    const { anna, nikos, net, p } = await pocket({ share });
    await wants(nikos);
    await p.walk(2 * MIN, () => HOME, { every: 10e3 });
    await p.do('stir');
    const r = trip(legs);
    await p.live(r.secs * 1000, { gps: r.gps });
    await p.live(6 * MIN, { gps: () => ({ ...r.gps(r.secs), spd: 0 }) });
    assert.ok(!net.sent.some((s) => [s.body].flat().some((d) => d?._type === 'drive')), JSON.stringify(share));
    assert.deepEqual(await report(anna, nikos), []);
  }
});

test('the phone in the hand while driving is counted, and in a holder it isn\'t', need, async () => {
  const { anna, nikos, p } = await pocket({ share: { drive: true } });
  await wants(nikos);
  await p.walk(2 * MIN, () => HOME, { every: 10e3 });
  await p.do('stir'); await p.do('display on'); await p.do('unlock');
  const r = trip([[14, 50], [240, 50], [15, 0]]);
  await p.live(r.secs * 1000, { gps: r.gps, each: async (t) => { if (t === 100) await p.do('hold on'); if (t === 160) await p.do('hold off'); } });
  await p.live(6 * MIN, { gps: () => ({ ...r.gps(r.secs), spd: 0 }) });
  const [d] = await report(anna, nikos);
  assert.ok(d.hand >= 50 && d.hand <= 70, `${d.hand} s instead of 60`);
});

/** Drives at 60, and at second 70 the phone gets knocked with so many g. Then `after`. */
async function knock(g, after, { on = 'on' } = {}) {
  const all = await pocket(), { p } = all;
  await p.do(`crash ${on}`);
  await p.walk(2 * MIN, () => HOME, { every: 10e3 });
  await p.do('stir');
  const r = trip([[15, 60], [55, 60], ...after]);
  await p.live(r.secs * 1000, { gps: r.gps, each: async (t) => { if (t === 70) await p.do(`hit ${g * 9.81}`); } });
  return { ...all, r };
}

test('what may have been a crash: the phone asks, loudly and also on silent, and "I\'m OK" is the end of it', need, async () => {
  const { anna, nikos, p } = await knock(9, [[3, 0], [20, 0]]);
  assert.match(p.seen(/^NOTIFY mine/)[0] || '', /Είσαι καλά; SOS σε \d+….*FULLSCREEN/);
  assert.deepEqual([p.seen(/^SOUND/), p.seen(/^SIREN/)[0]], [['SOUND ring'], 'SIREN loop volume=15']);
  await p.do('full mine:3');
  assert.match(await p.ask('screen', /^SCREEN/), /Είσαι καλά.*Είμαι καλά/);
  await p.do('tap 2');
  await p.pass(3 * MIN);
  assert.equal(p.seen(/^SIREN/).at(-1), 'SIREN off');
  assert.ok(!anna.sees(nikos).sos, 'nobody else has heard of it');
});

test('nobody answers after a crash: an SOS that says what has happened', need, async () => {
  const { anna, nikos, p } = await knock(9, [[3, 0], [20, 0]]);
  await p.pass(15e3, 1000);
  assert.ok(!anna.sees(nikos).sos, 'half a minute is half a minute');
  await p.pass(20e3, 1000);
  assert.ok(anna.sees(nikos).sos);
  assert.equal(anna.sees(nikos).crash, 1);
  assert.equal(p.seen(/^SIREN/).at(-1), 'SIREN off');
});

test('no crash: a pothole, a phone that falls down on the way or at a red light, and whoever has not switched it on', need, async () => {
  for (const [g, after, o] of [[2.4, [[3, 0], [40, 0]]], [9, [[60, 60]]], [9, [[12, 0], [40, 0]]], [9, [[3, 0], [40, 0]], { on: 'off' }]]) {
    const { p } = await knock(g, after, o);
    await p.pass(20e3, 1000);
    assert.ok(!p.seen(/^NOTIFY mine/).length, `${g} g, ${JSON.stringify(after)} ${JSON.stringify(o)}`);
  }
});
