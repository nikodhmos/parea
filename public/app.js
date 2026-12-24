import { dist, coarse, segments } from './geo.js';
import { t, setLang, getLang, guess, clock, far, fast, ago, when, day, lasted } from './i18n.js';
import { html, icon, face, patch, dialog, stack, closeAll, confirmBox, toast } from './ui.js';
import { call, Live } from './net.js';
import { MapView } from './mapview.js';
import { demoRoom } from './demo.js';
import qrcode from './vendor/qrcode.js';

const $ = (s) => document.querySelector(s);
const UA = navigator.userAgent;
const IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(UA);
const HOME = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IN_APP = /FBAN|FBAV|Instagram|Line\/|Viber|TikTok|musical_ly|Snapchat/i.test(UA);
const NATIVE = window.Native;                                    // present inside our Android app
const phone = () => { try { return JSON.parse(NATIVE.state()); } catch { return {}; } };
const PHONE = !!NATIVE || ANDROID || IOS;
const COLORS = ['blue', 'sky', 'teal', 'green', 'lime', 'amber', 'orange', 'rose', 'magenta', 'violet', 'brown', 'slate'];
const PLACE_ICONS = ['home', 'school', 'work', 'gym', 'coffee', 'bar', 'food', 'shop', 'heart', 'star'];
const MIN = 6e4, HOUR = 36e5, DAY = 864e5;

// ───────────── what this phone remembers ─────────────

const KEY = 'parea.1';
if (location.hostname === 'app.parea.invalid') {                  // the demo inside the Android app has no server
  window.mapWorker = URL.createObjectURL(await (await fetch('/vendor/maplibre-worker.js')).blob());
}
const saved = { lang: null, theme: 'auto', awake: false, geo: false, who: { name: '', color: 'blue', photo: null }, seats: [], at: null, later: {}, bg: false };
try { Object.assign(saved, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* private mode */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode */ } };
setLang(saved.lang || guess());

const rooms = new Map();
const ui = { tab: 'people', sel: null, draft: null, step: null, snap: 'half', busy: false, err: '' };
let view = null, noMap = false;
const room = () => rooms.get(saved.at);

// ───────────── a group ─────────────

class Room {
  constructor(seat) {
    this.seat = seat;
    this.members = new Map(); this.places = []; this.events = []; this.routes = {};
    this.me = null; this.group = { id: seat.gid, name: seat.name || 'Parea', code: '' };
    this.skew = 0; this.rang = new Set();
    this.recall();
    this.live = seat.demo ? demoRoom((d) => this.hear(d)) : new Live(seat, (d) => this.hear(d));
    this.live.start?.();
  }

  get now() { return Date.now() + this.skew; }
  get mine() { return this.members.get(this.seat.mid); }
  send(d) { this.live.send(d); }

  /** The last known picture, so the app opens with something even offline. */
  recall() {
    try {
      const c = JSON.parse(localStorage.getItem(`${KEY}.${this.seat.gid}`));
      if (!c || this.seat.demo) return;
      this.members = new Map(c.members.map((m) => [m.id, m]));
      Object.assign(this, { places: c.places, events: c.events, group: c.group, me: c.me });
    } catch { /* nothing saved */ }
  }

  memo(now) {
    if (this.seat.demo || (this.memoTimer && !now)) return;
    clearTimeout(this.memoTimer);
    this.memoTimer = setTimeout(() => {
      this.memoTimer = 0;
      if (rooms.get(this.seat.gid) !== this) return;
      try { localStorage.setItem(`${KEY}.${this.seat.gid}`, JSON.stringify({ members: [...this.members.values()], places: this.places, events: this.events.slice(0, 60), group: this.group, me: this.me })); } catch { /* full */ }
    }, now ? 0 : 4000);
  }

  hear(d) {
    const on = {
      link: () => {},
      state: () => {
        this.skew = d.now - Date.now();
        Object.assign(this, { group: d.group, me: d.me, places: d.places, events: d.events, vapid: d.vapid });
        this.members = new Map(d.members.map((m) => [m.id, m]));
        if (this.seat.name !== d.group.name) { this.seat.name = d.group.name; keep(); }
        if (!this.seat.demo) this.arrived();
      },
      loc: () => { const m = this.members.get(d.id); if (m) Object.assign(m, { loc: d.loc, place: d.place, since: d.since, bg: d.bg }); },
      member: () => {
        this.members.set(d.m.id, d.m);
        if (!d.m.sos && this.alarm?.mid === d.m.id) this.alarm.d.close();
      },
      members: () => { this.members = new Map(d.list.map((m) => [m.id, m])); },
      gone: () => { this.members.delete(d.id); if (ui.sel === d.id) ui.sel = null; },
      places: () => { this.places = d.list; },
      group: () => { this.group = d.group; this.seat.name = d.group.name; keep(); },
      me: () => { this.me = { ...this.me, ...d.me }; hold(); },
      event: () => { this.events.unshift(d.e); this.news(d.e); },
      route: () => { this.routes[d.of] = { ...d, got: Date.now() }; },
      nudge: () => { const m = this.members.get(d.from); toast(t('nudged', { n: m?.name }), { ic: 'ask', ms: 6000 }); geo.now(); },
      nudged: () => { const m = this.members.get(d.to); toast(d.ok ? t('asked', { n: m?.name }) : d.why === 'soon' ? t('askSoon') : t('askedSilent', { n: m?.name }), { ic: 'ask', ms: 5000 }); },
      ot: () => gotLink(this, d.url),
      ticket: () => gotTicket(this, d),
      oops: () => {},
      out: () => { leaveLocally(this); toast(t('removed', { g: this.group.name }), { ms: 6000 }); },
    }[d.t];
    if (!on) return;
    on();
    this.memo(d.t === 'state');
    if (rooms.get(this.seat.gid) === this) later();
  }

  /** Just connected: tell the server where we are and what this phone can do. */
  arrived() {
    this.send({ t: 'seen', on: !document.hidden });
    if (saved.who.lang !== getLang()) { saved.who.lang = getLang(); keep(); }
    this.send({ t: 'me', lang: getLang() });
    if (geo.fix) geo.push(true, this);
    if (pushState() === 'on') subscribe([this]);
    if (IOS && !HOME && !NATIVE && !(this.seat.home > Date.now() - 5 * DAY)) this.send({ t: 'ticket', home: true });
    if (NATIVE && saved.bg && !this.me.ot) this.send({ t: 'ot', on: true, line: true });
    hold();
  }

  /** Something happened in the group while the app is open. */
  news(e) {
    if (e.mid === this.seat.mid) return;
    const text = said(e);
    if (e.type === 'sos') return this.ring(e.mid);
    if (e.type === 'battery') return;
    toast(e.type === 'checkin' ? `${e.name}: ${e.text}` : text, { ic: EVENT_ICON[e.type], ms: 5000 });
  }

  ring(mid) {
    const m = this.members.get(mid), id = `${mid}.${m?.sos}`;
    if (!m || this.rang.has(id)) return;
    this.rang.add(id);
    navigator.vibrate?.([500, 200, 500, 200, 900]);
    beep();
    saved.at = this.seat.gid;
    const d = dialog(() => {
      const x = this.members.get(mid) || m;
      return html`<div class="alarm">${face(x, 'big')}<h2>${t('sosFrom', { n: x.name })}</h2><p>${status(this, { ...x, sos: 0 }).text}</p>
        <button class="btn main" data-do="showSos" data-id="${mid}">${icon('pin')}${t('showWhere')}</button><a class="btn" href="tel:112">${icon('phone')}${t('call112')}</a></div>`;
    }, { cls: 'small sosdlg', onClose: () => { this.alarm = null; } });
    this.alarm = { mid, d };
  }
}

function beep() {
  try {
    const a = new AudioContext(), o = a.createOscillator(), g = a.createGain();
    o.type = 'square'; o.connect(g); g.connect(a.destination);
    for (let i = 0; i < 6; i++) {
      o.frequency.setValueAtTime(i % 2 ? 660 : 880, a.currentTime + i * 0.28);
      g.gain.setValueAtTime(0.18, a.currentTime + i * 0.28);
      g.gain.setValueAtTime(0, a.currentTime + i * 0.28 + 0.2);
    }
    o.start(); o.stop(a.currentTime + 1.8);
  } catch { /* no sound before the first tap */ }
}

// ───────────── this phone's own position ─────────────

const geo = {
  state: 'off', fix: null, id: null, sent: null,

  wanted: () => [...rooms.values()].some((r) => r.seat.share !== false && !r.seat.demo && r.me?.mode !== 'paused'),

  async start(asked) {
    if (!navigator.geolocation) { this.state = 'denied'; return later(); }
    if (this.id !== null) return;
    if (!asked) {
      const p = NATIVE ? null : await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
      if (p) p.onchange = () => { this.stop(); this.start(); };
      if (p?.state === 'denied') { this.state = 'denied'; return later(); }
      if (!(NATIVE ? phone().loc !== 'none' : p ? p.state === 'granted' : saved.geo)) return;
    }
    if (this.id !== null) return;
    this.state = 'looking';
    later();
    this.id = navigator.geolocation.watchPosition((p) => this.got(p), (e) => this.lost(e), { enableHighAccuracy: true, maximumAge: 4000, timeout: 30000 });
  },

  stop() {
    if (this.id !== null) navigator.geolocation.clearWatch(this.id);
    this.id = null;
    this.state = 'off';
  },

  got(p) {
    const c = p.coords;
    if (!saved.geo) { saved.geo = true; keep(); }
    this.state = 'on';
    this.fix = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, spd: c.speed ?? undefined, hdg: Number.isFinite(c.heading) ? c.heading : undefined, ts: Math.min(p.timestamp || Date.now(), Date.now()) };
    this.push(false);
    later();
  },

  lost(e) {
    if (e.code === 1) { this.stop(); this.state = 'denied'; } else if (!this.fix) this.state = 'looking';
    later();
  },

  /** Send when they moved, or once a minute to say "still here". */
  push(force, only) {
    const f = this.fix, s = this.sent, n = Date.now();
    if (!f) return;
    if (!force && s) {
      const quiet = n - s.at, moved = dist(s, f);
      if (!(quiet > 55e3 || (quiet > 4000 && moved > Math.max(10, Math.min(f.acc * 0.5, 60))))) return;
    }
    this.sent = { at: n, lat: f.lat, lon: f.lon };
    for (const r of only ? [only] : rooms.values()) {
      if (r.seat.demo || r.seat.share === false || !r.me || r.me.mode === 'paused') continue;
      r.send({ t: 'loc', ...this.pack(r), ...power });
    }
  },

  pack(r) {
    const f = { ...this.fix, ts: this.state === 'on' && Date.now() - this.fix.ts < 10 * MIN ? Date.now() + r.skew : this.fix.ts + r.skew };
    return r.me.mode === 'approx' ? { ts: f.ts, ...coarse(f), acc: 1000 } : f;
  },

  /** A fresh position right now: on opening the app, or when a friend asks. */
  now() {
    if (this.id === null || !this.wanted()) return;
    navigator.geolocation.getCurrentPosition((p) => { this.got(p); this.push(true); }, () => {}, { enableHighAccuracy: true, maximumAge: 15e3, timeout: 15e3 });
  },
};

const power = {};
navigator.getBattery?.().then((b) => {
  const read = () => Object.assign(power, { bat: Math.round(b.level * 100), chg: b.charging });
  read(); b.onlevelchange = b.onchargingchange = read;
}).catch(() => {});

let lock = null;
async function awake() {
  NATIVE?.awake(saved.awake);
  if (saved.awake && !document.hidden) lock ??= await navigator.wakeLock?.request('screen').catch(() => null);
  else { lock?.release(); lock = null; }
  lock?.addEventListener('release', () => { lock = null; }, { once: true });
}

// ───────────── alerts ─────────────

function pushState() {
  if (NATIVE) return 'app';
  if (!('PushManager' in window) || !('Notification' in window)) return IOS && !HOME ? 'ios' : 'no';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && saved.push ? 'on' : 'off';
}

const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function subscribe(list) {
  try {
    const reg = await navigator.serviceWorker.ready, key = bytes(list[0].vapid);
    let sub = await reg.pushManager.getSubscription();
    const old = sub?.options.applicationServerKey && new Uint8Array(sub.options.applicationServerKey);
    if (old && (old.length !== key.length || old.some((b, i) => b !== key[i]))) { await sub.unsubscribe(); sub = null; }
    sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    for (const r of list) r.send({ t: 'push', sub: sub.toJSON() });
    return true;
  } catch { return false; }
}

async function alertsOn() {
  if ((await Notification.requestPermission()) !== 'granted') return later();
  saved.push = true;
  keep();
  if (!(await subscribe([...rooms.values()].filter((r) => r.vapid)))) { saved.push = false; keep(); toast(t('alertsNo')); }
  later();
}

async function alertsOff() {
  saved.push = false;
  keep();
  for (const r of rooms.values()) r.send({ t: 'push', sub: null });
  later();
}

// ───────────── sharing with the phone locked ─────────────

/** Inside our Android app: give it one private link per group and let it run. */
function background(on) {
  saved.bg = on;
  keep();
  for (const r of rooms.values()) if (!r.seat.demo) { r.seat.link = null; r.send({ t: 'ot', on: on && r.seat.share !== false, line: true }); }
  if (!on) NATIVE.end();
  later();
}

function gotLink(r, url) {
  if (NATIVE) {
    r.seat.link = url;
    keep();
    NATIVE.begin([...rooms.values()].map((x) => x.seat.link).filter(Boolean).join('\n'));
    hold();
  } else ui.link = url;
  later();
}

/** While every group is paused, the phone doesn't even look up where it is. */
function hold() {
  if (!NATIVE || !saved.bg) return;
  const all = [...rooms.values()].filter((r) => r.me && !r.seat.demo);
  if (!all.length) return;
  const paused = all.every((r) => r.me.mode === 'paused');
  const ends = all.map((r) => r.me.resume).filter(Boolean);
  NATIVE.hold(paused ? String(ends.length ? Math.min(...ends) : 0) : '-1');
}

window.nativeChanged = () => { if (geo.id === null && geo.wanted()) geo.start(); later(); };
window.nativeBack = () => {
  if (stack.length) return stack.at(-1).close(), true;
  if (ui.draft) return ACT.cancelPlace(), true;
  if (ui.sel) return ACT.back(), true;
  if (ui.step && ui.step !== 'hello') return ACT.stepBack(), true;
  return false;
};

function gotTicket(r, d) {
  if (d.home) {
    r.seat.home = Date.now();
    keep();
    $('link[rel=manifest]').href = `/m/${d.ticket}.webmanifest`;
  } else {
    ui.ticket = `${location.origin}/#t=${d.ticket}`;
    later();
  }
}

// ───────────── coming and going ─────────────

function enter(seat) {
  saved.seats = saved.seats.filter((s) => s.gid !== seat.gid || s.demo);
  if (!seat.demo) saved.seats.push(seat);
  saved.at = seat.gid;
  keep();
  rooms.get(seat.gid)?.live.close();
  rooms.set(seat.gid, new Room(seat));
  Object.assign(ui, { step: null, sel: null, draft: null, tab: 'people', err: '', busy: false, code: null, peek: null });
  fitted = false;
  document.body.classList.remove('out');
  later();
}

function leaveLocally(r) {
  r.live.close();
  rooms.delete(r.seat.gid);
  saved.seats = saved.seats.filter((s) => s.gid !== r.seat.gid);
  try { localStorage.removeItem(`${KEY}.${r.seat.gid}`); } catch { /* private mode */ }
  if (saved.at === r.seat.gid) saved.at = saved.seats[0]?.gid || null;
  if (NATIVE && saved.bg) {
    const links = [...rooms.values()].map((x) => x.seat.link).filter(Boolean);
    if (links.length) NATIVE.begin(links.join('\n')); else NATIVE.end();
  }
  Object.assign(ui, { sel: null, draft: null });
  if (!rooms.size) { ui.step = 'hello'; geo.stop(); }
  keep();
  closeAll();
  fitted = false;
  later();
}

/** Addresses: #join=CODE, #t=ONE-TIME-TICKET, #g=GROUP&p=PERSON, #demo */
async function address() {
  const q = new URLSearchParams(location.hash.slice(1));
  if (!location.hash) return;
  history.replaceState(null, '', location.pathname);
  if (q.has('demo')) return ACT.demo();
  if (q.has('join')) return look(q.get('join'));
  if (q.has('t')) {
    const ticket = q.get('t');
    if (saved.seats.some((s) => s.gid === ticket.slice(0, 6))) return;
    const r = await call('/api/claim', { ticket });
    if (r.error) return toast(t(r.error), { ms: 6000 });
    Object.assign(saved.who, { name: r.name, color: r.color, photo: r.photo });
    return enter({ gid: r.gid, mid: r.mid, token: r.token, name: r.group, share: matchMedia('(pointer: coarse)').matches });
  }
  const g = q.get('g');
  if (g && rooms.has(g)) {
    closeAll();
    saved.at = g;
    keep();
    later();
    const p = q.get('p');
    if (p && room().members.has(p) && p !== room().seat.mid) ACT.person({ id: p });
  }
}

async function look(text) {
  const code = (String(text).match(/join=([0-9A-Za-z-]+)/)?.[1] || String(text)).toUpperCase().replace(/[^0-9A-Z]/g, '');
  const known = saved.seats.find((s) => s.gid === code.slice(0, 6));
  if (known) { saved.at = known.gid; ui.step = null; closeAll(); return later(); }
  Object.assign(ui, { step: 'code', busy: true, err: '', code });
  later();
  const r = code.length === 12 ? await call(`/api/invite/${code}`) : { error: 'badcode' };
  Object.assign(ui, { busy: false, err: r.error || '', ...(!r.error && { step: 'join', peek: r }) });
  if (r.members?.some((m) => m.color === saved.who.color)) saved.who.color = COLORS.find((c) => !r.members.some((m) => m.color === c)) || saved.who.color;
  later();
}

// ───────────── words about people ─────────────

function near(r, m) {
  if (!m.loc) return '';
  const k = `${m.loc.lat.toFixed(4)},${m.loc.lon.toFixed(4)},${getLang()}`;
  return streets.get(k) || '';
}
const streets = new Map();

function status(r, m) {
  const l = m.loc, now = r.now;
  if (m.sos) return { text: t('needsHelp'), ic: 'sos', hot: true };
  if (m.mode === 'paused') return { text: t('paused'), ic: 'pause', dim: true };
  if (!l) return { text: t('noLoc'), ic: 'offline', dim: true };
  if (m.mode === 'approx') return { text: t('roughHere'), ic: 'rough' };
  const p = r.places.find((x) => x.id === m.place);
  const since = m.since && now - m.since > 5 * MIN ? when(m.since, now) : '';
  if (p) return { text: since ? `${p.name} · ${t('since', { t: since })}` : p.name, ic: p.icon };
  if (l.spd > 2.2 && now - l.ts < 2 * MIN) return { text: t('moving', { s: fast(l.spd) }), ic: 'go' };
  const s = near(r, m);
  if (s) return { text: t('near', { s }), ic: 'pin' };
  if (since) return { text: t('hereSince', { t: since }), ic: 'pin' };
  const me = here(r);
  return { text: me && m.id !== r.seat.mid ? t('away', { d: far(dist(me, l)) }) : t('updated', { t: ago(l.ts, now) }), ic: 'pin' };
}

/** Where I am: this phone's own fix when it's fresh, else what the group last heard. */
const here = (r) => (geo.fix && geo.state === 'on' && !r.seat.demo ? geo.fix : r.mine?.loc) || null;

const EVENT_ICON = { arrive: 'arrive', leave: 'leave', checkin: 'chat', join: 'join', left: 'leave', sos: 'sos', safe: 'safe', battery: 'battery' };
const said = (e) => ({
  arrive: () => t('evArrive', { n: e.name, p: e.place }), leave: () => t('evLeave', { n: e.name, p: e.place }), checkin: () => e.text,
  join: () => t('evJoin', { n: e.name }), left: () => t('evLeft', { n: e.name }), sos: () => t('evSos', { n: e.name }),
  safe: () => t('evSafe', { n: e.name }), battery: () => t('evBattery', { n: e.name, b: e.bat }),
}[e.type]?.() || '');

const cell = (l) => (l?.bat == null ? '' : html`<span class="cell${l.bat <= 15 && !l.chg ? ' low' : ''}"><svg viewBox="0 0 26 12" aria-hidden="true"><rect x="1" y="1" width="20" height="10" rx="3"/><rect class="lvl" x="3" y="3" width="${Math.max(1.5, (16 * l.bat) / 100).toFixed(1)}" height="6" rx="1.4"/><path d="M23.6 4.2v3.6"/></svg>${l.bat}%</span>`);
const others = (r) => [...r.members.values()].filter((m) => m.id !== r.seat.mid)
  .sort((a, b) => !!b.sos - !!a.sos || !!b.loc - !!a.loc || a.name.localeCompare(b.name));

// ───────────── the panel ─────────────

const card = (ic, title, why, acts) => html`<div class="card" data-k="card"><span class="ci">${icon(ic)}</span><div><b>${title}</b><p>${why}</p><div class="acts">${acts}</div></div></div>`;
const btn = (label, act, cls = '', extra = '') => html`<button class="btn ${cls}" data-do="${act}" data-v="${extra}">${label}</button>`;

/** The one thing worth doing next, never a pile of nags. */
function nextStep(r) {
  if (r.seat.demo) return '';
  const wants = r.seat.share !== false && r.me?.mode !== 'paused';
  if (wants && geo.state === 'denied') return card('lock', t('blocked'), t(NATIVE ? 'nbLocWhy' : IOS ? 'blockedIos' : ANDROID ? 'blockedAndroid' : 'blockedPc'), NATIVE ? btn(t('nbAllow'), 'nativeAsk', 'main', 'location') : '');
  if (wants && geo.state === 'off') return card('locate', t('shareAsk'), t('shareWhy'), btn(t('shareOn'), 'geoOn', 'main'));
  if (r.members.size < 2) return card('invite', t('alone'), t('aloneWhy'), btn(t('inviteBtn'), 'invite', 'main'));
  if (wants && !bgOn(r) && !saved.later.bg && PHONE) {
    return card('background', t('bgCard'), t(ANDROID && !NATIVE ? 'appWhy' : 'bgCardWhy'), [btn(ANDROID && !NATIVE ? t('appGet') : t('setUp'), 'background', 'main'), btn(t('later'), 'later', '', 'bg')]);
  }
  if (pushState() === 'off' && !saved.later.push) return card('bell', t('pushCard'), t('pushCardWhy'), [btn(t('allow'), 'alertsOn', 'main'), btn(t('later'), 'later', '', 'push')]);
  return '';
}
const bgOn = (r) => (NATIVE ? saved.bg && !!phone().on : !!(r.me?.ot && (r.me.pinged || r.me.line)));

function peopleTab(r) {
  const mode = r.me?.mode || 'precise', off = r.seat.share === false && !r.seat.demo && !bgOn(r);
  const line = off ? t('viewOnly') : mode === 'paused' ? (r.me.resume ? t('pausedUntil', { t: when(r.me.resume, r.now) }) : t('sharingPaused'))
    : geo.state === 'looking' && !r.mine?.loc ? t('noGps') : mode === 'approx' ? t('sharingRough') : t('sharingExact');
  return html`${nextStep(r)}
    <div class="rows">
      ${r.mine && html`<div class="person self" data-k="self"><button class="hit" data-do="person" data-id="${r.seat.mid}">${face(r.mine, mode === 'paused' ? 'off' : '')}<span class="txt"><b>${t('you')}</b><span class="sub">${line}</span></span></button>
        <button class="chip m-${mode}" data-do="${off ? 'shareHere' : 'mode'}">${icon(off ? 'play' : mode === 'paused' ? 'pause' : mode === 'approx' ? 'rough' : 'exact')}${off ? t('shareHere') : t(mode === 'paused' ? 'paused' : mode === 'approx' ? 'rough' : 'exact')}</button></div>`}
      ${others(r).map((m) => {
        const s = status(r, m), old = !m.loc || r.now - m.loc.ts > 30 * MIN;
        return html`<button class="person${old && !m.sos ? ' old' : ''}" data-k="${m.id}" data-do="person" data-id="${m.id}">${face(m)}<span class="txt"><b>${m.name}</b><span class="sub${s.hot ? ' hot' : ''}">${icon(s.ic)}<span>${s.text}</span></span></span>
          <span class="end">${m.loc && html`<span>${ago(m.loc.ts, r.now)}</span>`}${cell(m.loc)}</span></button>`;
      })}
    </div>
    ${r.members.size > 1 && html`<button class="btn wide" data-do="invite">${icon('invite')}${t('inviteBtn')}</button>`}`;
}

function placesTab(r) {
  return html`${!r.places.length && html`<p class="empty">${t('placesNone')}</p>`}
    <div class="rows">${r.places.map((p) => {
      const in_ = [...r.members.values()].filter((m) => m.place === p.id);
      return html`<button class="person" data-k="${p.id}" data-do="placeOpen" data-id="${p.id}"><span class="badge">${icon(p.icon)}</span><span class="txt"><b>${p.name}</b><span class="sub">${in_.length ? t(in_.length > 1 ? 'herePl' : 'hereNow', { n: in_.map((m) => (m.id === r.seat.mid ? t('you') : m.name)).join(', ') }) : t('nobody')}</span></span><span class="mini">${in_.slice(0, 3).map((m) => face(m, 'xs'))}</span>${icon('right', 'go')}</button>`;
    })}</div>
    <button class="btn wide" data-do="addPlace">${icon('plus')}${t('addPlace')}</button>`;
}

function activityTab(r) {
  if (!r.events.length) return html`<p class="empty">${t('actNone')}</p>`;
  let last = '';
  return html`<div class="feed">${r.events.map((e) => {
    const d = day(e.ts, r.now), head = d !== last && html`<h3 data-k="d${d}">${d}</h3>`, m = r.members.get(e.mid);
    last = d;
    return html`${head}<div class="ev e-${e.type}" data-k="e${e.id}">${m ? face(m, 'sm') : html`<span class="badge sm">${icon('leave')}</span>`}<p>${e.type === 'checkin' ? html`<b>${e.name}</b><span class="msg">${e.text}${e.place && html`<i> · ${e.place}</i>`}</span>` : said(e)}</p>${icon(EVENT_ICON[e.type] || 'info')}<time>${clock(e.ts)}</time></div>`;
  })}</div>`;
}

function personPane(r, m) {
  const mine = m.id === r.seat.mid, s = status(r, m), me = here(r), l = m.loc;
  const fact = (k, v) => v && html`<div><dt>${k}</dt><dd>${v}</dd></div>`;
  return html`<div class="who"><button class="round flat" data-do="back" aria-label="${t('back')}">${icon('back')}</button>${face(m, 'mid')}<div><h2>${mine ? t('you') : m.name}</h2><p class="sub${s.hot ? ' hot' : ''}">${s.text}</p></div></div>
    ${l && html`<dl class="facts">
      ${s.ic !== 'pin' && near(r, m) && m.mode === 'precise' && fact(icon('pin'), near(r, m))}
      ${!mine && me && fact(t('distance'), far(dist(me, l)))}
      ${fact(t('seen'), ago(l.ts, r.now))}
      ${l.spd > 2.2 && r.now - l.ts < 2 * MIN && fact(t('speed'), fast(l.spd))}
      ${l.bat != null && fact(t('battery'), html`${l.bat}%${l.chg && ` · ${t('charging')}`}`)}</dl>`}
    ${!mine && html`<div class="row two">${l ? html`<a class="btn main" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lon}">${icon('go')}${t('directions')}</a>` : ''}<button class="btn" data-do="nudge" data-id="${m.id}">${icon('ask')}${t('askWhere')}</button></div>`}
    <h3>${t('route')}</h3>${timeline(r, m)}
    ${r.me?.admin && !mine && html`<button class="btn wide quiet" data-do="kick" data-id="${m.id}">${icon('remove')}${t('removePerson')}</button>`}`;
}

function timeline(r, m) {
  const got = r.routes[m.id];
  if (!got) return html`<p class="empty">…</p>`;
  if (got.off) return html`<p class="empty">${t('routeOff', { n: m.name })}</p>`;
  if (m.mode !== 'precise' && m.id !== r.seat.mid) return html`<p class="empty">${t('routeHidden', { n: m.name })}</p>`;
  got.segs ||= segments(got.pts, r.now);
  if (!got.segs.length) return html`<p class="empty">${t('routeNone')}</p>`;
  return html`<ol class="line">${got.segs.map((s, i) => [s, i]).reverse().map(([s, i]) => {
    const span = s.open ? t('since', { t: when(s.start, r.now) }) : `${when(s.start, r.now)}–${clock(s.end)}`;
    if (s.kind === 'gap') return html`<li class="gap"><p>${t('gap')}</p><time>${span}</time></li>`;
    if (s.kind === 'trip') return html`<li class="trip"><p>${t('trip', { d: far(s.m) })}${s.top > 4.2 && html`<span>, ${t('top', { s: fast(s.top) })}</span>`}</p><time>${lasted(s.end - s.start)}</time></li>`;
    const p = r.places.map((x) => [dist(x, s), x]).filter(([d, x]) => d <= x.r + 40).sort((a, b) => a[0] - b[0])[0]?.[1];
    return html`<li class="stop"><button data-do="stopAt" data-i="${i}" data-id="${m.id}"><p>${p ? p.name : s.open ? t('stopNow') : t('stop')}</p><time>${span}${!s.open && html` · ${lasted(s.end - s.start)}`}</time></button></li>`;
  })}</ol>`;
}

function placePane() {
  const d = ui.draft;
  return html`<div class="form"><h2>${t(d.id ? 'editPlace' : 'addPlace')}</h2><p class="sub">${t('movePin')}</p>
    <label>${t('placeName')}<input id="placeName" maxlength="30" autocomplete="off" placeholder="${t('placeHint')}" value="${d.name}"></label>
    <div class="icons" role="group">${PLACE_ICONS.map((i) => html`<button class="${i === d.icon ? 'on' : ''}" data-do="placeIcon" data-v="${i}" aria-label="${i}" aria-pressed="${String(i === d.icon)}">${icon(i)}</button>`)}</div>
    <label>${t('size')} <output>${far(d.r)}</output><input id="placeSize" type="range" min="75" max="1000" step="25" value="${d.r}"></label>
    <div class="row two"><button class="btn" data-do="cancelPlace">${t('cancel')}</button><button class="btn main" data-do="savePlace">${t('save')}</button></div>
    ${d.id && html`<button class="btn wide quiet" data-do="deletePlace">${icon('trash')}${t('deletePlace')}</button>`}</div>`;
}

// ───────────── first screens ─────────────

const whoForm = (extra) => html`<label>${t('name')}<input id="whoName" maxlength="24" autocomplete="given-name" value="${saved.who.name}"></label>${extra}
  <fieldset><legend>${t('colour')}</legend><div class="swatches">${COLORS.map((c) => {
    const used = ui.peek?.members.some((m) => m.color === c);
    return html`<button type="button" data-do="colour" data-v="${c}" data-c="${c}" class="${c === saved.who.color ? 'on' : ''}" ${used ? 'disabled' : ''} aria-label="${c}" aria-pressed="${String(c === saved.who.color)}">${c === saved.who.color && icon('check')}</button>`;
  })}</div></fieldset>
  <div class="photo">${face({ name: saved.who.name || '?', ...saved.who }, 'mid')}<button type="button" class="btn" data-do="photo">${icon('camera')}${t(saved.who.photo ? 'photoChange' : 'photoAdd')}</button>${saved.who.photo && html`<button type="button" class="btn" data-do="noPhoto">${t('photoRemove')}</button>`}</div>`;

function welcome() {
  const err = ui.err && html`<p class="err" role="alert">${t(ui.err)}</p>`;
  const top = html`<button type="button" class="round flat" data-do="stepBack" aria-label="${t('back')}">${icon('back')}</button>`;
  const inApp = IN_APP && html`<div class="card"><span class="ci">${icon('info')}</span><div><p>${t('inApp', { b: IOS ? 'Safari' : 'Chrome' })}</p><div class="acts">${btn(t('copyLink'), 'copyHere')}</div></div></div>`;
  if (ui.step === 'code') return html`<form class="step" data-form="code">${top}<h1>${t('codeTitle')}</h1><p>${t('codeHint')}</p>${err}
    <label>${t('codeLabel')}<input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${ui.code || ''}"></label><button class="btn main wide" ${ui.busy ? 'disabled' : ''}>${ui.busy ? t('connecting') : t('next')}</button></form>`;
  if (ui.step === 'join') return html`<form class="step" data-form="join">${top}<h1>${t('joinTitle', { g: ui.peek.group })}</h1>
    <div class="crowd">${ui.peek.members.slice(0, 7).map((m) => face(m, 'sm'))}<span>${ui.peek.members.map((m) => m.name).slice(0, 4).join(', ')}${ui.peek.members.length > 4 ? ` +${ui.peek.members.length - 4}` : ''}</span></div>${inApp}
    <h2>${t('youTitle')}</h2>${whoForm()}<p class="promise">${icon('shield')}<span>${t('promise')}</span></p>${err}<button class="btn main wide" ${ui.busy ? 'disabled' : ''}>${ui.busy ? t('connecting') : t('join')}</button></form>`;
  if (ui.step === 'create') return html`<form class="step" data-form="create">${top}<h1>${t('start')}</h1>
    ${whoForm(html`<label>${t('groupName')}<input id="groupName" maxlength="30" autocomplete="off" placeholder="${t('groupHint')}"></label>`)}<p class="promise">${icon('shield')}<span>${t('promise')}</span></p>${err}<button class="btn main wide" ${ui.busy ? 'disabled' : ''}>${ui.busy ? t('connecting') : t('create')}</button></form>`;
  return html`<div class="hello"><h1>Parea</h1><p>${t('lead')}</p>${inApp}
    <button class="btn main wide" data-do="create">${t('start')}</button><button class="btn wide" data-do="haveCode">${t('haveInvite')}</button>
    <button class="btn wide quiet" data-do="demo">${t('tryDemo')}</button>
    <button class="lang" data-do="lang" data-v="${getLang() === 'el' ? 'en' : 'el'}">${icon('globe')}${getLang() === 'el' ? 'English' : 'Ελληνικά'}</button></div>`;
}

// ───────────── drawing it all ─────────────

let due = 0, fitted = false;
const later = () => { due ||= requestAnimationFrame(() => { due = 0; render(); }); };

function render() {
  const r = room();
  const dark = saved.theme === 'dark' || (saved.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name=theme-color]').content = dark ? '#1b1f25' : '#eff1f0';
  if (NATIVE?.theme && ui.dark !== dark) NATIVE.theme(dark);
  ui.dark = dark;
  if (!r) ui.step ||= 'hello';
  document.body.classList.toggle('out', !!ui.step);
  document.body.dataset.step = ui.step || '';
  document.body.dataset.me = r?.mine?.color || saved.who.color;
  if (ui.step) { patch($('#steps'), welcome()); for (const d of stack) d.redraw(); return; }

  const wait = r.live.link !== 'on';
  const helped = [...r.members.values()].filter((m) => m.sos);
  patch($('#top'), html`<button class="pill" data-do="groups" aria-label="${t('menu')}: ${r.group.name}"><span class="nm">${r.group.name}</span>${icon('down')}</button><span class="gap"></span>
    <button class="round" data-do="invite" aria-label="${t('inviteBtn')}">${icon('invite')}</button><button class="round" data-do="settings" aria-label="${t('settings')}">${icon('gear')}</button>`);
  patch($('#notes'), html`${r.seat.demo && html`<div class="note" data-k="demo"><span>${t('demoBar')}</span><button data-do="demoEnd">${t('demoEnd')}</button></div>`}
    ${wait && html`<div class="note" data-k="net">${icon('offline')}<span>${t(r.live.link === 'connecting' && !r.members.size ? 'connecting' : 'offline')}</span></div>`}
    ${helped.map((m) => (m.id === r.seat.mid ? html`<div class="note sos" data-k="sos-me"><span>${t('sosOn')}</span><button data-do="sosEnd">${t('sosEnd')}</button></div>`
      : html`<div class="note sos" data-k="sos-${m.id}">${icon('sos')}<span>${t('sosFrom', { n: m.name })}</span><button data-do="person" data-id="${m.id}">${t('show')}</button></div>`))}
    ${noMap && html`<div class="note" data-k="nomap"><span>${t('noMap')}</span></div>`}`);

  document.documentElement.style.setProperty('--notes', `${$('#notes').childElementCount ? $('#notes').offsetHeight + 10 : 0}px`);
  const m = ui.sel && r.members.get(ui.sel), pane = ui.draft ? 'place' : m ? 'person' : 'tabs';
  $('#sheet').dataset.pane = pane;
  patch($('#tabs'), pane !== 'tabs' ? '' : html`${['people', 'places', 'activity'].map((k) => html`<button role="tab" aria-selected="${String(ui.tab === k)}" class="${ui.tab === k ? 'on' : ''}" data-do="tab" data-v="${k}">${t(k)}</button>`)}`);
  patch($('#panel'), ui.draft ? placePane() : m ? personPane(r, m) : ui.tab === 'places' ? placesTab(r) : ui.tab === 'activity' ? activityTab(r) : peopleTab(r));
  patch($('#acts'), html`<button class="btn sosbtn" data-do="sos">${t('sos')}</button><button class="btn main" data-do="checkin">${icon('chat')}${t('checkin')}</button><span class="gap"></span>
    <button class="round" data-do="fit" aria-label="${t('fit')}">${icon('all')}</button><button class="round" data-do="locate" aria-label="${t('locate')}">${icon('locate')}</button>`);
  for (const d of stack) d.redraw();
  drawMap(r, dark);
}

function drawMap(r, dark) {
  const people = [...r.members.values()].map((m) => {
    const own = m.id === r.seat.mid, mode = own ? r.me?.mode : m.mode;
    const l = own && mode !== 'paused' && mode !== 'approx' && r.seat.share !== false ? here(r) : m.loc;
    if (!l || mode === 'paused') return null;
    const moving = l.spd > 2.2 && r.now - l.ts < 2 * MIN, old = r.now - l.ts > 30 * MIN;
    return { id: m.id, name: m.name, color: m.color, photo: m.photo, lat: l.lat, lon: l.lon, acc: l.acc, me: own, sos: m.sos, rough: mode === 'approx', old: old && !own, at: mode === 'precise' ? r.places.find((x) => x.id === m.place) : null,
      tag: moving && !own ? `${m.name} · ${fast(l.spd)}` : old && !own ? `${m.name} · ${ago(l.ts, r.now)}` : own ? t('me') : m.name };
  }).filter(Boolean);

  if (!view && !noMap) {
    const c = people.find((p) => p.me) || people[0] || saved.last;
    try {
      view = new MapView($('#map'), {
        dark, lang: getLang(), center: c && [c.lon, c.lat], zoom: c ? 13 : undefined,
        on: { person: (id) => ACT.person({ id }), pile: (ids) => pile(ids), place: (id) => ACT.placeOpen({ id }), tap: () => { if (ui.sel) ACT.back(); }, drag: () => { ui.follow = false; }, idle: named },
      });
      view.map.on('move', () => { if (ui.draft) { Object.assign(ui.draft, view.center()); view.draft = ui.draft; view.paint(); } });
      if (window.__test) window.__map = view;
      pads();
    } catch { noMap = true; later(); return; }
  }
  if (!view) return;
  view.look(dark, getLang());
  let route = null;
  const got = ui.sel && r.routes[ui.sel];
  if (got?.pts?.length) {
    got.segs ||= segments(got.pts, r.now);
    const lines = [[]];
    got.pts.forEach((p, i) => {
      const q = got.pts[i - 1];
      if (q && p[0] - q[0] > 20 * MIN && dist({ lat: p[1], lon: p[2] }, { lat: q[1], lon: q[2] }) > 400) lines.push([]);
      lines.at(-1).push([p[2], p[1]]);
    });
    route = { color: r.members.get(ui.sel)?.color, lines: lines.filter((l) => l.length > 1), stops: got.segs.filter((s) => s.kind === 'stop') };
  }
  view.update({ people, places: r.places, sel: ui.sel, route, draft: ui.draft });
  if (!fitted && people.length && !ui.draft) { fitted = true; pads(); view.fit(people, 15.5); }
  if (ui.sel && ui.follow) {
    const p = people.find((x) => x.id === ui.sel), k = p && `${p.lat},${p.lon}`;
    if (k && k !== ui.followed) { ui.followed = k; view.go(p); }
  }
  const mine = people.find((p) => p.me);
  if (mine && !r.seat.demo) saved.last = { lat: mine.lat, lon: mine.lon };
}

/** Several people on one spot: zoom in while that separates them, then just list them. */
function pile(ids) {
  const r = room(), ps = ids.map((id) => r.members.get(id)?.loc || here(r)).filter(Boolean);
  const spread = Math.max(...ps.map((p) => dist(ps[0], p)));
  if (spread > 40 && view.map.getZoom() < 17) return view.fit(ps, 18);
  dialog(() => html`<h2>${t('together', { n: ids.length })}</h2><div class="rows">${ids.map((id) => r.members.get(id)).filter(Boolean).map((m) => html`<button class="person" data-do="person" data-id="${m.id}">${face(m)}<span class="txt"><b>${m.id === r.seat.mid ? t('you') : m.name}</b><span class="sub">${status(r, m).text}</span></span></button>`)}</div>`);
}

/** Once the map has settled, read the street names of whoever is in view. */
function named() {
  const r = room();
  if (!r || !view || ui.step) return;
  let fresh = false;
  const b = view.map.getBounds();
  for (const m of r.members.values()) {
    if (!m.loc || m.mode !== 'precise' || !b.contains([m.loc.lon, m.loc.lat])) continue;
    const k = `${m.loc.lat.toFixed(4)},${m.loc.lon.toFixed(4)},${getLang()}`;
    if (streets.has(k)) continue;
    const s = view.street(m.loc);
    if (s) { streets.set(k, s); fresh = true; }
  }
  if (fresh) later();
}

// ───────────── the sheet ─────────────

const wide = matchMedia('(min-width: 860px)');
const sizes = () => { const H = innerHeight; return { peek: Math.min(196, H * 0.4), half: Math.round(H * 0.5), full: H - 76 }; };

function snap(to) {
  ui.snap = to;
  const s = $('#sheet');
  s.dataset.snap = to;
  if (!wide.matches) s.style.height = `${sizes()[to]}px`; else s.style.height = '';
  document.documentElement.style.setProperty('--sheet', wide.matches ? '0px' : `${Math.min(sizes()[to], sizes().half)}px`);
  pads();
}

function pads() {
  const top = $('#notes').childElementCount ? 76 + $('#notes').offsetHeight : 70;
  view?.setPad(wide.matches ? { top, right: 16, bottom: 24, left: 412 } : { top, right: 0, bottom: Math.min(sizes()[ui.snap], sizes().half) + 60, left: 0 });
}

{
  const grab = $('#grab'), sheet = $('#sheet');
  let from = null;
  grab.addEventListener('pointerdown', (e) => {
    if (wide.matches) return;
    from = { y: e.clientY, h: sheet.offsetHeight, at: performance.now(), moved: false };
    grab.setPointerCapture(e.pointerId);
    sheet.classList.add('drag');
  });
  grab.addEventListener('pointermove', (e) => {
    if (!from) return;
    const h = from.h + from.y - e.clientY;
    if (Math.abs(from.y - e.clientY) > 5) from.moved = true;
    sheet.style.height = `${Math.max(120, Math.min(sizes().full, h))}px`;
  });
  const drop = (e) => {
    if (!from) return;
    sheet.classList.remove('drag');
    const z = sizes(), h = sheet.offsetHeight, v = (from.y - e.clientY) / (performance.now() - from.at);
    if (!from.moved) snap(ui.snap === 'full' ? 'half' : ui.snap === 'half' ? 'full' : 'half');
    else if (Math.abs(v) > 0.5) snap(v > 0 ? (from.h < z.half - 20 ? 'half' : 'full') : from.h > z.half + 20 ? 'half' : 'peek');
    else snap(Object.keys(z).sort((a, b) => Math.abs(z[a] - h) - Math.abs(z[b] - h))[0]);
    from = null;
  };
  grab.addEventListener('pointerup', drop);
  grab.addEventListener('pointercancel', drop);
  grab.addEventListener('keydown', (e) => {
    const up = { ArrowUp: 1, ArrowDown: -1 }[e.key], all = ['peek', 'half', 'full'];
    if (up) { e.preventDefault(); snap(all[Math.max(0, Math.min(2, all.indexOf(ui.snap) + up))]); }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); snap(ui.snap === 'full' ? 'half' : 'full'); }
  });
}

// ───────────── dialogs ─────────────

const head = (title) => html`<header><h2>${title}</h2><button class="round flat" data-do="close" aria-label="${t('close')}">${icon('close')}</button></header>`;
const toggle = (on, act, v, label, why) => html`<button class="toggle" role="switch" aria-checked="${String(!!on)}" data-do="${act}" data-v="${v}"><span class="txt"><b>${label}</b>${why && html`<span class="sub">${why}</span>`}</span><i></i></button>`;
const item = (ic, label, sub, act, v = '') => html`<button class="item" data-do="${act}" data-v="${v}">${icon(ic)}<span class="txt"><b>${label}</b>${sub && html`<span class="sub">${sub}</span>`}</span>${icon('right', 'go')}</button>`;
const pick = (act, now, opts) => html`<div class="pick" role="radiogroup">${opts.map(([v, label]) => html`<button role="radio" aria-checked="${String(v === now)}" class="${v === now ? 'on' : ''}" data-do="${act}" data-v="${v}">${label}</button>`)}</div>`;

function qr(text) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return html`<svg class="qr" viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="QR"><path d="${d}"/></svg>`;
}

const inviteLink = (r) => `${location.origin}/#join=${r.group.code}`;
const pretty = (code) => (code.match(/.{1,4}/g) || []).join('-');

const DIALOG = {
  invite: (r) => html`${head(t('inviteTitle', { g: r.group.name }))}${r.group.code && qr(inviteLink(r))}<p class="code">${pretty(r.group.code)}</p>
    <div class="row two"><button class="btn main" data-do="shareLink">${icon('share')}${t('shareLink')}</button><button class="btn" data-do="copyInvite">${icon('copy')}${t('copyLink')}</button></div>
    <p class="hint">${t('inviteWhy')}</p>${r.me?.admin && html`<button class="btn wide quiet" data-do="recode">${icon('refresh')}${t('newCode')}</button>`}`,

  groups: () => html`${head(t('groups'))}<div class="rows">${[...rooms.values()].map((r) => html`<button class="person${r === room() ? ' now' : ''}" data-do="goGroup" data-id="${r.seat.gid}"><span class="faces">${[...r.members.values()].slice(0, 3).map((m) => face(m, 'sm'))}</span><span class="txt"><b>${r.group.name}</b><span class="sub">${r.members.size === 1 ? t('member1') : t('members', { n: r.members.size })}</span></span>${r === room() && icon('check')}</button>`)}</div>
    <div class="row two"><button class="btn" data-do="create">${icon('plus')}${t('newGroup')}</button><button class="btn" data-do="haveCode">${icon('link')}${t('joinOther')}</button></div>`,

  mode: (r) => {
    const m = r.me?.mode, opt = (v, ic, a, b) => html`<button class="item opt${m === v ? ' on' : ''}" role="radio" aria-checked="${String(m === v)}" data-do="setMode" data-v="${v}">${icon(ic)}<span class="txt"><b>${a}</b><span class="sub">${b}</span></span>${m === v && icon('check', 'go')}</button>`;
    return html`${head(t('shareTitle'))}<div class="list" role="radiogroup">${opt('precise', 'exact', t('mExact'), t('mExactWhy'))}${opt('approx', 'rough', t('mRough'), t('mRoughWhy'))}
      <div class="item opt${m === 'paused' ? ' on' : ''}">${icon('pause')}<span class="txt"><b>${t('mPause')}</b><span class="sub">${m === 'paused' ? (r.me.resume ? t('pausedUntil', { t: when(r.me.resume, r.now) }) : t('sharingPaused')) : t('mPauseWhy')}</span></span>${m === 'paused' && icon('check', 'go')}</div>
      <div class="pauses">${btn(t('p1h'), 'pause', '', '1')}${btn(t('pTomorrow'), 'pause', '', 'am')}${btn(t('pOff'), 'pause', '', '0')}</div></div>
      <div class="list">${toggle(r.me?.prefs.route, 'pref', 'route', t('keepRoute'), t('keepRouteWhy'))}${(PHONE || r.me?.ot) && !r.seat.demo && item('background', t('bgRow'), bgLine(r), 'background')}</div>`;
  },

  checkin: () => html`${head(t('checkinTo'))}<div class="quick">${['q1', 'q2', 'q3', 'q4'].map((k) => btn(t(k), 'say', '', t(k)))}</div>
    <form class="talk" data-form="say"><input id="sayText" maxlength="140" autocomplete="off" aria-label="${t('message')}" placeholder="${t('message')}"><button class="btn main">${t('send')}</button></form>`,

  sos: () => html`${head(t('sosTitle'))}<p>${t('sosWhy')}</p><button class="hold" id="hold"><span>${icon('sos')}${t('sosHold')}</span></button><p class="hint">${t('sosNote')}</p><a class="btn wide" href="tel:112">${icon('phone')}${t('call112')}</a>`,

  settings: (r) => {
    const p = pushState();
    return html`${head(t('settings'))}
      <div class="list">${item('edit', t('profile'), '', 'profile')}${item('exact', t('shareTitle'), t(r.me?.mode === 'paused' ? 'paused' : r.me?.mode === 'approx' ? 'rough' : 'exact'), 'mode')}${PHONE && !r.seat.demo && item('background', t('bgRow'), bgLine(r), 'background')}</div>
      <h3>${t('alerts')}</h3><div class="list">${p !== 'app' && toggle(p === 'on', p === 'on' ? 'alertsOff' : 'alertsOn', '', t(p === 'on' ? 'alertsOn' : 'alertsOff'), { blocked: t('alertsBlocked'), ios: t('alertsIos'), no: t('alertsNo') }[p])}
        ${toggle(r.me?.prefs.places, 'pref', 'places', t('aPlaces'))}${toggle(r.me?.prefs.checkins, 'pref', 'checkins', t('aCheckins'), t('aSos'))}</div>
      <h3>${t('theme')}</h3>${pick('theme', saved.theme, [['auto', t('auto')], ['light', t('light')], ['dark', t('dark')]])}
      <h3>${t('language')}</h3>${pick('lang', getLang(), [['el', 'Ελληνικά'], ['en', 'English']])}
      <div class="list">${toggle(saved.awake, 'awake', '', t('awake'), t('awakeWhy'))}${canInstall() && item('download', t('install'), '', 'install')}${!r.seat.demo && item('device', t('otherDevice'), '', 'other')}</div>
      <h3>${r.group.name}</h3><div class="list">${r.me?.admin && item('edit', t('rename'), '', 'rename')}${!r.seat.demo && item('out', t('leave'), '', 'leave')}</div>
      <details><summary>${t('privacy')}</summary><p>${t('privacyText')}</p></details>`;
  },

  profile: () => html`${head(t('youTitle'))}<form data-form="profile" class="form">${whoForm()}<button class="btn main wide">${t('save')}</button></form>`,
  rename: (r) => html`${head(t('rename'))}<form data-form="rename" class="form"><label>${t('groupName')}<input id="newName" maxlength="30" autocomplete="off" value="${r.group.name}"></label><button class="btn main wide">${t('save')}</button></form>`,
  other: () => html`${head(t('otherDevice'))}${ui.ticket ? qr(ui.ticket) : html`<p class="empty">…</p>`}<p>${t('otherWhy')}</p><button class="btn wide" data-do="copyTicket">${icon('copy')}${t('copyLink')}</button>`,
  installIos: () => html`${head(t('install'))}<p>${t('installIos')}</p>`,

  background(r) {
    if (NATIVE) {
      const s = phone(), need = (ok, ic, a, b, what) => html`<div class="item">${icon(ok ? 'check' : ic, ok ? 'ok' : '')}<span class="txt"><b>${a}</b>${!ok && html`<span class="sub">${b}</span>`}</span>${!ok && btn(t('nbAllow'), 'nativeAsk', '', what)}</div>`;
      return html`${head(t('bgTitle'))}<p>${t('nbWhy')}</p><div class="list">${need(s.loc !== 'none', 'locate', t('nbLoc'), t('nbLocWhy'), 'location')}${need(s.alerts, 'bell', t('nbAlerts'), t('nbAlertsWhy'), 'alerts')}${need(s.loc === 'always', 'pin', t('nbAlways'), t('nbAlwaysWhy'), 'always')}${need(s.battery, 'battery', t('nbBattery'), t('nbBatteryWhy'), 'battery')}</div>
        ${saved.bg && s.on ? html`<p class="good">${icon('check')}${t('nbIsOn')}</p>` : ''}<button class="btn wide ${saved.bg && s.on ? '' : 'main'}" data-do="bgSwitch" ${s.loc === 'none' ? 'disabled' : ''}>${t(saved.bg && s.on ? 'nbStop' : 'nbStart')}</button><p class="hint">${t('bgPause')}</p>`;
    }
    const step = (n, title, why, act) => html`<li><b>${title}</b>${why && html`<p>${why}</p>`}${act}</li>`;
    if (ANDROID) return html`${head(t('appGet'))}<p>${t('appWhy')}</p><ol class="steps">${step(1, t('appStep1'), t('appStep1Why'), html`<a class="btn main" href="/parea.apk" download="parea.apk">${icon('download')}${t('appDownload')}</a>`)}${step(2, t('appStep2'), t('appStep2Why'), ui.ticket && html`<a class="btn" href="parea://open?u=${encodeURIComponent(ui.ticket)}">${icon('play')}${t('appOpen')}</a>`)}</ol>`;
    const on = r.me?.ot && r.me.pinged;
    return html`${head(t('bgTitle'))}<p>${t('bgWhy')}</p>${on ? html`<p class="good">${icon('check')}${t('bgOk')}</p>` : ''}<ol class="steps">
      ${step(1, t('bg1'), '', html`<a class="btn" target="_blank" rel="noopener" href="https://apps.apple.com/app/id692424691">${icon('download')}App Store</a>`)}
      ${step(2, t('bg2'), t('bg2Why'), html`<button class="btn main" data-do="copyOt">${icon('copy')}${t(r.me?.ot && !ui.link ? 'bgNew' : 'bg2Btn')}</button>`)}${step(3, t('bg3'), t('bg3Ios'))}${step(4, t('bg4'), t('bg4Ios'))}${step(5, t('bg5'), t('bg5Why'))}</ol>
      <p class="hint">${t('bgPause')}</p>${r.me?.ot && html`<button class="btn wide quiet" data-do="otOff">${t('bgStop')}</button>`}`;
  },
};
const bgLine = (r) => (NATIVE ? t(bgOn(r) ? 'nbIsOn' : 'nbRow') : r.me?.ot ? (r.me.pinged ? t('bgRowOn', { t: ago(r.me.pinged, r.now) }) : t('bgRowWait')) : t('bgRowOff'));
const open = (name, opts) => { const r = room(); return dialog(() => (rooms.has(r?.seat.gid) || !r ? DIALOG[name](r) : ''), { cls: name, ...opts }); };

let installer = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installer = e; later(); });
const canInstall = () => !HOME && !NATIVE && (installer || IOS);

// ───────────── what buttons do ─────────────

const copy = async (text) => {
  try { if (NATIVE) NATIVE.copy(text); else await navigator.clipboard.writeText(text); toast(t('copied'), { ic: 'check' }); }
  catch { toast(text, { ms: 9000 }); }
};

const ACT = {
  close: (d, el) => el.closest('dialog').close(),
  tab: (d) => { ui.tab = d.v; $('#panel').scrollTop = 0; if (ui.snap === 'peek') snap('half'); later(); },
  person({ id }) {
    closeAll();
    const r = room();
    Object.assign(ui, { sel: id, follow: true, followed: null, draft: null });
    if (r.seat.demo || !(r.routes[id]?.got > Date.now() - MIN)) r.send({ t: 'route', of: id });
    if (ui.snap !== 'half') snap('half');
    $('#panel').scrollTop = 0;
    later();
  },
  back: () => { ui.sel = null; $('#panel').scrollTop = 0; later(); },
  stopAt: ({ id, i }) => { ui.follow = false; view?.go(room().routes[id].segs[i], 16); },
  nudge: ({ id }) => room().send({ t: 'nudge', to: id }),
  showSos: ({ id }) => ACT.person({ id }),
  fit: () => { ui.sel = null; later(); pads(); const r = room(); view?.fit([...r.members.values()].map((m) => (m.id === r.seat.mid ? here(r) : m.loc)).filter(Boolean)); },
  locate: () => { const r = room(), me = r.me?.mode !== 'paused' && here(r); if (me) { ui.follow = false; view?.go(me, 16); } else if (geo.state === 'off' && !r.seat.demo) ACT.geoOn(); },

  geoOn: () => { if (NATIVE && phone().loc === 'none') NATIVE.ask('location'); else geo.start(true); },
  shareHere: () => { room().seat.share = true; keep(); geo.start(true); later(); },
  later: (d) => { saved.later[d.v] = true; keep(); later(); },
  alertsOn, alertsOff,
  pref: (d) => { const r = room(); r.me.prefs[d.v] = !r.me.prefs[d.v]; r.send({ t: 'me', prefs: { [d.v]: r.me.prefs[d.v] } }); if (d.v === 'route') delete r.routes[r.seat.mid]; later(); },

  mode: () => open('mode'),
  setMode: (d) => { const r = room(); r.me.mode = d.v; r.me.resume = 0; r.send({ t: 'mode', mode: d.v }); hold(); geo.start(); setTimeout(() => geo.push(true, r), 150); later(); },
  pause: (d) => {
    const r = room(), am = new Date(r.now);
    am.setHours(8, 0, 0, 0);
    if (am <= r.now) am.setDate(am.getDate() + 1);
    const until = d.v === '1' ? r.now + HOUR : d.v === 'am' ? +am : 0;
    Object.assign(r.me, { mode: 'paused', resume: until });
    r.send({ t: 'mode', mode: 'paused', until });
    hold();
    later();
  },

  checkin: () => { open('checkin'); },
  say: (d, el) => { const text = String(d.v || '').trim(); if (!text) return; room().send({ t: 'checkin', text }); el.closest('dialog').close(); toast(t('sent'), { ic: 'check' }); },
  sos: () => { const d = open('sos'); holdToSend(d.querySelector('#hold'), () => { d.close(); sendSos(); }); },
  sosEnd: () => room().send({ t: 'sos', on: false }),

  addPlace: () => { const c = view ? view.center() : here(room()); if (!c) return; Object.assign(ui, { draft: { name: '', icon: 'home', r: 150, ...c }, sel: null }); snap('half'); view?.go(c, Math.max(15, view.map.getZoom())); later(); },
  placeOpen: ({ id }) => {
    const p = room().places.find((x) => x.id === id);
    if (!p) return;
    Object.assign(ui, { draft: { ...p }, sel: null });
    snap('half');
    view?.go(p, Math.min(16.5, 15.6 - Math.log2(p.r / 150)));
    later();
  },
  placeIcon: (d) => { ui.draft.icon = d.v; later(); },
  cancelPlace: () => { ui.draft = null; later(); },
  savePlace: () => {
    const d = ui.draft, name = $('#placeName').value.trim();
    if (!name) return $('#placeName').focus();
    room().send({ t: 'place', id: d.id, name, icon: d.icon, lat: d.lat, lon: d.lon, r: d.r });
    Object.assign(ui, { draft: null, tab: 'places' });
    later();
  },
  deletePlace: () => { room().send({ t: 'unplace', id: ui.draft.id }); ui.draft = null; later(); },

  invite: () => open('invite'),
  shareLink: async () => {
    const r = room(), text = `${t('inviteText', { g: r.group.name })} ${inviteLink(r)}`;
    if (NATIVE) return NATIVE.share(text);
    if (navigator.share) return navigator.share({ text }).catch(() => {});
    copy(text);
  },
  copyInvite: () => copy(inviteLink(room())),
  copyHere: () => copy(ui.code ? `${location.origin}/#join=${ui.code}` : location.origin),
  recode: async () => { if (await confirmBox({ text: t('newCodeSure'), yes: t('reset'), no: t('cancel') })) room().send({ t: 'recode' }); },

  groups: () => open('groups'),
  goGroup: ({ id }) => { closeAll(); saved.at = id; keep(); Object.assign(ui, { sel: null, draft: null }); fitted = false; later(); },
  create: () => { closeAll(); Object.assign(ui, { step: 'create', err: '', peek: null }); later(); },
  haveCode: () => { closeAll(); Object.assign(ui, { step: 'code', err: '', code: null, peek: null }); later(); },
  stepBack: () => { Object.assign(ui, { step: ui.step === 'join' ? 'code' : rooms.size ? null : 'hello', err: '', busy: false }); later(); },
  demo: () => enter({ gid: 'DEMO22', mid: 'me', demo: true }),
  demoEnd: () => { if (location.hostname === 'app.parea.invalid') return NATIVE.connect('start'); const r = rooms.get('DEMO22'); if (r) leaveLocally(r); },

  settings: () => open('settings'),
  profile: () => { const m = room().mine; if (m) saved.who = { ...saved.who, name: m.name, color: m.color, photo: m.photo }; ui.peek = null; open('profile'); },
  colour: (d) => { saved.who.color = d.v; keepName(); later(); },
  photo: () => $('#file').click(),
  noPhoto: () => { saved.who.photo = null; keepName(); later(); },
  rename: () => open('rename'),
  theme: (d) => { saved.theme = d.v; keep(); later(); },
  lang: (d) => { saved.lang = d.v; setLang(d.v); keep(); for (const r of rooms.values()) if (!r.seat.demo) r.send({ t: 'me', lang: d.v }); later(); },
  awake: () => { saved.awake = !saved.awake; keep(); awake(); later(); },
  install: async () => { if (IOS) return open('installIos'); installer?.prompt(); installer = null; later(); },
  other: () => { ui.ticket = null; room().send({ t: 'ticket' }); open('other'); },
  copyTicket: () => ui.ticket && copy(ui.ticket),
  leave: async () => {
    const r = room();
    if (!(await confirmBox({ text: t('leaveSure', { g: r.group.name }), yes: t('leave'), no: t('cancel'), danger: true }))) return;
    r.send({ t: 'leave' });
    setTimeout(() => rooms.has(r.seat.gid) && leaveLocally(r), 700);
  },
  kick: async ({ id }) => {
    const r = room(), m = r.members.get(id);
    if (await confirmBox({ text: t('removeSure', { n: m.name }), yes: t('remove'), no: t('cancel'), danger: true })) { ui.sel = null; r.send({ t: 'kick', id }); }
  },

  background: () => { ui.link = ui.ticket = null; if (ANDROID && !NATIVE) room().send({ t: 'ticket' }); open('background'); },
  bgSwitch: () => { const on = saved.bg && phone().on; background(!on); setTimeout(later, 900); },
  nativeAsk: (d) => NATIVE.ask(d.v),
  copyOt: async () => {
    if (ui.link) return copy(ui.link);
    room().send({ t: 'ot', on: true });
    for (let i = 0; i < 40 && !ui.link; i++) await new Promise((r) => setTimeout(r, 100));
    if (ui.link) copy(ui.link);
  },
  otOff: () => { ui.link = null; room().send({ t: 'ot', on: false }); },
};

const keepName = () => { const n = $('dialog #whoName') || $('#whoName'); if (n) saved.who.name = n.value; };

function sendSos() {
  const r = room();
  const go = () => r.send({ t: 'sos', on: true, ...(geo.fix && { loc: { ...geo.fix, ts: Date.now() + r.skew } }) });
  if (geo.id === null && !r.seat.demo) geo.start(true);
  go();
  geo.now();
}

/** Hold for a second and a half, so an SOS never goes out from a pocket. */
function holdToSend(el, done) {
  let timer;
  const start = (e) => { if (e.type === 'keydown' && (e.repeat || !['Enter', ' '].includes(e.key))) return; e.preventDefault(); el.classList.add('down'); navigator.vibrate?.(40); clearTimeout(timer); timer = setTimeout(() => { navigator.vibrate?.(200); done(); }, 1500); };
  const stop = () => { el.classList.remove('down'); clearTimeout(timer); };
  el.addEventListener('pointerdown', start);
  for (const e of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) el.addEventListener(e, stop);
  el.addEventListener('keydown', start);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-do]');
  if (el && !el.disabled) ACT[el.dataset.do]?.(el.dataset, el);
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'placeSize') { ui.draft.r = +e.target.value; later(); }
  if (e.target.id === 'placeName') ui.draft.name = e.target.value;
  if (e.target.id === 'whoName') { saved.who.name = e.target.value; later(); }
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const what = e.target.dataset.form, val = (id) => (e.target.querySelector(id)?.value || '').trim();
  if (what === 'code') return look(val('#code'));
  if (what === 'say') return ACT.say({ v: val('#sayText') }, e.target);
  if (what === 'rename') { if (val('#newName')) room().send({ t: 'rename', name: val('#newName') }); return e.target.closest('dialog').close(); }
  const name = val('#whoName');
  if (!name) return e.target.querySelector('#whoName').focus();
  saved.who.name = name;
  keep();
  const who = { name, color: saved.who.color, photo: saved.who.photo, lang: getLang() };
  if (what === 'profile') { room().send({ t: 'me', ...who }); return e.target.closest('dialog').close(); }
  if (ui.busy) return;
  Object.assign(ui, { busy: true, err: '' });
  later();
  const r = what === 'join' ? await call('/api/join', { code: ui.code, ...who }) : await call('/api/groups', { group: val('#groupName') || 'Parea', ...who });
  ui.busy = false;
  if (r.error) { ui.err = r.error; return later(); }
  rooms.get('DEMO22')?.live.close();
  rooms.delete('DEMO22');
  enter({ gid: r.gid, mid: r.mid, token: r.token, name: r.group, share: true });
  geo.start();
});

$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const img = await createImageBitmap(f), c = document.createElement('canvas'), s = Math.min(img.width, img.height);
    c.width = c.height = 160;
    c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 160, 160);
    keepName();
    saved.who.photo = c.toDataURL('image/jpeg', 0.82);
    keep();
    later();
  } catch { /* not a picture this browser can read */ }
});

// ───────────── keeping things fresh ─────────────

document.addEventListener('visibilitychange', () => {
  for (const r of rooms.values()) { r.send({ t: 'seen', on: !document.hidden }); if (!document.hidden) r.live.check(true); }
  if (!document.hidden) { geo.now(); awake(); later(); }
});
addEventListener('online', () => { for (const r of rooms.values()) r.live.check(true); });
addEventListener('offline', later);
addEventListener('hashchange', address);
addEventListener('pageshow', (e) => { if (e.persisted) for (const r of rooms.values()) r.live.check(true); });
addEventListener('resize', () => { snap(ui.snap); later(); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', later);
wide.addEventListener('change', () => snap(ui.snap));
setInterval(() => { for (const r of rooms.values()) r.live.check(); }, 25e3);
setInterval(() => { if (!document.hidden) { if (geo.sent && Date.now() - geo.sent.at > 55e3) geo.now(); later(); } }, 15e3);

if ('serviceWorker' in navigator && location.hostname !== 'app.parea.invalid') {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.open) location.hash = e.data.open.replace(/^.*#/, ''); });
}

for (const seat of saved.seats) rooms.set(seat.gid, new Room(seat));
if (!rooms.has(saved.at)) saved.at = saved.seats[0]?.gid || null;
snap('half');
awake();
if (rooms.size) geo.start();
if (NATIVE && saved.bg) { const links = saved.seats.map((s) => s.link).filter(Boolean); if (links.length) NATIVE.begin(links.join('\n')); }
render();
address();
document.documentElement.classList.add('ready');
