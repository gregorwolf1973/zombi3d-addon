// Ausbildung 3c „Tarnen und Täuschen“ (12.12., Plan zombi3d-quellen/plan-ausbildung-schritt3.md), gilt im ganzen Spiel: wie weit ein Soldat einen Spieler bemerkt,
// hängt zusätzlich zu Tageszeit, Liegen/Schleichen und Mündungsfeuer (server/gegner_ki.mjs sichtweite) davon ab,
//  - was er anhat: Tarnuniform (Bundeswehr, Soldaten der Gegenseite) × 0,8, bunte Zivilkleidung × 1,1,
//  - wie er sich bewegt: rennen × 1,3; liegend still × 0,8 (robben bleibt beim Liegen-Wert) – stillliegen ist am besten,
//  - worauf er liegt: Gras und Waldboden draußen × 0,8 (mit Liegen zusammen etwa die Hälfte der Entfernung),
//  - ob er sich vor dem Himmel abhebt: wer auf einer Kuppe steht und vom Beobachter aus nur Himmel hinter sich hat, wird × 1,3 weiter gesehen.
// Ohne three.js, damit Server und Tests es gleich rechnen.
import { untergrund } from './boden.mjs';
import { HELDEN_BW, HELDEN_N, HELDEN_NIE_BOT } from './regeln.mjs';

export const TARN = Object.freeze({ uniform: 0.8, zivil: 1.1, rennen: 1.3, stillLiegen: 0.8, bewuchs: 0.8, silhouette: 1.3 });
// Silhouette: Blick vom Auge des Beobachters zum Kopf muss mindestens steig (Steigung) nach oben gehen; dahinter bis weit m kein Gelände über der
// verlängerten Sichtlinie und bis haus m kein Haus
export const SILHOUETTE = Object.freeze({ steig: 0.01, weit: 400, schritt: 10, haus: 150, kopf: 1.7 });
export const BEWUCHS = new Set(['gras', 'wald']);

// Uniform: die Heldengruppen BW und N der Heldenwahl (gemeinsam/regeln.mjs); „soldat“ und bw_a2 laufen dort unter Zivil (0.99.79), die Soldaten der KI (g_s6/g_s7) tragen Uniform
const UNIFORM = new Set([...HELDEN_BW, ...HELDEN_N, 'g_s6', 'g_s7'].filter(n => !HELDEN_NIE_BOT.includes(n)));
export const tarnFigur = figur => !figur ? 1 : UNIFORM.has(figur) ? TARN.uniform : TARN.zivil;

// Faktor ohne Silhouette (die braucht den Beobachter): p = Lauf des Spielers { figur, anim, hingelegt, x, z, ebene }; boden: gemeinsam/boden.mjs Boden oder null
export function tarnFaktor(p, boden, innen) {
  let f = tarnFigur(p.figur);
  if (p.anim === 'rennen') f *= TARN.rennen;
  if (p.hingelegt) {
    if (p.anim !== 'kriechen') f *= TARN.stillLiegen;
    if (boden && !(p.ebene > 0) && BEWUCHS.has(untergrund(boden, innen, p.x, p.z, 0))) f *= TARN.bewuchs;
  }
  return f;
}

// Hebt sich p (stehend oder geduckt) für einen Beobachter mit Augenpunkt auge [x, y, z] gegen den Himmel ab?
export function silhouette(p, auge, gelaende, kollision) {
  if (p.hingelegt || p.ebene > 0 || !gelaende) return false;
  const S = SILHOUETTE, ky = gelaende.terrainAn(p.x, p.z) + (p.geduckt ? 1 : S.kopf);
  const dx = p.x - auge[0], dz = p.z - auge[2], d = Math.hypot(dx, dz); if (d < 5) return false;
  const steig = (ky - auge[1]) / d; if (steig < S.steig) return false;
  const ux = dx / d, uz = dz / d;
  for (let s = S.schritt; s <= S.weit; s += S.schritt) if (gelaende.terrainAn(p.x + ux * s, p.z + uz * s) >= ky + steig * s) return false;
  if (kollision?.strahl && kollision.strahl(p.x + ux, p.z + uz, p.x + ux * S.haus, p.z + uz * S.haus, 0) < 1) return false;
  return true;
}
