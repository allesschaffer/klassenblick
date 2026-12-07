// Dünne Schicht über IndexedDB, dem Speicher des Browsers auf dem Gerät.
// Hier landen nur verschlüsselte Datensätze; lesbar werden sie erst im Arbeitsspeicher nach dem Entsperren.

const NAME = 'schulbank';
const VERSION = 1;
let dbp = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(NAME, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      if (!db.objectStoreNames.contains('rec')) db.createObjectStore('rec');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then((v) => { out = v; });
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

export const getMeta = (k) => tx('meta', 'readonly', (s) => req(s.get(k)));
export const setMeta = (k, v) => tx('meta', 'readwrite', (s) => { s.put(v, k); });
export const putRec = (k, v) => tx('rec', 'readwrite', (s) => { s.put(v, k); });
export const delRec = (k) => tx('rec', 'readwrite', (s) => { s.delete(k); });

export function allRecs() {
  return tx('rec', 'readonly', (s) => Promise.all([req(s.getAllKeys()), req(s.getAll())])
    .then(([keys, vals]) => keys.map((k, i) => [k, vals[i]])));
}

/** Sicherung zurückspielen: ersetzt Schloss und ALLE Datensätze in einem Rutsch.
 *  Klappt etwas nicht, bleibt der alte Stand unverändert (eine einzige Transaktion). */
export function ersetzeAlles(lock, recs) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(['meta', 'rec'], 'readwrite');
    const rs = t.objectStore('rec');
    rs.clear();
    for (const [k, v] of recs) rs.put(v, k);
    t.objectStore('meta').put(lock, 'lock');
    t.oncomplete = () => resolve();
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}

/** Löscht den gesamten Speicher dieser App auf dem Gerät (nur nach ausdrücklicher Bestätigung aufrufen). */
export async function wipe() {
  if (dbp) (await dbp).close();
  dbp = null;
  await new Promise((resolve, reject) => {
    const r = indexedDB.deleteDatabase(NAME);
    r.onsuccess = resolve; r.onerror = () => reject(r.error); r.onblocked = resolve;
  });
}

/** Bittet den Browser, die Daten nicht bei Speicherknappheit zu verwerfen. */
export async function askPersistent() {
  try { return navigator.storage?.persist ? await navigator.storage.persist() : false; } catch { return false; }
}
