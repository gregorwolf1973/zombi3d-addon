// 0.85.0 Turmwurf: Wird ein Panzer zerstört (gemeinsam/fahrzeuge.mjs TURMWURF), reißt die Munition den Turm ab. Er fliegt brennend hoch, überschlägt sich
// und landet neben der Wanne (0.96.0: flach, aufrecht oder kopfüber, mit der echten Unterkante des Netzes auf dem Boden; Landestelle und Hindernis: gemeinsam/turmlage.mjs). Wohin, steht fest (aus der Fahrzeugnummer): alle Spieler sehen ihn an derselben Stelle, Beitretende gleich dort liegen.
import * as THREE from 'three';
import { hash01 } from '../gemeinsam/front.mjs';
import { FLUG, landung, turmKreis } from '../gemeinsam/turmlage.mjs';

export { FLUG, landung };
const AUF = new THREE.Vector3(0, 1, 0);

// tiefster Punkt der sichtbaren Netze von `klon` (Ursprung, nur Maßstab) nach Drehung `dreh`: über die echten Eckpunkte, nicht über Kästen (die Kiste eines gedrehten Teils ist zu groß)
export const DUENN = 0.3;   // m: Netze, deren zwei kleinere Maße darunter liegen (Antenne, Stab, Seil), tragen den Turm nicht
export const KLEIN = 0.2;   // 0.99.20 Anteil am Volumen des größten Turmteils: kleinere Teile (Antennenfuß, Lampen, MG samt Lafette) tragen den Turm nicht – kopfüber stand er sonst auf dem MG
export function untersteKante(klon, dreh) {
  klon.updateMatrixWorld(true); const v = new THREE.Vector3(), m = new THREE.Matrix4(), b = new THREE.Box3(), teile = []; let yAlle = Infinity;
  klon.traverse(n => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    for (let o = n; o; o = o.parent) if (o.visible === false) return;
    m.copy(n.matrixWorld); const p = n.geometry.attributes.position; let mi = Infinity; b.makeEmpty();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); b.expandByPoint(v); v.applyQuaternion(dreh); if (v.y < mi) mi = v.y; }
    yAlle = Math.min(yAlle, mi);
    const d = b.getSize(v).toArray().sort((a, c) => a - c);   // 0.98.1 Gregor „der Turm schwebt, er liegt auf der Antenne“: dünne Teile zählen nicht für die Auflage
    teile.push({ mi, duenn: d[1] < DUENN, vol: d[0] * d[1] * d[2] });
  });
  const gross = Math.max(0, ...teile.map(t => t.vol)), y = Math.min(Infinity, ...teile.filter(t => !t.duenn && t.vol >= gross * KLEIN).map(t => t.mi));
  return Number.isFinite(y) ? y : Number.isFinite(yAlle) ? yAlle : 0;
}
// 0.99.20 Anbauteile, die am abgesprengten Turm verschwinden (abgerissen/verbrannt); die Namen der Modelle sind uneinheitlich (T-80: „Radio…“, „L bulb…“)
export const ANBAU_WEG = /^(antennen|abzeichen)$|radio|antenn|bulb|licht|lampe/i;

export class TurmWurf {
  // gelaende: terrainAn; feuer: Grossfeuer (Rauchfahne, Staub) oder null; ton: () => Ton
  constructor(scene, gelaende, feuer = null, ton = null) { this.scene = scene; this.gelaende = gelaende; this.feuer = feuer; this.ton = ton; this.liste = new Map(); this.q = new THREE.Quaternion(); }
  // o: Darstellung (client/fahrzeugdarstellung.mjs) mit o.turm, o.g; k Fahrzeugnummer; sofort: gleich am Boden (Beitritt, alter Zustand)
  werfen(o, k, sofort) {
    if (!o.turm || this.liste.has(k)) return null;
    o.g.updateMatrixWorld(true);
    const pos = new THREE.Vector3(), q0 = new THREE.Quaternion(), s = new THREE.Vector3(); o.turm.matrixWorld.decompose(pos, q0, s);
    const klon = o.turm.clone(true); klon.position.set(0, 0, 0); klon.quaternion.identity(); klon.scale.copy(s);
    klon.traverse(m => { if (ANBAU_WEG.test(m.name ?? '')) m.visible = false; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });   // 0.98.1 abgebrannt: keine Antenne am Turm (sie trug ihn kopfüber in der Luft)
    const g = new THREE.Group(); g.add(klon); g.name = 'turmwurf';
    o.turm.visible = false;
    // Ziel: neben der Wanne (Landestelle wie auf dem Server), je nach Lage gedreht; die tiefste Ecke des Netzes liegt auf dem Boden
    const L = landung(k), fz = o.g.position, kr = turmKreis(o.art, k, fz.x, fz.z), zx = kr.x, zz = kr.z;
    const q1 = new THREE.Quaternion().setFromAxisAngle(AUF, L.gier), kipp = new THREE.Quaternion();
    if (L.lage === 2) kipp.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI + L.kipp); else kipp.setFromAxisAngle(new THREE.Vector3(1, 0, 0), L.kipp);
    q1.multiply(kipp);
    const unten = untersteKante(klon, kipp), boden = this.bodenUnter(zx, zz, kr.r);
    const ziel = new THREE.Vector3(zx, boden - unten - 0.02, zz);
    const achse = new THREE.Vector3(hash01(k, 6, 851) - 0.5, 0.3, hash01(k, 7, 851) - 0.5).normalize();
    const w = { g, k, o, start: pos, ziel, q0, q1, achse, dreh: 1 + Math.floor(hash01(k, 8, 851) * 2), t: sofort ? FLUG.dauer : -0.12, fahne: 0, gelandet: sofort, ab: performance.now() };
    this.liste.set(k, w); this.scene.add(g); this.stellen(w);
    if (!sofort) this.ton?.()?.spiele('kanone', [pos.x, pos.y, pos.z], 1.1, 0.8);   // 0.96.0 Absprengen: dumpfer Knall der Munition (vorhandener Ton)
    return w;
  }
  // die Meldung „gesprengt“ kam erst nach dem Zustand: den schon liegenden Turm doch noch fliegen lassen
  nochmal(k) { const w = this.liste.get(k); if (w && w.gelandet && w.t >= FLUG.dauer && performance.now() - (w.ab ?? 0) < 1500) { w.t = -0.12; w.gelandet = false; } }
  // Geländehöhe unter dem Turm: Mitte und Rand (die Mitte zählt, der höchste Randpunkt zu 20 %), damit er am Hang nicht im Boden steckt
  bodenUnter(x, z, r) { const m = this.gelaende.terrainAn(x, z); let h = m; for (let i = 0; i < 4; i++) h = Math.max(h, this.gelaende.terrainAn(x + Math.cos(i * 1.571) * r * 0.7, z + Math.sin(i * 1.571) * r * 0.7)); return m + (h - m) * 0.2; }
  zurueck(k) { const w = this.liste.get(k); if (!w) return; this.scene.remove(w.g); if (w.o.turm) w.o.turm.visible = true; this.liste.delete(k); }
  stellen(w) {
    const u = Math.max(0, Math.min(1, w.t / FLUG.dauer)), T = FLUG.dauer, t = u * T;
    const vy = (w.ziel.y - w.start.y) / T + FLUG.schwere * T / 2;   // Wurf: landet nach T genau auf dem Ziel
    w.g.position.set(w.start.x + (w.ziel.x - w.start.x) * u, w.start.y + vy * t - FLUG.schwere * t * t / 2, w.start.z + (w.ziel.z - w.start.z) * u);
    this.q.slerpQuaternions(w.q0, w.q1, u); w.g.quaternion.setFromAxisAngle(w.achse, (1 - u) * u * 4 * Math.PI * w.dreh * 0.5).multiply(this.q); w.nach?.();
  }
  aktualisieren(dt) {
    for (const w of this.liste.values()) {
      if (w.gelandet) continue;
      w.t += dt; if (w.t < 0) continue;
      this.stellen(w);
      if ((w.fahne += dt) > 0.05) { w.fahne = 0; this.feuer?.fahne(w.g.position.x, w.g.position.y + 0.5, w.g.position.z); }
      if (w.t < 0.9 && ((w.stich = (w.stich ?? 0) + dt) > 0.05)) { w.stich = 0; const p = w.g.position; this.feuer?.stichflamme?.(w.start.x, w.start.y, w.start.z, p.x, p.y - 0.3, p.z, 1 - w.t / 0.9); }   // 20.12. Stichflamme trägt den Turm
      if (w.t >= FLUG.dauer) {
        w.gelandet = true; w.ab = performance.now();
        const p = w.g.position; this.feuer?.aufschlag(p.x, w.ziel.y, p.z, 1.3);
        this.ton?.()?.spiele('unfall', [p.x, p.y, p.z], 1.3, 0.55); this.ton?.()?.spiele('kanone', [p.x, p.y, p.z], 0.4, 0.45);   // Aufschlag: Blechkrach plus tiefer Wumms
      }
    }
  }
}
