// One person's history: a bar for the whole day, and under it how long they were where.
import { html, icon } from './ui.js';
import { t, getLang, clock, far, fast, lasted, short, weekday } from './i18n.js';
import { segments, visits } from './geo.js';

const MIN = 6e4, DAY = 864e5;

/** When a day begins, in the time zone of whoever is looking. `back` days before the one of `now`. */
export const midnight = (now, back = 0) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - back); return +d; };

/** The days to choose from: as far back as this person's route is kept. */
export const daysOf = (m, now) => [0, 1, 2, 3, 4].filter((k) => !k || k <= m.days).map((k) => ({ k, from: midnight(now, k), to: midnight(now, k - 1) }));

/** What happened on that day, from the points the server sent for it: stops, trips and stretches without news, cut at midnight. */
export function story(got, day, places, m, now) {
  const all = visits(segments(got.pts, got.open ? now : got.pts.at(-1)?.[0], places), places, got.open ? m : null), out = [];
  for (const s of all) {
    const start = Math.max(s.start, day.from), end = Math.min(s.end, day.to);
    if (end - start < (s.kind === 'stop' ? MIN : 1)) continue;
    out.push({ ...s, start, end, open: !!(s.open && got.open), ...(s.kind === 'trip' && { m: (s.m * (end - start)) / Math.max(1, s.end - s.start) }) });
  }
  return out;
}

/** The whole day as one bar, midnight to midnight: broad where they stayed, thin on the way, empty where nothing is known. */
export function bar(list, day, now, wide, on, color) {
  const H = 46, x = (ts) => ((ts - day.from) / (day.to - day.from)) * wide, at = (h) => { const d = new Date(day.from); d.setHours(h); return h === 24 ? wide : x(+d); };
  const r = (n) => +n.toFixed(1);
  const stay = (s, i) => {
    const a = x(s.start), w = Math.max(4, x(s.end) - a), room = Math.floor((w - 8) / 7.9), name = s.name || '', time = short(s.end - s.start);
    const label = name && room >= Math.min(name.length, 5) ? (name.length > room ? `${name.slice(0, room - 1)}…` : name) : '', brief = time.length * 6.3 < w - 5;
    return html`<g class="stay${i === on ? ' on' : ''}" data-do="stopAt" data-i="${i}"><rect x="${r(a)}" y="1" width="${r(w)}" height="${H - 2}" rx="${r(Math.min(8, w / 2))}"/>
      ${label && html`<text class="nm" x="${r(a + w / 2)}" y="${brief ? 20 : 28}">${label}</text>`}${brief && html`<text x="${r(a + w / 2)}" y="${label ? 36 : 28}">${time}</text>`}</g>`;
  };
  const way = (s, i) => { const a = x(s.start); return html`<rect class="way${i === on ? ' on' : ''}" x="${r(a)}" y="${H / 2 - 3}" width="${r(Math.max(2, x(s.end) - a))}" height="6" data-do="stopAt" data-i="${i}"/>`; };
  return html`<svg class="daybar" data-c="${color}" viewBox="0 0 ${wide} ${H + 20}" aria-hidden="true"><rect class="bed" x="0" y="0" width="${wide}" height="${H}" rx="9"/>
    ${[6, 12, 18].map((h) => html`<path class="tick" d="M${r(at(h))} 0V${H}"/>`)}
    ${list.map((s, i) => (s.kind === 'trip' ? way(s, i) : ''))}${list.map((s, i) => (s.kind === 'stop' ? stay(s, i) : ''))}
    ${now > day.from && now < day.to && html`<path class="now" d="M${r(x(now))} -1V${H + 1}"/>`}
    ${[0, 6, 12, 18, 24].map((h) => html`<text class="hour h${h}" x="${r(at(h))}" y="${H + 16}">${String(h % 24).padStart(2, '0')}:00</text>`)}</svg>`;
}

const HOW = { walk: 'byWalk', run: 'byRun', bike: 'byBike', car: 'byCar' };

/** About how many steps that was. Nobody has counted them: it is the way, at 76 cm a step, or a metre when running. */
const paces = (s) => (Math.round(s.m / (s.mv === 'run' ? 1 : 0.76) / 10) * 10).toLocaleString(getLang() === 'el' ? 'el-GR' : 'en-GB');

/** The same in words, the latest first. */
export function lines(list, on) {
  return html`<ol class="line hist">${list.map((s, i) => [s, i]).reverse().map(([s, i]) => {
    const span = s.open ? t('since', { t: clock(s.start) }) : `${clock(s.start)}–${clock(s.end)}`, long = lasted(s.end - s.start), cls = i === on ? ' on' : '';
    if (s.kind === 'gap') return html`<li class="gap" data-k="${i}"><p>${t('gap')}</p><time>${long}</time></li>`;
    if (s.kind === 'trip') return html`<li class="trip${cls}" data-k="${i}"><button data-do="stopAt" data-i="${i}"><p>${s.mv && icon(s.mv)}${t(HOW[s.mv] || 'trip', { d: far(s.m) })}${s.top > 4.2 && html`<span>, ${t('top', { s: fast(s.top) })}</span>`}${(s.mv === 'walk' || s.mv === 'run') && s.m >= 100 && html`<small>${t('steps', { n: paces(s) })}</small>`}</p><time>${long}</time></button></li>`;
    return html`<li class="stop${cls}" data-k="${i}"><button data-do="stopAt" data-i="${i}"><p>${s.name ? (s.near ? t('near', { s: s.name }) : s.name) : t(s.open ? 'stopNow' : 'stop')}<small>${span}</small></p><time>${long}</time></button>${i === on && html`<div class="acts"><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lon}">${icon('go')}${t('directions')}</a>${!s.place && html`<button class="btn" data-do="saveStop" data-i="${i}">${icon('plus')}${t('savePlace')}</button>`}</div>`}</li>`;
  })}</ol>`;
}

/** The days to choose from. */
export const dayName = (d, now) => (d.k === 0 ? t('today') : d.k === 1 ? t('yesterday') : weekday(d.from + DAY / 2, now));
