// Dates and times as people read them.
process.env.TZ = 'Europe/Athens';
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.document ??= { documentElement: {} };
const { day, setLang, since } = await import('../public/i18n.js');
setLang('el');

test('yesterday is yesterday, also on the night when the clocks go back and the day has 25 hours', () => {
  const at = (s) => Date.parse(s);
  assert.equal(day(at('2026-10-24T20:00:00+03:00'), at('2026-10-25T23:40:00+02:00')), 'Χθες');
  assert.equal(day(at('2026-10-25T00:20:00+03:00'), at('2026-10-25T23:40:00+02:00')), 'Σήμερα');
  assert.equal(day(at('2026-03-28T23:30:00+02:00'), at('2026-03-29T00:10:00+02:00')), 'Χθες', 'and when they go forward');
  assert.equal(day(at('2026-12-27T01:00:00+02:00'), at('2026-12-28T23:00:00+02:00')), 'Χθες');
  assert.match(day(at('2026-12-26T23:00:00+02:00'), at('2026-12-28T00:30:00+02:00')), /Σάββατο/);
  assert.match(since(at('2026-12-28T12:00:00+02:00'), at('2026-12-28T12:26:00+02:00')), /πριν 26 λεπ\./);
});
