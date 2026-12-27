// Who gets in, what others can find out, and what is really deleted.
// Runs the real server (workerd) on this computer: npm test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';

const MIN = 6e4, HOUR = 36e5, DAY = 864e5;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const files = ['src/worker.js', 'src/group.js', 'src/hub.js', 'src/push.js', 'src/util.js', 'src/words.js', 'public/geo.js', 'public/version.js', 'public/web.js', 'public/steady.js'];
const disk = mkdtempSync(join(tmpdir(), 'parea-'));
const server = {
  modules: files.map((path) => ({ type: 'ESModule', path })), modulesRoot: '.', compatibilityDate: '2026-09-01', resourcePersistencePath: disk,
  durableObjects: { GROUPS: { className: 'Group', useSQLite: true, unsafeUniqueKey: 'groups' }, HUB: { className: 'Hub', useSQLite: true } },
  serviceBindings: { ASSETS: () => new Response('{}') }, bindings: { MAX_GROUPS: '500' },
};
let mf, base;

const start = async () => { mf = new Miniflare(convertV4MiniflareOptions(server)); base = String(await mf.ready).replace(/\/$/, ''); };
const restart = async () => { await mf.dispose(); await start(); };
before(start);
after(async () => { await mf.dispose(); rmSync(disk, { recursive: true, force: true }); });

const send = async (path, body, headers = {}) => {
  const r = await fetch(base + path, body === undefined ? { headers } : { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json().catch(() => null) };
};

/** One person's open app: remembers every message the server sent it. */
class Phone {
  constructor(seat) { this.seat = seat; this.log = []; }
  open(protocol = `${this.seat.mid}.${this.seat.token}`, gid = this.seat.gid) {
    return new Promise((done) => {
      this.ws = new WebSocket(`${base.replace('http', 'ws')}/api/live?g=${gid}`, ['parea', protocol]);
      this.ws.onmessage = (e) => { const d = JSON.parse(e.data); this.log.push(d); if (d.t === 'state') done((this.state = d)); };
      this.ws.onclose = (e) => { this.closed = e.code; done(null); };
      this.ws.onerror = () => done(null);
    });
  }
  async say(t, d = {}) { this.ws.send(JSON.stringify({ t, ...d })); await wait(60); }
  last(t, f = () => true) { return this.log.filter((d) => d.t === t && f(d)).at(-1); }
  sees(who) { return this.log.filter((d) => (d.t === 'member' && d.m.id === who.seat.mid) || (d.t === 'loc' && d.id === who.seat.mid)).map((d) => d.m || d).at(-1); }
  /** Everything this phone was ever told, as text: for "this never left the server". */
  get heard() { return JSON.stringify(this.log); }
}

let known;
async function crew(...names) {
  const first = (await send('/api/groups', { group: 'Test', name: names[0], seat: known })).body, a = new Phone(first);
  known ??= first;                                                         // from then on a new group takes somebody who is in one
  await a.open();
  const out = [a];
  for (const name of names.slice(1)) { const p = new Phone((await send('/api/join', { code: a.state.group.code, name })).body); await p.open(); out.push(p); }
  await wait(60);
  return out;
}
const room = async (p) => { const ns = await mf.getDurableObjectNamespace('GROUPS'); return ns.get(ns.idFromName(p.seat.gid)); };
/** What is on the server's disk for this group, read from the database file itself. */
async function stored(p) {
  const ns = await mf.getDurableObjectNamespace('GROUPS'), db = new DatabaseSync(join(disk, 'do', 'groups', `${ns.idFromName(p.seat.gid)}.sqlite`), { readOnly: true }), out = {};
  for (const { name } of db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite%'").all()) out[name] = db.prepare(`SELECT * FROM ${name}`).all();
  db.close();
  return out;
}
const at = (lat, lon, o = {}) => ({ lat, lon, acc: 12, ts: Date.now(), ...o });
const link = async (p, o = {}) => { await p.say('ot', { on: true, ...o }); return p.last('ot').url.replace(/^https?:\/\/[^/]+/, ''); };
const report = (lat, lon, o = {}) => ({ _type: 'location', lat, lon, acc: 15, tst: Date.now() / 1000, ...o });

// ───────────── 6. every request and every connection is checked ─────────────

test('6. only members connect: wrong key, someone else\'s name, another group, no key at all', async () => {
  const [a, b] = await crew('A', 'B'), [other] = await crew('Stranger');
  for (const [why, protocol, gid] of [
    ['made-up key', `${a.seat.mid}.nonsense`, a.seat.gid],
    ['own key with another member\'s id', `${a.seat.mid}.${b.seat.token}`, a.seat.gid],
    ['a member of another group', `${other.seat.mid}.${other.seat.token}`, a.seat.gid],
    ['no key', 'x', a.seat.gid],
  ]) {
    const x = new Phone(a.seat);
    await x.open(protocol, gid);
    assert.equal(x.closed, 4001, why);
    assert.equal(x.log.length, 0, `${why}: must not be told anything`);
  }
});

test('6. background link: a made-up, an old and a switched-off one are refused', async () => {
  const [a, b] = await crew('A', 'B');
  const old = await link(b);
  assert.equal((await send(old, report(39.36, 22.94))).status, 200);
  const now = await link(b);
  assert.equal((await send(old, report(10, 10))).status, 404, 'replaced link');
  assert.equal((await send(`${now.slice(0, -5)}aaaaa`, report(10, 10))).status, 404, 'made-up link');
  assert.equal((await send(now.replace(b.seat.gid, 'ZZZZZZ'), report(10, 10))).status, 404, 'link used on another group');
  await b.say('ot', { on: false });
  assert.equal((await send(now, report(10, 10))).status, 404, 'switched off');
  assert.equal(a.sees(b).loc.lat, 39.36);
});

test('6. an open background line stops counting the moment its link is replaced', async () => {
  const [a, b] = await crew('A', 'B');
  const line = new WebSocket(base.replace('http', 'ws') + (await link(b, { line: true })));
  await new Promise((r) => { line.onopen = r; });
  line.send(JSON.stringify(report(39.36, 22.94))); await wait(80);
  assert.equal(a.sees(b).loc.lat, 39.36);
  await link(b, { line: true });
  try { line.send(JSON.stringify(report(11.11, 11.11))); } catch { /* already closed */ }
  await wait(120);
  assert.ok(!a.heard.includes('11.11'));
});

test('6. other websites cannot use the API, and reading needs an invite', async () => {
  const [a] = await crew('A');
  assert.equal((await send('/api/join', { code: a.state.group.code, name: 'x' }, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await send(`/api/live?g=${a.seat.gid}`)).status, 426);
  assert.equal((await send(`/api/groups/${a.seat.gid}`)).status, 404);
});

// ───────────── 7. invites ─────────────

test('7. invite codes are random and never repeat', async () => {
  const seen = new Set(), letters = new Set();
  for (let i = 0; i < 40; i++) { const [a] = await crew('A'); const c = a.state.group.code; assert.match(c, /^[2-9A-HJKMNP-TV-Z]{16}$/); seen.add(c); for (const x of c) letters.add(x); a.ws.close(); }
  assert.equal(seen.size, 40);
  assert.ok(letters.size >= 28, `640 letters should use nearly all 30, used ${letters.size}`);
});

test('7. somebody tries wrong codes, by the hundred and from everywhere: the right one still opens', async () => {
  const [a] = await crew('A'), code = a.state.group.code, wrong = (i) => code.slice(0, 6) + '23456789AB'[i % 10] + 'ZZZZZZZZZ', from = (ip) => ({ 'CF-Connecting-IP': ip });
  for (let i = 0; i < 20; i++) assert.equal((await send(`/api/invite/${wrong(i)}`, undefined, from('203.0.113.7'))).status, 404);
  assert.equal((await send(`/api/invite/${wrong(1)}`, undefined, from('203.0.113.7'))).status, 429);
  assert.equal((await send(`/api/invite/${wrong(1)}`, undefined, from('203.0.113.8'))).status, 404, 'who else mistypes it is told so');
  for (let i = 0; i < 120; i++) await send(`/api/invite/${wrong(i)}`, undefined, from(`198.51.100.${i}`));
  assert.equal((await send('/api/join', { code, name: 'x' }, from('192.0.2.1'))).status, 200);
  assert.equal((await send(`/api/invite/${code}`, undefined, from('203.0.113.7'))).status, 200, 'even from the address that was locked out');
  await restart();
  assert.equal((await send(`/api/invite/${wrong(2)}`, undefined, from('203.0.113.7'))).status, 429, 'the count is on disk');
  assert.equal((await stored(a)).misses.filter((x) => x.who).length, (await stored(a)).misses.length);
  assert.ok(!JSON.stringify((await stored(a)).misses).includes('203.0.113'), 'and nobody\'s address is');
  for (const [i, n] of [['2001:db8:1:2:aaaa::1', 404], ['2001:db8:1:2:bbbb::7', 404]]) assert.equal((await send(`/api/invite/${wrong(3)}`, undefined, from(i))).status, n);
  assert.equal(new Set((await stored(a)).misses.slice(-2).map((x) => x.who)).size, 1, 'one home with IPv6 counts once, however many addresses it has');
});

test('7. links to groups from before, with their shorter code, go on working', async () => {
  const [a] = await crew('A'), r = await room(a);
  await a.say('recode');
  const { gid } = a.seat, ns = await mf.getDurableObjectNamespace('GROUPS');
  assert.equal(a.last('group').group.code.length, 16);
  assert.ok(r && ns);
  assert.equal((await send(`/api/invite/${gid}ABCDEF`)).status, 404, 'twelve letters are looked at as well');
  assert.equal((await send(`/api/invite/${gid}ABCDEFGH`)).body.error, 'badcode', 'and nothing in between');
});

test('7. "new link" cancels the old one at once, and its four digits with it', async () => {
  const [a, b] = await crew('A', 'B'), old = a.state.group.code;
  await a.say('short');
  const four = a.last('short').code;
  assert.match(four, /^\d{4}$/);
  assert.equal((await send(`/api/code/${four}`)).body.code, old);
  await b.say('recode'); assert.equal(a.last('group'), undefined, 'only the admin can');
  await a.say('recode');
  assert.notEqual(a.last('group').group.code, old);
  assert.equal((await send(`/api/invite/${old}`)).status, 404);
  assert.equal((await send('/api/join', { code: old, name: 'x' })).status, 404);
  assert.equal((await send(`/api/code/${four}`)).body.error, 'badcode');
  assert.equal((await send(`/api/invite/${a.last('group').group.code}`)).status, 200);
});

test('7. four digits: a few wrong tries and that address is locked out', async () => {
  const codes = [];
  for (let i = 0; i < 12; i++) codes.push((await send(`/api/code/${String(i * 7).padStart(4, '0')}`, undefined, { 'CF-Connecting-IP': '203.0.113.7' })).status);
  assert.ok(codes.filter((s) => s === 404).length <= 9, codes.join());
  assert.equal(codes.at(-1), 429);
});

// ───────────── 8. removing someone ─────────────

test('8. only the admin removes people, and never themselves by mistake', async () => {
  const [a, b, c] = await crew('A', 'B', 'C');
  await b.say('kick', { id: c.seat.mid });
  assert.equal(c.closed, undefined);
  await a.say('kick', { id: a.seat.mid });
  assert.equal(a.closed, undefined);
});

test('8. a removed person loses everything at once and cannot come back with the old link', async () => {
  const [a, b] = await crew('A', 'B'), code = a.state.group.code, phone = await link(b);
  await b.say('ticket'); const ticket = b.last('ticket').ticket;
  await a.say('kick', { id: b.seat.mid }); await wait(80);
  const before = b.log.length;
  await a.say('loc', at(12.34, 56.78));
  assert.equal(b.last('out').kicked, true);
  assert.equal(b.log.length, before, 'hears nothing after that');
  const again = new Phone(b.seat); await again.open(); assert.equal(again.closed, 4001, 'their key');
  assert.equal((await send(phone, report(1, 1))).status, 404, 'their background link');
  assert.equal((await send('/api/claim', { ticket })).status, 404, 'their link for another device');
  assert.equal((await send('/api/join', { code, name: 'B again' })).status, 404, 'the invite they still have');
  assert.equal((await send('/api/join', { code: a.last('group').group.code, name: 'D' })).status, 200, 'the new invite works');
});

// ───────────── 9. "rough" and "paused" ─────────────

const EXACT = [39.362213, 22.951137];

test('9. rough: the exact spot is never sent to anyone, from any source', async () => {
  const [a, b] = await crew('A', 'B'), phone = await link(b);
  await b.say('mode', { mode: 'approx' });
  await b.say('loc', at(...EXACT));
  await send(phone, report(...EXACT));
  await a.say('route', { of: b.seat.mid });
  const late = new Phone(a.seat); await late.open();
  assert.equal(a.sees(b).loc.acc, 1000);
  assert.equal(a.last('route').pts.length, 0);
  for (const p of [a, late]) assert.ok(!/39\.3622|22\.9511/.test(p.heard));
  assert.ok(!/39\.3622|22\.9511/.test(JSON.stringify(await stored(a))), 'and is not stored either');
});

test('9. switching to rough blurs what was already there and hides the route', async () => {
  const [a, b] = await crew('A', 'B');
  await b.say('loc', at(...EXACT));
  await b.say('mode', { mode: 'approx' });
  await a.say('route', { of: b.seat.mid });
  const late = new Phone(a.seat); await late.open();
  assert.ok(!/39\.3622|22\.9511/.test(late.heard));
  assert.equal(a.last('route').pts.length, 0);
});

test('9. paused: no position, no route, and nothing that arrives meanwhile is kept', async () => {
  const [a, b] = await crew('A', 'B'), phone = await link(b);
  await b.say('loc', at(...EXACT));
  await b.say('mode', { mode: 'paused' });
  assert.equal(a.sees(b).loc, null);
  await b.say('loc', at(39.111111, 22.111111)); await send(phone, report(39.111111, 22.111111));
  await a.say('route', { of: b.seat.mid });
  const late = new Phone(a.seat); await late.open();
  assert.equal(late.state.members.find((m) => m.id === b.seat.mid).loc, null);
  assert.equal(a.last('route').pts.length, 0);
  assert.ok(!a.heard.includes('39.111111'));
  assert.ok(!JSON.stringify(await stored(a)).includes('39.111111'));
});

test('9. an SOS shows the exact spot, and afterwards they are hidden again as before', async () => {
  const [a, b, c] = await crew('A', 'B', 'C');
  await b.say('mode', { mode: 'paused' }); await c.say('mode', { mode: 'approx' });
  for (const p of [b, c]) {
    await p.say('sos', { on: true, loc: at(...EXACT) });
    assert.equal(a.sees(p).loc.lat, EXACT[0]); assert.equal(a.sees(p).mode, 'precise');
    await p.say('sos', { on: false });
  }
  assert.equal(a.sees(b).mode, 'paused'); assert.equal(a.sees(b).loc, null);
  assert.equal(a.sees(c).mode, 'approx'); assert.equal(a.sees(c).loc.acc, 1000);
});

test('9. a position set by hand is always told apart, and an SOS replaces it with the real one', async () => {
  const [a, b] = await crew('A', 'B');
  await b.say('fake', { lat: 40, lon: 23 });
  assert.notEqual(a.sees(b)?.fake, true, 'not without permission');
  const hubs = await mf.getDurableObjectNamespace('HUB');
  await a.say('owner', { key: await hubs.get(hubs.idFromName('hub')).ownerKey() }); await a.say('allow', { id: b.seat.mid, on: true });
  await b.say('fake', { lat: 40, lon: 23 });
  assert.equal(a.sees(b).fake, true); assert.equal(a.sees(b).loc.lat, 40);
  await b.say('loc', at(...EXACT)); assert.ok(!a.heard.includes(String(EXACT[0])), 'the real one stays on the phone\'s side');
  await b.say('sos', { on: true, loc: at(...EXACT) });
  assert.equal(a.sees(b).fake, false); assert.equal(a.sees(b).loc.lat, EXACT[0]);
  await b.say('sos', { on: false }); assert.equal(a.sees(b).fake, true);
});

test('9. that right belongs to whoever started the first group in use, not a group that was tried once and left', async () => {
  const was = server.resourcePersistencePath, fresh = mkdtempSync(join(tmpdir(), 'parea-')), before = known;
  await mf.dispose(); server.resourcePersistencePath = fresh; await start();
  try {
    await send('/api/groups', { group: 'Tried', name: 'N' });                // one person, who never came back
    const boss = new Phone((await send('/api/groups', { group: 'Ours', name: 'N' })).body);
    await (await room(boss)).set('crowned', 1);                              // version 2.0 has already told this group "no"
    const { me, group } = await boss.open();
    assert.deepEqual([me.owner, me.mayfake], [true, true], 'the button is nowhere to be found');
    const friend = new Phone((await send('/api/join', { code: group.code, name: 'F' })).body);
    assert.deepEqual([(await friend.open()).me.owner, friend.state.me.mayfake], [false, false]);
    known = boss.seat;
    const [stranger] = await crew('S', 'T');
    assert.equal(stranger.state.me.mayfake, false);
    await stranger.say('fake', { lat: 40, lon: 23 });
    assert.notEqual(stranger.sees(stranger)?.fake, true);
  } finally { known = before; await mf.dispose(); server.resourcePersistencePath = was; await start(); rmSync(fresh, { recursive: true, force: true }); }
});

test('9. or to the one person that OWNER names, also if they did not start the group', async () => {
  const was = server.resourcePersistencePath, fresh = mkdtempSync(join(tmpdir(), 'parea-'));
  await mf.dispose(); server.resourcePersistencePath = fresh; await start();
  try {
    const [boss, me, friend] = await crew('Boss', 'Me', 'Friend');           // the boss has had the right from the first moment
    assert.equal(boss.state.me.mayfake, true);
    await boss.say('fake', { lat: 40, lon: 23 });
    await mf.dispose(); server.bindings.OWNER = `${me.seat.gid}.${me.seat.mid}`; await start();
    assert.deepEqual([(await me.open()).me.owner, me.state.me.mayfake], [true, true]);
    assert.deepEqual([(await boss.open()).me.owner, boss.state.me.mayfake, boss.state.me.fake], [false, false, false], 'and to nobody else');
    assert.equal((await friend.open()).me.mayfake, false);
    await me.say('owner');
    const { key } = me.last('owner'), other = new Phone((await send('/api/groups', { group: 'Another', name: 'Me', seat: me.seat })).body);
    assert.equal((await other.open()).me.mayfake, false);
    await other.say('owner', { key });
    assert.equal(other.last('me').me.mayfake, true, 'in their other groups the key proves it, as before');
  } finally { await mf.dispose(); delete server.bindings.OWNER; server.resourcePersistencePath = was; await start(); rmSync(fresh, { recursive: true, force: true }); }
});

// ───────────── 10. deletion ─────────────

test('10. routes go after 24 hours, the news after 7 days', async () => {
  const [a, b] = await crew('A', 'B'), g = await room(a);
  await b.say('loc', at(39.30, 22.90, { ts: Date.now() - 20 * HOUR }));
  await b.say('loc', at(39.40, 22.90, { ts: Date.now() - 1 * HOUR }));
  await b.say('checkin', { text: 'hello' });
  assert.deepEqual((await stored(a)).route.map((r) => r.lat), [39.3, 39.4]);
  await g.sweep(Date.now() + 5 * HOUR);
  assert.deepEqual((await stored(a)).route.map((r) => r.lat), [39.4], 'only the point older than 24 hours is gone');
  await g.sweep(Date.now() + 24 * HOUR);
  assert.equal((await stored(a)).route.length, 0);
  assert.ok((await stored(a)).events.some((e) => e.type === 'checkin'));
  await g.sweep(Date.now() + 7 * DAY + 1000);
  assert.equal((await stored(a)).events.length, 0);
});

test('10. the clean-up is booked for when the oldest point is due, at most ten minutes late', async () => {
  const [a, b] = await crew('A', 'B'), g = await room(a);
  await b.say('loc', at(39.30, 22.90, { ts: Date.now() - 22 * HOUR }));
  const due = (await g.plan()) - Date.now();
  assert.ok(Math.abs(due - 2 * HOUR) < MIN, `${due / HOUR} hours`);
  await b.say('loc', at(39.31, 22.90, { ts: Date.now() - DAY + 2000 }));
  assert.ok((await g.plan()) - Date.now() <= 10 * MIN + 1000);
});

test('10. leaving deletes every trace: position, route, news, places, alerts on their way', async () => {
  const [a, b] = await crew('A', 'Μαρία'), g = await room(a);
  await a.say('place', { name: 'Στέκι', icon: 'bar', lat: 39.5, lon: 22.8, r: 150 });
  await b.say('place', { name: 'Σπίτι Μαρίας', icon: 'home', lat: EXACT[0], lon: EXACT[1], r: 150 });
  await b.say('loc', at(...EXACT)); await b.say('checkin', { text: 'μυστικό' }); await b.say('ticket');
  await a.say('emoji', { e: '❤️', to: b.seat.mid });
  await a.say('ot', { on: true, line: true }); await a.say('seen', { on: false }); await b.say('checkin', { text: 'μυστικό 2' });   // waits for A's phone
  assert.ok(JSON.stringify(await stored(a)).includes('Μαρία'));
  await b.say('leave'); await wait(80);
  const left = JSON.stringify(await stored(a));
  for (const trace of [b.seat.mid, 'Μαρία', 'Σπίτι Μαρίας', 'μυστικό', '39.3622']) assert.ok(!left.includes(trace), `still there: ${trace}`);
  assert.ok(left.includes('Στέκι'), 'what others added stays');
  const late = new Phone(a.seat); await late.open();
  assert.ok(!late.heard.includes('Μαρία'));
});

test('10. they may leave their places behind, without their name on them', async () => {
  const [a, b] = await crew('A', 'B');
  await b.say('place', { name: 'Σχολή', icon: 'school', lat: 39.36, lon: 22.92, r: 150 });
  await b.say('leave', { places: false }); await wait(60);
  const d = await stored(a);
  assert.equal(d.places[0].name, 'Σχολή'); assert.equal(d.places[0].mid, null);
});

test('10. when the last one leaves, nothing remains', async () => {
  const [a] = await crew('A'), g = await room(a);
  await a.say('loc', at(...EXACT)); await a.say('leave'); await wait(100);
  assert.deepEqual(await stored(a), {});
});
