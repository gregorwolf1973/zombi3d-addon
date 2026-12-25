// 0.89.0 Bots im Gefecht (Gregor: „Bots kämpfen mit dem Spieler: Feuer und Bewegung, Deckung, Einsickern, Flankieren, Befehle“).
// Gegen Soldaten und Spieler der anderen Seite stehen Bots nicht mehr frei herum: sie suchen Deckung (gegner_deckung.mjs, wie die Feindtrupps),
// schießen aus der Deckung (voll gedeckt: vom Guckpunkt aus) und legen sich zwischen den Feuerstößen hin.
// Befehle (botbefehle.mjs, Befehlsleiste): „Vorrücken“ = Feuer und Bewegung – immer nur einer springt 12–25 m in die nächste Deckung,
// die anderen geben Feuerschutz; „Flankieren“ = dabei seitlich ausholen (links/rechts); „Einsickern“ = gehend von Deckung zu Deckung,
// erst schießen, wenn der Feind nah ist oder sie entdeckt hat; „Stellung halten“ = bleiben, wo sie Deckung haben (Vorgabe).
// 0.99.18 Gregor: „Die Bots laufen beim Angriff planlos herum, rennen gegen Büsche, einer schießt im Stehen. Wird geschossen und nicht angegriffen: alle in Deckung.
// Beim Angriff gibt einer Feuerschutz, die anderen springen vor. Ohne Deckung hinlegen.“ Daher:
//  - Feuerüberfall (server/botlage.mjs UEBERFALL): ohne Angriffsbefehl zuerst die nächste Deckung (≤ 9 m), sonst hinlegen, wo man ist; erst dann Feuer erwidern.
//  - Angriff: feste Rolle Feuerschutz (MG, sonst Scharfschütze, sonst der erste Bot) – er springt nicht, außer die anderen sind GF.nachziehen m voraus;
//    die anderen springen einzeln 8–18 m, legen sich an, dann der Nächste. Kleines Kampfgespräch: „Sprung!“ – „Feuerschutz!“ – „Stellung!“.
//  - Keine Deckung: hinlegen und liegend schießen (nicht mehr im Stehen); hinter niedriger Deckung zum Schuss aufrichten.
//  - Büsche sind kein Laufziel (gegner_deckung buesche: false); wer 2 s nicht vorankommt, gibt den Platz auf (merkt ihn sich 20 s als schlecht) und legt sich hin.
//  - b.gedanke: was er gerade tut (Testmenü „Bot-Gedanken“, server/bots.mjs sendet 'bg').
import { deckungSuchen } from './gegner_deckung.mjs';
import { LAGE, UEBERFALL, leineHaelt, offenErlaubt, team, rufen } from './botlage.mjs';
import { aktiveWaffe } from './waffen.mjs';
import { befehlWeg } from './botbefehle.mjs';
import { ZUG } from './botauftrag.mjs';
import { marschBefehl } from './botmarsch.mjs';

export const GF = { nah: 9, min: 10, deckR: 14, sprung: [8, 18], sprungR: 22, feuer: [3, 6], liegen: [1.2, 2.4], guck: [1.8, 3], neu: 25, halten: 10, einsickernFeuer: 35, sprungMax: 7,
  haengt: 2, haengtWeg: 0.5, schlecht: 20, anlegen: 0.8, nachziehen: 18 };   // s ohne Fortschritt, m Fortschritt, s gemieden, s nach dem Sprung liegen, m Vorsprung der anderen
export const TAKTIKEN = ['halten', 'vor', 'flanke', 'einsickern'];
const zuf = ([a, b]) => a + Math.random() * (b - a);
const ab = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const tx = (b, de, en) => (b?.en ? en : de);
const angriffsBefehl = b => b.taktik === 'vor' || b.taktik === 'flanke' || b.taktik === 'einsickern';

// kommt er voran? (je GF.haengt s mindestens GF.haengtWeg m); true = hängt fest
function haengt(g, l, b, jetzt) {
  if (!g.mess) { g.mess = { x: l.x, z: l.z, t: jetzt }; return false; }   // frisch: alte Gehergebnisse zählen nicht
  const m = g.mess;
  if (b.lageT > 0) { m.x = l.x; m.z = l.z; m.t = jetzt; return false; }   // 9.12. Aufstehen (2,7 s) bzw. Hinlegen: das Stehenbleiben ist kein Festhängen
  if (b.erg?.key === 'deckung' && b.erg.r === 'fest' && jetzt - m.t > 0.5) return true;
  if (jetzt - m.t < GF.haengt) return false;
  const fest = Math.hypot(l.x - m.x, l.z - m.z) < GF.haengtWeg; m.x = l.x; m.z = l.z; m.t = jetzt; return fest;
}
// Platz meiden (er kam nicht hin)
function schlecht(b, p, jetzt) { (b.schlecht ??= []).push({ x: p.x, z: p.z, bis: jetzt + GF.schlecht }); }
// Plätze, die die anderen Bots belegen, und die eigenen schlechten (als „belegt“ an die Deckungssuche)
function belegtFuer(raum, sid, b) {
  const sys = raum.bots, jetzt = sys.zeit;
  if (b.schlecht) b.schlecht = b.schlecht.filter(q => q.bis > jetzt);
  return [...sys.botListe().filter(([s]) => s !== sid).flatMap(([, , c]) => [c.gf?.p, c.absetz?.p, c.uf?.p]).filter(Boolean), ...(b.schlecht ?? [])];
}
// Feuerschutz-Rolle beim Angriff: unter den Bots der Seite im Gefecht das MG, sonst das Scharfschützengewehr, sonst der erste (null = höchstens einer im Gefecht)
const ROLLE_RANG = { mg3: 3, mg5: 3, pkm: 3, scharf: 2, g28: 2 };
export function feuerschutzSid(raum, seite) {
  const sys = raum.bots;
  const im = sys.botListe().filter(([, l, b]) => (l.seite ?? 'bw') === seite && b.gf && !l.unten && sys.zeit - (b.gf.zuletzt ?? -1e9) < 2);
  let sid = null;
  if (im.length >= 2) { im.sort((p, q) => (ROLLE_RANG[aktiveWaffe(q[1])?.art] ?? 0) - (ROLLE_RANG[aktiveWaffe(p[1])?.art] ?? 0) || p[2].nr - q[2].nr); sid = im[0][0]; }
  return sid;
}
// sind alle anderen Angreifer schon GF.nachziehen m näher am Feind als er? Dann zieht der Feuerschutz nach
function andereVoraus(raum, sid, l, gefahr) {
  const eig = ab(l, gefahr); let n = 0;
  for (const [s, q, c] of raum.bots.botListe()) { if (s === sid || !c.gf || q.unten || (q.seite ?? 'bw') !== (l.seite ?? 'bw')) continue; n++; if (ab(q, gefahr) > eig - GF.nachziehen) return false; }
  return n > 0;
}

// Ein Denk-Takt im Gefecht: true = Bewegung/Feuer hier entschieden (denken() endet), false = wie bisher stehen und schießen
export function gefechtSchritt(raum, sid, l, b, ziel, reich) {
  b.liegt = false; b.liegtFeuer = false;
  if (raum.einst.spielart !== 'gefecht' || !ziel || !reich || b.ruhig) { b.gf = null; return false; }
  const z = ziel.z; if (!(z.soldat || z.spieler)) return false;   // Zombies wie bisher
  if (ziel.d < GF.nah) { b.gf = null; b.gedanke = 'Nahkampf – schießt'; return false; }   // ganz nah: stehen und schießen
  const sys = raum.bots, jetzt = sys.zeit, k = raum.welt.kollision, eb = l.ebene ?? 0, seiteT = l.seite ?? 'bw', TM = team(raum, seiteT), uf = TM.ueberfall;
  // Feuerüberfall ohne Angriffsbefehl: erst Deckung in der Nähe, dann halten (0.99.18)
  const ueberfall = !angriffsBefehl(b) && uf && jetzt - uf.erst < UEBERFALL.frisch;
  // 0.99.1 Gregor: ohne Befehl rückt ein Bot nur bei klarer Überlegenheit von selbst vor (Lage „angreifen“, server/botlage.mjs)
  const T = ueberfall ? 'halten' : b.taktik ?? (b.lage?.urteil === 'angreifen' || (b.zug && !b.zug.wehrt && b.lage?.urteil !== 'ausweichen') ? 'vor' : 'halten'), seite = T === 'flanke' ? (b.flankeS ?? 1) : 0;
  const g = b.gf ??= { p: null, gefahr: null, phase: 'hin', bis: 0 };
  // 9.12. Paket 3b: war der Bot zwischendurch anderweitig beschäftigt (Feuerüberfall, Aufhelfen, Folgen …), läuft der Sprung weiter, statt wegen der alten Startzeit als „angekommen“ zu gelten
  if (g.phase === 'hin' && jetzt - (g.zuletzt ?? jetzt) > 2) { g.hinSeit = null; g.mess = null; }
  g.zuletzt = jetzt;
  const gefahr = { x: z.x, z: z.z, e: z.ebene ?? 0 };
  const belegt = belegtFuer(raum, sid, b);
  // 0.99.1 Gregor: 5–10 m Abstand zueinander (LAGE.abstand), notfalls dichter; Plätze jenseits der Leine zum Menschen zählen nicht
  const suchen = (wunsch, radius) => {
    const o = { min: GF.min, max: Math.max(reich * 0.95, ziel.d + 6), wunsch, radius, seite, belegt, buesche: false };
    const p = deckungSuchen(l, gefahr, k, Math.random, { ...o, neben: LAGE.abstand }) ?? deckungSuchen(l, gefahr, k, Math.random, o);
    return p && leineHaelt(raum, l, b, p) ? p : null;
  };
  const liegenHier = (text) => {   // keine Deckung erreichbar: hinlegen, wo er ist, und liegend schießen
    g.p = { x: l.x, z: l.z, e: eb, voll: false, guck: null, offen: true, hier: true }; g.phase = 'feuer'; g.mess = null; g.bis = jetzt + zuf(GF.feuer);
    if (text) b.gedanke = text;
  };
  // Deckung zu der Gefahr: neu, wenn keine da ist oder der Feind weit gewandert ist (0.99.18 erst ab GF.neu = 25 m: nicht bei jeder Bewegung neu suchen)
  if (!g.p || !g.gefahr || ab(g.gefahr, gefahr) > GF.neu) {
    g.gefahr = gefahr; g.hinSeit = null; g.mess = null;
    g.p = suchen(ueberfall ? ziel.d : Math.min(ziel.d, reich * 0.8), ueberfall ? UEBERFALL.deckR : GF.deckR);
    if (g.p) g.phase = 'hin'; else liegenHier('keine Deckung – liegt');
    if (ueberfall) rufen(raum, sid, l, b, 'ueberfall', 'Feuerüberfall – Deckung!', 'Contact – take cover!', 15);
  }
  // Feuer und Bewegung: nach der Feuerzeit springt einer vor (nur einer zugleich), die anderen schießen weiter; der Feuerschutz bleibt liegen
  const fs = T !== 'halten' && feuerschutzSid(raum, seiteT) === sid, nachziehen = fs && andereVoraus(raum, sid, l, gefahr);
  if (g.phase !== 'hin' && T !== 'halten' && (!fs || nachziehen) && jetzt > g.bis && ziel.d > GF.nah + 8 && (!sys.sprung || sys.sprung.bis < jetzt || sys.sprung.sid === sid) && !(sys.sichernBis > jetzt)) {   // 0.99.1 nicht, solange ein Verwundeter zurückgeht (die anderen sichern)
    const weit = zuf(GF.sprung), naeher = q => q && ab(q, gefahr) < ziel.d - 4;
    let p = suchen(Math.max(GF.nah + 2, ziel.d - weit), GF.sprungR);
    if (!naeher(p) && offenErlaubt(b)) { p = offenerSprung(raum, l, gefahr, Math.min(weit, ziel.d - GF.nah - 2), seite); if (p && !leineHaelt(raum, l, b, p)) p = null; }   // keine nähere Deckung: vorspringen und hinlegen (0.99.1 nur bei Überlegenheit, kein Lauf über freies Feld in Feindsicht)
    if (naeher(p)) {
      g.p = p; g.phase = 'hin'; g.hinSeit = null; g.mess = null; sys.sprung = { sid, bis: jetzt + GF.sprungMax };
      if (!b.afk) sys.sagen(sid, T === 'einsickern' ? tx(b, 'Ich schleiche vor.', 'Moving up quietly.') : tx(b, 'Sprung – Feuerschutz!', 'Moving – cover me!'));
    } else g.bis = jetzt + 3;
  }
  if (g.phase === 'hin') {
    const d = ab(l, g.p); g.hinSeit ??= jetzt;
    if (d > 1.3 && jetzt - g.hinSeit < GF.sprungMax + 3) {
      if (haengt(g, l, b, jetzt)) {   // 0.99.18 kommt nicht voran (Busch, Zaun, Auto): Platz aufgeben und hier hinlegen
        schlecht(b, g.p, jetzt); if (sys.sprung?.sid === sid) sys.sprung = null;
        liegenHier('hing fest – liegt'); b.liegt = true; b.liegtFeuer = true; return true;
      }
      if (sys.sprung?.sid === sid) sys.sprung.bis = Math.max(sys.sprung.bis, jetzt + 0.5);   // 0.99.1 wer noch springt, hält die Sperre – immer nur einer im Sprung
      b.tun = { key: 'deckung', ziel: { x: g.p.x, z: g.p.z, ebene: eb }, halt: 0.4, rennen: T !== 'einsickern' };
      if (d > 3 && (T !== 'einsickern' || ziel.d > GF.einsickernFeuer)) b.feuer = null;   // 0.99.18 im Lauf zur Deckung nie schießen (auch beim Halten)
      if (T === 'einsickern' && ziel.d > GF.einsickernFeuer && !z.ziel) b.feuer = null;
      b.gedanke = sys.sprung?.sid === sid ? 'springt vor' : ueberfall ? 'Feuerüberfall → Deckung' : 'zur Deckung';
      return true;
    }
    // 9.12. Paket 3b: Zeit abgelaufen, aber kaum Gelände gewonnen (noch weit vom Ziel): kein „Sprung“ – Platz meiden, hier hinlegen, keine Meldung „Stellung!“
    if (d > 3) { schlecht(b, g.p, jetzt); if (sys.sprung?.sid === sid) sys.sprung = null; liegenHier('Sprung kam nicht voran – liegt'); b.liegt = true; b.liegtFeuer = true; return true; }
    // angekommen: erst anlegen (kurz liegen), dann Feuer; Kampfgespräch „Stellung!“
    g.phase = 'feuer'; g.hinSeit = null; g.mess = null; g.bis = jetzt + zuf(GF.feuer);
    if (sys.sprung?.sid === sid) { sys.sprung = null; if (!b.afk) rufen(raum, sid, l, b, 'stellung', 'Stellung!', 'Set!', 4); }
    g.takt = { an: false, bis: jetzt + GF.anlegen };
  }
  // Haltung zum Schießen: hinter niedriger Deckung aufrichten, sonst (frei, am Guckpunkt, Notstellung) liegend
  const liegendFeuer = !!(g.p.offen || g.p.guck || g.p.hier);
  // in der Deckung: Feuerstöße, dazwischen hinlegen; voll gedeckt: zum Schießen an den Guckpunkt
  if (T === 'einsickern' && ziel.d > GF.einsickernFeuer && !z.ziel) { b.feuer = null; b.liegt = true; b.gedanke = 'sickert ein – wartet'; return true; }
  g.takt ??= { an: true, bis: jetzt + zuf(GF.guck) };
  if (jetzt > g.takt.bis) g.takt = g.takt.an ? { an: false, bis: jetzt + zuf(GF.liegen) } : { an: true, bis: jetzt + zuf(GF.guck) };
  const kamerad = sys.sprung && sys.sprung.sid !== sid && sys.sprung.bis > jetzt;
  if (kamerad && (!g.takt.an || fs)) {   // 0.99.1 ein Kamerad springt: bewusst Feuerschutz geben (der Feuerschutz ruft es)
    if (!g.takt.an) g.takt = { an: true, bis: jetzt + zuf(GF.guck) };
    if (fs && !b.afk) rufen(raum, sid, l, b, 'feuerschutz_gibt', 'Feuerschutz!', 'Covering!', 4);
  }
  if (g.takt.an && raum.zombies?.zeit - (b.beschossen ?? -1e9) < 0.5 && Math.random() < 0.25 && !kamerad) g.takt = { an: false, bis: jetzt + zuf(GF.liegen) };   // 0.99.0 niedergehalten: Feuerstoß abbrechen und abtauchen (wie die Feindsoldaten)
  const rolle = fs ? 'Feuerschutz' : T === 'halten' ? (ueberfall ? 'Überfall – hält' : 'hält') : T === 'flanke' ? 'umgeht' : T === 'einsickern' ? 'sickert ein' : 'greift an';
  if (!g.takt.an) {
    b.feuer = null; b.gedanke = rolle + ' – liegt';
    if (g.p.guck && ab(l, g.p) > 0.5) b.tun = { key: 'deckung', ziel: { x: g.p.x, z: g.p.z, ebene: eb }, halt: 0.3, rennen: false }; else b.liegt = true;
    return true;
  }
  if (g.p.guck && ab(l, g.p.guck) > 0.4) { b.tun = { key: 'guck', ziel: { x: g.p.guck.x, z: g.p.guck.z, ebene: eb }, halt: 0.3, rennen: false }; b.gedanke = rolle + ' – zum Guckpunkt'; return true; }
  b.liegtFeuer = liegendFeuer;
  b.gedanke = rolle + (liegendFeuer ? ' – schießt liegend' : ' – schießt über Deckung');
  return true;
}

// 0.99.18 Feuerüberfall, aber kein Feind zu sehen: ohne Angriffsbefehl in die nächste Deckung (≤ UEBERFALL.deckR m) bzw. hinlegen, Richtung Schütze beobachten
export function ueberfallSchritt(raum, sid, l, b) {
  if (raum.einst.spielart !== 'gefecht' || b.ruhig || angriffsBefehl(b)) { b.uf = null; return false; }
  const sys = raum.bots, jetzt = sys.zeit, u = team(raum, l.seite ?? 'bw').ueberfall;
  if (!u || jetzt - u.t > (b.zug ? ZUG.ueberfall : UEBERFALL.halten) || ab(l, u.bei ?? u) > UEBERFALL.weit) { b.uf = null; return false; }
  if (b.zug && !b.zug.wehrt && jetzt - u.erst > ZUG.druck) { b.uf = null; b.liegt = false; return false; }   // 24.12. unterwegs zum Auftrag: nach ZUG.druck s unter Dauerfeuer im Wechsel weiterspringen statt liegen bleiben
  const eb = l.ebene ?? 0, uf = b.uf ??= { p: undefined, erst: null };
  if (uf.erst !== u.erst || uf.p === undefined) {
    uf.erst = u.erst; uf.mess = null; uf.seit = jetzt;
    uf.p = deckungSuchen(l, u, raum.welt.kollision, Math.random, { min: 3, max: 1000, wunsch: ab(l, u), radius: UEBERFALL.deckR, belegt: belegtFuer(raum, sid, b), neben: 3, buesche: false });
    rufen(raum, sid, l, b, 'ueberfall', 'Feuerüberfall – Deckung!', 'Contact – take cover!', 15);
  }
  b.feuer = null; if (sys.sprung?.sid === sid) sys.sprung = null;   // 9.12. Paket 3b: ein angefangener Sprung ist unterbrochen – die Sperre für die anderen frei
  if (uf.p && ab(l, uf.p) > 0.8 && jetzt - uf.seit < 6) {
    if (haengt(uf, l, b, jetzt)) { schlecht(b, uf.p, jetzt); uf.p = null; }
    else { b.tun = { key: 'deckung', ziel: { x: uf.p.x, z: uf.p.z, ebene: eb }, halt: 0.4, rennen: true }; b.gedanke = 'Feuerüberfall → Deckung'; return true; }
  }
  b.tun = null; b.liegt = true; b.ein.b = Math.atan2(u.x - l.x, u.z - l.z);
  b.gedanke = (uf.p ? 'in Deckung' : 'keine Deckung') + ' – liegt, beobachtet'; return true;
}

// Sprung ohne Deckung: weit m auf die Gefahr zu (beim Flankieren schräg), frei begehbar, nicht in ein Haus; dort legt sich der Bot hin
function offenerSprung(raum, l, gefahr, weit, seite) {
  const k = raum.welt.kollision, eb = l.ebene ?? 0, w0 = Math.atan2(gefahr.x - l.x, gefahr.z - l.z) - seite * 0.6;
  for (const f of [1, 0.75, 0.5]) for (const dw of [0, 0.25, -0.25]) {
    const w = w0 + dw, x = l.x + Math.sin(w) * weit * f, z = l.z + Math.cos(w) * weit * f;
    if (k.blockiert(x, z, 0.45, eb) || !k.sichtfreiBreit(l.x, l.z, x, z, 0.3, eb) || (raum.welt.innen?.hausAn(x, z) ?? -1) >= 0) continue;
    return { x, z, e: eb, voll: false, guck: null, offen: true };
  }
  return null;
}

// Kein Feind zu sehen (hinter der Deckung, Feind abgetaucht): noch GF.halten s in der Deckung bleiben und beobachten – nicht gleich weglaufen
export function gefechtHalten(raum, sid, l, b) {
  const g = b.gf; b.liegt = false; b.liegtFeuer = false; if (!g?.p || raum.einst.spielart !== 'gefecht') return false;
  if (raum.bots.zeit - (g.zuletzt ?? -1e9) > (b.zug ? ZUG.halten : GF.halten)) { b.gf = null; return false; }
  b.feuer = null; b.gedanke = 'Feind weg – beobachtet'; const an = g.p.guck ?? g.p;   // beobachten: am Guckpunkt bzw. aufrecht hinter der niedrigen Deckung
  if (Math.hypot(l.x - an.x, l.z - an.z) > 0.5 && !g.p.hier) b.tun = { key: 'deckung', ziel: { x: an.x, z: an.z, ebene: l.ebene ?? 0 }, halt: 0.3, rennen: g.phase === 'hin' };
  else if (g.p.offen || g.p.hier) b.liegt = true;   // 0.99.18 ohne Deckung: liegen bleiben
  return true;
}

// Befehl „Vorrücken“, „Flankieren (links/rechts)“, „Einsickern“, „Stellung halten“ an die Bots
export function taktikBefehl(raum, sid, ziele, art, satz, en, ziel) {
  const T = { vor: 'vor', flanke: 'flanke', einsickern: 'einsickern', halten: 'halten' }[art];
  const links = / (links|left) /.test(satz), rechts = / (rechts|right) /.test(satz);
  ziele.forEach(([bid, l, b], i) => {
    befehlWeg(b); b.erg = null; b.tun = null; b.en = en; b.taktik = T; b.flankeS = links ? -1 : rechts ? 1 : i % 2 ? -1 : 1;
    const de = { vor: 'Verstanden, sprungweise vor!', flanke: `Ich umgehe ${b.flankeS > 0 ? 'rechts' : 'links'}!`, einsickern: 'Verstanden, ich sickere ein.', halten: 'Ich halte die Stellung.' }[T];
    const en2 = { vor: 'Copy, bounding forward!', flanke: `Flanking ${b.flankeS > 0 ? 'right' : 'left'}!`, einsickern: 'Copy, infiltrating.', halten: 'Holding position.' }[T];
    if (T === 'halten') { const ort = { x: l.x, z: l.z, ebene: l.ebene ?? 0 }; b.befehl = { art: 'wache', ort }; b.plan.auftrag = { art: 'posten', ...ort }; }
    raum.bots.sagen(bid, en ? en2 : de, true);
  });
  const ort = T === 'halten' ? null : marschBefehl(raum, sid, ziele, ziel);
  if (ort) raum.clientSenden(sid, 'bm', [ort.x, ort.z]);
  raum.bots.planBis = 0;
  return art;
}
