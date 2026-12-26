// E11: Licht der Ego-Ansicht nach Tageszeit, Rauch- und Brandteilchen (ohne Browser), Wrackmodelle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { egoLicht } from '../gemeinsam/egolicht.mjs';
import { licht, zeitCfg } from '../gemeinsam/tageszeit.mjs';
import { WRACKS, wrackHoehe, FAHRZEUGE, WEICH } from '../gemeinsam/fahrzeuge.mjs';
import { RauchPool, Braende, ART, RAUCH_MAX, BRAND_FEUER, BRAND_RAUCH } from '../client/rauchpool.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url));
const zufall = (s = 3) => () => (s = (s * 48271) % 2147483647) / 2147483647;

test('Ego-Licht: nachts deutlich dunkler, aber nicht schwarz; Lampe und Mündungsfeuer hellen auf', () => {
  const bei = (h, zusatz = {}, abs) => { const l = licht(h, zeitCfg(), undefined, abs); return egoLicht({ hemi: l.hemiI, sonne: l.sonnenI, dunkel: l.dunkel, ...zusatz }); };
  // 0.99.291 (18.12.): die Nächte verlaufen – stockfinster ist nur jede zweite Nacht in ihrer Mitte, die erste (ohne abs) ist heller
  const finster = bei(1, {}, 49);
  assert.ok(finster.hemi + finster.sonne < 0.25 * (bei(13).hemi + bei(13).sonne), 'finstere Nacht: viel weniger'); assert.ok(finster.hemi > 0.35, 'Arme auch dann erkennbar');
  const tag = bei(13), nacht = bei(1), lampe = bei(1, { lampe: true }), blitz = bei(1, { blitz: 1 });
  assert.ok(nacht.hemi + nacht.sonne < 0.35 * (tag.hemi + tag.sonne), 'nachts viel weniger'); assert.ok(nacht.hemi > 0.35, 'Arme noch erkennbar');
  const l = licht(1, zeitCfg({ nachtDunkel: 0 })), frueher = egoLicht({ hemi: l.hemiI, sonne: l.sonnenI, dunkel: 1, nachtStaerke: 0 }); assert.ok(Math.abs(frueher.hemi - 0.93) < 1e-9, 'hell wie früher: ' + frueher.hemi);
  assert.equal(tag.hemi, licht(13, zeitCfg()).hemiI, 'tags wie die Welt'); assert.equal(bei(13, { lampe: true }).hemi, tag.hemi, 'Lampe wirkt am Tag nicht');
  assert.ok(lampe.hemi > nacht.hemi + 0.3 && lampe.hemi + lampe.sonne < tag.hemi + tag.sonne && lampe.lampenAnteil > 0);
  assert.ok(blitz.hemi > nacht.hemi + 0.5 && blitz.blitzAnteil > 0 && nacht.blitzAnteil === 0);
});

test('Kanonenrauch: große Wolke, die Sekunden steht und verweht; Grafikstufe begrenzt die Menge', () => {
  const p = new RauchPool(RAUCH_MAX, zufall()), m = [0, 2, 0];
  p.muendung(m, [0, 0, 1], 0); const alle = p.aktiv(); assert.ok(alle >= 50, 'viele Teilchen: ' + alle);
  for (let t = 0; t < 3; t += 0.05) p.schritt(0.05);
  const rauch = p.p.filter(q => q.an && q.art === ART.RAUCH); assert.ok(rauch.length >= 25, 'nach 3 s noch da: ' + rauch.length);
  const mz = rauch.reduce((s, q) => s + q.z, 0) / rauch.length; assert.ok(mz > 1 && mz < 10, 'steht vor der Mündung: ' + mz);
  assert.ok(Math.max(...rauch.map(q => RauchPool.radius(q))) > 2, 'groß');
  assert.ok(p.p.filter(q => q.an && q.art === ART.FEUER).length === 0, 'Feuerzunge nur kurz');
  for (let t = 0; t < 5; t += 0.05) p.schritt(0.05); assert.equal(p.aktiv(), 0, 'verweht');
  const klein = new RauchPool(RAUCH_MAX, zufall()); klein.menge = 0.3; klein.muendung(m, [0, 0, 1], 0); assert.ok(klein.aktiv() < alle * 0.45, 'Stufe niedrig: ' + klein.aktiv());
  for (let i = 0; i < 40; i++) klein.einschlag([0, 0, 0]); assert.equal(klein.aktiv(), klein.grenze(), 'nie mehr als die Grenze'); assert.equal(klein.p.length, RAUCH_MAX, 'keine neuen Objekte');
});

test('Brennendes Auto: Feuer rund 30 s, Rauch länger, dann Ruhe; später Beigetretene; viele Brände bleiben begrenzt', () => {
  const p = new RauchPool(RAUCH_MAX, zufall()), b = new Braende(p, zufall(9));
  b.start(1, 0, 0, 0, 0, 4.4, 1.9); const zaehle = art => p.p.filter(q => q.an && q.art === art).length;
  const bis = s => { while (b.liste.get(1) && b.liste.get(1).alter < s - 1e-6) { b.schritt(0.05, 5, 5); p.schritt(0.05); } };
  bis(10); assert.ok(zaehle(ART.FEUER) > 4 && zaehle(ART.RUSS) > 8, 'Feuer und Rauch'); assert.ok(b.licht(5, 5).s === 1);
  bis(BRAND_FEUER + 5); assert.equal(zaehle(ART.FEUER), 0, 'Feuer aus'); assert.ok(zaehle(ART.RUSS) > 5, 'raucht weiter'); assert.equal(b.licht(5, 5), null);
  bis(BRAND_RAUCH + 1); assert.equal(b.liste.size, 0); for (let t = 0; t < 8; t += 0.05) p.schritt(0.05); assert.equal(p.aktiv(), 0);
  b.start(2, 0, 0, 0, 0, 4.4, 1.9, BRAND_RAUCH + 1); assert.equal(b.liste.size, 0, 'zu alt');
  b.start(3, 0, 0, 0, 0, 4.4, 1.9, 60); b.schritt(0.1, 0, 0); assert.equal(zaehle(ART.FEUER), 0, 'mit Alter 60 s nur Rauch');
  for (let i = 0; i < 30; i++) b.start(10 + i, i * 3, 0, 0, 0, 4.4, 1.9);
  for (let t = 0; t < 8; t += 0.05) { b.schritt(0.05, 0, 0); p.schritt(0.05); } assert.ok(p.aktiv() <= RAUCH_MAX);
  b.stopp(10); assert.ok(!b.liste.has(10));
});

test('Wrackmodelle: vorhanden, klein, Maße passen zur Deckungshöhe, Namensnennung', () => {
  for (const w of WRACKS) {
    const datei = path.join(hier, '../client/modelle/fahrzeuge', w.datei + '.glb'), buf = fs.readFileSync(datei); assert.ok(buf.length < 200 * 1024, w.datei + ' ' + buf.length);
    const j = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString()); assert.equal(j.meshes.length, 1, 'ein Auto je Datei');
    const n = j.nodes.find(k => k.mesh !== undefined), p = j.accessors[j.meshes[0].primitives[0].attributes.POSITION], sk = n.scale ?? [1, 1, 1];
    const masse = [0, 1, 2].map(i => (p.max[i] - p.min[i]) * sk[i]).sort((x, y) => x - y);   // Höhe < Breite < Länge (Achsen je nach Knotendrehung)
    assert.ok(Math.abs(masse[0] / masse[2] - w.h) < 0.01, 'Höhe/Länge ' + masse[0] / masse[2]);
  }
  for (const art of Object.keys(WEICH)) for (const k of [0, 1]) { const h = wrackHoehe(art, k, true), H = FAHRZEUGE[art].h; assert.ok(h > H * 0.75 && h < H, art + ' ' + h); }   // 26.12.: jedes Auto verbrennt in eigener Form, der Transporter bleibt hoch
  assert.match(fs.readFileSync(path.join(hier, '../CREDITS.md'), 'utf8'), /Burned-out Cars.*Renafox.*CC BY 4\.0/);
});
