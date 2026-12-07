// Noten (Schritt 4, Wünsche von Max, 2026-12-04).
// Fächer pro Klasse, je Fach mündlich + schriftlich mit einstellbarer Gewichtung.
// Mündlich: viele Einzelnoten. Schriftlich: Arbeiten, alle zählen gleich. Getrennt nach Halbjahren.

import * as vault from './vault.js';
import { schoolYear } from './schoolyear.js';
import { schultag } from './ferien.js';

// ---------- reine Hilfen (ohne Speicher, testbar) ----------

/** Notenskala von Max: 1+ bis 6. */
export const NOTEN = ['1+', '1', '1-', '2+', '2', '2-', '3+', '3', '3-', '4+', '4', '4-', '5+', '5', '5-', '6'];
/** „2+“ → 1,7, „2-“ → 2,3 (Plus/Minus = 0,3). */
export function wert(n) {
  if (!NOTEN.includes(n)) return null;
  const b = Number(n[0]);
  return Math.round((n.endsWith('+') ? b - 0.3 : n.endsWith('-') ? b + 0.3 : b) * 10) / 10;
}
export const mittel = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
/** Schnitt als Zahl, z. B. „2,4“ (Wunsch von Max: nur die Zahl). */
export const fmt = (x) => (x == null ? '–' : (Math.round(x * 10) / 10).toFixed(1).replace('.', ','));
/** Vorgabe Anteil mündlich in Prozent: Deutsch/Mathe 51, sonst 70. */
export const vorgabeMuendlich = (name) => (/deutsch|mathe/i.test(name || '') ? 51 : 70);

/**
 * Fächer-Vorschläge der Grundschule (Wunsch von Max, Gewichtung mündlich : schriftlich).
 * ab: erst ab dieser Jahrgangsstufe sinnvoll (Englisch ab Klasse 3).
 */
export const FACH_VORSCHLAEGE = [
  { name: 'Deutsch', wM: 51, farbe: 'rot' }, { name: 'Mathematik', wM: 51, farbe: 'blau' }, { name: 'Sachunterricht', wM: 70, farbe: 'gruen' },
  { name: 'Englisch', wM: 70, ab: 3, farbe: 'orange' }, { name: 'Sport', wM: 70, farbe: 'tuerkis' }, { name: 'Musik', wM: 70, farbe: 'lila' },
  { name: 'Kunst', wM: 70, farbe: 'gelb' }, { name: 'Religion', wM: 70, farbe: 'braun' }, { name: 'Ethik', wM: 70, farbe: 'pink' }
];

/**
 * Fächerfarben (Wunsch von Max: jedes Fach eine eigene Farbe; Deutsch rot, Mathe blau, Sachunterricht grün).
 * Eine feste Norm gibt es nicht; die übrigen sind gängige Heft-/Stundenplanfarben. ink = Schrift auf der vollen Farbe.
 */
export const FARBEN = {
  rot: { c: '#e5484d', ink: '#fff', name: 'Rot' }, blau: { c: '#3b6fe0', ink: '#fff', name: 'Blau' },
  gruen: { c: '#22a35a', ink: '#fff', name: 'Grün' }, orange: { c: '#f08c00', ink: '#1b2a41', name: 'Orange' },
  gelb: { c: '#ffc93c', ink: '#1b2a41', name: 'Gelb' }, tuerkis: { c: '#12a594', ink: '#fff', name: 'Türkis' },
  lila: { c: '#8e4ec6', ink: '#fff', name: 'Lila' }, pink: { c: '#d6409f', ink: '#fff', name: 'Pink' },
  braun: { c: '#a0703c', ink: '#fff', name: 'Braun' }, grau: { c: '#6b7a90', ink: '#fff', name: 'Grau' },
  // Erweiterung auf 14 Farben (Wunsch von Max)
  bordeaux: { c: '#9e2a4c', ink: '#fff', name: 'Bordeaux' }, sand: { c: '#d8b47e', ink: '#1b2a41', name: 'Sand' },
  hellgruen: { c: '#8cc63f', ink: '#1b2a41', name: 'Hellgrün' }, hellblau: { c: '#4cb3e6', ink: '#1b2a41', name: 'Hellblau' }
};
/** Anordnung in der Farbauswahl: 2 Reihen à 7, oben warm, unten kühl. */
export const PALETTE = ['rot', 'bordeaux', 'pink', 'orange', 'gelb', 'sand', 'braun', 'hellgruen', 'gruen', 'tuerkis', 'hellblau', 'blau', 'lila', 'grau'];
/** Vorgabe-Farbe für einen Fachnamen; unbekannte Fächer bekommen die erste noch freie Farbe. */
export function vorgabeFarbe(name, belegt = []) {
  const n = (name || '').trim().toLowerCase();
  const v = FACH_VORSCHLAEGE.find((x) => n && (x.name.toLowerCase() === n || (x.name === 'Mathematik' && /mathe/.test(n))));
  if (v) return v.farbe;
  return Object.keys(FARBEN).find((k) => !belegt.includes(k)) || 'grau';
}
/** Farbe eines Fachs (gespeichert oder Vorgabe). */
export const farbeVon = (f) => (f?.farbe && FARBEN[f.farbe] ? f.farbe : vorgabeFarbe(f?.name));
/** Vorschläge für eine Klasse: passend zur Stufe, ohne schon angelegte Fächer (Groß/klein egal). */
export function vorschlaege(stufe, vorhanden = []) {
  const da = new Set(vorhanden.map((n) => n.trim().toLowerCase()));
  return FACH_VORSCHLAEGE.filter((v) => (!v.ab || stufe >= v.ab) && !da.has(v.name.toLowerCase()));
}

/** Ende des 1. Halbjahrs (Vorgabe 31. Januar). */
export const halbjahrEndeVorgabe = (syId) => `${Number(syId) + 1}-01-31`;
export const halbjahr = (d, ende) => (d <= ende ? 1 : 2);
/**
 * Zählt eine Note im gerade laufenden Halbjahr mit? (Wunsch von Max)
 * 1. Halbjahr: nur Noten bis zum Halbjahresende. 2. Halbjahr: alle Noten des Schuljahres.
 */
export const zaehlt = (d, half, ende) => (half === 1 ? d <= ende : true);
/** Beschriftung des Zeitraums. */
// Wunsch von Max: nie nur „2. Halbjahr“ anzeigen, ab dem 2. Halbjahr immer „1. & 2. Halbjahr“
export const zeitraum = (half) => (half === 1 ? '1. Halbjahr' : '1. & 2. Halbjahr');

/** Nächster (dir = 1) bzw. vorheriger (dir = -1) Schultag; Wochenenden, Ferien und Feiertage werden übersprungen. dir = 0: d selbst oder der Schultag davor. */
export function werktag(d, dir = 0) {
  const t = new Date(`${d}T12:00:00`);
  const step = dir < 0 ? -1 : dir > 0 ? 1 : -1;
  if (dir) t.setDate(t.getDate() + dir);
  const s = () => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  for (let i = 0; i < 400 && !schultag(s()); i++) t.setDate(t.getDate() + step);
  return s();
}

/**
 * Schnitt eines Kindes in einem Fach.
 * m: Werte der mündlichen Noten, s: Werte der schriftlichen Arbeiten, wM: Anteil mündlich in Prozent.
 * Fehlt ein Teil, zählt nur der andere.
 */
export function schnitt(m, s, wM) {
  const a = mittel(m), b = mittel(s);
  const g = a != null && b != null ? (a * wM + b * (100 - wM)) / 100 : a ?? b;
  return { m: a, s: b, g };
}

// ---------- Speicher ----------
const sy = () => schoolYear().id;

// Fächer gehören zur Klasse und laufen über die Schuljahre weiter.
export const faecher = (classId) => vault.list('fach').filter((f) => f.classId === classId)
  .sort((a, b) => (a.order ?? a.created) - (b.order ?? b.created));
export const fach = (id) => vault.get('fach', id);
export function saveFach({ id, classId, name, wM, farbe }) {
  const old = id ? fach(id) : null;
  // Neues Fach kommt ans Ende, auch wenn die Fächer schon von Hand sortiert wurden
  const andere = old ? [] : faecher(classId);
  const order = andere.some((x) => x.order != null) ? Math.max(...andere.map((x) => x.order ?? 0)) + 1 : undefined;
  return vault.put('fach', {
    ...(old || { id: vault.uid(), classId, created: Date.now(), ...(order != null ? { order } : {}) }),
    name: String(name).trim().slice(0, 40), wM: Math.min(100, Math.max(0, Math.round(Number(wM)))),
    farbe: FARBEN[farbe] ? farbe : old?.farbe || vorgabeFarbe(name, andere.map(farbeVon))
  });
}
/** Reihenfolge der Fächer speichern (Halten und Ziehen, Wunsch von Max). */
export function ordneFaecher(ids) {
  ids.forEach((id, i) => { const f = fach(id); if (f && f.order !== i) vault.put('fach', { ...f, order: i }); });
}
/** Fach samt aller Noten und Arbeiten löschen; gibt zurück, was zum Rückgängigmachen nötig ist. */
export function removeFach(id) {
  const f = fach(id); if (!f) return null;
  const n = vault.list('note').filter((x) => x.fachId === id), a = vault.list('arbeit').filter((x) => x.fachId === id);
  n.forEach((x) => vault.remove('note', x.id)); a.forEach((x) => vault.remove('arbeit', x.id));
  vault.remove('fach', id);
  return { f, n, a };
}
export function restoreFach({ f, n, a }) {
  vault.put('fach', f); a.forEach((x) => vault.put('arbeit', x)); n.forEach((x) => vault.put('note', x));
}

// Noten und Arbeiten gehören zum Schuljahr.
export const noten = (fachId) => vault.list('note').filter((x) => x.fachId === fachId && x.sy === sy());
export const arbeiten = (fachId) => vault.list('arbeit').filter((x) => x.fachId === fachId && x.sy === sy())
  .sort((a, b) => a.d.localeCompare(b.d) || a.created - b.created);
export const arbeit = (id) => vault.get('arbeit', id);

export function addMuendlich({ classId, fachId, studentId, wert: w, d }) {
  return vault.put('note', { id: vault.uid(), classId, sy: sy(), fachId, studentId, art: 'm', wert: w, d, created: Date.now() });
}
export const removeNote = (id) => { const x = vault.get('note', id); if (x) vault.remove('note', id); return x; };
export const restoreNote = (x) => vault.put('note', x);

// Eine Leistung: art 's' = Arbeit (schriftlich), art 'm' = mündliche Leistung mit Titel (Wunsch von Max)
export function saveArbeit({ id, classId, fachId, title, d, art }) {
  const old = id ? arbeit(id) : null;
  const a = vault.put('arbeit', {
    ...(old || { id: vault.uid(), classId, sy: sy(), fachId, art: art === 'm' ? 'm' : 's', created: Date.now() }),
    title: String(title).trim().slice(0, 60), d
  });
  // Datum geändert: die Noten der Arbeit wandern mit (wichtig fürs Halbjahr)
  if (old && old.d !== d) vault.list('note').filter((x) => x.arbeitId === a.id).forEach((x) => vault.put('note', { ...x, d }));
  return a;
}
export function removeArbeit(id) {
  const a = arbeit(id); if (!a) return null;
  const n = vault.list('note').filter((x) => x.arbeitId === id);
  n.forEach((x) => vault.remove('note', x.id)); vault.remove('arbeit', id);
  return { a, n };
}
export function restoreArbeit({ a, n }) { vault.put('arbeit', a); n.forEach((x) => vault.put('note', x)); }

/** Note eines Kindes in einer Arbeit setzen (null = keine Note). */
export function setArbeitNote(a, studentId, w) {
  const old = vault.list('note').find((x) => x.arbeitId === a.id && x.studentId === studentId);
  if (!w) { if (old) vault.remove('note', old.id); return null; }
  return vault.put('note', {
    ...(old || { id: vault.uid(), classId: a.classId, sy: a.sy, fachId: a.fachId, studentId, art: a.art === 'm' ? 'm' : 's', arbeitId: a.id, created: Date.now() }),
    wert: w, d: a.d
  });
}
