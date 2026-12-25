// 0.57.0 Fassaden (Gregor: nicht alle Häuser alt): jedes Haus bekommt aus seiner (leicht je Haus gestreuten) Wandfarbe fest einen Zustand und Stil – für alle Spieler gleich,
// ohne die Welt neu zu bauen. Rechnet nur beim Aufbau einer Kachel (client/haeuser.mjs), reine Rechnung (tests/hausstil.test.mjs).
export const ALT = 0, NORMAL = 1, NEU = 2;
export const ANSTRICH = [[240, 240, 235], [196, 199, 200], [128, 133, 141], [140, 163, 186], [160, 178, 142], [194, 112, 82]];   // weiß, hellgrau, anthrazit, taubenblau, salbei, terrakotta
export const KLINKER = [[152, 74, 54], [182, 146, 102]];
// 20.12. Gregors Putzauswahl (client/haeuser.mjs PUTZ_GLSL, Atlas putz6_c.webp): 70 % F2 glatt gestrichen, 20 % F10, je 2,5 % F14, E53, E50, E55.
// F2-Häuser: 60 % weiß, sonst gelblich, rosé, apricot usw. (Gewichte in PUTZ_TOENE)
export const PUTZ_WEISS = [242, 241, 234];
export const PUTZ_TOENE = [[[236, 222, 160], 0.3], [[238, 229, 188], 0.2], [[232, 198, 188], 0.15], [[236, 204, 162], 0.15], [[226, 182, 160], 0.08], [[204, 214, 184], 0.06], [[200, 210, 218], 0.06]];                                                                          // rotbraun, ockergelb

const mischen = n => { let h = Math.imul(n ^ (n >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return (h ^ (h >>> 16)) >>> 0; };
// (r, g, b) = Wandfarbe 0..255; farbe: neuer Anstrich oder null; holz: Holzverschalung ab dem Obergeschoss; klinker: 0 nein, 1 Sockel, 2 ganze Fassade
export function hausStil(r, g, b) {
  let s = mischen((r << 16) | (g << 8) | b); const w = () => (s = mischen((s + 0x9e3779b9) | 0)) / 4294967296;
  const a = w(), alter = a < 0.4 ? NEU : a < 0.8 ? NORMAL : ALT;
  const streichen = w() < (alter === NEU ? 0.9 : alter === NORMAL ? 0.2 : 0), farbe = streichen ? ANSTRICH[Math.floor(w() * ANSTRICH.length)] : null;
  const f = w(), holz = f < 0.16, klinker = holz ? 0 : f < 0.18 ? 2 : f < 0.23 ? 1 : 0,   // 13.12. Klinker selten (ganz 2 %, Sockel 5 %); echte Klinkerhäuser stehen in gemeinsam/sonderhaeuser.mjs
     ton = KLINKER[w() < 0.7 ? 0 : 1];
  const pz = w(), putz = pz < 0.7 ? 0 : pz < 0.9 ? 1 : 2 + Math.min(3, Math.floor((pz - 0.9) / 0.025));
  let anstrich = farbe;
  if (putz === 0) { if (w() < 0.6) anstrich = PUTZ_WEISS; else { let t = w(); anstrich = PUTZ_TOENE[PUTZ_TOENE.length - 1][0]; for (const [c, g] of PUTZ_TOENE) { if (t < g) { anstrich = c; break; } t -= g; } } }
  return { alter, farbe: anstrich, holz, klinker, ton, putz };
}

import { amUmriss } from './sonderhaeuser.mjs';
import { krimStil } from './krimhaus.mjs';
// Wandnetz einer Kachel: col (Uint8 rgb), ex (Float32 je 4: umin, umax, Traufe, Material), pos (Float32 xyz) → neue Farben, Stil je Ecke [Zustand, Holz, Klinker, 0]
// und alterBei(x, z) → Zustand des Hauses an dieser Stelle (für die Regenspuren unter den Fenstern)
// krim (25.12., LVL3 Kertsch): Farbe aus dem Weltbau behalten, meist alt, Muschelkalk/Silikat/Ziegel, Zeichen in den oberen vier Bits (gemeinsam/krimhaus.mjs)
export function wandStil(col, ex, pos, sonder = [], krim = false) {
  const n = col.length / 3, farben = new Uint8Array(col), stil = new Uint8Array(n * 4), orte = new Map(), gemerkt = new Map();
  const zelle = (x, z) => (Math.floor(x) + 32768) * 65536 + Math.floor(z) + 32768;
  const hoch = new Set();   // hohe Häuser (Traufe über 8,5 m, Wohnblocks) bekommen keine Holzverschalung
  for (let i = 0; i < n; i++) if (ex[i * 4 + 2] > 8.5 && ex[i * 4 + 2] < 90) hoch.add((col[i * 3] << 16) | (col[i * 3 + 1] << 8) | col[i * 3 + 2]);
  // Sonderhäuser (gemeinsam/sonderhaeuser.mjs): Wandecken dieser Kachel, die auf dem Umriss des Hauses liegen → fester Stil statt Zufall
  const fest = new Map();
  for (const s of sonder) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of s.ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    for (let i = 0; i < n; i++) { const x = pos[i * 3], z = pos[i * 3 + 2]; if (x >= x0 - 1 && x <= x1 + 1 && z >= z0 - 1 && z <= z1 + 1 && amUmriss(s.ring, x, z, s.umriss)) fest.set(i, s.stil); }
  }
  for (let i = 0; i < n; i++) {
    const r = col[i * 3], g = col[i * 3 + 1], b = col[i * 3 + 2], k = (r << 16) | (g << 8) | b, mt = ex[i * 4 + 3] % 10;
    if (krim) {
      let q = gemerkt.get(k); if (!q) gemerkt.set(k, q = krimStil(r, g, b, hoch.has(k)));
      stil[i * 4] = q.alter; stil[i * 4 + 2] = mt === 0 ? q.mauer : 0; stil[i * 4 + 3] = 2 + 16 * q.zeichen;   // Putzfeld 1 (Rauputz)
      if (mt === 0 || mt === 3) orte.set(zelle(pos[i * 3], pos[i * 3 + 2]), q.alter); continue;
    }
    let h = gemerkt.get(k); if (!h) gemerkt.set(k, h = hausStil(r, g, b));
    const sf = fest.get(i); if (sf) h = { alter: sf.alter ?? h.alter, farbe: sf.farbe ?? h.farbe, holz: !!sf.holz, klinker: sf.klinker ?? 0, ton: KLINKER[sf.ton ?? 0], putz: sf.farbe ? 1 : h.putz };   // echte Farbe: Rauputz F10 statt Tönung
    const putz = mt === 0 || mt === 3, holz = mt === 0 && h.holz && !hoch.has(k), klinker = mt === 0 ? h.klinker : 0;
    stil[i * 4] = h.alter; stil[i * 4 + 1] = holz ? 1 : 0; stil[i * 4 + 2] = klinker; stil[i * 4 + 3] = (h.ton === KLINKER[1] ? 1 : 0) + 2 * (h.putz ?? 0);   // Bit 0 Klinkerton, darüber Putzfeld 0…5
    if ((putz || (sf?.blech && mt === 2 && ex[i * 4 + 3] < 10)) && h.farbe) farben.set(h.farbe, i * 3);
    if (putz) orte.set(zelle(pos[i * 3], pos[i * 3 + 2]), h.alter);
  }
  const alterBei = (x, z) => { for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const a = orte.get(zelle(x + dx, z + dz)); if (a !== undefined) return a; } return ALT; };
  return { farben, stil, alterBei };
}
