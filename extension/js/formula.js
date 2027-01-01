// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Small, safe language for rules and texts: state == "home", {{ states("sensor.power") | round }} W.
// It can only read values. There is no way to reach the page, the network or any script from here.
const TOKEN = /\s*(?:(\d+(?:\.\d+)?)|"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'|([A-Za-z_][\w]*)|(==|!=|<=|>=|[-+*/%~<>()|,]))/y;
function lex(src) {
  const out = []; TOKEN.lastIndex = 0; let at = 0;
  while (at < src.length) {
    if (!src.slice(at).trim()) break;
    TOKEN.lastIndex = at; const m = TOKEN.exec(src); if (!m) throw new SyntaxError(src.slice(at).trim().slice(0, 12));
    at = TOKEN.lastIndex; const str = m[2] ?? m[3];
    out.push(m[1] ? { v: +m[1] } : str !== undefined ? { v: str.replace(/\\(.)/g, '$1') } : m[4] ? { id: m[4] } : { op: m[5] });
    if (out.length > 400) throw new SyntaxError('…');
  }
  return out;
}
const num = v => typeof v === 'number' ? v : v === true ? 1 : v === false || v == null || v === '' ? 0 : Number(String(v).replace(',', '.'));
const same = (a, b) => { const x = num(a), y = num(b); return (a !== '' && b !== '' && typeof a !== 'boolean' && typeof b !== 'boolean' && Number.isFinite(x) && Number.isFinite(y)) ? x === y : String(a ?? '').toLowerCase() === String(b ?? '').toLowerCase(); };
const yes = v => !(v === false || v == null || v === '' || v === 0 || v === 'off' || v === 'false');
const FN = {
  round: (c, v, d = 0) => { const n = num(v); return Number.isFinite(n) ? +n.toFixed(Math.min(6, Math.max(0, num(d)))) : v; },
  abs: (c, v) => Math.abs(num(v)), min: (c, ...a) => Math.min(...a.map(num)), max: (c, ...a) => Math.max(...a.map(num)), int: (c, v) => Math.trunc(num(v)) || 0, float: (c, v) => num(v) || 0,
  lower: (c, v) => String(v ?? '').toLowerCase(), upper: (c, v) => String(v ?? '').toUpperCase(), title: (c, v) => String(v ?? '').replace(/(^|\s)\p{L}/gu, x => x.toUpperCase()),
  default: (c, v, d = '') => v == null || v === '' || v === 'unknown' || v === 'unavailable' ? d : v,
  states: (c, e) => c.get(String(e))?.state ?? 'unknown', name: (c, e) => c.get(String(e ?? c.entity))?.name ?? '',
  attr: (c, a, e) => c.get(String(e ?? c.entity))?.raw?.[String(a)] ?? '', state_attr: (c, e, a) => c.get(String(e))?.raw?.[String(a)] ?? '',
  crosswatch: (c, k) => c.cw?.(String(k)) ?? '',
  is_state: (c, e, v) => same(c.get(String(e))?.state, v), on: (c, ...l) => l.filter(e => c.isOn(String(e))).length, sum: (c, ...l) => l.reduce((n, e) => n + (num(c.get(String(e))?.state) || 0), 0),
};
function parse(src) {
  const T = lex(src); let i = 0, depth = 0;
  const peek = () => T[i], is = x => T[i] && (T[i].op === x || T[i].id === x), take = x => is(x) ? (i++, true) : false, need = x => { if (!take(x)) throw new SyntaxError(`${x} ?`); };
  const args = () => { const a = []; if (!is(')')) do a.push(cond()); while (take(',')); need(')'); return a; };
  const call = (n, first) => { if (!Object.hasOwn(FN, n)) throw new SyntaxError(n); const a = take('(') ? args() : []; const all = first ? [first, ...a] : a; return c => FN[n](c, ...all.map(f => f(c))); };
  function atom() {
    if (++depth > 60) throw new SyntaxError('…'); const k = T[i++]; let r;
    if (!k) throw new SyntaxError('…');
    if ('v' in k) r = () => k.v; else if (k.op === '(') { r = cond(); need(')'); } else if (k.op === '-') { const f = atom(); r = c => -num(f(c)); }
    else if (k.id === 'not') { const f = cmp(); r = c => !yes(f(c)); } else if (k.id === 'true' || k.id === 'false') r = () => k.id === 'true';
    else if (k.id === 'state') r = c => c.get(c.entity)?.state ?? 'unknown'; else if (k.id && is('(')) r = call(k.id); else throw new SyntaxError(k.id || k.op);
    while (take('|')) { const n = T[i++]; if (!n?.id) throw new SyntaxError('|'); r = call(n.id, r); }
    depth--; return r;
  }
  const bin = (next, ops) => () => { let l = next(); for (let o; peek() && (o = peek().op ?? peek().id) && Object.hasOwn(ops, o);) { i++; const a = l, b = next(), f = ops[o]; l = c => f(a(c), b(c), a, b, c); } return l; };
  const mul = bin(atom, { '*': (a, b) => num(a) * num(b), '/': (a, b) => num(b) ? num(a) / num(b) : 0, '%': (a, b) => num(b) ? num(a) % num(b) : 0 });
  const add = bin(mul, { '+': (a, b) => { const x = num(a), y = num(b); return Number.isFinite(x) && Number.isFinite(y) ? x + y : `${a}${b}`; }, '-': (a, b) => num(a) - num(b), '~': (a, b) => `${a ?? ''}${b ?? ''}` });
  const cmp = bin(add, { '==': same, '!=': (a, b) => !same(a, b), '<': (a, b) => num(a) < num(b), '>': (a, b) => num(a) > num(b), '<=': (a, b) => num(a) <= num(b), '>=': (a, b) => num(a) >= num(b) });
  const and = bin(cmp, { and: (a, b) => yes(a) && yes(b) }), or = bin(and, { or: (a, b) => yes(a) ? a : b });
  function cond() { const v = or(); if (!take('if')) return v; const q = or(); const e = take('else') ? cond() : () => ''; return c => yes(q(c)) ? v(c) : e(c); }
  const f = cond(); if (i < T.length) throw new SyntaxError(String(T[i].op ?? T[i].id ?? T[i].v)); return f;
}
const cache = new Map();
function compile(src) { let f = cache.get(src); if (!f) { try { f = parse(src); } catch (e) { f = { bad: e.message }; } if (cache.size > 400) cache.clear(); cache.set(src, f); } return f; }
export const check = src => compile(String(src)).bad ?? null;
export function truth(src, ctx) { const f = compile(String(src)); if (f.bad !== undefined) return false; try { return yes(f(ctx)); } catch { return false; } }
/* Text with {{ … }} in it. Numbers are written the way the user's language does. */
export function fillText(text, ctx) {
  return String(text ?? '').replace(/\{\{([\s\S]*?)\}\}/g, (_, src) => { const f = compile(src.trim()); if (f.bad !== undefined) return '?'; try { const v = f(ctx); return typeof v === 'number' ? new Intl.NumberFormat(ctx.lang, { maximumFractionDigits: 6 }).format(v) : v === true ? 'on' : v === false ? 'off' : String(v ?? ''); } catch { return '?'; } });
}
export function checkText(text) { for (const m of String(text ?? '').matchAll(/\{\{([\s\S]*?)\}\}/g)) { const b = check(m[1].trim()); if (b !== null) return b; } return /\{\{(?![\s\S]*\}\})/.test(String(text ?? '')) ? '}} ?' : null; }
// Every device a text or rule looks at, so its state can be followed.
export const entitiesIn = v => JSON.stringify(v ?? '').match(/\b[a-z_]+\.[a-z0-9_]+\b/g)?.filter(e => /^(light|switch|fan|input_boolean|humidifier|cover|media_player|scene|script|button|input_button|automation|sensor|binary_sensor|climate|weather|person|lock|alarm_control_panel|input_number|input_select|select|number|vacuum|camera|calendar|timer|sun|zone|device_tracker)\./.test(e)) || [];
