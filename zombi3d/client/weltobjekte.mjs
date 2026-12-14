// Behälter-Objekte in der Szene (M3): Autos (4 Kenney-Modelle, je Typ ein InstancedMesh je Teil), Mülltonnen, Kisten/Paletten (InstancedMesh) – seit 0.36.0
// je Weltkachel (gemeinsam/kacheln.mjs, Geometrien und Materialien teilen sich die Kacheln) –, Safehouse-Kiste, Boden-Gegenstände (Beutel/Waffen als kleine Figuren aus einfachen Formen). Alle CC0, Quellen: modelle/QUELLEN.txt.
// Fahrzeuge (seit 0.11.0): Art und Maße aus gemeinsam/fahrzeuge.mjs, Modelle client/modelle/fahrzeuge/<art>.glb (tools/fahrzeuge_bauen.mjs, Längsachse z); auf die Länge skaliert.
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { mitMassen, WRACKS, ZIELARTEN, zielAktiv } from '../gemeinsam/fahrzeuge.mjs';
import { krieg } from './spielart.mjs';
import { lageAufGelaende } from '../gemeinsam/fahren.mjs';
import { tarnnetz } from './tarnnetz.mjs';
import { tonnenMaterial, TONNEN_FARBEN } from './muelltonne.mjs';
import { kisteBauen, KistenOptik } from './kisten.mjs';
import { palettenAlt } from './palettenholz.mjs';
import { PALETTE, NEBENKISTE, kisteDreh, kisteHub } from '../gemeinsam/kisten.mjs';
import { kachelNr, kachelZahl } from '../gemeinsam/kacheln.mjs';
import { SPAREN, KLEINKRAM_SPAR } from './sparen.mjs';
import { InstanzSicht } from './instanzsicht.mjs';

const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
// Fahrzeuge (0.45.2): die zusammengefasste Karosserie hat teils falsch herum zeigende Flächen (Transporter wirkten von manchen Seiten durchsichtig) → beidseitig zeichnen
// 0.90.1: alle Materialien (Grad, Buk, Panzir, Smerch, Iskander, P-15, Puma, PzH, RTW hatten einseitigen „lack“ – Fahrerhaus/Türen von innen bzw. schräg durchsichtig)
const beidseitig = g => { g.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) m.side = THREE.DoubleSide; }); return g; };
export const laden = async (n, leise = false) => { try { const g = (await lader.loadAsync('modelle/' + n + '.glb')).scene; if (n === 'fahrzeuge/leopard' || n === 'fahrzeuge/leopard_lod') tarnnetz(g, n.endsWith('_lod'));
    return n.startsWith('fahrzeuge/') ? beidseitig(g) : g; } catch (e) { if (!leise) console.warn('Modell ' + n + ' fehlt:', e.message); return null; } };
export const AUTO_BLOCK = 2;   // Kacheln je Seite
const AUTO_FARBEN = [0xffffff, 0xe8e0d0, 0xb8c4d8, 0xd8b8b8, 0xc8d8c0, 0x9aa0a8];   // Tönung auf die Kenney-Farben (instanceColor multipliziert)
const LACK = [0xffffff, 0x50545c, 0x6f86c0, 0xc0605a, 0xe8e0d0, 0x7f9a86];   // 0.62.0 BMW und Golf (hell im Modell): deutlich verschiedene Lacke

// Teile eines Modells (Mesh + Matrix relativ zur Wurzel), Modell auf Zielmaße skaliert und mit Fußpunkt y = 0 in der Mitte
export function teile(szene, ziel) {
  szene.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(szene), sz = bb.getSize(new THREE.Vector3()), mitte = bb.getCenter(new THREE.Vector3());
  const korr = new THREE.Matrix4();
  if (ziel.laenge) { const f = ziel.laenge / Math.max(sz.x, sz.z); korr.makeScale(f, f, f); }
  else if (ziel.hoehe) { const f = ziel.hoehe / sz.y; korr.makeScale(f, f, f); }
  const verschieb = new THREE.Matrix4().makeTranslation(-mitte.x, -bb.min.y, -mitte.z), aus = [];
  // Räder, Ketten und Laufrollen sind im Modell eigene Knoten (rad_…/kette_…/rolle_…, E7/E13), damit fahrende Fahrzeuge sie bewegen. Geparkt wären das je Art bis zu vier Zeichenaufrufe mehr:
  // hier je Material zu einem Netz zusammengefasst.
  const fahrwerk = new Map();
  szene.traverse(o => {
    if (!o.isMesh) return;
    const m = new THREE.Matrix4().copy(korr).multiply(verschieb).multiply(o.matrixWorld);
    let beweglich = false; for (let p = o.parent; p && !beweglich; p = p.parent) beweglich = /^(rad|kette|rolle)_/.test(p.name);
    if (beweglich && !o.material.vertexColors && o.geometry.attributes.normal) { let l = fahrwerk.get(o.material); if (!l) fahrwerk.set(o.material, l = []); l.push({ geo: o.geometry, m }); }
    else aus.push({ geo: o.geometry, mat: o.material, m });
  });
  for (const [mat, l] of fahrwerk) aus.push(l.length === 1 ? { geo: l[0].geo, mat, m: l[0].m } : { geo: verschmelzen(l), mat, m: new THREE.Matrix4() });
  return aus;
}
// Mehrere Netze desselben Materials zu einem (Lage eingerechnet; Ort, Normale, UV als Gleitkomma – die Modelle sind quantisiert, getX/fromBufferAttribute rechnen zurück)
function verschmelzen(liste) {
  let nv = 0, ni = 0; for (const { geo } of liste) { nv += geo.attributes.position.count; ni += geo.index ? geo.index.count : geo.attributes.position.count; }
  const mitUv = liste.every(e => e.geo.attributes.uv), pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = mitUv ? new Float32Array(nv * 2) : null, idx = new Uint32Array(ni);
  const v = new THREE.Vector3(), nm = new THREE.Matrix3(); let v0 = 0, i0 = 0;
  for (const { geo, m } of liste) {
    const p = geo.attributes.position, n = geo.attributes.normal, t = geo.attributes.uv; nm.getNormalMatrix(m);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(pos, (v0 + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(nor, (v0 + i) * 3);
      if (uv) { uv[(v0 + i) * 2] = t.getX(i); uv[(v0 + i) * 2 + 1] = t.getY(i); }
    }
    const n3 = geo.index ? geo.index.count : p.count; for (let i = 0; i < n3; i++) idx[i0 + i] = v0 + (geo.index ? geo.index.getX(i) : i);
    v0 += p.count; i0 += n3;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); if (uv) g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}
// 13.12. Gregor: Transporter mit Werbung – Bilder client/werbung/transporter_<motiv>.jpg (mit Google Gemini erzeugt, erfundene Betriebe, © Gregor Wolf, CC BY 4.0).
// Etwa jeder zweite Kleinbus/Lieferwagen trägt beidseitig eine Folie auf der Seitenwand (beim Kleinbus über den hinteren Fenstern), fest je Fahrzeug (Index).
// Fläche in Teilen von Länge (z, + = vorn) und Höhe; Breite, Neigung der Seitenwand und Fahrtrichtung kommen aus den Eckpunkten des Modells.
export const WERBE_MOTIVE = ['baeckerei', 'elektro', 'heizung', 'umzug', 'getraenke', 'gaertnerei', 'pflege', 'maler'];
const WERBE_FLAECHE = { sprinter: { z0: -0.44, z1: 0.04, y0: 0.31, y1: 0.78 }, iveco: { z0: -0.42, z1: 0.12, y0: 0.29, y1: 0.77 } };
export const werbeMotiv = (art, i) => !WERBE_FLAECHE[art] || ((i * 2654435761) >>> 0) % 100 >= 50 ? -1 : (i * 7 + 3) % WERBE_MOTIVE.length;
const werbeMat = new Map(), werbeGeo = new Map();
function werbeTeil(art, motiv, tl, l, h) {
  let geo = werbeGeo.get(art);
  if (!geo) {
    const F = WERBE_FLAECHE[art], V = new THREE.Vector3(); let vorn = -Infinity, hinten = -Infinity; const pkt = [];
    for (const t of tl) { const p = t.geo.attributes.position; for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i).applyMatrix4(t.m); pkt.push(V.x, V.y, V.z); if (V.z > l * 0.38) vorn = Math.max(vorn, V.y); if (V.z < -l * 0.38) hinten = Math.max(hinten, V.y); } }
    const s = vorn < hinten ? 1 : -1, z0 = Math.min(F.z0, F.z1) * l * s, z1 = Math.max(F.z0, F.z1) * l * s, za = Math.min(z0, z1), zb = Math.max(z0, z1), y0 = F.y0 * h, y1 = F.y1 * h;
    const breite = sx => { let xu = 0, xo = 0; for (let i = 0; i < pkt.length; i += 3) { const [x, y, z] = [pkt[i] * sx, pkt[i + 1], pkt[i + 2]]; if (z < za - 0.1 || z > zb + 0.1 || x <= 0) continue; if (y >= y0 - 0.05 && y < y0 + 0.25) xu = Math.max(xu, x); if (y > y1 - 0.25 && y <= y1 + 0.05) xo = Math.max(xo, x); } if (!xu || !xo) xu = xo = Math.max(xu, xo) || 0.98; return [xu, xo]; };   // je Seite (Schiebetür links steht weiter vor)
    const pos = [], nor = [], uv = [], idx = [], vo = 0.02;
    for (const sx of [1, -1]) {   // u läuft für den Betrachter von links nach rechts: rechte Seite (+x) nach hinten (−z·s), linke Seite nach vorn
      const [xu, xo] = breite(sx), b = pos.length / 3, zl = sx > 0 ? (s > 0 ? zb : za) : (s > 0 ? za : zb), zr = sx > 0 ? (s > 0 ? za : zb) : (s > 0 ? zb : za), nx = sx, ny = (xu - xo) / (y1 - y0), nl = Math.hypot(nx, ny);
      for (const [z, y, x, u, v] of [[zl, y0, xu, 0, 0], [zr, y0, xu, 1, 0], [zr, y1, xo, 1, 1], [zl, y1, xo, 0, 1]]) { pos.push(sx * (x + vo), y, z); nor.push(nx / nl, ny / nl, 0); uv.push(u, v); }
      const a = (b, c, d) => idx.push(b, c, d); if (sx * s > 0) { a(b, b + 1, b + 2); a(b, b + 2, b + 3); } else { a(b, b + 2, b + 1); a(b, b + 3, b + 2); }
    }
    geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeBoundingSphere();
    werbeGeo.set(art, geo);
  }
  let mat = werbeMat.get(motiv);
  if (!mat) { const tex = new THREE.TextureLoader().load('werbung/transporter_' + WERBE_MOTIVE[motiv] + '.jpg'); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; werbeMat.set(motiv, mat = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); }
  return { geo, mat, m: new THREE.Matrix4() };
}
// Instanz n eines geparkten Fahrzeugs ausblenden (es fährt jetzt als eigenes Objekt) – Maßstab 0
export function instanzAus(eintrag) { if (!eintrag || eintrag.aus) return; eintrag.aus = true; if (eintrag.gr) ordnen(eintrag.gr); }
// Instanzen eines Fahrzeug-Blocks nach Stufe ordnen (0.45.0): e.stufe 0 = volles Modell, 1 = Fernstufe (<art>_lod.glb, ≤ ~3000 Dreiecke), 2 = ausgeblendet (jenseits der Sichtweite niedriger Stufen);
// benutzte Fahrzeuge (e.aus) fehlen. Die Instanzen stehen dicht am Anfang (im.count), denn auch ein auf Maßstab 0 gesetzter Eintrag kostet noch die Eckpunkte. e.n = Platz im vollen Netz (-1: nicht darin).
const OM = new THREE.Matrix4(), OC = new THREE.Color();
function ordnen({ g, ms, ms2 }) {
  let a = 0, b = 0;
  for (let i = 0; i < g.autos.length; i++) {
    const e = g.autos[i], p = g.pos[i]; e.n = -1;
    if (e.aus || e.stufe === 2) continue;
    const voll = e.stufe === 0 || !ms2, satz = voll ? ms : ms2, tl = voll ? g.teile : g.lod, platz = voll ? a++ : b++;
    satz.forEach((im, k) => { OM.copy(p.lage).multiply(tl[k].m); im.setMatrixAt(platz, OM); if (p.farbe !== undefined) im.setColorAt(platz, OC.set(p.farbe)); });
    if (voll) e.n = platz;
  }
  for (const [satz, n] of [[ms, a], [ms2, b]]) for (const im of satz ?? []) { im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
}
// Stufe eines Fahrzeugs nach Abstand d zum Betrachter (Rückkehr-Schwellen gegen Flackern); Grenzen je Grafikstufe: niedrig (sicht ≤ 330) ab 22 m Fernstufe, jenseits 0,65 · sicht weg
export function autoStufe(e, d, sicht) {
  const niedrig = sicht <= 330, lodAb = niedrig ? 22 : 40, weg = niedrig ? sicht * 0.65 : Infinity, s = e.stufe;
  if (d > weg) return 2;
  if (s === 2) return d < weg * 0.95 ? (d > lodAb ? 1 : 0) : 2;
  if (s === 1) return d < lodAb * 0.85 ? 0 : 1;
  return d > lodAb ? 1 : 0;
}
// Maßstab und Verschiebung wie teile(): Modell auf die Länge, Fußpunkt y = 0 in der Mitte → { f, x, y, z } (Lage der Modellwurzel im Fahrzeugrahmen)
export function modellLage(szene, laenge) {
  szene.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(szene), sz = bb.getSize(new THREE.Vector3()), mitte = bb.getCenter(new THREE.Vector3()), f = laenge / Math.max(sz.x, sz.z);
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
    pos.forEach((p, k) => { if (p.lage) M.copy(p.lage).multiply(t.m); else { T.makeTranslation(p.x, p.y, p.z); R.makeRotationY(p.w); M.copy(T).multiply(R).multiply(t.m); } if (p.s) M.multiply(new THREE.Matrix4().makeScale(p.s, p.s, p.s)); im.setMatrixAt(k, M); if (p.farbe !== undefined) im.setColorAt(k, C.setHex(p.farbe)); });
    im.castShadow = schatten; im.receiveShadow = true; im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); scene.add(im); aus.push(im);
  }
  return aus;
}

export async function weltobjekteBauen(scene, daten) {
  const { gelaende, behaelter, autos, meta } = daten, aus = { meshes: [] };   // meshes: alle stehenden InstancedMesh (Messung/Prüfung)
  const hoch = (x, z) => gelaende.hoeheAn(x, z);
  // Fahrzeuge je Art: Modell auf die echte Länge, mit Neigung und Schräglage auf dem Gelände (parkLage); zivile Autos leicht getönt
  const liste = mitMassen(autos), arten = [...new Set(liste.map(a => a.art))];
  const [mods, lods, wracks] = await Promise.all([Promise.all(arten.map(a => laden('fahrzeuge/' + a))), Promise.all(arten.map(a => laden('fahrzeuge/' + a + '_lod', true))), Promise.all(WRACKS.map(w => laden('fahrzeuge/' + w.datei)))]);
  aus.fahrzeuge = { modelle: new Map(), fern: new Map(), instanz: new Map(), liste, wracks };   // wracks: ausgebrannte Autos (E11)   // für fahrende Fahrzeuge (client/fahrzeugdarstellung.mjs): Modell je Art, Instanz je Auto-Index
  // Kleinkram je Kachel, Fahrzeuge je Block aus AUTO_BLOCK × AUTO_BLOCK Kacheln (weniger Zeichenaufrufe: es gibt viele Arten): Nummer → Map Schlüssel → Gruppe
  // { teile (Modellteile), schatten, klein (nur nah), pos: [], autos: [Instanz-Einträge] }
  const kn = kachelZahl(meta), blockVon = k => Math.floor(Math.floor(k / kn) / AUTO_BLOCK) * kn + Math.floor((k % kn) / AUTO_BLOCK);
  const jeKachel = new Map(), jeBlock = new Map(), gruppe = (x, z, schluessel, wie, block = false) => {
    const k = kachelNr(meta, x, z), wo = block ? jeBlock : jeKachel, nr = block ? blockVon(k) : k; let m = wo.get(nr); if (!m) wo.set(nr, m = new Map());
    let g = m.get(schluessel); if (!g) m.set(schluessel, g = { schatten: true, klein: false, autos: null, pos: [], ...wie }); return g;
  };
  arten.forEach((art, k) => {
    if (!mods[k]) return;
    aus.fahrzeuge.modelle.set(art, mods[k]); if (lods[k]) aus.fahrzeuge.fern.set(art, lods[k]);   // 0.99.146 Fernmodell auch für fahrende Fahrzeuge (client/fahrzeugdarstellung.mjs)
    const tl = teile(mods[k], { laenge: liste.find(a => a.art === art).l });
    const lodTl = lods[k] ? teile(lods[k], { laenge: liste.find(a => a.art === art).l }) : null;   // Fernstufe (tools/fahrzeuge_lod.mjs)
    let nr = 0;
    liste.forEach((a, i) => {
      if (a.art !== art) return;
      const wm = werbeMotiv(art, i), wt = wm >= 0 ? werbeTeil(art, wm, tl, a.l ?? liste.find(q => q.art === art).l, a.h ?? 2.5) : null;   // 13.12. Transporter-Werbung
      const g = gruppe(a.x, a.z, 'auto:' + art + (wt ? ':w' + wm : ''), { teile: wt ? [...tl, wt] : tl, lod: lodTl && wt ? [...lodTl, wt] : lodTl, autos: [] }, true), e = { art, n: g.pos.length, meshes: null, aus: false, x: a.x, z: a.z, stufe: 0, gr: null };
      const farbe = art === 'limousine' || art === 'golf' ? LACK[nr % LACK.length] : art === 'opel' || art === 'passat' || art === 'octavia' ? AUTO_FARBEN[nr % AUTO_FARBEN.length] : undefined; nr++;
      g.pos.push({ lage: parkLage(gelaende, a), farbe }); g.autos.push(e); aus.fahrzeuge.instanz.set(i, e);
    });
  });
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
        const ms2 = g.lod ? instanzen(scene, g.lod, g.pos, g.schatten) : null, gr = { g, ms, ms2 }; if (ms2) inhalt.meshes.push(...ms2);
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
