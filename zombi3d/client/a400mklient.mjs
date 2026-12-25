// 19.12. A400M der Luftwaffe (server/transportflug.mjs, gemeinsam/transportflug.mjs): Lage aus der Uhr des Servers (flugLage), Modell nur solange er
// unterwegs ist, Heckklappe und Rampe, vier Propeller, Turboprop-Lärm (WebAudio, keine Datei), Täuschkörper und Luftdetonation bei Fliegerfäusten,
// Rauchfahne nach einem Treffer, Nachschubpaletten hinter der Rampe (bleiben bis zum Neustart der Welt).
// Modell: „Airbus A400M Atlas – ZM403“ von mgg8 (CC0), mit tools/a400m_bauen.mjs auf Luftwaffe umgebaut (CREDITS.md).
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { Partikel } from './effekte.mjs';
import { A400, LANDEBAHN, zeitplan, flugLage, palettenOrte, mass, laderaumHoehe, LADERAUM, versetzt } from '../gemeinsam/transportflug.mjs';
import { blickVektor } from '../gemeinsam/drohne.mjs';

const TRIEBWERK = [[-12.73, 4.4, 9.17], [-6.83, 4.73, 10.87], [6.83, 4.73, 10.87], [12.73, 4.39, 9.17]];   // Propellernaben im Modell (tools/a400m_bauen.mjs)
// 24.12. Einflug (Kertsch): Kamera außen um die Maschine (Abstand m, Höhe des Blickpunkts, mindestens so viel m über dem Boden), nach dem Halt im Laderaum an der linken Wand vorn
// (Modellkoordinaten, Augenhöhe über dem Laderaumboden); blick: Anfangsblick außen (rad zur Flugrichtung, Neigung) bzw. innen zur Rampe
const EINFLUG = { abstand: 46, hoch: 4, boden: 2.5, blick: [0.62, 0.16], innen: [1.15, 3.3, 10.4], innenPitch: 0.05 };
const A4_KANTE = LADERAUM.kante;
const TREFFER_TW = 2;   // Fliegerfaust-Treffer: inneres rechtes Triebwerk (wie server/transportflug.mjs)

let UNSICHTBAR = null;
// 24.12. Laderaum des A400M (4 m breit, 3,8 m hoch) für den Einflug: graue Verkleidung mit Spanten und Zurrpunkten, Boden mit Rollbahnen, Lichtbänder an der Decke, vorn Sitze
// an beiden Wänden (dahinter steht das Fahrzeug), Stirnwand mit Tür zum Cockpit. Modellkoordinaten: Nase +z, Boden bei LADERAUM.boden; wenige Flächen und ein InstancedMesh
function laderaumBauen() {
  const g = new THREE.Group(); g.name = 'a4_innen';
  const R = { b: 2.12, y0: 1.47, y1: 5.2, z0: -7.9, z1: 12.4 }, L = R.z1 - R.z0, zm = (R.z0 + R.z1) / 2, H = R.y1 - R.y0;
  const bild = (w, h, malen, wdh) => { const c = document.createElement('canvas'); c.width = w; c.height = h; malen(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...wdh); t.anisotropy = 4; return t; };
  const wand = bild(256, 512, (c, w, h) => {
    c.fillStyle = '#8d9491'; c.fillRect(0, 0, w, h); c.fillStyle = '#7c8380'; c.fillRect(30, 40, w - 44, 200); c.fillRect(30, 262, w - 44, 120);   // Dämmfelder
    c.strokeStyle = '#69706d'; c.lineWidth = 2; for (let y = 60; y < 240; y += 30) { c.beginPath(); c.moveTo(30, y); c.lineTo(w - 14, y); c.stroke(); }
    c.fillStyle = '#a4aaa7'; c.fillRect(0, 0, 20, h); c.fillStyle = '#5f6563'; c.fillRect(20, 0, 4, h);   // Spant
    c.fillStyle = '#6b716f'; c.fillRect(0, 392, w, 8); c.fillStyle = '#4a4f4d'; c.fillRect(24, 410, w - 24, 102);   // Scheuerleiste, Schutzblech unten
    c.fillStyle = '#d9b22a'; c.fillRect(0, 400, w, 6); c.fillStyle = '#2e3230'; for (const x of [70, 190]) { c.beginPath(); c.arc(x, 460, 9, 0, 7); c.fill(); }   // Zurrpunkte
    c.fillStyle = '#3c4140'; for (const [x, y] of [[8, 20], [8, 130], [8, 250], [8, 370]]) c.fillRect(x, y, 5, 5);
  }, [L / 1.2, 1]);
  const boden = bild(256, 128, (c, w, h) => {
    c.fillStyle = '#4c514f'; c.fillRect(0, 0, w, h); c.fillStyle = '#565c59'; for (let y = 0; y < h; y += 16) c.fillRect(0, y, w, 7);
    for (const x of [44, 100, 150, 206]) { c.fillStyle = '#2b2f2d'; c.fillRect(x, 0, 9, h); c.fillStyle = '#8b918e'; for (let y = 6; y < h; y += 32) c.fillRect(x + 1, y, 7, 14); }   // Rollbahnen
    c.fillStyle = '#d9b22a'; c.fillRect(8, 0, 4, h); c.fillRect(w - 12, 0, 4, h);
  }, [1, 12.4 / 1.6]);
  const decke = bild(128, 128, (c, w, h) => { c.fillStyle = '#7f8683'; c.fillRect(0, 0, w, h); c.fillStyle = '#9ba19e'; c.fillRect(0, 0, w, 10); c.fillStyle = '#5c6260'; c.fillRect(30, 0, 5, h); c.fillRect(93, 0, 5, h); }, [1, L / 1.2]);
  const mat = map => new THREE.MeshStandardMaterial({ map, roughness: 0.85, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.34 });
  const fl = (b, h, m, x, y, z, rx, ry) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(b, h), m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); g.add(o); return o; };
  const wm = mat(wand); fl(L, H, wm, -R.b, R.y0 + H / 2, zm, 0, Math.PI / 2); fl(L, H, wm, R.b, R.y0 + H / 2, zm, 0, -Math.PI / 2);
  fl(R.b * 2, R.z1 - A4_KANTE, mat(boden), 0, R.y0, (R.z1 + A4_KANTE) / 2, -Math.PI / 2, 0);
  fl(R.b * 2, L - 3.2, mat(decke), 0, R.y1, zm + 1.6, Math.PI / 2, 0);
  const stirn = mat(wand.clone()); stirn.map.repeat.set(R.b * 2 / 1.2, 1); stirn.map.needsUpdate = true; fl(R.b * 2, H, stirn, 0, R.y0 + H / 2, R.z1, 0, Math.PI);
  const teile = [], q = (x, y, z, sx, sy, sz, farbe, hell = 1) => teile.push([x, y, z, sx, sy, sz, farbe, hell]), ROHR = 0x3b3f3e, STOFF = 0x7a2c22, DUNKEL = 0x252928;
  for (const x of [-1.25, 1.25]) for (let z = R.z0 + 4; z < R.z1 - 0.6; z += 1.8) q(x, R.y1 - 0.05, z, 0.16, 0.06, 1.1, 0xf4f1e2, 3.2);   // Lichtbänder
  for (const s of [-1, 1]) {
    q(s * (R.b - 0.1), R.y1 - 0.35, zm + 1.6, 0.12, 0.12, L - 3.4, 0x9aa09d); q(s * (R.b - 0.24), R.y1 - 0.42, zm + 1.6, 0.07, 0.07, L - 3.4, 0xb9862c);   // Leitungen
    for (let z = 8.9; z < R.z1 - 0.2; z += 0.56) {   // Klappsitze aus rotem Gurtstoff
      if (s > 0 && Math.abs(z - EINFLUG.innen[2]) < 0.4) continue;
      q(s * (R.b - 0.28), R.y0 + 0.46, z, 0.46, 0.05, 0.48, STOFF); q(s * (R.b - 0.08), R.y0 + 0.95, z, 0.05, 0.85, 0.46, STOFF); q(s * (R.b - 0.5), R.y0 + 0.23, z, 0.04, 0.46, 0.04, ROHR); q(s * (R.b - 0.13), R.y0 + 1.0, z - 0.1, 0.03, 0.6, 0.05, DUNKEL); q(s * (R.b - 0.13), R.y0 + 1.0, z + 0.1, 0.03, 0.6, 0.05, DUNKEL);
    }
    for (let z = -1; z < 8; z += 2.4) { q(s * (R.b - 0.05), R.y0 + 2.1, z, 0.1, 0.5, 0.36, 0x9c2b22); q(s * (R.b - 0.06), R.y0 + 1.5, z + 0.9, 0.08, 0.3, 0.5, 0xe4e1d2, 1.2); }   // Feuerlöscher, Hinweistafeln
  }
  q(-0.9, R.y0 + 1.0, R.z1 - 0.04, 0.9, 2.0, 0.05, 0x5b615f); q(-0.55, R.y0 + 1.0, R.z1 - 0.08, 0.05, 0.16, 0.05, 0xc9a227);   // Tür zum Cockpit
  q(0, R.y1 - 0.12, A4_KANTE - 0.6, 0.18, 0.12, 0.12, 0x35ff6a, 3);   // grüne Lampe über der Rampe
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.8, emissive: 0x202322 }), teile.length), o = new THREE.Object3D(), c = new THREE.Color();
  teile.forEach(([x, y, z, sx, sy, sz, f, hell], i) => { o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHex(f).multiplyScalar(hell)); }); im.frustumCulled = false; g.add(im);
  return g;
}

export class A400mKlient {
  // sfx: Mündungsblitz für die Luftdetonation; ton(): Tonsystem (Listener); gelaende.terrainAn(x, z)
  constructor({ netz, scene, gelaende, ton, sfx, steuerung = null, kollision = null }) {
    Object.assign(this, { netz, scene, gelaende, tonQuelle: ton, sfx, steuerung, kollision }); this.durch = null; this.versatz = 0; this.insassen = []; this.innen = null;
    gelaende.laderaum = (x, z) => { const l = this.stand; return l ? laderaumHoehe(l, x, z) : 0; };   // Fahrzeuge im Laderaum und auf der Rampe (gemeinsam/fahren.mjs lageAufGelaende)
    this.t = null; this.bahn = null; this.modell = null; this.laedt = null; this.rauch = false; this.fk = []; this.Z = zeitplan();
    this.boden = (x, z) => this.gelaende.terrainAn(x, z);
    this.taeusch = new Partikel(scene, 220, 0xffe2a0, 1.1, true, 0.6);   // Täuschkörper: helle Glut, fällt
    this.qualm = new Partikel(scene, 260, 0x34302c, 3.2, false, 0.08);   // Rauch: Triebwerkstreffer und Spur der Täuschkörper
    this.qualmT = 0; this.paletten = null; this.palettenQ = new Set(); this.rumpfLage = null;
    netz.ereignis.a4 = m => this.meldung(m);
  }
  get lage() { return this.t != null && this.bahn ? flugLage(this.t, this.bahn, this.boden, mass(this.bahn), this.durch) : null; }

  // steht am Boden (nur dann tragen Laderaum und Rampe Fahrzeuge); einmal je Bild gerechnet
  get stand() { return this.t != null && this.t >= this.Z.oeffnen && this.t < this.Z.wenden ? this.haltLage ??= flugLage(this.Z.oeffnen, this.bahn, this.boden) : null; }
  get drin() { return this.t != null && this.insassen.includes(this.netz.id); }
  // Kamera beim Einflug: außen um die Maschine schwenkbar, nach dem Halt innen mit Blick zur Rampe
  kamera(cam) {
    const l = this.drin ? this.lage : null, st = this.steuerung; if (!l || !st) { if (this.innen) this.innenZeigen(false); this.innen = null; return false; }
    const innen = this.t >= this.Z.oeffnen;
    if (this.innen !== innen) { this.innen = innen; const b = innen ? l.w : l.w + Math.PI + EINFLUG.blick[0]; st.yaw = b; st.pitch = innen ? EINFLUG.innenPitch : EINFLUG.blick[1]; }   // yaw: Blick nach (−sin, −cos), also yaw = w → nach hinten
    const [bx, by, bz] = blickVektor(st.yaw, st.pitch);
    this.innenZeigen(innen);
    if (innen) { const p = this.welt(l, EINFLUG.innen); cam.position.set(p.x, p.y, p.z); cam.lookAt(p.x + bx, p.y + by, p.z + bz); return true; }
    const y = l.y + EINFLUG.hoch, d = EINFLUG.abstand, kx = l.x - bx * d, kz = l.z - bz * d;
    cam.position.set(kx, Math.max(y - by * d, this.boden(kx, kz) + EINFLUG.boden), kz); cam.lookAt(l.x, y, l.z); return true;
  }
  // Innen: Außenhaut, Fahrwerk und Tragflächen unsichtbar (werfen weiter Schatten), dafür der ausgebaute Laderaum; Rampe, Klappe und Innenhaut des Modells bleiben
  innenZeigen(an) {
    const m = this.modell; if (!m || m.userData.innen === an) return; m.userData.innen = an;
    const weg = UNSICHTBAR ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    if (an && !this.raum) { this.raum = laderaumBauen(); m.add(this.raum); } if (this.raum) this.raum.visible = an;
    m.traverse(o => { if (!o.isMesh) return; for (let q = o; q && q !== m; q = q.parent) if (/^(rampe|heckklappe|laderaum|a4_innen)/.test(q.name)) return; if (an) { o.userData.mat = o.material; o.material = weg; } else if (o.userData.mat) { o.material = o.userData.mat; o.userData.mat = null; } });
  }
  angebot() { return this.drin ? { hinweis: this.t < this.Z.oeffnen ? 'E: Überspringen (gleich am Safehouse anfangen)' : null, tun: () => { if (this.t < this.Z.oeffnen) this.netz.senden2('a4raus'); } } : null; }

  meldung(m) {
    const art = m?.[0];
    if (art === 'an') { this.insassen = m[1] ?? []; return; }
    if (art === 't') {
      const t = m[1] / 10, L = versetzt(LANDEBAHN[m[2]] ?? Object.values(LANDEBAHN)[0], m[3] ?? 0); this.versatz = m[3] ?? 0; this.durch = m[4] >= 0 ? m[4] / 10 : null; if (this.bahn !== L) { this.bahn = L; this.Z = zeitplan(mass(L)); this.haltLage = null; }
      if (this.t == null || Math.abs(this.t - t) > 1.5 || t < this.t - 0.2) { if (this.t == null || t < this.t - 5) this.rauch = false; this.t = t; } else this.t += (t - this.t) * 0.3;
      if (!this.modell && !this.laedt) this.laden(); this.tonAn();
    } else if (art === 'weg') this.weg();
    else if (art === 'neu') { this.weg(); this.palettenWeg(); }
    else if (art === 'fk') this.fliegerfaust(m);
    else if (art === 'pal') for (const q of m[2]?.length ? m[2] : [0]) { const L = versetzt(LANDEBAHN[m[1]], q); if (L && !this.palettenQ.has(q)) this.palettenBauen(flugLage(zeitplan(mass(L)).oeffnen, L, this.boden), L, q); }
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
    this.t = null; this.durch = null; this.haltLage = null; this.rumpfSetzen(null); this.insassen = []; this.fk.length = 0; this.tonAus();
    if (this.modell) { this.innenZeigen(false); this.raum = null; this.modell.removeFromParent(); this.modell.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const mt of [o.material].flat()) { for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) mt[k]?.dispose(); mt.dispose(); } } }); this.modell = null; }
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
    this.rumpfSetzen(this.t >= this.Z.oeffnen + 0.6 ? this.stand : null);
    if (this.t >= this.Z.entladen + mass(this.bahn).palettenS && this.durch == null && !this.palettenQ.has(this.versatz)) this.palettenBauen(flugLage(this.Z.oeffnen, this.bahn, this.boden), this.bahn, this.versatz);   // Halteplatz, Nase in Landerichtung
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
  palettenBauen(l, L = this.bahn, q = 0) {   // je Spur der Bahn einmal
    this.palettenQ.add(q); const g = new THREE.Group(); g.name = 'a400m_paletten';
    const holz = new THREE.MeshStandardMaterial({ color: 0x8a6a45, roughness: 0.95 }), kiste = new THREE.MeshStandardMaterial({ color: 0x4d5434, roughness: 0.9 }), gurt = new THREE.MeshStandardMaterial({ color: 0x1d1f1a, roughness: 0.8 });
    const box = (w, h, d, mt, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mt); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
    for (const q of palettenOrte(l, A400.paletten, L)) {
      const p = new THREE.Group(), y = this.boden(q.x, q.z);
      p.add(box(2.2, 0.14, 2.7, holz, 0, 0.07, 0), box(2.0, 1.1, 2.5, kiste, 0, 0.69, 0));
      for (const z of [-0.7, 0.7]) p.add(box(2.04, 1.12, 0.06, gurt, 0, 0.7, z)); p.add(box(0.06, 1.12, 2.54, gurt, 0, 0.7, 0));
      p.position.set(q.x, y, q.z); p.rotation.y = q.w; g.add(p);
    }
    (this.paletten ??= []).push(g); this.scene.add(g);
  }
  palettenWeg() { this.palettenQ.clear(); for (const g of this.paletten ?? []) { g.removeFromParent(); g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); } this.paletten = null; }
  // 25.12. Rumpf der stehenden Maschine sperrt Weg, Blick und Kugel (wie server/transportflug.mjs rumpf); das geladene Fahrzeug fährt der Server
  rumpfSetzen(l) { if (this.rumpfLage === l) return; this.rumpfLage = l; this.kollision?.setzeFlugzeug?.(l ? { x: l.x, z: l.z, w: l.w, y: l.y, ohne: -1 } : null); }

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
