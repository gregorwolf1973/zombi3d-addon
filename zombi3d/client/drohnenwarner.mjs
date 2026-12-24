// 24.12. Gregor (Auftrag „Schützt die Panzerhaubitze“): „man hört und sieht die Drohnen nicht und schon knallt es – anzeigen, aus welcher Richtung die nächste kommt“.
// Je Feinddrohne vom Rechner (LANCET) eine Marke: im Bild ein Rahmen um die Drohne, außerhalb ein Pfeil am Bildrand; die nächste groß mit Entfernung und Sekunden bis zum
// Einschlag. Noch nicht aufgetauchte (Kennzeichen 1) stehen schon als Richtung da. Dazu ein surrender Propellerton, der im Raum steht (nah lauter, im Sturz höher).
import * as THREE from 'three';
import { LANCET } from '../gemeinsam/drohne.mjs';

export const WARNER = { weit: 700, zahl: 5, toene: 3, rand: 0.86, randH: 0.72, laut: 0.5, nah: 45 };

// Platz der Marke auf dem Bild: v = projizierter Punkt (−1…1), hinter = Punkt liegt hinter der Kamera. Liefert { x, y, drin, w } (w: Pfeilwinkel in Grad, 0 = nach oben)
export function markenPlatz(vx, vy, hinter, R = WARNER.rand, H = WARNER.randH) {
  if (!hinter && Math.abs(vx) <= R && Math.abs(vy) <= R) return { x: vx, y: vy, drin: true, w: 0 };
  let x = hinter ? -vx : vx, y = hinter ? -vy : vy; if (hinter && Math.abs(x) < 1e-3 && Math.abs(y) < 1e-3) y = -1;
  if (hinter) y = Math.min(y, -Math.abs(y) * 0.2);   // hinter einem: unten am Rand
  const f = 1 / Math.max(Math.abs(x) / R, Math.abs(y) / H, 1e-6); x *= f; y *= f;
  return { x, y, drin: false, w: Math.atan2(x, y) * 180 / Math.PI };
}

export class DrohnenWarner {
  constructor({ netz, ton, bild }) { Object.assign(this, { netz, tonQuelle: ton, bild }); this.liste = []; this.marken = new Map(); this.toene = new Map(); this.ebene = null; }
  melden(l) { const jetzt = performance.now() / 1000; this.liste = l.filter(e => e[4] === LANCET).map(([sid, x, y, z, , rest, wartet]) => ({ sid, x: x / 100, y: y / 100, z: z / 100, bis: jetzt + rest / 10, wartet: !!wartet })); }
  // jedes Bild: Ton nachführen
  aktualisieren() {
    if (!this.liste.length && !this.toene.size) return;
    const T = this.tonQuelle?.(), k = T?.bereit ? T.listener.context : null, da = new Set();
    if (k) for (const q of [...this.liste].filter(e => !e.wartet).sort((a, b) => a.bis - b.bis).slice(0, WARNER.toene)) {
      const o = this.bild(q.sid); if (!o) continue; da.add(q.sid);
      let t = this.toene.get(q.sid); if (!t) { t = this.tonBauen(T, k); if (!t) continue; this.toene.set(q.sid, t); }
      const p = o.position, j = k.currentTime, sturz = Math.max(0, Math.min(1, o.rotation.x / 0.7));
      if (t.p.positionX) { t.p.positionX.setTargetAtTime(p.x, j, 0.05); t.p.positionY.setTargetAtTime(p.y, j, 0.05); t.p.positionZ.setTargetAtTime(p.z, j, 0.05); } else t.p.setPosition(p.x, p.y, p.z);
      t.a.frequency.setTargetAtTime(92 + 70 * sturz, j, 0.15); t.b.frequency.setTargetAtTime(187 + 150 * sturz, j, 0.15);
    }
    for (const [sid, t] of this.toene) if (!da.has(sid)) { this.toene.delete(sid); try { t.g.gain.setTargetAtTime(0, k?.currentTime ?? 0, 0.05); setTimeout(() => { try { t.a.stop(); t.b.stop(); t.p.disconnect(); } catch { /* schon aus */ } }, 400); } catch { /* egal */ } }
  }
  tonBauen(T, k) {
    try {
      const a = k.createOscillator(), b = k.createOscillator(), f = k.createBiquadFilter(), g = k.createGain(), p = k.createPanner();
      a.type = 'sawtooth'; b.type = 'square'; f.type = 'lowpass'; f.frequency.value = 1500; g.gain.value = 0; g.gain.setTargetAtTime(WARNER.laut, k.currentTime, 0.3);
      p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = WARNER.nah; p.rolloffFactor = 1.4; p.maxDistance = 1500;
      const h = k.createGain(); h.gain.value = 0.35; a.connect(f); b.connect(h).connect(f); f.connect(g).connect(p).connect(T.listener.getInput()); a.start(); b.start();
      return { a, b, g, p };
    } catch { return null; }
  }
  // jedes Bild nach dem Setzen der Kamera
  zeigen(cam, an = true) {
    if (!this.liste.length && !this.marken.size) return;
    const da = new Set(), jetzt = performance.now() / 1000, v = this.v ??= new THREE.Vector3(), B = innerWidth, H = innerHeight;
    if (!this.ebene) { this.ebene = document.createElement('div'); this.ebene.id = 'drohnenwarner'; document.body.append(this.ebene); }
    const L = an ? [...this.liste].sort((a, b) => a.bis - b.bis).slice(0, WARNER.zahl) : [];
    L.forEach((q, i) => {
      v.copy(this.bild(q.sid)?.position ?? v.set(q.x, q.y, q.z)); const weit = cam.position.distanceTo(v); if (weit > WARNER.weit) return;
      const tief = v.clone().applyMatrix4(cam.matrixWorldInverse).z; v.project(cam); const P = markenPlatz(v.x, v.y, tief > 0);
      let el = this.marken.get(q.sid); if (!el) { el = document.createElement('div'); el.append(document.createElement('i'), document.createElement('span')); this.ebene.append(el); this.marken.set(q.sid, el); }
      da.add(q.sid);
      const k = (P.drin ? 'drin' : 'rand') + (i ? '' : ' erste') + (q.wartet ? ' wartet' : ''); if (el.className !== k) el.className = k;
      el.style.transform = `translate(${((P.x + 1) / 2 * B).toFixed(0)}px, ${((1 - P.y) / 2 * H).toFixed(0)}px)`; el.firstChild.style.transform = P.drin ? '' : `rotate(${P.w.toFixed(0)}deg)`;
      const s = Math.max(0, Math.ceil(q.bis - jetzt)), text = i ? `${s} s` : `Drohne · ${Math.round(weit / 5) * 5} m · ${s} s`; if (el.lastChild.textContent !== text) el.lastChild.textContent = text;
    });
    for (const [sid, el] of this.marken) if (!da.has(sid)) { el.remove(); this.marken.delete(sid); }
  }
}
