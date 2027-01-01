// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// What makes an element your own: its look, rules, texts and actions. Also draws the bar, headings, text cards and posters.
import { S, byId } from './store.js';
import { h, svg, inkOn, toHex } from './util.js';
import { t, lang } from './i18n.js';
import { iconEl } from './editor.js';
import { iconUrl } from './images.js';
import { mdi, panel } from './widgets.js';
import { truth, fillText, entitiesIn } from './formula.js';
import { stateOf, isOn, haPill, playing } from './homeassistant.js';
import { wallOf, wallError, cwValue } from './lab.js';
import { art } from './art.js';

let again = () => {}; export const onElements = f => { again = f; };
const NONE = {};
const ctx = it => ({ entity: it.entity, lang: lang(), get: stateOf, isOn, cw: cwValue });
// The outcome of all rules and texts of one element, right now.
export function facts(it) {
  const o = it.opt; if (!o) return NONE; const c = ctx(it), f = { look: o.look, text: o.text ? fillText(o.text, c) : '', second: o.second ? fillText(o.second, c) : '' };
  for (const r of o.rules || []) if (truth(r.if, c)) { if (r.look) f.look = { ...f.look, ...r.look }; if (r.hide) f.hide = true; if (r.text) f.text = fillText(r.text, c); }
  return f;
}
export const factSig = it => it.opt ? [it.opt, facts(it), it.opt.img && pictures.get(it.opt.img)] : 0;
export const isHidden = it => !!it.opt?.rules && facts(it).hide === true;

// ---------- Own pictures ----------
const pictures = new Map();
const ownPicture = id => { if (!id) return null; if (!pictures.has(id)) { pictures.set(id, null); iconUrl(id).then(u => { pictures.set(id, u); if (u) again(); }); } return pictures.get(id); };

// ---------- Look ----------
const VAR = { bg: '--e-bg', line: '--e-line' };
export function wear(el, look, tone) {
  if (!look) return; const st = el.style;
  for (const k in VAR) if (look[k]) st.setProperty(VAR[k], look[k] === 'none' ? 'transparent' : look[k] === 'auto' ? `color-mix(in oklab,${tone || 'var(--tone)'} 42%,#0c0d14)` : look[k]);
  if (look.bg) { el.classList.add('own-bg'); const hx = toHex(look.bg); if (hx && !look.fg) { st.setProperty('--e-ink', inkOn(hx)); } }
  if (look.fg && look.fg !== 'auto') st.setProperty('--e-ink', look.fg); if (look.fg || (look.bg && toHex(look.bg))) el.classList.add('own-ink');
  if (look.line || look.lineW != null) { el.classList.add('own-line'); if (look.lineW != null) st.setProperty('--e-lw', look.lineW + 'px'); }
  if (look.r != null) { el.classList.add('own-r'); st.setProperty('--e-r', look.r + 'px'); }
  if (look.o != null) st.opacity = look.o / 100; if (look.fs != null) st.setProperty('--fs', look.fs / 100);
  if (look.sh != null) { el.classList.add('own-sh'); st.setProperty('--e-sh', look.sh / 100); }
}
// Puts the texts, picture and look of the user on a finished tile.
export function dress(face, it, f = facts(it)) {
  const o = it.opt; if (!o) return face; const big = face.classList.contains('panel'), txt = face.querySelector('.ptext'), pic = ownPicture(o.img);
  if (big && txt) {
    let b = txt.querySelector('b'), i = txt.querySelector('i'); const name = txt.querySelector('small');
    if (f.text) { b ||= txt.appendChild(h('b')); b.textContent = f.text; } if (f.second) { i ||= txt.appendChild(h('i')); i.textContent = f.second; }
    if (o.noName) name?.remove(); if (o.noState) { if (!f.text) b?.remove(); if (!f.second) i?.remove(); } if (o.noIcon) face.querySelector('.pg')?.remove();
  } else if (f.text && face.classList.contains('ha')) { const i = face.querySelector('i') || face.appendChild(h('i')); i.textContent = f.text; }
  // A small tile without its state: only when a photo or icon is left to look at.
  else if (o.noState && face.classList.contains('ha') && face.querySelector('img,svg.i')) face.querySelector('i')?.remove();
  if (pic) { face.querySelector('img.art')?.remove(); face.prepend(h('img', { class: 'art', alt: '', src: pic })); face.classList.add('arted', 'own-art'); }
  wear(face, f.look); return face;
}
// Own CSS lives in one style sheet and can only touch its own element.
const sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; let cssSig = '';
export function ownCss() {
  const l = S.items.filter(i => i.opt?.css && !i.deletedAt), sig = JSON.stringify(l.map(i => [i.id, i.opt.css])); if (sig === cssSig) return; cssSig = sig;
  sheet.replaceSync(l.map(i => `:is(.tile,.pill)[data-id="${CSS.escape(i.id)}"]:is(.pill,.hd),.tile[data-id="${CSS.escape(i.id)}"]:not(.hd)>.ico{${i.opt.css}}`).join('\n'));
}

// ---------- The bar ----------
export const listOf = it => entitiesIn([it.opt?.text, it.opt?.second]);
const pillFace = it => {
  if (it.type === 'ha') return haPill(it);
  if (it.type === 'card') { const l = listOf(it), on = l.some(isOn); return { text: '', glyph: mdi(it.glyph, 'spark', again), tone: on ? 'warm' : '' }; }
  return { text: '', icon: it.type === 'link' ? iconEl(it.icon) : null, glyph: it.type === 'folder' ? svg('pad') : null, tone: '' };
};
export const pillSig = it => [factSig(it), it.title, it.glyph, it.icon, it.type, (p => [p.text, p.photo, p.tone, p.glyph?.classList.contains('solid')])(pillFace(it))];
export function pill(it) {
  const p = pillFace(it), f = facts(it), o = it.opt || {}, pic = ownPicture(o.img) || p.photo, text = o.noState && !f.text ? '' : f.text || p.text, name = o.noName ? '' : it.title;
  const el = h('button', { type: 'button', class: `pill ${p.tone}${pic ? ' photo' : ''}${p.icon ? ' site' : ''}`, dataset: { id: it.id }, title: [it.title, f.text || p.text].filter(Boolean).join(': ') },
    !o.noIcon && h('span', { class: 'pg' }, pic ? h('img', { alt: '', src: pic, draggable: false }) : p.icon || p.glyph), (name || text) && h('span', { class: 'ptext' }, name && h('small', {}, name), text && h('b', {}, text), f.second && h('i', {}, f.second)));
  wear(el, f.look); return el;
}

// ---------- Headings, cards and posters ----------
export function heading(it) {
  const f = facts(it), el = h('div', { class: 'tile hd', role: 'group', tabIndex: 0 }, !it.opt?.noIcon && it.glyph && h('span', { class: 'hg' }, mdi(it.glyph, 'spark', again)), h('h2', {}, f.text || it.title), h('span', { class: 'rule' }), f.second && h('small', {}, f.second));
  wear(el, f.look); return el;
}
export function card(it, tall) {
  const f = facts(it), on = listOf(it).some(isOn), o = it.opt || {};
  return dress(panel({ size: tall ? 'l' : 'w', glyph: mdi(it.glyph, 'spark', again), name: it.title, big: f.text || null, sub: f.second, tone: on ? 'warm' : '' }), { ...it, opt: { ...o, noState: undefined } }, f);
}
const day = x => { const d = new Date(x), n = new Date(), k = Math.round((new Date(d).setHours(0, 0, 0, 0) - n.setHours(0, 0, 0, 0)) / 864e5); return k === 0 ? t('today') : k === 1 ? t('tomorrow') : new Intl.DateTimeFormat(lang() === 'en' ? 'en-GB' : 'nl', k < 7 && k > 0 ? { weekday: 'long' } : { day: 'numeric', month: 'short' }).format(d); };
export const wallItems = it => { const src = it.opt?.src || 'soon', l = wallOf(src); if (src !== 'now' || l?.length) return l; const p = playing(); return p ? [{ key: 'ha', title: '', url: p.url }] : l; };
export const wallSig = it => [wallError(it.opt?.src || 'soon'), ...(wallItems(it) || [0]).slice(0, 15)].map(x => x && x.key ? [x.key, x.title, x.by, x.have, x.wait, Math.round(x.pct || 0), x.when && day(x.when), x.url || peek(x)] : x);
const picOf = x => x.url ? { url: x.url } : art(x.key, x.load, { max: 330, disk: true }), peek = x => picOf(x)?.url;
export function wall(it, cols, wide, tall) {
  const list = wallItems(it), n = Math.max(1, Math.round((wide + 12) / (tall / 1.5 + 12))), f = facts(it);
  const el = h('span', { class: 'ico wall', style: { '--n': n } }, !list ? h('span', { class: 'lnone' }, t('loading')) : !list.length ? h('span', { class: 'lnone' }, t(wallError(it.opt?.src || 'soon') ? 'lab_' + wallError(it.opt?.src || 'soon') : { asks: 'noRequests', now: 'nobody', continue: 'nothingLeft', watchlist: 'listEmpty' }[it.opt?.src] || 'nothingSoon')) : list.slice(0, n).map(x => { const p = picOf(x);
    return h('span', { class: 'poster' }, p ? h('img', { alt: '', src: p.url, draggable: false }) : h('b', { class: 'blank' }, [...(x.title || '?')][0]), h('span', { class: 'pcap' }, h('b', {}, x.title), h('small', {}, x.when ? day(x.when) : [x.by, x.ep].filter(Boolean).join(' · '))), (x.have || x.wait) && h('span', { class: 'ptag ' + (x.have ? 'have' : 'wait') }, svg(x.have ? 'check' : 'timer')), x.pct > 0 && h('span', { class: 'pbar' }, h('span', { style: { width: x.pct + '%' } }))); }));
  wear(el, f.look); return el;
}
export const nowArt = () => { const p = playing(); if (p) return p; const x = wallOf('now')?.[0]; return x ? art(x.key, x.load, { max: 330, disk: true }) : null; };
export const styleOf = id => S.settings.styles.find(s => s.id === id);
