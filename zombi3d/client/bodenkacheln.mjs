// Gelände je Weltkachel (0.36.0): Netz aus dem Höhenraster, Luftbild in zwei Schärfen (klein 512², fein 2048² nur in der Nähe; beide nur, wenn der Boden
// als Luftbild gezeigt wird) und die Maske der begehbaren Häuser (dort kein Gelände). Alle Kacheln teilen sich ein Shader-Programm; was sich je Kachel unterscheidet, steht in Uniforms und Texturen.
// Zwei Ebenen für den KachelPlan (gemeinsam/kacheln.mjs): `grund` und – darauf aufbauend – `fein`. Den gezeichneten Boden setzt client/gezeichnetboden.mjs
// über die Haken `beiKachel` (da, weg, schärfer) darauf.
import * as THREE from 'three';
import { maskeBauen, gelaendeMaske } from './innenschnitt.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { grabenLochAnwenden } from './graben.mjs';
import { verschneit } from './schnee.mjs';   // 26.12. Wetrowsk

// Bild laden und möglichst im Hintergrund dekodieren (dann kostet das Hochladen auf die Grafikkarte kaum Zeit)
export async function bildLaden(url) {
  if (typeof createImageBitmap === 'function') {
    const r = await fetch(url); if (!r.ok) throw new Error(url + ': HTTP ' + r.status);
    return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  }
  const b = new Image(); b.src = url; await b.decode(); return b;
}
// 0.99.25 Grafiklast: grobes Netz für ferne Kacheln auf denselben Punkten – Blöcke von bis zu GROB×GROB Zellen als Fächer um die Blockmitte (innen nur die Ecken,
// am Kachelrand jeder Punkt, damit an feine Nachbarn keine Risse kommen). Bei 125 Zellen je Seite etwa ein Sechstel der Dreiecke.
export const GROB = 4;
export function grobIndex(SEG, B = GROB) {
  const n = SEG + 1, I = [], id = (r, c) => r * n + c;
  for (let r0 = 0; r0 < SEG; r0 += B) for (let c0 = 0; c0 < SEG; c0 += B) {
    const r1 = Math.min(SEG, r0 + B), c1 = Math.min(SEG, c0 + B);
    if (r1 - r0 < 2 || c1 - c0 < 2) { for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) { const a = id(r, c), d = a + n; I.push(a, d, a + 1, a + 1, d, d + 1); } continue; }
    const m = id((r0 + r1) >> 1, (c0 + c1) >> 1), ring = [];   // Umlauf in derselben Drehrichtung wie das feine Netz (a, d, a+1: r wächst, dann c)
    const seite = (ra, ca, rb, cb, rand) => { const k = Math.max(Math.abs(rb - ra), Math.abs(cb - ca)); for (let i = 0; i < k; i++) if (rand || i === 0) ring.push(id(ra + (rb - ra) * i / k, ca + (cb - ca) * i / k)); };
    seite(r0, c0, r1, c0, c0 === 0); seite(r1, c0, r1, c1, r1 === SEG); seite(r1, c1, r0, c1, c1 === SEG); seite(r0, c1, r0, c0, r0 === 0);
    for (let i = 0; i < ring.length; i++) I.push(m, ring[i], ring[(i + 1) % ring.length]);
  }
  return I;
}
const frei = t => { if (!t) return; t.image?.close?.(); t.dispose(); };

export class Gelaendekacheln {
  constructor({ scene, renderer, daten, basis = 'welt/' }) {
    Object.assign(this, { scene, renderer, daten, basis });
    this.eintraege = new Map(); this.beiKachel = null; this.laub = null;   // laub: client/laubboden.mjs (LaubBoden), vom BodenWahl gesetzt
      // beiKachel: { luft() → wird das Luftbild gezeigt?, vor(t, fein) → Promise, da(e), weg(e), fein(e) }
    // Maske der begehbaren Häuser: aus den Umrissen (0.37.0: nicht aus den nachgeladenen Plänen – die Maske muss auch für ferne Kacheln stimmen)
    const ringe = daten.innenKacheln ? [...daten.innenKacheln.nrs].map(nr => daten.grund[nr]).filter(Boolean) : daten.innen ? daten.innen.haeuser.map(h => h.plan.ring) : null;
    this.plaene = ringe ? Raster.vonRingen(ringe, 1) : null;
    this.planVon = new Map((ringe ?? []).map(r => [r, { ring: r }]));
    // Platzhalter, solange (oder falls) kein Luftbild geladen ist – so bleibt es beim selben Shader-Programm
    this.leer = new THREE.DataTexture(new Uint8Array([95, 110, 75, 255]), 1, 1); this.leer.colorSpace = THREE.SRGBColorSpace; this.leer.needsUpdate = true;
    const luft = () => this.beiKachel?.luft() ?? true;
    const holen = async (t, fein) => (await Promise.all([luft() ? bildLaden(this.url(t, fein)) : null, this.beiKachel?.vor(t, fein), this.laub?.vor(t)]))[0];   // dabei rechnet der gezeichnete Boden schon im Hintergrund
    this.grund = { holen: t => holen(t, false), bauen: (t, bild) => this.bauen(t, bild), entladen: (e, t) => this.entladen(t.k) };
    this.fein = {
      holen: t => holen(t, true),
      bauen: (t, bild) => { const e = this.eintraege.get(t.k); e.nah = true; this.laub?.nah(t.k, true); e.netz.geometry.setIndex(e.fein); if (bild) this.setzeBild(e, true, bild); this.beiKachel?.fein(e); return e; },
      entladen: e => { e.nah = false; this.laub?.nah(e.t.k, false); e.netz.geometry.setIndex(e.grob); if (e.scharf) { e.luft.map = e.klein ?? this.leer; frei(e.scharf); e.scharf = null; } this.beiKachel?.fein(e); },
    };
  }
  url(t, fein) { return `${this.basis}luftbild_${t.i}_${t.j}${fein ? '' : '_klein'}.jpg`; }
  // stehende Geländenetze (Prüfwerkzeuge, Tests)
  get kacheln() { return [...this.eintraege.values()].map(e => e.netz); }
  // UV wie im Bild (Zeile 0 = Nord), ohne Spiegeln: so taugt ein ImageBitmap ohne weitere Wandlung
  textur(bild, aniso) { const t = new THREE.Texture(bild); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.needsUpdate = true; this.renderer.initTexture(t); return t; }   // sofort hochladen, nicht erst beim Zeichnen
  setzeBild(e, fein, bild) {
    const tx = this.textur(bild, fein ? 8 : 4), schl = fein ? 'scharf' : 'klein'; frei(e[schl]); e[schl] = tx;
    e.luft.map = e.scharf ?? e.klein;
  }
  // Luftbilder freigeben (gezeichneter Boden gewählt)
  luftFrei() { for (const e of this.eintraege.values()) { e.luft.map = this.leer; frei(e.klein); frei(e.scharf); e.klein = e.scharf = null; } }
  // fehlende Luftbilder der stehenden Kacheln laden (Umschalten auf „Luftbild“)
  async luftNachladen() {
    await Promise.all([...this.eintraege.values()].flatMap(e => [false, true].filter(fein => (fein ? e.nah && !e.scharf : !e.klein)).map(async fein => {
      try { const bild = await bildLaden(this.url(e.t, fein)); if (this.eintraege.get(e.t.k) === e && !(fein ? e.scharf || !e.nah : e.klein)) this.setzeBild(e, fein, bild); else bild.close?.(); }
      catch (f) { console.warn('Luftbild:', f.message); }
    })));
  }
  *bauen(t, bild) {   // in Häppchen (KachelPlan); erst am Ende kommt etwas in die Szene
    const { gelaende, meta } = this.daten, RAST = meta.raster, SEG = t.ka / RAST, n = SEG + 1;
    const P = new Float32Array(n * n * 3), UV = new Float32Array(n * n * 2), I = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const x = t.x0 + c * RAST, z = t.z0 + r * RAST, k = r * n + c;
      P.set([x, gelaende.grundAn ? gelaende.grundAn(x, z) : gelaende.terrainAn(x, z), z], k * 3); UV.set([c / SEG, r / SEG], k * 2);
    }
    for (let r = 0; r < SEG; r++) for (let c = 0; c < SEG; c++) { const a = r * n + c, d = a + n; I.push(a, d, a + 1, a + 1, d, d + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
    const fein = g.index, grob = new THREE.BufferAttribute(n * n < 65536 ? new Uint16Array(grobIndex(SEG)) : new Uint32Array(grobIndex(SEG)), 1);
    g.setIndex(grob);   // 0.99.25 fern grob (Normalen oben aus dem feinen Netz), nah fein: fein.bauen/entladen
    yield;
    const luft = verschneit(new THREE.MeshLambertMaterial({ map: this.leer }), { karte: true, seite: 0 });
    let maske = null;
    if (this.plaene) {
      const nah = this.plaene.bereich(t.x0 - 1, t.z0 - 1, t.x1 + 1, t.z1 + 1).map(r => this.planVon.get(r));
      maske = maskeBauen(nah, t); gelaendeMaske(luft, maske, t);
    }
    grabenLochAnwenden(luft);   // 12.12. Übungsgraben am Schießstand (client/graben.mjs): dort kein Gelände
    this.laub?.luftAnwenden(luft, t);   // 13.12. Laub auch auf dem Luftbild (client/laubboden.mjs)
    yield;
    if (maske) this.renderer.initTexture(maske);
    const netz = new THREE.Mesh(g, luft); netz.receiveShadow = true; this.scene.add(netz);
    const e = { t, netz, luft, klein: null, scharf: null, nah: false, maske, gez: null, fein, grob };
    if (bild) this.setzeBild(e, false, bild);
    this.eintraege.set(t.k, e); this.beiKachel?.da(e); return e;
  }
  entladen(k) {
    const e = this.eintraege.get(k); if (!e) return; this.eintraege.delete(k); this.laub?.weg(k);
    this.beiKachel?.weg(e);
    this.scene.remove(e.netz); e.netz.geometry.dispose(); frei(e.klein); frei(e.scharf);   // das Material nur vergessen (sein Shader-Programm bleibt für die nächste Kachel)
    if (e.maske) { e.maske.dispose(); e.maske.image.data = null; }
  }
}
