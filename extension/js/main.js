// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
import { S, load, onChange, mutateItems, updateItem, removeItem, childrenOf, byId, setSettings, addItem, spaces, openSpace, zoneItems, room, setRoom, setHere } from './store.js';
import { h, svg, clamp, calc, letterIcon, safeUrl, looksLikeUrl, uid, inkOn, shortTitle } from './util.js';
import { t, lang } from './i18n.js';
import { toast, dialog, ask, showMenu, popover, leave } from './ui.js';
import { iconEl } from './editor.js';
import { renderWeather } from './weather.js';
import { openPad, refreshPad, openTasks } from './pad.js';
import { statusOf, checkStatus, detectHome, onHome, linkFor, decide } from './status.js';
import { badgeOf, pollLab, linkOf, upcoming, serviceOf, details, liveOf, liveSig, refreshLive, pollWalls, wallLink, pollCw, cwDetails, usesCw, cfg } from './lab.js';
import { panel, press, liveRows, bar as pbar, openPeek, hoverPeek, closePeek, movePeek } from './widgets.js';
import { haFace, haSig, haWidget, haActive, onRedraw, pollHa, tapHa, renderSolar, restHa, runService, haPeek, haRow, ticking, canTap } from './homeassistant.js';
import { facts, factSig, isHidden, dress, ownCss, pill, pillSig, heading, card, wall, wallSig, listOf, nowArt, onElements, styleOf, wear } from './elements.js';
import { onArt } from './art.js';
import { lively, vanish, spring, fadeIn, flash, wave, melt } from './fx.js';
import { entitiesIn } from './formula.js';
import { makeIcon } from './images.js';
import { applyBackground, nextBackground } from './background-image.js';
import { runJobs, toIcon } from './jobs.js';
import { maybeSync as syncSoon } from './sync.js';
import { savePoint } from './backup.js';
import { initTimer, timerButton } from './timer.js';

const $ = id => document.getElementById(id), grid = $('grid'), root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let page = 0, fit = { cols: 6, rows: 3 }, work = null, folderView = null, drag = null, heldId = null, landing = null, selecting = false;
const sel = new Set();
const live = () => work || S.items;
let editing = null; // the edit mode, when it is on
const maybeSync = ms => { if (!editing) return syncSoon(ms); };
// Windows that are not needed for the start page are only loaded when they are opened.
const openSettings = at => import('./settings.js').then(m => { refreshSettings = m.refreshSettings; m.openSettings(at); });
let refreshSettings = () => {};
const bookmarkDialog = () => import('./transfer.js').then(m => m.bookmarkDialog()), tabsDialog = () => import('./transfer.js').then(m => m.tabsDialog());

// ---------- Opening ----------
const internal = u => !/^https?:/i.test(u);
function openUrl(url, newTab) {
  if (newTab) chrome.tabs.create({ url, active: false });
  else if (internal(url)) chrome.tabs.update({ url });
  else location.href = url;
}
// What an element does: its own action, or what it normally does.
const act = (it, a, el) => { if (a.do === 'none') return; if (a.do === 'url') return openUrl(a.url, S.settings.openIn === 'new'); if (a.do === 'service') return runService(it, a); if (a.do === 'details') return details2(it, el); if (a.do === 'toggle') return it.entity && canTap(it.entity) ? tapHa(it, relab, el) : details2(it, el); };
const details2 = (it, el) => { const l = serviceOf(it), list = it.type === 'card' ? listOf(it) : []; return it.type === 'ha' ? haPeek(el, it, folderView || document.body) : l ? openPeek(el, livePeek(it, l), { sticky: true }) : usesCw(it) ? openPeek(el, cwPeek, { sticky: true }) : list.length ? openPeek(el, () => [h('span', { class: 'lhead' }, h('b', {}, it.title)), liveRows({ rows: list.map(haRow) }, 12)], { every: 1200, sticky: true }) : 0; };
let tapT = 0;
function onTap(e, it, el) {
  const o = it.opt; if (o?.dbl) { e.preventDefault(); if (tapT) { clearTimeout(tapT); tapT = 0; return act(it, o.dbl, el); } const keep = { preventDefault() {}, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey }; tapT = setTimeout(() => { tapT = 0; tapNow(keep, it, el); }, 260); return; }
  tapNow(e, it, el);
}
function tapNow(e, it, el) {
  if (it.opt?.tap) { e.preventDefault(); return act(it, it.opt.tap, el); }
  if (['card', 'head', 'wall'].includes(it.type)) { e.preventDefault(); if (it.type === 'wall') { const u = wallLink(it.opt?.src); return u ? openUrl(u, S.settings.openIn === 'new' || e.ctrlKey || e.metaKey) : 0; } return it.type === 'card' ? details2(it, el) : 0; }
  onTileClick(e, it, el);
}
function onTileClick(e, it, el) {
  if (it.type === 'folder') { e.preventDefault(); return openFolder(it.id); }
  if (it.type === 'ha') { e.preventDefault(); return tapHa(it, relab, el, folderView || document.body); }
  if (e.ctrlKey || e.metaKey || e.shiftKey) { if (internal(it.url)) { e.preventDefault(); openUrl(it.url, true); } return; }
  e.preventDefault();
  const go = url => S.settings.openIn === 'new' ? chrome.tabs.create({ url }) : openUrl(url, false);
  if (it.away) decide(it).then(go); else go(it.url);
}

// ---------- Tiles ----------
// Radarr and Radarr 4K share a logo, so the second one gets a small label.
const TAG = /(?:^|[\s(\[-])(4k|uhd|1080p|720p|hd)(?=$|[\s)\]-])/i, stem = x => x.replace(TAG, ' ').toLowerCase().replace(/[^a-z0-9]/g, '');
let tagSig = null, tags = new Map();
function tagOf(it) {
  if (it.type !== 'link') return ''; if (tagSig !== S.items) {
    tagSig = S.items; tags = new Map(); const l = S.items.filter(i => i.type === 'link' && !i.deletedAt);
    for (const i of l) { const m = TAG.exec(i.title); if (m && l.some(o => o !== i && ((i.icon.blobId && o.icon.blobId === i.icon.blobId) || (stem(o.title) && stem(o.title) === stem(i.title))) && TAG.exec(o.title)?.[1].toLowerCase() !== m[1].toLowerCase())) tags.set(i.id, m[1].length < 4 ? m[1].toUpperCase() : m[1].toLowerCase()); }
  }
  return tags.get(it.id) || '';
}
function serviceWidget(it, size, l) {
  const d = liveOf(l), b = d && !d.error && d, first = b?.rows[0];
  const tall = dim(size)[1] > 1;
  return panel({ size: tall ? 'l' : 'w', glyph: iconEl(it.icon), name: it.title, big: d?.error ? '–' : b ? b.big || (b.rows.length ? null : '✓') : '', sub: d?.error ? t('lab_' + d.error).split('.')[0] : b ? b.sub || b.none : t('loading'), tone: b?.big ? 'busy' : '',
    right: b?.actions && b.rows.length > 0 && b.actions.map(a => press(a.k, a.icon, a.label, a.run)), body: b && (tall ? liveRows(b, size === 'x' ? 4 : 2) : first?.pct != null && pbar(first.pct)) });
}
const plainWide = it => panel({ size: 'w', glyph: iconEl(it.icon), name: it.title, sub: it.url.replace(/^\w+:\/+(www\.)?/, '').replace(/\/$/, '') });
const cwPeek = async () => { const d = await cwDetails(); return [h('span', { class: 'lhead' }, h('b', {}, 'CrossWatch'), h('span', {}, d.big || '')), d.sub && h('small', { class: 'lsub' }, d.sub), (d.rows.length > 0 || d.big !== t('cwDown')) && liveRows(d, 7), d.url && h('a', { class: 'plink', href: d.url, target: '_blank', rel: 'noreferrer' }, t('cwOpen'))]; };
// The hover window: the full list, with buttons where the service allows it.
const livePeek = (it, l) => async again => { const d = await details(l, () => { again(); refreshLive(l, relab); }); return [h('span', { class: 'lhead' }, h('b', {}, it.title), h('span', {}, d.big || ''), d.actions && d.rows.length > 0 && h('span', { class: 'pctl' }, d.actions.map(a => press(a.k, a.icon, a.label, a.run)))), d.sub && h('small', { class: 'lsub' }, d.sub), liveRows(d, 6)]; };
// A folder shows what is going on inside: a download speed first, otherwise the queues added up.
function badgeFor(it) {
  if (it.type !== 'folder') return badgeOf(it);
  const all = childrenOf(it.id, live()).map(k => ({ k, b: badgeOf(k) })).filter(x => x.b?.text); if (!all.length) return null;
  const q = all.map(x => /^↓ (\d+)$/.exec(x.b.text)), rate = x => parseFloat(x.b.text.replace(',', '.')) * (x.b.text.includes('MB') ? 1000 : 1), fast = all.filter(x => x.b.text.endsWith('/s')).sort((a, b) => rate(b) - rate(a))[0];
  return { text: fast ? fast.b.text : q.every(Boolean) ? '↓ ' + q.reduce((n, m) => n + +m[1], 0) : all[0].b.text, title: all.map(x => `${x.k.title}: ${x.b.text}`).join('\n') };
}
const cache = new Map();
function tile(it) {
  const kids = it.type === 'folder' ? childrenOf(it.id, live()).slice(0, 9) : [];
  const z = sizeOf(it), tall = dim(z)[1] > 1, svc = z && it.type === 'link' ? serviceOf(it) : null, tag = tagOf(it);
  const sig = JSON.stringify([z, factSig(it), it.type === 'wall' ? [wallSig(it), fit.size] : it.type === 'card' ? listOf(it).map(haRow) : 0, svc && liveSig(svc), !!serviceOf(it), tag, it.glyph, it.title, it.url, it.icon, kids.map(k => k.type === 'ha' ? k.entity : k.icon), lang(), it.type === 'ha' ? haSig(it) : badgeFor(it), it.away ? linkFor(it) : 0]);
  const c = cache.get(it.id);
  if (c?.sig === sig) return c.el; if (c?.el.querySelector('input:active')) return c.el; // someone is dragging a slider
  const label = h('span', { class: 'name', hidden: !!it.opt?.noName }, it.title), f = facts(it);
  if (it.type === 'head') return keep(it, sig, heading(it));
  const face = it.type === 'card' ? card(it, tall) : it.type === 'wall' ? wall(it, dim(z)[0], dim(z)[0] * fit.cw - fit.gap, (dim(z)[1] - 1) * fit.ch + fit.size) : z && it.type === 'ha' ? haWidget(it, tall ? 'l' : 'w') : svc ? serviceWidget(it, z, svc) : z && it.type === 'link' ? plainWide(it) : it.type === 'folder' && z ? h('span', { class: 'ico folder big' }, kids.map(k => { const x = k.type === 'ha' ? haFace(k) : iconEl(k.icon); x.title = k.title; x.addEventListener('click', e => { if (selecting || e.currentTarget.closest('.tile').dataset.moved) return; e.stopPropagation(); onTileClick(e, byId(k.id) || k, x); }); return x; })) : it.type === 'folder' ? h('span', { class: 'ico folder' + (kids.length < 3 ? ' few two' : kids.length < 5 ? ' few' : kids.length < 7 ? ' six' : '') }, kids.map(k => iconEl(k.icon))) : it.type === 'ha' ? haFace(it) : iconEl(it.icon);
  const badge = badgeFor(it), tip = badge?.title ? `${it.title}\n${badge.title}` : it.title;
  const service = serviceOf(it), sized = z && (['ha', 'card', 'wall', 'folder'].includes(it.type) || svc);
  if (!['card', 'wall'].includes(it.type)) dress(face, it, f);
  const el = sized || it.type === 'card' || it.type === 'wall' ? h('div', { class: 'tile', role: 'group', tabIndex: 0, 'aria-label': it.title }, face, it.type === 'folder' && label) : it.type === 'ha' ? h('button', { type: 'button', class: 'tile', title: it.title }, face, label) : it.type === 'folder'
    ? h('button', { type: 'button', class: 'tile', title: tip, 'aria-haspopup': 'dialog' }, face, label)
    : h('a', { class: 'tile', href: linkFor(it), title: service ? null : tip, draggable: false }, face, label);
  el.dataset.id = it.id; if (z) { el.classList.add('sized', tall ? 'l' : 'w'); el.style.setProperty('--sw', dim(z)[0]); }
  if (!it.parentId && canSize(it).length) el.append(h('span', { class: 'grip', title: t('dragSize'), onpointerdown: e => { if (e.pointerType !== 'touch' || editing) startResize(e, it.id); }, onclick: e => { e.preventDefault(); e.stopPropagation(); } }));
  if (sized && it.type === 'link') el.addEventListener('auxclick', e => { if (e.button === 1) openUrl(linkFor(byId(it.id) || it), true); });
  if (service && !tall) { hoverPeek(el, livePeek(it, service), () => ({ host: folderView || document.body })); movePeek(it.id, el); }
  if (tag) face.append(h('span', { class: 'qtag' }, tag));
  if (badge?.text && !svc) face.after(h('span', { class: 'badge' }, badge.text));
  const up = statusOf(it); if (up !== undefined) mark(el, up);
  el.face = JSON.stringify([it.title, it.icon, kids.map(k => k.id)]);
  return keep(it, sig, el);
}
// The same clicks, keys and dragging for everything that can stand on the page or in a bar.
function keep(it, sig, el) {
  el.dataset.id = it.id; const now = () => byId(it.id) || it;
  if (el.localName === 'div') el.addEventListener('keydown', e => { if (e.target === el && e.key === 'Enter') el.click(); });
  el.addEventListener('click', e => { if (el.dataset.moved || el.dataset.held) { e.preventDefault(); return; } if (editing && !folderView) { e.preventDefault(); return editing.pick(it.id, e.ctrlKey || e.metaKey || e.shiftKey); } if (selecting && !folderView) { e.preventDefault(); return toggleSel(it.id); } onTap(e, now(), el); });
  el.addEventListener('pointerdown', e => { armHold(e, el, now()); armDrag(e, el, it.id); });
  el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); if (e.pointerType !== 'touch' && !drag) tileMenu(e, el, it.id); });
  el.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });
  el.addEventListener('keydown', e => tileKeys(e, el, it.id));
  if (it.id === heldId) el.classList.add('held');
  const old = cache.get(it.id)?.el; cache.set(it.id, { sig, el });
  if (it.type === 'ha' && old?.isConnected && !drag && !editing) { const a = lit(old), b = lit(el); if (a != null && b != null && a !== b) requestAnimationFrame(() => flash(el, b)); }
  return el;
}
// Is this device switched on, as drawn? null when it can't be told.
const lit = el => { const f = el.classList.contains('pill') ? el : el.querySelector('.ico'); return !f || f.matches('.off,.wavy,.arted,.camera') ? null : f.matches('.on,.warm,.cool,.hot,.violet,.green'); };
function armHold(e, el, it) {
  if (!it.opt?.hold || editing || e.button) return; const x = e.clientX, y = e.clientY;
  const off = () => { clearTimeout(timer); removeEventListener('pointermove', mv); removeEventListener('pointerup', off); removeEventListener('pointercancel', off); setTimeout(() => delete el.dataset.held, 60); }, mv = ev => { if (Math.hypot(ev.clientX - x, ev.clientY - y) > 8) off(); };
  const timer = setTimeout(() => { el.dataset.held = '1'; act(it, it.opt.hold, el); }, 520);
  addEventListener('pointermove', mv); addEventListener('pointerup', off); addEventListener('pointercancel', off);
}

// ---------- The bars ----------
const bars = { bar: $('bar'), foot: $('foot') };
function barPill(it) { const sig = JSON.stringify(pillSig(it)), c = cache.get(it.id); return c?.sig === sig && c.el.classList.contains('pill') ? c.el : keep(it, sig, pill(it)); }
function renderBars(anim) {
  for (const [z, box] of Object.entries(bars)) {
    const list = zoneItems(z, live()), els = list.filter(i => editing || drag || !isHidden(i)).map(barPill); els.forEach((e, i) => { e.style.gridArea = ''; e.classList.toggle('ghosty', !!editing && isHidden(list[i])); e.classList.toggle('sel', sel.has(e.dataset.id)); });
    if (editing) els.push(h('span', { class: 'drophere' }, t(z === 'bar' ? 'barHere' : 'footHere')));
    const put = () => { const have = [...box.children]; if (have.length !== els.length || have.some((e, i) => e !== els[i])) box.replaceChildren(...els); };
    box.hidden = !els.length || (S.settings.minimal && !editing); anim ? flip(box, put, '.pill[data-id]') : put();
  }
  fitBar();
}
// Next to the clock when there is room, otherwise on a line of its own.
let barW = '';
function fitBar() {
  const top = $('top'), b = bars.bar, was = top.classList.contains('split'), sig = b.hidden ? '' : [S.settings.barPlace, innerWidth, $('wrap').offsetWidth, [...b.children].map(e => e.textContent).join(), S.settings.showSearch].join('|');
  let redo = false; if (sig + !!editing !== barW) {
    barW = sig + !!editing; redo = true; top.classList.remove('slim'); let split = !b.hidden && S.settings.barPlace === 'row';
    if (!b.hidden && !split) split = [...top.children].filter(e => !e.hidden).reduce((n, e) => n + (e.id === 'search' ? 250 : e === b ? [...b.children].reduce((k, x) => k + x.offsetWidth + 8, 0) : e.offsetWidth) + 24, 0) > top.clientWidth;
    top.classList.toggle('split', split);
  }
  // The order of clock, date, weather, bar and search. On a line of its own the bar always comes last.
  const split = top.classList.contains('split'); S.settings.head.forEach((p, i) => { const e = document.querySelector(`#top>[data-part="${p}"]`), o = String(i + (p === 'bar' && split ? 20 : 0)); if (e && e.style.order !== o) e.style.order = o; });
  // More than two lines of pills would push the page away: then the bar becomes one line that slides sideways.
  if (redo && !b.hidden && !editing && b.offsetHeight > 108) top.classList.add('slim');
  if (split !== was || (redo && !editing && top.offsetHeight + 40 !== topWas)) measure();
}
// Status dot for local services.
function mark(el, up) {
  el.querySelector('.dot')?.remove();
  if (up !== undefined) el.querySelector('.ico').after(h('span', { class: 'dot ' + (up ? 'up' : 'down'), role: 'img', 'aria-label': t(up ? 'up' : 'down'), title: t(up ? 'up' : 'down') }));
}
const scan = list => checkStatus(list, id => { const e = cache.get(id)?.el, it = byId(id); if (e && it) mark(e, statusOf(it)); });
// Tiles glide to their new place, new ones pop in, edited ones give a short pulse and deleted ones shrink away.
const EASE = 'cubic-bezier(.2,.8,.2,1)';
function flip(box, change, what = '.tile[data-id]') {
  if (calm.matches) return change();
  const list = () => [...box.querySelectorAll(what)];
  const was = new Map(list().map(e => [e.dataset.id, { e, r: e.getBoundingClientRect() }]));
  change();
  const now = list(), hold = lively() && [...was.keys()].some(id => id !== heldId && !byId(id, live())) ? 150 : 0; let fresh = 0; // the others wait a moment, so you see it go
  for (const e of now) e.glide?.cancel(); // measure resting places, not tiles that are still moving
  const to = now.map(e => e.getBoundingClientRect()), many = now.filter(e => !was.has(e.dataset.id)).length;
  now.forEach((e, i) => {
    const a = was.get(e.dataset.id); was.delete(e.dataset.id);
    if (e.dataset.id === heldId) return;
    if (!a && many < 13 && lively()) { const wait = Math.min(fresh++ * 40, 400); fadeIn(e, wait); e.glide = spring(e, wait); return; }
    if (!a) { e.glide = e.animate([{ transform: 'scale(.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, delay: Math.min(fresh++ * 24, 300), easing: EASE, fill: 'backwards' }); return; }
    const dx = a.r.left - to[i].left, dy = a.r.top - to[i].top;
    if (Math.abs(dx) > .5 || Math.abs(dy) > .5) e.glide = e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: hold ? 340 : 260, delay: hold, easing: EASE, fill: 'backwards' });
    if (a.e !== e && a.e.face !== e.face && e.face) pulse(e);
    else if (what[1] === 't' && (Math.abs(a.r.width - to[i].width) > 4 || Math.abs(a.r.height - to[i].height) > 4)) e.querySelector('.ico')?.animate([{ transform: `scale(${a.r.width > to[i].width ? 1.08 : .9})`, opacity: .55 }, { transform: 'none', opacity: 1 }], { duration: 280, easing: EASE });
  });
  let lost = 0; for (const [id, { e, r }] of was) {
    if (byId(id, live()) || e.isConnected || id === heldId || e.classList.contains('hd')) continue;
    const c = e.cloneNode(true); Object.assign(c.style, { position: 'fixed', left: r.left + 'px', top: r.top + 'px', pointerEvents: 'none' }); c.inert = true; delete c.dataset.id;
    const g = h('div', { class: (what[1] === 'p' ? 'zone' : 'grid') + ' leaving', 'aria-hidden': 'true' }, c); document.body.append(g);
    if (lively()) { const f = c.querySelector('.ico'), q = f?.getBoundingClientRect() || r; vanish(c, q.width ? q : r, () => g.remove(), Math.min(lost++ * 55, 440)); continue; }
    c.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.8)', opacity: 0 }], { duration: 170, easing: EASE, fill: 'forwards' }).finished.finally(() => g.remove());
  }
}
const pulse = e => { if (!calm.matches) e.querySelector('.ico').animate([{ transform: 'scale(.86)' }, { transform: 'scale(1.07)', offset: .55 }, { transform: 'none' }], { duration: 360, easing: 'ease-out' }); };

// ---------- Grid ----------
// Tiles are laid out in order, like text; what does not fit goes to the next page. Sizes in columns × rows:
const DIM = { w: [2, 1], b: [3, 1], l: [2, 2], x: [4, 2] }, SMALLER = { x: 'l', l: 'w', b: 'w' }, dim = z => DIM[z] || [1, 1];
const canSize = it => it.type === 'ha' || it.type === 'card' || it.type === 'wall' ? ['w', 'b', 'l', 'x'] : it.type === 'folder' ? ['l'] : it.type === 'head' ? ['w', 'b'] : it.type === 'link' ? (serviceOf(it) ? ['w', 'b', 'l', 'x'] : ['w']) : [];
let trial = null; // the size being tried while dragging the corner
function sizeOf(it) {
  if (it.parentId || it.zone) return null;
  let z = trial?.id === it.id ? trial.z : it.auto && awake.get(it.id) === false ? null : it.size || (it.type === 'card' ? 'w' : it.type === 'wall' ? 'x' : null); if (!canSize(it).includes(z)) return null;
  while (z && (dim(z)[0] > fit.cols || dim(z)[1] > fit.rows)) z = SMALLER[z];
  return z || null;
}
// "Grow when active": small while nothing happens, its full size as soon as something does. Stays large for a minute, so it does not flicker between two downloads.
const awake = new Map(), since = new Map(); let known; try { known = JSON.parse(localStorage.getItem('awake') || '{}'); } catch { known = {}; }
function lookAwake() {
  if (drag || trial) return false; let hit = false;
  for (const it of S.items) {
    if (!it.auto || !it.size || it.deletedAt || it.parentId || it.zone) continue;
    const l = it.type === 'link' && serviceOf(it), d = l && liveOf(l), on = it.type === 'ha' ? haActive(it) : d ? !d.error && !!d.big : null; if (on) since.set(it.id, Date.now());
    const now = on === null ? known[it.id] ?? false : on || Date.now() - (since.get(it.id) || 0) < 60000;
    if (awake.get(it.id) !== now) { awake.set(it.id, now); hit = true; } if (on !== null) known[it.id] = now;
  }
  if (hit) try { localStorage.setItem('awake', JSON.stringify(Object.fromEntries([...awake]))); } catch {}
  return hit;
}
// Headings get a low row of their own; everything after a heading comes under it.
const HEAD = 46;
// Every page keeps what is on it: `pg` is the page an element belongs to. What does not fit gets a page of its own right behind it.
const fixed = () => S.settings.keepPages && !fit.free;
function pack(items) {
  if (fit.free) { const now = items.map(it => ({ it, free: true })), p = [now]; now.kinds = []; return p; }
  // A page with headings is filled as far as the screen goes, so every heading does not start a page of its own.
  const { cols, ch, avail } = fit, rows = items.some(i => i.type === 'head') ? Math.max(fit.rows, Math.floor(avail / ch)) : fit.rows, pages = []; let used, kinds, r, c, now;
  const close = () => { const left = now && seek(1, 1); if (now) now.spare = left && `${left[0] + 1} / ${left[1] + 1}`; }, fresh = () => { close(); used = []; kinds = []; r = c = 0; now = []; now.kinds = kinds; now.pg = own; pages.push(now); }; let own;
  const fits = (n, k) => { let a = 0, b = 0; for (let i = 0; i <= n; i++) (kinds[i] ?? (i === n ? k : 't')) === 'h' ? b++ : a++; return a <= rows && a * ch + b * HEAD <= avail; };
  const cell = (y, x) => used[y]?.[x], take = (y, x, w, k, kind) => { for (let i = y; i < y + k; i++) { used[i] ??= []; for (let z = 0; z <= i; z++) kinds[z] ??= 't'; kinds[i] = kind; for (let j = x; j < x + w; j++) used[i][j] = true; } };
  const free = (y, x, w, k) => { if (x + w > cols || !fits(y + k - 1, 't')) return false; for (let i = y; i < y + k; i++) { if (kinds[i] === 'h') return false; for (let j = x; j < x + w; j++) if (cell(i, j)) return false; } return true; };
  const seek = (w, k) => { for (let y = r; y < kinds.length + 1; y++) for (let x = y === r ? c : 0; x < cols; x++) if (free(y, x, w, k)) return [y, x]; return null; };
  fresh();
  for (const [n, it] of items.entries()) {
    if (fixed() && it.pg != null && it.pg !== own) { own = it.pg; if (now.length) fresh(); else now.pg = own; }
    if (it.type === 'head') {
      const w = Math.min(cols, dim(sizeOf(it))[0] > 1 ? dim(sizeOf(it))[0] : cols);
      if (!(kinds[r] === 'h' && c + w <= cols && !cell(r, c))) { let y = used.length; const next = items.slice(n + 1).find(i => i.type !== 'head'), need = next ? dim(sizeOf(next))[1] : 0, tall = kinds.filter(k => k === 't').length; if (y && !(tall + need <= rows && (tall + need) * ch + (y - tall + 1) * HEAD <= avail)) { fresh(); y = 0; } r = y; c = 0; }
      take(r, c, w, 1, 'h'); now.push({ it, area: `${r + 1} / ${c + 1} / span 1 / span ${w}` }); c += w; continue;
    }
    const z = sizeOf(it), [w, k] = dim(z); let at = seek(w, k); if (!at) { fresh(); at = [0, 0]; }
    [r, c] = at; take(r, c, w, k, 't');
    now.push({ it, area: `${r + 1} / ${c + 1} / span ${k} / span ${w}` });
  }
  close();
  // While something is dragged there is one empty page at the end to drop it on.
  if (drag && fixed() && !folderView && now.length && !(now.length === 1 && now[0].it.id === drag.id)) { own = (own ?? 0) + 1; fresh(); close(); now.extra = true; }
  return pages;
}
const seen = items => editing || drag ? items : items.filter(i => !isHidden(i)); // hidden by a rule: only visible while editing
const layout = (items = live()) => pack(seen(childrenOf(null, items)));
const placed = ({ it, area, free }) => {
  const e = tile(it); e.style.gridArea = area || ''; e.classList.toggle('ghosty', !!editing && isHidden(it));
  if (free) { const p = spotOf(it); if (it.type === 'head') e.style.setProperty('--hw', dim(sizeOf(it))[0] > 1 ? dim(sizeOf(it))[0] : 4); Object.assign(e.style, { left: p.x + 'px', top: p.y + 'px', zIndex: p.z || '' }); } else if (e.style.left) e.style.left = e.style.top = e.style.zIndex = '';
  return e;
};
// Free placing: positions are kept in pixels of the screen they were made on and grow or shrink along with other screens.
let spots = new Map();
const sizeIn = it => { const z = sizeOf(it), d = dim(z); return it.type === 'head' ? [(d[0] > 1 ? d[0] : 4) * fit.cw, 40] : [d[0] * fit.cw, d[1] * fit.ch]; };
const spotOf = it => { const p = it.pos || spots.get(it.id) || { x: 0, y: 0 }, k = fit.k; return { x: Math.round(clamp(p.x * k, 0, Math.max(0, fit.w - 40))), y: Math.round(clamp(p.y * k, 0, Math.max(0, fit.h - 40))), z: p.z }; };
function findSpots() {
  let lost = 0;   spots = new Map(); if (!fit.free) return; const all = childrenOf(null, live()), taken = all.filter(i => i.pos).map(i => { const p = spotOf(i), [w, k] = sizeIn(i); return [p.x, p.y, w, k]; });
  for (const it of all) { if (it.pos) continue; const [w, k] = sizeIn(it); let hit = null; for (let y = 0; !hit && y + k <= Math.max(fit.h, k); y += fit.ch / 2) for (let x = 0; x + w <= Math.max(fit.w, w); x += fit.cw / 2) if (!taken.some(b => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + k > b[1])) { hit = [x, y]; break; } hit ||= [Math.max(0, fit.w - w - 26 * lost++), Math.max(0, fit.h - k)]; taken.push([...hit, w, k]); spots.set(it.id, { x: Math.round(hit[0] / fit.k), y: Math.round(hit[1] / fit.k) }); }
}
const pgOf = (n, items = live()) => layout(items)[n]?.pg;
// Writes down which page everything is on. Pages are only split on a screen that is at least as large as the one they were made on.
const nearFull = () => innerWidth >= screen.availWidth * .88 && innerHeight >= screen.availHeight * .7, owner = () => nearFull() && fit.cols * fit.rows >= (room().cap || 0);
const shifty = i => i.auto || i.opt?.rules?.some(r => r.hide); // changes size or comes and goes by itself
function paged(all, page) { // all: the elements of one space, in order. Gives [element, page] for each of them.
  const p = page || pack(all), out = []; let n = -1, loose = false;
  for (let k = 0; k < p.length; k++) {
    const now = p[k], over = k > 0 && now.pg != null && now.pg === p[k - 1].pg;
    if (over && loose) { now.forEach(x => out.push([x.it, n])); continue; } // it may shrink again, so leave it
    const next = p[k + 1]; if (over && next && next.pg !== now.pg && !next.extra) { const both = [...next, ...now].map(x => ({ ...x.it, pg: undefined })); if (pack(both).filter(x => !x.extra).length === 1) { p[k + 1] = Object.assign([...next, ...now], { pg: next.pg }); continue; } }
    n++; loose = now.some(x => shifty(x.it)); now.forEach(x => out.push([x.it, n]));
  }
  return out;
}
// Before a change: everything that has no page yet gets the one it is on.
function stamp(items) {
  if (!fixed()) return items; const all = childrenOf(null, items), last = Math.max(0, ...all.map(i => i.pg ?? 0)), none = all.every(i => i.pg == null);
  if (none && owner()) paged(all).forEach(([i, n]) => { i.pg = n; }); else for (const i of all) i.pg ??= last;
  return items;
}
// After a change: keeps the page numbers tidy. Runs by itself and changes nothing you can see.
let silent = 0, keepT = 0, pressed = false; for (const [k, v] of [['pointerdown', true], ['pointerup', false], ['pointercancel', false], ['touchstart', true], ['touchend', false], ['touchcancel', false]]) addEventListener(k, () => { pressed = v; }, { capture: true, passive: true });
function keepPages() {
  clearTimeout(keepT); keepT = setTimeout(async () => {
    if (swipe || pressed || folderView || document.querySelector('.menu,dialog[open]')) return keepPages(); // not under your finger
    if (drag || trial || editing || document.hidden || !fixed() || !owner() || S.settings.minimal) return;
    const all = childrenOf(null), none = all.every(i => i.pg == null), p = pack(all); if (none && p.length < 2) return;
    const to = new Map(paged(all, p).map(([i, n], k) => [i.id, [n, k]])), space = S.space, cap = fit.cols * fit.rows;
    if (all.some(i => i.pg !== to.get(i.id)[0])) { silent++; await mutateItems(l => { const now = Date.now(); for (const i of childrenOf(null, l, space)) { const x = to.get(i.id); if (x && i.pg !== x[0]) Object.assign(i, { pg: x[0], order: x[1], updatedAt: now }); else if (x) i.order = x[1]; } }); }
    if (space === S.space && cap > (room().cap || 0)) { silent++; await setRoom({ cap }); }
  }, 2500); // in a quiet moment
}
const pageOf = (id, p = layout()) => p.findIndex(x => x.some(y => y.it.id === id));
setHere(() => { if (!fixed() || !fit.cols) return undefined; const p = layout(); return p.length > 1 || p[0]?.pg != null ? p[page]?.spare ? p[page].pg : undefined : undefined; });
// Puts the dragged item last on a page, without pushing it over the edge.
function toPageEnd(id, n) {
  const rest = pack(childrenOf(null, work).filter(i => i.id !== id)), pg = rest[Math.min(n, rest.length - 1)]?.pg; let at = rest.slice(0, n + 1).reduce((k, p) => k + p.length, 0);
  const from = rest.slice(0, n).reduce((k, p) => k + p.length, 0); // on a full page the last one makes room
  do moveTo(work, id, null, at, undefined, fixed() ? pg : undefined); while (pageOf(id) > n && at-- > (fixed() ? from : 0));
}
let topWas = 0; const footRoom = () => zoneItems('foot').length && !S.settings.minimal ? 52 : 0;
function measure() {
  const s = S.settings, rm = room(), roomW = innerWidth - 48;
  const minTop = editing && topWas ? topWas : $('top').offsetHeight ? $('top').offsetHeight + 40 : 0, H = innerHeight - minTop - 140 - footRoom();
  const want = rm.free ? Math.min(roomW / (rm.w || roomW), H / (rm.h || H)) : 1, free = !!rm.free && !s.minimal && want > .62, k = free ? Math.min(1.6, want) : 1;
  const size = Math.round(s.iconSize * k), gap = Math.round(s.gap * k), w = size + gap, hgt = size + (s.showNames ? 30 : 0) + Math.round(gap * 0.6);
  const r = root.style;
  r.setProperty('--size', size + 'px'); root.dataset.shape = s.shape; r.setProperty('--inset', gap / 2 + 'px');
  r.setProperty('--cw', w + 'px'); r.setProperty('--ch', hgt + 'px');
  document.body.classList.toggle('freed', s.freeDrag);  document.body.classList.toggle('nonames', !s.showNames); document.body.classList.toggle('minimal', s.minimal);
  // Folders: the opened window is always solid enough to read the names on it.
  const col = { glass: '#ffffff', light: '#ffffff', dark: '#0b0d17', color: s.folderColor }[s.folderStyle], least = { glass: 0, light: 56, dark: 54, color: 60 }[s.folderStyle];
  root.dataset.folder = s.folderStyle; r.setProperty('--fcol', col); r.setProperty('--ffill', s.folderFill + '%'); r.setProperty('--fblur', s.folderBlur + 'px');
  r.setProperty('--fopen', (s.folderStyle === 'glass' ? s.folderFill * 0.5 : least + (100 - least) * s.folderFill / 125) + '%'); r.setProperty('--fink', s.folderStyle === 'light' ? '#1d1a2b' : s.folderStyle === 'color' ? inkOn(s.folderColor) : '#ffffff');
  const cols = clamp(Math.floor((free ? roomW : innerWidth - 32) / w), 1, free ? 99 : s.columns); r.setProperty('--cols', cols);
  // The edit mode shows extra places to drop things; they must not push elements to another page.
  if (!editing || !topWas) topWas = $('top').offsetHeight ? $('top').offsetHeight + 40 : 0; const avail = innerHeight - topWas - 104 - footRoom();
  fit = { ch: hgt, cw: w, size, gap, cols, rows: clamp(Math.floor(avail / hgt), 1, free ? 99 : s.rows), avail: Math.max(avail, hgt), free, k, w: roomW, h: Math.max(200, avail - 36) };
  r.setProperty('--rows', fit.rows); grid.style.width = free ? roomW + 'px' : ''; $('wrap').classList.toggle('free', free);
  applyStyle();
}
// The style of the page: a ready-made one, or the user's own with changes on top.
let styleSig = '';
function applyStyle() {
  const id = room().style || S.settings.style, own = styleOf(id), base = own ? own.base : id.startsWith('own-') ? 'glass' : id, look = { ...own?.look, ...(!room().style && S.settings.base) }, sig = JSON.stringify([base, look, eco(), S.settings.frost]); if (sig === styleSig) return; styleSig = sig;
  root.dataset.style = base; root.classList.toggle('eco', eco()); root.classList.toggle('frost', S.settings.frost); const st = root.style;
  for (const p of ['--e-bg', '--e-line', '--e-ink', '--e-lw', '--e-r', '--e-sh', '--fs', '--s-o']) st.removeProperty(p); for (const c of ['own-bg', 'own-ink', 'own-line', 'own-r', 'own-sh']) root.classList.remove('s-' + c);
  const probe = document.createElement('i'); wear(probe, look); for (const p of ['--e-bg', '--e-line', '--e-ink', '--e-lw', '--e-r', '--e-sh', '--fs']) { const v = probe.style.getPropertyValue(p); if (v) st.setProperty(p, v); } for (const c of probe.classList) root.classList.add('s-' + c); if (look.o != null) st.setProperty('--s-o', look.o / 100);
}
// Economy mode belongs to this computer, not to the account.
export const eco = () => { try { return localStorage.getItem('eco') === '1'; } catch { return false; } };
export const setEco = on => { try { localStorage.setItem('eco', on ? '1' : '0'); } catch {} applyStyle(); };
addEventListener('tilody:eco', e => setEco(e.detail));
const addTile = () => h('button', { type: 'button', class: 'tile plus', title: t('add'), onclick: () => editDialog() }, h('span', { class: 'ico ghosted' }, svg('plus')), h('span', { class: 'name' }, t('addShort')));
// First time: tap a few well-known sites and done.
const STARTERS = [['YouTube', 'https://www.youtube.com/', 'youtube'], ['Gmail', 'https://mail.google.com/', 'gmail'], ['Maps', 'https://www.google.com/maps', 'google-maps'], ['WhatsApp', 'https://web.whatsapp.com/', 'whatsapp'], ['Spotify', 'https://open.spotify.com/', 'spotify'], ['Netflix', 'https://www.netflix.com/', 'netflix'],
  ['ChatGPT', 'https://chatgpt.com/', 'chatgpt'], ['Wikipedia', 'https://www.wikipedia.org/', 'wikipedia'], ['Reddit', 'https://www.reddit.com/', 'reddit'], ['LinkedIn', 'https://www.linkedin.com/', 'linkedin'], ['Amazon', 'https://www.amazon.com/', 'amazon'], ['GitHub', 'https://github.com/', 'github']];
const picked = new Set(); let welcomeEl = null, welcomeLang = '';
function welcome() {
  if (welcomeEl && welcomeLang === lang()) return welcomeEl;
  welcomeLang = lang();
  const go = h('button', { type: 'button', class: 'btn main', disabled: !picked.size, onclick: async () => {
    go.disabled = true; const now = Date.now(), add = [];
    for (const [title, url, file] of STARTERS.filter(x => picked.has(x[2]))) {
      let icon; try { icon = await toIcon({ ...await makeIcon(await (await fetch(chrome.runtime.getURL(`starters/${file}.webp`))).blob()), source: 'dashboard' }); } catch { icon = letterIcon(title); }
      add.push({ id: uid(), type: 'link', title, url, icon, parentId: null, space: S.space, order: add.length, updatedAt: now, deletedAt: null });
    }
    picked.clear(); welcomeEl = null; await mutateItems(l => [...l, ...add]);
  } });
  const label = () => { go.textContent = picked.size ? t('startWith', { n: picked.size }) : t('addShort'); go.disabled = !picked.size; }; label();
  return welcomeEl = h('div', { class: 'welcome' }, h('h1', {}, t('hello')), h('p', {}, t('helloHint')),
    h('div', { class: 'starters' }, STARTERS.map(([title, , file]) => h('button', { type: 'button', 'aria-pressed': String(picked.has(file)), onclick: e => { picked.has(file) ? picked.delete(file) : picked.add(file); e.currentTarget.setAttribute('aria-pressed', String(picked.has(file))); label(); } },
      h('span', { class: 'ico' }, h('img', { alt: '', src: `starters/${file}.webp`, style: { '--pad': '18%' } })), title))),
    h('div', { class: 'row' }, go, h('button', { type: 'button', class: 'btn own', onclick: () => editDialog() }, t('ownAddress'))));
}
// A little above the middle when there is room; on a full screen just below the spaces and buttons.
// With very many pages only the dots around the current one are shown.
const dotsAround = n => { const max = Math.max(5, Math.min(21, Math.floor(innerWidth / 28))), from = clamp(page - Math.floor(max / 2), 0, Math.max(0, n - max)); return Array.from({ length: Math.min(n, max) }, (_, i) => from + i); };
let sat = '';
function settle(high) {
  if (S.settings.minimal) { sat = ''; $('wrap').style.padding = ''; return; }
  const rest = (innerHeight - topWas - high) / 2, sig = rest < 66 ? `${Math.round(2 * (66 - rest))}px 0 0` : `0 0 ${Math.round(Math.min(rest - 66, innerHeight * .03))}px`; if (sig === sat) return; sat = sig; $('wrap').style.padding = sig;
}
function renderGrid(animate) {
  renderSpaces(); renderBars(animate); ownCss(); findSpots();
  const items = seen(childrenOf(null, live())), all = pack(items), pages = all.length;
  page = clamp(page, 0, pages - 1);
  const show = all[page].map(x => x.it), els = all[page].map(placed);
  if (!items.length) {
    grid.className = 'grid empty';
    grid.style.gridTemplateRows = grid.style.height = ''; grid.replaceChildren(S.items.some(i => !i.deletedAt) ? h('div', { class: 'welcome small' }, h('h1', {}, t('emptySpace')), h('p', {}, t('emptySpaceHint')), h('button', { type: 'button', class: 'btn main', onclick: () => editDialog() }, t('add'))) : welcome());
    $('dots').replaceChildren(); return;
  }
  grid.className = 'grid' + (fit.free ? ' free' : '');
  const kinds = all[page].kinds, low = kinds.includes('h'); grid.style.gridTemplateRows = low ? kinds.map(k => (k === 'h' ? HEAD : fit.ch) + 'px').join(' ') : ''; const high = all.some(p => p.kinds.includes('h')) ? Math.max(...all.map(p => p.kinds.reduce((n, k) => n + (k === 'h' ? HEAD : fit.ch), 0))) : 0; grid.style.height = fit.free ? fit.h + 'px' : high ? Math.max(fit.rows * fit.ch, high) + 'px' : '';
  if ((fixed() || page === pages - 1) && all[page].spare && !fit.free && !drag && !selecting) { const a = addTile(); a.style.gridArea = all[page].spare; els.push(a); }
  for (const e of els) e.classList.toggle('sel', sel.has(e.dataset.id));
  const put = () => { const have = [...grid.children]; if (have.length !== els.length || have.some((e, i) => e !== els[i])) grid.replaceChildren(...els); };
  const f = document.activeElement, fk = f?.dataset?.k, fid = fk && f.closest('.tile')?.dataset.id; animate ? flip(grid, put) : put();
  if (fk && !f.isConnected) cache.get(fid)?.el.querySelector(`[data-k="${fk}"]`)?.focus();
  if (f?.isConnected && f !== document.activeElement && grid.contains(f)) f.focus();
  $('dots').replaceChildren(...(pages > 1 ? dotsAround(pages).map(i => h('button', { type: 'button', 'aria-label': t('page', { n: i + 1 }), 'aria-current': i === page ? 'page' : null, onclick: () => goPage(i) })) : []));
  settle(fit.free ? fit.h + 36 : Math.max(fit.rows * fit.ch, high));
  if (!drag) scan(show); keepPages();
  for (const id of cache.keys()) if (!byId(id, live())) cache.delete(id);
  editing?.after();
}
// Both pages slide together, like on a phone.
const pageCount = () => layout().length;
const travel = () => Math.min(innerWidth, $('wrap').offsetWidth + 200);
function copyOf(els) {
  const c = h('div', { class: 'grid copy', 'aria-hidden': 'true', inert: true }, els.map(e => e.cloneNode(true)));
  c.style.top = grid.offsetTop + 'px'; $('wrap').append(c); return c;
}
function goPage(i, dx = 0) {
  const to = clamp(i, 0, pageCount() - 1);
  if (to === page) return false;
  const dir = Math.sign(to - page), move = !calm.matches, out = move && copyOf([...grid.children]);
  page = to; renderGrid(); setTimeout(warm, 60);
  if (move) {
    const W = travel() * dir, o = { duration: 340, easing: 'cubic-bezier(.22,.8,.24,1)' };
    grid.animate([{ transform: `translateX(${W + dx}px)` }, { transform: 'none' }], o);
    out.animate([{ transform: `translateX(${dx}px)` }, { transform: `translateX(${-W}px)` }], o).finished.finally(() => out.remove());
  }
  return true;
}
// Prepares the neighbouring pages, so a swipe shows icons right away.
function warm() { if (fit.free) return; const all = layout(S.items); for (const p of [page - 1, page + 1]) all[p]?.forEach(x => tile(x.it)); }

// ---------- Order ----------
function moveTo(items, id, parentId, index, zone, pg) { // pg: the page it goes to; otherwise that of its neighbours, and on an edge the page you are looking at
  const it = byId(id, items); if (parentId === null) it.space = S.space;
  const sib = (zone ? zoneItems(zone, items) : childrenOf(parentId, items)).filter(i => i.id !== id);
  it.parentId = parentId; if (zone) it.zone = zone; else delete it.zone; index = clamp(index, 0, sib.length);
  if (parentId || zone) delete it.pg; else if (fixed()) { const near = [sib[index - 1]?.pg, sib[index]?.pg], seen = near[0] !== near[1] ? pgOf(page, items) : near[0]; it.pg = pg ?? (near.includes(seen) ? seen : near[0] ?? near[1]); if (it.pg == null) delete it.pg; }
  sib.splice(index, 0, it); sib.forEach((x, i) => { x.order = i; });
}
let undoLast = null;
async function undo() { const f = undoLast; undoLast = null; if (f) { await f(); return true; } }
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
// Every move can be taken back: from the message, or with Ctrl+Z.
function remember(next) {
  const was = new Map(S.items.map(i => [i.id, [i.order, i.parentId ?? null, i.space ?? null, i.deletedAt ?? null, i.zone, i.pos, i.pg]])), made = next.filter(i => !was.has(i.id)).map(i => i.id);
  undoLast = () => mutateItems(items => {
    const now = Date.now();
    for (const i of items) {
      if (made.includes(i.id)) { Object.assign(i, { deletedAt: now, updatedAt: now }); continue; }
      const o = was.get(i.id); if (!o || (i.order === o[0] && (i.parentId ?? null) === o[1] && (i.space ?? null) === o[2] && (i.deletedAt ?? null) === o[3] && i.zone === o[4] && same(i.pos, o[5]) && i.pg === o[6])) continue;
      if (i.type !== 'space') Object.assign(i, { order: o[0], parentId: o[1], space: o[2], deletedAt: o[3], zone: o[4], pos: o[5], pg: o[6], updatedAt: now });
    }
  });
}
async function commit(next) {
  remember(next);
  await mutateItems(items => {
    const now = Date.now();
    for (const w of next) {
      const c = items.find(i => i.id === w.id);
      if (!c) items.push(w);
      else if (!c.deletedAt && (c.order !== w.order || (c.parentId ?? null) !== (w.parentId ?? null) || (c.space ?? null) !== (w.space ?? null) || c.zone !== w.zone || c.pg !== w.pg || !same(c.pos, w.pos))) Object.assign(c, { order: w.order, parentId: w.parentId, space: w.space ?? null, zone: w.zone, pos: w.pos, pg: w.pg, updatedAt: now });
    }
    tidy(items, next);
  });
}
// A folder that something was taken from and that has one or no items left, disappears.
function tidy(items, next) {
  const now = Date.now();
  for (const f of items.filter(i => i.type === 'folder' && !i.deletedAt)) {
    if (!next.touched?.has(f.id)) continue;
    const kids = childrenOf(f.id, items);
    if (kids.length > 1) continue;
    kids.forEach(k => Object.assign(k, { parentId: null, space: f.space ?? null, order: f.order, updatedAt: now }));
    Object.assign(f, { deletedAt: now, updatedAt: now });
  }
}
const clone = () => { const c = structuredClone(S.items); c.touched = new Set(); return stamp(c); };
async function place(id, parentId) { // from the menu
  const n = clone(), from = byId(id, n).parentId; if (from) n.touched.add(from);
  moveTo(n, id, parentId, 1e6); await commit(n);
}
async function toNewFolder(id) {
  const n = clone(), it = byId(id, n), fid = uid(), now = Date.now(); if (it.parentId) n.touched.add(it.parentId);
  const at = it.parentId ? 1e6 : childrenOf(null, n).indexOf(it);
  n.push({ id: fid, type: 'folder', title: t('newFolder'), parentId: null, space: S.space, order: 1e6, updatedAt: now, deletedAt: null });
  moveTo(n, id, fid, 0); moveTo(n, fid, null, at); await commit(n); openFolder(fid, true);
}

// ---------- Dragging ----------
// Outside the edit mode everything stays where it is.
const loose = () => !!editing || selecting || S.settings.freeDrag || !!folderView;
let hinted = 0;
function locked() { if (Date.now() - hinted < 15000) return; hinted = Date.now(); toast(t('locked'), t('editPage'), () => startEdit(), 5000); }
function armDrag(e, el, id) {
  if (e.pointerType === 'touch') return armTouch(e, el, id);
  if (e.button !== 0) return;
  const x = e.clientX, y = e.clientY;
  const mv = ev => { if (Math.hypot(ev.clientX - x, ev.clientY - y) > 6) { off(); if (!loose()) { el.dataset.moved = '1'; setTimeout(() => delete el.dataset.moved, 400); return locked(); } startDrag(ev, el, id); } };
  const off = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', off); };
  addEventListener('pointermove', mv); addEventListener('pointerup', off);
}
// Touch: holding lifts the icon. Letting go without moving opens the menu.
function armTouch(e, el, id) {
  if (!e.isPrimary || drag) return;
  const x = e.clientX, y = e.clientY;
  const off = () => { clearTimeout(timer); removeEventListener('pointermove', mv); removeEventListener('pointerup', off); removeEventListener('pointercancel', off); };
  const mv = ev => { if (Math.hypot(ev.clientX - x, ev.clientY - y) > 10) off(); };
  const timer = setTimeout(() => {
    off(); if (!el.isConnected || drag) return;
    try { el.releasePointerCapture(e.pointerId); } catch {}
    swipe = null; if (!loose()) { if (el.dataset.held) return; el.dataset.moved = '1'; setTimeout(() => delete el.dataset.moved, 700); return tileMenu({ clientX: x, clientY: y }, el, id); } startDrag(e, el, id); drag.touch = { x, y, still: true };
  }, 420);
  addEventListener('pointermove', mv); addEventListener('pointerup', off); addEventListener('pointercancel', off);
}
const faceOf = el => el.classList.contains('pill') || el.classList.contains('hd') ? el : el.querySelector('.ico') || el;
function startDrag(e, el, id) {
  landing?.();
  work = clone();
  const it = byId(id, work), ico = faceOf(el), r = ico.getBoundingClientRect(), ghost = ico.cloneNode(true);
  // cloneNode keeps pictures that are already loaded
  if (sizeOf(it) || ico === el) Object.assign(ghost.style, { width: ico.offsetWidth + 'px', height: ico.offsetHeight + 'px', borderRadius: getComputedStyle(ico).borderRadius, cornerShape: 'round' });
  const wrap = h('div', { class: 'dragghost', popover: 'manual' }, ghost);
  document.body.append(wrap); wrap.showPopover();
  drag = { id, el, wrap, into: null, timer: 0, edge: 0, over: null, want: null, folder: it.type === 'folder', size: sizeOf(it), many: selecting && sel.has(id) ? [...sel].filter(x => x !== id) : [], from: it.parentId, solo: !['link', 'ha', 'folder'].includes(it.type), fixed: ['head', 'wall'].includes(it.type), slow: 0, n: 0, x: e.clientX, y: e.clientY, at: e.timeStamp, tilt: 0 };
  if (it.parentId) work.touched.add(it.parentId);
  if (drag.many.length) wrap.append(h('span', { class: 'bubble' }, String(drag.many.length + 1)));
  if (editing && !drag.many.length && sel.size > 1 && sel.has(id)) drag.many = [...sel].filter(x => x !== id);
  closePeek(); heldId = id; document.body.classList.add('dragging'); el.classList.add('held'); el.dataset.moved = '1';
  // The icon comes off the page from where it is, instead of jumping to the pointer.
  if (!calm.matches) ghost.animate([{ transform: place3(r.left + r.width / 2 - e.clientX, r.top + r.height / 2 - e.clientY, 1) }, {}], { duration: 200, easing: EASE });
  addEventListener('pointermove', onDrag); addEventListener('pointerup', dropDrag); addEventListener('pointercancel', cancelDrag); addEventListener('keydown', escDrag, true); addEventListener('blur', cancelDrag);
  renderGrid(); onDrag(e); if (!eco() && !calm.matches) pace(performance.now(), drag);
}
// Counts slow frames while something is dragged, and offers the economy mode once.
function pace(was, d) { requestAnimationFrame(now => { if (drag !== d) { if (d.n > 40 && d.slow / d.n > .4 && !localStorage.getItem('ecoAsked')) { localStorage.setItem('ecoAsked', '1'); toast(t('ecoOffer'), t('ecoOn'), () => setEco(true), 12000); } return; } d.n++; if (now - was > 40) d.slow++; pace(now, d); }); }
const place3 = (dx, dy, scale) => `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(${scale})`;
// Where is the pointer? Uses the layout, never the moving tiles, so an animation can't change the answer.
function cellAt(box, x, y) {
  const p = box.offsetParent, r = p.getBoundingClientRect(), gap = fit.gap, tiles = [...box.querySelectorAll('.tile[data-id]')];
  const px = x - r.left + p.scrollLeft, py = y - r.top + p.scrollTop;
  for (const el of tiles) {
    const l = el.offsetLeft, top = el.offsetTop, w = el.offsetWidth, tall = el.classList.contains('hd') ? HEAD / fit.ch : el.classList.contains('l') ? 2 : 1;
    if (px >= l && px < l + w && py >= top - 12 && py < top + fit.ch * tall - 12) return { el, id: el.dataset.id, rx: (px - l - gap / 2) / (w - gap) };
  }
  const last = tiles.at(-1), inBox = px >= box.offsetLeft && px < box.offsetLeft + box.offsetWidth;
  return last && inBox && (py >= last.offsetTop + fit.ch - 12 ? py < box.offsetTop + box.offsetHeight : py >= last.offsetTop - 12 && px > last.offsetLeft) ? { end: true } : null;
}
const setInto = (id) => {
  if (drag.into === id) return;
  document.querySelectorAll('.tile.into').forEach(x => x.classList.remove('into'));
  drag.into = id; drag.wrap.classList.toggle('small', !!id);
  if (id) grid.querySelector(`.tile[data-id="${CSS.escape(id)}"]`)?.classList.add('into');
};
function clearHover() { clearTimeout(drag.timer); drag.over = drag.want = null; setInto(null); }
function reorder() {
  const w = drag?.want; if (!w) return;
  clearTimeout(drag.timer); drag.want = null; moveTo(work, drag.id, w.parent, w.at);
  folderView ? folderView.draw(true) : renderGrid(true);
}
function onDrag(e) {
  if (!drag) return;
  const { clientX: x, clientY: y } = e;
  if (drag.touch?.still) { if (Math.hypot(x - drag.touch.x, y - drag.touch.y) < 10) return; drag.touch.still = false; }
  const dt = Math.max(1, e.timeStamp - drag.at), vx = (x - drag.x) / dt;
  drag.x = x; drag.y = y; drag.at = e.timeStamp;
  drag.wrap.style.translate = `${x}px ${y}px`;
  if (!calm.matches) { drag.tilt = drag.tilt * .75 + clamp(vx * 7, -9, 9) * .25; drag.wrap.style.rotate = drag.tilt.toFixed(1) + 'deg'; const w = drag.wrap; clearTimeout(drag.tiltT); drag.tiltT = setTimeout(() => { w.style.rotate = '0deg'; }, 70); }
  if (folderView) {
    const r = folderView.getBoundingClientRect();
    if (x < r.left - 16 || x > r.right + 16 || y < r.top - 16 || y > r.bottom + 16) {
      clearHover(); toPageEnd(drag.id, page); folderView.keep = true; folderView.close(); folderView = null; renderGrid(true);
      return;
    }
  } else {
    const side = x < 28 ? -1 : x > innerWidth - 28 ? 1 : 0;
    if (side !== drag.edge) {
      clearTimeout(drag.edgeT); drag.edge = side; const more = side && page + side >= 0 && page + side < pageCount(); document.body.dataset.edge = more ? side : 0;
      if (side) drag.edgeT = setTimeout(function go() { if (drag && goPage(page + side)) { shiftToPage(); drag.edgeT = setTimeout(go, 900); } }, 600);
    }
  }
  const room = document.elementFromPoint(x, y)?.closest?.('.space[data-space]');
  if (room !== drag.room) { drag.room?.classList.remove('into'); drag.room = room; if (room && room.dataset.space !== (S.space || '')) room.classList.add('into'); }
  drag.wrap.classList.toggle('mini', !!room);
  if (room) return clearHover();
  if (!folderView && !drag.fixed) for (const [z, box] of Object.entries(bars)) {
    const b = box.getBoundingClientRect(); if (box.hidden || x < b.left - 10 || x > b.right + 10 || y < b.top - 12 || y > b.bottom + 12) continue;
    clearHover(); const list = zoneItems(z, work).filter(i => i.id !== drag.id); let at = 0; for (const i of list) { const q = cache.get(i.id)?.el; if (!q) continue; const w = box.offsetParent.getBoundingClientRect(), l = w.left + q.offsetLeft, top = w.top + q.offsetTop; if (y > top + q.offsetHeight || (y > top && x > l + q.offsetWidth / 2)) at++; }
    const it = byId(drag.id, work); if (it.zone !== z || zoneItems(z, work).indexOf(it) !== at) { moveTo(work, drag.id, null, at, z); renderGrid(true); } drag.wrap.classList.add('small'); guide(null); return;
  }
  drag.wrap.classList.remove('small');
  if (fit.free && !folderView) return dragFree(x, y, e.altKey);
  const hit = cellAt(folderView ? folderView.querySelector('.foldergrid') : grid, x, y);
  if (!hit || hit.id === drag.id) return clearHover();
  const target = hit.end ? null : byId(hit.id, work); if (!hit.end && !target) return clearHover();
  // On top of an icon: that icon stays where it is, so you can always drop into it.
  if (target && !drag.folder && !drag.solo && !folderView && ['link', 'ha', 'folder'].includes(target.type) && (target.type === 'folder' || !(sizeOf(target) || drag.size)) && hit.rx > .06 && hit.rx < .94) {
    if (drag.over !== hit.id) { clearHover(); drag.over = hit.id; drag.timer = setTimeout(() => setInto(hit.id), target.type === 'folder' ? 60 : 200); }
    return;
  }
  // Between two icons: only make room once the pointer rests there, not while passing by.
  const parent = target ? target.parentId ?? null : folderView ? drag.from : null, sib = childrenOf(parent, work).filter(i => i.id !== drag.id);
  const at = target ? sib.findIndex(i => i.id === hit.id) + (hit.rx > .5 ? 1 : 0) : sib.length;
  if (at === childrenOf(parent, work).findIndex(i => i.id === drag.id)) return clearHover();
  const same = drag.want && drag.want.at === at && drag.want.parent === parent;
  if (same && Math.hypot(x - drag.want.x, y - drag.want.y) < (drag.touch ? 8 : 3)) return;
  if (!same) clearHover();
  clearTimeout(drag.timer); drag.want = { parent, at, x, y }; drag.timer = setTimeout(reorder, folderView || drag.folder ? 90 : 150);
}
// Free placing: follows the pointer and clicks onto the edges and middles of others (hold Alt to switch that off).
let lines = null;
function guide(x, y) { if (x == null && y == null) { lines?.forEach(l => l.remove()); lines = null; return; } lines ||= [h('i', { class: 'guide v' }), h('i', { class: 'guide hz' })].map(l => (grid.append(l), l)); lines[0].hidden = x == null; lines[1].hidden = y == null; if (x != null) lines[0].style.left = x + 'px'; if (y != null) lines[1].style.top = y + 'px'; if (!lines[0].isConnected) grid.append(...lines); }
function dragFree(px, py, raw) {
  const it = byId(drag.id, work), was = it.zone; if (was) { moveTo(work, drag.id, null, 1e6); renderGrid(true); }
  const g = grid.getBoundingClientRect(), [w, k] = sizeIn(it), hh = it.type === 'head' ? k : drag.size && dim(drag.size)[1] > 1 ? fit.ch + fit.size : fit.size; let x = px - g.left - w / 2, y = py - g.top - hh / 2, gx = null, gy = null;
  if (!raw) {
    const xs = [[fit.w / 2, w / 2]], ys = []; for (const o of childrenOf(null, work)) { if (o.id === it.id) continue; const p = spotOf(o), [ow, ok] = sizeIn(o), ih = fit.gap / 2, oh = ok > fit.ch ? fit.ch + fit.size : ok === 40 ? 40 : fit.size; xs.push([p.x + ih, ih], [p.x + ow - ih, w - ih], [p.x + ow / 2, w / 2], [p.x + ow + ih, ih], [p.x - ih, w - ih]); ys.push([p.y, 0], [p.y + oh, hh], [p.y + oh / 2, hh / 2]); }
    const near = (v, l) => { let best = null; for (const [line, off] of l) { const d = line - (v + off); if (Math.abs(d) < 7 && (!best || Math.abs(d) < Math.abs(best[0]))) best = [d, line]; } return best; };
    const a = near(x, xs), b = near(y, ys); if (a) { x += a[0]; gx = a[1]; } if (b) { y += b[0]; gy = b[1]; }
  }
  x = clamp(x, -fit.gap / 2, fit.w - w + fit.gap / 2); y = clamp(y, 0, Math.max(0, fit.h - hh)); guide(gx, gy);
  drag.wrap.style.translate = `${x + w / 2 + g.left}px ${y + hh / 2 + g.top}px`; drag.wrap.style.rotate = '0deg'; drag.spot = { x: Math.round(x / fit.k), y: Math.round(y / fit.k), z: Math.min(60, 1 + Math.max(0, ...childrenOf(null, work).map(i => i.pos?.z || 0))) };
}
function shiftToPage() { toPageEnd(drag.id, page); renderGrid(); document.body.dataset.edge = page + drag.edge >= 0 && page + drag.edge < pageCount() ? drag.edge : 0; }
function endDrag() {
  const d = drag; if (!d) return;
  d.room?.classList.remove('into'); clearTimeout(d.timer); clearTimeout(d.edgeT); clearTimeout(d.tiltT); guide(null); const small = d.into; setInto(null); if (small) d.wrap.classList.add('small');
  delete document.body.dataset.edge; d.wrap.style.rotate = '0deg';
  document.body.classList.remove('dragging'); setTimeout(() => { delete d.el.dataset.moved; const c = cache.get(d.id)?.el; if (c) delete c.dataset.moved; }, 50);
  removeEventListener('pointermove', onDrag); removeEventListener('pointerup', dropDrag); removeEventListener('pointercancel', cancelDrag); removeEventListener('keydown', escDrag, true); removeEventListener('blur', cancelDrag);
  drag = null; return d;
}
// The icon flies from the pointer to its slot, or shrinks into the folder or space it was dropped on.
function land(d, into) {
  const el = cache.get(d.id)?.el, ghost = d.wrap.firstChild; let r = into;
  const done = () => { landing = null; heldId = null; d.wrap.remove(); d.el.classList.remove('held'); el?.classList.remove('held'); cache.get(d.id)?.el.classList.remove('held'); };
  if (!r && el?.isConnected) { el.glide?.cancel(); r = faceOf(el).getBoundingClientRect(); }
  if (calm.matches || !r) return done();
  const a = ghost.animate([{}, { transform: place3(r.left + r.width / 2 - d.x, r.top + r.height / 2 - d.y, into ? .25 : 1), ...(into && { opacity: 0 }) }], { duration: into ? 200 : 240, easing: EASE, fill: 'forwards' });
  landing = () => { a.onfinish = null; done(); }; a.onfinish = done;
}
function cancelDrag() { const d = endDrag(); work = null; folderView ? folderView.draw(true) : 0; renderGrid(true); land(d); }
function escDrag(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelDrag(); } }
// Free positions belong to the screen they were made on.
const keepRoom = async () => { if (!room().w) await setRoom({ w: fit.w, h: fit.h }); };
async function dropDrag() {
  if (drag.touch?.still) { const { el, id, touch } = drag; cancelDrag(); return tileMenu({ clientX: touch.x, clientY: touch.y }, el, id); }
  if (drag.spot && fit.free && !byId(drag.id, work).zone && !drag.room) { const it = byId(drag.id, work), old = spotOf(it), dx = drag.spot.x - Math.round(old.x / fit.k), dy = drag.spot.y - Math.round(old.y / fit.k); for (const i of childrenOf(null, work)) if (!i.pos && spots.has(i.id)) i.pos = spots.get(i.id); if (it.pos || !drag.many.length) for (const m of drag.many) { const o = byId(m, work); if (o?.pos) o.pos = { ...o.pos, x: o.pos.x + dx, y: o.pos.y + dy }; } it.pos = drag.spot; drag.many = []; drag.x = 0; }
  else reorder(); // let go between two icons before the pause was over
  if (!drag.into && drag.over && byId(drag.over, work)?.type === 'folder') setInto(drag.over);
  const { into, id, room } = drag, w = work, goal = into && cache.get(into)?.el.querySelector('.ico').getBoundingClientRect(), d = endDrag(); d.dropped = true;
  try {
    if (room && room.dataset.space !== (S.space || '')) { const to = room.dataset.space || null; work = null; const r = room.getBoundingClientRect(); stopSelect(); await sendTo([id, ...d.many], to, w); return land(d, r); }
    if (into) {
      const tg = byId(into, w);
      if (tg.type === 'folder') moveTo(w, id, tg.id, 1e6);
      else {
        const fid = uid(), at = childrenOf(null, w).filter(i => i.id !== id).findIndex(i => i.id === into);
        w.push({ id: fid, type: 'folder', title: t('newFolder'), parentId: null, space: S.space, order: 1e6, updatedAt: Date.now(), deletedAt: null });
        moveTo(w, into, fid, 0); moveTo(w, id, fid, 1); moveTo(w, fid, null, at);
      }
      childrenOf(null, w).forEach((x, i) => { x.order = i; });
    }
    if (d.many.length) gather(w, id, d.many);
    await commit(w); if (fit.free) await keepRoom(); if (!editing) stopSelect(); if (into || d.many.length) offerUndo(into ? t('putIn', { n: byId(byId(id, w).parentId, w)?.title || '' }) : t('movedMany', { n: d.many.length + 1 })); work = null; renderGrid(true); folderView?.draw(true); land(d, goal);
  } catch (e) { work = null; renderGrid(); land(d); throw e; }
}
// Keeps the other selected items right behind the one that was dragged.
function gather(w, lead, ids) {
  const p = byId(lead, w).parentId ?? null; let k = 1;
  for (const x of ids) { const it = byId(x, w); if (!it || (p && it.type === 'folder')) continue; if (it.parentId) w.touched.add(it.parentId); moveTo(w, x, p, childrenOf(p, w).filter(i => i.id !== x).findIndex(i => i.id === lead) + k++); }
}
const offerUndo = text => { if (!editing) toast(text, t('undo'), undo); };
// Moves items to the end of another space.
async function sendTo(ids, space, n = clone()) {
  for (const id of [ids].flat()) {
    const it = byId(id, n); if (!it) continue; if (it.parentId) n.touched.add(it.parentId);
    delete it.zone; delete it.pos; delete it.pg; it.parentId = null; it.space = space; it.order = (childrenOf(null, n, space).filter(i => i.id !== id).at(-1)?.order ?? -1) + 1;
  }
  await commit(n); renderGrid(true); folderView?.draw(true);
  offerUndo(t('movedTo', { n: spaceName(space) }));
}

// ---------- Spaces ----------
const spaceName = id => id ? byId(id)?.title || '' : S.settings.homeTitle || t('home');
const goSpace = async id => {
  if ((id ?? null) === S.space) return;
  const order = [null, ...spaces().map(x => x.id)], dir = Math.sign(order.indexOf(id) - order.indexOf(S.space)) || 1;
  const out = !calm.matches && copyOf([...grid.children]); page = 0;
  await openSpace(id); measure(); renderGrid(); applyBackground(); setTimeout(warm, 60);
  if (out) { const o = { duration: 320, easing: 'cubic-bezier(.22,.8,.24,1)' }; grid.animate([{ transform: `translateX(${dir * 120}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], o); out.animate([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-dir * 120}px)`, opacity: 0 }], o).finished.finally(() => out.remove()); }
};
function spaceDialog(id, isHome) {
  const now = id ? byId(id).title : isHome ? spaceName(null) : '';
  const inp = h('input', { type: 'text', maxLength: 40, value: now, placeholder: t('spaceHint') });
  const d = dialog(id || isHome ? t('rename') : t('newSpace'), h('form', { class: 'pane', onsubmit: async e => {
    e.preventDefault(); const v = inp.value.trim(); if (!v) return inp.focus(); d.close();
    if (isHome) return setSettings({ homeTitle: v });
    if (id) return updateItem(id, { title: v });
    const x = uid(); await mutateItems(l => { l.push({ id: x, type: 'space', title: v, order: (spaces(l).at(-1)?.order ?? -1) + 1, updatedAt: Date.now(), deletedAt: null }); }); goSpace(x);
  } }, h('label', { class: 'stacked' }, h('span', {}, t('spaceName')), inp), h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, t('cancel')), h('button', { class: 'btn main' }, id || isHome ? t('save') : t('create')))));
  inp.focus(); inp.select();
}
function spaceMenu(e, id) {
  e.preventDefault(); e.stopPropagation();
  const all = spaces(), i = all.findIndex(x => x.id === id), r = e.currentTarget.getBoundingClientRect();
  const swap = d => mutateItems(l => { const o = spaces(l), [x] = o.splice(i, 1); o.splice(i + d, 0, x); o.forEach((y, n) => { if (y.order !== n) { y.order = n; y.updatedAt = Date.now(); } }); });
  showMenu(e.clientX || r.left, e.clientY || r.bottom, [{ label: t('rename'), run: () => spaceDialog(id, !id) }, id && i > 0 && { label: t('moveLeft'), run: () => swap(-1) }, id && i < all.length - 1 && { label: t('moveRight'), run: () => swap(1) }, { label: t('spaceLook'), run: async () => { await goSpace(id); openSettings('page'); } }, { label: t('newSpace'), run: () => spaceDialog() },
    id && '-', id && { label: t('delSpace'), danger: true, run: async () => { const k = childrenOf(null, S.items, id).length; if (k && !await ask(t('delSpaceAsk', { n: spaceName(id), k }), t('del'))) return; const n = spaceName(id), undo = await removeItem(id); if (S.space === id) await openSpace(null); renderGrid(); toast(t('deleted', { n }), t('undo'), undo); } }]);
}
let spaceSig = '';
function renderSpaces() {
  const all = spaces(), sig = JSON.stringify([all.map(x => [x.id, x.title]), S.space, S.settings.homeTitle, lang()]);
  if (sig === spaceSig) return; spaceSig = sig;
  const one = id => h('button', { type: 'button', class: 'space', dataset: { space: id || '' }, 'aria-current': id === S.space ? 'page' : null, onclick: () => goSpace(id), oncontextmenu: e => spaceMenu(e, id) }, spaceName(id));
  $('spaces').replaceChildren(...(all.length ? [one(null), ...all.map(x => one(x.id))] : []), h('button', { type: 'button', class: 'space plus-space' + (all.length ? '' : ' alone'), title: t('newSpace'), 'aria-label': t('newSpace'), onclick: () => spaceDialog() }, svg('plus'), all.length ? '' : t('newSpace')));
  $('spaces').setAttribute('aria-label', t('spaces'));
}
async function nudge(id, step) {
  const n = clone(), it = byId(id, n), p = it.parentId ?? null, i = childrenOf(p, n).findIndex(x => x.id === id), to = clamp(i + step, 0, childrenOf(p, n).length - 1);
  if (to === i) return;
  moveTo(n, id, p, to); if (!p) page = Math.max(0, pageOf(id, layout(n))); await commit(n); renderAll(true); folderView?.draw(true);
  cache.get(id)?.el.focus();
}

// ---------- Folder ----------
function openFolder(id, rename) {
  const f = byId(id); if (!f) return;
  const name = h('input', { class: 'foldername', value: f.title, maxLength: 200, 'aria-label': t('folderName') });
  const box = h('div', { class: 'foldergrid' });
  const save = () => { const v = name.value.trim(); if (v && byId(id) && v !== byId(id).title) updateItem(id, { title: v }); };
  name.addEventListener('change', save); name.addEventListener('keydown', e => { if (e.key === 'Enter') { save(); name.blur(); } });
  const d = h('dialog', { class: 'folderview', 'aria-label': f.title }, name, box);
  d.draw = anim => {
    if (!byId(id, live())) return d.close();
    const els = childrenOf(id, live()).map(tile), n = els.length; els.forEach(e => { e.style.gridArea = ''; e.classList.remove('sel'); });
    d.style.setProperty('--fc', clamp(Math.ceil(Math.sqrt(n * 1.6)), 3, Math.max(3, Math.min(6, Math.floor((innerWidth - 120) / fit.cw)))));
    anim ? flip(box, () => box.replaceChildren(...els)) : box.replaceChildren(...els);
  };
  d.addEventListener('click', e => { if (e.target === d && !drag) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
  d.addEventListener('close', () => { save(); if (folderView === d) folderView = null; leave(d); if (!drag) renderGrid(true); });
  const from = cache.get(id)?.el; if (from?.isConnected) { const r = from.querySelector('.ico').getBoundingClientRect(); d.style.setProperty('--from', `translate(${Math.round(r.left + r.width / 2 - innerWidth / 2)}px,${Math.round(r.top + r.height / 2 - innerHeight / 2)}px) scale(.3)`); }
  document.body.append(d); d.showModal(); folderView = d; d.draw(); scan(childrenOf(id));
  if (rename) { name.focus(); name.select(); } else box.querySelector('.tile')?.focus({ focusVisible: false });
}

// ---------- Menus and keys ----------
async function del(id) { const n = byId(id).title || t('element'); undoLast = await removeItem(id); offerUndo(t('deleted', { n })); }

// ---------- Selecting several ----------
const setSize = (id, size) => updateItem(id, { size });
function startSelect(id) { folderView?.close(); selecting = true; sel.clear(); sel.add(id); document.body.classList.add('selecting'); renderGrid(); drawBar(); }
function stopSelect() { if (!selecting) return; selecting = false; sel.clear(); document.body.classList.remove('selecting'); drawBar(); renderGrid(); }
function toggleSel(id) { sel.has(id) ? sel.delete(id) : sel.add(id); if (!sel.size) return stopSelect(); renderGrid(); drawBar(); }
async function moveSel(parentId, make) {
  const n = clone(), ids = [...sel].filter(x => { const i = byId(x, n); return i && i.id !== parentId && i.type !== 'folder'; }); if (!ids.length) return toast(t('noFoldersIn'));
  if (make) { parentId = uid(); const at = childrenOf(null, n).findIndex(i => i.id === ids[0]); n.push({ id: parentId, type: 'folder', title: t('newFolder'), parentId: null, space: S.space, order: 1e6, updatedAt: Date.now(), deletedAt: null }); moveTo(n, parentId, null, Math.max(0, at)); }
  for (const x of ids) { const p = byId(x, n).parentId; if (p && p !== parentId) n.touched.add(p); moveTo(n, x, parentId, 1e6); }
  await commit(n); stopSelect(); renderGrid(true);
  if (make) openFolder(parentId, true); else offerUndo(t('putIn', { n: byId(parentId)?.title || '' }));
}
// Puts elements on another page: an existing one, or a new one at the end.
async function toPage(ids, n) {
  const c = clone(), all = childrenOf(null, c), last = Math.max(0, ...all.map(i => i.pg ?? 0)), p = layout(c), pg = n < p.length ? p[n].pg ?? n : last + 1;
  for (const x of ids) { const it = byId(x, c); if (!it) continue; if (it.parentId) c.touched.add(it.parentId); const rest = childrenOf(null, c).filter(i => i.id !== x); moveTo(c, x, null, rest.filter(i => (i.pg ?? last) <= pg).length, undefined, pg); }
  await commit(c); folderView?.close(); const to = pageOf(ids[0]); if (to >= 0 && to !== page) goPage(to); else renderGrid(true); offerUndo(t('putIn', { n: t('page', { n: to + 1 }) }));
}
const pageList = (ids, here) => { if (!fixed()) return []; const n = pageCount(), alone = n > 1 && here != null && layout()[here]?.length <= ids.length; return [...Array.from({ length: n }, (_, k) => k !== here && { label: t('page', { n: k + 1 }), icon: 'page', run: () => toPage(ids, k) }), !alone && { label: t('newPage'), icon: 'page', run: () => toPage(ids, n) }].filter(Boolean); };
let bar = null;
function drawBar() {
  if (!selecting) { bar?.classList.add('out'); const b = bar; bar = null; return void setTimeout(() => b?.remove(), 180); }
  if (!bar) { bar = h('div', { class: 'selbar', role: 'toolbar', 'aria-label': t('selecting') }); document.body.append(bar); }
  const menu = (e, list) => { const r = e.currentTarget.getBoundingClientRect(); showMenu(r.left, r.top - 12, list.filter(Boolean)); };
  const folders = childrenOf(null).filter(i => i.type === 'folder' && !sel.has(i.id)), rooms = [null, ...spaces().map(x => x.id)].filter(x => x !== S.space);
  bar.replaceChildren(h('b', {}, t('nSelected', { n: sel.size })),
    h('button', { type: 'button', onclick: e => menu(e, [{ head: t('moveTo') }, ...pageList([...sel], page), ...folders.map(f => ({ label: f.title, run: () => moveSel(f.id) })), { label: t('newFolder'), run: () => moveSel(null, true) }, ...rooms.map(x => ({ label: t('spaceIs', { n: spaceName(x) }), run: async () => { const ids = [...sel]; stopSelect(); await sendTo(ids, x); } }))]) }, t('moveTo')),
    h('button', { type: 'button', onclick: async () => { const ids = [...sel], back = []; stopSelect(); for (const x of ids) back.push(await removeItem(x)); undoLast = async () => { for (const f of back) await f(); }; offerUndo(t('deletedMany', { n: ids.length })); } }, t('del')),
    h('button', { type: 'button', class: 'main', onclick: stopSelect }, t('done')));
}
// Short on purpose: what belongs together sits in a menu of its own.
const sizeMenu = it => { const row = sizeRow(it), auto = autoRow(it); return row && { label: t('size'), icon: 'resize', sub: [row, auto] }; };
function moveMenu(it) {
  const go = (zone, n) => async () => { const c = clone(); if (byId(it.id, c).parentId) c.touched.add(byId(it.id, c).parentId); moveTo(c, it.id, null, 1e6, zone); await commit(c); renderGrid(true); folderView?.draw(true); offerUndo(t('putIn', { n })); };
  const pills = ['link', 'ha', 'card', 'folder'].includes(it.type), fold = ['link', 'ha'].includes(it.type), folders = fold ? childrenOf(null).filter(i => i.type === 'folder' && i.id !== it.parentId) : [], rooms = [null, ...spaces().map(x => x.id)].filter(x => x !== S.space);
  const list = [pills && { head: t('theBar') }, pills && it.zone !== 'bar' && { label: t('barTop'), icon: 'barup', run: go('bar', t('theBar')) }, pills && it.zone !== 'foot' && { label: t('barFoot'), icon: 'bardown', run: go('foot', t('theBar')) },
    (it.zone || it.parentId) && '-', ...(fixed() ? [!(it.zone || it.parentId) && '-', { head: t('pages') }, ...pageList([it.id], it.zone || it.parentId ? null : pageOf(it.id))] : [(it.zone || it.parentId) && { label: t('toPage'), icon: 'page', run: () => it.zone ? go(undefined, t('home'))() : place(it.id, null) }]),
    fold && '-', fold && { head: t('folders') }, ...folders.map(f => ({ label: f.title, icon: 'folder', run: () => place(it.id, f.id) })), fold && { label: t('newFolder'), icon: 'newfolder', run: () => { folderView?.close(); toNewFolder(it.id); } },
    rooms.length > 0 && '-', rooms.length > 0 && { head: t('spaces') }, ...rooms.map(x => ({ label: spaceName(x), icon: 'space', run: () => sendTo(it.id, x) }))].filter(Boolean);
  while (list[0] === '-') list.shift(); return list.length > 0 && { label: t('moveTo'), icon: 'move', sub: list };
}
function tileMenu(e, el, id) {
  const it = byId(id); if (!it) return; const r = el.getBoundingClientRect(), x = e.clientX || r.left + r.width / 2, y = e.clientY || r.top + r.height / 2, host = folderView || document.body, svc = serviceOf(it), top = !it.parentId && !it.zone;
  const ed = !it.parentId && { label: t('editElement'), icon: 'brush', run: () => startEdit(id) }, del1 = { label: t('del'), icon: 'trash', danger: true, run: () => del(id) }, copy = !it.parentId && { label: t('duplicate'), icon: 'copy', run: () => duplicate(id) }, pick = top && { label: t('select'), icon: 'select', run: () => startSelect(id) };
  if (it.type === 'folder') return showMenu(x, y, [{ label: t('open'), icon: 'folder', run: () => openFolder(id) }, { label: t('openAll'), icon: 'newtab', run: async () => { const k = childrenOf(id).filter(x => x.type === 'link'); if (k.length <= 10 || await ask(t('openAllAsk', { n: k.length }), t('open'))) k.forEach(c => openUrl(linkFor(c), true)); } }, '-', ed, { label: t('rename'), icon: 'name', run: () => openFolder(id, true) }, sizeMenu(it), moveMenu(it), { label: t('moreMenu'), icon: 'dots', sub: [pick, copy].filter(Boolean) }, '-', del1], host);
  const extra = [svc && { label: t('showLive'), icon: 'chart', run: () => openPeek(el, livePeek(it, svc), { host, sticky: true }) }, pick, copy, it.type === 'link' && { label: t('copyUrl'), icon: 'copy', run: () => navigator.clipboard.writeText(linkFor(it)).then(() => toast(t('copied'), null, null, 2000)) }, it.type === 'link' && it.away && { label: t('openHome'), icon: 'house', run: () => openUrl(it.url, true) }, it.type === 'link' && it.away && { label: t('openAway'), icon: 'newtab', run: () => openUrl(it.away, true) }].filter(Boolean);
  showMenu(x, y, [it.type === 'link' && { label: t('openNew'), icon: 'newtab', run: () => openUrl(linkFor(it), true) }, it.type === 'link' && '-', ed,
    it.type === 'link' ? { label: t('edit'), icon: 'pencil', run: () => { folderView?.close(); editDialog(byId(id)); } } : it.type === 'ha' && { label: t('rename'), icon: 'name', run: () => { folderView?.close(); nameDialog(it); } },
    top && sizeMenu(it), moveMenu(it), extra.length > 1 ? { label: t('moreMenu'), icon: 'dots', sub: extra } : extra[0], '-', del1], host);
}
async function duplicate(id) {
  const n = clone(), it = byId(id, n), x = { ...structuredClone(it), id: uid(), updatedAt: Date.now() }; if (x.pos) x.pos = { ...x.pos, x: x.pos.x + 24, y: x.pos.y + 24 }; n.push(x);
  if (it.type === 'folder') for (const k of childrenOf(id, n)) n.push({ ...structuredClone(k), id: uid(), parentId: x.id });
  moveTo(n, x.id, it.parentId ?? null, (it.zone ? zoneItems(it.zone, n) : childrenOf(it.parentId ?? null, n)).filter(i => i.id !== x.id).findIndex(i => i.id === id) + 1, it.zone); await commit(n); renderGrid(true); return x.id;
}
const autoRow = it => !it.parentId && (it.type === 'ha' || serviceOf(it)) && { label: t('growActive'), on: !!it.auto, run: async () => { awake.delete(it.id); await updateItem(it.id, it.auto ? { auto: undefined } : { auto: true, size: it.size || 'w' }); const l = serviceOf(byId(it.id)); l ? refreshLive(l, relab) : relab(); renderGrid(true); } };
function sizeRow(it) { const c = it.parentId || it.zone ? [] : canSize(it), flat = it.type === 'head'; return c.length > 0 && { row: [...(['card', 'wall'].includes(it.type) ? [] : [undefined]), ...c].map(z => ({ label: flat ? (z ? '×' + dim(z)[0] : t('fullWidth')) : dim(z).join('×'), on: (it.size || undefined) === z, run: async () => { await setSize(it.id, z); if (z) { const l = serviceOf(byId(it.id)); l ? refreshLive(l, relab) : lab(true); } } })) }; }
function tileKeys(e, el, id) {
  if (e.target !== el && e.target.closest('.wbtn,.wslide')) return;
  const cols = folderView ? +getComputedStyle(folderView).getPropertyValue('--fc') : fit.cols, d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
  if (e.key === 'Delete') { e.preventDefault(); return editing ? editing.remove() : del(id); }
  if (!d) return;
  e.preventDefault(); e.stopPropagation();
  if (e.altKey) return el.classList.contains('pill') ? 0 : nudge(id, d);
  const all = [...el.parentElement.querySelectorAll('.tile,.pill')], i = all.indexOf(el) + d;
  if (all[i]) all[i].focus();
  else if (!folderView && Math.abs(d) === 1 && goPage(page + d)) (d > 0 ? grid.firstElementChild : grid.lastElementChild)?.focus();
}
function nameDialog(it) {
  const inp = h('input', { type: 'text', maxLength: 200, value: it.title });
  const d = dialog(t('rename'), h('form', { class: 'pane', onsubmit: e => { e.preventDefault(); const v = inp.value.trim(); d.close(); if (v) updateItem(it.id, { title: v }); } }, h('label', { class: 'stacked' }, h('span', {}, t('name')), inp), h('p', { class: 'note' }, it.entity), h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, t('cancel')), h('button', { class: 'btn main' }, t('save')))));
  inp.focus(); inp.select();
}
// Dragging the corner of a tile: the page rearranges while you drag, so you see what you get.
function startResize(e, id) {
  if (e.button || selecting || !(editing || S.settings.freeDrag)) return; e.preventDefault(); e.stopPropagation(); closePeek();
  const it = byId(id), was = sizeOf(it); trial = { id, z: was }; document.body.classList.add('resizing'); cache.get(id)?.el.classList.add('sizing');
  const options = [...(['card', 'wall', 'head'].includes(it.type) ? [] : [null]), ...canSize(it)].filter(z => dim(z)[0] <= fit.cols && dim(z)[1] <= fit.rows);
  const move = ev => {
    const el = cache.get(id).el, r = $('wrap').getBoundingClientRect(), cw = fit.cw, W = Math.max(1, (ev.clientX - r.left - el.offsetLeft - fit.gap / 2) / cw + .3), H = Math.max(1, (ev.clientY - r.top - el.offsetTop) / fit.ch + .3);
    const far = z => Math.abs(dim(z)[0] - W) + 1.3 * Math.abs(dim(z)[1] - H), old = trial.z;
    for (const z of [...options].sort((a, b) => far(a) - far(b))) { trial.z = z; if (pageOf(id) === page) break; trial.z = old; }
    if (trial.z !== old) { renderGrid(true); cache.get(id).el.classList.add('sizing'); }
  };
  const end = async save => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', no); removeEventListener('keydown', esc, true);
    const z = trial.z; document.body.classList.remove('resizing'); swipedAt = Date.now(); cache.get(id)?.el.classList.remove('sizing');
    if (save && z !== was) { const old = { size: it.size, auto: it.auto }; if (it.auto) awake.set(id, !!z); await updateItem(id, { size: z || undefined, ...(!z && { auto: undefined }) }); undoLast = () => updateItem(id, old); const l = serviceOf(byId(id)); if (z) l ? refreshLive(l, relab) : lab(true); }
    trial = null; renderGrid(true);
  };
  const up = () => end(true), no = () => end(false), esc = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); no(); } };
  addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', no); addEventListener('keydown', esc, true);
}
// Taken over from a dashboard in a new space: headings stay headings and what stood at the top comes in the bar.
async function addHa(list, spaceTitle, heads = !!spaceTitle) {
  const now = Date.now(), space = spaceTitle ? uid() : S.space, ids = [];
  await mutateItems(l => {
    if (spaceTitle) l.push({ id: space, type: 'space', title: spaceTitle.slice(0, 40), order: (spaces(l).at(-1)?.order ?? -1) + 1, updatedAt: now, deletedAt: null });
    let o = childrenOf(null, l, space).at(-1)?.order ?? -1, b = zoneItems('bar', l, space).at(-1)?.order ?? -1, was = '';
    const put = x => { const it = { id: uid(), parentId: null, space, updatedAt: now, deletedAt: null, ...x }; ids.push(it.id); l.push(it); };
    for (const x of list) {
      const up = x.bar ? 'bar' : null;
      if (heads && !up && x.group && x.group !== was) { was = x.group; put({ type: 'head', title: x.group, order: ++o }); }
      put({ type: 'ha', entity: x.entity, title: x.title.slice(0, 200), ...(x.glyph && { glyph: x.glyph }), ...(!up && x.size && { size: x.size }), icon: letterIcon(x.title), order: up ? ++b : ++o, ...(up && { zone: up }), ...(up && spaceTitle && { opt: { here: true } }) });
    }
  });
  if (spaceTitle) goSpace(space); return ids;
}
// Shortens names such as "Tautulli - Home | My server", and can be undone.
export async function shortenNames() {
  const list = S.items.filter(i => i.type === 'link' && !i.deletedAt).map(i => [i.id, i.title, shortTitle(i.title, i.url)]).filter(x => x[2] && x[1] !== x[2]);
  if (!list.length) return toast(t('nothingShort'));
  const put = k => mutateItems(l => { const now = Date.now(); for (const x of list) { const i = byId(x[0], l); if (i && i.title === x[k === 2 ? 1 : 2]) Object.assign(i, { title: x[k], updatedAt: now }); } });
  await put(2); undoLast = () => put(1); offerUndo(t('shortened', { n: list.length }));
}
addEventListener('tilody:shorten', shortenNames);
onRedraw(relab);
export const pickHa = () => linkOf('homeassistant').length ? import('./ha-picker.js').then(m => m.haPicker(addHa)) : toast(t('haMissing'));
addEventListener('tilody:pick-ha', () => pickHa());
onElements(() => relab()); onArt(() => relab());

// ---------- Home lab ----------
// Many small changes at once are drawn once. When only some devices changed, only the elements that show them are touched.
let relabT = 0, relabAt = 0, dirty = new Set();
function relab(devices) {
  if (document.hidden) return; if (Array.isArray(devices)) { if (dirty) devices.forEach(e => dirty.add(e)); } else dirty = null; if (relabT) return;
  relabT = setTimeout(() => { relabT = 0; relabAt = performance.now(); const d = dirty; dirty = new Set(); if (!d || !redrawSome(d)) redraw(); }, Math.max(0, 120 - (performance.now() - relabAt)));
}
let useOf = null, usedBy = new Map();
function users(devices) {
  if (useOf !== S.items) { useOf = S.items; usedBy = new Map(); for (const i of S.items) { if (i.deletedAt) continue; for (const e of new Set([i.entity, ...entitiesIn([i.opt?.text, i.opt?.second, i.opt?.rules])])) if (e) { if (!usedBy.has(e)) usedBy.set(e, []); usedBy.get(e).push(i); } } }
  return new Set([...devices].flatMap(e => usedBy.get(e) || []).map(i => i.parentId ? byId(i.parentId) || i : i));
}
function redrawSome(devices) {
  if (editing || drag || trial || folderView || selecting) return false; const list = users(devices); for (const i of list) if (i.auto || i.opt?.rules?.some(r => r.hide)) return false;
  for (const i of list) {
    const old = cache.get(i.id)?.el; if (!old) continue; const now = i.zone ? barPill(i) : tile(i); if (now === old) continue;
    now.style.gridArea = old.style.gridArea; for (const k of ['left', 'top', 'zIndex']) if (old.style[k]) now.style[k] = old.style[k]; if (!old.isConnected) continue;
    const f = old.contains(document.activeElement) && document.activeElement.dataset.k; old.replaceWith(now); if (f) now.querySelector(`[data-k="${f}"]`)?.focus();
  }
  if (!bars.bar.hidden) fitBar(); if (cfg().solar) { renderSolar($('solar')); if (S.settings.solarChip === false) $('solar').hidden = true; } if (S.settings.artBg) followArt(); tickTimers(); return true;
}
function redraw() { const grew = lookAwake(); for (const [id, c] of cache) { const it = byId(id); if (it && c.el.classList.contains('tile') && c.el.querySelector('.ico')) mark(c.el, statusOf(it)); } renderGrid(grew); folderView?.draw(); renderSolar($('solar')); if (S.settings.solarChip === false) $('solar').hidden = true; followArt(); tickTimers(); }
let secT = 0; const tickTimers = () => { const l = secT || document.hidden ? [] : ticking(); if (l.length) secT = setTimeout(() => { secT = 0; relab(l); }, 1000); };
function lab(force) { if (document.hidden) return; if (lookAwake()) renderGrid(true); pollLab(force, relab); pollHa(relab, force); pollWalls(relab); pollCw(relab); detectHome(); followArt(); }
// The background takes on the picture and colour of what is playing. Off unless switched on.
let artOn = null;
function followArt() {
  const a = S.settings.artBg ? nowArt() : null, box = $('bg-art'); if ((a?.url || null) === artOn) return; artOn = a?.url || null;
  root.classList.toggle('arty', !!a); if (!a) { root.style.removeProperty('--art'); setTimeout(() => { if (!artOn) box.style.backgroundImage = ''; }, 900); return applyBackground(); }
  box.style.backgroundImage = `url("${a.url}")`; root.style.setProperty('--art', a.tone); root.style.setProperty('--tint', `color-mix(in oklab,${a.tone} 30%,#0f0d14)`);
}
addEventListener('tilody:bg', () => { if (!artOn) return; artOn = undefined; setTimeout(followArt); }); // only when a picture has to go back on top; otherwise these two would call each other forever
let beat = 0; const heart = on => { clearInterval(beat); beat = on ? setInterval(lab, 5000) : 0; };
onHome(relab); heart(!document.hidden);
async function openSoon(btn) {
  const box = h('div', { class: 'soon' }, h('p', { class: 'status' }, t('loading'))); const d = popover(btn, box), list = await upcoming(); if (!d.isConnected) return;
  const day = x => new Intl.DateTimeFormat(lang() === 'en' ? 'en-GB' : 'nl', { weekday: 'long', day: 'numeric', month: 'long' }).format(x), time = x => new Intl.DateTimeFormat(lang(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(x); let was = '';
  box.replaceChildren(h('h2', {}, t('upcoming')), ...(!list ? [h('p', { class: 'msg' }, t('lab_unreachable'))] : !list.length ? [h('p', { class: 'note' }, t('nothingSoon'))] : list.slice(0, 60).flatMap(x => { const k = day(x.when), head = k !== was && h('h3', {}, new Date(x.when).toDateString() === new Date().toDateString() ? t('today') : k); was = k;
    return [head, h('div', { class: 'ep' + (x.have ? ' have' : '') }, h('time', {}, x.timed ? time(x.when) : t('film')), h('div', {}, h('b', {}, x.title), x.sub && h('span', {}, x.sub)), x.have && h('small', {}, t('ready')))].filter(Boolean); })));
}
function editDialog(item, opts = {}) {
  const host = h('div', {}), pane = h('div', { class: 'pane' }, !item && h('p', { class: 'from' }, t('orFrom'), ' ', h('button', { type: 'button', class: 'link', onclick: () => { d.close(); tabsDialog(); } }, t('openTabs')), h('button', { type: 'button', class: 'link', onclick: () => { d.close(); bookmarkDialog(); } }, t('yourBookmarks')), S.settings.lab && linkOf('homeassistant').length > 0 && h('button', { type: 'button', class: 'link', onclick: () => { d.close(); pickHa(); } }, 'Home Assistant')), host); let stop;
  const d = dialog(item ? t('editTitle') : t('add'), pane, { cls: 'wide', onClose: () => stop?.() });
  import('./editor.js').then(m => m.mountEditor(host, { item, ...opts, onCancel: () => d.close(), onDone: () => {
    d.close(); if (!item) { page = 1e6; renderGrid(); } runJobs().then(() => maybeSync());
  } })).then(f => { stop = f; });
}
addEventListener('contextmenu', e => {
  if (e.target.closest('input,dialog,.menu')) return;
  e.preventDefault();
  if (editing) return;
  showMenu(e.clientX, e.clientY, [{ label: t('editPage'), icon: 'pencil', run: () => startEdit() }, { label: t('addMenu'), icon: 'plus', sub: [{ label: t('aSite'), icon: 'newtab', run: () => editDialog() }, S.settings.lab && linkOf('homeassistant').length > 0 && { label: t('aDevice'), icon: 'house', run: pickHa }, { label: t('newSpace'), icon: 'space', run: () => spaceDialog() }, { label: t('saveTabs'), icon: 'copy', run: tabsDialog }] }, '-', { label: t('nextBg'), icon: 'picture', run: nextBackground }, { label: t('minimalToggle'), icon: 'timer', run: () => setSettings({ minimal: !S.settings.minimal }) }, '-', { label: t('settings'), icon: 'gear', run: () => openSettings() }]);
});
addEventListener('dblclick', e => { if (editing) return; if (e.target.matches('body,#stage,#wrap,#top,#dim,#bg,#clock,#time') || (e.target === grid && !grid.classList.contains('empty'))) setSettings({ minimal: !S.settings.minimal }); });
addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && (undoLast || editing) && !e.target.closest?.('input,textarea')) { e.preventDefault(); if (editing) return editing.undo(); undo().then(ok => ok && toast(t('undone'), null, null, 1800)); return; }
  if (e.target.closest?.('input,textarea,select,dialog,.menu') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape' && editing) return editing.escape(); if (e.key === 'Escape' && selecting) stopSelect();
  if (e.key === 'e' || e.key === 'E') { e.preventDefault(); return editing ? editing.done() : startEdit(); }
  if (e.key === '/') { e.preventDefault(); $('search').querySelector('input')?.focus(); }
  if (/^[1-9]$/.test(e.key)) { const l = [null, ...spaces().map(x => x.id)]; if (l.length > 1 && l[e.key - 1] !== undefined) goSpace(l[e.key - 1]); }
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); editDialog(); }
  if (e.key === 'ArrowRight') goPage(page + 1);
  if (e.key === 'ArrowLeft') goPage(page - 1);
});
let wheelAt = 0;
bars.bar.addEventListener('wheel', e => { if (!$('top').classList.contains('slim')) return; bars.bar.scrollLeft += e.deltaY || e.deltaX; e.stopPropagation(); }, { passive: true });
addEventListener('wheel', e => {
  if (e.ctrlKey || e.target.closest?.('dialog,.menu,.suggest,.inspect,.peek') || S.settings.minimal) return;
  const v = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  if (Math.abs(v) < 12 || Date.now() - wheelAt < 380) return;
  wheelAt = Date.now(); goPage(page + Math.sign(v));
}, { passive: true });

// Swiping: the grid follows the finger and jumps to the next or previous page.
let swipe = null, swipedAt = 0;
addEventListener('pointerdown', e => {
  if (e.pointerType !== 'touch') return;
  if (!e.isPrimary) { endSwipe(null); return; }
  if (drag || S.settings.minimal || e.target.closest?.('dialog,.menu,input,.suggest,.toast,.inspect,.edbar,.slim #bar')) return;
  swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, on: false };
});
addEventListener('pointermove', e => {
  if (!swipe || e.pointerId !== swipe.id || drag) return;
  const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
  if (!swipe.on) {
    if (Math.hypot(dx, dy) < 10) return;
    if (Math.abs(dx) < Math.abs(dy)) { swipe = null; return; }
    swipe.on = true;
  }
  const dir = dx < 0 ? 1 : -1, end = dx < 0 ? page >= pageCount() - 1 : page <= 0;
  if (swipe.dir !== dir) { swipe.peek?.remove(); swipe.peek = null; swipe.dir = dir; if (!end) swipe.peek = copyOf((layout()[page + dir] || []).map(placed)); }
  grid.style.transform = `translateX(${end ? dx * 0.25 : dx}px)`;
  if (swipe.peek) swipe.peek.style.transform = `translateX(${dir * travel() + dx}px)`;
});
function endSwipe(e) {
  const s = swipe; swipe = null; s?.peek?.remove(); if (!s?.on) return;
  const dx = e ? e.clientX - s.x : 0, fast = e && Math.abs(dx) / Math.max(1, e.timeStamp - s.at) > 0.4;
  const from = grid.style.transform; grid.style.transform = ''; swipedAt = Date.now();
  const turn = Math.abs(dx) > 70 || (fast && Math.abs(dx) > 25);
  if (!(turn && goPage(page - Math.sign(dx), dx)) && !calm.matches) grid.animate([{ transform: from }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.7,.2,1)' });
}
addEventListener('pointerup', e => { if (e.pointerId === swipe?.id) endSwipe(e); });
addEventListener('pointercancel', e => { if (e.pointerId === swipe?.id) endSwipe(null); });
addEventListener('click', e => { if (Date.now() - swipedAt < 250) { e.preventDefault(); e.stopPropagation(); } }, true);

// ---------- Search bar ----------
function renderSearch() {
  const form = $('search'), old = form.querySelector('input')?.value || '';
  form.hidden = !S.settings.showSearch; if (form.hidden) return form.replaceChildren();
  const input = h('input', { type: 'text', value: old, placeholder: t('searchWeb'), 'aria-label': t('searchWeb'), spellcheck: false, role: 'combobox', 'aria-expanded': 'false' });
  const list = h('div', { class: 'suggest', hidden: true, role: 'listbox' }); let sel = -1, hits = [];
  const copySum = n => navigator.clipboard.writeText(String(n)).then(() => { toast(t('copied').replace(/^\S+/, lang() === 'nl' ? 'Uitkomst' : 'Result'), null, null, 2000); input.value = ''; hits = []; paint(); });
  const paint = () => {
    list.hidden = !hits.length; input.setAttribute('aria-expanded', String(!!hits.length));
    list.replaceChildren(...hits.map((x, i) => h('button', { type: 'button', role: 'option', 'aria-selected': String(i === sel), tabIndex: -1, onpointerdown: e => { e.preventDefault(); x.sum != null ? copySum(x.sum) : openUrl(x.url, e.ctrlKey || e.metaKey); } }, x.sum != null ? h('span', { class: 'sum' }, '=') : iconEl(x.icon), h('span', { class: 'hit' }, x.sum != null ? x.sum.toLocaleString(lang(), { maximumFractionDigits: 10 }) : x.title), h('small', {}, x.sum != null ? t('result') : x.parentId ? byId(x.parentId)?.title : spaces().length ? spaceName(x.space ?? null) : ''))));
  };
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase(); sel = -1;
    hits = q ? S.items.filter(i => i.type === 'link' && !i.deletedAt && (i.title.toLowerCase().includes(q) || i.url.toLowerCase().includes(q)))
      .sort((a, b) => b.title.toLowerCase().startsWith(q) - a.title.toLowerCase().startsWith(q)).slice(0, 6) : [];
    const n = calc(q); if (n !== null) { hits.unshift({ sum: n }); sel = 0; }
    paint();
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (hits.length) { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + hits.length + 1) % (hits.length + 1); if (sel === hits.length) sel = -1; paint(); } }
    if (e.key === 'Escape') { if (hits.length) { hits = []; paint(); } else input.blur(); }
  });
  input.addEventListener('blur', () => { hits = []; paint(); });
  form.onsubmit = e => {
    e.preventDefault(); const q = input.value.trim();
    if (sel >= 0 && hits[sel]) return hits[sel].sum != null ? copySum(hits[sel].sum) : openUrl(hits[sel].url);
    if (!q) return;
    // Always the browser's default search engine, as the Chrome Web Store requires.
    if (looksLikeUrl(q)) openUrl(safeUrl(q)); else chrome.search.query({ text: q, disposition: 'CURRENT_TAB' });
  };
  form.replaceChildren(h('button', { class: 'iconbtn', 'aria-label': t('go') }, svg('search')), input, list);
}

// ---------- Clock ----------
let tick;
function clock() {
  clearTimeout(tick); const s = S.settings, now = new Date();
  $('clock').hidden = s.clock === 'off'; $('time').hidden = s.clock === 'off'; $('date').hidden = !s.date;
  $('time').textContent = new Intl.DateTimeFormat(lang(), { hour: s.clock === '12' ? 'numeric' : '2-digit', minute: '2-digit', second: s.seconds ? '2-digit' : undefined, hourCycle: s.clock === '12' ? 'h12' : 'h23' }).format(now);
  $('weekday').textContent = new Intl.DateTimeFormat(lang(), { weekday: 'long' }).format(now);
  $('day').textContent = new Intl.DateTimeFormat(lang() === 'en' ? 'en-GB' : 'nl', { day: 'numeric', month: 'long' }).format(now);
  if (!document.hidden) tick = setTimeout(clock, s.seconds ? 1000 - now % 1000 : 60000 - now % 60000);
}
document.addEventListener('visibilitychange', () => { clock(); heart(!document.hidden); if (document.hidden) { restHa(); clearTimeout(secT); secT = 0; return; } renderWeather($('weather')); maybeSync(); renderGrid(); lab(); });

// ---------- Everything ----------
function renderAll(anim) {
  const s = S.settings;
  if (s.theme === 'system') delete root.dataset.theme; else root.dataset.theme = s.theme;
  root.lang = lang(); document.title = t('newTab');
  const soonBtn = s.lab && (linkOf('sonarr').length || linkOf('radarr').length) && h('button', { type: 'button', class: 'iconbtn', title: t('upcoming'), 'aria-label': t('upcoming'), onclick: () => openSoon(soonBtn) }, svg('soon'));
  if (!editing) $('corner').replaceChildren(soonBtn || '', s.timer && timerButton() || '', s.pad && h('button', { type: 'button', class: 'iconbtn padbtn', title: t('pad'), 'aria-label': t('pad'), onclick: openPad }, svg('pad'), h('span', { class: 'count' })) || '',
    h('button', { type: 'button', class: 'iconbtn editbtn', title: t('editPage'), 'aria-label': t('editPage'), onclick: () => startEdit() }, svg('pencil')),
    h('button', { type: 'button', class: 'iconbtn', title: t('settings'), 'aria-label': t('settings'), onclick: () => openSettings() }, svg('gear')));
  count(); renderWeather($('weather')); renderSolar($('solar')); if (s.solarChip === false) $('solar').hidden = true; clock(); renderSearch(); renderBars(); measure(); renderGrid(anim); applyBackground();
}
function count() { const c = document.querySelector('.count'), n = openTasks(); if (c) { c.textContent = n || ''; c.hidden = !n; } }
// ---------- Edit mode ----------
let starting = false;
async function startEdit(id) {
  if (editing) return id && editing.pick(id); if (starting) return; starting = true; stopSelect(); folderView?.close(); closePeek(); if (S.settings.minimal) await setSettings({ minimal: false });
  const { openEditor } = await import('./edit.js');
  editing = openEditor({ sel, grid, root, clone, commit, moveTo, duplicate, removeItem, byId, tile: x => cache.get(x)?.el, renderAll, renderGrid, relab, addHa, pickHa, editDialog, addTile, canSize, dim, sizeOf, setEco, spots: () => spots, fit: () => fit, lab, page: n => { page = n; }, pageOf, leaveEdit: () => { editing = null; sel.clear(); document.body.classList.remove('editing'); renderAll(true); syncSoon(1500); } });
  starting = false; document.body.classList.add('editing'); renderAll(); wave(document.querySelectorAll('#grid .tile[data-id]:not(.sel),.zone .pill'), innerWidth, 0); if (id) editing.pick(id);
}
// Starts over: everything flows on without gaps, and the pages are fixed again after that.
addEventListener('tilody:fill', async () => { const c = clone(); childrenOf(null, c).forEach((i, k) => { i.order = k; }); for (const i of childrenOf(null, c)) delete i.pg; await commit(c); page = 0; renderGrid(true); offerUndo(t('filled')); });
addEventListener('tilody:edit', e => startEdit(e.detail));
await load();
renderAll();
initTimer(msg => toast(msg, null, null, 10000));
document.body.classList.add('ready');
let lookWas = JSON.stringify([S.settings.style, S.settings.theme, S.settings.scene, S.settings.photo, S.settings.bgSource, S.settings.folderStyle, S.settings.shape, S.settings.minimal, S.settings.homeRoom]);
onChange(keys => {
  if (silent) { silent--; maybeSync(4000); return; } // only page numbers were written down, nothing looks different
  editing?.changed(keys);
  if (drag) return;
  const look = JSON.stringify([S.settings.style, S.settings.theme, S.settings.scene, S.settings.photo, S.settings.bgSource, S.settings.folderStyle, S.settings.shape, S.settings.minimal, S.settings.homeRoom]), other = look !== lookWas; lookWas = look;
  if (keys.includes('settings') || keys.includes('lab')) { other ? melt(() => renderAll()) : renderAll(true); if (keys.includes('lab') || S.settings.lab) lab(true); }
  else { if (keys.includes('items')) { if (room().style || room().free || fit.free) measure(); renderGrid(true); folderView?.draw(true); } if (keys.includes('bg')) applyBackground(); }
  if (keys.includes('items')) setTimeout(warm, 60);
  if (keys.includes('items') || keys.includes('settings')) maybeSync(4000);
  if (keys.includes('todos')) count();
  if (keys.includes('todos') || keys.includes('notes')) maybeSync(4000);
  refreshPad(keys);
  refreshSettings(keys);
});
addEventListener('resize', () => { if (!drag) { measure(); renderGrid(); folderView?.draw(); warm(); } });
lab(true); // live data straight away
runJobs().then(() => maybeSync());
setTimeout(warm, 150);
// Before the first start of a new version: keep a copy of how everything was.
const V = chrome.runtime.getManifest().version; chrome.storage.local.get('seenVersion').then(async x => { if (x.seenVersion === V) return; if (S.items.length) await savePoint('update'); await chrome.storage.local.set({ seenVersion: V }); });
