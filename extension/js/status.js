// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Which local services respond, and are we at home? Only addresses the user has allowed are contacted.
import { S } from './store.js';
import { isLocalHost, pool, originPattern, hasOrigins } from './util.js';
import { watched } from './lab.js';

const seen = new Map(); let home = null, homeAt = 0, told = () => {};
export const onHome = fn => { told = fn; };
function setHome(v) { const was = home; home = v; homeAt = Date.now(); if (was !== v) told(); }
const local = u => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && isLocalHost(x.hostname); } catch { return false; } };
export const isLocalUrl = local;
const live = f => S.items.filter(i => i.type === 'link' && !i.deletedAt && f(i));
// Origins that still need permission before they can be checked.
export async function missingOrigins() {
  const all = [...new Set(live(i => local(i.url) && (S.settings.status || i.away)).map(i => originPattern(i.url)))], out = [];
  for (const o of all) if (!await hasOrigins([o])) out.push(o);
  return out;
}
export const localOrigins = () => [...new Set(live(i => local(i.url)).map(i => originPattern(i.url)))];
export function statusOf(it) {
  if (!S.settings.status || it.type !== 'link') return undefined;
  const w = S.settings.lab ? watched(it) : undefined; if (w !== undefined) return w;
  return home === false ? undefined : seen.get(it.id)?.up; // away from home: no wall of red dots
}
async function probe(url, ms) {
  if (!await hasOrigins([originPattern(url)])) return undefined;
  try { await fetch(url, { mode: 'no-cors', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(ms) }); return true; }
  catch { return /^https/i.test(url) ? undefined : false; }
}
export async function checkStatus(items, onChange) {
  if (!S.settings.status || document.hidden) return;
  const now = Date.now(), todo = items.filter(i => i.type === 'link' && local(i.url) && !(seen.get(i.id)?.at > now - 6e4));
  todo.forEach(i => seen.set(i.id, { up: seen.get(i.id)?.up, at: now })); let up = 0, down = 0;
  await pool(todo, 6, async i => { const r = await probe(i.url, 5000); seen.set(i.id, { up: r, at: now }); r ? up++ : r === false && down++; });
  if (up) setHome(true); else if (down > 1 && home !== true) setHome(false);
  todo.forEach(i => onChange(i.id));
}
// Home or away: one answer from any local address is enough to know we are at home.
export async function detectHome() {
  const list = live(i => i.away && local(i.url)).slice(0, 4); if (!list.length || Date.now() - homeAt < 6e4) return;
  const r = await Promise.all(list.map(i => probe(i.url, 1500)));
  if (r.every(x => x === undefined)) return; // no permission or not testable
  setHome(r.includes(true));
}
export const linkFor = it => it.away && home === false ? it.away : it.url;
export async function decide(it) {
  if (!it.away) return it.url;
  if (home !== null && Date.now() - homeAt < 12e4) return linkFor(it);
  const r = await probe(it.url, 1200); if (r === undefined) return it.url;
  setHome(r); return linkFor(it);
}
addEventListener('online', () => { homeAt = 0; });
