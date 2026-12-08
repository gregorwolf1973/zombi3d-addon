// Etappe 4 im echten Chrome (ohne google-chrome übersprungen): Aufgaben im HUD (Liste, Fortschritt, Pfeil, Belohnung), Quizfenster mit Tasten 1/2/3, Maus und Esc
// am PC (1280 × 720) und mit Berührungen im Tablet-Maß 1180 × 820, dazu die Felder in der Verwaltung. Bilder mit BILDER=<Ordner>; feste Ports mit PORT/CDP.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { LEVEL_KATALOG } from '../gemeinsam/levelkatalog.mjs';
import { freierPort, bis } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });
const L = LEVEL_KATALOG[0].id, B = 1180, H = 820;
const schneidet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

test('Aufgaben und Quiz im Browser: PC und Tablet, Verwaltung', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = Number(process.env.PORT) || await freierPort();
  const server = await starte({ port, leise: true, verwaltungLokal: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, aufgaben: 3, aufgaben_pause: 0, quiz_chance: 100, wiki_adresse: 'https://wiki.example.org' } });
  const chrome = await chromeStarten({ port: Number(process.env.CDP) || await freierPort(), groesse: '1280,720' });
  try {
    const url = `http://127.0.0.1:${port}/?auto&name=Anna&sprache=aus`, bereit = 'window.__z3d?.wk && !!__z3d.netz.id && !!__z3d.aufgabenUi && !!__z3d.quizUi';
    const A = await tabOeffnen(chrome.port, url, { breite: 1280, hoehe: 720 });
    const shot = async name => { if (BILDER) { await sleep(400); await A.shot(path.join(BILDER, name + '.png')); } };
    const rect = sel => A.ev(`(() => { const e = document.querySelector('${sel}'); if (!e || e.offsetParent === null && getComputedStyle(e).position !== 'fixed') return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom] : null; })()`);
    const mitte = async sel => { const r = await rect(sel); assert.ok(r, 'sichtbar: ' + sel); return { x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2 }; };
    const klick = async sel => { const p = await mitte(sel); for (const type of ['mousePressed', 'mouseReleased']) await A.rufe('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', clickCount: 1 }); await sleep(120); };
    const tipp = async sel => { const p = await mitte(sel); await A.touch('touchStart', [{ ...p, id: 7 }]); await sleep(60); await A.touch('touchEnd', []); await sleep(150); };
    const taste = async (code, key, vk) => { for (const type of ['keyDown', 'keyUp']) await A.rufe('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk }); await sleep(120); };
    const zeilen = () => A.ev(`[...document.querySelectorAll('#aufgaben .aufg')].map(z => ({ ok: z.classList.contains('ok'), sym: z.querySelector('.sym').textContent, text: z.querySelector('.text').textContent, zahl: z.querySelector('.zahl').textContent, bel: z.querySelector('.bel').textContent, weg: z.querySelector('.weg').hidden ? null : z.querySelector('.weg .m').textContent, pfeil: z.querySelector('.pfeil').style.transform, balken: z.querySelector('.balken i').style.width }))`);
    assert.ok(await A.warteBis(bereit, 90000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), sys = raum.aufgaben; l.schutzT = 1e6;
    // feste Aufgaben für die Bilder: Zombies, markiertes Haus, Benzin zur Kirche
    const setze = () => { sys.rnd = () => 0; sys.liste = []; sys.pausen = []; const a = ['zombies', 'haus', 'bringen'].map(k => sys.ziehen(k)); sys.rnd = Math.random; sys.pausen = [1e6]; return a; };
    let [az, ah, ab] = setze(); raum.zombies.besiegt = (raum.zombies.besiegt ?? 0) + 5;

    // ---------- PC ----------
    assert.ok(await A.warteBis(`document.querySelectorAll('#aufgaben .aufg').length === 3 && document.querySelector('#aufgaben .zahl').textContent === '5/12'`, 10000), 'drei Aufgaben im HUD: ' + JSON.stringify(await zeilen()));
    let z = await zeilen();
    assert.deepEqual(z.map(x => x.text), ['Erledigt 12 Zombies', ah.text, 'Bringt 2 Benzinkanister zur Waffenkiste in der Kirche']); assert.equal(z[0].sym, '🧟'); assert.equal(z[0].balken, '42%');
    assert.equal(z[0].weg, null, 'Zombies: kein Ort'); assert.match(z[1].weg, /^\d+ m$/, 'Haus: Entfernung'); assert.match(z[2].weg, /^(hier|\d+ m)$/);
    const kasten = await rect('#aufgaben'), hilfe = await rect('#hilfe');
    assert.ok(kasten[0] >= 0 && kasten[2] <= 1280 && kasten[3] <= 720, 'Aufgaben liegen im Bild: ' + kasten); assert.ok(!schneidet(kasten, hilfe), 'überdecken die Tastenhilfe nicht');
    assert.ok(!schneidet(kasten, [1280 * 0.3, 720 * 0.25, 1280 * 0.7, 720 * 0.8]), 'Bildmitte bleibt frei'); assert.equal(await A.ev(`getComputedStyle(document.getElementById('aufgaben')).pointerEvents`), 'none');
    assert.equal(await A.ev('__z3d.aufgabenUi.saeulen.filter(m => m.visible).length'), 2, 'Lichtsäulen an Haus und Kirche');
    // Pfeil: Blick genau zum Haus = Pfeil nach oben; eine Vierteldrehung weiter zeigt er zur Seite
    const dx = ah.ort.x - l.x, dz = ah.ort.z - l.z, yaw = Math.atan2(-dx, -dz), grad = t => Number(/rotate\((-?\d+)deg\)/.exec(t)?.[1]);
    await A.ev(`__z3d.steuerung.yaw = ${yaw}`); await sleep(700); assert.ok(Math.abs(grad((await zeilen())[1].pfeil)) <= 3, 'Pfeil geradeaus: ' + (await zeilen())[1].pfeil);
    await A.ev(`__z3d.steuerung.yaw = ${yaw + Math.PI / 2}`); await sleep(700); assert.ok(Math.abs(grad((await zeilen())[1].pfeil) - 90) <= 3, 'nach links gedreht: Ziel rechts (90°): ' + (await zeilen())[1].pfeil);
    await A.ev(`__z3d.steuerung.yaw = ${yaw + 0.5}; __z3d.steuerung.pitch = 0.1`);
    await shot('aufgaben_pc');
    if (BILDER) {   // Lichtsäule am markierten Haus aus 35 m Entfernung
      const alt = { x: l.x, z: l.z };
      for (let i = 0; i < 16; i++) { const w = i * Math.PI / 8, x = ah.ort.x + Math.sin(w) * 35, zz = ah.ort.z + Math.cos(w) * 35; if (!raum.welt.kollision.blockiert(x, zz, 2)) { l.x = x; l.z = zz; break; } }
      await bis(async () => Math.hypot((await A.ev('__z3d.netz.vor.x')) - l.x, (await A.ev('__z3d.netz.vor.z')) - l.z) < 0.2, 8000);
      await A.ev(`__z3d.steuerung.yaw = ${Math.atan2(-(ah.ort.x - l.x), -(ah.ort.z - l.z))}; __z3d.steuerung.pitch = -0.05`); await sleep(800); await shot('aufgaben_saeule_pc');
      l.x = alt.x; l.z = alt.z; await bis(async () => Math.hypot((await A.ev('__z3d.netz.vor.x')) - l.x, (await A.ev('__z3d.netz.vor.z')) - l.z) < 0.2, 8000);
    }
    // erledigen: Zeile wird grün, nennt die Belohnung, Meldung in der Bildmitte oben
    raum.zombies.besiegt += 7;
    assert.ok(await A.warteBis(`document.querySelector('#aufgaben .aufg.ok .bel')?.textContent.startsWith('Belohnung: ')`, 8000), 'erledigt mit Belohnung: ' + JSON.stringify(await zeilen()));
    assert.match(await A.ev(`document.getElementById('meldung').textContent`), /Aufgabe erledigt: Erledigt 12 Zombies – Belohnung für alle: /);
    await shot('aufgaben_erledigt_pc');

    // Quiz: frische Mülltonne durchsuchen → Frage; Tasten 1/2/3 antworten, die Waffe bleibt
    const tonnen = () => [...raum.behaelter.liste.values()].filter(b => b.art === 'tonne' && b.inhalt === null && !b.quiz);
    const frage = async () => {
      const b = tonnen()[0]; l.x = b.x + Math.sin(b.b) * 0.3; l.z = b.z + Math.cos(b.b) * 0.3; l.ebene = 0; l.aktion = null;
      assert.ok(await bis(async () => Math.hypot((await A.ev('__z3d.netz.vor.x')) - l.x, (await A.ev('__z3d.netz.vor.z')) - l.z) < 0.2, 8000), 'Client steht an der Tonne');
      await A.ev(`__z3d.netz.senden2('oeffne', '${b.id}')`);
      assert.ok(await A.warteBis('__z3d.quizUi.offen && __z3d.quizUi.phase === "frage"', 8000), 'Quizfenster offen');
      return { b, o: raum.quiz.offen.get(id) };
    };
    const waffeVorher = await A.ev('__z3d.wk.inv.a');
    let { b: t1, o } = await frage();
    assert.equal(await A.ev(`document.querySelectorAll('#quiz .antwort').length`), 3); assert.match(await A.ev(`document.getElementById('quiz-titel').textContent`), /^Quizfrage · .+/);
    assert.match(await A.ev(`document.getElementById('quiz-hinweis').textContent`), /2 zusätzliche Funde/); assert.ok((await A.ev(`document.getElementById('quiz-frage').textContent`)).length > 8);
    assert.equal(await A.ev('document.pointerLockElement === null'), true, 'Maus frei für die Antwort'); assert.equal(await A.ev(`document.getElementById('fund').hidden`), true, 'noch kein Fundfenster');
    const ar = await rect('#quiz .antwort'); assert.ok(ar[3] - ar[1] >= 60, 'große Antwortknöpfe: ' + (ar[3] - ar[1]) + ' px');
    await shot('quiz_pc');
    await taste('KeyW', 'w', 87); assert.equal(await A.ev('__z3d.quizUi.offen'), true);
    await taste('Digit' + (o.richtigIndex + 1), String(o.richtigIndex + 1), 49 + o.richtigIndex);
    assert.ok(await A.warteBis('__z3d.quizUi.phase === "ergebnis"', 5000), 'Ergebnis da');
    assert.equal(await A.ev(`[...document.querySelectorAll('#quiz .antwort')].findIndex(b => b.classList.contains('richtig'))`), o.richtigIndex);
    assert.match(await A.ev(`document.getElementById('quiz-ergebnis').textContent`), /^Richtig! Im Behälter liegt mehr\. Im Wiki nachlesen$/);
    assert.match(await A.ev(`document.querySelector('#quiz-ergebnis a').href`), /^https:\/\/wiki\.example\.org\/doku\.php\?id=/); assert.equal(await A.ev(`document.querySelector('#quiz-ergebnis a').target`), '_blank');
    assert.equal(await A.ev('__z3d.wk.inv.a'), waffeVorher, 'die Zifferntaste hat die Waffe nicht gewechselt');
    await shot('quiz_richtig_pc');
    await klick('#quiz-weiter');
    assert.equal(await A.ev('__z3d.quizUi.offen'), false); assert.ok(await A.warteBis('__z3d.ui.fundOffen', 3000), 'danach das Fundfenster');
    assert.ok(t1.inhalt.reduce((s, e) => s + e.n, 0) >= 2, 'Zusatzfunde in der Tonne: ' + JSON.stringify(t1.inhalt));
    assert.ok((await A.ev(`document.querySelectorAll('#fund .fundzeile').length`)) >= 1);
    await shot('quiz_fund_pc');
    await klick('#fund-zu');
    // falsch per Mausklick; Esc schließt das Ergebnis, ohne das Menü zu öffnen
    ({ o } = await frage());
    await klick(`#quiz .antwort:nth-child(${(o.richtigIndex + 1) % 3 + 1})`);
    assert.ok(await A.warteBis('__z3d.quizUi.phase === "ergebnis"', 5000)); assert.match(await A.ev(`document.getElementById('quiz-ergebnis').textContent`), /^Leider falsch\. Richtig ist: /);
    assert.equal(await A.ev(`document.querySelectorAll('#quiz .antwort.falsch').length`), 1); assert.equal(await A.ev(`document.querySelectorAll('#quiz .antwort.richtig').length`), 1);
    await shot('quiz_falsch_pc');
    await taste('Escape', 'Escape', 27);
    assert.equal(await A.ev('__z3d.quizUi.offen'), false, 'Esc schließt'); assert.equal(await A.ev('__z3d.hud.menueOffen()'), false, 'kein Menü');
    await A.ev(`__z3d.ui.fundSchliessen()`);
    // Esc bei offener Frage = nicht antworten: normaler Fund
    ({ b: t1 } = await frage());
    await taste('Escape', 'Escape', 27);
    assert.equal(await A.ev('__z3d.quizUi.offen'), false); assert.ok(await bis(() => t1.inhalt !== null && !raum.quiz.offen.has(id), 3000), 'Behälter normal gefüllt'); assert.equal(await A.ev('__z3d.hud.menueOffen()'), false);
    await A.ev(`__z3d.ui.fundSchliessen()`);

    // ---------- Tablet 1180 × 820 ----------
    await A.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: true }); await A.touchAn();
    await A.rufe('Page.reload'); await sleep(500);
    assert.ok(await A.warteBis(bereit, 90000), 'Spiel läuft nach dem Neuladen'); assert.equal(await A.ev('__z3d.touch.an'), true);
    const id2 = await A.ev('__z3d.netz.id'), raum2 = [...SpielRaum.alle].find(r => r.lauf.has(id2)), l2 = raum2.lauf.get(id2), sys2 = raum2.aufgaben; l2.schutzT = 1e6;
    sys2.rnd = () => 0; sys2.liste = []; sys2.pausen = []; for (const k of ['suchen', 'fahrzeug', 'erkunden']) sys2.ziehen(k); sys2.rnd = Math.random; sys2.pausen = [1e6];
    assert.ok(await A.warteBis(`document.querySelectorAll('#aufgaben .aufg').length === 3 && document.querySelector('#aufgaben .text').textContent.startsWith('Durchsucht 3 Koff')`, 10000), 'Aufgaben am Tablet: ' + JSON.stringify(await zeilen()));
    await sleep(500);
    const k2 = await rect('#aufgaben'), knoepfe = await A.ev(`[...document.querySelectorAll('#touch button, #leiste button')].filter(e => e.offsetParent !== null).map(e => { const b = e.getBoundingClientRect(); return [e.id, b.left, b.top, b.right, b.bottom]; })`);
    assert.ok(k2[0] >= 0 && k2[2] <= B && k2[3] <= H, 'im Bild: ' + k2); assert.ok(knoepfe.length >= 10);
    for (const [n, ...r] of knoepfe) assert.ok(!schneidet(k2, r), `Aufgaben überdecken ${n} nicht: ${k2} / ${r}`);
    assert.ok(!schneidet(k2, [B * 0.25, H * 0.2, B * 0.72, H * 0.78]), 'Bildmitte frei: ' + k2); assert.ok(!schneidet(k2, await rect('#lp')));
    await A.ev(`__z3d.steuerung.pitch = 0.1`);
    await shot('aufgaben_tablet');
    // Quiz mit dem Finger
    const frage2 = async () => {
      const b = [...raum2.behaelter.liste.values()].filter(x => x.art === 'tonne' && x.inhalt === null && !x.quiz)[0]; l2.x = b.x + Math.sin(b.b) * 0.3; l2.z = b.z + Math.cos(b.b) * 0.3; l2.ebene = 0; l2.aktion = null;
      assert.ok(await bis(async () => Math.hypot((await A.ev('__z3d.netz.vor.x')) - l2.x, (await A.ev('__z3d.netz.vor.z')) - l2.z) < 0.2, 8000));
      await tipp('#t-e');   // E-Knopf: durchsuchen
      assert.ok(await A.warteBis('__z3d.quizUi.offen && __z3d.quizUi.phase === "frage"', 8000), 'Quizfenster nach dem E-Knopf');
      return { b, o: raum2.quiz.offen.get(id2) };
    };
    let { b: t2, o: o2 } = await frage2();
    const knopf = await A.ev(`[...document.querySelectorAll('#quiz .antwort')].map(e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; })`);
    for (const r of knopf) { assert.ok(r[3] - r[1] >= 64 && r[2] - r[0] >= 400, 'Antwortknopf groß genug für Finger: ' + r); assert.ok(r[0] >= 0 && r[2] <= B && r[1] >= 0 && r[3] <= H); }
    for (let i = 1; i < knopf.length; i++) assert.ok(knopf[i][1] - knopf[i - 1][3] >= 8, 'Abstand zwischen den Knöpfen');
    const zuR = await rect('#quiz-zu'); assert.ok(zuR[2] - zuR[0] >= 44 && zuR[3] - zuR[1] >= 44, '✕ mindestens 44 px');
    assert.equal(await A.ev(`(() => { const r = document.querySelector('#quiz .antwort').getBoundingClientRect(); return document.elementFromPoint(r.left + 30, r.top + 30)?.closest('.antwort') !== null; })()`), true, 'nichts liegt über den Antworten');
    await shot('quiz_tablet');
    await tipp(`#quiz .antwort:nth-child(${o2.richtigIndex + 1})`);
    assert.ok(await A.warteBis('__z3d.quizUi.phase === "ergebnis"', 5000), 'Antwort per Finger'); assert.match(await A.ev(`document.getElementById('quiz-ergebnis').textContent`), /^Richtig!/);
    const w = await rect('#quiz-weiter'); assert.ok(w[3] - w[1] >= 56, '„Weiter“ groß');
    await shot('quiz_richtig_tablet');
    await tipp('#quiz-weiter');
    assert.equal(await A.ev('__z3d.quizUi.offen'), false); assert.ok(await A.warteBis('__z3d.ui.fundOffen', 3000)); assert.ok(t2.inhalt.reduce((s, e) => s + e.n, 0) >= 2);
    await tipp('#fund-zu');
    ({ o: o2 } = await frage2()); await tipp('#quiz-zu');
    assert.equal(await A.ev('__z3d.quizUi.offen'), false, '✕ = nicht antworten'); assert.ok(await bis(() => !raum2.quiz.offen.has(id2), 3000));
    assert.deepEqual(A.fehler.filter(f => !/favicon|ERR_|404/.test(f)), [], 'keine Fehler in der Konsole');

    // ---------- Verwaltung ----------
    const V = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/verwaltung.html`, { breite: 1280, hoehe: 1500 });
    assert.ok(await V.warteBis(`!!document.getElementById('lv-quizBonus') && !!document.getElementById('g-quiz-wikiAdresse')`, 20000), 'Felder für Aufgaben und Quiz ' + JSON.stringify(V.fehler.slice(0, 3)));
    assert.deepEqual(await V.ev(`[...document.querySelectorAll('#level-felder h3')].map(h => h.textContent)`), ['Aufgaben', 'Quiz', 'Fahrzeuge', 'Menschen und Verkehr', 'Ansteckung', 'Spielablauf', 'Tagruhe', 'Bundeswehr']);
    assert.deepEqual(await V.ev(`['aufgaben', 'aufgabenBelohnung', 'aufgabenUmfang', 'aufgabenPause', 'quizChance', 'quizBonus'].map(k => Number(document.getElementById('lv-' + k).value))`), [3, 100, 100, 0, 100, 2]);
    assert.match(await V.ev(`document.getElementById('quiz-text').textContent`), /^\d+ Fragen aus der mitgelieferten Liste|^\d+ Fragen von der Wiki-Seite/);
    if (BILDER) { await sleep(300); await V.shot(path.join(BILDER, 'verwaltung_level.png')); }
    await V.ev(`(() => { const e = document.getElementById('lv-aufgaben'); e.value = '2'; e.dispatchEvent(new Event('change')); })()`);
    assert.ok(await bis(() => server.einstellungen.werte.zombies.level[L].aufgaben === 2 && SpielRaum.einstellungen.aufgabenAnzahl === 2, 5000), 'Anzahl gespeichert und sofort wirksam');
    await V.ev(`(() => { const e = document.getElementById('g-quiz-wikiAdresse'); e.value = 'https://wiki.beispiel.de'; e.dispatchEvent(new Event('change')); })()`);
    assert.ok(await bis(() => SpielRaum.einstellungen.wikiAdresse === 'https://wiki.beispiel.de', 5000), 'Wiki-Adresse gespeichert');
    await V.ev(`document.querySelector('nav button[data-seite="allgemein"]').click()`);
    if (BILDER) { await V.ev(`document.querySelector('#g-quiz-wikiAdresse').scrollIntoView({ block: 'center' })`); await sleep(300); await V.shot(path.join(BILDER, 'verwaltung_quiz.png')); }
    await V.ev(`document.querySelector('nav button[data-seite="spiel"]').click()`);
    assert.ok(await V.warteBis(`document.querySelectorAll('#spiel-aufgaben li').length >= 1`, 8000), 'laufende Aufgaben in der Verwaltung');
    assert.deepEqual(V.fehler, [], 'Verwaltung ohne Fehler');
    void az; void ab;
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
