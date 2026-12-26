// Räder und Ketten im echten Chrome (E7; ohne google-chrome übersprungen): Rettungswagen selbst fahren – Räder rollen, die vorderen lenken ein; fremde Fahrzeuge aus den
// Netzdaten – der Bus rollt (Räder drehen), der Marder dreht auf der Stelle (Ketten laufen gegenläufig). Geparkte Fahrzeuge: Räder je Art zu einem Netz zusammengefasst.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chromeStarten, tabOeffnen } from '../../tools/cdp.mjs';
import { starte } from '../server/index.mjs';
import { SpielRaum } from '../server/raum.mjs';
import { freierPort, bis, offenerPlatz } from './hilfe.mjs';

let chromeDa = true; try { execFileSync('google-chrome', ['--version'], { stdio: 'ignore' }); } catch { chromeDa = false; }
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('Räder drehen und lenken, Ketten laufen je Seite – eigenes und fremde Fahrzeuge', { skip: !chromeDa, timeout: 300000 }, async () => {
  const port = await freierPort(), server = await starte({ port, leise: true, optionen: { zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 } });
  const chrome = await chromeStarten({ port: await freierPort(), groesse: '1280,720' });
  try {
    const A = await tabOeffnen(chrome.port, `http://127.0.0.1:${port}/?auto&name=Bauer&sprache=aus`, { breite: 1280, hoehe: 720 });
    assert.ok(await A.warteBis('window.__z3d?.wk && !!__z3d.netz.id && !!__z3d.fahrK', 120000), 'Spiel läuft ' + JSON.stringify(A.fehler.slice(0, 3)));
    const id = await A.ev('__z3d.netz.id'), raum = [...SpielRaum.alle].find(r => r.lauf.has(id)), l = raum.lauf.get(id), o = offenerPlatz(15);
    raum.zombies.nachschubAn = false; raum.zombies.liste.clear(); l.schutzT = 999;
    const art = n => raum.fahr.liste.find(f => f.art === n), rtw = art('rtw'), bus = art('bus'), marder = art('marder');
    const setze = (f, x, z, w) => { f.x = x; f.z = z; f.w = w; f.turm = w; f.v = 0; raum.welt.kollision.hind.versetze(f.k, x, z, w); raum.fahr.aktivieren(f); };
    const taste = (code, was = 'keydown') => A.ev(`dispatchEvent(new KeyboardEvent('${was}', { code: '${code}', bubbles: true }))`);
    const stand = k => A.ev(`(() => { const o = __z3d.fahrK.dar.objekt(${k}); return o ? { r: o.raeder.map(r => [r.n.name, r.r, r.n.rotation.x, r.n.rotation.y, r.vorn]), k: o.ketten.map(k => [k.seite, k.lauf, k.texte.length, k.texte[0].offset[k.achse]]), roll: o.roll } : null; })()`);
    // geparkt: höchstens ein zusätzliches Netz je Art für alle Räder (statt eines je Rad)
    const netze = await A.ev(`(() => { const z = {}; for (const e of __z3d.fahrK.weltobjekte.fahrzeuge.instanz.values()) if (e.meshes) z[e.art] = e.meshes.length; return z; })()`);   // (1,5-km-Karte: Fahrzeuge ferner Blöcke sind nicht geladen)
    assert.ok((netze.bus ?? 0) <= 5 && (netze.passat ?? 0) <= 4 && (netze.octavia ?? 0) <= 4 && (netze.golf ?? 0) <= 4 && (netze.sprinter ?? 0) <= 5 && (netze.iveco ?? 0) <= 4 && (netze.feuerwehr ?? 0) <= 5 && (netze.leopard ?? 0) <= 15 && (netze.opel ?? 0) <= 3 && (netze.limousine ?? 0) <= 3 && (netze.polizei ?? 0) <= 3, 'Räder/Ketten geparkter Fahrzeuge zusammengefasst: ' + JSON.stringify(netze));   // Zivilautos: seit 0.99.387 ein Netz mehr für das Kennzeichen je Ort; Leopard 2 seit dem neuen Modell: je Material ein Netz
    // Rettungswagen selbst fahren (ohne Schlüssel)
    setze(rtw, o.x, o.z - 12, 0); l.x = o.x + 2.6; l.z = o.z - 12; l.queue.length = 0;
    assert.ok(await A.warteBis(`document.getElementById('kistenhinweis').textContent === 'E: Rettungswagen fahren'`, 15000), 'Hinweis ohne Schlüssel: ' + await A.ev(`document.getElementById('kistenhinweis').textContent`));
    await taste('KeyE'); await taste('KeyE', 'keyup'); assert.ok(await bis(() => l.fz === rtw.k, 5000), 'eingestiegen'); assert.ok(await A.warteBis('__z3d.fahrK.drin && !!__z3d.fahrNetz.vor', 5000));
    const s0 = await stand(rtw.k); assert.equal(s0.r.length, 4, 'vier Radknoten'); assert.equal(s0.r.filter(r => r[4]).length, 2); assert.ok(s0.r.every(r => r[2] === 0 && r[3] === 0), 'steht: Räder gerade');
    const hinten = s0.r.find(r => r[0] === 'rad_hl'), vorn = s0.r.find(r => r[0] === 'rad_vl'); assert.ok(hinten[1] > 0.3 && hinten[1] < 0.5 && Math.abs(vorn[1] - hinten[1]) < 0.05, `Radius aus dem Modell: hinten ${hinten[1]}, vorn ${vorn[1]}`);
    await taste('KeyW'); await sleep(1200); await taste('KeyD'); await sleep(1150);
    const s1 = await stand(rtw.k), h1 = s1.r.find(r => r[0] === 'rad_hl'), v1 = s1.r.find(r => r[0] === 'rad_vl');
    assert.ok(s1.roll > 2, 'Weg gezählt: ' + s1.roll); assert.ok(Math.abs(h1[2] - (s1.roll / h1[1]) % (2 * Math.PI)) < 1e-6 && h1[2] !== 0, 'Hinterrad rollt nach dem Weg');
    assert.equal(h1[3], 0, 'Hinterräder lenken nicht'); assert.ok(v1[3] < -0.4 && v1[3] >= -0.62, 'Vorderräder nach rechts eingeschlagen: ' + v1[3]);
    await taste('KeyW', 'keyup'); await taste('KeyD', 'keyup'); await taste('Space'); assert.ok(await bis(() => rtw.v === 0, 5000)); await taste('Space', 'keyup');
    assert.ok(await A.warteBis(`Math.abs(__z3d.fahrK.dar.objekt(${rtw.k}).raeder.find(r => r.vorn).n.rotation.y) < 0.02`, 3000), 'Lenkung geht zurück');
    // fremde Fahrzeuge: Bus rollt (Server schiebt an), Marder dreht auf der Stelle (Fahreingabe ohne Insassen-Client: Server-Zustand von Hand)
    setze(bus, o.x - 10, o.z - 12, 0); bus.v = 9;
    assert.ok(await A.warteBis(`(__z3d.fahrK.dar.objekt(${bus.k})?.roll ?? 0) > 3`, 8000), 'Bus rollt beim Zuschauer'); const sb = await stand(bus.k);
    assert.equal(sb.r.length, 4); assert.ok(sb.r.every(r => Math.abs(r[2]) > 0.01 && r[1] > 0.4 && r[1] < 0.65), 'alle Busräder drehen: ' + JSON.stringify(sb.r));
    setze(marder, o.x + 10, o.z - 12, 0); await sleep(600); const m0 = await stand(marder.k); assert.equal(m0.k.length, 2, 'zwei Ketten'); assert.ok(m0.k.every(k => k[2] >= 1));
    const zeit = setInterval(() => { marder.w = (marder.w + 0.6 * 0.05) % (2 * Math.PI); raum.welt.kollision.hind.versetze(marder.k, marder.x, marder.z, marder.w); }, 50);   // dreht nach links (w wächst)
    await sleep(1500); clearInterval(zeit); const m1 = await stand(marder.k), dl = m1.k.find(k => k[0] === 1)[1] - m0.k.find(k => k[0] === 1)[1], dr = m1.k.find(k => k[0] === -1)[1] - m0.k.find(k => k[0] === -1)[1];
    const um = d => d - Math.round(d); assert.ok(Math.abs(um(dl)) > 0.01 && Math.abs(um(dr)) > 0.01, `beide Ketten laufen: ${dl} ${dr}`); assert.ok(um(dl) * um(dr) < 0, `gegenläufig beim Drehen auf der Stelle: ${dl} ${dr}`);
    assert.notEqual(m1.k[0][3], m0.k[0][3], 'Texturversatz der Kette verschoben');
    // E13: Opel rollt mit eigenen Rädern; Laufrollen des Leopard drehen sich je Seite passend zur Kette (ein Netz je Seite)
    const opel = art('opel'), leo = art('leopard'); setze(opel, o.x - 5, o.z - 12, 0); opel.v = 8;
    assert.ok(await A.warteBis(`(__z3d.fahrK.dar.objekt(${opel.k})?.roll ?? 0) > 2`, 8000), 'Opel rollt'); const so = await stand(opel.k); opel.v = 0;
    assert.equal(so.r.length, 4); assert.ok(so.r.every(r => Math.abs(r[2]) > 0.01 && r[1] > 0.25 && r[1] < 0.4), 'Opelräder drehen: ' + JSON.stringify(so.r));
    setze(leo, o.x + 4, o.z - 18, 0); await sleep(500);
    const rollen = () => A.ev(`__z3d.fahrK.dar.objekt(${leo.k}).rollen.map(s => ({ seite: s.seite, n: s.rollen.length, weg: s.weg, y: Array.from(s.netz.geometry.attributes.position.array.slice(0, 30)) }))`);
    const r0 = await rollen(); assert.deepEqual(r0.map(s => [s.seite, s.n]), [[1, 9], [-1, 9]]);
    leo.v = 6; assert.ok(await A.warteBis(`__z3d.fahrK.dar.objekt(${leo.k}).rollen[0].weg > 0.5`, 8000), 'Rollen drehen'); const r1 = await rollen(); leo.v = 0;
    assert.ok(r1.every(s => s.weg > 0) && r1[0].y.some((v, i) => Math.abs(v - r0[0].y[i]) > 0.01), 'Punkte der Rollen bewegt');
    assert.deepEqual(A.fehler, [], 'keine Fehler in der Konsole');
  } finally { chrome.beenden(); await server.gracefullyShutdown(false).catch(() => {}); }
});
