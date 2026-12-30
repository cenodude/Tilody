// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
import { addItem, load } from './js/store.js';
import { finish } from './js/timer.js';
import { safeUrl, titleOf, shortTitle, letterIcon } from './js/util.js';

const nl = () => chrome.storage.local.get('settings').then(({ settings: s }) =>
  s?.language === 'nl' || (s?.language === 'auto' && chrome.i18n.getUILanguage().startsWith('nl')));
async function menus() {
  const d = await nl();
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: 'page', contexts: ['page'], title: d ? 'Pagina toevoegen aan Tilody' : 'Add page to Tilody', documentUrlPatterns: ['http://*/*', 'https://*/*'] }, () => void chrome.runtime.lastError);
  chrome.contextMenus.create({ id: 'link', contexts: ['link'], title: d ? 'Link toevoegen aan Tilody' : 'Add link to Tilody', targetUrlPatterns: ['http://*/*', 'https://*/*'] }, () => void chrome.runtime.lastError);
}
chrome.runtime.onInstalled.addListener(menus);
chrome.runtime.onStartup.addListener(menus);
chrome.storage.onChanged.addListener(c => { if (c.settings && c.settings.newValue?.language !== c.settings.oldValue?.language) menus(); });

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  await load();
  const url = safeUrl(info.menuItemId === 'link' ? info.linkUrl : info.pageUrl);
  if (!url) return;
  const title = (info.menuItemId === 'page' && shortTitle(tab?.title, url) || titleOf(url)).slice(0, 200);
  // The icon is looked up as soon as the next new tab opens.
  await addItem({ title, url, icon: { ...letterIcon(title), find: true } });
  await chrome.action.setBadgeBackgroundColor({ color: '#c9412a' });
  await chrome.action.setBadgeText({ text: '✓', tabId: tab?.id });
  setTimeout(() => chrome.action.setBadgeText({ text: '', tabId: tab?.id }).catch(() => {}), 2000);
});

chrome.alarms.onAlarm.addListener(async a => {
  if (a.name !== 'focus') return;
  const was = await finish();
  if (!was || !await chrome.permissions.contains({ permissions: ['notifications'] })) return;
  const d = await nl();
  chrome.notifications.create('focus', { type: 'basic', iconUrl: chrome.runtime.getURL('icons/128.png'), title: 'Tilody',
    message: was === 'focus' ? (d ? 'Focustijd is om. Tijd voor een pauze.' : 'Focus time is up. Take a break.') : (d ? 'De pauze is voorbij.' : 'The break is over.') });
});
