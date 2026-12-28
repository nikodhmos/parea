// The map: people, places, routes, and what street somebody is on.
import { mapStyle } from './map-style.js';
import { dist, ring } from './geo.js';
import { html, icon, face, patch } from './ui.js';
import { t } from './i18n.js';
import { ride } from './rides.js';
import { inLang } from './streets.js';

const HUES = {
  sky: '#3db2ff', blue: '#2f5bea', violet: '#7a45e6', magenta: '#c22fa6', rose: '#ff7fa8', orange: '#ff8a1f',
  amber: '#ffc02e', lime: '#9bcb2b', green: '#118049', teal: '#00b3a1', brown: '#8a5836', slate: '#566173',
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const shape = (features) => ({ type: 'FeatureCollection', features });
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const area = (p, r, c, o) => ({ type: 'Feature', properties: { c, o }, geometry: { type: 'Polygon', coordinates: [ring(p, r)] } });

/** Real pictures from above, once somebody comes close: from 16 on they fade in, at 17 they cover the drawn map. */
const PHOTO = [16, 17], AGAIN = 5 * 60e3;
const byZoom = (a, b) => ['interpolate', ['linear'], ['zoom'], PHOTO[0], a, PHOTO[1], b];

export class MapView {
  constructor(box, { dark, lang, center, zoom, on }) {
    this.on = on;
    this.people = []; this.places = []; this.route = null; this.draft = null; this.sel = null;
    this.aim = null;          // where the map is on its way to
    this.spots = new Map();   // where each person is drawn right now
    this.marks = new Map();   // what is on the map: people, piles of people, places
    this.pad = { top: 0, right: 0, bottom: 0, left: 0 };
    this.facing = null;       // which way this phone points
    this.edges = new Map();   // small faces on the border of the map, for whoever is outside it
    this.rim = document.createElement('div');
    this.rim.className = 'rim';
    this.dark = dark; this.lang = lang;
    const gl = window.maplibregl;
    gl.setWorkerUrl(window.mapWorker || '/vendor/maplibre-worker.js');
    this.map = new gl.Map({
      container: box, style: mapStyle(dark, lang), center: center || [22.944, 39.362], zoom: zoom ?? 5.6,
      attributionControl: false, dragRotate: false, pitchWithRotate: false, maxPitch: 0, fadeDuration: 120,
      locale: { 'Marker.Title': '' },
    });
    box.append(this.rim);
    this.map.touchZoomRotate.disableRotation();
    this.map.keyboard.disableRotation();
    this.map.addControl(new gl.AttributionControl({ compact: true }), 'bottom-left');
    this.map.on('style.load', () => this.overlays());
    this.map.on('move', () => this.later());
    this.map.on('dragstart', () => this.on.drag());
    this.map.on('movestart', (e) => { if (e.originalEvent) this.aim = null; });   // from here on they say where to
    this.map.on('click', (e) => { if (!e.originalEvent.target.closest('.mk, .pl')) this.on.tap(e.lngLat); });
    this.map.on('idle', () => this.on.idle());
    this.map.on('zoomend', () => { const near = this.near(); if (near !== this.wasNear) { this.wasNear = near; this.photos(); this.paint(); } });
    this.watchTiles();
    this.watchPhotos();
    this.words();
  }

  /** The names screen readers say, in the app's language. */
  words() {
    this.map.getCanvas().setAttribute('aria-label', t('mapLabel'));
    const info = this.map.getContainer().querySelector('.maplibregl-ctrl-attrib-button');
    info?.setAttribute('aria-label', t('mapInfo'));
    info?.setAttribute('title', t('mapInfo'));
  }

  /** If the free map service is down, fall back to OpenStreetMap's plain picture tiles. */
  watchTiles() {
    let got = false, failed = 0;
    this.map.on('sourcedata', (e) => { if (e.sourceId === 'map' && e.tile) got = true; });
    this.map.on('error', (e) => {
      if (got || this.plain || !(e.sourceId === 'map' || /openfreemap/.test(e.error?.url || e.error?.message || ''))) return;
      if (++failed < 2 && navigator.onLine) return;
      if (!navigator.onLine) return;
      this.plain = true;
      this.map.setStyle({
        version: 8, sources: { map: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 19, attribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>' } },
        layers: [{ id: 'pictures', type: 'raster', source: 'map', paint: { 'raster-saturation': -0.6, 'raster-brightness-max': this.dark ? 0.55 : 1 } }],
      });
    });
  }

  // ───────── pictures from above ─────────

  /** `key` is for the service that has them. Without one, or switched off, the map is as it always was. */
  satellite(key, on) {
    const want = key && on ? key : '';
    if (want === this.photoKey) return;
    this.photoKey = want; this.failedAt = 0;
    this.noPhotos();
    this.photos();
    this.paint();
  }

  near() { return !!this.map.getLayer('photo') && this.map.getZoom() >= PHOTO[0]; }

  photos() {
    const m = this.map;
    if (!this.photoKey || this.plain || !m.getSource('zones') || m.getSource('photo') || Date.now() - (this.failedAt || 0) < AGAIN) return;
    // Where there is no picture that close it answers 404, and the last one there is gets bigger instead.
    // A phone's screen has two or three dots for each point: with pictures of the usual size it would show them blown up that much.
    m.addSource('photo', { type: 'raster', tiles: [`https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false&token=${encodeURIComponent(this.photoKey)}`],
      tileSize: devicePixelRatio >= 2 ? 128 : 256, minzoom: 15, maxzoom: 21, attribution: 'Powered by <a href="https://www.esri.com">Esri</a> · Maxar, Earthstar Geographics, and the GIS User Community' });
    m.addLayer({ id: 'photo', type: 'raster', source: 'photo', minzoom: PHOTO[0] - 0.1, paint: { 'raster-opacity': byZoom(0, 1), 'raster-fade-duration': 200 } }, 'zones');
  }

  /** The first picture is there: letters that can be read on a photo, and circles that stand out. Not before, or they would be white on white. */
  onPhoto() {
    if (this.photoOn || !this.map.getLayer('photo')) return;
    this.photoOn = true;
    const m = this.map;
    for (const { id, type } of m.getStyle().layers) if (type === 'symbol') {
      m.setPaintProperty(id, 'text-color', byZoom(m.getPaintProperty(id, 'text-color'), '#ffffff'));
      m.setPaintProperty(id, 'text-halo-color', byZoom(m.getPaintProperty(id, 'text-halo-color'), '#14171c'));
      m.setPaintProperty(id, 'text-halo-width', byZoom(1.4, 2));
    }
    m.setPaintProperty('zones-edge', 'line-opacity', byZoom(['*', 3, ['get', 'o']], ['min', 1, ['*', 8, ['get', 'o']]]));
    m.setPaintProperty('zones-edge', 'line-width', byZoom(1.5, 2.5));
  }

  /** Switched off, no connection, or the free amount is used up: the drawn map, exactly as without. */
  noPhotos() {
    const m = this.map;
    if (m.getLayer('photo')) m.removeLayer('photo');
    if (m.getSource('photo')) m.removeSource('photo');
    if (!this.photoOn) return;
    this.photoOn = false;
    for (const { id, type, paint } of mapStyle(this.dark, this.lang).layers) if (type === 'symbol' && m.getLayer(id)) for (const k of ['text-color', 'text-halo-color', 'text-halo-width']) m.setPaintProperty(id, k, paint[k]);
    m.setPaintProperty('zones-edge', 'line-opacity', ['*', 3, ['get', 'o']]);
    m.setPaintProperty('zones-edge', 'line-width', 1.5);
  }

  watchPhotos() {
    let failed = 0;
    this.map.on('sourcedata', (e) => { if (e.sourceId === 'photo' && e.tile?.state === 'loaded') { failed = 0; this.onPhoto(); } });
    this.map.on('error', (e) => {
      if (e.sourceId !== 'photo' || e.error?.status === 404 || ++failed < 3) return;
      failed = 0; this.failedAt = Date.now();
      setTimeout(() => { this.noPhotos(); this.paint(); });
    });
  }

  look(dark, lang) {
    if (dark === this.dark && lang === this.lang) return;
    this.dark = dark; this.lang = lang;
    this.words();
    if (!this.plain) this.map.setStyle(mapStyle(dark, lang));
  }

  overlays() {
    const m = this.map, labels = m.getLayer('sea-name') ? 'sea-name' : undefined;
    if (m.getSource('zones')) return;
    m.addSource('zones', { type: 'geojson', data: shape([]) });
    m.addSource('route', { type: 'geojson', data: shape([]) });
    m.addLayer({ id: 'zones', type: 'fill', source: 'zones', paint: { 'fill-color': ['get', 'c'], 'fill-opacity': ['get', 'o'] } }, labels);
    m.addLayer({ id: 'zones-edge', type: 'line', source: 'zones', paint: { 'line-color': ['get', 'c'], 'line-width': 1.5, 'line-opacity': ['*', 3, ['get', 'o']] } }, labels);
    const round = { 'line-cap': 'round', 'line-join': 'round' }, only = (g) => ['==', ['geometry-type'], g];
    m.addLayer({ id: 'route-edge', type: 'line', source: 'route', filter: only('LineString'), layout: round, paint: { 'line-color': this.dark ? '#14171c' : '#ffffff', 'line-width': 8 } });
    m.addLayer({ id: 'route', type: 'line', source: 'route', filter: only('LineString'), layout: round, paint: { 'line-color': ['get', 'c'], 'line-width': 4.5 } });
    m.addLayer({ id: 'route-stops', type: 'circle', source: 'route', filter: only('Point'), paint: { 'circle-radius': ['case', ['get', 'on'], 9, 6], 'circle-color': ['case', ['get', 'on'], ['get', 'c'], this.dark ? '#14171c' : '#ffffff'], 'circle-stroke-width': 3, 'circle-stroke-color': ['get', 'c'] } });
    this.photoOn = false;                                                    // a new style knows nothing of it
    this.photos();
    this.paint();
  }

  setPad(pad) {
    this.pad = pad;
    this.map.setPadding(pad);
  }

  update({ people, places, sel, route, draft, edges, park }) {
    const now = performance.now();
    this.beyond = !!edges; this.park = park;
    this.places = places; this.sel = sel; this.route = route; this.draft = draft;
    this.people = people.filter((p) => p.lat != null);
    const alive = new Set(this.people.map((p) => p.id));
    for (const id of this.spots.keys()) if (!alive.has(id)) this.spots.delete(id);
    for (const p of this.people) {
      const s = this.spots.get(p.id);
      if (!s) { this.spots.set(p.id, { lat: p.lat, lon: p.lon, at: now }); continue; }
      const last = s.to || s;
      if (last.lat === p.lat && last.lon === p.lon) continue;
      // While fresh positions keep coming they glide from one to the next without stopping.
      const gap = now - s.at, live = gap < 5000;
      const east = (p.lon - last.lon) * 111320 * Math.cos(p.lat * Math.PI / 180);
      if (Math.abs(east) > 3) s.west = east < 0;
      s.at = now;
      if (calm.matches || document.hidden || dist(s, p) > 3000) Object.assign(s, { lat: p.lat, lon: p.lon, to: null });
      else Object.assign(s, { from: { lat: s.lat, lon: s.lon }, to: { lat: p.lat, lon: p.lon }, t0: now, live, ms: live ? Math.max(600, Math.min(3000, gap * 1.15)) : 900 });
    }
    this.paint();
    this.later();
  }

  paint() {
    const m = this.map;
    if (!m.getSource('zones')) return;
    const ink = this.dark ? '#dfe5ea' : '#27313b';
    const z = [];
    if (!this.draft) for (const p of this.places) z.push(area(p, p.r, ink, 0.07));
    for (const p of this.people) {
      if (p.rough) z.push(area(p, Math.max(1000, Math.min(p.acc || 0, 3000)), HUES[p.color], 0.16));
      // How far off it may be: always for the one they look at and for themselves, and for anybody else as soon as it could be another house.
      else if (p.acc && (p.id === this.sel || p.me)) z.push(area(p, Math.min(p.acc, 3000), HUES[p.color], 0.12));
      // On a photo twenty metres are the house next door.
      else if (p.acc >= 60 ? !p.at : p.acc && this.near()) z.push(area(p, Math.min(p.acc, 3000), HUES[p.color], 0.08));
    }
    if (this.draft) z.push(area(this.draft, this.draft.r, ink, 0.14));
    m.getSource('zones').setData(shape(z));
    const r = this.route, f = [];
    if (r) {
      for (const line of r.lines) f.push({ type: 'Feature', properties: { c: HUES[r.color] }, geometry: { type: 'LineString', coordinates: line } });
      for (const s of r.stops) f.push({ type: 'Feature', properties: { c: HUES[r.color], on: !!s.on }, geometry: { type: 'Point', coordinates: [s.lon, s.lat] } });
    }
    m.getSource('route').setData(shape(f));
  }

  later() {
    this.frame ||= requestAnimationFrame(() => { this.frame = 0; this.arrange(); });
  }

  /** Move everyone a step, and gather people who would cover each other into one pile. */
  arrange() {
    const now = performance.now(), m = this.map, groups = [], seen = new Set();
    let busy = false;
    for (const p of this.people) {
      const s = this.spots.get(p.id);
      if (s.to) {
        const k = Math.min(1, (now - s.t0) / s.ms), e = s.live ? k : 1 - (1 - k) ** 3;
        s.lat = s.from.lat + (s.to.lat - s.from.lat) * e;
        s.lon = s.from.lon + (s.to.lon - s.from.lon) * e;
        if (k === 1) s.to = null; else busy = true;
      }
      const { x, y } = m.project([s.lon, s.lat]);
      const solo = p.id === this.sel || p.sos;
      const g = !solo && groups.find((q) => !q.solo && Math.hypot(q.x - x, q.y - y) < 56);
      if (g) g.of.push(p); else groups.push({ x, y, solo, of: [p], at: s });
    }
    // A pile stands in the middle of its people.
    for (const g of groups) if (g.of.length > 1) Object.assign(g, m.project([mean(g.of.map((p) => this.spots.get(p.id).lon)), mean(g.of.map((p) => this.spots.get(p.id).lat))]));
    const wide = m.getZoom() > 11;
    // A bubble needs room: not over somebody else's face.
    for (const g of groups) g.says = g.of.length === 1 && !!g.of[0].say && (g.solo || (wide && !groups.some((q) => q !== g && Math.abs(q.x - g.x) < 92 && q.y - g.y > -128 && q.y - g.y < 0)));
    for (const p of this.places) {
      if (this.draft?.id === p.id) continue;
      const q = m.project([p.lon, p.lat]);
      if (groups.some((g) => Math.abs(g.x - q.x) < 74 && q.y - g.y > (g.says ? -108 : -62) && q.y - g.y < 40)) continue;   // somebody's marker is there
      this.mark('pl:' + p.id, p, wide ? 'pl' : 'pl dot', () => html`${icon(p.icon)}<span>${p.name}</span>`, p.name, () => this.on.place(p.id), 1);
      seen.add('pl:' + p.id);
    }
    if (this.park) { this.mark('pl:park', this.park, 'pl', () => html`${icon('park')}<span>${t('car')}</span>`, t('park'), () => {}, 3); seen.add('pl:park'); }
    for (const g of groups) {
      if (g.of.length === 1) {
        const p = g.of[0];
        const cls = `mk${p.id === this.sel ? ' on' : ''}${p.old ? ' old' : ''}${p.sos ? ' sos' : ''}${p.me ? ' me' : ''}${p.me && this.facing !== null && !p.rough ? ' aim' : ''}${p.rough ? ' rough' : ''}${p.mv ? ' ride' : ''}`;
        const say = p.mood ? html`<span class="say big" data-k="mood${p.mood.n}">${p.mood.e}</span>` : g.says ? html`<span class="say" data-k="say">${p.say}</span>` : '';
        this.mark(p.id, this.spots.get(p.id), cls, () => html`${say}${p.mv ? ride(p.mv, face(p), this.spots.get(p.id).west) : face(p)}${p.at && html`<span class="spot">${icon(p.at.icon)}</span>`}<span class="tag">${p.tag || p.name}</span>`, p.name, () => this.on.person(p.id), p.sos ? 9 : p.id === this.sel ? 8 : p.me ? 4 : 5, p.color);
        if (p.me && this.facing !== null) this.marks.get(p.id).el.style.setProperty('--turn', `${this.facing.toFixed(1)}deg`);
        seen.add(p.id);
      } else {
        const of = g.of, id = 'pile:' + of.map((p) => p.id).sort().join();
        const lat = mean(of.map((p) => this.spots.get(p.id).lat)), lon = mean(of.map((p) => this.spots.get(p.id).lon));
        const spot = of[0].at && of.every((p) => p.at === of[0].at) && of[0].at.name;
        const label = spot ? `${spot} · ${of.length}` : t('together', { n: of.length });
        this.mark(id, { lat, lon }, 'mk pile', () => html`<span class="faces">${of.slice(0, 3).map((p) => face(p))}${of.length > 3 && html`<span class="face more"><b>+${of.length - 3}</b></span>`}</span><span class="tag">${label}</span>`,
          of.map((p) => p.name).join(', '), () => this.on.pile(of.map((p) => p.id)), 6);
        seen.add(id);
      }
    }
    for (const [id, k] of this.marks) if (!seen.has(id)) { k.marker.remove(); this.marks.delete(id); }
    this.outside();
    if (busy) this.later();
  }

  /** Whoever is outside the part of the map that can be seen: a small face on its border, on the side where they are. A tap goes there. */
  outside() {
    const box = this.map.getContainer(), p = this.pad, gap = 26, seen = new Set(), all = [];
    const L = p.left + gap, R = box.clientWidth - p.right - gap, T = p.top + gap, B = box.clientHeight - p.bottom - gap + 8, x0 = (L + R) / 2, y0 = (T + B) / 2;
    if (this.beyond && R - L > 80 && B - T > 80) {
      for (const x of this.people) {
        const s = this.spots.get(x.id), at = this.map.project([s.lon, s.lat]);
        if (at.x > L - gap && at.x < R + gap && at.y > T - gap + 40 && at.y < B + gap + 30) continue;
        const dx = at.x - x0, dy = at.y - 30 - y0, k = Math.min((R - L) / 2 / Math.max(1e-6, Math.abs(dx)), (B - T) / 2 / Math.max(1e-6, Math.abs(dy)));
        const e = { x: x0 + dx * Math.min(1, k), y: y0 + dy * Math.min(1, k), a: Math.atan2(dx, -dy) * 180 / Math.PI, of: [x] };
        const g = all.find((q) => Math.hypot(q.x - e.x, q.y - e.y) < 40);
        if (g) g.of.push(x); else all.push(e);
      }
    }
    for (const e of all) {
      const id = e.of[0].id, [first] = e.of;
      seen.add(id);
      let k = this.edges.get(id);
      if (!k) {
        k = { el: document.createElement('button') };
        k.el.type = 'button';
        k.el.addEventListener('click', (ev) => { ev.stopPropagation(); k.tap(); });
        this.rim.append(k.el);
        this.edges.set(id, k);
      }
      k.tap = () => (e.of.length > 1 ? this.on.pile(e.of.map((x) => x.id)) : this.on.person(id));
      k.el.className = `edge${first.sos ? ' sos' : ''}${first.old ? ' old' : ''}`;
      k.el.dataset.c = first.color;
      k.el.style.transform = `translate(${e.x.toFixed(1)}px, ${e.y.toFixed(1)}px)`;
      k.el.style.setProperty('--a', `${e.a.toFixed(0)}deg`);
      const label = e.of.map((x) => x.name).join(', ');
      if (k.label !== label) { k.el.setAttribute('aria-label', label); k.label = label; }
      const body = html`<i></i>${face(first, 'sm')}${e.of.length > 1 && html`<b>+${e.of.length - 1}</b>`}`;
      if (k.sig !== body.s) { patch(k.el, body); k.sig = body.s; }
    }
    for (const [id, k] of this.edges) if (!seen.has(id)) { k.el.remove(); this.edges.delete(id); }
  }

  /** Which way this phone points, or null: a beam under my own face. */
  turn(deg) {
    const had = this.facing;
    this.facing = deg;
    if ((had === null) !== (deg === null)) this.later();
    const me = deg !== null && this.people.find((p) => p.me);
    if (me) this.marks.get(me.id)?.el.style.setProperty('--turn', `${deg.toFixed(1)}deg`);
  }

  mark(id, at, cls, draw, label, tap, z, color) {
    let k = this.marks.get(id);
    if (!k) {
      const el = document.createElement('button');
      el.type = 'button';
      const inner = document.createElement('span');
      inner.className = 'in';
      el.append(inner);
      k = { el, inner, marker: new window.maplibregl.Marker({ element: el, anchor: cls.startsWith('pl') ? 'center' : 'bottom' }) };
      el.addEventListener('click', (e) => { e.stopPropagation(); k.tap(); });
      k.marker.setLngLat([at.lon, at.lat]).addTo(this.map);
      this.marks.set(id, k);
    }
    k.tap = tap;
    if (k.cls !== cls) {                                     // keep the map library's own class names
      k.el.classList.remove(...(k.cls || '').split(' ').filter(Boolean));
      k.el.classList.add(...cls.split(' '));
      k.cls = cls;
      k.el.style.zIndex = z;
    }
    if (color) k.el.dataset.c = color;
    const body = draw(), sig = body.s;
    if (k.sig !== sig) { patch(k.inner, body); k.sig = sig; }
    if (k.label !== label) { k.el.setAttribute('aria-label', label); k.label = label; }
    k.marker.setLngLat([at.lon, at.lat]);
  }

  go(p, zoom) {
    this.aim = [p.lon, p.lat];
    this.map.easeTo({ center: this.aim, zoom: zoom ?? Math.max(this.map.getZoom(), 15.3), duration: calm.matches ? 0 : 650 });
  }

  /** A circle of `r` metres around the middle of the map: come closer if it is too small to aim with, go further away if it doesn't fit. */
  hug(r) {
    const { map, pad } = this, box = map.getContainer(), room = Math.min(box.clientWidth - pad.left - pad.right, box.clientHeight - pad.top - pad.bottom), mid = map.getCenter();
    const zoom = (px) => Math.log2(px * 40075017 * Math.cos(mid.lat * Math.PI / 180) / (512 * r)), z = Math.min(Math.max(map.getZoom(), zoom(56)), zoom(room * 0.46));
    if (Math.abs(z - map.getZoom()) < 0.01) return;
    if (!map.isEasing() || !this.aim) this.aim = [mid.lng, mid.lat];     // or else it is still on its way to the place, and has to get there
    map.easeTo({ center: this.aim, zoom: z, duration: calm.matches ? 0 : 220 });
  }

  /** `flat`: no faces, only a route, which needs the same room on every side. */
  fit(points, max = 16, flat) {
    if (!points.length) return;
    if (points.length === 1) return this.go(points[0], 15);
    this.aim = null;
    const b = new window.maplibregl.LngLatBounds();
    for (const p of points) b.extend([p.lon, p.lat]);
    const box = this.map.getContainer(), room = Math.min(box.clientWidth - this.pad.left - this.pad.right, box.clientHeight - this.pad.top - this.pad.bottom);
    const k = Math.max(10, Math.min(44, room * 0.1));
    // Markers stand on their point, so they need more room above it than below.
    this.map.fitBounds(b, { padding: flat ? { top: k + 14, bottom: k + 14, left: k + 14, right: k + 14 } : { top: k + Math.min(78, room * 0.3), bottom: k, left: k, right: k }, maxZoom: max, duration: calm.matches ? 0 : 650 });
  }

  center() { const c = this.map.getCenter(); return { lat: c.lat, lon: c.lng }; }

  /** Where somebody's face is on the screen, or null if they are not in the part you can see. */
  where(id) {
    const s = this.spots.get(id);
    if (!s) return null;
    const { x, y } = this.map.project([s.lon, s.lat]), box = this.map.getContainer(), p = this.pad;
    return x > p.left && x < box.clientWidth - p.right && y > p.top && y < box.clientHeight - p.bottom + 40 ? { x, y: y - 34 } : null;
  }

  /** A ring around a place somebody just reached. */
  ping(id) {
    const el = this.marks.get('pl:' + id)?.el;
    if (!el) return;
    el.classList.remove('hey');
    void el.offsetWidth;
    el.classList.add('hey');
    setTimeout(() => el.classList.remove('hey'), 2600);
  }

  /** Is this point out on the water, rather than on a bridge or a quay? null when the map can't tell. */
  afloat(p) {
    if (this.plain || !this.map.getLayer('water')) return null;
    const { x, y } = this.map.project([p.lon, p.lat]), box = this.map.getContainer(), near = this.map.getZoom() >= 13;
    if (x < 14 || y < 14 || x > box.clientWidth - 14 || y > box.clientHeight - 14) return null;
    const wet = (a, b) => this.map.queryRenderedFeatures([a, b], { layers: ['water'] }).length > 0;
    if (!wet(x, y)) return false;
    if (near) return !this.map.queryRenderedFeatures([[x - 13, y - 13], [x + 13, y + 13]], { layers: ['minor', 'mid', 'main', 'fast', 'path', 'rail', 'pier', 'pier-area'] }).length;
    return [0, 1, 2, 3, 4, 5, 6, 7].every((i) => wet(x + 13 * Math.cos(i * Math.PI / 4), y + 13 * Math.sin(i * Math.PI / 4)));
  }

  /** The named streets on the map, out of the tiles already on the phone: [{name, lines}]. null while it is too far out to know the small ones. */
  roads() {
    if (this.plain || this.map.getZoom() < 14 || !this.map.getSource('map')) return null;
    const out = [], point = ([lon, lat]) => ({ lat, lon });
    for (const { properties, geometry: g } of this.map.querySourceFeatures('map', { sourceLayer: 'transportation_name' })) {
      const name = inLang(properties, this.lang);
      if (name && /LineString/.test(g.type)) out.push({ name, lines: (g.type === 'LineString' ? [g.coordinates] : g.coordinates).map((l) => l.map(point)) });
    }
    return out;
  }
}
