// 0.77.0 Seitenwahl im echten Chrome (ohne google-chrome übersprungen): Startseite mit Wahl „Angreifer N“, Start hinter der Linie, Bundeswehr-Trupp als Gegner
// wird gezeichnet (Figuren der Posten mit G36, MG3, Panzerfaust). Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Seitenwahl: Angreifer N gegen einen Trupp der Bundeswehr', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, menschen: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?name=Probe&sprache=aus&zeit=13:00`, { breite: 1280, hoehe: 720 });
    const bild = async n => { if (BILDER) await A.shot(path.join(BILDER, n)); };
    assert.ok(await A.warteBis("!document.getElementById('start-knopf').disabled", 150000), 'Startseite bereit ' + JSON.stringify(A.fehler.slice(0, 3)));
    assert.equal(await A.ev("!!document.getElementById('start-seite')"), false, 'Seite folgt dem Reiter, keine Radioknöpfe mehr');
    await A.ev("document.querySelector('[data-gruppenwahl=\"n\"]').click()"); await sleep(1500); await bild('1_start.png');
    await A.ev("document.getElementById('start-knopf').click()");
    assert.ok(await A.warteBis('!!window.__z3d?.netz?.id', 60000), 'Spiel läuft');
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), f = raum.gegner.front;
    assert.equal(l.seite, 'n'); assert.ok(jenseits(f, l) > 100, 'hinter der Linie ' + jenseits(f, l));
    l.suUnsterblich = true; raum.einst.truppen.grund = 0; raum.einst.truppen.jeSpieler = 0; raum.einst.truppen.haeuser = 0;
    await sleep(3000);
    const n = raum.gegner.trupp(raum.gegner.spieler('bw'), 4, 25, false, false, 'bw'); assert.ok(n >= 3, 'Trupp ' + n);
    const bw = raum.gegner.soldaten('bw');
    // in einer Reihe 9 m vor dem Spieler, ruhig (damit sie im Bild stehen)
    const w = l.blick ?? 0;
    bw.forEach((z, i) => { z.x = l.x + Math.sin(w) * 9 + Math.cos(w) * (i - 1.5) * 1.6; z.z = l.z + Math.cos(w) * 9 - Math.sin(w) * (i - 1.5) * 1.6; z.ebene = 0; z.blick = w + Math.PI; });
    assert.ok(await A.warteBis(`__z3d.gegner && [...__z3d.gegner.figuren.values()].filter(e => e.fig).length >= ${bw.length}`, 40000), 'Figuren gezeichnet ' + await A.ev('__z3d.gegner ? [...__z3d.gegner.figuren.values()].map(e => e.art + ":" + !!e.fig).join(",") : "kein gegner"'));
    for (let i = 0; i < 2; i++) { await A.ev(`(() => { const q = __z3d; q.kameraFrei = true; const y = q.gelaende.terrainAn(${l.x}, ${l.z}); q.szene.kamera.position.set(${l.x} + ${Math.sin(w) * 2}, y + 1.7, ${l.z} + ${Math.cos(w) * 2}); q.szene.kamera.lookAt(${l.x + Math.sin(w) * 9}, y + 1.1, ${l.z + Math.cos(w) * 9}); })()`); await sleep(1500); }
    await bild('2_bw_trupp.png');
    assert.deepEqual(A.fehler, []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
