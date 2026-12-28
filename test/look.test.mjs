// Every screen, looked at for things on top of each other, sticking out, or wider than the phone.
// Long names, a narrow phone and both languages, because that is where it breaks first.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, at, clock, stroll, MIN } from './cloud.mjs';
import { start, stop, world, open, wait, until, seatOf, mess } from './browser.mjs';

void Cloud; void stroll;
const HOME = [39.36, 22.94];
const chrome = await start();
const need = { skip: chrome ? false : 'needs Chrome, see CHROME in test/browser.mjs', timeout: 170000 };
after(async () => { await stop(); setTimeout(() => process.exit(), 50).unref(); });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

/** As if a button with this on it had been pressed. */
const press = (p, what) => p.evaluate((a) => { const b = document.createElement('button'); b.type = 'button'; Object.assign(b.dataset, a); ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(b); b.click(); b.remove(); }, what);
const shut = (p) => p.evaluate(() => { for (const d of [...document.querySelectorAll('dialog[open]')].reverse()) d.close(); });

/** Goes from screen to screen and writes down what is wrong with each. `list`: [name, what to press or a function, …]. */
async function tour(p, list) {
  const all = [];
  for (const [name, ...steps] of list) {
    for (const s of steps) { if (typeof s === 'function') await s(); else await press(p, s); await wait(170); }
    for (const w of await mess(p)) all.push(`${name}: ${w}`);
    await shut(p);
    await wait(30);
  }
  return all;
}

/** A group with long names, and something of everything in it. */
async function full() {
  const { cloud, net } = await world(), people = await crew(cloud, 'Κωνσταντίνος Αλέξανδρος', 'Παναγιώτα-Χαραλαμπία Μ', 'Νίκος', 'Μαρία', 'Ελευθερία Παπαδοπούλου'), [me, a, b, c, d] = people;
  await me.say('place', { name: 'Γυμναστήριο δίπλα στο φαρμακ', icon: 'gym', lat: HOME[0], lon: HOME[1], r: 150 });
  await me.say('place', { name: 'Σπίτι', icon: 'home', lat: 39.38, lon: 22.96, r: 80 });
  for (const x of [me, a, b, c]) await x.say('loc', at(...HOME, { spd: 0 }));
  for (const x of [a, b]) { await x.link(); await x.listen(7); await x.line.send(JSON.stringify({ _type: 'alive', lack: x === a ? 'battery,full' : 'dnd', deaf: x === b })); await x.close(); }
  await c.subscribe(); await c.close(); await d.close();
  await a.open(); await a.say('chat', { text: 'Παιδιά, θα αργήσω λίγο, είμαι ακόμα στο Πανεπιστήμιο και μετά περνάω από το σουπερμάρκετ' }); await a.say('chat', { text: 'οκ', to: me.id });
  await me.say('chat', { text: 'Δεν πειράζει, σε περιμένουμε στην πλατεία!' });
  await a.say('watch', { of: me.id, kind: 'late', place: [...cloud.group(me.seat.gid).places.keys()][0], time: '21:30', days: [1, 2, 3, 4, 5], off: 0 });
  return { cloud, net, me, a, b, c, d };
}

const inside = ({ cloud, me, a, c }) => [
  ['people'], ['news', { do: 'tab', v: 'news' }], ['places', { do: 'tab', v: 'places' }], ['messages', { do: 'tab', v: 'chat' }], ['one friend', { do: 'tab', v: 'people' }, { do: 'person', id: a.id }], ['me', { do: 'person', id: me.id }],
  ['invite', { do: 'invite' }], ['who sees me', { do: 'mode' }], ['say something', { do: 'checkin' }], ['a link for others', { do: 'liveLink' }], ['keep an eye on me', { do: 'guard' }],
  ['tell me if they are late', { do: 'watch', id: a.id }], ['tell me if they don\'t move', { do: 'watch', id: a.id }, { do: 'watchKind', v: 'still' }], ['driving', { do: 'drives', id: me.id }],
  ['SOS', { do: 'sos' }], ['ready for an SOS', { do: 'ready' }], ['test', { do: 'sos' }, { do: 'drill' }], ['settings', { do: 'settings' }], ['my profile', { do: 'profile' }], ['name of the group', { do: 'rename' }], ['leave', { do: 'leave' }],
  ['groups', { do: 'groups' }], ['another device', { do: 'other' }], ['background', { do: 'background' }], ['emoji', { do: 'emojiMore', id: a.id }], ['a new place', { do: 'addPlace' }],
  ['a friend\'s SOS', async () => { await c.open(); await c.say('sos', { on: true, loc: at(...HOME) }); await wait(300); }],
  ['my own SOS', async () => { await c.say('sos', { on: false }); await me.say('sos', { on: true, loc: at(...HOME) }); await a.report({ _type: 'got', of: me.id }); await wait(300); }], ['each friend during my SOS', { do: 'ready' }],
  ['after an SOS', async () => { await me.say('sos', { on: false }); await cloud.settle(); await wait(200); }],
];
const outside = (p, me, cloud) => [
  ['hello'], ['the code', { do: 'haveCode' }], ['"next" with nothing typed', async () => { await p.locator('form[data-form=code]').evaluate((f) => f.requestSubmit()); await wait(300); assert.equal(await p.locator('#pin').count(), 1, 'it waits for the four digits'); }], ['a wrong code', async () => { await p.fill('#pin', '0000'); await wait(500); }],
  ['a link instead', { do: 'codeKind' }], ['somebody who may not open a group', { do: 'stepBack' }, { do: 'create' }],
  ['joining', async () => { const code = me.state.group.code; await p.evaluate((c) => { location.hash = `#join=${c}`; }, code); await wait(500); }],
];

for (const [name, options] of [
  ['the Android app, a narrow phone, Greek', { size: [360, 740], native: { v: 7, app: 7, full: false, dnd: true, battery: false } }],
  ['the Android app, the narrowest phone, English', { size: [320, 640], lang: 'en-GB', native: { v: 7, app: 7, full: true, dnd: false } }],
  ['an iPhone, Greek', { size: [375, 667], agent: IPHONE }],
  ['a browser on Android, Greek', { size: [412, 915], agent: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' }],
]) {
  test(`nothing is on top of anything else, or sticks out: the first screens in ${name}`, need, async () => {
    const { cloud, net } = await world(), [me] = await crew(cloud, 'Κωνσταντίνος Αλέξανδρος', 'Παναγιώτα-Χαραλαμπία Μ', 'Νίκος', 'Μαρία', 'Ελευθερία Παπαδοπούλου');
    const p = await open(net, { at: null, ...options });
    await until(() => p.locator('[data-do=create]').count());
    assert.deepEqual(await tour(p, outside(p, me, cloud)), []);
    assert.deepEqual(p.errors, []);
  });

  test(`the same for all other screens in ${name}`, need, async () => {
    const w = await full(), seat = seatOf(w.me);
    Object.assign(seat.seats[0], { asked: 1, ...(options.native && { bg: true, link: 'x' }) });
    const p = await open(w.net, { storage: seat, ...options });
    assert.ok(await until(() => p.locator('.self').count()));
    await wait(400);
    assert.deepEqual(await tour(p, inside(w)), []);
    assert.deepEqual(p.errors, []);
  });
}

for (const [lang, size] of [['el-GR', [360, 740]], ['en-GB', [320, 640]], ['el-GR', [430, 932]]]) {
  test(`the very first group on a new server, ${lang}, ${size[0]} wide`, need, async () => {
    const { net } = await world(), p = await open(net, { at: null, lang, size, native: { v: 7, app: 7 } });
    await until(() => p.locator('[data-do=create]').count());
    assert.deepEqual(await tour(p, [['a new group', { do: 'create' }], ['with names', async () => { await p.fill('#whoName', 'Κωνσταντίνος Αλέξανδρος'); await p.fill('#groupName', 'Οικογένεια και φίλοι από το χωριό'); }], ['for a week', { do: 'lasts', v: '7' }]]), []);
    assert.equal(await p.locator('form[data-form=create]').count(), 1);
    const [title, button] = [await p.locator('form.step h1').boundingBox(), await p.locator('form.step .btn.main').boundingBox()];
    assert.ok(button.y > title.y + title.height + 200 && button.width > size[0] * 0.8, 'one below the other, and the button as wide as the screen');
  });
}

test('setting the Android app up, one permission at a time', need, async () => {
  const { cloud, net } = await world(), [me] = await crew(cloud, 'Κωνσταντίνος Αλέξανδρος');
  const p = await open(net, { storage: seatOf(me), size: [360, 740], native: { v: 7, app: 7, loc: 'none', alerts: false, battery: false, on: false, maker: 'samsung' }, at: null }), all = [];
  assert.ok(await until(() => p.locator('dialog [data-do=nativeAsk]').count()));
  for (const s of [{}, { loc: 'use' }, { loc: 'always' }, { alerts: true }, { battery: true }]) {
    await p.evaluate((x) => { Object.assign(__state, x); nativeChanged(); }, s);
    await wait(200);
    all.push(...(await mess(p)).map((x) => `${JSON.stringify(s)}: ${x}`));
  }
  assert.deepEqual(all, []);
});
void clock; void MIN;
