// Ferien und Feiertage (Wunsch von Max, 2026-12-04): Die Lehrkraft wählt ihr Bundesland, klassenblick kennt dann
// die schulfreien Tage. Die Termine liegen fest in der App (ferien-daten.js, erneuert mit tools/ferien-laden.mjs) –
// die App selbst fragt dafür nie im Internet nach.
import { LAENDER, FERIEN, FEIERTAGE, BIS } from './ferien-daten.js';
import { settings, saveSettings } from './model.js';

export { LAENDER, BIS };
export const VORGABE = 'HE';

/** Gewähltes Bundesland (Kürzel wie 'HE'); Vorgabe Hessen. */
export function land() {
  try { const k = settings().bundesland; return LAENDER[k] ? k : VORGABE; } catch { return VORGABE; }
}
export const setLand = (k) => saveSettings({ bundesland: k });

const wochentag = (d) => new Date(`${d}T12:00:00`).getDay();
const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
export const plus = (d, n) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return iso(x); };

/** Warum ist d schulfrei? → { art: 'we' | 'ferien' | 'feiertag', name } oder null (Schultag). */
export function frei(d, k = land()) {
  const w = wochentag(d);
  if (w === 0 || w === 6) return { art: 'we', name: 'Wochenende' };
  const ft = (FEIERTAGE[k] || []).find((x) => x[0] === d);
  if (ft) return { art: 'feiertag', name: ft[1] };
  const f = (FERIEN[k] || []).find((x) => x[0] <= d && d <= x[1]);
  if (f) return { art: 'ferien', name: f[2], von: f[0], bis: f[1] };
  return null;
}
export const schultag = (d, k = land()) => !frei(d, k);

/** Nächster (dir = 1) bzw. vorheriger (dir = -1) Schultag. dir = 0: d selbst oder der Schultag davor. */
export function schultagVon(d, dir = 0, k = land()) {
  const step = dir || -1;
  let x = dir ? plus(d, dir) : d;
  for (let i = 0; i < 400 && !schultag(x, k); i++) x = plus(x, step);
  return x;
}
/** n Schultage vor d (für „in den letzten w Wochen“: Ferien zählen nicht mit). */
export function schultageZurueck(d, n, k = land()) {
  let x = d;
  for (let i = 0; i < n; i++) x = schultagVon(x, -1, k);
  return x;
}
