import { DurableObject } from 'cloudflare:workers';
import { dist, coarse, placeAt, within, LEAST, ROOMY } from '../public/geo.js';
import { steady } from '../public/steady.js';
import { LATEST } from '../public/version.js';
import { WEB, TUNED } from '../public/web.js';
import { sendPush, validSub, wake } from './push.js';
import { words } from './words.js';
import { MIN, HOUR, DAY, randomCode, randomKey, sha, line, num, parse, emoji } from './util.js';

const COLORS = ['sky', 'blue', 'violet', 'magenta', 'rose', 'orange', 'amber', 'lime', 'green', 'teal', 'brown', 'slate'];
const ICONS = ['home', 'school', 'work', 'gym', 'coffee', 'bar', 'food', 'shop', 'heart', 'star'];
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

const LONG = 5;                  // days a route is kept for whoever has agreed to that; for everybody else it is one
const AROUND = 120;              // metres: two points this close, and minutes apart, are one stay
const KEEP_EVENTS = 7 * DAY;     // the activity list after a week, and so does the last position of somebody who sends no more
const KEEP_IDLE = 90 * DAY;      // a group nobody opens, after 90 days
const KEEP_WAITING = HOUR;       // an alert for a phone that was out of reach; an SOS waits as long as it is on
const SOS_ENDS = 12 * HOUR;
const ADMIN_GONE = 30 * DAY;     // no admin has opened the app for this long: then whoever has been there longest becomes one too
const SHARP = 150;               // metres: anything vaguer counts neither as an arrival nor for the route
const NAP = 8e3;                 // Cloudflare puts a group to sleep after ten quiet seconds, and only what is on disk survives
const DULL = 150e3;              // an iPhone on a table says the same every minute: writing that down can wait, and nobody reads a time that is much older than it is
const ROWS = 90e3;               // Cloudflare writes 100,000 rows a day for nothing, for all groups together, and then stops everything until the next day
const DWELL = 2 * MIN;           // in a place, or away from it, for this long: then friends are told
const MAX_MEMBERS = 30, MAX_PLACES = 40, MAX_WATCHES = 12;
const KEEP_DRIVES = 14 * DAY;
const LOUD = ['sos', 'drill', 'buzz', 'trial'];   // these make a phone sound, whatever it is set to
const AGAIN = 5e3;               // an SOS goes out again to whoever has not answered by then

const TABLES = `
  CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT);
  CREATE TABLE members (
    id TEXT PRIMARY KEY, name TEXT, color TEXT, photo TEXT, lang TEXT, admin INTEGER, joined INTEGER,
    mode TEXT, back TEXT, resume INTEGER, loc TEXT, spot TEXT, place TEXT, exited TEXT,
    prefs TEXT, sos INTEGER, seen INTEGER, ot TEXT, line INTEGER, pinged INTEGER,
    owner INTEGER, mayfake INTEGER, fake TEXT, undo TEXT, lost TEXT, track TEXT, due TEXT);
  CREATE TABLE sessions (hash TEXT PRIMARY KEY, mid TEXT, at INTEGER, push TEXT);
  CREATE TABLE tickets (hash TEXT PRIMARY KEY, mid TEXT, expires INTEGER);
  CREATE TABLE places (id TEXT PRIMARY KEY, name TEXT, icon TEXT, lat REAL, lon REAL, r INTEGER, mid TEXT, at INTEGER);
  CREATE TABLE route (mid TEXT, ts INTEGER, lat REAL, lon REAL, spd REAL, mv TEXT, PRIMARY KEY (mid, ts)) WITHOUT ROWID;
  CREATE TABLE waiting (id INTEGER PRIMARY KEY AUTOINCREMENT, mid TEXT, ts INTEGER, msg TEXT);
  CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, type TEXT, mid TEXT, data TEXT);
  CREATE TABLE misses (at INTEGER, who TEXT);
  CREATE INDEX events_ts ON events (ts);
`;
/** Since version 2.5: what somebody wants to be told about somebody else, and how people drive. */
const TABLES5 = `
  CREATE TABLE IF NOT EXISTS watches (id TEXT PRIMARY KEY, mid TEXT, of TEXT, data TEXT);
  CREATE TABLE IF NOT EXISTS drives (mid TEXT, ts INTEGER, data TEXT, PRIMARY KEY (mid, ts)) WITHOUT ROWID;
`;

const COLUMNS = ['id', 'name', 'color', 'photo', 'lang', 'admin', 'joined', 'mode', 'back', 'resume', 'loc', 'spot',
  'place', 'exited', 'prefs', 'sos', 'seen', 'ot', 'line', 'pinged', 'owner', 'mayfake', 'fake', 'undo', 'lost', 'track', 'due'];
const AS_JSON = new Set(['loc', 'spot', 'exited', 'prefs', 'fake', 'undo', 'lost', 'track', 'due']);
const SCHEMA = 5;

/** The same time of day on the next of these weekdays (0: Sunday), as the clocks go where `tz` is. */
function nextTime(at, days, tz, now) {
  const parts = (ts) => {
    let f;
    try { f = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); } catch { f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Athens', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); }
    const p = Object.fromEntries(f.formatToParts(ts).map((x) => [x.type, x.value]));
    return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), min: +p.hour * 60 + +p.minute };
  };
  const want = parts(at).min;
  for (let k = 1; k <= 15; k++) {
    let ts = at + k * DAY;
    const off = ((parts(ts).min - want + 720 + 1440) % 1440) - 720;       // an hour on the days when the clocks change
    ts -= off * MIN;
    if (ts > now && days.includes(parts(ts).day)) return ts;
  }
  return at + 7 * DAY;
}

/** One group of friends: who is in it, where they are, their places and alerts. */
export class Group extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const { sql } = ctx.storage;
    this.loose = 0;                                                      // rows written since a member was last saved
    this.sql = { exec: (q, ...args) => { const c = sql.exec(q, ...args); this.loose += c.rowsWritten || 0; return c; } };
    this.clear();
    this.load();
    // Answers keep-alive pings without waking this object up.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  hub() { return this.env.HUB.get(this.env.HUB.idFromName('hub')); }

  clear() {
    this.exists = false;
    this.meta = {};
    this.members = new Map();
    this.sessions = new Map();
    this.places = new Map();
    this.watches = new Map();  // "tell me if they aren't there by nine"
    this.tail = new Map();     // last stored route point per member
    this.budget = new Map();   // message allowance per member
    this.asked = new Map();    // when somebody last asked somebody where they are
    this.roused = new Map();   // when a phone was last woken up through Google
    this.pushedAt = new Map(); // and when a browser last got somebody's SOS
    this.toldWhom = new Map(); // whom an SOS can't reach, as its sender has last heard it
    this.told = new Map();     // when someone last heard that their background sharing works
    this.past = new Map();     // what an offline phone sends afterwards, while it comes in
    this.cried = new Map();    // when an SOS last went out to somebody
  }

  load() {
    this.exists = this.sql.exec("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'members'").toArray().length > 0;
    if (!this.exists) return;
    for (const r of this.sql.exec('SELECT k, v FROM meta')) this.meta[r.k] = r.v;
    if (+(this.meta.schema || 1) < 2) {                                  // groups made by the first version
      for (const c of ['owner INTEGER', 'mayfake INTEGER', 'fake TEXT', 'undo TEXT']) this.sql.exec(`ALTER TABLE members ADD COLUMN ${c}`);
    }
    const old = +(this.meta.schema || 1) < 3;
    if (old) {
      for (const c of ['lost', 'track', 'due']) this.sql.exec(`ALTER TABLE members ADD COLUMN ${c} TEXT`);
      this.sql.exec('ALTER TABLE route ADD COLUMN mv TEXT');
      this.sql.exec('CREATE INDEX IF NOT EXISTS events_ts ON events (ts)');
    }
    if (+(this.meta.schema || 1) < 4) {                                  // nothing in there is older than an hour
      this.sql.exec('DROP TABLE IF EXISTS misses');
      this.sql.exec('CREATE TABLE misses (at INTEGER, who TEXT)');
    }
    if (+(this.meta.schema || 1) < 5) this.sql.exec(TABLES5);
    for (const r of this.sql.exec('SELECT * FROM members')) {
      for (const k of AS_JSON) r[k] = parse(r[k]);
      r.prefs ||= {};
      r.savedAt = r.pinged || 0;
      this.members.set(r.id, r);
    }
    for (const r of this.sql.exec('SELECT hash, mid, push FROM sessions')) this.sessions.set(r.hash, { mid: r.mid, push: parse(r.push) });
    for (const r of this.sql.exec('SELECT id, name, icon, lat, lon, r, mid FROM places')) this.places.set(r.id, r);
    for (const r of this.sql.exec('SELECT id, mid, of, data FROM watches')) this.watches.set(r.id, { id: r.id, mid: r.mid, of: r.of, ...parse(r.data) });
    if (old) {
      for (const m of this.members.values()) {
        if (m.owner) m.prefs.days = LONG;                                // whoever runs the app asked for five days; everybody else is asked
        try { this.smooth(m); } catch (e) { console.error('smooth', e); }  // a route that can't be cleaned must not keep anybody out
      }
    }
    if (+(this.meta.schema || 1) < SCHEMA) this.set('schema', SCHEMA);
  }

  /**
   * What came in before positions were filtered goes through the filter as well.
   * How exact a point was is not known any more, but satellites are the ones
   * that know a speed. Arrivals and departures while nobody was moving were the
   * same mistake.
   */
  smooth(m) {
    const old = this.sql.exec('SELECT ts, lat, lon, spd FROM route WHERE mid = ? ORDER BY ts', m.id).toArray(), s = {}, moves = [], from = !m.ot ? 'page' : m.line ? 'app' : 'rare';
    this.forget(m);
    for (const p of old) if (this.trace(m, s, { ...p, acc: p.spd === null ? 70 : 25 }, from).out.go) moves.push(p.ts);
    if (s.at && !s.go) {
      this.remember(m, s.at, true);
      if (m.mode === 'precise' && m.loc && m.loc.ts - s.at.ts < HOUR) {
        m.track = s;
        Object.assign(m.loc, { lat: +s.at.lat.toFixed(6), lon: +s.at.lon.toFixed(6), spd: 0, mv: null });
        m.spot = { ...m.spot, lat: m.loc.lat, lon: m.loc.lon, ts: s.at.since };
      }
    }
    let out = null;
    for (const e of this.sql.exec("SELECT id, ts, type, json_extract(data, '$.place') AS place FROM events WHERE mid = ? AND type IN ('arrive', 'leave') ORDER BY ts, id", m.id).toArray()) {
      if (from !== 'rare' && e.ts >= old[0]?.ts && !moves.some((ts) => Math.abs(ts - e.ts) < 5 * MIN)) this.sql.exec('DELETE FROM events WHERE id = ?', e.id);
      else if (out && e.type === 'arrive' && e.place === out.place && e.ts - out.ts < 10 * MIN) {
        this.sql.exec('DELETE FROM events WHERE id IN (?, ?)', out.id, e.id);
        out = null;
      } else out = e.type === 'leave' ? e : null;
    }
    this.save(m);
  }

  set(k, v) {
    this.meta[k] = String(v);
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v', k, String(v));
  }

  save(m) {
    const day = today(), [was, n] = m.prefs.rows || [];
    m.prefs.rows = [day, (was === day ? n : 0) + this.loose + 2];        // counted along with a row that is written anyway
    const { track } = m, short = track && { ...track };
    for (const k of ['run', 'odd', 'off', 'trek', 'steps']) if (short?.[k]) short[k] = short[k].slice(-12);
    const vals = COLUMNS.map((c) => (AS_JSON.has(c) ? (m[c] ? JSON.stringify(c === 'track' ? short : m[c]) : null) : m[c] ?? null));
    this.sql.exec(`INSERT OR REPLACE INTO members (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`, ...vals);
    m.savedAt = Date.now();
    this.loose = 0;
  }

  /**
   * How close is this group to its share of what may be written in a day? 0:
   * far away. 1: positions are written down less often. 2: hardly at all, so
   * that there is something left for an SOS. Who looks still sees everything.
   */
  strain() {
    const day = today(), used = [...this.members.values()].reduce((n, m) => n + (m.prefs.rows?.[0] === day ? m.prefs.rows[1] : 0), this.loose);
    const all = +this.env.DAILY_ROWS || ROWS, [asked, groups] = (this.meta.groups || '').split(':').map(Number);
    if (asked !== day && used > all / 20) {
      this.set('groups', `${day}:${groups || 1}`);
      this.ctx.waitUntil(this.hub().count().then((n) => this.set('groups', `${day}:${n}`)).catch(() => {}));
    }
    const share = used / (all / (groups || 1));
    return share < 0.5 ? 0 : share < 0.8 ? 1 : 2;
  }

  // ───────────── joining ─────────────

  async create(gid, keys, origin, who, groupName) {
    if (this.exists) return { error: 'exists' };
    this.sql.exec(TABLES);
    this.sql.exec(TABLES5);
    this.exists = true;
    this.set('schema', SCHEMA);
    this.set('gid', gid);
    this.set('name', line(groupName, 30) || 'Parea');
    this.set('secret', randomCode(10));
    this.set('keys', JSON.stringify(keys));
    this.set('origin', origin);
    this.set('created', Date.now());
    if (num(who.lasts, 1, 60)) this.set('ends', Date.now() + who.lasts * DAY);
    const session = await this.admit(who, 1);
    await this.plan();
    return session;
  }

  /** `who.days` comes with the text they have just read: it says how long their route is kept. */
  async admit(who, admin) {
    const taken = new Set([...this.members.values()].map((m) => m.color));
    const wish = COLORS.includes(who.color) ? who.color : COLORS[0];
    const m = {
      id: randomKey(6), name: line(who.name, 24) || '?', admin, joined: Date.now(),
      color: taken.has(wish) ? COLORS.find((c) => !taken.has(c)) || wish : wish,
      photo: photo(who.photo), lang: who.lang === 'el' ? 'el' : 'en',
      mode: 'precise', back: null, resume: 0, loc: null, spot: null, place: null, exited: null,
      prefs: who.days === LONG ? { days: LONG } : {}, sos: 0, seen: Date.now(), ot: null, line: 0, pinged: 0, owner: 0, mayfake: 0, fake: null, undo: null, lost: null, track: null, due: null,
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

  /**
   * The right code always opens, or somebody with wrong ones could lock
   * everybody else out. It is too long to be guessed: all the requests that
   * Cloudflare gives away in a day would have to go on for centuries. Whoever
   * tries more than twenty wrong ones in an hour is no longer written down.
   */
  refuse(secret, who) {
    if (!this.exists) return { error: 'badcode' };
    return secret === this.meta.secret ? null : this.miss(who, 'badcode');
  }

  miss(who = '', error) {
    this.sql.exec('DELETE FROM misses WHERE at < ?', Date.now() - HOUR);
    if (this.sql.exec('SELECT COUNT(*) AS n FROM misses WHERE who = ?', who).one().n >= 20) return { error: 'locked' };
    this.sql.exec('INSERT INTO misses (at, who) VALUES (?, ?)', Date.now(), who);
    return { error };
  }

  /** Is that really somebody from this group? Then they may begin another one. */
  async vouch(mid, token) { return this.exists && this.sessions.get(await sha(token))?.mid === mid && this.members.has(mid); }

  size() { return this.members.size; }

  peek(secret, who) {
    return this.refuse(secret, who) || {
      group: this.meta.name,
      members: [...this.members.values()].map(({ name, color, photo }) => ({ name, color, photo })),
    };
  }

  async join(secret, who, from) {
    const no = this.refuse(secret, from);
    if (no) return no;
    if (this.members.size >= MAX_MEMBERS) return { error: 'full' };
    const session = await this.admit(who, 0);
    const m = this.members.get(session.mid);
    this.cast({ t: 'member', m: this.view(m) });
    this.happen('join', m, { group: this.meta.name });
    return session;
  }

  /** A one-time link that signs the same person in on another device. `look` only says where it leads, before they say yes. */
  async claim(ticket, look, from) {
    const hash = await sha(ticket);
    const row = this.exists && this.sql.exec('SELECT mid, expires FROM tickets WHERE hash = ?', hash).toArray()[0];
    const m = row && row.expires > Date.now() && this.members.get(row.mid);
    if (!m) return this.exists ? this.miss(from, 'badticket') : { error: 'badticket' };
    if (look) return { ...this.peek(this.meta.secret), name: m.name, color: m.color, photo: m.photo, days: this.days(m) };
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
    await this.crown(m);
    this.save(m);
    say(server, this.state(m, session));
    return reply();
  }

  /**
   * Is this the owner of the app? Usually whoever started its first group, asked
   * until there is one. Whoever runs this copy can name somebody else in
   * Cloudflare, as OWNER = "group.person": then it is that person and nobody else.
   */
  async crown(m) {
    const named = this.env.OWNER || '', { gid, settled } = this.meta;
    if (named && settled !== named) {
      for (const x of this.members.values()) {
        if (!x.owner && !x.mayfake) continue;
        if (x.fake) this.blank(x);
        Object.assign(x, { owner: 0, mayfake: 0, fake: null });
        this.save(x);
        this.cast({ t: 'member', m: this.view(x) });
        this.tell(x.id, { t: 'me', me: this.self(x) });
      }
      this.set('settled', named);
    }
    if (named ? m.owner || named !== `${gid}.${m.id}` : !m.admin || settled) return;
    const yes = await this.hub().crown(gid, named).catch(() => null);
    if (yes !== null && !named) this.set('settled', 1);
    if (yes) m.owner = 1;
  }

  /** The Android app keeps this open with the phone locked, to hear alerts at once. */
  async listen(req) {
    const m = await this.byKey(new URL(req.url).pathname.split('/')[3] || '');
    if (!m) return new Response(null, { status: 404 });
    const [client, server] = Object.values(new WebSocketPair());
    for (const old of this.ctx.getWebSockets('bg:' + m.id)) shut(old, 4000, 'replaced');
    this.ctx.acceptWebSocket(server, ['bg', 'bg:' + m.id]);
    // Older versions of the Android app would show control messages as empty alerts.
    const now = Date.now(), v = +req.headers.get('X-Parea') || 1;
    server.serializeAttachment({ mid: m.id, bg: true, since: now, v, ot: m.ot, ...(req.headers.get('X-Off') && { off: true }) });
    this.sql.exec('DELETE FROM waiting WHERE ts < ?', now - KEEP_WAITING);
    if (v >= 7) say(server, { type: 'key', key: parse(this.meta.keys).pub, have: !!m.prefs.fcm });   // to ask Google for an address with
    this.hand(m, server);
    this.catchUp(m, true);
    this.inform(m);
    if (v >= 2 && m.mode === 'precise' && !m.fake) {                     // somebody may be looking, or have pressed refresh while it was out of reach
      const open = this.ctx.getWebSockets('app').map((ws) => ws.deserializeAttachment()).filter((a) => a && a.mid !== m.id);
      if (open.some((a) => a.visible)) say(server, { type: 'watch', ms: 75000 });
      if (open.some(({ want: w }) => w && (!w.of || w.of === m.id) && now - w.at < 30 * MIN && w.at > (m.track?.app || 0))) say(server, { type: 'fix' });
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  /**
   * Alerts for a phone go down its line and stay here until its next sign of
   * life on that same line. If there comes a new line instead, nobody knows
   * whether they arrived, and they go out again. Versions of the app before 2.1
   * give no such sign: there it is enough that the line is not an old one.
   */
  hand(m, ws) {
    const a = ws.deserializeAttachment(), sent = a.sent || [], tells = a.v >= 3;
    if (!tells && !this.lately(ws)) return;
    for (const r of this.sql.exec('SELECT id, msg FROM waiting WHERE mid = ? AND ts > ? ORDER BY id LIMIT 60', m.id, Date.now() - KEEP_WAITING).toArray()) {
      if (sent.includes(r.id)) continue;
      try { ws.send(r.msg); } catch { break; }
      if (tells) sent.push(r.id); else this.sql.exec('DELETE FROM waiting WHERE id = ?', r.id);
    }
    ws.serializeAttachment({ ...a, sent });
  }

  /** Has anything been heard on that line in the last quarter of an hour? */
  lately(ws) {
    const a = ws.deserializeAttachment();
    return Date.now() - Math.max(a.since, a.heard || 0, +this.ctx.getWebSocketAutoResponseTimestamp(ws) || 0) <= 15 * MIN;
  }

  /** Something came in on that line, so everything we had sent on it has arrived. */
  arrived(m, ws, deaf, off, lack) {
    const { sent = [], ...a } = ws.deserializeAttachment();
    for (const id of sent) this.sql.exec('DELETE FROM waiting WHERE id = ?', id);
    ws.serializeAttachment({ ...a, deaf, off, lack, heard: Date.now() });
    this.hand(m, ws);
    if (!a.deaf !== !deaf || (a.lack || '') !== (lack || '')) for (const from of this.members.values()) if (from.sos && from !== m) this.obstacles(from);
  }

  /** Whoever has an SOS on sees whom it can't ring at, and why, as that changes. */
  obstacles(from) {
    const now = JSON.stringify([this.reach(from), this.soft(from)]);
    if (this.toldWhom.get(from.id) === now) return;
    this.toldWhom.set(from.id, now);
    this.tell(from.id, { t: 'me', me: this.self(from) });
  }

  async byKey(key) {
    const hash = await sha(key);
    return [...this.members.values()].find((x) => x.ot && x.ot === hash);
  }

  async webSocketMessage(ws, raw) {
    const at = ws.deserializeAttachment(), m = at && this.members.get(at.mid);
    if (at?.bg) {
      if (!m || !m.ot || (at.ot && at.ot !== m.ot)) return shut(ws, 4001, 'gone');   // the link was replaced or switched off
      const d = typeof raw === 'string' && raw.length < 2000 && this.allow('bg:' + m.id) && parse(raw);
      if (!d) return;
      if (d._type === 'alive') this.arrived(m, ws, !!d.deaf, !!d.off, line(d.lack, 60));   // deaf: Android shows none of our notices there
      await this.report(m, d, { live: true });
      return;
    }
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

  /** A message that was sent twice, because the first answer got lost, counts once. */
  once(m, n, act) {
    const e = n && this.sql.exec("SELECT * FROM (SELECT id, ts, type, mid, data FROM events WHERE mid = ? ORDER BY id DESC LIMIT 100) WHERE json_extract(data, '$.n') = ?", m.id, n).toArray()[0];
    if (!e) act();
    else this.tell(m.id, { t: e.type === 'chat' ? 'chat' : 'event', e: { id: e.id, ts: e.ts, type: e.type, mid: e.mid, ...parse(e.data) } });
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
    if (!hidden && m.fake) {                                             // a made-up spot is always marked as one
      return { ...this.card(m), loc: { lat: m.fake.lat, lon: m.fake.lon, acc: 10, ts: Date.now(), spd: null, hdg: null, bat: m.fake.bat ?? null, chg: null }, place: null, since: m.fake.at, fake: true };
    }
    return {
      ...this.card(m), loc: hidden ? null : m.loc, place: hidden ? null : m.place, fake: false, lost: (!hidden && m.lost?.why) || null, heard: this.alive(m), ...this.stay(m),
    };
  }

  /**
   * Does their phone report by itself, also with Parea closed? One that is on the
   * line only so that an SOS can ring there says so (`off`). Versions before 2.3
   * didn't, so there it counts whether a position has come from it lately.
   */
  reports(m) {
    if (!m.ot || !m.line) return !!m.ot && !!m.pinged;
    const ws = this.ctx.getWebSockets('bg:' + m.id).map((x) => x.deserializeAttachment()).find((a) => a?.v >= 4);
    return ws ? !ws.off : (m.track?.app || 0) > Date.now() - 2 * DAY;
  }

  /**
   * When did the phone of somebody who shares in the background last answer? That
   * is not when its position was measured: one that lies still has nothing new to
   * say, but it answers. Most of these answers don't even wake this object up.
   */
  alive(m) {
    if (m.mode === 'paused' || m.fake || !this.reports(m)) return 0;
    const lines = this.ctx.getWebSockets('bg:' + m.id).map((ws) => { const a = ws.deserializeAttachment(); return Math.max(a.since || 0, a.heard || 0, +this.ctx.getWebSocketAutoResponseTimestamp(ws) || 0); });
    return Math.max(m.pinged || 0, ...lines);
  }

  /** Since when they are where they are, and when they left the spot before that. */
  stay(m) {
    if (m.mode === 'paused' || !m.spot) return { since: 0, off: null };
    return { since: (m.place && m.spot.in) || (m.spot.go ? 0 : m.spot.ts), off: m.mode === 'precise' ? m.spot.off || null : null };
  }

  card(m) {
    return { id: m.id, name: m.name, color: m.color, photo: m.photo, ...(m.prefs.phone && { phone: m.prefs.phone }), ...(m.prefs.drive && { drive: 1 }), ...(m.prefs.guard && { guard: m.prefs.guard }), ...(m.sos && m.undo?.crash && { crash: 1 }), admin: !!m.admin, joined: m.joined, mode: m.mode, sos: m.sos || 0, bg: this.reports(m), days: this.days(m), ...(m.ot && !m.line && m.pinged && (m.prefs.move === 1 ? { move: 1 } : { slow: 1 })) };   // OwnTracks: all the time, or in a mode that says nothing for hours
  }

  /** For how many days somebody's route is kept. 0: not at all. */
  days(m) { return m.prefs.route === false ? 0 : m.prefs.days || 1; }

  self(m, session) {
    return {
      id: m.id, admin: !!m.admin, mode: m.mode, resume: m.resume || 0, back: m.back || null, sharp: m.prefs.sharp || 0,
      prefs: { places: m.prefs.places !== false, checkins: m.prefs.checkins !== false, route: m.prefs.route !== false, days: m.prefs.days || 0, buzz: m.prefs.buzz !== false, drive: !!m.prefs.drive, mutes: m.prefs.mutes || [] },
      watches: [...this.watches.values()].filter((w) => w.mid === m.id).map((w) => this.tellable(w)), watched: [...this.watches.values()].filter((w) => w.of === m.id).map((w) => this.tellable(w)),   // 0: not asked yet, so it is one day
      share: m.prefs.share?.until > Date.now() ? m.prefs.share.until : 0, guard: m.prefs.guard || null,
      ot: !!m.ot, line: !!m.line, ...(m.line && { wakes: !!m.prefs.fcm }), pinged: m.pinged || 0, ...(m.ot && !m.line && { phone: { always: m.prefs.always === undefined ? null : !!m.prefs.always, exact: !m.prefs.vague, tuned: !!m.prefs.tuned } }), owner: !!m.owner, mayfake: !!(m.owner || m.mayfake), fake: !!m.fake,
      devices: [...this.sessions.values()].filter((s) => s.mid === m.id).length, chose: m.prefs.chose || 0,   // when they last said how they share
      sos: m.sos || 0, rang: (m.sos && m.undo?.got) || [], saw: (m.sos && m.undo?.saw) || [], ...(m.sos && { cant: this.reach(m), soft: this.soft(m) }),   // where the SOS has rung, who has really seen it, and where it can't ring
      after: m.sos && m.undo ? { mode: m.undo.mode || 'precise', resume: m.undo.resume || 0, back: m.undo.back || null, fake: !!m.undo.fake } : null,   // how they will share again once it's over
      ...(m.owner && { granted: [...this.members.values()].filter((x) => x.mayfake).map((x) => x.id) }), ...(session && { push: !!session.push }),
    };
  }

  state(m, session) {
    return {
      t: 'state', now: Date.now(), apk: LATEST, web: WEB,
      group: this.about(), me: this.self(m, session),
      members: [...this.members.values()].map((x) => this.view(x)),
      places: [...this.places.values()],
      events: this.latest(m, "type != 'chat'"), chat: this.latest(m, "type = 'chat'"),
      vapid: parse(this.meta.keys).pub, sky: this.env.IMAGERY_KEY || '',      // for pictures from above; a browser can't hide it, so it is good for maps on this address only
    };
  }

  /** The last things on the list that are for them. Nobody reads what happened before they came. */
  latest(m, which) {
    return this.sql.exec(`SELECT id, ts, type, mid, data FROM events WHERE ts > ? AND ${which} AND (mid = ? OR json_extract(data, '$.to') IS NULL OR json_extract(data, '$.to') = ?) ORDER BY ts DESC, id DESC LIMIT 160`, Math.max(Date.now() - KEEP_EVENTS, m.joined - 1000), m.id, m.id)
      .toArray().map(({ data, ...e }) => ({ ...e, ...parse(data) }));
  }

  about() {
    return { id: this.meta.gid, name: this.meta.name, code: this.meta.gid + this.meta.secret, ...(+this.meta.ends && { ends: +this.meta.ends }) };
  }

  /** A group that was made for a while is over: whoever is there hears it, and then nothing of it is left. */
  close() {
    for (const m of this.members.values()) for (const ws of this.ctx.getWebSockets(m.id)) { say(ws, { t: 'out', ended: true }); shut(ws, 4001, 'gone'); }
    for (const ws of this.ctx.getWebSockets('bg')) shut(ws, 4001, 'gone');
    return true;
  }

  // ───────────── locations ─────────────

  /**
   * A position came in. What friends see is not the position itself but where
   * the person is, as far as all the positions so far can tell: see steady.js.
   * `urgent` comes along with an SOS and counts at once.
   */
  locate(m, raw, background, urgent) {
    const now = Date.now();
    let from = urgent ? 'sos' : !background ? 'page' : m.line ? 'app' : 'rare';
    if (background) m.pinged = now;
    if (m.mode === 'paused' || m.fake) return;                         // dropped, from any source
    if (!num(raw.lat, -90, 90) || !num(raw.lon, -180, 180)) return;
    if (!num(raw.ts, now - DAY, now + 5 * MIN)) return;
    if (from === 'page' && this.covered(m)) {
      if (!raw.own || !(raw.acc <= 50)) return;                         // another device: that phone knows better
      if (!num(raw.spd, 0, 140) && !(m.track?.at && dist(m.track.at, raw) > 150)) return;   // only wifi: that says nothing new, unless it names another part of town
      from = 'app';                                                     // the page inside the app itself
    }
    const prev = m.loc, before = m.place, { due } = m, exact = m.mode === 'precise';
    const fix = {
      lat: +raw.lat.toFixed(6), lon: +raw.lon.toFixed(6), ts: Math.min(raw.ts, now),
      acc: num(raw.acc, 0, 1e5) ? Math.round(raw.acc) : 100, spd: num(raw.spd, 0, 140) ? +raw.spd.toFixed(1) : null,
      ...(num(raw.hdg, 0, 360) && { hdg: Math.round(raw.hdg) }),
      ...(background && raw.held > 0 && { held: raw.held }),
    };
    const own = {
      bat: num(raw.bat, 0, 100) ? Math.round(raw.bat) : prev?.bat ?? null, chg: typeof raw.chg === 'boolean' ? raw.chg : prev?.chg ?? null,
      hdg: num(raw.hdg, 0, 360) ? Math.round(raw.hdg) : null,
    };
    if (prev && fix.ts <= Math.max(prev.ts, m.track?.heard || 0)) {     // a late report from a phone that was offline
      if (!exact || (m.track?.heard - fix.ts < MIN && now - m.track.heard < MIN)) return;   // nor does what the same phone says twice at almost the same moment
      let p = this.past.get(m.id);
      if (!p || fix.ts <= p.track.heard || fix.ts - p.track.heard > HOUR) this.past.set(m.id, p = { id: m.id, name: m.name, prefs: m.prefs, late: 1, track: {}, loc: null, spot: null, place: null, due: null });
      this.settle(p, p.track, fix, from, {}, !p.loc);
      return;
    }
    if (m.lost && fix.ts > m.lost.at) m.lost = null;                    // an older one, sent late, doesn't mean that all is well

    let turned = false;                                                 // set off, stopped, or turned out to be elsewhere
    if (!exact) {
      m.loc = { ...coarse(fix), ts: fix.ts, acc: 1000, spd: null, mv: null, ...own, hdg: null };
      if (!m.spot || dist(m.spot, m.loc) > 400) m.spot = { lat: m.loc.lat, lon: m.loc.lon, ts: fix.ts, off: null };
    } else {
      const s = (m.track ??= prev && prev.acc <= 60 ? { at: { lat: prev.lat, lon: prev.lon, acc: prev.acc, since: m.spot?.ts || prev.ts, ts: prev.ts, w: 0.01, sure: true, votes: 1 }, heard: prev.ts } : {});
      if (background && !m.line) s.keen = m.prefs.tuned ? 1 : 0;
      if (background && m.line) {
        const [ws] = this.ctx.getWebSockets('bg:' + m.id), v = ws?.deserializeAttachment()?.v;
        s.app = now;
        if (v) s.wise = v >= 3 ? 1 : 0;                                 // since version 2.1 the app checks for itself what wifi says
      }
      s.hurry = !!m.sos;
      turned = this.settle(m, s, fix, from, own, !prev);
      if (prev) this.fly(m, prev, fix);
    }

    const { loc } = m, same = prev && prev.lat === loc.lat && prev.lon === loc.lon && prev.mv === loc.mv && before === m.place;
    const dull = background && !m.line && same && !m.sos && !loc.mv && !(fix.spd >= 0.6) && (!exact || dist(fix, loc) <= Math.max(25, fix.acc));
    const nap = Math.max([NAP, MIN, 20 * MIN][m.sos ? 0 : this.strain()], dull && m.prefs.dull ? DULL : 0), low =                        // the first quiet one after something else does get written down
       loc.bat !== null && loc.bat <= 15 && !loc.chg && prev && (prev.bat === null || prev.bat > 15);
    if (turned || low || before !== m.place || due !== m.due || !m.savedAt || now - m.savedAt >= nap) {   // what is told now must not be news again after a sleep
      if (dull || m.prefs.dull) m.prefs.dull = dull ? 1 : 0;
      this.save(m);
    }
    if (!same || now - (m.shown || 0) >= 4000) {                        // otherwise there is nothing new to see
      m.shown = now;
      this.cast({ t: 'loc', id: m.id, loc, place: m.place, bg: this.reports(m), lost: m.lost?.why || null, ...this.stay(m) });
    }
    if (low) this.happen('battery', m, { bat: loc.bat }, fix.ts);
  }

  /**
   * What one position changes about where `m` is, and what is news about it.
   * `m` is a member; or for what a phone sends in afterwards a stand-in for
   * them, who lives in the past. True if they set off, stopped, or turned out
   * to be somewhere else.
   */
  settle(m, s, fix, from, own, first) {
    const { out, was, left, came, never, same } = this.trace(m, s, fix, from);
    m.loc = { lat: +out.lat.toFixed(6), lon: +out.lon.toFixed(6), ts: out.ts, acc: out.acc, spd: out.spd, mv: out.mv, ...own, hdg: out.go ? out.hdg ?? own.hdg ?? null : null };
    const turned = left || came || !!m.spot?.go !== out.go;
    if (left && was.ts - was.since >= 5 * MIN) {
      const name = m.place && this.places.get(m.place)?.name;
      m.spot = { ...m.spot, off: { ts: was.ts, ...(name && { place: name }) } };
    }
    if (out.go) m.spot = { ...m.spot, go: 1 };
    else if (turned) m.spot = { lat: m.loc.lat, lon: m.loc.lon, ts: s.at.since, off: m.spot?.off || null, ...(m.place && m.spot?.in && { in: m.spot.in, wide: m.spot.wide }) };
    this.fence(m, { quiet: first || (same && s.at.since === s.first), calm: !out.go && from !== 'rare', hunch: !!s.hunch, never });
    return turned;
  }

  /**
   * On a plane a phone is mostly silent, and then somewhere else altogether.
   * Nothing else is that fast. It has landed once it stays around for two minutes.
   */
  fly(m, prev, fix) {
    if (fix.acc > 200) return;
    const { air } = m.prefs, from = air || { lat: prev.lat, lon: prev.lon, ts: prev.ts }, last = air?.last || from, d = dist(last, fix), v = d / Math.max(1, (fix.ts - last.ts) / 1000);
    if (d > 10e3 && v > 75 && v < 320 && fix.ts - last.ts > 20e3) m.prefs.air = { ...from, last: { lat: fix.lat, lon: fix.lon, ts: fix.ts } };
    else if (!air || (d < 30e3 && fix.ts - last.ts < 2 * MIN)) return;
    else {
      const far = dist(air, fix);
      delete m.prefs.air;
      if (d < 30e3 && far > 150e3) this.happen('landed', m, { km: Math.round(far / 1000) });
    }
    this.save(m);
  }

  /** Does the app in the background report for them? Then a page that is open on the same phone, or on a computer, has little to add. */
  covered(m) { return !!m.line && !m.lost && Date.now() - (m.track?.app || 0) < 14 * MIN && this.ctx.getWebSockets('bg:' + m.id).length > 0; }

  /**
   * One more position goes through the filter `s`, and what comes out of it into
   * the route: when they came somewhere, when they left, and the way in between.
   */
  trace(m, s, fix, from) {
    const was = s.at && { ...s.at }, went = !!s.go, before = s.heard || 0, out = steady(s, fix, from);
    const never = !!s.undo;                                             // they had not left after all
    if (never) this.unremember(m, s.undo, before);
    s.undo = 0;
    const same = !!was && s.at.since === was.since;                     // still the same stay, even if it turned out to be a street away
    const came = !out.go && (!same || went || dist(was, s.at) > 25), left = !!was && !went && (out.go || (!same && s.at.since >= was.ts));
    if (left) {
      this.sql.exec('UPDATE route SET lat = ?, lon = ? WHERE mid = ? AND ts = ?', was.lat, was.lon, m.id, was.since);   // by now it is clearer where that was
      this.remember(m, was, true);
    }
    if (out.go) {
      // By now it is certain that they have left: what came in since the door belongs to the way.
      if (left) for (const p of s.run) if (p.ts > was.ts && p.ts < fix.ts) this.remember(m, { ...p, mv: out.mv });
      this.remember(m, out);
    } else if (came) {
      if (went) this.unremember(m, s.at.since, fix.ts);                 // it took a moment to see that they had stopped
      this.remember(m, { ...out, ts: s.at.since }, true);
    }
    return { out, was, left, came, never, same: same && !went && !out.go };
  }

  /** Keep a point of the route: one per 25 m while moving, and with `sure` the beginning and the end of every stop. */
  remember(m, p, sure) {
    if (m.prefs.route === false || p.acc > SHARP) return;
    if (!this.tail.has(m.id)) {
      this.tail.set(m.id, this.sql.exec('SELECT ts, lat, lon FROM route WHERE mid = ? ORDER BY ts DESC LIMIT 1', m.id).toArray()[0] || null);
    }
    const last = this.tail.get(m.id), dt = last ? p.ts - last.ts : Infinity;
    const thin = sure || m.sos ? 0 : this.strain();
    if (thin === 2 || (!sure && last && dt >= 0 && dt < 10 * MIN && !(dt >= 10e3 && dist(last, p) >= (thin ? 150 : 25)))) return;
    this.sql.exec('INSERT OR REPLACE INTO route (mid, ts, lat, lon, spd, mv) VALUES (?, ?, ?, ?, ?, ?)', m.id, p.ts, p.lat, p.lon, p.spd || null, p.mv || null);
    if (dt >= 0) this.tail.set(m.id, { ts: p.ts, lat: p.lat, lon: p.lon });
  }

  unremember(m, from, to) {
    this.sql.exec('DELETE FROM route WHERE mid = ? AND ts >= ? AND ts <= ?', m.id, from, to);
    this.tail.delete(m.id);
  }

  /**
   * Older than that goes. A stay that began earlier and lasted longer only
   * loses its first part: from then on it counts as begun at that moment.
   */
  trim(m, limit) {
    const old = this.sql.exec('SELECT ts, lat, lon FROM route WHERE mid = ? AND ts < ? ORDER BY ts DESC LIMIT 1', m.id, limit).toArray()[0];
    if (!old) return;
    const [next] = this.points(m, limit, Infinity, 1);
    this.sql.exec('DELETE FROM route WHERE mid = ? AND ts < ?', m.id, limit);
    if (next && next.ts > limit && dist(old, next) <= AROUND) this.sql.exec('INSERT OR REPLACE INTO route (mid, ts, lat, lon, spd) VALUES (?, ?, ?, ?, NULL)', m.id, limit, old.lat, old.lon);
    this.tail.delete(m.id);
  }

  /** The route between two moments, up to where they are now. */
  points(m, from, to, most = 1e5) {
    const list = this.sql.exec('SELECT ts, lat, lon, spd, mv FROM route WHERE mid = ? AND ts >= ? AND ts <= ? ORDER BY ts LIMIT ?', m.id, from, Math.min(to, 9e15), most).toArray();
    const { loc } = m, end = list.at(-1)?.ts ?? 0;
    if (list.length < most && loc && m.mode === 'precise' && loc.ts > end && loc.ts >= from && loc.ts <= to) list.push({ ts: loc.ts, lat: loc.lat, lon: loc.lon, spd: loc.spd || null, mv: loc.mv });
    return list;
  }

  forget(m) {
    this.sql.exec('DELETE FROM route WHERE mid = ?', m.id);
    this.tail.delete(m.id);
  }

  /** Nothing about where they are, or were a moment ago, may stay. */
  blank(m) { Object.assign(m, { loc: null, spot: null, place: null, track: null, due: null }); }

  /**
   * Which place somebody at `loc` is in, if until now it was `here`. No phone
   * knows to the metre where it is. So a small place is reached as soon as they
   * may well be in it, and left only when they are clearly outside, or have
   * gone into another one: next door, or a smaller one inside this one.
   * `anew`: this place has just been drawn differently, so it doesn't matter that they were in it.
   */
  placeOf(loc, here, anew) {
    const all = [...this.places.values()], slack = (p) => Math.min(ROOMY - p.r, Math.max(loc.mv ? 0 : 15, loc.acc)), inside = (p) => dist(loc, p) <= p.r;
    const next = loc.acc > SHARP || loc.spd > 6 ? null : placeAt(loc, all, slack);   // not if it is too vague, or if they are just driving past
    if (next === here) return here;
    if (!here) return all.filter((p) => within(next, p) && inside(p)).sort((a, b) => b.r - a.r)[0] || next;   // first onto the campus, and then into its canteen
    const out = dist(loc, here) - here.r, small = here.r < ROOMY;
    if (out > (anew ? Math.max(0, slack(here)) : Math.max(small ? 25 : 30, Math.min(loc.acc + (small ? 10 : 0), 100)))) return next;
    return next && inside(next) && (within(next, here) || (!within(here, next) && out > 0 && out + next.r - dist(loc, next) >= 20)) ? next : here;
  }

  /**
   * Arrivals and departures. The map shows them at once, but friends are told
   * only when it is certain: they have stopped there, or two minutes have
   * passed. Whoever only drives past, or is back before that, has neither
   * arrived nor left. The time that is told is always when it really happened.
   * `quiet`: they have not moved since we know them, it has only become clearer where they are.
   * `calm`: they are standing still, and that is certain. `hunch`: only wifi says that they are not where satellites had them.
   * `never`: it has just turned out that they had not left, so what was waiting to be told is not true.
   */
  fence(m, { quiet, calm, anew, hunch, never }) {
    const { loc } = m, since = m.spot.go ? loc.ts : Math.min(loc.ts, m.spot.ts), at = Math.max(since, loc.ts - MIN);   // they have been here since then, even if it only turns out now
    if (!never && age(m.due, loc.ts) >= this.dwell(m)) this.announce(m); // nothing in between has said otherwise
    let here = (m.place && this.places.get(m.place)) || null;
    for (let next, n = 0; n < 6 && (next = this.placeOf(loc, here, anew && here?.id === anew)) !== here; n++) {
      const old = m.due, drop = () => { m.due = old.then ? { ...old.then, set: 0 } : null; };
      if (here && !(next && within(next, here))) {
        const { in: came, wide } = m.spot;
        if (old?.type === 'arrive' && old.id === here.id) drop();        // too short to count
        else if (!quiet) {
          m.spot.off = { ts: Math.max(since, came || 0), place: here.name };
          m.due = { type: 'leave', id: here.id, name: here.name, icon: here.icon, ts: m.spot.off.ts, at, came, then: old };
        }
        here = (wide && this.places.get(wide.id)) || null;               // out of the canteen they are on the campus again, unless they have left that too
        Object.assign(m.spot, { in: here ? wide.in : undefined, wide: here ? wide.wide : undefined });
      } else {
        m.spot.wide = here ? { id: here.id, in: m.spot.in, wide: m.spot.wide } : undefined;   // whoever goes to the canteen has not left the campus
        here = next;
        if (old?.type === 'leave' && old.id === here.id) {
          m.spot.in = old.came || loc.ts;
          drop();
        } else {
          const p = old && this.places.get(old.id);
          if (old && !hunch && (!p || dist(loc, p) > p.r + 250)) this.announce(m);
          m.spot.in = Math.max(since, m.spot.off?.ts || 0);
          if (!quiet) m.due = { type: 'arrive', id: here.id, name: here.name, icon: here.icon, ts: m.spot.in, at, then: m.due };   // next door: they have left the one once they have arrived at the other
        }
      }
    }
    m.place = here?.id || null;
    const { due } = m, p = due && this.places.get(due.id), waited = age(due, loc.ts);
    if (due && (waited >= this.dwell(m) || (!hunch && (due.type === 'arrive' ? calm && waited >= 75e3 : p && dist(loc, p) > p.r + 250)))) this.announce(m);   // longer than a red light
    else if (due && !due.set && !m.late) { due.set = 1; this.ctx.waitUntil(this.plan()); }
  }

  /**
   * When is it time to do something about an iPhone that has gone quiet? In its
   * Move mode OwnTracks speaks up every few minutes. After a quarter of an
   * hour without a word that is noted (`mute`), and if it goes on, somebody has
   * swiped the app away: whoever carries it hears about it (`hush`), once.
   */
  hushed(m) {
    const { move, mute = 0, hush = 0 } = m.prefs;
    if (!m.ot || m.line || move !== 1 || !m.pinged || m.mode === 'paused' || m.fake) return Infinity;
    return m.pinged > mute ? m.pinged + 15 * MIN : hush >= mute ? Infinity : Math.max(mute + 10 * MIN, hush + 6 * HOUR);
  }

  /** A phone that says something every three minutes has to have said it twice. And if only wifi says that they have gone, it may well change its mind. */
  dwell(m) { return m.track?.hunch ? 5 * MIN : m.prefs.move === 1 && m.ot && !m.line ? 2 * DWELL : DWELL; }

  /** What was due is certain now, and so is what it was waiting for (`then`). */
  announce(m, due = m.due) {
    m.due = null;
    if (due.then) this.announce(m, due.then);
    const { type, name, icon, ts } = due;
    if (m.late) this.belated(m, due); else this.happen(type, m, { place: name, icon }, ts);
  }

  /**
   * News from a phone that was offline, after friends have already heard where
   * it is now. Nobody arrives twice without having left: what was told when the
   * phone was back is the same news, and only gets its right time.
   */
  belated(m, { type, name, icon, ts }) {
    const all = this.sql.exec("SELECT id, ts, type, mid, data FROM events WHERE mid = ? AND type IN ('arrive', 'leave') AND json_extract(data, '$.place') = ? ORDER BY ts, id", m.id, name).toArray();
    const next = all.find((e) => e.ts >= ts), before = all.findLast((e) => e.ts < ts);
    if (before?.type === type || (next?.type === type && next.ts - ts < MIN)) return;
    if (next?.type === type) {
      this.sql.exec('UPDATE events SET ts = ? WHERE id = ?', ts, next.id);
      this.cast({ t: 'event', e: { id: next.id, ts, type, mid: m.id, ...parse(next.data) } });
    } else this.happen(type, m, { place: name, icon }, ts);
    const now = this.members.get(m.id), last = this.sql.exec("SELECT ts, type FROM events WHERE mid = ? AND type IN ('arrive', 'leave') AND json_extract(data, '$.place') = ? ORDER BY ts DESC, id DESC LIMIT 1", m.id, name).one();
    if (last.type !== 'arrive' || !now.spot?.in || this.places.get(now.place)?.name !== name) return;
    now.spot.in = last.ts;                                              // that is since when they have been there
    this.save(now);
    this.cast({ t: 'member', m: this.view(now) });
  }

  /** Everything the phone had kept has come in. If it ends where they are now, on arriving there, then that is when they arrived. */
  caughtUp(m) {
    const p = this.past.get(m.id);
    if (p?.due?.type === 'arrive' && p.place === m.place && m.spot?.in - p.track.heard < 10 * MIN) this.announce(p);
  }

  // ───────────── events and alerts ─────────────

  /**
   * Something for the list, and for people's phones. `ts` is when it happened:
   * a phone that was offline tells us later, and then nobody's phone rings for it.
   */
  happen(type, m, data = {}, ts = Date.now()) {
    const all = { name: m.name, ...data };
    const { id } = this.sql.exec('INSERT INTO events (ts, type, mid, data) VALUES (?, ?, ?, ?) RETURNING id', ts, type, m.id, JSON.stringify(all)).one();
    const news = { t: type === 'chat' ? 'chat' : 'event', e: { id, ts, type, mid: m.id, ...all } };
    if (data.to) for (const x of [m.id, data.to]) this.tell(x, news);
    else this.cast(news);
    const late = Date.now() - ts;
    if (['battery', 'watch', 'guard', 'fine'].includes(type) || late > (type === 'checkin' || type === 'chat' ? 12 * HOUR : 15 * MIN)) return;
    this.alert(type, m, { ...data, ...(type === 'chat' && { id }), ...(late > 3 * MIN && { late: Math.round(late / MIN) }) }, data.to);
  }

  /**
   * An SOS rings again for everyone who has not seen it, for as long as it is
   * on: every two and a half minutes at first, then more slowly. Where it has
   * not rung at all it is tried more often during the first minute.
   */
  insist(from) {
    const u = from.undo, now = Date.now(), age = now - from.sos;
    if (!from.sos || !u?.next || u.next > now) return;
    const saw = u.saw || [], loud = now - (u.loud || from.sos) >= 140e3;
    if (loud) u.loud = now;
    u.next = age < MIN ? now + AGAIN : (u.loud || from.sos) + (age < 30 * MIN ? 150e3 : age < 3 * HOUR ? 10 * MIN : 30 * MIN);
    this.save(from);
    this.alert('sos', from, {}, null, loud ? saw : [...saw, ...u.got]);
    this.obstacles(from);
  }

  /** A phone is there: does it know about every SOS that is on? `fresh`: it has only just come on the line. */
  catchUp(m, fresh) {
    for (const from of this.members.values()) {
      if (!from.sos || from === m || from.undo?.got?.includes(m.id)) continue;
      if (!fresh && Date.now() - (this.cried.get(`${from.id}>${m.id}`) || 0) < 15e3) continue;
      this.ring(m, this.message('sos', from, m, {}));
    }
  }

  /** An alert in the words of the one who gets it. */
  message(type, from, to, data) {
    const kind = type.startsWith('lapsed') ? 'safe' : type;               // it takes the place of the SOS alert, as "is OK" does
    return {
      ...words(to.lang, type, from.name, type === 'chat' ? { ...data, group: this.meta.name } : type === 'sos' ? { ...data, crash: from.undo?.crash } : data), type: kind, ts: type === 'sos' ? from.sos : data.at || Date.now(),
      tag: type === 'chat' ? `chat-${data.to ? from.id : this.meta.gid}` : `${kind}-${from.id}`, url: `/#g=${this.meta.gid}&p=${from.id}${type === 'chat' ? `&c=${data.to ? from.id : 'all'}` : ''}`,
      ...(['sos', 'drill', 'trial'].includes(type) && { of: from.id }), ...(data.id && { id: data.id }),   // two messages in the same moment are still two
    };
  }

  alert(type, from, data, only, not = []) {
    const pref = { arrive: 'places', leave: 'places', landed: 'places', checkin: 'checkins', emoji: 'checkins', chat: 'checkins' }[type];
    const watching = this.ctx.getWebSockets('app').map((ws) => ws.deserializeAttachment()).filter((a) => a?.visible);
    const jobs = [];
    let reached = 0;
    for (const to of this.members.values()) {
      if ((to === from && only !== from.id) || (only && to.id !== only) || not.includes(to.id) || (pref && to.prefs[pref] === false) || (pref === 'places' && to.prefs.mutes?.includes(from.id))) continue;
      const message = this.message(type, from, to, data);
      // The Android app hears it over its open line, or as soon as it is back.
      const looking = watching.some((a) => a.mid === to.id);
      if (to.ot && to.line && (message.type === 'safe' || LOUD.includes(message.type) || !looking)) {   // the end of an SOS also has to stop the phone in the pocket
        reached++;
        const there = this.ring(to, message);
        if (LOUD.includes(type) || !there) jobs.push(this.rouse(to, { ttl: type === 'sos' ? 600 : 120 }));   // both ways at once: whichever is first makes the sound
        if (there && type !== 'sos') continue;
      }
      for (const [hash, s] of this.sessions) {
        // "Is looking at the app" may be wrong: a phone that lost its signal can't say goodbye. An SOS goes out anyway.
        if (s.mid !== to.id || !s.push || (type !== 'sos' && watching.some((a) => a.hash === hash))) continue;
        reached++;
        if (type === 'sos') { const key = `${hash} ${from.id}`, now = Date.now(); if (now - (this.pushedAt.get(key) || 0) < 14e3) continue; this.pushedAt.set(key, now); }
        const when = type === 'sos' ? from.sos : type === 'drill' || type === 'trial' ? data.at : 0;
        jobs.push(when
          ? this.stub(to.id, from, when).then((k) => this.deliver(hash, s, { ...message, ack: { g: this.meta.gid, m: to.id, of: from.id, k, ...(type !== 'sos' && { drill: when }) } }))
          : this.deliver(hash, s, message));
      }
    }
    if (jobs.length) this.ctx.waitUntil(Promise.allSettled(jobs));
    return reached;
  }

  /** The receipt a phone hands back once it has shown an SOS. Nobody else can make one up. */
  async stub(to, from, when) { return (await sha(`${this.meta.keys}|${to}|${from.id}|${when}`)).slice(0, 22); }

  async receipt({ m: to, of, k, saw, drill }) {
    const from = this.members.get(of), when = num(drill, 1, 4e12) ? drill : from?.sos;
    if (!when || !this.members.has(to) || k !== (await this.stub(to, from, when))) return { error: 'nothing' };
    if (drill) this.rang(to, from, drill); else this.got(to, from, saw === true);
    return { ok: true };
  }

  /** A test SOS has rung on `to`'s phone. Whoever sent it is told while they still have the app open. */
  rang(to, from, ts) {
    if (!from || !this.members.has(to)) return;
    if (to === from.id) return this.tell(to, { t: 'trial', ts, rang: Date.now() });   // their own phone, which they are trying out
    for (const ws of this.ctx.getWebSockets(from.id)) {
      const at = ws.deserializeAttachment(), drill = at?.drill;
      if (drill?.ts !== ts || drill.got.includes(to)) continue;
      drill.got.push(to);
      ws.serializeAttachment(at);
      say(ws, { t: 'drill', ...drill });
    }
  }

  /** On whose phone could an SOS from `m` not ring right now, and why: no alerts at all, switched off in Android, or no sign of the phone. */
  /** It would ring there, but something could still get in the way: {id: ['battery', 'full', 'old', 'slow', 'blind', 'ios', 'web', 'page']}. */
  soft(m) {
    const all = {};
    for (const to of this.members.values()) {
      if (to === m) continue;
      const [a] = this.ctx.getWebSockets('bg:' + to.id).map((ws) => ws.deserializeAttachment()), lack = [...(a?.lack || '').split(',').filter((x) => ['battery', 'full'].includes(x)), ...(!a ? (to.line && to.prefs.fcm && !to.pinged ? ['blind'] : []) : a.v < 7 ? ['old'] : to.prefs.fcm ? [] : ['slow'])];
      if (!to.line) { const all_ = [...this.sessions.values()].filter((s) => s.mid === to.id && s.push); lack.push(all_.some((s) => /apple/.test(s.push.endpoint)) ? 'ios' : all_.length ? 'web' : 'page'); }   // an ordinary notice, or only what an open page can do
      if (lack.length) all[to.id] = lack;
    }
    return all;
  }

  reach(m) {
    const now = Date.now(), last = (ws) => +this.ctx.getWebSocketAutoResponseTimestamp(ws) || 0, list = [];
    const looking = new Set(this.ctx.getWebSockets('app').filter((ws) => ws.deserializeAttachment()?.visible && now - Math.max(last(ws), this.members.get(ws.deserializeAttachment().mid)?.seen || 0) < 3 * MIN).map((ws) => ws.deserializeAttachment().mid));
    for (const to of this.members.values()) {
      if (to === m || looking.has(to.id) || [...this.sessions.values()].some((s) => s.mid === to.id && s.push)) continue;
      if (!to.ot || !to.line) { list.push({ id: to.id, why: 'none' }); continue; }
      const lines = this.ctx.getWebSockets('bg:' + to.id).map((ws) => ({ ...ws.deserializeAttachment(), last: last(ws) })), at = Math.max(to.pinged || 0, ...lines.map((l) => Math.max(l.since, l.heard || 0, l.last)));
      if (to.prefs.fcm && !lines.length && !at) continue;                // no line on purpose: that phone is only there for an SOS, and Google wakes it up
      if (!lines.length || now - at > 20 * MIN) list.push({ id: to.id, why: 'away', at });
      else if (lines.every((l) => l.deaf)) list.push({ id: to.id, why: lines.some((l) => l.lack?.includes('dnd')) ? 'dnd' : 'off' });
    }
    return list;
  }

  /** The same for the phone of whoever sent it, in names: it has no list of friends. */
  receipts(m) {
    const { got = [], saw = [] } = m.undo || {}, rest = [...this.members.values()].filter((x) => x !== m), names = (f) => rest.filter(f).map((x) => x.name);
    return { sos: m.sos || 0, got: names((x) => got.includes(x.id)), saw: names((x) => saw.includes(x.id)), wait: names((x) => !got.includes(x.id)) };
  }

  /** An SOS has rung on `to`'s phone, or they have even done something about it (`saw`): tell the one who sent it. */
  got(to, from, saw) {
    if (!from?.sos || to === from.id || !this.members.has(to)) return;
    const u = (from.undo ??= { got: [] });
    u.saw ??= [];
    if (saw ? u.saw.includes(to) : u.got.includes(to)) return;
    if (!u.got.includes(to)) u.got.push(to);
    if (saw) u.saw.push(to);
    this.save(from);
    this.tell(from.id, { t: 'me', me: this.self(from) });
    this.inform(from);
  }

  /**
   * How somebody's own SOS stands, for their Android app: when it comes on the
   * line, and whenever something changes. The app may have been restarted in
   * the middle of it, or the SOS may have come from another device.
   */
  inform(m) {
    for (const ws of this.ctx.getWebSockets('bg:' + m.id)) if (ws.deserializeAttachment()?.v >= 3) say(ws, { type: 'mine', ...this.receipts(m) });
  }

  /**
   * True if the Android app is on the line right now, as far as anybody can
   * know: phones asleep say little, and a line can be dead without either side
   * having noticed yet. So the alert also waits here, until that phone has shown
   * that it got it. An SOS need not: it is repeated until the phone confirms it.
   */
  ring(to, message) {
    const text = JSON.stringify(message), now = Date.now(), lines = this.ctx.getWebSockets('bg:' + to.id);
    if (LOUD.includes(message.type)) {                                     // a test is for now: it doesn't wait for a phone that is off
      let sent = 0;
      if (to.prefs.fcm && message.type !== 'sos') this.sql.exec('INSERT INTO waiting (mid, ts, msg) VALUES (?, ?, ?)', to.id, now - KEEP_WAITING + MIN, text);   // but for a minute, until the phone that is being woken has asked
      if (message.type === 'sos') this.cried.set(`${message.of}>${to.id}`, now);
      for (const ws of lines) try { ws.send(text); sent++; } catch { /* gone */ }
      return sent > 0;
    }
    if (message.type !== 'chat') this.served(to.id, message.tag);          // somebody's second message doesn't take the place of the first
    this.sql.exec('INSERT INTO waiting (mid, ts, msg) VALUES (?, ?, ?)', to.id, now + (message.type === 'chat' ? DAY - KEEP_WAITING : 0), text);   // words are still worth reading the next morning
    for (const ws of lines) this.hand(to, ws);
    return lines.some((ws) => this.lately(ws));
  }

  /** That alert needs no more delivering to this person. */
  served(mid, tag) { this.sql.exec("DELETE FROM waiting WHERE mid = ? AND json_extract(msg, '$.tag') = ?", mid, tag); }

  /** The other way to an Android phone, through Google. It works also when our own line has died, or Android has stopped the app. */
  async rouse(m, { ttl = 120, urgent = true } = {}) {
    const token = m.prefs.fcm, now = Date.now();
    if (!token || now - (this.roused.get(m.id) || 0) < 9e3) return;       // an SOS is repeated more often than that; Google would hold back whoever asks too much
    this.roused.set(m.id, now);
    const status = await wake(token, { keys: parse(this.meta.keys), contact: this.meta.origin, ttl, urgent });
    if ((status === 404 || status === 410) && m.prefs.fcm === token) {                                 // the app is gone there, or has a new address
      delete m.prefs.fcm;
      this.save(m);
      for (const ws of this.ctx.getWebSockets('bg:' + m.id)) if (ws.deserializeAttachment()?.v >= 7) say(ws, { type: 'key', key: parse(this.meta.keys).pub, have: false });
    }
  }

  /** What a phone that has just been woken up has to know at once: whose SOS is on, and what has been waiting for it. */
  pending(m) {
    const list = this.sql.exec('SELECT msg FROM waiting WHERE mid = ? AND ts > ? ORDER BY id LIMIT 60', m.id, Date.now() - KEEP_WAITING).toArray().map((r) => parse(r.msg));
    for (const from of this.members.values()) if (from.sos && from !== m && !from.undo?.saw?.includes(m.id)) list.unshift(this.message('sos', from, m, {}));
    return list;
  }

  async deliver(hash, session, message) {
    const urgent = ['sos', 'safe', 'nudge', 'drill', 'buzz', 'late', 'still', 'unsafe', 'soon'].includes(message.type), sos = message.type === 'sos';
    // A phone that is off gets it when it comes on, but never an SOS that has ended: "is OK" takes its place there.
    const status = await sendPush(session.push, message, { keys: parse(this.meta.keys), contact: this.meta.origin, urgent, ...(sos && { ttl: SOS_ENDS / 1000 }), ...(['drill', 'shut', 'buzz'].includes(message.type) && { ttl: 120 }), ...(message.tag.match(/^(sos|safe)-/) && { topic: message.tag.replace(/^safe-/, 'sos-') }) });
    if (status === 404 || status === 410) {
      session.push = null;
      this.sql.exec('UPDATE sessions SET push = NULL WHERE hash = ?', hash);
    }
  }

  // ───────────── leaving and cleaning up ─────────────

  /** Everything about a person goes, at once: also the places they added, unless they leave those behind. */
  async remove(m, kicked, leavePlaces = false) {
    this.members.delete(m.id);
    for (const [hash, s] of this.sessions) if (s.mid === m.id) this.sessions.delete(hash);
    for (const w of [...this.watches.values()]) if (w.mid === m.id || w.of === m.id) this.unwatch(w);
    for (const t of ['sessions', 'tickets', 'route', 'events', 'waiting', 'drives']) this.sql.exec(`DELETE FROM ${t} WHERE mid = ?`, m.id);
    this.sql.exec("DELETE FROM events WHERE json_extract(data, '$.to') = ?", m.id);
    this.sql.exec('DELETE FROM waiting WHERE instr(msg, ?) > 0', m.id);
    this.sql.exec("DELETE FROM events WHERE type = 'chat' AND json_extract(data, '$.to') = ?", m.id);
    this.sql.exec('DELETE FROM members WHERE id = ?', m.id);
    this.tail.delete(m.id);
    for (const ws of this.ctx.getWebSockets(m.id)) {
      say(ws, { t: 'out', kicked });
      shut(ws, kicked ? 4002 : 4001, 'gone');
    }
    for (const ws of this.ctx.getWebSockets('bg:' + m.id)) shut(ws, 4001, 'gone');
    if (!this.members.size) return this.wipe();
    const theirs = leavePlaces ? [] : [...this.places.values()].filter((p) => p.mid === m.id);
    if (leavePlaces) for (const p of this.places.values()) if (p.mid === m.id) p.mid = null;
    if (leavePlaces) this.sql.exec('UPDATE places SET mid = NULL WHERE mid = ?', m.id);
    for (const p of theirs) this.unplace(p.id);
    if (theirs.length) this.replace();
    if (m.admin && ![...this.members.values()].some((x) => x.admin)) {
      this.boss([...this.members.values()].sort((a, b) => a.joined - b.joined)[0], 1);
    }
    this.cast({ t: 'gone', id: m.id });
    // Said once to whoever is looking, and not kept: their name goes with them.
    this.cast({ t: 'event', e: { id: -Date.now(), ts: Date.now(), type: 'left', mid: m.id, name: m.name } });
  }

  // ───────────── "tell me if …" ─────────────

  /** One of these, in the words of the page. Whoever it is about may read it too: nobody is watched without knowing. */
  tellable(w) {
    const { id, mid, of, kind, hours, time, at, days } = w;
    return { id, by: mid, byName: this.members.get(mid)?.name, of, name: this.members.get(of)?.name, kind, ...(kind === 'late' ? { place: w.place, placeName: this.places.get(w.place)?.name, time, at, days } : { hours }) };
  }

  watch(w) {
    const { id, mid, of, ...data } = w;
    this.watches.set(id, w);
    this.sql.exec('INSERT OR REPLACE INTO watches (id, mid, of, data) VALUES (?, ?, ?, ?)', id, mid, of, JSON.stringify(data));
    this.mention(w);
  }

  unwatch(w) {
    this.watches.delete(w.id);
    this.sql.exec('DELETE FROM watches WHERE id = ?', w.id);
    this.mention(w);
  }

  mention(w) { for (const id of [w.mid, w.of]) { const x = this.members.get(id); if (x) this.tell(id, { t: 'me', me: this.self(x) }); } }

  /** When it has to be looked at again. Somebody who is on the way now may sit down any time, so that is asked every hour. */
  watchDue(w, now) {
    if (w.kind === 'late') return w.at;
    const of = this.members.get(w.of), { since } = this.stay(of || {});
    return since && since !== w.told ? Math.max(now + 1000, since + w.hours * HOUR) : now + HOUR;
  }

  check(w, now) {
    const of = this.members.get(w.of), p = this.places.get(w.place);
    if (w.kind === 'still') {
      const { since } = this.stay(of);
      if (!since || since === w.told || now - since < w.hours * HOUR || of.mode === 'paused') return;
      w.told = since;
      this.watch(w);
      return this.happen('still', of, { to: w.mid, toName: this.members.get(w.mid)?.name, hours: Math.floor((now - since) / HOUR), ...(of.place && { place: this.places.get(of.place)?.name }) });
    }
    if (w.at > now) return;
    // Been there within the last three hours counts as well: they may have left again already.
    const been = of.place === p.id || this.sql.exec("SELECT 1 FROM events WHERE mid = ? AND type = 'arrive' AND ts > ? AND json_extract(data, '$.place') = ? LIMIT 1", of.id, w.at - 3 * HOUR, p.name).toArray().length > 0;
    if (!been && now - w.at < HOUR) this.happen('late', of, { to: w.mid, toName: this.members.get(w.mid)?.name, place: p.name, time: w.time, ...((of.mode !== 'precise' || of.fake || !of.loc || now - Math.max(of.loc.ts, this.alive(of)) > 30 * MIN) && { blind: 1 }) });
    if (!w.days?.length) return this.unwatch(w);
    w.at = nextTime(w.at, w.days, w.tz, now);
    this.watch(w);
  }

  /** Somebody has asked their friends to keep an eye on them, and said until when. A little before that they are reminded, and then friends are told. */
  guarded(m, now) {
    const { guard } = m.prefs;
    if (!guard || guard.over || guard.until - 2 * MIN > now) return;
    if (guard.until > now) {
      if (guard.warned) return;
      m.prefs.guard = { ...guard, warned: 1 };
      this.alert('soon', m, {}, m.id);
    } else {
      m.prefs.guard = { ...guard, over: now };
      this.happen('unsafe', m, { until: guard.until, ...(guard.note && { note: guard.note }) });
    }
    this.save(m);
    this.retell(m);
  }

  /** Something about somebody has changed that friends can see, and they themselves. */
  retell(m) {
    this.cast({ t: 'member', m: this.view(m) });
    this.tell(m.id, { t: 'me', me: this.self(m) });
  }

  /** What somebody outside the group sees through a link that one of us has sent them: this one person, and only until then. */
  async glimpse(token) {
    const hash = await sha(token), now = Date.now(), m = this.exists && [...this.members.values()].find((x) => x.prefs.share?.hash === hash && x.prefs.share.until > now);
    if (!m) return { error: 'over' };
    const key = 'glimpse ' + m.id;
    if (now - (this.asked.get(key) || 0) > 50e3) { this.asked.set(key, now); this.liven({ type: 'watch', ms: 75000 }, { only: m.id }); }
    const { name, color, photo, mode, loc, fake, lost, since } = this.view(m);
    return { now, until: m.prefs.share.until, name, color, photo, mode, fake, lost, since, loc: loc && { ...loc, bat: null, chg: null } };   // the battery is nobody else's business
  }

  /** How somebody has been driving during the last week, as their phone has measured it. */
  drives(of) {
    return this.sql.exec('SELECT ts, data FROM drives WHERE mid = ? AND ts > ? ORDER BY ts DESC LIMIT 100', of.id, Date.now() - 7 * DAY).toArray().map((r) => ({ ts: r.ts, ...parse(r.data) }));
  }

  /** May they change or delete this place? Whoever added it, and the admins. One that was left behind belongs to everybody. */
  holds(m, p) { return !p.mid || p.mid === m.id || !!m.admin; }

  unplace(id) {
    if (!this.places.delete(id)) return false;
    this.sql.exec('DELETE FROM places WHERE id = ?', id);
    for (const w of [...this.watches.values()]) if (w.place === id) this.unwatch(w);
    for (const x of this.members.values()) {
      const { spot, due } = x, wide = spot?.wide;
      if (x.place !== id && wide?.id !== id && !tells(due, id)) continue;
      if (x.place === id) { x.place = wide?.id || null; Object.assign(spot || {}, { in: wide?.in, wide: wide?.wide }); } else if (wide?.id === id) spot.wide = wide.wide;
      x.due = without(due, id);                                          // nobody arrives at a place that is gone
      this.redrawn(x);
      this.save(x);
    }
    return true;
  }

  /** A circle on the map has changed. Whoever is in it now is there, and nobody has arrived or left because of that. */
  redrawn(m, id) { if (m.mode === 'precise' && m.loc && m.spot) this.fence(m, { quiet: true, anew: id }); }

  replace() {
    this.cast({ t: 'places', list: [...this.places.values()] });
    this.cast({ t: 'members', list: [...this.members.values()].map((x) => this.view(x)) });
  }

  async wipe() {
    const gid = this.meta.gid;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    this.clear();
    await this.hub().drop(gid);
  }

  async plan() {
    const now = Date.now(), at = [now + 6 * HOUR, ...(+this.meta.ends ? [+this.meta.ends] : [])];
    for (const m of this.members.values()) {
      if (m.mode === 'paused' && m.resume) at.push(m.resume);
      if (m.prefs.sharp && !m.sos) at.push(m.prefs.sharp);
      if (m.sos) at.push(m.sos + SOS_ENDS + 1000, m.undo?.next || Infinity);
      if (m.prefs.trial) at.push(m.prefs.trial);
      if (m.due) at.push((m.due.at || m.due.ts) + this.dwell(m) + 1000);
      at.push(this.hushed(m) + 1000);
      const t = this.sql.exec('SELECT ts FROM route WHERE mid = ? ORDER BY ts LIMIT 1', m.id).toArray()[0]?.ts;
      if (t) at.push(Math.max(t + (this.days(m) || 1) * DAY, now + 10 * MIN));   // in batches, at most ten minutes late
    }
    for (const w of this.watches.values()) at.push(this.watchDue(w, now));
    for (const { prefs: { guard, share } } of this.members.values()) {
      if (guard && !guard.over) at.push(guard.warned ? guard.until : guard.until - 2 * MIN);
      if (share) at.push(share.until + 1000);
    }
    const e = this.sql.exec('SELECT ts FROM events ORDER BY id LIMIT 1').toArray()[0]?.ts;
    if (e) at.push(Math.max(e + KEEP_EVENTS, now + 10 * MIN));
    const due = Math.max(now + 1000, Math.min(...at));
    await this.ctx.storage.setAlarm(due);
    return due;
  }

  async alarm() {
    if (!this.exists) return;
    try { if (this.sweep()) return await this.wipe(); } finally { if (this.exists) await this.plan(); }
  }

  /** Timed pauses end, old data goes. True when the whole group has been idle for too long. */
  sweep(now = Date.now()) {
    if (+this.meta.ends && +this.meta.ends <= now) return this.close();
    for (const m of this.members.values()) {
      if (m.prefs.sharp <= now && !m.sos) {                               // that was for a while, and the while is over
        delete m.prefs.sharp;
        if (m.mode === 'approx') { this.blank(m); m.mode = 'precise'; }
        this.save(m);
        this.retell(m);
      }
      if (m.mode === 'paused' && m.resume && m.resume <= now) {
        Object.assign(m, { mode: m.back || 'precise', back: null, resume: 0 });
        this.save(m);
        this.cast({ t: 'member', m: this.view(m) });
        this.tell(m.id, { t: 'me', me: this.self(m) });
      }
      if (m.sos && m.sos < now - SOS_ENDS) {                               // nobody said that all is well, so nobody may think so
        this.calm(m);
        this.happen('lapsed', m);
        this.alert('lapsedMine', m, {}, m.id);
      } else this.insist(m);
      if (m.prefs.trial <= now) {
        delete m.prefs.trial;
        m.prefs.tried = now;
        this.save(m);
        this.tell(m.id, { t: 'trial', ts: now });
        this.alert('trial', m, { at: now }, m.id);
      }
      if (age(m.due, now) >= this.dwell(m)) { this.announce(m); this.save(m); }
      if (this.hushed(m) <= now) {
        if (m.pinged > (m.prefs.mute || 0)) m.prefs.mute = now; else { m.prefs.hush = now; this.alert('shut', m, {}, m.id); }
        this.save(m);
      }
      this.trim(m, now - (this.days(m) || 1) * DAY);
      this.guarded(m, now);
      if (m.prefs.share?.until <= now) { delete m.prefs.share; this.save(m); this.tell(m.id, { t: 'me', me: this.self(m) }); }
      if (m.loc && now - m.loc.ts > KEEP_EVENTS) {
        this.blank(m);
        this.save(m);
        this.cast({ t: 'member', m: this.view(m) });
      }
    }
    const all = [...this.members.values()], there = (m) => (m.seen || 0) > now - ADMIN_GONE;
    if (!all.some((m) => m.admin && there(m))) {                           // a lost phone, perhaps: somebody has to be able to look after the group
      const heir = all.filter((m) => !m.admin && there(m)).sort((a, b) => a.joined - b.joined)[0];
      if (heir) this.boss(heir, 1);
    }
    for (const w of [...this.watches.values()]) if (this.watches.has(w.id)) this.check(w, now);
    this.sql.exec('DELETE FROM events WHERE ts < ?', now - KEEP_EVENTS);
    this.sql.exec('DELETE FROM drives WHERE ts < ?', now - KEEP_DRIVES);
    this.sql.exec('DELETE FROM tickets WHERE expires < ?', now);
    this.sql.exec('DELETE FROM waiting WHERE ts < ?', now - KEEP_WAITING);
    this.sql.exec('DELETE FROM misses WHERE at < ?', now - HOUR);
    this.tail.clear();
    return Math.max(...[...this.members.values()].map((m) => Math.max(m.seen || 0, m.pinged || 0))) < now - KEEP_IDLE;
  }

  /** Somebody becomes an admin, or stops being one. */
  boss(m, on) {
    m.admin = on;
    this.save(m);
    this.cast({ t: 'member', m: this.view(m) });
    this.tell(m.id, { t: 'me', me: this.self(m) });
  }

  /** An SOS is over: back to how they were sharing before it. */
  calm(m) {
    const u = m.undo;
    m.sos = 0;
    m.undo = null;
    for (const ws of this.ctx.getWebSockets('bg:' + m.id)) if (ws.deserializeAttachment()?.v >= 2) say(ws, { type: 'calm' });
    if (u?.mode === 'paused' && !(u.resume && u.resume <= Date.now())) { Object.assign(m, { mode: 'paused', back: u.back, resume: u.resume }); this.blank(m); }
    else if (u?.mode === 'approx' || (u?.mode === 'paused' && u.back === 'approx')) this.blur(m);
    if (u?.fake) { m.fake = u.fake; this.blank(m); }
    this.save(m);
    this.cast({ t: 'member', m: this.view(m) });
    this.tell(m.id, { t: 'me', me: this.self(m) });
  }

  blur(m) {
    Object.assign(m, { mode: 'approx', back: null, resume: 0, place: null, track: null, due: null });
    if (!m.loc) return;
    Object.assign(m.loc, coarse(m.loc), { acc: 1000, spd: null, hdg: null, mv: null });
    m.spot = { lat: m.loc.lat, lon: m.loc.lon, ts: m.loc.ts };
  }

  /**
   * Reports over the private link: from OwnTracks, or from our Android app, which
   * also sends a list of what it kept while offline. `sent` is the phone's own
   * clock at that moment, so a wrong clock doesn't make positions look old.
   */
  async track(key, body, sent) {
    const m = await this.byKey(key);
    if (!m) return null;
    const off = num(sent, 1.6e12, 4e12) ? Date.now() - sent : 0;
    let answer = [];
    for (const d of Array.isArray(body) ? body.slice(0, 200) : [body]) answer = await this.report(m, d, { off: Math.abs(off) > 3000 ? off : 0 });
    this.caughtUp(m);
    return { answer, cut: !!m.line && !this.ctx.getWebSockets('bg:' + m.id).length };   // cut: alerts can't reach it, whatever that phone believes
  }

  async report(m, body, { off = 0, live = false } = {}) {
    const kind = body?._type;
    if (kind === 'sos') {                                                // the SOS button outside the app
      const old = !body.on && body.since && body.since !== m.sos;        // an "I'm OK" about the one before this
      if ('on' in body && !old) await ACTIONS.sos(this, m, { on: !!body.on, crash: !!body.crash, loc: num(body.lat, -90, 90) ? { lat: body.lat, lon: body.lon, acc: body.acc, ts: body.tst ? body.tst * 1000 + off : Date.now() } : null });
      return this.receipts(m);
    }
    if (kind === 'mode') {                                               // chosen without a signal, and the app was closed before there was one
      await ACTIONS.mode(this, m, { mode: body.mode, until: body.until, back: body.back, age: num(body.age, 0, 1e7) ? body.age * 1000 : 0 });
      return [];
    }
    if (kind === 'rang') { this.rang(m.id, this.members.get(body.of), body.ts); return []; }
    if (kind === 'chat') { ACTIONS.chat(this, m, { text: body.text, to: body.to, n: body.n, age: num(body.age, 0, 1e7) ? body.age * 1000 : 0 }); return []; }   // the answer to a notice
    if (kind === 'drive') {                                              // the Android app, after a trip, if its owner wants friends to see that
      const began = body.from + off, f = num(began, 1e12, Date.now() + HOUR), whole = (v, hi) => (num(v, 0, hi) ? Math.round(v) : 0);
      if (m.prefs.drive && f && num(body.km, 0.2, 3000)) {
        this.sql.exec('INSERT OR REPLACE INTO drives (mid, ts, data) VALUES (?, ?, ?)', m.id, Math.round(began), JSON.stringify({ min: whole(body.min, 2880), km: Math.round(body.km * 10) / 10, top: whole(body.top, 400), fast: whole(body.fast, 1e5), hand: whole(body.hand, 1e5), brakes: whole(body.brakes, 999), jumps: whole(body.jumps, 999) }));
        this.cast({ t: 'drove', id: m.id });
      }
      return [];
    }
    if (kind === 'token') {                                              // where Google can wake this phone up
      if (/^[\w:.-]{20,400}$/.test(body.token) && m.prefs.fcm !== body.token) { m.prefs.fcm = body.token; this.save(m); }
      return [];
    }
    if (kind === 'news') {                                               // it has been woken up, and asks what for
      if (Date.now() - m.prefs.tried < 2 * MIN) this.tell(m.id, { t: 'trial', ts: m.prefs.tried, google: Date.now() });   // whoever tries it out sees whether the second way works on that phone
      return this.pending(m);
    }
    if (kind === 'got' || kind === 'saw') { this.got(m.id, this.members.get(body.of), kind === 'saw'); return []; }
    if (kind === 'alive') {                                              // every 12 minutes, also in deep sleep
      m.pinged = Date.now();
      for (const ws of this.ctx.getWebSockets('bg:' + m.id)) try { ws.send('pong'); } catch { /* gone */ }
    }
    this.catchUp(m);
    if (kind === 'gps') {                                                // no position to send: friends hear why, and the last one keeps its time
      const why = ['off', 'signal', 'saver', 'mock'].includes(body.why) ? body.why : null;
      m.pinged = Date.now();
      if ((m.lost?.why || null) === why) return [];
      m.lost = why && { why, at: Date.now() };
      this.save(m);
      this.cast({ t: 'member', m: this.view(m) });
      return [];
    }
    if (kind === 'status' && !m.line) {                                  // OwnTracks was asked what it may do
      const may = body.iOS?.locationManagerAuthorizationStatus, always = /Always$/.test(may) ? 1 : 0;
      if (typeof may !== 'string' || m.prefs.always === always) return [];
      m.prefs.always = always;
      this.save(m);
      this.tell(m.id, { t: 'me', me: this.self(m) });
      return [];
    }
    if (kind !== 'location') return [];
    const first = !m.pinged, silent = this.hushed(m) === Infinity;
    // OwnTracks tells in which mode it is; 2 is the one that reports all the time. And kilometres are what an iPhone gives without "Precise Location".
    // `tid` is a mark that comes with the settings from Parea: then it reports every minute, or every 40 metres.
    const now = { ...(num(body.m, -1, 2) && { move: body.m === 2 ? 1 : 0 }), ...(num(body.acc, 0, 1e5) && { vague: body.acc >= 1000 ? 1 : 0 }), tuned: body.tid === TUNED ? 1 : 0 };
    const changed = !m.line && Object.keys(now).some((k) => (m.prefs[k] || 0) !== now[k]);
    if (changed) Object.assign(m.prefs, now);
    const ask = !m.line && Date.now() - (m.prefs.asked || 0) > (m.prefs.always === 0 ? 2 * MIN : 6 * HOUR);
    if (ask) m.prefs.asked = Date.now();
    this.locate(m, {
      lat: body.lat, lon: body.lon, acc: body.acc, hdg: body.cog, bat: body.batt,
      ts: live ? Date.now() - (num(body.age, 0, 600) ? body.age * 1000 : 0) : (stillThere(body) || body.tst) * 1000 + off,
      spd: num(body.vel, 0, 500) ? body.vel / 3.6 : undefined, held: num(body.held, 1, 1e6) ? body.held : 0,
      chg: body.bs === 2 || body.bs === 3 ? true : body.bs === 1 ? false : undefined,
    }, true);
    if (first || changed || ask) this.save(m);
    if (first || changed) this.cast({ t: 'member', m: this.view(m) });
    if (silent && this.hushed(m) < Infinity) this.ctx.waitUntil(this.plan());
    if (first || changed || Date.now() - (this.told.get(m.id) || 0) > 20e3) {   // "last signal" in the settings
      this.told.set(m.id, Date.now());
      this.tell(m.id, { t: 'me', me: this.self(m) });
    }
    return ask ? [{ _type: 'cmd', action: 'status' }] : [];                // it answers with what it is allowed to do, if the settings from Parea are in there
  }

  /** Somebody is looking at the map: ask the phones to report every second or two for a while. */
  liven(message, { only, not } = {}) {
    const now = Date.now(), text = JSON.stringify(message);
    // A phone whose line has died is woken up: that is why a position used to be hours old now and then.
    for (const m of this.members.values()) {
      if (!m.prefs.fcm || !m.pinged || m.mode !== 'precise' || m.fake || m.id === not || (only && m.id !== only) || now - (m.prefs.woke || 0) < 10 * MIN || now - this.alive(m) < 13 * MIN) continue;
      const first = (m.prefs.woke || 0) <= this.alive(m);                 // a second try that hasn't helped either can wait for a moment when the phone is awake: Google allows only so many urgent ones, and an SOS needs them
      m.prefs.woke = now;
      this.save(m);
      this.ctx.waitUntil(this.rouse(m, { urgent: first }).catch(() => {}));
    }
    for (const ws of this.ctx.getWebSockets('bg')) {
      const a = ws.deserializeAttachment(), m = a && this.members.get(a.mid);
      if (!m || a.v < 2 || m.mode !== 'precise' || m.fake || m.id === not || (only && m.id !== only)) continue;
      if (message.type === 'watch' && !only) {
        if (now - (a.told || 0) < 25e3) continue;
        ws.serializeAttachment({ ...a, told: now });
      }
      try { ws.send(text); } catch { /* gone */ }
    }
  }
}

const today = () => Math.floor(Date.now() / DAY);                         // Cloudflare's day begins at midnight in Greenwich

const photo = (p) => (typeof p === 'string' && p.length <= 40000 && PHOTO.test(p) ? p : null);
const say = (ws, msg) => { try { ws.send(JSON.stringify(msg)); } catch { /* closing */ } };
const shut = (ws, code, why) => { try { ws.close(code, why); } catch { /* already closed */ } };

/** An iPhone that lies still repeats its last position, with the time that had. It is there now: `created_at` is when it said so. */
const stillThere = ({ tst, created_at: at, vel, motionactivities: feels }) => num(at, tst, Date.now() / 1000 + 300) && (Array.isArray(feels) ? feels.includes('stationary') : !(vel > 0)) && at;

/** For how long has this been waiting to be told? */
const age = (due, now) => (due ? now - (due.at || due.ts) : -1);
/** Is there news waiting about this place? And what waits, without it. */
const tells = (due, id) => !!due && (due.id === id || tells(due.then, id));
const without = (due, id) => (!due ? null : due.id === id ? without(due.then, id) : { ...due, then: without(due.then, id) });

/** When somebody wrote this: they may have been without a signal since. In milliseconds ago, because their clock may be wrong. */
const written = (d) => Date.now() - (num(d.age, 0, KEEP_EVENTS) ? Math.round(d.age) : 0);

// Everything the app can ask for over its live connection.
const ACTIONS = {
  loc(g, m, d) { g.locate(m, d, false); },

  seen(g, m, d, ws, at) {
    ws.serializeAttachment({ ...at, visible: !!d.on });
    if (d.on) ACTIONS.look(g, m, d, ws);
  },

  me(g, m, d) {
    if ('name' in d) m.name = line(d.name, 24) || m.name;
    if (COLORS.includes(d.color)) m.color = d.color;
    if ('photo' in d) m.photo = photo(d.photo);
    if (d.lang === 'el' || d.lang === 'en') m.lang = d.lang;
    if ('phone' in d) { const n = String(d.phone || '').replace(/[^\d+]/g, ''); m.prefs.phone = /^\+?\d{8,15}$/.test(n) ? n : undefined; }
    if (d.prefs && typeof d.prefs === 'object') {
      for (const k of ['places', 'checkins', 'route', 'buzz', 'drive']) if (typeof d.prefs[k] === 'boolean') m.prefs[k] = d.prefs[k];
      if (d.prefs.days === 1 || d.prefs.days === LONG) m.prefs.days = d.prefs.days;
      if (!m.prefs.drive) g.sql.exec('DELETE FROM drives WHERE mid = ?', m.id);
      if (m.prefs.route === false) g.forget(m);
      else if (m.prefs.days !== LONG) g.trim(m, Date.now() - DAY);
    }
    g.save(m);
    g.cast({ t: 'member', m: g.view(m) });
    g.tell(m.id, { t: 'me', me: g.self(m) });
  },

  async mode(g, m, d) {
    if (!['precise', 'approx', 'paused'].includes(d.mode)) return;
    const now = Date.now(), at = written(d), waits = !!m.sos, u = waits ? (m.undo ??= { mode: 'precise', got: [] }) : m;
    if (at < (m.prefs.chose || 0) - 1500) return g.tell(m.id, { t: 'me', me: g.self(m) });   // since then they have chosen something else, on another device perhaps
    m.prefs.chose = at;
    // A timed pause that is already over when it gets here only means: seen again.
    let { mode } = d;
    if (mode === 'approx' && num(d.until, now + 1, now + 7 * DAY)) m.prefs.sharp = d.until; else delete m.prefs.sharp;   // roughly, and exactly again from then on
    if (mode === 'approx' && num(d.until, 1, now)) mode = 'precise';
    if (mode === 'paused' && num(d.until, 1, now)) mode = (u.mode === 'paused' ? u.back : u.mode) || 'precise';
    const back = ['precise', 'approx'].includes(d.back) ? d.back : u.mode === 'paused' ? u.back : u.mode, resume = mode === 'paused' && num(d.until, now, now + 7 * DAY) ? d.until : 0;
    if (waits) {                                                         // being found comes first: the choice waits for "I'm OK"
      Object.assign(u, { mode, back: mode === 'paused' ? back : null, resume, fake: null });
      g.save(m);
      return g.tell(m.id, { t: 'me', me: g.self(m) });
    }
    if (mode === 'paused') {
      Object.assign(m, { mode, back, resume });
      g.blank(m);
    } else if (mode === m.mode) {
      g.save(m);
      g.tell(m.id, { t: 'me', me: g.self(m) });
      return g.plan();
    } else if (mode === 'approx') g.blur(m);
    else {
      if (m.mode === 'approx') g.blank(m);                               // wait for a real position
      Object.assign(m, { mode: 'precise', back: null, resume: 0 });
    }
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
    if (old && !g.holds(m, old)) return say(ws, { t: 'oops', why: 'notyours' });
    const p = {
      id: old?.id || randomKey(6), name, icon: ICONS.includes(d.icon) ? d.icon : 'star',
      lat: +d.lat.toFixed(6), lon: +d.lon.toFixed(6), r: num(d.r, LEAST, 2000) ? Math.round(d.r) : 150, mid: old ? old.mid : m.id,
    };
    g.places.set(p.id, p);
    g.sql.exec('INSERT OR REPLACE INTO places (id, name, icon, lat, lon, r, mid, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      p.id, p.name, p.icon, p.lat, p.lon, p.r, p.mid, Date.now());
    g.cast({ t: 'places', list: [...g.places.values()] });
    for (const x of g.members.values()) {
      const was = x.place;
      g.redrawn(x, p.id);
      if (x.place !== was) { g.save(x); g.cast({ t: 'member', m: g.view(x) }); }
    }
  },

  unplace(g, m, d, ws) {
    const p = g.places.get(d.id);
    if (p && !g.holds(m, p)) return say(ws, { t: 'oops', why: 'notyours' });
    if (g.unplace(d.id)) g.replace();
  },

  checkin(g, m, d) {
    const text = line(d.text, 140), n = line(d.n, 24);
    if (!text) return;
    const ts = written(d), place = m.mode === 'precise' && !m.fake && Date.now() - ts < 3 * MIN && m.place && g.places.get(m.place)?.name;
    g.once(m, n, () => g.happen('checkin', m, { text, ...(place && { place }), ...(n && { n }) }, ts));
  },

  async sos(g, m, d) {
    if (!!m.sos === !!d.on) return g.tell(m.id, { t: 'me', me: g.self(m) });   // asked twice: just confirm it
    if (!d.on) {
      g.calm(m);
      g.happen('safe', m);
      return g.plan();
    }
    m.undo = { mode: m.mode, back: m.back, resume: m.resume, fake: m.fake, got: [], saw: [], next: Date.now() + AGAIN };
    m.sos = Date.now();
    m.fake = null;                                                       // an SOS always shows the real spot
    if (m.mode !== 'precise') {                                          // being found matters more than hiding
      g.blank(m);
      Object.assign(m, { mode: 'precise', back: null, resume: 0 });
    }
    const { go, raw, at } = m.track || {};
    if (go && raw && m.loc) {                                            // on the way friends see a calmer line, and from now on what was really measured
      Object.assign(at, raw);
      Object.assign(m.loc, { lat: +raw.lat.toFixed(6), lon: +raw.lon.toFixed(6) });
    }
    if (d.crash) m.undo.crash = 1;
    if (d.loc) g.locate(m, d.loc, false, true);
    g.save(m);
    g.cast({ t: 'member', m: g.view(m) });
    g.tell(m.id, { t: 'me', me: g.self(m) });
    g.happen('sos', m, d.crash ? { crash: 1 } : {});
    g.inform(m);
    await g.plan();
    g.liven({ type: 'watch', ms: 20 * MIN }, { only: m.id });
  },

  /** An app that is open has put someone's SOS on the screen, or somebody has tapped it there. */
  got(g, m, d) { if (d.drill) g.rang(m.id, g.members.get(d.of), d.drill); else g.got(m.id, g.members.get(d.of), d.saw === true); },

  /** How does an SOS sound on my own phone? In ten seconds, so that there is time to lock it or put it on silent. Nobody else hears of it. */
  trial(g, m) {
    if (m.prefs.trial) return;
    m.prefs.trial = Date.now() + 10e3;
    g.save(m);
    g.tell(m.id, { t: 'trial', due: m.prefs.trial });
    g.ctx.waitUntil(g.plan());
  },

  /** Asked when the SOS screen opens: whom can't it ring? */
  reach(g, m, d, ws) { say(ws, { t: 'reach', list: g.reach(m), soft: g.soft(m) }); },

  /** A test SOS. It rings once on every phone, says that it is a test, shows nobody's position and changes nothing. */
  drill(g, m, d, ws) {
    const ts = Date.now(), mine = g.ctx.getWebSockets(m.id), drill = { ts, got: [] };
    if (mine.some((x) => ts - (x.deserializeAttachment()?.drill?.ts || 0) < MIN)) return say(ws, { t: 'drill', soon: true });
    for (const x of mine) x.serializeAttachment({ ...x.deserializeAttachment(), drill });
    const old = g.ctx.getWebSockets('bg').map((x) => x.deserializeAttachment()).filter((x) => x.v < 3).map((x) => x.mid);
    say(ws, { t: 'drill', ...drill, cant: g.reach(m), old });               // older versions of the app show it, but can't say so
    g.happen('drill', m, { at: ts }, ts);
  },

  /** An emoji for everyone, or for one friend; then only the two of them see it. */
  emoji(g, m, d) {
    const e = emoji(d.e), to = d.to && g.members.get(d.to), n = line(d.n, 24);
    if (!e || (d.to && (!to || to === m))) return;
    g.once(m, n, () => g.happen('emoji', m, { e, ...(to && { to: to.id, toName: to.name }), ...(n && { n }) }, written(d)));
  },

  /** Words for everybody, or only for one of them. */
  chat(g, m, d) {
    const text = line(d.text, 500), to = d.to && g.members.get(d.to), n = line(d.n, 24);
    if (!text || (d.to && (!to || to === m))) return;
    g.once(m, n, () => g.happen('chat', m, { text, ...(to && { to: to.id, toName: to.name }), ...(n && { n }) }, written(d)));
  },

  /** "Keep an eye on me": whoever starts this says that all is well before then, or else their friends are told. */
  guard(g, m, d) {
    const n = line(d.n, 24), { guard } = m.prefs, now = Date.now();
    g.once(m, n, () => {
      if (num(d.min, 5, 720)) {
        const until = written(d) + d.min * MIN, note = line(d.note, 80);
        if (until <= now) return g.tell(m.id, { t: 'done', n });           // written without a signal, and that was longer ago
        m.prefs.guard = { until, ...(note && { note }) };
        g.happen('guard', m, { until, ...(note && { note }), ...(n && { n }) });
      } else if (guard && num(d.more, 5, 120)) {
        m.prefs.guard = { until: Math.max(now, guard.until) + d.more * MIN, ...(guard.note && { note: guard.note }) };
        g.happen('guard', m, { until: m.prefs.guard.until, more: 1, ...(n && { n }) });
      } else if (guard && d.on === false) {
        delete m.prefs.guard;
        g.happen('fine', m, n ? { n } : {});
        if (guard.over) g.alert('fine', m, {});                            // they have been alarmed, so they have to hear this
      } else return g.tell(m.id, { t: 'done', n });
      g.save(m);
      g.retell(m);
    });
    return g.plan();
  },

  /** A link for somebody who isn't in the group. It shows where I am, nothing about anybody else, and stops working by itself. */
  async share(g, m, d, ws) {
    delete m.prefs.share;
    if (num(d.min, 5, 720)) {
      const key = randomKey(18), until = Date.now() + d.min * MIN;
      m.prefs.share = { hash: await sha(key), until };
      say(ws, { t: 'shared', url: `${g.meta.origin}/live#${g.meta.gid}${key}`, until });
    }
    g.save(m);
    g.tell(m.id, { t: 'me', me: g.self(m) });
    return g.plan();
  },

  /** Whose arrivals somebody doesn't want to hear about. */
  mute(g, m, d) {
    if (!g.members.has(d.of) || d.of === m.id) return;
    m.prefs.mutes = (m.prefs.mutes || []).filter((id) => id !== d.of && g.members.has(id));
    if (d.on) m.prefs.mutes.push(d.of);
    g.save(m);
    g.tell(m.id, { t: 'me', me: g.self(m) });
  },

  /** "Tell me if they aren't there by nine", "tell me if they haven't moved for twelve hours". */
  async watch(g, m, d) {
    const of = g.members.get(d.of);
    if (!of || of === m || [...g.watches.values()].filter((w) => w.mid === m.id).length >= MAX_WATCHES) return;
    const w = { id: randomKey(6), mid: m.id, of: of.id, kind: d.kind };
    if (d.kind === 'late') {
      if (!g.places.has(d.place) || !num(d.at, Date.now(), Date.now() + 8 * DAY) || !/^\d\d:\d\d$/.test(d.time)) return;
      Object.assign(w, { place: d.place, at: Math.round(d.at), time: d.time, tz: line(d.tz, 40), days: Array.isArray(d.days) ? [0, 1, 2, 3, 4, 5, 6].filter((x) => d.days.includes(x)) : [] });
    } else if (d.kind === 'still' && [6, 8, 12, 24].includes(d.hours)) {
      if ([...g.watches.values()].some((x) => x.mid === m.id && x.of === of.id && x.kind === 'still')) return;
      Object.assign(w, { hours: d.hours });
    } else return;
    g.watch(w);
    g.happen('watch', m, { to: of.id, toName: of.name, kind: w.kind, ...(w.kind === 'late' ? { place: g.places.get(w.place).name, time: w.time } : { hours: w.hours }) });
    await g.plan();
  },
  async unwatch(g, m, d) {
    const w = g.watches.get(d.id);
    if (!w || (w.mid !== m.id && w.of !== m.id)) return;                 // whoever asked for it takes it back, and whoever it is about can say no
    g.unwatch(w);
    if (w.of === m.id) g.happen('nowatch', m, { to: w.mid, toName: g.members.get(w.mid)?.name });
    await g.plan();
  },

  /** Their phone rings, also on silent, so that it can be found. Not more than once a minute, and only if they let it. */
  buzz(g, m, d, ws) {
    const to = g.members.get(d.to), key = `buzz ${m.id}>${d.to}`, answer = (ok, why = '') => say(ws, { t: 'buzzed', to: to.id, ok, why });
    if (!to || to === m) return;
    if (to.prefs.buzz === false) return answer(false, 'off');
    if (Date.now() - (g.asked.get(key) || 0) < MIN) return answer(false, 'soon');
    g.asked.set(key, Date.now());
    const lines = to.ot && to.line ? g.ctx.getWebSockets('bg:' + to.id).filter((x) => g.lately(x)) : [], open = g.ctx.getWebSockets(to.id).some((s) => s.deserializeAttachment()?.visible);
    if (open) g.tell(to.id, { t: 'buzz', from: m.id });
    const sent = g.alert('buzz', m, {}, to.id);
    answer(!!lines.length || open, lines.some((x) => x.deserializeAttachment()?.v >= 7) ? '' : lines.length ? 'old' : open ? '' : sent ? 'push' : 'silent');
  },

  drives(g, m, d, ws) {
    const of = g.members.get(d.of);
    if (of && (of === m || of.prefs.drive)) say(ws, { t: 'drives', of: of.id, list: g.drives(of) });
  },

  // ───────── live ─────────
  look(g, m, d, ws) {
    g.liven({ type: 'watch', ms: 75000 }, { not: m.id });
    if (ws) say(ws, { t: 'alive', list: [...g.members.values()].map((x) => [x.id, g.alive(x)]).filter(([, at]) => at) });
  },

  /** The refresh button: everybody's phone answers with a fresh position. */
  fix(g, m, d, ws, at) {
    if (Date.now() - (g.asked.get('fix' + m.id) || 0) < 2000) return;
    g.asked.set('fix' + m.id, Date.now());
    ws.serializeAttachment({ ...at, want: { at: Date.now(), of: g.members.has(d.of) ? d.of : null } });   // a phone that is out of reach hears it when it is back
    for (const x of g.members.values()) if (!d.of || x.id === d.of) x.shown = 0;   // whoever asked hears every answer, also "nothing new"
    g.liven({ type: 'fix' }, { only: d.of, not: m.id });
    for (const s of g.ctx.getWebSockets('app')) if (s !== ws && (!d.of || s.deserializeAttachment()?.mid === d.of)) say(s, { t: 'fix' });
  },

  // ───────── joining with four digits ─────────
  async short(g, m, d, ws) { say(ws, { t: 'short', ...(await g.hub().short(g.meta.gid + g.meta.secret)) }); },

  // ───────── the owner, and the virtual spot they can allow ─────────
  async owner(g, m, d, ws) {
    if (typeof d.key === 'string') {
      if (m.owner || d.key !== (await g.hub().ownerKey())) return;
      m.owner = 1;
      g.save(m);
      return g.tell(m.id, { t: 'me', me: g.self(m) });
    }
    if (m.owner) say(ws, { t: 'owner', key: await g.hub().ownerKey() });
  },

  allow(g, m, d) {
    const who = g.members.get(d.id);
    if (!m.owner || !who || who === m) return;
    who.mayfake = d.on ? 1 : 0;
    const was = who.fake;
    if (!d.on) who.fake = null;
    g.save(who);
    if (was && !who.fake) g.cast({ t: 'member', m: g.view(who) });
    g.tell(who.id, { t: 'me', me: g.self(who) });
    g.tell(m.id, { t: 'me', me: g.self(m) });
  },

  /** A pretend position. Everyone sees that it is one; it makes no arrivals and no route. */
  fake(g, m, d) {
    if (d.on === false) m.fake = null;
    else {
      if (!(m.owner || m.mayfake) || m.sos || !num(d.lat, -90, 90) || !num(d.lon, -180, 180)) return;
      m.fake = { lat: +d.lat.toFixed(6), lon: +d.lon.toFixed(6), at: Date.now(), bat: m.loc?.bat ?? null };
    }
    g.blank(m);
    g.save(m);
    g.cast({ t: 'member', m: g.view(m) });
    g.tell(m.id, { t: 'me', me: g.self(m) });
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

  /**
   * Where somebody has been between two moments, by default since yesterday at
   * this time. It goes back as far as they have agreed to, and for others never
   * further than to when they joined. The last point before that and the first
   * one after it come along: they say how long somebody had been there already.
   */
  route(g, m, d, ws) {
    const of = g.members.get(d.of), now = Date.now();
    if (!of) return;
    const days = g.days(of), first = Math.max(now - days * DAY, of === m ? 0 : m.joined);
    const from = Math.max(num(d.from, 1, now) ? d.from : now - DAY, first), to = num(d.to, from, now) ? d.to : now;
    let pts = [], open = true;                                          // open: the last one is the last there is
    if (days && (of === m || of.mode === 'precise')) {
      pts = g.points(of, from, to);
      const next = to < now && g.points(of, to + 1, now, 1)[0], prev = g.sql.exec('SELECT ts, lat, lon, spd, mv FROM route WHERE mid = ? AND ts < ? ORDER BY ts DESC LIMIT 1', of.id, from).toArray()[0];
      if (next) { pts.push(next); open = false; }
      if (prev && prev.ts >= first) pts.unshift(prev);
      else if (prev && pts[0]?.ts > from && dist(prev, pts[0]) <= AROUND) pts.unshift({ ...prev, ts: from, spd: null, mv: null });   // they were there already
      const step = Math.ceil(pts.length / 1500), stay = (a, b) => a && b && b.ts - a.ts >= MIN;
      if (step > 1) pts = pts.filter((p, i) => i % step === 0 || i === pts.length - 1 || stay(pts[i - 1], p) || stay(p, pts[i + 1]));
      pts = pts.map((p) => [p.ts, p.lat, p.lon, p.spd, p.mv]);
    }
    say(ws, { t: 'route', of: of.id, n: line(d.n, 24), from, to, days, off: !days, open, pts });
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
    for (const k of ['asked', 'always', 'vague', 'tuned', 'fcm']) delete m.prefs[k];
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
    g.set('secret', randomCode(10));
    g.cast({ t: 'group', group: g.about() });
  },

  /** A second admin, in case the first one loses their phone. The last one stays. */
  boss(g, m, d) {
    const who = g.members.get(d.id), on = d.on ? 1 : 0;
    if (!m.admin || !who || !!who.admin === !!on || (!on && [...g.members.values()].filter((x) => x.admin).length < 2)) return;
    g.boss(who, on);
  },

  /**
   * A phone is lost: everything of theirs is signed out but the device that
   * says so. `line` is the private link that this device itself reports with;
   * if another one holds it, that ends as well.
   */
  async alone(g, m, d, ws, at) {
    const mine = !!m.ot && m.ot === (await sha(String(d.line || '').split('/').pop()));
    for (const [hash, s] of g.sessions) {
      if (s.mid !== m.id || hash === at.hash) continue;
      g.sessions.delete(hash);
      g.sql.exec('DELETE FROM sessions WHERE hash = ?', hash);
    }
    g.sql.exec('DELETE FROM tickets WHERE mid = ?', m.id);
    for (const s of g.ctx.getWebSockets(m.id)) if (s.deserializeAttachment()?.hash !== at.hash) shut(s, 4001, 'gone');
    if (!mine) {
      for (const s of g.ctx.getWebSockets('bg:' + m.id)) shut(s, 4001, 'gone');
      g.sql.exec('DELETE FROM waiting WHERE mid = ?', m.id);
      Object.assign(m, { ot: null, line: 0, pinged: 0 });
    }
    g.save(m);
    g.cast({ t: 'member', m: g.view(m) });
    g.tell(m.id, { t: 'me', me: g.self(m) });
  },

  async kick(g, m, d) {
    const who = g.members.get(d.id);
    if (!m.admin || !who || who === m) return;
    await g.remove(who, true);
    ACTIONS.recode(g, m);                                                // or the old link would let them straight back in
  },

  async leave(g, m, d) { await g.remove(m, false, d.places === false); },
};
