// Elterngespräch (Wunsch von Max, 2026-12-05): ein Dashboard je Gespräch – Zahlen, Stärken, Entwicklungsfelder,
// Noten, weitere Einträge, Vereinbarungen und Unterschriften. Nach dem Abschluss ist es fest (nur noch ansehen)
// und bleibt gespeichert, bis das Kind oder die Klasse gelöscht wird.
// Reine Rechenfunktionen oben (testbar), Speicher unten.

import * as vault from './vault.js';
import { schultageZurueck } from './ferien.js';

export const fmt = (x) => (x == null ? '–' : (Math.round(x * 10) / 10).toFixed(1).replace('.', ','));
const kurz = (d) => { const [, m, t] = d.split('-').map(Number); return `${t}.${m}.`; };

/** Notentrend: zweite Hälfte der Noten gegen die erste (kleiner = besser). Ab 4 Noten, sonst null. */
export function trend(ns, wert) {
  const v = ns.map((x) => wert(x.wert)).filter((x) => x != null);
  if (v.length < 4) return null;
  const h = Math.floor(v.length / 2), a = v.slice(0, h), b = v.slice(v.length - h);
  const d = b.reduce((s, x) => s + x, 0) / b.length - a.reduce((s, x) => s + x, 0) / a.length;
  return d <= -0.3 ? 'besser' : d >= 0.3 ? 'schlechter' : 'gleich';
}

/**
 * Zahlen fürs Gespräch aus dem Verlauf (items/zahlen aus core/verlauf.js): Schuljahr gesamt und die letzten 4 Wochen.
 * Gibt { zahlen, neu, beispiele } zurück.
 */
export function kennzahlen(v, heute) {
  const ab = schultageZurueck(heute, 20);
  const neu = {};
  for (const it of v.items) {
    if (it.d <= ab) continue;
    const k = it.art === 'abs' ? 'abs' : it.art;
    neu[k] = (neu[k] || 0) + (it.art === 'abs' ? it.n : it.art === 'aufpass' || it.art === 'lob' ? (it.mail ? 1 : 0) : 1);
  }
  return { zahlen: v.zahlen, neu };
}

/**
 * Vorschläge für Stärken und Entwicklungsfelder (Max wählt aus und ergänzt eigene).
 * v: Verlauf { zahlen, items }; faecher: [{ name, r:{m,s,g}, trend }].
 */
export function vorschlaege(v, faecher) {
  const z = v.zahlen, st = [], fe = [];
  const daten = (art) => v.items.filter((it) => it.art === art).map((it) => it.d).sort().reverse();
  for (const f of faecher) {
    if (f.r.g != null && f.r.g <= 2.5) st.push(`${f.name}: gute Leistungen (gesamt ${fmt(f.r.g)})`);
    if (f.trend === 'besser') st.push(`${f.name}: die Noten werden stärker`);
    if (f.r.g != null && f.r.g >= 3.5) fe.push(`${f.name}: Leistungen stärken (gesamt ${fmt(f.r.g)})`);
    if (f.trend === 'schlechter') fe.push(`${f.name}: die Noten werden schwächer`);
  }
  if (z.lob) st.push(z.lob === 1 ? 'Hat in diesem Schuljahr eine Lobmail bekommen' : `Hat in diesem Schuljahr ${z.lob} Lobmails bekommen`);
  if (!z.ha) st.push('Hat die Hausaufgaben immer dabei');
  if (!z.mat) st.push('Hat das Material immer dabei');
  if (!z.beh) st.push('Keine Einträge zum Verhalten');
  if (z.abs <= 2) st.push('Ist fast immer da');
  if (z.ha >= 3) fe.push(`Hausaufgaben: ${z.ha}-mal vergessen (zuletzt ${kurz(daten('ha')[0])})`);
  if (z.mat >= 3) fe.push(`Material: ${z.mat}-mal nicht dabei (zuletzt ${kurz(daten('mat')[0])})`);
  if (z.beh >= 2) fe.push(`Verhalten: ${z.beh} Einträge in diesem Schuljahr`);
  const einzeln = v.items.filter((it) => it.art === 'abs').length;
  if (einzeln >= 3) fe.push(`Fehltage: ${z.abs} Tage, davon ${einzeln}-mal neu gefehlt`);
  if (z.abgabe) fe.push(`Abgaben aus Listen: ${z.abgabe} fehlen oder kamen zu spät`);
  return { staerken: st, felder: fe };
}

/** Vorschläge für Vereinbarungen passend zu den Entwicklungsfeldern (antippen übernimmt sie). */
export function vereinbarungsIdeen(v) {
  const z = v.zahlen, out = [];
  if (z.ha) out.push({ text: 'Die Eltern schauen täglich ins Hausaufgabenheft.', wer: ['Eltern'] });
  if (z.mat) out.push({ text: 'Den Ranzen am Abend gemeinsam packen.', wer: ['Kind', 'Eltern'] });
  if (z.beh) out.push({ text: 'Kurze Rückmeldung zum Verhalten jeden Freitag.', wer: ['Lehrkraft'] });
  if (z.abgabe) out.push({ text: 'Elternbriefe am selben Tag unterschreiben und mitgeben.', wer: ['Eltern'] });
  out.push({ text: 'Wir sprechen in sechs Wochen wieder miteinander.', wer: ['Lehrkraft', 'Eltern'] });
  return out;
}

/** Weitere Einträge, zusammengefasst mit den gewichtigsten Beispielen (neueste zuerst, höchstens 3). */
export function weitere(v) {
  const it = (art) => v.items.filter((x) => x.art === art);
  const out = [];
  const beh = it('beh');
  if (beh.length) out.push({ k: 'beh', titel: 'Verhalten', zahl: beh.length, text: `${beh.length} ${beh.length === 1 ? 'Eintrag' : 'Einträge'}`, bsp: beh.slice(0, 3).map((x) => `${kurz(x.d)}: ${x.txt}`) });
  for (const [k, titel] of [['ha', 'Hausaufgaben'], ['mat', 'Material']]) {
    const xs = it(k); if (!xs.length) continue;
    out.push({ k, titel, zahl: xs.length, text: `${xs.length}-mal vergessen`, bsp: [`am ${xs.slice(0, 6).map((x) => kurz(x.d)).reverse().join(', ')}`] });
  }
  const abs = it('abs');
  if (abs.length) {
    const lang = abs.reduce((m, x) => (x.n > m.n ? x : m), abs[0]);
    out.push({ k: 'abs', titel: 'Fehltage', zahl: v.zahlen.abs, text: `${v.zahlen.abs} ${v.zahlen.abs === 1 ? 'Tag' : 'Tage'}, ${abs.length}-mal neu gefehlt`,
      bsp: lang.n > 1 ? [`am längsten ${lang.n} Tage am Stück (${kurz(lang.von)} bis ${kurz(lang.bis)})`] : [] });
  }
  const hin = it('hin');
  if (hin.length) out.push({ k: 'hin', titel: 'Hinweise an die Eltern', zahl: hin.length, text: `${hin.length} ${hin.length === 1 ? 'Hinweis' : 'Hinweise'}`, bsp: hin.slice(0, 3).map((x) => `${kurz(x.d)}: ${x.txt}`) });
  const ab = it('abgabe');
  if (ab.length) out.push({ k: 'abgabe', titel: 'Abgaben aus Listen', zahl: ab.length, text: `${ab.length} offen oder zu spät`,
    bsp: ab.slice(0, 3).map((x) => `${x.titel}: ${{ offen: 'fehlt noch', spaet: 'fehlt noch, Frist vorbei', nicht: 'nicht abgegeben', nach: 'zu spät abgegeben' }[x.st]}`) });
  const mails = v.items.filter((x) => (x.art === 'aufpass' || x.art === 'lob') && x.mail);
  if (mails.length) out.push({ k: 'mail', titel: 'Mails an die Eltern', zahl: mails.length, text: `${mails.length} ${mails.length === 1 ? 'Mail' : 'Mails'}`,
    bsp: mails.slice(0, 3).map((x) => `${kurz(x.d)}: ${x.art === 'lob' ? 'Lobmail' : 'Aufpassmail'}`) });
  return out;
}

// ---------- Katalog: Stärken (Wunsch von Max, 2026-12-05) ----------
// Zuerst kleine Stärken, die fast jedes Kind zeigt – damit auch bei schwächeren Kindern das Gespräch positiv beginnt.
export const STAERKEN = [
  { bereich: 'Kleine Stärken (passen fast immer)', kurz: 'Kleine Stärken', items: [
    'Kommt gern in die Schule', 'Begrüßt freundlich', 'Ist hilfsbereit, wenn man es fragt', 'Hat gute Ideen',
    'Ist neugierig und fragt nach', 'Freut sich über Lob', 'Kann gut erzählen', 'Hat Humor und bringt andere zum Lachen',
    'Lässt sich gut ermutigen', 'Gibt sich bei Lieblingsthemen große Mühe', 'Hält sich an Absprachen mit der Lehrkraft',
    'Hilft gern beim Aufräumen oder bei Diensten', 'Ist ehrlich, wenn etwas passiert ist', 'Beruhigt sich wieder und macht weiter',
    'Kann sich entschuldigen', 'Geht freundlich mit Tieren und der Natur um', 'Ist sportlich und bewegt sich gern',
    'Malt, bastelt oder baut gern', 'Singt oder musiziert gern', 'Hat ein Hobby, für das es sich begeistert',
    'Kennt sich in einem Thema richtig gut aus', 'Hat Freundinnen und Freunde in der Klasse', 'Kümmert sich um jüngere oder neue Kinder',
    'Nimmt Hilfe an', 'Hat Fortschritte gemacht, auch wenn sie klein sind', 'Ist pünktlich', 'Hat das Material meistens dabei'] },
  { bereich: 'Persönlichkeit', items: [
    'Ist fröhlich und offen', 'Ist ausgeglichen und ruhig', 'Ist selbstbewusst', 'Traut sich Neues zu', 'Ist zuverlässig',
    'Hat ein gutes Gespür für andere', 'Ist kreativ und fantasievoll', 'Ist ehrgeizig', 'Ist geduldig', 'Ist mutig und sagt die eigene Meinung'] },
  { bereich: 'Miteinander', items: [
    'Ist ein guter Freund oder eine gute Freundin', 'Hält sich an die Klassenregeln', 'Löst Streit mit Worten', 'Hört anderen zu',
    'Teilt und wechselt sich ab', 'Arbeitet gut im Team', 'Tröstet andere', 'Setzt sich für andere ein', 'Ist fair beim Spielen',
    'Akzeptiert ein Nein', 'Übernimmt gern Verantwortung (Dienste, Klassensprecher)', 'Ist höflich zu Erwachsenen'] },
  { bereich: 'Arbeiten und Lernen', items: [
    'Arbeitet konzentriert', 'Arbeitet sorgfältig und ordentlich', 'Arbeitet selbstständig', 'Arbeitet zügig', 'Bleibt dran, auch wenn es schwer ist',
    'Beteiligt sich gern am Unterricht', 'Stellt gute Fragen', 'Erledigt die Hausaufgaben zuverlässig', 'Hat eine schöne Heftführung',
    'Kann gut erklären', 'Lernt aus Fehlern', 'Hat ein gutes Gedächtnis', 'Plant die eigene Arbeit gut', 'Ist gut organisiert'] },
  { bereich: 'Fächer und Interessen', kurz: 'Fächer', items: [
    'Liest gern', 'Liest flüssig', 'Schreibt gern Geschichten', 'Hat eine schöne Schrift', 'Hat einen großen Wortschatz',
    'Spricht mehrere Sprachen', 'Rechnet sicher im Kopf', 'Denkt logisch', 'Löst gern Knobelaufgaben', 'Interessiert sich für Natur und Technik',
    'Weiß viel über die Welt',
    'Hat Freude an Englisch', 'Geht sicher mit Computer und Tablet um'] },
  { bereich: 'Kreativ und aktiv', items: [
    'Ist geschickt mit den Händen', 'Ist musikalisch', 'Ist künstlerisch begabt', 'Ist sportlich begabt', 'Tanzt gern',
    'Spielt gern Theater oder schlüpft in Rollen', 'Erfindet eigene Spiele oder Geschichten', 'Baut und konstruiert gern (z. B. Lego)',
    'Hat ein gutes Rhythmusgefühl', 'Ist ausdauernd beim Sport', 'Ist geschickt mit dem Ball', 'Hat Freude am Experimentieren',
    'Gestaltet Plakate und Hefte schön', 'Kann gut fotografieren oder filmen'] }
];

// ---------- Katalog: Entwicklungsfelder in der Grundschule mit passenden Vereinbarungen ----------
// Wunsch von Max (2026-12-05): Vereinbarungs-Bausteine passend zu den gewählten Entwicklungsfeldern.
// such: woran ein (auch selbst geschriebenes) Entwicklungsfeld erkannt wird. wer: Kind, Eltern, Lehrkraft.
const K = 'Kind', E = 'Eltern', L = 'Lehrkraft';
export const FELDER = [
  // Arbeits- und Lernverhalten
  { id: 'ha', bereich: 'Arbeiten und Lernen', titel: 'Hausaufgaben vollständig erledigen', such: /hausaufgabe|\bha\b/i, ver: [
    { text: 'Die Hausaufgaben werden jeden Tag zur gleichen Zeit an einem ruhigen Platz erledigt.', wer: [K, E] },
    { text: 'Die Eltern schauen täglich ins Hausaufgabenheft und zeichnen es ab.', wer: [E] },
    { text: 'Das Kind schreibt die Hausaufgaben selbst ins Hausaufgabenheft, die Lehrkraft schaut kurz drauf.', wer: [K, L] },
    { text: 'Fehlt eine Hausaufgabe, wird sie am nächsten Tag nachgeholt.', wer: [K] },
    { text: 'Das Kind packt die fertigen Hausaufgaben sofort in den Ranzen.', wer: [K] },
    { text: 'Die Hausaufgaben dauern höchstens 30 Minuten (Klasse 1/2) bzw. 45 Minuten (Klasse 3/4). Danach hören die Eltern auf und schreiben die Zeit dazu.', wer: [E, L] },
    { text: 'Klappt eine Hausaufgabe nicht, schreiben die Eltern eine kurze Notiz ins Heft statt sie selbst zu lösen.', wer: [E] },
    { text: 'Die Lehrkraft gibt der Familie Bescheid, wenn Hausaufgaben mehrmals in einer Woche fehlen.', wer: [L] }] },
  { id: 'mat', bereich: 'Arbeiten und Lernen', titel: 'Material vollständig dabeihaben', such: /material|ranzen|federm|mäppchen|turnbeutel|sportzeug/i, ver: [
    { text: 'Den Ranzen am Abend nach dem Stundenplan gemeinsam packen.', wer: [K, E] },
    { text: 'Eine Packliste hängt zu Hause neben dem Schreibtisch.', wer: [K, E] },
    { text: 'Am Freitag wird das Mäppchen aufgefüllt (Stifte spitzen, Kleber, Radiergummi).', wer: [K, E] },
    { text: 'Ab der nächsten Woche packt das Kind den Ranzen allein, die Eltern kontrollieren nur noch kurz.', wer: [K, E] },
    { text: 'Der Sportbeutel hängt an einem festen Platz und kommt an Sporttagen gleich mit.', wer: [K, E] },
    { text: 'Fehlt Material, leiht das Kind sich nichts heimlich, sondern sagt der Lehrkraft Bescheid.', wer: [K] }] },
  { id: 'konz', bereich: 'Arbeiten und Lernen', titel: 'Konzentration und Aufmerksamkeit im Unterricht', such: /konzentr|aufmerks|ablenk|abgelenkt|träum/i, ver: [
    { text: 'Das Kind sitzt an einem Platz mit wenig Ablenkung.', wer: [L] },
    { text: 'Auf dem Tisch liegt nur, was für die Aufgabe gebraucht wird.', wer: [K] },
    { text: 'Ein vereinbartes Zeichen erinnert das Kind an die Aufgabe.', wer: [K, L] },
    { text: 'Zu Hause wird in kurzen Abschnitten mit kleinen Pausen gelernt.', wer: [K, E] },
    { text: 'Das Kind darf nach einer Arbeitsphase kurz aufstehen und sich bewegen (z. B. etwas austeilen).', wer: [K, L] },
    { text: 'Ein Kopfhörer gegen Lärm darf in Stillarbeitsphasen benutzt werden.', wer: [K, L] },
    { text: 'Die Eltern lassen beobachten, ob Sehen und Hören in Ordnung sind (Kinderarzt).', wer: [E] }] },
  { id: 'zuhoeren', bereich: 'Arbeiten und Lernen', titel: 'Zuhören und Arbeitsaufträge verstehen', such: /zuhör|arbeitsauftr|auftrag versteh|anweisungen versteh/i, ver: [
    { text: 'Das Kind wiederholt den Arbeitsauftrag in eigenen Worten, bevor es anfängt.', wer: [K] },
    { text: 'Die Lehrkraft gibt wichtige Aufträge zusätzlich als Bild oder Kärtchen.', wer: [L] },
    { text: 'Das Kind schaut die Lehrkraft an, wenn sie etwas erklärt.', wer: [K] },
    { text: 'Zu Hause werden Aufträge in kleinen Schritten gegeben und das Kind erzählt nach, was es tun soll.', wer: [K, E] }] },
  { id: 'tempo', bereich: 'Arbeiten und Lernen', titel: 'Arbeitstempo (zügig anfangen und dranbleiben)', such: /tempo|langsam|trödel|fertig werden|zügig|hastig/i, ver: [
    { text: 'Eine Sanduhr oder ein Zeitplan hilft, die Aufgabe in der Zeit zu schaffen.', wer: [K, L] },
    { text: 'Große Aufgaben werden in kleine Schritte geteilt und abgehakt.', wer: [K, L] },
    { text: 'Das Kind fängt nach dem Arbeitsauftrag sofort an und fragt bei Unklarheit gleich nach.', wer: [K] },
    { text: 'Das Kind arbeitet lieber genau als schnell und nimmt sich Zeit zum Nachschauen.', wer: [K] },
    { text: 'Die Lehrkraft vereinbart mit dem Kind, wie viele Aufgaben in der Stunde geschafft werden sollen.', wer: [K, L] }] },
  { id: 'sorg', bereich: 'Arbeiten und Lernen', titel: 'Sorgfalt und Heftführung', such: /sorgf|heftf|ordentlich|sauber|unordent/i, ver: [
    { text: 'Jede Seite bekommt Datum und Überschrift, es wird mit Lineal unterstrichen.', wer: [K] },
    { text: 'Vor der Abgabe wird die Arbeit noch einmal in Ruhe durchgesehen.', wer: [K] },
    { text: 'Einmal pro Woche schauen die Eltern gemeinsam mit dem Kind die Hefte an und loben, was gut gelungen ist.', wer: [E] },
    { text: 'Arbeitsblätter werden sofort im richtigen Ordner oder Schnellhefter abgeheftet.', wer: [K] },
    { text: 'Die Lehrkraft zeigt eine Musterseite, wie eine gelungene Heftseite aussieht.', wer: [L] }] },
  { id: 'ordnung', bereich: 'Arbeiten und Lernen', titel: 'Ordnung am Platz und mit den eigenen Sachen', such: /ordnung|aufräum|chaos|verlegt/i, ver: [
    { text: 'Am Ende jedes Schultags räumt das Kind seinen Platz und sein Fach auf.', wer: [K] },
    { text: 'Alle Hefte und Bücher bekommen Umschläge in festen Farben je Fach.', wer: [K, E] },
    { text: 'Alle Sachen werden mit Namen beschriftet.', wer: [E] },
    { text: 'Einmal pro Woche wird der Ranzen zu Hause komplett ausgeräumt.', wer: [K, E] }] },
  { id: 'selbst', bereich: 'Arbeiten und Lernen', titel: 'Selbstständig arbeiten', such: /selbstständ|selbststand|eigenständ|allein arbeit|hilfe hol/i, ver: [
    { text: 'Das Kind liest den Arbeitsauftrag erst allein und probiert es zuerst selbst.', wer: [K] },
    { text: 'Bei Fragen gilt: erst nachdenken, dann ein anderes Kind fragen, dann die Lehrkraft.', wer: [K, L] },
    { text: 'Die Eltern helfen bei den Hausaufgaben nur, wenn das Kind wirklich nicht weiterkommt.', wer: [E] },
    { text: 'Die Eltern sitzen bei den Hausaufgaben nicht daneben, sondern sind in der Nähe ansprechbar.', wer: [E] },
    { text: 'Das Kind nutzt Hilfen im Klassenraum (Wörterbuch, Rechenhilfe, Plakate), bevor es fragt.', wer: [K] }] },
  { id: 'mitarbeit', bereich: 'Arbeiten und Lernen', titel: 'Mündliche Mitarbeit im Unterricht', such: /mitarbeit|beteilig|meld|mündlich/i, ver: [
    { text: 'Das Kind meldet sich jeden Tag mindestens zweimal.', wer: [K] },
    { text: 'Die Lehrkraft nimmt das Kind gezielt dran, wenn es sich meldet.', wer: [L] },
    { text: 'Zu Hause erzählt das Kind, was es in der Schule gelernt hat.', wer: [K, E] },
    { text: 'Die Lehrkraft kündigt dem Kind vorher an, wenn es gleich etwas sagen soll, damit es sich vorbereiten kann.', wer: [L] },
    { text: 'Das Kind bringt in jeder Woche einmal etwas Eigenes in den Unterricht ein (z. B. ein Buch, eine Frage).', wer: [K] }] },
  { id: 'durch', bereich: 'Arbeiten und Lernen', titel: 'Durchhalten, wenn etwas schwer ist', such: /durchhalt|aufgeb|anstreng|frust|motivat|lustlos/i, ver: [
    { text: 'Das Kind sagt Bescheid, wenn es nicht weiterkommt, statt aufzuhören.', wer: [K] },
    { text: 'Kleine Fortschritte werden zu Hause und in der Schule bemerkt und gelobt.', wer: [E, L] },
    { text: 'Schwere Aufgaben gibt es in kleinen Portionen mit einem Zwischenziel.', wer: [L] },
    { text: 'Ein Belohnungsplan mit Stempeln zeigt, wie oft das Kind drangeblieben ist.', wer: [K, E, L] },
    { text: 'Gelobt wird die Anstrengung, nicht nur das Ergebnis.', wer: [E, L] }] },
  { id: 'wochenplan', bereich: 'Arbeiten und Lernen', titel: 'Mit Wochenplan und Freiarbeit arbeiten', such: /wochenplan|freiarbeit|planarbeit|lerntheke|stationenarb/i, ver: [
    { text: 'Das Kind hakt erledigte Aufgaben im Wochenplan sofort ab.', wer: [K] },
    { text: 'Zu Beginn der Planarbeit sucht sich das Kind zuerst die Pflichtaufgaben aus.', wer: [K] },
    { text: 'Die Lehrkraft schaut zur Wochenmitte mit dem Kind auf den Plan: Was ist schon geschafft?', wer: [K, L] },
    { text: 'Was in der Schule nicht fertig wurde, wird am Wochenende in Ruhe zu Hause nachgeholt.', wer: [K, E] }] },
  { id: 'vortrag', bereich: 'Arbeiten und Lernen', titel: 'Vor der Klasse vortragen und präsentieren', such: /vortrag|präsent|vor der klasse|referat|aufsagen|auswendig/i, ver: [
    { text: 'Das Kind übt Vorträge zu Hause vor einem Spiegel oder vor der Familie.', wer: [K, E] },
    { text: 'Ein Stichwortzettel mit Bildern hilft beim freien Sprechen.', wer: [K] },
    { text: 'Das Kind darf zuerst vor einer kleinen Gruppe vortragen, bevor es vor der ganzen Klasse spricht.', wer: [K, L] },
    { text: 'Die Lehrkraft gibt nach dem Vortrag zuerst eine Rückmeldung, was gut gelungen ist.', wer: [L] }] },
  { id: 'lernen', bereich: 'Arbeiten und Lernen', titel: 'Üben und Lernen für Lernkontrollen', such: /üben|lernplan|lernkontroll|klassenarbeit|vorbereit|lerntechnik/i, ver: [
    { text: 'Vor jeder Lernkontrolle machen Kind und Eltern einen kleinen Lernplan für die Tage davor.', wer: [K, E] },
    { text: 'Die Lehrkraft sagt rechtzeitig, was in der nächsten Lernkontrolle drankommt, und gibt Übungsmaterial mit.', wer: [L] },
    { text: 'Geübt wird lieber täglich 10 Minuten als einmal lange am Vortag.', wer: [K, E] },
    { text: 'Das Kind erklärt den Eltern den Stoff, als wäre es die Lehrkraft.', wer: [K, E] }] },
  // Miteinander im Klassenraum (Wunsch von Max): Regeln, Impulskontrolle, Umgang mit Erwachsenen
  { id: 'regeln', bereich: 'Im Klassenraum (auch mit Erwachsenen)', titel: 'Klassen- und Gesprächsregeln einhalten', such: /\bregel\b|regeln\b|verhalten/i, ver: [
    { text: 'Das Kind meldet sich und wartet, bis es drankommt.', wer: [K] },
    { text: 'Kurze Rückmeldung zum Verhalten jeden Freitag.', wer: [L] },
    { text: 'Ein Wochenplan mit Smileys zeigt, wie gut die Regeln geklappt haben; die Eltern schauen ihn am Wochenende an.', wer: [K, E, L] },
    { text: 'Die Eltern besprechen die Klassenregeln zu Hause noch einmal mit dem Kind.', wer: [E] },
    { text: 'Das Kind sucht sich eine Regel aus, auf die es zwei Wochen lang besonders achtet.', wer: [K] },
    { text: 'Die Lehrkraft erinnert mit einem stillen Zeichen statt vor der Klasse.', wer: [L] },
    { text: 'Gelingt die Regel einen ganzen Tag, gibt es zu Hause ein kleines Lob oder eine gemeinsame Zeit.', wer: [E] }] },
  { id: 'impuls', bereich: 'Im Klassenraum (auch mit Erwachsenen)', titel: 'Abwarten können (nicht reinrufen, warten bis man drankommt)', such: /impuls|reinruf|dazwischen|abwart|warten|drankomm|drangenomm|ungeduld/i, ver: [
    { text: 'Das Kind meldet sich still und wartet, bis es drangenommen wird.', wer: [K] },
    { text: 'Hat das Kind eine Idee, während andere reden, schreibt oder malt es sie kurz auf einen Merkzettel.', wer: [K, L] },
    { text: 'Die Lehrkraft nimmt das Kind regelmäßig dran, wenn es sich still gemeldet hat.', wer: [L] },
    { text: 'Eine Strichliste auf dem Tisch zeigt, wie oft das Kind es geschafft hat abzuwarten.', wer: [K, L] },
    { text: 'Zu Hause wird bei Gesprächen am Tisch geübt, andere ausreden zu lassen.', wer: [K, E] },
    { text: 'Vor dem Handeln gilt: Stopp – nachdenken – dann tun.', wer: [K] }] },
  { id: 'platz', bereich: 'Im Klassenraum (auch mit Erwachsenen)', titel: 'Am Platz bleiben und bei der Sache sein', such: /am platz bleib|herumlauf|aufsteh|sitzen bleib|zappel|kippel/i, ver: [
    { text: 'Das Kind bleibt während der Arbeitsphase am Platz und fragt, bevor es aufsteht.', wer: [K] },
    { text: 'Das Kind bekommt feste Bewegungsaufträge (z. B. Blätter austeilen, Tafel wischen).', wer: [K, L] },
    { text: 'Ein Sitzkissen oder ein Knautschball hilft, ruhig sitzen zu bleiben.', wer: [K, L] },
    { text: 'Vor der Schule bewegt sich das Kind (z. B. zu Fuß oder mit dem Roller zur Schule).', wer: [K, E] }] },
  { id: 'ruhe', bereich: 'Im Klassenraum (auch mit Erwachsenen)', titel: 'Leise arbeiten und andere nicht stören', such: /stör|unruh|leise|lautstärk|ruhig arbeit|quatsch|schwätz/i, ver: [
    { text: 'In Stillarbeitsphasen arbeitet das Kind leise und flüstert nur, wenn es nötig ist.', wer: [K] },
    { text: 'Eine Lautstärke-Ampel in der Klasse zeigt, wie laut es gerade sein darf.', wer: [K, L] },
    { text: 'Das Kind sitzt neben einem Kind, mit dem es gut arbeiten kann.', wer: [L] },
    { text: 'Stört das Kind, bekommt es erst ein stilles Zeichen, dann einen Platzwechsel.', wer: [K, L] }] },
  { id: 'erwachsene', bereich: 'Im Klassenraum (auch mit Erwachsenen)', titel: 'Anweisungen von Erwachsenen annehmen', such: /erwachsen|widersprech|diskutier|verweiger|anweisung annehm|frech zu/i, ver: [
    { text: 'Das Kind hält sich an Anweisungen von Lehrkräften, Betreuung und Pausenaufsicht, auch wenn es anderer Meinung ist.', wer: [K] },
    { text: 'Ist das Kind nicht einverstanden, sagt es das später in Ruhe statt sofort zu diskutieren.', wer: [K] },
    { text: 'Die Eltern unterstützen die Absprachen der Schule auch zu Hause.', wer: [E] },
    { text: 'Die Lehrkraft erklärt kurz, warum eine Anweisung wichtig ist.', wer: [L] },
    { text: 'Das Kind spricht Erwachsene in der Schule freundlich und mit Namen an.', wer: [K] }] },
  // Miteinander mit anderen Kindern (Wunsch von Max): Umgang, Streit, Konflikte
  { id: 'konflikt', bereich: 'Miteinander mit Kindern', titel: 'Streit friedlich lösen', such: /streit|konflikt|schläg|schlag|\bhaut|\bhauen|tritt|treten|schubs|\bärger\b/i, ver: [
    { text: 'Bei Streit geht das Kind weg und holt sich Hilfe bei einer Lehrkraft oder Pausenaufsicht.', wer: [K] },
    { text: 'Streit wird mit Worten gelöst: Stopp sagen, Gefühl benennen, Lösung suchen.', wer: [K] },
    { text: 'Die Lehrkraft informiert die Eltern zeitnah, wenn es einen größeren Streit gab.', wer: [L] },
    { text: 'Die Eltern sprechen in Ruhe mit dem Kind über Streit, ohne Schuld zuzuweisen.', wer: [E] },
    { text: 'Nach einem Streit gibt es ein kurzes Klärungsgespräch mit allen Beteiligten.', wer: [K, L] },
    { text: 'Das Kind nutzt die Streitschlichter bzw. den Klassenrat.', wer: [K, L] },
    { text: 'Wer jemandem wehgetan hat, überlegt sich eine Wiedergutmachung.', wer: [K] }] },
  { id: 'sprache', bereich: 'Miteinander mit Kindern', titel: 'Freundliche Sprache (keine Schimpfwörter)', such: /schimpf|beleidig|ausdrück|böse wört|frech|ausdrucksweis/i, ver: [
    { text: 'Das Kind sagt, was es stört, ohne Schimpfwörter („Mich ärgert, dass …“).', wer: [K] },
    { text: 'Fällt ein Schimpfwort, entschuldigt sich das Kind sofort.', wer: [K] },
    { text: 'Zu Hause wird darauf geachtet, welche Wörter das Kind aus Videos oder Spielen mitbringt.', wer: [E] }] },
  { id: 'umgang', bereich: 'Miteinander mit Kindern', titel: 'Freundlicher Umgang mit anderen', such: /umgang|freundlich|höflich|respekt|rücksicht|hilfsbereit/i, ver: [
    { text: 'Das Kind achtet auf freundliche Worte (bitte, danke, Entschuldigung).', wer: [K] },
    { text: 'Das Kind sucht sich jede Woche eine Gelegenheit, einem anderen Kind zu helfen.', wer: [K] },
    { text: 'Freundliches Verhalten wird bewusst bemerkt und gelobt.', wer: [E, L] },
    { text: 'Das Kind begrüßt morgens die Lehrkraft und die Kinder am Tisch.', wer: [K] }] },
  { id: 'grenzen', bereich: 'Miteinander mit Kindern', titel: 'Grenzen und Eigentum anderer achten', such: /grenze|eigentum|wegnehm|weggenomm|anfass|nähe|privat/i, ver: [
    { text: 'Das Kind fragt, bevor es Sachen anderer benutzt.', wer: [K] },
    { text: 'Hört ein anderes Kind „Stopp“, hört das Kind sofort auf.', wer: [K] },
    { text: 'Das Kind hält eine Armlänge Abstand, wenn es mit anderen spricht oder in der Reihe steht.', wer: [K] },
    { text: 'Geliehene Sachen gibt das Kind am selben Tag zurück.', wer: [K] }] },
  { id: 'ehrlich', bereich: 'Miteinander mit Kindern', titel: 'Ehrlich sein und Verantwortung übernehmen', such: /ehrlich|lüg|flunker|verantwort|ausrede|schuld/i, ver: [
    { text: 'Das Kind steht zu dem, was passiert ist, und erzählt es ehrlich.', wer: [K] },
    { text: 'Wer ehrlich ist, bekommt keine doppelte Strafe – das gilt zu Hause und in der Schule.', wer: [E, L] },
    { text: 'Das Kind überlegt bei Problemen: Was war mein Anteil?', wer: [K] }] },
  { id: 'aergern', bereich: 'Miteinander mit Kindern', titel: 'Andere nicht ärgern oder auslachen', such: /auslach|ärgern|hänsel|mobb|läster|necken|ausnutz/i, ver: [
    { text: 'Das Kind lacht niemanden aus und sagt nichts Gemeines über andere.', wer: [K] },
    { text: 'Merkt das Kind, dass ein anderes Kind geärgert wird, holt es Hilfe.', wer: [K] },
    { text: 'Das Kind überlegt: Wie würde ich mich fühlen, wenn man das mit mir macht?', wer: [K, E] },
    { text: 'Die Lehrkraft bespricht ernste Vorfälle sofort und informiert die Eltern.', wer: [L] },
    { text: 'Die Eltern sprechen mit dem Kind darüber, ohne es bloßzustellen, und loben, wenn es freundlich war.', wer: [E] }] },
  { id: 'gruppe', bereich: 'Miteinander mit Kindern', titel: 'In der Gruppe zusammenarbeiten', such: /gruppe|zusammenarb|partner|team|kooper/i, ver: [
    { text: 'In Gruppenarbeiten übernimmt das Kind eine feste Aufgabe (z. B. Zeitwächter, Schreiber).', wer: [K, L] },
    { text: 'Das Kind hört den anderen zu und lässt sie ausreden.', wer: [K] },
    { text: 'Zu Hause werden Gesellschaftsspiele gespielt, um Abwechseln und Verlieren zu üben.', wer: [K, E] },
    { text: 'Die Lehrkraft setzt das Kind mit einem ruhigen, hilfsbereiten Partnerkind zusammen.', wer: [L] }] },
  { id: 'pause', bereich: 'Miteinander mit Kindern', titel: 'Pausen und Spiele (fair spielen, verlieren können)', such: /pause|schulhof|verlier|fair|spielregel/i, ver: [
    { text: 'Das Kind sucht sich vor der Pause aus, was und mit wem es spielen will.', wer: [K] },
    { text: 'In der Pause bleibt das Kind in Sichtweite der Aufsicht.', wer: [K] },
    { text: 'Bei Ballspielen gelten feste Regeln, das Kind hält sich daran oder spielt etwas anderes.', wer: [K] },
    { text: 'Die Lehrkraft bittet die Pausenaufsicht, auf das Kind zu achten.', wer: [L] }] },
  { id: 'freunde', bereich: 'Miteinander mit Kindern', titel: 'Freundschaften finden und in der Klasse ankommen', such: /freundschaft|anschluss|einsam|außenseit|ausgeschlossen|ausgrenz|ankommen/i, ver: [
    { text: 'Das Kind verabredet sich einmal pro Woche mit einem Kind aus der Klasse.', wer: [K, E] },
    { text: 'Die Lehrkraft setzt das Kind bei Partnerarbeit zu wechselnden Kindern.', wer: [L] },
    { text: 'Das Kind probiert eine AG oder einen Verein aus, um andere Kinder zu treffen.', wer: [K, E] },
    { text: 'Die Lehrkraft achtet in Pausen und Gruppenbildungen darauf, dass das Kind dabei ist.', wer: [L] },
    { text: 'Die Eltern erzählen der Lehrkraft, wenn das Kind zu Hause von Ausgrenzung berichtet.', wer: [E] }] },
  { id: 'gefuehl', bereich: 'Gefühle und Selbstvertrauen', titel: 'Mit Wut und Enttäuschung umgehen', such: /wut|wütend|gefühl|enttäusch|weinen|ausrast|beruhig/i, ver: [
    { text: 'Das Kind darf sich bei Wut kurz an einen ruhigen Ort zurückziehen.', wer: [K, L] },
    { text: 'Ein vereinbartes Zeichen zeigt, dass das Kind eine Pause braucht.', wer: [K, L] },
    { text: 'Zu Hause wird geübt, Gefühle in Worte zu fassen („Ich bin wütend, weil …“).', wer: [K, E] },
    { text: 'Das Kind übt eine Beruhigungstechnik (tief atmen, bis zehn zählen, Hände drücken).', wer: [K, E, L] },
    { text: 'Nach einem Wutausbruch wird erst später in Ruhe darüber gesprochen.', wer: [E, L] }] },
  { id: 'mut', bereich: 'Gefühle und Selbstvertrauen', titel: 'Selbstvertrauen und sich etwas zutrauen', such: /selbstvertrau|selbstbewus|zutrau|schüchtern|zurückhalt|mut\b|ängstlich|\bangst\b/i, ver: [
    { text: 'Das Kind bekommt in der Klasse eine kleine Aufgabe mit Verantwortung (z. B. Tafeldienst).', wer: [K, L] },
    { text: 'Gelungenes wird gemeinsam angeschaut: Was kann ich schon?', wer: [K, E, L] },
    { text: 'Fehler sind erlaubt und gehören zum Lernen dazu.', wer: [K, E, L] },
    { text: 'Das Kind darf etwas, das es gut kann, der Klasse zeigen.', wer: [K, L] },
    { text: 'Das Kind erledigt zu Hause kleine Aufgaben allein (z. B. Brötchen holen, Tisch decken).', wer: [K, E] }] },
  { id: 'fehler', bereich: 'Gefühle und Selbstvertrauen', titel: 'Mit Fehlern und Kritik umgehen', such: /fehler|kritik|perfektion|verbesser|korrektur/i, ver: [
    { text: 'Fehler werden in Ruhe verbessert, ohne Radieren bis das Blatt reißt.', wer: [K] },
    { text: 'Das Kind darf sagen: „Das kann ich noch nicht“ – und bekommt dann Hilfe.', wer: [K, L] },
    { text: 'Zu Hause wird über eigene Fehler gesprochen, auch die der Eltern.', wer: [E] },
    { text: 'Korrekturen der Lehrkraft werden gemeinsam angeschaut: Was war schon richtig?', wer: [K, E, L] }] },
  { id: 'pruefung', bereich: 'Gefühle und Selbstvertrauen', titel: 'Ruhig bleiben, wenn es drauf ankommt (Prüfungsangst)', such: /prüfungsangst|aufgeregt|nervös|blackout|blockade/i, ver: [
    { text: 'Bei einer Lernkontrolle fängt das Kind mit der leichtesten Aufgabe an.', wer: [K] },
    { text: 'Wird es dem Kind zu viel, atmet es dreimal tief durch und macht dann bei einer anderen Aufgabe weiter.', wer: [K] },
    { text: 'Die Lehrkraft kündigt Lernkontrollen rechtzeitig an und sagt, was drankommt.', wer: [L] },
    { text: 'Zu Hause wird über Noten in Ruhe gesprochen; das Kind spürt, dass es unabhängig von der Note gemocht wird.', wer: [E] },
    { text: 'Bei starker Angst holen sich Eltern und Lehrkraft Rat bei der Schulpsychologie.', wer: [E, L] }] },
  { id: 'wechsel', bereich: 'Gefühle und Selbstvertrauen', titel: 'Mit Veränderungen und Überraschungen umgehen', such: /veränder|vertretung|überrasch|routine|neue situation|umstell/i, ver: [
    { text: 'Die Lehrkraft kündigt Änderungen im Tagesablauf (Vertretung, Ausflug) möglichst vorher an.', wer: [L] },
    { text: 'Ein Tagesplan an der Tafel zeigt, was heute ansteht.', wer: [K, L] },
    { text: 'Die Eltern sagen der Lehrkraft Bescheid, wenn zu Hause eine Veränderung ansteht.', wer: [E] },
    { text: 'Das Kind darf in neuen Situationen zuerst zuschauen und dann mitmachen.', wer: [K, L] }] },
  { id: 'stimmung', bereich: 'Gefühle und Selbstvertrauen', titel: 'Sich in der Schule wohlfühlen', such: /wohlfühl|traurig|bauchweh|bauchschmerz|zurückgezog|heimweh|stimmung|ungern/i, ver: [
    { text: 'Das Kind hat eine feste Ansprechperson in der Schule, zu der es jederzeit gehen kann.', wer: [K, L] },
    { text: 'Die Eltern fragen nach der Schule gezielt: Was war heute schön?', wer: [E] },
    { text: 'Die Lehrkraft beobachtet in den nächsten Wochen, wie es dem Kind geht, und meldet sich bei den Eltern.', wer: [L] },
    { text: 'Die Eltern erzählen der Lehrkraft, wenn sich zu Hause etwas verändert hat (z. B. Umzug, Geschwister, Trennung).', wer: [E] }] },
  // Fächer
  { id: 'laute', bereich: 'Fächer', titel: 'Laute hören und unterscheiden (Anlaute, Silben, Reime)', such: /\blaute\b|anlaut|silbe|reim|phonolog|lautier|buchstaben ken/i, ver: [
    { text: 'Zu Hause werden kleine Sprachspiele gespielt (Reime finden, „Ich sehe was, das beginnt mit …“).', wer: [K, E] },
    { text: 'Wörter werden gemeinsam in Silben geklatscht.', wer: [K, E] },
    { text: 'Das Kind arbeitet mit der Anlauttabelle und spricht beim Schreiben langsam mit.', wer: [K] },
    { text: 'Die Lehrkraft gibt Übungen zum genauen Hinhören mit.', wer: [L] },
    { text: 'Die Eltern lassen das Gehör beim Kinderarzt überprüfen, wenn das Kind Laute oft verwechselt.', wer: [E] }] },
  { id: 'lesen', bereich: 'Fächer', titel: 'Lesen (flüssig lesen und verstehen)', such: /\blese|\blesen|vorles|textverst|deutsch/i, ver: [
    { text: 'Das Kind liest jeden Tag 10 Minuten laut vor.', wer: [K, E] },
    { text: 'Nach dem Lesen erzählt das Kind in eigenen Worten, worum es ging.', wer: [K, E] },
    { text: 'Das Kind leiht sich jede Woche ein Buch aus der Schul- oder Stadtbücherei aus.', wer: [K] },
    { text: 'Die Lehrkraft gibt passende Lesetexte für zu Hause mit.', wer: [L] },
    { text: 'Die Eltern lesen abends abwechselnd mit dem Kind vor (eine Seite Kind, eine Seite Eltern).', wer: [K, E] },
    { text: 'Das Kind übt einen kurzen Text mehrmals, bis es ihn flüssig lesen kann (Lautleseverfahren).', wer: [K, E] },
    { text: 'Ein Lesepass zeigt, wie viel das Kind gelesen hat.', wer: [K, L] }] },
  { id: 'recht', bereich: 'Fächer', titel: 'Rechtschreibung', such: /rechtschreib|diktat|deutsch|lernwört|abschreib/i, ver: [
    { text: 'Das Kind übt dreimal pro Woche 10 Minuten die Lernwörter.', wer: [K, E] },
    { text: 'Geschriebene Texte werden mit einer Checkliste selbst kontrolliert.', wer: [K] },
    { text: 'Die Lehrkraft gibt eine Liste mit Übungswörtern mit.', wer: [L] },
    { text: 'Das Kind schreibt Wörter in Silben schwingend mit (Silbenbögen).', wer: [K] },
    { text: 'Abschreiben wird mit der Methode „Lesen – Merken – Abdecken – Schreiben – Vergleichen“ geübt.', wer: [K, E] }] },
  { id: 'texte', bereich: 'Fächer', titel: 'Texte schreiben (Geschichten, Sätze bilden)', such: /texte schreib|aufsatz|geschicht|sätze bild|satzbau/i, ver: [
    { text: 'Das Kind sammelt vor dem Schreiben Ideen (Stichwörter oder ein Bild).', wer: [K] },
    { text: 'Zu Hause schreibt das Kind kleine Texte für den Alltag (Einkaufszettel, Karte, Tagebuch).', wer: [K, E] },
    { text: 'Die Lehrkraft gibt Satzanfänge oder Wortkarten als Hilfe.', wer: [L] }] },
  { id: 'sprechen', bereich: 'Fächer', titel: 'Sprechen und Wortschatz (auch DaZ)', such: /sprech|wortschatz|sprachförd|zweitsprach|daz\b|aussprache|ganze sätze/i, ver: [
    { text: 'Das Kind spricht in der Schule in ganzen Sätzen.', wer: [K] },
    { text: 'Zu Hause wird viel erzählt und vorgelesen – gerne auch in der Familiensprache.', wer: [K, E] },
    { text: 'Das Kind nimmt an der Sprachförderung der Schule teil.', wer: [K, L] },
    { text: 'Neue Wörter aus dem Unterricht kommen in ein Wörterheft und werden zu Hause wiederholt.', wer: [K, E] },
    { text: 'Die Eltern lassen das Kind bei Bedarf logopädisch untersuchen.', wer: [E] }] },
  { id: 'schrift', bereich: 'Fächer', titel: 'Schrift (lesbar und formklar schreiben)', such: /schrift|krakel|leserlich|stifthalt/i, ver: [
    { text: 'Das Kind übt zweimal pro Woche Buchstaben im Schreiblernheft.', wer: [K, E] },
    { text: 'Ein Griff für den Stift hilft bei der Stifthaltung.', wer: [K, E] },
    { text: 'Das Kind schreibt langsamer und achtet auf die Linien.', wer: [K] }] },
  { id: 'fein', bereich: 'Fächer', titel: 'Feinmotorik (schneiden, malen, kleben)', such: /feinmotor|schneid|schere|ausmal|basteln|kleben/i, ver: [
    { text: 'Zu Hause wird regelmäßig gemalt, geknetet, geschnitten und gebastelt.', wer: [K, E] },
    { text: 'Das Kind hilft im Haushalt bei Feinarbeiten (Knöpfe, Gemüse schneiden mit Hilfe, Wäsche klammern).', wer: [K, E] },
    { text: 'Die Eltern klären mit dem Kinderarzt, ob Ergotherapie sinnvoll ist.', wer: [E] }] },
  { id: 'rechnen', bereich: 'Fächer', titel: 'Rechnen (Einmaleins, Plus und Minus)', such: /rechn|mathe|einmaleins|1x1|kopfrechn|zahlenraum/i, ver: [
    { text: 'Das Kind übt jeden Tag 5 Minuten Kopfrechnen oder das Einmaleins.', wer: [K, E] },
    { text: 'Im Alltag wird mitgerechnet (Einkaufen, Uhrzeit, Tisch decken).', wer: [K, E] },
    { text: 'Die Lehrkraft nennt passende Übungen oder Lernprogramme für zu Hause.', wer: [L] },
    { text: 'Das Kind rechnet mit Material (Rechenrahmen, Plättchen), bis es sicher ist.', wer: [K, L] },
    { text: 'Würfel- und Kartenspiele mit Zahlen werden zu Hause regelmäßig gespielt.', wer: [K, E] },
    { text: 'Die Kernaufgaben des Einmaleins (1er, 2er, 5er, 10er) werden zuerst sicher gelernt.', wer: [K, E] }] },
  { id: 'zahlen', bereich: 'Fächer', titel: 'Zahlvorstellung (zählen, Mengen, Zahlen vergleichen)', such: /zahlvorstell|zählen|mengen|zahlverständ|zehnerüberg/i, ver: [
    { text: 'Im Alltag wird gezählt und geschätzt (Treppenstufen, Nudeln, Autos).', wer: [K, E] },
    { text: 'Das Kind legt Zahlen mit Material, bevor es rechnet.', wer: [K, L] },
    { text: 'Die Lehrkraft prüft, ob eine Förderung beim Rechnen sinnvoll ist.', wer: [L] }] },
  { id: 'sach', bereich: 'Fächer', titel: 'Sachaufgaben (Textaufgaben verstehen)', such: /sachaufg|textaufg|mathe/i, ver: [
    { text: 'Bei Sachaufgaben: Frage unterstreichen, wichtige Zahlen markieren, eine Skizze machen.', wer: [K] },
    { text: 'Das Kind erklärt die Aufgabe zuerst in eigenen Worten.', wer: [K, E] },
    { text: 'Zu Hause werden kleine Rechengeschichten aus dem Alltag erfunden.', wer: [K, E] }] },
  { id: 'geometrie', bereich: 'Fächer', titel: 'Raumvorstellung und Geometrie (Formen, Spiegeln, Muster)', such: /geometr|raumvorst|raumlage|formen|spiegel|muster|links und rechts/i, ver: [
    { text: 'Zu Hause wird viel gebaut, gepuzzelt und mit Steckwürfeln gespielt.', wer: [K, E] },
    { text: 'Beim Spazierengehen werden Formen gesucht (Kreis, Dreieck, Rechteck).', wer: [K, E] },
    { text: 'Das Kind übt rechts und links mit einem Merkzeichen (z. B. Armband rechts).', wer: [K, E] },
    { text: 'Die Lehrkraft gibt Legematerial oder Faltaufgaben für zu Hause mit.', wer: [L] }] },
  { id: 'groessen', bereich: 'Fächer', titel: 'Uhr, Geld und Größen', such: /uhrzeit|\buhr\b|geld|größen|messen|gewicht|längen/i, ver: [
    { text: 'Das Kind liest zu Hause mehrmals am Tag die Uhrzeit ab (analoge Uhr).', wer: [K, E] },
    { text: 'Das Kind bezahlt beim Einkaufen kleine Beträge selbst.', wer: [K, E] },
    { text: 'Beim Backen und Basteln wird gemeinsam gemessen und gewogen.', wer: [K, E] }] },
  { id: 'englisch', bereich: 'Fächer', titel: 'Englisch (Wörter und Sätze)', such: /englisch/i, ver: [
    { text: 'Das Kind übt zweimal pro Woche die Wörter aus dem Unterricht laut.', wer: [K, E] },
    { text: 'Zu Hause werden englische Lieder oder kurze Kindersendungen auf Englisch angehört.', wer: [K, E] }] },
  { id: 'sport', bereich: 'Fächer', titel: 'Bewegung und Sport', such: /\bsport|bewegung|grobmotor|schwimm|koordinat/i, ver: [
    { text: 'Das Kind bewegt sich jeden Tag mindestens eine Stunde draußen.', wer: [K, E] },
    { text: 'Das Kind probiert einen Sportverein aus.', wer: [K, E] },
    { text: 'Die Eltern melden das Kind für einen Schwimmkurs an.', wer: [E] },
    { text: 'Die Sportsachen sind an Sporttagen vollständig dabei (Schuhe, Haare zusammengebunden, kein Schmuck).', wer: [K, E] }] },
  { id: 'fach', bereich: 'Fächer', titel: 'Leistungen in einem Fach stärken', such: /leistung|noten|sachunterricht/i, ver: [
    { text: 'Das Kind fragt nach, wenn es im Unterricht etwas nicht verstanden hat.', wer: [K] },
    { text: 'Die Lehrkraft bietet eine Förderstunde oder zusätzliche Übungen an.', wer: [L] },
    { text: 'Die Eltern schauen einmal pro Woche mit dem Kind, was gerade im Unterricht dran ist.', wer: [E] },
    { text: 'Die Lehrkraft gibt nach jeder Lernkontrolle einen kurzen Hinweis, was als Nächstes geübt werden sollte.', wer: [L] }] },
  // Schulalltag
  { id: 'da', bereich: 'Schulalltag', titel: 'Regelmäßig und pünktlich in die Schule kommen', such: /fehltag|fehlt|pünktlich|verspät|abwesen/i, ver: [
    { text: 'Das Kind kommt jeden Tag pünktlich zum Unterrichtsbeginn.', wer: [K, E] },
    { text: 'Bei Fehltagen werden verpasste Inhalte zeitnah nachgeholt.', wer: [K, E] },
    { text: 'Die Eltern melden das Kind am ersten Fehltag vor Unterrichtsbeginn ab.', wer: [E] },
    { text: 'Die Lehrkraft gibt nach Fehltagen die Arbeitsblätter mit.', wer: [L] },
    { text: 'Ein Kind aus der Klasse bringt bei Fehltagen die Hausaufgaben vorbei.', wer: [K, L] },
    { text: 'Arzttermine werden möglichst nachmittags gelegt.', wer: [E] },
    { text: 'Bei häufigen Krankheitstagen legen die Eltern ein ärztliches Attest vor.', wer: [E] }] },
  { id: 'post', bereich: 'Schulalltag', titel: 'Elternbriefe und Abgaben', such: /abgabe|elternbrief|zettel|liste|unterschr/i, ver: [
    { text: 'Elternbriefe am selben Tag unterschreiben und wieder mitgeben.', wer: [E] },
    { text: 'Die Postmappe wird jeden Tag ausgepackt und angeschaut.', wer: [K, E] },
    { text: 'Geld und Zettel kommen in einen verschließbaren Umschlag in die Postmappe.', wer: [K, E] },
    { text: 'Die Lehrkraft schickt wichtige Termine zusätzlich per Mail.', wer: [L] }] },
  { id: 'alltag', bereich: 'Schulalltag', titel: 'Im Schulalltag zurechtkommen (anziehen, Schulweg)', such: /anzieh|schuhe|schleife|schulweg|zurechtkomm/i, ver: [
    { text: 'Das Kind übt zu Hause, sich zügig allein an- und auszuziehen (auch für den Sport).', wer: [K, E] },
    { text: 'Das Kind trägt Schuhe, die es selbst zumachen kann, oder übt das Schleifebinden.', wer: [K, E] },
    { text: 'Der Schulweg wird gemeinsam geübt, bis das Kind ihn sicher allein geht.', wer: [K, E] },
    { text: 'Das Kind trägt seinen Ranzen selbst.', wer: [K] }] },
  { id: 'chat', bereich: 'Schulalltag', titel: 'Klassenchat und Internet', such: /klassenchat|whatsapp|\bchat|internet|online|cyber/i, ver: [
    { text: 'Im Klassenchat gelten dieselben Regeln wie in der Klasse: freundlich, keine Fotos von anderen ohne Erlaubnis.', wer: [K, E] },
    { text: 'Abends ab einer festen Uhrzeit ist der Chat aus.', wer: [K, E] },
    { text: 'Die Eltern schauen regelmäßig gemeinsam mit dem Kind in den Chat.', wer: [K, E] },
    { text: 'Streit aus dem Chat wird nicht in die Schule getragen, sondern mit Hilfe der Eltern geklärt.', wer: [K, E] },
    { text: 'Bekommt das Kind etwas Gemeines oder Unheimliches, zeigt es das sofort einem Erwachsenen.', wer: [K, E] }] },
  { id: 'ausgeruht', bereich: 'Schulalltag', titel: 'Ausgeruht in den Tag starten', such: /müde|ausgeschlaf|schlaf|bildschirm|handy|medien|frühstück/i, ver: [
    { text: 'Feste Schlafenszeit an Schultagen.', wer: [K, E] },
    { text: 'Bildschirmzeit am Abend ist begrenzt und endet eine Stunde vor dem Schlafen.', wer: [K, E] },
    { text: 'Das Kind frühstückt vor der Schule und hat ein Pausenbrot dabei.', wer: [K, E] },
    { text: 'Handy und Tablet bleiben nachts außerhalb des Kinderzimmers.', wer: [K, E] },
    { text: 'Das Kind trinkt in der Schule regelmäßig Wasser und hat eine Trinkflasche dabei.', wer: [K, E] }] },
  { id: 'gesund', bereich: 'Schulalltag', titel: 'Gesundheit (Sehen, Hören, Brille)', such: /brille|hörgerät|hörtest|schwerhör|sehtest|augen|gesundh|arzt|therap/i, ver: [
    { text: 'Das Kind trägt seine Brille den ganzen Schultag.', wer: [K, E] },
    { text: 'Die Eltern lassen Augen und Ohren beim Kinderarzt überprüfen.', wer: [E] },
    { text: 'Die Eltern informieren die Lehrkraft über Diagnosen oder Therapien, die für die Schule wichtig sind.', wer: [E] },
    { text: 'Die Lehrkraft setzt das Kind weiter nach vorne.', wer: [L] }] },
  { id: 'kontakt', bereich: 'Schulalltag', titel: 'Austausch zwischen Elternhaus und Schule', such: /austausch|kontakt|rückmeld|absprach|zusammenarbeit eltern/i, ver: [
    { text: 'Die Eltern und die Lehrkraft tauschen sich alle zwei Wochen kurz per Mail aus.', wer: [E, L] },
    { text: 'Ein Mitteilungsheft geht täglich zwischen Schule und Zuhause hin und her.', wer: [K, E, L] },
    { text: 'Die Lehrkraft schreibt auch, wenn etwas gut geklappt hat.', wer: [L] }] }
];
export const BEREICHE = ['Arbeiten und Lernen', 'Miteinander mit Kindern', 'Im Klassenraum (auch mit Erwachsenen)', 'Gefühle und Selbstvertrauen', 'Fächer', 'Schulalltag'];
export const BEREICH_KURZ = { 'Miteinander mit Kindern': 'Mit Kindern', 'Im Klassenraum (auch mit Erwachsenen)': 'Im Klassenraum', 'Gefühle und Selbstvertrauen': 'Gefühle', 'Arbeiten und Lernen': 'Arbeiten und Lernen' };
// Zum Schluss (Wunsch von Max): Bausteine, die fast immer passen
const SCHLUSS = [
  { text: 'Die Eltern informieren die Lehrkraft zeitnah über Veränderungen – im Positiven wie im Negativen.', wer: [E] },
  { text: 'Die Lehrkraft informiert die Eltern zeitnah über Veränderungen – im Positiven wie im Negativen.', wer: [L] },
  { text: 'Wir sprechen in sechs Wochen wieder miteinander.', wer: [L, E] },
  { text: 'Wir sprechen nach den nächsten Ferien wieder miteinander.', wer: [L, E] },
  { text: 'Bei Fragen melden sich Eltern und Lehrkraft direkt per Mail und warten nicht bis zum nächsten Gespräch.', wer: [E, L] },
  { text: 'Wir schauen beim nächsten Gespräch gemeinsam, was sich verbessert hat.', wer: [K, E, L] }];

/** Passende Katalog-Felder zu einem (vorgeschlagenen oder eigenen) Entwicklungsfeld. */
export const passendeFelder = (t) => FELDER.filter((f) => f.titel === t || f.such.test(t));

/**
 * Vereinbarungs-Bausteine zu den gewählten Entwicklungsfeldern: [{ feld, ver:[{text, wer}] }] in der Reihenfolge der Felder.
 * Ohne passendes Feld gibt es allgemeine Bausteine aus den Daten. Am Ende immer „Zum Schluss“ (zeitnah informieren, wieder sprechen).
 */
export function bausteine(felder, v) {
  const gruppen = [], gesehen = new Set();
  for (const t of felder) for (const f of passendeFelder(t)) {
    if (gesehen.has(f.id)) continue; gesehen.add(f.id);
    gruppen.push({ feld: f.titel, ver: f.ver });
  }
  if (!gruppen.length && v) { const ideen = vereinbarungsIdeen(v).filter((x) => !SCHLUSS.some((y) => y.text === x.text)); if (ideen.length) gruppen.push({ feld: 'Aus den Daten', ver: ideen }); }
  gruppen.push({ feld: 'Zum Schluss', ver: SCHLUSS });
  return gruppen;
}

// ---------- Protokoll für die Eltern (Wunsch von Max): kopieren, Schulmail öffnen, mit Strg+V einfügen ----------
const WTAG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const datumLang = (d) => { const [y, m, t] = d.split('-').map(Number); return `${WTAG[new Date(y, m - 1, t).getDay()]}, ${t}.${m}.${y}`; };
const datumKurz = (d) => { const [y, m, t] = d.split('-').map(Number); return `${t}.${m}.${y}`; };
const h = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Notizen (Wunsch von Max): jede Zeile ist ein eigener Punkt. */
export const notizPunkte = (t) => String(t || '').split('\n').map((x) => x.trim()).filter(Boolean);
export const protokollBetreff = (g, heute) => (g.datum === heute ? 'Protokoll unseres heutigen Gesprächs' : `Protokoll unseres Gesprächs vom ${datumKurz(g.datum)}`);

/**
 * Protokoll als Text und als formatiertes HTML (für die Zwischenablage).
 * o: { kind:{vorname,nachname}, klasse, lehrkraft, heute }
 */
export function protokoll(g, o) {
  const name = `${o.kind.vorname} ${o.kind.nachname || ''}`.trim();
  const anrede = o.kind.nachname ? `Liebe Familie ${o.kind.nachname},` : 'Liebe Eltern,';
  const einstieg = g.datum === o.heute ? 'vielen Dank für unser heutiges Gespräch. Hier ist das Protokoll mit unseren gemeinsamen Vereinbarungen.'
    : `vielen Dank für unser Gespräch am ${datumKurz(g.datum)}. Hier ist das Protokoll mit unseren gemeinsamen Vereinbarungen.`;
  const unterschrieben = [g.sig?.eltern?.length && (g.teilnehmer || 'Erziehungsberechtigte'), g.sig?.lehrkraft?.length && o.lehrkraft, g.kindFeld && g.sig?.kind?.length && o.kind.vorname].filter(Boolean);
  const vs = (g.vereinbarungen || []).filter((v) => v.text.trim());
  const wer = (v) => (v.wer?.length ? ` (${v.wer.join(', ')})` : '');
  const teile = [
    ['Stärken', g.staerken || [], 'ul'],
    ['Entwicklungsfelder', g.felder || [], 'ul'],
    ['Besprochen', notizPunkte(g.notizen), 'ul'],
    ['Gemeinsame Vereinbarungen', vs.map((v) => v.text.trim() + wer(v)), 'ol']
  ].filter(([, xs]) => xs.length);
  const kopf = [['Kind', name], ['Klasse', o.klasse], ['Datum', datumLang(g.datum)], ['Teilnehmende', g.teilnehmer]].filter(([, x]) => x);

  // Text
  const t = [anrede, '', einstieg, '', 'Protokoll des Elterngesprächs', '-----------------------------', ...kopf.map(([k, x]) => `${k}: ${x}`)];
  for (const [titel, xs, art] of teile) {
    t.push('', `${titel}:`);
    if (art === 'p') t.push(xs[0]); else xs.forEach((x, i) => t.push(`${art === 'ol' ? `${i + 1}.` : '•'} ${x}`));
  }
  if (unterschrieben.length) t.push('', `Unterschrieben von: ${unterschrieben.join(', ')}`);
  t.push('', 'Bei Fragen können Sie gerne auf diese Mail antworten.', '', `Viele Grüße\n${o.lehrkraft}`);

  // HTML (schlicht, damit die Schulmail die Formatierung behält)
  const H = [`<p>${h(anrede)}</p>`, `<p>${h(einstieg)}</p>`, '<h3 style="margin:18px 0 6px">Protokoll des Elterngesprächs</h3>',
    `<p style="margin:0">${kopf.map(([k, x]) => `<b>${h(k)}:</b> ${h(x)}`).join('<br>')}</p>`];
  for (const [titel, xs, art] of teile) {
    H.push(`<h4 style="margin:14px 0 4px">${h(titel)}</h4>`);
    H.push(art === 'p' ? `<p style="margin:0;white-space:pre-wrap">${h(xs[0]).replace(/\n/g, '<br>')}</p>` : `<${art} style="margin:0">${xs.map((x) => `<li>${h(x)}</li>`).join('')}</${art}>`);
  }
  if (unterschrieben.length) H.push(`<p style="margin-top:14px"><i>Unterschrieben von: ${h(unterschrieben.join(', '))}</i></p>`);
  H.push('<p>Bei Fragen können Sie gerne auf diese Mail antworten.</p>', `<p>Viele Grüße<br>${h(o.lehrkraft)}</p>`);
  return { text: t.join('\n'), html: `<div style="font-family:Calibri,Arial,sans-serif;font-size:11pt">${H.join('')}</div>` };
}

// ---------- Speicher ----------
export const vonKind = (studentId) => vault.list('gespraech').filter((g) => g.studentId === studentId).sort((a, b) => (b.datum || '').localeCompare(a.datum || '') || b.ts - a.ts);
export const entwurf = (studentId) => vonKind(studentId).find((g) => !g.fertig) || null;
export const get = (id) => vault.get('gespraech', id);
export const speichere = (g) => vault.put('gespraech', { ...g, ts: Date.now() });
export const verwerfe = (g) => { if (!g.fertig) vault.remove('gespraech', g.id); };
export function neu(s, sy, heute) {
  return { id: vault.uid(), classId: s.classId, studentId: s.id, sy, datum: heute, teilnehmer: s.nachname ? `Familie ${s.nachname}` : 'Eltern',
    staerken: [], felder: [], notizen: '', vereinbarungen: [], sig: { lehrkraft: [], eltern: [], kind: [] }, kindFeld: false, fertig: false, ts: Date.now() };
}
