// The names of streets, read from a map tile. The tile here is a small part of Volos, drawn by hand in the format the map uses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { street, known } from '../public/streets.js';

const TILE = readFileSync(new URL('./data/volos-14-9236-6240.pbf', import.meta.url));
let asked = [], up = true;
globalThis.fetch = async (url) => {
  asked.push(url);
  if (!up) throw new TypeError('Failed to fetch');
  if (/planet$/.test(url)) return Response.json({ tiles: ['https://tiles.openfreemap.org/planet/2026/{z}/{x}/{y}.pbf'] });
  return /\/14\/9236\/6240\.pbf$/.test(url) ? new Response(TILE) : new Response(null, { status: 404 });
};

test('without a connection there is no name, and it can be asked again', async () => {
  up = false;
  assert.equal(await street({ lat: 39.3615, lon: 22.9437 }, 'el'), undefined);
  up = true;
});

test('the nearest street, in the language of the app, with one look at the tile', async () => {
  asked = [];
  const spot = { lat: 39.36155, lon: 22.94375 };
  // the tile that failed a moment ago is not asked for again at once, so this one uses a fresh copy of the module
  const { street: ask } = await import('../public/streets.js?again');
  assert.equal(await ask(spot, 'el'), 'Δημητριάδος');
  assert.equal(await ask(spot, 'en'), 'Dimitriados');
  assert.equal(await ask({ lat: 39.36155, lon: 22.94376 }, 'el'), 'Δημητριάδος');
  assert.equal(asked.length, 2, asked.join(' '));
});

test('out at sea there is no street, and that is remembered as well', async () => {
  const { street: ask, known: had } = await import('../public/streets.js?sea'), sea = { lat: 39.3515, lon: 22.9405 };
  assert.equal(await ask(sea, 'el'), '');
  assert.equal(had(sea, 'el'), '');
  assert.equal(known(sea, 'el'), undefined);
});
