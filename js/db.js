// Speicher auf dem Gerät (IndexedDB): Einträge, Touren, Einstellungen, Kartenkacheln
let dbp;
const open = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('bergkarte', 1);
  r.onupgradeneeded = () => { for (const s of ['items', 'tours', 'areas']) r.result.createObjectStore(s, { keyPath: 'id' }); r.result.createObjectStore('kv'); r.result.createObjectStore('tiles'); };
  r.onsuccess = () => { r.result.onclose = () => { dbp = null; }; ok(r.result); };
  r.onerror = () => { dbp = null; no(r.error); };
});
async function run(store, mode, fn, retry = true) {
  const db = await open();
  try {
    return await new Promise((ok, no) => {
      const t = db.transaction(store, mode), q = fn(t.objectStore(store));
      t.oncomplete = () => ok(q && 'result' in q ? q.result : undefined);
      t.onerror = t.onabort = () => no(t.error || new Error('Speicherfehler'));
    });
  } catch (e) {
    // iOS trennt die Verbindung gelegentlich nach längerer Pause
    if (retry && e?.name === 'InvalidStateError') { dbp = null; return run(store, mode, fn, false); }
    throw e;
  }
}
export const get = (s, k) => run(s, 'readonly', o => o.get(k));
export const all = s => run(s, 'readonly', o => o.getAll());
export const keys = s => run(s, 'readonly', o => o.getAllKeys());
export const put = (s, v, k) => run(s, 'readwrite', o => k === undefined ? o.put(v) : o.put(v, k));
export const del = (s, k) => run(s, 'readwrite', o => o.delete(k));
export const putMany = (s, list) => run(s, 'readwrite', o => { for (const [k, v] of list) k === undefined ? o.put(v) : o.put(v, k); });
export const delMany = (s, ks) => run(s, 'readwrite', o => { for (const k of ks) o.delete(k); });
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
