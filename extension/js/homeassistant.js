// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Home Assistant tiles, picker and solar chip.
import { S } from './store.js';
import { h, svg, pool } from './util.js';
import { t, lang } from './i18n.js';
import { linkOf, askLab, ha, allowed, cfg, saveLab } from './lab.js';
import { popover, ask, toast } from './ui.js';
import { panel, press, slide, wave, spark, mdi, hasGlyph, num, bar, openPeek } from './widgets.js';
import { follow, hangUp, isLive } from './ha-live.js';
import { entitiesIn } from './formula.js';
import { SERVICES } from './opt.js';
import { shrink } from './art.js';

const link = () => S.settings.lab ? linkOf('homeassistant')[0] : null;
const detailed = new Set(); // devices used in rules and texts keep all their simple attributes
const states = new Map(); let online = null, last = 0;
let extra = null, main = () => {}; const redraw = (...a) => { main(...a); extra?.(); }; export const onRedraw = f => { main = f; }, alsoRedraw = f => { extra = f; };
const KEEP = ['brightness', 'supported_color_modes', 'current_temperature', 'temperature', 'target_temp_step', 'min_temp', 'max_temp', 'hvac_action', 'hvac_modes', 'temperature_unit', 'media_title', 'media_artist', 'media_series_title', 'app_name', 'source', 'entity_picture', 'battery_level', 'percentage', 'current_position', 'humidity', 'icon', 'options', 'min', 'max', 'step', 'message', 'start_time', 'all_day', 'remaining', 'finishes_at', 'duration', 'latitude', 'longitude', 'radius'];
const clean = s => ({ entity: s.entity_id, state: s.state, name: s.attributes?.friendly_name || s.entity_id, unit: s.attributes?.unit_of_measurement || '', cls: s.attributes?.device_class || '', temp: s.attributes?.current_temperature, a: Object.fromEntries(KEEP.filter(k => s.attributes?.[k] != null).map(k => [k, s.attributes[k]])), ...(detailed.has(s.entity_id) && { raw: Object.fromEntries(Object.entries(s.attributes || {}).filter(([, v]) => typeof v !== 'object')) }) });
export const domain = e => e.split('.')[0];
// What a tap does. Everything not listed here only shows its state.
const TAP = { light: ['light', 'toggle'], switch: ['switch', 'toggle'], fan: ['fan', 'toggle'], input_boolean: ['input_boolean', 'toggle'], humidifier: ['humidifier', 'toggle'], cover: ['cover', 'toggle'], media_player: ['media_player', 'media_play_pause'], scene: ['scene', 'turn_on'], script: ['script', 'turn_on'], button: ['button', 'press'], input_button: ['input_button', 'press'], automation: ['automation', 'trigger'], timer: ['timer', 'start'] };
const SHOW = ['sensor', 'binary_sensor', 'climate', 'weather', 'person', 'lock', 'alarm_control_panel', 'input_number', 'input_select', 'select', 'number', 'vacuum', 'camera', 'calendar'];
const GLYPH = { light: 'bulb', switch: 'power', input_boolean: 'power', fan: 'fan', scene: 'spark', script: 'play', button: 'play', input_button: 'play', automation: 'play', media_player: 'play', cover: 'blind', lock: 'lock', alarm_control_panel: 'lock', climate: 'therm', humidifier: 'drop', person: 'person', vacuum: 'bot', camera: 'camera', sensor: 'chart', binary_sensor: 'eye', weather: 'sun', calendar: 'soon', timer: 'timer', input_select: 'pad', select: 'pad' };
const ON = ['on', 'open', 'playing', 'home', 'heat', 'cool', 'unlocked', 'cleaning', 'opening', 'active'];
// At home is not always called "home": with an own zone around the house, Home Assistant gives the name of that zone.
const far = (a, b) => { const r = Math.PI / 180, x = (b.longitude - a.longitude) * r * Math.cos((a.latitude + b.latitude) / 2 * r), y = (b.latitude - a.latitude) * r; return Math.hypot(x, y) * 6371000; };
function atHome(s) {
  if (!s) return false; const v = s.state.toLowerCase(); if (['home', 'thuis', 'huis'].includes(v)) return true; if (['not_home', 'unknown', 'unavailable'].includes(v)) return false;
  const z = states.get('zone.home'); return !!z && (v === z.name.toLowerCase() || ([z.a.latitude, z.a.longitude, s.a.latitude, s.a.longitude].every(Number.isFinite) && far(z.a, s.a) <= Math.max(50, z.a.radius || 100)));
}
const active = s => !!s && (s.entity.startsWith('person.') ? atHome(s) : ON.includes(s.state));
export const stateOf = e => states.get(e), isOn = e => online !== false && active(states.get(e));
const photoOf = e => { const p = states.get(e)?.a.entity_picture; if (!p) return null; picture(e, p, 36e5); return pics.get(e)?.url || null; };
const RISKY = ['garage', 'gate', 'door'];

export function value(s) {
  if (!s || ['unavailable', 'unknown'].includes(s.state)) return { big: '–', unit: '' };
  let n = Number(s.state), u = s.unit;
  if (s.state === '' || Number.isNaN(n)) return { big: null, unit: '' };
  if (u === 'W' && Math.abs(n) >= 1000) { n /= 1000; u = 'kW'; }
  if (/^(B|kB|KB|MB|GB)$/.test(u) && Math.abs(n) >= 1000) { const l = ['B', 'kB', 'MB', 'GB', 'TB']; let i = l.indexOf(u === 'KB' ? 'kB' : u); while (Math.abs(n) >= 1000 && i < 4) { n /= 1000; i++; } u = l[i]; }
  else if (Math.abs(n) >= 1e6) return { big: new Intl.NumberFormat(lang(), { notation: 'compact', maximumFractionDigits: 1 }).format(n), unit: u };
  return { big: new Intl.NumberFormat(lang(), { maximumFractionDigits: Math.abs(n) < 100 ? 1 : 0 }).format(n), unit: u };
}
const BINARY = { door: 'door', window: 'door', garage_door: 'door', opening: 'door', motion: 'motion', occupancy: 'motion', presence: 'motion', moisture: 'moisture', problem: 'problem', tamper: 'problem', safety: 'problem', smoke: 'smoke', gas: 'smoke', carbon_monoxide: 'smoke', connectivity: 'link', power: 'power', plug: 'link' };
const words = s => { if (s.entity.startsWith('binary_sensor.') && BINARY[s.cls] && ['on', 'off'].includes(s.state)) return t('bs_' + BINARY[s.cls]).split('|')[s.state === 'on' ? 1 : 0]; const k = 'ha_' + s.state, w = t(k); if (w !== k) return w; const d = moment(s); if (d) return d; const x = s.state.replace(/_/g, ' ').trim(); return x ? x[0].toUpperCase() + x.slice(1) : '–'; };
// Dates and times the way people say them: 07:41 today, Thu 07:41 this week, otherwise 31 Dec.
function moment(s) {
  const m = /^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d).*)?$/.exec(s.state); if (!m) return ''; const at = new Date(m[2] ? s.state.replace(' ', 'T') : m[1] + 'T12:00'); if (Number.isNaN(+at)) return '';
  const days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5), f = o => new Intl.DateTimeFormat(lang() === 'en' ? 'en-GB' : 'nl', o).format(at), clock = { hour: '2-digit', minute: '2-digit' };
  return !m[2] ? (days === 0 ? t('today') : days === 1 ? t('tomorrow') : f({ day: 'numeric', month: 'short' })) : days === 0 ? f(clock) : Math.abs(days) < 7 ? f({ weekday: 'short', ...clock }) : f({ day: 'numeric', month: 'short' });
}
export function haFace(it) {
  const s = states.get(it.entity), d = domain(it.entity), v = value(s), on = online !== false && s && active(s);
  const off = !s || online === false || s.state === 'unavailable';
  const el = h('span', { class: `ico ha ${on ? 'on' : ''} ${off ? 'off' : ''}` });
  const face = d === 'person' && !off && it.opt?.photo !== false && photoOf(it.entity); if (face) { el.classList.add('faced'); el.append(h('img', { class: 'art', alt: '', src: face }), h('i', { class: 'where' }, words(s))); return el; }
  if (d === 'sensor' && s?.cls === 'battery' && v.big !== null) el.prepend(wave(+s.state));
  if (d === 'climate' && s?.temp != null) el.append(h('b', { style: { '--l': 3 } }, new Intl.NumberFormat(lang(), { maximumFractionDigits: 1 }).format(s.temp) + '°'), h('i', {}, words(s)));
  else if (['sensor', 'input_number', 'number'].includes(d) && v.big !== null) el.append(h('b', { style: { '--l': Math.max(3, v.big.length) } }, v.big), v.unit ? h('i', {}, v.unit) : '');
  else if (d !== 'binary_sensor' && d !== 'weather' && GLYPH[d]) el.append(glyphOf(it, s, d), d === 'scene' || d.endsWith('button') || d === 'script' || d === 'automation' ? '' : h('i', {}, s ? words(s) : ''));
  else { const w = s ? words(s) : '–'; el.append(h('b', { class: 'word' + (w.length > 8 ? ' long' : '') }, w)); }
  return el;
}
const KIND = { battery: 'battery', power: 'bolt', energy: 'bolt', current: 'bolt', voltage: 'bolt', temperature: 'therm', humidity: 'drop', moisture: 'drop' };
const glyphOf = (it, s, d) => mdi(it.glyph || s?.a?.icon, KIND[s?.cls] || (d === 'media_player' ? 'tv' : GLYPH[d]) || 'house', redraw);
export const haSig = it => { const s = states.get(it.entity); return s ? [s.state, s.a, online, domain(it.entity) === 'timer' && s.state === 'active' ? timeLeft(s) : 0, pics.get(it.entity)?.url, hist.get(it.entity)?.at, hasGlyph(it.glyph || s.a?.icon)] : [online]; };
// Is something going on? null = not known yet. Used by tiles that grow when active.
export function haActive(it) {
  const s = states.get(it.entity), d = domain(it.entity); if (!s || online === null) return null; if (online === false || ['unavailable', 'unknown'].includes(s.state)) return false;
  if (d === 'climate') return s.a.hvac_action ? !['idle', 'off'].includes(s.a.hvac_action) : false;
  if (d === 'timer') return s.state === 'active'; if (d === 'calendar') return s.state === 'on';
  if (d === 'media_player') return ['playing', 'paused', 'buffering'].includes(s.state);
  if (d === 'vacuum') return ['cleaning', 'returning', 'error'].includes(s.state);
  if (d === 'cover') return ['opening', 'closing'].includes(s.state) || (RISKY.includes(s.cls) && s.state !== 'closed');
  if (d === 'alarm_control_panel') return s.state !== 'disarmed'; if (d === 'camera') return true;
  if (s.cls === 'battery') return +s.state < 20; const n = Number(s.state); if (s.state !== '' && !Number.isNaN(n)) return Math.abs(n) > 0;
  return active(s);
}
export const nameOf = e => states.get(e)?.name;

// ---------- Pictures and history ----------
const pics = new Map(), hist = new Map();
async function picture(e, path, age) {
  const p = pics.get(e); if (p && (p.busy || (p.path === path && Date.now() - p.at < age))) return;
  const me = { ...p, path, at: Date.now(), busy: true }; pics.set(e, me);
  try {
    let url = path;
    if (path.startsWith('/')) { const l = link(), r = await fetch(l.url.replace(/\/+$/, '') + path, { headers: ha(l), credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(9000) }); if (!r.ok) throw 0; const b = await r.blob(); if (!b.type.startsWith('image/')) throw 0; const x = await shrink(b, domain(e) === 'camera' ? 900 : domain(e) === 'person' ? 192 : 480); url = URL.createObjectURL(x.blob); me.tone = x.tone; }
    const old = p?.url; pics.set(e, { path, at: Date.now(), url, tone: me.tone }); if (old?.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(old), 4000); redraw();
  } catch { pics.set(e, { ...me, busy: false }); }
}
async function history24(e) {
  if (light) return;  const c = hist.get(e); if (c && Date.now() - c.at < 6e5) return; const l = link(), at = Date.now(); hist.set(e, { pts: c?.pts, at });
  try { const [rows = []] = await askLab(l, `/api/history/period/${encodeURIComponent(new Date(at - 864e5).toISOString())}?filter_entity_id=${e}&minimal_response&no_attributes`, { headers: ha(l) }); let p = rows.map(r => [+new Date(r.last_changed), Number(r.state)]).filter(x => Number.isFinite(x[1])); const step = Math.ceil(p.length / 160); if (step > 1) p = p.filter((_, i) => i % step === 0); if (p.length) p.push([at, p.at(-1)[1]]); hist.set(e, { pts: p, at: at + 1 }); redraw(); } catch {}
}

// ---------- Acting ----------
const held = new Map(), slow = new Map(); // what the user just changed is not overwritten by an older answer
function local(e, patch) { const s = states.get(e); if (!s) return; states.set(e, { ...s, ...patch, a: { ...s.a, ...patch.a } }); held.set(e, Date.now() + 2600); redraw(); }
async function act(e, dom, service, data = {}, patch) {
  const l = link(); if (!l) return toast(t('haMissing')); const was = states.get(e); if (patch) local(e, patch);
  try { await askLab(l, `/api/services/${dom}/${service}`, { method: 'POST', headers: ha(l), body: { entity_id: e, ...data } }); } catch { held.delete(e); if (was) states.set(e, was); redraw(); toast(t('haFailed')); return; }
  if (!isLive()) setTimeout(() => pollHa(redraw, true), 2700);
}
const soonDo = (e, f) => { clearTimeout(slow.get(e)); slow.set(e, setTimeout(f, 650)); };
const sure = (it, s, open) => !RISKY.includes(s?.cls) ? true : ask(t(open ? 'askOpen' : 'askClose', { n: it.title }), t(open ? 'doOpen' : 'doClose'));

// ---------- Widgets ----------
const media = s => ({ title: s.a.media_series_title ? `${s.a.media_series_title}: ${s.a.media_title || ''}` : s.a.media_title || s.a.app_name || s.a.source || '', sub: s.a.media_artist || (s.a.media_title && s.a.app_name) || '' });
const batteryTone = p => p < 15 ? 'red' : p < 40 ? 'amber' : 'green';
/* size: 'w' (wide), 'l' (large) or 'p' (window next to a small tile) */
export function haWidget(it, size) {
  const e = it.entity, d = domain(e), s = states.get(e), big = size !== 'w', name = it.title, g = glyphOf(it, s, d);
  if (online === null) return panel({ size, glyph: g, name, big: '…' });
  if (!s || online === false || s.state === 'unavailable') return panel({ size, tone: 'off', glyph: g, name, big: online === false ? '–' : t('ha_unavailable') });
  const on = active(s), v = value(s), base = { size, glyph: g, name }, sw = (yes, dom = d) => press('sw', 'power', t(yes ? 'turnOff' : 'turnOn'), () => act(e, dom, yes ? 'turn_off' : 'turn_on', {}, { state: yes ? 'off' : 'on' }), yes ? 'lit' : '');
  if (d === 'light' || d === 'fan') {
    const dim = d === 'fan' ? s.a.percentage != null : (s.a.supported_color_modes || []).some(m => m !== 'onoff') || s.a.brightness != null, pct = !on ? 0 : d === 'fan' ? s.a.percentage ?? 100 : s.a.brightness != null ? Math.max(1, Math.round(s.a.brightness / 2.55)) : 100;
    return panel({ ...base, tone: on ? (d === 'fan' ? 'cool' : 'warm') : '', big: on ? (dim ? pct + '%' : t('ha_on')) : t('ha_off'), fill: pct, right: sw(on),
      body: dim && slide('dim', pct || 1, t(d === 'fan' ? 'fanSpeed' : 'brightness'), (n, x) => { held.set(e, Date.now() + 4000); const p = x.closest('.panel'); p.style.setProperty('--v', n + '%'); p.querySelector('.ptext b').textContent = n + '%'; }, n => d === 'fan' ? act(e, 'fan', 'set_percentage', { percentage: n }, { state: 'on', a: { percentage: n } }) : act(e, 'light', 'turn_on', { brightness_pct: n }, { state: 'on', a: { brightness: n * 2.55 } })) });
  }
  if (['switch', 'input_boolean', 'humidifier'].includes(d)) return panel({ ...base, tone: on ? 'warm' : '', big: words(s), right: sw(on) });
  if (d === 'climate') {
    const set = s.a.temperature, step = s.a.target_temp_step || .5, deg = n => num(n) + '°', off = s.state === 'off', doing = s.a.hvac_action || s.state;
    const go = n => { const now = states.get(e)?.a.temperature ?? set, to = Math.min(s.a.max_temp ?? 35, Math.max(s.a.min_temp ?? 5, Math.round((now + n * step) * 100) / 100)); local(e, { a: { temperature: to } }); held.set(e, Date.now() + 4000); soonDo(e, () => act(e, 'climate', 'set_temperature', { temperature: to }, { a: { temperature: to } })); };
    return panel({ ...base, tone: doing === 'heating' ? 'hot' : doing === 'cooling' ? 'cool' : '', big: s.temp != null ? deg(s.temp) : words(s), sub: words({ ...s, state: doing }),
      right: off ? press('sw', 'power', t('turnOn'), () => act(e, 'climate', 'turn_on')) : set == null ? null : [press('min', 'minus', t('cooler'), () => go(-1)), h('span', { class: 'pset' }, h('small', {}, t('setTo')), h('b', {}, deg(set))), press('plus', 'plus', t('warmer'), () => go(1))],
      body: big && !off && (s.a.hvac_modes || []).includes('off') && h('span', { class: 'pctl' }, press('off', 'power', t('turnOff'), () => act(e, 'climate', 'turn_off', {}, { state: 'off' }))) });
  }
  if (d === 'media_player') {
    const m = media(s), idle = ['off', 'standby', 'idle', 'unknown'].includes(s.state); if (!idle && s.a.entity_picture) picture(e, s.a.entity_picture, 9e5); const art = !idle && s.a.entity_picture ? pics.get(e)?.url : null, cmd = c => () => act(e, 'media_player', c);
    return panel({ ...base, color: art && pics.get(e)?.tone, tone: art ? 'arted' : s.state === 'playing' ? 'violet' : '', art, big: idle ? words(s) : m.title || words(s), sub: idle ? '' : m.sub || words(s),
      right: !idle && [big && press('prev', 'prev', t('prevTrack'), cmd('media_previous_track')), press('pp', s.state === 'playing' ? 'pause' : 'play', t(s.state === 'playing' ? 'pause' : 'resume'), () => act(e, 'media_player', 'media_play_pause', {}, { state: s.state === 'playing' ? 'paused' : 'playing' })), press('next', 'skip', t('nextTrack'), cmd('media_next_track'))] });
  }
  if (d === 'lock' || d === 'alarm_control_panel') { const safe = d === 'lock' ? s.state === 'locked' : s.state.startsWith('armed'); return panel({ ...base, tone: safe ? 'green' : s.state === 'triggered' ? 'red' : 'amber', glyph: big ? g : svg(safe ? 'lock' : 'open'), big: words(s), right: big && h('span', { class: 'pbig' }, svg(safe ? 'lock' : 'open')) }); } // view only, on purpose
  if (d === 'cover') { const go = (c, o) => async () => { if (o == null || await sure(it, s, o)) act(e, 'cover', c, {}, o == null ? null : { state: o ? 'opening' : 'closing' }); }, pos = s.a.current_position;
    return panel({ ...base, tone: RISKY.includes(s.cls) && s.state !== 'closed' ? 'amber' : '', big: words(s), sub: pos != null && pos > 0 && pos < 100 ? pos + '%' : '', fill: pos, right: [press('up', 'up', t('openIt'), go('open_cover', true)), press('stop', 'stop', t('stopIt'), go('stop_cover')), press('down', 'down', t('closeIt'), go('close_cover', false))] }); }
  if (d === 'vacuum') { const busy = s.state === 'cleaning', b = s.a.battery_level; return panel({ ...base, tone: busy ? 'violet' : s.state === 'error' ? 'red' : '', big: words(s), sub: b != null ? t('batteryAt', { n: b }) : '', right: [busy ? press('pp', 'pause', t('pause'), () => act(e, 'vacuum', 'pause')) : press('pp', 'play', t('cleanNow'), () => act(e, 'vacuum', 'start', {}, { state: 'cleaning' })), press('dock', 'house', t('toDock'), () => act(e, 'vacuum', 'return_to_base', {}, { state: 'returning' }))] }); }
  if (d === 'camera') { picture(e, '/api/camera_proxy/' + e, 9000); const art = pics.get(e)?.url; return panel({ ...base, tone: 'camera', art, big: art ? null : words(s) }); }
  if (d === 'person') { if (s.a.entity_picture) picture(e, s.a.entity_picture, 36e5); const p = pics.get(e)?.url; return panel({ ...base, glyph: p ? h('img', { alt: '', src: p }) : g, tone: on ? 'green' : '', big: words(s) }); }
  if (d === 'calendar') { const at = s.a.start_time && new Date(s.a.start_time.replace(' ', 'T')); return panel({ ...base, tone: s.state === 'on' ? 'violet' : '', big: s.a.message || t('nothingPlanned'), sub: at && !Number.isNaN(+at) ? new Intl.DateTimeFormat(lang() === 'en' ? 'en-GB' : 'nl', { weekday: 'short', day: 'numeric', month: 'short', ...(!s.a.all_day && { hour: '2-digit', minute: '2-digit' }) }).format(at) : '' }); }
  if (d === 'timer') { const busy = s.state === 'active'; return panel({ ...base, tone: busy ? 'violet' : '', big: busy ? timeLeft(s) : words(s), sub: busy ? '' : s.a.duration || '', right: [busy ? press('pp', 'pause', t('pause'), () => act(e, 'timer', 'pause', {}, { state: 'paused' })) : press('pp', 'play', t('start'), () => act(e, 'timer', 'start')), s.state !== 'idle' && press('stop', 'stop', t('stopIt'), () => act(e, 'timer', 'cancel', {}, { state: 'idle' }))] }); }
  if (['input_select', 'select'].includes(d)) return panel({ ...base, big: s.state, right: [h('span', { class: 'pbig' }, svg('down')), h('select', { class: 'wsel', 'aria-label': name, dataset: { k: 'sel' }, onpointerdown: x => x.stopPropagation(), onclick: x => { x.preventDefault(); x.stopPropagation(); x.target.showPicker?.(); }, onchange: x => act(e, d, 'select_option', { option: x.target.value }, { state: x.target.value }) }, (s.a.options || []).slice(0, 80).map(o => h('option', { value: o, selected: o === s.state }, o)))] });
  if (['input_number', 'number'].includes(d) && v.big !== null && s.a.max > s.a.min) { const span = s.a.max - s.a.min, step = s.a.step || 1, at = p => +(s.a.min + Math.round(p / 100 * span / step) * step).toFixed(4), pct = 100 * (+s.state - s.a.min) / span;
    return panel({ ...base, tone: 'cool', big: v.big, unit: v.unit, fill: pct, body: slide('num', Math.max(1, pct), name, (n, x) => { held.set(e, Date.now() + 4000); const p = x.closest('.panel'); p.style.setProperty('--v', n + '%'); p.querySelector('.ptext b').firstChild.data = num(at(n)); }, n => act(e, d, 'set_value', { value: at(n) }, { state: String(at(n)) })) }); }
  if (d === 'weather') return panel({ ...base, tone: 'cool', big: s.a.temperature != null ? num(s.a.temperature) + '°' : words(s), sub: words(s) });
  if (s.cls === 'battery' && v.big !== null) { const p = Math.max(0, Math.min(100, +s.state)); if (big) history24(e); return panel({ ...base, tone: batteryTone(p) + ' wavy', big: v.big, unit: '%', body: [wave(p), big && spark(hist.get(e)?.pts, t('last24'))] }); }
  if (v.big !== null) { history24(e); return panel({ ...base, big: v.big, unit: v.unit, body: spark(hist.get(e)?.pts, t('last24')) }); }
  return panel({ ...base, tone: on ? 'warm' : '', big: ['scene', 'script', 'button', 'input_button', 'automation'].includes(d) ? null : words(s), right: TAP[d] && press('run', 'play', t('start'), () => tapHa(it, redraw)) });
}
export function haPeek(el, it, host) {
  const l = link(); if (!l) return toast(t('haMissing'));
  openPeek(el, () => [haWidget(it, 'p'), h('a', { class: 'plink', href: `${l.url}/history?entity_id=${it.entity}`, target: '_blank', rel: 'noreferrer' }, t('inHa'))], { every: 1200, host, sticky: true });
}
// Types that gain something from more room.
export const betterWide = s => ['climate', 'media_player', 'vacuum', 'cover', 'lock', 'weather'].includes(domain(s.entity)) || (domain(s.entity) === 'light' && ((s.a?.supported_color_modes || []).some(m => m !== 'onoff'))) || (domain(s.entity) === 'sensor' && ['battery', 'power'].includes(s.cls)) ? 'w' : domain(s.entity) === 'camera' ? 'l' : undefined;

// Every device that is on the page, in a bar, or used in a rule or text.
function wanted() {
  const want = new Set(), sun = cfg().solar; detailed.clear();
  for (const i of S.items) { if (i.deletedAt) continue; if (i.type === 'ha') { want.add(i.entity); if (i.entity.startsWith('person.')) want.add('zone.home'); } if (i.opt) for (const e of entitiesIn([i.opt.text, i.opt.second, i.opt.rules])) { want.add(e); detailed.add(e); } if (i.opt?.rules || i.opt?.text) detailed.add(i.entity); }
  if (sun) { want.add(sun.power); if (sun.today) want.add(sun.today); } return want;
}
const pickSig = want => JSON.stringify([online, ...[...want].map(e => states.get(e))]);
const cams = () => { for (const i of S.items) if (i.type === 'ha' && !i.deletedAt && i.size && domain(i.entity) === 'camera' && states.get(i.entity)) picture(i.entity, '/api/camera_proxy/' + i.entity, 9000); };
export const restHa = () => hangUp();
export async function pollHa(done, force) {
  const l = link(), want = wanted();
  if (!l || document.hidden || !want.size || (!force && Date.now() - last < 4500)) { if (!l || document.hidden || !want.size) hangUp(); return; }
  if (await allowed(l)) follow(l, want, news => {
    const was = online, dirty = []; online = true;
    for (const [e, x] of Object.entries(news)) { if ((held.get(e) || 0) > Date.now()) continue; const s = x ? clean(x) : { entity: e, state: 'unavailable', name: e, unit: '', cls: '', a: {} }; if (JSON.stringify(s) === JSON.stringify(states.get(e))) continue; states.set(e, s); dirty.push(e); }
    if (was !== true) redraw(); else if (dirty.length) redraw(dirty);
  }, () => pollHa(done, true));
  if (isLive() && !force) return cams();
  last = Date.now(); const pic = () => pickSig(want), before = pic(), keep = (e, x) => { if (!isLive() && !((held.get(e) || 0) > Date.now())) states.set(e, x); };
  try {
    if (!await allowed(l)) throw 0;
    if (want.size > 6) (await askLab(l, '/api/states', { headers: ha(l) })).forEach(s => { if (want.has(s.entity_id)) keep(s.entity_id, clean(s)); });
    else { let ok = 0; await pool([...want], 6, async e => { try { keep(e, clean(await askLab(l, '/api/states/' + e, { headers: ha(l) }))); ok++; } catch (x) { if (x.code === 'address') { keep(e, { entity: e, state: 'unavailable', name: e, unit: '', cls: '', a: {} }); ok++; } } }); if (!ok) throw 0; }
    online = true;
  } catch { if (!isLive()) online = false; }
  if (before !== pic()) done(); else cams();
}
// An action the user set on an element. Locks and alarms are not in the list of services, on purpose.
export async function runService(it, a) {
  const l = link(), e = a.entity || it.entity; if (!l) return toast(t('haMissing')); if (!SERVICES.test(a.service || '')) return;
  const [dom, srv] = a.service.split('.'); if (dom === 'cover' && RISKY.includes(states.get(e)?.cls) && !await ask(t(srv === 'close_cover' ? 'askClose' : 'askOpen', { n: it.title || nameOf(e) }), t(srv === 'close_cover' ? 'doClose' : 'doOpen'))) return;
  try { await askLab(l, `/api/services/${dom}/${srv}`, { method: 'POST', headers: ha(l), body: { ...a.data, ...(e && { entity_id: e }) } }); toast(t('sent', { n: it.title || srv }), null, null, 2000); } catch { return toast(t('haFailed')); }
  if (!isLive()) setTimeout(() => pollHa(redraw, true), 900);
}
export const canTap = e => !!TAP[domain(e || '')];
const TONE = { lock: s => s.state === 'locked' ? 'green' : 'amber', alarm_control_panel: s => s.state === 'triggered' ? 'red' : s.state.startsWith('armed') ? 'green' : '', person: s => atHome(s) ? 'green' : '', climate: s => ({ heating: 'hot', cooling: 'cool' })[s.a.hvac_action] || '', media_player: s => s.state === 'playing' ? 'violet' : '', fan: s => s.state === 'on' ? 'cool' : '', cover: s => RISKY.includes(s.cls) && s.state !== 'closed' ? 'amber' : '' };
// What a pill in the bar shows about a device.
export function haPill(it) {
  const s = states.get(it.entity), d = domain(it.entity), v = value(s), off = !s || online === false || s.state === 'unavailable', num2 = v.big !== null && !['person', 'weather'].includes(d);
  const photo = !off && it.opt?.photo !== false && (d === 'person' || d === 'media_player') ? photoOf(it.entity) : null;
  const text = !s ? (online === null ? '…' : '–') : d === 'climate' && s.temp != null ? num(s.temp) + '°' : d === 'weather' && s.a.temperature != null ? `${num(s.a.temperature)}° ${words(s)}` : d === 'calendar' ? s.a.message || t('nothingPlanned') : d === 'timer' && s.state === 'active' ? timeLeft(s) : ['input_select', 'select'].includes(d) ? s.state : num2 ? `${v.big}${v.unit === '%' ? '' : ' '}${v.unit}`.trim() : d === 'media_player' && media(s).title && s.state === 'playing' ? media(s).title : /^(scene|script|button|input_button|automation)\./.test(it.entity) ? (isOn(it.entity) && d === 'script' ? words(s) : '') : words(s);
  return { text, photo, glyph: glyphOf(it, s, d), tone: off ? 'off' : TONE[d]?.(s) ?? (s.cls === 'battery' ? batteryTone(+s.state) : isOn(it.entity) ? 'warm' : '') };
}
export const haRow = e => { const s = states.get(e), v = value(s), d = domain(e); return { title: s?.name || e, sub: !s ? '–' : v.big !== null ? `${v.big} ${v.unit}` : words(s), actions: ['light', 'switch', 'fan', 'input_boolean'].includes(d) && s ? [{ k: 't' + e, icon: 'power', label: t(s.state === 'on' ? 'turnOff' : 'turnOn'), cls: s.state === 'on' ? 'lit' : '', run: () => act(e, d, s.state === 'on' ? 'turn_off' : 'turn_on', {}, { state: s.state === 'on' ? 'off' : 'on' }) }] : null }; };
export async function listDevices() { const l = link(); if (!l) return []; return (await askLab(l, '/api/states', { headers: ha(l) })).map(clean).filter(s => TAP[domain(s.entity)] || SHOW.includes(domain(s.entity)) || ['sun', 'zone', 'device_tracker'].includes(domain(s.entity))).sort((a, b) => a.name.localeCompare(b.name)); }
// The picture of whatever is playing now, for the background that follows it.
export function playing() { for (const i of S.items) { if (i.deletedAt || i.type !== 'ha' || domain(i.entity) !== 'media_player') continue; const s = states.get(i.entity); if (s?.state !== 'playing' || !s.a.entity_picture) continue; picture(i.entity, s.a.entity_picture, 9e5); const p = pics.get(i.entity); if (p?.url) return { url: p.url, tone: p.tone }; } return null; }
const timeLeft = s => { const n = Math.max(0, Math.round((new Date(s.a.finishes_at) - Date.now()) / 1000)); return Number.isFinite(n) ? `${n >= 3600 ? Math.floor(n / 3600) + ':' : ''}${String(Math.floor(n % 3600 / 60)).padStart(n >= 3600 ? 2 : 1, '0')}:${String(n % 60).padStart(2, '0')}` : ''; };
export const ticking = () => S.items.filter(i => !i.deletedAt && i.type === 'ha' && domain(i.entity) === 'timer' && states.get(i.entity)?.state === 'active').map(i => i.entity);
export async function tapHa(it, done, el, host) {
  const l = link(); if (!l) return toast(t('haMissing'));
  const d = domain(it.entity), act = TAP[d], s = states.get(it.entity);
  if (!act) return el ? haPeek(el, it, host) : undefined;
  if (d === 'cover' && RISKY.includes(s?.cls) && !await ask(t(s.state === 'open' ? 'askClose' : 'askOpen', { n: it.title }), t(s.state === 'open' ? 'doClose' : 'doOpen'))) return;
  if (s && ['on', 'off'].includes(s.state) && act[1] === 'toggle') { held.set(it.entity, Date.now() + 850); states.set(it.entity, { ...s, state: s.state === 'on' ? 'off' : 'on' }); done(); } // show it at once
  try {
    await askLab(l, `/api/services/${act[0]}/${act[1]}`, { method: 'POST', headers: ha(l), body: { entity_id: it.entity } });
    if (act[1] !== 'toggle') toast(t('sent', { n: it.title }), null, null, 2000);
  } catch { if (s) states.set(it.entity, s); done(); return toast(t('haFailed')); }
  if (!isLive()) setTimeout(() => pollHa(done, true), 900);
}

// ---------- For the gallery ----------
// Devices that are only looked at in the gallery are borrowed: their states are dropped again when it closes.
const borrowed = new Set(); let light = false;
export async function allDevices() {
  const list = (await askLab(link(), '/api/states', { headers: ha(link()) })).map(clean).filter(s => TAP[domain(s.entity)] || SHOW.includes(domain(s.entity)));
  for (const s of list) if (!states.has(s.entity)) { states.set(s.entity, s); borrowed.add(s.entity); } if (online === null) online = true; return list;
}
export function giveBack() { const w = wanted(); for (const e of borrowed) if (!w.has(e)) { states.delete(e); hist.delete(e); const p = pics.get(e); if (p?.url?.startsWith('blob:')) URL.revokeObjectURL(p.url); pics.delete(e); } borrowed.clear(); }
// A device drawn exactly like it will be on the page. Without rich, no history is fetched, so a long list stays light.
export function sample(it, size, rich) { light = !rich; try { return size ? haWidget(it, size) : haFace(it); } finally { light = false; } }
export const haLink = link, stateText = s => { const v = value(s); return v.big !== null ? `${v.big} ${v.unit}` : words(s); };

// ---------- Solar ----------
export async function solarOptions() {
  const l = link(); if (!l) return [];
  const s = (await askLab(l, '/api/states', { headers: ha(l) })).map(clean).filter(x => domain(x.entity) === 'sensor');
  const sunny = x => /solar|enphase|envoy|inverter|\bpv|zonn|production|opwek/i.test(x.entity + ' ' + x.name);
  const sort = f => s.filter(f).sort((a, b) => sunny(b) - sunny(a) || a.name.localeCompare(b.name));
  return { power: sort(x => x.cls === 'power' || ['W', 'kW'].includes(x.unit)), today: sort(x => x.cls === 'energy' || ['Wh', 'kWh'].includes(x.unit)) };
}
export const setSolar = (power, today) => saveLab({ solar: power ? { power, today: today || null } : null });
export function renderSolar(host) {
  const c = cfg().solar, s = c && link() && states.get(c.power); host.hidden = !s || value(s).big === null || online === false;
  if (host.hidden) return host.replaceChildren();
  const v = value(s), btn = h('button', { type: 'button', class: 'weather solar', 'aria-label': `${t('solar')}: ${v.big} ${v.unit}`, onclick: () => openSolar(btn) }, svg('sun'), h('span', {}, v.big, h('small', {}, ' ' + v.unit)));
  host.replaceChildren(btn);
}
async function openSolar(btn) {
  const c = cfg().solar, l = link(), v = value(states.get(c.power)), day = c.today && value(states.get(c.today)), chart = h('div', { class: 'curve' }, h('small', {}, t('loading')));
  popover(btn, h('div', { class: 'forecast sunbox' }, h('div', { class: 'fnow' }, svg('sun'), h('div', {}, h('strong', {}, v.big, h('small', {}, ' ' + v.unit)), h('span', {}, t('solarNow'))), day && h('div', { class: 'fmeta' }, h('b', {}, `${day.big} ${day.unit}`), h('span', {}, t('today')))), chart));
  try {
    const from = new Date(); from.setHours(0, 0, 0, 0);
    const [rows = []] = await askLab(l, `/api/history/period/${encodeURIComponent(from.toISOString())}?filter_entity_id=${c.power}&minimal_response&no_attributes`, { headers: ha(l) });
    const pts = rows.map(r => [+new Date(r.last_changed) - from, Number(r.state)]).filter(p => Number.isFinite(p[1]) && p[0] >= 0);
    if (pts.length < 2) return chart.replaceChildren(h('small', {}, t('solarNone')));
    const max = Math.max(...pts.map(p => p[1])) || 1, N = 96, slot = Array(N).fill(null);
    for (const [x, y] of pts) { const i = Math.min(N - 1, Math.floor(x / 9e5)); slot[i] = Math.max(slot[i] ?? 0, y); }
    const now = Math.min(N - 1, Math.floor((Date.now() - from) / 9e5)); let hold = 0; const line = slot.slice(0, now + 1).map((y, i) => { hold = y ?? hold; return [i / (N - 1) * 340, 92 - Math.max(0, hold) / max * 84]; });
    const NS = 'http://www.w3.org/2000/svg', g = document.createElementNS(NS, 'svg'), path = (d, c2) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('class', c2); g.append(p); };
    g.setAttribute('viewBox', '0 0 340 96'); g.setAttribute('role', 'img'); g.setAttribute('aria-label', t('solarDay'));
    const d = 'M' + line.map(p => p.map(n => n.toFixed(1)).join(' ')).join('L'); path(`${d}L${line.at(-1)[0].toFixed(1)} 94L0 94Z`, 'area'); path(d, 'line');
    const peak = value({ state: String(max), unit: states.get(c.power).unit });
    chart.replaceChildren(g, h('div', { class: 'axis' }, ['0:00', '6:00', '12:00', '18:00', '24:00'].map(x => h('small', {}, x))), h('small', {}, t('peak', { n: `${peak.big} ${peak.unit}` })));
  } catch { chart.replaceChildren(h('small', {}, t('solarNone'))); }
}
