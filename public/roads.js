// Which street is somebody on? The nearest one is not always the right one: a
// position is some metres off, and the next street may be only thirty away.

const RAD = Math.PI / 180, REACH = 70;

/**
 * The streets around `p`, the nearest first: {name, d: metres to its middle,
 * dir: which way it runs there, in degrees}. `list` [{name, lines}], a line is
 * [{lat, lon}, …].
 */
export function around(p, list) {
  const kx = 111320 * Math.cos(p.lat * RAD), ky = 110540, out = new Map();
  for (const { name, lines } of list) for (const l of lines) for (let i = 1; i < l.length; i++) {
    const ax = (l[i - 1].lon - p.lon) * kx, ay = (l[i - 1].lat - p.lat) * ky, bx = (l[i].lon - p.lon) * kx, by = (l[i].lat - p.lat) * ky;
    if (Math.min(ax, bx) > REACH || Math.max(ax, bx) < -REACH || Math.min(ay, by) > REACH || Math.max(ay, by) < -REACH) continue;
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, k = l2 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)) : 0, d = Math.hypot(ax + k * dx, ay + k * dy);
    if (d < REACH && !(out.get(name)?.d <= d)) out.set(name, { name, d, dir: Math.atan2(dx, dy) / RAD });
  }
  return [...out.values()].sort((a, b) => a.d - b.d);
}

/**
 * The one of them that `p` {lat, lon, acc, hdg, mv} is on: {name, close}, or
 * null if there is none. It counts how far away each one is, against how exact
 * the position is; whoever is on the move is hardly on a street that runs across
 * their way; and they are still on the one from before (`was`, an earlier
 * answer) unless another one fits clearly better. `close`: a second one fits
 * almost as well, or it is not right beside them, so all one can say is "near".
 */
export function choose(p, near, was) {
  if (!near.length) return null;
  const go = !!p.mv, blur = Math.max(6, Math.min(60, (go ? 0.55 : 0.7) * (p.acc ?? 20)));
  const all = near.map((s) => {
    const cost = Math.max(0, s.d - 5) / blur + (go && Number.isFinite(p.hdg) ? 3.5 * Math.sin((p.hdg - s.dir) * RAD) ** 2 : 0), stay = s.name === was?.name ? 2.5 : 0;
    return { ...s, pick: cost - stay, cost: cost - (go && !was?.close ? stay : 0) };   // that they were there proves something only while they walk along it
  });
  const best = all.reduce((a, b) => (b.pick < a.pick ? b : a)), rival = Math.min(...all.map((s) => (s === best ? Infinity : s.cost)));
  return { name: best.name, close: rival - best.cost < 1 || best.d > 20 + blur };
}
