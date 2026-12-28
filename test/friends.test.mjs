// What friends can do for each other: write, be told when somebody doesn't arrive or doesn't move, ring a lost phone, see how somebody drives.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, stroll, clock, MIN, HOUR, DAY } from './cloud.mjs';

const HOME = [39.36, 22.94], SCHOOL = [39.37, 22.95];
const chat = (p) => { const s = p.state.chat.map((e) => e.text).reverse(); return [...s, ...p.log.filter((d) => d.t === 'chat').map((d) => d.e.text)]; };
const events = (p, type) => p.log.filter((d) => d.t === 'event' && d.e.type === type).map((d) => d.e);
const rings = (p) => p.heard.filter((d) => d.title).map((d) => d.type);
async function sit(cloud, p, [lat, lon], min = 5) { for (let i = 0; i < min; i++) { await p.say('loc', at(lat, lon, { spd: 0 })); await cloud.pass(MIN); } }
/** The next time it is so late in Athens. */
const next = (hhmm) => { for (let ts = Math.ceil(clock() / MIN) * MIN + MIN; ; ts += MIN) if (new Date(ts).toLocaleTimeString('en-GB', { timeZone: 'Europe/Athens', hour: '2-digit', minute: '2-digit' }) === hhmm) return ts; };

test('words for everybody and words for one: only those two read them, also after opening the app again, and phones ring with the text', async () => {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await nikos.link(); await nikos.listen(); await nikos.close();
  await maria.subscribe(); await maria.close();
  await anna.say('chat', { text: 'Πάμε για καφέ;', n: 'a1' });
  await anna.say('chat', { text: 'Πάμε για καφέ;', n: 'a1' });              // the first answer got lost
  await anna.say('chat', { text: 'Μόνο για σένα', to: nikos.id, n: 'a2' });
  assert.deepEqual(chat(anna).filter((x, i, l) => l.indexOf(x) === i), ['Πάμε για καφέ;', 'Μόνο για σένα']);
  await nikos.open(); await maria.open();
  assert.deepEqual(chat(nikos), ['Πάμε για καφέ;', 'Μόνο για σένα']);
  assert.deepEqual(chat(maria), ['Πάμε για καφέ;']);
  assert.ok(![...nikos.state.events, ...maria.state.events].some((e) => e.type === 'chat'), 'not among the arrivals');
  const rang = nikos.heard.filter((d) => d.type === 'chat');
  assert.deepEqual(rang.map((d) => [d.title, d.body]), [['Παρέα', 'Άννα: Πάμε για καφέ;'], ['Άννα', 'Μόνο για σένα']]);
  assert.match(rang[0].url, /&c=all$/);
  assert.ok(rang[1].url.endsWith(`&c=${anna.id}`));
  assert.deepEqual(maria.pushed.map((d) => d.body), ['Άννα: Πάμε για καφέ;'], 'and not what was for somebody else');
  await maria.say('chat', { text: ' ', to: anna.id }); await maria.say('chat', { text: 'x', to: maria.id }); await maria.say('chat', { text: 'y', to: 'nobody' });
  assert.ok(!maria.log.some((d) => d.t === 'chat'), 'nothing to nobody');
  assert.ok(!anna.log.some((d) => d.t === 'event' && d.e.type === 'chat'), 'an older page would show an empty line in the news');
  await cloud.pass(7 * DAY + 20 * MIN);
  await anna.open();
  assert.deepEqual(anna.state.chat, [], 'gone after a week, like the rest');
});

test('a phone without internet gets every message once it is back, not only the last', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.listen(); await nikos.close();
  nikos.line.close();
  await cloud.pass(MIN);
  for (const text of ['ένα', 'δύο', 'τρία']) await anna.say('chat', { text, to: nikos.id });
  await cloud.pass(10 * HOUR);                                              // off for the whole night
  await nikos.listen();
  assert.deepEqual(nikos.heard.filter((d) => d.type === 'chat').map((d) => d.body), ['ένα', 'δύο', 'τρία']);
});

test('somebody leaves the group: what they wrote goes with them', async () => {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await nikos.say('chat', { text: 'σε όλους' }); await maria.say('chat', { text: 'στον Νίκο', to: nikos.id });
  await cloud.fetch('/api/leave', { body: { g: nikos.seat.gid, m: nikos.id, token: nikos.seat.token } }).catch(() => {});
  await anna.say('kick', { id: nikos.id });
  await maria.open();
  assert.deepEqual(maria.state.chat, [], 'and what was written to them');
});

test('"tell me if he isn\'t at school by nine": told if not, not told if he is or has been, and he can read that it exists', async () => {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await anna.say('place', { name: 'Σχολή', icon: 'school', lat: SCHOOL[0], lon: SCHOOL[1], r: 120 });
  const place = anna.last('places').list[0].id;
  await sit(cloud, nikos, HOME);
  await anna.say('watch', { of: nikos.id, kind: 'late', place, at: next('09:00'), time: '09:00', tz: 'Europe/Athens', days: [0, 1, 2, 3, 4, 5, 6] });
  assert.equal(anna.me.watches.length, 1);
  assert.deepEqual([nikos.me.watched[0].byName, nikos.me.watched[0].placeName, nikos.me.watched[0].time], ['Άννα', 'Σχολή', '09:00']);
  assert.equal(maria.me.watched.length + maria.me.watches.length, 0);
  assert.equal(events(nikos, 'watch').length, 1); assert.equal(events(maria, 'watch').length, 0);
  // The first morning he stays in bed.
  await cloud.pass(next('08:50') - clock()); await sit(cloud, nikos, HOME, 9);
  assert.equal(events(anna, 'late').length, 0);
  await cloud.pass(3 * MIN);
  assert.deepEqual(events(anna, 'late').map((e) => [e.name, e.place, e.time, e.blind]), [['Νίκος', 'Σχολή', '09:00', undefined]]);
  assert.equal(events(maria, 'late').length, 0);
  // The second he is there, and leaves again before nine.
  await cloud.pass(next('08:00') - clock());
  await stroll(cloud, nikos, HOME, SCHOOL, 40); await sit(cloud, nikos, SCHOOL, 6);
  await stroll(cloud, nikos, SCHOOL, HOME, 40);
  await cloud.pass(next('09:00') + 5 * MIN - clock());
  assert.equal(events(anna, 'late').length, 1, 'he had been there');
  assert.equal(anna.me.watches[0].at, next('09:00'), 'and tomorrow again');
  await maria.say('unwatch', { id: anna.me.watches[0].id });
  assert.equal(anna.me.watches.length, 1, 'it is nobody else\'s business');
  await anna.say('unplace', { id: place });
  assert.deepEqual([anna.me.watches, nikos.me.watched], [[], []], 'without the place it means nothing');
});

test('whoever a "tell me if" is about can say no: it is gone, and whoever asked for it hears that', async () => {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await anna.subscribe();
  await anna.say('watch', { of: nikos.id, kind: 'still', hours: 12 });
  assert.equal(nikos.me.watched.length, 1);
  await anna.close();
  await nikos.say('unwatch', { id: nikos.me.watched[0].id });
  assert.equal(nikos.me.watched.length, 0);
  assert.match(anna.pushed.at(-1).title, /Νίκος: δεν θέλει ειδοποίηση/);
  await anna.open();
  assert.equal(anna.state.me.watches.length, 0);
  assert.equal(anna.state.events[0].type, 'nowatch');
  assert.ok(!maria.log.some((d) => d.e?.type === 'nowatch'), 'that is between the two');
});

test('"by nine" stays nine when the clocks change, on the days that were chosen, and one without days is for once', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await anna.close(); await nikos.close();
  await cloud.pass(Date.parse('2027-03-25T12:00:00Z') - clock());            // a Thursday; the clocks change on Sunday the 28th
  await anna.open(); await nikos.open();
  await anna.say('place', { name: 'Σχολή', icon: 'school', lat: SCHOOL[0], lon: SCHOOL[1], r: 120 });
  const place = anna.last('places').list[0].id;
  await anna.say('watch', { of: nikos.id, kind: 'late', place, at: next('09:00'), time: '09:00', tz: 'Europe/Athens', days: [5, 1] });
  await anna.say('watch', { of: nikos.id, kind: 'late', place, at: next('10:00'), time: '10:00', tz: 'Europe/Athens', days: [] });
  await cloud.pass(5 * DAY);
  const told = events(anna, 'late');
  assert.deepEqual(told.map((e) => new Date(e.ts).toISOString().slice(0, 13)), ['2027-03-26T07', '2027-03-26T08', '2027-03-29T06']);
  assert.ok(told.every((e) => e.blind), 'nobody knows where he is, and it says so');
  assert.equal(anna.me.watches.length, 1);
  assert.equal(new Date(anna.me.watches[0].at).toISOString(), '2027-04-02T06:00:00.000Z');
});

test('"tell me if she hasn\'t moved for twelve hours": once, and again only after she has been out', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.listen(); await nikos.close();
  const here = async (h) => { for (let i = 0; i < h * 6; i++) { await nikos.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 9, vel: 0, tst: clock() / 1000 }); await cloud.pass(10 * MIN); } };
  await here(1);
  await anna.say('watch', { of: nikos.id, kind: 'still', hours: 12 });
  await anna.say('watch', { of: nikos.id, kind: 'still', hours: 8 });
  assert.equal(anna.me.watches.length, 1, 'one is enough');
  await here(10);
  assert.equal(events(anna, 'still').length, 0);
  await here(16);
  assert.deepEqual(events(anna, 'still').map((e) => e.hours), [12], 'said once');
  await nikos.open();
  await stroll(cloud, nikos, HOME, [39.364, 22.94], 5);
  await nikos.close();
  for (let i = 0; i < 80; i++) { await nikos.report({ _type: 'location', lat: 39.364, lon: 22.94, acc: 9, vel: 0, tst: clock() / 1000 }); await cloud.pass(10 * MIN); }
  assert.equal(events(anna, 'still').length, 2);
});

test('a lost phone rings: not more than once a minute, never an hour later, and only if its owner lets others do that', async () => {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await nikos.link(); await nikos.listen(); await nikos.close();
  await anna.say('buzz', { to: nikos.id });
  assert.deepEqual([anna.last('buzzed').ok, nikos.heard.filter((d) => d.type === 'buzz').length], [true, 1]);
  await anna.say('buzz', { to: nikos.id });
  assert.deepEqual([anna.last('buzzed').why, nikos.heard.filter((d) => d.type === 'buzz').length], ['soon', 1]);
  nikos.line.close();
  await cloud.pass(2 * MIN);
  await anna.say('buzz', { to: nikos.id });
  assert.equal(anna.last('buzzed').ok, false);
  await cloud.pass(10 * MIN);
  const n = nikos.heard.length;
  await nikos.listen();
  assert.ok(!nikos.heard.slice(n).some((d) => d.type === 'buzz'), 'nobody is looking for it any more');
  await nikos.open();
  await nikos.say('me', { prefs: { buzz: false } });
  await cloud.pass(2 * MIN);
  await anna.say('buzz', { to: nikos.id });
  assert.equal(anna.last('buzzed').why, 'off');
  await nikos.close();
  await maria.close();
  await anna.say('buzz', { to: maria.id });
  assert.equal(anna.last('buzzed').why, 'silent');
});

test('somebody\'s arrivals can be switched off, only for whoever doesn\'t want them', async () => {
  const cloud = new Cloud(), [anna, nikos, maria] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await anna.say('place', { name: 'Σχολή', icon: 'school', lat: SCHOOL[0], lon: SCHOOL[1], r: 120 });
  for (const p of [anna, maria]) await p.subscribe();
  await anna.say('mute', { of: nikos.id, on: true });
  assert.deepEqual(anna.me.prefs.mutes, [nikos.id]);
  await anna.close(); await maria.close();
  await sit(cloud, nikos, HOME); await stroll(cloud, nikos, HOME, SCHOOL, 40); await sit(cloud, nikos, SCHOOL, 6);
  assert.deepEqual([anna.pushed.length, maria.pushed.map((d) => d.title)], [0, ['Νίκος έφτασε']]);
});

test('a telephone number is there for friends if somebody wants that, and is gone when they take it away', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  assert.equal('phone' in anna.sees(nikos), false);
  await nikos.say('me', { phone: '+30 691 234-5678' });
  assert.equal(anna.sees(nikos).phone, '+306912345678');
  for (const bad of ['112', '199', 'javascript:1', '']) { await nikos.say('me', { phone: bad }); assert.equal('phone' in anna.sees(nikos), false, bad); }
});

test('how somebody drives: friends see it only if they want that, and switching it off deletes it', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), trip = { _type: 'drive', from: clock() - HOUR, min: 42, km: 38.27, top: 121.4, fast: 0, hand: 65, brakes: 2, jumps: 1 };
  await nikos.link(); await nikos.listen();
  await nikos.report(trip);
  await anna.say('drives', { of: nikos.id });
  assert.equal(anna.last('drives'), undefined, 'nobody has said yes');
  await nikos.say('me', { prefs: { drive: true } });
  assert.equal(anna.sees(nikos).drive, 1);
  await nikos.report(trip); await nikos.report(trip); await nikos.report({ ...trip, from: clock() - 3 * HOUR, km: 1e9 });
  await anna.say('drives', { of: nikos.id });
  assert.deepEqual(anna.last('drives').list, [{ ts: trip.from, min: 42, km: 38.3, top: 121, fast: 0, hand: 65, brakes: 2, jumps: 1 }]);
  await nikos.say('me', { prefs: { drive: false } });
  assert.equal(cloud.sql(anna.seat.gid, 'SELECT COUNT(*) AS n FROM drives')[0].n, 0);
});

test('a group from before version 2.5 has all of this at once, and loses nothing', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), gid = anna.seat.gid;
  await anna.say('checkin', { text: 'από παλιά' });
  for (const q of ['DROP TABLE watches', 'DROP TABLE drives', "UPDATE meta SET v = '4' WHERE k = 'schema'"]) cloud.sql(gid, q);
  cloud.sleep(gid);
  await anna.open(); await nikos.open();
  assert.ok(anna.state.events.some((e) => e.text === 'από παλιά'));
  await anna.say('watch', { of: nikos.id, kind: 'still', hours: 8 });
  cloud.sleep(gid);
  await anna.open();
  assert.equal(anna.state.me.watches.length, 1, 'and it is still there after the group has slept');
});

test('"keep an eye on me": all is well in time and nobody is bothered; no word, and friends are told, with a reminder first', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.listen(); await nikos.close();
  await anna.link(); await anna.listen();
  await anna.say('guard', { min: 30, note: 'Γυρίζω με τα πόδια', n: 'g1' });
  await anna.say('guard', { min: 30, note: 'Γυρίζω με τα πόδια', n: 'g1' });
  assert.equal(anna.me.guard.until, clock() + 30 * MIN);
  await cloud.pass(20 * MIN);
  await anna.say('guard', { on: false, n: 'g2' });
  await cloud.pass(20 * MIN);
  assert.deepEqual([rings(nikos), rings(anna)], [[], []], 'she was home in time');
  await anna.say('guard', { min: 30, n: 'g3' });
  await anna.say('guard', { more: 15, n: 'g4' });
  await anna.close();
  await cloud.pass(42 * MIN);
  assert.deepEqual([rings(nikos), rings(anna)], [[], []]);
  await cloud.pass(1.5 * MIN);
  assert.deepEqual([rings(anna), rings(nikos)], [['soon'], []], 'first she is reminded');
  await cloud.pass(2 * MIN);
  assert.deepEqual(rings(nikos), ['unsafe']);
  await nikos.open();
  assert.ok(nikos.sees(anna).guard.over);
  await cloud.pass(HOUR);
  assert.deepEqual(rings(nikos), ['unsafe'], 'once');
  await anna.open(); await anna.say('guard', { on: false, n: 'g5' });
  assert.equal(nikos.sees(anna).guard, undefined);
  assert.equal(nikos.log.filter((d) => d.t === 'event' && d.e.type === 'fine').length, 1);
  // Written without a signal, and by now it would have been over.
  await anna.say('guard', { min: 15, n: 'g6', age: 40 * MIN });
  assert.equal(anna.me.guard, null);
});

test('a link for somebody outside the group: one person, nothing about the others, and it ends by itself or at once', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), see = async (url) => (await cloud.fetch('/api/see', { body: { key: url.split('#')[1] } })).body;
  await sit(cloud, anna, HOME, 2); await sit(cloud, nikos, SCHOOL, 1);
  await anna.say('share', { min: 60 });
  const { url, until } = anna.last('shared');
  assert.match(url, /^https:\/\/[^/]+\/live#\w{6}[\w-]{24}$/);
  const seen = await see(url);
  assert.deepEqual([seen.name, seen.until, seen.loc.lat, seen.loc.bat], ['Άννα', until, HOME[0], null]);
  assert.ok(!JSON.stringify(seen).includes('Νίκος') && !JSON.stringify(seen).includes(nikos.id) && !JSON.stringify(seen).includes(anna.id));
  assert.ok(!nikos.log.some((d) => JSON.stringify(d).includes(String(until))), 'nor does the group hear of it');
  assert.equal((await see(url.slice(0, -1) + (url.endsWith('x') ? 'y' : 'x'))).error, 'over');
  await anna.say('mode', { mode: 'approx' });
  assert.ok(Math.abs((await see(url)).loc.lat - HOME[0]) > 1e-4 || (await see(url)).loc.acc === 1000, 'as rough as for friends');
  await anna.say('mode', { mode: 'paused', until: 0 });
  assert.equal((await see(url)).loc, null);
  await anna.say('mode', { mode: 'precise' });
  await cloud.pass(61 * MIN);
  assert.deepEqual([(await see(url)).error, anna.me.share], ['over', 0]);
  await anna.say('share', { min: 60 });
  const again = anna.last('shared').url;
  assert.notEqual(again, url);
  await anna.say('share', {});
  assert.equal((await see(again)).error, 'over');
});

test('somebody lands after a flight: said once, and neither a wrong position nor a fast car is a flight', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), landed = () => events(anna, 'landed').map((e) => e.km), SKG = [40.52, 22.97], ATH = [37.94, 23.95];
  await sit(cloud, nikos, SKG, 5);
  await cloud.pass(55 * MIN);                                               // phone switched to flight mode
  await sit(cloud, nikos, ATH, 6);
  assert.equal(landed().length, 1); assert.ok(Math.abs(landed()[0] - 299) < 12, `${landed()}`);
  // One position from the other end of the country, and back again.
  await cloud.pass(40 * MIN);
  await nikos.say('loc', at(...SKG, { spd: 0 })); await cloud.pass(30e3);
  await sit(cloud, nikos, ATH, 8);
  assert.equal(landed().length, 1, 'that was a mistake');
  await stroll(cloud, nikos, ATH, [ATH[0] + 0.12, ATH[1]], 160);
  await sit(cloud, nikos, [ATH[0] + 0.12, ATH[1]], 5);
  assert.equal(landed().length, 1);
});

test('an answer written in the notice arrives like any other message, and an SOS after a crash says what it is', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await nikos.link(); await nikos.listen(); await nikos.close();
  await anna.link(); await anna.listen(); await anna.close();
  await nikos.report({ _type: 'chat', text: 'έρχομαι', to: anna.id, n: 'r1', age: 3 }); await nikos.report({ _type: 'chat', text: 'έρχομαι', to: anna.id, n: 'r1', age: 9 });
  assert.deepEqual(anna.heard.filter((d) => d.type === 'chat').map((d) => [d.title, d.body]), [['Νίκος', 'έρχομαι']]);
  await nikos.report({ _type: 'sos', on: true, crash: 1, lat: HOME[0], lon: HOME[1], acc: 9, tst: clock() / 1000 });
  assert.match(anna.heard.filter((d) => d.type === 'sos').at(-1).body, /Πιθανό τρακάρισμα/);
  await anna.open();
  assert.equal(anna.sees(nikos).crash, 1);
  await nikos.report({ _type: 'sos', on: false });
  assert.equal(anna.sees(nikos).crash, undefined);
});

test('"roughly, for an hour": friends see it roughly until then and exactly afterwards, also with an SOS in between', async () => {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος');
  await sit(cloud, nikos, HOME, 3);
  await nikos.say('mode', { mode: 'approx', until: clock() + HOUR });
  assert.deepEqual([anna.sees(nikos).mode, nikos.me.sharp], ['approx', clock() + HOUR]);
  await sit(cloud, nikos, HOME, 50);
  assert.equal(anna.sees(nikos).loc.acc, 1000);
  await sit(cloud, nikos, HOME, 14);
  assert.deepEqual([anna.sees(nikos).mode, anna.sees(nikos).loc.acc < 50, nikos.me.sharp], ['precise', true, 0]);
  // Without a limit it stays, and one that was chosen without a signal and is over by now changes nothing.
  await nikos.say('mode', { mode: 'approx', until: 0 });
  await sit(cloud, nikos, HOME, 90);
  assert.equal(anna.sees(nikos).mode, 'approx');
  await nikos.say('mode', { mode: 'approx', until: clock() + 30 * MIN });
  await cloud.pass(10 * MIN);
  await nikos.say('sos', { on: true });
  await cloud.pass(40 * MIN);
  assert.equal(anna.sees(nikos).mode, 'precise', 'the SOS shows it anyway');
  await nikos.say('sos', { on: false });
  await cloud.pass(MIN);
  assert.equal(anna.sees(nikos).mode, 'precise', 'and the half hour is over');
  await nikos.say('mode', { mode: 'approx', until: clock() + 30 * MIN });
  await nikos.say('mode', { mode: 'paused', until: 0 });
  await cloud.pass(HOUR);
  assert.equal(anna.sees(nikos).mode, 'paused', 'a later choice counts, not the clock of the one before');
});

test('a group for a day: everybody is out when it is over, and nothing of it is left', async () => {
  const cloud = new Cloud(), [anna] = await crew(cloud, 'Άννα'), seat = { gid: anna.seat.gid, mid: anna.id, token: anna.seat.token };
  const made = (await cloud.fetch('/api/groups', { body: { group: 'Εκδρομή', name: 'Άννα', lasts: 1, seat } })).body;
  assert.ok(made.gid, JSON.stringify(made));
  const g = cloud.group(made.gid);
  assert.ok(Math.abs(g.about().ends - clock() - DAY) < MIN);
  await cloud.pass(23 * HOUR);
  assert.equal(cloud.group(made.gid).members.size, 1);
  await cloud.pass(2 * HOUR);
  assert.equal(cloud.group(made.gid).exists, false);
  await anna.open();
  assert.equal(anna.state.members.length, 1, 'and the other one stays');
  assert.equal(anna.state.group.ends, undefined);
});
