// 0.69.0 Gefecht: Einschläge (Granate, Panzergranate, schwere Bombe). Der Server entscheidet, was zu Bruch geht (Bäume, Zäune, Wandlöcher), wer flieht,
// und merkt sich die Krater; Feuer, Rauch und fliegende Trümmer rechnet jeder Client selbst (client/truemmer.mjs).
// Server → Client 'bum': { l: [[x, y, z in cm, Stärke 1–3, Saat, im/am Haus 0/1, Trichter 0 keiner | 1 Schüssel | 2 flache Mulde im Belag]], neu: 1 eben passiert | 0 Stand für Neue }
//   oder { m: [[x, z in cm, Saat]] } (26.12. Mulden von Handgranaten, client/mulden.mjs) oder { leer: 1 } (neues Spiel) oder { weg: [[x, z in cm]] } (ältester frischer Trichter fällt aus der Liste: wieder eben)
import { HD_EB, istDach } from '../gemeinsam/hochdach.mjs';
import { flugRichtung } from '../gemeinsam/regeln.mjs';
import { splitterAnteil } from './sicht.mjs';   // 21.12. Drachenzähne, Fahrzeuge, Kisten halten Splitter ab
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import { artillerieAlarm } from './artillerieschutz.mjs';
import { SPRENGWEITE } from '../gemeinsam/zaeune.mjs';
import { artillerieDarf, gegenSeite } from './artillerieregel.mjs';
import { MULDE } from '../gemeinsam/mulde.mjs';
import { TRICHTER, trichterMass } from '../gemeinsam/erdwerke.mjs';   // 20.12. echte Trichter
export const ANFLUG_S = 1.5, ANFLUG_HOERT = 400;   // 14.12. s zwischen Abschuss-Meldung und Einschlag; m, bis zu denen man den Anflug hört
export const TUER_BRICHT = { 1: 1.6, 2: 2.4, 3: 3.4 };   // 13.12. m um den Einschlag, in denen eine Haustür zerbricht (Handgranate 1,2)
export const EINSCHLAG = {
  1: { baum: 1.2, zaun: 1.5, hecke: false, loch: 0, flucht: 28, abstand: 14 },
  2: { baum: 2.8, zaun: 2.8, hecke: true, loch: 2.2, flucht: 50, abstand: 20 },
  3: { baum: 6, zaun: 6, hecke: true, loch: 3.4, flucht: 90, abstand: 30 },
};
// 0.71.0 zufälliger Beschuss (Verwaltung „Zufälliger Einschlag alle“): Sprengwirkung je Stärke; `anteil` = so oft kommt diese Stärke
export const WIRKUNG = { 1: { radius: 5, soldat: 120, spieler: 50, anteil: 0.5 }, 2: { radius: 8, soldat: 250, spieler: 75, anteil: 0.25 }, 3: { radius: 13, soldat: 500, spieler: 120, anteil: 0.25 } };
export const ZUFALL_NAH = 40, ZUFALL_FERN = 110;   // m um einen Spieler; näher als ZUFALL_NAH an keinem (0.99.11 Gregor: nie näher als 40 m, vorher 12)
export const HAUS_FAKTOR = 1.25;   // 13.12. Gregor: Rakete ins Haus – drinnen stärker als im Freien (geschlossener Raum)
export const GRABEN_SCHUTZ = 1 / 3, GRABEN_GEDUCKT = 0.15;   // 20.12. Anteil der Sprengwirkung im Graben (LVL2 Stufe 5); geduckt bzw. liegend im Graben
// 24.12. Gregor: „Bin ich in einem Granattrichter vor Artillerieexplosionen geschützt?“ – jetzt ja: Abzug von der Sprengwirkung bei einem voll tiefen Trichter (≥ voll m),
// flacher anteilig; geduckt oder liegend deutlich mehr als stehend. Kein Schutz, wenn die Explosion im selben Trichter liegt
export const TRICHTER_SCHUTZ = { steht: 0.3, geduckt: 0.7, voll: 1 };
export const KRATER_MAX = 300;   // 0.96.0 Krater bleiben bis zum Neustart (vorher 40); der Client zeigt je nach Grafikstufe die jüngsten
// 26.12. Prüflauf: feindliche Panzer schossen auf den Spieler neben den Gefangenen, der Auftrag war mit zwei Sprenggranaten verloren. Explosionen, die kein Spieler ausgelöst hat: Gefesselte bleiben
// verschont, Befreite (sie begleiten einen Spieler) bekommen ein Drittel
export const GEFANGENE = z => (z.gefangen ? 0 : z.trupp?.begleit ? 1 / 3 : 1);
const ZIEL_SCHRITT = 0.4;

export class EinschlagSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.liste = []; this.mulden = []; this.t = null; }
  schritt(dt) {
    if (this.anflug?.length) for (const a of [...this.anflug]) if ((a.rest -= dt) <= 0) { this.anflug.splice(this.anflug.indexOf(a), 1); this.treffen(a); }   // 14.12. Granaten im Anflug
    const r = this.raum, alle = r.einst.spielart === 'gefecht' ? r.einst.truppen.einschlag : 0;
    if (!alle || !r.lauf.size || (r.aufklaerung?.schonRest?.() ?? 0) > 0) { this.t = null; return; }
    if (r.grossangriff?.ruhtN()) return;   // 0.99.85 Ruhephase nach einem Großangriff: keine Zufallseinschläge   // 0.99.11 nicht in den ersten 3 min
    const naechster = () => alle * (0.8 + this.rnd() * 0.4);
    this.t = Math.min(this.t ?? naechster(), alle * 1.2);
    if ((this.t -= dt) > 0) return;
    this.t = this.zufall() ? naechster() : 5;
  }
  // Granate oder Bombe irgendwo in der Umgebung eines Spielers; false = kein Platz gefunden
  zufall() {
    const r = this.raum, ps = [...r.lauf.values()], k = r.welt.kollision;
    for (let v = 0; v < 20 && ps.length; v++) {
      const p = ps[Math.floor(this.rnd() * ps.length)], w = this.rnd() * Math.PI * 2, d = ZUFALL_NAH + this.rnd() * (ZUFALL_FERN - ZUFALL_NAH), x = p.x + Math.sin(w) * d, z = p.z + Math.cos(w) * d;
      if ((k.grenze && !k.grenze.innen(x, z)) || ps.some(q => Math.hypot(q.x - x, q.z - z) < ZUFALL_NAH)) continue;
      if (!artillerieDarf(r, gegenSeite(p.seite ?? 'bw'), x, z, { x: p.x, z: p.z, r: ZUFALL_FERN })) continue;   // server/artillerieregel.mjs: der Gegner des Spielers schießt nur gegen Überzahl
      let a = this.rnd(), s = 1; while (s < 3 && (a -= WIRKUNG[s].anteil) > 0) s++;
      const haus = (r.welt.innen?.hausAn(x, z) ?? -1) >= 0, y = r.welt.gelaende.terrainAn(x, z) + (haus ? 1.4 : 0.2);
      // 14.12. Gregor: Ausbildung Sprengplatz – wer sie hat, hört die Granate ANFLUG_S lang anfliegen (je Stufe länger, gemeinsam/vorteile.mjs); Einschlag ANFLUG_S später
      this.anfliegen(x, z, s, gegenSeite(p.seite ?? 'bw'), null, y);
      return true;
    }
    return false;
  }
  // 20.12. Granate im Anflug (Zufallseinschlag, Feuervorbereitung server/linie.mjs): wer die Ausbildung hat, hört sie; Einschlag ANFLUG_S später
  anfliegen(x, z, s, seite, ursache = null, y = null) {
    const r = this.raum; const dach = r.welt.kollision.hoch?.an(x, z); y ??= dach ? dach.y + 0.2 : r.welt.gelaende.terrainAn(x, z) + ((r.welt.innen?.hausAn(x, z) ?? -1) >= 0 ? 1.4 : 0.2);
    (this.anflug ??= []).push({ x, y, z, s, seite, rest: ANFLUG_S, ursache });
    for (const [id, l] of r.lauf) { const w = Math.min(ANFLUG_S, vt(l.vt, 'sp', 'warnung')); if (w > 0 && !l.bot && Math.hypot(l.x - x, l.z - z) < ANFLUG_HOERT) r.clientSenden(id, 'anflug', [Math.round(x * 100), Math.round(z * 100), Math.round((ANFLUG_S - w) * 1000), Math.round(w * 1000)]); }
  }
  treffen({ x, y, z, s, seite, ursache }) { const r = this.raum; artillerieAlarm(r, null, x, z, seite); this.ausloesen(x, y, z, s); this.sprengen(x, z, s, null, ursache ?? 'Artillerie (Zufallseinschlag)'); r.zerst?.hallen?.artillerie(x, z, s); }   // 0.99.152 Hallen
  // Wirkung auf Soldaten, Spieler zu Fuß und Wachen; Wände schützen
  sprengen(x, z, s, von = null, ursache = 'Granate/Explosion') {   // ursache: Text der Todesanzeige (0.96.1)   // s: Stärke 1–3 oder eigene Werte { radius, soldat, spieler }
    const r = this.raum, W = WIRKUNG[s] ?? s, k = r.welt.kollision;
    if (!W.eb) r.zerst?.sprengen?.(x, z, 0, null, null, (W.radius ?? 5) * 0.5);   // 12.12. Haselsträucher in der halben Sprengweite werden kahl (Raketen, Drohnen, Kanonen)
    // 0.93.0 Gregor: „Im Safehouse sollen einschlagende Granaten keine Lebenspunkte abziehen“ – wer in der Kirche steht, bleibt heil
    const safe = r.chat?.safeHaus ?? -1, imSafe = o => safe >= 0 && r.welt.innen?.hausAn(o.x, o.z) === safe;
    // 13.12. W.splitter { radius, soldat, spieler }: außerhalb von W.radius noch Splitterschaden (Artillerie), am Rand von W.radius voll, nach außen bis 40 %
    // 13.12. Tiefgarage: tief in Rampe/Treppe (ab 70 %) schützt die Decke, außer die Explosion liegt in derselben Rampe
    const tg = k.tg, zE = tg?.nah(x, z) ? tg.zoneAn(x, z)?.zn : null, tiefIn = o => { if (!tg?.nah(o.x, o.z)) return false; const Z = tg.zoneAn(o.x, o.z); return !!Z && Z.p > 0.7 && Z.zn !== zE; };
    const eb = W.eb ?? ((W.haus ? istDach(W.haus.eb) : k.hoch?.an(x, z)) ? HD_EB : 0);   // 24.12. Einschlag auf einem Hochhausdach (gemeinsam/hochdach.mjs): es trifft, wer oben ist
      // 13.12. W.eb: Geschoss der Explosion (FPV-Drohne in der Tiefgarage)
    // 20.12. LVL2 Stufe 5 (Gregor „im Graben geschützt“): wer in einem Graben der Erdwerke steht, bekommt ⅓ – außer die Explosion liegt selbst im Graben (im Unterstand ist man nicht auf der Karte: server/linie.mjs)
    const ew = k.erdwerke, offen = ew && !ew.drin(x, z), hier = ew?.trichterBei?.(x, z) ?? null, unten = o => o.geduckt || o.hingelegt;
    const schutz = ew ? o => {
      if (ew.drin(o.x, o.z)) return offen ? (o.geduckt || o.hingelegt ? GRABEN_GEDUCKT : GRABEN_SCHUTZ) : 1;
      const T = ew.trichterBei?.(o.x, o.z); if (!T || T === hier) return 1;
      const tief = r.welt.gelaende.terrainAn(o.x, o.z) - r.welt.gelaende.hoeheAn(o.x, o.z); return 1 - (unten(o) ? TRICHTER_SCHUTZ.geduckt : TRICHTER_SCHUTZ.steht) * Math.max(0, Math.min(1, tief / TRICHTER_SCHUTZ.voll));
    } : null;
    const S = W.splitter, H = W.haus, stark = (o, voll, split = 0) => schutz && (o.ebene ?? 0) === 0 ? starkRoh(o, voll, split) * schutz(o) : starkRoh(o, voll, split), starkRoh = (o, voll, split = 0) => {
      if (imSafe(o)) return 0;
      if (H) { const d = Math.hypot(o.x - x, o.z - z); if (d <= W.radius && (o.ebene ?? 0) === H.eb && r.welt.innen?.hausAn(o.x, o.z) === H.hk) return voll * HAUS_FAKTOR * (1 - 0.6 * d / W.radius); }   // 13.12. W.haus: im getroffenen Haus schützt keine Wand
      if ((o.ebene ?? 0) !== eb || (eb === 0 && tiefIn(o))) return 0; const d = Math.hypot(o.x - x, o.z - z);
      if (d <= W.radius) return d < 0.6 || k.sichtfrei(x, z, o.x, o.z, eb) ? voll * (1 - 0.6 * d / W.radius) * splitterAnteil(r.welt, x, z, o, W.radius) : 0;
      return S && split && d <= S.radius && k.sichtfrei(x, z, o.x, o.z, eb) ? split * (1 - 0.6 * (d - W.radius) / (S.radius - W.radius)) * splitterAnteil(r.welt, x, z, o, W.radius) : 0;
    };
    for (const y of [...r.zombies.liste.values()]) {
      if (y.tot || (W.schont && y.soldat && y.seite === W.schont)) continue; const n = stark(y, W.soldat, S?.soldat) * (von ? 1 : GEFANGENE(y)); if (!n) continue;   // 0.77.0 Geschoss eines Soldaten: die eigene Seite bleibt verschont
      const tot = r.zombies.treffer(y, n, x, z, von, { rueck: 1.5, taumel: 0.8 }); r.broadcast('zt', [Math.round(y.x * 100), Math.round(y.z * 100), tot ? 1 : 0, 100, 0, Number(y.id), flugRichtung(x, z, y.x, y.z)]);
    }
    r.hinterland?.sprengen(o => stark(o, W.spieler, S?.spieler)); r.hinterland?.knall?.(x, z);   // 0.97.0 Polizisten und Feuerwehrleute im Hinterland
    for (const [id, l] of r.lauf) { let n = l.fz == null && !l.anBord ? stark(l, W.spieler, S?.spieler) : 0; if (n && (l.hingelegt || r.welt.gelaende?.graben?.drin?.(l.x, l.z))) n *= 1 - vt(l.vt, 'gk', 'splitter'); if (n) r.spielerGetroffen(id, n, false, 'splitter', 'rumpf', ursache); }   // 14.12. Ausbildung Grabenkampf: im Graben oder liegend weniger Splitter
    for (const [i, w] of (r.militaer?.wachen ?? []).entries()) { const n = !w.tot && r.einst.militaer?.sterblich ? stark(w, W.spieler, S?.spieler) : 0; if (n) r.militaer.treffer('~w' + i, n); }
  }
  // 13.12. Gregor („bei jeder Explosion“): Haustür in r m zerbricht samt Brettern (client/kriegsschaden.mjs bretterBei). Nicht am Safehouse/Lager,
  // nicht bei Explosionen hoch über dem Erdgeschoss (abgeschossene Drohne in der Luft). Auch Handgranaten (server/granaten.mjs explodieren)
  tuerBricht(x, y, z, r = TUER_BRICHT[1]) {
    const R = this.raum, innen = R.welt.innen, eb = Number.isFinite(y) ? innen?.ebeneBei(x, y, z) ?? 0 : 0, t = innen?.naechsteTuer(x, z, r, eb === 1 ? 1 : 0), safe = R.chat?.safeHaus ?? -1;
    if (!t || t.fenster || t.hk === safe) return false;
    const p = innen.haeuser[t.hk]?.plan; if (!p || p.lager || innen.tuerZustand(t.id) === 2 || (eb !== 1 && Number.isFinite(y) && y > p.yf + 3.5)) return false;
    innen.setzeTuer(t.id, 2); if (R.tueren) R.tueren.t = 0; return true;
  }
  // Einschlag am Punkt (x, y, z) mit Stärke 1–3
  ausloesen(x, y, z, staerke = 2) {
    const s = EINSCHLAG[staerke] ? staerke : 2, e = EINSCHLAG[s], r = this.raum, welt = r.welt, kol = welt.kollision, zerst = r.zerst;
    const haus = this.amHaus(x, z) ? 1 : 0, wz = { b: [], l: [], neu: 1 };
    zerst.sprengen(x, z, e.baum, wz);   // 12.12. Bäume fallen, Haselsträucher bis 1,5 · Radius werden kahl (server/zerstoerung.mjs)   // 20.12. vor dem Trichter: gefallene Bäume blockieren ihn nicht
    const eintrag = [Math.round(x * 100), Math.round(y * 100), Math.round(z * 100), s, Math.floor(this.rnd() * 1e6), haus, this.trichterArt(x, y, z, s, haus)];
    this.trichterSetzen(eintrag); if (!(y - welt.gelaende.terrainAn(x, z) > 4)) r.qualm?.staub(x, z, s);   // 21.12. Staub sperrt kurz die Sicht (nicht bei Treffern hoch in der Luft)
    if (!this.vergessen) { this.liste.push(eintrag); if (this.liste.length > KRATER_MAX) this.trichterWeg(this.liste.shift()); }   // Schießstand (vergessen): Krater nicht für Spätere merken
    r.broadcast('bum', { l: [eintrag], neu: 1 });
    if (zerst.einst.loecher && e.loch && haus) { const loch = zerst.lochReissen(x, y, z, e.loch); if (loch) wz.l.push(zerst.lochZeile(loch)); else zerst.einsturz?.wandTreffer(x, y, z, e.loch); }
    if (wz.b.length || wz.l.length || wz.k?.length || wz.a?.length) r.broadcast('wz', wz);
    if (kol.zaeune) {   // 25.12. nah am Einschlag aufgesprengt (gemeinsam/zaeune.mjs), weiter außen umgeworfen
      const n = kol.zaeune.aufsprengen(x, z, ...SPRENGWEITE[s], { ueber: Number.isFinite(y) ? y - welt.gelaende.terrainAn(x, z) : 0, stark: s > 1 }) + (s > 1 ? kol.zaeune.brechen(x, z, e.zaun, e.hecke) : 0); if (n) zerst.zaeuneMelden();
    }
    r.menschen?.knall(x, z, e.flucht);
    r.zombies.merkeLaerm(x, z);
    this.tuerBricht(x, y, z, TUER_BRICHT[s]);
    return eintrag;
  }
  // 20.12. Gregor: echte Trichter – 0 keiner, 1 Schüssel, 2 flache Mulde (Asphalt/Beton). Nicht im/am Haus, über der Tiefgarage, in der Luft, beim Üben, an festen Erdwerken
  // oder wo etwas Festes steht (geparkte Autos, Mauern würden schweben)
  trichterArt(x, y, z, s, haus) {
    const w = this.raum.welt, k = w.kollision, ew = k?.erdwerke;
    if (this.vergessen || haus || s < TRICHTER.ab || !ew?.kraterDazu) return 0;
    if (!Number.isFinite(y) || y - w.gelaende.terrainAn(x, z) > TRICHTER.hoch) return 0;
    if ((w.innen?.hausAn(x, z) ?? -1) >= 0 || k.tg?.nah(x, z)) return 0;
    const art = ['asphalt', 'beton'].includes(w.boden?.bei(x, z)) ? 2 : 1, { r } = trichterMass(s, art);
    if (ew.belegt(x, z, r) || k.tg?.nah(x, z, r * 1.5) || this.amHaus(x, z, r * 1.5)) return 0;
    if (k.blockiert(x, z, r * 0.6)) return 0;
    return art;
  }
  // 26.12. Handgranate: kleine Mulde im weichen Boden (nur im Freien, nicht im Graben, Trichter, Wasser oder Belag); bleibt wie die Trichter bis zum neuen Spiel und wird gespeichert
  mulde(x, y, z) {
    const w = this.raum.welt, k = w.kollision, ew = k?.erdwerke; if (this.vergessen) return null;
    if (!Number.isFinite(y) || Math.abs(y - w.gelaende.terrainAn(x, z)) > MULDE.hoch || [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].some(([a, b]) => !MULDE.boden.includes(w.boden?.bei(x + a * MULDE.rand, z + b * MULDE.rand)))) return null;
    if (Math.abs(w.gelaende.hoeheAn(x, z, 0) - w.gelaende.terrainAn(x, z)) > 0.05 || ew?.trichterBei?.(x, z) || ew?.drin?.(x, z)) return null;   // auf Podest, Rampe, Kai oder in einem Loch
    if (w.gelaende.terrainAn(x, z) < (w.gelaende.meer ?? -Infinity) + 0.1 || this.amHaus(x, z, 0.8) || k.tg?.nah(x, z) || k.blockiert(x, z, 0.3)) return null;
    const e = [Math.round(x * 100), Math.round(z * 100), Math.floor(this.rnd() * 1e6)]; if (this.mulden.some(m => Math.hypot(m[0] - e[0], m[1] - e[1]) < MULDE.abstand * 100)) return null;
    this.mulden.push(e); if (this.mulden.length > MULDE.max) this.mulden.shift(); this.raum.broadcast('bum', { m: [e] }); return e;
  }
  trichterSetzen(e) {
    const ew = this.raum.welt.kollision?.erdwerke; if (!e?.[6] || !ew?.kraterDazu) return null;
    const { r, t } = trichterMass(e[3], e[6]); this.mulden = this.mulden.filter(m => Math.hypot(m[0] - e[0], m[1] - e[2]) > r * 140); return (e.k = ew.kraterDazu(e[0] / 100, e[2] / 100, r, t));   // e.k wird nicht verschickt (JSON: Arrays ohne Zusatzfelder)
  }
  trichterWeg(e) {
    if (!e?.k) return; this.raum.welt.kollision?.erdwerke?.kraterWeg(e.k); e.k = null;
    this.raum.broadcast('bum', { weg: [[e[0], e[2]]] });
  }
  // gespeicherte Einschläge (server/weltstand.mjs): Liste übernehmen und die Trichter wieder eintragen
  laden(liste, mulden) { for (const e of liste ?? []) { this.trichterSetzen(e); this.liste.push(e); } this.mulden = [...(mulden ?? [])]; }
  amHaus(x, z, nah = 1.5) {
    const innen = this.raum.welt.innen; if (!innen) return false;
    return [[0, 0], [nah, 0], [-nah, 0], [0, nah], [0, -nah]].some(([a, b]) => innen.hausAn(x + a, z + b) >= 0);
  }
  // Punkt in Blickrichtung: die erste Hauswand auf dem Weg, sonst der Boden im Abstand der Stärke
  zielPunkt(l, staerke, abstand = null) {   // abstand: feste Entfernung in m (Testmenü 0.96.0: 21 m voraus)
    const welt = this.raum.welt, sx = Math.sin(l.blick), sz = Math.cos(l.blick), weit = abstand ?? EINSCHLAG[staerke].abstand;
    const drin = (welt.innen?.hausAn(l.x, l.z) ?? -1) >= 0;
    for (let d = 4; d <= weit * 1.6 && !drin; d += ZIEL_SCHRITT) {
      if ((welt.innen?.hausAn(l.x + sx * d, l.z + sz * d) ?? -1) < 0) continue;
      const x = l.x + sx * (d - ZIEL_SCHRITT), z = l.z + sz * (d - ZIEL_SCHRITT); return [x, welt.gelaende.terrainAn(x, z) + 1.4, z];
    }
    const x = l.x + sx * weit, z = l.z + sz * weit; return [x, welt.gelaende.terrainAn(x, z) + 0.2, z];
  }
  beitritt(client) {
    if (this.liste.length) client.send('bum', { l: this.liste, neu: 0 });
    if (this.mulden.length) client.send('bum', { m: this.mulden });
    if (this.raum.einst.spielart === 'gefecht') client.send('meldung', 'Krieg: Die Zivilisten fliehen vor den Einschlägen. Feindliche Trupps sind unterwegs.');
  }
  neuStart() { this.t = null; this.liste.length = 0; this.mulden = []; this.anflug = []; this.raum.welt.kollision?.erdwerke?.frischWeg?.(); this.raum.broadcast('bum', { leer: 1 }); }
}
