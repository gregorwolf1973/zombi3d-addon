// 0.73.0 Gefecht: fliegende Panzerabwehr-Geschosse (Panzerfaust, RPG-7) samt Panzerschaden, Waffen gefallener Gegner und die Waffenlager an den Bundeswehrposten.
// Server → Client 'rk': [x, y, z Mündung, x, y, z Einschlag (cm), Flugzeit (ms)]
import { feuerSchutz } from '../gemeinsam/vorteile.mjs';
import { vonSoldat, ORT_ART } from './schuetzenort.mjs';
import { BAUM_STOSS } from '../gemeinsam/baumstoss.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { schussBahn } from '../gemeinsam/kanone.mjs';
import { FAHRNAME, FAHRZEUGE, zielSeite } from '../gemeinsam/fahrzeuge.mjs';
import { ART } from './aufklaerung.mjs';
import { GEGNER, waffeVon } from '../gemeinsam/gegner.mjs';
import { WEG } from '../gemeinsam/postenpanzer.mjs';
import { zuCm } from '../gemeinsam/regeln.mjs';
import { abstandZurHuelle } from './fahren.mjs';
import { bogenBahn, richten, SCHWERKRAFT } from '../gemeinsam/ballistik.mjs';
import { rpgAnzahl, raketenAnteil, MK_TREFFER, mkAnzahl } from '../gemeinsam/panzertreffer.mjs';
import { GESCHOSS_H } from '../gemeinsam/innenplan.mjs';

// lp: Panzerschaden, den das Fahrzeug aushält; vorn: Anteil, der von vorn durchkommt (Seite 1, hinten 1,5). Alles andere (Pkw, Lkw, Bus) zerlegt jeder Treffer.
export const PANZERUNG = { bueffel: { lp: 100, vorn: 0.2 }, leopard: { lp: 100, vorn: 0.15 }, t80: { lp: 100, vorn: 0.2 }, marder: { lp: 60, vorn: 0.5 }, boxer: { lp: 60, vorn: 0.5 }, puma: { lp: 80, vorn: 0.3 }, skyranger: { lp: 55, vorn: 0.5 }, btr82: { lp: 35, vorn: 0.8 }, buk: { lp: 25, vorn: 1 },
  haubitze: { lp: 70, vorn: 0.4 }, pzh: { lp: 70, vorn: 0.4 }, lynx: { lp: 80, vorn: 0.3 }, panzir: { lp: 25, vorn: 1 } };   // 0.78.0; ungepanzerte Lkw (Grad, Smerch, Iskander, KamAZ, P-15): ein Treffer genügt
export const HINTEN = 1.5, INSASSEN = 60;
export const AUFTRAG_KANONE = 0.4;   // 26.12. Panzerkanonen der KI gegen Fahrzeuge laufender Aufträge: die Haubitze war in Kertsch nach zwei Schüssen verloren, bevor die Spieler den Panzer bekämpfen konnten
// 0.99.12 Gregor: „Feindsoldaten mehr Beute“ – Sturmgewehre 0,3 → 0,6 (AK und G95 der Bundeswehr), dazu Kleinkram (KLEINKRAM)
export const BEUTE = { ak: { id: 'ak', chance: 0.6, mun: ['mun_gewehr', 30] }, pkm: { id: 'pkm', chance: 1, mun: ['mun_gewehr', 60] }, rpg7: { id: 'rpg7', chance: 1, mun: ['mun_rakete', 2] }, scharf: { id: 'scharf', chance: 1, mun: ['mun_gewehr', 15] },
  gewehr: { id: 'gewehr', chance: 0.6, mun: ['mun_gewehr', 30] }, mg3: { id: 'mg3', chance: 1, mun: ['mun_gewehr', 60] }, g28: { id: 'g28', chance: 1, mun: ['mun_gewehr', 20] }, akgp: { id: 'akgp', chance: 0.7, mun: ['mun_gewehr', 30], granaten: ['mun_vog25', 4] }, panzerfaust: { id: 'panzerfaust', chance: 1, mun: ['mun_rakete', 1] } };   // 0.77.0 Bundeswehr
export const LAGER = [['mg3', 1], ['mg5', 1], ['panzerfaust', 1], ['scharf', 1], ['g28', 1], ['gl40', 1], ['mun_gl40', 6], ['mun_gewehr', 60], ['mun_rakete', 4], ['splitterweste', 1], ['schutzweste', 1], ['helm', 2]];   // 0.75: Westen am Posten
const LAGER_TAKT = 45, LAGER_NAH = 8;
// Kleinkram gefallener Soldaten (beide Seiten): je Eintrag Chance, Gegenstand, Anzahl [von, bis]; 'mun' = Munition der eigenen Waffe
// Gregor 8.12.: Verband 35 % → 15 %
export const KLEINKRAM = [[0.4, 'granate', [1, 2]], [0.15, 'verband', [1, 1]], [0.45, 'mun', [10, 30]]];
// 0.99.12 Gregor: Lager am Stützpunkt (bei den Munitionskisten, server/stuetzpunkt.mjs) wie an den Posten: [Gegenstand, Anzahl, Stück]
export const STUETZ_LAGER = [['panzerfaust', 1, 2], ['mun_rakete', 6, 1], ['gl40', 1, 1], ['mun_gl40', 6, 1], ['granate', 4, 1], ['verband', 5, 1], ['mun_gewehr', 60, 1], ['mun_pistole', 30, 1]];

// Wohin trifft ein Geschoss mit Flugrichtung (dx, dz) ein Fahrzeug mit Fahrtrichtung w?
export function seiteGetroffen(w, dx, dz) {
  const c = -(dx * Math.sin(w) + dz * Math.cos(w)) / (Math.hypot(dx, dz) || 1);
  return c > 0.64 ? 'vorn' : c < -0.64 ? 'hinten' : 'seite';
}

export class KriegsWaffen {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { this.raketen = []; this.schaden = new Map(); this.rpgMap = new Map(); this.lagerT = 3; }
  get an() { return this.raum.einst.spielart === 'gefecht'; }
  // alle Fahrzeuge, die ein Geschoss treffen kann: die Fahrzeugliste und die stehenden Panzer der Posten
  fahrzeuge() {
    const r = this.raum, aus = [];
    for (const g of r.fahr?.liste ?? []) if (g.x < WEG / 2) aus.push({ g, f: g });
    const m = r.militaer;
    if (m && r.einst.militaer?.panzer) for (const l of [m.panzer, m.marder]) for (const [p, f] of l.entries()) if (f && !f.zerstoert && !m.gefallen.has(p)) aus.push({ g: null, f });
    return aus;
  }
  // 26.12. Käme eine Rakete des Soldaten z (stehend) bis zum Fahrzeug p = { x, z }? Haus, Wrack, Baum, Mauer oder Boden davor: nein. Hausbesatzungen schießen durchs Fenster, da zählen nur Fahrzeuge und Mauern
  frei(z, p) {
    const w = this.raum.welt, G = w.gelaende, y = G.hoeheAn(z.x, z.z, z.ebene ?? 0) + 1.45, v = [p.x - z.x, G.hoeheAn(p.x, p.z, 0) + 1.1 - y, p.z - z.z], L = Math.hypot(...v); if (L < 2) return true;
    const t = this.fahrzeuge().find(e => Math.abs(e.f.x - p.x) < 1 && Math.abs(e.f.z - p.z) < 1), b = schussBahn({ m: [z.x, y, z.z], d: v.map(c => c / L), reichweite: L, kollision: w.kollision, gelaende: G, k: t?.g?.k ?? -1, zaun: 'hart' });
    if (b.art === 'luft' || (z.stellung && b.art !== 'auto' && b.zaun === undefined)) return true;
    return (t ? abstandZurHuelle(t.f, b.punkt[0], b.punkt[2]) : Math.hypot(b.punkt[0] - p.x, b.punkt[2] - p.z)) <= 1.5;
  }
  // Geschoss abfeuern: von `start` zum Punkt, den der Strahl (o, d) trifft. von = Spieler-Id (null: Gegner, z = sein Soldat)
  feuern(von, start, o, d, wd, z = null, bogen = false) {   // bogen (25.12. GP-30 der Soldaten): d ist schon die Abschussrichtung der Bogenbahn
    const r = this.raum, welt = r.welt, W = wd.rakete;
    const zombies = []; for (const y of r.zombies.liste.values()) if (!y.tot && y !== z && !(z && y.soldat && y.seite === z.seite) && (y.ebene ?? 0) === 0) zombies.push(y);
    const eigen = von != null ? r.fahr?.von(von) : null;
    const hoehe = t => (t.g && welt.kollision.hind.liste[t.g.k]?.h) || t.f.h || FAHRZEUGE[t.f.art]?.h || 3.2;
    // 11.12. Gregor: „auf einen fahrenden T-90 geschossen, sichtbar vorbei, dennoch getroffen“ – die Bahn wird beim Abschuss berechnet; fahrende Fahrzeuge
    // stehen darum an dem Ort, an dem sie sind, wenn die Rakete diesen Bahnpunkt erreicht (Geschwindigkeit × Flugzeit, geradeaus), nicht dort, wo sie beim Abschuss waren
    const fahrend = new Map(); for (const e of this.fahrzeuge()) if (e.g && Math.abs(e.f.v ?? 0) > 0.3) fahrend.set(e.g.k, e.f);
    const bahn = (m, richtung, weit, erstes = true, s0 = 0) => {
      const b = schussBahn({ m, d: richtung, reichweite: weit, kollision: welt.kollision, gelaende: welt.gelaende, zombies, k: eigen?.k ?? -1, ohne: kk => fahrend.has(kk), zaun: von != null ? 'alle' : 'hart', zaunAb: Math.max(0, (W.scharf ?? 0) + 0.5 - s0) });   // 25.12. Betonzäune und Mauern halten jedes Geschoss auf, Latten und Blech nur das eines Spielers (sonst träfen KI-Trupps lauter Gartenzäune)
      const L = b.t * weit, tMax = (s0 + L) / W.tempo, ziele = this.fahrzeuge().filter(e => e.g !== eigen && Math.hypot(e.f.x - m[0], e.f.z - m[2]) < L + 12 + Math.abs(e.f.v ?? 0) * tMax);
      const bis = L + (b.art === 'auto' ? 1.5 : 0.5);   // der Hindernis-Kasten steht bis gut 1 m vor der Hülle
      for (let s = erstes ? 1 : 0; ziele.length && s < bis; s += 0.4) {   // Fahrzeughüllen entlang der Bahn
        const x = m[0] + richtung[0] * s, y = m[1] + richtung[1] * s, q = m[2] + richtung[2] * s, h = y - welt.gelaende.terrainAn(x, q);
        const zeit = (s0 + s) / W.tempo, vor = f => (f.v && fahrend.has(f.k) ? f.v * zeit : 0);   // Weg des Fahrzeugs bis die Rakete hier ist
        const e = h >= -0.2 && h < 3.2 && ziele.find(t => { const v = vor(t.f); return h < hoehe(t) + 0.05 && abstandZurHuelle(t.f, x - Math.sin(t.f.w) * v, q - Math.cos(t.f.w) * v) <= 0.15; });   // 0.85.3 echte Höhe: über ein nahes Dach hinweg trifft man das ferne Auto
        if (e) return { punkt: [x, y, q], art: 'auto', id: null, fz: e };   // vor dem Zaun: das Fahrzeug
      }
      return b;
    };
    // 0.85.3 Startpunkt auf Kamerahöhe (bis 0,6 m über dem Augenpunkt): sonst streift die Rakete ein nahes Dach, über das der Spieler hinwegzielt
    if (o !== start && o[1] > start[1] && Math.hypot(o[0] - start[0], o[2] - start[2]) < 5) start = [start[0], Math.min(o[1], start[1] + 0.6), start[2]];
    // 11.12. Parabel: ab der Visierlinie auf Höhe des Schützen in Blickrichtung (der Mensch hält mit dem Zielfernrohr selbst höher);
    // Feinde und Bots zielen auf den Punkt, den der gerade Strahl trifft, und rechnen den Abfall selbst ein
    const l = von != null ? r.lauf.get(von) : null, vor = o === start ? 0 : Math.max(0, (start[0] - o[0]) * d[0] + (start[1] - o[1]) * d[1] + (start[2] - o[2]) * d[2]);
    const ab = o.map((c, i) => c + d[i] * vor);
    const ziel = !bogen && (!l || l.bot || l.afkBot) ? richten(ab, bahn(ab, d, wd.reichweite).punkt, W.tempo) : d;
    const b = bogenBahn({ m: ab, d: ziel, tempo: W.tempo, weit: wd.reichweite, bahn });
    const geschoss = { t: b.s / W.tempo, b, d: b.richtung, wd, von, luft: b.art === 'luft', seite: z?.seite ?? null, schuetze: z, start: [o[0], o[2]] };   // 12.12. schuetze/start: für beschossen (server/kolonne.mjs)
    // 20.12. Gregor: „im Graben liegend mit der RPG geschossen und selber in die Luft geflogen“ – Scharfmachweg wie bei echter Munition (RPG-7 5 m, Panzerfaust 3 20 m):
    // schlägt das Geschoss davor auf, zündet es nicht (kein Flächenschaden), nur Erd-/Staubwolke und bei direktem Körpertreffer ein Wuchtschaden
    if (W.scharf && !geschoss.luft && Math.hypot(b.punkt[0] - start[0], b.punkt[1] - start[1], b.punkt[2] - start[2]) < W.scharf) geschoss.blind = true;
    this.raketen.push(geschoss);
    r.broadcast('rk', [...start.map(zuCm), ...b.punkt.map(zuCm), Math.round(geschoss.t * 1000), 0, zuCm(SCHWERKRAFT * geschoss.t ** 2 / 8), geschoss.blind ? 1 : 0, W.sorte === 'gl' ? 1 : 0]);   // 10. Wert 21.12.: 1 = 40-mm-Granate (kleines Geschoss, dumpfer Abschuss)
    return geschoss;
  }
  einschlag(g) {
    const r = this.raum; if (g.luft) return;
    const [x, y, z] = g.b.punkt;
    if (g.blind) {   // 20.12. Blindgänger: nur der direkte Körpertreffer wirkt (geringer Wuchtschaden), keine Explosion
      if (g.b.art === 'zombie') { const q = r.zombies.liste.get(g.b.id); if (q && !q.tot) r.zombies.treffer(q, 25, x - g.d[0], z - g.d[2], g.von, { rueck: 1.5, taumel: 0.8 }); }
      return;
    }
    const W = g.wd.rakete.haus && r.einschlaege.amHaus(x, z) ? { ...g.wd.rakete, ...g.wd.rakete.haus } : g.wd.rakete;   // 10.12. Rakete der Soldaten: im Freien kleinere Wirkung, an und in Häusern die volle
    const vorher = g.b.fz && abstandZurHuelle(g.b.fz.f, x, z) <= 1.5 ? g.b.fz : null;   // 11.12. vorausberechnet – ist er wirklich da (gebremst, abgebogen)?
    const treffer = vorher ?? this.fahrzeuge().find(e => abstandZurHuelle(e.f, x, z) <= 0.6 && y - r.welt.gelaende.terrainAn(x, z) < 3.4) ?? null;
    if (g.schuetze) r.schuetzen?.einschlag(x, z, W.radius ?? 0, vonSoldat(g.schuetze, ORT_ART.rakete), treffer?.g?.insassen);   // 26.12. Anzeige: woher
    r.einschlaege.ausloesen(x, y, z, 1); if (W.sorte !== 'gl') r.endziel?.treffer(x, y, z, 'rakete', g.von);   // LVL3 Frachter, LVL4 Raketenstellung
    if (g.b.art === 'zombie') { const q = r.zombies.liste.get(g.b.id); if (q && !q.tot) r.zombies.treffer(q, g.wd.schaden, x - g.d[0], z - g.d[2], g.von, { rueck: 1.5, taumel: 0.8 }); }
    // 0.76.2 Sprengpunkt 0,4 m vor der getroffenen Fläche: die Wand schützt, was dahinter steht
    const hausT = this.hausTreffer(x, y, z, g.d);   // 13.12. Gregor: Rakete ins Haus – Soldaten im Haus ohne Schutz der Wand (Haustür bricht in server/einschlag.mjs ausloesen)
    r.einschlaege.sprengen(x - g.d[0] * 0.4, z - g.d[2] * 0.4, { radius: W.radius, soldat: W.soldat, spieler: W.spieler, schont: g.von == null ? g.seite : null, haus: hausT }, g.von, 'Rakete (' + (W.name ?? g.wd.name ?? g.wd.rakete?.name ?? 'Panzerabwehr') + ')' + (g.von == null ? ' – ' + (g.seite === 'bw' ? 'BW-Soldat' : 'Feind') : ''));
    const einzeln = W.sorte === 'rpg';   // 10.12. RPG-7 (auch die der Feinde): bei Auftrags-Lkw nur ein Treffer
    const klein = W.sorte === 'gl';   // 21.12. 40-mm-Granate: kratzt nur gepanzerte Fahrzeuge an (Wucht wie Kanone), zerlegt keine Pkw/Lkw
    if (klein) { if (treffer && PANZERUNG[treffer.f.art]) this.panzerTreffer(treffer, W.panzer, g.d, g.von, false, null, false); }
    else if (treffer) this.panzerTreffer(treffer, W.panzer, g.d, g.von, false, W.sorte, einzeln);   // 0.96.0 feste Trefferzahl (gemeinsam/panzertreffer.mjs)
    else if (r.fahr) for (const f of r.fahr.liste) if (!PANZERUNG[f.art] && f.x < WEG / 2 && abstandZurHuelle(f, x, z) <= 1.5) r.fahr.plattmachen(f, 2, einzeln);
    this.gewarnt(g, x, z, treffer);
  }
  // 13.12. Gregor: „Schaden wie als ob der Feind nicht im Haus wäre, eher noch etwas höher“ – getroffenes Haus (Einschlag in der Wand oder knapp dahinter) und Geschoss;
  // server/einschlag.mjs sprengen wirkt dort ohne Sichtprüfung und stärker (HAUS_FAKTOR). null = kein Haus
  hausTreffer(x, y, z, d) {
    const innen = this.raum.welt.innen; if (!innen) return null;
    const dach = this.raum.welt.kollision.hoch?.treffer(x, y, z); if (dach) return dach;   // 24.12. Brüstung oder Dach eines Hochhauses
    for (const s of [0, 0.4, 0.8]) { const hk = innen.hausAn(x + d[0] * s, z + d[2] * s); if (hk < 0) continue; const p = innen.haeuser[hk].plan, E = p.ebH ?? GESCHOSS_H; if (y > p.yf + 2 * E + 0.4 && this.raum.welt.kollision.hoch?.nachNr.has(innen.haeuser[hk].nr)) return { hk, eb: -9 };   // 24.12. Hochhaus: Stockwerk zwischen Obergeschoss und Dach, dort ist niemand
      return { hk, eb: p.og && y > p.yf + E - 0.2 ? 1 : 0 }; }
    return null;
  }
  // 12.12. A (Gregor: „Die Panzer sind zu dumm“): Treffer oder Nahtreffer verraten den Schützen – bemannte Fahrzeuge in DROHT.naehe m (server/kolonne.mjs beschossen)
  // und der getroffene Postenpanzer (server/militaer.mjs beschossen) nehmen ihn unter Feuer
  gewarnt(g, x, z, treffer = null) {
    const r = this.raum, S = g.schuetze, l = g.von != null ? r.lauf.get(g.von) : null;
    const q = S ? { x: S.x, z: S.z, soldat: S } : l ? { x: l.x, z: l.z, sid: g.von } : g.start ? { x: g.start[0], z: g.start[1] } : null; if (!q) return;
    if (!S && !l) return;   // Schütze unbekannt (z. B. Testaufbau): niemand zum Zurückschießen
    r.kolonnen?.einschlagBei?.(x, z, q);
    if (treffer && !treffer.g && S) r.militaer?.beschossen?.(treffer.f, q);
  }
  // 25.12. Gregor: „der BTR sollte zurückschießen“ – auch Treffer aus der Bordkanone eines Spielers (Fahrzeug fz) verraten den Schützen; vorher meldeten das nur Raketen und die KI
  gewarntVon({ g, f }, sid, fz) { const Ko = this.raum.kolonnen; if (!Ko?.beschossen || !g || g.insassen?.length) return false; if (!g.kolonne) Ko.bemannen?.(g, zielSeite(f.art), true); return Ko.beschossen(g, { x: fz.x, z: fz.z, sid }); }
  // Rückgabe: { seite, anteil (verbleibende Panzerung 0..1), zerstoert }
  // 0.91.2 Artillerie: gepanzerte Fahrzeuge wie Panzer und Schützenpanzer
  istPanzer(f) { return !!PANZERUNG[f.art]; }
  // Seite eines Fahrzeugs: Kolonne, sonst die Besatzung, sonst nach der Art (Posten-Panzer gehören der Bundeswehr)
  seiteVon(g, f) {
    if (!g) return 'bw';
    if (g.kolonne?.K?.seite) return g.kolonne.K.seite;
    for (const sid of g.insassen ?? []) { const l = this.raum.lauf.get(sid); if (l) return l.seite ?? 'bw'; }
    return zielSeite(g.art);
  }
  // 0.91.2 Einschlag einer Artilleriegranate (server/aufklaerung.mjs knall): Autos und ungepanzerte Lkw im Umkreis ART.radius zerstört, Panzer schwer beschädigt
  // (von oben: die Seite des Treffers zählt nicht; Volltreffer bis ART.panzerNah m nimmt ART.panzerVoll der Panzerung, dann nach außen weniger)
  artillerieTreffer(x, z) {
    for (const e of this.fahrzeuge()) {
      const d = abstandZurHuelle(e.f, x, z); if (!(d <= ART.radius) || e.g?.platt || e.f.zerstoert) continue;
      const P = PANZERUNG[e.f.art], [a, b] = ART.panzerRand, anteil = d <= ART.panzerNah ? ART.panzerVoll : a + (b - a) * (d - ART.panzerNah) / (ART.radius - ART.panzerNah);
      this.panzerTreffer(e, P ? anteil * P.lp : 1, [0, -1, 0], null, true);
    }
  }
  // sorte 'pzf' | 'rpg': Rakete mit fester Trefferzahl (Seite zählt nicht); sonst Kanone/Artillerie mit Wucht und Panzerung der Seite
  rpgN(schluessel, art) { if (!this.rpgMap.has(schluessel)) this.rpgMap.set(schluessel, rpgAnzahl(art, this.rnd)); return this.rpgMap.get(schluessel); }
  // 21.12. Gregor: dicken Baum mit hohem Tempo gerammt – anteil der vollen Panzerung ab, höchstens bis auf BAUM_STOSS.rest (ein Baum zerstört kein Fahrzeug)
  baumStoss(f, anteil) {
    const P = PANZERUNG[f.art]; if (!P || f.platt || !(anteil > 0)) return 0;
    const alt = this.schaden.get(f) ?? 0, neu = Math.max(alt, Math.min(alt + anteil * P.lp, P.lp * (1 - BAUM_STOSS.rest))); if (neu <= alt) return 0;
    this.schaden.set(f, neu); const rest = Math.ceil(100 * (1 - neu / P.lp) - 1e-6);
    for (const sid of f.insassen ?? []) this.raum.clientSenden(sid, 'meldung', `⚠ Baum gerammt! Panzerung noch ${rest} %`);
    return neu - alt;
  }
  // sorte 'mk': Bordwaffe eines Spielers auf ein gepanzertes Feindfahrzeug (server/fahren.mjs feuern); Meldung nur alle 20 % (laut)
  mkTreffer(x, z, d, von, nicht = null) {
    const e = this.fahrzeuge().find(q => q.f !== nicht && MK_TREFFER[q.f.art] && !q.g?.platt && abstandZurHuelle(q.f, x, z) <= 0.8); if (!e) return null;
    if (nicht) this.gewarntVon(e, von, nicht);
    const n = mkAnzahl(e.f.art, nicht?.art);
    if (n === Infinity) {   // 25.12. Marder gegen Kampfpanzer: das Geschoss prallt ab – Hinweis höchstens alle 8 s
      const jetzt = this.raum.zeitMs ?? Date.now(); if (von != null && jetzt - (this.prallT ?? -1e9) > 8000) { this.prallT = jetzt; this.raum.clientSenden(von, 'meldung', 'Die 20-mm-Kanone durchschlägt diesen Panzer nicht'); }
      return null;
    }
    return this.panzerTreffer(e, 0, d, von, false, 'mk', false, n);
  }
  panzerTreffer({ g, f }, wucht, d, von, oben = false, sorte = null, einzeln = sorte === 'rpg', mkN = 0) {
    const r = this.raum, P = PANZERUNG[f.art], seite = oben ? 'oben' : seiteGetroffen(f.w, d[0], d[2]);
    if (g?.platt) return null;
    if (g && von == null && r.aufgaben?.schonzeit?.(g)) return { seite, anteil: 1, zerstoert: false };   // 26.12. Auftragsfahrzeug, zu dem noch kein Spieler gekommen ist
    if (g && von == null && !sorte && r.aufgaben?.schutzFahrzeuge?.().includes(g)) wucht *= AUFTRAG_KANONE;
    const schluessel = g ?? f, bisher = this.schaden.get(schluessel) ?? 0;
    const neu = !P ? Infinity : sorte ? bisher + P.lp * raketenAnteil(sorte, sorte === 'mk' ? mkN : this.rpgN(schluessel, f.art), f.art) : bisher + wucht * (seite === 'vorn' ? P.vorn : seite === 'hinten' ? HINTEN : 1);
    this.schaden.set(schluessel, neu);
    const zerstoert = !P || neu >= P.lp - 1e-6, rest = zerstoert ? 0 : 1 - neu / P.lp, laut = sorte !== 'mk' || Math.floor(bisher / P.lp * 5 + 1e-6) !== Math.floor(neu / P.lp * 5 + 1e-6), name = FAHRNAME[f.art] ?? 'Fahrzeug';
    if (zerstoert) {
      let ziel = g;
      if (!ziel) { f.zerstoert = true; if (r.fahr?.postenFreigeben(f.nr, f.x, f.z, f.w, f.turm)) { ziel = r.fahr.liste.find(q => q.nr === f.nr); const k = r.welt.grenze?.kasten?.[f.kiste]; if (k) k.aus = true; } }
      const drin = ziel ? [...ziel.insassen] : [];
      if (ziel && r.fahr.plattmachen(ziel, oben ? 3 : 2, einzeln)) {
        for (const sid of drin) r.spielerGetroffen(sid, INSASSEN * feuerSchutz(r.lauf.get(sid))); if (P) r.broadcast('meldung', `💥 ${name} zerstört!`);
        const sl = von != null ? r.lauf.get(von) : null; if (P && sl && (ziel.kolonne?.K?.seite ?? zielSeite(f.art)) !== (sl.seite ?? 'bw')) r.punkte?.fahrzeug(von);   // 0.99.81 Punkte nur für feindliche Fahrzeuge
      }
    } else if (g && laut) for (const sid of g.insassen) r.clientSenden(sid, 'meldung', `⚠ Treffer ${seite === 'vorn' ? 'an der Front' : seite === 'hinten' ? 'im Heck' : seite === 'oben' ? 'durch Artillerie' : 'in der Seite'}! Panzerung noch ${Math.ceil(rest * 100)} %`);
    if (von != null) {
      r.clientSenden(von, 'marker', [0, zerstoert ? 1 : 0]);
      if (!zerstoert && laut) r.clientSenden(von, 'meldung', `${name} getroffen (${sorte ? 'Treffer' : seite === 'vorn' ? 'Front – kaum Wirkung' : seite === 'hinten' ? 'Heck' : 'Seite'}), Panzerung noch ${Math.ceil(rest * 100)} %`);
    }
    return { seite, anteil: rest, zerstoert };
  }
  // ein feindlicher Soldat ist gefallen: seine Waffe bleibt liegen
  gefallen(z) {
    const B = BEUTE[waffeVon(z.soldat, z.id)], boden = this.raum.boden; if (!boden) return;
    if (this.rnd() < (this.raum.einst.westen?.soldat ?? 8) / 100) boden.legeHin({ id: this.rnd() < 0.3 ? 'schutzweste' : this.rnd() < 0.5 ? 'helm' : 'splitterweste', n: 1 }, z.x - 0.5, z.z + 0.3, z.ebene ?? 0);   // 0.75: manche Soldaten trugen eine Weste
    KLEINKRAM.forEach(([p, id, [a, b]], i) => {
      if (this.rnd() >= p || (id === 'mun' && !B)) return;
      const w = 1.9 + i * 1.3, was = id === 'mun' ? B.mun[0] : id, [von, bis] = was === 'mun_rakete' ? [1, 2] : [a, b];   // 25.12. Geschosse der Panzerabwehr: 1–2 (vorher 10–30 wie Gewehrmunition)
      boden.legeHin({ id: was, n: von + Math.floor(this.rnd() * (bis - von + 1)) }, z.x + Math.sin(w) * 0.7, z.z + Math.cos(w) * 0.7, z.ebene ?? 0);
    });
    if (!B || this.rnd() >= B.chance) return;
    boden.legeHin({ id: B.id, n: 1, mag: Math.ceil(WAFFEN[B.id].magazin * (0.4 + this.rnd() * 0.6)) }, z.x, z.z, z.ebene ?? 0);
    boden.legeHin({ id: B.mun[0], n: Math.max(1, Math.round(B.mun[1] * (0.5 + this.rnd() * 0.5))) }, z.x + 0.5, z.z + 0.3, z.ebene ?? 0);
    const vog = B.granaten ? Math.min(B.granaten[1], Math.max(1, z.gpRest ?? B.granaten[1])) : 0; if (vog) boden.legeHin({ id: B.granaten[0], n: 1 + Math.floor(this.rnd() * vog) }, z.x - 0.4, z.z - 0.45, z.ebene ?? 0);   // 25.12. was er nicht verschossen hat
  }
  // an jedem gehaltenen Posten liegen Waffen und Munition bereit (liegt etwas nicht mehr da, wird es ersetzt)
  lagerFuellen() {
    const r = this.raum, k = r.welt.kollision, boden = r.boden; if (!boden) return;
    for (const [p, posten] of (r.welt.grenze?.posten ?? []).entries()) {
      if (r.militaer?.gefallen.has(p)) continue;
      const ort = this.lagerOrt(posten); if (!ort) continue;
      LAGER.forEach(([id, n], i) => {
        const x = ort.x + (i % 3) * 0.9 - 0.9, z = ort.z + Math.floor(i / 3) * 0.9;
        if ([...boden.liste.values()].some(b => b.item.id === id && Math.hypot(b.x - x, b.z - z) < LAGER_NAH)) return;
        boden.legeHin({ id, n, ...(WAFFEN[id] ? { mag: WAFFEN[id].magazin } : {}) }, k.blockiert(x, z, 0.2) ? ort.x : x, k.blockiert(x, z, 0.2) ? ort.z : z, 0);
      });
    }
    this.stuetzLager();
  }
  // 0.99.12 Lager am Stützpunkt: neben den Munitionskisten (die Kisten bleiben am Parkplatz, auch wenn die Haubitzen in den Wald ausweichen), solange er steht
  stuetzLager() {
    const r = this.raum, S = r.stuetzpunkt, kisten = S?.aufgebaut ? (S.lager?.kisten ?? []).filter(o => o.art === 'mun') : [], boden = r.boden, k = r.welt.kollision;
    if (!kisten.length || !boden) return;
    const m = S.lage?.mitte ?? kisten[0];
    STUETZ_LAGER.forEach(([id, n, stueck], i) => {
      const q = kisten[i % kisten.length], d = Math.hypot(m.x - q.x, m.z - q.z) || 1, x0 = q.x + (m.x - q.x) / d * 1.4, z0 = q.z + (m.z - q.z) / d * 1.4;
      const da = [...boden.liste.values()].filter(b => b.item.id === id && Math.hypot(b.x - x0, b.z - z0) < LAGER_NAH).length;
      for (let j = da; j < stueck; j++) {
        const x = x0 + j * 0.6, z = z0, frei = !k.blockiert(x, z, 0.2);
        boden.legeHin({ id, n, ...(WAFFEN[id] ? { mag: WAFFEN[id].magazin } : {}) }, frei ? x : x0, frei ? z : z0, 0);
      }
    });
  }
  lagerOrt(posten) {
    const k = this.raum.welt.kollision, innen = this.raum.welt.innen;
    for (let r = 3; r <= 20; r += 1.5) for (let i = 0; i < 16; i++) {
      const w = i / 16 * Math.PI * 2, x = posten.x + Math.sin(w) * r, z = posten.z + Math.cos(w) * r;
      if (!k.blockiert(x, z, 1.5) && (innen?.hausAn(x, z) ?? -1) < 0 && (!k.grenze || k.grenze.innen(x, z))) return { x, z };
    }
    return null;
  }
  schritt(dt) {
    for (const g of [...this.raketen]) if ((g.t -= dt) <= 0) { this.raketen.splice(this.raketen.indexOf(g), 1); this.einschlag(g); }
    if (this.an && (this.lagerT -= dt) <= 0) { this.lagerT = LAGER_TAKT; this.lagerFuellen(); }
  }
}
