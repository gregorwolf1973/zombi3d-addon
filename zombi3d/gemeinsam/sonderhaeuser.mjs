// 13.12. Sonderhäuser (Gregor: „mehr Abwechslung“): wenige echte Gebäude, die nach Karten/Luftbild (zombi3d-quellen/einrichtungen/befund-2026-12-13.md) einen
// festen Stil bekommen statt des Zufallsstils aus gemeinsam/hausstil.mjs. EINE Tabelle: Haus-ID → Stil (Wandfarbe, Klinker, Zustand) und Zusätze (client/einrichtungen.mjs).
// stil: farbe [r, g, b] (neuer Anstrich), klinker 0/1/2 (Sockel/ganz), ton 0 rotbraun / 1 ockergelb, alter 0 alt / 1 normal / 2 neu.
// zusatz: Art der Einrichtung (feuerwehr, rathaus, kaufhaus) – nur sichtbare Zutaten (Tore, Läden, Schilder …), keine Kollision.
import { HAUSFARBEN } from './hausfarben.mjs';
// echte Wandfarben (gemeinsam/hausfarben.mjs) als Sonderhäuser ohne Zutaten; Einträge unten (mit Namen/Zutaten) gehen vor
const ausFarben = Object.fromEntries(Object.entries(HAUSFARBEN).map(([id, [r, g, b, f]]) => [id, { name: 'Hausfarbe nach Street View', stil: { farbe: [r, g, b], alter: 1, holz: !!(f & 1), klinker: f & 2 ? 2 : 0, ton: r > g * 1.35 ? 0 : 1 } }]));
export const SONDERHAEUSER = {
  ...ausFarben,
  DEBY_LOD2_4467611: { name: 'Kaufmarkt (erfunden), Blumenstraße', stil: { farbe: [226, 227, 222], alter: 2, blech: true } },   // 16.12. Zutaten: client/kaufmarkt.mjs; blech: Farbe auch auf Blechwände
  // Feuerwache Nord (Elbestraße 47a): Google-Pin ≈ (-284, -174) liegt 3,6 m vom Umriss dieses Hauses (Umriss reicht bis -279/-180), also das richtige Haus
  DEBY_LOD2_4534227: { name: 'Feuerwehr Geretsried (Elbestraße 47a)', stil: { farbe: [248, 118, 48], alter: 2 }, zusatz: 'feuerwehr' },
  // Rathaus: weißer Putz; Fassade in gemeinsam/rathaus.mjs, Zierteile in client/rathaus.mjs. umriss: so weit vor/hinter dem Grundriss zählt eine Wand noch dazu (Giebelwand hinter dem Vorbau)
  DEBY_LOD2_4532996: { name: 'Rathaus (Karl-Lederer-Platz 1)', stil: { farbe: [244, 241, 233], alter: 2 }, umriss: 1.6, kreuz: true, zusatz: 'rathaus' },
  DEBY_LOD2_4533056: { name: 'Kaufhaus am Karl-Lederer-Platz (erfundener Name Kleiderhaus)', stil: { farbe: [236, 236, 232], alter: 2 }, zusatz: 'kaufhaus' },
  // „Kreisbank“ (erfunden) am Platz der echten Bank, Egerlandstraße 49–51 ≈ (-232, 453): dunkle Glas-Pfosten-Riegel-Fassade mit rotem Band
  DEBY_LOD2_4533425: { name: 'Kreisbank (erfunden), Egerlandstraße', stil: { farbe: [58, 64, 72], alter: 2 }, zusatz: 'bank' },
  // 13.12. echte Hausfarben nach Street View 2023 (zombi3d-quellen/laeden/hausfarben.md; Adressen über OSM-Hausnummern → LoD2, haus_ids.py). Nur Wandfarbe, keine Zutaten
  DEBY_LOD2_4533416: { name: 'Egerlandstraße 45', stil: { farbe: [225, 225, 180], alter: 1 } },                 // hell grüngelb, weiße Gesimse
  DEBY_LOD2_4533417: { name: 'Egerlandstraße 43', stil: { farbe: [235, 225, 170], alter: 1 } },                 // hell gelb-beige
  DEBY_LOD2_8492902: { name: 'Egerlandstraße 41', stil: { farbe: [235, 225, 170], alter: 1 } },
  DEBY_LOD2_105018946: { name: 'Egerlandstraße 47b, Café', stil: { farbe: [150, 162, 155], alter: 2 } },          // grau-grüne Blechfassade
  DEBY_LOD2_108158540: { name: 'Egerlandstraße 56, Apotheke', stil: { farbe: [245, 235, 200], alter: 1 } },      // creme
  DEBY_LOD2_4533298: { name: 'Egerlandstraße 76–78', stil: { farbe: [240, 240, 240], alter: 2 } },             // weiß
  DEBY_LOD2_4533297: { name: 'Egerlandstraße 80, Bürohaus', stil: { farbe: [235, 235, 235], alter: 2 } },
  DEBY_LOD2_4533003: { name: 'Graslitzer Straße 2, Buchladen', stil: { farbe: [240, 232, 212], alter: 1 } },     // cremeweiß, rote Markisen (client/ladenfront.mjs)
  DEBY_LOD2_107585469: { name: 'Karl-Lederer-Platz 9, Optiker', stil: { farbe: [225, 225, 225], alter: 2 } },    // hellgrau-weiß
  DEBY_LOD2_4533949: { name: 'Amselweg 9, Metzgerei', stil: { farbe: [245, 245, 245], alter: 1 } },               // weiß
};
// Karl-Lederer-Platz: helle Pflasterfläche zwischen Rathaus und Kaufhaus (Rechteck, nur wo frei und nicht Fahrbahn)
export const PLAETZE = [{ name: 'Karl-Lederer-Platz', x0: -380, x1: -322, z0: 452, z1: 512 }];

// → [{ id, ring, stil, zusatz }] für Häuser, die es in diesem Datensatz gibt (grund und info gleich lang, gleiche Reihenfolge)
export function sonderListe(grund, info, tabelle = SONDERHAEUSER) {
  const aus = [];
  info?.forEach((h, i) => { const s = tabelle[h.id]; if (s && grund?.[i]) aus.push({ id: h.id, ring: grund[i], haus: h, ...s }); });
  return aus;
}

// Eckpunkt p liegt auf dem Umriss ring (Wandnetze folgen dem Grundriss)? Abstand ≤ tol
export function amUmriss(ring, x, z, tol = 0.5) {
  const t2 = tol * tol;
  for (let k = 0, n = ring.length; k < n; k++) {
    const a = ring[k], b = ring[(k + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
    const t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0, ex = a[0] + t * dx - x, ez = a[1] + t * dz - z;
    if (ex * ex + ez * ez <= t2) return true;
  }
  return false;
}

// Vorderseite des Hauses an der Tür: Rechtssystem (x, z) mit Ursprung an der Tür, n = Außennormale, t = Richtung entlang der Wand,
// u0..u1 = Ausdehnung der geraden Wandkette (Kanten parallel zur Tür-Wand, höchstens 6 m Lücke) relativ zur Tür.
// kette: statt der Tür die längste Kette mit dieser Außennormale nehmen (Kaufhaus: Tür sitzt in einem Rücksprung)
export function fassade(ring, tuer, laengste = false) {
  let A = 0; for (let k = 0; k < ring.length; k++) { const a = ring[k], b = ring[(k + 1) % ring.length]; A += a[0] * b[1] - b[0] * a[1]; }
  const nx = tuer[3], nz = tuer[4], tx = -nz, tz = nx, kanten = [];
  for (let k = 0; k < ring.length; k++) {
    const a = ring[k], b = ring[(k + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.5) continue;
    let ex = dz / L, ez = -dx / L; if (A < 0) { ex = -ex; ez = -ez; }
    if (ex * nx + ez * nz < 0.97) continue;
    kanten.push({ d: (a[0] - tuer[0]) * nx + (a[1] - tuer[2]) * nz, u0: (a[0] - tuer[0]) * tx + (a[1] - tuer[2]) * tz, u1: (b[0] - tuer[0]) * tx + (b[1] - tuer[2]) * tz, L });
  }
  const nahe = k => k.d, ketten = [];
  for (const k of kanten.sort((p, q) => p.d - q.d)) {   // nach Wandtiefe d gruppieren (±1,5 m)
    const g = ketten.find(c => Math.abs(c.d - k.d) < 1.5); if (g) g.k.push(k); else ketten.push({ d: k.d, k: [k] });
  }
  let wahl;
  if (laengste) wahl = ketten.map(c => ({ ...c, L: c.k.reduce((s, k) => s + k.L, 0) })).sort((p, q) => q.L - p.L)[0];
  else wahl = ketten.find(c => Math.abs(c.d) < 1.8);
  if (!wahl) return null;
  const iv = wahl.k.map(k => [Math.min(k.u0, k.u1), Math.max(k.u0, k.u1)]).sort((p, q) => p[0] - q[0]);
  let a = iv[0][0], b = iv[0][1]; const aus = [];
  for (const [x0, x1] of iv.slice(1)) { if (x0 - b > 6) { aus.push([a, b]); a = x0; } b = Math.max(b, x1); }
  aus.push([a, b]);
  const ref = laengste ? aus.sort((p, q) => (q[1] - q[0]) - (p[1] - p[0]))[0] : aus.find(([x0, x1]) => x0 - 0.5 <= 0 && x1 + 0.5 >= 0) ?? aus[0];
  const dAt = u => { let best = wahl.d, bd = 1e9; for (const k of wahl.k) { const a = Math.min(k.u0, k.u1), b = Math.max(k.u0, k.u1), e = u < a ? a - u : u > b ? u - b : 0; if (e < bd) { bd = e; best = k.d; } } return best; };
  // pos(u, ab): Weltpunkt bei u entlang der Wand, ab Meter vor der Wand (Wandtiefe je Kantenstück, Rücksprünge gehen mit)
  const pos = (u, ab = 0) => { const d = dAt(u) + ab; return [tuer[0] + tx * u + nx * d, tuer[2] + tz * u + nz * d]; };
  return { x: tuer[0] + nx * wahl.d, z: tuer[2] + nz * wahl.d, nx, nz, tx, tz, u0: ref[0], u1: ref[1], zg: tuer[1], pos, dAt };
}

// ---------------------------------------------------------------- Standorte der Einrichtungen (client/einrichtungen.mjs), rein gerechnet
// Wandrahmen einer Fassade: P(s, ab, y): s Meter nach RECHTS (von außen gesehen) ab der Tür, ab Meter vor der Wand, y absolut
function rahmenVon(f) { return { ...f, sMin: -f.u1, sMax: -f.u0, P: (s, ab = 0, y = 0) => { const [x, z] = f.pos(-s, ab); return [x, y, z]; } }; }

// Sperrliste (Tiefgarage Neue Mitte, Branch tiefgarage): hier keine Pflaster-Deko, Würfel, Kübel, Schirme, Laternen, Wagen. Rampen/Treppen als Strecke von → nach mit
// Innenbreite b (+1,5 m Rand), Aufzughaus und Oberlicht als Kreis.
export const SPERREN = {
  strecken: [[-362.6, 558.1, -347.8, 533.2, 7], [-339.6, 338.6, -323.6, 350.6, 7], [-195, 455, -210, 441.7, 7], [-318.8, 479.7, -325.9, 488.5, 2.2], [-230.7, 412.3, -221.3, 419.7, 2.4]],
  kreise: [[-330, 488.7, 6], [-251, 406, 5.5]],
};
export function gesperrt(x, z) {
  for (const [x0, z0, x1, z1, b] of SPERREN.strecken) {
    const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2));
    if (Math.hypot(x0 + t * dx - x, z0 + t * dz - z) < b / 2 + 1.5) return true;
  }
  return SPERREN.kreise.some(([cx, cz, r]) => Math.hypot(x - cx, z - cz) < r);
}

// plaetze: false in jedem anderen Level als Geretsried – der Karl-Lederer-Platz (Pflaster, Café-Tische, Poller) steht an festen Geretsried-Koordinaten und wäre in Königsdorf (Pkt 0312) ein Fremdkörper mitten auf der Wiese
export function einrichtungsOrte({ grund, info, fenster = [], frei: frei0 = () => true, plaetze = true }) {
  const aus = [], frei = (x, z) => frei0(x, z) && !gesperrt(x, z);
  for (const h of sonderListe(grund, info)) {
    if (!h.zusatz || !h.haus.tuer) continue;
    const f = fassade(h.ring, h.haus.tuer, h.zusatz === 'kaufhaus'); if (!f) continue;
    const F = rahmenVon(f), id = h.id, basis = { id, F, tuer: h.haus.tuer, ring: h.ring, haus: h.haus, frei };
    if (h.zusatz === 'feuerwehr') aus.push({ art: 'fw', ...basis });
    else if (h.zusatz === 'rathaus') aus.push({ art: 'rh', ...basis, fenster: fenster.filter(w => { const dx = w.x - h.haus.x, dz = w.z - h.haus.z; return dx * dx + dz * dz < 45 * 45 && amUmriss(h.ring, w.x, w.z, 0.9) && !w.klein && w.y - f.zg > 0.5; }) });
    else if (h.zusatz === 'kaufhaus') aus.push({ art: 'kh', ...basis });
    else if (h.zusatz === 'bank') aus.push({ art: 'bk', ...basis });
  }
  if (plaetze) for (const p of PLAETZE) aus.push({ art: 'pl', id: p.name, platz: p, F: { P: (s, ab, y) => [(p.x0 + p.x1) / 2, y, (p.z0 + p.z1) / 2] }, frei });
  return aus;
}
