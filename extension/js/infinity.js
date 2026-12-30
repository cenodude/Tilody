// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Reads a local backup of Infinity New Tab (version "v2").
import { safeUrl, toHex, letterIcon } from './util.js';

export function parseInfinity(json) {
  const pages = json?.data?.site?.sites;
  if (json?.version !== 'v2' || !Array.isArray(pages) || !pages.every(Array.isArray)) return null;
  const items = [], skipped = [], now = Date.now();
  let links = 0, folders = 0, order = 0;
  const str = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';

  const link = (x, parentId, ord) => {
    const url = safeUrl(x?.target), name = str(x?.name, 200);
    if (!url || !x.id) { skipped.push(name || str(x?.target, 80) || '?'); return false; }
    const base = letterIcon(name), color = toHex(x.bgColor), text = [...str(x.bgText, 20)].slice(0, 4).join('');
    const remote = x.bgType === 'image' && /^https:\/\/([\w-]+\.)*infinitynewtab\.com\//.test(x.bgImage || '') ? x.bgImage : null;
    const icon = { kind: 'letter', text: remote ? base.text : text || base.text, background: remote ? base.background : color || base.background };
    if (remote) icon.remote = remote;
    items.push({ id: 'infinity:' + x.id, type: 'link', title: name || url, url, icon, parentId, order: ord, updatedAt: now, deletedAt: null });
    links++; return true;
  };
  for (const page of pages) for (const x of page) {
    if (Array.isArray(x?.children)) {
      const id = 'infinity:' + (x.id || x.uuid); let n = 0;
      items.push({ id, type: 'folder', title: str(x.name, 200) || 'Map', parentId: null, order: order++, updatedAt: now, deletedAt: null });
      folders++;
      for (const c of x.children) if (link(c, id, n)) n++;
    } else if (link(x, null, order)) order++;
  }

  const st = json.data.setting?.setting || {}, settings = {};
  if (Number.isFinite(st.layout?.col)) settings.columns = st.layout.col;
  if (Number.isFinite(st.layout?.row)) settings.rows = st.layout.row;
  if (typeof st.icon?.isHideIconName === 'boolean') settings.showNames = !st.icon.isHideIconName;

  const wp = json.data.wallpaper;
  const photo = /^https:\/\/([\w-]+\.)*infinitynewtab\.com\//.test(wp?.rawUrl || '') ? { url: wp.rawUrl, blur: Number.isFinite(wp.blur) ? wp.blur : 0 } : null;
  return { items, links, folders, pages: pages.length, images: items.filter(i => i.icon?.remote).length, skipped, settings, photo };
}
