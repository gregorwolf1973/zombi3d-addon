// Versorgungskisten und Palettenstapel (0.65.0, Server UND Client): Maße, Lage und Hindernisse. Die Kisten sind die Behälter der Art `kiste`
// (client/welt/behaelter.json); ob eine auf einer Palette steht (p) und was daneben liegt (paletten) legt tools/kisten_stellen.mjs fest.
// Alles ist fest: Spieler, Zombies, Menschen und Fahrzeuge kommen weder darüber noch hindurch. Schüsse gehen darüber hinweg.
export const KISTE = Object.freeze({ l: 1.4, b: 0.9, h: 0.8 });       // m: lang (parallel zur Hauswand), tief, hoch
export const PALETTE = Object.freeze({ l: 1.5, b: 1.1, h: 0.17 });
export const NEBENKISTE = 0.8;                                        // Maßstab der zweiten (zugenagelten) Kiste auf einer Nebenpalette

const zahl = id => { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0) % 1000 / 1000; };
// Richtung der Längsachse (Vorwärts = (sin w, cos w)): quer zur Wandnormale b, leicht schief; lokal +x zeigt zur Wand (dort ist das Scharnier)
export const kisteDreh = k => k.b + Math.PI / 2 + (zahl(k.id) - 0.5) * 0.24;
export const kisteHub = k => (k.p ? PALETTE.h : 0);

// Hindernis-Einträge für gemeinsam/hindernisse.mjs. behaelter: alle Behälter; paletten: [[x, z, w, Anzahl Paletten, Kiste darauf 0/1], …]
export function kistenHindernisse(behaelter, paletten = []) {
  const aus = [];
  for (const k of behaelter) {
    if (k.art !== 'kiste' || k.lose) continue;   // lose: steht so eng, dass sie nur Zierde bleibt
    const fuss = k.p ? PALETTE : KISTE;
    aus.push({ x: k.x, z: k.z, w: kisteDreh(k), l: fuss.l, b: fuss.b, h: kisteHub(k) + KISTE.h, kiste: true });
  }
  for (const [x, z, w, n, oben] of paletten) aus.push({ x, z, w, l: PALETTE.l, b: PALETTE.b, h: n * PALETTE.h + (oben ? KISTE.h * NEBENKISTE : 0), kiste: true });
  return aus;
}
