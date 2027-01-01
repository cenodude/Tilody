// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// The only place that reads and writes settings, items and search.
import { uid } from './util.js';
import { seal, sealed, unseal } from './vault.js';
import { PHOTO_IDS } from './photos.js';
import { cleanLook, cleanRoom, cleanHead, cleanStyles, cleanStyle } from './opt.js';

export const SCENES = ['dawn', 'moonlit', 'islands', 'aurora', 'dunes', 'lilac', 'pines', 'canyon', 'lagoon', 'milkyway', 'meadow'];
export const DEFAULTS = {
  language: 'en', columns: 6, rows: 3, iconSize: 84, gap: 44, shape: 'squircle', showNames: true, openIn: 'same',
  onlineIcons: true, showSearch: true, bgSource: 'scene', scene: 'dawn', photo: PHOTO_IDS[0], bgRotate: 'never', bgColor: '#34406b', blur: 0, dim: 10,
  weather: false, place: null, unit: 'c', status: false, pad: true, timer: true, lab: false, homeTitle: '',
  folderStyle: 'glass', folderFill: 20, folderBlur: 16, folderColor: '#5b54c9',
  clock: '24', seconds: false, date: true, theme: 'system', minimal: false,
  head: ['clock', 'date', 'weather', 'solar', 'bar', 'search'], barPlace: 'beside', solarChip: true, style: 'glass', base: null, styles: [], homeRoom: null, artBg: false, freeDrag: false, lively: true, keepPages: true, frost: false,
};
export const LIMITS = { columns: [3, 10], rows: [1, 6], iconSize: [48, 120], gap: [12, 72], blur: [0, 30], dim: [0, 70], folderFill: [0, 100], folderBlur: [0, 40] };
export const CHOICES = {
  language: ['en', 'nl', 'auto'], openIn: ['same', 'new'], shape: ['squircle', 'rounded', 'circle'], bgSource: ['scene', 'online', 'photo', 'color'], scene: SCENES, photo: PHOTO_IDS,
  bgRotate: ['never', 'day', 'hour', 'tab'], clock: ['24', '12', 'off'], theme: ['system', 'light', 'dark'], folderStyle: ['glass', 'light', 'dark', 'color'], unit: ['c', 'f'], barPlace: ['beside', 'row'],
};

export const S = { lab: {}, space: null, items: [], todos: [], notes: [], settings: { ...DEFAULTS }, sync: {}, bg: { offset: 0, photos: [] } };
const listeners = new Set();
export const onChange = fn => listeners.add(fn);

const cleaner = k => ({ head: cleanHead, style: cleanStyle, base: cleanLook, styles: cleanStyles, homeRoom: cleanRoom })[k];
// Only lets known settings with valid values through.
export function cleanSettings(o) {
  const out = {};
  for (const [k, d] of Object.entries(DEFAULTS)) {
    const v = o?.[k];
    if (LIMITS[k]) { if (Number.isFinite(v)) out[k] = Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], Math.round(v))); }
    else if (CHOICES[k]) { if (CHOICES[k].includes(v)) out[k] = v; }
    else if (k === 'bgColor' || k === 'folderColor') { if (/^#[0-9a-f]{6}$/i.test(v)) out[k] = v; }
    else if (cleaner(k)) { if (v !== undefined) out[k] = cleaner(k)(v) ?? d; }
    else if (k === 'place') { if (v && Number.isFinite(v.lat) && Number.isFinite(v.lon) && typeof v.name === 'string') out[k] = { lat: v.lat, lon: v.lon, name: v.name.slice(0, 80) }; }
    else if (typeof v === typeof d) out[k] = v;
  }
  return out;
}

function take(raw) {
  if ('items' in raw) S.items = raw.items || [];
  if ('space' in raw) S.space = raw.space ?? null;
  if (S.space && !S.items.some(i => i.id === S.space && i.type === 'space' && !i.deletedAt)) S.space = null;
  if ('settings' in raw) S.settings = { ...DEFAULTS, ...raw.settings };
  if ('todos' in raw) S.todos = raw.todos || [];
  if ('notes' in raw) S.notes = raw.notes || [];
  if ('lab' in raw) S.lab = raw.lab || {};
  if ('sync' in raw) S.sync = raw.sync || {};
  if ('bg' in raw) S.bg = { offset: 0, photos: [], ...raw.bg };
}
export async function load() {
  const raw = await chrome.storage.local.get(['lab', 'space', 'items', 'todos', 'notes', 'settings', 'sync', 'bg']), old = raw.lab && !sealed(raw.lab);
  if (raw.lab) raw.lab = await unseal(raw.lab); take(raw);
  if (old) await setKey('lab', raw.lab); // from an older version: encrypt it now
}
chrome.storage.onChanged.addListener(async (ch, area) => {
  if (area !== 'local') return;
  const raw = Object.fromEntries(Object.entries(ch).map(([k, v]) => [k, v.newValue])); if (raw.lab) raw.lab = await unseal(raw.lab);
  take(raw);
  listeners.forEach(f => f(Object.keys(ch)));
});

// Read, change, write behind a lock, so two tabs don't overwrite each other.
const locked = fn => navigator.locks.request('store', fn);
export const mutateItems = (fn, fromSync) => locked(async () => {
  let { items = [] } = await chrome.storage.local.get('items');
  items = fn(items) || items;
  const old = Date.now() - 90 * 864e5;
  items = items.filter(i => !i.deletedAt || i.deletedAt > old);
  S.items = items;
  await chrome.storage.local.set({ items, ...(!fromSync && { dirtyAt: Date.now() }) });
});
// Tasks and notes: same rules as items.
export const mutateList = (key, fn, fromSync) => locked(async () => {
  const old = Date.now() - 90 * 864e5;
  let list = (await chrome.storage.local.get(key))[key] || [];
  list = (fn(list) || list).filter(i => !i.deletedAt || i.deletedAt > old);
  S[key] = list;
  await chrome.storage.local.set({ [key]: list, ...(!fromSync && { dirtyAt: Date.now() }) });
});
export const setSettings = patch => locked(async () => {
  const { settings = {}, settingsAt = {} } = await chrome.storage.local.get(['settings', 'settingsAt']);
  const now = Date.now();
  for (const k in patch) settingsAt[k] = now;
  S.settings = { ...DEFAULTS, ...settings, ...patch };
  await chrome.storage.local.set({ settings: S.settings, settingsAt, dirtyAt: now });
});
export const applyRemoteSettings = (remote, at) => locked(async () => {
  const { settings = {}, settingsAt = {} } = await chrome.storage.local.get(['settings', 'settingsAt']);
  let hit = false;
  for (const k in remote) if ((at[k] || 0) > (settingsAt[k] || 0)) { settings[k] = remote[k]; settingsAt[k] = at[k]; hit = true; }
  if (hit) { S.settings = { ...DEFAULTS, ...settings }; await chrome.storage.local.set({ settings: S.settings, settingsAt }); }
});
export const setKey = (key, value) => locked(async () => { S[key] = value; await chrome.storage.local.set({ [key]: key === 'lab' ? await seal(value) : value }); });

// parentId null = the start page of the current space (or of `space`).
export const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
export const childrenOf = (parentId, items = S.items, space = S.space) =>
  items.filter(i => !i.deletedAt && i.type !== 'space' && !(parentId === null && i.zone) && (i.parentId ?? null) === parentId && (parentId !== null || (i.space ?? null) === space)).sort((a, b) => (parentId === null ? (a.pg ?? 1e6) - (b.pg ?? 1e6) : 0) || a.order - b.order);
// Which page a new element goes to: the one you are looking at, when it has room. Set by the page itself.
let here = () => undefined; export const setHere = f => { here = f; };
export const hereNow = () => here();
// Elements in the bar at the top or at the bottom. They are the same in every space, unless set to one space only.
export const zoneItems = (zone, items = S.items, space = S.space) => items.filter(i => !i.deletedAt && i.zone === zone && !i.parentId && (!i.opt?.here || (i.space ?? null) === space)).sort((a, b) => a.order - b.order);
export const room = () => (S.space ? byId(S.space)?.room : S.settings.homeRoom) || {};
export const setRoom = async p => { const now = { ...room(), ...p }; return S.space ? updateItem(S.space, { room: cleanRoom(now) }) : setSettings({ homeRoom: cleanRoom(now) ?? null }); };
export const byId = (id, items = S.items) => items.find(i => i.id === id && !i.deletedAt);

export const spaces = (items = S.items) => items.filter(i => i.type === 'space' && !i.deletedAt).sort((a, b) => a.order - b.order);
export async function openSpace(id) { S.space = id; await chrome.storage.local.set({ space: id }); }
export const updateItem = (id, patch) => mutateItems(items => {
  const it = byId(id, items);
  if (it) Object.assign(it, patch, { updatedAt: Date.now() });
});
export async function addItem(data) {
  const now = Date.now();
  const item = { id: uid(), type: 'link', parentId: null, space: S.space, ...data, updatedAt: now, deletedAt: null };
  await mutateItems(items => {
    if (item.parentId && !byId(item.parentId, items)) item.parentId = null;
    item.order = ((item.zone ? zoneItems(item.zone, items, item.space) : childrenOf(item.parentId, items, item.space)).at(-1)?.order ?? -1) + 1;
    if (!item.parentId && !item.zone && (item.space ?? null) === S.space) { const pg = here(); if (pg != null) item.pg = pg; }
    items.push(item);
  });
  return item;
}
// Removes an item (with its contents) and returns a function that undoes it.
export async function removeItem(id) {
  const top = byId(id)?.type === 'space' ? [...childrenOf(null, S.items, id), ...S.items.filter(i => i.zone && i.opt?.here && i.space === id && !i.deletedAt)].map(i => i.id) : [];
  const ids = [id, ...top, ...[id, ...top].flatMap(x => childrenOf(x).map(i => i.id))], now = Date.now();
  await mutateItems(items => { items.forEach(i => { if (ids.includes(i.id)) { i.deletedAt = now; i.updatedAt = now; } }); });
  return () => mutateItems(items => { items.forEach(i => { if (ids.includes(i.id)) { i.deletedAt = null; i.updatedAt = Date.now(); } }); });
}
