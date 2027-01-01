// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// The settings an element can carry. Everything that comes from code, a backup or sync passes through here.
import { safeUrl } from './util.js';
import { SCENES } from './store.js';
import { PHOTO_IDS } from './photos.js';
import { ENTITY } from './store.js';

export const ACTIONS = ['default', 'none', 'toggle', 'details', 'url', 'service'];
// Locks and alarms can only be looked at, whatever an element asks for.
export const SERVICES = /^(light|switch|fan|input_boolean|humidifier|cover|media_player|scene|script|button|input_button|automation|climate|vacuum|input_number|number|input_select|select|timer)\.[a-z0-9_]+$/;
const text = (v, n) => v == null || typeof v === 'object' ? undefined : String(v).slice(0, n) || undefined, num = (v, a, b) => Number.isFinite(+v) && v !== '' && v !== null && v !== true && v !== false ? Math.min(b, Math.max(a, +v)) : undefined;
const color = v => typeof v === 'string' && /^(#[0-9a-f]{3,8}|auto|none|[a-z]{3,24})$/i.test(v) ? v : undefined;
const drop = o => { const r = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)); return Object.keys(r).length ? r : undefined; };
export const cleanLook = l => l && drop({ bg: color(l.bg), fg: color(l.fg), line: color(l.line), lineW: num(l.lineW, 0, 8), r: num(l.r, 0, 80), o: num(l.o, 5, 100), sh: num(l.sh, 0, 100), fs: num(l.fs, 60, 180) });
function action(a) {
  if (!a || !ACTIONS.includes(a.do) || a.do === 'default') return undefined;
  const o = { do: a.do };
  if (a.do === 'url') { o.url = safeUrl(String(a.url || '')); if (!o.url) return undefined; }
  if (a.do === 'service') { if (!SERVICES.test(a.service || '')) return undefined; o.service = a.service; if (ENTITY.test(a.entity || '')) o.entity = a.entity; if (a.data && typeof a.data === 'object') o.data = Object.fromEntries(Object.entries(a.data).slice(0, 12).filter(([k, v]) => /^\w+$/.test(k) && k !== 'entity_id' && ['string', 'number', 'boolean'].includes(typeof v))); }
  return o;
}
// Own CSS may style the element, but not load anything or reach outside it.
export function cleanCss(css) {
  css = text(css, 4000); if (!css) return undefined;
  if (/position\s*:\s*fixed|url\s*\(|image-set|@import|@font-face|@namespace|expression|<|\\|src\s*\(/i.test(css)) return undefined;
  let d = 0; for (const c of css) { if (c === '{') d++; if (c === '}' && --d < 0) return undefined; } return d ? undefined : css;
}
export function cleanOpt(o) {
  if (!o || typeof o !== 'object') return undefined;
  const rules = Array.isArray(o.rules) ? o.rules.slice(0, 20).map(r => r && drop({ if: text(r.if, 400), hide: r.hide === true || undefined, text: text(r.text, 400), look: cleanLook(r.look) })).filter(r => r?.if) : [];
  return drop({ photo: typeof o.photo === 'boolean' ? o.photo : undefined, noName: o.noName === true || undefined, noState: o.noState === true || undefined, noIcon: o.noIcon === true || undefined, here: o.here === true || undefined, text: text(o.text, 600), second: text(o.second, 600), src: ['soon', 'asks', 'now', 'continue', 'watchlist'].includes(o.src) ? o.src : undefined, img: /^[0-9a-f]{64}$/.test(o.img) ? o.img : undefined,
    look: cleanLook(o.look), rules: rules.length ? rules : undefined, tap: action(o.tap), hold: action(o.hold), dbl: action(o.dbl), css: cleanCss(o.css) });
}

// How one space looks: its own style, background and way of placing things.
export const STYLES = ['glass', 'night', 'clear', 'bold', 'paper'];
const styleId = v => typeof v === 'string' && (STYLES.includes(v) || /^own-[\w-]{1,40}$/.test(v)) ? v : undefined;
export function cleanRoom(r) {
  if (!r || typeof r !== 'object') return undefined; const b = r.bg;
  return drop({ style: styleId(r.style), free: r.free === true || undefined, w: num(r.w, 200, 6000), h: num(r.h, 200, 4000), cap: num(r.cap, 1, 400),
    bg: b && drop({ source: ['scene', 'online', 'photo', 'color'].includes(b.source) ? b.source : undefined, scene: SCENES.includes(b.scene) ? b.scene : undefined, photo: PHOTO_IDS.includes(b.photo) ? b.photo : undefined, color: /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : undefined, own: text(b.own, 60) }) });
}
export const PARTS = ['clock', 'date', 'weather', 'solar', 'bar', 'search'];
export const cleanHead = l => { const k = Array.isArray(l) ? [...new Set(l)].filter(x => PARTS.includes(x)) : []; return [...k, ...PARTS.filter(x => !k.includes(x))]; };
export const cleanStyles = l => Array.isArray(l) ? l.slice(0, 30).map(s => s && styleId(s.id) && s.id.startsWith('own-') && { id: s.id, name: text(s.name, 40) || '?', base: STYLES.includes(s.base) ? s.base : 'glass', look: cleanLook(s.look) }).filter(Boolean) : [];
export const cleanStyle = styleId;
export const cleanPos = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) ? { x: Math.round(p.x), y: Math.round(p.y), ...(Number.isFinite(p.z) && { z: Math.round(p.z) }) } : undefined;
