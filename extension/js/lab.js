// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Home lab: connections to the user's own services. Addresses and keys stay in this browser: never synced, never exported.
import { S, setKey } from './store.js';
import { isLocalHost, originPattern, hasOrigins, pool, uid } from './util.js';
import { lang, t } from './i18n.js';

export const cfg = () => ({ links: [], solar: null, ...S.lab });
export const linkOf = type => cfg().links.filter(l => l.type === type);
export const saveLab = p => setKey('lab', { ...cfg(), ...p });
class LabError extends Error { constructor(code) { super(code); this.code = code; } }
const base = l => l.url.replace(/\/+$/, '');

async function ask(l, path, { headers = {}, method = 'GET', body, text, blob } = {}) {
  let r;
  try { r = await fetch(base(l) + path, { method, headers: { ...headers, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body), credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(9000) }); }
  catch { throw new LabError('unreachable'); }
  if (r.status === 401 || r.status === 403) throw new LabError('key');
  if (!r.ok) throw new LabError(r.status === 404 ? 'address' : 'unreachable');
  if (text) return r.text(); if (blob) { const b = await r.blob(); if (!b.type.startsWith('image/')) throw new LabError('address'); return b; }
  try { return await r.json(); } catch { throw new LabError('address'); }
}
const num = (n, d = 1) => new Intl.NumberFormat(lang(), { maximumFractionDigits: d }).format(n);
export const speed = b => b >= 1e6 ? num(b / 1e6) + ' MB/s' : Math.round(b / 1e3) + ' kB/s';
const arr = l => ({ headers: { 'X-Api-Key': l.key } });
const esc = encodeURIComponent;

// check() proves the address and key; badge() returns the text on the icon, or '' when there is nothing to show.
export const TYPES = {
  homeassistant: { name: 'Home Assistant', match: /home\s*assistant|hass(io)?\b/i, check: l => ask(l, '/api/', { headers: ha(l) }).then(j => { if (!j.message) throw new LabError('address'); }) },
  tautulli: { name: 'Tautulli', match: /tautulli/i, check: l => activity(l), badge: async l => { const a = await activity(l), n = +a.stream_count || 0; return { text: n ? '▶ ' + n : '', title: (a.sessions || []).map(x => `${x.friendly_name || ''}: ${x.full_title || x.title || ''}`).join('\n') }; } },
  sabnzbd: { name: 'SABnzbd', match: /sabnzbd/i, check: l => sab(l), badge: async l => { const q = await sab(l), k = parseFloat(q.kbpersec) || 0, n = +q.noofslots || 0; return { text: k > 1 ? speed(k * 1024) : n ? String(n) : '', title: n ? `${n} · ${q.timeleft || ''}` : '' }; } },
  qbittorrent: { name: 'qBittorrent', match: /q\s*bittorrent/i, check: l => ask(l, '/api/v2/transfer/info', bearer(l)), badge: async l => { const t = await ask(l, '/api/v2/transfer/info', bearer(l)), s = t.dl_info_speed || 0; return { text: s > 1000 ? speed(s) : '', title: '' }; } },
  seerr: { name: 'Seerr', match: /\b(jelly|over)?seerr\b/i, check: l => ask(l, '/api/v1/request/count', arr(l)), badge: async l => { const n = (await ask(l, '/api/v1/request/count', arr(l))).pending || 0; return { text: n ? String(n) : '', title: '' }; } },
  sonarr: { name: 'Sonarr', match: /sonarr/i, many: true, check: l => ask(l, '/api/v3/system/status', arr(l)), badge: queue },
  radarr: { name: 'Radarr', match: /radarr/i, many: true, check: l => ask(l, '/api/v3/system/status', arr(l)), badge: queue },
  uptimekuma: { name: 'Uptime Kuma', match: /uptime[\s-]*kuma/i, check: l => kuma(l) },
};
export const ha = l => ({ Authorization: 'Bearer ' + l.key });
const bearer = l => ({ headers: { Authorization: 'Bearer ' + l.key } });
async function activity(l) { const j = await ask(l, `/api/v2?apikey=${esc(l.key)}&cmd=get_activity`); if (j.response?.result !== 'success') throw new LabError('key'); return j.response.data; }
async function sab(l, n = 1) { const j = await ask(l, `/api?mode=queue&limit=${n}&output=json&apikey=${esc(l.key)}`); if (!j.queue) throw new LabError('key'); return j.queue; }
async function queue(l) { const n = (await ask(l, '/api/v3/queue/status', arr(l))).totalCount || 0; return { text: n ? '↓ ' + n : '', title: '' }; }

// ---------- What is it doing right now? ----------
const left = s => { if (!(s > 0) || s > 8e5) return ''; const u = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); return u ? `${u}:${String(m).padStart(2, '0')} ${t('hourShort')}` : `${Math.max(1, m)} min`; };
const clockLeft = v => { const p = String(v || '').split(':').map(Number); return p.some(Number.isNaN) ? '' : left(p.reduce((a, b) => a * 60 + b, 0)); }; // 0:12:30
const names = new Map(); // film and series titles of Seerr requests
async function titled(l, m) { const k = m.mediaType + m.tmdbId; if (!names.has(k)) { const j = await ask(l, `/api/v1/${m.mediaType === 'tv' ? 'tv' : 'movie'}/${+m.tmdbId}`, arr(l)); names.set(k, j.title || j.name || ''); } return names.get(k); }
async function arrQueue(l) {
  const show = l.type === 'sonarr', j = await ask(l, `/api/v3/queue?page=1&pageSize=6&${show ? 'includeSeries=true&includeEpisode=true' : 'includeMovie=true'}`, arr(l)), two = n => String(n).padStart(2, '0'), n = j.totalRecords || 0;
  return { big: n ? '↓ ' + n : '', sub: n ? t('inQueue', { n }) : '', none: t('nothingQueued'), rows: (j.records || []).map(r => ({ title: show && r.series ? `${r.series.title} S${two(r.episode?.seasonNumber ?? r.seasonNumber ?? 0)}E${two(r.episode?.episodeNumber ?? 0)}` : r.movie?.title || r.title || '?', sub: r.trackedDownloadStatus === 'warning' ? t('needsLook') : clockLeft(r.timeleft), pct: r.size ? 100 - 100 * (r.sizeleft || 0) / r.size : 0 })) };
}
const DETAIL = {
  async sabnzbd(l, again) {
    const q = await sab(l, 6), k = parseFloat(q.kbpersec) || 0, n = +q.noofslots || 0, off = q.paused === true, go = async mode => { await ask(l, `/api?mode=${mode}&output=json&apikey=${esc(l.key)}`); setTimeout(again, 500); };
    return { big: off ? t('paused') : k > 1 ? speed(k * 1024) : '', sub: n ? [t('inQueue', { n }), clockLeft(q.timeleft), q.sizeleft].filter(Boolean).join(' · ') : '', none: t('nothingLoading'), rows: (q.slots || []).map(s => ({ title: s.filename || '?', sub: clockLeft(s.timeleft) || (s.sizeleft ?? ''), pct: +s.percentage || 0 })), actions: [off ? { k: 'go', icon: 'play', label: t('resume'), run: () => go('resume') } : { k: 'go', icon: 'pause', label: t('pause'), run: () => go('pause') }] };
  },
  async qbittorrent(l) {
    const [s, list] = await Promise.all([ask(l, '/api/v2/transfer/info', bearer(l)), ask(l, '/api/v2/torrents/info?filter=downloading&sort=dlspeed&reverse=true&limit=6', bearer(l))]), k = s.dl_info_speed || 0;
    return { big: k > 1000 ? speed(k) : '', sub: list.length ? t('inQueue', { n: list.length }) : '', none: t('nothingLoading'), rows: list.map(x => ({ title: x.name || '?', sub: [x.dlspeed > 1000 && speed(x.dlspeed), left(x.eta)].filter(Boolean).join(' · '), pct: 100 * (x.progress || 0) })) };
  },
  async tautulli(l) { const a = await activity(l), n = +a.stream_count || 0; return { big: n ? '▶ ' + n : '', sub: n ? t('watching', { n }) : '', none: t('nobody'), rows: (a.sessions || []).map(x => ({ title: x.full_title || x.title || '?', sub: [x.friendly_name, x.state === 'paused' && t('paused'), x.player].filter(Boolean).join(' · '), pct: +x.progress_percent || 0 })) }; },
  async seerr(l, again) {
    const j = await ask(l, '/api/v1/request?filter=pending&take=6&skip=0&sort=added', arr(l)), n = j.pageInfo?.results ?? (j.results || []).length, act = (id, what) => async () => { try { await ask(l, `/api/v1/request/${+id}/${what}`, { ...arr(l), method: 'POST' }); } finally { again?.(); } };
    const rows = await Promise.all((j.results || []).map(async r => { let title = ''; try { title = await titled(l, { mediaType: r.type || r.media?.mediaType, tmdbId: r.media?.tmdbId }); } catch {} return { title: title || '?', sub: r.requestedBy?.displayName || '', actions: [{ k: 'y' + r.id, icon: 'check', label: t('approve'), run: act(r.id, 'approve'), cls: 'yes' }, { k: 'n' + r.id, icon: 'close', label: t('decline'), run: act(r.id, 'decline') }] }; }));
    return { big: n ? String(n) : '', sub: n ? t('waiting', { n }) : '', none: t('noRequests'), rows };
  },
  sonarr: arrQueue, radarr: arrQueue,
};
// The connection that belongs to a shortcut, if it has something live to show.
export function serviceOf(it) {
  if (!S.settings.lab || it?.type !== 'link') return null;
  return cfg().links.find(x => DETAIL[x.type] && (hostOf(x.url) === hostOf(it.url) || (it.away && hostOf(x.url) === hostOf(it.away)))) || null;
}
export const details = async (l, again) => { if (!await allowed(l)) throw new LabError('permission'); return DETAIL[l.type](l, again); };
const liveNow = new Map();
export const liveOf = l => liveNow.get(l.id);
export const liveSig = l => { const d = liveNow.get(l.id); return d ? [d.error, d.big, d.sub, d.rows?.map(r => [r.title, r.sub, Math.round(r.pct || 0)])] : 0; };
export async function refreshLive(l, done) { try { liveNow.set(l.id, await details(l, () => refreshLive(l, done))); } catch (e) { liveNow.set(l.id, { error: e.code || 'unreachable', rows: [] }); } done(); }

// Uptime Kuma: reads the metrics page and matches monitors to shortcuts by address, then by name.
let watch = null;
const small = s => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function parseMetrics(text) {
  const out = [];
  for (const m of text.matchAll(/^monitor_status\{(.*)\}\s+(\d+)/gm)) {
    const f = Object.fromEntries([...m[1].matchAll(/(\w+)="((?:[^"\\]|\\.)*)"/g)].map(x => [x[1], x[2]])), code = +m[2];
    let host = ''; try { host = new URL(f.monitor_url).host; } catch { if (f.monitor_hostname && f.monitor_hostname !== 'null') host = f.monitor_hostname + (f.monitor_port && f.monitor_port !== 'null' ? ':' + f.monitor_port : ''); }
    out.push({ name: small(f.monitor_name), host, up: code === 1 ? true : code === 0 ? false : undefined });
  }
  return out;
}
async function kuma(l) { const t = await ask(l, '/metrics', { headers: { Authorization: 'Basic ' + btoa(':' + l.key) }, text: true }); const p = parseMetrics(t); if (!p.length && !/monitor_/.test(t)) throw new LabError('address'); return p; }
export function watched(it) {
  if (!watch) return undefined;
  const hosts = [it.url, it.away].map(u => { try { return new URL(u).host; } catch { return null; } });
  return (watch.find(w => w.host && hosts.includes(w.host)) || watch.find(w => w.name && w.name === small(it.title)))?.up;
}

// ---------- Badges ----------
const badges = new Map(); export const errors = new Map();
const hostOf = u => { try { return new URL(u).host; } catch { return ''; } };
export function badgeOf(it) {
  if (!S.settings.lab || it.type !== 'link') return null;
  const l = cfg().links.find(x => TYPES[x.type]?.badge && (hostOf(x.url) === hostOf(it.url) || (it.away && hostOf(x.url) === hostOf(it.away))));
  return l ? badges.get(l.id) || null : null;
}
export const allowed = l => hasOrigins([originPattern(l.url)]);
let busy = false, at = 0;
export async function pollLab(force, done) {
  if (!S.settings.lab || document.hidden || busy || (!force && Date.now() - at < 12000)) return;
  busy = true; at = Date.now(); const big = new Set(S.items.filter(i => !i.deletedAt && !i.parentId && i.size && i.type === 'link').map(i => serviceOf(i)?.id));
  try {
    await pool(cfg().links.filter(l => TYPES[l.type]?.badge || l.type === 'uptimekuma'), 6, async l => {
      try {
        if (!await allowed(l)) throw new LabError('permission');
        if (l.type === 'uptimekuma') watch = await kuma(l); else badges.set(l.id, await TYPES[l.type].badge(l));
        if (big.has(l.id)) await refreshLive(l, () => done?.());
        errors.delete(l.id);
      } catch (e) { badges.delete(l.id); if (l.type === 'uptimekuma') watch = null; errors.set(l.id, e.code || 'unreachable'); }
    });
  } finally { busy = false; }
  done?.();
}

// ---------- Connecting ----------
// Plain http is fine inside the home network, but would expose the key on the internet.
export function badUrl(u) { try { const x = new URL(u); return !/^https?:$/.test(x.protocol) ? 'address' : x.protocol === 'http:' && !isLocalHost(x.hostname) ? 'insecure' : null; } catch { return 'address'; } }
export async function connect(l) { // call directly from a click: the permission question comes first
  if (!await chrome.permissions.request({ origins: [originPattern(l.url)] }).catch(() => false)) return 'permission';
  try { await TYPES[l.type].check(l); } catch (e) { return e.code || 'unreachable'; }
  const id = l.id || uid(), { links } = cfg();
  await saveLab({ links: [...links.filter(x => x.id !== id && (TYPES[l.type].many || x.type !== l.type)), { id, type: l.type, url: base(l), key: l.key }] });
  return null;
}
export async function disconnect(id) { badges.delete(id); errors.delete(id); const c = cfg(), gone = c.links.find(l => l.id === id); if (gone?.type === 'uptimekuma') watch = null; await saveLab({ links: c.links.filter(l => l.id !== id), ...(gone?.type === 'homeassistant' && { solar: null }) }); }
// Finds services among the shortcuts, so the address is already filled in.
export function suggest() {
  const have = new Set(cfg().links.map(l => l.type + hostOf(l.url))), out = [];
  for (const it of S.items.filter(i => i.type === 'link' && !i.deletedAt)) for (const [type, t] of Object.entries(TYPES)) {
    if (!t.match.test(it.title)) continue;
    let u; try { const x = new URL(it.url); u = x.origin; } catch { continue; }
    if (!have.has(type + hostOf(u)) && (t.many || !cfg().links.some(l => l.type === type))) { have.add(type + hostOf(u)); out.push({ type, url: u, title: it.title }); }
  }
  return out;
}

// ---------- Upcoming (Sonarr and Radarr) ----------
let soon = { at: 0, list: [] };
export async function upcoming() {
  if (Date.now() - soon.at < 6e5) return soon.list;
  const day = d => d.toISOString().slice(0, 10), from = new Date(), to = new Date(Date.now() + 14 * 864e5), seen = new Set(), list = []; let ok = 0, tried = 0;
  await pool([...linkOf('sonarr'), ...linkOf('radarr')], 4, async l => {
    tried++;
    try {
      if (!await allowed(l)) return;
      const q = `/api/v3/calendar?start=${day(from)}&end=${day(to)}`, rows = await ask(l, q + (l.type === 'sonarr' ? '&includeSeries=true' : ''), arr(l)); ok++;
      for (const x of rows) {
        const two = n => String(n).padStart(2, '0'), show = l.type === 'sonarr';
        const when = show ? x.airDateUtc : [x.digitalRelease, x.physicalRelease, x.inCinemas].filter(d => d && d >= day(from) && d < day(to) + 'T99').sort()[0];
        if (!when) continue;
        const e = { when: +new Date(when), title: show ? x.series?.title || '' : x.title || '', sub: show ? `S${two(x.seasonNumber)}E${two(x.episodeNumber)} ${x.title || ''}`.trim() : '', movie: !show, have: !!x.hasFile, timed: show, art: show ? x.seriesId ?? x.series?.id : x.id, l }, k = e.title + e.sub;
        if (seen.has(k)) { const o = list.find(y => y.title + y.sub === k); if (o) o.have ||= e.have; continue; } // same item in the 1080p and 4K instance
        seen.add(k); list.push(e);
      }
    } catch {}
  });
  if (tried && !ok) return null;
  soon = { at: Date.now(), list: list.sort((a, b) => a.when - b.when) };
  return soon.list;
}
export const askLab = ask;

// ---------- Posters ----------
// Lists for the poster wall: what is coming, what was asked for, what is playing. load() fetches the picture from the user's own service.
const walls = new Map(), AGE = { soon: 6e5, asks: 6e4, now: 15e3 };
const poster = (l, path, opt) => () => ask(l, path, { ...opt, blob: true });
const MAKE = {
  async soon() { return (await upcoming() || []).slice(0, 12).map(x => ({ key: `${x.l.type}:${x.l.id}:${x.art}`, title: x.title, when: x.when, timed: x.timed, have: x.have, load: poster(x.l, `/api/v3/mediacover/${+x.art}/poster-250.jpg`, arr(x.l)) })); },
  async asks() {
    const l = linkOf('seerr')[0]; if (!l || !await allowed(l)) return [];
    const j = await ask(l, '/api/v1/request?take=10&skip=0&sort=added', arr(l));
    return (await Promise.all((j.results || []).map(async q => { try { const tv = (q.type || q.media?.mediaType) === 'tv', m = await ask(l, `/api/v1/${tv ? 'tv' : 'movie'}/${+q.media?.tmdbId}`, arr(l)), p = /^\/[\w.-]+$/.test(m.posterPath || '') ? m.posterPath : null; return { key: 'seerr:' + (p || q.id), title: m.title || m.name || '?', by: q.requestedBy?.displayName || '', wait: q.status === 1, load: async () => { if (!p) throw 0; for (const at of ['/imageproxy/tmdb/t/p/', '/imageproxy/t/p/']) try { return await poster(l, `${at}w300_and_h450_face${p}`, arr(l))(); } catch {} throw 0; } }; } catch { return null; } }))).filter(Boolean);
  },
  async now() {
    const l = linkOf('tautulli')[0]; if (!l || !await allowed(l)) return [];
    return ((await activity(l)).sessions || []).map(x => { const img = x.grandparent_thumb || x.thumb || ''; return { key: 'plex:' + img, title: x.grandparent_title || x.title || '?', by: x.friendly_name || '', pct: +x.progress_percent || 0, load: poster(l, `/api/v2?apikey=${esc(l.key)}&cmd=pms_image_proxy&img=${esc(img)}&width=300&height=450&fallback=poster`) }; });
  },
};
export const canWall = () => ({ soon: linkOf('sonarr').length + linkOf('radarr').length > 0, asks: linkOf('seerr').length > 0, now: linkOf('tautulli').length > 0 });
export const wallOf = src => walls.get(src)?.list;
export async function pollWalls(done) {
  const want = new Set(S.items.filter(i => i.type === 'wall' && !i.deletedAt).map(i => i.opt?.src || 'soon')); if (S.settings.artBg && canWall().now) want.add('now');
  for (const src of want) { const w = walls.get(src) || { at: 0 }; if (Date.now() - w.at < AGE[src]) continue; w.at = Date.now(); walls.set(src, w); MAKE[src]().then(list => { const s = JSON.stringify(list); if (s !== w.sig) { w.sig = s; w.list = list; done(); } }).catch(() => { if (!w.list) { w.list = []; done(); } }); }
}
