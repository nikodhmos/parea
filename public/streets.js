// The names of streets, read from the same free map tiles that the map is drawn
// from. No address service is asked, so nobody learns whom it is about.
import { around, choose } from './roads.js';
import { layer, tileAt, fetchTile } from './pbf.js';

const Z = 14;
const names = new Map(), tiles = new Map();

const key = (p, lang) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)},${lang}`;
/** What is known about this spot: a name, '' for none, undefined for not asked yet. */
export const known = (p, lang) => names.get(key(p, lang))?.name;
/** Could it also be the next street? Then it is only "near" that one. */
export const loose = (p, lang) => !!names.get(key(p, lang))?.close;
export const learn = (p, lang, name, close = false) => { names.set(key(p, lang), { name, close }); };

/** Every named street in a tile: {names, lines of {lat, lon}}. */
export const streetsIn = (b, tx, ty) => layer(b, 'transportation_name', Z, tx, ty).filter((f) => f.type === 2)
  .map(({ tags, lines }) => ({ names: Object.fromEntries(Object.entries(tags).filter(([k]) => /^name/.test(k))), lines }));

export const inLang = (n, lang) => (lang === 'el' ? n['name:el'] || n.name : n['name:en'] || n.name_en || n['name:latin'] || n.name) || '';

/** The name of the street at a spot, or '' if there is none close by. Without a connection it is asked again another time. */
export async function street(p, lang) {
  const had = known(p, lang);
  if (had !== undefined) return had;
  const { tx, ty } = tileAt(p, Z), id = `${tx}/${ty}`;
  if (!tiles.has(id)) {
    tiles.set(id, fetchTile(Z, tx, ty).then((b) => streetsIn(b, tx, ty)));
    if (tiles.size > 12) tiles.delete(tiles.keys().next().value);
  }
  const list = await tiles.get(id).catch(() => { setTimeout(() => tiles.delete(id), 30e3); return null; });
  if (!list) return undefined;
  const best = choose(p, around(p, list.map((s) => ({ name: inLang(s.names, lang), lines: s.lines })).filter((s) => s.name)));
  learn(p, lang, best?.name || '', best?.close);
  return known(p, lang);
}
