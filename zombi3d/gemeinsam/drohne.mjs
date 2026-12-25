// 0.72.0 FPV-Drohne (nur Krieg): Werte und Flugschritt. Der Client fliegt (sofortige Steuerung), der Server prüft Tempo und Reichweite
// und entscheidet über Aufprall, Explosion und Abschuss (server/drohne.mjs).
export const DROHNE = {
  tempo: 14, schnell: 23, steig: 8, seit: 9, traege: 4,   // m/s; traege = wie rasch die Drohne dem Knüppel folgt (1/s)
  akku: 75, reichweite: 350, hoehe: 90, jeLeben: 2,
  radius: 5.5, soldat: 320, spieler: 90, nah: 1.4,       // Sprengwirkung; nah = so dicht an einem Soldaten zündet sie von selbst
  // 0.75.0 Abwehr mit Sturmgewehr und MG (kein Störsender, keine Schrotflinte): Ein kleines, schnelles Ziel trifft man selten. Wahrscheinlichkeit je Mann und
  // Sekunde: abschuss bei 0 m, linear auf 0 bei abschussWeit (Raumabstand, also mit Flughöhe), mal schnellF bei vollem Tempo, mal hochF über hochAb m über Grund
  abschussWeit: 30, abschuss: 0.045, schnellF: 0.35, hochAb: 20, hochF: 0.3, abschussMax: 0.12,   // abschussMax: alle Schützen zusammen höchstens so viel je Sekunde
  startHoehe: 2.6,
};
// 0.88.0 Abfangdrohne (FPV-Abfangjäger, Gregor 5.12.): schneller, steigt schneller, weiter und höher, kleiner Akku. Ein Annäherungszünder zündet,
// sobald eine feindliche Drohne näher als `zuender` m ist (Aufklärungsdrohne, FPV- und Abfangdrohnen der Gegenseite); `wirkung` m: so weit holt die Ladung Drohnen herunter.
// Gegen Bodenziele wirkt sie nicht (0.99.196 Gregor): unter `luft` m über Grund zerschellt sie nur, ohne Schaden.
export const ABFANG = { ...DROHNE, tempo: 26, schnell: 44, steig: 18, seit: 12, traege: 5, akku: 60, reichweite: 700, hoehe: 180, jeLeben: 2,
  nah: 0, zuender: 3.5, wirkung: 7, luft: 4 };
// 0.88.0 Beobachtungsdrohne (Gregor 5.12.): steigt auf 150–300 m, 3 km Reichweite, 10 min Flugzeit, Kamera nach unten mit Zoom (zoom: kleinster/größter Bildwinkel in Grad).
// Klick markiert Feinde am Zielpunkt für `marke` s (sichtbar für die eigene Seite, Ziel für die Artillerie); Rechtsklick fordert Artillerie an (alle `feuerPause` s).
export const BEOB = { ...DROHNE, tempo: 22, schnell: 34, steig: 12, seit: 12, traege: 1.5, akku: 600, reichweite: 3000, hoehe: 300, min: 150, jeLeben: 1,
  zoom: [4, 60], marke: 60, markR: [4, 30], feuerPause: 8, feuerWeit: 900 };   // 0.91.2 feuerPause 45 → 8 s: drei Salven auf drei Ziele (Magazin server/aufklaerung.mjs SCHLAG)
export const DROHNEN = { fpv: DROHNE, abfang: ABFANG, beob: BEOB };
export const DROHNEN_ARTEN = ['fpv', 'abfang', 'beob'];   // Netzkennung (Index)
export const LANCET = 3;   // 24.12. Netzkennung der Feinddrohnen vom Rechner (server/feinddrohnen.mjs); 'drp' [Kennung, x, y, z cm, 3, s bis zum Einschlag × 10, 1 = noch nicht aufgetaucht]
export const HX2 = 4;   // 24.12. Netzkennung der Panzerabwehrdrohnen von der Startrampe (server/hx2.mjs)
export const DROHNEN_NAME = { fpv: 'FPV-Drohne', abfang: 'Abfangdrohne', beob: 'Beobachtungsdrohne' };
// Markierradius am Boden (m) beim Bildwinkel fov (Grad)
export const markRadius = fov => BEOB.markR[0] + (BEOB.markR[1] - BEOB.markR[0]) * Math.max(0, Math.min(1, (fov - BEOB.zoom[0]) / (BEOB.zoom[1] - BEOB.zoom[0])));
// Blickrichtung wie die Kamera (client/kamera.mjs): yaw 0 = nach −z, pitch positiv = nach unten
export const blickVektor = (yaw, pitch) => [-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
// ein Flugschritt; d = { x, y, z, vx, vy, vz }, e = { yaw, pitch, vor, seit, hoch (−1..1), schnell }; mitte = { x, z } des Piloten
export function drohneSchritt(d, e, dt, mitte, bodenBei, W = DROHNE) {
  const [bx, by, bz] = blickVektor(e.yaw, e.pitch), v = e.schnell ? W.schnell : W.tempo, rx = Math.cos(e.yaw), rz = -Math.sin(e.yaw);
  const soll = [bx * e.vor * v + rx * e.seit * W.seit, by * e.vor * v + e.hoch * W.steig, bz * e.vor * v + rz * e.seit * W.seit], k = Math.min(1, dt * W.traege);
  d.vx += (soll[0] - d.vx) * k; d.vy += (soll[1] - d.vy) * k; d.vz += (soll[2] - d.vz) * k;
  d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
  const dx = d.x - mitte.x, dz = d.z - mitte.z, weit = Math.hypot(dx, dz);
  if (weit > W.reichweite) { d.x = mitte.x + dx / weit * W.reichweite; d.z = mitte.z + dz / weit * W.reichweite; d.vx = d.vz = 0; }
  d.y = Math.min(d.y, bodenBei(d.x, d.z) + W.hoehe);
  return d;
}
