// Lebendige Augen auf dem Sperrbildschirm (Wunsch von Max):
// Die Pupillen schauen immer mal woanders hin, die Lider blinzeln. Reihenfolge und Pausen sind zufällig.

const EYE = [33, 67]; // Mittelpunkte der Augen (Radius 15, Pupille 7). Das Lid ist etwas größer, damit beim Schließen kein Rand übrig bleibt.

let uid = 0; // jede Augen-Grafik braucht eigene Namen für ihre Lid-Masken
export function eyesMarkup() {
  const n = ++uid;
  const eye = (cx, i) => `<clipPath id="lidClip${n}-${i}"><circle cx="${cx}" cy="50" r="16"/></clipPath>
    <circle cx="${cx}" cy="50" r="15" fill="#fff"/>
    <circle class="pup" cx="${cx + 6}" cy="50" r="7" fill="#1b2a41"/>
    <g clip-path="url(#lidClip${n}-${i})"><rect class="lid" x="${cx - 16}" y="34" width="32" height="32"/></g>`;
  return `<svg class="logo logo-augen lebendig" viewBox="18 35 64 30" aria-hidden="true">${EYE.map(eye).join('')}</svg>`;
}

// Blickrichtungen, als Verschiebung von der Grundhaltung (Blick nach rechts) aus
const LOOKS = [[0, 0], [-12, 0], [-11, -4], [-6, -5], [-6, 5], [-2, 3], [-12, 3], [0, -4]];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);

// ruhig = für die Kopfleiste: längere Pausen, kein müder Blick (Wunsch von Max)
export function animateEyes(svg, { ruhig = false } = {}) {
  if (!svg || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const pups = [...svg.querySelectorAll('.pup')], lids = [...svg.querySelectorAll('.lid')];
  let pos = [0, 0];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const alive = () => svg.isConnected;

  const look = (to, ms) => {
    const from = `translate(${pos[0]}px, ${pos[1]}px)`, end = `translate(${to[0]}px, ${to[1]}px)`;
    pos = to;
    return Promise.all(pups.map((p) => p.animate([{ transform: from }, { transform: end }],
      { duration: ms, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' }).finished));
  };
  const blink = (ms = 240) => Promise.all(lids.map((l) => l.animate(
    [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)', offset: 0.45 }, { transform: 'scaleY(1)', offset: 0.55 }, { transform: 'scaleY(0)' }],
    { duration: ms, easing: 'ease-in-out' }).finished));
  const sleepy = () => Promise.all(lids.map((l) => l.animate(
    [{ transform: 'scaleY(0)' }, { transform: 'scaleY(.55)', offset: 0.3 }, { transform: 'scaleY(.55)', offset: 0.7 }, { transform: 'scaleY(0)' }],
    { duration: 1600, easing: 'ease-in-out' }).finished));

  (async () => {
    await wait(ruhig ? rnd(2500, 6000) : rnd(600, 1400));
    while (alive()) {
      const r = Math.random();
      if (r < 0.3) await blink();
      else if (r < 0.4) { await blink(); await wait(120); await blink(); } // doppelt blinzeln
      else if (r < 0.48) { if (!ruhig) await sleepy(); else await blink(); } // Lider sinken halb, wie müde
      else if (r < 0.62) { // umherschauen
        await look(pick(LOOKS.slice(1)), rnd(180, 300)); await wait(rnd(300, 700));
        await look(pick(LOOKS.slice(1)), rnd(180, 300)); await wait(rnd(300, 700));
        await look([0, 0], 260);
      } else { // irgendwohin schauen, kurz bleiben, manchmal zurück
        await look(pick(LOOKS.filter((l) => l !== pos)), rnd(160, 320));
        if (Math.random() < 0.35) { await wait(rnd(600, 1400)); await look([0, 0], 260); }
      }
      await wait(ruhig ? rnd(4000, 11000) : rnd(900, 3200));
    }
  })();
}
