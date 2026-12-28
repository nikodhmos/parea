// The town or village somebody is in, read from the same free map tiles as the map. Nobody is asked, so nobody learns whom it is about.
import { dist } from './geo.js';
import { layer, tileAt, fetchTile } from './pbf.js';

const Z = 11;                                                          // about 15 km across, with every village in it
/** How far a settlement reaches from the middle of its name, in metres, more or less. */
const REACH = { city: 9000, town: 4500, village: 2600, suburb: 1800, borough: 3500, hamlet: 900 };
const EDGE = 0.18;                                                     // this close to the border of a tile, the next one counts too
const tiles = new Map(), found = new Map();

const inLang = (n, lang) => (lang === 'el' ? n['name:el'] || n.name : n['name:en'] || n.name_en || n['name:latin'] || n.name) || '';
const key = (p, lang) => `${p.lat.toFixed(3)},${p.lon.toFixed(3)},${lang}`;

/** Every settlement in a tile: {kind, names, lat, lon}. */
export const townsIn = (b, tx, ty, z = Z) => layer(b, 'place', z, tx, ty).filter((f) => f.type === 1 && REACH[f.tags.class] && f.lines[0]?.[0])
  .map(({ tags, lines }) => ({ kind: tags.class, names: tags, ...lines[0][0] }));

/** The one this spot belongs to: near for its size. */
export function pickTown(p, list, lang) {
  let best = null, least = 1;
  for (const s of list) {
    const k = dist(p, s) / REACH[s.kind];
    if (k < least && inLang(s.names, lang)) { least = k; best = s; }
  }
  return best ? inLang(best.names, lang) : '';
}

/** What is known already: a name, '' for none, undefined for not asked yet. */
export const townKnown = (p, lang) => found.get(key(p, lang));
export const learnTown = (p, lang, name) => { found.set(key(p, lang), name); };

function tile(tx, ty) {
  const id = `${tx}/${ty}`;
  if (!tiles.has(id)) {
    tiles.set(id, fetchTile(Z, tx, ty).then((b) => townsIn(b, tx, ty)).catch(() => { setTimeout(() => tiles.delete(id), 60e3); return null; }));
    if (tiles.size > 24) tiles.delete(tiles.keys().next().value);
  }
  return tiles.get(id);
}

/** The name of the town around a spot. Without a connection it is undefined, and asked again another time. */
export async function town(p, lang) {
  const had = townKnown(p, lang);
  if (had !== undefined) return had;
  const { tx, ty, fx, fy } = tileAt(p, Z), xs = [tx, ...(fx < EDGE ? [tx - 1] : fx > 1 - EDGE ? [tx + 1] : [])], ys = [ty, ...(fy < EDGE ? [ty - 1] : fy > 1 - EDGE ? [ty + 1] : [])];
  const lists = await Promise.all(xs.flatMap((x) => ys.map((y) => tile(x, y))));
  if (lists.some((l) => !l)) return undefined;
  if (found.size > 400) found.clear();
  learnTown(p, lang, pickTown(p, lists.flat(), lang));
  return townKnown(p, lang);
}
