// klassenblick – Schritt 3: Listen zum Abhaken (Wünsche von Max, 2026-12-03).
// Übersicht „Aktiv“ / „Erledigt“, Abhaken auf den Fotos, optional eine Frist,
// Sammel-Erinnerung an die Eltern (alle Fehlenden direkt im „An“, Wunsch von Max: Schulmail übernimmt kein Bcc).

import * as L from '../core/lists.js';
import * as E from '../core/entries.js';
import { today } from '../core/schoolyear.js';
import { werktag } from '../core/grades.js';
import { esc, icon, avatar, openSheet, closeSheet, confirmSheet, toast, done } from '../ui/dom.js';
import { recipients, reminderSubject, reminderText, reminderArt, schulmailUrl } from './rueckmeldung.js';
import { copy } from './tag.js';
import { erledigeErinnerung } from '../core/hinweise.js';

let cur = null; // geöffnete Liste
let finOpen = false; // „Erledigt“ aufgeklappt (Wunsch von Max: sonst eingeklappt)
export const reset = () => { cur = null; };

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const shortDay = (d) => { const [y, m, t] = d.split('-').map(Number); return `${WD[new Date(y, m - 1, t).getDay()]}, ${t}.${m}.`; };

const remDay = (ms) => { const d = new Date(ms); return `${WD[d.getDay()]}, ${d.getDate()}.${d.getMonth() + 1}.`; };

// ---------- Ansicht ----------
export function view(cls, kids) {
  const Lst = cur && L.get(cur);
  if (Lst && Lst.classId === cls.id) return detail(Lst, kids);
  cur = null;
  const all = L.ofClass(cls.id), t = today();
  const act = L.sortActive(all.filter((x) => !L.isDone(x, kids))), fin = all.filter((x) => L.isDone(x, kids));
  const card = (x, fertig = false) => {
    const offen = L.openOf(x, kids), m = L.membersOf(x, kids).length, n = m - offen.length, p = m ? Math.round((n / m) * 100) : 0;
    // Fehlen nur noch wenige (höchstens 5), stehen ihre Vornamen auf der Karte (Wunsch von Max)
    const wer = !fertig && offen.length && offen.length <= 5 ? offen.map((k) => k.vorname).join(', ') : '';
    const late = L.isLate(x, kids, t);
    const meta = x.due ? `bis ${shortDay(x.due)}` : '';
    return `<button class="lcard${late ? ' late' : ''}${fertig ? ' fin' : ''}" data-l="${esc(x.id)}">
      <span class="lt">${fertig ? `<span class="finMark" aria-hidden="true">${icon('check')}</span>` : ''}<b>${esc(x.title)}</b>${late ? '<small class="lateTag">Frist vorbei</small>' : ''}</span>
      ${meta ? `<span class="lm">${esc(meta)}</span>` : ''}
      <span class="lc"><span>${n} von ${m} abgehakt</span></span>
      ${wer ? `<span class="lwer"><b>Fehlt noch:</b> ${esc(wer)}</span>` : ''}
      <span class="lbar" aria-hidden="true"><i style="width:${p}%"></i></span></button>`;
  };
  return `<div class="head"><h2>Listen</h2><button class="btn pri addBtn" id="nl" aria-label="Neue Liste">${icon('plus')}<span>Neue Liste</span></button></div>
    ${all.length ? `<h3 class="lh lhAct"><span>Aktiv</span><i>${act.length}</i></h3>
      ${act.length ? `<div class="lgrid">${act.map((x) => card(x)).join('')}</div>` : '<p class="sub">Gerade ist keine Liste offen.</p>'}
      ${fin.length ? `<details class="finBox" id="finBox"${finOpen ? ' open' : ''}><summary><h3 class="lh lhFin"><span>Erledigt</span><i>${fin.length}</i></h3>${icon('down')}</summary>
        <div class="lgrid">${fin.map((x) => card(x, true)).join('')}</div></details>`
        : '<h3 class="lh lhFin"><span>Erledigt</span><i>0</i></h3><p class="sub">Noch keine erledigten Listen.</p>'}`
    : `<div class="empty"><b>Noch keine Listen</b><p>Zum Beispiel „Elternbrief zurück“ oder „Geld Theaterfahrt“. Tippe auf „+“, um eine Liste anzulegen.</p></div>`}`;
}

// iPad (Wunsch von Max, Vorschlag 3): Karte mit großer Zahl, „Noch offen“ und drei Knöpfen nebeneinander (Löschen wandert nach oben).
// Smartphone: dieselbe Karte, Knöpfe untereinander, „Liste löschen“ bleibt unter den Kacheln.
// Aufbau (Wunsch von Max, aufgeräumt): oben Zurück, Titel mit Stand und Balken, Stift zum Bearbeiten.
// Darunter die Hauptaktionen, dann die Fotos, ganz unten abgesetzt „Liste löschen“.
function detail(x, kids) {
  const m = L.membersOf(x, kids), open = L.openOf(x, kids), fin = L.isDone(x, kids), late = L.isLate(x, kids, today());
  const d = new Set(x.done || []), n = m.length - open.length, p = m.length ? Math.round((n / m.length) * 100) : 0;
  const meta = x.due ? `bis ${shortDay(x.due)}` : '';
  const acts = [
    open.length && !fin ? `<button class="btn pri" id="lrem">${icon('mail')}Erinnerung an ${open.length} ${open.length === 1 ? 'Familie' : 'Familien'}</button>` : '',
    x.closed ? `<button class="btn" id="lopen">Wieder öffnen</button>` : fin ? '' : `<button class="btn" id="lclose">${icon('check')}Liste abschließen</button>`,
    `<button class="btn del delBtn delTop" id="ldel2">Liste löschen</button>` // nur iPad
  ].join('');
  const info = [meta, late ? 'Frist vorbei' : '', x.closed ? 'abgeschlossen' : ''].filter(Boolean).join(' · ');
  return `<section class="ltop"><div class="lhead">
      <button class="iconBtn soft" id="lb" aria-label="Zurück zu allen Listen">${icon('left')}</button>
      <div class="ttl"><h2>${esc(x.title)}${info ? ` <small class="linfo${late ? ' lateTxt' : ''}">${esc(info)}</small>` : ''}</h2>
        <span class="sub${late ? ' lateTxt' : ''}">${n} von ${m.length} abgehakt${meta ? ` · ${esc(meta)}` : ''}${late ? ' · Frist vorbei' : ''}${x.closed ? ' · abgeschlossen' : ''}</span>
        <span class="lnum" aria-hidden="true">${n}<small> / ${m.length}</small></span>
        <span class="lbar${fin ? ' finBar' : ''}" aria-hidden="true"><i style="width:${p}%"></i></span></div>
      <button class="iconBtn soft" id="led" aria-label="Liste bearbeiten">${icon('edit')}</button></div>
    <div class="lacts2">${acts}</div>
    ${open.length && m.length ? `<p class="lopenN"><b>Noch offen:</b> ${esc(open.map((k) => k.vorname).join(', '))}${x.reminded ? `<small class="lremd">Zuletzt erinnert: ${esc(remDay(x.reminded))}</small>` : ''}</p>` : ''}</section>
    ${m.length ? `<div class="grid lkids">${m.map((s) => `<button class="kid ck${d.has(s.id) ? ' on' : ''}" data-ck="${esc(s.id)}" aria-pressed="${d.has(s.id)}" aria-label="${esc(s.vorname)} ${esc(s.nachname)} ${d.has(s.id) ? 'abgehakt' : 'offen'}">
        ${avatar(s)}<span class="ckm" aria-hidden="true">${icon('check')}</span><b>${esc(s.vorname)}</b></button>`).join('')}</div>`
      : '<div class="empty"><b>Niemand in dieser Liste</b><p>Die Lernenden vom Anlegen gibt es nicht mehr.</p></div>'}
    <div class="ldelRow"><button class="btn del delBtn" id="ldel">Liste löschen</button></div>`;
}

// ---------- Bedienung ----------
export function bind(main, cls, kids, redraw) {
  main.querySelector('#nl')?.addEventListener('click', () => listSheet(cls, kids, null, redraw));
  main.querySelectorAll('[data-l]').forEach((b) => { b.onclick = () => { cur = b.dataset.l; redraw(); scrollTo(0, 0); }; });
  main.querySelector('#lb')?.addEventListener('click', () => { cur = null; redraw(); });
  main.querySelector('#finBox')?.addEventListener('toggle', (e) => { finOpen = e.target.open; });
  if (!cur) return;
  const x = L.get(cur); if (!x) return;
  main.querySelectorAll('[data-ck]').forEach((b) => { b.onclick = () => L.toggleDone(x.id, b.dataset.ck); });
  main.querySelector('#led')?.addEventListener('click', () => listSheet(cls, kids, x.id, redraw));
  main.querySelector('#lclose')?.addEventListener('click', () => { L.save({ ...x, closed: true, closedAt: Date.now() }); done('Liste abgeschlossen'); });
  main.querySelector('#lopen')?.addEventListener('click', () => L.save({ ...x, closed: false }));
  main.querySelector('#lrem')?.addEventListener('click', () => reminderSheet(x, kids));
  main.querySelectorAll('#ldel, #ldel2').forEach((b) => b.addEventListener('click', async () => {
    if (!(await confirmSheet(`„${x.title}“ löschen?`, 'Die Liste und alle Haken darin werden gelöscht.'))) return;
    cur = null; const gone = L.remove(x.id);
    toast(`„${gone.title}“ gelöscht`, () => { L.restore(gone); });
  }));
}

function listSheet(cls, kids, id, redraw) {
  const x = id ? L.get(id) : null;
  const sh = openSheet(`<div class="sh"><h3>${x ? 'Liste bearbeiten' : 'Neue Liste'}</h3><button class="x" aria-label="Schließen">×</button></div>
    <form id="lf" class="form" novalidate>
      <label class="f">Titel<input type="text" id="lt" maxlength="80" placeholder="z. B. Elternbrief zurück" value="${esc(x?.title || '')}" autocomplete="off"></label>
      <div class="f"><label for="ldue" class="flab">Abgabe bis <small>(optional)</small></label>
        <div class="drow"><button type="button" class="iconBtn soft" data-dd="-1" aria-label="Einen Werktag früher">${icon('left')}</button><input type="date" id="ldue" value="${esc(x?.due || '')}"><button type="button" class="iconBtn soft" data-dd="1" aria-label="Einen Werktag später">${icon('right')}</button></div></div>
      ${x ? '' : `<p class="sub">Zur Liste gehören alle ${kids.length} Lernenden der Klasse.</p>`}
      <p class="err" id="lerr" role="alert"></p>
      <div class="row acts"><span class="spacer"></span><button type="button" class="btn x-cancel">Abbrechen</button><button class="btn pri">${x ? 'Speichern' : 'Liste anlegen'}</button></div>
    </form>`);
  // Abgabe: Pfeile springen werktageweise (Wunsch von Max, wie bei den Noten); der Kalender geht über dom.js sofort auf
  const ldue = sh.querySelector('#ldue');
  sh.querySelectorAll('[data-dd]').forEach((b) => { b.onclick = () => {
    const n = Number(b.dataset.dd);
    ldue.value = ldue.value ? werktag(ldue.value, n) : werktag(today(), n > 0 ? 1 : 0);
  }; });
  const t = sh.querySelector('#lt'), err = sh.querySelector('#lerr');
  sh.querySelector('.x-cancel').onclick = closeSheet;
  t.focus();
  sh.querySelector('#lf').onsubmit = (e) => {
    e.preventDefault();
    // Kein Betrag mehr (Wunsch von Max): Listen sind reine Abhaklisten
    const title = t.value.trim(), due = sh.querySelector('#ldue').value;
    if (!title) { err.textContent = 'Bitte gib der Liste einen Titel.'; t.focus(); return; }
    closeSheet();
    if (x) { L.save({ ...x, title, due }); done('Liste gespeichert'); }
    else { cur = L.create({ classId: cls.id, title, due }, kids).id; redraw(); done('Liste angelegt'); }
  };
}

export function reminderSheet(x, kids) {
  const open = L.openOf(x, kids);
  const withMail = open.filter((s) => recipients(s).length), without = open.filter((s) => !recipients(s).length);
  const bcc = [...new Set(withMail.flatMap(recipients))];
  const art = reminderArt(x, today()); // Frist vorbei → dringlichere Vorlage
  const txt = reminderText(x, E.vorlage(art), today());
  const sh = openSheet(`<div class="sh"><div><h3>${reminderArt(x, today()) === 'erinnerungSpaet' ? 'Dringende Erinnerung' : 'Erinnerung'}</h3><p class="sub">${esc(x.title)} · ${open.length} offen</p></div><button class="x" aria-label="Schließen">×</button></div>
    <p class="to">An: ${bcc.length ? `${withMail.length} ${withMail.length === 1 ? 'Familie' : 'Familien'}` : 'niemand mit E-Mail-Adresse'}</p>
    ${without.length ? `<p class="sub small">Ohne E-Mail-Adresse: ${esc(without.map((s) => s.vorname).join(', '))}</p>` : ''}
    <textarea id="rt" aria-label="Text der Erinnerung" rows="9">${esc(txt)}</textarea>
    <div class="rem">${bcc.length ? `<a class="btn pri" id="rmo" target="_blank" rel="noopener noreferrer" href="${esc(schulmailUrl(bcc, reminderSubject(x, today()), txt))}">${icon('mail')}Schulmail öffnen</a>` : ''}
      <button class="btn" id="rmc">${icon('copy')}Text kopieren</button>
      ${bcc.length ? `<button class="btn" id="rma">${icon('copy')}Adressen kopieren</button>` : ''}</div>`);
  const rt = sh.querySelector('#rt'), mo = sh.querySelector('#rmo');
  rt.oninput = () => { if (mo) mo.href = schulmailUrl(bcc, reminderSubject(x, today()), rt.value); };
  // Beim ersten Verschicken/Kopieren: merken und ins Archiv „Erledigt“ auf der Hinweise-Seite (mit Text)
  let fertig = false;
  const merk = () => { if (fertig) return; fertig = true;
    erledigeErinnerung(L.get(x.id) || x, today(), true, { betreff: reminderSubject(x, today()), an: bcc, text: rt.value, offen: open.length });
    L.markReminded(x.id); };
  mo?.addEventListener('click', merk);
  sh.querySelector('#rmc').onclick = async () => { if (await copy(rt.value)) { merk(); done('Text kopiert'); } else toast('Kopieren hat nicht geklappt'); };
  sh.querySelector('#rma')?.addEventListener('click', async () => { if (await copy(bcc.join('; '))) { merk(); done('Adressen kopiert'); } else toast('Kopieren hat nicht geklappt'); });
}
