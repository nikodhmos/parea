// The real server code on a pretend Cloudflare, with a clock that tests can turn.
// Hours pass in milliseconds here, and a line can go dead without either side noticing.
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';

export const MIN = 6e4, HOUR = 36e5, DAY = 864e5;

const wall = Date.now;
let now = Date.parse('2027-02-10T10:00:00Z'), from = 0;
Date.now = () => now + (from && wall() - from);
export const clock = () => Date.now();
/** From here on time also flows by itself, for tests with a browser in them. */
export const flow = () => { from = wall(); };

registerHooks({
  resolve: (what, ctx, next) => (what === 'cloudflare:workers'
    ? { url: 'data:text/javascript,export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }', shortCircuit: true } : next(what, ctx)),
});

// ───────── the parts of the platform the server uses ─────────

const Plain = globalThis.Response;
globalThis.Response = class Response extends Plain {
  constructor(body, init = {}) {
    if (init.status !== 101) { super(body, init); return; }
    super(null, { headers: init.headers });
    Object.defineProperty(this, 'status', { value: 101 });
    this.webSocket = init.webSocket;
  }
};
globalThis.WebSocketRequestResponsePair = class { constructor(ask, answer) { Object.assign(this, { ask, answer }); } };

/** One end of a connection. `dead` cuts it without a word, as mobile networks do. */
class End {
  constructor() { this.heard = []; this.open = true; }
  accept() { }
  serializeAttachment(a) { this.note = structuredClone(a); }
  deserializeAttachment() { return structuredClone(this.note ?? null); }
  send(text) {
    if (!this.open) throw new Error('closed');
    const { other } = this;
    if (this.server) { if (!this.wire.dead) { other.heard.push(text); other.onmessage?.(text); } return undefined; }
    return this.wire.dead ? undefined : this.wire.up(text);
  }
  close(code = 1000) {
    if (!this.open) return undefined;
    this.open = this.other.open = false;
    this.other.closed = code;
    if (!this.server) return this.wire.gone?.(code);
    this.wire.forget?.();
    return undefined;
  }
}
globalThis.WebSocketPair = class {
  constructor() {
    const client = new End(), server = new End(), wire = { dead: false };
    Object.assign(client, { other: server, wire });
    Object.assign(server, { other: client, wire, server: true });
    this[0] = client; this[1] = server;
  }
};

class Ctx {
  constructor(cloud) {
    this.db = new DatabaseSync(':memory:');
    this.sockets = [];
    this.due = null;
    this.rows = { read: 0, written: 0 };
    const cursor = (rows) => ({ toArray: () => rows, one: () => { if (rows.length !== 1) throw new Error(`one(): ${rows.length} rows`); return rows[0]; }, [Symbol.iterator]: () => rows[Symbol.iterator]() });
    this.storage = {
      sql: { exec: (q, ...args) => {
        const total = () => this.db.prepare('SELECT total_changes() AS n').get().n, before = total();
        let c;
        if (!args.length && q.split(';').filter((s) => s.trim()).length > 1) { this.db.exec(q); c = cursor([]); } else c = cursor(this.db.prepare(q).all(...args.map((a) => (a === undefined ? null : a))));
        this.rows.written += c.rowsWritten = total() - before;
        return c;
      } },
      setAlarm: async (at) => { this.due = +at; }, getAlarm: async () => this.due, deleteAlarm: async () => { this.due = null; },
      deleteAll: async () => { for (const { name } of this.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%'").all()) this.db.exec(`DROP TABLE ${name}`); },
    };
    this.cloud = cloud;
  }
  acceptWebSocket(end, tags) {
    end.tags = tags;
    this.sockets.push(end);
    end.wire.up = (text) => {
      if (text === this.auto?.ask) { end.pinged = clock(); if (!end.wire.dead) { end.other.heard.push(this.auto.answer); } return undefined; }   // this does not wake it
      this.touched = clock();
      return this.object.webSocketMessage(end, text);
    };
    end.wire.forget = () => { this.sockets = this.sockets.filter((s) => s !== end); };
    end.wire.gone = (code) => { this.touched = clock(); end.wire.forget(); return this.object.webSocketClose?.(end, code); };
  }
  getWebSockets(tag) { return this.sockets.filter((s) => s.open && (!tag || s.tags.includes(tag))); }
  setWebSocketAutoResponse(p) { this.auto = p; }
  getWebSocketAutoResponseTimestamp(end) { return end.pinged ? new Date(end.pinged) : null; }
  waitUntil(p) { this.cloud.jobs.push(p); }
}

const { Group, Hub, default: worker } = await import('../src/worker.js');

export class Cloud {
  constructor(vars = {}) {
    this.objects = new Map();
    this.jobs = [];
    this.pushes = [];
    this.timers = [];
    const place = (Class) => ({ idFromName: (name) => name, get: (name) => new Proxy({}, { get: (_, k) => async (...args) => { const o = this.object(Class, name); o.ctx.touched = clock(); return o[k](...args); } }) });
    this.env = { GROUPS: place(Group), HUB: place(Hub), MAX_GROUPS: '20', PUSH_TEST_HOST: 'push.test', ...vars };
    this.phones = {};
    this.google = new Map(); this.wakes = [];                             // addresses that Google has given to phones, and what it was asked to wake
    globalThis.fetch = async (url, init) => {
      const token = String(url).match(/^https:\/\/fcm\.googleapis\.com\/fcm\/send\/(.+)$/)?.[1];
      if (token) { const f = this.google.get(token); this.wakes.push({ token, at: clock(), ttl: +init.headers.TTL, urgent: init.headers.Urgency === 'high', body: init.body, key: init.headers.Authorization }); f?.(); return new Plain(null, { status: f ? 201 : 404 }); }
      const p = this.phones[new URL(url).pathname.slice(1)]; this.pushes.push({ to: p.name, at: clock(), ttl: +init.headers.TTL, topic: init.headers.Topic, ...open(p, Buffer.from(init.body)) }); return new Plain(null, { status: 201 }); };
  }

  object(Class, name) {
    const id = `${Class.name}:${name}`;
    let o = this.objects.get(id);
    if (!o) { const ctx = new Ctx(this); o = ctx.object = new Class(ctx, this.env); this.objects.set(id, o); }
    return o;
  }
  group(gid) { return this.objects.get(`Group:${gid}`); }
  sql(gid, q, ...args) { return this.group(gid).ctx.storage.sql.exec(q, ...args).toArray(); }

  /** Durable Objects are put to sleep between messages: only what is on disk and on the sockets survives. */
  sleep(gid) { this.nap(`Group:${gid}`); }
  nap(id) { const { ctx } = this.objects.get(id); ctx.object = new (id.startsWith('Hub') ? Hub : Group)(ctx, this.env); ctx.touched = 0; this.objects.set(id, ctx.object); }
  /** It happens by itself after ten seconds in which nothing came in. */
  doze() { for (const [id, { ctx }] of this.objects) if (ctx.touched && clock() - ctx.touched > 10e3) this.nap(id); }

  async fetch(path, { body, headers = {}, method } = {}) {
    const res = await worker.fetch(new Request(`https://parea.test${path}`, { method: method || (body === undefined ? 'GET' : 'POST'), headers: { ...(body !== undefined && { 'Content-Type': 'application/json' }), ...headers }, ...(body !== undefined && { body: JSON.stringify(body) }) }), this.env);
    if (res.webSocket) return { status: 101, ws: res.webSocket };
    return { status: res.status, headers: res.headers, body: await res.json().catch(() => null) };
  }

  every(ms, f) { const t = { at: clock() + ms, ms, f }; this.timers.push(t); return () => { this.timers = this.timers.filter((x) => x !== t); }; }

  /** Let time pass: alarms and whatever phones do by the clock happen in order. */
  async pass(ms) {
    const end = clock() + ms;
    now = clock();
    if (from) from = wall();
    for (;;) {
      const next = [...this.timers.map((t) => [t.at, async () => { t.at += t.ms; await t.f(); }]),
        ...[...this.objects.values()].filter((o) => o.ctx.due !== null).map((o) => [Math.max(o.ctx.due, now), async () => { o.ctx.due = null; o.ctx.touched = clock(); await o.ctx.object.alarm(); }])].sort((a, b) => a[0] - b[0])[0];
      if (!next || next[0] > end) break;
      now = Math.max(now, next[0]);
      this.doze();
      await next[1]();
      await this.settle();
    }
    now = end;
    this.doze();
  }
  async settle() { while (this.jobs.length) await Promise.allSettled(this.jobs.splice(0)); }
}

/** What a phone maker's push service hands to the browser: decrypted, as the service worker sees it. */
function open(phone, box) {
  const salt = box.subarray(0, 16), theirs = box.subarray(21, 21 + box[20]), body = box.subarray(21 + box[20]);
  const hkdf = (s, k, info, n) => Buffer.from(crypto.hkdfSync('sha256', k, s, info, n));
  const ikm = hkdf(phone.auth, phone.ecdh.computeSecret(theirs), Buffer.concat([Buffer.from('WebPush: info\0'), phone.ecdh.getPublicKey(), theirs]), 32);
  const d = crypto.createDecipheriv('aes-128-gcm', hkdf(salt, ikm, 'Content-Encoding: aes128gcm\0', 16), hkdf(salt, ikm, 'Content-Encoding: nonce\0', 12));
  d.setAuthTag(body.subarray(-16));
  const text = Buffer.concat([d.update(body.subarray(0, -16)), d.final()]);
  return JSON.parse(text.subarray(0, text.lastIndexOf(2)).toString());
}

/** One person: their open app, their Android app in the background, their browser's push address. */
export class Person {
  constructor(cloud, seat) { this.cloud = cloud; this.seat = seat; this.log = []; }
  get id() { return this.seat.mid; }

  async open() {
    const { gid, mid, token } = this.seat, r = await this.cloud.fetch(`/api/live?g=${gid}`, { headers: { Upgrade: 'websocket', 'Sec-WebSocket-Protocol': `parea, ${mid}.${token}` } });
    this.ws = r.ws;
    this.log = [];
    for (const m of this.ws.heard.splice(0)) this.log.push(JSON.parse(m));
    this.ws.onmessage = (m) => { if (m !== 'pong') this.log.push(JSON.parse(m)); };
    this.state = this.log.find((m) => m.t === 'state');
    return this.state;
  }
  async say(t, d = {}) { await this.ws.send(JSON.stringify({ t, ...d })); await this.cloud.settle(); }
  async close() { await this.ws.close(1000); }
  last(t, f = () => true) { return this.log.filter((d) => d.t === t && f(d)).at(-1); }
  get me() { return this.log.map((d) => d.me).filter(Boolean).at(-1); }
  /** How this person currently sees another one. */
  sees(who) {
    let m = null;
    for (const d of this.log) {
      const x = d.t === 'state' ? d.members.find((y) => y.id === who.id) : d.t === 'member' && d.m.id === who.id ? d.m : d.t === 'members' ? d.list.find((y) => y.id === who.id) : null;
      if (x) m = { ...x }; else if (d.t === 'loc' && d.id === who.id && m) Object.assign(m, { loc: d.loc, place: d.place, lost: d.lost ?? null, since: d.since, off: d.off });
    }
    return m;
  }

  /** The private link of the Android app (or of OwnTracks, without `line`). */
  async link(line = true) { await this.say('ot', { on: true, line }); this.url = this.last('ot').url.replace(/^https:\/\/[^/]+/, ''); return this.url; }
  report(body, headers) { return this.cloud.fetch(this.url, { body, headers }); }

  /** The Android app's open line. `rung` is every SOS that arrived on it. */
  async listen(v = 3) {
    const r = await this.cloud.fetch(this.url, { headers: { Upgrade: 'websocket', 'X-Parea': String(v) } });
    if (!r.ws) return r;
    this.line = r.ws;
    this.rung ??= [];
    const hear = (m) => { if (m === 'pong') return; const d = JSON.parse(m); (this.heard ??= []).push(d); if (d.type === 'sos') { this.rung.push({ at: clock(), ...d }); this.onsos?.(d); } };
    for (const m of this.line.heard.splice(0)) hear(m);
    this.line.onmessage = hear;
    return r;
  }

  /** Alerts in the browser or on an iPhone's home screen. */
  async subscribe(name = this.seat.name || this.id) {
    const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
    const key = this.id;
    this.cloud.phones[key] = { name, ecdh, auth: crypto.randomBytes(16) };
    await this.say('push', { sub: { endpoint: `https://push.test/${key}`, keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: this.cloud.phones[key].auth.toString('base64url') } } });
  }
  get pushed() { return this.cloud.pushes.filter((p) => p.to === (this.seat.name || this.id)); }
}

export const at = (lat, lon, o = {}) => ({ lat, lon, acc: 10, ts: clock(), ...o });

/** Somebody with the app open goes from one spot to another, with a position every second as phones send them. Nobody jumps. */
export async function stroll(cloud, p, [la, lo], [lb, lm], kmh = 5) {
  const m = Math.hypot((lb - la) * 110540, (lm - lo) * 111320 * Math.cos(la * Math.PI / 180)), v = kmh / 3.6, n = Math.max(1, Math.round(m / v));
  for (let i = 1; i <= n; i++) { await cloud.pass(1000); await p.say('loc', at(la + (lb - la) * i / n, lo + (lm - lo) * i / n, { spd: v, acc: 6 })); }
}

/** A group with these people in it, all with the app open. */
export async function crew(cloud, ...names) {
  const out = [];
  let code;
  for (const name of names) {
    const r = await cloud.fetch(out.length ? '/api/join' : '/api/groups', { body: out.length ? { code, name, lang: 'el' } : { group: 'Παρέα', name, lang: 'el', seat: cloud.first } });
    const p = new Person(cloud, { ...r.body, name });
    cloud.first ??= { ...r.body };                                         // a second group can only be opened by somebody who is in one
    code ??= (await p.open()).group.code;
    if (!p.state) await p.open();
    out.push(p);
  }
  return out;
}
