// 0.99.152 Gregor 11.12. (Paket L4): Baumfarben natürlicher. Die Quaternius-Bäume (CommonTree_*, Pine_*) haben rotbraune „Redwood“-Stämme und neongrüne Blätter.
// Hier werden die Texturen in den fertigen glb-Dateien einmal umgefärbt (keine Laufzeitkosten): Rinde graubraun wie Fichte/Buche, Laub olivgrün und etwas
// gedämpft, Fichtennadeln dunkler und bläulicher. Idempotent (Textur-Extras z3dFarbe). Aufruf: node tools/pflanzen_farben.mjs
// Neu aus dem Kit bauen (tools/pflanzen_bauen.mjs) setzt die Farben zurück → danach dieses Werkzeug erneut laufen lassen.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const AUS = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/pflanzen');
export const BAEUME = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5', 'Pine_1', 'Pine_2', 'Pine_3'];
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const luma = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
// je Textur: Mischung aus Original und Grau mal Tönung
const REGELN = {
  rinde: { ein: 0.22, ton: [1.08, 0.97, 0.86], plus: [4, 3, 2], hell: 1.3 },     // Stamm: fast grau, leicht warm
  laub: { ein: 0.8, ton: [0.92, 0.9, 1.0], plus: [0, 0, 8], hell: 1.0 },          // Laubbäume: Olivgrün, gedämpft
  nadel: { ein: 0.8, ton: [0.9, 0.95, 1.1], plus: [0, 0, 10], hell: 0.95 },       // Fichte: dunkler, bläulicher
};
async function umfaerben(tex, regel) {
  const { data, info } = await sharp(Buffer.from(tex.getImage())).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2], l = luma(r, g, b);
    const m = [l + (r - l) * regel.ein, l + (g - l) * regel.ein, l + (b - l) * regel.ein];
    for (let k = 0; k < 3; k++) data[i + k] = Math.max(0, Math.min(255, m[k] * regel.ton[k] * regel.hell + regel.plus[k]));
  }
  tex.setImage(await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).webp({ quality: 88, alphaQuality: 100 }).toBuffer());
  tex.setMimeType('image/webp'); tex.setExtras({ ...tex.getExtras(), z3dFarbe: 1 });
}
for (const name of BAEUME) {
  const datei = path.join(AUS, name + '.glb'), doc = await io.read(datei); let n = 0;
  for (const t of doc.getRoot().listTextures()) {
    if (t.getExtras()?.z3dFarbe) continue;
    const art = /Bark/.test(t.getName()) ? 'rinde' : /Pine/.test(t.getName()) ? 'nadel' : 'laub';
    await umfaerben(t, REGELN[art]); n++;
  }
  if (n) { await io.write(datei, doc); console.log(name, n, 'Texturen umgefärbt'); } else console.log(name, 'schon umgefärbt');
}
