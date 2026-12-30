// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Background work: downloads Infinity icons and finds icons for items without one.
import { S, updateItem, byId } from './store.js';
import { makeIcon, putIcon } from './images.js';
import { findIcons } from './icons.js';
import { hasOrigins, pool, letterIcon } from './util.js';

export const INFINITY = ['https://*.infinitynewtab.com/*'];
export const remoteItems = () => S.items.filter(i => !i.deletedAt && i.icon?.remote);
export const toIcon = async c => ({ kind: 'image', blobId: await putIcon(c.blob), source: c.source, background: c.background, padding: c.padding, px: Math.min(c.px, 192) });

export async function fetchRemote(onStep = () => {}) {
  const todo = remoteItems(); let done = 0, ok = 0;
  await navigator.locks.request('remote-icons', async () => {
    await pool(todo, 6, async it => {
      try {
        const r = await fetch(it.icon.remote, { signal: AbortSignal.timeout(15000), credentials: 'omit' });
        if (!r.ok) throw 0;
        const ic = await makeIcon(await r.blob()), next = await toIcon({ ...ic, source: 'infinity' });
        if (byId(it.id)?.icon.remote === it.icon.remote) await updateItem(it.id, { icon: next });
        ok++;
      } catch {}
      onStep(++done, todo.length);
    });
  });
  return { ok, total: todo.length };
}
export function runJobs() {
  return navigator.locks.request('icon-jobs', { ifAvailable: true }, async lock => {
    if (!lock) return;
    await pool(S.items.filter(i => !i.deletedAt && i.icon?.find), 3, async it => {
      const [best] = await findIcons({ url: it.url, title: it.title });
      if (!byId(it.id)?.icon.find) return;
      await updateItem(it.id, { icon: best && best.score >= 20 ? await toIcon(best) : letterIcon(it.title) });
    });
    if (remoteItems().length && await hasOrigins(INFINITY)) await fetchRemote();
  });
}
