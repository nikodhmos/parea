// Cloudflare writes 100,000 rows a day for nothing, for all groups together. Then it stops everything until the next day, an SOS too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Cloud, crew, clock, MIN, HOUR, DAY } from './cloud.mjs';
import { spot, dice } from './walks.mjs';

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

/** Rows as Cloudflare counts them: a member has an index of its own, and the list of news has two. */
function counted(cloud) {
  let extra = 0;
  for (const o of cloud.objects.values()) { const { sql } = o.ctx.storage, { exec } = sql; sql.exec = (q, ...a) => { if (/INTO members/.test(q)) extra++; else if (/INTO events/.test(q)) extra += 2; return exec(q, ...a); }; }
  const from = rows(cloud);
  return () => rows(cloud) - from + extra;
}

/** A whole day of these people: `walks` and `drives` spread over it, at rest a word every 12 minutes, a sign of life every minute, and friends who open the map thirty times. */
async function whole(cloud, people, { walks = 4, drives = 2 } = {}) {
  const all = people.map((p, i) => {
    const d = dice(i + 7), legs = [];
    for (let k = 0; k < walks; k++) legs.push({ at: d.between(8, 22) * 3600, for: d.between(10, 30) * 60, v: 1.3 });
    for (let k = 0; k < drives; k++) legs.push({ at: d.between(8, 23) * 3600, for: d.between(15, 40) * 60, v: 12 });
    return { p, d, legs, x: 0, y: 0, way: d.between(0, 6), next: d.between(0, 720), looks: Array.from({ length: 30 }, () => d.between(8, 24) * 3600), until: 0 };
  });
  for (let t = 0; t < 86400; t += 10) {
    for (const q of all) {
      if (q.looks.some((at) => t >= at && t < at + 10)) { await q.p.open(); q.until = t + 60; } else if (q.until && t >= q.until) { await q.p.close(); q.until = 0; }
      const leg = q.legs.find((l) => t >= l.at && t < l.at + l.for);
      if (leg) { q.way += q.d.bell(0.1); q.x += leg.v * 10 * Math.cos(q.way); q.y += leg.v * 10 * Math.sin(q.way); }
      if (leg ? leg.v > 5 || t % 20 === 0 : t >= q.next) {
        await q.p.report({ _type: 'location', ...spot(q.x + q.d.bell(3), q.y + q.d.bell(3)), acc: 8, tst: clock() / 1000, ...(leg && { vel: leg.v * 3.6 }) });
        q.next = t + 720;
      }
      if (t % 60 === 0) await q.p.line.send('ping');
    }
    await cloud.pass(10e3);
  }
}
async function members(cloud, groups, each) {
  const all = [];
  for (let g = 0; g < groups; g++) for (const p of await crew(cloud, ...Array.from({ length: each }, (_, i) => `${g}.${i}`))) { await p.link(); await p.close(); await p.listen(4); all.push(p); }
  await cloud.pass(DAY - (clock() % DAY) + MIN);
  return all;
}

test('a day of ten people, with a sign of life every minute: about a fifth of what Cloudflare gives away', async () => {
  const cloud = new Cloud(), people = await members(cloud, 2, 5), used = counted(cloud);
  await whole(cloud, people);
  assert.ok(used() < 20000, `${used()} rows`);
});

test('fifty people who are on their way twice as long: positions are written down less often, in time', async () => {
  // Twelve of them, with their part of the day's allowance. The app stops a tenth before the limit.
  const share = 12 / 50, cloud = new Cloud({ DAILY_ROWS: String(90000 * share) }), people = await members(cloud, 2, 6), used = counted(cloud);
  await whole(cloud, people, { walks: 8, drives: 4 });
  assert.ok(used() < 100000 * share, `${Math.round(used() / share)} rows for all fifty`);
});
