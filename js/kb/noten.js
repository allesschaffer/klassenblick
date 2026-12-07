// klassenblick – Schritt 4: Noten (Wünsche von Max, 2026-12-04).
// Oben die Fächer, darunter pro Fach die Übersicht (mündlich, schriftlich, gesamt als Zahl).
// Mündlich wie schriftlich: Leistung mit Titel und Datum anlegen, dann Noten nacheinander eintragen.
// Schriftlich: Arbeit anlegen, dann die Noten nacheinander eintragen.

import * as G from '../core/grades.js';
import { trend } from '../core/gespraech.js';
import * as M from '../core/model.js';
import * as P from '../core/pdf.js';
import { today, schoolYear, gradeOf } from '../core/schoolyear.js';
import { esc, icon, avatar, openSheet, closeSheet, confirmSheet, toast, done } from '../ui/dom.js';

const st = { fach: null, half: null, tab: 'lern' };
export const reset = () => {};

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const kurz = (d) => { const [y, m, t] = d.split('-').map(Number); return `${WD[new Date(y, m - 1, t).getDay()]}, ${t}.${m}.`; };

/** Ende des 1. Halbjahrs im aktuellen Schuljahr (einstellbar, Vorgabe 31. Januar). */
export function hjEnde() {
  const id = schoolYear().id;
  return M.settings().hjEnde?.[id] || G.halbjahrEndeVorgabe(id);
}
const halfOf = (d) => G.halbjahr(d, hjEnde());
// Im 2. Halbjahr zählen alle Leistungen des Schuljahres (Wunsch von Max), im 1. nur die bis zum Halbjahresende
const zaehlt = (d) => G.zaehlt(d, st.half, hjEnde());
const SMALL = matchMedia('(max-width:620px)'); // gleiche Grenze wie im CSS

// ---------- Ansicht ----------
export function view(cls, kids) {
  const fs = G.faecher(cls.id);
  // Das Halbjahr ergibt sich immer aus dem heutigen Datum (Wunsch von Max: nicht selbst umschalten)
  st.half = halfOf(today());
  if (!fs.some((f) => f.id === st.fach)) { st.fach = fs[0]?.id || null; }
  const f = st.fach && G.fach(st.fach);
  // Keine Halbjahres-Anzeige (Wunsch von Max): das Halbjahr ergibt sich still aus dem Datum
  // „+ Neues Fach“ steht als Knopf direkt hinter dem letzten Fach (Wunsch von Max)
  // Das runde „+“ im Eck: neue Leistung im ausgewählten Fach (Wunsch von Max)
  // Export (PDF) links neben dem runden Plus (Wunsch von Max)
  const head = `<div class="head nhead"><h2>Noten</h2>${f ? `<div class="nbtns"><button class="btn pri addBtn nexp" id="nx" aria-label="Noten als PDF exportieren" title="Als PDF exportieren">${icon('export')}</button><button class="btn pri addBtn" id="nl" aria-label="Neue Leistung in ${esc(f.name)}">${icon('plus')}<span>Neue Leistung</span></button></div>` : ''}</div>`;
  const neu = `<button class="fnew" id="nf">${icon('plus')}<span>Neues Fach</span></button>`;
  if (!fs.length) return `${head}<div class="ftabs">${neu}</div><div class="empty"><b>Noch keine Fächer</b><p>Lege zuerst ein Fach an, zum Beispiel Deutsch oder Sachunterricht.</p></div>`;
  const tabs = `<div class="ftabs"><div role="tablist" aria-label="Fächer, zum Sortieren halten und ziehen" class="ftl">${fs.map((x) => `<button role="tab" data-f="${esc(x.id)}" aria-selected="${x.id === f.id}" style="${farbStyle(G.farbeVon(x))}">${esc(x.name)}</button>`).join('')}</div>${neu}</div>`;
  return `${head}${tabs}${fachPanel(f, kids)}`;
}

function zahlen(f, kids) {
  const ns = G.noten(f.id).filter((x) => zaehlt(x.d));
  return kids.map((s) => {
    const mine = ns.filter((x) => x.studentId === s.id);
    const m = mine.filter((x) => x.art === 'm'), w = mine.filter((x) => x.art === 's');
    return { kid: s, nm: m.length, ns: w.length, ...G.schnitt(m.map((x) => G.wert(x.wert)), w.map((x) => G.wert(x.wert)), f.wM) };
  });
}

// Gewichtung als schmaler zweifarbiger Balken: links Gelb = mündlich, rechts Dunkelblau (wie die Kopfleiste) = schriftlich.
// Dezent statt ganzer Kasten eingefärbt (Wunsch von Max).
// Jedes Fach hat seine Farbe (Wunsch von Max): sie ersetzt das Gelb für den mündlichen Teil.
export const farbeStil = (k) => farbStyle(k); // für das Elterngespräch
const farbStyle = (k) => { const x = G.FARBEN[k] || G.FARBEN.gelb; return `--fc:${x.c};--fcInk:${x.ink}`; };
const wStyle = (wM, farbe) => `--wm:${Number(wM)}%${farbe ? `;${farbStyle(farbe)}` : ''}`;

function fachPanel(f, kids) {
  return `<section class="fpanel" style="${farbStyle(G.farbeVon(f))}">
    <div class="fbar wsplit" style="${wStyle(f.wM)}"><div class="fttl"><b>${esc(f.name)}</b></div>
      <button class="iconBtn soft" id="fe" aria-label="${esc(f.name)} bearbeiten">${icon('edit')}</button>
      <div class="wlab"><span class="wl-m">mündlich <b>${f.wM} %</b></span><span class="wl-s">schriftlich <b>${100 - f.wM} %</b></span></div><div class="wmeter" aria-hidden="true"></div></div>
    <div class="nseg" role="group" aria-label="Ansicht">
      <button data-tab="leist" aria-pressed="${st.tab === 'leist'}">${icon('listen')}<span>Leistungen</span><i>${leistungen(f, kids).length}</i></button>
      <button data-tab="lern" aria-pressed="${st.tab === 'lern'}">${icon('lernende')}<span>Lernende</span><i>${kids.length}</i></button>
    </div>
    ${st.tab === 'leist' ? leistPanel(f, kids) : notenbuch(f, kids)}
  </section>`;
}

// Lernende als Notenbuch (Wunsch von Max): je Kind alle mündlichen Leistungen, Schnitt mündlich,
// alle schriftlichen Leistungen, Schnitt schriftlich und am Ende die Gesamtnote.
// Spalten in zeitlicher Reihenfolge; Name links und Gesamtnote rechts bleiben beim seitlichen Wischen stehen.
function notenbuch(f, kids) {
  if (!kids.length) return '<div class="empty"><b>Noch keine Lernenden</b><p>Lege zuerst Lernende an.</p></div>';
  const ls = leistungen(f, kids).reverse();
  const ns = G.noten(f.id).filter((x) => zaehlt(x.d));
  const cols = ls.map((l) => ({ ...l, of: (sid) => ns.filter((x) => x.studentId === sid && (l.id ? x.arbeitId === l.id : x.art === 'm' && !x.arbeitId && x.d === l.d)) }));
  // Handy: nur Ø mündlich, Ø schriftlich und Gesamt (Wunsch von Max); einzelne Noten gibt es beim Antippen des Kindes
  const eng = SMALL.matches;
  const cm = eng ? [] : cols.filter((c) => c.art === 'm'), cs = eng ? [] : cols.filter((c) => c.art === 's');
  const rows = zahlen(f, kids);
  // Titel auf zwei Zeilen (erstes Wort oben, Rest unten), jede Zeile für sich gekürzt; alle Kästchen gleich hoch (Wunsch von Max)
  // alle Leistungs-Spalten gleich breit (bis 14 Leistungen teilen sie sich den Platz, ab 15 wird gewischt)
  const nL = cm.length + cs.length, breit = nL && nL < 15 ? ` style="width:${(64 / nL).toFixed(2)}%"` : '';
  const zeilen = (t) => { const w = String(t).trim().split(/\s+/); const z1 = w.shift() || ''; return `<span>${esc(z1)}</span>${w.length ? `<span>${esc(w.join(' '))}</span>` : ''}`; };
  const kopf = (c) => `<th scope="col" class="nb-c nb-${c.art}"${breit}><button ${c.id ? `data-a="${esc(c.id)}"` : `data-md="${c.d}"`} title="${esc(c.title)}"><b>${zeilen(c.title)}</b><small>${esc(kurz(c.d).split(', ')[1])}</small></button></th>`;
  const zelle = (c, sid) => { const xs = c.of(sid); return `<td class="nb-${c.art}${xs.length ? '' : ' nb-leer'}">${xs.length ? xs.map((x) => shown(x.wert)).join(' · ') : '·'}</td>`; };
  // Seitlich wischen erst ab etwa 15 Leistungen (Wunsch von Max); darunter rücken die Spalten zusammen
  const dichte = nL >= 15 ? ' nb-viele' : nL >= 8 ? ' nb-dicht' : '';
  return `<div class="nbook${dichte}" role="region" aria-label="Notenbuch ${esc(f.name)}, ${G.zeitraum(st.half)}" tabindex="0"><table>
    <thead>
      <tr class="nb-g"><th rowspan="2" class="nb-n" scope="col">Lernende</th>
        <th colspan="${cm.length + 1}" class="nb-gm nb-m" scope="colgroup">Mündlich</th>
        <th colspan="${cs.length + 1}" class="nb-gs nb-s" scope="colgroup">Schriftlich</th>
        <th rowspan="2" class="nb-t" scope="col">Gesamt</th></tr>
      <tr class="nb-h">${cm.map(kopf).join('')}<th scope="col" class="nb-avg nb-am nb-m">Ø</th>${cs.map(kopf).join('')}<th scope="col" class="nb-avg nb-as nb-s">Ø</th></tr>
    </thead>
    <tbody>${rows.map((r) => `<tr data-k="${esc(r.kid.id)}">
      <th scope="row" class="nb-n"><button class="nname" aria-label="${esc(r.kid.vorname)}: Noten ansehen">${avatar(r.kid, 'sm')}<b>${esc(r.kid.vorname)}</b></button></th>
      ${cm.map((c) => zelle(c, r.kid.id)).join('')}<td class="nb-avg nb-am nb-m">${G.fmt(r.m)}</td>
      ${cs.map((c) => zelle(c, r.kid.id)).join('')}<td class="nb-avg nb-as nb-s">${G.fmt(r.s)}</td>
      <td class="nb-t">${G.fmt(r.g)}</td></tr>`).join('')}</tbody>
  </table></div>`;
}

// Alle Leistungen im Halbjahr, neueste oben: jede Arbeit einzeln, mündliche Noten nach Tagen gebündelt
function leistungen(f, kids) {
  const ns = G.noten(f.id).filter((x) => zaehlt(x.d));
  const out = G.arbeiten(f.id).filter((a) => zaehlt(a.d)).map((a) => {
    const an = ns.filter((x) => x.arbeitId === a.id);
    return { art: a.art === 'm' ? 'm' : 's', d: a.d, id: a.id, title: a.title, sub: `${an.length} von ${kids.length} eingetragen`, avg: G.mittel(an.map((x) => G.wert(x.wert))), t: a.created };
  });
  const tage = {};
  ns.filter((x) => x.art === 'm' && !x.arbeitId).forEach((x) => { (tage[x.d] ||= []).push(x); });
  Object.entries(tage).forEach(([d, xs]) => out.push({ art: 'm', d, title: 'Mündlich', sub: `${xs.length} ${xs.length === 1 ? 'Note' : 'Noten'}`, avg: G.mittel(xs.map((x) => G.wert(x.wert))), t: 0 }));
  return out.sort((a, b) => b.d.localeCompare(a.d) || b.t - a.t);
}

// Umschalter „Leistungen“: alle eingetragenen Leistungen untereinander (Wunsch von Max)
function leistPanel(f, kids) {
  const ls = leistungen(f, kids);
  if (!ls.length) return `<div class="empty"><b>Noch keine Leistungen</b><p>Tippe oben auf das Plus, um mündliche Noten oder eine Arbeit einzutragen.</p></div>`;
  return `<div class="llist">${ls.map((l) => `<button class="lrow ${l.art === 'm' ? 'lr-m' : 'lr-s'}" ${l.id ? `data-a="${esc(l.id)}"` : `data-md="${l.d}"`}>
      <span class="ld">${esc(kurz(l.d))}</span>
      <span class="lx"><b>${esc(l.title)}</b><small><i class="lart">${l.art === 'm' ? 'Mündlich' : 'Schriftlich'}</i>${esc(l.sub)}</small></span>
      <span class="la"><small>Schnitt</small><b>${G.fmt(l.avg)}</b></span></button>`).join('')}</div>`;
}

// Mündliche Noten eines Tages: dasselbe Eintrage-Fenster wie bei einer Arbeit (Wunsch von Max).
// Links das aktuelle Kind mit Notenfeld, rechts alle Lernenden. Pro Kind zählt hier eine Note für diesen Tag:
// Antippen setzt sie bzw. ersetzt die letzte Note des Tages. Hat ein Kind mehrere, stehen alle in der Liste.
function tagSheet(f, d, kids) {
  const day = () => G.noten(f.id).filter((x) => x.art === 'm' && !x.arbeitId && x.d === d).sort((p, q) => p.created - q.created);
  const of = (id) => day().filter((x) => x.studentId === id);
  let cur = (kids.find((k) => of(k.id).length) || kids[0])?.id;
  const sh = openSheet('<div class="sh"></div>');
  sh.classList.add('wide', 'einSheet');
  const draw = () => {
    const all = day(), s = kids.find((k) => k.id === cur), mine = of(cur), last = mine[mine.length - 1];
    const n = new Set(all.map((x) => x.studentId)).size;
    sh.innerHTML = `<div class="sh"><div><h3>Mündlich · ${esc(kurz(d))}</h3><p class="sub">${esc(f.name)} · ${n} von ${kids.length} mit Note · Schnitt ${G.fmt(G.mittel(all.map((x) => G.wert(x.wert))))}</p></div>
        <div class="shBtns"><button class="x" aria-label="Schließen">×</button></div></div>
      <div class="ein">
        <div class="einL">${s ? `<div class="einWho">${avatar(s)}<b>${esc(s.vorname)} ${esc(s.nachname)}</b></div>${pad(last?.wert)}
          <hr class="einTrenn"><div class="einOpt"><button type="button" class="btn einDel" id="eclear"${last ? '' : ' disabled'}>Note entfernen</button><button type="button" class="btn" id="eskip">Überspringen</button></div>` : ''}</div>
        <div class="einR" role="list" aria-label="Alle Lernenden">${kids.map((k) => { const xs = of(k.id); return `<button role="listitem" class="eli${k.id === cur ? ' cur' : ''}" data-s="${esc(k.id)}">${avatar(k, 'sm')}<span>${esc(k.vorname)}</span><b>${xs.length ? xs.map((x) => shown(x.wert)).join(' · ') : '–'}</b></button>`; }).join('')}</div>
      </div>`;
    sh.querySelector('.x').onclick = closeSheet;
    const next = () => {
      const i = kids.findIndex((k) => k.id === cur);
      const after = [...kids.slice(i + 1), ...kids.slice(0, i)].find((k) => !of(k.id).length);
      cur = after ? after.id : kids[(i + 1) % kids.length].id;
    };
    sh.querySelector('.npad')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-n]'); if (!b) return;
      const l = of(cur).pop();
      if (l) G.restoreNote({ ...l, wert: b.dataset.n });
      else G.addMuendlich({ classId: f.classId, fachId: f.id, studentId: cur, wert: b.dataset.n, d });
      next(); draw();
    });
    sh.querySelector('#eclear')?.addEventListener('click', () => {
      const l = of(cur).pop(); if (!l) return;
      G.removeNote(l.id); draw();
      toast(`Note ${shown(l.wert)} entfernt`, () => G.restoreNote(l));
    });
    sh.querySelector('#eskip')?.addEventListener('click', () => { next(); draw(); });
    sh.querySelectorAll('[data-s]').forEach((b) => { b.onclick = () => { cur = b.dataset.s; draw(); }; });
    if (matchMedia('(max-width:620px)').matches) sh.scrollTop = 0;
    else sh.querySelector('.eli.cur')?.scrollIntoView({ block: 'nearest' });
  };
  draw();
}

// ---------- Bedienung ----------
export function bind(main, cls, kids, redraw) {
  main.querySelector('#nf')?.addEventListener('click', () => fachWahl(cls, redraw));
  main.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { if (Date.now() - sortiertUm < 400) return; st.fach = b.dataset.f; redraw(); }; });
  const ftl = main.querySelector('.ftl'); if (ftl) sortierbar(ftl, (ids) => G.ordneFaecher(ids));
  // Dreht oder verbreitert sich das Gerät, passt sich das Notenbuch an
  SMALL.onchange = () => { if (main.querySelector('.nbook')) redraw(); };
  const f = st.fach && G.fach(st.fach); if (!f) return;
  main.querySelector('#fe')?.addEventListener('click', () => fachSheet(cls, f.id, redraw));
  main.querySelector('#nl')?.addEventListener('click', () => leistungSheet(f, kids, redraw));
  main.querySelector('#nx')?.addEventListener('click', () => exportSheet(cls, f, kids));
  main.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { st.tab = b.dataset.tab; redraw(); }; });
  main.querySelectorAll('[data-md]').forEach((b) => { b.onclick = () => tagSheet(f, b.dataset.md, kids); });
  main.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => eintragen(G.arbeit(b.dataset.a), kids); });
  main.querySelectorAll('[data-k]').forEach((b) => { b.onclick = () => kindSheet(f, M.getStudent(b.dataset.k)); });
}

// Fächer sortieren: kurz halten, dann ziehen (Wunsch von Max). Funktioniert mit Finger, Stift und Maus.
let sortiertUm = 0;
function sortierbar(list, fertig) {
  // Maus/Stift: sofort ziehen. Finger: erst kurz halten, damit normales Scrollen weiter geht.
  let drag = null, timer = null, x0 = 0, y0 = 0, pid = null, maus = null, ax = 0, ay = 0;
  const stop = () => { clearTimeout(timer); timer = null; maus = null; };
  const start = (b) => {
    drag = b; maus = null; ax = x0; ay = y0; b.classList.add('ziehen'); list.classList.add('sortieren');
    try { b.setPointerCapture(pid); } catch { /* egal */ }
    navigator.vibrate?.(12);
  };
  list.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-f]'); if (!b || e.button > 0) return;
    x0 = e.clientX; y0 = e.clientY; pid = e.pointerId;
    if (e.pointerType === 'touch') timer = setTimeout(() => start(b), 300);
    else maus = b;
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag) {
      const weg = Math.hypot(e.clientX - x0, e.clientY - y0);
      if (maus && weg > 6) start(maus);
      else { if (timer && weg > 8) stop(); return; }
    }
    e.preventDefault();
    // Großzügiger Fangbereich (Wunsch von Max): schon in der Nähe eines Fachs wird getauscht, man muss es nicht genau treffen.
    const x = e.clientX, y = e.clientY, TX = 34, TY = 18;
    const alle = [...list.querySelectorAll('[data-f]')], ich = alle.indexOf(drag), dx = x - ax, dy = y - ay;
    let ziel = null, best = Infinity;
    alle.forEach((b, i) => {
      if (b === drag) return;
      const r = b.getBoundingClientRect();
      if (x < r.left - TX || x > r.right + TX || y < r.top - TY || y > r.bottom + TY) return;
      // nur tauschen, wenn sich der Finger seit dem letzten Tausch ein Stück in diese Richtung bewegt hat (kein Hin-und-her-Springen)
      const weiter = i > ich ? (dx > 14 || dy > 14) : (dx < -14 || dy < -14);
      if (!weiter) return;
      const dist = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
      if (dist < best) { best = dist; ziel = b; }
    });
    if (!ziel) return;
    list.insertBefore(drag, alle.indexOf(ziel) > ich ? ziel.nextSibling : ziel);
    ax = x; ay = y;
  });
  const ende = () => {
    stop(); if (!drag) return;
    drag.classList.remove('ziehen'); list.classList.remove('sortieren'); drag = null; sortiertUm = Date.now();
    fertig([...list.querySelectorAll('[data-f]')].map((x) => x.dataset.f));
  };
  list.addEventListener('pointerup', ende); list.addEventListener('pointercancel', ende);
  // iPad/iPhone: während des Ziehens nicht die Seite scrollen
  list.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
  list.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Neue Leistung: mündlich oder schriftlich, beides mit Titel und Datum
function leistungSheet(f, kids, redraw) {
  const sh = openSheet(`<div class="sh"><div><h3>Neue Leistung</h3><p class="sub">${esc(f.name)}</p></div><button class="x" aria-label="Schließen">×</button></div>
    <div class="lwahl">
      <button id="lm">${icon('noten')}<b>Mündlich</b><span>Titel und Datum, dann Noten nacheinander eintragen</span></button>
      <button id="ls">${icon('edit')}<b>Schriftlich</b><span>Neue Arbeit anlegen und Noten nacheinander eintragen</span></button>
    </div>`);
  sh.querySelector('#lm').onclick = () => arbeitSheet(f, kids, null, 'm');
  sh.querySelector('#ls').onclick = () => arbeitSheet(f, kids, null);
}

// Notenfeld: 1+ 1 1- … 5+ 5 5-, darunter 6
const pad = (cur = '') => `<div class="npad">${G.NOTEN.map((n) => `<button type="button" data-n="${n}"${n === cur ? ' aria-pressed="true"' : ''}${n === '6' ? ' class="n6"' : ''}>${n.replace('-', '−')}</button>`).join('')}</div>`;
const shown = (n) => n.replace('-', '−');

const notenVon = (f, s) => G.noten(f.id).filter((x) => x.studentId === s.id && zaehlt(x.d)).sort((a, b) => a.d.localeCompare(b.d) || (a.created || 0) - (b.created || 0));
const LEGENDE = '<span class="kleg"><i class="km"></i>mündlich<i class="ks"></i>schriftlich</span>';

// Notentendenz neben dem Fachnamen (Wunsch von Max): auch im Profil unter „Leistungen“ und im Elterngespräch
const TREND = { besser: ['↗', 'wird stärker'], schlechter: ['↘', 'wird schwächer'], gleich: ['→', 'gleichbleibend'] };
export function tendenzPill(ns, kurz = false) {
  const k = trend(ns, G.wert), t = k && TREND[k];
  const text = t ? (kurz ? `${t[0]} ${t[1].replace('wird ', '')}` : `${t[0]} ${t[1]}`) : kurz ? (ns.length ? '' : 'keine Noten') : ns.length ? `${ns.length} ${ns.length === 1 ? 'Note' : 'Noten'}, noch keine Tendenz` : 'noch keine Noten';
  return `<span class="gd-tend ${k || 'keine'}">${esc(text)}</span>`;
}

/** Ein Fach eines Kindes: Ø mündlich, Ø schriftlich, gesamt, Verlauf (Graph) und die einzelnen Leistungen.
 *  Der Graph steht immer da, auch ohne Noten (Wunsch von Max). mitName: Fachname als Überschrift (im Profil). */
function fachKarte(f, s, mitName = false) {
  const ns = notenVon(f, s);
  const m = ns.filter((x) => x.art === 'm'), w = ns.filter((x) => x.art === 's');
  const r = G.schnitt(m.map((x) => G.wert(x.wert)), w.map((x) => G.wert(x.wert)), f.wM);
  return `<div class="kfach" data-kfid="${esc(f.id)}" style="${farbStyle(G.farbeVon(f))}">
      ${mitName ? `<h4 class="kfname"><i aria-hidden="true"></i>${esc(f.name)}${tendenzPill(ns)}</h4>` : `<div class="ktendz">${tendenzPill(ns)}</div>`}
      <div class="kstat"><span class="km"><small>Ø mündlich</small><b>${G.fmt(r.m)}</b></span><span class="ks"><small>Ø schriftlich</small><b>${G.fmt(r.s)}</b></span><span class="kg"><small>gesamt</small><b>${G.fmt(r.g)}</b></span></div>
      <div class="kverl"><div class="kvh"><h4 class="kh">Verlauf</h4>${LEGENDE}</div><div class="kchart" data-kf="${esc(f.id)}"></div></div>
    ${ns.length ? `<div class="kleist"><h4 class="kh">Leistungen</h4><div class="klist">${ns.map((x) => `<div class="kli kchr"><i class="kdot ${x.art === 's' ? 'ks' : 'km'}" role="img" aria-label="${x.art === 's' ? 'schriftlich' : 'mündlich'}"></i><b>${shown(x.wert)}</b><span>${esc(x.arbeitId ? (G.arbeit(x.arbeitId)?.title || (x.art === 's' ? 'Arbeit' : 'Mündlich')) : 'Mündlich')} · ${esc(kurz(x.d))}</span></div>`).join('')}</div></div>` : '<p class="sub small">Noch keine Noten eingetragen.</p>'}
    </div>`;
}
/** Graphen in einem Bereich zeichnen (erst wenn er sichtbar ist, damit die Breite stimmt). */
export function kurvenZeichnen(box, s) {
  box.querySelectorAll('.kchart[data-kf]').forEach((el) => {
    const f = G.fach(el.dataset.kf); if (!f) return;
    el.innerHTML = kurve(notenVon(f, s), el.clientWidth || 560, `kgr-${f.id}`);
  });
}

function kindSheet(f, s) {
  const sh = openSheet(`<div class="sh"><div class="who">${avatar(s, 'sm')}<div><h3>${esc(s.vorname)} ${esc(s.nachname)}</h3><p class="sub">${esc(f.name)} · ${G.zeitraum(st.half)}</p></div></div><button class="x" aria-label="Schließen">×</button></div>
    ${fachKarte(f, s)}`);
  // Hintergrund verschwimmt (Wunsch von Max): so kann man die Ansicht Eltern zeigen, ohne dass Noten anderer Kinder lesbar sind
  sh.parentElement.classList.add('ov-privat');
  kurvenZeichnen(sh, s);
}

/** Momentaufnahme der Noten eines Kindes (für das Elterngespräch): je Fach Schnitte und Punkte mit Titel. */
export function notenStand(s) {
  st.half = halfOf(today());
  return G.faecher(s.classId).map((f) => {
    const ns = notenVon(f, s);
    const r = G.schnitt(ns.filter((x) => x.art === 'm').map((x) => G.wert(x.wert)), ns.filter((x) => x.art === 's').map((x) => G.wert(x.wert)), f.wM);
    return { id: f.id, name: f.name, farbe: G.farbeVon(f), r,
      ns: ns.map((x) => ({ d: x.d, wert: x.wert, art: x.art, created: x.created || 0, title: x.arbeitId ? (G.arbeit(x.arbeitId)?.title || (x.art === 's' ? 'Arbeit' : 'Mündlich')) : 'Mündlich' })) };
  });
}
export const zeitraumText = () => G.zeitraum(halfOf(today()));

/** Profil → Leistungen (Wunsch von Max): alle Fächer der Klasse untereinander, wie in den Noten. */
export function kindLeistungen(s) {
  st.half = halfOf(today());
  const fs = G.faecher(s.classId);
  if (!fs.length) return '<div class="empty"><b>Noch keine Fächer</b><p>Lege unter „Noten“ ein Fach an. Dann siehst du hier die Leistungen.</p></div>';
  return uebersicht(fs, s) + fs.map((f) => fachKarte(f, s, true)).join(''); // ohne Zeile „1. Halbjahr“ (Wunsch von Max)
}
/** Kurze Übersicht über den Fachkarten (Wunsch von Max): je Fach Ø gesamt und Tendenz, Antippen springt zum Fach. */
function uebersicht(fs, s) {
  if (fs.length < 2) return '';
  const zeilen = fs.map((f) => {
    const ns = notenVon(f, s);
    const r = G.schnitt(ns.filter((x) => x.art === 'm').map((x) => G.wert(x.wert)), ns.filter((x) => x.art === 's').map((x) => G.wert(x.wert)), f.wM);
    return `<button type="button" class="kue-z" data-kzu="${esc(f.id)}" style="${farbStyle(G.farbeVon(f))}"><i aria-hidden="true"></i><span class="kue-n">${esc(f.name)}</span>${tendenzPill(ns, true)}<b class="kue-g" aria-label="Ø gesamt ${G.fmt(r.g)}">${G.fmt(r.g)}</b></button>`;
  }).join('');
  return `<section class="kue"><div class="kue-k"><h4 class="kh">Alle Fächer</h4></div>${zeilen}</section>`;
}

// Notenverlauf eines Kindes (Wunsch von Max): oben 1, unten 6, links die erste, rechts die letzte Leistung.
// Plus/Minus zählen genau (2− = 2,3). Die Punkte werden zu einer „Hügellandschaft“ verbunden;
// mündlich = Punkt in Fachfarbe, schriftlich = dunkelblauer Punkt.
export function kurve(ns, breite, gid = 'kgr') {
  const pts = [...ns].sort((a, b) => a.d.localeCompare(b.d) || (a.created || 0) - (b.created || 0)).map((x) => ({ ...x, v: G.wert(x.wert) })).filter((x) => x.v != null);
  const n = pts.length, L = 28, R = 18, T = 24, B = 30, H = 190, ih = H - T - B;
  const W = Math.max(breite, L + R + 28 + (n - 1) * (SMALL.matches ? 22 : 40)), iw = W - L - R - 28;
  const lo = 0.6, hi = 6.3, Y = (v) => T + ((v - lo) / (hi - lo)) * ih;
  const X = (i) => (n === 1 ? L + 14 + iw / 2 : L + 14 + (i * iw) / (n - 1));
  const grid0 = () => [1, 2, 3, 4, 5, 6].map((g) => `<line x1="${L}" x2="${W - R}" y1="${(+Y(g).toFixed(1))}" y2="${(+Y(g).toFixed(1))}"/><text class="ky" x="${L - 8}" y="${(+(Y(g) + 4).toFixed(1))}">${g}</text>`).join('');
  // Noch keine Noten: leeres Raster mit Hinweis (Wunsch von Max: Graph trotzdem zeigen)
  if (!n) return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Notenverlauf, noch keine Noten"><g class="kgrid">${grid0()}</g><text class="kleer" x="${(L + W - R) / 2}" y="${T + ih / 2 + 5}">Noch keine Noten</text></svg>`;
  const P = pts.map((x, i) => [X(i), Y(x.v)]);
  // weiche Linie (Catmull-Rom → Bézier), Kontrollpunkte bleiben im Notenbereich
  const cl = (y) => Math.min(Y(hi), Math.max(Y(lo), y));
  let d = `M${P[0][0]},${P[0][1]}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6},${cl(p1[1] + (p2[1] - p0[1]) / 6)} ${p2[0] - (p3[0] - p1[0]) / 6},${cl(p2[1] - (p3[1] - p1[1]) / 6)} ${p2[0]},${p2[1]}`;
  }
  const boden = Y(hi), f = (v) => +v.toFixed(1);
  const step = Math.ceil(30 / Math.max(1, iw / Math.max(1, n - 1)));
  const grid = [1, 2, 3, 4, 5, 6].map((g) => `<line x1="${L}" x2="${W - R}" y1="${f(Y(g))}" y2="${f(Y(g))}"/><text class="ky" x="${L - 8}" y="${f(Y(g) + 4)}">${g}</text>`).join('');
  const dots = pts.map((x, i) => {
    const [cx, cy] = P[i], name = x.title ? x.title : x.art === 's' ? (G.arbeit(x.arbeitId)?.title || 'Arbeit') : x.arbeitId ? (G.arbeit(x.arbeitId)?.title || 'Mündlich') : 'Mündlich';
    return `<g class="kp ${x.art === 's' ? 'ks' : 'km'}"><title>${esc(name)} · ${esc(kurz(x.d))} · ${shown(x.wert)}</title><circle cx="${f(cx)}" cy="${f(cy)}" r="5.5"/><text class="kv" x="${f(cx)}" y="${f(cy - 11)}">${shown(x.wert)}</text>${(SMALL.matches ? i === 0 || i === n - 1 : (n - 1 - i) % step === 0) ? `<text class="kx" x="${f(cx)}" y="${H - 8}">${esc(kurz(x.d).split(', ')[1])}</text>` : ''}</g>`;
  }).join('');
  const area = n > 1 ? `<path class="ka" fill="url(#${gid})" d="${d} L${P[n - 1][0]},${boden} L${P[0][0]},${boden} Z"/><path class="kl" d="${d}"/>` : '';
  return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Notenverlauf, ${n} Leistungen"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--fc)" stop-opacity=".28"/><stop offset="1" stop-color="var(--fc)" stop-opacity=".03"/></linearGradient></defs><g class="kgrid">${grid}</g>${area}${dots}</svg>`;
}

// „+ Neues Fach“: erst die Grundschul-Fächer als Vorschläge (Wunsch von Max), darunter „Eigenes Fach anlegen“.
// Antippen legt das Fach sofort an; das Fenster bleibt offen, damit man mehrere hintereinander wählen kann.
function fachWahl(cls, redraw) {
  const sh = openSheet('<div class="sh"></div>');
  const draw = () => {
    const vs = G.vorschlaege(gradeOf(cls), G.faecher(cls.id).map((x) => x.name));
    sh.innerHTML = `<div class="sh"><div><h3>Neues Fach</h3><p class="sub">Antippen legt das Fach mit der Gewichtung mündlich : schriftlich an.</p></div><button class="x" aria-label="Schließen">×</button></div>
      ${vs.length ? `<div class="fvor">${vs.map((v) => `<button data-vor="${esc(v.name)}" class="wsplit" style="${wStyle(v.wM, v.farbe)}" aria-label="${esc(v.name)} anlegen, mündlich ${v.wM} Prozent, schriftlich ${100 - v.wM} Prozent">
          <span class="fv-t"><b>${esc(v.name)}</b>${icon('plus')}</span><span class="fv-w">${v.wM} : ${100 - v.wM}</span><span class="wmeter" aria-hidden="true"></span></button>`).join('')}</div>`
        : '<p class="sub">Alle vorgeschlagenen Fächer sind schon angelegt.</p>'}
      <button class="fnew fown" id="fown">${icon('plus')}<span>Eigenes Fach anlegen</span></button>`;
    sh.querySelector('.x').onclick = closeSheet;
    sh.querySelector('#fown').onclick = () => fachSheet(cls, null, redraw);
    sh.querySelectorAll('[data-vor]').forEach((b) => { b.onclick = () => {
      const v = G.FACH_VORSCHLAEGE.find((x) => x.name === b.dataset.vor);
      const saved = G.saveFach({ classId: cls.id, name: v.name, wM: v.wM, farbe: v.farbe });
      st.fach = saved.id; redraw(); draw();
      toast(`${v.name} angelegt`, () => G.removeFach(saved.id));
    }; });
  };
  draw();
}

function fachSheet(cls, id, redraw) {
  const f = id ? G.fach(id) : null;
  let touched = !!f;
  const sh = openSheet(`<div class="sh"><h3>${f ? 'Fach bearbeiten' : 'Neues Fach'}</h3><button class="x" aria-label="Schließen">×</button></div>
    <form id="ff" class="form" novalidate>
      <div class="f"><label for="fn" class="flab">Name</label>
        <div class="fnrow"><input type="text" id="fn" maxlength="40" placeholder="z. B. Deutsch" value="${esc(f?.name || '')}" autocomplete="off">
          <button type="button" class="fcol" id="fcol" aria-haspopup="true" aria-expanded="false" aria-controls="fpal"></button></div>
        <div class="fpal" id="fpal" role="group" aria-label="Farbe des Fachs" hidden>${G.PALETTE.map((k) => [k, G.FARBEN[k]]).map(([k, x]) => `<button type="button" data-col="${k}" style="--sw:${x.c};--swInk:${x.ink}" aria-label="${x.name}">${icon('check')}</button>`).join('')}</div></div>
      <div class="f"><span class="flab">Gewichtung</span>
        <div class="wbox wsplit" id="wbx"><div class="wlab"><span class="wl-m">mündlich <b id="wm"></b></span><span class="wl-s">schriftlich <b id="ws"></b></span></div><div class="wmeter" aria-hidden="true"></div></div>
        <div class="wrow"><button type="button" class="iconBtn soft wstep" data-w="-1" aria-label="Mündlich 1 Prozent weniger">−</button><input type="range" id="wr" min="0" max="100" step="1" value="${f ? f.wM : 70}" aria-label="Anteil mündlich in Prozent"><button type="button" class="iconBtn soft wstep" data-w="1" aria-label="Mündlich 1 Prozent mehr">+</button></div></div>
      <p class="err" id="ferr" role="alert"></p>
      <div class="row acts">${f ? '<button type="button" class="btn del" id="fd">Fach löschen</button>' : ''}<span class="spacer"></span><button type="button" class="btn x-cancel">Abbrechen</button><button class="btn pri">${f ? 'Speichern' : 'Fach anlegen'}</button></div>
    </form>`);
  const fn = sh.querySelector('#fn'), wr = sh.querySelector('#wr'), fcol = sh.querySelector('#fcol'), fpal = sh.querySelector('#fpal');
  // Farbe: gespeichert, sonst Vorgabe aus dem Namen; folgt dem Namen, bis man selbst eine wählt
  const belegt = () => G.faecher(cls.id).filter((x) => x.id !== id).map(G.farbeVon);
  let farbe = f ? G.farbeVon(f) : G.vorgabeFarbe('', belegt()), farbeGewaehlt = !!f;
  const show = () => {
    sh.querySelector('#wm').textContent = `${wr.value} %`; sh.querySelector('#ws').textContent = `${100 - wr.value} %`;
    sh.querySelector('#wbx').style.cssText = wStyle(wr.value, farbe);
    fcol.style.cssText = farbStyle(farbe); fcol.setAttribute('aria-label', `Farbe: ${G.FARBEN[farbe].name}, ändern`);
    fpal.querySelectorAll('[data-col]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.col === farbe));
  };
  fcol.onclick = () => { fpal.hidden = !fpal.hidden; fcol.setAttribute('aria-expanded', !fpal.hidden); };
  fpal.onclick = (e) => { const b = e.target.closest('[data-col]'); if (!b) return; farbe = b.dataset.col; farbeGewaehlt = true; fpal.hidden = true; fcol.setAttribute('aria-expanded', 'false'); show(); };
  show(); fn.focus();
  // Vorgabe aus dem Namen (Deutsch/Mathe 51/49, sonst 70/30), solange der Regler nicht angefasst wurde
  fn.oninput = () => { if (!touched) wr.value = G.vorgabeMuendlich(fn.value); if (!farbeGewaehlt) farbe = G.vorgabeFarbe(fn.value, belegt()); show(); };
  wr.oninput = () => { touched = true; show(); };
  // Plus/Minus zum Feinjustieren in 1-%-Schritten (Wunsch von Max)
  sh.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => { wr.value = Math.min(100, Math.max(0, Number(wr.value) + Number(b.dataset.w))); touched = true; show(); }; });
  sh.querySelector('.x-cancel').onclick = closeSheet;
  sh.querySelector('#ff').onsubmit = (e) => {
    e.preventDefault();
    if (!fn.value.trim()) { sh.querySelector('#ferr').textContent = 'Bitte gib dem Fach einen Namen.'; fn.focus(); return; }
    const saved = G.saveFach({ id, classId: cls.id, name: fn.value, wM: wr.value, farbe });
    closeSheet();
    if (!f) { st.fach = saved.id; redraw(); }
    done(f ? 'Fach gespeichert' : `${saved.name} angelegt`);
  };
  sh.querySelector('#fd')?.addEventListener('click', async () => {
    if (!(await confirmSheet(`${f.name} löschen?`, 'Das Fach mit allen Noten und Arbeiten wird gelöscht.'))) return;
    const gone = G.removeFach(f.id);
    toast(`${f.name} gelöscht`, () => G.restoreFach(gone));
  });
}

// Neue Leistung (mündlich oder schriftlich): erst Titel und Datum, dann das Eintrage-Fenster (Wunsch von Max)
function arbeitSheet(f, kids, id, art = 's') {
  const a = id ? G.arbeit(id) : null;
  const m = (a?.art || art) === 'm';
  const sh = openSheet(`<div class="sh"><h3>${a ? (m ? 'Mündliche Leistung bearbeiten' : 'Arbeit bearbeiten') : (m ? 'Neue mündliche Leistung' : 'Neue Arbeit')}</h3><button class="x" aria-label="Schließen">×</button></div>
    <form id="af" class="form" novalidate>
      <p class="sub">${esc(f.name)}</p>
      <label class="f">Titel<input type="text" id="at" maxlength="60" placeholder="${m ? 'z. B. Vortrag Lieblingstier' : 'z. B. Lernkontrolle Einmaleins'}" value="${esc(a?.title || '')}" autocomplete="off"></label>
      <div class="f"><label for="ad" class="flab">Datum</label><div class="drow"><button type="button" class="iconBtn soft" data-dd="-1" aria-label="Einen Werktag zurück">${icon('left')}</button><input type="date" id="ad" value="${esc(a?.d || G.werktag(today()))}"><button type="button" class="iconBtn soft" data-dd="1" aria-label="Einen Werktag vor">${icon('right')}</button></div></div>
      <p class="err" id="aerr" role="alert"></p>
      <div class="row acts">${a ? `<button type="button" class="btn del" id="adel">${m ? 'Leistung' : 'Arbeit'} löschen</button>` : ''}<span class="spacer"></span><button type="button" class="btn x-cancel">Abbrechen</button><button class="btn pri">${a ? 'Speichern' : 'Weiter zu den Noten'}</button></div>
    </form>`);
  const at = sh.querySelector('#at'), ad = sh.querySelector('#ad'); at.focus();
  // Pfeile: einen Werktag vor oder zurück, Wochenenden werden übersprungen
  sh.querySelectorAll('[data-dd]').forEach((b) => { b.onclick = () => { ad.value = G.werktag(ad.value || today(), Number(b.dataset.dd)); }; });
  sh.querySelector('.x-cancel').onclick = () => (a ? eintragen(a, kids) : closeSheet());
  sh.querySelector('#af').onsubmit = (e) => {
    e.preventDefault();
    const d = ad.value;
    if (!at.value.trim()) { sh.querySelector('#aerr').textContent = m ? 'Bitte gib der Leistung einen Titel.' : 'Bitte gib der Arbeit einen Titel.'; at.focus(); return; }
    if (!d) { sh.querySelector('#aerr').textContent = 'Bitte wähle ein Datum.'; return; }
    const saved = G.saveArbeit({ id, classId: f.classId, fachId: f.id, title: at.value, d, art: m ? 'm' : 's' });
    eintragen(saved, kids);
  };
  sh.querySelector('#adel')?.addEventListener('click', async () => {
    if (!(await confirmSheet(`„${a.title}“ löschen?`, `${m ? 'Die Leistung' : 'Die Arbeit'} und alle Noten darin werden gelöscht.`))) return;
    const gone = G.removeArbeit(a.id);
    toast(`„${a.title}“ gelöscht`, () => G.restoreArbeit(gone));
  });
}

// Schriftlich: Noten nacheinander eintragen (Wunsch von Max). Nach jeder Note geht es zum nächsten Kind.
function eintragen(a, kids, startId) {
  const f = G.fach(a.fachId);
  const val = () => new Map(G.noten(a.fachId).filter((x) => x.arbeitId === a.id).map((x) => [x.studentId, x.wert]));
  let cur = startId || kids.find((s) => !val().has(s.id))?.id || kids[0]?.id;
  const sh = openSheet('<div class="sh"></div>');
  sh.classList.add('wide', 'einSheet');
  const draw = () => {
    const v = val(), s = kids.find((k) => k.id === cur), n = v.size;
    const avg = G.mittel([...v.values()].map(G.wert));
    sh.innerHTML = `<div class="sh"><div><h3>${esc(a.title)}</h3><p class="sub">${esc(f.name)} · ${a.art === 'm' ? 'mündlich' : 'schriftlich'} · ${esc(kurz(a.d))} · ${n} von ${kids.length} eingetragen · Schnitt ${G.fmt(avg)}</p></div>
        <div class="shBtns"><button class="iconBtn soft" id="ae" aria-label="${a.art === 'm' ? 'Leistung' : 'Arbeit'} bearbeiten">${icon('edit')}</button><button class="x" aria-label="Schließen">×</button></div></div>
      <div class="ein">
        <div class="einL">${s ? `<div class="einWho">${avatar(s)}<b>${esc(s.vorname)} ${esc(s.nachname)}</b></div>${pad(v.get(s.id))}
          <hr class="einTrenn"><div class="einOpt"><button type="button" class="btn einDel" id="eclear"${v.has(s.id) ? '' : ' disabled'}>Note entfernen</button><button type="button" class="btn" id="eskip">Überspringen</button></div>` : ''}</div>
        <div class="einR" role="list" aria-label="Alle Lernenden">${kids.map((k) => `<button role="listitem" class="eli${k.id === cur ? ' cur' : ''}" data-s="${esc(k.id)}">${avatar(k, 'sm')}<span>${esc(k.vorname)}</span><b>${v.has(k.id) ? shown(v.get(k.id)) : '–'}</b></button>`).join('')}</div>
      </div>`;
    sh.querySelector('.x').onclick = closeSheet;
    sh.querySelector('#ae').onclick = () => arbeitSheet(f, kids, a.id);
    const next = () => {
      const vv = val(), i = kids.findIndex((k) => k.id === cur);
      const after = [...kids.slice(i + 1), ...kids.slice(0, i)].find((k) => !vv.has(k.id));
      cur = after ? after.id : kids[(i + 1) % kids.length].id;
    };
    sh.querySelector('.npad')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-n]'); if (!b) return;
      G.setArbeitNote(a, cur, b.dataset.n);
      const full = val().size === kids.length;
      next(); draw();
      if (full) done('Alle Noten eingetragen');
    });
    sh.querySelector('#eclear')?.addEventListener('click', () => { G.setArbeitNote(a, cur, null); draw(); });
    sh.querySelector('#eskip')?.addEventListener('click', () => { next(); draw(); });
    sh.querySelectorAll('[data-s]').forEach((b) => { b.onclick = () => { cur = b.dataset.s; draw(); }; });
    // Handy: Kind und Notenfeld bleiben oben sichtbar; iPad: Liste rechts scrollt zum aktuellen Kind
    if (matchMedia('(max-width:620px)').matches) sh.scrollTop = 0;
    else sh.querySelector('.eli.cur')?.scrollIntoView({ block: 'nearest' });
  };
  draw();
}

// ---------- Export als PDF (Vorschlag B, Wunsch von Max) ----------
// Erst fragen: nur dieses Fach oder alle. Dann je Fach eine A4-Seite (quer) als echtes PDF bauen und im Browser öffnen.
function exportSheet(cls, f, kids) {
  const fs = G.faecher(cls.id);
  const sh = openSheet(`<div class="sh"><div><h3>Noten exportieren</h3><p class="sub">Als PDF, jedes Fach auf einer eigenen Seite</p></div><button class="x" aria-label="Schließen">×</button></div>
    <div class="lwahl">
      <button id="xe" style="${farbStyle(G.farbeVon(f))}">${icon('noten')}<b>Nur ${esc(f.name)}</b><span>Eine Seite</span></button>
      <button id="xa">${icon('export')}<b>Alle Fächer</b><span>${fs.length} ${fs.length === 1 ? 'Seite' : 'Seiten'}: ${fs.map((x) => esc(x.name)).join(', ')}</span></button>
    </div>`);
  sh.querySelector('#xe').onclick = () => { closeSheet(); drucken(cls, [f], kids); };
  sh.querySelector('#xa').onclick = () => { closeSheet(); drucken(cls, fs, kids); };
}

// Eine Seite im Stil von Vorschlag B: Farbstreifen links, Titel mit Gewichtung, drei Klassenschnitte, Tabelle.
const INK = '#1b2a41', MUT = '#5d6b80', LINE = '#dfe4ec', CARD = '#f3f5f9', S1 = '#eef2f8', S2 = '#d6deea';
function pdfSeite(doc, cls, f, kids, nr, von) {
  const W = doc.size.w, H = doc.size.h, fc = G.FARBEN[G.farbeVon(f)].c;
  const ls = leistungen(f, kids).reverse();
  const ns = G.noten(f.id).filter((x) => zaehlt(x.d));
  const of = (l, sid) => ns.filter((x) => x.studentId === sid && (l.id ? x.arbeitId === l.id : x.art === 'm' && !x.arbeitId && x.d === l.d));
  const cm = ls.filter((l) => l.art === 'm'), cs = ls.filter((l) => l.art === 's');
  const rows = zahlen(f, kids);
  const kl = (k) => G.fmt(G.mittel(rows.map((r) => r[k]).filter((v) => v != null)));
  doc.page();
  doc.rect(0, 0, 11, H, fc);
  const L = 42, R = W - 30;
  // Kopf
  const tw = doc.text(f.name, L, 52, { size: 24, bold: true });
  const chip = `mündlich ${f.wM} : ${100 - f.wM} schriftlich`, cw = P.breite(chip, 8.5, true) + 16;
  doc.rrect(L + tw + 10, 37, cw, 18, 9, P.tint(fc, 0.16));
  doc.text(chip, L + tw + 18, 49.5, { size: 8.5, bold: true });
  doc.text(`${M.classLabel(cls)} · ${kids.length} Lernende · Schuljahr ${schoolYear().label} · ${G.zeitraum(st.half)}`, L, 72, { size: 9.5, color: MUT });
  [['Ø Klasse', kl('g'), CARD], ['Ø schriftlich', kl('s'), CARD], ['Ø mündlich', kl('m'), P.tint(fc, 0.18)]].forEach(([t, v, c], i) => {
    const x = R - (i + 1) * 74 - i * 6;
    doc.rrect(x, 30, 74, 44, 8, c);
    doc.text(v, x + 37, 54, { size: 16, bold: true, align: 'c' });
    doc.text(t, x + 37, 67, { size: 7.5, bold: true, color: MUT, align: 'c' });
  });
  // Tabelle: Spaltenbreiten
  const T = 92, nameW = 150, avgW = 38, totW = 50, tabW = R - L;
  const nL = cm.length + cs.length, restW = tabW - nameW - 2 * avgW - totW;
  const lw = nL ? Math.min(92, restW / nL) : 0;
  const cols = [{ k: 'n', w: nameW }, ...cm.map((l) => ({ k: 'm', l, w: lw })), { k: 'am', w: avgW }, ...cs.map((l) => ({ k: 's', l, w: lw })), { k: 'as', w: avgW }, { k: 't', w: totW }];
  const used = cols.reduce((a, c) => a + c.w, 0); cols[0].w += tabW - used; // Rest an die Namensspalte
  let x = L; cols.forEach((c) => { c.x = x; x += c.w; });
  const g1 = 18, g2 = 28, bottom = H - 40;
  const rh = Math.max(12, Math.min(22, (bottom - (T + g1 + g2)) / Math.max(1, rows.length)));
  const fs = rh < 15 ? 8 : 9.5, tabH = g1 + g2 + rh * rows.length;
  const bg = (k) => ({ m: P.tint(fc, 0.12), am: P.tint(fc, 0.3), s: S1, as: S2, t: CARD }[k] || '#ffffff');
  doc.clip(L, T, tabW, tabH, 10);
  doc.rect(L, T, tabW, tabH, '#ffffff');
  cols.forEach((c) => { if (c.k !== 'n') doc.rect(c.x, T + g1, c.w, tabH - g1, bg(c.k)); });
  // Gruppenzeile
  const grp = (k1, k2, label, c) => { const a1 = cols.find((q) => q.k === k1) || cols.find((q) => q.k === k2), a2 = cols.find((q) => q.k === k2); doc.rect(a1.x, T, a2.x + a2.w - a1.x, g1, c); doc.text(label, a1.x + 6, T + 12.5, { size: 9, bold: true }); };
  grp('m', 'am', 'Mündlich', P.tint(fc, 0.3)); grp('s', 'as', 'Schriftlich', S2);
  const tc = cols.find((q) => q.k === 't'); doc.rect(tc.x, T, tc.w, g1, CARD);
  // Spaltenköpfe
  const hy = T + g1;
  cols.forEach((c) => {
    const mx = c.x + c.w / 2;
    if (c.k === 'n') doc.text('Lernende', c.x + 8, hy + g2 - 8, { size: 7.5, bold: true, color: MUT });
    else if (c.l) { doc.text(P.passend(c.l.title, 7.5, c.w - 6, true), mx, hy + 11, { size: 7.5, bold: true, color: MUT, align: 'c' }); doc.text(kurz(c.l.d).split(', ')[1], mx, hy + 21, { size: 7, color: MUT, align: 'c' }); }
    else doc.text(c.k === 't' ? 'Gesamt' : 'Ø', mx, hy + g2 - 8, { size: 7.5, bold: true, color: MUT, align: 'c' });
  });
  // Zeilen
  rows.forEach((r, i) => {
    const y = hy + g2 + i * rh, base = y + rh / 2 + fs * 0.35;
    doc.line(L, y, L + tabW, y, LINE, 0.6);
    cols.forEach((c) => {
      const mx = c.x + c.w / 2;
      if (c.k === 'n') { const w1 = doc.text(r.kid.nachname, c.x + 8, base, { size: fs, bold: true }); doc.text(`, ${r.kid.vorname}`, c.x + 8 + w1, base, { size: fs }); }
      else if (c.l) { const v = of(c.l, r.kid.id); doc.text(v.length ? v.map((n) => shown(n.wert)).join(' · ') : '·', mx, base, { size: fs, bold: !!v.length, color: v.length ? INK : '#c3ccd8', align: 'c' }); }
      else doc.text(G.fmt(c.k === 'am' ? r.m : c.k === 'as' ? r.s : r.g), mx, base, { size: c.k === 't' ? fs + 1.5 : fs, bold: true, align: 'c' });
    });
  });
  doc.endClip();
  doc.rrectStroke(L, T, tabW, tabH, 10, LINE, 0.8);
  // Fuß
  doc.text('Erstellt mit klassenblick', L, H - 18, { size: 7.5, color: MUT });
  doc.text(`Seite ${nr} von ${von}`, R, H - 18, { size: 7.5, color: MUT, align: 'r' });
}

// PDF erzeugen und direkt im Browser öffnen (Wunsch von Max: kein Druckdialog). Alles bleibt auf dem Gerät.
export function drucken(cls, fs, kids) {
  const doc = new P.PDF(P.A4_QUER);
  fs.forEach((f, i) => pdfSeite(doc, cls, f, kids, i + 1, fs.length));
  const name = `Noten ${M.classLabel(cls)} ${fs.length === 1 ? fs[0].name : 'alle Fächer'}`;
  const url = URL.createObjectURL(doc.blob(name));
  const w = open(url, '_blank');
  if (!w) { const a = document.createElement('a'); a.href = url; a.download = `${name}.pdf`; document.body.append(a); a.click(); a.remove(); }
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// ---------- Einstellung: Ende des 1. Halbjahrs ----------
export function halbjahrSheet() {
  const sy = schoolYear();
  const sh = openSheet(`<div class="sh"><h3>Halbjahr</h3><button class="x" aria-label="Schließen">×</button></div>
    <form id="hf" class="form" novalidate>
      <div class="f"><label for="he" class="flab">Das 1. Halbjahr ${sy.label} endet am</label><div class="drow"><button type="button" class="iconBtn soft" data-hd="-1" aria-label="Einen Tag früher">${icon('left')}</button><input type="date" id="he" value="${esc(hjEnde())}" min="${sy.start}" max="${sy.end}"><button type="button" class="iconBtn soft" data-hd="1" aria-label="Einen Tag später">${icon('right')}</button></div></div>
      <p class="sub small">Vorgabe ist der 31. Januar. Ab dem Tag danach zählen alle Noten des Schuljahres (1. &amp; 2. Halbjahr).</p>
      <div class="row acts"><span class="spacer"></span><button type="button" class="btn x-cancel">Abbrechen</button><button class="btn pri">Speichern</button></div>
    </form>`);
  // Pfeile: einen Tag vor oder zurück (Wunsch von Max, wie bei allen Datumsfeldern)
  sh.querySelectorAll('[data-hd]').forEach((b) => { b.onclick = () => { const he = sh.querySelector('#he'), [y, m, t] = (he.value || hjEnde()).split('-').map(Number);
    const d = new Date(Date.UTC(y, m - 1, t + Number(b.dataset.hd))).toISOString().slice(0, 10); if (d >= sy.start && d <= sy.end) he.value = d; }; });
  sh.querySelector('.x-cancel').onclick = closeSheet;
  sh.querySelector('#hf').onsubmit = (e) => {
    e.preventDefault();
    const v = sh.querySelector('#he').value; if (!v) return;
    M.saveSettings({ hjEnde: { ...(M.settings().hjEnde || {}), [sy.id]: v } });
    closeSheet(); done('Halbjahr gespeichert');
  };
}
export const hjLabel = () => { const [y, m, t] = hjEnde().split('-').map(Number); return `${t}.${m}.${y}`; };
