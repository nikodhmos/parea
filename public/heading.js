// Which way this phone points, for the beam under my own face on the map.
const RAD = Math.PI / 180;

/**
 * From the three angles a browser gives to a direction on the map. Lying flat it
 * is where the top edge points, and held up it is where the back looks: both
 * together, so that nothing jumps in between. null when it hangs upside down.
 */
export function towards(alpha, beta, gamma, turned = 0) {
  const [a, b, g] = [alpha, beta, gamma].map((x) => x * RAD), { sin, cos } = Math;
  if (cos(b) * cos(g) < -0.2) return null;                              // the screen looks at the floor
  const east = -cos(b) * sin(a) - (cos(g) * sin(a) * sin(b) + cos(a) * sin(g)), north = cos(a) * cos(b) - (sin(a) * sin(g) - cos(a) * cos(g) * sin(b));
  return Math.hypot(east, north) < 0.15 ? null : (Math.atan2(east, north) / RAD + turned + 720) % 360;
}

/** The shorter way round from one direction to another, in degrees. */
export const turn = (from, to) => ((to - from + 540) % 360) - 180;

let on = null, at = null, said = null, last = 0, asked = false;

function got(e) {
  const turned = screen.orientation?.angle ?? window.orientation ?? 0;
  let now = null;
  if (Number.isFinite(e.webkitCompassHeading)) now = e.webkitCompassAccuracy < 0 ? null : (e.webkitCompassHeading + turned + 360) % 360;   // iPhone
  else if ((e.absolute || e.type === 'deviceorientationabsolute') && Number.isFinite(e.alpha)) now = towards(e.alpha, e.beta, e.gamma, turned);
  if (now === null) return;
  at = at === null ? now : (at + turn(at, now) * 0.25 + 360) % 360;     // a compass trembles
  const t = performance.now();
  if (t - last < 60 || (said !== null && Math.abs(turn(said, at)) < 1.5)) return;
  last = t;
  said = at;
  on?.(at);
}
const NAME = 'ondeviceorientationabsolute' in globalThis ? 'deviceorientationabsolute' : 'deviceorientation';

/** Tells `f` the direction as often as it changes, for as long as the page is on the screen. */
export function follow(f) {
  if (on || typeof DeviceOrientationEvent === 'undefined') return;
  on = f;
  addEventListener(NAME, got);
}
export function rest() {
  if (!on) return;
  removeEventListener(NAME, got);
  on(null);
  on = at = said = null;
}

/** An iPhone asks its owner first, and only when they have just touched something. */
export async function allow() {
  if (asked || typeof DeviceOrientationEvent === 'undefined' || !DeviceOrientationEvent.requestPermission) return;
  asked = true;
  await DeviceOrientationEvent.requestPermission().catch(() => {});
}
