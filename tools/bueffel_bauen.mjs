// Bergepanzer 3 „Büffel“ (22.12.2026): Wanne, Laufwerk, Ketten und Textur aus leopard.glb („Leopard 2A6“ von Usman Zia, CC BY 4.0, bearbeitet: Turm und Rohr
// entfernt, Breite auf 3,54 m, Aufbau, Kran, Räumschild und Anbauteile aus eigenen Formen) → zombi3d/client/modelle/fahrzeuge/bueffel.glb und bueffel_lod.glb.
// Formen nach Fotos von Wikimedia Commons (nur angesehen) und den Maßen der Bundeswehr: 9,07 m lang, 3,54 m breit, 2,99 m hoch (Oberkante MG), Schild 3,42 × 0,88 m.
// Aufruf: node tools/bueffel_bauen.mjs   (vorher leopard.glb/leopard_lod.glb, tools/fahrzeuge_bauen.mjs)
//
// Eigene Knoten (Drehpunkt = Knotenursprung, Netz je im Kind `<name>_netz`; Ruhelage = Fahrstellung):
//   schild            – Räumschild mit Armen, Drehpunkt im Bug; rotation.x = +0.50 senkt die Schneide auf den Boden
//   kran_drehsockel   – Drehsäule vorn rechts; rotation.y schwenkt (0 = Ausleger nach hinten)
//     kran_ausleger   – Kippachse; rotation.x > 0 hebt den Ausleger
//       kran_haken    – Seil und Hakenflasche an der Spitze; rotation.x = -ausleger.rotation.x hält sie senkrecht
//   schleppstange     – die beiden Schleppstangen am Heck (ein-/ausblenden über visible)
// Laufwerk wie beim Leopard: kette_l/kette_r (extras.kette), rolle_l1…9 / rolle_r1…9.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, prune, dedup, textureCompress, meshopt, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { natoTextur, SVG_KREUZ } from './tarnmuster.mjs';

const DIR = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/fahrzeuge');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await MeshoptDecoder.ready; await MeshoptEncoder.ready;

// ---------- Maße: Bauen in Metern (y = 0 Boden, z = 0 wie im Leopard, vorn +z, links +x); Umrechnung in Modelleinheiten wie leopard.glb ----------
const K = 9.7 / 11.2;                 // Meter je Modelleinheit (FAHRZEUGE.leopard.l / Länge von leopard.glb)
const BODEN = -0.898;                 // y der Kettensohle im Leopard-Modell
const BREITE = 3.54 / (4.318 * K);    // Wanne auf 3,54 m
const modell = ([x, y, z]) => [x / K, y / K + BODEN, z / K];

// ---------- Vektoren ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => a.map(v => v * s);
const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));

// Helligkeit auf dem Tarnlack (Scheitelfarbe) bzw. feste Farben (Werkstoff `teile` und `licht`)
const LACK = [1, 1, 1], SCHATTEN = [0.62, 0.62, 0.62];
const STAHL = lin('#4c4e46'), GUMMI = lin('#151514'), LOCH = lin('#0c0d0b'), GLAS = lin('#1b2a30'), GRUEN = lin('#3a4628'), ROST = lin('#4a3a2c');
const ROT = lin('#9c1f16'), WEISS = lin('#d9d8ce'), ORANGE = lin('#e88a10'), LAMPE = lin('#e9e4c4');
const TEILE = new Set([STAHL, GUMMI, LOCH, GLAS, GRUEN, ROST]), LICHT = new Set([ROT, WEISS, ORANGE, LAMPE]);

// ---------- Baukasten ----------
// Netz je Werkstoff: flache Dreiecke, Würfel-UV in Metern (Tarnmuster), Scheitelfarbe; der Werkstoff folgt aus der Farbe
const KACHEL = 3.6;
class Bau {
  constructor(grob = false) { this.m = {}; this.rahmen = null; this.grob = grob; }   // grob = Fernmodell: ohne Fasen und Kleinteile
  liste(f) { const n = LICHT.has(f) ? 'licht' : TEILE.has(f) ? 'teile' : 'lack'; return this.m[n] ??= { P: [], N: [], T: [], C: [] }; }
  dreieck(a, b, c, farbe, mitte, ns) {
    if (this.rahmen) { const { o, ex, ey, ez } = this.rahmen, dr = v => add(add(mul(ex, v[0]), mul(ey, v[1])), mul(ez, v[2])), p = v => add(o, dr(v)); [a, b, c] = [p(a), p(b), p(c)]; if (mitte) mitte = p(mitte); if (ns) ns = ns.map(dr); }
    let n = kreuz(sub(b, a), sub(c, a)); if (Math.hypot(...n) < 1e-9) return; n = norm(n);
    if (mitte && punkt(n, sub(mul(add(add(a, b), c), 1 / 3), mitte)) < 0) { [b, c] = [c, b]; n = n.map(v => -v); if (ns) ns = [ns[0], ns[2], ns[1]]; }
    const L = this.liste(farbe), ax = Math.abs(n[0]) > Math.abs(n[1]) ? (Math.abs(n[0]) > Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) > Math.abs(n[2]) ? 1 : 2);
    [a, b, c].forEach((p, i) => { L.P.push(...p); L.N.push(...(ns ? ns[i] : n)); L.C.push(...farbe, 1); const [u, v] = ax === 0 ? [p[2], p[1]] : ax === 1 ? [p[0], p[2]] : [p[0], p[1]]; L.T.push(u / KACHEL, -v / KACHEL); });
  }
  viereck(a, b, c, d, farbe, mitte) { this.dreieck(a, b, c, farbe, mitte); this.dreieck(a, c, d, farbe, mitte); }
  // Gefaster Körper: konvexes Seitenprofil [[z, y], …], x von xr bis xl (Zahl oder Funktion (z, y)), Fase f an den Seitenkanten
  prisma(profil, xr, xl, farbe, f = 0.015) {
    if (this.grob) f = 0;
    const n = profil.length, X = (v, z, y) => typeof v === 'function' ? v(z, y) : v;
    let flaeche = 0; for (let i = 0; i < n; i++) { const a = profil[i], b = profil[(i + 1) % n]; flaeche += a[0] * b[1] - b[0] * a[1]; }
    const P = flaeche < 0 ? [...profil].reverse() : profil;
    const kante = i => { const a = P[i], b = P[(i + 1) % n], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); return { a: [a[0] - d[1] / l * f, a[1] + d[0] / l * f], d: [d[0] / l, d[1] / l] }; };
    const innen = P.map((_, i) => { const g = kante((i + n - 1) % n), h = kante(i), det = g.d[0] * h.d[1] - g.d[1] * h.d[0]; if (Math.abs(det) < 1e-6) return h.a; const t = ((h.a[0] - g.a[0]) * h.d[1] - (h.a[1] - g.a[1]) * h.d[0]) / det; return [g.a[0] + g.d[0] * t, g.a[1] + g.d[1] * t]; });
    const ring = (punkte, x, dx) => punkte.map(([z, y]) => [X(x, z, y) + dx, y, z]);
    const ringe = f > 0 ? [ring(innen, xr, 0), ring(P, xr, f), ring(P, xl, -f), ring(innen, xl, 0)] : [ring(P, xr, 0), ring(P, xl, 0)];
    const alle = ringe.flat(), mitte = mul(alle.reduce(add, [0, 0, 0]), 1 / alle.length);
    for (const r of [ringe[0], ringe.at(-1)]) for (let i = 1; i + 1 < n; i++) this.dreieck(r[0], r[i], r[i + 1], farbe, mitte);
    for (let k = 0; k + 1 < ringe.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.viereck(ringe[k][i], ringe[k][j], ringe[k + 1][j], ringe[k + 1][i], farbe, mitte); }
  }
  kasten([x0, x1], [y0, y1], [z0, z1], farbe, f = 0.015) { if (Math.min(x1 - x0, y1 - y0, z1 - z0) < 0.09) f = 0; if (this.grob && [x1 - x0, y1 - y0, z1 - z0].sort((a, b) => a - b)[1] < 0.13) return; this.prisma([[z0, y0], [z1, y0], [z1, y1], [z0, y1]], x0, x1, farbe, Math.min(f, (x1 - x0) / 3, (y1 - y0) / 3, (z1 - z0) / 3)); }
  // Zylinder von p0 nach p1 (glatt), Deckel an beiden Enden
  zyl(p0, p1, r, farbe, seg = 10, r1 = r, deckel = 3) {   // deckel: 1 = bei p0, 2 = bei p1
    if (this.grob) { if (Math.max(r, r1) < 0.05 && Math.hypot(...sub(p1, p0)) < 0.6) return; seg = Math.min(seg, Math.max(r, r1) > 0.2 ? 8 : 4); }
    const d = norm(sub(p1, p0)), hilf = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = norm(kreuz(d, hilf)), v = kreuz(d, u);
    const radial = k => { const w = (k + 0.5) / seg * 2 * Math.PI; return add(mul(u, Math.cos(w)), mul(v, Math.sin(w))); }, mitte = mul(add(p0, p1), 0.5);
    for (let k = 0; k < seg; k++) {
      const na = radial(k), nb = radial(k + 1), a = add(p0, mul(na, r)), b = add(p0, mul(nb, r)), c = add(p1, mul(nb, r1)), e = add(p1, mul(na, r1));
      this.dreieck(a, b, c, farbe, mitte, [na, nb, nb]); this.dreieck(a, c, e, farbe, mitte, [na, nb, na]); if (deckel & 1) this.dreieck(p0, a, b, farbe, mitte); if (deckel & 2) this.dreieck(p1, c, e, farbe, mitte);
    }
  }
  weg(punkte, r, farbe, seg = 4) { for (let i = 0; i + 1 < punkte.length; i++) this.zyl(punkte[i], punkte[i + 1], r, farbe, seg, r, (i ? 0 : 1) | (i + 2 === punkte.length ? 2 : 0)); }   // Seil/Rohr entlang von Punkten
  // Ring (Schäkel, Seilrolle, Trommel): Mitte c, Achse a
  ring(c, a, R, r, farbe, seg = 10) {
    if (this.grob) return;
    const d = norm(a), hilf = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = norm(kreuz(d, hilf)), v = kreuz(d, u), q = (k, j) => { const w = k / seg * 2 * Math.PI, t = (j + 0.5) / 4 * 2 * Math.PI, rad = add(mul(u, Math.cos(w)), mul(v, Math.sin(w))), m = add(c, mul(rad, R)), n = add(mul(rad, Math.cos(t)), mul(d, Math.sin(t))); return { p: add(m, mul(n, r)), n, m }; };
    for (let k = 0; k < seg; k++) for (let j = 0; j < 4; j++) {
      const a = q(k, j), b = q(k + 1, j), e = q(k + 1, j + 1), f = q(k, j + 1), mitte = mul(add(a.m, b.m), 0.5);
      this.dreieck(a.p, b.p, e.p, farbe, mitte, [a.n, b.n, e.n]); this.dreieck(a.p, e.p, f.p, farbe, mitte, [a.n, e.n, f.n]);
    }
  }
}

// ---------- Messen an der Wanne (Meter) ----------
function messer(tris) {
  const strahl = (achse, a, b) => {   // alle Schnittwerte entlang `achse` bei den zwei übrigen Koordinaten (a, b)
    const [i, j] = [0, 1, 2].filter(k => k !== achse), aus = [];
    for (const [p, q, s] of tris) {
      const det = (q[i] - p[i]) * (s[j] - p[j]) - (s[i] - p[i]) * (q[j] - p[j]); if (Math.abs(det) < 1e-9) continue;
      const u = ((a - p[i]) * (s[j] - p[j]) - (s[i] - p[i]) * (b - p[j])) / det, v = ((q[i] - p[i]) * (b - p[j]) - (a - p[i]) * (q[j] - p[j])) / det;
      if (u >= 0 && v >= 0 && u + v <= 1) aus.push(p[achse] + u * (q[achse] - p[achse]) + v * (s[achse] - p[achse]));
    }
    return aus;
  };
  const wert = (f, l, sonst) => l.length ? f(...l) : sonst;
  return { oben: (x, z) => wert(Math.max, strahl(1, x, z), 1.5), heck: (x, y) => wert(Math.min, strahl(2, x, y), -4.41) };
}

// ---------- Leopard laden: Turm weg, auf 3,54 m Breite ----------
async function wanne(quelle) {
  const doc = await io.read(path.join(DIR, quelle + '.glb')); await doc.transform(dequantize());
  const root = doc.getRoot(), szene = root.listScenes()[0], buf = root.listBuffers()[0];
  const weg = n => { for (const c of n.listChildren()) weg(c); n.dispose(); }; weg(root.listNodes().find(n => n.getName() === 'turm'));
  await doc.transform(prune());
  // Breite: Netze in Weltkoordinaten rechnen, x strecken, Knoten nur noch mit Verschiebung
  const netze = root.listNodes().filter(n => n.getMesh()).map(n => ({ n, w: n.getWorldMatrix().slice() })), tris = [];
  for (const n of root.listNodes()) if (!n.getMesh()) { const t = n.getTranslation(); n.setTranslation([t[0] * BREITE, t[1], t[2]]); }
  for (const { n, w } of netze) {
    const eltern = n.getParentNode(), o = eltern ? eltern.getTranslation() : [0, 0, 0], mesh = doc.createMesh(n.getMesh().getName());
    for (const alt of n.getMesh().listPrimitives()) {
      const p = alt.clone(), pos = alt.getAttribute('POSITION'), nor = alt.getAttribute('NORMAL'), P = new Float32Array(pos.getCount() * 3), N = new Float32Array(pos.getCount() * 3), welt = [];
      for (let v = 0; v < pos.getCount(); v++) {
        const q = pos.getElement(v, []), x = [0, 1, 2].map(i => w[i] * q[0] + w[4 + i] * q[1] + w[8 + i] * q[2] + w[12 + i]); x[0] *= BREITE; welt.push(x); P.set(sub(x, o), v * 3);
        const m = nor.getElement(v, []), r = [0, 1, 2].map(i => w[i] * m[0] + w[4 + i] * m[1] + w[8 + i] * m[2]); r[0] /= BREITE; N.set(norm(r), v * 3);
      }
      p.setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(P).setBuffer(buf)); p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(N).setBuffer(buf)); p.setAttribute('TANGENT', null);
      mesh.addPrimitive(p);
      if (!eltern) { const ix = p.getIndices(), anz = ix ? ix.getCount() : pos.getCount(), m = i => { const x = welt[ix ? ix.getScalar(i) : i]; return [x[0] * K, (x[1] - BODEN) * K, x[2] * K]; }; for (let i = 0; i < anz; i += 3) tris.push([m(i), m(i + 1), m(i + 2)]); }
    }
    n.setMesh(mesh).setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]).setScale([1, 1, 1]);
  }
  return { doc, szene, buf, mess: messer(tris) };
}

// ---------- Eigene Formen ----------
const PIVOT = { schild: [0, 1.0, 2.6], sockel: [-1.34, 1.85, 2.1], ausleger: [-1.34, 2.23, 2.1], haken: [-1.34, 2.21, -4.46], stange: [0, 1.56, -4.52] };
const wand = (z, y) => 1.72 - Math.max(0, y - 1.6) * 0.14;   // linke Bordwand, leicht nach innen geneigt

function aufbau(b, fein) {
  const seg = fein ? 12 : 7;
  const auf = d => (z, y) => wand(z, y) + d;
  // Kampfraum: bündig links, rechts Platz für den Kran; schräge Front
  b.prisma([[-1.22, 1.15], [3.04, 1.15], [3.06, 1.27], [2.36, 2.4], [-0.82, 2.4], [-1.22, 2.06]], -0.93, wand, LACK, 0.045);
  // Vorderer Block rechts (trägt die Drehsäule) und Deck unter dem Ausleger (deckt auch den alten Drehkranz)
  b.prisma([[1.55, 1.15], [3.04, 1.15], [3.04, 1.3], [2.6, 1.85], [1.55, 1.85]], -1.75, -0.9, LACK, 0.035);
  b.kasten([-1.74, -0.9], [1.36, 1.52], [-1.3, 1.6], LACK);
  b.kasten([-0.93, 1.74], [1.36, 1.49], [-1.36, -1.18], SCHATTEN);
  // ---- Frontplatte: Koordinaten u = links, v = die Schräge hinauf, w = senkrecht zur Platte
  const L = Math.hypot(0.7, 1.13), ey = [0, 1.13 / L, -0.7 / L], ez = [0, 0.7 / L, 1.13 / L];
  b.rahmen = { o: [0, 1.27, 3.06], ex: [1, 0, 0], ey, ez };
  // Seilfenster der Hauptwinde: Rahmen, dunkle Öffnung, zwei Führungsrollen
  b.kasten([-0.2, 0.46], [0.16, 0.6], [-0.02, 0.07], LACK, 0.02);
  b.kasten([-0.08, 0.34], [0.25, 0.5], [0.06, 0.078], LOCH, 0);
  b.zyl([-0.09, 0.29, 0.095], [0.35, 0.29, 0.095], 0.038, STAHL, 8); b.zyl([-0.09, 0.47, 0.095], [0.35, 0.47, 0.095], 0.038, STAHL, 8);
  // runde Umlenkrolle darüber und Kasten daneben
  b.zyl([0.82, 0.92, -0.02], [0.82, 0.92, 0.08], 0.25, LACK, seg); b.ring([0.82, 0.92, 0.09], [0, 0, 1], 0.17, 0.028, STAHL, seg); b.zyl([0.82, 0.92, 0.07], [0.82, 0.92, 0.14], 0.06, STAHL, 8);
  b.kasten([-0.75, -0.3], [0.7, 1.08], [-0.02, 0.11], LACK, 0.025);
  if (fein) {
    b.kasten([-0.68, -0.37], [0.76, 1.02], [0.1, 0.125], SCHATTEN, 0);
    for (const x of [-0.45, 0.72]) b.ring([x, 0.14, 0.05], [1, 0, 0], 0.065, 0.02, STAHL, 8);
    b.weg([[0.13, 0.38, 0.08], [0.13, 0.1, 0.13], [-0.45, 0.14, 0.09]], 0.018, STAHL);
    for (const v of [0.62, 0.8]) b.weg([[1.15, v, 0.0], [1.15, v, 0.06], [1.5, v, 0.06], [1.5, v, 0]], 0.012, STAHL, 5);
  }
  // Scheinwerfer mit Schutzbügel an den Ecken
  for (const x of [1.42, -1.42]) {
    const v = x < 0 ? 0.3 : 0.3, w = x < 0 ? -0.04 : 0;
    b.kasten([x - 0.15, x + 0.15], [v, v + 0.22], [-0.04 + w, 0.13 + w], LACK, 0.02);
    b.zyl([x, v + 0.11, 0.11 + w], [x, v + 0.11, 0.15 + w], 0.075, LAMPE, 10);
    if (fein) b.weg([[x - 0.17, v + 0.02, 0.1 + w], [x - 0.17, v + 0.24, 0.2 + w], [x + 0.17, v + 0.24, 0.2 + w], [x + 0.17, v + 0.02, 0.1 + w]], 0.012, STAHL, 5);
  }
  b.rahmen = null;
  // Nebelmittelwerfer: zwei Viererreihen rechts vorn auf dem vorderen Block
  b.kasten([-0.94, -0.36], [2.0, 2.07], [2.36, 2.56], STAHL);
  b.kasten([-0.74, -0.56], [1.75, 2.02], [2.36, 2.5], LACK);
  for (let i = 0; i < (fein ? 8 : 4); i++) { const x = -0.86 + (i % 4) * 0.14, h = Math.floor(i / 4), p = [x, 2.06 + h * 0.07, 2.53 - h * 0.13]; b.zyl(p, add(p, [0, 0.13, 0.16]), 0.055, GRUEN, fein ? 8 : 5); b.zyl(add(p, [0, 0.128, 0.158]), add(p, [0, 0.14, 0.173]), 0.04, LOCH, 6); }
  // ---- Dach (2,40 m): Fahrerluke mit Winkelspiegeln, Kommandantenkuppel mit MG3, zweite Luke
  b.zyl([1.02, 2.39, 1.7], [1.02, 2.47, 1.7], 0.33, LACK, seg); b.zyl([1.02, 2.47, 1.7], [1.02, 2.5, 1.7], 0.24, SCHATTEN, seg);
  for (const [x, z] of [[0.7, 2.14], [1.02, 2.2], [1.34, 2.14]]) { b.kasten([x - 0.11, x + 0.11], [2.38, 2.5], [z - 0.07, z + 0.07], LACK, 0.02); b.kasten([x - 0.08, x + 0.08], [2.43, 2.475], [z + 0.065, z + 0.078], GLAS, 0); }
  const kx = 0.55, kz = 0.25;
  b.zyl([kx, 2.39, kz], [kx, 2.55, kz], 0.45, LACK, seg + 2, 0.42);
  b.zyl([kx, 2.55, kz], [kx, 2.61, kz], 0.27, LACK, seg); b.kasten([kx - 0.1, kx + 0.1], [2.6, 2.63], [kz - 0.03, kz + 0.03], STAHL, 0.005);
  for (let i = 0; i < 8; i++) { const w = (i + 0.5) / 8 * 2 * Math.PI, x = kx + 0.345 * Math.sin(w), z = kz + 0.345 * Math.cos(w); b.kasten([x - 0.055, x + 0.055], [2.54, 2.63], [z - 0.055, z + 0.055], LACK, 0.012); if (fein) b.kasten([x - 0.04, x + 0.04], [2.57, 2.61], [z + (Math.cos(w) > 0 ? 0.052 : -0.062), z + (Math.cos(w) > 0 ? 0.062 : -0.052)], GLAS, 0); }
  // MG3 auf Lafette vor der Kuppel (Oberkante 2,99 m)
  b.zyl([kx, 2.39, kz + 0.55], [kx, 2.82, kz + 0.55], 0.035, STAHL, 8);
  b.kasten([kx - 0.06, kx + 0.06], [2.81, 2.93], [kz + 0.28, kz + 0.82], GUMMI, 0.012);
  b.zyl([kx, 2.89, kz + 0.8], [kx, 2.89, kz + 1.42], 0.03, GUMMI, 8); b.zyl([kx, 2.89, kz + 1.4], [kx, 2.89, kz + 1.5], 0.042, STAHL, 8);
  b.kasten([kx - 0.05, kx + 0.05], [2.83, 2.9], [kz + 0.02, kz + 0.29], GUMMI, 0.012);
  b.kasten([kx + 0.05, kx + 0.2], [2.73, 2.9], [kz + 0.42, kz + 0.68], GRUEN, 0.012);
  b.kasten([kx - 0.03, kx + 0.03], [2.92, 2.99], [kz + 0.42, kz + 0.5], STAHL, 0.006);
  b.zyl([-0.2, 2.39, -0.45], [-0.2, 2.46, -0.45], 0.32, LACK, seg); b.kasten([-0.36, -0.04], [2.45, 2.48], [-0.48, -0.42], STAHL, 0.004);
  // Rundumleuchte, Antennen, Kästen und Griffe auf dem Dach
  b.zyl([-0.72, 2.38, -0.68], [-0.72, 2.66, -0.68], 0.025, STAHL, 6); b.zyl([-0.72, 2.66, -0.68], [-0.72, 2.77, -0.68], 0.065, ORANGE, 8, 0.05);
  for (const [x, z, h] of [[1.45, -0.72, 1.7], [-0.74, 1.95, 1.3]]) { b.zyl([x, 2.38, z], [x, 2.52, z], 0.055, STAHL, 8); b.weg([[x, 2.5, z], [x, 2.5 + h * 0.6, z - 0.04], [x, 2.5 + h, z - 0.14]], 0.011, GUMMI, 4); }
  b.kasten([1.1, 1.52], [2.39, 2.51], [0.55, 1.15], LACK, 0.025);
  b.kasten([-0.7, -0.15], [2.39, 2.47], [0.75, 1.35], LACK, 0.02);
  if (fein) for (const [x, z0, z1] of [[1.57, -0.5, 0.35], [-0.84, -0.3, 0.6], [1.57, 1.3, 2.0]]) b.weg([[x, 2.39, z0], [x, 2.48, z0], [x, 2.48, z1], [x, 2.39, z1]], 0.014, STAHL, 5);
  // ---- linke Bordwand: zwei Luken mit Scharnieren, Lüftungsklappe, Kotflügelleiste
  for (const [z0, z1] of [[1.12, 1.82], [-0.32, 0.38]]) {
    b.prisma([[z0, 1.72], [z1, 1.72], [z1, 2.24], [z1 - 0.08, 2.31], [z0 + 0.08, 2.31], [z0, 2.24]], auf(-0.04), auf(0.035), LACK, 0.012);
    if (fein) {
      for (const y of [1.84, 2.14]) b.kasten([wand(0, y) + 0.02, wand(0, y) + 0.065], [y - 0.035, y + 0.035], [z0 - 0.06, z0 + 0.12], STAHL, 0.008);
      const x = wand(0, 2.0); b.weg([[x + 0.03, 2.0, z1 - 0.2], [x + 0.09, 2.0, z1 - 0.2], [x + 0.09, 2.0, z1 - 0.06], [x + 0.03, 2.0, z1 - 0.06]], 0.012, STAHL, 5);
    }
  }
  b.prisma([[-1.02, 1.78], [-0.68, 1.78], [-0.68, 2.08], [-1.02, 2.08]], auf(-0.04), auf(0.02), LACK, 0.008);
  for (let i = 0; i < (fein ? 4 : 0); i++) { const y = 1.82 + i * 0.065; b.prisma([[-0.99, y], [-0.71, y], [-0.71, y + 0.028], [-0.99, y + 0.028]], auf(0), auf(0.028), LOCH, 0); }
  // Gliederung wie auf den Fotos: Haltestange oben, Kantenleisten, Staukästen mit Deckel und Verschluss über der Kette, Werkzeug zwischen den Luken
  const leiste = (z0, z1, y0, y1, d, farbe) => b.prisma([[z0, y0], [z1, y0], [z1, y1], [z0, y1]], auf(-0.02), auf(d), farbe, 0);
  leiste(-1.2, 2.55, 1.585, 1.62, 0.048, SCHATTEN);   // Trittkante
  for (const z of [-0.6, 0.98, 2.03]) leiste(z, z + 0.035, 1.64, 2.36, 0.022, SCHATTEN);   // senkrechte Plattenstöße
  for (const [z0, z1] of [[-1.18, -0.42], [-0.34, 0.46], [0.54, 1.4], [1.48, 2.24], [2.32, 2.94]]) {
    b.kasten([1.66, 1.75], [1.18, 1.54], [z0, z1], LACK, 0.02);
    if (fein) { leiste(z0, z1, 1.46, 1.475, 0.042, LOCH); for (const z of [z0 + 0.16, z1 - 0.16]) b.kasten([1.74, 1.768], [1.41, 1.5], [z - 0.022, z + 0.022], STAHL, 0); }
  }
  for (const z of [-0.88, 0.66, 2.55]) b.kasten([1.7, 1.758], [1.56, 1.6], [z - 0.03, z + 0.03], ORANGE, 0);   // Umrissleuchten
  if (fein) {
    const stange = (y, z0, z1) => { const x = wand(0, y); b.weg([[x, y, z0], [x + 0.045, y, z0 + 0.03], [x + 0.045, y, z1 - 0.03], [x, y, z1]], 0.012, STAHL, 4); };
    stange(2.35, -0.72, 0.9); stange(2.35, 1.1, 2.2); stange(1.7, -0.3, 0.36); stange(1.7, 1.15, 1.8);
    for (const [y, z0, z1] of [[1.86, 0.44, 0.92], [2.02, 0.44, 0.92]]) { const x = wand(0, y) + 0.028; b.zyl([x, y, z0], [x, y, z1], 0.018, ROST, 5); for (const z of [z0 + 0.08, z1 - 0.1]) b.kasten([x - 0.04, x + 0.022], [y - 0.028, y + 0.028], [z - 0.016, z + 0.016], STAHL, 0); }   // Brechstange, Stiel
    b.kasten([1.66, 1.715], [1.96, 2.08], [0.9, 1.02], STAHL, 0);   // Vorschlaghammer
    for (const [z, y] of [[2.28, 1.92], [2.34, 1.74], [-0.54, 1.9]]) b.weg([[wand(0, y), y, z], [wand(0, y) + 0.05, y, z], [wand(0, y) + 0.05, y - 0.11, z], [wand(0, y), y - 0.11, z]], 0.011, STAHL, 4);   // Trittbügel
    // Rückspiegel vorn links
    b.weg([[1.55, 1.95, 2.55], [1.68, 2.2, 2.75], [1.7, 2.3, 2.76]], 0.012, STAHL, 4); b.kasten([1.63, 1.765], [2.28, 2.54], [2.73, 2.79], GUMMI, 0);
  }
  // Staukästen und Gerät rechts an der Aufbauwand (unter dem Ausleger, höchstens 1,90 m)
  b.kasten([-1.2, -0.92], [1.5, 1.9], [-1.1, -0.2], LACK, 0.025); b.kasten([-1.3, -0.92], [1.5, 1.82], [0.0, 0.7], LACK, 0.025);
  if (fein) {
    for (const z of [-0.95, -0.35, 0.15, 0.55]) b.kasten([-1.33, -1.18], [1.74, 1.8], [z - 0.02, z + 0.02], STAHL, 0.004);
    for (const r of [0.19, 0.155, 0.12]) b.ring([-1.45, 1.54, 1.15], [0, 1, 0], r, 0.022, ROST, 9);   // Seilrolle
    b.zyl([-1.62, 1.54, -1.1], [-1.62, 1.54, 0.4], 0.022, ROST, 6); b.kasten([-1.7, -1.54], [1.515, 1.55], [0.38, 0.68], STAHL, 0.006);   // Spaten
    b.zyl([-1.48, 1.538, -1.1], [-1.48, 1.538, -0.1], 0.02, ROST, 6); b.kasten([-1.55, -1.37], [1.515, 1.57], [-0.1, 0.03], STAHL, 0.006);   // Axt
  }
  for (const s of [1, -1]) b.kasten([s * 0.82 - 0.16, s * 0.82 + 0.16], [0.84, 1.14], [2.45, 2.9], LACK, 0.03);   // Lager der Schildarme am Bug
}

function heck(b, mess, fein) {
  const deck = (x, z) => mess.oben(x, z);
  // großer Staukasten links hinten (grün, mit Deckelrand und Zurrgurten)
  b.kasten([0.5, 1.62], [1.45, 2.16], [-2.64, -1.24], GRUEN, 0.04); b.kasten([0.48, 1.64], [2.14, 2.24], [-2.66, -1.22], GRUEN, 0.025);
  if (fein) {
    for (const z of [-2.29, -1.59]) { b.kasten([0.47, 1.65], [2.23, 2.255], [z - 0.035, z + 0.035], GUMMI, 0.004); for (const x of [0.485, 1.635]) b.kasten([x - 0.015, x + 0.015], [1.6, 2.2], [z - 0.035, z + 0.035], GUMMI, 0.004); }
    for (const z of [-2.44, -1.94, -1.44]) b.kasten([1.615, 1.645], [1.7, 1.98], [z - 0.12, z + 0.12], GRUEN, 0.008);
  }
  // Ablage für das Ersatztriebwerk: Rahmen mit Gitter auf vier Füßen über dem Motordeck
  const y = Math.max(deck(-0.3, -3.6), deck(0.6, -3.6)) + 0.14, x0 = -0.78, x1 = 1.15, z0 = -4.22, z1 = -3.08;
  for (const z of [z0, z1 - 0.09]) b.kasten([x0, x1], [y, y + 0.08], [z, z + 0.09], LACK);
  for (const x of [x0, x1 - 0.09, (x0 + x1) / 2 - 0.045]) b.kasten([x, x + 0.09], [y - 0.01, y + 0.07], [z0 + 0.05, z1 - 0.05], LACK);
  for (const x of [x0 + 0.05, x1 - 0.14]) for (const z of [z0 + 0.03, z1 - 0.12]) b.kasten([x, x + 0.09], [deck(x, z) - 0.04, y + 0.02], [z, z + 0.09], STAHL);
  for (let i = 0; i < (fein ? 11 : 4); i++) { const z = z0 + 0.12 + i * (fein ? 0.082 : 0.24); b.kasten([x0 + 0.03, x1 - 0.03], [y + 0.015, y + 0.04], [z, z + (fein ? 0.028 : 0.09)], STAHL, 0); }
  // Motordeck: Lüfterring neben dem Staukasten und quer liegendes Rohr
  const ly = deck(-0.55, -2.35);
  b.zyl([-0.55, ly - 0.03, -2.35], [-0.55, ly + 0.07, -2.35], 0.38, LACK, fein ? 16 : 8); b.zyl([-0.55, ly + 0.06, -2.35], [-0.55, ly + 0.08, -2.35], 0.3, LOCH, fein ? 16 : 8);
  if (fein) for (let i = -2; i <= 2; i++) b.kasten([-0.81, -0.29], [ly + 0.075, ly + 0.095], [-2.36 + i * 0.11, -2.33 + i * 0.11], STAHL, 0);
  { const z = -2.88, yy = deck(-0.4, z) + 0.08; b.zyl([-1.6, yy, z], [0.4, yy, z], 0.06, GRUEN, 8); for (const x of [-1.2, 0]) b.kasten([x - 0.04, x + 0.04], [yy - 0.11, yy + 0.07], [z - 0.07, z + 0.07], STAHL); }
  // Stütze für den Ausleger: zwei Pfosten und Auflage mit Gummi
  for (const x of [-1.6, -1.14]) b.kasten([x - 0.04, x + 0.06], [deck(x + 0.01, -3.6) - 0.04, 2.04], [-3.65, -3.53], STAHL);
  b.kasten([-1.66, -1.02], [1.98, 2.05], [-3.68, -3.5], LACK); b.kasten([-1.55, -1.13], [2.04, 2.075], [-3.66, -3.52], GUMMI, 0.005);
  if (fein) {
    // Abschleppseile auf dem linken Deck, Schäkelreihe am Heck, Kanister
    for (const x of [1.68, 1.57]) { const pk = [-4.05, -3.55, -3.05].map((z, i) => [x + (i === 1 ? 0.02 : 0), deck(x, z) + 0.022, z]); b.weg(pk, 0.022, ROST); b.ring(pk[0], [0, 1, 0], 0.055, 0.018, STAHL, 6); b.ring(pk.at(-1), [0, 1, 0], 0.055, 0.018, STAHL, 6); }
    for (let i = 0; i < 6; i++) { const x = -0.7 + i * 0.16, z = -4.32, yy = deck(x, z); b.zyl([x, yy - 0.02, z], [x, yy + 0.2, z], 0.055, STAHL, 8); b.ring([x, yy + 0.23, z], [0, 0, 1], 0.04, 0.012, STAHL, 6); }
    for (let i = 0; i < 3; i++) { const x = -1.6 + i * 0.2, z = -2.45, yy = deck(x, z); b.kasten([x - 0.08, x + 0.08], [yy - 0.01, yy + 0.3], [z - 0.17, z + 0.17], GRUEN, 0.03); b.kasten([x - 0.04, x + 0.04], [yy + 0.29, yy + 0.34], [z - 0.08, z + 0.08], GRUEN, 0.01); }
  }
  // ---- Heckwand: Warntafeln rot-weiß, Rückleuchten, Kennzeichen, Halter der Schleppstangen, Kupplung
  for (const s of [1, -1]) {
    const x = s * 1.42, z = Math.min(mess.heck(x, 1.0), mess.heck(x, 1.15));
    b.kasten([x - 0.23, x + 0.23], [0.63, 1.11], [z - 0.06, z + 0.03], GUMMI, 0.008);
    const h = 0.42, w = 0.4, zz = z - 0.066, xa = x - w / 2, ya = 0.66, B = 0.13;   // Schrägstreifen
    const schneide = (p, f, v) => { const aus = []; for (let k = 0; k < p.length; k++) { const a = p[k], c = p[(k + 1) % p.length], fa = f(a) - v, fc = f(c) - v; if (fa >= 0) aus.push(a); if (fa * fc < 0) aus.push([a[0] + (c[0] - a[0]) * fa / (fa - fc), a[1] + (c[1] - a[1]) * fa / (fa - fc)]); } return aus; };
    for (let i = -4; i < 4; i++) {
      const d = p => (p[0] - x) * -s + (p[1] - ya - h / 2), teil = schneide(schneide([[xa, ya], [xa + w, ya], [xa + w, ya + h], [xa, ya + h]], d, i * B), p => -d(p), -(i + 1) * B);
      for (let k = 1; k + 1 < teil.length; k++) b.dreieck([teil[0][0], teil[0][1], zz], [teil[k][0], teil[k][1], zz], [teil[k + 1][0], teil[k + 1][1], zz], i & 1 ? ROT : WEISS, [x, ya, zz + 1]);
    }
    const zl = mess.heck(s * 1.45, 1.3);
    b.kasten([s * 1.45 - 0.17, s * 1.45 + 0.17], [1.21, 1.33], [zl - 0.05, zl + 0.02], GUMMI, 0.008);
    for (const dx of [-0.08, 0.08]) b.zyl([s * 1.45 + dx, 1.27, zl - 0.04], [s * 1.45 + dx, 1.27, zl - 0.065], 0.045, ROT, 8);
    const zr = mess.heck(s * 0.85, 1.05);
    b.ring([s * 0.85, 0.95, zr - 0.05], [1, 0, 0], 0.08, 0.026, STAHL, 8); b.kasten([s * 0.85 - 0.05, s * 0.85 + 0.05], [0.96, 1.14], [zr - 0.05, zr + 0.03], STAHL);
  }
  const zk = mess.heck(0.45, 1.3); b.kasten([0.24, 0.72], [1.2, 1.34], [zk - 0.025, zk + 0.01], WEISS, 0.004);
  const zm = mess.heck(0, 0.95); b.kasten([-0.18, 0.18], [0.82, 1.08], [zm - 0.09, zm + 0.02], STAHL, 0.02); b.ring([0, 0.86, zm - 0.12], [0, 1, 0], 0.07, 0.025, STAHL, 8);
  for (const x of [-0.95, 0.95]) { const z = Math.min(mess.heck(x, 1.45), mess.heck(x, 1.5)); b.kasten([x - 0.07, x + 0.07], [1.4, 1.72], [-4.49, z + 0.04], STAHL); }
}

function schleppstange(b, fein) {
  for (const y of [1.47, 1.66]) {
    const z = -4.54;
    b.zyl([-1.6, y, z], [1.6, y, z], 0.052, GRUEN, fein ? 10 : 6);
    for (const s of [1, -1]) { b.ring([s * 1.66, y, z], [0, 1, 0], 0.07, 0.028, STAHL, fein ? 10 : 6); b.zyl([s * 1.38, y, z], [s * 1.56, y, z], 0.068, STAHL, 8); }
    b.zyl([-0.12, y, z], [0.12, y, z], 0.066, STAHL, 8);
  }
  for (const x of [-0.95, 0.95]) b.kasten([x - 0.035, x + 0.035], [1.42, 1.72], [-4.615, -4.59], GUMMI, 0.004);
}

// Räumschild: gewölbtes Blatt, Seitenwangen, Schneide, Öse, Warnstreifen, Arme (Meter, Fahrstellung)
const SCHILD_NAH = 0.45;
function schild(b, fein) {
  const F = [[4.39, 0.62], [4.27, 0.78], [4.22, 1.04], [4.27, 1.29], [4.40, 1.50]], B = F.map(([z, y]) => [z - 0.11, y]), W = 1.64;
  b.rahmen = { o: [0, 0, -SCHILD_NAH], ex: [1, 0, 0], ey: [0, 1, 0], ez: [0, 0, 1] };   // Blatt 0,45 m näher an den Bug (Fotos: dicht davor)
  for (let i = 0; i + 1 < F.length; i++) {
    const m = [0, (F[i][1] + F[i + 1][1]) / 2, (F[i][0] + B[i][0] + F[i + 1][0] + B[i + 1][0]) / 4];
    for (const L of [F, B]) b.viereck([-W, L[i][1], L[i][0]], [W, L[i][1], L[i][0]], [W, L[i + 1][1], L[i + 1][0]], [-W, L[i + 1][1], L[i + 1][0]], LACK, m);
    const wange = [[B[i][0] - 0.02, B[i][1]], [F[i][0] + 0.045, F[i][1]], [F[i + 1][0] + 0.045, F[i + 1][1]], [B[i + 1][0] - 0.02, B[i + 1][1]]];
    b.prisma(wange, W - 0.005, 1.71, LACK, 0); b.prisma(wange, -1.71, -W + 0.005, LACK, 0);
  }
  for (const [i, s] of [[0, 1], [F.length - 1, -1]]) b.viereck([-W, F[i][1], F[i][0]], [W, F[i][1], F[i][0]], [W, B[i][1], B[i][0]], [-W, B[i][1], B[i][0]], LACK, [0, F[i][1] + s, F[i][0]]);
  b.kasten([-1.71, 1.71], [1.49, 1.545], [4.27, 4.43], LACK);
  b.prisma([[3.92, 0.78], [4.14, 0.68], [4.17, 1.36], [4.02, 1.3]], -1.56, 1.56, LACK, 0.025);   // Hohlkasten hinter dem Blatt                                       // Oberkante
  b.prisma([[4.3, 0.62], [4.415, 0.62], [4.44, 0.655], [4.36, 0.73], [4.3, 0.71]], -1.715, 1.715, STAHL, 0.006);   // Schneide
  // Warnstreifen rot-weiß an der Oberkante
  const n = 22, za = 4.284, zb = 4.413, ya = 1.30, yb = 1.49, br = 3.28 / n;
  for (let i = 0; i < n; i++) { const x = -1.64 + i * br, q = x + br; b.viereck([x, ya, za], [Math.min(1.64, q), ya, za], [Math.min(1.64, q + 0.09), yb, zb], [Math.min(1.64, x + 0.09), yb, zb], i & 1 ? ROT : WEISS, [x, ya, za - 1]); }
  // Zugöse in der Mitte
  b.kasten([-0.16, 0.16], [0.89, 1.17], [4.18, 4.29], LACK, 0.02); b.ring([0, 0.93, 4.33], [1, 0, 0], 0.085, 0.03, STAHL, fein ? 12 : 8);
  if (fein) for (const x of [-1.2, -0.45, 0.45, 1.2]) b.prisma([[3.88, 0.76], [4.14, 0.66], [4.17, 1.38], [4.01, 1.33]], x - 0.035, x + 0.035, SCHATTEN, 0.006);   // Rippen hinten
  b.rahmen = null;
  // zwei Arme vom Bug zum Schild, Hubstreben und Querrohr
  for (const s of [1, -1]) {
    const x = s * 0.82;
    b.prisma([[2.6, 0.9], [2.72, 0.84], [3.55, 0.76], [3.55, 1.06], [3.32, 1.06], [2.62, 1.12]], x - 0.09, x + 0.09, LACK, 0.02);
    b.zyl([x - 0.13, PIVOT.schild[1], PIVOT.schild[2]], [x + 0.13, PIVOT.schild[1], PIVOT.schild[2]], 0.1, STAHL, fein ? 8 : 6);
    b.zyl([s * 0.62, 1.0, 3.12], [s * 0.62, 1.18, 3.55], 0.055, STAHL, 8);
  }
  b.zyl([-0.8, 0.82, 3.3], [0.8, 0.82, 3.3], 0.07, STAHL, 8);
}

function sockel(b, fein) {   // Drehsäule: Koordinaten relativ zu PIVOT.sockel
  const s = fein ? 14 : 8;
  b.zyl([0, -0.06, 0], [0, 0.12, 0], 0.43, LACK, s, 0.43, 2); b.zyl([0, 0.11, 0], [0, 0.19, 0], 0.39, STAHL, s, 0.37, 2);
  for (const x of [-0.39, 0.25]) b.prisma([[-0.5, 0.17], [0.5, 0.17], [0.27, 0.6], [-0.23, 0.6]], x, x + 0.14, LACK, 0.02);
  b.kasten([-0.25, 0.25], [0.12, 0.27], [0.14, 0.46], LACK);
  b.zyl([-0.43, 0.39, 0], [0.43, 0.39, 0], 0.12, STAHL, fein ? 10 : 6);
  if (fein) {
    for (const x of [-0.41, 0.41]) b.zyl([x - 0.03, 0.39, 0], [x + 0.03, 0.39, 0], 0.16, SCHATTEN, 10);
    for (const x of [-0.2, 0.2]) { b.zyl([x, 0.12, -0.5], [x, 0.3, -0.24], 0.07, LACK, 8); b.zyl([x, 0.3, -0.24], [x, 0.38, -0.12], 0.045, STAHL, 6); }   // Hubzylinder
    for (let i = 0; i < 8; i++) { const w = (i + 0.5) / 8 * 2 * Math.PI, x = 0.405 * Math.cos(w), z = 0.405 * Math.sin(w); b.kasten([x - 0.028, x + 0.028], [0.1, 0.15], [z - 0.028, z + 0.028], STAHL, 0); }   // Schrauben am Drehkranz
  }
}

const auslegerHB = z => z > -1.2 ? 0.23 : 0.23 - (-z - 1.2) / 5.25 * 0.07;   // halbe Breite des Auslegers
function ausleger(b, fein) {   // Koordinaten relativ zur Kippachse, Ausleger zeigt nach −z
  const hw = auslegerHB;
  b.prisma([[0.3, -0.17], [0.3, 0.15], [-0.15, 0.2], [-1.2, 0.23], [-6.45, 0.14], [-6.45, -0.13], [-1.2, -0.22]], z => -hw(z), z => hw(z), LACK, 0.03);
  b.prisma([[-1.2, 0.215], [-3.5, 0.175], [-3.5, 0.215], [-1.2, 0.255]], z => -hw(z) * 0.75, z => hw(z) * 0.75, LACK, 0.008);   // Verstärkung oben
  for (const [z, l, h] of [[-1.85, 0.42, 0.14], [-2.75, 0.42, 0.13], [-4.35, 0.5, 0.11], [-5.25, 0.42, 0.1]]) for (const s of [1, -1])   // Langlöcher beidseits
    b.prisma([[z - l / 2, 0], [z - l / 2 + h / 2, -h / 2], [z + l / 2 - h / 2, -h / 2], [z + l / 2, 0], [z + l / 2 - h / 2, h / 2], [z - l / 2 + h / 2, h / 2]], zz => s * hw(zz) - 0.01, zz => s * hw(zz) + 0.01, LOCH, 0);
  for (const x of [-0.17, 0.11]) b.prisma([[-6.34, -0.14], [-6.34, 0.17], [-6.6, 0.19], [-6.72, 0.06], [-6.68, -0.14]], x, x + 0.06, LACK, 0.012);   // Kopf
  b.zyl([-0.105, -0.02, -6.56], [0.105, -0.02, -6.56], 0.15, STAHL, fein ? 14 : 8); b.zyl([-0.2, -0.02, -6.56], [0.2, -0.02, -6.56], 0.035, STAHL, 8);
  // Hubzylinder unter dem Fuß
  b.zyl([0, -0.27, -0.45], [0, -0.28, -1.15], 0.085, LACK, fein ? 10 : 6); b.zyl([0, -0.28, -1.15], [0, -0.27, -1.6], 0.052, STAHL, 8); b.kasten([-0.1, 0.1], [-0.31, -0.19], [-1.72, -1.56], STAHL);
  b.kasten([-0.1, 0.1], [-0.33, -0.14], [-0.5, -0.36], STAHL);
  if (fein) { b.weg([[0.1, 0.21, 0.1], [0.1, 0.27, -1.2], [0.07, 0.17, -5.4], [0.05, 0.15, -6.5]], 0.012, GUMMI, 5); for (const z of [-0.6, -3.9]) b.kasten([-0.12, 0.12], [0.15, 0.27], [z - 0.05, z + 0.05], STAHL, 0.006); }
}

function haken(b, fein) {   // relativ zum Ablaufpunkt an der Seilrolle
  for (const x of [-0.06, 0.06]) b.zyl([x, 0.02, -0.06], [x, -0.2, -0.04], 0.011, GUMMI, 5);
  b.prisma([[-0.12, -0.16], [0.05, -0.16], [0.05, -0.3], [0.01, -0.36], [-0.08, -0.36], [-0.12, -0.3]], -0.12, 0.12, STAHL, 0.02);
  b.zyl([-0.13, -0.23, -0.035], [0.13, -0.23, -0.035], 0.035, ORANGE, 8);
  b.ring([0, -0.42, -0.035], [1, 0, 0], 0.058, 0.025, ROST, fein ? 10 : 6);
}

// ---------- Zusammenbauen ----------
async function bueffel(quelle, ziel, fein) {
  const { doc, szene, buf, mess } = await wanne(quelle);
  const tex = doc.createTexture('tarn_bueffel').setImage(await natoTextur(512, { zellen: 24, farben: [['#3e5027', 0.48], ['#4b3e2f', 0.32], ['#1f231a', 0.2]] })).setMimeType('image/png');
  const mat = {
    lack: doc.createMaterial('bueffel_lack').setBaseColorTexture(tex).setRoughnessFactor(0.85).setMetallicFactor(0.1),
    teile: doc.createMaterial('bueffel_teile').setRoughnessFactor(0.7).setMetallicFactor(0.25),
    licht: doc.createMaterial('bueffel_licht').setRoughnessFactor(0.45).setMetallicFactor(0),
  };
  const acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buf);
  // Bau (Meter) → Netz in Modelleinheiten; null = der Meter-Punkt, der im Netz der Ursprung wird
  const URSPRUNG = [0, -BODEN * K, 0], NULLPUNKT = [0, 0, 0];   // Modellursprung (Formen in Fahrzeugkoordinaten) bzw. Drehpunkt (Formen relativ gezeichnet)
  const netz = (name, bau, nullpunkt) => {
    const mesh = doc.createMesh(name), o = modell(nullpunkt);
    for (const [art, L] of Object.entries(bau.m)) {
      const P = new Float32Array(L.P.length); for (let i = 0; i < L.P.length; i += 3) P.set(sub(modell(L.P.slice(i, i + 3)), o), i);
      mesh.addPrimitive(doc.createPrimitive().setMaterial(mat[art]).setAttribute('POSITION', acc('VEC3', P)).setAttribute('NORMAL', acc('VEC3', new Float32Array(L.N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(L.T))).setAttribute('COLOR_0', acc('VEC4', new Float32Array(L.C))));
    }
    return doc.createNode(name).setMesh(mesh);
  };
  const bauen = (f, ...a) => { const b = new Bau(!fein); f(b, ...a); return b; };
  const fest = new Bau(!fein); aufbau(fest, fein); heck(fest, mess, fein);
  const aufbauKnoten = doc.createNode('aufbau'); aufbauKnoten.addChild(netz('aufbau_netz', fest, URSPRUNG)); szene.addChild(aufbauKnoten);
  // Gelenke: Knoten am Drehpunkt (relativ zum Eltern-Drehpunkt), Netz im Kind
  const gelenk = (name, eltern, verschiebung, bau, nullpunkt) => { const k = doc.createNode(name).setTranslation(verschiebung); k.addChild(netz(name + '_netz', bau, nullpunkt)); eltern.addChild(k); return k; };
  const rel = (a, b) => sub(a, b).map(v => v / K);
  gelenk('schild', szene, modell(PIVOT.schild), bauen(schild, fein), PIVOT.schild);
  gelenk('schleppstange', szene, modell(PIVOT.stange), bauen(schleppstange, fein), PIVOT.stange);
  const sk = gelenk('kran_drehsockel', szene, modell(PIVOT.sockel), bauen(sockel, fein), NULLPUNKT);
  const ak = gelenk('kran_ausleger', sk, rel(PIVOT.ausleger, PIVOT.sockel), bauen(ausleger, fein), NULLPUNKT);
  gelenk('kran_haken', ak, rel(PIVOT.haken, PIVOT.ausleger), bauen(haken, fein), NULLPUNKT);

  // Eisernes Kreuz: linke Bordwand und beide Seiten des Auslegers
  const ktex = doc.createTexture('abz_bueffel').setImage(await sharp(Buffer.from(SVG_KREUZ)).png().toBuffer()).setMimeType('image/png');
  const kmat = doc.createMaterial('abzeichen').setBaseColorTexture(ktex).setAlphaMode('MASK').setAlphaCutoff(0.5).setRoughnessFactor(0.9).setMetallicFactor(0).setDoubleSided(true);
  const kreuzBild = (an, ecken, seite) => {   // ecken (Modelleinheiten, relativ zum Knoten): unten z−, unten z+, oben z+, oben z−
    const uv = seite > 0 ? [1, 1, 0, 1, 0, 0, 1, 0] : [0, 1, 1, 1, 1, 0, 0, 0];
    const p = doc.createPrimitive().setMaterial(kmat).setAttribute('POSITION', acc('VEC3', new Float32Array(ecken.flat()))).setAttribute('NORMAL', acc('VEC3', new Float32Array([0, 1, 2, 3].flatMap(() => [seite, 0, 0])))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(uv)))
      .setIndices(acc('SCALAR', new Uint16Array(seite > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3])));
    an.addChild(doc.createNode('abzeichen').setMesh(doc.createMesh('abzeichen').addPrimitive(p)));
  };
  {
    const g = 0.19, z = 0.74, y = 2.02, x = yy => wand(0, yy) + 0.006;
    kreuzBild(aufbauKnoten, [[x(y - g), y - g, z - g], [x(y - g), y - g, z + g], [x(y + g), y + g, z + g], [x(y + g), y + g, z - g]].map(modell), 1);
    for (const s of [1, -1]) { const zz = -3.55, h = 0.15, xx = s * (auslegerHB(zz) + 0.008); kreuzBild(ak, [[xx, -h, zz - h], [xx, -h, zz + h], [xx, h, zz + h], [xx, h, zz - h]].map(p => p.map(v => v / K)), s); }
  }
  doc.getRoot().getAsset().copyright = 'Bergepanzer 3 Büffel, auf Basis von „Leopard 2A6“ von Usman Zia (https://sketchfab.com/3d-models/ba8c803d981f45b092b5dc0440d959e4), CC BY 4.0, bearbeitet';
  await doc.transform(prune(), dedup());
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 82, resize: fein ? [512, 512] : [256, 256], pattern: /^(tarn_|abz_)/ }), meshopt({ encoder: MeshoptEncoder, level: fein ? 'medium' : 'high' }));
  const datei = path.join(DIR, ziel + '.glb'); await io.write(datei, doc);
  let tri = 0, alt = 0; szene.traverse(n => { for (const p of n.getMesh()?.listPrimitives() ?? []) { const t = (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3; tri += t; if (/^(netz_|schnitt|rail|Leapord)/.test(n.getName())) alt += t; } });
  const bb = getBounds(szene), m = (v, i) => ((i === 1 ? v - BODEN : v) * K).toFixed(2);
  console.log(`${ziel}: ${Math.round(tri)} Dreiecke (Leopard-Teile ${alt}, neu ${Math.round(tri - alt)}), ${(fs.statSync(datei).size / 1024).toFixed(0)} KB; Meter x ${m(bb.min[0], 0)}..${m(bb.max[0], 0)} y ${m(bb.min[1], 1)}..${m(bb.max[1], 1)} z ${m(bb.min[2], 2)}..${m(bb.max[2], 2)}`);
}

await bueffel('leopard', 'bueffel', true);
await bueffel('leopard_lod', 'bueffel_lod', false);
