// 25.12.2026 Gregor: Häuser stürzen teilweise oder ganz ein – das Bild dazu (Regeln und Höhen: gemeinsam/einsturz.mjs, Auslöser: server/einsturz.mjs). Je eingestürztem Abschnitt:
// Lücke in allen Hausnetzen (client/einsturzschnitt.mjs, in der Nähe ausgefranst: client/innenschnitt.mjs einU), Bruchkante (client/einsturzbruch.mjs) und Schuttberg, dessen
// Oberfläche genau die begehbare Höhe ist; darauf Wand- und Deckenplatten, Balken, Stahl, Ziegel und Hausrat (je Art ein InstancedMesh für alle Häuser, nur in der Nähe).
import * as THREE from 'three';
import { imPolygon, randAbstand } from '../gemeinsam/kollision.mjs';
import { einKante, einU, MAX_EIN, KANTE_MAX, STUFE_MAX } from './innenschnitt.mjs';
import { STUMPF_AB } from '../gemeinsam/einsturzkappen.mjs';
import { netzSchneiden, netzTeil, instanzenWeg, zurueckbauen } from './einsturzschnitt.mjs';
import { bruchBauen, Flaechen, wandStueck } from './einsturzbruch.mjs';
import { FELD, Form, bruchQuader, schuttMaterial, teileMaterial, trummerFormen, zz } from './truemmerformen.mjs';
import { SPAREN } from './sparen.mjs';
import { ART } from './rauchpool.mjs';

export const EINSTURZ_BILD = Object.freeze({ nah: SPAREN ? 45 : 110, weit: SPAREN ? 160 : 420, kante: 220, raster: SPAREN ? 0.9 : 0.5, menge: SPAREN ? 0.35 : 1 });   // m Reichweite kleiner und großer Trümmer, der gezackten Kante; m Raster des Schuttbergs; Anteil der Trümmer
const WOLKE = { je: SPAREN ? 6 : 26, los: SPAREN ? 6 : 30, r: SPAREN ? [6, 9] : [4.5, 8], dicht: 0.95, T: [4, 7], vor: 0.25, nach: 1 };   // Staubwolke über dem wachsenden Schutt: Ballen je s und Haushälfte, sofort beim Losbrechen, Radius (m), Deckkraft, Dauer (s); s Vorsprung vor dem Schutt, s danach
// Trümmerarten: Zahl je 100 m² Grundriss, Größe von … bis, größte Neigung (Rad), so tief steckt das Stück im Berg (Anteil seiner Höhe), gross = weit sichtbar
const NAHT = 0.5;   // m 26.12. Gregor (Pkt 0210: Splitter in der Luft): Teile vor der Fuge zweier Häuser gehören keinem allein, sie fallen mit dem ersten
const ARTEN = {
  wand: { n: 4.5, g: [0.85, 1.1], kipp: 0.42, tief: 0.3, gross: true }, decke: { n: 5, g: [0.7, 1.15], kipp: 0.4, tief: 0.35, gross: true }, platte: { n: 26, g: [0.8, 1.9], kipp: 0.6, tief: 0.4, gross: true }, mauer: { n: 34, g: [0.8, 1.9], kipp: 0.7, tief: 0.35, gross: true },
  brocken: { n: 95, g: [0.6, 2.2], kipp: 3, tief: 0.4 }, ziegel: { n: 120, g: [0.8, 1.2], kipp: 0.9, tief: 0.2 }, brett: { n: 22, g: [0.8, 1.9], kipp: 0.5, tief: 0.2 }, stange: { n: 14, g: [0.7, 1.6], kipp: 0.6, tief: 0 }, blech: { n: 4, g: [0.8, 1.5], kipp: 0.5, tief: 0 },
  tuer: { n: 2.2, g: [1, 1], kipp: 0.35, tief: 0.2 }, stuhl: { n: 1.6, g: [1, 1], kipp: 1.4, tief: -0.4 }, matratze: { n: 1.1, g: [1, 1], kipp: 0.3, tief: 0.2 }, kleidung: { n: 7, g: [0.8, 1.2], kipp: 0.2, tief: -0.6 }, papier: { n: 24, g: [0.9, 1.2], kipp: 0.2, tief: -1 }, kabel: { n: 5, g: [0.8, 1.6], kipp: 0.2, tief: -0.5 },
};
// Fertigteil der Außenwand mit Resten des Fensterlochs, 2,8 × 2,7 m: der Sturz ist gebrochen, ein Pfeiler nur noch ein Stumpf; außen Beton in Hausfarbe (instanceColor), an
// den Rändern Kies, aus den Brüchen ragt Bewehrung
function wandplatte() {
  const f = new Form(), feld = n => (Math.abs(n.y) > 0.6 ? FELD.beton : FELD.kies), q = (b, t, x, z, saat, enden, w = 0) => f.dazu(bruchQuader(b, 0.24, t, { enden, kante: 0.05, n: [6, 1, 4], saat }), { feld, m: 1.4, ort: [x, 0, z], dreh: [0, w, 0], ton: 1 });
  q(2.8, 0.85, 0, 0.92, 3, [0.1, 0.45]); q(1.5, 0.5, -0.65, -1.1, 5, [0.05, 0.6], 0.04); q(0.7, 1.45, -1.05, -0.18, 7, [0.04, 0.05]); q(0.75, 0.6, 1.0, 0.32, 9, [0.2, 0.2], -0.06);
  for (let i = 0; i < 7; i++) { const l = 0.25 + 0.5 * zz(i, 13), am = i < 4; f.dazu(new THREE.CylinderGeometry(0.008, 0.008, l, 4).rotateX(am ? Math.PI / 2 : 0).rotateZ(am ? 0 : Math.PI / 2), { feld: FELD.rost, m: 0.4, ort: am ? [0.75 + i * 0.16, 0.02, -l / 2] : [0.1 + l / 2, 0.02, -1.25 + (i - 4) * 0.14], dreh: [(zz(i, 15) - 0.5) * 0.6, (zz(i, 17) - 0.5) * 0.7, (zz(i, 19) - 0.5) * 0.5] }); }
  return f.fertig(0.55);
}
function deckenplatte() {
  const f = new Form().dazu(bruchQuader(3.0, 0.2, 1.6, { enden: [0.12, 0.5], kante: 0.03, n: [8, 1, 6], saat: 4 }), { feld: n => (Math.abs(n.y) > 0.7 ? FELD.beton : FELD.kies), m: 1.1, ton: 1.05 });
  for (let i = 0; i < 6; i++) { const z = -0.65 + i * 0.26, l = 0.3 + 0.5 * zz(i, 3), w = (zz(i, 5) - 0.5) * 0.8; f.dazu(new THREE.CylinderGeometry(0.009, 0.009, l, 4).rotateZ(Math.PI / 2), { feld: FELD.rost, m: 0.4, ort: [1.25 + l / 2, -0.02 - Math.abs(w) * 0.1, z], dreh: [0, w, -0.25 * zz(i, 7)] }); } return f.fertig(0.55);
}

const ACHSE = new THREE.Vector3(), V = new THREE.Vector3();
export class EinsturzBild {
  // k: { scene, wurzel: ganze Szene, gelaende, kollision, innen, innenH, haus: Hausnetze (client/haeuser.mjs), info: Hausinfo }
  constructor(k) {
    Object.assign(this, k); this.E = this.gelaende.einsturz; this.bauten = new Map(); this.arten = null; this.t = 0; this.stand = -1; this.auge = { x: 1e9, z: 1e9 }; this.zaehler = { netze: 0, instanzen: 0 };
    this.laeuft = []; this.warnungen = []; this.qualm = []; this.klone = new Map();   // fallende Abschnitte, knirschende Abschnitte
    this.innen?.beiNeu?.push(neu => { for (const h of neu) { const E = this.E?.haeuser.get(h.nr); if (E && this.bauten.has(h.nr)) { E.kaestenBild = null; this.bauen(E); this.auge.x = 1e9; } } });   // Innenräume nachgeladen: Bruchkante mit den wirklichen Zimmern
    this.haus.beiKachel = inhalt => { if (!this.E?.n) return; for (const o of inhalt.alle) this.ausschneiden(o, true); this.offenesProfil(); };
  }
  // so viel ragt vom Haus über seinen Umriss (Balkone, Traufen), höchstens der halbe Abstand zum Nachbarhaus
  saum(nr) {
    const ring = this.E.ringe[nr]; let m = 1.9; const { A } = this.E.T(nr), x0 = Math.min(...ring.map(p => p[0])) - 4, x1 = Math.max(...ring.map(p => p[0])) + 4, z0 = Math.min(...ring.map(p => p[1])) - 4, z1 = Math.max(...ring.map(p => p[1])) + 4; let eng = false; const nachbarn = [];
    this.E.ringe.forEach((r, i) => { if (i === nr || !r?.length) return; let nah = false; if (r.some(p => p[0] > x0 - 2 && p[0] < x1 + 2 && p[1] > z0 - 2 && p[1] < z1 + 2) || (Math.hypot(r[0][0] - ring[0][0], r[0][1] - ring[0][1]) < 120 && ring.some(p => randAbstand(r, p[0], p[1]) < 3))) nachbarn.push({ r, nr: i, oben: (this.info?.[i]?.zg ?? 0) + (this.info?.[i]?.hf ?? 99) }); for (const p of r) if (p[0] > x0 && p[0] < x1 && p[1] > z0 && p[1] < z1) { nah = true; m = Math.min(m, Math.max(0.05, randAbstand(ring, p[0], p[1]) / 2)); const u = p[0] * A.ux + p[1] * A.uz, v = -p[0] * A.uz + p[1] * A.ux; if (u > A.u0 + 0.2 && u < A.u1 - 0.2 && v > A.v0 + 0.2 && v < A.v1 - 0.2) eng = true; } if (nah || r.some(p => p[0] > x0 - 60 && p[0] < x1 + 60 && p[1] > z0 - 60 && p[1] < z1 + 60)) for (const p of ring) m = Math.min(m, Math.max(0.05, randAbstand(r, p[0], p[1]) / 2)); });
    // Netze schneiden: immer der volle Überstand (Rinnen, Stirnbretter, Ortgang); steht ein Haus dicht daneben, gehört ein Dreieck zu dem Haus, dem es näher liegt
    const abstand = (r, x, z) => (imPolygon(r, x, z) ? 0 : randAbstand(r, x, z));
    // Angebaut: die gemeinsame Giebelwand geht mit (dafür bekommt der Nachbar eine eigene: trennwand), ebenso was dicht am Haus über dem Dach des Nachbarn hängt
    return { m, eng, weit: 1.9, nachbarn: nachbarn.filter(n => n.r.some(p => abstand(ring, ...p) < 0.6) || ring.some(p => abstand(n.r, ...p) < 0.6)), nah: nachbarn.length ? (x, z, y = -1e9, wand = false) => { const d = abstand(ring, x, z); return d === 0 || (wand && d < 0.3) || nachbarn.every(n => d < abstand(n.r, x, z) + (d < 1.2 ? NAHT : 0) || (d < 0.8 && y > n.oben)); } : null };
  }
  // Kästen eines Hauses für Schnitt und Shader
  kaesten(E) {
    const { A } = E.T, S = (E.saum ??= this.saum(E.nr)), y = (E.yf ?? this.gelaende.terrainAn(...E.ring[0]));
    return E.kasten.map(k => { const breit = k.u1 - k.u0, n = breit >= 9 ? Math.max(1, E.e) : 1, st = breit >= STUMPF_AB && this.innen?.nachNr.get(E.nr) !== undefined, sa = zz(E.nr, k.u0), sb = zz(E.nr, k.u1 + 3), b = A.v1 - A.v0, rand = S.eng ? 0.7 : Math.min(breit * 0.45, KANTE_MAX + (n > 2 ? STUFE_MAX : st ? 0.6 : 0));
      const weg = (u, v, h, luft = 0) => h - y > 0.12 && u > k.u0 - S.weit && u < k.u1 + S.weit && (k.offenA || u > k.u0 + einKante(h - y, v - A.v0, sa, n, b, st) - luft) && (k.offenB || u < k.u1 - einKante(h - y, v - A.v0, sb, n, b, st) + luft);
      return { n, st, weg, ux: A.ux, uz: A.uz, lo: k.offenA ? k.u0 - S.weit : k.u0 + rand, hi: k.offenB ? k.u1 + S.weit : k.u1 - rand, v0: A.v0 - S.weit, v1: A.v1 + S.weit, y: y + 0.3, k, nah: S.nah, s: [k.offenA ? k.u0 - S.m : k.u0, k.offenB ? k.u1 + S.m : k.u1, A.v0 - S.m, A.v1 + S.m], saatA: sa, saatB: sb, v00: A.v0 }; });
  }
  // Anbauten tief am Boden (Müll, Bordsteine, Rohre im Vorgarten) bleiben, Teile des Hauses nicht
  ausschneiden(o, sicher = false) {
    if (!o.isMesh || o.userData.einsturzTeil || !o.geometry?.attributes?.position) return; const teil = o.material?.userData?.hausteil; if (teil === 'innen' || (!sicher && !teil && !this.frei(o))) return;
    const stand = (o.userData.einStand ??= new Map());
    for (const E of this.E.haeuser.values()) {
      const sig = E.weg.size; if (stand.get(E.nr) === sig) continue; stand.set(E.nr, sig); o.updateWorldMatrix(true, false);
      for (const K of (E.kaestenBild ??= this.kaesten(E))) { const Q = teil || sicher ? K : { ...K, y: K.y + 1.0, lo: K.k.offenA ? K.lo : K.k.u0, hi: K.k.offenB ? K.hi : K.k.u1, genau: (u, v, y) => K.weg(u, v, y) }; if (o.isInstancedMesh) { const n = instanzenWeg(o, Q); this.zaehler.instanzen += n; } else if (netzSchneiden(o, Q).geaendert) this.zaehler.netze++; }
    }
  }
  frei(o) { for (let p = o; p; p = p.parent) if (p.name === 'krim' || p.name === 'hochdach') return true; return false; }
  // Dachoberkante über der Bruchlinie u aus den Dachnetzen der Kachel
  profil(E, u) {
    const { A } = E.T, l = []; this.wurzel.traverse(o => {
      if (!o.isMesh || (o.name !== 'dach' && o.name !== 'flach') || o.isInstancedMesh || !o.geometry.boundingSphere) return; const B = o.geometry.boundingSphere, m = E.ring[0]; if (Math.hypot(B.center.x - m[0], B.center.z - m[1]) > B.radius + 5) return;
      const p = o.geometry.attributes.position.array, ix = o.geometry.index.array; for (let i = 0; i < ix.length; i += 3) { const q = [0, 1, 2].map(k => { const j = ix[i + k] * 3; return [p[j] * A.ux + p[j + 2] * A.uz - u, -p[j] * A.uz + p[j + 2] * A.ux, p[j + 1]]; }); if ((q[0][0] > 0) === (q[1][0] > 0) && (q[1][0] > 0) === (q[2][0] > 0)) continue; const v = (q[0][1] + q[1][1] + q[2][1]) / 3; if (v < A.v0 - 3 || v > A.v1 + 3) continue;
        const s = []; for (let k = 0; k < 3; k++) { const a = q[k], b = q[(k + 1) % 3]; if ((a[0] > 0) === (b[0] > 0)) continue; const t = a[0] / (a[0] - b[0]); s.push([a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]); } if (s.length === 2) l.push(s[0][0] < s[1][0] ? s : [s[1], s[0]]); }
    });
    const nr = this.info?.[E.nr], ersatz = E.yf + (nr?.hf ?? E.e * 2.8); return { da: l.length > 0, oben: v => { let y = -Infinity, d = Infinity, n = ersatz; for (const [a, b] of l) { if (v >= a[0] - 0.02 && v <= b[0] + 0.02) y = Math.max(y, a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (v - a[0]) / (b[0] - a[0] || 1)))); else { const e = Math.min(Math.abs(v - a[0]), Math.abs(v - b[0])); if (e < d) { d = e; n = Math.abs(v - a[0]) < Math.abs(v - b[0]) ? a[1] : b[1]; } } } return y > -Infinity ? y : n; } };
  }
  // Dachoberkanten an einzelnen Punkten [x, z] aus den Dachnetzen (null: kein Dach darüber)
  dachUeber(punkte) {
    const aus = punkte.map(() => null), m = punkte.reduce((s, p) => [s[0] + p[0] / punkte.length, s[1] + p[1] / punkte.length], [0, 0]), r = Math.max(...punkte.map(p => Math.hypot(p[0] - m[0], p[1] - m[1])));
    this.wurzel.traverse(o => { if (!o.isMesh || (o.name !== 'dach' && o.name !== 'flach') || o.isInstancedMesh || !o.geometry.boundingSphere) return; const B = o.geometry.boundingSphere; if (Math.hypot(B.center.x - m[0], B.center.z - m[1]) > B.radius + r) return; const p = o.geometry.attributes.position.array, ix = o.geometry.index.array;
      for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3; if (Math.hypot(p[a] - m[0], p[a + 2] - m[1]) > r + 40) continue; const n = (p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c] - p[a]); if (Math.abs(n) < 1e-6) continue;
        punkte.forEach(([x, z], k) => { const s = ((x - p[a]) * (p[c + 2] - p[a + 2]) - (z - p[a + 2]) * (p[c] - p[a])) / n, t = ((p[b] - p[a]) * (z - p[a + 2]) - (p[b + 2] - p[a + 2]) * (x - p[a])) / n; if (s < -1e-4 || t < -1e-4 || s + t > 1.0001) return; const y = p[a + 1] + (p[b + 1] - p[a + 1]) * s + (p[c + 1] - p[a + 1]) * t; if (aus[k] === null || y > aus[k]) aus[k] = y; }); } });
    return aus;
  }
  // Trennwand: wo ein Nachbarhaus direkt anschließt, steht nach dem Einsturz seine nackte Giebelwand da (auf ihr noch Reste der Tapeten des verschwundenen Hauses)
  // 26.12. Gregor (Pkt 0210: „da ist plötzlich wieder eine Hauswand, nur von dieser Seite zu sehen“): nur solange der Nachbar an dieser Stelle selbst noch steht
  trennwand(E, N) {
    const { A } = E.T, S = 0.5; for (const n of (E.saum ??= this.saum(E.nr)).nachbarn) for (let i = 0; i < n.r.length; i++) {
      const F = this.E.haeuser.get(n.nr), steht = (x, z) => !F || !F.weg.has(F.T.bei(x, z));
      const p = n.r[i], q = n.r[(i + 1) % n.r.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 0.3) continue; const ex = (q[0] - p[0]) / L, ez = (q[1] - p[1]) / L, f = imPolygon(n.r, (p[0] + q[0]) / 2 + ez * 0.1, (p[1] + q[1]) / 2 - ex * 0.1) ? -1 : 1, nx = ez * f, nz = -ex * f, zahl = Math.ceil(L / S), teile = [];
      for (let k = 0; k < zahl; k++) { const a = L * k / zahl, b = L * (k + 1) / zahl, t = (a + b) / 2, x = p[0] + ex * t, z = p[1] + ez * t, u = x * A.ux + z * A.uz; if (!imPolygon(E.ring, x + nx * 0.3, z + nz * 0.3) || !E.kasten.some(K => u > K.u0 - 0.6 && u < K.u1 + 0.6) || !steht(x - nx * 0.3, z - nz * 0.3)) continue; teile.push([a, b]); }
      if (!teile.length) continue; const ort = (t, tief) => [p[0] + ex * t - nx * tief, p[1] + ez * t - nz * tief], alle = teile.flat(), rand = this.dachUeber(alle.map(t => ort(Math.max(0.05, Math.min(L - 0.05, t)), 0.15))), innen = this.dachUeber(alle.map(t => ort(Math.max(0.05, Math.min(L - 0.05, t)), 0.9))), I = this.info?.[n.nr], sonst = (I?.zg ?? E.yf) + Math.max(2.4, (I?.hf ?? 5) * 0.55);
      const oben = alle.map((_, k) => { const w = [rand[k], innen[k]].filter(y => y !== null); return (w.length ? Math.min(...w) : sonst) - 0.06; });
      teile.forEach(([a, b], k) => wandStueck(N, { a: ort(a, -0.03), b: ort(b, -0.03), unten: E.yf - 0.6, ya: oben[2 * k], yb: oben[2 * k + 1], n: [nx, 0, nz], boden: E.yf, e: E.e, t: a, saat: E.nr * 3.1 + n.nr * 0.7 + i }));
    }
  }
  offenesProfil() { for (const [nr, b] of this.bauten) if (!b.da) { const E = this.E.haeuser.get(nr); if (E) this.bauen(E); } }
  material() {
    if (this.mat) return this.mat; const m = this.innenH?.mat, o = (q, c) => new THREE.MeshLambertMaterial({ map: q?.map ?? null, vertexColors: true, color: c, side: THREE.FrontSide });
    return (this.mat = { putz: o(m?.putz, new THREE.Color(1.9, 1.8, 1.65)), holz: o(m?.holz, new THREE.Color(1.5, 1.2, 0.9)), teile: new THREE.MeshLambertMaterial({ map: teileMaterial(!SPAREN).map, normalMap: teileMaterial(!SPAREN).normalMap ?? null, vertexColors: true }), berg: schuttMaterial(!SPAREN) });
  }
  weg(b) { for (const o of b.netze) { this.scene.remove(o); o.geometry.dispose(); } }
  // Bruchkanten und Schuttberg eines Hauses (neu, wenn ein weiterer Abschnitt fällt)
  bauen(E) {
    const alt = this.bauten.get(E.nr); if (alt) this.weg(alt); const M = this.material(), b = { netze: [], fern: null, da: true, E }, h = this.innen?.haeuser[this.innen.nachNr.get(E.nr) ?? -1]; this.bauten.set(E.nr, b); E.yf ??= this.gelaende.terrainAn(...E.ring[0]);
    const dazu = b.dazu = (geo, mat, name, schatten = true) => { if (!geo) return null; const o = new THREE.Mesh(geo, mat); o.name = name; o.userData.einsturzTeil = true; o.castShadow = schatten; o.receiveShadow = true; o.matrixAutoUpdate = false; this.scene.add(o); b.netze.push(o); return o; };
    const N = { putz: new Flaechen(), holz: new Flaechen(), teile: new Flaechen(), fern: new Flaechen(), trumm: SPAREN ? null : new Form() }, waende = h ? [...h.plan.waende.map(w => [w, 0]), ...(h.plan.og?.waende ?? []).map(w => [w, 1])] : [];
    for (const K of (E.kaestenBild = this.kaesten(E))) for (const [offen, u, richtung, saat] of [[K.k.offenA, K.k.u0, -1, K.saatA], [K.k.offenB, K.k.u1, 1, K.saatB]]) if (!offen) { const p = this.profil(E, u + richtung * 0.05); b.da &&= p.da; bruchBauen(E, { u, richtung, saat, n: K.n, st: K.st, ton: this.haus.wandFarbe?.(E.nr, ...E.ring[0]) ?? [0.55, 0.52, 0.47] }, { oben: p.oben, echt: h ? (h.plan.og ? 2 : 1) : 0, waende, tief: Math.min(3.4, 0.42 * (E.T.A.u1 - E.T.A.u0) / E.T.n + 1), stahl: E.e > 2 && !SPAREN }, N); }
    dazu(N.putz.geo(), M.putz, 'einsturz_putz'); dazu(N.holz.geo(), M.holz, 'einsturz_holz'); dazu(N.teile.geo(), M.teile, 'einsturz_bruch'); if (N.trumm?.p.length) dazu(N.trumm.fertig(1), M.teile, 'einsturz_haenger'); b.fern = dazu(N.fern.geo(), M.putz, 'einsturz_fern', false); b.nr = h ? this.innen.nachNr.get(E.nr) : -1;
    dazu(this.berg(E), M.berg, 'einsturz_berg'); b.stuecke = this.stuecke(E, alt?.stuecke); this.giebelBauen(E, b);
  }
  // Giebelwände der noch stehenden Nachbarn in eigenen Netzen: stürzt später auch der Nachbar ein, verschwinden sie, ohne dass der Schuttberg neu entsteht
  giebelBauen(E, b) {
    for (const o of b.giebel ?? []) { this.scene.remove(o); o.geometry.dispose(); b.netze.splice(b.netze.indexOf(o), 1); }
    const M = this.material(), N = { putz: new Flaechen(), holz: new Flaechen(), teile: new Flaechen(), fern: new Flaechen(), trumm: null }; this.trennwand(E, N);
    b.giebel = [[N.putz.geo(), M.putz, 'einsturz_putz'], [N.holz.geo(), M.holz, 'einsturz_holz'], [N.teile.geo(), M.teile, 'einsturz_bruch'], [N.fern.geo(), M.putz, 'einsturz_giebelfern', false]].map(l => b.dazu(...l)).filter(Boolean);
  }
  // Schuttberg: dieselbe Höhe, auf der man läuft; Ränder laufen unter das Gelände
  berg(E) {
    const { A } = E.T, S = EINSTURZ_BILD.raster, pos = [], uv = [], col = [], ix = [], b = (x, z) => this.gelaende.terrainAn(x, z);
    for (const k of E.kasten) {
      const us = [], vs = [], von = k.u0 - E.weit, bis = k.u1 + E.weit; for (let u = von; u < k.u0 - 0.05; u += S) us.push(u); if (!k.offenA) us.push(k.u0 - 0.01); for (let u = k.u0 + 0.002; u < k.u1 - 0.05; u += S) us.push(u); us.push(k.u1 - 0.002); if (!k.offenB) us.push(k.u1 + 0.01); for (let u = k.u1 + S; u < bis + S; u += S) us.push(u); for (let v = A.v0 - E.weit; v < A.v1 + E.weit + S; v += S) vs.push(v);
      const o = pos.length / 3, m = vs.length, da = []; us.forEach((u, i) => vs.forEach((v, j) => {
        const x = u * A.ux - v * A.uz, z = u * A.uz + v * A.ux, t = b(x, z), innen = imPolygon(E.ring, x, z), steht = innen && ((!k.offenA && u < k.u0) || (!k.offenB && u > k.u1)), y = steht ? null : this.E.hoehe(x, z, t); da.push(steht ? -1 : y === null ? 0 : 1);
        pos.push(x, y ?? (steht ? E.yf - 0.05 : t - 0.1), z); uv.push(x * 0.42, z * 0.42); const f = 0.62 + 0.3 * zz(Math.round(x * 1.7), Math.round(z * 1.7)) + 0.12 * Math.sin(x * 0.9 + z * 0.5), rot = zz(Math.floor(x * 0.6), Math.floor(z * 0.6) + E.nr) < 0.3 ? 0.12 : 0; col.push(f * (1 + rot), f * (0.97 - rot * 0.2), f * (0.92 - rot * 0.5)); }));
      for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < m; j++) { const p = i * m + j, q = p + m, w = [p, q, p + 1, q + 1].map(e => da[e]); if (!w.includes(1)) continue; ix.push(o + p, o + p + 1, o + q, o + p + 1, o + q + 1, o + q); }
    }
    if (!ix.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
  // Lage der Trümmer eines Hauses: { art: [[Matrix, Farbe, x, z, Abschnitt, Höhe über der Oberfläche, Höhe der Oberfläche], …] }. Je Abschnitt gewürfelt: fällt ein weiterer, bleiben die
  // vorhandenen Stücke (alt) an ihrem Platz und liegen nur höher (25.12. Gregor: „dabei ist der schon vorhandene Schuttberg verschwunden und dann wieder zusammen mit dem neuen angewachsen“)
  stuecke(E, alt = null) {
    const aus = {}, { A } = E.T, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), D = new THREE.Quaternion(), N = new THREE.Vector3(), AUF = new THREE.Vector3(0, 1, 0), X = new THREE.Euler(), H = (x, z) => this.E.hoehe(x, z), ton = this.haus.wandFarbe?.(E.nr, ...E.ring[0]) ?? [0.55, 0.52, 0.47], hell = Math.max(...ton, 0.2);
    const da = new Set(); for (const [art, l] of Object.entries(alt ?? {})) for (const s of l) { const y = H(s[2], s[3]) ?? s[6]; da.add(s[4]); s[6] = y; s[0].elements[13] = y + s[5]; (aus[art] ??= []).push(s); }
    for (const i of E.weg) if (!da.has(i)) {
      const ua = E.T.von(i), ub = E.T.bis(i), K = E.kasten.find(q => ua > q.u0 - 0.01 && ub < q.u1 + 0.01); if (!K) continue;
      const k = { u0: ua, u1: ub, offenA: K.offenA && ua < K.u0 + 0.01, offenB: K.offenB && ub > K.u1 - 0.01, innenA: ua > K.u0 + 0.01, innenB: ub < K.u1 - 0.01 }, L = ub - ua, B = A.v1 - A.v0, F = L * B * Math.min(1.7, 0.5 + 0.13 * E.e); let s = E.nr * 7 + Math.round(ua);
      for (const [art, a] of Object.entries(ARTEN)) for (let j = 0, n = Math.max(a.gross ? 1 : 0, Math.round(F / 100 * a.n * (a.gross ? 1 : EINSTURZ_BILD.menge) * (art === 'wand' || art === 'decke' ? (E.e > 2 ? 1 : 0.35) : 1))); j < n; j++) {
        const r = q => zz(s * 0.37 + j * 1.91 + q * 5.3, q + n); s += 0.618; let x, z, y = null;
        for (let v = 0; v < 6 && y === null; v++) { const rand = a.gross ? 0.35 : 0.85, u = k.u0 - (k.offenA ? E.weit * rand : 0) + (L + (k.offenA ? E.weit * rand : 0) + (k.offenB ? E.weit * rand : 0)) * r(v * 3 + 1), w = A.v0 - E.weit * rand + (B + 2 * E.weit * rand) * r(v * 3 + 2); x = u * A.ux - w * A.uz; z = u * A.uz + w * A.ux; y = H(x, z); if (y !== null && a.gross && ((!k.offenA && !k.innenA && u < k.u0 + 1.2) || (!k.offenB && !k.innenB && u > k.u1 - 1.2))) y = null; if (y !== null && !a.gross && y - this.gelaende.terrainAn(x, z) < 0.1) y = null; }
        if (y === null) continue; const e = 0.7, hx = (H(x + e, z) ?? y - 0.3) - (H(x - e, z) ?? y - 0.3), hz = (H(x, z + e) ?? y - 0.3) - (H(x, z - e) ?? y - 0.3), g = a.g[0] + (a.g[1] - a.g[0]) * r(20);
        Q.setFromUnitVectors(AUF, N.set(-hx, 2 * e, -hz).normalize()).multiply(D.setFromEuler(X.set(0, r(21) * 6.283, 0))).multiply(D.setFromEuler(X.set((r(22) - 0.5) * a.kipp, 0, (r(23) - 0.5) * a.kipp)));
        const hoch = { wand: 0.2, decke: 0.2, platte: 0.13, mauer: 0.12, brocken: 0.2, ziegel: 0.065, brett: 0.03, tuer: 0.04, stuhl: 0.45, matratze: 0.19, papier: 0.012, kleidung: 0.05 }[art] ?? 0.04; const ueber = hoch * g * (0.5 - a.tief); M.compose(new THREE.Vector3(x, y + ueber, z), Q, new THREE.Vector3(g, g, g));
        const f = 0.8 + 0.35 * r(24); (aus[art] ??= []).push([M.clone(), art === 'wand' ? ton.map(c => (0.28 + 0.42 * c / hell) * f) : [f, f, f], x, z, i, ueber, y]);
      }
    }
    return aus;
  }
  // je Trümmerart ein Netz: die Stücke der Häuser in Reichweite
  verteilen(x, z) {
    if (!this.arten) { const f = trummerFormen(!SPAREN); this.arten = {}; for (const art of Object.keys(ARTEN)) this.arten[art] = { geo: art === 'wand' ? wandplatte() : art === 'decke' ? deckenplatte() : f[art](), netz: null }; }
    for (const [art, a] of Object.entries(this.arten)) {
      const w = ARTEN[art].gross ? EINSTURZ_BILD.weit : EINSTURZ_BILD.nah, l = []; for (const b of this.bauten.values()) { const e = this.laeuft.find(q => q.b === b && q.t < q.dauer); for (const s of b.stuecke[art] ?? []) { s[7] = -1; if ((!e || e.alte?.has(s)) && Math.hypot(s[2] - x, s[3] - z) < w) l.push(s); } }
      if (a.netz && a.netz.userData.platz < l.length) { this.scene.remove(a.netz); a.netz.dispose(); a.netz = null; }
      if (!a.netz) { if (!l.length) continue; const platz = Math.ceil(l.length * 1.3) + 8, m = (a.netz = new THREE.InstancedMesh(a.geo, teileMaterial(!SPAREN), platz)); m.userData.platz = platz; m.userData.einsturzTeil = true; m.name = 'einsturz_' + art; m.castShadow = !!ARTEN[art].gross; m.receiveShadow = true; m.setColorAt(0, new THREE.Color(1, 1, 1)); this.scene.add(m); }
      const C = new THREE.Color(); l.forEach((s, i) => { s[7] = i; a.netz.setMatrixAt(i, s[0]); a.netz.setColorAt(i, C.setRGB(...s[1])); }); a.netz.count = l.length; a.netz.visible = l.length > 0; a.netz.instanceMatrix.needsUpdate = a.netz.instanceColor.needsUpdate = true; a.netz.computeBoundingSphere();
    }
  }
  // ein oder mehrere Abschnitte [[Haus, Abschnitt], …] stürzen ein (Endzustand)
  setzen(liste) { const neu = new Set(); for (const [nr, i] of liste) { const E = this.E.setzen(nr, i); if (E) { E.kaestenBild = null; neu.add(E); } } for (const E of neu) { this.bauen(E); for (const n of (E.saum ??= this.saum(E.nr)).nachbarn) { const F = this.E.haeuser.get(n.nr), b = this.bauten.get(n.nr); if (F && b && !neu.has(F)) this.giebelBauen(F, b); } const hk = this.innen?.nachNr.get(E.nr); if (hk !== undefined) this.innenH?.moebelNeu(); } if (neu.size) { this.t = 0; this.auge.x = 1e9; this.schneiden(); } return neu.size; }
  schneiden() { this.wurzel.traverse(o => this.ausschneiden(o)); }
  // ---- Bewegung. Vorwarnung: Putz und Staub rieseln aus den Fugen, es knirscht; zehntel < 0 in der Nachricht: nur Risse (einmal), sonst s bis zum Einsturz
  mitteVon(nr, i) { const T = this.E.T(nr), { A } = T, u = (T.von(i) + T.bis(i)) / 2, v = (A.v0 + A.v1) / 2, x = u * A.ux - v * A.uz, z = u * A.uz + v * A.ux; return { T, A, x, z, y: this.gelaende.terrainAn(x, z), hoch: (this.info?.[nr]?.hf ?? this.E.geschosse(nr) * 2.8) + 0.5 }; }
  nahe(x, z, weit) { const c = this.kamera.position; return Math.hypot(c.x - x, c.z - z) < weit; }
  warnen(nr, i, s) { const m = this.mitteVon(nr, i); if (!this.nahe(m.x, m.z, 220)) return; this.warnungen.push({ nr, i, m, t: s > 0 ? s : 1.2, ernst: s > 0, takt: 0, ton: 0 }); }
  // Staub an einer Stelle der Außenwand: oben rieselnd (fallend) oder als Ballen
  wandpunkt(m, i, r = Math.random) { const { T, A } = m, u = T.von(i) + (T.bis(i) - T.von(i)) * r(), s = r() < 0.5 ? A.v0 - 0.15 : A.v1 + 0.15; return [u * A.ux - s * A.uz, m.y + 1 + (m.hoch - 1.5) * r(), u * A.uz + s * A.ux]; }
  warnSchritt(dt) {
    for (const w of this.warnungen) {
      w.t -= dt; w.takt -= dt; w.ton -= dt; if (w.takt > 0) continue; w.takt = w.ernst ? 0.09 : 0.14; const E = this.effekte, P = this.rauch?.gross; if (P) P.boden = w.m.y - 0.3;
      for (let k = 0; k < (w.ernst ? 3 : 1); k++) { const p = this.wandpunkt(w.m, w.i); E?.staub.ausstossen(...p, 7, { streu: 0.7, auf: 0.1, leben: 1.1 }); if (P && Math.random() < 0.5) P.neu(ART.STAUB, ...p, (Math.random() - 0.5) * 0.8, -0.8, (Math.random() - 0.5) * 0.8, 0.25, 1.1 + Math.random(), 0.32, 2.2, 0.8, -0.35); }
      if (w.ton <= 0) { w.ton = w.ernst ? 0.9 + Math.random() * 0.5 : 9; const p = this.wandpunkt(w.m, w.i); this.ton?.()?.spiele('hausKnirschen', p, w.ernst ? 1.5 : 0.9, 0.85 + Math.random() * 0.3, { hall: true, angekommen: true, weite: w.ernst ? 420 : 260, quelle: 'w' + w.nr }); }
    }
    this.warnungen = this.warnungen.filter(w => w.t > 0);
  }
  // Werkstoff ohne die Lücken-Prüfung: der fallende Teil liegt ja gerade in der Lücke (gleiches Shader-Programm)
  werkstoff(mat) { const da = this.klone.get(mat); if (da) return da; const c = mat.clone(), KEINE = { value: 0 }; if (mat.onBeforeCompile) c.onBeforeCompile = (sh, r) => { mat.onBeforeCompile.call(mat, sh, r); if (sh.uniforms.uEinN) sh.uniforms.uEinN = KEINE; }; c.customProgramCacheKey = () => mat.customProgramCacheKey(); this.klone.set(mat, c); return c; }
  // Hülle der Abschnitte ablösen, bevor sie aus den Netzen geschnitten wird: je Abschnitt zwei Hälften, die verschieden schnell nachgeben
  abloesen(E, neue) {
    const aus = [], vor = E.T.n > 1 && this.E.geschosse(E.nr) > 2 ? 1.6 : 0.3; for (const i of neue) for (const s of [0, 1]) {
      const T = E.T, L = (T.bis(i) - T.von(i)) / 2, S = (E.saum ??= this.saum(E.nr)), a = T.von(i) + L * s, b = a + L, g = new THREE.Group(), K = { ux: T.A.ux, uz: T.A.uz, lo: a <= T.A.u0 + 0.01 ? a - S.weit : a + (s ? 0 : vor), hi: b >= T.A.u1 - 0.01 ? b + S.weit : b - (s ? vor : 0), v0: T.A.v0 - S.weit, v1: T.A.v1 + S.weit, y: (E.yf ?? 0) + 0.3, nah: S.nah };
      this.wurzel.traverse(o => {
        if (!o.isMesh || !o.visible || o.userData.einsturzTeil) return; const teil = o.material?.userData?.hausteil; if (teil === 'innen' || Array.isArray(o.material)) return; const glas = o.isInstancedMesh && o.geometry.attributes.aLoch; if (!teil && !glas && !this.frei(o)) return;
        if (o.isInstancedMesh) { const l = [], M = o.instanceMatrix.array; for (let q = 0; q < o.count; q++) { const p = q * 16, x = M[p + 12], z = M[p + 14], u = x * K.ux + z * K.uz, v = -x * K.uz + z * K.ux; if (u >= K.lo && u < K.hi && v > K.v0 && v < K.v1 && M[p + 13] > K.y && (M[p] || M[p + 2] || M[p + 5]) && (!K.nah || K.nah(x, z, M[p + 13]))) l.push(q); } if (!l.length) return;
          const m = new THREE.InstancedMesh(o.geometry, glas ? (this.glasDunkel ??= new THREE.MeshLambertMaterial({ color: 0x1b242c, side: THREE.DoubleSide })) : this.werkstoff(o.material), l.length), X = new THREE.Matrix4(), C = new THREE.Color(); l.forEach((q, k) => { o.getMatrixAt(q, X); m.setMatrixAt(k, X); if (o.instanceColor && !glas) { o.getColorAt(q, C); m.setColorAt(k, C); } }); m.frustumCulled = false; g.add(m); return; }
        const t = netzTeil(o, K); if (t) { const m = new THREE.Mesh(t, this.werkstoff(o.material)); m.castShadow = o.castShadow; m.receiveShadow = true; m.userData.eigen = true; g.add(m); }
      });
      g.traverse(o => { o.userData.einsturzTeil = true; }); aus.push({ g, s, u: (a + b) / 2, v: (T.A.v0 + T.A.v1) / 2, i });
    }
    return aus;
  }
  // Abschnitte fallen; neu = eben passiert und in Sichtweite: mit Bewegung, sonst gleich im Endzustand
  fallen(liste, neu) {
    liste = liste.filter(([nr, i]) => this.E.ringe[nr] && !this.E.weg(nr, i)); if (!liste.length) return; const nah = neu ? liste.filter(([nr, i]) => { const m = this.mitteVon(nr, i); return this.nahe(m.x, m.z, 380); }) : [];
    this.warnungen = this.warnungen.filter(w => !liste.some(([nr, i]) => nr === w.nr && i === w.i)); const teile = []; for (const nr of new Set(nah.map(e => e[0]))) { const m = this.mitteVon(nr, 0), E = this.E.haeuser.get(nr) ?? { nr, T: this.E.T(nr), yf: this.innen?.haeuser[this.innen.nachNr.get(nr) ?? -1]?.plan.yf ?? this.info?.[nr]?.zg ?? m.y }; teile.push([nr, this.abloesen(E, nah.filter(e => e[0] === nr).map(e => e[1]))]); }
    const vorher = new Map(teile.map(([nr]) => [nr, this.bergStand(nr)]));
    this.setzen(liste);
    for (const [nr, l] of teile) { const E = this.E.haeuser.get(nr), b = this.bauten.get(nr), hoch = this.mitteVon(nr, 0).hoch, e = { E, b, l, t: 0, hoch, dauer: Math.sqrt(2 * hoch / 6.2), staub: 0, boden: this.mitteVon(nr, l[0].i), berge: b.netze.filter(o => o.name === 'einsturz_berg') }; for (const q of l) { q.g.position.y = 0; this.scene.add(q.g); } this.bergWachsen(e, vorher.get(nr)); this.laeuft.push(e); this.knall(e); }
  }
  // Höhe des Schuttbergs, wie er gerade zu sehen ist (auch mitten im Wachsen), als Funktion (x, z, Geländehöhe) → y oder null; dazu seine Trümmer. null = noch kein Berg
  bergStand(nr) {
    const E = this.E.haeuser.get(nr), b = this.bauten.get(nr); if (!E || !b) return null; const kasten = E.kasten, e = this.laeuft.findLast(q => q.b === b && q.auf < 1), auf = e?.auf ?? 1, von = e?.von;
    return { stuecke: b.stuecke, y: (x, z, t) => { const y = this.E.hoeheVon(E, kasten, x, z, t); return y === null || auf >= 1 ? y : (von?.(x, z, t) ?? y - E.hoch - 1) * (1 - auf) + y * auf; } };
  }
  // Der neue Berg wächst aus dem vorhandenen heraus: jeder Punkt startet auf der alten Höhe, wo noch nichts lag, unter dem Boden
  bergWachsen(e, alt) {
    e.auf = 0; if (!alt) { for (const o of e.berge) { o.position.y = -(e.E.hoch + 1); o.updateMatrix(); } return; } const m = e.berge[0], P = m?.geometry.attributes.position; e.von = alt.y; if (!P) return; const n = P.count, bis = new Float32Array(n), ab = new Float32Array(n), hub = e.E.hoch + 1;
    for (let i = 0; i < n; i++) { const x = P.getX(i), z = P.getZ(i), y = P.getY(i); bis[i] = y; ab[i] = alt.y(x, z, this.gelaende.terrainAn(x, z)) ?? y - hub; } P.setUsage(THREE.DynamicDrawUsage); e.formt = { P, ab, bis };
    e.alte = new Map(); const da = new Set(Object.values(alt.stuecke).flat()); for (const l of Object.values(e.b.stuecke)) for (const s of l) if (da.has(s)) e.alte.set(s, alt.y(s[2], s[3], this.gelaende.terrainAn(s[2], s[3])) ?? s[6] - hub);
    this.bergFormen(e, 0);
  }
  bergFormen(e, auf) {
    const { P, ab, bis } = e.formt, Y = P.array; for (let i = 0; i < bis.length; i++) Y[i * 3 + 1] = ab[i] + (bis[i] - ab[i]) * auf; P.needsUpdate = true;
    for (const [s, y0] of e.alte) s[0].elements[13] = y0 + (s[6] - y0) * auf + s[5];
    for (const [art, a] of Object.entries(this.arten ?? {})) { if (!a.netz) continue; let neu = false; for (const s of e.b.stuecke[art] ?? []) if (s[7] >= 0 && s[7] < a.netz.count && e.alte.has(s)) { a.netz.setMatrixAt(s[7], s[0]); neu = true; } if (neu) a.netz.instanceMatrix.needsUpdate = true; }
  }
  // Krach (tools/einsturz_ton.py): das Grollen des ganzen Einsturzes, dazu dumpfe Schläge der Stockwerke und Nachrutschen; mit Schallgeschwindigkeit, weit zu hören
  knall(e) {
    const m = e.boden, p = [m.x, m.y + 3, m.z], d = Math.hypot(this.kamera.position.x - m.x, this.kamera.position.z - m.z), spaeter = d > 30 ? d / 343 : 0, gross = Math.min(1, e.hoch / 18), nr = e.E.nr, T = (id, vol, hoehe, k, weite) => () => this.ton?.()?.spiele(id, p, vol, hoehe, { hall: true, angekommen: true, weite, quelle: k + nr });
    e.toene = [[spaeter, T(e.hoch > 9 ? 'hausEinsturzGross' : 'hausEinsturzKlein', 2.6, 1, 'g', 1400)], [spaeter + e.dauer * 0.5, T('einschlag', 1.3 + gross, 0.45, 'd', 900)], [spaeter + e.dauer, () => { T('einschlag', 1.8 + gross, 0.33, 'f', 1100)(); this.beben?.((0.45 + 0.75 * gross) * Math.max(0, 1 - d / 190)); }], [spaeter * 0.4, () => this.beben?.((0.2 + 0.3 * gross) * Math.max(0, 1 - d / 120))], [spaeter + e.dauer + 2.2, T('stammBruch', 0.9, 0.45, 'n', 250)], [spaeter + e.dauer + 5, T('hausKnirschen', 0.7, 0.8, 'k', 250)]];
  }
  staubArt() { const r = Math.random(); return r < 0.42 ? ART.STAUB : r < 0.8 ? ART.DUNST : ART.RAUCH; }   // Putz, Beton, Ziegelmehl: graubeige, nicht gelb
  // Staubballen, der an einer Längsseite aus dem Haus quillt
  schwall(P, A, m, um, tempo, dicht, leben, gross = 1) {
    const s = Math.random() < 0.5 ? -1 : 1, v = s < 0 ? A.v0 : A.v1, u = um + (Math.random() - 0.5) * 7, quer = (Math.random() - 0.5) * tempo * 0.7, g = 0.5 + Math.random() * 0.5;
    P.neu(this.staubArt(), u * A.ux - v * A.uz, m.y + 0.5 + Math.random() * 2.5, u * A.uz + v * A.ux, -A.uz * s * tempo + A.ux * quer, 0.5 + 1.8 * Math.random(), A.ux * s * tempo + A.uz * quer, 1 + g, (4 + 6 * g) * gross, dicht, leben, 1.0, 0.28);
  }
  // nach dem Einsturz: aus dem Berg steigt weiter Staub auf und zieht mit dem Wind ab, einzelne Trümmer rutschen nach
  qualmSchritt(dt) {
    for (const q of this.qualm) {
      q.t += dt; q.takt -= dt; q.ton -= dt; const P = this.rauch?.gross, rest = 1 - q.t / q.dauer, m = q.m; if (!P || q.takt > 0 || rest <= 0) continue; P.boden = m.y - 0.3; q.takt = (SPAREN ? 0.7 : 0.2) / (0.35 + 0.65 * rest);
      const u = q.l[Math.floor(Math.random() * q.l.length)] + (Math.random() - 0.5) * 8, v = q.A.v0 + (q.A.v1 - q.A.v0) * Math.random(), x = u * q.A.ux - v * q.A.uz, z = u * q.A.uz + v * q.A.ux; P.neu(this.staubArt(), x, m.y + 1 + 2.5 * Math.random(), z, (Math.random() - 0.5) * 1.2, 1.1 + 1.6 * Math.random(), (Math.random() - 0.5) * 1.2, 1.5, 6 + 6 * Math.random(), 0.2 + 0.32 * rest, 7 + 6 * Math.random(), 0.25, 0.35);
      if (q.ton <= 0) { q.ton = 2 + 4 * Math.random(); this.effekte?.brocken?.ausstossen(x, m.y + q.hoch * Math.random(), z, 5, { streu: 1.2, auf: 0.2, leben: 1.4 }); this.ton?.()?.spiele('einschlagHolz', [x, m.y + 2, z], 0.7, 0.4 + 0.25 * Math.random(), { weite: 90 }); }
    }
    this.qualm = this.qualm.filter(q => q.t < q.dauer);
  }
  // 25.12. Gregor: „Beim Einstürzen sollte so viel Rauch entstehen, dass man gar nicht so richtig sieht, wie der Schuttberg wächst“ – dichte Ballen stehen von Anfang an über der ganzen Grundfläche
  // des fallenden Teils samt Überlauf des Schutts und quellen nach außen; sie bleiben stehen, bis der Berg liegt
  wolke(e, P, m, dt) {
    const { A } = e.E.T, W = WOLKE, weit = e.E.weit, hoch = e.E.hoch, z = Math.random, L = (e.E.T.bis(0) - e.E.T.von(0)) / 4; e.wolke = (e.wolke ?? W.los * e.l.length) + dt * W.je * e.l.length * (e.t < 0.6 ? 1.6 : 1);
    for (; e.wolke >= 1; e.wolke--) {
      const q = e.l[Math.floor(z() * e.l.length)], rand = z() < 0.6, s = z() < 0.5 ? -1 : 1, u = q.u + (z() - 0.5) * 2 * (L + weit * 0.6), v = rand ? (s < 0 ? A.v0 - weit * (0.2 + 0.7 * z()) : A.v1 + weit * (0.2 + 0.7 * z())) : A.v0 + (A.v1 - A.v0) * z(), aus = rand ? s * (1 + 2.2 * z()) : (z() - 0.5) * 1.5, g = z();
      P.neu(g < 0.62 ? ART.STAUB : ART.DUNST, u * A.ux - v * A.uz, m.y + 0.8 + (hoch + 2.5) * z() * (rand ? 0.7 : 1), u * A.uz + v * A.ux, -A.uz * aus, 0.3 + 0.9 * z(), A.ux * aus, 2.6 + 1.2 * g, W.r[0] + (W.r[1] - W.r[0]) * z(), W.dicht, W.T[0] + (W.T[1] - W.T[0]) * z(), 0.8, 0.12);
    }
  }
  fallSchritt(dt) {
    for (const e of this.laeuft) {
      e.t += dt; const { A } = e.E.T, P = this.rauch?.gross, m = e.boden; if (P) P.boden = m.y - 0.3; for (const t of e.toene) if (t[1] && e.t >= t[0]) { t[1](); t[1] = null; }
      let fertig = true; for (const q of e.l) {   // unten gibt es nach, der Teil sackt ein und kippt leicht; im Boden verschwindet, was der Schuttberg zudeckt
        const t = Math.max(0, e.t - q.s * 0.28 - (q.i % 3) * 0.15), f = Math.min(e.hoch + 1, 3.1 * t * t), k = Math.min(1, f / e.hoch), w = (q.s ? 1 : -1) * 0.1 * k * k, x = q.u * A.ux - q.v * A.uz, z = q.u * A.uz + q.v * A.ux; if (f < e.hoch + 1) fertig = false;
        q.g.position.set(0, 0, 0); q.g.quaternion.setFromAxisAngle(ACHSE.set(-A.uz, 0, A.ux), w); const v = V.set(x, m.y, z).applyQuaternion(q.g.quaternion); q.g.position.set(x - v.x, m.y - v.y - f, z - v.z); q.g.visible = f < e.hoch + 0.9;
      }
      const auf = Math.max(0, Math.min(1, (e.t - WOLKE.vor - 0.3 * e.dauer) / (0.75 * e.dauer + WOLKE.vor))); if (auf !== e.auf) { e.auf = auf; if (e.formt) { if (this.bauten.get(e.E.nr) === e.b) this.bergFormen(e, auf); } else for (const o of e.berge) { o.position.y = -(1 - auf) * (e.E.hoch + 1); o.updateMatrix(); } }
      if (P && e.t < e.dauer + WOLKE.nach) this.wolke(e, P, m, dt);
      if (P && e.t < e.dauer + 0.5 && (e.staub -= dt) <= 0) {   // Staub: quillt unten nach allen Seiten heraus, steigt an der Bruchkante hoch
        e.staub = SPAREN ? 0.12 : 0.05; for (const q of e.l) { this.schwall(P, A, m, q.u, 2 + 6 * Math.random(), 0.62, 5 + 6 * Math.random());
          const y = m.y + Math.max(1, e.hoch - 3.1 * e.t * e.t) * (0.3 + 0.7 * Math.random()), u = q.u + (Math.random() - 0.5) * 7, v2 = A.v0 + (A.v1 - A.v0) * Math.random(); P.neu(this.staubArt(), u * A.ux - v2 * A.uz, y, u * A.uz + v2 * A.ux, (Math.random() - 0.5) * 3, -1.5, (Math.random() - 0.5) * 3, 1.2, 5 + 4 * Math.random(), 0.5, 3.5 + 4 * Math.random(), 0.9, 0.2); }
        this.effekte?.staub.ausstossen(m.x, m.y + 2, m.z, 10, { streu: 9, auf: 4, leben: 1.6 });
      }
      if (P && !e.stoss && e.t > e.dauer * 0.92) {   // Aufschlag: eine Druckwelle aus Staub rollt über den Boden, danach steht die Wolke lange über den Trümmern
        e.stoss = true; const gross = Math.min(1, e.hoch / 18), n = SPAREN ? 8 : Math.round(18 + 34 * gross); for (let i = 0; i < n; i++) this.schwall(P, A, m, e.l[i % e.l.length].u, (5 + 9 * Math.random()) * (0.6 + 0.4 * gross), 0.6, 8 + 7 * Math.random(), 1.25);
        this.effekte?.brocken?.ausstossen(m.x, m.y + 1.5, m.z, 40, { streu: 8, auf: 6, leben: 1.6 }); this.qualm.push({ A, m, l: e.l.map(q => q.u), hoch: e.hoch, t: 0, dauer: SPAREN ? 6 : 10 + 16 * gross, takt: 0, ton: 1.5 });
      }
      if (fertig && auf >= 1) { for (const q of e.l) { this.scene.remove(q.g); q.g.traverse(o => { if (o.isInstancedMesh) o.dispose(); else if (o.userData.eigen) o.geometry.dispose(); }); } e.fertig = true; this.auge.x = 1e9; }
    }
    if (this.laeuft.some(e => e.fertig)) this.laeuft = this.laeuft.filter(e => !e.fertig);
  }
  leeren() { for (const e of this.laeuft) for (const q of e.l) this.scene.remove(q.g); this.laeuft.length = this.warnungen.length = this.qualm.length = 0; this.E.leeren(); for (const b of this.bauten.values()) this.weg(b); this.bauten.clear(); this.wurzel.traverse(o => { if (o.userData.einStand) { zurueckbauen(o); delete o.userData.einStand; } }); einU.uEinN.value = 0; this.auge.x = 1e9; if (this.arten) this.verteilen(0, 0); this.innenH?.moebelNeu(); }
  aktualisieren(dt, x, z) {
    if (this.warnungen.length) this.warnSchritt(dt); if (this.laeuft.length) this.fallSchritt(dt); if (this.qualm.length) this.qualmSchritt(dt);
    if (!this.E?.n) return; this.t -= dt; for (const b of this.bauten.values()) if (b.fern) b.fern.visible = !this.innenH?.gebaut.get(b.nr)?.gr.visible;
    if (Math.hypot(x - this.auge.x, z - this.auge.z) > 8) {
      this.auge = { x, z }; this.verteilen(x, z); const l = []; for (const { E } of this.bauten.values()) if (!E.saum?.eng) for (const K of E.kaestenBild) { const u = x * K.ux + z * K.uz, v = -x * K.uz + z * K.ux, d = Math.hypot(Math.max(K.s[0] - u, 0, u - K.s[1]), Math.max(K.s[2] - v, 0, v - K.s[3])); if (d < EINSTURZ_BILD.kante) l.push([d, K, E]); }
      l.sort((a, b) => a[0] - b[0]); const n = Math.min(MAX_EIN, l.length); for (let i = 0; i < n; i++) { const [, K, E] = l[i]; einU.uEinA.value[i].set(K.ux, K.uz, K.s[0], K.s[1]); einU.uEinB.value[i].set(K.s[2], K.s[3], E.yf, K.saatA); einU.uEinC.value[i].set(K.saatB, (K.k.offenA ? 1 : -1) * K.n, (K.k.offenB ? 1 : -1) * (K.st ? 2 : 1), K.v00); } einU.uEinN.value = n;
    }
    if (this.t <= 0) { this.t = 3; this.schneiden(); }   // nachgeladene oder neu gebaute Netze (Werbung, Einschüsse, Leitungen)
  }
}
