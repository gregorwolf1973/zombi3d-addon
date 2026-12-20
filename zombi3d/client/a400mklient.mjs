// 19.12. A400M der Luftwaffe (server/transportflug.mjs, gemeinsam/transportflug.mjs): Lage aus der Uhr des Servers (flugLage), Modell nur solange er
// unterwegs ist, Heckklappe und Rampe, vier Propeller, Turboprop-Lärm (WebAudio, keine Datei), Täuschkörper und Luftdetonation bei Fliegerfäusten,
// Rauchfahne nach einem Treffer, Nachschubpaletten hinter der Rampe (bleiben bis zum Neustart der Welt).
// Modell: „Airbus A400M Atlas – ZM403“ von mgg8 (CC0), mit tools/a400m_bauen.mjs auf Luftwaffe umgebaut (CREDITS.md).
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { Partikel } from './effekte.mjs';
import { A400, LANDEBAHN, zeitplan, flugLage, palettenOrte } from '../gemeinsam/transportflug.mjs';

const TRIEBWERK = [[-12.73, 4.4, 9.17], [-6.83, 4.73, 10.87], [6.83, 4.73, 10.87], [12.73, 4.39, 9.17]];   // Propellernaben im Modell (tools/a400m_bauen.mjs)
const TREFFER_TW = 2;   // Fliegerfaust-Treffer: inneres rechtes Triebwerk (wie server/transportflug.mjs)

export class A400mKlient {
  // sfx: Mündungsblitz für die Luftdetonation; ton(): Tonsystem (Listener); gelaende.terrainAn(x, z)
  constructor({ netz, scene, gelaende, ton, sfx }) {
    Object.assign(this, { netz, scene, gelaende, tonQuelle: ton, sfx });
    this.t = null; this.bahn = null; this.modell = null; this.laedt = null; this.rauch = false; this.fk = []; this.Z = zeitplan();
    this.boden = (x, z) => this.gelaende.terrainAn(x, z);
    this.taeusch = new Partikel(scene, 220, 0xffe2a0, 1.1, true, 0.6);   // Täuschkörper: helle Glut, fällt
    this.qualm = new Partikel(scene, 260, 0x34302c, 3.2, false, 0.08);   // Rauch: Triebwerkstreffer und Spur der Täuschkörper
    this.qualmT = 0; this.paletten = null;
    netz.ereignis.a4 = m => this.meldung(m);
  }
  get lage() { return this.t != null && this.bahn ? flugLage(this.t, this.bahn, this.boden) : null; }

  meldung(m) {
    const art = m?.[0];
    if (art === 't') {
      const t = m[1] / 10, L = LANDEBAHN[m[2]] ?? this.bahn ?? Object.values(LANDEBAHN)[0]; this.bahn = L;
      if (this.t == null || Math.abs(this.t - t) > 1.5 || t < this.t - 0.2) { if (this.t == null || t < this.t - 5) this.rauch = false; this.t = t; } else this.t += (t - this.t) * 0.3;
      if (!this.modell && !this.laedt) this.laden(); this.tonAn();
    } else if (art === 'weg') this.weg();
    else if (art === 'neu') { this.weg(); this.palettenWeg(); }
    else if (art === 'fk') this.fliegerfaust(m);
    else if (art === 'pal') { const L = LANDEBAHN[m[1]]; if (L) this.palettenBauen(flugLage(this.Z.oeffnen, L, this.boden)); }
  }
  laden() {
    const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
    this.laedt = l.loadAsync('modelle/fahrzeuge/a400m.glb').then(g => {
      if (this.t == null) return;
      const m = g.scene; m.name = 'a400m'; m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
      this.rampe = m.getObjectByName('rampe'); this.klappe = m.getObjectByName('heckklappe');
      this.props = [0, 1, 2, 3].map(i => m.getObjectByName('propeller_' + i)).filter(Boolean);
      this.modell = m; this.scene.add(m);
    }).catch(e => console.warn('A400M nicht geladen:', e.message)).finally(() => { this.laedt = null; });
  }
  weg() {
    this.t = null; this.fk.length = 0; this.tonAus();
    if (this.modell) { this.modell.removeFromParent(); this.modell.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const mt of [o.material].flat()) { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) mt[k]?.dispose(); mt.dispose(); } } }); this.modell = null; }
  }
  // Welt (am Modell): Punkt im Modell (x, y, z) → Welt bei Lage l
  welt(l, [x, y, z]) { const v = new THREE.Vector3(x, y, z).applyEuler(new THREE.Euler(-l.nick, l.w, l.roll, 'YXZ')); return v.add(new THREE.Vector3(l.x, l.y, l.z)); }

  // Fliegerfaust: Täuschkörper sofort (Fächer hinter und unter der Maschine), bei Ankunft Luftdetonation; Treffer → Rauchfahne aus dem Triebwerk
  fliegerfaust(m) {
    const ziel = new THREE.Vector3(m[4] / 100, m[5] / 100, m[6] / 100);
    this.fk.push({ ziel, rest: m[7] / 1000, treffer: m[8] === 1, flares: 2.4 });
  }
  aktualisieren(dt, v) {
    this.taeusch.aktualisieren(dt); this.qualm.aktualisieren(dt);
    if (this.t == null) return;
    this.t += dt; const l = this.lage;
    if (!l) { this.weg(); return; }
    if (this.t >= this.Z.entladen + 8 && !this.paletten) this.palettenBauen(flugLage(this.Z.oeffnen, this.bahn, this.boden));   // Halteplatz, Nase in Landerichtung
    const m = this.modell;
    if (m) {
      m.position.set(l.x, l.y, l.z); m.rotation.set(-l.nick, l.w, l.roll, 'YXZ');
      if (this.rampe) this.rampe.rotation.x = A400.rampeWinkel * l.rampe;
      if (this.klappe) this.klappe.rotation.x = A400.klappeWinkel * l.klappe;
      for (const p of this.props) p.rotation.z += dt * 15 * l.prop;
    }
    for (let i = this.fk.length - 1; i >= 0; i--) {   // Täuschkörper und Detonation
      const f = this.fk[i]; f.rest -= dt;
      if (f.flares > 0) { f.flares -= dt; for (const s of [-1, 1]) { const p = this.welt(l, [s * 2.2, 2.2, -6]), sx = Math.sin(l.w), sz = Math.cos(l.w);
        this.taeusch.ausstossen(p.x, p.y, p.z, 1, { v: [sx * l.v * 0.6 + Math.cos(l.w) * s * 14, -4, sz * l.v * 0.6 - Math.sin(l.w) * s * 14], streu: 4, auf: 1, leben: 2.6 });
        this.qualm.ausstossen(p.x, p.y, p.z, 1, { v: [sx * l.v * 0.5, -2, sz * l.v * 0.5], streu: 1, auf: 0.2, leben: 2.2 }); } }
      if (f.rest <= 0) {
        this.sfx?.muendungsblitz?.(f.ziel, 3.2, 40); this.qualm.ausstossen(f.ziel.x, f.ziel.y, f.ziel.z, 14, { streu: 4, auf: 1, leben: 3.5 });
        if (f.treffer) this.rauch = true;
        this.fk.splice(i, 1);
      }
    }
    if (this.rauch && (this.qualmT -= dt) <= 0) { this.qualmT = 0.06; const p = this.welt(l, TRIEBWERK[TREFFER_TW].map((c, k) => k === 2 ? c - 3 : c)); this.qualm.ausstossen(p.x, p.y, p.z, 1, { v: [-Math.sin(l.w) * l.v * 0.3, 0, -Math.cos(l.w) * l.v * 0.3], streu: 0.8, auf: 0.6, leben: 4 }); }
    this.tonStellen(v, l);
  }

  // Nachschubpaletten (Holzpalette mit oliv verzurrten Kisten) an denselben Stellen wie server/transportflug.mjs nachschub
  palettenBauen(l) {
    this.palettenWeg(); const g = new THREE.Group(); g.name = 'a400m_paletten';
    const holz = new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.95 }), kiste = new THREE.MeshStandardMaterial({ color: 0x4d5434, roughness: 0.9 }), gurt = new THREE.MeshStandardMaterial({ color: 0x1d1f1a, roughness: 0.8 });
    const box = (w, h, d, mt, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
    for (const q of palettenOrte(l)) {
      const p = new THREE.Group(), y = this.boden(q.x, q.z);
      p.add(box(2.2, 0.14, 2.7, holz, 0, 0.07, 0), box(2.0, 1.1, 2.5, kiste, 0, 0.69, 0));
      for (const z of [-0.7, 0.7]) p.add(box(2.04, 1.12, 0.06, gurt, 0, 0.7, z)); p.add(box(0.06, 1.12, 2.54, gurt, 0, 0.7, 0));
      p.position.set(q.x, y, q.z); p.rotation.y = q.w; g.add(p);
    }
    this.paletten = g; this.scene.add(g);
  }
  palettenWeg() { if (!this.paletten) return; this.paletten.removeFromParent(); this.paletten.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); this.paletten = null; }

  // Turboprop: Blattfrequenz (8 Blätter, um 110 Hz) als Sägezahn mit Oberton, dazu tiefes Rauschen der Turbine und ein leises Pfeifen; Lautstärke nach Abstand
  tonAn() {
    if (this.ton) return;
    try {
      const T = this.tonQuelle?.(); if (!T?.bereit) return; const k = T.listener.context, n = k.sampleRate * 2, buf = k.createBuffer(1, n, k.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const g = k.createGain(); g.gain.value = 0; g.connect(T.listener.getInput());
      const tief = k.createBiquadFilter(); tief.type = 'lowpass'; tief.frequency.value = 900; tief.connect(g);
      const blatt = k.createOscillator(); blatt.type = 'sawtooth'; blatt.frequency.value = 110; const bg = k.createGain(); bg.gain.value = 0.35; blatt.connect(bg).connect(tief);
      const ober = k.createOscillator(); ober.type = 'sawtooth'; ober.frequency.value = 222; const og = k.createGain(); og.gain.value = 0.12; ober.connect(og).connect(tief);
      const q = k.createBufferSource(); q.buffer = buf; q.loop = true; const qf = k.createBiquadFilter(); qf.type = 'lowpass'; qf.frequency.value = 520; const qg = k.createGain(); qg.gain.value = 0.9; q.connect(qf).connect(qg).connect(g);
      const pfeif = k.createOscillator(); pfeif.type = 'sine'; pfeif.frequency.value = 2900; const pg = k.createGain(); pg.gain.value = 0.015; pfeif.connect(pg).connect(g);
      for (const o of [blatt, ober, q, pfeif]) o.start();
      this.ton = { g, blatt, ober, q, pfeif, tief, k };
    } catch { this.ton = null; }
  }
  tonStellen(v, l) {
    const t = this.ton; if (!t || !v) return;
    const d = Math.hypot(l.x - v.x, l.y - (v.y ?? l.y), l.z - v.z), laut = 0.42 * Math.max(0, 1 - d / 2600) ** 1.6 * (0.35 + 0.65 * l.prop), k = t.k.currentTime;
    t.g.gain.setTargetAtTime(laut, k, 0.25);
    t.blatt.frequency.setTargetAtTime(78 + 34 * l.prop, k, 0.5); t.ober.frequency.setTargetAtTime(2 * (78 + 34 * l.prop) + 2, k, 0.5);
    t.tief.frequency.setTargetAtTime(500 + 900 * Math.max(0, 1 - d / 1500), k, 0.3);   // ferne Maschine dumpfer
  }
  tonAus() { const t = this.ton; if (!t) return; try { t.g.gain.setTargetAtTime(0, t.k.currentTime, 0.4); setTimeout(() => { try { for (const o of [t.blatt, t.ober, t.q, t.pfeif]) o.stop(); } catch { /* egal */ } }, 1500); } catch { /* egal */ } this.ton = null; }
}
