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

const NEAR = 120, STOP = 5 * 6e4, GAP = 20 * 6e4, REST = 2.5 * 6e4;

/**
 * Turn points [[ts, lat, lon, speed, kind], …] into stops, trips and gaps. On the way
 * there is a point every few seconds; whoever stays somewhere has one when they
 * came and one when they left. A stop is 5 minutes or more within 120 m, a gap
 * 20 minutes or more without news, ending somewhere else.
 */
export function segments(pts, now = Date.now()) {
  const P = [], out = [];
  let trip = null;
  for (const [ts, lat, lon, spd, mv] of pts) {
    const p = { ts, lat, lon, spd: spd || 0, mv }, a = P.at(-1), d = a ? dist(a, p) : 0;
    // Seen again minutes later, a street further on: they stayed at one of the two. Whoever was on the way has gone on to the second.
    if (a && ts - a.ts >= STOP && d > NEAR && d < 400) {
      const b = P.at(-2), passing = b && a.ts - b.ts < GAP && dist(a, b) > NEAR;
      P.push(passing ? { ...p, ts: a.ts + d * 800 } : { ...a, ts: ts - d * 800 });
    }
    P.push(p);
  }
  const endTrip = (to) => {
    if (trip && trip.m > 150) { const { by, from, ...rest } = trip; out.push({ ...rest, end: to.ts, mv: Object.keys(by).sort((x, y) => by[y] - by[x])[0] || null }); }
    trip = null;
  };
  const move = (a, b) => {
    const d = dist(a, b);
    if (b.ts - a.ts > GAP && d > 400) {
      endTrip(a);
      out.push({ kind: 'gap', start: a.ts, end: b.ts });
      return;
    }
    trip ||= { kind: 'trip', start: a.ts, m: 0, top: 0, by: {}, from: a, far: 0 };
    trip.m += d;
    trip.far = Math.max(trip.far, dist(trip.from, b));
    if (b.mv || a.mv) trip.by[b.mv || a.mv] = (trip.by[b.mv || a.mv] || 0) + d;   // on foot to the car, and then ten kilometres: that was by car
    trip.top = Math.max(trip.top, b.spd, a.spd);
  };

  for (let i = 0; i < P.length;) {
    let j = i, a = -1, b = -1, busy = 0;                                   // around here until j; from a to b without a move
    for (; j + 1 < P.length && dist(P[i], P[j + 1]) <= NEAR; j++) {
      if (P[j + 1].mv) busy++;
      if (P[j + 1].ts - P[j].ts < REST) continue;
      if (a < 0) a = j;
      b = j + 1;
    }
    const last = P.length - 1, on = Math.max(P[last].ts, Math.min(now, P[last].ts + GAP));
    // No long rest, but maybe they are busy around here; not if they were seen walking all the time, round and round the block.
    if (a < 0 || (b === last ? on : P[b].ts) - P[a].ts < STOP) { a = i; b = busy > (j - i) / 2 && j < last ? i : j; }
    const end = b === last ? on : P[b].ts;
    if (end - P[a].ts >= STOP) {
      for (let k = i; k < a; k++) move(P[k], P[k + 1]);
      endTrip(P[a]);
      const c = P.slice(a, b + 1);
      out.push({
        kind: 'stop', start: P[a].ts, end, open: b === last,
        lat: c.reduce((s, p) => s + p.lat, 0) / c.length,
        lon: c.reduce((s, p) => s + p.lon, 0) / c.length,
      });
      i = b;
    }
    if (i < last) move(P[i], P[i + 1]);
    i++;
  }
  if (P.length) endTrip(P[P.length - 1]);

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
 * about a campus is not leaving it, but going to the kiosk round the corner is. `m` is the person as the group sees them now;
 * the stop they are at must say the same as their status does.
 */
export function visits(segs, places, m) {
  const out = [];
  for (const seg of segs) {
    const s = { ...seg };
    if (s.kind === 'stop') {
      s.place = s.open && m ? places.find((p) => p.id === m.place) || null
        : places.map((p) => [dist(p, s), p]).filter(([d, p]) => d <= p.r + 40).sort((a, b) => a[0] - b[0])[0]?.[1] || null;
      const trip = out.at(-1)?.kind === 'trip' && out.at(-1).m < 600 && !(out.at(-1).far > (s.place?.r || 0) + 60) ? out.at(-1) : null, last = trip ? out.at(-2) : out.at(-1);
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
