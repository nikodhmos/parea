// The second way to an Android phone: Google wakes it up, and it asks our server what for.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, clock, MIN, HOUR } from './cloud.mjs';

const HOME = [39.36, 22.94], TOKEN = 'dXyz_123-abc:APA91bExample-Token_of_a_phone';

/** Nikos has the Android app, and Google knows where to find it. What it says about an SOS when it is woken up is in `asked`. */
async function phone(options = {}) {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία'), asked = [];
  await nikos.link();
  await nikos.listen(7);
  if (options.token !== false) await nikos.report({ _type: 'token', token: TOKEN });
  cloud.google.set(TOKEN, options.away ? () => {} : () => cloud.jobs.push((async () => { const r = await nikos.report({ _type: 'news' }); asked.push({ at: clock(), list: r.body }); })()));
  await nikos.close();
  return { cloud, anna, nikos, maria, asked };
}

test('a new line hears the key to ask Google with, and whether the server knows an address already', async () => {
  const { nikos } = await phone();
  const key = nikos.heard.find((d) => d.type === 'key');
  assert.equal(key.have, false);
  assert.equal(Buffer.from(key.key, 'base64url').length, 65);
  await nikos.listen(7);
  assert.equal(nikos.heard.filter((d) => d.type === 'key').at(-1).have, true);
  const n = nikos.heard.length;
  await nikos.listen(4);
  assert.ok(!nikos.heard.slice(n).some((d) => d.type === 'key'), 'older versions would show it as an empty notice');
});

test('an SOS takes both ways at once, and what goes through Google says nothing about anybody', async () => {
  const { cloud, anna, nikos, asked } = await phone();
  await anna.say('loc', at(...HOME, { spd: 0 }));
  const t0 = clock();
  await anna.say('sos', { on: true });
  assert.equal(nikos.rung.length, 1, 'over the line');
  assert.equal(cloud.wakes.length, 1);
  const [w] = cloud.wakes;
  assert.deepEqual([w.token, w.urgent, w.body, w.at - t0 < 1000], [TOKEN, true, undefined, true]);
  assert.match(w.key, /^vapid t=[\w-]+\.[\w-]+\.[\w-]+, k=[\w-]+$/);
  assert.deepEqual(asked[0].list.map((d) => [d.type, d.of]), [['sos', anna.id]]);
});

test('the line has died: the phone is woken up and has the SOS at once, not after twelve minutes', async () => {
  const { cloud, anna, nikos, asked } = await phone();
  nikos.line.close();
  await cloud.pass(MIN);
  const t0 = clock();
  await anna.say('sos', { on: true });
  await cloud.pass(1000);
  assert.ok(asked.length && asked[0].at - t0 < 2000);
  assert.match(asked[0].list[0].title, /SOS · Άννα/);
  await nikos.report({ _type: 'got', of: anna.id });
  assert.deepEqual(anna.me.rang, [nikos.id]);
  const n = cloud.wakes.length;
  await cloud.pass(40e3);
  assert.equal(cloud.wakes.length, n, 'whoever has answered is left alone');
  await nikos.report({ _type: 'saw', of: anna.id });
  await nikos.report({ _type: 'news' });
  assert.deepEqual((await nikos.report({ _type: 'news' })).body, [], 'and what has been seen is no news');
});

test('no answer: again after five seconds, but Google is not asked more than every ten', async () => {
  const { cloud, anna, nikos } = await phone({ away: true });
  nikos.line.close();
  await cloud.pass(MIN);
  await cloud.pass(100);
  const t0 = clock(), b = nikos.rung.length;
  await anna.say('sos', { on: true });
  await cloud.pass(1000);
  await nikos.listen(7);                                                   // back on the line by itself
  assert.equal(nikos.rung.length, b + 1);
  nikos.line.hole = true;
  await cloud.pass(58e3);
  const times = cloud.wakes.map((w) => Math.round((w.at - t0) / 1000));
  assert.ok(times.length >= 5 && times.length <= 7, `${times}`);
  assert.ok(times.every((t, i) => !i || t - times[i - 1] >= 9), `${times}`);
  assert.ok(nikos.rung.length - b >= 10, `every five seconds over the line: ${nikos.rung.length - b}`);
});

test('a test and "ring my phone" also go both ways, and are forgotten after a minute', async () => {
  const { cloud, anna, nikos, asked } = await phone();
  await anna.say('drill');
  assert.deepEqual(asked.at(-1).list.map((d) => d.type), ['drill']);
  await cloud.pass(20e3);
  await anna.say('buzz', { to: nikos.id });
  assert.deepEqual(asked.at(-1).list.map((d) => d.type), ['drill', 'buzz']);
  await cloud.pass(2 * MIN);
  assert.deepEqual((await nikos.report({ _type: 'news' })).body, []);
});

test('other alerts wake a phone up only when its line is dead', async () => {
  const { cloud, anna, nikos, asked } = await phone();
  await anna.say('chat', { text: 'γεια' });
  assert.equal(cloud.wakes.length, 0);
  nikos.line.close();
  await cloud.pass(MIN);
  await anna.say('chat', { text: 'είσαι;' });
  await cloud.pass(1000);
  assert.deepEqual([cloud.wakes.length, asked.at(-1).list.filter((d) => d.type === 'chat').at(-1).body], [1, 'Άννα: είσαι;']);
});

test('somebody opens the map and a phone hasn\'t answered for a while: it is woken up, at most every ten minutes', async () => {
  const { cloud, anna, nikos } = await phone();
  await nikos.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 9, tst: clock() / 1000 });
  await anna.say('look');
  assert.equal(cloud.wakes.length, 0, 'it is there');
  nikos.line.close();
  await cloud.pass(20 * MIN);
  for (let i = 0; i < 9; i++) { await anna.say('look'); await cloud.pass(40e3); }
  assert.equal(cloud.wakes.length, 1);
  await cloud.pass(6 * MIN);
  await anna.say('look');
  assert.deepEqual(cloud.wakes.map((w) => w.urgent), [true, false], 'the second can wait: Google allows only so many urgent ones');
  await nikos.open(); await nikos.say('mode', { mode: 'paused', until: 0 }); await nikos.close();
  await cloud.pass(HOUR);
  await anna.say('look');
  assert.equal(cloud.wakes.length, 2, 'whoever has paused is not looked for');
});

test('an address that Google doesn\'t know any more is forgotten, and a new private link starts without one', async () => {
  const { cloud, anna, nikos } = await phone();
  cloud.google.clear();
  await anna.say('sos', { on: true });
  await cloud.pass(1000);
  assert.equal(cloud.group(anna.seat.gid).members.get(nikos.id).prefs.fcm, undefined);
  assert.equal(nikos.heard.filter((d) => d.type === 'key').at(-1).have, false, 'the phone hears that it should ask for a new one');
  await anna.say('reach');
  assert.deepEqual(anna.last('reach').soft[nikos.id], ['slow']);
  await nikos.report({ _type: 'token', token: TOKEN });
  assert.equal(cloud.group(anna.seat.gid).members.get(nikos.id).prefs.fcm, TOKEN);
  await nikos.report({ _type: 'token', token: '../../evil?x=' });
  assert.equal(cloud.group(anna.seat.gid).members.get(nikos.id).prefs.fcm, TOKEN);
  await nikos.open(); await nikos.link();
  assert.equal(cloud.group(anna.seat.gid).members.get(nikos.id).prefs.fcm, undefined);
});

test('who can be reached, and what could get in the way there', async () => {
  const { cloud, anna, nikos, maria } = await phone();
  await nikos.line.send(JSON.stringify({ _type: 'alive', lack: 'battery,full' }));
  await maria.close();
  await anna.say('reach');
  let r = anna.last('reach');
  assert.deepEqual([r.list, r.soft[nikos.id]], [[{ id: maria.id, why: 'none' }], ['battery', 'full']]);
  await nikos.line.send(JSON.stringify({ _type: 'alive', deaf: true, lack: 'dnd' }));
  await anna.say('reach');
  assert.deepEqual(anna.last('reach').list.map((x) => x.why).sort(), ['dnd', 'none']);
  // Maria has the app, but doesn't want to be seen in the background: no line, only an address for an SOS.
  await maria.open(); await maria.link(); await maria.report({ _type: 'token', token: `${TOKEN}m` }); await maria.close();
  cloud.google.set(`${TOKEN}m`, () => {});
  await anna.say('reach');
  assert.ok(!anna.last('reach').list.some((x) => x.id === maria.id));
  assert.deepEqual(anna.last('reach').soft[maria.id], ['blind'], 'nobody can say whether that phone is on');
  await anna.say('sos', { on: true });
  assert.ok(cloud.wakes.some((w) => w.token === `${TOKEN}m`));
  assert.equal(anna.sees(maria).bg, false, 'and friends don\'t take her for somebody who shares');
});

test('trying it out on one\'s own phone: ten seconds later it comes both ways, nobody else hears of it, and the page hears that it rang', async () => {
  const { cloud, nikos, anna, asked } = await phone();
  await nikos.open();
  const n = anna.log.length, rung = nikos.heard.length;
  await nikos.say('trial');
  await nikos.say('trial');
  assert.equal(nikos.last('trial').due - clock(), 10e3);
  await cloud.pass(9e3);
  assert.equal(nikos.heard.slice(rung).filter((d) => d.type === 'trial').length, 0);
  await cloud.pass(2e3);
  const [d, ...more] = nikos.heard.slice(rung).filter((x) => x.type === 'trial');
  assert.deepEqual([d.of, more.length, d.title], [nikos.id, 0, 'Έτσι χτυπάει ένα SOS εδώ']);
  assert.deepEqual(asked.at(-1).list.map((x) => x.type), ['trial']);
  assert.equal(nikos.log.filter((x) => x.t === 'trial' && x.google).length, 1, 'and that Google has woken the phone up');
  await nikos.report({ _type: 'rang', of: nikos.id, ts: d.ts });
  assert.deepEqual([nikos.last('trial').ts, typeof nikos.last('trial').rang], [d.ts, 'number']);
  assert.equal(anna.log.length, n);
  assert.equal(nikos.me?.sos || 0, 0, 'it is no SOS');
});

test('who is only there for an SOS isn\'t woken up because somebody looks at the map', async () => {
  const { cloud, anna, maria } = await phone();
  await maria.link(); await maria.report({ _type: 'token', token: `${TOKEN}m` }); await maria.close();
  cloud.google.set(`${TOKEN}m`, () => {});
  await cloud.pass(HOUR);
  await anna.say('look');
  assert.ok(!cloud.wakes.some((w) => w.token === `${TOKEN}m`));
});

test('an iPhone, a browser and an open page: the sender is told that this is not an alarm clock', async () => {
  const cloud = new Cloud(), [anna, nikos, maria, kostas] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία', 'Κώστας');
  await nikos.subscribe();
  await maria.subscribe();
  const hub = cloud.group(anna.seat.gid);
  for (const s of hub.sessions.values()) if (s.mid === maria.id) s.push.endpoint = 'https://web.push.apple.com/abc';
  await kostas.say('seen', { on: true });
  await anna.say('reach');
  assert.deepEqual(anna.last('reach').soft, { [nikos.id]: ['web'], [maria.id]: ['ios'], [kostas.id]: ['page'] });
  assert.deepEqual(anna.last('reach').list, []);
});

test('old and new versions in one group: an SOS, a test and "is OK" reach each of them once, and nobody gets what they wouldn\'t understand', async () => {
  const cloud = new Cloud(), all = await crew(cloud, 'Άννα', 'v1', 'v3', 'v4', 'v6', 'v7', 'iPhone'), [anna, v1, v3, v4, v6, v7, iphone] = all;
  for (const [p, v] of [[v3, 3], [v4, 4], [v6, 6], [v7, 7]]) { await p.link(); await p.listen(v); await p.close(); }
  await v1.link(); await v1.listen(1); await v1.close();
  await v7.report({ _type: 'token', token: TOKEN });
  cloud.google.set(TOKEN, () => {});
  await iphone.subscribe(); await iphone.close();
  await anna.say('drill');
  await cloud.pass(3 * MIN);
  await anna.say('sos', { on: true, loc: at(...HOME) });
  for (const p of [v1, v3, v4, v6, v7]) await p.report({ _type: 'got', of: anna.id });
  await cloud.pass(20e3);
  await anna.say('sos', { on: false });
  for (const p of [v1, v3, v4, v6, v7]) {
    const kinds = p.heard.map((d) => d.type).filter((k) => k !== 'watch' && k !== 'mine');
    assert.deepEqual(kinds, [...(p === v7 ? ['key'] : []), 'drill', 'sos', 'safe'], p.seat.name);
  }
  assert.deepEqual(iphone.pushed.map((x) => x.type).filter((k, i, l) => k !== l[i - 1]), ['drill', 'sos', 'safe']);
  assert.ok(cloud.wakes.every((w) => w.token === TOKEN));
});

test('trying it out in a browser or on an iPhone: an ordinary notice comes, and the page hears that it is there', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.subscribe();
  await nikos.say('trial');
  await nikos.say('seen', { on: false });
  await cloud.pass(11e3);
  const [d] = nikos.pushed.filter((x) => x.type === 'trial');
  assert.equal(d.title, 'Έτσι χτυπάει ένα SOS εδώ');
  await cloud.fetch('/api/got', { body: d.ack });
  assert.equal(typeof nikos.last('trial').rang, 'number');
  assert.equal(anna.pushed.length, 0);
});
