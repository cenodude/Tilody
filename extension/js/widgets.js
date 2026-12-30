// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Building blocks for the larger tiles and the live windows: one look, whatever the service or device is.
import { S } from './store.js';
import { h, svg } from './util.js';
import { t, lang } from './i18n.js';

const NS = 'http://www.w3.org/2000/svg';
const quiet = { onpointerdown: e => e.stopPropagation() }; // a control inside a tile must not start dragging the tile
export const press = (k, icon, label, run, cls = '') => h('button', { type: 'button', class: 'wbtn ' + cls, title: label, 'aria-label': label, dataset: { k }, ...quiet, onclick: e => { e.preventDefault(); e.stopPropagation(); run(e); } }, svg(icon));
export const slide = (k, value, label, move, done) => h('input', { type: 'range', class: 'wslide', min: 1, max: 100, value, 'aria-label': label, dataset: { k }, ...quiet, onclick: e => { e.preventDefault(); e.stopPropagation(); }, oninput: e => move(+e.target.value, e.target), onchange: e => done(+e.target.value) });

/* tone: colour of the state; glyph: icon element; right: controls; body: extra content for the large size */
export function panel({ tone = '', glyph, name, big, unit, sub, fill, right, body, art, color, size }) {
  const n = String(big ?? '').length, busy = [right].flat().filter(Boolean).length; // long words get smaller letters instead of dots
  return h('span', { class: `ico panel ${size} ${tone}${size === 'w' && n + busy * 2 > 8 ? (n + busy * 2 > 12 ? ' tiny' : ' snug') : size === 'l' && n > 7 ? ' snug' : ''}`, style: { ...(fill != null && { '--v': fill + '%' }), ...(color && { '--tone': color }) } },
    art && h('img', { class: 'art', alt: '', src: art }), fill != null && h('span', { class: 'fill' }),
    h('span', { class: 'ptop' }, h('span', { class: 'pg' }, glyph),
      h('span', { class: 'ptext' }, h('small', {}, name), big != null && big !== '' && h('b', {}, big, unit && h('u', {}, ' ' + unit)), sub && h('i', {}, sub)), right && h('span', { class: 'pctl' }, right)),
    body && h('span', { class: 'pbody' }, body));
}
// A calm wave at the height of the charge.
export function wave(pct) {
  const s = document.createElementNS(NS, 'svg'), y = 100 - Math.max(3, Math.min(100, pct)); s.setAttribute('viewBox', '0 0 200 100'); s.setAttribute('preserveAspectRatio', 'none'); s.classList.add('wave');
  for (const [k, o] of [[4, .55], [0, 1]]) { const p = document.createElementNS(NS, 'path'), a = y - k; p.setAttribute('d', `M0 ${a}C30 ${a - 6} 55 ${a + 6} 100 ${a}S170 ${a - 6} 200 ${a}V100H0Z`); p.setAttribute('opacity', o); s.append(p); }
  return s;
}
export function spark(pts, label) {
  if (!pts || pts.length < 2) return null;
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = x1 - x0 || 1, k = y1 - y0 || 1;
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 300 60'); s.setAttribute('preserveAspectRatio', 'none'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', label || ''); s.classList.add('spark');
  const d = 'M' + pts.map(p => `${((p[0] - x0) / w * 300).toFixed(1)} ${(55 - (p[1] - y0) / k * 48).toFixed(1)}`).join('L'), add = (v, c) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', v); p.setAttribute('class', c); s.append(p); };
  add(`${d}L300 60L0 60Z`, 'area'); add(d, 'line'); return s;
}
export const bar = pct => h('span', { class: 'pbar' }, h('span', { style: { width: Math.max(0, Math.min(100, pct || 0)) + '%' } }));
export const num = (n, d = 1) => new Intl.NumberFormat(lang(), { maximumFractionDigits: d }).format(n);

/* What a service is doing: used by the hover window, the wide tile (first line) and the large tile (list). */
export const liveRows = (d, max = 5) => h('span', { class: 'lrows' }, d.rows.slice(0, max).map(r => h('span', { class: 'lrow' }, h('span', { class: 'ltext' }, h('b', {}, r.title), r.sub && h('small', {}, r.sub)), r.actions && h('span', { class: 'pctl' }, r.actions.map(a => press(a.k, a.icon, a.label, a.run, a.cls))), r.pct != null && bar(r.pct))), !d.rows.length && h('small', { class: 'lnone' }, d.none || t('allQuiet')));

// ---------- The live window next to an icon ----------
let peek = null, wait = 0;
export function closePeek() { clearTimeout(wait); wait = 0; if (!peek) return; const p = peek; peek = null; clearInterval(p.tick); p.box.classList.add('out'); setTimeout(() => p.box.remove(), 140); }
/* make(redraw) returns the content (or a promise of it); it is asked again every few seconds while the window is open. */
export function openPeek(el, make, { every = 4000, host = document.body, sticky } = {}) {
  closePeek(); const box = h('div', { class: 'peek', popover: 'manual', role: 'dialog' }, h('span', { class: 'lnone' }, t('loading'))), me = peek = { box, el, sticky };
  host.append(box); box.showPopover();
  const put = () => { const a = (el.querySelector('.ico') || el).getBoundingClientRect(), w = box.offsetWidth, k = box.offsetHeight, below = a.bottom + 12 + k < innerHeight - 8; const left = Math.max(10, Math.min(a.left + a.width / 2 - w / 2, innerWidth - w - 10)), top = below ? a.bottom + 12 : Math.max(8, a.top - k - 12); Object.assign(box.style, { left: left + 'px', top: top + 'px', transformOrigin: `${a.left + a.width / 2 - left}px ${below ? 0 : k}px` }); };
  const draw = async () => { let x; try { x = await make(draw); } catch (e) { x = h('span', { class: 'lnone' }, t('lab_' + (e.code || 'unreachable'))); } if (peek !== me || !x || box.querySelector('input:active')) return; const k = box.contains(document.activeElement) && document.activeElement.dataset.k; box.replaceChildren(...[x].flat()); if (k) box.querySelector(`[data-k="${k}"]`)?.focus(); put(); };
  put(); draw(); me.tick = setInterval(draw, every);
  if (!sticky) { box.addEventListener('pointerenter', () => clearTimeout(wait)); box.addEventListener('pointerleave', () => { clearTimeout(wait); wait = setTimeout(closePeek, Math.max(220, (me.grace || 0) - Date.now())); }); box.addEventListener('click', () => { me.grace = Date.now() + 3000; }, true); }
}
// A mouse that rests on an icon opens it; moving on closes it. Passing over many icons opens nothing.
export function hoverPeek(el, make, opt) {
  el.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse' || e.buttons) return; clearTimeout(wait); if (peek?.sticky || peek?.el === el) return; wait = setTimeout(() => { if (el.isConnected && !document.querySelector('.menu')) openPeek(el, make, opt()); }, peek ? 160 : 480); });
  el.addEventListener('pointerleave', () => { clearTimeout(wait); if (peek && !peek.sticky) wait = setTimeout(closePeek, 220); });
  el.addEventListener('pointerdown', closePeek);
}
addEventListener('pointerdown', e => { if (peek && !peek.box.contains(e.target)) closePeek(); }, true);
addEventListener('keydown', e => { if (e.key === 'Escape' && peek) { e.stopPropagation(); closePeek(); } }, true);
addEventListener('blur', closePeek);
export const peekOf = id => peek?.el?.dataset?.id === id ? peek : null;
export function movePeek(id, el) { if (peek?.el?.dataset?.id === id) peek.el = el; }

// ---------- Icons named by Home Assistant (mdi:sofa) ----------
let paths; const asked = new Set();
const store = () => { if (!paths) { try { paths = JSON.parse(localStorage.getItem('glyphs') || '{}'); } catch { paths = {}; } } return paths; };
export function mdi(name, fallback, done) {
  const p = store()[name];
  if (p) { const s = document.createElementNS(NS, 'svg'), q = document.createElementNS(NS, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('i', 'solid'); q.setAttribute('d', p); s.append(q); return s; }
  if (name && /^mdi:[a-z0-9-]+$/.test(name) && S.settings.onlineIcons && !asked.has(name)) {
    asked.add(name);
    fetch(`https://api.iconify.design/${name.replace(':', '/')}.svg`, { signal: AbortSignal.timeout(8000), credentials: 'omit' }).then(r => r.ok ? r.text() : '').then(x => {
      const d = [...x.matchAll(/\sd="([MmZzLlHhVvCcSsQqTtAa0-9.,\s-]+)"/g)].map(m => m[1]).join(' '); if (!d || d.length > 6000) return;
      store()[name] = d; const all = Object.entries(paths); if (all.length > 250) paths = Object.fromEntries(all.slice(-200)); try { localStorage.setItem('glyphs', JSON.stringify(paths)); } catch {} done?.();
    }).catch(() => {});
  }
  return svg(fallback);
}
export const hasGlyph = name => !!store()[name];
