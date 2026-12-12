// Station Erste Hilfe am Schießstand (gemeinsam/erstehilfe.mjs): Tafel und drei Übungspuppen. Die Puppen sind einfache Körper aus Kästen und Kapseln mit
// Gelenken (Schulter, Ellbogen, Hüfte, Knie, Kopf) – so lassen sich Rückenlage, stabile Seitenlage, Sitzen und Schocklage stellen.
// Markierungen: Wunde (rot; Verbrennung rosa), Blutlache (wächst, bis versorgt), Druckverband (weiß), Tourniquet (schwarz, körpernah), Polster/Tamponade,
// Splitter, Rettungsdecke (gold), AED-Elektroden, Ventilpflaster. Was die Puppen zeigen, kommt aus der eigenen Übung ('eh'); andere Spieler sehen die Grundaufstellung.
// Puppe lokal: Becken im Ursprung, Kopf Richtung +z, Gesicht +y; die Glieder „L“ liegen bei +x, das ist anatomisch rechts (siehe WUNDEN); gedreht um w (Kopf zeigt (sin w, cos w)).
// 12.12.2026 (Gregor: „Der Dummi sieht schon eigenartig aus“): Statt der Kasten-Puppe liegt eine Spielfigur da – Zivilisten (mz_*) in Stufe 1–2, Soldat (bw_m5 mit Helm)
// bei tarn. Die Kasten-Puppe bleibt unsichtbar als Gerüst: Ihre Glieder bekommen die Maße der Figur, die Knochen der Figur werden Glied für Glied auf die Richtung
// der Puppenglieder gedreht (figurAnpassen). So sitzen Wunde, Verband, Tourniquet usw. weiter an den Gliedern der Puppe und damit an der Figur.
import * as THREE from 'three';
import * as SkeletonUtils from './lib/jsm/utils/SkeletonUtils.js';
import { figurLaden } from './figur.mjs';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';

const M = {
  haut: new THREE.MeshLambertMaterial({ color: 0xd9b48f }),
  jacke: new THREE.MeshLambertMaterial({ color: 0x9c2f2b }), hose: new THREE.MeshLambertMaterial({ color: 0x34506f }),
  tarnO: new THREE.MeshLambertMaterial({ color: 0x5d6744 }), tarnU: new THREE.MeshLambertMaterial({ color: 0x4f573b }),
  wunde: new THREE.MeshLambertMaterial({ color: 0x8a0d10 }), brand: new THREE.MeshLambertMaterial({ color: 0xd06a5e }),
  blut: new THREE.MeshLambertMaterial({ color: 0x5c0608, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  weiss: new THREE.MeshLambertMaterial({ color: 0xf2f2ee }), schwarz: new THREE.MeshLambertMaterial({ color: 0x1a1a1a }),
  holz: new THREE.MeshLambertMaterial({ color: 0x7a5530 }), gold: new THREE.MeshStandardMaterial({ color: 0xd8b13a, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide }),
  folie: new THREE.MeshStandardMaterial({ color: 0xf2c84b, emissive: 0x3a2a05, metalness: 0.45, roughness: 0.28, flatShading: true, side: THREE.DoubleSide }),   // Rettungsdecke: geknickte Goldfolie
  aed: new THREE.MeshLambertMaterial({ color: 0x2f8f4e }), gelb: new THREE.MeshLambertMaterial({ color: 0xe7c21a }),
};
const kapsel = (r, l) => new THREE.CapsuleGeometry(r, Math.max(0.01, l - 2 * r), 4, 8).rotateX(Math.PI / 2).translate(0, 0, -l / 2);   // entlang −z ab dem Gelenk
const kasten = (b, h, l) => new THREE.BoxGeometry(b, h, l);
const LAENGE = { oa: 0.3, ua: 0.28, os: 0.44, us: 0.44 };
// Gliedradien der Figuren (m, Kleidung eingerechnet) für Wunde, Verband, Tourniquet; Soldat dicker (Feldanzug)
const FIG_R = { oa: 0.058, ua: 0.05, os: 0.098, us: 0.07 }, FIG_R_TARN = { oa: 0.012, ua: 0.012, os: 0.03, us: 0.02 };
const GLIED_KNOCHEN = { oaL: 'RightArm', uaL: 'RightForeArm', osL: 'RightUpLeg', usL: 'RightLeg', oaR: 'LeftArm', uaR: 'LeftForeArm', osR: 'LeftUpLeg', usR: 'LeftLeg' };   // L (+x) = anatomisch rechts
const KNOCHEN = ['Hips', 'Neck', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
// Figuren der Verletzten: Zivilisten (Männer/Frauen, je Fall fest gewählt) und Soldat
const ZIVIL_M = ['mz_mann_polo', 'mz_mann_jeansjacke', 'mz_mann_pullunder', 'mz_mann_weste', 'mz_mann_shirt', 'mz_mann_sakko'], ZIVIL_W = ['mz_frau_pulli', 'mz_frau_bluse', 'mz_frau_strickjacke'], SOLDAT = 'bw_m5';
const streu = t => { let h = 0; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
export const figurFuer = (z, schluessel) => z.tarn ? SOLDAT : (z.frau ? ZIVIL_W : ZIVIL_M)[streu(schluessel) % (z.frau ? ZIVIL_W : ZIVIL_M).length];

// Wundstellen: Teil (Glied) und Lage entlang des Glieds (0 = Gelenk, 1 = Ende); tq = wohin das Tourniquet kommt (körpernah, „hoch und fest“)
// 12.12.: Die Puppe liegt mit Gesicht +y und Kopf +z – ein echter Körper hat dann seine linke Seite bei −x. Die Glieder „…L“ bei +x sind darum anatomisch rechts:
// linke Wunden hängen an den R-Gliedern (−x) und umgekehrt, damit Text („linker Unterarm“) und Figur zusammenpassen.
export const WUNDEN = Object.freeze({
  unterarm_l: { teil: 'uaR', t: 0.55, tq: ['oaR', 0.25] }, oberarm_l: { teil: 'oaR', t: 0.6, tq: ['oaR', 0.15] }, oberarm_r: { teil: 'oaL', t: 0.6, tq: ['oaL', 0.15] },
  oberschenkel_r: { teil: 'osL', t: 0.5, tq: ['osL', 0.15] }, oberschenkel_l: { teil: 'osR', t: 0.5, tq: ['osR', 0.15] }, unterschenkel_r: { teil: 'usL', t: 0.4, tq: ['osL', 0.2] },
  leiste_r: { teil: 'osL', t: 0.06, tq: null }, brust_l: { teil: 'rumpf', p: [-0.09, 0.11, 0.33], tq: null }, schulter_r: { teil: 'rumpf', p: [0.15, 0.1, 0.46], tq: null },
});

// Gelenkwinkel je Lage (rx/ry an Schulter, Ellbogen, Hüfte, Knie; Rumpf: Neigung/Rollen, Höhe des Beckens)
const POSEN = {
  ruecken: { y: 0.11, nick: 0, roll: 0, kopf: 0, sL: [0, -0.12], sR: [0, 0.12], eL: 0, eR: 0, hL: [0, -0.06], hR: [0, 0.06], kL: 0, kR: 0 },
  beine: { y: 0.11, nick: 0, roll: 0, kopf: 0, sL: [0, -0.12], sR: [0, 0.12], eL: 0, eR: 0, hL: [0.27, -0.06], hR: [0.27, 0.06], kL: 0, kR: 0 },
  // stabile Seitenlage (12.12. nach Gregor/DRK) auf der linken Seite, leicht zum Bauch gekippt: unterer (linker) Arm rechtwinklig nach vorn-oben flach auf dem Boden,
  // oberer (rechter) Arm vor der Brust, Handrücken unter der unteren Wange; Kopf überstreckt; oberes (rechtes) Bein rechtwinklig, Knie vorn auf dem Boden.
  // ziele: Gliedrichtungen in der Gruppe (−x vorn/Gesicht, +y oben, +z kopfwärts) statt Winkeln; Puppe „L“ = anatomisch rechts
  seite: { y: 0.23, nick: 0, roll: Math.PI / 2 + 0.12, kopf: 0.5, kopfSeite: -0.6, schulterVorL: 0.08, sL: [0, 0], sR: [0, 0], eL: 0, eR: 0, hL: [0, 0], hR: [0, 0], kL: 0, kR: 0,
    ziele: { oaL: [-0.56, -0.65, 0.5], uaL: [0.76, -0.61, 0.23], oaR: [-1, -0.05, 0.12], uaR: [0, -0.02, 1],
      osL: [-0.78, -0.62, 0.06], usL: [0.2, -0.02, -0.98], osR: [0.12, -0.12, -0.99], usR: [0.2, -0.03, -0.98] } },
  sitzen: { y: 0.12, nick: -1.25, roll: 0, kopf: 0.25, sL: [0.55, -0.15], sR: [0.55, 0.15], eL: 0.5, eR: 0.5, hL: [1.6, -0.1], hR: [1.6, 0.1], kL: -0.9, kR: -0.9 },
};

// Schlafsackrolle (Achse quer, liegt auf dem Boden) mit zwei Riemen; Stirnseiten mit gerollter Spirale
const ROLLE_R = 0.12, DECKE_B = 1.6, DECKE_L = 2.1;   // Rettungsdecke 160 × 210 cm
function schlafsackRolle() {
  const g = new THREE.Group(), L = 0.56, c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#39452f'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#1e251a'; x.lineWidth = 2.5; x.beginPath();
  for (let a = 0; a < 30; a += 0.1) { const r = 2 + a * 0.95; x.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const stoff = new THREE.MeshStandardMaterial({ color: 0x4a5a3c, roughness: 0.9 }), ende = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }), riemen = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6 });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(ROLLE_R, ROLLE_R, L, 20, 1, false).rotateZ(Math.PI / 2), [stoff, ende, ende]); m.castShadow = m.receiveShadow = true; g.add(m);
  for (const q of [-0.17, 0.17]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(ROLLE_R + 0.004, ROLLE_R + 0.004, 0.025, 20, 1, true).rotateZ(Math.PI / 2), riemen); r.position.x = q; g.add(r); }
  return g;
}
// Kiste zum Anlehnen (modelle/innen/lagerkiste.glb aus den Hallen), auf Höhe h gebracht (Seitenverhältnis bleibt), lange Seite quer, Vorderseite bei z = 0;
// einmal geladen, je Puppe geklont
const KISTE = { h: 0.52 };
let kisteVersprechen = null;
function kisteHolen() {
  return kisteVersprechen ??= (async () => {
    try {
      const l = new GLTFLoader(); l.setMeshoptDecoder(MeshoptDecoder);
      const s = (await l.loadAsync('modelle/innen/lagerkiste.glb')).scene, box = new THREE.Box3().setFromObject(s), gr = box.getSize(new THREE.Vector3()), mi = box.getCenter(new THREE.Vector3());
      const inner = new THREE.Group(); s.position.sub(mi); inner.add(s); if (gr.x < gr.z) inner.rotation.y = Math.PI / 2;
      const f = KISTE.h / gr.y, aussen = new THREE.Group(); aussen.add(inner); aussen.scale.setScalar(f); aussen.position.set(0, KISTE.h / 2, Math.min(gr.x, gr.z) * f / 2);
      const alu = new THREE.MeshStandardMaterial({ color: 0xa4a9ad, metalness: 0.35, roughness: 0.45 });   // wie eine Alu-Transportkiste (das Modell hat in den Hallen eigene Farben)
      const k = new THREE.Group(); k.add(aussen); k.traverse(o => { if (o.isMesh) { o.material = alu; o.castShadow = o.receiveShadow = true; } }); return k;
    } catch (e) { console.warn('Kiste fehlt:', e.message); return null; }
  })();
}

class Puppe {
  constructor() {
    const g = this.gruppe = new THREE.Group(), k = this.koerper = new THREE.Group(); g.add(k);
    this.oben = new THREE.Mesh(kasten(0.38, 0.22, 0.6), M.jacke); this.oben.position.set(0, 0, 0.27); k.add(this.oben);
    this.becken = new THREE.Mesh(kasten(0.34, 0.2, 0.16), M.hose); this.becken.position.set(0, 0, -0.04); k.add(this.becken);
    this.kopf = new THREE.Group(); this.kopf.position.set(0, 0.02, 0.6); k.add(this.kopf);
    const kopf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), M.haut); kopf.position.set(0, 0.02, 0.13); kopf.scale.set(0.9, 1, 1.15); this.kopf.add(kopf);
    this.teile = { rumpf: k };
    const glied = (name, eltern, pos, r, l, mat, hand) => {
      const gr = new THREE.Group(); gr.position.set(...pos); eltern.add(gr);
      const m = new THREE.Mesh(kapsel(r, l), mat); m.userData.kasten = true; gr.add(m);
      if (hand) { const h = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 8, 6), M.haut); h.position.z = -l - 0.03; h.userData.kasten = true; gr.add(h); }
      this.teile[name] = gr; gr.userData.l = l; gr.userData.r = gr.userData.r0 = r; return gr;
    };
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      const oa = glied('oa' + s, k, [x * 0.24, 0, 0.5], 0.055, LAENGE.oa, M.jacke);
      glied('ua' + s, oa, [0, 0, -LAENGE.oa], 0.048, LAENGE.ua, M.jacke, true);
      const os = glied('os' + s, k, [x * 0.1, 0, -0.08], 0.08, LAENGE.os, M.hose);
      const schuh = new THREE.Mesh(kasten(0.1, 0.09, 0.24), M.schwarz); schuh.position.set(0, 0.05, -LAENGE.us - 0.04); schuh.userData.kasten = true;
      glied('us' + s, os, [0, 0, -LAENGE.os], 0.065, LAENGE.us, M.hose).add(schuh);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.marken = new THREE.Group(); g.add(this.marken);   // Wunde, Verbände … (an Glieder gehängt, hier nur zum Aufräumen gemerkt)
    this.lache = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), M.blut); this.lache.visible = false; this.lacheR = 0;
    this.decke = new THREE.Mesh(new THREE.BufferGeometry(), M.folie); this.decke.visible = false; this.decke.castShadow = this.decke.receiveShadow = true; g.add(this.decke);
    this.zustand = null; this.fig = null; this.figName = '';
  }
  // Maße der Figur übernehmen (m): oa/ua/os/us Gliedlängen, sw/hw halbe Schulter-/Hüftbreite, rumpf Hüft- bis Schultergelenk
  massSetzen(m) {
    const T = this.teile, zS = -0.08 + m.rumpf;
    for (const [s, x] of [['L', 1], ['R', -1]]) {
      T['oa' + s].position.set(x * m.sw, 0, zS); T['oa' + s].userData.l = m.oa;
      T['ua' + s].position.set(0, 0, -m.oa); T['ua' + s].userData.l = m.ua;
      T['os' + s].position.set(x * m.hw, 0, -0.08); T['os' + s].userData.l = m.os;
      T['us' + s].position.set(0, 0, -m.os); T['us' + s].userData.l = m.us;
    }
    this.kopf.position.z = zS + 0.1;
  }
  // Spielfigur statt Kasten (daten aus figurLaden); null = wieder Kasten
  figurSetzen(name, daten) {
    if (this.fig) { this.gruppe.remove(this.fig.szene); this.fig.szene.traverse(o => o.isSkinnedMesh && o.skeleton?.dispose?.()); this.fig = null; }
    this.figName = name;
    const sichtbar = !daten; this.oben.visible = this.becken.visible = sichtbar; this.kopf.visible = sichtbar;   // Rettungsdecke und Marken bleiben
    this.koerper.traverse(o => { if (o.userData.kasten) o.visible = sichtbar; });
    if (!daten) { for (const n of Object.keys(GLIED_KNOCHEN)) this.teile[n].userData.r = this.teile[n].userData.r0; this.massSetzen({ oa: LAENGE.oa, ua: LAENGE.ua, os: LAENGE.os, us: LAENGE.us, sw: 0.24, hw: 0.1, rumpf: 0.58 }); this.neuSetzen(); return; }
    const szene = SkeletonUtils.clone(daten.szene); szene.scale.multiplyScalar(daten.skala);
    const b = {}; szene.traverse(o => { if (o.isSkinnedMesh) { o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; } if (o.isBone && !b[o.name]) b[o.name] = o; if (o.name === 'helm') o.visible = true; if (o.name === 'muetze') o.visible = false; });
    if (!KNOCHEN.every(n => b[n])) { console.warn('Übungsfigur ohne passende Knochen:', name); this.figurSetzen(name, null); return; }
    szene.updateMatrixWorld(true);
    const w = n => b[n].getWorldPosition(new THREE.Vector3()), d = (x, y) => w(x).distanceTo(w(y));
    const hand = b.LeftHand ?? b.LeftForeArm, mHuefte = w('LeftUpLeg').add(w('RightUpLeg')).multiplyScalar(0.5), mSchulter = w('LeftArm').add(w('RightArm')).multiplyScalar(0.5);
    const m = { oa: d('LeftArm', 'LeftForeArm'), ua: hand === b.LeftForeArm ? LAENGE.ua : d('LeftForeArm', 'LeftHand'), os: d('LeftUpLeg', 'LeftLeg'), us: d('LeftLeg', 'LeftFoot'),
      sw: d('LeftArm', 'RightArm') / 2, hw: d('LeftUpLeg', 'RightUpLeg') / 2, rumpf: mSchulter.distanceTo(mHuefte) };
    this.fig = { szene, b, ruhe: new Map(Object.values(b).map(k => [k, [k.quaternion.clone(), k.position.clone()]])), tarn: name === SOLDAT };
    for (const n of Object.keys(GLIED_KNOCHEN)) this.teile[n].userData.r = FIG_R[n.slice(0, 2)] + (this.fig.tarn ? FIG_R_TARN[n.slice(0, 2)] : 0);
    this.gruppe.add(szene); this.massSetzen(m); this.neuSetzen();
  }
  neuSetzen() { const z = this.zustand; if (z) { this.zustand = null; this.setzen(JSON.parse(z)); } }
  // Knochen der Figur auf die Lage der (unsichtbaren) Puppe drehen
  figurAnpassen(P) {
    const F = this.fig; if (!F) return;
    for (const [k, [q, p]] of F.ruhe) { k.quaternion.copy(q); k.position.copy(p); }
    this.gruppe.updateMatrixWorld(true);
    const B = F.b, w = (o, v = new THREE.Vector3()) => o.getWorldPosition(v);
    const weltDrehen = (k, dq) => { const qw = k.getWorldQuaternion(new THREE.Quaternion()).premultiply(dq), qp = k.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); k.quaternion.copy(qp.multiply(qw)); k.updateMatrixWorld(true); };
    // Rumpf: Ruhe-Achsen der Figur (links, oben, vorn) auf die der Puppe (+x, +z, +y des Körpers)
    const links0 = w(B.LeftUpLeg).sub(w(B.RightUpLeg)).normalize(), mH = w(B.LeftUpLeg).add(w(B.RightUpLeg)).multiplyScalar(0.5);
    const oben0 = w(B.LeftArm).add(w(B.RightArm)).multiplyScalar(0.5).sub(mH); oben0.addScaledVector(links0, -oben0.dot(links0)).normalize();
    const vorn0 = new THREE.Vector3().crossVectors(links0, oben0);
    const qK = this.koerper.getWorldQuaternion(new THREE.Quaternion());
    const links1 = new THREE.Vector3(-1, 0, 0).applyQuaternion(qK), oben1 = new THREE.Vector3(0, 0, 1).applyQuaternion(qK), vorn1 = new THREE.Vector3(0, 1, 0).applyQuaternion(qK);
    const m0 = new THREE.Matrix4().makeBasis(links0, oben0, vorn0), m1 = new THREE.Matrix4().makeBasis(links1, oben1, vorn1);
    weltDrehen(B.Hips, new THREE.Quaternion().setFromRotationMatrix(m1.multiply(m0.transpose())));
    // Hüftmitte auf die der Puppe
    const T = this.teile, ziel = w(T.osL).add(w(T.osR)).multiplyScalar(0.5), ist = w(B.LeftUpLeg).add(w(B.RightUpLeg)).multiplyScalar(0.5);
    const hp = w(B.Hips).add(ziel.sub(ist)); B.Hips.position.copy(B.Hips.parent.worldToLocal(hp)); B.Hips.updateMatrixWorld(true);
    // Seitenlage: Schlüsselbein so drehen, dass das (obere) Schultergelenk dort sitzt, wo die Puppe es hat
    if (P.schulterVorL && B.RightShoulder && B.RightArm) { const a = w(B.RightShoulder), d0 = w(B.RightArm).sub(a).normalize(), d1 = w(T.oaL).sub(a).normalize(); weltDrehen(B.RightShoulder, new THREE.Quaternion().setFromUnitVectors(d0, d1)); }
    // Glieder: Knochen → Kindknochen in Richtung des Puppenglieds (Gelenk → Gliedende)
    const richtung = gr => gr.localToWorld(new THREE.Vector3(0, 0, -gr.userData.l)).sub(w(gr)).normalize();
    const zielen = (k, kind, gr) => { if (!k || !kind) return; const d0 = w(kind).sub(w(k)).normalize(); weltDrehen(k, new THREE.Quaternion().setFromUnitVectors(d0, richtung(gr))); };
    for (const s of ['L', 'R']) {
      const S = s === 'L' ? 'Right' : 'Left';   // Puppenglieder L (+x) = anatomisch rechts (siehe WUNDEN)
      zielen(B[S + 'Arm'], B[S + 'ForeArm'], T['oa' + s]); zielen(B[S + 'ForeArm'], B[S + 'Hand'], T['ua' + s]);
      zielen(B[S + 'UpLeg'], B[S + 'Leg'], T['os' + s]); zielen(B[S + 'Leg'], B[S + 'Foot'], T['us' + s]);
    }
    // Kopf: überstreckt/geneigt wie die Puppe (Drehung um die Querachse)
    if (P.kopf && B.Neck) weltDrehen(B.Neck, new THREE.Quaternion().setFromAxisAngle(links1, -P.kopf));
    if (P.kopfSeite && B.Neck) weltDrehen(B.Neck, new THREE.Quaternion().setFromAxisAngle(vorn1, P.kopfSeite));   // Seitenlage: Kopf zur Seite auf die Hand
    // Halter: am Knochen, ausgerichtet wie das Puppenglied (−z entlang des Glieds), ohne die Skalierung des Modells – dort hängen die Marken
    for (const h of Object.values(this.halter ?? {})) h.removeFromParent();
    this.halter = {};
    for (const [n, kn] of Object.entries(GLIED_KNOCHEN)) {
      const k = B[kn], gr = T[n], h = new THREE.Object3D(); k.add(h);
      const ks = k.getWorldScale(new THREE.Vector3());
      h.scale.set(1 / ks.x, 1 / ks.y, 1 / ks.z);
      h.quaternion.copy(k.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(gr.getWorldQuaternion(new THREE.Quaternion())));
      h.updateMatrixWorld(true); this.halter[n] = h;
    }
    F.szene.traverse(o => { if (o.isSkinnedMesh) { o.boundingSphere = null; o.boundingBox = null; } });   // Klick-Treffer: Hülle der gestellten Figur neu berechnen
  }
  // Körperzone (gemeinsam/erstehilfe.mjs ZONEN) an einem Weltpunkt: nächstes Glied der (unsichtbaren) Puppe; Glieder „L“ sind anatomisch rechts
  zoneBei(pw) {
    const T = this.teile, w = (o, z = 0) => o.localToWorld(new THREE.Vector3(0, 0, z));
    const strecke = (a, b) => { const ab = b.clone().sub(a), t = Math.max(0, Math.min(1, pw.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()))); return a.addScaledVector(ab, t).distanceTo(pw); };
    const glied = n => strecke(w(T[n]), w(T[n], -T[n].userData.l));
    const zS = T.oaL.position.z, k = this.koerper;
    const kand = [['arm_r', Math.min(glied('oaL'), glied('uaL')) - 0.06], ['arm_l', Math.min(glied('oaR'), glied('uaR')) - 0.06],
      ['bein_r', Math.min(glied('osL'), glied('usL')) - 0.08], ['bein_l', Math.min(glied('osR'), glied('usR')) - 0.08],
      ['kopf', this.kopf.localToWorld(new THREE.Vector3(0, 0.02, 0.13)).distanceTo(pw) - 0.11]];
    const rumpf = strecke(w(k, -0.08), w(k, zS)) - 0.16, lz = k.worldToLocal(pw.clone()).z;
    kand.push([lz > -0.08 + 0.5 * (zS + 0.08) ? 'brust' : 'bauch', rumpf]);
    return kand.sort((a, b) => a[1] - b[1])[0][0];
  }
  kleiden(tarn) { this.oben.material = tarn ? M.tarnO : M.jacke; this.becken.material = tarn ? M.tarnU : M.hose; for (const s of ['L', 'R']) { this.teile['oa' + s].children[0].material = this.teile['ua' + s].children[0].material = this.oben.material; this.teile['os' + s].children[0].material = this.teile['us' + s].children[0].material = this.becken.material; } }
  stellen(name) {
    const P = POSEN[name] ?? POSEN.ruecken, k = this.koerper;
    k.position.y = P.y; k.rotation.set(P.nick, 0, P.roll, 'ZXY');
    this.kopf.rotation.set(P.kopf, P.kopfSeite ?? 0, 0);
    const T = this.teile;
    T.oaL.position.y = P.schulterVorL ?? 0;   // Seitenlage: obere Schulter nach vorn
    T.oaL.rotation.set(P.sL[0], P.sL[1], 0); T.oaR.rotation.set(P.sR[0], P.sR[1], 0); T.uaL.rotation.set(P.eL, 0, 0); T.uaR.rotation.set(P.eR, 0, 0);
    T.osL.rotation.set(P.hL[0], P.hL[1], 0); T.osR.rotation.set(P.hR[0], P.hR[1], 0); T.usL.rotation.set(P.kL, 0, 0); T.usR.rotation.set(P.kR, 0, 0);
    if (P.ziele) {   // Glied (−z) in die Richtung d der Gruppe drehen; Oberglieder zuerst, die Unterglieder hängen an ihnen
      const qK = k.quaternion, ab = new THREE.Vector3(0, 0, -1);
      for (const n of ['oaL', 'oaR', 'osL', 'osR', 'uaL', 'uaR', 'usL', 'usR']) {
        const gr = T[n], qE = gr.parent === k ? qK.clone() : qK.clone().multiply(gr.parent.quaternion);
        gr.quaternion.setFromUnitVectors(ab, new THREE.Vector3(...P.ziele[n]).normalize().applyQuaternion(qE.invert()));
      }
    }
    this.figurAnpassen(P);
    this.unterlage(name);
  }
  // 12.12. Gregor: Beine hoch → Schlafsackrolle unter den Waden; Sitzen → Rücken an einer Kiste
  unterlage(name) {
    const T = this.teile, gl = v => this.gruppe.worldToLocal(v);
    this.rolle ??= schlafsackRolle(); this.kiste ??= new THREE.Group();
    this.rolle.visible = name === 'beine'; this.kiste.visible = name === 'sitzen';
    if (this.rolle.visible) {
      this.gruppe.updateMatrixWorld(true);
      const bei = (s, d) => gl(T['us' + s].localToWorld(new THREE.Vector3(0, 0, -(d - T['os' + s].userData.l)))), d = T.osL.userData.l + 0.34;
      const m = bei('L', d).add(bei('R', d)).multiplyScalar(0.5);
      this.rolle.position.set(m.x, ROLLE_R, m.z); this.gruppe.add(this.rolle);
    }
    if (this.kiste.visible) {
      this.gruppe.updateMatrixWorld(true);
      const sch = gl(T.oaL.localToWorld(new THREE.Vector3())).add(gl(T.oaR.localToWorld(new THREE.Vector3()))).multiplyScalar(0.5);
      this.kiste.position.set(sch.x, 0, sch.z + (this.fig?.tarn ? 0.2 : 0.15)); this.gruppe.add(this.kiste);
      kisteHolen().then(k => { if (k && !this.kiste.children.length) this.kiste.add(k.clone()); });
    }
  }
  // Rettungsdecke (12.12.): festes Rechteck DECKE_B × DECKE_L, oben an den Schultern angelegt. Höhenfeld der Körperoberfläche (Punkte der gestellten Figur bzw. Kapseln
  // der Kastenpuppe), zum Rand hin abfallend wie ein Tuch. Die Folie liegt auf diesem Feld; was sie über dem Körper an Länge braucht, fehlt am Rand: Ränder rücken
  // je Reihe um die verbrauchte Bogenlänge ein (am Oberkörper stark, an den Füßen wenig), das Fußende ebenso. Dazu Knicke der Folie (flach schattiert).
  deckeLegen(name) {
    if (name === 'sitzen') return this.umhangLegen();
    this.gruppe.updateMatrixWorld(true);
    const T = this.teile, k = this.koerper, gl = v => this.gruppe.worldToLocal(v), w = (o, z = 0) => gl(o.localToWorld(new THREE.Vector3(0, 0, z)));
    const zOben = Math.max(w(T.oaL).z, w(T.oaR).z) + 0.05;
    const pkt = [];
    if (this.fig) {
      const v = new THREE.Vector3();
      this.fig.szene.traverse(m => { if (!m.isSkinnedMesh || !m.visible) return; const n = m.geometry.attributes.position.count, sch = Math.max(1, Math.floor(n / 6000)); for (let i = 0; i < n; i += sch) { m.getVertexPosition(i, v); gl(m.localToWorld(v)); if (v.z < zOben + 0.03) pkt.push(v.x, v.y, v.z); } });
    }
    if (!pkt.length) {
      const segs = [[w(k, -0.05), w(k, T.oaL.position.z - 0.02), 0.15], [w(T.oaL), w(T.oaR), 0.1], [w(T.osL), w(T.osR), 0.12]];
      for (const n of Object.keys(GLIED_KNOCHEN)) segs.push([w(T[n]), w(T[n], -T[n].userData.l), (T[n].userData.r ?? 0.06) + 0.015]);
      for (const [a, b, r] of segs) for (let t = 0; t <= 1; t += 0.05) { const c = a.clone().lerp(b, t); for (let u = 0; u < 12; u++) { const q = u / 12 * Math.PI * 2; pkt.push(c.x + Math.cos(q) * r, c.y + r * Math.max(0, Math.sin(q)), c.z); } }
    }
    let x0 = Infinity, x1 = -Infinity, zFuss = Infinity;
    for (let i = 0; i < pkt.length; i += 3) if (pkt[i + 2] < zOben && pkt[i + 1] > 0.04) { x0 = Math.min(x0, pkt[i]); x1 = Math.max(x1, pkt[i]); zFuss = Math.min(zFuss, pkt[i + 2]); }
    if (!isFinite(x0)) return;
    // Höhenfeld (Zellen 2,5 cm) über dem ganzen Bereich, den die flach liegende Decke einnehmen könnte
    const xm = (x0 + x1) / 2, B = DECKE_B + 0.3, L = DECKE_L + 0.1, zU = zOben - L, C = 0.025, NX = Math.round(B / C), NZ = Math.round(L / C), h = new Float32Array((NX + 1) * (NZ + 1));
    const X0 = xm - B / 2, at = (i, j) => j * (NX + 1) + i;
    for (let n = 0; n < pkt.length; n += 3) {
      const ci = Math.round((pkt[n] - X0) / C), cj = Math.round((pkt[n + 2] - zU) / C), y = pkt[n + 1] + 0.03;
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) if (i >= 0 && i <= NX && j >= 0 && j <= NZ && h[at(i, j)] < y) h[at(i, j)] = y;
    }
    const gx = 1.4 * C, gd = 1.4 * C * Math.SQRT2;   // Fall des Tuchs (Gefälle 1,4)
    for (let r = 0; r < 2; r++) {
      for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { let v = h[at(i, j)]; if (i) v = Math.max(v, h[at(i - 1, j)] - gx); if (j) v = Math.max(v, h[at(i, j - 1)] - gx); if (i && j) v = Math.max(v, h[at(i - 1, j - 1)] - gd); if (j && i < NX) v = Math.max(v, h[at(i + 1, j - 1)] - gd); h[at(i, j)] = v; }
      for (let j = NZ; j >= 0; j--) for (let i = NX; i >= 0; i--) { let v = h[at(i, j)]; if (i < NX) v = Math.max(v, h[at(i + 1, j)] - gx); if (j < NZ) v = Math.max(v, h[at(i, j + 1)] - gx); if (i < NX && j < NZ) v = Math.max(v, h[at(i + 1, j + 1)] - gd); if (j < NZ && i) v = Math.max(v, h[at(i - 1, j + 1)] - gd); h[at(i, j)] = v; }
    }
    for (let r = 0; r < 5; r++) { const q = h.slice(); for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { let su = 0, n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = i + a, jj = j + b; if (ii >= 0 && ii <= NX && jj >= 0 && jj <= NZ) { su += q[at(ii, jj)]; n++; } } h[at(i, j)] = su / n; } }
    const H = (x, z) => {   // bilinear
      const fx = Math.min(NX - 1e-4, Math.max(0, (x - X0) / C)), fz = Math.min(NZ - 1e-4, Math.max(0, (z - zU) / C)), i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j;
      return (h[at(i, j)] * (1 - a) + h[at(i + 1, j)] * a) * (1 - b) + (h[at(i, j + 1)] * (1 - a) + h[at(i + 1, j + 1)] * a) * b;
    };
    // Bogenlänge entlang einer Linie ab dem Anfang: liefert die Stelle, an der die Länge s verbraucht ist
    const S = 0.01, bogen = (f, smax) => { const xs = [0], ss = [0]; let s = 0, y0 = f(0); for (let t = S; s < smax && t < 3; t += S) { const y = f(t); s += Math.hypot(S, y - y0); y0 = y; xs.push(t); ss.push(s); } return u => { let k = 1; while (k < ss.length - 1 && ss[k] < u) k++; const a = (u - ss[k - 1]) / Math.max(1e-6, ss[k] - ss[k - 1]); return xs[k - 1] + (xs[k] - xs[k - 1]) * Math.min(1, a); }; };
    // was mehr als 30 cm hinter die Füße reicht, ist untergeschlagen: sichtbare Länge = Bogenlänge über den Körper bis dorthin
    let DL = 0; { const t1 = Math.min(L - 0.05, zOben - zFuss + 0.3); let y0 = H(xm, zOben); for (let t = S; t <= t1; t += S) { const y = H(xm, zOben - t); DL += Math.hypot(S, y - y0); y0 = y; } DL = Math.min(DECKE_L, DL); }
    const MU = 56, MV = 76, g = new THREE.PlaneGeometry(1, 1, MU, MV), p = g.attributes.position;
    const zz = n => { const t = Math.sin(n * 12.9898 + (this.figName.length || 1) * 78.233) * 43758.5453; return t - Math.floor(t); };
    const knicke = Array.from({ length: 10 }, (_, n) => ({ w: zz(n) * Math.PI, f: 14 + 30 * zz(n + 10), ph: zz(n + 20) * 6.28, a: 0.0015 + 0.004 * zz(n + 30) }));
    // Länge: je Spalte vom Schulterrand zu den Füßen; Breite: je Reihe von der Körpermitte nach beiden Seiten
    const spalten = Array.from({ length: MU + 1 }, (_, i) => { const x = xm + DECKE_B * (0.5 - i / MU); return bogen(t => H(x, zOben - t), DL); });
    for (let j = 0; j <= MV; j++) {
      const v = DL * j / MV, zMitte = zOben - spalten[MU / 2](v);
      const rechts = bogen(t => H(xm + t, zMitte), DECKE_B / 2), links = bogen(t => H(xm - t, zMitte), DECKE_B / 2);
      for (let i = 0; i <= MU; i++) {
        const u = DECKE_B * (0.5 - i / MU), x = u >= 0 ? xm + rechts(u) : xm - links(-u), z = zOben - spalten[i](v), y0 = H(x, z);
        let kn = 0; for (const q of knicke) kn += q.a * Math.abs(Math.sin((u * Math.cos(q.w) + v * Math.sin(q.w)) * q.f + q.ph));   // Knicke im Stoff (wandern mit der Folie)
        p.setXYZ(j * (MU + 1) + i, x, Math.max(0.008, y0 + kn * Math.min(1, Math.max(0.3, y0 / 0.06)) - 0.004), z);
      }
    }
    g.computeVertexNormals(); this.decke.geometry.dispose(); this.decke.geometry = g;
  }
  // im Sitzen: Folie als Umhang um Schultern und Rücken, vorn offen (Ringe um die Rumpfachse der Puppe, unten weiter)
  umhangLegen() {
    const T = this.teile, k = this.koerper, zS = T.oaL.position.z, sw = Math.abs(T.oaL.position.x), NU = 48, NH = 18, offen = 0.85;
    const g = new THREE.PlaneGeometry(1, 1, NU, NH), p = g.attributes.position, M4 = new THREE.Matrix4().compose(k.position, k.quaternion, k.scale);
    const zz = n => { const t = Math.sin(n * 12.9898 + 3.1) * 43758.5453; return t - Math.floor(t); };
    for (let j = 0; j <= NH; j++) for (let i = 0; i <= NU; i++) {
      const t = j / NH, u = i / NU, q = offen + (Math.PI * 2 - 2 * offen) * u + Math.PI / 2;   // q: um die Achse, vorn (+y) bleibt offen
      const z = zS + 0.13 - t * (zS + 0.2 + 0.05 * Math.sin(u * 11 + 1.3) + 0.03 * Math.sin(u * 23)), hals = Math.max(0, 1 - t * 4), rx = (sw + 0.1) * (1 - 0.55 * hals) + 0.14 * t * t, ry = 0.17 * (1 - 0.35 * hals) + 0.1 * t * t;
      const kn = 0.012 * Math.abs(Math.sin(u * 37 + zz(1) * 6)) + 0.01 * Math.abs(Math.sin(u * 23 - t * 9 + zz(2) * 6)) + 0.006 * Math.abs(Math.sin(u * 61 + t * 17)) + 0.035 * Math.sin(u * 9 + zz(3)) * t;
      const v = new THREE.Vector3(Math.cos(q) * (rx + kn), Math.sin(q) * (ry + kn), z - (zS + 0.13) * 0 + 0.012 * Math.sin(u * 15) * t).applyMatrix4(M4);
      p.setXYZ(j * (NU + 1) + i, v.x, Math.max(0.01, v.y), v.z);
    }
    g.computeVertexNormals(); this.decke.geometry.dispose(); this.decke.geometry = g;
  }
  markenWeg() { for (const m of this.angehaengt ?? []) m.removeFromParent(); this.angehaengt = []; }
  anhaengen(teil, t, mesh, p) {
    const gr = this.teile[teil]; if (!gr) return;
    if (p) { mesh.position.set(...p); if (this.fig && teil === 'rumpf') mesh.position.y += this.fig.tarn ? 0.05 : 0.025; }   // Brust der Figur (Weste) liegt höher als der Kasten
    else mesh.position.set(0, 0, -gr.userData.l * t);
    (this.fig && this.halter?.[teil] || gr).add(mesh); this.angehaengt.push(mesh);
  }
  // z: { pose, wunde, blutet, verband, tq, polster, decke, aed, seal, brand, splitter, tarn } (gemeinsam/erstehilfe.mjs FAELLE[].puppen)
  setzen(z) {
    const neu = JSON.stringify(z); if (neu === this.zustand) return; const alt = this.zustand ? JSON.parse(this.zustand) : null; this.zustand = neu;
    this.kleiden(!!z.tarn); this.stellen(z.pose); this.markenWeg();
    const W = WUNDEN[z.wunde];
    if (W) {
      const gr = this.teile[W.teil], r = (gr.userData.r ?? 0.1) + 0.006;
      const fleck = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), z.brand ? M.brand : M.wunde);
      if (W.p) { fleck.scale.set(0.05, 0.02, 0.05); this.anhaengen(W.teil, 0, fleck, W.p); }
      else { fleck.scale.set(r * (z.brand ? 1.05 : 0.7), r * 1.02, z.brand ? 0.12 : 0.05); fleck.position.y = 0.01; this.anhaengen(W.teil, W.t, fleck); }
      if (z.verband || z.polster) {
        const band = W.p ? new THREE.Mesh(kasten(0.13, 0.03, 0.13), M.weiss) : new THREE.Mesh(new THREE.CylinderGeometry(r + 0.012, r + 0.012, z.polster && !z.verband ? 0.06 : 0.12, 12).rotateX(Math.PI / 2), M.weiss);
        if (W.p) this.anhaengen(W.teil, 0, band, [W.p[0], W.p[1] + 0.01, W.p[2]]); else this.anhaengen(W.teil, W.t, band);
        if (z.polster && !W.p) { const pad = new THREE.Mesh(kasten(0.1, 0.05, 0.1), M.weiss); this.anhaengen(W.teil, W.t, pad); pad.position.y = r + 0.02; }
      }
      if (z.splitter) { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 0.32, 6), M.holz); this.anhaengen(W.teil, W.t, s); s.position.y = r + 0.14; s.rotation.x = 0.35; }
      if (z.tq && W.tq) { const [teil, t] = W.tq, rr = (this.teile[teil].userData.r ?? 0.08) + 0.012; this.anhaengen(teil, t, new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.05, 12).rotateX(Math.PI / 2), M.schwarz)); }
      if (z.seal) { const s = new THREE.Mesh(kasten(0.12, 0.012, 0.12), M.weiss); this.anhaengen('rumpf', 0, s, [W.p?.[0] ?? -0.09, 0.115, W.p?.[2] ?? 0.33]); }
    }
    if (z.aed) {
      for (const p of [[0.1, 0.115, 0.45], [-0.13, 0.115, 0.15]]) this.anhaengen('rumpf', 0, new THREE.Mesh(kasten(0.09, 0.012, 0.13), M.gelb), p);   // unter dem rechten Schlüsselbein, links seitlich
      const geraet = new THREE.Mesh(kasten(0.25, 0.1, 0.3), M.aed); this.anhaengen('rumpf', 0, geraet, [-0.42, -0.06, 0.3]);
    }
    this.decke.visible = !!z.decke; if (z.decke) this.deckeLegen(z.pose);
    this.blutet = !!(W && z.blutet && !z.verband && !z.tq && !z.polster);
    if (!alt || alt.wunde !== z.wunde || alt.pose !== z.pose) this.lacheR = this.blutet ? 0.15 : 0;
    this.lache.visible = !!(W && z.blutet);
  }
}

// Tafel: Brett auf zwei Pfosten, vorn das Schild, hinten grau
function tafelBild() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 352; const g = c.getContext('2d');
  g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, 512, 352); g.strokeStyle = '#c8141c'; g.lineWidth = 10; g.strokeRect(5, 5, 502, 342);
  g.fillStyle = '#c8141c'; g.fillRect(40, 40, 30, 90); g.fillRect(10, 70, 90, 30);
  g.fillStyle = '#1b1b1b'; g.font = 'bold 58px sans-serif'; g.fillText('ERSTE HILFE', 120, 105);
  g.font = '30px sans-serif'; g.fillText('Ausbildung mit Abzeichen', 120, 150);
  g.font = 'bold 28px sans-serif'; g.fillStyle = '#555'; g.fillText('Bürger · Bronze · Silber · Gold', 40, 225);
  g.fillStyle = '#c8141c'; g.font = 'bold 34px sans-serif'; g.fillText('Taste E: Übung beginnen', 40, 300);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Buchstaben A, B, C über den Puppen (mehrere Verwundete)
function schild(text) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill(); g.fillStyle = '#111'; g.font = 'bold 40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 32, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false })); s.scale.set(0.35, 0.35, 1); s.renderOrder = 5; return s;
}

const GRUND = [{ pose: 'ruecken' }, { pose: 'seite' }, { pose: 'sitzen' }];   // ohne Übung: drei Lagen zum Anschauen

export class ErsteHilfeStation {
  // k: { scene, gelaende }
  constructor(k) { Object.assign(this, k); this.gruppe = null; this.platz = null; this.puppen = []; this.schilder = []; this.uebung = null; }
  // m = 'stand'-Nachricht: m.eh = { tafel: { x, z, w }, puppen: [{ x, z, w }] } oder null
  setzen(eh) {
    if (!eh || this.platz) return;
    this.platz = eh; const g = this.gruppe = new THREE.Group(); g.name = 'erstehilfe'; this.scene.add(g);
    const h = (x, z) => this.gelaende.hoeheAn(x, z, 0);
    // Tafel
    const t = eh.tafel, tafel = new THREE.Group(); tafel.position.set(t.x, h(t.x, t.z), t.z); tafel.rotation.y = t.w; g.add(tafel);
    const brett = new THREE.Mesh(kasten(1.6, 1.1, 0.05), [M.holz, M.holz, M.holz, M.holz, new THREE.MeshLambertMaterial({ map: tafelBild() }), new THREE.MeshLambertMaterial({ color: 0x8a8f86 })]);
    brett.position.y = 1.75; tafel.add(brett);
    for (const x of [-0.7, 0.7]) { const p = new THREE.Mesh(kasten(0.08, 2.3, 0.08), M.holz); p.position.set(x, 1.15, -0.06); tafel.add(p); }
    tafel.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // Puppen
    for (const [i, p] of eh.puppen.entries()) {
      const pu = new Puppe(), y = h(p.x, p.z); pu.gruppe.position.set(p.x, y, p.z); pu.gruppe.rotation.y = p.w; g.add(pu.gruppe);
      pu.lache.position.set(p.x, y + 0.02, p.z); g.add(pu.lache);
      const s = schild('ABC'[i]); s.position.set(p.x, y + 1.1, p.z); s.visible = false; g.add(s); this.schilder.push(s);
      pu.setzen(GRUND[i]); this.puppen.push(pu); this.figurWaehlen(pu, GRUND[i], 'grund' + i);
    }
  }
  // passende Spielfigur laden (einmal je Name, danach aus dem Zwischenspeicher von figurLaden)
  figurWaehlen(pu, z, schluessel) {
    const name = figurFuer(z, schluessel); if (pu.figWunsch === name) return; pu.figWunsch = name;
    figurLaden(name).then(d => { if (pu.figWunsch === name && d) pu.figurSetzen(name, d); }).catch(() => {});
  }
  // Übung (uebungAusgabe des Servers) oder null: eine Puppe (Fälle mit einem Verwundeten) liegt in der Mitte, die anderen sind weg; drei = A, B, C
  uebungZeigen(a) {
    if (!this.platz) return;
    const liste = a?.fall?.puppen, namen = a?.fall?.namen;
    this.puppen.forEach((pu, i) => {
      const z = !liste ? GRUND[i] : liste.length === 1 ? (i === 1 ? liste[0] : null) : liste[i];
      pu.fallIndex = liste ? (liste.length === 1 ? 0 : i) : null;
      pu.gruppe.visible = !!z; if (z) { pu.setzen(z); this.figurWaehlen(pu, z, liste ? a.fall.id + i : 'grund' + i); } else pu.lache.visible = false;
      this.schilder[i].visible = !!(z && namen?.[i]);
    });
  }
  // je Bild: Blutlachen wachsen, solange es blutet (unter der Wunde)
  aktualisieren(dt) {
    if (!this.platz) return;
    const v = new THREE.Vector3();
    for (const pu of this.puppen) {
      if (!pu.lache.visible) continue;
      if (pu.blutet) pu.lacheR = Math.min(0.75, pu.lacheR + dt * 0.04);
      const W = WUNDEN[JSON.parse(pu.zustand)?.wunde]; if (!W) continue;
      (pu.fig && pu.halter?.[W.teil] || pu.teile[W.teil]).localToWorld(W.p ? v.set(...W.p) : v.set(0, 0, -pu.teile[W.teil].userData.l * W.t));
      pu.lache.position.x = v.x; pu.lache.position.z = v.z; pu.lache.scale.setScalar(Math.max(0.12, pu.lacheR));
    }
  }
  // Klick in die Szene (Raycaster): { p (Index im Fall), zone } der getroffenen Figur oder null
  zoneBei(ray) {
    let best = null;
    for (const pu of this.puppen) {
      if (!pu.gruppe.visible || pu.fallIndex == null) continue;
      const ziel = pu.fig ? pu.fig.szene : pu.koerper;
      const t = ray.intersectObject(ziel, true).find(h => h.object.visible !== false);
      if (t && (!best || t.distance < best.d)) best = { d: t.distance, p: pu.fallIndex, zone: pu.zoneBei(t.point) };
    }
    return best && { p: best.p, zone: best.zone };
  }
  naheTafel(x, z, r) { const t = this.platz?.tafel; return !!t && Math.hypot(x - t.x, z - t.z) <= r; }
}
