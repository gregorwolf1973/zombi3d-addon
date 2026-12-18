// Fahren im echten Chrome (0.16.0; ohne google-chrome übersprungen): PC 1280 × 720 – E steigt in den Leopard, W fährt (Vorhersage = Server), Maus dreht den Turm,
// linke Maustaste feuert die Kanone, Zombie wird gewalzt, T schaltet die Tempostufe, E steigt aus. Tablet 1180 × 820 – eigene Fahr-Belegung: Stick = Gas/Lenkung,
// Knöpfe Raus, Tempo, Licht, Bremse, Bordkanone (Marder). Bilder mit BILDER=<Ordner>.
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
// freie Kamera für ein Bild von außen (nur mit BILDER): Zielpunkt des Turms solange festhalten
const aussen = async (t, name, von, zu) => {
  if (!BILDER) return;
  await t.ev(`(() => { const z = __z3d; z.fahrK.festesZiel = z.fahrK.zielP.toArray(); z.kameraFrei = true; z.szene.kamera.position.set(${von.join(',')}); z.szene.kamera.lookAt(${zu.join(',')}); })()`);
  await bild(t, name); await t.ev('__z3d.kameraFrei = false; __z3d.fahrK.festesZiel = null;');
};
const bild = async (t, name) => { if (BILDER) { await t.ev('(async () => { for (let i = 0; i < 3; i++) await new Promise(r => requestAnimationFrame(r)); return 1; })()'); await t.shot(path.join(BILDER, name)); } };

test('Fahren im Browser: Leopard am PC (fahren, Turm, Kanone, Walzen) und Marder am Tablet (Touch-Belegung)', { skip: !chromeDa, timeout: 420000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, kanone_pause: 2 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720', flags: FAKE_MIKRO });
  try {
    const bereit = 'window.__z3d?.wk && !!__z3d.netz.id && !!__z3d.fahrK';
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Panzer&sprache=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis(bereit, 120000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), o = offenerPlatz(15);
    raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.schutzT = 999;
    const selbst = f => !f.kolonne && !f.stuetz && !f.hinterland && !f.transport && !f.platt;   // 18.12. Kolonnen-, Stützpunkt- und Hinterlandfahrzeuge nehmen keine Spielereingabe an (server/fahren.mjs)
    const leo = raum.fahr.liste.find(f => f.art === 'leopard' && selbst(f)), marder = raum.fahr.liste.find(f => f.art === 'marder' && selbst(f));
    const setze = (f, x, z, w) => { f.x = x; f.z = z; f.w = w; f.turm = w; f.v = 0; raum.welt.kollision.hind.versetze(f.k, x, z, w); raum.fahr.aktivieren(f); };
    setze(leo, o.x, o.z - 9, 0); setze(marder, o.x + 9, o.z - 9, 0);
    const taste = (t, code, art = 'keydown') => t.ev(`dispatchEvent(new KeyboardEvent('${art}', { code: '${code}', bubbles: true }))`);
    // neben den Leopard stellen: Hinweis, E steigt ein
    l.x = o.x + 3.2; l.z = o.z - 10; l.queue.length = 0;
    assert.ok(await A.warteBis(`document.getElementById('kistenhinweis').textContent === 'E: Leopard einsteigen'`, 15000), 'Hinweis am Panzer: ' + await A.ev(`document.getElementById('kistenhinweis').textContent`));
    assert.ok(await A.warteBis(`!!__z3d.fahrK.dar.objekt(${leo.k})?.turm && !!__z3d.fahrK.dar.objekt(${leo.k})?.rohr`, 10000), 'eigenes Objekt mit Turm- und Rohrknoten');
    await bild(A, 'a_vor_dem_leopard.png');
    await taste(A, 'KeyE'); await taste(A, 'KeyE', 'keyup');
    assert.ok(await bis(() => l.fz === leo.k, 5000), 'Server: eingestiegen'); assert.ok(await A.warteBis('__z3d.fahrK.drin && !!__z3d.fahrNetz.vor', 5000), 'Client fährt');
    // Anzeige und Figur folgen erst mit dem nächsten Bild: warten statt sofort prüfen
    assert.ok(await A.warteBis(`!document.getElementById('fahrhud').hidden && !__z3d.eigene.gruppe.visible`, 5000), 'Fahranzeige da, die eigene Figur sitzt drin');
    assert.ok(await A.warteBis(`/Leopard.*km\\/h.*Kanone bereit.*Fahrer/.test(document.getElementById('fahrhud').textContent)`, 5000));
    assert.ok(await A.warteBis(`Math.abs(Math.atan2(Math.sin(__z3d.steuerung.yaw - Math.PI), Math.cos(__z3d.steuerung.yaw - Math.PI))) < 0.01`, 3000), 'Kamera hinter dem Fahrzeug');
    // W: fahren
    await sleep(600); const z0 = leo.z;
    await taste(A, 'KeyW'); await bis(() => leo.z - z0 > 6, 90000);   // 18.12. Software-Zeichnen: wenige Bilder/s, je Bild höchstens 0,1 s Fahreingabe (dort trotzdem oft zu langsam, mit GPU prüfen)
    await bild(A, 'b_panzer_faehrt.png'); await sleep(700);
    const fehler = await A.ev('__z3d.fahrNetz.fehler'), vor = await A.ev('[__z3d.fahrNetz.vor.x, __z3d.fahrNetz.vor.z, __z3d.fahrNetz.vor.v]');
    assert.ok(leo.z - z0 > 6, 'Panzer fährt nach vorn: ' + (leo.z - z0)); assert.ok(fehler < 0.8 && Math.hypot(vor[0] - leo.x, vor[1] - leo.z) < 4, `Vorhersage nah am Server (Abgleichfehler ${fehler})`);
    assert.match(await A.ev(`document.getElementById('fahr-tempo').textContent`), /^[1-9]\d? km\/h$/);
    // T: Tempostufe 30
    assert.equal(await A.ev('__z3d.fahrK.stufe'), 1, 'Start mit 50 km/h');
    for (let i = 0; i < 2; i++) { await taste(A, 'KeyT'); await taste(A, 'KeyT', 'keyup'); } assert.equal(await A.ev('__z3d.fahrK.stufe'), 0, '50 → max → 30'); assert.equal(await A.ev(`localStorage.getItem('zombi3d.tempo')`), '30', 'gemerkt'); await sleep(1500); assert.ok(Math.abs(leo.v - 30 / 3.6) < 0.5, 'Stufe 30 km/h: ' + leo.v * 3.6);
    await taste(A, 'KeyW', 'keyup'); await taste(A, 'Space'); assert.ok(await bis(() => leo.v === 0, 4000), 'Leertaste bremst'); await taste(A, 'Space', 'keyup');
    await taste(A, 'KeyT'); await taste(A, 'KeyT'); assert.equal(await A.ev('__z3d.fahrK.stufe'), 2, 'T schaltet reihum bis Höchsttempo'); assert.equal(await A.ev(`localStorage.getItem('zombi3d.tempo')`), 'max');
    // im Stand drehen (Kette), Turm bleibt auf dem Ziel der Kamera
    const w0 = leo.w; await taste(A, 'KeyD'); await sleep(900); await taste(A, 'KeyD', 'keyup'); await sleep(300);
    assert.ok(Math.abs(Math.atan2(Math.sin(leo.w - w0), Math.cos(leo.w - w0))) > 0.25, 'Kette dreht auf der Stelle');
    // Turm: Kamera nach rechts drehen → Turm folgt (Server), Rohr-Zielmarke sichtbar
    setze(leo, o.x, o.z - 9, 0); await sleep(500);
    await A.ev('__z3d.steuerung.yaw = Math.PI - 0.9; __z3d.steuerung.pitch = 0.2; __z3d.steuerung.drehT = performance.now();'); await sleep(600); await bild(A, 'c_turm_dreht.png');
    assert.ok(await bis(() => Math.abs(Math.atan2(Math.sin(leo.turm + 0.9), Math.cos(leo.turm + 0.9))) < 0.08, 4000), 'Turm folgt der Kamera: ' + leo.turm);
    const tr = await A.ev(`__z3d.fahrK.dar.objekt(${leo.k}).turm.rotation.y`); assert.ok(Math.abs(Math.atan2(Math.sin(tr + 0.9), Math.cos(tr + 0.9))) < 0.12, 'Turmknoten gedreht: ' + tr); assert.equal(await A.ev(`document.getElementById('rohrziel').hidden`), false, 'Zielmarke des Rohrs');
    await bild(A, 'd_turm_gedreht.png'); const gy = raum.welt.gelaende.terrainAn(o.x, o.z);
    await aussen(A, 'd2_turm_gedreht_von_vorn.png', [o.x + 5, gy + 5, o.z + 6], [o.x, gy + 1.5, o.z - 9]);
    // Kanone: Zombies im Fadenkreuz
    await A.ev('__z3d.steuerung.yaw = Math.PI; __z3d.steuerung.pitch = 0.17; __z3d.steuerung.drehT = performance.now();'); await sleep(1500);
    const zp = await A.ev('(() => { const p = __z3d.fahrK.rohrPunkt; return p ? [p[0], p[1], p[2]] : null; })()'); assert.ok(zp && zp[2] > leo.z + 10, 'Rohr zeigt nach vorn auf den Boden: ' + zp);
    const haufen = [[0, 0], [1, 0.6], [-0.9, 0.5], [0.4, -1], [-0.5, -0.8], [1.6, -0.4]].map(([dx, dz]) => { const z = raum.zombies.spawn(zp[0] + dx, zp[2] + dz); z.reakT = 999; z.blick = Math.PI; return z; });
    await sleep(700); await bild(A, 'e_zombies_im_visier.png');
    await A.ev('__z3d.steuerung.feuer = true'); assert.ok(await A.warteBis('__z3d.fahrK.zaehler.einschlag >= 1', 5000), 'Schuss und Einschlag im Client'); await A.ev('__z3d.steuerung.feuer = false');
    await bild(A, 'f_kanone_feuert.png');
    if (BILDER) { await sleep(2100); await A.ev(`(() => { const z = __z3d; z.fahrK.festesZiel = z.fahrK.zielP.toArray(); z.kameraFrei = true; z.szene.kamera.position.set(${o.x + 14}, ${gy + 4}, ${o.z - 6}); z.szene.kamera.lookAt(${o.x}, ${gy + 1.5}, ${o.z + 4}); z.steuerung.feuer = true; })()`); await A.warteBis('__z3d.fahrK.zaehler.schuss >= 2', 4000); await A.shot(path.join(BILDER, 'f2_kanone_von_der_seite.png')); await A.ev('__z3d.steuerung.feuer = false; __z3d.kameraFrei = false; __z3d.fahrK.festesZiel = null;'); }
    assert.ok(haufen.filter(z => z.tot).length >= 5, 'Zombies im Haufen tot: ' + haufen.filter(z => z.tot).length); assert.match(await A.ev(`document.getElementById('fahr-waffe').textContent`), /lädt/);
    await sleep(900); await bild(A, 'g_nach_dem_einschlag.png');
    // Walzen
    raum.zombies.liste.clear(); setze(leo, o.x, o.z - 9, 0); await A.ev('__z3d.steuerung.yaw = Math.PI + 0.5; __z3d.steuerung.pitch = 0.3; __z3d.steuerung.drehT = performance.now();'); await sleep(500);
    const opfer = [[-0.9, 4], [0.8, 6], [0.1, 8]].map(([dx, dz]) => { const z = raum.zombies.spawn(o.x + dx, o.z - 9 + dz); z.reakT = 999; z.blick = Math.PI; return z; });
    const opel = raum.fahr.liste.find(f => f.art === 'opel'); setze(opel, o.x + 0.3, o.z + 3, Math.PI / 2);
    await sleep(600); await bild(A, 'h_vor_dem_walzen.png');
    await taste(A, 'KeyW'); assert.ok(await bis(() => opfer.some(z => z.tot), 5000), 'der erste ist gewalzt'); await aussen(A, 'i_zombie_gewalzt.png', [o.x + 7, gy + 3.5, o.z + 4], [o.x, gy + 0.8, o.z - 3]); assert.ok(await bis(() => opfer.every(z => z.tot), 5000), 'alle drei gewalzt');
    assert.ok(await bis(() => opel.platt, 5000), 'Opel plattgewalzt'); assert.ok(await A.warteBis(`__z3d.fahrK.dar.objekt(${opel.k})?.platt === true && __z3d.fahrK.zaehler.crash >= 1 && __z3d.kollision.hind.liste[${opel.k}].platt === true`, 5000), 'Client zeigt das Wrack');
    // 0.26.1: zerknautschtes Netz (eigene Kopie), Zerdrücken gezeigt und beendet, Trümmer liegen herum; das Original bleibt unangetastet
    assert.ok(await A.warteBis(`__z3d.fahrK.dar.objekt(${opel.k})?.walze?.fertig === true`, 5000), 'Zerdrücken beendet');
    assert.deepEqual(await A.ev(`(() => { const D = __z3d.fahrK.dar, o = D.objekt(${opel.k}), n = o.walze.netze[0]; n.geo.computeBoundingBox(); return [o.walze.sofort, D.truemmer.alle.every(t => t.m.visible && t.m.count > 0), n.mesh.geometry === n.geo && n.alt.geo !== n.geo, o.walze.netze.every(m => Array.from(m.geo.attributes.position.array).every(Number.isFinite))]; })()`), [false, true, true, true]);
    await sleep(700); await aussen(A, 'i2_wrack_gewalzt.png', [o.x + 6, gy + 3, o.z + 8], [o.x, gy + 0.5, o.z + 3]); await taste(A, 'KeyW', 'keyup'); await taste(A, 'Space'); await bis(() => leo.v === 0, 4000); await taste(A, 'Space', 'keyup');
    // Licht (L)
    await taste(A, 'KeyL'); assert.ok(await bis(() => (leo.flags & 8) === 8, 3000), 'L schaltet das Licht'); await taste(A, 'KeyL', 'keyup');
    // aussteigen
    await taste(A, 'KeyE'); await taste(A, 'KeyE', 'keyup');
    assert.ok(await bis(() => l.fz === null, 5000)); assert.ok(await A.warteBis(`!__z3d.fahrK.drin && __z3d.eigene.gruppe.visible && document.getElementById('fahrhud').hidden`, 5000), 'wieder zu Fuß');
    assert.ok(await A.warteBis(`Math.hypot(__z3d.netz.vor.x - ${l.x}, __z3d.netz.vor.z - ${l.z}) < 0.5`, 5000), 'Figur steht neben dem Panzer'); await bild(A, 'j_ausgestiegen.png');
    // Polizeiwagen: erst mit Autoschlüssel, H = Blaulicht und Martinshorn, R = Radio; Räder lenken nur in Fahrt
    const pol = raum.fahr.liste.find(f => f.art === 'polizei'); setze(pol, o.x - 8, o.z - 6, 0); await sleep(300);
    l.x = o.x - 8 + 2.2; l.z = o.z - 5.5; l.queue.length = 0;
    assert.ok(await A.warteBis(`document.getElementById('kistenhinweis').textContent === 'E: Polizeiwagen fahren (Autoschlüssel nötig)'`, 10000), 'Hinweis am Polizeiwagen: ' + await A.ev(`document.getElementById('kistenhinweis').textContent`));
    await taste(A, 'KeyE'); await taste(A, 'KeyE', 'keyup'); assert.ok(await A.warteBis(`/Autoschlüssel/.test(document.getElementById('meldung').textContent)`, 5000), 'ohne Schlüssel: Meldung'); assert.equal(l.fz, null);
    l.inv.hinzu('autoschluessel', 1); await sleep(200); await taste(A, 'KeyE'); await taste(A, 'KeyE', 'keyup'); assert.ok(await bis(() => l.fz === pol.k, 5000), 'mit Schlüssel eingestiegen');
    assert.ok(await A.warteBis('__z3d.fahrK.drin && !!__z3d.fahrNetz.vor', 5000)); assert.ok(await A.warteBis(`document.body.classList.contains('faehrt')`, 5000));
    await taste(A, 'KeyH'); await taste(A, 'KeyH', 'keyup'); await taste(A, 'KeyR'); await taste(A, 'KeyR', 'keyup');
    assert.ok(await bis(() => (pol.flags & 6) === 6, 3000), 'H und R schalten Blaulicht und Radio'); assert.ok(await A.warteBis(`/Blaulicht · Radio/.test(document.getElementById('fahr-waffe').textContent)`, 3000));
    const pw = pol.w, pz = pol.z; await taste(A, 'KeyD'); await sleep(500); assert.equal(pol.w, pw, 'im Stand lenkt ein Auto nicht'); await taste(A, 'KeyW'); await sleep(1600);
    assert.ok(pol.z > pz + 2 && Math.atan2(Math.sin(pol.w - pw), Math.cos(pol.w - pw)) < -0.3, 'Polizeiwagen fährt eine Rechtskurve'); await bild(A, 'j2_polizei_blaulicht.png');
    await taste(A, 'KeyD', 'keyup'); await taste(A, 'KeyW', 'keyup'); await taste(A, 'Space'); await bis(() => pol.v === 0, 4000); await taste(A, 'Space', 'keyup');
    await aussen(A, 'j3_polizei_von_aussen.png', [pol.x + 6, gy + 3, pol.z + 5], [pol.x, gy + 1, pol.z]);
    assert.equal(await A.ev(`__z3d.geraeusche.radio.extra.length`), 1, 'das Radio spielt am Polizeiwagen');
    await taste(A, 'KeyE'); await taste(A, 'KeyE', 'keyup'); assert.ok(await bis(() => l.fz === null && (pol.flags & 2) === 0, 5000), 'ausgestiegen: Blaulicht aus');
    assert.deepEqual(A.fehler.filter(f => !/favicon|ERR_|Failed to load resource/.test(f)), [], 'keine Fehler in der Konsole (PC)');

    // ---- Tablet: zweiter Spieler fährt den Marder mit Touch ----
    const B = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Tablet&sprache=aus&touch=1`, { breite: 1180, hoehe: 820 });
    await B.rufe('Emulation.setDeviceMetricsOverride', { width: 1180, height: 820, deviceScaleFactor: 1, mobile: true }); await B.touchAn();
    assert.ok(await B.warteBis(bereit, 120000), 'Tablet: Spiel läuft ' + JSON.stringify(B.fehler.slice(0, 3)));
    for (const t of [A, B]) { await t.rufe('Emulation.setFocusEmulationEnabled', { enabled: true }); await t.rufe('Page.bringToFront'); }   // beide Tabs zeichnen weiter
    const idB = await B.ev('__z3d.netz.id'), lb = raum.lauf.get(idB); lb.schutzT = 999;
    setze(marder, o.x, o.z - 9, 0); setze(leo, o.x + 12, o.z - 9, 0); raum.zombies.liste.clear();
    lb.x = o.x - 2.8; lb.z = o.z - 9; lb.queue.length = 0;
    const mitte = sel => B.ev(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, b: r.width, h: r.height }; })()`);
    const tipp = async (sel, halten = 70) => { const p = await mitte(sel); await B.touch('touchStart', [{ x: p.x, y: p.y, id: 7 }]); await sleep(halten); await B.touch('touchEnd', []); await sleep(150); };
    assert.ok(await B.warteBis(`document.getElementById('kistenhinweis').textContent === 'E: Marder einsteigen'`, 15000));
    assert.equal(await B.ev(`getComputedStyle(document.getElementById('t-tempo')).display`), 'none', 'zu Fuß: keine Fahrknöpfe');
    await tipp('#t-e'); assert.ok(await bis(() => lb.fz === marder.k, 5000), 'Tablet: E-Knopf steigt ein');
    assert.ok(await B.warteBis(`document.body.classList.contains('faehrt') && !!__z3d.fahrNetz.vor`, 5000));
    const sicht = await B.ev(`Object.fromEntries(['t-e', 't-tempo', 't-horn', 't-bremse', 't-feuer', 't-waffe', 't-nachladen', 't-zielen'].map(i => { const e = document.getElementById(i), s = getComputedStyle(e); return [i, [s.display !== 'none' && s.visibility !== 'hidden', e.textContent]]; }))`);
    assert.deepEqual(sicht, { 't-e': [true, 'Raus'], 't-tempo': [true, 'Tempo max'], 't-horn': [true, 'Licht'], 't-bremse': [true, 'Bremse'], 't-feuer': [true, 'MK'], 't-waffe': [false, 'Waffe'], 't-nachladen': [false, 'Laden'], 't-zielen': [false, 'Zielen'] });
    const lage = await B.ev(`[...document.querySelectorAll('#touch button, #leiste button')].filter(e => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden').map(e => { const b = e.getBoundingClientRect(); return [e.id, b.left, b.top, b.right, b.bottom]; })`);
    for (const [n, ...r] of lage) { assert.ok(r[0] >= 0 && r[1] >= 0 && r[2] <= 1180 && r[3] <= 820, `${n} im Bild`); assert.ok(r[2] - r[0] >= 40 && r[3] - r[1] >= 38, `${n} groß genug`); for (const [m, ...s] of lage) if (m !== n) assert.ok(!(r[0] < s[2] && s[0] < r[2] && r[1] < s[3] && s[1] < r[3]), `${n} und ${m} überlappen nicht`); }
    const hud = await B.ev(`(() => { const b = document.getElementById('fahrhud').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; })()`);
    for (const [n, ...r] of lage) assert.ok(!(r[0] < hud[2] && hud[0] < r[2] && r[1] < hud[3] && hud[1] < r[3]), `${n} überdeckt die Fahranzeige nicht`);
    // Stick nach oben = Gas, nach oben rechts = Gas + rechts lenken
    await sleep(500); const mz = marder.z, s0 = { x: 150, y: 600, id: 1 };
    await B.touch('touchStart', [s0]); await B.touch('touchMove', [{ ...s0, y: 560 }]); await B.touch('touchMove', [{ ...s0, y: 520 }]); await sleep(1800);
    assert.ok(marder.z - mz > 4, 'Stick nach oben: Marder fährt: ' + (marder.z - mz)); await bild(B, 'k_tablet_marder_faehrt.png');
    const mw = marder.w; await B.touch('touchMove', [{ x: 210, y: 540, id: 1 }]); await sleep(1000);
    assert.ok(Math.atan2(Math.sin(marder.w - mw), Math.cos(marder.w - mw)) < -0.2, 'Stick nach rechts: lenkt nach rechts');
    // Bremse halten (zweiter Finger), Stick bleibt
    const br = await mitte('#t-bremse'); await B.touch('touchStart', [{ x: 210, y: 540, id: 1 }, { x: br.x, y: br.y, id: 2 }]);
    assert.ok(await bis(() => marder.v === 0, 4000), 'Bremsknopf hält an (trotz Gas)'); await B.touch('touchEnd', []); await sleep(200);
    // Tempo-Knopf, Licht-Knopf
    await tipp('#t-tempo'); assert.equal(await B.ev('__z3d.fahrK.stufe'), 0); assert.equal(await B.ev(`document.getElementById('t-tempo').textContent`), 'Tempo 30');
    await tipp('#t-horn'); assert.ok(await bis(() => (marder.flags & 8) === 8, 3000), 'Licht-Knopf');
    // Wischen dreht Kamera und Turm; Feuerknopf = Bordkanone (Dauerfeuer)
    const yaw0 = await B.ev('__z3d.steuerung.yaw'); await B.touch('touchStart', [{ x: 700, y: 400, id: 3 }]); await B.touch('touchMove', [{ x: 620, y: 400, id: 3 }]); await B.touch('touchMove', [{ x: 560, y: 400, id: 3 }]); await B.touch('touchEnd', []); await sleep(900);
    const yaw1 = await B.ev('__z3d.steuerung.yaw'); assert.ok(yaw1 - yaw0 > 0.5, 'Wischen dreht die Kamera');
    assert.ok(await bis(() => Math.abs(Math.atan2(Math.sin(marder.turm - (yaw1 + Math.PI)), Math.cos(marder.turm - (yaw1 + Math.PI)))) < 0.15, 4000), 'Turm des Marder folgt dem Wischen');
    const f = await mitte('#t-feuer'); await B.touch('touchStart', [{ x: f.x, y: f.y, id: 4 }]); await sleep(1300); await bild(B, 'l_tablet_bordkanone.png'); await B.touch('touchEnd', []); await sleep(200);
    assert.ok(await B.ev('__z3d.fahrK.zaehler.schuss') >= 3, 'Feuerknopf: Bordkanone im Dauerfeuer: ' + await B.ev('__z3d.fahrK.zaehler.schuss'));
    await A.rufe('Page.bringToFront'); await sleep(400);
    // der PC-Spieler sieht den Marder fahren (fremdes Fahrzeug, interpoliert) und steigt als Schütze zu
    assert.ok(await A.warteBis(`!!__z3d.fahrK.dar.objekt(${marder.k}) && Math.hypot(__z3d.fahrK.dar.objekt(${marder.k}).g.position.x - ${marder.x}, __z3d.fahrK.dar.objekt(${marder.k}).g.position.z - ${marder.z}) < 0.5`, 5000), 'PC sieht den Marder am Serverort');
    assert.equal(await A.ev(`[...__z3d.fremde.values()].every(f => !f.gruppe.visible)`), true, 'der Insasse ist für andere unsichtbar');
    const pn = raum.fahr.platzNeben(marder); l.x = pn.x; l.z = pn.z; l.queue.length = 0; await sleep(800);
    await taste(A, 'KeyE'); await taste(A, 'KeyE', 'keyup'); assert.ok(await bis(() => marder.insassen.length === 2, 5000), 'zweiter Spieler sitzt im Marder');
    assert.ok(await A.warteBis(`__z3d.fahrNetz.eigen?.schuetze === true && /Schütze/.test(document.getElementById('fahr-platz').textContent)`, 5000), 'PC ist Schütze');
    assert.ok(await B.warteBis(`document.body.classList.contains('ohnewaffe')`, 5000), 'Tablet-Fahrer hat die Waffe abgegeben (Feuerknopf weg)');
    await A.ev('__z3d.steuerung.yaw = 0.4; __z3d.steuerung.pitch = 0.25; __z3d.steuerung.drehT = performance.now();');
    assert.ok(await bis(() => Math.abs(Math.atan2(Math.sin(marder.turm - (0.4 + Math.PI)), Math.cos(marder.turm - (0.4 + Math.PI)))) < 0.15, 6000), 'der Schütze führt den Turm: ' + marder.turm); await bild(A, 'm_schuetze_im_marder.png');
    // Raus
    await B.rufe('Page.bringToFront'); await sleep(300);
    await tipp('#t-e'); assert.ok(await bis(() => lb.fz === null, 5000), 'Tablet: Raus-Knopf'); assert.ok(await B.warteBis(`!document.body.classList.contains('faehrt')`, 5000));
    assert.equal(await B.ev(`document.getElementById('t-e').textContent`), 'E');
    assert.deepEqual(B.fehler.filter(f => !/favicon|ERR_|Failed to load resource/.test(f)), [], 'keine Fehler in der Konsole (Tablet)');
    await A.schliessen(); await B.schliessen();
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
