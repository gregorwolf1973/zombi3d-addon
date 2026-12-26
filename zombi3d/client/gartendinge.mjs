// Hintergärten zeichnen (Lage: gemeinsam/gartendinge.mjs): Gartenhaus, Wäschespinne, Terrassentisch mit Stühlen, Trampolin, Sandkasten, Komposter, Holzstapel – selbst aus
// einfachen Körpern gebaut (Farben je Eckpunkt), je Art EIN InstancedMesh; gezeichnet werden nur die Stücke in Sichtweite (alle paar Meter neu ausgewählt). Kulisse ohne Kollision.
// 0.99.150 Gregor 11.12.: „Panzer fährt durch ein Gartenhaus → plattgewalzt“ – kollision.gartenBruch (gemeinsam/moebelbruch.mjs; Server meldet mit Lage, client/zerstoerung.mjs):
// ein plattgewalztes Gartenhaus wird als Trümmerhaufen gezeichnet (Bretter, Dachhälften, Tür flach am Boden), alle anderen Gartendinge flach gedrückt.
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { gartenLagen, gartenBruchListe, ARTEN } from '../gemeinsam/gartendinge.mjs';
import { MoebelBruch } from '../gemeinsam/moebelbruch.mjs';
import { tankstellenBauen } from './tankstelle.mjs';
import { ReihenGaerten } from './reihengaerten.mjs';
import { zufall, HOLZTON, gartenhaus, gartenhausPlatt, komposter, holzstapel, waeschespinne, terrasse, TERRASSE_VAR, trampolin, sandkasten, gartenstapelTextur } from './gartenbau.mjs';
import { laube, dusche, beet, leine, bude } from './krimgarten.mjs';   // 25.12. Kertsch
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)
import { verschneit } from './schnee.mjs';   // 26.12. Wetrowsk

const PLATT_HOEHE = 0.12;   // 0.99.150 plattgewalzte Gartendinge (außer dem Gartenhaus): so viel ihrer Höhe bleibt
// Paket L2 (11.12.2026): Bauteile in client/gartenbau.mjs – Gartenhaus mit Stülpschalung (drei Holztöne je Garten), Lattenkomposter, Holzstapel mit Scheitenden, Wäschespinne (ein Teil mit Wäsche),
// Terrasse mit Monoblock-Stühlen (zwei Farbfassungen) und Schirm mit Bahnen. Je Art und Fassung ein oder zwei InstancedMesh (einfarbig / Holz mit Instanzfarbe / Scheitenden).
const ton = l => Math.floor(zufall(l.x * 7.13 + l.z * 3.37) * HOLZTON.length) % HOLZTON.length;   // Holzton je Ort fest
const hashA = l => zufall(l.x * 1.71 + l.z * 0.93 + 5);
const BAU = {
  gartenhaus: gartenhaus, waeschespinne: () => waeschespinne(false), waeschespinne_w: () => waeschespinne(true),
  terrasse: () => terrasse(4, TERRASSE_VAR[0]), terrasse_b: () => terrasse(4, TERRASSE_VAR[1]), terrasse2: () => terrasse(2, TERRASSE_VAR[0]), terrasse2_b: () => terrasse(2, TERRASSE_VAR[1]),
  trampolin, sandkasten, gartenhaus_platt: gartenhausPlatt, komposter, holzstapel, laube, dusche, beet, leine, bude,
};
// Fassungen: Name im BAU, Art in den Lagen, Auswahl je Lage; tint = Holzton per Instanzfarbe
const FASSUNGEN = [
  { bau: 'gartenhaus', art: 'gartenhaus', tint: true }, { bau: 'gartenhaus_platt', art: 'gartenhaus', platt: true, tint: true },
  { bau: 'waeschespinne', art: 'waeschespinne', wahl: l => hashA(l) >= 0.4 }, { bau: 'waeschespinne_w', art: 'waeschespinne', wahl: l => hashA(l) < 0.4 },
  { bau: 'terrasse', art: 'terrasse', wahl: l => hashA(l) < 0.5 }, { bau: 'terrasse_b', art: 'terrasse', wahl: l => hashA(l) >= 0.5 },
  { bau: 'terrasse2', art: 'terrasse2', wahl: l => hashA(l) < 0.5 }, { bau: 'terrasse2_b', art: 'terrasse2', wahl: l => hashA(l) >= 0.5 },
  { bau: 'trampolin', art: 'trampolin' }, { bau: 'sandkasten', art: 'sandkasten' }, { bau: 'komposter', art: 'komposter', tint: true }, { bau: 'holzstapel', art: 'holzstapel' }, { bau: 'laube', art: 'laube' }, { bau: 'dusche', art: 'dusche' }, { bau: 'beet', art: 'beet' }, { bau: 'leine', art: 'leine' }, { bau: 'bude', art: 'bude', tint: true },
];

export class GartenDarstellung {
  constructor({ scene, daten, sparsam = false, krieg = () => false }) {
    this.sicht = sparsam ? 70 : 140; this.ort = null; this.scene = scene;
    const g = daten.gelaende, lagen = daten.kollision?.gartenLagen ?? gartenLagen({ ringe: daten.grund, haeuser: Array.isArray(daten.hausInfo) ? daten.hausInfo : daten.hausInfo?.haeuser ?? [], strassen: daten.strassen, zaeune: daten.kollision?.zaeune ?? null, grenze: daten.grenze, halb: daten.meta, kollision: daten.kollision, hoehe: (x, z) => g.terrainAn(x, z) }, daten.kollision?.torFrei);
    this.lagen = lagen.map(l => ({ ...l, y: g.terrainAn(l.x, l.z) - 0.04, platt: false }));
    this.reihen = new ReihenGaerten({ scene, lagen: this.lagen, wege: daten.kollision?.zaeune?.reihen?.wege ?? [], gelaende: g, sparsam, krieg });   // 13.12. Reihenhaus-Gärten: Sichtschutz, Tor, Möbel, Markise, Carport, Wege (client/reihengaerten.mjs)
    this.tankstellen = tankstellenBauen({ scene, daten });   // Paket L2: Vordach, Zapfsäulen, Schaufensterfront (client/tankstelle.mjs)
    this.mat = texturieren(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), SP.auto, 0.6, 0.6); this.meshes = new Map(); this.matHolz = null; this.matStapel = null;
    const matFuer = grp => {
      if (grp === 'holz') { if (!this.matHolz) { const t = new THREE.TextureLoader().load('grafik/bretter_atlas.jpg'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.matHolz = new THREE.MeshLambertMaterial({ map: t, vertexColors: true, side: THREE.DoubleSide }); } return this.matHolz; }
      if (grp === 'stapel') return this.matStapel ??= new THREE.MeshLambertMaterial({ map: gartenstapelTextur(THREE), side: THREE.DoubleSide });
      return this.mat;
    };
    const farbe = new THREE.Color();
    for (const f of FASSUNGEN) {
      const liste = this.lagen.filter(l => l.art === f.art && (!f.wahl || f.wahl(l))); if (!liste.length) continue;
      const teile = BAU[f.bau](), gruppen = new Map();
      for (const g of teile) { const k = g.userData.grp ?? ''; (gruppen.get(k) ?? gruppen.set(k, []).get(k)).push(g); }
      for (const [grp, gs] of gruppen) {
        const im = new THREE.InstancedMesh(mergeGeometries(gs), matFuer(grp), liste.length), tint = f.tint && grp === 'holz';
        im.count = 0; im.frustumCulled = false; im.castShadow = (f.art === 'gartenhaus' || f.art === 'laube' || f.art === 'bude' || f.art === 'dusche') && !f.platt && grp !== 'stapel'; im.receiveShadow = true; verschneit(im.material); scene.add(im);
        this.meshes.set(f.bau + '/' + grp, { im, liste, platt: !!f.platt, tint, art: f.art });
      }
    }
    // 0.99.150 plattwalzen: Panzer/Lkw (gemeinsam/fahren.mjs moebelBruch, auch in der eigenen Vorhersage) und Server-Meldungen (client/zerstoerung.mjs) – Id = Index in this.lagen
    if (daten.kollision && this.lagen.length) {
      const gb = daten.kollision.gartenBruch = new MoebelBruch(gartenBruchListe(this.lagen));
      gb.binden(daten.kollision.hind, 'gid');   // 17.12. plattgewalzt → kein Hindernis mehr
      gb.hoerer.push(id => { if (id < 0) for (const l of this.lagen) l.platt = false; else if (this.lagen[id]) this.lagen[id].platt = true; if (this.ort) this.aktualisieren(this.ort.x, this.ort.z, true); });
    }
  }
  get instanzen() { let n = this.reihen?.instanzen ?? 0; for (const { im } of this.meshes.values()) n += im.count; return n; }
  aktualisieren(x, z, erzwingen = false) {
    if (!erzwingen && this.ort && Math.hypot(x - this.ort.x, z - this.ort.z) < 12) return;
    this.reihen?.aktualisieren(x, z, true);
    this.ort = { x, z }; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), s2 = this.sicht * this.sicht;
    const flach = new THREE.Vector3(1.04, PLATT_HOEHE, 1.04), farbe = new THREE.Color();
    for (const { im, liste, platt, tint } of this.meshes.values()) {
      let n = 0;
      for (const l of liste) {
        const dx = l.x - x, dz = l.z - z; if (dx * dx + dz * dz > s2) continue;
        const haus = l.art === 'gartenhaus'; if (haus && l.platt !== platt) continue;   // Gartenhaus: heil oder als Trümmer (eigenes Netz), die anderen flach gedrückt
        if (tint) { const h = HOLZTON[ton(l)]; im.setColorAt(n, farbe.setRGB(h[0], h[1], h[2], THREE.LinearSRGBColorSpace)); }
        q.setFromAxisAngle(Y, l.w); im.setMatrixAt(n++, M.compose(P.set(l.x, l.y, l.z), q, l.platt && !haus ? flach : S));
      }
      im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }
}
