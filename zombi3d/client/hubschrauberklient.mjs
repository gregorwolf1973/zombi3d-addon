// 13.12. NH90 (server/hubschrauber.mjs, gemeinsam/hubschrauber.mjs): Modell nur, solange er unterwegs ist (geladen beim ersten 'heli', freigegeben danach),
// Steigleiter am Safehouse, Laderaum mit offener Tür (das Modell hat keinen), Sicht der Insassen von der Tür (Blick frei mit der Maus wie bei der Drohne),
// Seil beim Abseilen, Rotorlärm, Anzeige „Abflug in … · an Bord“. Modell: „NH90 Low Poly“ von Waroxed, CC BY 4.0 (CREDITS.md).
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { HELI, PHASEN, GERUEST, safeLage } from '../gemeinsam/hubschrauber.mjs';
import { DACH_EB } from '../gemeinsam/safedach.mjs';
import { blickVektor } from '../gemeinsam/drohne.mjs';
import { Figur, figurLaden } from './figur.mjs';
import { sitzPose } from './soldatpose.mjs';

// Laderaum im Modell (m, Modellmaße vor dem Maßstab; Längsachse z, Bug bei +z): Mitte, halbe Breite, Höhe, Länge; Tür rechts (+x)
const RAUM = { x: -0.45, y0: 0.55, h: 1.75, b: 0.95, z0: -2.4, z1: 2.4, tuer: [-1.2, 0.9] };
const AUGE = { x: -1.0, y: 1.4, z: -0.55 };
// Doorgunner: Sitz (Modellmaße) vorn in der Türöffnung, Blick nach außen (+x); mg = Lafette, muendung = Mündung des MG3 (nach außen)
const Y_ACHSE = new THREE.Vector3(0, 1, 0), UEBERGANG_MS = 700;
// 13.12. Gregor: sitzt auf dem Boden kurz vor der Türkante, Beine baumeln hinaus; Sicherungsgurt zum Bodenring, MG hängt an einem Band von der Decke (Modellmaße, Maßstab 1,15)
const GUNNER = { sitz: [0.21, 0.68, 0.62], mg: [0.47, 1.485, 0.62], muendung: [1.45, 1.75, 0.62], ring: [-0.35, 0.56, 0.62], haken: [0.36, 2.25, 0.62], figur: 'bw_a2', name: 'Doorgunner' };

// 22.12. Gregor: „Mündungsfeuer beim Doorgunner an der falschen Stelle“ – das Modell hat eine geschlossene Bordwand: Von außen steckten Schütze und MG dahinter, das Feuer kam
// scheinbar aus dem Blech. Die Tür (RAUM.tuer) wird im Shader aus der rechten Bordwand geschnitten; alles in Modellmaßen
function tuerSchneiden(m, rumpf) {
  m.updateMatrixWorld(true); const inModell = { value: m.matrixWorld.clone().invert().multiply(rumpf.matrixWorld) }, mat = rumpf.material;
  mat.side = THREE.DoubleSide; const [t0, t1] = RAUM.tuer, f = v => v.toFixed(3);
  mat.onBeforeCompile = sh => {
    sh.uniforms.uInModell = inModell;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uInModell; varying vec3 vModell;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvModell = (uInModell * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vModell;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (vModell.x > 0.2 && vModell.y > ${f(RAUM.y0 - 0.02)} && vModell.y < ${f(RAUM.y0 + 1.45)} && vModell.z > ${f(t0)} && vModell.z < ${f(t1)}) discard;`);
  };
  mat.customProgramCacheKey = () => 'nh90tuer'; mat.needsUpdate = true;
}

export class HeliKlient {
  // waffenModelle: für das MG3 des Doorgunners; schuss(m): Schussdarstellung wie bei den Bordwaffen (client/fahrklient.mjs schussEreignis)
  constructor({ netz, steuerung, scene, gelaende, hud, ton, daten, waffenModelle = null, schuss = null }) {
    Object.assign(this, { netz, steuerung, scene, gelaende, hud, tonQuelle: ton, waffenModelle, schussZeigen: schuss });
    this.gunner = null; this.gZiel = null; this.gZielT = 0; this.wack = { t: 0, ruck: 0, ruckT: 9, ruckA: 0, roll: 0 };
    this.h = null; this.p = null; this.modell = null; this.laedt = null; this.seile = new Map(); this.rotor = 0;
    this.lage = safeLage(daten?.hausInfo, daten?.hausStart); if (this.lage) this.geruestBauen();
    const e = this.el = document.createElement('div'); e.id = 'heli-hud'; e.hidden = true; document.body.append(e);
    netz.ereignis.heli = m => this.meldung(m);
    netz.ereignis.hs = m => this.gunnerSchuss(m);
  }
  get anBord() { return !!this.h?.insassen.includes(this.netz.id); }
  // 24.12. beim Ein- und Aussteigen kommen die Meldung 'heli' und der neue Ort der Figur nicht im selben Bild an: solange sie noch bzw. schon genau in der Maschine steht, gilt der
  // Sitz weiter – sonst stand die Kamera kurz im Haus unter dem Landeplatz
  get drin() {
    if (this.anBord) return true;
    const v = this.netz.vor; return !!this.h && !!v && performance.now() < (this.haltBis ?? 0) && (v.ebene ?? 0) === 0 && Math.hypot(v.x - this.h.x, v.z - this.h.z) < 1;
  }
  get seil() { return this.h?.seile.find(([s]) => s === this.netz.id)?.[1] ?? null; }

  meldung(m) {
    if (!m?.[0]) { this.weg(); return; }
    const [ph, x, y, z, w, v, uhr, insassen, seile, pkt, abhol] = m, neu = { phase: PHASEN[ph], x: x / 100, y: y / 100, z: z / 100, w: w / 1000, v: v / 100, uhr, insassen, seile, pkt, abhol: abhol === 1, t: performance.now() / 1000 };   // abhol: 13.12. Abholung am Abholpunkt
    if (!this.h) this.p = { x: neu.x, y: neu.y, z: neu.z, w: neu.w };
    const warDrin = this.drin, warAnBord = this.anBord; this.h = neu; if (warAnBord && !this.anBord) this.haltBis = performance.now() + UEBERGANG_MS;
    const L = this.lage; this.gelaende.dach?.setzeHeli(L && Math.hypot(neu.x - L.dach.x, neu.z - L.dach.z) < 1 && Math.abs(neu.y - L.dach.y) < 0.6 ? neu : null);   // 14.12. Rumpf sperrt auf dem Dach (gemeinsam/safedach.mjs)
    if (this.drin && !warDrin) this.merkPitch = this.steuerung.pitch;
    if (!this.modell && !this.laedt) this.laden();
    this.tonAn();
  }
  laden() {
    this.laedt = new GLTFLoader().loadAsync('modelle/fahrzeuge/nh90.glb').then(g => {
      if (!this.h) return;   // schon wieder weg
      const m = g.scene; m.scale.setScalar(HELI.massstab); m.name = 'nh90';
      m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
      this.haupt = m.getObjectByName('nh90_lowpoly_main_rotor'); this.heck = m.getObjectByName('nh90_lowpoly_tail_rotor');
      // 13.12. Gregor: Teile der Außenhaut (Flecktarn) ragten innen in die Türöffnung – für Insassen unsichtbar, wirft aber weiter Schatten (eigenes Material, Rotoren bleiben)
      const rumpf = m.getObjectByName('nh90_lowpoly_fuselage'); if (rumpf?.isMesh) { rumpf.material = rumpf.material.clone(); this.huelle = rumpf.material; tuerSchneiden(m, rumpf); }
      m.add(this.raumBauen()); this.modell = m; this.scene.add(m); this.gunnerLaden();
    }).catch(e => console.warn('NH90 nicht geladen:', e.message)).finally(() => { this.laedt = null; });
  }
  // Laderaum nach Fotos der Bundeswehr-NH90-Kabine (13.12. Gregor: „NH90 von innen etwas hübscher“): hellgraue Verkleidung mit Spanten, Boden mit Rutschstreifen und
  // Sitzschienen, schwarze Truppensitze aus Gurtstoff in Rohrrahmen an beiden Wänden (rote Warnschilder), Lichtleisten mit grünen Lampen an der Decke,
  // gelb-schwarz umrandete Tür mit rotem EXIT, Anschlagseil mit gelbem Karabiner. Alles aus wenigen Quadern, Flächen und kleinen Leinwandbildern.
  raumBauen() {
    const g = new THREE.Group(), R = RAUM, L = R.z1 - R.z0, zm = (R.z0 + R.z1) / 2, xl = R.x - R.b, xr = R.x + R.b, yo = R.y0 + R.h, [t0, t1] = R.tuer, ty = R.y0 + 1.45;
    const bild = (w, h, malen, wdh = [1, 1]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; malen(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...wdh); t.anisotropy = 4; return t; };
    const wandBild = bild(256, 256, (c, w, h) => {
      c.fillStyle = '#b4b8ba'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#9da2a5'; c.fillRect(0, 0, 18, h); c.fillStyle = '#c9cdcf'; c.fillRect(18, 0, 4, h);   // Spant
      c.strokeStyle = '#8f9497'; c.lineWidth = 2; c.strokeRect(34, 20, 200, 100); c.strokeRect(34, 140, 200, 100);   // Paneele
      c.fillStyle = '#7d8285'; for (const [x, y] of [[40, 26], [228, 26], [40, 114], [228, 114], [40, 146], [228, 146], [40, 234], [228, 234]]) c.fillRect(x - 2, y - 2, 4, 4);   // Nieten
      c.fillStyle = '#6a6f72'; c.font = '11px sans-serif'; c.fillText('X7800', 180, 200);
    });
    const wandTex = (breite, hoehe = R.h) => { const t = wandBild.clone(); t.repeat.set(Math.max(1, Math.round(breite / 0.7)), hoehe / R.h); t.needsUpdate = true; return t; };
    const bodenBild = bild(128, 128, (c, w, h) => {
      for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#5a5e61' : '#8e9396'; c.fillRect(0, i * 8, w, 8); }
      c.fillStyle = '#2d3033'; c.fillRect(30, 0, 5, h); c.fillRect(93, 0, 5, h);   // Sitzschienen
    }, [1.5, L / 0.5]);
    const deckeBild = bild(128, 128, (c, w, h) => { c.fillStyle = '#c3c6c7'; c.fillRect(0, 0, w, h); c.fillStyle = '#a6aaac'; c.fillRect(0, 0, w, 6); c.fillRect(56, 0, 16, h); }, [1, L / 1.2]);
    const streifen = bild(64, 16, (c, w, h) => { c.fillStyle = '#f2c018'; c.fillRect(0, 0, w, h); c.fillStyle = '#151515'; for (let x = -16; x < w; x += 16) { c.beginPath(); c.moveTo(x, h); c.lineTo(x + 8, 0); c.lineTo(x + 16, 0); c.lineTo(x + 8, h); c.fill(); } });
    const fl = (breite, hoehe, map, farbe = 0xffffff, glanz = 0.8) => new THREE.Mesh(new THREE.PlaneGeometry(breite, hoehe), new THREE.MeshStandardMaterial({ color: farbe, map, roughness: glanz, emissive: 0x23272a, side: THREE.FrontSide }));
    const setze = (m, x, y, z, ry = 0, rx = 0) => { m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); g.add(m); return m; };
    // Hülle: Boden, Decke, Wand links (gegenüber der Tür), Bug- und Heckwand, rechts drei Teile um die Tür
    setze(fl(R.b * 2, L, bodenBild, 0xffffff, 0.6), R.x, R.y0, zm, 0, -Math.PI / 2);
    setze(fl(R.b * 2, L, deckeBild), R.x, yo, zm, 0, Math.PI / 2);
    setze(fl(L, R.h, wandTex(L)), xl, R.y0 + R.h / 2, zm, Math.PI / 2);
    setze(fl(R.b * 2, R.h, wandTex(R.b * 2)), R.x, R.y0 + R.h / 2, R.z1, Math.PI); setze(fl(R.b * 2, R.h, wandTex(R.b * 2)), R.x, R.y0 + R.h / 2, R.z0, 0);
    const rechts = (z0, z1, y0, y1) => setze(fl(z1 - z0, y1 - y0, wandTex(z1 - z0, y1 - y0)), xr, (y0 + y1) / 2, (z0 + z1) / 2, -Math.PI / 2);
    rechts(R.z0, t0, R.y0, yo); rechts(t1, R.z1, R.y0, yo); rechts(t0, t1, ty, yo);
    // Quader: Sitzrahmen, Sitzflächen, Lehnen, Lichtleisten, Türrand, Seil – ein InstancedMesh mit Farben je Teil
    const teile = [], q = (x, y, z, sx, sy, sz, farbe, rx = 0, hell = false) => teile.push({ x, y, z, sx, sy, sz, farbe, rx, hell });
    const ROHR = 0x4a4e52, STOFF = 0x2e3236, GURT = 0x3d4145;
    const sitz = (x, z, seite) => {   // seite +1: Lehne an der linken Wand, Blick nach +x; −1 umgekehrt
      const xw = x - seite * 0.02;
      for (const dz of [-0.24, 0.24]) q(xw, R.y0 + 0.9, z + dz, 0.035, 1.6, 0.035, ROHR);   // Rahmenrohre vom Boden zur Decke
      q(xw + seite * 0.06, R.y0 + 0.88, z, 0.03, 0.5, 0.38, STOFF, 0);   // Lehne (Gurtstoff)
      q(xw + seite * 0.22, R.y0 + 0.46, z, 0.36, 0.04, 0.38, STOFF);   // Sitz
      q(xw + seite * 0.42, R.y0 + 0.24, z, 0.03, 0.44, 0.03, ROHR);   // Stütze vorn
      q(xw + seite * 0.085, R.y0 + 0.92, z - 0.12, 0.012, 0.55, 0.04, GURT); q(xw + seite * 0.085, R.y0 + 0.92, z + 0.12, 0.012, 0.55, 0.04, GURT);   // Gurte
    };
    const meinSitz = z => Math.abs(z - AUGE.z) < 0.25;   // dort sitzt man selbst
    for (let z = R.z0 + 0.35; z <= R.z1 - 0.3; z += 0.5) if (!meinSitz(z)) sitz(xl + 0.04, z, 1);
    for (let z = R.z0 + 0.35; z <= t0 - 0.3; z += 0.5) sitz(xr - 0.04, z, -1);
    for (let z = t1 + 0.35; z <= R.z1 - 0.3; z += 0.5) sitz(xr - 0.04, z, -1);
    for (const x of [R.x - 0.35, R.x + 0.35]) { q(x, yo - 0.04, zm, 0.16, 0.04, L * 0.7, 0xd8dbdc); for (let z = R.z0 + 0.6; z < R.z1 - 0.4; z += 0.9) q(x, yo - 0.065, z, 0.1, 0.02, 0.5, 0xffffff, 0, true); q(x, yo - 0.065, R.z1 - 0.35, 0.05, 0.02, 0.05, 0x22ff66, 0, true); }   // Lichtleisten + grüne Lampen
    q(R.x + 0.1, yo - 0.12, zm, 0.03, 0.03, L * 0.9, 0x555a40);   // Anschlagseil längs unter der Decke
    q(R.x + 0.1, yo - 0.32, t1 - 0.2, 0.05, 0.4, 0.015, 0x6a6e48); q(R.x + 0.1, yo - 0.55, t1 - 0.2, 0.03, 0.08, 0.05, 0xe8c21a);   // Gurt + Karabiner
    const box = new THREE.BoxGeometry(1, 1, 1), im = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, emissive: 0x15171a }), teile.length);
    const o = new THREE.Object3D(), c = new THREE.Color();
    teile.forEach((t, i) => { o.position.set(t.x, t.y, t.z); o.rotation.set(t.rx, 0, 0); o.scale.set(t.sx, t.sy, t.sz); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHex(t.farbe).multiplyScalar(t.hell ? 3 : 1)); });
    g.add(im);
    // Türrand gelb-schwarz (innen), darüber EXIT
    const rand = (l, quer) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(quer ? l : 0.07, quer ? 0.07 : l), new THREE.MeshBasicMaterial({ map: streifen.clone() })); m.material.map.repeat.set(quer ? l / 0.2 : 1, quer ? 1 : l / 0.2); m.material.map.needsUpdate = true; return m; };
    setze(rand(ty - R.y0, false), xr - 0.005, (R.y0 + ty) / 2, t0 - 0.035, -Math.PI / 2); setze(rand(ty - R.y0, false), xr - 0.005, (R.y0 + ty) / 2, t1 + 0.035, -Math.PI / 2);
    setze(rand(t1 - t0 + 0.14, true), xr - 0.005, ty + 0.035, (t0 + t1) / 2, -Math.PI / 2);
    const exit = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.09), new THREE.MeshBasicMaterial({ map: bild(96, 40, (c, w, h) => { c.fillStyle = '#b01010'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 28px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('EXIT', w / 2, h / 2 + 1); }) }));
    setze(exit, xr - 0.01, ty + 0.16, (t0 + t1) / 2, -Math.PI / 2);
    // Warnschilder auf den Lehnen (rote Schrift auf schwarz)
    const warn = bild(64, 48, (c, w, h) => { c.fillStyle = '#1d1f21'; c.fillRect(0, 0, w, h); c.fillStyle = '#d83a2e'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; ['WARNING', 'DO NOT STOW', 'FEET OR', 'EQUIPMENT', 'UNDER SEAT'].forEach((t, i) => c.fillText(t, w / 2, 9 + i * 9)); });
    const wm = new THREE.MeshBasicMaterial({ map: warn }), wg = new THREE.PlaneGeometry(0.2, 0.15);
    for (let z = R.z0 + 0.35; z <= R.z1 - 0.3; z += 0.5) if (!meinSitz(z)) setze(new THREE.Mesh(wg, wm), xl + 0.04 + 0.08, R.y0 + 1.0, z, Math.PI / 2);
    for (const [za, ze] of [[R.z0, t0], [t1, R.z1]]) for (let z = za + 0.35; z <= ze - 0.3; z += 0.5) setze(new THREE.Mesh(wg, wm), xr - 0.04 - 0.08, R.y0 + 1.0, z, -Math.PI / 2);
    // Sicherungsgurt des Doorgunners („Monkey Tail“): Ring am Boden hinter ihm → Gurt zum Koppel (Rücken), dazu der Deckenhaken für das MG-Band
    const oliv = new THREE.MeshStandardMaterial({ color: 0x4b5233, roughness: 0.9 }), stahl = new THREE.MeshStandardMaterial({ color: 0x8a8f94, metalness: 0.6, roughness: 0.4 });
    const band = (a, b, breit, mat) => { const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), m = new THREE.Mesh(new THREE.BoxGeometry(breit, 0.012, v.length()), mat); m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); m.lookAt(m.position.clone().add(v)); g.add(m); return m; };
    const [rx, ry, rz] = GUNNER.ring, [sx, sy, sz] = GUNNER.sitz, guertel = [sx - 0.16, sy + 0.22, sz];
    setze(new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.008, 5, 10), stahl), rx, ry + 0.02, rz, 0, Math.PI / 2);
    band([rx + 0.03, ry + 0.02, rz], [(rx + guertel[0]) / 2, ry + 0.03, rz + 0.02], 0.04, oliv); band([(rx + guertel[0]) / 2, ry + 0.03, rz + 0.02], guertel, 0.04, oliv);
    setze(new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.007, 5, 10), new THREE.MeshStandardMaterial({ color: 0xe3b11a, metalness: 0.4, roughness: 0.5 })), guertel[0], guertel[1], guertel[2], Math.PI / 2);   // Karabiner am Koppel
    const [hx, hy, hz] = GUNNER.haken; setze(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.12), stahl), hx, hy, hz);
    g.name = 'laderaum'; return g;
  }
  // 13.12. Gregor: „Die Treppe hinauf ist schwer zu erkennen. Mach dort lieber ein Gerüst außen stehend.“ – Fassadengerüst ein Feld breit bis über die Dachkante:
  // verzinkte Rohre, Holzbohlen je Lage, Bordbretter und Geländer in Signalorange, vorn Diagonalen, innen versetzte Leitern durch Luken, unten ein Schild.
  // Alles in einem InstancedMesh (≈ 130 Quader, gut 1500 Dreiecke) plus das Schild.
  geruestBauen() {
    const L = this.lage.leiter, G = GERUEST, y0 = this.gelaende.terrainAn(L.x, L.z), hf = L.y1 - L.y0 + 0.6, w = Math.atan2(L.nx, L.nz);
    const ux = -L.nz, uz = L.nx, bx = L.x - L.nx * 0.25, bz = L.z - L.nz * 0.25;   // Wandpunkt unter der alten Leiter
    const B = G.breit, T = G.tief, n0 = G.abstand, n1 = n0 + T, nm = (n0 + n1) / 2, lagen = Math.max(2, Math.round((hf - 0.1) / 2)), dy = (hf - 0.1) / lagen, oben = y0 + hf + 1.0;
    const ROHR = 0xa9aeb3, HOLZ = 0x8c6a3c, ORANGE = 0xf26a1b, WEISS = 0xe8e8e8, teile = [];
    // a: entlang der Wand (u), y: Höhe der Mitte, b: nach außen (n); su/sy/sn: Maße; kipp: Drehung in der Vorderfläche, nick: Drehung in der Seitenfläche
    const q = (a, y, b, su, sy, sn, farbe, kipp = 0, nick = 0) => teile.push({ a, y, b, su, sy, sn, farbe, kipp, nick });
    const r = 0.05;
    for (const a of [-B / 2, B / 2]) for (const b of [n0 + r, n1 - r]) { q(a, (y0 + oben) / 2, b, r, oben - y0, r, ROHR); q(a, y0 + 0.02, b, 0.18, 0.04, 0.18, ROHR); }   // Ständer + Fußplatten
    for (let i = 1; i <= lagen; i++) {
      const y = y0 + i * dy, luke = i % 2 ? 1 : -1, lukeB = 0.75;   // Luke abwechselnd links/rechts
      q(-luke * lukeB / 2, y, nm, B - lukeB, 0.05, T - 0.04, HOLZ);   // Bohlen ohne die Luke
      q(luke * (B / 2 - lukeB / 2), y, n0 + 0.2, lukeB, 0.05, 0.3, HOLZ);   // schmale Bohle an der Wand neben der Luke
      for (const b of [n0 + r, n1 - r]) q(0, y - 0.03, b, B, r, r, ROHR);   // Riegel längs
      for (const a of [-B / 2, B / 2]) q(a, y - 0.03, nm, r, r, T, ROHR);   // Riegel quer
      q(0, y + 0.1, n1 - 0.01, B, 0.15, 0.03, ORANGE); for (const a of [-B / 2, B / 2]) q(a, y + 0.1, nm, 0.03, 0.15, T, ORANGE);   // Bordbretter
      for (const [h, f] of [[1.0, ORANGE], [0.5, WEISS]]) { q(0, y + h, n1 - r, B, 0.06, 0.05, f); for (const a of [-B / 2, B / 2]) q(a, y + h, nm, 0.05, 0.06, T, f); }   // Geländer + Knieleiste
      const yu = y - dy, l = Math.hypot(B, dy); q(0, (y + yu) / 2, n1 + 0.01, r, l, r, ROHR, (i % 2 ? 1 : -1) * Math.atan2(B, dy));   // Diagonale vorn
      const la = luke * (B / 2 - lukeB / 2), lb = n0 + 0.6;   // Leiter von der Lage darunter durch die Luke
      for (const sd of [-0.2, 0.2]) q(la + sd, yu + (dy + 1.0) / 2, lb, 0.04, dy + 1.0, 0.04, ROHR);
      for (let k = 1; k * 0.3 < dy + 0.9; k++) q(la, yu + k * 0.3, lb, 0.4, 0.03, 0.03, ROHR);
    }
    const box = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.6 });
    const im = new THREE.InstancedMesh(box, mat, teile.length), o = new THREE.Object3D(), c = new THREE.Color(); o.rotation.order = 'YXZ';
    teile.forEach((t, i) => {
      o.position.set(bx + ux * t.a + L.nx * t.b, t.y, bz + uz * t.a + L.nz * t.b); o.rotation.set(t.nick, w, t.kipp); o.scale.set(t.su, t.sy, t.sn); o.updateMatrix();
      im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.setHex(t.farbe));
    });
    im.castShadow = true; im.receiveShadow = true; im.name = 'heli-geruest'; this.scene.add(im); this.leiter = im;
    // Schild am Geländer der ersten Lage: „↑ AUFGANG DACH · NH90“
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const g = cv.getContext('2d');
    g.fillStyle = '#f5f5f0'; g.fillRect(0, 0, 512, 160); g.fillStyle = '#1d5e2a'; g.fillRect(0, 0, 512, 18); g.fillRect(0, 142, 512, 18);
    g.fillStyle = '#111'; g.font = 'bold 64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('↑ AUFGANG DACH', 256, 66); g.font = 'bold 36px sans-serif'; g.fillText('Hubschrauber NH90', 256, 118);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const schild = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.56), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
    schild.position.set(bx + L.nx * (n1 + 0.06), y0 + dy + 0.6, bz + L.nz * (n1 + 0.06)); schild.rotation.y = w; schild.name = 'heli-schild'; this.scene.add(schild); this.schild = schild;
  }
  weg() {
    if (this.drin) this.steuerung.pitch = this.merkPitch ?? this.steuerung.pitch;
    this.h = null; this.p = null; this.el.hidden = true; this.tonAus(); this.gelaende.dach?.setzeHeli(null);
    this.gunner?.entsorgen(); this.gunner = null; if (this.gBand) { this.scene.remove(this.gBand); this.gBand.geometry.dispose(); this.gBand.material.dispose(); this.gBand = null; } this.gZiel = null;
    for (const l of this.seile.values()) { this.scene.remove(l); l.geometry.dispose(); } this.seile.clear();
    if (this.modell) { this.scene.remove(this.modell); this.modell.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material)) { m.map?.dispose(); m.dispose(); } } }); this.modell = null; }
  }

  // jedes Bild: Lage glätten (Meldungen alle 0,1 s), Rotoren, Seile, Anzeige, Ton
  aktualisieren(dt, v) {
    const h = this.h; if (this.ebAlt === DACH_EB && v.ebene === 0) this.haltBis = performance.now() + UEBERGANG_MS; this.ebAlt = v.ebene; if (!h) return;
    const alt = performance.now() / 1000 - h.t, senk = h.phase === 'dach' || h.phase === 'landen' || h.phase === 'schweben' || h.phase === 'start';
    const zx = h.x + (senk ? 0 : Math.sin(h.w) * h.v * Math.min(alt, 0.3)), zz = h.z + (senk ? 0 : Math.cos(h.w) * h.v * Math.min(alt, 0.3)), k = 1 - Math.exp(-dt * 8), p = this.p;
    p.x += (zx - p.x) * k; p.y += (h.y - p.y) * k; p.z += (zz - p.z) * k; let dw = h.w - p.w; dw = Math.atan2(Math.sin(dw), Math.cos(dw)); p.w += dw * k;
    this.rotor = Math.min(1, this.rotor + dt * 0.5);
    if (this.modell) {
      const m = this.modell, neig = senk ? 0 : Math.min(0.12, h.v / HELI.tempo * 0.1), W = this.wack;
      const dreh = dw * k / Math.max(dt, 1e-3); W.roll += (Math.max(-0.22, Math.min(0.22, -dreh * 0.6 * Math.min(1, h.v / HELI.tempo))) - W.roll) * Math.min(1, dt * 1.5);   // Schräglage in Kurven (rad/s → rad)
      W.nick = neig + this.schaukeln(0.012, 1.7); W.kipp = W.roll + this.schaukeln(0.02, 0.6); W.hoch = this.schaukeln(0.03);
      m.position.set(p.x, p.y + W.hoch, p.z); m.rotation.set(W.nick, p.w, W.kipp, 'YXZ');
      if (this.haupt) this.haupt.rotation.y += dt * 28 * this.rotor; if (this.heck) this.heck.rotation.x += dt * 60 * this.rotor;
      m.getObjectByName('laderaum').visible = this.drin || Math.hypot(v.x - p.x, v.z - p.z) < 160;   // durch die offene Tür auch von außen zu sehen
      if (this.huelle && this.huelle.colorWrite === this.drin) { this.huelle.colorWrite = this.huelle.depthWrite = !this.drin; }
    }
    // Seile: von der Tür bis zum Boden, solange jemand daran hängt
    const da = new Set();
    for (const [sid] of h.seile) {
      da.add(sid); let l = this.seile.get(sid); if (!l) { l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0x222222 })); this.seile.set(sid, l); this.scene.add(l); }
      const t = this.tuerWelt(), a = l.geometry.attributes.position; a.setXYZ(0, t.x, t.y, t.z); a.setXYZ(1, t.x, this.gelaende.terrainAn(t.x, t.z), t.z); a.needsUpdate = true;
    }
    for (const [sid, l] of this.seile) if (!da.has(sid)) { this.scene.remove(l); l.geometry.dispose(); this.seile.delete(sid); }
    this.wackeln(dt); this.gunnerZeigen(dt);
    this.anzeige(v); this.tonStellen(v);
  }
  // 13.12. Gregor: „im NH90 kann es ruhig mal ein bisschen wackeln und ruckeln“ – langsames Schaukeln (zwei Sinus je Achse), Rotorzittern, ab und zu ein Ruck
  // (Böe/Luftloch: Stoß nach unten, der gedämpft ausschwingt), stärker beim Abheben und Landen; Stärke a je Phase
  wackeln(dt) {
    const W = this.wack, h = this.h; W.t += dt;
    W.a = { dach: 0.3, start: 1.6, flug: 1, schweben: 0.8, landen: 1.4, anflug: 1, rueck: 1 }[h.phase] ?? 0.5;
    if (h.phase !== 'dach' && (W.ruckT -= dt) <= 0) { W.ruckT = 3 + Math.random() * 7; W.ruck = 0; W.ruckA = (0.04 + Math.random() * 0.09) * (Math.random() < 0.2 ? 2 : 1); W.ruckS = Math.random() < 0.5 ? -1 : 1; }
    W.ruck += dt;
  }
  schaukeln(amp, f = 1) { const W = this.wack, t = W.t; return amp * (W.a ?? 0.5) * (Math.sin(t * 0.7 * f + f) * 0.65 + Math.sin(t * 1.9 * f + 2 * f) * 0.35); }
  // Neigung der Insassenkamera wie die Kabine (Nicken/Rollen des Modells um seine eigenen Achsen) plus Rotorzittern und Ruck: { y, q } (q: Drehung in Weltlage)
  kameraWackeln() {
    const W = this.wack, a = W.a ?? 0.5, zitter = Math.sin(W.t * 2 * Math.PI * 5.2) * 0.004 * this.rotor, ruck = W.ruckA * Math.exp(-W.ruck * 5) * Math.sin(W.ruck * 22);
    const nick = (W.nick ?? 0) + ruck * 0.25, kipp = (W.kipp ?? 0) + ruck * 0.35 * (W.ruckS ?? 1), w = this.p.w;
    const q = (this._q ??= new THREE.Quaternion()).setFromEuler((this._e ??= new THREE.Euler()).set(nick, w, kipp, 'YXZ')).multiply((this._q2 ??= new THREE.Quaternion()).setFromAxisAngle(Y_ACHSE, -w));
    return { y: (W.hoch ?? 0) + zitter * (0.5 + a) - ruck, q };
  }
  // Doorgunner: BW-Soldat mit MG3, sitzt vorn in der Tür, schaut hinaus; schießt, wenn der Server 'hs' meldet (server/hubschrauber.mjs gunner)
  async gunnerLaden() {
    if (this.gunner || this.gLaedt || !this.waffenModelle) return; this.gLaedt = true;
    try { const d = await figurLaden(GUNNER.figur); if (d && this.h && !this.gunner) { const f = new Figur(d, '', this.waffenModelle); f.waffeSetzen?.('mg3'); f.sichtbar(false); this.scene.add(f.gruppe); this.gunner = f; } } finally { this.gLaedt = false; }
  }
  gunnerZeigen(dt) {
    const f = this.gunner, h = this.h; if (!f || !this.modell || !this.p) return;
    f.sichtbar(true);
    const [sx, sy, sz] = GUNNER.sitz, o = this.welt(sx, sy, sz), blick = this.p.w + Math.PI / 2, y = o.y - 0.1;   // 24.12. Gregor: „sitzt zur Hälfte im Boden“ – Hüfte 0,19 m über dem Boden (vorher 0,04)
    const raus = this.welt(GUNNER.muendung[0] + 20, GUNNER.muendung[1] - 6, GUNNER.muendung[2] + 4);
    if ((this.gZielT -= dt) <= 0) this.gZiel = null;
    const z = this.gZiel ?? raus, ziel = (this.gZielV ??= new THREE.Vector3()).set(z.x, z.y, z.z), zw = Math.atan2(z.x - o.x, z.z - o.z);
    f.setzeAnim('stehen', { waffe: 'mg3', zielt: true, richtung: 'vor' }); f.setzePose(o.x, y, o.z, zw); f.aktualisieren(dt);
    f.haltungAnwenden(dt, ziel, true); sitzPose(f, y, zw, 1, { vor: 0.62, fussY: this.welt(sx, RAUM.y0, sz).y - 0.42 });
    this.mgBand(f);
  }
  // Band (Bungee) vom Deckenhaken über der Tür zur Mitte des MG3; folgt der Waffe beim Zielen
  mgBand(f) {
    const w = f.waffenObjekt; if (!w) return;
    if (!this.gBand) { this.gBand = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.012, 1), new THREE.MeshStandardMaterial({ color: 0x3d4229, roughness: 0.9 })); this.gBand.name = 'mg-band'; this.scene.add(this.gBand); }
    const a = (this._ha ??= new THREE.Vector3()).copy(this.welt(...GUNNER.haken)), b = w.getWorldPosition(this._hb ??= new THREE.Vector3());
    const m = f.muendungWelt(this._hm ??= new THREE.Vector3()); if (m) b.lerp(m, 0.3);
    const L = a.distanceTo(b); this.gBand.visible = L < 2.5; this.gBand.position.copy(a).add(b).multiplyScalar(0.5); this.gBand.scale.z = L; this.gBand.lookAt(b);
  }
  // Server: Feuerstoß des Doorgunners, [Einschlag x, y, z (cm), Art]; die Mündung rechnet der Client am gezeichneten Hubschrauber
  gunnerSchuss([ix, iy, iz, art]) {
    if (!this.p) return;
    // 18.12. Gregor: „Mündungsfeuer des Doorgunners am falschen Fleck“ – der feste Punkt GUNNER.muendung lag neben dem MG, sobald er zum Ziel schwenkte:
    // erst zum Ziel drehen, dann die echte Mündung des gezeichneten MG3 nehmen (Rückfall: der feste Punkt)
    this.gZiel = { x: ix / 100, y: iy / 100, z: iz / 100 }; this.gZielT = 1.2; this.gunnerZeigen(0);
    const m = this.gunner?.muendungWelt(this._sm ??= new THREE.Vector3()) ?? this.welt(...GUNNER.muendung);
    // 22.12. das Feuer hängt an der Waffe (Halter) und zeigt längs des Laufs: am fliegenden Hubschrauber blieb es sonst hinter der Mündung in der Luft stehen
    const w = this.gunner?.waffenObjekt ?? null, lauf = w ? new THREE.Vector3(1, 0, 0).transformDirection(w.matrixWorld) : null;
    this.schussZeigen?.([99999, 2, Math.round(m.x * 100), Math.round(m.y * 100), Math.round(m.z * 100), ix, iy, iz, art], w, lauf);
  }
  // Punkt in Weltmaßen aus Modellmaßen (x, y, z)
  welt(x, y, z) {
    const m = this.modell;
    if (m) { m.updateMatrixWorld(); const v = (this._v ??= new THREE.Vector3()).set(x, y, z); m.localToWorld(v); return { x: v.x, y: v.y, z: v.z }; }   // mit Nicken und Rollen
    const p = this.p, s = HELI.massstab, c = Math.cos(p.w), si = Math.sin(p.w);
    return { x: p.x + (x * c + z * si) * s, y: p.y + y * s, z: p.z + (-x * si + z * c) * s };
  }
  tuerWelt() { return this.welt(RAUM.x + RAUM.b + 0.1, RAUM.y0 + 1.3, (RAUM.tuer[0] + RAUM.tuer[1]) / 2); }
  // Kamera der Insassen: Sitz an der Tür, Blick mit der Maus (yaw/pitch der Steuerung); beim Abseilen gleitet sie am Seil hinunter
  kamera(cam) {
    if (!this.drin || !this.p) return false;
    const st = this.steuerung, [bx, by, bz] = blickVektor(st.yaw, st.pitch), s = this.seil;
    let o = this.welt(AUGE.x, AUGE.y, AUGE.z);
    if (s !== null) { const t = this.tuerWelt(), boden = this.gelaende.terrainAn(t.x, t.z) + 1.6; o = { x: t.x + 0.3, y: t.y + (boden - t.y) * s / 100, z: t.z }; }
    const w = s === null ? this.kameraWackeln() : null;
    cam.position.set(o.x, o.y + (w?.y ?? 0), o.z); cam.lookAt(o.x + bx, o.y + (w?.y ?? 0) + by, o.z + bz); if (w) cam.quaternion.premultiply(w.q); return true;
  }
  // E-Angebot: Leiter hinauf (Dach), aussteigen (an Bord auf dem Dach), abseilen (im Flug)
  angebot(v) {
    const h = this.h, D = this.gelaende.dach, tun = () => this.netz.senden2('heli');
    if (D && v.ebene === DACH_EB && !this.drin) {   // 14.12. auf dem Safehouse-Dach: zur Maschine laufen und einsteigen, oder am Gerüst hinunter
      if (h && !h.abhol && (h.phase === 'dach' || h.phase === 'anflug') && Math.hypot(v.x - h.x, v.z - h.z) <= HELI.abholReich) return { hinweis: h.phase === 'dach' ? 'E: In den NH90 einsteigen' : 'Der NH90 landet gleich', tun };
      if (Math.hypot(v.x - D.oben.x, v.z - D.oben.z) <= HELI.leiterReich) return { hinweis: 'E: Gerüst hinunter', tun };
      return null;
    }
    if (!h || (!this.lage && !h.abhol)) return null;   // 22.12. Abholung auch ohne Dach (Königsdorf)
    if (this.drin) {
      if (h.phase === 'dach') return { hinweis: 'E: Aussteigen', tun };
      if (h.phase === 'flug' || h.phase === 'schweben') return this.seil !== null ? { hinweis: 'Abseilen …', tun: () => {} } : { hinweis: 'E: Abseilen', tun };
      return { hinweis: null, tun: () => {} };
    }
    if (h.abhol) return (h.phase === 'dach' || h.phase === 'anflug') && !v.ebene && Math.hypot(v.x - h.x, v.z - h.z) <= HELI.abholReich ? { hinweis: h.phase === 'dach' ? 'E: In den NH90 einsteigen' : 'Der NH90 landet gleich', tun } : null;
    if ((h.phase === 'dach' || h.phase === 'anflug') && !v.ebene && Math.hypot(v.x - this.lage.leiter.fx, v.z - this.lage.leiter.fz) <= HELI.leiterReich) return { hinweis: 'E: Gerüst hinauf aufs Dach', tun };
    return null;
  }
  anzeige(v) {
    const h = this.h, L = this.lage, nah = L && Math.hypot(v.x - L.leiter.fx, v.z - L.leiter.fz) < 120, an = h.insassen.length;
    let t = '';
    if (this.drin) t = h.phase === 'dach' ? `🚁 NH90 · an Bord: ${an} · ${h.uhr >= 0 ? `Abflug in ${h.uhr} s oder wenn alle drin sind` : 'warten'}` : h.phase === 'landen' ? '🚁 Gelandet – absitzen!' : h.phase === 'start' ? `🚁 Abflug! Ziel: ${h.pkt}` : `🚁 NH90 → ${h.pkt}`;
    else if (h.abhol && h.phase === 'anflug') t = `🚁 NH90 im Anflug auf den Abholpunkt ${h.pkt} – Landezone frei halten`;
    else if (h.abhol && h.phase === 'dach') t = `🚁 NH90 wartet am Abholpunkt${an ? ` · an Bord: ${an}` : ''}${h.uhr >= 0 ? ` · Abflug in ${h.uhr} s` : ''} – E an der Maschine zum Einsteigen`;
    else if (h.phase === 'anflug' && nah) t = '🚁 NH90 im Anflug auf das Dach – Gerüst rechts neben dem Haupteingang';
    else if (h.phase === 'dach') t = `🚁 NH90 wartet auf dem Dach des Safehouse${an ? ` · an Bord: ${an}` : ''}${h.uhr >= 0 ? ` · Abflug in ${h.uhr} s` : ''} – ${v.ebene === DACH_EB ? 'hinlaufen, E an der Tür' : 'Gerüst rechts neben dem Haupteingang'}`;
    this.el.hidden = !t; if (t && this.el.textContent !== t) this.el.textContent = t;
  }
  // Rotorlärm: Rauschen, tief gefiltert, im Takt der Blätter (etwa 5 Hz); lauter in der Nähe, gedämpft im Laderaum
  tonAn() {
    if (this.ton) return;
    try {
      const T = this.tonQuelle?.(); if (!T?.bereit) return; const k = T.listener.context, echt = T.satz?.('rotor')?.[0];
      if (echt) {   // 24.12. Aufnahme (Gregors Wahl B); im Laderaum dumpfer
        const q = k.createBufferSource(), f = k.createBiquadFilter(), g = k.createGain(); q.buffer = echt; q.loop = true; q.playbackRate.value = 0.7; f.type = 'lowpass'; f.frequency.value = 16000; g.gain.value = 0;
        q.connect(f).connect(g).connect(T.listener.getInput()); q.start(); this.ton = { q, f, g, k, T, echt: true }; return;
      }
      const n = k.sampleRate * 2, buf = k.createBuffer(1, n, k.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const q = k.createBufferSource(); q.buffer = buf; q.loop = true; const f = k.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320;
      const takt = k.createGain(), lfo = k.createOscillator(), tief = k.createGain(), g = k.createGain(); lfo.frequency.value = 5.2; tief.gain.value = 0.45; takt.gain.value = 0.55; g.gain.value = 0;
      lfo.connect(tief).connect(takt.gain); q.connect(f).connect(takt).connect(g).connect(T.listener.getInput()); q.start(); lfo.start();
      this.ton = { q, lfo, g, k, T };
    } catch { this.ton = null; }
  }
  tonStellen(v) {
    let t = this.ton; if (!t || !this.p) return; if (!t.echt && t.T.satz?.('rotor')) { this.tonAus(); this.tonAn(); t = this.ton; if (!t) return; }   // Aufnahme inzwischen geladen
    const d = Math.hypot(this.p.x - v.x, this.p.y - (v.y ?? this.p.y), this.p.z - v.z), laut = this.drin ? 0.22 : 0.35 * Math.max(0, 1 - d / 700) ** 2;
    if (t.echt) {   // fern dumpfer; Drehzahl beim Anlassen und Abstellen
      const j = t.k.currentTime; t.g.gain.setTargetAtTime(laut * 3 * t.T.faktor('rotor') * this.rotor, j, 0.2); t.f.frequency.setTargetAtTime(this.drin ? 900 : 1200 + 14800 * Math.max(0, 1 - d / 500) ** 2, j, 0.3); t.q.playbackRate.setTargetAtTime(0.5 + 0.5 * Math.min(1, this.rotor), j, 0.4); return;
    }
    t.g.gain.setTargetAtTime(laut * this.rotor, t.k.currentTime, 0.2);
  }
  tonAus() { const t = this.ton; if (!t) return; try { t.g.gain.setTargetAtTime(0, t.k.currentTime, 0.2); setTimeout(() => { try { t.q.stop(); t.lfo?.stop(); } catch { /* egal */ } }, 800); } catch { /* egal */ } this.ton = null; }
}
