// What must never go wrong with an SOS. The real server code with a clock that tests turn: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, clock, MIN, HOUR, DAY } from './cloud.mjs';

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
  await cloud.pass(5e3);
  await a.say('loc', at(39.361, 22.941));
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
  await cloud.pass(5e3);
  await a.say('loc', at(39.3612, 22.9412));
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
