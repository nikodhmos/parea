// The names of streets, read from the same free map tiles that the map is drawn
// from. No address service is asked, so nobody learns whom it is about.
import { around, choose } from './roads.js';

const SOURCE = 'https://tiles.openfreemap.org/planet', Z = 14;
const names = new Map(), tiles = new Map(), text = new TextDecoder();
let source = null;

const key = (p, lang) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)},${lang}`;
/** What is known about this spot: a name, '' for none, undefined for not asked yet. */
export const known = (p, lang) => names.get(key(p, lang))?.name;
/** Could it also be the next street? Then it is only "near" that one. */
export const loose = (p, lang) => !!names.get(key(p, lang))?.close;
export const learn = (p, lang, name, close = false) => { names.set(key(p, lang), { name, close }); };

/** Protocol buffers, as far as map tiles need them. `on` gets a field's number and its value, or where its bytes begin and end. */
function read(b, at, end, on) {
  const num = () => { let x = 0, k = 1, c; do { c = b[at++]; x += (c & 127) * k; k *= 128; } while (c > 127); return x; };
  while (at < end) {
    const tag = num(), type = tag & 7;
    if (type === 0) on(tag >> 3, num());
    else if (type === 2) { const n = num(); on(tag >> 3, at, at + n); at += n; } else at += type === 1 ? 8 : 4;
  }
}
function numbers(b, at, end) {
  const out = [];
  while (at < end) { let x = 0, k = 1, c; do { c = b[at++]; x += (c & 127) * k; k *= 128; } while (c > 127); out.push(x); }
  return out;
}

/** Every named street in a tile: {names, lines of {lat, lon}}. */
export function streetsIn(b, tx, ty) {
  const out = [];
  read(b, 0, b.length, (no, from, to) => {
    if (no !== 3) return;
    let layer = '', extent = 4096;
    read(b, from, to, (n, x, y) => { if (n === 1) layer = text.decode(b.subarray(x, y)); else if (n === 5) extent = x; });
    if (layer !== 'transportation_name') return;
    const keys = [], vals = [], all = [];
    read(b, from, to, (n, x, y) => {
      if (n === 2) all.push([x, y]);
      else if (n === 3) keys.push(text.decode(b.subarray(x, y)));
      else if (n === 4) { let v = null; read(b, x, y, (k, p, q) => { if (k === 1) v = text.decode(b.subarray(p, q)); }); vals.push(v); }
    });
    const spot = (x, y) => ({ lon: ((tx + x / extent) / 2 ** Z) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + y / extent)) / 2 ** Z))) * 180) / Math.PI });
    for (const [a, z] of all) {
      let tags = [], shape = [], type = 0;
      read(b, a, z, (n, x, y) => { if (n === 2) tags = numbers(b, x, y); else if (n === 3) type = x; else if (n === 4) shape = numbers(b, x, y); });
      if (type !== 2) continue;                                            // lines only
      const names_ = {}, lines = [];
      for (let i = 0; i + 1 < tags.length; i += 2) if (vals[tags[i + 1]] !== null && /^name/.test(keys[tags[i]])) names_[keys[tags[i]]] = vals[tags[i + 1]];
      let x = 0, y = 0;
      const step = (v) => (v % 2 ? -(v + 1) / 2 : v / 2);
      for (let i = 0; i < shape.length;) {
        const what = shape[i] & 7, count = Math.floor(shape[i++] / 8);
        for (let k = 0; k < count && what !== 7; k++) {
          x += step(shape[i++]); y += step(shape[i++]);
          if (what === 1) lines.push([]);
          lines.at(-1)?.push(spot(x, y));
        }
      }
      out.push({ names: names_, lines });
    }
  });
  return out;
}

export const inLang = (n, lang) => (lang === 'el' ? n['name:el'] || n.name : n['name:en'] || n.name_en || n['name:latin'] || n.name) || '';

async function tile(tx, ty) {
  source ??= fetch(SOURCE).then((r) => (r.ok ? r.json() : Promise.reject(new Error('no map')))).then((j) => j.tiles[0]);
  const from = await source.catch((e) => { source = null; throw e; }), r = await fetch(from.replace('{z}', Z).replace('{x}', tx).replace('{y}', ty));
  if (!r.ok) throw new Error('no tile');
  return streetsIn(new Uint8Array(await r.arrayBuffer()), tx, ty);
}

/** The name of the street at a spot, or '' if there is none close by. Without a connection it is asked again another time. */
export async function street(p, lang) {
  const had = known(p, lang);
  if (had !== undefined) return had;
  const n = 2 ** Z, la = (p.lat * Math.PI) / 180, tx = Math.floor(((p.lon + 180) / 360) * n), ty = Math.floor(((1 - Math.asinh(Math.tan(la)) / Math.PI) / 2) * n), id = `${tx}/${ty}`;
  if (!tiles.has(id)) {
    tiles.set(id, tile(tx, ty));
    if (tiles.size > 12) tiles.delete(tiles.keys().next().value);
  }
  const list = await tiles.get(id).catch(() => { setTimeout(() => tiles.delete(id), 30e3); return null; });
  if (!list) return undefined;
  const best = choose(p, around(p, list.map((s) => ({ name: inLang(s.names, lang), lines: s.lines })).filter((s) => s.name)));
  learn(p, lang, best?.name || '', best?.close);
  return known(p, lang);
}
