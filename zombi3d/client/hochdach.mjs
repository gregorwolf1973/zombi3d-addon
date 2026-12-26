// 24.12.2026 LVL3 Kertsch: Hochhausdächer zeichnen (Daten und Kollision: gemeinsam/hochdach.mjs, hochdach.json) – Dachbahnen aus Bitumen mit Nähten und Flicken, Brüstung mit
// Blechabdeckung, Treppenkopf mit Stahltür, Maschinenräume, gemauerte Lüftungsschächte, Entlüftungshauben, Gemeinschaftsantennen; dazu die Stahltür zum Treppenhaus im 1. Obergeschoss.
// Alles gerechnet; Texturen: rissiger Asphalt (strasse_alt), Beton und Blech aus dem Atlas (client/sperrbild.mjs). Je Feld von FELD m ein Netz, Antennen nur in der Nähe.
import * as THREE from 'three';
import { Bau } from './hafen.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';
import { schnittAnwenden } from './innenschnitt.mjs';
import { TEXTUREN } from './texturordner.mjs';
import { HOCHDACH } from '../gemeinsam/hochdach.mjs';
import { schneeAuf } from './schnee.mjs';   // 26.12. Wetrowsk

const C = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, FELD = 500, NAH_ANTENNE = 260;
const WAND = [0xa3a4a2, 0x979a9a, 0xaaa9a4, 0x8f9496, 0x9d9f9c].map(C), BLECH = C(0x74787a), ROSTIG = C(0x7a5c49), ZIEGEL = C(0x9a6a52), DECKEL = C(0x8b8e90), DUNKEL = C(0x1d1f20), TUER = [0x4d5a5f, 0x5b4a40, 0x43594c].map(C), MAST = C(0x6d7072), RAHMEN = C(0x34383a);
const mal = (f, m) => f.map(c => c * m), zuf = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// Umriss um d nach innen versetzt (Gehrung an den Ecken)
export function einruecken(ring, d) {
  const n = ring.length; let F = 0; ring.forEach((p, i) => { const q = ring[(i + 1) % n]; F += p[0] * q[1] - q[0] * p[1]; }); const s = F > 0 ? 1 : -1;
  const nor = (p, q) => { const x = q[0] - p[0], z = q[1] - p[1], l = Math.hypot(x, z) || 1; return [-z / l * s, x / l * s]; };
  return ring.map((p, i) => { const a = nor(ring[(i + n - 1) % n], p), b = nor(p, ring[(i + 1) % n]), k = 1 + a[0] * b[0] + a[1] * b[1], f = d / Math.max(0.35, k); return [p[0] + (a[0] + b[0]) * f, p[1] + (a[1] + b[1]) * f]; });
}

function dach(D, N) {
  const { haut, beton, blech, antennen } = N, y = D.y, F = WAND[Math.floor(zuf(D.nr) * WAND.length)], t = y + HOCHDACH.brust, innen = einruecken(D.ring, HOCHDACH.dick), aussen = einruecken(D.ring, -0.04), kappeA = einruecken(D.ring, -0.1), kappeI = einruecken(D.ring, HOCHDACH.dick + 0.06), n = D.ring.length;
  const uv = p => [(p[0] * D.ux + p[1] * D.uz), (-p[0] * D.uz + p[1] * D.ux)];
  haut.frei(); beton.frei(); blech.frei(); const G = mal([1, 1, 1], 0.86 + zuf(D.nr + 3) * 0.28);
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(D.ring.map(p => new THREE.Vector2(p[0], p[1])), [])) {
    let T = [D.ring[i], D.ring[j], D.ring[k]]; if ((T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][0] - T[0][0]) > 0) T = [T[0], T[2], T[1]];
    haut.dreieck(...T.map(p => [p[0], y + 0.03, p[1]]), G); for (const p of T) haut.uv.push(...uv(p));
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, V = (r, h) => [r[i][0], h, r[i][1]], W = (r, h) => [r[j][0], h, r[j][1]];
    beton.vier(V(aussen, y - 0.35), W(aussen, y - 0.35), W(aussen, t), V(aussen, t), F); beton.vier(V(innen, y), W(innen, y), W(innen, t), V(innen, t), mal(F, 0.86));
    beton.vier(V(D.ring, y - 0.35), W(D.ring, y - 0.35), W(aussen, y - 0.35), V(aussen, y - 0.35), mal(F, 0.6));
    // Bitumenbahn zieht 25 cm an der Brüstung hoch
    const h = y + 0.25, k0 = einruecken(D.ring, HOCHDACH.dick + 0.015); haut.vier(V(k0, y), W(k0, y), W(k0, h), V(k0, h), mal(G, 0.8)); { const a = uv(D.ring[i]), b = uv(D.ring[j]), L = Math.hypot(b[0] - a[0], b[1] - a[1]); haut.uv.push(0, 0.1, L, 0.1, L, 0.35, 0, 0.1, L, 0.35, 0, 0.35); }
    // Blechabdeckung mit Tropfkanten
    const B = zuf(D.nr * 3 + i) < 0.3 ? ROSTIG : BLECH;
    beton.vier(V(kappeA, t + 0.03), W(kappeA, t + 0.03), W(kappeI, t + 0.05), V(kappeI, t + 0.05), B); beton.vier(V(kappeA, t - 0.06), W(kappeA, t - 0.06), W(kappeA, t + 0.03), V(kappeA, t + 0.03), mal(B, 0.8)); beton.vier(V(kappeI, t - 0.04), W(kappeI, t - 0.04), W(kappeI, t + 0.05), V(kappeI, t + 0.05), mal(B, 0.8));
  }
  const w = Math.atan2(D.ux, D.uz);   // Bau.lage: u längs (ux, uz), v quer
  D.kaesten.forEach((k, i) => {
    for (const b of [beton, blech, haut]) b.lage(k.x, k.z, w);
    if (k.art <= 1) {   // Treppenkopf und Maschinenraum: verputzter Kasten, Betondeckel mit Überstand und Bitumen
      const f = mal(F, 0.93); beton.kasten(0, y, 0, k.l, k.h - 0.16, k.b, f); beton.kasten(0, y + k.h - 0.16, 0, k.l + 0.36, 0.16, k.b + 0.36, DECKEL, mal(DECKEL, 0.55)); beton.kasten(0, y, 0, k.l + 0.06, 0.3, k.b + 0.06, mal(f, 0.6));
      if (k.art === 0) {   // Stahltür zur Seite des Ausgangs, Vordach, Lampe
        const s = Math.sign((D.oben.x - k.x) * D.uz - (D.oben.z - k.z) * D.ux) || 1, q = s * k.b / 2; tuerblatt(blech, 0, y + 0.06, q, s, TUER[D.nr % 3]);
        beton.kasten(0, y, q + s * 0.45, 1.3, 0.06, 0.9, DECKEL); blech.kasten(0, y + 2.2, q + s * 0.32, 1.4, 0.05, 0.64, BLECH); blech.kasten(0.75, y + 1.85, q + s * 0.08, 0.14, 0.2, 0.14, C(0xc9c3a5));
        for (let e = 0; e < 7; e++) blech.balken([-k.l / 2 - 0.12, y + 0.35 + e * 0.32, -0.2], [-k.l / 2 - 0.12, y + 0.35 + e * 0.32, 0.2], 0.03, ROSTIG); for (const z of [-0.2, 0.2]) blech.balken([-k.l / 2 - 0.12, y + 0.1, z], [-k.l / 2 - 0.12, y + k.h + 0.1, z], 0.035, ROSTIG);   // Steigeisen an der Stirnseite
      } else for (const s of [1, -1]) {   // Lamellengitter und kleines Fenster
        const q = s * (k.b / 2 + 0.02); blech.kasten(-0.9, y + 0.75, q, 1.1, 0.85, 0.03, DUNKEL); for (let e = 0; e < 7; e++) blech.balken([-1.45, y + 0.8 + e * 0.12, q + s * 0.03], [-0.35, y + 0.8 + e * 0.12, q + s * 0.03], 0.05, mal(BLECH, 0.9));
        blech.kasten(1, y + 1.05, q, 0.7, 0.55, 0.03, DUNKEL); for (const e of [-0.35, 0, 0.35]) blech.balken([1 + e, y + 1.05, q + s * 0.02], [1 + e, y + 1.6, q + s * 0.02], 0.035, RAHMEN);
      }
    } else if (k.art === 2) {   // Schacht: gemauert, Schlitze oben, Betonplatte auf Stützen
      const h = k.h - 0.09, z = zuf(D.nr + i) < 0.55 ? ZIEGEL : mal(F, 0.9); beton.kasten(0, y, 0, k.l, h - 0.24, k.b, z, DUNKEL); for (const a of [-1, 0, 1]) for (const b of [-1, 1]) beton.kasten(a * (k.l / 2 - 0.09), y + h - 0.24, b * (k.b / 2 - 0.08), 0.16, 0.24, 0.14, z);
      beton.kasten(0, y + h, 0, k.l + 0.22, 0.09, k.b + 0.22, DECKEL, mal(DECKEL, 0.7)); beton.kasten(0, y, 0, k.l + 0.05, 0.22, k.b + 0.05, C(0x2f2f30));
    } else { blech.zylinder(0, y, 0, 0.17, k.h - 0.22, mal(BLECH, 0.95), 10); blech.zylinder(0, y + k.h - 0.24, 0, 0.3, 0.06, BLECH, 12); blech.zylinder(0, y + k.h - 0.18, 0, 0.3, 0.16, BLECH, 12, 0.06); beton.kasten(0, y, 0, 0.55, 0.12, 0.55, DECKEL); }
  });
  // Gemeinschaftsantennen: Rohr mit Querträgern und Stäben, Abspannung
  D.masten.forEach((m, i) => {
    const y0 = y + m.fuss, w2 = zuf(D.nr * 7 + i) * Math.PI; antennen.lage(m.x, m.z, w2); antennen.balken([0, y0 - 0.02, 0], [0, y0 + m.h, 0], 0.05, MAST);
    for (const [a, l, st] of [[m.h - 0.12, 1.5, 7], [m.h * 0.68, 1.05, 5]]) { antennen.balken([-l / 2, y0 + a, 0], [l / 2, y0 + a, 0], 0.028, MAST); for (let e = 0; e < st; e++) { const u = -l / 2 + l * (e + 0.5) / st, b = 0.32 - e * 0.025; antennen.balken([u, y0 + a, -b], [u, y0 + a, b], 0.014, MAST); } }
  });
}
// Türblatt aus Stahl: Mitte u, Unterkante y, Wandebene v, Seite s (nach außen)
function tuerblatt(b, u, y, v, s, farbe) {
  b.kasten(u, y - 0.04, v + s * 0.02, 1.08, 2.1, 0.06, RAHMEN); b.kasten(u, y, v + s * 0.045, 0.94, 2.0, 0.05, farbe);
  for (const h of [0.35, 1.65]) b.kasten(u, y + h, v + s * 0.075, 0.9, 0.07, 0.02, mal(farbe, 0.8)); b.balken([u + 0.36, y + 0.96, v + s * 0.12], [u + 0.36, y + 1.16, v + s * 0.12], 0.03, DUNKEL); b.kasten(u + 0.36, y + 0.88, v + s * 0.075, 0.09, 0.36, 0.02, DUNKEL);
}
// Türen im 1. Obergeschoss samt Schild „Ausgang aufs Dach“
function tueren(blech, schild, H) {
  for (const D of H.liste) {
    const T = D.tuer, w = Math.atan2(-T.nz, T.nx); blech.lage(T.x, T.z, w); schild.lage(T.x, T.z, w);   // lokal: u entlang der Wand, v = in den Raum
    tuerblatt(blech, 0, D.yo + 0.05, 0, 1, TUER[(D.nr + 1) % 3]);
    const a = [-0.42, D.yo + 2.12, 0.03], b = [0.42, D.yo + 2.12, 0.03], c = [0.42, D.yo + 2.36, 0.03], d = [-0.42, D.yo + 2.36, 0.03], W = [1, 1, 1]; schild.dreieck(a, b, c, W); schild.uv.push(1, 0, 0, 0, 0, 1); schild.dreieck(a, c, d, W); schild.uv.push(1, 0, 0, 1, 1, 1);
  }
}
function schildBild() {
  const l = document.createElement('canvas'); l.width = 512; l.height = 146; const g = l.getContext('2d'); g.fillStyle = '#1f6b3a'; g.fillRect(0, 0, 512, 146); g.strokeStyle = '#e9efe6'; g.lineWidth = 7; g.strokeRect(9, 9, 494, 128);
  g.fillStyle = '#eef3ea'; g.font = 'bold 56px "DejaVu Sans Condensed", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('ВЫХОД', 215, 50, 380); g.fillText('НА КРЫШУ', 215, 104, 380); g.font = 'bold 96px "DejaVu Sans", Arial, sans-serif'; g.fillText('↑', 452, 72);
  const t = new THREE.CanvasTexture(l); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Dachbahnen: Asphaltbild grau getönt, Nähte alle 1 m quer zur Bahn, glänzende Teerstreifen, Flicken und Wasserflecken
function hautStoff() {
  const t = new THREE.TextureLoader().load(TEXTUREN + 'strasse_alt_c.webp'); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, map: t, roughness: 0.92, side: THREE.DoubleSide, color: new THREE.Color(0.72, 0.72, 0.74) }); t.repeat.set(1 / 5, 1 / 5);
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vHd;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vHd = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec2 vHd; float hdH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hdN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hdH(i), hdH(i + vec2(1, 0)), f.x), mix(hdH(i + vec2(0, 1)), hdH(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
 { float bahn = floor(vHd.y), ton = hdH(vec2(bahn, 3.0)), wl = (hdN(vHd * 1.3) - 0.5) * 0.10, naht = abs(fract(vHd.y + wl * 0.4) - 0.5) * 2.0, stoss = abs(fract((vHd.x + ton * 9.0) / 10.0) - 0.5) * 20.0;
   float w = fwidth(vHd.y) * 2.0 + 0.001, g = max(smoothstep(0.90 - w, 0.97 + w, naht), smoothstep(9.90 - w, 9.96 + w, stoss)) * (1.0 - smoothstep(0.25, 0.6, w));
   float fleck = smoothstep(0.55, 0.75, hdN(vHd * 0.23 + 7.0)), pf = smoothstep(0.62, 0.70, hdN(vHd * 0.16 + 31.0)), rand = pf * (1.0 - smoothstep(0.70, 0.76, hdN(vHd * 0.16 + 31.0)));
   vec2 fz = floor(vHd / vec2(3.7, 2.3)); float fl = step(0.90, hdH(fz + 17.0)); vec2 fr = fract(vHd / vec2(3.7, 2.3)); fl *= step(0.15, fr.x) * step(fr.x, 0.62) * step(0.2, fr.y) * step(fr.y, 0.75);
   diffuseColor.rgb *= mix(1.0, 0.82 + 0.36 * ton, 0.7) * mix(1.0, 0.45, g) * mix(1.0, 1.22, fleck * 0.6) * mix(1.0, 0.72, pf) * mix(vec3(1.0), vec3(1.35, 1.28, 1.12), rand) * mix(1.0, 0.55, fl); }`);
  };
  m.customProgramCacheKey = () => 'hochdach'; return m;
}

export async function hochdachZeichnen(scene, daten) {
  const H = daten.kollision?.hoch; if (!H) return null; const t0 = performance.now(), felder = new Map(), gruppe = new THREE.Group(); gruppe.name = 'hochdach';
  const stoff = (feld, m, st, rau, metall) => { const s = texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rau, metalness: metall, side: THREE.DoubleSide }), feld, m, st); schnittAnwenden(s); return s; };
  const mB = stoff(SP.beton, 2.6, 0.55, 0.94, 0), mS = stoff(SP.lack, 1.3, 0.8, 0.6, 0.2), mH = hautStoff(); schnittAnwenden(mH);
  for (const D of H.liste) {
    const cx = (D.bbox[0] + D.bbox[2]) / 2, cz = (D.bbox[1] + D.bbox[3]) / 2, key = Math.floor(cx / FELD) + ',' + Math.floor(cz / FELD);
    let N = felder.get(key); if (!N) felder.set(key, N = { haut: new Bau(true), beton: new Bau(), blech: new Bau(), antennen: new Bau(), orte: [] }); dach(D, N); N.orte.push([cx, cz]);
    await new Promise(r => setTimeout(r));
  }
  const antennen = [];
  for (const N of felder.values()) {
    for (const [b, m, n] of [[N.haut, mH, 'dachhaut'], [N.beton, mB, 'dachbeton'], [N.blech, mS, 'dachblech'], [N.antennen, mS, 'antennen']]) { const q = b.netz(m, n); if (!q) continue; gruppe.add(q); if (n === 'antennen') antennen.push([q, N.orte]); if (n === 'dachhaut') q.castShadow = false; }
  }
  const tb = new Bau(), ts = new Bau(true); tueren(tb, ts, H); const tn = tb.netz(mS, 'dachtueren'), sn = ts.netz(new THREE.MeshStandardMaterial({ map: schildBild(), roughness: 0.6, side: THREE.DoubleSide }), 'dachschilder'); tn.castShadow = sn.castShadow = false; gruppe.add(tn, sn);
  scene.add(schneeAuf(gruppe)); let n = 0; gruppe.traverse(m => { if (m.isMesh) n += m.geometry.attributes.position.count / 3; });
  const bild = { gruppe, aktualisieren(x, z, eb) { for (const [q, orte] of antennen) q.visible = orte.some(o => Math.hypot(o[0] - x, o[1] - z) < NAH_ANTENNE); tn.visible = sn.visible = eb === 1; } };
  bild.aktualisieren(0, 0, 0); console.log(`[hochdach] ${H.liste.length} Dächer, ${Math.round(performance.now() - t0)} ms, ${Math.round(n)} Dreiecke`); return bild;
}
