// klassenblick – Schritt 1: Klassen und Lernende. Schritt 2: der Schultag (tag.js).
// Schritt 3: Listen (listen.js). Schritt 4: Noten (noten.js).

import * as vault from '../core/vault.js';
import * as Sich from '../core/sicherung.js';
import * as KD from '../core/klassendatei.js';
import * as M from '../core/model.js';
import { schoolYear, gradeOf, today, offeneWechsel, shiftYear } from '../core/schoolyear.js';
import { $, esc, icon, avatar, openSheet, closeSheet, closeAll, setZurueck, confirmSheet, toast, done, shrinkPhoto, wordmark } from '../ui/dom.js';
import * as E from '../core/entries.js';
import { eyesMarkup, animateEyes } from '../ui/augen.js';
import { testClass } from './testdata.js';
import { TESTMODUS, TEST_PW } from '../core/testmode.js';
import * as Tag from './tag.js';
import * as Verlauf from './verlauf.js';
import * as Gespraech from './gespraech.js';
import * as GS from '../core/gespraech.js';
import * as Listen from './listen.js';
import * as Noten from './noten.js';
import * as Lists from '../core/lists.js';
import * as Hinweise from './hinweise.js';
import * as Ferien from '../core/ferien.js';
import * as HR from '../core/hinweise.js';
import { SPERR_ZEITEN, sperrSek, sperrText } from '../ui/lock.js';

// Bereiche im Menü des Klassenknopfs (Reihenfolge wie von Max gewünscht).
const VIEWS = { klasse: 'Klasse', lernende: 'Lernende', noten: 'Noten', listen: 'Listen', hinweise: 'Hinweise' }; // „Export“ entfernt (Wunsch von Max, 2026-12-05): PDFs gibt es bei Noten und im Elterngespräch, die Sicherung kommt in die Einstellungen
let view = 'klasse';
let wechselGefragt = false; // Schuljahreswechsel: einmal pro Sitzung nachfragen (Wunsch von Max)
// Noten erst ab Klasse 2 (Wunsch von Max): in Klasse 1 ist der Bereich ausgeblendet
const views = (cls) => Object.entries(VIEWS).filter(([k]) => k !== 'noten' || (gradeOf(cls) || 1) >= 2);

// Automatisches Neuladen beim Testen (Wunsch von Max): tools/serve.mjs merkt sich vor dem Neuladen, wo man war,
// und stellt es danach wieder her (Bereich, offenes Profil oder Elterngespräch, Scrollstand). Nur Kennungen, keine Inhalte.
globalThis.__kbLive = {
  bereit: () => !!document.getElementById('main') && !!M.activeClass(),
  zustand: () => ({ view, profil: document.querySelector('.ov .sheet') ? profilOffen : null, gd: Gespraech.liveZustand() }),
  wiederher(z) {
    if (z.view && VIEWS[z.view]) { view = z.view; Tag.bus.redraw?.(); }
    if (z.gd && M.getStudent(z.gd.sid)) {
      const sid = z.gd.sid;
      Gespraech.oeffne(M.getStudent(sid), z.gd.gid, () => editKid(sid, 'gespraech'));
      [50, 300, 800].forEach((ms) => setTimeout(() => Gespraech.liveScroll(z.gd.top), ms)); // nach dem Aufbau (Grafiken) zurück an dieselbe Stelle
    } else if (z.profil && M.getStudent(z.profil.id)) editKid(z.profil.id, z.profil.teil);
  }
};

export function render(root) {
  closeMenu();
  Tag.bus.redraw = () => render(root);
  Tag.bus.editKid = editKid;
  Tag.bus.go = (v) => { view = v; if (v === 'hinweise') Hinweise.reset(); render(root); };
  // Fokus und Scrollstand der Seitenleiste über das Neuzeichnen retten
  const fk = document.activeElement?.closest?.('#app') ? document.activeElement.dataset?.fk : null;
  const sideTop = document.getElementById('side')?.scrollTop || 0;
  const cls = M.activeClass();
  const sy = schoolYear();
  if (!wechselGefragt && offeneWechsel(vault.list('class')).length) { wechselGefragt = true; setTimeout(() => { if (!document.querySelector('.ov')) schuljahrSheet(); else wechselGefragt = false; }, 400); }
  if (cls && !views(cls).some(([k]) => k === view)) view = 'klasse';
  // Offene Abgaben über alle Listen: roter Kreis am Menü-Knopf und bei „Listen“ (Wunsch von Max)
  openN = cls ? Lists.openCount(cls.id, M.students(cls.id)) : 0;
  hinN = cls ? Hinweise.anzahl(cls, M.students(cls.id)) : 0; // Hinweise zählen mit (Wunsch von Max: Zähler wie bei Listen)
  const sum = openN + hinN;
  const nb = sum ? `<i class="nbadge" aria-hidden="true">${sum > 99 ? '99+' : sum}</i>` : '';
  root.innerHTML = `
    <header class="top">
      <div class="brand">${eyesMarkup()}${wordmark()}</div>
      <button class="clsBtn" id="cls" aria-haspopup="menu" aria-expanded="false" aria-controls="menu" aria-label="${cls ? `Menü öffnen, Klasse ${esc(M.classLabel(cls))}, Bereich ${VIEWS[view]}${openN ? `, ${openN} offene Abgaben in Listen` : ''}${hinN ? `, ${hinN} ${hinN === 1 ? 'Hinweis' : 'Hinweise'}` : ''}` : 'Menü öffnen, noch keine Klasse'}">
        ${cls ? `${icon(view)}<span>${VIEWS[view]}</span>` : `${icon('plus')}<span>Klasse anlegen</span>`}${icon('down')}${nb}</button>
      <button class="iconBtn" id="tools" aria-label="Tools" title="Tools">${icon('tools')}</button>
      <button class="iconBtn" id="cfg" aria-label="Einstellungen">${icon('gear')}</button>
      <button class="iconBtn" id="lock" aria-label="Jetzt sperren" title="Jetzt sperren">${icon('lock')}</button>
    </header>
    <main id="main"></main>`;

  animateEyes($('.top .lebendig'), { ruhig: true });
  // Auch ohne Klasse öffnet der Knopf das Menü (Wunsch von Max: auf dem Handy klein oben rechts, wie sonst auch)
  $('#cls').onclick = () => toggleMenu(root);
  $('#cfg').onclick = settingsSheet;
  $('#tools').onclick = toolsSheet;
  $('#lock').onclick = () => vault.lock();

  const main = $('#main');
  if (!cls) { main.innerHTML = firstRun(); bindFirstRun(main); return; }
  const kids = M.students(cls.id);
  if (view === 'klasse') { main.innerHTML = Tag.classView(cls, kids, sy); Tag.bind(main, kids); }
  else if (view === 'lernende') main.innerHTML = kidsView(cls, kids);
  else if (view === 'noten') { main.innerHTML = Noten.view(cls, kids); Noten.bind(main, cls, kids, () => render(root)); }
  else if (view === 'hinweise') { main.innerHTML = Hinweise.view(cls, kids); Hinweise.bind(main, cls, kids); }
  else if (view === 'listen') { main.innerHTML = Listen.view(cls, kids); Listen.bind(main, cls, kids, () => render(root)); }
  main.querySelectorAll('[data-pv]').forEach((b) => { b.onclick = () => editKid(b.dataset.pv, 'verlauf'); });
  main.querySelector('#add')?.addEventListener('click', () => editKid(null));
  main.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { view = b.dataset.go; render(root); }; });
  const side = document.getElementById('side');
  if (side) side.scrollTop = sideTop;
  if (fk) root.querySelector(`[data-fk="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
}

// ---------- Menü am Klassenknopf ----------
let profilOffen = null; // zuletzt geöffnetes Profil (für das automatische Neuladen beim Testen)
let openN = 0; // offene Abgaben in Listen
let hinN = 0; // aktive Hinweise
const PHONE = matchMedia('(max-width:620px)'); // gleiche Grenze wie im CSS
function toggleMenu(root) {
  const btn = $('#cls');
  if ($('#menu')) return closeMenu();
  const cls = M.activeClass();
  const menu = document.createElement('div');
  menu.id = 'menu'; menu.className = 'menu'; menu.setAttribute('role', 'menu');
  menu.setAttribute('aria-label', cls ? `Bereiche der Klasse ${M.classLabel(cls)}` : 'Menü');
  menu.innerHTML = (!cls ? `<button role="menuitem" data-new>${icon('plus')}<span>Klasse anlegen</span></button>` : views(cls).map(([k, l]) =>
    `<button role="menuitem" data-v="${k}"${view === k ? ' aria-current="page"' : ''}>${icon(k)}<span>${l}</span>${k === 'listen' && openN ? `<i class="nbadge" aria-label="${openN} offen">${openN > 99 ? '99+' : openN}</i>` : ''}${k === 'hinweise' && hinN ? `<i class="nbadge" aria-label="${hinN} neu">${hinN > 99 ? '99+' : hinN}</i>` : ''}</button>`).join('')
    + `<div class="sep" role="separator"></div><button role="menuitem" class="switch" data-switch>${icon('swap')}<span>Klasse wechseln</span></button>`)
    // Auf dem Handy stehen Einstellungen und Sperren im Menü statt in der Kopfleiste (Wunsch von Max)
    + (PHONE.matches ? `<div class="sep" role="separator"></div><button role="menuitem" data-tools>${icon('tools')}<span>Tools</span></button><button role="menuitem" data-cfg>${icon('gear')}<span>Einstellungen</span></button><button role="menuitem" data-lock>${icon('lock')}<span>Jetzt sperren</span></button>` : '');
  const b = btn.getBoundingClientRect();
  menu.style.top = `${b.bottom + 8}px`;
  menu.style.right = `${Math.max(12, innerWidth - b.right)}px`;
  document.body.append(menu);
  btn.setAttribute('aria-expanded', 'true');
  const items = [...menu.querySelectorAll('[role=menuitem]')];
  (items.find((i) => i.hasAttribute('aria-current')) || items[0]).focus();
  menu.onclick = (e) => {
    const it = e.target.closest('[role=menuitem]'); if (!it) return;
    closeMenu();
    if (it.hasAttribute('data-switch')) return classSheet();
    if (it.hasAttribute('data-new')) return editClass(null);
    if (it.hasAttribute('data-cfg')) return settingsSheet();
    if (it.hasAttribute('data-tools')) return toolsSheet();
    if (it.hasAttribute('data-lock')) return vault.lock();
    if (it.dataset.v === 'listen') Listen.reset();
    if (it.dataset.v === 'noten') Noten.reset();
    if (it.dataset.v === 'hinweise') Hinweise.reset();
    view = it.dataset.v; render(root);
  };
  menu.onkeydown = (e) => {
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Escape') { closeMenu(); btn.focus(); }
    else if (e.key === 'Tab') closeMenu();
  };
  setTimeout(() => document.addEventListener('pointerdown', outside, true), 0);
  addEventListener('resize', closeMenu, { once: true });
}
function outside(e) { if (!e.target.closest('#menu, #cls')) closeMenu(); }
function closeMenu() {
  $('#menu')?.remove();
  $('#cls')?.setAttribute('aria-expanded', 'false');
  document.removeEventListener('pointerdown', outside, true);
}

// ---------- Bereiche, die noch kommen ----------

// ---------- Erster Start ----------
const firstRun = () => `<div class="empty" style="margin-top:24px">
  <b>Noch keine Klasse angelegt</b>
  <p>Lege deine Klasse an. Zum Ausprobieren gibt es eine Beispielklasse mit erfundenen Lernenden.</p>
  <div class="row" style="justify-content:center"><button class="btn pri" id="newCls">${icon('plus')}Klasse anlegen</button>
  <label class="btn">${icon('dateiRein')}Klasse importieren<input type="file" id="cimp0" accept=".json,application/json" hidden></label>
  <button class="btn" id="demo">Beispielklasse ausprobieren</button></div></div>`;
function bindFirstRun(main) {
  main.querySelector('#newCls').onclick = () => editClass(null);
  main.querySelector('#cimp0').onchange = importDatei; // z. B. eine Klasse, die eine Kollegin exportiert hat
  main.querySelector('#demo').onclick = () => { testClass(); done('Beispielklasse mit erfundenen Lernenden angelegt'); };
}

// ---------- Ansicht Lernende ----------
// Nur der Name im Knopf (Wunsch von Max, 2026-12-05): die Kontaktzeile darunter ist weggefallen.
// Ist ein Elterngespräch vorbereitet, aber nicht abgeschlossen, steht rechts ein kleines gelbes Schild.
function kidsView(cls, kids) {
  return `<div class="head"><h2>Lernende</h2><button class="btn pri addBtn" id="add" aria-label="Lernende hinzufügen">${icon('plus')}<span>Lernende hinzufügen</span></button></div>
    ${kids.length ? `<div class="list">${kids.map((s) => `<div class="item"><button type="button" class="itemAuf" data-pv="${esc(s.id)}" aria-label="Details von ${esc(s.vorname)} ${esc(s.nachname)} öffnen">${avatar(s, 'sm')}<div class="tx"><b>${esc(s.vorname)} ${esc(s.nachname)}</b>${GS.vonKind(s.id).some((g) => !g.fertig) ? '<i class="gdTag">Gespräch vorbereitet</i>' : ''}</div></button>
      <button type="button" class="iconBtn soft pdet" data-pv="${esc(s.id)}" aria-label="Details von ${esc(s.vorname)} öffnen" title="Details öffnen">${icon('details')}</button></div>`).join('')}</div>`
      : `<div class="empty"><b>Noch keine Lernenden</b><p>Tippe auf „+“, um Lernende hinzuzufügen.</p></div>`}`;
}

// Reiter „Elterngespräch“: die bisher geführten Gespräche (Wunsch von Max), neueste oben
// Was im Gespräch steht (bei Entwürfen: was schon vorbereitet ist)
function zusammen(x) {
  const n = (a, e, m) => (a?.length ? `${a.length} ${a.length === 1 ? e : m}` : '');
  const teile = [n(x.staerken, 'Stärke', 'Stärken'), n(x.felder, 'Entwicklungsfeld', 'Entwicklungsfelder'), n(x.vereinbarungen, 'Vereinbarung', 'Vereinbarungen')].filter(Boolean);
  if (x.fertig) return teile.join(' · ') || 'Nichts festgehalten'; // ohne Teilnehmende (Wunsch von Max)
  return teile.length ? `Vorbereitet: ${teile.join(' · ')}` : 'Noch nichts vorbereitet';
}
function gespraeche(id) {
  const gs = GS.vonKind(id);
  const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'], tag = (d) => { const [y, m, t] = d.split('-').map(Number); return `${WT[new Date(y, m - 1, t).getDay()]}, ${t}.${m}.${y}`; };
  if (!gs.length) return '<div class="empty"><b>Noch keine Elterngespräche</b><p>Tippe oben auf „Neues Elterngespräch“. Dann siehst du alle wichtigen Daten auf einen Blick und hältst Vereinbarungen und Unterschriften fest.</p></div>';
  return `<ul class="pgliste">${gs.map((x) => `<li><button type="button" data-gid="${esc(x.id)}"><span class="pg-sym${x.fertig ? '' : ' ent'}">${icon(x.fertig ? 'gespraech' : 'edit')}</span>
    <span class="pg-t"><b>${esc(tag(x.datum))}</b><small>${esc(zusammen(x))}</small></span>
    <span class="pg-st${x.fertig ? '' : ' ent'}">${x.fertig ? 'Abgeschlossen' : 'Entwurf'}</span>${icon('right')}</button></li>`).join('')}</ul>`;
}

// Profil (Wunsch von Max): vier Reiter mit Symbol – Verlauf, Leistungen, Elterngespräch, Bearbeiten.
const TEILE = [['verlauf', 'verlauf', 'Verlauf'], ['leistungen', 'noten', 'Leistungen'], ['gespraech', 'gespraech', 'Elterngespräch'], ['angaben', 'edit', 'Bearbeiten']];
function editKid(id, teil = 'angaben') {
  profilOffen = id ? { id, teil } : null;
  const s = id ? M.getStudent(id) : { vorname: '', nachname: '', mail1: '', mail2: '', geburtstag: '', photo: '' };
  let photo = s.photo || '';
  const kids = id ? M.students(s.classId) : [];
  // Pfeile zum vorherigen/nächsten Kind (Wunsch von Max): Reihenfolge wie in der Liste, der offene Reiter bleibt
  const pos = kids.findIndex((k) => k.id === id), vorh = kids[pos - 1], naechst = kids[pos + 1];
  const pfeil = (k, r) => `<button type="button" class="iconBtn soft" data-pgo="${k ? esc(k.id) : ''}" aria-label="${r < 0 ? 'Vorherige Person' : 'Nächste Person'}${k ? `: ${esc(k.vorname)}` : ''}" ${k ? '' : 'disabled'}>${icon(r < 0 ? 'left' : 'right')}</button>`;
  const sh = openSheet(`<div class="sh">${id ? `${avatar(s, 'sm')}<h3>${esc(s.vorname)} ${esc(s.nachname)}</h3><button type="button" class="btn pri pneu" id="pgneu">${icon('gespraech')}<span>${GS.entwurf(id) ? 'Elterngespräch fortsetzen' : 'Neues Elterngespräch'}</span></button>` : '<h3>Lernende hinzufügen</h3>'}<button class="x" aria-label="Schließen">×</button>
    ${id ? `<div class="pteilrow">${kids.length > 1 ? pfeil(vorh, -1) : ''}<div class="seg seg3 pteil" role="tablist" aria-label="Profil">${TEILE.map(([k, ic, l]) => `<button type="button" role="tab" data-teil="${k}" aria-pressed="${teil === k}" aria-selected="${teil === k}" title="${l}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>${kids.length > 1 ? pfeil(naechst, 1) : ''}</div>` : ''}</div>
    ${id ? `<div data-pane="verlauf" class="verlauf"${teil === 'verlauf' ? '' : ' hidden'}></div>
    <div data-pane="leistungen" class="pleist"${teil === 'leistungen' ? '' : ' hidden'}></div>
    <div data-pane="gespraech" class="pgl"${teil === 'gespraech' ? '' : ' hidden'}>${gespraeche(id)}</div>` : ''}
    <form id="kf" class="form pform" data-pane="angaben" novalidate${teil === 'angaben' ? '' : ' hidden'}>
      <!-- Aufgeräumt wie das Elterngespräch (Wunsch von Max): Überschrift mit Symbol, Felder in Kästen, Löschen deutlich abgesetzt -->
      <section class="pblock"><h4>${icon('kind')}Kind</h4><div class="pbox">
        <div class="photo"><span id="pv">${avatar({ ...s, id: id || 'neu', photo }, 'lg')}</span>
          <label class="btn">${icon('camera')}Foto wählen<input type="file" id="pf" accept="image/*" hidden></label>
          <button type="button" class="btn ghost" id="pr" ${photo ? '' : 'hidden'}>Foto entfernen</button></div>
        <div class="two"><label class="f">Vorname<input type="text" id="vn" value="${esc(s.vorname)}" autocomplete="off"></label>
          <label class="f">Nachname<input type="text" id="nn" value="${esc(s.nachname)}" autocomplete="off"></label></div>
        <div class="two"><label class="f"><span>Geburtstag <small>(optional)</small></span><input type="date" id="gb" value="${esc(s.geburtstag)}"></label></div>
      </div></section>
      <section class="pblock"><h4>${icon('mail')}Eltern</h4><div class="pbox">
        <div class="two"><label class="f">E-Mail<input type="email" id="m1" value="${esc(s.mail1)}" autocomplete="off" inputmode="email"></label>
          <label class="f"><span>Zweite E-Mail <small>(optional)</small></span><input type="email" id="m2" value="${esc(s.mail2)}" autocomplete="off" inputmode="email"></label></div>
      </div></section>
      <p class="err" id="err" role="alert"></p>
      <div class="row acts"><span class="spacer"></span>
        <button class="btn pri">Speichern</button></div>
      ${id ? `<section class="pweg"><div><b>Profil löschen</b><small>Entfernt ${esc(s.vorname)} mit allen Einträgen und Noten aus dieser Klasse.</small></div>
        <button type="button" class="btn delBtn" id="kd">${icon('trash')}Profil löschen</button></section>` : ''}
    </form>`);
  if (id) {
    const box = sh.querySelector('[data-pane=verlauf]'), lbox = sh.querySelector('[data-pane=leistungen]');
    const neu = () => { box.innerHTML = Verlauf.html(s, kids); Verlauf.bind(box, s, neu, () => editKid(id, 'verlauf')); };
    neu();
    lbox.innerHTML = Noten.kindLeistungen(s);
    // Übersicht: Antippen springt zur Fachkarte
    // (unter dem festen Kopf, damit der Fachname sichtbar bleibt)
    lbox.querySelectorAll('[data-kzu]').forEach((b) => { b.onclick = () => {
      const k = lbox.querySelector(`[data-kfid="${CSS.escape(b.dataset.kzu)}"]`), kopf = sh.querySelector(':scope > .sh');
      if (!k) return;
      sh.scrollBy({ top: k.getBoundingClientRect().top - (kopf ? kopf.getBoundingClientRect().bottom : sh.getBoundingClientRect().top) - 12, behavior: 'smooth' });
    }; });
    // Graphen erst zeichnen, wenn „Leistungen“ sichtbar ist (sonst stimmt die Breite nicht)
    let gezeichnet = false;
    const zeige = (k) => {
      sh.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== k; });
      sh.querySelectorAll('[data-teil]').forEach((x) => { const an = x.dataset.teil === k; x.setAttribute('aria-pressed', an); x.setAttribute('aria-selected', an); });
      // Kein Verschwimmen hier (Wunsch von Max): hinter dem Profil sind keine Noten anderer Kinder zu sehen. Nur in den Noten.
      if (k === 'leistungen' && !gezeichnet) { gezeichnet = true; Noten.kurvenZeichnen(lbox, s); }
    };
    sh.querySelectorAll('[data-teil]').forEach((b) => { b.onclick = () => { profilOffen.teil = b.dataset.teil; zeige(b.dataset.teil); }; });
    sh.querySelectorAll('[data-pgo]').forEach((b) => { b.onclick = () => { if (b.dataset.pgo) editKid(b.dataset.pgo, profilOffen.teil); }; });
    // Elterngespräch: Dashboard über den ganzen Bildschirm; danach zurück ins Profil (Reiter Elterngespräch)
    const gd = (gid) => { closeAll(); Gespraech.oeffne(M.getStudent(id), gid, () => editKid(id, 'gespraech')); };
    sh.querySelector('#pgneu').onclick = () => gd(null);
    sh.querySelectorAll('[data-gid]').forEach((b) => { b.onclick = () => gd(b.dataset.gid); });
    zeige(teil);
  }
  const pv = sh.querySelector('#pv'), pr = sh.querySelector('#pr');
  sh.querySelector('#pf').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { photo = await shrinkPhoto(f); pv.innerHTML = avatar({ ...s, photo }, 'lg'); pr.hidden = false; }
    catch { toast('Das Bild konnte nicht gelesen werden.'); }
  };
  pr.onclick = () => { photo = ''; pv.innerHTML = avatar({ ...s, id: id || 'neu', photo: '' }, 'lg'); pr.hidden = true; };
  sh.querySelector('#kf').onsubmit = (e) => {
    e.preventDefault();
    const v = (q) => sh.querySelector(q).value;
    try {
      const saved = M.saveStudent({ id, vorname: v('#vn'), nachname: v('#nn'), mail1: v('#m1'), mail2: v('#m2'), geburtstag: v('#gb'), photo });
      if (!id) Lists.addToActive(saved, M.students(saved.classId)); // neu: automatisch in aktive Listen
      closeSheet(); done(id ? 'Änderungen gespeichert' : `${v('#vn').trim()} hinzugefügt`);
    } catch (ex) { sh.querySelector('#err').textContent = ex.message; }
  };
  sh.querySelector('#kd')?.addEventListener('click', async () => {
    if (!(await confirmSheet(`${s.vorname} ${s.nachname} löschen?`, 'Das Profil und alle zugehörigen Daten werden aus dieser Klasse entfernt.'))) return;
    const gone = M.deleteStudent(id);
    toast(`${gone.s.vorname} gelöscht`, () => M.restoreStudent(gone));
  });
}

// ---------- Schuljahreswechsel (Etappe 7, Wunsch von Max) ----------
// Beim ersten Öffnen im neuen Schuljahr: „3a wird zur 4a?“ Die Klasse läuft weiter, das alte Schuljahr bleibt im Verlauf lesbar.
// Abgänger (nach Klasse 4) kommen ins Archiv oder werden gelöscht. „Später“ fragt beim nächsten Öffnen wieder.
function schuljahrSheet() {
  const sy = schoolYear(), vor = shiftYear(sy, -1);
  const liste = offeneWechsel(vault.list('class'));
  if (!liste.length) return;
  const wahl = {}; // nichts vorgewählt (Wunsch von Max): jede Klasse bewusst entscheiden
  const lab = (c, st) => M.classLabel({ ...c, stufen: { [sy.id]: st } }, sy);
  const optionen = (x) => (x.neu ? [[`s${x.neu}`, `Wird zur ${lab(x.cls, x.neu)}`], [`s${x.alt}`, `Bleibt ${lab(x.cls, x.alt)}`], ['archiv', 'Archivieren']]
    : [['archiv', 'Archivieren'], ['loeschen', 'Löschen']]);
  const empfohlen = (x) => (x.neu ? `s${x.neu}` : 'archiv'); // kleines Schild „Empfohlen“, aber nicht vorgewählt (Wunsch von Max, Variante 1)
  const sh = openSheet(`<div class="sh"><h3>Neues Schuljahr ${esc(sy.label)}</h3><button class="x" aria-label="Schließen">×</button></div>
    <p class="sub">Wie geht es mit deinen Klassen weiter? Alles aus dem Schuljahr ${esc(vor.label)} bleibt erhalten und ist im Verlauf weiter zu sehen.</p>
    <div class="sjl">${liste.map((x) => `<section class="sjk"><div class="sjt"><b>${esc(M.classLabel(x.cls, vor))}</b><small>${x.neu ? `Im Schuljahr ${esc(vor.label)}` : `Abgänger · im Schuljahr ${esc(vor.label)} in Klasse 4`} · ${M.students(x.cls.id).length} Lernende</small></div>
      <div class="seg sjseg" role="radiogroup" aria-label="${esc(M.classLabel(x.cls, vor))}" style="grid-template-columns:repeat(${optionen(x).length},1fr)">${optionen(x).map(([k, l]) => `<button type="button" role="radio" data-sj="${esc(x.cls.id)}" data-w="${k}" aria-checked="false" aria-pressed="false"${k === 'loeschen' ? ' class="sjdel"' : k === empfohlen(x) ? ' class="empf"' : ''}>${k === empfohlen(x) ? '<i class="sjtip">Empfohlen</i>' : ''}${icon('check')}<span>${esc(l)}</span></button>`).join('')}</div></section>`).join('')}</div>
    <div class="row acts"><button type="button" class="btn ghost" id="sjsp">Später</button><span class="spacer"></span><button type="button" class="btn pri" id="sjok" disabled>Übernehmen</button></div>`);
  const ok = sh.querySelector('#sjok');
  const pruefe = () => { const fehlt = liste.filter((x) => !wahl[x.cls.id]).length; ok.disabled = fehlt > 0; ok.title = fehlt ? 'Erst für jede Klasse auswählen' : ''; };
  sh.querySelectorAll('[data-sj]').forEach((b) => { b.onclick = () => {
    wahl[b.dataset.sj] = b.dataset.w;
    sh.querySelectorAll(`[data-sj="${CSS.escape(b.dataset.sj)}"]`).forEach((x) => { const an = x === b; x.setAttribute('aria-pressed', an); x.setAttribute('aria-checked', an); });
    pruefe();
  }; });
  sh.querySelector('#sjsp').onclick = closeSheet;
  ok.onclick = async () => {
    if (ok.disabled) return;
    const weg = liste.filter((x) => wahl[x.cls.id] === 'loeschen');
    if (weg.length && !(await confirmSheet(`${weg.map((x) => M.classLabel(x.cls, vor)).join(', ')} endgültig löschen?`, 'Die Klasse mit allen Lernenden, Einträgen, Noten und Gesprächen wird gelöscht. Im Archiv bliebe alles erhalten.', 'Löschen'))) { schuljahrSheet(); return; }
    for (const x of liste) {
      const w = wahl[x.cls.id];
      if (w === 'archiv') M.archiviere(x.cls.id);
      else if (w === 'loeschen') M.deleteClass(x.cls.id);
      else M.stufeImSchuljahr(x.cls.id, Number(w.slice(1)), sy);
    }
    closeAll(); done(`Willkommen im Schuljahr ${sy.label}`);
  };
}

// ---------- Klassen wechseln und verwalten ----------
function classSheet() {
  const cur = M.activeClass();
  const all = M.classes(), arch = M.archivKlassen();
  const sh = openSheet(`<div class="sh"><h3>Klasse wählen</h3><button class="x" aria-label="Schließen">×</button></div>
    <div class="choice clist">${all.map((c) => `<div class="crow"><button data-c="${esc(c.id)}" aria-current="${c.id === cur?.id}">${esc(M.classLabel(c))}${c.test ? ' <small>Beispiel</small>' : `<small>${M.students(c.id).length} Lernende</small>`}</button>
      <button class="iconBtn soft cedit" data-ce="${esc(c.id)}" aria-label="${esc(M.classLabel(c))} bearbeiten">${icon('edit')}</button></div>`).join('')}
      <button class="cnew" id="nc">${icon('plus')}<span>Neue Klasse</span></button></div>
    <div class="cio">${all.length ? `<button type="button" class="btn" id="cexp">${icon('dateiRaus')}Klasse exportieren</button>` : ''}
      <label class="btn">${icon('dateiRein')}Klasse importieren<input type="file" id="cimp" accept=".json,application/json" hidden></label></div>
    ${arch.length ? `<h4 class="seth">Archiv</h4><p class="sub">Abgeschlossene Klassen. Ihre Daten bleiben erhalten, bis du sie löschst.</p>
      <div class="choice clist carch">${arch.map((c) => { const sy = shiftYear(schoolYear(), Number(c.archiviert.sy) - Number(schoolYear().id)); return `<div class="crow"><span class="carcht"><b>${esc(M.classLabel(c, shiftYear(sy, -1)))}</b><small>Schuljahr ${esc(shiftYear(sy, -1).label)} · ${M.students(c.id).length} Lernende</small></span>
        <button class="btn" data-zur="${esc(c.id)}">Zurückholen</button><button class="iconBtn soft cedit" data-cdel="${esc(c.id)}" aria-label="${esc(M.classLabel(c, shiftYear(sy, -1)))} endgültig löschen">${icon('trash')}</button></div>`; }).join('')}</div>` : ''}`);
  sh.querySelectorAll('[data-c]').forEach((b) => { b.onclick = () => { M.setActiveClass(b.dataset.c); closeSheet(); }; });
  sh.querySelectorAll('[data-zur]').forEach((b) => { b.onclick = () => { M.archiviere(b.dataset.zur, false); M.stufeImSchuljahr(b.dataset.zur, gradeOf(M.getClass(b.dataset.zur)) || 1); M.setActiveClass(b.dataset.zur); closeAll(); done('Klasse zurückgeholt'); }; });
  sh.querySelectorAll('[data-cdel]').forEach((b) => { b.onclick = async () => {
    const c = M.getClass(b.dataset.cdel);
    if (!(await confirmSheet(`${M.classLabel(c)} endgültig löschen?`, 'Die Klasse mit allen Lernenden, Einträgen, Noten und Gesprächen wird gelöscht.', 'Löschen'))) { classSheet(); return; }
    M.deleteClass(c.id); classSheet(); done('Klasse gelöscht');
  }; });
  sh.querySelector('#nc').onclick = () => editClass(null);
  // Klasse exportieren und importieren (Wunsch von Max)
  sh.querySelector('#cexp')?.addEventListener('click', () => exportSheet());
  sh.querySelector('#cimp').onchange = importDatei;
  // Jede Klasse hat ihren eigenen Stift zum Bearbeiten (Wunsch von Max)
  sh.querySelectorAll('[data-ce]').forEach((b) => { b.onclick = () => editClass(b.dataset.ce); });
}

// ---------- Klasse exportieren / importieren (Wunsch von Max) ----------
const UMFANG_TEXT = {
  basic: ['Basic', 'Lernende mit Namen, Geburtstagen, Eltern-Mails und Fotos'],
  erweitert: ['Erweitert', 'Zusätzlich Einträge, Noten, Listen, Hinweise und Elterngespräche']
};
// PIN-Felder: nur Ziffern, höchstens 4 (iPad/iPhone zeigen dafür die Zahlentastatur)
const nurZiffern = (sh) => sh.querySelectorAll('input.pin').forEach((i) => { i.oninput = () => { const v = i.value.replace(/\D/g, '').slice(0, 4); if (v !== i.value) i.value = v; }; });
function exportSheet() {
  const all = M.classes(), cur = M.activeClass();
  let klasse = (cur && all.some((c) => c.id === cur.id) ? cur : all[0]).id, umfang = null;
  const wahl = (name, opts, aktiv) => opts.map(([k, l, sub]) => `<button type="button" role="radio" data-${name}="${esc(k)}" aria-checked="${k === aktiv}" aria-pressed="${k === aktiv}">${icon('check')}<span>${esc(l)}${sub ? `<small>${esc(sub)}</small>` : ''}</span></button>`).join('');
  const sh = openSheet(`<div class="sh"><h3>Klasse exportieren</h3><button class="x" aria-label="Schließen">×</button></div>
    <form class="form" id="expf" novalidate>
      ${all.length > 1 ? `<h4 class="seth">Klasse</h4><div class="seg sjseg exwahl" role="radiogroup" aria-label="Klasse">${wahl('k', all.map((c) => [c.id, M.classLabel(c)]), klasse)}</div>` : `<p class="sub">Klasse <b>${esc(M.classLabel(all[0]))}</b></p>`}
      <h4 class="seth">Was soll mit?</h4>
      <div class="seg sjseg exwahl exumf" role="radiogroup" aria-label="Umfang">${wahl('u', Object.entries(UMFANG_TEXT).map(([k, [l, sub]]) => [k, l, sub]), umfang)}</div>
      <h4 class="seth">PIN für diese Datei</h4>
      <p class="sub">Vier Ziffern schützen die Datei. Gib die PIN der Person, die die Klasse bekommt, auf anderem Weg weiter – nicht in derselben Mail.</p>
      <div class="pinreihe"><label class="f">PIN<input id="expw1" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" class="pin"></label>
      <label class="f">PIN wiederholen<input id="expw2" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" class="pin"></label></div>
      <p class="sub" id="exname"></p>
      <p class="err" id="experr" role="alert"></p>
      <div class="row acts"><span class="spacer"></span><button class="btn pri" id="exok">${icon('dateiRaus')}Exportieren</button></div>
    </form>`);
  const err = sh.querySelector('#experr'), ok = sh.querySelector('#exok'), name = sh.querySelector('#exname');
  nurZiffern(sh);
  const zeige = () => {
    sh.querySelectorAll('[data-k]').forEach((b) => { const an = b.dataset.k === klasse; b.setAttribute('aria-pressed', an); b.setAttribute('aria-checked', an); });
    sh.querySelectorAll('[data-u]').forEach((b) => { const an = b.dataset.u === umfang; b.setAttribute('aria-pressed', an); b.setAttribute('aria-checked', an); });
    name.innerHTML = umfang ? `Dateiname: <b>${esc(KD.dateiname(M.classLabel(M.getClass(klasse)), umfang))}</b>` : '';
  };
  sh.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => { klasse = b.dataset.k; zeige(); }; });
  sh.querySelectorAll('[data-u]').forEach((b) => { b.onclick = () => { umfang = b.dataset.u; err.textContent = ''; zeige(); }; });
  zeige();
  sh.querySelector('#expf').onsubmit = async (e) => {
    e.preventDefault();
    const p1 = sh.querySelector('#expw1').value, p2 = sh.querySelector('#expw2').value;
    err.textContent = '';
    if (!umfang) { err.textContent = 'Wähle aus, was mit soll: Basic oder Erweitert.'; return; }
    if (!/^\d{4}$/.test(p1)) { err.textContent = 'Die PIN besteht aus genau 4 Ziffern.'; return; }
    if (p1 !== p2) { err.textContent = 'Die beiden PINs stimmen nicht überein.'; return; }
    ok.disabled = true; ok.textContent = 'Wird verpackt …';
    const c = M.getClass(klasse);
    let datei;
    try { datei = new File([await KD.packen(M.klassenDaten(klasse, umfang), umfang, p1)], KD.dateiname(M.classLabel(c), umfang), { type: 'application/json' }); }
    catch { ok.disabled = false; ok.innerHTML = `${icon('dateiRaus')}Exportieren`; err.textContent = 'Die Datei ließ sich nicht erstellen.'; return; }
    ok.disabled = false; ok.innerHTML = `${icon('dateiRaus')}Exportieren`;
    dateiAbgeben(datei, { titel: datei.name, bereit: 'Export ist bereit', knopf: 'Jetzt exportieren', abbruch: 'Export abgebrochen',
      fertig: () => { closeAll(); done(`${M.classLabel(c)} exportiert`); } });
  };
}
async function importDatei(e) {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  let paket;
  try { paket = KD.auspacken(await f.text()); }
  catch (ex) { toast(ex.message === 'sicherung' ? 'Das ist eine Sicherung. Die spielst du unter Einstellungen → Sicherheit & Daten ein.' : ex.message === 'zu-neu' ? 'Diese Datei stammt aus einer neueren Version von klassenblick.' : 'Das ist keine exportierte klassenblick-Klasse.'); return; }
  importSheet(paket, f.name);
}
function importSheet(paket, dateiName) {
  const [ul, usub] = UMFANG_TEXT[paket.umfang];
  const sh = openSheet(`<div class="sh"><h3>Klasse importieren</h3><button class="x" aria-label="Schließen">×</button></div>
    <section class="sichbox"><div class="sichst">${icon('dateiRein')}<span><b>${esc(dateiName)}</b><small>${esc(ul)}: ${esc(usub)}${paket.erstellt ? ` · exportiert am ${esc(datumZeit(paket.erstellt))}` : ''}</small></span></div></section>
    <form class="form" id="impf" novalidate>
      <label class="f">PIN dieser Datei<input id="impw" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" class="pin"></label>
      <p class="err" id="imperr" role="alert"></p>
      <div class="row acts"><span class="spacer"></span><button class="btn pri" id="impr">Prüfen</button></div>
    </form>
    <div id="impok" hidden></div>`);
  const pw = sh.querySelector('#impw'), err = sh.querySelector('#imperr'), pr = sh.querySelector('#impr');
  nurZiffern(sh);
  setTimeout(() => pw.focus(), 50);
  sh.querySelector('#impf').onsubmit = async (e) => {
    e.preventDefault();
    err.textContent = ''; pr.disabled = true; pr.textContent = 'Wird geprüft …';
    let x;
    try { x = await KD.oeffnen(paket, pw.value); }
    catch (ex) { err.textContent = ex.message === 'falsch' ? 'Die PIN passt nicht zu dieser Datei.' : 'Die Datei ist beschädigt und lässt sich nicht lesen.'; pr.disabled = false; pr.textContent = 'Prüfen'; return; }
    const u = KD.uebersicht(x), label = M.classLabel(x.cls), schon = M.classes().some((c) => M.classLabel(c) === label);
    // Aufgeräumt (Wunsch von Max): Kasten mit Klasse und Zahlen, darunter ggf. ein kurzer Hinweis
    const zahlen = [[u.lernende, 'Lernende', 'Lernende']].concat(paket.umfang === 'erweitert' ? [[u.eintraege, 'Eintrag', 'Einträge'], [u.noten, 'Note', 'Noten'], [u.listen, 'Liste', 'Listen'], [u.gespraeche, 'Elterngespräch', 'Elterngespräche']] : [])
      .filter(([z], i) => z || !i);
    sh.querySelector('#impf').hidden = true;
    const ok = sh.querySelector('#impok'); ok.hidden = false;
    ok.innerHTML = `<section class="impsum"><div class="impkopf">${icon('check')}<span><b>${esc(label)}</b><small>PIN stimmt – bereit zum Importieren</small></span></div>
        <ul class="impzahlen">${zahlen.map(([z, e1, m]) => `<li><b>${z}</b>${z === 1 ? e1 : m}</li>`).join('')}</ul></section>
      ${schon ? `<p class="imphin">${icon('hin')}<span>Eine Klasse ${esc(label)} gibt es schon. Die importierte kommt zusätzlich dazu, deine bisherige bleibt unverändert.</span></p>` : ''}
      <div class="row acts"><span class="spacer"></span><button type="button" class="btn pri" id="impein">${icon('dateiRein')}Jetzt importieren</button></div>`;
    ok.querySelector('#impein').onclick = (ev) => {
      ev.currentTarget.disabled = true;
      const cls = M.importiereKlasse(KD.neueIds(x, vault.uid));
      M.setActiveClass(cls.id); closeAll(); done(`${M.classLabel(cls)} importiert`);
    };
  };
}

function editClass(id) {
  const c = id ? M.getClass(id) : null;
  let stufe = c ? gradeOf(c) || 1 : 1;
  // Kürzel: eigenes Feld; ältere Klassen hatten es im Namen (höchstens 2 Zeichen)
  const legacy = c && c.kuerzel === undefined && String(c.name || '').trim().length <= 2;
  let kz = (c ? (legacy ? c.name : c.kuerzel) || '' : '').trim().toLowerCase();
  const nameAlt = c ? (legacy ? '' : c.name || '') : '';
  const KZ = ['a', 'b', 'c', 'd', 'e'];
  const eigen = kz && !KZ.includes(kz);
  const sh = openSheet(`<div class="sh"><h3>${id ? 'Klasse bearbeiten' : 'Neue Klasse'}</h3><button class="x" aria-label="Schließen">×</button></div>
    <form id="cf" class="form" novalidate>
      <div class="f" role="group" aria-label="Jahrgangsstufe"><span style="font-size:15px;font-weight:700;color:var(--mut)">Jahrgangsstufe im Schuljahr ${schoolYear().label}</span>
        <div class="seg" id="seg">${[1, 2, 3, 4].map((n) => `<button type="button" data-s="${n}" aria-pressed="${n === stufe}">${n}</button>`).join('')}</div></div>
      <div class="f" role="group" aria-label="Kürzel"><span style="font-size:15px;font-weight:700;color:var(--mut)">Kürzel</span>
        <div class="seg seg6" id="kseg">${KZ.map((k) => `<button type="button" data-k="${k}" aria-pressed="${k === kz}">${k}</button>`).join('')}<button type="button" data-k="+" aria-pressed="${!!eigen}" aria-label="Anderes Kürzel">+</button></div>
        <input type="text" id="kx" value="${esc(eigen ? kz : '')}" autocomplete="off" maxlength="4" aria-label="Anderes Kürzel" placeholder="z. B. f oder ab"${eigen ? '' : ' hidden'}></div>
      <label class="f">Klassenname<input type="text" id="cn" value="${esc(nameAlt)}" autocomplete="off" maxlength="40"></label>
      <div class="pvBox" aria-live="polite"><small>Anzeige</small><b id="pv"></b></div>
      <div class="row acts">${id ? '<button type="button" class="btn del" id="cd">Klasse löschen</button>' : ''}<span class="spacer"></span><button class="btn pri">Speichern</button></div>
    </form>`);
  const pv = sh.querySelector('#pv'), cn = sh.querySelector('#cn'), kx = sh.querySelector('#kx');
  const kuerzel = () => (kx.hidden ? kz : kx.value).trim().toLowerCase();
  const preview = () => { pv.textContent = `${M.classLabel({ kuerzel: kuerzel(), name: cn.value, stufen: { [schoolYear().id]: stufe } })}`; };
  preview(); cn.oninput = preview; kx.oninput = preview;
  sh.querySelector('#kseg').onclick = (e) => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    const was = b.getAttribute('aria-pressed') === 'true';
    sh.querySelectorAll('#kseg button').forEach((x) => x.setAttribute('aria-pressed', 'false'));
    if (b.dataset.k === '+') { kx.hidden = was; if (!was) { b.setAttribute('aria-pressed', 'true'); kx.focus(); } kz = ''; }
    else { kx.hidden = true; kz = was ? '' : b.dataset.k; if (!was) b.setAttribute('aria-pressed', 'true'); }
    preview();
  };
  sh.querySelector('#seg').onclick = (e) => {
    const b = e.target.closest('[data-s]'); if (!b) return;
    stufe = Number(b.dataset.s);
    sh.querySelectorAll('#seg button').forEach((x) => x.setAttribute('aria-pressed', x === b));
    preview();
  };
  sh.querySelector('#cf').onsubmit = (e) => {
    e.preventDefault();
    const saved = M.saveClass({ id, name: cn.value, kuerzel: kuerzel(), stufe });
    if (!id) M.setActiveClass(saved.id);
    closeSheet(); done(id ? 'Klasse gespeichert' : `Klasse ${M.classLabel(saved)} angelegt`);
  };
  sh.querySelector('#cd')?.addEventListener('click', async () => {
    const n = M.students(id).length;
    if (!(await confirmSheet(`${M.classLabel(c)} löschen?`, `Die Klasse und ${n === 1 ? 'die lernende Person' : `alle ${n} Lernenden`} werden gelöscht – mit allen Einträgen, Noten, Fächern und Listen.`))) return;
    const gone = M.deleteClass(id);
    toast(`${M.classLabel(gone.cls)} gelöscht`, () => { M.restore(gone); M.setActiveClass(gone.cls.id); });
  });
}

// ---------- Tools (Wunsch von Max: Knopf zwischen Menü und Einstellungen) ----------
// Sammelplatz für Werkzeuge rund um die Klasse; der Plauderbogen kommt als erstes dazu.
function toolsSheet() {
  openSheet(`<div class="sh"><h3>Tools</h3><button class="x" aria-label="Schließen">×</button></div>
    <div class="empty"><b>Hier kommen deine Werkzeuge hin</b><p>Geplant: Plauderbogen (Sprachnotizen fürs Elterngespräch und das Verbalzeugnis), Ampel und Zufall. Wer heute fehlt, ist dort automatisch nicht dabei.</p></div>`);
}

// ---------- Einstellungen ----------
// Startseite mit Gruppen, jede öffnet eine Unterseite (Wunsch von Max, 2026-12-04). Leere Gruppen bleiben ausgeblendet.
const GRUPPEN = () => [
  { k: 'klassen', ic: 'klasse', c: '#3b6fd8', name: 'Klassen & Schuljahr', pill: offeneWechsel(vault.list('class')).length ? `<span class="sampel jetzt">${icon('achtung')}Schuljahreswechsel offen</span>` : '', sum: `${Ferien.LAENDER[Ferien.land()]} · 1. Halbjahr endet am ${Noten.hjLabel()}` },
  { k: 'bst', ic: 'mail', c: '#8a5cf6', name: 'Bausteine & Mails', sum: `${E.bausteine('beh').length + E.bausteine('hin').length} Bausteine, Mail-Vorlagen` },
  { k: 'hinw', ic: 'hinweise', c: '#d98e00', name: 'Hinweise', sum: (() => { const R = HR.regeln(), n = HR.ARTEN.filter((k) => R[k].an).length; return n === HR.ARTEN.length ? 'Alle Hinweise an' : n ? `${n} von ${HR.ARTEN.length} Hinweisen an` : 'Alle Hinweise aus'; })() },
  { k: 'sicher', ic: 'schild', c: '#2f9e6a', name: 'Sicherheit & Daten', pill: sicherungPill(), sum: TESTMODUS ? 'Testmodus ohne Sperre' : `Passwort, Face ID / Touch ID, Sperre nach ${sperrText()}` },
  { k: 'ueber', ic: 'hin', c: '#6b7a90', name: 'Über klassenblick', sum: 'Wo deine Daten liegen' }
];
const zeile = ({ k, ic, c, name, sum, pill }, attr = `data-seite="${k}"`) => `<button class="setz" ${attr}>${ic ? `<span class="seti" style="background:${c}">${icon(ic)}</span>` : ''}<span class="sett"><b>${esc(name)}</b>${pill || ''}${sum ? `<small>${esc(sum)}</small>` : ''}</span>${icon('right')}</button>`;
const zurStart = () => setZurueck(() => settingsSheet());
const zurSeite = (k) => setZurueck(() => { zurStart(); settingsSeite(k); });

function settingsSheet() {
  const sh = openSheet(`<div class="sh"><h3>Einstellungen</h3><button class="x" aria-label="Schließen">×</button></div>
    <nav class="setl" aria-label="Bereiche der Einstellungen">${GRUPPEN().map((g) => zeile(g)).join('')}</nav>
    <div class="setl gefahr">${zeile({ ic: 'trash', c: 'var(--rot)', name: 'Alle Daten löschen', sum: 'Alles auf diesem Gerät, endgültig' }, 'id="wipe"')}</div>`);
  sh.querySelectorAll('[data-seite]').forEach((b) => { b.onclick = () => {
    zurStart();
    if (b.dataset.seite === 'bst') Tag.bausteineSheet(); // eigene Seite mit aufklappbaren Bereichen
    else settingsSeite(b.dataset.seite);
  }; });
  sh.querySelector('#wipe').onclick = wipeSheet;
}

function settingsSeite(k) {
  const g = GRUPPEN().find((x) => x.k === k);
  const inhalt = {
    klassen: `<div class="setl">${zeile({ name: 'Bundesland', sum: `${Ferien.LAENDER[Ferien.land()]} · Ferien und Feiertage bis Sommer ${Ferien.BIS.slice(0, 4)}` }, 'id="land"')}
      ${zeile({ name: 'Halbjahresende', sum: `1. Halbjahr endet am ${Noten.hjLabel()}` }, 'id="hj"')}
      ${zeile({ name: 'Beispielklasse anlegen', sum: 'Zeigt alle Funktionen, mit erfundenen Lernenden' }, 'id="demo"')}</div>
      ${offeneWechsel(vault.list('class')).length ? `<div class="setl sjoffen">${zeile({ ic: 'cal', c: '#3b6fd8', name: `Schuljahreswechsel ${schoolYear().label}`, pill: `<span class="sampel jetzt">${icon('achtung')}Noch offen: ${esc(offeneWechsel(vault.list('class')).map((x) => M.classLabel(x.cls, shiftYear(schoolYear(), -1))).join(', '))}</span>` }, 'id="sjw"')}</div>` : ''}`,
    hinw: hinwInhalt(),
    sicher: sicherungBox() + (TESTMODUS ? '<p class="sub">Im Testmodus ist die Sperre aus. Passwort und Face ID / Touch ID gibt es nur in der richtigen App.</p>'
      : `<h4 class="seth">Sperre</h4><div class="setl">${zeile({ name: 'Passwort ändern' }, 'id="pw"')}${zeile({ name: '' }, 'id="bio" hidden')}</div>`)
      + `${TESTMODUS ? '<h4 class="seth">Sperre</h4>' : ''}<div class="setl">${zeile({ name: 'Automatisch sperren', sum: `Nach ${sperrText()} ohne Berührung, die letzten 10 Sekunden zählen sichtbar herunter` }, 'id="autosp"')}</div>`,
    ueber: '<p class="note">Alle Daten liegen verschlüsselt nur auf diesem Gerät. Nur wenn du „Schulmail öffnen“ antippst, geht der vorbereitete Text an dein Schulpostfach. Abschicken tust du selbst.</p>'
  }[k];
  const sh = openSheet(`<div class="sh"><h3>${esc(g.name)}</h3><button class="x" aria-label="Schließen">×</button></div>${inhalt}`);
  const q = (s) => sh.querySelector(s);
  if (q('#land')) q('#land').onclick = () => { zurSeite('klassen'); landSheet(); };
  if (q('#hj')) q('#hj').onclick = () => { zurSeite('klassen'); Noten.halbjahrSheet(); };
  if (q('#sjw')) q('#sjw').onclick = () => { zurSeite('klassen'); schuljahrSheet(); };
  if (q('#demo')) q('#demo').onclick = () => { const c = testClass(); M.setActiveClass(c.id); closeAll(); done('Beispielklasse angelegt'); };
  if (q('#pw')) q('#pw').onclick = () => { zurSeite('sicher'); passwordSheet(); };
  if (q('#autosp')) q('#autosp').onclick = () => { zurSeite('sicher'); sperrZeitSheet(); };
  if (q('#bio')) bioButton(q('#bio'));
  if (k === 'sicher') sicherungBind(sh);
  if (k === 'hinw') hinwBind(sh);
}

// Automatisch sperren: Zeit ohne Berührung bis zur Sperre (Wunsch von Max, 2026-12-07; Vorgabe 2 Minuten)
function sperrZeitSheet() {
  const jetzt = sperrSek();
  const sh = openSheet(`<div class="sh"><h3>Automatisch sperren</h3><button class="x" aria-label="Schließen">×</button></div>
    <p class="sub">So lange darf klassenblick unberührt bleiben, dann sperrt es sich. In den letzten 10 Sekunden zählt statt des Schlosses ein Countdown herunter (auf dem Handy unten rechts). Antippen reicht zum Weiterarbeiten.</p>
    <div class="setl" role="radiogroup" aria-label="Automatisch sperren nach">${SPERR_ZEITEN.map((z) => `<button class="setz" role="radio" aria-checked="${z === jetzt}" data-sek="${z}"><span class="sett"><b>${sperrText(z)}</b></span>${z === jetzt ? icon('check') : ''}</button>`).join('')}</div>`);
  sh.querySelectorAll('[data-sek]').forEach((b) => { b.onclick = () => { M.saveSettings({ sperreSek: Number(b.dataset.sek) }); closeSheet(); done(`Sperre nach ${sperrText(Number(b.dataset.sek))}`); }; });
}

// Bundesland: bestimmt Ferien und Feiertage (Wunsch von Max). Tagesansicht und Pfeile überspringen schulfreie Tage,
// Hinweise zählen Ferientage nicht mit.
function landSheet() {
  const jetzt = Ferien.land();
  const sh = openSheet(`<div class="sh"><h3>Bundesland</h3><button class="x" aria-label="Schließen">×</button></div>
    <p class="sub">klassenblick überspringt dann Ferien und Feiertage. Die Termine sind in der App gespeichert, es wird nichts im Internet nachgeschaut.</p>
    <div class="setl landl" role="radiogroup" aria-label="Bundesland">${Object.entries(Ferien.LAENDER).map(([k, n]) => `<button class="setz" role="radio" aria-checked="${k === jetzt}" data-land="${k}"><span class="sett"><b>${esc(n)}</b></span>${k === jetzt ? icon('check') : ''}</button>`).join('')}</div>`);
  sh.querySelectorAll('[data-land]').forEach((b) => { b.onclick = () => { Ferien.setLand(b.dataset.land); closeSheet(); done(`${Ferien.LAENDER[b.dataset.land]} gewählt`); }; });
}

// Hinweise: jede Regel an/aus, Schwellen mit −/+ (Wunsch von Max)
const HFARBE = { ha: 'var(--blau)', mat: 'var(--orange)', beh: 'var(--lila)', ges: 'var(--pink)', abs: 'var(--grau)', lob: 'var(--gruen)' }; // wie im Verlauf; Insgesamt eigene Farbe Pink (Wunsch von Max)
const HTEXT = { ha: 'Hausaufgaben vergessen', mat: 'Material vergessen', beh: 'Einträge zum Verhalten', ges: 'Insgesamt (Hausaufgaben, Material, Verhalten)', abs: 'Einzelne Fehltage', lob: 'Lob' };
// −/+ und Zahl ändern direkt, ohne die Seite neu aufzubauen; die Zahl lässt sich auch eintippen (Wunsch von Max)
const EINHEIT = { n: (k, v) => (k === 'ges' ? (v === 1 ? 'Punkt' : 'Punkten') : k === 'beh' ? (v === 1 ? 'Eintrag' : 'Einträgen') : k === 'abs' ? (v === 1 ? 'einzelnem Fehltag' : 'einzelnen Fehltagen') : 'mal'), w: (k, v) => (v === 1 ? 'Woche' : 'Wochen'), tage: () => 'Schultagen', plus: (k, v) => (v === 1 ? 'Schultag mehr' : 'Schultage mehr'), max: () => 'Schultage' };
const LABEL = { n: 'Anzahl', w: 'Wochen', tage: 'Schultage', plus: 'Schultage mehr je Lob', max: 'Höchstens Schultage' };
const stepper = (k, f, v) => { const [lo, hi] = HR.GRENZEN[f];
  return `<span class="hstep" data-feld="${k}:${f}"><button type="button" class="iconBtn soft" data-st="-1" aria-label="${LABEL[f]} weniger">−</button><input type="number" class="hzahl" inputmode="numeric" min="${lo}" max="${hi}" value="${v}" aria-label="${LABEL[f]}"><button type="button" class="iconBtn soft" data-st="1" aria-label="${LABEL[f]} mehr">+</button><span class="heinh">${EINHEIT[f](k, v)}</span></span>`; };
// Lob-Stufen als Satz, z. B. „Also: 15, dann 20, 25 und ab da immer 30 Schultage.“
function lobFolge(r) {
  const z = []; for (let i = 0; i < 20; i++) { const v = HR.lobZiel(r, i); if (z.includes(v)) break; z.push(v); }
  if (z.length === 1) return `Also: immer ${z[0]} Schultage.`;
  const [a, ...rest] = z, last = rest.pop();
  return `Also: ${a}, dann ${rest.length ? `${rest.join(', ')} und ab da immer ${last}` : `ab da immer ${last}`} Schultage.`;
}
function hinwInhalt() {
  const R = HR.regeln();
  return `<p class="sub">Hinweise erscheinen im Menü unter „Hinweise“. An die Eltern geht nie etwas automatisch.</p>
    <section class="hregel tmail" style="--c:var(--tinte)"><label class="hkopf2"><span class="hpunkt"></span><b>Hausaufgaben und Material auch in der Tagesmail</b><input type="checkbox" class="sw" id="tmAlles" ${E.tagesmailAlles() ? 'checked' : ''} aria-label="Hausaufgaben und Material auch in der Tagesmail"></label>
      <small class="hnote">Aus (empfohlen): Hausaufgaben und Material zählen nur für die Hinweise. Die Eltern bekommen erst eine Mail, wenn es sich häuft. Verhalten und Hinweise an die Eltern gehen weiter täglich raus.</small></section>
    <div class="hset">${HR.ARTEN.map((k) => { const r = R[k];
      const regel = k === 'lob' ? `<span class="hzeile">Erstes Lob nach ${stepper(k, 'tage', r.tage)}</span><span class="hzeile">Jedes weitere ${stepper(k, 'plus', r.plus)}</span><span class="hzeile">Höchstens ${stepper(k, 'max', r.max)}</span>`
        : `<span class="hzeile">Ab ${stepper(k, 'n', r.n)}</span><span class="hzeile">in ${stepper(k, 'w', r.w)}</span>`;
      return `<section class="hregel${r.an ? '' : ' aus'}" style="--c:${HFARBE[k]}"><label class="hkopf2"><span class="hpunkt"></span><b>${HTEXT[k]}</b><input type="checkbox" class="sw" data-an="${k}" ${r.an ? 'checked' : ''} aria-label="${HTEXT[k]} an oder aus"></label>
        <div class="hwerte">${regel}</div>${k === 'lob' ? `<small class="hnote">Gezählt werden Schultage ohne Hausaufgaben-, Material- oder Verhaltenseintrag, Fehltage zählen nicht. <b id="lobfolge">${lobFolge(r)}</b> Am 1. August fangen alle wieder von vorn an. Höchstens 3 Lob-Hinweise am Tag.</small>` : k === 'ges' ? '<small class="hnote">Hausaufgaben und Material zählen je 1 Punkt, Verhalten 2 Punkte. Beispiel: 2× Hausaufgaben, 2× Material und 1× Verhalten sind 6 Punkte. Meldet sich nur, wenn keine einzelne Regel schon greift. Danach fangen alle drei wieder von vorn an.</small>' : k === 'abs' ? '<small class="hnote">Krankheitstage direkt hintereinander zählen nur einmal – Montag bis Freitag krank ist also 1 Fehltag. Liegen Wochenende, Ferien oder ein Feiertag dazwischen, zählt es neu. So fallen vor allem einzelne Fehltage auf. Nur für dich, ohne Mail an die Eltern.</small>' : ''}</section>`; }).join('')}</div>
    <button class="btn" id="hreset">Vorgaben wiederherstellen</button>`;
}
function hinwBind(sh) {
  const timer = {};
  // Wert setzen: Zahl und Einheit sofort anpassen, Speichern beim Tippen kurz verzögert
  const setze = (k, f, roh, { sofort = false } = {}) => {
    const [lo, hi] = HR.GRENZEN[f], v = Math.min(hi, Math.max(lo, Math.round(Number(roh)) || lo));
    const st = sh.querySelector(`[data-feld="${k}:${f}"]`);
    if (document.activeElement !== st.querySelector('.hzahl') || sofort) st.querySelector('.hzahl').value = v;
    st.querySelector('.heinh').textContent = EINHEIT[f](k, v);
    clearTimeout(timer[k + f]);
    timer[k + f] = setTimeout(() => { HR.saveRegel(k, { [f]: v }); const lf = sh.querySelector('#lobfolge'); if (k === 'lob' && lf) lf.textContent = lobFolge(HR.regeln().lob); }, sofort ? 0 : 250);
    return v;
  };
  sh.querySelector('#tmAlles').onchange = (e) => { M.saveSettings({ tagesmailAlles: e.target.checked }); };
  sh.querySelectorAll('[data-an]').forEach((c) => { c.onchange = () => { HR.saveRegel(c.dataset.an, { an: c.checked }); c.closest('.hregel').classList.toggle('aus', !c.checked); }; });
  sh.querySelectorAll('[data-feld]').forEach((st) => {
    const [k, f] = st.dataset.feld.split(':'), zahl = st.querySelector('.hzahl');
    st.querySelectorAll('[data-st]').forEach((b) => { b.onclick = () => setze(k, f, Number(zahl.value) + Number(b.dataset.st), { sofort: true }); });
    zahl.addEventListener('focus', () => zahl.select());
    zahl.addEventListener('input', () => { if (zahl.value !== '') setze(k, f, zahl.value); });
    zahl.addEventListener('change', () => setze(k, f, zahl.value, { sofort: true }));
  });
  sh.querySelector('#hreset').onclick = () => { M.saveSettings({ hinweise: {} }); const top = sh.scrollTop; settingsSeite('hinw'); document.querySelector('.sheet').scrollTop = top; done('Vorgaben wiederhergestellt'); };
}

// ---------- Sicherung (Etappe 7, Wunsch von Max) ----------
// Über das Teilen-Menü (z. B. „In Dateien sichern“ → iCloud Drive), sonst als Download.
// Geschützt mit dem App-Passwort. Keine Erinnerung auf der Klassen-Seite, nur der Stand hier (Entscheidung von Max).
const datumZeit = (ts) => { const d = new Date(ts); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}, ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} Uhr`; };
// Ampel für die letzte Sicherung (Wunsch von Max): bis 7 Tage grün, bis 14 Tage gelb, danach (oder nie) orange
function sicherungAmpel() {
  const ts = M.settings().letzteSicherung;
  if (!ts) return { stufe: 'jetzt', ic: 'achtung', text: 'Noch keine Sicherung', rat: 'Bitte jetzt sichern' };
  const tage = Math.round((new Date(today()) - new Date(new Date(ts).toISOString().slice(0, 10))) / 864e5);
  const wann = tage <= 0 ? 'heute' : tage === 1 ? 'gestern' : `vor ${tage} Tagen`;
  if (tage <= 7) return { stufe: 'gut', ic: 'schild', text: `Letzte Sicherung ${wann}`, rat: 'Alles gut gesichert' };
  if (tage <= 14) return { stufe: 'bald', ic: 'uhr', text: `Letzte Sicherung ${wann}`, rat: 'Bald wieder sichern' };
  return { stufe: 'jetzt', ic: 'achtung', text: `Letzte Sicherung ${wann}`, rat: 'Bitte jetzt sichern' };
}
const sicherungStand = () => sicherungAmpel().text;
const sicherungPill = () => { const a = sicherungAmpel(); return `<span class="sampel ${a.stufe}">${icon(a.ic)}${esc(a.text)}</span>`; };
function sicherungBox() {
  const ts = M.settings().letzteSicherung, a = sicherungAmpel();
  return `<h4 class="seth">Sicherung</h4><section class="sichbox">
    <div class="sichst ${a.stufe}">${icon(a.ic)}<span><b>${esc(a.text)}</b><small>${ts ? `${esc(datumZeit(ts))} · ${esc(a.rat)}` : 'Deine Daten liegen bisher nur auf diesem Gerät.'}</small></span></div>
    <p class="sub">Die Sicherung ist eine Datei mit allen Klassen, Lernenden, Einträgen, Noten und Gesprächen. Sie ist mit deinem Passwort geschützt. Tipp: Beim ersten Mal im Teilen-Menü „In Dateien sichern“ wählen und in iCloud Drive einen Ordner „klassenblick“ anlegen – danach schlägt das iPad diesen Ordner selbst vor.</p>
    <div class="sichk"><button type="button" class="btn pri" id="sichneu">${icon('speichern')}Sicherung erstellen</button>
      <label class="btn">${icon('undo')}Sicherung wiederherstellen<input type="file" id="sichdatei" accept=".json,application/json" hidden></label></div>
  </section>`;
}
function sicherungBind(sh) {
  sh.querySelector('#sichneu').onclick = (e) => sicherungErstellen(e.currentTarget);
  sh.querySelector('#sichdatei').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    let paket;
    try { paket = Sich.auspacken(await f.text()); }
    catch (ex) { toast(ex.message === 'zu-neu' ? 'Diese Sicherung stammt aus einer neueren Version von klassenblick.' : 'Das ist keine klassenblick-Sicherung.'); return; }
    zurSeite('sicher');
    wiederherstellenSheet(paket, f.name);
  };
}
async function sicherungErstellen(b) {
  b.disabled = true;
  let datei;
  try {
    const { lock, recs } = await vault.sicherungsDaten();
    datei = new File([Sich.packen(lock, recs)], Sich.dateiname(), { type: 'application/json' });
  } catch { b.disabled = false; toast('Die Sicherung ließ sich nicht erstellen.'); return; }
  b.disabled = false;
  dateiAbgeben(datei, { titel: 'klassenblick-Sicherung', bereit: 'Sicherung ist bereit', knopf: 'Jetzt sichern', abbruch: 'Sicherung abgebrochen – nichts gespeichert',
    fertig: () => { M.saveSettings({ letzteSicherung: Date.now() }); settingsSeite('sicher'); zurStart(); done('Sicherung erstellt'); } });
}
// Datei abgeben: auf iPad/iPhone über das Teilen-Menü („In Dateien sichern“, AirDrop …), sonst als Download.
// Gemeinsam für Sicherung und Klassen-Export.
function dateiAbgeben(datei, { titel, bereit, knopf, abbruch, fertig }) {
  const laden = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(datei); a.download = datei.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); fertig(); };
  const teilen = async () => {
    try { await navigator.share({ files: [datei], title: titel }); fertig(); }
    catch (ex) {
      if (ex.name === 'AbortError') { toast(abbruch); return; }
      if (ex.name === 'NotAllowedError') { bereitSheet(); return; } // Safari: Teilen nur direkt nach dem Antippen
      laden();
    }
  };
  // Wenn das Teilen nicht direkt geht: kleines Fenster, ein weiteres Antippen öffnet das Teilen-Menü
  const bereitSheet = () => {
    const s2 = openSheet(`<div class="sh"><h3>${esc(bereit)}</h3><button class="x" aria-label="Schließen">×</button></div>
      <p class="sub">${esc(datei.name)}</p><div class="row acts"><span class="spacer"></span><button type="button" class="btn pri" id="sichjetzt">${icon('speichern')}${esc(knopf)}</button></div>`);
    s2.querySelector('#sichjetzt').onclick = () => { closeSheet(); teilen(); };
  };
  if (navigator.canShare?.({ files: [datei] })) teilen(); else laden();
}
function wiederherstellenSheet(paket, name) {
  const sh = openSheet(`<div class="sh"><h3>Sicherung wiederherstellen</h3><button class="x" aria-label="Schließen">×</button></div>
    <section class="sichbox"><div class="sichst">${icon('speichern')}<span><b>Sicherung vom ${esc(paket.erstellt ? datumZeit(paket.erstellt) : 'unbekannten Datum')}</b><small>${esc(name)}</small></span></div></section>
    <form class="form" id="sichpf" novalidate>
      <label class="f">Passwort, das beim Erstellen der Sicherung galt<input type="password" id="sichpw" autocomplete="off"${TESTMODUS ? ' placeholder="Im Testmodus leer lassen"' : ''}></label>
      <p class="err" id="sicherr" role="alert"></p>
      <div class="row acts"><span class="spacer"></span><button class="btn pri" id="sichpr">Prüfen</button></div>
    </form>
    <div id="sichok" hidden></div>`);
  const pw = sh.querySelector('#sichpw'), err = sh.querySelector('#sicherr'), pr = sh.querySelector('#sichpr');
  setTimeout(() => pw.focus(), 50);
  sh.querySelector('#sichpf').onsubmit = async (e) => {
    e.preventDefault();
    err.textContent = ''; pr.disabled = true; pr.textContent = 'Wird geprüft …';
    let info;
    try { info = await Sich.pruefen(paket, TESTMODUS && !pw.value ? TEST_PW : pw.value); }
    catch (ex) { err.textContent = ex.message === 'falsch' ? 'Das Passwort passt nicht zu dieser Sicherung.' : 'Die Datei ist beschädigt und lässt sich nicht lesen.'; pr.disabled = false; pr.textContent = 'Prüfen'; return; }
    sh.querySelector('#sichpf').hidden = true;
    const ok = sh.querySelector('#sichok'); ok.hidden = false;
    const n = (z, e1, m) => `${z} ${z === 1 ? e1 : m}`;
    ok.innerHTML = `<p class="sichinfo">${icon('check')}<span>Passwort stimmt. In der Sicherung: ${info.klassen ? `<b>${n(info.klassen, 'Klasse', 'Klassen')} mit ${n(info.lernende, 'Lernenden', 'Lernenden')}</b>${info.beispiel ? ' (dazu die Beispielklasse)' : ''}` : info.beispiel ? '<b>nur die Beispielklasse</b>' : '<b>noch keine Klasse</b>'}.</span></p>
      <section class="pweg sichweg"><div><b>Achtung: Alles auf diesem Gerät wird ersetzt</b><small>Was du seit der Sicherung eingetragen hast, geht verloren. Wenn du den jetzigen Stand behalten willst, erstelle vorher eine Sicherung. Danach entsperrst du mit dem Passwort aus der Sicherung; Face ID / Touch ID richtest du neu ein.</small></div>
        <button type="button" class="btn delBtn" id="sichein">${icon('undo')}Ersetzen und wiederherstellen</button></section>`;
    ok.querySelector('#sichein').onclick = async (ev) => {
      ev.currentTarget.disabled = true;
      try { await vault.sicherungEinspielen(paket); location.reload(); }
      catch { ev.currentTarget.disabled = false; toast('Das Wiederherstellen hat nicht geklappt. Deine bisherigen Daten sind unverändert.'); }
    };
  };
}

// Face ID / Touch ID ein- und ausschalten
async function bioButton(b) {
  if (TESTMODUS) return;
  const st = await vault.bioState();
  if (!st.available) return;
  b.hidden = false;
  const lab = b.querySelector('b') || b;
  lab.textContent = st.on ? 'Face ID / Touch ID ausschalten' : 'Mit Face ID / Touch ID entsperren';
  b.onclick = async () => {
    if (st.on) {
      zurSeite('sicher'); // nach der Rückfrage wieder auf der Unterseite
      if (!(await confirmSheet('Face ID / Touch ID ausschalten?', 'Danach entsperrst du nur noch mit dem Passwort.', 'Ausschalten'))) return;
      await vault.disableBio(); settingsSeite('sicher'); done('Face ID / Touch ID ausgeschaltet'); return;
    }
    b.disabled = true; lab.textContent = 'Wird eingerichtet …';
    try { await vault.enableBio(); closeSheet(); done('Face ID / Touch ID eingerichtet'); }
    catch (ex) {
      b.disabled = false; lab.textContent = 'Mit Face ID / Touch ID entsperren';
      toast(ex.message === 'abgebrochen' ? 'Einrichten abgebrochen'
        : ex.message === 'kein-prf' ? 'Dieses Gerät oder dieser Browser unterstützt das leider nicht. Am besten Safari mit Apples Passwörter-App (iCloud-Schlüsselbund) nutzen.'
        : 'Einrichten hat nicht geklappt.');
    }
  };
}

function passwordSheet() {
  const sh = openSheet(`<div class="sh"><h3>Passwort ändern</h3><button class="x" aria-label="Schließen">×</button></div>
    <form id="pf" class="form" novalidate>
      <label class="f">Bisheriges Passwort<input type="password" id="o" autocomplete="current-password"></label>
      <label class="f">Neues Passwort <small>(mindestens ${vault.MIN_PASSWORD} Zeichen)</small><input type="password" id="n1" autocomplete="new-password"></label>
      <label class="f">Neues Passwort wiederholen<input type="password" id="n2" autocomplete="new-password"></label>
      <p class="err" id="err" role="alert"></p>
      <div class="row end"><button class="btn pri" id="go">Passwort ändern</button></div></form>`);
  sh.querySelector('#pf').onsubmit = async (e) => {
    e.preventDefault();
    const err = sh.querySelector('#err'), v = (q) => sh.querySelector(q).value;
    if (v('#n1').length < vault.MIN_PASSWORD) { err.textContent = `Das neue Passwort braucht mindestens ${vault.MIN_PASSWORD} Zeichen.`; return; }
    if (v('#n1') !== v('#n2')) { err.textContent = 'Die neuen Passwörter stimmen nicht überein.'; return; }
    try { await vault.changePassword(v('#o'), v('#n1')); closeSheet(); done('Passwort geändert'); }
    catch (ex) { err.textContent = ex.message === 'wrong' ? 'Das bisherige Passwort stimmt nicht.' : 'Das hat nicht geklappt.'; }
  };
}

async function wipeSheet() {
  if (!(await confirmSheet('Alle Daten löschen?', 'Alle Klassen, Lernenden und Einträge auf diesem Gerät werden endgültig gelöscht. Das lässt sich nicht rückgängig machen.', 'Weiter'))) return;
  const sh = openSheet(`<div class="sh"><h3>Wirklich alles löschen?</h3><button class="x" aria-label="Schließen">×</button></div>
    <label class="f">Zur Bestätigung „LÖSCHEN“ eintippen<input type="text" id="cf" autocomplete="off" autocapitalize="characters"></label>
    <div class="row end"><button class="btn" id="no">Abbrechen</button><button class="btn pri" id="yes" disabled>Endgültig löschen</button></div>`);
  const inp = sh.querySelector('#cf'), yes = sh.querySelector('#yes');
  inp.oninput = () => { yes.disabled = inp.value.trim() !== 'LÖSCHEN'; };
  sh.querySelector('#no').onclick = closeSheet;
  yes.onclick = async () => {
    const { wipe } = await import('../core/db.js');
    vault.lock(); await wipe(); closeSheet(); location.reload();
  };
}
