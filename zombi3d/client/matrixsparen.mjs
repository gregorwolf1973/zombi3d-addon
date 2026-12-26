// 15.12. three.js rechnet in jedem Bild die Lage ALLER Objekte der Szene neu (rund 5.000, fast alle stehen still): updateMatrix setzt immer matrixWorldNeedsUpdate, und weil auch die Szene
// selbst so gerechnet wird, gilt das für jedes Kind. Hier merkt sich jedes Objekt Ort, Drehung, Größe und Elternteil der letzten Rechnung; nur was sich geändert hat (und alles darunter), wird
// neu gerechnet. Das Ergebnis ist dasselbe. Bei Objekten mit matrixAutoUpdate = false (Matrix von Hand gesetzt,
// z. B. client/griffhaltung.mjs) wird die Matrix selbst verglichen.
// ?matrix=alt schaltet es ab (Vergleich).
import * as THREE from 'three';

// Werte der letzten Rechnung dicht beieinander (je Objekt 10 Zahlen): am Objekt selbst wäre jeder Vergleich ein eigener Speicherzugriff. Plätze entfernter Objekte werden wieder frei
// 24.12. Vom Elternteil nur die Nummer (Object3D.id), nie das Objekt selbst: Über die Liste blieb sonst jede entfernte Gruppe samt Kindern und Geometrien für immer im Speicher (gut 100 MB je Minute)
let W = new Float64Array(120000), zahl = 0; const eltern = [], frei = [], abmelden = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(n => { eltern[n / 10] = undefined; frei.push(n); }) : null;
// Ort, Drehung, Größe oder Elternteil seit der letzten Rechnung geändert? (merkt sich die neuen Werte)
function bewegt(o) {
  const p = o.position, q = o.quaternion, s = o.scale, e = o.parent === null ? -1 : o.parent.id; let n = o.z3dPlatz;
  if (n === undefined) { n = o.z3dPlatz = frei.length ? frei.pop() : (zahl += 10) - 10; if (n + 10 > W.length) { const alt = W; W = new Float64Array(alt.length * 2); W.set(alt); } eltern[n / 10] = undefined; abmelden?.register(o, n); }
  if (eltern[n / 10] === e && W[n] === p.x && W[n + 1] === p.y && W[n + 2] === p.z && W[n + 3] === q._x && W[n + 4] === q._y && W[n + 5] === q._z && W[n + 6] === q._w && W[n + 7] === s.x && W[n + 8] === s.y && W[n + 9] === s.z) return false;
  eltern[n / 10] = e; W[n] = p.x; W[n + 1] = p.y; W[n + 2] = p.z; W[n + 3] = q._x; W[n + 4] = q._y; W[n + 5] = q._z; W[n + 6] = q._w; W[n + 7] = s.x; W[n + 8] = s.y; W[n + 9] = s.z; return true;
}
export function matrixSparen(Object3D = THREE.Object3D) {
  if (Object3D.prototype.z3dMatrixSparen) return; Object3D.prototype.z3dMatrixSparen = true;
  // Unsichtbare Einzelteile ohne Kinder (16.12.: rund 1.800, verdeckte Fassungen und Ausrüstung) überspringt nur die Runde des Renderers; sie rechnen nach, sobald sie wieder sichtbar sind.
  // Wer selbst updateMatrixWorld oder updateWorldMatrix ruft, bekommt wie immer alles.
  let runde = false, takt = 0;
  // 26.12. Einzelne Netze ohne Kinder, die seit RUHE Runden stillstehen und auch vorher kaum je bewegt wurden (Häuserkacheln, Zäune, Böden, geparkte Autos), prüft der Renderer nur noch jede achte Runde.
  // Wer sich öfter als ZUEGE Mal bewegt hat (Himmelskuppel, Türen, Teile von Fahrzeugen), wird immer geprüft.
  // 26.12. Unsichtbar geschaltete Gruppen (Garagenmöbel, Nah-/Fernfassungen: am Safehouse in Geretsried 4.000 von 8.000 Knoten) ebenso, solange sich ihr Elternteil nicht bewegt. Nicht ganz auslassen:
  // manche Stelle liest matrixWorld unsichtbarer Teile direkt (client/turmwurf.mjs, client/wrackboden.mjs).
  const RUHE = 240, ZUEGE = 3; Object3D.prototype.z3dRuhe = 0; Object3D.prototype.z3dZug = 0;
  Object3D.prototype.updateMatrixWorld = function (force) {
    const wurzel = this.isScene === true && force === undefined; if (wurzel) { runde = true; takt++; } else if (force === true && this.parent === null) runde = false;
    if (this.matrixAutoUpdate) { if (bewegt(this)) this.updateMatrix(); }
    else {   // 24.12. Matrix von Hand gesetzt: nur neu rechnen, wenn sie (oder das Elternteil) sich geändert hat. Vorher immer – geparkte Militärfahrzeuge und Garagen rechneten so jedes Bild samt allen Teilen darunter
      const e = this.matrix.elements; let a = this.z3dHand; if (a === undefined) { a = this.z3dHand = new Float64Array(16).fill(NaN); this.z3dHandEltern = undefined; }
      if (this.z3dHandEltern !== this.parent) { this.z3dHandEltern = this.parent; this.matrixWorldNeedsUpdate = true; }
      for (let i = 0; i < 16; i++) if (a[i] !== e[i]) { a.set(e); this.matrixWorldNeedsUpdate = true; break; }
    }
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      this.matrixWorldNeedsUpdate = false; force = true; if (this.isMesh === true) { this.z3dZug++; this.z3dRuhe = 0; }
    } else if (runde && this.isMesh === true) this.z3dRuhe++;
    const kinder = this.children;
    for (let i = 0, l = kinder.length; i < l; i++) { const k = kinder[i]; if (runde && k.visible === false) { if (k.children.length === 0) { if (k.isMesh === true) { k.matrixWorldNeedsUpdate = true; continue; } } else if (force !== true && !k.matrixWorldNeedsUpdate && ((k.id + takt) & 7) !== 0) continue; } if (runde && force !== true && k.z3dRuhe > RUHE && k.z3dZug <= ZUEGE && ((k.id + takt) & 7) !== 0 && k.children.length === 0 && !k.matrixWorldNeedsUpdate) continue; if (k.matrixWorldAutoUpdate === true || force === true) k.updateMatrixWorld(force); }
    if (wurzel) runde = false;
  };
  // 24.12. updateWorldMatrix (getWorldPosition, localToWorld-Vorbereitung, Wracks jedes Bild) rechnete die ganze Elternkette bis zur Szene und setzte dort „geändert“ – das nächste Bild rechnete darum wieder
  // ALLES neu (18.000 Objekte, 6 ms). Jetzt bleibt die Marke aus, solange sich nichts bewegt hat. Sonst wie in three.js.
  Object3D.prototype.updateWorldMatrix = function (hoch, runter) {
    const e = this.parent;
    if (hoch === true && e !== null && e.matrixWorldAutoUpdate === true) e.updateWorldMatrix(true, false);
    if (this.matrixAutoUpdate && bewegt(this)) this.updateMatrix();
    if (e === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(e.matrixWorld, this.matrix);
    if (runter === true) { const k = this.children; for (let i = 0, l = k.length; i < l; i++) if (k[i].matrixWorldAutoUpdate === true) k[i].updateWorldMatrix(false, true); }
  };
}
