// 26.12. Gregor: „überall zerstörte Panzer und Gebäude, aber die Bäume sehen gesund aus“ – Kriegsbäume (gemeinsam/kriegsbaum.mjs, server/kriegsbaeume.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KRIEGSBAUM, baumSchicksal, STUFE, FAELLT, KAHL_AB, laubAnteil } from '../gemeinsam/kriegsbaum.mjs';
import { KriegsBaeume, BRAND } from '../server/kriegsbaeume.mjs';
import { ZerstoerSystem } from '../server/zerstoerung.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';

const zaehlen = (R, e, n = 4000) => { const z = {}; for (let i = 0; i < n; i++) { const s = baumSchicksal(R, { x: i * 3.17 % 900, z: i * 7.31 % 700, st: 0, s: 5, ...e }); z[s] = (z[s] ?? 0) + 1 / n; } return z; };
test('Neben Ruinen und Wracks: ein Drittel verkohlt, ein Drittel kahl, ein Fünftel abgebrochen, der Rest welk', () => {
  const z = zaehlen(KRIEGSBAUM.kertsch, { nah: true, j: -200 }); for (const [s, soll] of [[STUFE.KOHLE, 0.33], [STUFE.KAHL, 0.33], [FAELLT, 0.2], [STUFE.FAST_KAHL, 0.14]]) assert.ok(Math.abs((z[s] ?? 0) - soll) < 0.03, `${s}: ${z[s]}`); assert.ok(!z[0]);
});
test('Kampfgebiet gelichtet, ruhiges Hinterland unberührt; Geretsried nur neben Ruinen', () => {
  const vorn = zaehlen(KRIEGSBAUM.kertsch, { nah: false, j: 100 }), hinten = zaehlen(KRIEGSBAUM.kertsch, { nah: false, j: -300 }); assert.ok((vorn[0] ?? 0) < 0.05); assert.equal(Math.round(hinten[0] * 100), 100);
  assert.equal(Math.round(zaehlen(KRIEGSBAUM.geretsried, { nah: false, j: 100 })[0] * 100), 100); assert.ok(zaehlen(KRIEGSBAUM.geretsried, { nah: true, j: 100 })[STUFE.KOHLE] > 0.15);
});
// kleine Welt: Bäume in einer Reihe, Panzer daneben
const raumBauen = () => {
  const baeume = Array.from({ length: 12 }, (_, i) => [i * 3, 0, 8, 0.25]), kol = new Kollision([], { x: 200, z: 200 }, baeume), netz = [];
  const raum = { welt: { kollision: kol, strassen: [], innen: { haeuser: [] } }, einst: { spielart: 'gefecht', level: 'kertsch', fahr: { zerst: { baeume: true } } }, broadcast: (n, m) => netz.push([n, m]), fahr: { liste: [] } };
  raum.zerst = new ZerstoerSystem(raum); return { raum, kol, netz, K: new KriegsBaeume(raum) };
};
test('Ein Panzer brennt aus: Das Laub fällt gleich, die nächsten Bäume verkohlen später und verdecken niemanden mehr', () => {
  const { raum, kol, netz, K } = raumBauen(); K.brand({ art: 't80', x: 0, z: 2 }); assert.ok(raum.zerst.laub.get(0) >= 2 && !raum.zerst.laub.has(11)); assert.equal(kol.baumKahl[0], 1);
  assert.notEqual(raum.zerst.laub.get(0), STUFE.KOHLE); for (let t = 0; t < BRAND.bis + 1; t += 0.5) K.schritt(0.5); assert.equal(raum.zerst.laub.get(0), STUFE.KOHLE); assert.ok(netz.some(([n, m]) => n === 'wz' && m.a?.some(([, s]) => s === STUFE.KOHLE)));
});
test('Stufen steigen nur: Schüsse auf einen kahlen oder verkohlten Baum bringen kein Laub zurück', () => {
  const { raum, kol } = raumBauen(); assert.ok(raum.zerst.baumStufe(3, STUFE.KAHL)); assert.equal(raum.zerst.laubVerlieren(3, 1), false); assert.equal(raum.zerst.laub.get(3), STUFE.KAHL); assert.ok(raum.zerst.baumStufe(3, STUFE.KOHLE)); assert.equal(raum.zerst.baumStufe(3, STUFE.KAHL), false); assert.equal(kol.baumKahl[3], 1); assert.ok(KAHL_AB <= STUFE.KAHL);
});
test('Zu Spielbeginn: Kein Stamm liegt auf der Straße', () => {
  const { raum, kol, K } = raumBauen(); raum.welt.strassen = [{ p: [-50, 4, 80, 4], b: 5 }]; let n = 0;
  for (let k = 0; k < 12; k++) { const w = K.richtung(k, k); if (w === null) continue; n++; for (let d = 1; d <= 7; d += 1) assert.ok(!K.aufStrasse(kol.baeume[k][0] + Math.sin(w) * d, kol.baeume[k][1] + Math.cos(w) * d)); } assert.ok(n > 3, String(n));
});
test('Darstellung: kahl und verkohlt ohne Laub', () => { assert.equal(laubAnteil(4, false), 0); assert.equal(laubAnteil(5, false), 0); assert.ok(laubAnteil(2, false) < laubAnteil(1, false)); });
