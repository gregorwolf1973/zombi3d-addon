// 0.55.0 Handgranate und Molotowcocktail: server-autoritativ. Nachricht 'werfen' [art, dx, dy, dz]; Server → Client: 'gw' Abwurf, 'ge' Explosion bzw. Brand beginnt.
import { vt, grabenSchutz, feuerSchutz } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import { GRANATEN_ARTEN, GRANATE, MOLOTOW, WURF_PAUSE, SCHRITT, WURF_TREFF, WURF_FREI, WURF_UEBUNG, wurfFaktor, abwurf, flug, brandRadius } from '../gemeinsam/granaten.mjs';
import { flaechenSchaden } from '../gemeinsam/kanone.mjs';
import { zuCm, flugRichtung } from '../gemeinsam/regeln.mjs';
import { NEBEL, nebelDeckel } from '../gemeinsam/nebel.mjs';
import { katalogEintrag } from '../gemeinsam/levelkatalog.mjs';
import { splitterAnteil } from './sicht.mjs';
import { SPRENGWEITE } from '../gemeinsam/zaeune.mjs';
import { windGrund } from '../gemeinsam/wetter.mjs';
import { RUF } from '../gemeinsam/stimmen.mjs';
import { laermHoeren } from './zombie_ki.mjs';
import { abstandZurHuelle } from './fahren.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';

export const HASEL_GRANATE = 3;   // m: so weit macht eine Handgranate Haselsträucher kahl
export class GranatSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.liste = []; this.braende = []; this.nebel = []; this.nr = 0; }
  // 12.12. Wind zum Wetter (gemeinsam/wetter.mjs windGrund), ohne Böen – wie die Mitte der Rauchwolke im Client (client/rauch.mjs)
  windJetzt() { const z = this.raum.zeit; if (!z?.wetter) return undefined; try { return windGrund(z.absStunde(), z.wetter(), z.saat, katalogEintrag(this.raum.einst?.level)?.wind); } catch { return undefined; } }
  neuStart() { this.liste = []; this.braende = []; this.nebel = []; }

  werfen(id, a) {
    const raum = this.raum, l = raum.lauf.get(id);
    if (!l || l.unten || l.fz != null || l.versteckt || l.anBord || (l.wurfBis ?? 0) > (this.zeit ?? 0) || !Array.isArray(a)) return null;
    const art = GRANATEN_ARTEN[a[0]], d = a.slice(1, 4).map(Number), n = Math.hypot(...d);
    if (!art || !d.every(Number.isFinite) || n < 0.5 || !(l.inv.zaehle(art) > 0)) return null;
    l.inv.entferne(art, 1); l.wurfBis = (this.zeit ?? 0) + WURF_PAUSE; l.w.aenderung = true;
    const eb = l.ebene ?? 0, wk = (1 + vt(l.vt, 'sp', 'wurf')) * wurfFaktor(l) * (raum.st?.u?.get(id)?.id === 'handgranate' ? WURF_UEBUNG : 1), dn = d.map(c => c / n * wk);   // 14.12. Ausbildung Sprengplatz/Handgranate: weiter werfen (Client rechnet mit derselben Richtung 'gw')
    const g = abwurf(art, l.x, l.z, raum.welt.gelaende.hoeheAn(l.x, l.z, eb), dn, eb); g.id = ++this.nr; g.von = id;
    this.liste.push(g);
    raum.broadcast('gw', [g.id, a[0], zuCm(l.x), zuCm(l.z), Math.round(dn[0] * 1000), Math.round(dn[1] * 1000), Math.round(dn[2] * 1000), eb]);
    if (art === 'granate') this.rufen(l, this.landung(g), id);
    return g;
  }

  // 0.73.0: ein feindlicher Soldat wirft eine Handgranate nach `ort`; der Abwurfwinkel wird so gewählt, dass sie möglichst nah dort aufkommt
  // 0.79.0 art 'rauch': Nebelwand (fliegt kürzer, darf näher am Werfer landen)
  feindWurf(z, ort, art = 'granate') {
    return this.wurfVon(z, { x: z.x, z: z.z, eb: z.ebene ?? 0 }, ort, art, [1]);
  }
  // 0.99.0 Wurf von einem beliebigen Abwurfort (Häuserkampf, server/haeuserkampf.mjs): `start` { x, z, eb } – auch auf einem anderen Geschoss als der Werfer (Treppe hinauf
  // ins Obergeschoss: Abwurf am oberen Treppenende). skalen: Wurfstärken (Anteil von WURF_KRAFT); kleinere lassen die Granate kurz vor dem Ziel aufkommen (in Räumen)
  wurfVon(z, start, ort, art = 'granate', skalen = [1]) {
    const welt = this.raum.welt, eb = start.eb ?? 0, w = Math.atan2(ort.x - start.x, ort.z - start.z), boden = welt.gelaende.hoeheAn(start.x, start.z, eb), zuender = this.zuender(art), min = art === 'rauch' ? 4 : (skalen.length > 1 ? 0 : GRANATE.radius);
    let best = null, bd = skalen.length > 1 ? 2.5 : (art === 'rauch' ? 6 : WURF_TREFF), land = null;
    for (const sk of skalen) for (let n = -0.25; n <= 0.75; n += 0.1) {
      const d = [Math.sin(w) * Math.cos(n) * sk, Math.sin(n) * sk, Math.cos(w) * Math.cos(n) * sk], g = abwurf(art, start.x, start.z, boden, d, eb);
      for (let t = 0; t < zuender; t += SCHRITT) flug(g, SCHRITT, welt.kollision, welt.gelaende);
      const ab = Math.hypot(g.x - ort.x, g.z - ort.z); if (ab < bd && Math.hypot(g.x - start.x, g.z - start.z) > min) { bd = ab; best = d; land = { x: g.x, z: g.z }; }
    }
    if (!best || (art === 'granate' && skalen.length === 1 && this.freundeAm(z.seite ?? 'n', land, eb, z))) return false;   // 11.12. nie auf Eigene (auch Spieler und Bots); der Häuserkampf (mehrere Skalen) plant den Stack an der Tür selbst
    const g = abwurf(art, start.x, start.z, boden, best, eb); g.id = ++this.nr; g.von = null; g.feind = true; g.seite = z.seite ?? 'n'; this.liste.push(g);
    this.raum.broadcast('gw', [g.id, GRANATEN_ARTEN.indexOf(art), zuCm(start.x), zuCm(start.z), Math.round(best[0] * 1000), Math.round(best[1] * 1000), Math.round(best[2] * 1000), eb]);
    if (art === 'granate') this.rufen(z, this.landung(g), z.id);
    return true;
  }
  // 11.12. steht ein Eigener (Spieler, Bot oder Soldat der Seite `seite`, nicht `werfer`) im Umkreis WURF_FREI um p, ohne Wand dazwischen?
  freundeAm(seite, p, eb, werfer = null) {
    const raum = this.raum, k = raum.welt.kollision, nah = q => (q.ebene ?? 0) === eb && Math.hypot(q.x - p.x, q.z - p.z) < WURF_FREI && k.sichtfrei(p.x, p.z, q.x, q.z, eb);   // hinter einer Wand trifft sie nicht (wie flaeche)
    for (const l of raum.lauf?.values() ?? []) if (l !== werfer && !l.unten && (l.seite ?? 'bw') === seite && nah(l)) return true;
    for (const q of raum.zombies?.liste?.values() ?? []) if (q !== werfer && q.soldat && !q.tot && !q.gefangen && q.seite === seite && nah(q)) return true;
    return eb === 0 && this.eigenesFahrzeugAm(seite, p);
  }
  // 16.12. Gregor: „die BW wirft Handgranaten auf eigene Panzer Leopard?“ – steht dort ein heiles Militärfahrzeug der eigenen Seite (Abstand zur Wanne, nicht zur Mitte)?
  eigenesFahrzeugAm(seite, p, rand = WURF_FREI) {
    const kw = this.raum.kriegswaffen; if (!kw?.fahrzeuge) return false;
    for (const { g, f } of kw.fahrzeuge()) {
      if (g?.platt || f.zerstoert || !(Math.abs(f.x - p.x) < 25 && Math.abs(f.z - p.z) < 25) || !(kw.istPanzer(f) || f.art === 'unimog' || FAHRZEUGE[f.art]?.ziel)) continue;
      if ((f.art === 'unimog' && !g?.kolonne ? 'bw' : kw.seiteVon(g, f)) === seite && abstandZurHuelle(f, p.x, p.z) < rand) return true;
    }
    return false;
  }
  // wo eine eben geworfene Granate liegen wird (Flug bis zum Zünden vorausgerechnet, an einer Kopie)
  landung(g) {
    const welt = this.raum.welt, k = { ...g }; for (let t = 0; t < this.zuender(g.art); t += SCHRITT) flug(k, SCHRITT, welt.kollision, welt.gelaende);
    return { x: k.x, z: k.z };
  }
  // 0.99.42 Paket A: der Werfer ruft „Handgranate!“, der Nächste am Einschlag (Soldat, Spieler oder Bot, nicht der Werfer) „Deckung!“ ('ruf', gemeinsam/stimmen.mjs)
  rufen(werfer, ziel, werferId) {
    const raum = this.raum, alle = [];
    for (const [id, l] of raum.lauf ?? []) if (id !== werferId && !l.unten && l.fz == null && !l.anBord) alle.push(l);
    for (const z of raum.zombies?.liste?.values() ?? []) if (z.soldat && !z.tot && !z.gefangen && z !== werfer && z.id !== werferId) alle.push(z);
    let wer = null, best = RUF.deckungUm; for (const q of alle) { const d = Math.hypot(q.x - ziel.x, q.z - ziel.z); if (d < best) { best = d; wer = q; } }
    // 0.99.150 Gregor 11.12.: je Empfänger ein Merker „fremd“ (Sprecher auf der Gegenseite) – der Client nimmt dann die nicht gewählte Sprache
    const senden = (m, sprecher) => { for (const c of raum.clients ?? []) { const l = raum.lauf.get(c.sessionId); c.send('ruf', [...m, (sprecher?.seite ?? 'bw') !== (l?.seite ?? 'bw') ? 1 : 0]); } };
    senden([0, zuCm(werfer.x), zuCm(werfer.z), 0], werfer);
    if (wer) senden([1, zuCm(wer.x), zuCm(wer.z), Math.round(RUF.verzug[0] + this.rnd() * (RUF.verzug[1] - RUF.verzug[0]))], wer);
    raum.gerufen?.push([werfer, wer]);   // Tests
    return wer;
  }
  zuender(art) { return art === 'rauch' ? NEBEL.zuender : GRANATE.zuender; }
  schritt(dt) {
    this.zeit = (this.zeit ?? 0) + dt;
    const raum = this.raum, welt = raum.welt;
    // Wie viele jeder hat, steht in der Nachricht 'waffen' (Anzeige und Tasten)
    for (const l of raum.lauf.values()) { if (!l.inv) continue; const s = GRANATEN_ARTEN.map(a => l.inv.zaehle(a)).join(); if (s !== l.granatStand) { l.granatStand = s; if (l.w) l.w.aenderung = true; } }
    for (const g of [...this.liste]) {
      let rest = dt, ende = false;
      while (rest > 1e-6 && !ende) {
        const h = Math.min(SCHRITT, rest); rest -= h;
        const stoss = flug(g, h, welt.kollision, welt.gelaende);
        ende = g.art === 'molotow' ? stoss || g.t > 6 : g.t >= this.zuender(g.art);
      }
      if (!ende) continue;
      this.liste.splice(this.liste.indexOf(g), 1);
      raum.broadcast('ge', [g.id, GRANATEN_ARTEN.indexOf(g.art), zuCm(g.x), zuCm(g.y), zuCm(g.z), g.ebene]);
      // 11.12. Rauch: w = Wind des Schießstands (server/schiessstand.mjs nebelWind), sonst gemeinsam/nebel.mjs WIND
      if (g.art === 'granate') this.explodieren(g); else if (g.art === 'rauch') this.nebel.push({ id: g.id, x: g.x, y: g.y, z: g.z, ebene: g.ebene, t: 0, w: this.raum.nebelWind?.() ?? nebelDeckel(this.windJetzt()) }); else { this.braende.push({ id: g.id, x: g.x, y: g.y, z: g.z, ebene: g.ebene, von: g.von, t: 0, ab: 0 }); this.laerm(g, MOLOTOW.laerm); }
    }
    for (const n of this.nebel) n.t += dt;
    if (this.nebel.length && this.nebel[0].t >= NEBEL.dauer) this.nebel = this.nebel.filter(n => n.t < NEBEL.dauer);
    for (const b of [...this.braende]) {
      if ((b.t += dt) > MOLOTOW.dauer) { this.braende.splice(this.braende.indexOf(b), 1); continue; }
      if ((b.ab -= dt) > 0) continue;
      b.ab = MOLOTOW.takt;
      this.flaeche(b, brandRadius(b.t), () => MOLOTOW.schaden, () => MOLOTOW.spieler, { rueck: 0, taumel: 0 });
    }
  }
  // wer beitritt, sieht die noch brennenden Flächen ('ge' mit Alter in 1/10 s)
  beitritt(client) { for (const b of this.braende) client.send('ge', [b.id, 1, zuCm(b.x), zuCm(b.y), zuCm(b.z), b.ebene, Math.round(b.t * 10)]); for (const n of this.nebel) client.send('ge', [n.id, 2, zuCm(n.x), zuCm(n.y), zuCm(n.z), n.ebene, Math.round(n.t * 10)]); }
  laerm(g, weite) { laermHoeren([...this.raum.zombies.liste.values()], g.x, g.z, weite, this.rnd, null, true, g.ebene, this.raum.zombies); }
  explodieren(g) {
    this.flaeche(g, GRANATE.radius, d => flaechenSchaden(GRANATE.schaden, GRANATE.radius, d), d => flaechenSchaden(GRANATE.spieler, GRANATE.radius, d), { rueck: 1.5, taumel: 0.8 });
    this.laerm(g, GRANATE.laerm); this.raum.menschen?.schuss(g.x, g.z, 100);
    this.raum.einschlaege?.tuerBricht?.(g.x, g.y, g.z, 1.2);   // 13.12. Gregor: auch die Handgranate reißt eine Haustür samt Brettern auf
    if (!g.ebene) this.raum.einschlaege?.mulde?.(g.x, g.y, g.z);   // 26.12. kleine Mulde im weichen Boden
    if (!(g.ebene > 0)) this.raum.zerst?.zaunLoch?.(g.x, g.y, g.z, SPRENGWEITE.granate);   // 25.12. Gregor: Loch in Zaun und Betonwand
    if (!(g.ebene > 0)) this.raum.zerst?.sprengen(g.x, g.z, 0, null, null, HASEL_GRANATE);   // 12.12. Gregor: Haselsträucher im Umkreis werden kahl (Gerippe), Bäume bleiben
  }
  // Schaden im Umkreis, nur mit freier Linie: Zombies (zählt für den Werfer) und Spieler (auch der Werfer selbst)
  flaeche(g, radius, zombieSchaden, spielerSchaden, folge) {
    const raum = this.raum, k = raum.welt.kollision;
    const trifft = o => (o.ebene ?? 0) === g.ebene && Math.hypot(o.x - g.x, o.z - g.z) <= radius && k.sichtfrei(g.x, g.z, o.x, o.z, g.ebene);
    const hinter = o => (folge.rueck && !(g.ebene > 0) ? splitterAnteil(raum.welt, g.x, g.z, o, radius) : 1);   // 21.12. Splitter: Deckung hinter Drachenzahn, Fahrzeug, Kiste (Feuer nicht)
    for (const z of [...raum.zombies.liste.values()]) {
      if (z.tot || (g.feind && z.soldat && z.seite === g.seite) || !trifft(z)) continue;   // 0.77.0 die eigene Seite schont er (11.12. auch ihre Spieler, unten)
      const tot = raum.zombies.treffer(z, zombieSchaden(Math.hypot(z.x - g.x, z.z - g.z)) * hinter(z), g.x, g.z, g.von, folge);
      raum.broadcast('zt', [zuCm(z.x), zuCm(z.z), tot ? 1 : 0, 100, 0, Number(z.id), flugRichtung(g.x, g.z, z.x, z.z)]);
    }
    for (const [id, l] of raum.lauf) if (!l.unten && l.fz == null && !(g.feind && (l.seite ?? 'bw') === g.seite) && trifft(l)) raum.spielerGetroffen(id, spielerSchaden(Math.hypot(l.x - g.x, l.z - g.z)) * hinter(l) * (folge.rueck ? grabenSchutz(l, raum.welt.gelaende) : feuerSchutz(l)) * (g.feind ? 0.7 : 1), false, 'splitter', 'rumpf', g.ursache ?? (g.feind ? 'Granate (feindlich)' : 'Handgranate'));
  }
}
