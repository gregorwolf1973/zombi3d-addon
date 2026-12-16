// 15.12. three.js rechnet in jedem Bild die Lage ALLER Objekte der Szene neu (rund 5.000, fast alle stehen still): updateMatrix setzt immer matrixWorldNeedsUpdate, und weil auch die Szene
// selbst so gerechnet wird, gilt das für jedes Kind. Hier merkt sich jedes Objekt Ort, Drehung, Größe und Elternteil der letzten Rechnung; nur was sich geändert hat (und alles darunter), wird
// neu gerechnet. Das Ergebnis ist dasselbe. Objekte mit matrixAutoUpdate = false rechnen wie bisher jedes Bild (ihre Matrix wird von Hand gesetzt, z. B. client/griffhaltung.mjs).
// ?matrix=alt schaltet es ab (Vergleich).
import * as THREE from 'three';

// Werte der letzten Rechnung dicht beieinander (je Objekt 10 Zahlen): am Objekt selbst wäre jeder Vergleich ein eigener Speicherzugriff. Plätze entfernter Objekte werden wieder frei
let W = new Float64Array(120000), zahl = 0; const eltern = [], frei = [], abmelden = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(n => { eltern[n / 10] = undefined; frei.push(n); }) : null;
export function matrixSparen(Object3D = THREE.Object3D) {
  if (Object3D.prototype.z3dMatrixSparen) return; Object3D.prototype.z3dMatrixSparen = true;
  // Unsichtbare Einzelteile ohne Kinder (16.12.: rund 1.800, verdeckte Fassungen und Ausrüstung) überspringt nur die Runde des Renderers; sie rechnen nach, sobald sie wieder sichtbar sind.
  // Wer selbst updateMatrixWorld oder updateWorldMatrix ruft, bekommt wie immer alles.
  let runde = false;
  Object3D.prototype.updateMatrixWorld = function (force) {
    const wurzel = this.isScene === true && force === undefined; if (wurzel) runde = true; else if (force === true && this.parent === null) runde = false;
    if (this.matrixAutoUpdate) {
      const p = this.position, q = this.quaternion, s = this.scale; let n = this.z3dPlatz;
      if (n === undefined) { n = this.z3dPlatz = frei.length ? frei.pop() : (zahl += 10) - 10; if (n + 10 > W.length) { const alt = W; W = new Float64Array(alt.length * 2); W.set(alt); } eltern[n / 10] = undefined; abmelden?.register(this, n); }
      if (eltern[n / 10] !== this.parent || W[n] !== p.x || W[n + 1] !== p.y || W[n + 2] !== p.z || W[n + 3] !== q._x || W[n + 4] !== q._y || W[n + 5] !== q._z || W[n + 6] !== q._w || W[n + 7] !== s.x || W[n + 8] !== s.y || W[n + 9] !== s.z) {
        eltern[n / 10] = this.parent; W[n] = p.x; W[n + 1] = p.y; W[n + 2] = p.z; W[n + 3] = q._x; W[n + 4] = q._y; W[n + 5] = q._z; W[n + 6] = q._w; W[n + 7] = s.x; W[n + 8] = s.y; W[n + 9] = s.z;
        this.updateMatrix();
      }
    } else this.matrixWorldNeedsUpdate = true;
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      this.matrixWorldNeedsUpdate = false; force = true;
    }
    const kinder = this.children;
    for (let i = 0, l = kinder.length; i < l; i++) { const k = kinder[i]; if (runde && k.visible === false && k.isMesh === true && k.children.length === 0) { k.matrixWorldNeedsUpdate = true; continue; } if (k.matrixWorldAutoUpdate === true || force === true) k.updateMatrixWorld(force); }
    if (wurzel) runde = false;
  };
}
