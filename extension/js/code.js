// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Elements as readable text and back. A small part of YAML: keys, lists, text, numbers, yes/no. Nothing in it can run.
import { cleanOpt, ACTIONS } from './opt.js';
import { safeUrl, isLocalHost } from './util.js';
import { ENTITY } from './store.js';
import { check, checkText } from './formula.js';

export class CodeError extends Error { constructor(line, code, extra = '') { super(code); this.line = line; this.code = code; this.extra = extra; } }
const plain = /^[A-Za-z\u00c0-\u024f][\w\u00c0-\u024f .\-/]*$/, word = /^(true|false|yes|no|ja|nee|null|on|off)$/i;
const scalar = v => typeof v === 'number' || typeof v === 'boolean' ? String(v) : plain.test(v) && !word.test(v) && v === v.trim() ? v : v.includes('"') && !/[\n\\]/.test(v) ? `'${v.replace(/'/g, "''")}'` : JSON.stringify(v);
const bare = x => typeof x === 'object' && x !== null && !Object.values(x).some(y => y != null && y !== '' && !bare(y));
export function dump(v, pad = '') {
  return Object.entries(v).filter(([, x]) => x != null && x !== '' && !bare(x)).map(([k, x]) => {
    if (Array.isArray(x)) return `${pad}${k}:\n` + x.map(y => typeof y === 'object' ? `${pad}  - ` + dump(y, pad + '    ').trimStart() : `${pad}  - ${scalar(y)}`).join('\n');
    if (typeof x === 'object') return `${pad}${k}:\n${dump(x, pad + '  ')}`;
    if (typeof x === 'string' && x.includes('\n')) return `${pad}${k}: |\n` + x.split('\n').map(l => `${pad}  ${l}`).join('\n');
    return `${pad}${k}: ${scalar(x)}`;
  }).join('\n');
}
export function load(src) {
  const L = src.replace(/\r/g, '').split('\n').map((raw, i) => ({ raw, n: i + 1, ind: raw.match(/^ */)[0].length, text: raw.trim() })); let i = 0;
  if (L.length > 6000) throw new CodeError(1, 'long');
  const skip = () => { while (i < L.length && (!L[i].text || L[i].text.startsWith('#'))) i++; };
  const value = (s, n) => {
    s = s.trim(); if (/^"/.test(s)) { try { return JSON.parse(s.match(/^"(?:[^"\\]|\\.)*"/)?.[0] ?? ''); } catch { throw new CodeError(n, 'quote'); } }
    if (/^'/.test(s)) { const m = s.match(/^'((?:[^']|'')*)'/); if (!m) throw new CodeError(n, 'quote'); return m[1].replace(/''/g, "'"); }
    s = s.replace(/\s+#.*$/, ''); if (/^-?\d+(\.\d+)?$/.test(s)) return +s; if (/^\d+(\.\d+)?%$/.test(s)) return parseFloat(s); if (/^(true|yes|ja)$/i.test(s)) return true; if (/^(false|no|nee)$/i.test(s)) return false; return s;
  };
  const pair = /^([A-Za-z_][\w-]*)\s*:(?:\s+(.*)|)$/;
  function block(ind, deep = 0) {
    if (deep > 12) throw new CodeError(L[i].n, 'deep'); skip(); if (i >= L.length || L[i].ind < ind) return {};
    if (/\t/.test(L[i].raw.match(/^\s*/)[0])) throw new CodeError(L[i].n, 'tab');
    if (/^-(\s|$)/.test(L[i].text)) {
      const out = [], at = L[i].ind;
      for (skip(); i < L.length && L[i].ind === at && /^-(\s|$)/.test(L[i].text); skip()) {
        const rest = L[i].text.slice(1).trim();
        if (pair.test(rest)) { const move = L[i].raw.indexOf(rest, at + 1); L[i] = { ...L[i], ind: move, text: rest }; out.push(block(move, deep + 1)); }
        else if (!rest) { i++; out.push(block(at + 1, deep + 1)); } else out.push(value(rest, L[i++].n));
      }
      return out;
    }
    const out = Object.create(null), at = L[i].ind;
    for (skip(); i < L.length && L[i].ind === at; skip()) {
      const l = L[i], m = pair.exec(l.text); if (!m) throw new CodeError(l.n, 'line', l.text.slice(0, 24)); if (m[1] in out) throw new CodeError(l.n, 'twice', m[1]); i++;
      const v = (m[2] || '').trim(); LINES.set(m[1], l.n);
      if (/^[|>]-?$/.test(v)) { const rows = []; let base = null; while (i < L.length && (!L[i].text || L[i].ind > at)) { base ??= L[i].text ? L[i].ind : null; rows.push(L[i].raw.slice(base ?? 0)); i++; } out[m[1]] = rows.join('\n').trimEnd(); }
      else if (!v || v.startsWith('#')) { skip(); out[m[1]] = i < L.length && (L[i].ind > at || (L[i].ind === at && /^-(\s|$)/.test(L[i].text))) ? block(L[i].ind, deep + 1) : ''; }
      else out[m[1]] = value(v, l.n);
    }
    if (i < L.length && L[i].ind > at) throw new CodeError(L[i].n, 'indent');
    return out;
  }
  LINES.clear(); skip(); if (i >= L.length) return {}; const r = block(L[i].ind); skip(); if (i < L.length) throw new CodeError(L[i].n, 'indent'); return r;
}
const LINES = new Map();
// The same words in Dutch are understood too.
const NL = { soort: 'type', naam: 'name', adres: 'url', apparaat: 'entity', plek: 'place', formaat: 'size', icoon: 'icon', foto: 'photo', tekst: 'text', regel2: 'second', stijl: 'style', regels: 'rules', als: 'if', verberg: 'hide', tikken: 'tap', vasthouden: 'hold', dubbeltikken: 'double', doe: 'do', dienst: 'service', gegevens: 'data', achtergrond: 'background', kleur: 'color', rand: 'border', randdikte: 'border_width', afronding: 'radius', doorzichtig: 'opacity', schaduw: 'shadow', lettergrootte: 'font_size', bron: 'source', dynamisch: 'grow' };
const VAL = { pil: 'pill', kop: 'heading', kaart: 'card', apparaat: 'device', snelkoppeling: 'shortcut', map: 'folder' };
const english = v => Array.isArray(v) ? v.map(english) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [NL[k] || k, english(x)])) : v;
const SIZE = { '1x1': undefined, '2x1': 'w', '3x1': 'b', '2x2': 'l', '4x2': 'x' }, KIND = { link: 'shortcut', ha: 'device', head: 'heading', card: 'card', wall: 'posters', folder: 'folder' };
const LOOK = { bg: 'background', fg: 'color', line: 'border', lineW: 'border_width', r: 'radius', o: 'opacity', sh: 'shadow', fs: 'font_size' };
const lookOut = l => Object.fromEntries(Object.entries(LOOK).map(([a, b]) => [b, l?.[a]])), lookIn = s => Object.fromEntries(Object.entries(LOOK).map(([a, b]) => [a, s?.[b]]));
const actOut = a => !a ? undefined : a.do && !a.url && !a.service ? a.do : { do: a.do, url: a.url, service: a.service, entity: a.entity, data: a.data }, actIn = a => typeof a === 'string' ? { do: a } : a || undefined;

export function toCode(it, share) {
  const o = it.opt || {}, secret = share && it.type === 'link';
  return dump({ type: KIND[it.type], place: it.zone === 'bar' ? 'bar' : it.zone === 'foot' ? 'bottom' : undefined, name: it.title, url: it.type === 'link' && !(secret && isLocalHost(host(it.url))) ? it.url : undefined, entity: it.entity, source: it.type === 'wall' ? o.src || 'soon' : undefined,
    size: it.size ? Object.keys(SIZE).find(k => SIZE[k] === it.size) : undefined, grow: it.auto || undefined, icon: it.glyph, photo: o.photo, text: o.text, second: o.second, style: lookOut(o.look),
    rules: (o.rules || []).map(r => ({ if: r.if, hide: r.hide || undefined, text: r.text, ...lookOut(r.look) })), tap: actOut(o.tap), hold: actOut(o.hold), double: actOut(o.dbl), css: o.css });
}
const host = u => { try { return new URL(u).hostname; } catch { return ''; } };
export const pageCode = (items, share) => items.map(i => '- ' + toCode(i, share).replace(/\n/g, '\n  ')).join('\n');

/* Returns the changed fields. Throws a CodeError with the line when something is wrong, so nothing half-finished is saved. */
export function fromCode(src, was) {
  const c = english(load(src)); if (Array.isArray(c)) throw new CodeError(1, 'one'); return fields(c, was);
}
export function fieldsOf(c, was) { return fields(english(c), was); }
function fields(c, was) {
  const at = k => LINES.get(k) || LINES.get(Object.keys(NL).find(n => NL[n] === k)) || 1, bad = (k, code, x) => { throw new CodeError(at(k), code, x ?? k); };
  const kind = VAL[c.type] || c.type, type = Object.keys(KIND).find(k => KIND[k] === kind) || (kind === 'pill' ? (c.entity ? 'ha' : c.url ? 'link' : 'card') : was?.type); if (!type) bad('type', 'type', String(c.type ?? ''));
  for (const k in c) if (!['type', 'place', 'name', 'url', 'entity', 'source', 'size', 'grow', 'icon', 'photo', 'text', 'second', 'style', 'rules', 'tap', 'hold', 'double', 'css'].includes(k)) bad(k, 'unknown');
  const out = { type, title: String(c.name ?? was?.title ?? '').slice(0, 200), zone: kind === 'pill' || c.place === 'bar' ? 'bar' : ['bottom', 'onder'].includes(c.place) ? 'foot' : null };
  if (type === 'ha') { if (!ENTITY.test(c.entity || '')) bad('entity', 'entity'); out.entity = c.entity; }
  if (type === 'link') { out.url = safeUrl(String(c.url ?? was?.url ?? '')); if (!out.url) bad('url', 'url'); }
  if (c.size !== undefined && !(String(c.size) in SIZE)) bad('size', 'size'); out.size = SIZE[String(c.size)]; out.auto = c.grow === true || undefined;
  if (c.icon && !/^[a-z0-9-]+:[a-z0-9-]+$/.test(c.icon)) bad('icon', 'icon'); out.glyph = c.icon || undefined;
  for (const k of ['text', 'second']) { const b = checkText(c[k]); if (b !== null) bad(k, 'formula', b); }
  const color = (o, w) => { for (const k of ['background', 'color', 'border']) if (o?.[k] !== undefined && o[k] !== '' && !/^(#[0-9a-f]{3,8}|auto|none|[a-z]+)$/i.test(o[k])) bad(k, 'color'); };
  color(c.style); if (c.rules && !Array.isArray(c.rules)) bad('rules', 'list');
  for (const r of c.rules || []) { const b = r?.if == null ? 'if' : check(r.if); if (b !== null) bad('if', 'formula', b); const t = checkText(r.text); if (t !== null) bad('text', 'formula', t); color(r); }
  for (const k of ['tap', 'hold', 'double']) { const a = actIn(c[k]); if (a && !ACTIONS.includes(a.do)) bad(k, 'action', String(a.do)); }
  out.opt = cleanOpt({ photo: c.photo, text: c.text, second: c.second, src: c.source, css: c.css, look: lookIn(c.style), rules: (c.rules || []).map(r => ({ if: r.if, hide: r.hide, text: r.text, look: lookIn(r) })), tap: actIn(c.tap), hold: actIn(c.hold), dbl: actIn(c.double), img: was?.opt?.img });
  if (c.css && !out.opt?.css) bad('css', 'css');
  return out;
}
