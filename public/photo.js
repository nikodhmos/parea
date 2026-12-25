// Choosing a profile picture: move and zoom it inside the circle others will see.
import { html, icon, dialog, toast } from './ui.js';
import { t } from './i18n.js';

const OUT = 192, MAX = 39000;                                           // pixels a side, and characters as text

/** Resolves to a small JPEG as a data URL, or null if they changed their mind. */
export async function crop(file) {
  const img = await createImageBitmap(file).catch(() => viaTag(file)).catch(() => null);
  if (!img) { toast(t('photoBad'), { ms: 5000 }); return null; }
  return new Promise((done) => {
    let zoom = 1, x = 0, y = 0, out = null;                             // x, y: how far the middle is moved, in picture pixels
    const short = Math.min(img.width, img.height);
    const d = dialog(() => html`<header><h2>${t('cropTitle')}</h2><button class="round flat" data-do="close" aria-label="${t('close')}">${icon('close')}</button></header>
      <div class="crop" data-keep><canvas width="576" height="576"></canvas></div><p class="hint">${t('cropHint')}</p>
      <input type="range" data-keep min="1" max="4" step="0.01" value="1" aria-label="${t('cropZoom')}"><button class="btn main wide" data-x="ok">${t('save')}</button>`,
    { cls: 'cropdlg', onClose: () => done(out) });
    const c = d.querySelector('canvas'), slide = d.querySelector('input');
    const view = () => short / zoom;                                    // side of the visible square, in picture pixels
    const paint = (to = c) => {
      const s = view(), mx = (img.width - s) / 2, my = (img.height - s) / 2;
      x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
      const g = to.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.fillStyle = '#fff'; g.fillRect(0, 0, to.width, to.height);
      g.drawImage(img, mx + x, my + y, s, s, 0, 0, to.width, to.height);
    };
    paint();
    const down = new Map(); let gap = 0;
    const spread = () => { const [a, b] = [...down.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); down.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (down.size === 2) gap = spread(); });
    c.addEventListener('pointermove', (e) => {
      const p = down.get(e.pointerId);
      if (!p) return;
      const k = view() / c.clientWidth;
      if (down.size === 1) { x -= (e.clientX - p.x) * k; y -= (e.clientY - p.y) * k; }
      Object.assign(p, { x: e.clientX, y: e.clientY });
      if (down.size === 2) { const now = spread(); zoom = Math.max(1, Math.min(4, (zoom * now) / (gap || now))); gap = now; slide.value = zoom; }
      paint();
    });
    for (const e of ['pointerup', 'pointercancel']) c.addEventListener(e, (ev) => { down.delete(ev.pointerId); });
    slide.addEventListener('input', () => { zoom = +slide.value; paint(); });
    d.addEventListener('click', (e) => {
      if (!e.target.closest('[data-x=ok]')) return;
      const small = document.createElement('canvas');
      small.width = small.height = OUT;
      paint(small);
      for (const q of [0.84, 0.72, 0.6, 0.45]) { out = small.toDataURL('image/jpeg', q); if (out.length <= MAX) break; }
      d.close();
    });
  });
}

/** Some phones can show a picture they cannot decode the quick way. */
function viaTag(file) {
  return new Promise((ok, no) => {
    const i = new Image(), url = URL.createObjectURL(file);
    i.onload = () => { URL.revokeObjectURL(url); ok(i); };
    i.onerror = () => { URL.revokeObjectURL(url); no(new Error('picture')); };
    i.src = url;
  });
}
