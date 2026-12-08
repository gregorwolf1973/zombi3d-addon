// Romy, Greta (0.23.0): zwei Soldatinnen – Auswahl, GLB (Gelenke, Clips, Dreiecke, WebP-Texturen, Helm), Handpunkte, Lauftempo, Credits, Mixamo-Clips (falls vorhanden),
// dazu die Bausteine des Baus (tools/echt/gewichte.mjs, atlas.mjs): Gewichtsübertragung, Glättung, neue Texturlage
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HELDEN, HELDEN_SOLDATINNEN, HELDEN_STANDARD, heldenAuswahl } from '../gemeinsam/regeln.mjs';
import { transferWeights, buildAdjacency, smoothWeights, topFour, paintUV } from '../../tools/echt/gewichte.mjs';
import { TriGrid, unwrapByProjection, backen } from '../../tools/echt/atlas.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), CLIENT = path.join(hier, '..', 'client');
const glb = d => { const b = fs.readFileSync(d); return { j: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), bytes: b.length }; };
const json = n => JSON.parse(fs.readFileSync(path.join(CLIENT, 'daten', n), 'utf8'));

test('Soldatinnen: in der Standardauswahl, gültig für den Server, mit Anzeigenamen', () => {
  assert.deepEqual(HELDEN_SOLDATINNEN, ['romy', 'greta']);
  for (const h of HELDEN_SOLDATINNEN) assert.ok(HELDEN.includes(h) && HELDEN_STANDARD.includes(h) && heldenAuswahl('').includes(h), h);
  const namen = fs.readFileSync(path.join(CLIENT, '..', 'gemeinsam', 'regeln.mjs'), 'utf8');   // Anzeigenamen stehen seit dem Umzug in HELDEN_NAMEN
  for (const h of HELDEN_SOLDATINNEN) assert.ok(new RegExp(`${h}: '${h[0].toUpperCase()}${h.slice(1)}'`).test(namen), h + ' hat einen Anzeigenamen');
});

test('Soldatinnen: GLB mit Mixamo-Gelenken, Clips, Handlage; höchstens 25 000 Dreiecke, unter 1,5 MB, Texturen WebP bis 1024', () => {
  for (const h of HELDEN_SOLDATINNEN) {
    const { j, bytes } = glb(path.join(CLIENT, 'modelle', 'figuren', h + '.glb')), namen = new Set(j.nodes.map(n => n.name));
    for (const n of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot',
      'LeftHandIndex1', 'LeftHandMiddle1', 'LeftHandPinky1', 'RightHandIndex1', 'RightHandMiddle1', 'RightHandPinky1', 'LeftHandThumb1', 'RightHandThumb1']) assert.ok(namen.has(n), `${h}: Knochen ${n}`);
    const clips = new Set(j.animations.map(a => a.name)); for (const c of ['Idle', 'Idle_Gun', 'Walk', 'Run', 'Walk_Gun', 'Run_Gun', 'Punch', 'HitReact', 'Death', 'Duck']) assert.ok(clips.has(c), `${h}: Clip ${c}`);
    const tris = j.meshes.flatMap(m => m.primitives).reduce((s, p) => s + j.accessors[p.indices].count / 3, 0);
    assert.ok(tris > 15000 && tris <= 25000, `${h}: ${tris} Dreiecke`); assert.ok(bytes < 1.5 * 1024 * 1024, `${h}: ${bytes} Bytes`);
    assert.ok(j.scenes[0].extras?.zombi3d?.hand, h + ': Handlage im GLB'); assert.equal(j.scenes[0].extras.zombi3d.fest, true);
    assert.ok(j.images.length >= 1 && j.images.every(b => b.mimeType === 'image/webp'), h + ': Texturen als WebP');
    for (const p of j.meshes.flatMap(m => m.primitives)) assert.ok(p.attributes.JOINTS_0 !== undefined && p.attributes.WEIGHTS_0 !== undefined, h + ': jedes Netz hat eine Haut');
  }
  const greta = glb(path.join(CLIENT, 'modelle', 'figuren', 'greta.glb')).j;
  assert.ok(greta.meshes.some(m => m.name === 'helm'), 'Greta trägt den Gefechtshelm'); assert.ok(greta.materials.every(m => !m.extensions?.KHR_materials_unlit), 'Greta wird beleuchtet');
  assert.equal(greta.skins[0].joints.length, 52, 'Greta: die 52 Standardknochen');
});

test('Soldatinnen: Hand-Haltepunkte, Waffengröße ≈ 1, Lauftempo, Credits mit Urheber, Link und Lizenz', () => {
  const sockets = json('handsockets.json'), lage = json('waffenlage.json'), tempo = json('clip_tempo.json'), credits = fs.readFileSync(path.join(hier, '..', 'CREDITS.md'), 'utf8');
  for (const h of HELDEN_SOLDATINNEN) {
    for (const S of ['R', 'L']) { const e = sockets.helden[h]?.[S]; assert.ok(e && e.pos.length === 3 && e.quat.length === 4, `${h}: Haltepunkt ${S}`); }
    for (const w of ['pistole', 'gewehr', 'schrot']) { const s = lage.groesse?.[h]?.[w] ?? 1; assert.ok(s >= 0.7 && s < 1.3, `${h}/${w}: Waffengröße ${s}`); }
    assert.ok(tempo[h]?.Walk > 0.7 && tempo[h].Walk < 1.3 && tempo[h].Run > 4 && tempo[h].Run < 6.5, `${h}: Lauftempo gemessen`);
    const zeile = credits.split('\n').find(z => z.includes('`' + h + '`')); assert.ok(zeile && /CC BY 4\.0/.test(zeile) && /https:\/\/sketchfab\.com\/3d-models\//.test(zeile), h + ' in CREDITS.md mit Link und Lizenz');
  }
  for (const u of ['DanlyVostok', 'ItsKrish7']) assert.ok(credits.includes(u), 'Urheber ' + u);
});

test('Soldatinnen: Mixamo-Clips assets/anim/<held>.glb (nur lokal vorhanden, nicht im Repo)', { skip: !fs.existsSync(path.join(hier, '..', '..', 'assets', 'anim', 'greta.glb')) }, () => {
  for (const h of HELDEN_SOLDATINNEN) { const { j } = glb(path.join(hier, '..', '..', 'assets', 'anim', h + '.glb')); const clips = new Set(j.animations.map(a => a.name)); for (const c of ['P_Idle', 'P_Run', 'G_Aim', 'G_Run_F']) assert.ok(clips.has(c), `${h}: ${c}`); }
});

// ---- Bausteine des Baus
const nah = (a, b, e = 1e-4) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
// Röhre längs y (Radius r, Höhe 0…2) mit zwei Knochen: Gewicht wechselt linear zwischen y = 0,8 und 1,2
function roehre(seg, ringe, r, versatz = 0) {
  const P = [], I = [], J = [], W = [];
  for (let k = 0; k <= ringe; k++) for (let s = 0; s < seg; s++) { const a = s / seg * Math.PI * 2, y = k / ringe * 2; P.push(Math.cos(a) * r + versatz, y, Math.sin(a) * r); const w = Math.min(1, Math.max(0, (y - 0.8) / 0.4)); J.push(3, 7, 0, 0); W.push(1 - w, w, 0, 0); }
  for (let k = 0; k < ringe; k++) for (let s = 0; s < seg; s++) { const a = k * seg + s, b = k * seg + (s + 1) % seg, c = a + seg, d = b + seg; I.push(a, c, b, b, c, d); }
  return { P: Float32Array.from(P), I: Uint32Array.from(I), J: Uint16Array.from(J), W: Float32Array.from(W) };
}

test('Gewichtsübertragung: nächstes Dreieck, Knochen über dJoints, Filter trennt Nachbarteile, Glättung und vier größte Gewichte', () => {
  const sp = roehre(12, 10, 0.1), ziel = roehre(16, 14, 0.12), N = new Float32Array(ziel.P.length);
  for (let i = 0; i < ziel.P.length; i += 3) { const l = Math.hypot(ziel.P[i], ziel.P[i + 2]); N[i] = ziel.P[i] / l; N[i + 2] = ziel.P[i + 2] / l; }
  const r = transferWeights({ tPos: ziel.P, tNor: N, dPos: sp.P, dIdx: sp.I, dJoints: sp.J, dWeights: sp.W, boneCount: 8, normalMinDot: 0.2 });
  for (let i = 0; i < ziel.P.length / 3; i++) { const y = ziel.P[i * 3 + 1], w = Math.min(1, Math.max(0, (y - 0.8) / 0.4)); nah(r.weights[i * 8 + 7], w, 0.06); nah(r.weights[i * 8 + 3] + r.weights[i * 8 + 7], 1); assert.ok(r.dist[i] < 0.03); }
  // zweite Spenderröhre dicht daneben (anderer Knochen): ohne Filter greift die Zielröhre teils dorthin, mit Filter nie
  const neben = roehre(12, 10, 0.1, 0.19), beide = { P: Float32Array.from([...sp.P, ...neben.P]), I: Uint32Array.from([...sp.I, ...neben.I.map(i => i + sp.P.length / 3)]), J: Uint16Array.from([...sp.J, ...neben.J.map(() => 5)]), W: Float32Array.from([...sp.W, ...neben.W.map((_, i) => i % 4 === 0 ? 1 : 0)]) };
  const ohne = transferWeights({ tPos: ziel.P, tNor: null, dPos: beide.P, dIdx: beide.I, dJoints: beide.J, dWeights: beide.W, boneCount: 8 }), nT = sp.I.length / 3;
  const mit = transferWeights({ tPos: ziel.P, tNor: null, dPos: beide.P, dIdx: beide.I, dJoints: beide.J, dWeights: beide.W, boneCount: 8, filter: (v, t) => t < nT });
  let fremdOhne = 0, fremdMit = 0; for (let i = 0; i < ziel.P.length / 3; i++) { fremdOhne += ohne.weights[i * 8 + 5]; fremdMit += mit.weights[i * 8 + 5]; }
  assert.ok(fremdOhne > 5, 'ohne Filter landen Gewichte auf dem Nachbarteil'); assert.equal(fremdMit, 0);
  const adj = buildAdjacency(ziel.P, ziel.I), hart = Float32Array.from({ length: ziel.P.length / 3 * 8 }, (_, k) => (k % 8 === (ziel.P[Math.floor(k / 8) * 3 + 1] < 1 ? 3 : 7)) ? 1 : 0);
  const weich = smoothWeights({ weights: hart, boneCount: 8, adjacency: adj, iterations: 6 });
  let zw = 0; for (let i = 0; i < ziel.P.length / 3; i++) { nah(weich[i * 8 + 3] + weich[i * 8 + 7], 1); if (weich[i * 8 + 3] > 0.05 && weich[i * 8 + 3] < 0.95) zw++; }
  assert.ok(zw > 32, 'Glättung macht aus der harten Grenze einen Übergang');
  const t4 = topFour(weich, 8); for (let i = 0; i < ziel.P.length / 3; i++) nah(t4.weights[i * 4] + t4.weights[i * 4 + 1] + t4.weights[i * 4 + 2] + t4.weights[i * 4 + 3], 1);
});

test('Neue Texturlage und Umbacken: Inseln ohne Überlappung im Bild, Farbe des Ausgangsnetzes kommt an', () => {
  const r = roehre(24, 12, 0.1), uw = unwrapByProjection({ pos: r.P, idx: r.I, texSize: 128, padding: 2 });
  assert.equal(uw.idx.length, r.I.length); assert.ok(uw.chartCount >= 4 && uw.chartCount <= 8, 'Röhre: vier Seiten (±x, ±z) → ' + uw.chartCount + ' Inseln');
  for (let i = 0; i < uw.uv.length; i++) assert.ok(uw.uv[i] >= 0 && uw.uv[i] <= 1);
  for (let i = 0; i < uw.src.length; i++) for (let k = 0; k < 3; k++) nah(uw.pos[i * 3 + k], r.P[uw.src[i] * 3 + k]);
  // jedes Texel gehört höchstens einer Insel: Dreiecke mit paintUV einfärben, Treffer verschiedener Inseln dürfen sich nicht überschreiben
  const G = 128, px = new Uint8Array(G * G * 4), marke = new Int16Array(G * G).fill(-1); let doppelt = 0;
  for (let t = 0; t < uw.idx.length; t += 3) { const c = uw.chartOfTri[t / 3];
    paintUV({ pixels: px, width: G, height: G, pos: uw.pos, uv: uw.uv, idx: uw.idx.subarray(t, t + 3), rand: 0, shade: (x, y, z, rr, g, b, o) => { o[0] = 255; return true; } });
    for (let i = 0; i < G * G; i++) if (px[i * 4] === 255) { if (marke[i] >= 0 && marke[i] !== c) doppelt++; marke[i] = c; px[i * 4] = 0; } }
  assert.equal(doppelt, 0);
  // Ausgangsnetz: dieselbe Röhre feiner, Textur = unten rot, oben blau (v = y / 2)
  const hi = roehre(48, 24, 0.1), hu = new Float32Array(hi.P.length / 3 * 2); for (let i = 0; i < hi.P.length / 3; i++) { hu[i * 2] = 0.5; hu[i * 2 + 1] = hi.P[i * 3 + 1] / 2; }
  const bild = new Uint8Array(4 * 64 * 3); for (let y = 0; y < 64; y++) for (let x = 0; x < 4; x++) bild.set(y < 32 ? [200, 0, 0] : [0, 0, 200], (y * 4 + x) * 3);
  const gitter = new TriGrid(hi.P, hi.I, 0.05), tr = gitter.closest([0.3, 1, 0]); nah(Math.sqrt(tr.dist2), 0.2, 0.01); assert.equal(gitter.closest([5, 5, 5], 0.5), null);
  const gb = backen({ lo: uw, hi: { pos: hi.P, uv: hu, idx: hi.I, pixels: bild, width: 4, height: 64, kanaele: 3 }, size: G, zelle: 0.05 }); assert.equal(gb.fehlt, 0);
  let falsch = 0, gesamt = 0;
  paintUV({ pixels: gb.pixels, width: G, height: G, pos: uw.pos, uv: uw.uv, idx: uw.idx, rand: 0, shade: (x, y, z, rr, g, b) => { if (Math.abs(y - 1) > 0.1) { gesamt++; if ((y < 1) !== (rr > b)) falsch++; } return false; } });
  assert.ok(gesamt > 2000 && falsch === 0, `${falsch} von ${gesamt} Texeln mit falscher Farbe`);
});
