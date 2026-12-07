// Einträge zum Schultag: Fehlzeit, Hausaufgabe, Material, Verhalten, Hinweis.
// Ein Eintrag gehört zu einer lernenden Person und einem Datum. Fehlzeit gilt immer für den ganzen Tag.

import * as vault from './vault.js';
import { settings, saveSettings } from './model.js';

export const TYPES = ['abs', 'ha', 'mat', 'beh', 'hin'];
export const TOGGLE = ['abs', 'ha', 'mat'];      // ein Tipp trägt ein, noch ein Tipp nimmt es heraus
export const MAIL_TYPES = ['ha', 'mat', 'beh', 'hin']; // Fehlzeit geht nicht in die Mail
// Weg 3 (Wunsch von Max, 2026-12-04): Hausaufgaben und Material lösen keine Tagesmail mehr aus, sie zählen still für die
// Hinweise (Sammelmail, wenn es sich häuft). Verhalten und Hinweise an die Eltern gehen weiter täglich raus.
// In den Einstellungen umschaltbar (tagesmailAlles).
export const tagesmailAlles = () => !!settings().tagesmailAlles;
export const mailTypes = () => (tagesmailAlles() ? MAIL_TYPES : ['beh', 'hin']);

export const ofDay = (studentId, d) => vault.list('entry')
  .filter((e) => e.studentId === studentId && e.d === d).sort((a, b) => a.ts - b.ts);
export const has = (studentId, d, t) => ofDay(studentId, d).some((e) => e.t === t);

export function add(student, d, t, txt = '') {
  if (!TYPES.includes(t)) throw new Error('Unbekannte Art');
  return vault.put('entry', { id: vault.uid(), studentId: student.id, classId: student.classId, d, t, txt: String(txt).trim().slice(0, 500), ts: Date.now() });
}
export function remove(id) { const e = vault.get('entry', id); if (e) vault.remove('entry', id); return e; }
export const restore = (e) => vault.put('entry', e);

/** Fehlt, Hausaufgabe, Material: an- oder ausschalten. Gibt den entfernten Eintrag zurück (für Rückgängig). */
export function toggle(student, d, t) {
  const ex = ofDay(student.id, d).find((e) => e.t === t);
  if (ex) { vault.remove('entry', ex.id); return { removed: ex }; }
  return { added: add(student, d, t) };
}

/** Wer an diesem Tag fehlt. Ampelmännchen und Schüttelbox lesen das über den Pförtner. */
export const absentIds = (classId, d) => new Set(vault.list('entry')
  .filter((e) => e.classId === classId && e.d === d && e.t === 'abs').map((e) => e.studentId));

export function markSent(list) {
  const now = Date.now();
  for (const e of list) if (!e.sent) vault.put('entry', { ...e, sent: now });
}

// ---------- Bausteine ----------
export const BST_START = {
  beh: ['hat den Unterricht mehrfach gestört.', 'hat sich nicht an die Gesprächsregeln gehalten.',
    'war in der Pause in einen Streit verwickelt.', 'hat Arbeitsaufträge nicht erledigt.'],
  // die fünf Hinweis-Bausteine aus dem alten Klassenblick
  hin: ['Bitte unterschreiben Sie die Lernzielkontrolle und geben Sie sie zurück.', 'Bitte denken Sie an angemessene Sportkleidung.',
    'Ein Heft ist voll – bitte ein neues besorgen.', 'Bitte kontrollieren Sie gemeinsam den Ranzen.',
    'Bitte lassen Sie sich das Lesetagebuch/Hausaufgabenheft zeigen.']
};
export const bausteine = (t) => (settings().bst?.[t]) ?? BST_START[t];
export function saveBausteine(t, list) {
  const clean = [...new Set(list.map((x) => String(x).trim()).filter(Boolean))].slice(0, 40);
  saveSettings({ bst: { ...(settings().bst || {}), [t]: clean } });
}

/** Tage eines Monats ('JJJJ-MM'), an denen diese Lernenden Einträge haben (für Punkte im Kalender). */
export const daysWithEntries = (studentIds, ym) => [...new Set(vault.list('entry')
  .filter((x) => studentIds.has(x.studentId) && x.d.startsWith(ym)).map((x) => x.d))];

// ---------- Mail-Vorlagen (eigene Fassung; ohne Eintrag gilt die Vorlage aus rueckmeldung.js) ----------
export const vorlage = (k) => settings().vorlagen?.[k] || undefined;
export function saveVorlage(k, text) {
  const v = { ...(settings().vorlagen || {}) };
  if (text == null || !String(text).trim()) delete v[k]; else v[k] = String(text).slice(0, 4000);
  saveSettings({ vorlagen: v });
}
