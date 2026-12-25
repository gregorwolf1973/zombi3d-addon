// Schuss eines Spielers (Nachricht 'schuss'): prüft Waffe/Magazin/Pause, streut, rechnet Treffer serverseitig (gemeinsam/schuss.mjs), verteilt Schaden,
// erzeugt Lärm, meldet Einschläge an die anderen Clients ('sp') und dem Schützen den Treffermarker ('marker').
// Client-Nachricht: [ox, oy, oz, dx, dy, dz, zielt, rt] – Strahl durchs Fadenkreuz (Ursprung beim Schützen, gemeinsam/schuss.mjs schussUrsprung; Richtung), Zielen 0/1, rt = Server-Takt (ms), zu dem der Client die Zombies sah.
import { WAFFEN, WAFFEN_ID, ZONEN, ZONEN_FAKTOR, SCHUSS_URSPRUNG_MAX, SCHUSS_AUGEN, VERZUG_MAX, streuungFuer, streuungSpieler, anschlagAnim, serieLuecke, schadenAnteil, DURCHSCHLAG } from '../gemeinsam/waffen.mjs';
import { KUGEL } from '../gemeinsam/ballistik.mjs';
import { WIND } from '../gemeinsam/nebel.mjs';
import { schiesse, kugelSchuss, streuen, DURCH } from '../gemeinsam/schuss.mjs';
import { zuCm, zombieMerkmal, flugRichtung } from '../gemeinsam/regeln.mjs';
import { sitzFuss, REITER_VORLAUF_MS } from '../gemeinsam/vorruecken.mjs';
import { laermHoeren } from './zombie_ki.mjs';
import { hoer } from './staerken.mjs';
import { aktiveWaffe, schussErlaubt, schussAbziehen, nachladenStarten } from './waffen.mjs';

const ART_CODE = { nichts: 0, zombie: 1, spieler: 1, wand: 2, auto: 2, baum: 3, boden: 4 };

export { streuen };

// 3b Wind für Gewehrkugeln (m/s [x, z]): am Schießstand der eingestellte (raum.nebelWind), sonst der Grundwind zum Wetter (ohne Böen), wie Rauch und Nebel
export const schussWind = raum => raum.nebelWind?.() ?? raum.granaten?.windJetzt?.() ?? WIND;

// Antwort: { grund } wenn nichts geschossen wurde, sonst { treffer: [{ id, schaden, zone, tot }], ergebnisse: [...] }
export function schiessen(raum, id, a, rnd = Math.random) {
  const l = raum.lauf.get(id);
  if (!l || l.unten || l.aufT > 0 || !Array.isArray(a) || a.length < 6) return { grund: 'ungueltig' };
  const w = aktiveWaffe(l); if (!w) return { grund: 'faust' };
  const seit = raum.seitTakt?.() ?? 0, grund = schussErlaubt(l, seit);
  if (grund === 'leer') { const nd = nachladenStarten(l); if (nd) raum.clientSenden(id, 'nachladen', nd); else raum.clientSenden(id, 'leer'); return { grund }; }   // nd: Nachladezeit mit Vorteil (server/waffen.mjs)
  if (grund === 'pause') l.w.aenderung = true;   // abgelehnt (viel zu früh): der Client bekommt den wahren Magazinstand ('waffen') und gleicht seine Anzeige ab
  if (grund !== 'ok') return { grund };
  const v = a.map(Number); if (!v.every(Number.isFinite)) return { grund: 'ungueltig' };
  const wd = WAFFEN[w.art], welt = raum.welt, einst = raum.einst, zielt = v[6] ? 1 : 0;
  const eb = l.ebene ?? 0, auge = [l.x, welt.gelaende.hoeheAn(l.x, l.z, eb) + SCHUSS_AUGEN, l.z];
  let d = v.slice(3, 6); const dl = Math.hypot(...d); if (dl < 0.5) return { grund: 'ungueltig' }; d = d.map(c => c / dl);
  let o = v.slice(0, 3);   // Kamerastrahl-Ursprung: nah genug am Spieler und ohne Wand dazwischen, sonst vom Augenpunkt
  if (Math.hypot(o[0] - l.x, o[2] - l.z) > SCHUSS_URSPRUNG_MAX || Math.abs(o[1] - auge[1]) > 4 || !welt.kollision.sichtfrei(auge[0], auge[2], o[0], o[2], eb)) o = auge.slice();
  schussAbziehen(l, seit, rnd);
  l.blick = Math.atan2(d[0], d[2]);
  raum.zombies.beschuss(l, l.blick, id);   // P6: die Anvisierten schlagen Haken
  if (!l.bot && !l.afkBot) l.schussMeld = { t: raum.bots?.zeit ?? 0, x: l.x, z: l.z, w: l.blick };   // 0.99.1 Gregor: worauf der Mensch schießt, wird das gemeinsame Ziel der Bots (server/botlage.mjs)
  // Zombies: bei Verzugsausgleich so, wie der Schütze sie sah
  const rueck = Number.isFinite(v[7]) && v[7] > 0 ? Math.min(VERZUG_MAX * 1000, Math.max(0, raum.takt() - v[7])) : 0;
  const alt = rueck > 0 ? raum.zombies.positionenAn(raum.takt() - rueck) : null, reich2 = (wd.reichweite + 6) ** 2;
  const altReiter = rueck > REITER_VORLAUF_MS ? raum.zombies.positionenAn(raum.takt() - rueck + REITER_VORLAUF_MS) : null;   // 0.99.150 Aufgesessene: so, wie sie mit dem Fahrzeug gezeichnet wurden
  const ziele = [];
  for (const z of raum.zombies.liste.values()) {
    if (z.tot || (z.soldat && z.seite === (l.seite ?? 'bw'))) continue;   // 0.77.0 Soldaten der eigenen Seite: der Schuss geht vorbei
    const p = (z.reiter ? (rueck > REITER_VORLAUF_MS ? altReiter : null) : alt)?.get(z.id) ?? [z.x, z.z]; if ((p[0] - l.x) ** 2 + (p[1] - l.z) ** 2 > reich2) continue;
    ziele.push({ id: z.id, x: p[0], z: p[1], e: z.ebene ?? 0, typ: z.typ, anim: z.anim, merkmal: zombieMerkmal(z), hoch: sitzFuss(z), blick: z.blick });
  }
  const spieler = [];   // Mitspieler nur mit Eigenbeschuss, Spieler der anderen Seite immer (0.77.0)
  for (const [pid, q] of raum.lauf) if (pid !== id && !q.unten && !q.versteckt && (einst.friendlyFire || (q.seite ?? 'bw') !== (l.seite ?? 'bw'))) spieler.push({ id: pid, x: q.x, z: q.z, e: q.ebene ?? 0 });
  const mensch = !l.bot && !l.afkBot;   // 3b: Anschlag, Geschossfall und Wind nur für Menschen – Bots behalten ihre eigene Treffsicherheit (Gefecht-Balance)
  if (mensch) { const t = raum.takt(); l.serieN = t - (l.serieT ?? -1e9) < serieLuecke(w.art) * 1000 && l.serieArt === w.art ? (l.serieN ?? 0) + 1 : 0; l.serieT = t; l.serieArt = w.art; }   // 19.12. A3 Dauerfeuer streut mehr
  const streu = mensch ? streuungSpieler(w.art, anschlagAnim(l), zielt, l.serieN) : streuungFuer(wd, l.anim, zielt), ergebnisse = [], je = new Map();
  const wind = mensch && KUGEL[w.art] ? schussWind(raum) : null;
  if (wd.rakete) raum.kriegswaffen.feuern(id, auge, o, streuen(d, streu, rnd), wd);   // 0.73.0: fliegendes Geschoss, Wirkung beim Einschlag
  let drohneTreffer = 0;
  for (let k = 0; k < wd.kugeln && !wd.rakete; k++) {
    const dk = streuen(d, streu, rnd);
    if (raum.aufklaerung?.liste.length) drohneTreffer = Math.max(drohneTreffer, raum.aufklaerung.beschuss(l, o, dk, wd.reichweite));   // 0.80.0 Aufklärungsdrohne
    if (raum.drohnen?.ki.liste.length) drohneTreffer = Math.max(drohneTreffer, raum.drohnen.ki.beschuss(l, o, dk, wd.reichweite));   // 0.99.114 Feinddrohnen auf Fahrzeuge
    const sa = { o, d: dk, auge, reichweite: wd.reichweite, ziele, spieler, kollision: welt.kollision, gelaende: welt.gelaende, ebene: eb, durch: DURCHSCHLAG[w.art] };
    const r = wind ? kugelSchuss(w.art, sa, wind) : schiesse(sa);   // 3b Gewehrkugel der Menschen: Fall + Wind (gemeinsam/schuss.mjs kugelSchuss)
    ergebnisse.push(r);
    if (k === 0) raum.standSchuss?.(id, o, r.richtung ?? dk, r, wd, { sa, art: w.art, wind });   // 12.12. sa/art/wind: Klappscheiben über die Flugbahn (gemeinsam/schiesslehrer.mjs)   // 11.12. Schießstand: Entfernung, Treffer oder Abweichung (server/schiessstand.mjs)
    for (const e of r.durch ?? []) if (e.glas) raum.fahr?.scheibeZerschiessen(e.k, e.seite);
    if (r.art === 'baum' && r.punkt) raum.zerst?.baumBeschuss(r.punkt[0], r.punkt[2]);   // 19.12. Laub fällt nach mehreren Treffern   // 0.86.1 durchschossene Scheiben zerspringen
    if (r.art === 'zombie' || r.art === 'spieler') {
      const m = je.get(r.id) ?? { id: r.id, art: r.art, schaden: 0, bein: 0, zone: r.zone, punkt: r.punkt, kopf: false };
      const s = wd.schaden * einst.waffenFaktor * ZONEN_FAKTOR[r.zone] * schadenAnteil(wd, Math.hypot(r.punkt[0] - auge[0], r.punkt[2] - auge[2])) * (1 - DURCH.verlust) ** (r.durch?.length ?? 0); m.schaden += s; if (r.zone === 'bein') m.bein += s; if (r.zone === 'kopf' && !m.kopf) { m.kopf = true; m.zone = 'kopf'; m.punkt = r.punkt; }
      je.set(r.id, m);
    }
  }
  const treffer = [];
  for (const m of je.values()) {
    if (m.art === 'spieler') { raum.spielerGetroffen(m.id, m.schaden, false, 'schuss', m.zone); treffer.push({ id: m.id, schaden: m.schaden, zone: m.zone, tot: false, spieler: true }); continue; }
    const z = raum.zombies.liste.get(m.id); if (!z) continue;
    const tot = raum.zombies.treffer(z, m.schaden, l.x, l.z, id, { rueck: 0.25, taumel: 0.3, bein: m.bein, schuss: true, kopf: m.kopf });
    treffer.push({ id: m.id, schaden: m.schaden, zone: m.zone, tot });
    raum.broadcast('zt', [zuCm(z.x), zuCm(z.z), tot ? 1 : 0, zuCm(m.punkt[1] - welt.gelaende.hoeheAn(z.x, z.z, z.ebene ?? 0)), ZONEN.indexOf(m.zone), Number(z.id), flugRichtung(l.x, l.z, z.x, z.z)]);
  }
  // 0.54.0 Armbrust: der Bolzen bleibt liegen (knapp vor dem Einschlag bzw. beim Getroffenen) und lässt sich wieder aufheben
  if (w.art === 'armbrust') for (const r of ergebnisse) {
    const zb = r.art === 'zombie' ? raum.zombies.liste.get(r.id) : null, [px, , pz] = zb ? [zb.x, 0, zb.z] : r.punkt, h = Math.hypot(px - l.x, pz - l.z) || 1, k = Math.max(0, h - 0.5) / h;
    let bx = l.x + (px - l.x) * k, bz = l.z + (pz - l.z) * k;
    if (!welt.kollision.sichtfrei(l.x, l.z, bx, bz, eb)) { bx = l.x; bz = l.z; }
    raum.boden?.legeHin({ id: 'mun_armbrust', n: 1 }, bx, bz, eb);
  }
  if (drohneTreffer) raum.clientSenden(id, 'marker', [0, drohneTreffer > 1 ? 1 : 0]);
  if (treffer.length) raum.clientSenden(id, 'marker', [treffer.some(t => t.zone === 'kopf') ? 1 : 0, treffer.some(t => t.tot) ? 1 : 0]);
  laermHoeren([...raum.zombies.liste.values()], l.x, l.z, wd.laerm * (wd.daempfer !== undefined && l.w.daempfer ? wd.daempfer : 1) * hoer(l), rnd, null, false, eb, raum.zombies);   // Schüsse locken Zombies im Lärmradius an (auch durch Wände, wie im Vorbild)
  raum.menschen?.schuss(l.x, l.z, wd.laerm * (wd.daempfer !== undefined && l.w.daempfer ? wd.daempfer : 1));
  const flach = ergebnisse.flatMap(r => [zuCm(r.punkt[0]), zuCm(r.punkt[1]), zuCm(r.punkt[2]), ART_CODE[r.art]]);
  const sender = raum.clients.find(c => c.sessionId === id);
  raum.broadcast('sp', [id, WAFFEN_ID.indexOf(w.art), flach, wd.daempfer !== undefined && l.w.daempfer ? 1 : 0], l.wache ? undefined : { except: sender });   // 4. Wert: Schalldämpfer (fremder Schuss klingt gedämpft); Wache: auch der Spieler selbst sieht und hört den Schuss
  return { treffer, ergebnisse };
}
