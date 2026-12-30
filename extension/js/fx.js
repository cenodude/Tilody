// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// The lively moments: something breaks apart when deleted, springs back when restored, glows when switched.
// Only transform and opacity move, everything cleans up after itself, and it stays still for reduced motion and the economy mode.
import { S } from './store.js';
import { h } from './util.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const lively = () => S.settings.lively && !calm.matches && !document.documentElement.classList.contains('eco') && !document.hidden;
const OUT = 'cubic-bezier(.16,1,.3,1)', SPRING = 'linear(0,.009,.035 2.1%,.141 4.4%,.723 12.9%,.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,.991,.977 51%,.974 53.8%,.975 57.1%,.997 69.8%,1.003 76.9%,1)';
const colourOf = el => { const c = getComputedStyle(el); for (const v of [c.getPropertyValue('--tone'), c.getPropertyValue('--tile'), c.backgroundColor]) { const x = v.trim(); if (x && !/^(#fff(fff)?|white|transparent|rgba?\(.*, ?0\))$/i.test(x)) return x; } return '#ffffff'; };
// Small pieces fly out of the place where something was.
export function burst(r, colour, n = 18) {
  if (!lively()) return; const box = h('div', { class: 'burst', 'aria-hidden': 'true' }), x = r.left + r.width / 2, y = r.top + r.height / 2; document.body.append(box); const all = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + Math.random() * .5, far = Math.max(r.width, r.height) * (.55 + Math.random() * .55), s = 7 + Math.random() * 11, p = h('i', { style: { width: s + 'px', height: s + 'px', background: i % 3 ? colour : '#fff', borderRadius: i % 2 ? '50%' : '30%' } }), sx = Math.cos(a) * r.width * .28, sy = Math.sin(a) * r.height * .28; box.append(p);
    all.push(p.animate([{ transform: `translate(${x + sx}px,${y + sy}px) scale(1)`, opacity: 1 }, { transform: `translate(${x + Math.cos(a) * far}px,${y + Math.sin(a) * far + 26}px) scale(.2) rotate(${200 * (Math.random() - .5)}deg)`, opacity: 0 }], { duration: 480 + Math.random() * 220, easing: OUT, fill: 'both' }).finished);
  }
  Promise.allSettled(all).then(() => box.remove());
}
// Takes over the drawing of a deleted element and lets it go.
export function vanish(copy, r, done, wait = 0) {
  const face = copy.querySelector('.ico') || copy, c = colourOf(face);
  copy.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(1.09) rotate(-1.5deg)', opacity: 1, offset: .32 }, { transform: 'scale(.35) rotate(7deg)', opacity: 0 }], { duration: 300, delay: wait, easing: 'cubic-bezier(.3,0,.2,1)', fill: 'both' }).finished.finally(done);
  setTimeout(() => burst(r, c), wait + 110);
}
export const spring = (el, wait = 0) => el.animate([{ transform: 'scale(.35)' }, { transform: 'none' }], { duration: 620, delay: wait, easing: SPRING, fill: 'backwards' }), fadeIn = (el, wait = 0) => el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140, delay: wait, easing: 'ease-out', fill: 'backwards' });
// On: a ring of its own colour runs outwards and the icon jumps up. Off: the icon settles back.
export function flash(el, on) {
  if (!lively() || !el.isConnected) return; const face = el.classList.contains('pill') ? el : el.querySelector('.ico'); if (!face) return; const g = face.querySelector('.pg,.i');
  g?.animate(on ? [{ transform: 'scale(.6)' }, { transform: 'none' }] : [{ transform: 'scale(1.18)' }, { transform: 'none' }], on ? { duration: 560, easing: SPRING } : { duration: 260, easing: OUT });
  if (!on) return; const r = face.getBoundingClientRect(), ring = h('div', { class: 'ring', 'aria-hidden': 'true', style: { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: getComputedStyle(face).borderRadius, '--c': colourOf(face) } }); document.body.append(ring);
  ring.animate([{ transform: 'none', opacity: .9 }, { transform: `scale(${1 + 26 / r.width},${1 + 26 / r.height})`, opacity: 0 }], { duration: 520, easing: OUT }).finished.finally(() => ring.remove());
}
// A soft wave over the page, starting at a point: the edit mode begins.
export function wave(els, x, y) {
  if (!lively()) return; for (const e of els) { const r = e.getBoundingClientRect(), d = Math.hypot(r.left - x, r.top - y); e.animate([{ transform: 'none' }, { transform: 'translateY(-7px) scale(1.025)', offset: .4 }, { transform: 'none' }], { duration: 420, delay: Math.min(420, d * .3), easing: 'ease-in-out' }); }
}
// Another style or background melts over the old one.
export const melt = change => { if (!lively() || !document.startViewTransition || document.querySelector('input:active')) return change(); document.startViewTransition(change).finished.catch(() => {}); };
