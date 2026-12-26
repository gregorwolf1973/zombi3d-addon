// 15.12. Grafikstufe „Ultra“ (client/ultra.mjs, client/wiese.mjs)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { registerHooks } from 'node:module';
const HIER = path.dirname(new URL(import.meta.url).pathname), DREI = 'file://' + path.join(HIER, '../client/lib/three.module.js');
registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const THREE = await import(DREI), U = await import('../client/ultra.mjs'), B = await import('../client/grafikbausteine.mjs'), { QUALITAET } = await import('../client/einstellungen.mjs'), { BAUM_ARTEN } = await import('../gemeinsam/baeume.mjs');

test('Ultra nur auf ausdrückliche Wahl', () => {
  assert.equal(U.ULTRA, false); assert.equal(U.ultraGewuenscht('', null), false); assert.equal(U.ultraGewuenscht('', '{"qualitaet":"hoch"}'), false); assert.equal(U.ultraGewuenscht('', '{"qualitaet":"ultra"}'), true);
  assert.equal(U.ultraGewuenscht('?qualitaet=mittel', '{"qualitaet":"ultra"}'), false); assert.equal(U.ultraGewuenscht('?qualitaet=ultra', null), true); assert.equal(U.ultraGewuenscht('', '{kaputt'), false); assert.ok(QUALITAET.ultra);
});
test('Ultra-Licht (18.12.): auf Ultra und fester Stufe Hoch, nicht auf Automatisch/Mittel/Niedrig, ?licht=alt schaltet ab', () => {
  const L = U.ultraLichtGewuenscht; assert.equal(U.ULTRA_LICHT, false);
  assert.equal(L('', '{"qualitaet":"hoch"}'), true); assert.equal(L('', '{"qualitaet":"ultra"}'), true); assert.equal(L('?qualitaet=hoch', null), true);
  for (const q of ['auto', 'mittel', 'niedrig']) assert.equal(L('', `{"qualitaet":"${q}"}`), false, q);
  assert.equal(L('', null), false); assert.equal(L('', '{kaputt'), false); assert.equal(L('?licht=alt', '{"qualitaet":"hoch"}'), false); assert.equal(L('?qualitaet=mittel', '{"qualitaet":"hoch"}'), false);
});
test('Ultra-Licht leicht: Licht, Dunst und Filmkurve wie Ultra, aber keine gestaffelten Schattenkarten', () => {
  const c = { ...THREE.ShaderChunk }, alt = c.lights_fragment_begin, schatten = c.shadowmap_pars_fragment; U.ultraPatchen(c, true);   // bausteinePatchen greift nur einmal je Lauf (folgender Test)
  assert.equal(c.lights_fragment_begin, alt); assert.equal(c.shadowmap_pars_fragment, schatten); assert.match(c.lights_pars_begin, /tagU/); assert.match(c.fog_fragment, /sonnenNaehe/); assert.match(c.tonemapping_pars_fragment, /2\.51/);
});
test('die Shader-Bausteine passen zur mitgelieferten three.js-Fassung', () => {
  const c = { ...THREE.ShaderChunk }; assert.equal(B.bausteinePatchen(c), true); U.ultraPatchen(c);
  assert.match(c.shadowmap_pars_fragment, /uniform highp sampler2DArray z3dSchattenfeld/); assert.equal(c.shadowmap_pars_fragment.match(/feldSchatten\( \d\.0,/g).length, 3);
  assert.match(c.lights_fragment_begin, /ultraSchatten\(\)/); assert.ok(!/i < NUM_DIR_LIGHTS/.test(c.lights_fragment_begin), 'nur eine Sonne'); assert.match(c.fog_fragment, /sonnenNaehe/); assert.match(c.fog_fragment, /float dunst = mix\(/); assert.match(c.tonemapping_pars_fragment, /2\.51/);
});
test('gestaffelte Schatten: jede Karte größer als die vorige, die Sonne bleibt das erste Licht', () => {
  for (let i = 1; i < U.STAFFELN.length; i++) assert.ok(U.STAFFELN[i].halb > U.STAFFELN[i - 1].halb * 2 && U.STAFFELN[i].takt >= U.STAFFELN[i - 1].takt);
  const sc = new THREE.Scene(), so = new THREE.DirectionalLight(); sc.add(so); const k = new U.Kaskaden(sc, so), r = new THREE.Vector3(0.4, 0.8, 0.2).normalize(); k.folgt(12.3, 4, -7.7, r);
  assert.ok(k.lichter.every((l, i) => l.shadow.map === k.feld && l.shadow.z3dSchicht === i) && k.feld.depth === 3, 'alle Karten in einem Texturfeld (Windows: höchstens 16 Texturen je Shader)');
  assert.equal(k.lichter[0], so); for (const l of k.lichter) { const d = l.position.clone().sub(l.target.position).normalize(); assert.ok(d.distanceTo(r) < 1e-6); assert.ok(l.target.position.distanceTo(new THREE.Vector3(12.3, 4, -7.7)) < 1); }
});
test('Ultra-Bäume: zu jeder Baumart gibt es ein Modell', () => { for (const n of [...BAUM_ARTEN.map((_, i) => 'baum_' + i), 'hasel', 'hasel_kahl', 'busch_0']) assert.ok(fs.statSync(path.join(HIER, '../client/modelle/pflanzen_ultra', n + '.glb')).size > 20000, n); });
test('Ultra-Boden: Absenkung am Bordstein läuft zur Straßenmitte aus, Texturen und Bausteine vollständig', async () => {
  const B = await import('../client/bodenultra.mjs'), { REICHWEITE } = await import('../gemeinsam/bodenkarte.mjs');
  assert.ok(B.BORD.hoehe > 0.05 && B.BORD.hoehe <= 0.12 && B.BORD.auslauf < REICHWEITE / 2);
  const t = B.mitReichweite(B.ULTRA_DEKL + B.ULTRA_FARBE, REICHWEITE); assert.ok(!t.includes('REICH2')); assert.ok(t.includes('/*LAUB*/'));
  for (const f of ['boden_ultra_c.webp', 'boden_ultra_n.jpg']) assert.ok(fs.statSync(path.join(HIER, '../client/welt/texturen', f)).size > 5e5, f);
});
test('Hasel auf Ultra wie auf den anderen Stufen: Stämmchen sichtbar, Laub erst ab gut einem Meter (16.12., gleicher Durchblick)', () => {
  const s = fs.readFileSync(path.join(HIER, '../client/modelle/pflanzen_ultra/hasel.glb')), j = JSON.parse(s.subarray(20, 20 + s.readUInt32LE(12)));
  const unten = n => { const m = j.meshes.findIndex(q => q.name === n), k = j.nodes.find(q => q.mesh === m), a = j.accessors[j.meshes[m].primitives[0].attributes.POSITION]; return a.min[1] / (a.normalized ? { 5122: 32767, 5120: 127 }[a.componentType] : 1) * (k.scale?.[1] ?? 1) + (k.translation?.[1] ?? 0); };
  assert.ok(unten('laub') > 0.25 && unten('laub') < 0.33, 'Laub ab ' + unten('laub')); assert.ok(unten('aeste') < 0.01, 'Äste ab ' + unten('aeste'));
});

test('Ultra-Soldaten (18.12.): zu jeder Textur gibt es Normal- und Rauheitskarte; ohne Ultra wird nichts geladen', async () => {
  const S = await import('../client/soldatenultra.mjs');
  for (const n of S.ULTRA_TEXTUREN) for (const e of ['_n', '_r']) assert.ok(fs.existsSync(path.join(HIER, '../client/modelle/figuren/ultra', n + e + '.webp')), n + e);
  const szene = new THREE.Object3D(); const m = new THREE.MeshStandardMaterial(); m.map = new THREE.Texture(); m.map.name = 'sm022_body'; szene.add(new THREE.Mesh(new THREE.BufferGeometry(), m));
  assert.equal(await S.soldatUltra(szene, false), 0); assert.equal(m.normalMap, null);
});
test('Gewebe und Waffenlack (20.12.): Kleidung wird StoffMaterial, Waffenteile WaffenlackMaterial; beides übersteht clone(), Köpfe und texturierte Teile bleiben', async () => {
  const S = await import('../client/soldatenultra.mjs'), W = await import('../client/waffenlack.mjs');
  const kl = (n) => { const m = new THREE.MeshStandardMaterial(); m.map = new THREE.Texture(); m.map.name = n; return m; };
  const koerper = S.stoffMaterial(kl('sm002_body')), weste = S.stoffMaterial(kl('sf003_equipment')), kopf = kl('sm002_head');
  assert.ok(koerper instanceof S.StoffMaterial && koerper.map.name === 'sm002_body' && koerper.normalMap); assert.deepEqual(weste.userData.stoffArt, S.STOFF.equipment);
  assert.equal(S.stoffMaterial(kopf), kopf); assert.ok(koerper.clone() instanceof S.StoffMaterial);
  assert.notEqual(koerper.customProgramCacheKey(), weste.customProgramCacheKey());
  const stahl = new THREE.MeshStandardMaterial({ color: 0x111111, metalness: 0.8 }), w = W.waffeLack(stahl, 0.01);
  assert.ok(w instanceof W.WaffenlackMaterial && w.metalness === 0.8 && w.userData.wlSkala === 0.01 && w.clone() instanceof W.WaffenlackMaterial);
  const tex = new THREE.MeshStandardMaterial(); tex.map = new THREE.Texture(); assert.equal(W.waffeLack(tex), tex);
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  w.onBeforeCompile(sh); for (const k of ['vWlP = transformed', 'wlO = f', 'roughnessFactor = clamp', 'vWlX * d.x']) assert.ok((sh.vertexShader + sh.fragmentShader).includes(k), k);
  const sh2 = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  weste.onBeforeCompile(sh2); assert.ok(sh2.fragmentShader.includes('tStoff') && sh2.fragmentShader.includes('tbn[0] * s.x'));
});

test('Eigene Einstellung (21.12.): Grundlage Ultra, Teile einzeln wählbar; Ultra hat alle, die anderen Stufen keinen', async () => {
  const an = t => Object.keys(t).filter(k => t[k]), alle = Object.keys(U.EIGEN_VORGABE), g = e => JSON.stringify({ qualitaet: 'eigene', grafikEigen: e });
  assert.ok(QUALITAET.eigene); assert.equal(U.ultraGewuenscht('', g()), true); assert.equal(U.ultraLichtGewuenscht('', g()), true);
  assert.deepEqual(an(U.TEIL), []); assert.deepEqual(an(U.ultraTeile('', '{"qualitaet":"ultra","grafikEigen":{"boden":false}}')), alle); assert.deepEqual(an(U.ultraTeile('', '{"qualitaet":"hoch"}')), []); assert.deepEqual(an(U.ultraTeile('', '{kaputt')), []);
  assert.deepEqual(an(U.ultraTeile('', g())), ['schatten', 'gras']); assert.deepEqual(an(U.ultraTeile('', g({ boden: true, gras: false, wand: 'ja', fremd: true }))), ['boden', 'schatten']);
  assert.deepEqual(an(U.ultraTeile('?qualitaet=eigene&eigen=wand,gras', g({ boden: true }))), ['wand', 'gras']); assert.deepEqual(an(U.ultraTeile('?qualitaet=eigene&eigen=', null)), []);
  assert.deepEqual(Object.keys((await import('../client/eigengrafik.mjs')).EIGEN_TEXTE), alle);
  const G = await import('../client/bodenultra.mjs'), flach = G.ohneRelief(G.ULTRA_DEKL); assert.ok(!flach.includes('bNormalen') && !flach.includes('n.r *')); assert.match(flach, /vec3\(0\.0, 0\.0, 0\.88\)/); assert.ok(fs.statSync(path.join(HIER, '../client/welt/texturen/boden_ultra_c_k.webp')).size > 1e5);
});
test('Schlamm-Höhe (26.12.): der rote Kanal des Höhenbilds landet im Blau des Reliefs, Normale bleibt', async () => {
  // das Höhenbild trägt nur in Rot die Höhe (Grün = Verschattung, Blau leer): mit Blau verschwand in Königsdorf ein Teil des Schlamms
  const { hoeheInsBlau } = await import('../client/schlammbild.mjs'), n = Uint8ClampedArray.of(10, 20, 250, 255, 30, 40, 240, 255), h = Uint8ClampedArray.of(127, 210, 1, 255, 90, 200, 0, 255);
  assert.deepEqual([...hoeheInsBlau(n, h)], [10, 20, 127, 255, 30, 40, 90, 255]);
});
