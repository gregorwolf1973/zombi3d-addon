// Haltung und Aussehen der besonderen Zombie-Verhalten (P6), prozedural – die Modelle haben nur Idle, Walk, Run, Angriff, Treffer, Sterben:
// geduckt, Ansatz zum Sprung (tief geduckt, zitternd), Sprung (Bogen), Schrei (zurückgelehnt), kriechend nach Beinschüssen (flach auf dem Bauch),
// liegender Lauerer (atmet kaum merklich), Farbstich und Größe je Rolle. Reine Rechnung (auch für Tests). Mit eigenen Bewegungen (assets/zombieanim) entfällt das Kippen.
import { ZA, ROLLE, MERKMAL_KRIECHT, MERKMAL_GEDUCKT, MERKMAL_TROMMELT, BRECHER_GROESSE, zombieRolle, zombieTempoFaktor } from '../gemeinsam/regeln.mjs';

export const SPRUNG_DAUER = 0.45, SPRUNG_HOEHE = 0.55, AUFSTEH_CLIP_S = 1.2;
export const STURZ_BOGEN = 0.3, STURZ_BOGEN_S = 0.56;   // m, s (Überblendung beim Hinfallen in die Kriechhaltung)
const RUHIG = { neigung: 0, hoch: 0, vor: 0, stauch: 1 };

// Soll-Haltung: neigung (rad, nach vorn), hoch/vor (m, Verschiebung des Körpers), stauch (Höhenfaktor). t = Sekunden in der aktuellen Animation,
// echt = es läuft eine eigene Bewegung (animwahl.mjs zombieSonderClip), die die Haltung selbst zeigt. Tote werden nie gekippt: Kriecher liegen durch ihren Clip flach.
export function haltungSoll(anim, merkmal = 0, typ = 0, t = 0, echt = false) {
  const rolle = zombieRolle(merkmal);
  if (anim === ZA.liegen && rolle === ROLLE.lauerer) return { ...RUHIG, stauch: 1 + 0.035 * Math.max(0, Math.sin(t * 2.1)) };
  // Beine weg (eigene Kriech-Bewegung): beim Überblenden von aufrecht nach liegend etwas anheben, sonst tauchen die Beine in den Boden
  if (echt && anim === ZA.liegen && merkmal & MERKMAL_KRIECHT && t < STURZ_BOGEN_S) return { ...RUHIG, hoch: STURZ_BOGEN * Math.sin(Math.PI * t / STURZ_BOGEN_S) };
  if (merkmal & MERKMAL_TROMMELT && anim === ZA.angreifen && !(merkmal & MERKMAL_KRIECHT)) {   // trommelt an eine Fahrzeugscheibe: stößt mit dem Oberkörper vor
    const s = Math.max(0, Math.sin(t * 11)); return { neigung: 0.03 + 0.15 * s, hoch: 0, vor: 0.1 * s, stauch: 1 };
  }
  if (echt || anim === ZA.sterben) return RUHIG;
  if (merkmal & MERKMAL_KRIECHT && zombieTempoFaktor(typ) >= 1 && anim !== ZA.liegen) return { neigung: 1.4, hoch: 0.2, vor: -0.85, stauch: 1 };   // robbt auf dem Bauch
  if (anim === ZA.ansatz) return { neigung: 0.6 + 0.03 * Math.sin(t * 38), hoch: -0.08, vor: -0.15, stauch: 0.72 };
  if (anim === ZA.sprung) return { neigung: 0.75, hoch: SPRUNG_HOEHE * Math.sin(Math.PI * Math.min(1, t / SPRUNG_DAUER)), vor: 0, stauch: 0.92 };
  if (anim === ZA.schrei) return { neigung: -0.55 + 0.05 * Math.sin(t * 25), hoch: 0, vor: 0.22, stauch: 1.08 };
  if (merkmal & MERKMAL_GEDUCKT && (anim === ZA.stehen || anim === ZA.gehen || anim === ZA.rennen)) return { neigung: 0.32, hoch: -0.04, vor: -0.1, stauch: 0.82 };
  return RUHIG;
}

// Farbstich je Rolle (Faktoren auf die Materialfarbe) und Größenzuschlag
export const ROLLEN_FARBE = {
  [ROLLE.schleicher]: [0.5, 0.55, 0.68], [ROLLE.kreischer]: [1.15, 0.62, 0.55], [ROLLE.brecher]: [0.72, 0.6, 0.5], [ROLLE.lauerer]: [0.72, 0.82, 0.66],
};
export const rollenGroesse = merkmal => (zombieRolle(merkmal) === ROLLE.brecher ? BRECHER_GROESSE : 1);
