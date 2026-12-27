// Standing still, walking, cycling, driving: what friends see, against where somebody really was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, clock, MIN } from './cloud.mjs';
import { Day, HOME, spot } from './walks.mjs';
import { live, worst, told } from './live.mjs';
import { steady } from '../public/steady.js';
import { segments, visits } from '../public/geo.js';

const HOUSE = ['Σπίτι', HOME, 100], CASES = [['app', true], ['app', false], ['page', true], ['mute', true], ['tracks', true], ['minute', true]];
const share = (saw, f) => saw.filter(f).length / Math.max(1, saw.length);
/** While they were on the way, without the first seconds: nobody can know at once. */
const during = (r, leg, late = 40) => r.saw.filter((s) => s.t >= leg.from + late && s.t < leg.to);
const near = (a, b, s, why) => assert.ok(Math.abs(a - b) <= s, `${why}: ${Math.round(a)} instead of ${Math.round(b)}`);

for (const [kind, watched] of CASES) {
  test(`at home for two hours (${kind}${watched ? '' : ', nobody looks'}): stays at one spot, does not move, has not left`, async () => {
    for (const seed of [1, 2, 3, 4]) {
      const r = await live(new Day(seed).stay(2 * 3600), kind, { seed, watched, places: [HOUSE] }), say = `${kind} ${seed} ${JSON.stringify(told(r))}`;
      const calm = r.saw.filter((s) => s.t > (watched ? 300 : 2500));       // the first minutes indoors may be a guess; an old app at rest is asked every ten
      assert.ok(worst(calm, 0.99) <= (kind === 'tracks' ? 80 : kind === 'minute' ? 65 : 50), `away from where they are: ${say}`);
      assert.ok(share(calm, (s) => s.m.loc?.mv) <= (kind === 'mute' ? 0.02 : 0.004), `moves while sitting: ${say}`);
      assert.deepEqual(r.news.filter((n) => n.t > 300), [], `news about nothing: ${say}`);
      assert.deepEqual([r.story.length, r.story[0]?.kind], [1, 'stop'], `history: ${say}`);
      near((r.story[0].end - r.story[0].start) / MIN, 120 - (r.saw.find((s) => s.m.loc)?.t || 0) / 60, 12, `minutes at home, ${say}`);
    }
  });
}

const TRIPS = [['walk', 700, 4], ['walk', 900, 5.5], ['run', 1800, 10], ['bike', 3000, 17], ['car', 6000, 48]];
for (const [how, m, kmh] of TRIPS) {
  test(`${how} at ${kmh} km/h: shown as that, on the right street, and one trip in the history`, async () => {
    for (const kind of ['app', 'page']) for (const seed of [1, 2, 3]) {
      const day = new Day(seed).stay(900).go(how, m, kmh, { lights: how === 'car' }).stay(900), r = await live(day, kind, { seed });
      const way = during(r, day.legs[1]), say = `${kind} ${seed} ${JSON.stringify(told(r))}`, is = (k) => share(way, (s) => s.m.loc.mv === k);
      assert.ok(is(how) >= 0.85, `${Math.round(is(how) * 100)}% ${how}: ${say}`);
      if (how === 'walk') assert.equal(is('bike') + is('car'), 0, `wheels at ${kmh} km/h: ${say}`);
      assert.ok(worst(way, 0.95) <= 25 + 8 * kmh / 3.6, `off the road: ${say}`);
      assert.deepEqual(r.story.map((s) => s.kind), ['stop', 'trip', 'stop'], `history: ${say}`);
      near(r.story[1].m, m, m * 0.3 + 100, `metres, ${say}`);
    }
  });
}

test('an iPhone set up by Parea, a report every minute or 40 metres: it goes along closely, and has stopped within two or three minutes', async () => {
  for (const [how, m, kmh] of [['walk', 900, 5], ['bike', 3000, 17], ['car', 6000, 48]]) for (const seed of [1, 2, 3, 4]) {
    const day = new Day(seed).stay(1200).go(how, m, kmh, { lights: how === 'car' }).stay(1500), r = await live(day, 'minute', { seed, places: [HOUSE] }), leg = day.legs[1];
    const way = during(r, leg, 100), say = `${how} ${seed} ${JSON.stringify(told(r))}`, still = r.saw.find((s) => s.t > leg.to && !s.m.loc.mv && s.wrong < 60);
    assert.ok(share(way, (s) => s.m.loc.mv) >= (how === 'walk' ? 0.75 : 0.95), `${Math.round(100 * share(way, (s) => s.m.loc.mv))} % on the way: ${say}`);
    assert.ok(worst(way, 0.9) <= 70 + 2 * kmh / 3.6, `behind by ${worst(way, 0.9)} m: ${say}`);
    assert.ok(still && still.t - leg.to <= 200, `stopped after ${still?.t - leg.to} s: ${say}`);
    assert.deepEqual(r.news.map((n) => n.type), ['leave'], say);
    assert.deepEqual([r.story[0].kind, r.story.at(-1).kind, r.story.filter((s) => s.kind === 'stop').length], ['stop', 'stop', 2], `history: ${say}`);
  }
});

test('a browser that never tells a speed: they are still seen to move, and how', async () => {
  for (const [how, m, kmh] of TRIPS) for (const seed of [1, 2, 3]) {
    const day = new Day(seed).stay(900).go(how, m, kmh, { lights: how === 'car' }).stay(900), r = await live(day, 'mute', { seed });
    const way = during(r, day.legs[1], 60), say = `${how} ${seed} ${JSON.stringify(told(r))}`, go = share(way, (s) => s.m.loc.mv), wheels = share(way, (s) => ['bike', 'car'].includes(s.m.loc.mv));
    assert.ok(go >= (kmh < 5 ? 0.6 : 0.85), `${Math.round(go * 100)}% on the way: ${say}`);
    assert.ok(how === 'walk' ? wheels <= 0.02 : how === 'car' ? wheels >= 0.9 : true, `${Math.round(wheels * 100)}% on wheels: ${say}`);
    assert.ok(worst(way, 0.95) <= 40 + 8 * kmh / 3.6, `off the road: ${say}`);
    assert.deepEqual(r.story.map((s) => s.kind), ['stop', 'trip', 'stop'], `history: ${say}`);
  }
});

test('a phone without satellites goes along: friends see where it is, and not the place it left', async () => {
  for (const [how, m, kmh] of [['car', 9000, 45], ['car', 20000, 80], ['bike', 5000, 18]]) for (const seed of [1, 2, 3, 4]) {
    const day = new Day(seed).stay(1800).go(how, m, kmh, { straight: true }).stay(2700), r = await live(day, 'blind', { seed, places: [HOUSE] });
    const way = during(r, day.legs[1], 240), after = r.saw.filter((s) => s.t > day.legs[1].to + 420), say = `${how} ${kmh} ${seed} ${JSON.stringify(told(r))}`;
    assert.ok(worst(way, 0.5) <= 600 + 20 * kmh / 3.6 && worst(way, 0.9) <= 700 + 110 * kmh / 3.6, `on the way: ${worst(way, 0.5)}, ${worst(way, 0.9)} m: ${say}`);   // it has no wifi either for up to two and a half minutes
    assert.ok(worst(after, 0.9) <= 560, `seven minutes after they got there: ${worst(after, 0.9)} m: ${say}`);
    assert.ok(r.news.some((n) => n.type === 'leave' && n.t > day.legs[1].from - 60 && n.t < day.legs[1].from + 420), `left home: ${say}`);
    assert.ok(r.story.some((s) => s.kind === 'trip'), `a trip in the history: ${say}`);
  }
});

test('the same out in the country, where only cell towers know anything: roughly there, and not still at home', async () => {
  for (const seed of [1, 2, 3, 4]) {
    const day = new Day(seed).stay(1800).go('car', 30000, 80, { straight: true }).stay(3600), r = await live(day, 'blind', { seed, places: [HOUSE], towers: true });
    const way = during(r, day.legs[1], 420), after = r.saw.filter((s) => s.t > day.legs[1].to + 300), say = `${seed} ${JSON.stringify(told(r))}`;
    assert.ok(worst(way, 0.9) <= 4500 + 60 * 80 / 3.6, `on the way: ${say}`);
    assert.ok(worst(after) <= 3000, `there: ${say}`);
    assert.ok(after.every((s) => s.m.loc.acc >= 1000), 'and it says how rough that is');
    assert.ok(r.news.filter((n) => n.type === 'leave').length <= 1 && !r.news.some((n) => n.type === 'arrive' && n.t > 300), `news: ${say}`);
  }
});

test('at home without satellites for two hours, also with nothing but cell towers: nobody moves', async () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) for (const towers of [false, true]) {
    const r = await live(new Day(seed).stay(2 * 3600), 'blind', { seed, places: [HOUSE], towers }), calm = r.saw.filter((s) => s.t > 1500), say = `${towers ? 'towers' : 'wifi'} ${seed} ${JSON.stringify(told(r))}`;
    assert.ok(share(calm, (s) => s.m.loc?.mv) === 0, `moves while sitting: ${say}`);
    if (!towers) assert.ok(worst(calm, 0.85) <= 60, `away from where they are: ${say}`);   // four of ten positions are wrong here
    assert.deepEqual(r.news.filter((n) => n.t > 300), [], `news about nothing: ${say}`);
    assert.ok(r.story.filter((s) => s.kind === 'trip').length === 0, `history: ${say}`);
  }
});

test('an iPhone in OwnTracks\' Move mode: never older than three minutes, two hundred metres behind at most, and a car looks like one', async () => {
  for (const [how, m, kmh] of [['walk', 900, 4.5], ['bike', 3000, 17], ['car', 9000, 48]]) for (const seed of [1, 2, 3]) {
    const day = new Day(seed).stay(1800).go(how, m, kmh, { lights: how === 'car' }).stay(2400), r = await live(day, 'often', { seed, places: [HOUSE] });
    const way = during(r, day.legs[1], 60), rest = r.saw.filter((s) => s.t < day.legs[1].from || s.t > day.legs[1].to + 330), say = `${how} ${seed} ${JSON.stringify(told(r))}`;
    assert.ok(Math.max(...r.saw.filter((s) => s.m.loc).map((s) => r.start + s.t * 1000 - s.m.loc.ts)) <= 3 * MIN, `age: ${say}`);
    assert.ok(worst(way, 0.95) <= 210 && worst(rest, 0.95) <= 160, `${worst(way, 0.95)}, ${worst(rest, 0.95)} m: ${say}`);
    assert.deepEqual(r.story.map((s) => s.kind), ['stop', 'trip', 'stop'], `history: ${say}`);
    if (how === 'car') assert.ok(share(way, (s) => s.m.loc.mv === 'car') > 0.8, `looks like a car: ${say}`);
    if (how === 'walk') assert.equal(share(way, (s) => ['bike', 'car'].includes(s.m.loc.mv)), 0, say);
  }
});

test('an iPhone that only knows its cell tower, 40 km away: it is not at home', () => {
  const s = {}, home = { lat: 39.36, lon: 22.94, acc: 20, spd: null }, T = 1.8e12;
  steady(s, { ...home, ts: T }, 'rare');
  const far = steady(s, { lat: 39.7, lon: 22.7, acc: 1414, spd: null, ts: T + 60 * MIN }, 'rare');
  assert.deepEqual([far.lat, far.acc], [39.7, 1414]);
  const back = steady(s, { ...home, ts: T + 120 * MIN }, 'rare');
  assert.equal(back.lat, 39.36);
  const vague = steady(s, { lat: 39.365, lon: 22.945, acc: 1414, spd: null, ts: T + 150 * MIN }, 'rare');
  assert.equal(vague.lat, 39.36, 'a tower next door says nothing new');
  for (const from of ['rare', 'app', 'page']) {
    const q = {};
    steady(q, { lat: 39.37, lon: 22.95, acc: 1414, spd: null, ts: T }, from);
    const sharp = steady(q, { ...home, ts: T + MIN }, from);
    assert.ok(sharp.lat === 39.36 && sharp.acc <= 100, `${from}: as soon as the street is known it is the street`);
  }
});

test('arrivals and departures: each once, and with the time when it happened', async () => {
  for (const kind of ['app', 'page', 'tracks']) for (const seed of [1, 2, 3]) {
    const day = new Day(seed).stay(1200).go('walk', 700, 5).stay(2400), there = day.at(day.now);
    day.go('car', 2500, 40).stay(900);
    const r = await live(day, kind, { seed, places: [HOUSE, ['Καφέ', spot(there.x, there.y), 80]] }), say = `${kind} ${seed} ${JSON.stringify(told(r))}`;
    // The way may lead back past the door: what counts is the last time they left, and the time they came to stay.
    const far = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), last = (f, to) => day.s.slice(0, to).findLastIndex(f) + 1, [, walk, sit] = day.legs;
    const out = last((p) => far(p, { x: 0, y: 0 }) <= 100, walk.to), come = last((p) => far(p, there) > 80, sit.to), gone = day.s.findIndex((p, i) => i > sit.to && far(p, there) > 80);
    const list = r.news.filter((n) => n.t > 60), slack = kind === 'tracks' ? 1900 : 75;
    assert.deepEqual(list.map((n) => `${n.type} ${n.place}`), ['leave Σπίτι', 'arrive Καφέ', 'leave Καφέ'], say);
    near(list[0].t, out, slack, `left home, ${say}`); near(list[1].t, come, slack, `came, ${say}`); near(list[2].t, gone, slack, `left the café, ${say}`);
  }
});

test('driving past a place, or taking out the rubbish: no news about it', async () => {
  for (const kind of ['app', 'page']) for (const seed of [1, 2, 3]) {
    const by = new Day(seed).stay(600).go('car', 3000, 45, { straight: true }).stay(600), mid = by.at((by.legs[1].from + by.legs[1].to) / 2);
    const r = await live(by, kind, { seed, places: [['Σχολή', spot(mid.x, mid.y), 120]] });
    assert.deepEqual(r.news, [], `past it: ${kind} ${seed} ${JSON.stringify(told(r))}`);
    const bin = new Day(seed).stay(900).go('walk', 60, 4, { straight: true });
    bin.way += Math.PI;
    bin.go('walk', 60, 4, { straight: true }).stay(900);
    const b = await live(bin, kind, { seed, places: [HOUSE] });
    assert.deepEqual(b.news.filter((n) => n.t > 300), [], `the bin: ${kind} ${seed} ${JSON.stringify(told(b))}`);
  }
});

test('the history says how long somebody was where', async () => {
  for (const kind of ['app', 'page', 'tracks']) for (const seed of [5, 6, 7]) {
    const day = new Day(seed).stay(3600).go('walk', 800, 5).stay(4 * 3600).go('bike', 2500, 16).stay(1800);
    const r = await live(day, kind, { seed, watched: false, every: 60 }), say = `${kind} ${seed} ${JSON.stringify(told(r))}`;
    assert.deepEqual(r.story.map((s) => s.kind), ['stop', 'trip', 'stop', 'trip', 'stop'], say);
    const mins = r.story.filter((s) => s.kind === 'stop').map((s) => (s.end - s.start) / MIN);
    [60, 240, 30].forEach((want, i) => near(mins[i], want, 12, `stop ${i + 1}, ${say}`));
  }
});

// ───────── one position after the other, for what no pretend day brings about by itself ─────────

const go = (s, list, from = 'app') => list.map(([t, x, y, acc, spd = null]) => steady(s, { ...spot(x, y), acc, spd, ts: 1e12 + t * 1000 }, from)).at(-1);
const away = (o, x = 0, y = 0) => { const p = spot(x, y); return Math.hypot((o.lat - p.lat) * 110540, (o.lon - p.lon) * 86091); };

test('a phone that repeats its last wrong guess word for word does not move anybody', () => {
  const s = {};
  go(s, [[0, 0, 0, 8, 0], [10, 2, 1, 8, 0], [20, -1, 2, 9, 0]]);
  const o = go(s, Array.from({ length: 20 }, (_, i) => [600 + i * 720, 310, 90, 40]));     // four hours of the same line
  assert.ok(away(o) < 20, `${Math.round(away(o))} m away`);
});

test('but whoever is somewhere else for half an hour is there, even if no satellite saw them go', () => {
  const s = {};
  go(s, [[0, 0, 0, 8, 0], [10, 2, 1, 8, 0], [20, -1, 2, 9, 0]]);
  const o = go(s, Array.from({ length: 5 }, (_, i) => [4000 + i * 600, 900 + i * 7, 400 - i * 5, 35]));
  assert.ok(away(o, 914, 390) < 40, `${Math.round(away(o, 914, 390))} m from where they are`);
  assert.ok(o.acc >= 100, 'and it says that this is only a guess');
});

test('the page is opened after an hour, and the phone first says where it was an hour ago: put right within seconds', () => {
  const s = {};
  go(s, [[0, 0, 0, 8, 0], [10, 2, 1, 8, 0], [20, -1, 2, 9, 0]], 'page');
  go(s, [[3700, 3, -2, 10, 0]], 'page');                                  // out of its memory; in truth they are at work by now
  const o = go(s, Array.from({ length: 6 }, (_, i) => [3701 + i, 2400 + i, 1500 - i, 9, 0.1]), 'page');
  assert.ok(away(o, 2403, 1497) < 30, `${Math.round(away(o, 2403, 1497))} m from where they are`);
  const later = go(s, Array.from({ length: 4 }, (_, i) => [3720 + i, 2290, 1420, 30, 1.5]), 'page');   // and an echo between the walls does not take them away again
  assert.ok(away(later, 2403, 1497) < 30, `${Math.round(away(later, 2403, 1497))} m`);
});

// ───────────── the same person from two sides: the app in the background, and a page that is open ─────────────

/** Nikos has the Android app and at the same time a page open, on that phone or on a computer. */
async function both() {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link();
  await nikos.listen();
  const app = (lat, lon, acc, spd) => nikos.report({ _type: 'location', lat, lon, acc, tst: clock() / 1000, ...(spd !== undefined && { vel: spd * 3.6 }) }), wrong = (lat, lon) => { const { loc } = anna.sees(nikos); return Math.hypot((loc.lat - lat) * 110540, (loc.lon - lon) * 86091); };
  return { cloud, anna, nikos, app, wrong };
}

test('the background app has not noticed that its phone is gone from the table, but the page on that phone sees satellites: friends see them walk', async () => {
  const { cloud, anna, nikos, app, wrong } = await both();
  for (let i = 0; i < 6; i++) { await app(39.36, 22.94, 9); await cloud.pass(5 * MIN); }
  let seen = 0;
  for (let t = 0; t < 500; t++) {
    const lat = 39.36 + t * 1.3 / 110540;
    await nikos.say('loc', at(lat, 22.94, { acc: 6, spd: 1.3, own: 1 }));
    if (t % 240 === 120) await app(39.36, 22.94, 9);                      // "nothing has moved me"
    await cloud.pass(1000);
    if (t > 60 && wrong(lat, 22.94) < 60) seen++;
  }
  assert.ok(seen > 380, `right for ${seen} of 440 seconds`);
  assert.equal(anna.sees(nikos).loc.mv, 'walk');
});

for (const [what, more] of [['a computer', { acc: 35 }], ['a tablet that sees satellites', { acc: 8, spd: 0 }]]) test(`${what} at home, signed in as the same person, does not hold them back or pull them there`, async () => {
  const { cloud, nikos, app, wrong } = await both();
  for (let i = 0; i < 6; i++) { await app(39.36, 22.94, 9, 0); await nikos.say('loc', at(39.3601, 22.9402, more)); await cloud.pass(5 * MIN); }
  let bad = 0;
  for (let t = 0; t < 1500; t++) {
    const lat = 39.36 + Math.min(t, 900) * 1.3 / 110540;                   // a quarter of an hour on foot, and ten minutes there
    if (t % 10 === 0 && (t < 960 || t % 540 === 0)) await app(lat, 22.94, 6, t < 900 ? 1.3 : 0);
    if (t % 5 === 0) await nikos.say('loc', at(39.3601 + (t % 3) * 1e-5, 22.9402, more));
    await cloud.pass(1000);
    if (t > 60 && wrong(lat, 22.94) > 60) bad++;
  }
  assert.equal(bad, 0, `wrong for ${bad} seconds`);
});

test('the background app is stuck at the old spot, and the page in it knows better, if only from wifi: friends see it within two minutes', async () => {
  const { cloud, nikos, app, wrong } = await both();
  for (let i = 0; i < 4; i++) { await app(39.36, 22.94, 9, 0); await cloud.pass(6 * MIN); }
  const far = [39.3736, 22.94];                                            // 1.5 km up the road
  for (let t = 0; t < 120; t += 3) { await nikos.say('loc', at(far[0] + (t % 9) * 1e-5, far[1] - (t % 6) * 1e-5, { acc: 22, own: 1 })); await cloud.pass(3000); }
  assert.ok(wrong(...far) < 60, `${Math.round(wrong(...far))} m off`);
  await nikos.say('loc', at(39.3737, 22.9401, { acc: 22, own: 1 }));
});

test('a page in the app that only has wifi does not pull anybody off the spot that satellites have measured', async () => {
  const { cloud, nikos, app, wrong } = await both();
  for (let i = 0; i < 4; i++) { await app(39.36, 22.94, 9, 0); await cloud.pass(3 * MIN); }
  for (let t = 0; t < 1800; t += 3) {
    if (t % 540 === 0) await app(39.36, 22.94, 9, 0);
    await nikos.say('loc', at(39.3604, 22.9402, { acc: 20, own: 1 }));
    await cloud.pass(3000);
  }
  assert.ok(wrong(39.36, 22.94) < 8, `${Math.round(wrong(39.36, 22.94))} m off`);
});

test('both see the same walk: one way, not two', async () => {
  const { cloud, anna, nikos, app, wrong } = await both();
  for (let t = 0; t < 1800; t++) {
    const lat = 39.36 + Math.max(0, Math.min(t - 600, 600)) * 1.3 / 110540, v = t > 600 && t < 1200 ? 1.3 : 0;
    if (t % 10 === 3) await app(lat, 22.94, 7, v);
    await nikos.say('loc', at(lat, 22.94, { acc: 6, spd: v, own: 1, ts: clock() + (t % 10 === 3 ? 0 : -400) }));
    await cloud.pass(1000);
    if (t > 60) assert.ok(wrong(lat, 22.94) < 60, `${Math.round(wrong(lat, 22.94))} m off after ${t} s`);
  }
  await anna.say('route', { of: nikos.id });
  const story = visits(segments(anna.last('route').pts, clock()), [], anna.sees(nikos));
  assert.deepEqual(story.map((x) => x.kind), ['stop', 'trip', 'stop']);
  near(story[1].m, 780, 60, 'metres');
});
