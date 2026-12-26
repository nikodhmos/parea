// An iPhone reports through OwnTracks. In its "Move" mode every three minutes, or else hardly ever; and closed by a swipe it says nothing at all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, clock, MIN, HOUR } from './cloud.mjs';

const HOME = [39.36, 22.94], sec = (ts) => Math.floor(ts / 1000);
/** Anna looks, Nikos carries an iPhone with alerts. `m`: 1 is Significant, 2 is Move. */
async function pair(m = 2) {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(false); await nikos.subscribe(); await nikos.say('seen', { on: false });   // the phone is in his pocket
  const say = (more = {}) => nikos.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 12, vel: 0, m, tst: sec(clock()), ...more });
  return {
    cloud, anna, nikos, say,
    /** Speaks up every three minutes, for so many minutes. */
    speak: async (min, more) => { for (let t = 0; t < min; t += 3) { await say(typeof more === 'function' ? more() : more); await cloud.pass(3 * MIN); } },
    told: () => nikos.pushed.filter((p) => p.type === 'shut'),
  };
}

test('an iPhone in Move that lies on a table is there now, however old the position it repeats', async () => {
  const { cloud, anna, nikos, say } = await pair(), first = sec(clock()), age = () => Math.round((clock() - anna.sees(nikos).loc.ts) / MIN);
  await say();
  for (let i = 0; i < 20; i++) { await cloud.pass(3 * MIN); await say({ tst: first, created_at: sec(clock()), t: 't', motionactivities: ['stationary'] }); }
  assert.ok(age() <= 1, `lying still for an hour: friends read ${age()} minutes`);
  await cloud.pass(3 * MIN); await say({ tst: first, created_at: sec(clock()), t: 't', vel: undefined });   // one that doesn't tell what it feels
  assert.ok(age() <= 1, `${age()} minutes`);
  for (let i = 0; i < 4; i++) { await cloud.pass(3 * MIN); await say({ tst: first, created_at: sec(clock()), t: 't', motionactivities: ['automotive'] }); }   // in a car and without a new position: that is not known
  assert.ok(age() >= 11, `on the move with an old position: ${age()} minutes`);
  await say({ created_at: sec(clock()) + 9e5, tst: first, motionactivities: ['stationary'] });
  assert.ok(age() >= 11, 'and nobody is seen in the future');
});

test('OwnTracks was closed: that iPhone hears about it once', async () => {
  const { cloud, nikos, speak, told } = await pair();
  await speak(60);
  assert.equal(told().length, 0);
  await cloud.pass(40 * MIN);
  assert.equal(told().length, 1, 'after a while of silence');
  assert.match(`${told()[0].title} ${told()[0].body}`, /OwnTracks.*Άνοιξέ το/s);
  assert.ok(told()[0].ttl <= 300, 'and not hours later, if it was only out of signal');
  await cloud.pass(12 * HOUR);
  assert.equal(told().length, 1, 'once');
  await speak(30); await cloud.pass(40 * MIN);
  assert.equal(told().length, 2, 'opened, and closed again the next day');
  await speak(30); await cloud.pass(40 * MIN);
  assert.equal(told().length, 2, 'but not more than once in six hours');
  await cloud.pass(6 * HOUR);
  assert.equal(told().length, 3, 'unless it is still closed by then');
  assert.equal(nikos.pushed.length, 3);
});

test('silence that means nothing: a tunnel, a pause, Significant, the Android app, sharing switched off', async () => {
  const tunnel = await pair();
  await tunnel.speak(30); await tunnel.cloud.pass(15 * MIN); await tunnel.speak(30);
  const pause = await pair();
  await pause.speak(30); await pause.nikos.say('mode', { mode: 'paused', until: clock() + 3 * HOUR });
  await pause.cloud.pass(3 * HOUR + MIN); pause.cloud.sleep(pause.nikos.seat.gid);
  await pause.speak(60);                                                   // three hours without a report that counted, and then all is well
  const slow = await pair(1);
  await slow.speak(6); await slow.cloud.pass(9 * HOUR);
  const off = await pair();
  await off.speak(30); await off.nikos.say('ot', { on: false }); await off.cloud.pass(3 * HOUR);
  for (const [what, t] of Object.entries({ tunnel, pause, slow, off })) assert.equal(t.told().length, 0, what);
  const cloud = new Cloud(), [, maria] = await crew(cloud, 'Άννα', 'Μαρία');
  await maria.link(); await maria.listen(3); await maria.subscribe(); await maria.close(); await cloud.pass(5 * HOUR);
  assert.equal(maria.pushed.filter((p) => p.type === 'shut').length, 0, 'the Android app tells that by itself');
});

test('friends see at once in which mode an iPhone is', async () => {
  const { anna, nikos, say } = await pair(1);
  await say(); assert.deepEqual([anna.sees(nikos).slow, anna.sees(nikos).move], [1, undefined]);
  await say({ m: 2 }); assert.deepEqual([anna.sees(nikos).slow, anna.sees(nikos).move], [undefined, 1]);
  await say({ m: 1 }); assert.deepEqual([anna.sees(nikos).slow, anna.sees(nikos).move], [1, undefined]);
});
