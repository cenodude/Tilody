// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// The gallery to add Home Assistant devices: real widgets to choose from, and a preview of how the choice will look on the page.
import { more, t } from './i18n.js';
import { S } from './store.js';
import { h, svg } from './util.js';
import { dialog } from './ui.js';
import { flick, row } from './controls.js';
import { pill } from './elements.js';
import { allDevices, giveBack, sample, haLink, domain, betterWide, alsoRedraw, pollHa, isOn } from './homeassistant.js';
import { readBoards, readRooms } from './boards.js';

more({
  gTips: ['Suggesties', 'Suggestions'], gRooms: ['Kamers', 'Rooms'], gBoards: ['Je dashboards', 'Your dashboards'], gKinds: ['Soorten', 'Kinds'], gPeople: ['Mensen', 'People'], gLight: ['Licht', 'Lights'], gClimate: ['Klimaat', 'Climate'], gMedia: ['Muziek en tv', 'Music and TV'], gEnergy: ['Energie', 'Energy'], gSafe: ['Beveiliging', 'Security'], gHome: ['Apparaten', 'Appliances'], gRun: ['Scènes en acties', 'Scenes and actions'], gSensor: ['Metingen', 'Readings'], gMore: ['Overig', 'Other'],
  gTipsWhy: ['Dit doet het goed op een startpagina. Tik aan wat je wilt.', 'These work well on a start page. Tap what you want.'], gTake: ['Alles', 'All'], gDrop: ['Niets', 'None'], gPreview: ['Zo komt het eruit te zien', 'How it will look'], gEmpty: ['Tik links iets aan, dan zie je het hier.', 'Tap something on the left to see it here.'], gTune: ['Tik een element aan om de grootte te kiezen.', 'Tap an element to choose its size.'], gHeads: ['Met koppen ertussen', 'With headings'], gHeadsWhy: ['Zet elke groep onder een eigen titel.', 'Puts each group under its own title.'], gNew: ['In een nieuwe ruimte', 'In a new space'], gInBar: ['Balk', 'Bar'], gTech: ['Technische waarden tonen ({n})', 'Show technical values ({n})'], gRemove: ['Weghalen', 'Remove'], gNone: ['Hier is niets om te tonen.', 'Nothing to show here.'], gSearchAll: ['Zoek een apparaat of sensor', 'Search devices and sensors'],
});
const KIND = { people: ['gPeople', 'person'], light: ['gLight', 'bulb'], climate: ['gClimate', 'therm'], media: ['gMedia', 'tv'], energy: ['gEnergy', 'bolt'], safe: ['gSafe', 'shield'], home: ['gHome', 'power'], run: ['gRun', 'play'], sensor: ['gSensor', 'chart'], more: ['gMore', 'dots'] };
const BY = { person: 'people', light: 'light', climate: 'climate', fan: 'climate', humidifier: 'climate', weather: 'climate', media_player: 'media', lock: 'safe', alarm_control_panel: 'safe', camera: 'safe', cover: 'home', vacuum: 'home', switch: 'home', input_boolean: 'home', scene: 'run', script: 'run', button: 'run', input_button: 'run', automation: 'run', timer: 'more', calendar: 'more' };
const kindOf = s => BY[domain(s.entity)] || (domain(s.entity) === 'binary_sensor' ? 'safe' : domain(s.entity) === 'sensor' ? (['power', 'energy', 'battery', 'gas', 'water', 'monetary'].includes(s.cls) || ['W', 'kW', 'kWh', 'Wh'].includes(s.unit) ? 'energy' : 'sensor') : 'more');
const gone = s => ['unavailable', 'unknown'].includes(s.state), tidy = n => n.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
const small = /phone|iphone|pixel|galaxy|watch|tablet|remote|afstandsbed|sensor batter|dimmer|button|knop|rssi|signal|voltage|spanning|current|stroom l\d|reactive|apparent/i, big = /solar|zonne|\bpv\b|envoy|accu|batter|afname|verbruik|teruglever|grid|\bnet\b|p1|meter|totaal|total|consum|product|home|huis/i;
function suggest(list) {
  const ok = list.filter(s => !gone(s) && !s.minor), of = (test, n, score = () => 0) => ok.filter(test).map((s, i) => [score(s) - i / 1e4, s]).sort((a, b) => b[0] - a[0]).slice(0, n).map(x => x[1]), d = x => s => domain(s.entity) === x;
  const spread = (l, n) => { const seen = new Set(), a = l.filter(s => { const r = s.room || s.entity; if (seen.has(r)) return false; seen.add(r); return true; }); return [...a, ...l.filter(s => !a.includes(s))].slice(0, n); }; // one per room first
  return [['people', of(d('person'), 4)], ['light', spread(of(d('light'), 60, s => ((s.a.supported_color_modes || []).some(m => m !== 'onoff') ? 2 : 0) + (isOn(s.entity) ? 1 : 0)), 6)], ['climate', [...of(d('weather'), 1), ...spread(of(d('climate'), 20), 3)]], ['media', of(d('media_player'), 4, s => ({ playing: 3, paused: 2 })[s.state] || 0)],
    ['energy', of(s => domain(s.entity) === 'sensor' && kindOf(s) === 'energy' && !small.test(s.name), 4, s => (big.test(s.name) ? 3 : 0) + (s.cls === 'power' ? 2 : s.cls === 'battery' ? 1 : 0))], ['safe', [...of(d('lock'), 2), ...of(d('camera'), 2)]], ['home', [...of(d('vacuum'), 1), ...of(d('cover'), 2)]], ['run', of(d('scene'), 4)]].filter(x => x[1].length);
}
export async function haPicker(add) {
  const l = haLink(); if (!l) return; let all = [], view = 'tips', boards = [], tech = false, active = null, open = true, techT = 0; const picked = new Map(), drawn = new Map();
  const find = h('input', { type: 'search', placeholder: t('gSearchAll'), 'aria-label': t('gSearchAll') }), nav = h('nav', { class: 'gnav', 'aria-label': t('gKinds') }), list = h('div', { class: 'glist', tabIndex: -1 }, h('p', { class: 'status' }, t('loading'))), stage = h('div', { class: 'gstage' }), tune = h('div', { class: 'gtune' }), opts = h('div', { class: 'gopts' });
  let heads = false, fresh = false;
  const grouped = () => { const g = new Map(); for (const x of picked.values()) { const k = x.group || ''; if (!g.has(k)) g.set(k, []); g.get(k).push(x); } return [...g.values()].flat(); }; // what belongs together stays together
  const go = h('button', { type: 'button', class: 'btn main', disabled: true, onclick: async () => { const b = boardOf(), chosen = grouped().map(x => ({ entity: x.s.entity, title: x.title, glyph: x.glyph, size: x.bar ? undefined : x.size, bar: x.bar, group: x.group })); d.close(); await add(chosen, fresh && b ? b.title : null, heads); pollHa(() => {}, true); } }, t('addShort'));
  const d = dialog(t('haAdd'), h('div', { class: 'gal' }, h('div', { class: 'gtop' }, find), nav, list, h('aside', { class: 'gside' }, h('h3', {}, t('gPreview')), stage, tune, opts), h('div', { class: 'gfoot' }, h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, t('cancel')), go)), { cls: 'gallery', onClose: () => { open = false; eye.disconnect(); clearTimeout(techT); alsoRedraw(null); setTimeout(giveBack, 4000); } });
  // A widget is only drawn when its card comes into view.
  const eye = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { eye.unobserve(e.target); fill(e.target); } }, { root: list, rootMargin: '240px' });
  const as = s => ({ id: s.entity, type: 'ha', entity: s.entity, title: tidy(s.title || s.name), glyph: s.glyph, opt: undefined }), fill = c => { c.querySelector('.gw').replaceChildren(sample(as(c.dev), 'w')); drawn.set(c.dev.entity, c); };
  let later = 0; alsoRedraw(() => { if (later) return; later = setTimeout(() => { later = 0; if (!open) return; for (const c of drawn.values()) if (c.isConnected) fill(c); preview(); }, 250); });
  const entry = (s, group, top) => ({ s, title: tidy(s.title || s.name), glyph: s.glyph, group, size: betterWide(s), bar: !!top || domain(s.entity) === 'person' });
  const toggle = (s, group, top, on = !picked.has(s.entity)) => { if (on) { picked.set(s.entity, entry(s, group, top)); active = s.entity; } else { picked.delete(s.entity); if (active === s.entity) active = [...picked.keys()].at(-1) || null; } };
  const sync = () => { for (const c of list.querySelectorAll('.gcard')) c.setAttribute('aria-pressed', String(picked.has(c.dev.entity))); for (const b of list.querySelectorAll('.gall')) b.textContent = t(b.items.every(s => picked.has(s.entity)) ? 'gDrop' : 'gTake'); go.disabled = !picked.size; go.textContent = picked.size ? t('startWith', { n: picked.size }) : t('addShort'); preview(); };
  const card = (s, group, top) => { const c = h('button', { type: 'button', class: 'gcard' + (gone(s) ? ' gone' : ''), 'aria-pressed': 'false', 'aria-label': tidy(s.title || s.name), title: s.entity, onclick: () => { toggle(s, group, top); sync(); } }, h('span', { class: 'gw', inert: true }), h('span', { class: 'gcheck' }, svg('check')), s.room && view !== 'room:' + s.room && h('small', {}, s.room)); c.dev = s; eye.observe(c); return c; };
  const block = (title, items, top, group = title) => { const all2 = h('button', { type: 'button', class: 'link gall', onclick: () => { const on = !items.every(s => picked.has(s.entity)); items.forEach(s => toggle(s, group, top, on)); sync(); } }); all2.items = items; return [h('div', { class: 'ghead2' }, h('h3', {}, title), all2), h('div', { class: 'gcards' }, items.map(s => card(s, group, top)))]; };
  const boardOf = () => view.startsWith('board:') ? boards[+view.slice(6)] : null, order = a => a.sort((x, y) => gone(x) - gone(y) || !!x.minor - !!y.minor || x.name.localeCompare(y.name));
  function draw() {
    eye.disconnect(); drawn.clear(); const q = find.value.trim().toLowerCase(), hit = s => (s.name + ' ' + s.entity + ' ' + (s.room || '')).toLowerCase().includes(q); let out = [], b = boardOf();
    if (q) { const m = order(all.filter(hit)); out = m.length ? Object.keys(KIND).flatMap(k => { const x = m.filter(s => kindOf(s) === k); return x.length ? block(t(KIND[k][0]), x) : []; }) : [h('p', { class: 'note' }, t('noHits', { n: q }))]; }
    else if (view === 'tips') out = [h('p', { class: 'note' }, t('gTipsWhy')), ...suggest(all).flatMap(([k, x]) => block(t(KIND[k][0]), x))];
    else if (b) { const by = new Map(all.map(s => [s.entity, s])); out = b.groups.flatMap(g => { const x = g.items.filter(i => by.has(i.entity)).map(i => ({ ...by.get(i.entity), title: i.name || undefined, glyph: i.glyph || undefined })); return x.length ? block(g.kind === 'top' ? t('haTop') : g.kind === 'other' ? t('haOther') : g.kind === 'pop' ? t('haPop', { n: g.title || '…' }) : g.title || b.title, x, g.kind === 'top', g.title) : []; }); }
    else { const room = view.startsWith('room:') && view.slice(5), base = all.filter(s => room ? s.room === room : kindOf(s) === view), n = base.filter(s => s.minor).length, show = order(base.filter(s => tech || !s.minor));
      const parts = room ? Object.keys(KIND).map(k => [t(KIND[k][0]), show.filter(s => kindOf(s) === k)]) : all.some(s => s.room) && show.length > 8 ? [...new Set(show.map(s => s.room || ''))].sort((x, y) => !x - !y || x.localeCompare(y)).map(r => [r || t('gMore'), show.filter(s => (s.room || '') === r)]) : [[t(KIND[view][0]), show]];
      out = [...parts.filter(p => p[1].length).flatMap(([title, x]) => block(title, x)), n > 0 && row(t('gTech', { n }), flick(tech, v => { tech = v; techT = setTimeout(draw, 160); }, t('gTech', { n })))].filter(Boolean); }
    list.replaceChildren(...(out.length ? out : [h('p', { class: 'note' }, t('gNone'))])); list.scrollTop = 0; options(); sync();
  }
  function options() { const b = boardOf(); opts.replaceChildren(row(t('gHeads'), flick(heads, v => { heads = v; preview(); }, t('gHeads'))), b ? row(t('inNewSpace', { n: b.title }), flick(fresh, v => { fresh = v; if (v) { heads = true; options(); preview(); } }, t('gNew'))) : ''); if (!b) fresh = false; }
  function side() {
    const item = (k, icon, text) => h('button', { type: 'button', class: 'gnavb', 'aria-current': view === k && !find.value ? 'true' : null, onclick: () => { view = k; find.value = ''; side(); draw(); } }, svg(icon), h('span', {}, text)), rooms = [...new Set(all.filter(s => !s.minor).map(s => s.room).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    nav.replaceChildren(item('tips', 'star', t('gTips')), h('small', {}, t('gKinds')), ...Object.keys(KIND).filter(k => all.some(s => kindOf(s) === k)).map(k => item(k, KIND[k][1], t(KIND[k][0]))), ...(rooms.length ? [h('small', {}, t('gRooms')), ...rooms.map(r => item('room:' + r, 'house', r))] : []), ...(boards.length ? [h('small', {}, t('gBoards')), ...boards.map((b, i) => item('board:' + i, 'layout', b.title))] : []));
  }
  // The preview uses the same widgets, background and style as the page itself.
  const SPAN = { w: [2, 1], b: [3, 1], l: [2, 2], x: [4, 2] };
  let seenLast = null;
  function preview() {
    const p = grouped(), tap = (el, x) => { const w = h('button', { type: 'button', class: 'gp' + (active === x.s.entity ? ' on' : ''), 'aria-label': x.title, onclick: () => { active = x.s.entity; preview(); } }, el); el.inert = true; return w; }; let was = null;
    stage.classList.toggle('none', !p.length); if (!p.length) { stage.replaceChildren(h('p', {}, t('gEmpty'))); tune.replaceChildren(); return; }
    const bar = p.filter(x => x.bar), rest = p.filter(x => !x.bar), old = stage.scrollTop;
    stage.replaceChildren(bar.length ? h('div', { class: 'zone' }, bar.map(x => tap(pill({ ...as(x.s), title: x.title, glyph: x.glyph, zone: 'bar' }), x))) : '', h('div', { class: 'gmini' }, rest.flatMap(x => {
      const [c, r] = SPAN[x.size] || [1, 1], face = sample({ ...as(x.s), title: x.title, glyph: x.glyph }, x.size ? (r > 1 ? 'l' : 'w') : null, true), el = tap(h('span', { class: 'tile' + (x.size ? ' sized ' + (r > 1 ? 'l' : 'w') : ''), style: { '--sw': c } }, face, !x.size && h('span', { class: 'name' }, x.title)), x); el.style.gridArea = `span ${r} / span ${c}`;
      const head = heads && x.group && x.group !== was && h('div', { class: 'tile hd' }, h('h2', {}, x.group), h('span', { class: 'rule' })); was = x.group; return [head, el].filter(Boolean); }))); stage.scrollTop = old; if (active !== seenLast) { seenLast = active; const on = stage.querySelector('.gp.on')?.firstElementChild; if (on) { const a = on.getBoundingClientRect(), z = stage.getBoundingClientRect(); if (a.bottom > z.bottom - 14) stage.scrollBy({ top: a.bottom - z.bottom + 26, behavior: 'smooth' }); else if (a.top < z.top + 10) stage.scrollBy({ top: a.top - z.top - 26, behavior: 'smooth' }); } }
    const x = picked.get(active); if (!x) return tune.replaceChildren(h('small', {}, t('gTune')));
    const set = (size, bar2) => { x.size = size; x.bar = bar2; preview(); }, b = (label, on, run) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(on), onclick: run }, label);
    tune.replaceChildren(h('div', { class: 'gname' }, h('b', {}, x.title), h('button', { type: 'button', class: 'link', onclick: () => { toggle(x.s, null, null, false); sync(); } }, t('gRemove'))), h('div', { class: 'oseg', role: 'radiogroup', 'aria-label': t('size') }, b(t('gInBar'), x.bar, () => set(x.size, true)), b('1×1', !x.bar && !x.size, () => set(undefined, false)), ...Object.entries(SPAN).map(([k, v]) => b(v.join('×'), !x.bar && x.size === k, () => set(k, false)))));
  }
  find.addEventListener('input', () => { side(); draw(); }); preview(); options();
  try { all = await allDevices(); } catch (e) { list.replaceChildren(h('p', { class: 'msg' }, t('lab_' + (e.code || 'unreachable')))); return; } if (!open) return giveBack();
  side(); draw(); find.focus();
  readRooms(l.url, l.key).then(m => { if (!open || !m.size) return; for (const s of all) { const x = m.get(s.entity); if (x) Object.assign(s, x); } side(); if (!picked.size) draw(); }).catch(() => {});
  readBoards(l.url, l.key).then(b => { if (!open) return; boards = b.flatMap(x => x.views); side(); }).catch(() => {});
}
