// 0.99.0 im echten Chrome: vier Wachen sichern einen verlassenen Leopard rundum; zwei Wachen halten Gefangene mit Gewehr im Anschlag. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('0.99.0 Fahrzeugwache und Gefangenenwache im Bild', { skip: !chromeDa, timeout: 400000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Probe&sprache=aus&zeit=12:00&wetter=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.gegner && !!__z3d.netz.id', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), W = raum.fahrzeugwache;
    raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, einschlag: 0, stuetzpunkt: false, vorruecken: false, haeuserkampf: false, fahrzeugwache: false });
    l.suUnsterblich = true; l.suUnsichtbar = true; l.schutzT = 999;
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    const kamera = (x, hoch, z, lx, ly, lz) => A.ev(`(() => { const q = __z3d; q.kameraFrei = true; q.szene.kamera.position.set(${x}, q.gelaende.terrainAn(${x}, ${z}) + ${hoch}, ${z}); q.szene.kamera.lookAt(${lx}, q.gelaende.terrainAn(${lx}, ${lz}) + ${ly}, ${lz}); })()`);

    // Leopard, verlassen; die Wachen stehen schon an ihren Plätzen (der Weg dorthin ist im Server-Test geprüft)
    const f0 = raum.fahr.liste.find(f => f.art === 'leopard'), k = raum.welt.kollision; let f = null;
    for (let v = 0; v < 800 && !f; v++) { const a = v * 0.9, e = 30 + (v % 17) * 6, x = l.x + Math.sin(a) * e, z = l.z + Math.cos(a) * e; if (!k.blockiert(x, z, 9) && [[12, 0], [-12, 0], [0, 12], [0, -12]].every(([u, v2]) => raum.welt.innen.hausAn(x + u, z + v2) < 0 && !k.blockiert(x + u, z + v2, 1))) f = raum.fahr.hinstellen(f0, x, z, 1.2); }
    f.war = true; const w = W.starten(f, { sofort: true }); assert.ok(w, 'Wache');
    for (const [i, z] of W.mitglieder(w).entries()) { const p = z.s.wache.post; z.x = p.x; z.z = p.z; z.blick = p.blick; z.s.wache.da = true; z.lp = z.lpMax = 1e7; }
    assert.ok(await A.warteBis(`[...(__z3d.gegner.figuren.values())].filter(e => e.fig).length >= 4`, 40000), 'Wachen im Client');
    await sleep(2500);
    await kamera(f.x - 13, 8, f.z - 13, f.x, 0.5, f.z); await bild('wache_fahrzeug_oben.png');
    const m = W.mitglieder(w)[0], p0 = m.s.wache.post;
    await kamera(p0.x - Math.sin(p0.blick) * 4, 1.8, p0.z - Math.cos(p0.blick) * 4, f.x, 1.0, f.z); await bild('wache_fahrzeug_nah.png');

    // Gefangene mit zwei Wachen: zu Anna holen
    raum.aufgaben.soll = () => 9; raum.aufgaben.platzMachen('gefangene'); const a = raum.aufgaben.ziehen('gefangene'); assert.ok(a, 'Auftrag'); const d = a.d;
    let ziel = null; for (let v = 0; v < 400 && !ziel; v++) { const a = v * 0.9 + 2, e = 30 + (v % 9) * 4, x = l.x + Math.sin(a) * e, z = l.z + Math.cos(a) * e; if (!k.blockiert(x, z, 8) && raum.welt.innen.hausAn(x, z) < 0 && Math.hypot(x - f.x, z - f.z) > 40) ziel = { x, z }; }
    const dx = ziel.x - d.ort.x, dz = ziel.z - d.ort.z; for (const z of [...d.gef, ...d.waechter, ...(d.wachen ? [...raum.zombies.liste.values()].filter(q => q.trupp === d.wachen) : [])]) { z.x += dx; z.z += dz; }
    d.ort = ziel; for (const z of d.waechter) z.lp = z.lpMax = 1e7;
    await sleep(4000);
    const mitte = d.waechter[0]; await kamera(mitte.x + 3, 2.0, mitte.z + 5, ziel.x, 1.0, ziel.z); await bild('gefangene_wachen.png');
    await kamera(ziel.x + 9, 7, ziel.z + 9, ziel.x, 0.8, ziel.z); await bild('gefangene_wachen_weit.png');
    assert.ok(d.waechter.every(z => z.sturm), 'Wachen halten');
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
