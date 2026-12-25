// Straßenschilder an Kreuzungen und Einmündungen, Fassadenschilder an markanten Gebäuden (erfundene Namen) und ein Dachkreuz auf der Kirche = Safehouse.
// Je Weltkachel (0.36.0) alles in EINEM Netz mit EINEM Bild (Canvas-Atlas) → ein Zeichenaufruf (plus einer im Schattendurchgang). Jede Tafel hat Vorder- und Rückseite mit
// eigener Schrift, sie ist also von beiden Seiten richtig herum lesbar. Rein sichtbar: keine Kollision (niemand bleibt daran hängen). Standorte:
// gemeinsam/orte.mjs. Aufgeschnittene Häuser (innenschnitt.mjs) verlieren ihr Fassadenschild mit der Wand.
import { ws } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { schnittAnwenden } from './innenschnitt.mjs';
import { ORT_ARTEN, schildPlaetze, markanteOrte, imRing, naechsterAufLinie } from '../gemeinsam/orte.mjs';
import { zeichen } from './ortzeichen.mjs';
import { laedenListe } from '../gemeinsam/laeden.mjs';
import { FRONT_ZEILEN, STUECK_ZEILEN, STUECKE, MARKISE_VOLANT, stil, hatMarkise, frontMalen, markiseMalen, stueckeMalen } from './ladenfront.mjs';
import { mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { Hindernisse } from '../gemeinsam/hindernisse.mjs';
import { kachelNr } from '../gemeinsam/kacheln.mjs';
import { Raster, huelle } from '../gemeinsam/raster.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { sonderListe } from '../gemeinsam/sonderhaeuser.mjs';

const ZELLE_B = 512, ZELLE_H = 112, SPALTEN = 2, ZEILEN_MAX = 32, SEITE = ZELLE_B / ZELLE_H;
export const TAFEL_B = 1.65, TAFEL_H = TAFEL_B / SEITE, TAFEL_Y = 2.35;   // Straßentafel: Breite, Höhe, Unterkante der untersten Tafel (m über Boden)
const LADEN = { weit: 15, platz: 4.4, breit: 3.4, hoehen: [3.1, 2.8, 2.45] };   // 13.12. Ladenschilder: m bis zum Gebäude, Platz je Laden, Schildbreite, Höhen (Unterkante über Boden … Mitte)
// 13.12. Ladenfront: Schaufenster (Breite höchstens b, Anteil am Platz, Unterkante, höchste Oberkante, mindestens hoch), Markise (m hinaus, m hinab, Volant), Dinge davor (m vor der Wand)
const FRONT = { b: 5.2, anteil: 0.94, unten: 0.15, oben: 2.6, min: 1.7, markiseAus: 1.2, markiseAb: 0.42, volant: 0.28, vor: [1.05, 2.0, 1.25], seit: [-0.3, 0.2, 0.32] };
const SCHRIFT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';

class Atlas {
  constructor(zahl) {   // zahl: benötigte Zeilen über alle Spalten (das Bild wird nur so hoch wie nötig); Zellen füllen die Spalten von oben (13.12.: auch mehrzeilig)
    this.zeilen = Math.min(ZEILEN_MAX, Math.ceil(zahl / SPALTEN) + 1); this.frei = new Array(SPALTEN).fill(0);
    this.c = document.createElement('canvas'); this.c.width = SPALTEN * ZELLE_B; this.c.height = this.zeilen * ZELLE_H; this.g = this.c.getContext('2d'); this.zellen = new Map();
    this.farbe('metall', '#8d9296'); this.farbe('weiss', '#f2f0e6');
  }
  zelle(name, malen, n = 1) {
    let z = this.zellen.get(name); if (z) return z;
    const s = this.frei.reduce((b, f, i) => f < this.frei[b] ? i : b, 0); if (this.frei[s] + n > this.zeilen) return null;   // Atlas voll (sehr große Welt): dieses Schild entfällt
    const x = s * ZELLE_B, y = this.frei[s] * ZELLE_H, hh = n * ZELLE_H, g = this.g; this.frei[s] += n;
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, ZELLE_B, hh); g.clip(); malen(g); g.restore();
    // Bildkoordinaten (v nach oben), einen Punkt eingerückt
    z = { u0: (x + 1) / this.c.width, u1: (x + ZELLE_B - 1) / this.c.width, v0: 1 - (y + hh - 1) / this.c.height, v1: 1 - (y + 1) / this.c.height };
    this.zellen.set(name, z); return z;
  }
  farbe(name, f) { return this.zelle(name, g => { g.fillStyle = f; g.fillRect(0, 0, ZELLE_B, ZELLE_H); }); }
  text(g, t, x, breite, groesse, farbe) {
    t = ws(t); let s = groesse; g.font = `700 ${s}px ${SCHRIFT}`;
    while (g.measureText(t).width > breite && s > 24) g.font = `700 ${--s}px ${SCHRIFT}`;
    g.fillStyle = farbe; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, ZELLE_H / 2 + 3);
  }
  strasse(n) {
    return this.zelle('s:' + n, g => {
      g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, ZELLE_B, ZELLE_H); g.fillStyle = '#17498c'; g.fillRect(7, 7, ZELLE_B - 14, ZELLE_H - 14);
      this.text(g, n, ZELLE_B / 2, ZELLE_B - 44, 66, '#fff');
    });
  }
  // 13.12. Ladenschild (gemeinsam/laeden.mjs): Rahmen in Schriftfarbe, erfundener Name; Arten aus ORT_ARTEN wie die Ortsschilder
  laden(s) {
    if (s.ort) return this.ort(s.ort);
    return this.zelle('l:' + s.name, g => {
      g.fillStyle = s.schrift; g.fillRect(0, 0, ZELLE_B, ZELLE_H); g.fillStyle = s.farbe; g.fillRect(6, 6, ZELLE_B - 12, ZELLE_H - 12);
      this.text(g, s.name, ZELLE_B / 2, ZELLE_B - 40, 60, s.schrift);
    });
  }
  front(art, s) { return this.zelle('f:' + art, g => frontMalen(g, art, s.farbe, s.schrift, ZELLE_B, FRONT_ZEILEN * ZELLE_H), FRONT_ZEILEN); }
  markise(art, s) { return this.zelle('m:' + art, g => markiseMalen(g, art, s.farbe, ZELLE_B, ZELLE_H)); }
  stuecke() { return this.zelle('stuecke', g => stueckeMalen(g, ZELLE_B, STUECK_ZEILEN * ZELLE_H), STUECK_ZEILEN); }
  ort(art) {
    return this.zelle('o:' + art, g => {
      const a = ORT_ARTEN[art];
      g.fillStyle = a.schrift; g.fillRect(0, 0, ZELLE_B, ZELLE_H); g.fillStyle = a.farbe; g.fillRect(6, 6, ZELLE_B - 12, ZELLE_H - 12);
      zeichen(g, art, 58, ZELLE_H / 2, 38);
      this.text(g, a.schild, (108 + ZELLE_B - 14) / 2, ZELLE_B - 140, 58, a.schrift);
    });
  }
}

// Sammelt Dreiecke: Vierecke (a, b, c, d gegen den Uhrzeigersinn von vorn) und Quader
class Bau {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  viereck(ecken, normale, z, flach = false) {
    const k = this.p.length / 3, u = flach ? [[z.u0, z.v0], [z.u0, z.v0], [z.u0, z.v0], [z.u0, z.v0]].map(() => [(z.u0 + z.u1) / 2, (z.v0 + z.v1) / 2]) : [[z.u0, z.v0], [z.u1, z.v0], [z.u1, z.v1], [z.u0, z.v1]];
    ecken.forEach((e, i) => { this.p.push(...e); this.n.push(...normale); this.uv.push(...u[i]); });
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // Tafel mit Mitte m, waagerechter Normale (nx, nz), Breite b, Höhe h: Blick von vorn liest von links nach rechts
  tafel([x, y, z], nx, nz, b, h, zelle, abstand = 0.012) {
    const tx = nz, tz = -nx, cx = x + nx * abstand, cz = z + nz * abstand, e = (s, t) => [cx + tx * s * b / 2, y + t * h / 2, cz + tz * s * b / 2];
    this.viereck([e(-1, -1), e(1, -1), e(1, 1), e(-1, 1)], [nx, 0, nz], zelle);
  }
  doppeltafel(m, nx, nz, b, h, zelle) { this.tafel(m, nx, nz, b, h, zelle); this.tafel(m, -nx, -nz, b, h, zelle); }
  // Viereck von beiden Seiten (Rückseite mit umgekehrtem Umlauf und Normale)
  zweiseitig(ecken, normale, z) { this.viereck(ecken, normale, z); this.viereck([ecken[1], ecken[0], ecken[3], ecken[2]], normale.map(v => -v), { u0: z.u1, u1: z.u0, v0: z.v0, v1: z.v1 }); }
  quader([x, y, z], b, h, t, zelle) {
    const e = (i, j, k) => [x + i * b / 2, y + j * h / 2, z + k * t / 2];
    for (const [n, q] of [[[0, 0, 1], [e(-1, -1, 1), e(1, -1, 1), e(1, 1, 1), e(-1, 1, 1)]], [[0, 0, -1], [e(1, -1, -1), e(-1, -1, -1), e(-1, 1, -1), e(1, 1, -1)]],
      [[1, 0, 0], [e(1, -1, 1), e(1, -1, -1), e(1, 1, -1), e(1, 1, 1)]], [[-1, 0, 0], [e(-1, -1, -1), e(-1, -1, 1), e(-1, 1, 1), e(-1, 1, -1)]],
      [[0, 1, 0], [e(-1, 1, 1), e(1, 1, 1), e(1, 1, -1), e(-1, 1, -1)]]]) this.viereck(q, n, zelle, true);
  }
  netz(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i); g.computeBoundingSphere(); return new THREE.Mesh(g, mat);
  }
}

// Strahlen auf die Häusernetze: nur die Dreiecke im Kasten (min, max) werden geprüft (der Raycaster von three.js rechnet für jeden Strahl jedes
// der vielen Dreiecke durch und braucht dafür auf dem Handy Sekunden). Ergebnis: (von, nach) → erster Treffer oder null
function strahlen(netze, min, max) {
  const ecken = [];
  for (const m of netze) {
    const P = m.geometry.attributes.position.array, I = m.geometry.index.array;
    dreieck: for (let i = 0; i < I.length; i += 3) {
      const u = I[i] * 3, v = I[i + 1] * 3, w = I[i + 2] * 3;
      for (let k = 0; k < 3; k++) { const a = P[u + k], b = P[v + k], c = P[w + k]; if ((a < min[k] && b < min[k] && c < min[k]) || (a > max[k] && b > max[k] && c > max[k])) continue dreieck; }
      ecken.push([new THREE.Vector3().fromArray(P, u), new THREE.Vector3().fromArray(P, v), new THREE.Vector3().fromArray(P, w)]);
    }
  }
  const strahl = new THREE.Ray(), p = new THREE.Vector3();
  return (von, nach) => {
    strahl.set(von, nach.clone().sub(von).normalize()); let best = null, bd = von.distanceTo(nach);
    for (const [a, b, c] of ecken) if (strahl.intersectTriangle(a, b, c, false, p)) { const d = p.distanceTo(von); if (d <= bd) { bd = d; best = p.clone(); } }
    return best;
  };
}
// Von den Netzen nur die Dreiecke über dem Rechteck (x, z): so durchsuchen die Strahlen je Gebäude nicht die ganze Kachel
function ausschnitt(netze, x0, z0, x1, z1) {
  return netze.map(m => {
    const P = m.geometry.attributes.position.array, I = m.geometry.index.array, aus = [];
    for (let i = 0; i < I.length; i += 3) {
      const u = I[i] * 3, v = I[i + 1] * 3, w = I[i + 2] * 3;
      if ((P[u] < x0 && P[v] < x0 && P[w] < x0) || (P[u] > x1 && P[v] > x1 && P[w] > x1) || (P[u + 2] < z0 && P[v + 2] < z0 && P[w + 2] < z0) || (P[u + 2] > z1 && P[v + 2] > z1 && P[w + 2] > z1)) continue;
      aus.push(I[i], I[i + 1], I[i + 2]);
    }
    return { name: m.name, geometry: { attributes: m.geometry.attributes, index: { array: aus } } };
  });
}

// Wie weit steht die Außenwand an dieser Stelle vor der Mitte f der Hauskante (m längs der Normalen)? Mehrere Strahlen über die Fläche der Tafel,
// die äußerste Wand zählt: so verschwindet kein Teil des Schilds hinter Vorsprüngen. null = dort ist keine Wand (Tafel passt nicht)
function wandVor(netze, f, y, b, h) {
  const tx = f.nz, tz = -f.nx, rx = Math.abs(tx) * b / 2 + 4, rz = Math.abs(tz) * b / 2 + 4;
  const treffer = strahlen(netze, [f.x - rx, y - h, f.z - rz], [f.x + rx, y + h, f.z + rz]);
  let aus = null, zahl = 0;
  for (const s of [-0.48, -0.25, 0, 0.25, 0.48]) for (let t = -0.5; t <= 0.51; t += 0.1) {   // dicht übereinander: Dachkanten sind schmal
    const x = f.x + tx * s * b, z = f.z + tz * s * b, p = treffer(new THREE.Vector3(x + f.nx * 3, y + t * h, z + f.nz * 3), new THREE.Vector3(x - f.nx * 2, y + t * h, z - f.nz * 2));
    if (!p) continue;
    const vor = (p.x - f.x) * f.nx + (p.z - f.z) * f.nz; zahl++; if (aus === null || vor > aus) aus = vor;
  }
  return zahl >= 33 ? aus : null;   // mindestens 6 von 10 Strahlen treffen
}

// Wände eines Gebäudes, an denen ein Schild hängen kann: die besten zuerst (lang, zur Straße hin, freie Sicht davor)
const huellen = new WeakMap();   // Ring → [x0, z0, x1, z1] (0.51.5: Start am Tablet – nur Gebäude in der Nähe prüfen statt aller)
const huelleVon = r => { let h = huellen.get(r); if (!h) huellen.set(r, h = huelle(r)); return h; };
export function fassaden(ring, strassen, alleRinge = []) {
  const [hx0, hz0, hx1, hz1] = huelleVon(ring), ringe = alleRinge.filter(r => { const [a, b, c, d] = huelleVon(r); return c >= hx0 - 12 && a <= hx1 + 12 && d >= hz0 - 12 && b <= hz1 + 12; });
  let flaeche = 0; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; flaeche += a[0] * b[1] - b[0] * a[1]; }
  const aus = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); if (l < 3.5) continue;
    const s = flaeche > 0 ? 1 : -1, nx = dz / l * s, nz = -dx / l * s, x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    if (imRing(ring, x + nx * 0.5, z + nz * 0.5)) continue;
    let sicht = 0; while (sicht < 10 && !ringe.some(r => imRing(r, x + nx * (sicht + 1), z + nz * (sicht + 1)))) sicht++;   // m bis zum nächsten Gebäude davor
    if (sicht < 5) continue;
    let d = 80, zu = 0;
    for (const s2 of strassen) { const q = naechsterAufLinie(s2.p, x, z); if (q && q.d < d) { d = q.d; zu = ((q.x - x) * nx + (q.z - z) * nz) / (q.d || 1); } }
    aus.push({ x, z, nx, nz, l, sicht, wert: Math.min(l, 18) + zu * 9 - d * 0.25 + sicht * 2 });
  }
  return aus.sort((p, q) => q.wert - p.wert);
}

// Ausschnitt einer Zelle: waagerecht a…b, senkrecht c…d (Anteile, d = oben)
const teil = (z, a, b, c, d) => ({ u0: z.u0 + (z.u1 - z.u0) * a, u1: z.u0 + (z.u1 - z.u0) * b, v0: z.v0 + (z.v1 - z.v0) * c, v1: z.v0 + (z.v1 - z.v0) * d });
const mitte = r => [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length];

export class Schilder {
  // daten: Weltdaten (meta, strassen, grund, innen, gelaende, kollision, autos). Standorte werden einmal bestimmt, gebaut wird je Kachel (bauen).
  constructor({ scene, daten }) {
    const { meta, strassen, gelaende, kollision, innen } = daten, R = rahmen(meta), liste = strassen?.strassen ?? [];
    this.scene = scene; this.daten = daten; this.liste = liste; this.pfosten = []; this.orte = []; this.gebaut = new Map(); this.bauMs = 0;
    if (!liste.length) return;
    const t0 = performance.now();
    const autos = new Hindernisse(mitMassen(daten.autos ?? [])), haeuser = Raster.vonRingen(daten.grund ?? []);
    const frei = (x, z) => x > R.xw + 3 && x < R.xe - 3 && z > R.zn + 3 && z < R.zs - 3 && !kollision.blockiert(x, z, 0.5) && !((innen?.hausAn(x, z) ?? -1) >= 0) && !autos.trifft(x, z, 0.8) && !haeuser.bei(x, z).some(r => imRing(r, x, z));
    this.frei = frei; const plaetze = schildPlaetze(liste, frei), tankDach = new Set((daten.tankDaecher ?? []).map(k => daten.grund?.[k])); this.orte = markanteOrte(daten).filter(o => !o.name && !(o.art === 'tankstelle' && tankDach.has(o.ring)));   // 13.12. offenes Tankdach: kein Wandschild (Schriftband am Shop, client/tankstelle.mjs)
    this.plaetze = new Map(); this.ortJe = new Map();
    for (const p of plaetze) { const k = kachelNr(meta, p.x, p.z); (this.plaetze.get(k) ?? this.plaetze.set(k, []).get(k)).push(p); this.pfosten.push({ x: p.x, z: p.z, namen: p.strassen.map(s => s.n) }); }
    for (const o of this.orte) { const [x, z] = mitte(o.ring), k = kachelNr(meta, x, z); (this.ortJe.get(k) ?? this.ortJe.set(k, []).get(k)).push(o); }   // wie tools/haeuser.py: Gebäude gehört zur Kachel seiner Mitte
    // 13.12. Läden (welt/laeden.json): Gebäude, in dem der Punkt liegt (sonst das nächste bis LADEN.weit m); nicht doppelt zu einem Ortsschild gleicher Art am selben Haus
    this.ladenJe = new Map();
    const sonder = new Set(sonderListe(daten.grund, daten.hausInfo).filter(h => h.zusatz).map(h => h.ring));   // Kaufhaus, Bank, Rathaus, Feuerwehr haben eigene Fassaden (client/einrichtungen.mjs)
    for (const l of laedenListe(strassen?.laeden)) {
      // 18.12. Gregor: „die Tankstelle Post und Paket ist mitten auf der Straße“ – nie ein offenes Tankdach (ohne Wände: die Ladenfront stand frei auf dem Vorplatz)
      let ring = haeuser.bei(l.x, l.z).find(r => imRing(r, l.x, l.z) && !tankDach.has(r)) ?? null;
      if (!ring) { let bd = LADEN.weit; for (const r of daten.grund ?? []) { if (tankDach.has(r)) continue; const [mx, mz] = mitte(r), d = Math.hypot(mx - l.x, mz - l.z); if (d < bd) { bd = d; ring = r; } } }
      if (!ring || sonder.has(ring) || this.orte.some(o => o.ring === ring && (o.art === l.schild.ort || o.art === 'kirche' || o.art === 'hangar'))) continue;
      const [x, z] = mitte(ring), k = kachelNr(meta, x, z); (this.ladenJe.get(k) ?? this.ladenJe.set(k, []).get(k)).push({ ...l, ring });
    }
    // Läden im Vorraum eines Supermarkts (Bäcker, Metzger, Imbiss am selben Gebäude wie ein Markt): Schild ja, aber keine eigene Front (Street View, Bayerwaldstraße)
    const maerkte = new Set([...this.ladenJe.values()].flat().filter(l => l.art === 'markt').map(l => l.ring));
    for (const l of [...this.ladenJe.values()].flat()) if (l.art !== 'markt' && maerkte.has(l.ring)) l.ohneFront = true;
    this.gelaende = gelaende; this.bauMs = Math.round(performance.now() - t0);
  }
  get fassaden() { return [...this.gebaut.values()].flatMap(e => e.fassaden); }
  get dreiecke() { return [...this.gebaut.values()].reduce((a, e) => a + e.dreiecke, 0); }
  // netze: Häusernetze (THREE.Mesh) dieser Kachel für die genaue Lage der Fassadenschilder (fehlen sie, hängen die Schilder in fester Höhe). In Häppchen
  // (yield nach jedem Gebäude, KachelPlan); erst am Ende kommt etwas in die Szene
  *bauen(k, netze = []) {
    const plaetze = this.plaetze?.get(k) ?? [], orte = this.ortJe?.get(k) ?? [], laeden = this.ladenJe?.get(k) ?? [];
    if (!plaetze.length && !orte.length && !laeden.length) return null;
    const t0 = performance.now(), { gelaende, liste } = this, daten = this.daten;
    const arten = new Set(laeden.map(l => l.art)), markisen = [...arten].filter(hatMarkise).length;
    const atlas = new Atlas(2 + new Set(plaetze.flatMap(p => p.strassen.map(s => s.n))).size + new Set(orte.map(o => o.art)).size + new Set(laeden.map(l => l.schild.name)).size + arten.size * FRONT_ZEILEN + markisen + (laeden.length ? STUECK_ZEILEN : 0));
    const bau = new Bau(), metall = atlas.zellen.get('metall'), weiss = atlas.zellen.get('weiss'), eintrag = { fassaden: [], netz: null, dreiecke: 0 };
    // Straßenschilder: Pfosten mit je einer Tafel pro Straße, längs zu ihr, übereinander
    for (const p of plaetze) {
      const y = gelaende.terrainAn(p.x, p.z), n = p.strassen.length, hoch = TAFEL_Y + n * (TAFEL_H + 0.012);
      // dicker Pfosten bis unter die Tafeln, darüber ein dünner Stab, der zwischen Vorder- und Rückseite verschwindet
      bau.quader([p.x, y + TAFEL_Y / 2, p.z], 0.09, TAFEL_Y, 0.09, metall); bau.quader([p.x, y + (TAFEL_Y + hoch) / 2, p.z], 0.016, hoch - TAFEL_Y, 0.016, metall);
      p.strassen.forEach((s, i) => { const z = atlas.strasse(s.n); if (z) bau.doppeltafel([p.x, y + TAFEL_Y + i * (TAFEL_H + 0.012) + TAFEL_H / 2, p.z], -s.uz, s.ux, TAFEL_B, TAFEL_H, z); });
    }
    // Fassadenschilder an bis zu zwei Wänden (Kirche: drei)
    for (const o of orte) {
      yield;
      const [x0, z0, x1, z1] = huelle(o.ring), alle = ausschnitt(netze, x0 - 8, z0 - 8, x1 + 8, z1 + 8), waende = alle.filter(m => ['wand', 'holz', 'metall'].includes(m.name));   // alle: mit Dächern
      const zelle = atlas.ort(o.art), kirche = o.art === 'kirche', gewaehlt = [];
      for (const f of fassaden(o.ring, liste, daten.grund)) {
        if (gewaehlt.length >= (kirche ? 3 : 2)) break;
        if (gewaehlt.some(g => g.nx * f.nx + g.nz * f.nz > 0.7)) continue;   // jede Seite nur einmal
        const boden = gelaende.terrainAn(f.x + f.nx, f.z + f.nz), b = Math.min(kirche ? 6.6 : 6, f.l * 0.85), h = b / SEITE;
        // Höhe: die erste, auf der eine Wand ist und kein Dachüberstand davor hängt (niedrige Gebäude: tiefer); passt keine, eine andere Wand
        let y = boden + (kirche ? 5.5 : 3.4), vor = 0;
        if (waende.length) {
          vor = null;
          for (const hoch of [kirche ? 5.5 : 3.4, 2.95, 2.45]) {
            const w = wandVor(waende, f, boden + hoch, b, h); if (w === null) continue;
            const davor = wandVor(alle, f, boden + hoch, b, h);
            y = boden + hoch; vor = Math.max(w, davor ?? w); if (vor - w < 0.2) break;
          }
          if (vor === null) continue;
        }
        if (kirche) vor += 0.22;   // 0.99.152 vor die Betonpfeiler der neuen Fassade (client/kircheaussen.mjs)
        const wx = f.x + f.nx * vor, wz = f.z + f.nz * vor;
        if (!zelle) break;
        bau.tafel([wx, y, wz], f.nx, f.nz, b, h, zelle, 0.16);
        gewaehlt.push(f); eintrag.fassaden.push({ art: o.art, x: wx + f.nx * 0.16, y, z: wz + f.nz * 0.16, nx: f.nx, nz: f.nz, b });
      }
      if (kirche && gewaehlt.length) {   // weithin sichtbares weißes Kreuz auf dem Dach, nahe der Wand zur Straße (von unten zu sehen)
        const f = gewaehlt[0], mx = f.x - f.nx * 1.6, mz = f.z - f.nz * 1.6, boden = gelaende.terrainAn(mx, mz);
        const y = strahlen(alle, [mx - 0.1, boden, mz - 0.1], [mx + 0.1, boden + 60, mz + 0.1])(new THREE.Vector3(mx, boden + 60, mz), new THREE.Vector3(mx, boden, mz))?.y ?? boden + 9;
        bau.quader([mx, y + 3.1, mz], 0.6, 7, 0.6, weiss); bau.quader([mx, y + 4.6, mz], 3.8, 0.6, 0.6, weiss); bau.quader([mx, y + 4.6, mz], 0.6, 0.6, 3.8, weiss);
        this.kreuz = { x: mx, y: y + 4.6, z: mz, nx: f.nx, nz: f.nz };
      }
    }
    // 13.12. Ladenschilder: je Laden die Wand zur Straße, die seinem Punkt am nächsten liegt, darauf ein freier Platz (LADEN.platz m breit, mehrere Läden nebeneinander)
    const jeRing = new Map(); for (const l of laeden) (jeRing.get(l.ring) ?? jeRing.set(l.ring, []).get(l.ring)).push(l);
    for (const [ring, liste2] of jeRing) {
      yield;
      const [x0, z0, x1, z1] = huelle(ring), alle = ausschnitt(netze, x0 - 8, z0 - 8, x1 + 8, z1 + 8), waende = alle.filter(m => ['wand', 'holz', 'metall'].includes(m.name));
      const fs = fassaden(ring, liste, daten.grund).slice(0, 8).map((f, i) => ({ ...f, i, n: Math.max(1, Math.floor(f.l * 0.9 / LADEN.platz)), belegt: new Set() }));
      for (const l of liste2) {
        let wahl = null, wk = Infinity;
        for (const f of fs) {
          const tx = f.nz, tz = -f.nx, u0 = (l.x - f.x) * tx + (l.z - f.z) * tz;
          for (let s2 = 0; s2 < f.n; s2++) {
            if (f.belegt.has(s2)) continue;
            const u = (s2 + 0.5) * f.l / f.n - f.l / 2, px = f.x + tx * u, pz = f.z + tz * u, kosten = Math.hypot(px - l.x, pz - l.z) + f.i * 2 + Math.abs(u - u0) * 0.1;
            if (kosten < wk) { wk = kosten; wahl = { f, s2, u, px, pz }; }
          }
        }
        const zelle = atlas.laden(l.schild); if (!wahl || !zelle) continue;
        const { f } = wahl; f.belegt.add(wahl.s2);
        const g = { x: wahl.px, z: wahl.pz, nx: f.nx, nz: f.nz }, boden = gelaende.terrainAn(g.x + f.nx, g.z + f.nz), b = Math.min(LADEN.breit, f.l / f.n * 0.86), h = b / SEITE;
        let y = boden + LADEN.hoehen[0], vor = 0;
        if (waende.length) {
          vor = null;
          for (const hoch of LADEN.hoehen) {
            const w = wandVor(waende, g, boden + hoch, b, h); if (w === null) continue;
            const davor = wandVor(alle, g, boden + hoch, b, h);
            y = boden + hoch; vor = Math.max(w, davor ?? w); if (vor - w < 0.2) break;
          }
          if (vor === null) { f.belegt.delete(wahl.s2); continue; }
        }
        const wx = g.x + f.nx * vor, wz = g.z + f.nz * vor;
        bau.tafel([wx, y, wz], f.nx, f.nz, b, h, zelle, 0.12);
        const front = waende.length && !l.ohneFront ? this.ladenfront(bau, atlas, l, f, g, boden, waende, Math.min(FRONT.oben, y - h / 2 - boden - 0.08), Math.min(FRONT.b, f.l / f.n * FRONT.anteil)) : 0;
        eintrag.fassaden.push({ art: l.art, laden: l.schild.name, x: wx + f.nx * 0.12, y, z: wz + f.nz * 0.12, nx: f.nx, nz: f.nz, b, front });
      }
    }
    if (!bau.i.length) return null;
    const bild = new THREE.CanvasTexture(atlas.c); bild.colorSpace = THREE.SRGBColorSpace; bild.anisotropy = 8;
    // schwaches Eigenleuchten: nachts im Dunkeln gerade noch zu erkennen, mit Lampe und Laterne gut lesbar
    // alphaTest: Markisenvolant und die Dinge vor den Läden sind ausgeschnitten (auch im Schatten)
    const mat = schnittAnwenden(new THREE.MeshLambertMaterial({ map: bild, emissive: 0xffffff, emissiveMap: bild, emissiveIntensity: 0.06, alphaTest: 0.5 }));
    const netz = eintrag.netz = bau.netz(mat); netz.name = 'schilder'; netz.castShadow = true; netz.receiveShadow = true;
    netz.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: bild, alphaTest: 0.5 }); this.scene.add(netz);
    eintrag.dreiecke = bau.i.length / 3; eintrag.zellen = atlas.zellen.size; this.gebaut.set(k, eintrag); this.bauMs = Math.max(this.bauMs, Math.round(performance.now() - t0));
    return eintrag;
  }
  // 13.12. Ladenfront unter dem Schild: Schaufenster mit Tür (gemalt je Art), Markise, Dinge davor. g: Platzmitte auf der Hauskante, oben: Oberkante (m über
  // Boden, unter dem Schild), fb: Breite. Liefert die Zahl der Teile (0: keine Wand im Erdgeschoss, z. B. Arkade ohne Treffer)
  ladenfront(bau, atlas, l, f, g, boden, waende, oben, fb) {
    const fh = oben - FRONT.unten; if (fh < FRONT.min) return 0;
    const fy = boden + FRONT.unten + fh / 2, vor = wandVor(waende, g, fy, fb, fh * 0.8); if (vor === null) return 0;
    const zf = atlas.front(l.art, l.schild); if (!zf) return 0;
    const tx = f.nz, tz = -f.nx, wx = g.x + f.nx * vor, wz = g.z + f.nz * vor;
    bau.tafel([wx, fy, wz], f.nx, f.nz, fb, fh, zf, 0.05); let teile = 1;
    // Markise: Stoff schräg von der Wand über dem Fenster hinaus, vorn der Volant mit Bogenkante
    const zm = hatMarkise(l.art) && oben > 2.25 ? atlas.markise(l.art, l.schild) : null;
    if (zm) {
      const yo = boden + oben + 0.03, yu = yo - FRONT.markiseAb, a = FRONT.markiseAus, mb = fb * 0.98;
      const p = (s, aus, y) => [wx + f.nx * (0.06 + aus) + tx * s * mb / 2, y, wz + f.nz * (0.06 + aus) + tz * s * mb / 2];
      const ln = Math.hypot(FRONT.markiseAb, a), n = [f.nx * FRONT.markiseAb / ln, a / ln, f.nz * FRONT.markiseAb / ln];
      bau.zweiseitig([p(-1, a, yu), p(1, a, yu), p(1, 0, yo), p(-1, 0, yo)], n, teil(zm, 0, 1, MARKISE_VOLANT, 1));
      bau.zweiseitig([p(-1, a, yu - FRONT.volant), p(1, a, yu - FRONT.volant), p(1, a, yu), p(-1, a, yu)], [f.nx, 0, f.nz], teil(zm, 0, 1, 0, MARKISE_VOLANT));
      teile++;
    }
    // Dinge davor: nur auf freiem Boden (kein Haus, keine Mauer, kein Auto) und nicht auf der Fahrbahn
    const zs = atlas.stuecke(), liste = stil(l.art).stuecke ?? [];
    if (zs) liste.slice(0, 3).forEach((name, k) => {
      const S = STUECKE[name], h = S.h, b = h * 128 / 112, u = FRONT.seit[k] * fb, d = vor + FRONT.vor[k];
      const x = g.x + f.nx * d + tx * u, z = g.z + f.nz * d + tz * u;
      const frei = [-0.5, 0, 0.5].every(s => this.frei(x + tx * s * b, z + tz * s * b)) && !this.liste.some(s => s.b && naechsterAufLinie(s.p, x, z)?.d < s.b / 2 + 0.5);
      if (!frei) return;
      const y = this.gelaende.terrainAn(x, z) + h / 2 - 0.02, r = Math.floor(S.i / 4), bild = teil(zs, (S.i % 4) / 4, (S.i % 4 + 1) / 4, 1 - (r + 1) / STUECK_ZEILEN, 1 - r / STUECK_ZEILEN);
      if (S.kreuz) { bau.doppeltafel([x, y, z], f.nx, f.nz, b, h, bild); bau.doppeltafel([x, y, z], tx, tz, b, h, bild); }
      else if (S.quer) bau.doppeltafel([x, y, z], tx, tz, b, h, bild);
      else bau.doppeltafel([x, y, z], f.nx, f.nz, b, h, bild);
      teile++;
    });
    return teile;
  }
  entladen(k) {
    const e = this.gebaut.get(k); if (!e) return; this.gebaut.delete(k);
    this.scene.remove(e.netz); e.netz.geometry.dispose(); e.netz.customDepthMaterial?.dispose(); e.netz.material.map.image.width = 0; e.netz.material.map.dispose();   // das Material nur vergessen (Shader-Programm bleibt)
  }
}
