// The map itself, in a real Chrome: that everybody is on it, and that a circle stays where it was put.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crew, at } from './cloud.mjs';
import { start, stop, world, open, seatOf, until, wait } from './browser.mjs';

const chrome = await start({ map: true });
const need = { skip: chrome ? false : 'needs Chrome, see CHROME in test/browser.mjs', timeout: 60000 }, HOME = [39.36, 22.94], CAFE = [39.36055, 22.9405], GYM = [39.3585, 22.9385];
after(async () => { await stop(); setTimeout(() => process.exit(), 50).unref(); });

/** Anna at home, Nikos at the café, nobody at the gym; and Anna's phone, with the map. */
async function town(more) {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  for (const [name, [lat, lon], r] of [['Σπίτι', HOME, 75], ['Καφέ', CAFE, 25], ['Γυμναστήριο', GYM, 100]]) await a.say('place', { name, icon: 'home', lat, lon, r });
  for (let i = 0; i < 3; i++) { await a.say('loc', at(...HOME, { spd: 0 })); await b.say('loc', at(...CAFE, { spd: 0 })); await cloud.pass(5000); }
  const p = await open(net, { storage: seatOf(a), at: HOME, script: () => { window.__test = 1; }, ...more });
  assert.ok(await until(() => p.evaluate(() => !!window.__map), 15e3), 'there is a map');
  const map = (f) => p.evaluate(`(() => { const m = __map.map; return ${f}; })()`), set = (v) => p.locator('#placeSize').evaluate((el, x) => { el.value = x; el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const edit = async (name) => { await p.locator('[data-do=tab][data-v=places]').click(); await p.locator('[data-do=placeOpen]', { hasText: name }).click(); };
  return { cloud, a, b, p, map, set, edit, place: (n) => a.last('places').list.find((x) => x.name === n) };
}

test('everybody is on the map, and so are the places where nobody stands', need, async () => {
  const { p } = await town(), tags = () => p.locator('.mk .tag, .pl span span').allTextContents();
  const got = await until(async () => { const l = await tags(); return l.length >= 3 && l; }, 15e3);
  assert.ok(got, `on the map: ${await tags()}`);
  for (const who of [/Εσύ/, /Νίκος/, /Γυμναστήριο/]) assert.ok(got.some((x) => who.test(x)), `${who} in ${got}`);
  assert.equal(await p.locator('.mk .face').count(), 2);
  assert.deepEqual(p.errors, []);
});

test('a circle is made small: the map comes closer, and the place stays where it is', need, async () => {
  const { p, map, set, edit, place, a } = await town({ motion: true });
  await edit('Σπίτι');
  await wait(1200);
  const before = await map('m.getZoom()');
  await set(0);
  assert.ok(await until(async () => (await map('m.getZoom()')) > before + 0.5), `${before} → ${await map('m.getZoom()')}`);
  await wait(500);
  const px = await map(`m.project([${HOME[1]}, ${HOME[0] + 20 / 110540}]).y - m.project([${HOME[1]}, ${HOME[0]}]).y`);
  assert.ok(Math.abs(px) > 45, `twenty metres are ${Math.round(Math.abs(px))} pixels: enough to aim with`);
  await p.locator('[data-do=savePlace]').click();
  assert.ok(await until(() => place('Σπίτι').r === 20));
  assert.deepEqual([place('Σπίτι').lat, place('Σπίτι').lon], HOME);
  // The gym is opened, and the slider moved at once, while the map is still on its way there.
  await edit('Γυμναστήριο');
  for (const v of [6, 4, 2, 1]) { await set(v); await wait(30); }
  await wait(900);
  await p.locator('[data-do=savePlace]').click();
  assert.ok(await until(() => place('Γυμναστήριο').r === 25), `${place('Γυμναστήριο').r}`);
  assert.deepEqual([place('Γυμναστήριο').lat, place('Γυμναστήριο').lon], GYM, 'it has not moved with the map');
  assert.equal(a.last('places').list.length, 3);
  assert.deepEqual(p.errors, []);
});

test('another place is tapped while one is being changed: its own name and size are there, not what was typed for the other', need, async () => {
  const { p, set, edit } = await town();
  await edit('Σπίτι');
  await p.locator('#placeName').fill('Κάτι άλλο'); await set(20);
  await p.evaluate(([lat, lon]) => __map.map.jumpTo({ center: [lon, lat], zoom: 15 }), GYM);
  const gym = p.locator('.pl', { hasText: 'Γυμναστήριο' });
  assert.ok(await until(() => gym.count()));
  await gym.evaluate((el) => el.click());
  assert.ok(await until(async () => (await p.locator('#placeName').inputValue()) === 'Γυμναστήριο'), await p.locator('#placeName').inputValue());
  assert.equal(await p.text('.form output'), '100 μ.');
  const [v, max] = [+(await p.locator('#placeSize').inputValue()), +(await p.locator('#placeSize').getAttribute('max'))];
  assert.ok(v > 5 && v < max / 2 + 1, `the slider stands at ${v} of ${max}`);
  assert.deepEqual(p.errors, []);
});

test('the street somebody is on: its name, or "near" when it could as well be the next one; and how exact the position is', need, async () => {
  const { cloud, net } = await world(), [a, b, c] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία'), tiles = { '14/9236/6240': readFileSync(new URL('./data/volos-14-9236-6240.pbf', import.meta.url)) };
  for (let i = 0; i < 3; i++) { await b.say('loc', at(39.361, 22.9434, { spd: 0, acc: 8 })); await c.say('loc', at(39.3612, 22.9436, { spd: null, acc: 45 })); await cloud.pass(5000); }
  const p = await open(net, { storage: seatOf(a), at: [39.3612, 22.9434], script: () => { window.__test = 1; }, tiles });
  assert.ok(await until(() => p.evaluate(() => !!window.__map), 15e3), 'there is a map');
  const row = (who) => p.text(`.person[data-id="${who.id}"]`);
  assert.ok(await until(async () => /Ιάσονος/.test(await row(b)), 10e3), `${await row(b)}`);
  assert.doesNotMatch(await row(b), /κοντά/i, 'he stands on it');
  assert.match(await row(c), /Κοντά σε (Ιάσονος|Δημητριάδος)/, 'she is somewhere in the block between two streets, and only wifi knows');
  // How far off it may be: always for the one they look at, and for anybody else as soon as it could be another house.
  const circles = () => p.evaluate(() => __map.map.getSource('zones').serialize().data.features.map((f) => { const l = f.geometry.coordinates[0], lat = l.map((x) => x[1]); return Math.round((Math.max(...lat) - Math.min(...lat)) * 110540 / 2); }));
  assert.ok(await until(async () => (await circles()).some((r) => Math.abs(r - 100) < 6)), `Maria, 100 metres: ${await circles()}`);
  assert.ok(!(await circles()).some((r) => Math.abs(r - 8) < 1), 'Nikos is exact, and nobody looks at him');
  await p.locator(`.person[data-id="${b.id}"]`).click();
  assert.ok(await until(async () => (await circles()).some((r) => Math.abs(r - 8) < 1)), `${await circles()}`);
  assert.match(await p.text('.facts'), /Ακρίβεια\s*±10 μ\./);
  assert.deepEqual(p.errors, []);
});

test('whoever is outside the map has a small face on its edge, on the right side, and a tap goes there', need, async () => {
  const { cloud, net } = await world(), [a, b, c] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await b.say('loc', at(39.40, 22.94, { spd: 0 })); await c.say('loc', at(39.3602, 22.9402, { spd: 0 }));
  const p = await open(net, { storage: seatOf(a), at: [39.36, 22.94], script: () => { window.__test = 1; }, tiles: {} });
  assert.ok(await until(() => p.evaluate(() => !!window.__map), 15e3), 'there is a map');
  const edges = () => p.evaluate(() => [...document.querySelectorAll('.edge')].map((e) => ({ who: e.getAttribute('aria-label'), top: e.getBoundingClientRect().top, a: parseFloat(e.style.getPropertyValue('--a')) })));
  await wait(900);
  assert.deepEqual(await edges(), [], 'to begin with everybody is on it');
  await p.evaluate(() => __map.map.jumpTo({ center: [22.94, 39.36], zoom: 15 }));
  assert.ok(await until(async () => (await edges()).length === 1), JSON.stringify(await edges()));
  const [e] = await edges();
  assert.equal(e.who, 'Νίκος');
  assert.ok(Math.abs(e.a) < 6, `he is north, and it points to ${e.a}`);
  assert.ok(e.top > 60 && e.top < 140, `under the buttons at the top: ${e.top}`);
  await p.locator('.edge').click();
  assert.ok(await until(async () => /Νίκος/.test(await p.text('.who h2'))));
  assert.ok(await until(async () => (await edges()).every((x) => x.who !== 'Νίκος')), 'the map has gone there');
  assert.ok((await edges()).some((x) => Math.abs(Math.abs(x.a) - 180) < 8), 'and now the others are in the south');
  assert.deepEqual(p.errors, []);
});

test('the beam under my own face turns with the phone, and is gone when nobody looks', need, async () => {
  const { cloud, net } = await world(), [a] = await crew(cloud, 'Άννα', 'Νίκος'), agent = 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
  const p = await open(net, { agent, storage: seatOf(a), at: [39.36, 22.94], script: () => { window.__test = 1; }, tiles: {} });
  assert.ok(await until(() => p.locator('.mk.me').count(), 15e3), 'there is a map with me on it');
  const point = (alpha) => p.evaluate(async (al) => { for (let i = 0; i < 40; i++) { dispatchEvent(Object.assign(new Event('deviceorientationabsolute'), { alpha: al, beta: 40, gamma: 0, absolute: true })); await new Promise((f) => setTimeout(f, 70)); } }, alpha);
  const turned = () => p.evaluate(() => parseFloat(document.querySelector('.mk.me.aim')?.style.getPropertyValue('--turn')));
  assert.ok(Number.isNaN(await turned()), 'nothing is known yet');
  await point(270);
  assert.ok(await until(async () => Math.abs(await turned() - 90) < 3), `east: ${await turned()}`);
  await point(10);
  assert.ok(await until(async () => Math.abs(await turned() - 350) < 4), `and the short way round to the north: ${await turned()}`);
  assert.deepEqual(p.errors, []);
});
