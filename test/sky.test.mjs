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

// ───────────── pictures from above, once somebody comes close ─────────────

const ROOFS = readFileSync(new URL('./data/roofs.jpg', import.meta.url)), roofs = () => ({ body: ROOFS, contentType: 'image/jpeg' });
const TILES = { '14/9236/6240': readFileSync(new URL('./data/volos-14-9236-6240.pbf', import.meta.url)) }, THERE = [39.3612, 22.9434];
/** Anna looks at the map, with or without a key for the pictures. */
async function above({ key = 'test-key', photos = roofs, storage = {}, dots } = {}) {
  const { cloud, net } = await world(key ? { IMAGERY_KEY: key } : {}), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  for (let i = 0; i < 3; i++) { await b.say('loc', at(...THERE, { spd: 0, acc: 18 })); await cloud.pass(5000); }
  const p = await open(net, { storage: seatOf(a, storage), at: THERE, script: () => { window.__test = 1; }, tiles: TILES, photos, dots });
  assert.ok(await until(() => p.evaluate(() => !!window.__map?.map.getSource('zones')), 15e3), 'there is a map');
  let last; assert.ok(await until(async () => { await wait(1000); const [n, z] = await p.evaluate(() => [document.querySelectorAll('.maplibregl-marker').length, __map.map.isMoving() ? null : __map.map.getZoom()]), same = n && z !== null && z === last; last = z; return same; }, 20e3), 'it has gone to the group by itself, and won\'t do so again');
  const map = (f) => p.evaluate(`(() => { const v = __map, m = v.map; return ${f}; })()`), zoom = async (z) => { await p.evaluate(([[lat, lon], to]) => __map.map.jumpTo({ center: [lon, lat], zoom: to }), [THERE, z]); await wait(1500); };
  return { p, map, zoom, b };
}
const LETTERS = "JSON.stringify(m.getPaintProperty('street-small', 'text-color'))";

test('pictures from above: none is asked for from far away, not even where a tap on a friend leads; close up they cover the drawn map', need, async () => {
  const { p, map, zoom, b } = await above();
  const plain = await map(LETTERS);
  for (const z of [6, 13, 15.3]) await zoom(z);
  assert.deepEqual(p.photos, []);
  assert.equal(await map(LETTERS), plain);
  await zoom(17);
  assert.ok(p.photos.length > 0 && p.photos.length < 40, `${p.photos.length} pictures`);
  assert.match(p.photos[0], /World_Imagery\/MapServer\/tile\/\d+\/\d+\/\d+\?blankTile=false&token=test-key$/);
  const id = [b.id, b.seat.gid, 'Νίκος', String(THERE[0])];
  assert.ok(!p.photos.some((u) => id.some((x) => decodeURIComponent(u).includes(x))), 'the area, and nothing about who is there');
  assert.ok(await until(async () => (await map(LETTERS)) !== plain), 'letters that can be read on a photo');
  assert.ok(await map("m.getStyle().layers.findIndex((l) => l.id === 'photo') > m.getStyle().layers.findIndex((l) => l.id === 'fast') && m.getStyle().layers.findIndex((l) => l.id === 'photo') < m.getStyle().layers.findIndex((l) => l.id === 'zones')"));
  assert.ok(await map('v.roads().length > 0'), 'the street somebody is on is still known');
  assert.equal(await map(`v.afloat({ lat: ${THERE[0]}, lon: ${THERE[1]} })`), false);
  assert.match(await p.locator('.maplibregl-ctrl-attrib').textContent(), /Esri/);
  assert.ok(await map("m.getSource('zones').serialize().data.features.some((f) => { const l = f.geometry.coordinates[0].map((x) => x[1]); return Math.abs((Math.max(...l) - Math.min(...l)) * 55270 - 18) < 2; })"), 'the circle of 18 metres shows, though nobody was tapped');
  await zoom(20);
  assert.ok(p.photos.every((u) => +u.match(/tile\/(\d+)/)[1] <= 21));
  await zoom(15);
  assert.doesNotMatch(await p.locator('.maplibregl-ctrl-attrib').textContent(), /Esri/);
  assert.deepEqual(p.errors, []);
});

test('pictures from above: the switch in the settings turns them off and on', need, async () => {
  const { p, map } = await above();
  assert.ok(await until(() => map("!!m.getLayer('photo')")));
  await p.locator('[data-do=settings]').click();
  await p.locator('dialog [data-do=photoMap]').click();
  assert.ok(await until(() => map("!m.getLayer('photo')")));
  assert.equal((await p.saved()).photo, false);
  await p.locator('dialog [data-do=photoMap]').click();
  assert.ok(await until(() => map("!!m.getLayer('photo')")));
  assert.deepEqual(p.errors, []);
});

test('pictures from above: without a key, or when the service refuses, the map is what it always was', need, async () => {
  const none = await above({ key: '' });
  await none.zoom(17);
  assert.deepEqual(none.p.photos, []);
  await none.p.locator('[data-do=settings]').click();
  assert.equal(await none.p.locator('dialog [data-do=photoMap]').count(), 0);
  const plain = await none.map(LETTERS);
  for (const status of [403, 429, 500]) {
    const no = await above({ photos: () => ({ status, body: '' }) });
    await no.zoom(17);
    assert.ok(await until(() => no.map("!m.getLayer('photo')"), 15e3), `${status}`);
    assert.equal(await no.map(LETTERS), plain);
    const n = no.p.photos.length;
    await no.zoom(17.5);
    assert.equal(no.p.photos.length, n, 'and it is not asked again and again');
    assert.deepEqual(no.p.errors, []);
  }
});

test('pictures from above: a village without a picture that close gets the last good one, bigger', need, async () => {
  const { p, map, zoom } = await above({ photos: (u) => (+u.match(/tile\/(\d+)/)[1] > 17 ? { status: 404, body: '' } : roofs()) });
  await zoom(18.5);
  assert.ok(await until(async () => p.photos.some((u) => /tile\/17\//.test(u))), p.photos.map((u) => u.match(/tile\/(\d+)/)[1]).join());
  assert.ok(await map("!!m.getLayer('photo') && v.photoOn"));
  assert.deepEqual(p.errors, []);
});

test('pictures from above: on a screen with three dots for each point they are asked for one step closer, and not without end', need, async () => {
  const closest = async (dots) => { const { p, zoom } = await above({ dots }); await zoom(17); return [Math.max(...p.photos.map((u) => +u.match(/tile\/(\d+)/)[1])), p.photos.length]; };
  const [a] = await closest(1), [b, n] = await closest(3);
  assert.equal(b, a + 1);
  assert.ok(n < 120, `${n} pictures`);
});
