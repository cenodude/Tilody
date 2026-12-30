// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Sync through the hidden app folder in the user's own Google Drive (drive.appdata). No server of our own.
import { cleanOpt, cleanRoom, cleanPos } from './opt.js';
import { CLIENT_ID } from './config.js';
import { S, ENTITY, DEFAULTS, cleanSettings, mutateItems, mutateList, applyRemoteSettings } from './store.js';
import { dbGet, dbSet, dbKeys, hashOf } from './images.js';
import { safeUrl, pool, uid } from './util.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const API = 'https://www.googleapis.com/drive/v3/', UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const HASH = /^[0-9a-f]{64}$/;
export const available = () => !!CLIENT_ID;
class SyncError extends Error { constructor(code) { super(code); this.code = code; } }

const state = async () => (await chrome.storage.local.get('sync')).sync || {};
const setState = async patch => { const sync = { ...await state(), ...patch }; S.sync = sync; await chrome.storage.local.set({ sync }); };

async function authorize(interactive, hint) {
  const nonce = uid(), u = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  u.search = new URLSearchParams({ client_id: CLIENT_ID, response_type: 'token', redirect_uri: chrome.identity.getRedirectURL(), scope: SCOPE, state: nonce,
    prompt: interactive ? 'select_account' : 'none', ...(hint && { login_hint: hint }) });
  let back;
  try { back = await chrome.identity.launchWebAuthFlow({ url: u.href, interactive, ...(!interactive && { timeoutMsForNonInteractive: 10000 }) }); }
  catch { throw new SyncError(interactive ? 'cancelled' : 'login'); }
  const p = new URLSearchParams(new URL(back).hash.slice(1));
  if (p.get('state') !== nonce || !p.get('access_token')) throw new SyncError(interactive ? 'cancelled' : 'login');
  if (!(p.get('scope') || '').split(' ').includes(SCOPE)) throw new SyncError('scope');
  await chrome.storage.session.set({ gtoken: { value: p.get('access_token'), until: Date.now() + (+p.get('expires_in') || 3600) * 1000 - 60000 } });
  return p.get('access_token');
}
async function token() {
  const { gtoken } = await chrome.storage.session.get('gtoken');
  return gtoken?.until > Date.now() ? gtoken.value : authorize(false, (await state()).email);
}
async function call(url, opt = {}, retry = true) {
  const t = await token();
  let r;
  try { r = await fetch(url, { ...opt, headers: { ...opt.headers, Authorization: 'Bearer ' + t }, signal: AbortSignal.timeout(30000) }); }
  catch { throw new SyncError('offline'); }
  if (r.status === 401 && retry) { await chrome.storage.session.remove('gtoken'); return call(url, opt, false); }
  if (!r.ok) throw new SyncError(r.status === 401 ? 'login' : r.status === 403 ? 'denied' : 'server');
  return r;
}
async function listFiles() {
  const out = []; let page = '';
  do {
    const j = await (await call(`${API}files?spaces=appDataFolder&pageSize=1000&orderBy=createdTime&fields=nextPageToken,files(id,name)${page && '&pageToken=' + encodeURIComponent(page)}`)).json();
    out.push(...j.files); page = j.nextPageToken || '';
  } while (page);
  return out;
}
function create(name, blob) {
  const b = 'tilody' + uid();
  return call(`${UPLOAD}?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${b}` }, body: new Blob([
    `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: ['appDataFolder'] })}\r\n--${b}\r\nContent-Type: ${blob.type || 'application/octet-stream'}\r\n\r\n`, blob, `\r\n--${b}--`]) });
}

// Per item the last change wins; a deletion counts as a change too.
export function mergeItems(a, b) {
  const m = new Map(a.map(i => [i.id, i]));
  for (const i of b) { const o = m.get(i.id); if (!o || (i.updatedAt || 0) > (o.updatedAt || 0)) m.set(i.id, i); }
  return [...m.values()];
}
const safe = i => { const o = { ...i }; for (const [k, f] of [['opt', cleanOpt], ['room', cleanRoom], ['pos', cleanPos]]) if (o[k]) { const v = f(o[k]); v ? o[k] = v : delete o[k]; } return o; };
const valid = i => i && typeof i.id === 'string' && Number.isFinite(i.order) && ((i.type === 'ha' && ENTITY.test(i.entity)) || ['folder', 'space', 'head', 'card', 'wall'].includes(i.type) || (i.type === 'link' && safeUrl(i.url) && i.icon));
const okPad = i => i && typeof i.id === 'string' && typeof i.text === 'string';
const canon = x => Array.isArray(x) ? x.map(canon) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, canon(x[k])])) : x;
const same = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
const byKey = l => [...l].sort((x, y) => x.id < y.id ? -1 : 1);

async function run(first) {
  const files = await listFiles(), states = files.filter(f => f.name === 'state.json'), icons = new Map(files.filter(f => f.name.startsWith('icon-')).map(f => [f.name.slice(5), f.id]));
  let remote = null;
  for (const f of states) {
    const j = await (await call(`${API}files/${f.id}?alt=media`)).json().catch(() => null);
    if (j?.app !== 'tilody' || !Array.isArray(j.items)) continue;
    const r = { items: j.items.filter(valid).map(safe), todos: (j.todos || []).filter(okPad), notes: (j.notes || []).filter(okPad), settings: cleanSettings(j.settings), at: j.settingsAt || {} };
    if (!remote) remote = r;
    else { for (const k of ['items', 'todos', 'notes']) remote[k] = mergeItems(remote[k], r[k]); for (const k in r.at) if (r.at[k] > (remote.at[k] || 0)) { remote.settings[k] = r.settings[k]; remote.at[k] = r.at[k]; } }
  }
  if (remote) {
    // Fetch the icons first, only then show the shortcuts.
    const have = new Set(await dbKeys('blobs')), want = new Set(remote.items.filter(i => !i.deletedAt).flatMap(i => [i.icon?.blobId, i.opt?.img]).filter(x => HASH.test(x)));
    await pool([...want].filter(h => !have.has(h) && icons.has(h)), 5, async h => {
      const raw = await (await call(`${API}files/${icons.get(h)}?alt=media`)).blob(), b = new Blob([raw], { type: 'image/webp' });
      if (await hashOf(b) === h) await dbSet('blobs', h, b);
    });
    await mutateItems(cur => {
      let mine = cur;
      if (first) { // first time on this device: do not add the same addresses twice
        const urls = new Set(remote.items.filter(i => i.type === 'link' && !i.deletedAt).map(i => i.url)), ids = new Set(remote.items.map(i => i.id));
        mine = cur.filter(i => ids.has(i.id) || i.type !== 'link' || !urls.has(i.url));
      }
      return mergeItems(mine, remote.items);
    }, true);
    for (const k of ['todos', 'notes']) if (remote[k].length) await mutateList(k, cur => mergeItems(cur, remote[k]), true);
    await applyRemoteSettings(remote.settings, remote.at);
  }
  const { items = [], todos = [], notes = [], settings = {}, settingsAt = {} } = await chrome.storage.local.get(['items', 'todos', 'notes', 'settings', 'settingsAt']);
  const need = new Set(items.filter(i => !i.deletedAt).flatMap(i => [i.icon?.blobId, i.opt?.img]).filter(Boolean));
  await pool([...need].filter(h => !icons.has(h)), 5, async h => { const b = await dbGet('blobs', h); if (b) await create('icon-' + h, b); });
  const set = Object.fromEntries(Object.keys(settingsAt).filter(k => k in DEFAULTS).map(k => [k, settings[k]]));
  if (!remote || states.length > 1 || !same(byKey(remote.items), byKey(items)) || !same(byKey(remote.todos), byKey(todos)) || !same(byKey(remote.notes), byKey(notes)) || !same(remote.at, settingsAt)) {
    const body = new Blob([JSON.stringify({ app: 'tilody', version: 1, items, todos, notes, settings: set, settingsAt })], { type: 'application/json' });
    if (states[0]) await call(`${UPLOAD}/${states[0].id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
    else await create('state.json', body);
    for (const f of states.slice(1)) await call(`${API}files/${f.id}`, { method: 'DELETE' });
  }
}
let again = false;
export function syncNow(first = false) {
  return navigator.locks.request('sync', { ifAvailable: true }, async lock => {
    if (!lock) { again = true; return false; }
    if (!(await state()).on) return false;
    const began = Date.now();
    try { await run(first); await setState({ last: began, error: null }); return true; }
    catch (e) { await setState({ error: e.code || 'server', tried: began }); return false; }
  });
}
// On opening (at most every 5 minutes) and shortly after a change.
let timer;
export async function maybeSync(delay = 0) {
  const s = await state(), { dirtyAt = 0 } = await chrome.storage.local.get('dirtyAt');
  S.sync = s;
  if (!s.on || !available() || s.error === 'login' && Date.now() - (s.tried || 0) < 36e5) return;
  if (dirtyAt <= (s.last || 0) && Date.now() - (s.last || 0) < 3e5) return;
  clearTimeout(timer); timer = setTimeout(async () => { await syncNow(); if (again) { again = false; maybeSync(3000); } }, delay);
}
export async function signIn() {
  const before = await state();
  try {
    await authorize(true, before.email);
    const who = await (await call(`${API}about?fields=user(emailAddress)`)).json();
    await setState({ on: true, email: who.user?.emailAddress || '', error: null });
  } catch (e) { return e.code || 'server'; }
  await syncNow(!before.last || before.on === false);
  return (await state()).error;
}
export async function signOut() {
  const { gtoken } = await chrome.storage.session.get('gtoken');
  if (gtoken) fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(gtoken.value), { method: 'POST', mode: 'no-cors' }).catch(() => {});
  await chrome.storage.session.remove('gtoken');
  await setState({ on: false, error: null, last: 0, email: '' });
}
export async function deleteOnline() {
  try { for (const f of await listFiles()) await call(`${API}files/${f.id}`, { method: 'DELETE' }); }
  catch (e) { return e.code || 'server'; }
  await signOut(); return null;
}
