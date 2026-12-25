// Distance and route maths, shared by the app and the server.

const RAD = Math.PI / 180;

/** Metres between two {lat, lon} points. */
export function dist(a, b) {
  const dLat = (b.lat - a.lat) * RAD, dLon = (b.lon - a.lon) * RAD;
  const s = Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Snap a position to a grid of about 1 km, for people who share roughly. */
export function coarse({ lat, lon }) {
  const la = Math.round(lat / 0.01) * 0.01;
  const step = 0.01 / Math.max(0.1, Math.cos(la * RAD));
  return { lat: +la.toFixed(5), lon: +(Math.round(lon / step) * step).toFixed(5) };
}

/** A circle as a GeoJSON ring, `r` in metres. */
export function ring({ lat, lon }, r, n = 64) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI;
    out.push([
      lon + (r * Math.cos(a)) / (111320 * Math.cos(lat * RAD)),
      lat + (r * Math.sin(a)) / 110540,
    ]);
  }
  return out;
}

const NEAR = 120, STOP = 5 * 6e4, GAP = 20 * 6e4;

/**
 * Turn a day of points [[ts, lat, lon, speed], …] into stops, trips and gaps.
 * A stop is 5 minutes or more within 120 m. A gap is 20 minutes or more
 * without news, ending somewhere else.
 */
export function segments(pts, now = Date.now()) {
  const P = pts.map(([ts, lat, lon, spd]) => ({ ts, lat, lon, spd: spd || 0 }));
  const out = [];
  let trip = null;
  const endTrip = (to) => {
    if (!trip) return;
    trip.end = to.ts;
    if (trip.m > 150) out.push(trip);
    trip = null;
  };
  let i = 0;
  while (i < P.length) {
    let j = i;
    while (j + 1 < P.length && dist(P[i], P[j + 1]) <= NEAR) j++;
    const last = j === P.length - 1;
    const end = last ? Math.max(P[j].ts, Math.min(now, P[j].ts + GAP)) : P[j + 1].ts;
    // Time standing still counts up to the moment they were next seen moving.
    const stayed = (last ? end : P[j].ts) - P[i].ts;
    const long = stayed >= STOP || (!last && P[j + 1].ts - P[j].ts >= STOP && dist(P[j], P[j + 1]) < 400);
    if (long) {
      endTrip(P[i]);
      const c = P.slice(i, j + 1);
      out.push({
        kind: 'stop', start: P[i].ts, end: last ? end : P[j].ts, open: last,
        lat: c.reduce((s, p) => s + p.lat, 0) / c.length,
        lon: c.reduce((s, p) => s + p.lon, 0) / c.length,
      });
      if (last) break;
    }
    // Walk on from the end of this stop, or one point at a time.
    const k = long ? j : i;
    if (k + 1 >= P.length) break;
    const a = P[k], b = P[k + 1], d = dist(a, b);
    if (b.ts - a.ts > GAP && d > 400) {
      endTrip(a);
      out.push({ kind: 'gap', start: a.ts, end: b.ts });
    } else {
      trip ||= { kind: 'trip', start: a.ts, m: 0, top: 0 };
      trip.m += d;
      trip.top = Math.max(trip.top, b.spd, a.spd);
    }
    i = k + 1;
  }
  if (trip) endTrip(P[P.length - 1]);

  // Two stops in a row at the same spot are one stop.
  return out.reduce((all, s) => {
    const p = all[all.length - 1];
    if (p?.kind === 'stop' && s.kind === 'stop' && dist(p, s) < 160) {
      if (s.end - s.start > p.end - p.start) Object.assign(p, { lat: s.lat, lon: s.lon });
      Object.assign(p, { end: s.end, open: s.open });
    } else all.push(s);
    return all;
  }, []);
}

/**
 * Give every stop its place, and join stops that are really one visit: moving
 * about a campus is not leaving it. `m` is the person as the group sees them now;
 * the stop they are at must say the same as their status does.
 */
export function visits(segs, places, m) {
  const out = [];
  for (const seg of segs) {
    const s = { ...seg };
    if (s.kind === 'stop') {
      s.place = s.open && m ? places.find((p) => p.id === m.place) || null
        : places.map((p) => [dist(p, s), p]).filter(([d, p]) => d <= p.r + 40).sort((a, b) => a[0] - b[0])[0]?.[1] || null;
      const trip = out.at(-1)?.kind === 'trip' && out.at(-1).m < 600 ? out.at(-1) : null, last = trip ? out.at(-2) : out.at(-1);
      if (s.place && last?.kind === 'stop' && last.place?.id === s.place.id) {
        if (trip) out.pop();
        Object.assign(last, { end: s.end, open: s.open });
        if (s.open && m?.since) last.start = Math.max(m.since, segs[0].start);
        continue;
      }
      if (s.open && m?.since && m.place) s.start = m.since;
    }
    out.push(s);
  }
  return out;
}

/** Metres from point p to the line a–b (all {lat, lon}); fine for city distances. */
export function toLine(p, a, b) {
  const kx = 111320 * Math.cos(p.lat * RAD), ky = 110540;
  const ax = (a.lon - p.lon) * kx, ay = (a.lat - p.lat) * ky;
  const bx = (b.lon - p.lon) * kx, by = (b.lat - p.lat) * ky;
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}
