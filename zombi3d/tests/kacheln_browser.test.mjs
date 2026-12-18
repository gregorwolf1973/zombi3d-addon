// 0.36.0 Weltkacheln im echten Browser: Alles um den Betrachter wird geladen, Fernes samt Speicher freigegeben; nach dem Neuladen stimmen Wandloch, offene Tür,
// gefällter Baum und weggefahrenes Auto noch. Kleine Ladebereiche. Seit 0.37.0 (Karte 1,5 km): Hauspläne laden je Kachel nach (Haus-Nummer statt Index im Netz).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { kachelNr, kachelListe } from '../gemeinsam/kacheln.mjs';
import { freierPort } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('Im Spiel: Kacheln laden und freigeben; Zerstörtes, Türen und Fahrzeuge bleiben nach dem Neuladen richtig', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort() });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Kacheln&sprache=aus&qualitaet=mittel`);
    assert.ok(await A.warteBis('window.__bereit === true && !!__z3d.netz.id', 180000), 'Spiel läuft ' + JSON.stringify(A.fehler));
    const r = [...SpielRaum.alle][0], la = r.lauf.get(await A.ev('__z3d.netz.id')), welt = r.welt, meta = welt.meta, innen = welt.innen;
    const stand = () => A.ev('__z3d.kachelWelt.stand()');
    const st0 = await stand(), anzahl = kachelListe(meta).length;   // 1,5-km-Karte: nur die Umgebung des Safehouse ist geladen
    assert.ok(st0.haus > 0 && st0.haus < anzahl && st0.boden >= st0.haus, 'nicht die ganze Karte: ' + JSON.stringify(st0)); assert.ok(st0.innen >= 1 && st0.innen < anzahl / 2, 'Hauspläne nur in der Nähe: ' + JSON.stringify(st0));
    assert.equal(await A.ev('__z3d.kachelWelt.fehlt()'), false);
    // ein Wohnhaus weit weg vom Safehouse: Haustür, Außenwand, Baum und Auto in der Nähe
    const start = welt.start[0], abstand = (x, z) => Math.hypot(x - start.x, z - start.z);
    const kand = innen.haeuser.filter(h => h.haustuer && !h.plan.halle && !h.zugaenge && abstand(h.haustuer.x, h.haustuer.z) > 250);
    let haus = null, loch = null;
    for (const h of kand) {
      for (const w of h.plan.waende.filter(w => w.aus)) {
        const mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
        loch = r.zerst.lochReissen(mx, h.plan.yf + 1, mz, 2.5); if (loch && loch.hk === h.k) break; loch = null;
      }
      if (loch) { haus = h; break; }
    }
    assert.ok(haus, 'Haus mit Wandloch gefunden');
    const t = kachelListe(meta)[kachelNr(meta, haus.haustuer.x, haus.haustuer.z)];
    const baum = welt.kollision.baeume.findIndex(([x, z], k) => !welt.kollision.baumWeg[k] && kachelNr(meta, x, z) === t.k);
    const auto = r.fahr.liste.findIndex(f => kachelNr(meta, f.x, f.z) === t.k && !f.zivil);
    assert.ok(baum >= 0 && auto >= 0);
    const hin = async (x, z) => { la.x = x; la.z = z; la.schutzT = 1e9; la.queue.length = 0; assert.ok(await A.warteBis(`Math.hypot(__z3d.netz.vor.x - (${x}), __z3d.netz.vor.z - (${z})) < 3`, 20000)); };
    const bei = { x: haus.haustuer.x + haus.haustuer.nx * 6, z: haus.haustuer.z + haus.haustuer.nz * 6 };
    await hin(bei.x, bei.z);
    assert.ok(await A.warteBis(`__z3d.daten.innen.nachNr.has(${haus.nr}) && __z3d.innenH.nahe.size >= 0`, 30000), 'Plan des Hauses nachgeladen');
    const ck = await A.ev(`__z3d.daten.innen.nachNr.get(${haus.nr})`);   // Index im Client (Ladereihenfolge), nicht der des Servers
    assert.ok(await A.warteBis(`__z3d.innenH.nahe.has(${ck}) && (__z3d.innenH.moebel.jeHaus.get(${ck})?.length ?? 0) > 0`, 20000), 'auch das nachgeladene Haus ist eingerichtet');
    innen.setzeTuer(haus.haustuer.id, 1); r.tueren.t = 0;
    r.zerst.baumFaellen(baum, 1.2);
    r.broadcast('wz', r.zerst.stand());
    r.fahr.aktivieren(r.fahr.liste[auto]);
    const lage = () => A.ev(`(() => { const T = __z3d, W = T.kachelWelt.plan, h = T.daten.innen.haeuser[${ck}], g = T.innenH.gebaut.get(${ck});
      const b = W.inhalt('baeume', ${t.k}), n = b ? b.ids.indexOf(${baum}) : -1, m = b ? Array.from(b.netz.instanceMatrix.array.slice(n * 16, n * 16 + 16)) : null;
      const e = T.weltobjekte.fahrzeuge.instanz.get(${auto}), am = e.meshes ? (e.n < 0 ? [0] : Array.from(e.meshes[0].instanceMatrix.array.slice(e.n * 16, e.n * 16 + 3))) : null;   // e.n < 0: nicht mehr im vollen Netz (benutzt/Fernstufe), 0.45.0
      const i = T.innenH.tuerDh.findIndex(d => d.haustuer.id === '${haus.haustuer.id}');
      return { haus: !!W.inhalt('haus', ${t.k}), boden: !!W.inhalt('boden', ${t.k}), loecher: h.loecher.length, ziegel: g ? !!g.meshes.ziegel : null, tuer: T.daten.innen.tuerZustand('${haus.haustuer.id}'), winkel: T.innenH.tuerWinkel[i],
        baumHoch: m ? Math.abs(m[5]) / Math.hypot(m[4], m[5], m[6]) : null, autoAus: e.aus, autoMass: am ? Math.hypot(...am) : null, geo: T.szene.renderer.info.memory.geometries, tex: T.szene.renderer.info.memory.textures }; })()`);
    assert.ok(await A.warteBis(`__z3d.daten.innen.haeuser[${ck}].loecher.length > 0 && __z3d.daten.innen.tuerZustand('${haus.haustuer.id}') === 1 && __z3d.weltobjekte.fahrzeuge.instanz.get(${auto}).aus && __z3d.pflanzen.gefallen.has(${baum})`, 30000), 'Änderungen angekommen');
    await sleep(2500);
    // 18.12. im Software-Zeichnen dauern Kachelbau und Türbewegung länger als die 2,5 s: warten, bis Haus da und Tür offen ist
    await A.warteBis(`!!__z3d.kachelWelt.plan.inhalt('haus', ${t.k}) && (__z3d.innenH.tuerWinkel[__z3d.innenH.tuerDh.findIndex(d => d.haustuer.id === '${haus.haustuer.id}')] ?? 0) > 1.5`, 60000);
    const davor = await lage();
    assert.equal(davor.haus, true); assert.equal(davor.ziegel, true, 'Mauerwerk am Loch'); assert.ok(davor.winkel > 1.5, 'Tür steht offen'); assert.ok(davor.baumHoch < 0.2, 'Baum liegt (Fernbild)'); assert.equal(davor.autoMass, 0, 'Auto-Instanz ausgeblendet');
    // kleine Ladebereiche, ans andere Ende der Karte: die Kachel des Hauses verschwindet samt Speicher
    await A.ev('__z3d.kachelWelt.radien = () => ({ boden: 70, welt: 70, nah: 50, fein: 40, klein: 70, innen: 70 })');
    const fern = kachelListe(meta).reduce((b, q) => (Math.hypot(q.x0 - t.x0, q.z0 - t.z0) > Math.hypot(b.x0 - t.x0, b.z0 - t.z0) ? q : b)), ziel = { x: (fern.x0 + fern.x1) / 2, z: (fern.z0 + fern.z1) / 2 };   // die am weitesten entfernte Kachel
    await hin(ziel.x, ziel.z);
    assert.ok(await A.warteBis(`!__z3d.kachelWelt.plan.inhalt('haus', ${t.k}) && !__z3d.kachelWelt.plan.inhalt('boden', ${t.k}) && !__z3d.kachelWelt.fehlt() && !__z3d.innenH.gebaut.has(${ck})`, 30000), JSON.stringify(await stand()));
    await sleep(1500);
    const weg = await lage();
    assert.deepEqual([weg.haus, weg.boden, weg.baumHoch], [false, false, null]);
    assert.ok(weg.geo < davor.geo - 20 && weg.tex < davor.tex, `Speicher frei: ${davor.geo}/${davor.tex} → ${weg.geo}/${weg.tex}`);
    assert.ok((await stand()).haus <= 4, 'nur die eigene Umgebung: ' + JSON.stringify(await stand()));
    // zurück: neu geladen, alles wie vorher
    await hin(bei.x, bei.z);
    assert.ok(await A.warteBis(`!!__z3d.kachelWelt.plan.inhalt('haus', ${t.k}) && !__z3d.kachelWelt.fehlt() && __z3d.innenH.gebaut.has(${ck}) && (__z3d.innenH.tuerWinkel[__z3d.innenH.tuerDh.findIndex(d => d.haustuer.id === '${haus.haustuer.id}')] ?? 0) > 1.5`, 90000));   // 18.12. Software-Zeichnen: 30 s reichten nicht
    await sleep(2500);
    const zurueck = await lage();
    assert.equal(zurueck.loecher, davor.loecher); assert.equal(zurueck.ziegel, true); assert.equal(zurueck.tuer, 1); assert.ok(zurueck.winkel > 1.5); assert.ok(zurueck.baumHoch < 0.2, 'Baum liegt noch: ' + zurueck.baumHoch);
    assert.deepEqual([zurueck.autoAus, zurueck.autoMass], [true, 0], 'weggefahrenes Auto kommt nicht als Instanz zurück');
    // Nacht: die Kacheln bekommen ihr Fensterlicht auch nach dem Neuladen
    assert.ok(await A.ev(`(() => { const g = __z3d.kachelWelt.plan.inhalt('haus', ${t.k}).glas; return g.ids.some(i => __z3d.nachtLicht.plan[i]) === Array.from(g.licht.array).some(v => v > 0); })()`));
    assert.deepEqual(A.fehler.filter(f => /shader|WebGL|Ausnahme|Kachel/i.test(f)), [], 'keine Fehler');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
