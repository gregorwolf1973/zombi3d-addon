// Wählbare Ego-Arme (0.26.0): drei Sketchfab-Modelle (CC BY 4.0) auf das Skelett der bisherigen Ego-Arme bringen → zombi3d/client/modelle/egoarme_<kennung>.glb
// Aufruf: node tools/egoarme_wahl_bauen.mjs [arm3,arm5,arm6]     Quellen: ~/code/zombi3d-quellen/arme/zombi3d_<kennung>.glb (ZOMBI3D_ARME ersetzt den Ordner)
// arm3 und arm6 haben kein Skelett: Gelenkpunkte stehen unten in MODELLE (am Netz abgelesen), die Gewichte entstehen hier (nächste Gelenkkette, weiche Übergänge, geglättet).
// arm5 bringt Skelett und Gewichte mit; die Knochen werden nur umbenannt bzw. zusammengelegt.
// Danach für alle gleich: je Seite die Hand deckungsgleich auf die Hand der bisherigen Arme legen (Größe aus Handlänge) und jedes Glied in dieselbe Richtung drehen wie dort (Netz wandert mit).
// So gelten Griffpunkte, Fingerbeugung und egolage.json unverändert, egoarm.mjs braucht keine Sonderfälle. Handflächentiefe je Modell steht in den extras der Szene.
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { weld, prune, dedup, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import * as THREE from '../zombi3d/client/lib/three.module.js';

const hier = path.dirname(fileURLToPath(import.meta.url)), MODELLORDNER = path.join(hier, '../zombi3d/client/modelle');
const QUELLEN = process.env.ZOMBI3D_ARME || path.join(os.homedir(), 'code/zombi3d-quellen/arme');
const FINGER = ['daumen', 'zeige', 'mittel', 'ring', 'klein'];
const KNOCHEN = { daumen: 'thumb', zeige: 'f_index', mittel: 'f_middle', ring: 'f_ring', klein: 'f_pinky' };

// Gelenke der ungeriggten Modelle: nur die rechte Hand, Koordinaten [u, v, w] im Handrahmen `rahmen` (o = Ursprung, u = Fingerrichtung, w = Handrücken, v = w × u = Daumenseite);
// w = null: Mitte der Haut an dieser Stelle (Umkreis `suche`). Die linke Seite ist gespiegelt an x = `spiegel`. `radius` = ungefährer Querschnitt je Bereich (für die Gewichte).
// groesse = Zuschlag auf die Größe, dicke = Umfang des Ärmels um die Armachse [am Ellbogen, am Handgelenk], hautfrei = Material, das nie der Hand folgt (Ärmel),
// kurz = Ärmelende zurückziehen: ab diesem Anteil des Unterarms (0 Ellbogen, 1 Handgelenk) stauchen, bis das Ende bei `ende` liegt (der Handschuh reicht weiter darunter).
const MODELLE = {
  arm3: {
    titel: 'Fps arms', urheber: 'DJMaesen', seite: 'https://sketchfab.com/3d-models/fps-arms-9452ce4cddde4110a4fd73e555a8e412',
    spiegel: 0, groesse: 1.0, suche: 0.8, rahmen: { o: [-15.385, -3.158, 36.692], u: [0.08, -0.696, 0.714], w: [-0.918, 0.228, 0.325] },
    radius: { arm: 4.2, hand: 2.6, finger: 1.05, daumen: 1.4 },
    arm: { schulter: [-56, -23, -11], ellbogen: [-36.5, -18.8, -4.8], handgelenk: [-12.6, -6.4, 0.3] },
    finger: {
      daumen: [[-10.3, -2.4, 0], [-8.7, 0.7, -1.2], [-7.1, 3.1, -2.7], [-5.6, 5.5, null]],
      zeige: [[-3.8, 0.6, null], [0.0, 2.9, null], [2.4, 4.4, null], [4.6, 5.7, null]],
      mittel: [[-3.1, -1.7, null], [1.4, 0.6, null], [4.0, 1.9, null], [6.6, 3.2, null]],
      ring: [[-3.3, -3.8, null], [1.3, -2.1, null], [3.9, -1.0, null], [6.6, 0.1, null]],
      klein: [[-3.9, -5.7, null], [0.2, -4.6, null], [2.6, -3.9, null], [5.1, -3.2, null]],
    },
  },
  arm6: {
    titel: 'FPS Arms', urheber: 'Tactical_Beard', seite: 'https://sketchfab.com/3d-models/fps-arms-e80b230722904f9a9b44d50c647a7a9f',
    spiegel: -0.0855, groesse: 1.0, dicke: [0.85, 0.66], kurz: { ab: 0.55, ende: 0.9 }, suche: 0.012, hautfrei: 'Arms', rahmen: { o: [0.757, -0.171, 0.088], u: [0.453, -0.679, -0.578], w: [0.697, 0.674, -0.245] },
    radius: { arm: 0.085, hand: 0.045, finger: 0.017, daumen: 0.026 },
    arm: { schulter: [-0.98, 0.03, -0.07], ellbogen: [-0.58, -0.088, -0.085], handgelenk: [-0.168, -0.028, -0.002] },
    finger: {
      daumen: [[-0.140, 0.018, -0.002], [-0.098, 0.074, -0.018], [-0.066, 0.103, null], [-0.037, 0.132, null]],
      zeige: [[-0.038, 0.028, null], [0.026, 0.056, null], [0.062, 0.073, null], [0.097, 0.092, null]],
      mittel: [[-0.036, -0.004, null], [0.040, 0.009, null], [0.087, 0.018, null], [0.133, 0.025, null]],
      ring: [[-0.036, -0.037, null], [0.036, -0.037, null], [0.081, -0.037, null], [0.126, -0.037, null]],
      klein: [[-0.040, -0.064, null], [0.012, -0.075, null], [0.042, -0.078, null], [0.073, -0.080, null]],
    },
  },
  arm5: { titel: 'Arms6', urheber: 'DJMaesen', seite: 'https://sketchfab.com/3d-models/arms6-bf049910accc4d71838a5a5272aedfef', groesse: 1.0, geriggt: true },
};

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const glatt = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

// ---------- Vorbild: Gelenke und Haut der bisherigen Arme ----------
async function vorbild() {
  const d = await io.read(path.join(MODELLORDNER, 'egoarme.glb')), ort = new Map();
  for (const n of d.getRoot().listNodes()) ort.set(n.getName(), V().setFromMatrixPosition(new THREE.Matrix4().fromArray(n.getWorldMatrix())));
  const g = n => { const p = ort.get(n); if (!p) throw new Error('Vorbild ohne Knochen ' + n); return p; };
  const seiten = {};
  for (const S of ['R', 'L']) seiten[S] = {
    schulter: g('upper_arm' + S), ellbogen: g('forearm' + S), handgelenk: g(`forearm${S}_end`),
    finger: Object.fromEntries(FINGER.map(f => [f, [1, 2, 3].map(i => g(`${KNOCHEN[f]}0${i}${S}`)).concat(g(`${KNOCHEN[f]}03${S}_end`))])),
  };
  // Haut im Bindungsraum (für die Handflächentiefe)
  const haut = [], knoten = d.getRoot().listNodes().find(n => n.getSkin()), skin = knoten.getSkin(), ibm = skin.getInverseBindMatrices(), gelenke = skin.listJoints();
  const matrizen = gelenke.map((j, i) => new THREE.Matrix4().fromArray(j.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm.getElement(i, []))));
  for (const p of knoten.getMesh().listPrimitives()) {
    const P = p.getAttribute('POSITION'), J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0');
    for (let i = 0; i < P.getCount(); i++) {
      const v = V().fromArray(P.getElement(i, [])), j = J.getElement(i, []), w = W.getElement(i, []), s = V(); let sw = 0;
      for (let k = 0; k < 4; k++) if (w[k] > 0) { s.addScaledVector(v.clone().applyMatrix4(matrizen[j[k]]), w[k]); sw += w[k]; }
      haut.push(s.divideScalar(sw || 1));
    }
  }
  return { seiten, haut };
}

// Handrahmen wie griffik.handRahmen: X = Handgelenk → Mittelfinger-Grundgelenk, Y = Daumenseite, Z = X × Y
function handBasis(s) {
  const X = s.finger.mittel[0].clone().sub(s.handgelenk).normalize(), Y = s.finger.zeige[0].clone().sub(s.finger.klein[0]); Y.addScaledVector(X, -Y.dot(X)).normalize();
  return new THREE.Matrix4().makeBasis(X, Y, V().crossVectors(X, Y)).setPosition(s.handgelenk);
}
const handLaenge = s => { const k = s.finger.mittel; return s.handgelenk.distanceTo(k[0]) + k[0].distanceTo(k[1]) + k[1].distanceTo(k[2]) + k[2].distanceTo(k[3]); };
// Dicke der Handfläche: größter Abstand der Haut von der Gelenkebene zur Handflächenseite, rund um den Handrahmen-Ursprung
function flaechenTiefe(s, S, punkte, anteil = 0.62) {
  const m = handBasis(s), X = V().setFromMatrixColumn(m, 0), Z = V().setFromMatrixColumn(m, 2).multiplyScalar(S === 'L' ? 1 : -1);
  const o = s.handgelenk.clone().lerp(s.finger.mittel[0], anteil), tief = [];
  for (const p of punkte) { const d = p.clone().sub(o), z = d.dot(Z), quer = d.addScaledVector(Z, -z); if (quer.length() < 0.018 && Math.abs(quer.dot(X)) < 0.018 && z > 0 && z < 0.08) tief.push(z); }
  tief.sort((a, b) => a - b); return tief.length ? tief[Math.floor(tief.length * 0.95)] : 0.018;
}

// ---------- Quelle lesen: Eckpunkte in Weltlage ----------
async function quelleLesen(kennung) {
  const d = await io.read(path.join(QUELLEN, `zombi3d_${kennung}.glb`)), teile = [];
  for (const n of d.getRoot().listNodes()) {
    const m = n.getMesh(); if (!m) continue;
    const skin = n.getSkin(), W = skin ? new THREE.Matrix4() : new THREE.Matrix4().fromArray(n.getWorldMatrix()), NM = new THREE.Matrix3().getNormalMatrix(W);
    for (const p of m.listPrimitives()) {
      const P = p.getAttribute('POSITION'), N = p.getAttribute('NORMAL'), T = p.getAttribute('TEXCOORD_0'), J = p.getAttribute('JOINTS_0'), G = p.getAttribute('WEIGHTS_0'), n_ = P.getCount();
      let idx = Array.from(p.getIndices().getArray());
      if (W.determinant() < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
      teile.push({
        material: p.getMaterial(), idx,
        P: Array.from({ length: n_ }, (_, i) => V().fromArray(P.getElement(i, [])).applyMatrix4(W)),
        N: Array.from({ length: n_ }, (_, i) => V().fromArray(N.getElement(i, [])).applyMatrix3(NM).normalize()),
        T: Array.from({ length: n_ }, (_, i) => T.getElement(i, [])),
        J: J && Array.from({ length: n_ }, (_, i) => J.getElement(i, [])), G: G && Array.from({ length: n_ }, (_, i) => G.getElement(i, [])),
      });
    }
  }
  return { d, teile };
}

// ---------- Gewichte: je Eckpunkt Map Knochen → Anteil, Knochen = 'oberR', 'unterR', 'handR', 'zeige1R' … ----------
// geriggt: Quellknochen auf die Zielknochen abbilden
function ausSkelett(q) {
  const skin = q.d.getRoot().listSkins()[0], gelenke = skin.listJoints(), ibm = skin.getInverseBindMatrices();
  const namen = gelenke.map(j => j.getName().replace(/_\d+$/, ''));
  // Bindungslage = Umkehrung der inversen Bindungsmatrix; die Endknochen („…_end“) tragen keine Haut (dort steht die Einheitsmatrix) → Knotenlage
  const ort = new Map(namen.map((n, i) => [n, V().setFromMatrixPosition(n.endsWith('_end') ? new THREE.Matrix4().fromArray(gelenke[i].getWorldMatrix()) : new THREE.Matrix4().fromArray(ibm.getElement(i, [])).invert())]));
  const quell = { daumen: 'thumb', zeige: 'point', mittel: 'middle', ring: 'ring', klein: 'pink' };
  const ziel = name => {
    const m = /^(.*?)\.([LR])(?:_end)?$/.exec(name); if (!m) return null; const [, k, S] = m;
    if (k === 'arm') return 'ober' + S; if (k === 'elbow' || k === 'forearm') return 'unter' + S; if (k === 'hand' || k === 'palm') return 'hand' + S;
    const f = FINGER.find(x => k.startsWith(quell[x])); if (f) return f + k.at(-1) + S;
    return null;
  };
  const seiten = {};
  for (const S of ['R', 'L']) {
    const g = n => { const p = ort.get(n.replace('#', S)); if (!p) throw new Error('Quelle ohne Knochen ' + n.replace('#', S)); return p; };
    // das Endglied-Gelenk heißt in der Quelle „…3.R_end“
    seiten[S] = { schulter: g('arm.#'), ellbogen: g('elbow.#'), handgelenk: g('hand.#'),
      finger: Object.fromEntries(FINGER.map(f => [f, [1, 2, 3].map(i => g(`${quell[f]}${i}.#`)).concat(g(`${quell[f]}3.#_end`))])) };
  }
  for (const t of q.teile) t.gew = t.J.map((j, i) => {
    const m = new Map();
    for (let k = 0; k < 4; k++) { const w = t.G[i][k]; if (w <= 0) continue; let z = ziel(namen[j[k]]); z ??= 'ober' + (t.P[i].x > 0 ? 'L' : 'R'); m.set(z, (m.get(z) ?? 0) + w); }
    return m;
  });
  return seiten;
}

// ungeriggt: Gelenke aus MODELLE, Gewichte aus dem Abstand zu den Gelenkketten
function ausPunkten(q, M) {
  const U = V(...M.rahmen.u).normalize(), W = V(...M.rahmen.w); W.addScaledVector(U, -W.dot(U)).normalize(); const Q = V().crossVectors(W, U), O = V(...M.rahmen.o);
  const alle = q.teile.flatMap(t => t.P).filter(p => (p.x > M.spiegel) === (O.x > M.spiegel));   // nur die Seite des Rahmens (rechte Hand)
  const lokal = alle.map(p => { const d = p.clone().sub(O); return [d.dot(U), d.dot(Q), d.dot(W)]; });
  const welt = ([u, v, w]) => {
    if (w == null) {
      let r = M.suche, hier = [];
      while (hier.length < 4) { hier = lokal.filter(l => Math.hypot(l[0] - u, l[1] - v) < r); r *= 1.3; }
      w = (Math.min(...hier.map(l => l[2])) + Math.max(...hier.map(l => l[2]))) / 2;
    }
    return O.clone().addScaledVector(U, u).addScaledVector(Q, v).addScaledVector(W, w);
  };
  const R = { schulter: welt(M.arm.schulter), ellbogen: welt(M.arm.ellbogen), handgelenk: welt(M.arm.handgelenk), finger: Object.fromEntries(FINGER.map(f => [f, M.finger[f].map(welt)])) };
  const sp = p => V(2 * M.spiegel - p.x, p.y, p.z);
  const L = { schulter: sp(R.schulter), ellbogen: sp(R.ellbogen), handgelenk: sp(R.handgelenk), finger: Object.fromEntries(FINGER.map(f => [f, R.finger[f].map(sp)])) };
  const seiten = { R, L }, rechtsPlus = R.handgelenk.x > M.spiegel;
  const naechst = (p, a, b) => { const d = b.clone().sub(a), t = Math.min(1, Math.max(0, p.clone().sub(a).dot(d) / d.lengthSq())); return { t, abstand: p.distanceTo(a.clone().addScaledVector(d, t)) }; };
  for (const t of q.teile) {
    const frei = t.material.getName() === M.hautfrei;
    t.gew = t.P.map(p => {
      const S = (p.x > M.spiegel) === rechtsPlus ? 'R' : 'L', s = seiten[S], m = new Map(), dazu = (k, w) => { if (w > 1e-4) m.set(k + S, (m.get(k + S) ?? 0) + w); };
      // Handgelenk: Ebene quer zur mittleren Richtung Unterarm/Hand
      const nU = s.handgelenk.clone().sub(s.ellbogen).normalize(), nH = s.finger.mittel[0].clone().sub(s.handgelenk).normalize(), n = nU.clone().add(nH).normalize(), bw = M.radius.hand * 0.6;
      const hand = frei ? 0 : glatt(-bw, bw, p.clone().sub(s.handgelenk).dot(n));
      if (hand < 1) {   // Ober- und Unterarm: Ebene am Ellbogen
        const e = s.handgelenk.clone().sub(s.ellbogen).normalize().add(s.ellbogen.clone().sub(s.schulter).normalize()).normalize(), be = M.radius.arm * 1.1;
        const unter = glatt(-be, be, p.clone().sub(s.ellbogen).dot(e));
        dazu('unter', (1 - hand) * unter); dazu('ober', (1 - hand) * (1 - unter));
      }
      if (hand > 0) {
        let best = null;
        for (const f of FINGER) {
          const kette = [s.handgelenk, ...s.finger[f]]; let bogen = 0;
          for (let i = 0; i + 1 < kette.length; i++) {
            const l = kette[i].distanceTo(kette[i + 1]), r = i === 0 ? M.radius.hand : f === 'daumen' ? M.radius.daumen : M.radius.finger, x = naechst(p, kette[i], kette[i + 1]), wert = x.abstand / r;
            if (!best || wert < best.wert) best = { wert, f, s: bogen + x.t * l, kette };
            bogen += l;
          }
        }
        // entlang der Kette: Hand → Glied 1 → 2 → 3, weiche Übergänge an den Gelenken
        const r = best.f === 'daumen' ? M.radius.daumen : M.radius.finger; let bogen = 0, rest = hand, vorher = 'hand';
        for (let g = 1; g <= 3; g++) {
          bogen += best.kette[g - 1].distanceTo(best.kette[g]);
          const b = r * (g === 1 ? 0.9 : 0.6), a = glatt(bogen - b, bogen + b, best.s);
          dazu(vorher, rest * (1 - a)); rest *= a; vorher = best.f + g;
        }
        dazu(vorher, rest);
      }
      return m;
    });
    glaetten(t, 2);
  }
  return seiten;
}
// Gewichte über die Netznachbarn mitteln (Punkte am selben Ort zählen als einer)
function glaetten(t, runden) {
  const schluessel = new Map(), id = t.P.map(p => { const k = p.toArray().map(v => v.toPrecision(6)).join(); if (!schluessel.has(k)) schluessel.set(k, schluessel.size); return schluessel.get(k); });
  const nachbarn = Array.from({ length: schluessel.size }, () => new Set()); let gew = Array.from({ length: schluessel.size }, () => null);
  id.forEach((k, i) => { gew[k] ??= t.gew[i]; });
  for (let i = 0; i < t.idx.length; i += 3) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) nachbarn[id[t.idx[i + a]]].add(id[t.idx[i + b]]);
  for (let r = 0; r < runden; r++) gew = gew.map((m, k) => {
    const n = [...nachbarn[k]]; if (!n.length) return m;
    const neu = new Map([...m].map(([b, w]) => [b, w * 0.5]));
    for (const j of n) for (const [b, w] of gew[j]) neu.set(b, (neu.get(b) ?? 0) + w * 0.5 / n.length);
    return neu;
  });
  t.gew = id.map(k => gew[k]);
}

// ---------- Auf das Vorbild legen ----------
function aufVorbild(q, seiten, ref, M) {
  const fertig = {}, matrizen = new Map();   // Knochen → Matrix (Quelle → Ziel)
  for (const S of ['R', 'L']) {
    const s = seiten[S], r = ref.seiten[S], mass = handLaenge(r) / handLaenge(s) * M.groesse;
    const T = handBasis(r).multiply(new THREE.Matrix4().makeScale(mass, mass, mass)).multiply(handBasis(s).invert());
    const p = x => x.clone().applyMatrix4(T);
    const z = { schulter: p(s.schulter), ellbogen: p(s.ellbogen), handgelenk: p(s.handgelenk), finger: Object.fromEntries(FINGER.map(f => [f, s.finger[f].map(p)])) };
    matrizen.set('hand' + S, T);
    // Drehung um `um`, die die Richtung ist → soll bringt
    const dreh = (um, ist, soll) => { const quat = new THREE.Quaternion().setFromUnitVectors(ist.clone().normalize(), soll.clone().normalize()); return new THREE.Matrix4().makeTranslation(um.x, um.y, um.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(quat)).multiply(new THREE.Matrix4().makeTranslation(-um.x, -um.y, -um.z)); };
    // Unterarm um das Handgelenk, Oberarm um den (mitgedrehten) Ellbogen
    const du = dreh(z.handgelenk, z.ellbogen.clone().sub(z.handgelenk), r.ellbogen.clone().sub(r.handgelenk));
    z.ellbogen.applyMatrix4(du); z.schulter.applyMatrix4(du); matrizen.set('unter' + S, du.clone().multiply(T));
    const dob = dreh(z.ellbogen, z.schulter.clone().sub(z.ellbogen), r.schulter.clone().sub(r.ellbogen));
    z.schulter.applyMatrix4(dob); matrizen.set('ober' + S, dob.clone().multiply(du).multiply(T));
    for (const f of FINGER) {
      const k = z.finger[f]; let summe = new THREE.Matrix4();
      for (let g = 0; g < 3; g++) {
        const d = dreh(k[g], k[g + 1].clone().sub(k[g]), r.finger[f][g + 1].clone().sub(r.finger[f][g]));
        for (let i = g + 1; i < 4; i++) k[i].applyMatrix4(d);
        summe = d.multiply(summe); matrizen.set(f + (g + 1) + S, summe.clone().multiply(T));
      }
    }
    fertig[S] = z;
  }
  for (const t of q.teile) {
    const P = [], N = [];
    t.P.forEach((v, i) => {
      const p = V(), n = V(); let summe = 0;
      for (const [k, w] of t.gew[i]) { const m = matrizen.get(k); if (!m) throw new Error('keine Matrix ' + k); p.addScaledVector(v.clone().applyMatrix4(m), w); n.addScaledVector(t.N[i].clone().transformDirection(m), w); summe += w; }
      P.push(p.divideScalar(summe)); N.push(n.normalize());
    });
    if (M.dicke) P.forEach((p, i) => {   // Ärmel um die Armachse enger (bzw. weiter) machen, im Anteil des Armgewichts
      const z = fertig[(p.x > 0) === (ref.seiten.R.handgelenk.x > 0) ? 'R' : 'L'];
      let arm = 0, summe = 0; for (const [k, w] of t.gew[i]) { summe += w; if (k.startsWith('ober') || k.startsWith('unter')) arm += w; }
      if (arm <= 0) return;
      const ziel = [[z.schulter, z.ellbogen], [z.ellbogen, z.handgelenk]].map(([a, b]) => new THREE.Line3(a, b).closestPointToPoint(p, true, V())).sort((a, b) => a.distanceToSquared(p) - b.distanceToSquared(p))[0];
      const achse = z.handgelenk.clone().sub(z.ellbogen), anteil = Math.min(1, Math.max(0, p.clone().sub(z.ellbogen).dot(achse) / achse.lengthSq())), faktor = M.dicke[0] + (M.dicke[1] - M.dicke[0]) * anteil;
      p.sub(ziel).multiplyScalar(1 + (faktor - 1) * arm / summe).add(ziel);
    });
    if (M.kurz && t.material.getName() === M.hautfrei) for (const S of ['R', 'L']) {
      const z = fertig[S], achse = z.handgelenk.clone().sub(z.ellbogen), l2 = achse.lengthSq(), eigene = P.filter(p => (p.x > 0) === (z.handgelenk.x > 0)), anteil = p => p.clone().sub(z.ellbogen).dot(achse) / l2;
      const max = Math.max(...eigene.map(anteil)), { ab, ende } = M.kurz;
      if (max > ende) for (const p of eigene) { const a = anteil(p); if (a > ab) p.addScaledVector(achse, (a - ab) * ((ende - ab) / (max - ab) - 1)); }
    }
    t.P = P; t.N = N;
  }
  return fertig;
}

// ---------- Ausgabe ----------
async function schreiben(kennung, q, seiten, ref, M) {
  const doc = new Document(), buffer = doc.createBuffer(), szene = doc.createScene('Egoarme'), acc = (t, a) => doc.createAccessor().setType(t).setArray(a).setBuffer(buffer);
  const wurzel = doc.createNode('Rig'); szene.addChild(wurzel);
  const gelenke = [], nummer = new Map(), welt = new Map();
  // Knochen mit +y entlang des Glieds (egoarm.mjs streckt den Unterarm über scale.y)
  const knochen = (name, ort, richtung, eltern, schluessel) => {
    const quat = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), richtung.clone().normalize()), m = new THREE.Matrix4().compose(ort, quat, V(1, 1, 1));
    const lokal = eltern ? welt.get(eltern).clone().invert().multiply(m) : m, p = V(), r = new THREE.Quaternion(), s = V(); lokal.decompose(p, r, s);
    const k = doc.createNode(name).setTranslation(p.toArray()).setRotation(r.normalize().toArray()); (eltern ?? wurzel).addChild(k); welt.set(k, m);
    if (schluessel) { nummer.set(schluessel, gelenke.length); gelenke.push(k); }
    return k;
  };
  for (const S of ['R', 'L']) {
    const s = seiten[S], oben = s.schulter.clone().sub(s.ellbogen).multiplyScalar(0.25).add(s.schulter);
    const clav = knochen('clavicle' + S, oben, s.schulter.clone().sub(oben), null);
    const ober = knochen('upper_arm' + S, s.schulter, s.ellbogen.clone().sub(s.schulter), clav, 'ober' + S);
    const unter = knochen('forearm' + S, s.ellbogen, s.handgelenk.clone().sub(s.ellbogen), ober, 'unter' + S);
    knochen(`forearm${S}_end`, s.handgelenk, s.handgelenk.clone().sub(s.ellbogen), unter);
    const X = s.finger.mittel[0].clone().sub(s.handgelenk), ctrl = knochen(`hand${S}control`, s.handgelenk, X, null);
    const hand = knochen('hand' + S, s.handgelenk, X, ctrl, 'hand' + S);
    for (const f of FINGER) {
      let eltern = hand; const k = s.finger[f];
      for (let g = 0; g < 3; g++) eltern = knochen(`${KNOCHEN[f]}0${g + 1}${S}`, k[g], k[g + 1].clone().sub(k[g]), eltern, f + (g + 1) + S);
      knochen(`${KNOCHEN[f]}03${S}_end`, k[3], k[3].clone().sub(k[2]), eltern);
    }
  }
  const ibm = new Float32Array(gelenke.length * 16); gelenke.forEach((k, i) => ibm.set(welt.get(k).clone().invert().elements, i * 16));
  const skin = doc.createSkin('Haut').setInverseBindMatrices(acc('MAT4', ibm)); gelenke.forEach(k => skin.addJoint(k));
  // Materialien: Grundfarbe und Normalen, bei Metall-Rauheit auch diese; Spec-Gloss (arm6) → Grundfarbe = Diffus
  const netz = doc.createMesh('Arme'), mats = new Map(); doc.createExtension(EXTTextureWebP).setRequired(true);
  const bild = async (t, name, kante, guete) => { if (!t) return null; const b = await sharp(Buffer.from(t.getImage())).resize(kante, kante, { fit: 'inside', withoutEnlargement: true }).webp({ quality: guete, effort: 6 }).toBuffer(); return doc.createTexture(name).setImage(new Uint8Array(b)).setMimeType('image/webp'); };
  for (const t of q.teile) {
    let mat = mats.get(t.material);
    if (!mat) {
      const a = t.material, sg = a.getExtension('KHR_materials_pbrSpecularGlossiness'), name = a.getName() || 'Arme';
      mat = doc.createMaterial(name).setMetallicFactor(0).setRoughnessFactor(sg ? 0.72 : 1).setDoubleSided(true);
      mat.setBaseColorTexture(await bild(sg ? sg.getDiffuseTexture() : a.getBaseColorTexture(), name + '_farbe', 1024, 84));
      mat.setNormalTexture(await bild(a.getNormalTexture(), name + '_normal', 512, 88));
      if (!sg && a.getMetallicRoughnessTexture()) mat.setMetallicRoughnessTexture(await bild(a.getMetallicRoughnessTexture(), name + '_rau', 512, 80));
      if (!mat.getBaseColorTexture()) throw new Error(kennung + ': Material ohne Farbtextur ' + name);
      mats.set(t.material, mat);
    }
    const n = t.P.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 2), J = new Uint8Array(n * 4), W = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      P.set(t.P[i].toArray(), i * 3); N.set(t.N[i].toArray(), i * 3); T.set(t.T[i], i * 2);
      const vier = [...t.gew[i]].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 4), summe = vier.reduce((x, [, w]) => x + w, 0);
      vier.forEach(([k, w], j) => { J[i * 4 + j] = nummer.get(k); W[i * 4 + j] = w / summe; });
    }
    netz.addPrimitive(doc.createPrimitive().setMaterial(mat).setAttribute('POSITION', acc('VEC3', P)).setAttribute('NORMAL', acc('VEC3', N)).setAttribute('TEXCOORD_0', acc('VEC2', T)).setAttribute('JOINTS_0', acc('VEC4', J)).setAttribute('WEIGHTS_0', acc('VEC4', W)).setIndices(acc('SCALAR', Uint32Array.from(t.idx))));
  }
  szene.addChild(doc.createNode('Arme').setMesh(netz).setSkin(skin));
  // Handflächentiefe relativ zum Vorbild (dort 0,018 m)
  const punkte = q.teile.flatMap(t => t.P);
  const unterschied = ['R', 'L'].reduce((x, S) => x + flaechenTiefe(seiten[S], S, punkte) - flaechenTiefe(ref.seiten[S], S, ref.haut), 0) / 2;
  const tiefe = +Math.min(0.04, Math.max(0.008, 0.018 + unterschied)).toFixed(4);
  szene.setExtras({ zombi3d: { quelle: `${M.titel}, ${M.urheber}, CC BY 4.0, ${M.seite}`, tiefe } });
  await doc.transform(weld(), prune({ keepLeaves: true, keepAttributes: true }), dedup(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const aus = path.join(MODELLORDNER, `egoarme_${kennung}.glb`);
  await io.write(aus, doc);
  console.log(`egoarme_${kennung}: ${gelenke.length} Knochen, ${q.teile.reduce((x, t) => x + t.idx.length / 3, 0)} Dreiecke, Tiefe ${tiefe} m, ${(fs.statSync(aus).size / 1024).toFixed(0)} KB → ${aus}`);
}

const ref = await vorbild();
for (const kennung of (process.argv[2] || 'arm3,arm5,arm6').split(',')) {
  const M = MODELLE[kennung]; if (!M) throw new Error('unbekanntes Modell ' + kennung);
  const q = await quelleLesen(kennung), roh = M.geriggt ? ausSkelett(q) : ausPunkten(q, M), seiten = aufVorbild(q, roh, ref, M);
  await schreiben(kennung, q, seiten, ref, M);
}
