// Sound, vibration and emoji flying over the map.

const calm = matchMedia('(prefers-reduced-motion: reduce)');

// ───────── SOS in Morse code: ... --- ... ─────────

const UNIT = 0.11, WORD = [1, 1, 1, 3, 3, 3, 1, 1, 1];                 // dots are 1 unit long, dashes 3
/** When each tone starts and how long it is, in units. One SOS with the pause after it is 34 units. */
export const BEATS = WORD.reduce((all, len, i) => { all.list.push([all.t, len]); all.t += len + (i % 3 === 2 ? 3 : 1); return all; }, { t: 0, list: [] }).list;
const ROUND = 34 * UNIT;
const SHAKE = BEATS.flatMap(([at, len], i) => { const next = BEATS[i + 1]?.[0] ?? 34; return [len * UNIT * 1000, (next - at - len) * UNIT * 1000]; });

let playing = null;
export const hush = () => { playing?.(); playing = null; };

/** Plays "SOS" some times over and shakes the phone along with it. Returns whether there is sound. */
export function morse(times = 1, loud = 0.5) {
  hush();
  const shake = () => navigator.vibrate?.(SHAKE);
  shake();
  const again = times > 1 ? setInterval(shake, ROUND * 1000) : 0;
  const over = setTimeout(hush, times * ROUND * 1000);
  let a = null;
  try {
    a = new AudioContext();
    const o = a.createOscillator(), soft = a.createBiquadFilter(), g = a.createGain(), t0 = a.currentTime + 0.06;
    o.type = 'square'; o.frequency.value = 880; soft.type = 'lowpass'; soft.frequency.value = 3200;
    o.connect(soft); soft.connect(g); g.connect(a.destination);
    g.gain.value = 0;
    for (let n = 0; n < times; n++) {
      for (const [at, len] of BEATS) {
        const on = t0 + n * ROUND + at * UNIT, off = on + len * UNIT;
        g.gain.setValueAtTime(0, on); g.gain.linearRampToValueAtTime(loud, on + 0.006);
        g.gain.setValueAtTime(loud, off - 0.006); g.gain.linearRampToValueAtTime(0, off);
      }
    }
    o.start();
    a.resume?.().catch(() => {});
  } catch { /* a browser without sound; it still shakes */ }
  playing = () => { clearInterval(again); clearTimeout(over); navigator.vibrate?.(0); a?.close().catch(() => {}); };
  return !!a && a.state !== 'suspended';
}

// ───────── emoji ─────────

/** One emoji jumps up from a point on the screen, and a handful of small ones follow it. */
export function burst(emoji, x, y) {
  const box = document.getElementById('fx');
  if (!box || document.hidden) return;
  const fly = (size, dx, up, delay, ms, spin) => {
    const el = document.createElement('span');
    el.textContent = emoji;
    el.className = size;
    box.append(el);
    const at = (a, b, s, r = 0) => `translate(${x + a}px, ${y + b}px) translate(-50%, -50%) scale(${s}) rotate(${r}deg)`;
    const run = calm.matches
      ? el.animate([{ transform: at(0, -40, 1), opacity: 1 }, { transform: at(0, -40, 1), opacity: 1, offset: 0.8 }, { transform: at(0, -40, 1), opacity: 0 }], { duration: 1600, fill: 'both' })
      : el.animate([
        { transform: at(0, 0, 0.3), opacity: 0 }, { transform: at(dx * 0.3, -up * 0.35, 1.15, spin * 0.3), opacity: 1, offset: 0.2 },
        { transform: at(dx * 0.8, -up * 0.8, 1, spin * 0.8), opacity: 1, offset: 0.7 }, { transform: at(dx, -up, 0.9, spin), opacity: 0 },
      ], { duration: ms, delay, easing: 'cubic-bezier(.2, .7, .3, 1)', fill: 'both' });
    run.onfinish = run.oncancel = () => el.remove();
  };
  fly('big', 0, 120, 0, 1700, 0);
  if (!calm.matches) for (let i = 0; i < 9; i++) fly('', (Math.random() - 0.5) * 190, 110 + Math.random() * 190, 60 + i * 70, 1500 + Math.random() * 900, (Math.random() - 0.5) * 70);
}
