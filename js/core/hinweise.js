// Hinweise (Schritt 5): klassenblick bemerkt, wenn sich etwas häuft – oder wenn jemand ein Lob verdient hat.
// An die Eltern geht nie etwas automatisch: Max entscheidet bei jedem Hinweis selbst (Mail-Vorschlag oder „ohne Mail erledigt“).
// Nach dem Erledigen startet die Zählung neu (nur Einträge nach dem Erledigen zählen).

import * as vault from './vault.js';
import { settings, saveSettings } from './model.js';
import { schultag, schultagVon, schultageZurueck, frei } from './ferien.js';
import { schoolYear, today } from './schoolyear.js';

// Vorgaben (mit Max abgestimmt am 2026-12-03); in den Einstellungen mit −/+ änderbar
export const REGELN = {
  ha: { name: 'Hausaufgaben', n: 3, w: 4 },
  mat: { name: 'Material', n: 3, w: 4 },
  beh: { name: 'Verhalten', n: 2, w: 2 },
  // Insgesamt (Wunsch von Max, 2026-12-05): Hausaufgaben, Material und Verhalten zusammen; Verhalten zählt doppelt.
  // Beispiel: 2 Hausaufgaben + 2 Material + 1 Verhalten = 6 Punkte. Meldet sich nur, wenn keine einzelne Regel schon greift.
  ges: { name: 'Insgesamt', n: 6, w: 4 },
  // Häufige einzelne Fehltage (Wunsch von Max, 2026-12-04): neutral, nur für die Lehrkraft, ohne Mail; standardmäßig aus.
  // Fehltage am Stück (z. B. eine Krankheitswoche) zählen als EIN Mal – so fallen vor allem einzelne Fehltage auf.
  abs: { name: 'Fehltage', n: 3, w: 4, an: false },
  // Lob steigt im Schuljahr an (Wunsch von Max): erstes Lob nach 15 Schultagen, danach je Lob 5 mehr (20, 25, 30), höchstens 30.
  // Am 1. August fangen alle wieder bei 15 an.
  lob: { name: 'Lob', tage: 15, plus: 5, max: 30 }
};
export const ARTEN = Object.keys(REGELN);
export const NEGATIV = ['ha', 'mat', 'beh']; // Fehlzeit zählt nicht als negativ
export const ZAEHLEN = [...NEGATIV, 'abs']; // Regeln „n Einträge in w Wochen“ (je Art)
export const AUFPASS = [...NEGATIV, 'ges']; // alles, was in eine Aufpassmail führt
export const PUNKTE = { ha: 1, mat: 1, beh: 2 }; // Gewicht für „Insgesamt“
export const LOB_PRO_TAG = 3; // höchstens 3 Lob-Karten am Tag, damit es sich verteilt (Wunsch von Max)
export const GRENZEN = { n: [1, 20], w: [1, 12], tage: [5, 40], plus: [0, 10], max: [5, 60] };

/** Schultage bis zum nächsten Lob: tage + plus × (Lobe in diesem Schuljahr), höchstens max. */
export const lobZiel = (r, bisher) => Math.min(r.tage + (r.plus ?? 0) * bisher, Math.max(r.max ?? r.tage, r.tage));

export function regeln() {
  const s = settings().hinweise || {};
  return Object.fromEntries(ARTEN.map((k) => [k, { an: true, ...REGELN[k], ...(s[k] || {}) }]));
}
export function saveRegel(k, patch) {
  const s = settings().hinweise || {};
  saveSettings({ hinweise: { ...s, [k]: { ...(s[k] || {}), ...patch } } });
}

// ---------- Datumsrechnung (JJJJ-MM-TT, ohne Zeitzonen-Ärger) ----------
const ms = (d) => { const [y, m, t] = d.split('-').map(Number); return Date.UTC(y, m - 1, t); };
const fromMs = (v) => new Date(v).toISOString().slice(0, 10);
export const plusTage = (d, n) => fromMs(ms(d) + n * 864e5);

/**
 * Reine Berechnung (testbar).
 * kids: Lernende; entries: Einträge (alle Arten); erledigt: Typ 'hinweis'; R: regeln(); heute; syStart: Beginn des Schuljahres.
 * Gibt [{ s, k, es, seit, tage }] zurück: es = die auslösenden Einträge (bei Lob leer).
 */
export function berechne(kids, entries, erledigt, R, heute, syStart) {
  const imJahr = entries.filter((e) => e.d >= syStart && e.d <= heute);
  // Erster Tag mit irgendeinem Eintrag in der Klasse = Schulbeginn für die Lob-Zählung (Ferien davor zählen nicht)
  const start = imJahr.reduce((m, e) => (e.d < m ? e.d : m), '9999');
  const out = [];
  for (const s of kids) {
    const meine = imJahr.filter((e) => e.studentId === s.id);
    const zuletzt0 = (k) => erledigt.filter((x) => x.studentId === s.id && x.k === k).reduce((m, x) => (x.d > m ? x.d : m), '');
    // Nach „Insgesamt“ fangen Hausaufgaben, Material und Verhalten wieder von vorn an (und umgekehrt je Art)
    const zuletzt = (k) => { const a = zuletzt0(k); if (!NEGATIV.includes(k)) return a; const b = zuletzt0('ges'); return b > a ? b : a; };
    const vorher = out.length;
    for (const k of ZAEHLEN) {
      const r = R[k]; if (!r.an) continue;
      const ab = schultageZurueck(heute, r.w * 5), seit = zuletzt(k); // w Wochen = w×5 Schultage, Ferien zählen nicht mit
      const es = meine.filter((e) => e.t === k && e.d > ab && e.d > seit).sort((a, b) => (a.d === b.d ? a.ts - b.ts : a.d < b.d ? -1 : 1));
      if (k === 'abs') { const bl = bloecke(es); if (bl.length >= r.n) out.push({ s, k, es, bloecke: bl }); continue; }
      if (es.length >= r.n) out.push({ s, k, es });
    }
    if (R.ges?.an && !out.slice(vorher).some((h) => NEGATIV.includes(h.k))) {
      const ab = schultageZurueck(heute, R.ges.w * 5);
      const es = meine.filter((e) => NEGATIV.includes(e.t) && e.d > ab && e.d > zuletzt(e.t)).sort((a, b) => (a.d === b.d ? a.ts - b.ts : a.d < b.d ? -1 : 1));
      const punkte = es.reduce((n, e) => n + PUNKTE[e.t], 0);
      if (punkte >= R.ges.n) out.push({ s, k: 'ges', es, punkte });
    }
    if (R.lob.an && start !== '9999') {
      const neg = meine.filter((e) => NEGATIV.includes(e.t)).reduce((m, e) => (e.d > m ? e.d : m), '');
      const fehlt = new Set(meine.filter((e) => e.t === 'abs').map((e) => e.d));
      const grenze = [neg, zuletzt('lob')].reduce((m, d) => (d > m ? d : m), '');
      let d = grenze ? plusTage(grenze, 1) : start; if (d < start) d = start;
      if (!schultag(d)) d = schultagVon(d, 1); // „seit“ zeigt den ersten Schultag (nicht Samstag)
      const seit = d; let tage = 0;
      for (; d <= heute; d = plusTage(d, 1)) if (schultag(d) && !fehlt.has(d)) tage++;
      const bisher = erledigt.filter((x) => x.studentId === s.id && x.k === 'lob' && x.d >= syStart).length;
      const ziel = lobZiel(R.lob, bisher);
      if (tage >= ziel) out.push({ s, k: 'lob', es: [], seit, tage, ziel, nr: bisher + 1 });
    }
  }
  return out;
}

/** Fehltage zu Blöcken zusammenfassen: nur direkt aufeinanderfolgende Tage = ein Block. Wochenende, Ferien oder Feiertag
 * dazwischen trennen (Wunsch von Max): Freitag krank und Montag wieder krank = 2 Mal. */
export function bloecke(es) {
  const tage = [...new Set(es.map((e) => e.d))].sort(), out = [];
  for (const d of tage) {
    const b = out[out.length - 1];
    if (b && plusTage(b.bis, 1) === d) { b.bis = d; b.n++; } else out.push({ von: d, bis: d, n: 1 });
  }
  return out;
}

// ---------- mit Speicher ----------
/** Ferien oder Feiertag heute? → { name, bis } (Wochenende zählt nicht als Pause). */
export function pause(heute) { const f = frei(heute); return f && f.art !== 'we' ? f : null; }
export const erledigtListe = (classId) => vault.list('hinweis').filter((x) => x.classId === classId);
export function aktiv(cls, kids, heute, syStart) {
  const ids = new Set(kids.map((s) => s.id));
  const es = vault.list('entry').filter((e) => ids.has(e.studentId));
  const erl = erledigtListe(cls.id);
  const hs = verteile(berechne(kids, es, erl, regeln(), heute, syStart), erl, heute);
  // In Ferien und an Feiertagen keine Aufpass- und Lobmails (Wunsch von Max); sie kommen am ersten Schultag danach.
  return pause(heute) ? hs.filter((h) => h.k === 'abs') : hs;
}
/**
 * Lob gleichmäßig verteilen: am Tag höchstens LOB_PRO_TAG Lob-Karten; wer am längsten ohne negativen Eintrag ist, kommt zuerst.
 * Schon heute erledigte Lob-Karten zählen mit, die nächsten kommen am nächsten Tag (Wunsch von Max).
 */
export function verteile(hs, erledigt, heute, max = LOB_PRO_TAG) {
  const frei = Math.max(0, max - erledigt.filter((x) => x.k === 'lob' && x.d === heute).length);
  const lobs = hs.filter((h) => h.k === 'lob').sort((a, b) => b.tage - a.tage).slice(0, frei);
  return hs.filter((h) => h.k !== 'lob' || lobs.includes(h));
}

/**
 * Hinweis erledigen. Alle Hinweise einer Karte bekommen dieselbe „gruppe“; die vorbereitete Mail
 * (Betreff, An, Text) wird mitgespeichert, damit später nachvollziehbar ist, was wann verschickt wurde (Wunsch von Max).
 */
export function erledige(h, heute, sy, mail, extra = {}) {
  return vault.put('hinweis', { id: vault.uid(), classId: h.s.classId, studentId: h.s.id, k: h.k, d: heute, ts: Date.now(), sy, mail: !!mail,
    daten: h.es.map((e) => e.d), tage: h.tage || 0, ...extra });
}
export const rueckgaengig = (x) => vault.remove('hinweis', x.id);

/** Erinnerung aus einer Liste ins Archiv „Erledigt“ (Wunsch von Max). vorher/vorherRem: Stand der Liste davor (für „Wieder öffnen“). */
export function erledigeErinnerung(L, heute, mail, extra = {}) {
  return vault.put('hinweis', { id: vault.uid(), classId: L.classId, studentId: '', k: 'erin', listId: L.id, titel: L.title,
    spaet: !!(L.due && L.due < heute), d: heute, ts: Date.now(), sy: schoolYear(heute).id, mail: !!mail,
    vorher: L.erinnertAm || '', vorherRem: L.reminded || 0, ...extra });
}

/**
 * Datenschutz (Wunsch von Max): Erledigtes samt aufbewahrtem Mail-Text wird ein Jahr nach Ende seines Schuljahres gelöscht.
 * Beispiel: Schuljahr 2025/26 endet am 31.7.2026 → gelöscht ab 1.8.2027.
 */
export const abgelaufen = (x, heute) => Number(x.sy) <= Number(schoolYear(heute).id) - 2;
export function aufraeumen(heute = today()) {
  const alt = vault.list('hinweis').filter((x) => abgelaufen(x, heute));
  alt.forEach((x) => vault.remove('hinweis', x.id));
  return alt.length;
}
vault.on((grund) => { if (grund === 'unlock') { try { aufraeumen(); } catch (e) { console.error(e); } } });
