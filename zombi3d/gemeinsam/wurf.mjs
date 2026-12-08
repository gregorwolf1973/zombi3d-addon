// Werfende Zombies (0.x): Wurfarten, Flugbahn und Vorgaben. Server (server/wurf.mjs, server/zombie_ki.mjs) und Client (client/wurfklient.mjs) rechnen dieselbe Bahn.
export const WURF_G = 9.81;                 // m/s² Fallbeschleunigung
export const WURF_TEMPO = 13;               // m/s waagerecht (Flugzeit = Entfernung / Tempo: 11 m ≈ 0,85 s – genug zum Ausweichen)
export const WURF_HOEHE = 1.55;             // m über dem Boden: Abwurfpunkt (Schulterhöhe)
export const WURF_ZIEL_HOEHE = 1.0;         // m über dem Boden: gezielt wird auf die Körpermitte
export const WURF_TREFFER_R = 0.42;         // m waagerecht um die Spielermitte (Körperkreis 0,3 + Geschossradius)
export const WURF_SPIELER_HOEHE = 1.85;     // m: höher fliegt das Geschoss über den Spieler
export const WURF_ARTEN = ['stein', 'dose'];   // Index = Netz-Wert (Nachricht 'wf')
export const WURF_WAHL = [{ id: 'zufall', name: 'Stein oder Dose (zufällig)' }, { id: 'stein', name: 'Stein' }, { id: 'dose', name: 'Cola-Dose' }];
export const WURF_STANDARD = ['zr_mann_sakko', 'zr_frau_lederjacke', 'zc_mann2', 'zc_anzug'];   // Vorgabe: diese Arten werfen – zwei der realistischen (Mann im Sakko, Frau in Lederjacke) und, falls zugeschaltet, die schlanken Comic-Männer (nicht die dicken und nicht der Kriecher)
export const WURF_ANLAUF = 0.5;             // s vom Beginn des Angriffs-Clips bis das Geschoss die Hand verlässt

// Abwurfgeschwindigkeit (m/s) von (x0,y0,z0) nach (x1,y1,z1): waagerecht WURF_TEMPO, senkrecht so, dass die Parabel genau trifft; t = Flugzeit
export function wurfGeschwindigkeit(x0, y0, z0, x1, y1, z1) {
  const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz) || 0.01, t = d / WURF_TEMPO;
  return { vx: dx / t, vz: dz / t, vy: (y1 - y0 + 0.5 * WURF_G * t * t) / t, t };
}
// Ort nach einem Schritt dt (halbimplizit; Server und Client identisch)
export function wurfSchritt(w, dt) {
  w.vy -= WURF_G * dt;
  w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt;
}
