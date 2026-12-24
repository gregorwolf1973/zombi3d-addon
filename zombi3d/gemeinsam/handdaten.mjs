// Handsockets und Waffenlagen: Schlüssel, Prüfung und Normalisierung der beiden JSON-Dateien in client/daten/ (Client UND Server/Tests, reine Mathematik ohne three.js).
// handsockets.json: je Held und Hand ein Socket (Lage relativ zum Handknochen). waffenlage.json (Fassung 3, E5): je Waffe zwei Punkte (Griff, Vorderschaft), je Held nur die Waffengröße;
// die Lagen der Fassung 2 bleiben im Block `alt` erhalten. egolage.json: Lage des Viewmodels der Ego-Ansicht je Waffe.
import { HELDEN, HELDEN_KRIEG_NEU } from './regeln.mjs';
import { GESICHT_HELDEN } from './bwgesichter.mjs';
import { EGO_ARME } from './egoarme.mjs';

export const WAFFEN_SCHLUESSEL = ['pistole', 'gewehr', 'schrot', 'armbrust', 'messer_kampf', 'messer_fleischer', 'schlaeger'];
export const FINGER = ['daumen', 'zeige', 'mittel', 'ring', 'klein'];
export const HAENDE = ['R', 'L'];
const MAX_POS = 0.6;   // m – alles darüber ist ein Tippfehler (Waffenlage)
export const MAX_HAND_POS = 0.25;   // m – Hand-Sockets liegen nie weiter als so weit vom Handknochen (größere Werte entstehen nur durch Bedienfehler in der Werkstatt)

const zahlen = (a, n, grenze, was) => {
  if (!Array.isArray(a) || a.length !== n || a.some(v => typeof v !== 'number' || !Number.isFinite(v))) throw new Error(`${was}: ${n} Zahlen erwartet`);
  if (grenze && a.some(v => Math.abs(v) > grenze)) throw new Error(`${was}: Wert außerhalb ±${grenze}`);
  return a;
};
const runde = (a, s = 5) => a.map(v => +v.toFixed(s));
// Quaternion normalisieren (Länge ≠ 1 → 1); Länge 0 ist ungültig
export function quatNormal(q, was = 'quat') {
  zahlen(q, 4, 0, was); const l = Math.hypot(...q);
  if (l < 1e-6) throw new Error(`${was}: Länge 0`);
  return runde(q.map(v => v / l), 6);
}
// Die drei Achsen (Spalten der Drehmatrix) eines Quaternions: [X, Y, Z] – für die Orthonormal-Prüfung und die Anzeige
export function achsen([x, y, z, w]) {
  return [[1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)]];
}
const ENTFERNT = ['alan', 'einsatz', 'polizist'];   // Helden bis 0.67: ihre Lagen stehen noch im Archivteil `alt` der waffenlage.json
export function orthonormal(q, eps = 1e-5) {
  const A = achsen(q), d = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const kreuz = [A[0][1] * A[1][2] - A[0][2] * A[1][1], A[0][2] * A[1][0] - A[0][0] * A[1][2], A[0][0] * A[1][1] - A[0][1] * A[1][0]];
  return A.every(u => Math.abs(d(u, u) - 1) < eps) && Math.abs(d(A[0], A[1])) < eps && Math.abs(d(A[0], A[2])) < eps && Math.abs(d(A[1], A[2])) < eps && Math.abs(d(kreuz, A[2]) - 1) < eps;   // rechtshändig: X × Y = Z
}

// Prüft und normalisiert { version, helden: { <held>: { R: {pos, quat}, L?: {pos, quat} } } }; wirft bei Fehlern. Unbekannte Helden/Felder werden abgewiesen bzw. verworfen.
export function pruefeHandsockets(d) {
  if (!d || typeof d !== 'object' || !d.helden || typeof d.helden !== 'object') throw new Error('handsockets: Feld helden fehlt');
  const aus = { version: 1, hinweis: typeof d.hinweis === 'string' ? d.hinweis.slice(0, 600) : '', helden: {} };
  for (const h of HELDEN) {
    if (GESICHT_HELDEN.includes(h)) continue;   // 1.0 Gesichtshelden nutzen die Sockets ihrer Grundfigur (client/figur.mjs)
    const e = d.helden[h]; if (!e && HELDEN_KRIEG_NEU.includes(h)) continue;   // 23.12. Soldaten haben keine eigenen Haltepunkte (Griffpunkte der Waffe) – ohne diese Ausnahme ließ sich in der Werkstatt nichts mehr speichern
    if (!e) throw new Error(`handsockets: Held ${h} fehlt`);
    aus.helden[h] = {};
    for (const hand of HAENDE) {
      if (!e[hand]) { if (hand === 'R') throw new Error(`handsockets: ${h}.R fehlt`); continue; }
      const pos = zahlen(e[hand].pos, 3, 0, `${h}.${hand}.pos`);
      if (pos.some(v => Math.abs(v) > MAX_HAND_POS)) throw new Error(`Haltepunkt ${hand === 'L' ? 'linke' : 'rechte'} Hand von ${h} ist ${Math.hypot(...pos).toFixed(2).replace('.', ',')} m von der Hand entfernt (erlaubt ${String(MAX_HAND_POS).replace('.', ',')} m)`);
      aus.helden[h][hand] = { pos: runde(pos), quat: quatNormal(e[hand].quat, `${h}.${hand}.quat`) };
      if (hand === 'R' && e.R.waffenSkala !== undefined) {   // optional: Größe der Waffen in dieser Hand (Comic-Helden)
        const s = e.R.waffenSkala; if (typeof s !== 'number' || !(s >= 0.3 && s <= 3)) throw new Error(`handsockets: ${h}.R.waffenSkala muss 0,3–3 sein`);
        if (s !== 1) aus.helden[h].R.waffenSkala = +s.toFixed(3);
      }
    }
  }
  for (const h of Object.keys(d.helden)) if (!HELDEN.includes(h)) throw new Error(`handsockets: unbekannter Held ${h}`);
  return aus;
}
// Fassung 2 (bis 0.16): je Waffe und Held eine von Hand eingestellte Lage relativ zum rechten Socket { pos, quat, vorder: [x,y,z]|null, anzug, griff: {daumen…klein}, skala?, griffL? }.
// Lebt in Fassung 3 als Block `alt` weiter: die Comic-Helden (Kit-Skelett, client/haltung.mjs) halten ihre Waffen weiter danach, für alle anderen ist er nur noch Archiv.
export function pruefeWaffenlageV2(d) {
  if (!d || typeof d !== 'object' || !d.waffen || typeof d.waffen !== 'object') throw new Error('waffenlage: Feld waffen fehlt');
  const aus = { version: 2, hinweis: typeof d.hinweis === 'string' ? d.hinweis.slice(0, 600) : '', waffen: {}, helden: {} };
  for (const w of WAFFEN_SCHLUESSEL) { if (!d.waffen[w]) throw new Error(`waffenlage: ${w} fehlt`); aus.waffen[w] = waffenEintrag(d.waffen[w], w); }
  for (const w of Object.keys(d.waffen)) if (!WAFFEN_SCHLUESSEL.includes(w)) throw new Error(`waffenlage: unbekannte Waffe ${w}`);
  // seit 0.10.3: eigene Lage je Held und Waffe (fehlende Einträge nehmen die Vorgabe aus waffen)
  for (const [h, eintraege] of Object.entries(d.helden ?? {})) {
    if (!HELDEN.includes(h) && !ENTFERNT.includes(h)) throw new Error(`waffenlage: unbekannter Held ${h}`);
    if (!eintraege || typeof eintraege !== 'object') throw new Error(`waffenlage: helden.${h} ist kein Objekt`);
    aus.helden[h] = {};
    for (const [w, e] of Object.entries(eintraege)) { if (!WAFFEN_SCHLUESSEL.includes(w)) throw new Error(`waffenlage: unbekannte Waffe ${h}.${w}`); aus.helden[h][w] = waffenEintrag(e, `${h}.${w}`); }
  }
  return aus;
}
function waffenEintrag(e, w) {
  const griff = {}; for (const f of FINGER) { const v = e.griff?.[f]; if (typeof v !== 'number' || !(v >= 0 && v <= 1)) throw new Error(`waffenlage: ${w}.griff.${f} muss 0–1 sein`); griff[f] = +v.toFixed(3); }
  const anzug = e.anzug ?? 0; if (typeof anzug !== 'number' || !(anzug >= 0 && anzug <= 0.4)) throw new Error(`waffenlage: ${w}.anzug muss 0–0,4 m sein`);
  const skala = e.skala ?? 1; if (typeof skala !== 'number' || !(skala >= 0.2 && skala <= 4)) throw new Error(`waffenlage: ${w}.skala (Waffengröße) muss 0,2–4 sein`);
  const aus = { pos: runde(zahlen(e.pos, 3, MAX_POS, `${w}.pos`)), quat: quatNormal(e.quat, `${w}.quat`), vorder: e.vorder == null ? null : runde(zahlen(e.vorder, 3, 1.5, `${w}.vorder`)), anzug, griff };
  if (skala !== 1) aus.skala = +skala.toFixed(3);
  if (e.griffL != null) { aus.griffL = {}; for (const f of FINGER) { const v = e.griffL[f]; if (typeof v !== 'number' || !(v >= 0 && v <= 1)) throw new Error(`waffenlage: ${w}.griffL.${f} muss 0–1 sein`); aus.griffL[f] = +v.toFixed(3); } }
  return aus;
}
// ---- Waffenlage Fassung 3 (E5): je Waffe ZWEI PUNKTE im Waffenrahmen (+x Lauf, +y oben, +z rechts; Meter am Modell in Größe 1) und je Held nur noch die Waffengröße.
//   waffen.<waffe> = { griff: [x,y,z] (dort liegt die Handfläche der Waffenhand), dreh: Quaternion (Drehung der Waffe gegen den rechten Hand-Socket; Schusswaffen ≈ 0,0,0,1),
//                      vorder: [x,y,z]|null (Handfläche der Stützhand: Vorderschaft, Pistole = Stützhand am Griff), finger/fingerL: Fingerkrümmung 0–1 }
//   groesse.<held>.<waffe> = Zahl (fehlt = 1);  alt = Fassung 2 (siehe pruefeWaffenlageV2)
// Die rechte Hand sitzt fest am Griff, die linke kommt per Zwei-Knochen-IK an `vorder`, die Waffe selbst wird zur Brust/Schulter ausgerichtet (client/griffhaltung.mjs).
export const WAFFENLAGE_VERSION = 3;
const quatDreh = ([x, y, z, w], [a, b, c]) => {   // Vektor mit Quaternion drehen
  const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a);
  return [a + w * tx + (y * tz - z * ty), b + w * ty + (z * tx - x * tz), c + w * tz + (x * ty - y * tx)];
};
const fingerPruefen = (g, was) => { const aus = {}; for (const f of FINGER) { const v = g?.[f]; if (typeof v !== 'number' || !(v >= 0 && v <= 1)) throw new Error(`waffenlage: ${was}.${f} muss 0–1 sein`); aus[f] = +v.toFixed(3); } return aus; };
// Fassung 2 → 3, ohne etwas zu verwerfen: Griffpunkt = Socket-Ursprung im Waffenrahmen (−q⁻¹·pos), dreh = quat, vorder und Finger übernommen, Größen aus helden.*.skala, alles Alte unter `alt`.
export function migriereWaffenlage(d) {
  const v2 = pruefeWaffenlageV2(d), aus = { version: WAFFENLAGE_VERSION, hinweis: '', waffen: {}, groesse: {}, alt: v2 };
  for (const [w, e] of Object.entries(v2.waffen)) {
    const inv = [-e.quat[0], -e.quat[1], -e.quat[2], e.quat[3]];
    aus.waffen[w] = { griff: runde(quatDreh(inv, e.pos.map(v => -v))), dreh: e.quat, vorder: e.vorder, finger: e.griff, ...(e.griffL ? { fingerL: e.griffL } : {}) };
  }
  for (const [h, eintraege] of Object.entries(v2.helden)) for (const [w, e] of Object.entries(eintraege)) if (e.skala && e.skala !== 1) (aus.groesse[h] ??= {})[w] = e.skala;
  return aus;
}
// Prüft und normalisiert Fassung 3; eine Datei in Fassung 2 wird übernommen (migriereWaffenlage).
export function pruefeWaffenlage(d) {
  if (!d || typeof d !== 'object' || !d.waffen || typeof d.waffen !== 'object') throw new Error('waffenlage: Feld waffen fehlt');
  if ((d.version ?? 2) < WAFFENLAGE_VERSION) return pruefeWaffenlage(migriereWaffenlage(d));
  const aus = { version: WAFFENLAGE_VERSION, hinweis: typeof d.hinweis === 'string' ? d.hinweis.slice(0, 600) : '', waffen: {}, groesse: {} };
  for (const w of WAFFEN_SCHLUESSEL) {
    const e = d.waffen[w]; if (!e) throw new Error(`waffenlage: ${w} fehlt`);
    aus.waffen[w] = { griff: runde(zahlen(e.griff, 3, MAX_POS, `${w}.griff`)), dreh: quatNormal(e.dreh ?? [0, 0, 0, 1], `${w}.dreh`), vorder: e.vorder == null ? null : runde(zahlen(e.vorder, 3, 1.5, `${w}.vorder`)), finger: fingerPruefen(e.finger, `${w}.finger`) };
    if (e.fingerL != null) aus.waffen[w].fingerL = fingerPruefen(e.fingerL, `${w}.fingerL`);
  }
  for (const w of Object.keys(d.waffen)) if (!WAFFEN_SCHLUESSEL.includes(w)) throw new Error(`waffenlage: unbekannte Waffe ${w}`);
  for (const [h, eintraege] of Object.entries(d.groesse ?? {})) {
    if (!HELDEN.includes(h)) throw new Error(`waffenlage: unbekannter Held ${h}`);
    if (!eintraege || typeof eintraege !== 'object') throw new Error(`waffenlage: groesse.${h} ist kein Objekt`);
    for (const [w, s] of Object.entries(eintraege)) {
      if (!WAFFEN_SCHLUESSEL.includes(w)) throw new Error(`waffenlage: unbekannte Waffe ${h}.${w}`);
      if (typeof s !== 'number' || !(s >= 0.2 && s <= 4)) throw new Error(`waffenlage: groesse.${h}.${w} (Waffengröße) muss 0,2–4 sein`);
      if (s !== 1) (aus.groesse[h] ??= {})[w] = +s.toFixed(3);
    }
  }
  if (d.alt) aus.alt = pruefeWaffenlageV2(d.alt);
  return aus;
}
// Ego-Ansicht (client/daten/egolage.json): je Waffe die Lage des Viewmodels vor der Kamera. pos/ziel = Griffpunkt in Kamerakoordinaten (m: rechts, oben, −vorn), ziel = beim Zielen;
// dreh = [Nicken, Gieren, Rollen] in Grad; skala = Größe. Schlüssel: Waffenarten des Spiels und `faust`. Optional (E14, client/egoarm.mjs): stuetz = linke Hand am Vorderschaft
// { finger, flaeche (Richtungen im Waffenrahmen), versatz?, griff? (Finger 0–1) }; arme = { R?, L?: { arm (Richtung Ellbogen → Handgelenk), knick? (0–180°), streck? (0,8–1,6) } }.
// E15: stuetz.ziel und arme.R/L.ziel = dieselben Felder beim Zielen; zielDreh = dreh beim Zielen.
// 0.26.0: finger = Finger 0–1 der Waffenhand (ersetzt den Wert aus waffenlage.json); modelle.<Armmodell>.<Waffe> = { finger?, stuetz?, arme? } ersetzt diese Felder für ein Armmodell.
export const EGO_SCHLUESSEL = ['pistole', 'gewehr', 'schrot', 'armbrust', 'messer', 'schlaeger', 'faust'];
const egoRichtung = (v, was) => { const r = runde(zahlen(v, 3, 1, was)); if (Math.hypot(...r) < 0.1) throw new Error(`${was} ist keine Richtung`); return r; };
const egoBereich = (v, von, bis, was) => { if (typeof v !== 'number' || !(v >= von && v <= bis)) throw new Error(`${was} muss ${von}–${bis} sein`); return v; };
function egoStuetz(s, w) {
  const aus = { finger: egoRichtung(s.finger, `${w}.stuetz.finger`), flaeche: egoRichtung(s.flaeche, `${w}.stuetz.flaeche`) };
  const [a, b] = [aus.finger, aus.flaeche], kreuz = Math.hypot(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
  if (kreuz < 0.1 * Math.hypot(...a) * Math.hypot(...b)) throw new Error(`egolage: ${w}.stuetz – finger und flaeche zeigen in dieselbe Richtung`);
  if (s.versatz != null) aus.versatz = runde(zahlen(s.versatz, 3, 0.15, `${w}.stuetz.versatz`));
  if (s.griff != null) aus.griff = fingerPruefen(s.griff, `${w}.stuetz.griff`);
  if (s.ziel != null) aus.ziel = egoStuetz({ ...s.ziel, ziel: null }, w);
  return aus;
}
function egoArme(a, w) {
  const aus = {};
  const wahl = (e, was) => ({ arm: egoRichtung(e.arm, `${was}.arm`), ...(e.knick != null ? { knick: egoBereich(e.knick, 0, 180, `${was}.knick`) } : {}), ...(e.streck != null ? { streck: egoBereich(e.streck, 0.8, 1.6, `${was}.streck`) } : {}) });
  for (const [S, e] of Object.entries(a)) {
    if (S !== 'R' && S !== 'L') throw new Error(`egolage: ${w}.arme.${S} – nur R und L`);
    aus[S] = { ...wahl(e, `${w}.arme.${S}`), ...(e.ziel != null ? { ziel: wahl(e.ziel, `${w}.arme.${S}.ziel`) } : {}) };
  }
  return aus;
}
function egoModelle(m) {
  return Object.fromEntries(Object.entries(m).map(([id, waffen]) => {
    if (!EGO_ARME.some(a => a.id === id)) throw new Error(`egolage: unbekanntes Armmodell ${id}`);
    return [id, Object.fromEntries(Object.entries(waffen).map(([w, e]) => {
      if (!EGO_SCHLUESSEL.includes(w)) throw new Error(`egolage: unbekannte Waffe ${w} (modelle.${id})`);
      const was = `modelle.${id}.${w}`;
      return [w, { ...(e.finger ? { finger: fingerPruefen(e.finger, `${was}.finger`) } : {}), ...(e.stuetz ? { stuetz: egoStuetz(e.stuetz, was) } : {}), ...(e.arme ? { arme: egoArme(e.arme, was) } : {}) }];
    }))];
  }));
}
export function pruefeEgolage(d) {
  if (!d || typeof d !== 'object' || !d.waffen || typeof d.waffen !== 'object') throw new Error('egolage: Feld waffen fehlt');
  const aus = { version: 1, hinweis: typeof d.hinweis === 'string' ? d.hinweis.slice(0, 1200) : '', waffen: {} };
  for (const w of EGO_SCHLUESSEL) {
    const e = d.waffen[w]; if (!e) throw new Error(`egolage: ${w} fehlt`);
    const skala = e.skala ?? 1; if (typeof skala !== 'number' || !(skala >= 0.2 && skala <= 4)) throw new Error(`egolage: ${w}.skala muss 0,2–4 sein`);
    aus.waffen[w] = { pos: runde(zahlen(e.pos, 3, 1.5, `${w}.pos`)), dreh: runde(zahlen(e.dreh ?? [0, 0, 0], 3, 180, `${w}.dreh`), 2), ziel: runde(zahlen(e.ziel ?? e.pos, 3, 1.5, `${w}.ziel`)), ...(skala !== 1 ? { skala: +skala.toFixed(3) } : {}), ...(e.zielDreh ? { zielDreh: runde(zahlen(e.zielDreh, 3, 45, `${w}.zielDreh`), 2) } : {}), ...(e.stuetz ? { stuetz: egoStuetz(e.stuetz, w) } : {}), ...(e.arme ? { arme: egoArme(e.arme, w) } : {}), ...(e.finger ? { finger: fingerPruefen(e.finger, `${w}.finger`) } : {}) };
  }
  for (const w of Object.keys(d.waffen)) if (!EGO_SCHLUESSEL.includes(w)) throw new Error(`egolage: unbekannte Waffe ${w}`);
  if (d.modelle) aus.modelle = egoModelle(d.modelle);
  return aus;
}
// JSON mit kurzen Zahlenzeilen (lesbare Diffs): Zahlenlisten bleiben in einer Zeile
export function schoenJson(obj) {
  return JSON.stringify(obj, null, 1).replace(/\[[^\[\]{}"]*\]/g, a => a.replace(/\s+/g, ' ').replace('[ ', '[').replace(' ]', ']')) + '\n';
}
