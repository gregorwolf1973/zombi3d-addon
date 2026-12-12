// Touch-Feuer im echten Chrome (Handy hoch 390 × 844, quer 844 × 390, Tablet 1180 × 820): Feuerknopf unten rechts (feuert, zieht den Blick), zweiter Feuerknopf links,
// verschiebbare Knöpfe (langes Drücken, je hoch/quer gespeichert, Zurücksetzen, Anordnen-Modus ohne Feuer), Auto-Feuer und Zielhilfe mit einem Zombie. Bilder mit BILDER=<Ordner>.
import { test } from 'node:test';
import { BLICK_FAKTOR, BESCHL_MAX } from '../client/touch.mjs';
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
const GROESSEN = [['handy_hoch', 390, 844], ['handy_quer', 844, 390], ['tablet', 1180, 820]];

test('Touch-Feuer, verschiebbare Knöpfe, Auto-Feuer, Zielhilfe (Handy hoch/quer, Tablet)', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1180,820' });
  let halt;
  try {
    const url = `http://127.0.0.1:${port}/?auto&name=Handy&touch=1`, bereit = 'window.__z3d?.wk && !!__z3d.netz.id && !!__z3d.sprache';
    const A = await tabOeffnen(chrome.port, url, { breite: 390, hoehe: 844 });
    const groesse = async (b, h) => { await A.rufe('Emulation.setDeviceMetricsOverride', { width: b, height: h, deviceScaleFactor: 1, mobile: true }); await sleep(400); };
    await A.touchAn(); await groesse(390, 844); await A.rufe('Page.reload'); await sleep(500);
    assert.ok(await A.warteBis(bereit, 90000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    assert.equal(await A.ev('__z3d.touch.an'), true);
    const o = offenerPlatz(14); let raum, l;
    const spielerSuchen = async () => {   // nach dem Neuladen ist es ein neuer Spieler auf dem Server
      const id = await A.ev('__z3d.netz.id'); raum = [...SpielRaum.alle].find(r => r.lauf.has(id)); l = raum.lauf.get(id);
      raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.x = o.x; l.z = o.z; l.schutzT = 99999; await sleep(600);
    };
    await spielerSuchen();
    const rect = sel => A.ev(`(() => { const b = document.querySelector('${sel}').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; })()`);
    const mitte = async sel => { const r = await rect(sel); return { x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2 }; };
    const schneidet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    const tipp = async (sel, halten = 60) => { const p = await mitte(sel); await A.touch('touchStart', [{ ...p, id: 7 }]); await sleep(halten); await A.touch('touchEnd', []); await sleep(150); };

    // 1. Anordnung in allen drei Größen: Feuer unten rechts, Feuer 2 links über dem Stick, nichts überlappt, Zielfläche rechts unten frei
    for (const [name, B, H] of GROESSEN) {
      await groesse(B, H); await sleep(300);
      const alle = await A.ev(`[...document.querySelectorAll('#touch button, #leiste button')].filter(e => e.offsetWidth > 0 && e.id !== 't-fertig').map(e => { const b = e.getBoundingClientRect(); return [e.id, b.left, b.top, b.right, b.bottom]; })`);
      const feuer = alle.find(k => k[0] === 't-feuer').slice(1), feuer2 = alle.find(k => k[0] === 't-feuer2').slice(1), stick = await rect('#t-stick'), waffen = await rect('#waffenhud'), lp = await rect('#lp');
      assert.ok((feuer[0] + feuer[2]) / 2 > B * 0.78 && (feuer[1] + feuer[3]) / 2 > H * 0.55, `${name}: Feuer unten rechts ${feuer}`);
      assert.ok(feuer[2] <= B && feuer[3] <= H && feuer[2] - feuer[0] >= 60, `${name}: Feuer im Bild und groß genug`);
      assert.ok((feuer2[0] + feuer2[2]) / 2 < B * 0.3 && feuer2[3] <= stick[1] + 1, `${name}: Feuer 2 links über dem Stick ${feuer2} / ${stick}`);
      for (const [n, ...r] of alle) {
        assert.ok(r[0] >= 0 && r[1] >= 0 && r[2] <= B && r[3] <= H, `${name}: ${n} im Bild ${r}`);
        for (const [m, ...s] of alle) if (m !== n) assert.ok(!schneidet(r, s), `${name}: ${n} und ${m} überlappen nicht (${r} / ${s})`);
        if (n.startsWith('t-feuer')) { assert.ok(!schneidet(r, stick) && !schneidet(r, waffen) && !schneidet(r, lp), `${name}: ${n} frei von Stick, Waffenleiste, Lebensbalken`); }
      }
      // rechts unten neben dem Feuerknopf bleibt Zielfläche: der Knopf ist kein Streifen, sondern ein Kreis in der Ecke
      assert.ok(feuer[0] > B * 0.6, `${name}: Feuerknopf nimmt höchstens die rechte Ecke ein`);
      if (BILDER) await A.shot(path.join(BILDER, `feuer_${name}.png`));
    }
    await groesse(1180, 820);

    // 2. Feuerknopf: feuert, ziehen dreht den Blick wie normales Wischen, Zittern nicht
    // 0.99.78 gezählt wird nur, was drehen() am Blick ändert – der Rückstoß beim Feuern verzieht den Blick selbst (client/waffenklient.mjs)
    await A.ev(`(() => { const st = __z3d.steuerung, d0 = st.drehen.bind(st); st._dreh = 0; st.drehen = (...a) => { const y = st.yaw; const r = d0(...a); st._dreh += st.yaw - y; return r; }; })()`);
    const f = await mitte('#t-feuer'), yaw0 = 0, mag0 = await A.ev('__z3d.wk.magazin');
    await A.touch('touchStart', [{ ...f, id: 4 }]); assert.ok(await A.warteBis('__z3d.steuerung.feuer === true', 2000)); assert.ok(await A.warteBis(`__z3d.wk.magazin < ${mag0}`, 4000), 'Feuerknopf schießt');
    await A.touch('touchMove', [{ x: f.x - 2, y: f.y + 1, id: 4 }]); await sleep(100);
    assert.equal(await A.ev('__z3d.steuerung._dreh'), yaw0, 'Zittern von 2 px dreht den Blick nicht');
    await A.touch('touchMove', [{ x: f.x - 40, y: f.y, id: 4 }]); await sleep(100);
    const dy = (await A.ev('__z3d.steuerung._dreh')) - yaw0, m = await A.ev('__z3d.steuerung.mausFaktor');
    assert.ok(dy > 40 * BLICK_FAKTOR * m - 0.02 && dy < 40 * BLICK_FAKTOR * BESCHL_MAX * m + 0.02, `Ziehen auf dem Feuerknopf = Wischen (Faktor ${m}): ${dy}`); assert.equal(await A.ev('__z3d.steuerung.feuer'), true, 'Feuer bleibt beim Ziehen');
    await A.touch('touchEnd', []); await sleep(150); assert.equal(await A.ev('__z3d.steuerung.feuer'), false);

    // 3. Zweiter Feuerknopf links (Vorgabe an) – ein/aus im Menü
    assert.equal(await A.ev(`getComputedStyle(document.getElementById('t-feuer2')).display`), 'block'); assert.equal(await A.ev(`document.getElementById('menu-touchfeuer2').checked`), true);
    await sleep(500); const nr = l.w.schussNr, f2 = await mitte('#t-feuer2');
    await A.touch('touchStart', [{ ...f2, id: 5 }]); assert.ok(await A.warteBis('__z3d.steuerung.feuer === true', 2000)); assert.ok(await bis(() => l.w.schussNr > nr, 3000), 'zweiter Feuerknopf schießt');
    await A.touch('touchEnd', []); await sleep(150); assert.equal(await A.ev('__z3d.steuerung.feuer'), false);
    await A.ev(`(() => { const c = document.getElementById('menu-touchfeuer2'); c.checked = false; c.onchange(); })()`);
    assert.equal(await A.ev(`getComputedStyle(document.getElementById('t-feuer2')).display`), 'none', 'abgeschaltet: Feuer 2 weg');
    assert.equal(await A.ev(`JSON.parse(localStorage.getItem('zombi3d.einstellungen')).touchFeuerLinks`), false);
    await A.ev(`(() => { const c = document.getElementById('menu-touchfeuer2'); c.checked = true; c.onchange(); })()`);

    // 4. Knöpfe verschieben: 0.99.78 langes Drücken löst nur aus (sofort beim Aufsetzen), verschoben wird im Anordnen-Modus: Rahmen, ziehen, loslassen; gespeichert je Ausrichtung
    await groesse(390, 844); const lampe0 = await mitte('#t-lampe'), r0 = await rect('#t-lampe'); l.inv.hinzu('taschenlampe', 1); l.lampe = false;
    await A.touch('touchStart', [{ ...lampe0, id: 9 }]); assert.ok(await bis(() => l.lampe === true, 3000), 'Lampe schon beim Aufsetzen'); await sleep(800);
    assert.equal(await A.ev(`document.getElementById('t-lampe').classList.contains('schiebt')`), false, 'langes Drücken verschiebt nicht mehr');
    await A.touch('touchEnd', []); await sleep(200); await tipp('#t-lampe'); assert.ok(await bis(() => l.lampe === false, 3000)); await sleep(300);
    await A.ev(`__z3d.touch.anordnen(true)`); await A.touch('touchStart', [{ ...lampe0, id: 9 }]); await sleep(150);
    assert.equal(await A.ev(`document.getElementById('t-lampe').classList.contains('schiebt')`), true, 'Anordnen-Modus: Verschiebemodus (Rahmen)');
    if (BILDER) await A.shot(path.join(BILDER, 'feuer_verschieben.png'));
    await A.touch('touchMove', [{ x: lampe0.x - 60, y: lampe0.y + 400, id: 9 }]); await sleep(100); await A.touch('touchEnd', []); await sleep(300); await A.ev(`__z3d.touch.anordnen(false)`);
    const r1 = await rect('#t-lampe'); assert.ok(Math.abs(r1[0] - (r0[0] - 60)) < 2 && Math.abs(r1[1] - (r0[1] + 400)) < 2, `Lampe verschoben: ${r0} → ${r1}`);
    assert.equal(await A.ev(`document.getElementById('t-lampe').classList.contains('schiebt')`), false); assert.equal(l.lampe, false, 'beim Verschieben keine Lampen-Aktion'); assert.equal(await A.ev('__z3d.touch.schiebt'), null);
    const sp = await A.ev(`JSON.parse(localStorage.getItem('zombi3d.touchlage'))`); assert.ok(sp.hoch['t-lampe'] && !sp.quer['t-lampe'], 'nur für „hoch“ gemerkt: ' + JSON.stringify(sp));
    await tipp('#t-lampe'); assert.ok(await bis(() => l.lampe === true, 3000), 'kurzes Antippen löst die Lampe weiterhin aus'); await tipp('#t-lampe'); await sleep(300);
    await A.rufe('Page.reload'); await sleep(500); assert.ok(await A.warteBis(bereit, 90000)); await spielerSuchen();
    const r2 = await rect('#t-lampe'); assert.ok(Math.abs(r2[0] - r1[0]) < 2 && Math.abs(r2[1] - r1[1]) < 2, `nach Neuladen an derselben Stelle: ${r1} → ${r2}`);
    await groesse(844, 390); const rq = await rect('#t-lampe'); assert.ok(rq[0] > 844 * 0.4 && rq[1] < 120, `quer: Lampe wieder an der Grundstelle ${rq}`);
    await groesse(390, 844); const r3 = await rect('#t-lampe'); assert.ok(Math.abs(r3[0] - r1[0]) < 2 && Math.abs(r3[1] - r1[1]) < 2, 'wieder hoch: verschobene Stelle');
    // an den Rand ziehen: bleibt im Bild
    await A.ev(`__z3d.touch.anordnen(true)`); await A.touch('touchStart', [{ x: r3[0] + 20, y: r3[1] + 20, id: 9 }]); await sleep(150); await A.touch('touchMove', [{ x: -300, y: 3000, id: 9 }]); await sleep(100); await A.touch('touchEnd', []); await sleep(300); await A.ev(`__z3d.touch.anordnen(false)`);
    const r4 = await rect('#t-lampe'); assert.ok(r4[0] >= 0 && r4[3] <= 844, `am Rand begrenzt: ${r4}`);
    // Zurücksetzen (Menü-Knopf)
    await A.ev(`document.getElementById('menu-touchreset').onclick()`); await sleep(200);
    const r5 = await rect('#t-lampe'); assert.ok(Math.abs(r5[0] - r0[0]) < 2 && Math.abs(r5[1] - r0[1]) < 2, `zurückgesetzt: ${r5} statt ${r0}`);
    assert.deepEqual(await A.ev(`JSON.parse(localStorage.getItem('zombi3d.touchlage') ?? '{"hoch":{},"quer":{}}')`), { hoch: {}, quer: {} });

    // 5. Anordnen-Modus: alle Knöpfe (auch Feuer) ziehbar, es wird nicht gefeuert; „Fertig“ beendet
    await groesse(1180, 820); await sleep(300);
    await A.ev(`document.getElementById('menu-touchanordnen').onclick()`); await sleep(200);
    assert.equal(await A.ev(`document.body.classList.contains('anordnen') && !document.getElementById('t-fertig').hidden`), true);
    if (BILDER) await A.shot(path.join(BILDER, 'feuer_anordnen.png'));
    const nr2 = l.w.schussNr, fa = await mitte('#t-feuer'), fr0 = await rect('#t-feuer');
    await A.touch('touchStart', [{ ...fa, id: 4 }]); await sleep(300); assert.equal(await A.ev('__z3d.steuerung.feuer'), false, 'Anordnen: kein Feuer');
    await A.touch('touchMove', [{ x: fa.x - 120, y: fa.y - 80, id: 4 }]); await sleep(100); await A.touch('touchEnd', []); await sleep(300);
    const fr1 = await rect('#t-feuer'); assert.ok(Math.abs(fr1[0] - (fr0[0] - 120)) < 2 && Math.abs(fr1[1] - (fr0[1] - 80)) < 2, `Feuerknopf verschoben: ${fr0} → ${fr1}`); assert.equal(l.w.schussNr, nr2, 'kein Schuss im Anordnen-Modus');
    await tipp('#t-fertig'); assert.equal(await A.ev(`document.body.classList.contains('anordnen')`), false, 'Fertig beendet den Modus');
    const f3 = await mitte('#t-feuer'); await A.touch('touchStart', [{ ...f3, id: 4 }]); assert.ok(await A.warteBis('__z3d.steuerung.feuer === true', 2000), 'verschobener Feuerknopf feuert wieder'); await A.touch('touchEnd', []); await sleep(200);
    if (BILDER) await A.shot(path.join(BILDER, 'feuer_verschoben.png'));
    await A.ev(`document.getElementById('menu-touchreset').onclick()`); await sleep(200);

    // 6. Auto-Feuer und Zielhilfe mit einem Zombie (Ego-Blick: Fadenkreuz auf Augenhöhe, Zombie 8 m nördlich)
    await A.ev(`__z3d.steuerung.egoModus = true; __z3d.steuerung.yaw = 0; __z3d.steuerung.pitch = 0.05; __z3d.steuerung.zielen = false;`);
    const z = raum.zombies.spawn(o.x, o.z - 8, 0); z.tempo = 0; z.steht = true; z.wechsel = 999; z.lp = 1e6; halt = setInterval(() => { z.x = o.x; z.z = o.z - 8; }, 30); await sleep(1200);   // der Zombie bleibt stehen
    await A.ev(`(() => { for (const [id, k] of [['menu-touchhilfe', 'touchZielhilfe']]) { const e = document.getElementById(id); e.value = 'aus'; e.onchange(); } })()`);
    const nr3 = l.w.schussNr; await sleep(1200); assert.equal(l.w.schussNr, nr3, 'Auto-Feuer ist in der Vorgabe aus');
    assert.equal(await A.ev('__z3d.steuerung.hilfeBremse'), 1, 'Zielhilfe aus: keine Bremse');
    await A.ev(`(() => { const c = document.getElementById('menu-touchauto'); c.checked = true; c.onchange(); })()`);
    const lp0 = z.lp; assert.ok(await bis(() => l.w.schussNr > nr3 + 1, 5000), 'Auto-Feuer: Zombie im Fadenkreuz → die Waffe schießt von selbst'); assert.ok(z.lp < lp0, 'und trifft');
    if (BILDER) await A.shot(path.join(BILDER, 'feuer_auto.png'));
    await A.ev(`__z3d.steuerung.yaw = 0.6`); const nr4 = l.w.schussNr; await sleep(900); assert.ok(l.w.schussNr <= nr4 + 1, 'Fadenkreuz neben dem Zombie: kein Auto-Feuer (höchstens der Rest des Takts)');
    await A.ev(`(() => { const c = document.getElementById('menu-touchauto'); c.checked = false; c.onchange(); })()`);
    // Zielhilfe stark: leicht daneben, Finger „aktiv“ → Blick wird sanft zur Körpermitte gezogen, Wischen ist gebremst
    await A.ev(`(() => { const e = document.getElementById('menu-touchhilfe'); e.value = 'stark'; e.onchange(); __z3d.steuerung.yaw = 0.05; __z3d.steuerung.pitch = 0.0; window.__aktiv = setInterval(() => { __z3d.steuerung.drehT = performance.now(); }, 40); })()`);
    assert.ok(await A.warteBis('Math.abs(__z3d.steuerung.yaw) < 0.012', 4000), 'Zug zum Zombie: ' + await A.ev('__z3d.steuerung.yaw'));
    assert.equal(await A.ev('__z3d.steuerung.hilfeBremse'), 0.35, 'Wischen über dem Zombie gebremst (stark)');
    assert.ok(await A.ev('__z3d.steuerung.pitch') > 0, 'Blick zur Körpermitte: nach unten gezogen (Kopf → Rumpf)');
    await A.ev(`clearInterval(window.__aktiv)`); await sleep(500); await A.ev(`__z3d.steuerung.yaw = 0.05`); await sleep(800); assert.ok(Math.abs(await A.ev('__z3d.steuerung.yaw') - 0.05) < 1e-6, 'Finger nicht aktiv: kein Zug');
    assert.deepEqual(A.fehler, [], 'keine Fehler in der Konsole');
  } finally { clearInterval(halt); chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
