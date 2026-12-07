// Listen zum Abhaken (Schritt 3), z. B. „Elternbrief zurück“ oder „Geld Theaterfahrt“.
// Zu einer Liste gehören alle Lernenden, die beim Anlegen in der Klasse sind (Wunsch von Max).
// Optional: eine Frist. Neue Lernende kommen automatisch in alle aktiven Listen (Wunsch von Max).

import * as vault from './vault.js';
import { schoolYear, today, iso } from './schoolyear.js';
import { schultagVon, schultageZurueck } from './ferien.js';

// ---------- reine Hilfen (ohne Speicher, testbar) ----------

/** Wer zählt: die Lernenden vom Anlegen, die es noch gibt. */
export const membersOf = (L, kids) => kids.filter((s) => (L.members || []).includes(s.id));
/** Wer noch fehlt. */
export const openOf = (L, kids) => membersOf(L, kids).filter((s) => !(L.done || []).includes(s.id));
/** Erledigt: von Hand abgeschlossen oder alle abgehakt. */
export function isDone(L, kids) {
  if (L.closed) return true;
  const m = membersOf(L, kids);
  return m.length > 0 && m.every((s) => (L.done || []).includes(s.id));
}
/** Frist vorbei und noch nicht erledigt. */
export const isLate = (L, kids, today) => !!L.due && L.due < today && !isDone(L, kids);

/** Reihenfolge der aktiven Listen: zuerst die mit Frist (die früheste oben), dann die ohne Frist (neueste oben). */
export function sortActive(lists) {
  return [...lists].sort((a, b) => (a.due && b.due ? a.due.localeCompare(b.due) || b.created - a.created
    : a.due ? -1 : b.due ? 1 : b.created - a.created));
}

/** Was bei diesem Kind in aktiven Listen noch offen ist (für die Tagesmail, Wunsch von Max). */
export const openFor = (s, lists, kids) => sortActive(lists
  .filter((L) => !isDone(L, kids) && (L.members || []).includes(s.id) && !(L.done || []).includes(s.id)))
  .map((L) => ({ title: L.title, due: L.due || '' }));

// ---------- Speicher ----------

/** Listen dieser Klasse im aktuellen Schuljahr. */
export const ofClass = (classId) => vault.list('list')
  .filter((L) => L.classId === classId && L.sy === schoolYear().id)
  .sort((a, b) => b.created - a.created);
export const get = (id) => vault.get('list', id);

export function create({ classId, title, due = '' }, kids) {
  return vault.put('list', {
    id: vault.uid(), classId, sy: schoolYear().id, title: String(title).trim().slice(0, 80),
    due: due || '', created: Date.now(),
    members: kids.map((s) => s.id), done: [], closed: false
  });
}
export const save = (L) => vault.put('list', L);
export function toggleDone(id, studentId) {
  const L = get(id); if (!L) return null;
  const d = new Set(L.done || []), am = { ...(L.doneAt || {}) };
  // Wann abgegeben? Für den Verlauf je Kind („nach der Frist abgegeben“)
  if (d.has(studentId)) { d.delete(studentId); delete am[studentId]; } else { d.add(studentId); am[studentId] = today(); }
  return vault.put('list', { ...L, done: [...d], doneAt: am });
}
export function remove(id) { const L = get(id); if (L) vault.remove('list', id); return L; }
export const restore = (L) => vault.put('list', L);

/** Zahl offener Abgaben über alle aktiven Listen (für das Schild im Menü). */
export const openCount = (classId, kids) => ofClass(classId)
  .filter((L) => !isDone(L, kids)).reduce((n, L) => n + openOf(L, kids).length, 0);

/** Neue Lernende in alle aktiven Listen der Klasse aufnehmen (abgeschlossene bleiben, wie sie sind). */
export function addToActive(student, kids) {
  for (const L of ofClass(student.classId)) {
    if (isDone(L, kids) || (L.members || []).includes(student.id)) continue;
    vault.put('list', { ...L, members: [...(L.members || []), student.id] });
  }
}
/** Merken, wann zuletzt erinnert wurde (Wunsch von Max). Zählt auch für die Erinnerung auf der Hinweise-Seite. */
export function markReminded(id) { const L = get(id); if (L) vault.put('list', { ...L, reminded: Date.now(), erinnertAm: today() }); }
/** Erinnerung auf der Hinweise-Seite ohne Mail erledigen (bis zum nächsten Termin). */
export function erinnertOhneMail(id, heute = today()) { const L = get(id); if (L) vault.put('list', { ...L, erinnertAm: heute }); return L; }

// ---------- Erinnerungen auf der Hinweise-Seite (Wunsch von Max, 2026-12-05) ----------
// 2 Schultage vor der Frist: Erinnerung. 1 Schultag nach der Frist: Dringende Erinnerung, danach alle 2 Schultage,
// bis die Liste erledigt ist. Wochenenden, Ferien und Feiertage zählen nicht mit.

/** Letzter Erinnerungs-Termin bis heute (oder '' = noch keiner). */
export function erinnerTermin(due, heute) {
  if (!due) return '';
  const vorab = schultageZurueck(due, 2);
  if (heute < vorab) return '';
  let t = schultagVon(due, 1);
  if (heute < t) return vorab;
  for (let n = 0; n < 200; n++) { const w = schultagVon(schultagVon(t, 1), 1); if (w > heute) break; t = w; }
  return t;
}
/** Welche Listen gerade eine Erinnerung brauchen: [{ L, termin, spaet, offen }]. */
export function erinnerungen(lists, kids, heute) {
  const out = [];
  for (const L of lists) {
    if (!L.due || isDone(L, kids)) continue;
    const offen = openOf(L, kids); if (!offen.length) continue;
    const termin = erinnerTermin(L.due, heute); if (!termin) continue;
    const zuletzt = [L.erinnertAm || '', L.reminded ? iso(new Date(L.reminded)) : ''].sort().pop();
    if (zuletzt >= termin) continue;
    out.push({ L, termin, spaet: termin > L.due, offen });
  }
  return sortActive(out.map((x) => x.L)).map((L) => out.find((x) => x.L === L));
}
