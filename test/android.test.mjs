// The Android app's own code, on a pretend phone, against the real server code: npm run test:android
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, clock, MIN, HOUR } from './cloud.mjs';
import { build, network, Phone } from './android/phone.mjs';

const HOME = [39.36, 22.94];
const classes = build();
const need = { skip: classes ? false : 'needs Java and the Android library, see test/android/build.sh', timeout: 180000 };
const open = [];
after(async () => { for (const x of open) { await x.p.bin(); x.net.close(); } });

/** Anna has the app open and looks; Nikos has an Android phone in his pocket that reports in the background. */
async function pocket(options = {}) {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), net = await network(cloud), p = new Phone(classes, cloud, net, options);
  await nikos.link();
  await nikos.close();
  open.push({ p, net });
  await p.on();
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
