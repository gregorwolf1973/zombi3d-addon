// Barrikaden am Safehouse (P3, Server UND Client): welche Zugänge verbaut werden können und wer in Reichweite steht. Safehouse = Haus mit Lager (die Kirche);
// verbaut werden ihre Haustür (immer zuerst in der Liste), die Seitentüren und die Fenster (plan.zugaenge). Kanonenlöcher gibt es dort nicht.
import { kreisTrifft } from './innenstuecke.mjs';
import { KOERPER_RADIUS } from './regeln.mjs';

export const BARR_REICH = 1.9;   // m (Mitte der Öffnung): so nah muss man zum Bauen und Klettern stehen
export const KLETTER_DAUER = 0.4;   // s (24.12. Gregor: „Klettern so schnell wie das Türöffnen“ – eine Tür schwingt in 0,39 s auf, client/innenhaus.mjs; vorher 0,9)
export const KLETTER_WEG = 1.1;     // m hinter bzw. vor der Öffnung kommt man an

// Steht ein Körper bei (x, z) in der Öffnung selbst (er berührt dort, wo die Tür bzw. die Bretter sitzen)? Dicht davor zählt nicht.
export const inOeffnung = (t, x, z, r = KOERPER_RADIUS) => kreisTrifft(t.stk, x, z, r);
export const barrikadeTueren = innen => (innen?.haeuser ?? []).filter(h => h.plan.lager && h.haustuer).flatMap(h => [h.haustuer, ...(h.zugaenge ?? [])]);
// „die Tür“, „die Seitentür“, „das Fenster“ – für Meldungen
export const zugangName = t => (t.fenster ? 'Fenster' : t.zugang ? 'Seitentür' : 'Tür');

// nächster verbaubarer Zugang bei (x, z) im Erdgeschoss oder null
export function naechsteBarrikade(tueren, x, z, eb = 0, r = BARR_REICH) {
  if (eb) return null;
  let best = null, bd = r;
  for (const t of tueren) { const d = Math.hypot(t.x - x, t.z - z); if (d <= bd) { bd = d; best = t; } }
  return best;
}
// Seite des Punkts: +1 draußen, −1 drinnen (nx/nz zeigen aus dem Haus)
export const barrSeite = (t, x, z) => ((x - t.x) * t.nx + (z - t.z) * t.nz >= 0 ? 1 : -1);
