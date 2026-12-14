// 0.96.0 Gregor (Vorlage Kiew-Angriff): Um Häuser mit zerstörtem Dach liegt ein dichter Schuttteppich bis auf Gehweg und Straße – Dachziegel, Ziegelsteine,
// graue Mauerbrocken, helle Putzplatten, Holzbalken und Latten, einige Bleche. Ein InstancedMesh je Teilart; Ort, Größe und Drehung kommen aus der Hausnummer
// (hash01), also bei allen Spielern gleich und ohne Netzverkehr. Dichte nach Dachzustand (1 = eingestürzt, ~0,5 = Loch), zur Frontseite hin stärker.
// Auf dem Tablet (SPAREN) die halbe Menge. Eigene Datei: nichts vom Einschlag-Trümmerpool (client/truemmerpool.mjs).
import * as THREE from 'three';
import { hash01, NORDOST } from '../gemeinsam/front.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { mergeVertices } from './lib/jsm/utils/BufferGeometryUtils.js';

export const TEPPICH = { haeuser: 60, je: 840, reichweite: 5, extra: 7 };   // Häuser (die nächsten an der Front), Teile je eingestürztem Haus, m Grundreichweite + m je Dachschaden
// Teilarten: Maße (x, y, z), Farben (Basis, Streuung), Anteil an der Menge, kippt (Rad)
const ARTEN = {
  ziegel:  { m: [0.34, 0.025, 0.2], f: [0.55, 0.2, 0.12], s: 0.14, anteil: 0.3, kipp: 0.12 },    // Dachziegel: flache rotbraune Plättchen
  stein:   { m: [0.24, 0.11, 0.11], f: [0.5, 0.2, 0.15], s: 0.1, anteil: 0.2, kipp: 0.3 },       // Ziegelsteine
  brocken: { m: [0.4, 0.2, 0.3], f: [0.5, 0.49, 0.47], s: 0.08, anteil: 0.18, kipp: 0.5, rund: true },   // graue Mauerbrocken
  putz:    { m: [0.55, 0.04, 0.4], f: [0.78, 0.76, 0.7], s: 0.08, anteil: 0.12, kipp: 0.15 },    // helle Putzplatten
  balken:  { m: [1.6, 0.08, 0.1], f: [0.2, 0.14, 0.09], s: 0.05, anteil: 0.12, kipp: 0.2 },      // Holzbalken und Latten (verkohlt)
  blech:   { m: [0.9, 0.012, 0.5], f: [0.5, 0.52, 0.54], s: 0.06, anteil: 0.08, kipp: 0.25, metall: true },   // Bleche
};
// 0.96.1 Gregor: „Steinoberfläche nicht schön“ – Mauerbrocken glatt schattiert, unregelmäßig, mit Fleckung (Eckpunktfarbe) statt 20 grober Flächen in einer Farbe
function brockenGeo(m) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(0.5, 2).deleteAttribute('uv').deleteAttribute('normal')), p = g.attributes.position, col = new Float32Array(p.count * 3);
  const rau = (x, y, z) => Math.sin(x * 9.3 + z * 6.1) * Math.cos(y * 8.7 - x * 5.9) + 0.5 * Math.sin(x * 21.1 + y * 17.7 + z * 19.3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 0.82 + 0.2 * rau(x, y, z), t = Math.min(1.1, Math.max(0.6, 0.85 + 0.25 * rau(x * 2, y * 2, z * 2)));
    p.setXYZ(i, x * n * m[0] / 0.5 * 0.5, Math.max(y, -0.15) * n * m[1] / 0.5 * 0.5, z * n * m[2] / 0.5 * 0.5); col.set([t, t, t * 0.98], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
const geometrie = a => a.rund ? brockenGeo(a.m) : new THREE.BoxGeometry(a.m[0], a.m[1], a.m[2]);

// haeuser: [{ ring, dach, nr }]; dazu(mesh) fügt der Szene hinzu. Rückgabe: Zahl der Teile
export function teppichBauen({ haeuser, gelaende, kollision, saat = 0, sparen = false, dazu }) {
  const je = TEPPICH.je * (sparen ? 0.5 : 1), liste = Object.fromEntries(Object.keys(ARTEN).map(k => [k, []]));
  const front = Math.hypot(NORDOST.x, NORDOST.z) || 1, fx = NORDOST.x / front, fz = NORDOST.z / front;
  for (const e of haeuser.slice(0, TEPPICH.haeuser)) {
    const r = e.ring; if (!r || r.length < 3) continue;
    let cx = 0, cz = 0; for (const p of r) { cx += p[0]; cz += p[1]; } cx /= r.length; cz /= r.length;
    let fl = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; fl += a[0] * b[1] - b[0] * a[1]; } fl = Math.abs(fl) / 2;   // kleine Garagen: weniger Schutt
    const n = Math.round(je * Math.min(1, 0.15 + fl / 180) * (e.dach > 0.85 ? 1 : 0.4)), reich = TEPPICH.reichweite + TEPPICH.extra * e.dach;
    // Kantenlängen für die Wahl des Ausgangspunkts am Haus
    const lang = r.map((p, i) => { const q = r[(i + 1) % r.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }), summe = lang.reduce((a, b) => a + b, 0) || 1;
    const arten = Object.entries(ARTEN);
    for (let k = 0; k < n; k++) {
      let u = hash01(e.nr, 1000 + k, saat + 91) * summe, i = 0; while (i < lang.length - 1 && u > lang[i]) { u -= lang[i]; i++; }
      const a = r[i], b = r[(i + 1) % r.length], t = lang[i] ? u / lang[i] : 0, px = a[0] + (b[0] - a[0]) * t, pz = a[1] + (b[1] - a[1]) * t;
      let ox = px - cx, oz = pz - cz; const ol = Math.hypot(ox, oz) || 1; ox /= ol; oz /= ol;
      const seite = 0.55 + 0.45 * (ox * fx + oz * fz);   // zur Frontseite hin weiter hinaus
      const d = (hash01(e.nr, 2000 + k, saat + 92) ** 1.7 * reich * (0.6 + 0.7 * seite)) - 0.6;   // dicht am Haus, nach außen dünner; auch ein Stück ins Haus hinein
      const x = px + ox * d + (hash01(e.nr, 3000 + k, saat + 93) - 0.5) * 2.5, z = pz + oz * d + (hash01(e.nr, 4000 + k, saat + 94) - 0.5) * 2.5;
      if (d >= 0 && imPolygon(r, x, z)) continue;   // draußen bleiben (Dachreste im Haus: daecher())
      if (kollision?.blockiert?.(x, z, 0.1, 0)) continue;   // nicht in Wänden, Bäumen, Zäunen
      let w = hash01(e.nr, 5000 + k, saat + 95), art = arten[arten.length - 1];
      const haufen = Math.max(0, 1 - Math.max(0, d) / 2.5);   // 0.96 direkt an der Wand: gehäuft, mehr Ziegel und Brocken
      if (haufen > 0.2 && w < 0.55) art = arten[w < 0.3 ? 0 : 2];
      else for (const q of arten) { if (w < q[1].anteil) { art = q; break; } w -= q[1].anteil; }
      liste[art[0]].push({ hoch: haufen * (0.1 + 0.5 * hash01(e.nr, 9700 + k, saat + 89)), x, z, yaw: hash01(e.nr, 6000 + k, saat + 96) * 6.2832, kx: (hash01(e.nr, 7000 + k, saat + 97) - 0.5) * 2 * art[1].kipp, kz: (hash01(e.nr, 8000 + k, saat + 98) - 0.5) * 2 * art[1].kipp, v: hash01(e.nr, 9000 + k, saat + 99), g: 0.7 + 0.8 * hash01(e.nr, 9500 + k, saat + 90) });
    }
  }
  // Staub-/Putzschleier: je Haus ein paar sehr flache, große Platten (Putz-Instanzen, kein eigener Draw-Call) grau-braun unter dem Schutt
  for (const e of haeuser.slice(0, TEPPICH.haeuser)) {
    const r = e.ring; if (!r || r.length < 3) continue;
    let cx = 0, cz = 0, rad = 0; for (const p of r) { cx += p[0]; cz += p[1]; } cx /= r.length; cz /= r.length; for (const p of r) rad = Math.max(rad, Math.hypot(p[0] - cx, p[1] - cz));
    for (let k = 0; k < 80; k++) {   // viele kleine Flecken statt einer großen Platte (folgt dem Gelände, keine harte Kante)
      const w = hash01(e.nr, 11000 + k, saat + 80) * 6.2832, d = (rad + 1 - 1.5 * hash01(e.nr, 11100 + k, saat + 81)) * (0.4 + 0.9 * hash01(e.nr, 11150 + k, saat + 85)) + (hash01(e.nr, 11160 + k, saat + 86)) * TEPPICH.reichweite * 0.8, g = 0.3 + 0.45 * hash01(e.nr, 11200 + k, saat + 82);   // 8.12. Gregor: „Trümmer schweben“ – die 1,5-m-Flecken sahen wie helle Platten über dem Rasen aus: klein und dunkel
      liste.putz.push({ decal: true, x: cx + Math.cos(w) * d, z: cz + Math.sin(w) * d, yaw: hash01(e.nr, 11300 + k, saat + 83) * 6.2832, kx: 0, kz: 0, v: 0.5, g: 1, sx: g / 0.55, sz: g * 0.8 / 0.4 });
    }
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Qk = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), N = new THREE.Vector3(), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const EH = 0.4, boden = (x, z) => gelaende.terrainAn(x, z);   // EH: Schrittweite für die Neigung des Bodens
  // 0.97 Gregor: „Trümmer schweben“ – jedes Teil liegt parallel zum Boden an seiner Stelle (Neigung aus dem Gelände) und wird so verschoben, dass seine tiefste Ecke (hoch: höchste Ecke) knapp im Boden steckt
  const legen = (maße, x, z, yaw, kx, kz, skal, tiefe, flecken) => {
    N.set(boden(x - EH, z) - boden(x + EH, z), 2 * EH, boden(x, z - EH) - boden(x, z + EH)).normalize();
    Q.setFromUnitVectors(UP, N).multiply(Qk.setFromEuler(E.set(0, yaw, 0))).multiply(Qk.setFromEuler(E.set(kx, 0, kz)));
    M.compose(V.set(x, 0, z), Q, skal);
    let d = flecken ? -Infinity : Infinity;
    for (let i = 0; i < 8; i++) {
      P.set(i & 1 ? 0.5 : -0.5, i & 2 ? 0.5 : -0.5, i & 4 ? 0.5 : -0.5).multiply(maße).applyMatrix4(M);
      const w = P.y - boden(P.x, P.z); d = flecken ? Math.max(d, w) : Math.min(d, w);
    }
    return M.setPosition(x, -d + (flecken ? tiefe : -tiefe), z);   // flecken: bleiben knapp über dem Boden. 13.12. d ist schon der Abstand zum Gelände (bei y = 0): vorher kam die Geländehöhe doppelt dazu – Teile schwebten um die Geländehöhe (Gregor: „Trümmer in der Luft“)
  };
  let gesamt = 0;
  for (const [name, a] of Object.entries(ARTEN)) {
    const teile = liste[name]; if (!teile.length) continue;
    const mat = new THREE.MeshLambertMaterial({ flatShading: !a.rund, vertexColors: !!a.rund, color: 0xffffff }); if (a.metall) { mat.color.setScalar(1); }
    const m = new THREE.InstancedMesh(geometrie(a), mat, teile.length); m.name = 'schutt_' + name;
    const maße = new THREE.Vector3(...a.m), flach = a.rund ? 1 : 0.3;   // Brocken (rund) dürfen frei kippen, flache Teile liegen fast eben
    teile.forEach((p, k) => {
      if (p.decal) { m.setMatrixAt(k, legen(maße, p.x, p.z, p.yaw, 0, 0, S.set(p.sx, 0.3, p.sz), 0.012, true)); m.setColorAt(k, C.setRGB(0.1, 0.09, 0.075)); return; }
      const sk = p.g * (a.rund ? 0.45 + 0.8 * p.v : 1);
      m.setMatrixAt(k, legen(maße, p.x, p.z, p.yaw, p.kx * flach, p.kz * flach, S.setScalar(sk), Math.min(0.05, a.m[1] * 0.4 * sk), false));
      const h = 0.75 + 0.5 * p.v; m.setColorAt(k, C.setRGB(a.f[0] * h, a.f[1] * h, a.f[2] * h));
    });
    m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.receiveShadow = true; m.castShadow = false; m.computeBoundingSphere(); m.frustumCulled = false;
    dazu(m); gesamt += teile.length;
  }
  return gesamt;
}
