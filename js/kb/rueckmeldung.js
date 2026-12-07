// Text der Rückmeldung an die Eltern (wie im alten Klassenblick) und der Link zur Schulmail.
// Reine Funktionen ohne Speicherzugriff, damit sie sich testen lassen.

const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export function dayLabel(d, today) {
  const [y, m, t] = d.split('-').map(Number);
  const w = WD[new Date(y, m - 1, t).getDay()];
  return d === today ? `heute, ${w}, ${t}.${m}.` : `${w}, ${t}.${m}.${y}`;
}

export const recipients = (s) => [s.mail1, s.mail2].map((x) => String(x || '').trim())
  .filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x));

// Die Mail ist in kurze Abschnitte gegliedert (Wunsch von Max): Hausaufgaben, Material, Verhalten, Hinweise, Noch offen.
// Steht nur EIN Punkt drin, gibt es einen einfachen Satz ohne Überschrift (Wunsch von Max).
function sections(s, es, offen, heute) {
  const n = s.vorname, has = (t) => es.some((e) => e.t === t), out = [];
  const h = heute ? 'heute ' : '';
  if (has('ha')) out.push(['Hausaufgaben', [`${n} hatte ${h}die Hausaufgaben nicht dabei.`]]);
  if (has('mat')) out.push(['Material', [`${n} hatte ${h}nicht das vollständige Arbeitsmaterial dabei – ${n} weiß, was fehlt.`]]);
  const beh = es.filter((x) => x.t === 'beh').map((e) => `${n} ${e.txt}`);
  if (beh.length) out.push(['Verhalten', beh]);
  const hin = es.filter((x) => x.t === 'hin').map((e) => e.txt);
  if (hin.length) out.push([hin.length === 1 ? 'Hinweis' : 'Hinweise', hin]);
  if (!out.length) return [];
  if (out.length === 1 && out[0][1].length === 1 && !offen.length) return [out[0][1][0]];
  const list = (xs) => xs.map((x) => `• ${x}`).join('\n');
  const teile = out.map(([k, xs]) => `${k}:\n${list(xs)}`);
  if (offen.length) teile.push(`Noch offen:\n${list(offen.map((o) => `${o.title}${o.due ? ` (bitte bis ${dayShort(o.due)})` : ''}`))}\n${GEGENSTANDSLOS}`);
  return teile;
}

// Betreff (Wunsch von Max): „Rückmeldung zum heutigen Schultag für Mila – 04.12.2026“
export function subject(s, d, today = d) {
  const [y, m, t] = d.split('-');
  return `Rückmeldung zum ${d === today ? 'heutigen ' : ''}Schultag für ${s.vorname} – ${t}.${m}.${y}`;
}

// Schluss je nach Inhalt (Wunsch von Max): bei Hausaufgaben, Material oder Verhalten die Eltern ermutigen,
// mit dem Kind zu sprechen und es gemeinsam anzupacken – Kinder brauchen dabei Unterstützung.
function schluss(s, es) {
  const n = s.vorname, has = (t) => es.some((e) => e.t === t);
  const ha = has('ha'), mat = has('mat'), beh = has('beh');
  if (!ha && !mat && !beh) return 'Vielen Dank für Ihre Unterstützung. Bei Fragen können Sie gerne auf diese Mail antworten.';
  let satz;
  if (beh && !ha && !mat) satz = `Bitte sprechen Sie in Ruhe mit ${n} darüber, was heute passiert ist, und überlegen Sie gemeinsam, wie es beim nächsten Mal besser klappen kann.`;
  else if (!beh) satz = `Bitte sprechen Sie mit ${n} darüber und packen Sie es gemeinsam an – zum Beispiel, indem Sie ${ha && mat ? `abends zusammen ins Hausaufgabenheft schauen und die Materialien gemeinsam mit ${n} vervollständigen` : ha ? 'abends zusammen ins Hausaufgabenheft schauen' : `die Materialien gemeinsam mit ${n} vervollständigen`}.`;
  else satz = `Bitte sprechen Sie mit ${n} über den heutigen Tag und packen Sie die Sachen gemeinsam an.`;
  return `${satz} Kinder brauchen dabei unsere Unterstützung – vielen Dank, dass Sie ${n} dabei begleiten.\n\nBei Fragen können Sie gerne auf diese Mail antworten.`;
}

// Jede Mail endet mit „Viele Grüße“ und dem Namen (Wunsch von Max).
export const ABSENDER = 'Max Schaffer';
// Zusatz bei allem, was aus Listen kommt (Wunsch von Max)
export const GEGENSTANDSLOS = 'Sollte dies bereits erledigt sein, betrachten Sie diesen Hinweis bitte als gegenstandslos.';

// offen: noch nicht Abgehaktes aus aktiven Listen, z. B. [{ title: 'Elternbrief zurück', due: '2026-12-11' }].
// Kommt nur mit, wenn es ohnehin eine Rückmeldung gibt. Die Vorlage ist in den Einstellungen änderbar.
export function mailText(s, es, d, today, offen = [], vorlage) {
  const parts = sections(s, es, offen, d === today);
  if (!parts.length) return '';
  return fuelle(vorlage || VORLAGEN.tag.text, {
    Anrede: anredeVon(s), Vorname: s.vorname,
    Schultag: d === today ? 'heutigen Schultag' : `Schultag am ${dayLabel(d, today)}`,
    Abschnitte: parts.join('\n\n'), Schluss: schluss(s, es), 'Gruß': GRUSS()
  });
}

// ---------- Erinnerung zu einer Liste (Sammel-Mail, Eltern direkt im „An“ – Bcc übernimmt Schulmail nicht) ----------
// Frist vorbei → „Dringend: …“ (Wunsch von Max)
export const reminderSubject = (L, today = '') => (L.due && today && L.due < today ? `Dringend: ${L.title}` : `Erinnerung: ${L.title}`);
/** Ist die Frist schon vorbei? Dann gilt die dringlichere Vorlage (Wunsch von Max). */
export const reminderArt = (L, today) => (L.due && today && L.due < today ? 'erinnerungSpaet' : 'erinnerung');
export function reminderText(L, vorlage, today = '') {
  const v = vorlage || VORLAGEN[reminderArt(L, today)].text;
  const out = fuelle(v, {
    Titel: `„${L.title}“`, Stichtag: L.due ? dayShort(L.due) : '',
    Bitte: L.due ? `Bitte denken Sie bis ${dayShort(L.due)} daran.` : 'Bitte denken Sie daran.', // ältere eigene Vorlagen
    Gegenstandslos: GEGENSTANDSLOS, 'Gruß': `Viele Grüße\n${ABSENDER}`
  });
  return L.due ? out : out.replace(/bis spätestens\s+ab\b/, 'möglichst bald ab'); // ohne Frist
}
function dayShort(d) { const [y, m, t] = d.split('-').map(Number); return `${WD[new Date(y, m - 1, t).getDay()]}, ${t}.${m}.`; }

// Webmail des hessischen Schulpostfachs (wie im alten Klassenblick). Abschicken tut immer die Lehrkraft.
// Getestet mit Max am 2026-12-05: Der Server nimmt Links nur bis ca. 2100 Zeichen (sonst Fehlerseite).
// Längere Mails gehen über „#path=…“ – das liest die Schulmail selbst, der Server sieht es nicht (12 000 Zeichen getestet).
// Kurze Mails bleiben bei „?path=…“, weil das auch klappt, wenn man erst noch angemeldet werden muss.
const OWA = 'https://email-kultuscloudhessen.msappproxy.net/owa/';
export const SCHULMAIL_KURZ = 2000;
export const SCHULMAIL_MAX = 12000;
export function schulmailUrl(to, subj, body) {
  const rest = `path=/mail/action/compose&to=${to.map(encodeURIComponent).join('%3B')}&subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
  const kurz = `${OWA}?${rest}`;
  return kurz.length <= SCHULMAIL_KURZ ? kurz : `${OWA}#${rest}`;
}

// ---------- Hinweise (Schritt 5): Mail-Vorschläge, Max kann sie vor dem Senden ändern ----------
const kurz = (d) => { const [, m, t] = d.split('-').map(Number); return `${t}.${m}.`; };
const aufzaehlen = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} und ${xs[xs.length - 1]}`);
const wochen = (w) => (w === 1 ? 'in der letzten Woche' : `in den letzten ${w} Wochen`);
export const hinweisBetreff = (h) => (h.k === 'lob' ? 'Gute Nachrichten aus der Schule' : `Rückmeldung zu ${h.s.vorname}`);

// Mail-Vorlagen (Wunsch von Max): in den Einstellungen unter „Bausteine & Mails“ änderbar.
// Platzhalter in {geschweiften Klammern} werden beim Schreiben der Mail ersetzt.
export const VORLAGEN = {
  tag: { name: 'Tagesmail', platz: ['Anrede', 'Vorname', 'Schultag', 'Abschnitte', 'Schluss', 'Gruß'],
    text: '{Anrede}\n\nich möchte Ihnen kurz vom {Schultag} von {Vorname} berichten.\n\n{Abschnitte}\n\n{Schluss}\n\n{Gruß}' },
  // Nachfassen: alles zu einem Kind in EINER Mail (Wunsch von Max), gegliedert wie die Tagesmail
  // {Einstieg}: beim ersten Mal „mir ist in letzter Zeit …“, später „wie ich Ihnen bereits vor drei Wochen geschrieben habe …“ (Wunsch von Max)
  nachfassen: { name: 'Aufpassmail', platz: ['Anrede', 'Vorname', 'Einstieg', 'Abschnitte', 'Gruß'],
    text: '{Anrede}\n\n{Einstieg}\n\n{Abschnitte}\n\nBitte sprechen Sie mit {Vorname} darüber. Gerne können wir uns dazu auch persönlich austauschen.\n\nVielen Dank für Ihre Unterstützung. Bei Fragen können Sie gerne auf diese Mail antworten.\n\n{Gruß}' },
  // Insgesamt (Wunsch von Max): einzeln noch keine Häufung, zusammen aber schon – Verhalten zählt doppelt
  insgesamt: { name: 'Aufpassmail – Insgesamt', platz: ['Anrede', 'Vorname', 'Einstieg', 'Abschnitte', 'Gruß'],
    text: '{Anrede}\n\n{Einstieg}\n\n{Abschnitte}\n\nEinzeln ist das jeweils nicht viel, zusammengenommen möchte ich Sie aber gerne darauf aufmerksam machen. Bitte sprechen Sie mit {Vorname} darüber. Gerne können wir uns dazu auch persönlich austauschen.\n\nVielen Dank für Ihre Unterstützung. Bei Fragen können Sie gerne auf diese Mail antworten.\n\n{Gruß}' },
  // Lob in vier Fassungen, die sich je Kind abwechseln (Wunsch von Max: etwas Abwechslung)
  lob: { name: 'Lobmail – 1. Fassung', platz: ['Anrede', 'Vorname', 'Schultage', 'Wochen', 'Gruß'],
    text: '{Anrede}\n\nich möchte Ihnen eine schöne Rückmeldung geben: {Vorname} hatte in den letzten {Schultage} Schultagen immer die Hausaufgaben und das Material dabei, und es gab keinen einzigen Eintrag zum Verhalten.\n\nDarüber freue ich mich sehr. Bitte loben Sie {Vorname} dafür auch von mir!\n\n{Gruß}' },
  lobA: { name: 'Lobmail – 2. Fassung', platz: ['Anrede', 'Vorname', 'Schultage', 'Wochen', 'Gruß'],
    text: '{Anrede}\n\nheute möchte ich Ihnen einfach mal etwas Schönes schreiben: {Vorname} ist in den letzten Wochen richtig gut dabei. Die Hausaufgaben sind erledigt, das Material ist immer vollständig und auch im Miteinander läuft es prima.\n\nDarüber freue ich mich sehr. Sagen Sie {Vorname} gerne, dass ich stolz auf {Vorname} bin!\n\n{Gruß}' },
  lobB: { name: 'Lobmail – 3. Fassung', platz: ['Anrede', 'Vorname', 'Schultage', 'Wochen', 'Gruß'],
    text: '{Anrede}\n\neine kleine gute Nachricht zwischendurch: {Vorname} hat seit {Wochen} an alles gedacht – Hausaufgaben, Material und ein gutes Miteinander. Klasse!\n\nBitte geben Sie das Lob gerne an {Vorname} weiter.\n\n{Gruß}' },
  lobC: { name: 'Lobmail – 4. Fassung', platz: ['Anrede', 'Vorname', 'Schultage', 'Wochen', 'Gruß'],
    text: '{Anrede}\n\nich möchte Ihnen eine schöne Rückmeldung geben: Bei {Vorname} läuft es in den letzten Wochen richtig rund. Hausaufgaben und Material sind immer da, und {Vorname} geht freundlich mit den anderen um.\n\nDas ist sicher auch Ihr Verdienst – vielen Dank für Ihre Unterstützung zu Hause! Loben Sie {Vorname} gerne auch von mir.\n\n{Gruß}' },
  erinnerung: { name: 'Erinnerung', platz: ['Titel', 'Stichtag', 'Gegenstandslos', 'Gruß'],
    text: 'Liebe Eltern,\n\n{Titel} steht bei Ihrem Kind noch aus. Bitte geben Sie es bis spätestens {Stichtag} ab. {Gegenstandslos}\n\nVielen Dank!\n\n{Gruß}' },
  erinnerungSpaet: { name: 'Dringende Erinnerung', platz: ['Titel', 'Stichtag', 'Gegenstandslos', 'Gruß'],
    text: 'Liebe Eltern,\n\n{Titel} steht bei Ihrem Kind noch aus. Eigentlich war dies bis {Stichtag} fällig. Es eilt – bitte geben Sie es so bald wie möglich ab. {Gegenstandslos}\n\nVielen Dank!\n\n{Gruß}' }
};
export const PLATZ_INFO = {
  Anrede: 'Liebe Familie …, (oder Liebe Eltern,)', Vorname: 'Vorname des Kindes',
  Abschnitte: 'Hausaufgaben, Material, Verhalten, Hinweise und noch Offenes aus Listen (bei nur einem Punkt ohne Überschrift)',
  Schultag: 'heutigen Schultag (oder Schultag am …)', Einstieg: 'erster Satz: „mir ist in letzter Zeit … aufgefallen“ oder, wenn du schon einmal geschrieben hast, „wie ich Ihnen bereits vor … geschrieben habe …“', Schluss: 'passender Schluss je nach Inhalt', Schultage: 'Zahl der Schultage', Wochen: 'z. B. drei Wochen oder mehr als drei Wochen', 'Gruß': `Viele Grüße und ${ABSENDER}`,
  Titel: 'Name der Liste in „…“', Stichtag: 'Abgabetag der Liste, z. B. Freitag, 11.12.', Gegenstandslos: 'Satz „Sollte dies bereits erledigt sein …“'
};
/** Platzhalter ersetzen. Steht einer am Satzanfang, beginnt er groß (nach der Anrede mit Komma bleibt er klein). */
export function fuelle(vorlage, werte) {
  let out = '', rest = String(vorlage);
  for (let m; (m = /\{([^{}]+)\}/.exec(rest));) {
    out += rest.slice(0, m.index); rest = rest.slice(m.index + m[0].length);
    if (!(m[1] in werte)) { out += m[0]; continue; }
    let v = String(werte[m[1]]);
    const vor = out.replace(/\s+$/, '');
    if ((vor === '' || /[.!?:]$/.test(vor)) && /^[a-zäöü]/.test(v)) v = v[0].toUpperCase() + v.slice(1);
    out += v;
  }
  return out + rest;
}
const anredeVon = (s) => (s.nachname ? `Liebe Familie ${s.nachname},` : 'Liebe Eltern,');
const GRUSS = () => `Viele Grüße\n${ABSENDER}`;
/** Lob-Mail (ein Hinweis der Art 'lob'). */
export const LOB_FOLGE = ['lob', 'lobA', 'lobB', 'lobC'];
/** Welche Lob-Fassung dran ist: nach der Zahl der bisherigen Lob-Mails an dieses Kind. */
export const lobFassung = (bisher) => LOB_FOLGE[bisher % LOB_FOLGE.length];
const ZAHLWORT = ['null', 'einer', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
/** 15 Schultage → „drei Wochen“, 17 → „mehr als drei Wochen“ (5 Schultage = 1 Woche). */
export function wochenText(tage) {
  const w = Math.floor(tage / 5), rest = tage % 5, z = ZAHLWORT[w] || String(w);
  const t = w === 1 ? 'einer Woche' : `${z} Wochen`;
  return rest ? `mehr als ${t}` : t;
}
export function hinweisText(h, r, vorlage = VORLAGEN.lob.text) {
  return fuelle(vorlage, { Anrede: anredeVon(h.s), Vorname: h.s.vorname, Schultage: h.tage || 0, Wochen: wochenText(h.tage || 0), 'Gruß': GRUSS() });
}
/** Nachfassen: alle Hinweise eines Kindes (hs) plus noch Offenes aus Listen (offen) in einer Mail. */
const ZAHL = ['', 'einer', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
/** Wie lange ist die letzte Mail her? z. B. „vor drei Wochen“, „vor etwa zwei Monaten“ (flexibel, Wunsch von Max). */
export function vorZeit(von, bis) {
  const t = Math.round((Date.UTC(...bis.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0))) - Date.UTC(...von.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0)))) / 864e5);
  if (t < 7) return 'vor wenigen Tagen';
  const w = Math.round(t / 7);
  if (w <= 8) return w === 1 ? 'vor einer Woche' : `vor ${ZAHL[w]} Wochen`;
  const m = Math.min(12, Math.round(t / 30.4));
  return m === 1 ? 'vor etwa einem Monat' : `vor etwa ${ZAHL[m]} Monaten`;
}
export const einstieg = (n, frueher, heute) => (frueher
  ? `wie ich Ihnen bereits ${vorZeit(frueher, heute)} geschrieben habe, habe ich ${n} weiter im Blick. Leider ist mir seitdem erneut Folgendes aufgefallen:`
  : `mir ist in letzter Zeit bei ${n} Folgendes aufgefallen:`);

/** frueher: Datum der letzten Nachfassen-Mail zu denselben Themen in diesem Schuljahr (oder leer). */
export function nachfassenText(s, hs, R, offen = [], vorlage = VORLAGEN.nachfassen.text, frueher = '', heute = '') {
  const n = s.vorname, teile = [];
  const tage = (h) => `am ${aufzaehlen([...new Set(h.es.map((e) => kurz(e.d)))])}`;
  // „Insgesamt“ in die drei Bereiche aufteilen (Zeitraum aus der Regel „Insgesamt“)
  const flach = hs.flatMap((h) => (h.k !== 'ges' ? [{ h, r: R[h.k] }]
    : ['ha', 'mat', 'beh'].map((k) => ({ h: { ...h, k, es: h.es.filter((e) => e.t === k) }, r: R.ges })).filter((x) => x.h.es.length)));
  for (const { h, r } of flach) {
    const mal = h.es.length;
    if (h.k === 'ha') teile.push(`Hausaufgaben:\n• ${n} hatte ${wochen(r.w)} ${mal}-mal keine Hausaufgaben dabei (${tage(h)}).`);
    if (h.k === 'mat') teile.push(`Material:\n• ${n} hatte ${wochen(r.w)} ${mal}-mal nicht das vollständige Arbeitsmaterial dabei (${tage(h)}).`);
    if (h.k === 'beh') teile.push(`Verhalten (${wochen(r.w)}):\n${h.es.map((e) => `• ${dayShort(e.d)}: ${n} ${e.txt}`).join('\n')}`);
  }
  if (offen.length) teile.push(`Noch offen:\n${offen.map((o) => `• ${o.title}${o.due ? ` (bitte bis ${dayShort(o.due)})` : ''}`).join('\n')}\n${GEGENSTANDSLOS}`);
  return fuelle(vorlage, { Anrede: anredeVon(s), Vorname: n, Einstieg: einstieg(n, frueher, heute), Abschnitte: teile.join('\n\n'), 'Gruß': GRUSS() });
}
