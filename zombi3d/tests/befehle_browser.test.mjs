// Befehlsleiste im echten Chrome (ohne google-chrome übersprungen): Rechner (Q, Ziffern, Tab, Maus, Deutsch/English gemerkt, „Dorthin“ zur Bildmitte, Laufen bei
// offener Leiste, keine Wache, Esc ohne Menü) und Handy quer/hoch mit Berührung (alles im Bild, Bildmitte frei). Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { BOT_MARKE } from '../server/bots.mjs';
import { freierPort, bis } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Befehlsleiste im Browser: Rechner und Handy quer/hoch', { skip: !chromeDa, timeout: 380000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 0, bots: 2, wache: true } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const url = `http://127.0.0.1:${port}/?auto&name=Chef&sprache=aus`, bereit = 'window.__z3d?.befehle && !!__z3d.netz.id && !!__z3d.ui';
    const A = await tabOeffnen(chrome.port, url, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis(bereit, 90000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    let raum, id, l, bots;
    const spieler = async () => {
      id = await A.ev('__z3d.netz.id'); raum = [...SpielRaum.alle].find(r => r.lauf.has(id)); raum.zombies.nachschubAn = false; l = raum.lauf.get(id); l.schutzT = 1e6; bots = raum.bots.botListe();
      const innen = raum.welt.innen, s = raum.welt.start[0], d = innen.haeuser[innen.hausAn(s.x, s.z)].haustuer, P = { x: d.x + d.nx * 12, z: d.z + d.nz * 12 };
      Object.assign(l, { x: P.x, z: P.z, ebene: 0 }); l.queue.length = 0;
      bots.forEach(([, q, b], i) => { Object.assign(q, { x: P.x + d.nz * (i ? -2.5 : 2.5), z: P.z - d.nx * (i ? -2.5 : 2.5), ebene: 0 }); b.befehl = { art: 'wache', ort: { x: q.x, z: q.z, ebene: 0 } }; b.plan.auftrag = null; b.ruhig = false; raum.bots.planBis = 0; });
      await A.ev(`__z3d.steuerung.yaw = ${Math.atan2(d.nx, d.nz) + Math.PI}; __z3d.steuerung.pitch = 0.28`);
      return d;
    };
    const d = await spieler(); await sleep(1500);
    const [[, , b0], [, , b1]] = bots, name = i => raum.state.spieler.get(bots[i][0]).name.replace(BOT_MARKE, '');
    const taste = async (code, key = code, vk = 0) => { for (const type of ['keyDown', 'keyUp']) await A.rufe('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk }); await sleep(120); };
    const Q = () => taste('KeyQ', 'q', 81), Z = n => taste('Digit' + n, String(n), 48 + n), TAB = () => taste('Tab', 'Tab', 9), ESC = () => taste('Escape', 'Escape', 27);
    const offen = () => A.ev('__z3d.befehle.offen'), sichtbar = sel => A.ev(`(() => { const e = document.querySelector('${sel}'); return !!e && !e.hidden && e.getBoundingClientRect().height > 0; })()`);
    const lage = sel => A.ev(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; })()`);
    const mitte = async sel => { const r = await lage(sel); return { x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2 }; };
    const gefangen = () => A.ev('!!document.pointerLockElement');
    const klick = async (x, y, button = 'left') => { for (const type of ['mousePressed', 'mouseReleased']) await A.rufe('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1 }); };
    // Mausklick in die Leiste; ist der Zeiger gefangen, gibt ihn erst ein Rechtsklick frei
    const maus = async (sel, button = 'left') => { if (await gefangen()) { await klick(400, 360, 'right'); assert.ok(await A.warteBis('!document.pointerLockElement', 3000), 'Rechtsklick gibt die Maus frei'); await sleep(200); } const p = await mitte(sel); await A.rufe('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); for (const type of ['mousePressed', 'mouseReleased']) await A.rufe('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button, clickCount: 1 }); await sleep(200); };
    const antwortet = muster => A.warteBis(`!document.getElementById('befehlantwort').hidden && ${muster}.test(document.getElementById('befehlantwort').textContent)`, 5000);
    const letzter = () => raum.chat.verlauf.filter(n => n.von === id).at(-1);
    const texte = () => A.ev(`[...document.querySelectorAll('#befehle .bf-befehl span')].map(e => e.textContent)`);
    const bild = n => BILDER && A.shot(path.join(BILDER, n + '.png'));

    // ---- 1. Q öffnet: 15 Befehle, Stand je Bot, keine Wache, Laufen geht weiter
    await A.ev('localStorage.removeItem("zombi3d.befehlssprache")');
    await Q(); assert.equal(await offen(), true); assert.ok(await sichtbar('#befehle'));
    assert.equal((await texte()).length, 15); assert.equal((await texte())[1], 'Deck mich');
    assert.ok(await A.warteBis(`document.querySelectorAll('#befehle .bf-wer button').length === 3 && /wartet/.test(document.querySelector('.bf-wer').textContent)`, 5000), 'Stand je Bot');
    await sleep(400); assert.equal(l.fenster ?? false, false); assert.ok(!l.wache, 'keine Wache'); assert.equal(await sichtbar('#wache'), false);
    const r = await lage('#befehle'); assert.ok(r[0] > 660 && r[2] <= 1280 && r[3] <= 720, 'rechts, Bildmitte frei ' + r);
    await bild('pc_leiste_de');
    const ort = { x: l.x, z: l.z }; await A.ev('__z3d.steuerung.tasten.KeyW = false');
    await A.rufe('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 }); const laeuft = await bis(() => Math.hypot(l.x - ort.x, l.z - ort.z) > 0.6, 4000); await A.rufe('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyW', key: 'w', windowsVirtualKeyCode: 87 });
    assert.ok(laeuft, 'Laufen bei offener Leiste'); assert.equal(await offen(), true);

    // ---- 2. Ziffer: Befehl an alle, Leiste zu, Antworten sichtbar, Waffe bleibt
    const waffe = await A.ev('__z3d.wk.inv.a');
    await Z(2); assert.equal(await offen(), false); assert.ok(await bis(() => b0.befehl?.art === 'deck' && b1.befehl?.art === 'deck', 4000), 'Deck mich');
    assert.equal(letzter().text, 'alle deckt mich'); assert.ok(await antwortet('/Ich decke dich/')); assert.equal(await A.ev(`document.querySelectorAll('#befehlantwort > div').length`), 2, 'beide Antworten');
    assert.equal(await A.ev('__z3d.wk.inv.a'), waffe); assert.equal(await A.ev(`document.getElementById('menu').hidden`), true);
    await bild('pc_antwort');

    // ---- 3. Tab wählt einen Bot, 0 = zweite Gruppe
    await Q(); assert.ok(await A.warteBis(`/deckt/.test(document.querySelector('.bf-wer').textContent)`, 5000));
    await TAB(); assert.equal(await A.ev('__z3d.befehle.wer'), bots[0][0]); await Z(6); assert.ok(await bis(() => b0.ruhig === true, 4000), 'nur der Gewählte'); assert.ok(!b1.ruhig); assert.equal(letzter().text, `${name(0)}, nicht schießen`);
    await Q(); assert.ok(await A.warteBis(`/schießt nicht/.test(document.querySelector('.bf-wer').textContent)`, 5000)); await bild('pc_stand_ruhig');
    await Z(0); assert.equal(await A.ev(`document.querySelectorAll('.bf-befehl:not(.inaktiv)').length`), 6); await Z(6);
    assert.ok(await bis(() => b0.befehl === null && !b0.ruhig, 4000), '0 + 6 = Frei'); assert.equal(letzter().text, `${name(0)}, frei`);

    // ---- 4. „Dorthin“: Punkt unter der Bildmitte; auch getippt im Chat
    await sleep(10500);   // Chat: höchstens 5 Nachrichten in 10 s
    await Q(); await maus('.bf-wer button[data-id=""]');
    const p = await A.ev('__z3d.kreuzZiel()'); assert.ok(p && Math.hypot(p[0] - l.x, p[1] - l.z) > 2 && Math.hypot(p[0] - l.x, p[1] - l.z) < 30, 'Punkt vor der Figur ' + p);
    assert.ok((p[0] - l.x) * d.nx + (p[1] - l.z) * d.nz > 0, 'in Blickrichtung');
    await Z(4); assert.ok(await bis(() => b0.befehl?.art === 'dorthin' && b1.befehl?.art === 'dorthin', 4000), 'Dorthin'); assert.ok(Math.hypot(b0.befehl.ort.x - p[0], b0.befehl.ort.z - p[1]) < 1.2, 'Ziel stimmt');
    assert.ok(await antwortet('/Bin unterwegs/'));
    b0.befehl = null; await taste('Enter', 'Enter', 13); assert.ok(await A.warteBis('__z3d.chat.tippt', 3000)); await A.ev(`document.getElementById('chattext').value = '${name(0)}, dorthin'; document.getElementById('chatform').requestSubmit()`);
    assert.ok(await bis(() => b0.befehl?.art === 'dorthin', 4000), 'getippt'); await A.ev('__z3d.chat.schliessen()'); await sleep(200);

    // ---- 5. English: Beschriftung und gesendete Befehle, gemerkt
    await Q(); await maus('.bf-sprachen button[data-sprache="en"]'); assert.equal((await texte())[1], 'Cover me'); assert.equal(await A.ev(`document.getElementById('befehlknopf').textContent`), 'Orders');
    await bild('pc_leiste_en');
    await maus('.bf-befehl[data-k="deck"]'); assert.equal(await offen(), false);
    assert.ok(await bis(() => letzter().text === 'all cover me' && b0.befehl?.art === 'deck' && b0.en, 4000), 'Mausklick, englisch'); assert.ok(await antwortet('/Covering you/'));

    // ---- 6. Maus: Zeiger gefangen → Rechtsklick gibt frei (kein Menü), Esc schließt nur die Leiste
    await A.ev('__z3d.menue(false)'); await sleep(1500);
    if (!(await gefangen())) { await klick(400, 360); await sleep(500); }
    const fang = await gefangen();
    if (fang) {
      await Q(); await klick(400, 360, 'right'); assert.ok(await A.warteBis('!document.pointerLockElement', 3000), 'Zeiger frei'); await sleep(300);
      assert.equal(await offen(), true); assert.equal(await A.ev(`document.getElementById('menu').hidden`), true, 'kein Menü'); assert.equal(await A.ev('__z3d.steuerung.zielen'), false);
      await maus('.bf-befehl[data-k="komm"]'); assert.ok(await bis(() => b0.befehl?.art === 'komm', 4000));
      assert.ok(await A.warteBis('!!document.pointerLockElement', 3000), 'Zeiger wieder gefangen');
      // Zeiger geht verloren (Esc beim Browser): Leiste zu, kein Menü
      await Q(); await A.ev('document.exitPointerLock()'); assert.ok(await A.warteBis('!__z3d.befehle.offen', 3000)); await sleep(200); assert.equal(await A.ev(`document.getElementById('menu').hidden`), true);
    } else console.log('# Zeigerfang in diesem Chrome nicht möglich: Rechtsklick-Fall übersprungen');
    await Q(); await ESC(); assert.equal(await offen(), false); assert.equal(await A.ev(`document.getElementById('menu').hidden`), true, 'Esc: nur die Leiste');
    await Q(); await Q(); assert.equal(await offen(), false);
    await Q(); await taste('KeyI', 'i', 73); assert.ok(await A.warteBis('!__z3d.befehle.offen && __z3d.ui.offen', 3000), 'ein Fenster geht vor'); await Q(); assert.equal(await offen(), false, 'bei offenem Fenster keine Leiste'); await taste('KeyI', 'i', 73);
    // am Boden: „Help me“ geht
    await A.ev('__z3d.menue(false)'); await sleep(300); Object.assign(l, { lp: 0, unten: true, untenSek: 0, schutzT: 0 }); bots[0][1].inv.hinzu('medikit', 1); await sleep(10000);
    await Q(); assert.equal(await offen(), true, 'auch am Boden'); await Z(5); assert.ok(await bis(() => !l.unten, 20000), 'aufgehoben');

    // ---- 7. Handy quer und hoch mit Berührung
    await A.touchAn();
    for (const [B, H, lagename] of [[844, 390, 'quer'], [667, 375, 'quer_klein'], [390, 844, 'hoch']]) {
      await A.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: true });
      await A.rufe('Page.navigate', { url: url + '&touch=1' }); await sleep(800);
      assert.ok(await A.warteBis(bereit + ' && __z3d.touch.an', 90000), lagename);
      await spieler(); await sleep(1500);
      assert.equal(await A.ev('__z3d.befehle.sprache'), 'en', 'Sprache gemerkt');
      const tipp = async sel => { const q = await mitte(sel); await A.touch('touchStart', [{ ...q, id: 7 }]); await sleep(60); await A.touch('touchEnd', []); await sleep(250); };
      // der Knopf in der Leiste verdeckt nichts
      const knoepfe = await A.ev(`[...document.querySelectorAll('#leiste button, #t-rechts button, #uhr')].filter(e => e.offsetParent !== null || e.id === 'uhr').map(e => { const b = e.getBoundingClientRect(); return [e.id, b.left, b.top, b.right, b.bottom]; })`);
      const k = knoepfe.find(e => e[0] === 'befehlknopf'); assert.ok(k && k[1] >= 0 && k[3] <= B, `${lagename}: Knopf im Bild ${k}`);
      await bild(`handy_${lagename}_zu`);
      // (hochkant teilt sich die Leiste seit jeher die Zeile mit der Uhr)
      for (const e of knoepfe) if (e[0] !== "uhr") assert.ok(e[1] >= 0 && e[3] <= B, `${lagename}: ${e[0]} im Bild ${e}`);
      for (const o of knoepfe) if (o[0] !== "befehlknopf" && !(o[0] === "uhr" && H > B)) assert.ok(!(k[1] < o[3] - 1 && o[1] < k[3] - 1 && k[2] < o[4] - 1 && o[2] < k[4] - 1), `${lagename}: Befehle überdeckt ${o[0]} ${k} ${o}`);
      await tipp('#befehlknopf'); assert.equal(await offen(), true, lagename + ': Tipp öffnet');
      assert.ok(await A.warteBis(`document.querySelectorAll('#befehle .bf-wer button').length === ${raum.bots.botListe().length + 1}`, 5000), lagename + ': Bots ' + raum.bots.botListe().length + ' ' + await A.ev(`document.querySelector('#befehle .bf-wer').textContent + JSON.stringify(__z3d.befehle.bots)`));
      await sleep(300); assert.ok(!l.wache, lagename + ': keine Wache');
      const f = await lage('#befehle'); assert.ok(f[0] >= 0 && f[1] >= 0 && f[2] <= B && f[3] <= H, `${lagename}: im Bild ${f}`);
      assert.ok(f[2] < B / 2 - 6 || f[1] > H / 2 + 6, `${lagename}: Bildmitte frei ${f}`);
      assert.equal(await A.ev(`(() => { const e = document.getElementById('befehle'); return e.scrollHeight - e.clientHeight; })()`) <= 1, true, lagename + ': alle Befehle ohne Rollen');
      const klein = await A.ev(`[...document.querySelectorAll('#befehle .bf-befehl')].filter(e => { const b = e.getBoundingClientRect(); return b.height < 38 || e.scrollWidth > e.clientWidth + 1; }).map(e => e.textContent)`);
      assert.deepEqual(klein, [], lagename + ': Knöpfe groß genug, Text passt');
      await bild(`handy_${lagename}_offen`);
      await tipp('.bf-befehl[data-k="deck"]'); assert.equal(await offen(), false); assert.ok(await bis(() => bots.every(([, , b]) => b.befehl?.art === 'deck'), 5000), lagename + ': Befehl kommt an');
      assert.ok(await antwortet('/Covering you/')); await bild(`handy_${lagename}_antwort`);
      await tipp('#befehlknopf'); await tipp('.bf-sprachen button[data-sprache="de"]'); assert.equal((await texte())[1], 'Deck mich'); await bild(`handy_${lagename}_de`);
      await tipp('.bf-sprachen button[data-sprache="en"]'); await tipp('#befehle .bf-zu'); assert.equal(await offen(), false);
    }
    assert.deepEqual(A.fehler.filter(f => !/WebGL|GPU|favicon|pointer ?lock|WrongDocument|SecurityError/i.test(f)).slice(0, 3), [], 'keine Konsolenfehler');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
