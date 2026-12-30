// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Small building blocks: message, menu, window and confirmation.
import { h, svg } from './util.js';
import { t } from './i18n.js';

// Closed windows stay for a moment so they can fade out; clicks already go through them.
export const leave = d => setTimeout(() => d.remove(), 220);
const bye = el => { if (el.gone) return; el.gone = true; el.classList.add('out'); setTimeout(() => el.remove(), 170); };
export function toast(text, action, fn, ms = 6000) {
  const el = h('div', { class: 'toast' }, text, action && h('button', { type: 'button', onclick: () => { if (el.gone) return; bye(el); fn(); } }, action));
  const box = document.getElementById('toasts'); box.append(el); while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => bye(el), ms);
}
export function dialog(title, body, { cls = '', onClose } = {}) {
  const d = h('dialog', { class: cls }, h('div', { class: 'head' }, h('h2', {}, title), h('button', { type: 'button', class: 'iconbtn', 'aria-label': t('close'), onclick: () => d.close() }, svg('close'))), body);
  let down = null;
  d.addEventListener('pointerdown', e => { down = e.target; });
  d.addEventListener('click', e => { if (e.target === d && down === d) d.close(); });
  d.addEventListener('close', () => { onClose?.(); leave(d); });
  document.body.append(d); d.showModal();
  return d;
}
export function ask(text, yes) {
  return new Promise(ok => {
    let v = false;
    const d = h('dialog', { class: 'ask' }, h('p', {}, text), h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, t('cancel')), h('button', { type: 'button', class: 'btn main', onclick: () => { v = true; d.close(); } }, yes)));
    d.addEventListener('close', () => { leave(d); ok(v); });
    document.body.append(d); d.showModal();
  });
}
// A menu can open further menus beside it. They open on hover, click or the arrow key, and only one is open at a time.
let menu, side;
const shutSide = () => { side?.owner.setAttribute('aria-expanded', 'false'); side?.el.remove(); side = null; };
export const closeMenu = () => { shutSide(); menu?.remove(); menu = null; };
function build(entries, parent) {
  let wait = 0; const later = (f, ms) => { clearTimeout(wait); wait = setTimeout(f, ms); };
  const el = h('div', { class: 'menu', role: 'menu', popover: 'manual' }, entries.filter(Boolean).map(e => e === '-' ? h('hr') : e.head ? h('span', { class: 'menuhead' }, e.head) : e.row ? h('div', { class: 'menurow' }, e.row.map(x => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': String(!!x.on), onclick: () => { closeMenu(); x.run(); } }, x.label)))
    : e.sub ? (() => { const go = focus => { clearTimeout(wait); if (side?.owner !== b) { shutSide(); openSide(b, e.sub, parent); } if (focus) side.el.querySelector('button')?.focus(); }, b = h('button', { type: 'button', role: 'menuitem', class: 'more', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: ev => go(ev.detail === 0), onpointerenter: ev => { if (ev.pointerType === 'mouse') later(() => b.isConnected && go(), 110); } }, h('span', { class: 'mi' }, e.icon && svg(e.icon)), h('span', {}, e.label), svg('chevron')); b.go = go; return b; })()
      : h('button', { type: 'button', role: e.on == null ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': e.on == null ? null : String(!!e.on), class: e.danger ? 'danger' : '', onpointerenter: ev => { if (ev.pointerType === 'mouse' && el === menu) later(shutSide, 220); }, onclick: () => { closeMenu(); e.run(); } }, h('span', { class: 'mi' }, e.on ? svg('check') : typeof e.icon === 'string' ? svg(e.icon) : e.icon), h('span', {}, e.label))));
  el.addEventListener('keydown', e => {
    const b = [...el.querySelectorAll('button')], i = b.indexOf(document.activeElement), at = document.activeElement;
    if (e.key === 'ArrowDown') { e.preventDefault(); b[(i + 1) % b.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); b[(i - 1 + b.length) % b.length].focus(); }
    if (e.key === 'ArrowRight' && at?.go) { e.preventDefault(); at.go(true); }
    if ((e.key === 'ArrowLeft' && side?.el === el) || (e.key === 'Escape' && side)) { e.preventDefault(); e.stopPropagation(); const o = side.owner; shutSide(); return o.focus(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); el.from?.focus?.(); }
  });
  if (!entries.some(e => e && (e.icon || e.on != null))) el.classList.add('plain'); return el;
}
function openSide(owner, entries, parent) {
  const el = build(entries, parent); parent.append(el); el.showPopover(); side = { el, owner }; owner.setAttribute('aria-expanded', 'true');
  const o = owner.getBoundingClientRect(), m = menu.getBoundingClientRect(), w = el.offsetWidth, k = el.offsetHeight, right = m.right + w + 4 <= innerWidth - 8, left = right ? m.right + 2 : m.left - w - 2 >= 8 ? m.left - w - 2 : clampTo(innerWidth - w - 8);
  Object.assign(el.style, { left: Math.max(8, left) + 'px', top: Math.max(8, Math.min(o.top - 7, innerHeight - k - 8)) + 'px', transformOrigin: right ? '0 20px' : '100% 20px' });
}
const clampTo = v => Math.max(8, v);
export function showMenu(x, y, entries, parent = document.body) {
  closeMenu(); const from = document.activeElement; menu = build(entries, parent); menu.from = from;
  parent.append(menu); menu.showPopover();
  const left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)), top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8));
  Object.assign(menu.style, { left: left + 'px', top: top + 'px', transformOrigin: `${x - left}px ${y - top}px` }); menu.querySelector('button')?.focus();
}
addEventListener('pointerdown', e => { if (menu && !menu.contains(e.target) && !side?.el.contains(e.target)) closeMenu(); }, true);
addEventListener('blur', closeMenu);
export function pickFile(accept, multiple = false) {
  return new Promise(ok => { const f = h('input', { type: 'file', accept, multiple }); f.onchange = () => ok([...f.files]); f.oncancel = () => ok([]); f.click(); });
}
// Small window attached to a button.
export function popover(anchor, body) {
  const d = h('dialog', { class: 'pop' }, body);
  d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.addEventListener('close', () => leave(d));
  document.body.append(d); d.showModal();
  const a = anchor.getBoundingClientRect(), r = { width: d.offsetWidth, height: d.offsetHeight };
  d.style.left = Math.max(12, Math.min(a.left + a.width / 2 - r.width / 2, innerWidth - r.width - 12)) + 'px'; d.style.top = Math.min(a.bottom + 10, innerHeight - r.height - 12) + 'px';
  return d;
}
