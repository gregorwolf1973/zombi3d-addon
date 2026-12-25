// 0.99.43 Straßenmöbel (Gregor 8.12., Punkte 11–18): Standorte aus OSM (welt/ausstattung.json: Hydranten, Bänke, Mülleimer, Haltestellen, Fahrradständer,
// Briefkästen, Wertstoffinseln, Spielplätze) und Regeln (Streugutbehälter und Verteilerkästen an Einmündungen, Litfaßsäulen an Hauptstraßen, Telefonzellen und
// Pflanzkübel an Markt und Rathaus, Mülltonnenhäuschen an großen Wohnhäusern, Holzmasten an Feldwegen). Reine Rechnung, auf Server und Client gleich:
// die größeren Stücke sind Hindernisse (hindernisse()), deshalb hängt die Lage nur von Weltdaten und der Kollision vor den Innenräumen ab.
import { glatteLinie, istFahrbahn } from './bodenkarte.mjs';
import { rahmenVon } from './karte.mjs';
import { hash01 } from './front.mjs';
import { imPolygon } from './kollision.mjs';
import { einmuendungen, vomEnde, RANG } from './strassenausstattung.mjs';

// Maße (m): l längs (lokal x), b tief (lokal z, Vorderseite +z zur Straße), h hoch; hind: Hindernis für Körper und Schüsse
export const MOEBEL = {
  haltestelle: { l: 4.0, b: 1.6, h: 2.5, hind: true }, altglas: { l: 1.5, b: 1.4, h: 1.7, hind: true }, litfass: { l: 1.25, b: 1.25, h: 3.2, hind: true },
  telefonzelle: { l: 1.05, b: 1.05, h: 2.3, hind: true }, muellhaus: { l: 2.6, b: 1.4, h: 1.4, hind: true }, verteilerkasten: { l: 0.6, b: 0.5, h: 1.25, hind: true },
  strommast: { l: 0.3, b: 0.3, h: 9, hind: true }, hydrant: { l: 0.35, b: 0.35, h: 0.95, hind: true }, bank: { l: 2.45, b: 0.67, h: 0.87, hind: true },
  muelleimer: { l: 0.5, b: 0.5, h: 0.95, hind: true }, briefkasten: { l: 0.6, b: 0.45, h: 1.3, hind: true }, streugut: { l: 1.1, b: 0.65, h: 0.8, hind: true },
  schaukel: { l: 4.0, b: 2.2, h: 2.3, hind: false }, wippe: { l: 3.2, b: 0.4, h: 0.7, hind: false }, klettergeruest: { l: 3.5, b: 0.7, h: 1.6, hind: false },
  pflanzkuebel: { l: 1.6, b: 0.8, h: 0.7, hind: true }, kotbeutel: { l: 0.3, b: 0.25, h: 1.3, hind: false }, parkautomat: { l: 0.45, b: 0.32, h: 1.6, hind: true },
  leitwand: { l: 1.54, b: 0.64, h: 0.83, hind: true },   // 0.99.150 Betonleitwand (Poly Haven concrete_road_barrier, CC0, Amal Kumar; Maße des Modells), Abschnitte an Einfallstraßen und Hauptstraßen-Einmündungen
  poller: { l: 0.16, b: 0.16, h: 0.95, hind: false }, fahrradstaender: { l: 2.4, b: 0.7, h: 0.85, hind: false },   // Poller/Bügel: Wege bleiben für Fahrzeuge und Menschen offen
};
export const SPERRE = { anteil: 0.1, ab: 9, reihe: 4.5 };   // 13.12. Slalom-Sperren an Einfahrten von Wohnstraßen
export const SPIEL = { erster: 9, takt: 21, einmuendung: 6, rand: 0.1 };   // 13.12. Spielstraßen: erster Kübel nach 9 m, dann alle 21 m, 6 m Abstand zu anderen Fahrbahnen
export const REGEL = { haeuschenAnteil: 0.6, streugutAnteil: 0.6, verteilerAnteil: 0.3, litfassZahl: 4, litfassAb: 180, muellhausFlaeche: [60, 200], muellhausAnteil: 0.07, muellhausMax: 80, mastTakt: 42, kotbeutelZahl: 8, leitwandEinfall: 6, leitwandTief: 55, leitwandEin: 0.5, leitwandMax: 70 };

const glattMerk = new WeakMap(), gp = s => { let p = glattMerk.get(s); if (!p) glattMerk.set(s, p = s.p.length >= 6 ? glatteLinie(s.p) : s.p); return p; };
const rd = v => Math.round(v * 100) / 100, rw = v => Math.round(Math.atan2(Math.sin(v), Math.cos(v)) * 1000) / 1000;
function fussPunkt(liste, x, z, max = 30) {
  let best = null;
  for (const s of liste) { const p = gp(s); for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l2 = dx * dx + dz * dz; if (l2 < 1e-6) continue;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), fx = ax + dx * u, fz = az + dz * u, d = Math.hypot(x - fx, z - fz);
    if (d < max && (!best || d < best.d)) { const l = Math.sqrt(l2); best = { s, d, fx, fz, ux: dx / l, uz: dz / l }; }
  } }
  return best;
}
const flaeche = r => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return Math.abs(a / 2); };
const mitte = r => r.reduce((m, q) => [m[0] + q[0] / r.length, m[1] + q[1] / r.length], [0, 0]);

// [{ art, x, z, w }] – w: Drehung um die Senkrechte, lokale +z (Vorderseite) zeigt nach (sin w, cos w)
// frei(x, z, r): true, wenn dort nichts steht (Kollision ohne Innenräume); ringe: Hausumrisse (welt/haeuser_grund.json)
export function moebelRechnen({ strassen: sj, ausstattung: a = {}, halb, frei = () => true, ringe = [], haeuser = null }) {   // haeuser: haeuser_info.json (kl), sonst zählt nur die Fläche
  const alle = (sj?.strassen ?? []).filter(s => s.p?.length >= 4), fahr = alle.filter(s => istFahrbahn(s) && (RANG[s.t] ?? -1) >= 0 && s.t !== 'service'), P = a.punkte ?? {};
  const R = halb !== undefined ? rahmenVon(halb) : null, drin = (x, z, r = 4) => !R || (x > R.xw + r && x < R.xe - r && z > R.zn + r && z < R.zs - r);
  const aus = [];
  const fahrP = alle.filter(s => istFahrbahn(s) && (RANG[s.t] ?? -1) >= 0);   // 0.99.152 mit Zufahrten/Parkplatzwegen (service) für Parkscheinautomaten
  // Platz prüfen: Mitte und Ecken der Grundfläche frei, nichts anderes zu nah
  const passt = (art, x, z, w) => {
    const m = MOEBEL[art], c = Math.cos(w), s = Math.sin(w), hl = m.l / 2, hb = m.b / 2;
    if (!drin(x, z)) return false;
    // 0.99.152 Gregor 11.12.: Kotbeutelspender nie auf der Fahrbahn (mind. 0,4 m neben dem Rand), Parkscheinautomaten nur am Fahrbahnrand (höchstens 3 m davon entfernt)
    if (art === 'kotbeutel' || art === 'parkautomat') { const f = fussPunkt(art === 'parkautomat' ? fahrP : fahr, x, z, 30), d = f ? f.d - f.s.b / 2 : 99; if (d < 0.4 || (art === 'parkautomat' && d > 3)) return false; }
    for (const [u, v] of [[0, 0], [hl, hb], [-hl, hb], [hl, -hb], [-hl, -hb]]) if (!frei(x + u * c + v * s, z - u * s + v * c, 0.15)) return false;
    return !aus.some(o => Math.hypot(o.x - x, o.z - z) < (Math.max(m.l, m.b) + Math.max(MOEBEL[o.art].l, MOEBEL[o.art].b)) / 2 + 0.3);
  };
  const setze = (art, x, z, w) => { if (!passt(art, x, z, w)) return false; aus.push({ art, x: rd(x), z: rd(z), w: rw(w) }); return true; };
  // neben der nächsten Fahrbahn auf den Gehweg: ab m hinter dem Fahrbahnrand, Vorderseite zur Straße; versucht ein paar Lagen längs
  const amRand = (art, x, z, ab, opt = {}) => {
    const f = fussPunkt(opt.liste ?? fahr, x, z, opt.max ?? 25); if (!f) return opt.sonst ? setze(art, x, z, 0) : false;
    let sx = Math.sign((x - f.fx) * -f.uz + (z - f.fz) * f.ux) || 1; if (opt.seite) sx = opt.seite;
    const nx = -f.uz * sx, nz = f.ux * sx, rand = f.s.b / 2 + ab + MOEBEL[art].b / 2, w = Math.atan2(-nx, -nz) + (opt.quer ? Math.PI / 2 : 0);
    for (const t of opt.laengs ?? [0, 1.5, -1.5, 3, -3]) if (setze(art, f.fx + nx * rand + f.ux * t, f.fz + nz * rand + f.uz * t, w)) return aus[aus.length - 1];
    return false;
  };
  // Punkte aus OSM: an Ort und Stelle (Blick zur Straße); liegt einer auf der Fahrbahn, an den Rand
  const ausOsm = (art, x, z, ab = 0.6) => {
    const f = fussPunkt(fahr, x, z, 15);
    if (!f) return setze(art, x, z, hash01(Math.round(x), Math.round(z), 5) * 6.283);
    if (f.d < f.s.b / 2 + 0.3) return amRand(art, x, z, ab);
    const w = Math.atan2(f.fx - x, f.fz - z);
    for (const [dx, dz] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) if (setze(art, x + dx, z + dz, w)) return true;
    return false;
  };
  // 1. Haltestellen: Wartehäuschen hinter dem Haltestellenschild (wenn Platz), Mülleimer daneben
  for (const [x, z] of P.haltestelle ?? []) {
    const f = fussPunkt(fahr, x, z, 14); if (!f) continue;
    const seite = Math.sign((x - f.fx) * -f.uz + (z - f.fz) * f.ux) || 1;
    const h = hash01(Math.round(x), Math.round(z), 4) < REGEL.haeuschenAnteil ? amRand('haltestelle', x, z, 1.3, { seite, quer: false, laengs: [3, 5, -3, 7] }) : null;
    amRand('muelleimer', x, z, 0.5, { seite, laengs: [-1.4, 1.4, -2.4] });
    void h;
  }
  // 2. OSM-Punkte
  for (const [x, z, typ] of P.hydrant ?? []) if (!typ) ausOsm('hydrant', x, z, 0.4);
  for (const [x, z] of P.bank ?? []) { if (ausOsm('bank', x, z, 0.8) && hash01(Math.round(x), Math.round(z), 6) < 0.5) amRand('muelleimer', x, z, 0.6, { laengs: [1.5, -1.5] }); }
  for (const [x, z] of P.muelleimer ?? []) ausOsm('muelleimer', x, z, 0.4);
  for (const [x, z] of P.briefkasten ?? []) ausOsm('briefkasten', x, z, 0.4);
  for (const [x, z] of P.kotbeutel ?? []) ausOsm('kotbeutel', x, z, 0.4);
  for (const [x, z] of P.parkautomat ?? []) amRand('parkautomat', x, z, 0.5, { max: 14, liste: fahrP, laengs: [0, 1.5, -1.5, 3, -3, 5, -5] });   // 0.99.152 am Fahrbahnrand (Parkstreifen/Parkplatz), nicht mehr mitten in der Wiese
  for (const [x, z] of P.poller ?? []) setze('poller', x, z, 0);
  for (const [x, z] of P.fahrradstaender ?? []) ausOsm('fahrradstaender', x, z, 0.5);
  // 13.12. Paket C3 (beide Spielarten): an einem Teil der Einfahrten von Wohnstraßen (von einer größeren Straße aus) eine Slalom-Sperre aus drei Pflanzkübeln,
  // quer und abwechselnd vom linken und rechten Rand – Fahrzeuge kommen langsam durch, nichts wird ganz zugestellt
  for (const s of fahr.filter(s => s.t === 'residential' && s.b >= 4.5)) {
    const p = gp(s);
    for (const ende of [0, 1]) {
      const ex = ende ? p[p.length - 2] : p[0], ez = ende ? p[p.length - 1] : p[1];
      if (hash01(Math.round(ex), Math.round(ez), 61) >= SPERRE.anteil) continue;
      const h = fussPunkt(fahr.filter(o => o !== s && (RANG[o.t] ?? -1) >= RANG.residential), ex, ez, 12); if (!h || h.d > h.s.b / 2 + 2.5) continue;
      // Punkte längs der Straße ab dem Ende (Abstand t)
      const bei = t => { let rest = t; const n = p.length / 2; for (let k = 0; k + 1 < n; k++) { const i = ende ? (n - 1 - k) * 2 : k * 2, j = ende ? i - 2 : i + 2, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], l = Math.hypot(dx, dz); if (l < 1e-6) continue; if (rest <= l) return { x: p[i] + dx / l * rest, z: p[i + 1] + dz / l * rest, ux: dx / l, uz: dz / l }; rest -= l; } return null; };
      let seite = hash01(Math.round(ex), Math.round(ez), 62) < 0.5 ? 1 : -1;
      for (let r = 0; r < 3; r++) {
        const q = bei(h.s.b / 2 + SPERRE.ab + r * SPERRE.reihe); if (!q) break;
        const nx = -q.uz * seite, nz = q.ux * seite, o = s.b / 2 - MOEBEL.pflanzkuebel.l / 2 - 0.1;
        setze('pflanzkuebel', q.x + nx * o, q.z + nz * o, Math.atan2(-q.ux, -q.uz)); seite = -seite;
      }
    }
  }
  // 13.12. Paket C2: Spielstraßen (verkehrsberuhigt) – Pflanzkübel abwechselnd am Fahrbahnrand, längs, nicht in Einmündungen (SPIEL)
  for (const s of fahr.filter(s => s.t === 'living_street')) {
    const p = gp(s), andere = fahr.filter(o => o !== s); let lauf = 0, naechst = SPIEL.erster, seite = hash01(Math.round(p[0]), Math.round(p[1]), 9) < 0.5 ? 1 : -1;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l = Math.hypot(dx, dz); if (l < 1e-6) continue;
      const ux = dx / l, uz = dz / l;
      while (naechst <= lauf + l) {
        const t = naechst - lauf, x = ax + ux * t, z = az + uz * t; naechst += SPIEL.takt;
        const o = fussPunkt(andere, x, z, 30); if (o && o.d < o.s.b / 2 + SPIEL.einmuendung) continue;
        const nx = -uz * seite, nz = ux * seite, r = s.b / 2 - MOEBEL.pflanzkuebel.b / 2 - SPIEL.rand;
        if (setze('pflanzkuebel', x + nx * r, z + nz * r, Math.atan2(-nx, -nz))) seite = -seite;
      }
      lauf += l;
    }
  }
  for (const [x, z] of P.wertstoff ?? []) {   // Wertstoffinsel: drei Altglascontainer (weiß, braun, grün) nebeneinander
    const f = fussPunkt(fahr, x, z, 25), w = f ? Math.atan2(f.fx - x, f.fz - z) : 0, qx = Math.cos(w), qz = -Math.sin(w);
    for (const [k, t] of [[0, -1.7], [1, 0], [2, 1.7]]) { for (const v of [0, 0.8, -0.8]) if (setze('altglas', x + qx * t - Math.sin(w) * v, z + qz * t - Math.cos(w) * v, w)) { aus[aus.length - 1].farbe = k; break; } }
  }
  for (const [x, z, umriss] of P.spielplatz ?? []) {   // Spielplatz: Schaukel, Wippe, Klettergerüst, Bank und Mülleimer im Umriss
    const ring = []; for (let i = 0; i + 1 < (umriss?.length ?? 0); i += 2) ring.push([umriss[i], umriss[i + 1]]);
    const im = (px, pz) => ring.length < 3 || imPolygon(ring, px, pz), w0 = hash01(Math.round(x), Math.round(z), 7) * 6.283;
    for (const [art, r, dw] of [['schaukel', 0, 0], ['wippe', 5, 1.2], ['klettergeruest', 5, 3.3], ['bank', 7, 4.6], ['muelleimer', 7.5, 5.3]]) {
      for (let k = 0; k < 4; k++) { const a2 = w0 + dw + k * 0.5, px = x + Math.sin(a2) * r, pz = z + Math.cos(a2) * r; if (im(px, pz) && setze(art, px, pz, art === 'bank' || art === 'muelleimer' ? Math.atan2(x - px, z - pz) : w0)) break; }
    }
  }
  // 3. Einmündungen: Streugutbehälter (rechts an der Nebenstraße), Verteilerkästen (links), Litfaßsäulen an den größten
  const ein = einmuendungen(alle), litfass = [];
  for (const e of ein) {
    const p = e.p ?? gp(e.s), q = vomEnde(p, e.ende, e.h.b / 2 + 6); if (!q || !drin(q.x, q.z, 8)) continue;
    const h = hash01(Math.round(e.fx), Math.round(e.fz), 9), rx = -q.tz, rz = q.tx, ab = e.s.b / 2;
    if (RANG[e.h.t] >= 2 && h < REGEL.streugutAnteil) setze('streugut', q.x + rx * (ab + 1.1), q.z + rz * (ab + 1.1), Math.atan2(-rx, -rz));
    else if (h < REGEL.streugutAnteil + REGEL.verteilerAnteil) setze('verteilerkasten', q.x - rx * (ab + 0.9), q.z - rz * (ab + 0.9), Math.atan2(rx, rz));
    if (RANG[e.h.t] >= 3) litfass.push({ e, q, h });
  }
  litfass.sort((u, v) => u.h - v.h);
  let nl = 0;
  for (const { e, q } of litfass) {
    if (nl >= REGEL.litfassZahl || aus.some(o => o.art === 'litfass' && Math.hypot(o.x - q.x, o.z - q.z) < REGEL.litfassAb)) continue;
    const rx = -q.tz, rz = q.tx, ab = e.s.b / 2 + 2.2;
    if (setze('litfass', q.x - rx * ab - q.tx * 3, q.z - rz * ab - q.tz * 3, 0)) nl++;
  }
  // 4. Markt, Rathaus, Schule: Telefonzelle, Pflanzkübel, Bänke
  for (const o of sj?.orte ?? []) {
    if (o.art === 'markt' || o.art === 'rathaus') { amRand('telefonzelle', o.x, o.z, 1.0, { max: 40 }); for (const t of [-6, 6]) amRand('pflanzkuebel', o.x, o.z, 0.8, { max: 40, laengs: [t, t + 2, t - 2] }); }
    if (o.art === 'schule' || o.art === 'kinderhaus' || o.art === 'rathaus') amRand('bank', o.x, o.z, 1.0, { max: 40, laengs: [4, -4, 8] });
  }
  // 5. Mülltonnenhäuschen: 13.12. Gregor „nur vor Einfamilienhäusern“ – Wohnhaus mit 60–200 m² Grundfläche (vorher große Wohnhäuser ab 380 m²), an der Hausecke zur Straße, 1,5 m vor der Wand
  let nm = 0;
  for (let i = 0; i < ringe.length && nm < REGEL.muellhausMax; i++) {
    const r = ringe[i], fl = r.length < 3 ? 0 : flaeche(r); if (fl < REGEL.muellhausFlaeche[0] || fl > REGEL.muellhausFlaeche[1] || (haeuser && haeuser[i]?.kl !== 'wohn') || hash01(i, 3, 11) > REGEL.muellhausAnteil) continue;
    const [mx, mz] = mitte(r), f = fussPunkt(fahr, mx, mz, 45); if (!f) continue;
    let best = null; for (const q of r) { const d = Math.hypot(q[0] - f.fx, q[1] - f.fz); if (!best || d < best.d) best = { q, d }; }
    const dx = best.q[0] - mx, dz = best.q[1] - mz, l = Math.hypot(dx, dz) || 1, wx = f.fx - best.q[0], wz = f.fz - best.q[1], wl = Math.hypot(wx, wz) || 1;
    const x = best.q[0] + dx / l * 1.2 + wx / wl * 1.6, z = best.q[1] + dz / l * 1.2 + wz / wl * 1.6;
    if (setze('muellhaus', x, z, Math.atan2(wx, wz))) nm++;
  }
  // 6. Holzmasten an Feldwegen (Stromleitung am Ortsrand), Hundekotbeutelspender an Fußwegen
  alle.forEach((s, nr) => {
    if (s.t !== 'track') return; const p = gp(s); let weg = REGEL.mastTakt * hash01(nr, 1, 12);
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l = Math.hypot(dx, dz); if (l < 0.01) continue;
      for (; weg < l; weg += REGEL.mastTakt) { const ux = dx / l, uz = dz / l, x = ax + ux * weg - uz * (s.b / 2 + 2.2), z = az + uz * weg + ux * (s.b / 2 + 2.2); setze('strommast', x, z, Math.atan2(ux, uz)); }
      weg -= l;
    }
  });
  const fuss = alle.filter(s => s.t === 'footway' || s.t === 'path');
  let nk = 0;
  for (let i = 0; i < fuss.length && nk < REGEL.kotbeutelZahl; i++) {
    if (hash01(i, 2, 13) > 0.25) continue; const p = gp(fuss[i]), f = fussPunkt(fahr, p[0], p[1], 12); if (!f) continue;
    if (amRand('kotbeutel', p[0], p[1], 0.8, { max: 14, laengs: [0, 1.5, -1.5, 3, -3] })) nk++;   // 0.99.152 am Gehwegrand statt auf der Fahrbahn (Fußwegpunkt liegt oft auf der Straße)
  }
  // 7. 0.99.150 Betonleitwände (Gregor 11.12., Kriegsschauplatz): am Gehwegrand, nie auf der Fahrbahn (Kolonnen und Fahrzeuge bleiben frei) –
  //    Einfallstraßen (Bundes-/Staatsstraßen bis zum Kartenrand): je Seite 6 Stücke hintereinander in leitwandTief m Entfernung zum Rand; Hauptstraßen-Einmündungen: jedes 1/leitwandEin-te
  //    mit vier Stücken an der Ecke. Reihenfolge am Ende der Möbelliste: die Ids der übrigen Möbel ändern sich nicht.
  if (R) {
    const wand = (s, q, seite, stuecke) => {   // q: Punkt der Linie (x, z, tx, tz); seite ±1; Stücke längs der Linie am Gehwegrand
      const nx = -q.tz * seite, nz = q.tx * seite, ab = s.b / 2 + 1.3 + MOEBEL.leitwand.b / 2, w = Math.atan2(-q.tz, q.tx);
      for (let k = 0; k < stuecke; k++) { const t = (k - (stuecke - 1) / 2) * (MOEBEL.leitwand.l + 0.32); const px = q.x + nx * ab + q.tx * t, pz = q.z + nz * ab + q.tz * t, f = fussPunkt(fahr, px, pz, 12); if (f && f.d < f.s.b / 2 + 0.5) continue; setze('leitwand', px, pz, w); }   // nie auf einer (auch kreuzenden) Fahrbahn
    };
    let nw = 0;
    for (const s of fahr) {
      if ((RANG[s.t] ?? 0) < 3) continue; const p = gp(s);
      for (const ende of [0, 1]) {
        const x = ende ? p[p.length - 2] : p[0], z = ende ? p[p.length - 1] : p[1];
        if (Math.min(x - R.xw, R.xe - x, z - R.zn, R.zs - z) > 25) continue;   // Einfallstraße: erreicht den Kartenrand
        const q = vomEnde(p, ende, REGEL.leitwandTief); if (!q?.ganz || !drin(q.x, q.z, 8)) continue;
        if (aus.some(o => o.art === 'leitwand' && Math.hypot(o.x - q.x, o.z - q.z) < 60)) continue;
        for (const seite of [1, -1]) wand(s, q, seite, REGEL.leitwandEinfall);
        nw++;
      }
    }
    for (const e of ein) {
      if ((RANG[e.h.t] ?? 0) < 2 || e.h.b < 6 || hash01(Math.round(e.fx), Math.round(e.fz), 160) > REGEL.leitwandEin || aus.filter(o => o.art === 'leitwand').length >= REGEL.leitwandMax) continue;
      const q = { x: e.fx + e.hx * (e.s.b / 2 + 5), z: e.fz + e.hz * (e.s.b / 2 + 5), tx: e.hx, tz: e.hz }, seite = hash01(Math.round(e.fx), Math.round(e.fz), 161) < 0.5 ? 1 : -1;
      wand(e.h, q, seite, 4);
    }
  }
  return aus;
}

// 25.12. Kertsch (keine ausstattung.json): vor den Eingängen der Plattenbauten stehen sich zwei Bänke gegenüber; dort sitzen die Bewohner (server/menschalltag.mjs)
const BANK_VOR = { anteil: 0.75, vor: [2.1, 2.8, 3.6], quer: 1.75 };   // m vor der Wand, seitlich der Tür
export function krimBaenke({ haeuser, frei = () => true }) {
  const aus = [], M = MOEBEL.bank;
  (haeuser ?? []).forEach((h, i) => {
    if (!h?.tuer || h.kl !== 'wohn' || h.etagen < 4 || !String(h.id).startsWith('KRT_') || hash01(i, 5, 17) > BANK_VOR.anteil) return;
    const [tx, , tz, nx, nz] = h.tuer, l = Math.hypot(nx, nz) || 1, ux = -nz / l, uz = nx / l;
    for (const s of [1, -1]) for (const vor of BANK_VOR.vor) {
      const x = tx + nx / l * vor + ux * s * BANK_VOR.quer, z = tz + nz / l * vor + uz * s * BANK_VOR.quer, w = Math.atan2(-ux * s, -uz * s), c = Math.cos(w), sn = Math.sin(w);
      if (![[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].every(([u, v]) => frei(x + u * M.l / 2 * c + v * M.b / 2 * sn, z - u * M.l / 2 * sn + v * M.b / 2 * c, 0.12))) continue;
      aus.push({ art: 'bank', x: rd(x), z: rd(z), w: rw(w) }); break;
    }
  });
  return aus;
}

// Hindernisse für die Kollision (wie Kisten: { x, z, w, l, b, h, kiste }; dort liegt l längs (sin w, cos w), hier längs der lokalen x-Achse → w + π/2)
// 9.12. mid = Index in der ganzen Möbelliste (Id für Server ↔ Client), umfahr: Panzer und Lkw fahren hindurch (gemeinsam/moebelbruch.mjs)
export const hindernisse = moebel => moebel.flatMap((m, mid) => MOEBEL[m.art]?.hind ? [{ x: m.x, z: m.z, w: m.w + Math.PI / 2, l: MOEBEL[m.art].l, b: MOEBEL[m.art].b, h: MOEBEL[m.art].h, kiste: true, moebel: m.art, mid, umfahr: true }] : []);
// alle Möbel (auch ohne Kollision) für MoebelBruch, Index = Id
// 13.12. durchsuchbare Straßenmöbel als Behälter (Server und Client rechnen die Möbel gleich, darum gleiche Ids „m“ + Index)
export const strassenBehaelter = moebel => moebel.flatMap((m, i) => (m.art === 'streugut' || m.art === 'kotbeutel' ? [{ id: 'm' + i, art: m.art, x: m.x, z: m.z, b: m.w ?? 0 }] : []));
export const umfahrListe = moebel => moebel.map(m => ({ x: m.x, z: m.z, w: m.w + Math.PI / 2, l: MOEBEL[m.art].l, b: MOEBEL[m.art].b }));
