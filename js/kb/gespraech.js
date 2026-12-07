// Elterngespräch als Dashboard über den ganzen Bildschirm (Wunsch von Max, 2026-12-05).
// Oben die wichtigsten Zahlen, dann Stärken und Entwicklungsfelder (Vorschläge + eigene), Noten mit Graphen,
// weitere Einträge mit Beispielen, Notizen, gemeinsame Vereinbarungen und Unterschriften (Apple Pencil oder Finger).
// Entwürfe speichern sich von selbst. Nach „Gespräch abschließen“ ist alles fest und nur noch zum Ansehen da.

import * as GS from '../core/gespraech.js';
import * as V from '../core/verlauf.js';
import * as M from '../core/model.js';
import * as G from '../core/grades.js';
import { today, schoolYear } from '../core/schoolyear.js';
import { esc, icon, avatar, confirmSheet, toast, done, openSheet, closeAll } from '../ui/dom.js';
import { kurve, notenStand, zeitraumText, farbeStil, tendenzPill } from './noten.js';
import { ABSENDER, recipients, schulmailUrl, SCHULMAIL_MAX } from './rueckmeldung.js';

const WT = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const lang = (d) => { const [y, m, t] = d.split('-').map(Number); return `${WT[new Date(y, m - 1, t).getDay()]}, ${t}.${m}.${y}`; };
const STAT = [['abs', 'Fehltage', 'abs', 'var(--rot)'], ['ha', 'Hausaufgaben', 'ha', 'var(--blau)'], ['mat', 'Material', 'mat', 'var(--orange)'],
  ['beh', 'Verhalten', 'beh', 'var(--lila)'], ['lob', 'Lobmails', 'stern', 'var(--gruen)'], ['aufpass', 'Aufpassmails', 'hinweise', '#c2410c']];
const WER = ['Kind', 'Eltern', 'Lehrkraft'];
const PAD = { eltern: [1200, 220], lehrkraft: [600, 220], kind: [600, 220] };

/** Momentaufnahme aller Daten (bei Entwürfen frisch, bei abgeschlossenen Gesprächen eingefroren). */
export function erhebe(s, heute = today()) {
  const kids = M.students(s.classId);
  const v = V.fuer(s, kids, schoolYear(heute), heute);
  const faecher = notenStand(s).map((f) => { const ns = f.ns.filter((x) => x.d <= heute);
    const r = G.schnitt(ns.filter((x) => x.art === 'm').map((x) => G.wert(x.wert)), ns.filter((x) => x.art === 's').map((x) => G.wert(x.wert)), G.fach(f.id)?.wM ?? 50);
    return { ...f, ns, r, trend: GS.trend(ns, G.wert) }; });
  const items = v.items.map(({ art, d, n, von, bis, txt, titel, st, mail }) => ({ art, d, n, von, bis, txt, titel, st, mail }));
  const vv = { zahlen: v.zahlen, items };
  return { stand: heute, zeitraum: zeitraumText(), schuljahr: schoolYear(heute).label, ...GS.kennzahlen(vv, heute), faecher,
    vorschlaege: GS.vorschlaege(vv, faecher), weitere: GS.weitere(vv) };
}

let el = null, g = null, s = null, daten = null, beiZu = null, gespeichert = false, timer = 0;

/** Dashboard öffnen. id: vorhandenes Gespräch; sonst Entwurf fortsetzen oder neu anlegen. zu(): nach dem Schließen. */
export function oeffne(kind, id, zu) {
  s = kind; beiZu = zu;
  g = id ? GS.get(id) : GS.entwurf(s.id);
  gespeichert = !!g;
  if (!g) g = GS.neu(s, schoolYear().id, today());
  daten = g.fertig && g.daten ? g.daten : erhebe(s);
  el?.remove();
  el = document.createElement('div');
  el.className = 'gd'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', `Elterngespräch mit ${s.vorname} ${s.nachname || ''}`);
  document.body.append(el);
  document.body.classList.add('gd-offen');
  zeichne();
  el.querySelector('.gd-x').focus();
}
/** Für das automatische Neuladen beim Testen (tools/serve.mjs): offenes Gespräch sofort sichern und merken, wo man war. */
export function liveZustand() {
  if (!el) return null;
  if (timer) { clearTimeout(timer); sichern(); }
  return { sid: s.id, gid: gespeichert ? g.id : null, top: el.querySelector('.gd-scroll')?.scrollTop || 0 };
}
export function liveScroll(top) { const x = el?.querySelector('.gd-scroll'); if (x) x.scrollTop = top; }
function schliesse() {
  if (timer) { clearTimeout(timer); sichern(); }
  el?.remove(); el = null; document.body.classList.remove('gd-offen');
  beiZu?.();
}
// Entwurf von selbst sichern (kurz verzögert beim Tippen)
function sichern() { timer = 0; if (g.fertig) return; GS.speichere({ ...g, daten }); gespeichert = true; status(); } // g bleibt dasselbe Objekt (Unterschriftsfelder hängen daran)
function merke(sofort = false) { if (g.fertig) return; clearTimeout(timer); if (sofort) sichern(); else timer = setTimeout(sichern, 500); }
function status() { const x = el?.querySelector('.gd-status'); if (x) x.textContent = statusText(); }
// Nur bei abgeschlossenen Gesprächen (Wunsch von Max: „Entwurf gespeichert“ ist nicht nötig, es speichert ohnehin selbst)
const statusText = () => `Abgeschlossen am ${lang(g.fertigAm || g.datum)}`;

// ---------- Zeichnen ----------
function zeichne() {
  const scroll = el.querySelector('.gd-scroll')?.scrollTop || 0;
  const fest = g.fertig;
  el.innerHTML = `<header class="gd-kopf">
      ${avatar(s, 'md')}<div class="gd-wer"><h2>${esc(s.vorname)} ${esc(s.nachname || '')}</h2><p>Elterngespräch · Schuljahr ${esc(daten.schuljahr)}</p></div>
      ${g.fertig ? `<span class="gd-status">${esc(statusText())}</span>` : ''}
      ${g.fertig ? '' : `<button type="button" class="btn gd-entw" data-entwurf aria-label="Als Entwurf speichern und schließen">${icon('speichern')}<span>Als Entwurf speichern</span></button>`}
      <button class="iconBtn soft gd-x" aria-label="Schließen">×</button></header>
    <div class="gd-scroll"><div class="gd-in">
      ${meta(fest)}${stats()}
      <div class="gd-zwei">${liste('staerken', 'Stärken', 'stern', fest)}${liste('felder', 'Entwicklungsfelder', 'keimling', fest)}</div>
      ${weitere()}${noten()}${notizen(fest)}${vereinbarungen(fest)}${unterschriften(fest)}
      ${fest ? `<p class="gd-ende">${icon('check')}Dieses Gespräch ist abgeschlossen und lässt sich nicht mehr ändern. Stand der Zahlen: ${esc(lang(daten.stand))}.</p>${versand()}`
        : `<div class="gd-fuss">${gespeichert ? `<button class="btn gd-verw" id="gdweg">${icon('trash')}Entwurf verwerfen</button>` : ''}
          <button type="button" class="btn gd-entwf" data-entwurf>${icon('speichern')}Als Entwurf speichern</button><button class="btn pri" id="gdfertig">${icon('check')}Gespräch abschließen</button></div>
        <p class="gd-hilfe gd-entwh">Tipp: Du kannst das Gespräch vorher vorbereiten – Stärken, Entwicklungsfelder und Vereinbarungen auswählen und als Entwurf speichern. Im Profil unter „Elterngespräch“ machst du später weiter. Die Zahlen sind beim Öffnen immer aktuell.</p>`}
    </div></div>`;
  el.querySelector('.gd-scroll').scrollTop = scroll;
  binde();
  // Graphen brauchen die echte Breite
  el.querySelectorAll('.kchart[data-gf]').forEach((c) => { const f = daten.faecher[+c.dataset.gf]; c.innerHTML = kurve(f.ns, c.clientWidth || 480, `gdk-${f.id}`); });
  el.querySelectorAll('svg.gd-pad').forEach((p) => malfeld(p, fest));
}

const meta = (fest) => `<section class="gd-meta">
    ${fest ? `<label>${icon('cal')}<span>Datum</span><b>${esc(lang(g.datum))}</b></label>`
      : `<div class="gd-dat"><label for="gddat">${icon('cal')}<span>Datum</span></label><div class="drow"><button type="button" class="iconBtn soft" data-gdd="-1" aria-label="Einen Werktag zurück">${icon('left')}</button><input type="date" id="gddat" value="${esc(g.datum)}"><button type="button" class="iconBtn soft" data-gdd="1" aria-label="Einen Werktag vor">${icon('right')}</button></div></div>`}
    <label>${icon('lernende')}<span>Teilnehmende</span>${fest ? `<b>${esc(g.teilnehmer)}</b>` : `<input type="text" id="gdteil" value="${esc(g.teilnehmer)}" placeholder="z. B. Mutter und Vater">`}</label></section>`;

function stats() {
  const zs = STAT.map(([k, l, ic, c]) => { const n = daten.zahlen[k] || 0, neu = daten.neu[k] || 0;
    return `<div class="gd-kz${n ? '' : ' null'}" style="--c:${c}"><small>${icon(ic)}${l}</small><b>${n}</b><span>${neu ? `davon ${neu} in 4 Wochen` : n ? 'nichts in 4 Wochen' : '&nbsp;'}</span></div>`; }).join('');
  // Mit Überschrift in einer weißen Box (Wunsch von Max), die Zahlenkacheln darin grau
  return `<section class="gd-block"><h3>${icon('auge')}Auf einen Blick</h3><div class="gd-bs gd-statbox"><div class="gd-stats">${zs}</div></div></section>`;
}

// Stärken / Entwicklungsfelder (Wunsch von Max, 2026-12-05): aufgebaut wie Notizen und Vereinbarungen –
// Überschrift, darunter eine weiße Box mit grauen Zeilen, Textfeld + Hinzufügen und dem Knopf für den Katalog.
function liste(k, titel, ic, fest) {
  // Jeder Vorschlag hat ein × (Wunsch von Max): Gelöschte Vorschläge merkt sich das Gespräch in g.weg und zeigt sie nicht mehr.
  const weg = g.weg?.[k] || [], vor = daten.vorschlaege[k].filter((t) => !weg.includes(t));
  const gewaehlt = g[k], eigene = gewaehlt.filter((t) => !vor.includes(t));
  const eins = k === 'staerken' ? 'Stärke' : 'Entwicklungsfeld';
  const zeilen = fest ? gewaehlt.map((t) => `<li class="an"><span class="gd-hak">${icon('check')}</span><span>${esc(t)}</span></li>`).join('')
    : [...vor.map((t) => ({ t, eigen: false })), ...eigene.map((t) => ({ t, eigen: true }))].map(({ t }) => { const an = gewaehlt.includes(t);
      return `<li class="${an ? 'an' : ''}"><button type="button" class="gd-wahl" data-liste="${k}" data-t="${esc(t)}" aria-pressed="${an}"><span class="gd-hak">${icon('check')}</span><span>${esc(t)}</span></button><button type="button" class="gd-weg" data-weg="${k}" data-t="${esc(t)}" aria-label="${esc(t)} entfernen">×</button></li>`; }).join('');
  const hilfe = fest ? (zeilen ? '' : 'Nichts festgehalten.') : vor.length ? 'Das sind Vorschläge aus den erhobenen Daten. Sie sind noch nicht aktiv: Tippe sie an, um sie auszuwählen. Mit × kannst du sie auch löschen.' : `Keine Vorschläge aus den Daten. Füge ${eins === 'Stärke' ? 'eine Stärke' : 'ein Entwicklungsfeld'} über das Textfeld hinzu oder wähle aus dem Katalog.`;
  return `<section class="gd-block gd-${k}"><h3>${icon(ic)}${titel}</h3><div class="gd-bs gd-nbox gd-sfbox">
    ${hilfe ? `<p class="gd-hilfe">${hilfe}</p>` : ''}${zeilen ? `<ul class="gd-l">${zeilen}</ul>` : ''}
    ${fest ? '' : `<form class="gd-vneu gd-nneu" data-neu="${k}"><label for="gdneu-${k}">${k === 'staerken' ? 'Eigene Stärke' : 'Eigenes Entwicklungsfeld'}</label><div><input id="gdneu-${k}" type="text" placeholder="${k === 'staerken' ? 'Was kann das Kind gut?' : 'Woran soll gearbeitet werden?'}" autocomplete="off"><button class="btn pri">${icon('plus')}<span>Hinzufügen</span></button></div></form>
    ${katKnopf(k, gewaehlt)}`}</div></section>`;
}

// Weitere Stärken bzw. Entwicklungsfelder aus dem Katalog (Wunsch von Max): öffnet ein Pop-up statt eines langen Menüs.
// Im Pop-up: Suchfeld, Reiter je Bereich (nur einer sichtbar). Antippen wählt aus bzw. ab, das Pop-up bleibt offen bis „Fertig“ oder X.
const katZu = { staerken: { i: 0, such: '' }, felder: { i: 0, such: '' } };
const katGruppen = (k) => (k === 'felder' ? GS.BEREICHE.map((b) => ({ bereich: b, kurz: GS.BEREICH_KURZ[b], items: GS.FELDER.filter((f) => f.bereich === b).map((f) => f.titel) })) : GS.STAERKEN);
const katName = (k) => (k === 'felder' ? 'Weitere Entwicklungsfelder' : 'Weitere Stärken');

function katKnopf(k, gewaehlt) {
  const rest = katGruppen(k).reduce((n, gr) => n + gr.items.filter((t) => !gewaehlt.includes(t)).length, 0);
  return `<button type="button" class="gd-bsbtn" data-katauf="${k}">${icon('plus')}${katName(k)} <small>${rest}</small></button>`;
}

function katalogSheet(k) {
  const z = katZu[k], gruppen = katGruppen(k);
  const sh = openSheet(`<div class="sh"><div><h3>${katName(k)}</h3><p class="sub" id="katzahl"></p></div><button class="x" aria-label="Schließen">×</button></div>
    <div class="gd-katin"><input type="search" class="gd-katsuche" value="${esc(z.such)}" placeholder="Suchen, z. B. ${k === 'felder' ? 'Lesen' : 'hilfsbereit'}" aria-label="${k === 'felder' ? 'Entwicklungsfelder' : 'Stärken'} durchsuchen">
    <div class="gd-katreiter" role="group" aria-label="Bereiche">${gruppen.map((gr, i) => `<button type="button" data-katb data-i="${i}">${esc(gr.kurz || gr.bereich)} <small></small></button>`).join('')}</div>
    ${gruppen.map((gr, i) => `<div class="gd-chips gd-katgr" data-grp="${i}">${gr.items.map((t) => `<button type="button" class="chip gd-katchip" data-t="${esc(t)}" aria-pressed="false"><span class="gd-hak">${icon('check')}</span>${esc(t)}</button>`).join('')}</div>`).join('')}
    <p class="gd-katleer" hidden>Nichts gefunden. Im Feld unter der Liste kannst du es selbst ergänzen.</p></div>
    <div class="gd-katfuss"><button type="button" class="btn pri" id="katfertig">Fertig</button></div>`);
  sh.classList.add('gd-katsheet');
  const zeige = () => {
    const w = z.such.trim().toLowerCase(), gew = g[k];
    sh.querySelector('.gd-katreiter').hidden = !!w;
    let treffer = 0;
    sh.querySelectorAll('.gd-katgr').forEach((gr) => {
      let n = 0;
      gr.querySelectorAll('.chip').forEach((c) => { const ja = !w || c.dataset.t.toLowerCase().includes(w); c.hidden = !ja; if (ja) n++; c.setAttribute('aria-pressed', String(gew.includes(c.dataset.t))); });
      gr.hidden = w ? !n : +gr.dataset.grp !== z.i;
      treffer += n;
    });
    sh.querySelectorAll('[data-katb]').forEach((b) => {
      const gr = gruppen[+b.dataset.i], n = gr.items.filter((t) => gew.includes(t)).length;
      b.setAttribute('aria-pressed', String(+b.dataset.i === z.i));
      b.querySelector('small').textContent = n ? `${n} von ${gr.items.length}` : gr.items.length;
    });
    sh.querySelector('.gd-katleer').hidden = !w || !!treffer;
    const n = gruppen.reduce((m, gr) => m + gr.items.filter((t) => gew.includes(t)).length, 0);
    sh.querySelector('#katzahl').textContent = n ? `${n} aus dieser Liste ausgewählt` : 'Antippen wählt aus, nochmal antippen wählt ab.';
  };
  sh.querySelectorAll('[data-katb]').forEach((b) => { b.onclick = () => { z.i = +b.dataset.i; zeige(); }; });
  sh.querySelector('.gd-katsuche').oninput = (e) => { z.such = e.target.value; zeige(); };
  sh.querySelectorAll('.gd-katchip').forEach((c) => { c.onclick = () => {
    const t = c.dataset.t;
    g[k] = g[k].includes(t) ? g[k].filter((x) => x !== t) : [...g[k], t];
    merke(true); zeichne(); zeige();
  }; });
  sh.querySelector('#katfertig').onclick = closeAll;
  zeige();
}

function noten() {
  if (!daten.faecher.length) return '';
  return `<section class="gd-block"><h3>${icon('noten')}Noten</h3><div class="gd-ngrid">${daten.faecher.map((f, i) =>
    `<div class="gd-karte kfach" style="${farbeStil(f.farbe)}"><h4 class="kfname"><i aria-hidden="true"></i>${esc(f.name)}${tendenzPill(f.ns)}</h4>
      <div class="kstat"><span class="km"><small>Ø mündlich</small><b>${G.fmt(f.r.m)}</b></span><span class="ks"><small>Ø schriftlich</small><b>${G.fmt(f.r.s)}</b></span><span class="kg"><small>gesamt</small><b>${G.fmt(f.r.g)}</b></span></div>
      <div class="kverl"><div class="kvh"><h4 class="kh">Verlauf</h4><span class="kleg"><i class="km"></i>mündlich<i class="ks"></i>schriftlich</span></div><div class="kchart" data-gf="${i}"></div></div></div>`).join('')}</div></section>`;
}

const WFARBE = { beh: 'var(--lila)', ha: 'var(--blau)', mat: 'var(--orange)', abs: 'var(--rot)', hin: 'var(--tuerkis)', abgabe: 'var(--tinte)', mail: 'var(--gruen)' };
const WICON = { beh: 'beh', ha: 'ha', mat: 'mat', abs: 'abs', hin: 'hin', abgabe: 'listen', mail: 'mail' };
function weitere() {
  const w = daten.weitere;
  return `<section class="gd-block"><h3>${icon('stapel')}Weitere Einträge <small>mit Beispielen</small></h3>
    ${w.length ? `<div class="gd-bs gd-wgrid">${w.map((x) => `<div class="gd-karte gd-w" style="--c:${WFARBE[x.k]}"><div class="gd-wk"><span class="vdot">${icon(WICON[x.k])}</span><b>${esc(x.titel)}</b><em>${esc(x.text)}</em></div>
      ${x.bsp.length ? `<ul>${x.bsp.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}</div>`).join('')}</div>` : '<div class="gd-bs"><p class="gd-hilfe" style="margin:0">In diesem Schuljahr gibt es keine weiteren Einträge.</p></div>'}</section>`;
}

// Notizen (Wunsch von Max): wie bei „Eigene Vereinbarung“ – Textfeld mit Hinzufügen, jede Notiz wird ein eigener Punkt darüber.
// Gespeichert als Text mit einer Notiz je Zeile (so bleiben ältere Notizen lesbar).
function notizen(fest) {
  const ns = GS.notizPunkte(g.notizen);
  const liste = ns.length ? `<ul class="gd-nl">${ns.map((n, i) => `<li class="gd-karte"><span class="gd-ntx">${esc(n)}</span>${fest ? '' : `<button type="button" class="gd-weg" data-nweg="${i}" aria-label="Notiz ${i + 1} entfernen">×</button>`}</li>`).join('')}</ul>`
    : `<p class="gd-hilfe">${fest ? 'Keine Notizen.' : 'Füge eine Notiz über das Textfeld hinzu.'}</p>`;
  return `<section class="gd-block"><h3>${icon('notizblock')}Notizen zum Gespräch</h3><div class="gd-bs gd-nbox">${liste}
    ${fest ? '' : `<form class="gd-vneu gd-nneu" id="gdnneu"><label for="gdnneuin">Neue Notiz</label><div><input id="gdnneuin" type="text" placeholder="Was wurde besprochen?" autocomplete="off"><button class="btn pri">${icon('plus')}<span>Hinzufügen</span></button></div></form>`}</div></section>`;
}

// Vereinbarungen (Wunsch von Max, 2026-12-05): aufgeräumt wie die Notizen – weiße Box, jede Vereinbarung eine graue Zeile.
// Darunter Textfeld + Hinzufügen und ein Knopf „Passende Bausteine“, der ein Pop-up wie bei den Stärken öffnet.
function vereinbarungen(fest) {
  const vs = g.vereinbarungen;
  const zeilen = vs.map((v, i) => `<li class="gd-karte">
      <span class="gd-nr">${i + 1}</span>
      <div class="gd-vt">${fest ? `<p>${esc(v.text)}</p>` : `<textarea rows="1" data-vtext="${i}" aria-label="Vereinbarung ${i + 1}">${esc(v.text)}</textarea>`}
        <div class="gd-werl">${fest ? (v.wer || []).map((w) => `<span class="gd-wer-an">${w}</span>`).join('') : WER.map((w) => `<button type="button" class="gd-werb" data-vwer="${i}" data-w="${w}" aria-pressed="${(v.wer || []).includes(w)}">${w}</button>`).join('')}</div></div>
      ${fest ? '' : `<button type="button" class="gd-weg" data-vweg="${i}" aria-label="Vereinbarung ${i + 1} entfernen">×</button>`}</li>`).join('');
  const liste = vs.length ? `<ol class="gd-nl gd-vl">${zeilen}</ol>`
    : `<p class="gd-hilfe">${fest ? 'Keine Vereinbarungen.' : 'Füge eine Vereinbarung über das Textfeld hinzu oder wähle passende Bausteine.'}</p>`;
  const rest = fest ? 0 : bausteineJetzt().reduce((n, gr) => n + gr.ver.filter((x) => !vs.some((v) => v.text === x.text)).length, 0);
  return `<section class="gd-block"><h3>${icon('vereinbarung')}Gemeinsame Vereinbarungen</h3><div class="gd-bs gd-nbox gd-vbox">${liste}
    ${fest ? '' : `<form class="gd-vneu gd-nneu" id="gdvneu"><label for="gdvneuin">Neue Vereinbarung</label><div><input id="gdvneuin" type="text" placeholder="Was wird vereinbart?" autocomplete="off"><button class="btn pri">${icon('plus')}<span>Hinzufügen</span></button></div></form>
    <button type="button" class="gd-bsbtn" id="gdbsauf">${icon('plus')}Passende Bausteine <small>${rest}</small></button>`}</div></section>`;
}

// Pop-up „Passende Bausteine“: Reiter je Entwicklungsfeld (plus „Zum Schluss“), Suche über alle. Antippen übernimmt bzw. entfernt, Pop-up bleibt offen.
const bsZu = { i: 0, such: '' };
function bausteinSheet() {
  const gruppen = bausteineJetzt(), z = bsZu;
  if (z.i >= gruppen.length) z.i = 0;
  const sh = openSheet(`<div class="sh"><div><h3>Passende Bausteine</h3><p class="sub" id="bszahl"></p></div><button class="x" aria-label="Schließen">×</button></div>
    <div class="gd-katin"><input type="search" class="gd-katsuche" value="${esc(z.such)}" placeholder="Suchen, z. B. Hausaufgaben" aria-label="Bausteine durchsuchen">
    ${g.felder.length ? '' : '<p class="gd-hilfe gd-bsohne">Wähle oben Entwicklungsfelder aus, dann kommen hier passende Bausteine dazu.</p>'}
    <div class="gd-katreiter gd-bsreiter" role="group" aria-label="Entwicklungsfelder">${gruppen.map((gr, i) => `<button type="button" data-katb data-i="${i}">${esc(gr.feld)} <small></small></button>`).join('')}</div>
    ${gruppen.map((gr, i) => `<div class="gd-chips gd-katgr" data-grp="${i}">${gr.ver.map((x) => `<button type="button" class="chip gd-katchip" data-t="${esc(x.text)}" aria-pressed="false"><span class="gd-hak">${icon('check')}</span>${esc(x.text)}</button>`).join('')}</div>`).join('')}
    <p class="gd-katleer" hidden>Nichts gefunden. Im Textfeld kannst du eine eigene Vereinbarung schreiben.</p></div>
    <div class="gd-katfuss"><button type="button" class="btn pri" id="bsfertig">Fertig</button></div>`);
  sh.classList.add('gd-katsheet');
  const hat = (t) => g.vereinbarungen.some((v) => v.text === t);
  const zeige = () => {
    const w = z.such.trim().toLowerCase();
    sh.querySelector('.gd-katreiter').hidden = !!w;
    let treffer = 0;
    sh.querySelectorAll('.gd-katgr').forEach((gr) => {
      let n = 0;
      gr.querySelectorAll('.chip').forEach((c) => { const ja = !w || c.dataset.t.toLowerCase().includes(w); c.hidden = !ja; if (ja) n++; c.setAttribute('aria-pressed', String(hat(c.dataset.t))); });
      gr.hidden = w ? !n : +gr.dataset.grp !== z.i;
      treffer += n;
    });
    sh.querySelectorAll('[data-katb]').forEach((b) => {
      const gr = gruppen[+b.dataset.i], n = gr.ver.filter((x) => hat(x.text)).length;
      b.setAttribute('aria-pressed', String(+b.dataset.i === z.i));
      b.querySelector('small').textContent = n ? `${n} von ${gr.ver.length}` : gr.ver.length;
    });
    sh.querySelector('.gd-katleer').hidden = !w || !!treffer;
    const n = g.vereinbarungen.length;
    sh.querySelector('#bszahl').textContent = n ? `${n} ${n === 1 ? 'Vereinbarung' : 'Vereinbarungen'} festgehalten` : 'Antippen übernimmt den Baustein, nochmal antippen entfernt ihn.';
  };
  sh.querySelectorAll('[data-katb]').forEach((b) => { b.onclick = () => { z.i = +b.dataset.i; zeige(); }; });
  sh.querySelector('.gd-katsuche').oninput = (e) => { z.such = e.target.value; zeige(); };
  sh.querySelectorAll('.gd-katchip').forEach((c) => { c.onclick = () => {
    const t = c.dataset.t, i = g.vereinbarungen.findIndex((v) => v.text === t);
    if (i >= 0) g.vereinbarungen.splice(i, 1);
    else { const x = gruppen.flatMap((gr) => gr.ver).find((y) => y.text === t); g.vereinbarungen.push({ text: x.text, wer: [...x.wer] }); }
    merke(true); zeichne(); zeige();
  }; });
  sh.querySelector('#bsfertig').onclick = closeAll;
  zeige();
}
// „das Kind“ in den Bausteinen wird zum Vornamen (z. B. „Noah meldet sich …“)
const persoenlich = (t) => t.replace(/\b([Dd])as Kind\b/g, (_, d) => s.vorname || `${d}as Kind`);
const bausteineJetzt = () => GS.bausteine(g.felder, daten).map((gr) => ({ ...gr, ver: gr.ver.map((x) => ({ ...x, text: persoenlich(x.text) })) }));

function unterschriften(fest) {
  const kopf = (k, titel, name) => `<div class="gd-sigk"><span class="gd-sigt"><b>${titel}</b>${name ? `<small>${esc(name)}</small>` : ''}</span>${fest ? '' : `<button type="button" class="btn ghost" data-leer="${k}">Löschen</button>${k === 'kind' ? '<button type="button" class="btn ghost" id="gdkind">Feld entfernen</button>' : ''}`}</div>`;
  const pad = (k, titel, x = 0, b = PAD[k][0], cls = '') => `<svg class="gd-pad${cls}" data-pad="${k}" data-x="${x}" data-b="${b}" viewBox="${x} 0 ${b} ${PAD[k][1]}" role="img" aria-label="Unterschrift ${titel}"></svg><span class="gd-linie${cls ? ` ${cls.trim()}` : ''}"></span>`;
  const feld = (k, titel, name) => `<div class="gd-sigf gd-sig-${k}">${kopf(k, titel, name)}${pad(k, titel)}</div>`;
  // Eltern: am iPad EIN breites Feld für 1–2 Unterschriften. Am Handy dieselbe Fläche als zwei Felder untereinander
  // (linke und rechte Hälfte), jedes so groß wie das der Lehrkraft. Gespeichert wird immer dieselbe breite Fläche.
  const eltern = `<div class="gd-sigf gd-sig-eltern">${kopf('eltern', 'Erziehungsberechtigte', g.teilnehmer)}${pad('eltern', 'Erziehungsberechtigte', 0, 1200, ' breit')}
    <div class="gd-halb"><small>1. Unterschrift</small>${pad('eltern', 'Erziehungsberechtigte 1', 0, 600, ' halb')}<small>2. Unterschrift (falls beide da sind)</small>${pad('eltern', 'Erziehungsberechtigte 2', 600, 600, ' halb')}</div></div>`;
  // Alles in einer weißen Box wie Notizen und Vereinbarungen (Wunsch von Max), die Felder darin grau
  return `<section class="gd-block"><h3>${icon('unterschrift')}Unterschriften</h3><div class="gd-bs gd-sigbox">
    ${fest ? '' : '<p class="gd-hilfe">Mit dem Apple Pencil oder dem Finger unterschreiben. Mit der Unterschrift bestätigen alle das Gespräch und die Vereinbarungen.</p>'}
    <div class="gd-sigs">${eltern}${feld('lehrkraft', 'Lehrkraft', ABSENDER)}${g.kindFeld ? feld('kind', 'Kind', s.vorname)
      : fest ? '' : `<button type="button" class="gd-kindb" id="gdkind"><span class="gd-kplus">${icon('plus')}</span><b>Unterschrift des Kindes hinzufügen</b><small>freiwillig</small></button>`}</div></div></section>`;
}

// ---------- Protokoll an die Eltern: kopieren und Schulmail öffnen (Wunsch von Max) ----------
// (war versehentlich verloren gegangen – ohne diesen Teil ließ sich kein Gespräch abschließen; 2026-12-05 wiederhergestellt)
const protokollJetzt = () => GS.protokoll(g, { kind: s, klasse: M.classLabel(M.getClass(s.classId)), lehrkraft: ABSENDER, heute: today() });
// Protokoll gleich als Mailtext mitgeben. Sehr lange Texte (über 12 000 Zeichen im Link) passen nicht sicher hinein – dann nur Adresse und Betreff, Text über Strg+V.
let textImLink = true;
function mailLink(an) {
  const betreff = GS.protokollBetreff(g, today()), mit = schulmailUrl(an, betreff, protokollJetzt().text);
  textImLink = mit.length <= SCHULMAIL_MAX;
  return textImLink ? mit : schulmailUrl(an, betreff, '');
}
function versand() {
  const an = recipients(s);
  return `<section class="gd-versand"><h3>${icon('mail')}Protokoll an die Eltern</h3>
    <p class="gd-hilfe">${an.length ? `Die Schulmail öffnet sich mit Adresse, Betreff und dem Protokoll im Text. Du prüfst es und schickst die Mail selbst ab. Zur Sicherheit ist das Protokoll auch kopiert: Fehlt der Text, fügst du ihn mit <b>Strg+V</b> ein.`
      : 'Für dieses Kind ist keine Mail-Adresse hinterlegt. Du kannst das Protokoll kopieren und selbst in eine Mail einfügen.'}</p>
    <div class="gd-vrow">${an.length ? `<a class="btn pri" id="gdmail" target="_blank" rel="noopener noreferrer" href="${esc(mailLink(an))}">${icon('mail')}Protokoll in der Schulmail öffnen</a>` : ''}
      <button type="button" class="btn${an.length ? '' : ' pri'}" id="gdkopie">${icon('copy')}Nur kopieren</button></div>
    ${an.length ? `<p class="gd-an">An: ${esc(an.join(', '))}</p>` : ''}</section>`;
}
/** Formatiert kopieren (Überschriften, Listen), ohne Umweg über ein Versprechen – sonst blockt das iPad das neue Fenster. */
function kopiereProtokoll() {
  const { text, html } = protokollJetzt();
  let ok = false;
  const beimKopieren = (e) => { e.preventDefault(); e.clipboardData.setData('text/html', html); e.clipboardData.setData('text/plain', text); ok = true; };
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
  document.body.append(ta); ta.select();
  document.addEventListener('copy', beimKopieren);
  try { document.execCommand('copy'); } catch { ok = false; }
  document.removeEventListener('copy', beimKopieren); ta.remove();
  if (!ok) { // Ersatzweg
    const fehler = () => toast('Kopieren hat nicht geklappt');
    try { navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })])
      .catch(() => navigator.clipboard.writeText(text).catch(fehler)); ok = true; }
    catch { try { navigator.clipboard.writeText(text).catch(fehler); ok = true; } catch { ok = false; } }
  }
  return ok;
}

// ---------- Unterschriftsfeld: Striche als Punkte, geglättet gezeichnet ----------
function pfad(pts) {
  if (!pts.length) return '';
  if (pts.length === 1) return `M${pts[0][0]},${pts[0][1]} l0.1,0`;
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) { const [x, y] = pts[i], [a, b] = pts[i + 1]; d += ` Q${x},${y} ${(x + a) / 2},${(y + b) / 2}`; }
  const z = pts[pts.length - 1]; return `${d} L${z[0]},${z[1]}`;
}
const NS = 'http://www.w3.org/2000/svg';
function malfeld(svg, fest) {
  const k = svg.dataset.pad, striche = g.sig[k] || (g.sig[k] = []), x0 = +svg.dataset.x || 0, b = +svg.dataset.b || PAD[k][0];
  const neuerPfad = (ziel = svg) => { const p = document.createElementNS(NS, 'path'); ziel.append(p); return p; };
  for (const st of striche) neuerPfad().setAttribute('d', pfad(st));
  if (fest) return;
  let akt = null, pf = null;
  const punkt = (e) => { const r = svg.getBoundingClientRect(); return [Math.round(x0 + ((e.clientX - r.left) / r.width) * b), Math.round(((e.clientY - r.top) / r.height) * PAD[k][1])]; };
  svg.onpointerdown = (e) => { e.preventDefault(); svg.setPointerCapture(e.pointerId); akt = [punkt(e)]; pf = neuerPfad(); pf.setAttribute('d', pfad(akt)); };
  svg.onpointermove = (e) => { if (!akt) return; const ce = e.getCoalescedEvents?.(); for (const x of ce?.length ? ce : [e]) akt.push(punkt(x)); pf.setAttribute('d', pfad(akt)); };
  const ende = () => { if (!akt) return; striche.push(akt);
    // dieselbe Unterschrift auch in den anderen Ansichten der Fläche zeigen (breit bzw. Hälften)
    el.querySelectorAll(`svg.gd-pad[data-pad="${k}"]`).forEach((o) => { if (o !== svg) neuerPfad(o).setAttribute('d', pfad(akt)); });
    akt = null; merke(true); };
  svg.onpointerup = ende; svg.onpointercancel = ende;
}

// ---------- Knöpfe ----------
function binde() {
  const q = (x) => el.querySelector(x), qa = (x) => el.querySelectorAll(x);
  q('.gd-x').onclick = schliesse;
  el.onkeydown = (e) => { if (e.key === 'Escape' && !document.querySelector('.ov')) schliesse(); };
  q('#gdmail')?.addEventListener('click', () => { const ok = kopiereProtokoll();
    if (!textImLink) { if (ok) done('Das Protokoll ist zu lang für den Mail-Link – bitte in der Schulmail mit Strg+V einfügen'); else toast('Kopieren hat nicht geklappt'); } });
  q('#gdkopie')?.addEventListener('click', () => { if (kopiereProtokoll()) done('Protokoll kopiert'); else toast('Kopieren hat nicht geklappt'); });
  if (g.fertig) return;
  // Als Entwurf speichern (Wunsch von Max): zum Vorbereiten, später im Profil weitermachen
  qa('[data-entwurf]').forEach((b) => { b.onclick = () => { clearTimeout(timer); sichern(); schliesse(); done('Entwurf gespeichert – im Profil unter „Elterngespräch“ machst du weiter'); }; });
  q('#gddat').onchange = (e) => { g.datum = e.target.value || today(); merke(); };
  // Pfeile am Datum (Wunsch von Max): einen Werktag vor oder zurück
  qa('[data-gdd]').forEach((b) => { b.onclick = () => { g.datum = G.werktag(g.datum || today(), Number(b.dataset.gdd)); q('#gddat').value = g.datum; merke(); }; });
  q('#gdteil').oninput = (e) => { g.teilnehmer = e.target.value; merke(); const sm = el.querySelector('.gd-sig-eltern small'); if (sm) sm.textContent = g.teilnehmer; };
  qa('[data-nweg]').forEach((b) => { b.onclick = () => { const ns = GS.notizPunkte(g.notizen); ns.splice(+b.dataset.nweg, 1); g.notizen = ns.join('\n'); merke(true); zeichne(); }; });
  const nf = q('#gdnneu');
  if (nf) nf.onsubmit = (e) => { e.preventDefault(); const t = nf.querySelector('input').value.replace(/\s+/g, ' ').trim(); if (!t) return;
    g.notizen = [...GS.notizPunkte(g.notizen), t].join('\n'); merke(true); zeichne(); el.querySelector('#gdnneu input')?.focus(); };
  qa('.gd-wahl').forEach((b) => { b.onclick = () => { const k = b.dataset.liste, t = b.dataset.t;
    g[k] = g[k].includes(t) ? g[k].filter((x) => x !== t) : [...g[k], t]; merke(true); zeichne(); }; });
  qa('[data-weg]').forEach((b) => { b.onclick = () => { const k = b.dataset.weg, t = b.dataset.t; g[k] = g[k].filter((x) => x !== t);
    if (daten.vorschlaege[k].includes(t)) { g.weg = { staerken: [], felder: [], ...g.weg }; if (!g.weg[k].includes(t)) g.weg[k] = [...g.weg[k], t]; }
    merke(true); zeichne(); }; });
  qa('form[data-neu]').forEach((f) => { f.onsubmit = (e) => { e.preventDefault(); const k = f.dataset.neu, t = f.querySelector('input').value.trim(); if (!t) return;
    if (!g[k].includes(t)) g[k] = [...g[k], t]; merke(true); zeichne(); el.querySelector(`form[data-neu="${k}"] input`)?.focus(); }; });
  const passe = (t) => { t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; }; // Textfeld wächst mit dem Text
  qa('[data-vtext]').forEach((t) => { passe(t); t.oninput = () => { g.vereinbarungen[+t.dataset.vtext].text = t.value; passe(t); merke(); }; });
  qa('[data-vwer]').forEach((b) => { b.onclick = () => { const v = g.vereinbarungen[+b.dataset.vwer], w = b.dataset.w;
    v.wer = (v.wer || []).includes(w) ? v.wer.filter((x) => x !== w) : [...(v.wer || []), w]; b.setAttribute('aria-pressed', v.wer.includes(w)); merke(); }; });
  qa('[data-vweg]').forEach((b) => { b.onclick = () => { g.vereinbarungen.splice(+b.dataset.vweg, 1); merke(true); zeichne(); }; });
  q('#gdbsauf').onclick = bausteinSheet;
  qa('[data-katauf]').forEach((b) => { b.onclick = () => katalogSheet(b.dataset.katauf); });
  q('#gdvneu').onsubmit = (e) => { e.preventDefault(); const t = e.target.querySelector('input').value.trim(); if (!t) return;
    g.vereinbarungen.push({ text: t, wer: [] }); merke(true); zeichne(); el.querySelector('#gdvneu input')?.focus(); };
  qa('[data-leer]').forEach((b) => { b.onclick = () => { g.sig[b.dataset.leer] = []; merke(true); zeichne(); }; });
  q('#gdkind').onclick = () => { g.kindFeld = !g.kindFeld; if (!g.kindFeld) g.sig.kind = []; merke(true); zeichne(); };
  q('#gdweg')?.addEventListener('click', async () => {
    if (!(await confirmSheet('Entwurf verwerfen?', 'Der Entwurf dieses Elterngesprächs wird gelöscht.', 'Verwerfen'))) return;
    clearTimeout(timer); timer = 0; GS.verwerfe(g); gespeichert = false; g.fertig = true; schliesse(); toast('Entwurf verworfen');
  });
  q('#gdfertig').onclick = async () => {
    const fehlt = [!g.sig.lehrkraft?.length && 'Lehrkraft', !g.sig.eltern?.length && 'Erziehungsberechtigte'].filter(Boolean);
    const text = fehlt.length ? `Es fehlt noch die Unterschrift: ${fehlt.join(' und ')}. Trotzdem abschließen? Danach lässt sich nichts mehr ändern.`
      : 'Danach lässt sich das Gespräch nicht mehr ändern. Es bleibt im Profil unter „Elterngespräch“ gespeichert.';
    if (!(await confirmSheet('Gespräch abschließen?', text, 'Abschließen'))) return;
    clearTimeout(timer); timer = 0;
    g = GS.speichere({ ...g, daten, fertig: true, fertigAm: today(), vereinbarungen: g.vereinbarungen.filter((v) => v.text.trim()) });
    gespeichert = true; zeichne(); done('Gespräch abgeschlossen und gespeichert');
  };
}
