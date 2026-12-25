// 25.12.2026 Gregor: „Konvoi fährt durch PzH 2000“ – sie stand mitten auf der Kreuzung, wich in den ersten Lkw hinein aus oder kam nicht weg, und nach 30 s fuhr der Konvoi hindurch.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { Client } from '@colyseus/sdk'; import { matchMaker } from '@colyseus/core';
import { starte } from '../server/index.mjs'; import { freierPort, bis } from './hilfe.mjs';
import { bahnPunkt, bahnWinkel, fahrNetz } from '../server/strassennetz.mjs'; import { huellenNah } from '../server/kolonne.mjs'; import { AUFTRAEGE, BESCHUETZEN } from '../server/auftraege.mjs';

const d = fs.mkdtempSync(path.join(os.tmpdir(), 'z3d-konvpzh-')), ed = path.join(d, 'einstellungen.json'); fs.writeFileSync(ed, JSON.stringify({ spielart: { art: 'gefecht' } }));
const s = await starte({ port: await freierPort(), leise: true, vorrat: false, einstellungsDatei: ed });
const c = new Client('http://127.0.0.1:' + s.port), an = await c.create('zombi3d', { name: 'Anna' }); an.onMessage('*', () => {}); await bis(() => an.state?.spieler?.has(an.sessionId));
const raum = matchMaker.getLocalRoomById(an.roomId), l = raum.lauf.get(an.sessionId), kol = raum.kolonnen, heim = [l.x, l.z];
raum.takten = () => {}; raum.gegner.t = 1e9; Object.assign(raum.einst.truppen, { haeuser: 0, grund: 0, jeSpieler: 0, kolonne: 0, grossangriff: 0, vorruecken: false, stuetzpunkt: false }); l.suUnsterblich = true; kol.feinde = () => []; if (raum.verkehr) raum.verkehr.schritt = () => {};
const takt = (sek, da) => { for (let i = 0; i < sek * 20; i++) { raum.schritt(0.05); l.lp = 100; l.unten = false; if (da?.(i)) return true; } return false; };
takt(0.5); const sys = Object.values(raum).find(q => q && typeof q === 'object' && typeof q.offene === 'function'); sys.schritt = () => {}; sys.dt = 0.5;
let z = 6 * 7919; sys.rnd = () => { z = (z * 1103515245 + 12345) % 2147483648; return z / 2147483648; };

test('Haubitze schräg 10 m vor dem Konvoi: niemand fährt durch den anderen, der Konvoi kommt weiter', () => {
  const p = AUFTRAEGE.beschuetzen.neu(sys, sys.rnd), k = AUFTRAEGE.konvoi.neu(sys, sys.rnd), g = p.fz, K = k.K; assert.ok(g && K, 'beide Aufträge');
  const weg = Math.min(...fahrNetz(raum.welt).knoten.map(n => Math.hypot(n.x - g.x, n.z - g.z))); assert.ok(weg >= BESCHUETZEN.weg - 0.01, 'Feuerstellung neben der Straße: ' + weg.toFixed(1) + ' m');
  for (const ohneAusweg of [false, true]) {
    const sB = K.s + 45, w = bahnWinkel(K.bahn, sB), [x, zz] = bahnPunkt(K.bahn, sB);
    kol.absteigen(g); raum.fahr.wrackSchieben(g, x - Math.cos(w) * 0.8, zz + Math.sin(w) * 0.8, w - 0.33); kol.bemannen(g, 'bw', true); K.s = sB - 10;
    if (ohneAusweg) for (const f of ['ausweichen', 'vorbei', 'umfahren']) kol[f] = () => false;   // eingeklemmt: dann schiebt der Konvoi sie sichtbar zur Seite
    const g0 = [g.x, g.z]; let drin = 0, t = 0;
    takt(75, () => { t += 0.05; K.v = 1.4; const v = K.glieder.find(q => !q.platt); l.x = v.x + 6; l.z = v.z + 6; if (K.glieder.some(q => !q.platt && huellenNah(q.x, q.z, q.w, q, g, -0.6))) drin++; return K.s > sB + 14; });
    for (const f of ['ausweichen', 'vorbei', 'umfahren']) delete kol[f];
    console.log(`   ${ohneAusweg ? 'eingeklemmt' : 'frei'}: nach ${t.toFixed(0)} s bei ${(K.s - sB).toFixed(0)} m, ineinander ${(drin / 20).toFixed(1)} s, Haubitze ${Math.hypot(g.x - g0[0], g.z - g0[1]).toFixed(1)} m bewegt`);
    assert.equal(drin, 0, 'nicht hindurch'); assert.ok(K.s > sB + 14, 'der Konvoi kommt weiter');
  }
});
test.after(async () => { [l.x, l.z] = heim; await s.gracefullyShutdown(false).catch(() => {}); fs.rmSync(d, { recursive: true, force: true }); setTimeout(() => process.exit(), 300).unref(); });
