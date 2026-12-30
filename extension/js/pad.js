// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Side panel with tasks and notes.
import { S, mutateList } from './store.js';
import { h, svg, uid, debounce } from './util.js';
import { t, lang } from './i18n.js';
import { dialog, toast } from './ui.js';

let panel = null, tab = 'tasks', openNote = null;
const put = (el, ...kids) => el.append(...kids.flat(9).filter(x => x != null && x !== false));
const alive = k => S[k].filter(i => !i.deletedAt);
export const openTasks = () => alive('todos').filter(i => !i.done).length;
const patch = (key, id, p) => mutateList(key, l => { const i = l.find(x => x.id === id); if (i) Object.assign(i, p, { updatedAt: Date.now() }); });
async function drop(key, id) { await patch(key, id, { deletedAt: Date.now() }); toast(t('deletedOne'), t('undo'), () => patch(key, id, { deletedAt: null })); }

export function openPad() {
  if (panel) return;
  panel = dialog(t('pad'), h('div', { class: 'pane' }), { cls: 'panel', onClose: () => { panel = null; openNote = null; } });
  draw();
}
export const refreshPad = keys => { if (panel && (keys.includes('todos') || (keys.includes('notes') && !openNote))) draw(); };

function tasks(pane) {
  const list = alive('todos').sort((a, b) => a.order - b.order), todo = list.filter(i => !i.done), done = list.filter(i => i.done).sort((a, b) => b.updatedAt - a.updatedAt);
  const inp = h('input', { type: 'text', placeholder: t('addTask'), 'aria-label': t('addTask'), maxLength: 500 });
  const row = i => {
    const text = h('input', { type: 'text', value: i.text, 'aria-label': t('tasks'), maxLength: 500, onchange: e => { const v = e.target.value.trim(); if (v) patch('todos', i.id, { text: v }); else drop('todos', i.id); } });
    return h('div', { class: 'task' + (i.done ? ' done' : '') }, h('input', { type: 'checkbox', checked: i.done, 'aria-label': i.text, onchange: e => patch('todos', i.id, { done: e.target.checked }) }), text, h('button', { type: 'button', class: 'iconbtn', 'aria-label': t('del'), onclick: () => drop('todos', i.id) }, svg('close')));
  };
  put(pane, h('form', { class: 'addline', onsubmit: async e => {
    e.preventDefault(); const v = inp.value.trim(); if (!v) return;
    inp.value = '';
    await mutateList('todos', l => { l.push({ id: uid(), text: v, done: false, order: Math.min(0, ...l.map(x => x.order)) - 1, updatedAt: Date.now(), deletedAt: null }); });
  } }, inp, h('button', { class: 'btn main', 'aria-label': t('addShort') }, svg('plus'))),
  todo.length ? todo.map(row) : h('p', { class: 'status' }, t('noTasks')),
  done.length > 0 && h('div', { class: 'line' }, h('strong', { class: 'sub' }, `${t('doneTasks')} (${done.length})`), h('button', { type: 'button', class: 'btn tiny', onclick: () => mutateList('todos', l => { l.forEach(x => { if (x.done && !x.deletedAt) { x.deletedAt = x.updatedAt = Date.now(); } }); }) }, t('clearDone'))),
  done.map(row));
}
function notes(pane) {
  const n = openNote && alive('notes').find(i => i.id === openNote);
  if (n) {
    const save = v => patch('notes', n.id, { text: v }), slow = debounce(save, 400);
    const area = h('textarea', { value: n.text, placeholder: t('writeHere'), 'aria-label': t('notes'), oninput: e => slow(e.target.value), onblur: e => save(e.target.value) });
    put(pane, h('div', { class: 'line' }, h('button', { type: 'button', class: 'btn tiny', onclick: async () => { const v = area.value; openNote = null; if (!v.trim()) await patch('notes', n.id, { deletedAt: Date.now() }); else await save(v); draw(); } }, svg('back'), t('back')),
      h('button', { type: 'button', class: 'btn tiny danger', onclick: async () => { openNote = null; await drop('notes', n.id); draw(); } }, t('del'))), area);
    setTimeout(() => area.focus()); return;
  }
  const list = alive('notes').sort((a, b) => b.updatedAt - a.updatedAt);
  put(pane, h('button', { type: 'button', class: 'btn main wide', onclick: async () => {
    const id = uid(); await mutateList('notes', l => { l.push({ id, text: '', order: 0, updatedAt: Date.now(), deletedAt: null }); }); openNote = id; draw();
  } }, svg('plus'), t('newNote')),
  h('div', {}, list.length ? list.map(i => { const [a, ...b] = i.text.trim().split('\n'); return h('button', { type: 'button', class: 'notecard', onclick: () => { openNote = i.id; draw(); } }, h('strong', {}, a || t('emptyNote')), h('span', {}, b.join(' ').slice(0, 120)), h('small', {}, new Intl.DateTimeFormat(lang(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(i.updatedAt))); }) : h('p', { class: 'status' }, t('noNotes'))));
}
function draw() {
  if (!panel) return;
  const pane = panel.querySelector('.pane'), old = pane.querySelector('.addline input'), kept = old?.value, had = old && document.activeElement === old, top = pane.scrollTop; pane.replaceChildren();
  put(pane, h('div', { class: 'tabs', role: 'tablist' }, ['tasks', 'notes'].map(k => h('button', { type: 'button', role: 'tab', 'aria-selected': String(tab === k), onclick: () => { tab = k; openNote = null; draw(); } }, t(k)))));
  (tab === 'tasks' ? tasks : notes)(pane);
  const now = pane.querySelector('.addline input'); if (now && kept) now.value = kept; if (now && had) now.focus();
  pane.scrollTop = top;
}
