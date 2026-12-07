// Klasse exportieren und importieren (Wunsch von Max, 2026-12-07).
//
// Eine Klassendatei enthält genau eine Klasse:
//   basic     = Klasse und Lernende (Namen, Geburtstage, Eltern-Mails, Fotos)
//   erweitert = zusätzlich Einträge, Noten, Fächer, Listen, Hinweise und Elterngespräche
// Sie ist mit einer eigenen vierstelligen PIN nur für diese Datei geschützt (Wunsch von Max, 2026-12-07; vorher Passwort),
// damit man sie z. B. an eine Kollegin weitergeben kann. Hinweis: 4 Ziffern sind mit der Datei in der Hand
// in Stunden durchprobierbar – Datei und PIN getrennt weitergeben, Datei nach dem Import löschen. Unverschlüsselt stehen nur Umfang und Datum drin.
// Beim Import bekommen alle Datensätze neue Kennungen: So kann dieselbe Klasse auch zweimal
// importiert werden, ohne etwas Vorhandenes zu überschreiben.

import { rand, passwordKey, newDataKey, wrapKey, unwrapKey, encryptJSON, decryptJSON, ITERATIONS } from './crypto.js';

export const FORMAT = 'klassenblick-klasse';
export const UMFANG = ['basic', 'erweitert'];

const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const u8 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Dateiname wie von Max festgelegt, z. B. „klassenblick-3a-Beispielklasse-basic.json“. */
export function dateiname(label, umfang) {
  const teil = String(label || 'Klasse').trim().replace(/[\\/:*?"<>|#%&{}$!'@+`=]+/g, '').replace(/\s+/g, '-').replace(/-+/g, '-') || 'Klasse';
  return `klassenblick-${teil}-${umfang === 'erweitert' ? 'erweitert' : 'basic'}.json`;
}

/** Verpackt eine Klasse ({ cls, recs: [[typ, obj], …] }) verschlüsselt als Text der Klassendatei. */
export async function packen({ cls, recs }, umfang, passwort, erstellt = Date.now(), iterations = ITERATIONS) {
  if (!UMFANG.includes(umfang)) throw new Error('umfang');
  const salt = rand(16), dk = await newDataKey();
  const wrapped = await wrapKey(dk, await passwordKey(passwort, salt, iterations));
  const inhalt = await encryptJSON({ cls, recs }, dk, FORMAT);
  return JSON.stringify({ format: FORMAT, v: 1, erstellt, umfang, salt: b64(salt), iterations,
    wrapped: { iv: b64(wrapped.iv), w: b64(wrapped.w) }, inhalt: { iv: b64(inhalt.iv), ct: b64(inhalt.ct) } });
}

/** Liest den Text einer Klassendatei. Wirft 'sicherung' (das ist eine Sicherung), 'keine-klasse' oder 'zu-neu'. */
export function auspacken(text) {
  let p;
  try { p = JSON.parse(text); } catch { throw new Error('keine-klasse'); }
  if (p?.format === 'klassenblick-sicherung') throw new Error('sicherung');
  if (p?.format !== FORMAT || !p.wrapped || !p.inhalt) throw new Error('keine-klasse');
  if (p.v > 1) throw new Error('zu-neu');
  return { erstellt: p.erstellt, umfang: p.umfang === 'erweitert' ? 'erweitert' : 'basic', salt: u8(p.salt), iterations: p.iterations,
    wrapped: { iv: u8(p.wrapped.iv), w: u8(p.wrapped.w) }, inhalt: { iv: u8(p.inhalt.iv), ct: u8(p.inhalt.ct) } };
}

/** Entschlüsselt die Klasse. Wirft 'falsch' (Passwort) oder 'beschaedigt'. */
export async function oeffnen(paket, passwort) {
  let dk;
  try { dk = await unwrapKey(paket.wrapped, await passwordKey(passwort, paket.salt, paket.iterations)); }
  catch { throw new Error('falsch'); }
  let x;
  try { x = await decryptJSON(paket.inhalt, dk, FORMAT); } catch { throw new Error('beschaedigt'); }
  if (!x?.cls?.id || !Array.isArray(x.recs)) throw new Error('beschaedigt');
  return x;
}

/** Gibt allen Datensätzen neue Kennungen und passt alle Verweise darauf an (classId, studentId, fachId,
 *  Listen-Mitglieder usw.). Die alten Kennungen sind zufällig und lang, Verwechslungen sind ausgeschlossen. */
export function neueIds({ cls, recs }, uid) {
  const map = new Map([[cls.id, uid()]]);
  for (const [, r] of recs) if (r?.id && !map.has(r.id)) map.set(r.id, uid());
  const um = (v) => {
    if (typeof v === 'string') return map.get(v) ?? v;
    if (Array.isArray(v)) return v.map(um);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, w]) => [map.get(k) ?? k, um(w)]));
    return v;
  };
  return { cls: um(cls), recs: recs.map(([t, r]) => [t, um(r)]) };
}

/** Kurze Übersicht für die Anzeige vor dem Import. */
export function uebersicht({ recs }) {
  const n = (t) => recs.filter(([x]) => x === t).length;
  return { lernende: n('student'), eintraege: n('entry'), noten: n('note'), listen: n('list'), gespraeche: n('gespraech') };
}
