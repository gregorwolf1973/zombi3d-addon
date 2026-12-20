// 20.12. Gregor: „Soldaten sollen unter Beschuss Deckung in den Gräben suchen, außer es gibt einen Kampfstand oder eine Hauswand; wenn es nichts gibt, dann natürlich in den Graben.“
// Rangfolge in server/gegner_deckung.mjs: Kampfstand > Haus/Mauer > Grabenpunkt (Tiefe ≥ 1 m, bis 20 m) > Auto/Baum/Busch. Geretsried (ohne Erdwerke) bleibt wie vorher.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import { ladeWelt } from '../server/welt.mjs';
import { deckungSuchen, grabenGedeckt, GRABEN_R } from '../server/gegner_deckung.mjs';
import { zombieGehen } from '../server/zombie_ki.mjs';
import { mulberry, welt as geretsried } from './ki_hilfe.mjs';
const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), k = w.kollision, ew = k.erdwerke;
const O = { min: 8, max: 120, wunsch: 40, radius: 11, grabenR: GRABEN_R };

// Schützengraben-Abschnitt mit Mitte m und Normale n (zur Feindseite); Feind 40 m davor
function fall(s, ab = 5) {
  const m = [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];
  return { m, soldat: { x: m[0] - s.n[0] * ab * 0 - s.u[0] * 0 + s.n[0] * 0 - s.n[0] * ab, z: m[1] - s.n[1] * ab, ebene: 0 }, feind: { x: m[0] + s.n[0] * 40, z: m[1] + s.n[1] * 40, e: 0 } };
}
const grabenAbschn = () => ew.T.abschnitte.filter(s => s.linie.pr.holz === true && s.L > 8 && Math.max(Math.abs(s.a[0]), Math.abs(s.a[1])) < k.r.halb - 40);
const offen = (p, gef) => !!p && k.sichtfrei(gef.x, gef.z, p.x, p.z, 0, 0);

test('Kein Haus: der Soldat nahe am Graben sucht den Grabenpunkt, erreicht ihn und ist dort vor dem Feind verdeckt', () => {
  let n = 0, hoch = 0;
  for (const s of grabenAbschn()) {
    const { soldat, feind } = fall(s, 6);
    if (k.blockiert(soldat.x, soldat.z, 0.45, 0)) continue;
    const ohne = deckungSuchen(soldat, feind, k, mulberry(5), { ...O, graben: false });
    if (ohne && ohne.voll) continue;   // dort gibt es ein Haus o. Ä. – das prüft der Haus-Test
    const p = deckungSuchen(soldat, feind, k, mulberry(5), O); if (!p?.graben || p.stand) continue;
    n++;
    assert.ok(ew.drin(p.x, p.z), 'Grabenpunkt liegt im Graben'); assert.ok(ew.boden(p.x, p.z) - ew.flaeche(p.x, p.z).h >= 1, 'Tiefe ≥ 1 m');
    assert.ok(grabenGedeckt(k, feind, p), 'verdeckt');
    const z = { x: soldat.x, z: soldat.z, ebene: 0 }, ctx = { kollision: k };
    for (let t = 0; t < 400 && Math.hypot(p.x - z.x, p.z - z.z) > 0.5; t++) zombieGehen(z, Math.atan2(p.x - z.x, p.z - z.z), 0.2, ctx);
    if (Math.hypot(p.x - z.x, p.z - z.z) <= 0.5) hoch++;
    if (n >= 12) break;
  }
  assert.ok(n >= 5, 'Fälle ' + n); assert.ok(hoch >= n - 1, `erreicht ${hoch} von ${n}`);
});

test('Kampfstand in Reichweite: er wird gewählt, vor Graben und Haus', () => {
  let n = 0;
  for (const t of ew.T.taschen) {
    const blick = t.blick ?? 0, feind = { x: t.x + Math.sin(blick) * 40, z: t.z + Math.cos(blick) * 40, e: 0 };
    const soldat = { x: t.x - Math.sin(blick) * 7 + Math.cos(blick) * 3, z: t.z - Math.cos(blick) * 7 - Math.sin(blick) * 3, ebene: 0 };
    if (!grabenGedeckt(k, feind, t)) continue;
    const p = deckungSuchen(soldat, feind, k, mulberry(2), O); if (!p) continue;
    n++; assert.ok(p.stand, `Stand bei ${t.x.toFixed(0)}/${t.z.toFixed(0)}: gewählt ${p.x.toFixed(1)}/${p.z.toFixed(1)} stand=${p.stand}`); assert.ok(ew.T.taschen.some(q => Math.hypot(p.x - q.x, p.z - q.z) < 0.01), "ist ein Kampfstand");
  }
  assert.ok(n >= 3, 'Kampfstände geprüft ' + n);
});

test('Hauswand nah: Haus vor Graben; Haus weit weg: Graben vor Haus', () => {
  const s = grabenAbschn().find(q => { const { soldat } = fall(q, 6); return !k.blockiert(soldat.x, soldat.z, 0.45, 0) && !deckungSuchen(soldat, fall(q, 6).feind, k, mulberry(5), { ...O, graben: false })?.voll && deckungSuchen(soldat, fall(q, 6).feind, k, mulberry(5), O)?.graben === true && !deckungSuchen(soldat, fall(q, 6).feind, k, mulberry(5), O).stand; });
  const { m, soldat, feind } = fall(s, 6);
  // künstliche Wand quer zur Schussrichtung, wand m hinter dem Soldaten (vom Feind weg gesehen: dahinter ist er verdeckt)
  const wand = abst => { const dx = feind.x - soldat.x, dz = feind.z - soldat.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, cx = soldat.x + ux * abst, cz = soldat.z + uz * abst, px = -uz * 3.5, pz = ux * 3.5;
    const ax = cx - px, az = cz - pz, bx = cx + px, bz = cz + pz;
    return Object.assign(Object.create(k), { sichtfrei(x0, z0, x1, z1, e0 = 0, e1 = e0) {
      const d1x = x1 - x0, d1z = z1 - z0, d2x = bx - ax, d2z = bz - az, den = d1x * d2z - d1z * d2x; if (Math.abs(den) > 1e-9) { const t = ((ax - x0) * d2z - (az - z0) * d2x) / den, u = ((ax - x0) * d1z - (az - z0) * d1x) / den; if (t > 0 && t < 1 && u > 0 && u < 1) return false; }
      return k.sichtfrei(x0, z0, x1, z1, e0, e1); } }); };
  const nah = deckungSuchen(soldat, feind, wand(3), mulberry(5), O);
  assert.ok(nah && !nah.graben && nah.voll, 'Wand 3 m vor dem Soldaten: Haus/Mauer gewählt'); 
  const fern = deckungSuchen(soldat, feind, wand(60), mulberry(5), { ...O, radius: 14 });
  assert.ok(fern?.graben, 'ohne Wand in Reichweite: Graben');
  assert.ok(m);
});

test('Geretsried (ohne Erdwerke) und graben:false liefern dieselbe Deckung wie vorher', () => {
  const kg = geretsried.kollision; assert.ok(!kg.erdwerke || !kg.erdwerke.T?.abschnitte.length);
  for (let i = 0; i < 20; i++) {
    const z = { x: -20 + i * 7, z: 10 + i * 3, ebene: 0 }, g = { x: z.x + 40, z: z.z + 25, e: 0 };
    assert.deepEqual(deckungSuchen(z, g, kg, mulberry(i), { min: 8, max: 120, wunsch: 40, radius: 14 }), deckungSuchen(z, g, kg, mulberry(i), { min: 8, max: 120, wunsch: 40, radius: 14, graben: false }));
  }
});

test('Grabenpunkt mit Guckpunkt: nah (≤ 6 m), im Graben, stehendes Auge sieht über die Kante; der Platz selbst bleibt verdeckt', () => {
  let mit = 0, ohne = 0;
  for (const s of grabenAbschn()) {
    const { soldat, feind } = fall(s, 6);
    if (k.blockiert(soldat.x, soldat.z, 0.45, 0)) continue;
    const p = deckungSuchen(soldat, feind, k, mulberry(5), O); if (!p?.graben || p.stand) continue;
    assert.ok(grabenGedeckt(k, feind, p), 'Platz geduckt verdeckt');
    if (!p.guck) { ohne++; continue; }
    mit++;
    const g = p.guck, a = { x: feind.x, y: ew.flaeche(feind.x, feind.z).h + 1.55, z: feind.z };
    assert.ok(Math.hypot(g.x - p.x, g.z - p.z) <= 6.01 && Math.hypot(g.x - p.x, g.z - p.z) >= 0.5, 'Guckpunkt nah');
    assert.ok(ew.drin(g.x, g.z) || ew.T.taschen.some(t => Math.hypot(t.x - g.x, t.z - g.z) < 0.01), 'Guckpunkt im Graben/Kampfstand');
    assert.ok(!ew.verdeckt(a, { x: g.x, y: ew.flaeche(g.x, g.z).h + 1.55, z: g.z }), 'stehendes Auge sieht hinaus');
  }
  assert.ok(mit >= 1, `Fälle mit Guckpunkt ${mit} (ohne ${ohne})`);
});
