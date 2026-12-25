// The history: how long it is kept, who sees how much of it, and that a stay keeps its length.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, stroll, clock, MIN, HOUR, DAY } from './cloud.mjs';
import { segments, dist } from '../public/geo.js';

const HOME = [39.36, 22.94], WORK = [39.366, 22.948], CAFE = [39.3555, 22.9445];
const near = (a, b, slack, why) => assert.ok(Math.abs(a - b) <= slack, `${why}: ${(a / MIN).toFixed(1)} instead of ${(b / MIN).toFixed(1)} minutes`);

/** Still here: a position every ten minutes, as a phone in a drawer sends them. */
async function sit(cloud, p, spot, ms) { for (let t = 0; t < ms; t += 10 * MIN) { await p.say('loc', at(...spot)); await cloud.pass(10 * MIN); } await p.say('loc', at(...spot)); }
/** What `who` is shown of `of`, as stops and trips. */
async function story(who, of, from, to) { await who.say('route', { of: of.id, from, to }); const r = who.last('route'); return { ...r, list: segments(r.pts, r.open ? clock() : r.pts.at(-1)?.[0]) }; }

/** Nikos: two nights and days between home, work and a café, while Anna is in the group. */
async function week(cloud, p, days) {
  const log = [];
  for (let d = 0; d < days; d++) {
    const a = clock(); await sit(cloud, p, HOME, 9 * HOUR); await stroll(cloud, p, HOME, WORK, 6); log.push(['home', a, clock()]);
    const b = clock(); await sit(cloud, p, WORK, 8 * HOUR); await stroll(cloud, p, WORK, CAFE, 6); log.push(['work', b, clock()]);
    const c = clock(); await sit(cloud, p, CAFE, 5 * HOUR); await stroll(cloud, p, CAFE, HOME, 6); log.push(['café', c, clock()]);
  }
  return log;
}

test('one day is kept, and five only for whoever has agreed to it', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  assert.equal(nikos.state.me.prefs.days, 0, 'not asked yet');
  assert.equal(anna.sees(nikos).days, 1, 'so it is one day');
  await week(cloud, nikos, 2);
  const oldest = () => cloud.sql(nikos.seat.gid, 'SELECT MIN(ts) AS t FROM route WHERE mid = ?', nikos.id)[0].t;
  assert.ok(clock() - oldest() <= DAY + 11 * MIN, `kept for ${((clock() - oldest()) / HOUR).toFixed(1)} hours`);

  await nikos.say('me', { prefs: { days: 5 } });
  assert.equal(nikos.me.prefs.days, 5);
  assert.equal(anna.sees(nikos).days, 5, 'friends know how far back they may look');
  await week(cloud, nikos, 6);
  assert.ok(clock() - oldest() <= 5 * DAY + 11 * MIN && clock() - oldest() > 4.5 * DAY, `kept for ${((clock() - oldest()) / DAY).toFixed(2)} days`);
  assert.ok((await story(anna, nikos, clock() - 4.5 * DAY, clock() - 4 * DAY)).list.length > 0, 'four days ago can be seen');

  await nikos.say('me', { prefs: { days: 1 } });
  assert.ok(clock() - oldest() <= DAY + MIN, 'and with one day the rest is gone at once');
  await nikos.say('me', { prefs: { days: 400 } });
  assert.equal(nikos.me.prefs.days, 1, 'nothing else can be chosen');
  await nikos.say('me', { prefs: { route: false } });
  assert.equal(cloud.sql(nikos.seat.gid, 'SELECT COUNT(*) AS n FROM route WHERE mid = ?', nikos.id)[0].n, 0);
  assert.equal(anna.sees(nikos).days, 0);
});

test('whoever joins has read that it is five days; an older app that says nothing about it gets one', async () => {
  const cloud = new Cloud(), [anna] = await crew(cloud, 'Άννα'), { code } = anna.state.group;
  for (const [days, want] of [[5, 5], [undefined, 0], [30, 0], ['5', 0]]) {
    const { body } = await cloud.fetch('/api/join', { body: { code, name: `Χ${days}`, lang: 'el', days } });
    assert.equal(cloud.group(body.gid).members.get(body.mid).prefs.days || 0, want, `days: ${days}`);
  }
  const { body } = await cloud.fetch('/api/groups', { body: { group: 'Νέα', name: 'Εύα', lang: 'el', days: 5, seat: anna.seat } });
  assert.equal(cloud.group(body.gid).members.get(body.mid).prefs.days, 5, 'also for whoever starts a group');
});

test('nobody sees where others were before they joined', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await sit(cloud, nikos, HOME, 3 * HOUR); await stroll(cloud, nikos, HOME, CAFE); await sit(cloud, nikos, CAFE, HOUR);
  const { code } = anna.state.group, { body } = await cloud.fetch('/api/join', { body: { code, name: 'Εύα', lang: 'el' } });
  const { Person } = await import('./cloud.mjs'), eva = new Person(cloud, { ...body, name: 'Εύα' }), joined = clock();
  await eva.open();
  await sit(cloud, nikos, CAFE, HOUR);
  const seen = await story(eva, nikos), all = await story(anna, nikos);
  assert.equal(all.list.filter((s) => s.kind === 'stop').length, 2, 'Anna sees both stops');
  assert.ok(seen.pts.every(([ts]) => ts >= joined), 'a point from before they joined');
  assert.ok(seen.pts.every(([, lat, lon]) => dist({ lat, lon }, { lat: HOME[0], lon: HOME[1] }) > 200), 'the home from before they joined');
  assert.equal(seen.list.length, 1);
  near(seen.list[0].end - seen.list[0].start, HOUR, 2 * MIN, 'at the café since they joined');
  await eva.say('route', { of: nikos.id, from: joined - DAY, to: joined - MIN });
  assert.equal(eva.last('route').pts.filter(([ts]) => ts < joined).length, 0, 'asking for it doesn\'t help');
});

test('a stay keeps its length over midnight, and when it began before what is kept', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.say('me', { prefs: { days: 5 } });
  await sit(cloud, nikos, CAFE, 2 * HOUR); await stroll(cloud, nikos, CAFE, HOME);
  const came = clock(); await sit(cloud, nikos, HOME, 40 * HOUR); const left = clock();
  await stroll(cloud, nikos, HOME, WORK); await sit(cloud, nikos, WORK, HOUR);
  const noon = came + 18 * HOUR, day = await story(anna, nikos, noon, noon + 12 * HOUR), [s] = day.list;   // nothing has happened in these hours
  assert.equal(day.list.length, 1, JSON.stringify(day.list));
  near(s.start, came, 2 * MIN, 'came'); near(s.end, left, 11 * MIN, 'left');

  await nikos.say('me', { prefs: { days: 1 } });
  const one = await story(anna, nikos);
  assert.deepEqual(one.list.map((x) => x.kind), ['stop', 'trip', 'stop']);
  assert.ok(one.pts[0][0] >= clock() - DAY - 1000, 'older than a day');
  near(one.list[0].start, clock() - DAY, 2 * MIN, 'at home when the day begins');
  await sit(cloud, nikos, WORK, 3 * DAY);
  const long = await story(anna, nikos);
  assert.equal(long.list.length, 1);
  near(long.list[0].end - long.list[0].start, DAY, 12 * MIN, 'three days at work, and one of them can be seen');
  assert.ok(cloud.sql(nikos.seat.gid, 'SELECT MIN(ts) AS t FROM route')[0].t >= clock() - DAY - 11 * MIN, 'and nothing older is on the disk');
});

test('paused, rough or without a history: nobody else sees a route', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await sit(cloud, nikos, HOME, HOUR); await stroll(cloud, nikos, HOME, CAFE); await sit(cloud, nikos, CAFE, HOUR);
  assert.equal((await story(anna, nikos)).list.length, 3);
  for (const mode of ['paused', 'approx']) {
    await nikos.say('mode', { mode });
    assert.deepEqual((await story(anna, nikos)).pts, [], mode);
    assert.ok((await story(nikos, nikos)).list.length >= 3, 'they still see their own');
    await nikos.say('mode', { mode: 'precise' });
  }
  await nikos.say('me', { prefs: { route: false } });
  const none = await story(anna, nikos);
  assert.deepEqual([none.pts, none.off], [[], true]);
});

test('a long day on the road is thinned out, but no stop gets lost', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), start = clock();
  const spot = (i) => [HOME[0] + 0.02 * i, HOME[1]];
  for (let i = 0; i < 8; i++) { await sit(cloud, nikos, spot(i), 20 * MIN); await stroll(cloud, nikos, spot(i), spot(i + 1), 8); }
  await sit(cloud, nikos, spot(8), 20 * MIN);
  const { list, pts } = await story(anna, nikos, start), stored = cloud.sql(nikos.seat.gid, 'SELECT COUNT(*) AS n FROM route')[0].n;
  assert.ok(stored > 600, `only ${stored} points`);
  assert.ok(pts.length <= 1600);
  assert.equal(list.filter((s) => s.kind === 'stop').length, 9);
  for (const s of list.filter((x) => x.kind === 'stop')) near(s.end - s.start, 20 * MIN, 3 * MIN, 'a stop');
});

test('what a phone kept while it was offline fills in the way, also when it comes after the news', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.listen();
  const say = (lat, lon, ts, vel, acc = 8) => ({ _type: 'location', lat, lon, acc, tst: ts / 1000, vel });
  for (let i = 0; i < 6; i++) { await nikos.report(say(...HOME, clock(), 0)); await cloud.pass(MIN); }
  const queue = [], left = clock(), steps = 900;                           // no signal from here on
  for (let i = 1; i <= steps; i++) queue.push(say(HOME[0] + (WORK[0] - HOME[0]) * i / steps, HOME[1] + (WORK[1] - HOME[1]) * i / steps, left + i * 1000, 3.9));
  for (let i = 1; i <= 40; i++) queue.push(say(WORK[0] + (i % 9 === 4 ? 0.0025 : 0), WORK[1], left + (steps + i * 30) * 1000, i % 9 === 4 ? null : 0, i % 9 === 4 ? 60 : 12));   // and there wifi has its own ideas
  await cloud.pass((steps + 1300) * 1000);
  await nikos.report(say(...WORK, clock(), 0));                            // the newest one first
  for (let i = 0; i < queue.length; i += 200) await nikos.report(queue.slice(i, i + 200));
  await cloud.pass(5 * MIN); await nikos.report(say(...WORK, clock(), 0));
  const { list } = await story(anna, nikos);
  assert.deepEqual(list.map((s) => s.kind), ['stop', 'trip', 'stop'], JSON.stringify(list));
  assert.ok(list[1].m > 850 && list[1].m < 1150, `${Math.round(list[1].m)} m on the way`);
  near(list[2].end - list[2].start, 1300e3 + 5 * MIN, 2 * MIN, 'at work since then');
});

test('a group from the version before this moves over: the owner keeps five days, the others are asked, and yesterday is cleaned up', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), { gid } = anna.seat, sql = (q, ...a) => cloud.sql(gid, q, ...a);
  await anna.say('place', { name: 'Σπίτι', icon: 'home', lat: HOME[0], lon: HOME[1], r: 100 });
  await nikos.link();
  await cloud.pass(20 * HOUR);
  // What the old version kept of two hours at home, a drive of ten minutes, and an hour there: wifi had its own ideas in between.
  const start = clock() - 4 * HOUR, put = (min, [la, lo], spd = null) => sql('INSERT INTO route (mid, ts, lat, lon, spd) VALUES (?, ?, ?, ?, ?)', nikos.id, start + Math.round(min * MIN), la, lo, spd);
  const street = [HOME[0] + 0.003, HOME[1] - 0.002], far = [HOME[0] + 0.045, HOME[1]];
  put(0, HOME, 0.1); put(0.5, HOME, 0.2); put(1, HOME, 0.1);
  for (let i = 1; i < 24; i++) put(i * 5, i % 3 ? HOME : street);
  for (let i = 0; i <= 60; i++) put(120 + i / 6, [HOME[0] + 0.045 * i / 60, HOME[1]], 8.3);
  for (let i = 0; i < 6; i++) put(131 + i / 2, far, 0.1);
  for (let i = 1; i < 12; i++) put(135 + i * 5, i % 4 ? far : [far[0], far[1] + 0.004]);
  const news = (min, type) => sql('INSERT INTO events (ts, type, mid, data) VALUES (?, ?, ?, ?)', start + min * MIN, type, nikos.id, JSON.stringify({ name: 'Νίκος', place: 'Σπίτι', icon: 'home' }));
  for (let i = 1; i < 8; i++) { news(i * 15, 'leave'); news(i * 15 + 5, 'arrive'); }
  news(120.5, 'leave');
  // And back to how its tables were.
  for (const c of ['lost', 'track', 'due']) sql(`ALTER TABLE members DROP COLUMN ${c}`);
  sql('ALTER TABLE route DROP COLUMN mv');
  sql("UPDATE meta SET v = '2' WHERE k = 'schema'"); sql('UPDATE members SET owner = 1 WHERE id = ?', anna.id);
  cloud.sleep(gid);

  const g = cloud.group(gid);
  assert.deepEqual([g.members.get(anna.id).prefs.days, g.members.get(nikos.id).prefs.days], [5, undefined]);
  await anna.open();
  const { list } = await story(anna, nikos);
  assert.deepEqual(list.map((s) => s.kind), ['stop', 'trip', 'stop'], JSON.stringify(list.map((s) => [s.kind, Math.round((s.end - s.start) / MIN), Math.round(s.m || 0)])));
  near(list[0].end - list[0].start, 2 * HOUR, 6 * MIN, 'at home');
  assert.ok(Math.abs(list[1].m - 5000) < 300, `${Math.round(list[1].m)} m`);
  assert.deepEqual(anna.state.events.filter((e) => ['arrive', 'leave'].includes(e.type)).map((e) => e.type), ['leave'], 'only what really happened stays in the news');
  assert.equal(sql("SELECT v FROM meta WHERE k = 'schema'")[0].v, '4');
  cloud.sleep(gid);
  assert.equal(cloud.group(gid).members.size, 2, 'and once is enough');
});

test('17. nor what was in the news before they joined', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.say('checkin', { text: 'πριν μπει η Εύα', n: 'a1' });
  await cloud.pass(HOUR);
  const { body } = await cloud.fetch('/api/join', { body: { code: anna.state.group.code, name: 'Εύα', lang: 'el' } }), { Person } = await import('./cloud.mjs'), eva = new Person(cloud, body);
  await eva.open();
  assert.deepEqual(eva.state.events.map((e) => e.type), ['join'], 'only that she has come');
  await nikos.say('checkin', { text: 'καλώς την', n: 'a2' }); await eva.open();
  assert.deepEqual(eva.state.events.map((e) => e.type), ['checkin', 'join']);
  assert.ok((await anna.open()).events.some((e) => e.text === 'πριν μπει η Εύα'), 'Anna still has it');
});

test('18. somebody who has not sent a position for a week: the last one goes', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.say('loc', at(...HOME)); await nikos.close();
  await cloud.pass(6 * DAY); await anna.say('look');
  assert.ok(anna.sees(nikos).loc, 'after six days it is still there');
  await cloud.pass(1.5 * DAY);
  assert.equal(anna.sees(nikos).loc, null);
  const row = cloud.sql(nikos.seat.gid, 'SELECT loc, spot, track FROM members WHERE id = ?', nikos.id)[0];
  assert.deepEqual([row.loc, row.spot, row.track], [null, null, null], 'also on the disk');
});

test('a handful of positions from a day without a connection: arrivals get the time they happened, and phones ring only for what is recent', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await cloud.pass(3 * HOUR);
  await anna.say('place', { name: 'Σχολή', icon: 'school', lat: 39.40, lon: 22.90, r: 150 }); await anna.subscribe('anna'); await anna.say('seen', { on: false });
  await nikos.link(); await nikos.close();
  const now = clock(), old = (m, lat) => ({ _type: 'location', lat, lon: 22.90, acc: 10, tst: (now - m * MIN) / 1000, vel: 0 });
  await nikos.report([old(90, 39.38), old(80, 39.40), old(79, 39.4001), old(30, 39.42), old(4, 39.40)]);
  await cloud.pass(MIN);
  const news = () => anna.log.filter((d) => d.t === 'event' && d.e.place).map((d) => [d.e.type, Math.round((now - d.e.ts) / MIN)]);
  assert.deepEqual(news(), [['arrive', 80], ['leave', 30], ['arrive', 4]]);
  assert.equal(cloud.pushes.filter((p) => p.type === 'arrive' || p.type === 'leave').length, 1, 'one alert, for the last one');
  assert.ok((await story(anna, nikos)).pts.length >= 5, 'and the route has it');
});

test('12. hours without a connection, and then the newest position first: the visits in between are in the news, each once and at its time', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await cloud.pass(6 * HOUR);
  for (const [name, lat] of [['Σπίτι', 39.36], ['Σχολή', 39.40], ['Καφέ', 39.44]]) await anna.say('place', { name, icon: 'home', lat, lon: 22.94, r: 150 });
  await nikos.link(); await nikos.listen(); await nikos.close();
  const fix = (lat, ts, vel = 0) => ({ _type: 'location', lat, lon: 22.94, acc: 9, tst: ts / 1000, vel });
  for (let i = 0; i < 6; i++) { await nikos.report(fix(39.36, clock())); await cloud.pass(MIN); }
  await anna.subscribe('anna'); await anna.say('seen', { on: false });
  const left = clock(), list = [], min = (ts) => Math.round((ts - left) / MIN);
  const go = (a, b, from, m) => { for (let s = 0; s <= m * 60; s += 15) list.push(fix(a + (b - a) * s / (m * 60), left + from * MIN + s * 1000, Math.abs(b - a) * 110540 / (m * 60) * 3.6)); };
  const stay = (lat, from, m) => { for (let s = 0; s <= m * 60; s += 60) list.push(fix(lat, left + from * MIN + s * 1000)); };
  go(39.36, 39.40, 1, 10); stay(39.40, 12, 90); go(39.40, 39.44, 103, 10); stay(39.44, 114, 40); go(39.44, 39.40, 155, 10); stay(39.40, 166, 30);
  await cloud.pass(200 * MIN);
  await nikos.report(fix(39.40, clock()));                                  // the phone is back, and says first where it is now
  await cloud.pass(3 * MIN); await nikos.report(fix(39.40, clock()));
  for (let i = 0; i < list.length; i += 100) await nikos.report(list.slice(i, i + 100));
  const seen = cloud.sql(nikos.seat.gid, "SELECT ts, type, json_extract(data, '$.place') AS p FROM events WHERE mid = ? AND type IN ('arrive', 'leave') ORDER BY ts", nikos.id);
  assert.deepEqual(seen.map((e) => `${e.type} ${e.p}`), ['leave Σπίτι', 'arrive Σχολή', 'leave Σχολή', 'arrive Καφέ', 'leave Καφέ', 'arrive Σχολή']);
  seen.map((e) => min(e.ts)).forEach((m, k) => near(m * MIN, [2, 11, 104, 113, 156, 165][k] * MIN, 2 * MIN, `minute of ${seen[k].type} ${seen[k].p}`));
  assert.deepEqual(anna.log.filter((d) => d.t === 'event' && d.e.place).reduce((all, d) => all.set(d.e.id, d.e), new Map()).size, 6, 'and whoever has the app open sees the same six');
  assert.equal(min(anna.sees(nikos).since), 165, 'there since then, and not since the phone was back');
  await nikos.report(list.slice(-100));                                     // the same once more, because the answer got lost
  assert.equal(cloud.sql(nikos.seat.gid, "SELECT id FROM events WHERE mid = ? AND type IN ('arrive', 'leave')", nikos.id).length, 6);
  assert.ok(cloud.pushes.filter((p) => ['arrive', 'leave'].includes(p.type)).length <= 2, 'phones don\'t ring for what was hours ago');
});

test('12. back on the line just after getting there: they arrived when they arrived; and whoever only drove past has not', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await cloud.pass(6 * HOUR);
  for (const [name, lat] of [['Σπίτι', 39.36], ['Σχολή', 39.42]]) await anna.say('place', { name, icon: 'home', lat, lon: 22.94, r: 150 });
  await nikos.link(); await nikos.listen(); await nikos.close();
  const fix = (lat, ts, vel = 0) => ({ _type: 'location', lat, lon: 22.94, acc: 9, tst: ts / 1000, vel });
  for (let i = 0; i < 6; i++) { await nikos.report(fix(39.36, clock())); await cloud.pass(MIN); }
  const left = clock(), list = [];                                         // by car past the school, further on, and back to it
  for (const [a, b, from] of [[39.36, 39.45, 0], [39.45, 39.42, 720]]) for (let s = 0; s <= 100 * Math.abs(b - a) / 0.01 * 0.6; s += 10) list.push(fix(a + (b - a) * s / (100 * Math.abs(b - a) / 0.01 * 0.6), left + (from + s) * 1000, 60));
  for (let s = 910; s <= 940; s += 10) list.push(fix(39.42, left + s * 1000));
  await cloud.pass(16 * MIN);
  await nikos.report(fix(39.42, clock()));
  await nikos.report(list);
  await cloud.pass(5 * MIN); await nikos.report(fix(39.42, clock()));
  const seen = cloud.sql(nikos.seat.gid, "SELECT ts, type, json_extract(data, '$.place') AS p FROM events WHERE mid = ? AND type IN ('arrive', 'leave') ORDER BY ts", nikos.id);
  assert.deepEqual(seen.map((e) => `${e.type} ${e.p}`), ['leave Σπίτι', 'arrive Σχολή'], JSON.stringify(seen.map((e) => [e.type, e.p, (e.ts - left) / 1000])));
  near(seen[1].ts - left, 900e3, MIN, 'arrived');
});

test('a battery that runs low is told, also when nothing else has changed', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.say('loc', at(...HOME, { bat: 30, chg: false }));
  await cloud.pass(1000);
  await nikos.say('loc', at(...HOME, { bat: 14, chg: false }));
  await cloud.pass(1000);
  await nikos.say('loc', at(...HOME, { bat: 13, chg: false }));
  assert.equal(anna.log.filter((d) => d.t === 'event' && d.e.type === 'battery').length, 1);
});

test('the way begins at the door, not where it became certain that they had left', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.listen();
  const say = (lat, vel) => nikos.report({ _type: 'location', lat, lon: HOME[1], acc: 8, tst: clock() / 1000, vel });
  for (let i = 0; i < 8; i++) { await say(HOME[0], 0); await cloud.pass(MIN); }
  for (let i = 1; i <= 8; i++) { await say(HOME[0] + i * 0.0015, 40); await cloud.pass(15e3); }        // by car, and the phone reports four times a minute
  await anna.say('route', { of: nikos.id });
  const lats = anna.last('route').pts.map(([, lat]) => Math.round((lat - HOME[0]) / 0.0015)).filter((n, i, l) => n !== l[i - 1]);
  assert.deepEqual(lats, [0, 1, 2, 3, 4, 5, 6, 7, 8]);
});
