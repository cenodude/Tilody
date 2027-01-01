// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Chooses, changes and shows the background. Every scene has its own tint for windows and the search bar.
import { S, room, setKey, setSettings, SCENES } from './store.js';
import { dbGet, dbSet, dbDel, dbKeys, makePhoto } from './images.js';
import { uid, h } from './util.js';
import { lang, t } from './i18n.js';
import { PHOTOS, PHOTO_IDS, photoUrl } from './photos.js';

export const TINT = { dawn: '#33284a', dunes: '#173f4c', pines: '#18383a', moonlit: '#14204a', aurora: '#0b2c38', islands: '#3a2655', lilac: '#34305f', canyon: '#4a2240', lagoon: '#0c4256', milkyway: '#1d1840', meadow: '#1d4634' };
export const sceneUrl = (id, small) => chrome.runtime.getURL(`scenes/${id}${small ? '-s' : ''}.webp`);
const PERIOD = { hour: 36e5, day: 864e5 };
const tabSeed = Math.floor(Math.random() * 1e6);
let shown = null, shownUrl = null;

function index(n) {
  const r = S.settings.bgRotate, tz = new Date().getTimezoneOffset() * 6e4;
  const base = r === 'tab' ? tabSeed : PERIOD[r] ? Math.floor((Date.now() - tz) / PERIOD[r]) : 0;
  return (base + (S.bg.offset || 0)) % n;
}
const online = () => S.settings.bgRotate === 'never' ? S.settings.photo : PHOTO_IDS[index(PHOTO_IDS.length)];
// Fetches a photo once and keeps the last few, so a new tab never waits for the network.
const loading = new Map();
function getOnline(id) {
  if (!loading.has(id)) loading.set(id, (async () => {
    const key = 'online:' + id, hit = await dbGet('photos', key); if (hit) return hit;
    const r = await fetch(photoUrl(id, 2400, 1350), { credentials: 'omit', signal: AbortSignal.timeout(30000) }); if (!r.ok) throw 0;
    const p = { ...await makePhoto(await r.blob()), at: Date.now() }; await dbSet('photos', key, p);
    const keys = (await dbKeys('photos')).filter(k => k.startsWith('online:')), all = await Promise.all(keys.map(async k => [k, (await dbGet('photos', k)).at]));
    for (const [k] of all.sort((a, b) => b[1] - a[1]).slice(5)) await dbDel('photos', k);
    return p;
  })().catch(e => { loading.delete(id); throw e; }));
  return loading.get(id);
}
const scene = () => S.settings.bgRotate === 'never' ? S.settings.scene : SCENES[index(SCENES.length)];
let bootWas = '';
export async function applyBackground() {
  const own = room().bg, s = own?.source ? { ...S.settings, bgSource: own.source, bgColor: own.color || S.settings.bgColor, bgRotate: 'never' } : S.settings, r = document.documentElement.style, photos = S.bg.photos, id = own?.source ? own.scene || S.settings.scene : scene();
  let bg = `url("${sceneUrl(id)}"),url("${sceneUrl(id, true)}")`, tint = TINT[id], photo = null;
  if (s.bgSource === 'color') { bg = `linear-gradient(${s.bgColor},${s.bgColor})`; tint = `color-mix(in oklab,${s.bgColor} 45%,#10131c)`; }
  if (s.bgSource === 'photo' && photos.length) { photo = (own?.own && photos.find(p => p.id === own.own)) || photos[own?.source ? 0 : index(photos.length)]; tint = photo.tint || '#1d222e'; }
  if (s.bgSource === 'online') {
    const id = own?.source ? own.photo || S.settings.photo : online(), key = 'online:' + id; let p = await dbGet('photos', key);
    if (!p) { getOnline(id).then(applyBackground).catch(() => {}); } // show the landscape until the photo is ready
    else { photo = { id: key, thumb: p.thumb, blob: p.blob }; tint = p.tint; if (s.bgRotate !== 'never') getOnline(PHOTO_IDS[(PHOTO_IDS.indexOf(id) + 1) % PHOTO_IDS.length]).catch(() => {}); }
  }
  const who = photo && s.bgSource === 'online' && PHOTOS.find(p => 'online:' + p.id === photo.id), credit = document.getElementById('credit');
  credit?.replaceChildren(...(who ? [h('a', { href: who.page }, t('photoBy', { n: who.by }))] : []));
  r.setProperty('--bg', bg); r.setProperty('--tint', tint); r.setProperty('--blur', s.blur + 'px'); r.setProperty('--dim', s.dim / 100);
  r.setProperty('--thumb', photo ? `url("${photo.thumb}")` : 'none');
  const boot = JSON.stringify({ bg, tint, thumb: photo?.thumb, blur: s.blur, dim: s.dim, theme: s.theme, lang: lang() }); try { if (boot !== bootWas && boot !== localStorage.getItem('boot')) localStorage.setItem('boot', boot); bootWas = boot; } catch {}
  dispatchEvent(new Event('tilody:bg'));
  const el = document.getElementById('bg-photo');
  if (photo?.id === shown) return;
  shown = photo?.id ?? null;
  if (!photo) { el.style.backgroundImage = ''; el.classList.remove('on'); return; }
  const b = photo.blob || await dbGet('photos', photo.id);
  if (!b || shown !== photo.id) return;
  const u = URL.createObjectURL(b), im = new Image(); im.src = u; await im.decode().catch(() => {});
  if (shown !== photo.id) return URL.revokeObjectURL(u);
  el.style.backgroundImage = `url("${u}")`; el.classList.add('on');
  if (shownUrl) URL.revokeObjectURL(shownUrl); shownUrl = u;
}
const after = (list, v) => list[(list.indexOf(v) + 1) % list.length];
export const nextBackground = () => S.settings.bgRotate === 'never' && S.settings.bgSource === 'scene' ? setSettings({ scene: after(SCENES, S.settings.scene) })
  : S.settings.bgRotate === 'never' && S.settings.bgSource === 'online' ? setSettings({ photo: after(PHOTO_IDS, S.settings.photo) })
  : setKey('bg', { ...S.bg, offset: (S.bg.offset || 0) + 1 });
export async function addPhotos(blobs) {
  const add = [];
  for (const b of blobs) try { const p = await makePhoto(b), id = uid(); await dbSet('photos', id, p.blob); add.push({ id, thumb: p.thumb, tint: p.tint }); } catch {}
  if (add.length) await setKey('bg', { ...S.bg, photos: [...S.bg.photos, ...add] });
  return add.length;
}
export async function removePhoto(id) {
  await setKey('bg', { ...S.bg, photos: S.bg.photos.filter(p => p.id !== id) });
  await dbDel('photos', id);
}
