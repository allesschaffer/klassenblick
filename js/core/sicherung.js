// Sicherung (Etappe 7, Wunsch von Max): alle Daten als eine Datei, die man z. B. in iCloud Drive ablegt.
//
// Die Datei enthält genau das, was auch auf dem Gerät liegt: die verschlüsselten Datensätze und den
// mit dem Passwort eingewickelten Datenschlüssel. Sie ist also mit dem App-Passwort geschützt,
// das zum Zeitpunkt der Sicherung galt (Entscheidung von Max). Unverschlüsselt steht nur drin,
// wann die Sicherung erstellt wurde und wie viele Datensätze sie hat.
// Face ID / Touch ID wird nicht mitgesichert (gehört zum Gerät).

import { passwordKey, unwrapKey, decryptJSON } from './crypto.js';

export const FORMAT = 'klassenblick-sicherung';

const b64 = (u8) => { let s = ''; const a = u8 instanceof Uint8Array ? u8 : new Uint8Array(u8); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode(...a.subarray(i, i + 0x8000)); return btoa(s); };
const u8 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Dateiname, z. B. „klassenblick-backup-2026-12-05.json“ (Name von Max festgelegt, 2026-12-07). */
export const dateiname = (d = new Date()) => `klassenblick-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;

/** Packt Schloss (lock aus der Datenbank) und Datensätze in den Text der Sicherungsdatei. */
export function packen(lock, recs, erstellt = Date.now()) {
  if (!lock?.wrapped) throw new Error('kein-schloss');
  return JSON.stringify({
    format: FORMAT, v: 1, erstellt, anzahl: recs.length,
    lock: { salt: b64(lock.salt), iterations: lock.iterations, wrapped: { iv: b64(lock.wrapped.iv), w: b64(lock.wrapped.w) } },
    recs: recs.map(([k, r]) => [k, b64(r.iv), b64(r.ct)])
  });
}

/** Liest den Text einer Sicherungsdatei. Wirft 'keine-sicherung', wenn es keine klassenblick-Sicherung ist. */
export function auspacken(text) {
  let p;
  try { p = JSON.parse(text); } catch { throw new Error('keine-sicherung'); }
  if (p?.format !== FORMAT || !p.lock || !Array.isArray(p.recs)) throw new Error('keine-sicherung');
  if (p.v > 1) throw new Error('zu-neu');
  return {
    erstellt: p.erstellt, anzahl: p.recs.length,
    lock: { v: 1, salt: u8(p.lock.salt), iterations: p.lock.iterations, wrapped: { iv: u8(p.lock.wrapped.iv), w: u8(p.lock.wrapped.w) } },
    recs: p.recs.map(([k, iv, ct]) => [k, { iv: u8(iv), ct: u8(ct) }])
  };
}

/** Prüft das Passwort und ob sich alle Datensätze lesen lassen. Gibt eine kurze Übersicht zurück.
 *  Wirft 'falsch' (Passwort) oder 'beschaedigt' (Datei kaputt). */
export async function pruefen(paket, passwort) {
  let key;
  try { key = await unwrapKey(paket.lock.wrapped, await passwordKey(passwort, paket.lock.salt, paket.lock.iterations)); }
  catch { throw new Error('falsch'); }
  const klassen = new Map(), lernende = [];
  for (const [k, r] of paket.recs) {
    let obj;
    try { obj = await decryptJSON(r, key, k); } catch { throw new Error('beschaedigt'); }
    const typ = k.split(':')[0];
    if (typ === 'class') klassen.set(obj.id, !!obj.test);
    if (typ === 'student') lernende.push(obj.classId);
  }
  const echt = [...klassen.values()].filter((t) => !t).length;
  return { klassen: echt, beispiel: klassen.size - echt, lernende: lernende.filter((c) => klassen.get(c) === false).length, eintraege: paket.anzahl };
}
