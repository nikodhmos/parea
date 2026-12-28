import { dist, coarse } from './geo.js';
import { t, setLang, getLang, guess, clock, far, fast, ago, since, when, day, short } from './i18n.js';
import { html, icon, face, patch, dialog, stack, closeAll, confirmBox, toast } from './ui.js';
import { call, Live } from './net.js';
import { MapView } from './mapview.js';
import { steady } from './steady.js';
import { daysOf, story, bar, lines, dayName } from './history.js';
import * as streets from './streets.js';
import { around, choose } from './roads.js';
import { demoRoom } from './demo.js';
import { morse, hush as still, burst } from './fx.js';
import { crop } from './photo.js';
import * as talk from './friends.js';
import { whyNot, roll, rows, lacks, fixes, trial } from './ready.js';
import * as towns from './towns.js';
import * as compass from './heading.js';
import { LATEST } from './version.js';
import { WEB, TUNED } from './web.js';
import qrcode from './vendor/qrcode.js';

const $ = (s) => document.querySelector(s);
const UA = navigator.userAgent;
const IOS = /iPhone|iPad|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const ANDROID = /Android/.test(UA);
const HOME = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IN_APP = /FBAN|FBAV|Instagram|Line\/|Viber|TikTok|musical_ly|Snapchat/i.test(UA);
const NATIVE = window.Native;                                    // present inside our Android app
const phone = () => { try { return JSON.parse(NATIVE.state()); } catch { return {}; } };
const APP = NATIVE ? phone().v || 1 : 0;                           // which version of the Android app this is
/**
 * A friend's SOS, for so long. A page is only as loud as music is on that phone;
 * the Android app rings like an alarm clock, and by itself: that this page asks
 * for it as well only matters if the phone hasn't heard of that SOS.
 */
const alarm = (once, ms = 75e3) => { const n = once ? 1 : Math.ceil(ms / 3740); if (APP >= 7 && !once) NATIVE.sound(ms); else if (APP >= 6) NATIVE.ring(once); morse(n, APP >= 6 ? 0 : 0.5); };
/** My own SOS has gone out. In the Android app this is an alarm as well: from the page it would be as quiet as music is just now. */
const sent = (loud) => (APP >= 6 ? alarm(true) : morse(1, loud));
/** It would make no sound here, so nobody is told that it does: whoever carries this phone has asked not to be disturbed. */
const mute = () => APP >= 7 && !!phone().dnd;
/** Is there any SOS left on this screen that nobody has done something about? Then the sound goes on. */
const quiet = (tag) => { if (APP >= 7) NATIVE.saw(tag); if ([...rooms.values()].some((r) => r.alarms?.size)) return; still(); if (APP === 6) NATIVE.hush(); };
const PHONE = !!NATIVE || ANDROID || IOS;
const HAND = () => matchMedia('(pointer: coarse)').matches;            // something people carry with them, not a computer on a desk
const COLORS = ['blue', 'sky', 'teal', 'green', 'lime', 'amber', 'orange', 'rose', 'magenta', 'violet', 'brown', 'slate'];
const PLACE_ICONS = ['home', 'school', 'work', 'gym', 'coffee', 'bar', 'food', 'shop', 'heart', 'star'];
const EMOJI = ['👋', '❤️', '😂', '👍', '🔥', '😘', '🎉', '😮', '😢', '😡', '🙏', '👀', '☕', '🍺', '🍕', '🎮', '🚗', '🏃', '💤', '✅'];
const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
const STALE = 5 * MIN;                                             // older than this, a position is shown as an old one

// ───────────── what this phone remembers ─────────────

const KEY = 'parea.1';
if (location.hostname === 'app.parea.invalid') {                  // the demo inside the Android app has no server
  window.mapWorker = URL.createObjectURL(await (await fetch('/vendor/maplibre-worker.js')).blob());
}
const saved = { lang: null, theme: 'auto', awake: false, photo: true, geo: false, who: { name: '', color: 'blue', photo: null }, seats: [], at: null, later: {}, todo: {}, out: {}, rang: [], leaving: [], sosSound: true, owner: null, read: {} };
try { Object.assign(saved, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* private mode */ }
if ('bg' in saved) { for (const s of saved.seats) s.bg ??= saved.bg; delete saved.bg; }                          // there used to be one switch for all groups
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
    this.members = new Map(); this.places = []; this.events = []; this.chat = []; this.routes = {}; this.drives = {};
    this.me = null; this.group = { id: seat.gid, name: seat.name || 'Parea', code: '' };
    this.skew = 0; this.moods = new Map(); this.ships = new Map(); this.on = new Map(); this.alarms = new Map();
    this.recall();
    this.live = seat.demo ? demoRoom((d) => this.hear(d)) : new Live(seat, (d) => this.hear(d));
    this.live.start?.();
  }

  get now() { return Date.now() + this.skew; }
  get mine() { return this.members.get(this.seat.mid); }
  send(d) { this.live.send(d); }

  /** Words and emoji that the server hasn't confirmed yet. They stay on this phone, with the time they were written, also if the app is closed. */
  get out() { return saved.out[this.seat.gid] || []; }
  set out(list) { if (list.length) saved.out[this.seat.gid] = list; else delete saved.out[this.seat.gid]; keep(); }
  utter({ at, ...m }) { return this.live.now?.({ ...m, age: Date.now() - at }); }

  /** The last known picture, so the app opens with something even offline. */
  recall() {
    try {
      const c = JSON.parse(localStorage.getItem(`${KEY}.${this.seat.gid}`));
      if (!c || this.seat.demo) return;
      this.members = new Map(c.members.map((m) => [m.id, m]));
      Object.assign(this, { places: c.places, events: c.events, chat: c.chat || [], group: c.group, me: c.me });
    } catch { /* nothing saved */ }
  }

  memo(now) {
    if (this.seat.demo || (this.memoTimer && !now)) return;
    clearTimeout(this.memoTimer);
    this.memoTimer = setTimeout(() => {
      this.memoTimer = 0;
      if (rooms.get(this.seat.gid) !== this) return;
      try { localStorage.setItem(`${KEY}.${this.seat.gid}`, JSON.stringify({ members: [...this.members.values()], places: this.places, events: this.events.slice(0, 60), chat: this.chat.slice(0, 80), group: this.group, me: this.me })); } catch { /* full */ }
    }, now ? 0 : 4000);
  }

  hear(d) {
    const on = {
      link: () => { if (this.live?.link === 'on') insist(this); },
      state: () => {
        this.skew = d.now - Date.now();
        ui.latest = Math.max(d.apk || 0, LATEST);
        if (d.web > WEB) { ui.web = d.web; setTimeout(renew, 1200); }
        Object.assign(this, { group: d.group, me: d.me, places: d.places, events: d.events, chat: d.chat || [], vapid: d.vapid, sky: d.sky });
        this.members = new Map(d.members.map((m) => [m.id, m]));
        this.asked = 0;
        if (this.seat.name !== d.group.name) { this.seat.name = d.group.name; keep(); }
        confirmed(this);
        if (!this.seat.demo) this.arrived();
        if (ui.goal?.g === this.seat.gid) { const { chat, p } = ui.goal; ui.goal = null; if (chat) ACT.chat({ id: chat }); else if (this.members.has(p) && p !== this.seat.mid) ACT.person({ id: p }); }
        setTimeout(offer, 900);
        for (const m of this.out) this.utter(m);
        if (this === room()) retrace(this, true);
        for (const m of d.members) if (m.sos && m.id !== this.seat.mid) this.ring(m.id);
        tidy(this);
      },
      loc: () => {
        const m = this.members.get(d.id);
        if (!m) return;
        const went = m.place !== d.place || m.since !== d.since;
        Object.assign(m, { loc: d.loc, place: d.place, since: d.since, off: d.off, bg: d.bg, fake: false, lost: d.lost || null, heard: this.now });
        if (ui.sel === d.id && this === room()) retrace(this, went);
      },
      alive: () => { for (const [id, at] of d.list) { const m = this.members.get(id); if (m) m.heard = Math.max(m.heard || 0, at); } this.asked ||= Date.now(); },
      member: () => {
        const calling = this.members.get(d.m.id)?.sos;
        this.members.set(d.m.id, d.m);
        if (calling && !d.m.sos) tidy(this);
        if (!d.m.sos) this.alarms.get(d.m.id)?.d.close();
      },
      members: () => { this.members = new Map(d.list.map((m) => [m.id, m])); },
      gone: () => { this.members.delete(d.id); if (ui.sel === d.id) ui.sel = ui.hist = null; },
      places: () => { this.places = d.list; },
      group: () => {
        const other = d.group.code !== this.group.code;
        this.group = d.group; this.seat.name = d.group.name; keep();
        if (other) { ui.pin = null; if (stack.some((x) => x.classList.contains('invite'))) this.send({ t: 'short' }); }
      },
      me: () => { this.me = { ...this.me, ...d.me }; confirmed(this); hold(); geo.sync(); },
      event: () => {
        this.events = [d.e, ...this.events.filter((e) => e.id !== d.e.id)].sort((a, b) => b.ts - a.ts || b.id - a.id);
        this.news(d.e);
      },
      chat: () => {
        const had = this.chat.some((e) => e.id === d.e.id);
        this.chat = [d.e, ...this.chat.filter((e) => e.id !== d.e.id)].sort((a, b) => b.ts - a.ts || b.id - a.id);
        this.wrote(d.e, had);
      },
      buzz: () => found(this, d.from),
      buzzed: () => toast(t(d.ok ? (d.why === 'old' ? 'buzzOld' : 'buzzOk') : { soon: 'buzzSoon', off: 'buzzOff', push: 'buzzPush' }[d.why] || 'buzzSilent', { n: this.members.get(d.to)?.name }), { ic: 'ring', ms: 6000 }),
      drives: () => { this.drives[d.of] = d.list; },
      done: () => { this.out = this.out.filter((m) => m.n !== d.n); },   // there was nothing to do any more
      shared: () => { ui.shared = { gid: this.seat.gid, url: d.url, until: d.until }; },
      drove: () => { if (ui.drives === d.id && this === room()) this.send({ t: 'drives', of: d.id }); },
      short: () => { ui.pin = { gid: this.seat.gid, code: d.code, until: d.until, error: d.error }; },
      owner: () => { saved.owner = d.key; keep(); },
      fix: () => geo.now(true),
      route: () => { if (d.n === 'park') parkedAt(this, d.pts); else this.routes[d.n] = { ...d, at: Date.now() }; },
      nudge: () => { const m = this.members.get(d.from); toast(t('nudged', { n: m?.name }), { ic: 'ask', ms: 6000 }); geo.now(); },
      nudged: () => { const m = this.members.get(d.to); toast(d.ok ? t('asked', { n: m?.name }) : d.why === 'soon' ? t('askSoon') : t('askedSilent', { n: m?.name }), { ic: 'ask', ms: 5000 }); },
      ot: () => gotLink(this, d.url),
      reach: () => { this.reach = d.list; this.soft = d.soft || {}; },
      trial: () => { ui.trial = { ...(d.ts ? ui.trial : null), ...d, gid: this.seat.gid, got: Date.now() }; if (d.ts && !d.rang) this.attempt(d.ts); },
      drill: () => { if (d.soon) toast(t('drillSoon'), { ic: 'clock' }); else ui.drill = { ...(ui.drill?.ts === d.ts && ui.drill), ...d, gid: this.seat.gid }; },
      ticket: () => gotTicket(this, d),
      oops: () => toast(t(d.why === 'places' ? 'placesFull' : 'notYours'), { ic: 'info', ms: 6000 }),
      out: () => { leaveLocally(this); toast(t(d.ended ? 'lastsOver' : 'removed', { g: this.group.name }), { ms: 6000 }); },
    }[d.t];
    if (!on) return;
    on();
    this.memo(d.t === 'state');
    if (rooms.get(this.seat.gid) === this) later();
  }

  /** Just connected: tell the server where we are and what this phone can do. */
  arrived() {
    this.send({ t: 'seen', on: !document.hidden });
    this.send({ t: 'reach' });                                     // so that the SOS screen has it at once, and nothing moves under the finger
    if (saved.who.lang !== getLang()) { saved.who.lang = getLang(); keep(); }
    this.send({ t: 'me', lang: getLang() });
    if (this.me.owner ? !saved.owner : saved.owner) this.send(this.me.owner ? { t: 'owner' } : { t: 'owner', key: saved.owner });   // the same person owns the app in every group
    if (geo.fix) geo.push(true, this);
    if (pushState() === 'on') subscribe([this]);
    if (IOS && !HOME && !NATIVE && !(this.seat.home > Date.now() - 5 * DAY)) this.send({ t: 'ticket', home: true });
    line(this);
    bells();
    hold();
  }

  /** Something happened in the group while the app is open. */
  news(e) {
    const mine = e.mid === this.seat.mid;
    if (mine && e.n && this.out.some((m) => m.n === e.n)) {        // our own words, back from the server: now it's true that they went out
      this.out = this.out.filter((m) => m.n !== e.n);
      if (e.type === 'checkin') toast(t('sent'), { ic: 'check' });
    }
    if (e.type === 'emoji' && this.now - e.ts < MIN) this.fly(e);
    if (mine && e.type === 'lapsed') toast(t('sosLapsed'), { ic: 'sos', ms: 12000 });
    if (mine || e.type === 'battery') return;
    if (e.type === 'sos') return this.ring(e.mid);
    if (e.type === 'drill') {                                      // a test: it rings here too, once, and says what it is
      if (document.hidden || this.now - e.ts > MIN) return;
      if (!mute()) this.send({ t: 'got', of: e.mid, drill: e.at });
      alarm(true);
      return toast(t('drillFrom', { n: e.name }), { ic: 'sos', ms: 8000 });
    }
    const old = this.now - e.ts;
    if (old > (e.type === 'checkin' ? 12 * HOUR : 3 * MIN)) return;                          // from a phone that was offline: for the list, not a surprise
    if (e.type === 'arrive' && this === room()) view?.ping(this.places.find((p) => p.name === e.place)?.id);
    toast(e.type === 'checkin' ? `${e.name}${old > 3 * MIN ? ` (${since(e.ts, this.now)})` : ''}: ${e.text}` : said(e), { ic: EVENT_ICON[e.type], ms: 5000 });
  }

  /** Somebody wrote. If that conversation is open here, it's enough that it appears there. */
  wrote(e, had) {
    if (e.mid === this.seat.mid) { if (e.n) this.out = this.out.filter((m) => m.n !== e.n); return; }
    const id = talk.thread(e, this.seat.mid);
    if (had || document.hidden || this.now - e.ts > 12 * HOUR || (this === room() && ui.chat === id)) return;
    navigator.vibrate?.(60);
    toast(`${e.name}: ${e.text}`, { ic: 'chat', ms: 6000, to: { do: 'chatAt', g: this.seat.gid, id } });
  }

  /** Words and emoji: shown as sent only when the server hands them back. */
  say(m) {
    const d = { ...m, n: Math.random().toString(36).slice(2, 12), at: Date.now() };
    if (this.seat.demo) return this.send(d);
    this.out = [...this.out.slice(-30), d];
    this.utter(d);
    setTimeout(() => { if (this.out.some((x) => x.n === d.n)) { toast(t('notYet'), { ic: 'offline', ms: 5000 }); this.live.hurry(); } }, 3500);
  }

  /** An emoji rises from whoever sent it, and stays by their face for a while. */
  fly(e) {
    this.moods.set(e.mid, { e: e.e, n: e.id, until: Date.now() + 90e3 });
    setTimeout(later, 90.2e3);
    if (this !== room()) return;
    const at = view?.where(e.mid) || { x: wide.matches ? (innerWidth + 412) / 2 : innerWidth / 2, y: innerHeight * (wide.matches ? 0.6 : 0.42) };
    burst(e.e, at.x, at.y);
  }

  /** Somebody here has done something about a friend's SOS: only then does it count as seen. */
  saw(mid) { this.send({ t: 'got', of: mid, saw: true }); }

  /** Somebody needs help: fills the screen, sounds SOS, and tells them that it rings here. */
  ring(mid) {
    const m = this.members.get(mid), id = `${this.seat.gid}.${mid}.${m?.sos}`;
    if (!m?.sos) return;
    if (!document.hidden && !mute()) this.send({ t: 'got', of: mid });
    if (saved.rang.includes(id) || this.alarms.has(mid)) return;
    saved.rang = [...saved.rang.slice(-20), id];
    saved.at = this.seat.gid;
    keep();
    this.cry(mid, () => {
      const x = this.members.get(mid) || m;
      return html`<div class="alarm">${face(x, 'big')}<h2>${t('sosFrom', { n: x.name })}</h2>${x.crash && html`<p><b>${t('sosCrash')}</b></p>`}<p>${status(this, { ...x, sos: 0 }).text}</p>
        <button class="btn main" data-do="showSos" data-id="${mid}">${icon('pin')}${t('showWhere')}</button><button class="btn" data-do="close">${t('sosHush')}</button></div>`;
    }, () => { if (this.members.get(mid)?.sos) this.saw(mid); });
  }

  /** Fills the screen and sounds: five minutes without a gap, and then again and again, until somebody closes it. */
  cry(mid, draw, seen) {
    let next, due = 0;
    const tag = `sos-${mid}`, sound = (ms) => { clearTimeout(next); if (!document.hidden) alarm(false, ms); due = Date.now() + ms; next = setTimeout(sound, APP === 6 ? 150e3 : ms + 150e3, 75e3); };                     // that version stops by itself after a minute and a quarter
    const again = () => { if (APP >= 7) NATIVE.shows(tag); if (due > Date.now() + 1000) alarm(false, due - Date.now()); };              // somebody has come back to the page in the middle of it
    const d = dialog(draw, { cls: 'small sosdlg', onClose: () => { this.alarms.delete(mid); clearTimeout(next); quiet(tag); seen?.(); } });
    this.alarms.set(mid, { d, again });
    if (APP >= 7 && !document.hidden) NATIVE.shows(tag);
    sound(5 * MIN);
  }

  /** The trial is due, and this page is open: outside our Android app, which does it by itself, it shows here what a friend would see. */
  attempt(ts) {
    if (NATIVE || document.hidden || this.alarms.has('trial')) return;
    this.send({ t: 'got', of: this.seat.mid, drill: ts });
    this.cry('trial', () => html`<div class="alarm">${icon('sos')}<h2>${t('trialTitle')}</h2><p>${t('trialMine')}</p><button class="btn main" data-do="close">${t('sosHush')}</button></div>`);
  }
}

// ───────────── what must not get lost ─────────────
// An SOS, and hiding. They stay on this phone and are repeated until the server
// confirms them, also after the app was closed. Until then the screen says so.

const todo = (r) => saved.todo[r.seat.gid] || {};
/** What they chose and the server has not confirmed. A timed pause that is over by now is nothing to wait for. */
const over = (r, q) => q?.mode === 'paused' && q.until > 0 && q.until <= r.now;
const chosen = (r) => { const q = todo(r).mode; return q && !over(r, q) ? q : null; };
/** What the person chose to share, whether or not the server knows yet. During an SOS: what they go back to. */
const sharing = (r) => chosen(r)?.mode ?? r.me?.after?.mode ?? r.me?.mode ?? 'precise';
/** An SOS shows the exact spot, whatever they chose before. */
const calling = (r) => todo(r).sos?.on ?? !!r.me?.sos;
const shows = (r) => (calling(r) ? 'precise' : sharing(r));
const connected = (r) => r.live.link === 'on' && navigator.onLine !== false;
/** A change the server has not confirmed: either there is no connection, or no answer. */
const hanging = (r, what) => { const q = what === 'mode' ? chosen(r) : todo(r)[what]; return !!q && (!connected(r) || Date.now() - q.at > 4000); };

function must(r, what, value) {
  if (r.seat.demo) return r.send({ t: what, ...value });
  (saved.todo[r.seat.gid] ??= {})[what] = { ...value, at: Date.now() };
  keep();
  insist(r);
  later();
}

function insist(r) {
  const { mode, sos } = todo(r);
  if (!mode && !sos) return;
  if (sos?.on && APP >= 2 && phone().sosOff > sos.at) {            // cancelled or over since then, from the phone's own notice
    delete saved.todo[r.seat.gid].sos;
    keep();
    return later();
  }
  if (r.live.link !== 'on') return r.live.hurry();
  if (Date.now() - (sos || mode).at > 1500) r.live.check(true);    // no answer: is there really a connection?
  if (mode && r.live.now({ t: 'mode', mode: mode.mode, until: mode.until, age: Date.now() - mode.at }) && over(r, mode)) {   // said once, so that it also ends an older pause
    delete saved.todo[r.seat.gid].mode;
    keep();
    later();
  }
  if (sos) r.live.now({ t: 'sos', on: sos.on, ...(sos.on && geo.fix && { loc: { ...geo.fix, ts: geo.fix.ts + r.skew } }) });
}

/** The server told us how things stand: tick off what it has. */
function confirmed(r) {
  const q = saved.todo[r.seat.gid];
  if (!q || !r.me) return;
  const was = JSON.stringify(q), now = r.me.after || r.me;
  if (q.mode && r.me.chose > q.mode.at + r.skew + 1500) delete q.mode;     // chosen again since then, on another device
  if (q.mode && now.mode === q.mode.mode && (q.mode.mode === 'precise' || Math.abs((q.mode.mode === 'paused' ? now.resume || 0 : r.me.sharp || 0) - (q.mode.until || 0)) < 2000)) delete q.mode;
  if (q.sos && !!r.me.sos === q.sos.on) {
    if (q.sos.on) { if (saved.sosSound) sent(); else navigator.vibrate?.(200); }
    delete q.sos;
  }
  if (!q.mode && !q.sos) delete saved.todo[r.seat.gid];
  if (JSON.stringify(q) !== was) keep();
}

/** The history that is open keeps up with where they are now. A day that is over is only asked for once. */
function retrace(r, changed) {
  const h = opened(r);
  if (!h || !(changed || (h.day.k === 0 && !(h.got?.at > Date.now() - 30e3)))) return;
  r.routes[h.key] = { ...h.got, at: Date.now() };
  r.send({ t: 'route', of: h.m.id, from: h.day.from, to: h.day.to, n: h.key });
}

// ───────────── this phone's own position ─────────────

const geo = {
  state: 'off', fix: null, id: null, sent: null, coarse: 0,          // since when it has only been good to a kilometre or worse
  seen: null, track: null,                                          // `fix` is what the phone measured, `seen` where that puts me on the map

  wanted: () => [...rooms.values()].some((r) => !r.seat.demo && (calling(r) || (r.seat.share !== false && sharing(r) !== 'paused'))),

  /** On while some group may see you. A pause everywhere rests the GPS too. */
  sync() {
    if (this.wanted()) return this.start();
    if (this.id === null) return;
    this.stop();
    this.fix = null;
    later();
  },

  async start(asked) {
    if (!navigator.geolocation) { this.state = 'denied'; return later(); }
    if (this.id !== null || !this.wanted()) return;
    if (!asked) {
      const p = NATIVE ? null : await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
      if (p) p.onchange = () => { this.stop(); this.start(); };
      if (p?.state === 'denied') { this.state = 'denied'; return later(); }
      if (!(NATIVE ? phone().loc !== 'none' : p ? p.state === 'granted' : saved.geo)) return;
    }
    if (this.id !== null || !this.wanted()) return;
    this.state = 'looking';
    later();
    this.id = navigator.geolocation.watchPosition((p) => this.got(p), (e) => this.lost(e), { enableHighAccuracy: true, maximumAge: 1000, timeout: 30000 });
  },

  stop() {
    if (this.id !== null) navigator.geolocation.clearWatch(this.id);
    this.id = this.sent = this.track = this.seen = null;
    this.state = 'off';
  },

  got(p) {
    const c = p.coords, age = Date.now() - p.timestamp;            // some phones report nonsense here
    if (!saved.geo) { saved.geo = true; keep(); }
    this.state = 'on';
    this.fix = { lat: c.latitude, lon: c.longitude, acc: c.accuracy, spd: c.speed ?? undefined, hdg: Number.isFinite(c.heading) ? c.heading : undefined, ts: age >= 0 && age < DAY ? p.timestamp : Date.now() };
    this.coarse = c.accuracy < 1000 ? 0 : this.coarse || Date.now();
    this.settle();
    this.push(false);
    later();
  },

  /** On the map I stand as still as I really do, and where friends see me: it begins with what they saw last. */
  settle() {
    const f = this.fix, r = room(), l = r?.mine?.loc;
    if (!this.track) {
      this.track = {};
      const ts = l ? l.ts - r.skew : 0;
      if (l && !l.mv && !r.seat.demo && r.me?.mode === 'precise' && !r.me.fake && f.ts - ts < 4 * MIN && f.ts > ts) Object.assign(this.track, { heard: ts, at: { lat: l.lat, lon: l.lon, acc: l.acc, since: ts, ts, w: 0.05, sure: l.acc < 100, votes: 4 } });
    }
    const { lat, lon, acc, ts, spd } = steady(this.track, { ...f, spd: f.spd ?? null }, 'page');
    this.seen = { ...f, lat, lon, acc, ts, spd };
  },

  lost(e) {
    if (e.code === 1) { this.stop(); this.state = 'denied'; } else if (!this.fix || Date.now() - this.fix.ts > MIN) this.state = 'looking';
    later();
  },

  /** Send every few steps, or every 20 seconds to say "still here". */
  push(force, only) {
    const f = this.fix, s = this.sent, n = Date.now();
    if (!f || (NATIVE && phone().mock)) return;                    // another app on this phone makes it up
    if (!force && s && !(this.want && f.ts !== s.ts)) {
      const quiet = n - s.at, moved = dist(s, f);
      if (f.ts === s.ts || !(quiet > 20e3 || (quiet > 900 && moved > Math.max(3, Math.min(f.acc * 0.25, 20))))) return;
    }
    if (f.ts !== s?.ts) this.want = false;
    this.sent = { at: n, ts: f.ts, lat: f.lat, lon: f.lon };
    for (const r of only ? [only] : rooms.values()) {
      if (r.seat.demo || !r.me || (!calling(r) && (r.seat.share === false || r.me.fake || sharing(r) === 'paused'))) continue;
      r.send({ t: 'loc', ...this.pack(r), ...power, ...(NATIVE && { own: 1 }) });   // own: from the very phone that also reports in the background
    }
  },

  /** The time is when the phone measured it, never "now": an old position must look old. */
  pack(r) {
    const f = { ...this.fix, ts: this.fix.ts + r.skew };
    return shows(r) === 'approx' ? { ts: f.ts, ...coarse(f), acc: 1000 } : f;
  },

  /** A fresh position right now: on opening the app, or when a friend asks. */
  now(fresh) {
    if (this.id === null || !this.wanted()) return;
    if (fresh) this.want = true;                                   // whatever is measured next goes out, moved or not
    navigator.geolocation.getCurrentPosition((p) => { this.got(p); this.push(true); }, () => {}, { enableHighAccuracy: true, maximumAge: fresh ? 0 : 5e3, timeout: 15e3 });
  },
};

/** This phone gives away only its rough location, so nobody can see the exact spot, whatever its owner has chosen. */
const vague = () => { const x = NATIVE ? phone().exact : undefined; return x === false || (x === undefined && geo.state === 'on' && !!geo.coarse && Date.now() - geo.coarse > 20e3); };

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

/** An SOS that is over leaves no notice behind on this phone. */
async function tidy(r) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    for (const n of await reg?.getNotifications() || []) { const m = r.members.get(n.tag.replace(/^sos-/, '')); if (m && !m.sos && !n.data?.ok) n.close(); }
  } catch { /* no alerts in this browser */ }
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

/** Is there a group that this phone reports to by itself? */
const runs = () => !!NATIVE && saved.seats.some((s) => s.bg);

/**
 * Inside our Android app: each group gets its own private link, and its own
 * switch. A group that isn't switched on gets a link too while the app runs in
 * the background anyway, but only so that an SOS from there can ring.
 */
function line(r) {
  if (!NATIVE || r.seat.demo || r.seat.link || !(r.seat.bg || (APP >= 2 && !r.me?.ot && (runs() || rings())))) return;
  r.send({ t: 'ot', on: true, line: true });
}
/** May an SOS sound here with the app closed, although nothing of this phone is shared? They allow it together with notices, and can switch it off. */
const rings = () => APP >= 7 && !saved.sosShut && !!phone().alerts;
/** Nothing runs in the background here: then these private links are only there for an SOS. Google wakes the phone up for it, and no position goes out. */
function bells() {
  if (APP < 7) return;
  const now = runs() || saved.sosShut ? '' : [...rooms.values()].filter((r) => r.seat.link && r.vapid && !r.seat.demo).map((r) => `${r.seat.link}\t${r.vapid}`).join('\n');
  if (now !== belled) NATIVE.alarms(belled = now);
}
let belled = null;

function background(r, on) {
  r.seat.bg = on;
  if (on) r.seat.link = null;                                       // a new one, in case the old one is dead
  if (runs()) for (const x of rooms.values()) line(x);
  else {
    for (const x of rooms.values()) if (x.seat.link) { x.seat.link = null; x.send({ t: 'ot', on: false, line: true }); x.me = { ...x.me, ot: false }; }
    NATIVE.end();
    for (const x of rooms.values()) line(x);
  }
  bells();
  keep();
  hold();
  later();
}

function gotLink(r, url) {
  if (NATIVE) {
    r.seat.link = url;
    keep();
    if (runs()) NATIVE.begin(told = links());
    bells();
  } else {
    ui.link = r.seat.own = url;                                     // OwnTracks on this phone reports with it
    keep();
  }
  later();
}

/**
 * What to send to which group: one private link per line, and with it how that
 * person shares there. The first version of the Android app takes only links.
 * During an SOS the app itself sees to it that the exact spot goes out, so it
 * is told what to go back to: "I'm OK" may be pressed with this page closed.
 */
const links = () => [...rooms.values()].filter((r) => r.seat.link && !r.seat.demo && (r.seat.bg || APP >= 2))
  .map((r) => {
    if (APP < 2) return r.seat.link;
    const me = r.me?.after || r.me || {}, wait = chosen(r), how = calling(r) && APP < 3 ? 'precise' : !r.seat.bg ? 'paused' : me.fake ? 'hand' : sharing(r);
    // Then three more: what they have chosen and the server doesn't know yet. If this page is closed before there is a signal, the app passes it on. And last, whether it measures how they drive.
    const drive = APP >= 7 && r.seat.bg && r.me?.prefs.drive, later_ = wait ? [wait.at, wait.mode, wait.until || 0] : drive ? [0, '', 0] : [];
    return [r.seat.link, how, (how === 'paused' && r.seat.bg ? wait ? wait.until : me.resume : how === 'approx' ? wait ? wait.until : r.me?.sharp : 0) || 0, (wait ? me.mode : me.back) === 'approx' ? 'approx' : 'precise', ...later_, ...(drive ? ['drive'] : [])].join('\t');
  }).join('\n');
let told = '';

/** Paused in a group: nothing is sent there. Paused in all of them: the GPS goes off too. */
function hold() {
  if (!runs()) return;
  if (APP >= 2) {
    const now = links();
    if (now !== told) NATIVE.modes(told = now);
    return;
  }
  const all = [...rooms.values()].filter((r) => r.me && r.seat.bg);
  if (!all.length) return;
  const ends = all.map((r) => chosen(r)?.until ?? r.me.resume).filter(Boolean);
  NATIVE.hold(all.every((r) => sharing(r) === 'paused') ? String(ends.length ? Math.min(...ends) : 0) : '-1');
}

window.nativeChanged = () => { geo.sync(); later(); };
window.nativeSos = () => { if (room()) ACT.sos(); };                // the red button on the home screen, before sharing was set up
window.nativeBack = () => {
  if (stack.length) return stack.at(-1).close(), true;
  if (ui.draft) return ACT.cancelPlace(), true;
  if (ui.chat) return ACT.back(), true;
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
  delete saved.todo[r.seat.gid];
  delete saved.out[r.seat.gid];
  try { localStorage.removeItem(`${KEY}.${r.seat.gid}`); } catch { /* private mode */ }
  if (saved.at === r.seat.gid) saved.at = saved.seats[0]?.gid || null;
  if (NATIVE && r.seat.link) {
    if (runs()) NATIVE.begin(told = links()); else NATIVE.end();
    bells();
  }
  Object.assign(ui, { sel: null, draft: null });
  if (!rooms.size) { ui.step = 'hello'; geo.stop(); }
  keep();
  closeAll();
  fitted = false;
  later();
}

/**
 * Leaving is finished only when the server says so, because only then is
 * everything deleted there. Without a connection it is kept and done later.
 */
function finishLeaving(seat, first) {
  const live = new Live(seat, (d) => {
    if (d.t === 'state') live.now({ t: 'leave', places: seat.places });
    if (d.t !== 'out') return;
    live.close();
    saved.leaving = saved.leaving.filter((x) => x.gid !== seat.gid);
    keep();
    toast(t('leftDone', { g: seat.name }), { ic: 'check', ms: 5000 });
  });
  if (first) setTimeout(() => saved.leaving.some((x) => x.gid === seat.gid) && toast(t('leftLater', { g: seat.name }), { ic: 'offline', ms: 8000 }), 4000);
}

/** Addresses: #join=CODE, #t=ONE-TIME-TICKET, #g=GROUP&p=PERSON, #sos, #demo */
async function address() {
  const q = new URLSearchParams(location.hash.slice(1));
  if (!location.hash) return;
  history.replaceState(null, '', location.pathname);
  if (q.has('demo')) return ACT.demo();
  if (q.has('sos')) return nativeSos();
  if (q.has('ready')) return room() && ACT.ready();
  if (q.has('join')) return look(q.get('join'));
  if (q.has('t')) {
    const ticket = q.get('t');
    if (saved.seats.some((s) => s.gid === ticket.slice(0, 6))) return;
    const r = await call('/api/claim', { ticket, look: true });
    if (r.error) return toast(t(r.error), { ms: 6000 });
    closeAll();
    Object.assign(ui, { step: 'claim', err: '', busy: false, peek: r, ticket: location.origin + '/#t=' + ticket });
    return later();
  }
  const g = q.get('g');
  if (g && rooms.has(g)) {
    closeAll();
    saved.at = g;
    keep();
    later();
    const p = q.get('p');
    // Opened from a notice, and nothing is known yet of who is in the group: then as soon as it is.
    if (!room().members.size) ui.goal = { g, chat: q.get('c'), p };
    if (q.has('c')) return ACT.chat({ id: q.get('c') });
    if (p && room().members.has(p) && p !== room().seat.mid) { if (room().members.get(p).sos) room().saw(p); ACT.person({ id: p }); }
  }
}

/** They have read which group it is and who they will be there, and pressed the button. */
async function claim() {
  if (ui.busy) return;
  Object.assign(ui, { busy: true, err: '' });
  later();
  const r = await call('/api/claim', { ticket: ui.ticket.split('#t=')[1] }), share = HAND();
  ui.busy = false;
  if (r.error) { ui.err = r.error; return later(); }
  Object.assign(saved.who, { name: r.name, color: r.color, photo: r.photo });
  enter({ gid: r.gid, mid: r.mid, token: r.token, name: r.group, share });
  if (share) geo.start();
}

async function look(text) {
  const raw = String(text).trim(), four = /^\d{4}$/.test(raw);
  const code = four ? raw : (raw.match(/join=([0-9A-Za-z-]+)/)?.[1] || raw).toUpperCase().replace(/[^0-9A-Z]/g, '');
  const known = !four && saved.seats.find((s) => s.gid === code.slice(0, 6));
  if (known) { saved.at = known.gid; ui.step = null; closeAll(); return later(); }
  Object.assign(ui, { step: 'code', busy: true, err: '', code, byLink: !four });
  later();
  const r = four ? await call(`/api/code/${code}`) : code.length === 12 || code.length === 16 ? await call(`/api/invite/${code}`) : { error: 'badcode' };
  const seat = r.code && saved.seats.find((s) => s.gid === r.code.slice(0, 6));
  if (seat) { saved.at = seat.gid; Object.assign(ui, { step: null, busy: false, digits: '' }); return later(); }
  if ($('#pin')) $('#pin').value = '';
  Object.assign(ui, { busy: false, digits: '', err: r.error === 'badcode' && four ? 'badpin' : r.error || '', ...(!r.error && { step: 'join', peek: r, code: r.code || code }) });
  if (r.members?.some((m) => m.color === saved.who.color)) saved.who.color = COLORS.find((c) => !r.members.some((m) => m.color === c)) || saved.who.color;
  later();
}

// ───────────── words about people ─────────────

/** The street somebody is on, or "near" it if it could also be the next one. `alone`: that is all there is to read. */
function near(r, m, alone) {
  const on = m.loc && r.on.get(m.id);
  if (!on?.name || on.lang !== getLang() || dist(on, m.loc) > 60) return '';
  const gone = m.loc.mv ? (r.now - m.loc.ts) / 1000 * (m.loc.spd || 1) : 0;   // metres since then: by now they may have turned the corner
  return on.close || gone > 40 ? t(alone ? 'near' : 'nearly', { s: on.name }) : on.name;
}
/** The town or village around a spot. The first time it takes a moment, and then the page is drawn again. */
function townOf(p) {
  const lang = getLang(), name = towns.townKnown(p, lang), k = `${lang} ${p.lat.toFixed(3)},${p.lon.toFixed(3)}`;
  if (name === undefined && navigator.onLine !== false && !(asking.get(k) > Date.now() - MIN)) { asking.set(k, Date.now()); towns.town(p, lang).then((s) => { if (s) later(); }).catch(() => {}); }
  return name || '';
}
const placed = (m) => m.loc && !m.fake && m.mode === 'precise' && !dim(m);
/** The street, and which town it is in. */
function spotOf(r, m) {
  const s = near(r, m, true), c = placed(m) ? townOf(m.loc) : '';
  return s && c ? `${s}, ${c}` : s || (c && t('near', { s: c }));
}

/** Nobody should mistake an old position for a live one. `lost`: their phone says it can't tell where it is. */
const stale = (r, m) => !!m.loc && !m.fake && (!!m.lost || r.now - m.loc.ts > STALE);
/**
 * Their phone reports by itself, has been asked just now, and says nothing. The
 * first seconds don't count: a phone that is asleep needs a moment.
 */
const silent = (r, m) => !!m.bg && !m.slow && !m.fake && m.mode !== 'paused' && r.asked > 0 && Date.now() - r.asked > 20e3 && r.now - Math.max(m.heard || 0, m.loc?.ts || 0) > (m.move ? 12 : 4) * MIN;
/** How they are moving right now: walk, run, bike, car or ship. */
function moving(r, m) {
  const l = m.loc;
  if (!l?.mv || m.fake || m.lost || m.mode !== 'precise' || r.now - l.ts > 90e3) return null;
  return r.ships.get(m.id) ? 'ship' : l.mv;
}
/** Known only by a cell tower: that is a district, not a house, and has to look like one. */
const dim = (m) => m.mode === 'precise' && !m.fake && m.loc?.acc > 400;
const MOVES = { walk: 'mvWalk', run: 'mvRun', bike: 'mvBike', car: 'mvCar', ship: 'mvShip' };

function status(r, m, brief) {
  const l = m.loc, now = r.now;
  if (m.sos) return { text: t('needsHelp'), ic: 'sos', hot: true };
  if (m.mode === 'paused') return { text: t('paused'), ic: 'pause', dim: true };
  if (!l) return { text: t('noLoc'), ic: 'offline', dim: true };
  if (m.fake) return { text: t('byHand'), ic: 'hand' };
  const old = stale(r, m), p = r.places.find((x) => x.id === m.place);
  if (m.mode === 'approx') return old ? { text: t('lastRough', { t: since(l.ts, now) }), ic: 'clock' } : { text: t('roughHere'), ic: 'rough' };
  if (dim(m)) return old ? { text: t('lastRough', { t: since(l.ts, now) }), ic: 'clock' } : { text: t('aboutHere', { d: far(l.acc) }), ic: 'rough' };
  const s = near(r, m);
  if (old && brief && silent(r, m)) return { text: p || s ? t('silentAt', { p: p?.name || s }) : t('silent'), ic: 'offline' };
  if (old) return { text: brief && (p || s) ? t('lastPlace', { p: p?.name || s }) : p || s ? t('lastAt', { p: p?.name || s, t: since(l.ts, now) }) : t('lastSignal', { t: since(l.ts, now) }), ic: 'clock' };
  const mv = moving(r, m);
  if (mv && !p) return { text: t(MOVES[mv], { s: fast(l.spd || 0) }), ic: mv, go: true };
  const from = m.since && now - m.since > 5 * MIN ? when(m.since, now) : '';
  if (p) return { text: from ? `${p.name} · ${t('since', { t: from })}` : p.name, ic: p.icon };
  if (l.spd > 2.2 && now - l.ts < 2 * MIN) return { text: t('moving', { s: fast(l.spd) }), ic: 'go' };
  const spot = spotOf(r, m);
  if (spot) return { text: !s && from ? `${spot} · ${t('since', { t: from })}` : spot, ic: 'pin' };
  if (from) return { text: t('hereSince', { t: from }), ic: 'pin' };
  const me = here(r);
  return { text: me && m.id !== r.seat.mid ? t('away', { d: far(dist(me, l)) }) : t('updated', { t: ago(l.ts, now) }), ic: 'pin' };
}

/** The bubble over somebody's face: when they got here, or when they left. */
function bubble(r, m) {
  if (!m.loc || m.sos || m.fake || m.mode !== 'precise') return '';
  const me = m.id === r.seat.mid, now = r.now;
  if (m.since && (m.place || (!moving(r, m) && now - m.since > 5 * MIN))) return now - m.since < DAY ? t(me ? 'bArrivedMe' : 'bArrived', { t: clock(m.since) }) : '';
  return m.off && now - m.off.ts < 6 * HOUR ? t(me ? 'bLeftMe' : 'bLeft', { t: clock(m.off.ts) }) : '';
}

/** Where I am: this phone's own fix when it's fresh, else what the group last heard. */
const here = (r) => (geo.seen && geo.state === 'on' && !r.seat.demo && !r.me?.fake ? geo.seen : r.mine?.loc) || null;

const EVENT_ICON = { arrive: 'arrive', leave: 'leave', checkin: 'chat', join: 'join', left: 'leave', sos: 'sos', safe: 'safe', lapsed: 'clock', drill: 'bell', battery: 'battery', emoji: 'smile', watch: 'alarm', nowatch: 'alarm', late: 'alarm', still: 'alarm', guard: 'shield', fine: 'safe', unsafe: 'shield', landed: 'plane' };
const said = (e) => ({
  arrive: () => t('evArrive', { n: e.name, p: e.place }), leave: () => t('evLeave', { n: e.name, p: e.place }), checkin: () => e.text,
  join: () => t('evJoin', { n: e.name }), left: () => t('evLeft', { n: e.name }), sos: () => t('evSos', { n: e.name }),
  safe: () => t('evSafe', { n: e.name }), lapsed: () => t('evLapsed', { n: e.name }), drill: () => t('evDrill', { n: e.name }), battery: () => t('evBattery', { n: e.name, b: e.bat }),
  guard: () => t(e.mid === room()?.seat.mid ? 'evGuardMine' : 'evGuard', { n: e.name, t: clock(e.until) }), fine: () => t('evFine', { n: e.name }), unsafe: () => t('evUnsafe', { n: e.name, t: clock(e.until) }), landed: () => t('evLanded', { n: e.name, k: e.km }),
  watch: () => (e.mid === room()?.seat.mid ? t('evWatchMine', { n: e.toName }) : t(e.kind === 'late' ? 'evWatchLate' : 'evWatchStill', { n: e.name, p: e.place, t: e.time, h: e.hours })),
  nowatch: () => t(e.mid === room()?.seat.mid ? 'evNowatchMe' : 'evNowatch', { n: e.mid === room()?.seat.mid ? e.toName : e.name }),
  late: () => (e.mid === room()?.seat.mid ? t('evLateMe', { n: e.toName, p: e.place, t: e.time }) : t('evLate', { n: e.name, p: e.place, t: e.time })),
  still: () => (e.mid === room()?.seat.mid ? t('evStillMe', { n: e.toName, h: e.hours }) : t('evStill', { n: e.name, h: e.hours })),
  emoji: () => (!e.to ? t('evEmoji', { n: e.name, e: e.e }) : e.to === room()?.seat.mid ? t('evEmojiYou', { n: e.name, e: e.e }) : t('evEmojiTo', { n: e.toName, e: e.e })),
}[e.type]?.() || '');

const cell = (l) => (l?.bat == null ? '' : html`<span class="cell${l.bat <= 15 && !l.chg ? ' low' : ''}"><svg viewBox="0 0 26 12" aria-hidden="true"><rect x="1" y="1" width="20" height="10" rx="3"/><rect class="lvl" x="3" y="3" width="${Math.max(1.5, (16 * l.bat) / 100).toFixed(1)}" height="6" rx="1.4"/><path d="M23.6 4.2v3.6"/></svg>${l.bat}%</span>`);
/** What there is to say about this phone, for an SOS that comes in. */
const thisPhone = () => ({ s: NATIVE ? phone() : null, push: pushState(), ios: IOS, android: ANDROID, latest: ui.latest || LATEST, app: (NATIVE && phone().app) || APP, wakes: room()?.me?.wakes });
const others = (r) => [...r.members.values()].filter((m) => m.id !== r.seat.mid)
  .sort((a, b) => !!b.sos - !!a.sos || !!b.loc - !!a.loc || a.name.localeCompare(b.name));

// ───────────── the panel ─────────────

const card = (ic, title, why, acts) => html`<div class="card" data-k="card"><span class="ci">${icon(ic)}</span><div><b>${title}</b><p>${why}</p><div class="acts">${acts}</div></div></div>`;
const btn = (label, act, cls = '', extra = '') => html`<button class="btn ${cls}" data-do="${act}" data-v="${extra}">${label}</button>`;

/** The one thing worth doing next, never a pile of nags. */
function nextStep(r) {
  if (r.seat.demo) return '';
  const wants = r.seat.share !== false && sharing(r) !== 'paused' && !r.me?.fake;
  if (wants && geo.state === 'denied') return card('lock', t('blocked'), t(NATIVE ? 'nbLocWhy' : IOS ? 'blockedIos' : ANDROID ? 'blockedAndroid' : 'blockedPc'), NATIVE ? btn(t('nbAllow'), 'nativeAsk', 'main', 'location') : '');
  if (wants && geo.state === 'off') return card('locate', t('shareAsk'), t('shareWhy'), btn(t('shareOn'), 'geoOn', 'main'));
  if (wants && PHONE && vague() && sharing(r) === 'precise' && !(saved.later.exact > Date.now() - 3 * DAY)) return card('exact', t('vagueCard'), t(NATIVE ? 'vagueWhy' : IOS ? 'vagueIos' : 'vagueAndroid'), [NATIVE && btn(t('nbAllow'), 'nativeAsk', 'main', 'location'), btn(t('later'), 'later', '', 'exact')]);
  if (wants && IOS && r.mine?.slow && !(saved.later.slow > Date.now() - 7 * DAY)) return card('background', t('slowCard'), t('slowCardWhy'), btn(t('later'), 'later', '', 'slow'));
  if (wants && IOS && shut(r) && !(saved.later.shut > Date.now() - DAY / 4)) return card('background', t('shutCard'), t('shutWhy', { t: since(r.me.pinged, r.now) }), btn(t('later'), 'later', '', 'shut'));
  if (r.members.size < 2) return card('invite', t('alone'), t('aloneWhy'), btn(t('inviteBtn'), 'invite', 'main'));
  if (NATIVE && (phone().app || APP) < ui.latest && !(saved.later.app > Date.now() - DAY)) return card('download', t('newApp'), t('newAppWhy'), [html`<a class="btn main" href="${apk()}">${t('newAppBtn')}</a>`, btn(t('later'), 'later', '', 'app')]);
  if (wants && !NATIVE && !bgOn(r) && !(saved.later.bg > Date.now() - 90 * DAY) && PHONE) {
    return card('background', t('bgCard'), t(ANDROID ? 'appWhy' : 'bgCardWhy'), [btn(ANDROID ? t('appGet') : t('setUp'), 'background', 'main'), btn(t('later'), 'later', '', 'bg')]);
  }
  if (wants && IOS && r.me?.phone && r.me.pinged && !r.me.phone.tuned && !(saved.later.tune > Date.now() - 90 * DAY)) return card('background', t('tuneCard'), t('tuneWhy'), [btn(t('setUp'), 'background', 'main'), btn(t('later'), 'later', '', 'tune')]);
  // Nobody can call them for help: that is worth asking about again, every few days.
  const mute = deaf(), wait = saved.later.push;
  // Whoever joined while it was 24 hours is asked before it becomes five days. Once.
  if (!mute || wait > Date.now() - 3 * DAY) return r.me && r.me.prefs.route !== false && r.me.prefs.days === 0 ? card('route', t('histCard'), t('histCardWhy'), [btn(t('histYes'), 'keep', 'main', '5'), btn(t('histNo'), 'keep', '', '1')]) : '';
  if (mute === 'off' && !wait) return card('bell', t('pushCard'), t('pushCardWhy'), [btn(t('allow'), 'alertsOn', 'main'), btn(t('later'), 'later', '', 'push')]);
  return card('bell', t('deafCard'), t({ app: 'deafApp', ios: 'deafIos', blocked: IOS ? 'deafBlockedIos' : 'deafBlocked' }[mute] || 'deafWhy'), [mute === 'app' ? btn(t('nbAllow'), 'nativeAsk', 'main', 'alerts') : mute === 'ios' ? btn(t('install'), 'install', 'main') : mute === 'off' ? btn(t('allow'), 'alertsOn', 'main') : '', btn(t('later'), 'later', '', 'push')]);
}
/** Why an SOS can't ring on this phone with Parea closed, or null if it can. */
function deaf() {
  const p = pushState();
  if (p === 'app') return phone().alerts === false ? 'app' : null;
  return p === 'off' || p === 'ios' || (p === 'blocked' && PHONE) ? p : null;
}
/** The first version of the Android app can't download by itself, so there the link has to open in the browser. */
const apk = () => (APP === 1 ? `${location.protocol}//update@${location.host}/parea.apk` : '/parea.apk');
const bgOn = (r) => (NATIVE ? !!r.seat.bg && !!phone().on : !!(r.me?.ot && (r.me.pinged || r.me.line)));

/**
 * Do friends see this phone with the app closed too? If not, what is missing,
 * and the button that puts it right. Looked up anew every time, because Android
 * takes permissions back by itself. null: it is not about that just now.
 */
function away(r) {
  if (!PHONE || r.seat.demo || !r.me || r.me.fake || r.seat.share === false || sharing(r) === 'paused' || calling(r)) return null;
  const no = (why, act, label, v = '') => ({ why, act, label, v });
  if (NATIVE) {
    const s = phone();
    if (s.loc === 'none') return no(t('lackLoc'), 'nativeAsk', t('nbAllow'), 'location');
    if (!r.seat.bg) return no(t('awayNo'), 'setup', t('setUp'));
    if (!s.on) return no(t('lackOn'), 'bgAgain', t('bgAgain'));
    if (s.exact === false) return no(t('lackExact'), 'nativeAsk', t('nbAllow'), 'location');
    if (s.loc !== 'always') return no(t('lackAlways'), 'nativeAsk', t('nbAllow'), 'always');
    if (!s.battery) return no(t('lackBattery'), 'nativeAsk', t('nbAllow'), 'battery');
    if (s.limited) return no(t('lackLimited'), 'nativeAsk', t('setupOpen'), 'app');
    if (!s.alerts) return no(t('lackAlerts'), 'nativeAsk', t('nbAllow'), 'alerts');
    if (s.gapTo > Date.now() - DAY && s.gapTo > (saved.later.gap || 0)) return no(t('gapNote', { a: when(s.gapFrom, Date.now()), b: when(s.gapTo, Date.now()) }), 'gap', t('gapFix'));
    return { yes: t('awayYes') };
  }
  if (!r.me.ot || !r.me.pinged) return no(t('awayNo'), 'background', ANDROID ? t('appGet') : t('setUp'));
  if (r.me.line) return null;                                       // their Android app reports, and this is only a browser
  const how = t('awayHow');
  if (r.me.phone?.always === false) return no(t('lackOtAlways'), 'background', how);
  if (r.mine?.slow) return no(t('lackMove'), 'background', how);
  if (r.me.phone?.exact === false) return no(t('lackExact'), 'background', how);
  if (shut(r)) return no(t('lackOt', { t: since(r.me.pinged, r.now) }), 'background', how);
  return { yes: t('awayYes') };
}
function awayLine(r) {
  const a = away(r);
  return a && html`<div class="away${a.yes ? '' : ' lack'}" data-k="away">${icon(a.yes ? 'check' : 'info')}<span>${a.yes || a.why}</span>${!a.yes && btn(a.label, a.act, '', a.v)}</div>`;
}

/** Whoever has come into a group is asked once whether it may see them with the app closed too. After that the line above is enough. */
function offer() {
  const r = room();
  if (!NATIVE || APP < 2 || !r?.me || r.seat.demo || r.seat.bg || r.seat.asked || r.me.fake || (r.me.ot && !r.me.line) || ui.step || ui.draft || ui.chat || stack.length || document.hidden || calling(r) || sharing(r) === 'paused') return;
  r.seat.asked = Date.now();
  keep();
  ACT.setup();
}

function peopleTab(r) {
  const mode = shows(r), waits = hanging(r, 'mode'), off = r.seat.share === false && !r.seat.demo && !bgOn(r), hand = r.me?.fake;
  const line = off ? t('viewOnly') : calling(r) ? t(vague() ? 'sosVague' : 'sharingSos') : hand ? t('byHand') : waits ? t(mode === 'paused' ? 'pausePending' : 'modePending')
    : mode === 'paused' ? (r.me?.resume ? t('pausedUntil', { t: when(r.me.resume, r.now) }) : t('sharingPaused'))
      : geo.state === 'looking' && !r.mine?.loc ? t('noGps') : mode === 'approx' ? (r.me?.sharp ? t('sharingRoughTo', { t: when(r.me.sharp, r.now) }) : t('sharingRough')) : t(vague() ? 'sharingVague' : 'sharingExact');
  return html`${nextStep(r)}
    <div class="rows">
      ${r.mine && html`<div class="person self" data-k="self"><button class="hit" data-do="person" data-id="${r.seat.mid}">${face(r.mine, mode === 'paused' ? 'off' : '')}<span class="txt"><b>${t('you')}</b><span class="sub">${line}</span></span></button>
        <button class="chip m-${mode}" data-do="${off ? 'shareHere' : 'mode'}">${icon(off ? 'play' : hand ? 'hand' : mode === 'paused' ? 'pause' : mode === 'approx' ? 'rough' : 'exact')}${off ? t('shareHere') : t(mode === 'paused' ? 'paused' : mode === 'approx' ? 'rough' : 'exact')}</button></div>`}
      ${r.mine && awayLine(r)}
      ${others(r).map((m) => {
        const s = status(r, m, true), old = !m.loc || stale(r, m);
        return html`<button class="person${old && !m.sos ? ' old' : ''}" data-k="${m.id}" data-do="person" data-id="${m.id}">${face(m)}<span class="txt"><b>${m.name}</b><span class="sub${s.hot ? ' hot' : ''}">${icon(s.ic, s.go ? `mv ${s.ic}` : '')}<span>${s.text}</span></span></span>
          <span class="end">${m.loc && !m.fake && html`<span>${ago(m.loc.ts, r.now)}</span>`}${cell(m.loc)}</span></button>`;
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
  const mine = m.id === r.seat.mid, s = status(r, m), me = here(r), l = m.loc, old = stale(r, m);
  const fact = (k, v) => v && html`<div><dt>${k}</dt><dd>${v}</dd></div>`, car = mine && ui.parked?.gid === r.seat.gid && ui.parked;
  const off = m.off && r.now - m.off.ts < DAY && !m.place && fact(m.off.place ? t('leftFrom', { p: m.off.place }) : t('leftSpot'), when(m.off.ts, r.now));
  const in_ = m.since && (m.place || (!moving(r, m) && r.now - m.since > 5 * MIN)) && fact(t('arrivedAt'), when(m.since, r.now));
  return html`<div class="who"><button class="round flat" data-do="back" aria-label="${t('back')}">${icon('back')}</button>
      ${mine ? html`<button class="mine" data-do="myPhoto" aria-label="${t('photoMine')}">${face(m, 'mid')}<i>${icon('camera')}</i></button>` : face(m, 'mid')}
      <div><h2>${mine ? t('you') : m.name}</h2><p class="sub${s.hot ? ' hot' : ''}">${s.text}${!mine && !old && !s.go && m.bg && m.heard && l && !m.sos && !m.fake ? ` · ${t('activeAgo', { t: since(Math.max(m.heard, l.ts), r.now) })}` : ''}</p></div>
      ${!mine && m.mode === 'precise' && !m.fake && html`<button class="round flat${ui.fixing ? ' spin' : ''}" data-do="refresh" data-id="${m.id}" aria-label="${t('refreshOne')}">${icon('refresh')}</button>`}</div>
    ${car && card('park', t('parkAt', { t: when(car.ts, r.now) }), streetName(car) || townOf(car), html`<a class="btn main" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${car.lat},${car.lon}">${icon('go')}${t('directions')}</a>`)}
    ${m.guard && !mine && html`<p class="stale">${icon('shield')}<span>${t(m.guard.over ? 'guardGone' : 'guardOf', { n: m.name, t: clock(m.guard.until) })}${m.guard.note && ` ${m.guard.note}`}</span></p>`}
    ${old && !mine && html`<p class="stale">${icon('clock')}<span>${t({ off: 'lostOff', saver: 'lostSaver', mock: 'lostMock' }[m.lost] || (m.lost ? 'lostSignal' : m.slow ? 'staleSlow' : m.move ? 'staleMove' : silent(r, m) ? 'staleSilent' : !m.bg ? 'staleNoBg' : 'staleWhy'), { t: when(Math.max(m.heard || 0, l.ts), r.now) })}</span></p>`}
    ${l && !m.fake && html`<dl class="facts">
      ${s.ic !== 'pin' && !old && !m.place && placed(m) && spotOf(r, m) && fact(icon('pin'), spotOf(r, m))}
      ${!mine && me && fact(t('distance'), far(dist(me, l)))}
      ${fact(t('seen'), since(l.ts, r.now))}${m.mode === 'precise' && !dim(m) && fact(t('accuracy'), `±${far(l.acc, 5)}`)}${m.mode === 'precise' && !m.sos && (in_ || off)}
      ${l.spd > 2.2 && r.now - l.ts < 90e3 && fact(t('speed'), fast(l.spd))}
      ${l.bat != null && fact(t('battery'), html`${l.bat}%${l.chg && ` · ${t('charging')}`}`)}</dl>`}
    ${!mine && html`<div class="row two">${l ? html`<a class="btn main" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lon}">${icon('go')}${t('directions')}</a>` : ''}<button class="btn" data-do="nudge" data-id="${m.id}">${icon('ask')}${t('askWhere')}</button></div>
      <div class="quad"><button data-do="chat" data-id="${m.id}">${icon('chat')}<span>${t('message')}</span></button>${m.phone ? html`<a href="tel:${m.phone}">${icon('phone')}<span>${t('call')}</span></a>` : html`<button data-do="callNone" data-id="${m.id}">${icon('phone')}<span>${t('call')}</span></button>`}
        <button data-do="buzz" data-id="${m.id}">${icon('ring')}<span>${t('buzz')}</span></button><button data-do="watch" data-id="${m.id}">${icon('alarm')}<span>${t('watch')}</span></button></div>`}
    <div class="row two" data-k="more"><button class="btn" data-do="history">${icon('route')}${t('history')}</button>${mine && html`<button class="btn" data-do="parked">${icon('park')}${t('park')}</button>`}${(m.drive || (mine && r.me?.prefs.drive)) && html`<button class="btn" data-do="drives" data-id="${m.id}">${icon('car')}${t('drive')}</button>`}</div>
    ${watching(r, m)}
    ${!mine && html`<h3>${t('emojiOne', { n: m.name })}</h3>${emojiRow(m.id)}`}
    ${!mine && html`<div class="list">${toggle(r.me?.prefs.places !== false && !r.me?.prefs.mutes?.includes(m.id), 'mute', m.id, t('mutePlaces'), r.me?.prefs.places === false && t('muteOff'))}</div>`}
    ${(r.me?.owner || r.me?.admin) && !mine && html`<div class="list">${r.me.owner && toggle(r.me.granted?.includes(m.id), 'allowHand', m.id, t('handAllow'), t('handAllowWhy'))}${r.me.admin && toggle(m.admin, 'boss', m.id, t('bossName'), t('bossWhy'))}</div>`}
    ${r.me?.admin && !mine && html`<button class="btn wide quiet" data-do="kick" data-id="${m.id}">${icon('remove')}${t('removePerson')}</button>`}`;
}

/** What somebody wants to be told: on a friend's card what I asked for, and on my own who has asked about me. */
function watching(r, m) {
  const mine = m.id === r.seat.mid, list = (mine ? r.me?.watched : r.me?.watches?.filter((w) => w.of === m.id)) || [];
  return list.length > 0 && html`<h3>${t(mine ? 'wAbout' : 'wYours')}</h3><div class="list">${list.map((w) => html`<div class="item" data-k="${w.id}">${icon('alarm')}<span class="txt"><b>${talk.watchTitle(w)}</b><span class="sub">${[mine && t('wTold', { n: w.byName }), w.kind === 'late' && talk.daysText(w.days, w.at, r.now)].filter(Boolean).join(' · ')}</span></span>${mine && btn(t('wRefuse'), 'unwatch', '', w.id)}${!mine && html`<button class="round flat" data-do="unwatch" data-v="${w.id}" aria-label="${t('remove')}">${icon('trash')}</button>`}</div>`)}</div>`;
}

const emojiRow = (to) => html`<div class="emojis">${EMOJI.slice(0, 7).map((e) => html`<button data-do="emoji" data-v="${e}" data-id="${to}">${e}</button>`)}<button data-do="emojiMore" data-id="${to}" aria-label="${t('emojiOther')}">${icon('plus')}</button></div>`;

/** The day of somebody's history that is open: which days there are, and what the server has sent for this one. */
function opened(r) {
  const m = ui.hist && r.members.get(ui.sel);
  if (!m) return null;
  const days = daysOf(m, r.now), day = days.find((d) => d.k === ui.hist.k) || days[0], key = `${m.id}/${day.from}`, got = r.routes[key];
  const list = got?.pts?.length ? story(got, day, r.places, m.fake || m.mode !== 'precise' ? null : m, r.now) : [];
  for (const s of list) if (s.kind === 'stop') Object.assign(s, { name: s.place ? s.place.name : streetName(s) || townOf(s), near: !s.place && !!streets.loose?.(s, getLang()) });
  return { m, days, day, key, got, list };
}
function streetName(p) {
  const name = streets.known(p, getLang()), k = `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`;
  if (name === undefined && !(asking.get(k) > Date.now() - MIN)) { asking.set(k, Date.now()); streets.street(p, getLang()).then((s) => { if (s) later(); }).catch(() => {}); }
  return name || '';
}
const asking = new Map();

function historyPane(r) {
  const { m, days, day, got, list } = opened(r), mine = m.id === r.seat.mid, wide = Math.max(240, $('#panel').clientWidth - 28);
  const none = m.days === 0 ? t('routeOff', { n: mine ? t('you') : m.name }) : m.mode !== 'precise' && !mine ? t('routeHidden', { n: m.name }) : !got?.pts ? '…' : list.length ? '' : t('histNone');
  return html`<div class="who"><button class="round flat" data-do="back" aria-label="${t('back')}">${icon('back')}</button>${face(m, 'mid')}<div><h2>${mine ? t('you') : m.name}</h2><p class="sub">${t('history')}</p></div></div>
    ${pick('histDay', String(day.k), days.map((d) => [String(d.k), dayName(d, r.now)]))}
    ${none && html`<p class="empty" data-k="none">${none}</p>`}${list.length > 0 && html`${bar(list, day, r.now, wide, ui.hist.on, m.color)}${lines(list, ui.hist.on)}`}
    ${m.days === 1 && html`<p class="hint">${t(mine ? 'histMine' : 'histShort')}</p>`}`;
}

/** How big a place can be, in metres: small steps where it is small, and the server takes nothing below the first one. */
const SIZES = [20, 25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 125, 150, 175, 200, 250, 300, 350, 400, 500, 600, 700, 800, 900, 1000];
const notch = (r) => SIZES.reduce((best, s, i) => (Math.abs(s - r) < Math.abs(SIZES[best] - r) ? i : best), 0);
/** How close the map comes to a place: its circle takes up about two thirds of a phone's width. */
const nearTo = (p) => Math.min(18.5, 15.6 - Math.log2(p.r / 150));

function placePane() {
  const d = ui.draft;
  if (d.hand) {
    return html`<div class="form"><h2>${t('handTitle')}</h2><p class="sub">${t('handPick')}</p><p class="hint">${t('handWhy')}</p>
      <div class="row two"><button class="btn" data-do="cancelPlace">${t('cancel')}</button><button class="btn main" data-do="handHere">${t('handHere')}</button></div></div>`;
  }
  return html`<div class="form" data-k="${d.id || 'new'}"><h2>${t(d.id ? 'editPlace' : 'addPlace')}</h2><p class="sub">${t('movePin')}</p>
    <label>${t('placeName')}<input id="placeName" maxlength="30" autocomplete="off" placeholder="${t('placeHint')}" value="${d.name}"></label>
    <div class="icons" role="group">${PLACE_ICONS.map((i) => html`<button class="${i === d.icon ? 'on' : ''}" data-do="placeIcon" data-v="${i}" aria-label="${t(`i_${i}`)}" aria-pressed="${String(i === d.icon)}">${icon(i)}</button>`)}</div>
    <label>${t('size')} <output>${far(d.r, 1)}</output><input id="placeSize" type="range" min="0" max="${SIZES.length - 1}" value="${notch(d.r)}" aria-valuetext="${far(d.r, 1)}"></label>
    <div class="row two"><button class="btn" data-do="cancelPlace">${t('cancel')}</button><button class="btn main" data-do="savePlace">${t('save')}</button></div>
    ${d.id && html`<button class="btn wide quiet" data-do="deletePlace">${icon('trash')}${t('deletePlace')}</button>`}</div>`;
}

// ───────────── first screens ─────────────

/** What somebody agrees to: that they are seen, and for how long it is kept where they were. */
const promise = (days) => t('promise', { d: days ? t(days === 5 ? 'promise5' : 'promise1') : '' });

const whoForm = (extra) => html`<label>${t('name')}<input id="whoName" maxlength="24" autocomplete="given-name" value="${saved.who.name}"></label>${extra}
  <fieldset><legend>${t('colour')}</legend><div class="swatches">${COLORS.map((c) => {
    const used = ui.peek?.members.some((m) => m.color === c);
    return html`<button type="button" data-do="colour" data-v="${c}" data-c="${c}" class="${c === saved.who.color ? 'on' : ''}" ${used ? 'disabled' : ''} aria-label="${t(`c_${c}`)}" aria-pressed="${String(c === saved.who.color)}">${c === saved.who.color && icon('check')}</button>`;
  })}</div></fieldset>
  <div class="photo">${face({ name: saved.who.name || '?', ...saved.who }, 'mid')}<button type="button" class="btn" data-do="photo">${icon('camera')}${t(saved.who.photo ? 'photoChange' : 'photoAdd')}</button>${saved.who.photo && html`<button type="button" class="btn" data-do="noPhoto">${t('photoRemove')}</button>`}</div>`;

function welcome() {
  const err = ui.err && html`<p class="err" role="alert">${t(ui.err)}</p>`;
  const top = html`<button type="button" class="round flat" data-do="stepBack" aria-label="${t('back')}">${icon('back')}</button>`;
  const inApp = IN_APP && html`<div class="card"><span class="ci">${icon('info')}</span><div><p>${t('inApp', { b: IOS ? 'Safari' : 'Chrome' })}</p><div class="acts">${btn(t('copyLink'), 'copyHere')}</div></div></div>`;
  if (ui.step === 'code') {
    const digits = [...(ui.digits || '')];
    return html`<form class="step" data-form="code">${top}<h1>${t('codeTitle')}</h1>${err}
      ${ui.byLink ? html`<label data-k="link">${t('codeLabel')}<input id="code" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${ui.code || ''}"></label>`
        : html`<p data-k="hint">${t('codeHint')}</p><div class="pin" data-k="pin"><input id="pin" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="one-time-code" aria-label="${t('pin')}">${[0, 1, 2, 3].map((i) => html`<i class="${digits[i] ? 'full' : i === digits.length ? 'next' : ''}">${digits[i] || ''}</i>`)}</div>`}
      <button class="btn main wide" ${ui.busy ? 'disabled' : ''}>${ui.busy ? t('connecting') : t('next')}</button><button type="button" class="btn wide quiet" data-do="codeKind">${t(ui.byLink ? 'havePin' : 'haveLink')}</button></form>`;
  }
  if (ui.step === 'join') return html`<form class="step" data-form="join">${top}<h1>${t('joinTitle', { g: ui.peek.group })}</h1>
    <div class="crowd">${ui.peek.members.slice(0, 7).map((m) => face(m, 'sm'))}<span>${ui.peek.members.map((m) => m.name).slice(0, 4).join(', ')}${ui.peek.members.length > 4 ? ` +${ui.peek.members.length - 4}` : ''}</span></div>${inApp}
    <h2>${t('youTitle')}</h2>${whoForm()}<p class="promise">${icon('shield')}<span>${promise(5)}</span></p>${err}<button class="btn main wide" ${ui.busy ? 'disabled' : ''}>${ui.busy ? t('connecting') : t('join')}</button></form>`;
  if (ui.step === 'claim') return html`<form class="step" data-form="claim">${top}<h1>${t('joinTitle', { g: ui.peek.group })}</h1>
    <div class="crowd">${ui.peek.members.slice(0, 7).map((m) => face(m, 'sm'))}<span>${ui.peek.members.map((m) => m.name).slice(0, 4).join(', ')}${ui.peek.members.length > 4 ? ` +${ui.peek.members.length - 4}` : ''}</span></div>${inApp}
    <div class="photo">${face(ui.peek, 'mid')}<p><b>${t('claimAs', { g: ui.peek.group, n: ui.peek.name })}</b> ${t(HAND() ? 'claimSee' : 'claimView')}</p></div>
    ${HAND() && html`<p class="promise">${icon('shield')}<span>${promise(ui.peek.days)}</span></p>`}<p class="hint">${t('claimNot')}</p>${err}<button class="btn main wide" ${ui.busy ? 'disabled' : ''}>${ui.busy ? t('connecting') : t('join')}</button></form>`;
  const lasts = ui.step === 'create' && html`<h2>${t('lasts')}</h2>${pick('lasts', String(ui.lasts || 0), [['0', t('lastsEver')], ['1', t('lastsDay')], ['7', t('lastsWeek')]])}${ui.lasts > 0 && html`<p class="hint">${t('lastsWhy')}</p>`}`;
  if (ui.step === 'create') return html`<form class="step" data-form="create">${top}<h1>${t('start')}</h1>
    ${whoForm(html`<label>${t('groupName')}<input id="groupName" maxlength="30" autocomplete="off" placeholder="${t('groupHint')}"></label>`)}${lasts}<p class="promise">${icon('shield')}<span>${promise(5)}</span></p>${err}<button class="btn main wide" ${ui.busy ? 'disabled' : ''}>${ui.busy ? t('connecting') : t('create')}</button></form>`;
  return html`<div class="hello"><h1>Parea</h1><p>${t('lead')}</p>${inApp}${err}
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

  const wait = !connected(r);
  const helped = [...r.members.values()].filter((m) => m.sos);
  patch($('#top'), html`<button class="pill" data-do="groups" aria-label="${t('menu')}: ${r.group.name}"><span class="nm">${r.group.name}</span>${icon('down')}${[...rooms.values()].some((x) => x !== r && !x.seat.demo && talk.unread(x, saved.read[x.seat.gid])) && html`<i class="dot"></i>`}</button><span class="gap"></span>
    ${r.members.size > 1 && html`<button class="round${ui.fixing ? ' spin' : ''}" data-do="refresh" aria-label="${t('refresh')}">${icon('refresh')}</button>`}<button class="round" data-do="invite" aria-label="${t('inviteBtn')}">${icon('invite')}</button><button class="round" data-do="settings" aria-label="${t('settings')}">${icon('gear')}</button>`);
  patch($('#notes'), html`${r.seat.demo && html`<div class="note" data-k="demo"><span>${t('demoBar')}</span><button data-do="demoEnd">${t('demoEnd')}</button></div>`}
    ${wait && html`<div class="note" data-k="net">${icon('offline')}<span>${t(r.live.link === 'connecting' && !r.members.size ? 'connecting' : 'offline')}</span></div>`}
    ${sosNote(r)}${guardNote(r)}${r.me?.fake && html`<div class="note" data-k="hand">${icon('hand')}<span>${t('handOn')}</span><button data-do="handEnd">${t('handEnd')}</button></div>`}
    ${helped.filter((m) => m.id !== r.seat.mid).map((m) => html`<div class="note sos" data-k="sos-${m.id}">${icon('sos')}<span>${t('sosFrom', { n: m.name })}</span><button data-do="person" data-id="${m.id}">${t('show')}</button></div>`)}
    ${noMap && html`<div class="note" data-k="nomap"><span>${t('noMap')}</span></div>`}`);

  document.documentElement.style.setProperty('--notes', `${$('#notes').childElementCount ? $('#notes').offsetHeight + 10 : 0}px`);
  if (ui.chat && ui.chat !== 'all' && !r.members.has(ui.chat)) ui.chat = null;
  const m = ui.sel && r.members.get(ui.sel), pane = ui.draft ? 'place' : ui.chat ? 'chat' : m ? (ui.hist ? 'history' : 'person') : 'tabs';
  $('#sheet').dataset.pane = pane;
  patch($('#tabs'), pane !== 'tabs' ? '' : html`${TABS.map((k) => html`<button role="tab" aria-selected="${String(ui.tab === k)}" class="${ui.tab === k ? 'on' : ''}" data-do="tab" data-v="${k}">${t(k)}${k === 'chat' && talk.count(talk.unread(r, saved.read[r.seat.gid]))}</button>`)}`);
  const panel = $('#panel'), log = pane === 'chat' && `${r.seat.gid} ${ui.chat}`;
  patch(panel, ui.draft ? placePane() : pane === 'chat' ? chatPane(r) : m ? (ui.hist ? historyPane(r) : personPane(r, m)) : ui.tab === 'places' ? placesTab(r) : ui.tab === 'chat' ? talk.chatTab(r, saved.read[r.seat.gid]) : ui.tab === 'activity' ? activityTab(r) : peopleTab(r));
  if (log && (ui.log !== log || ui.end)) { panel.scrollTop = panel.scrollHeight; ui.end = true; }   // the newest message is at the bottom, unless they are reading further up
  ui.log = log;
  badge();
  patch($('#acts'), html`<button class="btn sosbtn" data-do="sos">${t('sos')}</button><button class="btn main" data-do="checkin">${icon('smile')}${t('checkin')}</button><span class="gap"></span>
    <button class="round" data-do="fit" aria-label="${t('fit')}">${icon('all')}</button><button class="round" data-do="locate" aria-label="${t('locate')}">${icon('locate')}</button>`);
  for (const d of stack) d.redraw();
  drawMap(r, dark);
  $('#grab').setAttribute('aria-label', t('expand'));
  $('#tabs').dataset.on = TABS.indexOf(ui.tab);
}

const TABS = ['people', 'places', 'chat', 'activity'];

function chatPane(r) {
  const m = ui.chat !== 'all' && r.members.get(ui.chat), top = talk.newest(r, ui.chat), seen = (saved.read[r.seat.gid] ??= {});
  if (!document.hidden && top > (seen[ui.chat] || 0)) { seen[ui.chat] = top; keep(); swept(r, ui.chat); }
  return talk.chatPane(r, ui.chat, m ? status(r, m, true).text : others(r).map((x) => x.name).join(', '), !!m && (!m.loc || stale(r, m)));
}
/** What has been read here needs no notice any more. */
async function swept(r, id) {
  const tag = `chat-${id === 'all' ? r.seat.gid : id}`;
  if (APP >= 7) return NATIVE.read(tag);
  try { for (const n of await (await navigator.serviceWorker?.getRegistration())?.getNotifications({ tag }) || []) n.close(); } catch { /* no alerts in this browser */ }
}
/** The number on the app's own icon, where there is one. */
let shown = 0;
function badge() {
  const n = [...rooms.values()].reduce((s, r) => s + (r.seat.demo ? 0 : talk.unread(r, saved.read[r.seat.gid])), 0);
  if (n === shown) return;
  shown = n;
  (n ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => {});
}

/** Somebody is looking for this phone. The Android app rings by itself, this only says who it was and stops it. */
function found(r, by) {
  const m = r.members.get(by);
  if (!m || document.hidden) return;
  if (APP < 7) talk.ring();
  dialog(() => html`<div class="alarm">${face(m, 'big')}<h2>${t('buzzFrom', { n: m.name })}</h2><button class="btn main" data-do="close">${t('buzzFound')}</button></div>`, { cls: 'small', onClose: () => { talk.quiet(); if (APP >= 7) NATIVE.found(); } });
}

/** "Keep an eye on me", and a link that is out: both stay on the screen for as long as they last. */
function guardNote(r) {
  const g = r.me?.guard, note = (k, cls, ic, text, acts) => html`<div class="note ${cls}" data-k="${k}">${icon(ic)}<span>${text}</span>${acts}</div>`;
  return [g && note('guard', g.over ? 'sos' : '', 'shield', t(g.over ? 'guardOver' : 'guardOn', { t: clock(g.until) }), [!g.over && html`<button data-do="guardMore">${t('guardMore')}</button>`, html`<button data-do="guardOk">${t('sosEnd')}</button>`]),
    r.me?.share > r.now && note('share', '', 'link', t('liveOn', { t: clock(r.me.share) }), html`<button data-do="liveStop">${t('liveStop')}</button>`),
    ...others(r).filter((m) => m.guard?.over).map((m) => note(`guard-${m.id}`, 'sos', 'shield', t('guardGone', { n: m.name, t: clock(m.guard.until) }), html`<button data-do="person" data-id="${m.id}">${t('show')}</button>`))];
}

/** What has really happened with my SOS so far. Never "sent" on a guess. */
function sosNote(r) {
  const q = todo(r).sos, mine = r.mine;
  const note = (k, lines, act, label, more) => html`<div class="note sos ${more ? 'full' : ''}" data-k="sos-me" data-now="${k}">${icon('sos')}<span>${lines.map((x) => html`<span>${x}</span>`)}</span>${more ? html`<div class="do"><button data-do="ready">${t('sosEach')}</button><button data-do="${act}">${label}</button></div>` : html`<button data-do="${act}">${label}</button>`}</div>`;
  if (q?.on) return note('waiting', [hanging(r, 'sos') && Date.now() - q.at > 1200 ? t('sosOffline') : t('sosSending')], 'sosDrop', t('cancel'));
  if (q && r.me?.sos) return note('ending', [t('sosEnding')], 'sosEnd', t('sosEnd'));
  if (!(r.me?.sos || (r.seat.demo && mine?.sos))) return '';
  const all = r.seat.demo ? others(r).map((m) => ({ m, how: 'sent' })) : roll(r), who = (...how) => all.filter((x) => how.includes(x.how)), names = (l, why) => l.map((x) => (why ? `${x.m.name} (${x.why})` : x.m.name)).join(', '), saw = who('saw'), rings = who('rings'), shown = who('shown'), sent = who('sent'), no = who('no');
  const l = mine?.loc, seen = !l ? t('sosBlind') : mine.lost || r.now - l.ts > 2 * MIN ? t({ off: 'sosOldOff', saver: 'sosOldSaver', mock: 'sosOldMock' }[mine.lost] || 'sosOld', { t: since(l.ts, r.now) }) : t(vague() ? 'sosVague' : 'sosSee');
  return note('on', [!all.length ? t('sosAlone') : saw.length ? t('sosSaw', { n: names(saw) }) : rings.length + shown.length ? t('sosUnseen') : t('sosNobody'), rings.length ? t('sosRings', { n: names(rings) }) : '', shown.length ? t('sosShown', { n: names(shown) }) : '',
    sent.length && saw.length + rings.length + shown.length + no.length ? t('sosWait', { n: names(sent) }) : '', no.length ? t('reachNot', { n: names(no, no.length === 1) }) : '', all.length ? seen : ''].filter(Boolean), 'sosEnd', t('sosEnd'), all.length > 0 && !r.seat.demo);
}

function drawMap(r, dark) {
  const people = [...r.members.values()].map((m) => {
    const own = m.id === r.seat.mid, mode = own ? sharing(r) : m.mode;
    const l = own && mode === 'precise' && !m.fake && r.seat.share !== false ? here(r) : m.loc;
    if (!l || mode === 'paused') return null;
    const afloat = m.loc?.mv && view?.afloat(l);
    if (typeof afloat === 'boolean' && r.ships.get(m.id) !== afloat) { r.ships.set(m.id, afloat); later(); }
    const mv = m.sos ? null : moving(r, m), age = m.fake ? 0 : r.now - l.ts - (own && l === geo.seen ? r.skew : 0), old = !!m.lost || age > STALE, mood = r.moods.get(m.id);
    return { id: m.id, name: m.name, color: m.color, photo: m.photo, lat: l.lat, lon: l.lon, acc: l.acc, me: own, sos: m.sos, rough: mode === 'approx' || dim({ ...m, loc: l, mode }), old, mv, at: mode === 'precise' ? r.places.find((x) => x.id === m.place) : null,
      say: bubble(r, m), mood: mood?.until > Date.now() ? mood : null,
      tag: `${own ? t('me') : m.name}${age > 90e3 ? ` · ${ago(l.ts, r.now)}` : mv && !own ? ` · ${fast(l.spd || 0)}` : ''}` };
  }).filter(Boolean);

  if (!view && !noMap) {
    const c = people.find((p) => p.me) || people[0] || saved.last;
    try {
      view = new MapView($('#map'), {
        dark, lang: getLang(), center: c && [c.lon, c.lat], zoom: c ? 13 : undefined,
        on: { person: (id) => ACT.person({ id }), pile: (ids) => pile(ids), place: (id) => ACT.placeOpen({ id }), tap: () => { if (ui.sel && !ui.hist && !ui.chat) ACT.back(); }, drag: () => { ui.follow = false; }, idle: named },
      });
      view.map.on('move', () => { if (ui.draft) { Object.assign(ui.draft, view.center()); view.draft = ui.draft; view.paint(); } });
      if (window.__test) window.__map = view;
      pads();
    } catch { noMap = true; later(); return; }
  }
  if (!view) return;
  view.look(dark, getLang());
  view.satellite?.(room()?.sky, saved.photo);
  const h = opened(r);
  let route = null;
  if (h?.list.length) {
    const stops = h.list.filter((s) => s.kind === 'stop'), of = (s) => way(h, s).map((p) => [p.lon, p.lat]);
    route = { color: h.m.color, lines: h.list.filter((s) => s.kind === 'trip').map(of).filter((l) => l.length > 1), stops: stops.map((s) => ({ ...s, on: h.list.indexOf(s) === ui.hist.on })) };
    if (ui.hist.fit !== h.key) { ui.hist.fit = h.key; pads(); view.fit([...stops, ...h.list.filter((s) => s.kind === 'trip').flatMap((s) => way(h, s))], 16, h.day.k > 0); }
  }
  // The history is about one person, and about then: the others, and for older days also where they are now, would only be in the way.
  view.update({ edges: !h && !ui.draft, people: h ? people.filter((p) => p.id === h.m.id && h.day.k === 0) : people, places: r.places, sel: ui.sel, route, draft: ui.draft, park: ui.sel === r.seat.mid && !h && ui.parked?.gid === r.seat.gid ? ui.parked : null });
  if (!fitted && people.length && !ui.draft && !h) { fitted = true; pads(); view.fit(people, 15.5); }
  if (ui.sel && ui.follow && !h) {
    const p = people.find((x) => x.id === ui.sel), k = p && `${p.lat},${p.lon}`;
    if (k && k !== ui.followed) { ui.followed = k; view.go(p); }
  }
  const mine = people.find((p) => p.me);
  if (mine && !r.seat.demo) saved.last = { lat: mine.lat, lon: mine.lon };
}

/** The points of one trip, with where it began and where it ended. */
const way = (h, s) => h.got.pts.filter(([ts]) => ts >= s.start && ts <= s.end).map(([, lat, lon]) => ({ lat, lon }));

/** Several people on one spot: zoom in while that separates them, then just list them. */
function pile(ids) {
  const r = room(), ps = ids.map((id) => r.members.get(id)?.loc || here(r)).filter(Boolean);
  const spread = Math.max(...ps.map((p) => dist(ps[0], p)));
  if (spread > 40 && view.map.getZoom() < 17) return view.fit(ps, 18);
  dialog(() => html`<h2>${t('together', { n: ids.length })}</h2><div class="rows">${ids.map((id) => r.members.get(id)).filter(Boolean).map((m) => html`<button class="person" data-do="person" data-id="${m.id}">${face(m)}<span class="txt"><b>${m.id === r.seat.mid ? t('you') : m.name}</b><span class="sub">${status(r, m).text}</span></span></button>`)}</div>`);
}

/** Once the map has settled, see which street everybody in view is on. */
function named() {
  const r = room(), lang = getLang();
  if (!r || !view || ui.step) return;
  const b = view.map.getBounds();
  let all, fresh = false;
  for (const m of r.members.values()) {
    const l = m.loc;
    if (!l || m.mode !== 'precise' || dim(m) || !b.contains([l.lon, l.lat])) continue;
    const had = r.on.get(m.id), k = `${l.lat},${l.lon},${l.acc},${l.hdg},${lang}`;
    if (had?.k === k) continue;
    all ??= view.roads?.();
    if (!all) return;
    const now = choose(l, around(l, all), had?.lang === lang && dist(had, l) < 300 ? had : null);
    r.on.set(m.id, { ...now, k: now && k, lang, lat: l.lat, lon: l.lon });
    if (now?.name !== had?.name || now?.close !== had?.close) fresh = true;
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
const pick = (act, now, opts) => html`<div class="pick" role="radiogroup">${opts.map(([v, label]) => html`<button type="button" role="radio" aria-checked="${String(v === now)}" class="${v === now ? 'on' : ''}" data-do="${act}" data-v="${v}">${label}</button>`)}</div>`;

function qr(text) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return html`<svg class="qr" viewBox="-2 -2 ${n + 4} ${n + 4}" role="img" aria-label="${t('qrLabel')}"><path d="${d}"/></svg>`;
}

const inviteLink = (r) => `${location.origin}/#join=${r.group.code}`;
const pretty = (code) => (code.match(/.{1,4}/g) || []).join('-');

const DIALOG = {
  invite: (r) => {
    const p = ui.pin?.gid === r.seat.gid ? ui.pin : null, live = p?.until > r.now;
    if (p?.until && !live) { ui.pin = null; r.send({ t: 'short' }); }          // expired while it was on screen
    return html`${head(t('inviteTitle', { g: r.group.name }))}
      <div class="digits" role="img" aria-label="${t('pinShow')}: ${live ? [...p.code].join(' ') : ''}">${[0, 1, 2, 3].map((i) => html`<b data-k="${i}${live ? p.code : ''}">${live ? p.code[i] : '·'}</b>`)}</div>
      <p class="hint mid">${live ? t('pinUntil', { t: clock(p.until) }) : t('connecting')} ${t('pinWhy')}</p>
      <h3>${t('orLink')}</h3><div class="row two"><button class="btn main" data-do="shareLink">${icon('share')}${t('shareLink')}</button><button class="btn" data-do="copyInvite">${icon('copy')}${t('copyLink')}</button></div>
      ${r.group.code && qr(inviteLink(r))}<p class="code">${pretty(r.group.code)}</p>
      <p class="hint">${t('inviteWhy')}</p>${r.me?.admin && html`<button class="btn wide quiet" data-do="recode">${icon('refresh')}${t('newCode')}</button>`}`;
  },

  groups: () => html`${head(t('groups'))}<div class="rows">${[...rooms.values()].map((r) => html`<button class="person${r === room() ? ' now' : ''}" data-do="goGroup" data-id="${r.seat.gid}"><span class="faces">${[...r.members.values()].slice(0, 3).map((m) => face(m, 'sm'))}</span><span class="txt"><b>${r.group.name}</b><span class="sub">${r.members.size === 1 ? t('member1') : t('members', { n: r.members.size })}${r.group.ends && ` · ${t('lastsTo', { t: when(r.group.ends, r.now) })}`}</span></span>${talk.count(talk.unread(r, saved.read[r.seat.gid]))}${r === room() && icon('check')}</button>`)}</div>
    <div class="row two"><button class="btn" data-do="create">${icon('plus')}${t('newGroup')}</button><button class="btn" data-do="haveCode">${icon('link')}${t('joinOther')}</button></div>`,

  mode: (r) => {
    const m = sharing(r), opt = (v, ic, a, b) => html`<button class="item opt${m === v ? ' on' : ''}" role="radio" aria-checked="${String(m === v)}" data-do="setMode" data-v="${v}">${icon(ic)}<span class="txt"><b>${a}</b><span class="sub">${b}</span></span>${m === v && icon('check', 'go')}</button>`;
    return html`${head(t('shareTitle'))}${calling(r) && html`<p>${t('afterSos')}</p>`}<div class="list" role="radiogroup">${opt('precise', 'exact', t('mExact'), t('mExactWhy'))}${opt('approx', 'rough', t('mRough'), m === 'approx' && r.me?.sharp ? t('sharingRoughTo', { t: when(r.me.sharp, r.now) }) : t(r.me?.ot && !r.me.line ? 'mRoughOt' : 'mRoughWhy'))}
      ${m === 'approx' && html`<div class="pauses">${btn(t('p1h'), 'roughly', '', '1')}${btn(t('pTomorrow'), 'roughly', '', 'am')}${btn(t('noLimit'), 'roughly', '', '0')}</div>`}
      <div class="item opt${m === 'paused' ? ' on' : ''}">${icon('pause')}<span class="txt"><b>${t('mPause')}</b><span class="sub">${m !== 'paused' ? t(r.me?.ot && !r.me.line ? 'mPauseOt' : 'mPauseWhy') : hanging(r, 'mode') ? t('pausePending') : (r.me.after || r.me).resume ? t('pausedUntil', { t: when((r.me.after || r.me).resume, r.now) }) : t('sharingPaused')}</span></span>${m === 'paused' && icon('check', 'go')}</div>
      <div class="pauses">${btn(t('p1h'), 'pause', '', '1')}${btn(t('pTomorrow'), 'pause', '', 'am')}${btn(t('pOff'), 'pause', '', '0')}</div></div>
      <h3>${t('history')}</h3>${pick('keep', r.me?.prefs.route === false ? '0' : String(r.me?.prefs.days || 1), [['0', t('keep0')], ['1', t('keep1')], ['5', t('keep5')]])}<p class="hint">${t('keepWhy')}</p>
      <div class="list">${(PHONE || r.me?.ot) && !r.seat.demo && item('background', t('bgRow'), bgLine(r), 'background')}</div>`;
  },

  checkin: (r) => html`${head(t('checkinTo'))}<div class="emojis all">${EMOJI.map((e) => html`<button data-do="emoji" data-v="${e}">${e}</button>`)}</div><div class="quick">${['q1', 'q2', 'q3', 'q4'].map((k) => btn(t(k), 'say', '', t(k)))}</div>
    <form class="talk" data-form="say"><input id="sayText" maxlength="140" autocomplete="off" aria-label="${t('message')}" placeholder="${t('message')}"><button class="btn main">${t('send')}</button></form>
    <div class="list">${item('shield', t('guard'), t('guardWhy'), 'guard')}${!r.seat.demo && item('link', t('live2'), t('live2Why'), 'liveLink')}</div>`,

  guard: () => html`${head(t('guard'))}<p>${t('guardWhy')}</p><h3>${t('forLong')}</h3>${pick('guardFor', String(ui.guard), [['15', t('m15')], ['30', t('m30')], ['60', t('h1')], ['120', t('h2')]])}
    <form data-form="guard" class="form"><label>${t('guardNote')}<input id="guardNote" maxlength="80" autocomplete="off" placeholder="${t('guardHint')}"></label><button class="btn main wide">${icon('shield')}${t('guardStart')}</button></form>`,

  liveLink: (r) => {
    const s = ui.shared?.gid === r.seat.gid && r.me?.share > r.now && ui.shared;
    return html`${head(t('live2'))}<p>${t('live2Why')}</p>${s ? html`<p class="good">${icon('check')}${t('liveOn', { t: clock(s.until) })}</p><div class="row two"><button class="btn main" data-do="liveShare">${icon('share')}${t('shareLink')}</button><button class="btn" data-do="liveCopy">${icon('copy')}${t('copyLink')}</button></div><button class="btn wide quiet" data-do="liveStop">${t('liveStop')}</button>`
      : html`<h3>${t('forLong')}</h3>${pick('liveFor', String(ui.liveFor), [['15', t('m15')], ['60', t('h1')], ['480', t('h8')]])}<button class="btn main wide" data-do="liveMake">${icon('link')}${t('liveMake')}</button>`}`;
  },

  emoji: (r) => { const m = r.members.get(ui.emojiTo); return html`${head(m ? t('emojiOne', { n: m.name }) : t('emojiTo'))}<div class="emojis all">${EMOJI.map((e) => html`<button data-do="emoji" data-v="${e}" data-id="${ui.emojiTo || ''}">${e}</button>`)}</div>
    <form class="talk" data-form="emoji"><input id="emojiText" maxlength="16" autocomplete="off" aria-label="${t('emojiOther')}" placeholder="${t('emojiOther')}"><button class="btn main">${t('send')}</button></form>`; },

  // The button keeps itself: redrawing it under a finger would start it over.
  sos: (r) => html`${head(t('sosTitle'))}<p>${t('sosWhy')}</p><button class="hold" id="hold" data-keep><span>${icon('sos')}${t('sosHold')}</span></button>${reachLine(r)}<p class="hint">${t('sosNote')}</p>${!r.seat.demo && r.members.size > 1 && html`<button class="btn wide quiet" data-do="ready">${icon('check')}${t('readyTitle')}</button><button class="btn wide quiet" data-do="drill">${icon('bell')}${t('drill')}</button>`}`,

  /** Who would hear an SOS, what is missing on this phone, and a trial of it here. While mine is on: how it stands with each of them. */
  ready(r) {
    const on = !!r.me?.sos, list = lacks(thisPhone()), can = APP >= 7 || pushState() === 'on';
    return html`${head(t(on ? 'eachTitle' : 'readyTitle'))}${on ? '' : html`<h3>${t('readyMine')}</h3>${list.length ? html`<div class="list">${fixes(list)}</div>` : html`<p class="good">${icon('check')}${t('readyOk')}</p><p class="hint">${t('readyWhen')}</p>`}
      ${ui.trial?.gid === r.seat.gid && trial(ui.trial, r.now, mute(), APP >= 7)}${can && html`<button class="btn wide" data-do="trial" ${ui.trial?.due > r.now ? 'disabled' : ''}>${icon('bell')}${t('trialBtn')}</button>`}${APP >= 7 && !runs() && html`<div class="list">${toggle(!saved.sosShut, 'sosShut', '', t('shutToggle'), t('shutToggleWhy'))}</div>`}<h3>${t('readyAll')}</h3>`}
      ${others(r).length ? html`<div class="list">${rows(r)}</div>${roll(r).some((x) => x.away) && html`<p class="hint">${t('awayWhy')}</p>`}` : html`<p>${t('reachAlone')}</p>`}`;
  },

  drill(r) {
    const d = ui.drill?.gid === r.seat.gid && ui.drill;
    if (!d) return html`${head(t('drillTitle'))}<p>${t('drillWhy')}</p><div class="row two"><button class="btn" data-do="close">${t('cancel')}</button><button class="btn main" data-do="drillNow">${t('drillNow')}</button></div>`;
    return html`${head(t('drillTitle'))}<p>${t('drillSent')}</p><div class="list">${others(r).map((m) => {
      const rang = d.got.includes(m.id), no = d.cant?.find((x) => x.id === m.id);
      return html`<div class="item">${icon(rang ? 'check' : 'bell', rang ? 'ok' : '')}<span class="txt"><b>${m.name}</b><span class="sub">${rang ? t('drillRang') : no ? `${t('drillCant')}: ${whyNot(r, no)}` : d.old?.includes(m.id) ? t('drillOld') : t(r.now - d.ts > 25e3 ? 'drillSilent' : 'drillWait')}</span></span></div>`;
    })}</div>`;
  },

  leave: (r) => {
    const mine = r.places.filter((p) => p.mid === r.seat.mid);
    return html`<p class="ask">${t('leaveSure', { g: r.group.name })}</p>${mine.length > 0 && html`<div class="list">${toggle(!ui.keepPlaces, 'leaveKeep', '', t('leavePlaces'), mine.map((p) => p.name).join(', '))}</div>`}
      <div class="row two"><button class="btn" data-do="close">${t('cancel')}</button><button class="btn bad" data-do="leaveNow">${t('leave')}</button></div>`;
  },

  settings: (r) => {
    const p = pushState();
    return html`${head(t('settings'))}
      <div class="list">${item('edit', t('profile'), '', 'profile')}${item('exact', t('shareTitle'), t(sharing(r) === 'paused' ? 'paused' : sharing(r) === 'approx' ? 'rough' : 'exact'), 'mode')}${PHONE && !r.seat.demo && item('background', t('bgRow'), bgLine(r), 'background')}${r.me?.mayfake && !r.seat.demo && item('hand', t('handTitle'), r.me.fake ? t('handOn') : '', 'hand')}</div>
      <h3>${t('alerts')}</h3><div class="list">${p === 'app' ? toggle(phone().alerts, 'nativeAsk', 'alerts', t('alertsName'), t(phone().alerts ? 'alertsOn' : 'alertsOff'))
        : toggle(p === 'on', p === 'on' ? 'alertsOff' : 'alertsOn', '', t('alertsName'), { blocked: t('alertsBlocked'), ios: t('alertsIos'), no: t('alertsNo') }[p] || t(p === 'on' ? 'alertsOn' : 'alertsOff'))}
        ${toggle(r.me?.prefs.places, 'pref', 'places', t('aPlaces'))}${toggle(r.me?.prefs.checkins, 'pref', 'checkins', t('aCheckins'), t('aSos'))}${toggle(r.me?.prefs.buzz !== false, 'pref', 'buzz', t('buzzPref'), t('buzzPrefWhy'))}${!r.seat.demo && item(lacks(thisPhone()).length ? 'info' : 'check', t('readyTitle'), lacks(thisPhone())[0]?.a || t('readyOk'), 'ready')}${toggle(saved.sosSound, 'sosSound', '', t('sosSound'), t('sosSoundWhy'))}${APP >= 2 && !r.seat.demo && item('sos', t('pinTitle'), t('pinSosWhy'), 'pinSos')}</div>
      <h3>${t('theme')}</h3>${pick('theme', saved.theme, [['auto', t('auto')], ['light', t('light')], ['dark', t('dark')]])}
      <h3>${t('language')}</h3>${pick('lang', getLang(), [['el', 'Ελληνικά'], ['en', 'English']])}
      <div class="list">${APP >= 7 && !r.seat.demo && toggle(r.me?.prefs.drive, 'driving', '', t('drPref'), t('drPrefWhy'))}${APP >= 7 && !r.seat.demo && toggle(phone().crash, 'crash', '', t('crash'), t('crashWhy'))}${toggle(saved.awake, 'awake', '', t('awake'), t('awakeWhy'))}${r.sky && toggle(saved.photo, 'photoMap', '', t('photoMap'), t('photoMapWhy'))}${canInstall() && item('download', t('install'), '', 'install')}${!r.seat.demo && item('device', t('otherDevice'), '', 'other')}${!r.seat.demo && [...rooms.values()].some((x) => x.me?.devices > 1 || (x.me?.ot && !x.seat.link && !x.seat.own)) && item('out', t('outAll'), t('outAllWhy'), 'alone')}</div>
      <h3>${r.group.name}</h3><div class="list">${r.me?.admin && item('edit', t('rename'), '', 'rename')}${!r.seat.demo && item('out', t('leave'), '', 'leave')}</div>
      <details><summary>${t('privacy')}</summary><p>${t('privacyText')}</p></details>`;
  },

  profile: (r) => html`${head(t('youTitle'))}<form data-form="profile" class="form">${whoForm(html`<label>${t('phoneNo')}<input id="whoPhone" type="tel" inputmode="tel" maxlength="20" autocomplete="tel" value="${r.mine?.phone || ''}"></label><p class="hint">${t('phoneWhy')}</p>`)}<button class="btn main wide">${t('save')}</button></form>`,
  rename: (r) => html`${head(t('rename'))}<form data-form="rename" class="form"><label>${t('groupName')}<input id="newName" maxlength="30" autocomplete="off" value="${r.group.name}"></label><button class="btn main wide">${t('save')}</button></form>`,
  watch(r) {
    const w = ui.watch, m = r.members.get(w.of), all = r.me?.watches || [], late = w.kind === 'late';
    if (!m) return '';
    return html`${head(t('wTitle', { n: m.name }))}${pick('watchKind', w.kind, [['late', t('wLate')], ['still', t('wStill')]])}
      ${late ? (!r.places.length ? html`<p>${t('wNoPlaces')}</p><button class="btn wide" data-do="addPlace">${icon('plus')}${t('addPlace')}</button>` : html`<h3>${t('wPlace')}</h3><div class="chips">${r.places.map((p) => html`<button class="btn${p.id === w.place ? ' main' : ''}" aria-pressed="${String(p.id === w.place)}" data-do="watchPlace" data-id="${p.id}">${icon(p.icon)}${p.name}</button>`)}</div>
        <h3>${t('wBy')}</h3><input id="watchTime" type="time" value="${w.time}" aria-label="${t('wBy')}">
        <h3>${t('wDays')}</h3><div class="days">${talk.WEEK.map((d) => html`<button class="btn${w.days.includes(d) ? ' main' : ''}" aria-pressed="${String(w.days.includes(d))}" data-do="watchDay" data-v="${d}">${talk.dayShort(d)}</button>`)}</div><p class="hint">${w.days.length ? talk.daysText(w.days) : t('wDaysWhy')}</p>`)
        : html`<h3>${t('wHours')}</h3>${pick('watchHours', String(w.hours), [6, 8, 12, 24].map((h) => [String(h), t('wHoursN', { h })]))}`}
      <p>${t(late ? 'wLateWhy' : 'wStillWhy')} ${t('wKnows', { n: m.name })}</p>
      ${all.length >= 12 ? html`<p class="stale">${icon('info')}<span>${t('wFull', { n: all.length })}</span></p>` : html`<button class="btn main wide" data-do="watchSet" ${(late && !r.places.length) || (!late && all.some((x) => x.of === w.of && x.kind === 'still')) ? 'disabled' : ''}>${t('wSet')}</button>`}
      ${watching(r, m)}`;
  },

  drives(r) {
    const m = r.members.get(ui.drives), list = r.drives[ui.drives];
    if (!m) return '';
    const s = list && talk.sum(list), box = (k, v, hot) => html`<div class="${hot ? 'hot' : ''}"><dd>${v}</dd><dt>${t(k)}</dt></div>`, mins = (x) => (x ? short(x * 1000) : '0');
    return html`${head(t('drTitle'))}<p class="sub">${m.id === r.seat.mid ? t('you') : m.name}</p>${!list ? html`<p class="empty">…</p>` : !list.length ? html`<p class="empty">${t('drNone')}</p>`
      : html`<dl class="tiles">${box('drTrips', s.n)}${box('drKm', far(s.km * 1000))}${box('drTop', fast(s.top / 3.6))}${box('drBrakes', s.brakes, s.brakes > 0)}${box('drJumps', s.jumps, s.jumps > 0)}${box('drFast', mins(s.fast), s.fast > 0)}${box('drHand', mins(s.hand), s.hand > 0)}</dl>
        <div class="list">${list.map((d) => html`<div class="item" data-k="${d.ts}">${icon('car')}<span class="txt"><b>${when(d.ts, r.now)}</b><span class="sub">${t('drTrip', { d: far(d.km * 1000), s: fast(d.top / 3.6) })} · ${short(d.min * MIN)}${d.brakes > 0 && ` · ${t('drBrakes')}: ${d.brakes}`}${d.jumps > 0 && ` · ${t('drJumps')}: ${d.jumps}`}${d.hand > 0 && ` · ${t('drHand')}: ${mins(d.hand)}`}</span></span></div>`)}</div>`}<p class="hint">${t('drNote')}</p>`;
  },

  other: () => html`${head(t('otherDevice'))}${ui.ticket ? qr(ui.ticket) : html`<p class="empty">…</p>`}<p>${t('otherWhy')}</p><button class="btn wide" data-do="copyTicket">${icon('copy')}${t('copyLink')}</button>`,
  installIos: () => html`${head(t('install'))}<p>${t('installIos')}</p>`,

  /** What Android has to allow, one thing at a time, and at the end the question itself. Whoever has allowed it all for another group only gets that. */
  setup(r) {
    const s = phone(), maker = brand(s.maker), skip = ui.skip || {};
    const steps = [
      { k: 'location', ic: 'locate', ok: s.loc !== 'none' && s.exact !== false, a: t('nbLoc'), b: t('nbLocWhy') },
      { k: 'always', ic: 'pin', ok: s.loc === 'always', a: t('nbAlways'), b: t('nbAlwaysWhy') },
      { k: 'alerts', ic: 'bell', ok: s.alerts, a: t('nbAlerts'), b: t('nbAlertsWhy') },
      { k: 'battery', ic: 'battery', ok: s.battery, a: t('nbBattery'), b: t('nbBatteryWhy') },
      ...(maker && !runs() ? [{ k: 'maker', ic: 'gear', ok: saved.later.maker > 0, a: t('setupMaker', { m: maker }), b: t('oemWhy') }] : []),
    ];
    ui.steps ||= steps.some((x) => !x.ok) ? steps.length + 1 : 1;       // how many there were at the beginning
    const now = steps.findIndex((x) => !x.ok && !skip[x.k]), x = steps[now], n = now < 0 ? ui.steps : now + 1;
    const top = html`${head(t('setupTitle'))}${ui.steps > 1 && html`<p class="hint">${t('setupStep', { n, m: ui.steps })}</p>`}`;
    if (!x) return html`${top}<h3>${t('setupLast', { g: r.group.name })}</h3><p>${t('setupLastWhy')}</p><div class="row two"><button class="btn" data-do="setupNot">${t('setupNot')}</button><button class="btn main" data-do="setupYes" ${s.loc === 'none' ? 'disabled' : ''}>${t('setupYes')}</button></div>`;
    return html`${top}<div class="permit">${icon(x.ic)}<div><h3>${x.a}</h3><p>${x.b}</p></div></div>${x.k === 'maker' && html`<ol class="steps small">${t(`oem${maker}`).split(' | ').map((l) => html`<li>${l}</li>`)}</ol>`}
      <div class="row two"><button class="btn" data-do="setupSkip" data-v="${x.k}">${t(x.k === 'maker' ? 'setupDid' : 'setupSkip')}</button><button class="btn main" data-do="nativeAsk" data-v="${x.k === 'maker' ? 'app' : x.k}">${t(x.k === 'maker' ? 'setupOpen' : 'nbAllow')}</button></div>
      <button class="btn wide quiet" data-do="setupNot">${t('setupNot')}</button>`;
  },

  background(r) {
    if (NATIVE) {
      const s = phone(), need = (ok, ic, a, b, what) => html`<div class="item">${icon(ok ? 'check' : ic, ok ? 'ok' : '')}<span class="txt"><b>${a}</b>${!ok && html`<span class="sub">${b}</span>`}</span>${!ok && btn(t('nbAllow'), 'nativeAsk', '', what)}</div>`;
      return html`${head(t('bgTitle'))}<p>${t('nbWhy')}</p><div class="list">${need(s.loc !== 'none' && s.exact !== false, 'locate', t('nbLoc'), t('nbLocWhy'), 'location')}${need(s.alerts, 'bell', t('nbAlerts'), t('nbAlertsWhy'), 'alerts')}${need(s.loc === 'always', 'pin', t('nbAlways'), t('nbAlwaysWhy'), 'always')}${need(s.battery, 'battery', t('nbBattery'), t('nbBatteryWhy'), 'battery')}${s.limited && need(false, 'info', t('lackLimited'), t('limitedWhy'), 'app')}</div>
        ${saved.seats.length > 1 && html`<p class="hint">${t('nbOnly', { g: r.group.name })}</p>`}${bgOn(r) ? html`<p class="good">${icon('check')}${t('nbIsOn')}</p>` : ''}<button class="btn wide ${bgOn(r) ? '' : 'main'}" data-do="bgSwitch" ${s.loc === 'none' ? 'disabled' : ''}>${t(bgOn(r) ? 'nbStop' : 'nbStart')}</button><p class="hint">${t('bgPause')}</p>${oem(s.maker)}`;
    }
    const step = (n, title, why, act) => html`<li><b>${title}</b>${why && html`<p>${why}</p>`}${act}</li>`;
    if (ANDROID) return html`${head(t('appGet'))}<p>${t('appWhy')}</p><ol class="steps">${step(1, t('appStep1'), t('appStep1Why'), html`<a class="btn main" href="/parea.apk" download="parea.apk">${icon('download')}${t('appDownload')}</a>`)}${step(2, t('appStep2'), t('appStep2Why'), ui.ticket && html`<a class="btn" href="parea://open?u=${encodeURIComponent(ui.ticket)}">${icon('play')}${t('appOpen')}</a>`)}</ol>`;
    // An iPhone, through OwnTracks: what is known about it, and then the way there.
    const on = r.me?.ot && r.me.pinged, p = r.me?.phone, late = shut(r), where = t('bg4Ios');
    const is = (ok, a, why) => html`<div class="item">${icon(ok ? 'check' : 'info', ok ? 'ok' : '')}<span class="txt"><b>${a}</b>${!ok && html`<span class="sub">${why}</span>`}</span></div>`;
    const copyBtn = html`<button class="btn" data-do="copyOt">${icon('copy')}${t(r.me?.ot && !ui.link ? 'bgNew' : 'bg2Btn')}</button>`;
    return html`${head(t('bgTitle'))}<p>${t('bgWhy')}</p>${on && html`<div class="list">${is(!late, t(late ? 'lackOt' : 'otSends', { t: since(r.me.pinged, r.now) }), t('otShut'))}${is(!r.mine?.slow, t(r.mine?.slow ? 'otMoveNo' : 'otMove'), t('otMoveWhy'))}${is(p?.always, t('nbAlways'), p?.always === false ? where : t('otAsk'))}${is(p?.exact !== false, t('otExact'), where)}</div>`}
      <ol class="steps">${step(1, t('ot1'), t('ot1Why'), html`<a class="btn" target="_blank" rel="noopener" href="https://apps.apple.com/app/id692424691">${icon('download')}App Store</a>`)}${step(2, t('ot2'), t('ot2Why'))}
      ${step(3, t('ot3'), t('ot3Why'), r.me?.ot && r.seat.own ? html`<a class="btn main" id="tune" href="${tune(r.seat.own)}">${icon('gear')}${t('ot3Btn')}</a>` : html`<button class="btn main" data-do="tune">${icon('gear')}${t('ot3Btn')}</button>`)}${step(4, t('bg4'), where)}</ol>
      <p class="hint">${t('otEnd')}</p><details><summary>${t('otHand')}</summary><p>${t('otHandWhy')}</p><p>${t('bg2Why')}</p>${copyBtn}</details>
      <p class="hint">${t('bgPause')}</p>${r.me?.ot && html`<button class="btn wide quiet" data-do="otOff">${t('bgStop')}</button>`}`;
  },
};
/** Everything OwnTracks has to know, in one link: where to report, "Move", a position every minute or every 40 metres, and that it may tell what it is allowed to do. */
const tune = (url) => `owntracks:///config?inline=${encodeURIComponent(btoa(JSON.stringify({ _type: 'configuration', mode: 3, url, auth: false, monitoring: 2, locatorInterval: 60, locatorDisplacement: 40, downgrade: 0, adapt: 0, cmd: true, tid: TUNED })))}`;
/** It was on "Move", which reports all the time, and says nothing any more. */
const shut = (r) => !!r.me?.pinged && !!r.mine?.move && r.now - r.me.pinged > 20 * MIN;

/** Before an SOS goes out: whose phone can't it ring? The server knows who has alerts, and whose phone it has heard from. */
function reachLine(r) {
  const all = others(r), got = r.reach?.filter((x) => r.members.has(x.id));
  if (r.seat.demo) return '';
  const say = (text, ic) => html`<p class="${ic === 'check' ? 'good' : 'stale'}" data-k="reach">${icon(ic)}<span>${text}</span></p>`;
  if (!all.length) return say(t('reachAlone'), 'info');
  if (!connected(r)) return say(t('reachOffline'), 'offline');
  if (!got) return say('…', 'info');
  const names = got.map((x) => `${r.members.get(x.id).name} (${whyNot(r, x)})`).join(', '), faint = roll(r).filter((x) => x.how === 'soft').length;
  return !got.length ? say(t(faint ? 'reachMost' : 'reachAll'), faint ? 'info' : 'check') : say(t(got.length < all.length ? 'reachNot' : 'reachNobody', { n: names }), 'info');
}

/** Some phone makers close apps on their own; each hides the switch somewhere else. */
const brand = (maker = '') => (/xiaomi|redmi|poco/i.test(maker) ? 'Xiaomi' : /samsung/i.test(maker) ? 'Samsung' : /huawei|honor/i.test(maker) ? 'Huawei' : /oppo|realme|oneplus/i.test(maker) ? 'Oppo' : '');
function oem(maker) {
  const mine = brand(maker);
  const steps = (b) => html`<ol class="steps small">${t(`oem${b}`).split(' | ').map((x) => html`<li>${x}</li>`)}</ol>`;
  return html`${mine && html`<h3>${t('oemTitle')}</h3><p>${t('oemWhy')}</p>${steps(mine)}${APP >= 2 && html`<button class="btn wide" data-do="nativeAsk" data-v="app">${icon('gear')}${t('oemOpen')}</button>`}`}
    <details><summary>${t(mine ? 'oemOther' : 'oemTitle')}</summary>${['Xiaomi', 'Samsung', 'Huawei', 'Oppo'].filter((b) => b !== mine).map((b) => html`<h3>${b === 'Oppo' ? 'Oppo, Realme, OnePlus' : b}</h3>${steps(b)}`)}</details>`;
}
const bgLine = (r) => (NATIVE ? t(bgOn(r) ? 'nbIsOn' : 'nbRow') : r.me?.ot ? (r.me.pinged ? t('bgRowOn', { t: since(r.me.pinged, r.now) }) : t('bgRowWait')) : t('bgRowOff'));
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
    Object.assign(ui, { sel: id, follow: true, followed: null, draft: null, hist: null, chat: null });
    if (ui.snap !== 'half') snap('half');
    $('#panel').scrollTop = 0;
    later();
  },
  back: () => { if (ui.chat) { ui.chat = null; if (ui.snap === 'full') snap('half'); } else if (ui.hist) Object.assign(ui, { hist: null, follow: true, followed: null }); else ui.sel = null; $('#panel').scrollTop = 0; later(); },

  /** Where somebody has been: only when it is asked for, one day at a time. */
  history: () => { ui.hist = { k: 0, on: null, fit: null }; retrace(room(), true); if (ui.snap === 'peek') snap('half'); $('#panel').scrollTop = 0; later(); },
  histDay: ({ v }) => { ui.hist = { k: +v, on: null, fit: null }; retrace(room(), true); later(); },
  stopAt: ({ i }) => {
    const h = opened(room()), s = h?.list[+i];
    if (!s) return;
    ui.hist.on = +i; ui.follow = false;
    if (s.kind === 'stop') view?.go(s, 16); else view?.fit(way(h, s), 16, h.day.k > 0);
    later();
  },
  nudge: ({ id }) => room().send({ t: 'nudge', to: id }),

  chat: ({ id }) => {
    const r = room();
    if (id !== 'all' && (!r.members.has(id) || id === r.seat.mid)) return;
    closeAll();
    Object.assign(ui, { chat: id, draft: null, hist: null, ...(ui.sel !== id && { sel: null }), log: null });
    snap('full');
    later();
  },
  chatAt: ({ g, id }, el) => { el?.closest('.toast')?.remove(); if (rooms.has(g)) { if (g !== saved.at) ACT.goGroup({ id: g }); ACT.chat({ id }); } },
  quick: ({ v }) => write(v),
  callNone: ({ id }) => toast(t('callNone', { n: room().members.get(id)?.name }), { ic: 'phone', ms: 6000 }),
  buzz: async ({ id }) => { const r = room(), n = r.members.get(id)?.name; if (await confirmBox({ text: t('buzzSure', { n }), yes: t('buzzYes'), no: t('cancel') })) r.send({ t: 'buzz', to: id }); },

  /** "Keep an eye on me" */
  guard: (d, el) => { el?.closest('dialog')?.close(); ui.guard = 30; open('guard'); },
  guardFor: ({ v }) => { ui.guard = +v; later(); },
  guardMore: () => room().say({ t: 'guard', more: 15 }),
  guardOk: () => room().say({ t: 'guard', on: false }),

  /** A link for somebody outside the group. */
  liveLink: (d, el) => { el?.closest('dialog')?.close(); ui.liveFor = 60; open('liveLink'); },
  liveFor: ({ v }) => { ui.liveFor = +v; later(); },
  liveMake: () => { const r = room(); if (!connected(r)) return toast(t('aloneLater'), { ic: 'offline', ms: 5000 }); r.send({ t: 'share', min: ui.liveFor }); },
  liveShare: () => { const text = `${t('liveText', { t: clock(ui.shared.until) })} ${ui.shared.url}`; if (NATIVE) NATIVE.share(text); else if (navigator.share) navigator.share({ text }).catch(() => {}); else copy(text); },
  liveCopy: () => copy(ui.shared.url),
  liveStop: () => { ui.shared = null; room().send({ t: 'share' }); toast(t('liveGone'), { ic: 'check' }); },

  /** Where the car was left, as far back as my own history goes. */
  parked: () => { const r = room(); if (!r.mine?.days) return toast(t('parkOff'), { ic: 'park', ms: 5000 }); r.send({ t: 'route', of: r.seat.mid, from: r.now - r.mine.days * DAY, to: r.now, n: 'park' }); },
  crash: () => { NATIVE.crash(!phone().crash); setTimeout(later, 100); },

  /** "Tell me if …" */
  watch: ({ id }) => { const r = room(); ui.watch = { of: id, kind: r.places.length ? 'late' : 'still', place: r.places[0]?.id, time: '09:00', days: [1, 2, 3, 4, 5], hours: 12 }; open('watch'); },
  watchKind: ({ v }) => { ui.watch.kind = v; later(); },
  watchPlace: ({ id }) => { ui.watch.place = id; later(); },
  watchDay: ({ v }) => { const w = ui.watch, d = +v; w.days = w.days.includes(d) ? w.days.filter((x) => x !== d) : [...w.days, d]; later(); },
  watchHours: ({ v }) => { ui.watch.hours = +v; later(); },
  watchSet: (d, el) => {
    const r = room(), w = ui.watch, late = w.kind === 'late', at = late && talk.nextAt(w.time, w.days, r.now);
    if (late && (!at || !w.place)) return;
    r.send({ t: 'watch', of: w.of, kind: w.kind, ...(late ? { place: w.place, time: w.time, at, days: w.days, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } : { hours: w.hours }) });
    el.closest('dialog').close();
    toast(t('wDone', { n: r.members.get(w.of)?.name }), { ic: 'check', ms: 5000 });
  },
  unwatch: ({ v }) => room().send({ t: 'unwatch', id: v }),
  mute: ({ v }) => { const r = room(), l = r.me.prefs.mutes ||= [], on = !l.includes(v); r.me.prefs.mutes = on ? [...l, v] : l.filter((x) => x !== v); r.send({ t: 'mute', of: v, on }); later(); },
  drives: ({ id }) => { ui.drives = id; room().send({ t: 'drives', of: id }); open('drives', { onClose: () => { ui.drives = null; } }); },
  driving: () => { ACT.pref({ v: 'drive' }); hold(); },
  /** A stop in somebody's history becomes a place, with its circle already around it. */
  saveStop: ({ i }) => { const s = opened(room())?.list[+i]; if (s) { Object.assign(ui, { draft: { name: '', icon: 'home', r: 80, lat: s.lat, lon: s.lon }, sel: null, hist: null }); snap('half'); view?.go(s, nearTo({ r: 80 })); later(); } },
  showSos: ({ id }) => ACT.person({ id }),

  /** Ask every phone for a fresh position, then say honestly who did not answer. */
  refresh({ id }) {
    const r = room(), at = r.now;
    if (ui.fixing) return;
    const ask = others(r).filter((m) => (!id || m.id === id) && m.mode === 'precise' && !m.fake);
    const missing = () => ask.filter((m) => { const x = r.members.get(m.id); return !(x?.loc?.ts > at - 2500 || x?.heard >= at); });
    r.send({ t: 'fix', of: id });
    geo.now(true);
    ui.fixing = true;
    later();
    let n = 0;
    const timer = setInterval(() => {
      const left = r.seat.demo ? [] : missing();
      if (++n < 3 || (left.length && n < 20)) return;
      clearInterval(timer);
      ui.fixing = false;
      if (ask.length) toast(left.length ? t('noAnswer', { n: left.map((m) => `${m.name}${m.loc ? ` (${since(m.loc.ts, r.now)})` : ''}`).join(', ') }) : t('refreshed'), { ic: left.length ? 'clock' : 'check', ms: left.length ? 6000 : 2500 });
      later();
    }, 400);
  },

  emoji: ({ v, id }, el) => { room().say({ t: 'emoji', e: v, ...(id && { to: id }) }); el?.closest('dialog')?.close(); },
  emojiMore: ({ id }) => { ui.emojiTo = id; open('emoji'); },
  fit: () => { ui.sel = ui.hist = null; later(); pads(); const r = room(); view?.fit([...r.members.values()].map((m) => (m.id === r.seat.mid ? here(r) : m.loc)).filter(Boolean)); },
  locate: () => { const r = room(), me = r.me?.mode !== 'paused' && here(r); compass.allow(); if (me) { ui.follow = false; view?.go(me, 16); } else if (geo.state === 'off' && !r.seat.demo) ACT.geoOn(); },

  geoOn: () => { if (NATIVE && phone().loc === 'none') NATIVE.ask('location'); else geo.start(true); },
  shareHere: () => { room().seat.share = true; keep(); geo.start(true); later(); },
  later: (d) => { saved.later[d.v] = Date.now(); keep(); later(); },
  alertsOn, alertsOff,
  pref: (d) => { const r = room(); r.me.prefs[d.v] = !r.me.prefs[d.v]; r.send({ t: 'me', prefs: { [d.v]: r.me.prefs[d.v] } }); later(); },
  /** How long this person's route is kept: not at all, one day or five. */
  keep: (d) => { const r = room(), prefs = +d.v ? { route: true, days: +d.v } : { route: false }; Object.assign(r.me.prefs, prefs); if (r.mine) r.mine.days = +d.v; r.routes = {}; r.send({ t: 'me', prefs }); later(); },

  mode: () => open('mode'),
  setMode: (d) => {
    const r = room();
    must(r, 'mode', { mode: d.v, until: 0 });
    hold(); geo.sync();
    setTimeout(() => geo.push(true, r), 150);
    later();
  },
  pause: (d) => ACT.forWhile('paused', d.v),
  roughly: (d) => ACT.forWhile('approx', d.v),
  /** An hour, until the morning, or until they say otherwise. */
  forWhile: (mode, v) => {
    const r = room(), am = new Date(r.now);
    am.setHours(8, 0, 0, 0);
    if (am <= r.now) am.setDate(am.getDate() + 1);
    must(r, 'mode', { mode, until: v === '1' ? r.now + HOUR : v === 'am' ? +am : 0 });
    hold(); geo.sync();
    later();
  },

  checkin: () => { open('checkin'); },
  say: (d, el) => { const text = String(d.v || '').trim(); if (!text) return; room().say({ t: 'checkin', text }); el.closest('dialog').close(); },
  sos: () => { closeAll(); room().send({ t: 'reach' }); const d = open('sos'); holdToSend(d.querySelector('#hold'), () => { d.close(); sendSos(); }); },
  drill: (d, el) => { el.closest('dialog').close(); if (!(ui.drill?.ts > room().now - 2 * MIN)) ui.drill = null; open('drill'); },
  ready: () => { const r = room(), ask = () => r.send({ t: 'reach' }); ask(); const tick = setInterval(ask, 10e3); open('ready', { onClose: () => clearInterval(tick) }); },
  trial: () => { const r = room(); if (connected(r)) r.send({ t: 'trial' }); else toast(t('reachOffline'), { ic: 'offline', ms: 5000 }); },
  sosShut: () => { saved.sosShut = !saved.sosShut; keep(); if (saved.sosShut && !runs()) for (const x of rooms.values()) if (x.seat.link) { x.seat.link = null; x.send({ t: 'ot', on: false }); x.me = { ...x.me, ot: false }; } if (!saved.sosShut) for (const r of rooms.values()) line(r); bells(); keep(); setTimeout(later, 300); },
  getApp: () => { location.href = apk(); },
  drillNow: () => { const r = room(); if (connected(r)) r.send({ t: 'drill' }); else toast(t('reachOffline'), { ic: 'offline', ms: 5000 }); },
  sosEnd: () => { for (const r of rooms.values()) if (calling(r) || r === room()) must(r, 'sos', { on: false }); if (APP >= 2) NATIVE.sos('', false); still(); },
  sosDrop: () => { const r = room(); must(r, 'sos', { on: false }); if (APP >= 2) NATIVE.sos('', false); if (!r.me?.sos && !connected(r)) { delete saved.todo[r.seat.gid].sos; keep(); } later(); },
  sosSound: () => { saved.sosSound = !saved.sosSound; keep(); later(); if (APP >= 2) NATIVE.quiet(!saved.sosSound); if (saved.sosSound) sent(0.3); },
  pinSos: () => { if (phone().pin) NATIVE.pin(); else toast(t('pinHow'), { ic: 'sos', ms: 9000 }); },

  /** Showing myself somewhere I choose. Only the owner of the app, and whoever they allow. */
  hand: () => {
    closeAll();
    const c = here(room()) || view?.center();
    if (!c) return;
    Object.assign(ui, { draft: { hand: true, r: 40, ...(view ? view.center() : c) }, sel: null });
    snap('half');
    view?.go(c, Math.max(15, view.map.getZoom()));
    later();
  },
  handHere: () => { const { lat, lon } = ui.draft; room().send({ t: 'fake', lat, lon }); ui.draft = null; later(); },
  handEnd: () => { room().send({ t: 'fake', on: false }); setTimeout(() => geo.now(true), 300); },
  boss: ({ v }) => { const r = room(), m = r.members.get(v); r.send({ t: 'boss', id: v, on: !m.admin }); if (r.seat.demo) { m.admin = !m.admin; later(); } },
  allowHand: ({ v }) => { const r = room(), on = !r.me.granted?.includes(v); r.send({ t: 'allow', id: v, on }); },

  addPlace: () => { const c = view ? view.center() : here(room()); if (!c) return; Object.assign(ui, { draft: { name: '', icon: 'home', r: 150, ...c }, sel: null }); snap('half'); view?.go(c, Math.max(15, view.map.getZoom())); later(); },
  placeOpen: ({ id }) => {
    const r = room(), p = r.places.find((x) => x.id === id);
    if (!p) return;
    if (p.mid && p.mid !== r.seat.mid && !r.me?.admin && !r.seat.demo) {   // to look at, not to change
      view?.go(p, nearTo(p));
      return toast(t('placeNotYours', { p: p.name, n: r.members.get(p.mid)?.name || '?' }), { ic: p.icon, ms: 5000 });
    }
    Object.assign(ui, { draft: { ...p }, sel: null });
    snap('half');
    view?.go(p, nearTo(p));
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

  invite: () => { const r = room(); if (!(ui.pin?.gid === r.seat.gid && ui.pin.until > r.now + 2 * MIN)) { ui.pin = null; r.send({ t: 'short' }); } open('invite'); },
  shareLink: async () => {
    const r = room(), text = `${t('inviteText', { g: r.group.name })} ${inviteLink(r)}`;
    if (NATIVE) return NATIVE.share(text);
    if (navigator.share) return navigator.share({ text }).catch(() => {});
    copy(text);
  },
  copyInvite: () => copy(inviteLink(room())),
  copyHere: () => copy(ui.step === 'claim' ? ui.ticket : ui.code ? `${location.origin}/#join=${ui.code}` : location.origin),
  recode: async () => { if (await confirmBox({ text: t('newCodeSure'), yes: t('reset'), no: t('cancel') })) room().send({ t: 'recode' }); },

  groups: () => open('groups'),
  goGroup: ({ id }) => { closeAll(); saved.at = id; keep(); Object.assign(ui, { sel: null, draft: null, hist: null, chat: null }); fitted = false; later(); },
  /** A new group takes somebody who is in one already. Better to hear so before filling in a form. */
  create: async () => {
    closeAll();
    const shut = !member() && (await call('/api/groups')).open === false;
    Object.assign(ui, shut ? { step: 'hello', err: 'members_only' } : { step: 'create', err: '', peek: null, lasts: 0 });
    later();
  },
  lasts: ({ v }) => { keepName(); ui.lasts = +v; later(); },
  haveCode: () => { closeAll(); Object.assign(ui, { step: 'code', err: '', code: null, peek: null, digits: '', byLink: false }); later(); setTimeout(() => $('#pin')?.focus(), 60); },
  codeKind: () => { Object.assign(ui, { byLink: !ui.byLink, err: '', digits: '', code: '' }); later(); setTimeout(() => $(ui.byLink ? '#code' : '#pin')?.focus(), 60); },
  stepBack: () => { Object.assign(ui, { step: ui.step === 'join' ? 'code' : rooms.size ? null : 'hello', err: '', busy: false }); later(); },
  demo: () => enter({ gid: 'DEMO22', mid: 'me', demo: true }),
  demoEnd: () => { if (location.hostname === 'app.parea.invalid') return NATIVE.connect('start'); const r = rooms.get('DEMO22'); if (r) leaveLocally(r); },

  settings: () => open('settings'),
  profile: () => { const m = room().mine; if (m) saved.who = { ...saved.who, name: m.name, color: m.color, photo: m.photo }; ui.peek = null; open('profile'); },
  colour: (d) => { saved.who.color = d.v; keepName(); later(); },
  photo: () => { ui.photoNow = !!$('dialog #whoName'); $('#file').click(); },
  myPhoto: () => { ui.photoNow = true; $('#file').click(); },
  noPhoto: () => { saved.who.photo = null; keepName(); if ($('dialog #whoName')) sharePhoto(); later(); },
  rename: () => open('rename'),
  theme: (d) => { saved.theme = d.v; keep(); later(); },
  lang: (d) => { saved.lang = d.v; setLang(d.v); keep(); for (const r of rooms.values()) if (!r.seat.demo) r.send({ t: 'me', lang: d.v }); later(); },
  photoMap: () => { saved.photo = !saved.photo; keep(); later(); },
  awake: () => { saved.awake = !saved.awake; keep(); awake(); later(); },
  install: async () => { if (IOS) return open('installIos'); installer?.prompt(); installer = null; later(); },
  /** A phone is lost: everything but this one is signed out, in every group. */
  alone: async () => {
    if (!(await confirmBox({ text: t('aloneSure'), yes: t('aloneYes'), no: t('cancel'), danger: true }))) return;
    const all = [...rooms.values()].filter((r) => !r.seat.demo);
    if (!all.every(connected)) return toast(t('aloneLater'), { ic: 'offline', ms: 5000 });
    for (const r of all) r.send({ t: 'alone', line: r.seat.link || r.seat.own });
    toast(t('aloneDone'), { ic: 'check', ms: 5000 });
  },
  other: () => { ui.ticket = null; room().send({ t: 'ticket' }); open('other'); },
  copyTicket: () => ui.ticket && copy(ui.ticket),
  leave: () => { ui.keepPlaces = false; open('leave', { cls: 'small' }); },
  leaveKeep: () => { ui.keepPlaces = !ui.keepPlaces; later(); },
  leaveNow: () => {
    const r = room(), seat = { gid: r.seat.gid, mid: r.seat.mid, token: r.seat.token, name: r.group.name, places: !ui.keepPlaces };
    saved.leaving = [...saved.leaving.filter((x) => x.gid !== seat.gid), seat];
    leaveLocally(r);
    finishLeaving(seat, true);
  },
  kick: async ({ id }) => {
    const r = room(), m = r.members.get(id);
    if (await confirmBox({ text: t('removeSure', { n: m.name }), yes: t('remove'), no: t('cancel'), danger: true })) { ui.sel = ui.hist = null; r.send({ t: 'kick', id }); }
  },

  background: () => { ui.link = ui.ticket = null; if (ANDROID && !NATIVE) room().send({ t: 'ticket' }); open('background'); },
  setup: () => { Object.assign(ui, { skip: {}, steps: 0 }); open('setup'); },
  setupSkip: (d) => { ui.skip = { ...ui.skip, [d.v]: 1 }; if (d.v === 'maker') { saved.later.maker = Date.now(); keep(); } later(); },
  setupNot: (d, el) => { room().seat.asked = Date.now(); keep(); el.closest('dialog').close(); },
  /** They have read who will see them, and when, and said yes. */
  setupYes: (d, el) => { const r = room(); r.seat.asked = Date.now(); background(r, true); el.closest('dialog').close(); toast(t('setupDone'), { ic: 'check', ms: 5000 }); setTimeout(later, 900); },
  bgAgain: () => { background(room(), true); setTimeout(later, 900); },
  gap: () => { saved.later.gap = Date.now(); keep(); open('background'); },
  bgSwitch: () => { const r = room(); background(r, !bgOn(r)); setTimeout(later, 900); },
  nativeAsk: (d) => NATIVE.ask(d.v),
  copyOt: async () => { if (await ownLink()) copy(ui.link); },
  /** The first tap makes the link and goes on with it. If the browser doesn't let it, the button is a plain link from then on. */
  tune: async () => { if (await ownLink()) location.href = tune(ui.link); },
  otOff: () => { ui.link = null; room().send({ t: 'ot', on: false }); },
};

/** The private link that OwnTracks reports to. Making a new one cuts off the one before, so that is asked first. */
async function ownLink() {
  const r = room();
  if (ui.link) return ui.link;
  if (r.me?.ot && !(await confirmBox({ text: t('bgNewSure'), yes: t('bgNew'), no: t('cancel'), danger: true }))) return null;
  r.send({ t: 'ot', on: true });
  for (let i = 0; i < 40 && !ui.link; i++) await new Promise((f) => setTimeout(f, 100));
  if (!ui.link) toast(t('aloneLater'), { ic: 'offline', ms: 5000 });
  return ui.link;
}

/** The key of a group I am in, to begin another one with. */
const member = () => { const r = [room(), ...rooms.values()].find((x) => x && !x.seat.demo); return r && { gid: r.seat.gid, mid: r.seat.mid, token: r.seat.token }; };
const keepName = () => { const n = $('dialog #whoName') || $('#whoName'); if (n) saved.who.name = n.value; };

function sendSos() {
  const r = room();
  if (geo.id === null && !r.seat.demo) geo.start(true);
  must(r, 'sos', { on: true });
  if (APP >= 2 && runs() && r.seat.link) NATIVE.sos(r.seat.link, true);   // goes on trying with the app closed
  geo.now(true);
  if (r.seat.demo && saved.sosSound) sent();
}

/** Where the car was left: the first spot after the last stretch by car. Whoever walks on from there has not parked where they are now. */
function parkedAt(r, pts = []) {
  const i = pts.findLastIndex(([, , , spd, mv]) => mv === 'car' && spd >= 4), rest = pts.slice(i + 1), j = rest.findIndex(([, , , , mv]) => mv !== 'car');
  if (i < 0) return toast(t('parkNone'), { ic: 'park', ms: 5000 });
  if (j < 0) return toast(t('parkOn'), { ic: 'car', ms: 5000 });
  const [ts, lat, lon] = rest[j][4] ? rest[j - 1] || pts[i] : rest[j];
  ui.parked = { gid: r.seat.gid, ts, lat, lon };
  ui.follow = false;
  $('#panel').scrollTop = 0;
  view?.go(ui.parked, 17);
}

/** Says something in the conversation that is open. */
function write(v) {
  const text = String(v || '').trim();
  if (!text || !ui.chat) return false;
  ui.end = true;
  room().say({ t: 'chat', text, ...(ui.chat !== 'all' && { to: ui.chat }) });
  later();
  return true;
}

/** The new picture goes to every group at once, without another button to press. */
function sharePhoto() {
  keep();
  for (const r of rooms.values()) r.send({ t: 'me', photo: saved.who.photo });
}

/** Hold for a second and a half, so an SOS never goes out from a pocket. */
function holdToSend(el, done) {
  let timer;
  const start = (e) => { if (e.type === 'keydown' && (e.repeat || !['Enter', ' '].includes(e.key))) return; e.preventDefault(); if (e.pointerId !== undefined) el.setPointerCapture?.(e.pointerId); el.classList.add('down'); navigator.vibrate?.(40); clearTimeout(timer); timer = setTimeout(() => { navigator.vibrate?.(200); done(); }, 1500); };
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
  if (e.target.id === 'placeSize') { ui.draft.r = SIZES[e.target.value]; view?.hug(ui.draft.r); later(); }
  if (e.target.id === 'placeName') ui.draft.name = e.target.value;
  if (e.target.id === 'watchTime' && e.target.value) { ui.watch.time = e.target.value; later(); }
  if (e.target.id === 'whoName') { saved.who.name = e.target.value; later(); }
  if (e.target.id === 'pin') {
    ui.digits = e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
    ui.err = '';
    later();
    if (ui.digits.length === 4) look(ui.digits);
  }
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const what = e.target.dataset.form, val = (id) => (e.target.querySelector(id)?.value || '').trim();
  if (what === 'claim') return claim();
  if (what === 'code') return ui.byLink || (ui.digits || '').length === 4 ? look(ui.byLink ? val('#code') : ui.digits) : $('#pin')?.focus();
  if (what === 'emoji') { const v = val('#emojiText'); if (v && !/[\p{L}]/u.test(v)) ACT.emoji({ v, id: ui.emojiTo }, e.target); return; }
  if (what === 'guard') { room().say({ t: 'guard', min: ui.guard, note: val('#guardNote') }); return e.target.closest('dialog').close(); }
  if (what === 'say') return ACT.say({ v: val('#sayText') }, e.target);
  if (what === 'chat') { const el = e.target.querySelector('#chatText'); if (write(el.value)) el.value = ''; return el.focus(); }
  if (what === 'rename') { if (val('#newName')) room().send({ t: 'rename', name: val('#newName') }); return e.target.closest('dialog').close(); }
  const name = val('#whoName');
  if (!name) return e.target.querySelector('#whoName').focus();
  saved.who.name = name;
  keep();
  const who = { name, color: saved.who.color, photo: saved.who.photo, lang: getLang() };
  if (what === 'profile') {
    const phone_ = val('#whoPhone'), digits = phone_.replace(/[^\d+]/g, '');
    if (phone_ && !/^\+?\d{8,15}$/.test(digits)) { toast(t('phoneBad'), { ic: 'phone', ms: 5000 }); return e.target.querySelector('#whoPhone').focus(); }
    room().send({ t: 'me', ...who, phone: digits });
    return e.target.closest('dialog').close();
  }
  if (ui.busy) return;
  Object.assign(ui, { busy: true, err: '' });
  later();
  const r = what === 'join' ? await call('/api/join', { code: ui.code, days: 5, ...who }) : await call('/api/groups', { group: val('#groupName') || 'Parea', days: 5, lasts: ui.lasts || 0, seat: member(), ...who });
  ui.busy = false;
  if (r.error) { ui.err = r.error; return later(); }
  rooms.get('DEMO22')?.live.close();
  rooms.delete('DEMO22');
  enter({ gid: r.gid, mid: r.mid, token: r.token, name: r.group, share: true });
  geo.start();
});

document.addEventListener('paste', (e) => {
  if (e.target.id !== 'pin') return;
  const text = e.clipboardData?.getData('text') || '';
  if (/join=/.test(text)) { e.preventDefault(); look(text); }          // a whole link pasted where the digits go
});

$('#file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const photo = await crop(f);
  if (!photo) return;
  keepName();
  saved.who.photo = photo;
  keep();
  if (ui.photoNow) sharePhoto();
  later();
});

// ───────────── keeping things fresh ─────────────

/** The beam under my own face: only while somebody looks at the map. */
function steer() { if (PHONE && !document.hidden) compass.follow((deg) => view?.turn?.(deg)); else compass.rest(); }

/** Is there something that a page must not be read again in the middle of? */
const busy = () => stack.length > 0 || !!ui.step || !!ui.draft || !!ui.chat || !!document.activeElement?.matches('input, textarea') || [...rooms.values()].some((r) => calling(r) || [...r.members.values()].some((m) => m.sos));
/**
 * A page can stay open for days, above all on a home screen, and knows nothing
 * of a new version. The server names the one that is out, and then the page is
 * read again, once, as soon as nothing is going on. First the new files have to
 * be there, all of them, so that no page is made of old ones and new ones.
 */
async function renew() {
  if (!ui.web || saved.web === ui.web || busy() || !navigator.onLine) return;
  const to = saved.web = ui.web, all = await navigator.serviceWorker?.getRegistration();
  await all?.update().catch(() => {});
  const next = all?.installing || all?.waiting;
  if (next) await new Promise((f) => { next.addEventListener('statechange', () => next.state === 'activated' && f()); setTimeout(f, 15e3); });
  if (busy()) { saved.web = 0; return; }                                 // they have begun something in the meantime
  saved.web = to;
  keep();
  location.reload();
}
setInterval(renew, 20e3);

document.addEventListener('visibilitychange', () => {
  renew();
  for (const r of rooms.values()) { r.send({ t: 'seen', on: !document.hidden }); if (!document.hidden) { r.live.check(true); insist(r); for (const a of r.alarms.values()) a.again(); for (const m of r.members.values()) if (m.sos && m.id !== r.seat.mid) r.ring(m.id); } }
  if (!document.hidden) { geo.now(); awake(); later(); } else { still(); talk.quiet(); }
  steer();
});
addEventListener('online', () => { for (const r of rooms.values()) r.live.check(true); });
addEventListener('offline', () => { for (const r of rooms.values()) r.live.check(true); later(); });
addEventListener('hashchange', address);
addEventListener('pageshow', (e) => { if (e.persisted) for (const r of rooms.values()) r.live.check(true); });
addEventListener('resize', () => { snap(ui.snap); later(); });
$('#panel').addEventListener('scroll', (e) => { const b = e.target; if (ui.chat) ui.end = b.scrollHeight - b.scrollTop - b.clientHeight < 70; }, { passive: true });
$('#sheet').addEventListener('transitionend', () => { if (ui.chat && ui.end) $('#panel').scrollTop = $('#panel').scrollHeight; });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', later);
wide.addEventListener('change', () => snap(ui.snap));
setInterval(() => { for (const r of rooms.values()) r.live.check(); }, 25e3);
setInterval(() => { if (!document.hidden) later(); }, 5e3);
setInterval(() => { if (!document.hidden && geo.sent && Date.now() - geo.sent.at > 18e3) geo.now(); }, 9e3);
// As long as somebody looks, the phones of the others report every second or two.
// While somebody is looking, friends' phones report every second or two. A window forgotten on a desk is nobody looking.
let touched = Date.now();
const looked = () => { const idle = Date.now() - touched > 10 * MIN; touched = Date.now(); if (idle) room()?.send({ t: 'look' }); };
for (const e of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'visibilitychange']) addEventListener(e, looked, { passive: true, capture: true });
setInterval(() => { if (!document.hidden && (saved.awake || Date.now() - touched < 10 * MIN)) room()?.send({ t: 'look' }); }, 40e3);
setInterval(() => { for (const r of rooms.values()) insist(r); }, 2500);
setInterval(() => { if (geo.id === null && rooms.size) geo.start(); }, 9e3);          // a timed pause may be over

if ('serviceWorker' in navigator && location.hostname !== 'app.parea.invalid') {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.open) location.hash = e.data.open.replace(/^.*#/, ''); });
}

// An SOS from a quarter of an hour ago must not go off now. But they should know it never went out.
for (const [gid, q] of Object.entries(saved.todo)) {
  if (q.sos?.on && Date.now() - q.sos.at > 15 * MIN) { const at = clock(q.sos.at); delete q.sos; keep(); setTimeout(() => toast(t('sosNever', { t: at }), { ic: 'sos', ms: 12000 }), 600); }
  if (!saved.seats.some((s) => s.gid === gid)) delete saved.todo[gid];
}
for (const gid of Object.keys(saved.read)) if (!saved.seats.some((s) => s.gid === gid)) delete saved.read[gid];
for (const [gid, l] of Object.entries(saved.out)) if (!saved.seats.some((s) => s.gid === gid) || !(saved.out[gid] = l.filter((m) => Date.now() - m.at < 7 * DAY)).length) delete saved.out[gid];
for (const seat of saved.leaving) finishLeaving(seat);
for (const seat of saved.seats) rooms.set(seat.gid, new Room(seat));
if (!rooms.has(saved.at)) saved.at = saved.seats[0]?.gid || null;
snap('half');
awake();
if (rooms.size) geo.start();
if (runs() && links()) NATIVE.begin(told = links());
if (APP >= 2) NATIVE.quiet(!saved.sosSound);
render();
address();
steer();
document.documentElement.classList.add('ready');
