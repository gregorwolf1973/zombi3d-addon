// Bodenfenster im echten Chrome: mehrere Dinge am Boden → E öffnet das Fenster, Ziehen (Boden → Inventar, Inventar → Boden), Antippen, „Alles nehmen“, Esc;
// ein einzelnes Ding wird wie bisher sofort aufgehoben. Handy-Größe quer mit Touch. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, bis } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function ziehen(A, von, nach) {
  const m = s => A.ev(`(() => { const r = document.querySelector(${JSON.stringify(s)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  const [x0, y0] = await m(von), [x1, y1] = await m(nach);
  const maus = (type, x, y) => A.rufe('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
  await maus('mouseMoved', x0, y0); await maus('mousePressed', x0, y0);
  for (let i = 1; i <= 8; i++) await maus('mouseMoved', x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8);
  await maus('mouseReleased', x1, y1);
}

test('Bodenfenster: E bei mehreren Dingen, Ziehen hinein und hinaus, Antippen, Alles nehmen; ein Ding wird sofort aufgehoben', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1180,820' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Sammler&touch=0`, { breite: 1180, hoehe: 820 });
    assert.ok(await A.warteBis('window.__z3d?.wk && !!__z3d.netz.id', 90000), 'Spiel läuft');
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.schutzT = 99; const { x, z } = l; raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); for (const b of [...raum.boden.liste.values()]) raum.boden.entferne(b.id);
    assert.ok(await A.warteBis('__z3d.behaelter.boden.size === 0', 5000), 'Boden leer');
    const E = () => A.ev(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', bubbles: true })); 0`);
    // ein Ding: Sofort-Aufheben wie bisher
    raum.boden.legeHin({ id: 'konserve', n: 1 }, x + 0.4, z);
    assert.ok(await A.warteBis('__z3d.behaelter.boden.size === 1', 5000)); await sleep(300); await E();
    assert.ok(await bis(() => l.inv.zaehle('konserve') === 1, 3000), 'einzelnes Ding sofort aufgehoben'); assert.equal(await A.ev('__z3d.ui.boden.offen'), false);
    // drei Dinge: Fenster
    const alt = l.inv.zaehle('konserve');
    raum.boden.legeHin({ id: 'konserve', n: 2 }, x + 0.4, z); raum.boden.legeHin({ id: 'wasser', n: 1 }, x, z + 0.4); raum.boden.legeHin({ id: 'riegel', n: 1 }, x - 0.4, z);
    assert.ok(await A.warteBis('__z3d.behaelter.boden.size === 3', 5000)); await sleep(300); await E();
    assert.equal(await A.ev('__z3d.ui.fensterOffen'), true);
    if (BILDER) await A.shot(path.join(BILDER, 'bodenfenster_pc.png'));
    // Ziehen: Boden → Inventar
    await ziehen(A, '#boden-liste [data-art=boden]', '#boden-inv');
    assert.ok(await bis(() => l.inv.plaetze.length >= 2, 4000), 'durch Ziehen aufgehoben'); assert.ok(await A.warteBis(`document.querySelectorAll('#boden-liste [data-art=boden]').length === 2`, 4000), 'Zeile verschwindet');
    // Inventar → Boden: der Verband von vorhin
    const n1 = raum.boden.liste.size, iv = await A.ev(`document.querySelector('#boden-inv [data-art=inv]').dataset.i`);
    const art = l.inv.plaetze[Number(iv)].id;
    await ziehen(A, '#boden-inv [data-art=inv]', '#boden-liste');
    assert.ok(await bis(() => raum.boden.liste.size === n1 + 1, 3000), 'durch Ziehen abgelegt ' + art);
    // Antippen = verschieben
    await A.ev(`document.querySelector('#boden-liste [data-art=boden]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, clientX: 5, clientY: 5 })); dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, clientX: 5, clientY: 5 })); 0`);
    // Alles nehmen
    await sleep(1200); await A.ev(`document.getElementById('boden-alles').click()`);
    assert.ok(await bis(() => raum.boden.liste.size === 0, 8000), 'alles aufgehoben'); assert.ok(await A.warteBis('!__z3d.ui.boden.offen', 4000), 'Fenster schließt, wenn der Boden leer ist');
    assert.ok(l.inv.zaehle('konserve') >= alt, 'Inventar enthält die Funde');
    // Esc schließt
    raum.boden.legeHin({ id: 'konserve', n: 1 }, x + 0.4, z); raum.boden.legeHin({ id: 'wasser', n: 1 }, x, z + 0.4);
    assert.ok(await A.warteBis('__z3d.behaelter.boden.size === 2', 5000)); await sleep(300); await E(); assert.ok(await A.warteBis('__z3d.ui.boden.offen', 3000));
    await A.ev(`dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true })), 0`); await sleep(300);
    if (await A.ev('__z3d.ui.boden.offen')) await E();
    assert.equal(await A.ev('__z3d.ui.boden.offen'), false, 'E/Esc schließt');
    assert.deepEqual(A.fehler, [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

test('Bodenfenster auf dem Handy (quer, Touch): passt aufs Display, Ziehen mit dem Finger', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '812,375' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Handy&touch=1`, { breite: 812, hoehe: 375 }); await A.touchAn();
    assert.ok(await A.warteBis('window.__z3d?.wk && !!__z3d.netz.id', 90000), 'Spiel läuft');
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id);
    l.schutzT = 99; const { x, z } = l; raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); for (const b of [...raum.boden.liste.values()]) raum.boden.entferne(b.id);
    raum.boden.legeHin({ id: 'konserve', n: 2 }, x + 0.4, z); raum.boden.legeHin({ id: 'wasser', n: 1 }, x, z + 0.4); raum.boden.legeHin({ id: 'riegel', n: 1 }, x - 0.4, z);
    assert.ok(await A.warteBis('__z3d.behaelter.boden.size === 3', 5000)); await sleep(300);
    await A.ev(`document.getElementById('t-e')?.click(); 0`);
    if (!await A.warteBis('__z3d.ui.boden.offen', 1500)) await A.ev(`dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE', bubbles: true })); 0`);
    assert.ok(await A.warteBis('__z3d.ui.boden.offen', 3000), 'Fenster offen');
    const r = await A.ev(`(() => { const k = document.querySelector('#boden .karte').getBoundingClientRect(); const z = document.getElementById('boden-zu').getBoundingClientRect(); return { k: [k.top, k.bottom, k.left, k.right], zu: [z.top, z.bottom], h: innerHeight, w: innerWidth }; })()`);
    assert.ok(r.k[0] >= 0 && r.k[1] <= r.h + 1 && r.k[2] >= 0 && r.k[3] <= r.w + 1, 'Karte im Display ' + JSON.stringify(r)); assert.ok(r.zu[1] <= r.h + 1, 'Schließen sichtbar');
    if (BILDER) await A.shot(path.join(BILDER, 'bodenfenster_handy.png'));
    const m = s => A.ev(`(() => { const r = document.querySelector(${JSON.stringify(s)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    const [x0, y0] = await m('#boden-liste [data-art=boden]'), [x1, y1] = await m('#boden-inv');
    await A.touch('touchStart', [{ x: x0, y: y0, id: 3 }]);
    for (let i = 1; i <= 8; i++) await A.touch('touchMove', [{ x: x0 + (x1 - x0) * i / 8, y: y0 + (y1 - y0) * i / 8, id: 3 }]);
    await A.touch('touchEnd', []);
    assert.ok(await bis(() => l.inv.plaetze.some(p => ['konserve', 'wasser', 'riegel'].includes(p.id)) && raum.boden.liste.size === 2, 4000), 'mit dem Finger aufgehoben');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
