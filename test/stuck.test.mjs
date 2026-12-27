// Nobody stays behind on the map: phones that see satellites only now and then, and phones that have been somewhere without anybody noticing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MIN } from './cloud.mjs';
import { Day, HOME, spot, dice, off } from './walks.mjs';
import { live, worst, told } from './live.mjs';
import { steady } from '../public/steady.js';
import { dist } from '../public/geo.js';

const T0 = 1.8e12, HOUSE = ['Σπίτι', HOME, 100];

/** At the same spot for five minutes with satellites in view; `s` is what is known after that, and the time it is by then. */
function settled(d, from) {
  const s = {};
  for (let i = 0; i < 30; i++) steady(s, { ...spot(d.bell(3), d.bell(3)), acc: 8, spd: 0, ts: T0 + i * 10e3 }, from);
  return [s, T0 + 300e3];
}

for (const [how, v] of [['on foot', 1.3], ['by bicycle', 4.5], ['by car', 13]]) {
  test(`${how}, with an exact position every 10, 20, 30 or 60 seconds, or only every 3 minutes: friends see them go along`, () => {
    for (const from of ['app', 'page', 'rare']) for (const every of [10, 20, 25, 30, 45, 60, 90, 120, 170]) for (const seed of [1, 2, 3, 4, 5]) {
      const d = dice(seed), [s, start] = settled(d, from);
      let bad = 0, n = 0, go = 0, out = 0;
      for (let t = every; t <= 40 * 60; t += every) {
        const o = steady(s, { ...spot(t * v + d.bell(4), d.bell(4)), acc: 9, spd: v + d.bell(0.2), ts: start + t * 1000 }, from);
        if (t * v > 60) out++;
        if (out < 3) continue;                                               // two positions elsewhere may still be a mistake, three are not
        n++;
        if (dist(o, spot(t * v, 0)) > 40) bad++;
        if (o.go) go++;
      }
      assert.equal(bad, 0, `${from}, every ${every} s, ${seed}: left behind ${bad} of ${n} times`);
      assert.ok(go / n > 0.95, `${from}, every ${every} s, ${seed}: on the way only ${Math.round(100 * go / n)} % of the time`);
    }
  });
}

test('out of the house and into a car, with a position every half minute: friends see the car, not the front door', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const d = dice(seed), [s, start] = settled(d, 'app');
    let x = 0, bad = 0;
    for (let t = 30; t <= 1800; t += 30) {
      const v = t <= 240 ? 1.2 : 14;
      x += 30 * v;
      const o = steady(s, { ...spot(x + d.bell(4), d.bell(4)), acc: 8, spd: v, ts: start + t * 1000 }, 'app');
      if (t > 90 && !(t > 240 && t <= 300) && dist(o, spot(x, 0)) > 60) bad++;   // a minute until it is certain that this is a car
    }
    assert.equal(bad, 0, `${seed}: left behind ${bad} times`);
  }
});

test('at another spot with satellites in view, and nobody saw them go: friends see it in about a minute, however often the phone reports', () => {
  for (const m of [60, 120, 900]) for (const every of [1, 3, 10, 20]) {
    const d = dice(m + every), [s, start] = settled(d, 'app');
    let at = null;
    for (let t = every; at === null && t <= 1200; t += every) if (dist(steady(s, { ...spot(m + d.bell(3), d.bell(3)), acc: 8, spd: 0, ts: start + 20e3 + t * 1000 }, 'app'), spot(m, 0)) < 25) at = t;
    assert.ok(at !== null && at <= 50 + 2 * every, `${m} m away, every ${every} s: ${at === null ? 'not in twenty minutes' : `after ${at} s`}`);
  }
});

const during = (r, leg, late) => r.saw.filter((s) => s.t >= leg.from + late && s.t < leg.to);
for (const every of [10, 20, 30, 60]) test(`a whole trip with satellites every ${every} seconds: on the right street, one trip, and the news is right`, async () => {
  for (const watched of [true, false]) for (const [how, m, kmh] of [['walk', 900, 4.5], ['bike', 3000, 17], ['car', 9000, 45]]) for (const seed of [1, 2, 3]) {
    const day = new Day(seed).stay(1200).go(how, m, kmh, { lights: how === 'car' }).stay(1500), end = day.at(day.now), far = Math.hypot(end.x, end.y) > 250;
    const r = await live(day, `every${every}`, { seed, watched, places: [HOUSE, ...(far ? [['Εκεί', spot(end.x, end.y), 80]] : [])] }), way = during(r, day.legs[1], 3 * every), say = `${how} ${seed} ${watched} ${JSON.stringify(told(r))}`;
    assert.ok(worst(way, 0.9) <= 60 + 1.6 * every * kmh / 3.6, `${worst(way, 0.9)} m behind: ${say}`);
    assert.ok(worst(r.saw.filter((s) => s.t > day.legs[1].to + 3 * every), 0.95) <= 60, `at the end: ${say}`);
    assert.equal(r.story.filter((s) => s.kind === 'trip').length, 1, `history: ${say}`);
    if (far) assert.deepEqual(r.news.filter((n) => n.t > 300).map((n) => `${n.type} ${n.place}`), ['leave Σπίτι', 'arrive Εκεί'], `news: ${say}`);
  }
});

test('at home for three hours with a poor view of the sky, a position every half minute: nobody sets off', async () => {
  for (const every of [30, 60]) for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = await live(new Day(seed).stay(3 * 3600), `every${every}`, { seed, places: [HOUSE] }), calm = r.saw.filter((s) => s.t > 600), say = `every ${every} s, ${seed}: ${JSON.stringify(told(r))}`;
    assert.ok(calm.filter((s) => s.m.loc?.mv).length / calm.length <= 0.004, `moves while sitting, ${say}`);
    assert.ok(worst(calm, 0.99) <= 60, `away from home, ${say}`);
    assert.deepEqual(r.news.filter((n) => n.t > 300), [], `news about nothing, ${say}`);
  }
});

// ───────────── somewhere else without anybody having seen them go: only wifi says so ─────────────

const FAR = spot(1500, 0), away = (d, x = 1500, s = 5) => spot(x + d.bell(s), d.bell(s));
/** Wifi names a place every so many seconds. Returns after how many minutes friends see them there, or null. */
function until(s, start, every, minutes, where, { from = 'app', acc = 20, near = FAR } = {}) {
  for (let t = every; t <= minutes * 60; t += every) {
    const o = steady(s, { ...where(t), acc, spd: null, ts: start + t * 1000 }, from);
    if (dist(o, near) < 60) return { min: t / 60, o };
  }
  return null;
}

test('silent for twenty minutes, then 1.5 km away with nothing but good wifi: friends see it within two minutes, as a guess', () => {
  for (const every of [3, 5, 15, 20, 30]) for (const seed of [1, 2, 3]) {
    const d = dice(seed), [s, start] = settled(d, 'app');
    s.wise = 1;                                                            // version 2.1 of the Android app or later: it checks for itself what wifi says
    const r = until(s, start + 20 * MIN, every, 120, () => away(d));
    assert.ok(r && r.min <= 2, `every ${every} s: ${r ? `after ${r.min.toFixed(1)} min` : 'not within two hours'}`);
    assert.ok(r.o.acc >= 100, 'and it says that this is only a guess');
  }
});

test('the more often it reports, the sooner it is believed, and never the other way round', () => {
  for (const wise of [0, 1]) {
    const mins = [600, 180, 60, 20, 5].map((every) => { const d = dice(4), [s, start] = settled(d, 'app'); s.wise = wise; return until(s, start + 30e3, every, 600, () => away(d))?.min ?? Infinity; });
    assert.ok(mins.every((m, i) => !i || m <= mins[i - 1] + 1), `one every 10 min, 3 min, 1 min, 20 s, 5 s: ${mins.map((m) => m.toFixed(0)).join(', ')} min`);
    assert.ok(mins[0] <= 40 && mins.at(-1) <= 26, mins.join());
  }
});

test('until then the old spot keeps its old time: nobody is told that they are still there', () => {
  const d = dice(2), [s, start] = settled(d, 'app');
  for (let t = 15; t <= 60; t += 15) { const o = steady(s, { ...away(d), acc: 20, spd: null, ts: start + 20 * MIN + t * 1000 }, 'app'); if (dist(o, FAR) > 60) assert.ok(o.ts < start, `shown at the old spot as ${Math.round((start + 20 * MIN + t * 1000 - o.ts) / 1000)} s old`); }
});

test('wifi that lies for a while: nobody goes there, whether it sticks to one wrong place or names several', () => {
  for (const wise of [0, 1]) for (const seed of [1, 2, 3, 4]) {
    const d = dice(seed), [s, start] = settled(d, 'app');
    s.wise = wise;
    let t = start + 12 * MIN, far = 0;                                     // it was silent before, as phones at rest are
    const say = (e, acc = 20) => { const o = steady(s, { ...e, acc, spd: null, ts: t }, 'app'); if (dist(o, HOME) > 60) far++; t += 15e3; };
    for (let i = 0; i < 4; i++) say(away(d));                              // three quarters of a minute in one wrong place
    say(spot(d.bell(9), d.bell(9)));
    for (let k = 0; k < 12; k++) { const x = d.one([-900, 1400, 2200]); for (let i = 0; i < 3; i++) say(away(d, x)); }
    say(spot(d.bell(9), d.bell(9)));
    for (let i = 0; i < 12; i++) say(away(d, 320));                        // three minutes in the next street but one
    assert.equal(far, 0, `${wise} ${seed}: ${far} times`);
  }
});

test('the phone itself has made sure of it: believed at once', () => {
  const d = dice(1), [s, start] = settled(d, 'app');
  const o = steady(s, { ...away(d), acc: 24, spd: null, held: 90, ts: start + 9 * MIN }, 'app');
  assert.ok(dist(o, FAR) < 30 && o.acc >= 100);
  const q = settled(d, 'app')[0];
  const next = steady(q, { ...away(d, 95), acc: 24, spd: null, held: 200, ts: start + 9 * MIN }, 'app');
  assert.ok(dist(next, spot(95, 0)) < 30, 'also next door');
});
