// Places as small as a house: who is in them, who is next door, and what friends are told about it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, clock, stroll, MIN, HOUR } from './cloud.mjs';
import { spot, Day } from './walks.mjs';
import { live } from './live.mjs';
import { story as storyOf } from '../public/history.js';

const xy = (x, y = 0) => { const p = spot(x, y); return [p.lat, p.lon]; };
/** Anna and Nikos, and these places: name, metres east of home, and how big. */
async function town(...list) {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  for (const [name, x, r] of list) await anna.say('place', { name, icon: 'home', ...spot(x, 0), r });
  const from = clock(), names = () => new Map(anna.last('places').list.map((p) => [p.id, p.name]));
  return {
    cloud, anna, nikos,
    /** Sits there for so many minutes. */
    sit: async (x, min, acc = 8) => { for (let s = 0; s < min * 60; s += 20) { await nikos.say('loc', at(...xy(x), { acc, spd: 0 })); await cloud.pass(20e3); } },
    walk: (a, b) => stroll(cloud, nikos, xy(a), xy(b)),
    where: () => names().get(anna.sees(nikos).place) || null,
    news: () => anna.log.filter((d) => d.t === 'event' && ['arrive', 'leave'].includes(d.e.type)).map((d) => `${d.e.type} ${d.e.place}`),
    when: (type, place) => Math.round((anna.log.find((d) => d.t === 'event' && d.e.type === type && d.e.place === place)?.e.ts - from) / MIN),
    history: async () => {
      await anna.say('route', { of: nikos.id });
      return storyOf(anna.last('route'), { from: 0, to: 9e15 }, anna.last('places').list, anna.sees(nikos), clock()).filter((s) => s.kind === 'stop').map((s) => `${s.place?.name || '?'} ${Math.round((s.end - s.start) / MIN)}`);
    },
  };
}

test('a place can be as small as a house', async () => {
  const { anna } = await town(['Σπίτι', 0, 20], ['Καφέ', 200, 45], ['Σχολή', 900, 300], ['Στίγμα', 1500, 3]);
  assert.deepEqual(anna.last('places').list.map((p) => p.r).slice(0, 3), [20, 45, 300]);
  assert.ok(anna.last('places').list[3].r >= 20, 'but not smaller than any phone can tell');
});

test('at a small place it is enough to be as close to it as the phone can tell', async () => {
  for (const [x, acc, want] of [[5, 8, 'Σπίτι'], [32, 20, 'Σπίτι'], [32, 5, 'Σπίτι'], [55, 40, 'Σπίτι'], [60, 8, null], [50, 12, null], [90, 60, null]]) {
    const t = await town(['Σπίτι', 0, 20]);
    await t.walk(400, x + 60); await t.sit(x, 6, acc);
    assert.equal(t.where(), want, `${x} m away, known to ${acc} m`);
    assert.deepEqual(t.news(), want ? ['arrive Σπίτι'] : [], `${x} m away, known to ${acc} m`);
  }
});

test('a bigger place is what it was: in it is in it', async () => {
  for (const [x, want] of [[90, 'Σχολή'], [115, null]]) {
    const t = await town(['Σχολή', 0, 100]);
    await t.walk(400, x + 60); await t.sit(x, 6, 40);
    assert.equal(t.where(), want, `${x} m from the middle of 100`);
  }
});

test('two small places next door to each other: friends hear that somebody has gone over, and the history has both', async () => {
  const t = await town(['Σπίτι', 0, 25], ['Καφέ', 55, 25]);
  await t.sit(0, 40); await t.walk(0, 55); await t.sit(55, 60); await t.walk(55, 0); await t.sit(0, 30);
  assert.equal(t.where(), 'Σπίτι');
  assert.deepEqual(t.news(), ['arrive Σπίτι', 'leave Σπίτι', 'arrive Καφέ', 'leave Καφέ', 'arrive Σπίτι'].slice(t.news()[0] === 'arrive Σπίτι' ? 0 : 1));
  assert.ok(Math.abs(t.when('arrive', 'Καφέ') - 41) <= 1, `told as minute ${t.when('arrive', 'Καφέ')}`);
  const list = await t.history();
  assert.deepEqual(list.map((s) => s.split(' ')[0]), ['Σπίτι', 'Καφέ', 'Σπίτι'], list.join(', '));
  [40, 60, 30].forEach((want, i) => assert.ok(Math.abs(+list[i].split(' ')[1] - want) <= 3, list.join(', ')));
});

test('over to next door and back within two minutes: nobody has left, and nobody has arrived', async () => {
  const t = await town(['Σπίτι', 0, 25], ['Καφέ', 55, 25]);
  await t.sit(0, 30); const before = t.news();
  await t.walk(0, 55); await t.sit(55, 0.5); await t.walk(55, 0); await t.sit(0, 15);
  assert.equal(t.where(), 'Σπίτι');
  assert.deepEqual(t.news(), before);
  assert.deepEqual((await t.history()).length, 1, 'nor in the history');
});

test('half an hour next door, at a place that is not on the map, is not at home', async () => {
  const t = await town(['Σπίτι', 0, 20]);
  await t.sit(0, 40); await t.walk(0, 70); await t.sit(70, 30); await t.walk(70, 0); await t.sit(0, 40);
  assert.deepEqual(t.news().slice(-2), ['leave Σπίτι', 'arrive Σπίτι']);
  const list = await t.history();
  assert.deepEqual(list.map((s) => s.split(' ')[0]), ['Σπίτι', '?', 'Σπίτι'], list.join(', '));
});

test('a small place inside a big one: the canteen on the campus', async () => {
  const t = await town(['Σχολή', 0, 300], ['Κυλικείο', 180, 25]);
  await t.walk(700, 0); await t.sit(0, 60);
  assert.equal(t.where(), 'Σχολή');
  const { since } = t.anna.sees(t.nikos);
  await t.walk(0, 180); await t.sit(180, 20);
  assert.equal(t.where(), 'Κυλικείο');
  assert.deepEqual(t.news(), ['arrive Σχολή', 'arrive Κυλικείο'], 'whoever is in the canteen has not left the campus');
  await t.walk(180, 0); await t.sit(0, 30);
  assert.equal(t.where(), 'Σχολή');
  assert.deepEqual(t.news(), ['arrive Σχολή', 'arrive Κυλικείο', 'leave Κυλικείο'], 'nor come back to it');
  assert.equal(t.anna.sees(t.nikos).since, since, 'on the campus since this morning');
  assert.deepEqual((await t.history()).map((s) => s.split(' ')[0]), ['Σχολή', 'Κυλικείο', 'Σχολή']);
  await t.walk(0, 180); await t.sit(180, 20); await t.walk(180, 700);
  await t.cloud.pass(3 * MIN); await t.sit(700, 3);
  assert.equal(t.where(), null);
  assert.deepEqual(t.news().slice(3), ['arrive Κυλικείο', 'leave Κυλικείο', 'leave Σχολή'], 'home straight from the canteen');
});

test('a small circle is drawn around somebody who is in a bigger one: they are in it, and nobody\'s phone rings', async () => {
  const t = await town(['Σχολή', 0, 300]);
  await t.walk(700, 100); await t.sit(100, 20); const before = t.news();
  await t.anna.say('place', { name: 'Βιβλιοθήκη', icon: 'school', ...spot(108, 0), r: 20 });
  assert.equal(t.where(), 'Βιβλιοθήκη');
  await t.sit(100, 10);
  assert.deepEqual(t.news(), before);
  const { id } = t.anna.last('places').list[1];
  await t.anna.say('place', { id, name: 'Βιβλιοθήκη', icon: 'school', ...spot(-150, 0), r: 20 });   // no, it is over there
  assert.equal(t.where(), 'Σχολή');
  await t.sit(100, 10);
  assert.deepEqual(t.news(), before);
});

test('a place that is deleted while somebody is on the way to it, or just left it, is never told about', async () => {
  const t = await town(['Σπίτι', 0, 25], ['Καφέ', 55, 25]);
  await t.sit(0, 30); const before = t.news(), id = (n) => t.anna.last('places').list.find((p) => p.name === n).id;
  await t.walk(0, 55); await t.sit(55, 0.5);
  await t.anna.say('unplace', { id: id('Σπίτι') });
  await t.sit(55, 6);
  assert.deepEqual(t.news().slice(before.length), ['arrive Καφέ']);
});

test('at the edge of the canteen they are still in the canteen, however big the campus around it is', async () => {
  const t = await town(['Σχολή', 0, 300], ['Κυλικείο', 180, 25]);
  await t.walk(700, 180); await t.sit(180, 20); const before = t.news();
  assert.deepEqual(before, ['arrive Σχολή', 'arrive Κυλικείο']);
  for (const x of [196, 212, 190, 215]) await t.sit(x, 6, 14);
  assert.equal(t.where(), 'Κυλικείο');
  assert.deepEqual(t.news(), before);
});

test('straight to the canteen, and nothing seen of the way across the campus: they are at both', async () => {
  const t = await town(['Σχολή', 0, 300], ['Κυλικείο', 180, 25]);
  await t.sit(3000, 5); await t.cloud.pass(6 * MIN); await t.sit(180, 10);
  assert.deepEqual([t.where(), t.news()], ['Κυλικείο', ['arrive Σχολή', 'arrive Κυλικείο']]);
  await t.cloud.pass(6 * MIN); await t.sit(3000, 10);
  assert.deepEqual([t.where(), t.news().slice(2)], [null, ['leave Κυλικείο', 'leave Σχολή']]);
});

test('the campus is deleted from the map while somebody is in its canteen: nothing more is heard of it', async () => {
  const t = await town(['Σχολή', 0, 300], ['Κυλικείο', 180, 25]);
  await t.walk(700, 180); await t.sit(180, 20);
  await t.anna.say('unplace', { id: t.anna.last('places').list[0].id });
  assert.equal(t.where(), 'Κυλικείο');
  await t.walk(180, 700); await t.sit(700, 5);
  assert.deepEqual([t.where(), t.news().slice(2)], [null, ['leave Κυλικείο']]);
});

test('hours without a connection, spent next door and at home: each once, and at its time', async () => {
  const t = await town(['Σπίτι', 0, 25], ['Καφέ', 60, 25]), { nikos, cloud } = t;
  await nikos.link(); await nikos.listen(); await nikos.close();
  const fix = (x, ts, vel = 0) => ({ _type: 'location', lat: xy(x)[0], lon: xy(x)[1], acc: 8, tst: ts / 1000, vel }), from = clock(), list = [];
  for (let i = 0; i < 10; i++) { await nikos.report(fix(0, clock())); await cloud.pass(MIN); }
  const left = clock(), go = (a, b, at_) => { for (let s = 0; s <= 45; s += 5) list.push(fix(a + (b - a) * s / 45, left + at_ * MIN + s * 1000, 4.8)); }, stay = (x, at_, min) => { for (let s = 0; s <= min * 60; s += 60) list.push(fix(x, left + at_ * MIN + s * 1000)); };
  go(0, 60, 1); stay(60, 2, 60); go(60, 0, 63); stay(0, 64, 60);
  await cloud.pass(126 * MIN);
  await nikos.report(fix(0, clock())); await cloud.pass(3 * MIN); await nikos.report(fix(0, clock()));   // it says first where it is now
  for (let i = 0; i < list.length; i += 100) await nikos.report(list.slice(i, i + 100));
  const seen = cloud.sql(nikos.seat.gid, "SELECT ts, type || ' ' || json_extract(data, '$.place') AS e FROM events WHERE mid = ? AND type IN ('arrive', 'leave') AND ts > ? ORDER BY ts", nikos.id, from + 5 * MIN);
  assert.deepEqual(seen.map((e) => e.e), ['leave Σπίτι', 'arrive Καφέ', 'leave Καφέ', 'arrive Σπίτι']);
  seen.forEach((e, i) => assert.ok(Math.abs((e.ts - left) / MIN - [1.5, 1.7, 63.5, 63.7][i]) < 1.5, `${e.e} in minute ${((e.ts - left) / MIN).toFixed(1)}`));
  assert.equal(t.where(), 'Σπίτι');
});

test('an iPhone that speaks up every three minutes: one wrong word from it is not news, two are', async () => {
  const t = await town(['Σπίτι', 0, 25]), { nikos, cloud } = t;
  await nikos.link(false);
  const say = async (x, acc = 12) => { await nikos.report({ _type: 'location', lat: xy(x)[0], lon: xy(x)[1], acc, tst: clock() / 1000, m: 2 }); await cloud.pass(3 * MIN); };
  for (const x of [0, 4, -3, 110, 2, 0, 5]) await say(x);                  // once a street away, and at home before and after
  assert.equal(t.where(), 'Σπίτι');
  assert.deepEqual(t.news(), []);
  for (const x of [110, 112, 108]) await say(x);
  assert.deepEqual([t.where(), t.news()], [null, ['leave Σπίτι']]);
});

test('real phones at a house of 20 metres: found there, whatever the walls do to the signal', async () => {
  let there = 0, all = 0, wrong = 0;
  for (const kind of ['app', 'page']) for (const seed of [1, 2, 3, 4, 5, 6]) {
    const day = new Day(seed).stay(600).go('walk', 500, 4.5), end = day.at(day.now), a = day.now;
    day.stay(2400, true, [18 * Math.cos(seed), 18 * Math.sin(seed)]);       // inside, everything points eighteen metres to one side
    const r = await live(day, kind, { seed, places: [['Σπίτι', spot(end.x, end.y), 20]] }), late = r.saw.filter((s) => s.t > a + 300);
    there += late.filter((s) => s.m.place).length; all += late.length;
    wrong += r.news.filter((n) => n.t > a + 60).length;
  }
  assert.ok(there / all > 0.97, `at home for ${Math.round(100 * there / all)}% of the time`);
  assert.ok(wrong <= 1, `${wrong} times something was told that did not happen`);
});
