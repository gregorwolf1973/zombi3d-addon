// Renderer, Szene, Licht (Sonne mit Schatten, folgt dem Spieler), Himmel (himmel.mjs), Grafikstufen.
import * as THREE from 'three';
import { QUALITAET } from './einstellungen.mjs';
import { AUTO_STUFEN, AUTO_START, AUTO_START_TOUCH, REGLER_TOUCH, QualitaetsRegler, festStufe, stufenText } from './qualitaetsregler.mjs';
import { touchGeraet } from './touch.mjs';
import { SPAREN, PIXEL_SPAR } from './sparen.mjs';
import { Himmel } from './himmel.mjs';
import { bausteinePatchen, TONUNGEN, TONUNG_VORGABE } from './grafikbausteine.mjs';
import { Nachbild } from './nachbild.mjs';
import { ULTRA, ULTRA_LICHT, TEIL, STAFFELN, ultraPatchen, Kaskaden, HimmelsKuppel } from './ultra.mjs';
import { matrixSparen } from './matrixsparen.mjs';
import { unsichtbarFern, schattenWeg } from './fernweg.mjs';
import { feldSetzen } from './schattenfeld.mjs';
import { weichUniforms } from './rauch.mjs';
import { nebelFern, nebelNah, bewoelkungF } from '../gemeinsam/sichtweite.mjs';
import { SCHNEE } from './winterfarbe.mjs';
// 12.12. Gregor „auf 200 m sieht man nur noch schemenhaft“: im Schießstand Dunst erst ab 400 m, ganz weg bei 900 m (außer bei eingestelltem Nebel)
// 13.12. Gregor „Nebel bei der Schießbahn weg“: im Stand kein Dunst bis 900 m, auch nicht bei Wetternebel (Kacheln laden bis 1100 m, client/spiel.mjs standSicht)
const STAND_DUNST = [900, 1500];

bausteinePatchen();   // 0.98.0 Höhennebel + Farbabstimmung: Shader-Bausteine ersetzen, bevor das erste Material übersetzt wird

if (new URLSearchParams(location.search).get('matrix') !== 'alt') matrixSparen();   // 16.12. stehende Dinge nicht jedes Bild neu rechnen
if (ULTRA_LICHT) ultraPatchen(undefined, !TEIL.schatten);   // 15.12. Stufe „Ultra“ (client/ultra.mjs); 18.12. auf „Hoch“ nur das Licht   // 15.12. Stufe „Ultra“ (client/ultra.mjs)

const SONNENRICHTUNG = new THREE.Vector3(-0.55, 0.75, -0.35).normalize();
const AUTO_MERK = 'zombi3d.autoStufe';   // zuletzt von der Automatik gewählte Stufe (nächster Start beginnt dort)
const SCHATTEN_AUSSCHNITT = 110;   // m Kantenlänge der Schattenkarte um den Spieler

const DRO_NEBEL = 3000;
export function baueSzene(canvas) {
  // Tablets (Touch, schwacher Grafikchip): ohne Kantenglättung; preserveDrawingBuffer nur für Bildschirmfotos der Tests (?auto=1) – auf Kachel-GPUs teuer (0.44.0)
  const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, test = new URLSearchParams(location.search).has('auto');
  // 19.12. Paket B7: Kantenglättung auf dem Tablet als Schalter (Einstellungen, gilt nach dem Neuladen); Vorgabe aus
  let kanten = false; try { kanten = !!JSON.parse(localStorage.getItem('zombi3d.einstellungen') ?? '{}').kantenTouch; } catch { /* ohne Speicher */ }
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !touch || kanten, preserveDrawingBuffer: test });
  renderer.info.autoReset = false;   // Zählung über Welt und Ego-Durchgang (spiel.mjs setzt je Bild zurück)
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = TONUNGEN[new URLSearchParams(location.search).get('tonung')] ?? TONUNGEN[TONUNG_VORGABE]; renderer.toneMappingExposure = 1;   // ?tonung=aus|aces|agx|eigen (Vergleich); Vorgabe: eigene weiche Schulter
  const scene = new THREE.Scene();
  const himmel = new THREE.Color(0xa9c7e6);
  scene.background = himmel; scene.fog = new THREE.Fog(himmel, 200, 600);
  const kamera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 2000);
  const hemi = new THREE.HemisphereLight(0xdfeaff, 0x8c8a78, 1.35); scene.add(hemi);
  const sonne = new THREE.DirectionalLight(0xfff1d6, 1.9);
  sonne.castShadow = true;
  Object.assign(sonne.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 260 });
  sonne.shadow.bias = -0.0004; sonne.shadow.normalBias = 0.05;
  scene.add(sonne, sonne.target);
  const wolkenhimmel = new Himmel(scene); wolkenhimmel.richtung.copy(SONNENRICHTUNG);
  const kaskaden = TEIL.schatten ? new Kaskaden(scene, sonne) : null, kuppel = ULTRA_LICHT ? new HimmelsKuppel(scene, renderer) : null; if (ULTRA_LICHT) wolkenhimmel.ohneWolken = true;
  if (kuppel) { kuppel.aktualisieren(0); kuppel.spiegelT = 0; }   // 19.12. scene.environment gleich setzen (Farben folgen mit lichtSetzen): kam es erst mit dem ersten Spielbild, baute three alle Standard-Materialien ohne eigene Spiegelung neu – unter Windows (Direct3D) ein Hänger
  const s = { renderer, scene, kamera, sonne, hemi, wolkenhimmel, kaskaden, kuppel, stufe: null, sonnenRichtung: SONNENRICHTUNG };
  s.nachbild = new Nachbild(renderer, scene, kamera, TEIL); s.nachbild.sonnenFarbe = sonne.color; s.feuerSicht = false; s.weichSicht = false;   // Nachbearbeitung (client/nachbild.mjs): nur Mittel/Hoch
  // 0.99.37 weiche Teilchen: Rauch und Staub (client/rauch.mjs) liegen in einer eigenen Szene und werden nach der Welt gezeichnet. Läuft die Nachbearbeitung, liegt
  // die Tiefe der Welt als Textur vor (aufgelöst aus dem mehrfach abgetasteten Ziel, also ohne Rückkopplung) – dann laufen die Ballen vor Wänden weich aus.
  const partikel = new THREE.Scene(), keineTiefe = new THREE.DepthTexture(1, 1);
  partikel.userData.weichU = weichUniforms(); partikel.userData.weichU.uTiefe.value = keineTiefe; scene.userData.partikel = partikel; s.partikel = partikel;
  const msaaTextur = renderer.extensions.has('EXT_multisampled_render_to_texture');   // dort hinge die Tiefentextur am Ziel selbst: nicht lesen
  s.partikelZeichnen = (ziel = null) => {
    const u = partikel.userData.weichU, weich = !!(ziel?.depthTexture && ziel.samples > 0 && !msaaTextur);
    u.uWeich.value = weich ? 1 : 0; u.uTiefe.value = weich ? ziel.depthTexture : keineTiefe;
    if (weich) { u.uBild.value.set(ziel.width, ziel.height); u.uNF.value.set(kamera.near, kamera.far); renderer.setRenderTarget(ziel); }
    partikel.fog = scene.fog; const auto = renderer.autoClear; renderer.autoClear = false; renderer.render(partikel, kamera); renderer.autoClear = auto;
  };
  s.nachbild.teilchen = ziel => s.partikelZeichnen(ziel);
  // 25.12. Die Eckenschatten (GTAO) werden aus der Tiefe der Welt gerechnet und am Schluss über das ganze Bild gelegt – ohne das hier schienen Hauskanten und Fenster als dunkle
  // Punktlinien durch jede dichte Rauch- und Staubwolke. Darum den Rauch noch einmal weiß ins (halb so große) Schattenbild: Schatten = mix(Schatten, 1, Deckung). Verdeckung
  // durch Wände prüft der Rauchshader selbst über die Tiefe der Welt, das Schattenbild hat keine eigene.
  s.nachbild.rauchVorSchatten = (ziel, welt) => {
    if (!welt?.depthTexture || !(welt.samples > 0) || msaaTextur) return;
    const netze = partikel.children.filter(o => o.visible), dicht = netze.filter(o => o.userData.deckt?.zahl > 0); if (!dicht.length) return;
    const u = partikel.userData.weichU, auto = renderer.autoClear;
    for (const o of netze) o.visible = dicht.includes(o); for (const o of dicht) o.material.depthTest = false;
    u.uWeiss.value = 1; u.uWeich.value = 1; u.uTiefe.value = welt.depthTexture; u.uBild.value.set(ziel.width, ziel.height); u.uNF.value.set(kamera.near, kamera.far);
    renderer.autoClear = false; renderer.setRenderTarget(ziel); renderer.render(partikel, kamera); renderer.autoClear = auto;
    u.uWeiss.value = 0; for (const o of netze) o.visible = true; for (const o of dicht) o.material.depthTest = true;
  };
  // M4a: im Haus dunkler (Umgebungslicht und Sonne gedämpft; die Fenster bekommen eigene Lichter, siehe innenhaus.mjs). f = 0 draußen … 1 drinnen
  s.basis = { hemi: 1.35, sonne: 1.9 };   // Lichtstärke draußen (ändert sich mit der Tageszeit, lichtSetzen); innenDunkel dämpft davon
  let innenF = 0;
  s.innenDunkel = f => { innenF = f; hemi.intensity = s.basis.hemi * (1 - 0.5 * f); sonne.intensity = s.basis.sonne * (1 - 0.35 * f); };
  // Tag und Nacht (client/tageszeit.mjs): nur Farb- und Zahlenwerte der vorhandenen Lichter, Himmel und Nebel – kein Shader-Neubau.
  // l = Ergebnis von gemeinsam/tageszeit.mjs licht(); Farben sRGB
  s.nebelF = 1; s.fb = 1; s.bew = 0.3; s.dunkel = 0; s.nachtStaerke = 1;
  const farbe = (c, a) => c.setRGB(a[0], a[1], a[2], THREE.SRGBColorSpace);
  // 24.12. Tageslicht draußen als Anteil eines klaren Mittags (1): danach richtet sich das Licht, das durch die Fenster in die Räume fällt (client/innenhaus.mjs)
  s.tagHell = 1; const tagHellRechnen = () => { s.tagHell = Math.max(0, Math.min(1, (s.basis.hemi + 0.8 * s.basis.sonne) / (1.35 + 0.8 * 1.9))); };
  s.lichtSetzen = l => {
    farbe(himmel, l.himmel); farbe(scene.fog.color, l.himmel);
    farbe(hemi.color, l.hemiOben); farbe(hemi.groundColor, l.hemiUnten); farbe(sonne.color, l.sonnenFarbe);
    s.basis.hemi = l.hemiI; s.basis.sonne = l.sonnenI; s.innenDunkel(innenF);
    SONNENRICHTUNG.set(l.richtung[0], l.richtung[1], l.richtung[2]);
    s.dunkel = l.dunkel; s.nachtStaerke = l.nachtStaerke; wolkenhimmel.licht(l, s.bew, s.regen ?? 0, s.sturm ?? 0); s.letztesLicht = l;
    // 0.98.0 Gregor: Bewölkung b – tags Himmel grauer und dunkler, Sonne schwächer, Umgebungslicht relativ stärker, alles entsättigt, Fernnebel näher; nachts unverändert (bt = Wirkung × Tag)
    if (SCHNEE && l.dunkel > 0) for (const c of [hemi.color, hemi.groundColor, sonne.color]) vergrauen(c, 0.62 * l.dunkel);   // 26.12. auf Schnee färbte das Nachtblau alles
    if (SCHNEE) { vergrauen(sonne.color, 0.6 * (1 - (l.warm ?? 0)) * (1 - l.dunkel)); s.basis.sonne *= 0.9; s.innenDunkel(innenF); }   // 26.12. Mittagssonne färbte den Schnee gelblich
    const bt = glattB(0.2, 0.95, s.bew) * (1 - l.dunkel);
    if (bt > 0.001) {
      vergrauen(himmel, 0.9 * bt); himmel.multiplyScalar(1 - 0.5 * bt); himmel.b *= 1 + 0.06 * bt; scene.fog.color.copy(himmel);   // 0.96.0 Gregor: schlechtes Wetter trüber und dunkler – Grau-Blau, deutlich weniger Licht
      vergrauen(hemi.color, 0.75 * bt); vergrauen(hemi.groundColor, 0.65 * bt); vergrauen(sonne.color, 0.8 * bt);
      s.basis.hemi *= 1 - 0.34 * bt; s.basis.sonne *= 1 - 0.94 * bt; s.innenDunkel(innenF);
    }
    const fb = bewoelkungF(s.bew, l.dunkel);   // 0.99.153 Paket K: dieselbe Rechnung wie die Weltsicht des Servers (gemeinsam/sichtweite.mjs)
    if (Math.abs(fb - s.fb) > 1e-3) { s.fb = fb; if (s.stufe) nebelSetzen(s.stufe); }
    if (s.regen || s.nebel) {
      const grau = Math.min(1, s.regen + s.nebel); vergrauen(himmel, grau * 0.9); himmel.multiplyScalar(1 - 0.3 * s.regen); scene.fog.color.copy(himmel);
      s.basis.hemi *= 1 - 0.15 * s.regen; s.basis.sonne *= 1 - 0.6 * grau; s.innenDunkel(innenF);
    }
    wolkenhimmel.sonne.material.opacity *= Math.max(0, 1 - 1.3 * (s.regen + s.nebel)) * (1 - glattB(0.35, 0.75, s.bew));   // 0.98.0 Gregor: bei bedeckt/trüb keine Sonnenscheibe
    kuppel?.licht({ himmel, sonne, richtung: SONNENRICHTUNG, sonneAktiv: l.sonneAktiv, dunkel: l.dunkel, bew: s.bew, warm: l.warm, nass: Math.min(1, s.regen + s.nebel), regen: s.regen, sturm: s.sturm ?? 0 }); if (kuppel) scene.fog.color.copy(kuppel.u.uHorizont.value);
    tagHellRechnen();
    if (Math.abs(l.nebelF - s.nebelF) > 1e-3) { s.nebelF = l.nebelF; if (s.stufe) nebelSetzen(s.stufe); }
  };
  // 25.12. Gregor: „Bei klarer Sicht verschwimmt alles zu früh in Nebel und Dunst“ – bei klarem Wetter beginnt der Fernnebel später und reicht bis ans Ende der geladenen Welt (× FERN_KLAR); das Verhältnis
  // nah/fern sagt dem Bodendunst (client/grafikbausteine.mjs), dass es klar ist. s.nebelFern (Meldung an den Server: so weit wird auf dich geschossen) bleibt wie bisher.
  const klarF = () => Math.max(0, 1 - s.regen - s.nebel) * glattB(0.6, 0.95, s.fb), FERN_KLAR = 0.45, NAH_KLAR = 0.55;
  const nebelSetzen = q => { q = s.minSicht > q.sicht ? { ...q, sicht: s.minSicht } : q; const kl = klarF(), nah = nebelNah(q.sicht, s); s.nebelFern = nebelFern(q.sicht, s); scene.fog.far = s.nebelFern * (1 + FERN_KLAR * kl * Math.max(0, (s.nebelF - 0.6) / 0.4)); scene.fog.near = nah + (scene.fog.far * NAH_KLAR - nah) * kl; if (s.minSicht) { scene.fog.near = Math.max(scene.fog.near, STAND_DUNST[0]); scene.fog.far = s.nebelFern = Math.max(scene.fog.far, STAND_DUNST[1]); } if (s.dro) { scene.fog.near = DRO_NEBEL; scene.fog.far = DRO_NEBEL * 3; } };   // 0.98.3 Drohnensicht: von oben kein Nebel, kein Dunst (client/grafikbausteine.mjs liest fogNear)
  // 13.12. Schießstand: die Kamera reicht bis ans Ende des Dunstes (sonst endete das Bild ohne Nebel hart bei 1,5 × Sichtweite der Grafikstufe, z. B. 600 m)
  const fernSetzen = q => { const f = Math.max(q.sicht * 1.5, s.minSicht ? STAND_DUNST[1] : 0); if (kamera.far !== f) { kamera.far = f; kamera.updateProjectionMatrix(); } };
  s.mindestSicht = m => { s.minSicht = m; if (s.stufe) { nebelSetzen(s.stufe); fernSetzen(s.stufe); } };   // 11.12. Schießstand: Nebel nicht vor m Metern (Ziele auf 400 m)
  s.drohneNebel = an => { an = !!an; if (an === !!s.dro) return; s.dro = an; if (s.stufe) nebelSetzen(s.stufe); };
  // 0.64.0 Wetter (client/wirkungen.mjs): Regen und Nebel je 0…1; Farben und Licht greifen mit der nächsten Lichtrechnung
  s.regen = 0; s.nebel = 0;
  s.wetterSetzen = (regen, nebel, b = s.bew, sturm = 0) => { if (Math.abs(sturm - (s.sturm ?? 0)) + Math.abs(regen - s.regen) + Math.abs(nebel - s.nebel) + Math.abs(b - s.bew) < 0.005) return; s.regen = regen; s.nebel = nebel; s.bew = b; s.sturm = sturm; if (s.stufe) nebelSetzen(s.stufe); if (s.letztesLicht) s.lichtSetzen(s.letztesLicht); };
  const grauton = new THREE.Color(), glattB = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const vergrauen = (c, f) => { const h = (c.r * 0.3 + c.g * 0.55 + c.b * 0.15); c.lerp(grauton.setRGB(h * 0.92, h * 0.95, h), f); };

  // 16.12. Winziges und ganz im Dunst Liegendes nicht zeichnen (client/fernweg.mjs)
  let bildHoehe = 1080; const bildMass = new THREE.Vector2();
  if (new URLSearchParams(location.search).get('fern') !== 'alt') { renderer.z3dFernWeg = (o, k) => k === kamera && unsichtbarFern(o, k, bildHoehe, scene.fog.far); renderer.z3dSchattenWeg = (o, k, l) => schattenWeg(o, k, l.shadow.mapSize.x); }
  s.groesse = () => { renderer.setSize(innerWidth, innerHeight, false); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); };
  // Grafikstufe anwenden (fest oder von der Automatik gewählt): nur Zahlen, kein Materialwechsel. Die Automatik lässt die Sonne immer Schattenwerfer sein und
  // legt die Schatten über den Takt still (schattenTakt 0: Karte einmal leer zeichnen, dann ruhen) – so baut kein Stufenwechsel Shader neu.
  let bildNr = 0, schattenLeer = false;
  const anwenden = q => {
    const px = Math.min(devicePixelRatio, q.pixel, SPAREN ? PIXEL_SPAR : Infinity);   // Sparmodus (Tablet, Handy): höchstens PIXEL_SPAR
    s.stufe = q; wolkenhimmel.mitWolken = q.wolken !== false; wolkenhimmel.sterneSetzen(q.wolken === false ? 0.5 : 1, px);   // schwächste Stufe: nur die Sonne
    renderer.setPixelRatio(px);
    if (sonne.shadow.mapSize.x !== q.schattenKarte) { sonne.shadow.map?.dispose(); sonne.shadow.map = null; sonne.shadow.mapSize.set(q.schattenKarte, q.schattenKarte); }
    const takt = sonne.castShadow ? q.schattenTakt : 1, leer = takt === 0;
    renderer.shadowMap.autoUpdate = takt === 1;
    if (leer !== schattenLeer) { schattenLeer = leer; Object.assign(sonne.shadow.camera, leer ? { near: 0.01, far: 0.02 } : { near: 1, far: 260 }); sonne.shadow.camera.updateProjectionMatrix(); }
    renderer.shadowMap.needsUpdate = true;
    nebelSetzen(q); fernSetzen(q);
    s.groesse(); s.nachbild.stufeSetzen(q.nach ?? 0);
    s.beiStufe?.(q);
  };
  // Teure Materialarten entschärfen (in der Messung zusammen gut ein Viertel der Rechenzeit und ein zweiter Durchgang über die ganze Szene):
  // 1. „transmission“ (Glas aus glTF, z. B. Scheiben eines Fahrzeugs): three.js zeichnet dafür alle undurchsichtigen Objekte ein zweites Mal in eine eigene Textur,
  //    sobald EIN solches Objekt im Bild ist, und bestimmt dabei für jedes Material zweimal je Bild das Programm neu → als einfaches durchsichtiges Glas zeichnen.
  // 2. durchsichtig + beidseitig: sonst zwei Durchgänge mit material.needsUpdate in jedem Bild → ein Durchgang genügt (Scheiben, Schilder, nahe Zombies).
  const einPass = o => {
    const m = o.material; if (!m) return;
    for (const x of Array.isArray(m) ? m : [m]) {
      if (x.transmission > 0) { x.transmission = 0; x.transparent = true; x.opacity = Math.min(x.opacity, 0.4); x.depthWrite = false; x.needsUpdate = true; }
      if (x.transparent && x.side === THREE.DoubleSide && !x.forceSinglePass) x.forceSinglePass = true;
    }
  };
  s.entschaerfen = () => scene.traverse(einPass);   // 9.12. vor dem Shader-Vorwärmen (spiel.mjs): sonst wärmte es das Glas mit „transmission“ vor und baute es beim ersten Bild am Stück neu
  s.beiStufe = null;   // spiel.mjs: Pflanzen, Zombies, Effekte an die Stufe anpassen
  s.regler = null; s.name = 'mittel';
  // name: 'auto' (Regler wählt aus AUTO_STUFEN) oder eine feste Stufe aus QUALITAET
  s.qualitaetSetzen = name => {
    if (name === 'auto') {
      const tablet = touchGeraet(); let start = SPAREN ? AUTO_STUFEN.length - 1 : tablet ? AUTO_START_TOUCH : AUTO_START;   // 0.99.141 Tablet/Handy (Sparmodus): ganz unten beginnen (weniger Kacheln beim Start), der Regler schaltet hoch
      if (!SPAREN) try { const g = localStorage.getItem(AUTO_MERK); if (g !== null && g !== '') start = Number(g); } catch { /* ohne Speicher */ }   // 0.99.247: war seit 0.99.141 versehentlich auskommentiert (gemerkte Stufe am PC)
      s.name = 'auto'; s.regler = new QualitaetsRegler(AUTO_STUFEN.length, start, tablet ? REGLER_TOUCH : {}); s.regler.grenze(s.bildGrenze ?? 0); sonne.castShadow = true; anwenden(AUTO_STUFEN[s.regler.stufe]);
    } else {
      s.name = QUALITAET[name] ? name : 'mittel'; s.regler = null; const u = s.name === 'ultra' || s.name === 'eigene', q = { ...QUALITAET[u && !ULTRA ? 'hoch' : s.name], ...(u && ULTRA && !TEIL.gras ? { gras: 1 } : null) };   // ohne Halme wieder die einzelnen Grasmodelle;   // Ultra erst nach dem Neuladen (client/ultra.mjs)
      sonne.castShadow = q.schatten; anwenden(festStufe(q));
    }
  };
  s.bildGrenzeSetzen = g => { s.bildGrenze = g; s.regler?.grenze(g); };   // 0.99.35 Bildbegrenzung: die Automatik richtet sich nach der Grenze
  s.autoStufeSetzen = n => { if (s.regler && AUTO_STUFEN[n]) anwenden(AUTO_STUFEN[s.regler.wechsel(n)]); };   // Prüfwerkzeuge: Stufe der Automatik von Hand
  s.stufenText = () => stufenText(s.name, s.regler?.stufe ?? 0);
  // Bild zeichnen: über die Nachbearbeitung, wenn die Stufe sie vorsieht (und Feuer im Bild ist bzw. immer auf „hoch“), sonst direkt. roh = Bilddauer in s, aus = Nachtsicht zeichnet selbst
  s.zeichnen = (roh = 0.016, aus = false) => { if (!s.nachbild.rendern(roh, s.feuerSicht, aus, s.weichSicht)) { renderer.render(scene, kamera); s.partikelZeichnen(); } };
  // vor jedem Bild: Schattentakt; messen = true (im Spiel): Bildzeit an den Regler, der bei Bedarf die Stufe wechselt. roh = echte Bilddauer in s
  s.vorBild = (roh, messen) => {
    bildNr++; bildHoehe = renderer.getDrawingBufferSize(bildMass).y; wolkenhimmel.aktualisieren(Math.min(roh, 0.5), kamera); kuppel?.aktualisieren(Math.min(roh, 0.5));
    if (bildNr % 150 === 1) scene.traverse(einPass);   // auch später Hinzugekommenes (nachgeladene Modelle, durchsichtig gewordene Zombies)
    if (sonne.castShadow && s.stufe.schattenTakt > 1 && bildNr % s.stufe.schattenTakt === 0) renderer.shadowMap.needsUpdate = true;
    if (!s.regler || !messen) return;
    const n = s.regler.messen(roh);
    if (n !== null) { anwenden(AUTO_STUFEN[n]); try { localStorage.setItem(AUTO_MERK, String(n)); } catch { /* ohne Speicher */ } }
  };
  // Schattenkarte folgt dem Spieler (auf Texelraster einrasten gegen Flimmern)
  const STAFFEL_FELDER = STAFFELN.map(q => q.halb), EIN_FELD = [SCHATTEN_AUSSCHNITT / 2];
  s.sonneFolgt = (x, y, z) => {
    feldSetzen(x, y, z, SONNENRICHTUNG, kaskaden ? STAFFEL_FELDER : EIN_FELD);
    if (kaskaden) { kaskaden.folgt(x, y, z, SONNENRICHTUNG); return; }
    const t = SCHATTEN_AUSSCHNITT / sonne.shadow.mapSize.x;
    sonne.target.position.set(Math.round(x / t) * t, y, Math.round(z / t) * t);
    sonne.position.copy(sonne.target.position).addScaledVector(SONNENRICHTUNG, 120);   // Richtung wandert mit der Tageszeit
  };
  addEventListener('resize', s.groesse);
  return s;
}
