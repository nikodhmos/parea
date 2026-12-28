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
  for (const k of ['begin', 'modes', 'end', 'sos', 'quiet', 'pin', 'ask', 'share', 'copy', 'theme', 'awake', 'connect', 'ring', 'hush']) Native[k] = (...a) => say(k, ...a);
}`;

/** One phone with the web app open. `native` makes it the Android app, `storage` what it remembers from before, `tiles` a map service: {'14/9236/6240': bytes}, or none answers. */
export async function open(net, { native, storage, at = [39.36, 22.94], lang = 'el-GR', path = '/', permissions = ['geolocation'], agent, sw = false, context, acc = 9, script, motion = false, tiles, photos } = {}) {
  const c = context || await chrome.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: lang, timezoneId: 'Europe/Athens', serviceWorkers: sw ? 'allow' : 'block', reducedMotion: motion ? 'no-preference' : 'reduce', ...(agent && { userAgent: agent }),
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
