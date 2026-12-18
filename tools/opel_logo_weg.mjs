// 18.12.2026 (Verkauf, Lizenzprüfung): Opel-Blitz aus der Fototextur von opel.glb und opel_lod.glb entfernen – Grill: die senkrechten Stäbe von oben
// darüberkopiert, Stoßstange: glatte Fläche von unten. Koordinaten in der 1024er-Textur (kleinere Texturen werden umgerechnet). Einmal ausführen:
// node tools/opel_logo_weg.mjs   (prüft vorher, ob es schon geschehen ist: Marke 'opelLogoWeg' in extras der Textur)
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const F = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/fahrzeuge');
const FLICKEN = [[958, 716, 30, 34, 958, 748], [928, 806, 30, 26, 928, 777]];   // [von x, von y, Breite, Höhe, nach x, nach y]
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
for (const name of ['opel.glb', 'opel_lod.glb']) {
  const doc = await io.read(path.join(F, name)), t = doc.getRoot().listTextures().find(t => (t.getSize()?.[0] ?? 0) >= 256 && t.getMimeType() === 'image/webp');
  if (!t) { console.log(name, 'keine Fototextur'); continue; }
  if (t.getExtras()?.opelLogoWeg) { console.log(name, 'schon erledigt'); continue; }
  const [W, H] = t.getSize(), k = W / 1024, bild = sharp(Buffer.from(t.getImage()));
  const teile = [];
  for (const [sx, sy, w, h, dx, dy] of FLICKEN) {
    const r = v => Math.round(v * k);
    teile.push({ input: await sharp(Buffer.from(t.getImage())).extract({ left: r(sx), top: r(sy), width: r(w), height: r(h) }).toBuffer(), left: r(dx), top: r(dy) });
  }
  const neu = await bild.composite(teile).webp({ quality: 88 }).toBuffer();
  t.setImage(new Uint8Array(neu)); t.setExtras({ ...t.getExtras(), opelLogoWeg: true });
  await io.write(path.join(F, name), doc); console.log(name, W + '×' + H, 'neu', neu.length, 'Byte');
}
