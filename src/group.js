import { DurableObject } from 'cloudflare:workers';
import { dist, coarse } from '../public/geo.js';
import { sendPush, validSub } from './push.js';
import { words } from './words.js';
import { MIN, HOUR, DAY, randomCode, randomKey, sha, line, num, parse } from './util.js';

const COLORS = ['sky', 'blue', 'violet', 'magenta', 'rose', 'orange', 'amber', 'lime', 'green', 'teal', 'brown', 'slate'];
const ICONS = ['home', 'school', 'work', 'gym', 'coffee', 'bar', 'food', 'shop', 'heart', 'star'];
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

const KEEP_ROUTE = DAY;          // routes are deleted after 24 hours
const KEEP_EVENTS = 7 * DAY;     // the activity list after a week
const KEEP_IDLE = 90 * DAY;      // a group nobody opens, after 90 days
const KEEP_WAITING = HOUR;       // an alert for a phone that was out of reach
const MAX_MEMBERS = 30, MAX_PLACES = 40;

const TABLES = `
  CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT);
  CREATE TABLE members (
    id TEXT PRIMARY KEY, name TEXT, color TEXT, photo TEXT, lang TEXT, admin INTEGER, joined INTEGER,
    mode TEXT, back TEXT, resume INTEGER, loc TEXT, spot TEXT, place TEXT, exited TEXT,
    prefs TEXT, sos INTEGER, seen INTEGER, ot TEXT, line INTEGER, pinged INTEGER);
  CREATE TABLE sessions (hash TEXT PRIMARY KEY, mid TEXT, at INTEGER, push TEXT);
  CREATE TABLE tickets (hash TEXT PRIMARY KEY, mid TEXT, expires INTEGER);
  CREATE TABLE places (id TEXT PRIMARY KEY, name TEXT, icon TEXT, lat REAL, lon REAL, r INTEGER, mid TEXT, at INTEGER);
  CREATE TABLE route (mid TEXT, ts INTEGER, lat REAL, lon REAL, spd REAL, PRIMARY KEY (mid, ts)) WITHOUT ROWID;
  CREATE TABLE waiting (id INTEGER PRIMARY KEY AUTOINCREMENT, mid TEXT, ts INTEGER, msg TEXT);
  CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, type TEXT, mid TEXT, data TEXT);
`;

const COLUMNS = ['id', 'name', 'color', 'photo', 'lang', 'admin', 'joined', 'mode', 'back', 'resume', 'loc', 'spot',
  'place', 'exited', 'prefs', 'sos', 'seen', 'ot', 'line', 'pinged'];
const AS_JSON = new Set(['loc', 'spot', 'exited', 'prefs']);

/** One group of friends: who is in it, where they are, their places and alerts. */
export class Group extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.clear();
    this.load();
    // Answers keep-alive pings without waking this object up.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  clear() {
    this.exists = false;
    this.meta = {};
    this.members = new Map();
    this.sessions = new Map();
    this.places = new Map();
    this.tail = new Map();     // last stored route point per member
    this.budget = new Map();   // message allowance per member
    this.asked = new Map();    // when somebody last asked somebody where they are
    this.fails = [];           // recent wrong invite codes
  }

  load() {
    this.exists = this.sql.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'members'").toArray().length > 0;
    if (!this.exists) return;
    for (const r of this.sql.exec('SELECT k, v FROM meta')) this.meta[r.k] = r.v;
    for (const r of this.sql.exec('SELECT * FROM members')) {
      for (const k of AS_JSON) r[k] = parse(r[k]);
      r.prefs ||= {};
      r.saved = r.loc;
      this.members.set(r.id, r);
    }
    for (const r of this.sql.exec('SELECT hash, mid, push FROM sessions')) this.sessions.set(r.hash, { mid: r.mid, push: parse(r.push) });
    for (const r of this.sql.exec('SELECT id, name, icon, lat, lon, r, mid FROM places')) this.places.set(r.id, r);
  }

  set(k, v) {
    this.meta[k] = String(v);
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, String(v));
  }

  save(m) {
    const vals = COLUMNS.map((c) => (AS_JSON.has(c) ? (m[c] ? JSON.stringify(m[c]) : null) : m[c] ?? null));
    this.sql.exec(`INSERT OR REPLACE INTO members (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`, ...vals);
    m.saved = m.loc;
  }

  // ───────────── joining ─────────────

  async create(gid, keys, origin, who, groupName) {
    if (this.exists) return { error: 'exists' };
    this.sql.exec(TABLES);
    this.exists = true;
    this.set('gid', gid);
    this.set('name', line(groupName, 30) || 'Parea');
    this.set('secret', randomCode(6));
    this.set('keys', JSON.stringify(keys));
    this.set('origin', origin);
    this.set('created', Date.now());
    const session = await this.admit(who, 1);
    await this.plan();
    return session;
  }

  async admit(who, admin) {
    const taken = new Set([...this.members.values()].map((m) => m.color));
    const wish = COLORS.includes(who.color) ? who.color : COLORS[0];
    const m = {
      id: randomKey(6), name: line(who.name, 24) || '?', admin, joined: Date.now(),
      color: taken.has(wish) ? COLORS.find((c) => !taken.has(c)) || wish : wish,
      photo: photo(who.photo), lang: who.lang === 'el' ? 'el' : 'en',
      mode: 'precise', back: null, resume: 0, loc: null, spot: null, place: null, exited: null,
      prefs: {}, sos: 0, seen: Date.now(), ot: null, line: 0, pinged: 0,
    };
    this.members.set(m.id, m);
    this.save(m);
    return this.signIn(m);
  }

  async signIn(m) {
    const token = randomKey(), hash = await sha(token);
    this.sessions.set(hash, { mid: m.id, push: null });
    this.sql.exec('INSERT INTO sessions (hash, mid, at) VALUES (?, ?, ?)', hash, m.id, Date.now());
    return { gid: this.meta.gid, mid: m.id, token, group: this.meta.name };
  }

  refuse(secret) {
    const now = Date.now();
    this.fails = this.fails.filter((t) => t > now - HOUR);
    if (this.fails.length >= 20) return { error: 'locked' };
    if (this.exists && secret === this.meta.secret) return null;
    this.fails.push(now);
    return { error: 'badcode' };
  }

  peek(secret) {
    return this.refuse(secret) || {
      group: this.meta.name,
      members: [...this.members.values()].map(({ name, color, photo }) => ({ name, color, photo })),
    };
  }

  async join(secret, who) {
    const no = this.refuse(secret);
    if (no) return no;
    if (this.members.size >= MAX_MEMBERS) return { error: 'full' };
    const session = await this.admit(who, 0);
    const m = this.members.get(session.mid);
    this.cast({ t: 'member', m: this.view(m) });
    this.happen('join', m, { group: this.meta.name });
    return session;
  }

  /** A one-time link that signs the same person in on another device. */
  async claim(ticket) {
    const no = this.refuse(this.meta.secret); // only checks that we are not locked
    if (no) return no;
    const hash = await sha(ticket);
    const row = this.exists && this.sql.exec('SELECT mid, expires FROM tickets WHERE hash = ?', hash).toArray()[0];
    const m = row && row.expires > Date.now() && this.members.get(row.mid);
    if (!m) { this.fails.push(Date.now()); return { error: 'badticket' }; }
    this.sql.exec('DELETE FROM tickets WHERE hash = ?', hash);
    return { ...(await this.signIn(m)), name: m.name, color: m.color, photo: m.photo };
  }

  // ───────────── live connection ─────────────

  async fetch(req) {
    if (new URL(req.url).pathname.startsWith('/ot/')) return this.listen(req);
    const [client, server] = Object.values(new WebSocketPair());
    const protocols = (req.headers.get('Sec-WebSocket-Protocol') || '').split(',').map((s) => s.trim());
    const dot = (protocols[1] || '').indexOf('.');
    const mid = (protocols[1] || '').slice(0, dot), token = (protocols[1] || '').slice(dot + 1);
    const hash = dot > 0 ? await sha(token) : '';
    const session = this.sessions.get(hash), m = this.members.get(mid);
    const reply = () => new Response(null, { status: 101, webSocket: client, headers: { 'Sec-WebSocket-Protocol': 'parea' } });

    if (!session || session.mid !== mid || !m) {
      server.accept();
      server.close(4001, 'gone');
      return reply();
    }
    const mine = this.ctx.getWebSockets(mid);
    if (mine.length >= 6) shut(mine[0], 4000, 'too many');
    this.ctx.acceptWebSocket(server, ['app', mid]);
    server.serializeAttachment({ mid, hash, visible: true });

    const origin = new URL(req.url).origin;
    if (origin !== this.meta.origin) this.set('origin', origin);
    m.seen = Date.now();
    this.save(m);
    say(server, this.state(m, session));
    return reply();
  }

  /** The Android app keeps this open with the phone locked, to hear alerts at once. */
  async listen(req) {
    const m = await this.byKey(new URL(req.url).pathname.split('/')[3] || '');
    if (!m) return new Response(null, { status: 404 });
    const [client, server] = Object.values(new WebSocketPair());
    for (const old of this.ctx.getWebSockets('bg:' + m.id)) shut(old, 4000, 'replaced');
    this.ctx.acceptWebSocket(server, ['bg', 'bg:' + m.id]);
    server.serializeAttachment({ mid: m.id, bg: true, since: Date.now() });
    this.sql.exec('DELETE FROM waiting WHERE ts < ?', Date.now() - KEEP_WAITING);
    for (const r of this.sql.exec('SELECT id, msg FROM waiting WHERE mid = ? ORDER BY id', m.id).toArray()) {
      try { server.send(r.msg); } catch { break; }
      this.sql.exec('DELETE FROM waiting WHERE id = ?', r.id);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async byKey(key) {
    const hash = await sha(key);
    return [...this.members.values()].find((x) => x.ot && x.ot === hash);
  }

  async webSocketMessage(ws, raw) {
    const at = ws.deserializeAttachment(), m = at && this.members.get(at.mid);
    if (at?.bg) return;
    if (!m || !this.sessions.has(at.hash)) return shut(ws, 4001, 'gone');
    if (typeof raw !== 'string' || raw.length > 60000 || !this.allow(m.id)) return;
    const d = parse(raw);
    if (d && Object.hasOwn(ACTIONS, d.t)) await ACTIONS[d.t](this, m, d, ws, at);
  }

  webSocketClose(ws, code) { shut(ws, code === 1006 || code === 1005 ? 1000 : code); }
  webSocketError(ws) { shut(ws, 1011); }

  /** At most 40 messages at once and 5 a second after that, per person. */
  allow(mid) {
    const now = Date.now(), b = this.budget.get(mid) || { n: 40, at: now };
    b.n = Math.min(40, b.n + ((now - b.at) / 1000) * 5);
    b.at = now;
    this.budget.set(mid, b);
    if (b.n < 1) return false;
    b.n -= 1;
    return true;
  }

  cast(msg, except) {
    const text = JSON.stringify(msg);
    for (const ws of this.ctx.getWebSockets('app')) if (ws !== except) { try { ws.send(text); } catch { /* closing */ } }
  }

  tell(mid, msg) {
    for (const ws of this.ctx.getWebSockets(mid)) say(ws, msg);
  }

  /** What the rest of the group may know about someone. */
  view(m) {
    const hidden = m.mode === 'paused';
    return {
      id: m.id, name: m.name, color: m.color, photo: m.photo, admin: !!m.admin, joined: m.joined, mode: m.mode,
      loc: hidden ? null : m.loc, place: hidden ? null : m.place, since: hidden ? 0 : m.spot?.ts || 0,
      sos: m.sos || 0, bg: !!m.ot && !!m.pinged,
    };
  }

  self(m, session) {
    return {
      id: m.id, admin: !!m.admin, mode: m.mode, resume: m.resume || 0,
      prefs: { places: m.prefs.places !== false, checkins: m.prefs.checkins !== false, route: m.prefs.route !== false },
      ot: !!m.ot, line: !!m.line, pinged: m.pinged || 0, ...(session && { push: !!session.push }),
    };
  }

  state(m, session) {
    return {
      t: 'state', now: Date.now(),
      group: this.about(), me: this.self(m, session),
      members: [...this.members.values()].map((x) => this.view(x)),
      places: [...this.places.values()],
      events: this.sql.exec('SELECT id, ts, type, mid, data FROM events WHERE ts > ? ORDER BY id DESC LIMIT 120', Date.now() - KEEP_EVENTS)
        .toArray().map(({ data, ...e }) => ({ ...e, ...parse(data) })),
      vapid: parse(this.meta.keys).pub,
    };
  }

  about() {
    return { id: this.meta.gid, name: this.meta.name, code: this.meta.gid + this.meta.secret };
  }

  // ───────────── locations ─────────────

  locate(m, raw, background) {
    const now = Date.now();
    if (background) m.pinged = now;
    if (m.mode === 'paused') return;                                   // paused means dropped, from any source
    if (!num(raw.lat, -90, 90) || !num(raw.lon, -180, 180)) return;
    if (!num(raw.ts, now - DAY, now + 5 * MIN)) return;
    const prev = m.loc;
    const loc = {
      lat: +raw.lat.toFixed(6), lon: +raw.lon.toFixed(6), ts: Math.min(raw.ts, now),
      acc: num(raw.acc, 0, 1e5) ? Math.round(raw.acc) : 100,
      spd: num(raw.spd, 0, 140) ? +raw.spd.toFixed(1) : null,
      hdg: num(raw.hdg, 0, 360) ? Math.round(raw.hdg) : null,
      bat: num(raw.bat, 0, 100) ? Math.round(raw.bat) : prev?.bat ?? null,
      chg: typeof raw.chg === 'boolean' ? raw.chg : prev?.chg ?? null,
    };
    const exact = m.mode === 'precise';

    if (prev && loc.ts <= prev.ts) {                                   // a late report from a phone that was offline
      if (exact) this.remember(m, loc);
      return;
    }
    // Right after a sharp fix, ignore a vague one from a cell tower.
    if (prev && loc.ts - prev.ts < MIN && loc.acc > 200 && loc.acc > prev.acc * 4) return;

    if (!exact) Object.assign(loc, coarse(loc), { acc: 1000, spd: null, hdg: null });
    if (!m.spot || dist(m.spot, loc) > Math.max(120, Math.min(loc.acc, 400))) m.spot = { lat: loc.lat, lon: loc.lon, ts: loc.ts };
    m.loc = loc;

    const before = m.place;
    if (exact) {
      this.remember(m, loc);
      this.fence(m, !prev);
    }
    const s = m.saved;
    if (!s || before !== m.place || loc.ts - s.ts > 30e3 || dist(s, loc) > 100) this.save(m);

    this.cast({ t: 'loc', id: m.id, loc, place: m.place, since: m.spot.ts, bg: !!m.ot && !!m.pinged });
    if (loc.bat !== null && loc.bat <= 15 && !loc.chg && prev && (prev.bat === null || prev.bat > 15)) this.happen('battery', m, { bat: loc.bat });
  }

  /** Keep a point of the route: one per 25 m while moving, one per 10 minutes at rest. */
  remember(m, p) {
    if (m.prefs.route === false || p.acc > 150) return;
    if (!this.tail.has(m.id)) {
      this.tail.set(m.id, this.sql.exec('SELECT ts, lat, lon FROM route WHERE mid = ? ORDER BY ts DESC LIMIT 1', m.id).toArray()[0] || null);
    }
    const last = this.tail.get(m.id), dt = last ? p.ts - last.ts : Infinity;
    if (last && dt >= 0 && dt < 10 * MIN && !(dt >= 10e3 && dist(last, p) >= 25)) return;
    this.sql.exec('INSERT OR REPLACE INTO route (mid, ts, lat, lon, spd) VALUES (?, ?, ?, ?, ?)', m.id, p.ts, p.lat, p.lon, p.spd);
    if (dt > 0) this.tail.set(m.id, { ts: p.ts, lat: p.lat, lon: p.lon });
  }

  forget(m) {
    this.sql.exec('DELETE FROM route WHERE mid = ?', m.id);
    this.tail.delete(m.id);
  }

  /** Notice arrivals and departures. `quiet` sets the place without telling anyone. */
  fence(m, quiet) {
    const loc = m.loc;
    let here = m.place && this.places.get(m.place);
    if (!here) m.place = null;
    if (here && dist(loc, here) > here.r + Math.max(50, Math.min(loc.acc, 250))) {
      m.place = null;
      m.exited = { id: here.id, ts: loc.ts };
      this.happen('leave', m, { place: here.name, icon: here.icon });
      here = null;
    }
    if (here || loc.acc > 400 || loc.spd > 6) return;                  // still there, too vague, or just driving past
    const near = [...this.places.values()].map((p) => [dist(loc, p), p]).filter(([d, p]) => d <= p.r).sort((a, b) => a[0] - b[0])[0];
    if (!near) return;
    m.place = near[1].id;
    const bounced = m.exited?.id === m.place && loc.ts - m.exited.ts < 5 * MIN;
    if (!quiet && !bounced) this.happen('arrive', m, { place: near[1].name, icon: near[1].icon });
  }

  // ───────────── events and alerts ─────────────

  happen(type, m, data = {}) {
    const ts = Date.now(), all = { name: m.name, ...data };
    const { id } = this.sql.exec('INSERT INTO events (ts, type, mid, data) VALUES (?, ?, ?, ?) RETURNING id', ts, type, m.id, JSON.stringify(all)).one();
    this.cast({ t: 'event', e: { id, ts, type, mid: m.id, ...all } });
    if (type !== 'battery' && type !== 'left') this.alert(type, m, data);
  }

  alert(type, from, data, only) {
    const pref = { arrive: 'places', leave: 'places', checkin: 'checkins' }[type];
    const watching = this.ctx.getWebSockets('app').map((ws) => ws.deserializeAttachment()).filter((a) => a?.visible);
    const jobs = [];
    let reached = 0;
    for (const to of this.members.values()) {
      if (to === from || (only && to.id !== only) || (pref && to.prefs[pref] === false)) continue;
      const message = {
        ...words(to.lang, type, from.name, data), type, ts: Date.now(),
        tag: `${type}-${from.id}`, url: `/#g=${this.meta.gid}&p=${from.id}`,
      };
      // The Android app hears it over its open line, or as soon as it is back.
      const looking = watching.some((a) => a.mid === to.id);
      if (to.ot && to.line && (type === 'sos' || !looking)) {
        reached++;
        if (this.ring(to, message) && type !== 'sos') continue;
      }
      for (const [hash, s] of this.sessions) {
        if (s.mid !== to.id || !s.push || watching.some((a) => a.hash === hash)) continue;
        reached++;
        jobs.push(this.deliver(hash, s, message));
      }
    }
    if (jobs.length) this.ctx.waitUntil(Promise.allSettled(jobs));
    return reached;
  }

  /** True if the Android app is on the line right now; otherwise the alert waits for it. */
  ring(to, message) {
    const text = JSON.stringify(message), now = Date.now();
    for (const ws of this.ctx.getWebSockets('bg:' + to.id)) {
      const heard = Math.max(ws.deserializeAttachment()?.since || 0, +this.ctx.getWebSocketAutoResponseTimestamp(ws) || 0);
      if (now - heard > 15 * MIN) continue;
      try { ws.send(text); return true; } catch { /* gone */ }
    }
    this.sql.exec('INSERT INTO waiting (mid, ts, msg) VALUES (?, ?, ?)', to.id, now, text);
    return false;
  }

  async deliver(hash, session, message) {
    const urgent = message.type === 'sos' || message.type === 'nudge';
    const status = await sendPush(session.push, message, { keys: parse(this.meta.keys), contact: this.meta.origin, urgent });
    if (status === 404 || status === 410) {
      session.push = null;
      this.sql.exec('UPDATE sessions SET push = NULL WHERE hash = ?', hash);
    }
  }

  // ───────────── leaving and cleaning up ─────────────

  async remove(m, kicked) {
    this.members.delete(m.id);
    for (const [hash, s] of this.sessions) if (s.mid === m.id) this.sessions.delete(hash);
    for (const t of ['sessions', 'tickets', 'route', 'events', 'waiting']) this.sql.exec(`DELETE FROM ${t} WHERE mid = ?`, m.id);
    this.sql.exec('DELETE FROM members WHERE id = ?', m.id);
    this.tail.delete(m.id);
    for (const ws of this.ctx.getWebSockets(m.id)) {
      say(ws, { t: 'out', kicked });
      shut(ws, kicked ? 4002 : 4001, 'gone');
    }
    for (const ws of this.ctx.getWebSockets('bg:' + m.id)) shut(ws, 4001, 'gone');
    if (!this.members.size) return this.wipe();
    if (m.admin && ![...this.members.values()].some((x) => x.admin)) {
      const heir = [...this.members.values()].sort((a, b) => a.joined - b.joined)[0];
      heir.admin = 1;
      this.save(heir);
      this.cast({ t: 'member', m: this.view(heir) });
      this.tell(heir.id, { t: 'me', me: this.self(heir) });
    }
    this.cast({ t: 'gone', id: m.id });
    this.happen('left', m);
  }

  async wipe() {
    const gid = this.meta.gid;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.clear();
    await this.env.HUB.get(this.env.HUB.idFromName('hub')).drop(gid);
  }

  async plan() {
    const now = Date.now();
    const resumes = [...this.members.values()].filter((m) => m.mode === 'paused' && m.resume).map((m) => m.resume);
    await this.ctx.storage.setAlarm(Math.max(now + 1000, Math.min(now + 6 * HOUR, ...resumes)));
  }

  async alarm() {
    if (!this.exists) return;
    const now = Date.now();
    for (const m of this.members.values()) {
      if (m.mode === 'paused' && m.resume && m.resume <= now) {
        Object.assign(m, { mode: m.back || 'precise', back: null, resume: 0 });
        this.save(m);
        this.cast({ t: 'member', m: this.view(m) });
        this.tell(m.id, { t: 'me', me: this.self(m) });
      }
      if (m.sos && m.sos < now - 12 * HOUR) {
        m.sos = 0;
        this.save(m);
        this.cast({ t: 'member', m: this.view(m) });
      }
    }
    this.sql.exec('DELETE FROM route WHERE ts < ?', now - KEEP_ROUTE);
    this.sql.exec('DELETE FROM events WHERE ts < ?', now - KEEP_EVENTS);
    this.sql.exec('DELETE FROM tickets WHERE expires < ?', now);
    this.sql.exec('DELETE FROM waiting WHERE ts < ?', now - KEEP_WAITING);
    this.tail.clear();
    const active = Math.max(...[...this.members.values()].map((m) => Math.max(m.seen || 0, m.pinged || 0)));
    if (active < now - KEEP_IDLE) return this.wipe();
    await this.plan();
  }

  /** A report from the OwnTracks app, which keeps sharing with the phone locked. */
  async track(key, body) {
    const m = await this.byKey(key);
    if (!m) return false;
    if (body?._type !== 'location') return true;
    const first = !m.pinged;
    this.locate(m, {
      lat: body.lat, lon: body.lon, acc: body.acc, hdg: body.cog, ts: body.tst * 1000, bat: body.batt,
      spd: num(body.vel, 0, 500) ? body.vel / 3.6 : undefined,
      chg: body.bs === 2 || body.bs === 3 ? true : body.bs === 1 ? false : undefined,
    }, true);
    if (first) {
      this.save(m);
      this.cast({ t: 'member', m: this.view(m) });
    }
    this.tell(m.id, { t: 'me', me: this.self(m) });
    return true;
  }
}

const photo = (p) => (typeof p === 'string' && p.length <= 40000 && PHOTO.test(p) ? p : null);
const say = (ws, msg) => { try { ws.send(JSON.stringify(msg)); } catch { /* closing */ } };
const shut = (ws, code, why) => { try { ws.close(code, why); } catch { /* already closed */ } };

// Everything the app can ask for over its live connection.
const ACTIONS = {
  loc(g, m, d) { g.locate(m, d, false); },

  seen(g, m, d, ws, at) { ws.serializeAttachment({ ...at, visible: !!d.on }); },

  me(g, m, d) {
    if ('name' in d) m.name = line(d.name, 24) || m.name;
    if (COLORS.includes(d.color)) m.color = d.color;
    if ('photo' in d) m.photo = photo(d.photo);
    if (d.lang === 'el' || d.lang === 'en') m.lang = d.lang;
    if (d.prefs && typeof d.prefs === 'object') {
      for (const k of ['places', 'checkins', 'route']) if (typeof d.prefs[k] === 'boolean') m.prefs[k] = d.prefs[k];
      if (m.prefs.route === false) g.forget(m);
    }
    g.save(m);
    g.cast({ t: 'member', m: g.view(m) });
    g.tell(m.id, { t: 'me', me: g.self(m) });
  },

  async mode(g, m, d) {
    if (!['precise', 'approx', 'paused'].includes(d.mode)) return;
    if (d.mode === 'paused') {
      if (m.mode !== 'paused') m.back = m.mode;
      m.resume = num(d.until, Date.now(), Date.now() + 7 * DAY) ? d.until : 0;
      m.loc = m.spot = m.place = null;
    } else {
      m.back = null;
      m.resume = 0;
      if (d.mode === 'approx' && m.loc) {
        Object.assign(m.loc, coarse(m.loc), { acc: 1000, spd: null, hdg: null });
        m.spot = { lat: m.loc.lat, lon: m.loc.lon, ts: m.loc.ts };
        m.place = null;
      }
      if (d.mode === 'precise' && m.mode === 'approx') m.loc = m.spot = null;   // wait for a real position
    }
    m.mode = d.mode;
    g.save(m);
    g.cast({ t: 'member', m: g.view(m) });
    g.tell(m.id, { t: 'me', me: g.self(m) });
    await g.plan();
  },

  place(g, m, d, ws) {
    const name = line(d.name, 30);
    if (!name || !num(d.lat, -90, 90) || !num(d.lon, -180, 180)) return;
    const old = g.places.get(d.id);
    if (!old && g.places.size >= MAX_PLACES) return say(ws, { t: 'oops', why: 'places' });
    const p = {
      id: old?.id || randomKey(6), name, icon: ICONS.includes(d.icon) ? d.icon : 'star',
      lat: +d.lat.toFixed(6), lon: +d.lon.toFixed(6), r: num(d.r, 75, 2000) ? Math.round(d.r) : 150, mid: old?.mid || m.id,
    };
    g.places.set(p.id, p);
    g.sql.exec('INSERT OR REPLACE INTO places (id, name, icon, lat, lon, r, mid, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      p.id, p.name, p.icon, p.lat, p.lon, p.r, p.mid, Date.now());
    g.cast({ t: 'places', list: [...g.places.values()] });
    // Whoever is already there is there: no "arrived" alert for that.
    for (const x of g.members.values()) {
      if (x.mode !== 'precise' || !x.loc) continue;
      const was = x.place;
      if (was === p.id && dist(x.loc, p) > p.r) x.place = null;
      if (!x.place && dist(x.loc, p) <= p.r && !(x.loc.spd > 6)) x.place = p.id;
      if (x.place !== was) { g.save(x); g.cast({ t: 'member', m: g.view(x) }); }
    }
  },

  unplace(g, m, d) {
    if (!g.places.delete(d.id)) return;
    g.sql.exec('DELETE FROM places WHERE id = ?', d.id);
    for (const x of g.members.values()) if (x.place === d.id) { x.place = null; g.save(x); }
    g.cast({ t: 'places', list: [...g.places.values()] });
    g.cast({ t: 'members', list: [...g.members.values()].map((x) => g.view(x)) });
  },

  checkin(g, m, d) {
    const text = line(d.text, 140);
    if (!text) return;
    const place = m.mode === 'precise' && m.place && g.places.get(m.place)?.name;
    g.happen('checkin', m, { text, ...(place && { place }) });
  },

  async sos(g, m, d) {
    if (d.on) {
      if (m.sos) return;
      m.sos = Date.now();
      if (m.mode !== 'precise') {                                      // being found matters more than hiding
        m.loc = m.spot = null;
        Object.assign(m, { mode: 'precise', back: null, resume: 0 });
        g.tell(m.id, { t: 'me', me: g.self(m) });
      }
      if (d.loc) g.locate(m, d.loc, false);
    } else {
      if (!m.sos) return;
      m.sos = 0;
    }
    g.save(m);
    g.cast({ t: 'member', m: g.view(m) });
    g.happen(d.on ? 'sos' : 'safe', m);
  },

  nudge(g, m, d, ws) {
    const to = g.members.get(d.to), key = `${m.id}>${d.to}`;
    if (!to || to === m) return;
    if (Date.now() - (g.asked.get(key) || 0) < MIN) return say(ws, { t: 'nudged', to: to.id, ok: false, why: 'soon' });
    g.asked.set(key, Date.now());
    const open = g.ctx.getWebSockets(to.id).some((s) => s.deserializeAttachment()?.visible);
    if (open) g.tell(to.id, { t: 'nudge', from: m.id });
    const sent = g.alert('nudge', m, {}, to.id);
    say(ws, { t: 'nudged', to: to.id, ok: open || sent > 0, why: open || sent ? '' : 'silent' });
  },

  route(g, m, d, ws) {
    const of = g.members.get(d.of);
    if (!of) return;
    let pts = [];
    if (of === m || of.mode === 'precise') {
      pts = g.sql.exec('SELECT ts, lat, lon, spd FROM route WHERE mid = ? AND ts > ? ORDER BY ts', of.id, Date.now() - KEEP_ROUTE)
        .toArray().map((r) => [r.ts, r.lat, r.lon, r.spd]);
      const step = Math.ceil(pts.length / 1500);
      if (step > 1) pts = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
    }
    say(ws, { t: 'route', of: of.id, off: of.prefs.route === false, pts });
  },

  push(g, m, d, ws, at) {
    const s = g.sessions.get(at.hash);
    s.push = d.sub ? validSub(d.sub, g.env.PUSH_TEST_HOST) : null;
    // One phone, one alert: drop older sign-ins that point at the same device.
    for (const [hash, x] of g.sessions) {
      if (s.push && x !== s && x.push?.endpoint === s.push.endpoint) {
        x.push = null;
        g.sql.exec('UPDATE sessions SET push = NULL WHERE hash = ?', hash);
      }
    }
    g.sql.exec('UPDATE sessions SET push = ? WHERE hash = ?', s.push ? JSON.stringify(s.push) : null, at.hash);
    say(ws, { t: 'me', me: g.self(m, s) });
  },

  async ot(g, m, d, ws) {
    const key = d.on ? randomKey(18) : null;
    m.ot = key && (await sha(key));
    m.line = d.on && d.line ? 1 : 0;                                    // set by our Android app, not by OwnTracks
    m.pinged = 0;
    for (const old of g.ctx.getWebSockets('bg:' + m.id)) shut(old, 4001, 'gone');
    g.save(m);
    if (key) say(ws, { t: 'ot', url: `${g.meta.origin}/ot/${g.meta.gid}/${key}` });
    g.tell(m.id, { t: 'me', me: g.self(m) });
    g.cast({ t: 'member', m: g.view(m) });
  },

  async ticket(g, m, d, ws) {
    const key = randomKey(18);
    g.sql.exec('INSERT INTO tickets (hash, mid, expires) VALUES (?, ?, ?)', await sha(key), m.id, Date.now() + (d.home ? 7 * DAY : 30 * MIN));
    say(ws, { t: 'ticket', home: !!d.home, ticket: g.meta.gid + key });
  },

  rename(g, m, d) {
    const name = line(d.name, 30);
    if (!m.admin || !name) return;
    g.set('name', name);
    g.cast({ t: 'group', group: g.about() });
  },

  recode(g, m) {
    if (!m.admin) return;
    g.set('secret', randomCode(6));
    g.cast({ t: 'group', group: g.about() });
  },

  async kick(g, m, d) {
    const who = g.members.get(d.id);
    if (m.admin && who && who !== m) await g.remove(who, true);
  },

  async leave(g, m) { await g.remove(m, false); },
};
