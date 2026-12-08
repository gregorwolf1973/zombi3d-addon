// 0.35.2, Spielerfehler: Zäune und Fässer in Räumen, Schränke vor Türen, Zombies im Kreis vor Türen, Bots vor Kanonenlöchern, Scheiben, schwebende Büsche.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MOEBEL } from '../gemeinsam/moebelkatalog.mjs';
import { pruefeInnen, ZAEUNE } from '../../tools/innen_frei_pruefen.mjs';
import { lochPlanen, lochSetzen, loecherSchliessen } from '../gemeinsam/wandloch.mjs';
import { BotWeg } from '../server/botweg.mjs';
import { ZombieSystem } from '../server/zombies.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { scheibenEcken, SCHEIBEN } from '../gemeinsam/scheiben.mjs';
import { fussHoehe, BUSCH_EINSENKEN } from '../gemeinsam/fusshoehe.mjs';
import { BUSCH_NAMEN } from '../gemeinsam/buesche.mjs';
import { welt, WELT_ORDNER } from './hilfe.mjs';
import { ladeInnenDaten } from '../server/innendateien.mjs';

const daten = ladeInnenDaten(WELT_ORDNER), inn = welt.innen, k = welt.kollision;
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

test('Häuser und Hallen: keine Zäune (Barrikaden, Absperrungen) in den Räumen, die Kirche behält ihre Schikane', () => {
  let n = 0;
  for (const p of daten.haeuser) for (const g of [p, p.og].filter(Boolean)) for (const m of g.moebel) {
    n++;
    if (p.halle === true) continue;
    assert.ok(!ZAEUNE.includes(m.art), `${p.id}: ${m.art}`);
  }
  assert.ok(n > 8000);
  const kirche = daten.haeuser.find(p => p.halle === true);
  for (const a of ['barrikade_bretter', 'absperrung']) assert.ok(kirche.moebel.some(m => m.art === a), 'Kirche: ' + a);
});

test('Alle Häuser, beide Geschosse: nichts steht vor Türen, Treppen, Behältern und Fenstern, Fässer an der Wand, alles bleibt erreichbar', () => {
  const { verstoesse, zahl } = pruefeInnen(daten);
  assert.ok(zahl.haeuser >= 137 && zahl.geschosse >= 250 && zahl.tueren > 1100, JSON.stringify(zahl));
  const nach = {}; for (const v of verstoesse) (nach[v.art] ??= []).push(`${v.haus} ${v.text}`);
  // Behälter-Ids bleiben eindeutig (sie hängen an der Reihenfolge der Behälter-Möbel)
  const ids = daten.haeuser.flatMap(p => [...p.behaelter, ...(p.og?.behaelter ?? [])].map(b => b.id)); assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(nach, {}, JSON.stringify(nach).slice(0, 600));   // Türen, Treppen, Behälter, Fenster, Fässer, Erreichbarkeit, Zäune: kein Verstoß
  assert.ok(daten.haeuser.flatMap(p => [...p.moebel, ...(p.og?.moebel ?? [])]).filter(m => m.art === 'fass').length > 20, 'Fässer gibt es noch');
});

// Zombie in der Mitte des einen Raums, stehender Spieler (3 m hinter der Tür, 1,8 m seitlich versetzt): erreicht er ihn, und dreht er sich dabei nicht im Kreis?
const freiBei = (hk, raum, x, z) => { for (let r = 0; r <= 1.5; r += 0.25) for (let a = 0; a < 12; a++) { const px = x + Math.cos(a * 0.5236) * r, pz = z + Math.sin(a * 0.5236) * r; if (!k.blockiert(px, pz, 0.45, 0) && inn.hausAn(px, pz) === hk && inn.raumAn(hk, px, pz, 0) === raum) return [px, pz]; } return null; };
function durchTuer(t, s, h) {
  const tx = -t.nz, tz = t.nx, q = s * 1.8, hk = inn.nachNr.get(h.nr);
  const z0 = freiBei(hk, t.r2, t.x + t.nx * 3 + tx * q, t.z + t.nz * 3 + tz * q), p0 = freiBei(hk, t.r1, t.x - t.nx * 3 - tx * q, t.z - t.nz * 3 - tz * q);
  if (!z0 || !p0) return null;
  const sys = new ZombieSystem({ welt, einst: ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0 }), rnd: mulberry(7) }); sys.nachschubAn = false;
  const sp = new Map([['s0', { x: p0[0], z: p0[1], ebene: 0, anim: 'stehen', blick: 0, zielt: 0, lp: 100 }]]);
  const z = sys.spawn(z0[0], z0[1], sys.arten()[0]); z.ziel = 's0'; z.reakT = 0; z.blick = Math.atan2(p0[0] - z0[0], p0[1] - z0[1]);
  let gesamt = 0, bl = z.blick, da = false;
  for (let i = 0; i < 400; i++) {   // 20 s
    sys.schritt(0.05, sp, () => {});
    const dw = Math.atan2(Math.sin(z.blick - bl), Math.cos(z.blick - bl)); bl = z.blick; if (i >= 20) gesamt += Math.abs(dw);
    if (Math.hypot(z.x - p0[0], z.z - p0[1]) < 1.6) { da = true; break; }
  }
  return { da, kreist: gesamt > 4 * Math.PI };
}

test('Zombies gehen durch Zimmertüren: sie erreichen den Spieler im Nachbarraum und drehen sich nicht im Kreis', () => {
  let n = 0, da = 0, kreist = 0; const fehl = [];
  for (const h of inn.haeuser) {
    if (h.plan.halle) continue;
    for (const t of h.plan.tueren) if (!t.haus) for (const s of [1, -1]) {
      const r = durchTuer(t, s, h); if (!r) continue; n++; if (r.da) da++; else fehl.push(t.id); if (r.kreist) kreist++;
    }
  }
  assert.ok(n > 800, 'Stichprobe ' + n);
  assert.ok(da / n >= 0.965, `${da} von ${n} erreichen den Spieler (nicht: ${fehl.slice(0, 10)})`);   // vorher 94 %
  assert.ok(kreist / n <= 0.03, `${kreist} von ${n} drehen sich im Kreis`);                              // vorher 4,4 %
});

test('Zombies: der Weg über eine Tür springt nicht zurück, sobald die Türebene überschritten ist', () => {
  let n = 0;
  for (const h of inn.haeuser) for (const t of h.plan.tueren) {
    if (t.haus || t.r1 < 0 || t.r2 < 0 || n > 60) continue;
    const hk = inn.nachNr.get(h.nr), von = t.r1, e = { tuer: inn.tueren.get(t.id), von };
    const sv = inn.seiteVon(e.tuer, von); if (!sv) continue;
    // Zombie 0,4 m hinter der Türebene (aus Sicht von `von`), Raum noch der alte: das Ziel liegt weiter hinein, nicht vor der Tür
    const zx = t.x - sv * t.nx * 0.4, zz = t.z - sv * t.nz * 0.4, a = inn.anlauf(e, zx, zz, 0);
    assert.ok((a.x - t.x) * -sv * t.nx + (a.z - t.z) * -sv * t.nz > 0.5, `${t.id}: Ziel hinter der Tür ${JSON.stringify(a)}`); n++; void hk;
  }
  assert.ok(n > 30);
});

test('Wandloch der Kanone: das Wegraster der Bots kennt das Loch (vorher blieb das alte, geschlossene Raster), Bots gehen durch das Loch hinaus', () => {
  const bw = new BotWeg(welt);
  let gefunden = null;
  for (const h of inn.haeuser) {
    if (h.plan.halle || h.plan.lager || !h.haustuer) continue;
    for (const [wi, w] of h.plan.waende.entries()) {
      if (!w.aus || (w.oe ?? []).some(o => o[4] === 'tuer')) continue;
      const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], L = Math.hypot(dx, dz); if (L < 5) continue;
      const ux = dx / L, uz = dz / L, mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
      for (const s of [1, -1]) {
        const nx = -uz * s, nz = ux * s, aussen = [mx + nx * 3, mz + nz * 3], drin = [mx - nx * 2.2, mz - nz * 2.2];
        if (inn.hausAn(mx + nx * 0.6, mz + nz * 0.6) >= 0 || inn.hausAn(...drin) !== h.k || k.blockiert(...aussen, 0.5, 0) || k.blockiert(...drin, 0.5, 0)) continue;
        const p = lochPlanen(inn, mx + nx * 0.15, mz + nz * 0.15, 2.5); if (!p || p.hk !== h.k) continue;
        gefunden = { h, aussen, drin, p, mx, mz, nx, nz }; break;
      }
      if (gefunden) break;
    }
    if (gefunden) break;
  }
  assert.ok(gefunden, 'Außenwand gefunden');
  const { h, aussen, drin, p, mx, mz, nx, nz } = gefunden;
  inn.setzeTuer(h.haustuer.id, 0);   // Haustür zu: nur das Loch führt hinaus
  const vorher = bw.hausPfad(welt, h.k, 0, drin[0], drin[1], aussen[0], aussen[1]);   // legt das Raster ohne Loch in den Speicher
  const loch = lochSetzen(inn, p.hk, p.wi, p.u0, p.u1);
  try {
    // Weg nach draußen: führt jetzt Schritt für Schritt auf das Loch zu und durch es hindurch
    bw.hausGitter(welt, h.k, 0, true);   // Raster steht (sonst baut es in Scheiben, 0.45.0)
    let x = drin[0], z = drin[1], durch = false;
    for (let i = 0; i < 160 && !durch; i++) {
      const w = bw.hausPfad(welt, h.k, 0, x, z, aussen[0], aussen[1]); if (!w) break;
      const dx = w.x - x, dz = w.z - z, d = Math.hypot(dx, dz) || 1; [x, z] = k.bewege(x, z, x + dx / d * 0.15, z + dz / d * 0.15, 0.3, 0);
      if (Math.hypot(x - mx, z - mz) < 0.5) durch = true;
    }
    assert.ok(durch, 'der Weg führt durch das Loch: ' + [x, z].map(v => v.toFixed(1)) + ' (alt: ' + JSON.stringify(vorher) + ')');
    assert.ok(loch.aus && inn.eingang(h, aussen[0], aussen[1], drin[0], drin[1]) === loch, 'der nächste Eingang ist das Loch');
  } finally { loecherSchliessen(inn); inn.setzeTuer(h.haustuer.id, 0); welt.wegfeld?.neuBerechnen?.(loch.x, loch.z, loch.b / 2 + 2); }
  // nach dem Schließen gilt wieder die geschlossene Wand: das Raster der Bots ist neu (stand) und an der Stelle des Lochs wieder gesperrt
  const G = bw.hausGitter(welt, h.k, 0, true), i = Math.round((mx - G.x0) / G.ST), j = Math.round((mz - G.z0) / G.ST);
  assert.equal(G.blk[i * G.nz + j], 1, 'geschlossene Wand: gesperrt');
});

test('Scheiben: Front- und Heckscheibe lassen sich an das Modell anpassen (Fahrzeugrahmen, Normale nach außen)', () => {
  for (const art of Object.keys(SCHEIBEN)) for (const seite of [0, 1, 2, 3]) {
    const e = scheibenEcken(art, seite); if (!e) continue;
    assert.equal(e.ecken.length, 4);
  }
  const o = scheibenEcken('opel', 2), f = scheibenEcken('opel', 2, 0, [-1.9, -1.6]);
  assert.ok(Math.abs(f.ecken[0][2] + 1.9) < 1e-9 && Math.abs(f.ecken[2][2] + 1.6) < 1e-9, 'Fit setzt die Lage unten und oben');
  assert.notEqual(o.ecken[0][2], f.ecken[0][2]);
  assert.deepEqual(scheibenEcken('opel', 0, 0.025).ecken.map(p => p.length), [3, 3, 3, 3]);
});

test('Büsche und Bäume am Hang: der Fuß steht auf dem tiefsten Punkt unter dem Laub, große Büsche zusätzlich eingesenkt', () => {
  const hang = (x, z) => 0.5 * x;   // 27° steiler Hang nach Osten
  const y = fussHoehe(hang, 10, 0, 0.5, 0.04); assert.ok(Math.abs(y - (hang(9.5, 0) - 0.04)) < 1e-9, 'tiefster Punkt talseitig ' + y);
  assert.equal(fussHoehe(() => 3, 1, 1, 0.5, 0), 3);
  // alle großen Büsche der Welt: der Laubrand (0,34 m · Skala) schwebt nie über dem Boden
  const d = JSON.parse(fs.readFileSync(path.join(WELT_ORDNER, 'pflanzen.json'))), g = welt.gelaende, ha = (x, z) => g.hoeheAn(x, z);
  const BUSCH_H = 0.9;   // Höhe des Busch-Modells (m, Skala 1) grob; Einsenken ≥ 0,1 m
  let alt = 0, n = 0, maxAlt = 0;
  for (const [x, z, a, s] of d.p) {
    if (!BUSCH_NAMEN.includes(d.arten[a])) continue; n++;
    const neu = fussHoehe(ha, x, z, 0.34 * s, BUSCH_EINSENKEN * BUSCH_H * s), schweben = neu - Math.min(ha(x, z), ...[0, 1, 2, 3, 4, 5, 6, 7].map(q => ha(x + Math.cos(q * Math.PI / 4) * 0.34 * s, z + Math.sin(q * Math.PI / 4) * 0.34 * s)));
    assert.ok(schweben <= -0.1 * s, `Busch bei ${x},${z}: Fuß ${schweben.toFixed(3)} m über dem tiefsten Punkt`);
    const vorher = ha(x, z) - Math.min(ha(x, z), ...[0, 2, 4, 6].map(q => ha(x + Math.cos(q * Math.PI / 4) * 0.34 * s, z + Math.sin(q * Math.PI / 4) * 0.34 * s))); if (vorher > 0.05) alt++; maxAlt = Math.max(maxAlt, vorher);
  }
  assert.ok(n > 500); assert.ok(maxAlt > 0.1, 'es gibt Büsche am Hang, die vorher schwebten (' + maxAlt.toFixed(2) + ' m, ' + alt + ' über 5 cm)');
});
