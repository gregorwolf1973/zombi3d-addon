// Kampf und Selbstversorgung der Bots (server/bots.mjs): Zombies wahrnehmen, Ziel wählen, zielen (auch in der Höhe: Treppe, Kriecher), schießen ohne Wand und
// ohne Mitspieler in der Schussbahn, Waffe wählen/nachladen, bessere Waffen anlegen, sich verbinden. Geschossen wird über dieselbe Funktion wie bei Menschen
// (server/schiessen.mjs), vorher läuft der Schuss einmal ohne Streuung zur Probe (gemeinsam/schuss.mjs).
import { kampfGrenze } from '../gemeinsam/sichtweite.mjs';
import { WAFFEN, SCHUSS_AUGEN, waffenPlatz, DURCHSCHLAG } from '../gemeinsam/waffen.mjs';
import { schiesse, streuen, KOERPER } from '../gemeinsam/schuss.mjs';
import { istDach } from '../gemeinsam/hochdach.mjs';
import { siehtZiel } from './gegner_ki.mjs';
import { blickFrei } from './sicht.mjs';   // 21.12. nicht mehr durch Autos, Drachenzähne, Igel, Stämme und Büsche
import { sitzFuss } from '../gemeinsam/vorruecken.mjs';
import { ZOMBIE_NENNHOEHE, zombieHoehe, zombieForm, zombieMerkmal, ROLLE } from '../gemeinsam/regeln.mjs';
import { GEGENSTAENDE, NAHKAMPF } from '../gemeinsam/gegenstaende.mjs';
import { schiessen } from './schiessen.mjs';
import { schussErlaubt, waffeWechseln, aktiveWaffe } from './waffen.mjs';
import { ausruesten, benutzen } from './ausruestung.mjs';
import { versorgen as trinkeOderIss } from './versorgung.mjs';
import { aktionStarten } from './aktionen.mjs';
import { infiziert, INFEKT_SPRITZE } from '../gemeinsam/ansteckung.mjs';
import { RANG } from './autowaffen.mjs';
import { schutzAnlegen, beuteWunsch } from './botbeute.mjs';

export const WAHRNEHMEN = 34, WAHRNEHMEN_KRIEG = 150;      // m: weiter schaut ein Bot nicht nach Zombies
export const NAH_ANGRIFF = 10;     // m: so nahe Zombies bekämpft er auch, wenn sie (noch) niemanden jagen
export const LAUERER_SCHUSS = 9;   // m: so nahe liegende Lauerer (P6) erledigt er vorsorglich, wenn nichts Dringenderes da ist
export const WAFFEN_RANG = { pistole: 1, schrot: 2, gewehr: 3, ak: RANG.ak, akgp: RANG.akgp, pkm: RANG.pkm, mg3: RANG.mg3, mg5: RANG.mg5 };   // die Armbrust (0.54.0) lassen Bots liegen; 0.96.0 Kriegswaffen nach dem Rang aus autowaffen.mjs (Scharfschützengewehr, Panzerfaust, RPG: server/botbeute.mjs)
export const NAHKAMPF_RANG = { messer: 1, schlaeger: 2 };
const ZIELFEHLER = 0.014;
export const BOT_KRIEG_FEHLER = 2, BOT_NIEDER = 2;   // 0.99.0: Zielfehler-Faktor gegen Soldaten; so lange (s) nach einem Feindschuss gilt ein Bot als niedergehalten
          // rad: so genau zielt ein Bot (dazu die Streuung der Waffe)
// so viel will ein Bot höchstens tragen (Stück); der Rest bleibt für die Menschen liegen
export const BOT_VERSORGT = 35;
export const GRENZE = { spritze: 1, wasser: 2, konserve: 2, riegel: 2, verband: 3, medikit: 2, mun_pistole: 60, mun_gewehr: 80, mun_schrot: 24, mun_rakete: 4, granate: 3 };

// Bots kämpfen nur so weit wie vor 0.30.0 (bis zum Beginn des Schadensabfalls), auch wenn die Waffe weiter reicht
export const botReichweite = art => Math.min(WAFFEN[art].reichweite, WAFFEN[art].abfallAb ?? Infinity);
export const botReichweiteIm = (art, raum) => raum.einst.spielart === 'gefecht' ? Math.min(WAFFEN[art].reichweite, WAHRNEHMEN_KRIEG) : botReichweite(art);   // 0.96.0 Gregor: im Krieg bis zur vollen Waffenreichweite (höchstens 150 m)

export const vorrat = (l, p) => (p ? p.mag + (l.w.munition[WAFFEN[p.art].munition] ?? 0) : 0);   // Schuss im Magazin + Vorrat
export const hatFernwaffe = l => l.w.plaetze.some(p => vorrat(l, p) > 0);

// Zombies in der Nähe: [{ z, d, sicht, jagt }] nach Abstand; sicht = freie Sichtlinie (anderes Geschoss: nur ganz nah im selben Haus, die Probe entscheidet)
// 0.99.117 Bots sehen nicht durch Hügel (wie die Feindsoldaten, server/gegner_ki.mjs)
const hoch = o => (o.hingelegt ? 0.35 : o.geduckt ? 1.0 : 1.55);
const kuppe = (raum, l, q) => !!raum.welt.gelaende?.kuppeZwischen?.(l, hoch(l), q, hoch(q));
// 24.12. LVL3: Sicht vom Hochhausdach und hinauf (gemeinsam/hochdach.mjs) – räumlich wie bei den Hausbesatzungen
const vomDach = (raum, l, q) => siehtZiel({ x: l.x, z: l.z, ebene: l.ebene ?? 0, stellung: true, geduckt: l.geduckt, hingelegt: l.hingelegt }, q, { kollision: raum.welt.kollision, gelaende: raum.welt.gelaende }) && !raum.nebelSperrt?.(l.x, l.z, q.x, q.z);
export function lage(raum, l) {
  const k = raum.welt.kollision, innen = raum.welt.innen, eb = l.ebene ?? 0, aus = [];
  const welt = raum.einst.spielart === 'gefecht' ? raum.zeit?.weltSicht?.() ?? Infinity : Infinity;   // 0.99.153 Paket K: im Krieg sieht auch ein Bot nicht weiter als die Weltsicht (Nacht, Regen, Nebel)
  for (const z of raum.zombies.liste.values()) {
    if (z.tot || (z.soldat && z.seite === (l.seite ?? 'bw'))) continue;   // 0.77.0 Soldaten der eigenen Seite
    const d = Math.hypot(z.x - l.x, z.z - l.z); if (d > (z.soldat && raum.einst.spielart === 'gefecht' ? Math.min(WAHRNEHMEN_KRIEG, welt) : WAHRNEHMEN)) continue;   // 0.96.0 Gregor: Feindsoldaten bis 150 m
    const ze = z.ebene ?? 0;
    const sicht = istDach(ze) || istDach(eb) ? vomDach(raum, l, z) : ze === eb ? k.sichtfrei(l.x, l.z, z.x, z.z, eb) && !raum.nebelSperrt?.(l.x, l.z, z.x, z.z) && (!z.soldat || (eb === 0 && !z.stellung ? blickFrei(raum, l, z) : !kuppe(raum, l, z))) : d < 9 && !!innen && innen.hausAn(l.x, l.z) >= 0 && innen.hausAn(l.x, l.z) === innen.hausAn(z.x, z.z);
    const lauert = z.liegt?.art === 'lauern';
    aus.push({ z, d, sicht, jagt: (!!z.ziel || (z.soldat && raum.einst.spielart === 'gefecht')) && !lauert, liegt: !!z.liegt, lauert });   // 0.96.0 Gregor: Feindsoldaten im Krieg gelten immer als Ziel
  }
  // 0.81.0 Krieg: Spieler der anderen Seite sind Ziele wie jagende Zombies (z = { id: Sitzung, x, z, ebene, spieler: true })
  if (raum.einst.spielart === 'gefecht') for (const [sid, q] of raum.lauf) {
    if (q === l || q.unten || q.versteckt || q.suUnsichtbar || q.anBord || q.fz != null || (q.seite ?? 'bw') === (l.seite ?? 'bw')) continue;
    const d = Math.hypot(q.x - l.x, q.z - l.z); if (d > Math.min(WAHRNEHMEN_KRIEG, kampfGrenze(welt, q.geraetSicht)) || ((q.ebene ?? 0) !== eb && !istDach(q.ebene) && !istDach(eb))) continue;
    const z = { id: sid, x: q.x, z: q.z, ebene: q.ebene ?? 0, spieler: true, hingelegt: !!q.hingelegt, geduckt: !!q.geduckt };
    aus.push({ z, d, sicht: istDach(q.ebene) || istDach(eb) ? vomDach(raum, l, q) : eb === 0 ? blickFrei(raum, l, q) : k.sichtfrei(l.x, l.z, q.x, q.z, eb) && !raum.nebelSperrt?.(l.x, l.z, q.x, q.z) && !kuppe(raum, l, q), jagt: true, liegt: false, lauert: false });
  }
  return aus.sort((a, b) => a.d - b.d);
}

// Welchen Zombie bekämpft der Bot? Jäger in Reichweite oder alles ganz Nahe, mit Sicht; wer ihn selbst jagt, zählt näher
// zu(id) = Schussbahn zu diesem Zombie war eben versperrt (Mitspieler, Deckung): solche Ziele zählen weiter weg, damit der Bot ein freies nimmt
// P6: Kreischer zuerst (vor allem beim Schrei) und wer gerade auf ihn ansetzt; Umgeworfene und Lauerer sind weniger dringend
export function zielWahl(sid, zs, reich, zu = () => false) {
  let best = null, bw = 1e9;
  for (const e of zs) {
    if (!e.sicht || e.d > reich || !(e.jagt || e.d < NAH_ANGRIFF)) continue;
    if (e.lauert && e.d > LAUERER_SCHUSS) continue;
    const dringend = (e.z.rolle === ROLLE.kreischer ? (e.z.schreiT > 0 ? 0.15 : 0.35) : 1) * (e.z.sprung?.ziel === sid ? 0.2 : 1);
    const w = e.d * (e.z.ziel === sid ? 0.6 : 1) * dringend + (e.lauert ? 6 : e.liegt ? 3 : 0) + (zu(e.z.id) ? 100 : 0); if (w < bw) { bw = w; best = e; }
  }
  return best;
}

// Waffenplatz wählen: Langwaffe, wenn sie Munition hat und das Ziel in Reichweite ist, sonst Pistole, sonst Nahkampf. Liefert die Reichweite (0 = Nahkampf).
export function waffeWaehlen(raum, l, b, d = 20) {
  for (const p of l.w.plaetze) if (p?.gp) p.gp = false;   // 25.12. Bots schießen nur mit dem Gewehr, nicht mit der GP-30 darunter
  const [p1, p2] = l.w.plaetze, v1 = vorrat(l, p1), v2 = vorrat(l, p2);
  const will = b.panzerBis > raum.bots.zeit && v1 > 0 ? 1 : v2 > 0 && d <= botReichweiteIm(p2.art, raum) ? 2 : v1 > 0 ? 1 : v2 > 0 ? 2 : 0;   // 0.96.0 panzerBis: Panzerfaust/RPG schussbereit halten
  const a = aktiveWaffe(l);
  if (will !== l.w.aktiv && (raum.bots.zeit >= (b.wechselBis ?? 0) || vorrat(l, a) <= 0) && !(l.w.nachladenT > 0 && vorrat(l, a) > 0 && will)) { waffeWechseln(l, will); b.wechselBis = raum.bots.zeit + 2.5; }
  const jetzt = aktiveWaffe(l);
  return jetzt ? botReichweiteIm(jetzt.art, raum) : 0;
}

// Zielpunkt am Zombie: Mitte des Rumpfs (tötet nur der Kopfschuss: der Kopf), auf seiner Bodenhöhe (Treppe, Obergeschoss), nach Art (Kriecher) und Größe
export function zielPunkt(raum, z) {
  if (z.spieler) return [z.x, raum.welt.gelaende.hoeheAn(z.x, z.z, z.ebene ?? 0) + (z.hingelegt ? 0.25 : z.geduckt ? 0.9 : 1.25), z.z];   // 0.81.0 Brust eines Spielers
  const form = zombieForm(z.typ, z.anim, zombieMerkmal(z)), K = form.koerper ?? KOERPER, f = zombieHoehe(z.id, z.typ) / ZOMBIE_NENNHOEHE * form.faktor;
  return [z.x, raum.welt.gelaende.hoeheAn(z.x, z.z, z.ebene ?? 0) + sitzFuss(z) + (raum.einst.nurKopf ? K.kopfY : (K.rumpfUnten + K.rumpfOben) / 2) * f, z.z];
}

// Probe ohne Streuung: Trifft ein Schuss auf z einen Zombie, ohne Wand/Auto/Baum/Decke davor und ohne Mitspieler in oder dicht neben der Schussbahn?
// Liefert { o, d } (Augenpunkt, Richtung) oder null.
export function schussbahn(raum, sid, l, z) {
  const a = aktiveWaffe(l); if (!a) return null;
  const wd = WAFFEN[a.art], welt = raum.welt, eb = l.ebene ?? 0;
  const auge = [l.x, welt.gelaende.hoeheAn(l.x, l.z, eb) + SCHUSS_AUGEN, l.z], p = zielPunkt(raum, z);
  let d = [p[0] - auge[0], p[1] - auge[1], p[2] - auge[2]]; const dl = Math.hypot(...d); if (dl < 0.3 || dl > botReichweiteIm(a.art, raum)) return null; d = d.map(c => c / dl);
  const ziele = [], spieler = [];
  for (const o of raum.zombies.liste.values()) if (!o.tot && !(o.soldat && o.seite === (l.seite ?? 'bw')) && (o.x - l.x) ** 2 + (o.z - l.z) ** 2 < (dl + 3) ** 2) ziele.push({ id: o.id, x: o.x, z: o.z, e: o.ebene ?? 0, typ: o.typ, anim: o.anim, merkmal: zombieMerkmal(o), hoch: sitzFuss(o) });
  for (const [pid, q] of raum.lauf) if (pid !== sid && q.fz == null) spieler.push({ id: pid, x: q.x, z: q.z, e: q.ebene ?? 0, feind: (q.seite ?? 'bw') !== (l.seite ?? 'bw') });
  const r = schiesse({ o: auge, d, auge, reichweite: wd.reichweite, ziele, spieler, kollision: welt.kollision, gelaende: welt.gelaende, ebene: eb, durch: DURCHSCHLAG[a.art] });
  if (z.spieler ? r.art !== 'spieler' || r.id !== z.id : r.art !== 'zombie') return null;
  // Mitspieler neben der Bahn (bis hinter das Ziel): Abstand zur Linie kleiner als Körper + Streukegel → nicht schießen
  const hl = Math.hypot(d[0], d[2]) || 1, hx = d[0] / hl, hz = d[2] / hl, streu = wd.streuung * 2 + ZIELFEHLER;
  for (const q of spieler) {
    if (q.feind) continue;   // 0.81.0 Gegner neben der Bahn stören nicht
    const rx = q.x - l.x, rz = q.z - l.z, t = rx * hx + rz * hz; if (t < 0.2 || t > r.t * hl + 6) continue;
    if (Math.abs(rx * hz - rz * hx) < 0.55 + t * streu) return null;
  }
  for (const q of raum.menschen?.liste.values() ?? []) {   // Menschen der Stadt vor dem Ziel: auch nicht durch sie hindurch
    const rx = q.x - l.x, rz = q.z - l.z, t = rx * hx + rz * hz; if (t > 0.2 && t < r.t * hl && Math.abs(rx * hz - rz * hx) < 0.45) return null;
  }
  return { o: auge, d };
}

// 0.99.147 Gregor: „es soll immer nur ein Bot auf dasselbe Ziel schießen mit der PzF, dann 5 s warten“ – nach einer Rakete ist dieses Ziel (und alles im Umkreis
// PZF_UMKREIS m um seinen Ort) PZF_SPERRE s lang für die Raketen aller Bots gesperrt.
export const PZF_SPERRE = 5, PZF_UMKREIS = 8;
export function pzfGesperrt(sys, z) {
  const L = sys.pzfZiele; if (!L?.length) return false;
  for (let i = L.length - 1; i >= 0; i--) if (L[i].bis <= sys.zeit) L.splice(i, 1);
  return L.some(e => e.id === z.id || (e.x - z.x) ** 2 + (e.z - z.z) ** 2 < PZF_UMKREIS ** 2);
}
// Schuss auf z, wenn Waffe bereit und Bahn frei: 'schuss' | 'pause' | 'gesperrt'
export function feuern(raum, sid, l, b, z, rnd = Math.random) {
  if (schussErlaubt(l, 0) === 'pause' || l.w.nachladenT > 0 || raum.bots.zeit < (b.feuerAb ?? 0)) return 'pause';
  const rakete = !!WAFFEN[aktiveWaffe(l)?.art]?.rakete; if (rakete && pzfGesperrt(raum.bots, z)) { b.feuerAb = raum.bots.zeit + 0.3; return 'pause'; }
  const s = schussbahn(raum, sid, l, z); if (!s) { b.feuerAb = raum.bots.zeit + 0.15; b.gesperrtN = (b.gesperrtN ?? 0) + 1; (b.zu ??= new Map()).set(z.id, raum.bots.zeit + 0.8); return 'gesperrt'; }
  b.gesperrtN = 0;
  // 0.99.0 gegen Soldaten (Gefecht) zielt ein Bot gröber, unter Beschuss (≤ BOT_NIEDER s) noch einmal gröber und mit längerer Pause – wie die Feindsoldaten (NIEDER)
  const krieg = !!z.soldat, nieder = krieg && raum.zombies?.zeit - (b.beschossen ?? -1e9) < BOT_NIEDER;
  const d = streuen(s.d, (b.fehler ?? ZIELFEHLER) * (krieg ? BOT_KRIEG_FEHLER : 1) * (nieder ? 2 : 1), rnd);
  const r = schiessen(raum, sid, [...s.o, ...d, 1, 0], rnd);
  b.feuerAb = raum.bots.zeit + 0.05 + rnd() * 0.2 + (b.traege ?? 0) + (nieder ? 0.25 + rnd() * 0.35 : 0);   // nicht maschinenhaft im Takt (traege: Wache, server/botwache.mjs)
  if (rakete && !r.grund) (raum.bots.pzfZiele ??= []).push({ id: z.id, x: z.x, z: z.z, bis: raum.bots.zeit + PZF_SPERRE });
  return r.grund ? 'pause' : 'schuss';
}

// Nahkampf: Reichweite der Waffe in der Hand (Platz 3) bzw. der Faust
export const nahkampfWerte = l => NAHKAMPF[l.w.aktiv === 0 && l.w.nahkampf ? l.w.nahkampf : 'faust'];

// Selbstversorgung (höchstens einmal je Sekunde): bessere Waffe anlegen, nachladen, sich verbinden. gefahr = Abstand des nächsten jagenden Zombies (m)
export function versorgen(raum, sid, l, b, gefahr) {
  const jetzt = raum.bots.zeit; if (jetzt < (b.versorgtBis ?? 0) || l.aktion || l.unten) return;
  b.versorgtBis = jetzt + 1;
  const inv = l.inv.plaetze;
  for (let i = 0; i < inv.length; i++) {
    const p = inv[i], g = GEGENSTAENDE[p.id];
    if (g.typ === 'waffe' && p.id !== 'armbrust') {
      const platz = waffenPlatz(p.id), alt = l.w.plaetze[platz], mun = (p.mag ?? 0) + (l.w.munition[WAFFEN[p.id].munition] ?? 0);
      if (mun > 0 && (!alt || WAFFEN_RANG[p.id] > WAFFEN_RANG[alt.art] || vorrat(l, alt) <= 0)) { ausruesten(l, i); return; }
    } else if (g.typ === 'nahkampf' && (NAHKAMPF_RANG[p.id] ?? 0) > (NAHKAMPF_RANG[l.w.nahkampf] ?? 0)) { ausruesten(l, i); return; }
  }
  if (raum.einst.spielart === 'gefecht' && schutzAnlegen(l)) return;   // 0.96.0 Weste/Helm vom Boden anziehen
  // überzählige Waffen ablegen, wenn es eng wird (für die Menschen): nie die angelegten
  if (l.inv.max - inv.length < 2) {
    const i = inv.findIndex(p => ['waffe', 'nahkampf'].includes(GEGENSTAENDE[p.id].typ));
    if (i >= 0) { const item = l.inv.nimm(i, 1); raum.boden.legeHin(item, l.x, l.z, l.ebene ?? 0).keinAuto = true; return; }
  }
  if (gefahr > 12) {   // Ruhe: nachladen, wenn das Magazin halb leer ist
    const a = aktiveWaffe(l);
    if (a && a.mag < WAFFEN[a.art].magazin * 0.5 && (l.w.munition[WAFFEN[a.art].munition] ?? 0) > 0) raum.nachladen(sid);
  }
  for (const wert of ['durst', 'hunger']) if (l[wert] < BOT_VERSORGT && trinkeOderIss(l, wert).ok) return;   // Durst und Hunger (Vorbild 2D: unter 35 %)
  if (infiziert(l) && gefahr > 4) {   // Paket D: eine Spritze gegen die Infektion, sobald keine Zombies mehr dicht dran sind
    const i = inv.findIndex(p => p.id === INFEKT_SPRITZE);
    if (i >= 0) { const r = benutzen(l, i); if (r.aktion) aktionStarten(raum, sid, r.aktion.art, r.aktion.dauer, { id: r.aktion.id }); return; }
  }
  if (l.lp < (gefahr > 15 ? 70 : 45) && gefahr > 6 && !b.zurDeckung) {   // 0.99.1 Gregor: verwundet erst hinter Deckung, dann verbinden (server/botlage.mjs)
    // Das große Medikit ist zum Wiederbeleben da: nur im Notfall und nur, wenn niemand am Boden liegt, für sich selbst
    const wahl = l.lp < 25 && ![...raum.lauf.values()].some(x => x.unten) ? ['verband', 'medikit'] : ['verband'];
    for (const id of wahl) { const i = inv.findIndex(p => p.id === id); if (i < 0) continue; const r = benutzen(l, i); if (r.aktion) aktionStarten(raum, sid, r.aktion.art, r.aktion.dauer, { id: r.aktion.id }); return; }
  }
}

// Wie viele Stück von id (aus dem Behälter der Art `art`) nimmt der Bot? wunsch = Regel des Auftrags „holen“ (Gegenstand → bool)
// Aus der Safehouse-Kiste (gemeinsame Grundausstattung) nur das Nötigste: die Hälfte der Munition, wenn die eigene Reserve unter einem Magazin liegt, und einen Verband,
// wenn er gar kein Verbandszeug hat (n = Stück im Behälter).
export function willNehmen(raum, l, id, art, wunsch = null, n = 99) {
  const g = GEGENSTAENDE[id]; if (!g) return 0;
  if (wunsch?.(id)) return 99;
  const hat = l.inv.zaehle(id);
  if (art === 'safekiste') {
    if (g.typ === 'munition') { const art = l.w.plaetze.find(q => q && WAFFEN[q.art].munition === g.art)?.art ?? l.inv.plaetze.find(q => WAFFEN[q.id]?.munition === g.art)?.id; return art && hat < WAFFEN[art].magazin ? Math.ceil(n / 2) : 0; }
    if (g.typ === 'waffe' && !hatFernwaffe(l) && !l.inv.plaetze.some(q => WAFFEN[q.id])) {   // nur ein Messer (Neustart): eine Waffe aus der Kiste – die letzte bleibt einem Menschen ohne Schusswaffe
      const da = (raum.behaelter?.liste.get('safe')?.inhalt ?? []).filter(p => WAFFEN[p.id]).length;
      return da >= 2 || ![...raum.lauf.values()].some(q => !q.bot && !q.w.plaetze[0] && !q.w.plaetze[1]) ? 1 : 0;
    }
    if (g.typ === 'heil') return !hat ? 1 : 0;   // einen Verband und ein großes Medikit (zum Wiederbeleben)
    if (g.typ === 'trinken' || g.typ === 'essen') return !hat && l[g.typ === 'trinken' ? 'durst' : 'hunger'] < 60 ? 1 : 0;
    if (g.typ !== 'waffe') return 0;
  }
  if (id === 'bretter') { const b = raum.einst.barrikaden; return b?.an && b.bots ? Math.max(0, 3 - hat) : 0; }   // P3: ein paar Bretter für die Barrikade
  if (g.typ === 'munition') { const traegt = l.w.plaetze.some(p => p && WAFFEN[p.art].munition === g.art) || l.inv.plaetze.some(p => WAFFEN[p.id]?.munition === g.art); return traegt ? Math.max(0, (GRENZE[id] ?? 0) - hat) : 0; }
  if (g.typ === 'heil' || g.typ === 'trinken' || g.typ === 'essen') return Math.max(0, (GRENZE[id] ?? 0) - hat);
  if (g.typ === 'tasche') return l.inv.rucksack ? 0 : 1;
  if (raum.einst.spielart === 'gefecht' && (g.typ === 'weste' || g.typ === 'helm' || id === 'granate')) return beuteWunsch(raum, l, id, () => 0);   // 0.96.0 Westen, Helm, Granaten
  if (g.typ === 'nahkampf') return (NAHKAMPF_RANG[id] ?? 0) > Math.max(NAHKAMPF_RANG[l.w.nahkampf] ?? 0, ...l.inv.plaetze.map(p => NAHKAMPF_RANG[p.id] ?? 0)) ? 1 : 0;
  if (g.typ === 'waffe') {
    if (id === 'armbrust' || WAFFEN[id]?.nurSpieler) return 0;
    if (WAFFEN[id]?.rakete) return raum.einst.spielart === 'gefecht' ? beuteWunsch(raum, l, id, () => 0) : 0;   // 0.96.0 Panzerfaust/RPG: eine, wenn noch keiner da ist
    // aus der Safehouse-Kiste nur, wenn jeder Mensch schon eine Langwaffe trägt (sonst greifen die Bots den Menschen die Gewehre weg)
    if (art === 'safekiste' && [...raum.lauf.values()].some(q => !q.bot && !q.w.plaetze[1])) return 0;
    const alt = l.w.plaetze[waffenPlatz(id)];
    return hat === 0 && (!alt || WAFFEN_RANG[id] > WAFFEN_RANG[alt.art]) ? 1 : 0;
  }
  return 0;
}
