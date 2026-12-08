// VRoid-Figur (VRM 0.x oder 1.0) → schlanke Zwischen-GLB für figur_bauen.mjs (Typ „vroid“), nach dem Vorbild von Susi (0.11.2); so sind die Helden von 0.12.0 entstanden.
// Aufruf: node vrm_vorab.mjs <ein.vrm> <aus.glb> [dreiecke=20000] [textur=1024]
// Ablauf: VRM-Erweiterungen fallen weg (Material bleibt bzw. wird KHR_materials_unlit, so sieht die Figur wie in VRoid aus) → Häute zu einer zusammengelegt
// → Dreiecke gezielt verringert: Gesicht (Netz „Face“) und Hände (Dreiecke an Hand-/Fingerknochen) bleiben unberührt, die Haare tragen die Hauptlast,
// der Körper den Rest → Texturen auf höchstens <textur> Kantenlänge, Normal-/Leucht-/Schattierkarten entfernt. Die Blickrichtung richtet basis.mjs aus dem Skelett aus.
import fs from 'node:fs';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRMaterialsUnlit } from '@gltf-transform/extensions';
import { prune, dedup } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const HAND = /_(Hand|Thumb\d|Index\d|Middle\d|Ring\d|Little\d)$/;
const HAAR_ANTEIL = 0.22, HAAR_MIN = 2500;   // Haare: auf rund ein Fünftel (Susi: 26 928 → 4 847), aber nie unter 2 500

export async function vrmVorab(ein, aus, ziel = 20000, textur = 1024) {
  await MeshoptSimplifier.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), log = io.getLogger?.(); void log;
  const doc = await io.readBinary(new Uint8Array(fs.readFileSync(ein))), root = doc.getRoot();
  // Häute zusammenlegen (VRoid schreibt je Netz eine Haut mit denselben Gelenken)
  const haeute = root.listSkins(), h0 = haeute[0], namen0 = h0.listJoints().map(j => j.getName()).join();
  for (const n of root.listNodes()) if (n.getSkin() && n.getSkin() !== h0) { if (n.getSkin().listJoints().map(j => j.getName()).join() !== namen0) throw new Error('Häute verschieden: ' + n.getName()); n.setSkin(h0); }
  for (const s of haeute.slice(1)) s.dispose();
  const gelenke = h0.listJoints().map(j => j.getName());
  // Material: unlit (VRM 1.0 bringt nur MToon mit), Nebenkarten weg
  const unlit = doc.createExtension(KHRMaterialsUnlit);
  for (const m of root.listMaterials()) {
    if (!m.getExtension('KHR_materials_unlit')) m.setExtension('KHR_materials_unlit', unlit.createUnlit());
    m.setNormalTexture(null).setEmissiveTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null).setEmissiveFactor([0, 0, 0]);
  }
  // Ältere VRoid-Fassungen schreiben je Haarsträhne ein eigenes Teilnetz (über 100 Zeichenaufrufe): Teilnetze mit gleichem Material und gleichen Attributen zu einem verbinden
  for (const m of root.listMeshes()) {
    const gruppen = new Map();
    for (const p of m.listPrimitives()) { if (p.listTargets().length || !p.getIndices()) continue; const k = root.listMaterials().indexOf(p.getMaterial()) + '|' + p.listSemantics().sort().join(); (gruppen.get(k) ?? gruppen.set(k, []).get(k)).push(p); }
    for (const g of gruppen.values()) {
      if (g.length < 2) continue; const erst = g[0], idx = []; let versatz = 0;
      const geteilt = g.every(p => p.getAttribute('POSITION') === erst.getAttribute('POSITION'));   // VRoid: alle Teilnetze greifen auf dieselben Eckpunkte zu → nur die Indizes aneinanderhängen
      for (const p of g) { for (const i of p.getIndices().getArray()) idx.push(i + versatz); if (!geteilt) versatz += p.getAttribute('POSITION').getCount(); }
      if (!geteilt) for (const sem of erst.listSemantics()) {
        const teile = g.map(p => p.getAttribute(sem)), A = teile[0].getArray().constructor, neu = new A(teile.reduce((n, t) => n + t.getArray().length, 0)); let o = 0;
        for (const t of teile) { neu.set(t.getArray(), o); o += t.getArray().length; }
        erst.setAttribute(sem, doc.createAccessor().setType(teile[0].getType()).setNormalized(teile[0].getNormalized()).setArray(neu).setBuffer(root.listBuffers()[0]));
      }
      erst.setIndices(doc.createAccessor().setType('SCALAR').setArray(Uint32Array.from(idx)).setBuffer(root.listBuffers()[0]));
      for (const p of g.slice(1)) { m.removePrimitive(p); p.dispose(); }
    }
  }
  // Dreiecke
  const zaehle = p => p.getIndices().getCount() / 3, netze = root.listMeshes();
  const art = m => /face/i.test(m.getName()) ? 'gesicht' : /hair/i.test(m.getName()) ? 'haar' : 'koerper';
  const summe = a => netze.filter(m => art(m) === a).flatMap(m => m.listPrimitives()).reduce((s, p) => s + zaehle(p), 0);
  const vor = { gesicht: summe('gesicht'), haar: summe('haar'), koerper: summe('koerper') };
  const istHand = p => {   // je Dreieck: hängt eine Ecke überwiegend an Hand oder Fingern?
    const J = p.getAttribute('JOINTS_0'), W = p.getAttribute('WEIGHTS_0'), n = J.getCount(), hv = new Uint8Array(n), j = [0, 0, 0, 0], w = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) { J.getElement(i, j); W.getElement(i, w); let s = 0; for (let k = 0; k < 4; k++) if (w[k] > 0 && HAND.test(gelenke[j[k]])) s += w[k]; hv[i] = s > 0.3 ? 1 : 0; }
    return hv;
  };
  const teile = netze.filter(m => art(m) === 'koerper').flatMap(m => m.listPrimitives()).map(p => {
    const idx = Uint32Array.from(p.getIndices().getArray()), hv = istHand(p), fest = [], frei = [];
    for (let i = 0; i < idx.length; i += 3) (hv[idx[i]] || hv[idx[i + 1]] || hv[idx[i + 2]] ? fest : frei).push(idx[i], idx[i + 1], idx[i + 2]);
    return { p, fest, frei };
  });
  const haende = teile.reduce((s, t) => s + t.fest.length / 3, 0), freiVor = teile.reduce((s, t) => s + t.frei.length / 3, 0);
  const haarZiel = Math.min(vor.haar, Math.max(HAAR_MIN, Math.round(vor.haar * HAAR_ANTEIL), ziel - vor.gesicht - vor.koerper));   // nur so weit kürzen wie nötig, höchstens auf HAAR_ANTEIL
  const freiZiel = Math.max(2000, ziel - vor.gesicht - haarZiel - haende), anteil = Math.min(1, freiZiel / freiVor);
  const einfach = (p, idx, n, sperren) => MeshoptSimplifier.simplify(Uint32Array.from(idx), Float32Array.from(p.getAttribute('POSITION').getArray()), 3, Math.max(3, Math.floor(n) * 3), 0.05, sperren ? ['LockBorder'] : [])[0];
  for (const m of netze) if (art(m) === 'haar') for (const p of m.listPrimitives()) { const a = p.getIndices().getArray(); if (haarZiel < vor.haar) p.getIndices().setArray(einfach(p, a, zaehle(p) * haarZiel / vor.haar, false)); }
  // Körper: nur die freien Dreiecke vereinfachen, Ränder (auch die Naht zum Handgelenk) bleiben stehen
  for (const t of teile) { if (anteil >= 0.98 || t.frei.length < 300) continue; const neu = einfach(t.p, t.frei, t.frei.length / 3 * anteil, true); t.p.getIndices().setArray(Uint32Array.from([...t.fest, ...neu])); }
  // Texturen
  for (const t of root.listTextures()) {
    const b = t.getImage(); if (!b) continue; const meta = await sharp(Buffer.from(b)).metadata();
    if (Math.max(meta.width, meta.height) > textur) t.setImage(new Uint8Array(await sharp(Buffer.from(b)).resize(textur, textur, { fit: 'inside' }).png().toBuffer())).setMimeType('image/png');
  }
  await doc.transform(prune(), dedup());
  await io.write(aus, doc);
  const nach = { gesicht: summe('gesicht'), haar: summe('haar'), koerper: summe('koerper') };
  const g = o => o.gesicht + o.haar + o.koerper;
  console.log(`${aus}: Dreiecke ${g(vor)} → ${g(nach)} (Gesicht ${nach.gesicht}, Haare ${vor.haar} → ${nach.haar}, Körper ${vor.koerper} → ${nach.koerper}, davon Hände ${haende}), ${gelenke.length} Gelenke, ${(fs.statSync(aus).size / 1e6).toFixed(1)} MB`);
}
if (process.argv[1].endsWith('vrm_vorab.mjs')) { const [, , ein, aus, d = '20000', t = '1024'] = process.argv; await vrmVorab(ein, aus, +d, +t); }
