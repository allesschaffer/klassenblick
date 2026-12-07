// Gemeinsamer Kern für alle Bereiche der Schulbank: Klassen, Lernende, aktive Klasse.
// klassenblick pflegt diese Daten. Die anderen Bereiche lesen sie über den Pförtner (gate.js).

import * as vault from './vault.js';
import { schoolYear, gradeOf, classLabel, isBirthday, today } from './schoolyear.js';

export { schoolYear, classLabel, gradeOf };

const SETTINGS = 'main';
export const settings = () => vault.get('setting', SETTINGS) || { id: SETTINGS };
export const saveSettings = (patch) => vault.put('setting', { ...settings(), ...patch, id: SETTINGS });

// ---------- Klassen ----------

const byLabel = (a, b) => classLabel(a).localeCompare(classLabel(b), 'de', { numeric: true });
export const classes = () => vault.list('class').filter((c) => !c.closed && !c.archiviert).sort(byLabel);
/** Archivierte Klassen (z. B. Abgänger nach Klasse 4), neueste zuerst. Ihre Daten bleiben erhalten. */
export const archivKlassen = () => vault.list('class').filter((c) => c.archiviert).sort((a, b) => b.archiviert.am - a.archiviert.am);

/** Schuljahreswechsel: Stufe der Klasse für dieses Schuljahr festlegen (z. B. 3a → 4a). */
export function stufeImSchuljahr(id, stufe, sy = schoolYear()) {
  const c = getClass(id); if (!c) return null;
  return vault.put('class', { ...c, stufen: { ...(c.stufen || {}), [sy.id]: Math.min(4, Math.max(1, Number(stufe) || 1)) } });
}
/** Klasse ins Archiv legen (Abgänger) – oder mit an = false wieder zurückholen. */
export function archiviere(id, an = true) {
  const c = getClass(id); if (!c) return null;
  const { archiviert: _, ...rest } = c;
  const neu = vault.put('class', an ? { ...rest, archiviert: { am: Date.now(), sy: schoolYear().id } } : rest);
  if (an && settings().activeClass === id) saveSettings({ activeClass: classes()[0]?.id || null });
  return neu;
}
export const getClass = (id) => vault.get('class', id);

export function activeClass() {
  const all = classes();
  return all.find((c) => c.id === settings().activeClass) || all[0] || null;
}

/** Wechselt die Klasse für alle Bereiche der Schulbank gleichzeitig. */
export function setActiveClass(id) { if (getClass(id)) saveSettings({ activeClass: id }); }

export function saveClass({ id, name, kuerzel, stufe, test }) {
  const sy = schoolYear();
  const old = id ? getClass(id) : null;
  const g = Math.min(4, Math.max(1, Number(stufe) || 1));
  const cls = vault.put('class', {
    ...(old || { id: vault.uid(), created: Date.now(), stufen: {} }),
    name: String(name || '').trim(),
    kuerzel: String(kuerzel || '').trim().slice(0, 4),
    stufen: { ...(old?.stufen || {}), [sy.id]: g },
    ...(test != null ? { test: !!test } : {})
  });
  if (!old && !settings().activeClass) setActiveClass(cls.id);
  return cls;
}

// Alles, was zu einer Klasse oder zu Lernenden gehört (Wunsch von Max: beim Löschen restlos mit entfernen)
const ZUGEHOERIG = ['entry', 'note', 'arbeit', 'fach', 'list', 'hinweis', 'gespraech'];

/** Löscht die Klasse samt aller Lernenden und ALLER zugehörigen Daten (Einträge, Noten, Arbeiten, Fächer, Listen).
 *  Gibt zurück, was zum Rückgängigmachen nötig ist. */
export function deleteClass(id) {
  const cls = getClass(id);
  if (!cls) return null;
  const kids = vault.list('student').filter((s) => s.classId === id);
  const ids = new Set(kids.map((s) => s.id));
  const removed = [];
  for (const t of ZUGEHOERIG) {
    for (const r of vault.list(t)) if (r.classId === id || ids.has(r.studentId)) { removed.push([t, r]); vault.remove(t, r.id); }
  }
  for (const s of kids) vault.remove('student', s.id);
  vault.remove('class', id);
  if (settings().activeClass === id) saveSettings({ activeClass: classes()[0]?.id || null });
  return { cls, kids, removed };
}

/** Eine Klasse zum Exportieren einsammeln (Wunsch von Max): basic = Klasse + Lernende,
 *  erweitert = zusätzlich alles Zugehörige (wie beim Löschen). Das Archiv-Kennzeichen geht nicht mit. */
export function klassenDaten(id, umfang) {
  const cls = getClass(id);
  if (!cls) return null;
  const { archiviert, ...k } = cls;
  const kids = vault.list('student').filter((s) => s.classId === id);
  const ids = new Set(kids.map((s) => s.id));
  const recs = kids.map((s) => ['student', s]);
  if (umfang === 'erweitert') for (const t of ZUGEHOERIG) for (const r of vault.list(t)) if (r.classId === id || ids.has(r.studentId)) recs.push([t, r]);
  return { cls: k, recs };
}

/** Importierte Klasse (schon mit neuen Kennungen) speichern. Nur bekannte Arten von Datensätzen. */
export function importiereKlasse({ cls, recs }) {
  const { archiviert, ...k } = cls;
  vault.put('class', { ...k, importiert: Date.now() });
  for (const [t, r] of recs) if ((t === 'student' || ZUGEHOERIG.includes(t)) && r?.id) vault.put(t, r);
  return getClass(k.id);
}

export function restore({ cls, kids, removed = [] }) {
  vault.put('class', cls);
  for (const s of kids) vault.put('student', s);
  for (const [t, r] of removed) vault.put(t, r);
}

// ---------- Lernende ----------

// Überall alphabetisch nach Nachnamen, bei Gleichstand nach Vornamen (Wunsch von Max, gilt für die ganze App)
export const byName = (a, b) => (a.nachname || '').localeCompare(b.nachname || '', 'de', { sensitivity: 'base' })
  || (a.vorname || '').localeCompare(b.vorname || '', 'de', { sensitivity: 'base' });
export const students = (classId = activeClass()?.id) =>
  vault.list('student').filter((s) => s.classId === classId && !s.left).sort(byName);
export const getStudent = (id) => vault.get('student', id);

const clean = (v, max = 120) => String(v ?? '').trim().slice(0, max);
const okMail = (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const okDate = (v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v);
const okPhoto = (v) => !v || /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v);

/** Prüft die Eingaben. Gibt eine Fehlermeldung zurück oder null. */
export function checkStudent(s) {
  if (!clean(s.vorname)) return 'Bitte den Vornamen eintragen.';
  if (!clean(s.nachname)) return 'Bitte den Nachnamen eintragen.';
  if (!okMail(clean(s.mail1)) || !okMail(clean(s.mail2))) return 'Eine E-Mail-Adresse ist unvollständig.';
  if (!okDate(s.geburtstag)) return 'Das Geburtsdatum ist ungültig.';
  if (s.geburtstag && s.geburtstag > today()) return 'Das Geburtsdatum liegt in der Zukunft.';
  if (!okPhoto(s.photo)) return 'Das Foto konnte nicht übernommen werden.';
  return null;
}

export function saveStudent(input) {
  const err = checkStudent(input);
  if (err) throw new Error(err);
  const old = input.id ? getStudent(input.id) : null;
  const { tel, ...bisher } = old || { id: vault.uid(), created: Date.now() }; // Telefon wird nicht mehr gespeichert (Wunsch von Max), alte Nummern fallen beim Speichern weg
  return vault.put('student', {
    ...bisher,
    classId: input.classId || old?.classId || activeClass()?.id,
    vorname: clean(input.vorname, 60), nachname: clean(input.nachname, 60),
    mail1: clean(input.mail1), mail2: clean(input.mail2),
    geburtstag: input.geburtstag || '', photo: input.photo || ''
  });
}

/** Löscht ein Profil samt aller seiner Einträge und Noten; aus Listen wird es ausgetragen. Gibt Daten fürs Rückgängigmachen zurück. */
export function deleteStudent(id) {
  const s = getStudent(id);
  if (!s) return null;
  const removed = [], changed = [];
  for (const t of ['entry', 'note', 'hinweis', 'gespraech']) for (const r of vault.list(t)) if (r.studentId === id) { removed.push([t, r]); vault.remove(t, r.id); }
  for (const L of vault.list('list')) {
    if (!(L.members || []).includes(id) && !(L.done || []).includes(id)) continue;
    changed.push(L);
    vault.put('list', { ...L, members: (L.members || []).filter((x) => x !== id), done: (L.done || []).filter((x) => x !== id) });
  }
  vault.remove('student', id);
  return { s, removed, changed };
}
export function restoreStudent({ s, removed = [], changed = [] }) {
  vault.put('student', s);
  for (const [t, r] of removed) vault.put(t, r);
  for (const L of changed) vault.put('list', L);
}

export const birthdaysToday = (classId) => students(classId).filter((s) => isBirthday(s.geburtstag));
