// LVL4 Wetrowsk (26.12.): Lage der Raketenstellung am Bunker, gerechnet aus der Terrasse im Hang (<Welt>/hafen.json „terrasse“). Server (server/raketenstellung.mjs) und Client
// (client/stellungsklient.mjs) rechnen gleich. x nach Osten, z nach Süden; an z0 steigt der Hang, davor steht die Bunkerfront, ihr Rücken steckt im Berg (nichts schwebt).
// Eingebaut wird an genau einer Stelle: gemeinsam/hafen.mjs hafenEinbauen (Server- und Client-Welt).

export function stellungPlan(T) {
  const cx = (T.x0 + T.x1) / 2, zf = T.z0 + 0.5, quer = Math.PI / 2;   // zf: Vorderkante des Bunkers; w = 0: Länge in z, w = quer: Länge in x
  const bunker = { x0: cx - 13, x1: cx + 13, z0: zf - 6.5, z1: zf, h: 7 };
  const fluegel = [-1, 1].map(s => ({ s, x: cx + s * 13.4, z0: zf, z1: zf + 6, b: 0.8, h0: 6.4, h1: 2 }));   // Flügelmauern, nach Süden abfallend
  const tore = [-7.5, 7.5].map(d => ({ x: cx + d, b: 5, h: 4.6 }));
  // Startfahrzeuge: rückwärts aus den Toren gefahren, Nase nach Süden, 10,5 m vor der Front
  const vz = zf + 10.5 + 13.1 / 2;
  const fahrzeuge = [...tore.map(t => ({ art: 'iskander', x: t.x, z: vz, w: 0, l: 13.1, b: 3.1, h: 3.3 })), { art: 'kamaz', x: cx + 23, z: zf + 14, w: 0, l: 7.9, b: 2.5, h: 3.2 }];
  const mast = { x: cx + 31, z: zf + 6, w: 0, l: 1.6, b: 1.6, h: 2, hoch: 19 };
  // Deckung am Zugang: Betonsperren, Sandsackwälle, Erdwälle; zwischen allen Teilen bleiben mindestens 2,5 m Gasse (tests/raketenstellung.test.mjs)
  const sp = (art, dx, dz, w, l) => ({ art, x: cx + dx, z: zf + dz, w, l, ...(art === 'beton' ? { b: 0.6, h: 1.1 } : art === 'sack' ? { b: 0.9, h: 1.05 } : { b: 2.4, h: 1.35 }) });
  const sperren = [sp('beton', -30, 43, quer, 6), sp('beton', -13, 43.5, quer, 5), sp('beton', 0, 40, quer, 5), sp('beton', 13, 43.5, quer, 5), sp('beton', 29, 43, quer, 5), sp('beton', -35, 29.5, 0, 4), sp('beton', 34, 29.5, 0, 4),
    sp('sack', -21, 34.5, quer, 3.5), sp('sack', 21, 34.5, quer, 3.5), sp('sack', 0, 29.5, quer, 3.5), sp('wall', -28, 13.5, 0, 8), sp('wall', 32, 20.5, 0, 7)];
  // Ladungsstellen: begehbarer Punkt neben dem Ziel, die Ladung liegt am Boden an dessen Flanke (s: Richtung vom Ziel zum Punkt)
  const stellen = ['Startfahrzeug 1', 'Startfahrzeug 2', 'Leitstand'].map((name, i) => { const f = fahrzeuge[i], s = i === 0 ? 1 : -1, x = f.x + s * (f.b / 2 + 1.05); return { name, x, z: f.z, ladung: { x: x - s * 0.72, z: f.z, w: s * quer } }; });
  return { cx, zf, bunker, fluegel, tore, fahrzeuge, mast, sperren, stellen, terrasse: T };
}
const rechteck = (x0, x1, z0, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
// massive Baukörper (halten Schüsse und Blicke auf wie Hauswände): [{ ring, hoch }]
export const stellungMauern = P => [{ ring: rechteck(P.bunker.x0, P.bunker.x1, P.bunker.z0, P.bunker.z1), hoch: P.bunker.h }, ...P.fluegel.map(f => ({ ring: rechteck(f.x - f.b / 2, f.x + f.b / 2, f.z0, f.z1), hoch: (f.h0 + f.h1) / 2 }))];
// Kästen (Fahrzeuge, Mastfuß, Deckungen) für kollision.festDazu
export const stellungKaesten = P => [...P.fahrzeuge, P.mast, ...P.sperren].map(({ x, z, w, l, b, h }) => ({ x, z, w, l, b, h }));
export function raketenstellungEinbauen(gelaende, kollision, T) {
  const P = stellungPlan(T), boden = gelaende.terrainAn(P.cx, P.zf + 8);
  gelaende.terrasse = T;
  if (kollision.ringeDazu) { const M = stellungMauern(P), k0 = kollision.ringeDazu(M.map(m => m.ring)); M.forEach((m, i) => Object.assign(kollision.polys[k0 + i], { top: boden + m.hoch, ohneEcke: true })); }
  kollision.festDazu(stellungKaesten(P));
}
