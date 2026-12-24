// 21.12. Was der Spieler als dichte Wolke sieht, muss auch der Server sperren (und umgekehrt): die echten Teilchen des Clients (client/rauchpool.mjs, truemmer.mjs, rauch.mjs) werden gerechnet,
// ihre Durchlässigkeit in Augenhöhe mit nebelSperrt verglichen. Ändert jemand Größe oder Dauer einer Wolke nur auf einer Seite, wird dieser Test rot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { mulberry } from './ki_hilfe.mjs';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
const { RauchPool, ART } = await import('../client/rauchpool.mjs'), mit = (m, f) => Object.values(m).find(v => typeof v === 'function' && v.prototype?.[f]);
const Truemmer = mit(await import('../client/truemmer.mjs'), 'wolken'), Rauch = mit(await import('../client/rauch.mjs'), 'nebelSchritt');
const { nebelSperrt, WIND, QUALM } = await import('../gemeinsam/nebel.mjs'), { Qualm } = await import('../server/qualm.mjs');
const TAG = { [ART.RAUCH]: 1.45, [ART.NEBEL]: 1.7, [ART.RUSS]: 1.3, [ART.ERDE]: 1.2, [ART.DUNST]: 1.25 }, QUER = [-14, -10, -7, -4, -2, 0, 2, 4, 7, 10, 14, 18], AUGE = 1.45, N = 4;
// Anteil Licht, der auf der Linie z = quer (Augenhöhe) durch alle Ballen kommt
const durch = (p, quer) => { let t = 1; for (const q of p.p) { if (!q.an || q.art === ART.FEUER) continue; const d = Math.hypot(q.z - quer, q.y - AUGE) / RauchPool.radius(q); if (d < 1) t *= 1 - Math.min(0.97, RauchPool.alpha(q) * (q.art === ART.STAUB || q.art === ART.DUNST ? 0.72 : 1) * (TAG[q.art] ?? 1)) * Math.min(1, (1 - d) * 1.6); } return t; };
function vergleiche(name, zeiten, start, je, sperrt) {
  const S = zeiten.map(() => QUER.map(() => 0)), alt = Math.random; Math.random = mulberry(5);
  try { for (let n = 0; n < N; n++) { const p = new RauchPool(), o = start(p); let t = 0; for (let i = 0; i < zeiten.length;) { je?.(o, 0.1); p.schritt(0.1, ...WIND); t += 0.1; if (t >= zeiten[i] - 1e-6) { QUER.forEach((q, k) => { S[i][k] += durch(p, q) / N; }); i++; } } } } finally { Math.random = alt; }
  let falsch = 0, n = 0; const wo = [];
  zeiten.forEach((t, i) => QUER.forEach((q, k) => { const v = S[i][k], zu = sperrt(t, q); if (v < 0.03 || v > 0.9) { n++; if (zu !== v < 0.5) { falsch++; wo.push(`${t} s/${q} m: ${Math.round(v * 100)} % ${zu ? 'gesperrt' : 'frei'}`); } } }));
  console.log(`${name}: ${n - falsch}/${n} gleich${wo.length ? ' – ' + wo.join(', ') : ''}`); assert.ok(n > 30 && falsch <= n * 0.08, `${name}: ${wo.join(', ')}`);
}
for (const s of [1, 2, 3]) test(`Einschlag Stärke ${s}: gezeichneter Staub = Sichtsperre`, () => {
  let uhr = 0; const Q = new Qualm({}, () => uhr); Q.staub(0, 0, s);
  vergleiche('Stärke ' + s, [1, 3, 7, 13, 20, 28, 35, 54], p => { Truemmer.prototype.wolken.call({ fahrK: { rauch: { pool: p } } }, [0, 0, 0], s, 0, Math.random); return p; }, null, (t, q) => { uhr = t * 1000; Q.bis = -Infinity; return nebelSperrt([], -40, q, 40, q, Q.liste()); });
});
test('Rauchgranate: gezeichneter Nebel = Sichtsperre', () => vergleiche('Rauchgranate', [1, 2, 4, 8, 14, 22, 30, 37], p => Object.assign(Object.create(Rauch.prototype), { pool: p, nebelListe: [{ p: [0, 0, 0], t: 0, n: 0, w: WIND }] }), (o, dt) => o.nebelSchritt(dt), (t, q) => nebelSperrt([{ x: 0, z: 0, t, w: WIND }], -40, q, 40, q)));
test('Trommelfeuer: höchstens so viele Wolken, wie der Client zeichnen kann', () => {
  const Q = new Qualm({}, () => 5000); for (let i = 0; i < 30; i++) Q.staub(i * 50, 0, 3); const L = Q.liste(); assert.ok(L.length <= Math.ceil(QUALM.staub.vorrat / QUALM.staub[3].n), `${L.length} Wolken`); assert.ok(L.some(q => Math.abs(q.x - 29 * 50) < 5), 'die jüngste ist dabei');
});
