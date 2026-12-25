// 24.12. Gregor: „Geschäftsnamen und Texte aller Art sollten in Kertsch russisch sein“ (gemeinsam/weltschrift.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { schriftSetzen, ws, hatRussisch, umschrift, ortAufKarte } from '../gemeinsam/weltschrift.mjs';
import { ORT_ARTEN } from '../gemeinsam/orte.mjs';
import { LADEN_ARTEN } from '../gemeinsam/laeden.mjs';
import { FIRMEN } from '../gemeinsam/fassaden.mjs';
const C = path.join(import.meta.dirname, '../client'), en = JSON.parse(fs.readFileSync(path.join(C, 'texte/en.json'), 'utf8'));

test('jedes Schild hat einen russischen Text aus kyrillischen Buchstaben; ohne Level-Schrift bleibt alles deutsch', () => {
  const alle = [...Object.values(ORT_ARTEN).map(o => o.schild), ...Object.values(LADEN_ARTEN).flatMap(l => l.namen), ...FIRMEN];
  for (const t of alle) { schriftSetzen(null); assert.equal(ws(t), t); schriftSetzen('ru'); assert.ok(hatRussisch(t), 'fehlt: ' + t); assert.match(ws(t), /[А-ЯЁ]/); assert.doesNotMatch(ws(t), /[A-Za-zÄÖÜäöü]/, t); }
  schriftSetzen(null);
});
test('alles, was im Client über ws(\'…\') läuft, steht im Wörterbuch', () => {
  let n = 0; for (const f of fs.readdirSync(C).filter(f => f.endsWith('.mjs'))) for (const m of fs.readFileSync(path.join(C, f), 'utf8').matchAll(/\bws\('([^']+)'\)/g)) { n++; assert.ok(hatRussisch(m[1]), f + ': ' + m[1]); }
  assert.ok(n > 12, n + ' Stellen');
});
test('Plakate: jedes Motiv hat eine russische Fassung mit bekanntem Bildzeichen', () => {
  const s = fs.readFileSync(path.join(C, 'werbung.mjs'), 'utf8'), ids = [...s.matchAll(/\{ id: '(\w+)', f: '/g)].map(m => m[1]), ru = s.slice(s.indexOf('const RUSSISCH = {'), s.indexOf('export const RUSSISCHE_PLAKATE')), zeichen = new Set([...s.matchAll(/case '(\w+)'/g)].map(m => m[1]));
  assert.ok(ids.length > 25); for (const id of ids) { const m = ru.match(new RegExp('\\b' + id + ": \\['([^']+)', '([^']+)', (?:'[^']*'|null), '(\\w+)', '#\\w+', '#\\w+', '#\\w+'\\]")); assert.ok(m, 'fehlt ' + id); assert.match(m[1], /[А-ЯЁ]/); assert.ok(zeichen.has(m[3]), id + ': Zeichen ' + m[3]); }
});
test('Anzeige bleibt lesbar: Umschrift der Straßen, deutsche Gattung auf der Karte (mit englischer Übersetzung)', () => {
  assert.equal(umschrift('улица Свердлова'), 'Uliza Swerdlowa'); assert.equal(umschrift('шоссе Героев Сталинграда'), 'Schosse Gerojew Stalingrada'); assert.equal(umschrift('Elbestraße'), 'Elbestraße'); assert.equal(umschrift(null), null);
  schriftSetzen('ru'); for (const [art, o] of Object.entries(ORT_ARTEN)) { if (art === 'hangar') continue; const k = ortAufKarte(art, o.karte); assert.match(k, /^[A-ZÄÖÜa-zäöüß]+$/); assert.ok(en[k], 'Englisch fehlt: ' + k); }
  schriftSetzen(null); assert.equal(ortAufKarte('markt', 'Korbwunder Markt'), 'Korbwunder Markt');
});
