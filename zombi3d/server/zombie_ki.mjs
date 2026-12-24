// Verhalten EINES Zombies je Tick: Sehen/Hören → jagen → angreifen, sonst Geräusch nachgehen, suchen, Horde marschieren, wandern.
// Aus dem 2D-Vorbild (zombies/server/raum.mjs `zombieSchritt`, `laerm`) übernommen, Pixel → Meter (8 px = 1 m):
//   Sicht gehen 21 m / still 12 m (Kegel 75°), ganz nah 3,5 m (still und nicht im Kegel: 1 m), Verfolgen 34 m, Aufgeben 64 m oder 10 s ohne Sicht,
//   Reaktionsverzug 0,1–0,8 s, Umweg über Wege wenn die Gerade klemmt, Wandern: alle 2–6 s Richtung wechseln, 40 % stehen.
// Zombies gehen nur dorthin, wo sie jemanden sehen oder etwas gehört haben: die Jagd nimmt den echten Ort nur, solange er wahrgenommen wird (NACHWISSEN),
// danach die letzte bekannte Stelle (z.zuletzt). Das Wegfeld (zu den gejagten Spielern) gilt nur für diese Jagd, sonst eigene Wege (server/ki_weg.mjs).
// Sitzt das Ziel in einem stehenden, ungepanzerten Fahrzeug, trommelt er an den Scheiben (server/ki_auto.mjs).
// ctx: { spieler: Map id → Lauf (nur lebende; Insassen nur, solange sie angreifbar sind), fahr (FahrSystem), kollision, wegfeld, wege, einst, rnd, schaden(id, menge), sichtung?(x, z, ebene), hordenZiel?() }
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import { WURF_ANLAUF } from '../gemeinsam/wurf.mjs';
import { BOSSE, BOSS_TAKT, BOSS_WIRKUNG } from '../gemeinsam/boss.mjs';
import { wegpunkt, NAH_DIREKT } from './ki_einkreisen.mjs';
import { hakenSchritt } from './ki_haken.mjs';
import { sprungVersuchen, sprungSchritt } from './ki_sprung.mjs';
import { kletterVersuchen, kletterSchritt } from './ki_klettern.mjs';
import { liegenSchritt, KRIECH_TEMPO } from './ki_treffer.mjs';
import { lauerSchritt, schleicherSchritt, kreischerSchritt, BRECHER } from './ki_rollen.mjs';
import { sucheSchritt } from './ki_suchen.mjs';
import { autoSchritt } from './ki_auto.mjs';
import { treffbar } from './treffbar.mjs';
import { gangFrei } from './ki_gang.mjs';
import { UEBER_STAEMME } from '../gemeinsam/kollision.mjs';
import { GASSE } from '../gemeinsam/draht.mjs';
import { KLETTER_TEMPO_ZOMBIE } from '../gemeinsam/zaeune.mjs';
import { istMensch } from '../gemeinsam/menschen.mjs';
import { wegRichtung, lenke, haengt } from './ki_weg.mjs';
import { ZOMBIE_RADIUS, ZOMBIE_TEMPO_WANDERN, KOERPER_RADIUS, zombieTempoFaktor, ROLLE } from '../gemeinsam/regeln.mjs';

export const ANGRIFF_REICHWEITE = 1.4;   // m Mitte–Mitte (Vorbild: Berührung + 0,5 m)
export const SPIELER_ABSTAND = 1.0;     // m Mitte–Mitte: Armlänge, näher als das kommt kein Zombie an einen Spieler (Abstoßung in ZombieSystem.trennen)
export const ANGRIFF_TAKT = 0.9;         // s je Schlag
const ANGRIFF_WIRKUNG = 0.4;             // s nach Beginn des Clips trifft der Schlag
const SICHT_WINKEL = Math.PI / 2.4;      // ganzer Kegel 75° (Vorbild)
const NAH = 3.5, NAH_LEISE = 1;          // m
const VERLOREN_S = 10, AUFGEBEN = 64, VERFOLGEN = 34;   // Vorbild 34 m / 64 m
export const NACHWISSEN = 1.5;          // s ohne Sicht, in denen er noch weiß, wo sein Ziel ist
const BLIND_DA = 1.2, HORDE_DA = 6;     // m: letzte Sichtstelle bzw. Hordenziel erreicht
// 0.53.0 Angreifer (aus Horden, Wellen, Großangriff): sehen auch tagsüber normal weit und suchen am Ziel das nächste Opfer im Umkreis
export const ANGREIFER_SUCHE = 80, ANGREIFER_NACH = 120;   // m; s: so lange bleiben sie nach Ende der Horde angriffslustig
export const angreift = (z, ctx) => (z.angreifer ?? 0) > ctx.zeit;
export const TAUMELN = 0.05;            // rad: leichtes Schwanken beim Jagen
export const STAMM_TEMPO = 0.45;        // Tempofaktor beim Steigen über einen liegenden Stamm
const FREI_TAKT = 0.2, FREI_FERN = 8, FELD_TAKT = 0.3, HAENGT_AUF = 4;   // s; so oft in Folge hängen, dann gibt er ein Ziel auf

const winkelDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

const MOEBEL_STEIG_TEMPO = 0.4;   // Anteil des Tempos auf einem niedrigen Möbel (Spieler: 0,5, gemeinsam/bewegung.mjs)
export function neuerZombieZustand(rnd, typ) {
  return {
    zustand: 'wandern', anim: 0, typ, ziel: null, punkt: null, punktSuche: false, verloren: 0, reakT: 0, sucheT: 0, wechsel: rnd() * 3, steht: rnd() < 0.4,
    angriffT: 0, wirkT: 0, wurfT: 0, wurfPause: 1.2, taumelT: 0, umwegT: 0, klemmT: 0, tempoF: (0.9 + rnd() * 0.2) * zombieTempoFaktor(typ), drehF: (rnd() < 0.5 ? -1 : 1) * (0.8 + rnd() * 1.4), horde: null,
  };
}

// Ein Schritt von z in Richtung w (Winkel) um `weg` Meter, mit Haus-/Baum-/Möbelkollision; false, wenn nichts ging.
// Steckt er fest (beide Achsen blockiert, z. B. vor einem Schrank im Haus), weicht er seitlich aus (±40°, ±75°, ±115°) und behält die Ausweichrichtung 0,6 s bei.
const AUSWEICH = [0.7, -0.7, 1.3, -1.3, 2.0, -2.0];
const KRIECHER = Object.freeze({ ...UEBER_STAEMME, kriecher: true });
// 20.12. Gregor: „Die N-Soldaten stehen oder hängen alle im Stacheldraht … die sollen drunter durchkriechen … oder sie sprengen ihn.“ Soldaten legen sich vor und im
// Drahtband hin und robben durch (gemeinsam/draht.mjs: liegend DRAHT.liegend statt stehend DRAHT.stehend). Liegt der Draht 10–20 m voraus und ist dort keine Gasse,
// wirft einer des Trupps eine Handgranate darauf (Gasse: server/zerstoerung.mjs drahtSprengen) – je Trupp höchstens alle DRAHT_SPRENG_PAUSE s.
const DRAHT_SPRENG_PAUSE = 25;
function drahtVorn(z, w, ctx) {
  const D = ctx.kollision.draht, vx = Math.sin(w), vz = Math.cos(w);
  if (D.imBand(z.x, z.z) || D.imBand(z.x + vx * GASSE.vorn, z.z + vz * GASSE.vorn)) { z.hingelegt = true; z.geduckt = false; z.imDraht = true; return true; }
  const t = z.trupp, jetzt = ctx.zeit ?? 0; if (!t || !ctx.granate || (z.drahtPruef ?? 0) > jetzt || (t.drahtT ?? 0) > jetzt) return false;
  z.drahtPruef = jetzt + 1.5;
  for (let d = 10; d <= 20; d += 1) {
    const x = z.x + vx * d, zz = z.z + vz * d; if (!D.imBand(x, zz)) continue;
    if (D.luecken.some(g => Math.hypot(g[0] - x, g[1] - zz) < 15)) { t.drahtT = jetzt + 10; return false; }   // eine Gasse in der Nähe: die nimmt der Weg ohnehin
    if ([...ctx.alle()].some(q => q !== z && q.soldat && q.seite === z.seite && !q.tot && Math.hypot(q.x - x, q.z - zz) < 8)) { t.drahtT = jetzt + 3; return false; }   // eigene Leute schon am Draht: robben
    if (ctx.granate(z, { x, z: zz, e: 0 })) t.drahtT = jetzt + DRAHT_SPRENG_PAUSE; else t.drahtT = jetzt + 4;
    return false;
  }
  return false;
}
export function zombieGehen(z, w, weg, ctx) {
  if (ctx.kollision.staemme?.length && ctx.kollision.stammTrifft(z.x, z.z, 0.15)) weg *= STAMM_TEMPO;
  if (ctx.kollision.steigAuf?.(z.x, z.z, ZOMBIE_RADIUS, z.ebene ?? 0)) weg *= MOEBEL_STEIG_TEMPO;   // steigt über niedrige Möbel (UEBER_STAEMME erlaubt es), langsamer als ein Spieler
  const klettert = !!ctx.kollision.zaunKlettern?.(z.x, z.z, z.ebene ?? 0); if (klettert) weg *= KLETTER_TEMPO_ZOMBIE;
  let opt = z.kriecht && !klettert ? KRIECHER : UEBER_STAEMME;   // 0.66.0: Kriecher kommen über keinen Zaun
  if (z.soldat && !(z.ebene ?? 0) && ctx.kollision.draht?.zahl && drahtVorn(z, w, ctx)) opt = { ...opt, liegt: true };   // 20.12. robbt unter dem Stacheldraht durch
  const n = Math.max(1, Math.ceil(weg / 0.25)), sw = weg / n; let ging = false;
  const schritt = ww => { const [x, zz] = ctx.kollision.bewege(z.x, z.z, z.x + Math.sin(ww) * sw, z.z + Math.cos(ww) * sw, ZOMBIE_RADIUS, z.ebene ?? 0, opt); const bew = x !== z.x || zz !== z.z; z.x = x; z.z = zz; if (bew) z.ebene = ctx.kollision.ebeneNach(x, zz, z.ebene ?? 0); return bew; };
  for (let i = 0; i < n; i++) {
    let ok = schritt(w + (z.umgehT > 0 ? z.umgehW : 0));
    if (!ok) {
      const seite = z.umgehW > 0 ? 1 : -1;
      for (const dw of AUSWEICH) { if (Math.sign(dw) !== seite && z.umgehW) continue; if (schritt(w + dw)) { z.umgehW = dw; z.umgehT = 0.6; ok = true; break; } }
      if (!ok) for (const dw of AUSWEICH) if (schritt(w + dw)) { z.umgehW = dw; z.umgehT = 0.6; ok = true; break; }
    }
    if (ok) ging = true;
  }
  return ging;
}

// Kommt der Körper geradewegs zum Punkt? (alle FREI_TAKT s neu, weiter weg als FREI_FERN halb so oft, sowie wenn das Ziel gewandert ist)
function freierGang(z, p, ctx) {
  const c = z.gang ??= { bis: -1, x: 0, z: 0, frei: false }, jetzt = ctx.zeit ?? 0, fern = Math.abs(p.x - z.x) + Math.abs(p.z - z.z) > FREI_FERN;
  if (!ctx.zeit || jetzt >= c.bis || Math.abs(c.x - p.x) + Math.abs(c.z - p.z) > (fern ? 2 : 0.8)) { c.bis = jetzt + (fern ? 2 : 1) * FREI_TAKT; c.x = p.x; c.z = p.z; c.frei = gangFrei(ctx.kollision, z.x, z.z, p.x, p.z, z.ebene ?? 0); }
  return c.frei;
}
// Winkel zum Punkt p { x, z, e, sid? }: direkt geradeaus, in und an Häusern über die Türen, in der Jagd (sid: wahrgenommenes Ziel) über das Wegfeld, sonst
// über den eigenen Weg; null = dorthin führt kein Weg
export function richtungZu(z, p, ctx, direkt) {
  const gerade = Math.atan2(p.x - z.x, p.z - z.z);
  if (direkt) return gerade;
  const tg = ctx.kollision?.tg?.lenken(z.x, z.z, z.ebene ?? 0, p.x, p.z, p.e ?? 0);   // 13.12. Tiefgarage: über Rampen und Treppen (gemeinsam/tiefgarage.mjs)
  if (tg && !tg.fern) return Math.atan2(tg.x - z.x, tg.z - z.z);
  if (tg) p = { x: tg.x, z: tg.z, e: 0, sid: p.sid };   // weit weg: erst zur Rampe (Wegfeld führt dorthin, server/zombies.mjs feldZiele)
  const innen = ctx.innen, l = innen?.lenken(z.x, z.z, p.x, p.z, z.ebene ?? 0, p.e ?? 0, z);   // M4a: Wände/Türen von Häusern: über Türen als Wegpunkte (geschlossene Haustür: hämmern)
  if (l) { z.haemmerTuer = l.tuer; z.kletterWunsch = l.kletter ?? null; return Math.atan2(l.x - z.x, l.z - z.z); }
  if (innen && innen.hausAn(z.x, z.z) >= 0) return gerade;
  if (p.sid && ctx.wegfeld && !(z.haengtN >= 2)) {
    let f = z.fw; const jetzt = ctx.zeit ?? 0;
    if (!f || f.sid !== p.sid || jetzt >= f.bis || !ctx.zeit || Math.hypot(f.x - z.x, f.z - z.z) < 0.6) { const q = ctx.wegfeld.punkt(z.x, z.z, p.x, p.z, p.sid); f = z.fw = q ? { x: q.x, z: q.z, sid: p.sid, bis: jetzt + FELD_TAKT } : null; }
    if (f) return Math.atan2(f.x - z.x, f.z - z.z);
  }
  const t = vorDerTuer(z, p, innen);                                        // Ziel im Haus: erst vor dessen Tür
  if (!ctx.wege) return ctx.wegfeld?.richtung(z.x, z.z, t.x, t.z) ?? gerade;
  return wegRichtung(z, t.x, t.z, ctx);
}
// Punkt vor dem Eingang des Hauses, in dem p liegt (Safehouse: der Zugang, der dem Zombie am nächsten ist); sonst p selbst
function vorDerTuer(z, p, innen) {
  const k = innen ? innen.hausAn(p.x, p.z) : -1; if (k < 0) return p;
  const h = innen.haeuser[k], nah = d => Math.hypot(d.x - z.x, d.z - z.z);
  const d = h.zugaenge ? [h.haustuer, ...h.zugaenge].reduce((a, b) => (nah(b) < nah(a) ? b : a)) : innen.eingang(h, p.x, p.z, z.x, z.z);
  return d ? { x: d.x + d.nx * 1.4, z: d.z + d.nz * 1.4 } : p;
}
// Laufwinkel mit Ausweichschritt, solange er gerade von einem Hänger loskommen will
const ausweichend = (z, w) => (z.seitT > 0 ? w + z.seitR * 1.2 : w);
// Ein Geräuschpunkt, der in einer Wand oder in einem anderen Haus als die Quelle gelandet ist (Streuung), wird auf die Quelle gelegt
function punktPruefen(z, ctx) {
  const p = z.punkt, q = p.q ?? z.laermQ; p.ok = true;
  if (!q) return;
  const innen = ctx.innen;
  if ((innen && innen.hausAn(p.x, p.z) !== innen.hausAn(q.x, q.z)) || ctx.kollision.blockiert(p.x, p.z, ZOMBIE_RADIUS, p.e ?? 0, UEBER_STAEMME)) { p.x = q.x; p.z = q.z; }
}
// Der Punkt ist nicht zu erreichen: verwerfen und umsehen (wer suchen wollte und schon nahe ist, sucht hier)
function verwerfen(z, ctx) {
  const p = z.punkt, suchen = z.punktSuche; z.punkt = null; z.punktSuche = false; z.punktEilig = false; z.pf = null; z.anim = 0;
  if (suchen && ctx.einst.ki?.suchen && Math.hypot(p.x - z.x, p.z - z.z) < 10 && ctx.suche?.beginnen(z, p, ctx)) return;
  z.sucheT = 1.5 + ctx.rnd() * 2;
}

// Bemerkt der Zombie den Spieler (Sicht, Nähe)? lauf.anim === 'stehen' zählt als leise (Vorbild: schleichen/still)
// Tagruhe (0.48.0 Paket E): Ein Dösender wacht auf, wenn er Lärm gehört hat (laermHoeren setzt einen Punkt) oder jemand ohne Wand dazwischen näher als DOES_NAH kommt.
// true = wach. Tagsüber sehen auch wache Zombies schlecht (TAG_SICHT der Sichtweite): sie folgen eher dem Lärm
export const DOES_NAH = 3, TAG_SICHT = 0.25;
function doesSchritt(z, ctx) {
  if (z.punkt || z.ziel) { z.doest = false; return true; }
  for (const [id, p] of ctx.spieler) {
    if (p.versteckt || (p.ebene ?? 0) !== (z.ebene ?? 0) || Math.hypot(p.x - z.x, p.z - z.z) > DOES_NAH || !ctx.kollision.sichtfrei(z.x, z.z, p.x, p.z, z.ebene ?? 0)) continue;
    z.doest = false; z.ziel = id; z.verloren = 0; z.zuletzt = { x: p.x, z: p.z, e: p.ebene ?? 0 }; z.blick = Math.atan2(p.x - z.x, p.z - z.z); z.reakT = 0.3; return true;
  }
  return false;
}
export function bemerkt(z, p, ctx) {
  if (p.versteckt) return false;                                             // P6/P7: versteckt (server/verstecke.mjs)
  const dx = p.x - z.x, dz = p.z - z.z, d = Math.hypot(dx, dz), leise = p.anim === 'stehen' || p.anim === 'liegen' || p.anim === 'kriechen' || !!p.schleicht;   // 0.99.80 auch schleichend
  const weite = (leise ? ctx.einst.zombieSichtM * 12 / 21 : ctx.einst.zombieSichtM) * (ctx.tageszeit?.sichtFaktor(!!p.lampe) ?? 1) * (ctx.tageszeit?.ruhe() && !angreift(z, ctx) ? TAG_SICHT : 1) * (1 - vt(p.vt, 'schiessen', 'tarnen'));   // Tagruhe: tagsüber fast blind; nachts: ohne Licht kürzer, mit Lampe weiter (Tag und Nacht)
  if (d > Math.max(weite, NAH)) return false;
  const imKegel = winkelDiff(Math.atan2(dx, dz), z.blick) < SICHT_WINKEL / 2;
  const sieht = (d < weite && imKegel) || d < (leise && !imKegel ? NAH_LEISE : NAH);
  return sieht && ctx.kollision.sichtfrei(z.x, z.z, p.x, p.z, z.ebene ?? 0, p.ebene ?? 0);
}

// 0.64.0 Umschwenken: Wer einem Auto (Insassen), einem Menschen, einem Geräusch oder der Horde folgt, wendet sich einem Spieler zu Fuß zu, der nahe ist –
// auch von hinten, nur nicht durch Wände. Wer still steht, fällt erst aus der Nähe auf; Versteckte gar nicht.
export const SCHWENK_NAH = 10, SCHWENK_STILL = 4, SCHWENK_DRAN = 2.5;   // m
export function umschwenken(z, ctx) {
  const jetzt = z.ziel ? ctx.spieler.get(z.ziel) : null;
  if (z.ziel) { if (!istMensch(z.ziel) && jetzt?.fz == null) return false; if (istMensch(z.ziel) && jetzt && jetzt.fz == null && Math.hypot(jetzt.x - z.x, jetzt.z - z.z) < SCHWENK_DRAN) return false; }   // jagt schon einen Spieler zu Fuß oder ist an einem Menschen dran
  else if (!z.punkt && !z.suche && !(z.horde && z.horde.bis > ctx.zeit)) return false;          // wandert nur: normales Sehen
  let best = null, bd = Infinity;
  for (const [id, p] of ctx.spieler) {
    if (istMensch(id) || p.fz != null || p.anBord || p.versteckt || (p.ebene ?? 0) !== (z.ebene ?? 0)) continue;
    const d = Math.hypot(p.x - z.x, p.z - z.z);
    if (d < (p.anim === 'stehen' ? SCHWENK_STILL : p.schleicht ? SCHWENK_NAH / 2 : SCHWENK_NAH) && d < bd && ctx.kollision.sichtfrei(z.x, z.z, p.x, p.z, z.ebene ?? 0, p.ebene ?? 0)) { best = [id, p]; bd = d; }
  }
  if (!best) return false;
  const [id, p] = best;
  z.ziel = id; z.verloren = 0; z.punkt = null; z.punktSuche = false; z.sucheT = 0; z.suche = null; z.horde = null; z.zuletzt = { x: p.x, z: p.z, e: p.ebene ?? 0 };
  return true;
}

export function zombieDenken(z, ctx, dt) {
  z.haemmertT = Math.max(0, (z.haemmertT ?? 0) - dt); z.haemmerTuer = null; if (z.umgehT > 0) z.umgehT -= dt;
  z.kletterWunsch = null; z.zugangAlt = z.zugang ?? z.zugangAlt; z.zugang = null;   // Safehouse: Zugang je Tick neu wählen (mit Gedächtnis)
  z.geduckt = false; z.trommelt = false; if (z.bedrohtT > 0) z.bedrohtT -= dt; z.tickNr = (z.tickNr ?? 0) + 1; if (z.seitT > 0) z.seitT -= dt; if (z.pfZwang > 0) z.pfZwang -= dt; if (z.sprungPause > 0) z.sprungPause -= dt;   // geduckt setzen die Verhalten je Tick neu (P6)
  denken(z, ctx, dt);
  if (z.kletterWunsch && !z.tot && !z.boss) kletterVersuchen(z, z.kletterWunsch, ctx);
  if (z.haemmerTuer && ctx.tueren && !z.tot) { ctx.tueren.schlag(z.haemmerTuer, dt * (z.boss ? 6 : z.rolle === ROLLE.brecher ? BRECHER.tuer : 1), z, dt); z.haemmertT = 0.3; if (z.ziel) z.verloren = Math.min(z.verloren, NACHWISSEN + 0.1); }   // P6: der Brecher rammt Türen auf (Faktor); wer hämmert, gibt das Ziel nicht auf (sonst hielte jede Tür: 100 HP brauchen 25 s, aufgegeben wird nach 10 s ohne Sicht)
  if (z.haemmertT > 0 && !z.tot && !(z.taumelT > 0) && !z.liegt && !(z.aufstehT > 0)) z.anim = 3;   // Schlag-Clip beim Hämmern
}
function denken(z, ctx, dt) {
  const e = ctx.einst, rnd = ctx.rnd;
  if (z.tot) return;
  if (z.horde?.angriff) z.angreifer = z.horde.bis + ANGREIFER_NACH;
  if (z.angriffT > 0) z.angriffT -= dt;
  if (!(z.angriffT > 0)) z.wirkT = 0;                                      // ein liegen gebliebener Schlag (Ziel weg, benommen, geworfen) verfällt mit dem Ausholen
  if (z.umwerfPause > 0) z.umwerfPause -= dt;
  if (z.liegt?.art === 'lauern') lauerSchritt(z, ctx);                    // P6: Lauerer wartet, bis jemand nahe ist
  if (z.doest && !doesSchritt(z, ctx)) { z.anim = 0; return; }            // 0.48.0 Tagruhe: döst, bis Lärm, Nähe oder ein Treffer weckt
  if (liegenSchritt(z, e.ki, dt)) return;                                 // P6: umgeworfen, liegt, steht auf
  if (z.taumelT > 0) { z.taumelT -= dt; z.anim = 5; return; }            // Treffer: kurz benommen
  if (z.sprung) { sprungSchritt(z, ctx, dt, zombieGehen); return; }      // P6: Ansatz und Flug
  if (z.kletter) { kletterSchritt(z, ctx, dt); return; }                 // steigt durch ein Fenster des Safehouse
  if (z.reakT > 0) { z.reakT -= dt; if (z.angriffT <= 0) z.anim = 0; return; }
  const kriechF = z.kriecht ? KRIECH_TEMPO : 1;                            // P6: nach Beinschüssen
  const jagen = e.zombieTempoKmh / 3.6 * z.tempoF * kriechF;
  const tempoAnim = v => (v > 2.5 ? 2 : 1);

  if (z.tickNr % 10 === 0) umschwenken(z, ctx);                           // 0.64.0: ein naher Spieler zu Fuß geht vor
  // Sehen
  if (!z.ziel) {
    for (const [id, p] of ctx.spieler) {
      if (!bemerkt(z, p, ctx)) continue;
      const warAktiv = !!z.punkt;
      z.ziel = id; z.verloren = 0; z.punkt = null; z.sucheT = 0; z.horde = null; z.suche = null; z.zuletzt = { x: p.x, z: p.z, e: p.ebene ?? 0 };
      if (!warAktiv) { z.reakT = 0.1 + rnd() * 0.7; z.anim = 0; return; }
      break;
    }
  }
  let ziel = z.ziel ? ctx.spieler.get(z.ziel) : null;
  if (ziel?.versteckt) { const p = z.zuletzt ?? ziel; z.ziel = null; ziel = null; z.zuletzt = null; z.punkt = { x: p.x, z: p.z, e: p.e ?? p.ebene ?? 0 }; z.punktSuche = true; z.punktEilig = false; }   // versteckt: an die letzte Stelle, dann suchen
  if (z.ziel && !ziel) { z.ziel = null; z.zuletzt = null; z.sucheT = 1 + rnd() * 2; }       // Ziel liegt am Boden / ist weg: kurz umsehen
  z.zustand = ziel ? 'jagen' : z.zustand;

  if (ziel) {
    const B = z.boss ? BOSSE[z.boss] : null, REICH = B ? B.reichweite : ANGRIFF_REICHWEITE, TAKT = B ? BOSS_TAKT : ANGRIFF_TAKT, WIRKUNG = B ? BOSS_WIRKUNG : ANGRIFF_WIRKUNG;
    const dx = ziel.x - z.x, dz = ziel.z - z.z, d = (z.ebene ?? 0) !== (ziel.ebene ?? 0) && !ctx.kollision.tg?.gleichOrt(z.x, z.z, z.ebene ?? 0, ziel.x, ziel.z, ziel.ebene ?? 0) ? Math.max(Math.hypot(dx, dz), REICH + 2.6) : Math.hypot(dx, dz);   // anderes Geschoss: nie „nah“, erst über die Treppe
    const frei = ctx.kollision.sichtfrei(z.x, z.z, ziel.x, ziel.z, z.ebene ?? 0, ziel.ebene ?? 0), sieht = frei && d < VERFOLGEN;
    const brett = frei && ctx.kollision.barrikadeZwischen(z.x, z.z, ziel.x, ziel.z, z.ebene ?? 0);   // P3: Bretter dazwischen – sichtbar, aber nicht erreichbar
    z.verloren = sieht ? 0 : z.verloren + dt;
    if (sieht || !z.zuletzt) { const m = z.zuletzt ??= {}; m.x = ziel.x; m.z = ziel.z; m.e = ziel.ebene ?? 0; }   // ohne Sicht zum Jäger geworden (Treffer, Schrei): dort vermutet er sein Ziel
    if (sieht) ctx.sichtung?.(ziel.x, ziel.z, ziel.ebene ?? 0);
    // weiss: Ziel gerade wahrgenommen (unter 0 steht verloren nach einem Schrei: mehr Geduld, aber ohne Sicht geht es nur zur gerufenen Stelle)
    const weiss = sieht || (z.verloren >= 0 && z.verloren <= NACHWISSEN), hin = weiss ? { x: ziel.x, z: ziel.z, e: ziel.ebene ?? 0, sid: z.ziel } : z.zuletzt;
    const dh = weiss ? d : Math.hypot(hin.x - z.x, hin.z - z.z);
    const aufgeben = () => {                                              // letzte Stelle ansteuern, dann suchen (P6): er weiß nur, wo er es zuletzt wahrgenommen hat
      const p = z.zuletzt;
      z.ziel = null; z.umwegN = 0; z.punkt = { x: p.x, z: p.z, e: p.e ?? 0 }; z.punktSuche = true; z.zustand = 'suchen'; z.zuletzt = null;
    };
    const blindDa = !weiss && dh < BLIND_DA && (dh < 0.4 || ctx.kollision.sichtfrei(z.x, z.z, hin.x, hin.z, z.ebene ?? 0, hin.e ?? 0));   // an der letzten Stelle (nicht bloß davor an der Wand)
    if (z.verloren > VERLOREN_S || d > AUFGEBEN || blindDa) aufgeben();
    else if (weiss && ziel.fz != null && ctx.fahr) { autoSchritt(z, ziel, ctx, dt, { gehen: zombieGehen, richtung: richtungZu, tempo: jagen, angriffTakt: TAKT, wirkung: WIRKUNG }); return; }
    else {
      if (z.umwegT > 0) z.umwegT -= dt;
      const direkt = (weiss ? frei : ctx.kollision.sichtfrei(z.x, z.z, hin.x, hin.z, z.ebene ?? 0, hin.e ?? 0)) && !brett && !(z.umwegT > 0) && !(z.pfZwang > 0) && freierGang(z, hin, ctx);   // geradeaus nur, wenn auch der Körper durchpasst
      const wf = e.zombieWerfer?.[z.typ];
      if (wf && weiss && !ziel.mensch && (z.ebene ?? 0) === (ziel.ebene ?? 0) && werferSchritt(z, ziel, d, frei, wf, ctx, dt)) return;   // werfende Art: hält Abstand und wirft (false = Nahkampf wie sonst)
      if (weiss && e.ki?.rollen && z.rolle === ROLLE.kreischer && !z.kriecht && kreischerSchritt(z, z.ziel, ziel, d, frei, ctx, dt, zombieGehen)) return;
      const nah = direkt && weiss;
      if (!wf && nah && !z.boss && sprungVersuchen(z, ziel, d, ctx, dt)) return;    // P6: Sprungangriff
      const anrueckt = d >= NAH_DIREKT;                                     // dicht dran: kein Bogen und kein Anschleichen von hinten mehr
      const sl = nah && anrueckt && e.ki?.rollen && z.rolle === ROLLE.schleicher && !z.kriecht ? schleicherSchritt(z, ziel, d) : null;   // P6: leise von hinten
      if (sl?.leise) z.geduckt = true;
      const wp = sl?.wp ? punktFrei(z, sl.wp, ctx, dt) : nah && anrueckt && e.ki?.einkreisen && z.platz ? platzWeg(z, ziel, ctx, dt) : null;   // P6: um das Ziel verteilen
      if (wp?.warten && d > REICH) { z.blick = Math.atan2(dx, dz); z.anim = 0; }
      else if (!weiss || d > REICH * 0.8 || brett) {   // brett: auch dicht davor weiter zum Zugang (hämmern bzw. durchs Fenster steigen)
        const w = wp ? Math.atan2(wp.x - z.x, wp.z - z.z) : richtungZu(z, hin, ctx, direkt) ?? (weiss ? Math.atan2(dx, dz) : null);
        if (w === null) { aufgeben(); z.anim = 0; return; }               // zur letzten Stelle führt kein Weg
        const kehre = lenke(z, w, dt);
        if (z.angriffT <= 0 || d > REICH) {
          const h = direkt && weiss ? hakenSchritt(z, d, ctx, dt) : null;   // P6: unter Beschuss Haken schlagen oder geduckt anlaufen
          const v = jagen * (h?.tempo ?? 1) * (sl?.tempo ?? 1), weg = v * dt * kehre;
          const ging = zombieGehen(z, ausweichend(z, z.blick + (h ? h.dreh : Math.sin((ctx.zeit ?? 0) / 0.7 + z.tempoF * 9) * TAUMELN)), wp && !h ? Math.min(weg, Math.hypot(wp.x - z.x, wp.z - z.z)) : weg, ctx);   // sonst leichtes Taumeln
          z.anim = ging ? (sl?.leise ? 1 : tempoAnim(jagen)) : 0;   // leise (Schleicher): Geh-Bewegung
          if (direkt && !ging) { if ((z.klemmT += dt) > 0.5) { z.klemmT = 0; z.platz = null; z.umwegT = 2 * 2 ** Math.min(z.umwegN ?? 0, 3); z.umwegN = (z.umwegN ?? 0) + 1; } } else z.klemmT = 0;   // klemmt er wieder an derselben Ecke, folgt er dem Weg länger (2, 4, 8, 16 s)
          if (!z.haemmerTuer && !z.kletterWunsch && !wp && dh > 3 && haengt(z, dt, v) && !weiss && z.haengtN >= HAENGT_AUF) aufgeben();
        }
      } else z.blick = Math.atan2(dx, dz);
      if (d <= REICH && frei && !brett) {
        z.zustand = 'angreifen';
        if (z.angriffT <= 0) { z.angriffT = TAKT; z.wirkT = WIRKUNG; }
      }
      if (z.angriffT > 0 && d <= REICH) z.anim = 3;
      if (z.wirkT > 0 && (z.wirkT -= dt) <= 0 && Math.hypot(ziel.x - z.x, ziel.z - z.z) <= REICH + KOERPER_RADIUS && treffbar(z, ziel, ctx.kollision)) { ctx.schaden(z.ziel, e.zombieSchaden * (z.schadenF ?? 1)); if (B) ctx.stoss?.(z.ziel, z); }
      return;
    }
  }
  if (z.angriffT > 0) { z.anim = 3; return; }                             // Schlag zu Ende ausführen

  if (z.punkt) {                                                          // Geräusch nachgehen
    if (!z.punkt.ok) punktPruefen(z, ctx);
    const p = z.punkt, pe = p.e ?? 0, d = Math.hypot(p.x - z.x, p.z - z.z), sicht = ctx.kollision.sichtfrei(z.x, z.z, p.x, p.z, z.ebene ?? 0, pe);
    if (d < 2 && (sicht || d < 0.8)) {                                    // da (nicht schon draußen vor der Wand)
      z.punkt = null; z.punktEilig = false; z.anim = 0;
      if (z.punktSuche) { z.punktSuche = false; z.sucheT = 2 + rnd() * 4; if (e.ki?.suchen && ctx.suche?.beginnen(z, p, ctx)) z.sucheT = 0; }   // P6: gründlich suchen
      return;
    }
    const direkt = sicht && !(z.pfZwang > 0) && !ctx.kollision.barrikadeZwischen(z.x, z.z, p.x, p.z, z.ebene ?? 0) && freierGang(z, p, ctx), w = richtungZu(z, p, ctx, direkt), v = jagen * (z.punktEilig ? 1 : 0.7);
    if (w === null) { verwerfen(z, ctx); return; }
    z.zustand = 'suchen';
    const kehre = lenke(z, w, dt), brettT = z.haemmerTuer ? ctx.innen?.tueren.get(z.haemmerTuer) : null;
    const ging = zombieGehen(z, ausweichend(z, z.blick), v * dt * kehre, ctx);
    z.anim = ging ? tempoAnim(v) : 0;
    const wartet = (brettT && (brettT.barr > 0 || brettT.zugang || (!brettT.offen && !brettT.kaputt))) || z.kletterWunsch;
    if (!wartet && haengt(z, dt, v) && z.haengtN >= HAENGT_AUF) verwerfen(z, ctx);
    return;
  }
  if (z.suche && (e.ki?.suchen || z.suche.gesehen) && sucheSchritt(z, ctx, dt, jagen, zombieGehen)) return;   // P6: Verstecke, Räume, Umgebung
  if (z.sucheT > 0) { z.sucheT -= dt; z.blick += dt * z.drehF; z.anim = 0; z.zustand = 'suchen'; return; }   // umsehen

  if (z.horde && z.horde.bis > ctx.zeit) {                                // Horde: gemeinsam zum letzten Lärm (laermHoeren lenkt sie um)
    const h = z.horde; h.ziel ??= ctx.hordenZiel?.() ?? null; h.v ??= 1;
    if (h.ziel && z.hordeDa !== h.v) {
      const p = h.ziel, d = Math.hypot(p.x - z.x, p.z - z.z), sicht = ctx.kollision.sichtfrei(z.x, z.z, p.x, p.z, z.ebene ?? 0, p.e ?? 0);
      if (d < 2.5 || (d < HORDE_DA && sicht)) z.hordeDa = h.v;            // angekommen: dort umherstreifen
      else {
        const direkt = sicht && !(z.pfZwang > 0) && freierGang(z, p, ctx), w = richtungZu(z, p, ctx, direkt), v = ZOMBIE_TEMPO_WANDERN * 2.2 * zombieTempoFaktor(z.typ) * kriechF;
        if (w === null) z.hordeDa = h.v;
        else {
          z.zustand = 'horde';
          const kehre = lenke(z, w, dt); z.anim = zombieGehen(z, ausweichend(z, z.blick), v * dt * kehre, ctx) ? 1 : 0;
          if (!z.haemmerTuer && haengt(z, dt, v) && z.haengtN >= HAENGT_AUF + 1) z.hordeDa = h.v;
          return;
        }
      }
    }
  } else z.horde = null;

  if (angreift(z, ctx) && (z.opferT = (z.opferT ?? 0) - dt) <= 0) {        // 0.53.0: nicht umherstreifen, sondern zum nächsten Opfer
    z.opferT = 1.5 + rnd();
    let best = null, bd = ANGREIFER_SUCHE;
    for (const p of ctx.spieler.values()) { if (p.versteckt || (p.ebene ?? 0) !== (z.ebene ?? 0)) continue; const d = Math.hypot(p.x - z.x, p.z - z.z); if (d < bd && d > 2.5) { bd = d; best = p; } }
    if (best) { z.punkt = { x: best.x + (rnd() * 2 - 1), z: best.z + (rnd() * 2 - 1), e: best.ebene ?? 0 }; z.punktSuche = false; z.punktEilig = true; z.haengtN = 0; return; }
  }

  z.zustand = 'wandern';                                                  // Wandern
  if ((z.wechsel -= dt) <= 0) { z.wechsel = 2 + rnd() * 4; z.steht = rnd() < 0.4; if (!z.steht) z.blick = rnd() * Math.PI * 2; }
  if (z.steht) { z.anim = 0; return; }
  if (zombieGehen(z, z.blick, ZOMBIE_TEMPO_WANDERN * zombieTempoFaktor(z.typ) * kriechF * dt, ctx)) z.anim = 1;
  else { z.blick += Math.PI * (0.5 + rnd()); z.anim = 0; }
}

// Wegpunkt zum Platz beim Einkreisen; ob der Körper dorthin passt, wird nur alle 0,2 s geprüft (sonst geradewegs aufs Ziel)
function platzWeg(z, ziel, ctx, dt) {
  const wp = wegpunkt(z, ziel, z.platz); return wp ? punktFrei(z, wp, ctx, dt) : null;
}
function punktFrei(z, wp, ctx, dt) {
  if ((z.wpT = (z.wpT ?? 0) - dt) <= 0 || z.wpFrei === undefined) { z.wpT = 0.2; z.wpFrei = gangFrei(ctx.kollision, z.x, z.z, wp.x, wp.z, z.ebene ?? 0, 0); }
  return z.wpFrei ? wp : null;
}

// Werfende Zombie-Art (Einstellungen je Art: abstand, takt, schaden, geschoss, genau). Liefert true, wenn er diesen Tick wirft/zurückweicht/steht,
// false, wenn die normale Jagd weiterläuft (zu weit weg, keine Sichtlinie, in die Enge getrieben → Nahkampf).
export const WERFER_NAH = 0.55, WERFER_FERN = 1.2;   // Anteile des Wurfabstands: darunter weicht er zurück, darüber läuft er näher
function werferSchritt(z, ziel, d, frei, wf, ctx, dt) {
  const jagen = ctx.einst.zombieTempoKmh / 3.6 * z.tempoF, zu = Math.atan2(ziel.x - z.x, ziel.z - z.z);
  if (z.wurfT > 0) {                                                      // Ausholen: steht, schaut zum Ziel, dann fliegt das Geschoss
    z.blick = zu; z.anim = 3; z.wurfT -= dt;
    if (z.wurfT <= 0) { if (frei) ctx.werfen?.(z, ziel, wf); z.wurfPause = wf.takt * (0.85 + ctx.rnd() * 0.3); }
    return true;
  }
  if (z.wurfPause > 0) z.wurfPause -= dt;
  if (d < wf.abstand * WERFER_NAH) {                                      // zu nah: zurückweichen (Blick bleibt beim Spieler)
    z.blick = zu;
    if (zombieGehen(z, zu + Math.PI, jagen * 0.85 * dt, ctx)) { z.anim = 1; return true; }
    return false;                                                         // hinten Wand: Nahkampf
  }
  if (!frei || d > wf.abstand * WERFER_FERN) return false;                // ohne Sichtlinie oder zu weit: näher herankommen (normale Jagd)
  z.blick = zu; z.anim = 0;
  if (z.wurfPause <= 0) { z.wurfT = WURF_ANLAUF; z.anim = 3; }
  return true;
}

// Lärm bei (x, z): untätige Zombies im Umkreis gehen zu einem gestreuten Punkt in der Nähe (Hörverzug 0–1 s).
// merker (ZombieSystem): der Lärm stammt von Spielern oder Bots – er wird gemerkt (Ziel neuer Horden und Wellen), lenkt hörende Horden um und
// zeigt Jägern, die ihr Ziel gerade nicht sehen, wo es steckt
export const LAERM_LAUT = 25;   // m Hörweite: so lauter Lärm wird auch dann gemerkt, wenn ihn gerade kein Zombie hört
export function laermHoeren(liste, x, z, weite, rnd, kollision = null, durchWaende = false, ebene = 0, merker = null) {   // ebene: Geschoss der Quelle; durch die Decke nur halbe Reichweite
  let gehoert = 0;
  for (const zz of liste) {
    if (zz.tot || zz.taumelT > 0 || zz.liegt || (zz.ziel && !merker)) continue;
    const d = Math.hypot(zz.x - x, zz.z - z); if (d > ((zz.ebene ?? 0) === ebene ? weite : weite * 0.5)) continue;
    if (kollision && !durchWaende && !kollision.sichtfrei(zz.x, zz.z, x, z, zz.ebene ?? 0, ebene)) continue;
    gehoert++;
    if (zz.ziel) { if (zz.verloren > NACHWISSEN) { zz.zuletzt = { x, z, e: ebene }; zz.verloren = NACHWISSEN + 0.1; } continue; }
    if (zz.horde) {
      const h = zz.horde, da = zz.hordeDa === (h.v ?? 1);
      if (merker) {                                                       // die ganze Horde schwenkt um
        if (!h.ziel || Math.hypot(h.ziel.x - x, h.ziel.z - z) > 8 || (h.ziel.e ?? 0) !== ebene) { h.ziel = { x, z, e: ebene }; h.v = (h.v ?? 1) + 1; }
        zz.punkt = null; zz.sucheT = 0; zz.suche = null; continue;
      }
      if (!da) continue;                                                  // marschierende Horden lassen sich von Zombie-Lärm nicht ablenken
    }
    if (zz.punkt && zz.laermQ && Math.hypot(zz.laermQ.x - x, zz.laermQ.z - z) < 8) continue;   // gleiche Quelle: Punkt behalten
    const war = !zz.punkt && !(zz.sucheT > 0);
    zz.punkt = { x: x + (rnd() * 2 - 1) * 5, z: z + (rnd() * 2 - 1) * 5, e: ebene }; zz.laermQ = { x, z }; zz.punktSuche = false; zz.punktEilig = false; zz.suche = null;
    if (war && !(zz.reakT > 0)) zz.reakT = rnd();
  }
  if (merker && (gehoert || weite >= LAERM_LAUT)) merker.merkeLaerm(x, z, ebene);
}
