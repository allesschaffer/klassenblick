// Einstieg der Schulbank: Sperre oder App anzeigen, bei jeder Datenänderung neu zeichnen.
import './core/theme.js'; // Hell/Dunkel sofort setzen, schon vor der Sperre
import * as vault from './core/vault.js';
import { renderLock, startAutoLock } from './ui/lock.js';
import { closeAll, doneMoment } from './ui/dom.js';
import * as kb from './kb/klassenblick.js';
import { TESTMODUS, TEST_PW } from './core/testmode.js';
import * as update from './ui/update.js';

const root = document.getElementById('app');
let shown = null;
let pending = false;
let autoTried = false;

// Testphase: ohne Passwortabfrage öffnen. Klappt das nicht (anderes Passwort), einmal normal fragen.
async function autoOpen() {
  autoTried = true;
  try { (await vault.isSetUp()) ? await vault.unlock(TEST_PW) : await vault.setup(TEST_PW); return true; }
  catch { return false; }
}

async function draw() {
  if (!vault.isUnlocked() && TESTMODUS && !autoTried && await autoOpen()) return;
  if (!vault.isUnlocked()) {
    closeAll(); // alle offenen Fenster schließen, auch die, zu denen „zurück“ führen würde
    // Auch Menü und Elterngespräch (liegen direkt im body) müssen weg, sonst stünden Inhalte über der Sperre
    document.querySelectorAll('body > #menu, body > .gd').forEach((el) => el.remove());
    document.body.classList.remove('gd-offen');
    if (shown !== 'lock') { shown = 'lock'; renderLock(root); }
    return;
  }
  shown = 'app';
  kb.render(root);
}

vault.on((reason) => {
  if (reason === 'error') { import('./ui/dom.js').then(({ toast }) => toast('Speichern fehlgeschlagen. Bitte noch einmal versuchen.')); return; }
  if (pending) return;
  pending = true;
  setTimeout(() => { pending = false; draw(); }, 0);
});

if (!window.isSecureContext || !crypto?.subtle) {
  root.innerHTML = '<div class="lock"><form><h1>Unsichere Verbindung</h1><p>klassenblick braucht eine sichere Verbindung (https), um die Daten zu verschlüsseln.</p></form></div>';
} else {
  // Im Testmodus ist die automatische Sperre aus; zum Ausprobieren dort ?ohnesperre&autosperre
  if (!TESTMODUS || new URLSearchParams(location.search).has('autosperre')) startAutoLock();
  update.start().catch(() => {}); // Offline-Speicher und Hinweis auf neue Version
  doneMoment(); // kurzer Start mit dem Schriftzug, darunter wird schon gezeichnet
  draw();
}
