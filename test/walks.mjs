// A pretend town for phones: where somebody really is every second, and what a phone makes of it.
// Satellites drift, more so indoors. Wifi sometimes says "a street away" and is sure of it.
export const HOME = { lat: 39.36, lon: 22.94 };
const KX = 111320 * Math.cos(HOME.lat * Math.PI / 180), KY = 110540;
export const spot = (x, y) => ({ lat: HOME.lat + y / KY, lon: HOME.lon + x / KX });

/** The same "random" numbers on every run. */
export function dice(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, between: (lo, hi) => lo + (hi - lo) * next(), one: (list) => list[Math.floor(next() * list.length)], bell: (s = 1) => s * Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()) };
}

/** A day, second by second. */
export class Day {
  constructor(seed = 1) { this.d = dice(seed); this.s = []; this.x = 0; this.y = 0; this.way = this.d.between(0, 6.28); this.legs = []; }
  get now() { return this.s.length; }
  put(kind, v, indoors, skew) { this.s.push({ x: this.x, y: this.y, v, kind, indoors, ...(skew && { skew }) }); }
  leg(kind, from) { this.legs.push({ kind, from, to: this.now, x: this.x, y: this.y }); return this; }

  /** `skew`: this building bends every signal by so many metres east and north, for as long as they are inside. */
  stay(sec, indoors = true, skew) { const from = this.now; for (let i = 0; i < sec; i++) this.put('stay', 0, indoors, skew); return this.leg('stay', from); }

  /** `m` metres along streets that turn every now and then. `lights`: has to stop at red ones. */
  go(kind, m, kmh, { lights = false, straight = false } = {}) {
    const { d } = this, from = this.now, top = kmh / 3.6, push = { walk: 1, run: 1.2, bike: 0.7, car: 2 }[kind];
    let v = 0, left = m, turn = d.between(80, 200), red = lights ? d.between(250, 600) : Infinity;
    while (left > 0) {
      const brake = v * v / (2 * Math.max(push, 1.2));
      if (red <= brake) {
        while (v > 0.3) { v = Math.max(0, v - Math.max(push, 1.2)); this.step(v); left -= v; this.put(kind, v, false); }
        for (let i = d.between(12, 45); i > 0; i--) this.put(kind, 0, false);
        red = d.between(250, 700); v = 0;
      }
      v = Math.min(v + push * d.between(0.8, 1.2), top * (1 + 0.08 * Math.sin(this.now / 9)), Math.max(0.8, Math.sqrt(2 * 1.2 * left)));
      if (turn <= 0 && !straight) { this.way += d.one([-1, 1]) * Math.PI / 2; turn = d.between(80, 200) * (kind === 'car' ? 3 : 1); if (v > 5) v = 5; }
      this.step(v); left -= v; turn -= v; red -= v;
      this.put(kind, v, false);
    }
    return this.leg(kind, from);
  }
  step(v) { this.x += v * Math.cos(this.way); this.y += v * Math.sin(this.way); }
  at(sec) { return this.s[Math.max(0, Math.min(this.s.length - 1, Math.round(sec)))]; }
}

/** The receivers of one phone. */
export class Radio {
  /** `towers`: out in the country, where there is no wifi to go by and every cell tower stands for a few kilometres. */
  constructor(day, seed = 1, towers = false) {
    const d = this.d = dice(seed * 7919 + 13);
    this.towers = towers;
    this.h = dice(seed * 31 + 5);
    Object.assign(this, { day, ex: 0, ey: 0, t: -1, wild: 0, wx: 0, wy: 0, sky: true, change: 0, ghosts: [0, 1, 2].map(() => { const a = d.between(0, 6.28), r = d.between(180, 520); return [r * Math.cos(a), r * Math.sin(a), d.between(25, 110)]; }) });
  }

  /** Where the walls make it look as if they were. */
  seen(sec) { const p = this.day.at(sec), [x, y] = p.skew || [0, 0]; return { ...p, x: p.x + x, y: p.y + y }; }

  /** What the satellites say at this second. null: nothing. */
  gps(sec) {
    const { d } = this, p = this.seen(sec);
    for (; this.t < sec; this.t++) {
      const q = this.day.at(this.t + 1), wide = q.indoors ? 14 : 4, k = Math.exp(-1 / 45), n = Math.sqrt(1 - k * k);
      this.ex = this.ex * k + d.bell(wide * n); this.ey = this.ey * k + d.bell(wide * n);
      if (this.wild > 0) this.wild--;
      else if (q.indoors && d.next() < 1 / 400) { const a = d.between(0, 6.28), r = d.between(40, 150); this.wild = d.between(5, 25); this.wx = r * Math.cos(a); this.wy = r * Math.sin(a); }
      if (--this.change < 0) { this.sky = !q.indoors || d.next() < 0.55; this.change = d.between(120, 600); }
      if (!q.indoors) this.sky = true;
    }
    if (!this.sky) return null;
    const odd = this.wild > 0 && p.indoors, still = p.v < 0.1;
    const spd = odd ? d.between(0.8, 5) : still ? (d.next() < (p.indoors ? 0.5 : 0.8) ? 0 : Math.abs(d.bell(p.indoors ? 0.5 : 0.25))) : Math.max(0, p.v + d.bell(0.2 + p.v * 0.03));
    return { ...spot(p.x + this.ex + (odd ? this.wx : 0), p.y + this.ey + (odd ? this.wy : 0)), acc: Math.round(odd ? d.between(15, 50) : p.indoors ? d.between(12, 45) : d.between(4, 9)), spd: +spd.toFixed(1), ...(spd >= 0.5 && { hdg: this.heading(sec, odd) }) };
  }

  /** Which way they go, as the satellites see it. Whoever stands still points anywhere. */
  heading(sec, odd) {
    const a = this.day.at(sec - 1), b = this.day.at(sec), still = odd || Math.hypot(b.x - a.x, b.y - a.y) < 0.3;
    return Math.round(((still ? this.h.between(0, 360) : Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI + this.h.bell(8)) + 720) % 360);
  }

  /** What wifi and cell towers say: right, a street away, or in the next village. Never a speed. It keeps to one story for a minute or so. */
  wifi(sec) {
    const { d } = this, p = this.seen(sec);
    if (this.towers) {                                                     // always the middle of the same cell, word for word, however long they are there
      const size = 3000, cell = (v) => Math.round(v / size), k = cell(p.x) * 31 + cell(p.y) * 17, e = dice(Math.abs(k) + 5);
      return { ...spot(cell(p.x) * size + e.between(-300, 300), cell(p.y) * size + e.between(-300, 300)), acc: Math.round(e.between(1200, 2200)), spd: null };
    }
    if (!this.story || sec > this.until) { const r = d.next(); this.story = r < 0.55 ? 'here' : r < 0.9 ? d.one(this.ghosts) : 'cell'; this.until = sec + d.between(5, 150); }
    if (this.story === 'here') return { ...spot(p.x + d.bell(18), p.y + d.bell(18)), acc: Math.round(d.between(15, 45)), spd: null };
    if (this.story === 'cell') return { ...spot(p.x + d.bell(600), p.y + d.bell(600)), acc: Math.round(d.between(600, 1800)), spd: null };
    const [gx, gy, a] = this.story;
    return { ...spot(p.x + gx + d.bell(5), p.y + gy + d.bell(5)), acc: Math.round(a), spd: null };
  }
}

/** Metres between where somebody is shown and where they really are. */
export const off = (shown, day, sec) => { const p = day.at(sec); return Math.hypot((shown.lon - HOME.lon) * KX - p.x, (shown.lat - HOME.lat) * KY - p.y); };
