// Copyright (c) 2026-2027 Cenodude (https://github.com/cenodude/Tilody)
// Encrypts the home lab connections before they are written to disk (AES-256-GCM).
// The key is made on this computer and marked as not exportable: code can use it, but never read or copy it.
const NAME = 'vault', open = () => new Promise((ok, no) => { const r = indexedDB.open(NAME, 1); r.onupgradeneeded = () => r.result.createObjectStore('keys'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const run = async (mode, f) => { const db = await open(); try { return await new Promise((ok, no) => { const r = f(db.transaction('keys', mode).objectStore('keys')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); } finally { db.close(); } };
let key = null;
const getKey = () => key ||= navigator.locks.request('vault', async () => {
  const have = await run('readonly', s => s.get('lab')); if (have) return have;
  const made = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await run('readwrite', s => s.put(made, 'lab')); return made;
}).catch(e => { key = null; throw e; });
const b64 = b => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); }, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export const sealed = v => !!v && typeof v.box === 'string' && typeof v.iv === 'string';
export async function seal(v) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), box: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await getKey(), new TextEncoder().encode(JSON.stringify(v)))) };
}
// Gives null when it can't be opened, for example after the browser data was copied to another computer.
export async function unseal(v) {
  if (!sealed(v)) return v || {};
  try { return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(v.iv) }, await getKey(), bytes(v.box)))); } catch { return null; }
}
