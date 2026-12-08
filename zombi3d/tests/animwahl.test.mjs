// Clip-Auswahl der Spielfigur und der Zombies (reine Funktionen, client/animwahl.mjs): Waffe + Bewegung + Richtung → Clip im Quaternius-Kit.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { laufClip, clipWahl, richtungZuBlick, zombieClip } from '../client/animwahl.mjs';
import { ZOMBIE_TYPEN, ZOMBIE_TYPEN_REAL, ZOMBIE_TYPEN_COMIC, HELDEN, HELDEN_COMIC, HELDEN_REAL, HELDEN_BUND, HELDEN_BUND_GESICHT, HELDEN_KRIEG_NEU, heldenAuswahl } from '../gemeinsam/regeln.mjs';
import { GESICHT_HELDEN, heldBasis } from '../gemeinsam/bwgesichter.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HELD = new Set(['Death', 'Duck', 'Duck_halt', 'HitReact', 'Idle', 'Idle_Gun', 'Punch', 'Run', 'Run_Gun', 'Walk', 'Walk_Gun', 'Slash', 'Stab']);
const da = n => HELD.has(n);

test('ohne Waffe: Idle/Walk/Run; mit Schusswaffe: Idle_Gun/Walk_Gun/Run_Gun (Schrot und Gewehr wie Pistole)', () => {
  assert.equal(laufClip('faust', 'stehen', da), 'Idle');
  assert.equal(laufClip('faust', 'gehen', da), 'Walk');
  assert.equal(laufClip('faust', 'rennen', da), 'Run');
  for (const w of ['pistole', 'gewehr', 'schrot']) {
    assert.equal(laufClip(w, 'stehen', da), 'Idle_Gun'); assert.equal(laufClip(w, 'gehen', da), 'Walk_Gun'); assert.equal(laufClip(w, 'rennen', da), 'Run_Gun');
  }
  assert.equal(laufClip('messer', 'gehen', da), 'Walk', 'Nahkampfwaffe wird locker getragen');
  assert.equal(laufClip('faust', 'boden', da), null, 'Einmal-Clips sind nicht Sache von laufClip');
});

test('Rückfall: fehlen die Waffen-Clips, laufen die einfachen; fehlt Run, läuft Walk', () => {
  assert.equal(laufClip('gewehr', 'gehen', n => ['Walk', 'Idle'].includes(n)), 'Walk');
  assert.equal(laufClip('pistole', 'rennen', n => ['Walk_Gun', 'Walk', 'Idle'].includes(n)), 'Walk', 'Run_Gun → Run → Walk');
});

test('Einmal-Clips: Schlag Punch (Messer Stab, Schläger Slash), Treffer HitReact, Boden Death, Aufstehen Death rückwärts, Hocke = Duck (halten)', () => {
  assert.equal(clipWahl('schlagen', { waffe: 'faust' }, da).clip, 'Punch');
  assert.equal(clipWahl('schlagen', { waffe: 'messer' }, da).clip, 'Stab');
  assert.equal(clipWahl('schlagen', { waffe: 'schlaeger' }, da).clip, 'Slash');
  assert.equal(clipWahl('treffer', {}, da).clip, 'HitReact');
  assert.equal(clipWahl('boden', {}, da).clip, 'Death');
  const auf = clipWahl('aufstehen', {}, da); assert.equal(auf.clip, 'Death'); assert.equal(auf.einmal.rueck, true);
  assert.equal(clipWahl('helfen', {}, da).einmal.halt, 0.5); assert.equal(clipWahl('durchsuchen', {}, da).clip, 'Duck');
  assert.ok(clipWahl('schlagen', { waffe: 'faust' }, da).einmal, 'Schlag ist ein Einmal-Clip');
});

test('Rückwärts: Gehen/Rennen laufen rückwärts, seitwärts dieselben Clips vorwärts, Stehen nie rückwärts', () => {
  assert.equal(clipWahl('gehen', { waffe: 'gewehr', richtung: 'rueck' }, da).rueckwaerts, true);
  assert.equal(clipWahl('rennen', { waffe: 'faust', richtung: 'rueck' }, da).rueckwaerts, true);
  const l = clipWahl('gehen', { waffe: 'pistole', richtung: 'links' }, da); assert.equal(l.clip, 'Walk_Gun'); assert.equal(l.rueckwaerts, false);
  assert.equal(clipWahl('stehen', { waffe: 'pistole', richtung: 'rueck' }, da).rueckwaerts, false);
});

test('Richtung zur Blickrichtung: vor, zurück, links, rechts (Blick Süden: links = Osten)', () => {
  assert.equal(richtungZuBlick(0, 1, 0), 'vor'); assert.equal(richtungZuBlick(0, -1, 0), 'rueck');
  assert.equal(richtungZuBlick(1, 0, 0), 'links'); assert.equal(richtungZuBlick(-1, 0, 0), 'rechts');
  assert.equal(richtungZuBlick(1, 0, Math.PI / 2), 'vor', 'Blick nach Osten');
  assert.equal(richtungZuBlick(0.7, 0.72, 0), 'vor', 'Diagonale nach vorn-links zählt als vor');
});

test('Zombies: Netzindex → Clip (Schlurfer Walk, Jäger Run_Arms, Angriff Idle_Attack, Treffer HitReact, Tod Death)', () => {
  const voll = new Set(['Idle', 'Walk', 'Run', 'Run_Arms', 'Idle_Attack', 'Punch', 'Death', 'HitReact', 'Crawl', 'Run_Attack']);
  const v = n => voll.has(n);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(i => zombieClip(i, v)), ['Idle', 'Walk', 'Run_Arms', 'Idle_Attack', 'Death', 'HitReact']);
  const rippe = n => ['Idle', 'Walk', 'Run', 'Death', 'HitReact', 'Crawl'].includes(n);   // z_ribcage: nur 9 Clips
  assert.deepEqual([1, 2, 3].map(i => zombieClip(i, rippe)), ['Walk', 'Run', null], 'ohne Run_Arms läuft Run, ohne Angriffs-Clip null (Idle + Vorlehnen)');
});

test('Die Kit-Dateien enthalten die Clips, die animwahl.mjs braucht (Helden und Zombies, Mixamo ist raus)', () => {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'modelle', 'figuren');
  const clips = datei => { const b = fs.readFileSync(path.join(dir, datei + '.glb')), l = b.readUInt32LE(12); const j = JSON.parse(b.subarray(20, 20 + l).toString()); return new Set(j.animations.map(a => a.name)); };
  for (const h of HELDEN) { const c = clips(heldBasis(h).figur);   // 1.0 Gesichtshelden nutzen die GLB ihrer Grundfigur
    for (const n of ['Idle', 'Idle_Gun', 'Walk', 'Walk_Gun', 'Run', 'Run_Gun', 'Punch', 'HitReact', 'Death', 'Duck', 'Slash', 'Stab']) assert.ok(c.has(n), `${h}: ${n}`); }
  for (const z of [...ZOMBIE_TYPEN_REAL, ...ZOMBIE_TYPEN_COMIC]) { const c = clips(z);   // die Rocketbox-Zombies (zr_*) tragen ihre Clips im Menschen-GLB (tests/zombie_real.test.mjs)
    for (const n of ['Idle', 'Walk', 'Run', 'Death', 'HitReact']) assert.ok(c.has(n), `${z}: ${n}`); assert.ok(fs.existsSync(path.join(dir, z + '_lod.glb')), z + ' LOD'); }
  assert.ok(!fs.existsSync(path.join(dir, 'swat.glb')), 'die alte Mixamo-Datei bleibt weg');
});

test('Helden: Skelett hat die Knochen der Haltung (MIXAMO_SKELETT) und die Handlage der Waffe; Waffenmodelle haben Marker', () => {
  const lies = datei => { const b = fs.readFileSync(datei), l = b.readUInt32LE(12); return JSON.parse(b.subarray(20, 20 + l).toString()); };
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'modelle');
  // Knochen aus client/haltung.mjs (MIXAMO_SKELETT) und Waffendateien aus client/waffenmodelle.mjs (WAFFENDEF); beide importieren three, das im Test nicht aufgelöst wird
  const noetig = ['Spine', 'Spine1', 'Spine2', 'RightHand', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm'];
  const WAFFENDEF = { pistole: { dateien: ['pistole'] }, gewehr: { dateien: ['gewehr'] }, schrot: { dateien: ['schrot'] }, messer: { dateien: ['messer', 'fleischermesser'], nahkampf: true }, schlaeger: { dateien: ['schlaeger'], nahkampf: true } };
  for (const h of HELDEN_REAL) {
    const j = lies(path.join(dir, 'figuren', h + '.glb')), namen = new Set(j.nodes.map(n => n.name)), hand = j.scenes[0].extras?.zombi3d?.hand;
    for (const n of noetig) assert.ok(namen.has(n), `${h}: Knochen ${n}`);
    assert.ok(hand && hand.aim?.length === 4 && hand.idle?.length === 4 && hand.richtung?.length === 3, h + ': Handlage');
  }
  for (const [art, d] of Object.entries(WAFFENDEF)) for (const f of d.dateien) {
    const namen = new Set(lies(path.join(dir, f + '.glb')).nodes.map(n => n.name));
    for (const m of d.nahkampf ? ['griff'] : ['griff', 'muendung', 'vorder']) assert.ok(namen.has(m), `${art}/${f}: Marker ${m}`);
  }
});

// ---- Mixamo-Clips (optional, assets/anim; Tests brauchen die Dateien nicht)
import { richtung8, richtungVier, mixamoClip, schrittSkala } from '../client/animwahl.mjs';
const MIX = new Set(['P_Idle', 'P_Walk', 'P_Run', 'P_WalkBack', 'P_RunBack', 'P_StrafeL', 'P_StrafeR', 'P_Kneel_Idle', 'G_Idle', 'G_Aim', 'G_Crouch_Idle', 'G_Crouch_Aim',
  ...['F', 'B', 'L', 'R', 'FL', 'FR', 'BL', 'BR'].flatMap(k => [`G_Walk_${k}`, `G_Run_${k}`, `G_Sprint_${k}`, `G_CrouchWalk_${k}`])]);
const mx = n => MIX.has(n);

test('8 Richtungen zur Blickrichtung (Blick Süden: links = Osten) und Rückfall auf 4', () => {
  assert.equal(richtung8(0, 1, 0), 'vor'); assert.equal(richtung8(1, 0, 0), 'links'); assert.equal(richtung8(-1, 0, 0), 'rechts'); assert.equal(richtung8(0, -1, 0), 'rueck');
  assert.equal(richtung8(1, 1, 0), 'vorlinks'); assert.equal(richtung8(-1, 1, 0), 'vorRechts'); assert.equal(richtung8(1, -1, 0), 'rueckLinks'); assert.equal(richtung8(-1, -1, 0), 'rueckRechts');
  assert.equal(richtung8(1, 0, Math.PI / 2), 'vor', 'Blick nach Osten');
  assert.equal(richtungVier('vorlinks'), 'vor'); assert.equal(richtungVier('rueckRechts'), 'rueck'); assert.equal(richtungVier('links'), 'links');
});

test('Mixamo-Clipwahl: Gewehr/Schrot 8 Richtungen × Gehen/Rennen/Sprinten/Ducken, Pistole mit Strafe und Rückwärts, Nahkampf/Faust nie', () => {
  assert.equal(mixamoClip('gewehr', 'stehen', { zielt: true }, mx), 'G_Aim'); assert.equal(mixamoClip('schrot', 'stehen', {}, mx), 'G_Idle');
  assert.equal(mixamoClip('gewehr', 'stehen', { duckt: true, zielt: true }, mx), 'G_Crouch_Aim');
  assert.equal(mixamoClip('gewehr', 'gehen', { richtung: 'vorlinks' }, mx), 'G_Walk_FL'); assert.equal(mixamoClip('gewehr', 'rennen', { richtung: 'rueck' }, mx), 'G_Run_B');
  assert.equal(mixamoClip('schrot', 'sprinten', { richtung: 'rechts' }, mx), 'G_Sprint_R'); assert.equal(mixamoClip('gewehr', 'gehen', { duckt: true, richtung: 'rueckLinks' }, mx), 'G_CrouchWalk_BL');
  assert.equal(mixamoClip('pistole', 'gehen', { richtung: 'links' }, mx), 'P_StrafeL'); assert.equal(mixamoClip('pistole', 'rennen', { richtung: 'rueckRechts' }, mx), 'P_RunBack');
  assert.equal(mixamoClip('pistole', 'gehen', { richtung: 'vorRechts' }, mx), 'P_Walk'); assert.equal(mixamoClip('pistole', 'stehen', { duckt: true }, mx), 'P_Kneel_Idle');
  assert.equal(mixamoClip('faust', 'gehen', {}, mx), null); assert.equal(mixamoClip('messer', 'rennen', {}, mx), null);
  assert.equal(mixamoClip('gewehr', 'gehen', {}, () => false), null, 'ohne Mixamo-Clips: null → UAL-Rückfall');
});

test('Schrittgeschwindigkeit: Spielertempo / Clip-Tempo, begrenzt 0,6–1,6', () => {
  assert.equal(schrittSkala(1.8, 2.07).skala.toFixed(2), '0.87'); assert.equal(schrittSkala(6.5, 5.17).passt, true);
  assert.equal(schrittSkala(6.5, 1).skala, 1.6); assert.equal(schrittSkala(6.5, 1).passt, false); assert.equal(schrittSkala(0.5, 5).skala, 0.6);
});

test('clip_tempo.json: gemessene Lauf-Tempi aller Helden und Zombies plausibel (Walk ~1 m/s, Run 4–6 m/s)', () => {
  const t = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../client/daten/clip_tempo.json'), 'utf8'));
  for (const n of [...HELDEN_REAL, ...ZOMBIE_TYPEN_REAL]) { assert.ok(t[n]?.Walk > 0.7 && t[n].Walk < 1.3, n + ' Walk'); assert.ok(t[n].Run > 4 && t[n].Run < 6.5, n + ' Run'); }
  // Comic-Zombies (kleine Figuren, kurze Schritte; die Dicken laufen mit kurzer Schrittlänge): Walk 0.3–1.3, Run 2–6.5 m/s (Nr. 1 mit Run_Arms); der Kriecher hat Tempo aus dem Bau
  for (const n of ZOMBIE_TYPEN_COMIC.filter(z => z !== 'zc_kriecher')) { assert.ok(t[n]?.Walk > 0.3 && t[n].Walk < 1.3, n + ' Walk'); assert.ok(t[n].Run > 2 && t[n].Run < 6.5, n + ' Run'); }
  // Comic-Helden (Kit-Clips, Mannschaftsmaßstab 1,8 m): Walk ~2 m/s, Run ~3 m/s – auch die Waffen-Clips gemessen (sonst läuft Walk_Gun/Run_Gun mit Tempo 1 statt gekoppelt)
  for (const n of HELDEN_COMIC) for (const c of ['Walk', 'Walk_Gun']) { assert.ok(t[n]?.[c] > 1.6 && t[n][c] < 2.8, `${n} ${c}`); }
  for (const n of HELDEN_COMIC) for (const c of ['Run', 'Run_Gun']) { assert.ok(t[n]?.[c] > 2.2 && t[n][c] < 4, `${n} ${c}`); }
});

test('Heldenauswahl: Standard, ?helden=comic die Comic-Helden, ?helden=real die realistischen; alle zusammen sind HELDEN', () => {
  assert.deepEqual(heldenAuswahl(''), ['susi', 'ronny', 'kai', 'finn', 'lea', 'jana', 'kim', 'romy', 'greta', 'rb_polizist', 'rb_feuerwehr', 'rb_bau', 'rb_monteur', 'rb_sanitaeter', 'rb_lieferant', 'rb_polizistin', ...HELDEN_REAL, ...HELDEN_BUND, ...HELDEN_BUND_GESICHT]); assert.deepEqual(heldenAuswahl('?figur=lis'), heldenAuswahl(''));
  assert.deepEqual(heldenAuswahl('?helden=real'), HELDEN_REAL); assert.deepEqual(heldenAuswahl('?x=1&helden=comic'), HELDEN_COMIC); assert.deepEqual(heldenAuswahl('?helden=quatsch'), heldenAuswahl(''));
  assert.deepEqual([...HELDEN].sort(), [...HELDEN_COMIC, 'susi', 'ronny', 'kai', 'finn', 'lea', 'jana', 'kim', 'romy', 'greta', 'rb_polizist', 'rb_feuerwehr', 'rb_bau', 'rb_monteur', 'rb_sanitaeter', 'rb_lieferant', 'rb_polizistin', ...HELDEN_REAL, ...HELDEN_BUND, ...HELDEN_BUND_GESICHT, ...HELDEN_KRIEG_NEU].sort(), 'jeder Held genau einmal'); assert.equal(HELDEN[0], 'susi', 'Server-Vorgabe ist Susi');
});

test('Comic-Helden: Kit-Skelett (Knochen der Haltung, Middle1.L/R für die Hände) und Kit-Clips; Zielpose nur mit Aim_Gun', () => {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client', 'modelle', 'figuren');
  for (const h of HELDEN_COMIC) {
    const b = fs.readFileSync(path.join(dir, h + '.glb')), l = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + l).toString()), namen = new Set(j.nodes.map(n => n.name));
    for (const n of ['Abdomen', 'Torso', 'UpperArm.L', 'LowerArm.L', 'Middle1.L', 'UpperArm.R', 'LowerArm.R', 'Middle1.R', 'Head', 'Neck']) assert.ok(namen.has(n), `${h}: Knochen ${n}`);
  }
  const mitAim = n => HELD.has(n) || n === 'Aim_Gun';
  assert.equal(clipWahl('stehen', { waffe: 'gewehr', zielt: true }, mitAim).clip, 'Aim_Gun');
  assert.equal(clipWahl('stehen', { waffe: 'pistole', zielt: false }, mitAim).clip, 'Idle_Gun');
  assert.equal(clipWahl('stehen', { waffe: 'messer', zielt: true }, mitAim).clip, 'Idle', 'Nahkampf zielt nicht');
  assert.equal(clipWahl('gehen', { waffe: 'gewehr', zielt: true }, mitAim).clip, 'Walk_Gun');
  assert.equal(clipWahl('stehen', { waffe: 'gewehr', zielt: true }, da).clip, 'Idle_Gun', 'ohne Aim_Gun (realistische Helden) bleibt es bei Idle_Gun');
});
