// How long from pressing SOS until it sounds on a friend's Android phone? The app's own
// code on the pretend phone, against the real server code: node test/measure.mjs [folder of another version]
// The clock here is a pretend one as well. A phone in deep sleep needs three seconds to get its
// radio going and one more for every question; the way through the air and through Google is not in it.
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const root = process.argv[2] || new URL('..', import.meta.url).pathname, from = (f) => import(pathToFileURL(join(root, 'test', f)).href);
const { Cloud, crew, at, clock } = await from('cloud.mjs'), { build, network, Phone } = await from('android/phone.mjs');
const SEC = 1000, MIN = 60 * SEC, HOME = [39.36, 22.94], classes = build('measure');

async function pocket() {
  const cloud = new Cloud(), [anna, nikos] = await crew(cloud, 'Άννα', 'Νίκος'), net = await network(cloud), p = new Phone(classes, cloud, net);
  await nikos.link(); await nikos.close();
  await p.on(); await p.share({ url: nikos.url }); await p.hears(); await p.pass(2 * SEC, SEC);
  return { cloud, anna, nikos, net, p };
}
/** Seconds from the press until the first sound, looked at every tenth of a second at first. null: not within `most`. */
async function until({ anna, p }, most, before = 'SIREN loop') {
  const n = p.mark(), t0 = clock();
  await anna.say('sos', { on: true, loc: at(...HOME) });
  for (let t = 0; t < most; ) {
    if (p.seen(new RegExp(`^${before}`), n).length) return (clock() - t0) / SEC;
    const step = t < 20 * SEC ? 100 : 5 * SEC;
    await p.pass(step, step); t += step;
  }
  return null;
}
const say = (what, s) => console.log(`${what.padEnd(66)} ${s === null ? 'nothing within 30 minutes' : s < 90 ? `${s.toFixed(1)} s` : `${(s / 60).toFixed(1)} min`}`);
const close = async (w) => { await w.p.bin(); w.net.close(); };

let w = await pocket();
say('the phone is awake and its line is open', await until(w, 30 * MIN)); await close(w);

w = await pocket(); await w.p.do('doze on'); await w.p.pass(5 * MIN);
say('deep sleep, the line is open', await until(w, 30 * MIN)); await close(w);

w = await pocket(); await w.p.do('doze on'); await w.p.pass(2 * MIN); w.net.swallow(); await w.p.pass(MIN);
say('deep sleep, and the line has died without a word', await until(w, 30 * MIN)); await close(w);

w = await pocket(); await w.p.off(); await w.cloud.pass(20 * MIN); await w.p.on();
say('Android has stopped the app', await until(w, 30 * MIN)); await close(w);

w = await pocket(); w.net.cut(); const t0 = clock(); await w.anna.say('sos', { on: true, loc: at(...HOME) }); await w.p.pass(3 * MIN); w.net.mend(); await w.p.do('net'); const t1 = clock(), n = w.p.mark();
for (let t = 0; t < 5 * MIN && !w.p.seen(/^SIREN loop/, n).length; t += 200) await w.p.pass(200, 200);
say('no internet for three minutes: from the moment there is some again', (clock() - t1) / SEC); await close(w); void t0;

w = await pocket(); await w.anna.say('sos', { on: true, loc: at(...HOME) });
let on = 0; for (let t = 0; t < 5 * MIN; t += SEC) { await w.p.pass(SEC, SEC); const l = w.p.seen(/^SIREN/).at(-1); if (l?.startsWith('SIREN loop')) on++; }
console.log(`${'nobody looks: how much of the first five minutes it sounds'.padEnd(66)} ${Math.round(on / 3)} %`); await close(w);
process.exit(0);
