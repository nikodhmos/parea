// Who may do what in a group, and what happens when somebody's phone is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, Person, crew, at, clock, MIN, HOUR, DAY } from './cloud.mjs';

const HOME = [39.36, 22.94];

test('16. a stranger can\'t open a group on this server, whoever is in one can', async () => {
  const cloud = new Cloud(), make = (seat) => cloud.fetch('/api/groups', { body: { group: 'Νέα', name: 'Κάποιος', ...(seat && { seat }) } });
  assert.deepEqual((await cloud.fetch('/api/groups')).body, { open: true }, 'a new server has to begin somewhere');
  assert.equal((await make()).status, 200);                                // somebody who tried it, alone, and then installed it again
  assert.equal((await make()).status, 200);
  const [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  assert.deepEqual((await cloud.fetch('/api/groups')).body, { open: false });
  for (const [why, seat] of [['nothing at all'], ['a made-up key', { ...anna.seat, token: 'nonsense' }], ['somebody else\'s name', { ...anna.seat, mid: nikos.id }], ['no such group', { gid: 'ZZZZZZ', mid: 'x', token: 'y' }], ['nonsense', 'x']]) {
    const r = await make(seat);
    assert.deepEqual([r.status, r.body.error], [403, 'members_only'], why);
  }
  assert.equal((await make(nikos.seat)).status, 200);
  await anna.say('kick', { id: nikos.id });
  assert.equal((await make(nikos.seat)).status, 403, 'not after they were removed');
});

test('20. the admin makes a second one, and only an admin can', async () => {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await nikos.say('boss', { id: maria.id, on: true });
  assert.equal(anna.sees(maria).admin, false);
  await anna.say('boss', { id: nikos.id, on: true });
  assert.deepEqual([nikos.me.admin, maria.sees(nikos).admin], [true, true]);
  await nikos.say('kick', { id: maria.id });
  assert.ok(maria.last('out'));
  await anna.say('boss', { id: nikos.id, on: false });
  assert.equal(nikos.me.admin, false);
  await anna.say('boss', { id: anna.id, on: false });
  assert.equal(anna.me.admin, true, 'the last one can\'t step down');
});

test('20. the admin\'s phone is gone: after 30 days whoever has been there longest looks after the group too', async () => {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await anna.close();
  const days = async (n) => { for (let i = 0; i < n; i++) { await cloud.pass(DAY); for (const p of [nikos, maria]) { await p.close(); await p.open(); } } };
  await days(28);
  assert.equal(nikos.me.admin, false);
  await days(4);
  assert.deepEqual([nikos.me.admin, maria.me.admin], [true, false]);
  assert.equal(maria.sees(anna).admin, true, 'and whoever began it is still one when they come back');
  await nikos.say('recode');
  assert.ok(maria.last('group'));
});

test('20. nobody takes over from an admin who is there, or in a group that nobody opens', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  for (let i = 0; i < 40; i++) { await cloud.pass(DAY); await anna.close(); await anna.open(); }
  await nikos.close(); await nikos.open();
  assert.equal(nikos.me.admin, false);
  const other = new Cloud(), [a, b] = await crew(other, 'Άννα', 'Νίκος');
  await a.close(); await b.close();
  await other.pass(60 * DAY);
  await a.open();
  assert.equal(a.sees(b).admin, false);
});

test('28. a place is changed or deleted by whoever added it, or by an admin', async () => {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία'), place = { icon: 'home', lat: HOME[0], lon: HOME[1], r: 150 };
  await nikos.say('place', { name: 'Νίκος', ...place });
  const { id } = maria.last('places').list[0], names = () => anna.last('places').list.map((p) => p.name);
  await maria.say('place', { id, name: 'Δικό μου', ...place });
  await maria.say('unplace', { id });
  assert.deepEqual([names(), maria.log.filter((d) => d.t === 'oops').map((d) => d.why)], [['Νίκος'], ['notyours', 'notyours']]);
  await nikos.say('place', { id, name: 'Σπίτι', ...place });
  assert.deepEqual(names(), ['Σπίτι']);
  await anna.say('place', { id, name: 'Σπίτι του Νίκου', ...place });
  assert.deepEqual(names(), ['Σπίτι του Νίκου']);
  await nikos.say('leave', { places: false });                             // left behind: it belongs to everybody
  await maria.say('place', { id, name: 'Καφέ', ...place });
  assert.deepEqual(names(), ['Καφέ']);
  await maria.say('unplace', { id });
  assert.deepEqual(names(), []);
});

test('30. "sign out my other devices": a lost phone is out at once, and this one stays', async () => {
  const cloud = new Cloud(), [anna, lost] = await crew(cloud, 'Άννα', 'Νίκος');
  await lost.link(); await lost.listen(); await lost.subscribe('lost');
  await lost.say('ticket'); const { ticket } = lost.last('ticket'), here = new Person(cloud, (await cloud.fetch('/api/claim', { body: { ticket } })).body);
  await here.open();
  await lost.say('ticket'); const second = lost.last('ticket').ticket;
  assert.equal(here.id, lost.id);
  assert.equal(here.state.me.devices, 2);
  await here.say('alone');
  assert.deepEqual([lost.ws.closed, lost.line.closed, here.ws.closed], [4001, 4001, undefined]);
  const again = new Person(cloud, lost.seat);
  await again.open();
  assert.equal(again.ws.closed, 4001, 'its key opens nothing any more');
  assert.equal((await lost.report({ _type: 'location', lat: 1, lon: 1, acc: 5, tst: clock() / 1000 })).status, 404, 'nor its private link');
  assert.equal((await cloud.fetch('/api/claim', { body: { ticket: second } })).status, 404, 'nor a link it had made for another device');
  assert.deepEqual([here.me.devices, here.me.ot], [1, false]);
  await anna.say('sos', { on: true });
  assert.equal(cloud.pushes.filter((p) => p.to === 'lost').length, 0, 'and it gets no alerts');
  await here.say('loc', at(...HOME));
  assert.equal(anna.sees(here).loc.lat, HOME[0]);
});

test('30. pressed on the phone that reports in the background: that goes on', async () => {
  const cloud = new Cloud(), [, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.listen();
  await nikos.say('ticket'); const pc = new Person(cloud, (await cloud.fetch('/api/claim', { body: { ticket: nikos.last('ticket').ticket } })).body);
  await pc.open();
  await nikos.say('alone', { line: nikos.url });
  assert.deepEqual([pc.ws.closed, nikos.line.closed], [4001, undefined]);
  assert.equal((await nikos.report({ _type: 'location', lat: 1, lon: 1, acc: 5, tst: clock() / 1000 })).status, 200);
  await nikos.say('alone', { line: '/ot/ABCDEF/somebody-elses-old-link-x' });
  assert.equal(nikos.line.closed, 4001, 'but not a link that another device holds');
});

// ───────────── 24. a choice made without a signal goes out from the background ─────────────

const mode = (how, age = 0, more) => ({ _type: 'mode', mode: how, age: age / 1000, ...more });

test('24. paused without a signal, and the app is closed: the phone says so itself once there is one', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.say('loc', at(...HOME));
  await nikos.link(); await nikos.close();
  await cloud.pass(HOUR);
  await nikos.report(mode('paused', 40 * MIN));
  assert.deepEqual([anna.sees(nikos).mode, anna.sees(nikos).loc], ['paused', null]);
  await nikos.report(mode('precise', 0));
  assert.equal(anna.sees(nikos).mode, 'precise');
  await nikos.report(mode('paused', 0, { until: clock() + 2 * HOUR, back: 'approx' }));
  await cloud.pass(3 * HOUR);
  assert.equal(anna.sees(nikos).mode, 'approx', 'a timed pause ends by itself');
});

test('24. an older choice never takes the place of a newer one, whichever way it comes', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link();
  await nikos.say('mode', { mode: 'approx' });
  await cloud.pass(MIN);
  await nikos.report(mode('paused', 10 * MIN));                             // chosen before that, and only now it got out
  assert.equal(anna.sees(nikos).mode, 'approx');
  await nikos.report(mode('paused', 5e3));
  assert.equal(anna.sees(nikos).mode, 'paused');
  await cloud.pass(10e3);
  await nikos.say('mode', { mode: 'approx', age: 30e3 });                   // the page had it waiting for half a minute
  assert.equal(anna.sees(nikos).mode, 'paused');
  await nikos.say('mode', { mode: 'approx' });
  assert.equal(anna.sees(nikos).mode, 'approx');
});

test('24. during an SOS the choice waits, as it does from the page', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link();
  await nikos.say('sos', { on: true, loc: at(...HOME) });
  await nikos.report(mode('paused'));
  assert.deepEqual([anna.sees(nikos).mode, anna.sees(nikos).loc.lat], ['precise', HOME[0]]);
  await nikos.say('sos', { on: false });
  assert.equal(anna.sees(nikos).mode, 'paused');
});

test('27. a phone that makes its position up: friends hear so and keep the last real one, also in an SOS', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.listen(); await nikos.close();
  await nikos.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 9, tst: clock() / 1000 });
  await cloud.pass(MIN);
  await nikos.report({ _type: 'gps', why: 'mock' });
  assert.deepEqual([anna.sees(nikos).lost, anna.sees(nikos).loc.lat], ['mock', HOME[0]]);
  await nikos.report({ _type: 'sos', on: true });
  assert.deepEqual([anna.sees(nikos).lost, anna.sees(nikos).loc.lat, !!anna.sees(nikos).sos], ['mock', HOME[0], true]);
});
