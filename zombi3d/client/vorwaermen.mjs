// Shader-Vorwärmen (0.46.0): Wer ein neues Material/Objekt in die Welt hängt, löst beim ersten Zeichnen den Bau (Kompilieren und Linken) eines Shader-Programms aus –
// auf dem Tablet (Adreno) 50–200 ms Ruckler. Hier wird jedes neue Objekt vor dem Zeichnen mit renderer.compileAsync (parallel, KHR_parallel_shader_compile) übersetzt
// und bleibt bis dahin unsichtbar (Ebene gewechselt, nicht .visible – das gehört den Modulen). Ist das Programm schon da (geklonte Zombies, Autos), ist das Versprechen sofort erfüllt und es vergeht kein Bild unsichtbar.
import * as THREE from 'three';

const VERSTECKT = 1 << 30, GRENZE_MS = 4000, HAEPPCHEN_MS = 8;
const instanzen = [];
const alsListe = m => Array.isArray(m) ? m : [m], KEINE = Object.freeze([]);

// Schlüssel der Programmvariante (Material-Instanz + die Objekteigenschaften, die den Shader ändern (Instanzen, Skelett, Farben je Ecke, Texturkoordinaten, Morphs)
function schluessel(o, m) {
  const a = o.geometry?.attributes ?? {};
  return m.uuid + '|' + (o.isInstancedMesh ? 'I' : '') + (o.isInstancedMesh && o.instanceColor ? 'C' : '') + (o.isSkinnedMesh ? 'S' : '') + (a.color ? 'c' : '') + (a.uv ? 'u' : '') + (a.uv1 ? 'v' : '')
    + (a.normal ? 'n' : '') + (a.tangent ? 't' : '') + (o.isLine ? 'L' : o.isPoints ? 'P' : '') + (o.geometry?.morphAttributes?.position ? 'M' : '') + (o.receiveShadow ? 'r' : '');
}

// wie renderer.compileAsync, aber selbst abgefragt: Wird ein Material entsorgt, während sein Programm noch baut (Figur oder Waffe gleich wieder weg), wirft
// compileAsync von three r160 in seiner Warteschleife („isReady“ von undefined) und das Versprechen wird nie erfüllt. Entsorgte Materialien gelten hier als fertig.
// ziel: 0.99.54 auch für dieses Zwischenbild übersetzen (Nachbearbeitung, client/nachbild.mjs: dort rechnet three mit linearer Ausgabe – eine eigene Programmvariante).
// Ohne das baute die Grafikkarte beim ersten Bild mit Nachbearbeitung (auf „mittel“ sobald Feuer zu sehen ist) alle sichtbaren Materialien neu: Hänger von Sekunden.
// nurZiel: 22.12. auf den Stufen mit dauernder Nachbearbeitung (Hoch, Ultra) wird die Welt nie direkt auf den Schirm gezeichnet – die Bildschirm-Fassung war dort
// umsonst (gemessen: 698 Programme übersetzt, 285 benutzt). Die Entscheidung trifft der Aufrufer.
export function uebersetzen(renderer, wurzel, kamera, szene = null, ziel = null, nurZiel = false) {
  const offen = ziel && nurZiel ? new Set() : renderer.compile(wurzel, kamera, szene);
  if (ziel) { const alt = renderer.getRenderTarget(); renderer.setRenderTarget(ziel); try { for (const m of renderer.compile(wurzel, kamera, szene)) offen.add(m); } finally { renderer.setRenderTarget(alt); } }
  return new Promise(fertig => {
    const pruefe = () => {
      for (const m of offen) { const p = renderer.properties.get(m).currentProgram; if (!p || p.isReady()) offen.delete(m); }
      if (offen.size) setTimeout(pruefe, 10); else fertig();
    };
    setTimeout(pruefe, 10);
  });
}

export class Vorwaermer {
  constructor(renderer, scene, kamera) {
    this.renderer = renderer; this.scene = scene; this.kamera = kamera; this.bekannt = new Set(); this.offen = 0; this.neu = 0; this.an = true; this.ziel = () => null; this.nurZiel = () => false;   // ziel: Zwischenbild der Nachbearbeitung (spiel.mjs)
    instanzen.push(this);
    if (THREE.Object3D.prototype.add.__z3dVorwaermen) return;
    const vorher = THREE.Object3D.prototype.add;
    THREE.Object3D.prototype.add = function (...objekte) {
      const r = vorher.apply(this, objekte);
      if (objekte.length) { let w = this; while (w.parent) w = w.parent; for (const v of instanzen) if (v.an && v.scene === w) for (const o of objekte) v.pruefe(o); }   // Welt und Ego-Szene getrennt
      return r;
    };
    THREE.Object3D.prototype.add.__z3dVorwaermen = true;
  }

  // Alles, was schon in der Szene hängt (auch Unsichtbares), einmal übersetzen und als bekannt merken (Ladebildschirm)
  async alles() {   // wartet (höchstens 20 s) bis alle Programme gelinkt sind; das Spiel hängt dabei nicht, die Ladeanzeige läuft weiter
    this.merke(this.scene);
    try { await Promise.race([uebersetzen(this.renderer, this.scene, this.kamera, null, this.ziel(), this.nurZiel()), new Promise(r => setTimeout(r, 20000))]); } catch { /* dann eben beim Zeichnen */ }
  }
  // 9.12. Gregor „Spiel starten dauert lange“: alles() läuft schon während der Heldenwahl (die Welt hängt dann schon in der Szene); nach dem Beitritt nur noch,
  // was seitdem dazukam (eigene Figur, Systeme), Objekt für Objekt – nicht noch einmal die ganze Welt durch renderer.compile
  async rest() { return this.stueckweise(false); }
  // 9.12. Gregor „Die Soldatenauswahl funktioniert erst nach einigen Sekunden“: renderer.compile über die ganze Welt hielt den Browser am Stück an (die Auswahl
  // reagierte nicht). Jetzt je Programmvariante nur ein Objekt, in Häppchen von höchstens HAEPPCHEN_MS, dazwischen kommt die Seite zum Zug (Klicks, Vorschau).
  // alle = true: auch schon Bekanntes (erster Durchlauf); false: nur, was seit dem letzten Mal dazukam
  // 22.12. gedrosselt: Unter Linux/OpenGL (Gregor) bekam die Grafikkarte alle ~450 Programme auf einmal und nahm bis zu 11 s nichts anderes an – die Auswahl stand. Mit
  // takt = { luft, gleichzeitig() } sind höchstens so viele Programme unterwegs, dazwischen zeichnet die Vorschau; stand(fertig, gesamt) für die Anzeige
  // ziel, nurZiel: 23.12. für ein anderes Zwischenbild übersetzen (Nachtsicht, spiel.mjs)
  async stueckweise(alle = true, { luft = null, gleichzeitig = () => Infinity, stand = null, ziel = this.ziel(), nurZiel = this.nurZiel() } = {}) {
    const je = new Map();
    // je Programmvariante ein Objekt, Sichtbares bevorzugt; auch Unsichtbares (wird es später gezeigt, baute die Grafikkarte sonst am Stück – Profil: 0,7 s für ein Programm)
    this.scene.traverse(o => { if (!o.material) return; for (const m of alsListe(o.material)) { const k = schluessel(o, m); if ((alle || !this.bekannt.has(k)) && (!je.has(k) || (!je.get(k).visible && o.visible))) je.set(k, o); } });
    this.merke(this.scene);
    const liste = [...new Set(je.values())], warten = []; let laufend = 0, fertig = 0, t0 = performance.now();
    for (const o of liste) {
      if (luft) await luft(); else if (performance.now() - t0 >= HAEPPCHEN_MS) { await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); }
      while (laufend >= gleichzeitig()) await new Promise(r => setTimeout(r, 8));
      if (!o.material) continue;
      const war = o.visible, kinder = o.children; o.visible = true; o.children = KEINE;   // renderer.compile geht nur durch Sichtbares; Kinder stehen selbst in der Liste; der Aufruf ist synchron, danach gleich zurück
      try { laufend++; warten.push(uebersetzen(this.renderer, o, this.kamera, this.scene, ziel, nurZiel).then(() => { laufend--; stand?.(++fertig, liste.length); })); } catch { laufend--; /* dann eben beim Zeichnen */ } finally { o.visible = war; o.children = kinder; }
    }
    await Promise.race([Promise.all(warten), new Promise(r => setTimeout(r, luft ? 120000 : 20000))]);
    return liste.length;
  }
  // die ganze Szene noch einmal für das Zwischenbild (sobald die Nachbearbeitung gebaut ist; was schon da ist, kostet nichts)
  zwischenbild() { const z = this.ziel(); if (!z) return; try { uebersetzen(this.renderer, this.scene, this.kamera, null, z, this.nurZiel()); } catch { /* dann eben beim Zeichnen */ } }
  merke(wurzel) { wurzel.traverse(o => { if (o.material) for (const m of alsListe(o.material)) this.bekannt.add(schluessel(o, m)); }); }

  pruefe(wurzel) {
    const neue = [];
    wurzel.traverse(o => { if (o.material) { let neuer = false; for (const m of alsListe(o.material)) { const k = schluessel(o, m); if (!this.bekannt.has(k)) { this.bekannt.add(k); neuer = true; } } if (neuer) neue.push(o); } });
    if (!neue.length) return;
    this.neu++;
    const alt = neue.map(o => o.layers.mask); for (const o of neue) o.layers.mask = VERSTECKT;
    let fertig = false;
    const zurueck = () => { if (fertig) return; fertig = true; this.offen--; neue.forEach((o, i) => { if (o.layers.mask === VERSTECKT) o.layers.mask = alt[i]; }); };
    this.offen++; const uhr = setTimeout(zurueck, this.grenzeMs ?? GRENZE_MS);   // 21.12. beim Laden länger (spiel.mjs): Gregor (OpenGL) brauchte je Shader ~3 s, nach 4 s kam alles ungeübersetzt ins Probebild
    try {
      // uebersetzen(Objekt, Kamera, Szene): Lichter und Nebel der Szene, Programme für die neuen Objekte; die Übersetzung läuft parallel, das Spiel zeichnet weiter
      const p = uebersetzen(this.renderer, wurzel, this.kamera, this.scene, this.ziel(), this.nurZiel());
      p.then(() => { clearTimeout(uhr); zurueck(); }, () => { clearTimeout(uhr); zurueck(); });
    } catch { clearTimeout(uhr); zurueck(); }
  }
}

// 22.12. Gregor: „Laden soll es möglichst viel schon vorab im Hintergrund“. Auch mit fertigen Shadern kostet das erste Zeichnen viel (Geometrie hochladen, erste Benutzung
// der Programme: der Treiber macht sie erst dann ganz fertig). Hier wird jedes Netz der Welt einmal klein in ein eigenes Bild gezeichnet, wenige je Schritt, mit den Lichtern,
// dem Nebel und dem Schatten der Welt (dieselben Programme). Die Welt selbst bleibt dabei unangetastet: Die Netze hängen nur für den Augenblick des Zeichnens unter einer Hilfsszene.
// (Ersetzt den Aufdecker vom 9.12., der die ganze Welt hinter der Auswahl Bild für Bild mitzeichnete.)
export async function vorzeichnen({ renderer, scene, kamera, ziel = true, luft, stand = null, gesehen = new WeakSet(), nurSichtbar = false }) {
  const liste = [], lichter = []; scene[nurSichtbar ? 'traverseVisible' : 'traverse'](o => { if (o.material && o.geometry && !gesehen.has(o)) liste.push(o); }); scene.traverseVisible(o => { if (o.isLight) lichter.push(o); });
  if (!liste.length) return 0;
  const hilf = new THREE.Scene(), gl = renderer.getContext(), sm = renderer.shadowMap, bild = ziel ? new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(64, 64) }) : null;
  hilf.matrixWorldAutoUpdate = false; const vier = new THREE.Vector4();
  // Teuer ist nicht das Netz, sondern das erste Zeichnen mit einem Programm (OpenGL: der Treiber übersetzt es dann ganz, 50–200 ms): davon je Schritt nur wenige
  let n = 6; const benutzt = new Set(), progVon = o => { for (const m of alsListe(o.material)) { const p = renderer.properties.get(m).currentProgram; if (p && !benutzt.has(p)) return p; } return null; };
  for (let i = 0; i < liste.length;) {
    await luft(true); const t0 = performance.now(), S = [], neuMax = luft.eilig?.() ? 8 : luft.ruht?.() ? 2 : 1; let neu = 0;
    while (i < liste.length && S.length < n) { const o = liste[i]; if (o.parent && o.material) { const p = progVon(o); if (p) { if (neu >= neuMax) break; neu++; benutzt.add(p); } S.push(o); } i++; }
    const alt = S.map(o => [o.visible, o.frustumCulled, o.children, o.count, o.layers.mask]), fern = renderer.z3dFernWeg, vorZiel = renderer.getRenderTarget(), autoS = sm.autoUpdate, netto = renderer.info.autoReset;
    for (const o of S) { o.visible = true; o.frustumCulled = false; o.children = KEINE; o.layers.mask = kamera.layers.mask; if (o.isInstancedMesh && !o.count) o.count = 1; gesehen.add(o); }
    hilf.fog = scene.fog; hilf.environment = scene.environment; hilf.children = [...lichter, ...S];
    try {
      renderer.z3dFernWeg = null; sm.autoUpdate = false; sm.needsUpdate = true; for (const l of lichter) if (l.castShadow && l.shadow) l.shadow.needsUpdate = true;
      renderer.setRenderTarget(bild); if (!bild) { renderer.getViewport(vier); renderer.setViewport(0, 0, 64, 64); }
      renderer.render(hilf, kamera);
    } catch { /* dann eben beim ersten Bild */ } finally {
      S.forEach((o, k) => { [o.visible, o.frustumCulled, o.children, , o.layers.mask] = alt[k]; if (o.isInstancedMesh && !alt[k][3]) o.count = alt[k][3]; });
      hilf.children = []; renderer.z3dFernWeg = fern; if (!bild) renderer.setViewport(vier); renderer.setRenderTarget(vorZiel); sm.autoUpdate = autoS; renderer.info.autoReset = netto;
    }
    // warten, bis die Grafikkarte durch ist: sonst staut sich die Arbeit dort und die Vorschau steht
    const zaun = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (zaun) { gl.flush(); const bis = performance.now() + 3000; while (gl.getSyncParameter(zaun, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() < bis) await new Promise(r => setTimeout(r, 3)); gl.deleteSync(zaun); }
    const ms = performance.now() - t0, soll = luft.eilig?.() ? 90 : luft.ruht?.() ? 50 : 24; n = Math.max(1, Math.min(80, Math.round(n * Math.min(2, Math.max(0.3, soll / Math.max(1, ms))))));
    stand?.(Math.min(i, liste.length), liste.length);
  }
  for (const l of lichter) if (l.castShadow && l.shadow) l.shadow.needsUpdate = true; sm.needsUpdate = true;   // die Schattenkarten zeigen noch das letzte Häppchen
  bild?.dispose(); return liste.length;
}

// 21.12. Gregor (Linux-Chrome, OpenGL): Das erste Probebild hinter dem Ladebild stand 14,8 s still – es übersetzte rund 100 Programme am Stück, die renderer.compile nicht
// kennt. Größter Teil: die Schatten-Fassungen (Tiefenmaterial je Objektart, Seite, Textur/Alphatest) und die Durchgänge der Nachbearbeitung. Beide hier vorab im Hintergrund
// anstoßen (KHR_parallel_shader_compile); der Aufrufer wartet danach auf alle Programme (client/grafikstand.mjs fertigAbwarten, mit Anzeige).
const tiefenSchluessel = (o, m) => schluessel(o, m) + '|' + m.side + (m.map ? 'm' : '') + (m.alphaMap ? 'a' : '') + (m.alphaTest > 0 ? 't' : '') + (m.displacementMap ? 'd' : '') + (m.clippingPlanes?.length ?? 0) + (m.clipShadows ? 'k' : '');
function programmeVon(renderer, materialien, ziel) {
  for (const m of materialien) { const p = renderer.properties.get(m).currentProgram; if (p) ziel.add(p); }
}
// Schatten: je schattenwerfendem Netz das Tiefenmaterial, das three im Schatten-Durchgang nehmen wird (lib/three.module.js z3dTiefenMaterial), mit den Lichtern der Szene in ein Bildziel übersetzen
// takt wie bei stueckweise: höchstens gleichzeitig() Programme unterwegs
const offeneProgs = progs => { let n = 0; for (const p of progs) { let ok = true; try { ok = p.isReady(); } catch { /* entsorgt */ } if (!ok) n++; } return n; };
export async function schattenUebersetzen(renderer, scene, kamera, progs = new Set(), { luft = null, gleichzeitig = () => Infinity } = {}) {
  const sm = renderer.shadowMap; if (!sm.enabled || !sm.z3dTiefenMaterial) return progs;
  const arten = new Map(); scene.traverseVisible(o => { if (o.isLight && o.castShadow) arten.set(o.isPointLight ? 'p' : 'd', o); });
  if (!arten.size) return progs;
  const ziel = new THREE.WebGLRenderTarget(1, 1), gesehen = new Set(), liste = []; scene.traverse(o => { if (o.castShadow && o.material && (o.isMesh || o.isLine || o.isPoints)) liste.push(o); });
  for (const o of liste) {
    if (luft) await luft(); if (!o.material) continue;
    for (const l of arten.values()) {
      const mat = o.material, kinder = o.children;
      const tm = alsListe(mat).map(m => sm.z3dTiefenMaterial(o, m, l)), k = tm.map(m => tiefenSchluessel(o, m)).join(',');
      if (gesehen.has(k)) continue; gesehen.add(k);
      while (gleichzeitig() < Infinity && offeneProgs(progs) >= gleichzeitig()) await new Promise(r => setTimeout(r, 8));
      const alt = renderer.getRenderTarget(), nebel = scene.fog; renderer.setRenderTarget(ziel); scene.fog = null;   // der Schatten-Durchgang zeichnet ohne Szene (three: _emptyScene), also ohne Nebel – sonst eine andere Programmvariante
      const tm2 = alsListe(mat).map(m => sm.z3dTiefenMaterial(o, m, l));   // three teilt Tiefenmaterialien: nach dem Warten neu einstellen
      o.material = Array.isArray(mat) ? tm2 : tm2[0]; o.children = KEINE;   // nur dieses Netz, nicht seine Kinder mit ihren eigenen Materialien
      try { programmeVon(renderer, renderer.compile(o, kamera, scene), progs); } catch { /* dann eben im Schatten-Durchgang */ } finally { o.material = mat; o.children = kinder; scene.fog = nebel; renderer.setRenderTarget(alt); }
    }
  }
  ziel.dispose(); return progs;
}
// Vollbild-Durchgänge (Nachbearbeitung): liste = [[material, netz des Vollbild-Dreiecks, bildziel]]; ohne Lichter, wie FullScreenQuad sie zeichnet
const _ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
export function durchgaengeUebersetzen(renderer, liste, progs = new Set()) {
  const alt = renderer.getRenderTarget();
  for (const [m, netz, ziel] of liste) {
    if (!m || !netz) continue;
    const vor = netz.material; netz.material = m;
    try { renderer.setRenderTarget(ziel ?? null); programmeVon(renderer, renderer.compile(netz, _ortho), progs); } catch { /* dann eben beim ersten Bild */ } finally { netz.material = vor; }
  }
  renderer.setRenderTarget(alt);
  return progs;
}
export async function programmeAbwarten(progs, maxMs = 120000) {
  const bis = performance.now() + maxMs;
  while (performance.now() < bis) {
    let offen = 0; for (const p of progs) { let ok = true; try { ok = p.isReady(); } catch { /* entsorgt */ } if (!ok) offen++; }
    if (!offen) return; await new Promise(r => setTimeout(r, 50));
  }
}
