// The web app in a real Chrome, against the real server code: npm run test:web
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { crew, at, clock, MIN, HOUR } from './cloud.mjs';
import { start, stop, world, open, seatOf, until, wait } from './browser.mjs';

const HOME = [39.36, 22.94];
const chrome = await start();
const need = { skip: chrome ? false : 'needs Chrome, see CHROME in test/browser.mjs', timeout: 60000 };
after(async () => { await stop(); setTimeout(() => process.exit(), 50).unref(); });
const has = (page, where, re, ms) => until(async () => re.test(await page.text(where)), ms);

test('1. an old position says why it is old, in the list and on the person', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  await b.link();
  await b.report({ _type: 'location', lat: HOME[0], lon: HOME[1], acc: 9, tst: clock() / 1000 });
  await b.report({ _type: 'gps', why: 'off' });
  const p = await open(net, { storage: seatOf(a) });
  assert.ok(await has(p, '#panel', /Νίκος/));
  assert.ok(await p.locator(`.person.old[data-id="${b.id}"]`).count(), 'greyed out at once, not after five minutes');
  await p.locator(`.person[data-id="${b.id}"]`).click();
  assert.ok(await has(p, '#panel', /Η τοποθεσία είναι κλειστή στο κινητό/), await p.text('#panel'));
});

test('2. during an SOS the screen says "exact", and that a pause waits for "I\'m OK"', need, async () => {
  const { cloud, net } = await world(), [a, b] = await crew(cloud, 'Άννα', 'Νίκος');
  const p = await open(net, { storage: seatOf(b) });
  assert.ok(await until(() => a.sees(b).loc));
  await b.say('sos', { on: true });
  assert.ok(await has(p, '#notes', /SOS είναι ανοιχτό/), await p.text('#notes'));
  await p.locator('.self .chip').click();
  assert.ok(await has(p, 'dialog', /ισχύει μόλις πατήσεις «Είμαι καλά»/), await p.text('dialog'));
  await p.locator('dialog [data-do=pause][data-v="0"]').click();
  await wait(1500);
  assert.ok(a.sees(b).loc, 'friends still see them');
  assert.ok(await has(p, '.self', /φαίνεται ακριβώς πού είσαι/), await p.text('.self'));
  assert.deepEqual((await p.saved()).todo, {}, 'the server has the choice, so the phone stops repeating it');
  await p.locator('dialog [data-do=close]').click();
  await p.locator('[data-do=sosEnd]').click();
  assert.ok(await until(() => a.sees(b).mode === 'paused' && !a.sees(b).loc), 'the pause begins now');
});
