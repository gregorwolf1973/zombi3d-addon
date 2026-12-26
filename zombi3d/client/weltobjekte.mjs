// Behälter-Objekte in der Szene (M3): Autos (4 Kenney-Modelle, je Typ ein InstancedMesh je Teil), Mülltonnen, Kisten/Paletten (InstancedMesh) – seit 0.36.0
// je Weltkachel (gemeinsam/kacheln.mjs, Geometrien und Materialien teilen sich die Kacheln) –, Safehouse-Kiste, Boden-Gegenstände (Beutel/Waffen als kleine Figuren aus einfachen Formen). Alle CC0, Quellen: modelle/QUELLEN.txt.
// Fahrzeuge (seit 0.11.0): Art und Maße aus gemeinsam/fahrzeuge.mjs, Modelle client/modelle/fahrzeuge/<art>.glb (tools/fahrzeuge_bauen.mjs, Längsachse z); auf die Länge skaliert.
import { weltSprache } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { luft } from './luft.mjs';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { mitMassen, FAHRZEUGE, WRACKS, ZIELARTEN, zielAktiv } from '../gemeinsam/fahrzeuge.mjs';
import { krieg } from './spielart.mjs';
import { lageAufGelaende } from '../gemeinsam/fahren.mjs';
import { tarnnetz } from './tarnnetz.mjs';
import { panzerLack, LACKDATEN } from './panzerlack.mjs';
import { laufwerkBauen } from './pzhlaufwerk.mjs';
import { rollenAbtrennen } from './laufrollen.mjs';
import { autoLack, autoHoeheSetzen, lackFarbeMessen } from './autolack.mjs';
import { anhaengerBauen } from './anhaengermodell.mjs';
import { tonnenMaterial, TONNEN_FARBEN } from './muelltonne.mjs';
import { kisteBauen, KistenOptik } from './kisten.mjs';
import { palettenAlt } from './palettenholz.mjs';
import { PALETTE, NEBENKISTE, kisteDreh, kisteHub } from '../gemeinsam/kisten.mjs';
import { kachelNr, kachelZahl } from '../gemeinsam/kacheln.mjs';
import { SPAREN, KLEINKRAM_SPAR } from './sparen.mjs';
import { InstanzSicht } from './instanzsicht.mjs';
import { tuerKnoten, tuerenStellen } from './autotueren.mjs';
import { kennzeichenAn, kennzeichenViele, istKennzeichen } from './kennzeichen.mjs';
import { kennzeichenNr } from '../gemeinsam/kennzeichen.mjs';
import { verschneit } from './schnee.mjs';   // 26.12. Wetrowsk

const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
// Fahrzeuge (0.45.2): die zusammengefasste Karosserie hat teils falsch herum zeigende Flächen (Transporter wirkten von manchen Seiten durchsichtig) → beidseitig zeichnen
// 0.90.1: alle Materialien (Grad, Buk, Panzir, Smerch, Iskander, P-15, Puma, PzH, RTW hatten einseitigen „lack“ – Fahrerhaus/Türen von innen bzw. schräg durchsichtig)
const beidseitig = g => { g.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) { m.side = THREE.DoubleSide; if (m.name === 'glas') m.forceSinglePass = true; } }); return g; };
export const laden = async (n, leise = false) => { try {
    const anh = /^fahrzeuge\/anh_([a-z]+)$/.exec(n); if (anh) return beidseitig(anhaengerBauen(anh[1], !SPAREN));   // Fernstufe bleibt die Datei
    const g = (await lader.loadAsync('modelle/' + n + '.glb')).scene; if (n === 'fahrzeuge/leopard' || n === 'fahrzeuge/leopard_lod') tarnnetz(g, n.endsWith('_lod'));
    const pz = n.startsWith('fahrzeuge/') && n.slice(10).replace('_lod', ''); if (n === 'fahrzeuge/pzh') laufwerkBauen(g, { fein: !SPAREN }); if (n === 'fahrzeuge/marder') rollenAbtrennen(g);   // 23.12. vor dem Maßnehmen: die Kette steht auf dem Boden
    if (pz && LACKDATEN[pz]) { const l = modellLage(g, FAHRZEUGE[pz].l), fern = n.endsWith('_lod'); panzerLack(g, pz, l, { voll: !SPAREN, fern }); }
    if (pz) beidseitig(g); if (pz && !SPAREN && !n.endsWith('_lod') && FAHRZEUGE[pz]) kennzeichenAn(g, pz, modellLage(g, FAHRZEUGE[pz].l));   // 24.12. Schilder je Ort
    return g; } catch (e) { if (!leise) console.warn('Modell ' + n + ' fehlt:', e.message); return null; } };
export const AUTO_BLOCK = 2;   // Kacheln je Seite
const AUTO_FARBEN = [0xffffff, 0xe8e0d0, 0xb8c4d8, 0xd8b8b8, 0xc8d8c0, 0x9aa0a8];   // Tönung auf die Kenney-Farben (instanceColor multipliziert)
// 16.12. Stufenheck: nur der Werkstoff „lack“ (weiß im Modell) wird gefärbt, Glas, Felgen und Innenraum bleiben
const STUFENHECK_LACK = [0x9a9fa3, 0x17181a, 0xd9dad6, 0x23395c, 0x6b1a1c, 0x4b5054, 0x9a9fa3, 0x2f4a3c, 0x17181a, 0x7c8a96];
// Geparkte Türautos: Lack und alles Feste in EINEM Netz (halbiert die Zeichenaufrufe). Reinweiße Ecken sind Lack und bekommen die Farbe der Instanz, alle anderen behalten ihre.
let TUERLACK = null;
function tuerautoLack() {
  if (TUERLACK) return TUERLACK;
  const m = TUERLACK = new THREE.MeshStandardMaterial({ name: 'tuerauto', vertexColors: true, metalness: 0.2, roughness: 0.45, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\n if (min(color.r, min(color.g, color.b)) > 0.995) vColor.rgb *= instanceColor.rgb;\n#endif'); };
  m.customProgramCacheKey = () => 'tuerauto'; return m;
}
// 20.12. Gregor („die Autos sind so einfarbig und unecht“): Glanzlack, Schlamm unten, Staub oben, Rost bei manchen (client/autolack.mjs)
const LACKAUTOS = new Set(['golf', 'opel', 'passat', 'octavia', 'limousine', 'stufenheck', 'sprinter', 'lada', 'buchanka', 'wolga', 'wolgabock']);
function lackAnbringen(t, art) {
  if (t.mat.transparent || !t.geo.attributes.position) return;
  t.mat.userData.autoArt ??= art;   // für Prüfbilder (tools/_bild.mjs AUTOS)
  if (!t.geo.attributes.aAutoY) autoHoeheSetzen(t.geo, t.m);
  autoLack(t.mat, t.mat.name === 'reifen' ? 'ohne' : t.mat.name === 'tuerauto' ? 'weiss' : t.mat.map ? 'textur:' + art : t.mat.vertexColors ? (lackFarbeMessen(t.geo) ?? 'ohne') : 'ohne');
}
// 20.12. Gregor („die Autos … haben komplett die gleiche Farbe, inkl. Felgen“): Reifen und Felgen bekommen die Lackfarbe nicht mehr
export const lackTeil = (art, mat) => art === 'stufenheck' ? mat.name === 'lack' : !/reifen|felge|kennzeichen/i.test(mat.name ?? '') && !(mat.name === 'glas' && KRIM_LACK[art]);
// Kertsch: verblasste Töne (Lackfarbe im Modell ist Hellgrau) – Beige, Weiß, Dunkelgrün, Hellblau, Kirschrot; Buchanka Grau, Khaki, Weiß
const KRIM_LACK = {
  lada: [0xd8c49a, 0xf4f2ea, 0x55705a, 0x93b6cc, 0x9c3f48, 0xd8c49a, 0xf4f2ea],
  buchanka: [0xaab0b0, 0x8c8a62, 0xecebe4, 0xaab0b0, 0x77805c],
  wolga: [0xf4f2ea, 0x45494e, 0xd2c29e, 0x8fabc0], wolgabock: [0x93b6cc, 0xd8c49a, 0x9c3f48, 0x55705a],
};
const LACK = [0xffffff, 0x50545c, 0x6f86c0, 0xc0605a, 0xe8e0d0, 0x7f9a86];   // 0.62.0 BMW und Golf (hell im Modell): deutlich verschiedene Lacke

// Teile eines Modells (Mesh + Matrix relativ zur Wurzel), Modell auf Zielmaße skaliert und mit Fußpunkt y = 0 in der Mitte
// offen: Türen, die offen stehen (Bits, client/autotueren.mjs); das Maß kommt immer vom geschlossenen Auto
export function teile(szene, ziel, offen = 0) {
  const tueren = tuerKnoten(szene); tuerenStellen(tueren, 0);
  szene.updateMatrixWorld(true);
  const bb = szene.userData.grundmass ?? new THREE.Box3().setFromObject(szene), sz = bb.getSize(new THREE.Vector3()), mitte = bb.getCenter(new THREE.Vector3());
  const korr = new THREE.Matrix4();
  if (ziel.laenge) { const f = ziel.laenge / Math.max(sz.x, sz.z); korr.makeScale(f, f, f); }
  else if (ziel.hoehe) { const f = ziel.hoehe / sz.y; korr.makeScale(f, f, f); }
  const verschieb = new THREE.Matrix4().makeTranslation(-mitte.x, -bb.min.y, -mitte.z), aus = [];
  // Räder, Ketten und Laufrollen sind im Modell eigene Knoten (rad_…/kette_…/rolle_…, E7/E13), damit fahrende Fahrzeuge sie bewegen. Geparkt wären das je Art bis zu vier Zeichenaufrufe mehr:
  // hier je Material zu einem Netz zusammengefasst.
  if (offen && tueren.length) { tuerenStellen(tueren, offen); szene.updateMatrixWorld(true); }
  const fahrwerk = new Map(), mitTueren = tueren.length > 0 || !!szene.getObjectByName('karosserie_lack');   // Autos mit Türknoten: alles je Werkstoff in ein Netz (lack, fest, glas)
  szene.traverse(o => {
    if (!o.isMesh) return;
    const m = new THREE.Matrix4().copy(korr).multiply(verschieb).multiply(o.matrixWorld);
    if (istKennzeichen(o.material)) { aus.push({ geo: o.geometry, mat: kennzeichenViele(), m, kz: true }); return; }   // eigenes Bild je Instanz (p.kz)
    let beweglich = mitTueren; for (let p = o.parent; p && !beweglich; p = p.parent) beweglich = /^((rad|kette|rolle)_|laufwerk$)/.test(p.name);
    if (beweglich && (mitTueren || !o.material.vertexColors) && o.geometry.attributes.normal) { const mat = mitTueren && !o.material.transparent ? tuerautoLack() : o.material; let l = fahrwerk.get(mat); if (!l) fahrwerk.set(mat, l = []); l.push({ geo: o.geometry, m, farbe: mat === o.material ? null : o.material.color }); }
    else aus.push({ geo: o.geometry, mat: o.material, m });
  });
  for (const [mat, l] of fahrwerk) aus.push(l.length === 1 && !l[0].farbe ? { geo: l[0].geo, mat, m: l[0].m } : { geo: verschmelzen(l), mat, m: new THREE.Matrix4() });
  if (offen && tueren.length) { tuerenStellen(tueren, 0); szene.updateMatrixWorld(true); }
  return aus;
}
// Mehrere Netze desselben Materials zu einem (Lage eingerechnet; Ort, Normale, UV als Gleitkomma – die Modelle sind quantisiert, getX/fromBufferAttribute rechnen zurück)
function verschmelzen(liste) {
  let nv = 0, ni = 0; for (const { geo } of liste) { nv += geo.attributes.position.count; ni += geo.index ? geo.index.count : geo.attributes.position.count; }
  const mitUv = liste.every(e => e.geo.attributes.uv), mitF = liste.some(e => e.farbe), far = mitF ? new Uint8Array(nv * 3) : null, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = mitUv ? new Float32Array(nv * 2) : null, idx = new Uint32Array(ni);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3(); let v0 = 0, i0 = 0;
  for (const { geo, m, farbe } of liste) {
    const p = geo.attributes.position, n = geo.attributes.normal, t = geo.attributes.uv, f = geo.attributes.color; nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(pos, (v0 + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(nor, (v0 + i) * 3);
      if (far) { const q = (v0 + i) * 3; far[q] = (f ? f.getX(i) : 1) * farbe.r * 255 + 0.5; far[q + 1] = (f ? f.getY(i) : 1) * farbe.g * 255 + 0.5; far[q + 2] = (f ? f.getZ(i) : 1) * farbe.b * 255 + 0.5; }
      if (uv) { uv[(v0 + i) * 2] = t.getX(i); uv[(v0 + i) * 2 + 1] = t.getY(i); }
    }
    const n3 = geo.index ? geo.index.count : p.count; for (let i = 0; i < n3; i++) idx[i0 + i] = v0 + (geo.index ? geo.index.getX(i) : i);
    v0 += p.count; i0 += n3;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); if (far) g.setAttribute('color', new THREE.BufferAttribute(far, 3, true));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
// 13.12. Gregor: Transporter mit Werbung – Bilder client/aushang/transporter_<motiv>.jpg (mit Google Gemini erzeugt, erfundene Betriebe, © Gregor Wolf, CC BY 4.0).
// Etwa jeder zweite Kleinbus/Lieferwagen trägt beidseitig eine Folie auf der Seitenwand (beim Kleinbus über den hinteren Fenstern), fest je Fahrzeug (Index).
// 16.12. Gregor: „nicht richtig zentriert, entweder komplett über dem Fenster oder die Fenster ausgespart, und da ist kein Bild“ – die Folie deckt beim Kleinbus die hinteren
// Fenster ganz ab und liegt als feines Gitter auf der Karosserie (Strahl von außen je Gitterpunkt) statt als ebene Tafel davor. Das Bild fehlte, weil deutsche Werbeblocker
// jede Adresse mit „.org/werbung/“ sperren: Bilder liegen darum in client/aushang/ (Ordner mit Bildern nie „werbung“, „banner“ oder „ads“ nennen).
// Fläche in m vom Modellmittelpunkt: z0 (hinten) … z1 (vorn), Höhe y0 … y1 über dem Boden; das Bild wird passend beschnitten.
export const WERBE_MOTIVE = ['baeckerei', 'elektro', 'heizung', 'umzug', 'getraenke', 'gaertnerei', 'pflege', 'maler'];
const WERBE_RU = [['СВЕЖИЙ ХЛЕБ', 'пекарня · доставка', '#f3e3c3', '#6b3a12'], ['ЭЛЕКТРИК', 'монтаж · ремонт', '#ffd400', '#1b1b1b'], ['ОТОПЛЕНИЕ', 'котлы · трубы', '#d9381e', '#ffffff'], ['ПЕРЕЕЗДЫ', 'грузчики · недорого', '#1b4fa6', '#ffffff'],
  ['ВОДА · НАПИТКИ', 'доставка на дом', '#136f8a', '#ffffff'], ['ЦВЕТЫ', 'саженцы · озеленение', '#3f8f3a', '#ffffff'], ['АПТЕКА', 'доставка лекарств', '#ffffff', '#1f8a4c'], ['РЕМОНТ КВАРТИР', 'покраска · обои', '#f0ece0', '#b3261e']];   // Reihenfolge wie WERBE_MOTIVE
const WERBE_FLAECHE = { sprinter: { z0: -2.72, z1: 0.42, y0: 0.98, y1: 2.2 }, iveco: { z0: -2.5, z1: 0.9, y0: 0.98, y1: 2.0 } };
const WERBE_BILD = 2.5;   // Breite : Höhe der Bilder
export const werbeMotiv = (art, i) => !WERBE_FLAECHE[art] || ((i * 2654435761) >>> 0) % 100 >= 50 ? -1 : (i * 7 + 3) % WERBE_MOTIVE.length;
const werbeMat = new Map(), werbeGeo = new Map();
export function werbeTeil(art, motiv, tl) {
  let geo = werbeGeo.get(art);
  if (!geo) {
    const F = WERBE_FLAECHE[art], V = new THREE.Vector3(), ecken = []; let vorn = -Infinity, hinten = -Infinity, zM = 0;
    for (const t of tl) { const p = t.geo.attributes.position, ix = t.geo.index, n = ix ? ix.count : p.count; for (let i = 0; i < n; i++) { V.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(t.m); ecken.push(V.x, V.y, V.z); zM = Math.max(zM, Math.abs(V.z)); } }
    for (let i = 0; i < ecken.length; i += 3) { if (ecken[i + 2] > zM * 0.76) vorn = Math.max(vorn, ecken[i + 1]); if (ecken[i + 2] < -zM * 0.76) hinten = Math.max(hinten, ecken[i + 1]); }
    const s = vorn < hinten ? 1 : -1, NZ = 24, NY = 10, vo = 0.02;   // s: Fahrtrichtung (die Haube ist niedriger als das Heck)
    // äußerster Punkt der Karosserie auf der Seite sx bei (z, y)
    const aussen = (sx, z, y) => { let best = -1; for (let i = 0; i < ecken.length; i += 9) {
      const az = ecken[i + 2], ay = ecken[i + 1], bz = ecken[i + 5], by = ecken[i + 4], cz = ecken[i + 8], cy = ecken[i + 7], d = (by - cy) * (az - cz) + (cz - bz) * (ay - cy); if (Math.abs(d) < 1e-9) continue;
      const u = ((by - cy) * (z - cz) + (cz - bz) * (y - cy)) / d, v = ((cy - ay) * (z - cz) + (az - cz) * (y - cy)) / d; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      best = Math.max(best, (ecken[i] * u + ecken[i + 3] * v + ecken[i + 6] * (1 - u - v)) * sx); } return best; };
    const pos = [], uv = [], idx = [], b = F.z1 - F.z0, h = F.y1 - F.y0, du = Math.min(1, b / h / WERBE_BILD), dv = Math.min(1, WERBE_BILD * h / b);   // Ausschnitt des Bilds, mittig
    for (const sx of [1, -1]) {   // u läuft für den Betrachter von links nach rechts
      const k = pos.length / 3, rechts = sx * s > 0;
      for (let j = 0; j <= NY; j++) { let xv = 0; for (let i = 0; i <= NZ; i++) { const z = (F.z1 - b * i / NZ) * s, y = F.y0 + h * j / NY, x = aussen(sx, z, y); xv = x > 0.6 ? x : xv || 0.95; pos.push(sx * (xv + vo), y, z); const u = rechts ? i / NZ : 1 - i / NZ; uv.push(0.5 + (u - 0.5) * du, 0.5 + (j / NY - 0.5) * dv); } }
      for (let j = 0; j < NY; j++) for (let i = 0; i < NZ; i++) { const q = k + j * (NZ + 1) + i, o = q + NZ + 1; if (rechts) idx.push(q, q + 1, o + 1, q, o + 1, o); else idx.push(q, o + 1, q + 1, q, o, o + 1); }
    }
    geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
    werbeGeo.set(art, geo);
  }
  let mat = werbeMat.get(motiv);
  if (!mat && weltSprache() === 'ru') {   // 24.12. Kertsch: gezeichnete russische Beschriftung statt der deutschen Bilder
    const [t, z, f, s] = WERBE_RU[motiv], c = document.createElement('canvas'); c.width = 640; c.height = 256; const g = c.getContext('2d'); g.fillStyle = f; g.fillRect(0, 0, 640, 256); g.fillStyle = s; g.fillRect(0, 196, 640, 10);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 78px Arial, "DejaVu Sans", sans-serif'; g.fillText(t, 320, 88, 590); g.font = '700 34px Arial, "DejaVu Sans", sans-serif'; g.fillText(z, 320, 160, 590);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; werbeMat.set(motiv, mat = new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  }
  if (!mat) { const tex = new THREE.TextureLoader().load('aushang/transporter_' + WERBE_MOTIVE[motiv] + '.jpg', undefined, undefined, () => { mat.visible = false; });   /* fehlt das Bild: keine schwarze Tafel */ tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; werbeMat.set(motiv, mat = new THREE.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); }
  return { geo, mat, m: new THREE.Matrix4() };
}
// Instanz n eines geparkten Fahrzeugs ausblenden (es fährt jetzt als eigenes Objekt) – Maßstab 0
export function instanzAn(eintrag) { if (!eintrag?.aus) return; eintrag.aus = false; if (eintrag.gr) ordnen(eintrag.gr); instanzAn(eintrag.paar); }   // 16.12. nach einer Türbewegung steht wieder die Instanz
export function instanzAus(eintrag) { if (!eintrag || eintrag.aus) return; eintrag.aus = true; if (eintrag.gr) ordnen(eintrag.gr); instanzAus(eintrag.paar); }
// Instanzen eines Fahrzeug-Blocks nach Stufe ordnen (0.45.0): e.stufe 0 = volles Modell, 1 = Fernstufe (<art>_lod.glb, ≤ ~3000 Dreiecke), 2 = ausgeblendet (jenseits der Sichtweite niedriger Stufen);
// benutzte Fahrzeuge (e.aus) fehlen. Die Instanzen stehen dicht am Anfang (im.count), denn auch ein auf Maßstab 0 gesetzter Eintrag kostet noch die Eckpunkte. e.n = Platz im vollen Netz (-1: nicht darin).
const OM = new THREE.Matrix4(), OC = new THREE.Color();
function ordnen({ g, ms, ms2, ms3 }) {
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < g.autos.length; i++) {
    const e = g.autos[i], p = g.pos[i]; e.n = -1;
    if (e.aus || e.stufe === 2 || (e.nur === 'fern' ? e.stufe === 0 : e.nur === 'nah' && e.stufe !== 0)) continue;
    const voll = e.stufe === 0 || !ms2, weit = e.stufe === 3 && ms3, satz = voll ? ms : weit ? ms3 : ms2, tl = voll ? g.teile : weit ? g.weit : g.lod, platz = voll ? a++ : weit ? c++ : b++;
    satz.forEach((im, k) => { OM.copy(p.lage).multiply(tl[k].m); im.setMatrixAt(platz, OM); if (tl[k].kz) im.setColorAt(platz, OC.setRGB(p.kz ?? 0, 0, 0)); else if (p.farbe !== undefined) im.setColorAt(platz, OC.set(tl[k].ungefaerbt ? 0xffffff : p.farbe)); });
    if (voll) e.n = platz;
  }
  for (const [satz, n] of [[ms, a], [ms2, b], [ms3, c]]) for (const im of satz ?? []) { im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
}
// Stufe eines Fahrzeugs nach Abstand d zum Betrachter (Rückkehr-Schwellen gegen Flackern); Grenzen je Grafikstufe: niedrig (sicht ≤ 330) ab 22 m Fernstufe, jenseits 0,65 · sicht weg
export function autoStufe(e, d, sicht) {
  const niedrig = sicht <= 330, lodAb = niedrig ? 22 : 40, weg = niedrig ? sicht * 0.65 : Infinity, s = e.stufe;
  if (d > weg) return 2;
  if (s === 2) return d < weg * 0.95 ? (d > lodAb ? 1 : 0) : 2;
  const weitAb = niedrig ? 60 : 90;   // 16.12. Stufe 3: ganz einfaches Modell <art>_weit.glb (nur Stufenheck), alle anderen zeigen dort weiter Stufe 1
  if (s === 3) return d < weitAb * 0.9 ? (d < lodAb * 0.85 ? 0 : 1) : 3;
  if (d > weitAb) return 3;
  if (s === 1) return d < lodAb * 0.85 ? 0 : 1;
  return d > lodAb ? 1 : 0;
}
// Maßstab und Verschiebung wie teile(): Modell auf die Länge, Fußpunkt y = 0 in der Mitte → { f, x, y, z } (Lage der Modellwurzel im Fahrzeugrahmen)
export function modellLage(szene, laenge) {
  szene.updateMatrixWorld(true);
  const bb = szene.userData.grundmass ?? new THREE.Box3().setFromObject(szene), sz = bb.getSize(new THREE.Vector3()), mitte = bb.getCenter(new THREE.Vector3()), f = laenge / Math.max(sz.x, sz.z);
  return { f, x: -mitte.x * f, y: -bb.min.y * f, z: -mitte.z * f };
}
// Lage eines geparkten Fahrzeugs wie beim Fahren (client/fahrzeugdarstellung.mjs): Höhe, Neigung und Schräglage aus dem Gelände – beim ersten Losfahren springt nichts
export function parkLage(gelaende, a) {
  const l = lageAufGelaende(gelaende, a.art, a.x, a.z, a.w);
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-l.neigung, a.w, l.schraeg, 'YXZ')).setPosition(a.x, l.y, a.z);
}
// n Instanzen: pos = [{ x, y, z, w (Drehung um y), s, farbe? }] oder [{ lage (fertige Matrix statt x, y, z, w), farbe? }]
export function instanzen(scene, tl, pos, schatten = true) {   // schatten: Autos ja, Kleinkram (Tonnen, Kisten) nein (spart den zweiten Zeichendurchgang)
  const T = new THREE.Matrix4(), R = new THREE.Matrix4(), M = new THREE.Matrix4(), C = new THREE.Color(), aus = [];
  for (const t of tl) {
    const im = new THREE.InstancedMesh(t.geo, t.mat, pos.length);
    pos.forEach((p, k) => { if (p.lage) M.copy(p.lage).multiply(t.m); else { T.makeTranslation(p.x, p.y, p.z); R.makeRotationY(p.w); M.copy(T).multiply(R).multiply(t.m); } if (p.s) M.multiply(new THREE.Matrix4().makeScale(p.s, p.s, p.s)); im.setMatrixAt(k, M); if (t.kz) im.setColorAt(k, C.setRGB(p.kz ?? 0, 0, 0)); else if (p.farbe !== undefined) im.setColorAt(k, C.setHex(t.ungefaerbt ? 0xffffff : p.farbe)); });
    im.castShadow = schatten && !t.kz; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); verschneit(im.material, { menge: 0.94, seite: 0.3 }); scene.add(im); aus.push(im);
  }
  return aus;
}

export async function weltobjekteBauen(scene, daten) {
  const { gelaende, behaelter, autos, meta } = daten, aus = { meshes: [] };   // meshes: alle stehenden InstancedMesh (Messung/Prüfung)
  const hoch = (x, z) => gelaende.hoeheAn(x, z);
  // Fahrzeuge je Art: Modell auf die echte Länge, mit Neigung und Schräglage auf dem Gelände (parkLage); zivile Autos leicht getönt
  const liste = mitMassen(autos), arten = [...new Set(liste.map(a => a.art))];
  const [mods, lods, wracks, weitStufenheck] = await Promise.all([Promise.all(arten.map(a => laden('fahrzeuge/' + a))), Promise.all(arten.map(a => laden('fahrzeuge/' + a + '_lod', true))), Promise.all(WRACKS.map(w => laden('fahrzeuge/' + w.datei))), arten.includes('stufenheck') ? laden('fahrzeuge/stufenheck_weit', true) : null]);
  aus.fahrzeuge = { modelle: new Map(), fern: new Map(), instanz: new Map(), liste, wracks };   // wracks: ausgebrannte Autos (E11)   // für fahrende Fahrzeuge (client/fahrzeugdarstellung.mjs): Modell je Art, Instanz je Auto-Index
  // Kleinkram je Kachel, Fahrzeuge je Block aus AUTO_BLOCK × AUTO_BLOCK Kacheln (weniger Zeichenaufrufe: es gibt viele Arten): Nummer → Map Schlüssel → Gruppe
  // { teile (Modellteile), schatten, klein (nur nah), pos: [], autos: [Instanz-Einträge] }
  const kn = kachelZahl(meta), blockVon = k => Math.floor(Math.floor(k / kn) / AUTO_BLOCK) * kn + Math.floor((k % kn) / AUTO_BLOCK);
  const jeKachel = new Map(), jeBlock = new Map(), gruppe = (x, z, schluessel, wie, block = false) => {
    const k = kachelNr(meta, x, z), wo = block ? jeBlock : jeKachel, nr = block ? blockVon(k) : k; let m = wo.get(nr); if (!m) wo.set(nr, m = new Map());
    let g = m.get(schluessel); if (!g) m.set(schluessel, g = { schatten: true, klein: false, autos: null, pos: [], ...wie }); return g;
  };
  for (let k = 0; k < arten.length; k++) { const art = arten[k];
    if (!mods[k]) continue; await luft();
    aus.fahrzeuge.modelle.set(art, mods[k]); if (lods[k]) aus.fahrzeuge.fern.set(art, lods[k]);   // 0.99.146 Fernmodell auch für fahrende Fahrzeuge (client/fahrzeugdarstellung.mjs)
    const laenge = liste.find(a => a.art === art).l, satz = offen => [mods[k], lods[k]].map(m => { if (!m) return null; const l = teile(m, { laenge }, offen); for (const t of l) { t.ungefaerbt = t.mat.name !== 'tuerauto' && !lackTeil(art, t.mat); if (LACKAUTOS.has(art) && !t.kz) lackAnbringen(t, art); } return l; });
    const offenTl = new Map(), zuTl = satz(0), weitTl = art === 'stufenheck' && weitStufenheck ? teile(weitStufenheck, { laenge }) : null;   // 16.12. je Stellung offen stehender Türen eigene Netze (Fernstufe: tools/fahrzeuge_lod.mjs, tools/tuerautos_bauen.mjs)
    let nr = 0;
    liste.forEach((a, i) => {
      if (a.art !== art) return;
      const offen = a.offen ?? 0, [tl, lodTl] = zuTl; if (offen && !offenTl.has(offen)) offenTl.set(offen, satz(offen)[0]);
      const wm = werbeMotiv(art, i), wt = wm >= 0 ? werbeTeil(art, wm, tl) : null;   // 13.12. Transporter-Werbung
      const g = gruppe(a.x, a.z, 'auto:' + art + (wt ? ':w' + wm : ''), { teile: wt ? [...tl, wt] : tl, lod: lodTl && wt ? [...lodTl, wt] : lodTl, weit: weitTl, autos: [] }, true), e = { art, n: g.pos.length, meshes: null, aus: false, x: a.x, z: a.z, stufe: 0, gr: null };
      const farbe = KRIM_LACK[art] ? KRIM_LACK[art][nr % KRIM_LACK[art].length] : art === 'stufenheck' ? STUFENHECK_LACK[nr % STUFENHECK_LACK.length] : art === 'limousine' || art === 'golf' ? LACK[nr % LACK.length] : art === 'opel' || art === 'passat' || art === 'octavia' ? AUTO_FARBEN[nr % AUTO_FARBEN.length] : undefined; nr++;
      const lage = parkLage(gelaende, a); e.farbe = farbe; e.w = a.w; e.offen = offen; g.pos.push({ lage, farbe, kz: kennzeichenNr(i) }); g.autos.push(e); aus.fahrzeuge.instanz.set(i, e);
      if (offen) {   // offen stehende Türen: nah ein eigenes Netz, fern (Türen nicht zu erkennen) wie alle anderen
        e.nur = 'fern'; const go = gruppe(a.x, a.z, 'auto:' + art + ':o' + offen, { teile: offenTl.get(offen), lod: null, autos: [] }, true); e.paar = { art, n: go.pos.length, meshes: null, aus: false, x: a.x, z: a.z, stufe: 0, gr: null, nur: 'nah' };
        go.pos.push({ lage, farbe, kz: kennzeichenNr(i) }); go.autos.push(e.paar);
      }
    });
  }
  // 0.72.0 feindliche Fahrzeuge stehen nicht in der Autoliste der Welt: ihre Modelle für die Fahrzeugdarstellung dazuladen.
  // 0.99.72 nicht mehr beim Start: erst wenn ein solches Fahrzeug auftaucht (FahrzeugDarstellung.bauen → nachladen); im Gefecht zusätzlich im Hintergrund 8 s nach dem Aufbau
  const unterwegs = new Map();
  // 0.99.146 Fernmodell <art>_lod.glb bei Bedarf (fehlt es, bleibt null gemerkt: dann wird immer das volle Modell gezeichnet)
  const fernUnterwegs = new Map();
  aus.fahrzeuge.fernLaden = art => { if (!fernUnterwegs.has(art)) fernUnterwegs.set(art, laden('fahrzeuge/' + art + '_lod', true).then(m => { aus.fahrzeuge.fern.set(art, m ?? null); return m; })); };
  aus.fahrzeuge.nachladen = art => { let p = unterwegs.get(art); if (!p) unterwegs.set(art, p = laden('fahrzeuge/' + art).then(m => { if (m && !aus.fahrzeuge.modelle.has(art)) aus.fahrzeuge.modelle.set(art, m); return m; })); return p; };
  if (krieg()) setTimeout(() => { for (const a of ZIELARTEN.filter(zielAktiv)) aus.fahrzeuge.nachladen(a); }, 8000);
  const tonne = await laden('strasse/muelleimer'), palette = await laden('palette').then(g => g && palettenAlt(g)), kiste = kisteBauen();
  const dazu = (name, tl, p) => { gruppe(p.x, p.z, name, { teile: tl, schatten: false, klein: true, tonne: name === 'tonne' }).pos.push(p); };
  const tonnenSicht = SPAREN ? new InstanzSicht() : null;   // 12.12. Sparmodus: Mülltonnen nur bis KLEINKRAM_SPAR (die Kachel-Schaltung „klein“ ist 250 m grob)
  if (tonne) { const tl = teile(tonne, { hoehe: 1.05 }); for (const t of tl) t.mat = tonnenMaterial(t.mat); for (const b of behaelter) if (b.art === 'tonne') dazu('tonne', tl, { x: b.x, y: hoch(b.x, b.z), z: b.z, w: b.b, farbe: TONNEN_FARBEN[Math.abs(Math.round(b.x * 7 + b.z * 13)) % TONNEN_FARBEN.length] }); }
  // 0.65.0 Versorgungskisten (Korpus und Deckel getrennt, damit er aufklappen kann), teils auf Paletten, daneben Palettenstapel (gemeinsam/kisten.mjs)
  const palTl = palette ? teile(palette, { laenge: PALETTE.l }) : null;
  const kisteHin = (p, id) => { for (const teil of ['korpus', 'deckel']) dazu('kiste_' + teil, kiste[teil], { ...p, kid: id, teil }); };
  for (const b of behaelter) {
    if (b.art !== 'kiste') continue;
    const y = hoch(b.x, b.z), w = kisteDreh(b);
    if (b.p && palTl) dazu('palette', palTl, { x: b.x, y, z: b.z, w });
    kisteHin({ x: b.x, y: y + kisteHub(b), z: b.z, w }, b.id);
  }
  for (const [x, z, w, n, oben] of daten.paletten ?? []) {
    const y = hoch(x, z);
    if (palTl) for (let i = 0; i < n; i++) dazu('palette', palTl, { x, y: y + i * PALETTE.h, z, w: w + (i ? Math.sin(x * 3.1 + i * 2.3) * 0.12 : 0) });
    if (oben) kisteHin({ x, z, lage: new THREE.Matrix4().makeRotationY(w + Math.sin(z * 2.7) * 0.2).scale(new THREE.Vector3(NEBENKISTE, NEBENKISTE, NEBENKISTE)).setPosition(x, y + n * PALETTE.h, z) }, null);
  }
  aus.kisten = new KistenOptik();
  const stellen = m => {
    const inhalt = { meshes: [], klein: [], autos: [], gruppen: [] };
    for (const g of m.values()) {
      const ms = instanzen(scene, g.teile, g.pos, g.schatten); inhalt.meshes.push(...ms); if (g.klein) inhalt.klein.push(...ms); if (g.tonne && tonnenSicht) for (const im of ms) tonnenSicht.merken(im);
      g.pos.forEach((p, k) => { if (p.kid) aus.kisten.da(p.kid, p.teil, ms[0], k, new THREE.Matrix4().makeRotationY(p.w).setPosition(p.x, p.y, p.z)); });
      if (g.autos) {
        const ms2 = g.lod ? instanzen(scene, g.lod, g.pos, g.schatten) : null, ms3 = g.weit ? instanzen(scene, g.weit, g.pos, g.schatten) : null, gr = { g, ms, ms2, ms3 }; if (ms2) inhalt.meshes.push(...ms2); if (ms3) inhalt.meshes.push(...ms3);
        for (const e of g.autos) { e.meshes = ms; e.gr = gr; e.stufe = aus.ort ? autoStufe({ stufe: 0 }, Math.hypot(e.x - aus.ort.x, e.z - aus.ort.z), aus.ort.sicht) : 0; inhalt.autos.push(e); }
        inhalt.gruppen.push(gr); ordnen(gr);
      }
    }
    aus.meshes.push(...inhalt.meshes); return inhalt;
  };
  const raeumen = inhalt => {
    for (const e of inhalt.autos) { e.meshes = null; e.gr = null; }
    for (const im of inhalt.meshes) { scene.remove(im); im.dispose(); }
    const weg = new Set(inhalt.meshes); aus.kisten.weg(weg); tonnenSicht?.weg(weg); aus.meshes = aus.meshes.filter(m => !weg.has(m));
  };
  aus.ort = null;   // letzter Betrachterort { x, z, sicht } für neu gebaute Blöcke
  // Fahrzeugstufen nach Abstand zum Betrachter nachführen (spiel.mjs, alle ~0,4 s); stufe: Grafikstufe (sicht)
  aus.autoStufen = (x, z, stufe) => {
    aus.ort = { x, z, sicht: stufe?.sicht ?? 480 }; tonnenSicht?.aktualisieren(x, z, KLEINKRAM_SPAR);
    for (const { inhalt } of bloecke.values()) for (const gr of inhalt.gruppen) {
      let neu = false;
      for (const e of gr.g.autos) { const s = autoStufe(e, Math.hypot(e.x - x, e.z - z), aus.ort.sicht); if (s !== e.stufe) { e.stufe = s; neu = true; } }
      if (neu) ordnen(gr);
    }
  };
  const bloecke = new Map();   // Block-Nummer → { n (stehende Kacheln darin), inhalt }
  aus.kachel = {
    bauen: t => {
      const b = blockVon(t.k), autos = jeBlock.get(b);
      if (autos) { let e = bloecke.get(b); if (!e) bloecke.set(b, e = { n: 0, inhalt: stellen(autos) }); e.n++; }   // die Fahrzeuge stehen, solange eine Kachel ihres Blocks steht
      const m = jeKachel.get(t.k); return { block: autos ? b : null, klein: m ? stellen(m) : null };
    },
    entladen: inhalt => {
      if (inhalt.klein) raeumen(inhalt.klein);
      const e = bloecke.get(inhalt.block); if (e && --e.n === 0) { raeumen(e.inhalt); bloecke.delete(inhalt.block); }
    },
    klein: (inhalt, an) => { for (const m of inhalt.klein?.klein ?? []) m.visible = an; },
  };
  return aus;
}
