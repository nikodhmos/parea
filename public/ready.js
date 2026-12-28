// Who can hear an SOS, and what is missing where: before one goes out, and while one is on.
import { html, icon, face } from './ui.js';
import { t, when } from './i18n.js';

/** Why it can't ring on somebody's phone, in a few words. */
export const whyNot = (r, x) => ({ none: t('whyNone'), off: t('whyOff'), dnd: t('whyDnd') }[x.why] || (x.at ? t('whyAway', { t: when(x.at, r.now) }) : t('whyAwayLong')));

/** What could still get in the way there. The last three aren't alarm clocks: an iPhone, a browser, a page that has to be open. */
const SOFT = { battery: 'softBattery', full: 'softFull', old: 'softOld', slow: 'softSlow', blind: 'softBlind', ios: 'softIos', web: 'softWeb', page: 'softPage' };
const faint = (list = []) => list.some((x) => ['ios', 'web', 'page'].includes(x));

/**
 * Everybody but me: {m, how, text}, and `why` in a word or two. Before an SOS `how` is ok, soft (it rings,
 * but …) or no. While mine is on: saw, rings, sent or no. Never more than what
 * the server has really heard from that phone.
 */
export function roll(r) {
  const on = !!r.me?.sos, cant = (on ? r.me.cant : r.reach) || [], soft = (on ? r.me.soft : r.soft) || {};
  return [...r.members.values()].filter((m) => m.id !== r.seat.mid).map((m) => {
    const no = cant.find((x) => x.id === m.id), but = (soft[m.id] || []).filter((x) => SOFT[x]).map((x) => t(SOFT[x])).join(' ');
    if (on && r.me.saw?.includes(m.id)) return { m, how: 'saw', text: t('rollSaw') };
    if (on && r.me.rang?.includes(m.id)) return { m, how: faint(soft[m.id]) ? 'shown' : 'rings', text: faint(soft[m.id]) ? `${t('rollShown')} ${but}` : t('rollRings') };
    if (no) return { m, how: 'no', why: whyNot(r, no), text: no.why === 'dnd' ? t('dndThere') : whyNot(r, no), away: no.why === 'away' };
    if (on) return { m, how: 'sent', text: but ? `${t('rollSent')} ${but}` : t('rollSent') };
    return but ? { m, how: 'soft', text: but } : { m, how: 'ok', text: t('rollOk') };
  });
}

const LOOK = { ok: ['check', 'ok'], saw: ['check', 'ok'], rings: ['ring', 'ok'], shown: ['bell', ''], sent: ['clock', ''], soft: ['info', ''], no: ['info', 'no'] };
export const rows = (r) => roll(r).map(({ m, how, text }) => html`<div class="item" data-k="r${m.id}">${face(m, 'sm')}<span class="txt"><b>${m.name}</b><span class="sub">${text}</span></span>${icon(LOOK[how][0], LOOK[how][1])}</div>`);

/**
 * This very phone: what is missing here, each with the button that puts it
 * right. `s` is what the Android app says about it, null in a browser, and
 * `push` how it stands with notices there.
 */
export function lacks({ s, push, ios, android, latest, app, wakes }) {
  const no = (a, b, act, label, v = '') => ({ a, b, act, label, v });
  if (!s) {
    return [push !== 'on' && no(t('alertsName'), t({ ios: 'alertsIos', blocked: 'alertsBlocked', no: 'alertsNo' }[push] || 'deafWhy'), push === 'off' ? 'alertsOn' : push === 'ios' ? 'install' : '', t(push === 'ios' ? 'install' : 'allow')),
      ios ? no(t('iosMute'), t('iosMuteWhy'), '') : no(t('softWebMine'), t('softWebWhy'), android ? 'background' : '', t('appGet'))].filter(Boolean);
  }
  return [!s.alerts && no(t('nbAlerts'), t('nbAlertsWhy'), 'nativeAsk', t('nbAllow'), 'alerts'), !s.battery && no(t('nbBattery'), t('nbBatteryWhy'), 'nativeAsk', t('nbAllow'), 'battery'), s.limited && no(t('lackLimited'), t('limitedWhy'), 'nativeAsk', t('setupOpen'), 'app'),
    s.full === false && no(t('fullTitle'), t('fullWhy'), 'nativeAsk', t('nbAllow'), 'full'), s.dnd && no(t('dndTitle'), t('dndWhy'), 'nativeAsk', t('setupOpen'), 'dnd'), wakes === false && app >= 7 && no(t('slowTitle'), t('slowWhy'), ''),
    app < latest && no(t('newApp'), t('newAppWhy'), 'getApp', t('newAppBtn'))].filter(Boolean);
}

export const fixes = (list) => list.map((x) => html`<div class="item" data-k="f${x.a}">${icon('info', 'no')}<span class="txt"><b>${x.a}</b><span class="sub">${x.b}</span></span>${x.act && html`<button class="btn" data-do="${x.act}" data-v="${x.v}">${x.label}</button>`}</div>`);

/** How the trial on this phone stands: counting down, on its way, rang after so long, or not at all. In our Android app also whether Google has woken the phone up: the second way in. */
export function trial(x, now, dnd, app) {
  if (!x) return '';
  const secs = (at) => ({ s: Math.max(0.1, (at - x.ts) / 1000).toFixed(1) }), late = x.ts && now - x.ts > 12e3;
  const google = app && x.ts && (x.google ? t('trialGoogle', secs(x.google)) : late ? t('trialNoGoogle') : '');
  if (x.rang) return html`<p class="good">${icon('check')}<span>${t('trialRang', secs(x.rang))}</span></p>${google && html`<p class="hint">${google}</p>`}`;
  if (late) return html`<p class="stale">${icon('info')}<span>${dnd ? t('trialDnd') : t('trialNot')} ${google}</span></p>`;
  return html`<p class="stale">${icon('clock')}<span>${x.ts ? t('trialSent') : t('trialSoon', { s: Math.max(1, Math.ceil((x.due - now) / 1000)) })}</span></p>`;
}
