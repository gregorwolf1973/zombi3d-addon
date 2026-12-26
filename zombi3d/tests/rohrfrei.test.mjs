// 26.12. Gregor: „Im Endlevel schießen die PzH durch ein Haus, das ganze Rohr steht hinein“ – freies Schussfeld (server/rohrfrei.mjs); dazu die entzerrte Suche nach Ersatzautos (server/verkehr.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rohrWinkelFrei, schwenkFrei, rohrLang } from '../server/rohrfrei.mjs';
import { welt as karte } from './hilfe.mjs';
import { FahrSystem } from '../server/fahren.mjs';
import { StuetzpunktSystem, STUETZ } from '../server/stuetzpunkt.mjs';
import { NACHSCHUB_SUCHE } from '../server/verkehr.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';

// flache Welt mit einem Haus (x0…x1, z0…z1, Höhe h)
const welt = (x0, x1, z0, z1, h) => { const drin = (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1; return { gelaende: { terrainAn: () => 0 }, kollision: { dachAn: (x, z) => (drin(x, z) ? h : null), hausBlock: drin }, innen: null }; };
test('Haus im Rohr: gesperrt; Haus weiter vorn: Rohr muss höher; ohne Haus frei', () => {
  assert.equal(rohrWinkelFrei(welt(-5, 5, 4, 12, 8), 'pzh', 0, 0, 0, 0), Infinity); assert.ok(rohrLang('pzh') > 7);
  const a = rohrWinkelFrei(welt(-5, 5, 25, 35, 12), 'pzh', 0, 0, 0, 0); assert.ok(a > 0.3 && a < 0.6, String(a)); assert.equal(rohrWinkelFrei(welt(-5, 5, 25, 35, 12), 'pzh', 0, 0, 0, Math.PI), 0);
  assert.equal(schwenkFrei(welt(3, 9, 0, 6, 8), 'pzh', 0, 0, 0, 0, Math.PI / 2), false); assert.equal(schwenkFrei(welt(3, 9, 0, 6, 8), 'pzh', 0, 0, 0, 0, -Math.PI / 2), true);
});
test('Batterie: Jeder Schuss geht frei über die Häuser davor', () => {
  for (const saat of [5, 9]) {
    const raum = { welt: karte, einst: { spielart: 'gefecht', truppen: { stuetzpunkt: true } }, lauf: new Map([['a', { x: 0, z: 0, seite: 'bw' }]]), clients: [], onMessage() {}, state: { fahrzeuge: new Map() }, broadcast(n, m) { if (n === 'stzs') schuss.push(m[0]); }, aufklaerung: { liste: [] }, gegner: { soldaten: () => [] }, kolonnen: { liste: [] } }, schuss = [];
    raum.fahr = new FahrSystem(raum); const S = new StuetzpunktSystem(raum, mulberry32(saat)); raum.stuetzpunkt = S; S.aufbauen(); let n = 0;
    for (let t = 0; t < 240; t += 0.1) { S.schritt(0.1); while (schuss.length) { const f = raum.fahr.liste[schuss.shift()], m = S.fz.find(o => o.k === f.k); n++; const a = rohrWinkelFrei(karte, 'pzh', m.slot.x, m.slot.z, m.slot.w, f.turm); assert.ok(a <= f.rohr + 0.06, `Saat ${saat}: Rohr ${f.rohr.toFixed(2)}, nötig ${a}`); } }
    assert.ok(n >= 9, `Saat ${saat}: ${n} Schüsse`);
  }
});
test('Ersatzautos: je Takt nur wenige Stellen', () => { assert.ok(NACHSCHUB_SUCHE.je * 2 <= 12 && NACHSCHUB_SUCHE.pauseMax > NACHSCHUB_SUCHE.pause); });
