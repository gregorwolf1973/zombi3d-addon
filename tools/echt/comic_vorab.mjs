// Vorarbeiten je Quelle der Comic-Zombies (0.10.0), aufgerufen von figur_bauen.mjs (Feld `vorab`) vor basis.mjs.
import * as THREE from 'three';

// Haut auf die Gelenke beschränken, die Gewicht tragen (oder `immer(name)` erfüllen); JOINTS_0 und IBM werden umgerechnet. Mehrere Netze mit gleicher Haut sind erlaubt.
export function hautBeschneiden(doc, immer = () => false, ausser = () => false) {
  const root = doc.getRoot(), haut = root.listSkins()[0], J = haut.listJoints(), ibm = haut.getInverseBindMatrices().getArray();
  const knoten = root.listNodes().filter(n => n.getMesh() && n.getSkin()), benutzt = new Set();
  for (const n of knoten) for (const p of n.getMesh().listPrimitives()) { const Jt = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), a = [0, 0, 0, 0], w = [0, 0, 0, 0];
    for (let i = 0; i < Jt.getCount(); i++) { Jt.getElement(i, a); W.getElement(i, w); for (let q = 0; q < 4; q++) if (w[q] > 0) benutzt.add(a[q]); } }
  J.forEach((j, i) => { if (immer(j.getName())) benutzt.add(i); if (ausser(j.getName())) benutzt.delete(i); });
  const alt = [...benutzt].sort((a, b) => a - b), neu = new Map(alt.map((o, i) => [o, i]));
  for (const n of knoten) for (const p of n.getMesh().listPrimitives()) { const Jt = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), a = [0, 0, 0, 0], w = [0, 0, 0, 0];
    for (let i = 0; i < Jt.getCount(); i++) { Jt.getElement(i, a); W.getElement(i, w); Jt.setElement(i, a.map((x, q) => (w[q] > 0 ? neu.get(x) ?? 0 : 0))); } }
  const h2 = doc.createSkin(), ia = new Float32Array(alt.length * 16); alt.forEach((o, i) => ia.set(ibm.slice(o * 16, o * 16 + 16), i * 16));
  h2.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ia).setBuffer(root.listBuffers()[0]));
  for (const o of alt) h2.addJoint(J[o]);
  for (const n of knoten) n.setSkin(h2);
  haut.dispose();
}

function knotenLoeschen(doc, name) { for (const n of doc.getRoot().listNodes()) if (n.getName() === name) { n.getMesh()?.dispose(); n.dispose(); } }

// Nr. 1 (Quaternius „Zombie“, CC0): Lider-Netz (eigene Haut) weg; die Clips liegen doppelt vor (mit Präfix „CharacterArmature|“), behalten werden nur die genannten ohne Präfix.
export function vorabNr1(clips) {
  return async doc => {
    knotenLoeschen(doc, 'Eyelid');
    const root = doc.getRoot(), gebraucht = new Set(root.listNodes().map(n => n.getSkin()).filter(Boolean));
    for (const s of root.listSkins()) if (!gebraucht.has(s)) s.dispose();
    for (const a of root.listAnimations()) if (a.getName().includes('|') || !clips.includes(a.getName())) a.dispose();
  };
}

// Nr. 6 (Jerome Angeles): zwei Haut-Netze mit gleichen Gewichten (blinn1 ohne Textur = Überzug, lambert1 mit 1024er Textur) → nur das texturierte; FK-/IK-Ketten weg (die Haut trägt die RK-Kette)
export function vorabNr6() {
  return async doc => {
    // Netze: blinn1-Überzug, Augäpfel (224 Dreiecke, schweben im Original über dem Kopf) und ungehäutete Kopien fliegen raus
    for (const n of [...doc.getRoot().listNodes()]) { const m = n.getMesh(); if (m && (!n.getSkin() || m.listPrimitives().some(p => p.getMaterial()?.getName() === 'blinn1') || m.listPrimitives().reduce((a, p) => a + p.getIndices().getCount() / 3, 0) < 500)) { m.dispose(); n.dispose(); } }
    for (const a of doc.getRoot().listAnimations()) a.dispose();
    hautBeschneiden(doc, nm => /^(COG|Hip)_/.test(nm) || /Wrist_RK|Ankle_RK/.test(nm), nm => /_(FK|IK)_Jnt/.test(nm));
  };
}

// Nr. 7 (chaofrankj): Vertexfarben (COLOR_0) sind fleckig → auf wenige Flächenfarben (k-Means im Farbraum, k = Anzahl) zusammenfassen, danach die Eckpunkt-Farben weich gemittelt je Farbfläche belassen
export function vorabNr7(k = 6) {
  return async doc => {
    for (const a of doc.getRoot().listAnimations()) a.dispose();
    for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) {
      const c = p.getAttribute('COLOR_0'); if (!c) continue; const n = c.getCount(), el = c.getElementSize(), v = [], a = [0, 0, 0, 1];
      for (let i = 0; i < n; i++) { c.getElement(i, a); v.push([a[0], a[1], a[2]]); }
      let z = Array.from({ length: k }, (_, i) => v[Math.floor((i + 0.5) * n / k)].slice());   // Startpunkte gleichmäßig aus den Daten
      for (let it = 0; it < 25; it++) { const s = z.map(() => [0, 0, 0, 0]);
        for (const x of v) { let b = 0, bd = 9; z.forEach((q, i) => { const d = (q[0] - x[0]) ** 2 + (q[1] - x[1]) ** 2 + (q[2] - x[2]) ** 2; if (d < bd) { bd = d; b = i; } }); s[b][0] += x[0]; s[b][1] += x[1]; s[b][2] += x[2]; s[b][3]++; }
        z = z.map((q, i) => (s[i][3] ? [s[i][0] / s[i][3], s[i][1] / s[i][3], s[i][2] / s[i][3]] : q)); }
      for (let i = 0; i < n; i++) { const x = v[i]; let b = 0, bd = 9; z.forEach((q, j) => { const d = (q[0] - x[0]) ** 2 + (q[1] - x[1]) ** 2 + (q[2] - x[2]) ** 2; if (d < bd) { bd = d; b = j; } }); c.setElement(i, el === 4 ? [...z[b], 1] : z[b]); }
      console.log('Nr. 7: Vertexfarben →', z.map(q => '#' + q.map(t => Math.round(t * 255).toString(16).padStart(2, '0')).join('')).join(' '));
    }
  };
}
