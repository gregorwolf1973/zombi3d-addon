// 25.12.2026 Bewegungen der Soldaten: Schrittrichtung, Trefferstelle, Nachladen, Humpeln, Verwundete ziehen (gemeinsam/soldatentun.mjs, server/verwundete.mjs, client/soldatenbewegung.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { Client } from '@colyseus/sdk';
import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs';
import { begrenzungZuruecksetzen } from '../server/superuser.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';
import { TUN, STELLE, trefferStelle, VERWUNDET, HUMPELN_KI } from '../gemeinsam/soldatentun.mjs';
import { zombieMerkmal, zombieRolle, zombieForm, ZA, ROLLE, MERKMAL_KRIECHT, BRECHER_GROESSE } from '../gemeinsam/regeln.mjs';

registerHooks({ resolve: (s, c, w) => (s === 'three' ? { url: new URL('../client/lib/three.module.js', import.meta.url).href, shortCircuit: true } : w(s, c)) });
const B = await import('../client/soldatenbewegung.mjs');
const G = Math.PI / 180;

test('Schrittrichtung: Beine folgen dem Weg, ab der Seite nach hinten läuft der Clip rückwärts, die Gelenke bleiben in ihren Grenzen', () => {
  assert.deepEqual(B.schrittZiel(0), { rueck: false, bein: 0 }); assert.ok(Math.abs(B.schrittZiel(45 * G).bein - 45 * G) < 1e-9);
  const h = B.schrittZiel(Math.PI); assert.ok(h.rueck && Math.abs(h.bein) < 1e-9, 'rückwärts');
  assert.equal(B.schrittZiel(95 * G, false).rueck, false); assert.equal(B.schrittZiel(95 * G, true).rueck, true, 'kein Hin und Her an der Grenze');
  for (let w = -180; w <= 180; w += 5) for (const r of [false, true]) { const b = Math.abs(B.schrittZiel(w * G, r).bein); assert.ok(b * B.SCHRITT.hueft <= 45 * G && b * (1 - B.SCHRITT.hueft) <= 43 * G, 'Hüfte und Oberschenkel bei ' + w); }
  const e = {}; let blick = 0, groesst = 0; B.standDrehen(e, 0, 0.05); for (let i = 0; i < 60; i++) { blick = Math.min(1.5, blick + 0.05); groesst = Math.max(groesst, Math.abs(B.standDrehen(e, blick, 0.05))); }
  assert.ok(groesst > 20 * G && groesst < 50 * G, 'Füße hängen nach: ' + (groesst / G).toFixed(0) + '°'); for (let i = 0; i < 40; i++) B.standDrehen(e, blick, 0.05); assert.ok(Math.abs(e.fb - blick) <= B.STAND.max + 1e-6);
  const wand = (x0, z0, x1, z1) => !(x1 < -0.3 && z1 > 0.05); assert.equal(B.eckeAn(0, 0, 0, wand), 1, 'Wand rechts: links hinaus'); assert.equal(B.eckeAn(0, 0, 0, (a, b, c, d) => !(c > 0.3 && d > 0.05)), -1); assert.equal(B.eckeAn(0, 0, 0, () => true), 0);
  assert.equal(B.zuckKurve(0), 0); assert.ok(B.zuckKurve(B.ZUCKEN.hoch) > 0.99); assert.equal(B.zuckKurve(2), 0);
});

test('Trefferstelle und Netzfeld: nie die Rolle „Brecher“', () => {
  assert.equal(trefferStelle(0, 0, false, 0.9), STELLE.brust); assert.equal(trefferStelle(0, 0, false, 0.1), STELLE.bauch); assert.equal(trefferStelle(Math.PI, 0, false), STELLE.ruecken);
  assert.equal(trefferStelle(1.5, 0, false), STELLE.links); assert.equal(trefferStelle(-1.5, 0, false), STELLE.rechts); assert.equal(trefferStelle(0, 0, true), STELLE.bein);
  for (const v of [...Object.values(TUN), ...Object.values(STELLE)]) assert.ok(v >= 0 && v < 8 && v !== ROLLE.brecher);
  const m = zombieMerkmal({ soldat: 'g_s1', anim: ZA.stehen, s: {}, laedtT: 1, geduckt: true }); assert.equal(zombieRolle(m), TUN.laedt); assert.ok(zombieForm(0, 0, m).faktor < BRECHER_GROESSE);
  assert.equal(zombieRolle(zombieMerkmal({ rolle: ROLLE.brecher, anim: 0 })), ROLLE.brecher, 'Zombies unverändert');
});

test('im Gefecht: nachladen, zum Feind schauen, Verwundete bergen', async () => {
  begrenzungZuruecksetzen();
  const port = await freierPort(), s = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0, afk_sekunden: 0, vertretung: 0 } });
  try {
    const c = new Client(`http://127.0.0.1:${port}`), a = await c.create('zombi3d', { name: 'Anna' }); a.onMessage('*', () => {}); await bis(() => a.state?.spieler?.has(a.sessionId));
    const raum = matchMaker.getLocalRoomById(a.roomId), l = raum.lauf.get(a.sessionId), g = raum.gegner, zs = raum.zombies; raum.takten = () => {}; g.t = 1e9; raum.einst.truppen.haeuser = 0;
    const o = offenerPlatz(18), stellen = () => { l.x = o.x; l.z = o.z; l.ebene = 0; l.queue.length = 0; l.versteckt = { art: 'test' }; l.lp = 100; l.unten = false; }, takt = (sek, f) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); stellen(); if (f?.() === false) return i / 20; } return sek; };
    stellen(); assert.ok(g.verstaerkung(l, 'bw', 4) >= 3); const bw = g.soldaten('bw'), auf = () => bw.filter(z => !z.tot).forEach((z, i) => { z.x = o.x + 2 + i * 1.6; z.z = o.z - 3 + i * 1.3; z.ebene = 0; z.blick = 0; z.taumelT = 0; z.hingelegt = false; }); auf();
    const alt = zs.rnd; zs.rnd = () => 0.01; const w = bw[0], schuss = { schuss: true, von: { x: w.x, z: w.z + 40 } }, tot0 = zs.besiegt ?? 0;
    // ein Schuss, der ihn sonst töten würde
    w.lp = 10; assert.equal(zs.treffer(w, 30, w.x, w.z, null, schuss), false, 'fällt nicht'); assert.ok(w.verwundet && !w.tot); assert.equal(zs.besiegt ?? 0, tot0); assert.ok(zombieMerkmal(w) & MERKMAL_KRIECHT && zombieRolle(zombieMerkmal(w)) === TUN.rettung);
    assert.ok(!g.ziele(new Map()).has('~s' + w.id), 'kein Ziel'); zs.rnd = alt;
    const phasen = new Set(), x0 = w.x, z0 = w.z; let weit = 0, abstand = 0, retter = null;
    const dauer = takt(45, () => { const r = w.verwundet?.retter; if (r) { retter = r; phasen.add(r.rettung.phase); if (r.rettung.phase === 'ziehen' && r.rettung.t > 0.2) { abstand = Math.max(abstand, Math.hypot(r.x - w.x, r.z - w.z)); weit = Math.hypot(w.x - x0, w.z - z0); assert.equal(zombieRolle(zombieMerkmal(r)), TUN.rettung); } } return !!w.verwundet; });
    console.log(`   geborgen nach ${dauer.toFixed(1)} s, ${weit.toFixed(1)} m gezogen, Abstand höchstens ${abstand.toFixed(2)} m, LP ${w.lp.toFixed(0)}/${w.lpMax}`);
    assert.deepEqual([...phasen], ['hin', 'ziehen', 'verbinden']); assert.ok(weit > 2, 'gezogen: ' + weit); assert.ok(abstand < 1.7, 'an der Hand: ' + abstand); assert.ok(!w.verwundet && !w.tot && w.lp >= w.lpMax * VERWUNDET.lp - 1); assert.ok(!retter.rettet, 'Kamerad wieder frei'); assert.ok(w.humpelt > 0);
    // danach humpelt er: nie schneller als HUMPELN_KI.tempo
    let weg = 0, p = [w.x, w.z], lag = !!w.hingelegt; takt(4, () => { if (!!w.hingelegt === lag) weg += Math.hypot(w.x - p[0], w.z - p[1]); lag = !!w.hingelegt; p = [w.x, w.z]; }); assert.ok(weg / 4 < HUMPELN_KI.tempo + 0.2, 'humpelt: ' + (weg / 4).toFixed(2) + ' m/s');   // ohne das Vorrücken beim Hinlegen (lagezeiten.mjs)
    // der zweite Treffer im Liegen tötet; Kopfschuss und Sprengwirkung töten gleich; N-Soldaten fallen wie bisher
    auf(); zs.rnd = () => 0.01; const u = bw[1]; u.lp = 5; zs.treffer(u, 30, u.x, u.z, null, { schuss: true, von: { x: u.x, z: u.z + 40 } }); assert.ok(u.verwundet); assert.equal(zs.treffer(u, 30, u.x, u.z, null, { schuss: true }), true); assert.ok(u.tot);
    const k = bw[2]; k.lp = 5; assert.equal(zs.treffer(k, 30, k.x, k.z, null, { schuss: true, kopf: true }), true, 'Kopfschuss'); zs.rnd = alt;
    // Feuergefecht: Magazine werden leer, beim Nachladen fällt kein Schuss
    g.verstaerkung(l, 'bw', 4); assert.ok(g.trupp(g.spieler('n'), 5, 45, false, false, 'n') >= 3); const nn = g.soldaten('n'); zs.rnd = () => 0.01; const n0 = nn[0]; n0.lp = 5; assert.equal(zs.treffer(n0, 30, n0.x, n0.z, null, { schuss: true, von: { x: n0.x, z: n0.z + 30 } }), true, 'N fällt'); zs.rnd = alt;
    let laedt = 0, falsch = 0, quer = 0; const war = new Set(), bc = raum.broadcast.bind(raum); raum.broadcast = (n, m, ...r) => { if (n === 'gs') for (const e of m) { const z = zs.liste.get(String(e[0])); if (z?.laedtT > 0 && z.laedtN > 1) falsch++; } return bc(n, m, ...r); };
    const ort = new Map(); takt(70, () => { for (const z of zs.liste.values()) if (z.soldat && !z.tot) { z.lp = z.lpMax; if (z.laedtT > 0) { z.laedtN = (z.laedtN ?? 0) + 1; if (!war.has(z.id)) { war.add(z.id); laedt++; } } else { z.laedtN = 0; war.delete(z.id); }
      const q = ort.get(z.id); if (q && z.schaut !== undefined && z.anim === ZA.gehen) { const d = Math.hypot(z.x - q[0], z.z - q[1]); if (d > 0.03) { const r = Math.atan2(z.x - q[0], z.z - q[1]) - z.schaut; if (Math.cos(r) < 0.7) quer++; } } ort.set(z.id, [z.x, z.z]); } });
    console.log(`   nachgeladen ${laedt}-mal, ${quer} Takte seit- oder rückwärts`); assert.ok(laedt > 0, 'Nachladen'); assert.equal(falsch, 0, 'kein Schuss beim Nachladen'); assert.ok(quer > 0, 'seitwärts mit Blick zum Feind');
  } finally { await s.gracefullyShutdown(false).catch(() => {}); }
});

test('Handgelenk der Stützhand: höchstens die erlaubte Beugung, die Handfläche bleibt am Gewehr; KI-Soldaten laufen mit den freien Clips', async () => {
  const THREE = await import('three'), { armAnZiel } = await import('../client/griffik.mjs'), fs = await import('node:fs');
  const arm = new THREE.Bone(), unter = new THREE.Bone(), hand = new THREE.Bone(), rahmen = new THREE.Object3D(), wurzel = new THREE.Group(); wurzel.add(arm); arm.add(unter); unter.add(hand); hand.add(rahmen);
  unter.position.y = -0.28; hand.position.y = -0.26; rahmen.position.y = -0.09; wurzel.updateMatrixWorld(true);
  const v = o => o.getWorldPosition(new THREE.Vector3()), knick = () => v(hand).sub(v(unter)).angleTo(v(rahmen).sub(v(hand))) / G, ziel = new THREE.Vector3(0.1, -0.1, 0.3), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(2.6, 0, 0)), pol = new THREE.Vector3(0.5, -1, 0);
  armAnZiel({ arm, unter, hand, rahmen }, ziel, q, pol, 1); const frei = knick(); assert.ok(frei > 75, 'ohne Grenze überdehnt: ' + frei.toFixed(0)); assert.ok(v(rahmen).distanceTo(ziel) < 0.01);
  armAnZiel({ arm, unter, hand, rahmen }, ziel, q, pol, 1, 58 * G); assert.ok(knick() < 63, 'mit Grenze: ' + knick().toFixed(0)); assert.ok(v(rahmen).distanceTo(ziel) < 0.015, 'Handfläche bleibt am Ziel');
  for (const f of ['gegnerklient', 'militaerklient', 'stuetzpunktklient']) assert.match(fs.readFileSync(new URL(`../client/${f}.mjs`, import.meta.url), 'utf8'), /new Figur\([^\n]*mixamo: false/, f);
});
