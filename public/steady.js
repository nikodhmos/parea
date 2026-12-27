// Where somebody is, out of what their phone says. Shared by the app and the server.
//
// Satellites drift, above all indoors, and wifi sometimes names a street further
// away and is sure of it. So whoever stands still stays where they are, until
// there is proof that they are moving: a speed that agrees with the distance, or
// several positions that agree with each other and not with the old one; or one
// place after another, for a phone that sees no satellites on its way.
import { dist } from './geo.js';

const S = 1000, MIN = 60 * S;
const middle = (l) => { const a = [...l].sort((x, y) => x - y); return a.length ? a[(a.length - 1) >> 1] : null; };
/** All of the last ten seconds, and one every four seconds of what was before: a phone that reports every second must not fill the list in half a minute. */
const thin = (l, now) => { const out = []; for (const p of l) if (!out.length || now - p.ts < 10 * S || p.ts - out.at(-1).ts >= 4 * S) out.push(p); return out.slice(-40); };
const mean = (l) => {
  let w = 0, lat = 0, lon = 0;
  for (const p of l) { const k = 1 / Math.max(6, p.acc) ** 2; w += k; lat += p.lat * k; lon += p.lon * k; }
  return { lat: lat / w, lon: lon / w, acc: middle(l.map((p) => p.acc)) };
};
/** Measured by satellites, as far as one can tell: only they know a speed. */
const solid = (f) => (f.spd !== null && f.acc <= 50) || f.acc <= 12;
const ROUGH = 200;                                                         // metres: anything vaguer is a cell tower, which knows the town but not the street

/**
 * One more position `f` {lat, lon, acc, ts, spd (m/s) or null, hdg}. `s` is what is
 * remembered from the ones before, plain data; {} at the start. `from`:
 * 'app' an Android app that also reports what wifi says, 'page' a browser,
 * 'rare' a phone that reports now and then and means it, 'sos' counts at once.
 * Returns what to show: {lat, lon, acc, ts, spd, go, mv, hdg}: `go` when moving,
 * and then `mv` says how: walk, run, bike or car, and `hdg` which way. If it
 * turns out that they never left, `s.undo` says since when the rest was a mistake.
 * During an SOS, `s.hurry`, a new place is believed sooner; and also from a
 * phone that checks by itself what wifi says, `s.wise`. `f.held` comes from one
 * that has done so: for how many seconds it has found itself there. `s.keen`: a
 * 'rare' one that Parea has set up to report every minute, or every 40 metres.
 */
export function steady(s, f, from = 'page') {
  if (f.spd !== null) Object.assign(s, { told: 1, trail: 0, steps: [] });
  const mute = from === 'page' && !s.told && f.acc <= 25;                  // exact, but it tells no speed: some browsers never do
  const good = solid(f) || (mute && !!s.trail), gap = s.heard ? f.ts - s.heard : Infinity;
  if (s.heard && gap > 4 * MIN) s.woke = f.ts;                             // nobody knows where they went in the meantime
  s.heard = f.ts;
  if (!s.at) { s.first = f.ts; return settle(s, f, f.ts, good || from === 'rare'); }
  if (from === 'sos') {
    if (s.go && f.ts - s.at.ts < MIN) return good ? move(s, f) : hold(s);  // on the way, and it goes on
    return good || !s.at.sure || f.ts - s.at.ts > 5 * MIN ? settle(s, f, f.ts, good) : show(s);
  }
  if (mute) s.steps = [...(s.steps || []).filter((p) => f.ts - p.ts <= 45 * S), { lat: f.lat, lon: f.lon, acc: f.acc, ts: f.ts }].slice(-15);
  s.run = [...(s.run || []).filter((p, i, l) => f.ts - p.ts < 3 * MIN || (i >= l.length - 2 && f.ts - p.ts < 12 * MIN)), ...(good ? [f] : [])].slice(-40);
  return s.go ? moving(s, f, good, gap, from) : still(s, f, good, gap, from);
}

/**
 * They are here now, and stay until proven otherwise. `sure`: satellites say so,
 * not just wifi. Where they were before stays in mind, in case this turns out to
 * be a mistake; but not after a longer way, because then they have really left.
 */
function settle(s, p, since, sure, votes = 1) {
  s.hunch = !sure && (s.hunch || (s.at?.sure && !s.go)) ? 1 : 0;           // satellites had them elsewhere, and only wifi says that they have gone
  if (!s.go) { if (s.at?.sure) Object.assign(s, { was: { ...s.at }, left: since }); } else if (s.heard - s.go > 4 * MIN) s.was = null; else s.left = s.go;
  Object.assign(s, { at: { lat: p.lat, lon: p.lon, acc: p.acc, since, ts: s.heard, w: 1 / Math.max(6, p.acc) ** 2, sure: !!sure, votes }, go: 0, odd: [], says: null, fine: null, k: null, raw: null });
  return show(s);
}
/** They are still where they were before; everything since then was a mistake. */
function never(s, f, since) {
  Object.assign(s, { at: { ...s.was, ts: f.ts }, was: null, go: 0, odd: [], says: null, fine: null, back: 0, hunch: 0, undo: since, k: null, raw: null });
  return show(s);
}
const show = (s) => ({ lat: s.at.lat, lon: s.at.lon, acc: Math.round(s.at.sure ? s.at.acc : Math.max(100, s.at.acc)), ts: s.at.ts, spd: 0, go: false, mv: null });

/**
 * Is that elsewhere beyond doubt? Then it is written down, until something says
 * that they are still here. Whoever is in one new place after another without
 * ever coming back is on the way, even if no satellite sees it: wifi that is
 * wrong knows two or three wrong places, not four in a row.
 */
function astray(s, f) {
  const d = dist(s.at, f), vague = f.acc > ROUGH;
  if (d <= (vague ? 2 * f.acc + 500 : Math.max(150, 1.5 * f.acc))) return false;
  s.off = [...(s.off || []).filter((p) => f.ts - p.ts < 45 * MIN), { lat: f.lat, lon: f.lon, acc: f.acc, ts: f.ts }].slice(-40);
  const fine = [], towns = [];
  for (const p of s.off) {
    const [list, wide] = p.acc > ROUGH ? [towns, Math.max(500, 0.5 * p.acc)] : [fine, Math.max(80, 0.6 * p.acc)];
    if (list.every((q) => dist(p, q) > wide)) list.push(p);
  }
  if (!vague) return fine.length >= 4 && f.ts - fine.at(-4).ts >= 50 * S && d >= 300;
  const same = s.off.filter((p) => dist(p, f) <= Math.max(p.acc, f.acc));
  return (towns.length >= 2 && f.ts - towns.at(-2).ts >= MIN) || (same.length >= 3 && f.ts - same[0].ts >= 10 * MIN);
}

function still(s, f, good, gap, from) {
  const { at } = s, d = dist(at, f), town = f.acc > ROUGH && at.acc > ROUGH;
  if (at.acc > ROUGH && !town) return settle(s, f, d <= 2 * at.acc + 500 ? at.since : f.ts, good || from === 'rare');   // the town was known, and now the street is
  const near = d <= (town ? Math.max(at.acc, f.acc) : Math.max(from === 'rare' ? 50 : 0, Math.min(160, Math.max(35, 20 + 1.3 * f.acc) + (at.acc > 40 ? 0.7 * at.acc : 0))));
  if (near) {
    s.off = [];
    if (going(s, f, from)) return leave(s, f);
    // A better idea of the same spot, but calmly: nobody wants to see a face crawl.
    const w = 1 / Math.max(6, f.acc) ** 2, k = w / (Math.min(at.w, 0.12) + w);
    at.w = Math.min(at.w + w, 0.12);
    s.fine = s.fine ? { lat: s.fine.lat + (f.lat - s.fine.lat) * k, lon: s.fine.lon + (f.lon - s.fine.lon) * k } : { lat: at.lat + (f.lat - at.lat) * k, lon: at.lon + (f.lon - at.lon) * k };
    if (dist(at, s.fine) > Math.max(10, at.acc * 0.35)) Object.assign(at, s.fine);
    if (f.acc < at.acc) at.acc = f.acc * 0.3 + at.acc * 0.7;
    at.ts = f.ts;
    at.votes = gap > 4 * MIN && from === 'page' ? 1 : Math.min(at.votes + 1, 24);   // the first word after a silence is only one voice
    if (good) { at.sure = true; s.hunch = 0; }
    if (at.sure) Object.assign(s, { odd: [], says: null });
    return show(s);
  }
  if (good && s.hunch && s.was && f.ts - at.since < 30 * MIN && dist(s.was, f) < Math.max(35, 20 + 1.3 * f.acc)) return never(s, f, s.left);   // wifi was wrong: they have been here all the time
  if (!good && f.held >= (d >= 600 ? 75 : 170)) return settle(s, f, f.ts - f.held * S, false, 4);   // the phone itself has made sure of it
  if (from === 'rare' && f.acc <= ROUGH) {                                 // it only speaks up when something has changed
    if (going(s, f, from)) return leave(s, f);
    if (!s.keen) return settle(s, f, f.ts, true);
    // But one that reports every minute, and whenever its position jumps, has to say it twice: indoors that is in the next street and back within seconds.
    s.odd = [...(s.odd || []), f].slice(-12);
    return f.ts - s.odd[0].ts < 28 * S ? show(s) : settle(s, f, s.odd[0].ts, true);
  }
  if (town) return settle(s, f, f.ts - s.first < 10 * MIN ? at.since : f.ts, false);   // at the beginning it only becomes clearer
  if (from === 'rare' && d > 2 * f.acc + 500) return settle(s, f, f.ts, false);
  if (!good && astray(s, f)) return f.acc > ROUGH ? gone(s, f) : grope(s, f, true);
  // Only a guess by wifi so far. Satellites know better, unless wifi has been saying the same for minutes; until
  // then it is a vote: every position from elsewhere counts against this one, and then the biggest group wins.
  if (!at.sure && (!good || at.votes < 4 || at.ts - at.since < 5 * MIN)) {
    if (good || f.acc < at.acc / 3) return settle(s, f, at.since, good);
    if (f.acc <= ROUGH) {
      s.odd = [...(s.odd || []).filter((p) => f.ts - p.ts < 30 * MIN), f].slice(-60);
      at.votes -= 0.7;
      const l = s.odd.map((q) => s.odd.filter((p) => dist(p, q) < Math.max(40, 20 + p.acc))).sort((x, y) => y.length - x.length)[0];
      if (at.votes <= 0 && l.length > 1) return settle(s, mean(l), at.since, false, l.length);
    }
    return show(s);
  }
  // Somewhere else, says this one. Back at the spot from before? Then the last move was the mistake.
  if (good && s.was && dist(s.was, f) < Math.max(35, 20 + 1.3 * f.acc) && f.ts - at.since < 15 * MIN) {
    s.back = (s.back || 0) + 1;
    if (s.back >= 3) return never(s, f, s.left);
  } else s.back = 0;
  if (going(s, f, from)) return leave(s, f);
  if (f.acc > ROUGH) return show(s);
  // Nobody was looking for minutes: a page that was closed, or a phone without a connection. Who knows where they went.
  if (gap > 4 * MIN && (from === 'page' ? f.acc <= ROUGH : good && d > 300)) return settle(s, f, f.ts, good);
  if (!solid(f)) return insists(s, f, d) ? settle(s, s.says, s.says.since, false, s.says.n) : show(s);
  s.odd = thin([...(s.odd || []).filter((p) => f.ts - p.ts < 45 * MIN), f], f.ts);
  // Satellites that keep agreeing with each other and never with the old spot.
  const l = agree(s.odd, f), long = (list) => f.ts - list[0].ts, enough = (s.hurry ? 10 : 45) * S;
  // One or two that something else contradicts at once were a memory of the phone, not a measurement.
  if (at.votes <= 2 && l.length > at.votes + 1 && long(l) >= 1500) return settle(s, mean(l), at.since, true, l.length);
  if (l.length >= 3 && long(l) >= enough) return settle(s, mean(l), at.sure ? l[0].ts : at.since, true);   // nobody saw them walk: it was wifi that was wrong
  // One place after another, and never the old one: wherever they are going, they are not here any more.
  return s.odd.length >= 3 && long(s.odd) >= enough ? leave(s, f) : show(s);
}

/**
 * Wifi alone, against a spot that satellites have measured. It is wrong now and
 * then, and for minutes, so it has to insist. `says` is the place it keeps
 * naming, and since when; not a list of what came in, or a phone that reports
 * often would never get to the end of it. It takes less if it is exact, and
 * least if nobody had heard from the phone for a while before: then it may well
 * have been taken somewhere. A phone that repeats its last guess word for word
 * has not measured again.
 */
function insists(s, f, d) {
  const same = s.says && dist(s.says, f) <= Math.max(40, 20 + s.says.acc + f.acc), w = same ? s.says : (s.says = { acc: f.acc, since: f.ts, n: 0 });
  if (w.last?.lat === f.lat && w.last.lon === f.lon) return false;
  const k = 1 / Math.min(++w.n, 20);
  Object.assign(w, { last: { lat: f.lat, lon: f.lon }, lat: f.lat * k + (w.lat ?? 0) * (1 - k), lon: f.lon * k + (w.lon ?? 0) * (1 - k), acc: f.acc * k + w.acc * (1 - k) });
  const long = f.ts - w.since, sharp = w.acc <= 60;
  return (long >= 25 * MIN && w.n >= 3) || (sharp && long >= 10 * MIN && w.n >= 12) || (sharp && s.wise && s.at.ts < s.woke && long >= (d >= 600 ? 75 * S : 5 * MIN) && w.n >= 4);
}

/** The last ones that are all around the same spot. */
function agree(list, f) {
  const out = [];
  for (const p of [...list].reverse()) { if (dist(p, f) > Math.max(40, 20 + p.acc + f.acc)) break; out.unshift(p); }
  return out.length ? out : [f];
}

/**
 * Proof of moving: satellites give a speed several times in a row, every step
 * agrees with it, and together they lead away. How far away depends on how
 * well this phone sees the sky: indoors a position wanders about by itself.
 */
function going(s, f, from) {
  if (!s.told) return trail(s, f);
  const l = s.run.filter((p) => f.ts - p.ts <= 45 * S && p.acc <= 40);
  if (l.at(-1)?.ts !== f.ts) return false;
  if (l.length < 3 && stride(s, f, from)) return true;
  let sum = 0, path = 0;
  for (let i = l.length - 1; i > 0; i--) {
    const a = l[i - 1], b = l[i], dt = (b.ts - a.ts) / S, step = dist(a, b), v = Math.max(a.spd ?? 0, b.spd ?? 0);
    if (a.spd === null || a.spd < 0.6 || b.spd < 0.6 || step > Math.max(8, 2.5 * v * dt + 0.5 * (a.acc + b.acc))) return false;
    sum += (a.spd + b.spd) / 2 * dt; path += step;
    const n = l.length - i + 1, long = (f.ts - a.ts) / S, d = dist(a, f), wide = middle(l.slice(i - 1).map((p) => p.acc));
    if (n >= 3 && long >= 6 && d >= Math.max(10, 1.2 * wide) && d >= sum * 0.6 && d >= path * 0.6 && dist(s.at, f) >= Math.max(12, 0.8 * wide)) {
      if (wide <= 12) return true;
      const was = s.maybe, away = dist(s.at, f);                           // under a poor sky they also have to be getting further away
      if (was && f.ts - was.ts < 40 * S) { if (f.ts - was.ts >= 2500 && away - was.away >= 0.4 * v * (f.ts - was.ts) / S && away - was.away >= 5) { s.maybe = null; return true; } } else s.maybe = { ts: f.ts, away };
      return false;
    }
  }
  return false;
}

/**
 * The same for a phone that sees satellites only now and then, deep in a bag or
 * to save power: two or three in a row, each with a speed, and the way between
 * them fits it. Where they were (`s.at`) is behind them, and further behind
 * every time. A phone that reports only when something has changed is believed
 * anyway, but one that does so every minute must not have come from here, or be back.
 */
function stride(s, f, from) {
  for (const n of [2, 3]) {
    const l = s.run.slice(-n), a = l[0], dt = (f.ts - a.ts) / S, d = dist(a, f), wide = Math.max(60, 3 * Math.max(a.acc, f.acc));
    if (l.length < n || dt < 15 || !l.every((p) => p.acc <= 40 && p.spd >= 0.6)) return false;
    let way = 0, fits = true;
    for (let i = 1; i < n; i++) {
      const [p, q] = [l[i - 1], l[i]], t = (q.ts - p.ts) / S;
      way += (p.spd + q.spd) / 2 * t;
      if (dist(p, q) > 2.5 * Math.max(p.spd, q.spd) * t + p.acc + q.acc) fits = false;
    }
    if (!fits || d < 0.4 * way) continue;
    if (from === 'rare' ? d >= wide && (!s.keen || (dist(s.at, a) >= 40 && dist(s.at, f) >= 40)) : a.ts > s.at.ts && dist(s.at, a) >= wide && dist(s.at, f) - dist(s.at, a) >= 0.3 * d) return true;
  }
  return false;
}

/**
 * The same without a speed to go by: exact positions in a row, each one further
 * along the same way. A jump to the next street and back is one big step, and
 * proves nothing.
 */
function trail(s, f) {
  const l = s.steps || [];
  if (l.length < 4 || l.at(-1).ts !== f.ts) return false;
  for (let i = l.length - 4; i >= 0; i--) {
    const d = dist(l[i], f), long = (f.ts - l[i].ts) / S, wide = middle(l.slice(i).map((p) => p.acc)), steps = l.slice(i + 1).map((p, k) => dist(l[i + k], p));
    if (long < 8 || d < Math.max(28, 2.4 * wide) || dist(s.at, f) < Math.max(28, 2 * wide)) continue;
    if (d < 0.75 * steps.reduce((a, b) => a + b, 0) || Math.max(...steps) > 0.55 * d || d / long < 0.7) continue;
    if (l.slice(i + 1).some((p, k) => dist(p, f) > dist(l[i + k], f) + 0.5 * wide)) continue;   // always closer to where they are now
    s.trail = 1;
    return true;
  }
  return false;
}

function leave(s, f) {
  s.k = null;
  const l = s.run.slice(-3);
  if (l.length === 3 && f.ts - l[0].ts >= 8 * S) s.v = middle(l.map((p) => p.spd).filter((x) => x !== null)) ?? s.v;   // three readings that far apart already tell a car from a walk
  Object.assign(s, { was: { ...s.at }, go: f.ts, odd: [], fine: null, back: 0 });
  return move(s, f);
}
function move(s, f) {
  // Phones that tell no speed: how far they came in the last seconds.
  const l = s.run.slice(-3).map((p) => p.spd).filter((x) => x !== null), from = l.length ? null : s.run.findLast((p) => f.ts - p.ts >= 8 * S) || s.run[0];
  const v = middle(l) ?? (from && f.ts > from.ts ? dist(from, f) / ((f.ts - from.ts) / S) : 0);
  s.k = s.hurry ? null : smooth(s.k, f, f.spd ?? v, s.run);                // an SOS shows what was measured, and nothing else
  const { lat, lon, v: way } = s.k || f, hdg = way && (way.x || way.y) ? (Math.round(Math.atan2(way.x, way.y) * 180 / Math.PI) + 360) % 360 : null;
  Object.assign(s.at, { lat, lon, acc: f.acc, ts: f.ts });
  s.raw = { lat: f.lat, lon: f.lon };
  pace(s, f, v);
  s.v = v;
  return { lat, lon, acc: Math.round(f.acc), ts: f.ts, spd: +v.toFixed(1), go: true, mv: s.mv, hdg };
}

// ───────────── a calm line on the map ─────────────

/** How many metres a degree is, east and north. */
const scale = (lat) => [111320 * Math.cos(lat * Math.PI / 180), 110540];

/**
 * Which way are they going, and how fast, in metres a second east and north.
 * `sure`: the phone says so itself; satellites measure that much better than
 * where it is. Otherwise it is read off the last positions. null: no idea.
 */
function course(f, spd, run) {
  if (spd < 0.5) return { x: 0, y: 0, sure: f.spd !== null };
  if (Number.isFinite(f.hdg)) return { x: spd * Math.sin(f.hdg * Math.PI / 180), y: spd * Math.cos(f.hdg * Math.PI / 180), sure: true };
  const from = run.findLast((p) => f.ts - p.ts >= 8 * S && f.ts - p.ts <= 40 * S), [kx, ky] = scale(f.lat);
  if (!from) return null;
  const x = (f.lon - from.lon) * kx, y = (f.lat - from.lat) * ky, d = Math.hypot(x, y);
  return d < 4 ? null : { x: spd * x / d, y: spd * y / d };
}

/**
 * Between houses satellites are ten or twenty metres off, and that error comes
 * and goes within a minute. But they know well how fast somebody goes, and
 * which way. So this goes along with that, round every corner as soon as it is
 * turned, and lets itself be pulled only gently towards each new position: the
 * less exact it is, and the sooner after the one before, the more gently. A
 * jump to the next street is ignored until it has lasted, or if nothing was heard
 * for a while before. If the positions pull to the same side for long, the way it
 * reckons is wrong, and it gives in.
 * `k` {lat, lon, p: how sure it is, in m², v, ts, out, x, y} is what it remembers.
 */
function smooth(k, f, spd, run) {
  const v = course(f, spd, run), rough = Math.max(4, f.acc / 1.5) ** 2, [kx, ky] = scale(f.lat), dt = k ? (f.ts - k.ts) / S : 0;
  if (!k || dt > 90 || dt <= 0) return { lat: f.lat, lon: f.lon, p: rough, v, ts: f.ts, out: 0, x: 0, y: 0 };
  const a = k.v || v, b = v || k.v;
  let { lat, lon } = k, unsure;
  if (a && b) {
    const turn = Math.hypot(b.x - a.x, b.y - a.y), way = Math.hypot(a.x + b.x, a.y + b.y) / 2 * dt;
    lon += (a.x + b.x) / 2 * dt / kx; lat += (a.y + b.y) / 2 * dt / ky;
    // Where in between did they turn, or stop? And over a longer way they may have been round two corners.
    unsure = 0.15 * dt + (turn * dt) ** 2 / 12 + (dt > 2 ? (0.12 * way) ** 2 : 0) + 0.3 * (way * Math.min(1, way / 150)) ** 2 + (v?.sure ? 0 : (0.5 * spd * dt) ** 2);
  } else unsure = (Math.max(spd, 1) * dt) ** 2;
  const p = k.p + unsure, dx = (f.lon - lon) * kx, dy = (f.lat - lat) * ky, d = Math.hypot(dx, dy);
  const far = d > Math.max(12, 1.6 * f.acc) + 1.5 * Math.sqrt(p), out = !far ? Math.max(0, k.out - dt) : dt > 12 ? 21 : k.out + dt;
  const m = Math.exp(-dt / Math.max(60, 4 * dt)), x = k.x * m + dx * (1 - m), y = k.y * m + dy * (1 - m), lean = (x * x + y * y) / rough;
  let g = Math.max(p / (p + rough * Math.max(1, 60 / dt)), 0.03 * dt * (1 + 4 * Math.max(0, lean - 2)));
  if (far) g = out > 20 ? Math.max(g, 0.6) : g * 0.2;
  g = Math.min(1, g);
  return { lat: lat + g * dy / ky, lon: lon + g * dx / kx, p: Math.max(2, (1 - g) * p), v: v || k.v, ts: f.ts, out: far && out > 20 ? 0 : out, x: x - g * dx, y: y - g * dy };
}
const hold = (s) => ({ lat: s.at.lat, lon: s.at.lon, acc: Math.round(s.at.acc), ts: s.at.ts, spd: +(s.v || 0).toFixed(1), go: true, mv: s.mv || null });

const FOOT = 2.3, RUN = 4.2, FAST = 9;                                      // m/s: 8, 15 and 32 km/h

/**
 * On foot, on a bicycle or in a car? It goes by speed that lasts, never by one
 * reading. Standing at a red light changes nothing. A car may crawl for a while
 * and stays a car; whoever keeps to a walking pace for longer is walking.
 */
function pace(s, f, v) {
  const dt = s.paced ? Math.min(30, (f.ts - s.paced) / S) : 0, both = Math.min(v, s.v ?? 0);   // both now and at the reading before
  s.paced = f.ts;
  const then = s.run.find((p) => f.ts - p.ts >= 2900 && f.ts - p.ts <= 4600);
  if (both >= FAST || (f.spd > 5 && then?.spd >= 0.5 && f.spd - then.spd >= 1.25 * (f.ts - then.ts) / S)) s.car = f.ts;   // nobody pedals off like that
  s.hot = both >= RUN ? (s.hot || 0) + dt : 0;
  if (s.hot >= 4) s.wheels = f.ts;
  s.slow = v >= FOOT ? 0 : (s.slow || 0) + (v >= 0.6 ? dt : 0);             // seconds at a walking pace
  const since = (t) => (t ? f.ts - t : Infinity);
  s.mv = since(s.car) < 5 * MIN && s.slow < 40 ? 'car'
    : since(s.wheels) < 3 * MIN && s.slow < 9 ? 'bike'
      : both >= FOOT || (s.mv === 'run' && s.slow < 6) ? 'run' : 'walk';
}

/** They are somewhere over there: all that is known is the town. */
function gone(s, f) { s.go = s.go || f.ts; s.was = null; s.blind = 0; s.trek = []; const r = settle(s, f, f.ts, false); s.was = null; s.off = []; return r; }

/**
 * On the way with nothing but wifi to go by. It lags behind, and it jumps, but
 * it goes along. The middle one of the last three is shown, so that a single
 * wrong guess is not.
 */
function grope(s, f, first) {
  if (first) { if (!s.go) Object.assign(s, { was: { ...s.at }, go: f.ts, odd: [], fine: null, back: 0 }); Object.assign(s, { blind: 1, trek: (s.off || []).filter((p) => p.acc <= ROUGH && f.ts - p.ts < 5 * MIN).slice(0, -1), off: [], mv: null }); }
  const l = s.trek = [...s.trek.filter((p) => f.ts - p.ts < 5 * MIN), { lat: f.lat, lon: f.lon, acc: f.acc, ts: f.ts }].slice(-30), lately = l.filter((p) => f.ts - p.ts <= 4 * MIN);
  const spot = lately.map((q) => lately.filter((p) => dist(p, q) <= Math.max(60, 20 + p.acc))).sort((x, y) => y.length - x.length)[0];
  if (!first && spot.length >= Math.max(4, lately.length / 2) && spot.at(-1).ts - spot[0].ts >= 100 * S && lately.slice(-3).some((p) => spot.includes(p))) {
    s.blind = 0;
    return settle(s, mean(spot), spot[0].ts, false, spot.length);           // most of the last minutes around one spot: that is where they are now
  }
  const three = l.slice(-3), p = { lat: middle(three.map((x) => x.lat)), lon: middle(three.map((x) => x.lon)) }, from = l.findLast((x) => f.ts - x.ts >= 50 * S) || l[0];
  const v = f.ts > from.ts ? dist(from, f) / ((f.ts - from.ts) / S) : 0;
  if (v > 70) return hold(s);
  s.fast = v >= FAST ? (s.fast || 0) + 1 : 0;
  s.mv = s.fast >= 2 ? 'car' : s.mv === 'car' && v >= FOOT ? 'car' : null;
  s.v = v;
  Object.assign(s.at, { ...p, acc: f.acc, ts: f.ts, sure: false });
  return { ...p, acc: Math.round(Math.max(100, f.acc)), ts: f.ts, spd: +v.toFixed(1), go: true, mv: s.mv };
}

function moving(s, f, good, gap, from) {
  const { at, was } = s, d = dist(at, f), dt = Math.max(0.5, (f.ts - at.ts) / S);
  if (s.blind) {
    if (good) { Object.assign(s, { blind: 0, trek: [], odd: [] }); return move(s, f); }   // the sky is back
    if (gap > 3 * MIN) { s.blind = 0; return settle(s, f, f.ts, false); }
    if (f.acc <= ROUGH) return grope(s, f);
    return f.ts - at.ts >= 3 * MIN && astray(s, f) ? gone(s, f) : hold(s);
  }
  // A phone that reports every 200 metres or every three minutes: this time the minutes were over first.
  if (from === 'rare' && gap >= 100 * S && !(f.spd >= 0.7) && d <= 200 + f.acc) return settle(s, f, at.ts, true);
  const prev = s.run.at(-2);
  if (from === 'rare' && s.keen && good && prev && f.ts - prev.ts >= 28 * S && !(f.spd >= 0.7) && !(prev.spd >= 0.7) && dist(prev, f) <= 25 + f.acc) return settle(s, mean([prev, f]), prev.ts, true, 2);   // or every minute: twice the same
  if (gap > 3 * MIN && !(good && stride(s, f, from))) {                          // nothing for minutes: they arrived somewhere
    if (d <= 60 + f.acc) return settle(s, good ? f : at, s.at.ts, true);
    if (good || from !== 'app') return settle(s, f, f.ts, good);
  }
  // Back where they were a moment ago, and slow: they never left, or have only been to the bin.
  if (good && was && f.ts - s.go < 4 * MIN && !(f.spd >= 0.9) && dist(was, f) < Math.max(30, 15 + f.acc)) {
    s.back = (s.back || 0) + 1;
    if (s.back >= 3) return never(s, f, s.go);
  } else s.back = 0;
  // Around one spot for a while, and slow: that is where they are now.
  let l = s.run.filter((p) => f.ts - p.ts <= 45 * S);
  if (l.length < 3) l = s.run.slice(-3);                                   // a phone that reports once a minute
  const long = l.length ? (f.ts - l[0].ts) / S : 0;
  if (l.length >= 3 && long >= 35) {
    const c = mean(l), r = Math.max(18, 8 + 0.9 * c.acc), out = l.filter((p) => dist(c, p) > r).length;
    const slow = s.told ? (middle(l.map((p) => p.spd).filter((x) => x !== null)) ?? 0) < 0.6 : dist(l[0], f) < r * 0.8;
    if (out <= l.length * 0.12 && slow) return settle(s, c, l[0].ts, true, l.length);
  }
  // An iPhone knows by wifi quite well where it is. If it says so twice, they have gone in there; and if not, they go on, and are where it says.
  if (!good && from === 'rare' && s.keen && f.acc <= ROUGH) {
    s.odd = [...(s.odd || []).filter((p) => dist(p, f) <= 25 + f.acc), f].slice(-12);
    if (f.ts - s.odd[0].ts >= 28 * S) return settle(s, mean(s.odd), s.odd[0].ts, true, 2);
    return f.ts - at.ts < 2 * MIN ? hold(s) : settle(s, f, f.ts, true);
  }
  // Only wifi: it has nothing to say while satellites do. When they have been silent for
  // a while, the last thing they saw was the door through which somebody went in.
  if (!good) return astray(s, f) ? (f.acc > ROUGH ? gone(s, f) : grope(s, f, true)) : f.ts - at.ts < 2 * MIN ? hold(s) : settle(s, at, at.ts, true);
  // Nobody jumps, least of all on foot. A position that is out of reach has to be backed by others, for as
  // long as an echo between walls lasts; or by speeds that agree with it, if they have just got into a car.
  // A phone that reports now and then has gone a long way in between, and means what it says.
  const foot = s.mv === 'walk' || s.mv === 'run', reach = foot ? Math.max(5, 2.5 * (s.v || 0) + 3) : Math.max(14, 3 * (s.v || 0) + 8);
  if (from !== 'rare' && d > 40 + 1.5 * f.acc && d / dt > reach && !going(s, f, from)) {
    s.odd = thin([...(s.odd || []).filter((p) => f.ts - p.ts < 6 * MIN), f], f.ts);
    const a = agree(s.odd, f), since = (l) => (l.length < 3 ? 0 : f.ts - l[0].ts);
    if (since(a) < (s.hurry ? 6 : 25) * S && since(s.odd) < (s.hurry ? 10 : 45) * S) return hold(s);
  }
  s.odd = [];
  return move(s, f);
}
