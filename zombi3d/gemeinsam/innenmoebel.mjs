// Möbel für die Räume eines Hausplans (M4a): je Raumtyp eine Liste (nach dem 2D-Vorbild MOEBEL_JE_RAUM), Möbel stehen mit dem Rücken an einer Wand, nie in
// Türzonen (1,6 × 1,7 m beiderseits einer Tür), hohe Möbel nie vor Fenstern, Küchenzeile aus aneinandergereihten 0,6-m-Elementen. Danach prüft eine Flutfüllung
// mit Spielerradius (0,4 m), ob Eingang, beide Seiten jeder Innentür und die Zugangspunkte aller Behälter erreichbar sind; sonst fliegt das zuletzt gestellte Möbel raus.
import { MOEBEL } from './moebelkatalog.mjs';
import { wandStuecke, stueckAus, stueck, stueckeUeberlappen, kreisTrifft } from './innenstuecke.mjs';
import { raeumeAusstatten } from './innenextra.mjs';
import { lagerhalle, ladenhalle } from './innenhalle.mjs';
import { geheimStellen } from './innengeheim.mjs';
const FREI_ANTEIL = 0.15;   // 0.99.60 begehbarer Mindestanteil je Raum (vorher lagen rund 1 % der Räume darunter)
const FREI_BLEIBT = new Set(['versteckschrank', 'geheimregal']), FREI_ZULETZT = new Set(['bett', 'klo', 'waschbecken']);   // Verstecke (P7) nie, Grundausstattung zuletzt
const KOERPER_RADIUS = 0.4;   // Planungsradius für die Möbel-Erreichbarkeit (unabhängig vom Spielerradius: Layouts bleiben stabil, Wege großzügig)

const REZEPT = {
  flur: ['kommode', 'garderobe', 'pflanze', 'teppich'],
  wohnzimmer: ['sofa', 'couchtisch', 'fernsehschrank', 'buecherschrank', 'sessel', 'pflanze', 'teppich'],
  kueche: ['@zeile', 'esstisch', 'muelleimer'],
  wohnkueche: ['@zeile', 'sofa', 'couchtisch', 'fernsehschrank', 'esstisch', 'muelleimer'],
  bad: ['badewanne', 'klo', 'waschbecken', 'badschrank', 'waschmaschine'],
  schlafzimmer: ['bett', 'kleiderschrank', 'nachttisch', 'nachttisch', 'kommode', 'teppich'],
  abstell: ['regal', 'regal', 'karton', 'karton', 'waschmaschine'],
  kinderzimmer: ['bett', 'kleiderschrank', 'nachttisch', 'teppich'],
};
const ZEILE = ['kuehlschrank', 'kschrank', 'herd', 'spuele', 'kschrank'];
const r3 = v => Math.round(v * 1000) / 1000;
export const TUER_FREI_B = 0.75, TUER_FREI_T = 1.2;   // halbe Breite (Tür 1,1 m + 0,2 m) und Tiefe (je Seite) der freien Fläche an Türen
export const OG_TREPPE_RAND = 1.3;   // m: so viel breiter als das Treppenloch (Geländer + Gang) bleibt im Obergeschoss frei
export const BEDIEN_T = 0.7;   // m vor der Vorderseite eines Behälters, in denen kein Möbel stehen darf (Bedienfläche)
export const ZUGANG = 0.55;   // m vor der Vorderseite eines Behälters, an dem der Spieler stehen muss

export function moebelPlatzieren(k) {
  const { plan, rnd, zellen, raumVonZelle, zelleAn, lok, welt, maskeW, raeume } = k, theta = plan.theta;
  const innenStk = plan.waende.filter(w => !w.aus).flatMap(wandStuecke), aussenStk = plan.waende.filter(w => w.aus).flatMap(wandStuecke);
  const tuerZonen = plan.tueren.map(t => stueck(t.x, t.z, -t.nz, t.nx, TUER_FREI_B, TUER_FREI_T));   // Durchgang: vor und hinter jeder Tür bleiben 1,2 m frei (0.35.2; vorher 0,85 m: ein Schrank stand dicht vor der Öffnung)
  for (const z of plan.zugaenge ?? []) tuerZonen.push(stueck(z.x, z.z, -z.nz, z.nx, z.b / 2 + 0.4, 1.7));   // Zugänge des Safehouse: davor bleibt Platz zum Nageln und Klettern
  for (const sp of plan.sperre ?? []) tuerZonen.push(stueckAus(sp.x, sp.z, sp.w, sp.b, sp.t));   // Treppe + Zugang bzw. Treppenöffnung + Ausgang bleiben frei
  if (plan.istOg && plan.sperre?.[0]) { const sp = plan.sperre[0]; tuerZonen.push(stueckAus(sp.x, sp.z, sp.w, sp.b + OG_TREPPE_RAND, sp.t + 0.6)); }   // Obergeschoss: neben dem Treppenloch bleibt ein Gang frei (0.35.2; Zombies fanden sonst den Weg zum Treppenausgang nicht)
  const fensterZonen = plan.fenster.map(f => stueck(f.x, f.z, -f.nz, f.nx, f.b / 2 + 0.15, 0.45));
  const W = [0, 1, 2, 3].map(i => Math.PI / 2 - theta + i * Math.PI / 2);
  const gestellt = [];   // { art, x, z, w, stk, raum, y? }
  const kreisInnen = (s, x, z, r) => kreisTrifft(s, x, z, r);
  // ---- Prüfung: Erreichbarkeit mit Spielerradius
  const R = KOERPER_RADIUS + 0.03, ST = 0.1;   // 3 cm Reserve gegen Rundungen
  const zugang = g => { const m = MOEBEL[g.art]; return [g.x + Math.sin(g.w) * (m.t / 2 + ZUGANG), g.z + Math.cos(g.w) * (m.t / 2 + ZUGANG)]; };
  const [bx0, bz0, bx1, bz1] = plan.bbox, nx = Math.ceil((bx1 - bx0) / ST) + 1, nz = Math.ceil((bz1 - bz0) / ST) + 1, ring = plan.ring;
  const grundBlock = new Uint8Array(nx * nz), wandAlle = innenStk.concat(aussenStk);   // 1 = blockiert (außerhalb des Umrisses oder Wand näher als R)
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = bx0 + i * ST, z = bz0 + j * ST; grundBlock[i * nz + j] = inPoly(ring, x, z) && !wandAlle.some(s => kreisTrifft(s, x, z, R)) ? 0 : 1; }
  const stempel = (blk, s) => {   // Möbelstück blockiert alle Zellen, deren Mitte näher als R am Rechteck liegt
    const e = Math.abs(s.ux) * s.hl + Math.abs(s.uz) * s.ht + R + 0.05, f = Math.abs(s.uz) * s.hl + Math.abs(s.ux) * s.ht + R + 0.05;
    for (let i = Math.max(0, Math.floor((s.cx - e - bx0) / ST)); i <= Math.min(nx - 1, Math.ceil((s.cx + e - bx0) / ST)); i++)
      for (let j = Math.max(0, Math.floor((s.cz - f - bz0) / ST)); j <= Math.min(nz - 1, Math.ceil((s.cz + f - bz0) / ST)); j++) if (kreisTrifft(s, bx0 + i * ST, bz0 + j * ST, R)) blk[i * nz + j] = 1;
  };
  const zelle = (x, z) => [Math.round((x - bx0) / ST), Math.round((z - bz0) / ST)];
  const flut = blk => {   // von der Eingangszelle erreichbare Zellen (Spielerradius schon eingerechnet)
    const [si, sj] = zelle(...plan.eingang), gesehen = new Uint8Array(nx * nz); if (blk[si * nz + sj]) return gesehen;
    const reihe = new Int32Array(nx * nz); let kopf = 0, ende = 0; reihe[ende++] = si * nz + sj; gesehen[si * nz + sj] = 1;
    while (kopf < ende) {
      const c = reihe[kopf++], i = (c / nz) | 0, j = c - i * nz;
      for (const m of [c + nz, c - nz, c + 1, c - 1]) { if (m < 0 || m >= nx * nz || gesehen[m] || blk[m]) continue; const mi = (m / nz) | 0; if (Math.abs(mi - i) + Math.abs(m - mi * nz - j) !== 1) continue; gesehen[m] = 1; reihe[ende++] = m; }
    }
    return gesehen;
  };
  // Eingangspunkt: freie Zelle der größten zusammenhängenden Fläche, die dem Punkt hinter der Haustür am nächsten liegt
  { const komp = new Int32Array(nx * nz), groesse = [0]; let nr = 0;
    for (let c0 = 0; c0 < nx * nz; c0++) { if (grundBlock[c0] || komp[c0]) continue; nr++; groesse[nr] = 0; const reihe = [c0]; komp[c0] = nr;
      for (let h = 0; h < reihe.length; h++) { const c = reihe[h], i = (c / nz) | 0, j = c - i * nz; groesse[nr]++; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || grundBlock[u * nz + v] || komp[u * nz + v]) continue; komp[u * nz + v] = nr; reihe.push(u * nz + v); } } }
    const gross = groesse.indexOf(Math.max(...groesse)), [ex, ez] = plan.eingang, egal = plan.block; /* Hochhaus: die größte Fläche kann ein abgeteilter Nachbaraufgang sein */ let bestD = 1e9, bi = -1;
    for (let c = 0; c < nx * nz; c++) if (egal ? komp[c] > 0 : komp[c] === gross) { const i = (c / nz) | 0, j = c - i * nz, d = Math.hypot(bx0 + i * ST - ex, bz0 + j * ST - ez); if (d < bestD) { bestD = d; bi = c; } }
    if (bi >= 0) plan.eingang = [r3(bx0 + ((bi / nz) | 0) * ST), r3(bz0 + (bi - ((bi / nz) | 0) * nz) * ST)]; }
  const grundReich = flut(grundBlock);
  const grund = (x, z) => { const [i, j] = zelle(x, z); return i >= 0 && j >= 0 && i < nx && j < nz && grundReich[i * nz + j] === 1; };   // ohne Möbel erreichbar?
  // Ohne Möbel schon abgeschnitten? (Türseite frei, aber nicht erreichbar, oder Raum ohne erreichbaren Punkt) → UNERREICHBAR, bauePlan versucht es mit anderem Zufall
  const imRaum = (r, x, z) => r.polys.some(pg => inPoly(pg, x, z));
  for (const t of plan.tueren) if (!t.haus) for (const sg of [1, -1]) { const [i, j] = zelle(t.x + sg * t.nx * 0.75, t.z + sg * t.nz * 0.75); if (i >= 0 && j >= 0 && i < nx && j < nz && grundBlock[i * nz + j] === 0 && grundReich[i * nz + j] !== 1) plan.warnungen.push('UNERREICHBAR Türseite ' + t.id); }
  if (plan.treppe && (!grund(...plan.treppe.unten) || !grund(...plan.treppe.einstieg))) plan.warnungen.push('UNERREICHBAR Treppe');   // Zugang UND Einstieg in die Treppe
  // Obergeschoss: der Ausgang der Treppe (oben, sperre[1]) muss mit Körperradius erreichbar sein – von dort aus geht man hinunter (0.35.2; vorher nicht geprüft: Möbel neben dem Geländer konnten den Weg dorthin verengen, Zombies fanden die Treppe nicht)
  const treppeOben = plan.istOg && plan.sperre?.[1] ? [plan.sperre[1].x, plan.sperre[1].z] : null;
  if (treppeOben && !grund(...treppeOben)) plan.warnungen.push('UNERREICHBAR Treppe oben');
  { const ht = plan.tueren.find(t => t.haus); if (ht && !grund(ht.x, ht.z)) plan.warnungen.push('UNERREICHBAR Haustür ' + ht.id); }   // die Haustür selbst muss mit Körperradius passierbar sein
  for (const r of plan.raeume) { if (r.zu) continue; let da = false; for (let i = 0; i < nx && !da; i += 3) for (let j = 0; j < nz && !da; j += 3) if (grundReich[i * nz + j] === 1 && imRaum(r, bx0 + i * ST, bz0 + j * ST)) da = true; if (!da) plan.warnungen.push('UNERREICHBAR Raum ' + r.typ); }
  function fehlende() {
    const blk = grundBlock.slice(); for (const g of gestellt) if (g.stk) stempel(blk, g.stk);
    const ziele = [{ p: plan.eingang }]; if (plan.treppe) ziele.push({ p: plan.treppe.unten }, { p: plan.treppe.einstieg });
    for (const t of plan.tueren) if (!t.haus) for (const sg of [1, -1]) { const q = [t.x + sg * t.nx * 0.75, t.z + sg * t.nz * 0.75]; if (grund(...q)) ziele.push({ p: q }); }   // nur Türseiten mit Platz schon ohne Möbel
    if (treppeOben && grund(...treppeOben)) ziele.push({ p: treppeOben });
    for (const g of gestellt) if (MOEBEL[g.art].behaelter) ziele.push({ p: zugang(g), g });
    for (const z of plan.zugaenge ?? []) ziele.push({ p: [z.x - z.nx * 0.9, z.z - z.nz * 0.9] });
    const gesehen = flut(blk);
    return ziele.filter(({ p: [x, z] }) => { const [i, j] = zelle(x, z); return !(i >= 0 && j >= 0 && i < nx && j < nz && gesehen[i * nz + j] === 1); });
  }

  const bedien = (art, x, z, w) => { const m = MOEBEL[art]; return stueckAus(x + Math.sin(w) * (m.t / 2 + BEDIEN_T / 2), z + Math.cos(w) * (m.t / 2 + BEDIEN_T / 2), w, m.b - 0.04, BEDIEN_T); };
  function gueltig(art, x, z, w, raum, gross = 0, abstand = 0.06) {
    const m = MOEBEL[art], b = m.b + gross, t = m.t + gross, st = stueckAus(x, z, w, b, t), c = Math.cos(w), s = Math.sin(w);
    for (const [pu, pv] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0], [0, 0]]) {
      const px = x + (pu * b / 2) * c + (pv * t / 2) * s, pz = z - (pu * b / 2) * s + (pv * t / 2) * c;
      if (!maskeW(px, pz)) return null;
      const zi = zelleAn(...lok(px, pz)); if (zi < 0 || raumVonZelle(zi) !== raum) return null;
    }
    for (const s2 of innenStk) if (stueckeUeberlappen(st, s2, 0.04)) return null;
    if (m.behaelter && !grund(x + Math.sin(w) * (m.t / 2 + ZUGANG), z + Math.cos(w) * (m.t / 2 + ZUGANG))) return null;
    if (!m.flach) {
      // Bedienfläche der Behälter: nichts davor stellen (weder ein Möbel vor einen vorhandenen Behälter noch ein Behälter hinter ein Möbel)
      if (m.behaelter) { const bz = bedien(art, x, z, w); for (const g of gestellt) if (g.stk && !MOEBEL[g.art].flach && stueckeUeberlappen(bz, g.stk, 0)) return null; }
      for (const g of gestellt) if (g.stk && MOEBEL[g.art].behaelter && stueckeUeberlappen(st, bedien(g.art, g.x, g.z, g.w), 0)) return null;
      for (const z2 of tuerZonen) if (stueckeUeberlappen(st, z2, 0)) return null;
      if (m.h > 0.6 && !m.vorFenster) for (const z2 of fensterZonen) if (stueckeUeberlappen(st, z2, 0)) return null;
      for (const g of gestellt) if (g.stk && !MOEBEL[g.art].flach && stueckeUeberlappen(st, g.stk, abstand)) return null;
    }
    return st;
  }
  const wandNah = (art, x, z, w) => {   // Rücken an einer Wand (Außenwand außerhalb der Maske oder Innenwand)?
    const m = MOEBEL[art], px = x - Math.sin(w) * (m.t / 2 + 0.07), pz = z - Math.cos(w) * (m.t / 2 + 0.07);
    if (!maskeW(px, pz)) return true;
    return innenStk.some(s => kreisInnen(s, px, pz, 0.06));
  };
  const kandidaten = (art, raum, frei = false, gross = 0) => {
    const aus = [], m = MOEBEL[art];
    for (const zi of raeume[raum].zellen) {
      const c = zellen[zi];
      for (let u = c.u0; u <= c.u1; u += 0.15) for (let v = c.v0; v <= c.v1; v += 0.15) {
        const [x, z] = welt(u, v); if (!maskeW(x, z)) continue;
        for (const w of W) {
          if (!frei && !m.frei && !wandNah(art, x, z, w)) continue;
          const st = gueltig(art, x, z, w, raum, gross); if (st) aus.push({ x, z, w, st });
        }
      }
    }
    return aus;
  };
  const eintragen = (art, raum, c, extra = {}) => { const g = { art, x: r3(c.x), z: r3(c.z), w: r3(c.w), stk: MOEBEL[art].flach || MOEBEL[art].deko ? null : stueckAus(c.x, c.z, c.w, MOEBEL[art].b, MOEBEL[art].t), raum, ...extra }; gestellt.push(g); return g; };
  const wuerfeln = l => l[Math.floor(rnd() * l.length)];
  const setze = (art, raum) => { const l = kandidaten(art, raum); if (!l.length) return null; return eintragen(art, raum, wuerfeln(l)); };
  const neben = (vor, art, raum, seite) => {   // Anschluss an ein Element der Zeile: seitlich versetzt, gleiche Blickrichtung
    const m = MOEBEL[art], ax = Math.cos(vor.w), az = -Math.sin(vor.w), d = (MOEBEL[vor.art].b + m.b) / 2;
    const c = { x: vor.x + ax * (d + 0.005) * seite, z: vor.z + az * (d + 0.005) * seite, w: vor.w };
    return gueltig(art, c.x, c.z, c.w, raum, 0, 0) ? eintragen(art, raum, c) : null;   // Zeile: Elemente stoßen aneinander
  };

  plan.raeume.forEach((r, ri) => {
    for (const art of REZEPT[r.typ] ?? []) {
      if (art === '@zeile') {
        const l = kandidaten('kuehlschrank', ri); if (!l.length) continue;
        let vor = eintragen('kuehlschrank', ri, wuerfeln(l)), seite = 1;
        for (const a of ZEILE.slice(1)) { let n = neben(vor, a, ri, seite); if (!n) { seite = -seite; n = neben(gestellt.find(g => g.art === 'kuehlschrank' && g.raum === ri), a, ri, seite); } if (!n) break; vor = n; }
        continue;
      }
      const m = MOEBEL[art];
      if (art === 'couchtisch') {
        const sofa = gestellt.find(g => g.art === 'sofa' && g.raum === ri); if (!sofa) continue;
        const c = { x: sofa.x + Math.sin(sofa.w) * 1.2, z: sofa.z + Math.cos(sofa.w) * 1.2, w: sofa.w };
        if (gueltig(art, c.x, c.z, c.w, ri)) eintragen(art, ri, c); continue;
      }
      if (art === 'teppich') {
        const s2 = gestellt.find(g => (g.art === 'couchtisch' || g.art === 'bett') && g.raum === ri);
        if (s2) { const c = { x: s2.x, z: s2.z, w: s2.w }; if (maskeW(c.x, c.z)) eintragen(art, ri, c); } else if (maskeW(r.x, r.z)) eintragen(art, ri, { x: r.x, z: r.z, w: W[0] });
        continue;
      }
      if (art === 'esstisch') {
        const l = kandidaten(art, ri, true, 1.6); if (!l.length) continue;
        const c = wuerfeln(l), t = eintragen(art, ri, c);
        const ax = Math.cos(c.w), az = -Math.sin(c.w), fx = Math.sin(c.w), fz = Math.cos(c.w);
        for (const [a, b2] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const ox = ax * a * (m.b / 2 + 0.3) + fx * b2 * (m.t / 2 + 0.3), oz = az * a * (m.b / 2 + 0.3) + fz * b2 * (m.t / 2 + 0.3), sx = c.x + ox, sz = c.z + oz, w = Math.atan2(-ox, -oz);
          if (gueltig('stuhl', sx, sz, w, ri)) eintragen('stuhl', ri, { x: sx, z: sz, w });
        }
        void t; continue;
      }
      const g = setze(art, ri);
      if (g && art === 'fernsehschrank') gestellt.push({ art: 'fernseher', x: g.x, z: g.z, w: g.w, stk: null, raum: ri, y: 0.5, deko: true });
    }
  });

  // ---- Halle (Kirche = Safehouse): Lager statt Zimmermöbel. Rahmen: Haustür-Innenseite, d = Tiefe in die Halle, a = quer zur Wand.
  // Hinter der Tür eine Schikane aus Bretter-Barrikaden und Absperrungen (Durchgang 1,6 m), dahinter die Startplätze und die Safehouse-Kiste, links/rechts Feldbetten,
  // hinten Paletten mit Kisten; Fässer und Bretterstapel an den Seiten. Was nicht passt (Wand, Fenster, Erreichbarkeit), lässt die Prüfung weg.
  if (plan.halle === true) {
    const ht = plan.tueren.find(t => t.haus);
    if (ht) {
      const ix = -ht.nx, iz = -ht.nz, tx = -iz, tz = ix, P = (d, a) => ({ x: ht.x + ix * d + tx * a, z: ht.z + iz * d + tz * a }), wIn = Math.atan2(ix, iz);   // wIn: Vorderseite zeigt in die Halle
      const put = (art, d, a, w = wIn) => { const q = P(d, a); if (gueltig(art, q.x, q.z, w, 0, 0, 0.05)) eintragen(art, 0, { x: q.x, z: q.z, w }); };
      const quer = wIn + Math.PI / 2;   // Längsachse quer zur Hallenrichtung
      put('barrikade_bretter', 3.6, -2.2, quer + Math.PI / 2); put('barrikade_bretter', 3.6, 2.2, quer + Math.PI / 2);   // Breite entlang der Wand
      put('absperrung', 3.0, -4.6, quer + Math.PI / 2); put('absperrung', 3.0, 4.6, quer + Math.PI / 2);
      for (const a of [-6.5, 6.5]) { put('fass', 2.6, a); put('fass', 2.6, a + Math.sign(a) * 0.8); put('bretterstapel', 4.5, a + Math.sign(a) * 2.2, quer); }
      for (const sg of [-1, 1]) for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) put(r === 2 && c === 1 ? 'schlafsack' : 'feldbett', 9 + r * 2.7, sg * (5.6 + c * 1.25));   // zwei Blöcke Feldbetten
      for (let k = 0; k < 3; k++) { put('lagerpalette', 19, -3 + k * 3); put('lagerkiste', 19, -3 + k * 3, quer); put('lagerkiste_klein', 21, -3 + k * 3); }
      for (const [d, a] of [[7.5, -3.8], [7.5, 3.8], [8.2, 0]]) put('lagerkiste_klein', d, a);
      // Startplätze (zwei Reihen hinter der Schikane, Blick in die Halle) und Platz der Safehouse-Kiste (nahe, aber nicht im Weg)
      const start = []; for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) { const q = P(5.8 + r * 1.2, (c - 2) * 1.3); start.push({ x: r3(q.x), z: r3(q.z), blick: r3(wIn) }); }
      const kq = P(6.4, 4.4); plan.lager = { start, kiste: [r3(kq.x), r3(kq.z)] };
    }
  }

  if (plan.halle && plan.halle !== true) (plan.thema ? ladenhalle : lagerhalle)({ plan, rnd, gestellt, gueltig, eintragen });

  for (let fehl = fehlende(); fehl.length && gestellt.some(g => g.stk); fehl = fehlende()) {
    const z = fehl[0], solide = gestellt.filter(g => g.stk && g !== z.g);
    // Schuld ist das Möbel, nach dessen Entfernen am meisten Ziele wieder erreichbar sind (zuletzt gestellte zuerst, Behälter ungern); sonst das nächste am Ziel
    let weg = null, besser = fehl.length;
    for (const g of [...solide].reverse()) {
      const i = gestellt.indexOf(g); gestellt.splice(i, 1); const n = fehlende().length; gestellt.splice(i, 0, g);
      if (n < besser || (n === besser && weg && !MOEBEL[g.art].behaelter && MOEBEL[weg.art].behaelter && n < fehl.length)) { besser = n; weg = g; }
    }
    if (!weg) weg = solide.map(g => [g, Math.hypot(g.x - z.p[0], g.z - z.p[1])]).sort((a, b) => a[1] - b[1])[0]?.[0] ?? z.g;
    gestellt.splice(gestellt.indexOf(weg), 1); plan.warnungen.push('Möbel entfernt (Erreichbarkeit): ' + weg.art + ' wegen Ziel ' + z.p.map(v => v.toFixed(1)) + (z.g ? ' ' + z.g.art : ''));
  }
  if (fehlende().length) { plan.warnungen.push('Ziele auch ohne Möbel nicht erreichbar'); if (process.env.DBG) console.log('DBG', plan.id, JSON.stringify(fehlende().map(f => f.p))); }

  // ---- Zusatzmöbel, Zustand des Hauses, Kleinkram (P7): eigener Zufall, die Grundaufstellung oben bleibt davon unberührt
  raeumeAusstatten({ plan, gestellt, kandidaten, gueltig, eintragen, fehlende, raeume, maskeW, wandNah });

  // ---- 0.99.60 (Gregor, Punkt 11 „Pkt 1205: Räume zu eng“): Jeder Raum behält mindestens FREI_ANTEIL seiner Bodenfläche (ohne Wände) begehbar, vom Eingang aus
  // erreichbar; sonst fallen die zuletzt gestellten festen Möbel des Raums weg (keine Behälter, keine Verstecke; Bett/Klo/Waschbecken zuletzt), samt dem, was
  // darauf steht. Vorher füllten Badmöbel schmale Räume fast ganz (Bad bei Pkt 1205: 1,5 % frei).
  if (!plan.halle) plan.raeume.forEach((r, ri) => {
    const boden = []; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (!grundBlock[i * nz + j] && imRaum(r, bx0 + i * ST, bz0 + j * ST)) boden.push(i * nz + j);
    if (boden.length < 20) return;
    const anteil = (ohne = false) => { const blk = grundBlock.slice(); if (!ohne) for (const g of gestellt) if (g.stk) stempel(blk, g.stk); const reich = flut(blk); let n = 0; for (const c of boden) n += reich[c]; return n / boden.length; };
    if (anteil(true) < FREI_ANTEIL * 2) return;   // schon ohne Möbel kaum begehbar (Treppe, Engstelle): Möbel helfen da nicht
    for (let runde = 0; runde < 6 && anteil() < FREI_ANTEIL; runde++) {
      const kann = [...gestellt].reverse().filter(q => q.stk && q.raum === ri && !MOEBEL[q.art].behaelter && !FREI_BLEIBT.has(q.art));
      const g = kann.find(q => !FREI_ZULETZT.has(q.art)) ?? kann[0]; if (!g) break;   // Bett, Klo, Waschbecken erst zuletzt
      for (let i = gestellt.length - 1; i >= 0; i--) { const q = gestellt[i]; if (q === g || (q.deko && q.y > 0 && Math.abs(q.x - g.x) < 0.05 && Math.abs(q.z - g.z) < 0.05)) gestellt.splice(i, 1); }
      plan.warnungen.push('Möbel entfernt (Platz): ' + g.art);
    }
  });

  // ---- Zombie-Plätze: je Raum (nicht Flur, ab 6 m²) die freie, erreichbare Zelle nahe der Raummitte
  { const blk = grundBlock.slice(); for (const g of gestellt) if (g.stk) stempel(blk, g.stk); const reich = flut(blk);
    if (plan.halle && plan.halle !== true) {   // Lagerhalle (P7): mehrere Plätze, verteilt, nicht gleich an der Tür
      const frei = []; for (let i = 0; i < nx; i += 3) for (let j = 0; j < nz; j += 3) { const x = bx0 + i * ST, z = bz0 + j * ST; if (reich[i * nz + j] === 1 && Math.hypot(x - plan.eingang[0], z - plan.eingang[1]) > 7) frei.push([r3(x), r3(z)]); }
      for (let n = Math.min(10, Math.floor(plan.raeume[0].flaeche / 55)); n > 0 && frei.length; n--) { const p = frei[Math.floor(rnd() * frei.length)]; plan.zombiePlaetze.push(p); for (let q = frei.length - 1; q >= 0; q--) if (Math.hypot(frei[q][0] - p[0], frei[q][1] - p[1]) < 4) frei.splice(q, 1); }
    }
    plan.raeume.forEach((r, ri) => {
      if (ri === 0 || r.flaeche < 6) return; let best = null, bd = 1e9;
      for (let i = 0; i < nx; i += 2) for (let j = 0; j < nz; j += 2) { if (reich[i * nz + j] !== 1) continue; const x = bx0 + i * ST, z = bz0 + j * ST; if (!imRaum(r, x, z)) continue; const d = Math.hypot(x - r.x, z - r.z); if (d < bd) { bd = d; best = [r3(x), r3(z)]; } }
      if (best) plan.zombiePlaetze.push(best);
    }); }

  // ---- Verstecke (P7): unter Betten (Seite oder Fußende) und in Wandschränken (davor), nur wo man hinkommt
  { const blk = grundBlock.slice(); for (const g of gestellt) if (g.stk) stempel(blk, g.stk); const reich = flut(blk); plan.verstecke = [];
    for (const g of gestellt) {
      const art = g.art === 'versteckschrank' ? 'schrank' : g.art === 'bett' || g.art === 'einzelbett' ? 'bett' : null; if (!art || g.u) continue;
      const m = MOEBEL[g.art], c = Math.cos(g.w), s = Math.sin(g.w), vorn = [g.x + s * (m.t / 2 + 0.55), g.z + c * (m.t / 2 + 0.55)];
      const stellen = art === 'schrank' ? [vorn] : [[g.x + c * (m.b / 2 + 0.5), g.z - s * (m.b / 2 + 0.5)], [g.x - c * (m.b / 2 + 0.5), g.z + s * (m.b / 2 + 0.5)], vorn];
      for (const [x, z] of stellen) { const [i, j] = zelle(x, z); if (i < 0 || j < 0 || i >= nx || j >= nz || reich[i * nz + j] !== 1 || !imRaum(plan.raeume[g.raum], x, z)) continue; plan.verstecke.push({ x: r3(x), z: r3(z), mx: g.x, mz: g.z, art }); break; }
    } }

  // ---- Stellen für Geheimnisse (P7)
  if (!plan.halle) plan.geheim = geheimStellen({ plan, gestellt, raster: { nx, nz, bx0, bz0, ST }, grundBlock, stempel, flut, imRaum });

  // ---- Ergebnis
  plan.moebel = gestellt.map(g => { const m = { art: g.art, x: g.x, z: g.z, w: g.w }; for (const k of ['y', 'v', 'u', 'k']) if (g[k]) m[k] = g[k]; return m; });
  let n = 0;
  const behaelter = gestellt.filter(g => MOEBEL[g.art].behaelter).sort((a, b) => (a.art === 'kuehlschrank' ? -1 : 0) - (b.art === 'kuehlschrank' ? -1 : 0));
  for (const g of behaelter) plan.behaelter.push({ id: plan.istOg ? `h${plan.nr}${n}` : n === 0 ? `h${plan.nr}` : `h${plan.nr}m${n}`, art: MOEBEL[g.art].behaelter, x: g.x, z: g.z, b: g.w, raum: g.raum, mb: g.art }), n++;
}

function inPoly(ring, x, z) {
  let drin = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) drin = !drin; }
  return drin;
}
