// The pretend phone (Phone.java) and its connection to the pretend Cloudflare. Both live by the same clock.
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clock } from '../cloud.mjs';

export { network } from '../network.mjs';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const real = (ms) => new Promise((r) => setTimeout(r, ms));

/** Compiles the app for the pretend phone. Returns the class path, or null where Java or the Android library is missing. */
export function build(name = 'app') {
  const r = spawnSync('sh', [join(HERE, 'build.sh'), name], { encoding: 'utf8' });
  if (r.status === 3 || r.status === 127) { console.error(r.stderr); return null; }
  if (r.status) throw new Error(`the Android code does not compile\n${r.stderr}`);
  return r.stdout.trim().split('\n').at(-1);
}

export class Phone {
  constructor(classes, cloud, net, options = {}) {
    Object.assign(this, { classes, cloud, net, options, dir: mkdtempSync(join(tmpdir(), 'phone-')), log: [] });
  }

  /** Switch it on. What the app stored earlier is still there. */
  async on() {
    const res = join(HERE, '../../android/res');
    this.java = spawn('java', [`-Dsdk=${this.options.sdk || 34}`, `-Dlang=${this.options.lang || 'el'}`, '-XX:TieredStopAtLevel=1', '-cp', this.classes, 'gr.parea.app.Phone', this.dir, res, String(clock())], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.waiting = [];
    let rest = '';
    this.java.stdout.setEncoding('utf8').on('data', (d) => {
      const lines = (rest + d).split('\n');
      rest = lines.pop();
      for (const l of lines) {
        if (l === 'DONE' || l === 'READY') { this.waiting.shift()?.(); continue; }
        this.log.push(l);
        const g = l.match(/^GOOGLE (\S+) (\S+)/);                             // Google has given it an address, and wakes it up from now on when it is asked to
        if (g) this.cloud.google.set(g[2], () => { if (!this.gone) { this.woken = (this.woken || 0) + 1; this.do(`woken ${g[1]}`).catch(() => {}); } });
        if (process.env.LOUD || /CRASH|^\s+at |Exception/.test(l)) console.log(`     📱 ${l}`);
      }
    });
    await new Promise((r) => { this.waiting.push(r); });
    this.gone = false;
  }
  /** Battery out: nothing is said goodbye to. */
  async off() { this.gone = true; this.java.kill('SIGKILL'); await new Promise((r) => { this.java.on('exit', r); }); await real(10); }
  async bin() { if (this.java.exitCode === null && !this.java.killed) await this.off(); rmSync(this.dir, { recursive: true, force: true }); }

  async do(order) { const done = new Promise((r) => { this.waiting.push(r); }); this.java.stdin.write(`${order}\n`); await done; }
  mark() { return this.log.length; }
  seen(re, from = 0) { return this.log.slice(from).filter((l) => re.test(l)); }
  async ask(order, re) { const n = this.mark(); await this.do(order); return this.seen(re, n).at(-1); }

  /** Its lines to the server are real connections and take a moment of real time. */
  async hears(ms = 5000) {
    for (let n = 0; n < ms; n += 20) { if (/hears=true/.test(await this.ask('state', /^STATE/))) return; await real(20); }
    throw new Error('the phone has no line to the server');
  }

  /** The page tells the app which private link belongs to which group, and what to send there. */
  async share(...links) { await this.do(`begin ${links.map((l) => [this.net.base + l.url, l.how || 'precise', l.until || 0, l.back || 'precise', ...(l.drive ? [0, '', 0, 'drive'] : [])].join('\\t')).join('\\n')}`); }

  /** Time passes for the phone and for the server, in small steps, so that they can talk in between. */
  async pass(ms, step = 30e3) {
    for (let left = ms; left > 0; left -= step) {
      const s = Math.min(step, left);
      await this.do(`pass ${s}`);
      await this.cloud.pass(s);
      await real(2);
    }
    await this.do('pass 0');
  }
  /**
   * Time passes second by second, and satellites and wifi answer as often as the
   * app has asked them to: `gps(t)` and `wifi(t)` say {lat, lon, acc, spd}, or
   * null for nothing. `each(t)` may do something in between. Returns how many
   * seconds GPS was on. For whole evenings: `step` more than one second at a time.
   */
  async live(ms, { gps = () => null, wifi = () => null, each, step = 1 } = {}) {
    this.asked ??= { mark: 0, who: new Map(), t: 0 };
    const a = this.asked, start = a.t;
    let on = 0;
    for (; a.t < start + ms / 1000; a.t += step) {
      for (; a.mark < this.log.length; a.mark++) {
        const m = this.log[a.mark].match(/^ASK (\w+) ?(\d*)/);
        if (m?.[1] === 'none') a.who.clear(); else if (m) a.who.set(m[1], { ms: +m[2], at: a.t });
      }
      if (a.who.has('gps')) on += step;
      if ((await each?.(a.t - start)) === false) break;
      for (const [who, q] of a.who) {
        if (who === 'passive' || a.t === q.at || (a.t - q.at) % Math.max(1, q.ms / 1000) >= step) continue;
        const f = who === 'gps' ? gps(a.t - start) : wifi(a.t - start);
        if (f) await this.do(`at ${f.lat.toFixed(6)} ${f.lon.toFixed(6)} ${f.acc} ${f.spd ?? -1} ${who}`);
      }
      await this.do(`pass ${step * 1000}`);
      await this.cloud.pass(step * 1000);
      if (step > 1 || a.t % 3 === 0) await real(1);
    }
    return on;
  }
  /** Switched off by Android or by its owner, and on again later. */
  async again(away) { await this.off(); await this.cloud.pass(away); this.asked = undefined; const from = this.log.length; await this.on(); this.asked = { mark: from, who: new Map(), t: 0 }; await this.do('boot'); }

  /** The satellites are in view: a position every few seconds, wherever `path(seconds)` says. */
  async walk(ms, path, { every = 10e3, acc = 8 } = {}) {
    for (let t = 0; t < ms; t += every) { const [lat, lon, spd = 0] = path(t / 1000); await this.do(`at ${lat.toFixed(6)} ${lon.toFixed(6)} ${acc} ${spd}`); await this.pass(every, every); }
  }
}
