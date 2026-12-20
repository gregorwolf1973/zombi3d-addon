// 20.12. Gregor: „Das Fadenkreuz wegmachen und bei jeder Waffe mit Visier zielen“. Kimme und Korn, Rotpunkt und Perlkorn als Teile am Ego-Modell (Modellrahmen: Lauf +x,
// oben +y, rechts +z, Meter vor der Skalierung aus egolage.json). Zwei Marken je Waffe (hinten, vorn) bilden die Visierlinie; beim Zielen dreht und schiebt
// visierAusrichten() die ganze Ego-Waffe so, dass diese Linie genau durch die Bildmitte läuft (Ego-Kamera im Ursprung, Blick −z). Dorthin fliegt auch der Schuss.
// Pistole: Kimme und Korn mit drei weißen Punkten · G95: Holo-Visier (client/holovisier.mjs) · AK-74: offene Kimme,
// Korn im Ring · PKM, MG3: Kimme und Korn des Modells · Schrot: Laufschiene mit Perlkorn · Armbrust: kleiner offener Rotpunkt. G22, RPG-7, Panzerfaust und Fernglas haben
// ihre Zielfernrohre (client/visier.mjs), Nahkampfwaffen kein Visier. Touchgeräte behalten das Fadenkreuz (client/waffenklient.mjs).
import * as THREE from 'three';
import { holoAnbauen, augenWert } from './holovisier.mjs';

// augen: Abstand der hinteren Marke vor dem Auge beim Zielen (m, Ego-Szene)
export const VISIERE = {
  pistole: { kimme: { x: 0.006, y: 0.072, h: 0.009, breit: 0.024, spalt: 0.0038, tiefe: 0.006 }, korn: { x: 0.163, y: 0.07, h: 0.012, breit: 0.0036 }, punkte: true, augen: 0.40 },
  gewehr: { holo: { x: 0.058, schiene: 0.107 }, augen: 0.1 },   // 20.12. Holo-Visier (client/holovisier.mjs): x = hinteres Ende auf der Schiene, augen = Auge → hinteres Holo-Glas
  armbrust: { offen: { x0: 0.09, x1: 0.13, schiene: 0.156, achse: 0.212 }, augen: 0.3 },
  schrot: { schiene: { x0: 0.22, x1: 0.665, y0: 0.088, y1: 0.101 }, perle: { x: 0.671, y: 0.101, r: 0.0034 }, hinten: { x: 0.1, y: 0.108 }, augen: 0.28 },
  ak: { kimme: { x: 0.252, y: 0.1505, h: 0.0085, breit: 0.02, spalt: 0.0032, tiefe: 0.008 }, korn: { x: 0.559, y: 0.1509, h: 0.005, breit: 0.0026, ohneSockel: true }, augen: 0.26 },   // 20.12.: Modell hat Kimmenklotz ohne Kerbe und Kornschutzohren ohne Pfosten → Kimme auf den Klotz, Pfosten zwischen die Ohren
  pkm: { modell: { hinten: [0.1167, 0.1383, 0.0073], vorn: [0.752, 0.1293, 0.0073] }, augen: 0.26 },   // 20.12. Gregor: Kimme und Korn hat das Modell selbst (Kimmenblatt mit 2,8-mm-Kerbe, Korn zwischen Schutzohren): Linie Kerbe oben → Kornspitze
  mg3: { modell: { hinten: [0.2625, 0.1492, 0.03635], vorn: [0.713, 0.1484, 0.03635] }, augen: 0.26 },   // 20.12.: Kimme (V-Kerbe 3,5 mm) und Kornpfosten des Modells; Modell ist um z 3,6 cm versetzt
};
export const hatVisier = art => !!VISIERE[art];
const PUNKT_WINKEL = 0.0048;   // Rotpunkt: Halbmesser als Winkel (rad), gut sichtbar wie im Spiel üblich (echt 1–2 MOA)

let _mat = null;
const mat = () => _mat ??= {
  dunkel: new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.62, metalness: 0.2 }),
  dunkelInnen: new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.8, metalness: 0.1, side: THREE.DoubleSide }),
  weiss: new THREE.MeshBasicMaterial({ color: 0xf2f2e6 }),
  glas: new THREE.MeshBasicMaterial({ color: 0x7fa0a8, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
  punkt: new THREE.MeshBasicMaterial({ color: 0xff2a14, depthWrite: false }),
  schein: new THREE.MeshBasicMaterial({ color: 0xff3018, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }),
  messing: new THREE.MeshStandardMaterial({ color: 0xe6cc84, roughness: 0.35, metalness: 0.1, emissive: 0x2a2010 }),
};
const kasten = (g, m, x0, x1, y0, y1, z0, z1) => { const b = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m); b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.add(b); return b; };
// Scheibe mit Blick zum Auge (−x)
const scheibe = (g, m, r, x, y, z, seg = 20) => { const s = new THREE.Mesh(new THREE.CircleGeometry(r, seg).rotateY(-Math.PI / 2), m); s.position.set(x, y, z); g.add(s); return s; };
const marke = (g, name, x, y, z = 0) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); g.add(o); return o; };

// Kimme: zwei Blätter mit Kerbe dazwischen, Grundsteg bis 40 % der Höhe
function kimme(g, k, m, punkte) {
  const bw = (k.breit - k.spalt) / 2, x0 = k.x - k.tiefe / 2, x1 = k.x + k.tiefe / 2, top = k.y + k.h;
  for (const s of [-1, 1]) {
    kasten(g, m.dunkel, x0, x1, k.y, top, s * k.spalt / 2, s * (k.spalt / 2 + bw));
    if (punkte) scheibe(g, m.weiss, Math.min(bw * 0.3, 0.0014), x0 - 0.0002, k.y + k.h * 0.55, s * (k.spalt / 2 + bw / 2), 12);
  }
  kasten(g, m.dunkel, x0, x1, k.y - 0.004, k.y + k.h * 0.4, -k.breit / 2, k.breit / 2);
}
// Korn: Pfosten, wahlweise im Ring (AK) oder mit Schutzohren (PKM)
function korn(g, k, m, punkte) {
  const top = k.y + k.h;
  kasten(g, m.dunkel, k.x - 0.002, k.x + 0.002, k.y, top, -k.breit / 2, k.breit / 2);
  if (!k.ohneSockel) kasten(g, m.dunkel, k.x - 0.006, k.x + 0.006, k.y - 0.004, k.y + 0.002, -0.006, 0.006);   // Sockel
  if (punkte) scheibe(g, m.weiss, Math.min(k.breit * 0.38, 0.0014), k.x - 0.0022, top - 0.0028, 0, 12);
  if (k.ring) {
    const bogen = Math.PI * 1.45, ring = new THREE.Mesh(new THREE.TorusGeometry(k.ring, 0.0013, 6, 28, bogen).rotateZ(-Math.PI / 2 + (2 * Math.PI - bogen) / 2).rotateY(Math.PI / 2), m.dunkel);
    ring.position.set(k.x, k.y + 0.002, 0); g.add(ring);
  }
  if (k.ohren) for (const s of [-1, 1]) kasten(g, m.dunkel, k.x - 0.003, k.x + 0.003, k.y, top + 0.002, s * k.ohren, s * (k.ohren + 0.0025));
}
function punktSetzen(g, m, x, y, abstand) {
  const rp = abstand * PUNKT_WINKEL, p = scheibe(g, m.punkt, rp, x, y, 0, 16), s = scheibe(g, m.schein, rp * 2.6, x + 0.0004, y, 0, 20);
  p.renderOrder = 4; s.renderOrder = 3; p.name = 'rotpunkt';
}
// offener Kleinst-Rotpunkt (Armbrust): Sockel, Stütze, Fenster mit Rahmen
function offen(g, o, m, skala, augen) {
  const b = 0.026, h = 0.022, top = o.achse + h / 2, unten = o.achse - h / 2 - 0.003;
  kasten(g, m.dunkel, o.x0, o.x1, o.schiene, o.schiene + 0.008, -0.013, 0.013);
  kasten(g, m.dunkel, o.x0 + 0.004, o.x1 - 0.004, o.schiene + 0.008, unten, -0.007, 0.007);
  kasten(g, m.dunkel, o.x0, o.x1, unten, unten + 0.004, -b / 2 - 0.002, b / 2 + 0.002);
  for (const s of [-1, 1]) kasten(g, m.dunkel, o.x1 - 0.004, o.x1, unten, top, s * b / 2, s * (b / 2 + 0.0025));
  kasten(g, m.dunkel, o.x1 - 0.004, o.x1, top, top + 0.0025, -b / 2 - 0.0025, b / 2 + 0.0025);
  const glas = new THREE.Mesh(new THREE.PlaneGeometry(b, h).rotateY(-Math.PI / 2), m.glas); glas.position.set(o.x1 - 0.002, o.achse, 0); g.add(glas);
  punktSetzen(g, m, o.x1 - 0.003, o.achse, (augen + (o.x1 - 0.003 - o.x0) * skala) / skala);
}
// Visier an das Ego-Modell bauen (einmal je Modell); skala = Skalierung aus egolage.json. Ergebnis in obj.userData.visier: { hinten, vorn, augen }
export function visierAnbauen(obj, art, skala = 1) {
  const v = VISIERE[art]; if (!v || !obj || obj.userData.visier) return obj?.userData.visier ?? null;
  const m = mat(), g = new THREE.Group(); g.name = 'visier'; obj.add(g);
  let hinten, vorn, holo = null;
  if (v.kimme) { kimme(g, v.kimme, m, v.punkte); korn(g, v.korn, m, v.punkte); hinten = marke(g, 'vis_hinten', v.kimme.x, v.kimme.y + v.kimme.h); vorn = marke(g, 'vis_vorn', v.korn.x, v.korn.y + v.korn.h); }
  else if (v.modell) { hinten = marke(g, 'vis_hinten', ...v.modell.hinten); vorn = marke(g, 'vis_vorn', ...v.modell.vorn); }   // Visier des Modells, nichts anbauen
  else if (v.holo) { holo = holoAnbauen(g, v.holo, obj); hinten = marke(g, 'vis_hinten', holo.hintenX, holo.ya); vorn = marke(g, 'vis_vorn', holo.vornX, holo.ya); }
  else if (v.offen) { const o = v.offen; offen(g, o, m, skala, v.augen); hinten = marke(g, 'vis_hinten', o.x0, o.achse); vorn = marke(g, 'vis_vorn', o.x1, o.achse); }
  else if (v.schiene) {
    const s = v.schiene, p = v.perle;
    kasten(g, m.dunkel, s.x0, s.x1, s.y0, s.y1, -0.0045, 0.0045);
    const perle = new THREE.Mesh(new THREE.SphereGeometry(p.r, 12, 8), m.messing); perle.position.set(p.x, p.y + p.r, 0); g.add(perle);
    hinten = marke(g, 'vis_hinten', v.hinten.x, v.hinten.y); vorn = marke(g, 'vis_vorn', p.x, p.y + p.r * 1.05);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  const vis = { hinten, vorn, augen: v.augen, augen0: v.augen, holo, gruppe: g, oben: new THREE.Vector3(0, 1, 0), laenge: hinten.position.distanceTo(vorn.position) };
  if (holo) Object.defineProperty(vis, 'augen', { get: () => augenWert(vis), enumerable: true });   // G95: Testmenü-Regler Augenabstand
  return (obj.userData.visier = vis);
}

// Animierte Ego-Pakete (egopaket.mjs) mit eigenem Modell (Pistole): Visierlinie aus der Vermessung des Waffennetzes im Rahmen des Waffenknochens kn
// (w aus waffeVermessen: hinten, vorn, oben, Punkte), dazu drei weiße Punkte. lang = echte Länge der Waffe (m) für die Größe der Punkte.
export function visierAusMessung(kn, w, art, lang = 0.2) {
  const v = VISIERE[art]; if (!v || !w?.oben || !w.pts?.length) return null;
  const lauf = w.vorn.clone().sub(w.hinten), L = lauf.length(); lauf.divideScalar(L);
  const oben = w.oben, rechts = new THREE.Vector3().crossVectors(lauf, oben).normalize(), d = new THREE.Vector3();
  const spitze = (a, b) => { let best = null, bh = -Infinity; for (const p of w.pts) { d.subVectors(p, w.hinten); const s = d.dot(lauf) / L; if (s < a || s > b || Math.abs(d.dot(rechts)) > L * 0.03) continue; const h = d.dot(oben); if (h > bh) { bh = h; best = s; } } return best == null ? null : { s: best, h: bh }; };
  const hi = spitze(0.04, 0.3), vo = spitze(0.85, 0.995); if (!hi || !vo) return null;
  const ort = (s, h) => w.hinten.clone().addScaledVector(lauf, s * L).addScaledVector(oben, h);
  const g = new THREE.Group(); g.name = 'visier'; kn.add(g);
  const mk = p => { const o = new THREE.Object3D(); o.position.copy(p); g.add(o); return o; };
  const hinten = mk(ort(hi.s, hi.h)), vorn = mk(ort(vo.s, vo.h));
  if (v.punkte) {   // Einheiten des Knochens je Meter
    const upm = L / lang, r = 0.0011 * upm, m = mat(), kugel = new THREE.SphereGeometry(r, 10, 6);
    for (const [p, quer] of [[ort(vo.s, vo.h - 0.0026 * upm), 0], [ort(hi.s, hi.h - 0.003 * upm), -0.0052], [ort(hi.s, hi.h - 0.003 * upm), 0.0052]]) {
      const k = new THREE.Mesh(kugel, m.weiss); k.position.copy(p).addScaledVector(rechts, quer * upm).addScaledVector(lauf, -r); k.frustumCulled = false; g.add(k);
    }
  }
  return { hinten, vorn, augen: v.augen, gruppe: g, oben: oben.clone(), laenge: hinten.position.distanceTo(vorn.position) / upm0(L, lang) };
}
const upm0 = (L, lang) => L / lang;   // Einheiten des Knochens je Meter

// Ausrichten: halter (Kind der Ego-Szene, Kamera im Ursprung mit Blick −z) so drehen und schieben, dass die Visierlinie hinten → vorn auf der Blickachse liegt,
// die hintere Marke `augen` m vor dem Auge (in der Größe des Modells: Pakete sind anders skaliert), ohne Verkanten (vis.oben = Modell-oben im Rahmen der Marken). w = Anteil 0..1 (Zielen). Liefert die Korrektur als Matrix (aus = Ziel).
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _o = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _wq = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _t = new THREE.Matrix4(), _id = new THREE.Quaternion(), MINUS_Z = new THREE.Vector3(0, 0, -1), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);
export function visierKorrektur(vis, w, aus = new THREE.Matrix4()) {
  vis.hinten.getWorldPosition(_a); vis.vorn.getWorldPosition(_b);
  const s = vis.laenge ? _a.distanceTo(_b) / vis.laenge : 1;
  _d.subVectors(_b, _a).normalize(); _q.setFromUnitVectors(_d, MINUS_Z);
  _o.copy(vis.oben ?? Y).applyQuaternion(vis.hinten.getWorldQuaternion(_wq)).applyQuaternion(_q);   // Modell-oben nach der ersten Drehung
  _q2.setFromAxisAngle(Z, -Math.atan2(-_o.x, _o.y)); _q.premultiply(_q2);
  _qw.copy(_id).slerp(_q, w);
  _b.set(0, 0, -vis.augen * s).sub(_a).multiplyScalar(w).add(_a);   // Ziel der hinteren Marke
  return aus.makeTranslation(_b.x, _b.y, _b.z).multiply(_m.makeRotationFromQuaternion(_qw)).multiply(_t.makeTranslation(-_a.x, -_a.y, -_a.z));
}
// Korrektur k (aus visierKorrektur) auf einen Halter in der Ego-Szene anwenden
export function korrekturAnwenden(halter, k) {
  halter.updateMatrix(); _m.multiplyMatrices(k, halter.matrix).decompose(halter.position, halter.quaternion, halter.scale);
}
