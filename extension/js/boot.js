// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Runs before the first paint: sets theme and background from a small local copy.
(() => {
  let b = {};
  try { b = JSON.parse(localStorage.getItem('boot') || '{}'); } catch {}
  const r = document.documentElement, s = r.style, u = p => `url("${chrome.runtime.getURL(p)}")`;
  if (b.theme === 'light' || b.theme === 'dark') r.dataset.theme = b.theme;
  if (b.lang) r.lang = b.lang;
  s.setProperty('--bg', b.bg || `${u('scenes/dawn.webp')},${u('scenes/dawn-s.webp')}`);
  s.setProperty('--tint', b.tint || '#33284a');
  s.setProperty('--thumb', b.thumb ? `url("${b.thumb}")` : 'none');
  s.setProperty('--blur', (b.blur || 0) + 'px');
  s.setProperty('--dim', (b.dim ?? 10) / 100);
})();
