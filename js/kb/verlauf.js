// Verlauf je Kind im Profil (Wunsch von Max): Zahlen fürs Schuljahr oben, darunter alles der Reihe nach, neueste oben.
// Antippen einer Zahl zeigt nur diese Art. Aufpass- und Lobmails lassen sich öffnen (Text, wie er rausging).

import * as V from '../core/verlauf.js';
import { today, schoolYear } from '../core/schoolyear.js';
import { esc, icon, openSheet, setZurueck, done, toast } from '../ui/dom.js';
import { copy } from './tag.js';

const FARBE = { abs: 'var(--rot)', ha: 'var(--blau)', mat: 'var(--orange)', beh: 'var(--lila)', hin: 'var(--tuerkis)',
  aufpass: '#c2410c', lob: 'var(--gruen)', abgabe: 'var(--tinte)', blick: 'var(--grau)' };
const ICON = { abs: 'abs', ha: 'ha', mat: 'mat', beh: 'beh', hin: 'hin', aufpass: 'hinweise', lob: 'stern', abgabe: 'listen', blick: 'abs' };
const ART = { ha: 'Hausaufgaben', mat: 'Material', beh: 'Verhalten', ges: 'Insgesamt', abs: 'Fehltage', lob: 'Lob' };
const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const teile = (d) => d.split('-').map(Number);
const kurz = (d) => { const [, m, t] = teile(d); return `${t}.${m}.`; };
const mitTag = (d) => { const [y, m, t] = teile(d); return `${WT[new Date(y, m - 1, t).getDay()]} ${t}.${m}.`; };

let zustand = { sid: '', sy: '', filter: '' };
let liste = [];

function zeile(it, i) {
  let titel = '', mehr = '', marke = '';
  switch (it.art) {
    case 'abs': titel = it.n > 1 ? `${it.n} Tage gefehlt` : 'Gefehlt'; mehr = it.n > 1 ? `${mitTag(it.von)} bis ${mitTag(it.bis)}` : ''; break;
    case 'ha': titel = 'Hausaufgaben vergessen'; mehr = it.txt; break;
    case 'mat': titel = 'Material vergessen'; mehr = it.txt; break;
    case 'beh': titel = 'Verhalten'; mehr = it.txt; break;
    case 'hin': titel = 'Hinweis an die Eltern'; mehr = it.txt; break;
    case 'aufpass': titel = it.mail ? 'Aufpassmail' : 'Aufpassen, ohne Mail erledigt'; mehr = it.arten.filter((k) => ART[k]).map((k) => ART[k]).join(', '); break;
    case 'lob': titel = it.mail ? 'Lobmail' : 'Lob, ohne Mail erledigt'; break;
    case 'blick': titel = 'Häufige Fehltage zur Kenntnis genommen'; break;
    case 'abgabe':
      titel = { offen: 'Fehlt noch', spaet: 'Fehlt noch', nicht: 'Nicht abgegeben', nach: 'Zu spät abgegeben' }[it.st] + `: ${it.titel}`;
      mehr = it.st === 'nach' ? `Frist ${kurz(it.due)}, abgegeben ${kurz(it.am)}` : it.due ? `${it.st === 'offen' ? 'Frist bis' : 'Frist war'} ${kurz(it.due)}` : '';
      break;
  }
  if ((it.art === 'beh' || it.art === 'hin' || it.art === 'ha' || it.art === 'mat') && it.sent) marke = `<small class="vmarke">${icon('mail')}Tagesmail</small>`;
  const auf = (it.art === 'aufpass' || it.art === 'lob') && it.mail;
  const inhalt = `<span class="vdot" style="--c:${FARBE[it.art]}">${icon(ICON[it.art])}</span>
    <span class="vtx"><b>${esc(titel)}</b>${mehr ? `<span>${esc(mehr)}</span>` : ''}${marke}</span>
    <span class="vwann">${it.art === 'abgabe' && it.st === 'offen' ? 'offen' : esc(mitTag(it.d))}</span>${auf ? `<span class="vauf" aria-hidden="true">${icon('right')}</span>` : ''}`;
  return `<li>${auf ? `<button type="button" data-vmail="${i}">${inhalt}</button>` : `<div>${inhalt}</div>`}</li>`;
}

/** Inhalt des Verlaufs (ohne Rahmen). */
export function html(s, kids) {
  const heute = today(), jetzt = schoolYear(heute), vor = V.vorjahr(s, kids, heute);
  if (zustand.sid !== s.id) zustand = { sid: s.id, sy: jetzt.id, filter: '' };
  const sy = vor && zustand.sy === vor.id ? vor : jetzt;
  const { zahlen, items } = V.fuer(s, kids, sy, heute);
  const f = zustand.filter;
  // Zahl antippen = nur diese Art, nochmal antippen = wieder alles (ohne Hinweiszeile, Wunsch von Max); bei Aufpass- und Lobmails nur die mit Mail (wie gezählt)
  liste = items.filter((it) => !f || (it.art === f && (!['aufpass', 'lob'].includes(f) || it.mail)));
  // Schuljahr immer im Umschalter (Wunsch von Max): gibt es nur eins, steht es allein darin
  const umschalter = `<div class="vjahr" role="group" aria-label="Schuljahr">${(vor ? [jetzt, vor] : [jetzt]).map((y) =>
    `<button type="button" data-vsy="${y.id}" aria-pressed="${y.id === sy.id}">${vor ? '' : 'Schuljahr '}${y.label}</button>`).join('')}</div>`;
  let monat = '', out = '';
  liste.forEach((it, i) => {
    const [y, m] = teile(it.d), mk = `${y}-${m}`;
    if (mk !== monat) { if (monat) out += '</ul>'; monat = mk; out += `<h4 class="vmon">${MON[m - 1]} ${y}</h4><ul class="vliste">`; }
    out += zeile(it, i);
  });
  if (monat) out += '</ul>';
  const leer = f ? 'Davon gibt es in diesem Schuljahr nichts.' : 'In diesem Schuljahr gibt es noch keine Einträge.';
  return `${umschalter}
    <div class="vzahlen">${V.ZAHLEN.map(([k, l]) => `<button type="button" class="vz${zahlen[k] ? '' : ' null'}" data-vf="${k}" aria-pressed="${f === k}" style="--c:${FARBE[k]}">
      <span class="vz-n">${zahlen[k]}</span><span class="vz-l">${icon(ICON[k])}${esc(l)}</span></button>`).join('')}</div>
    ${out || `<div class="empty"><p>${leer}</p></div>`}`;
}

/** Knöpfe im Verlauf verbinden. neu() zeichnet den Verlauf neu, zurueck() öffnet das Profil wieder (für den Zurück-Pfeil). */
export function bind(box, s, neu, zurueck) {
  box.querySelectorAll('[data-vsy]').forEach((b) => { b.onclick = () => { zustand.sy = b.dataset.vsy; zustand.filter = ''; neu(); }; });
  box.querySelectorAll('[data-vf]').forEach((b) => { b.onclick = () => { zustand.filter = zustand.filter === b.dataset.vf ? '' : b.dataset.vf; neu(); }; });
  box.querySelectorAll('[data-vmail]').forEach((b) => { b.onclick = () => { setZurueck(zurueck); mailAnsehen(liste[+b.dataset.vmail], s); }; });
}

function mailAnsehen(it, s) {
  const x = it.x;
  const wann = new Date(it.ts).toLocaleString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const sh = openSheet(`<div class="sh"><div><h3>${it.art === 'lob' ? 'Lobmail' : 'Aufpassmail'}</h3><p class="sub">${esc(s.vorname)} ${esc(s.nachname || '')} · ${esc(wann)} Uhr</p></div><button class="x" aria-label="Schließen">×</button></div>
    ${x.text ? `<p class="to">${x.an?.length ? `An: ${esc(x.an.join(', '))}` : 'Text kopiert (keine Adresse hinterlegt)'}</p>
      <p class="sub small">Betreff: ${esc(x.betreff || '')}</p><div class="hmailtext">${esc(x.text)}</div>
      <div class="rem"><button class="btn" id="vcopy">${icon('copy')}Text kopieren</button></div>`
    : '<p class="sub">Mit Mail erledigt. Den Text hat klassenblick damals noch nicht aufbewahrt.</p>'}
    <p class="hnote">Die Mail wird ein Jahr nach Ende des Schuljahres gelöscht.</p>`);
  sh.querySelector('#vcopy')?.addEventListener('click', async () => { if (await copy(x.text)) done('Text kopiert'); else toast('Kopieren hat nicht geklappt'); });
}
