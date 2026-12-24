// The map's look: quiet greys, so the only strong colours on it are your friends.
// Tiles come from OpenFreeMap (free, no key), data from OpenStreetMap.

const HOST = 'https://tiles.openfreemap.org';

const LIGHT = {
  land: '#eff1f0', town: '#e9ebea', wood: '#d3e5cb', grass: '#dcebd3', sand: '#f3ecd6', campus: '#e6e8f0', pitch: '#cfe4c6',
  water: '#aed6ea', house: '#dfe2e2', houseLine: '#d2d6d6', road: '#ffffff', edge: '#d6dadb', main: '#ffffff', mainEdge: '#c3c9cc',
  fast: '#ffeab5', fastEdge: '#dcbf78', path: '#c4c9ca', rail: '#c0c5c8', border: '#a4abb1',
  city: '#1f252c', area: '#5a636d', street: '#59626b', poi: '#6d7680', sea: '#3f7e9c', halo: '#f7f8f8',
};
const DARK = {
  land: '#1b1f25', town: '#1f2329', wood: '#1c2c25', grass: '#1d2a26', sand: '#2a2822', campus: '#22262f', pitch: '#213329',
  water: '#0d2636', house: '#272c34', houseLine: '#2f353e', road: '#363d47', edge: '#15181d', main: '#454d59', mainEdge: '#14171b',
  fast: '#5d5337', fastEdge: '#17171a', path: '#39404a', rail: '#3b424c', border: '#58616d',
  city: '#eef1f4', area: '#a3acb8', street: '#a9b2bd', poi: '#8b95a1', sea: '#6ba6c3', halo: '#15181d',
};

export function mapStyle(dark, lang) {
  const c = dark ? DARK : LIGHT;
  const name = lang === 'el'
    ? ['coalesce', ['get', 'name:el'], ['get', 'name']]
    : ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']];
  const wide = (...stops) => ['interpolate', ['exponential', 1.5], ['zoom'], ...stops];
  const cls = (...v) => ['match', ['get', 'class'], v, true, false];
  const above = ['!=', ['get', 'brunnel'], 'tunnel'];
  const lines = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false];
  const areas = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false];
  const layer = (id, type, from, rest) => ({ id, type, source: 'map', 'source-layer': from, ...rest });
  const fill = (id, from, color, filter, rest = {}) => layer(id, 'fill', from, { filter, paint: { 'fill-color': color, 'fill-antialias': false }, ...rest });
  const line = (id, from, color, width, filter, rest = {}, paint = {}) =>
    layer(id, 'line', from, { filter, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width, ...paint }, ...rest });
  const label = (id, from, { font = 'Regular', size, color, layout = {}, ...rest }) =>
    layer(id, 'symbol', from, {
      layout: { 'text-field': name, 'text-font': [`Noto Sans ${font}`], 'text-size': size, 'text-max-width': 8, ...layout },
      paint: { 'text-color': color, 'text-halo-color': c.halo, 'text-halo-width': 1.4, 'text-halo-blur': 0.4 }, ...rest,
    });

  const minor = ['all', cls('minor', 'service', 'track', 'busway'), above, lines];
  const mid = ['all', cls('tertiary', 'secondary'), above, lines];
  const main = ['all', cls('primary', 'trunk'), above, lines];
  const fast = ['all', cls('motorway'), above, lines];

  return {
    version: 8,
    glyphs: `${HOST}/fonts/{fontstack}/{range}.pbf`,
    sources: { map: { type: 'vector', url: `${HOST}/planet`, attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> <a href="https://www.openmaptiles.org/">© OpenMapTiles</a> <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>' } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': c.land } },
      fill('town', 'landuse', c.town, cls('residential', 'suburb', 'neighbourhood', 'commercial', 'industrial', 'retail')),
      fill('campus', 'landuse', c.campus, cls('school', 'university', 'college', 'hospital', 'military')),
      fill('wood', 'landcover', c.wood, cls('wood')),
      fill('grass', 'landcover', c.grass, cls('grass')),
      fill('sand', 'landcover', c.sand, cls('sand')),
      fill('park', 'park', c.grass, areas),
      fill('pitch', 'landuse', c.pitch, cls('pitch', 'stadium', 'playground', 'cemetery', 'track')),
      fill('water', 'water', c.water, above),
      line('river', 'waterway', c.water, wide(9, 0.6, 14, 2, 18, 9), above),
      fill('runway-area', 'aeroway', c.town, areas, { minzoom: 10 }),
      line('runway', 'aeroway', c.road, wide(10, 1, 16, 26), ['all', lines, cls('runway', 'taxiway')], { minzoom: 10 }),
      fill('pier-area', 'transportation', c.land, ['all', areas, cls('pier')]),
      line('pier', 'transportation', c.land, wide(13, 1.5, 18, 12), ['all', lines, cls('pier')]),
      layer('houses', 'fill', 'building', { minzoom: 14, paint: { 'fill-color': c.house, 'fill-outline-color': c.houseLine, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] } }),
      line('ferry', 'transportation', c.sea, 1, cls('ferry'), {}, { 'line-dasharray': [4, 4], 'line-opacity': 0.5 }),
      line('tunnel', 'transportation', c.edge, wide(12, 1, 18, 14), ['all', ['==', ['get', 'brunnel'], 'tunnel'], lines, cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor')], { minzoom: 12 }, { 'line-opacity': 0.6 }),
      line('path', 'transportation', c.path, wide(14, 0.8, 18, 3), ['all', lines, cls('path', 'pedestrian')], { minzoom: 14 }, { 'line-dasharray': [1.5, 1.8] }),
      line('rail', 'transportation', c.rail, wide(11, 0.6, 18, 3), ['all', lines, cls('rail', 'transit')], { minzoom: 11 }),
      line('minor-edge', 'transportation', c.edge, wide(13, 1.6, 14, 4.5, 18, 23), minor, { minzoom: 13 }),
      line('mid-edge', 'transportation', c.mainEdge, wide(9, 1.2, 14, 7, 18, 30), mid, { minzoom: 9 }),
      line('main-edge', 'transportation', c.mainEdge, wide(6, 1, 10, 3.2, 14, 9, 18, 36), main, { minzoom: 6 }),
      line('fast-edge', 'transportation', c.fastEdge, wide(5, 1, 10, 4.4, 14, 11, 18, 40), fast, { minzoom: 5 }),
      line('minor', 'transportation', c.road, wide(13, 0.8, 14, 3, 18, 20), minor, { minzoom: 13 }),
      line('mid', 'transportation', c.main, wide(9, 0.6, 14, 5.2, 18, 27), mid, { minzoom: 9 }),
      line('main', 'transportation', c.main, wide(6, 0.5, 10, 2, 14, 7, 18, 33), main, { minzoom: 6 }),
      line('fast', 'transportation', c.fast, wide(5, 0.5, 10, 3, 14, 9, 18, 37), fast, { minzoom: 5 }),
      line('border', 'boundary', c.border, wide(3, 0.7, 10, 2), ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], {}, { 'line-opacity': 0.7 }),

      label('sea-name', 'water_name', { font: 'Italic', size: 13, color: c.sea }),
      label('number', 'housenumber', { size: 11, color: c.poi, minzoom: 17.5, layout: { 'text-field': ['get', 'housenumber'] } }),
      label('street-small', 'transportation_name', { size: 12, color: c.street, minzoom: 15, filter: ['all', lines, cls('minor', 'service', 'path', 'track')], layout: { 'symbol-placement': 'line' } }),
      label('street-big', 'transportation_name', { size: 12.5, color: c.street, minzoom: 13, filter: ['all', lines, cls('motorway', 'trunk', 'primary', 'secondary', 'tertiary')], layout: { 'symbol-placement': 'line' } }),
      label('poi-some', 'poi', { size: 11.5, color: c.poi, minzoom: 15.5, maxzoom: 17, filter: ['<', ['get', 'rank'], 8] }),
      label('poi-all', 'poi', { size: 11.5, color: c.poi, minzoom: 17, filter: ['<', ['get', 'rank'], 30] }),
      label('area', 'place', { size: 12.5, color: c.area, minzoom: 12, maxzoom: 16, filter: cls('suburb', 'quarter', 'neighbourhood', 'hamlet') }),
      label('village', 'place', { size: ['interpolate', ['linear'], ['zoom'], 9, 11, 14, 15], color: c.area, minzoom: 9, filter: cls('village', 'island') }),
      label('town-name', 'place', { font: 'Bold', size: ['interpolate', ['linear'], ['zoom'], 6, 11, 13, 17], color: c.city, minzoom: 6, maxzoom: 15, filter: cls('town') }),
      label('city-name', 'place', { font: 'Bold', size: ['interpolate', ['linear'], ['zoom'], 4, 12, 12, 21], color: c.city, maxzoom: 14.5, filter: cls('city') }),
      label('country', 'place', { font: 'Bold', size: 13, color: c.area, maxzoom: 7, filter: cls('country') }),
    ],
  };
}
