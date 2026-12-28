// What friends do with each other, on the screen: write, call, ring a lost phone, "tell me if", and how somebody drives.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { crew, at, clock, stroll, MIN, HOUR, DAY } from './cloud.mjs';
import { start, stop, world, open, seatOf, until, wait } from './browser.mjs';
import { nextAt, thread, sum } from '../public/friends.js';
import { townsIn, pickTown } from '../public/towns.js';
import { tileAt } from '../public/pbf.js';
import { towards, turn } from '../public/heading.js';

const HOME = [39.36, 22.94];
const chrome = await start();
const need = { skip: chrome ? false : 'needs Chrome, see CHROME in test/browser.mjs', timeout: 60000 };
after(async () => { await stop(); setTimeout(() => process.exit(), 50).unref(); });
const has = (page, where, re, ms) => until(async () => re.test(await page.text(where)), ms);
const tab = (p, v) => p.locator(`#tabs [data-v=${v}]`).click();

test('two friends write to each other: a number on the tab until it is read, and what is for one stays between two', need, async () => {
  const { cloud, net } = await world(), [a, b, c] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await a.close(); await b.close();
  const pa = await open(net, { storage: seatOf(a) }), pb = await open(net, { storage: seatOf(b) });
  assert.ok(await has(pa, '#panel', /Νίκος/)); assert.ok(await has(pb, '#panel', /Άννα/));
  await tab(pa, 'chat');
  await pa.locator('[data-do=chat][data-id=all]').click();
  await pa.locator('#chatText').fill('Πάμε για καφέ; https://example.com/menu');
  await pa.locator('#chatText').press('Enter');
  assert.ok(await has(pa, '.log', /Πάμε για καφέ/));
  assert.ok(await until(async () => !(await pa.locator('.said.wait').count())), 'the server has it');
  assert.equal(await pa.locator('#chatText').inputValue(), '');
  assert.ok(await has(pb, '#tabs .count', /^1$/));
  assert.match(await pb.text('.toast'), /Άννα: Πάμε για καφέ/);
  await pb.locator('.toast').click();
  assert.ok(await has(pb, '.log', /Άννα\s*Πάμε για καφέ/), await pb.text('#panel'));
  assert.equal(await pb.locator('.said a').getAttribute('href'), 'https://example.com/menu');
  await pb.locator('.who [data-do=back]').click();
  assert.equal(await pb.locator('#tabs .count').count(), 0, 'read');
  // From her card, only to her.
  await pb.locator(`.person[data-id="${a.id}"]`).click();
  await pb.locator('.quad [data-do=chat]').click();
  await pb.locator('.strip [data-do=quick]').first().click();
  assert.ok(await until(() => pb.locator('.said.mine').count()));
  assert.ok(await until(async () => !(await pb.locator('.said.wait').count())));
  assert.ok(!c.log.some((d) => d.t === 'chat' && d.e.to), 'nothing of it for Maria');
  await pa.locator('.who [data-do=back]').click();
  assert.ok(await has(pa, `[data-do=chat][data-id="${b.id}"] .count`, /^1$/), await pa.text('#panel'));
  await pb.evaluate(() => nativeBack());
  assert.ok(await has(pb, '.who h2', /Άννα/), 'back to her card');
  assert.deepEqual([pa.errors, pb.errors], [[], []]);
});

test('written without a connection: it says so, and goes out later, also if the app was closed in between', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.close();
  const p = await open(net, { storage: seatOf(b) });
  assert.ok(await has(p, '#panel', /Άννα/));
  await tab(p, 'chat');
  await p.locator(`[data-do=chat][data-id="${a.id}"]`).click();
  net.cut();
  await p.locator('#chatText').fill('χωρίς σήμα');
  await p.locator('#chatText').press('Enter');
  assert.ok(await until(() => p.locator('.said.wait').count()));
  const when = clock(), kept = await p.saved();
  await p.context().close();
  await cloud.pass(20 * MIN);
  net.mend();
  await open(net, { storage: kept });
  assert.ok(await until(() => a.log.some((d) => d.t === 'chat' && d.e.text === 'χωρίς σήμα'), 15e3), 'it went out');
  const e = a.log.find((d) => d.t === 'chat').e;
  assert.ok(Math.abs(e.ts - when) < MIN, `with the time when it was written, not ${Math.round((e.ts - when) / MIN)} minutes later`);
  await wait(500);
  assert.equal(a.log.filter((d) => d.t === 'chat').length, 1, 'and once');
});

test('a tap on a notice opens that very conversation, and what was read there leaves no notice behind', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await a.say('chat', { text: 'μόνο σε σένα', to: b.id });
  const p = await open(net, { storage: seatOf(b), native: { v: 7 }, path: `/#g=${b.seat.gid}&p=${a.id}&c=${a.id}` });
  assert.ok(await has(p, '.log', /μόνο σε σένα/), await p.text('#panel'));
  assert.ok(await until(() => p.evaluate((id) => __said.some((s) => s[0] === 'read' && s[1] === `chat-${id}`), a.id)));
  await p.evaluate(() => nativeBack());
  assert.ok(await until(() => p.locator('#tabs button').count()), 'and from there to the lists');
});

test('call, and ring a phone that is lost: asked first, and said honestly whether it rings', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.link(); await b.listen(); await b.close();
  const p = await open(net, { storage: seatOf(a) });
  await p.locator(`.person[data-id="${b.id}"]`).click();
  await p.locator('[data-do=callNone]').click();
  assert.ok(await has(p, '.toast', /δεν έχει βάλει τηλέφωνο/));
  await b.open(); await b.say('me', { phone: '6912345678' }); await b.close();
  assert.ok(await until(() => p.locator('.quad a[href="tel:6912345678"]').count()));
  await p.locator('[data-do=buzz]').click();
  await p.locator('dialog [data-x=no]').click();
  await wait(300);
  assert.ok(!b.heard.some((d) => d.type === 'buzz'), 'not by accident');
  await p.locator('[data-do=buzz]').click();
  await p.locator('dialog [data-x=yes]').click();
  assert.ok(await until(() => b.heard.some((d) => d.type === 'buzz')));
  assert.ok(await has(p, '.toast', /χτυπά/), await p.text('.toast'));
});

test('somebody looks for this phone: a page rings until it is found, and the Android app rings by itself', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.close();
  for (const native of [null, { v: 7 }]) {
    const p = await open(net, { storage: seatOf(b), ...(native && { native }) });
    assert.ok(await has(p, '#panel', /Άννα/));
    await p.evaluate(() => { __sounds.length = 0; });
    await cloud.pass(2 * MIN);
    await a.say('buzz', { to: b.id });
    assert.ok(await has(p, 'dialog', /Ψάχνουν αυτό το κινητό: Άννα/));
    assert.equal(await p.evaluate(() => __sounds.length), native ? 0 : 1);
    await p.locator('dialog [data-do=close]').click();
    if (native) assert.ok(await until(() => p.evaluate(() => __said.some((s) => s[0] === 'found'))));   // and not "hush": a friend's SOS may be sounding as well
    await p.context().close();
  }
});

test('"tell me if he isn\'t there by eight": set, seen by both, and taken back', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await a.say('place', { name: 'Σχολή', icon: 'school', lat: HOME[0] + 0.01, lon: HOME[1], r: 120 });
  await a.close(); await b.close();
  const pa = await open(net, { storage: seatOf(a) }), pb = await open(net, { storage: seatOf(b) });
  await pa.locator(`.person[data-id="${b.id}"]`).click();
  await pa.locator('.quad [data-do=watch]').click();
  assert.ok(await has(pa, 'dialog', /Σχολή/));
  await pa.locator('#watchTime').fill('08:00');
  await pa.locator('[data-do=watchDay][data-v="6"]').click();
  await pa.locator('[data-do=watchSet]').click();
  assert.ok(await has(pa, '.toast', /Μπήκε/), 'it says so, also while the window is closing');
  assert.ok(await has(pa, '#panel', /Δεν έφτασε ως τις 08:00: Σχολή\s*Δευ, Τρί, Τετ, Πέμ, Παρ, Σάβ/), await pa.text('#panel'));
  await pb.locator('.self .hit').click();
  assert.ok(await has(pb, '#panel', /Ποιος ειδοποιείται για σένα\s*Δεν έφτασε ως τις 08:00: Σχολή\s*Ειδοποιείται: Άννα/), await pb.text('#panel'));
  await pa.locator('[data-do=unwatch]').click();
  assert.ok(await until(async () => !/Ποιος ειδοποιείται/.test(await pb.text('#panel'))));
  // Asked for once more, and this time he says no.
  await a.open(); await a.say('watch', { of: b.id, kind: 'still', hours: 12 });
  assert.ok(await has(pb, '#panel', /Δεν κουνήθηκε για 12 ώρες/));
  await pb.locator('#panel [data-do=unwatch]').click();
  assert.ok(await has(pa, '.toast', /Νίκος: δεν θέλει να ειδοποιείσαι/));
  assert.ok(await until(async () => !/Ποιος ειδοποιείται/.test(await pb.text('#panel'))));
  await pa.locator('[data-do=mute]').click();
  assert.ok(await until(() => cloud.group(a.seat.gid).members.get(a.id).prefs.mutes?.[0] === b.id));
  assert.deepEqual([pa.errors, pb.errors], [[], []]);
});

test('driving: switched on only in the app that can measure it, and a week of it added up', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.link(); await b.listen(); await b.close();
  const old = await open(net, { storage: seatOf(b), native: { v: 6 } });
  assert.ok(await has(old, '#panel', /Άννα/));
  await old.locator('[data-do=settings]').click();
  assert.equal(await old.locator('dialog [data-do=driving]').count(), 0);
  await old.context().close();
  const p = await open(net, { storage: { ...seatOf(b), seats: [{ ...seatOf(b).seats[0], bg: true, link: b.url || `${net.base}/ot/x` }] }, native: { v: 7 } });
  await p.locator('[data-do=settings]').click();
  await p.locator('dialog [data-do=driving]').click();
  assert.ok(await until(() => a.sees(b).drive));
  assert.ok(await until(() => p.evaluate(() => __said.some((s) => (s[0] === 'modes' || s[0] === 'begin') && /\tdrive/.test(s[1])))), 'and the phone is told to measure');
  for (const [i, km] of [12.4, 30].entries()) await b.report({ _type: 'drive', from: clock() - (i + 1) * 5 * HOUR, min: 20, km, top: 90 + i * 45, fast: i * 70, hand: 0, brakes: 1, jumps: 0 });
  await a.close();
  const pa = await open(net, { storage: seatOf(a) });
  await pa.locator(`.person[data-id="${b.id}"]`).click();
  await pa.locator('[data-do=drives]').click();
  assert.ok(await has(pa, 'dialog', /42 χλμ\./), await pa.text('dialog'));
  assert.match(await pa.text('dialog'), /135 χλμ\/ώ[\s\S]*2\s*Απότομα φρένα/);
});

test('a stop in the history becomes a place', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  for (let i = 0; i < 12; i++) { await b.say('loc', at(...HOME, { spd: 0 })); await cloud.pass(MIN); }
  await stroll(cloud, b, HOME, [HOME[0] + 0.006, HOME[1]], 5);
  for (let i = 0; i < 6; i++) { await b.say('loc', at(HOME[0] + 0.006, HOME[1], { spd: 0 })); await cloud.pass(MIN); }
  const p = await open(net, { storage: seatOf(a) });
  await p.locator(`.person[data-id="${b.id}"]`).click();
  await p.locator('[data-do=history]').click();
  assert.ok(await has(p, '#panel', /Με τα πόδια, 660 μ\.\s*περίπου 870 βήματα/), await p.text('#panel'));
  await p.locator('.stop button[data-do=stopAt]').last().click();
  await p.locator('[data-do=saveStop]').click();
  await p.locator('#placeName').fill('Το σπίτι του');
  await p.locator('[data-do=savePlace]').click();
  assert.ok(await until(() => a.last('places')?.list.some((x) => x.name === 'Το σπίτι του' && Math.abs(x.lat - HOME[0]) < 2e-4)));
});

test('"keep an eye on me": started from the check-in, on both screens for as long as it lasts, and over with one tap', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await a.close(); await b.close();
  const pa = await open(net, { storage: seatOf(a) }), pb = await open(net, { storage: seatOf(b) });
  const start = async () => { await pa.locator('[data-do=checkin]').click(); await pa.locator('dialog [data-do=guard]').click(); await pa.locator('dialog [data-do=guardFor][data-v="15"]').click(); await pa.locator('#guardNote').fill('γυρίζω με τα πόδια'); await pa.locator('dialog .main').click(); };
  await start();
  assert.ok(await has(pa, '#notes', /Πες ότι είσαι καλά ως τις/), await pa.text('#notes'));
  await pb.locator(`.person[data-id="${a.id}"]`).click();
  assert.ok(await has(pb, '#panel', /Ζήτησε να έχετε τον νου σας ως τις \d\d:\d\d\. γυρίζω με τα πόδια/), await pb.text('#panel'));
  await pa.locator('[data-do=guardOk]').click();
  assert.ok(await until(async () => !/Είμαι καλά/.test(await pa.text('#notes'))));
  assert.ok(await until(async () => !/νου σας/.test(await pb.text('#panel'))));
  await start();
  assert.ok(await has(pa, '#notes', /Πες ότι είσαι καλά/));
  await cloud.pass(16 * MIN);
  assert.ok(await has(pb, '#notes', /Άννα: δεν είπε ότι είναι καλά/), await pb.text('#notes'));
  assert.ok(await has(pa, '#notes', /ειδοποιήθηκαν οι φίλοι σου/));
  await pa.locator('[data-do=guardOk]').click();
  assert.ok(await until(async () => !/Άννα/.test(await pb.text('#notes'))), await pb.text('#notes'));
  assert.ok(await until(async () => !Object.keys((await pa.saved()).out).length), 'the server has confirmed it, and nothing is left waiting on the phone');
  assert.deepEqual([pa.errors, pb.errors], [[], []]);
});

test('a link for somebody outside the group: made in two taps, opens without an app, and is dead as soon as it is stopped', need, async () => {
  const { cloud, net } = await world(), [a] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(a) });
  assert.ok(await until(() => a.sees(a).loc));
  await p.locator('[data-do=checkin]').click(); await p.locator('dialog [data-do=liveLink]').click();
  await p.locator('dialog [data-do=liveMake]').click();
  assert.ok(await until(() => a.last('shared') || p.locator('dialog [data-do=liveCopy]').count()));
  assert.ok(await has(p, '#notes', /Όποιος έχει το link σε βλέπει ως τις/));
  await p.evaluate(() => { navigator.clipboard.writeText = (x) => { window.__copied = x; return Promise.resolve(); }; });
  await p.locator('dialog [data-do=liveCopy]').click();
  const url = await until(() => p.evaluate(() => window.__copied));
  const guest = await open(net, { path: url.replace(/^https:\/\/[^/]+/, ''), at: null });
  assert.ok(await has(guest, '#panel', /Άννα[\s\S]*Λήγει στις\s*\d\d:\d\d[\s\S]*Οδηγίες/), await guest.text('#panel'));
  assert.doesNotMatch(await guest.text('body'), /Νίκος/);
  await p.locator('dialog [data-do=close]').click();
  await p.locator('#notes [data-do=liveStop]').click();
  assert.ok(await has(guest, '#panel', /έληξε/, 15e3), await guest.text('#panel'));
  assert.deepEqual([p.errors, guest.errors], [[], []]);
});

test('where I parked: the end of the last trip by car, and not where I have walked to since', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος'), P = [HOME[0] + 0.03, HOME[1]], W = [P[0], P[1] + 0.006];
  for (let i = 0; i < 6; i++) { await b.say('loc', at(...HOME, { spd: 0 })); await cloud.pass(MIN); }
  await stroll(cloud, b, HOME, P, 50);
  for (let i = 0; i < 4; i++) { await b.say('loc', at(...P, { spd: 0 })); await cloud.pass(MIN); }
  await stroll(cloud, b, P, W, 5);
  for (let i = 0; i < 6; i++) { await b.say('loc', at(...W, { spd: 0 })); await cloud.pass(MIN); }
  await b.close();
  const p = await open(net, { storage: seatOf(b), at: W, native: { v: 7, crash: false } });
  await p.locator('.self .hit').click();
  await p.locator('[data-do=parked]').click();
  assert.ok(await has(p, '#panel .card', /Πάρκαρες στις \d\d:\d\d/), await p.text('#panel'));
  const to = await p.locator('#panel .card a').getAttribute('href');
  const [lat, lon] = (to || '').split('destination=')[1].split(',').map(Number);
  assert.ok(Math.abs(lat - P[0]) < 3e-4 && Math.abs(lon - P[1]) < 3e-4, to);
  await p.evaluate(() => nativeBack());
  await p.locator('[data-do=settings]').click();
  await p.locator('dialog [data-do=crash]').click();
  assert.deepEqual(await p.evaluate(() => __said.find((s) => s[0] === 'crash')), ['crash', true]);
  assert.deepEqual(p.errors, []);
});

test('"roughly" for an hour, and a group for a week, both with a tap', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(b), native: { v: 7, limited: true } });
  assert.ok(await until(() => a.sees(b).loc));
  await p.locator('.self .chip').click();
  assert.equal(await p.locator('dialog [data-do=roughly]').count(), 0, 'only once it is chosen');
  await p.locator('dialog [data-do=setMode][data-v=approx]').click();
  await p.locator('dialog [data-do=roughly][data-v="1"]').click();
  assert.ok(await has(p, '.self', /μόνο περίπου, ως τις \d\d:\d\d/), await p.text('.self'));
  assert.deepEqual((await p.saved()).todo, {}, 'and the server has it');
  await p.locator('dialog [data-do=close]').click();
  await p.locator('.pill').click();
  await p.locator('dialog [data-do=create]').click();
  await p.locator('#whoName').fill('Νίκος'); await p.locator('#groupName').fill('Εκδρομή');
  await p.locator('[data-do=lasts][data-v="7"]').click();
  assert.equal(await p.locator('#groupName').inputValue(), 'Εκδρομή', 'what has been typed stays');
  await p.locator('form .main').click();
  assert.ok(await has(p, '.pill', /Εκδρομή/, 8000), await p.text('body'));
  await p.locator('.pill').click();
  assert.ok(await has(p, 'dialog', /Εκδρομή\s*1 άτομο · ως \d\d:\d\d/), await p.text('dialog'));
  assert.deepEqual(p.errors, []);
});

// ───────── without a screen ─────────

/** A map tile with nothing but towns in it, as the map service makes them. */
function placesTile(z, tx, ty, list) {
  const v = (n) => { const o = []; do { o.push((n & 127) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128); } while (n); return o; }, zig = (n) => (n < 0 ? -n * 2 - 1 : n * 2);
  const field = (no, bytes) => [...v(no * 8 + 2), ...v(bytes.length), ...bytes], str = (s) => [...new TextEncoder().encode(s)];
  const keys = ['class', 'name', 'name:en'], vals = list.flatMap((p) => [p.kind, p.name, p.en]), n = 2 ** z;
  const features = list.flatMap((p, i) => {
    const x = Math.round((((p.lon + 180) / 360) * n - tx) * 4096), la = (p.lat * Math.PI) / 180, y = Math.round((((1 - Math.asinh(Math.tan(la)) / Math.PI) / 2) * n - ty) * 4096);
    return field(2, [...field(2, [0, 1, 2].flatMap((k) => [...v(k), ...v(i * 3 + k)])), ...v(3 * 8), 1, ...field(4, [...v(9), ...v(zig(x)), ...v(zig(y))])]);
  });
  return Buffer.from(field(3, [...v(15 * 8), 2, ...field(1, str('place')), ...features, ...keys.flatMap((k) => field(3, str(k))), ...vals.flatMap((s) => field(4, field(1, str(s)))), ...v(5 * 8), ...v(4096)]));
}
const PLATI = [40.645, 22.53], TOWNS = [{ kind: 'town', name: 'Πλατύ', en: 'Platy', lat: 40.6464, lon: 22.5264 }, { kind: 'village', name: 'Κορυφή', en: 'Koryfi', lat: 40.6093, lon: 22.4982 }, { kind: 'city', name: 'Θεσσαλονίκη', en: 'Thessaloniki', lat: 40.6401, lon: 22.9444 }];

test('the town around a spot: near for its size, in the language of the phone, and none in the middle of nowhere', () => {
  const [lat, lon] = PLATI, { tx, ty } = tileAt({ lat, lon }, 11), list = townsIn(placesTile(11, tx, ty, TOWNS), tx, ty, 11);
  assert.deepEqual(list.map((s) => [s.kind, s.names.name, s.lat.toFixed(3), s.lon.toFixed(3)]), TOWNS.map((s) => [s.kind, s.name, s.lat.toFixed(3), s.lon.toFixed(3)]));
  assert.deepEqual([pickTown({ lat, lon }, list, 'el'), pickTown({ lat, lon }, list, 'en')], ['Πλατύ', 'Platy']);
  assert.equal(pickTown({ lat: 40.61, lon: 22.5 }, list, 'el'), 'Κορυφή');
  assert.equal(pickTown({ lat: 40.66, lon: 22.88 }, list, 'el'), 'Θεσσαλονίκη', 'a city reaches further');
  assert.equal(pickTown({ lat: 40.7, lon: 22.7 }, list, 'el'), '');
});

test('the list says in which town somebody is when no street is known', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος'), { tx, ty } = tileAt({ lat: PLATI[0], lon: PLATI[1] }, 11);
  await b.say('loc', at(...PLATI, { spd: 0 }));
  const p = await open(net, { storage: seatOf(a), tiles: { [`11/${tx}/${ty}`]: placesTile(11, tx, ty, TOWNS) } });
  assert.ok(await has(p, `.person[data-id="${b.id}"]`, /Πλατύ/, 12e3), await p.text('#panel'));
  assert.deepEqual(p.errors, []);
});

test('which way a phone points: the same lying flat, held up and in between, also turned on its side', () => {
  const near = (a, b) => assert.ok(a !== null && Math.abs(turn(a, b)) < 1.5, `${a} instead of ${b}`);
  for (const north of [0, 45, 90, 200, 355]) for (const beta of [0, 30, 60, 89, 100]) near(towards((360 - north) % 360, beta, 0), north);
  near(towards(0, 0, 0, 90), 90);                                       // on its side: what is up on the screen is not the top edge
  assert.equal(towards(10, 180, 0), null, 'the screen looks at the floor');
  assert.deepEqual([turn(350, 10), turn(10, 350)], [20, -20]);
});

test('"by nine": the next time it is nine on one of these days, by the clock on the wall', () => {
  const now = +new Date(2027, 2, 25, 9, 30), is = (ts, ...d) => assert.equal(ts, +new Date(...d));
  is(nextAt('09:00', [], now), 2027, 2, 26, 9, 0);
  is(nextAt('10:00', [], now), 2027, 2, 25, 10, 0);
  is(nextAt('09:00', [4], now), 2027, 3, 1, 9, 0);                      // Thursday, and today's has passed
  is(nextAt('09:00', [0], now), 2027, 2, 28, 9, 0);                     // the Sunday when the clocks change
  assert.equal(thread({ mid: 'a', to: 'b' }, 'a'), 'b'); assert.equal(thread({ mid: 'a', to: 'b' }, 'b'), 'a'); assert.equal(thread({ mid: 'a' }, 'b'), 'all');
  assert.deepEqual(sum([{ km: 1.5, top: 80, brakes: 1 }, { km: 2, top: 60, jumps: 2 }]), { n: 2, km: 3.5, min: 0, top: 80, fast: 0, hand: 0, brakes: 1, jumps: 2 });
});
