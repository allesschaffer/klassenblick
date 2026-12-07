// Der Pförtner: Jeder Bereich der Schulbank bekommt nur die Daten, die er wirklich braucht.
// klassenblick sieht alles. Ampelmännchen, Schüttelbox und Plauderbote sehen z. B. keine
// Eltern-Mails oder Geburtsdaten.

import * as vault from './vault.js';
import * as model from './model.js';
import { absentIds } from './entries.js';
import { today } from './schoolyear.js';

const SCOPES = {
  klassenblick: null, // alles
  ampelmaennchen: ['id', 'vorname', 'nachname', 'photo'],
  schuettelbox: ['id', 'vorname', 'nachname', 'photo'],
  plauderbote: ['id', 'vorname', 'nachname', 'photo'],
  lernstand: ['id', 'vorname', 'nachname', 'photo']
};

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));

export function gate(module) {
  if (!(module in SCOPES)) throw new Error(`Unbekannter Bereich: ${module}`);
  const keys = SCOPES[module];
  const view = (s) => Object.freeze(keys ? pick(s, keys) : { ...s });
  return Object.freeze({
    activeClass: () => { const c = model.activeClass(); return c && Object.freeze({ id: c.id, label: model.classLabel(c) }); },
    classes: () => model.classes().map((c) => Object.freeze({ id: c.id, label: model.classLabel(c) })),
    setActiveClass: model.setActiveClass,
    students: (classId) => model.students(classId).map(view),
    // Wer heute fehlt (in klassenblick eingetragen). Die anderen Bereiche dürfen nur für sich abweichen.
    absentToday: (classId = model.activeClass()?.id) => [...absentIds(classId, today())],
    on: vault.on
  });
}
