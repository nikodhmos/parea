// A pretend group in Volos, so you can look around before inviting anyone.
import { getLang } from './i18n.js';

const at = (x, y) => ({ lon: 22.945 + (x - 300) * 4.2915e-5, lat: 39.361 - (y - 477.5) * 3.3181e-5 });
const ROADS = {
  sea: [[455, 583], [395, 548], [345, 523], [300, 497], [265, 480], [235, 465]],
  avenue: [[600, 634], [540, 602], [470, 560], [400, 526], [330, 488], [270, 462], [222, 438], [170, 366], [130, 272], [95, 208], [55, 140]],
  up: [[352, 497], [376, 452], [404, 400], [430, 352], [456, 306], [486, 262], [520, 208]],
};

export function demoRoom(on) {
  const el = getLang() === 'el', now = Date.now(), H = 36e5, M = 6e4;
  const N = el ? { maria: 'Μαρία', kostas: 'Κώστας', eleni: 'Ελένη', giorgos: 'Γιώργος', me: 'Εσύ', g: 'Τα παιδιά', home: 'Σπίτι', uni: 'Σχολή', cafe: 'Το στέκι', gym: 'Γυμναστήριο' }
    : { maria: 'Maria', kostas: 'Kostas', eleni: 'Eleni', giorgos: 'Giorgos', me: 'You', g: 'The usual suspects', home: 'Home', uni: 'Uni', cafe: 'Our café', gym: 'Gym' };
  const loc = (p, o = {}) => ({ ...p, acc: 14, spd: 0, hdg: null, ts: Date.now() - (o.ago || 0), bat: 64, chg: false, ...o });
  const cafe = at(392, 556), uni = at(196, 322), gym = at(512, 268), home = at(250, 268);
  const places = [
    { id: 'p1', name: N.home, icon: 'home', ...home, r: 120 }, { id: 'p2', name: N.uni, icon: 'school', ...uni, r: 150 },
    { id: 'p3', name: N.cafe, icon: 'coffee', ...cafe, r: 90 }, { id: 'p4', name: N.gym, icon: 'gym', ...gym, r: 100 },
  ];
  const base = { photo: null, admin: false, joined: now - 9 * 864e5, mode: 'precise', sos: 0, bg: true };
  const members = [
    { ...base, id: 'me', name: N.me, color: 'blue', admin: true, loc: loc(at(300, 398), { bat: 81 }), place: null, since: now - 42 * M, bg: false },
    { ...base, id: 'm1', name: N.maria, color: 'rose', loc: loc(at(396, 553), { bat: 57 }), place: 'p3', since: now - 68 * M },
    { ...base, id: 'm2', name: N.kostas, color: 'amber', loc: loc(at(389, 559), { bat: 23 }), place: 'p3', since: now - 51 * M },
    { ...base, id: 'm3', name: N.eleni, color: 'teal', loc: loc(at(600, 634), { bat: 92, spd: 9 }), place: null, since: now },
    { ...base, id: 'm4', name: N.giorgos, color: 'violet', loc: loc(at(516, 271), { bat: 38, ago: 26 * M }), place: 'p4', since: now - 1.4 * H },
  ];
  const ev = (id, ago, type, mid, o = {}) => ({ id, ts: now - ago, type, mid, name: members.find((m) => m.id === mid).name, ...o });
  const events = [
    ev(9, 12 * M, 'checkin', 'm3', { text: el ? 'Έρχομαι, 10 λεπτά' : 'On my way, 10 minutes' }),
    ev(8, 51 * M, 'arrive', 'm2', { place: N.cafe, icon: 'coffee' }), ev(7, 68 * M, 'arrive', 'm1', { place: N.cafe, icon: 'coffee' }),
    ev(6, 1.4 * H, 'arrive', 'm4', { place: N.gym, icon: 'gym' }), ev(5, 88 * M, 'leave', 'm1', { place: N.uni, icon: 'school' }),
    ev(4, 5.2 * H, 'arrive', 'm1', { place: N.uni, icon: 'school' }), ev(3, 22 * H, 'battery', 'm2', { bat: 14 }), ev(2, 26 * H, 'join', 'm3'),
  ];
  const me = { id: 'me', admin: true, mode: 'precise', resume: 0, prefs: { places: true, checkins: true, route: true }, ot: false, line: false, pinged: 0, push: false };
  const group = { id: 'DEMO22', name: N.g, code: 'DEMO22DEMO22' };

  // Eleni drives in from the east, over and over; everyone else mostly sits still.
  const path = ROADS.avenue.map(([x, y]) => at(x, y));
  let step = 0;
  const timer = setInterval(() => {
    step += 0.16;
    const total = path.length - 1, u = (step % (total * 2)), k = u > total ? total * 2 - u : u, i = Math.min(total - 1, Math.floor(k)), f = k - i;
    const m = members[3], a = path[i], b = path[i + 1];
    m.loc = loc({ lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f }, { bat: 92, spd: 8 + 3 * Math.sin(step * 2) });
    on({ t: 'loc', id: m.id, loc: m.loc, place: null, since: m.loc.ts, bg: true });
  }, 2000);

  const route = (mid) => {
    const pts = [], walk = (line, t0, dt, spd) => {
      let ts = t0;
      for (let i = 1; i < line.length; i++) for (let k = 0; k < 6; k++) {
        const a = at(...line[i - 1]), b = at(...line[i]);
        pts.push([(ts += dt), a.lat + ((b.lat - a.lat) * k) / 6, a.lon + ((b.lon - a.lon) * k) / 6, spd]);
      }
      return ts;
    };
    const stay = (p, a, b) => { for (let x = a; x <= b; x += 9 * M) pts.push([x, p.lat, p.lon, 0]); };
    if (mid === 'm3' || mid === 'me') return pts;
    stay(home, now - 7 * H, now - 5.5 * H);
    walk([[250, 268], [170, 366], [196, 322]], now - 5.4 * H, 45e3, 1.6);
    stay(uni, now - 5.2 * H, now - 90 * M);
    const end = walk([[196, 322], [222, 438], [270, 462], [330, 488], [392, 556]], now - 88 * M, 50e3, 1.5);
    stay(cafe, end, now);
    return pts;
  };

  let next = 100;
  const say = (type, o = {}) => on({ t: 'event', e: { id: ++next, ts: Date.now(), type, mid: 'me', name: N.me, ...o } });
  const mine = members[0];
  return {
    seat: { gid: 'DEMO22', mid: 'me', demo: true }, link: 'on', check() {}, close() { clearInterval(timer); },
    start() { on({ t: 'state', now: Date.now(), group, me, members, places, events, vapid: '' }); },
    send(d) {
      const act = {
        checkin: () => say('checkin', { text: d.text }),
        sos: () => { mine.sos = d.on ? Date.now() : 0; on({ t: 'member', m: { ...mine } }); say(d.on ? 'sos' : 'safe'); },
        mode: () => { me.mode = mine.mode = d.mode; me.resume = d.until || 0; on({ t: 'me', me: { ...me } }); on({ t: 'member', m: { ...mine, loc: d.mode === 'paused' ? null : mine.loc } }); },
        me: () => { Object.assign(mine, d.name && { name: d.name }, d.color && { color: d.color }, 'photo' in d && { photo: d.photo }); Object.assign(me.prefs, d.prefs); on({ t: 'member', m: { ...mine } }); on({ t: 'me', me: { ...me } }); },
        place: () => { const i = places.findIndex((p) => p.id === d.id), p = { ...d, id: d.id || 'p' + ++next }; i < 0 ? places.push(p) : (places[i] = p); on({ t: 'places', list: [...places] }); },
        unplace: () => { places.splice(places.findIndex((p) => p.id === d.id), 1); on({ t: 'places', list: [...places] }); },
        nudge: () => on({ t: 'nudged', to: d.to, ok: true }),
        route: () => on({ t: 'route', of: d.of, pts: route(d.of) }),
        rename: () => { group.name = d.name; on({ t: 'group', group: { ...group } }); },
      }[d.t];
      if (act) setTimeout(act, 60);
    },
  };
}
