// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false && (k === 'draggable' || k === 'spellcheck')) { el.setAttribute(k, 'false'); continue; }
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== 'list' && k !== 'form' && k !== 'role') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}

const PATHS = {
  info: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17zM12 11v5.500M12 7.700h.01',   chevron: 'M9.500 6l6 6-6 6', folder: 'M3.500 7a1.500 1.500 0 0 1 1.500-1.500h4l2 2.500h8A1.500 1.500 0 0 1 20.500 9.500v8A1.500 1.500 0 0 1 19 19H5a1.500 1.500 0 0 1-1.500-1.500zM3.500 10h17', newfolder: 'M3.500 7a1.500 1.500 0 0 1 1.500-1.500h4l2 2.500h8A1.500 1.500 0 0 1 20.500 9.500v8A1.500 1.500 0 0 1 19 19H5a1.500 1.500 0 0 1-1.500-1.500zM12 10.800v5M9.500 13.300h5', move: 'M12 3.500v17M3.500 12h17M9.500 6L12 3.500 14.500 6M9.500 18l2.500 2.500 2.500-2.500M6 9.500L3.500 12 6 14.500M18 9.500l2.500 2.500-2.500 2.500', resize: 'M13 5h6v6M11 19H5v-6M19 5l-7 7M5 19l7-7', barup: 'M4 5h16v5H4zM4 14h16M4 18.500h10', bardown: 'M4 14h16v5H4zM4 5h16M4 9.500h10', newtab: 'M14 4h6v6M20 4l-9 9M18 13.500V19H5V6h5.500', dots: 'M6 12h.01M12 12h.01M18 12h.01', select: 'M4 6.500l1.500 1.500L8 5M4 13.500L5.500 15 8 12M12 6.500h8M12 13.500h8M12 19.500h8', space: 'M4 5h16v11H4zM8.500 20h7M12 16v4', page: 'M6 3.500h12v17H6z', name: 'M5 7V5h14v2M12 5v14M9.500 19h5', star: 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900 6.800 19.700l1-5.900L3.500 9.700l5.900-.8z', shield: 'M12 3.500l7 2.500v5.500c0 4.500-3 7.500-7 9-4-1.500-7-4.500-7-9V6z', trash2: 'M5 7h14',
  pencil: 'M4 20l1-4.500L16 4.500a2 2 0 0 1 2.800 0l.7.7a2 2 0 0 1 0 2.800L8.500 19 4 20zM14 6.500l3.500 3.500', undo: 'M8 5L4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-3', redo: 'M16 5l4 4-4 4M20 9H10a5.500 5.500 0 0 0 0 11h3', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', code: 'M8.500 7L3.500 12l5 5M15.500 7l5 5-5 5', trash: 'M5 7h14M9.500 7V4.500h5V7M7 7l.8 13h8.400L17 7', headline: 'M5 5h14M12 5v14M4 19h4M16 19h4', text: 'M4 6h16v12H4zM7.500 10h9M7.500 14h5', film: 'M4 5h16v14H4zM8 5v14M16 5v14M4 9.500h4M4 14.500h4M16 9.500h4M16 14.500h4', layout: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', gauge: 'M4.500 17a8.500 8.500 0 1 1 15 0M12 14l4-5', data: 'M12 4c4.500 0 7.500 1.200 7.500 3S16.500 10 12 10 4.500 8.800 4.500 7 7.500 4 12 4zM4.500 7v10c0 1.800 3 3 7.500 3s7.500-1.200 7.500-3V7M4.500 12c0 1.800 3 3 7.500 3s7.500-1.200 7.500-3', brush: 'M14 4l6 6-8 6-4-4zM8 12c-3 0-3 3-4.500 5 3 1.500 7 .5 6.500-3', puzzle: 'M4 8h5V6.500a2 2 0 1 1 4 0V8h5v4.500h-1.500a2 2 0 1 0 0 4H18V20H4z',
  open: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 6.800-1.200',
  pause: 'M8.5 5.5v13M15.5 5.5v13', check: 'M5 12.5l4.5 4.5L19 7.5', minus: 'M5 12h14', stop: 'M7 7h10v10H7z', skip: 'M6 6l9 6-9 6zM18.5 6v12', prev: 'M18 6l-9 6 9 6zM5.5 6v12', up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6',
  battery: 'M4 8h14v8H4zM20.5 10.5v3', camera: 'M4 8h11v9H4zM15 11.500l5-3v8l-5-3z', bot: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 11.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 16h8', house: 'M4 11l8-7 8 7M6.500 9.500V20h11V9.500', chart: 'M4 19h16M6 15l4-4 3 3 5-6', tv: 'M4 6h16v11H4zM9 20.500h6', bolt: 'M13 3L6 13.500h5L10 21l7-10.500h-5z', eye: 'M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z', power: 'M12 3.5v8M7 6.7a7.5 7.5 0 1 0 10 0', fan: 'M12 12c-1-3-1-8 2-8s3 5-2 8zM12 12c3-1 8-1 8 2s-5 3-8-2zM12 12c1 3 1 8-2 8s-3-5 2-8zM12 12c-3 1-8 1-8-2s5-3 8 2z', spark: 'M12 3l1.9 5.6L19.5 10.500l-5.600 1.900L12 18l-1.900-5.600L4.500 10.500l5.600-1.900zM18.500 16.500v4M16.500 18.500h4', play: 'M8 5.500v13l10.500-6.500z', blind: 'M4 4h16M5 4v13h14V4M5 8.500h14M5 13h14M12 17v3.500', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3', therm: 'M10 13.500V6a2 2 0 1 1 4 0v7.500a4.200 4.200 0 1 1-4 0zM12 9v8', drop: 'M12 3.500c3.500 4.200 5.500 7 5.500 10a5.500 5.500 0 0 1-11 0c0-3 2-5.800 5.500-10z', person: 'M12 11.500a3.800 3.800 0 1 0 0-7.600 3.800 3.800 0 0 0 0 7.600zM5 20.500a7 7 0 0 1 14 0',
  sun: 'M12 16.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400', soon: 'M4 6h16v14H4zM4 10.500h16M8.500 3.500v4M15.500 3.500v4M8 14.500h3', house: 'M4 11.500 12 4.500l8 7M6 10v9.500h12V10',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4.2l2.6 1.6M9.5 2.5h5',
  pad: 'M9 6h11M9 12h11M9 18h11M4 6l.8.8L6.3 5M4 12l.8.8 1.5-1.8M4 18l.8.8 1.5-1.8',
  back: 'M14.5 5.5 8 12l6.5 6.5',
  picture: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 9h.01',
  plus: 'M12 5v14M5 12h14',
  gear: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.5v5M8 14.5v5',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20',
  close: 'M6 6l12 12M18 6 6 18',
  next: 'M20 11a8 8 0 1 0-2.3 6.2M20 5v6h-6',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
};
export function svg(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(ns, 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.classList.add('i');
  const p = document.createElementNS(ns, 'path'); p.setAttribute('d', PATHS[name]); s.append(p);
  return s;
}

export const uid = () => crypto.randomUUID();
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

export async function pool(list, size, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(size, list.length) }, async () => {
    while (i < list.length) { const n = i++; await fn(list[n], n); }
  }));
}

const ALLOWED = ['http:', 'https:', 'chrome:', 'edge:', 'brave:'];
export function isLocalHost(host) {
  host = host.replace(/^\[|\]$/g, '');
  return !host.includes('.') || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.includes(':')
    || /\.(local|lan|home|internal|localdomain|test|arpa)$/i.test(host);
}
// Returns a safe URL or null. A full URL is kept exactly as it is.
export function safeUrl(raw) {
  let s = String(raw ?? '').trim();
  if (!s || /\s/.test(s) || s.length > 8000) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s) || /^[\w.-]+:\d+([/?#]|$)/.test(s)) {
    const host = s.split(/[/?#]/)[0].replace(/:\d+$/, '');
    if (!host) return null;
    s = (isLocalHost(host) ? 'http://' : 'https://') + s;
  }
  try {
    const u = new URL(s);
    if (!ALLOWED.includes(u.protocol) || !u.hostname) return null;
    return s;
  } catch { return null; }
}
export function looksLikeUrl(q) {
  q = q.trim();
  if (!q || /\s/.test(q)) return false;
  if (/^(https?|chrome|edge|brave):\/\//i.test(q)) return !!safeUrl(q);
  return /^(localhost|\d{1,3}(\.\d{1,3}){3}|([\w-]+\.)+[a-z]{2,})(:\d+)?([/?#].*)?$/i.test(q) && !!safeUrl(q);
}
// "open.spotify.com" -> "spotify", "www.bbc.co.uk" -> "bbc"
export function brandOf(url) {
  let host; try { host = new URL(url).hostname; } catch { return ''; }
  if (isLocalHost(host)) return '';
  const p = host.split('.');
  let n = p.length - 2;
  if (p.length > 2 && p.at(-1).length === 2 && /^(co|com|org|net|gov|ac|edu)$/.test(p.at(-2))) n--;
  return p[Math.max(0, n)];
}
export function titleOf(url) {
  const b = brandOf(url);
  if (b) return b[0].toUpperCase() + b.slice(1);
  try { return new URL(url).hostname; } catch { return ''; }
}
// "Tautulli - Home | My server" becomes "Tautulli": drops filler words and prefers the name that is also in the address.
const FILLER = /^(home|homepage|home page|dashboard|start|startpagina|overview|overzicht|log ?in|sign in|inloggen|aanmelden|welcome|welkom|index|main|untitled)$/i;
export function shortTitle(title, url) {
  const all = (title || '').trim().split(/\s+[|–—·•»]\s+|\s+-\s+/).map(x => x.trim()).filter(Boolean); if (all.length < 2) return (title || '').trim();
  const good = all.filter(x => !FILLER.test(x)), pick = good.length ? good : all, flat = x => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''), brand = flat(brandOf(url || ''));
  let front = true; try { front = new URL(url).pathname.split('/').filter(Boolean).length < 2; } catch {}
  return (front && brand.length > 2 && pick.find(x => flat(x) === brand || flat(x).startsWith(brand))) || pick[0];
}
export function originPattern(url) {
  try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? `${u.protocol}//${u.hostname}/*` : null; } catch { return null; }
}
export const hasOrigins = origins => chrome.permissions.contains({ origins }).catch(() => false);

const LETTER = ['#2f6f5e', '#39608f', '#a4483b', '#8a6a1f', '#6a4c8c', '#2b7a8c', '#9a4470', '#4d6b2f', '#b05a26', '#4a5568'];
export function letterIcon(title) {
  const s = (title || '?').replace(/[^\p{L}\p{N}]/gu, '') || '?';
  let n = 0; for (const c of title || '') n = (n * 31 + c.codePointAt(0)) >>> 0;
  return { kind: 'letter', text: [...s][0].toUpperCase(), background: LETTER[n % LETTER.length] };
}
// Colour from input -> #rrggbb, or null when empty, transparent or invalid.
export function toHex(c) {
  if (typeof c !== 'string') return null;
  c = c.trim();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c);
  if (m) return ('#' + (m[1].length === 3 ? [...m[1]].map(x => x + x).join('') : m[1])).toLowerCase();
  m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,/\s]+([\d.]+))?\s*\)$/i.exec(c);
  if (!m || (m[4] != null && +m[4] < 0.05)) return null;
  return '#' + [m[1], m[2], m[3]].map(x => clamp(+x, 0, 255).toString(16).padStart(2, '0')).join('');
}
export function luminance(hex) {
  const v = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
export const inkOn = hex => luminance(hex) > 0.62 ? '#17201f' : '#ffffff';

// Calculates a sum without eval. Returns null when it is not a sum.
export function calc(src) {
  const s = src.replace(/[×x]/g, '*').replace(/÷/g, '/').replace(/,(?=\d)/g, '.').replace(/\s+/g, '').replace(/=$/, '');
  if (!/^[-+*/^().%\d]+$/.test(s) || !/\d[-+*/^%]|\)[-+*/^]/.test(s) || !/[-+*/^%]/.test(s.replace(/^-/, ''))) return null;
  let i = 0;
  const atom = () => {
    if (s[i] === '-') { i++; return -power(); }
    if (s[i] === '+') { i++; return power(); }
    let v;
    if (s[i] === '(') { i++; v = sum(); if (s[i++] !== ')') throw 0; }
    else { const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i)); if (!m) throw 0; i += m[0].length; v = +m[0]; }
    while (s[i] === '%') { i++; v /= 100; }
    return v;
  };
  const power = () => { const a = atom(); if (s[i] === '^') { i++; return a ** power(); } return a; };
  const prod = () => { let a = power(); while (s[i] === '*' || s[i] === '/') a = s[i++] === '*' ? a * power() : a / power(); return a; };
  const sum = () => { let a = prod(); while (s[i] === '+' || s[i] === '-') a = s[i++] === '+' ? a + prod() : a - prod(); return a; };
  try { const v = sum(); return i === s.length && Number.isFinite(v) ? +v.toPrecision(12) : null; } catch { return null; }
}
