// Cloudflare writes 100,000 rows a day for nothing, for all groups together. Then it stops everything until the next day, an SOS too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, clock, MIN, HOUR, DAY } from './cloud.mjs';

/** Everybody walks about all day long, and somebody always looks. */
async function busy(cloud, people, hours, every = 5) {
  for (let t = 0; t < hours * 3600; t += every) {
    for (const [i, p] of people.entries()) {
      const lat = 39.36 + i * 0.1 + 0.03 * Math.sin(t / 1800);
      p.where = lat;
      if (!p.quiet) await p.line.send(JSON.stringify({ _type: 'location', lat, lon: 22.94, acc: 7, vel: 5, age: 0 }));
    }
    await cloud.pass(every * 1000);
  }
}
const rows = (cloud) => [...cloud.objects.values()].reduce((n, o) => n + o.ctx.rows.written, 0);

test('15. long before the day\'s limit positions are written down less often, and an SOS goes on', async () => {
  const cloud = new Cloud({ DAILY_ROWS: '4000' }), [anna, ...people] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία', 'Πέτρος'), [nikos] = people;
  await cloud.pass(DAY - (clock() % DAY) + MIN);                           // a new day begins
  for (const p of people) { await p.link(); await p.listen(); p.line.onmessage = (m) => { if (m !== 'pong') (p.heard ??= []).push(JSON.parse(m)); }; }
  const from = rows(cloud);
  await busy(cloud, people, 14);
  const used = rows(cloud) - from;
  assert.ok(used < 4000, `${used} rows in 14 hours`);
  for (const p of people) assert.ok(Math.abs(anna.sees(p).loc.lat - p.where) < 5e-4, 'friends who look still see them move');
  await nikos.say('sos', { on: true });
  await busy(cloud, people, 0.1);
  cloud.sleep(nikos.seat.gid);
  await anna.close(); await anna.open();
  assert.ok(anna.sees(nikos).sos);
  assert.ok(Math.abs(anna.sees(nikos).loc.lat - nikos.where) < 5e-4, 'whoever needs help is written down as always');
  assert.ok(people[1].heard.some((d) => d.type === 'sos'));
  await nikos.say('sos', { on: false });
  await cloud.pass(DAY - (clock() % DAY) + MIN);
  const next = rows(cloud);
  await busy(cloud, people, 0.5);
  assert.ok(rows(cloud) - next > 200, 'and the next day all is as before');
});

test('15. an ordinary day of a small group is far from any limit', async () => {
  const cloud = new Cloud(), [, ...people] = await crew(cloud, 'Άννα', 'Νίκος', 'Μαρία');
  await cloud.pass(DAY - (clock() % DAY) + MIN);
  for (const p of people) { await p.link(); await p.listen(); }
  const from = rows(cloud);
  await busy(cloud, people, 3);
  const g = cloud.group(people[0].seat.gid);
  assert.equal(g.strain(), 0);
  assert.ok(rows(cloud) - from < 9000, `${rows(cloud) - from} rows for two people who are on their feet for three hours`);
});
