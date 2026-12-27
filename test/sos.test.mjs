// What must never go wrong with an SOS. The real server code with a clock that tests turn: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, stroll, clock, MIN, HOUR, DAY } from './cloud.mjs';
import { town } from './town.mjs';

const HOME = [39.36, 22.94];
const group = async (...names) => { const cloud = new Cloud(); return [cloud, ...(await crew(cloud, ...names))]; };
const near = (loc, lat, lon) => !!loc && Math.abs(loc.lat - lat) < 1e-5 && Math.abs(loc.lon - lon) < 1e-5;

// ───────────── 2. an SOS keeps the exact spot, whatever is chosen meanwhile ─────────────

test('2. pause during an SOS: friends keep seeing the exact spot, and the pause starts with "I\'m OK"', async () => {
  const [cloud, a, b] = await group('Α', 'Β');
  await a.say('sos', { on: true, loc: at(...HOME) });
  await a.say('mode', { mode: 'paused', until: 0 });
  assert.ok(b.sees(a).sos);
  assert.ok(near(b.sees(a).loc, ...HOME), `the spot is gone: ${JSON.stringify(b.sees(a).loc)}`);
  await stroll(cloud, a, HOME, [39.361, 22.941]);
  assert.ok(near(b.sees(a).loc, 39.361, 22.941), 'and it goes on moving with them');
  assert.deepEqual([a.me.after.mode, a.me.after.resume], ['paused', 0], 'their own phone knows that the choice waits');
  await a.say('sos', { on: false });
  assert.equal(b.sees(a).mode, 'paused');
  assert.equal(b.sees(a).loc, null);
});

test('2. rough during an SOS: exact until "I\'m OK", rough after it', async () => {
  const [cloud, a, b] = await group('Α', 'Β');
  await a.say('sos', { on: true, loc: at(...HOME) });
  await a.say('mode', { mode: 'approx' });
  await stroll(cloud, a, HOME, [39.3612, 22.9412]);
  assert.ok(near(b.sees(a).loc, 39.3612, 22.9412), `blurred during an SOS: ${JSON.stringify(b.sees(a).loc)}`);
  await a.say('sos', { on: false });
  assert.equal(b.sees(a).mode, 'approx');
  assert.equal(b.sees(a).loc.acc, 1000);
});

test('2. a timed pause chosen during an SOS that lasts longer than the pause: seen again afterwards', async () => {
  const [cloud, a, b] = await group('Α', 'Β');
  await a.say('mode', { mode: 'approx' });
  await a.say('sos', { on: true, loc: at(...HOME) });
  await a.say('mode', { mode: 'paused', until: clock() + HOUR });
  await cloud.pass(2 * HOUR);
  await a.say('sos', { on: false });
  assert.equal(b.sees(a).mode, 'approx', 'the pause is over, and they are back to what they had before it');
});

// ───────────── 3. a timed pause ends, also when it arrives late ─────────────

test('3. "for an hour" that reaches the server two hours later is no pause at all', async () => {
  const [cloud, a, b] = await group('Α', 'Β');
  await a.say('loc', at(...HOME));
  await a.say('mode', { mode: 'paused', until: clock() - HOUR });
  await cloud.pass(DAY);
  assert.equal(b.sees(a).mode, 'precise', 'hidden for ever by a pause that was over before it began');
  assert.ok(b.sees(a).loc);
});

test('3. it also ends an open-ended pause that it was meant to replace', async () => {
  const [, a, b] = await group('Α', 'Β');
  await a.say('mode', { mode: 'approx' });
  await a.say('mode', { mode: 'paused', until: 0 });
  await a.say('mode', { mode: 'paused', until: clock() - MIN });
  assert.equal(b.sees(a).mode, 'approx');
});

test('3. the same while an SOS is on: back to normal after "I\'m OK"', async () => {
  const [, a, b] = await group('Α', 'Β');
  await a.say('sos', { on: true, loc: at(...HOME) });
  await a.say('mode', { mode: 'paused', until: clock() - MIN });
  await a.say('sos', { on: false });
  assert.equal(b.sees(a).mode, 'precise');
});

// ───────────── 4. an SOS rings on every phone that can be reached, now or later ─────────────

const APP = 3;                                                             // the version of the Android app that these tests stand in for
/** The Android app's side: it confirms an SOS as soon as it is on the screen. */
const confirms = (p) => { p.onsos = (d) => p.line.send(JSON.stringify({ _type: 'got', of: d.of })); };

test('4. a line that has been quiet for half an hour or more still gets the SOS, at once', async () => {
  let missed = 0, late = 0;
  for (const every of [30, 60, 90]) for (let k = 0; k < 10; k++) {
    const [cloud, a, b] = await group('Α', 'Β');
    await b.link();
    await b.listen(APP);
    await b.close();
    confirms(b);
    cloud.every(every * MIN, () => b.line.send('ping'));
    await cloud.pass(3 * HOUR + (k * every * MIN) / 10);
    const pressed = clock();
    await a.say('sos', { on: true, loc: at(...HOME) });
    await cloud.pass(3 * HOUR);
    if (!b.rung.length) missed++; else if (b.rung[0].at - pressed > MIN) late++;
  }
  assert.deepEqual({ missed, late }, { missed: 0, late: 0 }, 'of 30');
});

test('4. a line that died without a word: the SOS arrives with the next one', async () => {
  const [cloud, a, b] = await group('Α', 'Β');
  await b.link();
  await b.listen(APP);
  await b.close();
  b.line.wire.dead = true;
  await a.say('sos', { on: true, loc: at(...HOME) });
  await cloud.pass(3 * HOUR);
  assert.equal(b.rung.length, 0);
  await b.listen(APP);
  assert.equal(b.rung.length, 1);
});

test('4. a phone that was off for two hours rings when it is back, if the SOS is still on', async () => {
  const [cloud, a, b] = await group('Α', 'Β');
  await b.link();
  await b.listen(APP);
  await b.close();
  b.line.close();
  await a.say('sos', { on: true, loc: at(...HOME) });
  await cloud.pass(2 * HOUR);
  await b.listen(APP);
  assert.equal(b.rung.length, 1, 'nothing rings although the SOS is still on');
  await a.say('sos', { on: false });
  b.line.close();
  await b.listen(APP);
  assert.equal(b.rung.length, 1, 'and not again once it is over');
});

test('4. a sign of life is enough: whoever has not confirmed gets it again', async () => {
  const [cloud, a, b] = await group('Α', 'Β');
  await b.link();
  await b.listen(APP);
  await b.close();
  await a.say('sos', { on: true, loc: at(...HOME) });
  await cloud.pass(11 * HOUR + 7 * MIN);
  const n = b.rung.length;
  await b.line.send(JSON.stringify({ _type: 'alive' }));
  assert.equal(b.rung.length, n + 1);
});

test('4. an iPhone or a browser that was cut off with the app on the screen still gets the alert', async () => {
  const [cloud, a, b] = await group('Α', 'Β');
  await b.subscribe();
  b.ws.wire.dead = true;                                                   // the server believes that they are looking at the app
  await a.say('sos', { on: true, loc: at(...HOME) });
  await cloud.pass(MIN);
  assert.ok(b.pushed.length > 0, 'no alert was sent');
  assert.equal(b.pushed[0].type, 'sos');
  assert.ok(b.pushed[0].ttl >= 12 * HOUR / 1000, `the alert is thrown away after ${b.pushed[0].ttl / 60} minutes if the phone is off`);
});

test('4. "is OK" takes the place of an SOS alert that is still on its way', async () => {
  const [cloud, a, b] = await group('Α', 'Β');
  await b.subscribe();
  await b.close();
  await a.say('sos', { on: true, loc: at(...HOME) });
  await a.say('sos', { on: false });
  const [sos, safe] = [b.pushed.find((p) => p.type === 'sos'), b.pushed.find((p) => p.type === 'safe')];
  assert.ok(sos.topic && sos.topic === safe.topic, 'a phone that comes on later would hear of an SOS that is over');
  assert.match(sos.topic, /^[A-Za-z0-9_-]{1,32}$/);
});

// ───────────── 5. it rings until somebody has really seen it ─────────────

test('5. rings again every two or three minutes until that friend has seen it, and "rang" is not "seen"', async () => {
  const [cloud, a, b] = await group('Α', 'Β');
  await b.link();
  await b.listen(APP);
  await b.close();
  confirms(b);
  await a.say('sos', { on: true, loc: at(...HOME) });
  assert.deepEqual([a.me.rang, a.me.saw], [[b.id], []], 'it rang there, and that is all we know');
  await cloud.pass(15 * MIN);
  assert.ok(b.rung.length >= 5, `rang ${b.rung.length} time(s) in a quarter of an hour`);
  const gaps = b.rung.slice(1).map((r, i) => r.at - b.rung[i].at);
  assert.ok(Math.min(...gaps) >= 2 * MIN && Math.max(...gaps) <= 3 * MIN, gaps.join());
  await b.line.send(JSON.stringify({ _type: 'saw', of: a.id }));
  assert.deepEqual([a.me.rang, a.me.saw], [[b.id], [b.id]]);
  const n = b.rung.length;
  await cloud.pass(2 * HOUR);
  assert.equal(b.rung.length, n, 'seen: it is quiet now');
});

test('5. one friend has seen it: the others go on hearing it', async () => {
  const [cloud, a, b, c] = await group('Α', 'Β', 'Γ');
  for (const p of [b, c]) { await p.link(); await p.listen(APP); await p.close(); confirms(p); }
  await a.say('sos', { on: true, loc: at(...HOME) });
  await b.line.send(JSON.stringify({ _type: 'saw', of: a.id }));
  await cloud.pass(10 * MIN);
  assert.equal(b.rung.length, 1);
  assert.ok(c.rung.length >= 4);
});

test('5. seen in the app or by tapping the alert: the same', async () => {
  const [cloud, a, b, c] = await group('Α', 'Β', 'Γ');
  await b.subscribe();
  await b.close();
  await a.say('sos', { on: true, loc: at(...HOME) });
  const { ack } = b.pushed[0];
  assert.equal((await cloud.fetch('/api/got', { body: { ...ack, k: 'made-up', saw: true } })).body.error, 'nothing');
  await cloud.fetch('/api/got', { body: ack });
  assert.deepEqual([a.me.rang, a.me.saw], [[b.id], []]);
  await cloud.fetch('/api/got', { body: { ...ack, saw: true } });
  await c.say('got', { of: a.id });
  assert.deepEqual([a.me.rang, a.me.saw], [[b.id, c.id], [b.id]]);
  await c.say('got', { of: a.id, saw: true });
  assert.deepEqual(a.me.saw, [b.id, c.id]);
});

// ───────────── 6. a sign-in link says where it leads before anything happens ─────────────

test('6. looking at a sign-in link names the group and the person, and does not use it up', async () => {
  const [cloud, a] = await group('Άννα', 'Β');
  await a.say('ticket');
  const { ticket } = a.last('ticket'), before = cloud.sql(a.seat.gid, 'SELECT COUNT(*) AS n FROM sessions')[0].n;
  const look = (await cloud.fetch('/api/claim', { body: { ticket, look: true } })).body;
  assert.deepEqual([look.group, look.name, look.token], ['Παρέα', 'Άννα', undefined]);
  assert.equal(cloud.sql(a.seat.gid, 'SELECT COUNT(*) AS n FROM sessions')[0].n, before, 'nobody is signed in by looking');
  assert.equal((await cloud.fetch('/api/claim', { body: { ticket } })).body.mid, a.id, 'and it still works afterwards');
  assert.equal((await cloud.fetch('/api/claim', { body: { ticket, look: true } })).body.error, 'badticket', 'once');
});

// ───────────── 22. an SOS that nobody ended ─────────────

test('22. after 12 hours an SOS ends by itself: friends hear that, and that nobody pressed "I\'m OK"', async () => {
  const [cloud, a, b, c] = await group('Άννα', 'Νίκος', 'Μαρία');
  await c.subscribe();
  await a.subscribe();
  await b.link();
  await b.listen(2);
  cloud.every(12 * MIN, () => b.line.send('ping'));                        // a phone that is there
  await a.say('sos', { on: true, loc: at(39.36, 22.94) });
  await a.close();                                                         // their battery is empty
  await c.close();
  await cloud.pass(12.3 * HOUR);
  assert.equal(b.sees(a).sos, 0);
  const news = b.log.filter((m) => m.t === 'event' && m.e.mid === a.id).map((m) => m.e.type);
  assert.deepEqual(news, ['sos', 'lapsed'], 'it is simply gone, as if all were well');
  const told = c.pushed.at(-1);
  assert.match(`${told.title} ${told.body}`, /έκλεισε μόνο του.*δεν πάτησε «Είμαι καλά»/s);
  assert.equal(told.type, 'safe', 'it takes the place of the SOS alert, also in older versions');
  assert.match(b.heard.at(-1).body, /δεν πάτησε/);
  assert.match(`${a.pushed.at(-1)?.title} ${a.pushed.at(-1)?.body}`, /σου έκλεισε μόνο του.*στείλε το ξανά/s, 'and so does the one who sent it');
});

// ───────────── 23. words written where there was no signal ─────────────

test('23. a check-in that comes late keeps the time it was written, the alert says so, and it counts once', async () => {
  const [cloud, a, b, c] = await group('Άννα', 'Νίκος', 'Μαρία'), checkins = () => b.log.filter((m) => m.t === 'event' && m.e.type === 'checkin').map((m) => m.e);
  await c.subscribe();
  await c.close();
  await a.say('checkin', { text: 'Έφτασα σπίτι', n: 'abc1', age: 40 * MIN });
  assert.ok(Math.abs(clock() - 40 * MIN - checkins()[0].ts) < 1000, `written 40 min ago, shown as ${Math.round((clock() - checkins()[0].ts) / MIN)} min ago`);
  assert.match(`${c.pushed.at(-1)?.title} | ${c.pushed.at(-1)?.body}`, /πριν 40 λεπτά.*Έφτασα σπίτι/, 'nobody takes it for news of this minute');
  cloud.sleep(a.seat.gid);
  await a.say('checkin', { text: 'Έφτασα σπίτι', n: 'abc1', age: 41 * MIN });   // the app was closed before it saw that it had arrived
  assert.equal(checkins().length, 1, 'sent twice, there twice');
  assert.equal(c.pushed.length, 1);
  await a.say('checkin', { text: 'Τώρα', n: 'abc2' });
  assert.deepEqual([checkins().at(-1).ts, c.pushed.at(-1).title], [clock(), 'Άννα']);
  await a.say('checkin', { text: 'Χαζό ρολόι', n: 'abc3', age: -5 * HOUR });
  assert.equal(checkins().at(-1).ts, clock());
});

// ───────────── before sending: on whose phone can it not ring? ─────────────

test('reach: before an SOS the server says on whose phone it can\'t ring, and why', async () => {
  const [cloud, a, phone, safari, nothing, away, off] = await group('Άννα', 'Κινητό', 'iPhone', 'Τίποτα', 'Μακριά', 'Κλειστά'), all = [phone, safari, nothing, away, off];
  await safari.subscribe();
  for (const p of [phone, away, off]) { await p.link(); await p.listen(3); }
  const ask = async () => { await a.say('reach'); return Object.fromEntries((a.last('reach')?.list || []).map((x) => [all.find((p) => p.id === x.id).seat.name, x])); };
  assert.deepEqual(await ask(), {}, 'everybody has the app open: it rings on the screen');
  for (const p of all) await p.close();
  const lost = clock();
  away.line.wire.dead = true;                                              // no signal any more, and nobody has said goodbye
  const alive = cloud.every(12 * MIN, async () => { for (const p of [phone, off]) await p.line.send(JSON.stringify({ _type: 'alive', ...(p === off && { deaf: true }) })); });
  await cloud.pass(HOUR);
  const list = await ask();
  assert.deepEqual(Object.keys(list).sort(), ['Κλειστά', 'Μακριά', 'Τίποτα']);
  assert.equal(list['Τίποτα'].why, 'none');
  assert.equal(list['Κλειστά'].why, 'off', 'their phone is there, but Android shows none of our notices');
  assert.equal(list['Μακριά'].why, 'away');
  assert.ok(Math.abs(list['Μακριά'].at - lost) < MIN, 'since when');
  await off.line.send(JSON.stringify({ _type: 'alive' }));
  assert.ok(!('Κλειστά' in await ask()), 'switched on again');
  alive();
});

// ───────────── a test SOS ─────────────

test('drill: rings once on every phone, says that it is a test, and changes nothing', async () => {
  const [cloud, a, b, c, d] = await group('Άννα', 'Νίκος', 'Μαρία', 'Κώστας');
  await a.say('loc', at(...HOME));
  await a.say('mode', { mode: 'paused' });
  await b.link(); await b.listen(3); await b.close();
  await c.subscribe(); await c.close();
  await a.say('drill');
  const mine = a.last('drill');
  assert.deepEqual(mine?.got, []);
  const rung = b.heard.filter((m) => m.type === 'drill'), pushed = c.pushed.filter((m) => m.type === 'drill');
  assert.deepEqual([rung.length, pushed.length], [1, 1]);
  for (const m of [rung[0], pushed[0]]) assert.match(m.title, /ΔΟΚΙΜΗ/);
  assert.match(rung[0].body, /δεν χρειάζεται βοήθεια/i);
  const seen = d.sees(a);
  assert.deepEqual([seen.sos, seen.mode, seen.loc], [0, 'paused', null], 'nobody sees an SOS, or where she is');
  assert.equal(d.log.filter((m) => m.t === 'event').at(-1).e.type, 'drill', 'the list says what it was');
  // the receipts
  cloud.sleep(a.seat.gid);
  await b.line.send(JSON.stringify({ _type: 'rang', of: a.id, ts: rung[0].ts }));
  assert.deepEqual(a.last('drill').got, [b.id]);
  assert.equal((await cloud.fetch('/api/got', { body: { ...pushed[0].ack, k: 'made up' } })).body.error, 'nothing');
  await cloud.fetch('/api/got', { body: pushed[0].ack });
  assert.deepEqual(a.last('drill').got, [b.id, c.id]);
  await d.say('got', { of: a.id, drill: rung[0].ts });
  assert.deepEqual(a.last('drill').got, [b.id, c.id, d.id]);
  await cloud.pass(20 * MIN);
  assert.equal(b.heard.filter((m) => m.type === 'drill').length, 1, 'once');
});

test('drill: not again and again, and never later on a phone that was off', async () => {
  const [cloud, a, b] = await group('Άννα', 'Νίκος');
  await b.link(); await b.listen(3); await b.close();
  await a.say('drill');
  await a.say('drill');
  assert.equal(b.heard.filter((m) => m.type === 'drill').length, 1);
  assert.equal(a.last('drill').soon, true);
  await b.line.close(1000);
  await cloud.pass(2 * MIN);
  await a.say('drill');
  await cloud.pass(HOUR);
  await b.listen(3);
  assert.equal(b.heard.filter((m) => m.type === 'drill').length, 1, 'a test from an hour ago rings in the middle of the night');
});

test('on the way friends see a calmer line, but an SOS shows what was measured last, to the metre: with a position, without one, and with one that only wifi knows', async () => {
  for (const loc of [null, 'wifi', 'gps']) {
    const [cloud, a, b] = await group('Α', 'Β'), g = town(5, { sec: 220, sky: 9 }), t0 = clock() - g[0].fix.ts;
    await b.link(); await b.listen(4);
    const report = async (f) => { await b.report({ _type: 'location', tst: (f.ts + t0) / 1000, lat: f.lat, lon: f.lon, acc: f.acc, vel: f.spd * 3.6, ...(f.hdg !== undefined && { cog: f.hdg }) }); await cloud.pass(1000); };
    let smooth = 0;
    for (const { fix } of g.slice(0, 200)) { await report(fix); if (!near(a.sees(b).loc, fix.lat, fix.lon)) smooth++; }
    assert.ok(smooth > 100, 'it has been smoothed until now');
    const last = g[199].fix, now = g[200].fix;
    await b.say('sos', { on: true, ...(loc === 'gps' && { loc: at(now.lat, now.lon, { acc: now.acc, spd: now.spd }) }), ...(loc === 'wifi' && { loc: at(last.lat + 0.0005, last.lon, { acc: 60 }) }) });
    const want = loc === 'gps' ? now : last, seen = a.sees(b).loc;
    assert.ok(near(seen, want.lat, want.lon), `${loc}: measured ${want.lat}, ${want.lon}, shown ${seen.lat}, ${seen.lon}`);
    await cloud.pass(1000);
    for (const { fix } of g.slice(201)) { await report(fix); assert.ok(near(a.sees(b).loc, fix.lat, fix.lon), `${loc}: and so on until "I'm OK"`); }
  }
});
