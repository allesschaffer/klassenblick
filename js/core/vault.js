// Der Datenschrank: entsperren, sperren, Datensätze lesen und schreiben.
// Nach dem Entsperren liegen die Daten entschlüsselt nur im Arbeitsspeicher.
// Beim Sperren werden Schlüssel und Daten aus dem Arbeitsspeicher entfernt.

import * as db from './db.js';
import * as bio from './biometrie.js';
import { rand, passwordKey, newDataKey, wrapKey, unwrapKey, encryptJSON, decryptJSON, ITERATIONS } from './crypto.js';

export const MIN_PASSWORD = 8;
export const PW_EVERY = 7 * 24 * 60 * 60 * 1000; // einmal pro Woche das Passwort (Wunsch von Max)

let key = null;
const data = new Map();          // "typ:id" -> Objekt
const subs = new Set();
let writes = Promise.resolve();  // Schreibvorgänge laufen nacheinander
let notifyQueued = false;

export const isUnlocked = () => key !== null;
export const isSetUp = async () => !!(await db.getMeta('lock'));

function notify(reason) {
  if (notifyQueued) return;
  notifyQueued = true;
  queueMicrotask(() => {
    notifyQueued = false;
    for (const fn of subs) { try { fn(reason); } catch (e) { console.error(e); } }
  });
}

/** Meldet sich für Änderungen an. Gibt eine Abmeldefunktion zurück. */
export function on(fn) { subs.add(fn); return () => subs.delete(fn); }

export async function setup(password) {
  if (String(password).length < MIN_PASSWORD) throw new Error('short');
  if (await isSetUp()) throw new Error('exists');
  const salt = rand(16);
  const dataKey = await newDataKey();
  const wrapped = await wrapKey(dataKey, await passwordKey(password, salt));
  await db.setMeta('lock', { v: 1, salt, iterations: ITERATIONS, wrapped, created: Date.now(), pwAt: Date.now() });
  await db.askPersistent();
  key = dataKey;
  data.clear();
  notify('unlock');
}

export async function unlock(password) {
  const lock = await db.getMeta('lock');
  if (!lock) throw new Error('missing');
  let dataKey;
  try { dataKey = await unwrapKey(lock.wrapped, await passwordKey(password, lock.salt, lock.iterations)); }
  catch { throw new Error('wrong'); }
  await db.setMeta('lock', { ...lock, pwAt: Date.now() });
  await open(dataKey);
}

async function open(dataKey) {
  const recs = await db.allRecs();
  const next = new Map();
  for (const [k, v] of recs) {
    try { next.set(k, await decryptJSON(v, dataKey, k)); }
    catch (e) { console.error('Datensatz nicht lesbar:', k, e); }
  }
  key = dataKey;
  data.clear();
  for (const [k, v] of next) data.set(k, v);
  await db.askPersistent();
  notify('unlock');
}

// ---------- Face ID / Touch ID ----------

/** Zustand für den Sperrbildschirm: eingerichtet? Ist heute wieder das Passwort dran? */
export async function bioState() {
  const lock = await db.getMeta('lock');
  const on = !!lock?.bio;
  const pwDue = !lock?.pwAt || Date.now() - lock.pwAt > PW_EVERY;
  return { on, pwDue, available: on || await bio.available() };
}

export async function unlockBio() {
  const lock = await db.getMeta('lock');
  if (!lock?.bio) throw new Error('missing');
  if (!lock.pwAt || Date.now() - lock.pwAt > PW_EVERY) throw new Error('pw-due');
  const wk = await bio.getKey(lock.bio.credId, lock.bio.prfSalt);
  let dataKey;
  try { dataKey = await unwrapKey(lock.bio.wrapped, wk); } catch { throw new Error('bio-wrong'); }
  await open(dataKey);
}

/** Nur im entsperrten Zustand: Passkey anlegen und den Datenschlüssel damit zusätzlich einwickeln. */
export async function enableBio() {
  requireKey();
  const { credId, prfSalt, wrapKey: wk } = await bio.create();
  const wrapped = await wrapKey(key, wk);
  // Probe: lässt sich der Schlüssel wieder auswickeln?
  await unwrapKey(wrapped, wk);
  const lock = await db.getMeta('lock');
  await db.setMeta('lock', { ...lock, bio: { credId, prfSalt, wrapped, created: Date.now() } });
  notify('change');
}

export async function disableBio() {
  const lock = await db.getMeta('lock');
  if (!lock) return;
  const { bio: _, ...rest } = lock;
  await db.setMeta('lock', rest);
  notify('change');
}

export async function changePassword(oldPw, newPw) {
  if (String(newPw).length < MIN_PASSWORD) throw new Error('short');
  const lock = await db.getMeta('lock');
  let dataKey;
  try { dataKey = await unwrapKey(lock.wrapped, await passwordKey(oldPw, lock.salt, lock.iterations)); }
  catch { throw new Error('wrong'); }
  const salt = rand(16);
  const wrapped = await wrapKey(dataKey, await passwordKey(newPw, salt));
  await db.setMeta('lock', { ...lock, salt, iterations: ITERATIONS, wrapped, changed: Date.now(), pwAt: Date.now() });
}

export function lock() {
  key = null;
  data.clear();
  notify('lock');
}

/** Wartet, bis alle Schreibvorgänge auf dem Gerät gelandet sind. */
export const flushed = () => writes;

// ---------- Sicherung (Etappe 7) ----------
/** Alles für die Sicherungsdatei: Schloss (ohne Face ID) und die verschlüsselten Datensätze, wie sie auf dem Gerät liegen. */
export async function sicherungsDaten() {
  requireKey();
  await writes;
  const { bio: _, ...lock } = await db.getMeta('lock');
  return { lock, recs: await db.allRecs() };
}
/** Spielt eine geprüfte Sicherung zurück. Danach ist die App gesperrt; entsperrt wird mit dem Passwort der Sicherung. */
export async function sicherungEinspielen(paket) {
  await writes;
  await db.ersetzeAlles({ ...paket.lock, created: Date.now(), pwAt: Date.now(), wiederhergestellt: Date.now() }, paket.recs);
  lock();
}

// ---------- Datensätze ----------

const k = (type, id) => `${type}:${id}`;

export function get(type, id) { return data.get(k(type, id)) ?? null; }

export function list(type) {
  const p = `${type}:`, out = [];
  for (const [key2, v] of data) if (key2.startsWith(p)) out.push(v);
  return out;
}

function requireKey() { if (!key) throw new Error('locked'); }

export function put(type, obj) {
  requireKey();
  if (!obj || !obj.id) throw new Error('id fehlt');
  const kk = k(type, obj.id);
  const value = structuredClone(obj);
  data.set(kk, value);
  const usedKey = key;
  writes = writes.then(async () => db.putRec(kk, await encryptJSON(value, usedKey, kk)))
    .catch((e) => { console.error(e); notify('error'); });
  notify('change');
  return value;
}

export function remove(type, id) {
  requireKey();
  const kk = k(type, id);
  data.delete(kk);
  writes = writes.then(() => db.delRec(kk)).catch((e) => { console.error(e); notify('error'); });
  notify('change');
}

export const uid = () => Date.now().toString(36) + Array.from(rand(5), (b) => b.toString(36).padStart(2, '0')).join('');
