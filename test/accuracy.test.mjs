// How near to the truth: on the way, between houses, and on the right street. All measured against pretend satellites that wander off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crew, Cloud, clock } from './cloud.mjs';
import { town, watch, xy } from './town.mjs';
import { dist } from '../public/geo.js';
import { steady } from '../public/steady.js';
import { around, choose } from '../public/roads.js';
import { spot } from './walks.mjs';

const CAR = { v: 11, gap: 90, cross: 160, side: 2 }, j = JSON.stringify;

test('on foot between streets 25 to 40 metres apart: closer to the truth than what was measured, and hardly ever on the wrong street', () => {
  for (const sky of [4, 7, 11]) for (const gap of [25, 40]) for (const every of [1, 3, 5, 10]) {
    const o = { sky, gap, every }, before = watch({ ...o, raw: true }), now = watch(o), say = `±${sky} m, ${gap} m apart, every ${every} s: ${j(before)} → ${j(now)}`;
    assert.ok(now.err <= before.err * (every < 10 ? 0.82 : 0.93), `how far off, ${say}`);
    assert.ok(now.side <= before.side * 0.85, `off to the side, ${say}`);
    assert.ok(now.wrong <= before.wrong * 0.4 && now.sure <= before.wrong * 0.25, `the wrong street, ${say}`);
    assert.ok(now.hops <= 15 && now.hops < before.hops * 0.35, `how often the name changes in twenty minutes, ${say}`);
  }
});

test('round a corner they are not left behind, and no corner is cut', () => {
  for (const sky of [4, 7, 11]) for (const every of [1, 5]) {
    const o = { sky, every, blocks: 2 }, before = watch({ ...o, raw: true }), now = watch(o);
    assert.ok(now.late <= before.late + 0.6, `the ten seconds after a corner, ±${sky} m, every ${every} s: ${j(before)} → ${j(now)}`);
  }
  // Perfect satellites, and two corners: what is drawn goes along the same streets.
  const s = {}, shown = [];
  const path = [...Array(60).keys()].map((i) => [0, i * 1.4]).concat([...Array(40).keys()].map((i) => [1.4 * (i + 1), 59 * 1.4]), [...Array(60).keys()].map((i) => [40 * 1.4, (59 - i - 1) * 1.4])), t0 = clock();
  for (let i = 0; i < 6; i++) steady(s, { ...spot(0, 0), acc: 5, spd: 0, ts: t0 - (6 - i) * 5000 }, 'app');
  path.forEach(([x, y], i) => shown.push(xy(steady(s, { ...spot(x, y), acc: 5, spd: 1.4, hdg: i < 60 ? 0 : i < 100 ? 90 : 180, ts: t0 + i * 1000 }, 'app'))));
  for (let i = 15; i < path.length; i++) assert.ok(Math.hypot(shown[i][0] - path[i][0], shown[i][1] - path[i][1]) < 2.5, `second ${i}: ${path[i].map(Math.round)}, shown ${shown[i].map(Math.round)}`);
});

test('in a car: a calmer line where positions come every second, and never behind', () => {
  for (const every of [1, 5, 10, 20]) {
    const before = watch({ ...CAR, every, raw: true }), now = watch({ ...CAR, every }), say = `every ${every} s: ${j(before)} → ${j(now)}`;
    assert.ok(now.err <= before.err * (every === 1 ? 0.9 : 1.02), say);
    assert.ok(now.late <= before.late * (every === 1 ? 0.95 : 1.02), say);
    assert.ok(now.wrong < before.wrong * 0.9, say);
  }
});

test('one position every 1, 3 or 5 minutes, as an iPhone reports: shown as measured, not held back and not guessed', () => {
  for (const every of [60, 180, 300]) for (const how of [{}, CAR]) {
    let n = 0, held = 0;
    for (let seed = 1; seed <= 15; seed++) {
      const s = {};
      for (const q of town(seed, { ...how, sec: 3600 })) if (q.t % every === 0) {
        const r = steady(s, { ...q.fix }, 'rare'), d = dist(r, q.fix);
        if (q.t < 2 * every) continue;
        n++;
        if (d > Math.max(16, 1.2 * q.fix.acc)) { held++; assert.ok(!r.go, `every ${every} s, walk ${seed}, second ${q.t}: on the way, and ${Math.round(d)} m from what was measured`); }
      }
    }
    assert.ok(held <= 0.03 * n, `every ${every} s: ${held} of ${n} are not where they were measured`);
  }
});

test('phones that are not as good: heading off or late or missing, a speed that is too low or always zero', () => {
  const lag = (n) => (f, g, i) => ({ ...f, hdg: g[Math.max(0, i - n)].fix.hdg });
  const poor = { 'heading 8° off': (f) => ({ ...f, hdg: f.hdg === undefined ? f.hdg : (f.hdg + 8) % 360 }), 'heading 3 s late': lag(3), 'no heading': (f) => ({ ...f, hdg: undefined }), '15 % too slow': (f) => ({ ...f, spd: +(f.spd * 0.85).toFixed(1) }), 'zero below 1 m/s': (f) => ({ ...f, spd: f.spd < 1 ? 0 : f.spd }) };
  for (const [name, spoil] of Object.entries(poor)) for (const every of [1, 10]) {
    const before = watch({ every, raw: true, spoil }), now = watch({ every, spoil });
    assert.ok(now.err <= before.err * 1.16, `${name}, every ${every} s: ${j(before)} → ${j(now)}`);
    assert.ok(now.wrong < before.wrong * 0.75, `${name}, every ${every} s: ${j(before)} → ${j(now)}`);
  }
  // One that never tells a speed: it takes longer until it is sure that they are walking, but it goes along.
  for (const every of [1, 5, 10]) {
    const spoil = (f) => ({ ...f, spd: null, hdg: undefined }), before = watch({ every, raw: true, spoil }), now = watch({ every, spoil });
    assert.ok(now.err <= before.err * 2.2 && now.sure < before.wrong * 0.8, `no speed, every ${every} s: ${j(before)} → ${j(now)}`);
  }
});

test('an SOS shows what the satellites say, to the metre', () => {
  const g = town(3), s = {};
  let n = 0;
  for (const q of g) {
    s.hurry = q.t >= 300;
    const r = steady(s, { ...q.fix }, 'app');
    if (q.t < 300 || !r.go || q.fix.ts !== r.ts) continue;
    n++;
    assert.deepEqual([r.lat, r.lon], [q.fix.lat, q.fix.lon], `second ${q.t}`);
  }
  assert.ok(n > 500, `${n} positions on the way`);
});

test('all the way through the server: friends see the calmer line, and which way it goes', async () => {
  const g = town(5, { sec: 400, sky: 9 }), cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), t0 = clock() - g[0].fix.ts;
  await nikos.link(); await nikos.listen(4);
  let raw = 0, seen = 0, ways = 0, n = 0;
  for (const q of g) {
    const f = q.fix;
    await nikos.report({ _type: 'location', tst: (f.ts + t0) / 1000, lat: f.lat, lon: f.lon, acc: f.acc, vel: f.spd * 3.6, ...(f.hdg !== undefined && { cog: f.hdg }) });
    await cloud.pass(1000);
    const l = anna.sees(nikos)?.loc;
    if (q.t < 90 || !l) continue;
    const e = (p) => { const [x, y] = xy(p); return Math.hypot(x - q.x, y - q.y); };
    n++; raw += e(f); seen += e(l); if (l.hdg !== null) ways++;
  }
  assert.ok(seen < 0.85 * raw, `measured ${(raw / n).toFixed(1)} m off, shown ${(seen / n).toFixed(1)}`);
  assert.ok(ways > 0.8 * n, `a heading in ${ways} of ${n}`);
});

// ───────────── the name of the street ─────────────

/** Two streets that run north, `gap` apart, and one that crosses them. */
const TOWN = (gap) => [{ name: 'Α', lines: [[spot(0, -500), spot(0, 500)]] }, { name: 'Β', lines: [[spot(gap, -500), spot(gap, 500)]] }, { name: 'Γ', lines: [[spot(-500, 200), spot(500, 200)]] }];
const pick = (p, was, gap = 30) => choose(p, around(p, TOWN(gap)), was);

test('the street: by how exact the position is, which way they go, and the one from before', () => {
  assert.deepEqual(pick({ ...spot(4, 0), acc: 8 }), { name: 'Α', close: false });
  assert.deepEqual(pick({ ...spot(14, 0), acc: 8 }), { name: 'Α', close: true }, 'in the middle: near one of them');
  assert.deepEqual(pick({ ...spot(8, 0), acc: 45 }), { name: 'Α', close: true }, 'only wifi knows: it could be either');
  // Walking north along Α, and one position lies nearer to Β.
  const on = { name: 'Α', close: false }, north = { hdg: 2, mv: 'walk', acc: 10 };
  assert.deepEqual(pick({ ...spot(17, 0), ...north }, on).name, 'Α', 'it doesn’t jump to the next street');
  assert.deepEqual(pick({ ...spot(27, 0), ...north }, on), { name: 'Β', close: false }, 'but it changes when the other one is clearly better');
  // At the corner of Α and Γ, the way they go tells which one.
  assert.equal(pick({ ...spot(4, 196), acc: 8, mv: 'walk', hdg: 88 }).name, 'Γ');
  assert.equal(pick({ ...spot(4, 196), acc: 8, mv: 'walk', hdg: 181 }).name, 'Α', 'the same street in the other direction');
  // Whoever stands still between two streets is near one, for as long as it takes, and always the same one.
  let was = { name: 'Α', close: false };
  for (const x of [14, 16, 15, 17, 14, 16]) { was = pick({ ...spot(x, 0), acc: 12 }, was); assert.deepEqual(was, { name: 'Α', close: true }); }
  assert.equal(pick({ ...spot(-90, 0), acc: 8 }), null, 'no street far and wide');
  assert.deepEqual(pick({ ...spot(-60, 0), acc: 8 }), { name: 'Α', close: true }, 'sixty metres away is not on it');
});
