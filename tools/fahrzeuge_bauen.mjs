// Fahrzeugmodelle für Zombi3D (0.11.0) aus ~/code/zombi3d-quellen bauen → zombi3d/client/modelle/fahrzeuge/<art>.glb
// Schritte: Spec/Gloss → Metal/Rough, flache Bodenscheiben entfernen, Skelett/Animationen weg, Längsachse auf z, Teile je Material zusammenfassen,
// Texturen ≤ 1024 px als WebP, meshopt; Panzer: Turm und Rohr als eigene Knoten (TURM); Räder und Ketten als eigene Knoten (RAEDER, KETTE, seit E7). Maße/Skalierung macht der Client (gemeinsam/fahrzeuge.mjs). Aufruf: node tools/fahrzeuge_bauen.mjs [art …]
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import os from 'node:os';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { metalRough, dedup, prune, flatten, join, weld, unweld, textureCompress, meshopt, getBounds, simplify } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import draco3d from 'draco3dgltf';
import sharp from 'sharp';
import { fleckTextur, natoTextur, SVG_N, SVG_KREUZ } from './tarnmuster.mjs';
import { TEILE, teilen, stuecke } from './fahrzeug_teile.mjs';

const Q = path.join(os.homedir(), 'code/zombi3d-quellen'), SF = path.join(Q, 'sketchfab');
const AUS = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/fahrzeuge');
const FN = path.join(SF, 'fahrzeuge-neu');
export const QUELLEN = {
  opel: path.join(SF, 'k2_A4/opel_astra_2008_from_scan.glb'), limousine: path.join(FN, 'e46.glb'),
  passat: path.join(FN, 'passat.glb'), octavia: path.join(FN, 'octavia.glb'), golf: path.join(FN, 'golf_r32.glb'), sprinter: path.join(FN, 'sprinter.glb'), iveco: path.join(FN, 'iveco.glb'),
  polizei: path.join(SF, 'k2_T1/volkswagen_transporter_polizei.glb'), feuerwehr: path.join(FN, 'feuerwehr_lf.glb'), rtw: path.join(SF, 'k2_T4/ambulance.glb'),
  bus: path.join(FN, 'bus_man.glb'),   // 24.12. gebaut wird der Bus jetzt mit tools/bus_bauen.mjs (durchsichtige Scheiben, Sitze, Beschriftung); hier nicht mehr aufrufen
  t80: path.join(SF, 'gefecht/t90_yantung/t90_sauber.glb'),   // seit 5.12. (0.92.2, Gregor: „der T-72 sieht scheiße aus“): T-90 von Yantung77, roter Stern/Flagge übermalt (LIZENZ.md)
  t72: path.join(SF, 'gefecht/low_poly_t-72_tank_-_game_ready/scene.gltf'),   // 4.12.–5.12. T-72 von MrTheRich (nur noch Wanne der 2S19, tools/haubitzen_bauen.mjs)
  boxer: path.join(SF, 'gefecht/boxer_apc_low-poly/scene.gltf'),
  // Gefecht: Ziele der erfundenen Armee (Raketenwerfer, Flugabwehr, Raketenstarter; Herkunft geprüft 4.12., siehe zombi3d-quellen/sketchfab/gefecht/PRUEFUNG-…md)
  grad: path.join(SF, 'gefecht/bm21_grad/scene.gltf'), smerch: path.join(SF, 'gefecht/bm30_smerch/scene.gltf'),
  iskander: path.join(SF, 'gefecht/iskander_m/scene.gltf'), panzir: path.join(SF, 'gefecht/pantsir_s1/a/scene.gltf'),
  p15: path.join(SF, 'gefecht/p15_radar/scene.gltf'), buk: path.join(SF, 'gefecht/buk_azlan/scene.gltf'),   // Buk-Startfahrzeug (azlan)   // Radarstation P-15 auf ZIL-157 (Labus), stark vereinfacht   // Gefecht: Bundeswehr (Boxer von ScurvyWoof)
  btr82: path.join(SF, 'gefecht/low_poly_btr_82/scene.gltf'), kamaz: path.join(SF, 'gefecht/kamaz_5330/scene.gltf'),   // Gefecht: Fahrzeuge der erfundenen Armee
  leopard: path.join(SF, 'k2_K1/leopard_2a6.glb'), marder: path.join(SF, 'k2_P1/marder_ifv.glb'), unimog: path.join(SF, 'k2_L1/unimog_truck.glb'),
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder, 'draco3d.decoder': await draco3d.createDecoderModule() });
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
fs.mkdirSync(AUS, { recursive: true });

// Turm und Rohr (0.16.0, fahrbare Panzer): Teile des Turms kommen unter den Knoten `turm` (Drehpunkt = Turmachse), das Rohr darunter unter `rohr` (Drehpunkt = Schildzapfen);
// so fasst join() nur innerhalb von Wanne, Turm und Rohr zusammen und der Client dreht die Knoten (client/fahrzeugdarstellung.mjs). Auswahl nach Knoten- bzw. Materialname;
// Drehpunkte in Modellkoordinaten nach dem Ausrichten (Längsachse z, vorn = +z).
export const TURM = {
  t80: { turm: /^(Turret|M Gun|Cube\.004|Radio|L [bB]ulb)/, rohr: /^Main Gun_/, achse: [0, 1.01, -0.13], zapfen: [0, 0.71, 0.95] },   // T-90: Knoten „Empty“ (Turm) und „Main Gun Rotator“ (Schildzapfen)
  t72: { turm: /^gelenk_turm$/, rohr: /^gelenk_rohr$/, achse: [0, 1.13, -0.06], zapfen: [0, 1.26, 0.53] },   // Knochen Turret_07/Barrel_08
  btr82: { wahl: (n, c) => n === 'Object_303' ? 'rohr' : c[1] > 2.2 && c[2] > -0.3 && c[2] < 2.3 && Math.abs(c[0]) < 0.8 ? 'turm' : null, achse: [0, 2.05, 0.8], zapfen: [0, 2.65, 1.1] },
  leopard: { turm: /^(head|gun)_/, rohr: /^cannon_/, achse: [0, 0.84, 0], zapfen: [0, 1.44, 1.2] },
  marder: { turm: /^(turret|gun|mgun|rocket|cover)/, rohr: /^(gun_base|gun_rot_base|mgun)/, achse: [-0.1, 2.0, -3.6], zapfen: [-0.125, 2.7, -3.55], nachMaterial: true },
};
function turmMerken(doc, art) {
  const t = TURM[art]; if (!t) return;
  for (const n of doc.getRoot().listNodes()) {
    const m = n.getMesh(); if (!m) continue;
    if (t.wahl) { const b = getBounds(n), teil = t.wahl(n.getName(), [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2)); if (teil) n.setExtras({ teil }); continue; }
    const name = t.nachMaterial ? (m.listPrimitives()[0]?.getMaterial()?.getName() ?? '') : n.getName();
    if (t.rohr.test(name)) n.setExtras({ teil: 'rohr' }); else if (t.turm.test(name)) n.setExtras({ teil: 'turm' });
  }
}
function turmTrennen(doc, szene, art) {
  const t = TURM[art]; if (!t) return;
  const turm = doc.createNode('turm').setTranslation(t.achse), rohr = doc.createNode('rohr').setTranslation(t.zapfen.map((v, i) => v - t.achse[i]));
  turm.addChild(rohr); let nt = 0, nr = 0;
  for (const n of doc.getRoot().listNodes()) {
    const m = n.getMesh(); if (!m || n === turm || n === rohr) continue;
    const teil = n.getExtras()?.teil, zuRohr = teil === 'rohr'; if (teil !== 'turm' && teil !== 'rohr') continue;
    n.setExtras({});
    const w = n.getWorldMatrix().slice(), p = zuRohr ? t.zapfen : t.achse;   // nach flatten(): Weltmatrix = eigene Matrix; Drehpunkt abziehen
    w[12] -= p[0]; w[13] -= p[1]; w[14] -= p[2];
    n.getParentNode()?.removeChild(n); szene.removeChild(n); n.setMatrix(w); (zuRohr ? rohr : turm).addChild(n); if (zuRohr) nr++; else nt++;
  }
  szene.addChild(turm);
  console.log(`  ${art}: Turm ${nt} Teile, Rohr ${nr} Teile`);
}

// ---- Räder und Ketten (E7): eigene Knoten, damit der Client sie dreht bzw. die Kettentextur laufen lässt (client/fahrzeugdarstellung.mjs) ----
// RAEDER: Knotennamen der Räder in der Quelle. Jedes Rad (oder die Hinterachse als Ganzes) kommt unter einen Knoten `rad_<v|h><l|r|>` mit Drehpunkt in der Radmitte;
// vorn/hinten und links/rechts ergeben sich aus der Lage (vorn = +z, links = +x). Opel, Limousine und Polizeiwagen sind ein einziges Netz – ihre Räder trennt
// `teilen()` (tools/fahrzeug_teile.mjs) als zusammenhängende Netzstücke heraus, ebenso die Laufrollen des Leopard (E13).
export const RAEDER = {
  btr82: /^Object_(380|382|384|386|389|391|393|395|428|431|434|436|439|441|444|446)$/,
  golf: /^(schnitt_rad|(Tyre_low\.02[34]|Badge2_front\.078|WheelRimBack\.012)_.*)$/,
  passat: /^(Object_(14|15|17|18|20|21|23|24)|schnitt_rad)$/, octavia: /^Object_(15|16|18|19|21|22|24|25|27|28|30|31|33|34|36|37)$/,
  bus: /^Circle\.(004|007|009|026|027|036|038|039)_Material\.03[67]_0$/, unimog: /_Wheel_0$/, rtw: /^Object_(20|22|24|26)$/,
};
// Laufrollen als eigene Knoten in der Quelle (Kettenfahrzeuge): Knotenname → Knoten rolle_<l|r><nr> (drehen sich mit der Kette, client/laufrollen.mjs)
export const ROLLEN = { t80: /Wheel/ };
// Räder, deren Teile (Reifen, Felge, Bremsscheibe) in der Quelle eigene Knoten unter einem Eltern-Knoten je Rad sind: Name des Eltern-Knotens
export const RAEDER_ELTERN = { sprinter: /^(disk|tire)[FR][LR]_/ };
// Räder aus mehreren Teilen (und beide Zwillingsreifen einer Seite) zu EINEM Knoten je Ecke des Fahrzeugs zusammenfassen (Reifen und Felge rollen gemeinsam)
// Mehrachser: Reifen und Nabe je Achse und Seite zusammenfassen (Teile, deren Mitten weniger als 0,5 m auseinander liegen)
const RAEDER_NAH = new Set(['btr82', 'kamaz', 'boxer']);
const RAEDER_VEREINT = new Set(['passat', 'octavia', 'golf', 'sprinter', 'iveco', 'feuerwehr', 'bus']);
// Werkstoffe ohne Umgebungsbild: voll metallische Teile (metallic 1) erscheinen im Spiel schwarz → Metallanteil auf 0,3 senken; KOERPER: Lackfarbe (linear) einzelner Werkstoffe festlegen
const ENTMETALLISIEREN = new Set(['passat', 'octavia', 'bus', 'limousine', 'golf']);
const KOERPER = { passat: { material: [0.42, 0.43, 0.46, 1] }, octavia: { material_2: [0.1, 0.22, 0.55, 1], material: [0.1, 0.22, 0.55, 1] }, bus: { Material: [0.06, 0.1, 0.14, 0.62] }, golf: { Paint2: [0.55, 0.57, 0.6, 1], LicenseWhite: [0.7, 0.7, 0.7, 1], LicenseYellow: [0.7, 0.7, 0.7, 1] } };
// Vereinfachen (Anteil der Dreiecke, die bleiben): Quelle hat zu viele Dreiecke
// 0.85.1 Ziele weniger vereinfacht: zu starkes Vereinfachen riss Scheiben und Flächen heraus (durchsichtig) und ließ Splitter stehen
const VEREINFACHEN = { bus: 0.3, golf: 0.17, grad: 0.45, panzir: 0.5, p15: 0.2, buk: 0.7 };
const FEHLER = { grad: 0.012, panzir: 0.01, p15: 0.015, buk: 0.008 };   // zulässige Abweichung (Anteil der Modellgröße) für Ziele: Fernsicht genügt
// Knoten, die nicht ins Modell gehören 
const WEG = { golf: /^(Cube\.065|Headlight_glass\.011|WindscreenRear\.011_GlassHeater)/,   // Golf: Sitze (hinter dunklem Glas unsichtbar), Scheinwerferglas und Heizfäden (würden deckend dunkel)
  bus: /^(Headlight Covers__0|Plane\.061_Material\.005_0|Layer_001\.008_Badge Color_0)$/ };   // Bus: verirrte Teile weit unter/über dem Fahrzeug (Scheinwerferblende, Plakette)
// Knoten nach Lage entfernen (Quellkoordinaten): Iskander – die Quelle zeigt Starter und Ladefahrzeug nebeneinander, nur der Starter bleibt; P-15 – nur der Lkw in Marschlage
const WEG_LAGE = { iskander: b => b.min[0] > 0.03, p15: b => (b.min[0] + b.max[0]) / 2 > 1.5 };   // P-15: zweiter Lkw mit aufgerichteter Gitterantenne (zerfällt beim Vereinfachen) weg
// Maßstab der Quelle (Modellmeter je Quelleinheit), wo sie winzig ist – Abzeichen und Schwellen rechnen in Metern
const SKALA = { iskander: 94 };
// Zusätzliche Drehung um die Hochachse, wo das Modell sonst rückwärts stünde (vorn muss +z sein)
const DREH = { rtw: Math.PI, btr82: Math.PI, smerch: Math.PI, panzir: Math.PI, buk: Math.PI };
// Bus: ohne das Skelett der Quelle steht der Aufbau um 180° gedreht zu den Rädern – die Räder werden um die Hochachse (durch den Ursprung) passend gedreht
const RAEDER_WENDEN = {};
// Dreiecke aus einem Netz heraustrennen (Quellkoordinaten): Passat – Achsen über beide Seiten; Leopard – beide Ketten sind ein Netz
const SCHNITT = {
  golf: [{ aus: /^(Tyre_low\.02[34]|Badge2_front\.078|WheelRimBack\.012)_/, name: 'schnitt_rad', test: (a, b, c) => a[0] + b[0] + c[0] > 0 }],   // R32: je Achse ein Netz über beide Seiten
  passat: [{ aus: /^Object_(14|15|17|18|20|21|23|24)$/, name: 'schnitt_rad', test: (a, b, c) => a[2] + b[2] + c[2] > 0 }],   // Achsen: ein Netz über beide Seiten → rechts/links trennen
  leopard: [{ aus: /^rail_/, name: 'schnitt_kette_l', test: (a, b, c) => a[0] + b[0] + c[0] > 0 }],
};
// Ketten: linke/rechte Kette nach Knoten- bzw. Materialname → Knoten `kette_l`/`kette_r`; extras.kette = [UV-Achse (0 = u, 1 = v), UV je Modell-Meter in Fahrtrichtung am Boden]
export const KETTE = {
  leopard: { l: /^schnitt_kette_l$/, r: /^rail_/ },
  marder: { l: /^trackl/, r: /^trackr/, nachMaterial: true },
  t80: { l: /^Track L/, r: /^Track R/ },
  t72: { l: /^gelenk_kette_p$/, r: /^gelenk_kette_n$/ },
};
const mal = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
function dreiecke(prim) { const ix = prim.getIndices(), n = ix ? ix.getCount() : prim.getAttribute('POSITION').getCount(), a = []; for (let i = 0; i < n; i++) a.push(ix ? ix.getScalar(i) : i); return a; }
function schneiden(doc, art) {
  for (const sch of SCHNITT[art] ?? []) for (const n of doc.getRoot().listNodes()) {
    const mesh = n.getMesh(); if (!mesh || !sch.aus.test(n.getName())) continue;
    const w = n.getWorldMatrix(), neu = doc.createMesh(sch.name); let anz = 0;
    for (const prim of mesh.listPrimitives()) {
      if (prim.getMode() !== 4) continue;
      const pos = prim.getAttribute('POSITION'), ix = dreiecke(prim), drin = [], rest = [], P = i => mal(w, pos.getElement(i, []));
      for (let i = 0; i + 2 < ix.length; i += 3) (sch.test(P(ix[i]), P(ix[i + 1]), P(ix[i + 2])) ? drin : rest).push(ix[i], ix[i + 1], ix[i + 2]);
      if (!drin.length) continue;
      const buf = doc.getRoot().listBuffers()[0], acc = l => doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(l)).setBuffer(buf);
      neu.addPrimitive(prim.clone().setIndices(acc(drin))); prim.setIndices(acc(rest)); anz += drin.length / 3;
    }
    if (!anz) { console.log(`  ${art}: Schnitt ${sch.name} leer`); continue; }
    const k = doc.createNode(sch.name).setMesh(neu).setMatrix(n.getMatrix()); (n.getParentNode() ?? doc.getRoot().listScenes()[0]).addChild(k);
    console.log(`  ${art}: ${sch.name} – ${anz} Dreiecke aus ${n.getName()} getrennt`);
  }
}
function fahrwerkMerken(doc, art) {
  const r = RAEDER[art], k = KETTE[art];
  for (const n of doc.getRoot().listNodes()) {
    const m = n.getMesh(); if (!m) continue;
    if (WEG[art]?.test(n.getName())) { n.setMesh(null); continue; }
    if (r?.test(n.getName()) || RAEDER_ELTERN[art]?.test(n.getParentNode()?.getName() ?? '')) n.setExtras({ teil: 'rad' });
    else if (ROLLEN[art]?.test(n.getName())) n.setExtras({ teil: 'rolle' });
    else if (k) { const name = k.nachMaterial ? (m.listPrimitives()[0]?.getMaterial()?.getName() ?? '') : n.getName(); if (k.l.test(name)) n.setExtras({ teil: 'kette_l' }); else if (k.r.test(name)) n.setExtras({ teil: 'kette_r' }); }
  }
}
// UV-Verlauf der Kette am Boden: Median von dUV/dz über die Kanten der untersten Dreiecke (Nähte stören den Median nicht)
function kettenLauf(n) {
  const w = n.getWorldMatrix(), ds = [[], []]; let y0 = Infinity, y1 = -Infinity; const tris = [];
  for (const prim of n.getMesh().listPrimitives()) {
    const pos = prim.getAttribute('POSITION'), uv = prim.getAttribute('TEXCOORD_0'), ix = dreiecke(prim); if (!uv) continue;
    for (let i = 0; i + 2 < ix.length; i += 3) { const t = [0, 1, 2].map(j => ({ p: mal(w, pos.getElement(ix[i + j], [])), t: uv.getElement(ix[i + j], []) })); for (const e of t) { y0 = Math.min(y0, e.p[1]); y1 = Math.max(y1, e.p[1]); } tris.push(t); }
  }
  for (const t of tris) {
    if (t.some(e => e.p[1] > y0 + 0.12 * (y1 - y0))) continue;
    for (let j = 0; j < 3; j++) { const a = t[j], b = t[(j + 1) % 3], dz = b.p[2] - a.p[2]; if (Math.abs(dz) < 0.05) continue; ds[0].push((b.t[0] - a.t[0]) / dz); ds[1].push((b.t[1] - a.t[1]) / dz); }
  }
  const med = l => { l.sort((a, b) => a - b); return l.length ? l[l.length >> 1] : 0; }, mu = med(ds[0]), mv = med(ds[1]);
  return Math.abs(mu) >= Math.abs(mv) ? [0, +mu.toFixed(5)] : [1, +mv.toFixed(5)];
}
function fahrwerkTrennen(doc, szene, art) {
  if (!RAEDER[art] && !RAEDER_ELTERN[art] && !KETTE[art] && !TEILE[art]) return;
  const ges = getBounds(szene), cx = (ges.min[0] + ges.max[0]) / 2, cz = (ges.min[2] + ges.max[2]) / 2, namen = {}, text = [], ecken = new Map();
  if (RAEDER_VEREINT.has(art)) for (const n of doc.getRoot().listNodes()) {
    if (!(n.getMesh() && n.getExtras()?.teil === 'rad')) continue;
    const b = getBounds(n), k = ((b.min[0] + b.max[0]) / 2 > cx) + ',' + ((b.min[2] + b.max[2]) / 2 > cz); if (!ecken.has(k)) ecken.set(k, { liste: [] }); ecken.get(k).liste.push(n);
  }
  if (RAEDER_NAH.has(art)) {
    const gruppen = [];
    for (const n of doc.getRoot().listNodes()) {
      if (!(n.getMesh() && n.getExtras()?.teil === 'rad')) continue;
      const b = getBounds(n), c = [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2);
      let g = gruppen.find(q => (q.c[0] > cx) === (c[0] > cx) && Math.abs(q.c[2] - c[2]) < 0.5);
      if (!g) gruppen.push(g = { liste: [], c }); g.liste.push(n); ecken.set(n, g);
    }
    for (const g of gruppen) { g.b = { min: [0, 1, 2].map(i => Math.min(...g.liste.map(m => getBounds(m).min[i]))), max: [0, 1, 2].map(i => Math.max(...g.liste.map(m => getBounds(m).max[i]))) }; g.c = [0, 1, 2].map(i => (g.b.min[i] + g.b.max[i]) / 2); }
  }
  for (const n of doc.getRoot().listNodes()) {
    const teil = n.getMesh() && n.getExtras()?.teil; if (teil !== 'rad' && teil !== 'rolle' && teil !== 'kette_l' && teil !== 'kette_r') continue;
    n.setExtras({});
    if (teil === 'rad' && RAEDER_WENDEN[art]) { const q = n.getWorldMatrix().slice(); for (const i of [0, 4, 8, 12, 2, 6, 10, 14]) q[i] = -q[i]; n.setMatrix(q); }
    const w = n.getWorldMatrix().slice(); let halter;
    if (teil === 'rad') {
      let b = getBounds(n), c = [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2), g = null;
      if (RAEDER_VEREINT.has(art)) {   // alle Teile derselben Fahrzeugecke → ein Knoten
        g = ecken.get((c[0] > cx) + ',' + (c[2] > cz));
        if (!g.halter) { b = { min: [0, 1, 2].map(i => Math.min(...g.liste.map(m => getBounds(m).min[i]))), max: [0, 1, 2].map(i => Math.max(...g.liste.map(m => getBounds(m).max[i]))) }; c = [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2); g.c = c; g.b = b; }
        else { c = g.c; b = g.b; }
      }
      if (RAEDER_NAH.has(art)) { g = ecken.get(n); b = g.b; c = g.c; }
      if (g?.halter) halter = g.halter;
      else {
        let name = 'rad_' + (c[2] > cz ? 'v' : 'h') + (b.min[0] < cx && b.max[0] > cx ? '' : c[0] > cx ? 'l' : 'r'); namen[name] = (namen[name] ?? 0) + 1; if (namen[name] > 1) name += namen[name];
        halter = doc.createNode(name).setTranslation(c); if (g) g.halter = halter;
        text.push(`${name} r=${((b.max[1] - b.min[1]) / 2).toFixed(2)}`);
      }
      w[12] -= c[0]; w[13] -= c[1]; w[14] -= c[2];
    } else if (teil === 'rolle') {   // Laufrolle (Leopard): Knoten rolle_<l|r><nr>, Drehpunkt = Achse
      const b = getBounds(n), c = [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2), seite = c[0] > cx ? 'l' : 'r'; namen[seite] = (namen[seite] ?? 0) + 1;
      halter = doc.createNode('rolle_' + seite + namen[seite]).setTranslation(c); w[12] -= c[0]; w[13] -= c[1]; w[14] -= c[2];
      text.push(`${halter.getName()} r=${((b.max[1] - b.min[1]) / 2).toFixed(2)}`);
    } else { const lauf = kettenLauf(n); halter = doc.createNode(teil).setExtras({ kette: lauf }); text.push(`${teil} ${lauf[0] ? 'v' : 'u'} ${lauf[1]}/m`); }
    n.getParentNode()?.removeChild(n); szene.removeChild(n); n.setMatrix(w); halter.addChild(n); szene.addChild(halter);
  }
  console.log(`  ${art}: ${text.join(', ')}`);
}

// Spiegelschrift richten: ein Foto liegt in der Quelle auf beiden Seiten, auf einer liest man die Aufschrift verkehrt herum. Der Fotoausschnitt wird in eine freie
// Texturfläche kopiert, darin nur die Schrift gespiegelt (Streifen mit der Neigung `neig` Pixel je Pixel); die Dreiecke dieser Seite zeigen auf die Kopie.
// Alle Maße in Texturpixeln: block = [x, y, Breite, Höhe] des Fotos, nach = Ecke der Kopie, mitte/halb = Schriftfeld; seite = Vorzeichen von x (+1 = links).
export const SCHRIFT = { polizei: { seite: 1, block: [0, 8, 450, 252], nach: [480, 260], mitte: [189.8, 134.1], halb: [37, 8.3], neig: -0.048 } };
export async function schriftRichten(doc, art) {
  const s = SCHRIFT[art]; if (!s) return;
  const tex = doc.getRoot().listTextures()[0], { data, info } = await sharp(Buffer.from(tex.getImage())).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, K = info.channels, neu = Buffer.from(data), [bx, by, bb, bh] = s.block, dx = s.nach[0] - bx, dy = s.nach[1] - by;
  for (let y = by; y < by + bh; y++) data.copy(neu, ((y + dy) * W + bx + dx) * K, (y * W + bx) * K, (y * W + bx + bb) * K);
  for (let x = Math.ceil(s.mitte[0] - s.halb[0]); x <= s.mitte[0] + s.halb[0]; x++) {
    const sx = Math.round(2 * s.mitte[0] - x), mitteY = s.mitte[1] + s.neig * (x - s.mitte[0]);
    for (let y = Math.ceil(mitteY - s.halb[1]); y <= mitteY + s.halb[1]; y++) {
      const sy = y + s.neig * (sx - x), y0 = Math.floor(sy), f = sy - y0, rand = Math.min(1, (s.halb[1] - Math.abs(y - mitteY)) / 1.5, (s.halb[0] - Math.abs(x - s.mitte[0])) / 1.5);   // weicher Rand
      for (let c = 0; c < K; c++) { const quelle = data[(y0 * W + sx) * K + c] * (1 - f) + data[((y0 + 1) * W + sx) * K + c] * f, alt = data[(y * W + x) * K + c]; neu[((y + dy) * W + x + dx) * K + c] = Math.round(alt + (quelle - alt) * rand); }
    }
  }
  tex.setImage(await sharp(neu, { raw: { width: W, height: H, channels: K } }).png().toBuffer()).setMimeType('image/png');
  let anz = 0;
  for (const n of doc.getRoot().listNodes()) for (const prim of n.getMesh()?.listPrimitives() ?? []) {
    const w = n.getWorldMatrix(), pos = prim.getAttribute('POSITION'), uv = prim.getAttribute('TEXCOORD_0'), ix = dreiecke(prim), um = [], rest = new Set();
    for (let i = 0; i + 2 < ix.length; i += 3) {
      const t = [ix[i], ix[i + 1], ix[i + 2]], x = t.reduce((a, v) => a + mal(w, pos.getElement(v, []))[0], 0);
      const imFoto = t.every(v => { const [u, q] = uv.getElement(v, []); return u * W >= bx && u * W <= bx + bb && q * H >= by && q * H <= by + bh; });
      if (imFoto && x * s.seite > 0) um.push(i); else t.forEach(v => rest.add(v));
    }
    if (!um.length) continue;
    // Punkte, die auch andere Dreiecke benutzen, verdoppeln; die übrigen nur verschieben
    const attr = prim.listSemantics().map(sem => { const a = prim.getAttribute(sem), l = []; for (let v = 0; v < a.getCount(); v++) l.push(a.getElement(v, [])); return { sem, a, l }; });
    const kopie = new Map(), schon = new Set(), uvL = attr.find(a => a.sem === 'TEXCOORD_0').l;
    for (const i of um) for (let j = i; j < i + 3; j++) {
      let v = ix[j];
      if (rest.has(v)) { let k = kopie.get(v); if (k === undefined) { kopie.set(v, k = uvL.length); for (const a of attr) a.l.push([...a.l[v]]); } ix[j] = v = k; }
      if (!schon.has(v)) { schon.add(v); uvL[v] = [uvL[v][0] + dx / W, uvL[v][1] + dy / H]; }
    }
    const buf = doc.getRoot().listBuffers()[0];
    for (const { sem, a, l } of attr) {
      const T = a.getArray().constructor, acc = doc.createAccessor().setType(a.getType()).setArray(new T(l.length * a.getElementSize())).setNormalized(a.getNormalized()).setBuffer(buf);
      l.forEach((e, v) => acc.setElement(v, e)); prim.setAttribute(sem, acc);
    }
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(ix)).setBuffer(buf)); anz += um.length;
  }
  console.log(`  ${art}: Aufschrift gerichtet (${anz} Dreiecke)`);
}

// NATO-Braun (Gefecht, 4.12.2026): die Tarnflecken der Leopard-Quelle sind leuchtend orange. Kräftige Orange-/Rottöne (Farbton 5–50°, satt) werden zu
// Lederbraun (RAL 8027) mit gleicher relativer Helligkeit; weicher Übergang über die Sättigung, damit Ränder und Schmutz erhalten bleiben.
const NATO_BRAUN = new Set(['leopard']);
async function natoBraun(doc, art) {
  if (!NATO_BRAUN.has(art)) return;
  const ziel = [75, 62, 47]; let anz = 0;
  for (const tex of doc.getRoot().listTextures()) {
    const { data, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2], max = Math.max(r, g, b), min = Math.min(r, g, b), s = max ? (max - min) / max : 0;
      if (max !== r || s < 0.45 || r < 70) continue;
      const ton = 60 * (g - b) / (max - min || 1); if (ton < 5 || ton > 50) continue;
      const w = Math.min(1, (s - 0.45) / 0.2), hell = Math.min(1.6, max / 170);
      for (let k = 0; k < 3; k++) data[i + k] = Math.round(data[i + k] * (1 - w) + Math.min(255, ziel[k] * hell) * w);
      anz++;
    }
    tex.setImage(await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer()).setMimeType('image/png');
  }
  console.log(`  ${art}: NATO-Braun statt Orange (${anz} Pixel)`);
}

// Gelenke (4.12.2026): Quellen aus EINEM Netz mit Skelett (T-72 von MrTheRich) – Dreiecke nach dem stärksten Knochen ihrer Ecken auf eigene Knoten verteilen:
// gelenk_turm, gelenk_rohr, gelenk_kette_p/_n (Seite nach dem Vorzeichen von x in der Quelle) und je Laufrolle ein Knoten mit extras.teil = 'rolle'.
const GELENKE = { t72: { turm: /^Turret_/, rohr: /^(Barrel|BulletSpawn)_/, rolle: /^Wheel\./, kette: /^Tracks_/ } };
const mal4 = (a, b) => { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r; };   // spaltenweise 4×4
function gelenkeTeilen(doc, art) {
  const G = GELENKE[art]; if (!G) return;
  const root = doc.getRoot(), buf = root.listBuffers()[0], szene = root.listScenes()[0]; let text = {};
  for (const n of root.listNodes()) {
    const skin = n.getSkin(), mesh = n.getMesh(); if (!skin || !mesh) continue;
    const joints = skin.listJoints().map(j => j.getName()), ibm = skin.getInverseBindMatrices();
    // Bindelage in Weltkoordinaten: Ecken mit (Weltmatrix × inverse Bindematrix) des Wurzelknochens umrechnen, danach Knoten ohne eigene Matrix an die Szene
    const SM = skin.listJoints().map((j, k) => mal4(j.getWorldMatrix(), ibm.getElement(k, [])));
    for (const prim of mesh.listPrimitives()) {
      const J0 = prim.getAttribute('JOINTS_0'), W0 = prim.getAttribute('WEIGHTS_0'), P0 = prim.getAttribute('POSITION'), N0 = prim.getAttribute('NORMAL');
      for (let v = 0; v < P0.getCount(); v++) {
        const m = SM[0];   // Bindelage ist in sich stimmig (in der Ruhelage ist der Turm verdreht) → nur die Lage des Wurzelknochens anwenden
        const zy = q => [-q[0], -q[2], -q[1]];   // Bindelage: oben −z, vorn −y → y oben, vorn +z, links +x
        P0.setElement(v, zy(mal(m, P0.getElement(v, []))));
        if (N0) { const q = N0.getElement(v, []), nn = [0, 1, 2].map(i => m[i] * q[0] + m[4 + i] * q[1] + m[8 + i] * q[2]), l = Math.hypot(...nn) || 1; N0.setElement(v, zy(nn.map(x => x / l))); }
      }
      prim.setAttribute('TANGENT', null);
    }
    n.getParentNode()?.removeChild(n); szene.addChild(n); n.setMatrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    for (const prim of mesh.listPrimitives()) {
      const J = prim.getAttribute('JOINTS_0'), W = prim.getAttribute('WEIGHTS_0'), pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), ix = dreiecke(prim), vg = [];
      for (let v = 0; v < pos.getCount(); v++) {
        const j = J.getElement(v, []), w = W.getElement(v, []); let b = 0; for (let k = 1; k < 4; k++) if (w[k] > w[b]) b = k;
        const name = joints[j[b]] ?? ''; let g = 'wanne';
        for (const [art2, re] of Object.entries(G)) if (re.test(name)) { g = art2 === 'rolle' ? 'rolle_' + name.replace(/\W/g, '') : art2; break; }
        vg.push(g);
      }
      const wx = vg.map((g, v) => g === 'wanne' ? pos.getElement(v, [])[0] : null).filter(x => x !== null), xm = (Math.min(...wx) + Math.max(...wx)) / 2;
      for (let v = 0; v < pos.getCount(); v++) if (vg[v] === 'kette') vg[v] = pos.getElement(v, [])[0] > xm ? 'kette_p' : 'kette_n';
      const listen = {};
      for (let i = 0; i + 2 < ix.length; i += 3) { const [a, b, c] = [vg[ix[i]], vg[ix[i + 1]], vg[ix[i + 2]]], g = a === b || a === c ? a : b === c ? b : a; (listen[g] ??= []).push(ix[i], ix[i + 1], ix[i + 2]); }
      const acc = l => doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(l)).setBuffer(buf);
      for (const [g, l] of Object.entries(listen)) {
        text[g.replace(/_.*/, '')] = (text[g.replace(/_.*/, '')] ?? 0) + 1;
        if (g === 'wanne') { prim.setIndices(acc(l)); continue; }
        const k = doc.createNode('gelenk_' + g).setMesh(doc.createMesh('gelenk_' + g).addPrimitive(prim.clone().setIndices(acc(l)))).setMatrix(n.getMatrix());
        if (g.startsWith('rolle_')) k.setExtras({ teil: 'rolle' });
        (n.getParentNode() ?? szene).addChild(k);
      }
    }
  }
  console.log(`  ${art}: Gelenke getrennt ${JSON.stringify(text)}`);
}

const tris = doc => { let t = 0; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) t += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3; return Math.round(t); };

// ---- Wenige Materialien (0.44.0) ----
// Geparkte Fahrzeuge zeichnet der Client als Instanzen je Material (client/weltobjekte.mjs). Die neuen Modelle haben je 10–35 Werkstoffe → viele Zeichenaufrufe.
// Darum: alle Karosserieteile bekommen EIN Material (`karosserie`); die Farbe jedes Werkstoffs (Faktor × mittlere Farbe der Textur) steht in Scheitelfarben (COLOR_0).
// `traeger` = Werkstoff, dessen Textur (z. B. der Rost des Golf) erhalten bleibt: seine Dreiecke behalten die UV, alle anderen zeigen auf einen weißen Fleck in der Ecke.
// Glas wird dunkel und deckend (innen sieht man ohnehin nichts). Räder bekommen nur noch `reifen` (dunkel) und `felge` (hell) ohne Scheitelfarben (der Client fasst die Räder je Material zusammen).
export const VEREINEN = { passat: {}, octavia: {}, golf: {}, sprinter: {}, iveco: {}, feuerwehr: {}, bus: {} };
const lin = v => Math.pow(v / 255, 2.2);
async function vereinen(doc, art) {
  const cfg = VEREINEN[art]; if (!cfg) return;
  const buf = doc.getRoot().listBuffers()[0], farbe = new Map(), GLAS = [0.045, 0.06, 0.075];
  let traegerTex = null;
  for (const m of doc.getRoot().listMaterials()) {
    const f = m.getBaseColorFactor(), t = m.getBaseColorTexture(); let c = [f[0], f[1], f[2]];
    if (t) { const st = (await sharp(Buffer.from(t.getImage())).removeAlpha().stats()).channels; c = c.map((v, i) => v * lin((st[i] ?? st[0]).mean)); }
    if (m.getAlphaMode() === 'BLEND' && f[3] < 0.5 || /^(glass(es)?|window)$/i.test(m.getName())) c = GLAS; else if (m.getAlphaMode() === 'BLEND') c = c.map((v, i) => Math.max(v, GLAS[i]));
    farbe.set(m, { c, traeger: m.getName() === cfg.traeger });
    if (m.getName() === cfg.traeger) traegerTex = t;
  }
  if (traegerTex) {   // weißer Fleck (8 × 8 Pixel) oben links
    const png = await sharp(Buffer.from(traegerTex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), { data, info } = png;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) for (let k = 0; k < info.channels; k++) data[(y * info.width + x) * info.channels + k] = 255;
    traegerTex.setImage(await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } }).png().toBuffer()).setMimeType('image/png');
  }
  const karo = doc.createMaterial('karosserie').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.55).setMetallicFactor(0.05), reifen = doc.createMaterial('reifen').setBaseColorFactor([0.035, 0.035, 0.035, 1]).setRoughnessFactor(0.9).setMetallicFactor(0),
    felge = doc.createMaterial('felge').setBaseColorFactor([0.5, 0.5, 0.52, 1]).setRoughnessFactor(0.45).setMetallicFactor(0.3);
  for (const m of [karo, reifen, felge]) m.setDoubleSided(true);   // die Quellen sind beidseitig: gespiegelte Teile (Hecktüren, Schweller) fehlten sonst (0.47.0)
  if (traegerTex) karo.setBaseColorTexture(traegerTex);
  const acc = (typ, arr) => doc.createAccessor().setType(typ).setArray(arr).setBuffer(buf);
  for (const n of doc.getRoot().listNodes()) {
    const rad = /^rad_/.test(n.getParentNode()?.getName() ?? '');
    for (const prim of n.getMesh()?.listPrimitives() ?? []) {
      if ([karo, reifen, felge].includes(prim.getMaterial())) continue;   // Netze, die sich mehrere Knoten teilen (dedup), nur einmal bearbeiten
      const e = farbe.get(prim.getMaterial()), c = e?.c ?? [0.5, 0.5, 0.5], cnt = prim.getAttribute('POSITION').getCount();
      prim.setAttribute('TANGENT', null);
      if (rad) {
        prim.setMaterial(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 0.12 ? reifen : felge); prim.setAttribute('TEXCOORD_0', null); prim.setAttribute('COLOR_0', null);
        // gleiche Attribute für alle Radteile (join)
        continue;
      }
      prim.setMaterial(karo);
      const col = new Float32Array(cnt * 4); for (let i = 0; i < cnt; i++) { const w = e?.traeger ? [1, 1, 1] : c; col.set([w[0], w[1], w[2], 1], i * 4); }
      prim.setAttribute('COLOR_0', acc('VEC4', col));
      if (traegerTex) {
        if (e?.traeger && prim.getAttribute('TEXCOORD_0')) continue;
        const uv = new Float32Array(cnt * 2).fill(0.004); prim.setAttribute('TEXCOORD_0', acc('VEC2', uv));
      } else prim.setAttribute('TEXCOORD_0', null);
    }
  }
  console.log(`  ${art}: Materialien vereint (${farbe.size} → karosserie, reifen, felge)`);
}
// Abzeichen der erfundenen Armee (Gefecht): ein weiß aufgemaltes „N“ auf beiden Seiten. Je Fahrzeug Höhe y und Längslage z (ausgerichtet), Kantenlänge, Knoten (Turm dreht mit).
// Ein Strahl von der Seite sucht die Außenfläche; das Quadrat liegt 2 cm davor.
export const ABZEICHEN = { buk: { y: 2.1, z: -1.2, g: 0.9 }, p15: { y: 1.2, z: -0.75, g: 0.4 }, grad: { y: 1.4, z: 1.45, g: 0.4 }, smerch: { y: 1.15, z: 3.35, g: 0.38 }, iskander: { y: 2.3, z: 0.4, g: 0.8 }, panzir: { y: 3.3, z: -4.5, g: 1.0 }, boxer: { y: 0.72, z: -0.55, g: 0.26, svg: 'kreuz' }, marder: { y: 1.56, z: -2.894, g: 0.32, svg: 'kreuz' }, t80: { y: 0.92, z: -1.05, g: 0.42, an: 'turm' }, t72: { y: 1.36, z: -0.75, g: 0.36, an: 'turm' }, btr82: { y: 1.55, z: -0.9, g: 0.62 }, kamaz: { y: 1.55, z: 2.9, g: 0.5 } };
function treffer(doc, y, z, seite) {   // äußerste Stelle |x| im Fenster (y, z) auf dieser Seite
  let bx = 0;
  for (const n of doc.getRoot().listNodes()) {
    const m = n.getMesh(); if (!m || /^(rad_|rolle_|kette_)/.test(n.getParentNode()?.getName() ?? '')) continue; const w = n.getWorldMatrix();
    for (const prim of m.listPrimitives()) {
      const pos = prim.getAttribute('POSITION'), ix = dreiecke(prim);
      for (let i = 0; i + 2 < ix.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map(j => mal(w, pos.getElement(ix[i + j], [])));
        const det = (b[1] - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (b[2] - a[2]); if (Math.abs(det) < 1e-9) continue;
        const u = ((y - a[1]) * (c[2] - a[2]) - (c[1] - a[1]) * (z - a[2])) / det, v = ((b[1] - a[1]) * (z - a[2]) - (y - a[1]) * (b[2] - a[2])) / det;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const x = a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0]); if (x * seite > bx) bx = x * seite;
      }
    }
  }
  return bx;
}
// Tarnanstrich für Modelle ohne Textur: Werkstoffe `mat` bekommen ein Fleckenmuster (tools/tarnmuster.mjs) mit Würfel-UV (je Ecke nach der Hauptrichtung der Normale),
// m = Modellmeter je Musterkachel. Boxer: NATO-Dreifarbtarnung der Bundeswehr (Grün, Braun, Schwarz)
// 9.12. (Gregor, BW-Feinschliff): NATO-Dreifarbtarnung mit großen Flächen (natoTextur) statt runder Kleckse; anteil = Kachelbreite als Anteil der Fahrzeuglänge
// (in Quelleinheiten, vor dem Skalieren). backen: die Quelle hat eine Atlas-Textur mit Details (Marder) – die Tarnung wird hineingerechnet (tarnBacken)
const TARN = { boxer: { mat: /^Material(\.001)?$/, anteil: 0.55 }, marder: { backen: /_base_mtl_|^turret_milan/, anteil: 0.6 } };
const kachel = (doc, t) => { const b = getBounds(doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0]); return t.anteil * Math.max(...[0, 1, 2].map(i => b.max[i] - b.min[i])); };
const wuerfelUV = (p, n, m) => { const q = n.map(Math.abs); const [u, v] = q[0] >= q[1] && q[0] >= q[2] ? [p[2], p[1]] : q[1] >= q[2] ? [p[0], p[2]] : [p[0], p[1]]; return [u / m, -v / m]; };
// Tarnung in die vorhandene Atlas-Textur rechnen: je Texel des Atlas die Weltlage aus dem Dreieck (Schwerpunktkoordinaten), Würfelprojektion ins NATO-Muster,
// Farbe = Tarnfarbe × Helligkeit des Originals / mittlere Helligkeit (Blechkanten, Schrauben, Schmutz und Schatten bleiben). Nicht getroffene Texel: Ränder aufgefüllt.
async function tarnBacken(doc, art, t) {
  const root = doc.getRoot(), m = kachel(doc, t), muster = await sharp(await natoTextur(512)).raw().toBuffer({ resolveWithObject: true }), MS = muster.info.width;
  const proTextur = new Map();
  for (const node of root.listNodes()) for (const prim of node.getMesh()?.listPrimitives() ?? []) {
    const mt = prim.getMaterial(), tx = mt?.getBaseColorTexture(); if (!tx || !t.backen.test(mt.getName())) { if (mt && !tx && t.backen.test(mt.getName())) mt.setBaseColorFactor([0.24, 0.27, 0.2, 1]); continue; }
    const sch = createHash('md5').update(tx.getImage()).digest('hex');   // gleiche Bilder (die Quelle hat je Werkstoff eine Kopie desselben Atlas) gemeinsam backen
    if (!proTextur.has(sch)) proTextur.set(sch, { texturen: new Set(), liste: [] }); const g = proTextur.get(sch); g.texturen.add(tx); g.liste.push({ node, prim });
  }
  for (const { texturen, liste } of proTextur.values()) {
    const tx = [...texturen][0];
    const { data, info } = await sharp(Buffer.from(tx.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height, aus = Buffer.from(data), hat = new Uint8Array(W * H);
    const hell = (o) => 0.3 * data[o] + 0.59 * data[o + 1] + 0.11 * data[o + 2];
    // mittlere Helligkeit der Lackflächen (Median aller Texel)
    const probe = []; for (let i = 0; i < W * H; i += 37) probe.push(hell(i * 4)); probe.sort((a, b) => a - b); const mitte = Math.max(20, probe[Math.floor(probe.length * 0.6)]);
    for (const { node, prim } of liste) {
      const w = node.getWorldMatrix(), pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), uvA = prim.getAttribute('TEXCOORD_0'), ix = dreiecke(prim); if (!uvA || !nor) continue;
      for (let i = 0; i + 2 < ix.length; i += 3) {
        const P = [0, 1, 2].map(k => mal(w, pos.getElement(ix[i + k], []))), U = [0, 1, 2].map(k => { const u = uvA.getElement(ix[i + k], []); return [u[0] * W, u[1] * H]; });
        const e1 = P[1].map((c, k) => c - P[0][k]), e2 = P[2].map((c, k) => c - P[0][k]), n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const x0 = Math.floor(Math.min(U[0][0], U[1][0], U[2][0])), x1 = Math.ceil(Math.max(U[0][0], U[1][0], U[2][0])), y0 = Math.floor(Math.min(U[0][1], U[1][1], U[2][1])), y1 = Math.ceil(Math.max(U[0][1], U[1][1], U[2][1]));
        const det = (U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]); if (Math.abs(det) < 1e-6 || x1 - x0 > W || y1 - y0 > H) continue;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5, b1 = ((px - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (py - U[0][1])) / det, b2 = ((U[1][0] - U[0][0]) * (py - U[0][1]) - (px - U[0][0]) * (U[1][1] - U[0][1])) / det;
          if (b1 < -0.02 || b2 < -0.02 || b1 + b2 > 1.02) continue;
          const tx_ = ((x % W) + W) % W, ty_ = ((y % H) + H) % H, o = (ty_ * W + tx_) * 4;
          const p = [0, 1, 2].map(k => P[0][k] + b1 * e1[k] + b2 * e2[k]), [cu, cv] = wuerfelUV(p, n, m);
          const mx = ((Math.floor(cu * MS) % MS) + MS) % MS, my = ((Math.floor(cv * MS) % MS) + MS) % MS, mo = (my * MS + mx) * 3;
          const f = Math.max(0.35, Math.min(1.7, hell(o) / mitte));
          for (let k = 0; k < 3; k++) aus[o + k] = Math.min(255, Math.round(muster.data[mo + k] * f));
          hat[ty_ * W + tx_] = 1;
        }
      }
    }
    for (let r = 0; r < 3; r++) { const neu = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (hat[y * W + x]) continue; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const qx = x + dx, qy = y + dy; if (qx < 0 || qy < 0 || qx >= W || qy >= H || !hat[qy * W + qx]) continue; const o = (y * W + x) * 4, q = (qy * W + qx) * 4; for (let k = 0; k < 3; k++) aus[o + k] = aus[q + k]; neu.push(y * W + x); break; } } for (const i of neu) hat[i] = 1; }
    const bild = await sharp(aus, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
    for (const t2 of texturen) t2.setImage(bild).setMimeType('image/png');
  }
  console.log(`  ${art}: NATO-Tarnung in ${proTextur.size} Textur(en) gebacken (Kachel ${m.toFixed(2)} Quelleinheiten)`);
}
async function tarnen(doc, art) {
  const t = TARN[art]; if (!t) return;
  if (t.backen) return tarnBacken(doc, art, t);
  const root = doc.getRoot(), buf = root.listBuffers()[0], tex = doc.createTexture('tarn_' + art).setImage(t.muster ? await fleckTextur(...t.muster) : await natoTextur(512)).setMimeType('image/png');
  t.m ??= kachel(doc, t);
  let n = 0;
  for (const m of root.listMaterials()) if (t.mat.test(m.getName())) { m.setBaseColorTexture(tex).setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.85).setMetallicFactor(0.05); n++; }
    else { const f = m.getBaseColorFactor(); if (Math.max(f[0], f[1], f[2]) - Math.min(f[0], f[1], f[2]) < 0.05 && f[0] > 0.2) m.setBaseColorFactor([0.045, 0.05, 0.04, f[3]]); }   // helle Grautöne der Quelle (Reifen, Unterwanne, Anbauteile) dunkel
  for (const node of root.listNodes()) {
    const w = node.getWorldMatrix();
    for (const prim of node.getMesh()?.listPrimitives() ?? []) {
      if (!t.mat.test(prim.getMaterial()?.getName() ?? '')) continue;
      const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), uv = new Float32Array(pos.getCount() * 2);
      for (let v = 0; v < pos.getCount(); v++) {
        const p = mal(w, pos.getElement(v, [])), q = nor.getElement(v, []).map(Math.abs);
        const [u, vv] = q[0] >= q[1] && q[0] >= q[2] ? [p[2], p[1]] : q[1] >= q[2] ? [p[0], p[2]] : [p[0], p[1]];
        uv[2 * v] = u / t.m; uv[2 * v + 1] = -vv / t.m;
      }
      prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buf));
    }
  }
  console.log(`  ${art}: Tarnmuster auf ${n} Werkstoffe`);
}
// Ziele (Gefecht): Die Texturen der Quellen sind Farbpaletten. Ihre Farbe je Ecke in COLOR_0 backen, UV und Normalen weg → ein Werkstoff `lack`,
// damit weld() und simplify() über die Nähte hinweg zusammenfassen können; nach dem Vereinfachen bekommt jedes Dreieck eine flache Normale (flachNormalen).
const BACKEN = new Set(['grad', 'smerch', 'iskander', 'panzir', 'p15', 'buk']);
const WERKSTOFF_FARBE = { p15: { MetallGreen: [0.07, 0.085, 0.04], RubberBlack: [0.02, 0.02, 0.02] } };   // feste Farbe (linear) je Werkstoff: P-15 – rostbraunes Fahrerhaus → Oliv, Reifen schwarz
const MITTELFARBE = new Set(['p15']);
const FARBSTUFE = { buk: 24 };   // abgetastete Farbe in sRGB auf Stufen dieser Breite runden: Fototextur → gleiche Farben → weld()/simplify() fassen zusammen   // echte Fototexturen statt Paletten: je Werkstoff nur die mittlere Texturfarbe (sonst hat jedes Dreieck eine eigene Farbe und nichts lässt sich zusammenfassen)
async function backen(doc, art) {
  if (!BACKEN.has(art)) return;
  await doc.transform(unweld());   // je Dreieck eigene Ecken: abgetastet wird in der Dreiecksmitte (Ecken liegen auf den Grenzen der Palettenfelder)
  const root = doc.getRoot(), buf = root.listBuffers()[0], bilder = new Map();
  const lack = doc.createMaterial('lack').setBaseColorFactor([1, 1, 1, 1]).setRoughnessFactor(0.75).setMetallicFactor(0.05);
  const roh = async t => { if (!bilder.has(t)) bilder.set(t, await sharp(Buffer.from(t.getImage())).toColourspace('srgb').ensureAlpha().raw({ depth: 'uchar' }).toBuffer({ resolveWithObject: true })); return bilder.get(t); };
  for (const m of root.listMeshes()) for (const prim of m.listPrimitives()) {
    const mat = prim.getMaterial(); if (!mat || mat.getName() === 'abzeichen') continue;
    const f = mat.getBaseColorFactor(), t = mat.getBaseColorTexture(), uv = prim.getAttribute('TEXCOORD_0'), pos = prim.getAttribute('POSITION'), farbe = new Float32Array(pos.getCount() * 4);
    const glas = (mat.getAlphaMode() === 'BLEND' && f[3] < 0.6) || /glass|glas|window/i.test(mat.getName()), bild = t && uv ? await roh(t) : null;
    for (let v = 0; v + 2 < pos.getCount(); v += 3) {
      let c = [f[0], f[1], f[2]];
      if (bild && MITTELFARBE.has(art)) { const { data, info } = bild; if (!bild.mittel) { const m = [0, 0, 0]; for (let o = 0; o < data.length; o += info.channels) for (let i = 0; i < 3; i++) m[i] += Math.pow(data[o + i] / 255, 2.2); bild.mittel = m.map(x => x / (data.length / info.channels)); } c = c.map((k, i) => k * bild.mittel[i]); }
      else if (bild) {
        const e = [0, 1, 2].map(i => uv.getElement(v + i, [])), u = (e[0][0] + e[1][0] + e[2][0]) / 3, w = (e[0][1] + e[1][1] + e[2][1]) / 3, { data, info } = bild, x = Math.min(info.width - 1, Math.floor((u - Math.floor(u)) * info.width)), y = Math.min(info.height - 1, Math.floor((w - Math.floor(w)) * info.height)), o = (y * info.width + x) * info.channels;
        c = c.map((k, i) => k * Math.pow(data[o + i] / 255, 2.2));
      }
      if (glas) c = [0.045, 0.06, 0.075];
      const fest = WERKSTOFF_FARBE[art]?.[mat.getName()]; if (fest) c = fest;
      const st = FARBSTUFE[art]; if (st) c = c.map(k => Math.pow(Math.round(Math.pow(k, 1 / 2.2) * 255 / st) * st / 255, 2.2));
      for (let i = 0; i < 3; i++) farbe.set([...c, 1], (v + i) * 4);
    }
    prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setArray(farbe).setBuffer(buf));
    for (const sem of prim.listSemantics()) if (/^(TEXCOORD_|NORMAL|TANGENT)/.test(sem)) prim.setAttribute(sem, null);
    prim.setMaterial(lack);
  }
  console.log(`  ${art}: Palettenfarben in Ecken gebacken`);
}
// Kleinteile weg (Schrauben, Bolzen, Griffe): zusammenhängende Stücke mit kleinerer Raumdiagonale als KLEIN[art] Modellmeter – sie hindern simplify() am Vereinfachen
const KLEIN = { p15: 0.12, buk: 0.15 };
function kleinteileWeg(doc, art) {
  const d = KLEIN[art]; if (!d) return;
  let weg = 0, alle = 0;
  for (const node of doc.getRoot().listNodes()) for (const prim of node.getMesh()?.listPrimitives() ?? []) {
    const st = stuecke(prim, node.getWorldMatrix()), bleibt = [];
    for (const c of st) { alle += c.n; if (Math.hypot(...[0, 1, 2].map(i => c.max[i] - c.min[i])) < d) weg += c.n; else bleibt.push(...c.ix); }
    prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(bleibt)).setBuffer(doc.getRoot().listBuffers()[0]));
  }
  console.log(`  ${art}: ${weg} von ${alle} Dreiecken als Kleinteile entfernt`);
}
function flachNormalen(doc) {
  const buf = doc.getRoot().listBuffers()[0];
  for (const m of doc.getRoot().listMeshes()) for (const prim of m.listPrimitives()) {
    if (prim.getAttribute('NORMAL')) continue;
    const pos = prim.getAttribute('POSITION'), n = new Float32Array(pos.getCount() * 3);
    for (let v = 0; v + 2 < pos.getCount(); v += 3) {
      const [a, b, c] = [0, 1, 2].map(i => pos.getElement(v + i, [])), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], g = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const k = [e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]], l = Math.hypot(...k) || 1;
      for (let i = 0; i < 3; i++) n.set(k.map(x => x / l), (v + i) * 3);
    }
    prim.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(n).setBuffer(buf));
  }
}
async function abzeichen(doc, art) {
  const a = ABZEICHEN[art]; if (!a) return;
  const svg = a.svg === 'kreuz' ? SVG_KREUZ : SVG_N;   // Bundeswehr: Eisernes Kreuz, erfundene Armee: „N“
  const tex = doc.createTexture('abzeichen').setImage(await sharp(Buffer.from(svg)).png().toBuffer()).setMimeType('image/png');
  const mat = doc.createMaterial('abzeichen').setBaseColorTexture(tex).setAlphaMode('MASK').setAlphaCutoff(0.5).setRoughnessFactor(0.9).setMetallicFactor(0).setDoubleSided(true);
  const buf = doc.getRoot().listBuffers()[0], szene = doc.getRoot().listScenes()[0], acc = (t, f) => doc.createAccessor().setType(t).setArray(f).setBuffer(buf);
  const knoten = a.an ? doc.getRoot().listNodes().find(n => n.getName() === a.an) : null, ursprung = knoten ? knoten.getWorldTranslation() : [0, 0, 0];
  const P = [], N = [], T = [], I = [];
  for (const seite of [1, -1]) {
    // größtes |x| unter dem ganzen Quadrat, damit nichts im Blech verschwindet
    let x = 0; for (const dy of [-0.4, 0, 0.4]) for (const dz of [-0.4, 0, 0.4]) x = Math.max(x, treffer(doc, a.y + dy * a.g, a.z + dz * a.g, seite));
    if (!x) { console.log(`  ${art}: Abzeichen ${seite > 0 ? 'links' : 'rechts'} ohne Fläche`); continue; }
    const s = P.length / 3, h = a.g / 2;
    // von außen gelesen läuft die Schrift in Richtung −z·seite
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(seite * (x + 0.02) - ursprung[0], a.y + h - v * a.g - ursprung[1], a.z + seite * (h - u * a.g) - ursprung[2]); N.push(seite, 0, 0); T.push(u, v); }
    I.push(s, s + 3, s + 2, s, s + 2, s + 1);
    console.log(`  ${art}: Abzeichen ${seite > 0 ? 'links' : 'rechts'} bei x ${(seite * x).toFixed(2)}`);
  }
  const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', new Uint16Array(I))).setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('NORMAL', acc('VEC3', new Float32Array(N))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(T)));
  const k = doc.createNode('abzeichen').setMesh(doc.createMesh('abzeichen').addPrimitive(prim));
  if (knoten) knoten.addChild(k); else szene.addChild(k);
}
// 0.85.1 KamAZ: Scheiben der Quelle sind eine weiß verrauschte Textur → dunkles, glattes Glas; BTR-82: Reifen der Quelle zeigen bunte Farbsäume
// (Paletten-Atlas) → einfarbig dunkel
function scheibenUndReifen(doc, szene, art) {
  if (art === 'kamaz') for (const m of doc.getRoot().listMaterials()) if (/^glass(es)?$/i.test(m.getName())) m.setBaseColorTexture(null).setBaseColorFactor([0.045, 0.06, 0.075, 1]).setRoughnessFactor(0.15).setMetallicFactor(0.2).setAlphaMode('OPAQUE');
  if (art !== 'btr82') return;
  const reifen = doc.createMaterial('reifen').setBaseColorFactor([0.04, 0.04, 0.04, 1]).setRoughnessFactor(0.92).setMetallicFactor(0);
  const alle = n => { const m = n.getMesh(); if (m) for (const p of m.listPrimitives()) p.setMaterial(reifen); for (const k of n.listChildren()) alle(k); };
  for (const n of doc.getRoot().listNodes()) if (/^rad_/.test(n.getName())) alle(n);
}
async function baue(art) {
  const doc = await io.read(QUELLEN[art]), root = doc.getRoot(), szene = root.getDefaultScene() ?? root.listScenes()[0];
  if (doc.getRoot().listExtensionsUsed().some(e => e.extensionName === 'KHR_materials_pbrSpecularGlossiness')) await doc.transform(metalRough());
  gelenkeTeilen(doc, art);
  for (const a of root.listAnimations()) a.dispose();
  for (const n of root.listNodes()) if (n.getSkin()) n.setSkin(null);
  for (const s of root.listSkins()) s.dispose();
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) for (const sem of p.listSemantics()) if (/^(JOINTS|WEIGHTS)_/.test(sem)) p.setAttribute(sem, null);
  if (ENTMETALLISIEREN.has(art)) for (const m of root.listMaterials()) { if (m.getMetallicFactor() > 0.3) m.setMetallicFactor(0.3); const f = KOERPER[art]?.[m.getName()]; if (f) m.setBaseColorFactor(f); }
  if (art === 'limousine' || art === 'btr82') for (const m of root.listMaterials()) m.setAlphaMode('OPAQUE');   // 0.85.1 BTR-82: Ausschnitt-Alpha schnitt Löcher in die Räder   // BMW E46 (0.62.0): die Quelle meldet den ganzen Wagen als durchscheinend
  if (art === 'golf') for (const m of root.listMaterials()) if (/^License/.test(m.getName())) m.setBaseColorTexture(null);   // R32: britisches Kennzeichen der Quelle → blankes Schild
  await schriftRichten(doc, art);
  await natoBraun(doc, art);
  await tarnen(doc, art);
  schneiden(doc, art);
  // flache Bodenscheiben (Platten unter dem Modell) entfernen
  const ges = getBounds(szene), G = [0, 1, 2].map(i => ges.max[i] - ges.min[i]);
  for (const n of root.listNodes()) if (n.getMesh()) {
    const b = getBounds(n), s = [0, 1, 2].map(i => b.max[i] - b.min[i]);
    if (s[1] < 0.03 * G[1] && (s[0] > 0.7 * G[0] || s[2] > 0.7 * G[2]) && b.max[1] < ges.min[1] + 0.06 * G[1]) { console.log(`  ${art}: Bodenscheibe ${n.getName()} entfernt`); n.setMesh(null); }
  }
  if (WEG_LAGE[art]) { let k = 0; for (const n of root.listNodes()) if (n.getMesh() && WEG_LAGE[art](getBounds(n))) { n.setMesh(null); k++; } console.log(`  ${art}: ${k} Knoten nach Lage entfernt`); }
  // Längsachse auf z: neuer Wurzelknoten mit Drehung
  const b2 = getBounds(szene), lx = b2.max[0] - b2.min[0], lz = b2.max[2] - b2.min[2];
  const wurzel = doc.createNode('fahrzeug');
  for (const k of szene.listChildren()) { szene.removeChild(k); wurzel.addChild(k); }
  szene.addChild(wurzel);
  const dreh = (lx > lz ? Math.PI / 2 : 0) + (DREH[art] ?? 0);
  if (dreh) wurzel.setRotation([0, Math.sin(dreh / 2), 0, Math.cos(dreh / 2)]);
  if (SKALA[art]) wurzel.setScale([SKALA[art], SKALA[art], SKALA[art]]);
  if (art === 'golf' || WEG_LAGE[art]) { const m = getBounds(szene); wurzel.setTranslation([-(m.min[0] + m.max[0]) / 2, -m.min[1], -(m.min[2] + m.max[2]) / 2]); }   // Golf R32, Iskander (nach WEG_LAGE): Quelle auf den Ursprung stellen (Mitte, Boden)
  turmMerken(doc, art);   // vor dedup(): danach tragen zusammengelegte Materialien nur noch einen der Namen
  fahrwerkMerken(doc, art);
  await doc.transform(prune(), dedup(), flatten());
  turmTrennen(doc, szene, art);
  await teilen(doc, art, QUELLEN, io);
  fahrwerkTrennen(doc, szene, art);
  scheibenUndReifen(doc, szene, art);
  await vereinen(doc, art);
  await backen(doc, art);
  kleinteileWeg(doc, art);
  await abzeichen(doc, art);
  await doc.transform(join(), weld(), prune());
  if (VEREINFACHEN[art]) { const vor = tris(doc); await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: VEREINFACHEN[art], error: FEHLER[art] ?? 0.01, lockBorder: false })); console.log(`  ${art}: vereinfacht ${vor} → ${tris(doc)} Dreiecke`); }
  if (BACKEN.has(art)) { await doc.transform(unweld()); flachNormalen(doc); }
  await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const ziel = path.join(AUS, art + '.glb'); await io.write(ziel, doc);
  return ziel;
}
const arten = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(QUELLEN);
for (const a of arten) {
  try { const z = await baue(a); const d = await io.read(z); let tri = 0; for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) tri += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
    console.log(`${a}: ${(fs.statSync(z).size / 1048576).toFixed(2)} MB, ${Math.round(tri)} Dreiecke, ${d.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().length, 0)} Teile`); }
  catch (e) { console.log(`${a}: FEHLER ${e.message}`); }
}
