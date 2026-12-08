// Reine Rechenteile des Nachtsichtgeräts (ohne three, testbar: tests/paket095.test.mjs)
export const NV = { ein: 0.7, aus: 0.15, tagDunkel: 0.25, schutzNach: 1.2, gainMax: 14, ziel: 0.42, trag: 1.6, hell: 0.3 };   // s Einschalten/Ausschalten; Dunkelheit, unter der Tagesschutz greift; s bis dahin; höchste Verstärkung; Zielhelligkeit
// 0.95.0 Gregor: Verstärkung mit Gedächtnis – Abdunkeln (heller Blitz) träge, Aufhellen schneller; erster Wert sofort
export function gainSchritt(alt, ziel, dt, erst = false) { return erst ? ziel : alt + (ziel - alt) * (1 - Math.exp(-dt / (ziel < alt ? NV.trag : NV.hell))); }   // dieselbe Rechnung auf der CPU (Test)
