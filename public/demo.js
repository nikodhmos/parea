// A pretend group in Volos, so you can look around before inviting anyone.
import { getLang } from './i18n.js';
import { dist } from './geo.js';
import { midnight } from './history.js';

const at = (x, y) => ({ lon: 22.945 + (x - 300) * 4.2915e-5, lat: 39.361 - (y - 477.5) * 3.3181e-5 });
const line = (...pts) => pts.map(([x, y]) => at(x, y));
const AVENUE = line([600, 634], [540, 602], [470, 560], [400, 526], [330, 488], [270, 462], [222, 438], [170, 366], [130, 272], [95, 208], [55, 140]);
const TO_CAFE = line([196, 322], [222, 438], [270, 462], [330, 488], [392, 556]);
const TO_UNI = line([250, 268], [214, 254], [168, 268], [160, 300], [196, 322]);
const TO_GYM = line([250, 268], [268, 190], [330, 232], [400, 272], [470, 318], [512, 268]);
const AT_SEA = line([345, 640], [390, 730], [350, 830], [250, 900], [170, 830]);
const M = 6e4, H = 60 * M;

const lengthOf = (path) => path.slice(1).reduce((sum, b, i) => sum + dist(path[i], b), 0);

/** Where somebody is after `s` metres of a path, walked to its end and back again for ever. */
function along(path, s) {
  const legs = path.slice(1).map((b, i) => dist(path[i], b)), all = lengthOf(path);
  let left = s % (2 * all);
  if (left > all) left = 2 * all - left;
  let i = 0;
  while (i < legs.length - 1 && left > legs[i]) left -= legs[i++];
  const k = Math.min(1, left / legs[i]), a = path[i], b = path[i + 1];
  return { lat: a.lat + (b.lat - a.lat) * k, lon: a.lon + (b.lon - a.lon) * k };
}

export function demoRoom(on) {
  const el = getLang() === 'el', now = Date.now();
  const N = el ? { maria: 'Μαρία', kostas: 'Κώστας', eleni: 'Ελένη', giorgos: 'Γιώργος', niki: 'Νίκη', me: 'Εσύ', g: 'Τα παιδιά', home: 'Σπίτι', uni: 'Σχολή', cafe: 'Το στέκι', gym: 'Γυμναστήριο' }
    : { maria: 'Maria', kostas: 'Kostas', eleni: 'Eleni', giorgos: 'Giorgos', niki: 'Niki', me: 'You', g: 'The usual suspects', home: 'Home', uni: 'Uni', cafe: 'Our café', gym: 'Gym' };
  const home = at(250, 268), uni = at(196, 322), cafe = at(392, 556), gym = at(512, 268);
  const places = [
    { id: 'p1', name: N.home, icon: 'home', ...home, r: 120 }, { id: 'p2', name: N.uni, icon: 'school', ...uni, r: 150 },
    { id: 'p3', name: N.cafe, icon: 'coffee', ...cafe, r: 90 }, { id: 'p4', name: N.gym, icon: 'gym', ...gym, r: 100 },
  ];
  const P = Object.fromEntries(places.map((p) => [p.id, p]));

  // One story per person. Their position, their history and the news are all made from it, so they always agree.
  // stay: at a place, from and until so many minutes ago. go: a path, begun so many minutes ago; `how` and `ms` (metres a second) if they are still on it.
  const stories = {
    m1: [{ stay: 'p1', from: 420, to: 330 }, { go: TO_UNI, from: 330 }, { stay: 'p2', from: 321, to: 88 }, { go: TO_CAFE, from: 88 }, { stay: 'p3', from: 68, to: 0 }],
    m2: [{ stay: 'p2', from: 190, to: 12 }, { go: TO_CAFE, from: 12, ms: 1.35, how: 'walk' }],
    m3: [{ stay: 'p1', from: 300, to: 21 }, { go: AVENUE, from: 21, ms: 9.5, how: 'car' }],
    m4: [{ stay: 'p1', from: 260, to: 104 }, { go: TO_GYM, from: 104 }, { stay: 'p4', from: 84, to: 26 }],
    m5: [{ go: AT_SEA, from: 34, ms: 7.4, how: 'ship' }],
    me: [],
  };
  const spot = (mid, ts = Date.now()) => {                          // where somebody is, or was
    const s = stories[mid].at(-1), t0 = now - s.from * M;
    return s.stay ? { ...P[s.stay], spd: 0 } : { ...along(s.go, (Math.max(0, ts - t0) / 1000) * s.ms), spd: s.ms * (0.92 + 0.16 * Math.abs(Math.sin(ts / 7000))), mv: s.how };
  };
  const place = (o) => ({ acc: 14, spd: 0, hdg: null, mv: null, bat: 64, chg: false, ts: Date.now(), ...o });
  const base = { photo: null, admin: false, joined: now - 90 * 24 * H, mode: 'precise', sos: 0, days: 5, bg: true, fake: false, off: null, place: null };
  const person = (id, name, color, bat, ago = 0) => {
    const last = stories[id].at(-1), p = spot(id), before = stories[id].at(-2);
    return { ...base, id, name, color, loc: place({ lat: p.lat, lon: p.lon, spd: p.spd, mv: p.mv || null, bat, ts: Date.now() - ago }), place: last.stay || null,
      since: last.stay ? now - last.from * M : Date.now(), off: last.go ? { ts: now - last.from * M, ...(before && { place: P[before.stay].name }) } : null };
  };
  const members = [
    { ...base, id: 'me', name: N.me, color: 'blue', admin: true, loc: place({ ...at(300, 398), bat: 81 }), since: now - 42 * M, bg: false },
    person('m1', N.maria, 'rose', 57), person('m2', N.kostas, 'amber', 23), { ...person('m3', N.eleni, 'teal', 92), drive: 1 },
    person('m4', N.giorgos, 'violet', 38, 26 * M), person('m5', N.niki, 'orange', 71),
  ];
  const nameOf = (id) => members.find((m) => m.id === id).name;

  let next = 100;
  const events = [
    { ago: 9, type: 'checkin', mid: 'm3', text: el ? 'Έρχομαι, 10 λεπτά' : 'On my way, 10 minutes' }, { ago: 31, type: 'emoji', mid: 'm5', e: '🌊' },
    { ago: 22 * 60, type: 'battery', mid: 'm2', bat: 14 }, { ago: 26 * 60, type: 'join', mid: 'm3' },
  ];
  for (const [mid, story] of Object.entries(stories)) story.forEach((s, i) => {
    if (!s.stay) return;
    if (i > 0) events.push({ ago: s.from, type: 'arrive', mid, place: P[s.stay].name, icon: P[s.stay].icon });
    if (i < story.length - 1) events.push({ ago: s.to, type: 'leave', mid, place: P[s.stay].name, icon: P[s.stay].icon });
  });
  const news = events.sort((a, b) => a.ago - b.ago).map(({ ago, ...e }, i) => ({ id: 90 - i, ts: now - ago * M, name: nameOf(e.mid), ...e }));

  const me = { id: 'me', admin: true, mode: 'precise', resume: 0, prefs: { places: true, checkins: true, route: true, days: 5, buzz: true, drive: false, mutes: [] }, watches: [], watched: [], ot: false, line: false, pinged: 0, push: false, sos: 0, rang: [], saw: [] };
  const words = (list) => list.map(([ago, mid, text, to], i) => ({ id: 60 - i, ts: now - ago * M, type: 'chat', mid, name: nameOf(mid), text, ...(to && { to, toName: nameOf(to) }) }));
  const chat = words(el ? [[7, 'm2', 'Έρχομαι στο στέκι, θέλει κανείς κάτι;'], [11, 'm1', 'Πάρε μου έναν φρέντο 🙏', 'me'], [66, 'm1', 'Είμαι ήδη εδώ, έχει θέσεις έξω'], [71, 'me', 'Πάμε για καφέ μετά τη σχολή;']]
    : [[7, 'm2', 'On my way to the café, anyone want anything?'], [11, 'm1', 'Get me an iced coffee 🙏', 'me'], [66, 'm1', 'Already here, there are seats outside'], [71, 'me', 'Coffee after class?']]);
  const group = { id: 'DEMO22', name: N.g, code: 'DEMO22DEMO22' };

  const timer = setInterval(() => {
    for (const m of members) {
      if (!stories[m.id].at(-1)?.go) continue;
      const p = spot(m.id);
      m.loc = place({ lat: p.lat, lon: p.lon, spd: p.spd, mv: p.mv, bat: m.loc.bat });
      on({ t: 'loc', id: m.id, loc: m.loc, place: null, since: Date.now(), off: m.off, bg: true });
    }
    for (const m of [members[0], members[1]]) on({ t: 'loc', id: m.id, loc: (m.loc = { ...m.loc, ts: Date.now() }), place: m.place, since: m.since, off: null, bg: m.bg });
  }, 1500);

  // What an ordinary day of theirs looks like: at which hour they set off, and for where. Every day a little different.
  const DAYS = {
    m1: [[9.2, 'p2'], [14.1, 'p3'], [15.8, 'p1'], [18.5, 'p4'], [20.1, 'p1']], m2: [[8.6, 'p2'], [16.2, 'p3'], [19.7, 'p1']], m3: [[10.4, 'p4'], [12, 'p1'], [17.3, 'p3'], [22.6, 'p1']],
    m4: [[7.8, 'p2'], [13.4, 'p1'], [18.1, 'p4'], [19.6, 'p3'], [23.1, 'p1']], m5: [[11.3, 'p3'], [13.2, 'p1'], [20.4, 'p3'], [23.4, 'p1']], me: [[9.7, 'p2'], [15.2, 'p1'], [21.1, 'p3'], [23.5, 'p1']],
  };
  /** The days before the story begins, in the same form as the story: stays, and the way in between. */
  const before = (mid) => {
    const out = [], ends = now - (stories[mid][0]?.from || 0) * M, last = stories[mid][0]?.stay || { m5: 'p3', me: 'p1' }[mid];
    let at_ = 'p1', since_ = midnight(now, 6);
    for (let back = 6; back >= 0; back--) for (const [i, [h, to]] of DAYS[mid].entries()) {
      const off = midnight(now, back) + h * H + ((back * 37 + i * 23) % 40 - 20) * M;
      if (off > ends - H) break;
      const path = [P[at_], P[to]], took = (dist(...path) / 1.4) * 1000;
      out.push({ at: P[at_], a: since_, z: off }, { path, a: off, z: off + took });
      at_ = to; since_ = off + took;
    }
    out.push({ at: P[last], a: since_, z: ends });
    return out;
  };

  /** The history of somebody between two moments, point by point. */
  const route = (mid) => {
    const pts = [];
    for (const s of before(mid)) {
      if (s.at) pts.push([s.a, s.at.lat, s.at.lon, 0], [s.z, s.at.lat, s.at.lon, 0]);
      else for (let ts = s.a + 1e4; ts < s.z; ts += 2e4) { const p = along(s.path, ((ts - s.a) / 1000) * 1.4); pts.push([ts, p.lat, p.lon, 1.4, 'walk']); }
    }
    stories[mid].forEach((s, i) => {
      const a = now - s.from * M, z = stories[mid][i + 1] ? now - stories[mid][i + 1].from * M : s.stay ? now - s.to * M : Date.now();
      const ms = s.go && (s.ms || lengthOf(s.go) / ((z - a) / 1000));
      for (let ts = a; ts <= z; ts += s.stay ? 9 * M : 20e3) {
        const p = s.stay ? P[s.stay] : along(s.go, ((ts - a) / 1000) * ms);
        pts.push([ts, p.lat, p.lon, s.stay ? 0 : ms, s.stay ? null : s.how || 'walk']);
      }
      if (s.stay) pts.push([z, P[s.stay].lat, P[s.stay].lon, 0]);
    });
    return pts;
  };

  const say = (type, mid = 'me', o = {}) => on({ t: 'event', e: { id: ++next, ts: Date.now(), type, mid, name: nameOf(mid), ...o } });
  const mine = members[0], tellMe = () => on({ t: 'me', me: { ...me } });
  return {
    seat: { gid: 'DEMO22', mid: 'me', demo: true }, link: 'on', check() {}, hurry() {}, now() { return true; }, close() { clearInterval(timer); },
    start() { on({ t: 'state', now: Date.now(), group, me, members, places, events: news, chat, vapid: '' }); },
    send(d) {
      const act = {
        checkin: () => say('checkin', 'me', { text: d.text }),
        emoji: () => { say('emoji', 'me', { e: d.e, ...(d.to && { to: d.to, toName: nameOf(d.to) }) }); setTimeout(() => say('emoji', d.to || 'm3', { e: ['😂', '❤️', '👋', '🔥'][next % 4] }), 1900); },
        sos: () => {
          me.sos = mine.sos = d.on ? Date.now() : 0; me.rang = []; me.saw = []; tellMe(); on({ t: 'member', m: { ...mine } }); say(d.on ? 'sos' : 'safe');
          if (d.on) ['m1', 'm3', 'm2', 'm5'].forEach((id, i) => { setTimeout(() => { if (me.sos) { me.rang = [...me.rang, id]; tellMe(); } }, 900 + i * 700); if (i < 2) setTimeout(() => { if (me.sos) { me.saw = [...me.saw, id]; tellMe(); } }, 4200 + i * 1500); });
        },
        mode: () => { me.mode = mine.mode = d.mode; me.resume = d.until || 0; tellMe(); on({ t: 'member', m: { ...mine, loc: d.mode === 'paused' ? null : mine.loc } }); },
        me: () => { Object.assign(mine, d.name && { name: d.name }, d.color && { color: d.color }, 'photo' in d && { photo: d.photo }); Object.assign(me.prefs, d.prefs); on({ t: 'member', m: { ...mine } }); tellMe(); },
        place: () => { const i = places.findIndex((p) => p.id === d.id), p = { ...d, id: d.id || 'p' + ++next }; i < 0 ? places.push(p) : (places[i] = p); on({ t: 'places', list: [...places] }); },
        unplace: () => { places.splice(places.findIndex((p) => p.id === d.id), 1); on({ t: 'places', list: [...places] }); },
        nudge: () => on({ t: 'nudged', to: d.to, ok: true }),
        chat: () => {
          const write = (mid, text, to) => on({ t: 'chat', e: { id: ++next, ts: Date.now(), type: 'chat', mid, name: nameOf(mid), text, ...(to && { to, toName: nameOf(to) }) } });
          write('me', d.text, d.to);
          setTimeout(() => write(d.to || 'm2', (el ? ['Έγινε 👍', 'Τέλεια!', 'Σε πέντε λεπτά', '😂'] : ['Sure 👍', 'Great!', 'In five minutes', '😂'])[next % 4], d.to && 'me'), 1700);
        },
        guard: () => { const until = d.min ? Date.now() + d.min * M : (me.guard?.until || Date.now()) + (d.more || 0) * M; me.guard = d.on === false ? undefined : { until, ...(d.note && { note: d.note }) }; on({ t: 'me', me: { ...me, guard: me.guard } }); say(me.guard ? 'guard' : 'fine', 'me', { until }); },
        buzz: () => on({ t: 'buzzed', to: d.to, ok: true, why: '' }),
        mute: () => { me.prefs.mutes = me.prefs.mutes.filter((x) => x !== d.of); if (d.on) me.prefs.mutes.push(d.of); tellMe(); },
        watch: () => { me.watches = [...me.watches, { id: 'w' + ++next, by: 'me', byName: N.me, of: d.of, name: nameOf(d.of), kind: d.kind, ...(d.kind === 'late' ? { placeName: places.find((p) => p.id === d.place)?.name, time: d.time, at: d.at, days: d.days } : { hours: d.hours }) }]; tellMe(); },
        unwatch: () => { me.watches = me.watches.filter((w) => w.id !== d.id); tellMe(); },
        drives: () => on({ t: 'drives', of: d.of, list: [[0.4, 21, 9.4, 87, 0, 0, 1, 0], [19, 34, 27.8, 134, 48, 65, 2, 1], [44, 18, 8.1, 71, 0, 0, 0, 0], [92, 26, 14.6, 96, 0, 20, 0, 1]].map(([h, min, km, top, fast, hand, brakes, jumps]) => ({ ts: now - h * H, min, km, top, fast, hand, brakes, jumps })) }),
        short: () => on({ t: 'short', code: '4821', until: Date.now() + 10 * M }),
        route: () => {
          const all = route(d.of), i = all.findIndex(([ts]) => ts >= d.from), j = all.findLastIndex(([ts]) => ts <= d.to);
          on({ t: 'route', of: d.of, n: d.n, days: 5, open: j >= all.length - 1, pts: all.slice(Math.max(0, i - 1), j + 2) });
        },
        rename: () => { group.name = d.name; on({ t: 'group', group: { ...group } }); },
      }[d.t];
      if (act) setTimeout(act, 60);
    },
  };
}
