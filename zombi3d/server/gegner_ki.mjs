// Verhalten EINES feindlichen Soldaten je Tick (Gefecht). 0.71.0 taktisch:
//  - Gefecht aus der Deckung: hinlaufen → ducken → aufstehen bzw. zum Guckpunkt → Feuerstöße → zurück; nach einigen Runden ein Sprung zur nächsten Deckung
//    (näher oder zur Seite = umgehen), immer nur ein Teil des Trupps gleichzeitig, die anderen geben Feuerschutz; das MG bleibt weiter hinten und länger stehen.
//  - Unter Beschuss sofort in Deckung.
//  - Hinterhalt: versteckt lauern und erst schießen, wenn jemand nah ist, sie beschossen werden oder ein Kamerad feuert.
//  - Panzer: ohne Panzerabwehr geht keiner darauf los – verstecken (volle Deckung vor dem Panzer) oder Abstand gewinnen.
// Läuft im Zombie-System (ctx wie server/zombie_ki.mjs); Schüsse landen in ctx.schuesse als [Nr, Ziel x, Ziel z (cm), getroffen 0/1].
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import { GEGNER, GEGNER_WAFFEN, GEGNER_SICHT, GEGNER_SICHT_NACHT, MUENDUNGSFEUER, stufe, RAKETE_ZIEL, RAKETEN_JE_SCHUETZE, ZWEITWAFFE, GP30_KI, traegtGp } from '../gemeinsam/gegner.mjs';
import { istMensch, istWache, istSoldatZiel } from '../gemeinsam/menschen.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { NACHSCHUB } from '../gemeinsam/nachschub.mjs';
import { zuCm, ZA, TEMPO_KRIECHEN, ZOMBIE_RADIUS, zombieHoehe } from '../gemeinsam/regeln.mjs';
import { sitzFuss } from '../gemeinsam/vorruecken.mjs';
import { AUFSTEHEN_S, HINLEGEN_S, aufstehRueck, hinlegVor } from '../gemeinsam/lagezeiten.mjs';
import { zombieGehen, richtungZu } from './zombie_ki.mjs';
import { kletterVersuchen, kletterSchritt } from './ki_klettern.mjs';
import { lenke, haengt } from './ki_weg.mjs';
import { gangFrei } from './ki_gang.mjs';
import { treffbar } from './treffbar.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { deckungSuchen, niedrigGedeckt, grabenGedeckt, GRABEN_R } from './gegner_deckung.mjs';
import { eckeSchritt } from './eckesichern.mjs';
import { soldatPlatzBelegt } from './liegeplatz.mjs';
import { kampfGrenze } from '../gemeinsam/sichtweite.mjs';
import { tarnFaktor, silhouette, TARN } from '../gemeinsam/tarnung.mjs';
import { MAGAZINE, HUMPELN_KI } from '../gemeinsam/soldatentun.mjs';   // 25.12. Magazin, Humpeln
import { verwundetSchritt, retterSchritt } from './verwundete.mjs';

export const LAUF = 3.8, GEH = 1.6;       // m/s
const SCHAUT_M = 90;
const MERKT = 14;                         // s ohne Sicht, in denen er an das Ziel denkt
const RENNT_F = 0.55;                     // wer rennt, wird seltener getroffen
const MARSCH_DA = 10, MARSCH_DECKUNG = 65;  // m: Marschziel des Trupps erreicht; ab hier rücken sie von Deckung zu Deckung vor
export const HINTERHALT_NAH = 25, HINTERHALT_MAX = 150;   // m: so nah lösen Lauernde aus; s: danach greifen sie selbst an
export const PANZER_NAH = 35, PANZER_SICHT = 120, PANZER_MEIDEN = 45;   // m: stehend gehört / ohne Deckung flieht er bis hierhin / näher kommt er keinem Panzer
// 0.99.150 Gregor 11.12. („ein N-Soldat hat einen Panzer nicht gesehen – zu weit weg?“): bisher sah er Panzer nur bis 120 m (PANZER_SICHT, Tag wie Nacht) und hörte sie bis 35 m –
// weniger als einen Fußsoldaten (150 m). Ein Kampf- oder Schützenpanzer ist rund 3 m hoch, 7–10 m lang und laut: am Tag bis tag m gesehen, nachts bis nacht m (Umriss,
// Auspuff, Scheinwerfer; im Licht einer Leuchtkugel wie am Tag) – nur mit freier Sicht (keine Häuser, keine Kuppe, kein Nebel; Auge 1,55 m, Panzer bis hoehe m);
// fahrend bis hoerFahrt m gehört (Motor und Ketten, auch hinter Häusern), stehend bis PANZER_NAH m. Wer einen fernen Panzer (über gefahr m) bemerkt und selbst
// ein Ziel sieht, kämpft weiter; Panzerfaust-/RPG-Schützen gehen erst ab jagd m auf ihn los, ferner verstecken sie sich wie die anderen.
export const PANZER_WAHR = Object.freeze({ tag: 350, nacht: 120, hoerFahrt: 150, gefahr: 150, jagd: 200, hoehe: 2.2, dach: 3.3, merken: 8 });   // dach/merken: Hausbesatzung (stellungPanzer)
export function panzerSichtweite(p, ctx) {
  const d = ctx.leucht?.beleuchtet?.(p) ? 0 : ctx.tageszeit?.sichtDunkel?.() ?? ctx.tageszeit?.dunkel() ?? 0;   // 0.99.261 mit Bewölkung
  return Math.min(PANZER_WAHR.tag + (PANZER_WAHR.nacht - PANZER_WAHR.tag) * d, sichtGrenze(ctx, p));
}
// 0.99.153 Paket K: weiter sieht und schießt kein Soldat – Weltsicht (Nacht, Regen, Nebel wie der Fernnebel der Clients, server/tageszeit.mjs weltSicht) und bei
// einem Menschen am Gerät dessen gemeldete Sichtweite (p.geraetSicht, Nachricht 'sichtw'); laufend = das Ziel wird schon bekämpft (× VERFOLGEN)
export const sichtGrenze = (ctx, p, laufend = false) => kampfGrenze(ctx.weltSicht ?? ctx.tageszeit?.weltSicht?.() ?? Infinity, p?.geraetSicht, laufend);
// bemerkt Soldat z den Panzer p im Abstand d? (gehört oder gesehen)
export function panzerBemerkt(z, p, d, ctx) {
  if (d < PANZER_NAH || (Math.abs(p.v ?? 0) > 0.5 && d < PANZER_WAHR.hoerFahrt)) return true;
  return panzerSichtbar(z, p, d, ctx);
}
export function panzerSichtbar(z, p, d, ctx) {
  if (d >= panzerSichtweite(p, ctx) || ctx.nebel?.(z.x, z.z, p.x, p.z)) return false;
  if (z.stellung || (z.ebene ?? 0) > 0) {   // 0.99.150 Gregor 11.12.: Hausbesatzung sieht durchs Fenster (wie siehtZiel); Zielpunkt über dem Turmdach, damit der Panzer sich nicht selbst verdeckt
    if (!ctx.kollision.durchsicht) return false;
    const a = augPunkt(z, ctx), b = { x: p.x, y: (ctx.gelaende?.terrainAn?.(p.x, p.z) ?? 0) + PANZER_WAHR.dach, z: p.z };
    return !ctx.gelaende?.verdeckt?.(a, b) && ctx.kollision.durchsicht(a, b, bodenFn(ctx));
  }
  return ctx.kollision.sichtfrei(p.x, p.z, z.x, z.z, 0, z.ebene ?? 0) && !ctx.gelaende?.kuppeZwischen?.(z, 1.55, { x: p.x, z: p.z, e: 0 }, PANZER_WAHR.hoehe);
}

const zufall = (rnd, [a, b]) => a + rnd() * (b - a);
// 0.77.0 Seitenwahl: Feind ist, wer zur anderen Seite gehört (Spieler, Bots: lauf.seite, sonst Bundeswehr); Wachen der Bundeswehrposten nur für die Seite N, Zivilisten nie
// 0.81.0 Soldaten der anderen Seite ('~s…') ebenso
export const feind = (z, id, p) => !!p && !p.versteckt && !p.anBord && !p.tot && (istSoldatZiel(id) ? p.seite !== z.seite : istMensch(id) ? istWache(id) && z.seite !== SEITE.BW : (p.seite ?? SEITE.BW) !== (z.seite ?? SEITE.N));
const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// wie weit ein Soldat dieses Ziel entdeckt: Tag bis Nacht gleitend; Lampe oder Mündungsfeuer verraten
// 12.12. Ausbildung 3c: × Tarnung (gemeinsam/tarnung.mjs: Kleidung, Bewegung, Bewuchs); mit Beobachter z auch die Silhouette vor dem Himmel – nur geprüft,
// wenn sie über Sehen oder Nichtsehen entscheidet (Entfernung zwischen Sichtweite × mehr und × 1,3 davon; mehr = weitere Faktoren des Aufrufers)
export function sichtweite(p, ctx, z = null, mehr = 1) {
  const w = sichtweiteOhne(p, ctx) * tarnFaktor(p, ctx.boden, ctx.innen) * (ctx.felder?.tarnung(p) ?? 1) * (1 - vt(p.vt, 'schiessen', 'tarnen'));   // 14.12. Ausbildung Schießen (Tarnen)
  if (!z) return w;
  const d = Math.hypot(p.x - z.x, p.z - z.z);
  return d > w * mehr && d <= w * mehr * TARN.silhouette && silhouette(p, [z.x, augeHoch(z, ctx), z.z], ctx.gelaende, ctx.kollision) ? w * TARN.silhouette : w;
}
function sichtweiteOhne(p, ctx) {
  const T = ctx.einst.truppen, tag = T?.sichtTag ?? GEGNER_SICHT, nacht = T?.sichtNacht ?? GEGNER_SICHT_NACHT;
  const d = p.lampe || (p.mfBis ?? -1) > ctx.zeit || ctx.leucht?.beleuchtet(p) ? 0 : ctx.tageszeit?.sichtDunkel?.() ?? ctx.tageszeit?.dunkel() ?? 0;   // 0.99.261 mit Bewölkung · im Licht einer Leuchtkugel: Sicht wie am Tag (server/leuchtkugel.mjs)
  const schuss = (p.mfBis ?? -1) > ctx.zeit;   // 0.99.20 wer gerade geschossen hat, verrät sich durch Knall und Mündungsfeuer: doppelte Sichtweite (Gregor: Soldaten verharrten unter Fernbeschuss)
  return (tag + (nacht - tag) * d) * (p.hingelegt ? LIEGT_SICHT : p.schleicht ? SCHLEICH_SICHT : 1) * (schuss ? SCHUETZE_SICHT : 1);
}
export const SCHUETZE_SICHT = 2;
// 0.99.84 (Gregor 10.12.: „knieten nur rum, obwohl die BW-Bots kamen“): Hausbesatzung schaut ohne Ziel stehend aus wechselnden Fenstern ihres Geschosses (alle
// schau s ein anderes, auch zur Seite und nach hinten). Knallt es im Umkreis von hoer m (Schuss, Explosion), ist sie dauer s wachsam: Sicht × sicht, Schrecksekunde
// × reak, Fensterwechsel alle schauWach s, zuerst zum Knall (zumKnall Anteil), Feuer ab Waffenreichweite statt erst ab feuerAb.
export const WACH = Object.freeze({ dauer: 180, hoer: 150, nah: 12, laut: 40, sicht: 1.5, reak: 0.5, schau: [8, 15], schauWach: [4, 6], zumKnall: 0.6, suchen: 3, naechste: 3, weit: 0.25 });
export const wach = (z, ctx) => (z.wachBis ?? -1) > (ctx.zeit ?? 0);
// aus server/menschen.mjs schuss: jeder Knall weckt die Hausbesatzungen in der Nähe (nicht den eigenen Schuss im selben Haus)
export function stellungHoeren(liste, x, z, weit) {
  if (!(weit >= WACH.laut)) return;
  for (const zz of liste) { const P = zz.stellung ?? zz.s?.stg; if (!P || zz.tot) continue; const d = Math.hypot(zz.x - x, zz.z - z); if (d <= WACH.hoer && d > WACH.nah) P.knallNeu = { x, z }; }   // 0.99.145 auch die Posten hinter Sandsäcken
}
export const SCHLEICH_SICHT = 0.7;   // 0.99.80 Gregor: wer schleicht, wird auf 70 % der Entfernung bemerkt (Liegen 60 %)
export const REAK = [0.8, 1.5], REAK_SEITE_W = 1.2, REAK_SEITE = 1.6, REAK_WIEDER = 0.7, WIEDER_S = 2;   // s Schrecksekunde beim Entdecken; ab 1,2 rad neben der Blickrichtung × 1,6; bekanntes Ziel nach > 2 s außer Sicht × 0,7
export const PZABW_VORRANG = 0.35;   // 0.97.0 Entfernungsfaktor: ein RPG-/Panzerfaust-Schütze zählt wie ein dreimal näheres Ziel
export const BOT_TREFFER = 1;   // 0.99.0: 2,5 (Treffer auf Spieler-Bots wirken stärker; Menschen unverändert) – seit 9.12. 1, weil der Grundschaden der Feinde 7→20 stieg (Bots nehmen so etwa gleich viel wie vorher, ≈ 17,5 → 20 je Treffer)
export const AUFGELEGT = 1.2;   // 12.12. Gregor: wer liegend oder kniend schießt, trifft rund 20 % besser (nicht bei W.treffer: Schießstand-Tabelle hat das Liegen schon)
export const NIEDER = 0.5;   // 0.79.0 Niederhalten: Trefferchance unter Beschuss
export const KOPF_TREFFER = 0.35, BRUST_LIEGT = 0.15;   // 0.99.117 nur der Kopf über der Kuppe: so viel der Trefferchance; liegend liegt die Brust nur 0,15 m unter den Augen
export const LIEGT_SICHT = 0.6, LIEGT_TREFFER = 0.4, BRUST = 0.35;   // 0.75.0 hingelegt: auf 60 % der Entfernung bemerkt, 40 % der Trefferchance
// 0.75.0 Augenhöhe einer Figur (Weltkoordinate): Boden des Geschosses + stehend/kniend/liegend
const augeHoch = (o, ctx) => (ctx.gelaende ? ctx.gelaende.hoeheAn(o.x, o.z, o.ebene ?? o.e ?? 0) : 0) + sitzFuss(o) + (o.hingelegt ? 0.35 : o.geduckt ? 1.0 : 1.55);   // 0.97.0 deck: Aufgesessene sitzen auf dem Fahrzeug
// Sicht von z nach p: verschanzt oder über Geschosse hinweg mit Höhe (durch Fenster), sonst wie bisher im Grundriss. 0.75.0: Fahrzeuge und Baumstämme verdecken bis zu ihrer
// Höhe, große Büsche verdecken nur die Sicht (Auge des Schützen stehend; tief = so viel unter dem Auge des Ziels, für Treffer die Brust)
const bodenFn = ctx => ctx.gelaende ? (x, zz) => ctx.gelaende.terrainAn(x, zz) : null;
const augPunkt = (o, ctx, tief = 0) => ({ x: o.x, y: augeHoch(o, ctx) - tief, z: o.z });
export const autoDeckt = (von, p, ctx, tief = 0) => !!ctx.kollision.deckungZwischen?.(augPunkt(von, ctx), augPunkt(p, ctx, tief), bodenFn(ctx));
export function siehtZiel(z, p, ctx, von = z, tief = 0) {
  if (ctx.nebel?.(von.x, von.z, p.x, p.z)) return false;   // 0.79.0 Nebelwand
  const a = augPunkt({ x: von.x, z: von.z, ebene: z.ebene }, ctx), b = augPunkt(p, ctx, tief), boden = bodenFn(ctx);
  if (ctx.gelaende?.verdeckt?.(a, b)) return false;   // 0.99.117 Hügel verdecken
  if (!z.stellung && !p.hingelegt && (z.ebene ?? 0) === (p.ebene ?? p.e ?? 0)) return ctx.kollision.sichtfrei(von.x, von.z, p.x, p.z, z.ebene ?? 0, p.ebene ?? 0) && !ctx.kollision.deckungZwischen?.(a, b, boden) && !ctx.kollision.buschZwischen?.(a, b, boden);
  if (!ctx.kollision.durchsicht) return false;
  return ctx.kollision.durchsicht(a, b, boden);
}
function zielSuchen(z, ctx) {
  const S = z.s, alt = z.ziel ? ctx.spieler.get(z.ziel) : null;
  let best = null;
  // aus der Deckung heraus schaut er vom Guckpunkt
  const auge = S.deckung?.guck && abst(S.deckung, z) < 1 ? S.deckung.guck : z;
  // 26.12. erst alle Feinde nach Abstand ordnen, dann nur bis zum ersten sichtbaren prüfen (Ergebnis wie vorher: der nächste sichtbare) – vorher Sichtstrahlen zu fast jedem, im großen Gefecht der größte Posten
  const kandidaten = [];
  for (const [id, p] of ctx.spieler) {
    if (!feind(z, id, p)) continue;
    const d = Math.hypot(p.x - z.x, p.z - z.z) * (id === z.ziel ? 0.75 : 1) * (z.trupp?.vorrueck && p.soldat && GEGNER_WAFFEN[GEGNER[p.soldat]?.waffe]?.rakete ? PZABW_VORRANG : 1);   // 0.97.0 Begleitinfanterie bevorzugt Panzerabwehrschützen; beim alten Ziel bleiben, solange kein anderes deutlich näher ist
    if (d < Infinity) kandidaten.push({ d, id, p });
  }
  kandidaten.sort((a, b) => a.d - b.d);   // stabil: bei gleichem Abstand zählt wie vorher der erste
  for (const { id, p } of kandidaten) {
    if (Math.hypot(p.x - z.x, p.z - z.z) < Math.min(sichtweite(p, ctx, z, (GEGNER_WAFFEN[GEGNER[z.soldat].waffe].sicht ?? 1) * (wach(z, ctx) ? WACH.sicht : 1)) * (GEGNER_WAFFEN[GEGNER[z.soldat].waffe].sicht ?? 1) * (wach(z, ctx) ? WACH.sicht : 1), sichtGrenze(ctx, p, id === z.ziel)) && siehtZiel(z, p, ctx, auge)) { best = id; break; }
  }
  if (best) {
    // Gregor 8.12. („um die Hausecke sofort beschossen“): Schrecksekunde nicht nur beim allerersten Ziel, sondern auch, wenn das Ziel länger als WIEDER_S außer Sicht war
    // (vorher schoss er beim Wiederauftauchen ohne jede Verzögerung); kommt das Ziel von der Seite oder von hinten (abseits der Blickrichtung), dauert es länger.
    if (!alt || (!S.sieht && ctx.zeit - (S.gesehenT ?? -99) > WIEDER_S)) {
      const q = ctx.spieler.get(best), ab = Math.abs(Math.atan2(Math.sin(Math.atan2(q.x - z.x, q.z - z.z) - (z.blick ?? 0)), Math.cos(Math.atan2(q.x - z.x, q.z - z.z) - (z.blick ?? 0))));
      S.reak = Math.max(S.reak, (REAK[0] + ctx.rnd() * (REAK[1] - REAK[0])) * (ab > REAK_SEITE_W ? REAK_SEITE : 1) * (alt ? REAK_WIEDER : 1) * (wach(z, ctx) ? WACH.reak : 1)); S.rest = 0;
    }
    S.gesehenT = ctx.zeit;
    z.ziel = best; S.sieht = true; z.punkt = null;
    const p = ctx.spieler.get(best); merke(z, p); if (z.trupp) z.trupp.gesehen = { id: best, x: p.x, z: p.z, e: p.ebene ?? 0, t: ctx.zeit };   // er ruft es den anderen zu
  } else {
    S.sieht = false; if (z.ziel && !feind(z, z.ziel, alt)) z.ziel = null;
    const g = z.trupp?.gesehen;
    if (!z.ziel && g && ctx.zeit - g.t < 3 && feind(z, g.id, ctx.spieler.get(g.id))) { z.ziel = g.id; z.zuletzt = { x: g.x, z: g.z, e: g.e }; z.verloren = 0; }
  }
}
const merke = (z, p) => { const m = z.zuletzt ??= {}; m.x = p.x; m.z = p.z; m.e = p.ebene ?? p.e ?? 0; z.verloren = 0; };

// ein Schritt auf p zu; false = dorthin führt kein Weg bzw. er kommt nicht voran
// 0.99.20 eigene Seite (Soldaten, Spieler und Bots dieser Seite) fürs Ecken-Sichern
function freunde(z, ctx) {
  const aus = [];
  for (const q of ctx.alle()) if (q !== z && q.soldat && !q.tot && q.seite === z.seite) aus.push(q);
  for (const [id, p] of ctx.spieler) if (!istSoldatZiel(id) && !istMensch(id) && p && !p.tot && (p.seite ?? SEITE.BW) === z.seite) aus.push(p);
  return aus;
}
// ecke (0.99.20, server/eckesichern.mjs): beim freien Gehen Hausecken sichern wie die Spieler-Bots – nur im Gefecht, ohne Ziel, nicht beschossen
export function vor(z, p, v, ctx, dt, ecke = false) {
  if (z.humpelt > 0) v = Math.min(v, HUMPELN_KI.tempo);   // 25.12. nach einem Beintreffer
  if (ecke && ctx.einst?.spielart === 'gefecht' && !z.ziel && !z.s.sieht && !(z.s.druck > 0) && !(z.ebene ?? 0)) {
    const dd = Math.hypot(p.x - z.x, p.z - z.z) || 1, f = Math.min(1, 25 / dd), nah = { x: z.x + (p.x - z.x) * f, z: z.z + (p.z - z.z) * f };
    const war = !!z.s.ecke, w = eckeSchritt(ctx.kollision, z.s, z, [z.fw, nah], ctx.zeit ?? 0, z.seite ?? SEITE.N, () => freunde(z, ctx));
    if (w) {
      z.gedanke = w.gedanke;
      if (w.ziel) { const r = Math.atan2(w.ziel.x - z.x, w.ziel.z - z.z), ging = zombieGehen(z, r, Math.min(GEH * dt, Math.hypot(w.ziel.x - z.x, w.ziel.z - z.z)), ctx); z.blick = w.blick ?? r; z.anim = ging ? ZA.gehen : ZA.stehen; }   // 0.99.153 Paket G: wer an der Ecke nicht vorankommt, steht (lief sonst auf der Stelle, die Reihe dahinter mit)
      else { z.anim = ZA.stehen; if (w.blick != null) z.blick = w.blick; }
      return true;
    }
    if (war) z.gedanke = null;
  } else if (z.s.ecke) z.s.ecke = null;
  const d = Math.hypot(p.x - z.x, p.z - z.z), frei = d < 8 && !(z.pfZwang > 0) && ctx.kollision.sichtfrei(z.x, z.z, p.x, p.z, z.ebene ?? 0, p.e ?? 0), w = richtungZu(z, p, ctx, frei);   // 23.12. nur nah fragen (vorher jeder Soldat in jedem Takt bis zum fernen Ziel, umsonst)
  if (w === null) { z.anim = ZA.stehen; return false; }
  const kehre = lenke(z, w, dt), ging = zombieGehen(z, z.blick + (z.seitT > 0 ? z.seitR * 1.2 : 0), Math.min(v * dt * kehre, (z.ebene ?? 0) !== (p.e ?? 0) ? Math.max(d, 3) : d), ctx);   // anderes Geschoss: der Weg führt erst zur Rampe
  z.anim = !ging ? ZA.stehen : v > 2.5 ? ZA.rennen : ZA.gehen;
  return !(!z.haemmerTuer && haengt(z, dt, v) && z.haengtN >= 4);
}
// kurzes Stück geradeaus (Deckung ↔ Guckpunkt, Sprung zur Deckung); true = angekommen
export function hin(z, p, v, ctx, dt) {
  if (z.humpelt > 0) v = Math.min(v, HUMPELN_KI.tempo);
  const d = Math.hypot(p.x - z.x, p.z - z.z); if (d < 0.35) return true;
  z.blick = Math.atan2(p.x - z.x, p.z - z.z); z.anim = v > 2.5 ? ZA.rennen : ZA.gehen;
  if (!zombieGehen(z, z.blick, Math.min(v * ctx.dt, d), ctx)) z.s.klemmt += ctx.dt; else z.s.klemmt = Math.max(0, z.s.klemmt - ctx.dt * 0.5);
  return false;
}

// Grundchance je nach Abstand: von nah nach fern bis `kurve`, dahinter bis zur Reichweite halbiert
export function trefferGrund(W, d) {
  const k = W.kurve ?? W.reich;
  return d <= k ? W.nah + (W.fern - W.nah) * d / k : W.fern * (1 - 0.5 * Math.min(1, (d - k) / Math.max(1, (W.abfall ?? W.reich) - k)));   // 12.12. abfall: bis hier halbiert, danach gleich (Reichweite 120 m ohne bessere Treffer auf 100 m)
}
// Feuerüberfall (11.12. Gregor): Verteidiger in Haus, Stellung oder Hinterhalt halten das Feuer, bis sie beschossen werden oder der Feind auf 50–70 m heran ist;
// dann schießt die ganze Besatzung zugleich und bleibt UEBERFALL.offen s lang feuerbereit
export const UEBERFALL = Object.freeze({ von: 50, bis: 70, offen: 20 });
const verteidigt = z => !!(z.stellung || z.s.stg || z.s.wache?.da || z.inHalle || z.trupp?.art === 'hinterhalt');
const ueberfallGruppe = (z, ctx) => { const g = z.trupp ?? z.stellung?.alle ?? z; g.ueAb ??= UEBERFALL.von + ctx.rnd() * (UEBERFALL.bis - UEBERFALL.von); return g; };
export function haeltZurueck(z, d, ctx) {
  if (!verteidigt(z)) return false;
  const g = ueberfallGruppe(z, ctx), t = ctx.zeit ?? 0;
  if (z.s.feuerT > 0 || d <= g.ueAb || z.stellung?.alarm) { if (!(g.ueBis > t)) g.ueSeit = t; g.ueBis = t + UEBERFALL.offen; }
  if (!(g.ueBis > t)) return true;
  if (z.s.ueGesehen !== g.ueSeit) { z.s.ueGesehen = g.ueSeit; z.s.reak = Math.min(z.s.reak, 0.3); z.s.pause = 0; }   // alle zugleich
  return false;
}
// 20.12. Trifft ein Strahl vom Auge des Schützen auf den Punkt am Ziel (tief m unter dessen Augen) zuerst das Ziel? Nur Schüsse am Boden (Häuser/Stellungen: siehtZiel); sonst true
function strahlFrei(z, ziel, ctx, tief) {
  if (!ctx.gelaende || z.stellung || (z.ebene ?? 0) || (ziel.ebene ?? 0)) return true;
  const a = augPunkt(z, ctx), b = augPunkt(ziel, ctx, tief), v = [b.x - a.x, b.y - a.y, b.z - a.z], l = Math.hypot(...v); if (l < 1) return true;
  const o = [a.x, a.y, a.z], r = schiesse({ o, d: v.map(c => c / l), auge: o, reichweite: l + 3, spieler: [{ id: 'ziel', x: ziel.x, z: ziel.z, e: 0 }], kollision: ctx.kollision, gelaende: ctx.gelaende, nah: false });
  return r.art === 'spieler';
}
// 26.12. Computer-Soldaten trafen einander zu selten (Gefechte dauerten ewig): Schüsse eines Soldaten auf einen Soldaten der anderen Seite oder auf eine Wache ('~s…', '~w…')
// treffen KI_GEGEN_KI-mal so oft (beide Seiten gleich; gemessen in tests/feuergefecht.test.mjs). Spieler und Bots bleiben, wie sie waren.
export const KI_GEGEN_KI = 2;
function schiessen(z, ziel, d, W, ctx) {
  if (W.rakete) { ctx.rakete?.(z, ziel, W.rakete); if (z.trupp) z.trupp.feuert = ctx.zeit; return; }
  const T = ctx.einst.truppen, grund = W.treffer ? W.treffer(d, ziel, z.s) : trefferGrund(W, d) * (ziel.hingelegt ? LIEGT_TREFFER : 1);   // 12.12. W.treffer: eigene Tabelle (Schießstand), Liegen schon darin
  const chance = grund * (ziel.anim === 'rennen' ? RENNT_F : 1) * (ziel.geduckt ? 0.6 : 1) * (z.s.druck > 0 ? NIEDER : 1) * (!W.treffer && (z.hingelegt || z.geduckt || z.aufgelegt) ? AUFGELEGT : 1) * T.genau / 100 * (ziel.soldat ? 1 : stufe(T).genau);   // 0.79.0 wer selbst unter Feuer liegt, trifft schlechter; 0.99.81 Schwierigkeit nur gegen Spieler/Bots
  const ki = z.soldat && !W.treffer && (ziel.soldat || istWache(z.ziel)) ? KI_GEGEN_KI : 1;   // 26.12.
  // 0.76.2 freie Schusslinie jetzt prüfen (die Sicht ist bis zu 0,45 s alt): sonst flöge die Leuchtspur durch die Wand, hinter der man schon steht – dann hält er das Feuer
  const frei = z.stellung || (z.ebene ?? 0) !== (ziel.ebene ?? 0) ? siehtZiel(z, ziel, ctx, z, BRUST) : treffbar(z, ziel, ctx.kollision);
  // 0.99.117 Gelände: ist nicht einmal der Kopf zu sehen, kein Schuss; ist nur der Kopf zu sehen, trifft er viel seltener
  const auge = augPunkt(z, ctx), verdeckt = tief => !!ctx.gelaende?.verdeckt?.(auge, augPunkt(ziel, ctx, tief));
  if (!frei || verdeckt(0) || ctx.nebel?.(z.x, z.z, ziel.x, ziel.z)) { z.s.sieht = false; return; }
  // 20.12. Gregor: „Die N-Soldaten hinter dem Wall und den Drachenzähnen schießen durch und sind nicht zu treffen“ – derselbe Strahl wie beim Spielerschuss (schiesse): Erdwall, Zähne, Autos, Bäume
  const brustFrei = strahlFrei(z, ziel, ctx, ziel.hingelegt ? BRUST_LIEGT : BRUST);
  if (!brustFrei && !strahlFrei(z, ziel, ctx, 0)) { z.s.sieht = false; return; }
  const nurKopf = !brustFrei || verdeckt(ziel.hingelegt ? BRUST_LIEGT : BRUST);
  const warn = z.trupp?.warn; if (warn) { warn.bis ??= (ctx.zeit ?? 0) + warn.dauer; if ((ctx.zeit ?? 0) > warn.bis) z.trupp.warn = null; }   // 24.12. Auflauern: die ersten Schüsse gehen knapp daneben
  const trifft = !z.trupp?.warn && ctx.rnd() < chance * ki * (nurKopf ? KOPF_TREFFER : 1) && (z.stellung || (z.ebene ?? 0) !== (ziel.ebene ?? 0) || !autoDeckt(z, ziel, ctx, BRUST));   // 0.75.0 kein Treffer durch Autos
  ctx.schuesse.push([Number(z.id), zuCm(ziel.x), zuCm(ziel.z), trifft ? 1 : 0, zuCm(z.x), zuCm(z.z)]);
  z.mfBis = (ctx.zeit ?? 0) + MUENDUNGSFEUER;   // 0.99.20 wie bei Spielern (zombies.mjs beschuss, MUENDUNGSFEUER): wer schießt, verrät sich – für Soldaten der anderen Seite (sichtweite)   // 0.84.0 + Ort des Schützen (fern: nur der Knall)
  if (z.trupp) z.trupp.feuert = ctx.zeit;
  if (W === GEGNER_WAFFEN.scharf) ctx.scharf?.(z, ziel);   // 12.12. Gregor: Warnung „Achtung, Scharfschütze!“ (server/scharfmeldung.mjs)
  if (ziel.soldat) unterBeschuss(ziel, 2);   // 0.81.0 ein Soldat der anderen Seite geht in Deckung
  if (ziel.bot) ziel.bot.beschossen = ctx.zeit;   // 0.99.0 Gregor „Bots sterben nicht so schnell, die N-Soldaten schon“: auch Bots werden niedergehalten (server/botkampf.mjs feuern)
  if (trifft) ctx.schaden(z.ziel, W.schaden * T.schaden / 100 * (ziel.bot ? BOT_TREFFER : 1) * (ziel.soldat ? 1 : stufe(T).schaden), 'schuss', z);   // 'schuss' = kein Biss (steckt nicht an), Weste mindert
}
// ein Takt Schießen im Anschlag; true = ein Feuerstoß ist gerade zu Ende
// 10.12. Gregor: Panzerabwehr nur auf lohnende Ziele (gemeinsam/gegner.mjs RAKETE_ZIEL): eine Gruppe ab `gruppe` Gegnern im Umkreis, mit raketeDeckung auch Gegner in
// Häusern, an Fenstern (Obergeschoss) und in Stellungen (Hausbesatzung, Kreuzungsstellung)
export const raketenUebrig = z => (z.raketen ?? RAKETEN_JE_SCHUETZE) > 0;
export function raketeLohnt(z, ziel, ctx) {
  if (!raketenUebrig(z)) return false;
  if (ctx.einst.truppen?.raketeDeckung && (ziel.stellung || ziel.s?.stg || (ziel.ebene ?? 0) > 0 || (ctx.innen?.hausAn(ziel.x, ziel.z) ?? -1) >= 0)) return true;
  let n = 0;
  for (const [id, p] of ctx.spieler) if (feind(z, id, p) && Math.hypot(p.x - ziel.x, p.z - ziel.z) <= RAKETE_ZIEL.umkreis && ++n >= RAKETE_ZIEL.gruppe) return true;
  return false;
}
// Waffe des Panzerschützen gegen dieses Ziel: Rakete oder Zweitwaffe (Urteil alle 0,5 s); beim Wechsel beginnt ein neuer Feuerstoß
function waffeGegen(z, ziel, W, ctx) {
  const S = z.s, t = ctx.zeit ?? 0;
  if (!(S.lohntBis > t) || S.lohntZiel !== ziel) { S.lohnt = raketeLohnt(z, ziel, ctx); S.lohntBis = t + 0.5; S.lohntZiel = ziel; }
  const w = S.lohnt ? W : ZWEITWAFFE[GEGNER[z.soldat].waffe] ?? GEGNER_WAFFEN.ak;
  if (S.waffeJetzt !== w) { S.waffeJetzt = w; S.rest = 0; }
  return w;
}
export function feuern(z, ziel, d, W, ctx, dt) {
  const S = z.s;
  if (d > sichtGrenze(ctx, ziel, true)) { z.blick = Math.atan2(ziel.x - z.x, ziel.z - z.z); return false; }   // 0.99.153 Paket K: nicht auf Ziele jenseits der Sicht (Nebel, Nacht, Sichtweite des Geräts)
  if (W.rakete && z.soldat) { W = waffeGegen(z, ziel, W, ctx); if (d > W.reich) { z.blick = Math.atan2(ziel.x - z.x, ziel.z - z.z); z.anim = ZA.angreifen; return false; } }   // Zweitwaffe reicht weniger weit
  z.blick = Math.atan2(ziel.x - z.x, ziel.z - z.z);
  if (haeltZurueck(z, d, ctx)) { z.anim = ZA.stehen; z.geduckt = true; return false; }
  if (z.laedtT > 0) { z.anim = ZA.stehen; z.geduckt = true; return false; }   // 25.12. Magazin leer: ducken und nachladen
  z.anim = ZA.angreifen;
  if (S.reak > 0) { S.reak -= dt; return false; }
  if (S.pause > 0) { S.pause -= dt; return false; }
  if (S.rest <= 0) { S.rest = Math.round(zufall(ctx.rnd, W.salve)); S.schussT = 0; S.folge = 0; }   // folge: Nummer des Schusses im Feuerstoß (0 = erster)
  if ((S.schussT -= dt) > 0) return false;
  schiessen(z, ziel, d, W, ctx); S.schussT += W.takt; S.folge = (S.folge ?? 0) + 1;
  const M = MAGAZINE[W.art ?? GEGNER[z.soldat]?.waffe]; if (M && (z.mag = (z.mag ?? M[0] - Math.floor(ctx.rnd() * M[0] * 0.6)) - 1) <= 0) { z.mag = M[0]; z.laedtT = M[1]; S.rest = 0; S.pause = 0.2; S.stoesse = 0; return true; }   // erstes Magazin angebrochen: nicht alle wechseln zugleich
  if (--S.rest > 0) return false;
  S.pause = zufall(ctx.rnd, W.pause) * 0.6; return true;
}

// ---- Deckung ----
function belegt(z, ctx) { const l = []; for (const q of ctx.alle()) if (q !== z && q.soldat && !q.tot && q.s.deckung) l.push(q.s.deckung); for (const b of z.s.schlecht ?? []) if ((ctx.zeit ?? 0) - b.t < SCHLECHT_S) l.push(b); return l; }
// 0.99.20 Deckung, in der er getroffen wurde: schützt nicht (erhöhter Schütze, Lücke) – SCHLECHT_S s lang meiden (über `belegt`, Abstand ABSTAND_NEBEN)
const SCHLECHT_S = 60;
// neue Deckung gegen `gefahr`; false = (noch) keine
function decken(z, gefahr, ctx, o) {
  if (ctx.deckung.rest <= 0) return false; ctx.deckung.rest--;   // Rechenzeit je Tick begrenzt
  const p = deckungSuchen(z, gefahr, ctx.kollision, ctx.rnd, { ...o, belegt: belegt(z, ctx) });
  z.s.suchPause = p ? 0 : 2 + ctx.rnd() * 2;
  if (!p) return false;
  z.s.deckung = p; z.s.phase = 'hin'; z.s.klemmt = 0; p.seit = ctx.zeit ?? 0; return true;
}
const aufgebenDeckung = S => { S.deckung = null; S.phase = 'frei'; };
// darf er jetzt losspringen? Höchstens die Hälfte des Trupps ist gleichzeitig unterwegs
const darfLos = z => !z.trupp || (z.trupp.laeuft ?? 0) < Math.max(1, Math.floor((z.trupp.staerke ?? 1) / 2));
function los(z) { if (z.trupp) z.trupp.laeuft = (z.trupp.laeuft ?? 0) + 1; }

// ---- Handgranate (0.73.0): auf Ziele in 10–24 m, aus der Deckung oder wenn er sie nicht sieht; je Trupp mit langer Pause ----
export const GRANATE_NAH = 10, GRANATE_FERN = 24;
function handgranate(z, ort, d, ctx) {
  const S = z.s, t = z.trupp; if (!t || !ctx.granate || d < GRANATE_NAH || d > GRANATE_FERN || (ort.e ?? 0) !== (z.ebene ?? 0)) return false;
  if (!(S.phase === 'ducken' || !S.sieht)) return false;
  t.granate ??= ctx.zeit + 6 + ctx.rnd() * 14; if (ctx.zeit < t.granate) return false;
  if ([...ctx.alle()].some(q => q !== z && q.soldat && q.seite === z.seite && !q.tot && abst(q, ort) < 8) || !ctx.granate(z, ort)) { t.granate = ctx.zeit + 3; return false; }
  t.granate = ctx.zeit + 20 + ctx.rnd() * 20; z.blick = Math.atan2(ort.x - z.x, ort.z - z.z); z.anim = ZA.angreifen; return true;
}

// ---- 25.12. GP-30 unter dem Lauf (gemeinsam/gegner.mjs GP30_KI): Bogenschuss auf 40–150 m, auch dorthin, wo jemand gerade in Deckung gegangen ist ----
function werferSchuss(z, ort, d, ctx) {
  const t = z.trupp, S = z.s, K = GP30_KI; if (!t || !ctx.werfer || d < K.nah || d > K.fern || !traegtGp(z.soldat, z.id) || (z.ebene ?? 0) !== 0 || (ort.e ?? 0) !== 0 || z.stellung) return false;
  if ((z.gpRest ??= K.vorrat) <= 0 || S.druck > 0 || z.hingelegt) return false;   // unter Beschuss oder liegend zielt er nicht im Bogen
  t.gpT ??= ctx.zeit + zufall(ctx.rnd, K.erste); if (ctx.zeit < t.gpT) return false;
  const ux = (ort.x - z.x) / d, uz = (ort.z - z.z) / d;
  const frei = ctx.kollision.sichtfrei(z.x, z.z, z.x + ux * 14, z.z + uz * 14, 0, 0) && (ctx.innen?.hausAn(z.x, z.z) ?? -1) < 0;   // nicht gegen die eigene Deckung, nicht aus dem Haus
  if (!frei || [...ctx.alle()].some(q => q !== z && q.soldat && q.seite === z.seite && !q.tot && abst(q, ort) < K.eigene)) { t.gpT = ctx.zeit + 2; return false; }
  ctx.werfer(z, ort, !t.gpSchon); t.gpSchon = true; z.gpRest--; t.gpT = ctx.zeit + zufall(ctx.rnd, K.pause); t.feuert = ctx.zeit;
  z.blick = Math.atan2(ux, uz); z.anim = ZA.angreifen; S.rzT = 0.9; return true;
}

// ---- 0.79.0 Nebel und Rückzug ----
// Nebelwand zwischen sich und den Feind: ungefähr ein Drittel des Wegs, 8–22 m weit. Je Trupp begrenzt (t.rauch beim Rückzug, t.nebel beim Vorgehen)
function nebeln(z, ort, d, ctx) {
  if ((z.seite ?? SEITE.N) === SEITE.N) return false;   // 23.12. Gregor: „den weißen Nebel der N-Soldaten komplett entfallen lassen“
  const t = z.trupp; if (!t || !ctx.rauch || ctx.zeit < (t.nebelT ?? 0) || (z.ebene ?? 0) !== 0) return false;
  const a = Math.min(22, Math.max(8, d * 0.35)), w = Math.atan2(ort.x - z.x, ort.z - z.z);
  if (!ctx.rauch(z, { x: z.x + Math.sin(w) * a, z: z.z + Math.cos(w) * a, e: 0 })) { t.nebelT = ctx.zeit + 2; return false; }
  t.nebelT = ctx.zeit + 25; z.blick = w; z.anim = ZA.angreifen; z.s.rzT = 0.8; return true;
}
// Vorgehen unter Feuer: vor dem Sprung in die nächste Deckung einmal je Trupp Nebel werfen (25–90 m vor dem Feind)
function nebelVor(z, ort, d, ctx) {
  const t = z.trupp; if (!t || !(t.nebel > 0) || !(z.s.druck > 0) || d < 25 || d > 90) return false;
  if (!nebeln(z, ort, d, ctx)) return false;
  t.nebel--; return true;
}
// Rückzug (server/gegner.mjs): einer wirft Nebel, alle laufen zum Sammelpunkt; wer den Feind sieht, bleibt abwechselnd kurz stehen und schießt
// (Feuer und Bewegung rückwärts). Ganz nah am Feind kämpft er weiter (false = normales Gefecht).
export const RUECKZUG_NAH = 12;
function rueckzug(z, ziel, ctx, dt) {
  const S = z.s, t = z.trupp, m = t.ziel; if (!m) return false;
  if (S.rzT > 0) { S.rzT -= dt; z.anim = ZA.angreifen; return true; }   // wirft gerade
  const ort = S.sieht && ziel ? ziel : z.zuletzt, d = ort ? abst(ort, z) : Infinity;
  if (d < RUECKZUG_NAH) return false;
  if (S.deckung) aufgebenDeckung(S);
  if (t.rauch > 0) {   // Nebel zum Feind hin; weiß er nicht mehr, wo der steht: was der Trupp zuletzt sah, sonst zur Front (weg vom Sammelpunkt)
    const g = t.gesehen && ctx.zeit - t.gesehen.t < 60 ? t.gesehen : null, w = Math.atan2(z.x - m.x, z.z - m.z);
    const hin = ort && d < 80 ? ort : g && abst(g, z) < 80 ? g : { x: z.x + Math.sin(w) * 40, z: z.z + Math.cos(w) * 40, e: 0 };
    if (nebeln(z, hin, abst(hin, z), ctx)) { t.rauch--; return true; }
  }
  const W = GEGNER_WAFFEN[GEGNER[z.soldat].waffe];
  if (S.sieht && ziel && !W.rakete && d <= W.reich && (z.ebene ?? 0) === (ziel.ebene ?? 0)) {
    S.rzFeuer ??= ctx.rnd() < 0.5;   // die eine Hälfte schießt zuerst, die andere läuft
    if ((S.rzWechsel = (S.rzWechsel ?? 1 + ctx.rnd() * 3) - dt) <= 0) { S.rzFeuer = !S.rzFeuer; S.rzWechsel = S.rzFeuer ? 1.5 + ctx.rnd() : 3 + ctx.rnd() * 3; }
    if (S.rzFeuer) { feuern(z, ziel, d, W, ctx, dt); return true; }
  }
  if (Math.hypot(m.x - z.x, m.z - z.z) < MARSCH_DA) { z.anim = ZA.stehen; z.geduckt = true; return true; }
  if (!vor(z, { x: m.x + S.vx, z: m.z + S.vz, e: 0 }, LAUF, ctx, dt)) { S.vx = (ctx.rnd() - 0.5) * 12; S.vz = (ctx.rnd() - 0.5) * 12; z.haengtN = 0; }
  return true;
}

// ---- Panzer ----
// 0.73.0 Der Panzerschütze greift an: Deckung mit voller Sichtsperre (bevorzugt seitlich), heraustreten, feuern, zurück
export const JAGD_MAX = 110, JAGD_NAH = 14;
// 26.12. Gregor: „BW-Soldaten feuern auf ein Wrack, weil dahinter ein Lkw steht … schießen mit 5–6 Panzerfäusten“ – vor dem Schuss zählt die ganze Flugbahn (ctx.raketeFrei:
// server/kriegswaffen.mjs frei), nicht nur Häuser und Zäune. Steht etwas im Weg, läuft er zu einer Stelle in der Nähe, von der die Bahn frei ist; gibt es keine, lässt er dieses
// Fahrzeug sperre s lang in Ruhe (panzerNah) und nimmt ein anderes oder kämpft weiter.
export const JAGD_FREI = Object.freeze({ schritt: [4, 7, 11, 16], winkel: [1.57, -1.57, 0.9, -0.9], lauf: 8, sperre: 12, umkreis: 5 });
export function freierSchuss(z, p, ctx) {
  const k = ctx.kollision, zu = Math.atan2(p.x - z.x, p.z - z.z), s = z.s?.flanke ?? 1;
  for (const r of JAGD_FREI.schritt) for (const w of JAGD_FREI.winkel) {
    const o = { x: z.x + Math.sin(zu + s * w) * r, z: z.z + Math.cos(zu + s * w) * r, ebene: 0 }, d = abst(o, p); if (d < JAGD_NAH + 2 || d > JAGD_MAX - 2) continue;
    if (!k.blockiert(o.x, o.z, 0.35, 0) && k.sichtfrei(o.x, o.z, p.x, p.z, 0) && gangFrei(k, z.x, z.z, o.x, o.z, 0, 0) && ctx.raketeFrei(o, p)) return { x: o.x, z: o.z, e: 0 };
  }
  return null;
}
const pzGesperrt = (S, p, ctx) => !!S.pzSperre && S.pzSperre.bis > (ctx.zeit ?? 0) && abst(S.pzSperre, p) < JAGD_FREI.umkreis;
function panzerJagd(z, ctx, dt) {
  const S = z.s, p = S.panzer, W = GEGNER_WAFFEN[GEGNER[z.soldat].waffe].rakete ? GEGNER_WAFFEN[GEGNER[z.soldat].waffe] : GEGNER_WAFFEN.rpg7, d = abst(p, z);
  if (!S.flanke) S.flanke = ctx.rnd() < 0.5 ? -1 : 1;
  S.rakete ??= 2 + ctx.rnd() * 3; S.rakete -= dt;
  if (d < JAGD_NAH && S.rakete > 0) return false;   // zu nah und nicht geladen: verstecken
  const sieht = o => d < JAGD_MAX && ctx.kollision.sichtfrei(o.x, o.z, p.x, p.z, 0) && !ctx.gelaende?.kuppeZwischen?.(o, 1.55, p, 1.2);
  const schuss = () => { z.blick = Math.atan2(p.x - z.x, p.z - z.z); z.anim = ZA.angreifen; if ((S.anlegen = (S.anlegen ?? 0.9) - dt) > 0) return false; S.anlegen = undefined; S.rakete = zufall(ctx.rnd, W.pause); ctx.rakete?.(z, { x: p.x, z: p.z, ebene: 0 }, W.rakete); return true; };
  if (S.jagdZu) {   // unterwegs zur freien Schussbahn
    if ((S.jagdT -= dt) <= 0 || S.klemmt > 1 || hin(z, S.jagdZu, LAUF, ctx, dt)) S.jagdZu = null; else return true;
  }
  if (S.rakete <= 0 && ctx.raketeFrei && sieht(z) && !ctx.raketeFrei(z, p)) {
    if (ctx.deckung.rest <= 0) return true; ctx.deckung.rest--;
    S.anlegen = undefined; if (S.deckung) aufgebenDeckung(S); S.jagdZu = freierSchuss(z, p, ctx); S.jagdT = JAGD_FREI.lauf; S.klemmt = 0; if (S.jagdZu) return true;
    S.pzSperre = { x: p.x, z: p.z, bis: (ctx.zeit ?? 0) + JAGD_FREI.sperre }; return false;
  }
  let D = S.deckung;
  if (D && !D.jagd) { aufgebenDeckung(S); D = null; }
  if (!D) {
    if (S.rakete <= 0 && sieht(z)) { if (schuss()) S.suchPause = 0; return true; }
    if (!(S.suchPause > 0) && decken(z, { x: p.x, z: p.z, e: 0 }, ctx, { voll: true, min: 20, max: 95, wunsch: 45, radius: 25, seite: S.flanke })) { S.deckung.jagd = true; return true; }
    if (d > 60 && vor(z, { x: p.x, z: p.z, e: 0 }, LAUF, ctx, dt)) return true;
    return false;
  }
  switch (S.phase) {
    case 'hin': if (hin(z, D, LAUF, ctx, dt)) S.phase = 'ducken'; else if (S.klemmt > 1) aufgebenDeckung(S); return true;
    case 'raus': if (hin(z, D.guck, GEH * 1.4, ctx, dt)) { S.phase = 'feuern'; S.phaseT = 3; } else if (S.klemmt > 1) aufgebenDeckung(S); return true;
    case 'feuern':
      S.phaseT -= dt;
      if (S.rakete <= 0 && sieht(z)) { if (schuss()) S.phase = 'zurueck'; } else if (S.phaseT <= 0) { aufgebenDeckung(S); S.suchPause = 0; }   // von hier geht es nicht: andere Deckung
      return true;
    case 'zurueck': if (!D.guck || hin(z, D, GEH * 1.8, ctx, dt)) S.phase = 'ducken'; else if (S.klemmt > 1) aufgebenDeckung(S); return true;
    default:
      z.anim = ZA.stehen; z.geduckt = true; z.blick = Math.atan2(p.x - z.x, p.z - z.z);
      if (S.rakete <= 0) { S.phase = D.guck ? 'raus' : 'feuern'; S.phaseT = 3; }
      return true;
  }
}
function panzerNah(z, ctx) {
  const kandidaten = []; let best = null, bd = Infinity;
  for (const p of ctx.panzer) { if ((p.seite ?? SEITE.BW) !== (z.seite ?? SEITE.N) && !pzGesperrt(z.s, p, ctx)) kandidaten.push({ p, d: abst(p, z) }); }
  kandidaten.sort((a, b) => a.d - b.d);   // 26.12. der nächste zuerst: nur bis zum ersten bemerkten prüfen (sonst Sichtprüfung für jeden Panzer)
  for (const { p, d } of kandidaten) if (d < bd && panzerBemerkt(z, p, d, ctx)) { best = p; bd = d; break; }   // 0.99.150 weiter gesehen als gehört
  z.s.panzerD = bd; return best;
}
const zuNahAmPanzer = (p, ctx, seite = SEITE.N) => ctx.panzer.some(q => (q.seite ?? SEITE.BW) !== seite && abst(q, p) < PANZER_MEIDEN);
function verstecken(z, ctx, dt) {
  const S = z.s, p = S.panzer; let D = S.deckung;
  if (D?.panzer && S.phase !== 'hin' && S.getroffen > (D.seit ?? 0) + 0.3) {   // 0.99.20 dort getroffen: schützt nicht – meiden, neu suchen
    (S.schlecht ??= []).push({ x: D.x, z: D.z, t: ctx.zeit ?? 0 }); if (S.schlecht.length > 4) S.schlecht.shift();
    aufgebenDeckung(S); S.suchPause = 0; D = null;
  }
  if (D && D.voll && D.panzer && (D.graben ? grabenGedeckt(ctx.kollision, p, D) : !ctx.kollision.sichtfrei(p.x, p.z, D.x, D.z, 0)) && abst(p, D) > 12) {
    if (S.phase === 'hin') { if (hin(z, D, LAUF, ctx, dt)) S.phase = 'ducken'; else if (S.klemmt > 1) aufgebenDeckung(S); return; }
    z.anim = ZA.stehen; z.geduckt = true; z.blick = Math.atan2(p.x - z.x, p.z - z.z); return;
  }
  if (!(S.suchPause > 0) && decken(z, { x: p.x, z: p.z, e: 0 }, ctx, { voll: true, min: Math.max(14, abst(p, z) - 6), max: Math.max(200, abst(p, z) + 25), wunsch: abst(p, z) + 10, radius: 23 })) { S.deckung.panzer = true; return; }   // 0.99.150 max: auch für ferne Panzer (bis 350 m)
  // keine Deckung: weg vom Panzer
  const weg = Math.atan2(z.x - p.x, z.z - p.z);
  if (abst(p, z) < PANZER_SICHT) vor(z, { x: z.x + Math.sin(weg) * 12 + S.vx, z: z.z + Math.cos(weg) * 12 + S.vz, e: 0 }, LAUF, ctx, dt) || (S.vx = (ctx.rnd() - 0.5) * 16, S.vz = (ctx.rnd() - 0.5) * 16, z.haengtN = 0);
  else { z.anim = ZA.stehen; z.geduckt = true; return false; }   // false: keine Deckung, steht im Freien
}

// ---- Hinterhalt ----
function lauern(z, ctx, dt) {
  const S = z.s, t = z.trupp;
  let naechster = null, bd = Infinity;
  for (const [id, p] of ctx.spieler) if (feind(z, id, p)) { const d = abst(p, z); if (d < bd) { bd = d; naechster = p; } }
  const D = S.deckung;
  const ab = ueberfallGruppe(z, ctx).ueAb, sieht = S.sieht && z.ziel && ctx.spieler.get(z.ziel) && abst(ctx.spieler.get(z.ziel), z) < ab;
  const nah = naechster && bd < HINTERHALT_NAH && D?.guck && ctx.kollision.sichtfrei(D.guck.x, D.guck.z, naechster.x, naechster.z, z.ebene ?? 0, naechster.ebene ?? 0);
  if (sieht || nah || S.feuerT > 0 || ctx.zeit - t.seit > HINTERHALT_MAX) { t.ueBis = ctx.zeit + UEBERFALL.offen; t.ueSeit = ctx.zeit; t.art = 'angriff'; t.feuert = ctx.zeit; return false; }
  if (!naechster) { z.anim = ZA.stehen; z.geduckt = true; return true; }
  if (!D) { if (!(S.suchPause > 0)) decken(z, { x: naechster.x, z: naechster.z, e: naechster.ebene ?? 0 }, ctx, { min: 14, max: 90, wunsch: 30, radius: 18 }); z.anim = ZA.stehen; z.geduckt = true; return true; }
  if (S.phase === 'hin') { if (hin(z, D, GEH, ctx, dt)) S.phase = 'ducken'; else if (S.klemmt > 1) aufgebenDeckung(S); return true; }
  z.anim = ZA.stehen; z.geduckt = true; z.blick = Math.atan2(naechster.x - z.x, naechster.z - z.z); return true;
}

// ---- Gefecht mit bekanntem Ziel ----
function gefecht(z, ziel, ctx, dt) {
  const S = z.s, rnd = ctx.rnd, art = GEGNER[z.soldat].waffe, W = GEGNER_WAFFEN[art], mg = art === 'pkm' || art === 'mg3', fern = art === 'scharf' || art === 'g28';
  const gleich = (z.ebene ?? 0) === (ziel.ebene ?? 0), ort = S.sieht ? { x: ziel.x, z: ziel.z, e: ziel.ebene ?? 0 } : z.zuletzt;
  if (!ort) { z.ziel = null; return; }
  const d = abst(ort, z), wunsch = fern ? 90 : mg ? 42 : S.flanke ? 24 : 28;
  if (d < SCHAUT_M) z.schaut = Math.atan2(ort.x - z.x, ort.z - z.z);   // 25.12. im Gehen bleibt das Gewehr beim Feind (seitwärts, rückwärts)
  if (S.rzT > 0) { S.rzT -= dt; z.anim = ZA.angreifen; return; }   // 0.79.0 wirft gerade Nebel
  if ((art === 'ak' || art === 'gewehr') && (handgranate(z, ort, d, ctx) || werferSchuss(z, ort, d, ctx))) return;
  // veraltete Deckung: die Gefahr sieht inzwischen hinein oder ist zu nah/zu weit
  const D = S.deckung;
  if (D && (D.panzer || D.marsch || abst(D, ort) > W.reich + 8 || (S.phase === 'ducken' && D.graben && !grabenGedeckt(ctx.kollision, ort, D)) || (S.phase === 'ducken' && !D.graben && D.voll && ctx.kollision.sichtfrei(ort.x, ort.z, D.x, D.z, ort.e, D.e)) || (S.phase === 'ducken' && !D.graben && !D.voll && !niedrigGedeckt(ctx.kollision, D, ort)))) aufgebenDeckung(S);
  const sprung = (naeher) => {   // zur nächsten Deckung; naeher: Richtung Ziel
    const soll = naeher ? Math.max(wunsch, d - 14) : Math.max(wunsch, d);
    if (zuNahAmPanzer(ort, ctx, z.seite)) return false;
    if (!decken(z, ort, ctx, { min: fern ? 45 : mg ? 22 : 9, max: Math.min(W.reich, d + 6), wunsch: soll, radius: 14, grabenR: S.druck > 0 ? GRABEN_R : 14, seite: S.flanke })) return false;   // 20.12. unter Beschuss Graben bis 20 m
    los(z); S.runden = 0; if (naeher) nebelVor(z, ort, d, ctx); return true;
  };
  if (!S.deckung) {
    if ((S.druck > 0 || d <= W.reich) && !(S.suchPause > 0) && !((S.ungedecktBis ?? 0) > (ctx.zeit ?? 0)) && decken(z, ort, ctx, { min: 8, max: W.reich, wunsch: Math.min(d, wunsch + 8), radius: S.druck > 0 ? 11 : 14, grabenR: S.druck > 0 ? GRABEN_R : 14, seite: S.flanke })) { los(z); S.runden = 0; nebelVor(z, ort, d, ctx); return; }
  } else {
    const P = S.deckung;
    switch (S.phase) {
      case 'hin':
        if (hin(z, P, LAUF, ctx, dt)) { S.phase = 'ducken'; S.phaseT = mg ? 0.3 : 0.5 + rnd() * 1.2; } else if (S.klemmt > 1) aufgebenDeckung(S);
        return;
      case 'ducken':
        z.anim = ZA.stehen; z.geduckt = true; z.blick = Math.atan2(ort.x - z.x, ort.z - z.z);
        if ((S.phaseT -= dt) > 0 || S.druck > 0.8) return;
        if ((S.runden >= (mg ? 6 : 3) || d > W.reich) && !(P.graben && S.druck > 0)) {   // 20.12. unter Beschuss bleibt er im Graben
          if (darfLos(z) && sprung(true)) return; S.runden = 0; }
        S.phase = P.guck ? 'raus' : 'feuern'; S.phaseT = mg ? 4 : 2.2; S.stoesse = mg ? 3 : 1 + (rnd() < 0.5); S.reak = Math.max(S.reak, 0.25); S.rest = 0; S.pause = 0;
        return;
      case 'raus':
        if (hin(z, P.guck, GEH * 1.4, ctx, dt)) S.phase = 'feuern'; else if (S.klemmt > 1) aufgebenDeckung(S);
        return;
      case 'feuern': {
        S.phaseT -= dt;
        let fertig = S.phaseT <= 0 || S.druck > 1.6;
        if (S.sieht && gleich && d <= W.reich) { if (feuern(z, ziel, d, W, ctx, dt)) { if (--S.stoesse <= 0) fertig = true; } }
        else { z.anim = ZA.angreifen; z.blick = Math.atan2(ort.x - z.x, ort.z - z.z); if (S.phaseT < 1) fertig = true; }
        if (fertig) { S.runden++; if (P.guck) S.phase = 'zurueck'; else { S.phase = 'ducken'; S.phaseT = 1 + rnd() * 2; } }
        return;
      }
      case 'zurueck':
        if (hin(z, P, GEH * 1.4, ctx, dt)) { S.phase = 'ducken'; S.phaseT = 1 + rnd() * 2; } else if (S.klemmt > 1) aufgebenDeckung(S);
        return;
      default: aufgebenDeckung(S);
    }
  }
  // ohne Deckung (freies Feld oder noch zu weit)
  if (S.sieht && gleich && d <= W.reich) { if (feuern(z, ziel, d, W, ctx, dt) && ++S.stoesse >= 2) { S.stoesse = 0; if (rnd() < 0.7) ausweichen(z, ort, ctx); } return; }
  if (z.verloren > MERKT || (!S.sieht && d < 1.5)) { z.ziel = null; z.zuletzt = null; return; }
  if (zuNahAmPanzer(ort, ctx, z.seite)) { z.anim = ZA.stehen; z.geduckt = true; return; }
  if (!(S.suchPause > 0) && !((S.ungedecktBis ?? 0) > (ctx.zeit ?? 0)) && darfLos(z) && sprung(true)) return;
  // außer Sicht: vorsichtig nachsetzen; manche umgehen
  const seit = S.flanke && d > 14 ? S.flanke * 0.7 : 0, zu = Math.atan2(ort.x - z.x, ort.z - z.z), nach = seit ? { x: z.x + Math.sin(zu - seit) * 12, z: z.z + Math.cos(zu - seit) * 12, e: ort.e } : ort;
  if (!vor(z, nach, d > W.reich ? LAUF : GEH, ctx, dt)) { if (seit) S.flanke = -S.flanke; else { z.ziel = null; z.zuletzt = null; } z.haengtN = 0; }
}

// ---- 0.75.0 verschanzt im Haus (server/gegner_stellung.mjs): am Posten hinter dem Fenster knien, aufstehen und feuern; nach 2–3 Feuerstößen oder unter
// Beschuss ans nächste Fenster (Wechselstellung). Er verlässt das Haus nicht.
// 0.99.0 Häuserkampf (server/haeuserkampf.mjs): sind Angreifer im Haus (P.alarm = { x, z }: Eingang bzw. oberes Treppenende), wechselt keiner mehr ans Fenster; sie halten
// ihren Platz (P.halt = { x, z, blick }: oben vor der Treppe) und zielen auf den Eingang.
function stellungHalten(z, ziel, ctx, dt) {
  const S = z.s, P = z.stellung, alarm = P.alarm, W = GEGNER_WAFFEN[GEGNER[z.soldat].waffe];
  if (P.knallNeu) { z.wachBis = (ctx.zeit ?? 0) + WACH.dauer; P.knall = P.knallNeu; P.knallNeu = null; P.zumKnall = true; if (!ziel) P.schauT = 0; }   // 0.99.84 geweckt: gleich ans Fenster zum Knall
  if (!alarm && stellungPanzer(z, P, ziel, ctx, dt)) return;   // 0.99.150 Panzer in Sicht
  if (P.deckT > 0 && !alarm && P.deck) {   // Paket 4: nach dem Feuerstoß ein paar Sekunden hinter der Wand neben dem Fenster
    P.deckT -= dt;
    if (abst(z, P.deck) > 0.3) { if (!vor(z, P.deck, GEH * 1.4, ctx, dt)) P.deckT = 0; }   // 0.99.150 vorher lief auch beim Gehen der else-Zweig: Blick zurück aufs Fenster, er ging zum Fenster hinaus statt zur Wand
    else { z.anim = ZA.stehen; z.geduckt = true; z.blick = P.deck.blick; }
    if (P.deckT > 0) return;
  }
  const ist = wach(z, ctx);
  if (!alarm && P.alle?.length > 1) {   // 0.99.84 rausschauen
    if (!ziel && !(S.druck > 0)) {
      const da = abst(z, P.akt ?? P.posten[P.i % P.posten.length]) <= 0.45 || P.schauT === 0;   // die Zeit läuft erst am Fenster (sonst nur unterwegs)
      if (da && (P.schauT = (P.schauT ?? 2 + ctx.rnd() * WACH.schau[0]) - dt) <= 0) {
        const [a, b] = ist ? WACH.schauWach : WACH.schau; P.schauT = a + ctx.rnd() * (b - a);
        const w = ist && P.knall && (P.zumKnall || ctx.rnd() < WACH.zumKnall) ? fensterZu(z, P, P.knall, ctx) ?? fensterIrgendwo(z, P, ctx) : fensterIrgendwo(z, P, ctx); P.zumKnall = false; if (w) P.akt = w;   // nach dem Knall zuerst dorthin
      }
    } else if (ziel && !S.sieht && z.zuletzt && (P.suchT = (P.suchT ?? 0) - dt) <= 0) { P.suchT = WACH.suchen; if (blicktZu(P.akt ?? P.posten[P.i % P.posten.length], z.zuletzt) < 0.5) { const w = fensterZu(z, P, z.zuletzt, ctx); if (w) P.akt = w; } }   // Ziel verloren: ans Fenster in seine Richtung
  }
  const post = alarm && P.halt ? P.halt : P.akt ?? P.posten[P.i % P.posten.length];
  if (abst(z, post) > 0.45) {
    P.wegT = (P.wegT ?? 0) + dt;
    if (!vor(z, { x: post.x, z: post.z, e: z.ebene ?? 0 }, GEH * 1.4, ctx, dt) || P.wegT > (P.akt ? 5 : 10)) { if (alarm && P.halt) P.halt = null; else if (P.akt) { (P.weg ??= new Set()).add(P.akt); P.akt = null; P.schauT = 0; } else P.i++; P.wegT = 0; z.haengtN = 0; }   // kommt nicht hin: nächstes Fenster (0.99.84 dieses nicht mehr wählen)
    return;
  }
  P.wegT = 0;
  if (S.druck > 1.4 && P.posten.length > 1 && !P.gewechselt && !alarm) { P.gewechselt = true; fensterWechseln(z, P, ziel ?? z.zuletzt, ctx); return; }   // unter Beschuss: Wechselstellung
  if (!(S.druck > 0)) P.gewechselt = false;
  if (!ziel) P.offen = false;
  if (ziel && S.sieht) {
    const d = abst(ziel, z);
    if (d <= W.reich && haeltZurueck(z, d, ctx)) { z.anim = ZA.stehen; z.geduckt = true; z.blick = Math.atan2(ziel.x - z.x, ziel.z - z.z); return; }   // lauern bis zum Feuerüberfall
    if (d <= W.reich) {
      P.offen = true;
      if (feuern(z, ziel, d, W, ctx, dt)) {
        if (++P.stoesse >= P.wechselNach) { P.stoesse = 0; P.wechselNach = 2 + Math.floor(ctx.rnd() * 2); if (P.posten.length > 1 && !alarm) fensterWechseln(z, P, ziel, ctx); }
        else if (P.deckung && !alarm && ctx.rnd() < 0.6) deckungNeben(z, post, ctx);   // Paket 4: Deckung hinter der Wand, dann wieder ans Fenster
      }
      return;
    }
  }
  z.anim = ZA.stehen; z.geduckt = !!(ziel || alarm || S.druck > 0 || !P.alle);   // 0.99.84 ohne Ziel steht er am Fenster und schaut hinaus
  z.blick = alarm && !(ziel && z.zuletzt) ? Math.atan2(alarm.x - z.x, alarm.z - z.z) : ziel && z.zuletzt ? Math.atan2(z.zuletzt.x - z.x, z.zuletzt.z - z.z) : post.blick;
}
// 0.99.150 Gregor 11.12. („Hausbesatzungen sollen auf Panzer reagieren … aber nicht aus dem Haus fliehen“): sieht (durchs Fenster, PANZER_WAHR.tag) oder hört sie einen
// feindlichen Panzer – näher als PANZER_WAHR.gefahr oder ohne eigenes Ziel –, nimmt ein Panzerfaust-/RPG-Schütze mit Raketen das Fenster zum Panzer und schießt
// (JAGD_NAH…JAGD_MAX, Ladepause wie panzerJagd); alle anderen gehen weg vom Fenster hinter die Wand daneben (deckungNeben) und bleiben dort, bis der Panzer
// PANZER_WAHR.merken s nicht mehr bemerkt wurde. → true: dieser Takt ist erledigt (sonst weiter wie bisher)
function stellungPanzer(z, P, ziel, ctx, dt) {
  const S = z.s, jetzt = ctx.zeit ?? 0;
  if (S.panzer) { P.pz = S.panzer; P.pzBis = jetzt + PANZER_WAHR.merken; } else if (!(P.pzBis > jetzt)) { P.pz = null; return false; }
  const p = P.pz, d = abst(p, z), W = GEGNER_WAFFEN[GEGNER[z.soldat].waffe];
  if (d > PANZER_WAHR.gefahr && ziel && S.sieht) return false;   // ferner Panzer, eigenes Ziel in Sicht: weiterkämpfen
  if (W.rakete && raketenUebrig(z) && d <= JAGD_MAX && d >= JAGD_NAH) {
    P.deckT = 0;
    const w = P.alle ? fensterZu(z, P, p, ctx) : null; if (w && blicktZu(P.akt ?? P.posten[P.i % P.posten.length], p) < 0.5) P.akt = w;
    const post = P.akt ?? P.posten[P.i % P.posten.length];
    if (abst(z, post) > 0.45) { if (!vor(z, { x: post.x, z: post.z, e: z.ebene ?? 0 }, GEH * 1.4, ctx, dt)) { if (P.akt) { (P.weg ??= new Set()).add(P.akt); P.akt = null; } else P.i++; } return true; }
    z.blick = Math.atan2(p.x - z.x, p.z - z.z); S.rakete ??= 1 + ctx.rnd() * 2; S.rakete -= dt;
    const frei = S.rakete > 0 || !ctx.raketeFrei || ctx.raketeFrei(z, p); if (!frei && ziel && S.sieht) return false;   // 26.12. Wrack in der Schussbahn: eigenes Ziel weiter bekämpfen
    if (S.rakete > 0 || !frei || !panzerSichtbar(z, p, d, ctx)) { z.anim = ZA.stehen; z.geduckt = true; S.anlegen = undefined; return true; }   // laden bzw. nur gehört: unter dem Fensterbrett warten
    z.geduckt = false; z.anim = ZA.angreifen;
    if ((S.anlegen = (S.anlegen ?? 0.9) - dt) > 0) return true;
    S.anlegen = undefined; S.rakete = zufall(ctx.rnd, W.pause); ctx.rakete?.(z, { x: p.x, z: p.z, ebene: 0 }, W.rakete); return true;
  }
  const post = P.akt ?? P.posten[P.i % P.posten.length];
  if (!(P.deckT > 0) || !P.deck) deckungNeben(z, post, ctx);
  if (P.deck) { P.deckT = Math.max(P.deckT ?? 0, 1); return false; }   // weiter im Deckungsteil von stellungHalten (hinter der Wand neben dem Fenster)
  z.anim = ZA.stehen; z.geduckt = true; z.blick = post.blick; return true;   // keine Wand daneben: unter dem Fensterbrett
}
// 0.99.84 Fensterwahl der Hausbesatzung: P.alle = alle Fenster des Geschosses; belegt = ein Kamerad steht dort oder will dorthin
const postenVon = q => { const P = q.stellung; return P ? P.akt ?? P.posten[P.i % P.posten.length] : null; };
function fensterFrei(z, P, ctx) {
  const belegt = []; for (const q of ctx.alle?.() ?? []) if (q !== z && !q.tot && q.trupp === z.trupp && q.stellung) { belegt.push(q); const p = postenVon(q); if (p) belegt.push(p); }
  const cur = P.akt ?? P.posten[P.i % P.posten.length];
  return P.alle.filter(w => w !== cur && !P.weg?.has(w) && !belegt.some(b => Math.hypot(b.x - w.x, b.z - w.z) < 0.9));
}
function fensterIrgendwo(z, P, ctx) {   // meist eins der WACH.naechste nächsten (kurze Wege, mehr Zeit am Fenster), manchmal irgendeins
  const L = fensterFrei(z, P, ctx); if (!L.length) return null;
  const N = ctx.rnd() < WACH.weit ? L : L.sort((a, b) => abst(z, a) - abst(z, b)).slice(0, WACH.naechste);
  return N[Math.floor(ctx.rnd() * N.length)];
}
const blicktZu = (w, ort) => { const dx = ort.x - (w.fx ?? w.x), dz = ort.z - (w.fz ?? w.z); return (Math.sin(w.blick) * dx + Math.cos(w.blick) * dz) / (Math.hypot(dx, dz) || 1); };   // cos: Fenster schaut zu ort
export function fensterZu(z, P, ort, ctx) {   // das freie Fenster, das am besten zu ort hinausschaut (nahe bevorzugt)
  let best = null, bw = 0.2;
  for (const w of fensterFrei(z, P, ctx)) {
    const c = blicktZu(w, ort) - abst(z, w) * 0.01;
    if (c > bw) { bw = c; best = w; }
  }
  return best;
}
function fensterWechseln(z, P, ort, ctx) {   // Wechselstellung: mit bekanntem Gegner an ein anderes Fenster zu ihm, sonst wie bisher das nächste der Kampfposten
  const w = P.alle && ort ? fensterZu(z, P, ort, ctx) : null;
  if (w) P.akt = w; else { P.akt = null; P.i++; }
}

// Paket 4: Platz hinter der Wand neben dem Fenster (fx, fz: Fenstermitte am Posten): 1,0–1,4 m seitlich, 0,6 m im Raum; 2–4,5 s
function deckungNeben(z, post, ctx) {
  if (post.fx === undefined) return;
  const nx0 = post.x - post.fx, nz0 = post.z - post.fz, L = Math.hypot(nx0, nz0) || 1, nx = nx0 / L, nz = nz0 / L, s = ctx.rnd() < 0.5 ? 1 : -1, eb = z.ebene ?? 0;
  for (const seite of [s, -s]) for (const q of [1.2, 1.0, 1.4]) {
    const x = post.fx + nx * 0.6 - nz * q * seite, zz = post.fz + nz * 0.6 + nx * q * seite;
    if (ctx.kollision.blockiert(x, zz, 0.3, eb)) continue;
    z.stellung.deck = { x, z: zz, blick: Math.atan2(-nx, -nz) }; z.stellung.deckT = 2 + ctx.rnd() * 2.5; return;
  }
}

// Stellungswechsel im freien Feld: 3–6 m quer zur Schussrichtung
function ausweichen(z, ziel, ctx) {
  const zu = Math.atan2(ziel.x - z.x, ziel.z - z.z), s = ctx.rnd() < 0.5 ? 1 : -1;
  for (const seite of [s, -s]) {
    const w = zu + seite * (Math.PI / 2 + (ctx.rnd() - 0.5) * 0.7), d = 3 + ctx.rnd() * 3, x = z.x + Math.sin(w) * d, zz = z.z + Math.cos(w) * d;
    if (ctx.kollision.blockiert(x, zz, 0.4, z.ebene ?? 0) || !ctx.kollision.sichtfrei(z.x, z.z, x, zz, z.ebene ?? 0)) continue;
    z.s.seite = { x, z: zz, e: z.ebene ?? 0, t: d / LAUF + 0.6 }; return;
  }
}

// 0.99.20 in der Deckung getroffen: sie schützt nicht (erhöhter Schütze, Lücke) – Platz merken (belegt/SCHLECHT_S) und raus; sonst hockte er unter Dauerbeschuss
// endlos („ducken“ wartet, solange druck > 0,8, jeder Treffer setzt 3,5). Zwei untaugliche Deckungen in 15 s: 8 s lang keine Deckung suchen – auf den Schützen los.
function deckungTaugtNicht(z, ctx) {
  const S = z.s, D = S.deckung, jetzt = ctx.zeit ?? 0;
  if (!D || D.panzer || S.phase === 'hin' || !(S.getroffen > (D.seit ?? 0) + 0.3)) return false;
  (S.schlecht ??= []).push({ x: D.x, z: D.z, t: jetzt }); if (S.schlecht.length > 8) S.schlecht.shift();
  if (S.schlecht.filter(b => jetzt - b.t < 15).length >= 2) S.ungedecktBis = jetzt + 8;
  aufgebenDeckung(S); S.suchPause = 0; S.druck = Math.min(S.druck, 0.5);
  return true;
}
// 9.12. Gregor „Die BW-Panzer warten, die Soldaten weichen aus“: fährt ein Panzer der EIGENEN Seite auf den Soldaten zu (vor dem Bug bis AUSWEICHEN.vor m,
// quer in der Wannenbreite), geht er zur näheren Seite aus der Spur. Die Kolonne wartet währenddessen (server/kolonne.mjs eigeneVorne), Spieler-Panzer schieben nur (fahren.mjs).
export const AUSWEICHEN = { vor: 10, quer: 1.2, weg: 2.5 };
function fahrspurFrei(z, ctx, dt) {
  const S = z.s;
  for (const p of ctx.panzer) {
    if (!(Math.abs(p.v ?? 0) > 0.3) || (p.seite ?? SEITE.BW) !== (z.seite ?? SEITE.N) || p.w === undefined) continue;
    const sg = Math.sign(p.v), ux = Math.sin(p.w) * sg, uz = Math.cos(p.w) * sg, dx = z.x - p.x, dz = z.z - p.z, lang = dx * ux + dz * uz - (p.l ?? 7) / 2, quer = dx * uz - dz * ux;
    if (lang < -1 || lang > AUSWEICHEN.vor || Math.abs(quer) > (p.b ?? 3.5) / 2 + AUSWEICHEN.quer) continue;
    const s = quer >= 0 ? 1 : -1, um = (p.b ?? 3.5) / 2 + AUSWEICHEN.weg;
    if (vor(z, { x: p.x + dx + uz * s * (um - Math.abs(quer)), z: p.z + dz - ux * s * (um - Math.abs(quer)), e: 0 }, LAUF, ctx, dt)) { S.ausweichT = ctx.zeit ?? 0; return true; }
    return false;
  }
  return false;
}
// 22.12. Gregor: „Die Nachschubtrupps laufen im Kreis und schießen manchmal auf den Feind, sie legen nichts ab“ – als gewöhnliche Soldaten suchten sie kurz vor dem Ziel immer neue
// Deckung, blieben bei Feindkontakt stehen und mieden Panzer. Träger haben jetzt nur einen Auftrag: auf dem Weg zu z.marsch (server/nachschub.mjs) bleiben, nicht schießen, nicht ausweichen.
function traegerSchritt(z, ctx, dt) {
  const S = z.s, m = z.marsch; z.ziel = null; z.zuletzt = null; z.punkt = null; S.sieht = false; S.seite = null; S.panzer = null; S.absitzen = null; S.abhauen = null; if (S.deckung) aufgebenDeckung(S);
  if (fahrspurFrei(z, ctx, dt)) return;
  if (Math.hypot(m.x - z.x, m.z - z.z) < 1.2) { z.anim = ZA.stehen; z.geduckt = true; return; }
  if (!vor(z, { x: m.x, z: m.z, e: 0 }, NACHSCHUB.tempo, ctx, dt)) z.haengtN = 0;
}
// 24.12. Trupps des A400M (server/vorposten.mjs) blieben auf 200 m Weg bei jedem fernen Schützen in Deckung und kamen nie an: bis EIL.da m vor den Ort laufen sie durch und kämpfen
// nur mit Feinden, die näher als EIL.kampf m sind; true = läuft
export const EIL = { tempo: 3.1, kampf: 45, da: 9, bau: 25 };
function eilmarsch(z, ziel, ctx, dt) {
  const S = z.s, p = z.trupp.punkt; if (!p || (ziel && S.sieht && abst(ziel, z) < EIL.kampf)) return false; const d = Math.hypot(p.x - z.x, p.z - z.z); if (d < EIL.da) return false;
  if ((z.eilPause = (z.eilPause ?? 0) - dt) > 0) return false; if (S.deckung) aufgebenDeckung(S); S.seite = null; S.absitzen = null;
  const n = z.eil ??= { d, t: 0 }; if (d < n.d - 1.5) { n.d = d; n.t = 0; } else if ((n.t += dt) > 12) { n.t = 0; n.d = d; z.eilPause = 6; return false; }   // hängt fest: eine Weile wie gewöhnlich
  if (!vor(z, { x: p.x, z: p.z, e: 0 }, EIL.tempo, ctx, dt)) z.haengtN = 0; return true;
}
// Bautrupp (server/vorposten.mjs): läuft an seinen Platz z.baut { x, z, blick } und kniet dort bei der Arbeit; nur wer dicht vor ihm steht, wird bekämpft
function bauSchritt(z, ctx, dt) {
  const S = z.s, b = z.baut; if ((S.suchT -= dt) <= 0) { S.suchT = 0.4; zielSuchen(z, ctx); } const ziel = z.ziel ? ctx.spieler.get(z.ziel) : null;
  if (ziel && S.sieht && feind(z, z.ziel, ziel) && abst(ziel, z) < EIL.bau) { gefecht(z, ziel, ctx, dt); return; }
  if (S.deckung) aufgebenDeckung(S); S.seite = null; S.absitzen = null; if (fahrspurFrei(z, ctx, dt)) return;
  if (Math.hypot(b.x - z.x, b.z - z.z) < 1) { z.anim = ZA.stehen; z.geduckt = true; z.blick = b.blick; return; }
  if (!vor(z, { x: b.x, z: b.z, e: 0 }, EIL.tempo, ctx, dt)) { z.haengtN = 0; if ((b.haengt = (b.haengt ?? 0) + dt) > 8 && Math.hypot(b.x - z.x, b.z - z.z) < 9) { b.x = z.x; b.z = z.z; } }
}
function denken(z, ctx, dt) {
  const S = z.s, rnd = ctx.rnd;
  if (z.taumelT > 0) { z.taumelT -= dt; z.anim = ZA.treffer; return; }
  if (z.baut) { bauSchritt(z, ctx, dt); return; }   // 24.12. Bautrupp eines Vorpostens
  if (z.traeger && z.marsch) { traegerSchritt(z, ctx, dt); return; }   // 22.12. Nachschub-Träger kämpfen nicht
  if (z.trupp?.lauert?.(z, ctx, dt)) return;   // 24.12. lauert den Spielern auf (server/auflauern.mjs)
  if ((S.suchT -= dt) <= 0) { S.suchT = 0.25 + rnd() * 0.2; zielSuchen(z, ctx); S.panzer = ctx.panzer.length ? panzerNah(z, ctx) : null; }
  let ziel = z.ziel ? ctx.spieler.get(z.ziel) : null;
  if (z.ziel && !feind(z, z.ziel, ziel)) { z.ziel = null; ziel = null; S.sieht = false; }
  if (ziel) { if (S.sieht) { merke(z, ziel); ctx.sichtung?.(ziel.x, ziel.z, ziel.ebene ?? 0); } else z.verloren += dt; }
  if (z.seite === SEITE.BW && !z.stellung && !z.linieSP && ctx.artSchutz) {   // 20.12. Kampfstände der Linie: eigene Regel (server/linie.mjs)   // 0.99.145 feindlicher Artillerieschlag: raus aus dem Zielgebiet, dort hinlegen (server/artillerieschutz.mjs)
    const a = ctx.artSchutz(z);
    if (a) {
      S.deckung = null; S.phase = 'frei';
      if (!a.da) { if (!vor(z, { x: a.ziel.x, z: a.ziel.z, e: 0 }, LAUF, ctx, dt)) { z.haengtN = 0; S.art = null; } return; }
      S.lageBei = S.art; S.lage = LIEGEN; z.anim = ZA.stehen; z.hingelegt = true; z.blick = Math.atan2(a.mitte.x - z.x, a.mitte.z - z.z); return;
    }
  }
  if (z.stellung) { if (ziel && !S.sieht && z.verloren > MERKT) z.ziel = null; stellungHalten(z, ziel, ctx, dt); return; }   // 0.75.0 Hausbesatzung
  if (S.absitzen) {   // 0.97.0 gerade vom Fahrzeug gesprungen: Deckung gegen die Gefahr suchen (server/vorruecken.mjs); erst volle, nach 1,5 s auch niedrige Deckung, 6 s lang
    const g = S.absitzen; g.t = (g.t ?? 6) - dt; if (g.t <= 0) S.absitzen = null;
    else if (!(S.suchPause > 0) && decken(z, g, ctx, { voll: g.t > 4.5, min: 5, max: Math.max(30, abst(g, z) + 15), wunsch: Math.max(15, abst(g, z) - 5), radius: 22, seite: S.flanke })) { S.deckung.marsch = true; S.deckung.halt = g.halt ?? 5 + rnd() * 6; S.absitzen = null; }
  }
  if (fahrspurFrei(z, ctx, dt)) return;   // 9.12. eigenes Fahrzeug kommt: aus der Fahrspur gehen
  if (z.trupp?.begleit && mitgehen(z, ziel, ctx, dt)) return;   // 26.12. befreiter Kamerad: bleibt beim Befreier
  if (z.trupp?.eil && eilmarsch(z, ziel, ctx, dt)) return;   // 24.12. Trupp des A400M auf dem Weg zu seinem Auftrag
  const fern = S.panzer && S.panzerD > PANZER_WAHR.gefahr;   // 25.12. ein Panzer in 300 m hielt Sturmtrupps an der Tür fest (7 von 12 Läufen): Wer ein Haus stürmt, macht weiter; die anderen, wenn sie keine Deckung finden
  if (S.panzer && !z.linieSP && !(fern && z.sturm) && (S.panzerD <= PANZER_WAHR.gefahr || !(ziel && S.sieht))) {   // 20.12. im Kampfstand bleibt man im Graben   // 0.99.150 ferner Panzer: wer selbst im Gefecht ist, kämpft weiter
    S.seite = null; if (GEGNER_WAFFEN[GEGNER[z.soldat].waffe].rakete && raketenUebrig(z) && S.panzerD <= PANZER_WAHR.jagd && panzerJagd(z, ctx, dt)) return;   // 10.12. ohne Raketen versteckt er sich wie die anderen
    // 0.99.20 versteckt vor dem Panzer, aber von anderer Seite getroffen: wer den Schützen sieht und ihn erreicht, schießt zurück (sonst hockte er unter Beschuss endlos)
    if (ziel && S.sieht && (ctx.zeit ?? 0) - (S.getroffen ?? -1e9) < 6 && abst(ziel, z) <= GEGNER_WAFFEN[GEGNER[z.soldat].waffe].reich) { gefecht(z, ziel, ctx, dt); return; }
    if (verstecken(z, ctx, dt) !== false || !fern) return;
  }
  if (abhauen(z, ctx, dt)) return;   // 0.99.20 allein gegen Übermacht (wie die Spieler-Bots, server/botlage.mjs)
  if (S.deckung?.panzer || S.deckung?.jagd) aufgebenDeckung(S);
  if (z.trupp?.art === 'rueckzug' && rueckzug(z, ziel, ctx, dt)) return;
  if (z.trupp?.art === 'hinterhalt' && lauern(z, ctx, dt)) return;
  if (z.sturm?.(z, ziel, ctx, dt)) return;   // 0.99.0 Häuserkampf: Sturmtrupp an der Tür, im Haus (server/haeuserkampf.mjs)
  if (!ziel && !S.deckung && z.trupp?.begleiter?.(z, ctx, dt)) return;   // 0.97.0 Begleitinfanterie hinter dem Panzer (server/vorruecken.mjs)
  if (S.seite) {
    const p = S.seite;
    if ((p.t -= dt) <= 0 || hin(z, p, LAUF, ctx, dt)) S.seite = null; else return;
  }
  deckungTaugtNicht(z, ctx);
  if (ziel) { gefecht(z, ziel, ctx, dt); return; }
  if (S.deckung && S.druck > 0) {   // beschossen, aber niemanden gesehen: in Deckung bleiben
    if (S.phase === 'hin') { if (hin(z, S.deckung, LAUF, ctx, dt)) { S.phase = 'ducken'; S.phaseT = S.deckung.halt ?? S.phaseT; } else if (S.klemmt > 1) aufgebenDeckung(S); return; }
    z.anim = ZA.stehen; z.geduckt = true; return;
  }
  const D = S.deckung;
  if (D?.marsch) {   // im Anmarsch: von Deckung zu Deckung, kurz sichern, weiter
    if (S.phase === 'hin') { if (hin(z, D, LAUF, ctx, dt)) { S.phase = 'ducken'; S.phaseT = D.halt ?? 1 + rnd() * 2.5; } else if (S.klemmt > 1) aufgebenDeckung(S); return; }
    z.anim = ZA.stehen; z.geduckt = true; if ((S.phaseT -= dt) <= 0) { aufgebenDeckung(S); S.suchPause = 0; }
    return;
  }
  if (D) aufgebenDeckung(S);
  if (z.punkt) {   // Geräusch (laermHoeren) nachgehen
    if (Math.hypot(z.punkt.x - z.x, z.punkt.z - z.z) < 3 || zuNahAmPanzer(z.punkt, ctx, z.seite) || !vor(z, z.punkt, GEH, ctx, dt, true)) z.punkt = null;
    return;
  }
  const m = z.trupp?.ziel;
  const me = m?.e ?? 0, anderesGeschoss = !!m && (z.ebene ?? 0) !== me;   // 13.12. Ziel in der Tiefgarage: erst über Rampe/Treppe hinunter, oben darüber ist nicht „da“
  if (m && (anderesGeschoss || Math.hypot(m.x + S.vx - z.x, m.z + S.vz - z.z) > MARSCH_DA) && (z.trupp.jagt || !zuNahAmPanzer(m, ctx, z.seite))) {   // 25.12. jagt: Panzerabwehrtrupp Luchs (server/landebahn.mjs) geht auf den Panzer zu, bis er ihn sieht – dann panzerJagd
    if (inReihe(z, m, ctx, dt)) return;
    const d = Math.hypot(m.x - z.x, m.z - z.z);
    if (!anderesGeschoss && d < MARSCH_DECKUNG && !S.ecke && !(S.suchPause > 0) && darfLos(z) && decken(z, { x: m.x, z: m.z, e: me }, ctx, { voll: true, min: MARSCH_DA - 2, max: d - 5, wunsch: d - 13, radius: 14, seite: S.flanke })) { S.deckung.marsch = true; los(z); return; }
    if (!vor(z, { x: m.x + S.vx, z: m.z + S.vz, e: me }, d > MARSCH_DECKUNG || anderesGeschoss ? LAUF : GEH, ctx, dt, !anderesGeschoss)) { S.vx = (rnd() - 0.5) * 12; S.vz = (rnd() - 0.5) * 12; z.haengtN = 0; }
    return;
  }
  z.anim = ZA.stehen; if ((S.schau -= dt) <= 0) { S.schau = 1.5 + rnd() * 3; z.blick = rnd() * Math.PI * 2; }
}

// 26.12. Befreite Gefangene (trupp.begleit = der Befreier): sie blieben im Feuergefecht an Ort und Stelle und fielen dort nach und nach, der Auftrag scheiterte in allen Gebieten.
// Jetzt laufen sie dem Befreier nach, sobald er weiter als MITGEHEN.ab m weg ist, und kämpfen erst wieder, wenn sie auf MITGEHEN.bis m heran sind
export const MITGEHEN = { ab: 14, bis: 7 };
function mitgehen(z, ziel, ctx, dt) {
  const S = z.s, t = z.trupp, p = ctx.spieler.get(t.begleit) ?? t.ziel; if (!p) return false;
  const d = Math.hypot(p.x - z.x, p.z - z.z); S.mit = d > (S.mit ? MITGEHEN.bis : MITGEHEN.ab); if (!S.mit) return false;
  if (S.deckung) aufgebenDeckung(S); S.lage = null; z.hingelegt = false; z.geduckt = false; z.punkt = null;
  if (!vor(z, { x: p.x + S.vx * 0.4, z: p.z + S.vz * 0.4, e: p.ebene ?? p.e ?? 0 }, LAUF, ctx, dt)) { S.vx = (ctx.rnd() - 0.5) * 12; S.vz = (ctx.rnd() - 0.5) * 12; z.haengtN = 0; }
  return true;
}

// 0.99.20 Abhauen – dieselbe Regel wie für die Spieler-Bots (server/botlage.mjs abhauenSchritt): sieht er Feinde und hat keine Schusswaffe oder steht allein
// (keiner der eigenen Seite im Umkreis ABHAUEN.eigenR m) gegen mindestens ABHAUEN.uebermacht, rennt er von voller Deckung zu voller Deckung weg, ohne sich hinzulegen,
// und bleibt dabei, bis er ABHAUEN.frei s keinen Feind mehr gesehen hat. Gezählt wird höchstens 1×/s.
export const ABHAUEN = { takt: 1, feindR: 100, eigenR: 30, uebermacht: 3, frei: 5 };
function lageZaehlen(z, ctx) {
  let feindN = 0, sx = 0, sz = 0, eigen = 1;
  for (const [id, p] of ctx.spieler) {
    if (!feind(z, id, p)) continue; const d = abst(p, z);
    if (d > ABHAUEN.feindR || d > Math.min(sichtweite(p, ctx, z), sichtGrenze(ctx, p)) || !siehtZiel(z, p, ctx)) continue;
    feindN++; sx += p.x; sz += p.z;
  }
  for (const q of ctx.alle()) if (q !== z && q.soldat && !q.tot && q.seite === z.seite && abst(q, z) <= ABHAUEN.eigenR) eigen++;
  for (const [id, p] of ctx.spieler) if (!istSoldatZiel(id) && !istMensch(id) && p && !p.tot && (p.seite ?? SEITE.BW) === z.seite && abst(p, z) <= ABHAUEN.eigenR) eigen++;
  return { feindN, eigen, schwer: feindN ? { x: sx / feindN, z: sz / feindN, e: 0 } : null };
}
const ABHAUEN_RICHTUNG = [0, 0.7, -0.7, 1.3, -1.3, 1.9, -1.9];   // Winkel zur Fluchtrichtung, der Reihe nach
function abhauen(z, ctx, dt) {
  const S = z.s, jetzt = ctx.zeit ?? 0;
  if (ctx.einst?.spielart !== 'gefecht' || z.stellung || z.trupp?.art === 'hinterhalt' || S.mutBis > jetzt) { S.abhauen = null; return false; }
  if ((S.abhauenT = (S.abhauenT ?? ctx.rnd() * ABHAUEN.takt) - dt) <= 0) {
    S.abhauenT = ABHAUEN.takt;
    const L = lageZaehlen(z, ctx), ohne = !GEGNER_WAFFEN[GEGNER[z.soldat]?.waffe]?.reich;
    if (L.feindN > 0 && (ohne || (L.eigen <= 1 && L.feindN >= ABHAUEN.uebermacht))) {
      if (!S.abhauen) { S.abhauen = { seit: jetzt }; aufgebenDeckung(S); S.ecke = null; }
      S.abhauen.gesehen = jetzt; S.abhauen.feind = L.schwer;
    }
  }
  const H = S.abhauen; if (!H) return false;
  if (jetzt - H.gesehen >= ABHAUEN.frei) { S.abhauen = null; aufgebenDeckung(S); z.ziel = null; return false; }   // weg genug: wieder normal (das alte Ziel vergessen)
  const g = H.feind ?? z.zuletzt ?? { x: z.x + 1, z: z.z, e: 0 }, d = abst(g, z);
  z.gedanke = 'Übermacht – haut ab';
  if (S.deckung?.flucht && S.phase === 'hin') { if (hin(z, S.deckung, LAUF, ctx, dt) || S.klemmt > 1) S.phase = 'da'; return true; }
  if (S.deckung?.flucht && jetzt - H.gesehen > 1.5) { z.anim = ZA.stehen; z.geduckt = true; return true; }   // in voller Deckung, nicht mehr gesehen: geduckt warten
  aufgebenDeckung(S);
  if (decken(z, { x: g.x, z: g.z, e: 0 }, ctx, { voll: true, min: 8, max: 70, wunsch: d + 25, radius: 25 })) { S.deckung.flucht = true; return true; }
  // keine Deckung: einfach weg vom Feind; ist geradeaus kein Weg (Haus, Zaun), reihum schräg und seitlich – die zuletzt brauchbare Richtung bleibt
  const F = S.abhauenFort; if (!F || jetzt - F.t >= 1) {   // pendelt er an einem Zaun oder in einer Hausecke (netto < 0,6 m in 1 s), nächste Richtung
    if (F && Math.hypot(z.x - F.x, z.z - F.z) < 0.6) S.abhauenK = ((S.abhauenK ?? 0) + 1) % ABHAUEN_RICHTUNG.length;
    S.abhauenFort = { x: z.x, z: z.z, t: jetzt };
  }
  const w0 = Math.atan2(z.x - g.x, z.z - g.z), k0 = S.abhauenK ?? 0;
  for (let n = 0; n < ABHAUEN_RICHTUNG.length; n++) {
    const k = (k0 + n) % ABHAUEN_RICHTUNG.length, w = w0 + ABHAUEN_RICHTUNG[k], p = { x: z.x + Math.sin(w) * 20, z: z.z + Math.cos(w) * 20, e: 0 };
    if (ctx.kollision.blockiert(p.x, p.z, 0.5, 0)) continue;
    if (vor(z, p, LAUF, ctx, dt)) { S.abhauenK = k; return true; }
  }
  z.anim = ZA.stehen; S.abhauenK = 0;
  return true;
}

// 0.91.0 Angriffstrupp in der Reihe (Gregor: „Angriffstrupp mit Hand auf der Schulter“): Der Erste geht geduckt voraus, jeder folgt seinem Vordermann
// REIHE.abstand m dahinter (der Client legt ihm die Stützhand auf die Schulter, client/soldatpose.mjs). Bei Feindkontakt löst sich die Reihe auf (für immer).
export const REIHE = { abstand: 0.75, auf: 4, tempo: 1.3, nach: 1.35, kontakt: 30, ab: 110, still: 1.5, warten: 5 };   // ab: erst so nah am Ziel, vorher laufen sie wie gewohnt
function inReihe(z, m, ctx, dt) {
  const t = z.trupp, S = z.s; if (!t?.reihe) return false;
  if ((t.gesehen && ctx.zeit - t.gesehen.t < REIHE.kontakt) || S.druck > 0 || S.sieht || z.ziel) { t.reihe = false; return false; }
  if (Math.hypot(m.x - z.x, m.z - z.z) > REIHE.ab) return false;
  const l = t.glieder ?? [], i = l.indexOf(z); if (i < 0) return false;
  if (i === 0) { vor(z, { x: m.x, z: m.z, e: 0 }, REIHE.tempo, ctx, dt, true); return true; }
  return reiheFolgen(z, l[i - 1], ctx, dt);
}
// Hintermann: REIHE.abstand m hinter dem Vordermann p, aufschließen wenn zurückgefallen (auch für server/haeuserkampf.mjs hinauf)
// 0.99.153 Paket G (Gregor: „Ein Trupp tritt auf der Stelle bzw. bleibt an engen Treppen hängen“): bisher lag der Platz REIHE.abstand m hinter dem BLICK des Vordermanns.
// Stand der Vordermann und sah sich um (am Marschziel alle paar Sekunden eine neue Blickrichtung), sprang der Platz im Kreis um ihn herum, oft in eine Wand oder neben
// die Treppe – die ganze Reihe lief dann im Gehschritt auf der Stelle, ohne dass es als Hänger zählte. Jetzt zieht der Vordermann einen Schlepppunkt hinter sich her
// (p.spur: bleibt liegen, bis er weiter als REIHE.abstand weg ist, und rückt dann auf seiner Spur nach): der Platz liegt immer dort, wo der Vordermann eben ging – frei,
// auf der Treppe in der Treppenspur – und ruht, wenn er steht. Kommt der Hintermann nicht näher (REIHE.still s), nimmt er den Weg (Türen, Ecken); geht auch das nicht, steht er.
function schlepppunkt(p, ctx) {
  const e = p.ebene ?? 0; let s = p.spur;
  if (!s || Math.hypot(p.x - s.x, p.z - s.z) > REIHE.auf) {
    s = p.spur = { x: p.x - Math.sin(p.blick ?? 0) * REIHE.abstand, z: p.z - Math.cos(p.blick ?? 0) * REIHE.abstand, e };
    if (ctx.kollision.blockiert(s.x, s.z, ZOMBIE_RADIUS, e) || !ctx.kollision.sichtfrei(p.x, p.z, s.x, s.z, e, e)) { s.x = p.x; s.z = p.z; }
  }
  const ds = Math.hypot(p.x - s.x, p.z - s.z);
  if (ds > REIHE.abstand) { const f = REIHE.abstand / ds; s.x = p.x + (s.x - p.x) * f; s.z = p.z + (s.z - p.z) * f; }
  s.e = e; return s;
}
export function reiheFolgen(z, p, ctx, dt, tempo = REIHE.tempo * REIHE.nach) {
  const s = schlepppunkt(p, ctx), d = Math.hypot(s.x - z.x, s.z - z.z), F = z.reiheF ??= { d, t: 0 };
  if (d > REIHE.auf || (z.ebene ?? 0) !== s.e) { F.d = d; F.t = 0; vor(z, { x: s.x, z: s.z, e: s.e }, LAUF, ctx, dt); return true; }   // aufschließen (auch über die Treppe)
  if (d < 0.12 || (Math.hypot(p.x - s.x, p.z - s.z) < REIHE.abstand * 0.6 && Math.hypot(p.x - z.x, p.z - z.z) < REIHE.abstand)) { F.d = d; F.t = 0; z.blick = p.blick; z.anim = d >= 0.12 || p.anim !== ZA.gehen ? ZA.stehen : ZA.gehen; return true; }   // am Platz (oder der Schlepppunkt liegt noch unter dem Vordermann: nicht in ihn hineinlaufen)
  if (d < F.d - 0.08 || d > F.d + 0.6) { F.d = d; F.t = 0; } else F.t += dt;
  if (F.t > REIHE.still) {   // kommt nicht näher: über den Weg; führt keiner hin (oder nach REIHE.warten s immer noch nicht), stehen bleiben statt auf der Stelle zu gehen
    if (F.t > REIHE.still + REIHE.warten * 2) { F.d = d; F.t = 0; }
    if (F.t > REIHE.still + REIHE.warten || !vor(z, { x: s.x, z: s.z, e: s.e }, tempo, ctx, dt)) { z.anim = ZA.stehen; z.blick = Math.atan2(p.x - z.x, p.z - z.z); }
    return true;
  }
  z.blick = Math.atan2(s.x - z.x, s.z - z.z);
  z.anim = zombieGehen(z, z.blick, Math.min(tempo * dt, d), ctx) ? ZA.gehen : ZA.stehen;
  return true;
}

export const neuerSoldatZustand = rnd => ({ suchT: rnd() * 0.3, sieht: false, reak: 0, pause: 0, rest: 0, schussT: 0, stoesse: 0, seite: null, schau: 0, vx: (rnd() - 0.5) * 8, vz: (rnd() - 0.5) * 8,
  deckung: null, phase: 'frei', phaseT: 0, runden: 0, klemmt: 0, suchPause: 0, druck: 0, panzer: null, flanke: rnd() < 0.35 ? (rnd() < 0.5 ? -1 : 1) : 0 });

// er wird beschossen oder getroffen
// 11.12. Gregor: „direkter Beschuss“ (Treffer, knapp vorbei, auf ihn gezielt, naher Einschlag) wirkt mindestens 15 s: nur dann gehen sie gebückt und legen sich hin
export const BESCHUSS_S = 15;
export function unterBeschuss(z, s = 2.5) { const S = z.s; S.feuerT = BESCHUSS_S; S.druck = Math.max(S.druck, s); S.suchPause = Math.min(S.suchPause, 0.3); }

// 0.72.1 Stellung im Stehenbleiben: liegen oder knien. Je Platz einmal gewählt: hinter Büschen liegend, an Autos, Stämmen und Hausecken kniend,
// im freien Feld meist liegend oder kniend, Lauernde vor allem liegend. Liegende und Kniende sind kleinere Ziele.
export const LIEGEN = 2, KNIEN = 1, STEHEN = 0;
function stellung(z, ctx) {
  const S = z.s, D = S.deckung, r = ctx.rnd(), lauert = z.trupp?.art === 'hinterhalt';
  if (D?.flucht || S.abhauen) return KNIEN;   // 0.99.20 auf der Flucht nie hinlegen
  if (D?.busch) return LIEGEN;
  if (D?.guck) return r < 0.75 ? KNIEN : STEHEN;
  if (D) return lauert && r < 0.4 && !D.voll ? LIEGEN : KNIEN;
  if (lauert) return r < 0.7 ? LIEGEN : KNIEN;
  return r < 0.45 ? LIEGEN : r < 0.85 ? KNIEN : STEHEN;
}
// 11.12. Gregor: in Stellung legen nur noch bei direktem Beschuss; Ausnahme Hinterhalt und Scharfschützen
// 11.12. Gregor: kein Hin und Her – liegen oder aufgestanden gilt mindestens HALTEN_S (wer laufen muss, darf sofort hoch)
export const HALTEN_S = 3;
function haltungHalten(z, S, lag, ctx) {
  const jetzt = ctx.zeit ?? 0;
  if (z.tot || z.stellung || lag === z.hingelegt || jetzt - (S.lageSeit ?? -1e9) >= HALTEN_S) { if (lag !== z.hingelegt) S.lageSeit = jetzt; return; }
  if (lag && (z.anim === ZA.rennen || z.anim === ZA.gehen)) { S.lageSeit = jetzt; return; }
  z.hingelegt = lag; z.geduckt = !lag;
}
// 24.12. Gregor: „Die Schützen in Geretsried sollen ihr MG auch auflegen oder sich hinlegen zum Schießen, so wie in Königsdorf.“ Ein MG-Schütze mit Ziel legt sich hin, wenn er das Ziel
// auch liegend treffen kann (Sicht aus 35 cm Höhe: keine Mauer, kein Auto, keine Kuppe dazwischen), sonst kniet er und legt das MG auf seine Deckung auf. Geprüft alle MG_PRUEF_S s.
export const MG_PRUEF_S = 3;
export const istMg = z => /mg|pkm/.test(GEGNER[z.soldat]?.waffe ?? '');
function mgLage(z, ctx) {
  const S = z.s, p = z.ziel && !S.deckung?.flucht && !S.abhauen && (S.sieht || z.anim === ZA.angreifen) ? ctx.spieler.get(z.ziel) : null; if (!p) { S.mgBis = 0; return null; }
  const jetzt = ctx.zeit ?? 0; if (S.mgLage != null && jetzt < (S.mgBis ?? 0)) return S.mgLage;
  const g = z.geduckt, l = z.hingelegt; z.geduckt = false; z.hingelegt = true;
  const frei = (z.ebene ?? 0) === (p.ebene ?? 0) && treffbar(z, p, ctx.kollision) && !ctx.gelaende?.verdeckt?.(augPunkt(z, ctx), augPunkt(p, ctx, 0)) && strahlFrei(z, p, ctx, p.hingelegt ? BRUST_LIEGT : BRUST) && !soldatPlatzBelegt(z, ctx.alle());
  z.geduckt = g; z.hingelegt = l; S.mgBis = jetzt + MG_PRUEF_S; return (S.mgLage = frei ? LIEGEN : KNIEN);
}
const darfLiegen = z => z.s.feuerT > 0 || z.trupp?.art === 'hinterhalt' || ['scharf', 'g28'].includes(GEGNER[z.soldat]?.waffe);
export function haltung(z, ctx) {   // ausgeführt für tests/mg_lage.test.mjs
  const S = z.s; z.hingelegt = false; if (!S.stg && !z.linieSP) z.aufgelegt = false;
  if (z.stellung) return;   // Hausbesatzung: kniet hinter dem Fenster (geduckt), feuert stehend
  if (z.imDraht) { z.imDraht = false; z.hingelegt = true; z.geduckt = false; return; }   // 20.12. robbt unter dem Stacheldraht durch (server/zombie_ki.mjs drahtVorn)
  const steht = !z.tot && (z.anim === ZA.angreifen || (z.anim === ZA.stehen && z.geduckt));
  if (!steht) { if (z.anim === ZA.rennen) S.lageBei = undefined; return; }
  const mg = istMg(z) && !S.stg && !z.linieSP ? mgLage(z, ctx) : null, bei = S.deckung ?? null, darf = darfLiegen(z) || mg !== null;
  if (S.lageBei !== bei || (darf && !S.lageDarf)) { S.lageBei = bei; S.lage = stellung(z, ctx); }   // neu beschossen: neu entscheiden
  S.lageDarf = darf; if (mg !== null) S.lage = mg;
  if (S.lage === LIEGEN && !darf) S.lage = KNIEN;   // Beschuss vorbei: aus der Stellung hoch
  if (S.lage === LIEGEN && soldatPlatzBelegt(z, ctx.alle())) S.lage = KNIEN;   // 0.99.57 wo schon einer liegt, kniet er (server/liegeplatz.mjs)
  if (S.lage === LIEGEN) { z.hingelegt = true; z.geduckt = false; }
  else if (S.lage === KNIEN) { const p = z.anim === ZA.angreifen && z.ziel ? ctx.spieler.get(z.ziel) : null; z.geduckt = !(p && autoDeckt({ x: z.x, z: z.z, ebene: z.ebene, geduckt: true }, p, ctx)); if (mg !== null && S.deckung) z.aufgelegt = true; }   // 0.75.0 hinter einem Auto: zum Feuern aufstehen (er schießt über die Motorhaube, man sieht ihn)
}
// 0.99.20 Steht er in einem Hindernis (Wrack, das um ihn herum entstand, Absitzen ohne freien Platz), kommt er nie heraus und die Hülle fängt alle Schüsse ab:
// auf die nächste freie Stelle (Ring bis 6 m) setzen
function rausAusHindernis(z, ctx) {
  const k = ctx.kollision, eb = z.ebene ?? 0; if (eb || z.stellung || z.sturm || z.kletter || !k.blockiert(z.x, z.z, 0.25, 0)) return false;   // Hausbesatzung, Sturmtrupp, Kletternde: nicht anfassen
  for (let d = 0.6; d <= 6; d += 0.6) for (let a = 0; a < 12; a++) {
    const w = a / 12 * Math.PI * 2, x = z.x + Math.sin(w) * d, zz = z.z + Math.cos(w) * d;
    if (!k.blockiert(x, zz, 0.45, 0) && !(ctx.innen?.hausAn?.(x, zz) >= 0)) { z.x = x; z.z = zz; return true; }
  }
  return false;
}
// 10.12. Bergetrupp (server/bergung.mjs): zum gefallenen Kameraden gehen und neben ihm knien; bei Feuer bricht er ab und kämpft
function bergeSchritt(z, ctx, dt) {
  const q = z.bergen; if (!q.tot || z.s.druck > 0 || z.ziel) { z.bergen = null; return false; }
  if (abst(z, q) > 1.1) { vor(z, { x: q.x, z: q.z, e: 0 }, GEH, ctx, dt); return true; }
  z.anim = ZA.stehen; z.geduckt = true; z.blick = Math.atan2(q.x - z.x, q.z - z.z); return true;
}
// 0.99.150 Paket E (Gregor 11.12.: „Hüfte gleitet beim Aufstehen ~0,5 m“): wer aus der Bauchlage aufsteht, steht danach über seinen Füßen – der Standort rückt beim Aufstehen
// um aufstehRueck m entgegen der Blickrichtung (gemeinsam/lagezeiten.mjs), der Clip im Client bleibt mit Händen und Füßen am Platz statt zu gleiten. Wand dahinter: so weit es geht.
export function aufstehenRuecken(z, ctx) {
  const r = aufstehRueck(zombieHoehe(z.id, z.typ)), tx = z.x - Math.sin(z.blick ?? 0) * r, tz = z.z - Math.cos(z.blick ?? 0) * r;
  const neu = ctx.kollision?.bewege ? ctx.kollision.bewege(z.x, z.z, tx, tz, ZOMBIE_RADIUS, z.ebene ?? 0) : [tx, tz]; z.x = neu[0]; z.z = neu[1];
}
// 0.99.150 Gregor 11.12. (Nachtrag): ebenso beim Hinlegen um hinlegVor m in Blickrichtung nach vorn – dort liegt die Hüfte am Ende des Clips, die Füße bleiben, wo er stand
export function hinlegenVor(z, ctx) {
  const r = hinlegVor(zombieHoehe(z.id, z.typ)), tx = z.x + Math.sin(z.blick ?? 0) * r, tz = z.z + Math.cos(z.blick ?? 0) * r;
  const neu = ctx.kollision?.bewege ? ctx.kollision.bewege(z.x, z.z, tx, tz, ZOMBIE_RADIUS, z.ebene ?? 0) : [tx, tz]; z.x = neu[0]; z.z = neu[1];
}
export function soldatDenken(z, ctx, dt) {
  const S = z.s;
  z.haemmerTuer = null; z.kletterWunsch = null; z.geduckt = false; z.hingelegt = false; if (z.umgehT > 0) z.umgehT -= dt; if (z.seitT > 0) z.seitT -= dt; if (z.pfZwang > 0) z.pfZwang -= dt; z.tickNr = (z.tickNr ?? 0) + 1;
  if (S.druck > 0) S.druck -= dt; if (S.feuerT > 0) S.feuerT -= dt; if (S.suchPause > 0) S.suchPause -= dt;
  ctx.dt = dt; z.schaut = undefined; if (z.laedtT > 0) z.laedtT -= dt; if (z.humpelt > 0) z.humpelt -= dt;
  if (z.verwundet && !z.tot) { verwundetSchritt(z, ctx, dt); return; }   // 25.12. server/verwundete.mjs
  if (z.rettet && !z.tot && !z.reiter && retterSchritt(z, ctx, dt, (q, p) => vor(q, p, LAUF, ctx, dt))) { S.lag = false; return; }
  if (z.reiter) { z.anim = ZA.stehen; z.geduckt = false; z.hingelegt = false; return; }
  if (z.kletter) { kletterSchritt(z, ctx, dt); return; }   // 0.99.59 steigt durch ein zerschossenes Fenster (server/ki_klettern.mjs, wie die Zombies); Treffer: fällt zurück
  if ((S.klemmPruef = (S.klemmPruef ?? ctx.rnd()) - dt) <= 0) { S.klemmPruef = 1; rausAusHindernis(z, ctx); }   // 0.99.20 im Wrack/Hindernis gefangen: hinaus   // 0.97.0 sitzt auf einem Fahrzeug (server/vorruecken.mjs setzt Ort und Blick)
  if (z.bergen && !z.tot && bergeSchritt(z, ctx, dt)) { S.lag = false; return; }
  const x0 = z.x, z0 = z.z, lag = !!S.lag;
  denken(z, ctx, dt);
  if (z.kletterWunsch && !z.tot && !z.stellung) { if (kletterVersuchen(z, z.kletterWunsch, ctx)) return; }   // 0.99.59 Innen.lenken führt durchs Fenster: einsteigen
  haltung(z, ctx);
  haltungHalten(z, S, lag, ctx);
  // 0.97 Hinlegen/Aufstehen dauern (Bewegungsaufnahme im Client, client/lagewechsel.mjs): so lange bleibt er am Ort und schießt nicht
  if (lag !== z.hingelegt && !z.tot && !z.stellung) { const r = Math.max(0, S.lageT ?? 0); S.lageT = z.hingelegt ? HINLEGEN_S * (1 - r / AUFSTEHEN_S) : AUFSTEHEN_S * (1 - r / HINLEGEN_S); S.reak = Math.max(S.reak, S.lageT); }   // mittendrin umentschieden: der Client spielt den anderen Clip ab der gespiegelten Stelle
  S.lag = z.hingelegt;
  if (S.lageT > 0) { S.lageT -= dt; if (z.anim === ZA.gehen || z.anim === ZA.rennen) { z.x = x0; z.z = z0; z.anim = ZA.stehen; z.geduckt = false; } }
  if (lag && !z.hingelegt && !z.tot && !z.stellung) aufstehenRuecken(z, ctx);   // 0.99.150 steht über seinen Füßen auf (client/lagewechsel.mjs)
  if (z.hingelegt && !z.tot && !z.stellung) { const d = Math.hypot(z.x - x0, z.z - z0), m = TEMPO_KRIECHEN * dt; if (d > m) { z.x = x0 + (z.x - x0) * m / d; z.z = z0 + (z.z - z0) * m / d; } }   // Gregor 8.12.: liegend höchstens Kriechtempo
  if (!lag && z.hingelegt && !z.tot && !z.stellung) hinlegenVor(z, ctx);   // 0.99.150 nach der Kriechtempo-Grenze (sonst gekappt)
  // 22.12. Gregor: Nachschub-Träger „laufen geduckt“ (server/nachschub.mjs): mit Rucksack nie im Laufschritt, höchstens NACHSCHUB.tempo, immer gebückt
  if (z.traeger && !z.tot && !z.hingelegt) { const d = Math.hypot(z.x - x0, z.z - z0), m = NACHSCHUB.tempo * dt; if (d > m) { z.x = x0 + (z.x - x0) * m / d; z.z = z0 + (z.z - z0) * m / d; } if (z.anim === ZA.rennen) z.anim = ZA.gehen; }
  if (z.anim === ZA.gehen) z.geduckt = S.feuerT > 0 || !!z.traeger;   // 11.12. Gregor: gebückt gehen nur unter direktem Beschuss (client/soldatpose.mjs); rennen ist nie gebückt
  if (z.haemmerTuer && ctx.tueren && !z.tot) ctx.tueren.schlag(z.haemmerTuer, dt, z);   // Türen treten sie auf
}
