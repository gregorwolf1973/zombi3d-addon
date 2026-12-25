// Kamera: Third-Person (über die Schulter, Strg+Mausrad-Zoom, Standard) oder Ego-Sicht (Augenhöhe; die eigene Figur wird nicht gezeichnet, Waffe und Arme zeichnet egosicht.mjs).
// Zielen (st.zielF 0..1, vom Spiel geglättet): Kamera rückt näher über die Schulter; st.kick = Rückstoß (rad, klingt ab) hebt den Blick kurz.
// Third-Person rückt bei Wänden näher heran: Strahl Kopf → Wunschposition gegen die Hausgrundrisse (Kollision.strahl, ohne BVH schnell genug).
// Im Haus (0.35.0) zählen die Wände des eigenen Hauses nur, wenn sie die Sicht wirklich verdecken (die Kamera sieht über sie hinweg, auch durch offene Türen),
// der Blick ist etwas steiler (Neigung um 0,85, weich beim Betreten und Verlassen, mit der Maus weiter verstellbar) und das Heranrücken läuft weich.
import { AUGENHOEHE } from '../gemeinsam/regeln.mjs';
import { GESCHOSS_H } from '../gemeinsam/innenplan.mjs';
import { ZIEL_STEIL } from './steuerung.mjs';

export const KAMERAS = { dritte: 'Third-Person (Schulter)', ego: 'Ego-Sicht' };
const SCHULTER = 0.6;   // m seitlicher Versatz in Third-Person
export const ZIEL_SCHULTER = 0.85, ZIEL_ABSTAND = 2.3;   // beim Zielen
const RAND = 0.45;      // m Abstand zur Wand
const MIN_ABSTAND = 0.7, DRIN_ABSTAND = 3.8;   // m
// Neigung im Haus (rad): Grundstellung der Maus (PITCH_NORMAL) → INNEN_NEIGUNG, Mausbewegungen wirken mit INNEN_HEBEL weiter, nie flacher als INNEN_MIN
export const INNEN_NEIGUNG = 0.85, INNEN_HEBEL = 0.6, INNEN_MIN = 0.55, INNEN_MAX = 1.35, PITCH_NORMAL = 0.22;
export const innenNeigung = pitch => Math.max(INNEN_MIN, Math.min(INNEN_MAX, INNEN_NEIGUNG + (pitch - PITCH_NORMAL) * INNEN_HEBEL));
export const SICHT_TIEF = 0.3;   // m unter dem Kopfpunkt: bis dahin (Brust) soll die Figur über eine Wand hinweg zu sehen sein
const INNEN_TEMPO = 5, HERAN_TEMPO = 18, ZURUECK_TEMPO = 5;   // 1/s: Übergang an der Haustür, Heranrücken an eine Wand, wieder Zurückgehen
const weich = (ist, soll, tempo, dt) => (ist === undefined || dt === null ? soll : ist + (soll - ist) * Math.min(1, dt * tempo));

// 0.96.0 Kamera unter einem Fahrzeug (liegend durchgekrochen): höchstens knapp unter der Unterkante, nie im Aufbau
export function unterFahrzeug(kollision, gelaende, x, z, y, eb = 0) {
  const a = !eb && kollision?.hind?.treffer(x, z, 0.12); if (!a || !(a.frei > 0)) return y;
  return Math.min(y, gelaende.hoeheAn(x, z, eb) + a.frei - 0.1);
}
// 13.12. Tiefgarage (gemeinsam/tiefgarage.mjs): steht die Figur (Fußhöhe fy) unter Decke oder Glasdach, bleibt die Kamera darunter
function unterDecke(gelaende, x, z, y, fy) {
  const d = gelaende.tg?.nah(x, z) ? gelaende.tg.deckeAn(x, z) : Infinity;
  return d < Infinity && fy < d ? Math.min(y, d - 0.2) : y;
}
// unten = Spieler liegt am Boden (Ego-Kamera tief); drin = der Spieler ist in einem Haus; dt = Zeit seit dem letzten Bild in s (null: ohne Übergänge)
// Auge mindestens AUGE_WAND m von Erdwänden (Gräben, Trichter) weg: die Sichtpyramide (Nahebene 0,1 m, 90° breit) schnitt sonst in die Böschung
const AUGE_WAND = 0.3, AUGE_RICHT = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
export function wandAbstand(gelaende, x, z, ey) {
  const ew = gelaende?.erdwerke; if (!ew || !ew.da(x, z)) return [x, z];
  let px = 0, pz = 0;
  for (const [cx, cz] of AUGE_RICHT) for (const d of [0.1, 0.2, AUGE_WAND]) {
    if (gelaende.hoeheAn(x + cx * d, z + cz * d) > ey - 0.05) { const w = AUGE_WAND - d + 0.1; px -= cx * w; pz -= cz * w; break; }
  }
  const l = Math.hypot(px, pz), m = Math.min(l, 0.25); return l > 1e-4 ? [x + px / l * m, z + pz / l * m] : [x, z];
}
export const AUGE_KNIET = 1.12;   // m, 24.12. auf einem Knie
export function kameraSetzen(cam, gelaende, st, x, y, z, kollision = null, unten = false, drin = false, eb = 0, dt = null) {
  // 20.12. Augenhöhe beim Hinlegen/Aufstehen kurz überblenden (≈ 0,3 s) statt springen
  const aSoll = unten ? 0.35 : st.duckt && !st.imFahrzeug ? AUGE_KNIET : AUGENHOEHE; st.augenIst = dt == null || st.augenIst == null ? aSoll : st.augenIst + (aSoll - st.augenIst) * Math.min(1, dt * 10);
  const f = st.zielF ?? 0, augen = st.augenIst;
  const dF = st.innenF = weich(st.innenF, drin ? 1 : 0, INNEN_TEMPO, dt);   // 0 = draußen … 1 = im Haus
  // im Haus steiler (die Kamera schaut über die Innenwände; Dach und Obergeschoss sind aufgeschnitten); beim Zielen bleibt es beim flacheren Blick
  const flach = Math.max(st.pitch, INNEN_MIN), innen = innenNeigung(st.pitch) * (1 - f) + flach * f;
  const neig = st.egoModus ? st.pitch : st.pitch + (innen - st.pitch) * dF;
  // steiler Blick im Haus: geschossen wird wie in der Draufsicht auf den Punkt unter dem Fadenkreuz (client/steuerung.mjs draufsicht)
  st.innenSteil = !st.egoModus && !!drin && neig > ZIEL_STEIL;
  const pitch = neig - (st.kick ?? 0), cp = Math.cos(pitch), sp = Math.sin(pitch);
  if (st.egoModus) {
    const ey = y + augen, [ex, ez] = eb ? [x, z] : wandAbstand(gelaende, x, z, ey);   // 20.12. Gregor „ganz nah an der Grabenwand kann ich teilweise hindurchsehen, im Liegen auch“   // am Augenpunkt (seit E5 liegt kein Körper mehr im Bild, der Abstand bräuchte)
    cam.position.set(ex, unterDecke(gelaende, ex, ez, unterFahrzeug(kollision, gelaende, ex, ez, ey, eb), y), ez);   // 0.96.0 unter einem Fahrzeug nie im Aufbau
    cam.lookAt(ex - Math.sin(st.yaw) * cp, ey - sp, ez - Math.cos(st.yaw) * cp);
    return;
  }
  if (st.festBlick) { const b = st.festBlick; cam.position.set(b.von[0], b.von[1], b.von[2]); cam.lookAt(b.x, b.y, b.z); return; }   // feste Kamera (Station Erste Hilfe: schräg über der Übungspuppe)
  // Zielpunkt: Kopf, zur Schulter versetzt (rechts von der Blickrichtung); Kamera kreist dahinter
  const rx = Math.cos(st.yaw), rz = -Math.sin(st.yaw);
  const schulter = SCHULTER + (ZIEL_SCHULTER - SCHULTER) * f, ab0 = st.abstand + (Math.min(st.abstand, kollision?.innen && drin && kollision.innen.haeuser[kollision.innen.hausAn(x, z)]?.plan.gross ? 7 : DRIN_ABSTAND) - st.abstand) * dF,   // 0.99.49 Hallen: weiter weg (sonst „Tunnel“ auf der Galerie)
    abstand = ab0 + (Math.min(ab0, ZIEL_ABSTAND) - ab0) * f;
  const tx = x + rx * schulter, ty = y + (unten ? 0.5 : 1.5 - (st.duckK = weich(st.duckK, st.duckt ? 1 : 0, 6, dt)) * 0.45), tz = z + rz * schulter;
  let px = tx + Math.sin(st.yaw) * cp * abstand, py = ty + sp * abstand, pz = tz + Math.cos(st.yaw) * cp * abstand;
  if (kollision) {   // Wand zwischen Kopf und Kamera: näher heranrücken
    const haus = drin && kollision.innen ? kollision.innen.hausAn(x, z) : -1;
    let zaehlt = null;
    if (haus >= 0) { const pl = kollision.innen.haeuser[haus].plan, boden = pl.yf + eb * (pl.ebH ?? GESCHOSS_H); zaehlt = kollision.innen.sichtVerdeckt(haus, ty - SICHT_TIEF - boden, py - boden); }
    const t = kollision.strahl(x, z, px, pz, eb, zaehlt);   // vom Körper aus (nicht von der Schulter: die kann schon in der Wand liegen)
    const L = Math.hypot(px - x, pz - z);
    let q = t < 1 ? Math.max(MIN_ABSTAND / L, t - RAND / L) : 1;   // Anteil des Wunschabstands
    if (haus >= 0) q = st.kamQ = weich(st.kamQ, Math.min(1, q), q < (st.kamQ ?? 1) ? HERAN_TEMPO : ZURUECK_TEMPO, dt); else st.kamQ = undefined;
    if (t < 1 || q < 1) { px = x + (px - x) * q; pz = z + (pz - z) * q; py = ty + (py - ty) * Math.min(1, q * 1.2); }
  }
  cam.position.set(px, unterDecke(gelaende, px, pz, unterFahrzeug(kollision, gelaende, px, pz, Math.max(py, gelaende.hoeheAn(px, pz, eb) + 0.6), eb), y), pz);
  cam.lookAt(tx - Math.sin(st.yaw) * 3, ty - sp * 3 * 0.3, tz - Math.cos(st.yaw) * 3);   // etwas vor die Figur zielen
}

export const FAHRER_VOR = 0.2, FAHRER_HOCH = 0.75, FAHRER_MIN = 1.35, FAHRER_NEIGUNG = 0.2;   // m vor dem Umriss, Anteil der Fahrzeughöhe, m, rad
export const HOCH_AB = 2.5;   // m: ab dieser Höhe (ohne Turm) schaut die Außenkamera von weiter oben über das Dach
const ECKE = Math.PI / 3;     // Blickwinkel, bis zu dem die Fahrerkamera vorn (bzw. hinten) bleibt
// Fahrzeuge ohne Turm, Ego-Sicht: die Kamera sitzt außen am Umriss, damit sie nie im Modell steckt – beim Blick nach vorn mittig vor der Front (Fahrersitz),
// beim Umsehen über die vordere Ecke zur Seite und beim Rückblick hinter das Heck. f = { x, z, w }, masse = { l, b (Breite des Modells) }, yaw = Blickrichtung.
// Liefert [x, z].
export function fahrerPunkt(f, masse, yaw) {
  const ux = Math.sin(f.w), uz = Math.cos(f.w), dx = -Math.sin(yaw), dz = -Math.cos(yaw);
  const winkel = Math.atan2(dx * uz - dz * ux, dx * ux + dz * uz), a = Math.abs(winkel), seite = Math.sign(winkel);   // 0 = voraus
  const lang = masse.l / 2 + FAHRER_VOR, breit = masse.b / 2 + FAHRER_VOR;
  const vor = a <= ECKE ? lang : a >= Math.PI - ECKE ? -lang : lang * (1 - 2 * (a - ECKE) / (Math.PI - 2 * ECKE));
  const quer = seite * breit * Math.min(1, a / ECKE, (Math.PI - a) / ECKE);
  return [f.x + ux * vor + uz * quer, f.z + uz * vor - ux * quer];
}

// Kamera am Fahrzeug (0.16.0): kreist frei um das Fahrzeug (Maus/Wischen; der Turm folgt der Blickrichtung), Abstand nach Fahrzeuglänge; rückt bei Hauswänden näher.
// f = { x, y, z, w, turm } Fahrzeugmitte am Boden, Richtung, mit Turm?; masse = { l, b, h }. Ego-Modus: mit Turm Blick vom Dach/Turm (Richtschütze), sonst vom
// Fahrerplatz an der Front (fahrerPunkt). Hohe Fahrzeuge ohne Turm: Außenkamera höher, Blick weit vor die Front – sonst verdeckt der Aufbau die Straße.
export function kameraFahrzeug(cam, gelaende, st, f, masse, kollision = null) {
  st.innenF = st.kamQ = undefined; st.innenSteil = false;   // beim Aussteigen ohne alte Übergänge weiter
  const pitch = Math.max(f.steil ? -1.48 : -0.35, Math.min(1.2, st.pitch)) - (st.kick ?? 0), cp = Math.cos(pitch), sp = Math.sin(pitch);   // 0.96.0 f.steil (Skyranger): Blick bis ca. 85° nach oben, das Rohr folgt
  const tx = f.x, ty = f.y + masse.h + 0.7, tz = f.z, eb = f.eb ?? 0;   // eb: Geschoss (Tiefgarage)
  const boden = (x, z) => (eb || gelaende.tg?.nah(x, z) ? gelaende.hoeheAn(x, z, eb) : gelaende.terrainAn(x, z));
  if (st.egoModus && !f.turm) {
    let [px, pz] = fahrerPunkt(f, masse, st.yaw);
    if (kollision) {   // Front an der Hauswand: nicht in die Wand
      const t = kollision.strahl(f.x, f.z, px, pz, eb);
      if (t < 1) { const q = Math.max(0, t - FAHRER_VOR / Math.hypot(px - f.x, pz - f.z)); px = f.x + (px - f.x) * q; pz = f.z + (pz - f.z) * q; }
    }
    const py = unterDecke(gelaende, px, pz, boden(px, pz) + Math.max(FAHRER_MIN, masse.h * FAHRER_HOCH), f.y), n = pitch - FAHRER_NEIGUNG, c = Math.cos(n);   // etwas flacher als außen: Blick auf die Straße
    cam.position.set(px, py, pz);
    cam.lookAt(px - Math.sin(st.yaw) * c, py - Math.sin(n), pz - Math.cos(st.yaw) * c);
    return;
  }
  if (st.egoModus) {
    cam.position.set(tx, unterDecke(gelaende, tx, tz, ty + 0.2, f.y), tz);
    cam.lookAt(tx - Math.sin(st.yaw) * cp, ty + 0.2 - sp, tz - Math.cos(st.yaw) * cp);
    return;
  }
  const abstand = Math.max(st.abstand, 5) * 0.7 + masse.l * 0.95;
  const hoch = !f.turm && masse.h >= HOCH_AB;
  let px = tx + Math.sin(st.yaw) * cp * abstand, py = ty + sp * abstand + (hoch ? masse.h : 0), pz = tz + Math.cos(st.yaw) * cp * abstand;
  if (kollision) {
    const t = kollision.strahl(f.x, f.z, px, pz, eb);
    if (t < 1) { const L = Math.hypot(px - f.x, pz - f.z), q = Math.max(Math.min(1, (masse.l * 0.6) / L), t - RAND / L); px = f.x + (px - f.x) * q; pz = f.z + (pz - f.z) * q; py = ty + (py - ty) * Math.min(1, q * 1.2) + (1 - q) * 3; }
  }
  cam.position.set(px, unterDecke(gelaende, px, pz, Math.max(py, gelaende.hoeheAn(px, pz, eb) + 0.8), f.y), pz);
  if (hoch) { const d = masse.l / 2 + 8; cam.lookAt(tx - Math.sin(st.yaw) * d, f.y + 1 - Math.sin(pitch - 0.28) * d * 0.5, tz - Math.cos(st.yaw) * d); }   // weit voraus auf die Straße
  else cam.lookAt(tx - Math.sin(st.yaw) * 6, ty - sp * 6 * (f.steil && sp < 0 ? 1.4 : 0.3), tz - Math.cos(st.yaw) * 6);   // Skyranger: steil nach oben schauen
}
