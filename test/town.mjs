// The middle of a pretend town: narrow streets, corners, and satellites that wander off between the houses.
import { dice, spot, HOME } from './walks.mjs';
import { steady } from '../public/steady.js';
import { around, choose } from '../public/roads.js';
import { clock } from './cloud.mjs';

const KX = 111320 * Math.cos(HOME.lat * Math.PI / 180), KY = 110540;
export const xy = (p) => [(p.lon - HOME.lon) * KX, (p.lat - HOME.lat) * KY];

/**
 * Somebody on foot, or in a car, second by second. Every `gap` metres there is a
 * street that goes north, every `cross` metres one that goes east. They keep to
 * the right, `side` metres from the middle. The satellites are off by `sky`
 * metres, which changes slowly, and now and then by a whole street for a while.
 */
export function town(seed, { gap = 30, cross = 70, sec = 1200, v = 1.3, sky = 7, side = 4, blocks = 4 } = {}) {
  const d = dice(seed), out = [], keep = Math.exp(-1 / 35), fresh = Math.sqrt(1 - keep * keep), car = v > 5;
  let x = side, y = 0, dir = 0, left = d.between(100, 260), ex = d.bell(sky), ey = d.bell(sky), jx = 0, jy = 0, jump = 0, pause = 0, on = 0, now = v;
  for (let t = 0; t < sec; t++) {
    if (pause > 0) pause--; else if (d.next() < 1 / 240) pause = d.between(10, 35);
    const want = pause > 0 ? 0 : v * (1 + 0.08 * Math.sin(t / 7)), slow = car && left < 25 ? Math.min(want, 5) : want;   // nobody takes a corner at full speed
    now += Math.max(car ? -3 : -1.3, Math.min(car ? 2 : 1.3, slow - now));
    const [dx, dy] = [[0, 1], [1, 0], [0, -1], [-1, 0]][dir];
    x += dx * now; y += dy * now; left -= now;
    let turned = false;
    if (left <= 0) {
      dir = (dir + d.one([1, 3])) % 4; turned = true;
      if (dir % 2 === 0) { on = Math.round(x / gap) * gap; x = on + (dir ? -side : side); left = cross * Math.ceil(d.between(0.01, blocks)); } else { on = Math.round(y / cross) * cross; y = on + (dir === 1 ? -side : side); left = gap * Math.ceil(d.between(0.01, 1.5 * blocks)); }
    }
    ex = ex * keep + d.bell(sky * fresh); ey = ey * keep + d.bell(sky * fresh);
    if (jump > 0) jump--; else { jx = jy = 0; if (d.next() < 1 / 90) { const a = d.between(0, 6.28), r = d.between(12, 35); jx = r * Math.cos(a); jy = r * Math.sin(a); jump = d.between(5, 25); } }
    out.push({ t, x, y, turned, street: `${dir % 2 ? 'E' : 'N'}${on}`, north: dir % 2 === 0, fix: {
      ...spot(x + ex + jx, y + ey + jy), acc: Math.round(Math.max(4, Math.min(60, sky * d.between(1, 1.7)))), ts: clock() + t * 1000,
      spd: +Math.max(0, now + d.bell(0.15)).toFixed(1), ...(now > 0.5 && { hdg: Math.round((dir * 90 + d.bell(9) + 360) % 360) }) } });
  }
  return Object.assign(out, { gap, cross });
}

/** Its streets, as the map gives them. */
export function streets(g) {
  const list = [], [x0, x1] = [Math.min(...g.map((q) => q.x)) - 200, Math.max(...g.map((q) => q.x)) + 200], [y0, y1] = [Math.min(...g.map((q) => q.y)) - 200, Math.max(...g.map((q) => q.y)) + 200];
  for (let x = Math.ceil(x0 / g.gap) * g.gap; x <= x1; x += g.gap) list.push({ name: `N${x}`, lines: [[spot(x, y0), spot(x, y1)]] });
  for (let y = Math.ceil(y0 / g.cross) * g.cross; y <= y1; y += g.cross) list.push({ name: `E${y}`, lines: [[spot(x0, y), spot(x1, y)]] });
  return list;
}

/**
 * What friends see of `people` walks, against what is true. `every`: seconds
 * between two positions. `raw`: as it was before version 2.3, the position as
 * measured and the street that is nearest to it. `spoil`: a phone that is not as
 * good as one hopes. In metres and per cent: {err, side: away from the line they
 * walk along, late: in the ten seconds after a corner, wrong: another street,
 * sure: another street and no "near", near, hops: how often the name changes}.
 */
export function watch({ every = 1, raw = false, people = 25, from = 'app', spoil = (f) => f, ...o } = {}) {
  const sum = { err: 0, side: 0, late: 0, wrong: 0, sure: 0, near: 0, hops: 0 };
  let n = 0, corners = 0;
  for (let seed = 1; seed <= people; seed++) {
    const g = town(seed, o), list = streets(g), s = {};
    let shown = null, on = null, turn = -99;
    if (!raw) for (let i = 7; i > 0; i--) steady(s, { ...g[0].fix, acc: 6, spd: 0, hdg: undefined, ts: g[0].fix.ts - i * 10e3 }, from);   // they have been standing here
    g.forEach((q, i) => {
      if (q.turned) turn = q.t;
      if (q.t % every === 0) {
        const f = spoil({ ...q.fix }, g, i), r = raw ? { ...f, go: true } : steady(s, f, from), near = around(r, list), had = on;
        shown = r;
        on = raw ? near[0] && { name: near[0].name } : choose(r, near, on);
        if (had && had.name !== on?.name) sum.hops++;
      }
      if (q.t < 90) return;
      const [x, y] = xy(shown), e = Math.hypot(x - q.x, y - q.y);
      n++; sum.err += e; sum.side += Math.abs(q.north ? x - q.x : y - q.y);
      if (q.t - turn < 10) { corners++; sum.late += e; }
      if (on?.name !== q.street) { sum.wrong++; if (!on?.close) sum.sure++; }
      if (on?.close) sum.near++;
    });
  }
  const m = (v) => +v.toFixed(1);
  return { err: m(sum.err / n), side: m(sum.side / n), late: m(sum.late / corners), wrong: m(100 * sum.wrong / n), sure: m(100 * sum.sure / n), near: m(100 * sum.near / n), hops: m(sum.hops / people) };
}
