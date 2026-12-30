// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Focus timer. The state lives in storage, so every tab shows the same countdown and it survives closing tabs.
import { h, svg } from './util.js';
import { t } from './i18n.js';
import { popover } from './ui.js';

const IDLE = { mode: 'focus', len: 25, rest: 5, running: false, left: 25 * 6e4, endsAt: 0, day: '', done: 0 };
let S = IDLE, tick = 0, repaint = null;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const left = () => S.running ? Math.max(0, S.endsAt - Date.now()) : S.left;
const total = () => (S.mode === 'focus' ? S.len : S.rest) * 6e4;
const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const save = async p => { S = { ...S, ...p }; await chrome.storage.local.set({ focus: S }); if ('running' in p) { await chrome.alarms.clear('focus'); if (S.running) await chrome.alarms.create('focus', { when: S.endsAt }); } paint(); };

// Called by the background worker when the alarm goes off, and by an open tab as a fallback.
export async function finish() {
  return navigator.locks.request('focus', async () => {
    const f = { ...IDLE, ...(await chrome.storage.local.get('focus')).focus };
    if (!f.running || f.endsAt > Date.now() + 1500) return null;
    const was = f.mode, mode = was === 'focus' ? 'rest' : 'focus', done = (f.day === today() ? f.done : 0) + (was === 'focus' ? 1 : 0);
    const next = { ...f, mode, running: false, endsAt: 0, day: today(), done, left: (mode === 'focus' ? f.len : f.rest) * 6e4, rang: Date.now() };
    await chrome.storage.local.set({ focus: next });
    return was;
  });
}
function chime() {
  try {
    const a = new AudioContext(); if (a.state !== 'running') return a.close();
    [523.25, 659.25, 783.99].forEach((f, i) => { const o = a.createOscillator(), g = a.createGain(), at = a.currentTime + i * 0.2; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.16, at + 0.02); g.gain.exponentialRampToValueAtTime(0.001, at + 1.1); o.connect(g).connect(a.destination); o.start(at); o.stop(at + 1.2); });
    setTimeout(() => a.close(), 2500);
  } catch {}
}
let btn = null;
function paint() {
  clearTimeout(tick);
  if (btn) { btn.classList.toggle('run', S.running); btn.querySelector('.tleft').textContent = S.running ? clock(left()) : ''; }
  repaint?.();
  if (S.running && !document.hidden) { if (left() <= 0) finish(); else tick = setTimeout(paint, 1000 - (Date.now() - S.endsAt + 36e8) % 1000 || 1000); }
}
export async function initTimer(onDone) {
  S = { ...IDLE, ...(await chrome.storage.local.get('focus')).focus };
  chrome.storage.onChanged.addListener((c, a) => {
    if (a !== 'local' || !c.focus) return;
    const old = S; S = { ...IDLE, ...c.focus.newValue };
    if (S.rang && S.rang !== old.rang && !document.hidden) { chime(); onDone(S.mode === 'rest' ? t('focusDone') : t('restDone')); }
    paint();
  });
  document.addEventListener('visibilitychange', paint); paint();
}
export function timerButton() {
  btn = h('button', { type: 'button', class: 'iconbtn timerbtn', title: t('timer'), 'aria-label': t('timer'), onclick: open }, svg('timer'), h('span', { class: 'tleft' }));
  queueMicrotask(paint); return btn;
}
function open() {
  const NS = 'http://www.w3.org/2000/svg', ring = document.createElementNS(NS, 'svg'), C = 2 * Math.PI * 88;
  ring.setAttribute('viewBox', '0 0 200 200'); ring.classList.add('ring');
  const [bg, fg] = [0, 1].map(() => { const c = document.createElementNS(NS, 'circle'); for (const [k, v] of Object.entries({ cx: 100, cy: 100, r: 88 })) c.setAttribute(k, v); ring.append(c); return c; });
  fg.setAttribute('stroke-dasharray', C); fg.classList.add('go');
  const num = h('strong'), mode = h('span'), main = h('button', { type: 'button', class: 'btn main', onclick: () => S.running ? save({ running: false, left: left(), endsAt: 0 }) : save({ running: true, endsAt: Date.now() + (S.left || total()) }) });
  const reset = h('button', { type: 'button', class: 'btn', onclick: () => save({ running: false, mode: 'focus', left: S.len * 6e4, endsAt: 0 }) }, t('reset'));
  const lens = h('div', { class: 'seg' }, [15, 25, 50].map(n => h('button', { type: 'button', dataset: { n }, onclick: () => save({ running: false, mode: 'focus', len: n, rest: n === 50 ? 10 : 5, left: n * 6e4, endsAt: 0 }) }, t('minutes', { n }))));
  const count = h('p', { class: 'note' }), bell = h('input', { type: 'checkbox', role: 'switch', onchange: async e => { const ok = e.target.checked && await chrome.permissions.request({ permissions: ['notifications'] }).catch(() => false); if (!ok) { e.target.checked = false; await chrome.permissions.remove({ permissions: ['notifications'] }).catch(() => {}); } } });
  chrome.permissions.contains({ permissions: ['notifications'] }).then(ok => { bell.checked = ok; });
  repaint = () => {
    const l = left(); num.textContent = clock(l); mode.textContent = t(S.mode === 'focus' ? 'focus' : 'rest');
    fg.setAttribute('stroke-dashoffset', C * (1 - l / total())); main.textContent = t(S.running ? 'pause' : l < total() && l > 0 ? 'resume' : 'start');
    lens.querySelectorAll('button').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.n === S.len)));
    count.textContent = S.day === today() && S.done ? t('sessions', { n: S.done }) : t('noSessions');
  };
  const d = popover(btn, h('div', { class: 'timer' }, h('div', { class: 'dial' }, ring, h('div', {}, num, mode)), h('div', { class: 'row' }, main, reset), lens, h('label', { class: 'set sw' }, h('span', {}, t('notify')), bell), count));
  d.addEventListener('close', () => { repaint = null; }); repaint(); main.focus({ focusVisible: false });
}
