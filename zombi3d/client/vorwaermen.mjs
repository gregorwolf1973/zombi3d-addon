// Shader-Vorwärmen (0.46.0): Wer ein neues Material/Objekt in die Welt hängt, löst beim ersten Zeichnen den Bau (Kompilieren und Linken) eines Shader-Programms aus –
// auf dem Tablet (Adreno) 50–200 ms Ruckler. Hier wird jedes neue Objekt vor dem Zeichnen mit renderer.compileAsync (parallel, KHR_parallel_shader_compile) übersetzt
// und bleibt bis dahin unsichtbar (Ebene gewechselt, nicht .visible – das gehört den Modulen). Ist das Programm schon da (geklonte Zombies, Autos), ist das Versprechen sofort erfüllt und es vergeht kein Bild unsichtbar.
import * as THREE from 'three';

const VERSTECKT = 1 << 30, GRENZE_MS = 4000;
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
export function uebersetzen(renderer, wurzel, kamera, szene = null) {
  const offen = renderer.compile(wurzel, kamera, szene);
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
    this.renderer = renderer; this.scene = scene; this.kamera = kamera; this.bekannt = new Set(); this.offen = 0; this.neu = 0; this.an = true;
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
    try { await Promise.race([uebersetzen(this.renderer, this.scene, this.kamera), new Promise(r => setTimeout(r, 20000))]); } catch { /* dann eben beim Zeichnen */ }
  }
  merke(wurzel) { wurzel.traverse(o => { if (o.material) for (const m of alsListe(o.material)) this.bekannt.add(schluessel(o, m)); }); }

  pruefe(wurzel) {
    const neue = [];
    wurzel.traverse(o => { if (o.material) { let neuer = false; for (const m of alsListe(o.material)) { const k = schluessel(o, m); if (!this.bekannt.has(k)) { this.bekannt.add(k); neuer = true; } } if (neuer) neue.push(o); } });
    if (!neue.length) return;
    this.neu++;
    const alt = neue.map(o => o.layers.mask); for (const o of neue) o.layers.mask = VERSTECKT;
    let fertig = false;
    const zurueck = () => { if (fertig) return; fertig = true; this.offen--; neue.forEach((o, i) => { if (o.layers.mask === VERSTECKT) o.layers.mask = alt[i]; }); };
    this.offen++; const uhr = setTimeout(zurueck, GRENZE_MS);
    try {
      // uebersetzen(Objekt, Kamera, Szene): Lichter und Nebel der Szene, Programme für die neuen Objekte; die Übersetzung läuft parallel, das Spiel zeichnet weiter
      const p = uebersetzen(this.renderer, wurzel, this.kamera, this.scene);
      p.then(() => { clearTimeout(uhr); zurueck(); }, () => { clearTimeout(uhr); zurueck(); });
    } catch { clearTimeout(uhr); zurueck(); }
  }
}
