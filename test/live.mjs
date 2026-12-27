// Somebody lives through a pretend day (walks.mjs) with one of the kinds of phones there are, and a friend watches.
import { Cloud, crew, clock, MIN } from './cloud.mjs';
import { Radio, HOME, spot, off } from './walks.mjs';
import { segments, visits } from '../public/geo.js';

/** The kinds of phones there are, as they report on their own. Each is asked once a second. */
export const PHONES = {
  // the Android app before 2.1: satellites while it thinks it moves, wifi at rest, and everything goes out
  app(day, radio, d) {
    let last = null, awake = 240, sent = null;
    return (t, watched) => {
      const p = day.at(t);
      if (p.v > 0.5 || d.next() < 1 / 1500) awake = 240; else awake--;
      const f = awake > 0 ? (t % (watched ? 1 : 10) === 0 ? radio.gps(t) : null) : t % (watched ? 15 : 600) === 0 ? radio.wifi(t) : null;
      if (!f || f.acc > 1500) return null;
      if (awake <= 0) f.spd = null;
      const moved = last ? off(f, { at: () => ({ x: (last.lon - HOME.lon) * 86091, y: (last.lat - HOME.lat) * 110540 }) }, 0) : 1e9;
      if (sent !== null && t - sent < (watched ? 1 : 8) || (moved < Math.max(watched ? 2 : 15, f.acc * (watched ? 0.15 : 0.7)) && t - sent < (watched ? 5 : 55))) return null;
      last = f; sent = t;
      return f;
    };
  },
  // the Android app in a bag on the bus, or with a receiver that is broken: no satellites, only what wifi and cell towers say
  blind(day, radio) {
    let awake = 240;
    return (t, watched) => {
      if (day.at(t).v > 0.5) awake = 240; else awake--;
      const f = t % (awake > 0 ? 20 : watched ? 15 : 600) === 0 ? radio.wifi(t) : null;
      return f && f.acc <= 3000 ? f : null;
    };
  },
  // a browser with the page open
  page(day, radio) {
    let last = null, sent = -99;
    return (t) => {
      const f = radio.gps(t) || (t % 5 === 0 ? radio.wifi(t) : null);
      if (!f) return null;
      const moved = last ? Math.hypot((f.lon - last.lon) * 86091, (f.lat - last.lat) * 110540) : 1e9;
      if (moved < Math.max(3, Math.min(f.acc * 0.25, 20)) && t - sent < 20) return null;
      last = f; sent = t;
      return f;
    };
  },
  // the same in a browser that never tells a speed
  mute(day, radio) {
    const next = PHONES.page(day, radio);
    return (t) => { const f = next(t); return f && { ...f, spd: null }; };
  },
  // OwnTracks on an iPhone in its Move mode: every 200 metres, and every three minutes
  often(day, radio, d) {
    let last = null, sent = -999;
    return (t) => {
      const p = day.at(t), moved = last ? Math.hypot(p.x - last.x, p.y - last.y) : 1e9;
      if (moved < 200 && t - sent < 180) return null;
      const f = radio.gps(t) || { ...spot(p.x + d.bell(20), p.y + d.bell(20)), acc: 50, spd: null };
      last = p; sent = t;
      return f;
    };
  },
  // the same, set up by the link from Parea: every minute, and whenever its own position is 40 metres from the last one it sent, also if that was only a jump
  minute(day, radio, d) {
    let last = null, guess = null, until = -1;
    const tick = Math.floor(d.between(0, 60)), far = (a, b) => Math.hypot((a.lon - b.lon) * 86091, (a.lat - b.lat) * 110540);
    return (t) => {
      const p = day.at(t);
      let f = radio.gps(t);
      if (!f) {                                                          // wifi, which keeps to one story for a while
        if (t > until || p.v > 0.3) { guess = [d.bell(18), d.bell(18), Math.round(d.between(20, 60))]; until = t + d.between(60, 400); }
        f = { ...spot(p.x + guess[0], p.y + guess[1]), acc: guess[2], spd: null };
      }
      if (last && far(last, f) < 40 && t % 60 !== tick) return null;
      last = f;
      return { ...f, tid: 'p1' };
    };
  },
  // OwnTracks on an iPhone, left to itself: every few hundred metres, or a few times an hour. Indoors it goes by wifi, and that well
  tracks(day, radio, d) {
    let last = null, sent = -999;
    return (t) => {
      const p = day.at(t), moved = last ? Math.hypot(p.x - last.x, p.y - last.y) : 1e9;
      if (moved < 200 && t - sent < 1800) return null;
      const f = (!p.indoors && radio.gps(t)) || { ...spot(p.x + d.bell(20), p.y + d.bell(20)), acc: 50, spd: null };
      last = p; sent = t;
      return f;
    };
  },
};

/** The Android app deep in a bag, or on a phone that saves power: satellites answer, but only every so many seconds. */
for (const every of [10, 20, 30, 60]) PHONES[`every${every}`] = (day, radio) => (t) => (t % every === 7 ? radio.gps(t) : null);

/** Somebody lives through this day while a friend has the map open. Returns what the friend saw, every few seconds. */
export async function live(day, kind, { seed = 1, watched = true, places = [], every = 5, towers = false } = {}) {
  const native = kind === 'app' || kind === 'blind' || kind.startsWith('every'), cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), radio = new Radio(day, seed, towers), start = clock();
  for (const [name, at, r] of places) await anna.say('place', { name, icon: 'home', ...at, r });
  if (kind !== 'page' && kind !== 'mute') { await nikos.link(native); if (native) await nikos.listen(2); await nikos.close(); }
  const next = PHONES[kind](day, radio, radio.d), saw = [], from = anna.log.length;
  for (let t = 0; t < day.now; t++) {
    const f = next(t, watched);
    if (f) {
      if (kind === 'page' || kind === 'mute') await nikos.say('loc', { ...f, spd: f.spd ?? undefined, ts: clock() });
      else await nikos.report({ _type: 'location', tst: clock() / 1000, lat: f.lat, lon: f.lon, acc: f.acc, ...(f.spd !== null && { vel: f.spd * 3.6 }), ...(f.hdg !== undefined && { cog: f.hdg }), ...(f.tid && { tid: f.tid, m: 2 }) });
    }
    await cloud.pass(1000);
    if (native && t % 600 === 0) await nikos.line.send('{"_type":"alive"}');
    if (t % every === every - 1) { const m = anna.sees(nikos); saw.push({ t, m, wrong: m.loc ? off(m.loc, day, t) : null, truth: day.at(t) }); }
  }
  await anna.say('route', { of: nikos.id });
  const news = anna.log.slice(from).filter((m) => m.t === 'event' && ['arrive', 'leave'].includes(m.e.type)).map((m) => ({ type: m.e.type, place: m.e.place, t: Math.round((m.e.ts - start) / 1000) }));
  const { pts } = anna.last('route'), map = anna.last('places')?.list || [];
  return { saw, news, pts, story: visits(segments(pts, clock(), map), map, anna.sees(nikos)), start };
}
export const worst = (saw, share = 1) => { const l = saw.map((s) => s.wrong).filter((w) => w !== null).sort((a, b) => a - b); return Math.round(l[Math.min(l.length - 1, Math.floor(l.length * share))]); };
const rides = (saw) => { const n = {}; for (const s of saw) { const k = s.m.loc?.mv || 'none'; n[k] = (n[k] || 0) + 1; } return n; };
export const told = (r) => ({ worst: worst(r.saw), p95: worst(r.saw, 0.95), rides: rides(r.saw), news: r.news.length > 6 ? `${r.news.length}: ${r.news.slice(0, 4).map((n) => `${n.type}@${n.t}`).join(' ')} …` : r.news, story: r.story.map((s) => `${s.kind} ${Math.round((s.end - s.start) / MIN)}min${s.m ? ` ${Math.round(s.m)}m` : ''}`) });
