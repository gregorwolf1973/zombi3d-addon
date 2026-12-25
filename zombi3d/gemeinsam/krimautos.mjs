// Kertsch (Level mit schrift: 'ru', gemeinsam/levelkatalog.mjs): Ein Teil der geparkten Zivilautos sind russische Wagen (Modelle: tools/krimautos_bauen.mjs).
// Die Autos behalten Platz und Nummer, nur die Art wechselt – fest aus dem Ort, Server (server/welt.mjs) und Client (client/welt.mjs) rechnen dasselbe.
// Geretsried und Königsdorf rufen das nicht auf. Ohne three.js und DOM, prüfbar in Node (tests/krimautos.test.mjs).
import { FAHRZEUGE } from './fahrzeuge.mjs';
import { BEFAHRBAR } from './autoimwald.mjs';

// Anteil an allen ersetzbaren Autos; der Rest bleibt wie bisher
export const ANTEILE = { wolgabock: 0.016, wolga: 0.04, buchanka: 0.18, lada: 0.4 };
export const ERSETZBAR = new Set(['opel', 'limousine', 'passat', 'golf', 'octavia', 'sprinter']);
export const KRIM_ARTEN = new Set(Object.keys(ANTEILE));
// fahrender Verkehr (server/verkehr.mjs): Lada, Buchanka, selten eine Wolga; das Auto auf Böcken fährt nie
export const KRIM_MISCHUNG = ['lada', 'lada', 'buchanka', 'lada', 'buchanka', 'lada', 'lada', 'buchanka', 'lada', 'wolga'];
const NEBEN_MAX = 25, RAND = 0.3;   // m: das Bockauto steht höchstens so weit neben einer Straße (Rand, Hof) und mindestens so weit neben der Fahrbahn

const streu = (a, salz) => { const s = Math.sin(a.x * 12.9898 + a.z * 78.233 + salz * 37.719) * 43758.5453; return s - Math.floor(s); };

// Abstand des Punkts zum nächsten Fahrbahnrand (negativ = auf der Fahrbahn)
export function fahrbahnAbstand(strassen, x, z) {
  let best = Infinity;
  for (const s of strassen) {
    if (!BEFAHRBAR.has(s.t) || !s.p) continue;
    for (let i = 0; i + 3 < s.p.length; i += 2) {
      const ax = s.p[i], az = s.p[i + 1], dx = s.p[i + 2] - ax, dz = s.p[i + 3] - az, l2 = dx * dx + dz * dz, u = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0;
      best = Math.min(best, Math.hypot(x - ax - dx * u, z - az - dz * u) - (s.b || 3) / 2);
    }
  }
  return best;
}
// steht das Auto der Art `art` an seinem Platz ganz neben der Fahrbahn (Ecken, Seitenmitten, Mitte), aber noch in Straßennähe?
export function amRand(strassen, a, art) {
  const F = FAHRZEUGE[art], ux = Math.sin(a.w), uz = Math.cos(a.w);
  const mitte = fahrbahnAbstand(strassen, a.x, a.z); if (mitte > NEBEN_MAX) return false;
  return [-0.5, 0, 0.5].every(l => [-0.5, 0, 0.5].every(q => fahrbahnAbstand(strassen, a.x + l * F.l * ux + q * F.b * uz, a.z + l * F.l * uz - q * F.b * ux) >= RAND));
}

// autos: Liste wie behaelter.json (wird verändert und zurückgegeben); strassen: Liste aus strassen.json
export function mitKrimAutos(autos, strassen = []) {
  const offen = new Set((autos ?? []).filter(a => !a.sonder && a.nr === undefined && !a.loch && ERSETZBAR.has(a.art)));
  const n = offen.size;
  const vergeben = (art, salz, passt = () => true) => {
    const kand = [...offen].filter(passt).sort((a, b) => streu(a, salz) - streu(b, salz)).slice(0, Math.floor(n * ANTEILE[art]));
    for (const a of kand) { a.art = art; offen.delete(a); }
  };
  const lang = a => FAHRZEUGE[a.art].l;
  // Auto auf Böcken: nur abseits der Fahrbahn; Wolga und Buchanka nur, wo vorher ein etwa gleich großer Wagen stand (Platz)
  vergeben('wolgabock', 1, a => !a.schraeg && lang(a) >= FAHRZEUGE.wolgabock.l - 0.1 && amRand(strassen, a, 'wolgabock'));
  vergeben('wolga', 2, a => lang(a) >= FAHRZEUGE.wolga.l - 0.1);
  vergeben('buchanka', 3, a => lang(a) >= FAHRZEUGE.buchanka.l);
  vergeben('lada', 4);
  return autos;
}
