// Touch-Steuerung im echten Chrome mit iPad-Maß 1180 × 820 und simulierten Berührungen (CDP Input.dispatchTouchEvent; ohne google-chrome übersprungen):
// automatisch an auf Touch-Geräten und sonst aus, Stick bewegt die Figur (weit ausgelenkt = rennen), Wischen dreht den Blick, Feuerknopf schießt (und zielt dabei weiter),
// Zielen/Nachladen/Waffe/E/Inventar/Lampe/Kamera/Chat/Menü/Sprechen, Anordnung: Bildmitte frei, Quellenzeile erreichbar. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import { BLICK_FAKTOR, BESCHL_MAX, beschleunigung } from '../client/touch.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen, FAKE_MIKRO } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';
import { touchAn } from '../client/touch.mjs';
import { stickWert, STICK_TOT, STICK_WEG } from '../client/stick.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });
const B = 1180, H = 820;

test('Touch an/aus: Adresszusatz und Einstellung; Stick: Ruhezone, Laufen, volle Auslenkung', () => {
  assert.equal(touchAn('auto', '?touch=1'), true); assert.equal(touchAn('an', '?touch=0'), false); assert.equal(touchAn('an', ''), true); assert.equal(touchAn('aus', ''), false);
  assert.equal(touchAn('auto', ''), false, 'ohne Touch-Gerät (Node) aus');
  assert.equal(stickWert(2, 2).laeuft, false); assert.equal(stickWert(0, -STICK_TOT + 1).laeuft, false, 'kleine Auslenkung: noch kein Laufen');
  const halb = stickWert(0, -(STICK_TOT + STICK_WEG / 2)); assert.ok(halb.laeuft && Math.abs(halb.vy + 0.5) < 0.01);
  const voll = stickWert(200, 0); assert.ok(Math.abs(voll.vx - 1) < 1e-9 && Math.hypot(voll.kx, voll.ky) <= STICK_TOT + STICK_WEG + 1e-9, 'Knopf bleibt im Ring');
});

test('Touch im Browser (1180 × 820): Stick, Wischen, Feuer, Knöpfe, Anordnung', { skip: !chromeDa, timeout: 240000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: `${B},${H}`, flags: FAKE_MIKRO });
  try {
    const url = `http://127.0.0.1:${port}/?auto&name=Tablet`, bereit = 'window.__z3d?.wk && !!__z3d.netz.id && !!__z3d.sprache';
    const A = await tabOeffnen(chrome.port, url, { breite: B, hoehe: H });
    assert.ok(await A.warteBis(bereit, 90000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    assert.equal(await A.ev('__z3d.touch.an'), false, 'am PC (Maus) ist die Touch-Steuerung aus'); assert.equal(await A.ev(`document.getElementById('touch').hidden`), true);
    assert.equal(await A.ev(`getComputedStyle(document.getElementById('t-inventar')).display`), 'none');
    // Tablet nachstellen: Berührung statt Maus → nach dem Neuladen automatisch an
    await A.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: true }); await A.touchAn();
    await A.rufe('Page.reload'); await sleep(500);
    assert.ok(await A.warteBis(bereit, 90000), 'Spiel läuft nach dem Neuladen');
    assert.equal(await A.ev(`matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0`), true, 'Chrome meldet ein Touch-Gerät');
    assert.equal(await A.ev('__z3d.touch.an'), true, 'Touch-Gerät: automatisch an'); assert.equal(await A.ev(`document.getElementById('touch').hidden`), false);
    assert.equal(await A.ev('document.pointerLockElement === null'), true);
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), o = offenerPlatz(12);
    const mitte = sel => A.ev(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    const tipp = async (sel, halten = 60) => { const p = await mitte(sel); await A.touch('touchStart', [{ ...p, id: 7 }]); await sleep(halten); await A.touch('touchEnd', []); await sleep(120); };

    // Anordnung
    await sleep(500);
    const lage = await A.ev(`(() => { const r = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }, q = s => [...document.querySelectorAll(s)].filter(e => e.offsetParent !== null);
      const l = document.querySelector('#quelle a').getBoundingClientRect(), el = document.elementFromPoint(l.left + l.width / 2, l.top + l.height / 2);
      return { knoepfe: q('#touch button, #leiste button').map(e => [e.id, ...r(e)]), stick: r(document.getElementById('t-stick')), quelle: r(document.getElementById('quelle')), lp: r(document.getElementById('lp')), waffen: r(document.getElementById('waffenhud')), link: el?.tagName, hilfe: getComputedStyle(document.getElementById('hilfe')).display }; })()`);
    const schneidet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const namen = lage.knoepfe.map(k => k[0]);
    for (const n of ['t-feuer', 't-zielen', 't-nachladen', 't-waffe', 't-verband', 't-e', 'sprachknopf', 't-inventar', 't-lampe', 't-kamera', 'chatknopf', 't-menue']) assert.ok(namen.includes(n), 'Knopf sichtbar: ' + n);
    const bildmitte = [B * 0.22, H * 0.18, B * 0.78, H * 0.78];
    for (const [n, ...r] of lage.knoepfe) {
      assert.ok(r[0] >= 0 && r[1] >= 0 && r[2] <= B && r[3] <= H, `${n} liegt im Bild: ${r}`);
      assert.ok(!schneidet(r, bildmitte), `${n} deckt die Bildmitte nicht zu: ${r}`);
      assert.ok(!schneidet(r, lage.quelle) && !schneidet(r, lage.lp) && !schneidet(r, lage.waffen), `${n} überdeckt weder Quellenzeile noch Lebensbalken noch Waffenleiste`);
      for (const [m, ...s] of lage.knoepfe) if (m !== n) assert.ok(!schneidet(r, s), `${n} und ${m} überlappen nicht`);
      assert.ok(r[2] - r[0] >= 40 && r[3] - r[1] >= 38, `${n} groß genug für den Finger: ${r[2] - r[0]} × ${r[3] - r[1]}`);
    }
    assert.ok(!schneidet(lage.stick, lage.quelle) && !schneidet(lage.stick, bildmitte), 'Stick in Ruhe: unten links, über der Quellenzeile');
    assert.equal(lage.link, 'A', 'der Credits-Link in der Quellenzeile ist antippbar'); assert.equal(lage.hilfe, 'none', 'Tastaturhilfe ist am Tablet ausgeblendet');
    if (BILDER) await A.shot(path.join(BILDER, 'touch_ipad.png'));

    // Stick: gehen, dann rennen
    l.x = o.x; l.z = o.z; await sleep(600);
    await A.ev('__z3d.steuerung.yaw = 0; __z3d.steuerung.pitch = 0.22;');
    const pos = () => A.ev('[__z3d.netz.vor.x, __z3d.netz.vor.z, __z3d.netz.vor.anim]');
    const p0 = await pos(), s0 = { x: 150, y: 600, id: 1 };
    await A.touch('touchStart', [s0]); await A.touch('touchMove', [{ ...s0, y: 580 }]); await A.touch('touchMove', [{ ...s0, y: 560 }]);
    await sleep(1000);
    const p1 = await pos();
    assert.equal(p1[2], 'gehen', 'halb ausgelenkt: gehen'); assert.ok(p0[1] - p1[1] > 0.6 && Math.abs(p1[0] - p0[0]) < 0.3, `Stick nach oben läuft in Blickrichtung (Norden): ${p0} → ${p1}`);
    assert.equal(await A.ev('__z3d.steuerung.rennen'), false);
    await A.touch('touchMove', [{ ...s0, y: 500 }]); await sleep(1000);
    const p2 = await pos();
    assert.equal(p2[2], 'rennen', 'voll ausgelenkt: rennen'); assert.ok(p1[1] - p2[1] > (p0[1] - p1[1]) * 1.2, 'rennen ist schneller als gehen');
    assert.equal(await A.ev(`document.getElementById('t-stick').classList.contains('rennt')`), true);
    // zweiter Finger rechts: Blick drehen, der Stick läuft weiter
    const yaw0 = await A.ev('__z3d.steuerung.yaw'), pitch0 = await A.ev('__z3d.steuerung.pitch'), sR = { ...s0, y: 500 };
    await A.touch('touchStart', [sR, { x: 800, y: 400, id: 2 }]); await A.touch('touchMove', [sR, { x: 750, y: 415, id: 2 }]); await A.touch('touchMove', [sR, { x: 700, y: 430, id: 2 }]); await sleep(200);
    const yaw1 = await A.ev('__z3d.steuerung.yaw'), pitch1 = await A.ev('__z3d.steuerung.pitch');
    const im = (w, px) => w > px * BLICK_FAKTOR - 0.02 && w < px * BLICK_FAKTOR * BESCHL_MAX + 0.02;   // 0.51.6: Beschleunigung je nach Wischtempo (1- bis 2,5-fach)
    assert.ok(im(yaw1 - yaw0, 100), `Wischen nach links dreht den Blick nach links: ${yaw0} → ${yaw1}`); assert.ok(im(pitch1 - pitch0, 30), 'Wischen nach unten senkt den Blick');
    await A.touch('touchMove', [sR]); await sleep(300);   // nur noch der Stickfinger liegt auf: der zweite Finger gilt als gelöst
    assert.equal((await pos())[2], 'rennen', 'Blickfinger gelöst: der Stick läuft weiter');
    await A.touch('touchEnd', []); await sleep(400);
    const p3 = await pos(); await sleep(400); const p4 = await pos();
    assert.equal(p4[2], 'stehen', 'Stick losgelassen: stehen'); assert.ok(Math.hypot(p4[0] - p3[0], p4[1] - p3[1]) < 0.05);
    assert.ok(await bis(() => Math.hypot(l.x - p4[0], l.z - p4[1]) < 0.5, 3000), 'der Server hat dieselbe Position');
    // Stick diagonal nach rechts unten: seitwärts/rückwärts zur neuen Blickrichtung
    await A.ev('__z3d.steuerung.yaw = 0'); const q0 = await pos();
    await A.touch('touchStart', [{ x: 300, y: 500, id: 3 }]); await A.touch('touchMove', [{ x: 340, y: 500, id: 3 }]); await sleep(800); await A.touch('touchEnd', []); await sleep(200);
    const q1 = await pos(); assert.ok(q1[0] - q0[0] > 0.5 && Math.abs(q1[1] - q0[1]) < 0.3, `Stick nach rechts läuft seitwärts (Osten): ${q0} → ${q1}`);

    // Feuer: halten schießt, derselbe Finger zielt weiter; ein anderer Finger, der loslässt, beendet das Feuer nicht
    const mag0 = await A.ev('__z3d.wk.magazin'), f = await mitte('#t-feuer'), yawF = await A.ev('__z3d.steuerung.yaw');
    await A.touch('touchStart', [{ ...f, id: 4 }]);
    assert.ok(await A.warteBis('__z3d.steuerung.feuer === true', 2000)); assert.ok(await A.warteBis(`__z3d.wk.magazin < ${mag0}`, 4000), 'Feuerknopf löst Schüsse aus');
    assert.ok(await bis(() => l.w.plaetze[0].mag < mag0, 3000), 'der Server hat die Schüsse gezählt');
    await A.touch('touchStart', [{ ...f, id: 4 }, { x: 200, y: 300, id: 5 }]); await A.touch('touchMove', [{ ...f, id: 4 }]); await sleep(150);
    assert.equal(await A.ev('__z3d.steuerung.feuer'), true, 'anderer Finger gelöst: Feuer bleibt');
    await A.touch('touchMove', [{ x: f.x - 40, y: f.y, id: 4 }]); await sleep(100);
    assert.ok((await A.ev('__z3d.steuerung.yaw')) - yawF > 0.15, 'Finger auf dem Feuerknopf ziehen dreht den Blick');
    await A.touch('touchEnd', []); await sleep(150);
    assert.equal(await A.ev('__z3d.steuerung.feuer'), false, 'losgelassen: Feuer aus');
    if (BILDER) { await A.touch('touchStart', [{ x: 150, y: 600, id: 1 }]); await A.touch('touchMove', [{ x: 190, y: 540, id: 1 }]); await A.touch('touchStart', [{ x: 190, y: 540, id: 1 }, { ...f, id: 4 }]); await sleep(700); await A.shot(path.join(BILDER, 'touch_stick_feuer.png')); await A.touch('touchEnd', []); await sleep(200); }

    // Zielen (umschalten), auch aus der Draufsicht; Schuss aus der Draufsicht ohne Pointer Lock
    await tipp('#t-zielen'); assert.equal(await A.ev('__z3d.steuerung.zielen'), true); assert.equal(await A.ev(`document.getElementById('t-zielen').classList.contains('an')`), true);
    await tipp('#t-zielen'); assert.equal(await A.ev('__z3d.steuerung.zielen'), false);
    if (await A.ev('__z3d.steuerung.egoModus')) await tipp('#t-kamera');   // 0.99.133: neue Spieler starten in der Ego-Sicht
    await A.ev('__z3d.steuerung.pitch = 1.1; __z3d.steuerung.abstand = 18;');  await sleep(400);
    assert.equal(await A.ev('__z3d.steuerung.draufsicht'), true);
    assert.ok(await A.ev(`(() => { const v = __z3d.netz.vor, z = __z3d.wk.draufsichtZiel({ x: v.x, y: __z3d.gelaende.hoeheAn(v.x, v.z), z: v.z }); return z && Math.hypot(z.x - v.x, z.z - v.z); })()`) > 1, 'Draufsicht: Zielpunkt unter dem Fadenkreuz');
    await sleep(600); const nr1 = l.w.schussNr; await tipp('#t-feuer', 700);   // gezählt wird auf dem Server (die Anzeige im Client läuft bei abgelehnten Schüssen kurz voraus)
    assert.ok(await bis(() => l.w.schussNr > nr1, 3000), 'Feuer aus der Draufsicht');
    if (BILDER) await A.shot(path.join(BILDER, 'touch_draufsicht.png'));
    const steil = await A.ev('__z3d.steuerung.pitch');   // der Rückstoß verschiebt den Blick ein wenig
    await tipp('#t-zielen'); assert.ok(Math.abs(await A.ev('__z3d.steuerung.pitch') - 0.12) < 0.01, 'Zielen aus der Draufsicht: Blick über die Schulter');
    await tipp('#t-zielen'); assert.ok(Math.abs(await A.ev('__z3d.steuerung.pitch') - steil) < 0.01, 'Zielen beendet: zurück in die Draufsicht');
    await A.ev('__z3d.steuerung.pitch = 0.22; __z3d.steuerung.abstand = 7;');

    // Nachladen, Waffe wechseln (Knopf und Antippen der Waffenleiste)
    await tipp('#t-nachladen'); assert.ok(await A.warteBis('__z3d.wk.nachladend', 3000), 'Nachladen-Knopf');
    await tipp('#t-waffe'); assert.equal(await A.ev('__z3d.wk.inv.a'), 0, 'Waffe wechseln: Pistole → Nahkampf');
    await tipp('#plaetze .platz[data-n="1"]'); assert.equal(await A.ev('__z3d.wk.inv.a'), 1, 'Waffenplatz antippen wählt ihn');
    // E an der Safehouse-Kiste: durchsuchen, Fund per Antippen nehmen
    l.x = raum.kiste.x + 1.3; l.z = raum.kiste.z; await sleep(700);
    await tipp('#t-e'); assert.ok(await A.warteBis('__z3d.ui.fundOffen', 5000), 'E-Knopf durchsucht die Kiste');
    await tipp('#fund-alles'); assert.ok(await bis(() => l.inv.zaehle('taschenlampe') > 0 && (l.inv.zaehle('gewehr') > 0 || l.w.plaetze.some(p => p?.art === 'gewehr')), 4000), '„Alles nehmen“ antippen: Gewehr und Taschenlampe im Inventar (bis es voll ist)');
    if (BILDER) await A.shot(path.join(BILDER, 'touch_fund.png'));
    await tipp('#fund-zu'); assert.equal(await A.ev('__z3d.ui.fundOffen'), false);
    // E halten = Wiederbeleben-Taste gehalten
    l.x = o.x; l.z = o.z; await sleep(600);   // weg von der Kiste, sonst öffnet E sie wieder
    const e = await mitte('#t-e'); await A.touch('touchStart', [{ ...e, id: 6 }]); await sleep(100); assert.equal(await A.ev('!!__z3d.steuerung.tasten.KeyE'), true, 'E gehalten'); await A.touch('touchEnd', []); await sleep(100); assert.equal(await A.ev('!!__z3d.steuerung.tasten.KeyE'), false);
    // Lampe, Kamera, Inventar, Chat, Menü
    await tipp('#t-lampe'); assert.ok(await bis(() => l.lampe === true, 3000), 'Lampe an');
    await tipp('#t-kamera'); assert.equal(await A.ev('__z3d.steuerung.egoModus'), true); await sleep(300); if (BILDER) await A.shot(path.join(BILDER, 'touch_ego.png')); await tipp('#t-kamera'); assert.equal(await A.ev('__z3d.steuerung.egoModus'), false);
    l.inv.hinzu('verband', 1); l.lp = 50; await sleep(300); await tipp('#t-verband'); assert.ok(await bis(() => !!l.aktion || l.lp > 50 || l.inv.zaehle('verband') === 0, 3000), 'Verband-Knopf = Taste H: Heilen beginnt');
    await sleep(2500); l.aktion = null;
    await tipp('#t-inventar'); assert.equal(await A.ev('__z3d.ui.offen'), true, 'Inventar-Knopf'); await sleep(200); if (BILDER) await A.shot(path.join(BILDER, 'touch_inventar.png'));
    await tipp('#inv-zu'); assert.equal(await A.ev('__z3d.ui.offen'), false);
    await tipp('#chatknopf'); assert.equal(await A.ev('__z3d.chat.offen'), true, 'Chat-Knopf'); assert.equal(await A.ev('__z3d.chat.tippt'), false, 'am Tablet springt die Tastatur erst beim Antippen des Felds auf');
    await tipp('#chatzu'); assert.equal(await A.ev('__z3d.chat.offen'), false);
    await tipp('#t-menue'); assert.equal(await A.ev('__z3d.hud.menueOffen()'), true, 'Menü-Knopf');
    const breite0 = (lage.knoepfe.find(k => k[0] === 't-feuer')[4] - lage.knoepfe.find(k => k[0] === 't-feuer')[2]);   // Höhe des Feuerknopfs
    await A.ev(`(() => { const g = document.getElementById('menu-touchgroesse'); g.value = 1.4; g.oninput(); const d = document.getElementById('menu-touchdeck'); d.value = 0.9; d.oninput(); const m = document.getElementById('menu-mikro'); m.value = 'taste'; m.onchange(); })()`);
    await sleep(200); if (BILDER) await A.shot(path.join(BILDER, 'touch_menue.png'));
    await tipp('#menu-weiter'); assert.equal(await A.ev('__z3d.hud.menueOffen()'), false);
    const gross = await A.ev(`(() => { const b = document.getElementById('t-feuer'), r = b.getBoundingClientRect(); return [r.height, Number(getComputedStyle(b).opacity), r.right, r.bottom]; })()`);
    assert.ok(Math.abs(gross[0] / breite0 - 1.4) < 0.03, 'Knopfgröße 1,4: ' + gross[0] + ' statt ' + breite0); assert.equal(gross[1], 0.9, 'Deckkraft 0,9'); assert.ok(gross[2] <= B && gross[3] <= H);
    assert.equal(await A.ev(`JSON.parse(localStorage.getItem('zombi3d.einstellungen')).touchGroesse`), 1.4, 'Einstellung gespeichert');
    if (BILDER) await A.shot(path.join(BILDER, 'touch_gross.png'));
    // Sprechen-Knopf bei „Taste halten“: sendet nur, solange der Finger liegt
    assert.ok(await A.warteBis(`document.getElementById('sprachknopf').textContent === 'Sprechen' && document.getElementById('sprachknopf').classList.contains('bereit')`, 5000));
    const sp = await mitte('#sprachknopf'); await A.touch('touchStart', [{ ...sp, id: 8 }]);
    assert.ok(await A.warteBis(`document.getElementById('sprachknopf').classList.contains('sendet')`, 4000), 'Sprechen gehalten: Mikrofon sendet');
    await A.touch('touchEnd', []); assert.ok(await A.warteBis(`document.getElementById('sprachknopf').classList.contains('bereit')`, 4000), 'losgelassen: stumm');
    // Einstellung „aus“ schaltet auf Maus/Tastatur zurück
    await A.ev(`(() => { const t = document.getElementById('menu-touch'); t.value = 'aus'; t.onchange(); })()`);
    assert.equal(await A.ev('__z3d.touch.an'), false); assert.equal(await A.ev(`document.getElementById('touch').hidden`), true); assert.equal(await A.ev(`document.getElementById('sprachknopf').parentElement.id`), 'leiste');
    assert.deepEqual(A.fehler, [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});

test('Wischbeschleunigung (0.51.6): langsam 1-fach, schnell bis 2,5-fach, dazwischen stetig', () => {
  assert.equal(beschleunigung(5, 0, 16), 1);                  // 0,3 px/ms: Zielen
  assert.equal(beschleunigung(60, 0, 16), BESCHL_MAX);        // 3,75 px/ms: Umdrehen
  const m = beschleunigung(22, 0, 16); assert.ok(m > 1 && m < BESCHL_MAX, String(m));
  assert.equal(beschleunigung(0, 0, 0), 1);
});
