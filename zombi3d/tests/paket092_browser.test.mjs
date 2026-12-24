// 0.92.0 im echten Chrome: Leopard, G = Zielerfassung (Turm schwenkt auf den Feindsoldaten neben der Blickrichtung), B = Autofeuer (Kanone schießt, sobald das Rohr steht).
// Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { ZOMBIE_TYPEN, ZA } from '../gemeinsam/regeln.mjs';
import { FAHRZEUGE, zielSeite } from '../gemeinsam/fahrzeuge.mjs';
import { freierPort, bis, offenerPlatz, offenerPlatzImBild } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('0.92.0 Zielerfassung und Autofeuer im Leopard', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, kanone_pause: 2, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Panzer&sprache=aus&seite=bw&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.wk && !!__z3d.netz.id && !!__z3d.fahrK', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), o = await offenerPlatzImBild(A, 40);
    raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0 }); l.suUnsterblich = true;
    const leo = raum.fahr.liste.find(f => f.art === 'leopard' && !f.platt); assert.ok(leo, 'Leopard da');
    const setze = (f, x, z, w) => { f.x = x; f.z = z; f.w = w; f.turm = w; f.v = 0; raum.welt.kollision.hind.versetze(f.k, x, z, w); raum.fahr.aktivieren(f); };
    setze(leo, o.x, o.z - 20, 0);
    const taste = async (code) => { await A.ev(`dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', bubbles: true }))`); await A.ev(`dispatchEvent(new KeyboardEvent('keyup', { code: '${code}', bubbles: true }))`); };
    l.x = o.x + 3.2; l.z = o.z - 21; l.queue.length = 0;
    assert.ok(await A.warteBis(`/Leopard einsteigen/.test(document.getElementById('kistenhinweis').textContent)`, 15000), 'am Panzer');
    await taste('KeyE');
    assert.ok(await bis(() => l.fz === leo.k, 5000), 'eingestiegen'); assert.ok(await A.warteBis('__z3d.fahrK.drin', 5000));
    assert.ok(await A.warteBis(`!document.getElementById('erfassung').hidden`, 5000), 'Knöpfe Zielerfassung/Autofeuer im Turm');
    // Feindsoldat 30 m vor dem Panzer, 25° rechts der Blickrichtung (Kamera schaut nach +z)
    const w = -0.44, ziel = { x: leo.x + Math.sin(w) * 30, z: leo.z + Math.cos(w) * 30 };
    // seit 0.96.0 erfasst der Panzer nur noch Fahrzeuge, keine einzelnen Soldaten
    const s = raum.fahr.liste.find(q => FAHRZEUGE[q.art]?.ziel && zielSeite(q.art) === 'n' && !q.platt);
    const halten = setInterval(() => { Object.assign(s, { x: ziel.x, z: ziel.z, w: 0, v: 0, platt: false }); raum.welt.kollision.hind.versetze(s.k, ziel.x, ziel.z, 0); raum.fahr.aktivieren(s); l.lp = 100; }, 50);
    try {
      await sleep(1500);
      const turmVor = await A.ev('__z3d.fahrNetz.turm.turm');
      await taste('KeyG');
      assert.ok(await A.warteBis(`!!__z3d.fahrK.erfassung.ziel && __z3d.fahrK.erfassung.ziel.id === 'f${s.k}'`, 5000), 'Ziel erfasst');
      const soll = Math.atan2(ziel.x - leo.x, ziel.z - leo.z);
      assert.ok(await A.warteBis(`Math.abs(Math.atan2(Math.sin(__z3d.fahrNetz.turm.turm - (${soll})), Math.cos(__z3d.fahrNetz.turm.turm - (${soll})))) < 0.06`, 8000), `Turm schwenkt aufs Ziel (vorher ${turmVor.toFixed(2)}, soll ${soll.toFixed(2)})`);
      assert.equal(await A.ev(`document.querySelector('#erfassung [data-erf="ziel"]').classList.contains('an')`), true);
      if (BILDER) await A.shot(path.join(BILDER, 'erfassung.png'));
      // B: Autofeuer – die Kanone schießt von selbst
      await A.ev('(() => { const f = __z3d.fahrNetz, k = f.kanone.bind(f); window.__schuesse = 0; f.kanone = (...a) => { window.__schuesse++; return k(...a); }; })()');
      await taste('KeyB');
      assert.ok(await A.warteBis('window.__schuesse > 0', 8000), 'Autofeuer schießt');
      if (BILDER) await A.shot(path.join(BILDER, 'autofeuer.png'));
      await taste('KeyB'); await taste('KeyG');
      const n = await A.ev('window.__schuesse'); await sleep(2500);
      assert.equal(await A.ev('window.__schuesse'), n, 'aus: kein Schuss mehr'); assert.equal(await A.ev('__z3d.fahrK.erfassung.ziel'), null);
      assert.equal(await A.ev(`JSON.parse(localStorage.getItem('zombi3d.einstellungen') ?? '{}').zielErfassung ?? 'kein Schlüssel'`) !== true, true, 'gemerkt (aus)');
    } finally { clearInterval(halten); }
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

test('0.92.0 Karte zeigt nur Militär (Feinde erst gesichtet), K = Bot-Modus', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { spielart: 'gefecht', zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, menschen: 0, bots: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Karte&sprache=aus&seite=bw&zeit=13:00&wetter=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.kartenFahrzeuge && !!__z3d.netz.id && __z3d.minikarte?.gezeichnet > 0', 150000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), o = offenerPlatz(40);
    raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { grund: 0, jeSpieler: 0, haeuser: 0, kolonne: 0, aufklaerung: 0, grossangriff: 0 }); l.suUnsterblich = true;
    const setze = (f, x, z) => { f.x = x; f.z = z; f.w = 0; f.v = 0; raum.welt.kollision.hind.versetze(f.k, x, z, 0); raum.fahr.aktivieren(f); };
    const leo = raum.fahr.liste.find(f => f.art === 'leopard' && !f.platt); setze(leo, o.x + 12, o.z);
    const feind = raum.fahr.liste.find(f => FAHRZEUGE[f.art]?.ziel && zielSeite(f.art) === 'n' && !f.platt);
    const zivil = raum.fahr.liste.find(f => FAHRZEUGE[f.art]?.zivil && !f.platt); if (zivil) setze(zivil, o.x - 12, o.z);
    l.x = o.x; l.z = o.z; l.queue.length = 0; await sleep(2500);
    const karte = () => A.ev(`(() => { const p = __z3d.netz.ich; return __z3d.kartenFahrzeuge({ x: p.x, z: p.z }, null).map(f => [Math.round(f.x), Math.round(f.z), f.farbe]); })()`);
    let k = await karte();
    assert.ok(k.some(([x, z, c]) => Math.abs(x - leo.x) < 2 && Math.abs(z - leo.z) < 2 && c === '#4fc3f7'), 'eigener Leopard blau ' + JSON.stringify(k));
    if (zivil) assert.ok(!k.some(([x, z]) => Math.abs(x - zivil.x) < 2 && Math.abs(z - zivil.z) < 2), 'Zivilauto nicht auf der Karte');
    if (feind) {
      assert.ok(!k.some(([, , c]) => c === '#ff5252'), 'noch kein Feind gesichtet');
      setze(feind, o.x, o.z + 40); await sleep(2500); k = await karte(); await sleep(700); k = await karte();
      // 0.99.63: Feindfahrzeuge zeigt die Lagekarte der eigenen Seite, nicht mehr diese Liste
      assert.ok(!k.some(([x, z, c]) => c === '#ff5252'), `Feind ${feind.art} gesichtet rot ` + JSON.stringify(k) + ' ' + JSON.stringify(await A.ev(`(() => { const f = __z3d.fahrNetz.fz.get(${feind.k}), p = __z3d.fahrNetz.lage(${feind.k}); return [f?.art, f?.flags, p && [p.x, p.z], __z3d.daten?.autos?.length, ${feind.k}]; })()`)) + ` server ${feind.x.toFixed(0)},${feind.z.toFixed(0)}`);
    }
    // K: Bot-Modus an und wieder aus
    const taste = async (code) => { await A.ev(`dispatchEvent(new KeyboardEvent('keydown', { code: '${code}', bubbles: true }))`); await A.ev(`dispatchEvent(new KeyboardEvent('keyup', { code: '${code}', bubbles: true }))`); };
    await taste('KeyK');
    assert.ok(await bis(() => l.botModus === true && !!l.afkBot, 5000), 'Server: Bot-Modus an');
    assert.ok(await A.warteBis(`__z3d.botModusAn && document.body.classList.contains('botmodus') && !document.getElementById('botmodus-zeile').hidden`, 5000), 'Anzeige Bot-Modus');
    await sleep(3000);
    assert.equal(l.botModus, true, 'bleibt an');
    await taste('KeyK');
    assert.ok(await bis(() => !l.botModus && !l.afkBot, 5000), 'Server: Bot-Modus aus');
    assert.ok(await A.warteBis(`!__z3d.botModusAn && document.getElementById('botmodus-zeile').hidden`, 5000), 'Anzeige aus');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
