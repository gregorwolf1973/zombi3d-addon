// 0.99.1 Gregor: „Die Bots weniger Rambo-like, realistische Einschätzung, gemeinsames Vorgehen.“ Nur Spieler-Bots (auch Bot-Modus), nur Spielart gefecht.
// Lagebeurteilung je Bot höchstens LAGE.takt s (lageBeurteilen): Feinde, die er sieht oder die das Bot-Team in den letzten LAGE.melden s gemeldet hat (Wissen je Seite,
// sys.lageTeam), im Umkreis LAGE.feindR zählen – Schützenpanzer ≈ 4, Kampfpanzer ≈ 8 Mann (gemeinsam/fahrzeuge.mjs KLASSE_MANN); eigene Kräfte im Umkreis LAGE.eigenR:
// Menschen, Bots und Soldaten der eigenen Seite. Urteil (urteilen): angreifen (≥ 1,5:1 überlegen), halten (ausgeglichen), ausweichen (Feind ≥ 2:1 oder Panzer und keine
// Panzerabwehr in der Gruppe). Danach (lageSchritt, aus server/bots.mjs denken): verwundet zurück in Deckung und verbinden, sprungweise absetzen (Deckung zu Deckung Richtung
// Mensch bzw. eigene Linie), allein mit Feindkontakt zurück zur Gruppe, bei bekanntem Feind nie weiter als LAGE.leine m vom nächsten Menschen.
// Gemeinsames Ziel (gemeinsamesZiel): der Feind, auf den der Mensch zuletzt geschossen hat, sonst der zuerst gemeldete. Befehle des Menschen haben Vorrang;
// nur bei Übermacht (≥ 3:1 oder Panzer ohne Panzerabwehr) weicht ein Bot trotzdem aus.
import { deckungSuchen } from './gegner_deckung.mjs';
import { erreichbar } from './botvor.mjs';
import { ZUG } from './botauftrag.mjs';
import { NORDOST } from '../gemeinsam/front.mjs';
import { PANZERKLASSE, KLASSE_MANN, zielSeite } from '../gemeinsam/fahrzeuge.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { GRANATEN_ARTEN, SCHRITT, wurfFaktor, abwurf, flug } from '../gemeinsam/granaten.mjs';
import { NEBEL } from '../gemeinsam/nebel.mjs';
import { hatFernwaffe } from './botkampf.mjs';

export const LAGE = {
  takt: 1, feindR: 100, eigenR: 30, melden: 10,          // s, m, m, s
  angriff: 1.5, ausweichen: 2, uebermacht: 3,             // Kräfteverhältnisse
  leine: 35, verwundet: 40, abstand: 5,                   // m vom nächsten Menschen; LP; m zwischen den Deckungen der Bots
  sprung: 14, sprungR: 9, sprungZeit: 9, warten: [1.2, 2.6], amAnker: 6,   // Absetzen: m je Sprung, Suchradius, s höchstens unterwegs, s in der Deckung, m „angekommen“
  hinterMensch: 9, linie: 40,                             // m: Platz hinter dem Menschen bzw. Richtung eigene Linie
  verbandZeit: 10, sichern: 6,                            // s zum Erreichen der Deckung; so lange springt sonst keiner (die anderen sichern)
  abhauenFrei: 5, abhauenWeiter: 25,                      // 0.99.20 s außer Sicht, bis Abhauen endet; m weiter, wenn er am Anker noch gesehen wird
  rufPause: 20, teamRuf: 8,                               // s zwischen zwei gleichen Zurufen eines Bots bzw. des ganzen Teams
  schussZiel: 6, schussWinkel: 0.12, rauchPause: 25,      // s, rad: Schuss des Menschen als Zielvorgabe; s zwischen zwei Rauchgranaten
};
const WEIT = 150;   // m: so weit meldet ein Bot, was er sieht (Sichtweite im Krieg, botkampf WAHRNEHMEN_KRIEG)
const tx = (b, de, en) => (b?.en ? en : de);
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const zuf = ([a, b]) => a + Math.random() * (b - a);
export const lageAn = (raum, b) => raum.einst?.spielart === 'gefecht' && (!b.afk || b.modus);
const befohlen = b => !!(b.befehl || b.taktik);

// Wissen des Bot-Teams einer Seite: meld = Feind-Id → { x, z, t (zuletzt gesehen), erst, spieler }; ziel = gemeinsames Ziel; rufe = Zuruf → Zeit
export function team(raum, seite = 'bw') {
  const sys = raum.bots, alle = sys.lageTeam ??= {};
  return alle[seite] ??= { meld: new Map(), ziel: null, zielT: -1e9, rufe: {} };
}
// 0.99.18 Gregor: „Wenn geschossen wird und nicht angegriffen wird, dann sollten alle in Deckung gehen.“ Feuerüberfall: ein Mensch oder Bot dieser Seite wird
// beschossen (Treffer oder Schuss ≤ UEBERFALL.nah m vorbei, server/gegner.mjs senden). Ort des Schützen fürs ganze Team; erst = Beginn des Überfalls
// (kommen weiter Schüsse, bleibt er derselbe), danach UEBERFALL.halten s in Deckung bleiben und in diese Richtung beobachten.
export const UEBERFALL = { nah: 6, weit: 60, halten: 12, deckR: 9, frisch: 8 };   // m, m (so weit vom Beschossenen reagiert das Team), s, m, s (so lange gilt „Deckung zuerst“)
export function beschussMelden(raum, seite, von) {
  const sys = raum.bots; if (!sys) return;
  const T = team(raum, seite), alt = T.ueberfall, jetzt = sys.zeit, weiter = alt && jetzt - alt.t < UEBERFALL.halten;
  T.ueberfall = { t: jetzt, x: von.x, z: von.z, e: von.e ?? 0, erst: weiter ? alt.erst : jetzt, bei: von.bei };
}
// irgendein Feind in den letzten LAGE.melden s gemeldet? (Planer: dann keine Sucher, server/botplan.mjs)
export function feindBekannt(raum, seite = 'bw') {
  const T = raum.bots?.lageTeam?.[seite], jetzt = raum.bots?.zeit ?? 0; if (!T) return false;
  for (const m of T.meld.values()) if (jetzt - m.t <= LAGE.melden) return true;
  return false;
}

// Urteil aus den Zahlen: feind/eigen in „Mann“, panzer = gepanzerter Feind im Umkreis, pzAbw = die Gruppe hat eine Panzerabwehrwaffe
export function urteilen(feind, eigen, panzer = false, pzAbw = false) {
  if (!(feind > 0)) return { urteil: 'ruhe', uebermacht: false };
  const v = feind / Math.max(1, eigen), panzerNot = panzer && !pzAbw;
  const uebermacht = panzerNot || v >= LAGE.uebermacht;
  const urteil = panzerNot || v >= LAGE.ausweichen ? 'ausweichen' : eigen >= feind * LAGE.angriff ? 'angreifen' : 'halten';
  return { urteil, uebermacht };
}

export const hatPanzerabwehr = l => [...(l.w?.plaetze ?? []), ...(l.inv?.plaetze ?? []).map(p => ({ art: p.id, mag: p.mag }))]
  .some(p => p && WAFFEN[p.art]?.rakete && (p.mag ?? 0) + (l.w?.munition?.rakete ?? 0) > 0);
export const hatRauch = l => (l.inv?.zaehle?.('rauch') ?? 0) > 0;
const hatVerband = l => (l.inv?.zaehle?.('verband') ?? 0) > 0 || (l.inv?.zaehle?.('medikit') ?? 0) > 0;
// Verwundet (< LAGE.verwundet LP) bei bekanntem Feind, ohne Befehl und noch nicht in Deckung: dann verbindet er sich noch nicht (botkampf.versorgen, b.zurDeckung)
export const verwundetUnterwegs = (l, b) => b.lage?.feind > 0 && !befohlen(b) && l.lp < LAGE.verwundet && hatVerband(l) && !b.wund?.da;

// bemannte Panzer: Kolonnen (auch Vorstoß mit Infanterie, server/kolonne.mjs) und die Postenpanzer (server/militaer.mjs)
function panzerListe(raum) {
  const aus = [];
  for (const K of raum.kolonnen?.liste ?? []) for (const g of K.glieder ?? []) if (!g.platt && !g.zerstoert && PANZERKLASSE[g.art]) aus.push({ x: g.x, z: g.z, art: g.art, seite: K.seite });
  const m = raum.militaer;
  if (m && raum.einst.militaer?.panzer) for (const l of [m.panzer ?? [], m.marder ?? []]) for (const [p, f] of l.entries()) if (f && !f.zerstoert && !m.gefallen?.has(p) && PANZERKLASSE[f.art]) aus.push({ x: f.x, z: f.z, art: f.art, seite: zielSeite(f.art) });
  return aus;
}

// Himmelsrichtung von a nach b (Norden = −z, Osten = +x wie gemeinsam/front.mjs NORDOST)
const RICHTUNG = [['Nord', 'north'], ['Nordost', 'north-east'], ['Ost', 'east'], ['Südost', 'south-east'], ['Süd', 'south'], ['Südwest', 'south-west'], ['West', 'west'], ['Nordwest', 'north-west']];
export const richtungName = (a, b, en = false) => RICHTUNG[((Math.round(Math.atan2(b.x - a.x, -(b.z - a.z)) / (Math.PI / 4)) % 8) + 8) % 8][en ? 1 : 0];

// Zuruf mit Pausen: derselbe Bot frühestens nach LAGE.rufPause s, das ganze Team frühestens nach `team` s (gegen Dauerrufen)
export function rufen(raum, sid, l, b, key, de, en, teamPause = LAGE.teamRuf) {
  if (b.afk && !b.modus) return false;
  const sys = raum.bots, jetzt = sys.zeit, T = team(raum, l.seite ?? 'bw'), r = b.rufe ??= {};
  if (jetzt - (r[key] ?? -1e9) < LAGE.rufPause || jetzt - (T.rufe[key] ?? -1e9) < teamPause) return false;
  r[key] = jetzt; T.rufe[key] = jetzt; sys.sagen(sid, tx(b, de, en), true);
  return true;
}

// ---------- Lagebeurteilung (höchstens 1×/s je Bot) ----------
// zs = botkampf.lage (Feinde nach Abstand, mit Sicht). Ergebnis b.lage = { t, urteil, uebermacht, feind, eigen, panzer, pzAbw, allein, schwer, nah }
export function lageBeurteilen(raum, sid, l, b, zs) {
  const sys = raum.bots, jetzt = sys.zeit;
  if (b.lage && jetzt - b.lage.t < LAGE.takt) return b.lage;
  const seite = l.seite ?? 'bw', T = team(raum, seite);
  // 1. was er selbst sieht, dem Team melden; ein neuer Feind: „Kontakt!“
  let neu = null, sicht = 0;
  for (const e of zs) {
    if (e.d > WEIT) break;
    if (!e.sicht || !(e.z.soldat || e.z.spieler)) continue;
    sicht++;   // 0.99.20 Feinde, die er gerade selbst sieht (Abhauen)
    const m = T.meld.get(e.z.id);
    if (m) { m.x = e.z.x; m.z = e.z.z; m.t = jetzt; }
    else { T.meld.set(e.z.id, { x: e.z.x, z: e.z.z, t: jetzt, erst: jetzt, spieler: !!e.z.spieler }); neu ??= e; }
  }
  // 2. Feinde im Umkreis aus dem Teamwissen (veraltete und gefallene streichen)
  let feind = 0, sx = 0, sz = 0, nah = null;
  for (const [id, m] of T.meld) {
    const weg = m.spieler ? (() => { const q = raum.lauf.get(id); return !q || q.unten; })() : (() => { const z = raum.zombies?.liste.get(id); return !z || z.tot; })();
    if (jetzt - m.t > LAGE.melden || weg) { T.meld.delete(id); continue; }
    const d = abstand(m, l); if (d > LAGE.feindR) continue;
    feind++; sx += m.x; sz += m.z; if (!nah || d < nah.d) nah = { x: m.x, z: m.z, d, id };
  }
  // 3. eigene Kräfte im Umkreis (er selbst zählt mit), Panzerabwehr der Gruppe
  let eigen = 0, pzAbw = false;
  for (const q of raum.lauf.values()) {
    if (q.unten || (q.seite ?? 'bw') !== seite || q.fz != null || abstand(q, l) > LAGE.eigenR) continue;
    eigen++; if (!pzAbw && hatPanzerabwehr(q)) pzAbw = true;
  }
  if (raum.zombies) for (const z of raum.zombies.liste.values()) if (z.soldat && !z.tot && z.seite === seite && abstand(z, l) <= LAGE.eigenR) eigen++;
  // 4. Panzer: Feindpanzer im Umkreis wiegen KLASSE_MANN, eigene in der Nähe zählen ebenso
  let panzer = false;
  for (const p of panzerListe(raum)) {
    const d = abstand(p, l), mann = KLASSE_MANN[PANZERKLASSE[p.art]];
    if (p.seite === seite) { if (d <= LAGE.eigenR) eigen += mann; continue; }
    if (d > LAGE.feindR) continue;
    panzer = true; feind += mann; sx += p.x * mann; sz += p.z * mann;
    if (!nah || d < nah.d) nah = { x: p.x, z: p.z, d, id: null };
  }
  const schwer = feind > 0 ? { x: sx / feind, z: sz / feind } : null;   // Schwerpunkt (Panzer nach ihrem Gewicht)
  const u = urteilen(feind, eigen, panzer, pzAbw);
  b.lage = { t: jetzt, ...u, feind, eigen, panzer, pzAbw, allein: feind > 0 && eigen <= 1, schwer, nah, sicht };
  // gemeinsames Ziel des Teams (einmal je Takt, von irgendeinem Bot der Seite gerechnet)
  if (jetzt - T.zielT >= LAGE.takt) { T.zielT = jetzt; T.ziel = teamZiel(raum, seite, T, jetzt); }
  if (neu) rufen(raum, sid, l, b, 'kontakt', `Kontakt! ${richtungName(l, neu.z)}, ${Math.round(neu.d / 10) * 10} m!`, `Contact! ${richtungName(l, neu.z, true)}, ${Math.round(neu.d / 10) * 10} m!`, 12);
  return b.lage;
}

// Ziel des Teams: worauf ein Mensch der Seite in den letzten LAGE.schussZiel s geschossen hat (bekannter Feind nahe der Schusslinie), sonst das bisherige, sonst der zuerst gemeldete
function teamZiel(raum, seite, T, jetzt) {
  let best = null, bw = 1e9;
  for (const q of raum.lauf.values()) {
    const s = q.schussMeld; if (q.bot || q.unten || (q.seite ?? 'bw') !== seite || !s || jetzt - s.t > LAGE.schussZiel) continue;
    for (const [id, m] of T.meld) {
      const d = abstand(m, s); if (d < 1 || d > WEIT) continue;
      const a = Math.atan2(m.x - s.x, m.z - s.z) - s.w, dw = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      if (dw > Math.max(LAGE.schussWinkel, 2.5 / d)) continue;
      const w = dw * d + d * 0.01; if (w < bw) { bw = w; best = { id, quelle: 'mensch' }; }
    }
  }
  if (best) return best;
  if (T.ziel && T.meld.has(T.ziel.id)) return T.ziel;
  let erst = null; for (const [id, m] of T.meld) if (!erst || m.erst < erst.erst) erst = { id, erst: m.erst };
  return erst ? { id: erst.id, quelle: 'erst' } : null;
}

// Eintrag aus zs für das gemeinsame Ziel, wenn der Bot es sieht und erreicht (sonst null); zu(id) = Schussbahn eben versperrt
export function gemeinsamesZiel(raum, l, zs, weite, zu = () => false) {
  const z = raum.bots?.lageTeam?.[l.seite ?? 'bw']?.ziel; if (!z) return null;
  const e = zs.find(q => q.z.id === z.id);
  return e && e.sicht && e.d <= weite && !zu(e.z.id) ? e : null;
}

// Liegt der Platz p für diesen Bot an der Leine? (Feind bekannt, kein Befehl: höchstens LAGE.leine m vom nächsten Menschen)
export function leineHaelt(raum, l, b, p) {
  if (!b.lage || b.lage.urteil === 'ruhe' || befohlen(b)) return true;
  if (b.zug?.stufe === 2) return true;   // 24.12. auf dem Weg zum Auftrag (server/botauftrag.mjs)
  const m = raum.bots.naechsterMensch(l); return !m || abstand(m.l, p) <= (b.zug ? ZUG.leine : LAGE.leine);
}
// Sprung ohne Deckung über freies Feld: nur bei Überlegenheit; auf Befehl „Vorrücken/Flankieren“ (Befehl hat Vorrang) außer bei Übermacht
export const offenErlaubt = b => b.lage?.urteil === 'angreifen' || ((b.taktik === 'vor' || b.taktik === 'flanke') && !b.lage?.uebermacht);

// ---------- Wiederbeleben unter Feuer ----------
// Darf der Bot zum Liegenden? Nicht, wenn die Lage „ausweichen“ ist: dann erst Rauch zwischen den Liegenden und den Feind (falls er eine Rauchgranate hat)
// und niederhalten (b.niederhalten: er setzt sich nicht ab, sondern kämpft aus der Deckung); steht der Nebel, geht er hin.
export function belebenErlaubt(raum, sid, l, b, liegt) {
  const lg = b.lage, jetzt = raum.bots.zeit;
  if (!lg || lg.urteil !== 'ausweichen' || !lageAn(raum, b)) return true;
  const R = b.rauchFuer;
  if (R?.sid === liegt.sid && jetzt >= R.ab && jetzt < R.bis) return true;   // der Nebel steht
  if (!R || R.sid !== liegt.sid || jetzt >= R.bis) {
    b.rauchFuer = null;
    if (hatRauch(l) && lg.nah && jetzt >= (b.rauchPause ?? 0)) {
      const d = abstand(lg.nah, liegt.l) || 1, f = Math.min(1, 6 / d), ort = { x: liegt.l.x + (lg.nah.x - liegt.l.x) * f, z: liegt.l.z + (lg.nah.z - liegt.l.z) * f };
      if (rauchWerfen(raum, sid, l, b, ort)) {
        b.rauchFuer = { sid: liegt.sid, ab: jetzt + NEBEL.zuender + 1.5, bis: jetzt + NEBEL.dauer * 0.6 };
        rufen(raum, sid, l, b, 'rauch', 'Nebel! Ich hole ihn raus!', 'Smoke out! Going for him!');
      }
    }
  }
  b.niederhalten = true;
  rufen(raum, sid, l, b, 'feuerschutz', 'Feind überlegen – brauche Feuerschutz!', 'Enemy superior – need covering fire!');
  return false;
}

// Rauchgranate nach `ort` (Wurfwinkel wie GranatSystem.wurfVon); true = geworfen
export function rauchWerfen(raum, sid, l, b, ort) {
  if (l.seite === 'n' || !hatRauch(l) || !raum.granaten || l.unten || l.aktion) return false;
  const welt = raum.welt, eb = l.ebene ?? 0, w = Math.atan2(ort.x - l.x, ort.z - l.z), boden = welt.gelaende.hoeheAn(l.x, l.z, eb);
  let best = null, bd = 6;
  for (let n = -0.2; n <= 0.8; n += 0.1) {
    const d = [Math.sin(w) * Math.cos(n), Math.sin(n), Math.cos(w) * Math.cos(n)], g = abwurf('rauch', l.x, l.z, boden, d.map(c => c * wurfFaktor(l)), eb);
    for (let t = 0; t < NEBEL.zuender; t += SCHRITT) flug(g, SCHRITT, welt.kollision, welt.gelaende);
    const ab = Math.hypot(g.x - ort.x, g.z - ort.z); if (ab < bd && Math.hypot(g.x - l.x, g.z - l.z) > 4) { bd = ab; best = d; }
  }
  b.rauchPause = raum.bots.zeit + (best ? LAGE.rauchPause : 3);
  return !!best && !!raum.granaten.werfen(sid, [GRANATEN_ARTEN.indexOf('rauch'), ...best]);
}

// ---------- Handeln nach der Lage (je Denk-Takt; true = b.tun/b.feuer/b.liegt hier entschieden) ----------
export function lageSchritt(raum, sid, l, b, mensch) {
  const lg = b.lage;
  if (abhauenSchritt(raum, sid, l, b, lg, mensch)) return true;   // 0.99.20 vor allem anderen und ohne Hin und Her
  if (!lg || lg.urteil === 'ruhe' || !lageAn(raum, b)) { b.absetz = null; b.wund = null; b.zurDeckung = false; return false; }
  const bf = befohlen(b);
  // a) verwundet: hinter Deckung zurück und verbinden (das Verbinden selbst: botkampf.versorgen, sobald b.zurDeckung aus ist)
  if (!bf && l.lp < LAGE.verwundet && hatVerband(l)) { b.absetz = null; return verwundetSchritt(raum, sid, l, b, lg); }
  b.wund = null; b.zurDeckung = false;
  // b) Feind überlegen: absetzen (auf Befehl nur bei Übermacht); liegt ein Kamerad, hält er stattdessen nieder (belebenErlaubt)
  if (lg.urteil === 'ausweichen' && (!(bf || b.zug) || lg.uebermacht) && !b.niederhalten && !b.modus) return absetzen(raum, sid, l, b, lg, mensch, bf ? 'befehl' : 'ueberlegen');
  if (bf || b.niederhalten || b.modus) { b.absetz = null; return false; }   // b.modus: der Held im Bot-Modus hält seinen Platz   // niederhalten: bei dem Liegenden bleiben
  // c) allein mit Feindkontakt: kein Dauerfeuergefecht, zurück zur Gruppe; d) Leine: nicht weiter als LAGE.leine m vom Menschen
  if (b.zug && (b.zug.stufe === 2 || !mensch || mensch.d <= ZUG.leine)) { b.absetz = null; return false; }   // 24.12. unterwegs zum Auftrag: kämpfen statt zurück
  if (mensch && (lg.allein || mensch.d > LAGE.leine)) return absetzen(raum, sid, l, b, lg, mensch, lg.allein ? 'allein' : 'leine');
  b.absetz = null; return false;
}

function verwundetSchritt(raum, sid, l, b, lg) {
  const sys = raum.bots, jetzt = sys.zeit, k = raum.welt.kollision, eb = l.ebene ?? 0;
  const V = b.wund ??= { p: undefined, seit: jetzt };
  if (V.p === undefined) {
    const gefahr = { x: (lg.nah ?? lg.schwer).x, z: (lg.nah ?? lg.schwer).z, e: eb }, d = abstand(gefahr, l), belegt = belegtVon(raum, sid);
    const o = { min: Math.max(8, Math.min(d, 30)), max: 400, wunsch: d + 15, radius: 14, belegt, buesche: false };
    V.p = deckungSuchen(l, gefahr, k, Math.random, { ...o, voll: true }) ?? deckungSuchen(l, gefahr, k, Math.random, o);
    if (V.p && !erreichbar(raum, l, V.p)) V.p = null;
    sys.sichernBis = jetzt + LAGE.sichern;   // die anderen springen solange nicht, sie sichern
    b.gf = null; if (sys.sprung?.sid === sid) sys.sprung = null;
    rufen(raum, sid, l, b, 'verwundet', 'Verwundet, verbinde mich!', "I'm hit, patching up!", 4);
  }
  if (V.p && abstand(l, V.p) > 1.3 && jetzt - V.seit < LAGE.verbandZeit) {
    b.zurDeckung = true; b.feuer = null;
    b.tun = { key: 'verwundet', ziel: { x: V.p.x, z: V.p.z, ebene: eb }, halt: 0.4, rennen: true };
    return true;
  }
  V.da = true; b.zurDeckung = false; b.feuer = null; b.tun = null; b.liegt = true;   // in Deckung (oder keine gefunden): hinlegen, versorgen verbindet
  return true;
}

// 0.99.20 Gregor: „Ein Bot alleine mit Messer kommt um die Ecke, sieht 5 N-Soldaten und legt sich hin!? Er muss sofort abhauen.“ Abhauen, wenn er Feind sieht und
// keine Schusswaffe hat (Messer, Faust, leer) oder allein gegen eine Übermacht steht: rennen, Deckung zu Deckung ohne Halt, nie hinlegen, solange man ihn sieht
// (ohne Schusswaffe gar nicht). Die Entscheidung gilt, bis er LAGE.abhauenFrei s keinen Feind mehr gesehen hat – kein Wechsel mit „zur Deckung“, „verwundet“ usw.
// Die Soldaten der KI tun dasselbe (server/gegner_ki.mjs abhauen).
function abhauenSchritt(raum, sid, l, b, lg, mensch) {
  const jetzt = raum.bots.zeit; let H = b.abhauen;
  if (!lageAn(raum, b) || l.unten) { b.abhauen = null; return false; }
  const ohne = !hatFernwaffe(l), sieht = lg?.feind > 0 && lg.sicht > 0;
  if (b.niederhalten && !ohne) { b.abhauen = null; return false; }   // Kamerad liegt: wer eine Waffe hat, bleibt und hält nieder (belebenErlaubt)
  if (sieht && (ohne || (lg.allein && lg.uebermacht && !b.modus))) {
    if (!H) {
      H = b.abhauen = { seit: jetzt, gesehen: jetzt, feind: lg.schwer ?? lg.nah };
      b.absetz = null; b.wund = null; b.zurDeckung = false; b.niederhalten = false; b.ecke = null;
      rufen(raum, sid, l, b, 'abhauen', ohne ? 'Feind! Ohne Waffe – ich hau ab!' : 'Allein gegen viele – ich hau ab!', ohne ? 'Enemy! No weapon – getting out!' : 'Alone against many – getting out!');
    }
    H.gesehen = jetzt; H.feind = lg.schwer ?? lg.nah ?? H.feind; H.ohne = ohne;
  }
  if (!H) return false;
  if (jetzt - H.gesehen >= LAGE.abhauenFrei) { b.abhauen = null; b.absetz = null; return false; }   // lange genug außer Sicht: wieder normal
  const lgH = { ...(lg ?? {}), schwer: H.feind, nah: lg?.nah ?? (H.feind ? { ...H.feind, d: abstand(H.feind, l) } : null) };
  absetzen(raum, sid, l, b, lgH, mensch, 'abhauen');
  if (H.ohne || jetzt - H.gesehen < 1.5) b.liegt = false;   // nie hinlegen, solange man ihn sieht (ohne Schusswaffe gar nicht)
  b.feuer = null; b.gedanke = (H.ohne ? 'ohne Waffe' : 'Übermacht') + ' – haut ab';
  return true;
}

// Plätze der anderen Bots (Deckung, Absetz- und Vorrückplätze, Standort), für den Abstand LAGE.abstand
function belegtVon(raum, sid) {
  const aus = [];
  for (const [s, q, c] of raum.bots.botListe()) { if (s === sid) continue; for (const p of [c.gf?.p, c.absetz?.p, c.vorP, c.wund?.p]) if (p) aus.push(p); aus.push(q); }
  return aus;
}

// Sprungweise absetzen: von Deckung zu Deckung (je ~LAGE.sprung m) zum Anker – der nächste Mensch (bzw. ein Platz hinter ihm, vom Feind weg) oder die eigene Linie.
// Unterwegs kein Feuer, in der Deckung kurz warten (dort darf er schießen), dann der nächste Sprung. Am Anker: in Deckung bleiben.
function absetzen(raum, sid, l, b, lg, mensch, grund) {
  const sys = raum.bots, jetzt = sys.zeit, k = raum.welt.kollision, eb = l.ebene ?? 0;
  const feind = lg.schwer ?? lg.nah ?? { x: l.x + NORDOST.x * (l.seite === 'n' ? -100 : 100), z: l.z + NORDOST.z * (l.seite === 'n' ? -100 : 100) };
  const weg = (von, r) => { const d = abstand(feind, von) || 1; return { x: von.x + (von.x - feind.x) / d * r, z: von.z + (von.z - feind.z) / d * r }; };
  const renn = grund === 'abhauen';   // 0.99.20 ohne Halt von Deckung zu Deckung, volle Deckung zuerst
  const anker = mensch ? (mensch.d > LAGE.hinterMensch + 3 && grund !== 'ueberlegen' && grund !== 'befehl' && !renn ? mensch.l : weg(mensch.l, LAGE.hinterMensch)) : weg(l, LAGE.linie);
  let A = b.absetz;
  if (!A || A.grund !== grund) {
    A = b.absetz = { grund, p: null, bis: 0, seit: jetzt, anker };
    b.gf = null; if (sys.sprung?.sid === sid) sys.sprung = null;   // Feuer und Bewegung (server/botgefecht.mjs) abbrechen, die Sprungsperre freigeben
    if (grund === 'ueberlegen' || grund === 'befehl') rufen(raum, sid, l, b, 'ueberlegen', 'Feind überlegen, setze mich ab!', 'Enemy superior, falling back!');
    else if (grund === 'allein') rufen(raum, sid, l, b, 'allein', 'Kontakt – ich komme zurück zur Gruppe!', 'Contact – falling back to the group!');
    if (grund !== 'leine' && raum.zombies?.zeit - (b.beschossen ?? -1e9) < 2 && lg.nah) rauchWerfen(raum, sid, l, b, weg(l, -Math.min(8, lg.nah.d * 0.3)));   // unter Feuer: Nebel zwischen sich und den Feind
  }
  if (mensch && abstand(A.anker, anker) > 6) A.anker = anker;   // ohne Menschen bleibt der Anker fest (sonst wiche er endlos)
  const zuAnker = abstand(l, A.anker);
  // unterwegs zum Absetzplatz
  if (A.p) {
    const d = abstand(l, A.p);
    if (d > 1.3 && jetzt - A.seit < LAGE.sprungZeit && !(b.erg?.key === 'absetzen' && b.erg.r === 'fest')) {
      b.tun = { key: 'absetzen', ziel: { x: A.p.x, z: A.p.z, ebene: eb }, halt: 0.4, rennen: true }; if (d > 3) b.feuer = null;
      return true;
    }
    A.p = null; A.bis = renn ? jetzt : jetzt + zuf(LAGE.warten); b.erg = null;
  }
  if (renn && zuAnker <= LAGE.amAnker && jetzt - (b.abhauen?.gesehen ?? -1e9) < 1.5) A.anker = weg(l, LAGE.abhauenWeiter);   // am Anker und noch gesehen: weiter weg
  // in der Deckung bzw. am Anker: liegen bleiben, nur kurz schießen
  if (jetzt < A.bis || zuAnker <= LAGE.amAnker) { b.tun = null; if (!b.feuer) b.liegt = true; return true; }
  // nächster Sprung: Deckung rund um einen Punkt LAGE.sprung m Richtung Anker
  const s = Math.min(LAGE.sprung, zuAnker), ref = { x: l.x + (A.anker.x - l.x) / zuAnker * s, z: l.z + (A.anker.z - l.z) / zuAnker * s, ebene: eb };
  const gefahr = { x: feind.x, z: feind.z, e: eb }, belegt = belegtVon(raum, sid);
  const o = { min: 6, max: 1000, wunsch: abstand(gefahr, ref) + 10, radius: LAGE.sprungR, belegt, buesche: false };
  let p = (renn ? deckungSuchen(ref, gefahr, k, Math.random, { ...o, voll: true }) : null) ?? deckungSuchen(ref, gefahr, k, Math.random, { ...o, neben: LAGE.abstand }) ?? deckungSuchen(ref, gefahr, k, Math.random, o);
  if (p && (!erreichbar(raum, l, p) || abstand(p, A.anker) >= zuAnker)) p = null;
  if (!p && !k.blockiert(ref.x, ref.z, 0.45, eb) && erreichbar(raum, l, ref)) p = { x: ref.x, z: ref.z, e: eb, offen: true };   // keine Deckung: trotzdem ein Stück zurück
  if (!p && renn) { const f = weg(l, 10); if (!k.blockiert(f.x, f.z, 0.45, eb) && erreichbar(raum, l, f)) p = { x: f.x, z: f.z, e: eb, offen: true }; }   // abhauen: notfalls einfach weg vom Feind
  if (!p) { A.bis = jetzt + 2; b.tun = null; if (!b.feuer) b.liegt = true; return true; }
  A.p = p; A.seit = jetzt; b.feuer = null;
  if (raum.zombies?.zeit - (b.beschossen ?? -1e9) < 2) rufen(raum, sid, l, b, 'feuerschutz', 'Brauche Feuerschutz!', 'Need covering fire!');
  b.tun = { key: 'absetzen', ziel: { x: p.x, z: p.z, ebene: eb }, halt: 0.4, rennen: true };
  return true;
}
