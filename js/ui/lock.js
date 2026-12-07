// Sperrbildschirm: beim ersten Start Passwort festlegen, danach entsperren.
// Automatische Sperre nach Untätigkeit und wenn die App länger im Hintergrund war.

import * as vault from '../core/vault.js';
import { esc, wordmark } from './dom.js';
import { TESTMODUS, TEST_PW } from '../core/testmode.js';
import { eyesMarkup, animateEyes } from './augen.js';

const IDLE_MS = 10 * 60 * 1000;    // 10 Minuten ohne Berührung
const HIDDEN_MS = 2 * 60 * 1000;   // 2 Minuten im Hintergrund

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
    ${first ? `<p class="hint">Mindestens ${vault.MIN_PASSWORD} Zeichen. Am besten ein kurzer Satz, z. B. „Tafel grün Kreide 7“.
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

export function startAutoLock() {
  let last = Date.now(), hiddenAt = 0;
  const touch = () => { last = Date.now(); };
  for (const ev of ['pointerdown', 'keydown', 'scroll']) addEventListener(ev, touch, { passive: true, capture: true });
  setInterval(() => { if (vault.isUnlocked() && Date.now() - last > IDLE_MS) vault.lock(); }, 15000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > HIDDEN_MS && vault.isUnlocked()) vault.lock();
  });
}
