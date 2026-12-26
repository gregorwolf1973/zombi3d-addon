// 26.12. Explosionsblitz und Feuerschein teilen sich ein Licht: Ein ferner Einschlag darf das Feuer nebenan nicht ausschalten
import test from 'node:test';
import assert from 'node:assert/strict';
import { blitzVorrang } from '../client/blitzlicht.mjs';

const FEUER = 1.3 * 34;   // brennendes Wrack bei Tag oder Nacht (client/fahrklient.mjs brandAktualisieren)
const dauer = (stark, dBlitz, dBrand) => { let n = 0; for (let t = 0.45; t > 0; t -= 1 / 60) if (blitzVorrang(stark * (t / 0.45) ** 2, dBlitz, FEUER, dBrand)) n++; else break; return n / 60; };

test('ferner Einschlag: das Feuer nebenan leuchtet durch', () => { assert.equal(dauer(420, 150, 12), 0); assert.equal(dauer(900, 200, 15), 0); assert.equal(dauer(220, 90, 20), 0); });
test('naher Einschlag: der Blitz gewinnt und gibt das Licht vor dem Ende zurück', () => { for (const d of [5, 15, 30]) { const s = dauer(900, d, 25); assert.ok(s > 0.1 && s < 0.45, `${d} m: ${s.toFixed(2)} s`); } });
test('ohne Feuer in der Nähe bleibt der Blitz auch auf Entfernung', () => { assert.ok(dauer(420, 60, 58) > 0.2); });
