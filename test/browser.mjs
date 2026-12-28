// The web app in a real Chrome, talking to the pretend Cloudflare.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Cloud, clock, flow } from './cloud.mjs';
import { network } from './network.mjs';
import { LATEST } from '../public/version.js';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const CHROME = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((p) => p && existsSync(p));
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export async function until(f, ms = 5000) { for (let n = 0; n < ms; n += 50) { const v = await f(); if (v) return v; await wait(50); } return null; }

let chrome, beat;
/** `map`: with the map in it, which has to be drawn without a graphics card. The other tests are quicker without. */
export async function start({ map = false } = {}) {
  if (!CHROME) return null;
  const { chromium } = await import('playwright-core').catch(() => ({}));
  if (!chromium) return null;
  chrome = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', ...(map ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--disable-gpu', '--disable-3d-apis']), '--autoplay-policy=no-user-gesture-required'] });
  flow();
  return chrome;
}
export async function stop() { clearInterval(beat); await chrome?.close(); }

/** A pretend Cloudflare with the web app on it. Alarms go off by themselves here. */
export async function world(vars) {
  const cloud = new Cloud(vars), net = await network(cloud, PUBLIC);
  clearInterval(beat);
  beat = setInterval(() => cloud.pass(0), 100);
  return { cloud, net };
}

/** What the page can see of the Android app: a stand-in for Bridge in Main.java that writes down what it is told. */
export const bridge = (state = {}) => `{
  const said = JSON.parse(sessionStorage.said || '[]'), say = (...a) => { said.push(a); sessionStorage.said = JSON.stringify(said); };
  window.__state = ${JSON.stringify({ v: 4, app: LATEST, mock: false, on: true, line: true, maker: 'samsung', pin: true, loc: 'always', exact: true, battery: true, alerts: true, server: true, sosOff: 0, ...state })};
  window.__said = said;
  window.Native = { state: () => JSON.stringify(__state) };
  for (const k of ['begin', 'modes', 'end', 'sos', 'quiet', 'pin', 'ask', 'share', 'copy', 'theme', 'awake', 'connect', 'ring', 'hush', 'read', 'crash', 'sound', 'saw', 'shows', 'alarms', 'found']) Native[k] = (...a) => say(k, ...a);
}`;

/** One phone with the web app open. `native` makes it the Android app, `storage` what it remembers from before, `tiles` a map service: {'14/9236/6240': bytes}, or none answers. */
export async function open(net, { native, storage, at = [39.36, 22.94], lang = 'el-GR', path = '/', permissions = ['geolocation'], agent, sw = false, context, acc = 9, script, motion = false, tiles, photos, size = [390, 844], dots } = {}) {
  const c = context || await chrome.newContext({ viewport: { width: size[0], height: size[1] }, isMobile: true, hasTouch: true, ...(dots && { deviceScaleFactor: dots }), locale: lang, timezoneId: 'Europe/Athens', serviceWorkers: sw ? 'allow' : 'block', reducedMotion: motion ? 'no-preference' : 'reduce', ...(agent && { userAgent: agent }),
    ...(at && { geolocation: { latitude: at[0], longitude: at[1], accuracy: acc }, permissions }) });
  await c.route(/openfreemap\.org|openstreetmap\.org/, (r) => {
    const url = r.request().url(), body = tiles?.[url.match(/tiles\/(\d+\/\d+\/\d+)$/)?.[1]], open = { 'Access-Control-Allow-Origin': '*' };
    if (tiles && /planet$/.test(url)) return r.fulfill({ json: { tilejson: '3.0.0', tiles: ['https://tiles.openfreemap.org/tiles/{z}/{x}/{y}'], minzoom: 0, maxzoom: 14 }, headers: open });
    return body ? r.fulfill({ body, contentType: 'application/x-protobuf', headers: open }) : tiles && /tiles\/\d/.test(url) ? r.fulfill({ status: 204, headers: open }) : r.abort();
  });
  // Pictures from above: `photos` answers with one, or with what went wrong. What was asked for is in `page.photos`.
  const asked = [];
  await c.route(/arcgis\.com/, (r) => { asked.push(r.request().url()); return photos ? r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, ...photos(r.request().url()) }) : r.abort(); });
  const page = await c.newPage();
  page.photos = asked;
  await page.clock.install({ time: clock() });
  if (script) await page.addInitScript(script);
  if (native) await page.addInitScript(bridge(native === true ? {} : native));
  // Every sound the app makes is written down instead of played.
  await page.addInitScript(() => { window.__sounds = []; const real = AudioContext.prototype.createOscillator; AudioContext.prototype.createOscillator = function make() { __sounds.push(Date.now()); return real.call(this); }; });
  if (storage) await page.addInitScript((s) => { if (!localStorage['parea.1']) localStorage['parea.1'] = JSON.stringify(s); }, storage);
  page.errors = [];
  page.on('pageerror', (e) => page.errors.push(e.message));
  if (at) { const again = setInterval(() => c.setGeolocation({ latitude: page.at[0], longitude: page.at[1], accuracy: page.acc }).catch(() => clearInterval(again)), 1500); page.at = at; page.acc = acc; }
  page.text = (s) => page.locator(s).allInnerTexts().then((l) => l.join('\n')).catch(() => '');
  page.saved = () => page.evaluate(() => JSON.parse(localStorage['parea.1'] || '{}'));
  page.offline = async (on) => { await c.setOffline(on); };
  await page.goto(net.base + path);
  return page;
}

/** Signed in already, as somebody who joined with `crew`. */
export const seatOf = (p, more = {}) => ({ who: { name: p.seat.name, color: 'blue', photo: null }, geo: true, lang: 'el', at: p.seat.gid, seats: [{ gid: p.seat.gid, mid: p.seat.mid, token: p.seat.token, name: 'Παρέα', share: true }], ...more });

/**
 * What looks wrong on the screen just now, in words: two texts on top of each
 * other, a text that sticks out of its button or of the screen, a screen that
 * can be pushed sideways. It looks at the dialog on top, or else at the panel
 * or the first screens; the map underneath is meant to be covered.
 */
export const mess = (p) => p.evaluate(() => {
  const dialogs = [...document.querySelectorAll('dialog[open]')], root = dialogs.at(-1) || (document.body.classList.contains('out') ? document.body : document.querySelector('#sheet')), wrong = [], wide = innerWidth;
  const seen = (e) => { for (let x = e; x && x !== document; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; } return true; };
  const above = (e, what) => { for (let x = e; x && x !== root; x = x.parentElement) if (what(getComputedStyle(x), x)) return x; return null; };
  const texts = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode, e = n.parentElement, words = n.textContent.trim();
    if (!words || !seen(e) || ['SCRIPT', 'STYLE', 'OPTION'].includes(e.tagName) || (e.closest('details') && !e.closest('details').open && !e.closest('summary'))) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const strip = above(e, (c) => c.overflowX === 'auto' || c.overflowX === 'scroll' || c.overflowX === 'hidden')?.getBoundingClientRect();
    for (const b of r.getClientRects()) {
      const box = { l: strip ? Math.max(b.left, strip.left) : b.left, r: strip ? Math.min(b.right, strip.right) : b.right, t: b.top, b: b.bottom };
      if (box.r - box.l < 2 || box.b - box.t < 2) continue;
      if (box.l < -1 || box.r > wide + 1) wrong.push(`"${words.slice(0, 40)}" sticks out of the screen: ${Math.round(box.l)} to ${Math.round(box.r)} of ${wide}`);
      const button = e.closest('button, .btn')?.getBoundingClientRect();
      if (button && (box.l < button.left - 2 || box.r > button.right + 2 || box.t < button.top - 4 || box.b > button.bottom + 4)) wrong.push(`"${words.slice(0, 40)}" sticks out of its button`);
      texts.push({ e, words, ...box, loose: above(e, (c) => ['absolute', 'fixed', 'sticky'].includes(c.position)) });
    }
  }
  for (const [i, a] of texts.entries()) for (const b of texts.slice(i + 1)) {
    if (a.e === b.e || a.loose !== b.loose) continue;
    const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.b, b.b) - Math.max(a.t, b.t);
    if (w > 3 && h > 5) wrong.push(`"${a.words.slice(0, 30)}" and "${b.words.slice(0, 30)}" are on top of each other`);
  }
  // The notes at the top of the map may not reach the buttons above the panel. The one about the map is only there because this Chrome has no graphics card.
  if (!dialogs.length && root.id === 'sheet') {
    for (const n of document.querySelectorAll('#notes .note:not([data-k=nomap])')) for (const b of document.querySelectorAll('#acts > *')) {
      const x = n.getBoundingClientRect(), y = b.getBoundingClientRect();
      if (!b.classList.contains('gap') && Math.min(x.right, y.right) - Math.max(x.left, y.left) > 3 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 3) wrong.push(`the note "${n.innerText.slice(0, 30)}" reaches the button "${b.innerText || b.getAttribute('aria-label')}"`);
    }
  }
  const page = dialogs.length ? root : document.scrollingElement;
  if (page.scrollWidth > page.clientWidth + 1) wrong.push(`can be pushed sideways: ${page.scrollWidth} in ${page.clientWidth}`);
  return [...new Set(wrong)];
});
