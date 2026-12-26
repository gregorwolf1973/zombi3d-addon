// 20.12. Gregor: „Das Fadenkreuz wegmachen und bei jeder Waffe mit Visier zielen“. Kimme und Korn, Rotpunkt und Perlkorn als Teile am Ego-Modell (Modellrahmen: Lauf +x,
// oben +y, rechts +z, Meter vor der Skalierung aus egolage.json). Zwei Marken je Waffe (hinten, vorn) bilden die Visierlinie; beim Zielen dreht und schiebt
// visierAusrichten() die ganze Ego-Waffe so, dass diese Linie genau durch die Bildmitte läuft (Ego-Kamera im Ursprung, Blick −z). Dorthin fliegt auch der Schuss.
// Pistole: Kimme und Korn mit drei weißen Punkten · G95: Holo-Visier (client/holovisier.mjs) · AK-74: offene Kimme,
// Korn im Ring · PKM, MG3: Kimme und Korn des Modells · Schrot: Laufschiene mit Perlkorn · Armbrust: kleiner offener Rotpunkt. G22, RPG-7, Panzerfaust und Fernglas haben
// ihre Zielfernrohre (client/visier.mjs), Nahkampfwaffen kein Visier. Touchgeräte behalten das Fadenkreuz (client/waffenklient.mjs).
import * as THREE from 'three';
import { holoAnbauen, holoLicht, augenWert } from './holovisier.mjs';
import { GL40_VISIER, gl40Stellen } from './gl40modell.mjs';
import { VISIER_WEITE, visierWinkel } from '../gemeinsam/waffen.mjs';

// augen: Abstand der hinteren Marke vor dem Auge beim Zielen (m, Ego-Szene)
export const VISIERE = {
  pistole: { kimme: { x: 0.006, y: 0.072, h: 0.009, breit: 0.024, spalt: 0.0038, tiefe: 0.006 }, korn: { x: 0.163, y: 0.07, h: 0.012, breit: 0.0036 }, punkte: true, augen: 0.40 },
  gewehr: { holo: { x: 0.058, schiene: 0.107 }, augen: 0.1 },   // 20.12. Holo-Visier (client/holovisier.mjs): x = hinteres Ende auf der Schiene, augen = Auge → hinteres Holo-Glas
  armbrust: { offen: { x0: 0.09, x1: 0.13, schiene: 0.156, achse: 0.212 }, augen: 0.3 },
  schrot: { schiene: { x0: 0.22, x1: 0.665, y0: 0.088, y1: 0.101 }, perle: { x: 0.671, y: 0.101, r: 0.0034 }, hinten: { x: 0.1, y: 0.108 }, augen: 0.28 },
  ak: { kimme: { x: 0.252, y: 0.1505, h: 0.0085, breit: 0.02, spalt: 0.0032, tiefe: 0.008 }, korn: { x: 0.559, y: 0.1509, h: 0.005, breit: 0.0026, ohneSockel: true }, augen: 0.26 },   // 20.12.: Modell hat Kimmenklotz ohne Kerbe und Kornschutzohren ohne Pfosten → Kimme auf den Klotz, Pfosten zwischen die Ohren
  pkm: { modell: { hinten: [0.1167, 0.1383, 0.0073], vorn: [0.752, 0.1293, 0.0073] }, augen: 0.26 },   // 20.12. Gregor: Kimme und Korn hat das Modell selbst (Kimmenblatt mit 2,8-mm-Kerbe, Korn zwischen Schutzohren): Linie Kerbe oben → Kornspitze
  mg3: { modell: { hinten: [0.2625, 0.1492, 0.03635], vorn: [0.713, 0.1484, 0.03635] }, augen: 0.26 },   // 20.12.: Kimme (V-Kerbe 3,5 mm) und Kornpfosten des Modells; Modell ist um z 3,6 cm versetzt
  // 22.12. Gregor: Zieloptik ZO 4x30i (138,5 mm, Augenabstand 65 mm) auf der Schiene (Oberkante 0,166 m, vermessen), Bild client/visier.mjs zo4x30.
  // 25.12. Gregor: „den viereckigen Teil entfernen, ja, komplett“ – der Rotpunkt obendrauf ist samt seiner Schiene und der Stufe ×1,2 weg
  mg5: { zo: { x0: 0.0, x1: 0.1385, schiene: 0.166, achse: 0.21 }, augen: 0.065 },
  gl40: { grapi: GL40_VISIER, augen: 0.22 },   // 25.12. Granatpistole: Klappkimme und Leitervisier des Modells, Stufe = Entfernung (gemeinsam/waffen.mjs VISIER_WEITE)
};
// 25.12. AK-74 mit GP-30: als Gewehr Kimme und Korn der AK. Für den Granatwerfer klappt auf dem Kimmenblock eine Leiter hoch, deren Schieber die Kimme auf die gewählte Entfernung hebt
// (Korn der AK bleibt vorn). Das echte Klappvisier der GP-30 sitzt seitlich am Werfer; von dort verdeckte das Gewehr im Bild die halbe Sicht.
VISIERE.akgp = VISIERE.ak;
{ const K = VISIERE.ak.korn, x = 0.236, top = K.y + K.h; VISIERE.gp30 = { korn: K, leiter: { x, fuss: 0.147, halb: 0.0088, kornX: K.x, kornY: top, hoehen: VISIER_WEITE.gp30.map((_, i) => top + (K.x - x) * Math.tan(visierWinkel('gp30', i))) }, augen: 0.27 }; }
export const hatVisier = art => !!VISIERE[art];
const PUNKT_WINKEL = 0.0048;   // Rotpunkt: Halbmesser als Winkel (rad), gut sichtbar wie im Spiel üblich (echt 1–2 MOA)

const GLAS = 0x7fa0a8, SCHEIN = 0.32;
let _mat = null;
const mat = () => _mat ??= {
  dunkel: new THREE.MeshStandardMaterial({ color: 0x1a1b1d, roughness: 0.62, metalness: 0.2 }),
  dunkelInnen: new THREE.MeshStandardMaterial({ color: 0x101112, roughness: 0.8, metalness: 0.1, side: THREE.DoubleSide }),
  weiss: new THREE.MeshBasicMaterial({ color: 0xf2f2e6 }),
  glas: new THREE.MeshBasicMaterial({ color: GLAS, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
  punkt: new THREE.MeshBasicMaterial({ color: 0xff2a14, depthWrite: false }),
  schein: new THREE.MeshBasicMaterial({ color: 0xff3018, transparent: true, opacity: SCHEIN, blending: THREE.AdditiveBlending, depthWrite: false }),
  messing: new THREE.MeshStandardMaterial({ color: 0xe6cc84, roughness: 0.35, metalness: 0.1, emissive: 0x2a2010 }),
  gummi: new THREE.MeshStandardMaterial({ color: 0x23251f, roughness: 0.92, metalness: 0, side: THREE.DoubleSide }),   // 23.12. auch innen: sonst schwebt das Okularglas frei hinter dem Rohr
  linse: new THREE.MeshStandardMaterial({ color: 0x0c1a24, roughness: 0.08, metalness: 0.6, emissive: 0x050a10 }),
};
// Je Bild: Visiergläser leuchten nicht selbst, ihre Tönung folgt dem Umgebungslicht (dunkel 0..1); nv = Bild geht durch die Nachtsicht
// 26.12. Gregor: „bei Nachtsicht ist durch das Visier nichts zu erkennen“ – unter der Röhre darf die Scheibe gar kein Licht dazugeben: der Schleier wird bis zu 20-fach verstärkt
export function visierLicht(vis, dunkel, nv) { const h = nv ? 0 : 1 - Math.min(1, Math.max(0, dunkel)), m = mat(); m.glas.color.setHex(GLAS).multiplyScalar(h); m.schein.opacity = nv ? SCHEIN * 0.1 : SCHEIN; holoLicht(vis.holo, h, nv); punktSicht(vis); }
// 23.12. Der Rotpunkt ist nur zu sehen, wenn das Auge (Ursprung der Ego-Szene) ungefähr hinter dem Visier steht – aus der Hüfte ist das Fenster leer
const PUNKT_SICHT = Math.cos(0.12);   // rad: so schräg sieht man ihn höchstens noch
function punktSicht(vis) {
  const p = vis.punkt ??= vis.gruppe?.getObjectByName('rotpunkt') ?? false; if (!p) return;
  vis.hinten.getWorldPosition(_a); vis.vorn.getWorldPosition(_b); _d.subVectors(_b, _a).normalize(); p.getWorldPosition(_o);
  p.visible = _o.normalize().dot(_d) > PUNKT_SICHT; const s = vis.schein ??= vis.gruppe.getObjectByName('rotschein'); if (s) s.visible = p.visible;
}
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
  p.renderOrder = 4; s.renderOrder = 3; p.name = 'rotpunkt'; s.name = 'rotschein';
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
// 22.12. Zieloptik ZO 4x30i: Schnellspann-Montage auf der Schiene, gummiarmiertes Rohr mit Objektivglocke und Sonnenblende vorn, Okular mit Augenmuschel hinten,
// Rohr längs +x, Achse auf o.achse
const rohr = (g, mt, r0, r1, xa, xb, y) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, xb - xa, 22, 1, true).rotateZ(-Math.PI / 2), mt); c.position.set((xa + xb) / 2, y, 0); g.add(c); return c; };
function zoOptik(g, o, m) {
  const y = o.achse, L = o.x1 - o.x0;
  kasten(g, m.dunkel, o.x0 + 0.03, o.x1 - 0.035, o.schiene, o.schiene + 0.01, -0.016, 0.016);   // Montage
  kasten(g, m.dunkel, o.x0 + 0.035, o.x1 - 0.045, o.schiene + 0.01, y - 0.012, -0.011, 0.011);
  kasten(g, m.dunkel, o.x0 + 0.05, o.x0 + 0.065, o.schiene - 0.002, o.schiene + 0.014, 0.016, 0.026);   // Spannhebel rechts
  rohr(g, m.gummi, 0.021, 0.021, o.x0, o.x0 + 0.032, y);   // Okular mit Augenmuschel
  rohr(g, m.gummi, 0.0235, 0.021, o.x0 - 0.008, o.x0, y);
  rohr(g, m.gummi, 0.0175, 0.0175, o.x0 + 0.032, o.x1 - 0.04, y);   // Mittelrohr
  rohr(g, m.gummi, 0.0175, 0.0215, o.x1 - 0.04, o.x1 - 0.022, y);   // Objektivglocke
  rohr(g, m.dunkel, 0.0215, 0.0215, o.x1 - 0.022, o.x1, y);   // Sonnenblende
  const kappe = new THREE.Mesh(new THREE.TorusGeometry(0.0175, 0.0035, 6, 22).rotateY(Math.PI / 2), m.dunkel); kappe.position.set(o.x0 + 0.06, y, 0); g.add(kappe);   // Verstellturm-Ring
  kasten(g, m.dunkel, o.x0 + 0.055, o.x0 + 0.075, y - 0.006, y + 0.006, 0.017, 0.026);   // Seitenturm (Beleuchtung)
  // 23.12. Gregor (Bild vom MG5): Okular und Objektiv geschlossen – Wulst am Rand, Blende von der Wand bis zum Glas, Glas 6 mm tief im Rohr
  const ende = (x, ra, ri, tief) => { const w = new THREE.Mesh(new THREE.TorusGeometry((ra + ri) / 2, (ra - ri) / 2, 8, 28).rotateY(Math.PI / 2), m.gummi); w.position.set(x, y, 0); g.add(w); rohr(g, m.gummi, tief > 0 ? ri : 0.0155, tief > 0 ? 0.0155 : ri, Math.min(x, x + tief), Math.max(x, x + tief), y); };
  ende(o.x0 - 0.008, 0.0235, 0.0195, 0.008); ende(o.x1, 0.0215, 0.0185, -0.01);
  scheibe(g, m.linse, 0.0158, o.x0, y, 0, 28); scheibe(g, m.linse, 0.0158, o.x1 - 0.01, y, 0, 28).rotateY(Math.PI);
  return L;
}
// Visier an das Ego-Modell bauen (einmal je Modell); skala = Skalierung aus egolage.json. Ergebnis in obj.userData.visier: { hinten, vorn, augen }
export function visierAnbauen(obj, art, skala = 1) {
  const v = VISIERE[art]; if (!v || !obj || obj.userData.visier) return obj?.userData.visier ?? null;
  const m = mat(), g = new THREE.Group(); g.name = 'visier'; obj.add(g);
  let hinten, vorn, holo = null, leiter = null;
  if (v.kimme) { kimme(g, v.kimme, m, v.punkte); korn(g, v.korn, m, v.punkte); hinten = marke(g, 'vis_hinten', v.kimme.x, v.kimme.y + v.kimme.h); vorn = marke(g, 'vis_vorn', v.korn.x, v.korn.y + v.korn.h); }
  else if (v.leiter) {
    const q = v.leiter, h0 = q.hoehen[0], oben = q.hoehen.at(-1) + 0.008, D = 0.0014; korn(g, v.korn, m, false);
    kasten(g, m.dunkel, q.x - 0.008, q.x + 0.006, q.fuss, q.fuss + 0.006, -q.halb - 0.004, q.halb + 0.004);   // Gelenk auf dem Kimmenblock
    for (const s of [-1, 1]) { kasten(g, m.dunkel, q.x - D, q.x + D, q.fuss, oben, s * q.halb, s * (q.halb + 0.0024)); for (const y of q.hoehen) kasten(g, m.weiss, q.x - D - 0.0003, q.x - D, y - 0.0005, y + 0.0005, s * (q.halb + 0.0002), s * (q.halb + 0.0022)); }   // Holme mit Strichen je Entfernung
    kasten(g, m.dunkel, q.x - D, q.x + D, oben, oben + 0.0024, -q.halb - 0.0024, q.halb + 0.0024);
    const sch = new THREE.Group(); sch.name = 'leiter_schieber'; sch.position.set(q.x, h0, 0); g.add(sch); const n = 0.0017;   // Kerbe 3,4 mm, Oberkante = Visierlinie
    kasten(sch, m.dunkel, -0.0024, 0.0024, -0.0075, -0.0035, -q.halb - 0.0036, q.halb + 0.0036); for (const s of [-1, 1]) { kasten(sch, m.dunkel, -0.0024, 0.0024, -0.0035, 0, s * n, s * (n + 0.0032)); scheibe(sch, m.weiss, 0.0008, -0.0026, -0.0019, s * (n + 0.0016), 10); }
    hinten = marke(g, 'vis_hinten', q.x, h0); vorn = marke(g, 'vis_vorn', q.kornX, q.kornY); leiter = { hoehen: q.hoehen, schieber: sch };
  }
  else if (v.grapi) { hinten = marke(g, 'vis_hinten', ...v.grapi.kimmen[1]); vorn = marke(g, 'vis_vorn', ...v.grapi.korn); }
  else if (v.modell) { hinten = marke(g, 'vis_hinten', ...v.modell.hinten); vorn = marke(g, 'vis_vorn', ...v.modell.vorn); }   // Visier des Modells, nichts anbauen
  else if (v.holo) { holo = holoAnbauen(g, v.holo, obj); hinten = marke(g, 'vis_hinten', holo.hintenX, holo.ya); vorn = marke(g, 'vis_vorn', holo.vornX, holo.ya); }
  else if (v.offen) { const o = v.offen; offen(g, o, m, skala, v.augen); hinten = marke(g, 'vis_hinten', o.x0, o.achse); vorn = marke(g, 'vis_vorn', o.x1, o.achse); }
  else if (v.zo) { zoOptik(g, v.zo, m); hinten = marke(g, 'vis_hinten', v.zo.x0, v.zo.achse); vorn = marke(g, 'vis_vorn', v.zo.x1, v.zo.achse); }
  else if (v.schiene) {
    const s = v.schiene, p = v.perle;
    kasten(g, m.dunkel, s.x0, s.x1, s.y0, s.y1, -0.0045, 0.0045);
    const perle = new THREE.Mesh(new THREE.SphereGeometry(p.r, 12, 8), m.messing); perle.position.set(p.x, p.y + p.r, 0); g.add(perle);
    hinten = marke(g, 'vis_hinten', v.hinten.x, v.hinten.y); vorn = marke(g, 'vis_vorn', p.x, p.y + p.r * 1.05);
  }
  g.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = false; } });
  const vis = { hinten, vorn, augen: v.augen, augen0: v.augen, holo, gruppe: g, oben: new THREE.Vector3(0, 1, 0), laenge: hinten.position.distanceTo(vorn.position) };
  if (holo) Object.defineProperty(vis, 'augen', { get: () => augenWert(vis), enumerable: true });   // G95: Testmenü-Regler Augenabstand
  if (v.grapi) Object.assign(vis, { grapi: v.grapi, obj });
  if (leiter) vis.leiter = leiter;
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
// 22.12. Lage der Visierlinie in der Ego-Szene: a = hintere Marke, q = Drehung, die die Linie in die Blickrichtung legt, z = Abstand vor dem Auge (volle Korrektur, ohne Gewicht)
export const neueLage = () => ({ a: new THREE.Vector3(), q: new THREE.Quaternion(), z: 0 });
export function visierLage(vis, aus = neueLage()) {
  vis.hinten.getWorldPosition(_a); vis.vorn.getWorldPosition(_b);
  const s = vis.laenge ? _a.distanceTo(_b) / vis.laenge : 1;
  _d.subVectors(_b, _a).normalize(); _q.setFromUnitVectors(_d, MINUS_Z);
  _o.copy(vis.oben ?? Y).applyQuaternion(vis.hinten.getWorldQuaternion(_wq)).applyQuaternion(_q);   // Modell-oben nach der ersten Drehung
  _q2.setFromAxisAngle(Z, -Math.atan2(-_o.x, _o.y)); aus.q.copy(_q).premultiply(_q2);
  aus.a.copy(_a); aus.z = -vis.augen * s; return aus;
}
// Korrektur aus einer Lage mit Gewicht w (0 = keine, 1 = Visierlinie genau in der Bildmitte)
export function lageKorrektur(lage, w, aus = new THREE.Matrix4()) {
  const a = lage.a; _qw.copy(_id).slerp(lage.q, w);
  _b.set(0, 0, lage.z).sub(a).multiplyScalar(w).add(a);   // Ziel der hinteren Marke
  return aus.makeTranslation(_b.x, _b.y, _b.z).multiply(_m.makeRotationFromQuaternion(_qw)).multiply(_t.makeTranslation(-a.x, -a.y, -a.z));
}
const _lage = neueLage();
export function visierKorrektur(vis, w, aus = new THREE.Matrix4()) { return lageKorrektur(visierLage(vis, _lage), w, aus); }
// 22.12. Gregor: „manchmal ist das Gewehr beim Zielen links im Bild und das Visier verschwindet“ – bei den Paketwaffen (G95, Pistole) wurde die Korrektur während der
// Schuss-Clips eingefroren, damit deren Ruck sichtbar bleibt. Wer schoss, bevor er fertig angelegt hatte, behielt bis zum Ende des Feuerstoßes die halbe Korrektur.
// Jetzt folgt die gemerkte Lage der echten: ohne Schuss sofort, beim Anlegen schnell, beim Schießen im Anschlag nur langsam (der Ruck bleibt, das Visier bleibt in der Mitte).
export class VisierFolge {
  constructor() { this.lage = neueLage(); this.jetzt = neueLage(); this.vis = null; this.ruhig = 1; }
  los() { this.vis = null; }   // nicht mehr im Anschlag: beim nächsten Zielen neu
  // w = Gewicht (0…1), schuss = Schuss- oder Durchladeclip läuft; Rückgabe Korrekturmatrix
  schritt(vis, w, schuss, dt, aus) {
    visierLage(vis, this.jetzt); this.ruhig = schuss ? 0 : this.ruhig + dt;
    const f = this.vis !== vis ? 1 : Math.min(1, dt * (!schuss ? 8 + 400 * this.ruhig : w < 0.97 ? 25 : 2.5)); this.vis = vis;
    this.lage.a.lerp(this.jetzt.a, f); this.lage.q.slerp(this.jetzt.q, f); this.lage.z += (this.jetzt.z - this.lage.z) * f;
    return lageKorrektur(this.lage, w, aus);
  }
}
// Korrektur k (aus visierKorrektur) auf einen Halter in der Ego-Szene anwenden
export function korrekturAnwenden(halter, k) {
  halter.updateMatrix(); _m.multiplyMatrices(k, halter.matrix).decompose(halter.position, halter.quaternion, halter.scale);
}

// 25.12. Granatpistole: Kimme gleitet auf die neue Höhe, Klappkimme und Leiter klappen um; kipp = Rohr zum Laden abgekippt (0…1)
export function visierStufe(vis, n, dt = 1, kipp = 0) {
  if (vis?.leiter) { const q = vis.leiter, p = q.schieber.position; p.y += ((q.hoehen[n] ?? q.hoehen[1]) - p.y) * Math.min(1, dt * 9); vis.hinten.position.y = p.y; vis.laenge = vis.hinten.position.distanceTo(vis.vorn.position); }   // 25.12. GP-30
  if (vis?.grapi) { const f = Math.min(1, dt * 9); vis.hinten.position.lerp(_o.fromArray(vis.grapi.kimmen[n] ?? vis.grapi.kimmen[1]), f); vis.laenge = vis.hinten.position.distanceTo(vis.vorn.position); gl40Stellen(vis.obj, n, f, kipp); }
}
