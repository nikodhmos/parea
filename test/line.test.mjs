// The open line to an Android phone: what goes down it arrives, once, or again on the next one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, clock, MIN, HOUR } from './cloud.mjs';

const HOME = [39.36, 22.94];

/** Anna has the app open. Nikos' phone lies on the table with a line to the server and says every 12 minutes that it is there. */
async function pair() {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link();
  await nikos.close();
  await nikos.listen();
  cloud.every(12 * MIN, () => nikos.line.send('{"_type":"alive"}'));
  return { cloud, anna, nikos };
}
const heard = (p, type) => (p.heard || []).filter((d) => d.type === type);

test('an emoji and a check-in reach a phone whose line has been open for hours', async () => {
  const { cloud, anna, nikos } = await pair();
  await cloud.pass(3 * HOUR);
  await anna.say('emoji', { e: '👋' });
  await anna.say('checkin', { text: 'Έφτασα' });
  assert.deepEqual([heard(nikos, 'emoji').length, heard(nikos, 'checkin').length], [1, 1]);
});

test('sent down a line that had died without a word: it comes again on the next one, and only then', async () => {
  const { cloud, anna, nikos } = await pair();
  await cloud.pass(30 * MIN);
  await anna.say('emoji', { e: '👋' });                                    // arrives, and the next sign of life confirms it
  await cloud.pass(13 * MIN);
  nikos.line.wire.dead = true;
  await anna.say('emoji', { e: '🎉' });
  await cloud.pass(5 * MIN);
  assert.equal(heard(nikos, 'emoji').length, 1);
  await nikos.listen();
  assert.deepEqual(heard(nikos, 'emoji').map((d) => d.title.match(/👋|🎉/)?.[0] || d.body.match(/👋|🎉/)?.[0]), ['👋', '🎉']);
  await cloud.pass(30 * MIN);
  await nikos.listen();
  assert.equal(heard(nikos, 'emoji').length, 2, 'confirmed by the next sign of life: not a third time');
});

test('the version before that can\'t say that something has arrived: it hears it once, and not again with every new line', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.close(); await nikos.listen(2);
  await anna.say('emoji', { e: '👋' });
  await cloud.pass(5 * MIN);
  await nikos.listen(2);
  assert.equal(heard(nikos, 'emoji').length, 1);
  await cloud.pass(40 * MIN);                                              // nothing has been heard on that line for long: it may be dead
  await anna.say('emoji', { e: '🎉' });
  assert.equal(heard(nikos, 'emoji').length, 1);
  await nikos.listen(2);
  assert.equal(heard(nikos, 'emoji').length, 2, 'so it comes with the next one');
  await nikos.listen(2);
  assert.equal(heard(nikos, 'emoji').length, 2);
});

test('nothing waits for longer than an hour', async () => {
  const { cloud, anna, nikos } = await pair();
  nikos.line.wire.dead = true;
  await anna.say('emoji', { e: '👋' });
  await cloud.pass(2 * HOUR);
  await nikos.listen();
  assert.equal(heard(nikos, 'emoji').length, 0);
});

test('a phone comes on the line while a friend looks at the map: it hears so at once', async () => {
  const { cloud, anna, nikos } = await pair();
  await cloud.pass(5 * MIN);
  await anna.say('look');
  nikos.heard = [];
  await nikos.listen();
  assert.equal(heard(nikos, 'watch').length, 1);
  await anna.say('seen', { on: false });
  nikos.heard = [];
  await nikos.listen();
  assert.equal(heard(nikos, 'watch').length, 0, 'nobody is looking');
});

test('refresh, while the phone can\'t be reached: it is asked as soon as it is back, once, and only that one', async () => {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  for (const p of [nikos, maria]) { await p.link(); await p.close(); await p.listen(); p.line.wire.dead = true; }
  await anna.say('fix', { of: nikos.id });
  await cloud.pass(10 * MIN);
  cloud.sleep(anna.seat.gid);
  for (const p of [nikos, maria]) { p.heard = []; await p.listen(); }
  assert.deepEqual([heard(nikos, 'fix').length, heard(maria, 'fix').length], [1, 0]);
  await nikos.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 10, tst: clock() / 1000 });
  nikos.heard = [];
  await nikos.listen();
  assert.equal(heard(nikos, 'fix').length, 0, 'it has answered');
  await anna.say('fix');
  await cloud.pass(HOUR);
  maria.heard = [];
  await maria.listen();
  assert.equal(heard(maria, 'fix').length, 0, 'by then nobody waits for it any more');
});

test('every answer to an Android phone says whether the server has a line to it', async () => {
  const { nikos } = await pair(), place = () => ({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 10, tst: clock() / 1000 });
  assert.equal((await nikos.report(place())).headers.get('X-Line'), null);
  await nikos.line.close();
  assert.equal((await nikos.report(place())).headers.get('X-Line'), '0');
  assert.deepEqual((await nikos.report(place())).body, [], 'for everybody else the answer stays what it was');
});

// ───────────── when the phone answered last, as something else than when its position was measured ─────────────

const wrote = (cloud) => [...cloud.objects.values()].reduce((n, o) => n + o.ctx.rows.written, 0);

test('a phone that gives a sign of life every minute: friends read so, and it neither wakes the server nor writes a row', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.close(); await nikos.listen(4);
  await nikos.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 9, tst: clock() / 1000 });
  const measured = anna.sees(nikos).loc.ts;
  await cloud.pass(MIN);
  const n = wrote(cloud), group = cloud.objects.get(`Group:${anna.seat.gid}`);
  for (let i = 0; i < 60; i++) { await nikos.line.send('ping'); await cloud.pass(MIN); }
  assert.equal(wrote(cloud), n, 'rows written by signs of life');
  assert.equal(cloud.objects.get(`Group:${anna.seat.gid}`), group, 'it slept through all of them');
  await anna.say('look');
  const at = new Map(anna.last('alive').list).get(nikos.id);
  assert.ok(clock() - at <= MIN + 1000, `answered ${Math.round((clock() - at) / 1000)} s ago`);
  assert.equal(anna.sees(nikos).loc.ts, measured, 'and the position keeps the time it was measured at');
  await anna.close(); await anna.open();
  assert.ok(clock() - anna.state.members.find((m) => m.id === nikos.id).heard <= MIN + 1000, 'also for whoever has just opened the app');
});

test('its line has died: after a while friends see that it no longer answers', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.close(); await nikos.listen(4);
  await nikos.line.send('ping');
  const last = clock();
  nikos.line.wire.dead = true;
  await cloud.pass(40 * MIN);
  await anna.say('look');
  assert.equal(new Map(anna.last('alive').list).get(nikos.id), last);
});

test('a phone that is on the line only so that an SOS can ring there: friends in that group don\'t learn that it is on', async () => {
  for (const v of [4, 3]) {
    const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
    await nikos.link(); await nikos.close();
    const r = await cloud.fetch(nikos.url, { headers: { Upgrade: 'websocket', 'X-Parea': String(v), 'X-Off': '1' } });
    await r.ws.send(v === 4 ? '{"_type":"alive","off":true}' : '{"_type":"alive"}');
    await r.ws.send('ping');
    await anna.say('look');
    assert.equal(new Map(anna.last('alive').list).get(nikos.id), undefined, `version ${v}`);
    await anna.close(); await anna.open();
    assert.deepEqual([anna.sees(nikos).bg, anna.sees(nikos).heard], [false, 0]);
    if (v === 4) await r.ws.send('{"_type":"alive"}'); else await nikos.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 9, tst: clock() / 1000 });
    await anna.close(); await anna.open();
    assert.equal(anna.sees(nikos).bg, true, 'and now it is switched on there too');
  }
});

test('whoever is paused, or shows a spot by hand, gives nothing away: not even that their phone is on', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.listen(4); await nikos.line.send('ping');
  await nikos.say('mode', { mode: 'paused' });
  await anna.say('look');
  assert.equal(new Map(anna.last('alive').list).get(nikos.id), undefined);
  assert.ok(!anna.sees(nikos).heard);
});
