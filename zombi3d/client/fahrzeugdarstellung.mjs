// Fahrende Fahrzeuge zeichnen (0.16.0): geparkte Fahrzeuge bleiben Instanzen (client/weltobjekte.mjs); sobald eines benutzt wird (Zustand `fahrzeuge` des Servers),
// bekommt es ein eigenes Objekt (Klon des Modells, Geometrie geteilt) und seine Instanz wird ausgeblendet. Lage auf dem Gelände (Höhe, Neigung, Schräglage, geglättet),
// Turm und Rohr (Knoten `turm`/`rohr` aus tools/fahrzeuge_bauen.mjs), Wrack (plattgewalzt: zerknautscht mit geborstenen Scheiben, schrägen Rädern und Trümmern, client/plattwrack.mjs; von der Kanone getroffen: ausgebranntes Modell, E11), Blaulicht (Polizei, Feuerwehr, Rettungswagen).
// E7: Räder (Knoten `rad_v…`/`rad_h…`, Drehpunkt = Radmitte) rollen nach dem Tempo, die vorderen lenken ein; Ketten (`kette_l`/`kette_r`): die Textur läuft nach dem Tempo,
// je Seite getrennt (Drehen auf der Stelle: gegenläufig), die Laufrollen (`rolle_…`, E13) drehen sich passend dazu (client/laufrollen.mjs). Alles aus den Netzdaten (v, lenk, Änderung von w) – gilt für eigene und fremde Fahrzeuge gleich.
import { WrackBoden, wrackbodenFuer } from './wrackboden.mjs';   // 20.12. Erde, Asche, Furchen, Krater, Kleinteile um Wracks
import * as THREE from 'three';
import { flecktarnAnlegen, flecktarnWeg } from './flecktarn.mjs';
import { SPAREN } from './sparen.mjs';

// 0.99.146 Fernmodell (<art>_lod.glb, tools/fahrzeuge_lod.mjs) für fahrende Fahrzeuge ab dieser Entfernung zur Kamera; zurück aufs volle Modell erst etwas näher (kein Flackern)
export const FERN_AB = SPAREN ? 35 : 60, FERN_ZURUECK = 0.85;
import { instanzAus, instanzAn, modellLage, lackTeil } from './weltobjekte.mjs';
import { kennzeichenFest } from './kennzeichen.mjs';
import { TuerSchwung, WEIT as TUER_WEIT } from './autotueren.mjs';
import { lageAufGelaende, aufSchutt, winkelDiff, FAHRWERK } from '../gemeinsam/fahren.mjs';
import { FAHRZEUGE, FAHRKLASSE, PANZERKLASSE, BLAULICHT, WEICH, WALZBAR, turmFliegt, wrackNr, WRACKS, weltZuLokal } from '../gemeinsam/fahrzeuge.mjs';
import { WALZ_DAUER } from '../gemeinsam/walzen.mjs';
import { PlattWrack, Truemmer, vorwaermen } from './plattwrack.mjs';
import { wrackBauen } from './wrackschaden.mjs';
import { zusammenlegen } from './zusammenlegen.mjs';
import { FZ_PLATT, FZ_BLAULICHT, FZ_BRAND } from './fahrnetz.mjs';
import { haubitzenWanken, wippeSetzen } from './haubitzenfeuer.mjs';   // 22.12. Rückstoß der Haubitzen
import { WANKEN, wankZustand, wankSchritt, zielHalten, istFest } from './panzerwanken.mjs';   // 21.12. unruhige Wanne, stabilisiertes Rohr
import { laufrollenBauen, laufrollenDrehen } from './laufrollen.mjs';
import { ScheibenRisse, rissStufe } from './scheibenrisse.mjs';
import { festSchritt, schlammlochWeg } from './schlammloch.mjs';   // 24.12. Leopard im Schlamm
import { teileBewegen, stangeBauen, stangeSetzen, schadenBauen, schadenRauch } from './schleppbild.mjs';   // 22.12. Bergepanzer
import { TEIL } from '../gemeinsam/schleppen.mjs';

const KARTEN = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap'];
// Kette: eigenes Material mit eigenen Textur-Objekten (Bilddaten geteilt), damit nur diese Kette läuft. Liefert die Texturen, deren Versatz verschoben wird.
function kettenMaterial(knoten) {
  const texte = [], kopien = new Map();
  knoten.traverse(m => {
    if (!m.isMesh) return;
    const M = m.material; m.material = M.clone(); if (M.userData.panzerlack) { m.material.onBeforeCompile = M.onBeforeCompile; m.material.customProgramCacheKey = M.customProgramCacheKey; }   // client/panzerlack.mjs
    for (const n of KARTEN) { const t = m.material[n]; if (!t) continue; let k = kopien.get(t); if (!k) { k = t.clone(); k.wrapS = k.wrapT = THREE.RepeatWrapping; k.needsUpdate = true; kopien.set(t, k); texte.push(k); } m.material[n] = k; }
  });
  return texte;
}
const FRISCH_MS = 3000;   // so lange nach der Meldung „plattgewalzt“ wird das Zerdrücken gezeigt (sonst sofort das Ergebnis)
const STOSS_AB = 4.5, STOSS_HZ = 15;   // 21.12. Baumstoß: Abklingen je s, Schwingung rad/s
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
export class FahrzeugDarstellung {
  // fahrzeuge = weltobjekte.fahrzeuge ({ modelle, instanz, liste })
  constructor(scene, fahrzeuge, gelaende) {
    this.scene = scene; this.fz = fahrzeuge; this.gelaende = gelaende; this.objekte = new Map(); this.lagen = new Map();
    this.blau = new THREE.PointLight(0x3060ff, 0, 30, 1.6); scene.add(this.blau);   // ein Blaulicht (das nächste), von Anfang an in der Szene
    this.truemmer = new Truemmer(scene, gelaende); this.frisch = new Map(); this.wrackboden = new WrackBoden(scene, gelaende);   // frisch: Fahrzeugindex → Zeit der Meldung „plattgewalzt“
    // E11: die Wrackmodelle die ersten Bilder unsichtbar tief unter der Karte mitzeichnen – Texturen und Shader sind dann beim ersten Treffer schon da;
    // ebenso die Materialien plattgewalzter Fahrzeuge (0.26.1)
    this.vorab = (fahrzeuge.wracks ?? []).filter(Boolean).map(m => { const k = m.clone(true); k.position.y = -500; k.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.receiveShadow = true; } }); scene.add(k); return k; });
    for (const [art, m] of fahrzeuge.modelle) if (WALZBAR[art] && m) { const k = vorwaermen(m); k.position.y = -500; scene.add(k); this.vorab.push(k); }
    this.risse = new ScheibenRisse();   // 0.31.0: Risse in den Scheiben
    if (typeof document !== 'undefined') { const k = this.risse.probe(); k.position.y = -500; scene.add(k); this.vorab.push(k); }
    this.vorabBilder = 3;
  }
  // Ausgebranntes Wrack k der Art art: Modell auf die Länge des Autos
  wrackBauen(k, art) {
    const mod = this.fz.wracks?.[wrackNr(k)]; if (!mod) return null;
    const lage = modellLage(mod, FAHRZEUGE[art].l), klon = mod.clone(true), g = new THREE.Group();
    klon.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.name = 'wrack'; g.scale.setScalar(lage.f); const um = WRACKS[wrackNr(k)].verkehrt ? -1 : 1; g.position.set(um * lage.x, lage.y, um * lage.z); g.rotation.y = um < 0 ? Math.PI : 0; g.add(klon);   // Motorhaube bleibt, wo sie war
    return g;
  }
  // Maße für die Fahrerkamera: wie FAHRZEUGE, aber mit der wirklichen Breite des Modells (Lastwagen mit Spiegeln deutlich breiter als die Kollisionsbreite)
  masse(art) {
    let m = (this.massListe ??= new Map()).get(art); if (m) return m;
    const mod = this.fz.modelle.get(art), t = FAHRZEUGE[art]; if (!mod) return t;
    const s = (mod.userData.grundmass ?? new THREE.Box3().setFromObject(mod)).getSize(new THREE.Vector3());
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
    const ein = this.fz.instanz.get(k); klon.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); this.lackieren(klon, art, ein?.farbe); kennzeichenFest(klon, art, k);
    innen.scale.setScalar(lage.f); innen.position.set(lage.x, lage.y, lage.z); innen.add(klon); g.add(innen); g.rotation.order = 'YXZ';
    const o = { k, g, innen, klon, art, rissKey: 0, scheiben: null, ruck: 0, turm: klon.getObjectByName('turm') ?? null, rohr: klon.getObjectByName('rohr') ?? null, platt: false, brand: false, wrack: null, walze: null, y: null, neigung: 0, schraeg: 0, f: lage.f };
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
      else if (n.name.startsWith('kette_') && n.userData.glied) o.ketten.push({ seite: n.name[6] === 'l' ? 1 : -1, glied: n.children[0], rate: 1 / (n.userData.glied * lage.f), texte: [], lauf: 0 });   // 23.12. echte Kettenglieder (client/pzhlaufwerk.mjs)
    }
    o.rollen = laufrollenBauen(klon);
    const schwung = new TuerSchwung(klon, ein?.offen ?? 0); if (schwung.kann) o.tueren = schwung;
    this.scene.add(g); this.objekte.set(k, o); instanzAus(this.fz.instanz.get(k));
    if (this.getarnt?.has(k)) flecktarnAnlegen(klon);   // Paket 4: Unimog der PzH-Sicherung
    else if (this.nato?.has(k)) flecktarnAnlegen(klon, true);   // 0.99.145 Unimogs des Konvois
    return o;
  }
  // 16.12. Lackfarbe der geparkten Instanz übernehmen (vorher sprang ein getöntes Auto beim Benutzen auf die ungetönte Modellfarbe); Werkstoffe je Farbe geteilt
  lackieren(klon, art, farbe) {
    if (farbe === undefined || farbe === 0xffffff) return; const merk = (this.lacke ??= new Map()), C = new THREE.Color(farbe);
    const m1 = m => { if (!m.color || !lackTeil(art, m)) return m; const key = m.uuid + farbe; let n = merk.get(key); if (!n) { n = m.clone(); n.color.multiply(C); merk.set(key, n); } return n; };
    klon.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(m1) : m1(o.material); });
  }
  // 16.12. Nachricht 'at': Türen (bits) von Fahrzeug k für dauer s öffnen. Geparkt: eigenes Objekt nur für die Bewegung (nurTuer), danach wieder die Instanz. → Ort oder null
  tuer(k, bits, dauer, hoerer = null) {
    let o = this.objekte.get(k); const ein = this.fz.instanz.get(k), ort = o ? o.g.position : ein; if (!ort || (hoerer && Math.hypot(ort.x - hoerer.x, ort.z - hoerer.z) > TUER_WEIT)) return null;
    if (!o) { if (!ein || ein.aus) return null; o = this.bauen(k, ein.art); if (!o) return null; o.nurTuer = true; this.parken(o, ein); }
    if (!o.tueren || o.platt || o.brand) { if (o.nurTuer) this.tuerFertig(k); return null; }
    o.tueren.auf(bits, dauer, performance.now() / 1000); return o.g.position;
  }
  parken(o, ein) { const l = lageAufGelaende(this.gelaende, ein.art, ein.x, ein.z, ein.w); o.y = l.y; o.neigung = l.neigung; o.schraeg = l.schraeg; o.g.position.set(ein.x, l.y, ein.z); o.g.rotation.set(-l.neigung, ein.w, l.schraeg); }
  tuerFertig(k) { this.entfernen(k); instanzAn(this.fz.instanz.get(k)); }
  tuerenSchritt(dt, jetzt) {
    for (const [k, o] of this.objekte) { if (!o.tueren) continue; const p = o.g.position, los = o.tueren.schritt(dt, jetzt, () => this.tuerZu?.(p.x, p.y + 0.8, p.z)); o.tuerLos = !!los; if (!los && o.nurTuer) this.tuerFertig(k); }
  }
  // 0.99.146 Fernmodell ein-/ausblenden. Das volle Modell bleibt das maßgebliche (Turm, Räder, Schaden laufen dort weiter) und wird nur unsichtbar;
  // das Fernmodell hängt daneben in `innen` und übernimmt Turm- und Rohrwinkel. Eigene, platte, brennende Fahrzeuge und solche ohne Fernmodell: immer voll.
  fernSetzen(o, f, d) {
    let an = !f.eigen && !o.tuerLos && !(f.flags & (FZ_PLATT | FZ_BRAND)) && !o.walze && !o.wrack && d > (o.fernAn ? FERN_AB * FERN_ZURUECK : FERN_AB);
    if (an && !o.fern) {
      const mod = this.fz.fern?.get(o.art);
      if (mod === undefined) this.fz.fernLaden?.(o.art);
      if (mod) {
        const k = o.fern = mod.clone(true); k.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); this.lackieren(k, o.art, this.fz.instanz.get(f.k)?.farbe);
        o.fernTurm = k.getObjectByName('turm') ?? null; o.fernRohr = k.getObjectByName('rohr') ?? null; k.visible = false; o.innen.add(k);
        if (this.getarnt?.has(f.k)) flecktarnAnlegen(k); else if (this.nato?.has(f.k)) flecktarnAnlegen(k, true);
      } else an = false;
    }
    if (an !== !!o.fernAn) { o.fernAn = an; o.klon.visible = !an; if (o.fern) o.fern.visible = an; }
    if (an) { if (o.fernTurm && o.turm) o.fernTurm.rotation.y = o.turm.rotation.y; if (o.fernRohr && o.rohr) o.fernRohr.rotation.x = o.rohr.rotation.x; }
  }
  entfernen(k) { const o = this.objekte.get(k); if (o) { this.auslegen(o); this.scene.remove(o.g); if (o.zugstange) this.scene.remove(o.zugstange); schlammlochWeg(o.loch); this.objekte.delete(k); this.truemmer.entfernen(k); this.turmwurf?.zurueck(k); } this.wrackboden.entfernen(k); }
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
    // höchstens ein Wrack je Bild zusammenlegen (1–30 ms), nach der ersten halben Minute (alte Wracks des Spielstands) nur noch alle 0,4 s
    this.legeAb ??= t; let legen = t - this.legeAb < 30 || t - (this.legeT ?? 0) > 0.4 ? 1 : 0;
    for (const f of liste) {
      const o = this.objekte.get(f.k) ?? this.bauen(f.k, f.art); if (!o) continue;
      if (o.still) {   // 24.12. stilliegendes Wrack: einmal je Sekunde der volle Durchlauf unten (Boden kann nachgeben), dazwischen nur glimmen
        if ((o.stillT -= dt) > 0 && f.x === o.stillX && f.z === o.stillZ && f.w === o.stillW && f.flags === o.stillF && !o.ruck && !o.stoss && o.g.visible === (f.eigen || weit === Infinity || Math.hypot(f.x - auge.x, f.z - auge.z) < weit)) {
          o.g.matrixWorldAutoUpdate = false; if (o.schaden && o.g.visible) o.schaden.glimmen(); continue;
        }
        o.still = false;
      }
      if (o.nurTuer) o.nurTuer = false;   // das Auto wird jetzt wirklich benutzt
      if (o.tueren?.grund) { const e = this.fz.instanz.get(f.k); if (Math.abs(f.v) > 0.3 || f.insassen.length || !e || Math.hypot(e.x - f.x, e.z - f.z) > 0.5) o.tueren.grund = 0; }   // wer einsteigt, macht die offenen Türen zu
      const l = lageAufGelaende(this.gelaende, f.art, f.x, f.z, f.w, f.eb ?? 0), a = o.y === null ? 1 : Math.min(1, dt * 10);
      if (FAHRKLASSE[f.art] === 'panzer' && !platt0(f)) this.ueberWanne(f, l);
      o.y = (o.y ?? l.y) + (l.y - (o.y ?? l.y)) * a; o.neigung += (l.neigung - o.neigung) * a; o.schraeg += (l.schraeg - o.schraeg) * a;
      o.ruck = Math.max(0, o.ruck - dt);
      let sn = 0, sh = 0; if (o.stoss) { const s = o.stoss; s.t += dt; const f1 = s.a * Math.exp(-s.t * STOSS_AB); sn = f1 * Math.sin(s.t * STOSS_HZ); sh = f1 * 2 * Math.abs(Math.sin(s.t * STOSS_HZ * 0.5)); if (f1 < 5e-4) o.stoss = null; }
      o.g.visible = f.eigen || weit === Infinity || Math.hypot(f.x - auge.x, f.z - auge.z) < weit; o.g.matrixWorldAutoUpdate = o.g.visible;   // 0.99.143 hinter dem Nebel auch keine Matrizen rechnen
      const W = (o.ketten.length || PANZERKLASSE[f.art] || f.art === 'skyranger') && !platt0(f) && !(f.flags & FZ_BRAND) ? (o.wank ??= wankZustand(f.k)) : null;
      if (W) {
        wankSchritt(W, dt, f.v ?? 0, o.om, !(Math.abs(f.v) > 0.2) ? 1 : aufSchutt(this.gelaende, f.x, f.z) ? WANKEN.schutt : istFest(this.boden?.bei(f.x, f.z)) ? WANKEN.fest : 1);
        const regt = Math.abs(W.nick) + Math.abs(W.roll) + Math.abs(W.heben) > 1e-4; if (regt || o.wankt) wippeSetzen(o, W, WANKEN.dreh); o.wankt = regt;
      } else if (o.wank) { wippeSetzen(o, null); o.wank = null; o.wankt = false; }
      o.g.position.set(f.x, o.y + sh, f.z); o.g.rotation.set(-o.neigung - sn, f.w, o.schraeg + sn * 0.5 + (o.ruck ? Math.sin(o.ruck * 70) * RUCK_WINKEL * o.ruck / RUCK_S : 0));
      if (((f.teile ?? 0) & (TEIL.FEST | TEIL.KETTE)) || o.festW > 0 || o.ketteAb) festSchritt(o, f, { FESTBIT: TEIL.FEST, KETTEBIT: TEIL.KETTE, scene: this.scene, gelaende: this.gelaende, dt, sichtbar: o.g.visible });
      // Räder rollen (Weg / Radius), vorn mit Lenkeinschlag (rechts lenken = lenk > 0 = Drehung um −y); Ketten: Tempo je Seite = v ∓ Drehrate · halbe Spur
      const dw = o.wAlt === null ? 0 : winkelDiff(o.wAlt, f.w); o.wAlt = f.w;
      if (!platt0(f)) {
        if (o.raeder.length) {
          o.roll += f.v * dt;
          for (const r of o.raeder) { r.n.rotation.x = (o.roll / r.r) % (2 * Math.PI); if (r.vorn) r.n.rotation.y = -(f.lenk ?? 0) * o.einschlag; }
        }
        if ((o.ketten.length || o.wank) && dt > 0) o.om += (Math.max(-2, Math.min(2, dw / dt)) - o.om) * Math.min(1, dt * 10);
        if (o.ketten.length && dt > 0) {
          const halb = FAHRZEUGE[f.art].b * 0.4;
          for (const k of o.ketten) {
            const weg = (f.v - k.seite * o.om * halb) * dt; if (!weg) continue;
            k.lauf = (k.lauf + weg * k.rate) % 1; if (k.glied) { k.glied.morphTargetInfluences[0] = k.lauf < 0 ? k.lauf + 1 : k.lauf; continue; } for (const t of k.texte) t.offset[k.achse] = (t.userData.grund ??= t.offset[k.achse]) + k.lauf;
          }
          for (const s of o.rollen) { const weg = (f.v - s.seite * o.om * halb) * dt; if (weg) laufrollenDrehen(s, s.weg + weg / o.f); }
        }
      }
      const [turmW, rohrW] = o.wankt && o.rohr ? zielHalten(W, f.turm - f.w, -f.rohr) : [f.turm - f.w, -f.rohr];   // 25.12. Turm und Rohr zeigen trotz schwingender Wanne auf den anvisierten Punkt
      if (o.turm) o.turm.rotation.y = turmW;
      if (o.rohr) o.rohr.rotation.x = rohrW;
      const platt = !!(f.flags & FZ_PLATT), brand = !!(f.flags & FZ_BRAND);
      if (o.hf) haubitzenWanken(o, f, dt, this.gelaende, !platt && !brand);
      if ((platt || brand) && o.fern) { o.innen.remove(o.fern); o.fern = o.fernTurm = o.fernRohr = null; o.fernAn = false; o.klon.visible = true; }   // Schaden zeigt nur das volle Modell (verkohlen, PlattWrack)
      if (platt !== o.platt || brand !== o.brand) this.zustandZeigen(o, f, platt, brand, liste);
      // 23.12. Wrack wird geschoben oder geschleppt: Brocken und Furchen verschwinden mit dem alten Platz und kommen neu, sobald es wieder still liegt
      if ((platt || brand) && f.x < 1e5 && wrackbodenFuer(o.art)) {
        if (o.wbX === undefined || Math.hypot(f.x - o.wbX, f.z - o.wbZ) > 0.3) { if (o.wbX !== undefined) { this.wrackboden.entfernen(f.k); o.wbT = 0.8; } o.wbX = f.x; o.wbZ = f.z; }
        else if (o.wbT > 0 && (o.wbT -= dt) <= 0) this.wrackboden.setzen(f.k, o.art, o.g.position.x, o.g.position.z, f.w, o);
      }
      if (o.art === 'bueffel' && !platt) teileBewegen(o, f.teile ?? 0, dt);
      // 22.12. liegengeblieben (kein Wrack): offene Luken, Ruß, Rauch
      const liegt = !!((f.teile ?? 0) & TEIL.LIEGT) && !platt && !brand;
      if (liegt && !o.liegtBild && o.g.visible) o.liegtBild = schadenBauen(o); else if (!liegt && o.liegtBild) { o.g.remove(o.liegtBild); o.liegtBild = null; }
      if (o.liegtBild && o.g.visible) schadenRauch(o.liegtBild, dt);
      if (o.g.visible && auge) this.fernSetzen(o, f, Math.hypot(f.x - auge.x, f.z - auge.z));
      const stufe = platt ? 0 : rissStufe(f.glas ?? 0), rk = stufe ? stufe * 16 + f.seiten : 0;
      if (rk !== o.rissKey) { o.rissKey = rk; if (o.scheiben) o.g.remove(o.scheiben); o.scheiben = this.risse.bauen(o.art, stufe, f.seiten, o.g); if (o.scheiben) o.g.add(o.scheiben); }
      if (o.schaden && o.g.visible) o.schaden.nachfuehren();
      if (o.walze && !o.walze.fertig) this.walzSchritt(o, f, dt);
      if ((platt || brand) && !f.eigen && !o.balken) {   // liegt es still? (Lage seit dem letzten vollen Durchlauf unverändert, nichts bewegt sich mehr)
        const ruht = f.x === o.stillX && f.z === o.stillZ && f.w === o.stillW && f.flags === o.stillF && Math.abs(o.y - l.y) < 1e-3 && !o.ruck && !o.stoss && !(o.wbT > 0) && (!o.walze || (o.walze.fertig && performance.now() - o.walze.ab > 1600));
        o.stillX = f.x; o.stillZ = f.z; o.stillW = f.w; o.stillF = f.flags;
        if (ruht) {
          if (o.eins === undefined && legen > 0 && o.g.visible && !o.wrack) { legen = 0; this.legeT = t; this.einlegen(o); }
          if (o.eins !== undefined || o.wrack || !o.g.visible) { o.still = true; o.stillT = 0.8 + (f.k % 16) / 40; }
        }
      }
      if (o.balken) {
        const an = !!(f.flags & FZ_BLAULICHT), hell = an && Math.sin(t * 14) > 0;
        o.balken.material.color.setHex(hell ? 0x4d7dff : an ? 0x16307a : 0x1a2a66);
        const d = hoerer ? Math.hypot(f.x - hoerer.x, f.z - hoerer.z) : 0; if (an && d < bd) { bd = d; blau = { f, hell, y: o.y }; }
      }
    }
    // 22.12. Schleppstangen zwischen Zug und Last (nach beiden Lagen dieses Bilds)
    for (const f of liste) {
      const o = this.objekte.get(f.k); if (!o) continue;
      const zug = f.zug ? this.objekte.get(f.zug - 1) : null;
      if (zug && zug.g.visible) { if (!o.zugstange) this.scene.add(o.zugstange = stangeBauen()); stangeSetzen(o.zugstange, zug, o); }
      else if (o.zugstange) { this.scene.remove(o.zugstange); o.zugstange = null; }
    }
    this.tuerenSchritt(dt, performance.now() / 1000);
    this.wrackboden.nachSicht(auge ?? hoerer, dt);   // 20.12. Wrackboden für die nächsten Wracks, wenn es mehr als Plätze gibt
    if (blau) { this.blau.position.set(blau.f.x, blau.y + BLAULICHT[blau.f.art].hoch + 0.6, blau.f.z); this.blau.intensity = blau.hell ? 60 : 4; } else this.blau.intensity = 0;
  }
  // Meldung des Servers „gerade plattgewalzt“ (client/fahrklient.mjs): das Zerdrücken zeigen. Kommt sie erst nach dem Zustand, beginnt es von vorn.
  walzen(k) {
    const jetzt = performance.now(); this.frisch.set(k, jetzt);
    const o = this.objekte.get(k); if (o?.walze && o.walze.sofort && jetzt - o.walze.ab < 1500) { o.walze.sofort = false; o.walze.t = 0; o.walze.gezeigt = false; }
  }
  // heil → plattgewalzt oder ausgebrannt (ein ausgebranntes Wrack kann noch plattgewalzt werden); f = Netzzustand, liste = alle Fahrzeuge
  zustandZeigen(o, f, platt, brand, liste = []) {
    this.auslegen(o); o.platt = platt; o.brand = brand;
    if (o.walze) { o.walze.zurueck(); o.walze = null; this.truemmer.entfernen(f.k); }
    if (o.wrack) { o.g.remove(o.wrack); o.wrack = null; }
    if (o.russ) { o.g.remove(o.russ); o.russ = null; }
    if (brand && !wrackbodenFuer(o.art)) o.g.add(o.russ = russFleck(o.art));   // Militärfahrzeuge: Asche und verbrannte Erde aus client/wrackboden.mjs   // 0.96.0 Brandfleck unter dem Wrack
    const gross = brand && !WEICH[o.art] && FAHRKLASSE[o.art] !== 'pkw';   // Bus, Lkw: das Pkw-Wrack passt nicht, sie verkohlen in eigener Form
    if (brand && !gross) o.wrack = this.wrackBauen(f.k, o.art);
    this.verkohlen(o, f.k, gross);
    if (o.wrack) o.g.add(o.wrack);
    if (brand && turmFliegt(o.art)) { const w = this.turmwurf?.werfen(o, f.k, !(performance.now() - (this.gesprengtT?.get(f.k) ?? -1e9) < FRISCH_MS)); if (w && o.schaden) { w.nach = o.schaden.turm(w.g); w.nach(); } } else this.turmwurf?.zurueck(f.k);
    o.innen.visible = !o.wrack;
    if (platt && !o.wrack && !(brand && gross)) {   // 0.85.0 ausgebrannte große Fahrzeuge (Panzer, Bus, Lkw) behalten ihre Form
      const w = o.walze = new PlattWrack(o, f.k), jetzt = performance.now(); w.ab = jetzt; w.sofort = !(jetzt - (this.frisch.get(f.k) ?? -1e9) < FRISCH_MS);
      // die Walzwelle läuft vom nächsten Panzer weg
      let nah = null; for (const g of liste) if (FAHRKLASSE[g.art] === 'panzer') { const d = Math.hypot(g.x - f.x, g.z - f.z); if (d < 14 && (!nah || d < nah.d)) nah = { g, d }; }
      if (nah) { const [lang, quer] = weltZuLokal(f, nah.g.x, nah.g.z); w.richtungSetzen(-quer, -lang); }
      this.walzSchritt(o, f, w.sofort ? WALZ_DAUER : 0);
    }
    if (o.balken) o.balken.visible = !platt;
    // 20.12. Gregor („In Geretsried fehlen am Boden die Rußflecken um die ausgebrannten Panzer“): Panzer, die ohne Brand zum Wrack wurden (Treffer der Art 1),
    // sehen ebenso ausgebrannt aus (client/wrackschaden.mjs) – also auch sie mit Asche und verbrannter Erde
    if ((brand || platt) && wrackbodenFuer(o.art)) this.wrackboden.setzen(f.k, o.art, o.g.position.x, o.g.position.z, f.w, o); else this.wrackboden.entfernen(f.k);
  }
  // 17.12. Gregor: „die zerstörten Feindfahrzeuge müssen besser erkennbar sein“ – Löcher, Ruß, gerissene Kette, abgerissenes Rad (client/wrackschaden.mjs); vorher nur grau gefleckt
  verkohlen(o, k, an) {
    if (an === !!o.schaden) return;
    if (an) { o.schaden = wrackBauen(o, k, { fein: !SPAREN }); o.schaden.nachfuehren(); } else { o.schaden.aufraeumen(); o.schaden = null; }
  }
  // 24.12. Teile eines stilliegenden Wracks zusammenlegen (client/zusammenlegen.mjs) bzw. wieder einzeln zeigen
  einlegen(o) { const t0 = performance.now(); try { o.eins = zusammenlegen(o.klon, [o.turm, o.rohr]); if (o.eins) o.walze?.ablegen(); } catch (err) { o.eins = null; console.warn('zusammenlegen', o.art, err); } (this.legeZeit ??= []).push([o.art, Math.round((performance.now() - t0) * 10) / 10]); }   // geht es nicht, bleiben die Einzelteile
  auslegen(o) { o.still = false; if (o.eins) o.eins.zurueck(); o.eins = undefined; }
  walzSchritt(o, f, dt) {
    const w = o.walze; w.schritt(dt);
    this.truemmer.setzen(f.k, f, FAHRZEUGE[o.art].l, FAHRZEUGE[o.art].b, Math.min(1, w.t / WALZ_DAUER));
  }
  ruck(k) { const o = this.objekte.get(k); if (o) o.ruck = RUCK_S; }
  // 21.12. Baum umgefahren oder über einen Stamm gerollt (client/baumstoss.mjs): die Wanne nickt und hebt sich kurz; a = Winkel (rad)
  stoss(k, a) { const o = this.objekte.get(k); if (o && !(o.stoss && o.stoss.a * Math.exp(-o.stoss.t * STOSS_AB) > a)) o.stoss = { a, t: 0 }; }
  objekt(k) { return this.objekte.get(k) ?? null; }
}
