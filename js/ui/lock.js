// Sperrbildschirm: beim ersten Start Passwort festlegen, danach entsperren.
// Automatische Sperre nach Untätigkeit und wenn die App länger im Hintergrund war.

import * as vault from '../core/vault.js';
import { esc, wordmark } from './dom.js';
import { TESTMODUS, TEST_PW } from '../core/testmode.js';
import { eyesMarkup, animateEyes } from './augen.js';

import { settings } from '../core/model.js';

// Automatisch sperren (Wunsch von Max, 2026-12-07): Vorgabe 2 Minuten ohne Berührung, in den Einstellungen 30 s bis 5 min.
// Gilt auch, wenn die App im Hintergrund war. In den letzten 10 Sekunden zählt statt des Schlosses ein Countdown 10 … 0.
export const SPERR_ZEITEN = [30, 60, 120, 180, 240, 300];
export const SPERR_VORGABE = 120;
export const sperrSek = () => (SPERR_ZEITEN.includes(settings().sperreSek) ? settings().sperreSek : SPERR_VORGABE);
export const sperrText = (sek = sperrSek()) => (sek < 60 ? `${sek} Sekunden` : sek === 60 ? '1 Minute' : `${sek / 60} Minuten`);
const COUNTDOWN = 10;

const BIO_ERR = {
  abgebrochen: 'Abgebrochen. Versuch es noch einmal oder nimm das Passwort.',
  'kein-prf': 'Dieses Gerät kann klassenblick nicht mit Face ID / Touch ID öffnen. Bitte das Passwort nehmen.',
  'bio-wrong': 'Face ID / Touch ID passt nicht mehr zu diesen Daten. Bitte das Passwort nehmen und es in den Einstellungen neu einrichten.',
  'pw-due': 'Heute ist einmal das Passwort dran.'
};

export async function renderLock(root) {
  const first = !(await vault.isSetUp());
  const bio = first ? { on: false } : await vault.bioState();
  const useBio = bio.on && !bio.pwDue;
  root.innerHTML = `<div class="lock"><form autocomplete="off" novalidate>
    <div class="mark">${eyesMarkup()}</div>
    <h1>${wordmark('haken')}<small>${first ? 'Willkommen!' : 'ist gesperrt'}</small></h1>
    <p>${first
      ? 'Lege ein Passwort fest. Damit werden alle Schülerdaten auf diesem Gerät verschlüsselt.'
      : useBio ? 'Entsperre mit Face ID oder Touch ID.'
      : bio.on ? 'Einmal pro Woche fragt klassenblick nach dem Passwort, damit du es nicht vergisst. Danach geht es wieder mit Face ID / Touch ID.'
      : 'Gib dein Passwort ein, um die Daten zu entsperren.'}</p>
    ${useBio ? '<button type="button" class="btn pri bioBtn" id="bio">Mit Face ID / Touch ID entsperren</button><p class="or">oder mit Passwort</p>' : ''}
    <input type="password" id="pw" placeholder="Passwort" aria-label="Passwort" autocomplete="${first ? 'new-password' : 'current-password'}"${useBio ? '' : ' autofocus'}>
    ${first ? '<input type="password" id="pw2" placeholder="Passwort wiederholen" aria-label="Passwort wiederholen" autocomplete="new-password">' : ''}
    <p class="err" id="err" role="alert"></p>
    ${TESTMODUS && !first ? '<button type="button" class="btn ghost" id="test">Testmodus: ohne Passwort öffnen</button>' : ''}
    <button class="btn ${useBio ? '' : 'pri'}" id="go">${first ? 'Passwort festlegen' : 'Entsperren'}</button>
    ${first ? `<p class="hint">Mindestens ${vault.MIN_PASSWORD} Zeichen.
      Das Passwort lässt sich nicht wiederherstellen. Ohne Passwort sind die Daten verloren – nur eine Sicherungskopie hilft dann.</p>` : ''}
  </form></div>`;
  animateEyes(root.querySelector('.lebendig'));
  const form = root.querySelector('form'), err = root.querySelector('#err'), go = root.querySelector('#go');
  if (useBio) {
    const b = root.querySelector('#bio');
    b.focus();
    b.onclick = async () => {
      err.textContent = ''; b.disabled = true;
      try { await vault.unlockBio(); }
      catch (ex) { b.disabled = false; err.textContent = BIO_ERR[ex.message] || 'Das hat nicht geklappt. Bitte das Passwort nehmen.'; }
    };
  } else root.querySelector('#pw').focus();
  // Testmodus: Sperre ausprobieren und mit einem Tipp wieder öffnen
  root.querySelector('#test')?.addEventListener('click', () => vault.unlock(TEST_PW).catch(() => { err.textContent = 'Das hat nicht geklappt. Bitte das Passwort nehmen.'; }));
  form.onsubmit = async (e) => {
    e.preventDefault();
    const pw = root.querySelector('#pw').value;
    err.textContent = '';
    if (first) {
      if (pw.length < vault.MIN_PASSWORD) { err.textContent = `Das Passwort braucht mindestens ${vault.MIN_PASSWORD} Zeichen.`; return; }
      if (pw !== root.querySelector('#pw2').value) { err.textContent = 'Die beiden Passwörter stimmen nicht überein.'; return; }
    }
    go.disabled = true; go.textContent = first ? 'Wird eingerichtet …' : 'Entsperre …';
    try {
      first ? await vault.setup(pw) : await vault.unlock(pw);
      if (TESTMODUS && pw !== TEST_PW) await vault.changePassword(pw, TEST_PW); // ab jetzt öffnet die App von selbst
    }
    catch (ex) {
      go.disabled = false; go.textContent = first ? 'Passwort festlegen' : 'Entsperren';
      err.textContent = ex.message === 'wrong' ? 'Das Passwort stimmt nicht.' : `Das hat nicht geklappt: ${esc(ex.message)}`;
      root.querySelector('#pw').select();
    }
  };
}

// Countdown-Anzeige: im Schloss-Knopf oben rechts. Auf dem iPhone ist das Schloss ausgeblendet (steckt im Menü) –
// dort läuft der Countdown im gelben Menü-Knopf anstelle des Symbols der gewählten Seite (Wunsch von Max, 2026-12-07).
const uhrSvg = (n) => {
  const U = 2 * Math.PI * 15;
  return `<svg class="uhr" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" class="uhr-grund"/><circle cx="18" cy="18" r="15" class="uhr-rest" stroke-dasharray="${U.toFixed(2)}" stroke-dashoffset="${(U * (1 - n / COUNTDOWN)).toFixed(2)}"/></svg><b>${n}</b>`;
};
function zeigeCountdown(n) {
  const lock = document.getElementById('lock');
  if (lock?.offsetParent) {
    if (!lock.classList.contains('zaehlt')) { lock.dataset.schloss = lock.innerHTML; lock.classList.add('zaehlt'); }
    lock.innerHTML = uhrSvg(n);
    lock.setAttribute('aria-label', `Sperrt in ${n} Sekunden – antippen zum Weiterarbeiten`);
    return;
  }
  const cls = document.getElementById('cls');
  if (!cls) return;
  let mini = cls.querySelector('.uhr-mini');
  if (!mini) {
    const ic = cls.querySelector(':scope > .ic');
    mini = document.createElement('i'); // kein span: die Texte im Knopf sind auf dem Handy ausgeblendet
    mini.className = 'uhr-mini';
    if (ic) { mini.dataset.vorher = ic.outerHTML; ic.replaceWith(mini); } else cls.prepend(mini);
    cls.classList.add('zaehlt');
  }
  mini.innerHTML = uhrSvg(n);
  mini.setAttribute('role', 'timer');
  mini.setAttribute('aria-label', `Sperrt in ${n} Sekunden – antippen zum Weiterarbeiten`);
}
function versteckeCountdown() {
  const lock = document.getElementById('lock');
  if (lock?.classList.contains('zaehlt')) {
    lock.classList.remove('zaehlt');
    lock.innerHTML = lock.dataset.schloss || '';
    delete lock.dataset.schloss;
    lock.setAttribute('aria-label', 'Jetzt sperren');
  }
  const mini = document.querySelector('#cls .uhr-mini');
  if (mini) {
    if (mini.dataset.vorher) mini.insertAdjacentHTML('beforebegin', mini.dataset.vorher);
    mini.closest('#cls')?.classList.remove('zaehlt');
    mini.remove();
  }
}

export function startAutoLock() {
  let last = Date.now(), zaehlt = false, abgefangen = 0;
  const touch = (e) => {
    // Tippen während des Countdowns heißt „weiterarbeiten“ – auch auf dem Schloss-Knopf selbst, der dann NICHT sperrt
    if (zaehlt && e?.target?.closest?.('#lock, #cls.zaehlt')) abgefangen = Date.now();
    last = Date.now();
    if (zaehlt) { zaehlt = false; versteckeCountdown(); }
  };
  for (const ev of ['pointerdown', 'keydown', 'scroll', 'wheel']) addEventListener(ev, touch, { passive: true, capture: true });
  addEventListener('click', (e) => {
    if (Date.now() - abgefangen < 1500 && e.target.closest?.('#lock, #cls')) { e.stopPropagation(); e.preventDefault(); abgefangen = 0; }
  }, true);
  const pruefen = () => {
    // Gesperrt: Uhr steht still, nach dem Entsperren beginnt die Zeit neu
    if (!vault.isUnlocked()) { last = Date.now(); if (zaehlt) { zaehlt = false; versteckeCountdown(); } return; }
    const rest = sperrSek() * 1000 - (Date.now() - last);
    if (rest <= 0) { zaehlt = false; versteckeCountdown(); vault.lock(); return; }
    if (rest <= COUNTDOWN * 1000) { zaehlt = true; zeigeCountdown(Math.ceil(rest / 1000)); }
    else if (zaehlt) { zaehlt = false; versteckeCountdown(); }
  };
  setInterval(pruefen, 250);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pruefen(); });
}
