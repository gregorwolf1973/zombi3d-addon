// 22.12. Ein Balken für den ganzen Start (client/startverlauf.mjs) und die Häppchen beim Laden (client/luft.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { StartVerlauf, VOR, VORAB, NACH } from '../client/startverlauf.mjs';
import { luft, bedient, vorrang, eilen, shaderZugleich } from '../client/luft.mjs';

const mitUhr = gemerkt => { let t = 0; const v = new StartVerlauf({ uhr: () => t, gemerkt }); return { v, vor: s => { t += s; } }; };

test('Prozent steigt über alle Schritte und fällt nie, auch wenn der Beitritt vor dem Vorladen kommt', () => {
  const { v, vor } = mitUhr(null); let alt = 0; const pruefe = () => { const s = v.stand(); assert.ok(s.prozent >= alt && s.prozent <= 99, `${alt} → ${s.prozent}`); assert.ok(s.rest >= 0); alt = s.prozent; };
  for (const [n, d] of VOR) { vor(d); v.marke(n); pruefe(); }
  v.marke('klick'); for (const [n] of [NACH[0], NACH[1], ...VORAB, ...NACH.slice(2)]) { vor(0.5); pruefe(); v.marke(n); pruefe(); }
  assert.equal(alt, 99); assert.match(v.text(v.stand()), /^99 % · gleich fertig$/);
});
test('vor „Weiter“ zeigt der Text den Stand des Vorladens, danach Prozent und Restzeit', () => {
  const { v, vor } = mitUhr(null);
  assert.match(v.text(v.stand(0.5)), /^Lädt im Hintergrund … \d+ %$/); for (const [n, d] of [...VOR, ...VORAB]) { vor(d); v.marke(n); }
  assert.equal(v.text(v.stand()), 'Alles vorgeladen'); vor(300); v.marke('klick'); const s = v.stand(); assert.ok(s.prozent > 50, 'das Vorgeladene zählt: ' + s.prozent); assert.match(v.text(s), /^\d+ % · noch ca\. \d+ s$/); assert.ok(s.rest < 60, 'die Bedenkzeit zählt nicht: ' + s.rest);
});
test('gemeldete Anteile und geladene Dateien bewegen den Balken innerhalb eines Schritts; gemerkte Dauern gelten', () => {
  const { v } = mitUhr({ vshader: 100, unsinn: 5, rundum: -3 }); assert.equal(v.dauer.get('vshader'), 100); assert.equal(v.dauer.has('unsinn'), false); assert.equal(v.dauer.get('rundum'), 3);
  const a = v.stand(0).vorab, b = v.stand(0.5).vorab; assert.ok(b > a, 'Dateien'); for (const [n] of VOR) v.marke(n); const c = v.stand().prozent; v.teil('vshader', 0.8); assert.ok(v.stand().prozent > c + 20, 'Shader-Anteil');
});
test('luft: wartet, solange die neue Figur lädt, höchstens kurz; nach „Weiter“ nie', async () => {
  globalThis.document ??= { hidden: false };
  let los; vorrang(new Promise(r => { los = r; })); assert.equal(bedient(), true); assert.equal(shaderZugleich(), 2);
  let da = false; const p = luft(true).then(() => { da = true; }); await new Promise(r => setTimeout(r, 120)); assert.equal(da, false, 'hält an'); los(); await p; assert.equal(da, true);
  vorrang(new Promise(() => {})); eilen(); assert.equal(bedient(), false); const t0 = performance.now(); await luft(true); assert.ok(performance.now() - t0 < 60, 'keine Pause mehr'); assert.equal(shaderZugleich(), Infinity); eilen(false);
});
