// 0.82.0 Panzerkolonne im echten Chrome (ohne google-chrome übersprungen): fährt auf der Straße heran, hält, feuert. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Panzerkolonne im Bild', { skip: !chromeDa, timeout: 400000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=13:00`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), f = raum.gegner.front, k = raum.welt.kollision;
    l.suUnsterblich = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0;
    const netz = fahrNetz(raum.welt), platz = netz.knoten.find(q => !q.zufahrt && jenseits(f, q) < -30 && jenseits(f, q) > -120 && !k.blockiert(q.x + 6, q.z, 1.5));
    l.x = platz.x + 6; l.z = platz.z; l.queue.length = 0; await sleep(3000);
    const K = raum.kolonnen.starten('n', l, [250, 550]); assert.ok(K);
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    for (let i = 0; i < 20 && K.s < 140; i++) await sleep(1000);
    // neben der fahrenden Kolonne
    const g = K.glieder[0], w = g.w;
    for (let i = 0; i < 6; i++) { await A.ev(`(() => { const q = __z3d, f = q.fahrNetz?.liste?.[${g.k}] ?? null; q.kameraFrei = true; const x = ${g.x} + Math.cos(${w}) * 14 + Math.sin(${w}) * 14, z = ${g.z} - Math.sin(${w}) * 14 + Math.cos(${w}) * 14; q.szene.kamera.position.set(x, q.gelaende.terrainAn(x, z) + 3, z); q.szene.kamera.lookAt(${g.x} - Math.sin(${w}) * 18, q.gelaende.terrainAn(${g.x}, ${g.z}) + 1.5, ${g.z} - Math.cos(${w}) * 18); })()`); await sleep(300); }
    await bild('1_fahrt.png');
    const pruef = await A.ev(`(() => { const q = __z3d, THREE = q.szene.kamera.constructor; const aus = []; for (const g of ${JSON.stringify(K.glieder.map(g => g.k))}) { const o = q.fahrK.dar.objekte.get(g); if (!o) { aus.push(null); continue; } o.g.updateMatrixWorld(true); const e = o.g.matrixWorld.elements, r = o.rohr ?? o.turm; let rz = null; if (r) { const m = r.matrixWorld.elements; rz = Math.atan2(m[8], m[10]); } aus.push({ wanne: Math.atan2(e[8], e[10]), rohr: rz, art: o.art }); } return aus; })()`);
    pruef.forEach((c, i) => assert.ok(c && Math.abs(Math.atan2(Math.sin(c.wanne - K.glieder[i].w), Math.cos(c.wanne - K.glieder[i].w))) < 0.4, 'Modell in Fahrtrichtung ' + JSON.stringify(c) + ' Server ' + K.glieder[i].w));
    for (let i = 0; i < 120 && K.phase !== 'kampf'; i++) await sleep(1000);
    assert.equal(K.phase, 'kampf');
    let schuss = false; const bc = raum.broadcast.bind(raum); raum.broadcast = (n, m, ...r) => { if (n === 'kn') schuss = true; return bc(n, m, ...r); };
    for (let i = 0; i < 90 && !schuss; i++) await sleep(1000);
    // von hinten über die Kolonne
    const h = K.glieder.at(-1), hw = h.w;
    await A.ev(`(() => { const q = __z3d; const x = ${h.x} - Math.sin(${hw}) * 16, z = ${h.z} - Math.cos(${hw}) * 16; q.szene.kamera.position.set(x, q.gelaende.terrainAn(x, z) + 7, z); q.szene.kamera.lookAt(${K.glieder[0].x}, q.gelaende.terrainAn(${K.glieder[0].x}, ${K.glieder[0].z}) + 1, ${K.glieder[0].z}); })()`); await sleep(1500);
    await bild('2_halt.png');
    console.log('   Schuss gesehen:', schuss, 'Soldaten N:', raum.gegner.soldaten('n').length);
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
