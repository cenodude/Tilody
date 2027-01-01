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
  crosswatch: { name: 'CrossWatch', match: /cross\s*watch/i, check: cwCheck, badge: async l => { const p = await cwPlaying(l); return { text: p.length ? '▶ ' + p.length : '', title: p.map(x => `${x.by ? x.by + ': ' : ''}${x.title}`).join('\n') }; } },
  tautulli: { name: 'Tautulli', match: /tautulli/i, check: l => activity(l), badge: async l => { const a = await activity(l), n = +a.stream_count || 0; return { text: n ? '▶ ' + n : '', title: (a.sessions || []).map(x => `${x.friendly_name || ''}: ${x.full_title || x.title || ''}`).join('\n') }; } },
  sabnzbd: { name: 'SABnzbd', match: /sabnzbd/i, check: l => sab(l), badge: async l => { const q = await sab(l), k = parseFloat(q.kbpersec) || 0, n = +q.noofslots || 0; return { text: k > 1 ? speed(k * 1024) : n ? String(n) : '', title: n ? `${n} · ${q.timeleft || ''}` : '' }; } },
  qbittorrent: { name: 'qBittorrent', match: /q\s*bittorrent/i, check: l => ask(l, '/api/v2/transfer/info', bearer(l)), badge: async l => { const t = await ask(l, '/api/v2/transfer/info', bearer(l)), s = t.dl_info_speed || 0; return { text: s > 1000 ? speed(s) : '', title: '' }; } },
  seerr: { name: 'Seerr', match: /\b(jelly|over)?seerr\b/i, check: l => ask(l, '/api/v1/request/count', arr(l)), badge: async l => { const n = (await ask(l, '/api/v1/request/count', arr(l))).pending || 0; return { text: n ? String(n) : '', title: '' }; } },
  sonarr: { name: 'Sonarr', match: /sonarr/i, many: true, check: l => ask(l, '/api/v3/system/status', arr(l)), badge: queue },
  radarr: { name: 'Radarr', match: /radarr/i, many: true, check: l => ask(l, '/api/v3/system/status', arr(l)), badge: queue },
  uptimekuma: { name: 'Uptime Kuma', match: /uptime[\s-]*kuma/i, check: l => kuma(l) },
};
// CrossWatch: only reads. Meant for a monitor token.
const cwKey = l => ({ headers: { 'X-CW-Token': l.key } });
export let cwAdmin = false; // the last CrossWatch token that was tried may change things there
async function cwCheck(l) {
  const w = await ask(l, '/api/app-auth/tokens/whoami', cwKey(l)); if (!w.ok || !('auth_required' in w)) throw new LabError('address'); cwAdmin = w.user?.is_admin === true;
  try { await ask(l, '/api/watch/currently_watching', cwKey(l)); } catch (e) { throw new LabError(e.code === 'key' ? 'cwtoken' : e.code); } // older versions keep this from a monitor token
}
const pad = n => String(n).padStart(2, '0'), cwEpisode = x => /episode/.test(x.media_type || ''), epOf = x => x.season != null && x.episode != null ? `S${pad(x.season)}E${pad(x.episode)}` : '';
// The poster comes from CrossWatch itself. Episodes use the poster of the show.
function cwArt(l, x) {
  const ep = cwEpisode(x), kind = (x.media_type || x.type) === 'movie' ? 'movie' : 'tv', ids = x.ids || {}, show = x.show_ids || x.provider_metadata?.show_ids || {}, id = ep ? show.tmdb || ids.tmdb_show : x.tmdb || ids.tmdb || ids.tmdb_show;
  const imdb = String((ep && show.imdb) || ids.imdb || ''), tvdb = String((ep && show.tvdb) || ids.tvdb || ''), name = ep ? '' : `&title=${esc(x.title || '')}${+x.year ? '&year=' + +x.year : ''}`;
  const path = +id > 0 ? `/art/tmdb/${kind}/${+id}?size=w342${name}` : /^tt\d+$/.test(imdb) || +tvdb > 0 ? `/art/lookup/${kind}?size=w342${/^tt\d+$/.test(imdb) ? '&imdb=' + imdb : ''}${+tvdb > 0 ? '&tvdb=' + +tvdb : ''}${ep && !show.imdb && !show.tvdb ? '&episode=true' : ''}` : null;
  return { key: `cw:${kind}:${+id > 0 ? +id : imdb || tvdb || small(x.title)}`, load: async () => { if (!path) throw 0; return ask(l, path, { ...cwKey(l), blob: true }); } };
}
async function cwPlaying(l) {
  const j = await ask(l, '/api/watch/currently_watching', cwKey(l)), list = j.streams?.length ? j.streams : j.currently_watching ? [j.currently_watching] : [];
  return list.filter(x => ['playing', 'paused', 'buffering'].includes(x.state)).map(x => { // it also returns titles that were stopped
    const run = x.state === 'playing' && x.duration_ms > 0 && x.updated > 0 ? Math.max(0, (j.ts - x.updated) * 1e5 / x.duration_ms) : 0;
    return { ...cwArt(l, x), title: x.title || '?', by: x.account || '', ep: epOf(x), paused: x.state === 'paused', pct: Math.min(100, Math.max(0, (+x.progress || 0) + run)) };
  });
}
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
  async crosswatch(l) { const p = await cwPlaying(l), n = p.length; return { big: n ? '▶ ' + n : '', sub: n ? t('watching', { n }) : '', none: t('nobody'), rows: p.map(x => ({ title: [x.title, x.ep].filter(Boolean).join(' '), sub: [x.by, x.paused && t('paused')].filter(Boolean).join(' · '), pct: x.pct })) }; },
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
  walls.clear(); cwReset();
  const id = l.id || uid(), { links } = cfg();
  await saveLab({ links: [...links.filter(x => x.id !== id && (TYPES[l.type].many || x.type !== l.type)), { id, type: l.type, url: base(l), key: l.key }] });
  return null;
}
export async function disconnect(id) { walls.clear(); cwReset(); badges.delete(id); errors.delete(id); const c = cfg(), gone = c.links.find(l => l.id === id); if (gone?.type === 'uptimekuma') watch = null; await saveLab({ links: c.links.filter(l => l.id !== id), ...(gone?.type === 'homeassistant' && { solar: null }) }); }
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

// ---------- CrossWatch in texts and rules ----------
// {{ crosswatch("last_sync") }} and friends. Only what an element really uses is fetched.
const cwNow = { up: null, error: null }, cwAt = {}, CW_EVERY = { health: 15e3, watching: 15e3, sync: 6e4, activity: 6e4, services: 3e5 };
const CW_NEED = { last_sync: 'sync', sync_status: 'sync', sync_minutes: 'sync', sync_failed: 'sync', sync_changes: 'sync', connections: 'services', disconnected: 'services', last_watched: 'activity', last_watched_by: 'activity', watching: 'watching' };
export const usesCw = it => /\bcrosswatch\(/.test(JSON.stringify([it.opt?.text, it.opt?.second, it.opt?.rules]) || '');
export function agoText(ms) {
  const m = Math.max(0, Math.round(ms / 6e4)); if (m < 1) return t('justNow'); const f = new Intl.RelativeTimeFormat(lang() === 'en' ? 'en-GB' : 'nl', { style: 'short' });
  return m < 60 ? f.format(-m, 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.round(m / 1440), 'day');
}
const cwLast = () => cwNow.runs?.filter(r => r.at)[0], cwBad = () => (cwNow.runs || []).filter(r => r.status === 'failed'), cwOff = () => (cwNow.services || []).filter(s => !s.ok);
export function cwValue(k) {
  if (k === 'online') return cwNow.up !== false; // not known yet is not a reason for an alarm
  if (k === 'state') return cwNow.up == null ? '…' : t(cwNow.up ? 'cwUp' : 'cwDown');
  const group = CW_NEED[k]; if (!group) return '?'; if (!({ sync: cwNow.runs, services: cwNow.services, activity: cwNow.activity, watching: cwNow.watching != null })[group]) return ['sync_failed', 'disconnected', 'watching', 'sync_changes', 'sync_minutes'].includes(k) ? 0 : cwNow.up === false || cwNow.error ? '–' : '…';
  const r = cwLast();
  switch (k) {
    case 'last_sync': return r ? agoText(Date.now() - r.at) : t('cwNever'); case 'sync_minutes': return r ? Math.round((Date.now() - r.at) / 6e4) : 0; case 'sync_changes': return r ? r.changes : 0;
    case 'sync_status': return !r ? t('cwNever') : t(cwBad().length ? 'cwFailed' : 'cwOk'); case 'sync_failed': return cwBad().length;
    case 'connections': { const off = cwOff(); return !cwNow.services.length ? '–' : !off.length ? t('cwAll') : off.length > 2 ? t('cwOffN', { n: off.length }) : t('cwOff', { n: off.map(s => s.name).join(', ') }); } case 'disconnected': return cwOff().length;
    case 'last_watched': return cwNow.seen ? [cwNow.seen.title, epOf(cwNow.seen)].filter(Boolean).join(' ') : '–'; case 'last_watched_by': return cwNow.seen?.account || '';
    default: return cwNow.watching;
  }
}
const CW_NAME = { TMDB: 'TMDb', MYANIMELIST: 'MyAnimeList', ANILIST: 'AniList', MDBLIST: 'MDBList', CROSSWATCH: 'CW Tracker', SIMKL: 'SIMKL', PUBLICMETADB: 'PublicMetaDB', FLICKLIST: 'FlickList', WETRAKR: 'WeTrakr', PUNCHPLAY: 'PunchPlay', BINGEBASE: 'BingeBase', MOVIEPARADISE: 'Movie Paradise' }, cwName = p => CW_NAME[p] || (p || '?')[0] + String(p || '').slice(1).toLowerCase();
const CW_GET = {
  async watching(l) { cwNow.watching = (await cwPlaying(l)).length; },
  async sync(l) {
    const [pairs, last] = await Promise.all([ask(l, '/api/pairs', cwKey(l)), ask(l, '/api/pairs/last-runs', cwKey(l))]);
    cwNow.runs = (Array.isArray(pairs) ? pairs : []).filter(p => p.enabled !== false).map(p => { const r = last.pairs?.[p.id] || {}; return { name: `${cwName(p.source)} ${/^two/.test(p.mode || '') ? '↔' : '→'} ${cwName(p.target)}`, at: r.finished_at ? r.finished_at * 1000 : 0, status: r.status || '', changes: (r.added || 0) + (r.removed || 0) + (r.updated || 0) }; }).sort((a, b) => b.at - a.at);
  },
  async activity(l) { cwNow.seen = (await ask(l, '/api/activity/recent?limit=1', cwKey(l))).items?.[0] || null; cwNow.activity = true; },
  async services(l) { cwNow.services = Object.entries((await ask(l, '/api/status', cwKey(l))).providers || {}).filter(([, p]) => Object.values(p.instances || {}).some(i => i.configured && i.probed !== false)).map(([k, p]) => ({ name: cwName(k), ok: p.connected === true })); },
};
let cwBusy = false;
async function cwFetch(l, want, force) {
  const due = g => force || Date.now() - (cwAt[g] || 0) >= CW_EVERY[g];
  if (due('health')) {
    cwAt.health = Date.now();
    try { if (!await allowed(l)) throw new LabError('permission'); cwNow.up = (await ask(l, '/api/health')).ok === true; cwNow.error = null; } catch (e) { cwNow.up = false; cwNow.error = e.code || 'unreachable'; }
  }
  if (cwNow.up) await Promise.all([...want].filter(due).map(async g => { cwAt[g] = Date.now(); try { await CW_GET[g](l); } catch (e) { cwNow.error = e.code || 'unreachable'; if (e.code === 'unreachable') cwAt[g] = Date.now() - CW_EVERY[g] + 15e3; } }));
}
export async function pollCw(done) {
  const l = S.settings.lab && linkOf('crosswatch')[0], use = l ? S.items.filter(i => i.opt && !i.deletedAt && usesCw(i)) : []; if (!use.length || cwBusy) return;
  const keys = [...new Set(JSON.stringify(use.map(i => i.opt)).match(/crosswatch\(\\?["']\w+/g)?.map(x => x.match(/\w+$/)[0]) || [])], sig = () => JSON.stringify(['state', ...keys].map(cwValue)), was = cwNow.sig;
  cwBusy = true; try { await cwFetch(l, new Set(keys.map(k => CW_NEED[k]).filter(Boolean))); } finally { cwBusy = false; }
  cwNow.sig = sig(); if (cwNow.sig !== was) done();
}
// The window behind a CrossWatch pill: running or not, every sync, what is not connected and what was watched last.
export async function cwDetails() {
  const l = linkOf('crosswatch')[0]; if (!l) return { rows: [], none: t('needService', { n: 'CrossWatch' }) };
  await cwFetch(l, new Set(['sync', 'services', 'activity']), !cwAt.sync || Date.now() - cwAt.sync > 1e4); if (!cwNow.up) return { big: t('cwDown'), sub: t('lab_' + (cwNow.error || 'unreachable')), rows: [], url: base(l) + '/' };
  return { big: t('cwUp'), sub: cwNow.error ? t('lab_' + cwNow.error) : cwOff().length ? cwValue('connections') : '', url: base(l) + '/', none: t('cwNever'),
    rows: [...(cwNow.runs || []).slice(0, 6).map(r => ({ title: r.name, sub: r.at ? [agoText(Date.now() - r.at), r.status === 'failed' ? t('cwFailed') : r.changes ? t('cwChanges', { n: r.changes }) : t('cwNoChanges')].join(' · ') : t('cwNever') })), cwNow.seen && { title: cwValue('last_watched'), sub: [t('cwSeen'), cwNow.seen.account].filter(Boolean).join(' · ') }].filter(Boolean) };
}
const cwReset = () => { for (const k in cwNow) delete cwNow[k]; for (const k in cwAt) delete cwAt[k]; cwNow.up = null; cwNow.error = null; };

// ---------- Posters ----------
// Lists for the poster wall: what is coming, what was asked for, what is playing. load() fetches the picture from the user's own service.
const walls = new Map(), AGE = { soon: 6e5, asks: 6e4, now: 15e3, continue: 6e4, watchlist: 3e5 };
const poster = (l, path, opt) => () => ask(l, path, { ...opt, blob: true });
const MAKE = {
  async soon() { return (await upcoming() || []).slice(0, 12).map(x => ({ key: `${x.l.type}:${x.l.id}:${x.art}`, title: x.title, when: x.when, timed: x.timed, have: x.have, load: poster(x.l, `/api/v3/mediacover/${+x.art}/poster-250.jpg`, arr(x.l)) })); },
  async asks() {
    const l = linkOf('seerr')[0]; if (!l || !await allowed(l)) return [];
    const j = await ask(l, '/api/v1/request?take=10&skip=0&sort=added', arr(l));
    return (await Promise.all((j.results || []).map(async q => { try { const tv = (q.type || q.media?.mediaType) === 'tv', m = await ask(l, `/api/v1/${tv ? 'tv' : 'movie'}/${+q.media?.tmdbId}`, arr(l)), p = /^\/[\w.-]+$/.test(m.posterPath || '') ? m.posterPath : null; return { key: 'seerr:' + (p || q.id), title: m.title || m.name || '?', by: q.requestedBy?.displayName || '', wait: q.status === 1, load: async () => { if (!p) throw 0; for (const at of ['/imageproxy/tmdb/t/p/', '/imageproxy/t/p/']) try { return await poster(l, `${at}w300_and_h450_face${p}`, arr(l))(); } catch {} throw 0; } }; } catch { return null; } }))).filter(Boolean);
  },
  async continue() {
    const l = linkOf('crosswatch')[0]; if (!l || !await allowed(l)) return [];
    const j = await ask(l, '/api/playback_progress/items?page_size=12&sort=last_updated', cwKey(l)); if (!j.items?.length && j.loading?.length) return null; // still asking the servers
    return (j.items || []).map(x => ({ ...cwArt(l, x), title: (cwEpisode(x) && x.series_title) || x.title || '?', by: [cwEpisode(x) && epOf(x), left(x.remaining_seconds) && t('timeLeft', { n: left(x.remaining_seconds) })].filter(Boolean).join(' · '), pct: +x.progress_percent || 0 }));
  },
  async watchlist() {
    const l = linkOf('crosswatch')[0]; if (!l || !await allowed(l)) return [];
    return ((await ask(l, '/api/watchlist?limit=15&max_meta=0', cwKey(l))).items || []).map(x => ({ ...cwArt(l, x), title: x.title || '?', by: x.year ? String(x.year) : '' }));
  },
  async now() {
    const w = linkOf('crosswatch')[0], p = w && await allowed(w) ? await cwPlaying(w).catch(e => { if (!linkOf('tautulli').length) throw e; return []; }) : []; if (p.length) return p;
    const l = linkOf('tautulli')[0]; if (!l || !await allowed(l)) return [];
    return ((await activity(l)).sessions || []).map(x => { const img = x.grandparent_thumb || x.thumb || ''; return { key: 'plex:' + img, title: x.grandparent_title || x.title || '?', by: x.friendly_name || '', pct: +x.progress_percent || 0, load: poster(l, `/api/v2?apikey=${esc(l.key)}&cmd=pms_image_proxy&img=${esc(img)}&width=300&height=450&fallback=poster`) }; });
  },
};
export const canWall = () => ({ soon: linkOf('sonarr').length + linkOf('radarr').length > 0, asks: linkOf('seerr').length > 0, now: linkOf('tautulli').length + linkOf('crosswatch').length > 0, continue: linkOf('crosswatch').length > 0, watchlist: linkOf('crosswatch').length > 0 });
export const wallOf = src => walls.get(src)?.list, wallError = src => walls.get(src)?.error;
// Where a click on the posters goes: your own page in CrossWatch.
export const wallLink = src => { const l = ['continue', 'watchlist', 'now'].includes(src) && linkOf('crosswatch')[0]; return l ? base(l) + (src === 'watchlist' ? '/hub#watchlist' : '/hub') : null; };
export async function pollWalls(done) {
  const want = new Set(S.items.filter(i => i.type === 'wall' && !i.deletedAt).map(i => i.opt?.src || 'soon')); if (S.settings.artBg && canWall().now) want.add('now');
  for (const src of want) { const w = walls.get(src) || { at: 0 }; if (Date.now() - w.at < AGE[src]) continue; w.at = Date.now(); walls.set(src, w); MAKE[src]().then(list => { if (!list) { w.at -= AGE[src] - 8000; return; } const s = JSON.stringify(list), was = w.error; w.error = null; if (s !== w.sig || was) { w.sig = s; w.list = list; done(); } }).catch(e => { const was = w.error; w.error = e.code || 'unreachable'; if (!w.list) w.list = []; if (was !== w.error) done(); }); }
}
