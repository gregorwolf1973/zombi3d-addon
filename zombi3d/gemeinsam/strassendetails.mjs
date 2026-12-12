// 0.99.150 Gregor 11.12. (Paket C, Optik): Straßendetails als Bodenmarkierung – Sperrflächen (schraffiert, Zeichen 298) in der Mitte breiter Hauptstraßen vor Einmündungen
// (Bordsteinabsenkungen: siehe unten, nicht verwendet). Reine Rechnung (ohne three.js, Node-prüfbar), auf allen Rechnern gleich.
// Ergebnis: Vierecke [[x, z] × 4]; q.f = Helligkeit (1 = Markierungsweiß, kleiner = grauer Beton), ohne f gilt die übliche leichte Verblassung (client/gezeichnetboden.mjs).
// Alles Vektor-Flächen mit geraden Kanten, nie Rasterkästchen. Die Liste hängt als `.details` an `linien` (ausstattungRechnen), damit die Zeichnung am Boden sie mitnimmt.
import { hash01 } from './front.mjs';

export const DETAIL = {
  sperrAnteil: 0.45, sperrAbBreite: 7.5, sperrLaenge: 9, sperrBreite: 2.0, sperrVor: 4.5, balken: 0.26, balkenTakt: 0.85, rand: 0.12,
  absenkBreite: 1.6, absenkTiefe: 0.5, absenkNebenAnteil: 0.7, absenkF: 0.72, noppenF: 0.95, muendungAb: 6.5,
};

// Viereck mit Mitte (x, z), Richtung (ux, uz), Länge längs, Breite quer
export const viereck = (x, z, ux, uz, lang, breit, f) => {
  const a = lang / 2, b = breit / 2, nx = -uz, nz = ux;
  const q = [[x - ux * a - nx * b, z - uz * a - nz * b], [x + ux * a - nx * b, z + uz * a - nz * b], [x + ux * a + nx * b, z + uz * a + nz * b], [x - ux * a + nx * b, z - uz * a + nz * b]];
  if (f !== undefined) q.f = f; return q;
};

// Sperrfläche: Rahmen (zwei lange, zwei kurze Randlinien) und 45°-Schrägbalken (Parallelogramme) auf der Achse (cx, cz), Richtung (ux, uz), Länge L, Breite W
export function sperrflaeche(cx, cz, ux, uz, L = DETAIL.sperrLaenge, W = DETAIL.sperrBreite) {
  const aus = [], r = DETAIL.rand, pt = (u, v) => [cx + ux * u - uz * v, cz + uz * u + ux * v];
  for (const v of [-1, 1]) aus.push(viereck(...pt(0, v * (W / 2 - r / 2)), ux, uz, L, r));
  for (const u of [-1, 1]) aus.push(viereck(...pt(u * (L / 2 - r / 2), 0), ux, uz, r, W - 2 * r));
  const w = W - 2 * r, bw = DETAIL.balken, frei = L - 2 * r - w - bw, n = Math.max(1, Math.round(frei / DETAIL.balkenTakt)), takt = frei / n;   // gleichmäßiger Takt, erster Balken am einen, letzter am anderen Rand
  for (let k = 0; k <= n; k++) { const u0 = -L / 2 + r + k * takt; aus.push([pt(u0, -w / 2), pt(u0 + bw, -w / 2), pt(u0 + bw + w, w / 2), pt(u0 + w, w / 2)]); }
  return aus;
}

// Bordsteinabsenkung am Fahrbahnrand: heller Betonstreifen parallel zur Bordkante (1,6 m lang, bündig auf der Kante) und dahinter auf dem Gehweg ein schmaler heller
// Rillenstreifen (Noppenplatten). Mitte (x, z) auf der Bordkante, n = Richtung Fahrbahn → Gehweg.
export function absenkung(x, z, nx, nz) {
  const ux = -nz, uz = nx;
  return [viereck(x, z, ux, uz, DETAIL.absenkBreite, DETAIL.absenkTiefe, DETAIL.absenkF), viereck(x + nx * (DETAIL.absenkTiefe / 2 + 0.2), z + nz * (DETAIL.absenkTiefe / 2 + 0.2), ux, uz, DETAIL.absenkBreite, 0.3, DETAIL.noppenF)];
}

// ein: Einmündungen (strassenausstattung.mjs einmuendungen: { s, ende, h, x, z, fx, fz, hx, hz, p? }), zebra: [x, z, ux, uz, quer], vomEnde: Funktion der Straßenlinie, drin(x, z, r)
export function detailsRechnen({ ein, zebra, vomEnde, gp, drin }) {
  const aus = [], gesehen = []; aus.sperr = [];   // aus.sperr: [cx, cz, ux, uz, L, W] – darunter blendet die Boden-Zeichnung die Mittellinie aus
  for (const e of ein) {
    const { s, h } = e, p = e.p ?? gp(s), q = vomEnde(p, e.ende, h.b / 2 + DETAIL.muendungAb);   // hinter der Ausrundung der Einmündung, wo die Bordkante der Nebenstraße gerade läuft
    if (!q?.ganz || !drin(q.x, q.z, 8)) continue;
    if (gesehen.some(o => Math.hypot(o.x - q.x, o.z - q.z) < 6)) continue; gesehen.push(q);
    const nr = Math.round(e.fx * 3 + e.fz * 7);
    // Sperrfläche in der Mitte der breiten Hauptstraße, vor der Einmündung (auf der Seite, von der die Nebenstraße abgeht)
    if (h.b >= DETAIL.sperrAbBreite && (h.t === 'primary' || h.t === 'secondary' || h.t === 'tertiary') && hash01(nr, 6, 150) < DETAIL.sperrAnteil) {
      const dir = hash01(nr, 7, 150) < 0.5 ? 1 : -1, ab = s.b / 2 + DETAIL.sperrVor + DETAIL.sperrLaenge / 2, cx = e.fx + e.hx * dir * ab, cz = e.fz + e.hz * dir * ab;
      if (drin(cx, cz, 10) && !zebra.some(z => Math.hypot(z[0] - cx, z[1] - cz) < 8)) { aus.push(...sperrflaeche(cx, cz, e.hx, e.hz)); aus.sperr.push([cx, cz, e.hx, e.hz, DETAIL.sperrLaenge, DETAIL.sperrBreite]); }
    }
  }
  // 0.99.150 Bordsteinabsenkungen: die Bordkante ist Teil des Boden-Shaders (keine Geometrie) und die Zebrastreifen reichen nicht bis zur Kante – ein sauberes, bündiges Herunterlaufen
  // ließ sich damit nicht zeichnen (Bild: sah aus wie verrutschte Zebrastreifen). Darum nur `absenkung()` als Baustein, im Spiel nicht verwendet.
  return aus;
}
