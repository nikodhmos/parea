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

const outside = (p, me, cloud) => [
  ['hello'], ['the code', { do: 'haveCode' }], ['a wrong code', async () => { await p.fill('#pin', '0000'); await wait(500); }],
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
