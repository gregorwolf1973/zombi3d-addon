// 19.12. LVL2 Königsdorf-Wiesen, Stufe 4 (Gregor: „Verteidigungslinie in der Tiefe gestaffelt, kein langer zusammenhängender Graben sondern mehrere kurze
// Abschnitte … Panzer teilweise eingegraben“): Erdwerke über die ganze Karte – Schützen- und Verbindungsgräben, Panzergraben, Panzerdeckungslöcher, Kampfstände,
// Granattrichter. Daten: verteidigung.json → erdwerke (tools/lvl2_verteidigung.py). Wie der Übungsgraben am Schießstand (gemeinsam/graben.mjs) ein Abstandsfeld:
// je Linie Abschnitte mit Profil (halbe Breite unten/oben, Tiefe), Wälle davor/dahinter, Taschen für Kampfstände; Trichter als Schüsseln mit Rand.
// Server und Client rechnen dasselbe (Höhe, Sicht, Wände); der Client schneidet das Gelände mit demselben Feld aus (client/erdwerke.mjs).
// Schnell: Raster zu 8 m, in jeder Zelle nur die Teile, die dort wirken; außerhalb bleibt alles wie vorher.
import { GRABEN } from './graben.mjs';

export const EW_PROFIL = Object.freeze({
  graben: { tiefe: 1.8, sohle: 0.45, oben: 0.75, rampe: 3.5, wall: 'brust', holz: true },   // 20.12. Gregor „die Gräben etwas breiter machen (überall)“: vorher Sohle 0,35 / oben 0,5 (halbe Breiten)
  verbindung: { tiefe: 1.6, sohle: 0.4, oben: 0.65, rampe: 4, wall: 'gang', holz: true },
  panzergraben: { tiefe: 2.5, sohle: 0.6, oben: 2.0, rampe: 0, wall: 'auswurf', holz: false },
  panzerloch: { tiefe: 1.3, sohle: 2.4, oben: 3.0, rampe: 0, wall: 'pzbrust', holz: false },
});
// Wälle: Höhe h zwischen phi = von … bis (Abstand zur Mittellinie), vorn = Feindseite
const WAELLE = {
  brust: { vorn: { h: 0.4, von: 0.8, bis: 2.5 }, hinten: { h: 0.2, von: 0.8, bis: 2.0 } },
  gang: { vorn: { h: 0.15, von: 0.7, bis: 1.8 }, hinten: { h: 0.15, von: 0.7, bis: 1.8 } },
  auswurf: { vorn: { h: 0, von: 0, bis: 1 }, hinten: { h: 1.0, von: 2.4, bis: 6.5 } },   // Aushub auf der eigenen Seite (Feind sieht keine Deckung)
  pzbrust: { vorn: { h: 0.6, von: 3.2, bis: 7.5 }, hinten: { h: 0.25, von: 3.2, bis: 5 } },
};
export const EW = Object.freeze({ zelle: 8, mischen: 0.08, steigen: GRABEN.steigen, wandR: 0.22, randLinie: 7, krater: { tiefe: k => Math.min(2.2, 0.25 * k + 0.15), rand: 1.45, wulst: 0.16 } });

// 20.12. Gregor: „können Granateinschläge echte Krater machen?“ – frische Trichter zur Laufzeit (server/einschlag.mjs entscheidet, Art im 'bum'-Eintrag):
// ab Stärke TRICHTER.ab im freien Gelände eine Schüssel wie die LVL2-Trichter, auf Asphalt/Beton nur eine flache Mulde im aufgerissenen Belag
export const TRICHTER = Object.freeze({ ab: 2, r: [1.1, 2.1, 4], flachR: 0.75, flachT: 0.3, hoch: 1 });   // hoch: Einschlag höchstens so viele m über dem Boden
export function trichterMass(s, art) { const r = TRICHTER.r[s - 1] ?? TRICHTER.r[1]; return art === 2 ? { r: r * TRICHTER.flachR, t: Math.min(0.35, (0.25 * r + 0.15) * TRICHTER.flachT) } : { r, t: EW.krater.tiefe(r) }; }

const glatt = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const buckel = (u, h) => (u <= 0 || u >= 1 ? 0 : h * Math.sin(Math.PI * u) ** 2);

// Daten → Teile (ohne Gelände). daten = { linien: [{ art, p, feind | zentrum, tiefen? }], staende: [{ x, z, r, blick, art }], krater: [[x, z, r, wasser]] }
// 20.12. Gregor „in den Kampfständen sollte überall Platz sein, um höher zu steigen und so über den Rand zu schießen“: Feuerstufe mindestens 0,8 m Halbmesser (vorher 0,5 – Platz für einen)
const STAND_R = 0.8;
export function erdwerkeTeile(daten) {
  const linien = [], abschnitte = [], taschen = [], krater = [];
  for (const [li, l] of (daten?.linien ?? []).entries()) {
    const pr = EW_PROFIL[l.art] ?? EW_PROFIL.graben, P = l.p; if (!P || P.length < 2) continue;
    const L = { nr: li, art: l.art, pr, wall: WAELLE[pr.wall], tiefen: l.tiefen ?? null, s: [0], abschnitte: [] };
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 1e-3) continue;
      const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      let f = l.feind; if (l.zentrum) { const mx = (a[0] + b[0]) / 2 - l.zentrum[0], mz = (a[1] + b[1]) / 2 - l.zentrum[1], m = Math.hypot(mx, mz) || 1; f = [mx / m, mz / m]; }
      let n = [-u[1], u[0]]; if (f && n[0] * f[0] + n[1] * f[1] < 0) n = [-n[0], -n[1]];
      const s = { a, b, u, n, L: len, t0: L.s.at(-1), linie: L, nr: abschnitte.length }; abschnitte.push(s); L.abschnitte.push(s); L.s.push(L.s.at(-1) + len);
    }
    L.lang = L.s.at(-1); linien.push(L);
  }
  // Kampfstände: an die nächste Linie (Schützengraben) gehängt; Feuerstufe kommt mit dem Gelände (erdwerkeBauen)
  for (const k of daten?.staende ?? []) {
    let best = null, bd = Infinity;
    for (const s of abschnitte) { if (s.linie.pr.holz !== true) continue; const d = abstSeg(k.x, k.z, s); if (d < bd) { bd = d; best = s; } }
    if (!best || bd >= 2) continue;
    // größere Stufe nach außen wachsen lassen (die Stände liegen ~0,6 m neben der Grabenmitte): Mitte um den Zuwachs vom Graben weg, der innere Rand bleibt – sonst läge die Stufe quer im Graben
    const r0 = k.r ?? 0.5, r = Math.max(r0, STAND_R), t = Math.max(0, Math.min(best.L, (k.x - best.a[0]) * best.u[0] + (k.z - best.a[1]) * best.u[1]));
    const px = best.a[0] + best.u[0] * t, pz = best.a[1] + best.u[1] * t, d = Math.hypot(k.x - px, k.z - pz) || 1, d2 = d + (r - r0);
    taschen.push({ x: px + (k.x - px) / d * d2, z: pz + (k.z - pz) / d * d2, r, art: k.art, blick: k.blick, feld: k.feld, s: best, stufe: 0 });
  }
  for (const [x, z, r, wasser] of daten?.krater ?? []) krater.push({ x, z, r, t: EW.krater.tiefe(r), wasser: !!wasser });
  return { linien, abschnitte, taschen, krater };
}
function abstSeg(x, z, s) { const dx = x - s.a[0], dz = z - s.a[1], t = Math.max(0, Math.min(s.L, dx * s.u[0] + dz * s.u[1])); return Math.hypot(dx - s.u[0] * t, dz - s.u[1] * t); }

// Raster: je Zelle die Abschnitte, Taschen, Trichter, deren Wirkbereich (Wälle eingeschlossen) sie berührt
function raster(T) {
  const Z = EW.zelle, m = new Map(), key = (i, j) => i * 65536 + j;
  const dazu = (x0, z0, x1, z1, art, o) => {
    for (let i = Math.floor(x0 / Z); i <= Math.floor(x1 / Z); i++) for (let j = Math.floor(z0 / Z); j <= Math.floor(z1 / Z); j++) {
      const k = key(i, j); let c = m.get(k); if (!c) m.set(k, (c = { s: [], t: [], k: [] })); if (!c[art].includes(o)) c[art].push(o);
    }
  };
  for (const s of T.abschnitte) { const r = s.linie.wall.vorn.bis + 0.5 + Math.max(0, s.linie.wall.hinten.bis - s.linie.wall.vorn.bis), x0 = Math.min(s.a[0], s.b[0]) - r, x1 = Math.max(s.a[0], s.b[0]) + r, z0 = Math.min(s.a[1], s.b[1]) - r, z1 = Math.max(s.a[1], s.b[1]) + r;
    // nur Zellen nahe der Strecke (lange Panzergräben schräg über die Karte)
    for (let i = Math.floor(x0 / Z); i <= Math.floor(x1 / Z); i++) for (let j = Math.floor(z0 / Z); j <= Math.floor(z1 / Z); j++) if (abstSeg((i + 0.5) * Z, (j + 0.5) * Z, s) < r + Z * 0.71) dazu(i * Z, j * Z, i * Z, j * Z, 's', s);
  }
  for (const t of T.taschen) dazu(t.x - 3, t.z - 3, t.x + 3, t.z + 3, 't', t);
  const kraterRaster = k => { const r = k.r * EW.krater.rand + 0.3; dazu(k.x - r, k.z - r, k.x + r, k.z + r, 'k', k); };
  for (const k of T.krater) kraterRaster(k);
  // 20.12. frische Trichter austragen: leere Zellen verschwinden wieder (da() meldet nur echte Zellen)
  const kraterRaus = k => {
    const r = k.r * EW.krater.rand + 0.3;
    for (let i = Math.floor((k.x - r) / Z); i <= Math.floor((k.x + r) / Z); i++) for (let j = Math.floor((k.z - r) / Z); j <= Math.floor((k.z + r) / Z); j++) {
      const c = m.get(key(i, j)); if (!c) continue; const n = c.k.indexOf(k); if (n >= 0) c.k.splice(n, 1); if (!c.s.length && !c.t.length && !c.k.length) m.delete(key(i, j));
    }
  };
  return { zelle: (x, z) => m.get(key(Math.floor(x / Z), Math.floor(z / Z))), m, key, kraterRaster, kraterRaus };
}

// boden(x, z) = Geländehöhe (gelaende.terrainAn); leer: auch ohne Erdwerke bauen (Rahmen für frische Trichter, z. B. Geretsried)
export function erdwerkeBauen(daten, boden, leer = false) {
  const T = erdwerkeTeile(daten); if (!T.abschnitte.length && !T.krater.length && !leer) return null;
  const R = raster(T);
  const tiefeBei = (L, t) => {
    const pr = L.pr;
    if (L.tiefen) { let i = 0; while (i + 2 < L.s.length && L.s[i + 1] < t) i++; const f = Math.max(0, Math.min(1, (t - L.s[i]) / ((L.s[i + 1] - L.s[i]) || 1))); return L.tiefen[i] + (L.tiefen[i + 1] - L.tiefen[i]) * f; }
    if (!pr.rampe) return pr.tiefe;
    return pr.tiefe * Math.max(0, Math.min(1, t / pr.rampe, (L.lang - t) / pr.rampe));
  };
  const sohleBei = (s, t) => boden(s.a[0] + s.u[0] * t, s.a[1] + s.u[1] * t) - tiefeBei(s.linie, s.t0 + t);
  // Linienfeld an (x, z) in Zelle c: g = Abstand − oben (< 0: im Graben), phi = Abstand wie in gemeinsam/graben.mjs (mit dem oben der Linie), Sohle F, Wall w
  // 20.12. Gregor („zu harte Kanten, kaum Übergänge“, „Panzergraben braucht Übergänge und weniger gerade Kanten“): Wandprofil oben gerundet
  // (die Wand läuft flach in die Kante aus statt mit Knick), Panzergraben-Oberkante wellig (±15 % der halben Breite, je Linie anders) – Server und Client gleich
  const wandForm = u => { u = Math.max(0, Math.min(1, u)); return 1 - Math.pow(1 - u, 1.7); };
  const obenBei = (s, t) => { const pr = s.linie.pr; if (s.linie.art !== 'panzergraben') return pr.oben; const q = s.t0 + t, n = s.linie.nr ?? 0;
    return pr.oben * (1 + 0.1 * Math.sin(q * 0.21 + n * 1.7) + 0.05 * Math.sin(q * 0.67 + n * 3.1)); };
  const feldIn = (c, x, z) => {
    let gmin = Infinity, best = null; const d = [];
    for (const s of c.s) {
      const dx = x - s.a[0], dz = z - s.a[1], t = Math.max(0, Math.min(s.L, dx * s.u[0] + dz * s.u[1])), ab = Math.hypot(dx - s.u[0] * t, dz - s.u[1] * t), ob = obenBei(s, t), g = ab - ob;
      d.push([ab, s, t, g]); if (g < gmin) { gmin = g; best = [s, t, (dx - s.u[0] * t) * s.n[0] + (dz - s.u[1] * t) * s.n[1], ob]; }
    }
    if (!best) return null;
    let g = gmin, stufe = 0, tasche = null;
    for (const k of c.t) { const a = Math.hypot(x - k.x, z - k.z), gk = a - k.r; if (gk < g) { g = gk; } if (a < k.r) { stufe = Math.max(stufe, k.stufe * glatt(k.r - 0.03, k.r - 0.1, a)); tasche = k; } }
    const L = best[0].linie, pr = L.pr, ob = best[3], phi = g + ob;
    if (g > L.wall.vorn.bis + 0.5 && g > L.wall.hinten.bis + 0.5) return { g, phi, F: 0, w: 0, s: null };
    let sw = 0, F = 0, W = 0;
    for (const [ab, s, t, gs] of d) {
      const wgt = Math.exp(-(gs - gmin) / EW.mischen); if (wgt < 1e-4) continue;
      const vorn = ((x - s.a[0] - s.u[0] * t) * s.n[0] + (z - s.a[1] - s.u[1] * t) * s.n[1]) >= 0, art = vorn ? s.linie.wall.vorn : s.linie.wall.hinten;
      sw += wgt; F += wgt * sohleBei(s, t); W += wgt * buckel((ab - art.von) / (art.bis - art.von), art.h);
    }
    return { g, phi, F: F / sw + stufe, w: W / sw, s: best[0], t: best[0].t0 + best[1], vorn: best[2], tasche, pr, ob };
  };
  // Trichter: Schüssel (Tiefe t in der Mitte) mit Wulst bis rand·r
  // Abstand zur Mitte in Radien. 19.12. ausgefranster Rand: der Radius schwankt je Richtung ±15 %, zum Außenrand hin ausgeblendet
  const kraterU = (k, x, z, d) => {
    const a = Math.atan2(z - k.z, x - k.x), s = k.x * 0.71 + k.z * 1.37, u0 = d / k.r, zack = 0.075 * Math.sin(3 * a + s) + 0.05 * Math.sin(7 * a + s * 1.7) + 0.03 * Math.sin(13 * a + s * 2.3);
    return u0 / (1 + zack * (1 - glatt(0.95, EW.krater.rand, u0)));
  };
  // 26.12. Gregor: „Die Krater haben teilweise offene Stellen“ – wo sich Trichter überschneiden, galt der tiefere Wert: am Außenrand des einen brach der Wall des anderen senkrecht ab. Jetzt bleibt
  // der höhere Wall stehen und läuft in die tiefere Schüssel aus; ein einzelner Trichter ist unverändert
  const kraterIn = (c, x, z, oben) => {
    let da = false, auf = 0, ab = 0;
    for (const k of c.k) {
      const d = Math.hypot(x - k.x, z - k.z), rr = k.r * EW.krater.rand; if (d >= rr) continue;
      const a = Math.atan2(z - k.z, x - k.x), s = k.x * 0.71 + k.z * 1.37, u = kraterU(k, x, z, d);   // abgerutschte Stufen in der Wand, Wulst ungleich hoch
      const sch = 1 - u * u, mulde = u < 1 ? k.t * (sch + 0.06 * Math.sin(sch * Math.PI * 4) * Math.min(1, k.r / 3)) : 0;
      const wulst = buckel((u - 0.85) / (EW.krater.rand - 0.85), EW.krater.wulst * k.t * 1.6 * (0.6 + 0.4 * (1 + Math.sin(5 * a + s * 0.3))));
      const y = wulst - mulde; da = true; if (y > auf) auf = y; if (y < ab) ab = y;
    }
    return da ? oben + ab + auf * Math.max(0, 1 + ab / 0.25) : null;
  };
  // Oberfläche an (x, z); oben = Geländehöhe an der Stelle (Client: die des Geländenetzes)
  const flaecheIn = (c, x, z, oben) => {
    let h = null, f = null;
    if (c.s.length) {
      f = feldIn(c, x, z);
      if (f && f.s) { const pr = f.pr; h = f.g >= 0 ? oben + f.w : f.phi <= pr.sohle ? f.F : f.F + (oben - f.F) * wandForm((f.phi - pr.sohle) / (f.ob - pr.sohle)); }
    }
    if (c.k.length) { const hk = kraterIn(c, x, z, oben); if (hk !== null && (h === null || f?.g >= 0)) h = h === null ? hk : Math.min(h, hk + (f?.w ?? 0)); }
    return { h: h ?? oben, f };
  };
  const flaeche = (x, z, oben = boden(x, z)) => { const c = R.zelle(x, z); return c ? flaecheIn(c, x, z, oben) : { h: oben, f: null }; };
  // Feuerstufe je Kampfstand: Auge stehend gut 0,3 m über der Brustwehr 1,6 m davor
  for (const k of T.taschen) {
    const c = R.zelle(k.x, k.z), F0 = c ? feldIn(c, k.x, k.z)?.F ?? boden(k.x, k.z) : boden(k.x, k.z), sx = Math.sin(k.blick ?? 0), sz = Math.cos(k.blick ?? 0);
    // 20.12. Krone = höchste Stelle 0,8–2,6 m davor (seit die größeren Stände nach außen gewachsen sind, liegt sie nicht mehr genau 1,6 m vor der Mitte)
    let krone = -Infinity; for (let d = 0.8; d <= 2.61; d += 0.3) krone = Math.max(krone, flaeche(k.x + sx * d, k.z + sz * d).h);
    k.stufe = Math.max(0.2, Math.min(EW.steigen - 0.05, krone + 0.3 - 1.6 - F0));
  }
  const hoehe = (x, z, oben) => flaeche(x, z, oben).h;
  const da = (x, z) => !!R.zelle(x, z);
  // Körper (Radius r): steht ein Punkt des Umfangs mehr als `steigen` höher als die Mitte → Wand
  const blockiert = (x, z, r = 0.3) => {
    if (!R.zelle(x, z)) return false;
    const h0 = hoehe(x, z); r = Math.min(r, EW.wandR);   // 20.12. Gregor „man bleibt beim Laufen ständig hängen“: Sohle 0,9 m, Körper 0,7 m ließ nur 0,1 m Spiel – Wände mit schmalerem Körper prüfen (Schultern dürfen die Böschung streifen)
    for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4, xx = x + Math.cos(w) * r, zz = z + Math.sin(w) * r; if (hoehe(xx, zz) > h0 + EW.steigen) return true; }
    return false;
  };
  // Fahrzeuge: Panzergraben ist unüberwindlich (Wanne/Ketten), Schützengräben und Trichter werden überfahren
  const fahrzeugSperre = (x, z, r = 2) => {
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const c = R.zelle(x + dx, z + dz); if (!c) continue; for (const s of c.s) if (s.linie.art === 'panzergraben' && abstSeg(x + dx, z + dz, s) < s.linie.pr.oben - 0.3) return true; }
    return false;
  };
  // Sichtlinie a → b ({ x, y, z }): nur in Zellen mit Erdwerken, Schritt 0,25 m; die ersten/letzten 0,3 m zählen nicht
  const verdeckt = (a, b) => {
    const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz); if (L < 0.7) return false;
    const Z = EW.zelle, rand = 0.3;
    for (let t0 = 0; t0 < L; t0 += Z / 2) {
      const t1 = Math.min(L, t0 + Z / 2), xm = a.x + dx * ((t0 + t1) / 2 / L), zm = a.z + dz * ((t0 + t1) / 2 / L);
      if (!R.zelle(xm, zm) && !R.zelle(a.x + dx * t0 / L, a.z + dz * t0 / L) && !R.zelle(a.x + dx * t1 / L, a.z + dz * t1 / L)) continue;
      for (let t = Math.max(t0, rand); t <= Math.min(t1, L - rand); t += 0.25) {
        const f = t / L, x = a.x + dx * f, z = a.z + dz * f, c = R.zelle(x, z); if (!c) continue;
        if (flaecheIn(c, x, z, boden(x, z)).h > a.y + (b.y - a.y) * f + 0.03) return true;
      }
    }
    return false;
  };
  // steht (x, z) in einem Graben (unter der Kante)? Für Drohnen, Aufgaben, Deckung
  const drin = (x, z) => { const c = R.zelle(x, z); if (!c || !c.s.length) return false; const f = feldIn(c, x, z); return !!f?.s && f.g < 0; };
  // 24.12. Trichter (feste und frische), in dessen Rand (x, z) liegt; null = keiner (Splitterschutz: server/einschlag.mjs)
  const trichterBei = (x, z) => { const c = R.zelle(x, z); let best = null, bf = 1; if (c) for (const k of [...c.k, ...c.t]) { const f = Math.hypot(x - k.x, z - k.z) / k.r; if (f < bf) { bf = f; best = k; } } return best; };
  // freier Platz für Bäume, Büsche, Gras: Abstand zum nächsten Erdwerk (Graben-/Trichterkante) größer als rand
  const frei = (x, z, rand = 0.3) => {
    const c = R.zelle(x, z); if (!c) return true;
    for (const s of c.s) if (abstSeg(x, z, s) - s.linie.pr.oben < rand) return false;
    for (const k of c.t) if (Math.hypot(x - k.x, z - k.z) - k.r < rand) return false;
    for (const k of c.k) if (Math.hypot(x - k.x, z - k.z) - k.r < rand) return false;
    return true;
  };
  // 26.12. wie frei, aber am ausgefransten Rand der Trichter entlang (nur fürs Bild: Gras, Halme, Bordsteine standen sonst über der Schüssel)
  const grasFrei = (x, z, rand = 0.15) => frei(x, z, rand) && !(R.zelle(x, z)?.k ?? []).some(k => { const d = Math.hypot(x - k.x, z - k.z); return d < k.r * EW.krater.rand && (kraterU(k, x, z, d) - 1) * k.r < rand; });
  // Lochfeld (für den Client): Abstand zur Kante, negativ innen; außerhalb der Zellen +große Zahl
  const loch = (x, z) => {
    const c = R.zelle(x, z); if (!c) return 99;
    let g = 99;
    for (const s of c.s) g = Math.min(g, abstSeg(x, z, s) - s.linie.pr.oben);
    for (const k of c.t) g = Math.min(g, Math.hypot(x - k.x, z - k.z) - k.r);
    for (const k of c.k) { const d = Math.hypot(x - k.x, z - k.z); g = Math.min(g, d < k.r * EW.krater.rand ? (kraterU(k, x, z, d) - 1) * k.r : d - k.r); }   // 26.12. am ausgefransten Rand entlang: vorher ragte das alte Gelände in grünen Splittern in die Schüssel
    return g;
  };
  // 20.12. frische Trichter (Einschläge): eintragen, einzeln oder alle wieder austragen; belegt = feste Erdwerke (Gräben, Stände, Trichter der Karte) zu nah
  const kraterDazu = (x, z, r, t) => { const k = { x, z, r, t: t ?? EW.krater.tiefe(r), wasser: false, frisch: true }; T.krater.push(k); R.kraterRaster(k); return k; };
  const kraterWeg = k => { const n = T.krater.indexOf(k); if (n < 0) return false; T.krater.splice(n, 1); R.kraterRaus(k); return true; };
  const frischWeg = () => { const alt = T.krater.filter(k => k.frisch); for (const k of alt) kraterWeg(k); return alt; };
  const belegt = (x, z, r) => {
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) {
      const c = R.zelle(x + dx, z + dz); if (!c) continue;
      for (const s of c.s) if (abstSeg(x, z, s) - s.linie.pr.oben < r + (s.linie.wall.vorn.bis ?? 2)) return true;
      for (const k of c.t) if (Math.hypot(x - k.x, z - k.z) - k.r < r + 1) return true;
      for (const k of c.k) if (!k.frisch && Math.hypot(x - k.x, z - k.z) < (r + k.r) * EW.krater.rand) return true;
    }
    return false;
  };
  return { T, R, kraterU, feldIn, flaeche, flaecheIn, hoehe, blockiert, fahrzeugSperre, verdeckt, drin, frei, grasFrei, loch, da, boden, tiefeBei, trichterBei, kraterDazu, kraterWeg, frischWeg, belegt };
}

// gelaende.hoeheAn, gelaende.verdeckt und kollision.blockiert um die Erdwerke erweitern (Server: server/welt.mjs, Client: client/welt.mjs)
export function erdwerkeEinbauen(gelaende, kollision, daten) {
  if (gelaende.erdwerke) return null;
  const ew = erdwerkeBauen(daten, (x, z) => gelaende.terrainAn(x, z), true);   // 20.12. ohne Erdwerke (Geretsried) ein leerer Rahmen für frische Trichter
  const hAlt = gelaende.hoeheAn.bind(gelaende), vAlt = gelaende.verdeckt.bind(gelaende);
  gelaende.hoeheAn = (x, z, eb = 0) => {
    if (eb || !ew.da(x, z)) return hAlt(x, z, eb);
    const t = gelaende.terrainAn(x, z), h = hAlt(x, z, eb); return h > t + 0.01 ? h : ew.hoehe(x, z, t);   // in Häusern/auf Dächern bleibt es beim alten Wert
  };
  gelaende.verdeckt = (a, b) => vAlt(a, b) || ew.verdeckt(a, b);
  gelaende.erdwerke = ew;
  if (kollision) {
    const bAlt = kollision.blockiert.bind(kollision);
    kollision.blockiert = (x, z, r, eb = 0, hopt = null) => {
      if (bAlt(x, z, r, eb, hopt)) return true;
      if (eb) return false;
      if (hopt?.fahrzeug || hopt?.panzer) return ew.fahrzeugSperre(x, z, Math.max(1, r ?? 2));
      if (hopt?.steig === 2) return false;   // 20.12. Gregor: „ich kann nicht über einen Schützengraben steigen bzw. komme von der Seite auch nicht hinein“ – wer kurz gegen die Grabenwand läuft (gemeinsam/bewegung.mjs STEIG_ZEIT), springt hinein bzw. klettert heraus
      return ew.blockiert(x, z, r ?? 0.3);
    };
    kollision.rohrBoden = (x, z) => gelaende.hoeheAn(x, z);   // 21.12. Boden unter einer Figur für die Höhe des Kanonenrohrs (gemeinsam/rohr.mjs): im Graben liegt das Rohr höher, auf dem Wall niedriger
    kollision.erdwerke = ew; kollision.ohneErdwerke = bAlt;   // gemeinsam/bewegung.mjs: abwärts in Gräben und Trichter sperrt die Erdwand nie
  }
  return ew;
}
// Bäume (stand: [x, z, …]) und Pflanzen nicht in Gräben und Trichtern – Server und Client gleich, vor der Kollision
// wall: Pflanzen auch dort weg, wo der Aushub höher als wall m aufgeschüttet ist (20.12. Gregor „Gras in den Wänden“: sie standen auf der alten Bodenhöhe und stachen seitlich aus dem Wall)
export function erdwerkeFreiraeumen(daten, liste, rand = 0.6, wall = Infinity) {
  if (!daten || !liste?.length) return 0;
  const ew = erdwerkeBauen(daten, () => 0); if (!ew) return 0;
  const vorher = liste.length; for (let i = liste.length - 1; i >= 0; i--) { const [x, z] = liste[i]; if (!ew.frei(x, z, rand) || (wall < Infinity && ew.flaeche(x, z, 0).h > wall)) liste.splice(i, 1); }
  return vorher - liste.length;
}
