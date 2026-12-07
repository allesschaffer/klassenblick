// Schritt 5: Ansicht „Hinweise“. Was sich häuft (Hausaufgaben, Material, Verhalten) und wer ein Lob verdient hat.
// Antippen → Mail-Vorschlag an die Eltern (Schulmail, Adresse im „An“) oder „Ohne Mail erledigt“ (Wunsch von Max).

import * as H from '../core/hinweise.js';
import * as M from '../core/model.js';
import * as E from '../core/entries.js';
import { today, schoolYear } from '../core/schoolyear.js';
import { esc, icon, avatar, openSheet, closeSheet, toast, done } from '../ui/dom.js';
import { recipients, schulmailUrl, hinweisText, nachfassenText, hinweisBetreff, lobFassung, VORLAGEN } from './rueckmeldung.js';
import * as Lists from '../core/lists.js';
import * as vault from '../core/vault.js';
import { copy } from './tag.js';
import { reminderSheet } from './listen.js';

const ICON = { ha: 'ha', mat: 'mat', beh: 'beh', ges: 'hinweise', abs: 'abs', lob: 'stern', erin: 'listen' };
// Farbe je Kategorie wie im Verlauf und in den Einstellungen (Wunsch von Max): nur das Symbol ist farbig, der Kasten weiß
const KFARBE = { ha: 'var(--blau)', mat: 'var(--orange)', beh: 'var(--lila)', ges: 'var(--pink)', abs: 'var(--grau)', offen: 'var(--tinte)' };
const pille = (k, ic, text) => `<span class="hk-art" style="--kc:${KFARBE[k]}">${icon(ic)}${text}</span>`;
let finOpen = false;

/** Aktive Hinweise der Klasse, sortiert nach Nachname (wie überall). */
export function aktive(cls, kids) {
  const sy = schoolYear();
  return H.aktiv(cls, kids, today(), sy.start).sort((a, b) => M.byName(a.s, b.s) || H.ARTEN.indexOf(a.k) - H.ARTEN.indexOf(b.k));
}
/** Karten: je Kind EINE Nachfassen-Karte mit allem (Wunsch von Max), Lob und Fehltage einzeln. art: neg | lob | abs */
export function karten(cls, kids) {
  const hs = aktive(cls, kids), lists = Lists.ofClass(cls.id), out = [];
  for (const h of hs) {
    if (h.k === 'lob' || h.k === 'abs') { out.push({ s: h.s, art: h.k, lob: h.k === 'lob', hs: [h] }); continue; }
    const g = out.find((x) => x.art === 'neg' && x.s.id === h.s.id);
    if (g) g.hs.push(h); else out.push({ s: h.s, art: 'neg', lob: false, hs: [h], offen: Lists.openFor(h.s, lists, kids) });
  }
  return out;
}
/** Nachfassen-Hinweis eines Kindes, den ein Eintrag von heute gerade ausgelöst hat (für den Sofort-Hinweis beim Eintragen). */
export function sofort(cls, kids, s, tag) {
  return aktive(cls, kids).filter((h) => h.s.id === s.id && H.AUFPASS.includes(h.k) && h.es.some((e) => e.d === tag));
}
/** Listen, die gerade eine Erinnerung brauchen (Wunsch von Max): 2 Schultage vor der Frist, danach dringend alle 2 Schultage.
 * In Ferien und an Feiertagen nicht (wie Aufpass- und Lobmails). */
export function erinnern(cls, kids) { return H.pause(today()) ? [] : Lists.erinnerungen(Lists.ofClass(cls.id), kids, today()); }
export const anzahl = (cls, kids) => (cls ? karten(cls, kids).length + erinnern(cls, kids).length : 0);
/** Beim Öffnen über das Menü ist „Erledigt“ wieder zugeklappt (Wunsch von Max). */
export function reset() { finOpen = false; }

// Namen (mit Max festgelegt): Überschriften „Aufpassen“ und „Loben“, Mails „Aufpassmail“ und „Lobmail“.
// Gestaltung (Wunsch von Max): Aufpassen in Orange mit Glocke, Loben in Grün mit Stern – wie die Zeichen auf den Kacheln.
// „Im Blick“ (viele Fehltage) neutral in Grau, ohne Mail.
const ART = { ha: 'Hausaufgaben', mat: 'Material', beh: 'Verhalten', ges: 'Insgesamt', abs: 'Fehltage', lob: 'Lob', erin: 'Erinnerung' };
const ESART = { ha: 'Hausaufgaben vergessen', mat: 'Material vergessen', beh: 'Verhalten' };
const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const tag = (d) => { const [y, m, t] = d.split('-').map(Number); return `${WT[new Date(y, m - 1, t).getDay()]} ${t}.${m}.`; };
// Erledigt: nur das Datum, ohne Wochentag und Jahr (Wunsch von Max, wirkt aufgeräumter)
const kurzDatum = (d) => { const [, m, t] = d.split('-').map(Number); return `${t}.${m}.`; };
const KLEIN = { ha: 'vergessen', mat: 'vergessen', beh: 'Einträge', abs: 'gefehlt' };

function block(h, R) {
  const s = h.s, r = R[h.k], lob = h.k === 'lob';
  const zeit = lob ? '' : r.w === 1 ? 'in 1 Woche' : `in ${r.w} Wochen`;
  const zahl = lob ? `<strong>${h.tage}</strong><span>Schultage ohne negativen Eintrag<small>seit ${tag(h.seit)} · ${h.nr}. Lob in diesem Schuljahr</small></span>`
    : `<strong>${h.k === 'abs' ? h.bloecke.length : h.es.length}×</strong><span>${pille(h.k, ICON[h.k], ART[h.k])}<small>${KLEIN[h.k]} ${zeit}</small></span>`;
  // Fehltage: Tage am Stück als ein Zeitraum (z. B. „Mo 16.11. – Mi 18.11.“)
  if (h.k === 'abs') return `<div class="hk-block hk-weiss"><div class="hk-zahl">${zahl}</div><div class="hk-tage">${h.bloecke.map((b) => `<time>${b.n > 1 ? `${tag(b.von)} – ${tag(b.bis)}` : tag(b.von)}</time>`).join('')}</div>${h.bloecke.some((b) => b.n > 1) ? '<small class="hk-hinw">Tage am Stück zählen als ein Mal.</small>' : ''}</div>`;
  if (h.k === 'ges') return `<div class="hk-block hk-weiss"><div class="hk-zahl"><strong>${h.punkte}</strong><span>${pille('ges', ICON.ges, 'Insgesamt')}<small>Punkte ${zeit} · Verhalten zählt doppelt</small></span></div>
    <ul class="hk-beh">${h.es.map((e) => `<li><time>${tag(e.d)}</time><span>${ESART[e.t]}${e.t === 'beh' && e.txt ? `: ${esc(s.vorname)} ${esc(e.txt)}` : ''}</span></li>`).join('')}</ul></div>`;
  const det = lob ? '' : h.k === 'beh'
    ? `<ul class="hk-beh">${h.es.map((e) => `<li><time>${tag(e.d)}</time><span>${esc(s.vorname)} ${esc(e.txt)}</span></li>`).join('')}</ul>`
    : `<div class="hk-tage">${h.es.map((e) => `<time>${tag(e.d)}</time>`).join('')}</div>`;
  return `<div class="hk-block${lob ? '' : ' hk-weiss'}"><div class="hk-zahl">${zahl}</div>${det}</div>`;
}
function karte(g, i, R) {
  const s = g.s;
  const offen = g.offen?.length ? `<div class="hk-block hk-offen hk-weiss"><div class="hk-zahl"><strong>${g.offen.length}</strong><span>${pille('offen', 'listen', 'Noch offen')}<small>aus Listen</small></span></div>
    <ul class="hk-beh">${g.offen.map((o) => `<li>${o.due ? `<time>bis ${tag(o.due)}</time>` : ''}<span>${esc(o.title)}</span></li>`).join('')}</ul></div>` : '';
  const acts = g.art === 'abs' ? `<button class="btn hk-ohne" data-ohne="${i}">${icon('check')}Zur Kenntnis genommen</button>`
    : `<button class="btn hk-mail" data-mail="${i}">${icon('mail')}Mail an die Eltern</button>
      <button class="btn hk-ohne" data-ohne="${i}">${icon('check')}Ohne Mail erledigt</button>`;
  return `<article class="hk ${g.art}">
    <div class="hk-top">${avatar(s, 'sm')}<div class="hk-name"><b>${esc(s.vorname)} ${esc(s.nachname || '')}</b></div></div>
    ${g.hs.map((h) => block(h, R)).join('')}${offen}
    <div class="hk-acts">${acts}</div></article>`;
}
function erKarte(x, i) {
  const L = x.L, art = x.spaet ? 'Dringende Erinnerung' : 'Erinnerung', n = x.offen.length;
  return `<article class="hk erin">
    <div class="hk-top"><span class="hk-lsym" aria-hidden="true">${icon('listen')}</span><div class="hk-name"><b>${esc(L.title)}</b><span class="hk-art${x.spaet ? ' dringend' : ''}">${x.spaet ? icon('achtung') : ''}${esc(art)}</span></div></div>
    <div class="hk-block"><div class="hk-zahl"><strong>${n}</strong><span>${n === 1 ? 'Familie fehlt noch:' : 'Familien fehlen noch:'}<span class="hk-namen">${esc(x.offen.map((s) => s.vorname).join(', '))}</span>${x.spaet ? `<small class="hk-spaet">Frist war am ${tag(L.due)}</small>` : `<small>Frist am ${tag(L.due)}</small>`}</span></div></div>
    <div class="hk-acts"><button class="btn hk-mail" data-erin="${i}">${icon(x.spaet ? 'achtung' : 'mail')}Erinnerung schicken</button>
      <button class="btn hk-ohne" data-erohne="${i}">${icon('check')}Ohne Mail erledigt</button></div></article>`;
}
const RUND = { neg: 'hinweise', lob: 'stern', abs: 'abs' };
const sektion = (art, titel, text, gs, alle, R) => `<section class="hsek ${art}">
  <div class="hsek-kopf"><span class="hsek-rund" aria-hidden="true">${icon(RUND[art])}</span><div><h3>${titel}</h3><p>${text}</p></div><b class="hsek-n">${gs.length}</b></div>
  <div class="hgrid">${gs.map((g) => karte(g, alle.indexOf(g), R)).join('')}</div></section>`;

/** Erledigtes je Mail bzw. Karte zusammenfassen (Wunsch von Max): Datensätze mit gleicher „gruppe“ sind eine Zeile. */
export function erledigtGruppen(xs) {
  const m = new Map();
  for (const x of xs) { const k = x.gruppe || x.id; if (!m.has(k)) m.set(k, []); m.get(k).push(x); }
  return [...m.values()].map((rs) => ({ rs, x: rs.find((r) => r.text) || rs[0], ts: Math.max(...rs.map((r) => r.ts)) })).sort((a, b) => b.ts - a.ts);
}
const artenVon = (rs) => [...new Set(rs.map((r) => r.k))].sort((a, b) => H.ARTEN.indexOf(a) - H.ARTEN.indexOf(b));
const finArt = (rs) => (rs[0].k === 'erin' ? 'erin' : rs.some((r) => H.AUFPASS.includes(r.k)) ? 'neg' : rs[0].k === 'lob' ? 'lob' : 'abs');
let finListe = [];

export function view(cls, kids) {
  const R = H.regeln(), hs = karten(cls, kids), ps = H.pause(today()), er = erinnern(cls, kids);
  const pausen = ps ? `<p class="freiInfo" role="status">${icon('cal')}${ps.art === 'ferien' ? `Es sind ${esc(ps.name)}.` : `Heute ist ${esc(ps.name)}.`} Aufpassmails und Lobmails kommen am ersten Schultag danach.</p>` : '';
  const neg = hs.filter((g) => g.art === 'neg'), lob = hs.filter((g) => g.art === 'lob'), abs = hs.filter((g) => g.art === 'abs');
  const byId = new Map(kids.map((s) => [s.id, s]));
  finListe = erledigtGruppen(H.erledigtListe(cls.id).filter((x) => x.sy === schoolYear().id && (byId.has(x.studentId) || x.k === 'erin'))).slice(0, 40);
  const fin = finListe;
  const erSek = er.length ? `<section class="hsek erin"><div class="hsek-kopf"><span class="hsek-rund" aria-hidden="true">${icon('listen')}</span><div><h3>Erinnern</h3><p>Bei diesen Listen fehlt noch etwas. Magst du die Eltern erinnern?</p></div><b class="hsek-n">${er.length}</b></div>
    <div class="hgrid">${er.map(erKarte).join('')}</div></section>` : '';
  return `<div class="head"><h2>Hinweise</h2></div>${pausen}${erSek}
    ${!H.ARTEN.some((k) => R[k].an) ? '<div class="empty"><b>Alle Hinweise sind ausgeschaltet</b><p>Du kannst sie in den Einstellungen unter „Hinweise“ wieder einschalten.</p></div>'
    : hs.length ? `
      ${neg.length ? sektion('neg', 'Aufpassen', 'Hier häuft sich etwas. Magst du den Eltern eine Aufpassmail schicken?', neg, hs, R) : ''}
      ${lob.length ? sektion('lob', 'Loben', 'Hier läuft es richtig gut. Ein Lob an die Eltern freut alle.', lob, hs, R) : ''}
      ${abs.length ? sektion('abs', 'Im Blick', 'Auffällig oft einzelne Fehltage. Nur zur Info für dich.', abs, hs, R) : ''}`
    : er.length ? '' : '<div class="empty"><b>Gerade gibt es keine Hinweise</b><p>klassenblick meldet sich hier, wenn sich bei jemandem Hausaufgaben, Material oder Verhalten häufen – und wenn jemand ein Lob verdient hat.</p></div>'}
    ${fin.length ? `<details class="hsek fin" id="hfin"${finOpen ? ' open' : ''}>
      <summary class="hsek-kopf"><span class="hsek-rund" aria-hidden="true">${icon('check')}</span><div><h3>Erledigt</h3><p>Was du in diesem Schuljahr schon bearbeitet hast. Antippen zeigt die Mail. Ein Jahr nach Schuljahresende wird es gelöscht.</p></div><b class="hsek-n">${fin.length}</b><span class="hsek-auf" aria-hidden="true">${icon('down')}</span></summary>
      <ul class="hfin">${fin.map((g, i) => { const s = byId.get(g.x.studentId), mail = g.rs.some((r) => r.mail);
        if (g.x.k === 'erin') return `<li class="erin"><button type="button" data-fin="${i}"><span class="hk-lsym sm" aria-hidden="true">${icon('listen')}</span><div class="hfin-t"><span class="hfin-kopf"><b>${esc(g.x.titel)}</b><b class="hfin-dat">${kurzDatum(g.x.d)}</b></span><span class="hfin-arten">${g.x.spaet ? `<span class="hk-art dringend">${icon('achtung')}Dringende Erinnerung</span>` : `<span class="hk-art">${icon('mail')}Erinnerung</span>`}<small class="hfin-mail">${mail ? `${icon('mail')}mit Mail` : 'ohne Mail'}</small></span></div></button></li>`;
        return `<li class="${finArt(g.rs)}"><button type="button" data-fin="${i}">${avatar(s, 'sm')}<div class="hfin-t"><span class="hfin-kopf"><b>${esc(s.vorname)} ${esc(s.nachname || '')}</b><b class="hfin-dat">${kurzDatum(g.x.d)}</b></span><span class="hfin-arten">${artenVon(g.rs).map((k) => KFARBE[k] ? pille(k, ICON[k], ART[k]) : `<span class="hk-art">${icon(ICON[k])}${ART[k]}</span>`).join('')}<small class="hfin-mail">${mail ? `${icon('mail')}mit Mail` : g.x.k === 'abs' ? 'zur Kenntnis' : 'ohne Mail'}</small></span></div></button></li>`; }).join('')}</ul></details>` : ''}`;
}

export function bind(main, cls, kids) {
  const gs = karten(cls, kids), sy = schoolYear().id;
  main.querySelector('#hfin')?.addEventListener('toggle', (e) => { finOpen = e.target.open; });
  main.querySelectorAll('[data-ohne]').forEach((b) => { b.onclick = () => {
    const g = gs[+b.dataset.ohne], gruppe = vault.uid();
    const xs = g.hs.map((h) => H.erledige(h, today(), sy, false, { gruppe }));
    toast(g.art === 'abs' ? 'Zur Kenntnis genommen' : 'Hinweis erledigt', () => xs.forEach(H.rueckgaengig));
  }; });
  const er = erinnern(cls, kids);
  main.querySelectorAll('[data-erin]').forEach((b) => { b.onclick = () => reminderSheet(er[+b.dataset.erin].L, kids); });
  main.querySelectorAll('[data-erohne]').forEach((b) => { b.onclick = () => {
    const x = er[+b.dataset.erohne], a = H.erledigeErinnerung(x.L, today(), false, { offen: x.offen.length });
    const alt = Lists.erinnertOhneMail(x.L.id, today());
    toast('Erinnerung erledigt', () => { H.rueckgaengig(a); Lists.save(alt); });
  }; });
  main.querySelectorAll('[data-mail]').forEach((b) => { b.onclick = () => mailSheet(gs[+b.dataset.mail], sy); });
  main.querySelectorAll('[data-fin]').forEach((b) => { b.onclick = () => finSheet(finListe[+b.dataset.fin], new Map(kids.map((s) => [s.id, s]))); });
}

/** Erledigten Hinweis ansehen: was wurde wann geschickt (Archiv, Wunsch von Max) – und bei Bedarf wieder öffnen. */
function finSheet(g, byId) {
  if (!g) return;
  if (g.x.k === 'erin') return finErinnerung(g);
  const x = g.x, s = byId.get(x.studentId), mail = g.rs.some((r) => r.mail);
  const wann = new Date(g.ts).toLocaleString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const inhalt = x.text ? `<p class="to">${x.an?.length ? `An: ${esc(x.an.join(', '))}` : 'Text kopiert (keine Adresse hinterlegt)'}</p>
      <p class="sub small">Betreff: ${esc(x.betreff || '')}</p><div class="hmailtext">${esc(x.text)}</div>`
    : `<p class="sub">${mail ? 'Mit Mail erledigt. Den Text hat klassenblick damals noch nicht aufbewahrt.' : x.k === 'abs' ? 'Zur Kenntnis genommen.' : 'Ohne Mail erledigt.'}</p>`;
  const sh = openSheet(`<div class="sh"><div><h3>${esc(s.vorname)} ${esc(s.nachname || '')}</h3><p class="sub">${esc(artenVon(g.rs).map((k) => ART[k]).join(', '))} · ${esc(wann)} Uhr</p></div><button class="x" aria-label="Schließen">×</button></div>
    ${inhalt}
    <div class="rem">${x.text ? `<button class="btn" id="fcopy">${icon('copy')}Text kopieren</button>` : ''}<button class="btn" id="fauf">${icon('undo')}Wieder öffnen</button></div>
    <p class="hnote">„Wieder öffnen“ holt den Hinweis zurück, solange die Einträge noch im Zeitraum liegen.</p>`);
  sh.querySelector('#fcopy')?.addEventListener('click', async () => { if (await copy(x.text)) done('Text kopiert'); else toast('Kopieren hat nicht geklappt'); });
  sh.querySelector('#fauf').onclick = () => {
    const alt = g.rs.map((r) => ({ ...r }));
    closeSheet(); g.rs.forEach(H.rueckgaengig);
    toast('Hinweis wieder geöffnet', () => alt.forEach((r) => vault.put('hinweis', r)));
  };
}

/** Erledigte Erinnerung ansehen (Text, wie er rausging) und bei Bedarf wieder öffnen. */
function finErinnerung(g) {
  const x = g.x, art = x.spaet ? 'Dringende Erinnerung' : 'Erinnerung';
  const wann = new Date(x.ts).toLocaleString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const sh = openSheet(`<div class="sh"><div><h3>${esc(x.titel)}</h3><p class="sub">${art}${x.offen ? ` an ${x.offen} ${x.offen === 1 ? 'Familie' : 'Familien'}` : ''} · ${esc(wann)} Uhr</p></div><button class="x" aria-label="Schließen">×</button></div>
    ${x.text ? `<p class="to">${x.an?.length ? `An: ${esc(x.an.join(', '))}` : 'Text kopiert (keine Adresse hinterlegt)'}</p>
      <p class="sub small">Betreff: ${esc(x.betreff || '')}</p><div class="hmailtext">${esc(x.text)}</div>` : '<p class="sub">Ohne Mail erledigt.</p>'}
    <div class="rem">${x.text ? `<button class="btn" id="fcopy">${icon('copy')}Text kopieren</button>` : ''}<button class="btn" id="fauf">${icon('undo')}Wieder öffnen</button></div>
    <p class="hnote">„Wieder öffnen“ holt die Erinnerung zurück, solange in der Liste noch etwas fehlt.</p>`);
  sh.querySelector('#fcopy')?.addEventListener('click', async () => { if (await copy(x.text)) done('Text kopiert'); else toast('Kopieren hat nicht geklappt'); });
  sh.querySelector('#fauf').onclick = () => {
    const L = Lists.get(x.listId); closeSheet(); H.rueckgaengig(x);
    if (L) Lists.save({ ...L, erinnertAm: x.vorher || '', reminded: x.vorherRem || 0 });
    toast('Erinnerung wieder geöffnet', () => { vault.put('hinweis', x); if (L) Lists.save(L); });
  };
}

function mailSheet(g, sy) {
  const R = H.regeln(), s = g.s, to = recipients(s), betreff = hinweisBetreff(g.hs[0]);
  // Lob: die vier Fassungen wechseln sich je Kind ab (Wunsch von Max)
  const fassung = lobFassung(H.erledigtListe(s.classId).filter((x) => x.studentId === s.id && x.k === 'lob' && x.mail).length);
  // Schon einmal zu einem dieser Themen geschrieben (dieses Schuljahr)? Dann „wie ich Ihnen bereits vor … geschrieben habe“
  const vk = g.hs.some((h) => h.k === 'ges') ? 'insgesamt' : 'nachfassen';
  const themen = new Set(g.hs.flatMap((h) => (h.k === 'ges' ? H.AUFPASS : [h.k])));
  const frueher = g.lob ? '' : H.erledigtListe(s.classId).filter((x) => x.studentId === s.id && x.mail && x.sy === sy && (themen.has(x.k) || (x.k === 'ges' && g.hs.some((h) => H.NEGATIV.includes(h.k))))).reduce((m, x) => (x.d > m ? x.d : m), '');
  const text = g.lob ? hinweisText(g.hs[0], R.lob, E.vorlage(fassung) || VORLAGEN[fassung].text) : nachfassenText(s, g.hs, R, g.offen, E.vorlage(vk) || VORLAGEN[vk].text, frueher, today());
  let fertig = false;
  const sh = openSheet(`<div class="sh"><div><h3>${g.lob ? 'Lobmail' : 'Aufpassmail'}</h3><p class="sub">${esc(s.vorname)} ${esc(s.nachname || '')} · ${esc(g.hs.map((h) => ART[h.k]).join(', '))}</p></div><button class="x" aria-label="Schließen">×</button></div>
    <p class="to">${to.length ? `An: ${esc(to.join(', '))}` : 'Für diese Familie ist keine E-Mail-Adresse hinterlegt. Du kannst den Text kopieren.'}</p>
    <p class="sub small">Betreff: ${esc(betreff)}${g.lob ? ` · ${esc(VORLAGEN[fassung].name)}` : ''}</p>
    <textarea id="rt" aria-label="Text der Mail" rows="14">${esc(text)}</textarea>
    <div class="rem">${to.length ? `<a class="btn pri" id="rmo" target="_blank" rel="noopener noreferrer" href="${esc(schulmailUrl(to, betreff, text))}">${icon('mail')}Schulmail öffnen</a>` : ''}
      <button class="btn" id="rmc">${icon('copy')}Text kopieren</button></div>`);
  const rt = sh.querySelector('#rt'), mo = sh.querySelector('#rmo');
  rt.oninput = () => { if (mo) mo.href = schulmailUrl(to, betreff, rt.value); };
  // Die Mail so aufbewahren, wie sie rausging (Archiv unter „Erledigt“)
  const merk = () => { if (fertig) return; fertig = true; const gruppe = vault.uid();
    g.hs.forEach((h, i) => H.erledige(h, today(), sy, true, { gruppe, ...(i ? {} : { betreff, an: to, text: rt.value }) })); };
  mo?.addEventListener('click', () => { merk(); setTimeout(() => { closeSheet(); done('Hinweis erledigt'); }, 300); });
  sh.querySelector('#rmc').onclick = async () => { if (await copy(rt.value)) { merk(); done('Text kopiert, Hinweis erledigt'); } else toast('Kopieren hat nicht geklappt'); };
}
