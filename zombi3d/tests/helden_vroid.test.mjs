// VRoid-Helden (Susi 0.11.2, Ronny/Mia/Kai/Finn 0.12.0): Figuren-GLB vollständig (Mixamo-Skelett mit allen Fingern, Clips, höchstens 20 000 Dreiecke, Größe 1,65–1,85 m),
// eigene Hand-Haltepunkte und Waffenlagen für alle Schusswaffen, Namensnennung in CREDITS.md. Im Browser (ohne google-chrome übersprungen): die Figur lädt im echten Spiel und die Mündung
// liegt in Stehen, Gehen und Zielen vor der Hüfte – mit den Mixamo-Waffenbewegungen, falls assets/anim/<held>.glb vorhanden ist (nicht im Repo), sonst mit dem UAL-Rückfall.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { HELDEN, HELDEN_VROID, HELDEN_STANDARD, heldenAuswahl } from '../gemeinsam/regeln.mjs';
import { freierPort, offenerPlatz } from './hilfe.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), CLIENT = path.join(hier, '..', 'client');
const NEU = ['ronny', 'kai', 'finn', 'lea'], SCHUSS = ['pistole', 'gewehr', 'schrot'];
const glb = d => { const b = fs.readFileSync(d); return { j: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()), bytes: b.length }; };
const json = n => JSON.parse(fs.readFileSync(path.join(CLIENT, 'daten', n), 'utf8'));
let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('VRoid-Helden: sie stehen in der Standardauswahl (Susi zuerst), Comic-Helden nur noch mit ?helden=comic', () => {
  assert.deepEqual(HELDEN_VROID, ['susi', ...NEU]);
  assert.deepEqual(HELDEN_STANDARD, ['susi', ...NEU, 'jana', 'kim', 'romy', 'greta', 'rb_polizist', 'rb_feuerwehr', 'rb_bau', 'rb_monteur', 'rb_sanitaeter', 'rb_lieferant', 'rb_polizistin', 'soldat', 'lena', 'mara', 'bw_m5', 'bw_m6', 'bw_f1', 'bw_f2', 'bw_m5_g1', 'bw_m5_g2', 'bw_m5_g3', 'bw_m6_g1', 'bw_m6_g2', 'bw_f1_g1', 'bw_f1_g2', 'bw_f1_g3', 'bw_f2_g1', 'bw_f2_g2']); assert.equal(HELDEN[0], 'susi', 'Server-Vorgabe ist Susi'); assert.equal(new Set(HELDEN).size, HELDEN.length, 'keine doppelten Einträge');
  assert.deepEqual(heldenAuswahl('?helden=comic'), ['matt', 'lis', 'sam', 'shaun']); for (const h of ['matt', 'lis', 'sam', 'shaun']) { assert.ok(HELDEN.includes(h), h + ' bleibt gültig (?figur=)'); assert.ok(!HELDEN_STANDARD.includes(h), h + ' nicht mehr in der Auswahl'); }
  assert.deepEqual(heldenAuswahl(''), HELDEN_STANDARD); for (const h of NEU) assert.ok(HELDEN.includes(h), h + ' ist für den Server gültig');
  const namen = fs.readFileSync(path.join(CLIENT, '..', 'gemeinsam', 'regeln.mjs'), 'utf8');
  for (const h of NEU) assert.ok(new RegExp(`${h}: '${h[0].toUpperCase()}${h.slice(1)}'`).test(namen), h + ' hat einen Anzeigenamen');
});

test('VRoid-Helden: GLB mit Mixamo-Skelett samt Fingern, Clips, höchstens 20 000 Dreiecke, unter 1 MB, Scheitel 1,65–1,85 m', () => {
  for (const h of HELDEN_VROID) {
    const { j, bytes } = glb(path.join(CLIENT, 'modelle', 'figuren', h + '.glb')), namen = new Set(j.nodes.map(n => n.name));
    for (const n of ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'])
      assert.ok(namen.has(n), `${h}: Knochen ${n}`);
    for (const s of ['Left', 'Right']) for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) for (const g of [1, 2, 3]) assert.ok(namen.has(`${s}Hand${f}${g}`), `${h}: Finger ${s}Hand${f}${g}`);
    const clips = new Set(j.animations.map(a => a.name)); for (const c of ['Idle', 'Idle_Gun', 'Walk', 'Run', 'Walk_Gun', 'Run_Gun', 'Punch', 'HitReact', 'Death', 'Duck']) assert.ok(clips.has(c), `${h}: Clip ${c}`);
    const tris = j.meshes.flatMap(m => m.primitives).reduce((s, p) => s + j.accessors[p.indices].count / 3, 0);
    assert.ok(tris <= 20000, `${h}: ${tris} Dreiecke`); assert.ok(bytes < 1024 * 1024, `${h}: ${bytes} Bytes`);
    assert.ok(j.extensionsUsed.includes('KHR_materials_unlit') && !j.extensionsUsed.some(e => /^VRM/.test(e)), h + ': unlit, keine VRM-Erweiterung');
    assert.ok(j.scenes[0].extras?.zombi3d?.hand, h + ': Handlage im GLB');
    // Scheitel ≈ Kopfgelenk + rund 0,2 m: Kopfgelenk in der Ruhepose zwischen 1,40 und 1,68 m (Figuren 1,65–1,85 m)
    const eltern = new Map(); j.nodes.forEach((n, i) => (n.children ?? []).forEach(c => eltern.set(c, i)));
    const dreh = (q, v) => { const [x, y, z, w] = q, [a, b, c] = v, ix = w * a + y * c - z * b, iy = w * b + z * a - x * c, iz = w * c + x * b - y * a, iw = -x * a - y * b - z * c;
      return [ix * w + iw * -x + iy * -z - iz * -y, iy * w + iw * -y + iz * -x - ix * -z, iz * w + iw * -z + ix * -y - iy * -x]; };
    const welt = i => { const n = j.nodes[i], t = n.translation ?? [0, 0, 0], e = eltern.get(i); if (e === undefined) return { p: t, q: n.rotation ?? [0, 0, 0, 1] };
      const E = welt(e), r = dreh(E.q, t), q = n.rotation ?? [0, 0, 0, 1], [ax, ay, az, aw] = E.q, [bx, by, bz, bw] = q;
      return { p: [E.p[0] + r[0], E.p[1] + r[1], E.p[2] + r[2]], q: [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz] }; };
    const kopf = welt(j.nodes.findIndex(n => n.name === 'Head')).p[1];
    assert.ok(kopf > 1.40 && kopf < 1.68, `${h}: Kopfgelenk auf ${kopf.toFixed(2)} m`);
  }
});

test('VRoid-Helden: Hand-Haltepunkt, Waffengröße ≈ 1 (normale Proportionen), frühere Lagen im Archiv, Lauftempo und Credits', () => {
  const sockets = json('handsockets.json'), lage = json('waffenlage.json'), tempo = json('clip_tempo.json'), credits = fs.readFileSync(path.join(hier, '..', 'CREDITS.md'), 'utf8');
  assert.equal(lage.version, 3);
  for (const h of NEU) {
    { const e = sockets.helden[h]?.R; assert.ok(e && e.pos.length === 3 && e.quat.length === 4, `${h}: Haltepunkt R`); }
    for (const w of SCHUSS) {
      const s = lage.groesse?.[h]?.[w] ?? 1; assert.ok(s >= 0.85 && s < 1.15, `${h}/${w}: Waffengröße ≈ 1`);
      assert.ok(lage.alt.helden[h]?.[w], `${h}/${w}: früher von Hand eingestellte Lage bleibt im Archiv (alt)`);
      const e = lage.waffen[w]; assert.ok(e.griff.length === 3 && e.vorder?.length === 3 && e.finger && e.fingerL, `${w}: zwei Punkte und Fingergriff beider Hände`);
    }
    assert.ok(tempo[h]?.Walk > 0.7 && tempo[h].Walk < 1.3 && tempo[h].Run > 4 && tempo[h].Run < 6.5, `${h}: Lauftempo gemessen`);
    assert.ok(credits.includes('`' + h + '`'), h + ' in CREDITS.md');
  }
  assert.ok(!/AvatarSample_[AB]/.test(credits) && /HairSample_Male/.test(credits) && /Sakurada Fumiriya/.test(credits) && /HairSample_Female/.test(credits), 'Quellen der pixiv-Beispielfiguren genannt');
});

test('VRoid-Helden im Spiel: laden ohne Fehler, Mündung liegt in Stehen, Gehen und Zielen vor der Hüfte', { skip: !chromeDa, timeout: 540000 }, async () => {
  const port = await freierPort(), cdp = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: cdp });
  try {
    {   // ?figur=matt gilt weiter, obwohl Matt nicht mehr in der Auswahl steht; ohne Angabe spielt man Susi; die Startseite zeigt die Standardhelden
      const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/index.html?auto=1&name=m&figur=matt`);
      assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 120000), 'startet mit ?figur=matt');
      assert.equal([...SpielRaum.alle].at(-1).state.spieler.get(await A.ev('__z3d.netz.id')).figur, 'matt', 'Server kennt Matt weiterhin');
      assert.equal(await A.ev(`[...document.querySelectorAll('#start-helden [data-held]')].map(b => b.dataset.held).join()`), 'susi,lea,jana,kim,romy,greta,rb_polizistin,lena,mara,bw_f1,bw_f2,bw_f1_g1,bw_f1_g2,bw_f1_g3,bw_f2_g1,bw_f2_g2,ronny,kai,finn,rb_polizist,rb_feuerwehr,rb_bau,rb_monteur,rb_sanitaeter,rb_lieferant,soldat,bw_m5,bw_m6,bw_m5_g1,bw_m5_g2,bw_m5_g3,bw_m6_g1,bw_m6_g2', 'Startseite: nur die Standardhelden, Frauen vor Männern');
      await A.schliessen();
      const B = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/index.html?auto=1&name=s`);
      assert.ok(await B.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 120000), 'startet ohne Figurwahl');
      assert.equal([...SpielRaum.alle].at(-1).state.spieler.get(await B.ev('__z3d.netz.id')).figur, 'susi', 'Vorgabe ist Susi');
      await B.schliessen();
    }
    for (const held of NEU) {
      const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/index.html?auto=1&name=${held}&figur=${held}`);
      assert.ok(await A.warteBis('window.__bereit === true && !!window.__z3d.netz.id', 120000), held + ' startet ' + JSON.stringify(A.fehler.slice(0, 3)));
      const r = [...SpielRaum.alle].at(-1), la = r.lauf.get(await A.ev('__z3d.netz.id')), o = offenerPlatz(16);
      r.zombies.nachschubAn = false; r.zombies.liste.clear(); Object.assign(la, { schutzT: 9999, lp: 100, x: o.x, z: o.z, blick: Math.PI });
      await A.warteBis('__z3d.fps > 1', 60000);
      assert.equal(await A.ev(`!!__z3d.eigene.koerper.getObjectByName('RightHandIndex1') && !!__z3d.eigene.sockets.R && !!__z3d.eigene.sockets.L`), true, held + ': Figur mit Fingern und Haltepunkten geladen');
      for (const w of SCHUSS) {
        await A.ev(`(() => { const T = __z3d; T.wk.inv = { ...T.wk.inv, a: 1, p: [['${w}', 10], null] }; })()`); await sleep(800);
        for (const [name, gehen, zielen] of [['stehen', false, false], ['gehen', true, false], ['zielen', false, true]]) {
          await A.ev(`(() => { const s = __z3d.steuerung; s.yaw = 0; s.pitch = 0.22; s.zielen = ${zielen}; s.tasten.KeyW = ${gehen}; })()`);
          await sleep(1300);
          const m = await A.ev(`(() => { const e = __z3d.eigene, w = e.waffenObjekt; e.gruppe.updateMatrixWorld(true); const V = w.position.constructor, b = e.gruppe.rotation.y,
            mu = w.userData.muendung.getWorldPosition(new V()), h = e.koerper.getObjectByName('Hips').getWorldPosition(new V()), k = e.koerper.getObjectByName('Head').getWorldPosition(new V());
            return { vor: (mu.x - h.x) * Math.sin(b) + (mu.z - h.z) * Math.cos(b), kopf: mu.distanceTo(k), hoch: mu.y - h.y }; })()`);
          assert.ok(m.vor > 0.35, `${held}/${w}/${name}: Mündung ${m.vor.toFixed(2)} m vor der Hüfte (erwartet > 0,35)`);
          assert.ok(m.kopf > 0.25, `${held}/${w}/${name}: Mündung ${m.kopf.toFixed(2)} m vom Kopf entfernt (nicht im Kopf)`);
          assert.ok(m.hoch > -0.15, `${held}/${w}/${name}: Mündung nicht unter der Hüfte (${m.hoch.toFixed(2)} m)`);
        }
        await A.ev('(() => { const s = __z3d.steuerung; s.zielen = false; s.tasten.KeyW = false; })()');
      }
      assert.deepEqual(A.fehler.filter(f => !/favicon/.test(f)).slice(0, 3), [], held + ': keine Fehler in der Konsole');
      await A.schliessen();
    }
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
