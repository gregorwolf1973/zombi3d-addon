// Eckkarte (Vorbild: zombies/client/uebersicht.mjs): dreht mit dem Blick (die eigene Figur zeigt immer nach oben, „N“ am Rand), antippen oder Taste M vergrößert.
// Zoom in fünf Stufen (0.26.1): Knöpfe + und − an der Karte, Mausrad darüber, Tasten + und −, am Handy zwei Finger; die Stufe wird gemerkt.
// Zeigt dich, Mitspieler und Bots, das Safehouse, deine Ausrüstungsbündel, Aufgaben mit Ort, Fahrzeuge und markante Gebäude (groß auch Straßennamen) – keine Zombies. Einstellungen wie im 2D-Spiel: Kartenbild Luftbild oder gezeichnet,
// Deckkraft sehr blass / blass / deckend. 2D-Canvas: das Grundbild wird je Weltkachel einmal gezeichnet, wenn die Karte sie zeigt (0.36.0, höchstens
// BILDER_MAX im Speicher), die Karte höchstens zehnmal je Sekunde neu.
// Straßen: welt/strassen.json (© OpenStreetMap-Mitwirkende, ODbL; © Bayerische Vermessungsverwaltung, CC BY 4.0).
import { ortAufKarte } from '../gemeinsam/weltschrift.mjs';
import { BODEN_ARTEN } from '../gemeinsam/boden.mjs';
import { markanteOrte, namensPunkte, ORT_ARTEN } from '../gemeinsam/orte.mjs';
import { kachelListe, abstandKachel } from '../gemeinsam/kacheln.mjs';
import { Raster, huelle } from '../gemeinsam/raster.mjs';
import { plakette } from './ortzeichen.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { frontPunkt, linienPunkte, linieAn } from '../gemeinsam/front.mjs';
import { GITTER_M, pktVon, gitterZahl } from '../gemeinsam/gitter.mjs';
import { tasteName } from './tastenbelegung.mjs';

export const SICHT_KLEIN = 60, SICHT_FAHRT = 100, SICHT_GROSS = 170;   // m von der Mitte bis zum Kartenrand
export const ZOOM = [0.45, 0.67, 1, 1.45, 2.1], ZOOM_VORGABE = 2, SICHT_MAX = 260;   // Faktor je Stufe auf die Sichtweite (0 = nächste)
export const zoomStufe = n => { const i = Number(n); return n === null || n === undefined || !Number.isFinite(i) ? ZOOM_VORGABE : Math.min(ZOOM.length - 1, Math.max(0, Math.round(i))); };
export const sichtweite = (gross, fahrt, stufe) => Math.min(SICHT_MAX, (gross ? SICHT_GROSS : fahrt ? SICHT_FAHRT : SICHT_KLEIN) * ZOOM[zoomStufe(stufe)]);
export const KNEIFEN = 1.28;      // Fingerabstand um diesen Faktor geändert = eine Stufe
const RAD_SCHRITT = 40;           // aufsummierter Mausradweg je Stufe (Tastfelder liefern viele kleine Schritte)
export const GROSS_TOUCH_MS = 10000;   // Touch: die große Karte wird von selbst wieder klein, damit sie nie dauerhaft im Weg liegt
const PXM = 2;                    // Bildpunkte je Meter im Grundbild
const SAUM = 0.5;                 // m: so weit reicht das Bild einer Kachel über ihren Rand (keine Fugen beim Drehen)
export const BILDER_MAX = 20;     // Kachelbilder im Speicher (je 1 MB)
const LUFT = new Map();           // Kachel-Nr → kleines Luftbild (Bild) bzw. null (lädt noch); schon vor dem Beitritt gefüllt (luftVorladen)
function luftLaden(basis, t, fertig = () => {}) {
  if (LUFT.has(t.k)) return LUFT.get(t.k);
  LUFT.set(t.k, null);
  const img = new Image(); img.onload = () => { LUFT.set(t.k, img); fertig(img); }; img.onerror = () => LUFT.delete(t.k); img.src = `${basis}luftbild_${t.i}_${t.j}_klein.jpg`;
  return null;
}
// Luftbilder der Eckkarte um den Startort schon vor dem Beitritt laden (so liegen sie beim ersten Zeichnen bereit)
export function luftVorladen(basis, meta, ort) {
  return Promise.all(kachelListe(meta).filter(t => abstandKachel(t, ort.x, ort.z) <= SICHT_MAX * 1.5).map(t => new Promise(ok => {
    if (LUFT.has(t.k)) return ok(); const img = new Image(); LUFT.set(t.k, null); img.onload = () => { LUFT.set(t.k, img); ok(); }; img.onerror = () => { LUFT.delete(t.k); ok(); }; img.src = `${basis}luftbild_${t.i}_${t.j}_klein.jpg`;
  })));
}
const MIN_ABSTAND_S = 0.1, RUHE_S = 0.5;

// Beschriftung der großen Karte: je Straße ein Name (bei langen ein zweiter) an der Stelle nahe der Mitte, längs zur Straße und nie auf dem Kopf, ohne
// Überschneidungen. namen: Map name → Punkte (gemeinsam/orte.mjs namensPunkte); breite(t) = Textbreite in Bildpunkten; belegt: schon vergebene Kreise
// → [{ n, x, y, w (Drehung), r }] in Bildpunkten ab der Mitte
export function namenSetzen(namen, mitte, yaw, massstab, halb, breite, belegt = []) {
  const aus = [], c = Math.cos(yaw), s = Math.sin(yaw);
  for (const [n, punkte] of namen) {
    const r = breite(n) / 2, kand = [];
    for (const p of punkte) {
      const [x, y] = kartenPunkt(p.x, p.z, mitte, yaw, massstab);
      if (Math.abs(x) > halb - 12 || Math.abs(y) > halb - 12) continue;
      let w = Math.atan2(s * p.ux + c * p.uz, c * p.ux - s * p.uz);
      if (w > Math.PI / 2) w -= Math.PI; else if (w <= -Math.PI / 2) w += Math.PI;
      if (Math.abs(x) + Math.abs(Math.cos(w)) * r > halb - 3 || Math.abs(y) + Math.abs(Math.sin(w)) * r > halb - 3) continue;   // ganz im Bild
      kand.push({ n, x, y, w, r, wert: Math.hypot(x, y) });
    }
    kand.sort((a, b) => a.wert - b.wert);
    let zahl = 0;
    for (const k of kand) {
      // Text als Kette kleiner Kreise: so dürfen sich Namen nahekommen, ohne sich zu kreuzen
      const kette = []; for (let t = -k.r; t <= k.r; t += 12) kette.push({ x: k.x + Math.cos(k.w) * t, y: k.y + Math.sin(k.w) * t, r: 7 });
      if (kette.some(q => belegt.some(b => Math.hypot(b.x - q.x, b.y - q.y) < b.r + q.r)) || aus.some(a => a.n === n && Math.hypot(a.x - k.x, a.y - k.y) < halb * 0.9)) continue;
      aus.push(k); belegt.push(...kette); if (++zahl === 2) break;
    }
  }
  return aus;
}
// Weltpunkt → Lage auf der Karte (Bildpunkte ab der Mitte, y nach unten). yaw = Blickwinkel der Kamera (Vorwärts = (−sin yaw, −cos yaw) in (x, z))
export function kartenPunkt(x, z, mitte, yaw, massstab) {
  const dx = (x - mitte.x) * massstab, dz = (z - mitte.z) * massstab, c = Math.cos(yaw), s = Math.sin(yaw);
  return [c * dx - s * dz, s * dx + c * dz];
}
// Punkt auf das Quadrat mit halber Seite `halb` begrenzen (Richtung bleibt) → { x, y, rand: war außerhalb }
export function amRand(x, y, halb) {
  const m = Math.max(Math.abs(x), Math.abs(y));
  return m > halb ? { x: x * halb / m, y: y * halb / m, rand: true } : { x, y, rand: false };
}
export const nordRichtung = yaw => [Math.sin(yaw), -Math.cos(yaw)];

const WEG = new Set(['footway', 'path', 'cycleway', 'track', 'pedestrian']), HAUPT = new Set(['primary', 'secondary']);
const BODENFARBE = { gras: [95, 143, 72], asphalt: [150, 150, 146], schotter: [190, 174, 134], wald: [60, 108, 49], holz: [150, 110, 70], beton: [185, 182, 170] };

// 0.99.152 Paket F „Abschnitt halten“: orange Linie mit Querstrichen an den Enden (dort stehen die Lichtsäulen); p: [[x, y], [x, y]] in Bildpunkten
// 14.12. Gregor: Kamerad am Boden (wiederbelebbar) – Kreis mit weißem Kreuz und pulsierendem Ring; Menschen rot, Bots hellblau
export const UNTEN_FARBE = { mensch: '#ff3b30', bot: '#7fb2ff', menschText: '#ffc4bd', botText: '#cfe0ff' };
export const untenPuls = (t = performance.now()) => 0.5 + 0.5 * Math.sin(t / 180);
function untenZeichen(g, x, y, r, bot, puls) {
  const farbe = bot ? UNTEN_FARBE.bot : UNTEN_FARBE.mensch;
  g.save(); g.globalAlpha = 0.95 - 0.6 * puls; g.beginPath(); g.arc(x, y, r * (1.35 + 0.65 * puls), 0, 2 * Math.PI); g.lineWidth = 2.2; g.strokeStyle = farbe; g.stroke(); g.restore();
  g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fillStyle = farbe; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
  const k = r * 0.62, b = r * 0.2; g.fillStyle = '#fff'; g.fillRect(x - b, y - k, 2 * b, 2 * k); g.fillRect(x - k, y - b, 2 * k, 2 * b);
}
const entfText = d => (d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d / 10) * 10 + ' m');
function abschnittLinie(g, [a, b], s = 1) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * 7 * s, ny = (b[0] - a[0]) / L * 7 * s;
  g.save(); g.lineCap = 'round'; g.strokeStyle = '#000b'; g.lineWidth = 6 * s; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  g.strokeStyle = '#ff8a1f'; g.lineWidth = 3.2 * s; g.setLineDash([9 * s, 5 * s]); g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); g.setLineDash([]);
  for (const p of [a, b]) { g.strokeStyle = '#000b'; g.lineWidth = 5.5 * s; g.beginPath(); g.moveTo(p[0] - nx, p[1] - ny); g.lineTo(p[0] + nx, p[1] + ny); g.stroke(); g.strokeStyle = '#ff8a1f'; g.lineWidth = 3 * s; g.stroke(); }
  g.restore();
}
function linie(g, p, x0, z0) { g.beginPath(); g.moveTo((p[0] - x0) * PXM, (p[1] - z0) * PXM); for (let i = 2; i < p.length; i += 2) g.lineTo((p[i] - x0) * PXM, (p[i + 1] - z0) * PXM); g.stroke(); }
function ring(g, p, x0, z0) { g.beginPath(); p.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo']((x - x0) * PXM, (z - z0) * PXM)); g.closePath(); }

// Was je Kachel zu zeichnen ist: Straßen und Hausringe mit Ortsraster (einmal je Welt)
export function kartenStoff(daten) {
  const strassen = new Raster(64), haeuser = Raster.vonRingen(daten.grund ?? [], 4, 64);
  (daten.strassen?.strassen ?? []).forEach((s, i) => { const p = []; for (let k = 0; k + 1 < s.p.length; k += 2) p.push([s.p[k], s.p[k + 1]]); const [a, b, c, d] = huelle(p), r = (s.b ?? 4) * 2 + 8; strassen.setze(a - r, b - r, c + r, d + r, i); });
  return { strassen, haeuser, safe: daten.innen?.haeuser.find(h => h.plan.lager)?.ring, grenze: daten.grenze ?? null, wasser: daten.strassen?.wasser ?? [] };
}

// Grundbild der Kachel t: luft = geladenes Luftbild (Bild) oder null (gezeichnete Karte)
function grundbild(daten, stoff, t, luft) {
  const { meta, boden } = daten, c = document.createElement('canvas'), x0 = t.x0 - SAUM, z0 = t.z0 - SAUM, breit = t.ka + 2 * SAUM;
  c.width = c.height = breit * PXM;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  if (luft) g.drawImage(luft, 0, 0, c.width, c.height);
  else if (boden) {
    const zelle = meta.groesse / boden.n, kn = Math.round(t.ka / zelle), i0 = Math.round((t.x0 - rahmen(meta).xw) / zelle), j0 = Math.round((t.z0 - rahmen(meta).zn) / zelle);
    const k = document.createElement('canvas'); k.width = k.height = kn; const kg = k.getContext('2d'), b = kg.createImageData(kn, kn);
    for (let j = 0; j < kn; j++) for (let i = 0; i < kn; i++) { const f = BODENFARBE[BODEN_ARTEN[boden.daten[(j0 + j) * boden.n + i0 + i]]] ?? BODENFARBE.beton; b.data.set([f[0], f[1], f[2], 255], (j * kn + i) * 4); }
    kg.putImageData(b, 0, 0); g.drawImage(k, 0, 0, c.width, c.height);
  } else { g.fillStyle = '#5b8f45'; g.fillRect(0, 0, c.width, c.height); }
  g.lineJoin = g.lineCap = 'round';
  for (const w of stoff.wasser) {   // Gewässer (0.39.0): Isar und Bäche aus strassen.json
    if (w.flaeche) { g.beginPath(); for (let i = 0; i + 1 < w.flaeche.length; i += 2) g[i ? 'lineTo' : 'moveTo']((w.flaeche[i] - x0) * PXM, (w.flaeche[i + 1] - z0) * PXM); g.closePath(); g.fillStyle = luft ? 'rgba(58,140,214,.55)' : '#6aaee0'; g.fill(); g.strokeStyle = 'rgba(190,225,250,.8)'; g.lineWidth = 1.5; g.stroke(); }
    for (const l of w.linie ?? []) { g.strokeStyle = luft ? 'rgba(70,160,230,.9)' : '#6aaee0'; g.lineWidth = Math.max(2.5, (w.b ?? 3) * PXM); linie(g, l, x0, z0); }
  }
  const liste = daten.strassen?.strassen ?? [], alle = stoff.strassen.bereich(x0, z0, x0 + breit, z0 + breit).sort((a, b) => a - b).map(i => liste[i]);
  const wege = alle.filter(s => WEG.has(s.t)), fahr = alle.filter(s => !WEG.has(s.t));
  const breite = s => Math.max(3, s.b * PXM * (HAUPT.has(s.t) ? 1.25 : 1));
  if (luft) g.setLineDash([5, 5]);
  g.strokeStyle = luft ? 'rgba(255,255,255,.75)' : '#e3d6b0'; g.lineWidth = 2; for (const s of wege) linie(g, s.p, x0, z0);
  g.setLineDash([]); const uf = daten.gelaende?.tg?.uf;   // 24.12. Radweg-Unterführung B11: gestrichelt, nach den Straßen (weiter unten)
  g.strokeStyle = luft ? 'rgba(25,25,28,.9)' : '#4b4b4b'; for (const s of fahr) { g.lineWidth = breite(s) + 3; linie(g, s.p, x0, z0); }
  for (const s of fahr) { g.strokeStyle = HAUPT.has(s.t) ? '#f6d86a' : s.t === 'service' ? '#d6d6d2' : '#f4f4f0'; g.lineWidth = breite(s); linie(g, s.p, x0, z0); }
  if (uf) { g.setLineDash([4, 4]); g.strokeStyle = 'rgba(60,60,64,.9)'; g.lineWidth = 2; linie(g, uf.zonen.flatMap(zn => [zn.A.ax, zn.A.az]), x0, z0); g.setLineDash([]); }
  const gleise = daten.ausstattung?.gleise ?? [];   // 13.12. Industriegleis (ausstattung.json „gleise“): Bahnsignatur dunkel mit weißen Strichen, über den Straßen (Bahnübergänge sichtbar)
  if (gleise.length) {
    const w = Math.max(2.5, 1.5 * PXM);
    g.setLineDash([]); g.strokeStyle = luft ? 'rgba(20,20,22,.95)' : '#3c3c3c'; g.lineWidth = w + 2; for (const p of gleise) linie(g, p, x0, z0);
    g.setLineDash([w * 2.5, w * 2.5]); g.lineCap = 'butt'; g.strokeStyle = '#f4f4f0'; g.lineWidth = w; for (const p of gleise) linie(g, p, x0, z0);
    g.setLineDash([]); g.lineCap = 'round';
  }
  const safe = stoff.safe;
  g.fillStyle = luft ? 'rgba(255,214,190,.30)' : '#c9775c'; g.strokeStyle = luft ? 'rgba(55,28,18,.85)' : '#5d2c1d'; g.lineWidth = 1.5;
  for (const r of stoff.haeuser.bereich(x0, z0, x0 + breit, z0 + breit)) { ring(g, r, x0, z0); g.fill(); g.stroke(); }
  if (safe) { ring(g, safe, x0, z0); g.fillStyle = 'rgba(102,187,106,.85)'; g.strokeStyle = '#1b5e20'; g.lineWidth = 3; g.fill(); g.stroke(); }
  if (stoff.grenze) grenzeZeichnen(g, stoff.grenze, x0, z0, breit);
  return c;
}

// Grenze der Spielfläche (0.39.0): rote Linie (Zaun, Wand, Hecke, Geländer), Quarantänesperren als rot-weiße Balken quer zur Straße mit Kreuz; px = Bildpunkte je Meter
// Bundeswehrposten (0.48.0): grünes Schild mit weißem „BW“
// 0.72.2 Demarkationslinie in Weltmetern (f = { x, z, d }): Feindgebiet leicht rot, Linie rot-weiß; m = Bildpunkte je Meter
export function frontZeichnen(g, f, m) {   // 0.74.0 Linie entlang der Straßen (gemeinsam/front.mjs linienPunkte); Feindgebiet rot getönt
  const L = linienPunkte(f, -3000, 3000, 6), C = frontPunkt(f, f.d + 3000, 3000), D = frontPunkt(f, f.d + 3000, -3000);
  g.save(); g.beginPath(); g.moveTo(L[0].x, L[0].z); for (const p of L) g.lineTo(p.x, p.z); g.lineTo(C.x, C.z); g.lineTo(D.x, D.z); g.closePath(); g.fillStyle = 'rgba(200,35,25,0.16)'; g.fill();
  g.beginPath(); g.moveTo(L[0].x, L[0].z); for (const p of L) g.lineTo(p.x, p.z); g.lineCap = 'butt'; g.lineJoin = 'round'; g.lineWidth = 4.5 / m; g.strokeStyle = '#fff'; g.stroke(); g.setLineDash([9 / m, 7 / m]); g.lineWidth = 3 / m; g.strokeStyle = '#e0261a'; g.stroke(); g.restore();
}
export function postenZeichen(g, x, y, r) { g.fillStyle = '#4f6b2a'; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.4, r / 6); g.beginPath(); g.roundRect(x - r * 1.25, y - r, r * 2.5, r * 2, r * 0.45); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.font = `800 ${Math.round(r * 1.25)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('BW', x, y + 0.5); }
export function grenzeZeichnen(g, grenze, x0, z0, breit, px = PXM, nurSperren = false) {
  const n = grenze.ring.length, innen = (x, z) => x >= x0 - 20 && x <= x0 + breit + 20 && z >= z0 - 20 && z <= z0 + breit + 20;
  if (!nurSperren) {
    g.lineCap = 'butt'; g.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      const a = grenze.ring[i], b = grenze.ring[(i + 1) % n]; if (!innen(a[0], a[1]) && !innen(b[0], b[1])) continue;
      const beton = grenze.kante[i] === 'beton'; g.strokeStyle = beton ? '#b3261e' : '#e8402f'; g.lineWidth = beton ? 5 : 2.6; g.beginPath(); g.moveTo((a[0] - x0) * px, (a[1] - z0) * px); g.lineTo((b[0] - x0) * px, (b[1] - z0) * px); g.stroke();
      if (beton) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.setLineDash([6, 6]); g.stroke(); g.setLineDash([]); }
    }
  }
  for (const s of grenze.sperren) {   // Sperrmarke: Raute mit Kreuz
    if (!innen(s.x, s.z)) continue; const cx = (s.x - x0) * px, cz = (s.z - z0) * px, r = s.art === 'strasse' ? 9 : 6.5;
    g.beginPath(); g.moveTo(cx, cz - r); g.lineTo(cx + r, cz); g.lineTo(cx, cz + r); g.lineTo(cx - r, cz); g.closePath(); g.fillStyle = '#c62828'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
    g.beginPath(); g.moveTo(cx - r * 0.45, cz - r * 0.45); g.lineTo(cx + r * 0.45, cz + r * 0.45); g.moveTo(cx + r * 0.45, cz - r * 0.45); g.lineTo(cx - r * 0.45, cz + r * 0.45); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke();
  }
}

// 0.94.0 Gregor: Koordinatengitter im Krieg (gemeinsam/gitter.mjs): Linien alle 100 m in Weltmetern (im gedrehten Kartenbild), Feldnummern „4712“ aufrecht in den Feldmitten
export function gitterLinien(g, R, mitte, weite, m) {
  g.save(); g.beginPath();
  const n = gitterZahl(R), k0 = x0 => Math.max(0, Math.ceil((x0 - R.xw) / GITTER_M)), k1 = (x1, a) => Math.min(n, Math.floor((x1 - a) / GITTER_M));
  for (let k = k0(mitte.x - weite); k <= k1(mitte.x + weite, R.xw); k++) { const x = R.xw + k * GITTER_M; g.moveTo(x, Math.max(R.zn, mitte.z - weite)); g.lineTo(x, Math.min(R.zs, mitte.z + weite)); }
  for (let k = Math.max(0, Math.ceil((mitte.z - weite - R.zn) / GITTER_M)); k <= k1(mitte.z + weite, R.zn); k++) { const z = R.zn + k * GITTER_M; g.moveTo(Math.max(R.xw, mitte.x - weite), z); g.lineTo(Math.min(R.xe, mitte.x + weite), z); }
  g.lineWidth = 3 / m; g.strokeStyle = 'rgba(0,0,0,.28)'; g.stroke(); g.lineWidth = 1.2 / m; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(); g.restore();   // dunkler Saum + heller Strich: auf Luftbild und Zeichnung lesbar
}
// Feldnummern der sichtbaren Felder (Mitte nach Bildschirm gedreht, Schrift bleibt aufrecht); nur wenn ein Feld mindestens 34 Bildpunkte breit ist
export function gitterNummern(g, R, l, halb, m, groesse) {
  if (GITTER_M * m < 34) return 0;
  const n = gitterZahl(R), w = halb * Math.SQRT2 / m; let zahl = 0;
  g.save(); g.font = `600 ${groesse}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(245,248,255,.9)'; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 2.5; g.lineJoin = 'round';
  for (let sp = Math.max(0, Math.floor((l.ich.x - w - R.xw) / GITTER_M)); sp <= Math.min(n - 1, Math.floor((l.ich.x + w - R.xw) / GITTER_M)); sp++)
    for (let ze = Math.max(0, Math.floor((l.ich.z - w - R.zn) / GITTER_M)); ze <= Math.min(n - 1, Math.floor((l.ich.z + w - R.zn) / GITTER_M)); ze++) {
      const [x, y] = kartenPunkt(R.xw + (sp + 0.5) * GITTER_M, R.zn + (ze + 0.5) * GITTER_M, l.ich, l.yaw, m);
      if (Math.abs(x) > halb - 14 || Math.abs(y) > halb - 10) continue;
      const t = pktVon(R.xw + (sp + 0.5) * GITTER_M, R.zn + (ze + 0.5) * GITTER_M, R).text; g.strokeText(t, halb + x, halb + y); g.fillText(t, halb + x, halb + y); zahl++;
    }
  g.restore(); return zahl;
}
// ganze Karte: Linien und Nummern der Spalten (oben) und Zeilen (links)
function gitterGanz(g, R, P, halb, m) {
  const n = gitterZahl(R); g.save(); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.3)'; g.beginPath();
  for (let k = 0; k <= n; k++) { const a = P({ x: R.xw + k * GITTER_M, z: R.zn }), b = P({ x: R.xw + k * GITTER_M, z: Math.min(R.zs, R.zn + n * GITTER_M) }); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); const c = P({ x: R.xw, z: R.zn + k * GITTER_M }), d = P({ x: Math.min(R.xe, R.xw + n * GITTER_M), z: R.zn + k * GITTER_M }); g.moveTo(c[0], c[1]); g.lineTo(d[0], d[1]); }
  g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.28)'; g.stroke(); g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.75)'; g.stroke(); g.font = '600 10px system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.lineJoin = 'round';
  for (let k = 0; k < n; k++) { const a = P({ x: R.xw + (k + 0.5) * GITTER_M, z: R.zn }), c = P({ x: R.xw, z: R.zn + (k + 0.5) * GITTER_M }); const t = String(k).padStart(2, '0'); g.lineWidth = 2.5; g.strokeStyle = 'rgba(0,0,0,.75)'; g.strokeText(t, a[0], a[1] + 7); g.strokeText(t, c[0] + 9, c[1]); g.fillText(t, a[0], a[1] + 7); g.fillText(t, c[0] + 9, c[1]); }
  if (GITTER_M * m >= 34) { g.fillStyle = 'rgba(245,248,255,.85)'; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2; for (let sp = 0; sp < n; sp++) for (let ze = 0; ze < n; ze++) { const o = { x: R.xw + (sp + 0.5) * GITTER_M, z: R.zn + (ze + 0.5) * GITTER_M }, p = P(o), t = pktVon(o.x, o.z, R).text; g.strokeText(t, p[0], p[1]); g.fillText(t, p[0], p[1]); } }
  g.restore(); void halb;
}

// 0.99.63 Lagekarte (server/lagebild.mjs): Feindfahrzeuge als rote Raute mit Kürzel, Infanterie als roter Kreis mit Anzahl; nicht mehr gesehen: blass, große Karte mit Alter
export const LAGE_KURZ = { t80: 'KPz', leopard: 'KPz', btr82: 'SPz', marder: 'SPz', lynx: 'SPz', boxer: 'SPz', puma: 'SPz', kamaz: 'Lkw', iveco: 'Lkw', unimog: 'Lkw', grad: 'Rak', smerch: 'Rak', iskander: 'Rak', haubitze: 'Art', pzh: 'Art', buk: 'Fla', panzir: 'Fla', skyranger: 'Fla', p15: 'Rad', bwpkw: 'Fz', bueffel: 'Brg' };
export const lageAlter = s => (s < 60 ? `${Math.max(1, Math.round(s))} s` : `${Math.round(s / 60)} min`);
export function lageZeichnen(g, lage, P, gr, gross) {   // P(x, z) → { x, y } in Bildpunkten oder null (außerhalb)
  if (!lage) return;
  const text = (t, x, y, groesse, farbe = '#fff') => { g.font = `700 ${groesse}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = '#000c'; g.strokeText(t, x, y); g.fillStyle = farbe; g.fillText(t, x, y); };
  for (const [x, z, n, alter, live] of lage.gr) {
    const p = P(x / 100, z / 100); if (!p) continue; const r = (n > 9 ? 7 : 6) * gr;
    g.globalAlpha = live ? 1 : 0.55; g.beginPath(); g.arc(p.x, p.y, r, 0, 2 * Math.PI); g.fillStyle = '#e53935'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
    text(String(n), p.x, p.y + 0.5, 8 * gr); if (gross && !live) text(lageAlter(alter + lage.seit()), p.x, p.y + r + 8, 10, '#ffc4bd');
  }
  for (const [x, z, art, alter, live] of lage.fz) {
    const p = P(x / 100, z / 100); if (!p) continue; const r = 8 * gr;
    g.globalAlpha = live ? 1 : 0.55; g.beginPath(); g.moveTo(p.x, p.y - r); g.lineTo(p.x + r, p.y); g.lineTo(p.x, p.y + r); g.lineTo(p.x - r, p.y); g.closePath(); g.fillStyle = '#d32f2f'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.stroke();
    text(LAGE_KURZ[art] ?? 'Fz', p.x, p.y + 0.5, 6.5 * gr); if (gross && !live) text(lageAlter(alter + lage.seit()), p.x, p.y + r + 8, 10, '#ffc4bd');
  }
  g.globalAlpha = 1;
}

export class Minikarte {
  // daten: Weltdaten (meta, strassen, boden, grund, innen); basis: Ordner der Weltdaten; einst: { kartenbild, kartenDeck, kartenZoom }; beiZoom(stufe): merken
  constructor({ daten, basis, einst, beiZoom = () => {} }) {
    this.daten = daten; this.basis = basis; this.gross = false; this.beiZoom = beiZoom; this.stufe = zoomStufe(einst.kartenZoom); this.radSumme = 0; this.t = 1; this.stand = ''; this.gezeichnet = 0; this.ganz = false; this.ganzBild = null; this.ganzFertig = 0;
    this.kacheln = kachelListe(daten.meta); this.stoff = kartenStoff(daten); this.bilder = new Map();   // Kachel-Nr → Grundbild
    this.orte = markanteOrte(daten).map(o => ({ art: o.art, x: o.x, z: o.z })); this.namen = namensPunkte(daten.strassen?.strassen);
    this.el = Object.assign(document.createElement('div'), { id: 'minikarte', title: 'Karte (M)' });
    this.el.setAttribute('role', 'button'); this.el.setAttribute('aria-label', 'Karte vergrößern oder verkleinern');
    this.cv = document.createElement('canvas'); this.el.append(this.cv); document.body.append(this.el);
    this.pkt = Object.assign(document.createElement('span'), { id: 'pkt', hidden: true }); this.el.append(this.pkt);   // 0.94.0 eigene Position als Gitterpunkt (Krieg)
    // pointerup statt click: ein Tipp wirkt auch, während der andere Daumen den Stick hält. Zwei Finger auf der Karte zoomen (und vergrößern sie dann nicht).
    let finger = null, weit = 0; const auf = new Map(), abstand = () => { const [a, b] = [...auf.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    this.el.addEventListener('pointerdown', e => {
      e.preventDefault(); if (e.button !== 0) return;
      auf.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { this.el.setPointerCapture(e.pointerId); } catch { /* egal */ }
      if (auf.size === 1) finger = e.pointerId; else { finger = null; weit = abstand(); }
    });
    this.el.addEventListener('pointermove', e => {
      if (!auf.has(e.pointerId)) return;
      auf.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (auf.size !== 2 || !weit) return;
      const d = abstand(); if (d > weit * KNEIFEN) { this.zoomen(-1); weit = d; } else if (d < weit / KNEIFEN) { this.zoomen(1); weit = d; }
    });
    const los = e => { auf.delete(e.pointerId); if (auf.size < 2) weit = 0; };
    this.el.addEventListener('pointerup', e => { const tipp = e.pointerId === finger; los(e); if (tipp) { finger = null; const r = this.el.getBoundingClientRect(); if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) this.umschalten(); } });
    this.el.addEventListener('pointercancel', e => { los(e); finger = null; });
    this.el.addEventListener('lostpointercapture', los);
    this.el.addEventListener('contextmenu', e => e.preventDefault());
    // Mausrad über der Karte zoomt (sonst Waffenwechsel); mit Strg bleibt es der Kamera-Zoom
    this.el.addEventListener('wheel', e => {
      if (e.ctrlKey) return;
      e.preventDefault(); e.stopPropagation();
      this.radSumme += e.deltaY; if (Math.abs(this.radSumme) >= RAD_SCHRITT) { this.zoomen(Math.sign(this.radSumme)); this.radSumme = 0; }
    }, { passive: false });
    this.knoepfe = [[-1, '+', 'Karte näher', 'plus'], [1, '−', 'Karte weiter', 'minus']].map(([schritt, zeichen, name, art]) => {
      const k = Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1, className: 'kartenzoom ' + art, textContent: zeichen, title: `${name} (Taste ${zeichen})` });
      k.setAttribute('aria-label', name);
      let pid = null;   // eigene Zeiger-Behandlung: der Knopf vergrößert die Karte nicht
      k.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.button === 0) pid = e.pointerId; });
      k.addEventListener('pointerup', e => { e.stopPropagation(); if (e.pointerId === pid) { pid = null; this.zoomen(schritt); } });
      k.addEventListener('pointercancel', () => { pid = null; });
      this.el.append(k); return { k, schritt };
    });
    const gk = Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1, className: 'kartenzoom ganz', textContent: 'Ganze Karte', title: 'Übersicht über die ganze Karte' });   // 0.39.0: nur in der großen Karte
    gk.setAttribute('aria-label', 'Übersicht über die ganze Karte'); let gpid = null;
    gk.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.button === 0) gpid = e.pointerId; });
    gk.addEventListener('pointerup', e => { e.stopPropagation(); if (e.pointerId === gpid) { gpid = null; this.uebersicht(!this.ganz); } });
    gk.addEventListener('pointercancel', () => { gpid = null; }); this.el.append(gk); this.ganzKnopf = gk;
    // Paket 3 (Gregor 7.12.): Tablet quer – Textzeile „Karte groß · + · −“ unter der Eckkarte (nur per CSS sichtbar: body.touch, quer, nicht Handy), dafür keine Knöpfe in der Karte
    this.zeile = Object.assign(document.createElement('div'), { id: 'kartenzeile' });
    for (const [a, t, name] of [['gross', 'Karte groß', 'Karte vergrößern'], ['plus', '+', 'Karte näher'], ['minus', '−', 'Karte weiter']]) {
      if (this.zeile.childElementCount) this.zeile.append(Object.assign(document.createElement('span'), { textContent: '·' }));
      const k = Object.assign(document.createElement('button'), { type: 'button', tabIndex: -1, textContent: t }); k.dataset.a = a; k.setAttribute('aria-label', name);
      let pid = null;
      k.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.button === 0) pid = e.pointerId; });
      k.addEventListener('pointerup', e => { e.stopPropagation(); if (e.pointerId !== pid) return; pid = null; if (a === 'gross') this.umschalten(true); else this.zoomen(a === 'plus' ? -1 : 1); });
      k.addEventListener('pointercancel', () => { pid = null; }); this.zeile.append(k);
    }
    document.body.append(this.zeile);
    // 0.99.152 Gregor 11.12.: Tastenhinweis unter der Eckkarte („M Karte groß · + − Zoom“), zeigt die eigene Belegung (client/tastenbelegung.mjs); auf Touch-Geräten und bei großer Karte per CSS aus
    this.tasten = Object.assign(document.createElement('div'), { id: 'kartentasten' }); this.tastenText = ''; document.body.append(this.tasten); this.tastenZeigen();
    // bei gefangenem Mauszeiger kann man die Knöpfe nicht treffen: ausblenden
    document.addEventListener('pointerlockchange', () => document.body.classList.toggle('mausgefangen', !!document.pointerLockElement));
    this.knoepfeStand();
    this.einstellen(einst);
  }
  // Tastenhinweis aus der aktuellen Belegung aufbauen (nur bei Änderung neu)
  tastenZeigen() {
    const m = tasteName('karte'); if (m === this.tastenText) return; this.tastenText = m;
    const kbd = t => Object.assign(document.createElement('kbd'), { textContent: t }), txt = t => Object.assign(document.createElement('span'), { textContent: t });
    this.tasten.replaceChildren(kbd(m), txt('Karte groß'), kbd('+'), kbd('−'), txt('Zoom'));
  }
  // schritt −1 = näher, +1 = weiter
  zoomen(schritt) {
    if (this.ganz) { if (schritt < 0) this.uebersicht(false); else this.grossZeit(); return; }   // in der Übersicht: „näher“ kehrt zurück
    if (this.gross && schritt > 0 && this.stufe === ZOOM.length - 1) { this.uebersicht(true); return; }   // über die weiteste Stufe hinaus: ganze Karte
    const neu = zoomStufe(this.stufe + schritt);
    if (this.gross) this.grossZeit();
    if (neu === this.stufe) return;
    this.stufe = neu; this.stand = ''; this.t = 1; this.knoepfeStand(); this.beiZoom(neu);
  }
  knoepfeStand() { for (const { k, schritt } of this.knoepfe) k.disabled = this.ganz ? schritt > 0 : this.gross && schritt > 0 ? false : zoomStufe(this.stufe + schritt) === this.stufe; if (this.ganzKnopf) this.ganzKnopf.classList.toggle('an', this.ganz); }
  // Übersicht (0.39.0): die ganze Karte auf einmal, Norden oben, mit Sperren, Safehouse und eigener Lage; nur in der großen Karte
  uebersicht(an = !this.ganz) {
    if (an && !this.gross) this.umschalten(true);
    if (an === this.ganz) return; this.ganz = an; this.stand = ''; this.t = 1; this.knoepfeStand(); this.grossZeit();
    if (!an && this.ganzBild) { this.ganzBild.width = this.ganzBild.height = 0; this.ganzBild = null; this.ganzFertig = 0; }
  }
  // Touch: die große Karte schließt von selbst (jedes Zoomen beginnt die Zeit neu)
  grossZeit() { clearTimeout(this.grossT); if (this.gross && document.body.classList.contains('touch')) this.grossT = setTimeout(() => this.umschalten(false), GROSS_TOUCH_MS); }
  einstellen({ kartenbild = 'luft', kartenDeck = 0.6 } = {}) {
    this.el.style.setProperty('--kartendeck', String(kartenDeck));
    const modus = kartenbild === 'karte' ? 'karte' : 'luft';
    if (modus === this.modus) return;
    this.modus = modus; this.bilderWeg(); this.stand = '';
  }
  bilderWeg() { for (const c of this.bilder.values()) c.width = c.height = 0; this.bilder.clear(); }
  // Luftbild (klein) der Kachel; solange es lädt: null (dann die gezeichnete Karte)
  luftBild(t) {
    return luftLaden(this.basis, t, () => { const c = this.bilder.get(t.k); if (c) { c.width = c.height = 0; this.bilder.delete(t.k); } this.stand = ''; });
  }
  // Grundbilder der Kacheln im Umkreis r um (x, z): [[Bild, Kachel]]; lange nicht gezeigte werden freigegeben
  grundbilder(x, z, r) {
    const aus = [];
    for (const t of this.kacheln) {
      if (abstandKachel(t, x, z) > r) continue;
      let c = this.bilder.get(t.k);
      if (!c) c = grundbild(this.daten, this.stoff, t, this.modus === 'luft' ? this.luftBild(t) : null); else this.bilder.delete(t.k);
      this.bilder.set(t.k, c); aus.push([c, t]);   // zuletzt gezeigte hinten
    }
    for (const [k, c] of this.bilder) { if (this.bilder.size <= Math.max(BILDER_MAX, aus.length)) break; c.width = c.height = 0; this.bilder.delete(k); LUFT.delete(k); }
    return aus;
  }
  umschalten(gross = !this.gross) {
    if (gross === this.gross) return; this.gross = gross; this.el.classList.toggle('gross', gross); this.zeile?.classList.toggle('weg', gross); this.stand = ''; this.t = 1; if (!gross && this.ganz) this.uebersicht(false); this.knoepfeStand();
    this.grossZeit();
  }

  // l: { ich: { x, z }, yaw, fahrt: bool, buendel: [{ x, z }] (eigene), safe: { x, z } | null, spieler: [{ x, z, name, unten, bot }], aufgaben: [{ x, z, sym }], fahrzeuge: () => [{ x, z, w, l, b }] }
  aktualisieren(dt, l) {
    this.t += dt; this.tastenZeigen();
    if (this.t < MIN_ABSTAND_S) return;
    const stand = `${l.ich.x.toFixed(1)} ${l.ich.z.toFixed(1)} ${l.yaw.toFixed(2)} ${l.fahrt} ${this.ganz} ${this.ganzFertig} ${l.front?.d} ${l.aufgaben?.length} ${l.lage?.v}`;
    if (stand === this.stand && this.t < RUHE_S && !l.unten?.length) return;   // steht alles still: nur zweimal je Sekunde (Mitspieler); liegt ein Kamerad, pulsiert sein Zeichen
    this.stand = stand; this.t = 0; this.zeichnen(l);
    const pk = l.gitter ? 'Pkt ' + pktVon(l.ich.x, l.ich.z, rahmen(this.daten.meta)).text : ''; if (pk !== this.pktText) { this.pktText = pk; this.pkt.textContent = pk; this.pkt.hidden = !pk; }
  }
  // Übersichtsbild der ganzen Karte aufbauen: je Bild einige Kacheln (1 Bildpunkt je Meter), danach nur noch kopieren
  ganzAufbauen() {
    const R = rahmen(this.daten.meta);
    if (!this.ganzBild) { this.ganzBild = document.createElement('canvas'); this.ganzBild.width = this.ganzBild.height = Math.round(R.g); this.ganzFertig = 0; this.ganzGemacht = new Set(); const g = this.ganzBild.getContext('2d'); g.fillStyle = '#26331f'; g.fillRect(0, 0, R.g, R.g); }
    const g = this.ganzBild.getContext('2d'); let n = 0;
    for (const t of this.kacheln) {
      if (this.ganzGemacht.has(t.k)) continue;
      const luft = this.modus === 'luft' ? this.luftBild(t) : null; if (this.modus === 'luft' && !luft) continue;   // Luftbild lädt noch
      const c = grundbild(this.daten, this.stoff, t, luft); g.drawImage(c, t.x0 - SAUM - R.xw, t.z0 - SAUM - R.zn, t.ka + 2 * SAUM, t.ka + 2 * SAUM); c.width = c.height = 0;
      this.ganzGemacht.add(t.k); this.ganzFertig = this.ganzGemacht.size; if (++n >= 3) break;
    }
  }
  zeichnenGanz(l) {
    const seite = this.el.clientWidth; if (!seite) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), px = Math.round(seite * dpr); if (this.cv.width !== px || this.cv.height !== px) this.cv.width = this.cv.height = px;   // 9.12. Tablet: neue Zeichenfläche ist 300 × 150 – bei 150 px × 2 stimmte nur die Breite, die Karte war hochgezogen
    const R = rahmen(this.daten.meta), g = this.cv.getContext('2d'), halb = seite / 2, m = halb / (R.g / 2 * 1.04), gr = 1.3;
    this.ganzAufbauen(); this.gezeichnet++; this.sicht = R.g / 2 * 1.04; this.massstab = m; this.yaw = 0;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#1b2515'; g.fillRect(0, 0, seite, seite);
    const P = o => [halb + (o.x - R.cx) * m, halb + (o.z - R.cz) * m];
    if (this.ganzBild) g.drawImage(this.ganzBild, halb - R.g / 2 * m, halb - R.g / 2 * m, R.g * m, R.g * m);
    const kreis = (p, r, farbe, rahmenFarbe = '#000') => { g.beginPath(); g.arc(p[0], p[1], r, 0, 2 * Math.PI); g.fillStyle = farbe; g.fill(); g.lineWidth = 1.5; g.strokeStyle = rahmenFarbe; g.stroke(); };
    const text = (t, x, y, groesse, farbe = '#fff') => { g.font = `700 ${groesse}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = '#000c'; g.strokeText(t, x, y); g.fillStyle = farbe; g.fillText(t, x, y); };
    if (this.stoff.grenze) { g.save(); g.translate(halb, halb); g.scale(m, m); g.translate(-R.cx, -R.cz); const gg = this.stoff.grenze; g.lineJoin = 'round'; g.lineCap = 'butt';   // Grenze und Sperren in Weltmetern (Linien mindestens 2 Bildpunkte dick)
      for (let i = 0; i < gg.ring.length; i++) { const a = gg.ring[i], b = gg.ring[(i + 1) % gg.ring.length], beton = gg.kante[i] === 'beton'; g.strokeStyle = beton ? '#b3261e' : '#e8402f'; g.lineWidth = (beton ? 5 : 2.6) / m; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      g.restore(); for (const s of gg.sperren) { const [x, y] = P(s), r = (s.art === 'strasse' ? 6.5 : 4.5) * gr; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fillStyle = '#c62828'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#fff'; g.stroke(); g.beginPath(); g.moveTo(x - r * 0.45, y - r * 0.45); g.lineTo(x + r * 0.45, y + r * 0.45); g.moveTo(x + r * 0.45, y - r * 0.45); g.lineTo(x - r * 0.45, y + r * 0.45); g.lineWidth = 1.6; g.strokeStyle = '#fff'; g.stroke(); } }
    if (l.front) { g.save(); g.beginPath(); g.rect(halb - R.g / 2 * m, halb - R.g / 2 * m, R.g * m, R.g * m); g.clip(); g.translate(halb, halb); g.scale(m, m); g.translate(-R.cx, -R.cz); frontZeichnen(g, l.front, m); g.restore();
      const p = P(frontPunkt(l.front, linieAn(l.front, -150), -150)); g.save(); g.translate(p[0], p[1]); g.rotate(Math.PI / 4); text('Demarkationslinie', 0, -10, 12, '#ffd0c8'); text('Feind', 0, -30, 13, '#ff8a75'); g.restore(); }
    if (l.gitter) gitterGanz(g, R, P, halb, m);
    for (const o of this.orte) { if ((o.art === 'kirche' || o.art === 'hangar') && l.safe) continue; const p = P(o); plakette(g, o.art, p[0], p[1], 6.2); }
    for (const a of l.aufgaben ?? []) if (a.linie) abschnittLinie(g, a.linie.map(([x, z]) => P({ x, z })), 1);   // 0.99.152 Paket F: Abschnitt halten
    for (const a of l.aufgaben ?? []) { const p = P(a), r = 6; if (a.r) { g.beginPath(); g.arc(p[0], p[1], Math.max(8, a.r * m), 0, 2 * Math.PI); g.lineWidth = 2; g.strokeStyle = '#ffd34d'; g.stroke(); } g.beginPath(); g.moveTo(p[0], p[1] - r); g.lineTo(p[0] + r, p[1]); g.lineTo(p[0], p[1] + r); g.lineTo(p[0] - r, p[1]); g.closePath(); g.fillStyle = '#ffd34d'; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#000'; g.stroke(); }
    for (const o of this.stoff.grenze?.posten ?? []) { const p = P(o); postenZeichen(g, p[0], p[1], 9); text('Bundeswehr', Math.max(40, Math.min(seite - 40, p[0])), p[1] + (p[1] > seite - 40 ? -17 : 18), 12, '#e4f5c0'); }
    if (l.evak) { const p = P(l.evak.treff); kreis(p, 7, '#3ee07a', '#06210f'); text('Treffpunkt', p[0], p[1] + 15, 11, '#b9ffc6'); }
    for (const b of l.buendel ?? []) { const p = P(b); g.fillStyle = '#ff9d2e'; g.fillRect(p[0] - 4, p[1] - 3, 8, 7); }
    lageZeichnen(g, l.lage, (x, z) => { const p = P({ x, z }); return { x: p[0], y: p[1] }; }, 1, true);   // 0.99.63 Lagekarte
    for (const s of l.spieler ?? []) kreis(P(s), 4, s.unten ? '#ff4d3d' : s.bot ? '#b9c6ff' : '#4d7dff', '#fff');
    { const puls = untenPuls(); for (const s of l.unten ?? []) { const p = P(s); untenZeichen(g, p[0], p[1], 6, s.bot, puls); if (s.name) text(s.name, p[0], p[1] + 15, 11, s.bot ? UNTEN_FARBE.botText : UNTEN_FARBE.menschText); } }   // 14.12. Kameraden am Boden
    if (l.safe) { const p = P(l.safe), r = 8; g.beginPath(); g.moveTo(p[0], p[1] - r); g.lineTo(p[0] + r, p[1] - r * 0.1); g.lineTo(p[0] + r * 0.7, p[1] - r * 0.1); g.lineTo(p[0] + r * 0.7, p[1] + r * 0.8); g.lineTo(p[0] - r * 0.7, p[1] + r * 0.8); g.lineTo(p[0] - r * 0.7, p[1] - r * 0.1); g.lineTo(p[0] - r, p[1] - r * 0.1); g.closePath(); g.fillStyle = '#4fe06a'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#0b3d17'; g.stroke(); text('Safehouse', p[0], p[1] + 17, 12, '#b9ffc6'); }
    { const p = P(l.ich), r = 9; g.save(); g.translate(p[0], p[1]); g.rotate(-l.yaw); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.75, r * 0.75); g.lineTo(0, r * 0.35); g.lineTo(-r * 0.75, r * 0.75); g.closePath(); g.fillStyle = '#ffe14d'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#000'; g.stroke(); g.restore(); text('Du', p[0], p[1] + 20, 11, '#fff3a0'); }
    for (const w of this.stoff.wasser) { if (!w.flaeche || w.flaeche.length < 40) continue; let sx = 0, sz = 0, k = 0, ok = false; for (let i = 0; i + 1 < w.flaeche.length; i += 2) { sx += w.flaeche[i]; sz += w.flaeche[i + 1]; k++; } sx /= k; sz /= k; if (sx > R.xw && sx < R.xe && sz > R.zn && sz < R.zs && k > 100) { ok = true; const p = P({ x: sx, z: sz }); text('Isar', p[0], p[1], 14, '#cfeaff'); } void ok; }
    text('N', halb, 12, 13, '#ff8a75');
    // Zeichenerklärung
    g.font = '600 11px system-ui, sans-serif'; g.textAlign = 'left'; const ly = seite - 14; g.fillStyle = '#000b'; g.fillRect(6, ly - 12, 238, 24); g.beginPath(); g.moveTo(16, ly - 7); g.lineTo(23, ly); g.lineTo(16, ly + 7); g.lineTo(9, ly); g.closePath(); g.fillStyle = '#c62828'; g.fill(); g.lineWidth = 1.4; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.fillText('Quarantänesperre', 29, ly + 0.5); g.fillStyle = '#e8402f'; g.fillRect(133, ly - 1.3, 22, 2.6); g.fillStyle = '#fff'; g.fillText('Grenze der Karte', 160, ly + 0.5);
    this.zuletzt = { ganz: true, sperren: this.stoff.grenze?.sperren.length ?? 0, kacheln: this.ganzFertig, safe: !!l.safe };
  }
  zeichnen(l) {
    if (this.ganz && this.gross) return this.zeichnenGanz(l);
    const seite = this.el.clientWidth; if (!seite) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), px = Math.round(seite * dpr);
    if (this.cv.width !== px || this.cv.height !== px) this.cv.width = this.cv.height = px;   // 9.12. Tablet: neue Zeichenfläche ist 300 × 150 – bei 150 px × 2 stimmte nur die Breite, die Karte war hochgezogen
    const g = this.cv.getContext('2d'), halb = seite / 2, sicht = sichtweite(this.gross, l.fahrt, this.stufe), m = halb / sicht;
    const bilder = this.grundbilder(l.ich.x, l.ich.z, sicht * Math.SQRT2);
    this.sicht = sicht; this.massstab = m; this.yaw = l.yaw; this.gezeichnet++;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#26331f'; g.fillRect(0, 0, seite, seite);
    // Welt: um die eigene Position, gedreht mit dem Blick
    g.save(); g.translate(halb, halb); g.rotate(l.yaw); g.scale(m, m); g.translate(-l.ich.x, -l.ich.z);
    for (const [c, t] of bilder) g.drawImage(c, t.x0 - SAUM, t.z0 - SAUM, t.ka + 2 * SAUM, t.ka + 2 * SAUM);
    if (l.front) frontZeichnen(g, l.front, m);
    const RK = l.gitter ? rahmen(this.daten.meta) : null; if (RK) gitterLinien(g, RK, l.ich, sicht * 1.5, m);
    let fz = 0; const mind = 1 / m;   // 1 Bildpunkt in Metern
    for (const f of l.fahrzeuge?.() ?? []) {
      if (Math.abs(f.x - l.ich.x) > sicht * 1.5 || Math.abs(f.z - l.ich.z) > sicht * 1.5) continue;
      const lang = Math.max(f.l, 7 * mind), breit = Math.max(f.b, 4 * mind); fz++;
      g.save(); g.translate(f.x, f.z); g.rotate(-f.w); g.fillStyle = f.farbe ?? '#4fc3f7'; g.strokeStyle = '#08242f'; g.lineWidth = mind; g.fillRect(-breit / 2, -lang / 2, breit, lang); g.strokeRect(-breit / 2, -lang / 2, breit, lang);
      if (f.panzer) { g.beginPath(); g.arc(0, 0, breit * 0.32, 0, 2 * Math.PI); g.fillStyle = '#08242f'; g.fill(); }   // 0.92.0 Turm-Punkt: Militärfahrzeug
      g.restore();
    }
    g.restore();
    const gr = this.gross ? 1.5 : 1, rand = halb - 9 * gr;
    const ort = o => { const [x, y] = kartenPunkt(o.x, o.z, l.ich, l.yaw, m); const r = amRand(x, y, rand); return { x: halb + r.x, y: halb + r.y, rand: r.rand }; };
    const kreis = (p, r, farbe, rahmen = '#000') => { g.beginPath(); g.arc(p.x, p.y, r, 0, 2 * Math.PI); g.fillStyle = farbe; g.fill(); g.lineWidth = 1.5; g.strokeStyle = rahmen; g.stroke(); };
    const text = (t, x, y, groesse, farbe = '#fff') => { g.font = `700 ${groesse}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = '#000c'; g.strokeText(t, x, y); g.fillStyle = farbe; g.fillText(t, x, y); };
    // markante Gebäude (nur im Bild, die Kirche markiert schon das Safehouse) und – große Karte – Straßennamen
    const belegt = [{ x: 0, y: 0, r: 14 * gr }], orte = [];
    for (const o of this.orte) {
      if ((o.art === 'kirche' || o.art === 'hangar') && l.safe) continue;
      const [x, y] = kartenPunkt(o.x, o.z, l.ich, l.yaw, m); if (Math.abs(x) > halb - 8 || Math.abs(y) > halb - 8) continue;
      orte.push({ o, x, y }); belegt.push({ x, y, r: 9 * gr });
    }
    if (l.safe) { const [x, y] = kartenPunkt(l.safe.x, l.safe.z, l.ich, l.yaw, m); belegt.push({ x, y: y + 9, r: 20 }); }
    // Bundeswehrposten: im Ausschnitt an ihrer Stelle, der nächste auch als Wegweiser am Kartenrand (immer aufrecht)
    const bw = [...(this.stoff.grenze?.posten ?? [])].sort((a, b) => Math.hypot(a.x - l.ich.x, a.z - l.ich.z) - Math.hypot(b.x - l.ich.x, b.z - l.ich.z)).map(ort).filter((p, i) => !p.rand || i === 0);
    for (const p of bw) belegt.push({ x: p.x - halb, y: p.y - halb, r: 12 * gr });
    let namen = [];
    if (this.gross) {
      const groesse = seite < 300 ? 10 : 12;
      g.font = `700 ${groesse}px system-ui, sans-serif`;
      namen = namenSetzen(this.namen, l.ich, l.yaw, m, halb, t => g.measureText(t).width + 4, belegt);
      for (const n of namen) { g.save(); g.translate(halb + n.x, halb + n.y); g.rotate(n.w); text(n.n, 0, 0, groesse); g.restore(); }
    }
    if (RK) gitterNummern(g, RK, l, halb, m, this.gross ? 11 : 9);
    for (const { o, x, y } of orte) plakette(g, o.art, halb + x, halb + y, (this.gross ? 9 : 6.5));
    for (const p of bw) postenZeichen(g, p.x, p.y, 6 * gr);
    if (this.gross) { const felder = [];
      for (const { o, x, y } of orte) {   // Namen der Gebäude, wo Platz ist: unter oder über dem Zeichen, ohne andere Beschriftung zu verdecken
        const t = o.name ?? ortAufKarte(o.art, ORT_ARTEN[o.art].karte); g.font = '600 11px system-ui, sans-serif';
        const w = g.measureText(t).width / 2 + 2;
        const ky = [y + 17, y - 17].find(ky => Math.abs(x) + w < halb - 1 && Math.abs(ky) < halb - 7 && !felder.some(f => Math.abs(f.x - x) < f.w + w && Math.abs(f.y - ky) < 13)
          && !belegt.some(b => Math.abs(b.y - ky) < b.r + 5 && Math.abs(b.x - x) < b.r + w && Math.hypot(b.x - x, b.y - y) > 1));
        if (ky === undefined) continue;
        felder.push({ x, y: ky, w }); text(t, halb + x, halb + ky, 11, '#ffe9a8');
      }
    }
    const amRandWeg = p => l.gitter && p.rand;   // 0.99.196 im Gefecht: Aufträge außerhalb nur als gelber Pfeil (Safehouse bleibt am Rand, Gregor)
    if (l.safe) {   // Safehouse: grünes Haus
      const p = ort(l.safe), r = 6.5 * gr; g.beginPath(); g.moveTo(p.x, p.y - r); g.lineTo(p.x + r, p.y - r * 0.1); g.lineTo(p.x + r * 0.7, p.y - r * 0.1); g.lineTo(p.x + r * 0.7, p.y + r * 0.8); g.lineTo(p.x - r * 0.7, p.y + r * 0.8); g.lineTo(p.x - r * 0.7, p.y - r * 0.1); g.lineTo(p.x - r, p.y - r * 0.1); g.closePath();
      g.fillStyle = '#4fe06a'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#0b3d17'; g.stroke();
      if (this.gross) text('Safehouse', p.x, p.y + 17, 13, '#b9ffc6');
    }
    if (l.safe2) {   // Paket 4: zweites Safehouse (Lager am Kaufland), etwas kleiner
      const p = ort(l.safe2), r = 5.5 * gr; g.beginPath(); g.moveTo(p.x, p.y - r); g.lineTo(p.x + r, p.y - r * 0.1); g.lineTo(p.x + r * 0.7, p.y - r * 0.1); g.lineTo(p.x + r * 0.7, p.y + r * 0.8); g.lineTo(p.x - r * 0.7, p.y + r * 0.8); g.lineTo(p.x - r * 0.7, p.y - r * 0.1); g.lineTo(p.x - r, p.y - r * 0.1); g.closePath();
      g.fillStyle = '#4fe06a'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#0b3d17'; g.stroke();
      if (this.gross) text('Safehouse 2', p.x, p.y + 15, 12, '#b9ffc6');
    }
    for (const a of l.aufgaben ?? []) if (a.linie) abschnittLinie(g, a.linie.map(([x, z]) => { const [px, py] = kartenPunkt(x, z, l.ich, l.yaw, m); return [halb + px, halb + py]; }), gr);   // 0.99.152 Abschnitt (die Leinwand schneidet ab)
    const naechste = l.gitter ? (l.aufgaben ?? []).reduce((b, a) => a.such ? b : !b || Math.hypot(a.x - l.ich.x, a.z - l.ich.z) < Math.hypot(b.x - l.ich.x, b.z - l.ich.z) ? a : b, null) : null;
    for (const a of l.aufgaben ?? []) {   // Aufgaben mit Ort: gelbe Raute mit Zeichen
      const p = ort(a), r = 8 * gr; if (amRandWeg(p)) continue; /* im Gefecht: außerhalb nur der Pfeil zum nächsten Auftrag */ if (a.r && !p.rand) { g.beginPath(); g.arc(p.x, p.y, a.r * m, 0, 2 * Math.PI); g.lineWidth = 2; g.strokeStyle = '#ffd34d'; g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]); }   // 0.94.0 Haltebereich
      g.beginPath(); g.moveTo(p.x, p.y - r); g.lineTo(p.x + r, p.y); g.lineTo(p.x, p.y + r); g.lineTo(p.x - r, p.y); g.closePath(); g.fillStyle = '#ffd34d'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#000'; g.stroke();
      if (a.sym) text(a.sym, p.x, p.y + 0.5, 9 * gr);
    }
    if (naechste) {   // 0.99.196 Gregor: gelber Pfeil am Kartenrand zum nächsten offenen Auftrag (nur im Gefecht, nur wenn er außerhalb liegt), mit Entfernung
      const [x, y] = kartenPunkt(naechste.x, naechste.z, l.ich, l.yaw, m), p = amRand(x, y, halb - 11 * gr);
      if (p.rand) {
        const w = Math.atan2(y, x), r = 10 * gr, d = Math.hypot(naechste.x - l.ich.x, naechste.z - l.ich.z);
        g.save(); g.translate(halb + p.x, halb + p.y); g.rotate(w); g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.7, r * 0.75); g.lineTo(-r * 0.25, 0); g.lineTo(-r * 0.7, -r * 0.75); g.closePath();
        g.fillStyle = '#ffd34d'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#000'; g.stroke(); g.restore();
        const t = d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d / 10) * 10 + ' m', k = 21 * gr;
        text(t, halb + p.x - Math.cos(w) * k, halb + p.y - Math.sin(w) * k, 10 * gr, '#ffe9a8');
        this.zielPfeil = [halb + p.x, halb + p.y, Math.round(d)];
      } else this.zielPfeil = null;
    } else this.zielPfeil = null;
    if (l.evak) {   // P3: Treffpunkt der Evakuierung (grüner Ring mit Bus), der Bus selbst
      const p = ort(l.evak.treff), r = 9 * gr; g.beginPath(); g.arc(p.x, p.y, r, 0, 2 * Math.PI); g.fillStyle = '#3ee07a'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#06210f'; g.stroke(); text('🚌', p.x, p.y + 0.5, 10 * gr);
      if (l.evak.bus) { const b = ort(l.evak.bus); if (!b.rand && Math.hypot(b.x - p.x, b.y - p.y) > r) kreis(b, 5 * gr, '#ffb11f'); }
      if (this.gross) text('Treffpunkt', p.x, p.y + 20, 13, '#b9ffc6');
    }
    for (const b of l.buendel ?? []) {   // eigene Ausrüstungsbündel (0.26.0): orangefarbener Sack
      const p = ort(b), r = 5.5 * gr; g.beginPath(); g.rect(p.x - r, p.y - r * 0.6, 2 * r, r * 1.5); g.fillStyle = '#ff9d2e'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#000'; g.stroke();
      g.beginPath(); g.arc(p.x, p.y - r * 0.6, r * 0.5, Math.PI, 0); g.lineWidth = 2; g.strokeStyle = '#ff9d2e'; g.stroke();
      if (this.gross) text('Deine Ausrüstung', p.x, p.y + 18, 13, '#ffd9a8');
    }
    lageZeichnen(g, l.lage, (x, z) => { const p = ort({ x, z }); return p.rand ? null : p; }, gr, this.gross);   // 0.99.63 Lagekarte (Feindfahrzeuge, Sichtungen)
    for (const s of l.spieler ?? []) {   // Mitspieler und Bots
      const p = ort(s); kreis(p, (p.rand ? 3.5 : 4.5) * gr, s.unten ? '#ff4d3d' : s.bot ? '#b9c6ff' : '#4d7dff', '#fff');
      if (this.gross && s.name) text(s.name, p.x, p.y - 14, 13);
    }
    // 14.12. Kameraden am Boden: im Ausschnitt Kreuz mit Ring und Name, außerhalb ein Pfeil am Rand mit Name und Entfernung (wie der gelbe Auftragspfeil)
    const puls = untenPuls(); this.untenRand = [];
    for (const s of l.unten ?? []) {
      const [x, y] = kartenPunkt(s.x, s.z, l.ich, l.yaw, m), p = amRand(x, y, halb - 11 * gr), farbe = s.bot ? UNTEN_FARBE.bot : UNTEN_FARBE.mensch, schrift = s.bot ? UNTEN_FARBE.botText : UNTEN_FARBE.menschText;
      if (!p.rand) { untenZeichen(g, halb + p.x, halb + p.y, 5.5 * gr, s.bot, puls); if (s.name) text(s.name, halb + p.x, halb + p.y + 15 * gr, 10 * gr, schrift); continue; }
      const w = Math.atan2(y, x), r = 10 * gr, k = 22 * gr, d = Math.hypot(s.x - l.ich.x, s.z - l.ich.z);
      g.save(); g.translate(halb + p.x, halb + p.y); g.rotate(w); g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.7, r * 0.75); g.lineTo(-r * 0.25, 0); g.lineTo(-r * 0.7, -r * 0.75); g.closePath();
      g.fillStyle = farbe; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#fff'; g.stroke(); g.restore();
      const tx = halb + p.x - Math.cos(w) * k, ty = halb + p.y - Math.sin(w) * k; untenZeichen(g, tx, ty, 4.5 * gr, s.bot, puls);
      text(`${s.name ? s.name + ' ' : ''}${entfText(d)}`, Math.max(32 * gr, Math.min(seite - 32 * gr, tx)), ty + (ty > halb ? -13 : 13) * gr, 10 * gr, schrift);
      this.untenRand.push([Math.round(halb + p.x), Math.round(halb + p.y), Math.round(d)]);
    }
    const r = 8 * gr; g.beginPath(); g.moveTo(halb, halb - r); g.lineTo(halb + r * 0.75, halb + r * 0.75); g.lineTo(halb, halb + r * 0.35); g.lineTo(halb - r * 0.75, halb + r * 0.75); g.closePath();   // du: Pfeil nach oben
    g.fillStyle = '#ffe14d'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#000'; g.stroke();
    const [nx, ny] = nordRichtung(l.yaw), n = amRand(nx * seite, ny * seite, halb - 8 * gr);
    const kopf = this.el.querySelector('#ort:not([hidden])'); if (kopf) n.y = Math.max(n.y, kopf.offsetHeight + 8 * gr - halb);   // Touch: der Nordzeiger weicht dem Straßennamen oben aus
    text('N', halb + n.x, halb + n.y, 11 * gr, '#ff8a75');
    this.zuletzt = { orte: orte.length, namen: namen.map(n => n.n), fahrzeuge: fz, spieler: (l.spieler ?? []).length, aufgaben: (l.aufgaben ?? []).length, unten: (l.unten ?? []).length, untenRand: this.untenRand, safe: !!l.safe, buendel: (l.buendel ?? []).length, evak: !!l.evak, nord: [halb + n.x, halb + n.y], zielPfeil: this.zielPfeil };
  }
}
