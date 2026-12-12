// 10.12. Gregor: „die Weste im vorderen Bereich 2 cm weiter nach vorne dehnen“. Verformt die fertige client/modelle/ausruestung/b8_weste.glb (nach ausruestung_bauen,
// weste_backen und flagge_weg): Punkte vor der Mitte (z > AB) wandern nach vorn, ab AB + UEBERGANG um das volle Maß; Seiten und Rücken bleiben.
// Immer vom Original ausgehen: node tools/weste_dehnen.mjs <original.glb> [maß im Modell in m; 0.0333 = 2 cm am Soldaten, weil die Weste dort ≈ 0,6-fach sitzt]  (Original: zombi3d-quellen/figuren-original/b8_weste_vor_dehnen.glb)
// Der Client setzt die Weste nach ihrer Vorderkante (ausruestung.mjs lage): dort VERSATZ.z um das Maß erhöhen, sonst rückt der Rücken statt der Front.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const AUS = new URL('../zombi3d/client/modelle/ausruestung/b8_weste.glb', import.meta.url).pathname, AB = 0.01, UEBERGANG = 0.08;
const quelle = process.argv[2], mass = +(process.argv[3] ?? 0.02); if (!quelle) throw new Error('Original angeben');
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(quelle);
for (const n of doc.getRoot().listNodes()) {
  const m = n.getMesh(); if (!m) continue;
  const [, , tz] = n.getTranslation(), [, , sz] = n.getScale();
  for (const p of m.listPrimitives()) {
    const a = p.getAttribute('POSITION'), v = []; let max = -1, alt = -1;
    for (let i = 0; i < a.getCount(); i++) {
      a.getElement(i, v); const z = tz + sz * v[2]; alt = Math.max(alt, z); if (z <= AB) continue;
      const w = Math.min(1, (z - AB) / UEBERGANG), t = w * w * (3 - 2 * w);
      v[2] = (z + mass * t - tz) / sz; if (v[2] > 1) throw new Error('außerhalb der Quantisierung'); max = Math.max(max, v[2]); a.setElement(i, v);
    }
    console.log('Vorderkante', alt.toFixed(4), '→', (tz + sz * max).toFixed(4), 'm');
  }
}
await io.write(AUS, doc); console.log('geschrieben', AUS);
