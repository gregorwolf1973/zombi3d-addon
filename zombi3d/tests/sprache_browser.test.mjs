// Sprache und Chat im echten Chrome (zwei Instanzen mit künstlichem Mikrofon; ohne google-chrome übersprungen):
// 1. WebRTC kommt zustande, Ton kommt an (getStats: bytesReceived wächst, Pegel hinter dem Lautstärkeknoten > 0), Sprecheranzeige.
// 2. Weit weg ohne Funkgerät still; mit zwei Funkgeräten Funkkanal, auch außerhalb des Sichtfilters.
// 3. Chat: Enter öffnet, Nachricht kommt beim anderen an (Zähler, Meldung, Verlauf).
// 4. Server-Umweg (?sprache=server): Pakete kommen über den Server an und werden abgespielt.
// Bilder: mit BILDER=<Ordner> werden Bildschirmfotos abgelegt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen, FAKE_MIKRO } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });
const bild = async (tab, name) => { if (BILDER) await tab.shot(path.join(BILDER, name)); };
// Pegel (RMS) hinter dem Lautstärkeknoten `welcher` der ersten Verbindung, gemessen über 600 ms (das künstliche Mikrofon piept in Abständen)
const pegelJs = (quelle, welcher) => `(async () => { const p = [...__z3d.sprache.${quelle}.values()][0]; if (!p?.knoten) return -1; const ac = __z3d.ton.listener.context, an = ac.createAnalyser(); an.fftSize = 2048; p.knoten.${welcher}.connect(an);
  const b = new Float32Array(an.fftSize); let max = 0; for (let i = 0; i < 12; i++) { await new Promise(r => setTimeout(r, 50)); an.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; max = Math.max(max, Math.sqrt(s / b.length)); }
  p.knoten.${welcher}.disconnect(an); return max; })()`;

test('Sprache im Browser: WebRTC zwischen zwei Clients, Entfernung, Funk, Chat, Server-Umweg', { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const cA = await chromeStarten({ port: await freierPort(), flags: FAKE_MIKRO }), cB = await chromeStarten({ port: await freierPort(), flags: FAKE_MIKRO });
  const alt = SpielRaum.einstellungen.sichtRadius;
  try {
    const seite = (name, zusatz = '') => `http://127.0.0.1:${port}/?auto&name=${name}&touch=0${zusatz}`, mass = { breite: 1180, hoehe: 820 };
    let A = await tabOeffnen(cA.port, seite('Anna'), mass), B = await tabOeffnen(cB.port, seite('Bernd'), mass);
    const bereit = 'window.__z3d?.sprache && !!__z3d.netz.id && __z3d.netz.anzahl === 2';
    assert.ok(await A.warteBis(bereit, 90000) && await B.warteBis(bereit, 90000), 'beide im Spiel ' + JSON.stringify([A.fehler.slice(0, 3), B.fehler.slice(0, 3)]));
    const idA = await A.ev('__z3d.netz.id'), idB = await B.ev('__z3d.netz.id');

    // 1. Verbindung und Ton
    const stat = t => t.ev('__z3d.sprache.statistik()');
    const verbunden = t => t.warteBis(`(async () => { const s = await __z3d.sprache.statistik(); return s.length === 1 && s[0].zustand === 'connected' && s[0].bytes > 2000 && s[0].knoten; })()`, 40000);
    assert.ok(await verbunden(A), 'A empfängt Ton von B: ' + JSON.stringify(await stat(A))); assert.ok(await verbunden(B), 'B empfängt Ton von A: ' + JSON.stringify(await stat(B)));
    const s1 = (await stat(A))[0]; await sleep(1000); const s2 = (await stat(A))[0];
    assert.equal(s1.sid, idB); assert.ok(s2.bytes > s1.bytes, `bytesReceived wächst (${s1.bytes} → ${s2.bytes})`);
    assert.equal(await A.ev('__z3d.sprache.serverWeg.size'), 0, 'direkte Verbindung, kein Server-Umweg');
    assert.ok(await A.warteBis(`__z3d.sprache.pegel.get('${idB}')?.nah > 0.95`), 'beide in der Kirche: volle Lautstärke');
    const lautNah = await A.ev(pegelJs('peers', 'nah')); assert.ok(lautNah > 0.005, 'hörbarer Pegel hinter dem Nah-Knoten: ' + lautNah);
    assert.ok(await A.warteBis(`document.getElementById('sprecher').textContent.includes('Bernd spricht')`, 15000), 'Sprecheranzeige bei A: ' + JSON.stringify(await A.ev(`({ t: document.getElementById('sprecher').textContent, pegel: [...__z3d.sprache.pegel], mikro: __z3d.einst.mikro, kn: document.getElementById('sprachknopf').className })`)) + JSON.stringify(await B.ev(`({ ac: __z3d.ton.listener.context.state, sp: __z3d.sprache.statistik && 1, mikro: __z3d.einst.mikro, kn: document.getElementById('sprachknopf').className })`)));
    assert.equal(await A.ev(`document.getElementById('sprachknopf').className.includes('sendet')`), true, 'eigenes Mikrofon sendet');
    assert.ok(await A.warteBis('__z3d.ton.vorrang < 0.5', 15000), '16.12. Vorrang: andere Töne leiser, solange Bernd spricht'); assert.match(await A.ev('__z3d.sprache.kurz()'), /^d1\/s0 /);
    await bild(A, 'sprache_nah.png');

    // Mikrofon aus (Knopf) → der andere sieht ihn nicht mehr sprechen; wieder an
    await B.ev(`document.getElementById('sprachknopf').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, bubbles: true }))`);
    assert.equal(await B.ev('__z3d.einst.mikro'), 'aus'); assert.ok(await A.warteBis(`!document.getElementById('sprecher').textContent.includes('Bernd')`, 8000), 'Mikro aus: Sprecheranzeige verschwindet');
    { let rest = 1; for (let i = 0; i < 8 && !(rest < 0.002); i++) rest = await A.ev(pegelJs('peers', 'nah'));   // Rest im Jitter-Puffer läuft noch aus: kurz nachmessen, dann muss es still sein
      assert.ok(rest < 0.002, 'Mikro aus: kein Ton mehr: ' + rest); }
    // „Taste halten“: stumm, bis die Taste T gedrückt ist
    await B.ev(`(() => { const s = document.getElementById('menu-mikro'); s.value = 'taste'; s.onchange(); })()`); await sleep(800);
    assert.ok(await A.ev(pegelJs('peers', 'nah')) < 0.002, 'Taste halten: ohne Taste stumm');
    await B.rufe('Input.dispatchKeyEvent', { type: 'keyDown', key: 't', code: 'KeyT', windowsVirtualKeyCode: 84 });
    assert.ok(await A.warteBis(`document.getElementById('sprecher').textContent.includes('Bernd spricht')`, 8000), 'Taste T gehalten: Bernd spricht');
    await B.rufe('Input.dispatchKeyEvent', { type: 'keyUp', key: 't', code: 'KeyT', windowsVirtualKeyCode: 84 });
    await B.ev(`(() => { const s = document.getElementById('menu-mikro'); s.value = 'offen'; s.onchange(); })()`);
    assert.ok(await A.warteBis(`document.getElementById('sprecher').textContent.includes('Bernd spricht')`, 8000));

    // 2. Entfernung und Funk
    const raum = [...SpielRaum.alle][0], la = raum.lauf.get(idA), lb = raum.lauf.get(idB), o = offenerPlatz(10);
    la.x = o.x; la.z = o.z; lb.x = o.x + (o.x > 0 ? -150 : 150); lb.z = o.z;
    assert.ok(await A.warteBis(`__z3d.sprache.pegel.get('${idB}')?.nah === 0`, 15000), '150 m entfernt, ohne Funk: Lautstärke 0');
    await sleep(600);
    assert.ok(await A.ev(`[...__z3d.sprache.peers.values()][0].knoten.nah.gain.value`) < 0.01, 'Nah-Knoten zu'); assert.ok(await A.ev(pegelJs('peers', 'nah')) < 0.002, 'ohne Funk still');
    assert.equal(await A.ev(`__z3d.sprache.pegel.get('${idB}').funk`), 0);
    la.inv.hinzu('funkgeraet', 1); lb.inv.hinzu('funkgeraet', 1);
    assert.ok(await A.warteBis(`__z3d.sprache.pegel.get('${idB}')?.funk > 0.6`, 8000), 'zwei Funkgeräte: Funkkanal offen');
    await sleep(600);
    const lautFunk = await A.ev(pegelJs('peers', 'funk')); assert.ok(lautFunk > 0.003, 'Ton im Funkkanal (Bandpass): ' + lautFunk);
    assert.ok(await A.ev(pegelJs('peers', 'nah')) < 0.002, 'der Nah-Kanal bleibt still');
    assert.ok(await A.warteBis(`document.getElementById('sprecher').textContent.includes('Funk · Bernd spricht')`, 10000), 'Anzeige „Funk · Bernd spricht“');
    assert.equal(await A.ev(`document.getElementById('sprachknopf').className.includes('funk')`), true);
    await bild(A, 'sprache_funk.png');
    SpielRaum.einstellungen.sichtRadius = 50;   // B fällt aus dem Sichtfilter von A: Funk bleibt
    assert.ok(await A.warteBis('__z3d.netz.fremde().length === 0', 8000)); await sleep(400);
    assert.ok(await A.ev(`__z3d.sprache.pegel.get('${idB}').funk`) > 0.6, 'Funk auch außerhalb des Sichtfilters');
    SpielRaum.einstellungen.sichtRadius = alt;
    lb.inv.entferne('funkgeraet', 1);
    assert.ok(await A.warteBis(`__z3d.sprache.pegel.get('${idB}')?.funk === 0`, 8000), 'Funkgerät abgelegt: Funk zu');

    // 3. Chat
    await A.rufe('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }); await A.rufe('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    assert.ok(await A.warteBis('__z3d.chat.offen && __z3d.chat.tippt', 5000), 'Enter öffnet den Chat mit Schreibmarke im Feld');
    await A.rufe('Input.insertText', { text: 'Hallo Bernd, hörst du mich?' });
    await A.rufe('Input.dispatchKeyEvent', { type: 'keyDown', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 }); await A.rufe('Input.dispatchKeyEvent', { type: 'keyUp', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
    assert.equal(await A.ev('!!__z3d.steuerung.tasten.KeyW'), false, 'Tasten steuern beim Tippen nicht die Figur');
    await A.rufe('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }); await A.rufe('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    assert.ok(await B.warteBis(`document.getElementById('chatliste').textContent.includes('hörst du mich')`, 8000), 'Nachricht steht bei B im Verlauf');
    assert.equal(await B.ev(`document.getElementById('chatzaehler').textContent`), '1', 'Zähler ungelesen'); assert.match(await B.ev(`document.getElementById('meldung').textContent`), /Anna: Hallo Bernd/);
    assert.ok(await A.warteBis(`document.querySelectorAll('#chatliste .nachricht.ich').length === 1`, 5000), 'eigene Nachricht rechts');   // der Server-Rundruf kann bei A kurz nach B ankommen
    await B.ev(`document.getElementById('chatknopf').click()`); await B.rufe('Input.insertText', { text: 'Laut und deutlich' }); await B.ev(`document.getElementById('chatform').requestSubmit()`);
    assert.ok(await A.warteBis(`document.querySelectorAll('#chatliste .nachricht').length === 2`, 8000)); assert.equal(await B.ev(`document.getElementById('chatzaehler').hidden`), true);
    await sleep(300); await bild(A, 'chat.png');
    await A.rufe('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await A.rufe('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    assert.ok(await A.warteBis('!__z3d.chat.offen', 3000), 'Esc schließt den Chat'); assert.equal(await A.ev('__z3d.hud.menueOffen()'), false, 'Esc im Chat öffnet nicht das Menü');
    assert.deepEqual(A.fehler, [], 'keine Fehler bei A'); assert.deepEqual(B.fehler, [], 'keine Fehler bei B');

    // 4. Server-Umweg
    await A.schliessen(); await B.schliessen(); assert.ok(await bis(() => SpielRaum.alle.size === 0 || [...SpielRaum.alle][0].clients.length === 0, 8000));
    A = await tabOeffnen(cA.port, seite('Anna', '&sprache=server'), mass); B = await tabOeffnen(cB.port, seite('Bernd', '&sprache=server'), mass);
    assert.ok(await A.warteBis(bereit, 90000) && await B.warteBis(bereit, 90000), 'beide wieder im Spiel');
    assert.ok(await A.warteBis('__z3d.sprache.serverWeg.size === 1 && __z3d.sprache.peers.size === 0', 15000), 'Paar läuft über den Server');
    assert.ok(await A.warteBis('__z3d.sprache.relaisPakete() > 20', 30000), 'A bekommt Sprachpakete über den Server: ' + await A.ev('__z3d.sprache.relaisPakete()'));
    assert.ok(await B.warteBis('__z3d.sprache.relaisPakete() > 20', 30000), 'B bekommt Sprachpakete über den Server');
    const lautServer = await A.ev(pegelJs('relais', 'nah')); assert.ok(lautServer > 0.005, 'dekodierter Ton ist hörbar: ' + lautServer);
    assert.match(await A.ev(`document.getElementById('sprachknopf').title`), /über den Server: Bernd/);
    console.log('Serverweg:', await A.ev('__z3d.sprache.kurz()')); assert.match(await A.ev('__z3d.sprache.kurz()'), /^d0\/s1 p\d+ r\d+ v\d+$/);
    const raum2 = [...SpielRaum.alle].find(r => r.clients.length === 2), ids = [...raum2.lauf.keys()], l0 = raum2.lauf.get(ids[0]), l1 = raum2.lauf.get(ids[1]);
    l0.x = o.x; l0.z = o.z; l1.x = o.x + (o.x > 0 ? -150 : 150); l1.z = o.z; await sleep(1500);
    const n1 = await A.ev('__z3d.sprache.relaisPakete()'); await sleep(1500); const n2 = await A.ev('__z3d.sprache.relaisPakete()');
    assert.equal(n2, n1, 'weit weg ohne Funk: der Server leitet nichts mehr weiter');
    l0.inv.hinzu('funkgeraet', 1); l1.inv.hinzu('funkgeraet', 1);
    assert.ok(await A.warteBis(`__z3d.sprache.relaisPakete() > ${n2 + 10}`, 20000), 'mit zwei Funkgeräten kommen wieder Pakete (Funk über den Server)');
    assert.deepEqual(A.fehler, [], 'keine Fehler bei A (Serverweg)');
  } finally { SpielRaum.einstellungen.sichtRadius = alt; cA.beenden(); cB.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
