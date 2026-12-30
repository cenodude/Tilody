// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Windows for import, export and better icons.
import { S, mutateItems, mutateList, openSpace, setSettings, cleanSettings, updateItem } from './store.js';
import { h, uid, pool, titleOf, shortTitle, letterIcon } from './util.js';
import { t, lang } from './i18n.js';
import { dialog, pickFile, toast } from './ui.js';
import { parseInfinity } from './infinity.js';
import { parseExport, storeIcons, buildExport, savePoint, combine } from './backup.js';
import { fetchRemote, remoteItems, INFINITY, toIcon, runJobs } from './jobs.js';
import { findIcons } from './icons.js';
import { iconEl } from './editor.js';
import { addPhotos } from './background-image.js';
import { fromDataUrl } from './images.js';

export async function exportFile(withPhotos) {
  const blob = new Blob([JSON.stringify(await buildExport(withPhotos))], { type: 'application/json' });
  const d = new Date(), name = `tilody-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function importFile() {
  const [f] = await pickFile('.infinity,.json,application/json'); if (!f) return;
  let j; try { j = JSON.parse(await f.text()); } catch { return toast(t('badFile')); }
  const inf = parseInfinity(j), own = inf ? null : parseExport(j);
  if (!inf && !own) return toast(t('badFile'));
  importDialog(inf || own, !!inf);
}
const radio = (name, value, label, checked) => h('label', { class: 'check' }, h('input', { type: 'radio', name, value, checked }), label);
const check = (label, checked) => { const i = h('input', { type: 'checkbox', checked }); return [i, h('label', { class: 'check' }, i, label)]; };

function importDialog(data, isInf) {
  const some = S.items.some(i => !i.deletedAt);
  const [setBox, setRow] = check(t('withSettings'), true), hasPhoto = isInf ? !!data.photo : data.photos.length > 0, [phBox, phRow] = check(t('withPhoto'), hasPhoto && !isInf);
  const body = h('form', { class: 'pane' },
    h('p', { class: 'lead' }, h('strong', {}, isInf ? t('impInfinity') : t('impOwn')), h('br'), t('impCount', { l: data.links, f: data.folders }), isInf && ' ' + t('impPages', { n: data.pages }), '.'),
    data.skipped.length > 0 && h('p', { class: 'note' }, t('impSkipped', { n: data.skipped.length, l: data.skipped.join(', ') })),
    some && radio('mode', 'merge', t('merge'), true), some && radio('mode', 'replace', t('replace'), false),
    setRow, hasPhoto && phRow, isInf && data.images > 0 && h('p', { class: 'note' }, t('impPerm', { n: data.images })),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, t('cancel')), h('button', { type: 'submit', class: 'btn main' }, t('importBtn'))));
  const d = dialog(t('impTitle'), body);
  body.addEventListener('submit', async e => {
    e.preventDefault();
    const replace = !some || body.elements.mode.value === 'replace';
    // Ask permission directly in the click, before any other wait.
    const allowed = isInf && (data.images || phBox.checked) ? await chrome.permissions.request({ origins: INFINITY }).catch(() => false) : true;
    body.replaceChildren(h('p', { class: 'status' }, '…'));
    await savePoint('import');
    if (!isInf) await storeIcons(data.icons);
    if (replace) await openSpace(null);
    const here = isInf ? S.space : null;
    await mutateItems(cur => combine(cur, data.items.map(i => here && !i.parentId ? { ...i, space: here } : i), replace));
    if (!isInf) for (const k of ['todos', 'notes']) if (data[k].length) await mutateList(k, cur => combine(cur, data[k], replace));
    if (setBox.checked) {
      await setSettings(cleanSettings(data.settings));
    }
    if (hasPhoto && phBox.checked) try {
      const blobs = isInf ? [await (await fetch(data.photo.url)).blob()] : data.photos.map(p => fromDataUrl(p.data));
      if (await addPhotos(blobs)) await setSettings({ bgSource: 'photo', ...(isInf && { blur: Math.min(30, data.photo.blur) }) });
    } catch {}
    let res = null;
    if (isInf && data.images && allowed) {
      const bar = h('progress', { max: 1, value: 0 }), txt = h('p', { class: 'status' });
      body.replaceChildren(txt, bar);
      res = await fetchRemote((a, b) => { txt.textContent = t('progress', { a, b }); bar.max = b; bar.value = a; });
    }
    const left = remoteItems();
    body.replaceChildren(...[h('p', { class: 'lead' }, t('impDone', { l: data.links, f: data.folders }), res && [h('br'), t('impIcons', { a: res.ok, b: res.total })]),
      left.length > 0 && h('p', { class: 'note' }, t('impMissing', { l: left.map(i => i.title).join(', ') })),
      h('div', { class: 'actions' }, left.length > 0 && h('button', { type: 'button', class: 'btn', onclick: () => { d.close(); improveDialog(left); } }, t('findMissing')), h('button', { type: 'button', class: 'btn main', onclick: () => d.close() }, t('done')))].filter(Boolean));
  });
}

// Pick a bookmark folder and put it on the start page.
export async function bookmarkDialog() {
  if (!await chrome.permissions.request({ permissions: ['bookmarks'] }).catch(() => false)) return toast(t('needBookmarks'));
  const found = [], links = n => (n.children || []).filter(c => c.url && /^https?:/.test(c.url));
  (function walk(n, depth) { if (n.children) { if (links(n).length) found.push({ n, depth }); n.children.forEach(c => walk(c, depth + 1)); } })((await chrome.bookmarks.getTree())[0], 0);
  const boxes = found.map(({ n }) => h('input', { type: 'checkbox', value: n.id }));
  const go = h('button', { type: 'button', class: 'btn main', onclick: async () => {
    const now = Date.now(), pick = found.filter((_, i) => boxes[i].checked); d.close(); if (!pick.length) return;
    await savePoint('bookmarks');
    await mutateItems(cur => {
      let order = Math.max(-1, ...cur.filter(i => !i.deletedAt && !i.parentId).map(i => i.order)); const add = [];
      for (const { n } of pick) {
        const fid = 'bookmark:' + n.id;
        add.push({ id: fid, type: 'folder', title: n.title || t('bookmarks'), parentId: null, space: S.space, order: ++order, updatedAt: now, deletedAt: null });
        links(n).forEach((c, i) => { const title = (c.title || titleOf(c.url)).slice(0, 200); add.push({ id: 'bookmark:' + c.id, type: 'link', title, url: c.url, icon: { ...letterIcon(title), find: true }, parentId: fid, order: i, updatedAt: now, deletedAt: null }); });
      }
      const ids = new Set(cur.filter(i => !i.deletedAt).map(i => i.id));
      return [...cur.filter(i => ids.has(i.id) || !add.some(a => a.id === i.id)), ...add.filter(a => !ids.has(a.id))];
    });
    runJobs();
  } }, t('addShort'));
  const d = dialog(t('fromBookmarks'), h('div', { class: 'pane' }, h('p', { class: 'note' }, found.length ? t('pickFolders') : t('noBookmarks')),
    found.map(({ n, depth }, i) => h('label', { class: 'check', style: { paddingLeft: Math.max(0, depth - 1) * 18 + 'px' } }, boxes[i], h('span', {}, n.title || t('bookmarks')), h('small', {}, String(links(n).length)))),
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, t('cancel')), found.length > 0 && go)));
}

// Saves the open tabs of this window as one folder.
export async function tabsDialog() {
  if (!await chrome.permissions.request({ permissions: ['tabs'] }).catch(() => false)) return toast(t('needTabs'));
  const list = (await chrome.tabs.query({ currentWindow: true })).filter(x => /^https?:/.test(x.url || ''));
  if (!list.length) return toast(t('noTabs'));
  const name = h('input', { type: 'text', maxLength: 200, value: t('tabsOf', { n: new Intl.DateTimeFormat(lang() === 'en' ? 'en-GB' : 'nl', { day: 'numeric', month: 'long' }).format(new Date()) }) });
  const boxes = list.map(() => h('input', { type: 'checkbox', checked: true })), shut = h('input', { type: 'checkbox' });
  const fav = u => { const x = new URL(chrome.runtime.getURL('/_favicon/')); x.searchParams.set('pageUrl', u); x.searchParams.set('size', '32'); return x.href; };
  const form = h('form', { class: 'pane', onsubmit: async e => {
    e.preventDefault(); const pick = list.filter((_, i) => boxes[i].checked), now = Date.now(); d.close(); if (!pick.length) return;
    const fid = uid(), title = name.value.trim() || t('newFolder');
    await mutateItems(cur => {
      const order = Math.max(-1, ...cur.filter(i => !i.deletedAt && !i.parentId).map(i => i.order)) + 1;
      cur.push({ id: fid, type: 'folder', title, parentId: null, space: S.space, order, updatedAt: now, deletedAt: null }, ...pick.map((x, i) => {
        const n = shortTitle(x.title, x.url).slice(0, 80) || titleOf(x.url);
        return { id: uid(), type: 'link', title: n, url: x.url, icon: { ...letterIcon(n), find: true }, parentId: fid, order: i, updatedAt: now, deletedAt: null };
      }));
    });
    if (shut.checked) await chrome.tabs.remove(pick.filter(x => !x.active).map(x => x.id)).catch(() => {});
    toast(t('added', { n: title })); runJobs();
  } }, h('label', { class: 'stacked' }, h('span', {}, t('folderName')), name), h('div', { class: 'tablist' }, list.map((x, i) => h('label', { class: 'check' }, boxes[i], h('img', { alt: '', src: fav(x.url), width: 18, height: 18 }), h('span', { class: 'cmpname' }, x.title || x.url)))),
    h('label', { class: 'check' }, shut, t('closeAfter')), h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, t('cancel')), h('button', { class: 'btn main' }, t('saveFolder'))));
  const d = dialog(t('saveTabs'), form);
}

// Shows old next to new; nothing changes without a tick.
export function improveDialog(items = S.items.filter(i => i.type === 'link' && !i.deletedAt)) {
  let stop = false, n = 0; const picks = new Map();
  const status = h('p', { class: 'status', role: 'status' }), rows = h('div', { class: 'compare' }), go = h('button', { type: 'button', class: 'btn main', disabled: true }, t('apply'));
  const d = dialog(t('impTitle2'), h('div', { class: 'pane' }, h('p', { class: 'note' }, t('impIntro')), status, rows, h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, t('cancel')), go)), { cls: 'wide', onClose: () => { stop = true; } });
  go.onclick = async () => { const todo = [...picks]; d.close(); for (const [id, c] of todo) await updateItem(id, { icon: await toIcon(c) }); };
  const step = () => { status.textContent = t('looking', { a: n, b: items.length }); };
  step();
  pool(items, 3, async it => {
    if (stop) return;
    const list = (await findIcons({ url: it.url, title: it.title })).filter(c => c.id !== it.icon?.blobId && c.score >= 20), c = list[0];
    n++; step(); if (!c || stop) return;
    const weak = it.icon?.kind !== 'image' || it.icon.px < 64, box = h('input', { type: 'checkbox', checked: weak && c.score >= 60 });
    let cur = c; const slot = h('span', { class: 'slot' });
    const upd = () => { box.checked ? picks.set(it.id, cur) : picks.delete(it.id); go.disabled = !picks.size; };
    const draw = () => slot.replaceChildren(iconEl({ kind: 'image', ...cur }, URL.createObjectURL(cur.blob))); draw();
    box.addEventListener('change', upd); upd();
    const alt = list.length > 1 && h('button', { type: 'button', class: 'btn tiny', onclick: () => { cur = list[(list.indexOf(cur) + 1) % list.length]; box.checked = true; draw(); upd(); } }, `1/${list.length}`);
    if (alt) alt.addEventListener('click', () => { alt.textContent = `${list.indexOf(cur) + 1}/${list.length}`; });
    rows.append(h('div', { class: 'cmp' }, h('label', { class: 'check' }, box, h('span', { class: 'slot' }, iconEl(it.icon)), h('span', { 'aria-hidden': 'true' }, '→'), slot, h('span', { class: 'cmpname' }, it.title)), alt));
  }).then(() => { if (!stop) status.textContent = rows.children.length ? '' : t('noneBetter'); });
}
