// 26.12. Umkämpfte Plätze (gemeinsam/kampfplatz.mjs): Schutt am Fuß der Wände, Sandsäcke vor Erdgeschossfenstern, Scherben und Hausrat auf dem Boden. Aufruf: client/kriegsschaden.mjs setzen().
// Nur Optik und überall niedrig: Hügel höchstens HOCH m, Sandsäcke nur flach an der Wand (dahinter steht niemand) – es entsteht keine Deckung, die Schüsse nicht aufhält.
// Alles fest aus der Saat der Linie, also bei allen gleich; Sparmodus: weniger Kleinteile, dieselben Hügel und Säcke.
import * as THREE from 'three';
import { hash01 } from '../gemeinsam/front.mjs';
import { kampfplatzSchaden } from '../gemeinsam/kampfplatz.mjs';
import { trummerFormen, teileMaterial, schuttMaterial } from './truemmerformen.mjs';
import { sackVarianten, juteMaterial, SACK } from './sandsack.mjs';

// Einschlagstellen auf freiem Boden: flacher, dunkler Erdfleck mit Klumpen und Splittern ringsum (Raster FELD m, Anteil FELD_JE)
const FELD = 9, FELD_JE = 0.42, WEIT = 3.4;
export const HOCH = 0.26, SCHRITT = 1.15, TUER_FREI = 1.5, SACK_LAGE = 0.104;
// Kleinteile je Meter Wandfuß [Form, Anteil, kleinste/größte Größe, weitester Abstand von der Wand (m), kippt (rad), Einsinken (Anteil der Höhe)]
const ARTEN = [['stein', 0.34, 0.7, 1.7, 2.6, 3, 0.3], ['brocken', 0.2, 0.35, 0.95, 1.9, 0.5, 0.35], ['ziegel', 0.24, 0.85, 1.05, 2.4, 0.35, 0.2], ['splitter', 0.09, 0.8, 1.3, 3.2, 0.1, 0.1], ['scherbe', 0.13, 0.6, 1.5, 1.6, 0.06, 0]];
const JE_M = 5.5, HAUSRAT = ['stuhl', 'koffer', 'topf', 'buch', 'papier', 'papier', 'fetzen', 'kleidung', 'matratze', 'tuer', 'fernseher', 'brett', 'blech', 'kabel'], HAUSRAT_JE = 0.1;

// Wandabschnitte mit freiem Boden davor: [{ x, z, nx, nz, ux, uz, nr, st }] alle SCHRITT m (Fußpunkt auf der Wand, n nach außen)
export function wandfuss({ grund, tueren = [], grundAn, blockiert = () => false }) {
  const aus = [];
  (grund ?? []).forEach((ring, nr) => {
    if (!ring?.length || !ring.some(p => kampfplatzSchaden(p[0], p[1]) > 0.3)) return;
    let fl = 0; ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; fl += a[0] * b[1] - b[0] * a[1]; });
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez); if (l < 1.2) return;
      const ux = ex / l, uz = ez / l, s = Math.sign(fl) || 1, nx = uz * s, nz = -ux * s, n = Math.floor(l / SCHRITT);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) * l / n, x = a[0] + ux * t, z = a[1] + uz * t, st = kampfplatzSchaden(x, z);
        if (st < 0.3 || grundAn(x + nx * 0.7, z + nz * 0.7) >= 0 || tueren.some(q => Math.hypot(q.x - x, q.z - z) < TUER_FREI) || blockiert(x + nx * 0.75, z + nz * 0.75, 0.2)) continue;
        aus.push({ x, z, nx, nz, ux, uz, nr, st });
      }
    });
  });
  return aus;
}
// Verteilung (ohne Zeichnen, für Tests): haufen [{ x, z, r, h, w, ziegel }], teile { form: [{ x, z, g, w, kx, kz, ein }] }, saecke [{ x, z, w, lage, v }]
export function kampfschuttPlanen({ fuss, fenster = [], saat = 0, sparen = false, frei = () => true, rahmen = null }) {
  const haufen = [], teile = {}, saecke = [], erde = [], dazu = (art, p) => (teile[art] ??= []).push(p), H = (a, b) => hash01(a, b, saat + 401);
  fuss.forEach((p, i) => {
    const wolke = 0.5 + 0.5 * Math.sin(p.x * 0.55 + p.nr * 1.7) * Math.cos(p.z * 0.47 + saat), dicht = p.st * (0.25 + 0.95 * wolke);   // Schutt liegt in Gruppen, nicht als gleichmäßiger Streifen
    if (H(i, 1) < dicht * 0.95) { const r = 0.65 + 0.65 * H(i, 2) * (0.5 + dicht), d = r * 0.3 + 0.12; haufen.push({ x: p.x + p.nx * d, z: p.z + p.nz * d, r, h: Math.min(HOCH, 0.07 + 0.2 * H(i, 3) * dicht), w: -Math.atan2(p.uz, p.ux) + (H(i, 4) - 0.5) * 0.5, ziegel: H(p.nr, 5) < 0.6 }); }
    const n = Math.round(JE_M * SCHRITT * dicht * (sparen ? 0.35 : 1));
    for (let k = 0; k < n; k++) {
      let q = H(i, 20 + k), a = ARTEN[0]; for (const e of ARTEN) { a = e; if ((q -= e[1]) < 0) break; }
      const d = 0.1 + H(i, 60 + k) ** 2.1 * a[4], t = (H(i, 100 + k) - 0.5) * SCHRITT * 1.3, x = p.x + p.nx * d + p.ux * t, z = p.z + p.nz * d + p.uz * t; if (!frei(x, z)) continue;
      dazu(a[0], { x, z, g: a[2] + (a[3] - a[2]) * H(i, 140 + k) ** 1.6, w: H(i, 180 + k) * 6.283, kx: (H(i, 220 + k) - 0.5) * 2 * a[5], kz: (H(i, 260 + k) - 0.5) * 2 * a[5], ein: a[6], rund: a[0] === 'stein' || a[0] === 'brocken' });
    }
    if (H(i, 6) < HAUSRAT_JE * p.st * (0.4 + wolke)) { const art = HAUSRAT[Math.floor(H(i, 7) * HAUSRAT.length)], d = 1.1 + 2.6 * H(i, 8), x = p.x + p.nx * d, z = p.z + p.nz * d; if (frei(x, z, 0.5)) dazu(art, { x, z, g: 1, w: H(i, 9) * 6.283, kx: 0, kz: 0, ein: 0, ding: true }); }
  });
  // Sandsäcke: vor einem Teil der Erdgeschossfenster bis zur Fensterbank, flach an der Wand, oben unregelmäßig; einzelne Säcke liegen davor
  fenster.forEach((f, i) => {
    if (H(i, 301) > 0.27 * f.st) return;
    const nx = Math.sin(f.yaw), nz = Math.cos(f.yaw), ux = nz, uz = -nx, breit = f.sx + 0.5, lagen = Math.max(2, Math.min(7, Math.floor((f.y - f.boden) / SACK_LAGE))), je = Math.max(2, Math.round(breit / (SACK.L * 0.96))), w = Math.atan2(uz, ux);
    if (!frei(f.x + nx * 0.45, f.z + nz * 0.45, 0.15)) return;
    for (let la = 0; la < lagen; la++) for (let k = 0; k < je - (la % 2); k++) {
      if (la >= lagen - 2 && H(i * 31 + la, 310 + k) < 0.35) continue;
      const t = (k - (je - 1 - (la % 2)) / 2) * SACK.L * 0.96 + (H(i * 31 + la, 330 + k) - 0.5) * 0.04, d = 0.19 + (H(i * 31 + la, 350 + k) - 0.5) * 0.04;
      saecke.push({ x: f.x + ux * t + nx * d, z: f.z + uz * t + nz * d, w: -w + (H(i * 31 + la, 370 + k) - 0.5) * 0.14, lage: la, v: H(i * 31 + la, 390 + k) });
    }
    for (let k = 0; k < 3; k++) if (H(i, 410 + k) < 0.5) { const t = (H(i, 420 + k) - 0.5) * (breit + 1.4), d = 0.6 + 0.8 * H(i, 430 + k), x = f.x + ux * t + nx * d, z = f.z + uz * t + nz * d; if (frei(x, z, 0.2)) saecke.push({ x, z, w: H(i, 440 + k) * 6.283, lage: 0, v: H(i, 450 + k) }); }
  });
  if (rahmen) for (let i = Math.floor(rahmen.x0 / FELD); i <= rahmen.x1 / FELD; i++) for (let j = Math.floor(rahmen.z0 / FELD); j <= rahmen.z1 / FELD; j++) {
    const x = (i + H(i, j * 7 + 501)) * FELD, z = (j + H(i, j * 7 + 502)) * FELD, st = kampfplatzSchaden(x, z), r = 0.7 + 0.9 * H(i, j * 7 + 503); if (st < 0.3 || H(i, j * 7 + 504) > FELD_JE * st || !frei(x, z, r)) continue;
    erde.push({ x, z, r, h: 0.05 + 0.05 * H(i, j * 7 + 505), w: H(i, j * 7 + 506) * 6.283 });
    const n = Math.round((22 + 26 * r) * (sparen ? 0.4 : 1));
    for (let k = 0; k < n; k++) {
      const s = i * 613 + j * 29, w = H(s, 520 + k) * 6.283, d = r * (0.35 + 2.1 * H(s, 560 + k) ** 1.5), px = x + Math.cos(w) * d, pz = z + Math.sin(w) * d, q = H(s, 600 + k); if (!frei(px, pz)) continue;
      dazu(q < 0.72 ? 'erde' : q < 0.9 ? 'stein' : 'splitter', { x: px, z: pz, g: (0.22 + 0.75 * H(s, 640 + k) ** 3) * (1.2 - 0.2 * d / r) * (q < 0.72 ? 1 : 1.3), w: H(s, 680 + k) * 6.283, kx: H(s, 720 + k) * (q < 0.9 ? 3 : 0.1), kz: 0, ein: 0.3, rund: q < 0.9 });
    }
  }
  // weit geschleuderte Stücke auf der freien Fläche, dünn gestreut
  if (rahmen) for (let i = Math.floor(rahmen.x0 / WEIT); i <= rahmen.x1 / WEIT; i++) for (let j = Math.floor(rahmen.z0 / WEIT); j <= rahmen.z1 / WEIT; j++) {
    const x = (i + H(i, j * 7 + 801)) * WEIT, z = (j + H(i, j * 7 + 802)) * WEIT, st = kampfplatzSchaden(x, z), q = H(i, j * 7 + 803); if (st < 0.3 || H(i, j * 7 + 804) > 0.5 * st * (sparen ? 0.5 : 1) || !frei(x, z, 0.15)) continue;
    const art = q < 0.35 ? 'brocken' : q < 0.65 ? 'ziegel' : q < 0.85 ? 'stein' : q < 0.95 ? 'splitter' : 'papier';
    dazu(art, { x, z, g: art === 'papier' ? 1 : 0.55 + 0.55 * H(i, j * 7 + 805), w: H(i, j * 7 + 806) * 6.283, kx: art === 'papier' ? 0 : 0.4 * H(i, j * 7 + 807), kz: 0, ein: 0.2, rund: art === 'brocken' || art === 'stein' });
  }
  return { haufen, teile, saecke, erde };
}

// zeichnen: hoehe(x, z) = Boden samt Gräben; dazu(netz, klein) fügt der Szene hinzu (klein: nur in der Nähe). haufenGeo/mat kommen aus client/kriegsschaden.mjs
export function kampfschuttBauen({ plan, hoehe, dazu, haufenGeo, sparen = false }) {
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Qk = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S = new THREE.Vector3(), N = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), P = new THREE.Vector3();
  const neigung = (x, z, e = 0.3) => Q.setFromUnitVectors(UP, N.set(hoehe(x - e, z) - hoehe(x + e, z), 2 * e, hoehe(x, z - e) - hoehe(x, z + e)).normalize());
  if (plan.haufen.length) {
    const m = new THREE.InstancedMesh(haufenGeo, schuttMaterial(!sparen), plan.haufen.length); m.name = 'platz_schutt';
    plan.haufen.forEach((p, k) => { neigung(p.x, p.z, p.r * 0.6).multiply(Qk.setFromAxisAngle(UP, p.w)); m.setMatrixAt(k, M.compose(V.set(p.x, hoehe(p.x, p.z) - 0.05, p.z), Q, S.set(p.r, p.h + 0.05, p.r * 0.8))); const g = 0.88 + 0.22 * hash01(k, 3, 5); m.setColorAt(k, p.ziegel ? C.setRGB(g, g * 0.88, g * 0.8) : C.setRGB(g, g, g * 0.98)); });
    m.receiveShadow = true; dazu(m, false);
  }
  const formen = trummerFormen(!sparen), grob = trummerFormen(false);
  for (const [art, liste] of Object.entries(plan.teile)) {
    const geo = (art === 'erde' ? grob : formen)[art]();   // Erdklumpen: viele und klein
    geo.computeBoundingBox(); const bb = geo.boundingBox, m = new THREE.InstancedMesh(geo, teileMaterial(!sparen), liste.length); m.name = 'platz_' + art;
    liste.forEach((p, k) => {
      neigung(p.x, p.z, 0.2).multiply(Qk.setFromEuler(E.set(p.kx, p.w, p.kz))); M.compose(V.set(p.x, 0, p.z), Q, S.setScalar(p.g));
      if (p.rund) { m.setMatrixAt(k, M.setPosition(p.x, hoehe(p.x, p.z) + (bb.max.y - bb.min.y) * p.g * (art === 'erde' ? 0 : 0.08), p.z)); const g = (art === 'erde' ? 1.5 : 0.9) + 0.4 * hash01(k, 4, 6); m.setColorAt(k, C.setRGB(g, g * 0.98, g * 0.95)); return; }   // Klumpen: knapp die Hälfte steckt im Boden (die Ecken des Kastens stehen beim Kippen über, damit schwebten sie)
      let tief = Infinity; for (let i = 0; i < 8; i++) { P.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(M); tief = Math.min(tief, P.y - hoehe(P.x, P.z)); }   // tiefste Ecke knapp in den Boden
      m.setMatrixAt(k, M.setPosition(p.x, -tief - 0.006 - p.ein * (bb.max.y - bb.min.y) * p.g, p.z));
      const g = 0.82 + 0.36 * hash01(k, 4, 6); m.setColorAt(k, C.setRGB(g, g * 0.98, g * 0.95));
    });
    m.receiveShadow = true; m.castShadow = !sparen && ['stuhl', 'koffer', 'matratze'].includes(art); dazu(m, true);
  }
  const arten = plan.saecke.length ? sackVarianten(3, sparen ? [6, 2, 4] : [8, 2, 5], 9) : [];
  arten.forEach((geo, a) => {
    const liste = plan.saecke.filter((_, i) => i % arten.length === a); if (!liste.length) return;
    const m = new THREE.InstancedMesh(geo, juteMaterial(), liste.length); m.name = 'platz_sack';
    liste.forEach((p, k) => {
      if (p.lage) Q.identity(); else neigung(p.x, p.z, 0.25); Q.multiply(Qk.setFromAxisAngle(UP, p.w)); const g = 0.72 + 0.3 * p.v;
      m.setMatrixAt(k, M.compose(V.set(p.x, hoehe(p.x, p.z) - 0.02 + p.lage * SACK_LAGE, p.z), Q, S.setScalar(1))); m.setColorAt(k, C.setRGB(g, g * 0.97, g * 0.9));
    });
    m.castShadow = m.receiveShadow = true; dazu(m, false);
  });
}
