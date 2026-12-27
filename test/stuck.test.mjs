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
