// Darstellung: vorerst immer hell (Wunsch von Max, 2026-12-04: Dunkelmodus erstmal nicht).
// Die dunklen Farben in app.css bleiben ruhend erhalten; sie greifen nur ohne data-theme="light".
const KEY = 'kb-theme';
export function applyTheme() {
  document.documentElement.dataset.theme = 'light';
  try { localStorage.removeItem(KEY); } catch { /* egal */ }
}
applyTheme();
