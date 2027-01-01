// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// The settings window: on the left the subjects, on the right rows with what it is and its switch.
import { S, DEFAULTS, LIMITS, CHOICES, SCENES, setSettings, mutateItems, byId, room, setRoom } from './store.js';
import './i18n-edit.js';
import { h, svg, debounce, uid } from './util.js';
import { t, lang } from './i18n.js';
import { STYLES } from './opt.js';
import { row, seg, flick, slider, colours, lookControls } from './controls.js';
import { isLive } from './ha-live.js';
import { artCount } from './art.js';
import { panel as wpanel } from './widgets.js';
import { dialog, ask, pickFile, toast } from './ui.js';
import { exportFile, importFile, improveDialog, bookmarkDialog, tabsDialog } from './transfer.js';
import { points, restorePoint, savePoint } from './backup.js';
import { addPhotos, removePhoto, sceneUrl } from './background-image.js';
import { fetchRemote, remoteItems, INFINITY } from './jobs.js';
import { searchPlace } from './weather.js';
import { PHOTOS, photoUrl } from './photos.js';
import { TYPES, cfg, connect, disconnect, suggest, badUrl, errors, cwAdmin } from './lab.js';
import { solarOptions, setSolar } from './homeassistant.js';
import { missingOrigins, localOrigins } from './status.js';
import * as sync from './sync.js';

let panel = null, tab = 'look', busy = false, wasError = null;
export const closeSettings = () => panel?.close();
export const refreshSettings = keys => { if (panel && keys.some(k => ['bg', 'items', 'sync', 'lab'].includes(k)) && (tab === 'data' || tab === 'lab' || tab === 'page' || keys.includes('bg'))) draw(); };
export function openSettings(at) {
  if (panel) return;
  if (typeof at === 'string') tab = at;
  panel = dialog(t('settings'), h('div', { class: 'setbox' }, h('nav', { class: 'setnav', role: 'tablist', 'aria-orientation': 'vertical' }), h('div', { class: 'pane settings', role: 'tabpanel', tabIndex: -1 })), { cls: 'big', onClose: () => { panel = null; clearInterval(meter); } });
  draw();
}
let meter = 0;
const UNIT = { iconSize: ' px', gap: ' px', blur: ' px', dim: '%', folderFill: '%', folderBlur: ' px' };
const FILL = { glass: 20, light: 70, dark: 55, color: 65 }; // a good starting point for each folder style
const set = async p => { await setSettings(p); draw(); };
const range = (k, on = true) => on && slider(t(k), S.settings[k], LIMITS[k], UNIT[k] || '', v => setSettings({ [k]: v }));
const toggle = (k, why) => row(t(k), flick(S.settings[k], v => set({ [k]: v }), t(k)), why);
const choice = k => row(t(k), h('select', { 'aria-label': t(k), onchange: e => set({ [k]: e.target.value }) }, CHOICES[k].map(v => h('option', { value: v, selected: S.settings[k] === v }, t('v_' + v)))));
const pickOf = (k, names) => row(t(k), seg(CHOICES[k].map(v => [v, names?.[v] || t('v_' + v)]), S.settings[k], v => set({ [k]: v }), t(k)));
const face = (list, now, run, label) => h('div', { class: 'faces', role: 'radiogroup', 'aria-label': label }, list.map(([v, text, el]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(v === now), onclick: () => run(v) }, el, h('span', {}, text))));
const btn = (label, run, cls = '') => h('button', { type: 'button', class: 'btn2 ' + cls, onclick: run }, label), wbtn = (label, run, cls = '') => btn(label, run, 'w ' + cls);
const sec = (title, ...kids) => h('section', {}, title && h('h3', {}, title), h('div', { class: 'oblock' }, kids));

// A small piece of the page inside the window, so every choice shows at once.
const sample = () => { const tile = (cls, ...k) => h('span', { class: 'tile' }, h('span', { class: 'ico ' + cls }, k)), dot = c => h('span', { class: 'ico', style: { '--tile': c } });
  return h('div', { class: 'sample', 'aria-hidden': 'true', inert: true }, h('span', { class: 'pill green' }, h('span', { class: 'pg' }, svg('person')), h('span', { class: 'ptext' }, h('small', {}, 'Sam'), h('b', {}, t('ha_home')))),
    h('span', { class: 'tile' }, wpanel({ size: 'w', tone: 'warm', glyph: svg('bulb'), name: t('dom_light'), big: '40%', fill: 40 })), tile('ha', svg('power'), h('i', {}, t('ha_off'))), tile('ha on', svg('bulb'), h('i', {}, t('ha_on'))), tile('folder few', ...['#e4573d', '#2f7de1', '#1fa866', '#d99a2b'].map(dot)), h('span', { class: 'tile' }, h('span', { class: 'ico', style: { '--tile': '#7a56d8' } }, h('span', { class: 'letter' }, 'T')))); };
const styleFace = id => h('i', { class: 'stface', dataset: { style: id } }, h('b'), h('u'), h('u'));
function look() {
  const s = S.settings, own = s.styles.find(x => x.id === s.style), base = s.base || {};
  const put = (k, v) => { const b = { ...S.settings.base, [k]: v }; if (v === undefined) delete b[k]; return setSettings({ base: Object.keys(b).length ? b : null }).then(() => { const f = panel?.querySelector('.stylebtns'); if (f) f.hidden = !S.settings.base; }); };
  return [
    sec(t('style'), face([...STYLES.map(id => [id, t('st_' + id), styleFace(id)]), ...s.styles.map(x => [x.id, x.name, styleFace(x.base)])], s.style, v => set({ style: v, base: null }), t('style')),
      sample(),
      h('details', { class: 'more', open: !!s.base || opened, ontoggle: e => { opened = e.target.open; } }, h('summary', {}, t('tweak')), lookControls({ ...own?.look, ...base }, put, { wide: true }),
        h('div', { class: 'obtns stylebtns', hidden: !s.base }, btn(t('saveStyle'), saveStyle), btn(t('resetStyle'), () => set({ base: null })))), own && h('button', { type: 'button', class: 'link', onclick: () => set({ style: own.base, styles: s.styles.filter(x => x !== own) }) }, t('delStyle')),
      pickOf('theme')),
    sec(t('secBg'), seg(CHOICES.bgSource.map(v => [v, t('v_' + v)]), s.bgSource, v => set({ bgSource: v }), t('secBg')),
      s.bgSource === 'scene' && h('div', { class: 'scenes' }, SCENES.map(id => h('button', { type: 'button', class: 'scene', 'aria-pressed': String(s.bgRotate === 'never' && s.scene === id), style: { backgroundImage: `url("${sceneUrl(id, true)}")` }, onclick: () => set({ scene: id, bgRotate: 'never' }) }, h('span', {}, t('s_' + id))))),
      s.bgSource === 'online' && [h('div', { class: 'scenes shots' }, PHOTOS.map(p => h('button', { type: 'button', class: 'scene', title: t('photoBy', { n: p.by }), 'aria-label': t('photoBy', { n: p.by }), 'aria-pressed': String(s.bgRotate === 'never' && s.photo === p.id), style: { backgroundImage: `url("${photoUrl(p.id, 240, 160)}")` }, onclick: () => set({ photo: p.id, bgRotate: 'never' }) }))), h('p', { class: 'note tight' }, t('photoWhy'))],
      s.bgSource === 'photo' && h('div', { class: 'photos' }, S.bg.photos.map(p => h('button', { type: 'button', class: 'photo', title: t('delPhoto'), 'aria-label': t('delPhoto'), style: { backgroundImage: `url("${p.thumb}")` }, onclick: () => removePhoto(p.id) }, svg('close'))),
        h('button', { type: 'button', class: 'photo add', 'aria-label': t('addPhotos'), title: t('addPhotos'), onclick: async () => addPhotos(await pickFile('image/*', true)) }, svg('plus'))),
      s.bgSource === 'color' && row(t('bgColor'), h('input', { type: 'color', value: s.bgColor, 'aria-label': t('bgColor'), oninput: debounce(e => setSettings({ bgColor: e.target.value }), 60) })),
      s.bgSource !== 'color' && choice('bgRotate'), range('dim'), range('blur'), toggle('artBg', t('artBgWhy'))),
    sec(t('secIcons'), face(CHOICES.shape.map(v => [v, t('v_' + v), h('i', { class: 'demo', dataset: { shape: v } })]), s.shape, v => set({ shape: v }), t('shape')), range('iconSize'), toggle('showNames'),
      row(t('improve'), wbtn(t('change'), () => { closeSettings(); improveDialog(); })), row(t('shorten'), wbtn(t('change'), () => { closeSettings(); dispatchEvent(new Event('tilody:shorten')); }))),
    sec(t('secFolders'), face(CHOICES.folderStyle.map(v => [v, t('v_' + v), h('i', { class: 'demo pane-' + v, style: { '--c': s.folderColor } }, h('b'))]), s.folderStyle, v => v !== s.folderStyle && set({ folderStyle: v, folderFill: FILL[v] }), t('folderStyle')),
      s.folderStyle === 'color' && row(t('folderColor'), h('input', { type: 'color', value: s.folderColor, 'aria-label': t('folderColor'), oninput: debounce(e => setSettings({ folderColor: e.target.value }), 60) })), range('folderFill'), range('folderBlur')),
  ];
}
let opened = false;
function saveStyle() {
  const inp = h('input', { type: 'text', maxLength: 40, value: t('myStyle') }), s = S.settings, own = s.styles.find(x => x.id === s.style);
  const d = dialog(t('saveStyle'), h('form', { class: 'pane', onsubmit: e => { e.preventDefault(); const id = 'own-' + uid(), name = inp.value.trim() || t('myStyle'); d.close(); set({ styles: [...s.styles, { id, name, base: own?.base || s.style, look: { ...own?.look, ...s.base } }], style: id, base: null }); } }, h('label', { class: 'stacked' }, h('span', {}, t('styleName')), inp), h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, t('cancel')), h('button', { class: 'btn main' }, t('save')))));
  inp.focus(); inp.select();
}
const layout = () => {
  const rm = room(), putRoom = p => setRoom(p).then(draw), name = S.space ? byId(S.space)?.title : S.settings.homeTitle || t('home'), bg = rm.bg?.source || '';
  return [
    sec(t('secLayout'), row(t('editPage'), wbtn(t('editNow'), () => { closeSettings(); dispatchEvent(new CustomEvent('tilody:edit')); }, 'main')), toggle('freeDrag', t('freeDragWhy')), toggle('keepPages', t('keepPagesWhy')), S.settings.keepPages && !rm.free && row(t('fillPages'), wbtn(t('fillNow'), () => dispatchEvent(new CustomEvent('tilody:fill'))), t('fillPagesWhy')), range('columns'), range('rows'), range('gap'), pickOf('barPlace'), toggle('minimal')),
    sec(t('thisSpace', { n: name }), row(t('freeLayout'), flick(rm.free, v => putRoom({ free: v, ...(!v && { w: undefined, h: undefined }) }), t('freeLayout')), t('freeWhy')),
      row(t('spaceStyle'), h('select', { 'aria-label': t('spaceStyle'), onchange: e => putRoom({ style: e.target.value || undefined }) }, h('option', { value: '' }, t('asOthers')), [...STYLES.map(x => [x, t('st_' + x)]), ...S.settings.styles.map(x => [x.id, x.name])].map(([v, l]) => h('option', { value: v, selected: rm.style === v }, l)))),
      row(t('spaceBg'), h('select', { 'aria-label': t('spaceBg'), onchange: e => { const v = e.target.value; putRoom({ bg: v ? { source: v, scene: S.settings.scene, photo: S.settings.photo, color: S.settings.bgColor, own: S.bg.photos[0]?.id } : undefined }); } }, h('option', { value: '' }, t('asOthers')), CHOICES.bgSource.filter(v => v !== 'photo' || S.bg.photos.length).map(v => h('option', { value: v, selected: bg === v }, t('v_' + v))))),
      bg === 'scene' && h('div', { class: 'scenes' }, SCENES.map(id => h('button', { type: 'button', class: 'scene', 'aria-pressed': String(rm.bg.scene === id), style: { backgroundImage: `url("${sceneUrl(id, true)}")` }, onclick: () => putRoom({ bg: { source: 'scene', scene: id } }) }, h('span', {}, t('s_' + id))))),
      bg === 'online' && h('div', { class: 'scenes shots' }, PHOTOS.map(p => h('button', { type: 'button', class: 'scene', title: t('photoBy', { n: p.by }), 'aria-label': t('photoBy', { n: p.by }), 'aria-pressed': String(rm.bg.photo === p.id), style: { backgroundImage: `url("${photoUrl(p.id, 240, 160)}")` }, onclick: () => putRoom({ bg: { source: 'online', photo: p.id } }) }))),
      bg === 'photo' && h('div', { class: 'scenes' }, S.bg.photos.map(p => h('button', { type: 'button', class: 'scene', 'aria-label': t('ownPic'), 'aria-pressed': String(rm.bg.own === p.id), style: { backgroundImage: `url("${p.thumb}")` }, onclick: () => putRoom({ bg: { source: 'photo', own: p.id } }) }))),
      bg === 'color' && row(t('bgColor'), h('input', { type: 'color', value: rm.bg.color || '#34406b', 'aria-label': t('bgColor'), oninput: debounce(e => setRoom({ bg: { source: 'color', color: e.target.value } }), 60) }))),
    sec(null, choice('openIn'), pickOf('language', { en: 'English', nl: 'Nederlands', auto: 'Auto' })),
    sec(t('keys'), h('dl', { class: 'keys' }, [['E', 'editPage'], ['/', 'k_search'], ['N', 'k_add'], ['Ctrl Z', 'undo2'], ['1 – 9', 'k_space'], ['← →', 'k_pages'], ['Alt ← →', 'k_move'], ['Delete', 'k_del'], ['Shift F10', 'k_menu']].map(([a, b]) => [h('dt', {}, h('kbd', {}, a)), h('dd', {}, t(b))]))),
  ];
};
function placePicker() {
  const s = S.settings, res = h('div', { class: 'found' }), inp = h('input', { type: 'search', placeholder: t('placeHint'), 'aria-label': t('place'), value: s.place?.name || '' });
  inp.addEventListener('input', debounce(async () => {
    const q = inp.value.trim(); if (q.length < 2) return res.replaceChildren();
    try { const l = await searchPlace(q); res.replaceChildren(...(l.length ? l.map(p => h('button', { type: 'button', onclick: () => set({ place: { lat: p.lat, lon: p.lon, name: p.name } }) }, h('b', {}, p.name), ' ', h('small', {}, p.info))) : [h('p', { class: 'note' }, t('noPlace'))])); }
    catch { res.replaceChildren(h('p', { class: 'note' }, t('weatherOff'))); }
  }, 350));
  return h('div', { class: 'ofield' }, h('label', {}, t('place')), inp, res);
}
const extras = () => [
  sec(t('secClock'), pickOf('clock', { off: t('v_off') }), S.settings.clock !== 'off' && toggle('seconds'), toggle('date')),
  sec(t('weather'), toggle('weather'), S.settings.weather && [placePicker(), pickOf('unit', { c: '°C', f: '°F' })]),
  sec(t('sParts'), toggle('showSearch'), toggle('pad'), toggle('timer'), cfg().solar && toggle('solarChip')),
  sec(null, toggle('onlineIcons', t('onlineWhy')), statusRow(), needBox),
];
const REPO = 'https://github.com/cenodude/Tilody';
function about() {
  const go = (label, path) => h('a', { class: 'btn2 w', href: REPO + path, target: '_blank', rel: 'noopener' }, label), v = chrome.runtime.getManifest().version;
  return [
    h('div', { class: 'about' }, h('img', { src: 'icons/128.png', alt: '', width: 72, height: 72 }), h('div', {}, h('h3', {}, 'Tilody'), h('p', {}, t('aboutTag')), h('small', {}, t('aboutVersion', { n: v })))),
    sec(null, row(t('aSource'), go(t('aOpen'), ''), t('aSourceWhy')), row(t('aNews'), go(t('aRead'), '/blob/main/CHANGELOG.md')), row(t('aBug'), go(t('aReport'), '/issues'), t('aBugWhy')), row(t('aPrivacy'), go(t('aRead'), '/blob/main/PRIVACY.md'), t('aPrivacyWhy')), row(t('aLicence'), go('AGPL-3.0', '/blob/main/LICENSE'))),
    sec(t('aLegal'), h('p', { class: 'note' }, t('aLegal1')), h('p', { class: 'note' }, t('aLegal2'))),
    sec(t('aThanks'), h('p', { class: 'note' }, 'Dashboard Icons, Iconify, Open-Meteo, Lorem Picsum, Unsplash, Bricolage Grotesque, Figtree')),
  ];
}
function speed() {
  const live = h('span', { class: 'fact' }), mem = h('span', { class: 'fact' }), hass = cfg().links.some(l => l.type === 'homeassistant'), num = n => new Intl.NumberFormat(lang(), { maximumFractionDigits: 1 }).format(n);
  const tick = () => { mem.textContent = performance.memory ? num(performance.memory.usedJSHeapSize / 1048576) + ' MB' : '–'; live.textContent = t(!hass ? 'liveOff' : isLive() ? 'liveYes' : 'liveNo'); live.classList.toggle('good', hass && isLive()); }; tick(); clearInterval(meter); meter = setInterval(() => { if (!panel || tab !== 'speed') return clearInterval(meter); tick(); }, 2000);
  let on = false; try { on = localStorage.getItem('eco') === '1'; } catch {}
  return [sec(null, toggle('lively', t('livelyWhy')), toggle('frost', t('frostWhy')), row(t('eco'), flick(on, v => dispatchEvent(new CustomEvent('tilody:eco', { detail: v })), t('eco')), t('ecoWhy'))), sec(t('nowUse'), row(t('useMem'), mem), row(t('useCount'), h('span', { class: 'fact' }, String(S.items.filter(i => !i.deletedAt && i.type !== 'space').length))), row(t('useArt'), h('span', { class: 'fact' }, String(artCount()))), row(t('useLive'), live)), h('p', { class: 'note' }, t('restWhy'))];
}
let needBox = null;
const statusRow = () => row(t('status'), h('input', { type: 'checkbox', role: 'switch', 'aria-label': t('status'), checked: S.settings.status, onchange: async e => {
  // Chrome only lets extensions reach the home network at addresses the user has allowed.
  if (e.target.checked && localOrigins().length && !await chrome.permissions.request({ origins: localOrigins() }).catch(() => false)) { e.target.checked = false; return toast(t('needLocal')); }
  set({ status: e.target.checked });
} }), t('statusWhy'));
const allow = async () => { const l = await missingOrigins(); needBox = l.length ? h('div', { class: 'callout' }, h('p', {}, t('allowMore', { n: l.length })), btn(t('allow'), () => chrome.permissions.request({ origins: l }).then(ok => { if (ok) draw(); }))) : null; };

// ---------- Home lab ----------
const EXAMPLE = { homeassistant: 'http://homeassistant.local:8123', crosswatch: 'http://192.168.1.10:8787', tautulli: 'http://192.168.1.10:8181', sabnzbd: 'http://192.168.1.10:8080', qbittorrent: 'http://192.168.1.10:8080', seerr: 'http://192.168.1.10:5055', sonarr: 'http://192.168.1.10:8989', radarr: 'http://192.168.1.10:7878', uptimekuma: 'http://192.168.1.10:3001' };
function connectDialog(type, url = '', id) {
  const u = h('input', { type: 'text', inputMode: 'url', value: url, placeholder: EXAMPLE[type], spellcheck: false, autocomplete: 'off' }), k = h('input', { type: 'password', autocomplete: 'off', spellcheck: false }), m = h('p', { class: 'msg', role: 'alert' }), go = h('button', { class: 'btn main' }, t('connect'));
  const d = dialog(t('connectTo', { n: TYPES[type].name }), h('form', { class: 'pane', onsubmit: async e => {
    e.preventDefault(); let addr = u.value.trim(); if (addr && !/^https?:\/\//i.test(addr)) addr = 'http://' + addr;
    const bad = badUrl(addr); if (bad || !k.value.trim()) { m.textContent = t('lab_' + (bad || 'nokey')); return; }
    const wait = connect({ id, type, url: addr, key: k.value.trim() }); m.textContent = ''; go.disabled = true; go.textContent = t('testing');
    const err = await wait; go.disabled = false; go.textContent = t('connect');
    if (err) { m.textContent = t('lab_' + err); return; }
    d.close(); toast(type === 'crosswatch' && cwAdmin ? t('cwAdmin') : t('connected', { n: TYPES[type].name })); draw();
  } }, h('label', { class: 'stacked' }, h('span', {}, t('address')), u), h('label', { class: 'stacked' }, h('span', {}, t(type === 'homeassistant' || type === 'crosswatch' ? 'token' : 'apiKey')), k), h('p', { class: 'note keyhelp' }, t('key_' + type)), h('p', { class: 'note' }, t('keySafe')), m,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, t('cancel')), go)));
  (url ? k : u).focus();
}
let sunOpts = null;
function lab() {
  const s = S.settings, c = cfg(), out = [sec(null, toggle('lab', t('labWhy')))]; if (!s.lab) return out;
  const tips = suggest(), free = Object.keys(TYPES).filter(k => TYPES[k].many || !c.links.some(l => l.type === k)), hass = c.links.some(l => l.type === 'homeassistant');
  if (c.links.length) out.push(sec(t('connections'), c.links.map(l => h('div', { class: 'conn' }, h('span', { class: 'light ' + (errors.has(l.id) ? 'bad' : 'good') }), h('div', {}, h('b', {}, TYPES[l.type].name), h('small', {}, errors.has(l.id) ? t('lab_' + errors.get(l.id)) : l.url.replace(/^https?:\/\//, ''))), btn(t('edit'), () => connectDialog(l.type, l.url, l.id)), h('button', { type: 'button', class: 'iconbtn', 'aria-label': t('disconnect'), title: t('disconnect'), onclick: async () => { if (await ask(t('disconnectAsk', { n: TYPES[l.type].name }), t('disconnect'))) { await disconnect(l.id); draw(); } } }, svg('close'))))));
  if (hass) {
    const sun = c.solar, pick = (list, now, empty) => h('select', {}, h('option', { value: '' }, empty), list.map(x => h('option', { value: x.entity, selected: x.entity === now }, `${x.name} (${x.state} ${x.unit})`)));
    let body = wbtn(t('solarSet'), async () => { try { sunOpts = await solarOptions(); } catch (e) { toast(t('lab_' + (e.code || 'unreachable'))); } draw(); });
    if (sunOpts) { const a = pick(sunOpts.power, sun?.power, t('v_off')), b = pick(sunOpts.today, sun?.today, t('noneOpt')), save = () => setSolar(a.value, b.value); a.onchange = b.onchange = save; body = h('div', {}, h('label', { class: 'stacked' }, h('span', {}, t('solarNow')), a), h('label', { class: 'stacked' }, h('span', {}, t('today')), b)); }
    out.push(sec('Home Assistant', row(t('haAdd'), wbtn(t('addShort'), () => { closeSettings(); dispatchEvent(new Event('tilody:pick-ha')); }, 'main'), t('haWhy')), sunOpts ? body : row(t('solar'), body)));
  }
  if (tips.length) out.push(sec(t('foundInTiles'), tips.map(x => h('div', { class: 'conn' }, h('div', {}, h('b', {}, x.title), h('small', {}, x.url.replace(/^https?:\/\//, ''))), btn(t('connect'), () => connectDialog(x.type, x.url), 'w')))));
  out.push(sec(t('addService'), free.map(k => row(TYPES[k].name, wbtn(t('connect'), () => connectDialog(k))))));
  return out;
}
const when = p => new Intl.DateTimeFormat(lang(), { dateStyle: 'medium', timeStyle: 'short' }).format(p);
async function data() {
  const pts = await points(), left = remoteItems().length, photos = h('input', { type: 'checkbox', role: 'switch', 'aria-label': t('exportPhotos') }), y = S.sync || {};
  const act = fn => async () => { busy = true; wasError = null; draw(); wasError = await fn(); busy = false; draw(); }, err = wasError || y.error;
  return [
    sec(t('account'), h('p', { class: 'note tight' }, !sync.available() ? t('notReady') : null),
      y.on && h('div', { class: 'account' }, h('span', { class: 'avatar', 'aria-hidden': 'true' }, (y.email || '?')[0].toUpperCase()), h('div', {}, h('strong', {}, y.email), h('small', {}, busy ? t('syncing') : y.last ? t('lastSync', { n: when(y.last) }) : ''))),
      err && err !== true && !busy && h('p', { class: 'msg' }, t('e_' + err)),
      busy && !y.on && h('p', { class: 'status' }, t('syncing')),
      sync.available() && (!y.on || err === 'login' ? row(t('signIn'), wbtn(t('signIn'), act(sync.signIn), 'main'), t('signInWhy')) : row(t('syncBtn'), wbtn(t('syncBtn'), act(async () => { await sync.syncNow(); return null; }), 'main'))),
      y.on && row(t('signOut'), wbtn(t('signOut'), act(async () => { await sync.signOut(); return null; }))), y.on && row(t('wipe'), wbtn(t('del'), async () => { if (await ask(t('wipeAsk'), t('wipe'))) act(sync.deleteOnline)(); }, 'danger'))),
    sec(t('impTitle'), left > 0 && h('div', { class: 'callout' }, h('p', {}, t('remoteLeft', { n: left })), wbtn(t('retry'), async () => { if (await chrome.permissions.request({ origins: INFINITY }).catch(() => false)) { const r = await fetchRemote(); toast(t('impIcons', { a: r.ok, b: r.total })); } })),
      row(t('importBtn'), wbtn(t('importBtn'), importFile, 'imp'), t('dataHint')), row(t('fromBookmarks'), wbtn(t('change2'), bookmarkDialog)), row(t('saveTabs'), wbtn(t('change2'), tabsDialog))),
    sec(t('exportBtn'), row(t('exportPhotos'), photos), row(t('exportBtn'), wbtn(t('exportBtn'), () => exportFile(photos.checked), 'exp main'))),
    pts.length > 0 && sec(t('restore'), pts.map(p => row(when(p), wbtn(t('restoreBtn'), async () => { if (await ask(t('restoreAsk', { n: when(p) }), t('restoreBtn'))) { await restorePoint(p); toast(t('restored')); draw(); } })))),
    sec(null, row(t('resetAll'), wbtn(t('wipeShort'), async () => {
      if (!await ask(t('resetAsk'), t('resetAll'))) return;
      await savePoint('reset');
      await mutateItems(l => l.map(i => i.deletedAt ? i : { ...i, deletedAt: Date.now(), updatedAt: Date.now() })); await set({ ...DEFAULTS, language: S.settings.language });
    }, 'danger'))),
  ];
}
let turn = 0;
async function draw() {
  if (!panel) return;
  const me = ++turn, pane = panel.querySelector('.pane'), top = pane.scrollTop, same = pane.dataset.tab === tab;
  const body = await { look, page: layout, extras: async () => { await allow(); return extras(); }, lab, speed, data, about }[tab](), focus = document.activeElement?.closest?.('.setnav') && tab;
  if (!panel || me !== turn) return;
  panel.querySelector('h2').textContent = t('settings');
  panel.querySelector('.setnav').replaceChildren(...[['look', 'sLook', 'brush'], ['page', 'sLayout', 'layout'], ['extras', 'sParts', 'puzzle'], ['lab', 'sLab', 'house'], ['speed', 'sSpeed', 'gauge'], ['data', 'sData', 'data'], ['about', 'sAbout', 'info']].map(([k, l, i]) => h('button', { type: 'button', role: 'tab', dataset: { k }, 'aria-selected': String(tab === k), onclick: () => { tab = k; draw(); } }, svg(i), h('span', {}, t(l)))));
  if (focus) panel.querySelector(`.setnav [data-k="${tab}"]`)?.focus();
  pane.replaceChildren(...body.filter(Boolean));
  pane.dataset.tab = tab; pane.scrollTop = same ? top : 0;
}
