// Bedienungs-Umbau (weniger Klicks): Logik von Fundfenster/Inventar, Automatik beim Aufnehmen (Server) und Browserprobe PC + Handy/Tablet
// (Fund: E, E; Zifferntasten; Leeres öffnet nichts; Option „sofort nehmen“; Inventar: Doppelklick, Entf, H; Knöpfe der Touch-Steuerung lassen die untere rechte Zielfläche frei).
// Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { Boden } from '../server/boden.mjs';
import { Inventar } from '../server/inventar.mjs';
import { autoNehmen, AUTO_REICHWEITE } from '../server/autonehmen.mjs';
import { fundEntscheidung, hauptText } from '../client/inventarui.mjs';
import { freierPort, bis } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BILDER = process.env.BILDER; if (BILDER) mkdirSync(BILDER, { recursive: true });

test('Fundfenster: leer = zu, Rest anzeigen, automatisch nehmen nur beim ersten Stand, während des Wartens nichts tun', () => {
  const x = { inhalt: [['verband', 1]], offen: false, auto: false, wartet: false };
  assert.equal(fundEntscheidung({ ...x, inhalt: [] }), 'zu'); assert.equal(fundEntscheidung({ ...x, inhalt: [], wartet: true }), 'zu');
  assert.equal(fundEntscheidung(x), 'zeigen'); assert.equal(fundEntscheidung({ ...x, auto: true }), 'nimmAlles');
  assert.equal(fundEntscheidung({ ...x, auto: true, wartet: true }), 'warten'); assert.equal(fundEntscheidung({ ...x, auto: true, offen: true }), 'zeigen', 'ein offenes Fenster wird nicht noch einmal automatisch geleert');
  assert.equal(fundEntscheidung({ ...x, inhalt: [], kiste: true }), 'zeigen', 'die Waffenkiste öffnet auch ohne Nehmbares'); assert.equal(fundEntscheidung({ ...x, auto: true, kiste: true }), 'zeigen', 'und wird nie automatisch geleert');
  assert.equal(fundEntscheidung({ ...x, inhalt: [], kiste: true, offen: true }), 'zu', 'alles genommen: Fenster zu'); assert.equal(fundEntscheidung({ ...x, kiste: true, offen: true, wartet: true }), 'warten');
  assert.equal(hauptText('heil'), 'Benutzen'); assert.equal(hauptText('licht', true), 'Ausschalten'); assert.equal(hauptText('munition'), '');
});

test('Automatisch aufnehmen: nur Munition/Verbände, nur wenn eingeschaltet, Platz da, nicht Selbstabgelegtes, nicht zu weit', () => {
  const boden = new Boden(() => {}), l = { x: 0, z: 0, ebene: 0, unten: false, fz: null, aktion: null, autoNehmen: true, inv: new Inventar() };
  boden.legeHin({ id: 'mun_gewehr', n: 10 }, 0.5, 0); boden.legeHin({ id: 'verband', n: 2 }, 0, 0.8); boden.legeHin({ id: 'pistole', n: 1, mag: 7 }, 0.2, 0.2);
  boden.legeHin({ id: 'mun_pistole', n: 12 }, AUTO_REICHWEITE + 0.5, 0); boden.legeHin({ id: 'mun_schrot', n: 6 }, 0, -0.5).keinAuto = true;
  const aus = { ...l, autoNehmen: false }; assert.deepEqual(autoNehmen(boden, aus), [], 'aus: nichts'); assert.equal(boden.liste.size, 5);
  const t = autoNehmen(boden, l); assert.equal(t.length, 2); assert.equal(l.inv.zaehle('mun_gewehr'), 10); assert.equal(l.inv.zaehle('verband'), 2);
  assert.equal(boden.liste.size, 3, 'Waffe, weit entfernte Munition und Selbstabgelegtes bleiben liegen');
  assert.deepEqual(autoNehmen(boden, l), [], 'zweiter Durchgang: nichts Neues');
  for (const z of [{ unten: true }, { fz: 0 }, { aktion: { art: 'durchsuchen' } }, { ebene: 1 }]) { boden.legeHin({ id: 'verband', n: 1 }, 0.3, 0); assert.deepEqual(autoNehmen(boden, { ...l, ...z }), [], 'nicht bei ' + JSON.stringify(z)); }
  const voll = { ...l, inv: new Inventar() }; for (let i = 0; i < voll.inv.max; i++) voll.inv.hinzu('medikit', 3); assert.deepEqual(autoNehmen(boden, voll), [], 'Inventar voll: liegen lassen'); assert.ok(boden.liste.size >= 4);
});

test('Bedienung im Browser: PC (Tasten, Klicks) und Handy/Tablet (Anordnung, Antippen)', { skip: !chromeDa, timeout: 280000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const url = `http://127.0.0.1:${port}/?auto&name=Bedienung&sprache=aus`, bereit = 'window.__z3d?.wk && !!__z3d.netz.id && !!__z3d.ui';
    const A = await tabOeffnen(chrome.port, url, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis(bereit, 90000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), kiste = raum.behaelter.liste.get('safe');
    l.schutzT = 1e6;
    const taste = async (code, key = code, vk = 0, mod = 0) => { for (const type of ['keyDown', 'keyUp']) await A.rufe('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: vk, modifiers: mod }); await sleep(150); };
    const E = () => taste('KeyE', 'e', 69), SPACE = () => taste('Space', ' ', 32), DIGIT = n => taste('Digit' + n, String(n), 48 + n), ENTF = () => taste('Delete', 'Delete', 46);
    const mitte = sel => A.ev(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    const maus = async (sel, button = 'left', mod = 0, n = 1) => { const p = await mitte(sel); await A.rufe('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y }); for (let i = 1; i <= n; i++) for (const type of ['mousePressed', 'mouseReleased']) await A.rufe('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button, clickCount: i, modifiers: mod }); await sleep(200); };
    const fundOffen = () => A.ev('__z3d.ui.fundOffen'), zeilen = () => A.ev(`document.querySelectorAll('#fund-liste .fundzeile').length`);
    const nahe = () => { l.x = kiste.x + 1.3; l.z = kiste.z; l.aktion = null; };
    nahe(); await sleep(900);

    // ---- 1. Frische Kiste: E (durchsuchen) → Fund erscheint von selbst → E nimmt alles und schließt = zwei Tastendrücke ----
    kiste.inhalt = null; await E();
    assert.ok(await A.warteBis('__z3d.ui.fundOffen', 8000), 'E durchsucht und zeigt den Fund selbst'); const n0 = kiste.inhalt.length; assert.ok(n0 > 3);
    if (BILDER) await A.shot(path.join(BILDER, 'pc_fund.png'));
    await E();
    assert.ok(await bis(() => kiste.inhalt.every(p => p.id === 'funkgeraet'), 4000), 'zweites E: alles genommen (das zweite Funkgerät bleibt für Mitspieler): ' + JSON.stringify(kiste.inhalt));
    assert.ok(await A.warteBis('!__z3d.ui.fundOffen', 3000), 'Fenster schließt sich selbst, wenn nichts mehr drin ist');
    assert.ok((l.inv.zaehle('gewehr') > 0 || l.w.plaetze.some(p => p?.art === 'gewehr' || p?.id === 'gewehr')) && l.inv.zaehle('verband') > 0, 'Inhalt liegt im Inventar (das Gewehr gleich in der Hand): ' + JSON.stringify([l.w.plaetze, l.inv.plaetze]));

    // ---- 2. Leere Waffenkiste: öffnet trotzdem (hineinlegen), E schließt ----
    nahe(); await sleep(300); await E(); assert.ok(await A.warteBis('__z3d.ui.fundOffen', 3000), 'leere Waffenkiste öffnet'); assert.equal(await A.ev(`document.getElementById('fund-legen').hidden`), false);
    await E(); assert.ok(await A.warteBis('!__z3d.ui.fundOffen', 3000), 'E schließt, wenn nichts zu nehmen ist');

    // ---- 3. Ziffer, Klick, Umschalt-Klick, Leertaste ----
    kiste.inhalt = [{ id: 'mun_pistole', n: 12 }, { id: 'verband', n: 3 }, { id: 'messer', n: 1 }, { id: 'schlaeger', n: 1 }]; nahe(); const v0 = l.inv.zaehle('verband'), m0 = l.inv.zaehle('mun_pistole');
    await E(); assert.ok(await A.warteBis('__z3d.ui.fundOffen', 3000)); assert.equal(await zeilen(), 4);
    await DIGIT(1); assert.ok(await bis(() => l.inv.zaehle('mun_pistole') === m0 + 12, 3000), 'Zifferntaste 1 nimmt den ersten Fund'); assert.equal(await zeilen(), 3);
    await maus('#fund-liste .fundzeile', 'left', 8); assert.ok(await bis(() => l.inv.zaehle('verband') === v0 + 1, 3000), 'Umschalt-Klick: ein Stück'); assert.equal(kiste.inhalt[0].n, 2);
    await maus('#fund-liste .fundzeile', 'right'); assert.ok(await bis(() => l.inv.zaehle('verband') === v0 + 2, 3000), 'Rechtsklick: ein Stück');
    await maus('#fund-liste .fundzeile'); assert.ok(await bis(() => l.inv.zaehle('verband') === v0 + 3, 3000), 'Klick: ganzer Rest');
    assert.equal(await zeilen(), 2); await SPACE(); assert.ok(await A.warteBis('!__z3d.ui.fundOffen', 3000), 'Leertaste: Rest nehmen und schließen'); assert.equal(kiste.inhalt.length, 0);

    // ---- 4. Option „Funde sofort nehmen“: ein Tastendruck (die Waffenkiste bleibt ausgenommen); leerer Behälter: kein Fenster ----
    await A.ev('__z3d.ui.einst.fundAuto = true'); const holz = [...raum.behaelter.liste.values()].find(q => q.art === 'streugut'); holz.inhalt = [{ id: 'verband', n: 1 }, { id: 'taschenlampe', n: 1 }];
    const heran = () => { l.x = holz.x + 0.8; l.z = holz.z; l.aktion = null; }; heran(); await sleep(900);
    const v1 = l.inv.zaehle('verband'), oeffne = () => A.ev(`__z3d.netz.senden2('oeffne', '${holz.id}')`);
    await oeffne(); assert.ok(await bis(() => holz.inhalt.length === 0, 3000), 'sofort genommen'); await sleep(900); assert.equal(await fundOffen(), false, 'und kein Fenster'); assert.equal(l.inv.zaehle('verband'), v1 + 1);
    heran(); await oeffne(); await sleep(500); assert.equal(await fundOffen(), false, 'leerer Behälter öffnet kein Fenster'); assert.match(await A.ev(`document.getElementById("meldung").textContent`), /leer/);
    await A.ev('__z3d.ui.einst.fundAuto = false');

    // ---- 5. Inventar: Klick wählt, Doppelklick benutzt (Heilen schließt das Fenster), Entf legt ab, Rechtsklick legt ab ----
    l.x += 6; l.z += 6; await sleep(700); l.lp = 50; await A.ev('__z3d.steuerung.loesen()');
    await taste('KeyI', 'i', 73); assert.ok(await A.warteBis('__z3d.ui.offen', 2000));
    const idxV = l.inv.plaetze.findIndex(p => p.id === 'verband'); assert.ok(idxV >= 0);
    await maus(`#inv-raster .slot[data-i="${idxV}"]`); assert.equal(await A.ev('__z3d.ui.auswahl'), idxV); assert.equal(l.aktion, null, 'ein Klick wählt nur aus');
    if (BILDER) await A.shot(path.join(BILDER, 'pc_inventar.png'));
    const vor = l.inv.zaehle('verband'); await maus(`#inv-raster .slot[data-i="${idxV}"]`, 'left', 0, 2);
    assert.ok(await bis(() => l.aktion?.art === 'heilen' || l.inv.zaehle('verband') < vor, 3000), 'Doppelklick benutzt den Verband'); assert.ok(await A.warteBis('!__z3d.ui.offen', 2000), 'Heilen schließt das Inventar'); await sleep(2200); assert.ok(l.lp > 80, 'geheilt: ' + l.lp);
    await taste('KeyI', 'i', 73); await DIGIT(1); const b0 = raum.boden.liste.size, eins = l.inv.plaetze[0].n; await ENTF();
    assert.ok(await bis(() => raum.boden.liste.size === b0 + 1, 3000), 'Entf legt ein Stück ab'); assert.equal(l.inv.plaetze[0]?.id === undefined ? 0 : (l.inv.plaetze[0].n), eins > 1 ? eins - 1 : l.inv.plaetze[0]?.n ?? 0);
    await sleep(900); assert.equal(raum.boden.liste.size, b0 + 1, 'Selbstabgelegtes wird nicht gleich wieder aufgenommen (auch Munition nicht)');
    await maus('#inv-raster .slot[data-i="0"]', 'right'); assert.ok(await bis(() => raum.boden.liste.size === b0 + 2, 3000), 'Rechtsklick legt ab'); await taste('KeyI', 'i', 73);

    // ---- 6. H = Verband ohne Fenster ----
    l.lp = 40; l.aktion = null; const vh = l.inv.zaehle('verband'); assert.ok(vh > 0); await taste('KeyH', 'h', 72);
    assert.ok(await bis(() => l.aktion?.art === 'heilen' || l.inv.zaehle('verband') < vh, 3000), 'H benutzt einen Verband'); await sleep(1900);

    // ---- 7. Automatisch aufnehmen im Vorbeigehen ----
    await sleep(500); const g0 = l.inv.zaehle('mun_gewehr'); raum.boden.legeHin({ id: 'mun_gewehr', n: 10 }, l.x + 0.6, l.z, l.ebene ?? 0);
    assert.ok(await bis(() => l.inv.zaehle('mun_gewehr') === g0 + 10, 3000), 'Munition am Boden wird aufgenommen');
    await A.ev('__z3d.ui.einst.autoNehmen = false; __z3d.ui.autoMelden()'); await sleep(400);
    raum.boden.legeHin({ id: 'mun_gewehr', n: 4 }, l.x + 0.6, l.z, l.ebene ?? 0); await sleep(900); assert.equal(l.inv.zaehle('mun_gewehr'), g0 + 10, 'Option aus: bleibt liegen');
    await A.ev('__z3d.ui.einst.autoNehmen = true; __z3d.ui.autoMelden()');

    // ---- 8. Handy hoch, Handy quer, Tablet: Anordnung und Antippen ----
    const schneidet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    for (const [name, B, H] of [['handy_hoch', 390, 844], ['handy_quer', 844, 390], ['tablet', 1180, 820]]) {
      await A.rufe('Emulation.setDeviceMetricsOverride', { width: B, height: H, deviceScaleFactor: 1, mobile: true }); await A.touchAn();
      await A.rufe('Page.navigate', { url: url + '&touch=1' }); await sleep(500);
      assert.ok(await A.warteBis(bereit, 90000), 'Neustart ' + name); const id2 = await A.ev('__z3d.netz.id'), raum2 = [...SpielRaum.alle].find(r => r.lauf.has(id2)), l2 = raum2.lauf.get(id2), k2 = raum2.behaelter.liste.get('safe'); l2.schutzT = 1e6;
      assert.equal(await A.ev('__z3d.touch.an'), true, name + ': Touch an'); await sleep(600);
      const lage = await A.ev(`[...document.querySelectorAll('#touch button, #leiste button')].filter(e => e.offsetParent !== null).map(e => { const b = e.getBoundingClientRect(); return [e.id, b.left, b.top, b.right, b.bottom]; })`);
      const zielflaeche = [B * 0.5, H * 0.7, B, H];
      for (const [n, ...r] of lage) {
        assert.ok(r[0] >= 0 && r[1] >= 0 && r[2] <= B && r[3] <= H, `${name}: ${n} liegt im Bild: ${r}`);
        if (n !== 't-feuer') assert.ok(!schneidet(r, zielflaeche), `${name}: ${n} liegt nicht in der Zielfläche unten rechts: ${r}`);   // nur der Feuerknopf sitzt dort, wo der Daumen liegt (e8)
        for (const [m, ...s] of lage) if (m !== n) assert.ok(!schneidet(r, s), `${name}: ${n} und ${m} überlappen nicht`);
      }
      assert.ok(await A.ev(`(() => { const e = document.elementFromPoint(${B * 0.6}, ${H * 0.85}); return e?.id === 'cv'; })()`), name + ': in der Zielfläche liegt das Spielfeld (Blick ziehen)');
      await A.touch('touchStart', [{ x: B * 0.6, y: H * 0.85, id: 1 }]); const yaw0 = await A.ev('__z3d.steuerung.yaw'); await A.touch('touchMove', [{ x: B * 0.6 - 60, y: H * 0.85, id: 1 }]); await A.touch('touchMove', [{ x: B * 0.6 - 120, y: H * 0.85, id: 1 }]); await A.touch('touchEnd', []);
      assert.ok(Math.abs((await A.ev('__z3d.steuerung.yaw')) - yaw0) > 0.3, name + ': Ziehen in der Zielfläche dreht den Blick');
      // E-Knopf: durchsuchen, Fund erscheint; Zeilen und „Alles nehmen“ groß genug; ein Tipp nimmt alles
      l2.inv.plaetze.length = 0; l2.inv.rucksack = false;   // sonst ist das Inventar aus den Durchgängen davor voll und ein Rest bleibt zu Recht liegen
      l2.x = k2.x + 1.3; l2.z = k2.z; k2.inhalt = [{ id: 'verband', n: 2 }, { id: 'taschenlampe', n: 1 }, { id: 'rucksack', n: 1 }]; await sleep(800);
      const tipp = async sel => { const p = await mitte(sel); await A.touch('touchStart', [{ ...p, id: 7 }]); await sleep(60); await A.touch('touchEnd', []); await sleep(200); };
      await tipp('#t-e'); assert.ok(await A.warteBis('__z3d.ui.fundOffen', 5000), name + ': E-Knopf zeigt den Fund');
      const gr = await A.ev(`(() => { const r = s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }; return { zeile: r('#fund-liste .fundzeile'), alles: r('#fund-alles'), karte: r('#fund .karte') }; })()`);
      assert.ok(gr.zeile[3] - gr.zeile[1] >= 56 && gr.alles[3] - gr.alles[1] >= 50, `${name}: Flächen groß genug: ${gr.zeile} ${gr.alles}`); assert.ok(gr.karte[0] >= 0 && gr.karte[2] <= B && gr.karte[1] >= 0 && gr.karte[3] <= H, `${name}: Fundfenster passt ins Bild: ${gr.karte}`);
      assert.ok(gr.alles[3] <= H && gr.alles[1] >= 0, name + ': „Alles nehmen“ sichtbar');
      if (BILDER) await A.shot(path.join(BILDER, name + '_fund.png'));
      await tipp('#fund-alles'); assert.ok(await A.warteBis('!__z3d.ui.fundOffen', 4000), name + ': ein Tipp auf „Alles nehmen“ nimmt alles und schließt ' + JSON.stringify([k2.inhalt, l2.inv.max, l2.inv.plaetze])); assert.equal(k2.inhalt.length, 0);
      await tipp('#t-inventar'); assert.ok(await A.warteBis('__z3d.ui.offen', 2000)); const ib = await A.ev(`(() => { const b = document.querySelector('#inventar .karte').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; })()`);
      assert.ok(ib[0] >= 0 && ib[2] <= B && ib[1] >= 0 && ib[3] <= H, `${name}: Inventar passt ins Bild: ${ib}`);
      if (BILDER) { await A.ev(`document.querySelector('#inv-raster .slot[data-i="1"]')?.click()`); await sleep(200); await A.shot(path.join(BILDER, name + '_inventar.png')); }
      await tipp('#inv-zu');
      if (BILDER) { await sleep(500); await A.shot(path.join(BILDER, name + '_spiel.png')); }
    }
    assert.deepEqual(A.fehler.filter(f => !/WebGL|GPU|favicon/i.test(f)).slice(0, 3), [], 'keine Konsolenfehler');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
