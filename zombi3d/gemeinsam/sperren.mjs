// 19.12. LVL2 Stufe 4: Sperren vor der Verteidigungslinie (verteidigung.json, tools/lvl2_verteidigung.py) als feste Hindernisse (gemeinsam/hindernisse.mjs),
// Server und Client gleich: Drachenzähne (Beton, 1,1 m Grundfläche, 1 m hoch – Menschen gehen zwischen den Reihen durch, Fahrzeuge nicht), Panzerigel,
// Baumverhau (Stämme ≤ 0,5 m: Menschen steigen darüber wie über Paletten, Räder bleiben hängen, Ketten fahren seit 21.12. darüber und drücken den Stamm platt), Unterstände (Erdhügel). Gezeichnet: client/sperren.mjs.
import { lagerHindernisse } from './auffanglager.mjs';   // 20.12. Auffanglager der Zivilisten (Königsdorf)
export const ZAHN = Object.freeze({ unten: 1.1, oben: 0.45, h: 1.0 });
export const IGEL = Object.freeze({ arm: 1.9, h: 1.25 });
// 20.12. Lage der drei Igel-Träger (wie client/sperren.mjs: Box längs z, Euler XYZ (a, b, c) → Richtung (sin b, −cos b·sin a, cos b·cos a)), Mitte IGEL_MITTE über dem Boden
export const IGEL_MITTE = 0.55;
export function igelTraeger(a) {
  if (a.traeger) return a.traeger; const w = Math.atan2(a.ux, a.uz), d = (x, b) => [Math.sin(b), -Math.cos(b) * Math.sin(x), Math.cos(b) * Math.cos(x)];
  return (a.traeger = [d(0.62, w), d(-0.62, w + Math.PI / 2), d(Math.PI / 2, w + Math.PI / 4)]);
}
export function sperrenHindernisse(V) {
  if (!V) return [];
  const aus = [];
  for (const [x, z, w] of V.drachenzaehne ?? []) aus.push({ x, z, w, l: ZAHN.unten, b: ZAHN.unten, h: ZAHN.h, sperre: 'zahn' });
  for (const [x, z, w] of V.igel ?? []) aus.push({ x, z, w, l: IGEL.arm * 0.8, b: IGEL.arm * 0.8, h: IGEL.h, sperre: 'igel' });
  for (const [i, [x, z, w, l, d]] of (V.verhau ?? []).entries()) aus.push({ x, z, w, l, b: d, h: Math.min(0.5, d), kiste: true, sperre: 'verhau', vi: i });   // Stamm liegt entlang der Gier w (l entlang, b quer)
  for (const sp of V.stuetzpunkte ?? []) for (const u of sp.unterstand ?? []) aus.push({ x: u.x, z: u.z, w: u.w, l: (u.l ?? 3) + 1.4, b: (u.b ?? 2) + 1.4, h: 0.7, sperre: 'unterstand' });
  aus.push(...lagerHindernisse(V));   // 20.12. Gregor: Auffanglager weit hinter der Front (gemeinsam/auffanglager.mjs)
  return aus;
}
