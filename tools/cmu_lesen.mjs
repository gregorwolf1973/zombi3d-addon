// CMU-Bewegungsaufnahmen (ASF-Skelett + AMC-Bewegung, mocap.cs.cmu.edu, „free for all uses“) einlesen und vorwärts rechnen.
// Konvention wie verbreitete ASF/AMC-Leser: Ruhepose = alle Drehungen 0 (T-Pose, Blick +Z, links = +X, Y oben). Je Knochen
//   C = Euler(axis, Reihenfolge XYZ → Matrix Rz·Ry·Rx), M = Euler(dof rx ry rz, ebenso), Welt = Welt(Eltern) · C · M · C⁻¹,
//   Endpunkt = Endpunkt(Eltern) + Welt · Richtung · Länge. In der Ruhepose sind alle Weltdrehungen die Einheit, die Richtungen stehen in Weltkoordinaten.
// Längen in ASF-Einheiten: 1 / length (meist 0,45) Zoll → Meter (CMU: Einheit = 1/0,45 Zoll).
import fs from 'node:fs';
import * as THREE from '../zombi3d/client/lib/three.module.js';

const GRAD = Math.PI / 180;
const euler = (x, y, z) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x * GRAD, y * GRAD, z * GRAD, 'ZYX'));   // three 'ZYX' = Rz·Ry·Rx

export function asfLesen(datei) {
  const zeilen = fs.readFileSync(datei, 'utf8').split(/\r?\n/);
  let teil = '', laenge = 0.45, b = null;
  const knochen = new Map(), kinder = new Map(), wurzel = { name: 'root', reihe: ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'], achse: [0, 0, 0] };
  for (const roh of zeilen) {
    const z = roh.trim(); if (!z || z.startsWith('#')) continue;
    if (z.startsWith(':')) { teil = z.split(/\s+/)[0]; continue; }
    const w = z.split(/\s+/);
    if (teil === ':units' && w[0] === 'length') laenge = +w[1];
    else if (teil === ':root') { if (w[0] === 'order') wurzel.reihe = w.slice(1).map(s => s.toLowerCase()); if (w[0] === 'orientation') wurzel.achse = w.slice(1, 4).map(Number); }
    else if (teil === ':bonedata') {
      if (w[0] === 'begin') b = { dof: [] };
      else if (w[0] === 'end') { knochen.set(b.name, b); b = null; }
      else if (w[0] === 'name') b.name = w[1];
      else if (w[0] === 'direction') b.richtung = new THREE.Vector3(+w[1], +w[2], +w[3]);
      else if (w[0] === 'length') b.laenge = +w[1];
      else if (w[0] === 'axis') { b.achse = w.slice(1, 4).map(Number); if (w[4] && w[4] !== 'XYZ') throw new Error('Achsfolge ' + w[4] + ' nicht unterstützt'); }
      else if (w[0] === 'dof') b.dof = w.slice(1);
    } else if (teil === ':hierarchy') {
      if (w[0] === 'begin' || w[0] === 'end') continue;
      kinder.set(w[0], w.slice(1));
    }
  }
  const meter = 0.0254 / laenge;
  for (const k of knochen.values()) { k.laenge *= meter; k.C = euler(...k.achse); k.Ci = k.C.clone().invert(); }
  wurzel.C = euler(...wurzel.achse); wurzel.Ci = wurzel.C.clone().invert();
  // Reihenfolge: Eltern vor Kindern
  const reihe = [], eltern = new Map();
  const gehe = n => { for (const c of kinder.get(n) ?? []) { eltern.set(c, n); reihe.push(c); gehe(c); } };
  gehe('root');
  return { knochen, wurzel, reihe, eltern, meter };
}

// AMC → Liste von Bildern { root: [tx ty tz rx ry rz], <knochen>: [werte …] }
export function amcLesen(datei) {
  const bilder = []; let f = null;
  for (const roh of fs.readFileSync(datei, 'utf8').split(/\r?\n/)) {
    const z = roh.trim(); if (!z || z.startsWith('#') || z.startsWith(':')) continue;
    if (/^\d+$/.test(z)) { f = {}; bilder.push(f); continue; }
    const w = z.split(/\s+/); if (f) f[w[0]] = w.slice(1).map(Number);
  }
  return bilder;
}

// Ein Bild vorwärts rechnen: Map name → { q (Weltdrehung), a (Anfang), e (Ende) } in Metern; 'root' mit q und a = e = Wurzelort
export function vorwaerts(asf, bild) {
  const r = bild.root ?? [0, 0, 0, 0, 0, 0], W = asf.wurzel, wert = n => r[W.reihe.indexOf(n)] ?? 0;
  const aus = new Map();
  const m = euler(wert('rx'), wert('ry'), wert('rz'));
  const qr = W.C.clone().multiply(m).multiply(W.Ci), pr = new THREE.Vector3(wert('tx'), wert('ty'), wert('tz')).multiplyScalar(asf.meter);
  aus.set('root', { q: qr, a: pr.clone(), e: pr.clone() });
  for (const n of asf.reihe) {
    const k = asf.knochen.get(n), el = aus.get(asf.eltern.get(n)), v = bild[n] ?? [], dreh = { rx: 0, ry: 0, rz: 0 };
    k.dof.forEach((d, i) => { if (d in dreh) dreh[d] = v[i] ?? 0; });
    const q = el.q.clone().multiply(k.C).multiply(euler(dreh.rx, dreh.ry, dreh.rz)).multiply(k.Ci);
    const a = el.e.clone(), e = k.richtung.clone().applyQuaternion(q).multiplyScalar(k.laenge).add(a);
    aus.set(n, { q, a, e });
  }
  return aus;
}
