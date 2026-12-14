// Fahrende Fahrzeuge zeichnen (0.16.0): geparkte Fahrzeuge bleiben Instanzen (client/weltobjekte.mjs); sobald eines benutzt wird (Zustand `fahrzeuge` des Servers),
// bekommt es ein eigenes Objekt (Klon des Modells, Geometrie geteilt) und seine Instanz wird ausgeblendet. Lage auf dem Gelände (Höhe, Neigung, Schräglage, geglättet),
// Turm und Rohr (Knoten `turm`/`rohr` aus tools/fahrzeuge_bauen.mjs), Wrack (plattgewalzt: zerknautscht mit geborstenen Scheiben, schrägen Rädern und Trümmern, client/plattwrack.mjs; von der Kanone getroffen: ausgebranntes Modell, E11), Blaulicht (Polizei, Feuerwehr, Rettungswagen).
// E7: Räder (Knoten `rad_v…`/`rad_h…`, Drehpunkt = Radmitte) rollen nach dem Tempo, die vorderen lenken ein; Ketten (`kette_l`/`kette_r`): die Textur läuft nach dem Tempo,
// je Seite getrennt (Drehen auf der Stelle: gegenläufig), die Laufrollen (`rolle_…`, E13) drehen sich passend dazu (client/laufrollen.mjs). Alles aus den Netzdaten (v, lenk, Änderung von w) – gilt für eigene und fremde Fahrzeuge gleich.
import * as THREE from 'three';
import { flecktarnAnlegen, flecktarnWeg } from './flecktarn.mjs';
import { SPAREN } from './sparen.mjs';

// 0.99.146 Fernmodell (<art>_lod.glb, tools/fahrzeuge_lod.mjs) für fahrende Fahrzeuge ab dieser Entfernung zur Kamera; zurück aufs volle Modell erst etwas näher (kein Flackern)
export const FERN_AB = SPAREN ? 35 : 60, FERN_ZURUECK = 0.85;
import { instanzAus, modellLage } from './weltobjekte.mjs';
import { lageAufGelaende, winkelDiff, FAHRWERK } from '../gemeinsam/fahren.mjs';
import { FAHRZEUGE, FAHRKLASSE, BLAULICHT, WEICH, turmFliegt, wrackNr, weltZuLokal } from '../gemeinsam/fahrzeuge.mjs';
import { WALZ_DAUER } from '../gemeinsam/walzen.mjs';
import { PlattWrack, Truemmer, vorwaermen } from './plattwrack.mjs';
import { FZ_PLATT, FZ_BLAULICHT, FZ_BRAND } from './fahrnetz.mjs';
import { laufrollenBauen, laufrollenDrehen } from './laufrollen.mjs';
import { ScheibenRisse, rissStufe } from './scheibenrisse.mjs';

const KARTEN = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'];
// Kette: eigenes Material mit eigenen Textur-Objekten (Bilddaten geteilt), damit nur diese Kette läuft. Liefert die Texturen, deren Versatz verschoben wird.
function kettenMaterial(knoten) {
  const texte = [], kopien = new Map();
  knoten.traverse(m => {
    if (!m.isMesh) return;
    m.material = m.material.clone();
    for (const n of KARTEN) { const t = m.material[n]; if (!t) continue; let k = kopien.get(t); if (!k) { k = t.clone(); k.wrapS = k.wrapT = THREE.RepeatWrapping; k.needsUpdate = true; kopien.set(t, k); texte.push(k); } m.material[n] = k; }
  });
  return texte;
}
const FRISCH_MS = 3000;   // so lange nach der Meldung „plattgewalzt“ wird das Zerdrücken gezeigt (sonst sofort das Ergebnis)
const RUCK_S = 0.18, RUCK_WINKEL = 0.014;   // Schlag gegen eine Scheibe: das Fahrzeug wackelt kurz
// 0.96.0 Brandfleck unter ausgebrannten Wracks: schwarzbrauner, ausgefranster Fleck auf dem Boden (~1,5 × Fahrzeuggröße), eine Canvas-Textur für alle, ein flaches Netz je Wrack
let russMat = null; const russGeo = new Map();
function russFleck(art) {
  if (!russMat) {
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); let z = 31; const r = () => (z = (z * 16807) % 2147483647) / 2147483647;
    const fleck = (x, y, rad, farbe, a) => { const v = g.createRadialGradient(x, y, 0, x, y, rad); v.addColorStop(0, `rgba(${farbe},${a})`); v.addColorStop(1, `rgba(${farbe},0)`); g.fillStyle = v; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); };
    fleck(128, 128, 118, '26,19,12', 0.9); fleck(128, 128, 90, '9,7,5', 0.95);
    for (let i = 0; i < 70; i++) { const w = r() * 7, d = 30 + r() * 80; fleck(128 + Math.cos(w) * d, 128 + Math.sin(w) * d, 8 + r() * 22, r() < 0.3 ? '58,42,28' : '8,6,5', 0.5); }
    const m = document.createElement('canvas'); m.width = m.height = 256; const mg = m.getContext('2d'), N = 80, ph = [r() * 7, r() * 7, r() * 7]; mg.beginPath();   // ausgefranster Rand
    for (let i = 0; i <= N; i++) { const w = i / N * 6.2832, d = 100 + 12 * Math.sin(w * 3 + ph[0]) + 8 * Math.sin(w * 8 + ph[1]) + 12 * (r() - 0.5) * (1 + Math.sin(w * 13 + ph[2])); i ? mg.lineTo(128 + Math.cos(w) * d, 128 + Math.sin(w) * d) : mg.moveTo(128 + Math.cos(w) * d, 128 + Math.sin(w) * d); }
    mg.closePath(); mg.filter = 'blur(6px)'; mg.fillStyle = '#fff'; mg.fill(); g.globalCompositeOperation = 'destination-in'; g.drawImage(m, 0, 0);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    russMat = new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  }
  let geo = russGeo.get(art); if (!geo) { const F = FAHRZEUGE[art]; geo = new THREE.PlaneGeometry(F.b * 2.0 + 1.2, (F.kl ?? F.l) * 2.0 + 1.2).rotateX(-Math.PI / 2); russGeo.set(art, geo); }
  const n = new THREE.Mesh(geo, russMat); n.position.set(0, 0.07, FAHRZEUGE[art].kv ?? 0); n.renderOrder = 1; n.name = 'russ'; return n;
}
const platt0 = f => !!(f.flags & FZ_PLATT);
// 0.85.0 ein Panzer über einer Wanne ohne Turm: so weit vorn/hinten (Anteil der halben Länge) wird nachgesehen, ob er auf ihr steht
const UEBER_PUNKTE = [0.55, 0, -0.55], UEBER_OPT = { ohne: -1, panzer: false, nurWeich: true, baeumeFrei: false, flach: true };
// 0.96.0 Brandtextur für alle ausgebrannten Wracks: einmal gezeichnet (Canvas), fleckig aus Ruß, Asche, Rost und verbranntem Lack
let BRAND_TEX = null;
export function brandTextur() {
  if (BRAND_TEX) return BRAND_TEX;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.fillStyle = '#8c8984'; g.fillRect(0, 0, N, N);   // aschgrau bis silbergrau verbrannter Lack
  // [Farbe, Anzahl, Radius min, Radius max, Deckkraft min, max]: groß und weich (Ruß, Aschefelder), mittel, fein; Rost nur selten und klein
  const lagen = [['20,18,17', 70, 40, 110, 0.15, 0.4], ['170,168,164', 70, 30, 90, 0.12, 0.3], ['40,36,34', 120, 14, 40, 0.15, 0.4], ['205,203,198', 90, 10, 30, 0.1, 0.28], ['12,12,12', 200, 4, 14, 0.2, 0.5], ['120,72,40', 28, 5, 18, 0.2, 0.45], ['150,95,55', 12, 3, 8, 0.2, 0.4]];
  let z = 4242; const r = () => (z = (z * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (const [f, n, r0, r1, a0, a1] of lagen) for (let i = 0; i < n; i++) {
    const x = r() * N, y = r() * N, R = r0 + r() * (r1 - r0), a = a0 + r() * (a1 - a0);
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {   // nahtlos
      if (x + dx + R < 0 || x + dx - R > N || y + dy + R < 0 || y + dy - R > N) continue;
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, R); gr.addColorStop(0, `rgba(${f},${a.toFixed(2)})`); gr.addColorStop(1, `rgba(${f},0)`);
      g.fillStyle = gr; g.fillRect(x + dx - R, y + dy - R, R * 2, R * 2);
    }
  }
  for (let i = 0; i < 3000; i++) { g.fillStyle = r() < 0.55 ? 'rgba(0,0,0,0.14)' : 'rgba(210,205,198,0.12)'; g.fillRect(r() * N, r() * N, 1 + r() * 3, 1 + r() * 3); }
  BRAND_TEX = new THREE.CanvasTexture(c); BRAND_TEX.wrapS = BRAND_TEX.wrapT = THREE.RepeatWrapping; BRAND_TEX.colorSpace = THREE.SRGBColorSpace; BRAND_TEX.anisotropy = 4; return BRAND_TEX;
}
// Dreifach-Projektion der Brandtextur über Weltkoordinaten (kein Modell-UV: keine sichtbaren Kacheln/Quadrate), Unterseiten und Ritzen dunkler
function brandProjektion(k, tex) {
  k.map = tex; k.onBeforeCompile = sh => {
    sh.uniforms.brandTex = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBP; varying vec3 vBN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBP = (modelMatrix * vec4(position, 1.0)).xyz; vBN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBP; varying vec3 vBN; uniform sampler2D brandTex;')
      .replace('#include <map_fragment>', `vec3 bw = pow(abs(normalize(vBN)), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
        vec3 bc = texture2D(brandTex, vBP.zy * 0.23).rgb * bw.x + texture2D(brandTex, vBP.xz * 0.23 + 0.37).rgb * bw.y + texture2D(brandTex, vBP.xy * 0.23 + 0.71).rgb * bw.z;
        vec3 bc2 = texture2D(brandTex, vBP.xz * 0.071 + vBP.y * 0.05).rgb;
        diffuseColor.rgb *= bc * (0.65 + 0.7 * bc2) * mix(0.5, 1.0, smoothstep(-0.6, 0.5, normalize(vBN).y));`);
  };
  k.customProgramCacheKey = () => 'brand96'; return k;
}

export class FahrzeugDarstellung {
  // fahrzeuge = weltobjekte.fahrzeuge ({ modelle, instanz, liste })
  constructor(scene, fahrzeuge, gelaende) {
    this.scene = scene; this.fz = fahrzeuge; this.gelaende = gelaende; this.objekte = new Map(); this.lagen = new Map();
    this.blau = new THREE.PointLight(0x3060ff, 0, 30, 1.6); scene.add(this.blau);   // ein Blaulicht (das nächste), von Anfang an in der Szene
    this.truemmer = new Truemmer(scene, gelaende); this.frisch = new Map();   // frisch: Fahrzeugindex → Zeit der Meldung „plattgewalzt“
    // E11: die Wrackmodelle die ersten Bilder unsichtbar tief unter der Karte mitzeichnen – Texturen und Shader sind dann beim ersten Treffer schon da;
    // ebenso die Materialien plattgewalzter Fahrzeuge (0.26.1)
    this.vorab = (fahrzeuge.wracks ?? []).filter(Boolean).map(m => { const k = m.clone(true); k.position.y = -500; k.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.receiveShadow = true; } }); scene.add(k); return k; });
    for (const [art, m] of fahrzeuge.modelle) if (WEICH[art] && m) { const k = vorwaermen(m); k.position.y = -500; scene.add(k); this.vorab.push(k); }
    this.risse = new ScheibenRisse();   // 0.31.0: Risse in den Scheiben
    if (typeof document !== 'undefined') { const k = this.risse.probe(); k.position.y = -500; scene.add(k); this.vorab.push(k); }
    this.vorabBilder = 3;
  }
  // Ausgebranntes Wrack k der Art art: Modell auf die Länge des Autos
  wrackBauen(k, art) {
    const mod = this.fz.wracks?.[wrackNr(k)]; if (!mod) return null;
    const lage = modellLage(mod, FAHRZEUGE[art].l), klon = mod.clone(true), g = new THREE.Group();
    klon.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.name = 'wrack'; g.scale.setScalar(lage.f); g.position.set(lage.x, lage.y, lage.z); g.add(klon);
    return g;
  }
  // Maße für die Fahrerkamera: wie FAHRZEUGE, aber mit der wirklichen Breite des Modells (Lastwagen mit Spiegeln deutlich breiter als die Kollisionsbreite)
  masse(art) {
    let m = (this.massListe ??= new Map()).get(art); if (m) return m;
    const mod = this.fz.modelle.get(art), t = FAHRZEUGE[art]; if (!mod) return t;
    const s = new THREE.Box3().setFromObject(mod).getSize(new THREE.Vector3());
    m = { ...t, b: Math.max(t.b, s.x * modellLage(mod, t.l).f) }; this.massListe.set(art, m); return m;
  }
  // Paket 4: Fahrzeug k im Flecktarn (an) oder wieder im Originalanstrich
  tarnen(k, an) {
    (this.getarnt ??= new Set())[an ? 'add' : 'delete'](k); const o = this.objekte.get(k); if (!o) return;
    if (an) flecktarnAnlegen(o.klon); else flecktarnWeg(o.klon);
    if (o.fern) { if (an) flecktarnAnlegen(o.fern); else flecktarnWeg(o.fern); }
  }
  bauen(k, art) {
    const mod = this.fz.modelle.get(art); if (!mod) { this.fz.nachladen?.(art); return null; }   // 0.99.72 Militärmodelle erst bei Bedarf (client/weltobjekte.mjs): das nächste Bild baut es
    let lage = this.lagen.get(art); if (!lage) { lage = modellLage(mod, FAHRZEUGE[art].l); this.lagen.set(art, lage); }
    const klon = mod.clone(true), innen = new THREE.Group(), g = new THREE.Group();
    klon.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    innen.scale.setScalar(lage.f); innen.position.set(lage.x, lage.y, lage.z); innen.add(klon); g.add(innen); g.rotation.order = 'YXZ';
    const o = { g, innen, klon, art, rissKey: 0, scheiben: null, ruck: 0, turm: klon.getObjectByName('turm') ?? null, rohr: klon.getObjectByName('rohr') ?? null, platt: false, brand: false, wrack: null, walze: null, y: null, neigung: 0, schraeg: 0, f: lage.f };
    const B = BLAULICHT[art];
    if (B) {   // Blaulicht-Balken auf dem Dach
      o.balken = new THREE.Mesh(new THREE.BoxGeometry(B.breit, 0.14, 0.3), new THREE.MeshBasicMaterial({ color: 0x1a2a66 })); o.balken.position.set(0, B.hoch, B.vor); g.add(o.balken);
    }
    // Räder und Ketten (E7): Radius aus dem Modell (halbe Höhe des Rads) × Maßstab
    o.raeder = []; o.ketten = []; o.roll = 0; o.wAlt = null; o.om = 0; o.einschlag = Math.min(0.6, FAHRWERK[FAHRKLASSE[art]]?.einschlag ?? 0.6);
    klon.updateMatrixWorld(true); const kiste = new THREE.Box3();
    for (const n of klon.children) {
      if (n.name.startsWith('rad_')) { kiste.setFromObject(n); n.rotation.order = 'YXZ'; o.raeder.push({ n, r: Math.max(0.1, (kiste.max.y - kiste.min.y) / 2 * lage.f), vorn: n.name[4] === 'v' }); }
      else if (n.name.startsWith('kette_') && Array.isArray(n.userData.kette)) o.ketten.push({ seite: n.name[6] === 'l' ? 1 : -1, achse: n.userData.kette[0] ? 'y' : 'x', rate: n.userData.kette[1] / lage.f, texte: kettenMaterial(n), lauf: 0 });
    }
    o.rollen = laufrollenBauen(klon);
    this.scene.add(g); this.objekte.set(k, o); instanzAus(this.fz.instanz.get(k));
    if (this.getarnt?.has(k)) flecktarnAnlegen(klon);   // Paket 4: Unimog der PzH-Sicherung
    else if (this.nato?.has(k)) flecktarnAnlegen(klon, true);   // 0.99.145 Unimogs des Konvois
    return o;
  }
  // 0.99.146 Fernmodell ein-/ausblenden. Das volle Modell bleibt das maßgebliche (Turm, Räder, Schaden laufen dort weiter) und wird nur unsichtbar;
  // das Fernmodell hängt daneben in `innen` und übernimmt Turm- und Rohrwinkel. Eigene, platte, brennende Fahrzeuge und solche ohne Fernmodell: immer voll.
  fernSetzen(o, f, d) {
    let an = !f.eigen && !(f.flags & (FZ_PLATT | FZ_BRAND)) && !o.walze && !o.wrack && d > (o.fernAn ? FERN_AB * FERN_ZURUECK : FERN_AB);
    if (an && !o.fern) {
      const mod = this.fz.fern?.get(o.art);
      if (mod === undefined) this.fz.fernLaden?.(o.art);
      if (mod) {
        const k = o.fern = mod.clone(true); k.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
        o.fernTurm = k.getObjectByName('turm') ?? null; o.fernRohr = k.getObjectByName('rohr') ?? null; k.visible = false; o.innen.add(k);
        if (this.getarnt?.has(f.k)) flecktarnAnlegen(k); else if (this.nato?.has(f.k)) flecktarnAnlegen(k, true);
      } else an = false;
    }
    if (an !== !!o.fernAn) { o.fernAn = an; o.klon.visible = !an; if (o.fern) o.fern.visible = an; }
    if (an) { if (o.fernTurm && o.turm) o.fernTurm.rotation.y = o.turm.rotation.y; if (o.fernRohr && o.rohr) o.fernRohr.rotation.x = o.rohr.rotation.x; }
  }
  entfernen(k) { const o = this.objekte.get(k); if (o) { this.scene.remove(o.g); this.objekte.delete(k); this.truemmer.entfernen(k); this.turmwurf?.zurueck(k); } }
  // 0.85.0 fährt der Panzer über eine ausgebrannte Wanne, hebt er sich vorn bzw. hinten an (l: Lage aus lageAufGelaende, wird geändert)
  ueberWanne(f, l) {
    const hind = this.kollision?.hind; if (!hind) return;
    const m = FAHRZEUGE[f.art], hl = (m.kl ?? m.l) / 2, kv = m.kv ?? 0, ux = Math.sin(f.w), uz = Math.cos(f.w); UEBER_OPT.ohne = f.k;
    const h = UEBER_PUNKTE.map(u => { const a = hind.treffer(f.x + (kv + u * hl) * ux, f.z + (kv + u * hl) * uz, 0.4, UEBER_OPT); return a && a.platt && turmFliegt(this.objekte.get(a.k)?.art ?? this.artVon?.(a.k)) ? a.h : 0; });
    if (!h[0] && !h[1] && !h[2]) return;
    l.y += Math.max(h[1], (h[0] + h[2]) / 2) * 0.85; l.neigung += Math.atan2(h[0] - h[2], 1.1 * hl);
  }
  // 0.85.0 Meldung „gesprengt“ (client/fahrklient.mjs): der Turm fliegt (kam der Zustand schon vorher, fliegt er jetzt noch)
  gesprengt(k) { this.gesprengtT = this.gesprengtT ?? new Map(); this.gesprengtT.set(k, performance.now()); this.turmwurf?.nochmal(k); }
  // liste aus FahrNetz.alle(); t = Zeit in s (Blinken)
  // auge: Ort der Kamera (Drohne, freie Kamera) – Fahrzeuge hinter dem Nebelende werden nicht gezeichnet (0.99.141; Zuschlag wie gemeinsam/kacheln.mjs kachelRadien.boden)
  aktualisieren(dt, liste, t, hoerer = null, auge = hoerer) {
    let blau = null, bd = 1e9; const weit = auge && this.scene.fog?.far ? this.scene.fog.far * 1.45 + 40 : Infinity;
    if (this.vorabBilder > 0 && !--this.vorabBilder) for (const k of this.vorab) this.scene.remove(k);
    for (const f of liste) {
      const o = this.objekte.get(f.k) ?? this.bauen(f.k, f.art); if (!o) continue;
      const l = lageAufGelaende(this.gelaende, f.art, f.x, f.z, f.w, f.eb ?? 0), a = o.y === null ? 1 : Math.min(1, dt * 10);
      if (FAHRKLASSE[f.art] === 'panzer' && !platt0(f)) this.ueberWanne(f, l);
      o.y = (o.y ?? l.y) + (l.y - (o.y ?? l.y)) * a; o.neigung += (l.neigung - o.neigung) * a; o.schraeg += (l.schraeg - o.schraeg) * a;
      o.ruck = Math.max(0, o.ruck - dt);
      o.g.visible = f.eigen || weit === Infinity || Math.hypot(f.x - auge.x, f.z - auge.z) < weit; o.g.matrixWorldAutoUpdate = o.g.visible;   // 0.99.143 hinter dem Nebel auch keine Matrizen rechnen
      o.g.position.set(f.x, o.y, f.z); o.g.rotation.set(-o.neigung, f.w, o.schraeg + (o.ruck ? Math.sin(o.ruck * 70) * RUCK_WINKEL * o.ruck / RUCK_S : 0));
      // Räder rollen (Weg / Radius), vorn mit Lenkeinschlag (rechts lenken = lenk > 0 = Drehung um −y); Ketten: Tempo je Seite = v ∓ Drehrate · halbe Spur
      const dw = o.wAlt === null ? 0 : winkelDiff(o.wAlt, f.w); o.wAlt = f.w;
      if (!platt0(f)) {
        if (o.raeder.length) {
          o.roll += f.v * dt;
          for (const r of o.raeder) { r.n.rotation.x = (o.roll / r.r) % (2 * Math.PI); if (r.vorn) r.n.rotation.y = -(f.lenk ?? 0) * o.einschlag; }
        }
        if (o.ketten.length && dt > 0) {
          o.om += (Math.max(-2, Math.min(2, dw / dt)) - o.om) * Math.min(1, dt * 10);
          const halb = FAHRZEUGE[f.art].b * 0.4;
          for (const k of o.ketten) {
            const weg = (f.v - k.seite * o.om * halb) * dt; if (!weg) continue;
            k.lauf = (k.lauf + weg * k.rate) % 1; for (const t of k.texte) t.offset[k.achse] = (t.userData.grund ??= t.offset[k.achse]) + k.lauf;
          }
          for (const s of o.rollen) { const weg = (f.v - s.seite * o.om * halb) * dt; if (weg) laufrollenDrehen(s, s.weg + weg / o.f); }
        }
      }
      if (o.turm) o.turm.rotation.y = f.turm - f.w;
      if (o.rohr) o.rohr.rotation.x = -f.rohr;
      const platt = !!(f.flags & FZ_PLATT), brand = !!(f.flags & FZ_BRAND);
      if ((platt || brand) && o.fern) { o.innen.remove(o.fern); o.fern = o.fernTurm = o.fernRohr = null; o.fernAn = false; o.klon.visible = true; }   // Schaden zeigt nur das volle Modell (verkohlen, PlattWrack)
      if (platt !== o.platt || brand !== o.brand) this.zustandZeigen(o, f, platt, brand, liste);
      if (o.g.visible && auge) this.fernSetzen(o, f, Math.hypot(f.x - auge.x, f.z - auge.z));
      const stufe = platt ? 0 : rissStufe(f.glas ?? 0), rk = stufe ? stufe * 16 + f.seiten : 0;
      if (rk !== o.rissKey) { o.rissKey = rk; if (o.scheiben) o.g.remove(o.scheiben); o.scheiben = this.risse.bauen(o.art, stufe, f.seiten, o.g); if (o.scheiben) o.g.add(o.scheiben); }
      if (o.walze && !o.walze.fertig) this.walzSchritt(o, f, dt);
      if (o.balken) {
        const an = !!(f.flags & FZ_BLAULICHT), hell = an && Math.sin(t * 14) > 0;
        o.balken.material.color.setHex(hell ? 0x4d7dff : an ? 0x16307a : 0x1a2a66);
        const d = hoerer ? Math.hypot(f.x - hoerer.x, f.z - hoerer.z) : 0; if (an && d < bd) { bd = d; blau = { f, hell, y: o.y }; }
      }
    }
    if (blau) { this.blau.position.set(blau.f.x, blau.y + BLAULICHT[blau.f.art].hoch + 0.6, blau.f.z); this.blau.intensity = blau.hell ? 60 : 4; } else this.blau.intensity = 0;
  }
  // Meldung des Servers „gerade plattgewalzt“ (client/fahrklient.mjs): das Zerdrücken zeigen. Kommt sie erst nach dem Zustand, beginnt es von vorn.
  walzen(k) {
    const jetzt = performance.now(); this.frisch.set(k, jetzt);
    const o = this.objekte.get(k); if (o?.walze && o.walze.sofort && jetzt - o.walze.ab < 1500) { o.walze.sofort = false; o.walze.t = 0; o.walze.gezeigt = false; }
  }
  // heil → plattgewalzt oder ausgebrannt (ein ausgebranntes Wrack kann noch plattgewalzt werden); f = Netzzustand, liste = alle Fahrzeuge
  zustandZeigen(o, f, platt, brand, liste = []) {
    o.platt = platt; o.brand = brand;
    if (o.walze) { o.walze.zurueck(); o.walze = null; this.truemmer.entfernen(f.k); }
    if (o.wrack) { o.g.remove(o.wrack); o.wrack = null; }
    if (o.russ) { o.g.remove(o.russ); o.russ = null; }
    if (brand) o.g.add(o.russ = russFleck(o.art));   // 0.96.0 Brandfleck unter dem Wrack
    const gross = brand && !WEICH[o.art] && FAHRKLASSE[o.art] !== 'pkw';   // Bus, Lkw: das Pkw-Wrack passt nicht, sie verkohlen in eigener Form
    if (brand && !gross) o.wrack = this.wrackBauen(f.k, o.art);
    this.verkohlen(o, gross);
    if (o.wrack) o.g.add(o.wrack);
    if (brand && turmFliegt(o.art)) this.turmwurf?.werfen(o, f.k, !(performance.now() - (this.gesprengtT?.get(f.k) ?? -1e9) < FRISCH_MS)); else this.turmwurf?.zurueck(f.k);
    o.innen.visible = !o.wrack;
    if (platt && !o.wrack && !(brand && gross)) {   // 0.85.0 ausgebrannte große Fahrzeuge (Panzer, Bus, Lkw) behalten ihre Form
      const w = o.walze = new PlattWrack(o, f.k), jetzt = performance.now(); w.ab = jetzt; w.sofort = !(jetzt - (this.frisch.get(f.k) ?? -1e9) < FRISCH_MS);
      // die Walzwelle läuft vom nächsten Panzer weg
      let nah = null; for (const g of liste) if (FAHRKLASSE[g.art] === 'panzer') { const d = Math.hypot(g.x - f.x, g.z - f.z); if (d < 14 && (!nah || d < nah.d)) nah = { g, d }; }
      if (nah) { const [lang, quer] = weltZuLokal(f, nah.g.x, nah.g.z); w.richtungSetzen(-quer, -lang); }
      this.walzSchritt(o, f, w.sofort ? WALZ_DAUER : 0);
    }
    if (o.balken) o.balken.visible = !platt;
  }
  // 0.96.0 Gregor: ausgebrannte Militärfahrzeuge wie das ausgebrannte Zivilauto – fleckiges Metall (Rost, Asche, Ruß; eine Textur für alle Wracks), Reifen weggebrannt
  // (dunkle, kleinere Felgen), Wanne tiefer, Antennen und Abzeichen weg (Turm: client/turmwurf.mjs). Bleibt etwas ohne UV, wird es nur dunkel.
  verkohlen(o, an) {
    if (!an && !o.heil) return;
    const tex = an ? brandTextur() : null;
    o.innen.traverse(m => {
      if (an && /^(antennen|abzeichen)$/.test(m.name)) { m.userData.heilSichtbar ??= m.visible; m.visible = false; }
      else if (!an && m.userData.heilSichtbar !== undefined) { m.visible = m.userData.heilSichtbar; delete m.userData.heilSichtbar; }
      const rad = /^(rad_|netz_rad)/.test(m.name);
      if (rad) { m.userData.heilSkala ??= m.scale.clone(); if (an) m.scale.copy(m.userData.heilSkala).multiplyScalar(0.72); else m.scale.copy(m.userData.heilSkala); }
      if (!m.isMesh) return;
      const heil = (o.heil ??= new Map()); if (!heil.has(m)) heil.set(m, m.material);
      const hatUv = !!m.geometry?.attributes?.uv, felge = (m.parent && /^(rad_|netz_rad)/.test(m.parent.name)) || rad;
      const russ = x => {
        const k = x.clone(); k.emissive?.setScalar(0); k.roughness = 1; k.metalness = felge ? 0.3 : 0.1; k.envMapIntensity = 0.15;
        if (!felge && k.color) { k.color.setHex(0xffffff); k.normalMap = null; brandProjektion(k, tex); } else k.color?.multiplyScalar(felge ? 0.12 : 0.09);
        k.needsUpdate = true; return k;
      }, alt = heil.get(m);
      m.material = an ? (Array.isArray(alt) ? alt.map(russ) : russ(alt)) : alt;
    });
    const rad = o.raeder?.length > 0;
    o.innen.rotation.z = an ? 0.04 : 0; o.innen.position.y -= an === !!o.gesackt ? 0 : an ? (rad ? 0.26 : 0.12) : -(o.gesackt === 2 ? 0.26 : 0.12); o.gesackt = an ? (rad ? 2 : 1) : false;
  }
  walzSchritt(o, f, dt) {
    const w = o.walze; w.schritt(dt);
    this.truemmer.setzen(f.k, f, FAHRZEUGE[o.art].l, FAHRZEUGE[o.art].b, Math.min(1, w.t / WALZ_DAUER));
  }
  ruck(k) { const o = this.objekte.get(k); if (o) o.ruck = RUCK_S; }
  objekt(k) { return this.objekte.get(k) ?? null; }
}
