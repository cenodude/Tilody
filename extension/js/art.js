// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Posters, covers and photos: always made small first, only a few kept, thrown away when no longer used.
import { dbGet, dbSet, dbDel, dbKeys } from './images.js';

const KEEP = 36, DISK = 80, kept = new Map(); // key → { url, tone, at, used, busy }
let told = () => {}; export const onArt = f => { told = f; };
// The liveliest colour of a picture, made light enough to use on dark and dark enough to read white on.
export function toneOf(d) {
  let r = 0, g = 0, b = 0, w = 0;
  for (let i = 0; i < d.length; i += 4) { const M = Math.max(d[i], d[i + 1], d[i + 2]), m = Math.min(d[i], d[i + 1], d[i + 2]), k = M > 24 ? ((M - m) / (M || 1)) ** 2 * M + .5 : .1; r += d[i] * k; g += d[i + 1] * k; b += d[i + 2] * k; w += k; }
  const M = Math.max(r, g, b) / w || 1, up = 215 / M; return '#' + [r, g, b].map(v => Math.min(255, Math.round(v / w * up)).toString(16).padStart(2, '0')).join('');
}
export async function shrink(blob, max = 480) {
  const im = await createImageBitmap(blob), k = Math.min(1, max / Math.max(im.width, im.height)), c = new OffscreenCanvas(Math.max(1, Math.round(im.width * k)), Math.max(1, Math.round(im.height * k)));
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im.close();
  const s = new OffscreenCanvas(16, 16), x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, 16, 16);
  return { blob: await c.convertToBlob({ type: 'image/webp', quality: .8 }), tone: toneOf(x.getImageData(0, 0, 16, 16).data) };
}
function trim() {
  if (kept.size <= KEEP) return;
  for (const [k, v] of [...kept].sort((a, b) => a[1].used - b[1].used).slice(0, kept.size - KEEP)) if (!v.busy) { kept.delete(k); if (v.url) setTimeout(() => URL.revokeObjectURL(v.url), 5000); }
}
/* Gives { url, tone } when the picture is there, or null while it is being fetched. load() returns the original as a Blob. */
export function art(key, load, { max = 480, age = Infinity, disk = false } = {}) {
  const c = kept.get(key), now = Date.now(); if (c) c.used = now;
  if (c && (c.busy || now - c.at < (c.url ? age : 6e4))) return c.url ? c : null;
  const me = { ...c, at: now, used: now, busy: true }; kept.set(key, me);
  (async () => {
    let hit = disk && !c?.url && await dbGet('photos', 'art:' + key).catch(() => null);
    if (!hit) { hit = await shrink(await load(), max); if (disk) { await dbSet('photos', 'art:' + key, { ...hit, at: now }); tidy(); } }
    if (me.url) { const old = me.url; setTimeout(() => URL.revokeObjectURL(old), 4000); }
    Object.assign(me, { url: URL.createObjectURL(hit.blob), tone: hit.tone, busy: false, at: Date.now() }); trim(); told();
  })().catch(() => { me.busy = false; });
  return me.url ? me : null;
}
let tidyT = 0;
function tidy() { clearTimeout(tidyT); tidyT = setTimeout(async () => { const k = (await dbKeys('photos')).filter(x => String(x).startsWith('art:')); if (k.length <= DISK) return; const all = await Promise.all(k.map(async x => [x, (await dbGet('photos', x))?.at || 0])); for (const [x] of all.sort((a, b) => b[1] - a[1]).slice(DISK)) await dbDel('photos', x); }, 4000); }
export const artCount = () => kept.size;
