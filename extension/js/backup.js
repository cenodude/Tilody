// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Export, import and restore points.
import { S, ENTITY, cleanSettings, mutateItems, mutateList, setSettings } from './store.js';
import { dbGet, dbSet, dbDel, dbKeys, toDataUrl, fromDataUrl, hashOf } from './images.js';
import { safeUrl, letterIcon, toHex } from './util.js';
import { cleanOpt, cleanRoom, cleanPos } from './opt.js';

export async function buildExport(withPhotos) {
  const items = S.items.filter(i => !i.deletedAt), icons = {}, photos = [];
  for (const id of items.flatMap(i => [i.icon?.blobId, i.opt?.img])) if (id && !icons[id]) {
    const b = await dbGet('blobs', id); if (b) icons[id] = await toDataUrl(b);
  }
  if (withPhotos) for (const p of S.bg.photos) {
    const b = await dbGet('photos', p.id); if (b) photos.push({ thumb: p.thumb, data: await toDataUrl(b) });
  }
  return { app: 'tilody', version: 1, exportedAt: new Date().toISOString(), settings: S.settings,
    items, todos: S.todos.filter(i => !i.deletedAt), notes: S.notes.filter(i => !i.deletedAt), icons, photos };
}
const text = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
// Checks everything before anything changes. Returns null for an invalid file.
export function parseExport(j) {
  if (!['tilody', 'mijn-nieuwe-tab'].includes(j?.app) || j.version !== 1 || !Array.isArray(j.items)) return null;
  const old = j.app !== 'tilody'; // earlier version: do not take over its look
  const now = Date.now(), items = [], skipped = [], ids = new Set();
  const folders = new Set(j.items.filter(i => i?.type === 'folder' && typeof i.id === 'string').map(i => i.id));
  const rooms = new Set(j.items.filter(i => i?.type === 'space' && typeof i.id === 'string').map(i => i.id));
  for (const i of j.items) {
    if (typeof i?.id !== 'string' || ids.has(i.id)) continue;
    const title = text(i.title, 200), url = i.type === 'link' ? safeUrl(i.url) : null;
    if (!['folder', 'space', 'head', 'card', 'wall'].includes(i.type) && !url && !(i.type === 'ha' && ENTITY.test(i.entity))) { skipped.push(title || '?'); continue; }
    ids.add(i.id);
    const o = { id: i.id, type: i.type, title, parentId: ['link', 'ha'].includes(i.type) && folders.has(i.parentId) ? i.parentId : null,
      order: Number.isFinite(i.order) ? i.order : items.length, updatedAt: now, deletedAt: null };
    if (['w', 'b', 'l', 'x'].includes(i.size)) { o.size = i.size; if (i.auto === true) o.auto = true; }
    if (['bar', 'foot'].includes(i.zone) && !o.parentId) o.zone = i.zone; const op = cleanOpt(i.opt); if (op) o.opt = op; const pos = cleanPos(i.pos); if (pos) o.pos = pos; if (Number.isInteger(i.pg) && i.pg >= 0 && i.pg < 500 && !o.parentId && !o.zone) o.pg = i.pg; if (i.type === 'space') { const rm = cleanRoom(i.room); if (rm) o.room = rm; }
    if (/^[a-z0-9-]+:[a-z0-9-]+$/.test(i.glyph)) o.glyph = i.glyph;
    if (i.type !== 'space') o.space = !o.parentId && rooms.has(i.space) ? i.space : null;
    if (i.type === 'ha') { o.entity = i.entity; o.icon = letterIcon(title); }
    if (i.type === 'link') {
      const away = safeUrl(i.away); if (away && /^https?:/i.test(away)) o.away = away;
      o.url = url; const c = i.icon || {}, f = letterIcon(title);
      o.icon = c.kind === 'image' && /^[0-9a-f]{64}$/.test(c.blobId) && j.icons?.[c.blobId]
        ? { kind: 'image', blobId: c.blobId, source: text(c.source, 20), background: toHex(c.background) || '#ffffff', padding: Math.min(30, Math.max(0, +c.padding || 0)), px: +c.px || 192 }
        : { kind: 'letter', text: text(c.text, 8) || f.text, background: toHex(c.background) || f.background };
      if (typeof c.remote === 'string' && /^https:\/\/([\w-]+\.)*infinitynewtab\.com\//.test(c.remote)) o.icon.remote = c.remote;
    }
    items.push(o);
  }
  const pad = l => (Array.isArray(l) ? l : []).filter(i => typeof i?.id === 'string' && typeof i.text === 'string').map((i, n) => ({ id: i.id, text: i.text.slice(0, 1e5), done: !!i.done, order: Number.isFinite(i.order) ? i.order : n, updatedAt: now, deletedAt: null }));
  return { items, todos: pad(j.todos), notes: pad(j.notes), skipped, settings: cleanSettings(old ? { columns: j.settings?.columns, rows: j.settings?.rows, showNames: j.settings?.showNames, openIn: j.settings?.openIn, clock: j.settings?.clock } : j.settings), icons: j.icons || {}, photos: Array.isArray(j.photos) ? j.photos : [],
    links: items.filter(i => i.type === 'link').length, folders: items.filter(i => i.type === 'folder').length };
}
export async function storeIcons(icons) {
  for (const [id, data] of Object.entries(icons)) {
    if (!/^[0-9a-f]{64}$/.test(id) || typeof data !== 'string' || data.length > 3e6) continue;
    try { const b = fromDataUrl(data); if (await hashOf(b) === id) await dbSet('blobs', id, b); } catch {}
  }
}

export async function savePoint(reason) {
  const at = Date.now();
  await dbSet('restore', at, { reason, items: S.items, todos: S.todos, notes: S.notes, settings: S.settings });
  const keys = (await dbKeys('restore')).sort((a, b) => b - a);
  for (const k of keys.slice(3)) await dbDel('restore', k);
}
export const points = async () => (await dbKeys('restore')).sort((a, b) => b - a);
export async function restorePoint(at) {
  const p = await dbGet('restore', at); if (!p) return;
  await savePoint('restore');
  const now = Date.now(), back = p.items.filter(i => !i.deletedAt).map(i => ({ ...i, updatedAt: now }));
  await mutateItems(cur => combine(cur, back, true));
  for (const k of ['todos', 'notes']) if (p[k]) await mutateList(k, cur => combine(cur, p[k].filter(i => !i.deletedAt).map(i => ({ ...i, updatedAt: now })), true));
  await setSettings(cleanSettings(p.settings));
}

// Merges or replaces. Existing items with the same id are updated, never doubled.
export function combine(current, incoming, replace) {
  const now = Date.now(), ids = new Set(incoming.map(i => i.id));
  if (replace) return [...current.filter(i => !ids.has(i.id)).map(i => i.deletedAt ? i : { ...i, deletedAt: now, updatedAt: now }), ...incoming];
  const keep = current.filter(i => !ids.has(i.id));
  const last = Math.max(-1, ...current.filter(i => !i.deletedAt && !i.parentId).map(i => i.order));
  const old = new Map(current.map(i => [i.id, i]));
  return [...keep, ...incoming.map(i => {
    const o = old.get(i.id);
    if (o && !o.deletedAt) { // al aanwezig: plek en gekozen icoon behouden
      return { ...i, parentId: o.parentId, order: o.order, space: o.space ?? null, icon: o.icon?.kind === 'image' ? o.icon : i.icon };
    }
    return { ...i, order: i.parentId ? i.order : last + 1 + i.order };
  })];
}
