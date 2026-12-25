// Begehbare Häuser im Client (M4a): Wände/Böden/Decken je Haus (lazy gebaut, nur im Umkreis NAH sichtbar), Möbel als Instanzen, drehbare Haustüren, Aufschnitt von Dach
// und Obergeschoss, Innenbeleuchtung (Umgebungslicht senken, Fenster als Lichtquellen). Das Zeichnen im Umkreis hält Dreiecke und Aufrufe klein (siehe ARCHITEKTUR.md, Messung).
import { TEXTUREN } from './texturordner.mjs';
import { tuerLage } from './tuerlage.mjs';
import { haustexturU, HT_DEKL, haustexturLaden } from './haustextur.mjs';
import * as THREE from 'three';
import { Puffer, wandGeometrie, flaechenGeometrie, plattenGeometrie, tuerBlattGeometrie, treppeGeometrie, hofLoch, quaderGeometrie, LAIBUNG } from './innengeometrie.mjs';
import { MoebelZeichner } from './innenmodelle.mjs';
import { kircheVorbereiten, kircheBauen } from './kirche.mjs';
import { hangarVorbereiten, hangarBauen, hangarLampen, lichtplattenHell } from './hangar.mjs';
import { kircheAussenBauen } from './kircheaussen.mjs';
import { MOEBEL } from '../gemeinsam/moebelkatalog.mjs';
import { amDachTeilen, schraegenGeometrie, ragtUeber } from './dachschnitt.mjs';   // 23.12. Innenräume enden unter dem Dach
import { treppenhausTeile, schachtLoch, tafelTextur, SCHACHT_H } from './treppenhaus.mjs';   // 25.12. Hochhäuser
import { schnittSetzen, schnittNachfuehren, schnittAnwenden, lochU, MAX_LOCH, innenHoeher, oeffU, MAX_OEFF, dachLochAnwenden, innenLichtU, INNEN_VON_AUSSEN, FEUER_INNEN } from './innenschnitt.mjs';
import { Zugaenge } from './zugaenge.mjs';
import { lochrandGeometrie, ziegelTextur, schuttRandAnwenden, lochGras } from './lochrand.mjs';
import { grasDaempfer } from './wiese.mjs';
import { lochOeffnungen, breschen, hatLoch, ogHoehe, inOeffnung, LOCH_HOEHE, hallePlan } from '../gemeinsam/wandloch.mjs';
import { BODEN_ART } from '../gemeinsam/moebelkatalog.mjs';
import { RAUM_HOEHE, GESCHOSS_H } from '../gemeinsam/innenplan.mjs';
import { musterTextur, putzWeissTextur, spurAtlas, spurGeometrie, bretterGeometrie, gemaeldeGeometrie } from './innendeko.mjs';
import { ausbauGeometrie, hatAusbau } from './innenausbau.mjs';
import { wandBilder, bilderOhneLoecher } from '../gemeinsam/innenbilder.mjs';
import { spuren, fensterBretter, hausStil, raumFarben, wandVerlauf, ZUSTAND_LOOK } from '../gemeinsam/innendeko.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { kachelNr } from '../gemeinsam/kacheln.mjs';
import { flackern } from '../gemeinsam/nachtlicht.mjs';
import { durchsichtigeHaeuser } from './fensterzimmer.mjs';
import { GLAS_WEG } from './nachtlicht.mjs';
import { laden, modellLage } from './weltobjekte.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { SPAREN } from './sparen.mjs';
const _blick = new THREE.Vector3(), TAGLICHT = new THREE.Color(0xe6efff), MONDLICHT = new THREE.Color(0x6a82c8), _lf = new THREE.Color();
const MOND_STAERKE = 2.2, ZIMMER_STAERKE = 8, TAG_FENSTER = 5, TAG_PAPIER = 0.3, TAG_BRETTER = 0.1, VERHAENGT_DUNKEL = 0.55;   // 24.12. VERHAENGT_DUNKEL: alle Fenster verhängt → Umgebungslicht 0,5 → 0,225.   // TAG_FENSTER: Tageslicht je Fensterlicht (bis 11.12.: 12, Safehouse 9)
// kürzester Abstand eines Punkts zu den Wänden (Kanten der Raumpolygone)
const wandAbstand = (polys, x, z) => { let d = Infinity; for (const q of polys) for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const [ax, az] = q[j], [bx, bz] = q[i], ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); d = Math.min(d, Math.hypot(x - ax - ex * t, z - az - ez * t)); } return d; };   // Fensterlicht nachts: dunkles Zimmer bläulich schwach, bewohnt-helles warm

// 12.12. Tablet: Häuser schon ab NAH + VORAUS bauen, eines je Bild (vorher alle auf einmal beim Erreichen von NAH: 2,8 s Hänger). Gezeigt wird erst ab NAH.
const VORAUS = 20;
export const NAH = SPAREN ? 30 : 60;   // m: Häuser in diesem Abstand zeichnen Innenräume (11.12. Tablet: im Sparmodus 30 – jede Möbelart und jedes Haus kostet Zeichenaufrufe)
const TUER_OFFEN = 1.75;          // rad (100°), Tür schwingt nach innen
const TUER_TEMPO = 4.5;           // rad/s
const WHG_FARBEN = [[0.33, 0.16, 0.1], [0.24, 0.13, 0.09], [0.38, 0.26, 0.15], [0.22, 0.27, 0.24], [0.3, 0.3, 0.32], [0.42, 0.2, 0.13], [0.16, 0.2, 0.28]];   // Wohnungstüren (sRGB)
const SPUR_NAH = 22;              // m: Spuren (Schmutz, Ruß, Blut …) und Bilder nur an Häusern in diesem Abstand zeichnen (von draußen sieht man sie ohnehin kaum)

function fliesenTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#e9e9e4'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#8e8e88'; g.lineWidth = 3;
  for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); }
  g.fillStyle = 'rgba(0,0,0,0.04)'; for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// Türblätter aller Arten in einer Geometrie, aArt = Nummer
function tuerArten() {
  const l = [0, 1, 2].map(a => tuerBlattGeometrie(1.04, 2.05, 0.05, a)), g = new THREE.BufferGeometry();
  for (const n of ['position', 'normal', 'color']) g.setAttribute(n, new THREE.Float32BufferAttribute(l.flatMap(q => [...q.attributes[n].array]), 3));
  g.setAttribute('aArt', new THREE.Float32BufferAttribute(l.flatMap((q, a) => Array(q.attributes.position.count).fill(a)), 1)); return g;
}

export class InnenHaeuser {
  constructor({ scene, innen, modelle, szene, basis = 'welt/', gelaende = null, meta, hausInfo = null }) {
    this.kappe = -1; this.kappeAlt = -1;
    this.grasLoecher = new Map(); grasDaempfer.add((x, z) => { let f = 1; for (const l of this.grasLoecher.values()) for (const o of l) f = Math.min(f, lochGras(o, x, z)); return f; });   // 20.12. Gras vor Wandlöchern (client/wiese.mjs)
    this.scene = scene; this.innen = innen; this.gelaende = gelaende; this.szene = szene; this.gebaut = new Map(); this.nahe = new Set(); this.drin = -1; this.eb = 0; this.dunkel = 0; this.letzte = { x: 1e9, z: 1e9 }; this.t = 0;
    for (const h of innen.haeuser) { kircheVorbereiten(h.plan); hangarVorbereiten(h.plan, hausInfo?.[h.nr]); }
    const lader = new THREE.TextureLoader(), tex = (u, srgb = true) => { const t = lader.load(TEXTUREN + u); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    const mat = this.matNeu = (o) => schnittAnwenden(new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, ...o }), false, null, true);
    const raum = o => mat({ vertexColors: true, ...o });   // P7: Farbe je Raum und Hauszustand aus den Ecken
    this.mat = { putz: raum({ map: tex('putz_c.jpg'), color: new THREE.Color(1.9, 1.8, 1.6) }), streifen: raum({ map: musterTextur('streifen'), color: new THREE.Color(1.15, 1.1, 1.02) }), rauten: raum({ map: musterTextur('rauten'), color: new THREE.Color(1.15, 1.1, 1.02) }),
      holz: raum({ map: tex('holz_c.jpg'), color: new THREE.Color(1.5, 1.05, 0.65), roughness: 0.75 }), fliese: raum({ map: fliesenTextur(), color: new THREE.Color(0.55, 0.55, 0.54), roughness: 0.55 }), schach: raum({ map: musterTextur('schach'), color: new THREE.Color(0.62, 0.62, 0.6), roughness: 0.55 }), decke: raum({ color: new THREE.Color(1.5, 1.45, 1.4) }), ausbau: raum({ roughness: 0.62 }), treppe: raum({ map: tex('holz_c.jpg'), color: new THREE.Color(1.2, 0.85, 0.55), roughness: 0.8 }),
      spur: schnittAnwenden(new THREE.MeshStandardMaterial({ map: spurAtlas(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 1, metalness: 0 }), false, null, true) };
    // 0.35.0: weiß gestrichene Räume und Bilder an den Wänden (Atlas der Gemälde)
    const gemaelde = lader.load('grafik/gemaelde.jpg'); gemaelde.colorSpace = THREE.SRGBColorSpace; gemaelde.anisotropy = 4;
    this.mat.weiss = raum({ map: putzWeissTextur(), color: new THREE.Color(1.06, 1.06, 1.05) });   // 24.12. bis 0.99.381: 1,32 – weiße Zimmer waren ohne jede Schattierung
    this.mat.thGlatt = raum({ map: putzWeissTextur(), roughness: 0.55 }); this.mat.thTafel = raum({ map: tafelTextur(), roughness: 0.6 }); this.mat.thGlas = mat({ color: 0x9fb0b4, emissive: 0xdfeaf2, emissiveIntensity: 0.6, roughness: 0.35 });   // 25.12. Treppenhaus der Hochhäuser
    this.mat.bilder = raum({ map: gemaelde, color: new THREE.Color(1.15, 1.15, 1.15), roughness: 0.7 });
    // Wandlöcher (E6): Mauerwerk und Schutt – gleiche Materialart wie die Wand (kein neues Shader-Programm)
    this.mat.ziegel = mat({ map: ziegelTextur(), color: new THREE.Color(1.5, 1.4, 1.3), roughness: 0.95 }); this.mat.schutt = schnittAnwenden(schuttRandAnwenden(new THREE.MeshStandardMaterial({ map: tex('kies_c.jpg'), color: new THREE.Color(1.25, 1.2, 1.12), roughness: 1, metalness: 0 })), false, null, true);   // 20.12. Rand läuft ins Gras aus
    dachLochAnwenden(this.mat.decke);   // 0.99.152 Paket F: Dachlöcher zerschossener Hallen auch in der Hallendecke (client/hallenschaden.mjs)
    for (const h of innen.haeuser) if (h.plan.kirche) this.kircheAussen = kircheAussenBauen({ scene, plan: h.plan, gelaende });   // 0.99.152 neue Außenansicht der Safehouse-Kirche (client/kircheaussen.mjs)
    this.liste = innen.moebelListe(); this.yf = innen.haeuser.map(h => h.plan.yf);
    this.moebel = new MoebelZeichner(scene, modelle, this.liste, this.yf, innen.haeuser.map(h => h.plan.zustand));
    this.moebel.ragt = m => { const p = this.innen.haeuser[m.haus].plan, q = MOEBEL[m.art]; return m.ragt ??= !!p.dt && !!q && ragtUeber(p, m.x, m.z, m.w, q.b, q.t, p.yf + (m.y ?? 0) + Math.max(0.05, q.h ?? 0)); };
    // Haustüren (und die Seitentüren des Safehouse): je Weltkachel ein InstancedMesh (außerhalb des Bildes nicht gezeichnet), Winkel je Tür; Einträge { plan, haustuer }
    this.tueren = []; this.meta = meta; this.blatt = tuerArten(); this.blattMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0, vertexColors: true });
    haustexturLaden();
    // 20.12. Maserung auf dem Türblatt: Holz senkrecht gemasert (Feld je Tür nach Ort: Kiefer, Eiche, Nussbaum; helle/bunte Lacktüren das lackierte Feld), Glas und Metall (Eckfarbe sehr dunkel bzw. > 1,3) bleiben glatt
    this.blattMat.onBeforeCompile = sh => { Object.assign(sh.uniforms, haustexturU); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aArt; varying vec3 vHtP; varying float vHtM; varying float vHtF;').replace('#include <begin_vertex>', `#include <begin_vertex>
      if (abs(aArt - mod(floor(abs(instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 5.7)), 3.0)) > 0.5) transformed *= 0.0;
      vHtP = transformed; vHtM = smoothstep(0.3, 0.5, color.r) * (1.0 - smoothstep(1.15, 1.35, color.r));
      float htLack = 0.0;
#ifdef USE_INSTANCING_COLOR
      htLack = step(0.5, max(instanceColor.r, max(instanceColor.g, instanceColor.b)));
#endif
      vHtF = htLack > 0.5 ? 3.0 : mod(floor(abs(instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.9)), 3.0);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + HT_DEKL + '\nvarying vec3 vHtP; varying float vHtM; varying float vHtF;').replace('#include <color_fragment>', `#include <color_fragment>
      { float g = htGrau(vec2(vHtP.y, vHtP.x + vHtP.z * 3.0) * 0.6, vHtF);
        if (uHtAn > 0.5) diffuseColor.rgb *= max(0.25, 1.0 + (g - 1.0) * vHtM * (vHtF > 2.5 ? 0.7 : 1.3)); }`); };   // drei Türarten in einem Netz: je Tür (nach ihrem Ort) bleibt eine stehen
    this.blattMat.customProgramCacheKey = () => 'tuerblatt-holz'; schnittAnwenden(this.blattMat, false, null, true);
    this.zugaenge = new Zugaenge({ scene, innen });   // Fenster und Rahmen des Safehouse
    this.tuerPlatz = []; this.tuerNetze = []; this.tuerDh = []; this.tuerWinkel = []; this.tuerFarben = new Map(); this.baked = null;
    this.tuerWarte = []; this.tuerWarteN = 0; this.tuerNeu(innen.haeuser);
    // 0.37.0: Häuser, deren Plan nachgeladen wird (Innen.ergaenze): Möbel, Türen und Zustände dazu
    innen.beiNeu.push(neu => this.haeuserNeu(neu));
    // Fensterlicht: vier feste Punktlichter (Intensität 0 = aus, keine Shader-Neuübersetzung)
    this.lichter = Array.from({ length: SPAREN ? 2 : 4 }, () =>   // 11.12. Tablet: im Sparmodus 2 (jedes Punktlicht verteuert jeden Zeichenaufruf)
      { const l = new THREE.PointLight(0xe6efff, 0, 7.5, 1.3); l.castShadow = false; scene.add(l); return l; });
    // Paket 3 (Gregor 7.12.: „Die Beleuchtung kommt nicht vom Fensterrahmen, sondern von der Lampe an der Decke oder einer Stehlampe“): sichtbare Deckenleuchte je Licht
    const schirm = new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI).scale(1, 0.45, 1);
    this.leuchten = this.lichter.map(() => { const m = new THREE.Mesh(schirm, new THREE.MeshBasicMaterial({ color: 0xfff1d6 })); m.visible = false; scene.add(m); return m; });
  }
  // Türblätter für die Häuser `haeuser` anlegen (je Weltkachel ein InstancedMesh); Einträge { plan, haustuer }, hinten angefügt
  tuerNeu(haeuser) {
    // 25.12. eigene Einträge statt der Häuser selbst: stürzt der Teil mit der Haustür ein, ist h.haustuer leer (gemeinsam/einsturz.mjs) – das Türblatt gilt dann als zerbrochen (tuerZustand 2)
    const dh = haeuser.filter(h => (h.haustuer ?? h.haustuerAlt) && !h.plan.tor && !h.plan.rohbau).map(h => ({ plan: h.plan, haustuer: h.haustuer ?? h.haustuerAlt }));   // 13.12. Rohbau: Türöffnung ohne Blatt
    for (const h of haeuser) for (const d of h.zugaenge ?? []) if (!d.fenster) dh.push({ plan: h.plan, haustuer: d }); for (const h of haeuser) for (const l of h.whg ?? []) for (const d of l) dh.push({ plan: h.plan, haustuer: d });   // 0.99.49 Hallen: Rolltor statt Türblatt (rolltor); 0.99.52 Seitentüren des Safehouse wieder mit Blatt; 0.99.247 Zeile wieder getrennt (war durch den Kommentar davor auskommentiert: Seitentüren ohne Blatt)
    const ab = this.tuerDh.length, je = new Map();
    dh.forEach((h, i) => { const k = this.meta ? kachelNr(this.meta, h.haustuer.x, h.haustuer.z) : 0; (je.get(k) ?? je.set(k, []).get(k)).push(ab + i); });
    for (const ids of je.values()) {
      const m = new THREE.InstancedMesh(this.blatt, this.blattMat, ids.length); m.castShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.scene.add(m); this.tuerNetze.push(m);
      ids.forEach((i, n) => { this.tuerPlatz[i] = { m, n }; });
    }
    this.tuerDh.push(...dh); for (const _ of dh) this.tuerWinkel.push(0);
    if (this.baked) this.tuerFarbenSetzen(this.baked, ab);
  }
  haeuserNeu(neu) {
    this.yf.push(...neu.map(h => h.plan.yf)); this.moebel.zustaende.push(...neu.map(h => h.plan.zustand));
    this.liste.push(...this.innen.moebelListe(neu)); if (neu.some(h => this.nahe.has(h.k))) this.moebelWahl(true);   // nur anhängen (die Liste ist dieselbe wie in `moebel`)
    this.tuerWarte.push(...neu);   // Türblätter gesammelt anlegen (tuerAnimieren): ein Netz je Kachel, nicht je Häppchen
  }
  // Türfarben aus den ausgeblendeten Instanzen der Außentüren (haeuser.mjs liefert `tueren`); ab = erste Tür, die noch keine Farbe hat
  tuerFarbenSetzen(baked, ab = 0) {
    const C = new THREE.Color(); this.baked = baked;
    const neueNetze = new Set();
    this.tuerDh.forEach((h, i) => {
      if (i < ab) return; neueNetze.add(this.tuerPlatz[i].m);
      const d = h.haustuer; h.tuerBaked = d.whg ? { x: d.x, z: d.z, yaw: Math.atan2(d.nx, d.nz), farbe: WHG_FARBEN[Math.floor(Math.abs(d.x * 7.3 + d.z * 3.1 + d.whg)) % WHG_FARBEN.length] } : tuerLage(d, baked, h.plan.yf);
      const p = this.tuerPlatz[i]; p.m.setColorAt(p.n, C.setRGB(...h.tuerBaked.farbe, THREE.SRGBColorSpace));
      this.tuerSetzen(i, 0);
    });
    for (const m of neueNetze) { if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); m.boundingSphere.radius += 2; }   // + Platz für das schwingende Blatt
  }
  // Fassadenfarbe eines Hauses für die Außenseite der Innenwände (client/haeuser.mjs wandFarbe), auf die helle Putzwand (mat.weiss) umgerechnet
  fassadenTon(nr, og) { const gemerkt = new Map(); return (x, z) => { const f = this.wandFarbe?.(nr, x, z, og), k = f ? f.join() : ''; return gemerkt.get(k) ?? gemerkt.set(k, f ? f.map(v => v * 0.62) : LAIBUNG).get(k); }; }
  tuerSetzen(i, w) {
    const kaputt = this.innen.tuerZustand(this.tuerDh[i].haustuer.id) === 2;   // zerbrochen: das Türblatt ist weg
    const b = this.tuerDh[i].tuerBaked, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), D = this.tuerDh[i].haustuer, P = new THREE.Vector3(b.x, this.tuerDh[i].plan.yf + (D.ebene ? GESCHOSS_H : 0), b.z), S = kaputt ? new THREE.Vector3(0, 0, 0) : D.whg ? new THREE.Vector3(1.05, 1.02, 1) : new THREE.Vector3(1, 1, 1);
    M.compose(P, Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.yaw), S).multiply(new THREE.Matrix4().makeTranslation(-0.52, 0, D.whg ? -0.01 : -0.13)).multiply(new THREE.Matrix4().makeRotationY(w));
    const p = this.tuerPlatz[i]; p.m.setMatrixAt(p.n, M); p.m.instanceMatrix.needsUpdate = true;
  }

  // 0.99.47 Großhalle (gemeinsam/grosshalle.mjs): Decke auf plan.raumH, Galerieboden (0,2 m) mit Lichthof, Bürodecke, Brückenkran mit Haken
  grosshalle(plan, add, deckenTon, L) {
    const yf = plan.yf, boden = [L.boden, L.boden * 0.95, L.boden * 0.88];
    add('decke', plattenGeometrie(plan.ring, yf + (plan.raumH ?? RAUM_HOEHE), null, null, 'unten', deckenTon), this.mat.decke);
    // 0.99.152 Gregor 11.12.: „Wenn ich vor der Großen Halle im Freien stehe, sehe ich in der Halle keine Decke, erst wenn ich in der Halle bin.“ – Ist die Halle innen
    // höher als ihre Außenhaut (innenHoeher), kappt der Schnitt von draußen alles über der Außenhaut (uYi), auch die Decke auf raumH: man sah durch Tor und Löcher
    // in den Himmel. Darum von draußen eine zweite Decke knapp unter der Außenhaut (sichtbar nur, solange man nicht drin ist: kappeDecke).
    if (innenHoeher(plan)) add('deckeKappe', plattenGeometrie(plan.ring, yf + plan.huelleH - 0.03, null, null, 'unten', deckenTon), this.mat.decke);
    if (plan.galerie) add('galerie', plattenGeometrie(plan.ring, yf + plan.ebH - 0.2, yf + plan.ebH - 0.005, hofLoch(plan.galerie.hof), 'beide', boden), this.mat.holz, true);
    if (plan.buero) add('bueroDecke', plattenGeometrie(plan.buero.ring, yf + plan.buero.h, yf + plan.buero.h + 0.15, null, 'beide', deckenTon), this.mat.decke);
    if (plan.oberlicht?.length) {   // 0.99.48 Lichtbänder im Dach (leuchten, beleuchten aber nichts: die Halle bleibt dafür heller, aktualisieren)
      this.mat.licht ??= this.matNeu({ color: 0xffffff, emissive: 0xe8f0ff, emissiveIntensity: 1.3 });
      const yd = yf + plan.raumH; add('oberlicht', quaderGeometrie(plan.oberlicht.map(([a, b]) => ({ a, b, y0: yd - 0.07, y1: yd - 0.01, b2: 1.1 }))), this.mat.licht);
    }
    if (plan.markierung?.length) {   // 0.99.49 Bodenmarkierung: gelbe Fahrgasse und Stellplätze (5 cm breit, knapp über dem Boden)
      this.mat.markGelb ??= this.matNeu({ color: 0xe0ae1a, roughness: 0.7 }); this.mat.markWeiss ??= this.matNeu({ color: 0xe8e8e0, roughness: 0.7 });
      for (const [farbe, m] of [['gelb', this.mat.markGelb], ['weiss', this.mat.markWeiss]]) {
        const l = plan.markierung.filter(q => q[4] === farbe).map(q => ({ a: [q[0], q[1]], b: [q[2], q[3]], y0: yf + 0.004, y1: yf + 0.012, b2: 0.06 }));
        if (l.length) add('mark_' + farbe, quaderGeometrie(l), m);
      }
    }
    const K = plan.kran; if (!K) return;
    const y = yf + K.y, mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], seil = K.seil ?? 3.45;
    const teile = [{ a: K.a, b: K.b, y0: y - 0.5, y1: y - 0.2, b2: 0.15 }, { a: K.c, b: K.d, y0: y - 0.5, y1: y - 0.2, b2: 0.15 }];   // Kranbahn
    for (const [i, t] of [K.t, K.t2].entries()) {
      if (t === undefined) continue;
      const m1 = mix(K.a, K.b, t), m2 = mix(K.c, K.d, t), mm = mix(m1, m2, i === 0 ? K.q ?? 0.45 : 0.45);
      teile.push({ a: m1, b: m2, y0: y - 0.2, y1: y + 0.55, b2: 0.35 }, { a: mix(mm, m1, 0.04), b: mix(mm, m2, 0.04), y0: y - 0.75, y1: y - 0.2, b2: 0.55 });   // Brücke, Katze
      if (i === 0 && K.haken) { this.hakenAn = { mm, y: y - 0.75 }; continue; }   // Seil und Last: werkstattFahrzeuge (Turm am Haken)
      teile.push({ a: [mm[0] - 0.02, mm[1]], b: [mm[0] + 0.02, mm[1]], y0: y - 0.75 - seil, y1: y - 0.75, b2: 0.02 }, { a: [mm[0] - 0.25, mm[1]], b: [mm[0] + 0.25, mm[1]], y0: y - 1.15 - seil, y1: y - 0.75 - seil, b2: 0.18 });   // Seil, Unterflasche
    }
    add('kran', quaderGeometrie(teile, [0.95, 0.7, 0.12]), this.mat.treppe, true);
  }

  // 0.99.49 Werkstatt: Fahrzeugmodelle (wie draußen, client/weltobjekte.mjs) in den Boxen; Turm drauf, auf dem Turmbock (1 m) oder am Kranhaken über der Wanne
  async werkstattFahrzeuge(plan, gr, haken) {
    const yf = plan.yf, roh = new THREE.Vector3(), bb = new THREE.Box3();
    const kiste = t => { bb.makeEmpty(); t.traverse(o => { if (o.isMesh && o.visible && !/netz/i.test(o.name)) bb.expandByObject(o, true); }); return bb; };   // ohne Tarnnetz-Hüllen
    for (const f of plan.fahrzeuge) {
      const mod = this.fzModelle?.get(f.art) ?? await (this.fzLaden ??= new Map()).get(f.art) ?? await (this.fzLaden.set(f.art, laden('fahrzeuge/' + f.art, true)).get(f.art));
      if (!mod) continue;
      const lage = modellLage(mod, FAHRZEUGE[f.art]?.l ?? 7), klon = mod.clone(true), innen = new THREE.Group(), g = new THREE.Group();
      innen.scale.setScalar(lage.f); innen.position.set(lage.x, lage.y, lage.z); innen.add(klon); g.add(innen); g.position.set(f.x, yf, f.z); g.rotation.y = f.w;
      klon.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; } });
      gr.add(g); g.updateMatrixWorld(true);
      const turm = klon.getObjectByName('turm'); if (!turm || f.turm === 'drauf') continue;
      // Turm in Weltlage versetzen: Unterkante auf Höhe ziel, Mitte über (x, z)
      const versetzen = (x, z, unten) => {
        kiste(turm); const c = bb.getCenter(new THREE.Vector3()), w = turm.getWorldPosition(roh.clone());
        const ziel = new THREE.Vector3(w.x + x - c.x, w.y + unten - bb.min.y, w.z + z - c.z); turm.parent.worldToLocal(ziel); turm.position.copy(ziel); turm.updateMatrixWorld(true);
      };
      if (f.turm === 'bock' && f.bock) versetzen(f.bock[0], f.bock[1], yf + 1.0);
      else if (f.turm === 'haken' && haken) {
        kiste(turm); const hoch = bb.max.y + 2.2;   // 2,2 m über der Wanne
        versetzen(haken.mm[0], haken.mm[1], hoch - (bb.max.y - bb.min.y)); kiste(turm);
        const oben = bb.max.y + 0.35, m = haken.mm, l = [{ a: [m[0] - 0.02, m[1]], b: [m[0] + 0.02, m[1]], y0: oben + 0.4, y1: haken.y, b2: 0.02 }, { a: [m[0] - 0.25, m[1]], b: [m[0] + 0.25, m[1]], y0: oben, y1: oben + 0.4, b2: 0.18 },
          ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => ({ a: [m[0], m[1]], b: [m[0] + sx * 0.9, m[1] + sz * 0.9], y0: oben - 0.37, y1: oben - 0.33, b2: 0.015 }))];   // Seil, Flasche, Anschlagketten
        const s = new THREE.Mesh(quaderGeometrie(l, [0.15, 0.15, 0.16]), this.mat.treppe); gr.add(s);
      }
    }
  }

  // 0.99.49 Rolltor der Halle: Lamellenpanzer (fährt hoch, Drehpunkt oben) in der Öffnung, gelb-schwarz gestreifter Rahmen außen
  rolltor(plan, gr) {
    const t = plan.tor, hb = t.b / 2, g = new THREE.Group(), panzer = new THREE.Group();
    g.position.set(t.x + t.nx * 0.12, plan.yf, t.z + t.nz * 0.12); g.rotation.y = Math.atan2(t.nx, t.nz);   // lokal: x längs der Wand, z nach außen
    const lam = (i0) => { const l = []; for (let i = i0, y = -0.1; y > -t.h; i += 2, y -= 0.4) l.push({ a: [-hb, 0], b: [hb, 0], y0: -i * 0.2 - 0.2, y1: -i * 0.2 - 0.02, b2: 0.035 }); return l; };
    panzer.add(new THREE.Mesh(quaderGeometrie(lam(0), [0.55, 0.6, 0.64]), this.mat.treppe), new THREE.Mesh(quaderGeometrie(lam(1), [0.42, 0.46, 0.5]), this.mat.treppe));
    panzer.position.y = t.h; g.add(panzer);
    const streifen = farbe => { const l = []; for (let i = 0, y = 0; y < t.h; i++, y += 0.35) if ((i % 2) === farbe) for (const sx of [-1, 1]) l.push({ a: [sx * (hb + 0.16) - 0.14, 0.12], b: [sx * (hb + 0.16) + 0.14, 0.12], y0: y, y1: Math.min(t.h, y + 0.35), b2: 0.05 });
      for (let i = 0, x = -hb - 0.3; x < hb + 0.3; i++, x += 0.4) if ((i % 2) === farbe) l.push({ a: [x, 0.12], b: [Math.min(hb + 0.3, x + 0.4), 0.12], y0: t.h, y1: t.h + 0.3, b2: 0.08 }); return l; };
    g.add(new THREE.Mesh(quaderGeometrie(streifen(0), [0.9, 0.68, 0.08]), this.mat.treppe), new THREE.Mesh(quaderGeometrie(streifen(1), [0.06, 0.06, 0.06]), this.mat.treppe));
    gr.add(g); return { panzer, auf: this.innen.tuerZustand(t.id) >= 1 ? 1 : 0, id: t.id };
  }

  haus(k) {   // lazy: Geometrie bauen (alle Schritte auf einmal; ein angefangener Vorausbau wird zu Ende geführt)
    const g = this.gebaut.get(k); if (g) return g;
    const it = this.baustelle?.k === k ? this.baustelle.it : this.hausSchritte(k); if (this.baustelle?.k === k) this.baustelle = null;
    let r; do r = it.next(); while (!r.done); return r.value;
  }
  // 12.12. Tablet: der Bau in vier Schritten (EG, Decken/Halle, OG, Rest) – beim Vorausbauen einer je Bild (aktualisieren)
  *hausSchritte(k) {
    let g;
    const plan = this.innen.haeuser[k].plan, gr = new THREE.Group(), meshes = {};
    const netz = (name, geo, mat, schatten) => { const m = new THREE.Mesh(geo, mat); m.castShadow = schatten; m.receiveShadow = true; m.frustumCulled = true; gr.add(m); meshes[name] = m; return m; };
    // 23.12. Gregor: „manche Häuser haben nur eine Dachhälfte“ – was über das niedrige Dach ragt (plan.dt), kommt in ein eigenes Netz und ist nur zu sehen, wenn man im Haus ist
    const ueber = [];
    const add = (name, geo, mat, schatten = false) => {
      if (!geo.attributes.position.count) return; const [unten, oben] = plan.dt ? amDachTeilen(plan, geo) : [geo, null];
      if (oben) { const m = netz(name + '_dach', oben, mat, false); m.visible = this.drin === k; ueber.push(m); } if (unten) netz(name, unten, mat, schatten);
    };
    const T = plan.treppe ?? null, loch = T && plan.og ? T : null;
    // P7: Muster je Haus, Farben je Raum, Verschmutzung/Ruß nach Zustand
    const stil = hausStil(plan.id), L = ZUSTAND_LOOK[plan.zustand] ?? ZUSTAND_LOOK.bewohnt, deckenTon = [L.decke * L.ton[0], L.decke * L.ton[1], L.decke * L.ton[2]];
    const weiss = new Puffer(), bilder = [];   // weiße Flächen und Bilder beider Geschosse: je eine Geometrie je Haus
    const geschoss = function* (g, o, ohneBoden = false) {   // 12.12. Schritte: Wände | Geländer, Stützen, Bilder | Böden
      const f = raumFarben(plan, g), wand = { raum: (x, z) => g.raeume.findIndex(r => r.polys.some(pg => imPolygon(pg, x, z))), weiss: r => f[r].weiss, von: (r, y) => { const q = f[Math.max(0, r)], c = q.wand, v = wandVerlauf(plan.zustand, y, q.weiss); return [c[0] * v, c[1] * v, c[2] * v]; } };
      add('wand' + o, wandGeometrie(g.waende.some(w => w.gel || w.st) ? { ...g, waende: g.waende.filter(w => !w.gel && !w.st) } : g, wand, weiss, plan.ring, plan.gross || plan.rohbau || plan.kirche ? null : this.fassadenTon(this.innen.haeuser[k].nr, g === plan.og)), this.mat[plan.gross || plan.rohbau || plan.hangar ? 'putz' : plan.kirche ? 'weiss' : stil.wand]);   // 13.12. Rohbau: grauer Beton (Putzbild, Farbe aus raumFarben)   // 0.99.48 Großhallen: Putz statt Tapete
      yield;
      const gel = g.waende.filter(w => w.gel && !w.th);   // 0.99.49 Galerie: gelbes Rohrgeländer (Handlauf, Knieleiste, Pfosten alle 1,5 m, Fußleiste)
      if (gel.length) { const yb = o ? plan.yf + plan.ebH : plan.yf, l = [];
        for (const w of gel) { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), n = Math.max(1, Math.ceil(L / 1.5));
          l.push({ a: w.a, b: w.b, y0: yb + 1.0, y1: yb + 1.06, b2: 0.03 }, { a: w.a, b: w.b, y0: yb + 0.5, y1: yb + 0.54, b2: 0.02 }, { a: w.a, b: w.b, y0: yb, y1: yb + 0.1, b2: 0.012 });
          for (let i = 0; i <= n; i++) { const t = i / n, p = [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t]; l.push({ a: [p[0] - 0.025, p[1]], b: [p[0] + 0.025, p[1]], y0: yb, y1: yb + 1.0, b2: 0.025 }); } }
        add('gel' + o, quaderGeometrie(l, [0.9, 0.68, 0.08]), this.mat.treppe); }
      const st = g.waende.filter(w => w.st);   // 0.99.56 Stützen: Sichtbeton, unten gelb-schwarzer Anfahrschutz (im EG) statt Wandputz
      if (st.length) { const yb = o ? plan.yf + plan.ebH : plan.yf, beton = [], gelb = [], schwarz = [];
        for (const w of st) { const b2 = w.d / 2; beton.push({ a: w.a, b: w.b, y0: yb, y1: yb + w.h, b2 });
          if (!o) for (let i = 0, y = 0; y < 1.5; i++, y += 0.25) (i % 2 ? schwarz : gelb).push({ a: w.a.map((v, j) => v + (v - w.b[j]) * 0.022), b: w.b.map((v, j) => v + (v - w.a[j]) * 0.022), y0: yb + y, y1: yb + y + 0.25, b2: b2 + 0.01 }); }
        add('st' + o, quaderGeometrie(beton, [0.6, 0.6, 0.58]), this.mat.treppe); if (gelb.length) { add('stG', quaderGeometrie(gelb, [0.9, 0.68, 0.08]), this.mat.treppe); add('stS', quaderGeometrie(schwarz, [0.06, 0.06, 0.06]), this.mat.treppe); } }
      bilder.push(...bilderOhneLoecher(wandBilder(plan, g), g));
      yield;
      if (ohneBoden) return;   // 0.99.47 Galerie der Großhalle: Boden eigens (mit Lichthof)
      if (plan.rohbau || plan.hangar) { add('estrich' + o, flaechenGeometrie(g, true, () => true, o ? loch : null, i => f[i].fliese), this.mat.putz); return; }   // 13.12. Rohbau: Estrich
      add('holz' + o, flaechenGeometrie(g, true, t => BODEN_ART[t] === 'holz', o ? loch : null, i => f[i].holz), this.mat.holz); add('fliese' + o, flaechenGeometrie(g, true, t => BODEN_ART[t] !== 'holz', o ? loch : null, i => f[i].fliese), this.mat[plan.halle ? 'fliese' : stil.fliese]);
    };
    yield* geschoss.call(this, plan, '');
    yield;
    // Geschossdecke EG: geschlossene Platte (Dicke 0,2 m: Unterseite = Decke des EG bei 2,6 m, Oberseite knapp unter dem OG-Boden); ohne OG nur die Unterseite
    this.hakenAn = null;
    if (plan.gross) this.grosshalle(plan, add, deckenTon, L);   // 0.99.47 hohe Decke, Galerie mit Lichthof, Büro, Kran
    else if (plan.kirche) kircheBauen(this, plan, add);
    else if (plan.hangarHalle) hangarBauen(this, plan, add);   // 21.12. Hangar in Königsdorf: echtes Satteldach mit Stahlrahmen (client/hangar.mjs)
    else add('decke', plattenGeometrie(plan.ring, plan.yf + RAUM_HOEHE, plan.og ? plan.yf + GESCHOSS_H - 0.01 : null, loch, hallePlan(plan) ? 'beide' : 'unten', deckenTon), this.mat.decke);   // 0.99.152 Lagerhalle: auch von oben (durch das 3,6 m hohe Kanonenloch sieht man über die Decke)
    if (plan.fahrzeuge?.length) this.werkstattFahrzeuge(plan, gr, this.hakenAn);   // 0.99.49 Fahrzeuge in den Werkstattboxen (lädt nach); 0.99.55: stand zwischen if (gross) und else → Lagerhallen bekamen eine Zimmerdecke auf 2,6 m
    if (plan.og && !plan.gross) add('plattenO', plattenGeometrie(plan.ring, plan.yf + RAUM_HOEHE, plan.yf + GESCHOSS_H - 0.01, loch, 'oben', [L.boden, L.boden * 0.95, L.boden * 0.88]), plan.rohbau ? this.mat.putz : this.mat.holz);   // Oberseite = Boden unter den Raumböden (schließt alle Lücken unter den Wänden)
    yield;
    if (plan.og) {   // Obergeschoss (M4b): Wände, Böden (mit Treppenöffnung), Decke, dazu die Treppe
      yield* geschoss.call(this, plan.og, 'O', !!plan.gross);
      yield;
      if (!plan.gross) add('deckeO', plattenGeometrie(plan.ring, plan.yf + GESCHOSS_H + RAUM_HOEHE, null, plan.block ? schachtLoch(plan) : null, 'beide', deckenTon), this.mat.decke);   // Decke unter dem Dach (von innen sichtbar)
      if (T) add('treppe', treppeGeometrie(T, plan.yf, plan.block ? [0.42, 0.42, 0.4] : plan.rohbau ? [0.55, 0.55, 0.53] : [L.boden, L.boden * 0.95, L.boden * 0.9]), plan.block ? this.mat.thGlatt : plan.rohbau ? this.mat.putz : this.mat.treppe);   // 13.12. Rohbau: Betontreppe
    }
    if (plan.block) for (const [name, geo, m] of treppenhausTeile(plan)) add(name, geo, this.mat[m]);   // 25.12. zweite Treppe, Podest, Schacht, Briefkästen, Aufzug
    yield;
    { const sg = plan.dt ? schraegenGeometrie(plan, plan.yf + (plan.og ? GESCHOSS_H : 0) + RAUM_HOEHE, deckenTon) : null; if (sg) netz('schraege', sg, this.mat.decke, false).visible = this.drin !== k; }   // Dachschräge: nur von draußen (durchs Fenster) zu sehen
    add('weiss', weiss.geo(), this.mat.weiss);
    if (bilder.length) add('bilder', gemaeldeGeometrie(bilder, L.wand), this.mat.bilder);
    const offen = lochOeffnungen(this.innen.haeuser[k]), oben = breschen(this.innen.haeuser[k]), bretter = [...fensterBretter(plan).filter(b => !inOeffnung(offen, b.x, b.z)), ...(plan.og ? fensterBretter(plan, plan.og).filter(b => !inOeffnung(oben, b.x, b.z)) : [])];
    yield;
    if (!SPAREN && hatAusbau(plan)) add('ausbau', ausbauGeometrie(plan), this.mat.ausbau);   // 17.12. Fußleisten, Zargen, Heizkörper, Vorhänge
    if (bretter.length) add('bretter', bretterGeometrie(bretter), this.mat.treppe);
    add('spur', spurGeometrie([...spuren(plan), ...(plan.og ? spuren(plan, plan.og) : [])]), this.mat.spur);
    for (const m of [meshes.spur, meshes.spur_dach]) if (m) { m.renderOrder = 1; m.userData.innen = true; }
    const h = this.innen.haeuser[k];
    this.grasLoecher.set(k, h.loecher.length ? lochOeffnungen(h).filter(o => o.aus) : []);   // 20.12. Ultra-Halme vor dem Loch lichten (lochGras)
    if (hatLoch(h)) { const r = lochrandGeometrie(plan, [...offen, ...oben], (x, z) => this.gelaende ? this.gelaende.hoeheAn(x, z, 0) : plan.yf); add('ziegel', r.ziegel, this.mat.ziegel, true); if (r.schutt) add('schutt', r.schutt, this.mat.schutt); }
    if (meshes.deckeKappe) meshes.deckeKappe.visible = this.drin !== k;
    this.scene.add(gr); g = { gr, meshes, k, plan, ueber, tor: plan.tor ? this.rolltor(plan, gr) : null }; this.gebaut.set(k, g); return g;
  }

  moebelNeu() { this.liste = this.moebel.liste = this.innen.moebelListe(); this.moebelWahl(true); }   // 23.12. Möbel haben sich verschoben (Couch eines Bewohners)
  // Haus k hat ein neues Wandloch (gemeinsam/wandloch.mjs lochSetzen ist schon gelaufen): Geometrie neu bauen (alte freigeben), Möbel, Aussparung der Außenhaut
  lochNeu(k) {
    if (this.baustelle?.k === k) this.baustelle = null;   // angefangener Vorausbau ist veraltet
    const g = this.gebaut.get(k); if (g) { g.gr.traverse(o => o.geometry?.dispose()); this.scene.remove(g.gr); this.gebaut.delete(k); }
    if (this.nahe.has(k) || this.drin === k) this.haus(k);
    this.moebelNeu();
    this.lochUniforms();
  }
  // Aussparungen der Außenhaut: die MAX_LOCH nächsten Löcher der Häuser, deren Innenräume gezeichnet werden (sonst sähe man durch das Haus hindurch)
  lochUniforms(v = this.letzte) {
    const l = [];
    for (const k of this.nahe) { const h = this.innen.haeuser[k]; if (hatLoch(h)) for (const o of [...lochOeffnungen(h), ...breschen(h)]) if (o.aus) l.push({ o, yf: h.plan.yf + (o.eb ? ogHoehe(h.plan) : 0), d: Math.hypot(o.x - v.x, o.z - v.z) }); }
    l.sort((a, b) => a.d - b.d); const n = Math.min(MAX_LOCH, l.length);
    for (let i = 0; i < n; i++) { const { o, yf } = l[i]; lochU.uLochA.value[i].set(o.x, o.z, o.ux, o.uz); lochU.uLochB.value[i].set((o.u1 - o.u0) / 2, yf + (o.unten ?? -0.03), yf + (o.h ?? LOCH_HOEHE), o.unten ? Math.max(0.05, RAUM_HOEHE + 0.12 - o.h) : 0); }
    lochU.uLochN.value = n;
  }

  // v = { x, z }: Spieler; dt in s
  aktualisieren(dt, v, augeY = null) {   // augeY: Augenhöhe der Kamera in Ego-Sicht (null: Third-Person)
    this.t -= dt;
    if (this.baustelle) { const b = this.baustelle; let r = null; try { r = b.it.next(); } catch (e) { this.baustelle = null; console.error('[Innenraum]', b.k, e); }   /* ein Fehler in einem Haus darf nicht das ganze Bild anhalten */ if (r?.done) { this.baustelle = null; r.value.gr.visible = this.raumSichtbar(b.k); } }   // ein Bauschritt je Bild
    else if (this.vorab?.length) { const k = this.vorab.shift(); if (!this.gebaut.has(k)) this.baustelle = { k, it: this.hausSchritte(k) }; }
    if (this.t <= 0 || Math.hypot(v.x - this.letzte.x, v.z - this.letzte.z) > 8) { this.t = 0.5; this.letzte = { x: v.x, z: v.z }; this.nahSetzen(v); }
    const drin = v.dach ? -1 : this.innen.hausAn(v.x, v.z), eb = drin >= 0 ? (v.ebene ?? 0) : 0, nachts = (this.nacht?.faktor ?? 0) > 0.4;
    const neuWahl = nachts !== this.nachts || (this.nacht?.ausStand ?? 0) !== (this.ausAlt ?? 0); this.nachts = nachts; this.ausAlt = this.nacht?.ausStand ?? 0;   // 13.12. ausStand: ein Zimmer wurde zerschossen (Licht aus)
    const hangN = drin >= 0 ? this.nacht?.haus?.verhaengt?.size ?? 0 : -1, hangNeu = drin >= 0 && hangN !== this.hangAlt; this.hangAlt = hangN;   // Zeitung oder Bretter gefallen: es wird heller
    if (drin !== this.drin || eb !== this.eb || neuWahl || hangNeu || this.kappe !== this.kappeAlt) {
      this.drin = drin; this.eb = eb; this.kappeAlt = this.kappe; this.kircheAussen?.schnitt(drin >= 0 && !!this.innen.haeuser[drin].plan.kirche);   // Loggia der Kirche mit wegschneiden
      // 0.99.48 draußen neben einer Halle, die innen höher ist als außen: ihre Innenwände an der Oberkante der Außenhaut kappen
      if (drin >= 0) schnittSetzen(this.innen.haeuser[drin].plan, eb); else schnittSetzen(this.kappe >= 0 ? this.innen.haeuser[this.kappe].plan : null, 0, true);
      this.hoheSicht(); if (this.moebel.drin !== drin) { const dt = q => q >= 0 && !!this.innen.haeuser[q].plan.dt, neu = dt(drin) || dt(this.moebel.drin); this.moebel.drin = drin; if (neu) this.moebelWahl(true); }   // 23.12. Möbel über dem niedrigen Dach
      if (drin >= 0) { this.nahe.add(drin); this.haus(drin); }
      // Decken bleiben immer sichtbar: Backface-Culling blendet sie von oben (Kamera über dem Haus) aus, der Schnitt-Shader entfernt im EG die Plattenoberseite
      this.fensterLichter(drin, eb, v);
    } else if (drin >= 0 && (this.innen.haeuser[drin].plan.rohbau || this.innen.haeuser[drin].plan.hangarHalle) && Math.hypot(v.x - this.lichtAn.x, v.z - this.lichtAn.z) > 3) this.fensterLichter(drin, eb, v);   // 13.12. Rohbau: große Geschosse – die Lichter wandern mit
    this.moebelWahl();
    if (drin >= 0) { const h = this.innen.haeuser[drin]; schnittNachfuehren(h.plan, eb, augeY, h.plan.block ? (augeY != null ? SCHACHT_H + 0.3 : null) ?? (eb === 1 && v ? this.innen.hochImHaus(h, v.x, v.z) ?? 0 : 0) : 0); }   // Ego: Schnitt nie unter dem Auge (Treppe)
    this.dunkel += ((drin >= 0 ? (this.innen.haeuser[drin].plan.oberlicht || this.innen.haeuser[drin].plan.hangarHalle ? 0.45 : 1 + VERHAENGT_DUNKEL * (this.verhaengtF ?? 0)) : 0) - this.dunkel) * Math.min(1, dt * 3);   // 0.99.48 Lichtbänder: Hallen bleiben heller
    this.szene.innenDunkel?.(this.dunkel); { const f = Math.min(1, this.dunkel), [a, b] = INNEN_VON_AUSSEN; innenLichtU.value.set(a / (1 - (1 - a) * f), b / (1 - (1 - b) * f), FEUER_INNEN / (1 - 0.8 * f)); this.feuerF = 1 - 0.8 * f; }   // innen immer gleich hell, egal von wo man hineinsieht
    this.lichterAktualisieren(dt); lichtplattenHell(this.mat.lichtplatte, this.nacht?.faktor ?? 0);
    this.tuerAnimieren(dt, v);
    this.zugaenge.aktualisieren(dt, this.nacht?.faktor ?? 0);
  }
  // Tageslicht durch die Fenster; mit der Dunkelheit (client/nachtlicht.mjs) schwaches Mondlicht bzw. warmes Lampenlicht in beleuchteten Wohnungen – dieselben vier Lichter
  lichterAktualisieren(dt) {
    const n = this.nacht?.faktor ?? 0, t = performance.now() / 1000; this.mat.thGlas.emissiveIntensity = 0.03 + 0.75 * (1 - n) * Math.max(0.1, this.szene.tagHell ?? 1);
    for (const l of this.lichter) {
      if (l.userData.ziel === undefined) continue;
      if (l.userData.strahler) { l.color.setRGB(1, 0.93, 0.82, THREE.SRGBColorSpace); l.intensity += (l.userData.ziel - l.intensity) * Math.min(1, dt * 4); continue; }   // 21.12. Hallenstrahler im Hangar: immer an
      const z = l.userData.nacht, an = z && !z.ritzen, nachts = an ? ZIMMER_STAERKE * z.stark * flackern(t % 1000, z.phase) : MOND_STAERKE;
      l.color.copy(TAGLICHT); if (n > 0) l.color.lerp(an ? _lf.setRGB(...z.rgb, THREE.SRGBColorSpace) : MONDLICHT, n);
      const soll = (l.userData.ziel * (1 - n) * Math.max(0.08, this.szene.tagHell ?? 1) + nachts * n) * Math.min(1, this.dunkel);   // 24.12. bei Wolken, Regen und in der Dämmerung fällt auch weniger Licht herein (blieb vorher bei klarem Mittag)
      l.intensity += (soll - l.intensity) * Math.min(1, dt * (an && z.phase ? 30 : 4));
    }
    this.lichter.forEach((l, i) => { const m = this.leuchten[i], an = l.userData.decke && l.intensity > 0.3; m.visible = an; if (an) m.material.color.copy(l.color).multiplyScalar(Math.min(6, 1 + 4 * l.intensity / ZIMMER_STAERKE)); });
  }
  nahSetzen(v) {
    const neu = new Set(), bald = [];
    this.innen.haeuser.forEach((h, k) => { const dx = Math.max(h.bbox[0] - v.x, 0, v.x - h.bbox[2]), dz = Math.max(h.bbox[1] - v.z, 0, v.z - h.bbox[3]), d = Math.hypot(dx, dz); if (d < NAH) neu.add(k); else if (d < NAH + VORAUS && !this.gebaut.has(k)) bald.push([d, k]); });
    this.vorab = bald.sort((a, b) => a[0] - b[0]).map(b => b[1]);   // nächste zuerst
    if (this.drin >= 0) neu.add(this.drin);
    for (const k of neu) this.haus(k);
    this.zugaenge.nah(neu);
    // 0.99.49 Rolltore naher Hallen: Außenhaut dort aussparen (an die Zugänge des Safehouse angehängt)
    for (const k of neu) { const t = this.innen.haeuser[k].plan.tor, n = oeffU.uOeffN.value; if (!t || n >= MAX_OEFF) continue; const yf = this.innen.haeuser[k].plan.yf;
      oeffU.uOeffA.value[n].set(t.x, t.z, -t.nz, t.nx); oeffU.uOeffB.value[n].set(t.b / 2 + 0.05, yf - 0.03, yf + t.h + 0.02, 0); oeffU.uOeffN.value = n + 1; }
    for (const [k, g] of this.gebaut) {
      g.gr.visible = neu.has(k) && this.sichtbarHoch(k) && this.einsehbar(k);
      if (!neu.has(k)) { const h = this.innen.haeuser[k], d = Math.max(Math.max(h.bbox[0] - v.x, 0, v.x - h.bbox[2]), Math.max(h.bbox[1] - v.z, 0, v.z - h.bbox[3])); if (d > NAH + 40) { g.gr.traverse(o => o.geometry?.dispose()); this.scene.remove(g.gr); this.gebaut.delete(k); } }   // weit weg: Geometrie freigeben (wird bei Bedarf neu gebaut)
    }
    for (const [k, g] of this.gebaut) if (g.meshes.spur || g.meshes.bilder) {
      const b = this.innen.haeuser[k].bbox, nah = Math.hypot(Math.max(b[0] - v.x, 0, v.x - b[2]), Math.max(b[1] - v.z, 0, v.z - b[3])) < SPUR_NAH;
      if (g.meshes.spur) g.meshes.spur.visible = nah; if (g.meshes.bilder) g.meshes.bilder.visible = nah;
    }
    let gleich = neu.size === this.nahe.size; if (gleich) for (const k of neu) if (!this.nahe.has(k)) { gleich = false; break; }
    this.nahe = neu; if (!gleich) this.moebelAlt = null;   // die Wahl unten (moebelWahl) schreibt neu
    if (lochU.uLochN.value || !gleich) this.lochUniforms(v);
    // 0.99.0 Blick von außen: Häuser in Reichweite zeigen ihr echtes Inneres hinter durchsichtigem Glas (die Räume werden im Umkreis NAH ohnehin gezeichnet, Dach und
    // Obergeschoss sind nur aufgeschnitten, wenn man selbst im Haus steht), alle anderen das Schein-Zimmer im Glas-Shader
    if (this.nacht?.durchsicht) { this.durch = durchsichtigeHaeuser([...neu].map(k => this.innen.haeuser[k]), v.x, v.z, this.nacht.fensterStufe ?? 2, this.durch); this.nacht.durchsicht(this.durch); }
    this.stat = { haeuser: neu.size }; for (const k of neu) { const g = this.gebaut.get(k); if (g) g.gr.visible = this.raumSichtbar(k); }   // `durch` steht erst jetzt fest
    // 0.99.48 nächste nahe Halle, die innen höher ist als außen (für den Schnitt von draußen)
    let best = 1e9; this.kappe = -1;
    for (const k of neu) { const h = this.innen.haeuser[k]; if (!innenHoeher(h.plan)) continue; const b = h.bbox, d = Math.hypot(Math.max(b[0] - v.x, 0, v.x - b[2]), Math.max(b[1] - v.z, 0, v.z - b[3])); if (d < best) { best = d; this.kappe = k; } }
  }
  // 24.12. Bildrate: Jenseits des durchsichtigen Glases (30 m) zeigen die Fenster ein Schein-Zimmer – Räume und Möbel dahinter wurden trotzdem bis 60 m gezeichnet (2,3 Mio. Dreiecke).
  // Einsehbar ist ein Haus, wenn man darin steht, sein Glas durchsichtig ist oder etwas offen steht: Wandloch, zerschossene Scheibe, offene oder kaputte Tür, Rolltor, Halle, Rohbau.
  einsehbar(k) {
    const h = this.innen.haeuser[k], p = h.plan, n = this.nacht; if (k === this.drin || !n?.durchsicht || !n.fensterStufe || !this.durch || this.durch.has(h.nr) || hatLoch(h) || p.rohbau || p.halle || p.hangarHalle || p.tor || p.kirche || innenHoeher(p)) return true;
    if (this.innen.tuerZustand(h.haustuer?.id) >= 1 || h.zugaenge?.length) return true;
    const kaputt = n.haus?.kaputt; if (kaputt) for (const i of n.echteVonHaus?.get(h.nr) ?? []) if (kaputt[i] >= GLAS_WEG) return true;
    return false;
  }
  raumSichtbar(k) { return this.nahe.has(k) && this.sichtbarHoch(k) && this.einsehbar(k); }
  // Möbel nur in einsehbaren Häusern, die grob in Blickrichtung liegen (20° Reserve); im Obergeschoss von unten gesehen nur, was über die Brüstung reicht. Neu geschrieben wird nur bei Änderung
  moebelWahl(zwang = false) {
    const c = this.szene?.kamera; let d = null; if (c) { c.getWorldDirection(d = _blick); if (Math.abs(d.y) > 0.75) d = null; }
    const halb = c ? Math.atan(Math.tan(c.fov * Math.PI / 360) * c.aspect) + 0.35 : 0, voll = new Set(), hoch = new Set(); let key = '';
    for (const k of [...this.nahe].sort((a, b) => a - b)) {
      if (!this.einsehbar(k)) continue; const h = this.innen.haeuser[k], b = h.bbox;
      if (k !== this.drin && d) {
        const mx = (b[0] + b[2]) / 2 - c.position.x, mz = (b[1] + b[3]) / 2 - c.position.z, r = Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 + 1, l = Math.hypot(mx, mz);
        if (l > r + 4) { const w = Math.acos(Math.max(-1, Math.min(1, (mx * d.x + mz * d.z) / (l * (Math.hypot(d.x, d.z) || 1))))); if (w > halb + Math.asin(r / l)) continue; }
      }
      const og = k !== this.drin && c && h.plan.og && !hatLoch(h) && c.position.y < h.plan.yf + (h.plan.ebH ?? GESCHOSS_H) + 0.6; voll.add(k); if (og) hoch.add(k); key += k + (og ? 'h' : '') + ',';
    }
    if (!zwang && key === this.moebelAlt) return; this.moebelAlt = key; this.moebel.setzen(voll, hoch);
  }
  // Hohe Hallen (innen höher als außen) zeigen ihr Inneres nur, wenn man drin ist oder (draußen) ihre Wände gekappt werden – sonst ragten sie aus dem Dach
  sichtbarHoch(k) { const p = this.innen.haeuser[k].plan; return !innenHoeher(p) || k === this.drin || (this.drin < 0 && k === this.kappe); }
  hoheSicht() { for (const [k, g] of this.gebaut) { for (const m of g.ueber) m.visible = this.drin === k; if (g.meshes.schraege) g.meshes.schraege.visible = this.drin !== k; if (g.meshes.deckeKappe) g.meshes.deckeKappe.visible = this.drin !== k; if (innenHoeher(g.plan) && this.nahe.has(k)) g.gr.visible = this.raumSichtbar(k); } }   // 0.99.152 Kappendecke nur von draußen
  fensterLichter(drin, eb = 0, v = null) {
    this.lichtAn = { x: v?.x ?? 0, z: v?.z ?? 0 }; this.verhaengtF = 0;
    for (const l of this.lichter) { l.userData.ziel = undefined; l.userData.decke = l.userData.strahler = false; l.intensity = 0; l.distance = 7.5; }
    if (drin < 0) return;
    const pl = this.innen.haeuser[drin].plan, p = eb === 1 && pl.og ? pl.og : pl;
    if (pl.hangarHalle) {   // 21.12. die nächsten Hallenstrahler leuchten wirklich (Lichter wandern mit wie im Rohbau)
      const o = v ?? { x: p.eingang[0], z: p.eingang[1] }; (this.lampenListe ??= hangarLampen(pl)).slice().sort((a, b) => Math.hypot(a[0] - o.x, a[2] - o.z) - Math.hypot(b[0] - o.x, b[2] - o.z)).slice(0, this.lichter.length)
        .forEach((q, i) => { const l = this.lichter[i]; l.position.set(q[0], q[1] - 1.7, q[2]); l.distance = 32; l.userData.strahler = true; l.userData.ziel = l.intensity = 9; });
      return;
    }
    const fen = p.fenster.map(f => { const wo = [this.innen.haeuser[drin].nr, f.x - f.nx * 0.45, p.yf + f.y0, f.z - f.nz * 0.45], z = this.nacht?.zimmer(...wo) ?? null, hang = this.nacht?.haus?.verhaengt?.get(this.nacht.fensterNr(...wo));
      return { f, z, tag: hang ? (hang.papier ? TAG_PAPIER : TAG_BRETTER) : 1, d: pl.rohbau && v ? Math.hypot(f.x - v.x, f.z - v.z) : Math.hypot(f.x - p.eingang[0], f.z - p.eingang[1]) }; })   // Rohbau: die Fenster beim Spieler
      .sort((a, b) => (this.nachts ? !!b.z - !!a.z : b.tag - a.tag) || a.d - b.d);   // nachts zuerst die beleuchteten Fenster
    // 24.12. Gregor: „einige Häuser sind innen zu hell“ – hinter Zeitungen und Brettern kam volles Tageslicht herein. Jetzt je Fenster `tag`, und der ganze Raum wird um so dunkler, je mehr
    // Fenster verhängt sind (verhaengtF: 0 keins … 1 alle)
    this.verhaengtF = fen.length ? 1 - fen.reduce((s, e) => s + e.tag, 0) / fen.length : 0;
    // Lichter auf verschiedene Fenster verteilen (weit auseinander): die nächsten vier mit Mindestabstand 2,5 m
    // Paket 3: Das Licht sitzt nicht mehr im Fenster (Rahmen und Scheibe glühten, man sah nicht hinaus): tags und bei Mondlicht 1,6 m im Raum unter der Decke,
    // in beleuchteten Zimmern nachts an der Stehlampe des Zimmers oder an der Deckenleuchte in der Zimmermitte (je Zimmer nur ein Licht)
    const raumVon = (x, z) => p.raeume?.findIndex(r => r.polys.some(q => imPolygon(q, x, z))) ?? -1, gew = [];
    for (const e of fen) {
      if (gew.length >= this.lichter.length) break;
      const { f, z } = e, ri = raumVon(f.x, f.z), raum = p.raeume?.[ri], lampe = this.nachts && z && !z.ritzen && raum;
      let pos, decke = false;
      if (lampe) {
        const st = p.moebel?.find(m => m.art === 'stehlampe' && raumVon(m.x, m.z) === ri);
        if (st) pos = [st.x, p.yf + 1.45, st.z]; else { pos = [raum.x, p.yf + (p.kirche ? 3.4 : p.raumH ?? RAUM_HOEHE) - 0.4, raum.z]; decke = true; }
      } else {
        const tief = [1.6, 0.9, 0.5].find(t => ri < 0 || raumVon(f.x + f.nx * t, f.z + f.nz * t) === ri) ?? 0.5;
        pos = [f.x + f.nx * tief, p.yf + Math.min(RAUM_HOEHE - 0.3, f.y1 + 0.1), f.z + f.nz * tief];
      }
      if (gew.some(g => Math.hypot(g.pos[0] - pos[0], g.pos[2] - pos[2]) < 2.5)) continue;
      // 11.12. Gregor: „Licht in den Räumen teilweise viel zu hell“ – in kleinen Zimmern und Fluren stand das Fensterlicht dicht an der weißen Wand: je näher die nächste Wand des Raums, desto schwächer
      const wand = raum ? wandAbstand(raum.polys, pos[0], pos[2]) : 1.5;
      gew.push({ ...e, pos, decke, wand });
    }
    gew.forEach(({ z, pos, decke, wand, tag }, i) => {
      const l = this.lichter[i]; l.position.set(...pos); l.userData.ziel = (pl.zugaenge ? TAG_FENSTER * 0.75 : TAG_FENSTER) * Math.max(0.25, Math.min(1, (wand / 1.5) ** 1.3)) * tag; l.userData.nacht = z; l.userData.decke = decke;
      if (decke) this.leuchten[i].position.set(pos[0], p.yf + (p.kirche ? 3.4 : p.raumH ?? RAUM_HOEHE) - 0.02, pos[2]);   // Schirm hängt an der Decke, das Licht knapp darunter
    });
  }
  tuerAnimieren(dt, v) {
    if (this.tuerWarte.length) { if (this.tuerWarteN === this.tuerWarte.length) { this.tuerNeu(this.tuerWarte.splice(0)); this.tuerWarteN = 0; } else this.tuerWarteN = this.tuerWarte.length; }   // keine neuen Häuser mehr im letzten Bild
    for (const g of this.gebaut.values()) if (g.tor) {   // 0.99.49 Rolltore: hoch in 2,5 s, zerstört = weg
      const z = this.innen.tuerZustand(g.tor.id), ziel = z >= 1 ? 1 : 0; g.tor.auf += Math.sign(ziel - g.tor.auf) * Math.min(Math.abs(ziel - g.tor.auf), dt / 2.5);
      g.tor.panzer.visible = z !== 2; g.tor.panzer.scale.y = 1 - 0.93 * g.tor.auf;
    }
    this.tuerDh.forEach((h, i) => {
      const d = h.haustuer; if (Math.abs(d.x - v.x) > 140 || Math.abs(d.z - v.z) > 140) return;
      const z = this.innen.tuerZustand(d.id), ziel = z >= 1 ? TUER_OFFEN : 0, w = this.tuerWinkel[i];
      if ((z === 2) !== this.tuerWinkelKaputt?.[i]) { (this.tuerWinkelKaputt ??= [])[i] = z === 2; this.tuerSetzen(i, w); }
      if (Math.abs(w - ziel) > 1e-3) { this.tuerWinkel[i] = w + Math.sign(ziel - w) * Math.min(Math.abs(ziel - w), TUER_TEMPO * dt); this.tuerSetzen(i, this.tuerWinkel[i]); }
    });
  }
  statistik() { return { drin: this.drin, nahe: this.nahe.size, gebaut: this.gebaut.size }; }
}
export { RAUM_HOEHE };
