// Nahbereich: Zombies bleiben auf Armlänge, Schüsse auf nahe Zombies treffen sicher, Leichen liegen lange (begrenzt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZombieSystem, LEICHEN_MAX } from '../server/zombies.mjs';
import { SPIELER_ABSTAND } from '../server/zombie_ki.mjs';
import { ausOptionen, grundwerte, bereinige, GRUPPEN } from '../server/einstellungen.mjs';
import { schiesse, NAH_SCHUSS } from '../gemeinsam/schuss.mjs';
import { execFileSync } from 'node:child_process';
import { starte } from '../server/index.mjs';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { welt, offenerPlatz, freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }

const einst = () => ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 });
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const sys = () => { const z = new ZombieSystem({ welt, einst: einst(), rnd: mulberry(5) }); z.nachschubAn = false; return z; };

test('Zombies drängen sich nicht in den Spieler: Mindestabstand Armlänge, auch bei einem Haufen', () => {
  const o = offenerPlatz(16), s = sys(), sp = new Map([['s0', { x: o.x, z: o.z, ebene: 0, anim: 'stehen' }]]);
  const zs = [];
  for (let i = 0; i < 6; i++) { const w = i * 1.05, zz = s.spawn(o.x + Math.sin(w) * 7, o.z + Math.cos(w) * 7, 0); zz.ziel = 's0'; zz.reakT = 0; zs.push(zz); }
  const dicht = s.spawn(o.x + 0.1, o.z + 0.1, 0); zs.push(dicht);   // mitten im Spieler gestartet
  let min = Infinity;
  for (let t = 0; t < 12 / 0.05; t++) {
    s.schritt(0.05, sp, () => {});
    if (t > 40) for (const z of zs) min = Math.min(min, Math.hypot(z.x - o.x, z.z - o.z));
  }
  assert.ok(min >= SPIELER_ABSTAND - 0.02, 'Abstand zum Spieler ' + min.toFixed(2));
  assert.ok(zs.some(z => Math.hypot(z.x - o.x, z.z - o.z) < 1.5), 'sie kommen trotzdem nahe heran');
});

test('Schuss auf kurze Entfernung trifft den Zombie davor, auch wenn der Kamerastrahl darüber hinweggeht', () => {
  const o = offenerPlatz(10), g = welt.gelaende, y = g.hoeheAn(o.x, o.z);
  const auge = [o.x, y + 1.5, o.z];
  // Kamera 3,5 m hinter und 1,2 m über dem Schützen, Blick leicht abwärts auf einen fernen Punkt in Brusthöhe
  for (const abstand of [0.6, 1.0, 1.4, 2.2]) {
    const cam = [o.x, y + 2.7, o.z - 3.5], ziel = [o.x, y + 1.0, o.z + 25], dl = Math.hypot(ziel[0] - cam[0], ziel[1] - cam[1], ziel[2] - cam[2]), d = [0, (ziel[1] - cam[1]) / dl, (ziel[2] - cam[2]) / dl];
    const zombie = { id: '1', x: o.x, z: o.z + abstand, typ: 0 };
    const r = schiesse({ o: cam, d, auge, reichweite: 60, ziele: [zombie], kollision: welt.kollision, gelaende: g });
    assert.equal(r.art, 'zombie', `Treffer bei ${abstand} m (art ${r.art})`);
    assert.ok(Math.hypot(r.punkt[0] - zombie.x, r.punkt[2] - zombie.z) < 0.45, 'Trefferpunkt am Zombie');
  }
  // dahinter (> NAH_SCHUSS) bleibt es bei der Kamerastrahl-Rechnung; Zombie neben der Schusslinie wird nicht getroffen
  const cam = [o.x, y + 2.7, o.z - 3.5], d = [0, -0.05, 0.9987];
  const neben = schiesse({ o: cam, d, auge, reichweite: 60, ziele: [{ id: '2', x: o.x + 1.2, z: o.z + 1, typ: 0 }], kollision: welt.kollision, gelaende: g });
  assert.notEqual(neben.art, 'zombie', 'Zombie seitlich daneben bleibt unberührt');
  assert.ok(NAH_SCHUSS >= 2.5);
});

test('Leichen: Vorgabe 180 s, gespeicherte kleine Werte bleiben, höchstens LEICHEN_MAX', () => {
  assert.equal(grundwerte().kampf.leiche, 180);
  assert.equal(bereinige({ kampf: { leiche: 10 } }).kampf.leiche, 10, 'alter gespeicherter Wert wird nicht überschrieben');
  assert.equal(einst().leicheS, 180);
  const s = sys(), o = offenerPlatz(10); s.einst.level = 'sonstwo';   // 20.12. in Geretsried/Königsdorf gilt stattdessen die Grenze 300 (tests/leichen_dauerhaft.test.mjs)
  for (let i = 0; i < LEICHEN_MAX + 15; i++) { const z = s.spawn(o.x + (i % 10) * 0.5, o.z + Math.floor(i / 10) * 0.5, 0); s.treffer(z, 1e6, o.x, o.z); s.schritt(0.05, new Map([['s0', { x: o.x - 20, z: o.z, ebene: 0, anim: 'stehen' }]]), () => {}); }
  assert.equal([...s.liste.values()].filter(z => z.tot).length, LEICHEN_MAX);
  assert.ok(GRUPPEN.find(g => g.id === 'kampf').felder.find(f => f.k === 'leiche').vor === 180);
});

test('Browser: Blutlachen unter Leichen, Spritzer begrenzt und ausgeblendet, Zombies dicht an der Kamera durchsichtig', { skip: !chromeDa, timeout: 180000 }, async () => {
  const port = await freierPort(), srv = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort() });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Blut&touch=0&sprache=aus`, { breite: 900, hoehe: 600 });
    assert.ok(await A.warteBis('!!__z3d?.netz?.id && __z3d.perf.bild > 0', 90000), 'im Spiel ' + JSON.stringify(A.fehler.slice(0, 3)));
    // zwei Leichen → zwei Lachen, die wachsen; ohne Leiche blenden sie aus und verschwinden
    await A.ev(`(() => { const v = __z3d.netz.vor; __z3d.probeSetzen([101, 102].map((id, i) => ({ id: String(id), typ: 0, x: v.x + 3 + i, z: v.z + 3, blick: 0, anim: 4, lp: 0, ebene: v.ebene ?? 0 }))); return true; })()`);
    assert.ok(await A.warteBis('__z3d.blut.lachen.size === 2', 10000), 'Lachen entstehen');
    const r0 = await A.ev(`[...__z3d.blut.lachen.values()][0].r`);
    await A.ev(`__z3d.blut.aktualisieren(30); true`);
    assert.ok(r0 > 0.5 && await A.ev(`__z3d.blut.mesh.geometry.attributes.aAlpha.array[[...__z3d.blut.lachen.values()][0].i]`) === 1, 'Lache voll sichtbar');
    await A.ev(`__z3d.probeSetzen([]); true`);
    await A.ev(`(() => { const b = __z3d.blut; b.leichen([]); b.aktualisieren(3); return true; })()`);
    const halb = await A.ev(`__z3d.blut.mesh.geometry.attributes.aAlpha.array.filter(a => a > 0 && a < 1).length`);
    assert.ok(halb >= 2, 'Lachen blenden aus (statt hart zu verschwinden): ' + halb);
    await A.ev(`__z3d.blut.aktualisieren(10); true`);
    assert.equal(await A.ev(`__z3d.blut.anzahl`), 0, 'danach weg');
    // Spritzer: höchstens BLUT_MAX
    const n = await A.ev(`(() => { const b = __z3d.blut, v = __z3d.netz.vor; for (let i = 0; i < 400; i++) b.spritzer(v.x + 2, v.z + 2, 0, 1, 0, 0.2, 2); return b.anzahl; })()`);
    assert.ok(n <= 360 && n > 100, 'Spritzer begrenzt: ' + n);
    // Zombie dicht an der Kamera: Stufen unsichtbar → durchsichtig → voll
    const alphas = [];
    await A.ev(`(() => { __z3d.kameraFrei = true; const c = __z3d.szene.kamera, v = __z3d.netz.vor; c.position.set(v.x, __z3d.gelaende.hoeheAn(v.x, v.z, 0) + 1.4, v.z); c.updateMatrixWorld(true); return true; })()`);
    for (const abst of [0.2, 0.45, 0.9]) {   // waagerecht von der Körperachse (Kamera auf 1,4 m Höhe)
      alphas.push(await A.ev(`(async () => { const c = __z3d.szene.kamera.position, h = ${abst};
        __z3d.probeSetzen([{ id: '9', typ: 0, x: c.x, z: c.z + h, blick: 0, anim: 0, lp: 20, ebene: 0 }]); await new Promise(r => setTimeout(r, 300)); return __z3d.zd.aktiv.get('9').alpha; })()`));
    }
    assert.equal(alphas[0], 0); assert.ok(alphas[1] > 0 && alphas[1] < 1, 'durchsichtig ' + alphas[1]); assert.equal(alphas[2], 1);
    assert.deepEqual(A.fehler, [], JSON.stringify(A.fehler));
    await A.schliessen();
  } finally { chrome.beenden(); await srv.gracefullyShutdown(false).catch(() => {}); }
});
