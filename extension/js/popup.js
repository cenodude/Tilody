// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
import { load } from './store.js';
import { h, safeUrl, shortTitle } from './util.js';
import { fromDataUrl } from './images.js';
import { mountEditor } from './editor.js';
import { t, lang } from './i18n.js';

// Runs in the open page: reads the icon links and fetches the files with that page's rights.
async function readPage() {
  const urls = [], push = (u, b) => { try { const x = new URL(u, b || document.baseURI).href; if (!urls.includes(x)) urls.push(x); } catch {} };
  const links = [...document.querySelectorAll('link[rel][href]')];
  links.filter(l => /(^|\s)(icon|apple-touch-icon|apple-touch-icon-precomposed)(\s|$)/i.test(l.rel)).forEach(l => push(l.href));
  const mf = links.find(l => /(^|\s)manifest(\s|$)/i.test(l.rel));
  const wait = () => AbortSignal.timeout(3000);
  if (mf) try { const j = await (await fetch(mf.href, { signal: wait() })).json(); (j.icons || []).filter(i => !/monochrome/.test(i.purpose || '')).forEach(i => push(i.src, mf.href)); } catch {}
  ['/apple-touch-icon.png', '/favicon.svg', '/favicon.ico'].forEach(p => push(p, location.origin));
  const icons = await Promise.all(urls.slice(0, 14).map(async u => {
    try {
      const r = await fetch(u, { signal: wait() }); if (!r.ok) return null;
      const b = await r.blob(); if (b.size > 2e6 || /html/.test(b.type)) return null;
      return await new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result.replace(/^data:[^;,]*/, b.type.startsWith('image/') ? '$&' : 'data:image/x-icon')); f.readAsDataURL(b); });
    } catch { return null; }
  }));
  return { title: document.title, icons: icons.filter(Boolean) };
}

await load();
document.documentElement.lang = lang();
const host = document.getElementById('host');
const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const url = safeUrl(tab?.url);
if (!url || !/^https?:/.test(url)) host.append(h('p', { class: 'status' }, t('cantAdd')));
else {
  let info = { title: tab.title, icons: [] };
  try { info = (await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: readPage }))[0].result || info; } catch {}
  const extra = info.icons.flatMap(d => { try { return [fromDataUrl(d)]; } catch { return []; } });
  const title = shortTitle(info.title || tab.title, url).slice(0, 60);
  mountEditor(host, { url, title, extra, popup: true, onCancel: () => window.close(), onDone: d => {
    host.replaceChildren(h('p', { class: 'status done' }, t('added', { n: d.title }))); setTimeout(() => window.close(), 900);
  } });
}
