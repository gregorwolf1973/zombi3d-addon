// Mögliche Stellen für Geheimnisse (P7) in einem Geschoss, beim Erzeugen von innen.json berechnet (fester Zufall je Haus): Zettel und Andenken auf Möbeln
// oder am Boden, lose Diele, Nische hinter einem Regal, ein Zimmer, das sich abschließen lässt (nur eine Tür, nichts Wichtiges nur durch dieses erreichbar),
// mit Platz für den Vorrat darin und für den Schlüssel anderswo im Haus. Welche Häuser wirklich etwas bekommen, entscheidet gemeinsam/geheimverteilung.mjs.
import { MOEBEL } from './moebelkatalog.mjs';
import { stueck } from './innenstuecke.mjs';
import { mulberry32, hashText } from './zufall.mjs';

const ABLAGE = new Set(['esstisch', 'couchtisch', 'kommode', 'nachttisch', 'schreibtisch', 'werkbank', 'fernsehschrank', 'kschrank']);
const r3 = v => Math.round(v * 1000) / 1000;

// k = { plan, gestellt, raster: { nx, nz, bx0, bz0, ST }, grundBlock, stempel, flut, imRaum }
export function geheimStellen({ plan, gestellt, raster: { nx, nz, bx0, bz0, ST }, grundBlock, stempel, flut, imRaum }) {
  const rnd = mulberry32(hashText(plan.id + (plan.istOg ? '#o' : '') + '#geheim')), wahl = l => l[Math.floor(rnd() * l.length)];
  const blk = grundBlock.slice(); for (const g of gestellt) if (g.stk) stempel(blk, g.stk);
  const zellen = (reich, ri) => { const aus = []; for (let i = 0; i < nx; i += 2) for (let j = 0; j < nz; j += 2) if (reich[i * nz + j] === 1) { const x = bx0 + i * ST, z = bz0 + j * ST; if (imRaum(plan.raeume[ri], x, z)) aus.push([r3(x), r3(z)]); } return aus; };
  const da = (reich, x, z) => { const i = Math.round((x - bx0) / ST), j = Math.round((z - bz0) / ST); return i >= 0 && j >= 0 && i < nx && j < nz && reich[i * nz + j] === 1; };
  const frei = flut(blk), jeRaum = plan.raeume.map((_, ri) => zellen(frei, ri)), alle = jeRaum.flat(), aus = {};
  const abstandTuer = ([x, z]) => Math.min(9, ...plan.tueren.map(t => Math.hypot(t.x - x, t.z - z)));
  // auf einem stehenden Möbel (mit einer erreichbaren Stelle daneben), sonst am Boden
  const ablage = (reich, raeume) => {
    const m = gestellt.filter(g => ABLAGE.has(g.art) && !g.u && (!raeume || raeume.includes(g.raum)) && [1, -1].some(s => da(reich, g.x + Math.sin(g.w) * (MOEBEL[g.art].t / 2 + 0.55) * s, g.z + Math.cos(g.w) * (MOEBEL[g.art].t / 2 + 0.55) * s)));
    if (m.length && rnd() < 0.8) { const g = wahl(m), c = Math.cos(g.w), s = Math.sin(g.w), q = (rnd() < 0.5 ? -1 : 1) * MOEBEL[g.art].b * 0.28; return [r3(g.x + c * q), MOEBEL[g.art].h + 0.01, r3(g.z - s * q)]; }
    const l = raeume ? raeume.flatMap(ri => zellen(reich, ri)) : alle, weit = l.filter(p => abstandTuer(p) > 1);
    if (!weit.length) return null; const p = wahl(weit); return [p[0], 0.02, p[1]];
  };
  if (alle.length) {
    const z = ablage(frei), s = ablage(frei); if (z) aus.zettel = z; if (s && (!z || Math.hypot(s[0] - z[0], s[2] - z[2]) > 1)) aus.stueck = s;
    const diele = alle.filter(p => abstandTuer(p) > 1.4 && (!z || Math.hypot(p[0] - z[0], p[1] - z[2]) > 1.4)); if (diele.length) aus.diele = wahl(diele);
  }
  const regale = gestellt.filter(g => g.art === 'geheimregal' && !g.u).map(g => ({ g, x: r3(g.x + Math.sin(g.w) * (MOEBEL.geheimregal.t / 2 + 0.55)), z: r3(g.z + Math.cos(g.w) * (MOEBEL.geheimregal.t / 2 + 0.55)) })).filter(q => da(frei, q.x, q.z));
  if (regale.length) { const q = wahl(regale); aus.regal = { x: q.x, z: q.z, mx: q.g.x, mz: q.g.z, w: q.g.w }; }
  // Zimmer zum Abschließen: genau eine Tür, nicht der Eingangsraum, ohne Treppe
  const T = plan.treppe, kandidaten = [];
  plan.raeume.forEach((r, ri) => {
    const tueren = plan.tueren.filter(t => !t.haus && (t.r1 === ri || t.r2 === ri));
    if (ri === 0 || tueren.length !== 1 || r.flaeche < 3.5 || plan.tueren.some(t => t.haus && (t.r1 === ri || t.r2 === ri))) return;
    if (T && (imRaum(r, ...T.unten) || imRaum(r, ...T.oben) || (!plan.istOg && T.raum === ri))) return;
    const t = tueren[0], zu = blk.slice(); stempel(zu, stueck(t.x, t.z, -t.nz, t.nx, t.b / 2 + 0.03, 0.07)); const reich = flut(zu);
    if (zellen(reich, ri).length) return;   // der Raum hätte einen zweiten Zugang
    const andere = plan.raeume.map((_, i) => i).filter(i => i !== ri), innen = zellen(frei, ri).filter(p => Math.hypot(p[0] - t.x, p[1] - t.z) > 0.9);
    if (!innen.length || andere.some(i => jeRaum[i].length && !zellen(reich, i).length)) return;   // hinter diesem Zimmer läge noch eines
    const kiste = innen.sort((a, b) => Math.hypot(b[0] - t.x, b[1] - t.z) - Math.hypot(a[0] - t.x, a[1] - t.z))[0];
    const schluessel = ablage(reich, andere.filter(i => i !== 0 && zellen(reich, i).length)) ?? ablage(reich, andere);
    if (schluessel) kandidaten.push({ tuer: t.id, raum: ri, kiste, schluessel });
  });
  if (kandidaten.length) aus.schloss = wahl(kandidaten);
  return aus;
}
