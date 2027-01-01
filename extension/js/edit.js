// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// The edit mode: everything can be moved, sized, dressed and removed here. Loaded when the pencil is pressed.
import { S, mutateItems, setSettings, byId, childrenOf, zoneItems, hereNow } from './store.js';
import './i18n-edit.js';
import { h, svg, uid, letterIcon, debounce, clamp } from './util.js';
import { t } from './i18n.js';
import { toast, dialog, pickFile, showMenu } from './ui.js';
import { cleanOpt, ACTIONS } from './opt.js';
import { checkText, check } from './formula.js';
import { seg, flick, row, slider, colours, lookControls } from './controls.js';
import { toCode, pageCode, fromCode, fieldsOf, load, CodeError } from './code.js';
import { putIcon } from './images.js';
import { shrink } from './art.js';
import { listDevices } from './homeassistant.js';
import { linkOf, canWall } from './lab.js';

const $ = id => document.getElementById(id), KIND = { link: 'kLink', ha: 'kHa', folder: 'kFolder', head: 'kHead', card: 'kCard', wall: 'kWall' };
let clip = null, devices = null;

export function openEditor(api) {
  const { sel } = api, past = [], next = []; let prev = { items: S.items, settings: S.settings }, base = prev, mark = '', markAt = 0, busy = false, tab = 'content', part = null, codeOn = false, scope = 'one';
  const pane = h('aside', { class: 'inspect', 'aria-label': t('editElement'), hidden: true }); document.body.append(pane);
  sel.clear();

  // ---------- Undo ----------
  async function restore(snap) {
    busy = true; const now = Date.now(), plain = i => JSON.stringify({ ...i, updatedAt: 0 });
    await mutateItems(items => { const old = new Map(snap.items.map(i => [i.id, i])); for (const s of snap.items) { const i = items.findIndex(x => x.id === s.id); if (i < 0) items.push({ ...structuredClone(s), updatedAt: now }); else if (plain(items[i]) !== plain(s)) items[i] = { ...structuredClone(s), updatedAt: now }; } for (const i of items) if (!old.has(i.id) && !i.deletedAt) { i.deletedAt = now; i.updatedAt = now; } });
    const p = {}; for (const k in snap.settings) if (JSON.stringify(snap.settings[k]) !== JSON.stringify(S.settings[k])) p[k] = snap.settings[k]; if (Object.keys(p).length) await setSettings(p);
    prev = { items: S.items, settings: S.settings }; setTimeout(() => { prev = { items: S.items, settings: S.settings }; busy = false; bar(); }, 60);
    for (const id of [...sel]) if (!byId(id)) sel.delete(id); api.renderAll(true); draw(); bar();
  }
  const undo = async () => { if (past.length) { next.push(prev); await restore(past.pop()); } }, redo = async () => { if (next.length) { past.push(prev); await restore(next.pop()); } };
  function changed(keys) {
    if (!keys.includes('items') && !keys.includes('settings')) return; if (busy) { prev = { items: S.items, settings: S.settings }; return; }
    if (!(mark && past.length && Date.now() - markAt < 900 && mark === past.mark)) past.push(prev); past.mark = mark; markAt = Date.now(); if (past.length > 60) past.shift(); next.length = 0; prev = { items: S.items, settings: S.settings }; mark = ''; bar();
  }
  // ---------- Toolbar ----------
  const tool = (icon, label, run, off) => h('button', { type: 'button', class: 'iconbtn', title: label, 'aria-label': label, disabled: !!off, onclick: run }, svg(icon));
  let shut = false; function bar() { if (shut) return; $('corner').replaceChildren(h('div', { class: 'edbar', role: 'toolbar', 'aria-label': t('editPage') }, h('button', { type: 'button', class: 'btn2 add', onclick: addMenu }, svg('plus'), h('span', {}, t('addElement'))), tool('undo', t('undo2'), undo, !past.length), tool('redo', t('redo'), redo, !next.length), h('button', { type: 'button', class: 'btn2 cancel', onclick: cancel }, t('revert')), h('button', { type: 'button', class: 'btn2 main', onclick: done }, t('done')))); }
  function close() { shut = true; removeEventListener('pointerdown', away, true); document.querySelectorAll('#top>[data-part]').forEach(e => { e.removeEventListener('click', onPart, true); e.removeEventListener('pointerdown', partDrag, true); e.classList.remove('picked'); }); pane.classList.add('out'); setTimeout(() => pane.remove(), 200); push(0); api.leaveEdit(); }
  const done = () => close();
  async function cancel() { const last = prev, any = past.length; if (any) await restore(base); close(); if (any) toast(t('reverted'), t('putBack'), async () => { await restoreLate(last); }); }
  const restoreLate = async snap => { const keep = busy; await restore(snap); busy = keep; api.leaveEdit(); };

  // ---------- Choosing ----------
  const items = () => [...sel].map(id => byId(id)).filter(Boolean), one = () => items()[0];
  function pick(id, add) { part = null; if (add) sel.has(id) ? sel.delete(id) : sel.add(id); else if (sel.size === 1 && sel.has(id) && !pane.hidden) { sel.clear(); } else { sel.clear(); sel.add(id); } if (scope !== 'one') scope = 'one'; api.renderGrid(); draw(); }
  function pickPart(p) { sel.clear(); part = p; api.renderGrid(); draw(); }
  const onPart = e => { const p = e.currentTarget.dataset.part; if (e.target.closest('.pill')) return; e.preventDefault(); e.stopPropagation(); if (e.currentTarget.dataset.moved) return; pickPart(p); };
  document.querySelectorAll('#top>[data-part]').forEach(e => { e.addEventListener('click', onPart, true); e.addEventListener('pointerdown', partDrag, true); });
  // Parts at the top change places by dragging them sideways.
  function partDrag(e) {
    const el = e.currentTarget, id = el.dataset.part; if (e.button || e.target.closest('.pill')) return; e.stopPropagation(); if (id === 'search') e.preventDefault(); const x = e.clientX, y = e.clientY; let on = false, order = null;
    const mv = ev => { const dx = ev.clientX - x; if (!on && Math.hypot(dx, ev.clientY - y) < 7) return; if (!on) { on = true; el.classList.add('lifted'); } el.style.translate = `${dx}px ${clamp(ev.clientY - y, -30, 60)}px`;
      const others = [...document.querySelectorAll('#top>[data-part]')].filter(o => o !== el && !o.hidden).sort((a, b) => a.style.order - b.style.order); let at = others.length; for (let i = 0; i < others.length; i++) { const r = others[i].getBoundingClientRect(); if (ev.clientX < r.left + r.width / 2 && ev.clientY < r.bottom + 20) { at = i; break; } }
      const list = others.map(o => o.dataset.part); list.splice(at, 0, id); order = [...list, ...S.settings.head.filter(p => !list.includes(p))]; };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); el.classList.remove('lifted'); el.style.translate = ''; if (on) { el.dataset.moved = '1'; setTimeout(() => delete el.dataset.moved, 60); if (order && order.join() !== S.settings.head.join()) setSettings({ head: order }); } };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  const away = e => { if (e.target.closest?.('.tile[data-id],.pill,.inspect,.edbar,.menu,dialog,#toasts,.grip,[data-part],#spaces,#dots,.peek')) return; if (sel.size || part) { sel.clear(); part = null; api.renderGrid(); draw(); } };
  addEventListener('pointerdown', away, true);
  // The page moves aside when the panel would cover what is being changed.
  let pushed = 0; function push(n) { if (n === pushed) return; pushed = n; api.root.style.setProperty('--push', n + 'px'); }
  function makeRoom() { if (pane.hidden || innerWidth < 900) return push(0); const w = $('wrap').getBoundingClientRect(), L = w.left + pushed, R = w.right + pushed, need = R - (innerWidth - 408), el = one() && api.tile(one().id)?.getBoundingClientRect(), must = el ? el.right + pushed - (innerWidth - 408) : 0; push(Math.round(clamp(need, 0, Math.max(0, L - 20, must)))); }

  // ---------- Changing ----------
  const change = (fn, label = '') => { mark = label; return mutateItems(l => { const now = Date.now(); for (const id of sel) { const it = byId(id, l); if (!it) continue; const o = structuredClone(it.opt || {}); fn(it, o); const c = cleanOpt(o); if (c) it.opt = c; else delete it.opt; for (const k in it) if (it[k] === undefined) delete it[k]; it.updatedAt = now; } }); };
  const putLook = (k, v) => change((it, o) => { o.look = { ...o.look, [k]: v }; }, 'look' + k);
  async function remove() { const ids = [...sel]; if (!ids.length) return; sel.clear(); mark = 'del' + Date.now(); await mutateItems(l => { const now = Date.now(); for (const i of l) if (ids.includes(i.id) || ids.includes(i.parentId)) { i.deletedAt = now; i.updatedAt = now; } }); api.renderGrid(true); draw(); }
  const refill = () => setTimeout(draw, 40);

  // ---------- Panel ----------
  const isPill = i => !!i.zone, isWide = i => !i.zone && i.type !== 'head' && !!api.sizeOf(i), kindOf = i => i.type === 'head' ? 'allHeads' : isPill(i) ? 'allPills' : isWide(i) ? 'allWidgets' : 'allIcons';
  function draw() {
    if (shut) return; const list = items(); if (!list.length && !part) { pane.hidden = true; push(0); return; }
    const it = list[0], many = list.length > 1, top = pane.querySelector('.ibody')?.scrollTop || 0, was = pane.dataset.key, key = part || list.map(i => i.id).join() + tab + codeOn; pane.hidden = false; pane.dataset.key = key;
    const tabs = part ? [] : [['content', 'tContent'], ['look', 'tLook'], ['rules', 'tRules'], ['tap', 'tTap']];
    const body = part ? partPane(part) : codeOn ? codePane(it) : { content: contentPane, look: lookPane, rules: rulesPane, tap: tapPane }[tab](it, list);
    pane.replaceChildren(h('div', { class: 'ihead' }, h('div', {}, h('h2', {}, part ? t('part_' + part) : many ? t('severalOn', { n: list.length }) : it.title || t(KIND[it.type])), h('small', {}, part ? t('kPart') : many ? t('severalHint') : t(KIND[it.type]) + (it.entity ? ' · ' + it.entity : ''))),
      !part && !many && h('button', { type: 'button', class: 'btn2 codebtn', 'aria-pressed': String(codeOn), onclick: () => { codeOn = !codeOn; scope = 'one'; draw(); } }, svg(codeOn ? 'back' : 'code'), t(codeOn ? 'back' : 'code')), h('button', { type: 'button', class: 'iconbtn', 'aria-label': t('close'), onclick: () => { sel.clear(); part = null; api.renderGrid(); draw(); } }, svg('close'))),
      !codeOn && tabs.length ? h('div', { class: 'itabs', role: 'tablist' }, tabs.map(([k, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; draw(); } }, t(l)))) : '',
      h('div', { class: 'ibody' }, body), part ? '' : h('div', { class: 'ifoot' }, h('button', { type: 'button', class: 'btn2', onclick: async () => { const ids = []; for (const x of [...sel]) ids.push(await api.duplicate(x)); sel.clear(); ids.forEach(x => sel.add(x)); api.renderGrid(true); draw(); } }, svg('copy'), t('duplicate')), h('button', { type: 'button', class: 'btn2 danger', onclick: remove }, svg('trash'), t('del'))));
    if (was === key) pane.querySelector('.ibody').scrollTop = top; makeRoom();
  }
  const field = (label, value, run, { hint = '', test, area, list } = {}) => {
    const msg = h('small', { class: 'imsg', role: 'alert' }), id = 'f' + Math.random().toString(36).slice(2, 8), go = debounce(run, 220), inp = h(area ? 'textarea' : 'input', { id, ...(!area && { type: 'text' }), ...(area && { rows: 2 }), value: value || '', placeholder: hint, spellcheck: false, autocomplete: 'off', oninput: e => { const b = test?.(e.target.value) ?? null; msg.textContent = b === null ? '' : t('c_formula', { n: '', x: b }).replace(/^[^:]+: /, '').replace(/^./, c => c.toUpperCase()); go(e.target.value); } });
    if (list) inp.setAttribute('list', list); return h('div', { class: 'ofield' }, h('label', { htmlFor: id }, label), inp, msg);
  };
  const deviceList = () => { const d = h('datalist', { id: 'devices' }); if (!linkOf('homeassistant').length) return d; const fill = () => d.replaceChildren(...devices.map(s => h('option', { value: s.entity }, s.name))); if (devices) fill(); else listDevices().then(l => { devices = l; fill(); }).catch(() => {}); return d; };
  const deviceSelect = (now, run, first, reset) => { const s = h('select', { 'aria-label': t('device') }, h('option', { value: '' }, first)); const fill = () => { s.append(...devices.map(x => h('option', { value: x.entity, selected: x.entity === now }, x.name))); if (now && !devices.some(x => x.entity === now)) s.append(h('option', { value: now, selected: true }, now)); }; if (devices) fill(); else if (linkOf('homeassistant').length) listDevices().then(l => { devices = l; fill(); }).catch(() => {}); s.onchange = () => { run(s.value); if (reset) s.value = ''; }; return s; };

  function contentPane(it, list) {
    const many = list.length > 1, o = it.opt || {}, out = [], can = ['link', 'ha', 'card', 'folder'].includes(it.type), sizes = it.zone ? [] : api.canSize(it), flat = it.type === 'head';
    if (!many) out.push(field(t('name'), it.title, v => change(x => { x.title = v.slice(0, 200); }, 'name')));
    if (!many && it.type === 'ha') out.push(field(t('device'), it.entity, v => { if (/^[a-z_]+\.[a-z0-9_]+$/.test(v) && v !== it.entity) { change(x => { x.entity = v; }, 'dev').then(() => api.lab(true)); } }, { list: 'devices' }), deviceList());
    if (!many && it.type === 'link') out.push(row(t('editAddress'), h('button', { type: 'button', class: 'btn2 w', onclick: () => api.editDialog(byId(it.id)) }, t('change'))));
    if (it.type === 'wall') { const src = o.src || 'soon', ok = canWall(); out.push(h('div', { class: 'ofield' }, h('label', {}, t('whatPosters')), h('select', { 'aria-label': t('whatPosters'), onchange: e => { const v = e.target.value; change((x, y) => { y.src = v; }).then(() => { api.lab(true); refill(); }); } }, [['soon', 'srcSoon'], ['now', 'srcNow'], ['continue', 'srcContinue'], ['watchlist', 'srcWatchlist'], ['asks', 'srcAsks']].map(([v, k]) => h('option', { value: v, selected: v === src }, t(k)))), !ok[src] && h('small', { class: 'note tight' }, t('needService', { n: { soon: 'Sonarr / Radarr', asks: 'Seerr', now: 'CrossWatch / Tautulli', continue: 'CrossWatch', watchlist: 'CrossWatch' }[src] })))); }
    if (['ha', 'card', 'head'].includes(it.type)) {
      const box = field(t('stateText'), o.text, v => change((x, y) => { y.text = v; }, 'text'), { hint: it.type === 'ha' ? t('stateHint') : '', test: checkText, area: true });
      out.push(box, field(t('secondLine'), o.second, v => change((x, y) => { y.second = v; }, 'second'), { test: checkText }));
      if (linkOf('homeassistant').length) out.push(h('div', { class: 'ofield' }, h('label', {}, t('putValue')), deviceSelect('', e => { if (!e) return; const ta = box.querySelector('textarea'), num = devices.find(d => d.entity === e), on = /^(light|switch|fan|input_boolean)\./.test(e), had = /\{\{ on\(([^)]*)\) \}\}/.exec(ta.value); const put = on ? had ? null : `{{ on("${e}") }}` : `{{ states("${e}")${num?.unit ? ' | round(1)' : ''} }}${num?.unit ? ' ' + num.unit : ''}`; if (put === null) ta.value = ta.value.replace(had[0], `{{ on(${had[1]}, "${e}") }}`); else ta.setRangeText(put, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }, t('chooseDevice'), true)));
    }
    if (it.type !== 'link' && it.type !== 'folder' && it.type !== 'wall') out.push(field(t('iconName'), it.glyph, v => { if (!v || /^[a-z0-9-]+:[a-z0-9-]+$/.test(v)) change(x => { x.glyph = v || undefined; }, 'glyph'); }, { hint: t('iconHint') }));
    if (can) out.push(row(t('placeAt'), seg([['', t('onPage')], ['bar', t('onBar')], ['foot', t('onFoot')]], it.zone || '', async v => { const n = api.clone(); for (const id of sel) { const x = byId(id, n); if (x && ['link', 'ha', 'card', 'folder'].includes(x.type)) { delete x.pos; api.moveTo(n, id, null, 1e6, v || undefined); } } await api.commit(n); if (!v) api.page(Math.max(0, api.pageOf(it.id))); api.renderGrid(true); refill(); })));
    if (it.zone) out.push(row(t('onlyHere'), flick(o.here, v => change((x, y) => { y.here = v; x.space = S.space; }), t('onlyHere'))));
    if (sizes.length) out.push(h('div', { class: 'ofield' }, h('label', {}, t('size')), seg([...(['card', 'wall'].includes(it.type) ? [] : [['', flat ? t('fullWidth') : '1×1']]), ...sizes.map(z => [z, flat ? '×' + api.dim(z)[0] : api.dim(z).join('×')])], it.size || (it.type === 'card' ? 'w' : it.type === 'wall' ? 'x' : ''), v => change(x => { x.size = v || undefined; if (!v) x.auto = undefined; }).then(() => { api.lab(true); refill(); }))));
    if (it.type === 'ha' && it.size && !it.zone) out.push(row(t('growActive'), flick(it.auto, v => change(x => { x.auto = v || undefined; }), t('growActive'))));
    if (can || it.type === 'head') out.push(h('div', { class: 'oblock' }, it.type !== 'head' && row(t('showName'), flick(!o.noName, v => change((x, y) => { y.noName = !v; }), t('showName'))), it.type === 'ha' && row(t('showState'), flick(!o.noState, v => change((x, y) => { y.noState = !v; }), t('showState'))), it.type !== 'link' && row(t('showIcon'), flick(!o.noIcon, v => change((x, y) => { y.noIcon = !v; }), t('showIcon'))), it.type === 'ha' && /^(person|media_player)\./.test(it.entity) && row(t('showPhoto'), flick(o.photo !== false, v => change((x, y) => { y.photo = v ? undefined : false; }), t('showPhoto')))));
    if (can) out.push(row(t('ownPic'), h('button', { type: 'button', class: 'btn2 w', onclick: async () => { if (o.img) return change((x, y) => { y.img = undefined; }).then(refill); const [f] = await pickFile('image/*'); if (!f) return; try { const id = await putIcon((await shrink(f, 900)).blob); await change((x, y) => { y.img = id; }); refill(); } catch { toast(t('badImage')); } } }, t(o.img ? 'removePic' : 'choosePic'))));
    return out;
  }
  function lookPane(it, list) {
    const l = it.opt?.look || {}, k = kindOf(it), copyTo = async (test, label) => { const look = byId(it.id).opt?.look; let n = 0; mark = 'copy' + Date.now(); await mutateItems(all => { const now = Date.now(); for (const x of all) { if (x.deletedAt || x.type === 'space' || sel.has(x.id) || !test(x)) continue; const c = cleanOpt({ ...x.opt, look }); if (c) x.opt = c; else delete x.opt; x.updatedAt = now; n++; } }); toast(t('copied2', { n: t(label).toLowerCase() }) + ` (${n})`, null, null, 2500); };
    const near = x => !x.parentId && kindOf(x) === k && (x.zone ? true : (x.space ?? null) === (it.space ?? null));
    return [...lookControls(l, putLook, { pic: it.type === 'ha' || !!it.opt?.img, wide: isPill(it) }), h('div', { class: 'oblock' }, h('b', {}, t('copyTo')), h('div', { class: 'obtns' }, h('button', { type: 'button', class: 'btn2', onclick: () => copyTo(near, k) }, t(k)), h('button', { type: 'button', class: 'btn2', onclick: () => { clip = structuredClone(byId(it.id).opt?.look || {}); toast(t('lookKept'), null, null, 3000); refill(); } }, t('copyLook')), clip && h('button', { type: 'button', class: 'btn2', onclick: () => change((x, y) => { y.look = clip; }).then(refill) }, t('pasteLook')))), h('button', { type: 'button', class: 'link', onclick: () => change((x, y) => { y.look = undefined; }).then(refill) }, t('resetLook'))];
  }
  const RULE = /^(?:state|states\("([\w.]+)"\)) (==|!=|>|<) (?:"([^"]*)"|(-?\d+(?:\.\d+)?))$/;
  function rulesPane(it) {
    const rules = it.opt?.rules || [], put = (i, p, label) => change((x, y) => { y.rules = [...(y.rules || [])]; y.rules[i] = { ...y.rules[i], ...p }; }, 'rule' + i + label), base0 = it.type === 'ha' ? 'state == "on"' : 'states("sun.sun") == "below_horizon"';
    return [h('p', { class: 'note tight' }, t('rulesWhy')), ...rules.map((r, i) => {
      const m = RULE.exec(r.if), dev = m?.[1] || '', op = m ? m[2] : 'own', val = m ? m[3] ?? m[4] : '', build = (d, o, v) => put(i, { if: `${d ? `states("${d}")` : 'state'} ${o} ${['>', '<'].includes(o) || /^-?\d+(\.\d+)?$/.test(v) ? +v || 0 : JSON.stringify(v.replace(/"/g, ''))}` }, 'if');
      const v = h('input', { type: 'text', value: val, 'aria-label': t('stateText'), spellcheck: false, oninput: debounce(() => build(dev, op, v.value), 250) });
      return h('div', { class: 'orule' }, h('div', { class: 'orhead' }, h('b', {}, t('when')), h('button', { type: 'button', class: 'iconbtn', title: t('delRule'), 'aria-label': t('delRule'), onclick: () => change((x, y) => { y.rules = y.rules.filter((_, n) => n !== i); }).then(refill) }, svg('trash'))),
        op !== 'own' && deviceSelect(dev, d => build(d, op, v.value) && refill(), it.type === 'ha' ? t('thisOne') : t('chooseDevice')), h('div', { class: 'ocond' }, h('select', { 'aria-label': t('when'), onchange: e => { e.target.value === 'own' ? put(i, { if: '(' + r.if + ')' }, 'if').then(refill) : (op === 'own' ? put(i, { if: base0 }, 'if') : build(dev, e.target.value, v.value)).then(refill); } }, [['==', 'opIs'], ['!=', 'opNot'], ['>', 'opMore'], ['<', 'opLess'], ['own', 'opOwn']].map(([a, b]) => h('option', { value: a, selected: a === op }, t(b)))), op !== 'own' && v),
        op === 'own' && field('', r.if, x => { if (check(x) === null) put(i, { if: x }, 'if'); }, { test: check, area: true }),
        row(t('hideIt'), flick(r.hide, x => put(i, { hide: x || undefined }, 'hide'), t('hideIt'))), field(t('stateText'), r.text, x => put(i, { text: x || undefined }, 'text'), { test: checkText }),
        colours(t('lBg'), r.look?.bg, x => put(i, { look: { ...rulesNow(it, i).look, bg: x } }, 'bg'), [['none', t('noneC')]]), colours(t('lLine'), r.look?.line, x => put(i, { look: { ...rulesNow(it, i).look, line: x } }, 'line')), colours(t('lFg'), r.look?.fg, x => put(i, { look: { ...rulesNow(it, i).look, fg: x } }, 'fg')), slider(t('lO'), r.look?.o ?? 100, [10, 100], '%', x => put(i, { look: { ...rulesNow(it, i).look, o: x } }, 'o')));
    }), h('button', { type: 'button', class: 'btn2 w', onclick: () => change((x, y) => { y.rules = [...(y.rules || []), { if: base0 }]; }).then(refill) }, svg('plus'), t('addRule'))];
  }
  const rulesNow = (it, i) => byId(it.id)?.opt?.rules?.[i] || {};
  function tapPane(it) {
    const lock = /^(lock|alarm_control_panel)\./.test(it.entity || ''), rows = [['tap', 'aTap'], ['hold', 'aHold'], ['dbl', 'aDbl']];
    return [lock && h('p', { class: 'note tight' }, t('viewOnly')), ...rows.map(([k, l]) => {
      const a = it.opt?.[k] || { do: 'default' }, put = (p, label = '') => change((x, y) => { y[k] = { ...(y[k] || {}), ...p }; }, k + label), draft = drafts[it.id + k] || a;
      const pickDo = v => { drafts[it.id + k] = { ...a, do: v }; if (v === 'default') { delete drafts[it.id + k]; change((x, y) => { y[k] = undefined; }).then(refill); } else if (v === 'url' || v === 'service') draw(); else put({ do: v }).then(refill); };
      return h('div', { class: 'orule' }, h('div', { class: 'ofield' }, h('label', {}, t(l)), h('select', { 'aria-label': t(l), onchange: e => pickDo(e.target.value) }, ACTIONS.filter(v => (v !== 'service' || linkOf('homeassistant').length) && (v !== 'toggle' || (it.type === 'ha' && !lock)) && (v !== 'default' || k === 'tap' || true)).map(v => h('option', { value: v, selected: v === draft.do }, v === 'default' && k !== 'tap' ? t('do_none') : t('do_' + v))).filter((o, i, all) => !(k !== 'tap' && o.value === 'none')))),
        draft.do === 'url' && field(t('address'), a.url, v => change((x, y) => { y[k] = { do: 'url', url: v }; }, k), { hint: 'https://' }),
        draft.do === 'service' && [field(t('actName'), a.service, v => { drafts[it.id + k] = { ...draft, service: v }; change((x, y) => { y[k] = { ...y[k], ...draft, do: 'service', service: v }; }, k); }, { hint: 'scene.turn_on' }), h('div', { class: 'ofield' }, h('label', {}, t('actOn')), deviceSelect(a.entity || '', e => { drafts[it.id + k] = { ...drafts[it.id + k], do: 'service', entity: e }; put({ do: 'service', entity: e }); }, it.type === 'ha' ? t('thisOne') : t('chooseDevice')))]);
    })];
  }
  const drafts = {};
  // ---------- Fixed parts ----------
  const HIDE = { clock: { clock: 'off' }, date: { date: false }, weather: { weather: false }, solar: { solarChip: false }, search: { showSearch: false } };
  function partPane(p) {
    const s = S.settings, set = x => setSettings(x).then(refill), at = s.head.indexOf(p), swap = d => { const l = [...s.head]; const [x] = l.splice(at, 1); l.splice(clamp(at + d, 0, l.length), 0, x); set({ head: l }); };
    return [p === 'clock' && [h('div', { class: 'ofield' }, h('label', {}, t('secClock')), seg([['24', t('v_24')], ['12', t('v_12')]], s.clock, v => set({ clock: v }))), row(t('seconds'), flick(s.seconds, v => set({ seconds: v }), t('seconds')))], p === 'weather' && row(t('unit') === 'unit' ? '°C / °F' : t('unit'), seg([['c', '°C'], ['f', '°F']], s.unit, v => set({ unit: v }))),
      p === 'bar' && h('div', { class: 'ofield' }, h('label', {}, t('barPlace')), seg([['beside', t('v_beside')], ['row', t('v_row')]], s.barPlace, v => set({ barPlace: v }))),
      row(t('order2'), h('div', { class: 'obtns' }, h('button', { type: 'button', class: 'btn2', disabled: at <= 0, onclick: () => swap(-1) }, t('earlier')), h('button', { type: 'button', class: 'btn2', disabled: at >= s.head.length - 1, onclick: () => swap(1) }, t('later')))),
      HIDE[p] && h('button', { type: 'button', class: 'btn2 danger w', onclick: () => { part = null; setSettings(HIDE[p]).then(refill); } }, svg('trash'), t('del'))];
  }
  // ---------- Code ----------
  function codePane(it) {
    const all = scope === 'bar' ? zoneItems(it.zone || 'bar') : scope === 'page' ? childrenOf(null) : null, make = share => all ? pageCode(all.map(i => byId(i.id)), share) : toCode(byId(it.id), share);
    const msg = h('p', { class: 'imsg', role: 'status' }), ta = h('textarea', { class: 'ocode', spellcheck: false, 'aria-label': t('code'), value: make(), rows: 20 }), num = h('pre', { class: 'onum', 'aria-hidden': 'true' }), count = bad => num.replaceChildren(...ta.value.split('\n').map((_, i) => h('span', { class: i + 1 === bad ? 'bad' : '' }, String(i + 1))));
    const say = e => { const known = e instanceof CodeError; msg.textContent = known ? t('c_' + e.code, { n: e.line, x: e.extra }) : String(e.message || e); msg.classList.add('bad'); count(known ? e.line : 0); };
    const run = debounce(async () => { try { if (all) await putAll(ta.value, all); else { const f = fromCode(ta.value, byId(it.id)); mark = 'code'; await change0(it.id, f); } msg.textContent = t('codeOk'); msg.classList.remove('bad'); count(); } catch (e) { say(e); } }, 350);
    ta.addEventListener('input', () => { count(); run(); }); ta.addEventListener('scroll', () => { num.scrollTop = ta.scrollTop; }); ta.addEventListener('keydown', e => { if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); } e.stopPropagation(); }); count();
    return [seg([['one', t('scopeOne')], ['bar', t('scopeBar')], ['page', t('scopePage')]], scope, v => { scope = v; draw(); }), h('div', { class: 'ocodebox' }, num, ta), msg, h('p', { class: 'note tight' }, t('codeWhy')), h('div', { class: 'obtns' }, h('button', { type: 'button', class: 'btn2', onclick: () => navigator.clipboard.writeText(ta.value).then(() => toast(t('copied'), null, null, 1800)) }, t('copyCode')), h('button', { type: 'button', class: 'btn2', onclick: () => navigator.clipboard.writeText(make(true)).then(() => toast(t('shareNote'), null, null, 2500)) }, t('shareCode')))];
  }
  const assign = (it, f) => { for (const k of ['title', 'entity', 'url', 'size', 'auto', 'glyph', 'opt']) { if (f[k] === undefined) delete it[k]; else it[k] = f[k]; } it.type = f.type; if (!it.opt) delete it.opt; if (it.type === 'ha' || it.type === 'link') it.icon ||= letterIcon(it.title); it.updatedAt = Date.now(); };
  const change0 = async (id, f) => { const here = byId(id), z = f.zone || undefined, move = (here.zone || undefined) !== z; await mutateItems(l => { const it = byId(id, l); if (it) { assign(it, { ...f, opt: cleanOpt({ ...f.opt, here: it.opt?.here, noName: it.opt?.noName, noState: it.opt?.noState, noIcon: it.opt?.noIcon }) }); if (move) { if (z) it.zone = z; else delete it.zone; it.order = 1e6; } } }); if (here.type === 'ha' || f.type === 'ha') api.lab(true); };
  // A whole bar or page: existing elements keep their place in the list and their icon, missing ones are removed (and can be undone).
  async function putAll(src, all) {
    const c = load(src); if (!Array.isArray(c)) { if (src.trim()) throw new CodeError(1, 'many'); }
    const left = all.map(i => byId(i.id)), want = [].concat(Array.isArray(c) ? c : []).map(x => { const f = fieldsOf(x), i = left.findIndex(o => o && o.type === f.type && (f.type === 'ha' ? o.entity === f.entity : f.type === 'link' ? o.url === f.url : o.title === f.title)); let o = null; if (i >= 0) { o = left[i]; left[i] = null; } return { f, o }; });
    const zone = scope === 'bar' ? all[0]?.zone || 'bar' : undefined; mark = 'code';
    await mutateItems(l => { const now = Date.now(); want.forEach(({ f, o }, n) => { let it = o && byId(o.id, l); if (!it) { if (f.type === 'folder') return; it = { id: uid(), parentId: null, space: S.space, deletedAt: null }; l.push(it); } assign(it, { ...f, opt: cleanOpt({ ...f.opt, here: it.opt?.here, noName: it.opt?.noName, noState: it.opt?.noState, noIcon: it.opt?.noIcon, img: it.opt?.img }) }); const z = f.zone || zone; if (z) it.zone = z; else delete it.zone; it.order = n; }); for (const o of left) if (o) { const it = byId(o.id, l); if (it) { it.deletedAt = now; it.updatedAt = now; } } });
    api.lab(true);
  }

  // ---------- Adding ----------
  const CWPILLS = [
    { k: 'cwStatus', icon: 'power', glyph: 'mdi:server-network', text: '{{ crosswatch("state") }}', bad: 'not crosswatch("online")' },
    { k: 'cwSync', icon: 'redo', glyph: 'mdi:sync', text: '{{ crosswatch("last_sync") }}', bad: 'crosswatch("sync_failed") > 0', say: '{{ crosswatch("sync_status") }}' },
    { k: 'cwLinks', icon: 'puzzle', glyph: 'mdi:connection', text: '{{ crosswatch("connections") }}', bad: 'crosswatch("disconnected") > 0' },
    { k: 'cwSeen', icon: 'eye', glyph: 'mdi:history', text: '{{ crosswatch("last_watched") }}' },
  ];
  function addMenu() {
    const card = (icon, title, why, run) => h('button', { type: 'button', class: 'addcard', onclick: () => { d.close(); run(); } }, h('span', { class: 'ag' }, svg(icon)), h('b', {}, title), h('small', {}, why));
    const s = S.settings, off = [['clock', s.clock === 'off', { clock: '24' }, 'timer'], ['date', !s.date, { date: true }, 'soon'], ['search', !s.showSearch, { showSearch: true }, 'search'], ['weather', !s.weather, null, 'sun'], ['solar', s.solarChip === false, { solarChip: true }, 'sun']].filter(x => x[1]);
    const d = dialog(t('addElement'), h('div', { class: 'pane addgrid' }, card('plus', t('kLink'), t('wLink'), () => api.editDialog()), card('house', t('kHa'), t('wHa'), () => linkOf('homeassistant').length && S.settings.lab ? api.pickHa() : openLab()), card('text', t('kCard'), t('wCard'), () => make({ type: 'card', title: t('kCard'), size: 'w', glyph: 'mdi:star-four-points' })), card('headline', t('kHead'), t('wHead'), () => make({ type: 'head', title: t('kHead') })), card('film', t('kWall'), t('wWall'), () => make({ type: 'wall', title: t('kWall'), size: 'x' })), off.map(([k, , p, icon]) => card(icon, t('part_' + k), t('wPart'), () => p ? setSettings(p) : openLab('extras'))),
      linkOf('crosswatch').length > 0 && s.lab && [h('h3', { class: 'addhead' }, 'CrossWatch'), [['now', 'srcNow', 'play'], ['continue', 'srcContinue', 'timer'], ['watchlist', 'srcWatchlist', 'film']].map(([v, k, icon]) => card(icon, t(k), t('wCwPoster'), () => make({ type: 'wall', title: t(k), size: 'x', opt: { src: v } }, t(k)))), CWPILLS.map(p => card(p.icon, t(p.k), t('wCwPill'), () => make({ type: 'card', zone: 'bar', title: p.k === 'cwStatus' ? 'CrossWatch' : t(p.k), glyph: p.glyph, opt: { text: p.text, rules: p.bad && [{ if: p.bad, text: p.say, look: { bg: '#b3261e', fg: '#ffffff' } }] } })))]), { cls: 'wide' });
  }
  const openLab = (tab = 'lab') => import('./settings.js').then(m => m.openSettings(tab));
  async function make(data, head) { // head: a heading that comes along above it
    const id = uid(), now = Date.now(); mark = 'add' + now; await mutateItems(l => { const at = ((data.zone ? zoneItems(data.zone, l) : childrenOf(null, l)).at(-1)?.order ?? -1) + 1, base = { parentId: null, space: S.space, deletedAt: null, updatedAt: now, ...(!data.zone && hereNow() != null && { pg: hereNow() }) }; if (head) l.push({ id: uid(), ...base, type: 'head', title: head, order: at }); l.push({ id, ...base, ...data, order: at + (head ? 1 : 0) }); });
    if (!data.zone) api.page(Math.max(0, api.pageOf(id))); tab = 'content'; codeOn = false; sel.clear(); sel.add(id); part = null; api.renderGrid(true); draw(); api.lab(true); pane.querySelector('input,textarea')?.select();
  }
  bar();
  return { pick, changed, undo, remove, done, after: () => { if (!pane.hidden && !document.body.classList.contains('dragging')) makeRoom(); document.querySelectorAll('#top>[data-part]').forEach(e => e.classList.toggle('picked', e.dataset.part === part)); },
    escape: () => { if (sel.size || part) { sel.clear(); part = null; api.renderGrid(); draw(); } else done(); } };
}
