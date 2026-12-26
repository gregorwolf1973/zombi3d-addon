// 23.12.2026 Gregor: „in den Häusern und Wohnungen soll in 20 % noch ein Bewohner ausharren. Er versteckt sich unterm Tisch oder duckt sich hinter eine Couch oder ein Bett.“
// Nur Krieg, Geretsried und seit 26.12. Kertsch (in Königsdorf leben die Zivilisten im Auffanglager). Die Plätze stehen in den Hausplänen (plan.bw, tools/bewohner_plaetze.mjs), der Server lost bei jedem neuen
// Spiel aus (server/bewohner.mjs) und schickt die Liste einmal: 'bwl' [[Haus-Nr., Platz-Nr., Typ, Farbe, Zustand], …]; danach nur Änderungen: 'bwz' [Haus-Nr., Zustand].
// Niemand kann sie verletzen (wie die übrigen Zivilisten). Hinter der Couch: sie rückt mit dem Couchtisch COUCH_VOR m von der Wand ab – auf Server und Client gleich.
import { stueckAus, kreisTrifft } from './innenstuecke.mjs';
import { MOEBEL } from './moebelkatalog.mjs';
import { GESCHOSS_H } from './innenplan.mjs';

export const ART = Object.freeze({ tisch: 0, couch: 1, bett: 2 }), ZUSTAND = Object.freeze({ kauert: 0, schaut: 1, flach: 2 });
export const ANTEIL = 0.2;       // dieser Anteil der bewohnbaren Häuser hat noch einen Bewohner
// 26.12. Gregor: „es gibt zu wenige Zivilisten“ – in Kertsch in mehr Häusern, in den Wohnblöcken (Treppenhaus mit Wohnungen) bis zu BLOCK.hoechstens je Haus, mindestens BLOCK.abstand m auseinander
export const ANTEIL_ORT = Object.freeze({ kertsch: 0.25, wetrowsk: 0.25 });
export const BLOCK_BEWOHNER = Object.freeze({ hoechstens: 3, abstand: 5 });
// [[Haus-Nr., Platz-Nr.], …] → Map Haus-Nr. → [Platz-Nr., …] (für Innen.bewohnerSetzen)
export const jeHaus = liste => { const m = new Map(); for (const [nr, i] of liste) (m.get(nr) ?? m.set(nr, []).get(nr)).push(i); return m; };
export const COUCH_VOR = 0.7;   // m: so weit rückt die Couch von der Wand ab
export const KOERPER = { b: 0.5, l: 0.95, lang: 1.8, arme: 0.68 };   // m: zusammengekauert Breite und Länge, flach hingelegt Länge; Breite über die Ellbogen

// Möbelstück um COUCH_VOR nach vorn (Richtung der Couch w)
export const vorgerueckt = (m, w) => ({ ...m, x: Math.round((m.x + Math.sin(w) * COUCH_VOR) * 1000) / 1000, z: Math.round((m.z + Math.cos(w) * COUCH_VOR) * 1000) / 1000 });
// Kollision eines Bewohners neben dem Bett (unter dem Tisch und hinter der Couch kommt ohnehin niemand hin)
export const bettKoerper = p => stueckAus(p[2], p[3], p[4], KOERPER.b, KOERPER.l);
export const platzVon = (plan, i) => { const p = plan?.bw?.[i]; return p ? { art: p[0], ebene: p[1], x: p[2], z: p[3], blick: p[4], mi: p[5], flach: !!p[6], ti: p[7] ?? -1 } : null; };

// Bewohner in Haus h einrichten (Innen-Haus samt Plan): Couch rücken bzw. Körper neben dem Bett; wahl = Platz-Nr. oder Liste (Wohnblock), null = wieder ausräumen. Rückgabe: true, wenn sich Möbel verschoben haben
export function einrichten(innen, h, wahl) {
  const alt = h.bewohner, liste = wahl === null ? [] : [wahl].flat(), schl = liste.join(); if ((alt?.schl ?? '') === schl) return false; let gerueckt = false;
  if (alt) { for (const [g, mi, m] of alt.zurueck) { g.moebel[mi] = m; gerueckt = true; } h.bewohner = null; }
  const zurueck = [], koerper = [];
  for (const i of liste) {
    const p = platzVon(h.plan, i); if (!p) continue;
    const g = p.ebene ? h.plan.og : h.plan;
    if (p.art === ART.couch) {   // Couch, Couchtisch und alles, was darauf steht
      const w = g.moebel[p.mi].w, fl = [p.mi, p.ti].map(i => g.moebel[i]).filter(Boolean).map(m => stueckAus(m.x, m.z, m.w, MOEBEL[m.art].b, MOEBEL[m.art].t));
      g.moebel.forEach((m, mi) => { if (mi !== p.mi && mi !== p.ti && !((m.y ?? 0) > 0.1 && fl.some(s => kreisTrifft(s, m.x, m.z, 0.01)))) return; zurueck.push([g, mi, m]); g.moebel[mi] = vorgerueckt(m, w); gerueckt = true; });
    }
    if (p.art === ART.bett) koerper.push(Object.assign(bettKoerper(h.plan.bw[i]), { mensch: true, ebene: p.ebene }));
  }
  if (liste.length) h.bewohner = { schl, zurueck, koerper };
  innen.stueckeBauen(h); if (h.plan.og) innen.moebelOben(h);
  return gerueckt;
}
export const hoeheVon = (plan, ebene) => plan.yf + ebene * GESCHOSS_H;
