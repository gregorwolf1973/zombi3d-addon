// 0.94.0 Gregor: Aufträge im Krieg (Paket „Aufträge“). Die Arten haben dieselbe Form wie die Zombie-Aufgaben (server/aufgaben.mjs ARTEN: neu, ziel, text, stand, schritt)
// plus: bereit (darf erst fertig werden, wenn …), extra (zusätzliche Felder für die Anzeige), aufraeumen, boden (Belohnung liegt am Boden, nicht im Inventar).
// d.fehl = Text → der Auftrag ist gescheitert. Jeder Auftrag nennt sein Ziel als Gitterpunkt („Pkt 4712“, gemeinsam/gitter.mjs) und hat einen Ort für die Karte.
// Arten: zerstoeren (Feindfahrzeug der Seite N), halten (Punkt X Minuten halten, dann kommt der Nachschub-LKW), abholen (Abholpunkt im Hinterland),
// gefangene (Kameraden aus der Hand von Wachen befreien, E ~3 s). Auftraggeber ist die Bundeswehr: nur ihre Spieler bekommen Aufträge.
// Paket 4: beschuetzen (eine PzH 2000 diesseits der Linie einige Minuten gegen Infanterie mit Panzerabwehr halten), konvoi (Lkw im Schritttempo über die
// Straßen begleiten – ohne Spieler in der Nähe hält er an; Hinterhalte am Weg; am Ziel wird der Nachschub abgeladen).
import { KONVOI_NR, KONVOI_LKW } from '../gemeinsam/postenpanzer.mjs';
import { funkSenden } from './funksenden.mjs';
import { pktText } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { SEITE, frontLage, frontQuer, frontPunkt, jenseits, linieAn, NORDOST, ENTLANG } from '../gemeinsam/front.mjs';
import { ZIELARTEN, zielSeite, FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { artenMit, GEGNER, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { raketenUebrig } from './gegner_ki.mjs';
import { fahrNetz, naechsterKnoten, bahnVon, bahnPunkt, bahnWinkel } from './strassennetz.mjs';
import { wegeZu, KOLONNE } from './kolonne.mjs';
import { fahrzeugFrei } from '../gemeinsam/fahren.mjs';
import { PANZERUNG } from './kriegswaffen.mjs';
import { fund } from './fundtabellen.mjs';
import { gefangenWachen, gefangenWachenEnde } from './gefangenenwache.mjs';
import { waffeHolen } from './waffeholen.mjs';
import { inStellung } from './botbefehle.mjs';
import { stellungsPosten } from './gegner_stellung.mjs';
import { sanTiefgarage, sanMitte } from '../gemeinsam/sanitaet.mjs';
import { TG, UG } from '../gemeinsam/tiefgarage.mjs';

export const HALTEN_R = 30, ABHOLEN_R = 25, BEFREIEN_M = 3, BEFREIEN_S = 3;   // m, m, m, s
export const HALTEN_LEER_S = 20;
// 13.12. Gregor: „Sichert den Verbandsplatz in der Tiefgarage“ – Drohnen treffen die Sanitätsstelle an der Straße, die Verwundeten kommen in die Tiefgarage
// (dort fliegt keine Drohne hin), ein Stoßtrupp sucht sie; halten, bis der Lkw sie an der nächsten Rampe abholt.
// nah: so weit dürfen die Spieler höchstens von der Garage weg sein (m); r: Haltekreis; halten: s; ueberrannt: Feinde so nah an den Betten (m) so lange (s) = gescheitert
export const VERBAND = { nah: 450, r: 28, halten: 300, welle: 24, ersteWelle: 12, ueberrannt: [6, 6] };
export const HALLE_HALTEN = 90;                                               // s Halle halten nach dem Einnehmen (0.99.47)                                              // s ohne Spieler im Bereich → gescheitert
const ANGRIFF_S = 28, ANGRIFF_ERSTER_S = 14, LKW_TEMPO = 9, LKW_MAX_S = 150;  // s zwischen Angriffswellen, s bis zur ersten, m/s, s Höchstdauer der Anfahrt
// Nachschub im Krieg (Munition, Panzerabwehr-Geschosse, Verband, Helm, Weste); n × Einstellung „Belohnung“
export const NACHSCHUB = [['mun_gewehr', 6], ['mun_rakete', 1], ['verband', 2], ['medikit', 1], ['helm', 1], ['splitterweste', 1]];
const KRIEG_BELOHNUNG = ['mun_gewehr', 'mun_gewehr', 'mun_gewehr', 'mun_rakete', 'mun_rakete', 'verband', 'verband', 'medikit', 'helm', 'splitterweste'];
const ARTIKEL = { t80: 'den T-90', btr82: 'den BTR-82', buk: 'die Buk', grad: 'den Grad-Raketenwerfer', smerch: 'den Smerch-Raketenwerfer', iskander: 'das Iskander-Startfahrzeug',
  panzir: 'die Panzir-Flugabwehr', kamaz: 'den Militär-Lkw', p15: 'den Radarwagen P-15' };
const LKW_ARTEN = ['unimog', 'iveco', 'sprinter'];
const LKW_TREFFER = [5, 10];   // 10.12. Gregor „Es sollten 5-10 Treffer je LKW erlaubt sein“: der letzte zerstört ihn (server/fahren.mjs plattmachen)
function aushalten(g, rnd) { g.aushalten = { n: 0, max: LKW_TREFFER[0] + Math.floor(rnd() * (LKW_TREFFER[1] - LKW_TREFFER[0] + 1)) }; }

const wahl = (liste, rnd) => liste[Math.floor(rnd() * liste.length)];
export const pkt = (s, o) => pktText(o.x, o.z, rahmen(s.raum.welt.meta));

// Spieler der Bundeswehr (lebend, echte Spieler): die Auftragnehmer
export const bwSpieler = s => [...s.raum.lauf.values()].filter(l => !l.unten && !l.bot && (l.seite ?? SEITE.BW) !== SEITE.N);
const mitte = s => { const l = bwSpieler(s); if (!l.length) return null; return { x: l.reduce((a, p) => a + p.x, 0) / l.length, z: l.reduce((a, p) => a + p.z, 0) / l.length }; };
// 0.99.128 Spielt der Mensch nur per Bot-Modus, zählen am Auftragsort auch die Bots (sein Held bleibt ja zurück)
const dabei = s => { const m = bwSpieler(s); return m.some(l => l.botModus) ? [...s.raum.lauf.values()].filter(l => !l.unten && (l.seite ?? SEITE.BW) !== SEITE.N) : m; };
const innen = (s, o, r) => dabei(s).filter(l => Math.hypot(l.x - o.x, l.z - o.z) <= r);
// Funk an die Seite Bundeswehr (und Beobachter ohne Seite)
export const PANZER_AUSSTATTUNG = [['panzerfaust', 1], ['panzerfaust', 1], ['mun_rakete', 2]];
export function panzerfaeusteGeben(s) {
  const r = s.raum; if (!r.boden) return;
  for (const c of r.clients ?? []) {
    const l = r.lauf.get(c.sessionId); if (!l || (l.seite ?? SEITE.BW) !== SEITE.BW || l.afkBot) continue;
    PANZER_AUSSTATTUNG.forEach(([id, n], i) => { const w = (l.blick ?? 0) + Math.PI + (i - 1) * 0.5; r.boden.legeHin({ id, n, ...(id === 'panzerfaust' ? { mag: 1 } : {}) }, l.x + Math.sin(w) * 0.9, l.z + Math.cos(w) * 0.9, l.ebene ?? 0); });
  }
}
export function funk(s, text) { for (const c of s.raum.clients ?? []) if ((s.raum.lauf.get(c.sessionId)?.seite ?? SEITE.BW) !== SEITE.N) funkSenden(c, '📻 Funk: ' + text, null, 'auftrag', s.raum); }

// freier Platz im Freien: nicht blockiert, kein Haus, innerhalb der Kartengrenze
function frei(s, x, z, r = 2.5) {
  const k = s.raum.welt.kollision;
  return !(k.grenze && !k.grenze.innen(x, z)) && !k.blockiert(x, z, r) && (s.raum.welt.innen?.hausAn(x, z) ?? -1) < 0;
}
// 0.99.45 Paket B: echter Widerstand bei jedem Auftrag; ab Runde 2 (server/aufgaben.mjs) je Runde ein Mann mehr
export const WIDERSTAND = { zerstWache: [3, 6], btrNah: 250, btrNach: 150, haltenTrupps: 4, haltenQuer: 70, hinterhaltMitte: 0.5, gefWache: [5, 7], verstAb: [120, 170],
  beschTrupps: 3, konvoiHinterhalt: [3, 5] };   // Paket 4: höchstens so viele Angriffstrupps zugleich bei der PzH; Mann je Hinterhalt am Konvoiweg
const mehr = s => Math.max(0, (s.runde ?? 1) - 1);
// Paket 4: PzH beschützen – lage: m diesseits der Linie, nah: m von den Spielern, min: Haltezeit höchstens (min, sonst Einstellung auftragHalten),
// los: so nah muss ein Spieler, dann läuft die Zeit (spätestens nach warte s), erste/welle: s bis zur ersten bzw. zwischen den Wellen, rpg: Panzerschützen schießen auf die PzH
export const BESCHUETZEN = { lage: [80, 150], nah: [40, 300], min: 4, los: 60, warte: 90, erste: 12, welle: 35, rpg: { weit: 100, erst: [3, 6], pause: [12, 18] } };
// Paket 4: Konvoi – tempo m/s (Schritt- bis Kolonnentempo), begleit m: so nah muss ein Spieler der Bundeswehr an einem Lkw sein, sonst hält er; strecke m Fahrweg,
// start m von den Spielern, warte s ohne Begleitung → gescheitert, rpg: Panzerschützen im Hinterhalt (erst: s Zögern, wenn der Lkw in Reichweite kommt)
// 0.99.92 Gregor: Schrittgeschwindigkeit (1,4 m/s ≈ 5 km/h, vorher 3 m/s)
export const KONVOI = { tempo: 1.4, begleit: 40, strecke: [300, 650], start: [15, 90], warte: 150, lkw: KONVOI_LKW, rpg: { weit: 70, erst: [6, 10], pause: [14, 20] } };
const zufall = (rnd, [a, b]) => a + rnd() * (b - a);
const uhr = t => { const g = Math.max(0, Math.ceil(t)); return `${Math.floor(g / 60)}:${String(g % 60).padStart(2, '0')}`; };
// Panzerschützen (RPG) der Trupps `trupps` schießen auf das nächste der Fahrzeuge `ziele`, wenn es in Reichweite und zu sehen ist (die Gegner-KI jagt nur
// Panzer mit Bordwaffe, server/gegner_ki.mjs panzerJagd – PzH und Lkw wären sonst sicher). merk: Map Nr → nächster Schuss (s, raum.zombies.zeit)
function panzerschuetzen(s, trupps, ziele, R, merk) {
  const r = s.raum, zeit = r.zombies.zeit ?? 0, kol = r.welt.kollision;
  if (!trupps.length || !ziele.length) return 0; let n = 0;
  for (const z of r.gegner.soldaten(SEITE.N)) {
    if (!trupps.includes(z.trupp) || !(z.lp > 0) || (z.ebene ?? 0) !== 0) continue;
    const W = GEGNER_WAFFEN[GEGNER[z.soldat]?.waffe]; if (!W?.rakete || !raketenUebrig(z)) continue;   // 10.12. Raketen verschossen
    let f = null, d = R.weit; for (const g of ziele) { const e = Math.hypot(g.x - z.x, g.z - z.z); if (e < d && !g.platt) { d = e; f = g; } }
    if (!f || d < 10) continue;
    if (!merk.has(z.id)) { merk.set(z.id, zeit + zufall(s.rnd, R.erst)); continue; }   // erst anlegen
    if (zeit < merk.get(z.id)) continue;
    const rand = (f.kl ?? f.l ?? 6) / 2 + 1, px = f.x + (z.x - f.x) / d * rand, pz = f.z + (z.z - f.z) / d * rand;   // Sicht bis an die Wanne (das Fahrzeug selbst verdeckt nicht)
    if (!kol.sichtfrei(z.x, z.z, px, pz, 0)) continue;
    merk.set(z.id, zeit + zufall(s.rnd, R.pause)); z.blick = Math.atan2(f.x - z.x, f.z - z.z);
    r.zombies.feindRakete?.(z, { x: f.x, z: f.z, ebene: 0 }, W.rakete); n++;
  }
  return n;
}
const panzerungRest = (s, g) => (g.platt ? 0 : Math.max(0, Math.ceil(100 * (1 - (s.raum.kriegswaffen?.schaden.get(g) ?? 0) / PANZERUNG.pzh.lp))));
// PzH 2000 aus dem Vorrat (server/drohne.mjs zielSetzen) an einen Straßenknoten diesseits der Linie stellen, bemannt (hält die Stellung)
// 0.99.115 Vorrat: je 4 PzH und Reserve-Skyranger. Ist keines mehr frei, kommt eines aus einem früheren Auftrag zurück (nicht besetzt, kein Spieler daneben).
function vorrat(s, art) {
  const r = s.raum, passt = g => g.art === art && g.nr !== undefined;
  const neu = r.fahr.liste.find(g => passt(g) && !g.schema && !g.platt); if (neu) return neu;
  const belegt = new Set(s.offene().flatMap(a => [a.d.fz, a.d.sky]));
  const alt = r.fahr.liste.find(g => passt(g) && g.auftrag && !belegt.has(g) && !g.insassen.length && [...r.lauf.values()].every(l => Math.hypot(l.x - g.x, l.z - g.z) > 60));
  if (!alt) return null;
  r.kolonnen?.absteigen(alt); r.fahr.postenZurueck(f => f === alt); return alt;
}
function pzhAufstellen(s) {
  const r = s.raum, fahr = r.fahr, c = mitte(s); if (!c || !fahr) return null;
  const f = vorrat(s, 'pzh'); if (!f) return null;
  const netz = fahrNetz(r.welt), fr = r.gegner.front, kol = r.welt.kollision, alle = [...r.lauf.values()], B = BESCHUETZEN;
  for (const weit of [1, 1.6]) {
    const kand = netz.knoten.filter(k => { const j = -jenseits(fr, k), d = Math.hypot(k.x - c.x, k.z - c.z); return !k.zufahrt && j >= B.lage[0] / weit && j <= B.lage[1] * weit && d >= B.nah[0] && d <= B.nah[1] * weit; });
    for (let v = 0; v < 160 && kand.length; v++) {
      const k = wahl(kand, s.rnd), nb = netz.knoten[[...k.nach.keys()][v % Math.max(1, k.nach.size)]], w = nb ? Math.atan2(nb.x - k.x, nb.z - k.z) + (v % 2) * Math.PI : s.rnd() * Math.PI * 2;
      if (!fahrzeugFrei(kol, 'pzh', f.k, k.x, k.z, w, false, 0, true) || alle.some(p => Math.hypot(p.x - k.x, p.z - k.z) < 9) || fahr.liste.some(g => g !== f && g.x < 1e5 && Math.hypot(g.x - k.x, g.z - k.z) < 9)) continue;
      const g = fahr.postenFreigeben(f.nr, k.x, k.z, w, w); if (!g) return null;
      g.klasse = null; g.auftrag = true; r.kolonnen?.bemannen(g, SEITE.BW, true);
      return g;
    }
  }
  return null;
}
// Konvoi: Lkw der Bundeswehr (Unimog zuerst) und ein Fahrweg von nahe den Spielern zu einem Knoten diesseits der Linie (ganz diesseits)
function konvoiWeg(s) {
  const r = s.raum, c = mitte(s); if (!c) return null;
  const netz = fahrNetz(r.welt), fr = r.gegner.front, alle = [...r.lauf.values()], K = KONVOI;
  const starts = netz.knoten.filter(k => { const d = Math.hypot(k.x - c.x, k.z - c.z); return !k.zufahrt && d >= K.start[0] && d <= K.start[1] && jenseits(fr, k) < -30 && alle.every(q => Math.hypot(q.x - k.x, q.z - k.z) > 10); });
  for (let v = 0; v < 10 && starts.length; v++) {
    const st = wahl(starts, s.rnd), { dist, vor } = wegeZu(netz, st);
    const enden = netz.knoten.filter(k => !k.zufahrt && dist[k.i] >= K.strecke[0] && dist[k.i] <= K.strecke[1] && jenseits(fr, k) < -30 && jenseits(fr, k) > -320);
    for (let u = 0; u < 6 && enden.length; u++) {
      const e = wahl(enden, s.rnd), pkte = []; let ok = true;
      for (let i = e.i; i >= 0; i = vor[i]) { const k = netz.knoten[i]; if (jenseits(fr, k) > -15) { ok = false; break; } pkte.push([k.x, k.z]); }
      if (!ok) continue;
      const bahn = bahnVon(pkte.reverse()); if (bahn.lang >= K.strecke[0] * 0.8) return { bahn, ziel: { x: e.x, z: e.z } };
    }
  }
  return null;
}
function konvoiLoslassen(K) {
  for (const g of K?.glieder ?? []) { if (g.kolonne?.K === K) { g.kolonne = null; g.kz = null; } g.v = 0; delete g.aushalten; if (!g.platt) g.klasse = FAHRKLASSE[g.art] ?? null; }
}
// Trupp der Seite N von jenseits der Linie gegen den Ort (Marschziel t.punkt); quer: seitlicher Versatz entlang der Linie (m)
function angriffsTrupp(s, ort, n, quer = 0, [ab, bis] = [110, 170]) {
  const r = s.raum, f = r.gegner.front;
  for (let v = 0; v < 40; v++) {
    const w = s.rnd() * Math.PI * 2, e = ab + s.rnd() * (bis - ab);   // ab dem 20. Versuch ringsum (Ziel nahe am feindlichen Kartenrand)
    const o = v < 20 ? frontPunkt(f, frontLage(f, ort) + ab + s.rnd() * (bis - ab) + v, frontQuer(f, ort) + quer + (s.rnd() - 0.5) * (40 + v * 3)) : { x: ort.x + Math.sin(w) * e, z: ort.z + Math.cos(w) * e };
    if (!frei(s, o.x, o.z, 1.5) || bwSpieler(s).some(q => Math.hypot(q.x - o.x, q.z - o.z) < 70)) continue;
    if (!r.gegner.trupp(r.gegner.spieler(SEITE.N), n, 0, false, false, SEITE.N, o)) continue;
    const t = r.gegner.trupps.at(-1); t.punkt = ort; return t;
  }
  return null;
}
// Trupp im Hinterhalt an einem festen Ort (lauert, schießt erst aus der Nähe)
function hinterhaltAn(s, o, n) {
  const r = s.raum; if (!r.gegner.trupp(r.gegner.spieler(SEITE.N), n, 0, true, false, SEITE.N, o)) return null;
  return r.gegner.trupps.at(-1);
}
const lebend = (s, t) => (t ? s.raum.gegner.soldaten(SEITE.N).filter(z => z.trupp === t && !z.tot && z.lp > 0).length : 0);

// Punkt im Abstand [min, max] von den Spielern; seite: -1 eigene Seite der Linie (Hinterland), +1 Feindgebiet; opt.nichtVor: nicht weiter zum Feind als die Spieler
function punktSuchen(s, [min, max], seite, opt = {}) {
  const c = mitte(s); if (!c) return null; const f = s.raum.gegner.front, rnd = s.rnd;
  for (let v = 0; v < 400; v++) {
    const w = rnd() * Math.PI * 2, d = v < 160 ? min + rnd() * (max - min) : min * 0.6 + rnd() * (max * 1.4 - min * 0.6), p = { x: c.x + Math.sin(w) * d, z: c.z + Math.cos(w) * d }, j = jenseits(f, p);   // ab dem 160. Versuch weiter gefasst
    if (seite < 0 ? j > -25 : j < 40) continue;
    if (opt.nichtVor && frontLage(f, p) > frontLage(f, c) + 60) continue;
    if (frei(s, p.x, p.z, opt.frei ?? 4)) return p;
  }
  return null;
}
// Straßenknoten als Ziel (für den LKW): Hinterland, 110–330 m von den Spielern
function knotenSuchen(s) {
  const c = mitte(s); if (!c) return null; const netz = fahrNetz(s.raum.welt), f = s.raum.gegner.front;
  const kand = netz.knoten.filter(k => !k.zufahrt && jenseits(f, k) < -30 && jenseits(f, k) > -320 && Math.hypot(k.x - c.x, k.z - c.z) >= 110 && Math.hypot(k.x - c.x, k.z - c.z) <= 330 && frei(s, k.x, k.z, 3));
  return kand.length ? wahl(kand, s.rnd) : null;
}

// ---------- Nachschub-LKW ----------
// Ein Lkw der Bundeswehr (Unimog, sonst Lieferwagen) wird 200–600 m hinten auf die Straße gestellt und fährt als Pseudo-Kolonne (server/kolonne.mjs fahre) zum Punkt
function lkwStarten(s, ziel) {
  const r = s.raum, fahr = r.fahr; if (!fahr) return null;
  const f = LKW_ARTEN.map(a => fahr.liste.find(g => g.art === a && !g.platt && !g.insassen.length && !g.kolonne && !g.stuetz && g.x < 1e5 && g.nr === undefined)).find(Boolean); if (!f) return null;
  const netz = fahrNetz(r.welt), ende = naechsterKnoten(netz, ziel.x, ziel.z); if (!ende || Math.hypot(ende.x - ziel.x, ende.z - ziel.z) > 60) return null;
  const { dist, vor } = wegeZu(netz, ende), alle = [...r.lauf.values()], fr = r.gegner.front;
  const kand = netz.knoten.filter(k => !k.zufahrt && dist[k.i] >= 180 && dist[k.i] <= 600 && jenseits(fr, k) < -20 && alle.every(q => Math.hypot(q.x - k.x, q.z - k.z) > 70));
  for (let v = 0; v < 24 && kand.length; v++) {   // 0.99.45: 24 Versuche (mit 8 fand sich manchmal keine Bahn)
    const st = wahl(kand, s.rnd), pkte = []; for (let i = st.i; i >= 0; i = vor[i]) pkte.push([netz.knoten[i].x, netz.knoten[i].z]);
    const bahn = bahnVon(pkte); if (bahn.lang < 60) continue;
    const K = { nr: -1, seite: SEITE.BW, bahn, s: 0, v: LKW_TEMPO, phase: 'auftrag', glieder: [f], ziel: null, ruhe: 0, steht: 0, abgesessen: true, vorruecken: false };
    const w = Math.atan2(bahn.p[1][0] - bahn.p[0][0], bahn.p[1][1] - bahn.p[0][1]);
    if (!fahr.hinstellen(f, bahn.p[0][0], bahn.p[0][1], w)) return null;
    Object.assign(f, { klasse: null, kolonne: { K, i: 0 } });   // ohne Klasse kein Einsteigen während der Fahrt
    aushalten(f, s.rnd); r.kolonnen?.mitfahren(K);
    return { f, K, t: 0 };
  }
  return null;
}
function lkwSchritt(l, dt) {
  const { f, K } = l; l.t += dt;
  if (f.platt) return 'weg';   // K.s schiebt server/kolonne.mjs weiterschieben jeden Takt vor
  return K.s >= K.bahn.lang - 0.5 || l.t > LKW_MAX_S ? 'da' : null;
}
function lkwEnde(l) {
  if (!l) return;
  const { f } = l; if (f.kolonne?.K === l.K) { f.kolonne = null; f.kz = null; } f.v = 0; delete f.aushalten; if (!f.platt) f.klasse = FAHRKLASSE[f.art] ?? null;
}
// Nachschub vom Lkw (bzw. vom Punkt) abladen: Dinge in einem Ring auf den Boden
function abladen(s, o, faktor) {
  const r = s.raum; let i = 0; const liste = [];
  for (const [id, n] of NACHSCHUB) {
    const m = Math.max(0, Math.round(n * faktor)); if (!m) continue;
    const f = fund(id, s.rnd); if (!f) continue; liste.push({ ...f, n: f.n === 1 && n > 1 ? m : Math.max(1, Math.round(f.n * m / n)) });
  }
  for (const it of liste) { const w = i++ / Math.max(1, liste.length) * Math.PI * 2; r.boden.legeHin(it, o.x + Math.sin(w) * 2.6, o.z + Math.cos(w) * 2.6, 0); }
  return liste;
}

export const AUFTRAEGE = {
  // ---- a) Zerstören ----
  zerstoeren: {
    sym: '💥', wert: 3,
    neu: (s, rnd) => {
      const r = s.raum, offen = new Set(s.offene().map(a => a.d.fz).filter(Boolean)), c = mitte(s); if (!c) return null;
      const istZiel = g => ZIELARTEN.includes(g.art) && zielSeite(g.art) === SEITE.N && ARTIKEL[g.art] && !g.platt && g.x < 1e5 && (!g.kolonne || g.kolonne.K.einzel) && !offen.has(g);
      let kand = r.fahr.liste.filter(istZiel);
      if (!kand.length) for (const art of ['t80', 'btr82', 'buk', 'kamaz', 'grad']) { if (r.drohnen.zielSetzen(art)) { kand = r.fahr.liste.filter(istZiel); if (kand.length) break; } }   // alle weg: ein neues Ziel jenseits der Linie aufstellen
      if (!kand.length) return null;
      const nah = kand.filter(g => { const d = Math.hypot(g.x - c.x, g.z - c.z); return d >= 100 && d <= 800; }), g = wahl(nah.length ? nah : kand, rnd);
      // 0.99.45 das Ziel ist gesichert: 3–6 Mann liegen in der Nähe auf der Lauer; später kommt ein Schützenpanzer dazu
      const [w0, w1] = WIDERSTAND.zerstWache, n = w0 + Math.floor(rnd() * (w1 - w0 + 1)) + mehr(s), wache = hinterhaltAn(s, { x: g.x + 5, z: g.z + 3 }, n);
      return { fz: g, art: g.art, ort: { x: g.x, z: g.z }, wache, wachen: wache ? lebend(s, wache) : 0, t: 0, btr: null };
    },
    ziel: () => 1,
    text: (d, z, s) => `Zerstört ${ARTIKEL[d.art]} an ${pkt(s, d.ort)}`,
    stand: d => (d.fz.platt ? 1 : 0),
    schritt: (d, s) => {
      if (!d.fz.platt && d.fz.x < 1e5 && (Math.abs(d.fz.x - d.ort.x) > 4 || Math.abs(d.fz.z - d.ort.z) > 4)) d.ort = { x: d.fz.x, z: d.fz.z };   // das Ziel rückt vor: Marke und Punkt folgen
      d.t = (d.t ?? 0) + (s.dt ?? 0);
      if (d.btr === null && !d.fz.platt && (d.t > WIDERSTAND.btrNach || innen(s, d.ort, WIDERSTAND.btrNah).length)) {   // 0.99.45 Verstärkung: ein BTR-82 fährt beim Ziel auf
        d.btr = s.raum.drohnen?.zielSetzen?.('btr82', d.ort) || false;
        if (d.btr) funk(s, `Feindmeldung: Schützenpanzer verstärkt die Sicherung an ${pkt(s, d.ort)}! Ende.`);
      }
    },
    // 0.99.12 Gregor: Für den Panzer-Auftrag bekommt jeder Spieler der Bundeswehr 2 Panzerfäuste und Geschosse (liegen bei ihm am Boden)
    start: (d, s) => { panzerfaeusteGeben(s); funk(s, d.wachen ? `Neuer Auftrag: Zerstört ${ARTIKEL[d.art]} an ${pkt(s, d.ort)}. Gesichert von etwa ${d.wachen} Mann. Zwei Panzerfäuste liegen bei euch bereit. Ende.` : `Neuer Auftrag: Zerstört ${ARTIKEL[d.art]} an ${pkt(s, d.ort)}. Zwei Panzerfäuste liegen bei euch bereit. Ende.`); },
  },

  // ---- b) Verschanzen / Durchhalten ----
  halten: {
    sym: '🛡️', wert: 4, boden: true,
    neu: (s, rnd) => {
      const p = knotenSuchen(s) ?? punktSuchen(s, [90, 260], -1, { frei: 5 }); if (!p) return null;
      const min = Math.max(1, Number(s.einst.truppen?.auftragHalten) || 4);
      return { ort: { x: p.x, z: p.z }, soll: Math.round(min * 60), t: 0, leer: 0, phase: 'halten', welle: ANGRIFF_ERSTER_S, trupps: [], lkw: null, entladen: false, halb: false };
    },
    ziel: d => d.soll,
    text: (d, z, s) => d.phase === 'lkw' ? `Nachschub-LKW rollt an – haltet ${pkt(s, d.ort)}` : `Haltet ${pkt(s, d.ort)} – Nachschub kommt`,
    stand: d => Math.floor(d.t),
    extra: d => ({ r: HALTEN_R }),
    start: (d, s) => funk(s, `Neuer Auftrag: Haltet ${pkt(s, d.ort)} (${Math.round(d.soll / 60 * 10) / 10} min) – Nachschub kommt. Ende.`),
    schritt: (d, s) => {
      const dt = s.dt, r = s.raum, da = innen(s, d.ort, HALTEN_R).length > 0;
      if (d.phase === 'halten') {
        if (da) { d.t = Math.min(d.soll, d.t + dt); d.leer = 0; } else if ((d.leer += dt) > HALTEN_LEER_S) { d.fehl = 'Niemand hält den Punkt mehr'; return; }
        if (!d.halb && d.t >= d.soll / 2) { d.halb = true; funk(s, `Halbzeit an ${pkt(s, d.ort)}. Haltet durch! Ende.`); }
        // Gegner greifen den Punkt an: alle ANGRIFF_S s; 0.99.45 zwei Trupps zugleich aus zwei Richtungen (links und rechts entlang der Linie), bis zu 4 Trupps, je einer stärker
        if (da && (d.welle -= dt) <= 0) {
          d.welle = ANGRIFF_S; d.trupps = d.trupps.filter(t => r.gegner.soldaten(SEITE.N).some(z => z.trupp === t));
          if (d.trupps.length < WIDERSTAND.haltenTrupps) {
            const n = r.einst.truppen.trupp + 1 + mehr(s), seite = s.rnd() < 0.5 ? 1 : -1; let neu = 0;
            for (const q of [seite * WIDERSTAND.haltenQuer, -seite * WIDERSTAND.haltenQuer]) { if (d.trupps.length >= WIDERSTAND.haltenTrupps) break; const t = angriffsTrupp(s, d.ort, n, q); if (t) { d.trupps.push(t); neu++; } }
            if (neu) funk(s, neu > 1 ? `Feindmeldung: Infanterie greift ${pkt(s, d.ort)} von zwei Seiten an! Ende.` : `Feindmeldung: Infanterie greift ${pkt(s, d.ort)} an! Ende.`);
          }
        }
        if (d.t >= d.soll) {
          d.phase = 'lkw'; for (const t of d.trupps) t.punkt = null;
          d.lkw = lkwStarten(s, d.ort);
          funk(s, d.lkw ? `Nachschub-LKW unterwegs zu ${pkt(s, d.ort)}. Haltet die Stellung bis er da ist! Ende.` : `Nachschub wird abgeworfen bei ${pkt(s, d.ort)}. Ende.`);
          if (!d.lkw) AUFTRAEGE.halten.entladen(d, s);
        }
      } else if (d.phase === 'lkw' && d.lkw && !d.entladen) {
        const e = lkwSchritt(d.lkw, dt);
        if (e === 'da') { AUFTRAEGE.halten.entladen(d, s, d.lkw.f); lkwEnde(d.lkw); }
        else if (e === 'weg') { AUFTRAEGE.halten.entladen(d, s); lkwEnde(d.lkw); }
      }
    },
    entladen: (d, s, f = null) => {
      if (d.entladen) return; d.entladen = true;
      const o = f ? { x: f.x - Math.sin(f.w) * 3.5, z: f.z - Math.cos(f.w) * 3.5 } : d.ort, liste = abladen(s, o, Number(s.einst.aufgabenBelohnung) || 0);
      d.abgeladen = liste;
      funk(s, `Nachschub ist da bei ${pkt(s, d.ort)}${liste.length ? ': liegt am Boden bereit' : ''}. Ende.`);
    },
    bereit: (d, s) => { if (!d.entladen && d.erzwungen) AUFTRAEGE.halten.entladen(d, s); return d.entladen; },
    aufraeumen: d => { for (const t of d.trupps ?? []) t.punkt = null; lkwEnde(d.lkw); },
  },

  // ---- 13.12. Verbandsplatz in der Tiefgarage sichern (nur Welt Geretsried) ----
  verbandsplatz: {
    sym: '⛑️', wert: 4, boden: true,
    neu: s => {
      const r = s.raum, S = r.sanitaet; if (!r.welt.kollision.tg || !S?.platz || S.platz.eb) return null;
      const p = sanTiefgarage(), m = sanMitte(p), c = mitte(s); if (!c || Math.hypot(c.x - m.x, c.z - m.z) > VERBAND.nah) return null;
      const rampe = TG.rampen.map(q => ({ x: q.oben[0], z: q.oben[1] })).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0];
      return { ort: { x: m.x, z: m.z, e: UG }, alt: { ...S.platz }, platz: p, rampe, soll: VERBAND.halten, t: 0, leer: 0, phase: 'halten', welle: VERBAND.ersteWelle, trupps: [], lkw: null, entladen: false, halb: false, nah: 0 };
    },
    ziel: d => d.soll,
    text: d => d.phase === 'lkw' ? 'Lkw holt die Verwundeten – haltet den Verbandsplatz' : 'Sichert den Verbandsplatz in der Tiefgarage',
    stand: d => Math.floor(d.t),
    extra: () => ({ r: VERBAND.r }),
    start: (d, s) => {
      const r = s.raum, a = d.alt, h = (x, z) => r.welt.gelaende.hoeheAn(x, z, 0);
      for (const [l, q] of [[0, 0], [9, 2]]) { const x = a.x + Math.sin(a.w) * l + Math.cos(a.w) * q, z = a.z + Math.cos(a.w) * l - Math.sin(a.w) * q; r.einschlaege?.ausloesen(x, h(x, z), z, 2); }   // die Drohnentreffer an der alten Stelle
      r.sanitaet.verlegen(d.platz);
      funk(s, `Achtung! Feindliche Drohnen haben die Sanitätsstelle getroffen. Die Verwundeten sind in die Tiefgarage verlegt, ${pkt(s, d.ort)}. Ein feindlicher Stoßtrupp sucht sie – sichert den Verbandsplatz, bis der Lkw sie abholt! Ende.`);
    },
    schritt: (d, s) => {
      const dt = s.dt, r = s.raum, unten = l => (l.ebene ?? 0) === UG;
      const da = innen(s, d.ort, VERBAND.r).some(unten);
      // überrannt: Feinde an den Betten
      const feindNah = r.gegner.soldaten(SEITE.N).some(z => !z.tot && z.lp > 0 && (z.ebene ?? 0) === UG && Math.hypot(z.x - d.ort.x, z.z - d.ort.z) < VERBAND.ueberrannt[0]);
      if (feindNah) { if ((d.nah += dt) > VERBAND.ueberrannt[1]) { d.fehl = 'Der Verbandsplatz ist überrannt'; return; } } else d.nah = 0;
      if (d.phase === 'halten') {
        if (da) { d.t = Math.min(d.soll, d.t + dt); d.leer = 0; } else if ((d.leer += dt) > HALTEN_LEER_S * 2) { d.fehl = 'Niemand sichert den Verbandsplatz'; return; }
        if (!d.halb && d.t >= d.soll / 2) { d.halb = true; funk(s, 'Halbzeit am Verbandsplatz. Haltet durch, der Lkw ist bald unterwegs! Ende.'); }
        if ((d.welle -= dt) <= 0) {
          d.welle = VERBAND.welle; d.trupps = d.trupps.filter(t => r.gegner.soldaten(SEITE.N).some(z => z.trupp === t));
          if (d.trupps.length < 3) {
            const t = angriffsTrupp(s, d.ort, r.einst.truppen.trupp + 1 + mehr(s), (s.rnd() - 0.5) * 80, [140, 220]);
            if (t) { d.trupps.push(t); funk(s, 'Feindmeldung: Ein Stoßtrupp dringt in die Tiefgarage ein! Ende.'); }
          }
        }
        if (d.t >= d.soll) {
          d.phase = 'lkw'; d.lkw = lkwStarten(s, d.rampe);
          funk(s, d.lkw ? `Lkw unterwegs zur Rampe bei ${pkt(s, d.rampe)}. Er holt die Verwundeten. Haltet, bis er da ist! Ende.` : 'Die Verwundeten werden über die Rampe abtransportiert. Gut gemacht! Ende.');
          if (!d.lkw) AUFTRAEGE.verbandsplatz.entladen(d, s);
        }
      } else if (d.phase === 'lkw' && d.lkw && !d.entladen) {
        const e = lkwSchritt(d.lkw, dt);
        if (e === 'da') { AUFTRAEGE.verbandsplatz.entladen(d, s, d.lkw.f); lkwEnde(d.lkw); }
        else if (e === 'weg') { AUFTRAEGE.verbandsplatz.entladen(d, s); lkwEnde(d.lkw); }
      }
    },
    entladen: (d, s, f = null) => {
      if (d.entladen) return; d.entladen = true;
      const o = f ? { x: f.x - Math.sin(f.w) * 3.5, z: f.z - Math.cos(f.w) * 3.5 } : d.rampe, liste = abladen(s, o, Number(s.einst.aufgabenBelohnung) || 0);
      d.abgeladen = liste; for (const t of d.trupps) t.punkt = null;
      funk(s, `Die Verwundeten sind verladen. Danke! Nachschub liegt oben an der Rampe bei ${pkt(s, d.rampe)}. Ende.`);
    },
    bereit: (d, s) => { if (!d.entladen && d.erzwungen) AUFTRAEGE.verbandsplatz.entladen(d, s); return d.entladen; },
    aufraeumen: d => { for (const t of d.trupps ?? []) t.punkt = null; lkwEnde(d.lkw); },
  },

  // ---- c) Abholpunkt erreichen ----
  abholen: {
    sym: '🚁', wert: 3,
    neu: (s, rnd) => {
      const p = punktSuchen(s, [250, 500], -1, { nichtVor: true, frei: 8 }); if (!p) return null;
      // 0.99.45 Hinterhalt: am Abholpunkt oder auf halbem Weg dorthin (versickerte Feindkräfte), ohne Ansage
      const c = mitte(s), unterwegs = c && rnd() < WIDERSTAND.hinterhaltMitte;
      let o = unterwegs ? { x: (c.x + p.x) / 2, z: (c.z + p.z) / 2 } : { x: p.x + 12, z: p.z - 8 };
      for (let v = 0; v < 12 && !frei(s, o.x, o.z, 2); v++) o = { x: o.x + (rnd() - 0.5) * 20, z: o.z + (rnd() - 0.5) * 20 };
      const hinterhalt = frei(s, o.x, o.z, 2) ? hinterhaltAn(s, o, 3 + Math.floor(rnd() * 3) + mehr(s)) : null;
      return { ort: { x: p.x, z: p.z }, n: 0, hinterhalt, unterwegs };
    },
    ziel: () => 1,
    text: (d, z, s) => `Erreicht den Abholpunkt ${pkt(s, d.ort)}`,
    stand: d => d.n,
    start: (d, s) => funk(s, `Neuer Auftrag: Erreicht den Abholpunkt ${pkt(s, d.ort)}. Ende.`),
    // 13.12. Gregor: Am Abholpunkt holt der NH90 (server/hubschrauber.mjs abholen) oder der Transport-Unimog (server/lkwtransport.mjs abholen) ab, im Wechsel
    // (kann der eine nicht, kommt der andere), und bringt alle zum Safehouse – erst dann ist der Auftrag erfüllt. Keiner frei → wie bisher: Ankommen genügt.
    schritt: (d, s) => {
      const alle = bwSpieler(s), T = { heli: s.raum.heli, lkw: s.raum.lkw };
      if (d.ruf) {
        const M = T[d.ruf.mit]; if ((M?.abgeholt ?? 0) > d.ruf.vorher) { d.n = 1; return; }
        const aktiv = d.ruf.mit === 'heli' ? M?.h?.abhol : M?.t?.abhol;
        if (!aktiv) { d.ruf = null; d.rufe = (d.rufe ?? 0) + 1; if (d.rufe >= 2) d.fehl = 'Die Abholung wurde verpasst'; }   // leer zurück oder abgeschossen: noch einmal rufen
        return;
      }
      if (!(alle.length && innen(s, d.ort, ABHOLEN_R).length >= Math.ceil(alle.length / 2))) return;
      const reihe = d.mittel ? [d.mittel] : (s.abholWechsel = !s.abholWechsel) ? ['heli', 'lkw'] : ['lkw', 'heli'];
      for (const mit of reihe) {
        const M = T[mit], vorher = M?.abgeholt ?? 0;
        if (M?.abholen(d.ort, pkt(s, d.ort))) { d.ruf = { vorher, mit }; funk(s, `Gut gemacht, ihr seid am Abholpunkt ${pkt(s, d.ort)}. ${mit === 'heli' ? 'Ein NH90' : 'Der Transport-Lkw'} ist unterwegs zu euch. Ende.`); return; }
      }
      d.n = 1;
    },
  },

  // ---- d) Gefangene retten ----
  gefangene: {
    sym: '🪢', wert: 4,
    neu: (s, rnd) => {
      const p = punktSuchen(s, [250, 500], 1, { frei: 6 }); if (!p) return null;
      const r = s.raum, zs = r.zombies, k = r.welt.kollision, soll = 2 + Math.floor(rnd() * 3), arten = [...artenMit(SEITE.BW, 'gewehr'), ...artenMit(SEITE.BW, 'gewehr')], gef = [];
      for (let v = 0; v < 60 && gef.length < soll; v++) {
        const w = rnd() * Math.PI * 2, d = 1.5 + rnd() * 2.5, x = p.x + Math.sin(w) * d, z = p.z + Math.cos(w) * d;
        if (k.blockiert(x, z, 0.5) || gef.some(g => Math.hypot(g.x - x, g.z - z) < 1.3)) continue;
        const z0 = zs.spawn(x, z, ZOMBIE_TYPEN.indexOf(wahl(arten, rnd)), 0, {}, 0);
        Object.assign(z0, { puppe: true, gefangen: true, unbewaffnet: true, geduckt: true, seite: SEITE.BW, blick: Math.atan2(p.x - x, p.z - z) + Math.PI, lp: 100 }); gef.push(z0);
      }
      if (gef.length < 2) { for (const g of gef) zs.liste.delete(g.id); return null; }
      const [g0, g1] = WIDERSTAND.gefWache, wachen = g0 + Math.floor(rnd() * (g1 - g0 + 1)) + mehr(s);   // 0.99.45: 5–7 Mann (vorher 3–5), ein Hinterhalt um die Gefangenen
      const n = r.gegner.trupp(r.gegner.spieler(SEITE.N), wachen, 0, true, false, SEITE.N, { x: p.x + 5, z: p.z + 2 }), t = n ? r.gegner.trupps.at(-1) : null;
      const d = { ort: { x: p.x, z: p.z }, gef, anzahl: gef.length, frei: 0, wachen: t, wachenZahl: n, wachenStart: t ? lebend(s, t) : 0, alarm: false };
      d.wachenZahl += gefangenWachen(r, d, rnd).length;   // 0.99.0 zwei Wachen mit Gewehr im Anschlag direkt bei den Gefangenen (server/gefangenenwache.mjs)
      return d;
    },
    ziel: d => d.frei + d.gef.filter(z => z.gefangen && !z.tot && z.lp > 0).length,
    text: (d, z, s) => `Befreit die gefangenen Kameraden bei ${pkt(s, d.ort)}`,
    stand: d => d.frei,
    extra: d => ({ gef: d.gef.filter(z => z.gefangen && !z.tot && z.lp > 0).map(z => [Math.round(z.x * 10) / 10, Math.round(z.z * 10) / 10, Number(z.id)]) }),
    start: (d, s) => funk(s, `Neuer Auftrag: ${d.anzahl} Kameraden in Gefangenschaft bei ${pkt(s, d.ort)}, bewacht von ${d.wachenZahl} Mann. Befreit sie! Ende.`),
    schritt: (d, s) => {
      if (!d.gef.some(z => z.gefangen && !z.tot && z.lp > 0) && !d.frei) { d.fehl = 'Die Gefangenen sind gefallen'; return; }
      // 0.99.45 Alarm: fällt eine Wache, greift eine an oder wird ein Gefangener befreit, rückt Verstärkung von jenseits der Linie an
      if (!d.alarm && (d.frei || (d.wachen && (lebend(s, d.wachen) < d.wachenStart || s.raum.gegner.soldaten(SEITE.N).some(z => z.trupp === d.wachen && z.ziel))))) {
        d.alarm = true; const t = angriffsTrupp(s, d.ort, s.raum.einst.truppen.trupp + mehr(s), 0, WIDERSTAND.verstAb);
        if (t) funk(s, `Feindmeldung: Alarm bei ${pkt(s, d.ort)} – feindliche Verstärkung rückt an! Ende.`);
      }
    },
    // E gehalten ~3 s bei einem Gefangenen: er wird Soldat der Bundeswehr und folgt dem Befreier (server/gegner.mjs befehl: Trupp mit begleit)
    befreit: (d, s, sid, id) => {
      const z = d.gef.find(q => q.id === id && q.gefangen && !q.tot); if (!z) return false;
      const r = s.raum, t = { ziel: null, art: 'angriff', seit: r.zombies.zeit, seite: SEITE.BW, begleit: sid, start: 1 };
      Object.assign(z, { gefangen: false, geduckt: false, trupp: t }); delete z.puppe; z.lp = z.lpMax = r.einst.truppen.lp;
      r.gegner.trupps.push(t); r.gegner.befehl(t, r.gegner.spieler(SEITE.BW));
      waffeHolen(r, z);   // 0.98.8 Gregor: Gefangene ohne Waffe – nach der Befreiung nimmt er sich gleich eine (server/waffeholen.mjs)
      d.frei++; return true;
    },
    aufraeumen: (d, s) => { gefangenWachenEnde(d); for (const z of d.gef ?? []) if (z.gefangen) { s.raum.zombies.liste.delete(z.id); } },
  },

  // ---- e) 0.99.47 Paket D: besetzte Großhalle durchsuchen, einnehmen und halten (server/grosshallen.mjs) ----
  // Fortschritt 0…100: bis 50 nach Anteil der ausgeschalteten Besatzung; sind alle gefallen und ist ein Soldat in der Halle, beginnt das Halten (HALLE_HALTEN s, Gegenangriff)
  halle: {
    sym: '🏭', wert: 5,
    neu: s => {
      const G = s.raum.grosshallen, belegt = (s.liste ?? []).filter(a => a.art === 'halle' && !a.ok).map(a => a.d.H), H = G?.frei(belegt)[0]; if (!H) return null;
      return { H, ort: { x: H.ort.x, z: H.ort.z }, start: H.rest, phase: 'einnehmen', t: 0, leer: 0, welle: 20, trupps: [] };
    },
    ziel: () => 100,
    text: (d, z, s) => d.phase === 'halten' ? `Haltet die Halle bei ${pkt(s, d.ort)}` : `Nehmt die Halle bei ${pkt(s, d.ort)} ein`,
    stand: d => d.phase === 'halten' ? 50 + Math.floor(50 * d.t / HALLE_HALTEN) : Math.floor(50 * (1 - d.H.rest / Math.max(1, d.start))),
    start: (d, s) => funk(s, `Neuer Auftrag: Der Feind hat sich in der Halle bei ${pkt(s, d.ort)} festgesetzt, etwa ${d.start} Mann, auch oben auf der Galerie. Durchsucht die Halle, schaltet die Besatzung aus und haltet sie! Ende.`),
    schritt: (d, s) => {
      const G = s.raum.grosshallen, H = d.H, da = G.drinnen(H).length > 0, r = s.raum;
      if (d.phase === 'einnehmen') {
        if (H.rest > 0 || !da) return;
        d.phase = 'halten'; funk(s, `Halle bei ${pkt(s, d.ort)} genommen. Haltet sie – der Feind wird angreifen! Ende.`); return;
      }
      if (da) { d.t = Math.min(HALLE_HALTEN, d.t + s.dt); d.leer = 0; } else if ((d.leer += s.dt) > HALTEN_LEER_S) { d.fehl = 'Niemand hält die Halle mehr'; return; }
      if ((d.welle -= s.dt) <= 0 && d.trupps.length < 2) {
        d.welle = 45; const t = angriffsTrupp(s, d.ort, r.einst.truppen.trupp + 1 + mehr(s), (s.rnd() - 0.5) * 80);
        if (t) { d.trupps.push(t); funk(s, `Feindmeldung: Infanterie greift die Halle bei ${pkt(s, d.ort)} an! Ende.`); }
      }
    },
    aufraeumen: d => { for (const t of d.trupps ?? []) t.punkt = null; },
  },

  // ---- f) Paket 4: PzH beschützen ----
  // Phase 'anfahrt' bis ein Spieler der Bundeswehr in BESCHUETZEN.los m ist (spätestens nach .warte s), dann läuft die Zeit; Wellen von jenseits der Linie, je Trupp
  // mindestens 4 Mann (damit ein Panzerschütze dabei ist, server/gegner.mjs trupp). PzH zerstört → gescheitert. Die PzH bleibt danach stehen (bemannt).
  beschuetzen: {
    sym: '🪖', wert: 4,
    neu: s => {
      const g = pzhAufstellen(s); if (!g) return null;
      const min = Math.min(BESCHUETZEN.min, Math.max(1, Number(s.einst.truppen?.auftragHalten) || BESCHUETZEN.min));
      return { fz: g, ort: { x: g.x, z: g.z }, soll: Math.round(min * 60), t: 0, phase: 'anfahrt', warte: 0, welle: BESCHUETZEN.erste, trupps: [], rpg: new Map() };
    },
    ziel: d => d.soll,
    text: (d, z, s) => d.phase === 'anfahrt' ? `Schützt die Panzerhaubitze bei ${pkt(s, d.ort)} – Panzerung ${panzerungRest(s, d.fz)} %` : `Schützt die Panzerhaubitze bei ${pkt(s, d.ort)} – Panzerung ${panzerungRest(s, d.fz)} %, noch ${uhr(d.soll - d.t)}`,
    stand: d => Math.floor(d.t),
    start: (d, s) => funk(s, `Neuer Auftrag: Feindliche Infanterie mit Panzerabwehr ist auf dem Weg zur Panzerhaubitze bei ${pkt(s, d.ort)}. Schützt sie (${Math.round(d.soll / 60 * 10) / 10} min)! Ende.`),
    schritt: (d, s) => {
      const r = s.raum, g = d.fz;
      if (g.platt) { d.fehl = 'Die Panzerhaubitze ist zerstört'; return; }
      if (d.phase === 'anfahrt') {
        if (!innen(s, d.ort, BESCHUETZEN.los).length && (d.warte += s.dt) < BESCHUETZEN.warte) return;
        d.phase = 'schutz'; funk(s, `Panzerhaubitze bei ${pkt(s, d.ort)} erreicht. Feind im Anmarsch – haltet ihn von ihr fern! Ende.`);
      }
      d.t = Math.min(d.soll, d.t + s.dt);
      if (d.t < d.soll && (d.welle -= s.dt) <= 0) {   // Wellen: aus zwei Richtungen entlang der Linie, wie beim Halten
        d.welle = BESCHUETZEN.welle; d.trupps = d.trupps.filter(t => r.gegner.soldaten(SEITE.N).some(z => z.trupp === t));
        const n = Math.max(4, r.einst.truppen.trupp + 1) + mehr(s), seite = s.rnd() < 0.5 ? 1 : -1, jeWelle = (s.runde ?? 1) >= 2 ? 2 : 1; let neu = 0;   // ab Runde 2 zwei Trupps je Welle
        for (const q of [seite * WIDERSTAND.haltenQuer, -seite * WIDERSTAND.haltenQuer]) { if (d.trupps.length >= WIDERSTAND.beschTrupps || neu >= jeWelle) break; const t = angriffsTrupp(s, d.ort, n, q); if (t) { d.trupps.push(t); neu++; } }
        if (neu) funk(s, `Feindmeldung: Infanterie mit Panzerabwehr greift die Panzerhaubitze bei ${pkt(s, d.ort)} an! Ende.`);
      }
      panzerschuetzen(s, d.trupps, [g], BESCHUETZEN.rpg, d.rpg);
    },
    aufraeumen: d => { for (const t of d.trupps ?? []) t.punkt = null; },
  },

  // ---- g) Paket 4: Konvoi begleiten ----
  // Drei Unimogs (KONVOI.lkw, 0.99.145) als Pseudo-Kolonne wie der Nachschub-LKW beim Halten (server/kolonne.mjs fahre); sie fahren nur, solange ein Spieler der Bundeswehr
  // höchstens KONVOI.begleit m von einem Lkw entfernt ist. Ein bis zwei Hinterhalte am Weg (ab Runde 2 immer zwei). Alle Lkw zerstört → gescheitert; am Ziel Nachschub.
  konvoi: {
    sym: '🚚', wert: 4, boden: true,
    neu: (s, rnd) => {
      const r = s.raum, fahr = r.fahr; if (!fahr) return null;
      const weg = konvoiWeg(s); if (!weg) return null;
      fahr.postenZurueck(g => g.nr >= KONVOI_NR && g.nr < KONVOI_NR + KONVOI_LKW && !g.insassen.length && !g.kolonne);   // 0.99.145 die Unimogs (oder Wracks) des letzten Konvois räumen
      const lkw = fahr.liste.filter(g => g.nr >= KONVOI_NR && g.nr < KONVOI_NR + KONVOI_LKW && !g.schema).slice(0, KONVOI.lkw); if (!lkw.length) return null;   // 13.12. nicht der Transport-Unimog (TRANSPORT_NR)
      const K = { nr: -1, seite: SEITE.BW, bahn: weg.bahn, s: (lkw.length - 1) * KOLONNE.abstand, v: 0, phase: 'auftrag', glieder: [], ziel: null, ruhe: 0, steht: 0, abgesessen: true, vorruecken: false };
      for (const g of lkw) {
        const i = K.glieder.length, p = r.kolonnen?.pose(K, i); if (!p || !fahr.hinstellen(g, p.x, p.z, p.w)) continue;
        Object.assign(g, { klasse: null, kolonne: { K, i } }); K.glieder.push(g);   // ohne Klasse kein Einsteigen während der Fahrt
        aushalten(g, rnd);
      }
      if (!K.glieder.length) return null;
      r.kolonnen?.mitfahren(K);
      // Hinterhalte: seitlich der Strecke bei ~40 % und ~75 % des Wegs
      const hinterhalte = [], zahl = s.runde >= 2 || rnd() < 0.5 ? 2 : 1, [h0, h1] = WIDERSTAND.konvoiHinterhalt;
      for (const anteil of zahl > 1 ? [0.35 + rnd() * 0.1, 0.7 + rnd() * 0.1] : [0.45 + rnd() * 0.25]) {
        const sp = K.bahn.lang * anteil, [bx, bz] = bahnPunkt(K.bahn, sp), w = bahnWinkel(K.bahn, sp);
        for (let v = 0; v < 16; v++) {
          const q = (v % 2 ? 1 : -1) * (10 + rnd() * 14), o = { x: bx + Math.cos(w) * q, z: bz - Math.sin(w) * q };
          if (!frei(s, o.x, o.z, 2)) continue;
          const t = hinterhaltAn(s, o, h0 + Math.floor(rnd() * (h1 - h0 + 1)) + mehr(s)); if (t) hinterhalte.push({ t, ort: o, gemeldet: false });
          break;
        }
      }
      const lead = K.glieder[0];
      return { K, anzahl: K.glieder.length, ziel: weg.ziel, ort: { x: lead.x, z: lead.z }, n: 0, wartet: true, warte: 0, hinterhalte, entladen: false, rpg: new Map() };
    },
    ziel: () => 100,
    extra: d => { const g = d.K.glieder.find(q => !q.platt); return g ? { fz: g.k } : {}; },   // 0.99.92 Gregor: die Lichtsäule sitzt auf dem vorderen Lkw und fährt flüssig mit (client/aufgabenui.mjs)
    text: (d, z, s) => d.wartet && !d.n ? `Konvoi wartet auf Begleitung – nach ${pkt(s, d.ziel)}` : `Begleitet den Konvoi nach ${pkt(s, d.ziel)}`,
    stand: d => (d.n ? 100 : Math.min(99, Math.floor(100 * d.K.s / Math.max(1, d.K.bahn.lang)))),
    start: (d, s) => funk(s, `Neuer Auftrag: Ein Konvoi bringt Nachschub nach ${pkt(s, d.ziel)}. Begleitet ihn – ohne Begleitung hält er an. Ende.`),
    schritt: (d, s) => {
      const K = d.K, dt = s.dt; if (d.n) return;
      const leben = K.glieder.filter(g => !g.platt);
      if (!leben.length) { d.fehl = d.anzahl > 1 ? 'Die Lkw des Konvois sind zerstört' : 'Der Lkw ist zerstört'; return; }
      if (leben.length < K.glieder.length) {   // ein Lkw ist ausgefallen: der andere fährt allein weiter (rückt in der Pseudo-Kolonne nach vorn)
        const vorn = K.glieder.findIndex(g => !g.platt);
        for (const g of K.glieder) if (g.platt && g.kolonne?.K === K) { g.kolonne = null; g.kz = null; }
        K.s = Math.max(0, K.s - vorn * KOLONNE.abstand); K.glieder = leben; leben.forEach((g, i) => { g.kolonne = { K, i }; });
        funk(s, `Ein Lkw des Konvois ist zerstört – schützt die übrigen! Ende.`);
      }
      const lead = K.glieder[0]; d.ort = { x: lead.x, z: lead.z };
      const begleitet = dabei(s).some(l => K.glieder.some(g => Math.hypot(l.x - g.x, l.z - g.z) <= KONVOI.begleit));
      d.wartet = !begleitet;
      if (begleitet) { d.warte = 0; K.v = Math.min(KONVOI.tempo, K.v + 1.5 * dt); }
      else { K.v = Math.max(0, K.v - 3 * dt); if ((d.warte += dt) > KONVOI.warte) { d.fehl = 'Niemand hat den Konvoi begleitet'; return; } }
      for (const h of d.hinterhalte) if (!h.gemeldet && s.raum.gegner.soldaten(SEITE.N).some(z => z.trupp === h.t && z.ziel)) { h.gemeldet = true; funk(s, `Feindmeldung: Hinterhalt an der Strecke des Konvois bei ${pkt(s, h.ort)}! Ende.`); }
      panzerschuetzen(s, d.hinterhalte.map(h => h.t), K.glieder, KONVOI.rpg, d.rpg);
      if (K.s >= K.bahn.lang - 0.5) { K.v = 0; d.n = 1; AUFTRAEGE.konvoi.entladen(d, s); }
    },
    entladen: (d, s) => {
      if (d.entladen) return; d.entladen = true;
      const f = d.K.glieder.find(g => !g.platt), o = f ? { x: f.x - Math.sin(f.w) * 4, z: f.z - Math.cos(f.w) * 4 } : d.ort;
      const anteil = d.K.glieder.filter(g => !g.platt).length / Math.max(1, d.anzahl), liste = abladen(s, o, (Number(s.einst.aufgabenBelohnung) || 0) * anteil);
      d.abgeladen = liste; konvoiLoslassen(d.K);
      funk(s, `Konvoi am Ziel bei ${pkt(s, d.ziel)}${liste.length ? ': Nachschub liegt am Boden bereit' : ''}. Ende.`);
    },
    bereit: (d, s) => { if (!d.entladen && d.erzwungen) AUFTRAEGE.konvoi.entladen(d, s); return d.entladen; },
    aufraeumen: d => konvoiLoslassen(d.K),
  },
};
// ---- h) 0.99.114 Drohnenschwarm auf die PzH ----
// Drei Wellen FPV-Drohnen (server/feinddrohnen.mjs) auf eine PzH 2000; daneben steht ein Skyranger bereit, der in diesem Auftrag nur mit Besatzung schießt.
export const SCHWARM = { wellen: [3, 4, 5], abstand: 4, pause: 25, erste: 20 };   // Drohnen je Welle, s zwischen zwei Drohnen, s zwischen den Wellen, s bis zur ersten
function skyrangerFrei(d) { if (d.sky) d.sky.flakAus = false; }
AUFTRAEGE.drohnen = {
  sym: '🛸', wert: 4,
  neu: s => {
    const r = s.raum, g = r.drohnen?.ki && pzhAufstellen(s); if (!g) return null;
    const frei = vorrat(s, 'skyranger');
    const sky = frei ? r.drohnen.zielSetzen('skyranger', g, frei) : null; if (sky) Object.assign(sky, { flakAus: true, auftrag: true });
    return { fz: g, sky, ort: { x: g.x, z: g.z }, t: 0, phase: 'anfahrt', warte: 0, welle: 0, pause: SCHWARM.erste, gesamt: SCHWARM.wellen.reduce((a, b) => a + b, 0), gestartet: 0, drohnen: [] };
  },
  ziel: d => d.gesamt,
  stand: d => d.gestartet - d.drohnen.length,
  text: (d, z, s) => `Wehrt den Drohnenschwarm auf die Panzerhaubitze bei ${pkt(s, d.ort)} ab – Panzerung ${panzerungRest(s, d.fz)} %, Welle ${Math.max(1, d.welle)}/${SCHWARM.wellen.length}`,
  start: (d, s) => funk(s, `Neuer Auftrag: Ein Drohnenschwarm nimmt die Panzerhaubitze bei ${pkt(s, d.ort)} ins Visier.${d.sky ? ' Daneben steht ein Skyranger ohne Besatzung – steigt ein!' : ''} Ende.`),
  schritt: (d, s) => {
    const ki = s.raum.drohnen.ki;
    if (d.fz.platt) { d.fehl = 'Die Panzerhaubitze ist zerstört'; skyrangerFrei(d); return; }
    if (d.phase === 'anfahrt') {
      if (!innen(s, d.ort, BESCHUETZEN.los).length && (d.warte += s.dt) < BESCHUETZEN.warte) return;
      d.phase = 'schutz';
    }
    d.drohnen = d.drohnen.filter(q => ki.liste.includes(q));
    if (d.drohnen.length || d.welle >= SCHWARM.wellen.length || (d.pause -= s.dt) > 0) { if (!d.drohnen.length && d.welle >= SCHWARM.wellen.length) skyrangerFrei(d); return; }
    const n = SCHWARM.wellen[d.welle++]; d.pause = SCHWARM.pause; d.gestartet += n;
    for (let i = 0; i < n; i++) d.drohnen.push(ki.start(d.fz, i * SCHWARM.abstand));
    funk(s, `Achtung! ${n} Feinddrohnen im Anflug auf die Panzerhaubitze – Welle ${d.welle} von ${SCHWARM.wellen.length}! Ende.`);
  },
  aufraeumen: d => { skyrangerFrei(d); for (const q of d.drohnen) q.f = { platt: true }; },
};

// ---- i) 0.99.116 Stellungen räumen (für den Puma) ----
// Drei Stellungen jenseits der Linie mit je 5 Mann (einer mit RPG); ein Puma wird in der Nähe bereitgestellt. Geräumt ist eine Stellung, wenn höchstens einer übrig ist.
export const RAEUMEN = { zahl: 3, mann: ['pzabw', 'mg', 'schuetze', 'schuetze', 'schuetze'], weit: [150, 350], abstand: 50, rest: 1 };
const offeneStellungen = (s, d) => d.stellungen.filter(q => !q.leer);
AUFTRAEGE.raeumen = {
  sym: '🎯', wert: 4,
  neu: s => {
    const r = s.raum, c = mitte(s); if (!c || !r.gegner) return null;
    const orte = [];
    for (let v = 0; v < 30 && orte.length < RAEUMEN.zahl; v++) {
      const p = punktSuchen(s, RAEUMEN.weit, 1); if (!p) break;
      if (orte.every(o => Math.hypot(o.x - p.x, o.z - p.z) >= RAEUMEN.abstand)) orte.push(p);
    }
    if (orte.length < RAEUMEN.zahl) return null;
    const stellungen = [];
    for (const o of orte) {
      if (!r.gegner.trupp(r.gegner.spieler(SEITE.N), RAEUMEN.mann.length, 0, true, false, SEITE.N, o, RAEUMEN.mann)) continue;
      stellungen.push({ t: r.gegner.trupps.at(-1), ort: o, leer: false });
    }
    if (!stellungen.length) return null;
    const frei = r.drohnen && vorrat(s, 'puma'), puma = frei ? r.drohnen.zielSetzen('puma', c, frei) : null; if (puma) puma.auftrag = true;
    return { fz: puma, stellungen, ort: stellungen[0].ort };
  },
  ziel: d => d.stellungen.length,
  stand: d => d.stellungen.filter(q => q.leer).length,
  text: (d, z, s) => `Räumt die feindlichen Stellungen – nächste bei ${pkt(s, d.ort)} (${d.stellungen.filter(q => q.leer).length}/${d.stellungen.length})`,
  start: (d, s) => funk(s, `Neuer Auftrag: Der Feind sitzt in ${d.stellungen.length} Stellungen, die erste bei ${pkt(s, d.ort)}. Räumt sie!${d.fz ? ' Ein Puma steht für euch bereit.' : ''} Ende.`),
  schritt: (d, s) => {
    for (const q of offeneStellungen(s, d)) if (lebend(s, q.t) <= RAEUMEN.rest) { q.leer = true; funk(s, `Stellung bei ${pkt(s, q.ort)} geräumt. Ende.`); }
    const rest = offeneStellungen(s, d), c = mitte(s); if (!rest.length || !c) return;
    d.ort = rest.reduce((a, q) => (Math.hypot(q.ort.x - c.x, q.ort.z - c.z) < Math.hypot(a.ort.x - c.x, a.ort.z - c.z) ? q : a)).ort;
  },
};

// ---- j) 0.99.152 Gregor 11.12. (Paket F): Abschnitt halten ----
// Ein Straßenzug von 150–250 m auf der eigenen Seite, ungefähr längs der Linie (Lichtsäulen an beiden Enden, Linie auf Karte und Minikarte: extra.linie). Erst wenn ein
// Spieler (oder Bot) am Abschnitt ist, beginnt die Zeit (Verwaltung truppen.auftragAbschnitt); die Bots der Bundeswehr bekommen Stellungen entlang des Abschnitts.
// Der Feind greift in Wellen an 2–3 Stellen zugleich an (ab der zweiten Welle mit Panzer und aufgesessener Infanterie, server/vorruecken.mjs). Verloren, wenn
// ABSCHNITT.durchbruch Feinde länger als ABSCHNITT.durchS s hinter der Linie sind, oder wenn niemand mehr am Abschnitt ist.
export const ABSCHNITT = { laenge: [150, 250], lage: [20, 150], nah: [40, 450], bebaut: 0.6, hausNah: 20, gerade: 1.2, quer: 0.5, hinter: 8, rand: 25, durchbruch: 3, durchS: 20,
  bei: 60, leer: 45, los: 40, warte: 120, erste: 15, welle: 45, stellen: [2, 3], trupps: 6, fz: 2, fzAb: 2, ziel: 35, bots: 8, botHinter: 3,
  hausQuer: 15, jeHaus: 2, fensterAbstand: 3, fensterBlick: 0.5, fensterWeit: 12, deckungTief: [1, 7] };   // 13.12. Fensterposten an Häusern der Linie, sonst Deckung (abschnittPosten/abschnittDeckung)
const FAHRBAR_A = new Set(['residential', 'tertiary', 'secondary', 'primary', 'unclassified']);
// Lage eines Punkts zum Abschnitt: u entlang (0 … L), v quer (positiv = zum Feind)
export function abschnittLage(d, p) { const dx = p.x - d.a.x, dz = p.z - d.a.z; return { u: dx * d.ux + dz * d.uz, v: dx * d.nx + dz * d.nz }; }
export function abschnittPunkt(d, u, v = 0) { return { x: d.a.x + d.ux * u + d.nx * v, z: d.a.z + d.uz * u + d.nz * v }; }
function abschnittVon(a, b) {
  const L = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / L, uz = (b.z - a.z) / L;
  let nx = uz, nz = -ux; if (nx * NORDOST.x + nz * NORDOST.z < 0) { nx = -nx; nz = -nz; }   // Normale zum Feind (nach Nordosten)
  return { a: { x: a.x, z: a.z }, b: { x: b.x, z: b.z }, L, ux, uz, nx, nz };
}
// Straßenzug suchen: Stücke einer Straße (Fahrbahn) mit Weglänge in ABSCHNITT.laenge, fast gerade, längs der Linie, beide Enden diesseits; sonst eine Linie parallel zur Front
// Anteil der Stellen entlang a–b (alle 10 m), an denen ein Haus höchstens r m entfernt steht (Deckung)
export function abschnittBebaut(bboxen, a, b, r = ABSCHNITT.hausNah) {
  const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(2, Math.round(L / 10)); let ja = 0;
  for (let k = 0; k <= n; k++) { const x = a.x + (b.x - a.x) * k / n, z = a.z + (b.z - a.z) * k / n; if (bboxen.some(q => Math.hypot(Math.max(q[0] - x, 0, x - q[2]), Math.max(q[1] - z, 0, z - q[3])) <= r)) ja++; }
  return ja / (n + 1);
}
function abschnittSuchen(s) {
  const c = mitte(s); if (!c) return null; const f = s.raum.gegner.front, A = ABSCHNITT, kand = [];
  const ganz = (a, b) => { for (let k = 0; k <= 12; k++) { const p = { x: a.x + (b.x - a.x) * k / 12, z: a.z + (b.z - a.z) * k / 12 }, j = -jenseits(f, p); if (j < A.lage[0] * 0.5 || j > A.lage[1]) return false; } return true; };   // die ganze Linie diesseits, höchstens lage[1] dahinter (die Front ist gewellt)
  const passt = p => { const j = -jenseits(f, p), d = Math.hypot(p.x - c.x, p.z - c.z); return j >= A.lage[0] && j <= A.lage[1] && d >= A.nah[0] && d <= A.nah[1] && frei(s, p.x, p.z, 1.5); };
  // auf dem Fahrnetz (server/strassennetz.mjs, Knoten alle paar Meter, über Kreuzungen hinweg) von einem Knoten aus immer der Abzweigung nach, die am besten längs der Linie weiterführt
  const netz = fahrNetz(s.raum.welt), K = netz.knoten, start = K.filter(k => !k.zufahrt && FAHRBAR_A.has(s.raum.welt.strassen?.[k.s]?.t) && passt(k));
  for (let v = 0; v < 240 && start.length && kand.length < 12; v++) {
    const k0 = wahl(start, s.rnd), sg = s.rnd() < 0.5 ? 1 : -1, rx = ENTLANG.x * sg, rz = ENTLANG.z * sg, gesehen = new Set([k0.i]);
    let k = k0, weg = 0;
    while (weg < A.laenge[1] * A.gerade) {
      let best = null, bs = 0.55;
      for (const j of k.nach.keys()) { const n = K[j]; if (gesehen.has(j) || n.zufahrt) continue; const dx = n.x - k.x, dz = n.z - k.z, c = (dx * rx + dz * rz) / (Math.hypot(dx, dz) || 1); if (c > bs) { bs = c; best = n; } }
      if (!best) break;
      weg += Math.hypot(best.x - k.x, best.z - k.z); gesehen.add(best.i); k = best;
      const sehne = Math.hypot(k.x - k0.x, k.z - k0.z); if (sehne > A.laenge[1]) break;
      if (sehne >= A.laenge[0] && weg <= sehne * A.gerade && passt(k) && ganz(k0, k)) {
        const ja = -jenseits(f, k0), jb = -jenseits(f, k); if (Math.abs(ja - jb) > sehne * A.quer) continue;   // längs der (gewellten) Linie: beide Enden etwa gleich weit von ihr
        kand.push({ a: { x: k0.x, z: k0.z }, b: { x: k.x, z: k.z }, w: (ja + jb) / 2 + 1.5 * Math.abs(ja - jb) }); if (s.rnd() < 0.5) break;
      }
    }
  }
  if (kand.length) { kand.sort((p, q) => p.w - q.w); const k = wahl(kand.slice(0, 3), s.rnd); return { ...abschnittVon(k.a, k.b), strasse: true }; }   // nah an der Linie und gleichlaufend zuerst
  // ohne passende Straße (Gregor 11.12.): gerade Linie parallel zur Front durch bebautes Gebiet – Häuser geben Deckung, kein freies Feld. Von vielen Versuchen die am dichtesten bebaute
  const haeuser = (s.raum.welt.innen?.haeuser ?? []).filter(h => !h.plan?.lager && Math.hypot((h.bbox[0] + h.bbox[2]) / 2 - c.x, (h.bbox[1] + h.bbox[3]) / 2 - c.z) < 900).map(h => h.bbox);
  let best = null;
  for (let v = 0; v < 80; v++) {
    const q = frontQuer(f, c) + (s.rnd() - 0.5) * 500, L = A.laenge[0] + s.rnd() * (A.laenge[1] - A.laenge[0]) * 0.9, tief = A.lage[0] + 15 + s.rnd() * (A.lage[1] - A.lage[0] - 40);
    const a = frontPunkt(f, linieAn(f, q - L / 2) - tief, q - L / 2), b = frontPunkt(f, linieAn(f, q + L / 2) - tief, q + L / 2);
    const lg = Math.hypot(b.x - a.x, b.z - a.z); if (lg < A.laenge[0] || lg > A.laenge[1] || Math.hypot((a.x + b.x) / 2 - c.x, (a.z + b.z) / 2 - c.z) > A.nah[1]) continue;
    if (!frei(s, a.x, a.z, 1.5) || !frei(s, b.x, b.z, 1.5) || !ganz(a, b)) continue;
    const dicht = abschnittBebaut(haeuser, a, b, A.hausNah);
    if (dicht >= A.bebaut && (!best || dicht > best.dicht)) best = { a, b, dicht };
  }
  return best ? { ...abschnittVon(best.a, best.b), strasse: false, dicht: best.dicht } : null;
}
// 13.12. Gregor: „Wenn die Linie direkt vor einem Haus liegt, sollten die Bots weiter vorgehen und an Fenstern in Richtung Feind wirken und nicht vor der Wand stehen.“
// Fensterposten (wie die verschanzten Soldaten, server/gegner_stellung.mjs) aller Wohnhäuser, deren Mitte höchstens hausQuer m vor oder hinter der Linie liegt: nur Fenster,
// die zum Feind zeigen, je Geschoss fensterAbstand m auseinander, Erdgeschoss zuerst, höchstens jeHaus je Haus (Gregor: nicht zu viele Bots in einem Raum). Einmal je Auftrag.
function abschnittPosten(s, d) {
  if (d.posten) return d.posten;
  const r = s.raum, innen = r.welt.innen, k = r.welt.kollision, A = ABSCHNITT, aus = [];
  (innen?.haeuser ?? []).forEach((h, hk) => {
    const p = h.plan; if (!p || p.halle || p.lager || !h.bbox || !(p.ring?.length >= 3)) return;
    const c = abschnittLage(d, { x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 }); if (c.u < -A.fensterWeit || c.u > d.L + A.fensterWeit || Math.abs(c.v) > A.hausQuer) return;
    const wahl = [];
    for (const q of [0, 1].flatMap(eb => (eb && !p.og ? [] : stellungsPosten(innen, h, eb, k, 'bw')))) {
      const ox = q.fx - q.x, oz = q.fz - q.z, n = Math.hypot(ox, oz) || 1; if ((ox * d.nx + oz * d.nz) / n < A.fensterBlick) continue;   // Fenster schaut zum Feind
      if (wahl.every(w => w.e !== q.e || Math.hypot(w.x - q.x, w.z - q.z) >= A.fensterAbstand)) wahl.push(q);
    }
    wahl.sort((a, b2) => a.e - b2.e);   // Erdgeschoss zuerst (sicher erreichbar, Panzerfaust), Obergeschoss nur ergänzend
    for (const q of wahl.slice(0, A.jeHaus)) aus.push({ x: q.x, z: q.z, ebene: q.e, blick: q.blick, u: abschnittLage(d, q).u, haus: hk });
  });
  return (d.posten = aus);
}
// kein Fenster in der Nähe: Platz diesseits der Linie mit Deckung zum Feind (Wand, Mauer, Hecke, Wrack in 2,5 m Richtung Feind), sonst der freie Platz wie bisher
function abschnittDeckung(s, d, u) {
  const r = s.raum, k = r.welt.kollision, innen = r.welt.innen, A = ABSCHNITT;
  for (let i = 0; i < 24; i++) {
    const p = abschnittPunkt(d, u + ((i % 6) - 2.5) * 2, -(A.deckungTief[0] + Math.floor(i / 6) * (A.deckungTief[1] - A.deckungTief[0]) / 3));
    if (!frei(s, p.x, p.z, 0.6) || (innen?.hausAn(p.x, p.z) ?? -1) >= 0) continue;
    if (!k.sichtfrei(p.x, p.z, p.x + d.nx * 2.5, p.z + d.nz * 2.5, 0)) return p;
  }
  return abschnittPlatz(s, d, u, -ABSCHNITT.botHinter);
}
// freier Platz nahe (u, v) am Abschnitt (für Stellungen und Marschziele)
function abschnittPlatz(s, d, u, v) {
  for (let i = 0; i < 12; i++) { const p = abschnittPunkt(d, u + (i % 4) * 2.5 * (i % 2 ? -1 : 1), v - Math.floor(i / 4) * 2); if (frei(s, p.x, p.z, 0.8)) return p; }
  return abschnittPunkt(d, u, v);
}
AUFTRAEGE.abschnitt = {
  sym: '🚧', wert: 5,
  neu: s => {
    if (!s.raum.gegner?.front) return null;
    const d = abschnittSuchen(s); if (!d) return null;
    const min = Math.max(1, Number(s.einst.truppen?.auftragAbschnitt) || 6);
    return { ...d, ort: abschnittPunkt(d, d.L / 2), soll: Math.round(min * 60), t: 0, phase: 'anfahrt', warte: 0, leer: 0, welle: ABSCHNITT.erste, wellen: 0, trupps: [], fz: [], hinten: new Map(), bots: new Set(), halb: false };
  },
  ziel: d => d.soll,
  stand: d => Math.floor(d.t),
  text: (d, z, s) => d.phase === 'anfahrt' ? `Haltet den Abschnitt ${pkt(s, d.a)}–${pkt(s, d.b)} – rückt dorthin vor` : `Haltet den Abschnitt ${pkt(s, d.a)}–${pkt(s, d.b)} – noch ${uhr(d.soll - d.t)}`,
  extra: d => ({ linie: [[Math.round(d.a.x * 10) / 10, Math.round(d.a.z * 10) / 10], [Math.round(d.b.x * 10) / 10, Math.round(d.b.z * 10) / 10]] }),
  start: (d, s) => { funk(s, `Neuer Auftrag: Haltet den Abschnitt von ${pkt(s, d.a)} bis ${pkt(s, d.b)} (${Math.round(d.soll / 60 * 10) / 10} min). Der Feind greift in Wellen an mehreren Stellen an. Lasst ihn nicht durch! Ende.`); AUFTRAEGE.abschnitt.botsSchicken(d, s); },
  // Bots der Bundeswehr (ohne Fahrzeug) in Stellungen gleichmäßig entlang des Abschnitts, etwas diesseits; jeder Bot nur einmal (spätere Befehle der Spieler gelten)
  botsSchicken: (d, s) => {
    const r = s.raum; if (!r.bots?.botListe) return;
    const neu = r.bots.botListe().filter(([sid, l]) => !d.bots.has(sid) && (l.seite ?? SEITE.BW) !== SEITE.N && !l.unten && l.fz == null).slice(0, Math.max(0, ABSCHNITT.bots - d.bots.size));
    if (!neu.length) return;
    const n = d.bots.size + neu.length, posten = abschnittPosten(s, d), belegt = (d.belegt ??= new Set());
    neu.forEach(([sid, l, b], i) => {
      const k = d.bots.size, u = d.L * (k + 0.5) / n, weit = d.L / n * 0.75 + ABSCHNITT.fensterWeit;
      let pi = -1, pd = weit; posten.forEach((q, j) => { const du = Math.abs(q.u - u); if (!belegt.has(j) && du < pd) { pd = du; pi = j; } });   // 13.12. Fenster zum Feind zuerst
      const q = pi >= 0 ? posten[pi] : null, ort = q ?? abschnittDeckung(s, d, u);
      const text = q ? ['Verstanden, ich gehe ans Fenster!', 'Copy, taking a window!'] : ['Verstanden, beziehe Stellung am Abschnitt!', 'Copy, moving to my position on the line!'];
      if (inStellung(r, sid, l, b, q ? { x: q.x, z: q.z, ebene: q.ebene, blick: q.blick } : { x: ort.x, z: ort.z, ebene: 0 }, text)) { d.bots.add(sid); if (q) belegt.add(pi); }
    });
  },
  schritt: (d, s) => {
    const r = s.raum, dt = s.dt ?? 0, A = ABSCHNITT;
    const amAbschnitt = dabei(s).filter(l => { const q = abschnittLage(d, l); return q.u > -A.rand && q.u < d.L + A.rand && Math.abs(q.v) < A.bei; });
    if (d.phase === 'anfahrt') {
      AUFTRAEGE.abschnitt.botsSchicken(d, s);
      if (!dabei(s).some(l => { const q = abschnittLage(d, l); return q.u > -A.rand && q.u < d.L + A.rand && Math.abs(q.v) < A.los; }) && (d.warte += dt) < A.warte) return;
      d.phase = 'halten'; funk(s, `Abschnitt ${pkt(s, d.a)}–${pkt(s, d.b)} erreicht. Feind im Anmarsch – haltet die Linie! Ende.`);
    }
    if (amAbschnitt.length) d.leer = 0; else if ((d.leer += dt) > A.leer) { d.fehl = 'Niemand hält den Abschnitt mehr'; return; }
    d.t = Math.min(d.soll, d.t + dt);
    if (!d.halb && d.t >= d.soll / 2) { d.halb = true; funk(s, `Halbzeit am Abschnitt ${pkt(s, d.a)}–${pkt(s, d.b)}. Haltet durch! Ende.`); }
    // Durchbruch: Feinde hinter der Linie (diesseits, innerhalb des Abschnitts mit Rand)
    const feinde = r.gegner.soldaten(SEITE.N), jetzt = new Map(); let durch = 0;
    for (const z of feinde) {
      if (z.lp <= 0) continue; const q = abschnittLage(d, z);
      if (q.v < -A.hinter && q.u > -A.rand && q.u < d.L + A.rand) { const t = (d.hinten.get(z) ?? 0) + dt; jetzt.set(z, t); if (t >= A.durchS) durch++; }
    }
    d.hinten = jetzt; d.durch = durch;
    if (durch >= A.durchbruch) { d.fehl = 'Der Feind ist am Abschnitt durchgebrochen'; return; }
    // Angriffswellen an 2 (ab Runde 2: 3) Stellen zugleich; Marschziel: hinter der Linie
    if (d.t < d.soll && (d.welle -= dt) <= 0) {
      d.welle = A.welle; d.wellen++; d.trupps = d.trupps.filter(t => r.gegner.soldaten(SEITE.N).some(z => z.trupp === t));
      const stellen = (s.runde ?? 1) >= 2 ? A.stellen[1] : A.stellen[0], n = Math.max(3, r.einst.truppen.trupp) + mehr(s); let neu = 0;
      const versatz = s.rnd() * 0.3;
      for (let i = 0; i < stellen && d.trupps.length < A.trupps; i++) {
        const u = d.L * ((i + 0.35 + versatz) / stellen), ziel = abschnittPlatz(s, d, u, -A.ziel), an = abschnittPunkt(d, u);
        const j = -jenseits(r.gegner.front, an), t = (j > 70 && angriffsTrupp(s, an, n, 0, [j + 30, j + 90])) || angriffsTrupp(s, an, n, 0, [100, 160]);
        if (t) { t.punkt = ziel; d.trupps.push(t); neu++; }   // Aufstellung möglichst jenseits der Demarkationslinie (sonst wie beim Halten)
      }
      let panzer = false;
      if (d.wellen >= A.fzAb && d.fz.length < A.fz && r.vorruecken?.starten && (d.wellen - A.fzAb) % 2 === 0) {
        const u = d.L * (0.2 + s.rnd() * 0.6), v = r.vorruecken.starten(SEITE.N, abschnittPunkt(d, u, -A.ziel), { mit: true }); if (v) { d.fz.push(v); panzer = true; }
      }
      if (neu > 1) funk(s, panzer ? `Feindmeldung: Angriff auf den Abschnitt an ${neu} Stellen, dazu ein Panzer! Ende.` : `Feindmeldung: Angriff auf den Abschnitt an ${neu} Stellen zugleich! Ende.`);
      else if (neu || panzer) funk(s, panzer ? 'Feindmeldung: Panzer mit Infanterie greift den Abschnitt an! Ende.' : 'Feindmeldung: Infanterie greift den Abschnitt an! Ende.');
    }
  },
  aufraeumen: d => { for (const t of d.trupps ?? []) t.punkt = null; },
};

export const AUFTRAG_ARTEN = Object.keys(AUFTRAEGE);
export const AUFTRAG_BELOHNUNG = KRIEG_BELOHNUNG;
