// 17.12. Gregor: „Gebäude, die innen nicht ausgestaltet sind, haben dennoch Fenster, wenn ich die zerschieße, ist es dahinter einfach schwarz“ → Vorschlag 2 (sein „ja“): hinter den Fenstern
// der Gewerbebauten liegen passende Räume mit Tiefe. Hier (reine Logik, tests/gewerberaum.test.mjs): welcher Raum liegt hinter welchem Fenster? Alle Fenster eines Raums bekommen
// denselben Raum (gleiche Wände, gleiche Saat) – wer am Haus entlanggeht, sieht durch jedes Fenster dieselben Regale. Gezeichnet wird im Glas-Shader (client/gewerbezimmer.mjs).
import { imPolygon } from './kollision.mjs';
import { SONDERHAEUSER } from './sonderhaeuser.mjs';
import { hash01 } from './front.mjs';
import { istHalle, SAAT } from './fassaden.mjs';
import { FELD_VOR } from './fensterband.mjs';

export const RAUMART = { buero: 1, lager: 2, werkstatt: 3, maschinen: 4 };
// Schild der Halle (gemeinsam/fassaden.mjs FIRMEN): Metallbau, Spedition, Schreinerei, Baustoffe, Kältetechnik, Druckerei, Lagerhaus, Elektrotechnik
const VON_FIRMA = ['maschinen', 'lager', 'maschinen', 'lager', 'werkstatt', 'maschinen', 'lager', 'maschinen'];
export const RAUM = { tiefMax: 14, bueroTief: 5.2, bueroBreit: 7.5, bruestung: 1.3, bruestungWerk: 0.9, hoehe: 3.1, hoeheHalle: 6.5, wand: 0.25, kfzTief: 5.2, kfzBreit: 6 };

export function raumArt(nr, h) {
  if (!h || h.kl !== 'gewerbe') return null; const s = SONDERHAEUSER[h.id]; if (s && !/^Hausfarbe/.test(s.name)) return 'buero';   // Rathaus, Schulen …: nie Regale
  if (istHalle(h)) return VON_FIRMA[Math.floor(hash01(nr, 11, SAAT) * VON_FIRMA.length)];
  const w = hash01(nr, 31, SAAT); return h.etagen >= 3 ? (w < 0.35 ? 'buero' : w < 0.66 ? 'lager' : w < 0.84 ? 'maschinen' : 'werkstatt') : w < 0.2 ? 'buero' : w < 0.6 ? 'lager' : w < 0.85 ? 'werkstatt' : 'maschinen';
}
// Strecke vom Punkt (x, z) in Richtung (dx, dz), bis der Umriss endet (auf 1 cm), höchstens max
function lauf(ring, x, z, dx, dz, max) {
  let a = 0; while (a < max && imPolygon(ring, x + dx * (a + 0.25), z + dz * (a + 0.25))) a += 0.25; if (a >= max) return max;
  let b = a + 0.25; for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (imPolygon(ring, x + dx * m, z + dz * m)) a = m; else b = m; } return a;
}
// fenster: [{ x, y (Unterkante), z, yaw, b, h }]; hausVon: Hausnummer je Fenster (gemeinsam/nachtlicht.mjs fensterHaeuser); info, grund: Weltdaten
// → { raum: Float32 4 je Fenster (linke Raumwand ab Fenstermitte (m, ≤ 0), Breite, Tiefe, Raumart + Saat 0..1; alles 0 = Wohnzimmer), hoch: Float32 2 je Fenster (Boden unter der Fensterunterkante ≤ 0, Raumhöhe) }
export function raeumePlanen(fenster, hausVon, info, grund, ab = Infinity) {   // ab: ab dieser Nummer Felder der Fensterbänder (gemeinsam/fensterband.mjs), sie sitzen FELD_VOR vor der Wand
  const raum = new Float32Array(Math.max(1, fenster.length) * 4), hoch = new Float32Array(Math.max(1, fenster.length) * 2), waende = new Map();
  fenster.forEach((f, i) => {
    const nr = hausVon[i], art = raumArt(nr, info?.[nr]), ring = grund?.[nr]; if (!art || !ring?.length) return;
    const ex = Math.cos(f.yaw), ez = -Math.sin(f.yaw), nx = Math.sin(f.yaw), nz = Math.cos(f.yaw), d = f.x * nx + f.z * nz - (i >= ab ? FELD_VOR : 0), u = f.x * ex + f.z * ez;
    const x = f.x - nx * (i >= ab ? 0.4 + FELD_VOR : 0.4), z = f.z - nz * (i >= ab ? 0.4 + FELD_VOR : 0.4); if (!imPolygon(ring, x, z)) return;
    const e = { i, f, u, u0: u - lauf(ring, x, z, -ex, -ez, 60), u1: u + lauf(ring, x, z, ex, ez, 60), tief: 0.4 + lauf(ring, x, z, -nx, -nz, 40) };
    const k = nr + ',' + Math.round(Math.cos(f.yaw) * 25) + ',' + Math.round(Math.sin(f.yaw) * 25), m = waende.get(k) ?? waende.set(k, []).get(k); let w = m.find(w => Math.abs(w.d - d) < 0.25 && Math.abs(w.y - f.y) < 0.4); if (!w) m.push(w = { nr, art, d, y: f.y, l: [] }); w.l.push(e);
  });
  let w = 0;
  for (const { nr, art: haus, l } of [...waende.values()].flat()) {
    w++; l.sort((a, b) => a.u - b.u); const h = info[nr]; let art = haus;
    // ein Haus hat nicht nur Lager: an manchen Wänden Büros (nie umgekehrt bei Sonderhäusern)
    if (art !== 'buero' && hash01(nr, 40 + w % 7, SAAT) < (istHalle(h) ? 0.18 : 0.3)) art = 'buero';
    const gruppen = [];
    for (const e of l) {
      const g = gruppen[gruppen.length - 1], voll = art === 'buero' && g && (e.u - g.l[0].u > RAUM.bueroBreit - 2 || g.l.length >= 1 + Math.floor(hash01(nr, 60 + gruppen.length, SAAT) * 3));
      if (g && !voll && e.u0 < g.l[0].u && e.u1 > g.l[0].u) g.l.push(e); else gruppen.push({ l: [e] });
    }
    gruppen.forEach((g, gi) => {
      let u0 = Math.max(...g.l.map(e => e.u0)) + RAUM.wand, u1 = Math.min(...g.l.map(e => e.u1)) - RAUM.wand, tief = Math.min(...g.l.map(e => e.tief)) - RAUM.wand, a = art;
      const vor = gruppen[gi - 1]?.l.at(-1), nach = gruppen[gi + 1]?.l[0], erst = g.l[0], letzt = g.l.at(-1), halb = e => e.f.b / 2 + 0.12;
      if (vor && vor.u > u0) u0 = Math.min((vor.u + erst.u) / 2 + 0.08, erst.u - erst.f.b / 2); if (nach && nach.u < u1) u1 = Math.max((letzt.u + nach.u) / 2 - 0.08, letzt.u + letzt.f.b / 2);
      u0 = Math.min(u0, erst.u - halb(erst)); u1 = Math.max(u1, letzt.u + halb(letzt));
      if (a === 'buero') { u0 = Math.max(u0, erst.u - 3.2); u1 = Math.min(u1, letzt.u + 3.2); tief = Math.min(tief, RAUM.bueroTief); }
      if (a === 'werkstatt' && (tief < RAUM.kfzTief || u1 - u0 < RAUM.kfzBreit)) a = 'maschinen';
      tief = Math.max(2.2, Math.min(RAUM.tiefMax, tief)); const halle = a !== 'buero' && h.etagen <= 2;
      const boden = y => -Math.max(0.75, Math.min(a === 'buero' ? 0.95 : a === 'lager' ? RAUM.bruestung : RAUM.bruestungWerk, y - h.zg)), saat = 0.001 + 0.998 * hash01(nr * 16 + gi, Math.round(u0 * 4) + w * 977, SAAT + 9);
      for (const e of g.l) {
        const b = boden(e.f.y), H = halle ? Math.max(e.f.h - b + 0.5, Math.min(RAUM.hoeheHalle, (h.hf ?? 5) - 0.6 - (e.f.y + b - h.zg))) : Math.max(RAUM.hoehe, e.f.h - b + 0.25);
        raum.set([u0 - e.u, u1 - u0, tief, RAUMART[a] + saat], e.i * 4); hoch.set([b, H], e.i * 2);
      }
    });
  }
  return { raum, hoch };
}
