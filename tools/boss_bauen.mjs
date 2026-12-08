// Boss-Zombies (0.65.0) aus ~/code/zombi3d-quellen/sketchfab/boss bauen → zombi3d/client/modelle/figuren/boss_<art>.glb. Aufruf: node tools/boss_bauen.mjs
// Brocken: „monster juggernaut“ von sanyaork (CC BY 4.0). In der Quelle stehen Augen, Zähne und Zunge in anderen Maßeinheiten weit neben dem Körper → zurückskaliert.
// Dämon: „HellDemon Reborn“ von danielcr677/ArtistForge16 (CC BY 4.0), mit eigenen Bewegungen (umbenannt auf die Clipnamen des Spiels).
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, resample, textureCompress, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const Q = path.join(os.homedir(), 'code/zombi3d-quellen/sketchfab/boss'), AUS = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/modelle/figuren');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
await MeshoptDecoder.ready; await MeshoptEncoder.ready; await MeshoptSimplifier.ready;

// hoehe: Maß der Quelle (Skelettraum, Ruhehaltung) → Meter im Spiel
const BOSSE = {
  brocken: { datei: 'monster_juggernaut.glb', quelle: 14.5, boden: -1.0, hoehe: 2.5, anteil: 1, teile: { Object_9: 1 / 23.5, Object_11: 1 / 23.5, Object_13: 1 / 43, Object_15: 1 / 43 } },
  daemon: { datei: 'helldemon_reborn.glb', quelle: 2.32, boden: -0.006, hoehe: 3.1, anteil: 0.45, clips: { 'Armature|await x 2': 'Idle', 'Armature|WALKING': 'Walk', 'Armature|atack': 'Idle_Attack', 'Armature|dying': 'Death', 'Armature|Empowering': 'Eigen_Schrei' } },
};
for (const [art, b] of Object.entries(BOSSE)) {
  const doc = await io.read(path.join(Q, b.datei)), root = doc.getRoot(), szene = root.getDefaultScene() ?? root.listScenes()[0];
  for (const n of root.listNodes()) { n.setExtension('KHR_lights_punctual', null); if (/^Point/.test(n.getName())) n.dispose(); }
  for (const n of root.listNodes()) { const f = b.teile?.[n.getName()]; if (!f) continue; for (const p of n.getMesh().listPrimitives()) { const a = p.getAttribute('POSITION').clone(), v = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); a.setElement(i, v.map(c => c * f)); } p.setAttribute('POSITION', a); } }
  if (b.clips) for (const a of root.listAnimations()) { const neu = b.clips[a.getName()]; if (neu) a.setName(neu); else a.dispose(); }
  const s = b.hoehe / b.quelle, wurzel = doc.createNode('boss').setScale([s, s, s]).setTranslation([0, -b.boden * s, 0]);
  for (const k of szene.listChildren()) { szene.removeChild(k); wurzel.addChild(k); }
  szene.addChild(wurzel); szene.setExtras({ zombi3d: { fest: true, clipTempo: {} } });
  for (const m of root.listMaterials()) { if (m.getMetallicFactor() > 0.4) m.setMetallicFactor(0.4); m.setAlphaMode(m.getAlphaMode() === 'BLEND' ? 'OPAQUE' : m.getAlphaMode()); }
  await doc.transform(prune(), dedup(), weld(), ...(b.anteil < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: b.anteil, error: 0.005 })] : []), resample(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 80 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const ziel = path.join(AUS, `boss_${art}.glb`); await io.write(ziel, doc);
  const tri = root.listMeshes().reduce((n, m) => n + m.listPrimitives().reduce((k, p) => k + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);
  console.log(art, (fs.statSync(ziel).size / 1048576).toFixed(2), 'MB', Math.round(tri), 'Dreiecke', root.listAnimations().map(a => a.getName()).join(' '));
}
