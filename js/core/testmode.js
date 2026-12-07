// Testphase: Normalerweise ist die echte Sperre an (Wunsch von Max, 2026-12-03).
// Mit ?ohnesperre in der Adresse (nur am Mac, localhost) entfällt sie zum schnellen Ausprobieren:
// Die Daten bleiben verschlüsselt, mit einem festen Testpasswort, das die App selbst einsetzt.

const loc = globalThis.location;
export const TESTMODUS = !!loc
  && ['localhost', '127.0.0.1', '[::1]'].includes(loc.hostname)
  && new URLSearchParams(loc.search).has('ohnesperre');

export const TEST_PW = 'Testpasswort 123';

// Zum Ausprobieren (Wunsch von Max, 2026-12-06): mit ?ohnesperre&datum=2027-08-01 tut die App so, als wäre heute dieser Tag.
// Nur im Testmodus am Mac. Die Uhr läuft ab diesem Tag ganz normal weiter.
const ziel = TESTMODUS && new URLSearchParams(loc.search).get('datum');
if (ziel && /^\d{4}-\d{2}-\d{2}$/.test(ziel)) {
  const Echt = Date, jetzt = Echt.now();
  const versatz = new Echt(`${ziel}T${new Echt().toTimeString().slice(0, 8)}`).getTime() - jetzt;
  class TestDatum extends Echt {
    constructor(...a) { if (a.length) super(...a); else super(Echt.now() + versatz); }
    static now() { return Echt.now() + versatz; }
  }
  globalThis.Date = TestDatum;
}
