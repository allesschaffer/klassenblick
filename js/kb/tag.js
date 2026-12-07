// klassenblick – Schritt 2: der Schultag.
// Erst die Person antippen, dann rechts in der Seitenleiste die Sache (Wahl von Max, Entwurf B).
// Die Leiste bleibt offen, die Klasse bleibt sichtbar. Darunter steht gleich die Mail an die Eltern.

import * as M from '../core/model.js';
import * as vault from '../core/vault.js';
import * as E from '../core/entries.js';
import * as Lists from '../core/lists.js';
import { today, iso, birthdayNotes } from '../core/schoolyear.js';
import { esc, icon, avatar, openSheet, closeSheet, toast, done, setZurueck } from '../ui/dom.js';
import { mailText, subject, recipients, schulmailUrl, dayLabel, VORLAGEN, PLATZ_INFO } from './rueckmeldung.js';
import * as Hinweise from './hinweise.js';
import * as HR from '../core/hinweise.js';
import * as Ferien from '../core/ferien.js';

export const T = {
  abs: { l: 'Fehlt', e: 'Abwesend', c: 'var(--rot)' },
  ha: { l: 'Hausaufgabe', e: 'Hausaufgabe fehlt', c: 'var(--blau)' },
  mat: { l: 'Material', e: 'Material fehlt', c: 'var(--orange)' },
  beh: { l: 'Verhalten', e: 'Verhalten', c: 'var(--lila)' },
  hin: { l: 'Hinweis', e: 'Hinweis', c: 'var(--tuerkis)' }
};

// Zustand der Tagesansicht (bleibt beim Neuzeichnen erhalten)
// An schulfreien Tagen gibt es keine Einträge (Wunsch von Max): Wochenende, Ferien und Feiertage des gewählten
// Bundeslands zählen als der letzte Schultag davor.
const isWeekend = (d) => !Ferien.schultag(d);
const schoolDay = () => Ferien.schultagVon(today(), 0);
const st = { day: schoolDay(), sel: null, free: null, draft: '', cal: null }; // cal = angezeigter Monat 'JJJJ-MM', wenn der Kalender offen ist

// Beim Start und nach jedem Entsperren ist immer der heutige Tag gewählt (Wunsch von Max).
let lastToday = schoolDay();
vault.on((reason) => { if (reason === 'unlock') { st.day = schoolDay(); st.cal = null; st.sel = null; lastToday = st.day; } });

const shift = (d, n) => Ferien.schultagVon(d, n > 0 ? 1 : -1); // schulfreie Tage überspringen
// offene Beträge aus Listen kommen mit in die Rückmeldungsmail (Wunsch von Max)
// Offenes aus aktiven Listen kommt mit in die Tagesmail (Wunsch von Max)
const offen = (s) => Lists.openFor(s, Lists.ofClass(s.classId), M.students(s.classId));
// Löst ein Eintrag von heute eine Aufpassmail aus, ersetzt sie die Tagesmail (Wunsch von Max: keine zwei Mails zum selben Vorfall).
// Schon gemeldete Einträge bleiben, wie sie sind.
let ersetzt = new Set();
function updErsetzt(kids) {
  ersetzt = new Set();
  if (!curCls) return;
  for (const h of Hinweise.aktive(curCls, kids)) if (HR.AUFPASS.includes(h.k)) for (const e of h.es) if (e.d === st.day && !e.sent) ersetzt.add(e.id);
}
const mailEntries = (s) => E.ofDay(s.id, st.day).filter((e) => E.mailTypes().includes(e.t) && !ersetzt.has(e.id));

// ---------- Ansicht ----------
// Geburtstags-Hinweise: heute, morgen, montags vom Wochenende
const WE = { warSa: 'Samstag', warSo: 'Sonntag' };
// „Heute ist Leos 7. Geburtstag.“ (Wunsch von Max). Namen auf s, ß, x, z bekommen nur einen Apostroph: „Jonas’“.
const genitiv = (n) => (/[sßxz]$/i.test(n) ? `${n}’` : `${n}s`);
function bdayText({ s, when, age }, isToday) {
  const g = `${esc(genitiv(s.vorname))} ${age ? `${age}. ` : ''}Geburtstag`;
  if (when === 'heute') return `${isToday ? 'Heute' : 'An diesem Tag'} ist ${g}.`;
  if (when === 'morgen') return `${isToday ? 'Morgen' : 'Am nächsten Tag'} ist ${g}.`;
  return `Am ${WE[when]} war ${g}.`;
}

export function classView(cls, kids, sy) {
  // Bleibt die App über Mitternacht offen, springt „heute“ mit
  if (schoolDay() !== lastToday) { if (st.day === lastToday) st.day = schoolDay(); lastToday = schoolDay(); }
  if (isWeekend(st.day)) st.day = shift(st.day, -1);
  curCls = cls;
  updErsetzt(kids);
  hmark = new Map(); for (const h of Hinweise.aktive(cls, kids)) hmark.set(h.s.id, [...(hmark.get(h.s.id) || []), h.k]);
  const notes = birthdayNotes(kids, st.day);
  const bd = notes.filter((x) => ['heute', 'warSa', 'warSo'].includes(x.when)).map((x) => x.s);
  if (st.sel && !kids.some((k) => k.id === st.sel)) { st.sel = null; st.free = null; }
  const t = today();
  const offen = kids.filter((s) => mailEntries(s).some((e) => !e.sent)).length;
  const mit = kids.filter((s) => mailEntries(s).length).length;
  return `<div class="head"><div class="ttl"><h2>${esc(M.classLabel(cls))}</h2><span class="sub">Schuljahr ${sy.label} · ${kids.length} Lernende</span></div>
      <div class="dnav">
        <button class="btn nav" data-day="-1" data-fk="dp" aria-label="Vorheriger Schultag">${icon('left')}</button>
        <button class="dl" id="dl" data-fk="dl" aria-haspopup="dialog" aria-expanded="${!!st.cal}">${icon('cal')}<span>${st.day === t ? 'Heute' : shortDay(st.day)}</span>${icon('down')}</button>
        <button class="btn nav" data-day="1" data-fk="dn" aria-label="Nächster Schultag" ${st.day >= schoolDay() ? 'disabled' : ''}>${icon('right')}</button>
        ${st.cal ? calendar(kids) : ''}</div></div>
    ${freiHinweis(t)}
    ${notes.length ? `<ul class="bdays" style="--n:${notes.length === 4 ? 2 : Math.min(notes.length, 3)}" role="status" aria-label="Geburtstage">${notes.map((x) => { const soon = x.when === 'morgen';
      return `<li class="${soon ? 'soon' : ''}"><span class="em" aria-hidden="true">${soon ? '🎈' : '🎂'}</span><span>${bdayText(x, st.day === t)}</span></li>`; }).join('')}</ul>` : ''}
    ${kids.length ? `<div class="tagMain"><div class="grid">${kids.map((s) => tile(s, bd)).join('')}</div>
        <div class="mailBox"><div><b>Tagesmails an die Eltern</b><p>${mit
          ? `${mit} ${mit === 1 ? 'Person hat' : 'Personen haben'} ${st.day === t ? 'heute' : 'an diesem Tag'} Einträge${offen < mit ? `, davon ${offen} noch nicht gemeldet` : ''}.`
          : `${st.day === t ? 'Heute' : 'An diesem Tag'} gibt es noch nichts für die Eltern.`}</p></div>
          <button class="btn pri" id="fbAll" ${mit ? '' : 'disabled'}>${icon('mail')}Tagesmails</button></div></div>`
    : `<div class="empty"><b>Noch keine Lernenden in dieser Klasse</b><p>Lege die Lernenden mit Foto, Namen und den E-Mail-Adressen der Eltern an.</p><button class="btn pri" data-go="lernende">Lernende anlegen</button></div>`}`;
}

let hmark = new Map(); // Hinweise je Lernende (Zeichen auf der Kachel)
let curCls = null;
function tile(s, bd) {
  // Zeichen: Glocke (orange) bei Nachfassen, Stern (grün) bei Lob, Kalender (grau) bei vielen Fehltagen
  const hk = hmark.get(s.id) || [], art = hk.some((k) => HR.AUFPASS.includes(k)) ? 'neg' : hk.includes('lob') ? 'lob' : hk.length ? 'abs' : '';
  const hz = art ? `<span class="hmark${art === 'neg' ? '' : ' ' + art}" aria-hidden="true">${icon({ neg: 'hinweise', lob: 'stern', abs: 'abs' }[art])}</span>` : '';
  const es = E.ofDay(s.id, st.day);
  const ty = E.TYPES.filter((t) => es.some((e) => e.t === t));
  const abs = ty.includes('abs');
  const desc = ty.length ? `, ${ty.map((t) => T[t].e).join(', ')}` : '';
  return `<button class="kid${abs ? ' abs' : ''}" data-k="${esc(s.id)}" data-fk="k${esc(s.id)}" aria-current="${st.sel === s.id}" aria-label="${esc(s.vorname)}${esc(desc)}${{ neg: ', hat einen Hinweis', lob: ', hat ein Lob verdient', abs: ', hat viele Fehltage' }[art] || ''}">${hz}${avatar(s)}<b>${esc(s.vorname)}</b>
    ${ty.length ? `<span class="dots" aria-hidden="true">${ty.map((t) => `<span class="dot" style="background:${T[t].c}"></span>`).join('')}</span>` : ''}
    ${bd.some((b) => b.id === s.id) ? '<span class="cake" aria-hidden="true">🎂</span>' : ''}</button>`;
}

// Selbst geänderter Mailtext (nur im Arbeitsspeicher). Ändern sich die Einträge, gilt wieder der neue Vorschlag.
const edits = new Map();
const editKey = (s) => `${s.id}|${st.day}`;
function mailBody(s, generated) {
  const e = edits.get(editKey(s));
  return e && e.base === generated ? e.text : generated;
}

// ---------- Pop-up zum Eintragen (Wunsch von Max) ----------
// Oben eine Zeile: Abwesend, Hausaufgabe, Material. Darunter drei Spalten:
// Verhalten, Hinweis an die Eltern, vorformulierte Mail. Was eingetragen ist, ist farbig hervorgehoben.
const COLS = { beh: 'Verhalten', hin: 'Hinweis an die Eltern' };
function popup(kids) {
  updErsetzt(kids);
  const s = kids.find((k) => k.id === st.sel);
  const es = E.ofDay(s.id, st.day), i = kids.indexOf(s);
  const me = mailEntries(s), txt = mailText(s, me, st.day, today(), offen(s), E.vorlage('tag')), to = recipients(s);
  const sent = me.length && me.every((e) => e.sent);
  const chip = (t, label, on, attr) => `<button class="chip" ${attr} aria-pressed="${on}">${t === 'beh' ? `<span class="who">${esc(s.vorname)}</span> ` : ''}${esc(label)}</button>`;
  const col = (t) => {
    const bs = E.bausteine(t);
    const mine = es.filter((e) => e.t === t);
    const extra = mine.filter((e) => !bs.includes(e.txt)); // eigene Texte erscheinen als eigene, markierte Bausteine
    return `<section class="pcol" style="--c:${T[t].c}"><h4>${icon(t)}${COLS[t]}<button class="hgear" data-bstcfg="${t}" aria-label="Bausteine bearbeiten" title="Bausteine bearbeiten">${icon('gear')}</button></h4>
      <div class="chips">${bs.map((b, j) => chip(t, b, mine.some((e) => e.txt === b), `data-bb="${t}:${j}" data-fk="b${t}${j}"`)).join('')}
        ${extra.map((e) => chip(t, e.txt, true, `data-del="${esc(e.id)}" data-fk="x${esc(e.id)}"`)).join('')}
        <button class="chip add" data-free="${t}" data-fk="f${t}" aria-expanded="${st.free === t}">+ eigener Text</button></div>
      ${st.free === t ? `<div class="free"><textarea id="ft" data-fk="ft" aria-label="${t === 'beh' ? 'Was ist passiert?' : 'Hinweis an die Eltern'}" placeholder="${t === 'beh' ? `${esc(s.vorname)} …` : 'Text für die Eltern'}">${esc(st.draft)}</textarea>
        <div class="row"><button class="btn ghost" id="keep">+ als Baustein merken</button><span class="spacer"></span><button class="btn pri" id="saveFree">Eintragen</button></div></div>` : ''}</section>`;
  };
  return `<div class="sh">${avatar(s, 'sm')}<div class="who2"><h3>${esc(s.vorname)} ${esc(s.nachname)}</h3><p class="sub">${esc(dayLabel(st.day, today()))}</p></div>
      <button class="iconBtn soft pv" data-go-k="${i - 1}" data-fk="prev" aria-label="Vorherige Person" ${i ? '' : 'disabled'}>${icon('left')}</button>
      <button class="iconBtn soft nx" data-go-k="${i + 1}" data-fk="next" aria-label="Nächste Person" ${i < kids.length - 1 ? '' : 'disabled'}>${icon('right')}</button>
      <button class="iconBtn soft ed" data-edit="${esc(s.id)}" aria-label="Profil bearbeiten">${icon('edit')}</button>
      <button class="x" aria-label="Schließen">×</button></div>
    <div class="prow">${E.TOGGLE.map((t) => { const on = es.some((e) => e.t === t);
      return `<button class="rowb" data-t="${t}" data-fk="t${t}" style="--c:${T[t].c}" aria-pressed="${on}">${icon(t)}<span>${T[t].e}</span></button>`; }).join('')}</div>
    ${sofortHinweis(s, kids)}
    <div class="pcols">${col('beh')}${col('hin')}
      <section class="pcol mailcol${sent ? ' sent' : ''}"><h4>${icon('mail')}Tagesmail${sent ? ' <small>· gemeldet</small>' : ''}</h4>
      ${txt ? `<p class="to">${to.length ? `An: ${esc(to.join(', '))}` : 'Keine E-Mail-Adresse hinterlegt. Kopiere den Text und schicke ihn anders.'}</p>
        <textarea id="mt" data-fk="mt" aria-label="Text der Mail an die Eltern">${esc(mailBody(s, txt))}</textarea>
        <div class="row">${to.length ? `<a class="btn pri" id="mo" data-fk="mo" target="_blank" rel="noopener noreferrer" href="${esc(schulmailUrl(to, subject(s, st.day, today()), mailBody(s, txt)))}">${icon('mail')}Schulmail öffnen</a>` : ''}
          <button class="btn${to.length ? '' : ' pri'}" id="mc">${icon('copy')}Text kopieren</button></div>${ersetztHinweis(es)}${stillHinweis(es)}`
      : ersetztHinweis(es) ? `${ersetztHinweis(es)}${stillHinweis(es)}` : `<p class="sub">${E.tagesmailAlles() ? 'Sobald du Hausaufgabe, Material, Verhalten oder einen Hinweis einträgst, steht hier die fertige Mail. Abwesend kommt nicht in die Mail.' : 'Sobald du Verhalten oder einen Hinweis einträgst, steht hier die fertige Mail.'}</p>${ersetztHinweis(es)}${stillHinweis(es)}`}</section></div>`;
}

// Sofort-Hinweis beim Eintragen (Wunsch von Max): Hat der Eintrag gerade eine Häufung ausgelöst, steht das direkt im Pop-up.
const SOFORT = {
  ha: (s, n, w) => `${s.vorname} hat die Hausaufgaben jetzt ${n}× in ${w} vergessen.`,
  mat: (s, n, w) => `${s.vorname} hatte das Material jetzt ${n}× in ${w} nicht dabei.`,
  beh: (s, n, w) => `Zu ${s.vorname}s Verhalten gibt es jetzt ${n} Einträge in ${w}.`,
  ges: (s, n, w) => `Bei ${s.vorname} kommen Hausaufgaben, Material und Verhalten jetzt zusammen auf ${n} Punkte in ${w}.`
};
function sofortHinweis(s, kids) {
  if (!curCls) return '';
  const hs = Hinweise.sofort(curCls, kids, s, st.day); if (!hs.length) return '';
  const R = HR.regeln(), wo = (w) => (w === 1 ? '1 Woche' : `${w} Wochen`);
  return `<div class="sofort" role="status"><span class="hsek-rund" aria-hidden="true">${icon('hinweise')}</span>
    <p>${hs.map((h) => esc(SOFORT[h.k](s, h.punkte ?? h.es.length, wo(R[h.k].w)))).join('<br>')}</p>
    <button class="btn" data-zuhinw>Zu den Hinweisen</button></div>`;
}

function ersetztHinweis(es) {
  if (!es.some((e) => ersetzt.has(e.id))) return '';
  return `<div class="still ersetzt">${icon('hinweise')}<span>Heute ersetzt die Aufpassmail die Tagesmail: Was heute passiert ist, steht mit in der Aufpassmail.</span><button class="btn" data-zuhinw>Zur Aufpassmail</button></div>`;
}
// Weg 3: Hausaufgaben/Material kommen nicht in die Tagesmail – kurz sagen, wo sie landen
function stillHinweis(es) {
  if (E.tagesmailAlles() || !es.some((e) => e.t === 'ha' || e.t === 'mat')) return '';
  return `<p class="still">${icon('hinweise')}Hausaufgaben und Material gehen nicht einzeln an die Eltern. Sie zählen für die Hinweise: Häuft es sich, schlägt klassenblick eine Aufpassmail vor.</p>`;
}

// Heute schulfrei (Ferien/Feiertag): kurz sagen, warum der letzte Schultag gezeigt wird
function freiHinweis(t) {
  const fr = Ferien.frei(t); if (!fr || fr.art === 'we') return '';
  const was = fr.art === 'ferien' ? `Es sind ${esc(fr.name)} (bis ${shortDay(fr.bis)})` : `Heute ist ${esc(fr.name)}`;
  return `<p class="freiInfo" role="status">${icon('cal')}${was}. Du siehst den letzten Schultag.</p>`;
}

// ---------- Monatskalender zum Aufklappen (Wunsch von Max) ----------
const WD2 = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
function shortDay(d) { const [y, m, t] = d.split('-').map(Number); return `${WD2[new Date(y, m - 1, t).getDay()]}, ${t}.${m}.${y}`; }
const monthShift = (ym, n) => { const [y, m] = ym.split('-').map(Number); const x = new Date(y, m - 1 + n, 1); return iso(x).slice(0, 7); };
function calendar(kids) {
  const [y, m] = st.cal.split('-').map(Number), t = today();
  const first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
  const lead = (first.getDay() + 6) % 7; // Woche beginnt am Montag
  // Tage mit Einträgen bekommen einen kleinen Punkt
  const ids = new Set(kids.map((k) => k.id));
  const marked = new Set(E.daysWithEntries(ids, st.cal));
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span></span>');
  for (let d = 1; d <= days; d++) {
    const ds = `${st.cal}-${String(d).padStart(2, '0')}`;
    const fr = Ferien.frei(ds), we = !!fr, fut = ds > t || we;
    cells.push(`<button data-cal="${ds}" ${fr && fr.art !== 'we' ? `title="${esc(fr.name)}" ` : ''}class="${we ? 'we' : ''}${fr && fr.art !== 'we' ? ' fe' : ''}${ds === t ? ' today' : ''}${marked.has(ds) ? ' has' : ''}" ${ds === st.day ? 'aria-current="date"' : ''} ${fut ? 'disabled' : ''} aria-label="${shortDay(ds)}${fr && fr.art !== 'we' ? `, ${esc(fr.name)}` : ''}">${d}</button>`);
  }
  return `<div class="cal" id="cal" role="dialog" aria-label="Tag wählen">
    <div class="calHead"><button class="btn nav" data-calm="-1" aria-label="Voriger Monat">${icon('left')}</button><b>${MON[m - 1]} ${y}</b>
      <button class="btn nav" data-calm="1" aria-label="Nächster Monat" ${st.cal >= t.slice(0, 7) ? 'disabled' : ''}>${icon('right')}</button></div>
    <div class="calGrid">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((w) => `<i>${w}</i>`).join('')}${cells.join('')}</div>
    <button class="btn calToday" data-cal="${schoolDay()}">${schoolDay() === t ? 'Heute' : 'Letzter Schultag'}</button></div>`;
}
function calOutside(e) { if (!e.target.closest('#cal, #dl')) { st.cal = null; document.removeEventListener('pointerdown', calOutside, true); redraw(); } }

// ---------- Bedienung ----------
let pop = null, popKids = [];
export function bind(main, kids) {
  main.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => select(b.dataset.k); });
  main.querySelectorAll('[data-day]').forEach((b) => {
    b.onclick = () => { const n = Number(b.dataset.day); st.day = n ? shift(st.day, n) : schoolDay(); if (st.day > schoolDay()) st.day = schoolDay(); st.free = null; st.cal = null; redraw(); };
  });
  main.querySelector('#fbAll')?.addEventListener('click', () => feedbackSheet(kids));
  const dl = main.querySelector('#dl');
  if (dl) dl.onclick = () => { st.cal = st.cal ? null : st.day.slice(0, 7); redraw(); };
  const cal = main.querySelector('#cal');
  document.removeEventListener('pointerdown', calOutside, true);
  if (cal) {
    setTimeout(() => document.addEventListener('pointerdown', calOutside, true), 0);
    cal.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.calm) { st.cal = monthShift(st.cal, Number(b.dataset.calm)); redraw(); }
      else if (b.dataset.cal && !isWeekend(b.dataset.cal)) { st.day = b.dataset.cal; st.cal = null; redraw(); }
    };
    cal.onkeydown = (e) => { if (e.key === 'Escape') { st.cal = null; redraw(); document.getElementById('dl')?.focus(); } };
    if (!cal.contains(document.activeElement)) cal.querySelector('[aria-current="date"], .today, [data-cal]')?.focus({ preventScroll: true });
  }
  popKids = kids;
  if (pop?.isConnected && st.sel) fill();
}

function select(id) {
  st.sel = id; st.free = null; st.draft = '';
  pop = openSheet('', { onClose: () => { pop = null; st.sel = null; st.free = null; redraw(); } });
  pop.classList.add('wide');
  pop.setAttribute('aria-label', 'Eintragen');
  fill();
  pop.querySelector('.x')?.focus();
  redraw();
}

function fill() {
  const s = popKids.find((k) => k.id === st.sel);
  if (!s) return closeSheet();
  const fk = document.activeElement?.closest?.('.sheet') ? document.activeElement.dataset?.fk : null;
  const top = pop.scrollTop;
  pop.innerHTML = popup(popKids);
  pop.scrollTop = top;
  pop.querySelector('.x').onclick = closeSheet;
  if (fk) pop.querySelector(`[data-fk="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
  pop.onclick = async (e) => {
    const b = e.target.closest('button, a'); if (!b) return;
    if (b.hasAttribute('data-zuhinw')) { closeSheet(); bus.go?.('hinweise'); return; }
    if (b.dataset.bstcfg) { const id = s.id; setZurueck(() => select(id)); bausteineSheet(b.dataset.bstcfg); return; }
    if (b.dataset.t) {
      E.toggle(s, st.day, b.dataset.t); // Abwählen ohne Banner (Wunsch von Max)
    } else if (b.dataset.bb) {
      const [t, j] = b.dataset.bb.split(':'), txt = E.bausteine(t)[+j];
      const ex = E.ofDay(s.id, st.day).find((e) => e.t === t && e.txt === txt);
      if (ex) E.remove(ex.id);
      else E.add(s, st.day, t, txt); // ohne Banner (Wunsch von Max)
    } else if (b.dataset.free) {
      st.free = st.free === b.dataset.free ? null : b.dataset.free; st.draft = ''; fill();
      pop.querySelector('#ft')?.focus();
    } else if (b.id === 'saveFree') {
      const v = st.draft.trim(); if (!v) return pop.querySelector('#ft')?.focus();
      const t = st.free; st.free = null; st.draft = '';
      E.add(s, st.day, t, v);
    } else if (b.id === 'keep') {
      const v = st.draft.trim(); if (!v) return pop.querySelector('#ft')?.focus();
      if (E.bausteine(st.free).includes(v)) return toast('Diesen Baustein gibt es schon');
      E.saveBausteine(st.free, [...E.bausteine(st.free), v]); done('Baustein gemerkt');
    } else if (b.dataset.del) {
      E.remove(b.dataset.del);
    } else if (b.id === 'mo') {
      E.markSent(mailEntries(s)); // Link öffnet die Schulmail in einem neuen Tab
    } else if (b.id === 'mc') {
      const txt = mailBody(s, mailText(s, mailEntries(s), st.day, today(), offen(s), E.vorlage('tag')));
      if (await copy(txt)) { E.markSent(mailEntries(s)); done('Text kopiert'); } else toast('Kopieren hat nicht geklappt');
    } else if (b.dataset.goK) {
      const k = popKids[+b.dataset.goK]; if (k) { st.sel = k.id; st.free = null; st.draft = ''; fill(); redraw(); }
    } else if (b.dataset.edit) {
      bus.editKid?.(b.dataset.edit);
    }
  };
  const mt = pop.querySelector('#mt');
  if (mt) {
    mt.oninput = () => {
      const base = mailText(s, mailEntries(s), st.day, today(), offen(s), E.vorlage('tag'));
      edits.set(editKey(s), { base, text: mt.value });
      const a = pop.querySelector('#mo');
      if (a) a.href = schulmailUrl(recipients(s), subject(s, st.day, today()), mt.value);
    };
  }
  const ft = pop.querySelector('#ft');
  if (ft) {
    ft.oninput = () => { st.draft = ft.value; };
    ft.onkeydown = (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) pop.querySelector('#saveFree').click(); };
  }
}

// Verbindung zu klassenblick.js (Neuzeichnen, Profil öffnen)
export const bus = { redraw: null, editKid: null, go: null };
const redraw = () => bus.redraw?.();

export async function copy(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* weiter unten */ }
  const a = document.createElement('textarea');
  a.value = t; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.append(a); a.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; }
  a.remove(); return ok;
}

// ---------- Rückmeldungen des Tages ----------
function feedbackSheet(kids) {
  // Noch nicht gemeldete oben, bereits gemeldete unten (Wunsch von Max)
  const isSent = (x) => x.es.every((e) => e.sent);
  const items = kids.map((s) => ({ s, es: mailEntries(s) })).filter((x) => x.es.length)
    .sort((a, b) => Number(isSent(a)) - Number(isSent(b)));
  if (!items.length) return;
  const firstSent = items.findIndex(isSent);
  const sh = openSheet(`<div class="sh"><div><h3>Tagesmails</h3><p class="sub">${esc(dayLabel(st.day, today()))} · ${items.length} ${items.length === 1 ? 'Person' : 'Personen'}</p></div><button class="x" aria-label="Schließen">×</button></div>
    <div class="fbl">${items.map(({ s, es }, i) => { const to = recipients(s), txt = mailText(s, es, st.day, today(), offen(s), E.vorlage('tag')), sent = es.every((e) => e.sent);
      return `${i === firstSent ? `<h4 class="fbsep">Bereits gemeldet</h4>` : ''}<div class="fb${sent ? ' sent' : ''}" data-i="${i}"><div class="fbh">${avatar(s, 'sm')}<b>${esc(s.vorname)} ${esc(s.nachname)}</b>
        <span class="dots" aria-hidden="true">${E.mailTypes().filter((t) => es.some((e) => e.t === t)).map((t) => `<span class="dot" style="background:${T[t].c}"></span>`).join('')}</span>
        <small class="st">${sent ? 'gemeldet' : ''}</small></div>
        <pre>${esc(txt)}</pre>
        <div class="row">${to.length ? `<a class="btn pri" data-mo="${i}" target="_blank" rel="noopener noreferrer" href="${esc(schulmailUrl(to, subject(s, st.day, today()), txt))}">${icon('mail')}Schulmail öffnen</a>` : ''}
          <button class="btn${to.length ? '' : ' pri'}" data-mc="${i}">${icon('copy')}Text kopieren</button></div>
        <p class="sub small">${to.length ? `An: ${esc(to.join(', '))}` : 'Keine E-Mail-Adresse hinterlegt.'}</p></div>`; }).join('')}</div>`);
  const mark = (i) => { E.markSent(items[i].es); const c = sh.querySelector(`.fb[data-i="${i}"]`); c?.classList.add('sent'); if (c) c.querySelector('.st').textContent = 'gemeldet'; };
  sh.querySelectorAll('[data-mo]').forEach((a) => a.addEventListener('click', () => mark(+a.dataset.mo)));
  sh.querySelectorAll('[data-mc]').forEach((b) => { b.onclick = async () => {
    const i = +b.dataset.mc; const it = items[i];
    if (await copy(mailText(it.s, it.es, st.day, today(), offen(it.s), E.vorlage('tag')))) { mark(i); done('Text kopiert'); } else toast('Kopieren hat nicht geklappt');
  }; });
}

// ---------- Bausteine verwalten ----------
// „Bausteine & Mails“ (Wunsch von Max): aufklappbare Bereiche, damit die Seite nicht überladen wirkt.
// Verhalten und Hinweis an die Eltern (Bausteine) sowie die Mail-Vorlagen mit Platzhaltern.
const bstAuf = new Set();
export function bausteineSheet(offen) {
  bstAuf.clear(); if (offen) bstAuf.add(offen);
  const bereich = (k, ic, farbe, titel, info, inhalt) => `<details class="acc" data-acc="${k}"${bstAuf.has(k) ? ' open' : ''} style="--c:${farbe}">
    <summary><span class="acc-ic">${icon(ic)}</span><span class="acc-t"><b>${titel}</b><small>${info}</small></span>${icon('down')}</summary>
    <div class="acc-body">${inhalt}</div></details>`;
  const part = (t) => {
    const l = E.bausteine(t);
    return bereich(t, t, T[t].c, t === 'beh' ? 'Verhalten' : 'Hinweis an die Eltern', `${l.length} ${l.length === 1 ? 'Baustein' : 'Bausteine'}`,
      `${t === 'beh' ? '<p class="sub small">Vor dem Baustein steht der Vorname, z. B. „Mila hat den Unterricht mehrfach gestört.“</p>' : ''}
      <div class="ents">${l.map((b, j) => `<div class="ent"><i style="background:${T[t].c}"></i><span>${esc(b)}</span><button data-rm="${t}:${j}" aria-label="Baustein löschen">×</button></div>`).join('') || '<p class="sub">Keine Bausteine.</p>'}</div>
      <form class="row" data-addf="${t}"><input type="text" maxlength="200" aria-label="Neuer Baustein" placeholder="${t === 'beh' ? 'z. B. hat ein anderes Kind geärgert.' : 'z. B. Bitte das Leseheft mitgeben.'}" style="flex:1"><button class="btn">${icon('plus')}Hinzufügen</button></form>
      <button class="btn" data-reset="${t}">Startliste wiederherstellen</button>`);
  };
  const vorlagen = () => {
    const ks = Object.keys(VORLAGEN), eigene = ks.filter((k) => E.vorlage(k)).length;
    return bereich('mail', 'mail', 'var(--tinte)', 'Mail-Vorlagen', eigene ? `${ks.length} Vorlagen, ${eigene} davon geändert` : `${ks.length} Vorlagen`,
      `<p class="sub small">Wörter in {Klammern} füllt klassenblick beim Schreiben der Mail aus. Tippe unten auf einen Platzhalter, um ihn einzufügen. Die vier Lobmails wechseln sich bei jedem Kind der Reihe nach ab.</p>
      ${ks.map((k) => { const v = VORLAGEN[k], eig = E.vorlage(k);
        return `<details class="acc2" data-acc="v-${k}"${bstAuf.has(`v-${k}`) ? ' open' : ''}><summary><b>${esc(v.name)}</b><small>${eig ? 'geändert' : 'Vorgabe'}</small>${icon('down')}</summary>
          <div class="acc2-body"><textarea data-vorlage="${k}" rows="9" aria-label="Vorlage ${esc(v.name)}">${esc(eig || v.text)}</textarea>
          <div class="platz">${v.platz.map((p) => `<button type="button" class="chip" data-ph="${k}:${esc(p)}" title="${esc(PLATZ_INFO[p] || '')}">{${esc(p)}}</button>`).join('')}</div>
          <button class="btn" data-vreset="${k}"${eig ? '' : ' disabled'}>Vorgabe wiederherstellen</button></div></details>`; }).join('')}`);
  };
  let sh;
  const draw = () => {
    const top = sh?.scrollTop || 0;
    sh = openSheet(`<div class="sh"><h3>Bausteine & Mails</h3><button class="x" aria-label="Schließen">×</button></div>
      <div class="accs">${part('beh')}${part('hin')}${vorlagen()}</div>
      <div class="row bstfuss"><span class="spacer"></span><button class="btn pri" id="fin">Fertig</button></div>`);
    sh.scrollTop = top;
    sh.querySelectorAll('details[data-acc]').forEach((d) => d.addEventListener('toggle', () => { if (d.open) bstAuf.add(d.dataset.acc); else bstAuf.delete(d.dataset.acc); }));
    sh.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => {
      const [t, j] = b.dataset.rm.split(':'); const l = E.bausteine(t).slice(); const [gone] = l.splice(+j, 1);
      E.saveBausteine(t, l); draw(); toast('Baustein gelöscht', () => { E.saveBausteine(t, [...E.bausteine(t), gone]); draw(); });
    }; });
    sh.querySelectorAll('[data-addf]').forEach((f) => { f.onsubmit = (e) => {
      e.preventDefault(); const t = f.dataset.addf, v = f.querySelector('input').value.trim(); if (!v) return;
      E.saveBausteine(t, [...E.bausteine(t), v]); draw(); sh.querySelector(`[data-addf="${t}"] input`)?.focus();
    }; });
    sh.querySelectorAll('[data-reset]').forEach((b) => { b.onclick = () => { const t = b.dataset.reset; E.saveBausteine(t, E.BST_START[t]); draw(); done('Startliste wiederhergestellt'); }; });
    // Vorlagen: Tippen speichert (kurz verzögert), ohne die Seite neu aufzubauen
    const timer = {};
    sh.querySelectorAll('[data-vorlage]').forEach((ta) => { ta.oninput = () => {
      const k = ta.dataset.vorlage; clearTimeout(timer[k]);
      timer[k] = setTimeout(() => {
        E.saveVorlage(k, ta.value.trim() === VORLAGEN[k].text.trim() ? null : ta.value);
        const d = ta.closest('details'); d.querySelector('summary small').textContent = E.vorlage(k) ? 'geändert' : 'Vorgabe';
        d.querySelector('[data-vreset]').disabled = !E.vorlage(k);
      }, 400);
    }; });
    sh.querySelectorAll('[data-ph]').forEach((b) => { b.onclick = () => {
      const [k, p] = b.dataset.ph.split(':'), ta = sh.querySelector(`[data-vorlage="${k}"]`), ins = `{${p}}`;
      const a = ta.selectionStart ?? ta.value.length, z = ta.selectionEnd ?? a;
      ta.value = ta.value.slice(0, a) + ins + ta.value.slice(z); ta.focus(); ta.selectionStart = ta.selectionEnd = a + ins.length;
      ta.dispatchEvent(new Event('input'));
    }; });
    sh.querySelectorAll('[data-vreset]').forEach((b) => { b.onclick = () => { E.saveVorlage(b.dataset.vreset, null); draw(); done('Vorgabe wiederhergestellt'); }; });
    sh.querySelector('#fin').onclick = closeSheet;
  };
  draw();
}
