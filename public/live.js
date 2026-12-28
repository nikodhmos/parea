// What somebody outside the group sees through a link: where one person is, until the time that person has chosen.
import { t, setLang, getLang, guess, clock, far, fast, since } from './i18n.js';
import { html, icon, face, patch } from './ui.js';
import { call } from './net.js';
import { MapView } from './mapview.js';

const $ = (s) => document.querySelector(s), key = location.hash.slice(1), dark = matchMedia('(prefers-color-scheme: dark)');
const STALE = 5 * 6e4, MOVES = { walk: 'mvWalk', run: 'mvRun', bike: 'mvBike', car: 'mvCar' };
let view = null, seen = null, skew = 0, over = false, moved = false;
setLang(guess());

const now = () => Date.now() + skew;

function draw() {
  document.documentElement.dataset.theme = dark.matches ? 'dark' : 'light';
  const { name, loc: l, until } = seen || {}, old = l && now() - l.ts > STALE;
  if (over || (until && until < now())) {
    over = true;
    view?.update({ people: [], places: [] });
    return patch($('#panel'), html`<h2>Parea</h2><p>${t('lvOver')}</p><a class="brand" href="/">${t('lvAsk')}</a>`);
  }
  if (!seen) return patch($('#panel'), html`<p>${t('connecting')}</p>`);
  document.body.dataset.me = seen.color;
  const move = l?.mv && now() - l.ts < 9e4 ? t(MOVES[l.mv], { s: fast(l.spd || 0) }) : '';
  patch($('#panel'), html`<div class="who">${face(seen, 'mid')}<div><h2>${name}</h2><p class="sub">${!l ? (seen.mode === 'paused' ? t('lvPaused', { n: name }) : t('lvNone')) : seen.fake ? t('byHand') : `${move ? `${move} · ` : ''}${since(l.ts, now())}`}</p></div></div>
    <dl class="facts"><div><dt>${t('lvEnds')}</dt><dd>${clock(until)}</dd></div>${l && html`<div><dt>${t('accuracy')}</dt><dd>±${far(l.acc, 5)}</dd></div>`}</dl>
    ${l && html`<a class="btn main wide" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${l.lat},${l.lon}">${icon('go')}${t('directions')}</a>`}<a class="brand" href="/">${t('lvAsk')}</a>`);
  if (!l) return view?.update({ people: [], places: [] });
  try {
    view ??= new MapView($('#map'), { dark: dark.matches, lang: getLang(), center: [l.lon, l.lat], zoom: 15, on: { person: () => view.go(seen.loc), pile() {}, place() {}, tap() {}, drag: () => { moved = true; }, idle() {} } });
  } catch { return; }                                                       // a browser that can't draw the map: the button still shows the way
  view.look(dark.matches, getLang());
  view.setPad({ top: 20, right: 0, bottom: $('#sheet').offsetHeight + 16, left: 0 });
  view.update({ people: [{ id: 'x', name, color: seen.color, photo: seen.photo, lat: l.lat, lon: l.lon, acc: l.acc, rough: seen.mode === 'approx', old, mv: move ? l.mv : null, tag: name }], places: [], edges: true });
  if (!moved) view.go(l, Math.max(15, view.map.getZoom()));
}

async function ask() {
  if (over || document.hidden) return;
  const r = await call('/api/see', { key });
  if (r.error === 'over') over = true;
  else if (!r.error) { skew = r.now - Date.now(); seen = r; }
  draw();
}

draw();
ask();
setInterval(ask, 6000);
document.addEventListener('visibilitychange', ask);
dark.addEventListener('change', draw);
