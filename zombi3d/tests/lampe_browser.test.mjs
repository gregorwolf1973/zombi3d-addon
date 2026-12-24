// Taschenlampe nach dem Tod im echten Chrome (ohne google-chrome übersprungen), Handy quer, nachts: nach Rettung und nach Neustart mit zurückgeholtem Bündel
// leuchtet sie wieder (Taste L, Knopf, Inventar); das Inventar zeigt den Stand; zwei Finger auf einem Knopf oder eine weggezogene Maus lassen die Touch-Knöpfe nicht hängen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('Taschenlampe: nach Rettung und Neustart wieder einschaltbar; Touch-Knöpfe bleiben bedienbar', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 0, afk_sekunden: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const bereit = 'window.__z3d?.neustartUi && !!__z3d.netz.id && !!__z3d.wk && __z3d.touch.an';
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Lampe&touch=1&zeit=23:30`, { breite: 844, hoehe: 390 });
    await A.touchAn(); await A.rufe('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true }); await A.rufe('Page.reload'); await sleep(800);
    assert.ok(await A.warteBis(bereit, 120000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'); let raum;
    assert.ok(await bis(() => (raum = [...SpielRaum.alle].find(r => r.lauf.has(id))), 5000));
    const l = raum.lauf.get(id), o = offenerPlatz(12); raum.zombies.nachschubAn = false; raum.zombies.liste.clear();
    const ort = sel => A.ev(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    const tipp = async sel => { const p = await ort(sel); await A.touch('touchStart', [{ ...p, id: 7 }]); await sleep(60); await A.touch('touchEnd', []); await sleep(200); };
    const taste = async (code, key) => { for (const type of ['keyDown', 'keyUp']) await A.rufe('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) }); };
    const leuchtet = an => A.warteBis(`(__z3d.lampen.slots[0].licht.intensity > 0) === ${an}`, 5000);
    const schaltet = async (wie, tun) => {
      for (const an of [true, false]) { await tun(); assert.ok(await bis(() => l.lampe === an, 3000), `${wie}: Server ${an ? 'an' : 'aus'}`); assert.ok(await leuchtet(an), `${wie}: Licht ${an ? 'an' : 'aus'}`); }
    };
    const alleWege = async wann => { await schaltet(wann + ', Knopf', () => tipp('#t-lampe')); await schaltet(wann + ', Taste L', () => taste('KeyL', 'l')); };
    const faellen = () => { Object.assign(l, { x: o.x, z: o.z, ebene: 0, schutzT: 0, lampe: true }); l.inv.plaetze = []; l.inv.hinzu('taschenlampe', 1); raum.spielerGetroffen(id, 500); l.untenSek = 59.5; };
    const frage = () => A.warteBis(`!document.getElementById('neustartfrage').hidden`, 8000);

    Object.assign(l, { x: o.x, z: o.z }); l.inv.hinzu('taschenlampe', 1); assert.ok(await A.warteBis(`__z3d.ui.inv.p.some(p => p[0] === 'taschenlampe')`, 5000));
    await alleWege('Beginn');

    // Rettung an Ort und Stelle
    faellen(); assert.ok(await frage()); await tipp('#neustart-warten');
    Object.assign(l, { unten: false, untenSek: 0, lp: 30, lampe: false }); assert.ok(await A.warteBis('!__z3d.netz.ich.unten', 5000));
    await alleWege('nach Rettung');

    // Neustart im Safehouse, Bündel zurückholen
    faellen(); assert.ok(await frage()); await tipp('#neustart-ja'); assert.ok(await bis(() => !l.unten, 3000));
    const b = [...raum.buendel.liste.values()].at(-1); Object.assign(l, { x: b.x + 0.8, z: b.z + 0.8, ebene: 0 });
    assert.ok(await A.warteBis(`!document.getElementById('kistenhinweis').hidden && document.getElementById('kistenhinweis').textContent.includes('Ausrüstung')`, 8000));
    await sleep(500); await tipp('#t-e'); assert.ok(await bis(() => l.inv.zaehle('taschenlampe') === 1, 4000), 'Lampe zurückgeholt');
    await alleWege('nach Neustart');

    // Inventar: Beschriftung folgt dem Serverstand, Knopf schaltet
    await tipp('#t-inventar'); await A.ev(`(() => { __z3d.ui.auswahl = __z3d.ui.inv.p.findIndex(p => p[0] === 'taschenlampe'); __z3d.ui.zeichnen(); })()`);
    for (const [an, knopf, zeile] of [[true, 'Ausschalten', 'Taschenlampe an'], [false, 'Einschalten', 'Taschenlampe aus']]) {
      await tipp('#a-benutze'); assert.ok(await bis(() => l.lampe === an, 3000));
      assert.ok(await A.warteBis(`document.getElementById('a-benutze')?.textContent.includes('${knopf}') && document.getElementById('inv-ausr').textContent.includes('${zeile}')`, 5000), 'Inventar zeigt ' + zeile);
    }
    await tipp('#inv-zu');

    // zwei Finger auf demselben Knopf (hastiges Tippen): nichts bleibt im Verschiebemodus hängen
    const p = await ort('#t-lampe'), f1 = { x: p.x - 5, y: p.y, id: 1 }, f2 = { x: p.x + 5, y: p.y, id: 2 };
    await A.touch('touchStart', [f1]); await sleep(60); await A.touch('touchStart', [f1, f2]); await sleep(60); await A.touch('touchEnd', [f2]); await sleep(60); await A.touch('touchEnd', []); await sleep(900);
    assert.equal(await A.ev('!!__z3d.touch.schiebt'), false, 'zwei Finger: kein hängender Verschiebemodus');
    l.lampe = false; assert.ok(await leuchtet(false)); await schaltet('nach zwei Fingern', () => tipp('#t-lampe'));

    // Maus/Stift auf dem Knopf drücken und woanders loslassen
    const maus = (type, x, y, buttons) => A.rufe('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
    await maus('mouseMoved', p.x, p.y, 0); await maus('mousePressed', p.x, p.y, 1); await maus('mouseMoved', p.x - 300, p.y + 150, 1); await maus('mouseReleased', p.x - 300, p.y + 150, 0); await sleep(900);
    assert.equal(await A.ev('!!__z3d.touch.schiebt'), false, 'weggezogene Maus: kein hängender Verschiebemodus');
    l.lampe = false; assert.ok(await leuchtet(false));   // 0.99.78: die Knöpfe lösen schon beim Aufsetzen aus, die Maus hat die Lampe also geschaltet
    await schaltet('nach der Maus', () => tipp('#t-lampe'));
    assert.deepEqual(A.fehler.filter(f => /Ausnahme/.test(f)), []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
