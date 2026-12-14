// 0.63.0 Garagen zeichnen (nur Optik, die Kollision bleibt zu): farbige Dächer mit Blechkante, offene Tore mit Innenraum, Regal, Reifen und Kisten, teils ein Auto.
// Rechnung in gemeinsam/garagen.mjs; client/haeuser.mjs ruft das je Weltkachel auf.
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { teile } from './weltobjekte.mjs';
import { FLACH_DACH, STEIL_DACH, KANTE, GARAGEN_AUTOS, zufall } from '../gemeinsam/garagen.mjs';

const linear = c => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);
// kleiner Netzbauer: Vierecke mit Farbe je Ecke (beidseitig gezeichnet)
function netzBauer() {
  const p = [], n = [], c = [];
  const viereck = (ecken, farben) => {
    const [a, b, d] = [ecken[0], ecken[1], ecken[3]], u = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)), v = new THREE.Vector3(...d).sub(new THREE.Vector3(...a)), nn = u.cross(v).normalize();
    for (const i of [0, 1, 2, 0, 2, 3]) { p.push(...ecken[i]); n.push(nn.x, nn.y, nn.z); const f = farben[i]; c.push(f.r, f.g, f.b); }
  };
  // Quader im Rahmen (M: örtlich → Welt)
  const quader = (M, x0, x1, y0, y1, z0, z1, farbe) => {
    const q = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M).toArray(), f = [farbe, farbe, farbe, farbe];
    viereck([q(x0, y0, z1), q(x1, y0, z1), q(x1, y1, z1), q(x0, y1, z1)], f); viereck([q(x1, y0, z0), q(x0, y0, z0), q(x0, y1, z0), q(x1, y1, z0)], f);
    viereck([q(x0, y0, z0), q(x0, y0, z1), q(x0, y1, z1), q(x0, y1, z0)], f); viereck([q(x1, y0, z1), q(x1, y0, z0), q(x1, y1, z0), q(x1, y1, z1)], f);
    viereck([q(x0, y1, z1), q(x1, y1, z1), q(x1, y1, z0), q(x0, y1, z0)], f); viereck([q(x0, y0, z0), q(x1, y0, z0), q(x1, y0, z1), q(x0, y0, z1)], f);
  };
  const bauen = () => { if (!p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeBoundingSphere(); return g; };
  return { viereck, quader, bauen };
}

// Innenraum hinter einem offenen Tor; o aus verzeichnis.offenes, tor = { x, y, z, yaw, breite, hoehe }
function innenraum(nb, tor, o, i) {
  const M = new THREE.Matrix4().makeRotationY(tor.yaw).setPosition(tor.x, tor.y, tor.z), q = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M).toArray();
  const { links: l, rechts: r, tiefe: t } = o, h = tor.hoehe + 0.12, b = tor.breite / 2, hell = linear([150, 146, 136]), dunkel = linear([88, 86, 82]), boden = linear([112, 110, 106]), bodenH = linear([70, 68, 66]);
  nb.viereck([q(-l, 0.04, -0.16), q(r, 0.04, -0.16), q(r, 0.04, -t), q(-l, 0.04, -t)], [boden, boden, bodenH, bodenH]);
  nb.viereck([q(-l, h, -0.16), q(-l, h, -t), q(r, h, -t), q(r, h, -0.16)], [hell, dunkel, dunkel, hell]);
  nb.viereck([q(-l, 0, -t), q(r, 0, -t), q(r, h, -t), q(-l, h, -t)], [dunkel, dunkel, dunkel, dunkel]);
  for (const x of [-l, r]) nb.viereck([q(x, 0, -0.16), q(x, 0, -t), q(x, h, -t), q(x, h, -0.16)], [hell, dunkel, dunkel, hell]);
  // vorn: Wandstücke neben und über der Öffnung, Laibung und Schwelle
  for (const [x0, x1] of [[-l, -b], [b, r]]) if (x1 > x0) nb.viereck([q(x0, 0, -0.16), q(x1, 0, -0.16), q(x1, h, -0.16), q(x0, h, -0.16)], [dunkel, dunkel, dunkel, dunkel]);
  const rahmen = linear([128, 124, 118]);
  nb.quader(M, -b - 0.05, -b, 0, tor.hoehe, -0.17, 0.005, rahmen); nb.quader(M, b, b + 0.05, 0, tor.hoehe, -0.17, 0.005, rahmen);
  nb.viereck([q(-b, 0.045, 0.01), q(b, 0.045, 0.01), q(b, 0.045, -0.16), q(-b, 0.045, -0.16)], [boden, boden, boden, boden]);
  // Einrichtung: Regal an der Rückwand, Kisten darauf; Reifenstapel; Kanister
  const holz = linear([132, 100, 66]), gummi = linear([28, 28, 30]), farben = [linear([150, 116, 74]), linear([96, 112, 128]), linear([164, 60, 48]), linear([186, 168, 120])];
  const breit = Math.min(l + r - 0.5, 2.0), x0 = -l + 0.15;
  if (!o.auto || t > 5.2) for (const y of [0.55, 1.15, 1.7]) {
    nb.quader(M, x0, x0 + breit, y, y + 0.04, -t + 0.02, -t + 0.45, holz);
    for (let k = 0, x = x0 + 0.08; x < x0 + breit - 0.35; k++) { const w = 0.22 + zufall(i, 20 + k + y * 10) * 0.22; if (zufall(i, 40 + k + y * 10) < 0.75) nb.quader(M, x, x + w, y + 0.04, y + 0.12 + zufall(i, 60 + k) * 0.28, -t + 0.06, -t + 0.4, farben[(k + Math.round(y * 3)) % 4]); x += w + 0.08; }
  }
  if (!o.auto) {
    for (let k = 0; k < 2 + Math.floor(zufall(i, 11) * 3); k++) nb.quader(M, r - 0.72, r - 0.1, 0.04 + k * 0.23, 0.25 + k * 0.23, -t + 0.6, -t + 1.22, gummi);
    nb.quader(M, -l + 0.12, -l + 0.62, 0.04, 0.5, -1.5, -0.95, farben[0]); nb.quader(M, -l + 0.18, -l + 0.52, 0.5, 0.8, -1.42, -1.05, farben[1]);
  }
}

// Dächer: vorhandene Dachnetze der Kachel umfärben. g = Kachelnetz 'flach' oder 'dach' (Farben je Punkt, sRGB-Bytes); tops sammelt je Flachdach-Garage die Höhe
export function daecherFaerben(verz, g, flach, tops) {
  const pos = g.getAttribute('position'), col = g.getAttribute('color'), idx = g.index, liste = flach ? FLACH_DACH : STEIL_DACH;
  for (let i = 0; i < idx.count; i += 3) {
    const e = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)], x = (pos.getX(e[0]) + pos.getX(e[1]) + pos.getX(e[2])) / 3, z = (pos.getZ(e[0]) + pos.getZ(e[1]) + pos.getZ(e[2])) / 3;
    const k = verz.bei(x, z, 0.35); if (k < 0) continue;
    const f = liste[Math.floor(zufall(k, 1) * liste.length)];
    for (const v of e) col.array.set(f, v * col.itemSize);
    if (flach) {   // 0.98.1 Gregor „schwebendes Viereck“: Randtreffer (Nachbarhaus mit höherem Flachdach, das an die Garage stößt) zählen nur, wenn kein Dreieck im Grundriss liegt – sonst hing die Blechkante in der Höhe des Nachbardachs
      const y = Math.max(pos.getY(e[0]), pos.getY(e[1]), pos.getY(e[2])), drin = verz.innen(x, z, k), im = (tops.innen ??= new Set());
      if (drin) { if (!im.has(k)) { im.add(k); tops.set(k, y); } else tops.set(k, Math.max(tops.get(k), y)); }
      else if (!im.has(k)) tops.set(k, Math.min(tops.get(k) ?? Infinity, y));
    }
  }
}
// Blechkante rund um jedes Flachdach und die Innenräume der offenen Tore → ein Netz je Kachel (oder null)
export function garagenNetz(verz, tops, offen) {
  const nb = netzBauer();
  for (const [k, y] of tops) {
    const p = verz.grund[k], farbe = linear(KANTE[Math.floor(zufall(k, 2) * KANTE.length)]);
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) continue;
      const M = new THREE.Matrix4().makeRotationY(Math.atan2(-(b[1] - a[1]), b[0] - a[0])).setPosition(a[0], y, a[1]);
      nb.quader(M, -0.08, len + 0.08, -0.13, 0.09, -0.09, 0.09, farbe);
    }
  }
  for (const e of offen) innenraum(nb, e.tor, e.o, e.i);
  return nb.bauen();
}

// Autos in offenen Garagen: die Fahrzeugmodelle (die vereinfachten waren aus der Nähe zu kantig), je Art einmal geladen
const modelle = new Map();
export function autoTeile(art) {
  let p = modelle.get(art);
  if (!p) { const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder); modelle.set(art, p = lader.loadAsync(`modelle/fahrzeuge/${art}.glb`).then(g => teile(g.scene, { laenge: GARAGEN_AUTOS[art] })).catch(() => null)); }
  return p;
}
// stellt die Autos der Liste in die Szene, sobald die Modelle da sind; gibt eine Gruppe zurück (sofort, füllt sich nach)
export function garagenAutos(offen) {
  const autos = offen.filter(e => e.o.auto); if (!autos.length) return null;
  const gruppe = new THREE.Group();
  for (const e of autos) autoTeile(e.o.auto).then(tl => {
    if (!tl || gruppe.userData.weg) return;
    const { tor, o } = e, ab = 0.25 + GARAGEN_AUTOS[o.auto] / 2, quer = (o.rechts - o.links) / 2;
    const wo = new THREE.Matrix4().makeRotationY(tor.yaw).setPosition(tor.x, tor.y + 0.04, tor.z).multiply(new THREE.Matrix4().makeTranslation(quer, 0, -ab)).multiply(new THREE.Matrix4().makeRotationY(o.vorwaerts ? 0 : Math.PI));
    for (const t of tl) { const m = new THREE.Mesh(t.geo, t.mat); m.matrixAutoUpdate = false; m.matrix.copy(wo).multiply(t.m); m.receiveShadow = true; gruppe.add(m); }
  });
  return gruppe;
}
