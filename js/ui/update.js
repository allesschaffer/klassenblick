// Offline-Speicher anmelden und bei neuer Version einen Hinweis zeigen (Etappe 8, 2026-12-07).
// Wunsch von Max: nicht automatisch wechseln, sondern „Neue Version – jetzt laden“ mit Knopf.
// Am Mac (localhost) bleibt der Offline-Speicher aus, damit das automatische Neuladen beim Entwickeln klappt.
// Zum Ausprobieren dort: ?sw an die Adresse hängen.
// Gestaltung (Wahl von Max, 2026-12-07, Variante 1): dunkle Pille mit gelbem Pfeil-Symbol, gelber Knopf.
import { icon } from './dom.js';

const lokal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const an = 'serviceWorker' in navigator && (!lokal || new URLSearchParams(location.search).has('sw'));

function hinweis(reg) {
  if (document.querySelector('.update')) return;
  const el = document.createElement('div');
  el.className = 'update';
  el.setAttribute('role', 'status');
  el.innerHTML = `<span class="upd-ic">${icon('neu')}</span><span class="upd-t">Neue Version ist da</span><button type="button">Jetzt laden</button>`;
  el.querySelector('button').onclick = () => {
    el.querySelector('button').disabled = true;
    reg.waiting?.postMessage('jetzt-wechseln');
  };
  document.body.append(el);
}

export async function start() {
  if (!an) {
    // Falls hier früher einmal mit ?sw getestet wurde: wieder abmelden
    if (lokal && 'serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) r.unregister();
    return;
  }
  const hatteSteuerung = !!navigator.serviceWorker.controller;
  let neuGeladen = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Nur nach einem bewusst angenommenen Update neu laden, nicht beim allerersten Einrichten
    if (!hatteSteuerung || neuGeladen) return;
    neuGeladen = true;
    location.reload();
  });
  const reg = await navigator.serviceWorker.register('sw.js');
  const pruefen = () => {
    if (reg.waiting && navigator.serviceWorker.controller) hinweis(reg);
  };
  pruefen();
  reg.addEventListener('updatefound', () => {
    const neu = reg.installing;
    neu?.addEventListener('statechange', () => { if (neu.state === 'installed') pruefen(); });
  });
  // Auf dem iPad bleibt die App oft tagelang offen: beim Zurückkehren nach Updates sehen
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
}
