// Werkstatt im echten Chrome (headless, GPU wenn vorhanden; ohne google-chrome wird übersprungen), seit E5 mit zwei Punkten je Waffe:
// 1. Pause: aufeinanderfolgende Bilder haben identische Knochenmatrizen (kein Zappeln), in allen Haltungen; die Hände liegen an den beiden Punkten.
// 2. Punkt ziehen verschiebt ihn (für alle Helden), Strg+Z macht rückgängig, die Kamera ist danach wieder frei; Zahlenfelder ändern den Punkt.
// 3. Waffengröße gilt nur für den gewählten Helden. 4. Comic-Helden (Kit-Skelett, alte Lagen): nur ansehen, Waffe sitzt in der Hand, Pause ohne Zappeln.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ruhig = A => A.ev(`(async () => { const fr = () => new Promise(r => requestAnimationFrame(r)), snap = () => { const o = []; __w.figur.koerper.traverse(b => { if (b.isBone) o.push(...b.matrixWorld.elements); }); return o; };
  await fr(); const a = snap(); await fr(); const b = snap(); await fr(); const c = snap(); const abw = (x, y) => x.reduce((m, v, i) => Math.max(m, Math.abs(v - y[i])), 0); return [abw(a, b), abw(b, c), a.length]; })()`);
const wahl = (A, held, waffe, haltung) => A.ev(`(async () => { const $ = id => document.getElementById(id); if ($('held').value !== '${held}') { $('held').value = '${held}'; await $('held').onchange(); } $('waffe').value = '${waffe}'; $('waffe').onchange(); $('haltung').value = '${haltung}'; $('haltung').onchange(); })()`);
// Abstand der Handflächen (Handrahmen) zu den beiden Punkten der Waffe in m: [rechts → griff, links → vorder]
const handAbstand = A => A.ev(`(() => { const f = __w.figur, o = f.waffenObjekt, V = f.gruppe.position.constructor; f.gruppe.updateMatrixWorld(true);
  const d = (r, p) => p ? r.getWorldPosition(new V()).distanceTo(o.localToWorld(p.clone())) : null; return [d(f.rahmen.R, o.userData.griffP), d(f.rahmen.L, o.userData.vorder)]; })()`);

test('Werkstatt im Browser: Pause ohne Zappeln, Hände an den zwei Punkten, Punkt ziehen/Rückgängig, Waffengröße je Held', { skip: !chromeDa, timeout: 180000 }, async () => {
  const port = await freierPort(), cdp = await freierPort(), server = await starte({ port, leise: true, werkstattFrei: false, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: cdp });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/werkstatt.html`, { breite: 1400, hoehe: 800 });
    assert.ok(await A.warteBis('window.__bereit === true', 90000), 'Werkstatt startet ' + JSON.stringify(A.fehler.slice(0, 3)));
    assert.equal(await A.ev(`[...document.getElementById('held').options].map(o => o.value).join()`), 'susi,ronny,kai,finn,lea,jana,kim,romy,greta,rb_polizist,rb_feuerwehr,rb_bau,rb_monteur,rb_sanitaeter,rb_lieferant,rb_polizistin,soldat,lena,mara,bw_m5,bw_m6,bw_f1,bw_f2');
    // 1. Pause und Griff
    for (const [held, waffe] of [['susi', 'gewehr'], ['kai', 'pistole'], ['lea', 'schrot']]) for (const ha of ['zielen', 'stehen', 'gehen', 'rennen', 'nachladen']) {
      await wahl(A, held, waffe, ha); await sleep(900);
      if (ha !== 'nachladen' && !(ha === 'rennen' && waffe === 'pistole')) { const [r, l] = await handAbstand(A); assert.ok(r < 0.03, `${held}/${waffe}/${ha}: rechte Hand ${r.toFixed(3)} m vom Griff`); assert.ok(l < 0.06, `${held}/${waffe}/${ha}: linke Hand ${l.toFixed(3)} m vom Vorderschaft`); }
      await A.ev(`document.getElementById('pause').click()`); await sleep(400);
      const r = await ruhig(A); assert.ok(r[2] > 500 && r[0] < 1e-6 && r[1] < 1e-6, `${held}/${waffe}/${ha}: Pause zappelt (Abweichung ${r[0]}, ${r[1]})`);
      await A.ev(`document.getElementById('pause').click()`);
    }
    // 2. Punkt ziehen, Rückgängig, Zahlenfeld
    await wahl(A, 'susi', 'gewehr', 'zielen'); await sleep(900);
    const maus = (type, x, y, extra = {}) => A.rufe('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra });
    const vorder = () => A.ev('JSON.stringify(__w.eintrag().vorder)'), vor = await vorder(), [x, y] = await A.ev('__w.bildpunkt(__w.marker.vorder)');
    assert.equal(await A.ev('__w.undo.length'), 0);
    await maus('mouseMoved', x, y, { buttons: 0 }); await maus('mousePressed', x, y); await maus('mouseMoved', x + 15, y + 4); await maus('mouseMoved', x + 30, y + 8); await maus('mouseReleased', x + 30, y + 8); await sleep(150);   // zum Griff hin (weiter vorn reichte der Arm nicht, dann rückt die Hand von selbst zurück)
    assert.notEqual(await vorder(), vor, 'Ziehen verschiebt den Punkt'); assert.equal(await A.ev('__w.undo.length'), 1); assert.equal(await A.ev('__w.orbit.enabled'), true, 'Kamera nach dem Ziehen wieder frei');
    assert.equal(await A.ev('__w.state.schmutzig'), true); assert.equal(await A.ev('__w.state.pause'), false, 'Animation läuft nach dem Ziehen weiter');
    await sleep(500); assert.ok((await handAbstand(A))[1] < 0.06, 'die linke Hand folgt dem verschobenen Punkt');
    await A.rufe('Input.dispatchKeyEvent', { type: 'keyDown', key: 'z', code: 'KeyZ', modifiers: 2, windowsVirtualKeyCode: 90 }); await A.rufe('Input.dispatchKeyEvent', { type: 'keyUp', key: 'z', code: 'KeyZ', modifiers: 2, windowsVirtualKeyCode: 90 }); await sleep(150);
    assert.equal(await vorder(), vor, 'Strg+Z stellt den Punkt wieder her'); assert.equal(await A.ev('__w.state.schmutzig'), false);
    await A.ev(`(() => { const f = document.getElementById('gy'); f.focus(); f.value = '-2'; f.dispatchEvent(new Event('input')); f.blur(); })()`);
    assert.equal(await A.ev('__w.eintrag().griff[1]'), -0.02, 'Zahlenfeld (cm) setzt den Griffpunkt');
    await wahl(A, 'lea', 'gewehr', 'zielen'); await sleep(900);
    assert.equal(await A.ev('__w.figur.waffenObjekt.userData.griffP.y'), -0.02, 'die Punkte gelten für alle Helden');
    // 3. Waffengröße nur für diesen Helden
    await A.ev(`(() => { const f = document.getElementById('groesse'); f.value = '1.3'; f.dispatchEvent(new Event('input')); })()`); await sleep(200);
    assert.equal(await A.ev('__w.modelle.lage.groesse.lea.gewehr'), 1.3); assert.equal(await A.ev('__w.modelle.lage.groesse.susi?.gewehr'), undefined, 'Susi bleibt bei 1');
    assert.ok(Math.abs(await A.ev('__w.figur.waffenObjekt.matrixWorld.getMaxScaleOnAxis()') - 1.3) < 0.01, 'Waffe ist sichtbar größer');
    assert.ok((await handAbstand(A))[0] < 0.03, 'der Griff sitzt auch bei anderer Größe in der Hand');
    await A.ev(`document.getElementById('groesseAlle').click()`); assert.equal(await A.ev('__w.modelle.lage.groesse.lea.schlaeger'), 1.3, '„Für alle Waffen dieses Helden“');
    assert.deepEqual(A.fehler.filter(f => !/favicon/.test(f)).slice(0, 3), [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

test('Werkstatt im Browser: Comic-Helden (?helden=comic, Kit-Skelett, alte Lagen): nur ansehen, Pause ohne Zappeln, Waffen sitzen in der Hand', { skip: !chromeDa, timeout: 120000 }, async () => {
  const port = await freierPort(), cdp = await freierPort(), server = await starte({ port, leise: true, werkstattFrei: false, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: cdp });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/werkstatt.html?helden=comic`, { breite: 1400, hoehe: 800 });
    assert.ok(await A.warteBis('window.__bereit === true', 90000), 'Werkstatt startet ' + JSON.stringify(A.fehler.slice(0, 3)));
    assert.equal(await A.ev(`[...document.getElementById('held').options].map(o => o.value).join()`), 'matt,lis,sam,shaun', 'Auswahl mit ?helden=comic: die vier Comic-Helden');
    for (const held of ['matt', 'shaun']) for (const ha of ['zielen', 'stehen', 'gehen']) {
      await wahl(A, held, 'gewehr', ha); await sleep(900);
      assert.equal(await A.ev('!__w.figur.griffH && document.getElementById("gx").disabled && !__w.marker.griff.visible'), true, held + ': alte Lage, Felder gesperrt');
      const d = await A.ev(`(() => { const f = __w.figur, V = f.gruppe.position.constructor; f.gruppe.updateMatrixWorld(true); return f.waffenObjekt.getWorldPosition(new V()).distanceTo(f.sockets.R.getWorldPosition(new V())); })()`);
      assert.ok(d < 0.25, `${held}/${ha}: Waffe ${d.toFixed(2)} m von der Hand`);
      await A.ev(`document.getElementById('pause').click()`); await sleep(400);
      const r = await ruhig(A); assert.ok(r[2] > 300 && r[0] < 1e-6 && r[1] < 1e-6, `${held}/${ha}: Pause zappelt (Abweichung ${r[0]}, ${r[1]})`);
      await A.ev(`document.getElementById('pause').click()`);
    }
    assert.deepEqual(A.fehler.filter(f => !/favicon/.test(f)).slice(0, 3), [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
