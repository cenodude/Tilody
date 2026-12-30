// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// One live line to Home Assistant. It only passes on what changes, and exists only while the tab is visible.
let ws = null, key = '', ready = false, tries = 0, timer = 0, guard = 0;
export const isLive = () => ready;
export function hangUp() { clearTimeout(timer); clearTimeout(guard); timer = 0; ready = false; key = ''; const w = ws; ws = null; if (w) { w.onclose = w.onmessage = w.onerror = null; try { w.close(); } catch {} } }
/* tell({ id: state | null }) gets full states in the shape of the REST API; lost() is called when the line drops. */
export function follow(link, ids, tell, lost) {
  const want = [...ids].sort(), k = link.url + '\n' + link.key + '\n' + want.join(); if (k === key && (ws || timer)) return;
  hangUp(); key = k; tries = 0; dial(link, want, tell, lost);
}
function dial(link, want, tell, lost) {
  timer = 0; const now = new Map(); let sock;
  try { sock = ws = new WebSocket(link.url.replace(/^http/i, 'ws').replace(/\/+$/, '') + '/api/websocket'); } catch { return; }
  const gone = () => { if (ws !== sock) return; clearTimeout(guard); ws = null; const was = ready; ready = false; try { sock.close(); } catch {} timer = setTimeout(() => dial(link, want, tell, lost), Math.min(120000, 4000 * 2 ** tries++)); if (was) lost(); };
  guard = setTimeout(gone, 12000); // an answer that never comes: the normal requests keep working meanwhile
  sock.onclose = sock.onerror = gone;
  sock.onmessage = e => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    for (const x of [m].flat()) {
      if (x.type === 'auth_required') sock.send(JSON.stringify({ type: 'auth', access_token: link.key }));
      else if (x.type === 'auth_invalid') { tries = 9; gone(); }
      else if (x.type === 'auth_ok') sock.send(JSON.stringify({ id: 1, type: 'subscribe_entities', entity_ids: want }));
      else if (x.type === 'event' && x.id === 1) {
        const out = {}, v = x.event || {};
        for (const [id, s] of Object.entries(v.a || {})) { const n = { entity_id: id, state: s.s, attributes: s.a || {} }; now.set(id, n); out[id] = n; }
        for (const [id, d] of Object.entries(v.c || {})) { const o = now.get(id); if (!o) continue; const a = { ...o.attributes, ...d['+']?.a }; for (const g of d['-']?.a || []) delete a[g]; const n = { entity_id: id, state: d['+']?.s ?? o.state, attributes: a }; now.set(id, n); out[id] = n; }
        for (const id of v.r || []) { now.delete(id); out[id] = null; }
        clearTimeout(guard); ready = true; tries = 0; tell(out);
      }
    }
  };
}
