// Waffenmodelle (Sketchfab CC BY 4.0, Sturmgewehr Quaternius CC0, siehe CREDITS.md; client/modelle/<datei>.glb, gebaut von tools/echt/waffen_bauen.mjs) laden.
// Alle Modelle liegen schon im Waffenrahmen: +x = Laufrichtung (Klinge/Schlagende), +y = oben, +z = rechts vom Schützen, Ursprung nahe dem Griff, Maße in Metern.
// Marker-Knoten im Modell: `muendung` (Mündungsfeuer), `vorder`, `griff` (Vorgaben aus dem Bau).
// Seit E5 (waffenlage.json Fassung 3) hat jede Waffe ZWEI PUNKTE – `griff` (Handfläche der Waffenhand) und `vorder` (Handfläche der Stützhand) – und je Held nur noch eine Größe;
// die Haltung rechnet client/griffhaltung.mjs (Waffe an Schulter/Brust, Hände per IK), die Ego-Ansicht client/egosicht.mjs. Die Comic-Helden (Kit-Skelett) halten ihre Waffen weiter
// nach der alten Lage relativ zum Hand-Socket (Block `alt` der Datei, client/haltung.mjs). Eingestellt wird in der Waffen-Werkstatt (werkstatt.html).
import { netzRunden } from './runden.mjs';
import { luft } from './luft.mjs';
import { SPAREN } from './sparen.mjs';
import * as THREE from 'three';
import { zweibeinTrennen, zweibeinBeleben } from './zweibein.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { gurtBauen, gurtBeleben } from './gurt.mjs';   // 25.12. laufender Patronengurt (MG3, MG5, PKM)
import { gl40Bauen } from './gl40modell.mjs';
import { waffeLack, waffeLackieren } from './waffenlack.mjs';   // 20.12. Kunststoff-, Stahl- und Holztextur statt Einheitsfarbe
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';

export const WAFFENDEF = {
  pistole: { dateien: ['pistole'], haltung: 'aim' },
  gewehr: { dateien: ['gewehr'], haltung: 'aim' },
  schrot: { dateien: ['schrot'], haltung: 'aim' },
  armbrust: { dateien: ['armbrust'], haltung: 'aim' },   // 0.54.0: tools/armbrust_bauen.py
  messer: { dateien: ['messer', 'fleischermesser'], haltung: 'idle', nahkampf: true },   // zwei Varianten, je Figur nach Name
  schlaeger: { dateien: ['schlaeger'], haltung: 'idle', nahkampf: true },
  // 0.73.0 Gefecht
  ak: { dateien: ['ak'], haltung: 'aim' }, pkm: { dateien: ['pkm'], haltung: 'aim' }, mg3: { dateien: ['mg3'], haltung: 'aim' }, mg5: { dateien: ['mg5'], haltung: 'aim' }, scharf: { dateien: ['scharf'], haltung: 'aim' }, g28: { dateien: ['g28'], haltung: 'aim' },
  rpg7: { dateien: ['rpg7'], haltung: 'aim' }, panzerfaust: { dateien: ['panzerfaust'], haltung: 'aim' },
  akgp: { dateien: ['akgp'], haltung: 'aim' }, gp30: { dateien: ['akgp'], haltung: 'aim' },   // 25.12. AK-74 mit GP-30 (tools/echt/gp30_bauen.mjs): ein Modell, zwei Mündungen
  gl40: { dateien: ['gl40'], haltung: 'aim' },   // 21.12. Granatwerfer GL40: Modell aus Formen (gl40modell.mjs), keine glb-Datei
};
export const KRIEGSWAFFEN = ['ak', 'pkm', 'mg3', 'mg5', 'scharf', 'g28', 'rpg7', 'panzerfaust', 'gl40', 'akgp', 'gp30'];   // gehalten wie das Sturmgewehr, Griffpunkte aus dem Modell
// Modelldatei → Schlüssel in waffenlage.json
const KRIEGSWAFFEN_DATEI = ['ak', 'pkm', 'mg3', 'mg5', 'scharf', 'g28', 'rpg7', 'panzerfaust', 'gl40', 'akgp'];
export const LAGE_SCHLUESSEL = { pistole: 'pistole', gewehr: 'gewehr', schrot: 'schrot', armbrust: 'armbrust', messer: 'messer_kampf', fleischermesser: 'messer_fleischer', schlaeger: 'schlaeger', ...Object.fromEntries(KRIEGSWAFFEN_DATEI.map(n => [n, n])) };
const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);

async function json(url) { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error(url + ': ' + r.status); return r.json(); }

// Alte Lage (Fassung 2, Block `alt`) auf ein Waffenobjekt anwenden: lokale Matrix relativ zum Socket, Stützhand-Marker, Anzug – nur noch für die Comic-Helden (haltung.mjs).
export function lageAnwenden(o, e) {
  const s = e.skala ?? 1;
  o.matrixAutoUpdate = false; o.matrix.compose(new THREE.Vector3(...e.pos), new THREE.Quaternion(...e.quat).normalize(), new THREE.Vector3(s, s, s)); o.matrixWorldNeedsUpdate = true;
  if (e.vorder) { let v = o.userData.vorder; if (!v) { v = new THREE.Object3D(); v.name = 'vorder'; o.add(v); o.userData.vorder = v; } v.position.set(...e.vorder); }
  else o.userData.vorder = null;   // kein Stützhand-Punkt (Nahkampf)
  o.userData.anzug = e.anzug ?? 0; o.userData.lage = e;
}
// Griffpunkte (Fassung 3) auf ein Waffenobjekt legen – auch für Live-Änderungen in der Werkstatt. e = waffen.<schlüssel>, skala = Größe für diesen Helden
export const KLASSE = { pistole: 'kurz', gewehr: 'lang', schrot: 'lang', armbrust: 'lang', ak: 'lang', pkm: 'lang', mg3: 'lang', mg5: 'lang', scharf: 'lang', g28: 'lang', rpg7: 'lang', panzerfaust: 'lang', gl40: 'lang', akgp: 'lang', gp30: 'lang' };   // Haltung: Langwaffe (Kolben an der Schulter), Kurzwaffe (beide Hände am Griff); alles andere 'nah' = in der Hand
export function punkteAnwenden(o, e, skala = 1) {
  const u = o.userData;
  (u.griffP ??= new THREE.Vector3()).set(...e.griff); (u.dreh ??= new THREE.Quaternion()).set(...(e.dreh ?? [0, 0, 0, 1])).normalize();
  u.vorder = e.vorder ? (u.vorder?.isVector3 ? u.vorder : new THREE.Vector3()).set(...e.vorder) : null;
  u.skala = skala; u.finger = e.finger ?? null; u.fingerL = e.fingerL ?? null;
}

// 0.85.2: kleine Himmelsumgebung (Verlauf wie beim Glas der Häuser) für Glanz auf Metallteilen (Stahl, Messing, Kupfer); nur Materialien mit Metallanteil
let umgebung = null;
export function waffenUmgebung() {
  if (umgebung) return umgebung;
  const B = 64, H = 32, d = new Uint8Array(B * H * 4), oben = new THREE.Color(0.55, 0.72, 1.0), rand = new THREE.Color(1.0, 0.98, 0.95), boden = new THREE.Color(0.30, 0.28, 0.24), c = new THREE.Color();
  for (let y = 0; y < H; y++) {
    const h = (y + 0.5) / H * 2 - 1;   // −1 unten … +1 oben
    if (h > 0) c.copy(oben).lerp(rand, Math.pow(1 - h, 2.5)); else c.copy(boden).lerp(new THREE.Color(0.8, 0.8, 0.78), Math.max(0, 1 + h * 2));
    for (let x = 0; x < B; x++) d.set([c.r * 255, c.g * 255, c.b * 255, 255], (y * B + x) * 4);
  }
  umgebung = new THREE.DataTexture(d, B, H); umgebung.mapping = THREE.EquirectangularReflectionMapping; umgebung.colorSpace = THREE.SRGBColorSpace;
  umgebung.magFilter = umgebung.minFilter = THREE.LinearFilter; umgebung.needsUpdate = true;
  return umgebung;
}
// 0.87.0 die Himmelsumgebung ist fest hell: ihr Anteil folgt dem Licht (nachts und im Haus kaum Glanz), sonst leuchtet das Metall im Dunkeln
const GLANZ = new Set(); let glanzWert = 1;
export function glanzSetzen(f) { if (Math.abs(f - glanzWert) < 0.005) return; glanzWert = f; for (const m of GLANZ) m.envMapIntensity = f; }
export function glanz(o) { for (const m of [o.material].flat()) if (m?.metalness > 0 && !m.envMap) { m.envMap = waffenUmgebung(); m.envMapIntensity = glanzWert; GLANZ.add(m); m.needsUpdate = true; } }

// 0.99.143 Waffen der Figuren (nicht die Ego-Ansicht) mit weniger Zeichenaufrufen: Die Waffenmodelle haben viele einfarbige Materialien (G95: 8, PKM: 12, MG3: 10) – je
// Material ein Zeichenaufruf je Soldat. Teile mit gleichem Glanz (Rauheit, Metall) werden zu einem Netz mit Farben je Ecke zusammengefasst: sieht gleich aus (G95 8 → 5).
// Im Sparmodus (Tablet/Handy) wird alles Einfarbige ein einziges Netz mit gemitteltem Glanz. Netze mit Textur, Durchsicht oder Kindknoten bleiben, wie sie sind.
// 0.99.147 Gregor: „ohne Munition die Granate vorne an der PzF und RPG entfernen“ – der Gefechtskopf wird ein eigener Knoten `gefechtskopf`, den Figur und Ego-Ansicht
// ausblenden, solange nichts geladen ist. RPG-7: das Raketen-Netz; Panzerfaust 3: die Teile vor dem Rohr (ab 0,25 m vor dem Griff).
export function gefechtskopfTrennen(g, f) {
  if (f !== 'rpg7' && f !== 'panzerfaust') return; g.updateMatrixWorld(true);
  const gi = new THREE.Matrix4().copy(g.matrixWorld).invert(); g.updateMatrixWorld(true);
  // Rohrachse der Panzerfaust = Mitte der Teile vor dem Rohr (RPG-7: die Netze sind selbst drehrund genug)
  const vorn = new THREE.Box3(); if (f === 'panzerfaust') g.traverse(o => { if (!o.isMesh) return; const b = new THREE.Box3().setFromObject(o, true).applyMatrix4(gi); if (b.min.x >= 0.25 && b.max.x < 0.6) vorn.union(b); });
  const achse = vorn.isEmpty() ? null : [(vorn.min.y + vorn.max.y) / 2, (vorn.min.z + vorn.max.z) / 2];
  g.traverse(o => { if (o.isMesh) netzRunden(o, gi, achse); });   // 11.12. rund statt kantig (client/runden.mjs)
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), teile = [], k = new THREE.Box3();
  g.traverse(o => { if (!o.isMesh) return; if (f === 'rpg7') { if (/rocket/i.test(o.name)) teile.push(o); return; }
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); k.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (k.min.x >= 0.25) teile.push(o); });
  if (!teile.length) return;
  const kopf = new THREE.Group(); kopf.name = 'gefechtskopf'; g.add(kopf); kopf.updateMatrixWorld(true); for (const o of teile) kopf.attach(o);
}
// 11.12. Gregor (Ego-Hüfthaltung der Panzerfaust): Die Kamera blickt von hinten über das Visier. Das Okular (Achtkant-Ring mit dunklem Loch) und der vordere eckige Visierkörper
// samt Objektiv sollen dort nicht zu sehen sein. Nur im Ego-Objekt: Dreiecke (nach Mittelpunkt, Maße in m im Modellrahmen) werden aus Kopien der Geometrie genommen; das Modell
// selbst und alle Waffen der Figuren bleiben unverändert. Teile: A = Okular (Object_12 Ring, Object_20 Glas, Object_7 Fassung), B = vorderer Körper (Object_15, Glas, Fassung).
const EGO_VISIER_AUS = {
  Object_12: t => t.x > -0.08 && t.x < -0.05 && t.y > 0.115,
  Object_20: () => true,
  Object_7: t => (t.x > -0.066 && t.x < -0.061 && t.y > 0.125) || (t.x > 0.083 && t.x < 0.09 && t.y > 0.12),
  Object_15: t => t.x > -0.015 && t.y > 0.10,
};
export function egoVisierAus(o) {
  o.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(o.matrixWorld).invert(), M = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  o.traverse(m => {
    const aus = EGO_VISIER_AUS[m.name]; if (!aus || !m.isMesh) return; M.multiplyMatrices(inv, m.matrixWorld);
    const geo = m.geometry, P = geo.attributes.position, idx = geo.index, n = idx ? idx.count : P.count, keep = [];
    for (let i = 0; i < n; i += 3) {
      const i0 = idx ? idx.getX(i) : i, i1 = idx ? idx.getX(i + 1) : i + 1, i2 = idx ? idx.getX(i + 2) : i + 2;
      a.fromBufferAttribute(P, i0).applyMatrix4(M); b.fromBufferAttribute(P, i1).applyMatrix4(M); c.fromBufferAttribute(P, i2).applyMatrix4(M);
      if (!aus(a.add(b).add(c).multiplyScalar(1 / 3))) keep.push(i0, i1, i2);
    }
    if (keep.length === n) return;
    if (!keep.length) { m.visible = false; return; }
    const g = new THREE.BufferGeometry(); for (const k of Object.keys(geo.attributes)) g.setAttribute(k, geo.attributes[k]);   // Attribute gemeinsam, nur der Index ist neu
    g.setIndex(keep); g.boundingBox = null; g.userData.geteilt = true; m.geometry = g;
  });
  // Der hintere Visierkörper (Object_15) ist hinten offen – ohne das Okular davor sähe man in sein Inneres (Achtkant-Rand mit dunklem Loch): achteckiger Deckel an seinem hinteren Ende
  const k = o.getObjectByName('Object_15'); if (!k) return;
  const R = 0.031 / Math.cos(Math.PI / 8), pos = [], cy = 0.144, cz = -0.0415, X = -0.0525;   // Mitte und Halbmaß des Körpers aus dem Modell (y 0,110–0,178; z −0,075–−0,008)
  for (let i = 0; i < 8; i++) { const a0 = (i + 0.5) * Math.PI / 4, a1 = (i + 1.5) * Math.PI / 4; pos.push(X, cy, cz, X, cy + R * Math.cos(a1), cz + R * Math.sin(a1), X, cy + R * Math.cos(a0), cz + R * Math.sin(a0)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  const deckel = new THREE.Mesh(g, k.material); deckel.name = 'visier_deckel'; deckel.matrixAutoUpdate = true;
  k.parent.updateMatrixWorld(true); const lok = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(k.parent.matrixWorld).invert(), o.matrixWorld);   // Deckel im Rahmen von o → im Rahmen des Elternknotens
  deckel.applyMatrix4(lok); k.parent.add(deckel);
}
export function waffeZusammenfassen(g, alles = SPAREN) {
  const k = g.clone(true); k.userData = { zombi3d: g.userData.zombi3d }; k.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(k.matrixWorld).invert(), gruppen = new Map(), v = new THREE.Vector3(), M = new THREE.Matrix4(), N = new THREE.Matrix3();
  k.traverse(o => {
    const m = o.material, geo = o.geometry;
    if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.children.length || o.parent?.name === 'gefechtskopf' || o.parent?.name === 'zweibein_klapp' || Array.isArray(m) || !m?.isMeshStandardMaterial || !geo?.attributes.position || !geo.attributes.normal) return;
    if (m.map || m.normalMap || m.alphaMap || m.emissiveMap || m.roughnessMap || m.metalnessMap || m.transparent || geo.morphAttributes.position) return;
    const key = alles ? 'alle' : [m.emissive.getHex(), m.flatShading, m.side].join('|');   // 23.12. am PC nicht mehr nach Rauheit und Metall getrennt: beides steht jetzt an den Ecken (wlRM, client/waffenlack.mjs) – eine Waffe war sonst 5–8 Zeichenaufrufe je Soldat und Schattenkarte
    (gruppen.get(key) ?? gruppen.set(key, []).get(key)).push(o);
  });
  for (const liste of gruppen.values()) {
    if (liste.length < 2) continue;
    let ecken = 0, zahl = 0; for (const o of liste) { ecken += o.geometry.attributes.position.count; zahl += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
    const pos = new Float32Array(ecken * 3), nor = new Float32Array(ecken * 3), col = new Float32Array(ecken * 3), rm = alles || liste.every(o => o.material.roughness === liste[0].material.roughness && o.material.metalness === liste[0].material.metalness) ? null : new Float32Array(ecken * 2), idx = ecken > 65535 ? new Uint32Array(zahl) : new Uint16Array(zahl);
    let e = 0, i = 0, rau = 0, met = 0;
    for (const o of liste) {
      const geo = o.geometry, P = geo.attributes.position, Nn = geo.attributes.normal, c = o.material.color, n = P.count, C = o.material.vertexColors ? geo.attributes.color : null;
      M.multiplyMatrices(inv, o.matrixWorld); N.getNormalMatrix(M);
      for (let j = 0; j < n; j++) {
        v.fromBufferAttribute(P, j).applyMatrix4(M); pos[(e + j) * 3] = v.x; pos[(e + j) * 3 + 1] = v.y; pos[(e + j) * 3 + 2] = v.z;
        v.fromBufferAttribute(Nn, j).applyMatrix3(N).normalize(); nor[(e + j) * 3] = v.x; nor[(e + j) * 3 + 1] = v.y; nor[(e + j) * 3 + 2] = v.z;
        col[(e + j) * 3] = c.r * (C ? C.getX(j) : 1); col[(e + j) * 3 + 1] = c.g * (C ? C.getY(j) : 1); col[(e + j) * 3 + 2] = c.b * (C ? C.getZ(j) : 1);
        if (rm) { rm[(e + j) * 2] = o.material.roughness; rm[(e + j) * 2 + 1] = o.material.metalness; }
      }
      if (geo.index) for (let j = 0; j < geo.index.count; j++) idx[i++] = geo.index.getX(j) + e; else for (let j = 0; j < n; j++) idx[i++] = e + j;
      rau += o.material.roughness * n; met += o.material.metalness * n; e += n;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1)); if (rm) geo.setAttribute('wlRM', new THREE.BufferAttribute(rm, 2));
    const m0 = liste[0].material, mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rau / ecken, metalness: met / ecken, emissive: m0.emissive.clone(), flatShading: m0.flatShading, side: m0.side });
    const netz = new THREE.Mesh(geo, mat); netz.name = 'waffe_netz'; netz.frustumCulled = false; netz.castShadow = true; if (rm) mat.userData.wlEcken = true; netz.material = waffeLack(mat); glanz(netz);
    for (const o of liste) o.removeFromParent();
    k.add(netz);
  }
  k.traverse(o => { if (!o.isMesh) return; o.userData.z3dWaffe = true; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); });   // Waffe einer Figur: client/fernweg.mjs lässt sie weg, wo sie nicht zu sehen ist
  return k;
}

// 24.12. Gregor: „MG-Mündungsfeuer mittig auf die Mündung setzen“. Die Marke `muendung` lag in den Modellen neben dem Lauf (MG3 3,7 cm seitlich, AK 2,7 cm zu tief, PKM 1,3 cm).
// Beim Laden rückt sie in die Mitte des Laufendes (Ecken der letzten 5 mm in Laufrichtung +x).
const LAUF_WAFFEN = new Set(['pistole', 'gewehr', 'schrot', 'ak', 'pkm', 'mg3', 'mg5', 'scharf', 'g28']);
export function muendungMitten(g, f) {
  const m = LAUF_WAFFEN.has(f) && g.getObjectByName('muendung'); if (!m) return;
  g.updateMatrixWorld(true); const v = new THREE.Vector3(), netze = []; g.traverse(o => { if (o.isMesh) netze.push(o); });
  const jede = fn => { for (const o of netze) { const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) fn(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld)); } };
  let vorn = -Infinity; jede(q => { vorn = Math.max(vorn, q.x); }); if (!Number.isFinite(vorn)) return;
  const b = new THREE.Box3(); jede(q => { if (q.x > vorn - 0.005) b.expandByPoint(q); });
  b.getCenter(v); v.x = vorn; m.parent.worldToLocal(v); m.position.copy(v); m.updateMatrixWorld(true);
}

export async function waffenmodelleLaden() {
  const roh = {};   // Dateiname → Modell
  const fern = {};   // Dateiname → zusammengefasstes Modell für die Figuren (waffeZusammenfassen); die Ego-Ansicht nimmt roh
  let lage = null, sockets = null;
  try { [lage, sockets] = await Promise.all([json('daten/waffenlage.json'), json('daten/handsockets.json')]); } catch (e) { console.warn('Hand-/Waffendaten fehlen, einfache Vorgaben:', e.message); }
  // 20.12. Gregor: „ich schieße AK – keine Waffe zu sehen!?“ (auch die Bots ohne Gewehr): Lud die Seite gerade, während der Server nach dem Einspielen neu startete,
  // schlug ein Modell fehl und blieb bis zum Neuladen weg (alle Waffen, Ego-Ansicht und Figuren). Jetzt: drei schnelle Wiederholungen, danach im Hintergrund alle
  // WIEDER_S s, bis es da ist (die nächste gezogene bzw. gezeigte Waffe hat es dann; m.roh wird nachgetragen).
  const WIEDER = [1500, 4000, 9000], WIEDER_S = 15;
  const holen = async f => { for (let i = 0; ; i++) { try { return await lader.loadAsync(`modelle/${f}.glb`); } catch (e) { if (i >= WIEDER.length) throw e; await new Promise(r => setTimeout(r, WIEDER[i])); } } };
  const fehlt = new Set();
  const laden = async f => {
    try {
      const eigen = f === 'gl40', g = eigen ? gl40Bauen() : (await holen(f)).scene;   // 21.12. GL40: prozedural, kein Laden
      muendungMitten(g, f);
      await luft(); waffeLackieren(g); g.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; glanz(o); } });
      g.userData = { ...g.userData, muendung: g.getObjectByName('muendung'), vorder: g.getObjectByName('vorder'), griff: g.getObjectByName('griff') };
      await luft(); gefechtskopfTrennen(g, f); await luft(); zweibeinTrennen(g, f); if (!SPAREN) gurtBauen(g, f, glanz); roh[f] = g; try { fern[f] = waffeZusammenfassen(g); } catch (e) { console.warn('Waffe ' + f + ' nicht zusammengefasst:', e.message); }
      if (SPAREN) gurtBauen(g, f, glanz);   // Tablet/Handy: der laufende Gurt nur in der eigenen Hand, die Figuren behalten das starre Modell
      fehlt.delete(f); return true;
    } catch (e) { console.warn('Waffenmodell ' + f + ' fehlt:', e.message); fehlt.add(f); return false; }
  };
  await Promise.all([...new Set(Object.values(WAFFENDEF).flatMap(d => d.dateien))].map(laden));
  if (fehlt.size) { const t = setInterval(async () => { for (const f of [...fehlt]) if (await laden(f)) { for (const [a, d] of Object.entries(WAFFENDEF)) if (d.dateien[0] === f) m.roh[a] = roh[f]; console.info('Waffenmodell ' + f + ' nachgeladen'); } if (!fehlt.size) clearInterval(t); }, WIEDER_S * 1000); }
  const datei = (art, nr = 0) => { const d = WAFFENDEF[art]; return d && roh[d.dateien[nr % d.dateien.length]] ? d.dateien[nr % d.dateien.length] : d?.dateien.find(x => roh[x]); };
  const feind = new Map();   // 0.70.0: Waffen der feindlichen Soldaten (ak, pkm), erst bei Bedarf
  const m = {
    feindBereit: f => feind.has(f),
    feindLaden(f) {
      return lader.loadAsync(`modelle/${f}.glb`).then(({ scene: g }) => { muendungMitten(g, f); waffeLackieren(g); g.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; glanz(o); } }); gefechtskopfTrennen(g, f); zweibeinTrennen(g, f); if (!SPAREN) gurtBauen(g, f, glanz); let z = g; try { z = waffeZusammenfassen(g); z.userData = g.userData; } catch { /* dann das Original */ } feind.set(f, z); })
        .catch(e => { console.warn('Waffenmodell ' + f + ' fehlt:', e.message); feind.set(f, null); });
    },
    // Waffenobjekt wie ein Sturmgewehr gehalten; Griffpunkte aus dem Modell
    erzeugeFeind(f) {
      const g = feind.get(f); if (!g) return null;
      const o = g.clone(true);
      o.userData = { kopf: o.getObjectByName('gefechtskopf') ?? null, muendung: o.getObjectByName('muendung'), datei: f, schluessel: 'gewehr', art: 'gewehr', haltung: 'aim', klasse: 'lang', hintenX: g.userData.zombi3d?.hintenX ?? 0, vorneX: g.userData.zombi3d?.vorneX ?? 0 };
      punkteAnwenden(o, { griff: [0, 0, 0], vorder: o.getObjectByName('vorder')?.position.toArray() ?? null });
      gurtBeleben(o, WAFFEN[f]?.pause);
      zweibeinBeleben(o);   // 21.12. MG der Soldaten: Zweibein liegend und aufgelegt ausgeklappt (client/gegnerklient.mjs, MERKMAL_AUFGELEGT)
      return o;
    },
    lage, sockets,   // die geladenen JSON (die Werkstatt ändert sie im Speicher; neue Waffenobjekte übernehmen die Werte)
    // Rohmodelle je Waffenart (erste Variante) – für die Ego-Ansicht
    roh: Object.fromEntries(Object.keys(WAFFENDEF).map(a => [a, roh[datei(a)]]).filter(([, x]) => x)),
    // neues Waffenobjekt: nr = Variante (z. B. Messer). alt = true: Comic-Helden, Lage relativ zum rechten Socket (Kind des Sockets); sonst Griffpunkte (Kind der Figurgruppe bzw. des Ego-Halters)
    // original = true: das unveränderte Modell (Ego-Ansicht, aus der Nähe); sonst das zusammengefasste
    erzeuge(art, nr = 0, held = null, alt = false, original = false) {
      const f = datei(art, nr); if (!f) return null;
      const o = ((!original && fern[f]) || roh[f]).clone(true), k = LAGE_SCHLUESSEL[f];
      o.userData = { kopf: o.getObjectByName('gefechtskopf') ?? null, muendung: (art === 'gp30' && o.getObjectByName('muendung_gp')) || o.getObjectByName('muendung'), datei: f, schluessel: k, art, haltung: WAFFENDEF[art].haltung, klasse: KLASSE[art] ?? 'nah', hintenX: roh[f].userData.zombi3d?.hintenX ?? 0, vorneX: roh[f].userData.zombi3d?.vorneX ?? 0 };
      gurtBeleben(o, WAFFEN[art]?.pause, original);
      zweibeinBeleben(o);   // 3b MG3/PKM: Zweibein klappt im Liegen aus (userData.zweibeinSoll, client/zweibein.mjs)
      if (alt) { Object.assign(o.userData, { griff: o.getObjectByName('griff'), vorder: o.getObjectByName('vorder'), anzug: 0 }); const e = m.lageAlt(f, held); if (e) lageAnwenden(o, e); return o; }
      const wie = KRIEGSWAFFEN.includes(k) && lage?.waffen?.gewehr ? { ...lage.waffen.gewehr, vorder: o.getObjectByName('vorder')?.position.toArray() ?? null } : null;
      punkteAnwenden(o, lage?.waffen?.[k] ?? wie ?? { griff: [0, 0, 0], vorder: o.getObjectByName('vorder')?.position.toArray() ?? null }, m.groesse(held, k));
      return o;
    },
    groesse(held, k) { return lage?.groesse?.[held]?.[k] ?? 1; },
    // Fassung 2 (Block alt): helden.<held>.<waffe>, sonst die Vorgabe waffen.<waffe>
    lageAlt(f, held = null) { const k = LAGE_SCHLUESSEL[f]; return lage?.alt?.helden?.[held]?.[k] ?? lage?.alt?.waffen?.[k] ?? null; },
  };
  return m;
}

// Waffenkiste (Quaternius-Truhe, CC0): Objekt für die Szene
export async function kisteLaden() {
  try { const g = (await lader.loadAsync('modelle/kiste.glb')).scene; g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); g.scale.setScalar(1.6); return g; } catch (e) { console.warn('Kiste fehlt:', e.message); return null; }
}
