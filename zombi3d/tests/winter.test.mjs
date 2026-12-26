// 26.12. Viertes Gebiet Wetrowsk: Bora-Sturm (gemeinsam/wetter.mjs), Drohnenpause (server/tageszeit.mjs stuermt), Schneedecke im Material (client/schnee.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sturm, wetterZustand, windGrund, windMitBoe, BORA, WIND_BORA } from '../gemeinsam/wetter.mjs';
import { Tageszeit } from '../server/tageszeit.mjs';
import { DrohnenSystem } from '../server/drohne.mjs';
import { FeindDrohnen } from '../server/feinddrohnen.mjs';
import { verschneit, schneeEinbauen } from '../client/schnee.mjs';

test('Bora: je Fenster ein Sturm von 3–5 Minuten, davor Ruhe, ohne Sprung; nur im Winterlevel', () => {
  const tag = 45, h = s => s * 24 / (tag * 60);
  for (const saat of [1, 77, 9001]) for (let f = 0; f < 6; f++) {
    let an = 0, mx = 0, alt = null;
    for (let s = f * BORA.fenster; s < (f + 1) * BORA.fenster; s++) {
      const S = sturm(h(s + 0.01), { tagMinuten: tag, saat }); if (S > 0.01) an++; mx = Math.max(mx, S);
      if (alt !== null) assert.ok(Math.abs(S - alt) < 0.06, 'wächst ohne Sprung'); alt = S;
      if (s - f * BORA.fenster < BORA.ruhe) assert.equal(S, 0, 'Ruhe vor dem Sturm');
    }
    assert.ok(an >= BORA.dauer[0] - 12 && an <= BORA.dauer[1] + 2, `Sturm dauert ${an} s`); assert.ok(mx > 0.99);
  }
  for (let q = 0; q < 200; q += 0.5) { const w = wetterZustand(q, { saat: 5, tagMinuten: tag }), b = wetterZustand(q, { saat: 5, tagMinuten: tag, bora: true }); assert.ok(!w.sturm && !w.schnee); assert.equal(b.regen, 0, 'im Winter kein Regen'); }
  const voll = wetterZustand(3, { saat: 5, bora: true, lage: 'klar', jetztS: 60 }); assert.ok(voll.sturm > 0.99 && voll.nebel >= BORA.nebel - 1e-9 && voll.b > 0.9, '„Schauer jetzt“ ruft den Sturm');
  const v = Math.hypot(...windGrund(3, voll, 5, 'bora')), ruhig = Math.hypot(...windGrund(3, { b: 0.4, sturm: 0 }, 5, 'bora')); assert.ok(v > ruhig + 8, `${v.toFixed(1)} statt ${ruhig.toFixed(1)} m/s`); assert.ok(Math.hypot(...windMitBoe(windGrund(3, voll, 5, 'bora'), 1, 'bora')) <= WIND_BORA.max + 1e-9);
});

test('Im Schneesturm sieht der Feind nicht weit und keine Drohne hebt ab', () => {
  let t = 0; const einst = { level: 'wetrowsk', zeit: { tagMinuten: 45, startStunde: 12 } }, z = new Tageszeit(einst, () => t); z.saat = 3; z.wetterLage('klar'); t = 1000;
  assert.equal(z.stuermt(), false); const weit = z.weltSicht(); z.schauerJetzt(); t += 40000; assert.equal(z.stuermt(), true); const nah = z.weltSicht(); assert.ok(nah < 0.45 * weit, `Sicht ${nah.toFixed(0)} statt ${weit.toFixed(0)} m`);
  const g = new Tageszeit({ ...einst, level: 'geretsried' }, () => t); g.schauerJetzt(); t += 40000; assert.equal(g.stuermt(), false, 'anderswo nur ein Regenschauer');
  z.schauerJetzt(); t += 40000; const meldung = [], l = { x: 0, z: 0, ebene: 0, ml: {} };
  const raum = { zeit: z, lauf: new Map([['a', l]]), onMessage() {}, clientSenden: (s, a, m) => meldung.push(m), einst: { spielart: { art: 'gefecht' } }, welt: { gelaende: { tg: null, hoeheAn: () => 0, terrainAn: () => 0 }, innen: null, kollision: {} } };
  const D = Object.create(DrohnenSystem.prototype); Object.assign(D, { raum }); Object.defineProperty(D, 'krieg', { value: true }); D.stand = () => 3;
  assert.equal(D.start('a', 'fpv'), false); assert.match(meldung.at(-1), /Schneesturm/);
  const F = new FeindDrohnen(raum), q = F.start({ x: 0, z: 0 }, 5); F.schritt(1); assert.equal(q.warte, 5, 'die nächste Feinddrohne wartet den Sturm ab'); t += 200000; assert.equal(z.stuermt(), false); F.schritt(1); assert.equal(q.warte, 4);
});

test('Schneedecke: eigene Shaderänderungen und Schlüssel bleiben, der Schnee kommt genau einmal dazu; ohne Winter unverändert', () => {
  const quelle = { lambert: '#include <common>\nvoid main() {\n#include <lights_lambert_fragment>\n}', basis: '#include <common>\nvoid main() {}' }, neu = o => ({ userData: {}, onBeforeCompile() {}, customProgramCacheKey: undefined, ...o });
  const a = neu(); delete a.customProgramCacheKey; const vorher = a.onBeforeCompile; assert.equal(verschneit(a, {}, false), a); assert.equal(a.onBeforeCompile, vorher, 'andere Level: nichts geändert');
  const m = neu({ onBeforeCompile: sh => { sh.ruf.push('eigen'); } }); delete m.customProgramCacheKey; verschneit(m, { menge: 0.8 }, true); const kette = m.onBeforeCompile, schl = m.customProgramCacheKey; verschneit(m, {}, true);
  m.onBeforeCompile = sh => { sh.ruf.push('danach'); kette(sh); }; m.customProgramCacheKey = () => 'neu|' + schl();   // so hängen sich andere Module später an
  for (let i = 0; i < 2; i++) { const sh = { ruf: [], fragmentShader: quelle.lambert }; m.onBeforeCompile(sh); assert.deepEqual(sh.ruf, ['danach', 'eigen']); assert.equal(sh.fragmentShader.split('float zsN(').length - 1, 1); assert.ok(sh.fragmentShader.indexOf('zs = smoothstep') < sh.fragmentShader.indexOf('#include <lights_lambert_fragment>')); }
  assert.match(m.customProgramCacheKey(), /^neu\|.*\|schnee0\.8,0\.35$/s); assert.equal(schneeEinbauen({ fragmentShader: quelle.basis }), false, 'ohne Lichtrechnung kein Schnee');
  for (const o of [{ isShaderMaterial: true }, { isMeshBasicMaterial: true }, { transparent: true }, { userData: { keinSchnee: true } }]) { const x = neu(o), f = x.onBeforeCompile; verschneit(x, {}, true); assert.equal(x.onBeforeCompile, f); }
});
