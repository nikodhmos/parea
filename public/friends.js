// What friends do with each other besides being on a map: they write, want to be told something, and see how somebody drives.
import { html, icon, face } from './ui.js';
import { t, getLang, clock, day, ago } from './i18n.js';

const MIN = 6e4;

// ───────── messages ─────────

/** Which conversation something belongs to: the one with everybody, or the one with this person. */
export const thread = (e, me) => (!e.to ? 'all' : e.mid === me ? e.to : e.mid);

/** All of them, the newest message first. What the server hasn't confirmed yet is among them, and says so. */
export function talks(r) {
  const me = r.seat.mid, all = new Map([['all', []]]);
  for (const m of r.members.values()) if (m.id !== me) all.set(m.id, []);
  for (const m of r.out) if (m.t === 'chat') all.get(m.to || 'all')?.unshift({ id: `n${m.n}`, ts: m.at + r.skew, mid: me, text: m.text, wait: true });
  for (const e of r.chat) all.get(thread(e, me))?.push(e);
  return all;
}
/** How many of these came after the last one that was read on this phone. */
const fresh = (list, seen, me) => list.filter((e) => !e.wait && e.mid !== me && e.id > (seen || 0)).length;
export const unread = (r, seen = {}) => [...talks(r)].reduce((n, [id, list]) => n + fresh(list, seen[id], r.seat.mid), 0);
/** The number of the newest message in one conversation. */
export const newest = (r, id) => r.chat.reduce((n, e) => (thread(e, r.seat.mid) === id ? Math.max(n, e.id) : n), 0);

export const count = (n) => (n > 0 ? html`<i class="count">${n > 99 ? '99+' : n}</i>` : '');

/** The list of conversations: everybody first, and then whoever wrote last. */
export function chatTab(r, seen = {}) {
  const me = r.seat.mid, all = talks(r), people = [...r.members.values()].filter((m) => m.id !== me);
  if (!people.length) return html`<p class="empty">${t('chatNobody')}</p>`;
  const row = (id, who, title) => {
    const [last] = all.get(id), n = fresh(all.get(id), seen[id], me);
    const text = !last ? t(id === 'all' ? 'chatAllNone' : 'chatNone') : last.mid === me ? `${t('you')}: ${last.text}` : id === 'all' ? `${last.name}: ${last.text}` : last.text;
    return html`<button class="person${n ? ' new' : ''}" data-k="c${id}" data-do="chat" data-id="${id}">${who}<span class="txt"><b>${title}</b><span class="sub"><span>${text}</span></span></span><span class="end">${last && html`<span>${ago(last.ts, r.now)}</span>`}${count(n)}</span></button>`;
  };
  people.sort((a, b) => (all.get(b.id)[0]?.ts || 0) - (all.get(a.id)[0]?.ts || 0) || a.name.localeCompare(b.name));
  return html`<div class="rows">${row('all', html`<span class="badge">${icon('people')}</span>`, t('chatAll'))}${people.map((m) => row(m.id, face(m), m.name))}</div><p class="hint">${t('chatKept')}</p>`;
}

const EMOJI = /^(?=.*\p{Extended_Pictographic})[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f\s]{1,12}$/u;
/** Links can be tapped. Everything else is only text. */
const words = (text) => String(text).split(/(https?:\/\/[^\s<>"]+)/).map((w, i) => (i % 2 ? html`<a href="${w}" target="_blank" rel="noopener noreferrer">${w}</a>` : w));

/** Short messages for a tap, by how things are with whoever they are for. */
export function quicks(m, old) {
  if (!m) return ['q1', 'q2', 'q4', 'qWho', 'q3'];
  const l = m.loc;
  return [l?.bat <= 20 && !l.chg && 'qCharge', l?.mv === 'car' && !old && 'qDrive', (old || m.mode !== 'precise') && 'qWhere', 'qCall', 'q2', 'q4', 'qLove'].filter(Boolean);
}

/** One conversation, from the oldest to the newest, and where to write underneath. */
export function chatPane(r, id, sub, old) {
  const me = r.seat.mid, m = id === 'all' ? null : r.members.get(id), list = [...talks(r).get(id) || []].reverse();
  let date = '', by = '', at = 0;
  const rows = list.map((e) => {
    const d = day(e.ts, r.now), head = d !== date, mine = e.mid === me, from = r.members.get(e.mid), more = !head && by === e.mid && e.ts - at < 5 * MIN;
    date = d; by = e.mid; at = e.ts;
    return html`${head && html`<h3 data-k="d${d}">${d}</h3>`}<div class="said${mine ? ' mine' : ''}${more ? ' more' : ''}${e.wait ? ' wait' : ''}${EMOJI.test(e.text) ? ' big' : ''}" data-k="m${e.id}" data-c="${from?.color || 'slate'}">
      ${!mine && !m && (from && !more ? face(from, 'sm') : html`<span class="nobody"></span>`)}<p>${!mine && !m && !more && html`<b>${e.name}</b>`}<span>${words(e.text)}</span><time>${e.wait ? icon('clock') : clock(e.ts)}</time></p></div>`;
  });
  return html`<div class="who"><button class="round flat" data-do="back" aria-label="${t('back')}">${icon('back')}</button>${m ? face(m, 'mid') : html`<span class="badge">${icon('people')}</span>`}<div><h2>${m ? m.name : t('chatAll')}</h2><p class="sub">${sub}</p></div></div>
    <div class="log" role="log">${rows.length ? rows : html`<p class="empty">${t('chatEmpty')}</p>`}</div>
    <div class="write"><div class="strip">${quicks(m, old).map((k) => html`<button class="btn" data-do="quick" data-v="${t(k)}">${t(k)}</button>`)}</div>
      <form class="talk" data-form="chat"><input id="chatText" maxlength="500" autocomplete="off" enterkeyhint="send" aria-label="${t('message')}" placeholder="${t('message')}"><button class="btn main">${t('send')}</button></form></div>`;
}

// ───────── "tell me if …" ─────────

/** When it is so late the next time, on one of these days (0 is Sunday) or on any, by the clock of this phone. */
export function nextAt(time, days, now) {
  const [h, m] = time.split(':').map(Number);
  for (let k = 0; k < 9; k++) {
    const d = new Date(now);
    d.setDate(d.getDate() + k);
    d.setHours(h, m, 0, 0);
    if (+d > now + MIN && (!days.length || days.includes(d.getDay()))) return +d;
  }
  return 0;
}

export const WEEK = [1, 2, 3, 4, 5, 6, 0];
export const dayShort = (d) => new Date(2026, 0, 4 + d, 12).toLocaleDateString(getLang() === 'el' ? 'el-GR' : 'en-GB', { weekday: 'short' });
export function daysText(days, at, now) {
  const is = (...l) => l.length === days.length && l.every((d) => days.includes(d));
  if (!days?.length) return at ? `${t('wOnce')}: ${day(at, now)}` : t('wOnce');
  return is(...WEEK) ? t('wDaily') : is(1, 2, 3, 4, 5) ? t('wWork') : is(6, 0) ? t('wEnd') : WEEK.filter((d) => days.includes(d)).map(dayShort).join(', ');
}
export const watchTitle = (w) => (w.kind === 'late' ? t('wLateLine', { p: w.placeName, t: w.time }) : t('wStillLine', { h: w.hours }));

// ───────── driving ─────────

/** A week of trips, added up. */
export function sum(list) {
  const s = { n: list.length, km: 0, min: 0, top: 0, fast: 0, hand: 0, brakes: 0, jumps: 0 };
  for (const d of list) { for (const k of ['km', 'min', 'fast', 'hand', 'brakes', 'jumps']) s[k] += d[k] || 0; s.top = Math.max(s.top, d.top || 0); }
  return s;
}

// ───────── somebody is looking for this phone ─────────

let playing = null;
export const quiet = () => { playing?.(); playing = null; };

/** Rings like a telephone for some seconds, in a browser: there it is as loud as the phone is set to. The Android app does it itself. */
export function ring(secs = 25) {
  quiet();
  const shake = () => navigator.vibrate?.([400, 200, 400, 1000]);
  shake();
  const again = setInterval(shake, 2000), over = setTimeout(quiet, secs * 1000);
  let a = null;
  try {
    a = new AudioContext();
    const o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + 0.05;
    o.type = 'triangle';
    g.gain.value = 0;
    o.connect(g); g.connect(a.destination);
    for (let n = 0; n < secs / 2; n++) for (let k = 0; k < 10; k++) {   // two notes in turn, a second long, and then a second of nothing
      const at = t0 + n * 2 + k * 0.1;
      o.frequency.setValueAtTime(k % 2 ? 1175 : 880, at);
      g.gain.setValueAtTime(0.6, at);
      if (k === 9) g.gain.setValueAtTime(0, at + 0.1);
    }
    o.start();
    a.resume?.().catch(() => {});
  } catch { /* a browser without sound; it still shakes */ }
  playing = () => { clearInterval(again); clearTimeout(over); navigator.vibrate?.(0); a?.close().catch(() => {}); };
}
