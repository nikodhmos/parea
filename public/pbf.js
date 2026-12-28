// Map tiles as they come from the free map service: fetching one, and the little of their format that is needed here.
const SOURCE = 'https://tiles.openfreemap.org/planet';
export const text = new TextDecoder();
let source = null;

/** Protocol buffers, as far as map tiles need them. `on` gets a field's number and its value, or where its bytes begin and end. */
export function read(b, at, end, on) {
  const num = () => { let x = 0, k = 1, c; do { c = b[at++]; x += (c & 127) * k; k *= 128; } while (c > 127); return x; };
  while (at < end) {
    const tag = num(), type = tag & 7;
    if (type === 0) on(tag >> 3, num());
    else if (type === 2) { const n = num(); on(tag >> 3, at, at + n); at += n; } else at += type === 1 ? 8 : 4;
  }
}
export function numbers(b, at, end) {
  const out = [];
  while (at < end) { let x = 0, k = 1, c; do { c = b[at++]; x += (c & 127) * k; k *= 128; } while (c > 127); out.push(x); }
  return out;
}

/** Everything in one layer of a tile: {type, tags, lines of {lat, lon}}. A type is 1 for points, 2 for lines and 3 for areas. */
export function layer(b, name, z, tx, ty) {
  const out = [];
  read(b, 0, b.length, (no, from, to) => {
    if (no !== 3) return;
    let is = '', extent = 4096;
    read(b, from, to, (n, x, y) => { if (n === 1) is = text.decode(b.subarray(x, y)); else if (n === 5) extent = x; });
    if (is !== name) return;
    const keys = [], vals = [], all = [];
    read(b, from, to, (n, x, y) => {
      if (n === 2) all.push([x, y]);
      else if (n === 3) keys.push(text.decode(b.subarray(x, y)));
      else if (n === 4) { let v = null; read(b, x, y, (k, p, q) => { if (k === 1) v = text.decode(b.subarray(p, q)); }); vals.push(v); }   // only words count here
    });
    const spot = (x, y) => ({ lon: ((tx + x / extent) / 2 ** z) * 360 - 180, lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * (ty + y / extent)) / 2 ** z))) * 180) / Math.PI });
    for (const [a, end] of all) {
      let pairs = [], shape = [], type = 0;
      read(b, a, end, (n, x, y) => { if (n === 2) pairs = numbers(b, x, y); else if (n === 3) type = x; else if (n === 4) shape = numbers(b, x, y); });
      const tags = {}, lines = [];
      for (let i = 0; i + 1 < pairs.length; i += 2) if (vals[pairs[i + 1]] !== null) tags[keys[pairs[i]]] = vals[pairs[i + 1]];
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
      out.push({ type, tags, lines });
    }
  });
  return out;
}

/** Which tile a spot is in, and where in it, from 0 to 1. */
export function tileAt(p, z) {
  const n = 2 ** z, la = (p.lat * Math.PI) / 180, x = ((p.lon + 180) / 360) * n, y = ((1 - Math.asinh(Math.tan(la)) / Math.PI) / 2) * n;
  return { tx: Math.floor(x), ty: Math.floor(y), fx: x % 1, fy: y % 1 };
}

export async function fetchTile(z, tx, ty) {
  source ??= fetch(SOURCE).then((r) => (r.ok ? r.json() : Promise.reject(new Error('no map')))).then((j) => j.tiles[0]);
  const from = await source.catch((e) => { source = null; throw e; }), r = await fetch(from.replace('{z}', z).replace('{x}', tx).replace('{y}', ty));
  if (r.status === 204) return new Uint8Array(0);                       // nothing but sea
  if (!r.ok) throw new Error('no tile');
  return new Uint8Array(await r.arrayBuffer());
}
