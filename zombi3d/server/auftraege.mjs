// 0.94.0 Gregor: Aufträge im Krieg (Paket „Aufträge“). Die Arten haben dieselbe Form wie die Zombie-Aufgaben (server/aufgaben.mjs ARTEN: neu, ziel, text, stand, schritt)
// plus: bereit (darf erst fertig werden, wenn …), extra (zusätzliche Felder für die Anzeige), aufraeumen, boden (Belohnung liegt am Boden, nicht im Inventar).
// d.fehl = Text → der Auftrag ist gescheitert. Jeder Auftrag nennt sein Ziel als Gitterpunkt („Pkt 4712“, gemeinsam/gitter.mjs) und hat einen Ort für die Karte.
// Arten: zerstoeren (Feindfahrzeug der Seite N), halten (Punkt X Minuten halten, dann kommt der Nachschub-LKW), abholen (Abholpunkt im Hinterland),
// gefangene (Kameraden aus der Hand von Wachen befreien, E ~3 s). Auftraggeber ist die Bundeswehr: nur ihre Spieler bekommen Aufträge.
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
export const HALTEN_LEER_S = 20;                                              // s ohne Spieler im Bereich → gescheitert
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
export function funk(s, text) { for (const c of s.raum.clients ?? []) if ((s.raum.lauf.get(c.sessionId)?.seite ?? SEITE.BW) !== SEITE.N) c.send('meldung', '📻 Funk: ' + text); }

// freier Platz im Freien: nicht blockiert, kein Haus, innerhalb der Kartengrenze
function frei(s, x, z, r = 2.5) {
  const k = s.raum.welt.kollision;
  return !(k.grenze && !k.grenze.innen(x, z)) && !k.blockiert(x, z, r) && (s.raum.welt.innen?.hausAn(x, z) ?? -1) < 0;
}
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
  for (let v = 0; v < 8 && kand.length; v++) {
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
      return { fz: g, art: g.art, ort: { x: g.x, z: g.z } };
    },
    ziel: () => 1,
    text: (d, z, s) => `Zerstört ${ARTIKEL[d.art]} an ${pkt(s, d.ort)}`,
    stand: d => (d.fz.platt ? 1 : 0),
    schritt: d => { if (!d.fz.platt && d.fz.x < 1e5 && (Math.abs(d.fz.x - d.ort.x) > 4 || Math.abs(d.fz.z - d.ort.z) > 4)) d.ort = { x: d.fz.x, z: d.fz.z }; },   // das Ziel rückt vor: Marke und Punkt folgen
    // 0.99.12 Gregor: Für den Panzer-Auftrag bekommt jeder Spieler der Bundeswehr 2 Panzerfäuste und Geschosse (liegen bei ihm am Boden)
    start: (d, s) => { panzerfaeusteGeben(s); funk(s, `Neuer Auftrag: Zerstört ${ARTIKEL[d.art]} an ${pkt(s, d.ort)}. Zwei Panzerfäuste liegen bei euch bereit. Ende.`); },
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
        // Gegner greifen den Punkt an: alle ANGRIFF_S s ein Trupp aus Richtung Feind, solange nicht schon drei Trupps leben (Marschziel = der Punkt, server/gegner.mjs befehl)
        if (da && (d.welle -= dt) <= 0) {
          d.welle = ANGRIFF_S; d.trupps = d.trupps.filter(t => r.gegner.soldaten(SEITE.N).some(z => z.trupp === t));
          if (d.trupps.length < 3) {
            const f = r.gegner.front;
            for (let v = 0; v < 40; v++) {
              const o = frontPunkt(f, frontLage(f, d.ort) + 110 + s.rnd() * 60 + v, frontQuer(f, d.ort) + (s.rnd() - 0.5) * (60 + v * 3));
              if (!frei(s, o.x, o.z, 1.5) || bwSpieler(s).some(q => Math.hypot(q.x - o.x, q.z - o.z) < 70)) continue;
              const n = r.gegner.trupp(r.gegner.spieler(SEITE.N), r.einst.truppen.trupp, 0, false, false, SEITE.N, o);
              if (n) { const t = r.gegner.trupps.at(-1); t.punkt = d.ort; d.trupps.push(t); funk(s, `Feindmeldung: Infanterie greift ${pkt(s, d.ort)} an! Ende.`); }
              break;
            }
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
    neu: (s, rnd) => { const p = punktSuchen(s, [250, 500], -1, { nichtVor: true, frei: 8 }); return p ? { ort: { x: p.x, z: p.z }, n: 0 } : null; },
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
      const wachen = 3 + Math.floor(rnd() * 3);   // 3–5 Mann, ein Hinterhalt um die Gefangenen
      const n = r.gegner.trupp(r.gegner.spieler(SEITE.N), wachen, 0, true, false, SEITE.N, { x: p.x + 5, z: p.z + 2 }), t = n ? r.gegner.trupps.at(-1) : null;
      const d = { ort: { x: p.x, z: p.z }, gef, anzahl: gef.length, frei: 0, wachen: t, wachenZahl: n };
      d.wachenZahl += gefangenWachen(r, d, rnd).length;   // 0.99.0 zwei Wachen mit Gewehr im Anschlag direkt bei den Gefangenen (server/gefangenenwache.mjs)
      return d;
    },
    ziel: d => d.frei + d.gef.filter(z => z.gefangen && !z.tot && z.lp > 0).length,
    text: (d, z, s) => `Befreit die gefangenen Kameraden bei ${pkt(s, d.ort)}`,
    stand: d => d.frei,
    extra: d => ({ gef: d.gef.filter(z => z.gefangen && !z.tot && z.lp > 0).map(z => [Math.round(z.x * 10) / 10, Math.round(z.z * 10) / 10, Number(z.id)]) }),
    start: (d, s) => funk(s, `Neuer Auftrag: ${d.anzahl} Kameraden in Gefangenschaft bei ${pkt(s, d.ort)}, bewacht von ${d.wachenZahl} Mann. Befreit sie! Ende.`),
    schritt: (d, s) => { if (!d.gef.some(z => z.gefangen && !z.tot && z.lp > 0) && !d.frei) d.fehl = 'Die Gefangenen sind gefallen'; },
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
};
export const AUFTRAG_ARTEN = Object.keys(AUFTRAEGE);
export const AUFTRAG_BELOHNUNG = KRIEG_BELOHNUNG;
