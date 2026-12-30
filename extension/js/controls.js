// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Rows, switches, sliders and colours: used by the edit panel and the settings window, so both look and work the same.
import { h, debounce, toHex } from './util.js';
import { t } from './i18n.js';

export const SWATCH = ['#ffffff', '#12121c', '#8b7bff', '#ff7a8a', '#ff9478', '#ffb648', '#3ddc97', '#56b8ff'];
export const row = (label, control, why) => h('div', { class: 'orow' }, h('div', { class: 'olabel' }, h('span', {}, label), why && h('small', {}, why)), control);
export const seg = (options, now, run, label) => h('div', { class: 'oseg', role: 'radiogroup', 'aria-label': label || '' }, options.map(([v, text]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === now), onclick: e => { [...e.currentTarget.parentElement.children].forEach(b => b.setAttribute('aria-checked', String(b === e.currentTarget))); run(v); } }, text)));
export const flick = (now, run, label) => h('input', { type: 'checkbox', role: 'switch', checked: !!now, 'aria-label': label || '', onchange: e => run(e.target.checked) });
export const slider = (label, now, [a, b], unit, run) => { const out = h('output', {}, now + unit), go = debounce(run, 50); return h('label', { class: 'oslide' }, h('span', {}, label, out), h('input', { type: 'range', min: a, max: b, value: now, oninput: e => { out.textContent = e.target.value + unit; go(+e.target.value); } })); };
export const colours = (label, now, run, extra = []) => {
  const box = h('div', { class: 'oswatch', role: 'radiogroup', 'aria-label': label }), set = v => { now = v; draw(); run(v); };
  const draw = () => box.replaceChildren(h('button', { type: 'button', class: 'sw as', role: 'radio', 'aria-checked': String(!now), title: t('asStyle'), 'aria-label': t('asStyle'), onclick: () => set(undefined) }), ...extra.map(([v, name]) => h('button', { type: 'button', class: 'sw ' + v, role: 'radio', 'aria-checked': String(now === v), title: name, 'aria-label': name, onclick: () => set(v) })),
    ...SWATCH.map(c => h('button', { type: 'button', class: 'sw', role: 'radio', 'aria-checked': String(now === c), style: { background: c }, title: c, 'aria-label': c, onclick: () => set(c) })), h('label', { class: 'sw any', title: t('otherC'), 'aria-checked': String(!!now && /^#/.test(now) && !SWATCH.includes(now)), style: now && /^#/.test(now) && !SWATCH.includes(now) ? { background: now } : {} }, h('input', { type: 'color', value: toHex(now) || '#8b7bff', 'aria-label': t('otherC'), oninput: debounce(e => { now = e.target.value; run(now); }, 60), onchange: e => set(e.target.value) })));
  draw(); return h('div', { class: 'ocolour' }, h('span', {}, label), box);
};
export const lookControls = (l, put, { pic, wide } = {}) => [
  colours(t('lBg'), l.bg, v => put('bg', v), [['none', t('noneC')], ...(pic ? [['auto', t('fromPic')]] : [])]), colours(t('lFg'), l.fg, v => put('fg', v)), colours(t('lLine'), l.line, v => put('line', v), [['none', t('noneC')]]),
  slider(t('lLineW'), l.lineW ?? 1, [0, 8], ' px', v => put('lineW', v)), slider(t('lR'), l.r ?? (wide ? 22 : 24), [0, 60], ' px', v => put('r', v)), slider(t('lO'), l.o ?? 100, [10, 100], '%', v => put('o', v)), slider(t('lSh'), l.sh ?? 50, [0, 100], '%', v => put('sh', v)), slider(t('lFs'), l.fs ?? 100, [70, 160], '%', v => put('fs', v))];

