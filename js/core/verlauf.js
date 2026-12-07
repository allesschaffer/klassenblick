// Verlauf je Kind (Wunsch von Max, 2026-12-04): alles aus einem Schuljahr auf einen Blick, für Elterngespräche.
// Oben Zahlen, darunter eine Liste (neueste oben). Enthält: Einträge, Aufpass- und Lobmails, fehlende Abgaben aus Listen.
// Noten und Tagesmail-Texte gehören bewusst nicht hinein (eigener Bereich bzw. doppelt).

import * as vault from './vault.js';
import { bloecke, AUFPASS } from './hinweise.js';
import { isDone } from './lists.js';
import { schoolYear, shiftYear } from './schoolyear.js';

export const ZAHLEN = [
  ['abs', 'Fehltage'], ['ha', 'Hausaufgaben'], ['mat', 'Material'], ['beh', 'Verhalten'],
  ['hin', 'Hinweise an die Eltern'], ['aufpass', 'Aufpassmails'], ['lob', 'Lobmails'], ['abgabe', 'Fehlende Abgaben']
];

/**
 * Reine Berechnung (testbar).
 * s: Kind; entries, hinweise, lists: alle Datensätze; kids: Lernende der Klasse (für „Liste erledigt?“); sy: Schuljahr; heute.
 * Gibt { zahlen, items } zurück. items: [{ art, d, ts, ... }], neueste zuerst.
 */
export function berechne(s, { entries, hinweise, lists, kids }, sy, heute) {
  const es = entries.filter((e) => e.studentId === s.id && e.d >= sy.start && e.d <= sy.end && e.d <= heute);
  const items = [];
  const zahlen = Object.fromEntries(ZAHLEN.map(([k]) => [k, 0]));

  // Fehltage am Stück als ein Eintrag (z. B. „3 Tage gefehlt“), gezählt werden die Tage
  const abs = es.filter((e) => e.t === 'abs');
  for (const b of bloecke(abs)) items.push({ art: 'abs', d: b.bis, von: b.von, bis: b.bis, n: b.n, ts: 0 });
  zahlen.abs = new Set(abs.map((e) => e.d)).size;
  for (const e of es) {
    if (e.t === 'abs') continue;
    zahlen[e.t]++;
    items.push({ art: e.t, d: e.d, ts: e.ts || 0, txt: e.txt || '', sent: !!e.sent });
  }

  // Aufpass- und Lobmails: eine Karte (gleiche „gruppe“) = ein Eintrag
  const meine = hinweise.filter((x) => x.studentId === s.id && x.sy === sy.id && x.d <= heute), gr = new Map();
  for (const x of meine) { const k = x.gruppe || x.id; if (!gr.has(k)) gr.set(k, []); gr.get(k).push(x); }
  for (const rs of gr.values()) {
    const x = rs.find((r) => r.text) || rs[0], mail = rs.some((r) => r.mail);
    const arten = [...new Set(rs.map((r) => r.k))];
    const art = arten.some((k) => AUFPASS.includes(k)) ? 'aufpass' : arten[0] === 'lob' ? 'lob' : 'blick';
    if (mail && art !== 'blick') zahlen[art]++;
    items.push({ art, d: x.d, ts: Math.max(...rs.map((r) => r.ts || 0)), mail, arten, x, rs });
  }

  // Listen: noch offen, nicht abgegeben (Liste abgeschlossen) oder nach der Frist abgegeben
  for (const L of lists) {
    if (L.sy !== sy.id || !(L.members || []).includes(s.id)) continue;
    const hat = (L.done || []).includes(s.id), am = L.doneAt?.[s.id] || '';
    let st = '';
    if (!hat) st = isDone(L, kids) ? 'nicht' : L.due && L.due < heute ? 'spaet' : 'offen';
    else if (L.due && am > L.due) st = 'nach';
    if (!st) continue;
    zahlen.abgabe++;
    const d = st === 'nach' ? am : L.due && L.due <= heute ? L.due : new Date(L.created).toISOString().slice(0, 10);
    items.push({ art: 'abgabe', d, ts: L.created || 0, st, titel: L.title, due: L.due || '', am });
  }

  items.sort((a, b) => (a.d === b.d ? b.ts - a.ts : a.d < b.d ? 1 : -1));
  return { zahlen, items };
}

/**
 * Kurze Zeile für die Lernenden-Liste (Wunsch von Max): Kontakt mit den Eltern in diesem Schuljahr.
 * Mails = Tage mit Tagesmail + Aufpass- und Lobmails. gespraeche: Elterngespräche des Kindes in diesem Schuljahr.
 */
export function kontaktZeile(v, gespraeche) {
  const tage = new Set(v.items.filter((it) => it.sent).map((it) => it.d)).size;
  const mails = tage + (v.zahlen.aufpass || 0) + (v.zahlen.lob || 0);
  const fertig = gespraeche.filter((g) => g.fertig).sort((a, b) => (b.datum || '').localeCompare(a.datum || ''));
  const datum = (d) => { const [y, m, t] = d.split('-').map(Number); return `${t}.${m}.${y}`; };
  const teile = [mails ? `${mails} ${mails === 1 ? 'Mail' : 'Mails'} an die Eltern` : 'Noch keine Mail an die Eltern',
    fertig.length ? `${fertig.length} ${fertig.length === 1 ? 'Elterngespräch' : 'Elterngespräche'}, zuletzt am ${datum(fertig[0].datum)}` : 'noch kein Elterngespräch'];
  if (gespraeche.some((g) => !g.fertig)) teile.push('Gespräch vorbereitet');
  return teile.join(' · ');
}

// ---------- mit Speicher ----------
const daten = (classId) => ({ entries: vault.list('entry'), hinweise: vault.list('hinweis'), lists: vault.list('list').filter((L) => L.classId === classId) });

export function fuer(s, kids, sy, heute) { return berechne(s, { ...daten(s.classId), kids }, sy, heute); }

/** Gibt es für das vorige Schuljahr noch etwas zu zeigen? */
export function vorjahr(s, kids, heute) {
  const sy = shiftYear(schoolYear(heute), -1);
  return fuer(s, kids, sy, heute).items.length ? sy : null;
}
