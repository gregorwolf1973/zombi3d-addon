// 0.63.0 Garagen zeichnen (nur Optik, die Kollision bleibt zu): farbige Dächer mit Blechkante, offene Tore mit Innenraum, Regal, Reifen und Kisten, teils ein Auto.
// Rechnung in gemeinsam/garagen.mjs; client/haeuser.mjs ruft das je Weltkachel auf.
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { weltSprache } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { teile } from './weltobjekte.mjs';
import { moebelFormen, formName } from './wohnmoebel.mjs';
import { Moebelbau, V, lage, einfarbig } from './wohnmoebelbau.mjs';
import { fahrrad } from './zweirad.mjs';
import { reifenBauen } from './panzerteile.mjs';
import { SPAREN } from './sparen.mjs';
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

// 18.12. Einrichtung aus den gebauten Möbelformen (client/wohnmoebel.mjs), dazu Fahrrad, Leiter, Besen, Rasenmäher und liegende Reifen; einmal gerechnet
let TEILE = null;
function garagenTeile() {
  if (TEILE) return TEILE; const f = moebelFormen(['lagerregal', 'werkbank_stahl', 'karton', 'eimer', 'lagerkiste_klein', 'werkzeugwagen']), hol = (a, v) => einfarbig(f.get(formName(a, v)));
  const reifen = new Moebelbau(1), r = reifenBauen({ r: 0.31, b: 0.2, s: 1, felge: 0x8b8e90, fein: false }).rotateZ(Math.PI / 2); for (let i = 0; i < 4; i++) { const q = r.clone().rotateY(i * 0.7).translate(0.02 * (i % 2), 0.1 + i * 0.205, 0.015 * (i % 3)); reifen.dazu(q, 'eigen_matt'); const ab = reifen.c.length - q.attributes.position.count * 3, c = q.attributes.color.array; for (let k = 0; k < c.length; k++) reifen.c[ab + k] *= c[k]; }
  const leiter = new Moebelbau(1); for (const e of [-1, 1]) leiter.klotz(1.9, 0.06, 0.025, 'metall', 0, e * 0.19, 0); for (let i = 0; i < 7; i++) leiter.stab(V(-0.81 + i * 0.27, -0.19, 0), V(-0.81 + i * 0.27, 0.19, 0), 0.013, 'metall', { seg: 7 });
  const besen = new Moebelbau(1); besen.stab(V(0, 0.1, 0), V(0, 1.45, -0.16), 0.012, 'holz', { seg: 8 }); besen.klotz(0.36, 0.04, 0.06, 'holz', 0, 0.1, 0); besen.klotz(0.34, 0.08, 0.05, 'kokos', 0, 0.045, 0); besen.stab(V(0.28, 0.35, 0.02), V(0.28, 1.35, -0.16), 0.014, 'holz', { seg: 8 }); besen.klotz(0.2, 0.28, 0.012, 'metall_dunkel', 0.28, 0.18, 0.035, 1, null, -0.12);
  const maeher = new Moebelbau(1); maeher.dazu(new THREE.CylinderGeometry(0.23, 0.26, 0.14, 24), 'eigen_lack', lage(0, 0.17, 0), 1, 0x2f5b33); maeher.polster(0.26, 0.16, 0.28, 0.05, 'kunststoff', lage(0, 0.31, 0.02), { bauch: 0.01 }); for (const x of [-1, 1]) for (const z of [-1, 1]) maeher.dazu(new THREE.CylinderGeometry(0.09, 0.09, 0.045, 16).rotateZ(Math.PI / 2), 'kunststoff', lage(x * 0.27, 0.09, z * 0.2)); maeher.rohr([V(-0.2, 0.2, -0.2), V(-0.21, 0.62, -0.55), V(-0.19, 0.98, -0.8), V(0.19, 0.98, -0.8), V(0.21, 0.62, -0.55), V(0.2, 0.2, -0.2)], 0.012, 'metall_dunkel', 30); maeher.polster(0.36, 0.3, 0.42, 0.08, 'stoff_dunkel', lage(0, 0.36, -0.42, 0.3), { bauch: 0 });
  return (TEILE = { regal: hol('lagerregal', 'bookcaseOpen'), bank: hol('werkbank_stahl', 'werkbank_stahl'), karton: hol('karton', 'cardboardBoxClosed'), kartonOffen: hol('karton', 'cardboardBoxOpen'), eimer: hol('eimer', 'bucket'), kiste: hol('lagerkiste_klein', 'lagerkiste_klein'), wagen: hol('werkzeugwagen', 'werkzeugwagen'), reifen: einfarbig(reifen.geometrie()), rad: einfarbig(fahrrad().geometrie()), leiter: einfarbig(leiter.geometrie()), besen: einfarbig(besen.geometrie()), maeher: einfarbig(maeher.geometrie()) });
}
function einrichten(ab, M, o, i, h, f) {   // ab(geometrie, matrix)   // Regal oder Werkbank hinten, an den Seitenwänden Reifen, Fahrrad, Leiter; mit Auto nur, was daneben Platz hat
  const G = garagenTeile(), { links: l, rechts: r, tiefe: t } = o, z = k => zufall(i, 80 + k), setz = (g, x, y, zz, w = 0, s = [1, 1, 1], rx = 0) => ab(g, M.clone().multiply(lage(x, y + bodenBei(f, t, zz) - 0.045, zz, rx, w)).multiply(new THREE.Matrix4().makeScale(...s))), breit = l + r, flach = Math.min(1, (h - f.h - 0.08) / 2.2), B = 0.045;
  if (!o.auto || t > 5.2) { const werk = !o.auto && breit > 2.5 && z(0) < 0.45, b = Math.min(breit - 0.5, 2.1); if (werk) { setz(G.bank, -l + 1.08, B, -t + 0.42, 0, [1, Math.min(1, (h - f.h - 0.06) / 1.9), 1]); if (breit > 3.4) setz(G.regal, r - 0.55, B, -t + 0.24, 0, [0.45, flach, 0.6]); } else { setz(G.regal, -l + 0.12 + b / 2, B, -t + 0.24, 0, [b / 2, flach, 0.6]); if (breit - b > 0.95 && !o.auto) setz(G.wagen, r - 0.5, B, -t + 0.3); } }
  if (z(1) < 0.7 && (!o.auto || breit > 2.9)) setz(G.leiter, r - 0.04, Math.min(1.55, h - 0.5 - bodenBei(f, t, -t / 2)), -t / 2, Math.PI / 2, [1, 1, 1]);
  if (o.auto) { if (breit > 3) setz(G.besen, -l + 0.08, B, -t * 0.3, Math.PI / 2); return; }
  setz(G.reifen, r - 0.42, B, -t + 1.25, z(2) * 3); if (z(3) < 0.6) setz(G.rad, -l + 0.3, B, -t * 0.42, Math.PI / 2 + 0.04, [1, 1, 1]); else { setz(G.karton, -l + 0.4, B, -1.5, 0.15); setz(G.karton, -l + 0.38, B + 0.5, -1.48, -0.2, [0.8, 0.7, 0.8]); setz(G.kiste, -l + 0.42, B, -2.2, 0.1, [0.9, 0.8, 0.9]); }
  if (z(4) < 0.5 && breit > 2.4) setz(G.maeher, r - 0.45, B, -t * 0.42, 0.1 + 0.35 * z(5)); else setz(G.kartonOffen, r - 0.45, B, -t * 0.45, 0.2); setz(G.eimer, r - 0.25, B, -0.75); setz(G.besen, r - 0.08, B, -1.15, -Math.PI / 2);
}

// 17.12. Garagenboden: ebene Platte über dem Gelände (am Hang lag der Außenbelag mit Laub und Pflaster in der Garage). { v, h }: Höhe vorn und hinten über der Torschwelle
export function garagenBoden(gelaende, tor, o) {
  const f = { v: 0.045, h: 0.045 }; if (!gelaende) return f; const s = Math.sin(tor.yaw), c = Math.cos(tor.yaw), b = tor.breite / 2, reihen = [];
  for (let k = 0; k <= 8; k++) { const z = -0.02 - (o.tiefe - 0.02) * k / 8; let m = -9; for (let j = 0; j <= 4; j++) { const x = k ? -o.links + (o.links + o.rechts) * j / 4 : -b + 2 * b * j / 4; m = Math.max(m, gelaende.netzAn(tor.x + c * x + s * z, tor.z - s * x + c * z) - tor.y + 0.06); } reihen.push(m); }
  f.v = Math.max(f.v, Math.min(0.3, reihen[0])); f.h = Math.max(f.h, Math.min(0.6, reihen[8])); const rest = Math.max(0, ...reihen.map((m, k) => m - (f.v + (f.h - f.v) * k / 8))); f.v = Math.min(0.35, f.v + rest); f.h = Math.min(0.65, f.h + rest); return f;
}
const bodenBei = (f, t, z) => f.v + (f.h - f.v) * Math.min(1, Math.max(0, -z / t));

// Innenraum hinter einem offenen Tor; o aus verzeichnis.offenes, tor = { x, y, z, yaw, breite, hoehe }
function innenraum(nb, tor, o, i, f) {
  const M = new THREE.Matrix4().makeRotationY(tor.yaw).setPosition(tor.x, tor.y, tor.z), q = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M).toArray();
  const { links: l, rechts: r, tiefe: t } = o, h = tor.hoehe + 0.12, b = tor.breite / 2, hell = linear([150, 146, 136]), dunkel = linear([88, 86, 82]), boden = linear([112, 110, 106]), bodenH = linear([70, 68, 66]);
  if (SPAREN) nb.viereck([q(-l, f.v, -0.16), q(r, f.v, -0.16), q(r, f.h, -t), q(-l, f.h, -t)], [boden, boden, bodenH, bodenH]);
  else {   // Estrich: wolkig, Ölfleck unter dem Motor, Reifenspuren, staubige Ränder
    const nx = 10, nz = Math.round(t / 0.35), oelX = (r - l) / 2 + (zufall(i, 90) - 0.5) * 0.4, oelZ = -t * (0.3 + 0.3 * zufall(i, 91)), oelR = 0.35 + 0.3 * zufall(i, 92), X = k => -l + (l + r) * k / nx, Z = k => -0.16 - (t - 0.16) * k / nz;
    const ton = (a, b2) => { const x = X(a), z = Z(b2), m = (r - l) / 2, d = Math.hypot((x - oelX) * 1.2, z - oelZ) / oelR, rand = Math.min(x + l, r - x, t + z), spur = Math.max(0, 1 - Math.abs(Math.abs(x - m) - 0.72) / 0.2) * (o.auto || zufall(i, 93) < 0.7 ? 0.2 : 0); return boden.clone().lerp(bodenH, -z / t).multiplyScalar((0.82 + 0.26 * zufall(i * 13 + a * 7, b2 * 11 + 3)) * (1 - spur) * (1 - 0.68 * Math.max(0, Math.min(1, 1.5 - d * 1.2))) * (rand < 0.25 ? 0.8 : 1)); };
    const netz = Array.from({ length: nz + 1 }, (_, b2) => Array.from({ length: nx + 1 }, (_, a) => ton(a, b2))), p = (a, b2) => q(X(a), bodenBei(f, t, Z(b2)), Z(b2));
    for (let b2 = 0; b2 < nz; b2++) for (let a = 0; a < nx; a++) nb.viereck([p(a, b2), p(a + 1, b2), p(a + 1, b2 + 1), p(a, b2 + 1)], [netz[b2][a], netz[b2][a + 1], netz[b2 + 1][a + 1], netz[b2 + 1][a]]);
  }
  nb.viereck([q(-l, h, -0.16), q(-l, h, -t), q(r, h, -t), q(r, h, -0.16)], [hell, dunkel, dunkel, hell]);
  nb.viereck([q(-l, 0, -t), q(r, 0, -t), q(r, h, -t), q(-l, h, -t)], [dunkel, dunkel, dunkel, dunkel]);
  for (const x of [-l, r]) nb.viereck([q(x, 0, -0.16), q(x, 0, -t), q(x, h, -t), q(x, h, -0.16)], [hell, dunkel, dunkel, hell]);
  if (!SPAREN) {   // Mauersteine im Verband, unten feucht, nach hinten dunkler
    const stein = (u0, u1, y0, y1, ort, tief, k) => { const f = 0.86 + 0.2 * zufall(k, 7), fa = (u, y) => hell.clone().lerp(dunkel, Math.min(1, tief(u) / t)).multiplyScalar(f * (y < 0.25 ? 0.72 : 1)); nb.viereck([ort(u0, y0), ort(u1, y0), ort(u1, y1), ort(u0, y1)], [fa(u0, y0), fa(u1, y0), fa(u1, y1), fa(u0, y1)]); };
    const wand = (L0, L1, ort, tief, s) => { const R = Math.max(1, Math.round(h / 0.25)); for (let z = 0; z < R; z++) { const y0 = h / R * z, y1 = h / R * (z + 1); for (let u = L0, k = 0; u < L1 - 0.01; k++) { const v = Math.min(L1, u + (k === 0 && z % 2 ? 0.25 : 0.5)); stein(u, v, y0, y1, ort, tief, i * 31 + s * 977 + z * 41 + k); u = v; } } };
    wand(-l, r, (u, y) => q(u, y, -t + 0.008), () => t, 1); wand(0.16, t, (u, y) => q(-l + 0.008, y, -u), u => u, 2); wand(0.16, t, (u, y) => q(r - 0.008, y, -u), u => u, 3);
  }
  // vorn: Wandstücke neben und über der Öffnung, Laibung und Schwelle
  for (const [x0, x1] of [[-l, -b], [b, r]]) if (x1 > x0) nb.viereck([q(x0, 0, -0.16), q(x1, 0, -0.16), q(x1, h, -0.16), q(x0, h, -0.16)], [dunkel, dunkel, dunkel, dunkel]);
  const rahmen = linear([128, 124, 118]);
  nb.quader(M, -b - 0.05, -b, 0, tor.hoehe, -0.17, 0.005, rahmen); nb.quader(M, b, b + 0.05, 0, tor.hoehe, -0.17, 0.005, rahmen);
  nb.viereck([q(-b, f.v, 0.01), q(b, f.v, 0.01), q(b, f.v, -0.16), q(-b, f.v, -0.16)], [boden, boden, boden, boden]); nb.viereck([q(-b, -0.2, 0.01), q(b, -0.2, 0.01), q(b, f.v, 0.01), q(-b, f.v, 0.01)], [bodenH, bodenH, boden, boden]);
  if (!SPAREN) { nb.quader(M, -0.6, 0.6, h - 0.09, h - 0.02, -t / 2 - 0.05, -t / 2 + 0.05, linear([196, 196, 186])); return; }   // Einrichtung: garagenMoebel
  // Tablet: einfache Einrichtung – Regal an der Rückwand, Kisten darauf; Reifenstapel; Kanister
  const holz = linear([132, 100, 66]), gummi = linear([28, 28, 30]), farben = [linear([150, 116, 74]), linear([96, 112, 128]), linear([164, 60, 48]), linear([186, 168, 120])];
  const breit = Math.min(l + r - 0.5, 2.0), x0 = -l + 0.15;
  if (!o.auto || t > 5.2) for (const y of [0.55, 1.15, 1.7]) {
    nb.quader(M, x0, x0 + breit, y, y + 0.04, -t + 0.02, -t + 0.45, holz);
    for (let k = 0, x = x0 + 0.08; x < x0 + breit - 0.35; k++) { const w = 0.22 + zufall(i, 20 + k + y * 10) * 0.22; if (zufall(i, 40 + k + y * 10) < 0.75) nb.quader(M, x, x + w, y + 0.04, y + 0.12 + zufall(i, 60 + k) * 0.28, -t + 0.06, -t + 0.4, farben[(k + Math.round(y * 3)) % 4]); x += w + 0.08; }
  }
  if (!o.auto) {
    for (let k = 0; k < 2 + Math.floor(zufall(i, 11) * 3); k++) nb.quader(M, r - 0.72, r - 0.1, f.h + k * 0.23, f.h + 0.21 + k * 0.23, -t + 0.6, -t + 1.22, gummi);
    const bk = bodenBei(f, t, -1.2); nb.quader(M, -l + 0.12, -l + 0.62, bk, bk + 0.46, -1.5, -0.95, farben[0]); nb.quader(M, -l + 0.18, -l + 0.52, bk + 0.46, bk + 0.76, -1.42, -1.05, farben[1]);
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
      const D = (tops.flaechen ??= new Map()); (D.get(k) ?? D.set(k, []).get(k)).push([verz.innen(x, z, k), ...e.map(v => [pos.getX(v), pos.getY(v), pos.getZ(v)])]);   // 23.12. für die Neigung, siehe dachHoehe
      const y = Math.max(pos.getY(e[0]), pos.getY(e[1]), pos.getY(e[2])), drin = verz.innen(x, z, k), im = (tops.innen ??= new Set());
      if (drin) { if (!im.has(k)) { im.add(k); tops.set(k, y); } else tops.set(k, Math.max(tops.get(k), y)); }
      else if (!im.has(k)) tops.set(k, Math.min(tops.get(k) ?? Infinity, y));
    }
  }
}
// 23.12. Höhe des Garagendachs an (x, z): Ebene des Dreiecks, das dort liegt oder am nächsten ist (nur Dreiecke im Grundriss, falls es welche gibt). Viele „Flachdächer“ sind geneigt:
// auf der Höhe ihres höchsten Punkts schwebte die Blechkante an der tiefen Seite als Rahmen in der Luft.
export function dachHoehe(flaechen, x, z, sonst) {
  const drin = flaechen?.filter(f => f[0]), l = drin?.length ? drin : flaechen ?? []; let best = null, weit = Infinity;
  for (const [, a, b, c] of l) {
    const n = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]); if (Math.abs(n) < 1e-4) continue;
    const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / n, v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / n, d = Math.max(-u, -v, u + v - 1, 0);
    if (d < weit - 1e-6) { weit = d; best = a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]); }
  }
  return best === null ? sonst : Math.min(best, sonst);
}
// Blechkante rund um jedes Flachdach (folgt der Neigung) und die Innenräume der offenen Tore → ein Netz je Kachel (oder null)
export function garagenNetz(verz, tops, offen, gelaende = null) {
  const nb = netzBauer();
  for (const [k, y] of tops) {
    const p = verz.grund[k], farbe = linear(KANTE[Math.floor(zufall(k, 2) * KANTE.length)]), H = p.map(q => dachHoehe(tops.flaechen?.get(k), q[0], q[1], y));
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) continue;
      const dx = (b[0] - a[0]) / len, dz = (b[1] - a[1]) / len, M = new THREE.Matrix4().makeBasis(new THREE.Vector3(dx, (H[(i + 1) % p.length] - H[i]) / len, dz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-dz, 0, dx)).setPosition(a[0], H[i], a[1]);
      nb.quader(M, -0.08, len + 0.08, -0.13, 0.09, -0.09, 0.09, farbe);
    }
  }
  for (const e of offen) innenraum(nb, e.tor, e.o, e.i, garagenBoden(gelaende, e.tor, e.o));
  return nb.bauen();
}

// 18.12. Einrichtung der offenen Garagen: alle teilen sich dieselben Formen, gezeichnet nur unter MOEBEL_WEIT Metern; am Tablet die einfachen Kästen im Kachelnetz
export const MOEBEL_WEIT = 45;
export function garagenMoebel(offen, material, gelaende = null) {
  if (SPAREN || !offen.length) return null; const gruppe = new THREE.Group(); gruppe.name = 'garagenmoebel';
  for (const { tor, o, i } of offen) {
    const nah = new THREE.Group(), lod = new THREE.LOD(); lod.position.set(tor.x, tor.y, tor.z); lod.rotation.y = tor.yaw;
    einrichten((g, m) => { const n = new THREE.Mesh(g, material); n.matrixAutoUpdate = false; n.matrix.copy(m); n.receiveShadow = true; nah.add(n); }, new THREE.Matrix4(), o, i, tor.hoehe + 0.12, garagenBoden(gelaende, tor, o));
    lod.addLevel(nah, 0); lod.addLevel(new THREE.Group(), MOEBEL_WEIT); gruppe.add(lod);
  }
  return gruppe;
}

// Autos in offenen Garagen: die Fahrzeugmodelle (die vereinfachten waren aus der Nähe zu kantig), je Art einmal geladen
const modelle = new Map();
export function autoTeile(art) {
  let p = modelle.get(art);
  if (!p) { const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder); const ru = weltSprache() === 'ru', datei = ru ? 'lada' : art; modelle.set(art, p = lader.loadAsync(`modelle/fahrzeuge/${datei}.glb`).then(g => teile(g.scene, { laenge: ru ? FAHRZEUGE.lada.l : GARAGEN_AUTOS[art] })).catch(() => null)); }
  return p;
}
// stellt die Autos der Liste in die Szene, sobald die Modelle da sind; gibt eine Gruppe zurück (sofort, füllt sich nach)
export function garagenAutos(offen, gelaende = null) {
  const autos = offen.filter(e => e.o.auto); if (!autos.length) return null;
  const gruppe = new THREE.Group();
  for (const e of autos) autoTeile(e.o.auto).then(tl => {
    if (!tl || gruppe.userData.weg) return;
    const { tor, o } = e, ab = 0.25 + GARAGEN_AUTOS[o.auto] / 2, quer = (o.rechts - o.links) / 2, f = garagenBoden(gelaende, tor, o);
    const wo = new THREE.Matrix4().makeRotationY(tor.yaw).setPosition(tor.x, tor.y, tor.z).multiply(new THREE.Matrix4().makeTranslation(quer, bodenBei(f, o.tiefe, -ab), -ab)).multiply(new THREE.Matrix4().makeRotationX(Math.atan((f.h - f.v) / o.tiefe))).multiply(new THREE.Matrix4().makeRotationY(o.vorwaerts ? 0 : Math.PI));
    for (const t of tl) { const m = new THREE.Mesh(t.geo, t.mat); m.matrixAutoUpdate = false; m.matrix.copy(wo).multiply(t.m); m.receiveShadow = true; gruppe.add(m); }
  });
  return gruppe;
}
