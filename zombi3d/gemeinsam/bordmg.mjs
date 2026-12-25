// 25.12.2026 Gregor: „Koax-MG in Marder, Puma, Leopard“ – das Maschinengewehr neben der Kanone, für den Spieler am Turm (Taste 2, 1 = Kanone). Reine Regel ohne Abhängigkeiten;
// Server: server/bordmg.mjs, Bedienung und Bild: client/fahrklient.mjs. Die KI-Besatzung rechnet mit KOAX (server/kolonne.mjs).
// seit/hoch/vor: Mündung in m ab dem Schildzapfen der Kanone (gemeinsam/fahrzeuge.mjs TURM), an den Modellen gemessen: seit = nach links (+x im Modell), hoch, vor = in Rohrrichtung.
// Sitz: Marder links am Turm, Puma vorn rechts an der Rohrabstützung (bundeswehr.de), Leopard links in der Blende. bild = Kennung im Netz ('kn'), pause s je Schuss (MG3 rund 1200, MG4 rund 850
// Schuss/min; das MG3 hier wie in der Hand auf 800 gebremst), streuung rad: feste Lafette, viel ruhiger als aus der Hand.
// gesamt: Leopard 4750 (Wikipedia), Marder 5000 (Wikipedia en; Kasten mit 500: bundeswehr.de), Puma 2000 (geschätzt). kasten: nach so vielen Schuss `wechsel` s Pause
const MG3 = { name: 'MG3', ton: 'mg3', bild: 2, pause: 0.075, schaden: 34, streuung: 0.0035, reichweite: 250, abfallAb: 120, laerm: 70 };
export const BORDMG = Object.freeze({
  leopard: { ...MG3, seit: 0.18, hoch: -0.03, vor: 1.66, gesamt: 4750 },
  marder: { ...MG3, seit: 0.77, hoch: -0.02, vor: 0.13, gesamt: 5000, kasten: 500, wechsel: 8 },
  puma: { ...MG3, name: 'MG4', ton: 'mg5', bild: 4, pause: 0.07, seit: -0.26, hoch: 0.06, vor: -0.06, gesamt: 2000 },
});
// Mündung des MG in der Welt; mu = muendung(f, y0) der Kanone (gemeinsam/kanone.mjs)
export function mgMuendung(mu, f, B = BORDMG[f.art]) {
  const st = Math.sin(f.turm), ct = Math.cos(f.turm), cr = Math.cos(f.rohr), sr = Math.sin(f.rohr), { d, zapfen: z } = mu;
  return [z[0] + d[0] * B.vor + ct * B.seit - st * sr * B.hoch, z[1] + d[1] * B.vor + cr * B.hoch, z[2] + d[2] * B.vor - st * B.seit - ct * sr * B.hoch];
}
// Vorrat (nur für Menschen am Turm): { gesamt, kasten, t (s bis zum neuen Kasten) }
export const mgNeu = art => { const B = BORDMG[art]; return B ? { gesamt: B.gesamt, kasten: B.kasten ?? B.gesamt, t: 0 } : null; };
export const mgKann = m => (!m ? 'ok' : m.kasten > 0 ? 'ok' : m.gesamt > 0 ? 'umladen' : 'leer');
export function mgSchuss(m, art) { if (!m || m.kasten <= 0) return; m.kasten--; m.gesamt--; if (m.kasten <= 0 && m.gesamt > 0) m.t = BORDMG[art].wechsel ?? 0; }
export const mgFehlt = (m, art) => !!m && m.gesamt < BORDMG[art].gesamt;
// ein Schritt: Kastenwechsel (auch in Fahrt), an der Ladestelle (voll = Anteil des Vorrats in diesem Schritt) auffüllen
export function mgSchritt(m, art, dt, voll = 0) {
  if (!m) return; const B = BORDMG[art], k = B.kasten ?? B.gesamt;
  if (voll > 0 && m.gesamt < B.gesamt) { m.rest = (m.rest ?? 0) + B.gesamt * voll; const n = Math.floor(m.rest); m.rest -= n; m.gesamt = Math.min(B.gesamt, m.gesamt + n); if (!B.kasten || m.gesamt >= B.gesamt) m.kasten = Math.min(k, m.gesamt); }
  if (m.kasten <= 0 && m.gesamt > 0 && (m.t -= dt) <= 0) { m.kasten = Math.min(k, m.gesamt); m.t = 0; }
}
export const mgAnzeige = m => (m ? [m.kasten, m.gesamt, m.kasten <= 0 && m.gesamt > 0 ? Math.ceil(m.t) : 0] : []);
