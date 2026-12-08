// Welche Häuser welche Geheimnisse bekommen (P7): aus den Stellen in innen.json, fest nach Haus-Id sortiert (alle Spieler und jeder Neustart gleich), die
// Mengen kommen aus der Verwaltung. Ids sind stabil, damit Gefundenes beim Ändern der Mengen gefunden bleibt.
import { hashText } from './zufall.mjs';
import { ZETTEL } from './geschichte.mjs';
import { GESCHOSS_H } from './innenplan.mjs';

export const GEHEIM_REICH = { zettel: 1.35, stueck: 1.35, schluessel: 1.35, diele: 0.9, regal: 0.85, tuer: 1.5 };
export const GEHEIM_HINWEIS = { zettel: 'E: Zettel lesen', stueck: 'E: Andenken einstecken', schluessel: 'E: Schlüssel nehmen', diele: 'E: Lose Diele anheben', regal: 'E: Hinter dem Regal nachsehen', tuer: 'E: Verschlossene Tür' };

// cfg = { an, zettel, andenken, regale, dielen, schloesser }. Ergebnis: [{ id, art, x, y, z, ebene, haus, nr?, tuer?, kiste? }]
export function geheimVerteilung(innen, cfg) {
  if (!innen || !cfg?.an) return [];
  const stellen = innen.haeuser.flatMap((h, k) => (h.plan.halle ? [] : [[h.plan, 0, ''], [h.plan.og, 1, 'o']]).filter(e => e[0]?.geheim).map(([g, ebene, o]) => ({ g: g.geheim, ebene, o, h, k })));
  const waehle = (art, n) => {   // höchstens eine Stelle je Haus und Art
    const haeuser = new Set(), aus = [];
    for (const s of stellen.filter(s => s.g[art]).sort((a, b) => hashText(a.h.plan.id + a.o + art) - hashText(b.h.plan.id + b.o + art))) {
      if (aus.length >= n) break; if (haeuser.has(s.k)) continue; haeuser.add(s.k); aus.push(s);
    }
    return aus;
  };
  const liste = [], basis = (s, art) => ({ id: `g${art[0]}${s.h.nr}${s.o}`, art, ebene: s.ebene, haus: s.k });
  const punkt = (s, p) => ({ x: p[0], y: p[1], z: p[2] });
  for (const s of waehle('schloss', cfg.schloesser)) {
    const q = s.g.schloss, t = innen.tueren.get(q.tuer); if (!t) continue;
    const tuer = { ...basis(s, 'tuer'), x: t.x, y: 0, z: t.z, tuer: q.tuer, raum: q.raum + (s.ebene ? 100 : 0), nx: t.nx, nz: t.nz, kiste: q.kiste };
    liste.push(tuer, { ...basis(s, 'schluessel'), id: 'gk' + s.h.nr + s.o, ...punkt(s, q.schluessel), fuer: tuer.id });
  }
  // Zettel: die Seiten der Geschichte der Reihe nach auf die gewählten Häuser verteilt
  waehle('zettel', Math.min(cfg.zettel, ZETTEL.length)).forEach((s, i) => liste.push({ ...basis(s, 'zettel'), ...punkt(s, s.g.zettel), nr: i }));
  for (const s of waehle('stueck', cfg.andenken)) liste.push({ ...basis(s, 'stueck'), id: 'ga' + s.h.nr + s.o, ...punkt(s, s.g.stueck) });
  for (const s of waehle('diele', cfg.dielen)) liste.push({ ...basis(s, 'diele'), x: s.g.diele[0], y: 0, z: s.g.diele[1] });
  for (const s of waehle('regal', cfg.regale)) liste.push({ ...basis(s, 'regal'), x: s.g.regal.x, y: 0, z: s.g.regal.z, w: s.g.regal.w });
  // yw = Höhe in der Welt (zum Zeichnen)
  return liste.map(e => ({ ...e, yw: Math.round((innen.haeuser[e.haus].plan.yf + e.ebene * GESCHOSS_H + (e.y ?? 0)) * 1000) / 1000 }));
}
