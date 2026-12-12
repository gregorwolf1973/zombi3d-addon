// Straßenschilder an Kreuzungen und Einmündungen, Fassadenschilder an markanten Gebäuden (erfundene Namen) und ein Dachkreuz auf der Kirche = Safehouse.
// Je Weltkachel (0.36.0) alles in EINEM Netz mit EINEM Bild (Canvas-Atlas) → ein Zeichenaufruf (plus einer im Schattendurchgang). Jede Tafel hat Vorder- und Rückseite mit
// eigener Schrift, sie ist also von beiden Seiten richtig herum lesbar. Rein sichtbar: keine Kollision (niemand bleibt daran hängen). Standorte:
// gemeinsam/orte.mjs. Aufgeschnittene Häuser (innenschnitt.mjs) verlieren ihr Fassadenschild mit der Wand.
import * as THREE from 'three';
import { schnittAnwenden } from './innenschnitt.mjs';
import { ORT_ARTEN, schildPlaetze, markanteOrte, imRing, naechsterAufLinie } from '../gemeinsam/orte.mjs';
import { zeichen } from './ortzeichen.mjs';
import { mitMassen } from '../gemeinsam/fahrzeuge.mjs';
import { Hindernisse } from '../gemeinsam/hindernisse.mjs';
import { kachelNr } from '../gemeinsam/kacheln.mjs';
import { Raster, huelle } from '../gemeinsam/raster.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';

const ZELLE_B = 512, ZELLE_H = 112, SPALTEN = 2, ZEILEN_MAX = 18, SEITE = ZELLE_B / ZELLE_H;
export const TAFEL_B = 1.65, TAFEL_H = TAFEL_B / SEITE, TAFEL_Y = 2.35;   // Straßentafel: Breite, Höhe, Unterkante der untersten Tafel (m über Boden)
const SCHRIFT = 'system-ui, "Segoe UI", Roboto, Arial, sans-serif';

class Atlas {
  constructor(zahl) {   // zahl: benötigte Zellen (das Bild wird nur so hoch wie nötig)
    this.platz = SPALTEN * Math.min(ZEILEN_MAX, Math.ceil(zahl / SPALTEN));
    this.c = document.createElement('canvas'); this.c.width = SPALTEN * ZELLE_B; this.c.height = this.platz / SPALTEN * ZELLE_H; this.g = this.c.getContext('2d'); this.zellen = new Map();
    this.farbe('metall', '#8d9296'); this.farbe('weiss', '#f2f0e6');
  }
  zelle(name, malen) {
    let z = this.zellen.get(name); if (z) return z;
    const i = this.zellen.size; if (i >= this.platz) return null;   // Atlas voll (sehr große Welt): dieses Schild entfällt
    const x = (i % SPALTEN) * ZELLE_B, y = Math.floor(i / SPALTEN) * ZELLE_H, g = this.g;
    g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, ZELLE_B, ZELLE_H); g.clip(); malen(g); g.restore();
    // Bildkoordinaten (v nach oben), einen Punkt eingerückt
    z = { u0: (x + 1) / this.c.width, u1: (x + ZELLE_B - 1) / this.c.width, v0: 1 - (y + ZELLE_H - 1) / this.c.height, v1: 1 - (y + 1) / this.c.height };
    this.zellen.set(name, z); return z;
  }
  farbe(name, f) { return this.zelle(name, g => { g.fillStyle = f; g.fillRect(0, 0, ZELLE_B, ZELLE_H); }); }
  text(g, t, x, breite, groesse, farbe) {
    let s = groesse; g.font = `700 ${s}px ${SCHRIFT}`;
    while (g.measureText(t).width > breite && s > 24) g.font = `700 ${--s}px ${SCHRIFT}`;
    g.fillStyle = farbe; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, ZELLE_H / 2 + 3);
  }
  strasse(n) {
    return this.zelle('s:' + n, g => {
      g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, ZELLE_B, ZELLE_H); g.fillStyle = '#17498c'; g.fillRect(7, 7, ZELLE_B - 14, ZELLE_H - 14);
      this.text(g, n, ZELLE_B / 2, ZELLE_B - 44, 66, '#fff');
    });
  }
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
    const plaetze = schildPlaetze(liste, frei); this.orte = markanteOrte(daten);
    this.plaetze = new Map(); this.ortJe = new Map();
    for (const p of plaetze) { const k = kachelNr(meta, p.x, p.z); (this.plaetze.get(k) ?? this.plaetze.set(k, []).get(k)).push(p); this.pfosten.push({ x: p.x, z: p.z, namen: p.strassen.map(s => s.n) }); }
    for (const o of this.orte) { const [x, z] = mitte(o.ring), k = kachelNr(meta, x, z); (this.ortJe.get(k) ?? this.ortJe.set(k, []).get(k)).push(o); }   // wie tools/haeuser.py: Gebäude gehört zur Kachel seiner Mitte
    this.gelaende = gelaende; this.bauMs = Math.round(performance.now() - t0);
  }
  get fassaden() { return [...this.gebaut.values()].flatMap(e => e.fassaden); }
  get dreiecke() { return [...this.gebaut.values()].reduce((a, e) => a + e.dreiecke, 0); }
  // netze: Häusernetze (THREE.Mesh) dieser Kachel für die genaue Lage der Fassadenschilder (fehlen sie, hängen die Schilder in fester Höhe). In Häppchen
  // (yield nach jedem Gebäude, KachelPlan); erst am Ende kommt etwas in die Szene
  *bauen(k, netze = []) {
    const plaetze = this.plaetze?.get(k) ?? [], orte = this.ortJe?.get(k) ?? [];
    if (!plaetze.length && !orte.length) return null;
    const t0 = performance.now(), { gelaende, liste } = this, daten = this.daten;
    const atlas = new Atlas(2 + new Set(plaetze.flatMap(p => p.strassen.map(s => s.n))).size + new Set(orte.map(o => o.art)).size);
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
    if (!bau.i.length) return null;
    const bild = new THREE.CanvasTexture(atlas.c); bild.colorSpace = THREE.SRGBColorSpace; bild.anisotropy = 8;
    // schwaches Eigenleuchten: nachts im Dunkeln gerade noch zu erkennen, mit Lampe und Laterne gut lesbar
    const mat = schnittAnwenden(new THREE.MeshLambertMaterial({ map: bild, emissive: 0xffffff, emissiveMap: bild, emissiveIntensity: 0.06 }));
    const netz = eintrag.netz = bau.netz(mat); netz.name = 'schilder'; netz.castShadow = true; netz.receiveShadow = true; this.scene.add(netz);
    eintrag.dreiecke = bau.i.length / 3; eintrag.zellen = atlas.zellen.size; this.gebaut.set(k, eintrag); this.bauMs = Math.max(this.bauMs, Math.round(performance.now() - t0));
    return eintrag;
  }
  entladen(k) {
    const e = this.gebaut.get(k); if (!e) return; this.gebaut.delete(k);
    this.scene.remove(e.netz); e.netz.geometry.dispose(); e.netz.material.map.image.width = 0; e.netz.material.map.dispose();   // das Material nur vergessen (Shader-Programm bleibt)
  }
}
