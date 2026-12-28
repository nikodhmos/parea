// Small building blocks: safe HTML, in-place updates, dialogs, short notices.
import { ICONS } from './icons.js';

const ENT = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ENT[c]);

export class Safe { constructor(s) { this.s = s; } }
const show = (v) => (v == null || v === false || v === true ? '' : v instanceof Safe ? v.s : Array.isArray(v) ? v.map(show).join('') : esc(v));

/** A template whose inserted values are always treated as text, never as markup. */
export const html = (parts, ...vals) => new Safe(parts.reduce((out, p, i) => out + p + (i < vals.length ? show(vals[i]) : ''), ''));
export const icon = (name, cls = '') => new Safe(`<svg class="i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`);

const initials = (name) => {
  const w = String(name).trim().split(/\s+/);
  const a = [...(w[0] || '?')][0], b = w.length > 1 ? [...w[w.length - 1]][0] : '';
  return (a + b).toLocaleUpperCase('el').normalize('NFD').replace(/\u0301/g, '').normalize('NFC');
};
export const face = (m, cls = '') => html`<span class="face ${cls}" data-c="${m.color}">${m.photo ? html`<img src="${m.photo}" alt="">` : html`<b>${initials(m.name)}</b>`}</span>`;

// ── updating what is on screen without replacing it, so taps never get lost ──

const key = (n) => (n.nodeType === 1 ? n.getAttribute('data-k') : null);

function morph(a, b) {
  const wanted = [...b.childNodes], keys = new Set(wanted.map(key).filter(Boolean)), kept = new Map();
  for (const n of a.children) if (key(n)) kept.set(key(n), n);
  let cur = a.firstChild;
  // What is no longer wanted goes first, so that what stays never has to move:
  // moving a field you are typing in takes the keyboard away.
  const clear = (until) => {
    while (cur && cur !== until && (key(cur) ? !keys.has(key(cur)) : until)) { const n = cur.nextSibling; cur.remove(); cur = n; }
  };
  for (const want of wanted) {
    const k = key(want);
    if (k) clear(kept.get(k)); else clear(null);
    const have = k ? kept.get(k) : cur && !key(cur) && cur.nodeType === want.nodeType && cur.nodeName === want.nodeName ? cur : null;
    if (!have) { a.insertBefore(want, cur); continue; }
    if (have === cur) cur = cur.nextSibling; else a.insertBefore(have, cur);
    if (have.nodeType !== 1) { if (have.nodeValue !== want.nodeValue) have.nodeValue = want.nodeValue; continue; }
    if (have.isEqualNode(want) || have.hasAttribute('data-keep')) continue;
    // What the reader opened stays open: only they close it.
    const theirs = have.nodeName === 'DETAILS' ? 'open' : '';
    for (const { name } of [...have.attributes]) if (!want.hasAttribute(name) && name !== theirs) have.removeAttribute(name);
    for (const { name, value } of want.attributes) if (have.getAttribute(name) !== value) have.setAttribute(name, value);
    morph(have, want);
  }
  while (cur) { const n = cur.nextSibling; cur.remove(); cur = n; }
}

export function patch(box, safe) {
  const t = document.createElement('template');
  t.innerHTML = show(safe);
  morph(box, t.content);
}

// ── dialogs: sheets from the bottom on a phone, centred on a computer ──

export const stack = [];

export function dialog(draw, { cls = '', onClose } = {}) {
  const d = document.createElement('dialog');
  d.className = `dlg ${cls}`;
  const box = document.createElement('div');
  box.className = 'box';
  d.append(box);
  d.redraw = () => patch(box, draw());
  d.done = () => d.close();
  d.redraw();
  document.body.append(d);
  d.showModal();
  stack.push(d);
  d.addEventListener('pointerdown', (e) => { d.fromBack = e.target === d; });
  d.addEventListener('click', (e) => { if (e.target === d && d.fromBack) d.close(); });
  d.addEventListener('close', () => {
    stack.splice(stack.indexOf(d), 1);
    d.remove();
    onClose?.();
  });
  return d;
}

export const closeAll = () => { for (const d of [...stack]) d.close(); };

/** Ask before something that can't be undone. */
export const confirmBox = ({ text, yes, no, danger }) => new Promise((res) => {
  let answer = false;
  const d = dialog(() => html`<p class="ask">${text}</p><div class="row two">
    <button class="btn" data-x="no">${no}</button><button class="btn ${danger ? 'bad' : 'main'}" data-x="yes">${yes}</button></div>`,
  { cls: 'small', onClose: () => res(answer) });
  d.addEventListener('click', (e) => {
    const x = e.target.closest('[data-x]')?.dataset.x;
    if (x) { answer = x === 'yes'; d.close(); }
  });
});

let toastTimer;
/** `to`: what a tap on it does, as a button's data. */
export function toast(text, { ic, ms = 3200, to } = {}) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  if (to) Object.assign(el.dataset, to);
  patch(el, html`${ic && icon(ic)}<span>${text}</span>`);
  ([...stack].reverse().find((d) => d.open) || document.body).append(el);   // not on a dialog that is just closing: it would go with it
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), ms);
}
