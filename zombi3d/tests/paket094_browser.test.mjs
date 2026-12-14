// 0.94.0 im echten Chrome: Karte mit Koordinatengitter und Auftragsmarke, Aufgabenanzeige mit „Pkt …“, eigene Position als Pkt an der Karte, Gefangene mit E-Hinweis.
// Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { pktVon } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('0.94.0 Karte mit Gitter und Auftragsmarke, Aufgabenanzeige mit Pkt, Gefangene', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Anna&sprache=aus&seite=bw&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.wk && !!__z3d.netz.id && !!__z3d.minikarte', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), o = raum.welt.start[0], R = rahmen(raum.welt.meta);
    Object.assign(raum.einst.truppen, { auftraege: true, auftragAnzahl: 2, auftragPause: 600, auftragHalten: 4, grund: 0, jeSpieler: 0, hoechstens: 0, einschlag: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0, haeuser: 0 }); raum.gegner.t = 1e9; l.suUnsterblich = true;
    Object.assign(l, { x: o.x, z: o.z }); l.queue.length = 0;
    const AS = raum.aufgaben; AS.liste = []; AS.pausen = [];
    const q1 = AS.ziehen('halten'), q2 = AS.ziehen('zerstoeren'); assert.ok(q1 && q2); AS.t = 1;
    const frei = offenerPlatz(30); Object.assign(l, { x: frei.x, z: frei.z }); l.queue.length = 0;   // fürs Bild: unter freiem Himmel, nicht im Safehouse
    assert.ok(await A.warteBis(`document.querySelectorAll('#aufgaben .aufg').length >= 2`, 10000), 'zwei Aufträge im HUD');   // 0.99.196: dazu die Zeile „Runde 1 von 3“ (seit 0.99.47)
    const texte = await A.ev(`[...document.querySelectorAll('#aufgaben .text')].map(e => e.textContent)`);
    assert.ok(texte.filter(t => !/^Runde /.test(t)).every(t => /Pkt \d{4}/.test(t)), 'Pkt in der Anzeige: ' + texte.join(' | '));
    const soll = 'Pkt ' + pktVon(l.x, l.z, R).text;
    assert.ok(await A.warteBis(`document.getElementById('pkt') && !document.getElementById('pkt').hidden && document.getElementById('pkt').textContent === '${soll}'`, 8000), 'eigene Position an der Karte: ' + await A.ev(`document.getElementById('pkt')?.textContent`));
    await sleep(800);
    if (BILDER) await A.shot(path.join(BILDER, 'auftraege_hud_karte.png'));
    {   // 0.99.196 gelber Pfeil zum nächsten Auftrag, wenn er außerhalb der Eckkarte liegt; Safehouse nicht am Rand
      const fern = Math.min(...[q1, q2].map(a => a.d?.ort).filter(Boolean).map(o => Math.hypot(o.x - l.x, o.z - l.z)));
      const zp = await A.ev(`__z3d.minikarte.zuletzt.zielPfeil`);
      if (fern > 100) assert.ok(zp && Math.abs(zp[2] - fern) < 15, `Zielpfeil zu ${Math.round(fern)} m: ` + JSON.stringify(zp));
      else assert.equal(zp, null, 'Auftrag in der Eckkarte: kein Pfeil');
    }
    await A.ev(`__z3d.minikarte.umschalten(true)`); await sleep(1200);
    assert.ok(await A.ev(`__z3d.minikarte.zuletzt.aufgaben === 2`), 'beide Marken auf der Karte');
    if (BILDER) await A.shot(path.join(BILDER, 'auftraege_karte_gross.png'));
    await A.ev(`__z3d.minikarte.uebersicht(true)`); await sleep(2500);
    if (BILDER) await A.shot(path.join(BILDER, 'auftraege_karte_ganz.png'));
    await A.ev(`__z3d.minikarte.uebersicht(false); __z3d.minikarte.umschalten(false)`);
    // Gefangene: hingehen, E-Hinweis
    Object.assign(l, { x: o.x, z: o.z }); AS.liste = []; const q3 = AS.ziehen('gefangene'); assert.ok(q3); AS.t = 1;
    const g = q3.d.gef[0]; Object.assign(l, { x: g.x + 2.2, z: g.z, blick: Math.atan2(g.x - g.x - 2.2, 0) }); l.queue.length = 0; raum.gegner.soldaten('n').forEach(z => raum.zombies.liste.delete(z.id));
    assert.ok(await A.warteBis(`/Gefangenen befreien/.test(document.getElementById('kistenhinweis').textContent)`, 15000), 'E-Hinweis bei den Gefangenen: ' + await A.ev(`document.getElementById('kistenhinweis').textContent`));
    await sleep(1200);
    if (BILDER) await A.shot(path.join(BILDER, 'auftraege_gefangene.png'));
    await A.ev(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true }))`); await A.ev(`dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', bubbles: true }))`);
    assert.ok(await bis(() => !!l.aktion || q3.d.frei > 0, 4000), 'E startet das Befreien');
    assert.ok(await bis(() => q3.d.frei >= 1, 6000), 'nach 3 s befreit');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
