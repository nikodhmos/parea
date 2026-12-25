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
