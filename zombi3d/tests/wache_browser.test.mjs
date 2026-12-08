// Wache im echten Chrome (ohne google-chrome übersprungen), Rechner (Inventar, Menü, Chat, verdeckter Tab) und Handy quer mit Berührung:
// Anzeige „Bot sichert“ über den Fenstern, Fenster bleiben offen (auch beim Verband der Wache und bei der Flucht), rote Warnung, die eigene Figur folgt dem
// Server, nach dem Schließen kein Sprung der Kamera und sofort wieder eigene Steuerung. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { freierPort, bis } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Wache im Browser: Inventar, Menü und Chat am Rechner und am Handy quer', { skip: !chromeDa, timeout: 280000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_schaden: 0, wache: true } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const url = `http://127.0.0.1:${port}/?auto&name=Wache&sprache=aus`, bereit = 'window.__z3d?.wache && !!__z3d.netz.id && !!__z3d.ui';
    const A = await tabOeffnen(chrome.port, url, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis(bereit, 90000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const spieler = async () => { const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)); raum.zombies.nachschubAn = false; return { id, raum, l: raum.lauf.get(id) }; };
    let { id, raum, l } = await spieler();
    const taste = async (code, key = code, vk = 0) => { for (const type of ['keyDown', 'keyUp']) await A.rufe('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk }); await sleep(100); };
    const I = () => taste('KeyI', 'i', 73);
    const banner = () => A.ev(`(() => { const e = document.getElementById('wache'); return { da: !e.hidden && e.getBoundingClientRect().height > 0, text: e.textContent, flucht: e.classList.contains('flucht') }; })()`);
    const lage = sel => A.ev(`(() => { const b = document.querySelector('${sel}').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; })()`);
    const frei = async (fenster, B, H, name) => {   // Anzeige ganz im Bild, über dem Fenster (Stapelfolge) und ohne dessen Karte zu verdecken
      const w = await lage('#wache'), k = await lage(fenster);
      assert.ok(w[0] >= 0 && w[2] <= B && w[1] >= 0 && w[3] <= H, `${name}: Anzeige im Bild ${w}`);
      assert.ok(w[3] <= k[1] + 0.5, `${name}: Anzeige ${w} steht über ${fenster} ${k}`); assert.ok(k[3] <= H + 0.5, `${name}: Fenster passt darunter ${k}`);
      assert.ok(await A.ev(`Number(getComputedStyle(document.getElementById('wache')).zIndex) > 40`), name + ': über allen Fenstern');
    };
    const start = raum.welt.start[0], innen = raum.welt.innen, d = innen.haeuser[innen.hausAn(start.x, start.z)].haustuer;
    const P = { x: d.x + d.nx * 12, z: d.z + d.nz * 12 };
    const stellen = () => { Object.assign(l, { x: P.x, z: P.z, ebene: 0, lp: 100 }); l.queue.length = 0; };
    const zombie = (abstandM, lp = 20) => { const z = raum.zombies.spawn(P.x + d.nx * abstandM, P.z + d.nz * abstandM, ZOMBIE_TYPEN.indexOf('zc_mann1'), 0); z.ziel = id; z.tempoF = 0.001; z.lp = z.lpMax = lp; return z; };
    stellen(); await sleep(900);

    // ---- 1. Inventar: Bot sichert, erschießt einen Zombie, Figur dreht sich, Fenster bleibt offen
    assert.equal((await banner()).da, false);
    const yaw = await A.ev('__z3d.steuerung.yaw = 1.1');
    await I(); assert.ok(await bis(() => !!l.wache, 3000), 'Wache übernimmt');
    assert.ok(await A.warteBis(`!document.getElementById('wache').hidden && /Bot sichert/.test(document.getElementById('wache').textContent) && __z3d.netz.gefuehrt`, 3000));
    await frei('#inventar .karte', 1280, 720, 'PC Inventar');
    const z = zombie(11);
    assert.ok(await bis(() => z.tot || !raum.zombies.liste.has(z.id), 15000), 'Zombie erschossen');
    assert.ok(await A.warteBis(`Math.abs(Math.atan2(Math.sin(__z3d.blick - ${l.blick}), Math.cos(__z3d.blick - ${l.blick}))) < 0.15`, 5000), 'eigene Figur zeigt in die Richtung des Bots');
    assert.equal(await A.ev('__z3d.ui.offen'), true);
    if (BILDER) await A.shot(path.join(BILDER, 'wache_pc_inventar.png'));
    // Verband der Wache: das Inventar bleibt offen
    l.inv.entferne('verband', 99); l.inv.hinzu('verband', 1); l.lp = 12;
    assert.ok(await bis(() => l.lp > 40, 8000), 'Bot hat sich verbunden'); await sleep(500);
    assert.equal(await A.ev('__z3d.ui.offen'), true, 'Fenster bleibt offen'); assert.ok(l.wache);

    // ---- 2. Flucht: rote Warnung, Figur läuft, die Anzeige im Browser folgt
    stellen(); for (const w of l.w.plaetze) if (w) w.mag = 0; l.inv.entferne('mun_pistole', 999);
    const z2 = zombie(14, 1e6);
    assert.ok(await A.warteBis(`document.getElementById('wache').classList.contains('flucht') && document.body.classList.contains('wacheflucht')`, 5000), 'rote Warnung');
    if (BILDER) await A.shot(path.join(BILDER, 'wache_pc_flucht.png'));
    assert.ok(await bis(() => l.wache?.flucht?.da, 20000), 'angekommen');
    assert.ok(await A.warteBis(`Math.hypot(__z3d.netz.vor.x - ${l.x}, __z3d.netz.vor.z - ${l.z}) < 0.4 && !document.getElementById('wache').classList.contains('flucht')`, 5000), 'Browser zeigt die Figur am neuen Ort');
    assert.match((await banner()).text, /weggelaufen/); assert.equal(await A.ev('__z3d.ui.offen'), true);
    raum.zombies.liste.delete(z2.id);

    // ---- 3. Schließen: sofort zurück, kein Sprung, eigene Steuerung wirkt
    const ort = { x: l.x, z: l.z };
    await I(); assert.ok(await bis(() => !l.wache, 3000), 'Rückgabe');
    assert.ok(await A.warteBis(`document.getElementById('wache').hidden && !__z3d.netz.gefuehrt && !document.body.classList.contains('wache')`, 3000));
    assert.ok(Math.abs((await A.ev('__z3d.steuerung.yaw')) - yaw) < 1e-6, 'Kamera unverändert');
    await sleep(700);
    assert.ok(await A.warteBis(`Math.hypot(__z3d.netz.vor.x - ${ort.x}, __z3d.netz.vor.z - ${ort.z}) < 0.4`, 3000), 'Figur bleibt, wo der Bot sie hingebracht hat');
    await A.ev('__z3d.steuerung.tasten.KeyW = true'); const weg = await bis(() => Math.hypot(l.x - ort.x, l.z - ort.z) > 0.8, 4000); await A.ev('__z3d.steuerung.tasten.KeyW = false'); assert.ok(weg, 'Laufen geht sofort wieder');
    assert.ok(await A.warteBis(`__z3d.netz.fehler < 1.5`, 3000));

    // ---- 4. Menü, Chat-Eingabe, verdeckter Tab
    await A.ev('__z3d.menue(true)'); assert.ok(await bis(() => !!l.wache, 3000), 'Menü'); assert.ok(await A.warteBis(`!document.getElementById('wache').hidden`, 3000)); await frei('#menu .karte', 1280, 720, 'PC Menü');
    if (BILDER) await A.shot(path.join(BILDER, 'wache_pc_menue.png'));
    await A.ev(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange'))`);
    assert.ok(await bis(() => l.fenster === false && !l.wache, 3000), 'verdeckter Tab: wie bisher (Abwesend-Regel)');
    await A.ev(`delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))`); assert.ok(await bis(() => !!l.wache, 3000), 'wieder sichtbar');
    await A.ev(`document.getElementById('menu-weiter').click()`); assert.ok(await bis(() => !l.wache, 3000)); await A.ev('document.exitPointerLock()'); await sleep(300);
    await A.ev(`document.getElementById('menu').hidden || document.getElementById('menu-weiter').click()`); await sleep(200);
    await A.ev(`__z3d.chat.oeffnen()`); assert.ok(await bis(() => !!l.wache, 3000), 'Chat-Eingabe'); await A.ev(`__z3d.chat.schliessen()`); assert.ok(await bis(() => !l.wache, 3000));

    // ---- 5. Handy quer mit Berührung: Inventar, Menü, Chat
    const B = 844, H = 390;
    await A.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: true }); await A.touchAn();
    await A.rufe('Page.navigate', { url: url + '&touch=1' }); await sleep(500);
    assert.ok(await A.warteBis(bereit + ' && __z3d.touch.an', 90000), 'Handy quer');
    ({ id, raum, l } = await spieler()); stellen(); await sleep(900);
    const tipp = async sel => { const r = await lage(sel), p = { x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2 }; await A.touch('touchStart', [{ ...p, id: 7 }]); await sleep(60); await A.touch('touchEnd', []); await sleep(200); };
    for (const [knopf, fenster, zu, name] of [['#t-inventar', '#inventar .karte', '#inv-zu', 'inventar'], ['#t-menue', '#menu .karte', '#menu-weiter', 'menue']]) {
      await tipp(knopf); assert.ok(await bis(() => !!l.wache, 3000), name + ': Wache'); assert.ok(await A.warteBis(`!document.getElementById('wache').hidden`, 3000));
      await frei(fenster, B, H, 'Handy ' + name);
      if (BILDER) await A.shot(path.join(BILDER, `wache_handy_${name}.png`));
      await tipp(zu); assert.ok(await bis(() => !l.wache, 3000), name + ': zurück'); assert.ok(await A.warteBis(`document.getElementById('wache').hidden`, 3000));
    }
    await tipp('#chatknopf'); assert.ok(await bis(() => !!l.wache, 3000), 'Chat (Touch): schon offen reicht'); assert.ok(await A.warteBis(`!document.getElementById('wache').hidden`, 3000));
    const w = await lage('#wache'), kopf = await lage('#chatzu'); assert.ok(w[3] <= kopf[1] + 0.5 || w[2] <= kopf[0], `Anzeige ${w} verdeckt den Schließen-Knopf ${kopf} nicht`);
    if (BILDER) await A.shot(path.join(BILDER, 'wache_handy_chat.png'));
    await A.ev('__z3d.steuerung.stick = { x: 0, y: -1, rennt: false }'); assert.ok(await bis(() => !l.wache, 3000), 'Stick bei offenem Chat: selbst spielen');
    await A.ev('__z3d.steuerung.stick = null'); assert.ok(await bis(() => !!l.wache, 3000));
    await tipp('#chatzu'); assert.ok(await bis(() => !l.wache, 3000));
    assert.deepEqual(A.fehler.filter(f => !/WebGL|GPU|favicon/i.test(f)).slice(0, 3), [], 'keine Konsolenfehler');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
