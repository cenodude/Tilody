// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Finds icons: the site itself, Dashboard Icons, Iconify and Chrome's favicon.
import { S } from './store.js';
import { makeIcon, hashOf } from './images.js';
import { brandOf, originPattern, hasOrigins, pool } from './util.js';

const CDN = 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/';
const ICONIFY = 'https://api.iconify.design/';
const timeout = () => AbortSignal.timeout(4000);

async function grab(url) {
  const r = await fetch(url, { signal: timeout(), credentials: 'omit' });
  if (!r.ok) throw new Error(r.status);
  return r.blob();
}

// --- Dashboard Icons list: included, refreshed every week ---
const compact = s => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '');
let list;
async function dashList() {
  if (list) return list;
  const base = await (await fetch(chrome.runtime.getURL('data/dashboard-icons.json'))).json();
  let names = base.names;
  const { dash } = await chrome.storage.local.get('dash');
  if (dash?.names?.length > 1000) names = dash.names;
  if (S.settings.onlineIcons && !(dash?.at > Date.now() - 7 * 864e5)) {
    fetch(CDN + 'tree.json', { signal: timeout() }).then(r => r.json()).then(t => {
      const n = t.webp.map(x => x.replace(/\.webp$/, ''));
      if (n.length > 1000) chrome.storage.local.set({ dash: { at: Date.now(), names: n } });
    }).catch(() => {});
  }
  const map = new Map(Object.entries(base.aliases));
  for (const n of names) map.set(compact(n), n);
  return list = { names, map };
}
function near(a, b) { // hooguit één letter verschil
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < a.length - i && j < b.length - i && a.at(-1 - j) === b.at(-1 - j)) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}
const GENERIC = /^(home|dashboard|login|inloggen|index|welcome|welkom|start|web|app|the|my|mijn|new|file|manager)$/;
export async function matchDash(title, url) {
  const { names, map } = await dashList(), out = new Map();
  const add = (n, score) => { if (n && !(out.get(n) >= score)) out.set(n, score); };
  for (const part of (title || '').split(/\s+[-|–—:•]\s+/)) {
    const words = part.normalize('NFKD').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).slice(0, 5);
    if (!words.length || (words.length === 1 && GENERIC.test(words[0]))) continue;
    for (let n = words.length; n > 0; n--) {
      const key = words.slice(0, n).join('');
      if (key.length < 2 || (n === 1 && GENERIC.test(key))) continue;
      add(map.get(key), n === words.length ? 90 : 78);
    }
    const all = words.join('');
    if (!map.has(all) && all.length > 4) for (const [k, n] of map) if (k.length > 4 && near(k, all)) { add(n, 60); break; }
  }
  const b = compact(brandOf(url || '')); if (b) add(map.get(b), 90);
  for (const [n, sc] of [...out]) for (const v of ['-light', '-dark', '-alt']) if (sc >= 78 && names.includes(n + v)) add(n + v, 40);
  return [...out].sort((x, y) => y[1] - x[1]).slice(0, 7).map(([name, score]) => ({ name, score }));
}
export async function searchDash(term) {
  const q = compact(term), { map } = await dashList(), hit = [];
  for (const [k, n] of map) if (k.includes(q) && !hit.includes(n)) hit.push(n);
  return hit.sort((a, b) => (compact(b) === q) - (compact(a) === q) || compact(b).startsWith(q) - compact(a).startsWith(q) || a.length - b.length);
}
export const dashUrl = n => `${CDN}webp/${encodeURIComponent(n)}.webp`;

async function iconifyNames(term, all) {
  const p = all ? '' : '&prefixes=logos,skill-icons,simple-icons';
  const r = await fetch(`${ICONIFY}search?query=${encodeURIComponent(term)}${p}&limit=32`, { signal: timeout() });
  return (await r.json()).icons || [];
}
const iconifyUrl = n => { const [p, x] = n.split(':'); return `${ICONIFY}${p}/${x}.svg?color=%23333333`; };

// --- Icons of the site itself ---
const ICON_REL = /(^|\s)(icon|apple-touch-icon|apple-touch-icon-precomposed)(\s|$)/i;
async function siteUrls(url) {
  const found = [], push = (href, base) => { try { const u = new URL(href, base).href; if (/^(https?|data):/.test(u) && !found.includes(u)) found.push(u); } catch {} };
  try {
    const r = await fetch(url, { signal: timeout(), credentials: 'omit' });
    const doc = new DOMParser().parseFromString((await r.text()).slice(0, 5e5), 'text/html');
    const base = new URL(doc.querySelector('base')?.getAttribute('href') || '', r.url).href;
    const links = [...doc.querySelectorAll('link[rel][href]')];
    links.filter(l => ICON_REL.test(l.rel)).forEach(l => push(l.getAttribute('href'), base));
    const mf = links.find(l => /(^|\s)manifest(\s|$)/i.test(l.rel));
    if (mf) {
      const mu = new URL(mf.getAttribute('href'), base).href;
      const j = await (await fetch(mu, { signal: timeout(), credentials: 'omit' })).json();
      (j.icons || []).filter(i => !/monochrome/.test(i.purpose || '')).forEach(i => push(i.src, mu));
    }
  } catch {}
  for (const p of ['/apple-touch-icon.png', '/favicon.svg', '/favicon.ico']) push(p, url);
  return found.slice(0, 14);
}

async function chromeFavicon(url) {
  const f = u => { const x = new URL(chrome.runtime.getURL('/_favicon/')); x.searchParams.set('pageUrl', u); x.searchParams.set('size', '64'); return grab(x.href); };
  const [a, none] = await Promise.all([f(url), f('https://onbekend.invalid/')]);
  if (await hashOf(a) === await hashOf(none)) throw new Error('standaardicoon');
  return a;
}

/* Searches all sources at once. onFound gets the sorted list every time.
   extra: blobs fetched beforehand (from the toolbar button). */
export async function findIcons({ url, title, extra = [], onFound = () => {}, signal }) {
  const got = [], seen = new Set();
  const add = async (source, blob, score) => {
    try {
      const ic = await makeIcon(blob);
      if (signal?.aborted || seen.has(ic.id)) return;
      if (ic.flat && source !== 'iconify') score -= 45; // flat squares are rarely a logo
      seen.add(ic.id);
      got.push({ ...ic, source, score });
      got.sort((a, b) => b.score - a.score);
      onFound(got.slice(0, 12));
    } catch {}
  };
  const addSite = async b => {
    try { const { px } = await makeIcon(b); await add('site', b, px >= 128 ? 100 + Math.min(px, 512) / 512 : 20 + Math.min(px, 128) / 4); } catch {}
  };
  const jobs = extra.map(addSite);
  const web = /^https?:/i.test(url || '');
  const online = S.settings.onlineIcons;

  if (web && !extra.length) jobs.push((async () => {
    if (!await hasOrigins([originPattern(url)])) return;
    await pool(await siteUrls(url), 6, async u => { try { await addSite(await grab(u)); } catch {} });
  })());
  if (online) {
    // The list is searched locally; only the logo that was found is downloaded.
    jobs.push((async () => pool(await matchDash(title, url), 6, async m => { try { await add('dashboard', await grab(dashUrl(m.name)), m.score); } catch {} }))());
    const term = brandOf(url || '');
    if (term.length > 1) jobs.push((async () => {
      const names = await iconifyNames(term);
      const rank = n => { const [p, x] = n.split(':'); const exact = [term, term + '-icon'].includes(x);
        return (exact ? 70 : x.startsWith(term) ? 34 : 8) + (p === 'logos' ? 6 : p === 'skill-icons' ? 4 : 0) + (x.endsWith('-icon') ? 3 : 0); };
      await pool(names.sort((a, b) => rank(b) - rank(a)).slice(0, 6), 6, async n => { try { await add('iconify', await grab(iconifyUrl(n)), rank(n)); } catch {} });
    })().catch(() => {}));
  }
  if (web) jobs.push(chromeFavicon(url).then(b => add('chrome', b, 22)).catch(() => {}));
  await Promise.all(jobs);
  return got.slice(0, 12);
}

// Free search by the user.
export async function searchIcons(term, { all = false, onFound = () => {}, signal } = {}) {
  const got = [], seen = new Set();
  const add = (source, order) => async u => {
    try {
      const ic = await makeIcon(await grab(u));
      if (signal?.aborted || seen.has(ic.id)) return;
      seen.add(ic.id); got.push({ ...ic, source, score: -order });
      got.sort((a, b) => b.score - a.score); onFound([...got]);
    } catch {}
  };
  let failed = 0;
  const [dash, ify] = await Promise.all([
    searchDash(term).catch(() => (failed++, [])), iconifyNames(term, all).catch(() => (failed++, [])),
  ]);
  const urls = [];
  dash.slice(0, 16).forEach((n, i) => urls.push([dashUrl(n), 'dashboard', i * 2]));
  ify.slice(0, all ? 32 : 12).forEach((n, i) => urls.push([iconifyUrl(n), 'iconify', i * 2 + 1]));
  urls.sort((a, b) => a[2] - b[2]);
  await pool(urls, 8, ([u, s, o]) => add(s, o)(u));
  return { found: got, offline: !got.length && (failed > 0 || urls.length > 0) };
}
