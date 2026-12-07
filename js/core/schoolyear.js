// Schuljahr: beginnt am 1. August, endet am 31. Juli.
// Reine Rechenfunktionen ohne Speicherzugriff, damit sie sich leicht testen lassen.

const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());

/** Schuljahr zu einem Datum (Date oder "JJJJ-MM-TT"). id = Startjahr, z. B. "2026" für 2026/27. */
export function schoolYear(date = new Date()) {
  const d = typeof date === 'string' ? new Date(`${date}T12:00:00`) : date;
  const y = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return { id: String(y), label: `${y}/${pad((y + 1) % 100)}`, start: `${y}-08-01`, end: `${y + 1}-07-31` };
}

export const shiftYear = (sy, n) => schoolYear(`${Number(sy.id) + n}-09-01`);

/** Erstes oder zweites Halbjahr. Das zweite Halbjahr beginnt in Hessen am 1. Februar. */
export function halfYear(date = new Date()) {
  const d = typeof date === 'string' ? new Date(`${date}T12:00:00`) : date;
  const m = d.getMonth();
  return m >= 7 || m === 0 ? 1 : 2;
}

/** Jahrgangsstufe einer Klasse im gewünschten Schuljahr. */
export function gradeOf(cls, sy = schoolYear()) {
  const g = cls?.stufen || {};
  if (g[sy.id] != null) return g[sy.id];
  // Noch nicht bestätigt: letzte bekannte Stufe vor diesem Schuljahr
  const known = Object.keys(g).filter((y) => y <= sy.id).sort();
  return known.length ? g[known[known.length - 1]] : null;
}

/** Schuljahreswechsel (Etappe 7, Wunsch von Max): Welche Klassen haben für dieses Schuljahr noch keine Stufe?
 *  Gibt [{ cls, alt, neu }] zurück: alt = letzte bekannte Stufe, neu = alt + 1 (bei Klasse 4: null = Abgänger).
 *  Beispielklasse und archivierte Klassen werden nicht gefragt. */
export function offeneWechsel(classes, sy = schoolYear()) {
  return classes.filter((c) => !c.test && !c.archiviert && c.stufen && c.stufen[sy.id] == null)
    .map((c) => ({ cls: c, alt: gradeOf(c, sy) }))
    .filter((x) => x.alt != null)
    .map((x) => ({ ...x, neu: x.alt < 4 ? x.alt + 1 : null }));
}

/** Anzeigename: "3a" bei kurzem Zusatz, sonst "Giraffenklasse (3)". */
/** Anzeige einer Klasse: Stufe + Kürzel + Klassenname, z. B. „1c Giraffenklasse“, „3a“ oder „Klasse 2“.
 *  Ältere Klassen ohne eigenes Kürzel-Feld: ein Name mit höchstens 2 Zeichen gilt als Kürzel. */
export function classLabel(cls, sy = schoolYear()) {
  if (!cls) return '';
  const g = gradeOf(cls, sy);
  const raw = String(cls.name || '').trim();
  const legacy = cls.kuerzel === undefined;
  const k = legacy ? (raw.length <= 2 ? raw : '') : String(cls.kuerzel || '').trim();
  const name = legacy && raw.length <= 2 ? '' : raw;
  if (!k && !name) return g ? `Klasse ${g}` : 'Klasse';
  return [`${g || ''}${k}`, name].filter(Boolean).join(' ');
}

/** Hat das Kind heute Geburtstag? Am 28.02. werden in Nicht-Schaltjahren auch die 29.02.-Kinder gefeiert. */
export function isBirthday(birth, date = new Date()) {
  if (!birth || !/^\d{4}-\d{2}-\d{2}$/.test(birth)) return false;
  const d = typeof date === 'string' ? new Date(`${date}T12:00:00`) : date;
  const md = `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const b = birth.slice(5);
  if (b === md) return true;
  const leap = new Date(d.getFullYear(), 1, 29).getMonth() === 1;
  return b === '02-29' && md === '02-28' && !leap;
}

export function ageOn(birth, date = new Date()) {
  if (!birth) return null;
  const d = typeof date === 'string' ? new Date(`${date}T12:00:00`) : date;
  const [y, m, dd] = birth.split('-').map(Number);
  let a = d.getFullYear() - y;
  if (d.getMonth() + 1 < m || (d.getMonth() + 1 === m && d.getDate() < dd)) a--;
  return a;
}

/** Geburtstags-Hinweise für einen Schultag (Wunsch von Max):
 *  heute; morgen (Mo–Do); montags die vom Wochenende. Freitags kein Hinweis aufs Wochenende (Wunsch von Max).
 *  Gibt [{ s, when, age }] zurück, when ∈ warSa | warSo | heute | morgen. */
export function birthdayNotes(students, day = iso(new Date())) {
  const d = new Date(`${day}T12:00:00`), w = d.getDay();
  const plus = (n) => { const x = new Date(d); x.setDate(x.getDate() + n); return iso(x); };
  const checks = [];  // zeitlich sortiert: Wochenende davor, heute, danach
  if (w === 1) checks.push(['warSa', plus(-2)], ['warSo', plus(-1)]);
  checks.push(['heute', day]);
  if (w >= 1 && w <= 4) checks.push(['morgen', plus(1)]);
  const out = [];
  for (const [when, date] of checks) {
    for (const s of students) if (isBirthday(s.geburtstag, date)) out.push({ s, when, age: ageOn(s.geburtstag, date) });
  }
  return out;
}
