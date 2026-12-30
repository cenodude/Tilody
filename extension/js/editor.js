// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Form to add and edit, used by the start page and the toolbar button.
import { S, addItem, updateItem, childrenOf, spaces } from './store.js';
import { h, svg, safeUrl, titleOf, letterIcon, debounce, hasOrigins, originPattern, inkOn } from './util.js';
import { findIcons, searchIcons } from './icons.js';
import { makeIcon, putIcon, iconUrl } from './images.js';
import { t } from './i18n.js';
import { isLocalUrl } from './status.js';

// Draws an icon tile wherever an icon is shown.
export function iconEl(icon, src) {
  const el = h('span', { class: 'ico', style: { '--tile': icon.background || '#fff' } });
  if (icon.kind === 'image') {
    const im = h('img', { alt: '', draggable: false, style: { '--pad': (icon.padding ?? 16) + '%' } });
    if (icon.px && icon.px < 64) { im.classList.add('small'); im.style.setProperty('--px', icon.px + 'px'); }
    if (src) im.src = src; else iconUrl(icon.blobId).then(u => { if (u) im.src = u; });
    el.append(im);
  } else {
    const n = [...(icon.text || '?')].length;
    el.append(h('span', { class: 'letter', style: { color: inkOn(icon.background || '#555555'), '--n': Math.max(1, n * 0.62) } }, icon.text || '?'));
  }
  return el;
}

export async function mountEditor(host, { item, url = '', title = '', extra = [], parentId = null, popup = false, onDone, onCancel }) {
  let results = [], chosen = item ? { ...item.icon } : null, picked = !!item, nameTouched = !!(item || title), busy = false, ctl = null, chosenSrc = null, last = '', shown = '', seen = new Set();
  const objUrls = new Map(), srcOf = c => { if (!objUrls.has(c.id)) objUrls.set(c.id, URL.createObjectURL(c.blob)); return objUrls.get(c.id); };
  const current = () => chosen || letterIcon(name.value || titleOf(safeUrl(addr.value) || ''));

  const addr = h('input', { type: 'text', inputMode: 'url', value: item?.url || url, placeholder: t('addressHint'), spellcheck: false, autocomplete: 'off' });
  const name = h('input', { type: 'text', value: item?.title || title, maxLength: 200, autocomplete: 'off' });
  const where = item ? item.parentId ? 'f:' + item.parentId : 's:' + (item.space || '') : parentId ? 'f:' + parentId : 's:' + (S.space || '');
  const rooms = [{ id: null, title: S.settings.homeTitle || t('home') }, ...spaces()], opt = (v, l) => h('option', { value: v, selected: v === where }, l);
  const inside = r => [opt('s:' + (r.id || ''), rooms.length > 1 ? r.title : t('noFolder')), childrenOf(null, S.items, r.id).filter(i => i.type === 'folder').map(f => opt('f:' + f.id, (rooms.length > 1 ? '\u2003' : '') + f.title))];
  const folder = h('select', {}, rooms.map(inside));
  const away = h('input', { type: 'text', inputMode: 'url', value: item?.away || '', placeholder: 'https://…', spellcheck: false, autocomplete: 'off' }), awayRow = h('label', { hidden: true }, h('span', {}, t('away')), away);
  const msg = h('p', { class: 'msg', role: 'alert' }), note = h('p', { class: 'note' });
  const preview = h('div', { class: 'preview' }), grid = h('div', { class: 'choices', role: 'listbox', 'aria-label': t('icon') }), status = h('p', { class: 'status', role: 'status' });
  const find = h('input', { type: 'search', placeholder: t('searchIcon'), 'aria-label': t('searchIcon') });
  const all = h('input', { type: 'checkbox' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const imgUrl = h('input', { type: 'text', inputMode: 'url', placeholder: 'https://…', 'aria-label': t('imgUrl') });
  const letter = h('input', { type: 'text', maxLength: 8, class: 'short', spellcheck: false, 'aria-label': t('letter') });
  const color = h('input', { type: 'color', 'aria-label': t('tile') });
  const margin = h('input', { type: 'range', min: 0, max: 30, 'aria-label': t('margin') });
  // Only asks for access to the one domain that is being added.
  const allowBtn = h('button', { type: 'button', class: 'btn', onclick: () => {
    chrome.permissions.request({ origins: [originPattern(safeUrl(addr.value))] }).then(ok => { if (ok) { allow.hidden = true; last = ''; lookup(); } }).catch(() => {});
  } });
  const allow = h('div', { class: 'allow', hidden: true }, allowBtn, h('small', {}, t('siteIconsWhy')));
  async function offerSite(u) {
    const o = !popup && u && originPattern(u);
    allow.hidden = !o || await hasOrigins([o]);
    if (o) allowBtn.textContent = t('siteIcons', { n: new URL(u).hostname.replace(/^www\./, '') });
  }

  function paint() {
    const ic = current();
    const key = ic.kind + (ic.id || ic.blobId || ''), el = iconEl(ic, chosenSrc); if (shown && shown !== key) el.classList.add('fresh'); shown = key;
    preview.replaceChildren(el, h('span', {}, name.value || ' '));
    if (/^#[0-9a-f]{6}$/i.test(ic.background)) color.value = ic.background;
    margin.value = ic.padding ?? 0; margin.closest('label').hidden = ic.kind !== 'image';
    if (document.activeElement !== letter) letter.value = ic.kind === 'letter' ? ic.text : '';
  }
  function choose(c, byUser) {
    chosen = { kind: 'image', id: c.id, source: c.source, background: c.background, padding: c.padding, px: Math.min(c.px, 192), blob: c.blob };
    chosenSrc = srcOf(c); if (byUser) picked = true;
    paint(); drawChoices();
  }
  function drawChoices() {
    const have = chosen?.id || chosen?.blobId;
    grid.replaceChildren(...results.map(c => h('button', { type: 'button', class: 'choice' + (seen.has(c.id) ? '' : ' fresh'), role: 'option', 'aria-selected': String(c.id === have), title: t('src_' + c.source), onclick: () => choose(c, true) },
      iconEl({ kind: 'image', background: c.background, padding: c.padding, px: c.px }, srcOf(c)), h('small', {}, t('src_' + c.source)))));
    results.forEach(c => seen.add(c.id));
  }
  async function lookup() {
    const u = safeUrl(addr.value), key = u + '|' + name.value;
    note.textContent = u && S.items.some(i => !i.deletedAt && i.url === u && i.id !== item?.id) ? t('exists') : '';
    offerSite(u); awayRow.hidden = !(away.value || (u && isLocalUrl(u)));
    if (!u) { status.textContent = t('pickHint'); return; }
    if (!nameTouched) name.value = titleOf(u);
    paint();
    if (last === u + '|' + name.value || key === last) return;
    last = u + '|' + name.value;
    ctl?.abort(); const me = ctl = new AbortController();
    busy = true; results = []; drawChoices(); status.textContent = t('searching');
    const got = await findIcons({ url: u, title: name.value, extra, signal: me.signal, onFound: r => {
      if (me.signal.aborted) return;
      results = r; if (!picked) choose(r[0], false); else drawChoices();
    } });
    if (me.signal.aborted) return;
    busy = false; status.textContent = got.length ? '' : t('noIcons');
    if (!got.length && !picked) { chosen = null; chosenSrc = null; paint(); }
  }
  async function freeSearch() {
    const q = find.value.trim(); if (q.length < 2) return;
    ctl?.abort(); const me = ctl = new AbortController();
    busy = false; results = []; drawChoices(); status.textContent = t('searching');
    const r = await searchIcons(q, { all: all.checked, signal: me.signal, onFound: x => { if (!me.signal.aborted) { results = x; drawChoices(); } } });
    if (!me.signal.aborted) status.textContent = r.found.length ? '' : r.offline ? t('offline') : t('noHits', { n: q });
  }
  async function useBlob(b) {
    try { const ic = { ...await makeIcon(b), source: 'upload' }; results = [ic, ...results.filter(x => x.id !== ic.id)]; msg.textContent = ''; choose(ic, true); }
    catch { msg.textContent = t('badImage'); }
  }
  const slow = debounce(lookup, 500), slowFind = debounce(freeSearch, 450);
  addr.addEventListener('input', () => { msg.textContent = ''; slow(); });
  name.addEventListener('input', () => { nameTouched = true; paint(); slow(); });
  find.addEventListener('input', slowFind); all.addEventListener('change', freeSearch);
  file.addEventListener('change', () => file.files[0] && useBlob(file.files[0]));
  imgUrl.addEventListener('change', async () => {
    const u = safeUrl(imgUrl.value); if (!u) return;
    try { useBlob(await (await fetch(u, { credentials: 'omit' })).blob()); }
    catch { // the server does not allow downloading without permission
      const ok = await chrome.permissions.request({ origins: [new URL(u).origin.replace(/:\d+$/, '') + '/*'] }).catch(() => false);
      if (ok) try { useBlob(await (await fetch(u)).blob()); } catch { msg.textContent = t('badImage'); } else msg.textContent = t('badImage');
    }
  });
  letter.addEventListener('input', () => {
    const txt = letter.value.trim(); if (!txt) return;
    chosen = { kind: 'letter', text: txt, background: chosen?.kind === 'letter' ? chosen.background : letterIcon(name.value).background }; chosenSrc = null; picked = true; paint(); drawChoices();
  });
  color.addEventListener('input', () => { chosen = { ...current(), background: color.value }; picked = true; paint(); });
  margin.addEventListener('input', () => { if (chosen) { chosen = { ...chosen, padding: +margin.value }; picked = true; paint(); } });

  const form = h('form', { class: 'editor', novalidate: true },
    h('div', { class: 'top' }, preview, h('div', { class: 'fields' },
      h('label', {}, h('span', {}, t('address')), addr), h('label', {}, h('span', {}, t('name')), name),
      folder.options.length > 1 && h('label', {}, h('span', {}, t('placeIn')), folder), awayRow)),
    msg, note,
    h('h3', {}, t('icon')), grid, status, allow,
    h('div', { class: 'row' }, h('span', { class: 'field' }, svg('search'), find), h('label', { class: 'check' }, all, t('allSets'))),
    h('details', { class: 'custom' }, h('summary', {}, t('customise')), h('div', { class: 'row wrap' },
      h('label', { class: 'inline' }, t('tile'), color), h('label', { class: 'inline' }, t('margin'), margin), h('label', { class: 'inline' }, t('letter'), letter)),
    h('div', { class: 'row wrap' }, h('button', { type: 'button', class: 'btn', onclick: () => file.click() }, svg('upload'), t('upload')), h('small', {}, t('orPaste')), file,
      !popup && h('label', { class: 'inline grow' }, t('imgUrl'), imgUrl))),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: onCancel }, t('cancel')), h('button', { type: 'submit', class: 'btn main' }, item ? t('save') : t('addShort'))));
  form.addEventListener('paste', e => { const f = [...e.clipboardData.files].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); useBlob(f); } });
  form.addEventListener('dragover', e => { e.preventDefault(); form.classList.add('drop'); });
  form.addEventListener('dragleave', () => form.classList.remove('drop'));
  form.addEventListener('drop', e => { e.preventDefault(); form.classList.remove('drop'); const f = e.dataTransfer.files[0]; if (f) useBlob(f); });
  find.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); freeSearch(); } });

  let saving = false;
  form.addEventListener('submit', async e => {
    e.preventDefault(); if (saving) return;
    const u = safeUrl(addr.value);
    if (!u) { msg.textContent = t('badUrl'); addr.focus(); return; }
    const out = !awayRow.hidden && away.value.trim() ? safeUrl(away.value) : null;
    if (!awayRow.hidden && away.value.trim() && !/^https?:/i.test(out || '')) { msg.textContent = t('badUrl'); away.focus(); return; }
    if (out && !popup) chrome.permissions.request({ origins: [originPattern(u)] }).catch(() => {}); // needed to notice whether we are at home
    saving = true;
    const ttl = name.value.trim() || titleOf(u);
    let icon = chosen;
    if (icon?.blob) icon = { kind: 'image', blobId: await putIcon(icon.blob), source: icon.source, background: icon.background, padding: icon.padding, px: icon.px };
    else if (!icon) icon = letterIcon(ttl);
    if (busy && !picked && !chosen) icon.find = true; // zoeken loopt nog: later aanvullen
    const [k, id] = [folder.value[0], folder.value.slice(2) || null], data = { title: ttl, url: u, away: out, icon, parentId: k === 'f' ? id : null, space: k === 's' ? id : null };
    if (item) {
      if (folder.value !== where) data.order = (childrenOf(data.parentId, S.items, data.space).at(-1)?.order ?? -1) + 1;
      await updateItem(item.id, data);
    } else await addItem(data);
    ctl?.abort();
    onDone?.(data);
  });
  host.replaceChildren(form);
  paint();
  if (item) status.textContent = '';
  if (!item) addr.focus();
  lookup();
  return () => { ctl?.abort(); objUrls.forEach(u => URL.revokeObjectURL(u)); };
}
