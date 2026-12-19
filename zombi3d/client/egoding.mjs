// Gegenstände in der eigenen Hand (Ego-Sicht, Gregor 18.12.: „man sieht nie etwas in der Hand“): Granate, Molotow und Rauchgranate beim Werfen, Verband, Medikit
// und Spritze beim Heilen. Die Waffe senkt sich, die Hände holen den Gegenstand ins Bild (dieselben Formen wie am Boden, client/bodendinge.mjs).
// Hier nur der Ablauf: je Zeitpunkt die Lage des Gegenstands vor der Kamera (Kamerakoordinaten, Blick −z) und welche Hand ihn wie greift.
// Gezeichnet und mit den Armen verbunden wird in client/egosicht.mjs. Der Gegenstandsrahmen ist wie bei den Waffen gedreht (Modell +x = nach vorn, +y = Griffachse).

const glatt = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mischen = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// Lage = { pos: [x, y, z] (m), dreh: [x, y, z] (Grad, Reihenfolge YXZ) }
const lage = (pos, dreh) => ({ pos, dreh });
const zwischen = (a, b, t) => lage(mischen(a.pos, b.pos, t), mischen(a.dreh, b.dreh, t));
// Abfolge von Stützpunkten [t (s), Lage]; dazwischen weich überblendet
function folge(punkte, t) {
  if (t <= punkte[0][0]) return punkte[0][1];
  for (let i = 1; i < punkte.length; i++) if (t <= punkte[i][0]) return zwischen(punkte[i - 1][1], punkte[i][1], glatt(punkte[i - 1][0], punkte[i][0], t));
  return punkte.at(-1)[1];
}

// Finger (0 offen … 1 Faust) für einen Gegenstand in der Hand
export const GRIFF_RUND = { daumen: 0.55, daumenQuer: 0.6, zeige: 0.55, mittel: 0.6, ring: 0.65, klein: 0.7 };
export const GRIFF_FLACH = { daumen: 0.3, daumenQuer: 0.5, zeige: 0.35, mittel: 0.4, ring: 0.45, klein: 0.5 };
export const GRIFF_LOCKER = { daumen: 0.2, zeige: 0.25, mittel: 0.3, ring: 0.35, klein: 0.4 };

// Je Gegenstand: wie er im Rahmen liegt (dreh, Grad, um seine Mitte), Größe in der Hand (skala), welche Hand(e) greifen (griff: Versatz der Hand im Gegenstandsrahmen, dreh, Finger)
export const IN_HAND = {
  granate: { skala: 1, dreh: [0, 0, 0], griffe: { L: { pos: [0, -0.01, 0], dreh: [0, 0, 0], finger: GRIFF_RUND } } },
  rauch: { skala: 1, dreh: [0, 0, 0], griffe: { L: { pos: [0, -0.01, 0], dreh: [0, 0, 0], finger: GRIFF_RUND } } },
  molotow: { skala: 1, dreh: [0, 0, 0], griffe: { L: { pos: [0, -0.03, 0], dreh: [0, 0, 0], finger: GRIFF_RUND } } },
  verband: { form: 'verband_hand', skala: 1, dreh: [0, 0, 0], griffe: { L: { pos: [0, 0.01, -0.02], dreh: [0, 0, 0], finger: GRIFF_RUND }, R: { pos: [0, 0.02, 0.07], dreh: [0, 0, 0], finger: GRIFF_FLACH, kreis: 0.02 } } },
  medikit: { skala: 0.75, dreh: [0, 90, 0], griffe: { L: { pos: [0, 0, -0.12], dreh: [0, 0, 0], finger: GRIFF_FLACH }, R: { pos: [0, 0, 0.12], dreh: [0, 0, 0], finger: GRIFF_FLACH } } },
  spritze: { form: 'spritze_hand', skala: 1, dreh: [0, 0, 0],   // Nadel nach unten (Stichgriff)
    griffe: { R: { pos: [0, 0, 0], dreh: [0, 0, 0], finger: GRIFF_RUND } } },
};
export const WURF_DINGE = ['granate', 'molotow', 'rauch'];   // Reihenfolge wie gemeinsam/granaten.mjs GRANATEN_ARTEN

// Lagen beim Werfen (der Gegenstand; die linke Hand hält ihn)
const W_UNTEN = lage([-0.2, -0.5, -0.34], [10, 0, 0]), W_HALTEN = lage([-0.13, -0.12, -0.36], [12, -12, -10]);
const W_AUSHOLEN = lage([-0.2, 0.0, -0.32], [-35, -20, -15]), W_WURF = lage([-0.04, 0.05, -0.62], [45, 5, 0]), W_NACH = lage([-0.06, -0.48, -0.5], [60, 0, 0]);
// Lagen beim Heilen (Gegenstand vor dem Bauch, zur Kamera gekippt)
const H_UNTEN = lage([0, -0.5, -0.4], [40, 0, 0]), H_HALTEN = lage([-0.01, -0.17, -0.4], [30, 0, 0]);
const S_HALTEN = lage([0.07, -0.1, -0.33], [0, 0, 12]), S_STICH = lage([0.1, -0.25, -0.32], [15, 0, 18]);   // Spritze: Nadel nach unten, sticht zum Oberschenkel

export class EgoDing {
  constructor() { this.akt = null; }
  // abwurf: s bis zum Loslassen (Wurfclip der Figur, client/geste.mjs abwurfZeit; 0 = sofort)
  werfen(id, abwurf = 0) { const ab = Math.max(0.32, abwurf); this.akt = { art: 'werfen', id, t: 0, ab, ende: ab + 0.38 }; }
  heilen(id, dauer) { if (!IN_HAND[id]) return; const d = Math.max(0.8, dauer); this.akt = { art: 'heilen', id, t: 0, dauer: d, ende: d }; }
  abbrechen() { const a = this.akt; if (a && a.art === 'heilen' && a.ende > a.t + 0.3) { a.ende = a.t + 0.3; a.abbruch = a.t; } }
  get an() { return !!this.akt; }
  // dt: s → null (nichts in der Hand) oder { id, senken (0..1: Waffe weg), ding: Lage | null (unsichtbar), griffe: { L?, R? } mit Lage-Versatz }
  schritt(dt) {
    const a = this.akt; if (!a) return null;
    a.t += dt; if (a.t >= a.ende) { this.akt = null; return null; }
    const t = a.t, def = IN_HAND[a.id] ?? IN_HAND.granate;
    if (a.art === 'werfen') {
      const ab = a.ab, halten = Math.min(0.15, ab * 0.4);
      const ding = folge([[0, W_UNTEN], [halten, W_HALTEN], [Math.max(halten + 0.05, ab - 0.14), W_AUSHOLEN], [ab, W_WURF], [ab + 0.32, W_NACH]], t);
      return { id: a.id, senken: 0.75 * glatt(0, 0.15, t) * (1 - glatt(ab + 0.05, a.ende, t)), ding, sichtbar: t < ab, griffe: def.griffe };
    }
    // Heilen: hoch, halten (Verband: rechte Hand wickelt), runter; beim Abbruch sofort runter
    const runter = a.abbruch ?? a.dauer - 0.3, hoch = glatt(0, 0.28, t) * (1 - glatt(runter, a.ende, t));
    let ding = zwischen(H_UNTEN, H_HALTEN, hoch);
    if (a.id === 'spritze') ding = zwischen(zwischen(H_UNTEN, S_HALTEN, hoch), S_STICH, glatt(a.dauer * 0.55, a.dauer * 0.75, t) * (1 - glatt(runter, a.ende, t)));
    const griffe = {};
    for (const [S, g] of Object.entries(def.griffe)) {
      if (!g.kreis) { griffe[S] = g; continue; }
      const w = t * Math.PI * 2 * 1.3, r = g.kreis;   // wickeln: kleine Kreise um die Rolle
      griffe[S] = { ...g, pos: [g.pos[0] + r * Math.cos(w), g.pos[1] + r * Math.sin(w), g.pos[2]] };
    }
    return { id: a.id, senken: glatt(0, 0.25, t) * (1 - glatt(runter, a.ende, t)), ding, sichtbar: true, griffe };
  }
}
