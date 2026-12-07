// Kleine Helfer für die Oberfläche: Escapen, Blätter (Dialoge), Kurzmeldungen mit Rückgängig, Fotos.

export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ICONS = {
  neu: '<path d="M21 12a9 9 0 1 1-2.64-6.36L21 8"/><path d="M21 3v5h-5"/>', // Pfeil im Kreis: neue Version laden
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  tools: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>', // Werkzeugschlüssel für „Tools“
  gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  // Bereichs-Symbole aus dem ursprünglichen Klassenblick (Noten neu im gleichen Stil)
  klasse: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  noten: '<circle cx="12" cy="9" r="6"/><path d="M8.5 13.9 7 22l5-2.5 5 2.5-1.5-8.1"/><path d="M10.5 7.5 12 6.5v5"/>',
  listen: '<rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2.5" width="6" height="3.5" rx="1"/><path d="m9 13 2 2 4-4"/>', // Klemmbrett (Wunsch von Max)
  kind: '<circle cx="12" cy="8" r="4"/><path d="M5 21c0-4 3-6 7-6s7 2 7 6"/>',
  lernende: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4a4 4 0 0 1 0 8M22 21c0-3-1.5-5-4-5.6"/>',
  export: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15l3 3 3-3"/>',
  dateiRaus: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15l3 3 3-3"/>', // Klasse exportieren: Pfeil nach unten = als Datei speichern (Max, 2026-12-07)
  dateiRein: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 18v-6M9 15l3-3 3 3"/>', // Klasse importieren: Pfeil nach oben = Datei hochladen
  swap: '<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',
  // Einträge zum Tag (Symbole aus dem ursprünglichen Klassenblick)
  abs: '<path d="M8 2v4M16 2v4"/><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M9.5 13.5l5 5M14.5 13.5l-5 5"/>',
  ha: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20v3H6.5"/><path d="M9 7h7M9 11h5"/>',
  mat: '<path d="M17 3l4 4L8 20H4v-4z"/><path d="M14 6l4 4"/>',
  beh: '<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12z"/><path d="M12 8v4M12 15.5v.01"/>',
  uhr: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  achtung: '<path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17v.01"/>',
  hin: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.01"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  // Details öffnen (Wunsch von Max): Karteikarte mit Zeilen und Pfeil nach rechts
  details: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 9h5M7 12.5h3M7 16h5M15 9.5l2.5 2.5-2.5 2.5"/>',
  speichern: '<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18"/>',
  kontrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>',
  schild: '<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
  hinweise: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  stern: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  hinweise: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  stern: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  // Profil-Reiter (Wunsch von Max): Verlauf = Uhr mit Rückwärtspfeil, Elterngespräch = zwei Sprechblasen
  verlauf: '<path d="M3 12a9 9 0 1 0 2.6-6.4L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3.5 2"/>',
  vereinbarung: '<path d="m11 17 2 2a1 1 0 1 0 3-3"/><path d="m14 14 2.5 2.5a1 1 0 1 0 3-3l-3.88-3.88a3 3 0 0 0-4.24 0l-.88.88a1 1 0 1 1-3-3l2.81-2.81a5.79 5.79 0 0 1 7.06-.87l.47.28a2 2 0 0 0 1.42.25L21 4"/><path d="m21 3 1 11h-2"/><path d="M3 3 2 14l6.5 6.5a1 1 0 1 0 3-3"/><path d="M3 4h8"/>', // Handschlag für „Gemeinsame Vereinbarungen“ (Wunsch von Max)
  unterschrift: '<path d="m21 17-2.156-1.868A.5.5 0 0 0 18 15.5v.5a1 1 0 0 1-1 1h-2a1 1 0 0 1-1-1c0-2.545-3.991-3.97-8.5-4a1 1 0 0 0 0 5c4.153 0 4.745-11.295 5.708-13.5a2.5 2.5 0 1 1 3.31 3.284"/><path d="M3 21h18"/>', // Schwung auf einer Linie für „Unterschriften“ (Wunsch von Max)
  notizblock: '<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/>', // Notizblock mit Stift für „Notizen zum Gespräch“ (Wunsch von Max)
  auge: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>', // Auge für „Auf einen Blick“
  stapel: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>', // Stapel für „Weitere Einträge“ (Wunsch von Max)
  keimling: '<path d="M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3"/><path d="M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4"/><path d="M5 21h14"/>', // Keimling für „Entwicklungsfelder“ (Wunsch von Max)
  gespraech: '<path d="M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z"/><path d="M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'
};
// Jedes Datumsfeld öffnet beim Antippen sofort den Kalender (Wunsch von Max) – einmal für die ganze App
if (typeof document !== 'undefined') document.addEventListener('click', (e) => {
  const t = e.target;
  if (t instanceof HTMLInputElement && t.type === 'date' && !t.disabled && !t.readOnly) { try { t.showPicker(); } catch { /* ältere Browser: normales Feld */ } }
});

export const icon = (k) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg>`;

// Schriftzug „klassenblick“ (Barlow Condensed): i ohne Punkt (ı), darüber ein gelbes Kästchen.
// "kaestchen" = leicht schräges Kästchen, fest im Kopf der App (Wahl von Max, 2026-12-03).
// "haken" = Kästchen mit Haken (Entwurf 4a), aufbewahrt für eine andere Stelle.
const DOTS = {
  kaestchen: '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="2.5" fill="#ffc93c" transform="rotate(8 12 12)"/></svg>',
  haken: '<svg viewBox="0 0 24 24"><g transform="rotate(8 12 12)"><rect x="1" y="1" width="22" height="22" rx="3" fill="#ffc93c"/><path d="M6.5 12.5l3.6 3.6 7.4-8.2" fill="none" stroke="#1b2a41" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>'
};
export function wordmark(art = "kaestchen") {
  const v = DOTS[art] ? art : "kaestchen";
  return `<span class="wm wm-${v}" role="img" aria-label="klassenblick"><span aria-hidden="true">klassenbl<span class="wm-i">ı<span class="wm-dot">${DOTS[v]}</span></span>ck</span></span>`;
}

// „Erledigt“-Moment und Start (Animation A, Wahl von Max): Das App-Symbol ploppt auf, schaut dich direkt an,
// lacht mit den Augen (Wangen schieben sich hoch), hüpft kurz vor Freude und fliegt dann schrumpfend auf das i. Dort wird es zum schrägen Kästchen, der Haken zeichnet sich.
// text: optionale Zeile darunter (z. B. „Gesprächsbogen abgelegt“). Gibt ein Promise zurück, das nach dem Ausblenden erfüllt ist.
export function doneMoment(text = '', hold = 500) {
  const el = document.createElement('div');
  el.className = 'moment';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="m-in">${wordmark('haken')}${text ? `<p>${esc(text)}</p>` : ''}</div>
    <div class="m-tile" aria-hidden="true"><svg viewBox="0 0 100 100"><g class="m-eyes"><circle cx="33" cy="50" r="15" fill="#fff"/><circle cx="67" cy="50" r="15" fill="#fff"/></g><g class="m-pupils"><circle cx="39" cy="50" r="7" fill="#1b2a41"/><circle cx="73" cy="50" r="7" fill="#1b2a41"/></g>
      <g class="m-lids"><clipPath id="mLid0"><circle cx="33" cy="50" r="16"/></clipPath><clipPath id="mLid1"><circle cx="67" cy="50" r="16"/></clipPath>
        <g clip-path="url(#mLid0)"><circle class="m-lid" cx="33" cy="86" r="22" fill="#ffc93c"/></g>
        <g clip-path="url(#mLid1)"><circle class="m-lid" cx="67" cy="86" r="22" fill="#ffc93c"/></g></g></svg></div>`;
  document.body.append(el);
  const q = (s) => el.querySelector(s);
  const finish = (done) => { el.classList.add('out'); setTimeout(() => { el.remove(); done(); }, 350); };
  return new Promise((done) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !el.animate) { el.classList.add('still'); setTimeout(() => finish(done), 1200); return; }
    const fontReady = Promise.race([document.fonts.load('700 1em "Barlow Condensed"'), new Promise((r) => setTimeout(r, 400))]);
    fontReady.then(() => requestAnimationFrame(() => {
      const tile = q('.m-tile'), eyes = q('.m-eyes'), pupils = q('.m-pupils'), inner = q('.m-in'), dot = q('.wm-dot'), tick = dot.querySelector('path');
      const t = tile.getBoundingClientRect(), p = dot.getBoundingClientRect();
      const dx = p.left + p.width / 2 - (t.left + t.width / 2), dy = p.top + p.height / 2 - (t.top + t.height / 2), k = p.width / t.width;
      const go = (node, frames, o) => node.animate(frames, { fill: 'both', easing: 'cubic-bezier(.3,.7,.2,1)', ...o });
      tick.style.strokeDasharray = 20;
      go(inner, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 500, delay: 1350 });
      go(dot, [{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: 2080 });
      go(tick, [{ strokeDashoffset: 20 }, { strokeDashoffset: 0 }], { duration: 320, delay: 2160, easing: 'ease-out' });
      go(tile, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.06)', offset: 0.7 }, { opacity: 1, transform: 'scale(1)' }], { duration: 420 });
      // Blick in die Mitte: Du wirst angeschaut. Dann lacht das Gesicht: Die Wangen schieben sich von unten hoch,
      // die Augen werden zu fröhlichen Bögen, und die Kachel hüpft kurz (Wunsch von Max).
      go(pupils, [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }], { duration: 260, delay: 480 });
      el.querySelectorAll('.m-lid').forEach((l) => go(l, [{ transform: 'translateY(8px)' }, { transform: 'translateY(-14px)' }], { duration: 220, delay: 840, easing: 'cubic-bezier(.3,1.4,.5,1)' }));
      go(tile, [{ translate: '-50% -50%' }, { translate: '-50% calc(-50% - 10px)', offset: 0.45 }, { translate: '-50% -50%' }], { duration: 360, delay: 860, fill: 'none', easing: 'ease-in-out' });
      go(tile, [{ transform: 'translate(0,0) scale(1) rotate(0)', borderRadius: '22.5%', boxShadow: '0 14px 40px #0006' },
        { transform: `translate(${dx}px,${dy}px) scale(${k}) rotate(8deg)`, borderRadius: '14%', boxShadow: '0 0 0 #0000' }], { duration: 620, delay: 1480, easing: 'cubic-bezier(.6,0,.2,1)', fill: 'forwards' });
      go(eyes, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: 1500, fill: 'forwards' });
      go(pupils, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: 1500, fill: 'forwards' });
      go(q('.m-lids'), [{ opacity: 1 }, { opacity: 0 }], { duration: 220, delay: 1500, fill: 'forwards' });
      go(tile, [{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: 2100, fill: 'forwards' });
      setTimeout(() => finish(done), 2480 + hold);
    }));
  });
}

// Logo: die zwei Augen aus dem App-Symbol (Wahl von Max, 2026-12-03).
// 'augen' = nur die Augen (fest in der App), 'kachel' = gelbe Kachel wie auf dem Homescreen.
// Die Augen sind 0,8 × so hoch wie die Schriftgröße (etwas höher als l, k, b) und stehen auf der Grundlinie.
const EYES = '<circle cx="33" cy="50" r="15" fill="#fff"/><circle cx="67" cy="50" r="15" fill="#fff"/><circle cx="39" cy="50" r="7" fill="#1b2a41"/><circle cx="73" cy="50" r="7" fill="#1b2a41"/>';
const LOGOS = {
  augen: `<svg class="logo logo-augen" viewBox="18 35 64 30" aria-hidden="true">${EYES}</svg>`,
  kachel: `<svg class="logo logo-kachel" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" rx="22.5" fill="#ffc93c"/>${EYES}</svg>`
};
export const logo = (v = 'augen') => LOGOS[v] || LOGOS.augen;

const HUES = ['#3b6fe0', '#e5484d', '#c27800', '#8e4ec6', '#0f8f80', '#c2347f', '#0d6fbf', '#b4440c'];
const hue = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return HUES[h % HUES.length]; };
const okImg = (v) => typeof v === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v);

export function avatar(s, cls = '') {
  if (okImg(s?.photo)) return `<img class="av ${cls}" alt="" src="${s.photo}">`;
  const ini = `${(s?.vorname || '?')[0]}${(s?.nachname || '')[0] || ''}`.toUpperCase();
  return `<span class="av ${cls}" style="background:${hue(s?.id || ini)}" aria-hidden="true">${esc(ini)}</span>`;
}

// ---------- Blatt ----------
let ovEl = null, lastFocus = null;
// Unterseiten (Wunsch von Max): Ist ein Rückweg gesetzt, bekommt das nächste Blatt oben links einen Zurück-Pfeil.
// Speichern/Fertig (closeSheet) führt dorthin zurück, das X (closeAll) schließt alles.
let zurueckZu = null;
export function setZurueck(fn) { zurueckZu = fn; }
function entfernen() {
  if (!ovEl) return;
  const fn = ovEl._onClose;
  ovEl.remove(); ovEl = null;
  lastFocus?.focus?.();
  fn?.();
}
export function openSheet(html, { onClose, ohneZurueck } = {}) {
  entfernen();
  lastFocus = document.activeElement;
  ovEl = document.createElement('div');
  ovEl.className = 'ov';
  ovEl.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  document.body.append(ovEl);
  const sheet = ovEl.firstElementChild;
  ovEl.addEventListener('click', (e) => { if (e.target === ovEl) closeAll(); });
  sheet.querySelectorAll('.x').forEach((b) => b.addEventListener('click', closeAll));
  const kopf = sheet.querySelector('.sh');
  if (zurueckZu && kopf && !ohneZurueck) {
    const f = zurueckZu, b = document.createElement('button');
    b.type = 'button'; b.className = 'iconBtn soft zur'; b.setAttribute('aria-label', 'Zurück'); b.innerHTML = icon('left');
    b.onclick = () => { zurueckZu = null; entfernen(); f(); };
    kopf.prepend(b);
  }
  ovEl._onClose = onClose;
  (sheet.querySelector('[autofocus]') || sheet.querySelector('.x') || sheet).focus?.();
  return sheet;
}
export function closeSheet() {
  if (ovEl && zurueckZu) { const f = zurueckZu; zurueckZu = null; entfernen(); f(); return; }
  entfernen();
}
export function closeAll() { zurueckZu = null; entfernen(); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });

export function confirmSheet(title, text, yes = 'Löschen') {
  return new Promise((resolve) => {
    let done = false;
    const sh = openSheet(`<div class="sh"><h3>${esc(title)}</h3></div>${text ? `<p>${esc(text)}</p>` : ''}
      <div class="row end"><button class="btn" data-a="no">Abbrechen</button><button class="btn pri" data-a="yes">${esc(yes)}</button></div>`,
      { onClose: () => { if (!done) resolve(false); }, ohneZurueck: true });
    sh.addEventListener('click', (e) => {
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (!a) return;
      done = true; closeSheet(); resolve(a === 'yes');
    });
  });
}

// ---------- Kurzmeldung ----------
let toastEl = null, toastT = 0;
const DONE_ICON = '<svg class="okbox" viewBox="0 0 24 24" aria-hidden="true"><rect class="b" x="2" y="2" width="20" height="20" rx="4"/><path class="h" d="M7 12.5l3.4 3.4L17.2 8.6"/></svg>';
// Erfolgs-Banner: schräges gelbes Kästchen dreht sich herein, der Haken zeichnet sich, daneben der Text.
export const done = (msg) => toast(msg, null, true);


export function toast(msg, undo, ok = false) {
  toastEl?.remove(); clearTimeout(toastT);
  toastEl = document.createElement('div');
  toastEl.className = `toast${ok ? ' ok' : ''}`; toastEl.setAttribute('role', 'status'); // immer unten mittig (Wahl von Max)
  toastEl.innerHTML = `${ok ? DONE_ICON : ''}<span>${esc(msg)}</span>${undo ? '<button type="button">Rückgängig</button>' : ''}`;
  if (undo) toastEl.querySelector('button').onclick = () => { undo(); toastEl?.remove(); toastEl = null; };
  document.body.append(toastEl);
  toastT = setTimeout(() => { toastEl?.remove(); toastEl = null; }, undo ? 7000 : 3000);
}

// ---------- Foto verkleinern (quadratisch, 320 px, JPEG) ----------
export function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const z = 320, c = document.createElement('canvas');
      c.width = c.height = z;
      const k = Math.min(im.width, im.height);
      c.getContext('2d').drawImage(im, (im.width - k) / 2, (im.height - k) / 2, k, k, 0, 0, z, z);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    im.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Bild nicht lesbar')); };
    im.src = url;
  });
}
