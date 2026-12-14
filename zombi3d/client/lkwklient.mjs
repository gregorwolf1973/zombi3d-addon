// 13.12. Transport-Lkw zum Einbruch (server/lkwtransport.mjs, gemeinsam/lkwtransport.mjs): Gregor „Abwechslung! Mal ein NH90, mal ein LKW“, „hinten auf der Pritsche“.
// Das Fahrzeug selbst zeichnet die Fahrzeugdarstellung (client/fahrklient.mjs, Unimog aus dem Vorrat in NATO-Tarnung). Hier: Laderaum unter der Plane (nur für die
// Aufgesessenen), Sitz hinten auf der Bank mit Blick aus dem offenen Heck (Maus frei wie im NH90), Rütteln, E-Angebot an der Ladefläche, Anzeige „Abfahrt in …“.
import * as THREE from 'three';
import { LKW, LKW_PHASEN, heckPunkt } from '../gemeinsam/lkwtransport.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { blickVektor } from '../gemeinsam/drohne.mjs';

// Ladefläche im Fahrzeug (m, Längsachse z, Bug bei +z, Boden bei y0): halbe Breite, vorn/hinten, Planenhöhe; Auge auf der linken Bank (+x) nahe am Heck
// (Vorgabe; beim Aufsitzen aus dem Kofferaufbau des Modells gemessen, der dann für die Aufgesessenen ausgeblendet wird – sie sehen den Laderaum unter der Plane)
const BETT0 = { b: 1.05, z0: -2.65, z1: 0.75, y0: 1.3, y1: 3.0, bank: 0.45 }, AUFBAU = 'Box006_Container_0';
// 13.12. Gregor: „Ladefläche etwas kleiner in der Breite“ – je Seite so viel schmaler als der Kofferaufbau
const LKW_SCHMALER = 0.15;
const auge = B => ({ x: B.b - 0.33, y: B.y0 + B.bank + 0.78, z: B.z0 + 0.95 });

export class LkwKlient {
  constructor({ netz, steuerung, scene, hud, fahrK }) {
    Object.assign(this, { netz, steuerung, scene, hud, fahrK });
    this.t = null; this.raum = null; this.zeit = 0; this.ruck = { t: 9, a: 0, s: 1, wann: 2 };
    const e = this.el = document.createElement('div'); e.id = 'lkw-hud'; e.hidden = true; document.body.append(e);
    netz.ereignis.lkw = m => this.meldung(m);
  }
  get drin() { return !!this.t?.insassen.includes(this.netz.id); }
  get f() { return this.t ? this.fahrK.liste?.find(q => q.k === this.t.k) ?? null : null; }
  get o() { return this.t ? this.fahrK.dar?.objekt(this.t.k) ?? null : null; }

  meldung(m) {
    if (!m?.[0]) { this.weg(); return; }
    const [ph, k, uhr, insassen, pkt, abhol] = m, warDrin = this.drin;
    this.t = { phase: LKW_PHASEN[ph], k, uhr, insassen, pkt, abhol: !!abhol };   // abhol: Abholung vom Abholpunkt zurück zum Safehouse
    if (this.drin && !warDrin) { this.merkPitch = this.steuerung.pitch; const f = this.f; if (f) { this.steuerung.yaw = f.w; this.steuerung.pitch = 0.08; } }   // Blick nach hinten hinaus (Steuerung: yaw = Fahrtrichtung + π heißt nach vorn, gemeinsam/drohne.mjs blickVektor)
    if (!this.drin && warDrin) this.steuerung.pitch = this.merkPitch ?? this.steuerung.pitch;
  }
  weg() {
    if (this.drin) this.steuerung.pitch = this.merkPitch ?? this.steuerung.pitch;
    this.t = null; this.el.hidden = true; if (this.aufbau) this.aufbau.visible = true; this.aufbau = null;
    for (const n of this.verdeckt ?? []) n.visible = true; this.verdeckt = null;
    if (this.raum) { this.raum.removeFromParent(); this.raum.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material)) { m.map?.dispose(); m.dispose(); } } }); this.raum = null; }
  }

  // Maße des Kofferaufbaus im Fahrzeugsystem (o.g)
  bettMessen(o) {
    const n = o.klon?.getObjectByName(AUFBAU); if (!n) return { ...BETT0 };
    o.g.updateMatrixWorld(true); const k = new THREE.Box3().setFromObject(n).applyMatrix4(o.g.matrixWorld.clone().invert());
    return { b: (k.max.x - k.min.x) / 2 - 0.04 - LKW_SCHMALER, z0: k.min.z + 0.03, z1: k.max.z - 0.05, y0: k.min.y + 0.06, y1: k.max.y - 0.04, bank: 0.45, mx: (k.max.x + k.min.x) / 2 };
  }
  // Teile des Fahrzeugmodells (Kabine, Sitze, Lenkrad …), die in den Laderaum ragen: drinnen ausgeblendet; Räder und Fahrgestell unter dem Boden bleiben
  verdecktSuchen(o) {
    const B = this.bett, aus = [], inv = o.g.matrixWorld.clone().invert(), k = new THREE.Box3(), mx = B.mx ?? 0;
    o.klon?.traverse(n => {
      if (!n.isMesh || n.name === AUFBAU) return;
      k.setFromObject(n).applyMatrix4(inv);
      const rein = k.max.y > B.y0 + 0.15 && k.min.y < B.y1 && k.max.z > B.z0 && k.min.z < B.z1 + 0.6 && k.max.x > mx - B.b - LKW_SCHMALER && k.min.x < mx + B.b + LKW_SCHMALER;
      if (rein) aus.push(n);
    });
    return aus;
  }
  // Plane, Spriegel, Bänke, Holzboden, Bordwand hinten – innen sichtbar; hängt am Fahrzeugobjekt (bewegt sich mit)
  raumBauen(B) {
    const g = new THREE.Group(), L = B.z1 - B.z0, zm = (B.z0 + B.z1) / 2, H = B.y1 - B.y0; g.position.x = B.mx ?? 0;
    const bild = (w, h, malen, wdh = [1, 1]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; malen(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...wdh); return t; };
    const plane = bild(128, 128, (c, w, h) => { c.fillStyle = '#7d875a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '30,34,20' : '110,118,84'},0.18)`; c.fillRect(Math.random() * w, Math.random() * h, 2, 2); } c.fillStyle = 'rgba(25,28,16,0.35)'; c.fillRect(0, 0, w, 3); }, [L / 1.2, 1]);
    const holz = bild(128, 128, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = ['#6b5236', '#5e472d', '#735a3c'][i % 3]; c.fillRect(i * 16, 0, 16, h); c.fillStyle = '#3b2c1b'; c.fillRect(i * 16, 0, 1, h); } }, [1, L / 1.5]);
    const mat = new THREE.MeshStandardMaterial({ map: plane, roughness: 0.95, side: THREE.BackSide, emissive: 0x2c311f });
    const kasten = new THREE.Mesh(new THREE.BoxGeometry(B.b * 2, H, L), mat); kasten.position.set(0, B.y0 + H / 2, zm);
    const idx = [...kasten.geometry.index.array]; kasten.geometry.setIndex([...idx.slice(0, 18), ...idx.slice(24, 30)]); kasten.geometry.clearGroups();   // Boden (−y) und Heck (−z) weg: eigener Holzboden, hinten offen
    g.add(kasten);
    const boden = new THREE.Mesh(new THREE.PlaneGeometry(B.b * 2, L), new THREE.MeshStandardMaterial({ map: holz, roughness: 0.9, emissive: 0x15110b })); boden.rotation.x = -Math.PI / 2; boden.position.set(0, B.y0 + 0.01, zm); g.add(boden);
    const teile = [], q = (x, y, z, sx, sy, sz, farbe) => teile.push({ x, y, z, sx, sy, sz, farbe });
    for (const s of [1, -1]) {
      q(s * (B.b - 0.22), B.y0 + B.bank, zm + 0.1, 0.36, 0.05, L - 0.5, 0x4a3a26);   // Bank (Holz)
      for (let z = B.z0 + 0.4; z < B.z1 - 0.2; z += 0.8) q(s * (B.b - 0.22), B.y0 + B.bank / 2, z, 0.04, B.bank, 0.04, 0x2b2e25);   // Bankstützen
      q(s * (B.b - 0.03), B.y0 + 0.95, zm, 0.03, 0.06, L, 0x3a3f2a);   // Lehnenlatte
    }
    for (let z = B.z0 + 0.05; z <= B.z1; z += (L - 0.1) / 3) { q(0, B.y1 - 0.03, z, B.b * 2, 0.04, 0.05, 0x2d3122); for (const s of [1, -1]) q(s * (B.b - 0.02), B.y0 + H / 2 + 0.2, z, 0.04, H - 0.4, 0.05, 0x2d3122); }   // Spriegel
    q(0, B.y0 + 0.25, B.z0 + 0.02, B.b * 2, 0.5, 0.06, 0x4c5636);   // Bordwand hinten (unten)
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, emissive: 0x111209 }), teile.length), o = new THREE.Object3D(), c = new THREE.Color();
    teile.forEach((t, i) => { o.position.set(t.x, t.y, t.z); o.scale.set(t.sx, t.sy, t.sz); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHex(t.farbe)); });
    g.add(im); g.name = 'lkw-laderaum'; return g;
  }

  // jedes Bild: Laderaum an das Fahrzeug hängen (nur drinnen sichtbar), Rütteln, Anzeige
  aktualisieren(dt, v) {
    const t = this.t; if (!t) return;
    const o = this.o;
    if (this.drin && o && !this.raum) { this.bett = this.bettMessen(o); this.raum = this.raumBauen(this.bett); o.g.add(this.raum); this.aufbau = o.klon?.getObjectByName(AUFBAU) ?? null; }
    if (this.raum) this.raum.visible = this.drin;
    if (this.aufbau) this.aufbau.visible = !this.drin;   // drinnen: Koffer weg, man sitzt unter der Plane
    if (this.raum && !this.verdeckt) this.verdeckt = this.verdecktSuchen(o);   // 13.12. Gregor: „Fahrerkabine ausblenden“ – alles, was in den Laderaum ragt
    if (this.verdeckt) for (const n of this.verdeckt) n.visible = !this.drin;
    this.zeit += dt; const R = this.ruck, f = this.f, tempo = Math.abs(f?.v ?? 0);
    if (this.drin && f) { if (this.wAlt != null) this.steuerung.yaw += Math.atan2(Math.sin(f.w - this.wAlt), Math.cos(f.w - this.wAlt)); this.wAlt = f.w; } else this.wAlt = null;   // der Blick dreht mit dem Lkw
    if ((R.wann -= dt) <= 0) { R.wann = 1.5 + Math.random() * 5 / (0.3 + tempo / LKW.tempo); R.t = 0; R.a = (0.02 + Math.random() * 0.05) * Math.min(1, 0.2 + tempo / 8); R.s = Math.random() < 0.5 ? -1 : 1; }   // Schlagloch, Bordstein
    R.t += dt;
    this.anzeige(v);
  }
  welt(x, y, z) { const o = this.o; if (!o) return null; o.g.updateMatrixWorld(); const p = (this._v ??= new THREE.Vector3()).set(x, y, z); o.g.localToWorld(p); return p; }
  // Kamera der Aufgesessenen: Bank hinten links, Blick mit der Maus; Motorzittern, Schaukeln mit dem Tempo, ab und zu ein Ruck
  kamera(cam) {
    if (!this.drin) return false;
    const A = auge(this.bett ?? BETT0), p = this.welt(A.x + (this.bett?.mx ?? 0), A.y, A.z); if (!p) return false;
    const st = this.steuerung, [bx, by, bz] = blickVektor(st.yaw, st.pitch), R = this.ruck, tempo = Math.min(1, Math.abs(this.f?.v ?? 0) / LKW.tempo), z = this.zeit;
    const ruck = R.a * Math.exp(-R.t * 6) * Math.sin(R.t * 26), y = Math.sin(z * 2 * Math.PI * 9) * 0.003 + (Math.sin(z * 1.7) * 0.6 + Math.sin(z * 3.1 + 1) * 0.4) * 0.025 * tempo + ruck;
    cam.position.set(p.x, p.y + y, p.z); cam.lookAt(p.x + bx, p.y + y + by, p.z + bz);
    cam.rotateZ((Math.sin(z * 1.3) * 0.012 + Math.sin(z * 2.3 + 2) * 0.006) * tempo + ruck * 0.4 * R.s);
    return true;
  }
  // E-Angebot: an der Ladefläche aufsitzen (warten), an Bord beim Warten absitzen
  angebot(v) {
    const t = this.t; if (!t) return null;
    const tun = () => this.netz.senden2('lkw');
    if (this.drin) return t.phase === 'warten' ? { hinweis: 'E: Absitzen', tun } : { hinweis: null, tun: () => {} };
    const f = this.f; if (!f || (t.phase !== 'warten' && t.phase !== 'anfahrt') || v.ebene) return null;
    const h = heckPunkt(f, FAHRZEUGE[f.art]?.l ?? 5.5, 0.6);
    if (Math.hypot(v.x - h.x, v.z - h.z) > LKW.reich) return null;
    return t.phase === 'warten' ? { hinweis: 'E: Hinten auf den Lkw aufsitzen', tun } : { hinweis: 'Der Lkw hält gleich', tun: () => {} };
  }
  anzeige(v) {
    const t = this.t, f = this.f, an = t.insassen.length, nah = f && Math.hypot(v.x - f.x, v.z - f.z) < 150;
    let s = '';
    const wo = t.abhol ? `am Abholpunkt ${t.pkt}` : 'vor dem Haupteingang';
    if (this.drin) s = t.phase === 'warten' ? `🚚 Lkw · aufgesessen: ${an} · ${t.uhr >= 0 ? `Abfahrt in ${t.uhr} s oder wenn alle drauf sind` : 'warten'}` : t.phase === 'absitzen' ? '🚚 Angekommen – absitzen!' : `🚚 Lkw → ${t.abhol ? 'Safehouse' : t.pkt}`;
    else if (t.phase === 'anfahrt' && (nah || t.abhol)) s = t.abhol ? `🚚 Transport-Lkw kommt zum Abholpunkt ${t.pkt}` : '🚚 Transport-Lkw kommt zum Haupteingang des Safehouse';
    else if (t.phase === 'warten') s = `🚚 Lkw wartet ${wo}${an ? ` · aufgesessen: ${an}` : ''}${t.uhr >= 0 ? ` · Abfahrt in ${t.uhr} s` : ''} – hinten aufsitzen (E)`;
    this.el.hidden = !s; if (s && this.el.textContent !== s) this.el.textContent = s;
  }
}
