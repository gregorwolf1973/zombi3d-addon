// 0.99.130 Tarnnetz auf dem Leopard (nach Gregors Vorlagefoto, selbst gebaut): beim Laden aus der Form des Modells erzeugt – ein Höhenraster über Bug bzw.
// Turm, über das ein „Tuch“ fällt (Gefälle steil, ausgefranster Saum), dazu eine Hülle am Rohransatz und abstehende Fetzen. Die Teile hängen an 'turm' und
// 'rohr' und drehen mit.
import * as THREE from 'three';

const LUFT = 0.045;
const FARBEN = ['#50553a', '#6c6a4a', '#847d5e', '#3d442b', '#908869', '#5d5c3e'];
export const BUG = { x: [-1.93, 1.93], z: [1.95, 3.9], steil: 6, tief: 0.2, saum: (x, r) => 0.55 + r * 0.1 };
export const DACH = { x: [-1.95, 1.95], z: [-1.6, 3.35], steil: 5, tief: 0.7, kappe: 2.27, saum: (x, r) => 1.08 + r * 0.2,
  frei: [(x, y, z) => Math.abs(x) < 0.3 && y < 1.7 && z > 2.6] };   // Aussparung fürs Rohr
export const HUELLE = { z: [2.85, 5.15], luft: 0.045 };

let saat = 7; const zufall = () => (saat = (saat * 16807) % 2147483647) / 2147483647;
const welle = (x, z) => Math.sin(x * 7.3 + z * 2.1) * Math.sin(z * 6.1 - x * 1.7) * 0.5 + Math.sin(x * 17 + z * 13) * 0.25;   // −0,75…0,75

let stoff = null, locker = null, fetzen = null;
function textur(loecher) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  const kachel = (x, y, fn) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -60 || x + dx > S + 60 || y + dy < -60 || y + dy > S + 60) continue; g.save(); g.translate(x + dx, y + dy); fn(); g.restore(); } };
  g.fillStyle = FARBEN[0]; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) { const f = FARBEN[Math.floor(zufall() * FARBEN.length)], r = 22 + zufall() * 34, a = zufall() * 6.28; kachel(zufall() * S, zufall() * S, () => { g.fillStyle = f; g.rotate(a); g.beginPath(); g.ellipse(0, 0, r, r * 0.6, 0, 0, 6.29); g.fill(); }); }
  // Schnittlöcher: versetzte Halbmonde im Raster, dazwischen bleiben die Stege und Zungen stehen
  const n = 17, w = S / n;
  for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) {
    const x = (i + (k % 2) * 0.5 + (zufall() - 0.5) * 0.35) * w, y = (k + (zufall() - 0.5) * 0.35) * w, a = zufall() * 6.28, r = w * (loecher + zufall() * 0.14);
    kachel(x, y, () => { g.globalCompositeOperation = 'destination-out'; g.rotate(a); g.beginPath(); g.arc(0, 0, r, 0, 3.7); g.quadraticCurveTo(0, r * 0.25, r, 0); g.fill(); });
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function materialien() {
  if (stoff) return;
  const web = typeof document !== 'undefined', mat = (name, loecher) => new THREE.MeshStandardMaterial({ name, map: web ? textur(loecher) : null, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
  stoff = mat('tarnnetz', 0.4); locker = mat('tarnnetz_locker', 0.52);
  fetzen = new THREE.MeshStandardMaterial({ name: 'tarnnetz_fetzen', vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
}

// Dreiecke je Gruppe in Modellkoordinaten
function dreiecke(wurzel) {
  wurzel.updateMatrixWorld(true); const inv = wurzel.matrixWorld.clone().invert(), aus = { wanne: [], turm: [], rohr: [] };
  wurzel.traverse(o => {
    if (!o.isMesh) return; let teil = 'wanne';
    for (let q = o; q && q !== wurzel; q = q.parent) { if (/^(rolle|netz|kette)/.test(q.name)) return; if (q.name === 'rohr') teil = 'rohr'; else if (q.name === 'turm' && teil !== 'rohr') teil = 'turm'; }
    const pos = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : pos.count, m = inv.clone().multiply(o.matrixWorld);
    for (let i = 0; i < n; i++) { const v = new THREE.Vector3().fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(m); aus[teil].push(v); }
  });
  return aus;
}

function tuch(tris, T, zelle) {
  const nx = Math.round((T.x[1] - T.x[0]) / zelle) + 1, nz = Math.round((T.z[1] - T.z[0]) / zelle) + 1, dx = (T.x[1] - T.x[0]) / (nx - 1), dz = (T.z[1] - T.z[0]) / (nz - 1);
  const h = new Float32Array(nx * nz).fill(-9), hoch = new Float32Array(nx * nz).fill(-9), kappe = T.kappe ?? 99;
  for (let t = 0; t + 2 < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]], det = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z); if (Math.abs(det) < 1e-9) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) - T.x[0]) / dx)), i1 = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x, c.x) - T.x[0]) / dx));
    const k0 = Math.max(0, Math.ceil((Math.min(a.z, b.z, c.z) - T.z[0]) / dz)), k1 = Math.min(nz - 1, Math.floor((Math.max(a.z, b.z, c.z) - T.z[0]) / dz));
    for (let k = k0; k <= k1; k++) for (let i = i0; i <= i1; i++) {
      const x = T.x[0] + i * dx, z = T.z[0] + k * dz, u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / det, v = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / det;
      if (u < -0.001 || v < -0.001 || u + v > 1.001) continue;
      const y = u * a.y + v * b.y + (1 - u - v) * c.y, j = k * nx + i; hoch[j] = Math.max(hoch[j], y); if (y <= kappe) h[j] = Math.max(h[j], y);
    }
  }
  const R = Math.ceil(0.55 / zelle), P = [], roh = [];
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = T.x[0] + i * dx, z = T.z[0] + k * dz; let y = -9;
    for (let b = -R; b <= R; b++) for (let a = -R; a <= R; a++) {
      const ii = i + a, kk = k + b; if (ii < 0 || kk < 0 || ii >= nx || kk >= nz) continue;
      y = Math.max(y, h[kk * nx + ii] - T.steil * Math.hypot(a * dx, b * dz));
    }
    const saum = T.saum(x, welle(x * 1.9, z * 1.9)), w = welle(x, z);
    roh.push(y > saum - T.tief);
    // außen leicht bauschen, oben Falten
    const haengt = h[k * nx + i] < y - 0.15 ? 1 : 0;
    P.push(new THREE.Vector3(x + haengt * w * 0.07, Math.max(y + LUFT + Math.max(0, w) * 0.05, saum), z + haengt * welle(z, x) * 0.09));
  }
  const gueltig = (i, k) => { const j = k * nx + i; if (!roh[j] || hoch[j] > kappe + 0.1) return false; const p = P[j]; return !T.frei?.some(f => f(p.x, p.y, p.z)); };
  return gitter(P, nx, nz, gueltig);
}

// Vierecke eines Gitters; Textur-Koordinaten je Dreieck aus seiner Hauptrichtung (senkrechte Bahnen verzerren so nicht)
const KACHEL = 1.15;
function gitter(P, nx, nz, gueltig) {
  const pos = [], uv = [], n = new THREE.Vector3(), e = new THREE.Vector3();
  const dreieck = (a, b, c) => {
    n.subVectors(b, a).cross(e.subVectors(c, a)); const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (const p of [a, b, c]) { pos.push(p.x, p.y, p.z); if (ay > ax * 0.8 && ay > az * 0.8) uv.push(p.x / KACHEL, p.z / KACHEL); else if (ax > az) uv.push(p.z / KACHEL, p.y / KACHEL); else uv.push(p.x / KACHEL, p.y / KACHEL); }
  };
  for (let k = 0; k + 1 < nz; k++) for (let i = 0; i + 1 < nx; i++) {
    if (!(gueltig(i, k) && gueltig(i + 1, k) && gueltig(i, k + 1) && gueltig(i + 1, k + 1))) continue;
    const a = k * nx + i, b = a + 1, c = a + nx, d = c + 1;
    dreieck(P[a], P[c], P[b]); dreieck(P[b], P[c], P[d]);
  }
  return { pos, uv };
}

// Vorhang am Bug: hängt von der Vorderkante frei herunter, in der Mitte zwischen den Ketten am tiefsten, unten ungleich lange Zipfel
function vorhang(tris, zelle) {
  const nx = Math.round(3.84 / zelle) + 1, nz = 18, P = [], kante = [];
  for (let i = 0; i < nx; i++) {
    const x = -1.92 + 3.84 * i / (nx - 1); let z = 3.3, y = 0.5;
    for (let t = 0; t + 2 < tris.length; t += 3) for (let e = 0; e < 3; e++) {   // vorderster Punkt des Bugs in diesem Streifen
      const a = tris[t + e], b = tris[t + (e + 1) % 3]; if ((a.x - x) * (b.x - x) > 0 || Math.abs(b.x - a.x) < 1e-6) continue;
      const q = (x - a.x) / (b.x - a.x), qz = a.z + (b.z - a.z) * q, qy = a.y + (b.y - a.y) * q; if (qy > 0 && qz > z) { z = qz; y = qy; }
    }
    kante.push({ x, y, z });
  }
  const vorn = Math.max(...kante.map(q => q.z));
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const q = kante[i], t = k / (nz - 1), x = q.x, a = Math.abs(x);
    const mitte = Math.max(0, Math.min(1, (1.45 - a) / 0.5)), unten = 0.42 - mitte * 0.82 + welle(x * 1.4, 3) * 0.22 + welle(x * 4.7, 9) * 0.14;
    const oben = Math.max(q.y, 0.55) + LUFT + 0.05, y = oben + (unten - oben) * t;
    const z = (t < 0.25 ? q.z + (vorn - q.z) * t * 4 : vorn) + 0.08 + Math.sin(t * 3.1) * 0.05 + welle(x * 2.6, t * 1.3) * 0.07 * t;
    P.push(new THREE.Vector3(x + welle(t * 2, x) * 0.04 * t, y, z));
  }
  return { fest: gitter(P, nx, 8, () => true), lose: gitter(P.slice(nx * 7), nx, nz - 7, () => true) };
}

// Rohrhülle: eng um das Rohr gewickelt – je Querschnitt folgt sie dem Umriss des Rohrs (Strahlen von der Achse), nur leichte Falten
function huelle(tris, H) {
  const nx = 29, nz = 43, P = [];
  for (let k = 0; k < nz; k++) {
    const z = H.z[0] + (H.z[1] - H.z[0]) * k / (nz - 1), schnitt = [];
    for (let t = 0; t + 2 < tris.length; t += 3) {   // Strecken, in denen die Ebene z die Dreiecke schneidet
      const q = [];
      for (let e = 0; e < 3; e++) { const a = tris[t + e], b = tris[t + (e + 1) % 3]; if ((a.z - z) * (b.z - z) >= 0) continue; const f = (z - a.z) / (b.z - a.z); q.push([a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f]); }
      if (q.length === 2) schnitt.push(q);
    }
    let y0 = 9, y1 = -9; for (const q of schnitt) for (const [, y] of q) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const cy = (y0 + y1) / 2, radien = [];
    for (let i = 0; i < nx; i++) {
      const w = i / (nx - 1) * Math.PI * 2 - Math.PI, dx = Math.sin(w), dy = Math.cos(w); let r = 0;
      for (const [[ax, ay], [bx, by]] of schnitt) {
        const ex = bx - ax, ey = by - ay, det = ex * dy - ey * dx; if (Math.abs(det) < 1e-9) continue;
        const l = (ex * (ay - cy) - ey * ax) / det, m = (dx * (ay - cy) - dy * ax) / det; if (l > r && m >= -0.001 && m <= 1.001) r = l;
      }
      radien.push(r);
    }
    const mittel = radien.slice().sort((a, b) => a - b)[nx >> 1] || 0.15;
    for (let i = 0; i < nx; i++) {
      const w = i / (nx - 1) * Math.PI * 2 - Math.PI, naht = i === nx - 1 ? 0 : i, r = Math.min(radien[i] || mittel, mittel * 1.4) + H.luft + Math.max(0, welle(naht * 0.7, z * 2.3)) * 0.04;
      const vorn = Math.max(0, (k - (nz - 9)) / 8), zipfel = vorn * vorn;   // zur Mündung hin ausgefranst: ungleich lange, abstehende Zungen
      P.push(new THREE.Vector3(Math.sin(w) * (r + zipfel * Math.abs(welle(naht * 2.9, 4)) * 0.05), cy + Math.cos(w) * (r + zipfel * Math.abs(welle(naht * 2.9, 4)) * 0.05) - zipfel * Math.max(0, welle(naht * 1.9, 8)) * 0.09, z + zipfel * (welle(naht * 3.7, 2) * 0.22 + welle(naht * 1.3, 6) * 0.12)));
    }
  }
  return { ganz: gitter(P, nx, nz, () => true), ende: gitter(P.slice(nx * (nz - 10)), nx, 10, () => true) };
}

function netz(g, name, ab, mitFetzen, mat = stoff, dichte = 0.22, lang = 1) {
  const geo = new THREE.BufferGeometry(), p = g.pos.slice();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv, 2));
  geo.computeVertexNormals(); geo.translate(-ab.x, -ab.y, -ab.z);
  const m = new THREE.Mesh(geo, mat); m.name = 'tarnnetz_' + name; m.castShadow = m.receiveShadow = true;
  if (!mitFetzen || !p.length) return [m];
  const f = [], farbe = [], c = new THREE.Color(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
  const anzahl = Math.round(p.length / 9 * dichte);
  for (let i = 0; i < anzahl; i++) {
    const t = Math.floor(zufall() * (p.length / 9)) * 9; a.fromArray(p, t); b.fromArray(p, t + 3); d.fromArray(p, t + 6);
    n.subVectors(b, a).cross(d.clone().sub(a)).normalize();
    const u = zufall(), v = zufall() * (1 - u), q = a.clone().multiplyScalar(u).addScaledVector(b, v).addScaledVector(d, 1 - u - v).sub(ab);
    c.set(FARBEN[Math.floor(zufall() * FARBEN.length)]);
    for (let e = 0; e < 3; e++) {
      const r = (0.028 + zufall() * 0.03) * lang;
      f.push(q.x + (zufall() - 0.5) * r * 2 + n.x * zufall() * 0.05, q.y + (zufall() - 0.7) * r * 2 + n.y * zufall() * 0.05, q.z + (zufall() - 0.5) * r * 2 + n.z * zufall() * 0.05);
      farbe.push(c.r, c.g, c.b);
    }
  }
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(f, 3)); fg.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3)); fg.computeVertexNormals();
  const fm = new THREE.Mesh(fg, fetzen); fm.name = 'tarnnetz_fetzen_' + name; fm.castShadow = fm.receiveShadow = true;
  return [m, fm];
}

export function tarnnetz(wurzel, fern = false) {
  if (!wurzel) return wurzel;
  materialien(); saat = 7;
  const tris = dreiecke(wurzel), zelle = fern ? 0.16 : 0.07, turm = wurzel.getObjectByName('turm'), rohr = wurzel.getObjectByName('rohr');
  const ort = o => o ? o.getWorldPosition(new THREE.Vector3()).applyMatrix4(wurzel.matrixWorld.clone().invert()) : new THREE.Vector3();
  const ot = ort(turm), or = ort(rohr);
  const v = vorhang(tris.wanne, zelle);
  wurzel.add(...netz(tuch(tris.wanne, BUG, zelle), 'bug', new THREE.Vector3(), !fern), ...netz(v.fest, 'vorhang', new THREE.Vector3(), !fern), ...netz(v.lose, 'saum', new THREE.Vector3(), false, locker));
  (turm ?? wurzel).add(...netz(tuch(tris.turm, DACH, zelle), 'turm', ot, !fern));
  (rohr ?? wurzel).add(...(h => [...netz(h.ganz, 'rohr', or, false), ...(fern ? [] : netz(h.ende, 'rohr_ende', or, true, locker, 0.4, 1.15).slice(1))])(huelle(tris.rohr, HUELLE)));
  return wurzel;
}
