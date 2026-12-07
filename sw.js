// Offline-Speicher von klassenblick (Etappe 8, 2026-12-07).
// Legt alle Programmdateien auf dem Gerät ab, damit die App ohne Internet startet.
// Deine Daten liegen NICHT hier, sondern verschlüsselt in der Datenbank der App.
// Neue Version: Die Liste unten schreibt `node tools/sw-liste.mjs` neu (mit Prüfsumme).
// Dann merkt das Gerät die Änderung, lädt still nach und die App zeigt „Neue Version – jetzt laden“.
// Gewechselt wird erst, wenn du auf den Knopf tippst (Wunsch von Max).

// <liste>
const VERSION = 'c03a303c73f0';
const DATEIEN = [
  'css/app.css',
  'fonts/barlow-condensed-700.woff2',
  'icons/app-symbol.svg',
  'icons/apple-touch-icon.png',
  'icons/favicon-64.png',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'index.html',
  'js/core/biometrie.js',
  'js/core/crypto.js',
  'js/core/db.js',
  'js/core/entries.js',
  'js/core/ferien-daten.js',
  'js/core/ferien.js',
  'js/core/gate.js',
  'js/core/gespraech.js',
  'js/core/grades.js',
  'js/core/hinweise.js',
  'js/core/klassendatei.js',
  'js/core/lists.js',
  'js/core/model.js',
  'js/core/pdf.js',
  'js/core/schoolyear.js',
  'js/core/sicherung.js',
  'js/core/testmode.js',
  'js/core/theme.js',
  'js/core/vault.js',
  'js/core/verlauf.js',
  'js/kb/gespraech.js',
  'js/kb/hinweise.js',
  'js/kb/klassenblick.js',
  'js/kb/listen.js',
  'js/kb/noten.js',
  'js/kb/rueckmeldung.js',
  'js/kb/tag.js',
  'js/kb/testdata.js',
  'js/kb/verlauf.js',
  'js/main.js',
  'js/ui/augen.js',
  'js/ui/dom.js',
  'js/ui/lock.js',
  'js/ui/update.js',
  'klassenblick.webmanifest'
];
// </liste>

const CACHE = `klassenblick-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('klassenblick-') && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => { if (e.data === 'jetzt-wechseln') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    // Seitenaufrufe (auch mit ?… in der Adresse) bekommen immer die gespeicherte Startseite
    const treffer = req.mode === 'navigate'
      ? await c.match('index.html')
      : await c.match(req, { ignoreSearch: true });
    return treffer || fetch(req);
  })());
});
