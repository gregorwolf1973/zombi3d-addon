// Neustart-Frage und Ausrüstungsbündel im echten Chrome (ohne google-chrome übersprungen): PC (Maus frei, Klick „Warten“, Knopf unten, Taste N, E am Bündel,
// Eckkarte) und Handy quer/hochkant (Frage passt ins Bild, antippen, Knopf E). Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Neustart-Frage und Bündel im Browser: PC, Handy quer und hochkant', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, bots: 0, afk_sekunden: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const url = `http://127.0.0.1:${port}/?auto&name=Anna&zeit=14:00`, bereit = 'window.__z3d?.neustartUi && !!__z3d.netz.id';
    const A = await tabOeffnen(chrome.port, url, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis(bereit, 120000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    let raum, l, id;
    const verbinden = async () => { id = await A.ev('__z3d.netz.id'); assert.ok(await bis(() => (raum = [...SpielRaum.alle].find(r => r.lauf.has(id))), 5000)); l = raum.lauf.get(id); };
    await verbinden();
    const o = offenerPlatz(12);
    const bild = async name => { if (BILDER) { await sleep(900); await A.shot(path.join(BILDER, name)); } };
    const rahmen = s => A.ev(`(() => { const r = document.querySelector('${s}').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, x: r.left + r.width / 2, y: r.top + r.height / 2, B: innerWidth, H: innerHeight, oben: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('${s}') ? 1 : 0 }; })()`);
    const faellen = () => { Object.assign(l, { x: o.x, z: o.z, ebene: 0, schutzT: 0 }); l.w.plaetze = [{ art: 'pistole', mag: 9 }, { art: 'gewehr', mag: 20 }]; l.w.aktiv = 2; l.inv.hinzu('medikit', 1); l.inv.hinzu('mun_gewehr', 40); l.w.aenderung = true; raum.spielerGetroffen(id, 200); l.untenSek = 59.5; };
    const klick = async s => { const r = await rahmen(s); assert.equal(r.oben, 1, `${s} liegt obenauf`); for (const type of ['mousePressed', 'mouseReleased']) await A.rufe('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: 'left', clickCount: 1 }); };
    const taste = async (code, key) => { for (const type of ['keyDown', 'keyUp']) await A.rufe('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: key.toUpperCase().charCodeAt(0) }); };
    const imBild = r => assert.ok(r.l >= 0 && r.t >= 0 && r.r <= r.B && r.b <= r.H, 'im Bild ' + JSON.stringify(r));

    // PC: Frage → Warten → Knopf → N
    faellen();
    assert.ok(await A.warteBis(`!document.getElementById('neustartfrage').hidden`, 8000), 'Frage erscheint');
    assert.equal(await A.ev('document.pointerLockElement === null'), true, 'Maus frei'); assert.equal(await A.ev(`document.getElementById('menu').hidden`), true, 'kein Menü');
    imBild(await rahmen('#neustartfrage')); await bild('frage_pc.png');
    await klick('#neustart-warten');
    assert.ok(await bis(() => l.frage === 2, 3000), 'Warten kommt an');
    assert.ok(await A.warteBis(`!document.getElementById('neustart-knopf').hidden && document.getElementById('neustartfrage').hidden`, 3000));
    const k = await rahmen('#neustart-knopf'), lp = await rahmen('#lp'); imBild(k); assert.ok(k.b <= lp.t, 'Knopf über dem Lebensbalken');
    await sleep(1500); assert.ok(l.unten, 'kein Zwang'); await bild('warten_pc.png');
    await taste('KeyN', 'n');
    assert.ok(await bis(() => !l.unten, 3000), 'N startet neu');
    assert.ok(await A.warteBis(`document.getElementById('neustart-knopf').hidden && __z3d.buendel.eigene().length === 1`, 5000), 'Bündel beim Client');

    // zurück zum Bündel: Hinweis, Eckkarte, E
    const hin = () => { Object.assign(l, { x: o.x + 1.1, z: o.z + 1.1, ebene: 0 }); };
    hin(); await A.ev('__z3d.steuerung.yaw = 0; __z3d.steuerung.pitch = 0.5; __z3d.steuerung.abstand = 4;');
    assert.ok(await A.warteBis(`document.getElementById('kistenhinweis').textContent.includes('Deine Ausrüstung') && !document.getElementById('kistenhinweis').hidden`, 8000), 'E-Hinweis');
    assert.ok(await A.warteBis('__z3d.minikarte.zuletzt?.buendel === 1', 3000), 'Eckkarte');
    await bild('buendel_pc.png');
    await A.ev('__z3d.minikarte.umschalten(true)'); await bild('karte_pc.png'); await A.ev('__z3d.minikarte.umschalten(false)');
    await taste('KeyE', 'e');
    assert.ok(await bis(() => l.w.plaetze[1]?.art === 'gewehr' && l.inv.zaehle('mun_gewehr') === 40, 3000), 'zurückgeholt');
    assert.ok(await A.warteBis('__z3d.buendel.liste.size === 0', 3000));

    // Handy quer und hochkant
    for (const [name, B, H] of [['quer', 844, 390], ['hoch', 390, 844]]) {
      await A.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: true }); await A.touchAn();
      await A.rufe('Page.reload'); await sleep(800);
      assert.ok(await A.warteBis(bereit + ' && __z3d.touch.an', 120000), 'Handy läuft'); await verbinden();
      const tipp = async s => { const r = await rahmen(s); assert.equal(r.oben, 1, `${s} liegt obenauf`); await A.touch('touchStart', [{ x: r.x, y: r.y, id: 7 }]); await sleep(60); await A.touch('touchEnd', []); };
      faellen();
      assert.ok(await A.warteBis(`!document.getElementById('neustartfrage').hidden`, 8000));
      imBild(await rahmen('#neustartfrage')); for (const s of ['#neustart-ja', '#neustart-warten']) { const r = await rahmen(s); imBild(r); assert.equal(r.oben, 1); }
      await bild(`frage_handy_${name}.png`);
      await tipp('#neustart-warten'); assert.ok(await bis(() => l.frage === 2, 3000), 'Warten angetippt');
      await sleep(600); const r = await rahmen('#neustart-knopf'); imBild(r);
      const frei = await A.ev(`(() => { const a = document.getElementById('neustart-knopf').getBoundingClientRect(); return [...document.querySelectorAll('#touch button, #lp, #waffenhud, #versorgung, #minikarte')].filter(e => e.offsetParent !== null || e.id === 'minikarte').filter(e => { const b = e.getBoundingClientRect(); return b.width && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }).map(e => e.id); })()`);
      assert.deepEqual(frei, [], `${name}: der Knopf deckt nichts zu`);
      await bild(`warten_handy_${name}.png`);
      await tipp('#neustart-knopf'); assert.ok(await bis(() => !l.unten, 3000), 'angetippt: Neustart');
      assert.ok(await A.warteBis('__z3d.buendel.eigene().length >= 1', 5000));
      hin(); await A.ev('__z3d.steuerung.yaw = 0; __z3d.steuerung.pitch = 0.5;');
      assert.ok(await A.warteBis(`document.getElementById('kistenhinweis').textContent.includes('Deine Ausrüstung')`, 8000));
      await bild(`buendel_handy_${name}.png`);
      await tipp('#t-e'); assert.ok(await bis(() => l.w.plaetze[1]?.art === 'gewehr', 3000), 'Handy-Knopf E holt zurück');
      await A.warteBis('__z3d.buendel.liste.size === 0', 3000);
    }
    assert.deepEqual(A.fehler.filter(f => /Ausnahme/.test(f)), []);
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
