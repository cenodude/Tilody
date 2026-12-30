// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Pictures: stored in IndexedDB and turned into a neat, small icon.
const open = new Promise((ok, no) => {
  const r = indexedDB.open('startscherm', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('blobs'); r.result.createObjectStore('photos'); r.result.createObjectStore('restore'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async (store, mode, fn) => {
  const db = await open;
  return new Promise((ok, no) => {
    const tx = db.transaction(store, mode), q = fn(tx.objectStore(store));
    tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error);
  });
};
export const dbGet = (s, k) => run(s, 'readonly', o => o.get(k));
export const dbSet = (s, k, v) => run(s, 'readwrite', o => o.put(v, k));
export const dbDel = (s, k) => run(s, 'readwrite', o => o.delete(k));
export const dbKeys = s => run(s, 'readonly', o => o.getAllKeys());

export async function hashOf(blob) {
  const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
export async function putIcon(blob) {
  const id = await hashOf(blob);
  await dbSet('blobs', id, blob);
  return id;
}
const urls = new Map();
export function iconUrl(id) {
  if (!urls.has(id)) urls.set(id, dbGet('blobs', id).then(b => b ? URL.createObjectURL(b) : (urls.delete(id), null)));
  return urls.get(id);
}

function loadImg(blob) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(blob), im = new Image();
    im.onload = () => { ok(im); setTimeout(() => URL.revokeObjectURL(url), 10000); };
    im.onerror = () => { URL.revokeObjectURL(url); no(new Error('not an image')); };
    im.src = url;
  });
}
const canvas = (w, ht) => { const c = document.createElement('canvas'); c.width = w; c.height = ht; return c; };
const toBlob = (c, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('omzetten mislukt')), 'image/webp', q));
const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');

// SVG gets explicit sizes, so it is drawn sharply at 256 px.
async function prepare(blob) {
  const head = (await blob.slice(0, 600).text()).trimStart();
  if (!head.startsWith('<')) return { blob, vector: false };
  const text = await blob.text();
  const el = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
  if (el.localName !== 'svg') throw new Error('not an image');
  const vb = (el.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
  let w = vb[2] || parseFloat(el.getAttribute('width')) || 256, ht = vb[3] || parseFloat(el.getAttribute('height')) || 256;
  if (!vb[2]) el.setAttribute('viewBox', `0 0 ${w} ${ht}`);
  const k = 256 / Math.max(w, ht);
  el.setAttribute('width', w * k); el.setAttribute('height', ht * k);
  return { blob: new Blob([new XMLSerializer().serializeToString(el)], { type: 'image/svg+xml' }), vector: true };
}

// Trims empty edges, scales down to 192 px and suggests a tile colour and margin.
export async function makeIcon(input) {
  if (input.size > 5e6) throw new Error('te groot');
  const { blob, vector } = await prepare(input);
  const im = await loadImg(blob);
  const nat = Math.max(im.naturalWidth, im.naturalHeight);
  if (nat < 8) throw new Error('te klein');
  const s = Math.min(1, 512 / nat), W = Math.max(1, Math.round(im.naturalWidth * s)), H = Math.max(1, Math.round(im.naturalHeight * s));
  const a = canvas(W, H), ax = a.getContext('2d', { willReadFrequently: true });
  ax.drawImage(im, 0, 0, W, H);
  const px = ax.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 12) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) throw new Error('leeg');
  const w = x1 - x0 + 1, ht = y1 - y0 + 1, side = Math.max(w, ht), out = Math.min(192, side), k = out / side;
  const c = canvas(out, out), cx = c.getContext('2d');
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(a, x0, y0, w, ht, (out - w * k) / 2, (out - ht * k) / 2, w * k, ht * k);

  // Analysis at 48 px
  const N = 48, t = canvas(N, N), tx = t.getContext('2d', { willReadFrequently: true });
  tx.imageSmoothingQuality = 'high'; tx.drawImage(c, 0, 0, N, N);
  const d = tx.getImageData(0, 0, N, N).data, at = (x, y) => { const i = (y * N + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
  let cover = 0, lum = 0, min = 255, max = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) {
    cover++; const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; lum += l; min = Math.min(min, l); max = Math.max(max, l);
  }
  lum /= cover || 1; cover /= N * N;
  const edge = [];
  for (let i = N * 0.4 | 0; i < N * 0.6; i++) edge.push(at(i, 1), at(i, N - 2), at(1, i), at(N - 2, i));
  const solid = edge.filter(p => p[3] > 200);
  let background = lum > 205 ? '#23303a' : '#ffffff', padding = 16;
  if (cover > 0.72 && solid.length > edge.length * 0.95) {
    const avg = [0, 1, 2].map(n => solid.reduce((q, p) => q + p[n], 0) / solid.length);
    const spread = Math.max(...solid.map(p => Math.hypot(p[0] - avg[0], p[1] - avg[1], p[2] - avg[2])));
    if (cover > 0.985) { padding = 0; background = hex(...avg); }
    else if (spread < 40) { padding = 0; background = hex(...avg); }
  }
  const icon = await toBlob(c, 0.92);
  return { blob: icon, id: await hashOf(icon), px: vector ? 999 : Math.round(nat * (side / Math.max(W, H))), flat: max - min < 6, background, padding };
}

export async function makePhoto(input) {
  const im = await loadImg(input), k = Math.min(1, 2560 / im.naturalWidth);
  const c = canvas(Math.round(im.naturalWidth * k), Math.round(im.naturalHeight * k));
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  const t = canvas(48, Math.max(1, Math.round(48 * c.height / c.width)));
  t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
  const d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data, a = [0, 0, 0]; let n = 0;
  for (let i = 0; i < d.length; i += 4) { a[0] += d[i]; a[1] += d[i + 1]; a[2] += d[i + 2]; n++; }
  const k2 = Math.min(1, 52 / (Math.max(...a) / n || 1)), tint = hex(...a.map(v => v / n * k2 + 6)); // dark version of the average colour
  return { blob: await toBlob(c, 0.86), thumb: t.toDataURL('image/jpeg', 0.6), tint };
}
export const toDataUrl = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
export function fromDataUrl(s) {
  const m = /^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(s);
  if (!m) throw new Error('ongeldige afbeelding');
  return new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: m[1] });
}
