// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Reads the user's own Home Assistant dashboards, so their cards can be taken over with the same names, headings and icons.
const DOMAINS = 'light|switch|fan|input_boolean|humidifier|cover|media_player|scene|script|button|input_button|automation|sensor|binary_sensor|climate|weather|person|lock|alarm_control_panel|input_number|input_select|select|number|vacuum|camera|calendar|timer';
const ID = new RegExp(`^(${DOMAINS})\\.[a-z0-9_]+$`), ALL = new RegExp(`\\b(?:${DOMAINS})\\.[a-z0-9_]+\\b`, 'g');
const plain = v => typeof v === 'string' && v.trim() && !/\[\[\[|\{\{|\{%/.test(v) ? v.trim().slice(0, 80) : ''; // no templates
const glyph = v => typeof v === 'string' && /^mdi:[a-z0-9-]+$/.test(v) ? v : '';
const DEEP = ['card', 'cards', 'elements', 'chips', 'badges', 'sections', 'tabs', 'items', 'content', 'custom_fields'];

/* Works on any dashboard: it looks for "entity" next to a name, whatever kind of card that is. */
export function readView(view) {
  const groups = [], seen = new Set(); let now;
  const group = (title, kind) => { now = { title, kind, items: [] }; groups.push(now); return now; };
  const add = (id, o = {}) => { if (typeof id !== 'string' || !ID.test(id) || seen.has(id)) return; seen.add(id); now.items.push({ entity: id, name: plain(o.name) || plain(o.title), glyph: glyph(o.icon) }); };
  const walk = c => {
    if (Array.isArray(c)) return c.forEach(walk);
    if (!c || typeof c !== 'object') return;
    const type = String(c.type || ''), head = type === 'heading' ? plain(c.heading) : /bubble-card$/.test(type) && c.card_type === 'separator' ? plain(c.name) : /title-card$/.test(type) ? plain(c.title) : '';
    if (head) { group(head); if (c.badges) walk(c.badges); return; }
    const pop = /bubble-card$/.test(type) && c.card_type === 'pop-up', back = now;
    if (pop) group(plain(c.name), 'pop'); else if ((c.cards || c.entities || type === 'grid') && plain(c.title)) group(plain(c.title));
    add(c.entity, c); add(c.camera_image, c); add(c.camera_entity, c);
    if (Array.isArray(c.entities)) for (const e of c.entities) typeof e === 'string' ? add(e) : e && typeof e === 'object' && (add(e.entity, e), walk({ ...e, entity: null }));
    for (const k of DEEP) if (c[k] && typeof c[k] === 'object') k === 'custom_fields' ? Object.values(c[k]).forEach(walk) : walk(c[k]);
    if (pop) { group(back.title, back.kind); }
  };
  group('', 'top'); walk(view.badges || []);
  group(''); for (const s of view.sections || []) { group(plain(s?.title)); walk(s?.cards || []); } walk(view.cards || []);
  // Whatever is only used inside a template or a script card.
  group('', 'other'); for (const id of new Set(JSON.stringify({ s: view.sections, c: view.cards }).match(ALL) || [])) add(id);
  const out = []; for (const g of groups) { if (!g.items.length) continue; const same = out.find(x => x.title === g.title && x.kind === g.kind); same ? same.items.push(...g.items) : out.push(g); }
  const rank = g => g.kind === 'pop' ? 1 : g.kind === 'other' ? 2 : 0;
  return out.sort((a, b) => rank(a) - rank(b));
}
export function readBoards(url, token) {
  return new Promise((ok, fail) => {
    const ws = new WebSocket(url.replace(/^http/i, 'ws').replace(/\/+$/, '') + '/api/websocket'), wait = new Map(); let id = 0;
    const end = (f, v) => { clearTimeout(timer); try { ws.close(); } catch {} f(v); }, timer = setTimeout(() => end(fail, new Error('slow')), 15000);
    const ask = m => new Promise((yes, no) => { wait.set(++id, [yes, no]); ws.send(JSON.stringify({ id, ...m })); });
    ws.onerror = () => end(fail, new Error('socket')); ws.onclose = () => end(fail, new Error('closed'));
    ws.onmessage = async e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === 'auth_required') return ws.send(JSON.stringify({ type: 'auth', access_token: token }));
      if (m.type === 'auth_invalid') return end(fail, new Error('key'));
      if (m.type === 'result') { const w = wait.get(m.id); wait.delete(m.id); return w && (m.success ? w[0](m.result) : w[1](m.error)); }
      if (m.type !== 'auth_ok') return;
      const list = [{ url_path: null, title: '' }, ...await ask({ type: 'lovelace/dashboards/list' }).catch(() => [])], out = [];
      await Promise.all(list.map(async (b, i) => { try { const c = await ask({ type: 'lovelace/config', url_path: b.url_path ?? null, force: false }); const views = (c.views || []).map((v, n) => ({ title: plain(v.title) || plain(v.path) || String(n + 1), groups: readView(v) })).filter(v => v.groups.length); if (views.length) out.push({ i, title: plain(b.title) || plain(c.title), views }); } catch {} }));
      end(ok, out.sort((a, b) => a.i - b.i));
    };
  });
}
// Rooms as the user made them in Home Assistant, and which devices are only technical. Older versions or accounts without this simply give nothing.
export function readRooms(url, token) {
  return new Promise((ok, fail) => {
    const ws = new WebSocket(url.replace(/^http/i, 'ws').replace(/\/+$/, '') + '/api/websocket'), got = {}, end = (f, v) => { clearTimeout(timer); try { ws.close(); } catch {} f(v); }, timer = setTimeout(() => end(fail, new Error('slow')), 9000);
    ws.onerror = ws.onclose = () => end(fail, new Error('closed'));
    ws.onmessage = e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === 'auth_required') return ws.send(JSON.stringify({ type: 'auth', access_token: token })); if (m.type === 'auth_invalid') return end(fail, new Error('key'));
      if (m.type === 'auth_ok') return ['config/area_registry/list', 'config/device_registry/list', 'config/entity_registry/list_for_display'].forEach((type, i) => ws.send(JSON.stringify({ id: i + 1, type })));
      if (m.type !== 'result') return; got[m.id] = m.success ? m.result : null; if (Object.keys(got).length < 3) return;
      const areas = new Map((Array.isArray(got[1]) ? got[1] : []).map(a => [a.area_id, plain(a.name)])), devs = new Map((Array.isArray(got[2]) ? got[2] : []).map(d => [d.id, d.area_id])), out = new Map();
      for (const x of got[3]?.entities || []) out.set(x.ei, { room: areas.get(x.ai || devs.get(x.di)) || '', minor: x.ec != null || !!x.hb });
      end(ok, out);
    };
  });
}
