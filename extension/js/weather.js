// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Weather through Open-Meteo, only when the user turns it on and picks a place.
import { S } from './store.js';
import { h } from './util.js';
import { t, lang } from './i18n.js';
import { popover } from './ui.js';

const kind = c => c < 1 ? 'clear' : c < 3 ? 'partly' : c === 3 ? 'cloud' : c < 50 ? 'fog' : c >= 95 ? 'storm' : (c >= 71 && c <= 77) || c === 85 || c === 86 ? 'snow' : 'rain';
const CLOUD = '<path d="M7.5 18.5h9.2a3.8 3.8 0 0 0 .5-7.57A5.6 5.6 0 0 0 6.5 10.6 4 4 0 0 0 7.5 18.5z" fill="currentColor"/>';
const ART = {
  clear: '<circle cx="12" cy="12" r="5" fill="#ffd37a"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" stroke="#ffd37a" stroke-width="1.8" stroke-linecap="round"/>',
  night: '<path d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z" fill="#ffe6ad"/>',
  partly: '<circle cx="16" cy="8" r="4.2" fill="#ffd37a"/>' + CLOUD, cloud: CLOUD,
  fog: '<path d="M4 8h13M7 12h13M4 16h12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  rain: '<g transform="translate(0 -3)">' + CLOUD + '</g><path d="M9 18l-1 3M13 18l-1 3M17 18l-1 3" stroke="#8fd0ff" stroke-width="1.8" stroke-linecap="round"/>',
  snow: '<g transform="translate(0 -3)">' + CLOUD + '</g><path d="M8.5 19h.01M12.5 21h.01M16.5 19h.01" stroke="#e8f4ff" stroke-width="2.6" stroke-linecap="round"/>',
  storm: '<g transform="translate(0 -3)">' + CLOUD + '</g><path d="M12.8 14.5 10 18.6h3l-1.6 3.9" stroke="#ffd37a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>',
};
function art(k) { // fixed drawings of our own; no text from outside
  const d = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" class="w" aria-hidden="true">${ART[k]}</svg>`, 'image/svg+xml').documentElement;
  return document.importNode(d, true);
}
const deg = c => Math.round(S.settings.unit === 'f' ? c * 9 / 5 + 32 : c);

export async function searchPlace(q) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=${lang()}&name=${encodeURIComponent(q)}`, { signal: AbortSignal.timeout(6000) });
  return ((await r.json()).results || []).map(p => ({ lat: +p.latitude.toFixed(3), lon: +p.longitude.toFixed(3), name: p.name, info: [p.admin1, p.country].filter(Boolean).join(', ') }));
}
async function get() {
  const p = S.settings.place, { weather: w } = await chrome.storage.local.get('weather'), key = p.lat + ',' + p.lon;
  if (w?.key === key && Date.now() - w.at < 18e5) return w;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=6`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw 0;
    const j = await r.json(), n = { key, at: Date.now(), now: j.current, daily: j.daily };
    if (!n.now || !n.daily) throw 0;
    await chrome.storage.local.set({ weather: n }); return n;
  } catch { return w?.key === key && Date.now() - w.at < 216e5 ? w : null; }
}
export async function renderWeather(host) {
  const s = S.settings; host.hidden = !s.weather || !s.place;
  if (host.hidden) return host.replaceChildren();
  const w = await get(); if (!S.settings.weather) return;
  if (!w) { host.replaceChildren(); host.hidden = true; return; }
  const k = kind(w.now.weather_code), day = d => new Intl.DateTimeFormat(lang(), { weekday: 'short' }).format(new Date(d + 'T12:00'));
  const btn = h('button', { type: 'button', class: 'weather', 'aria-label': `${t('w_' + k)}, ${deg(w.now.temperature_2m)}°`, onclick: () => popover(btn, h('div', { class: 'forecast' },
    h('div', { class: 'fnow' }, art(k === 'clear' && !w.now.is_day ? 'night' : k), h('div', {}, h('strong', {}, deg(w.now.temperature_2m) + '°'), h('span', {}, t('w_' + k))), h('div', { class: 'fmeta' }, h('b', {}, s.place.name), h('span', {}, t('feels', { n: deg(w.now.apparent_temperature) })), h('span', {}, t('wind', { n: Math.round(w.now.wind_speed_10m) })))),
    h('div', { class: 'fdays' }, w.daily.time.map((d, i) => h('div', {}, h('span', {}, i ? day(d) : t('today')), art(kind(w.daily.weather_code[i])), h('b', {}, deg(w.daily.temperature_2m_max[i]) + '°'), h('span', {}, deg(w.daily.temperature_2m_min[i]) + '°'), h('small', {}, (w.daily.precipitation_probability_max[i] ?? 0) + '%')))),
    h('small', {}, t('weatherBy')))) }, art(k === 'clear' && !w.now.is_day ? 'night' : k), h('span', {}, deg(w.now.temperature_2m) + '°'));
  host.replaceChildren(btn);
}
