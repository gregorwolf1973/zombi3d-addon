// Shader-Vorwärmen (0.46.0): Wer ein neues Material/Objekt in die Welt hängt, löst beim ersten Zeichnen den Bau (Kompilieren und Linken) eines Shader-Programms aus –
// auf dem Tablet (Adreno) 50–200 ms Ruckler. Hier wird jedes neue Objekt vor dem Zeichnen mit renderer.compileAsync (parallel, KHR_parallel_shader_compile) übersetzt
// und bleibt bis dahin unsichtbar (Ebene gewechselt, nicht .visible – das gehört den Modulen). Ist das Programm schon da (geklonte Zombies, Autos), ist das Versprechen sofort erfüllt und es vergeht kein Bild unsichtbar.
import * as THREE from 'three';

const VERSTECKT = 1 << 30, GRENZE_MS = 4000, HAEPPCHEN_MS = 8, SCHRITTE = 60;
const instanzen = [];
const alsListe = m => Array.isArray(m) ? m : [m];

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
export function uebersetzen(renderer, wurzel, kamera, szene = null, ziel = null) {
  const offen = renderer.compile(wurzel, kamera, szene);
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
    this.renderer = renderer; this.scene = scene; this.kamera = kamera; this.bekannt = new Set(); this.offen = 0; this.neu = 0; this.an = true; this.ziel = () => null;   // ziel: Zwischenbild der Nachbearbeitung (spiel.mjs)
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
    try { await Promise.race([uebersetzen(this.renderer, this.scene, this.kamera, null, this.ziel()), new Promise(r => setTimeout(r, 20000))]); } catch { /* dann eben beim Zeichnen */ }
  }
  // 9.12. Gregor „Spiel starten dauert lange“: alles() läuft schon während der Heldenwahl (die Welt hängt dann schon in der Szene); nach dem Beitritt nur noch,
  // was seitdem dazukam (eigene Figur, Systeme), Objekt für Objekt – nicht noch einmal die ganze Welt durch renderer.compile
  async rest() { return this.stueckweise(false); }
  // 9.12. Gregor „Die Soldatenauswahl funktioniert erst nach einigen Sekunden“: renderer.compile über die ganze Welt hielt den Browser am Stück an (die Auswahl
  // reagierte nicht). Jetzt je Programmvariante nur ein Objekt, in Häppchen von höchstens HAEPPCHEN_MS, dazwischen kommt die Seite zum Zug (Klicks, Vorschau).
  // alle = true: auch schon Bekanntes (erster Durchlauf); false: nur, was seit dem letzten Mal dazukam
  async stueckweise(alle = true) {
    const je = new Map();
    // je Programmvariante ein Objekt, Sichtbares bevorzugt; auch Unsichtbares (wird es später gezeigt, baute die Grafikkarte sonst am Stück – Profil: 0,7 s für ein Programm)
    this.scene.traverse(o => { if (!o.material) return; for (const m of alsListe(o.material)) { const k = schluessel(o, m); if ((alle || !this.bekannt.has(k)) && (!je.has(k) || (!je.get(k).visible && o.visible))) je.set(k, o); } });
    this.merke(this.scene);
    const liste = [...new Set(je.values())], warten = [];
    for (let i = 0; i < liste.length;) {
      const t0 = performance.now();
      while (i < liste.length && performance.now() - t0 < HAEPPCHEN_MS) {
        const o = liste[i++], war = o.visible; o.visible = true;   // renderer.compile geht nur durch Sichtbares; der Aufruf selbst ist synchron, danach gleich zurück
        try { warten.push(uebersetzen(this.renderer, o, this.kamera, this.scene, this.ziel())); } catch { /* dann eben beim Zeichnen */ } finally { o.visible = war; }
      }
      await new Promise(r => setTimeout(r, 0));
    }
    await Promise.race([Promise.all(warten), new Promise(r => setTimeout(r, 20000))]);
    return liste.length;
  }
  // die ganze Szene noch einmal für das Zwischenbild (sobald die Nachbearbeitung gebaut ist; was schon da ist, kostet nichts)
  zwischenbild() { const z = this.ziel(); if (!z) return; try { uebersetzen(this.renderer, this.scene, this.kamera, null, z); } catch { /* dann eben beim Zeichnen */ } }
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
      const p = uebersetzen(this.renderer, wurzel, this.kamera, this.scene, this.ziel());
      p.then(() => { clearTimeout(uhr); zurueck(); }, () => { clearTimeout(uhr); zurueck(); });
    } catch { clearTimeout(uhr); zurueck(); }
  }
}

// 9.12. Gregor „Die Soldatenauswahl funktioniert erst nach einigen Sekunden“: auch mit vorgewärmten Shadern kostet das erste Bild der ganzen Welt am Stück viel
// (Profil lokal 1,5 s: Geometrie hochladen ~50 %, erste Benutzung der Programme ~26 %, Texturen ~13 %). Hinter dem Startbildschirm kommt die Welt darum gestaffelt ins Bild:
// alle Objekte zunächst auf der Versteck-Ebene (wie beim Vorwärmen, .visible gehört den Modulen), je Bild ein fester Teil dazu.
export class Aufdecker {
  constructor(scene) {
    this.liste = []; this.i = 0; this.n = 32;
    scene.traverse(o => { if (o.material && o.layers.mask !== VERSTECKT) { this.liste.push([o, o.layers.mask]); o.layers.mask = VERSTECKT; } });
  }
  get fertig() { return this.i >= this.liste.length; }
  // ms: wie lange das letzte Bild brauchte (null: unbekannt)
  schritt(ms = null) {
    if (this.fertig) return;
    if (ms !== null) this.n = Math.max(16, Math.ceil(this.liste.length / SCHRITTE));   // feste Schritte: in etwa SCHRITTE Bildern ist alles da (an der Bilddauer gemessen schrumpfte es bei langsamer Grafik und wurde nie fertig)
    const bis = Math.min(this.liste.length, this.i + this.n);
    for (; this.i < bis; this.i++) { const [o, m] = this.liste[this.i]; if (o.layers.mask === VERSTECKT) o.layers.mask = m; }
  }
  alle() { this.n = Infinity; this.schritt(); }
}

// 21.12. Gregor (Linux-Chrome, OpenGL): Das erste Probebild hinter dem Ladebild stand 14,8 s still – es übersetzte rund 100 Programme am Stück, die renderer.compile nicht
// kennt. Größter Teil: die Schatten-Fassungen (Tiefenmaterial je Objektart, Seite, Textur/Alphatest) und die Durchgänge der Nachbearbeitung. Beide hier vorab im Hintergrund
// anstoßen (KHR_parallel_shader_compile); der Aufrufer wartet danach auf alle Programme (client/grafikstand.mjs fertigAbwarten, mit Anzeige).
const tiefenSchluessel = (o, m) => schluessel(o, m) + '|' + m.side + (m.map ? 'm' : '') + (m.alphaMap ? 'a' : '') + (m.alphaTest > 0 ? 't' : '') + (m.displacementMap ? 'd' : '') + (m.clippingPlanes?.length ?? 0) + (m.clipShadows ? 'k' : '');
function programmeVon(renderer, materialien, ziel) {
  for (const m of materialien) { const p = renderer.properties.get(m).currentProgram; if (p) ziel.add(p); }
}
// Schatten: je schattenwerfendem Netz das Tiefenmaterial, das three im Schatten-Durchgang nehmen wird (lib/three.module.js z3dTiefenMaterial), mit den Lichtern der Szene in ein Bildziel übersetzen
export function schattenUebersetzen(renderer, scene, kamera, progs = new Set()) {
  const sm = renderer.shadowMap; if (!sm.enabled || !sm.z3dTiefenMaterial) return progs;
  const arten = new Map(); scene.traverseVisible(o => { if (o.isLight && o.castShadow) arten.set(o.isPointLight ? 'p' : 'd', o); });
  if (!arten.size) return progs;
  const ziel = new THREE.WebGLRenderTarget(1, 1), alt = renderer.getRenderTarget(), gesehen = new Set(), nebel = scene.fog;
  renderer.setRenderTarget(ziel); scene.fog = null;   // der Schatten-Durchgang zeichnet ohne Szene (three: _emptyScene), also ohne Nebel – sonst eine andere Programmvariante
  try {
    scene.traverse(o => {
      if (!o.castShadow || !o.material || !(o.isMesh || o.isLine || o.isPoints)) return;
      for (const l of arten.values()) {
        const mat = o.material, kinder = o.children;
        const tm = alsListe(mat).map(m => sm.z3dTiefenMaterial(o, m, l)), k = tm.map(m => tiefenSchluessel(o, m)).join(',');
        if (gesehen.has(k)) continue; gesehen.add(k);
        o.material = Array.isArray(mat) ? tm : tm[0]; o.children = [];   // nur dieses Netz, nicht seine Kinder mit ihren eigenen Materialien
        try { programmeVon(renderer, renderer.compile(o, kamera, scene), progs); } catch { /* dann eben im Schatten-Durchgang */ } finally { o.material = mat; o.children = kinder; }
      }
    });
  } finally { scene.fog = nebel; renderer.setRenderTarget(alt); ziel.dispose(); }
  return progs;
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
