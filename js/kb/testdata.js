// Beispielklasse mit ausgedachten Lernenden zum Ausprobieren. Keine echten Personen.
import * as M from '../core/model.js';
import { schoolYear, today } from '../core/schoolyear.js';
import * as G from '../core/grades.js';
import * as E from '../core/entries.js';
import * as Lists from '../core/lists.js';
import * as H from '../core/hinweise.js';
import * as GS from '../core/gespraech.js';
import { erhebe } from './gespraech.js';
import * as Ferien from '../core/ferien.js';
import * as vault from '../core/vault.js';
import { shiftYear } from '../core/schoolyear.js';
import { recipients, nachfassenText, hinweisText, reminderText, reminderSubject, VORLAGEN } from './rueckmeldung.js';

const KIDS = [
  ['Mila', 'Muster'], ['Leo', 'Beispiel'], ['Emma', 'Probe'], ['Noah', 'Test'], ['Lina', 'Sonnenschein'], ['Ben', 'Kastanie'],
  ['Ida', 'Wolke'], ['Finn', 'Regenbogen'], ['Mia', 'Apfelbaum'], ['Paul', 'Kreide'], ['Ella', 'Tafel'], ['Emil', 'Füller']
];

export function testClass() {
  const cls = M.saveClass({ kuerzel: 'a', name: 'Beispielklasse', stufe: 3, test: true });
  const sy = schoolYear();
  const kids = KIDS.map(([vorname, nachname], i) => {
    // Ein Kind hat heute Geburtstag, damit der Hinweis sichtbar wird
    // Leo hat heute Geburtstag, Mia morgen – damit beide Geburtstags-Hinweise sichtbar sind
    // (bezogen auf den angezeigten Schultag – am Wochenende zeigt klassenblick den Freitag)
    const d = new Date(`${Ferien.schultagVon(today(), 0)}T12:00:00`); if (i === 8) d.setDate(d.getDate() + 1);
    // Die übrigen bekommen Geburtstage verteilt übers Jahr (für die Infozeile im Profil, z. B. „Geburtstag in 12 Tagen“);
    // nie heute oder morgen, damit oben nur die beiden Hinweise von Leo und Mia stehen
    const andere = ![1, 8, 5, 11].includes(i); // Ben und Emil ohne Geburtstag, wie im echten Leben
    if (andere) d.setDate(d.getDate() + (i === 2 ? 12 : 30 + i * 29)); // Emma in 12 Tagen
    const jahr = i === 1 || i === 8 ? Number(sy.id) - 7 : d.getFullYear() - 9;
    const geb = i === 1 || i === 8 || andere ? `${jahr}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
    return M.saveStudent({ classId: cls.id, vorname, nachname, mail1: `eltern.${vorname.toLowerCase()}@example.org`, mail2: '', geburtstag: geb, photo: '' });
  });
  beispielNoten(cls, kids, sy);
  beispielEintraege(kids);
  return cls;
}

// Erfundene Noten zum Ausprobieren (Wunsch von Max): Deutsch mit 6, Mathematik mit 12 Leistungen,
// abwechselnd mündlich und schriftlich, verteilt von Mitte September bis gestern (nur Werktage).
const LEISTUNGEN = {
  Deutsch: ['Vortrag Lieblingstier', 'Diktat Herbst', 'Lesen mit Betonung', 'Lernkontrolle Wortarten', 'Gedicht vortragen', 'Aufsatz Bildergeschichte'],
  Mathematik: ['Kopfrechnen', 'Lernkontrolle Zahlenraum 1000', 'Mitarbeit Geometrie', 'Lernkontrolle Addition', 'Rechengeschichte vortragen', 'Lernkontrolle Subtraktion',
    'Einmaleins-Abfrage', 'Lernkontrolle Geometrie', 'Mitarbeit Sachaufgaben', 'Lernkontrolle Einmaleins', 'Tafelrechnen', 'Lernkontrolle Größen']
};
function beispielNoten(cls, kids, sy) {
  const plus = (iso, n) => { const t = new Date(`${iso}T12:00:00`); t.setDate(t.getDate() + n); return t.toISOString().slice(0, 10); };
  const von = plus(sy.start, 45), bis = G.werktag(today(), -1);
  const tage = Math.max(1, (new Date(`${bis}T12:00:00`) - new Date(`${von}T12:00:00`)) / 864e5);
  // feste „Zufallszahlen“, damit die Beispielklasse immer gleich aussieht
  let seed = 7; const zufall = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  const niveau = kids.map(() => 1.4 + zufall() * 2.4); // jedes Kind hat ein eigenes Leistungsniveau
  for (const [name, titel] of Object.entries(LEISTUNGEN)) {
    const v = G.FACH_VORSCHLAEGE.find((x) => x.name === name);
    const f = G.saveFach({ classId: cls.id, name, wM: v.wM, farbe: v.farbe });
    titel.forEach((title, i) => {
      const d = G.werktag(plus(von, Math.round((tage * i) / Math.max(1, titel.length - 1))), 0);
      const a = G.saveArbeit({ classId: cls.id, fachId: f.id, title, d, art: i % 2 ? 's' : 'm' });
      kids.forEach((k, j) => {
        if (i % 2 === 0 && zufall() < 0.08) return; // mal fehlt jemand bei einer mündlichen Note
        const w = Math.min(6, Math.max(0.7, niveau[j] + (zufall() - 0.5) * 1.6));
        const n = G.NOTEN.reduce((b, x) => (Math.abs(G.wert(x) - w) < Math.abs(G.wert(b) - w) ? x : b));
        G.setArbeitNote(a, k.id, n);
      });
    });
  }
  // Ein Fach ohne Noten: zeigt im Profil unter „Leistungen“ den leeren Graphen (Wunsch von Max)
  const su = G.FACH_VORSCHLAEGE.find((x) => x.name === 'Sachunterricht');
  if (su) G.saveFach({ classId: cls.id, name: su.name, wM: su.wM, farbe: su.farbe });
}

// Beispielklasse zeigt JEDE Funktion (Wunsch von Max, 2026-12-05): Aufpassen (einzeln, mehrere, Insgesamt), Loben,
// Im Blick (Fehltage), Erinnern (normal und dringend), Archiv „Erledigt“ mit Mails, Tagesmail heute, Sofort-Hinweis,
// Geburtstage, Listen (offen, überfällig, ohne Frist, zu spät, nicht abgegeben), Verlauf mit Vorjahr.
// Alle Daten zählen in Schultagen rückwärts von heute, damit es an jedem Schultag passt.
function beispielEintraege(kids) {
  const classId = kids[0].classId, R = H.regeln(), sy = schoolYear(), vj = shiftYear(sy, -1);
  const t0 = Ferien.schultagVon(today(), 0);               // heutiger (bzw. letzter) Schultag
  const sd = (n) => Ferien.schultageZurueck(t0, n);       // n Schultage vorher
  const vor = (n) => { let x = t0; for (let i = 0; i < n; i++) x = Ferien.schultagVon(x, 1); return x; }; // n Schultage später
  const ts = (d, h = 10) => new Date(`${d}T${String(h).padStart(2, '0')}:00:00`).getTime();
  const k = (i) => kids[i];
  const neu = [];
  const add = (i, t, d, txt = '') => { const e = E.add(k(i), d, t, txt); vault.put('entry', { ...e, ts: ts(d, 9) }); neu.push({ ...e, ts: ts(d, 9) }); return e; };
  const viele = (i, t, ns, txts = []) => ns.map((n, j) => add(i, t, sd(n), txts[j] || ''));
  const B = { stoert: 'hat den Unterricht mehrfach gestört.', regeln: 'hat sich nicht an die Gesprächsregeln gehalten.', streit: 'war in der Pause in einen Streit verwickelt.', auftrag: 'hat Arbeitsaufträge nicht erledigt.' };

  // Fehltage-Hinweis („Im Blick“) ist sonst aus – in der Beispielklasse einschalten, damit man ihn sieht
  H.saveRegel('abs', { an: true });

  // 0 Mila: Aufpassen mit Hausaufgaben, Material und Verhalten (Verhalten heute → ersetzt die Tagesmail); früher schon eine Aufpassmail
  const milaAlt = [...viele(0, 'ha', [26, 29, 33]), ...viele(0, 'mat', [27, 31, 35])];
  viele(0, 'ha', [2, 7, 12]); viele(0, 'mat', [3, 9, 16]); viele(0, 'beh', [6, 0], [B.auftrag, B.regeln]);
  // 1 Leo: Geburtstag heute, ein Hausaufgaben-Eintrag
  viele(1, 'ha', [14]);
  // 2 Emma: Material dreimal, das dritte Mal heute → Sofort-Hinweis beim Eintragen
  viele(2, 'mat', [11, 5, 0]);
  // 3 Noah: „Insgesamt“ (2 Hausaufgaben + 2 Material + 1 Verhalten doppelt = 6 Punkte)
  viele(3, 'ha', [4, 13]); viele(3, 'mat', [8, 15]); viele(3, 'beh', [10], [B.streit]);
  // 4 Lina: Verhalten zweimal; früher einmal „ohne Mail erledigt“
  const linaAlt = viele(4, 'beh', [25, 23], [B.stoert, B.streit]);
  viele(4, 'beh', [5, 1], [B.stoert, B.streit]);
  // 5 Ben: Hausaufgaben heute (zählt still für die Hinweise), ein Fehltag
  viele(5, 'ha', [0]); viele(5, 'abs', [6]);
  // 6 Ida: Material einmal
  viele(6, 'mat', [12]);
  // 7 Finn: Tagesmail heute (Verhalten + Hinweis an die Eltern), früher schon ein Hinweis
  viele(7, 'beh', [0], [B.stoert]); viele(7, 'hin', [0, 12], [E.BST_START.hin[1], E.BST_START.hin[2]]);
  // 8 Mia: Lob; Geburtstag morgen; Verlauf mit Vorjahr
  // 9 Paul: hatte schon eine Lobmail → jetzt das 2. Lob; ein Fehltag
  viele(9, 'abs', [30]);
  // 10 Ella: fehlt heute, sonst Lob
  viele(10, 'abs', [0]);
  // 11 Emil: einzelne Fehltage („Im Blick“), früher schon einmal zur Kenntnis genommen; ein Hausaufgaben-Eintrag
  const emilAlt = viele(11, 'abs', [32, 34, 38]);
  viele(11, 'abs', [2, 7, 8, 9, 13]); viele(11, 'ha', [10]);

  // Vorjahr (für den Umschalter im Verlauf)
  const vd = (md) => Ferien.schultagVon(`${sy.id}-${md}`, 0);
  [[8, 'ha', '03-10'], [8, 'ha', '03-17'], [8, 'beh', '05-06', B.regeln], [8, 'abs', '02-03'], [8, 'abs', '02-04'], [0, 'mat', '04-21'], [0, 'beh', '06-09', B.stoert]]
    .forEach(([i, t, md, txt]) => add(i, t, vd(md), txt || ''));

  E.markSent(neu.filter((e) => e.t !== 'abs' && e.d < t0)); // alles vor heute gilt als gemeldet

  // ---------- Archiv „Erledigt“ (mit den Mails, wie sie rausgingen) ----------
  const arch = (x) => vault.put('hinweis', { id: vault.uid(), classId, daten: [], tage: 0, sy: sy.id, ...x, ts: ts(x.d, 11) });
  const an = (s) => recipients(s);
  { const d = sd(24), s = k(0), g = vault.uid(), es = (t) => milaAlt.filter((e) => e.t === t);
    const text = nachfassenText(s, [{ s, k: 'ha', es: es('ha') }, { s, k: 'mat', es: es('mat') }], R, [], VORLAGEN.nachfassen.text, '', d);
    arch({ studentId: s.id, k: 'ha', d, mail: true, gruppe: g, daten: es('ha').map((e) => e.d), betreff: `Rückmeldung zu ${s.vorname}`, an: an(s), text });
    arch({ studentId: s.id, k: 'mat', d, mail: true, gruppe: g, daten: es('mat').map((e) => e.d)}); }
  arch({ studentId: k(4).id, k: 'beh', d: sd(22), mail: false, daten: linaAlt.map((e) => e.d) });
  arch({ studentId: k(11).id, k: 'abs', d: sd(30), mail: false, daten: emilAlt.map((e) => e.d) });
  { const s = k(9), d = sd(20);
    arch({ studentId: s.id, k: 'lob', d, mail: true, tage: 15, betreff: 'Gute Nachrichten aus der Schule', an: an(s), text: hinweisText({ s, tage: 15 }, R.lob, VORLAGEN.lob.text) }); }
  { const s = k(8), d = vd('06-15');
    arch({ studentId: s.id, k: 'lob', d, sy: vj.id, mail: true, tage: 15, betreff: 'Gute Nachrichten aus der Schule', an: an(s), text: hinweisText({ s, tage: 15 }, R.lob, VORLAGEN.lob.text) }); }

  // ---------- Listen ----------
  const liste = (title, due, fehlen, extra = {}, alterTage = 20) => {
    const L = Lists.create({ classId, title, due }, kids);
    const doneAt = {}, done = kids.filter((_, i) => !fehlen.includes(i)).map((s) => { doneAt[s.id] = extra.am || (due && due < t0 ? Ferien.schultagVon(due, -1) : t0); return s.id; });
    return Lists.save({ ...L, done, doneAt, created: ts(sd(alterTage)), ...extra.L });
  };
  // Erinnerung (Frist in 2 Schultagen) und Dringende Erinnerung (Frist vorbei)
  liste('Elternbrief Weihnachtsfeier', vor(2), [0, 3, 8], {}, 6);
  liste('Geld Theaterfahrt', sd(3), [0, 8], {}, 10);
  // ohne Frist
  liste('Lesepass zurück', '', [2, 5, 8], {}, 4);
  // erledigt, Mila zu spät abgegeben; dazu eine Dringende Erinnerung im Archiv
  const L4 = liste('Einverständnis Ausflug', sd(12), [], { am: sd(13) }, 18);
  { const dm = sd(11), da = { ...L4.doneAt, [k(0).id]: sd(9) };
    const fehlten = [k(0)];
    arch({ studentId: '', k: 'erin', listId: L4.id, titel: L4.title, spaet: true, d: dm, mail: true, offen: fehlten.length,
      betreff: reminderSubject(L4, dm), an: fehlten.flatMap(an), text: reminderText(L4, null, dm), vorher: '', vorherRem: 0 });
    Lists.save({ ...L4, doneAt: da, reminded: ts(dm, 11), erinnertAm: dm }); }
  // abgeschlossen, Mila hat nicht abgegeben; Erinnerung damals ohne Mail erledigt
  const L5 = liste('Fotos Klassenfahrt', sd(25), [0], { L: { closed: true } }, 30);
  arch({ studentId: '', k: 'erin', listId: L5.id, titel: L5.title, spaet: false, d: sd(27), mail: false, offen: 1, vorher: '', vorherRem: 0 });
  Lists.save({ ...Lists.get(L5.id), erinnertAm: sd(27) });

  // ---------- Elterngespräch: Mila hatte vor einigen Wochen schon eins (abgeschlossen, mit Unterschriften) ----------
  { const s = k(0), d = sd(19), daten = erhebe(s, d);
    const schrift = (x0, w, h0, seed) => { // erfundene Unterschrift als Striche
      const a = [], b = [];
      for (let i = 0; i <= 60; i++) { const t = i / 60; a.push([Math.round(x0 + t * w), Math.round(h0 + Math.sin(t * 13 + seed) * 34 * (1 - t * 0.4) + Math.sin(t * 41 + seed) * 9)]); }
      for (let i = 0; i <= 12; i++) b.push([Math.round(x0 + 10 + (i / 12) * w * 0.85), Math.round(h0 + 58 - i * 1.5)]);
      return [a, b];
    };
    GS.speichere({ ...GS.neu(s, sy.id, d), datum: d, teilnehmer: 'Frau und Herr Muster', fertig: true, fertigAm: d, daten,
      staerken: ['Hat das Material immer dabei', 'Mathematik: die Noten werden stärker'],
      felder: [daten.vorschlaege.felder[0] || 'Hausaufgaben regelmäßig erledigen', 'Sich im Unterricht an die Gesprächsregeln halten'],
      notizen: 'Die Eltern berichten, dass Mila nachmittags oft müde ist.\nHausaufgaben werden ab jetzt direkt nach dem Mittagessen erledigt.',
      vereinbarungen: [{ text: 'Die Eltern schauen täglich ins Hausaufgabenheft.', wer: ['Eltern'] }, { text: 'Mila meldet sich, bevor sie etwas sagt.', wer: ['Kind'] },
        { text: 'Kurze Rückmeldung zum Verhalten jeden Freitag.', wer: ['Lehrkraft'] }],
      sig: { eltern: [...schrift(60, 420, 110, 1), ...schrift(660, 380, 115, 4)], lehrkraft: schrift(60, 440, 110, 2), kind: [] } }); }
  // Noah: Entwurf von heute – Entwicklungsfelder aus dem Katalog, passende Bausteine, Kind unterschreibt mit
  { const s = k(3);
    GS.speichere({ ...GS.neu(s, sy.id, t0), teilnehmer: 'Frau Beispiel',
      felder: ['Streit friedlich lösen', 'Konzentration und Aufmerksamkeit im Unterricht'],
      notizen: 'Noah erzählt, dass es in der Pause oft um den Fußball geht.\nDie Eltern wünschen sich eine kurze Rückmeldung, wenn es Streit gab.',
      vereinbarungen: [{ text: 'Bei Streit geht Noah weg und holt sich Hilfe bei einer Lehrkraft oder Pausenaufsicht.', wer: ['Kind'] }],
      kindFeld: true }); }
}
