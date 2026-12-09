// 0.94.0 Gregor: Aufträge im Krieg (Paket „Aufträge“). Die Arten haben dieselbe Form wie die Zombie-Aufgaben (server/aufgaben.mjs ARTEN: neu, ziel, text, stand, schritt)
// plus: bereit (darf erst fertig werden, wenn …), extra (zusätzliche Felder für die Anzeige), aufraeumen, boden (Belohnung liegt am Boden, nicht im Inventar).
// d.fehl = Text → der Auftrag ist gescheitert. Jeder Auftrag nennt sein Ziel als Gitterpunkt („Pkt 4712“, gemeinsam/gitter.mjs) und hat einen Ort für die Karte.
// Arten: zerstoeren (Feindfahrzeug der Seite N), halten (Punkt X Minuten halten, dann kommt der Nachschub-LKW), abholen (Abholpunkt im Hinterland),
// gefangene (Kameraden aus der Hand von Wachen befreien, E ~3 s). Auftraggeber ist die Bundeswehr: nur ihre Spieler bekommen Aufträge.
import { funkSenden } from './funksenden.mjs';
import { pktText } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { SEITE, frontLage, frontQuer, frontPunkt, jenseits } from '../gemeinsam/front.mjs';
import { ZIELARTEN, zielSeite, FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';
import { ZOMBIE_TYPEN } from '../gemeinsam/regeln.mjs';
import { artenMit } from '../gemeinsam/gegner.mjs';
import { fahrNetz, naechsterKnoten, bahnVon } from './strassennetz.mjs';
import { wegeZu } from './kolonne.mjs';
import { fund } from './fundtabellen.mjs';
import { gefangenWachen, gefangenWachenEnde } from './gefangenenwache.mjs';
import { waffeHolen } from './waffeholen.mjs';

export const HALTEN_R = 30, ABHOLEN_R = 25, BEFREIEN_M = 3, BEFREIEN_S = 3;   // m, m, m, s
export const HALTEN_LEER_S = 20;
export const HALLE_HALTEN = 90;                                               // s Halle halten nach dem Einnehmen (0.99.47)                                              // s ohne Spieler im Bereich → gescheitert
const ANGRIFF_S = 28, ANGRIFF_ERSTER_S = 14, LKW_TEMPO = 9, LKW_MAX_S = 150;  // s zwischen Angriffswellen, s bis zur ersten, m/s, s Höchstdauer der Anfahrt
// Nachschub im Krieg (Munition, Panzerabwehr-Geschosse, Verband, Helm, Weste); n × Einstellung „Belohnung“
export const NACHSCHUB = [['mun_gewehr', 6], ['mun_rakete', 1], ['verband', 2], ['medikit', 1], ['helm', 1], ['splitterweste', 1]];
const KRIEG_BELOHNUNG = ['mun_gewehr', 'mun_gewehr', 'mun_gewehr', 'mun_rakete', 'mun_rakete', 'verband', 'verband', 'medikit', 'helm', 'splitterweste'];
const ARTIKEL = { t80: 'den T-90', btr82: 'den BTR-82', buk: 'die Buk', grad: 'den Grad-Raketenwerfer', smerch: 'den Smerch-Raketenwerfer', iskander: 'das Iskander-Startfahrzeug',
  panzir: 'die Panzir-Flugabwehr', kamaz: 'den Militär-Lkw', p15: 'den Radarwagen P-15' };
const LKW_ARTEN = ['unimog', 'iveco', 'sprinter'];

const wahl = (liste, rnd) => liste[Math.floor(rnd() * liste.length)];
export const pkt = (s, o) => pktText(o.x, o.z, rahmen(s.raum.welt.meta));

// Spieler der Bundeswehr (lebend, echte Spieler): die Auftragnehmer
export const bwSpieler = s => [...s.raum.lauf.values()].filter(l => !l.unten && !l.bot && (l.seite ?? SEITE.BW) !== SEITE.N);
const mitte = s => { const l = bwSpieler(s); if (!l.length) return null; return { x: l.reduce((a, p) => a + p.x, 0) / l.length, z: l.reduce((a, p) => a + p.z, 0) / l.length }; };
const innen = (s, o, r) => bwSpieler(s).filter(l => Math.hypot(l.x - o.x, l.z - o.z) <= r);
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
export const WIDERSTAND = { zerstWache: [3, 6], btrNah: 250, btrNach: 150, haltenTrupps: 4, haltenQuer: 70, hinterhaltMitte: 0.5, gefWache: [5, 7], verstAb: [120, 170] };
const mehr = s => Math.max(0, (s.runde ?? 1) - 1);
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
    return { f, K, t: 0 };
  }
  return null;
}
function lkwSchritt(l, dt) {
  const { f, K } = l; l.t += dt;
  if (f.platt) return 'weg';
  K.s = Math.min(K.bahn.lang, K.s + K.v * dt);
  return K.s >= K.bahn.lang - 0.5 || l.t > LKW_MAX_S ? 'da' : null;
}
function lkwEnde(l) {
  if (!l) return;
  const { f } = l; if (f.kolonne?.K === l.K) { f.kolonne = null; f.kz = null; } f.v = 0; if (!f.platt) f.klasse = FAHRKLASSE[f.art] ?? null;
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
    schritt: (d, s) => { const alle = bwSpieler(s); if (alle.length && innen(s, d.ort, ABHOLEN_R).length >= Math.ceil(alle.length / 2)) d.n = 1; },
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
};
export const AUFTRAG_ARTEN = Object.keys(AUFTRAEGE);
export const AUFTRAG_BELOHNUNG = KRIEG_BELOHNUNG;
