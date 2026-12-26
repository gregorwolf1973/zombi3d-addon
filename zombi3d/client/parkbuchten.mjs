// 13.12. Paket C1: Längsparkbuchten zeichnen (Lage: gemeinsam/parkbuchten.mjs). Ein Netz für alle Buchten (dem Gelände folgend, knapp über dem Boden wie die
// Gullys), eins für Baumscheiben, eins für Granitrinne und Randsteine. Rein sichtbar: keine Kollision, Fahrzeuge fahren darüber.
// 16.12. Gregor: „die Parkplätze … gehen auch schöner“ – Verbundpflaster, Rinne und Randsteine aus Fotos mit Relief (tools/parkbucht_bauen.mjs), Schmutz, Reifenspuren, Ölflecken.
import { lochAus } from './erdwerke.mjs';
import * as THREE from 'three';
import { Bau } from './strassenausstattung.mjs';
import { SPAREN } from './sparen.mjs';
import { BUCHT } from '../gemeinsam/parkbuchten.mjs';
import { hash01 } from '../gemeinsam/front.mjs';

const BILD = 2.2, ERDE = 1.6;   // m je Bild
function textur(name, farbe) {
  const t = new THREE.TextureLoader().load('welt/texturen/' + name); if (farbe) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = SPAREN ? 4 : 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const RAUSCHEN = `
float pbH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pbN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pbH(i), pbH(i + vec2(1, 0)), f.x), mix(pbH(i + vec2(0, 1)), pbH(i + vec2(1, 1)), f.x), f.y); }
`;
// Schmutz auf dem Pflaster: aOrt = (längs, quer in m von der Buchtmitte, Zufallszahl der Bucht)
function schmutzig(mat) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aOrt; varying vec3 vOrt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrt = aOrt;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOrt;' + RAUSCHEN).replace('#include <map_fragment>', `#include <map_fragment>
  { vec2 q = vOrt.xy + vOrt.z * 37.0; float grob = pbN(q * 0.9) * 0.6 + pbN(q * 3.3) * 0.4, fein = pbN(q * 14.0);
    diffuseColor.rgb *= mix(0.74, 1.14, grob) * mix(0.93, 1.05, fein);
    float spur = smoothstep(0.17, 0.05, abs(abs(vOrt.y) - 0.74)) * smoothstep(2.8, 1.6, abs(vOrt.x)); diffuseColor.rgb *= 1.0 - 0.2 * spur * smoothstep(0.25, 0.7, grob);
    vec2 o = vOrt.xy - vec2(vOrt.z > 0.5 ? 1.5 : -1.5, (fract(vOrt.z * 7.0) - 0.5) * 0.5); float gr = 0.12 + 0.3 * fract(vOrt.z * 13.0), oel = smoothstep(gr, gr * 0.45, length(o) + (pbN(q * 7.0) - 0.5) * 0.28);
    if (fract(vOrt.z * 5.0) > 0.35) diffuseColor.rgb *= 1.0 - 0.55 * oel;
    float randM = smoothstep(0.55, 1.0, abs(vOrt.y)) * smoothstep(0.45, 0.75, pbN(q * 2.2)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.84, 0.6), randM * 0.6); }`);
  };
  mat.customProgramCacheKey = () => 'parkbucht'; return mat;
}

export class ParkbuchtenDarstellung {
  constructor({ scene, daten, pb }) {
    this.netze = []; if (!pb?.buchten.length) return;
    const hoehe = (x, z) => daten.gelaende.hoeheAn(x, z, 0), boden = new Bau(true), mulch = new Bau(true), rand = new Bau(true), auf = 0.03;
    // flaches Band längs (tx, tz) um (x, z): Länge l, Tiefe b; uv(u, s, px, pz) → Bildstelle, f = drei Werte je Ecke
    const band = (x, z, tx, tz, l, b, bau, uv, f, hoch = 0) => {
      const qx = -tz, qz = tx, n = Math.max(1, Math.ceil(l / 1.4)), reihe = [];
      for (let i = 0; i <= n; i++) {
        const u = -l / 2 + l * i / n;
        reihe.push([-1, 1].map(s => { const px = x + tx * u + qx * s * b / 2, pz = z + tz * u + qz * s * b / 2; return bau.ecke(px, hoehe(px, pz) + auf + hoch, pz, 0, 1, 0, ...uv(u, s, px, pz), f(u, s)); }));
      }
      for (let i = 0; i < n; i++) bau.viereck(reihe[i][0], reihe[i][1], reihe[i + 1][1], reihe[i + 1][0]);
    };
    // Reihe Randsteine (je rund 1,1 m, eigener Helligkeitswert), Breite b, Oberkante h über dem Pflaster, dem Gelände folgend
    const steine = (x, z, tx, tz, l, b, h) => {
      const qx = -tz, qz = tx, n = Math.max(1, Math.round(l / 1.1));
      for (let i = 0; i < n; i++) {
        const z0 = hash01(x * 3 + i, z * 3 - i, 5), f = Array(3).fill(0.84 + 0.2 * z0), u0 = Math.floor(z0 * 2) / 2, E = [0, 1].map(e => { const u = -l / 2 + l * (i + e) / n, mx = x + tx * u, mz = z + tz * u; return { mx, mz, y: hoehe(mx, mz) + auf }; });
        const eck = (e, s, oben, v, nx, ny, nz, us = e * 0.5) => { const p = E[e], px = p.mx + qx * s * b / 2, pz = p.mz + qz * s * b / 2; return rand.ecke(px, oben ? p.y + h : p.y - 0.12, pz, nx, ny, nz, u0 + us, v, f); };
        rand.viereck(eck(0, -1, 1, 0.02, 0, 1, 0), eck(0, 1, 1, 0.48, 0, 1, 0), eck(1, 1, 1, 0.48, 0, 1, 0), eck(1, -1, 1, 0.02, 0, 1, 0));
        rand.viereck(eck(0, 1, 1, 0.45, qx, 0, qz), eck(0, 1, 0, 0.06, qx, 0, qz), eck(1, 1, 0, 0.06, qx, 0, qz), eck(1, 1, 1, 0.45, qx, 0, qz));
        rand.viereck(eck(1, -1, 1, 0.45, -qx, 0, -qz), eck(1, -1, 0, 0.06, -qx, 0, -qz), eck(0, -1, 0, 0.06, -qx, 0, -qz), eck(0, -1, 1, 0.45, -qx, 0, -qz));
        for (const [e, r] of [[0, -1], [1, 1]]) if (h > 0.03 && (e ? i === n - 1 : i === 0)) { const k = [[-r, 1], [-r, 0], [r, 0], [r, 1]].map(([s, o]) => eck(e, -s, o, o ? 0.45 : 0.06, tx * r, 0, tz * r, 0.2 + s * 0.05)); rand.viereck(...k); }   // Stirnseiten
      }
    };
    const R = BUCHT.rinne, B = BUCHT.b, WEISS = () => [1, 1, 1];
    const rinne = (o, l) => { const qx = -o.tz * (o.s ?? 1), qz = o.tx * (o.s ?? 1), v0 = hash01(o.x, o.z, 3); band(o.x - qx * (B / 2 + R / 2), o.z - qz * (B / 2 + R / 2), o.tx, o.tz, l, R, rand, (u, s) => [v0 + u / BILD, s < 0 ? 0.51 : 0.99], WEISS, 0.004); };
    for (const b of pb.buchten) {
      const z0 = hash01(b.x, b.z, 4), qx = -b.tz * b.s, qz = b.tx * b.s;   // q: von der Fahrbahn weg
      band(b.x, b.z, b.tx, b.tz, BUCHT.l, B, boden, (u, s, px, pz) => [(px * b.tx + pz * b.tz) / BILD, (-px * b.tz + pz * b.tx) / BILD], (u, s) => [u, s * B / 2, z0]);   // das Pflaster läuft über die Buchten einer Gruppe weiter
      for (const e of [-1, 1]) steine(b.x + b.tx * e * (BUCHT.l / 2 - 0.05), b.z + b.tz * e * (BUCHT.l / 2 - 0.05), -b.tz, b.tx, B, 0.1, 0.008);   // Trennsteine, fast bündig
      steine(b.x + qx * (B / 2 + 0.04), b.z + qz * (B / 2 + 0.04), b.tx, b.tz, BUCHT.l, 0.1, 0.05);   // Randstein zum Gehweg
      rinne(b, BUCHT.l);
    }
    for (const i of pb.inseln) {
      band(i.x, i.z, i.tx, i.tz, BUCHT.insel - 0.2, B - 0.2, mulch, (u, s, px, pz) => [px / ERDE, pz / ERDE], WEISS, 0.02);
      const qx = -i.tz, qz = i.tx;   // Bordsteine rundum, 10 cm hoch
      for (const e of [-1, 1]) { steine(i.x + i.tx * e * (BUCHT.insel / 2 - 0.06), i.z + i.tz * e * (BUCHT.insel / 2 - 0.06), qx, qz, B, 0.12, 0.1); steine(i.x + qx * e * (B / 2 - 0.06), i.z + qz * e * (B / 2 - 0.06), i.tx, i.tz, BUCHT.insel - 0.24, 0.12, 0.1); }
      const nb = pb.buchten.find(b => Math.hypot(b.x - i.x, b.z - i.z) < BUCHT.l && Math.abs(b.tx * i.tx + b.tz * i.tz) > 0.9); if (nb) rinne({ ...i, s: nb.s * Math.sign(nb.tx * i.tx + nb.tz * i.tz) }, BUCHT.insel);   // Rinne läuft an der Baumscheibe durch
    }
    const relief = (name, k) => (SPAREN ? {} : { normalMap: textur(name, false), normalScale: new THREE.Vector2(k, k) }), tiefer = n => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n });
    const matBoden = lochAus(schmutzig(new THREE.MeshStandardMaterial({ map: textur('parkbucht_c.webp', true), ...relief('parkbucht_n.webp', 1.1), roughness: 0.92, ...tiefer(2) })));
    const matMulch = lochAus(new THREE.MeshStandardMaterial({ map: textur('baumscheibe_c.webp', true), vertexColors: true, roughness: 1, ...tiefer(2) }));
    const matRand = lochAus(new THREE.MeshStandardMaterial({ map: textur('parkrand_c.webp', true), ...relief('parkrand_n.webp', 1), vertexColors: true, roughness: 0.88, ...tiefer(3) }));
    for (const [bau, mat, name] of [[boden, matBoden, 'parkbuchten'], [mulch, matMulch, 'baumscheiben'], [rand, matRand, 'parkbuchtenRand']]) {
      if (!bau.i.length) continue; const g = bau.geometrie(); if (bau === boden) { g.setAttribute('aOrt', g.attributes.color); g.deleteAttribute('color'); }
      const n = new THREE.Mesh(g, mat); n.name = name; n.receiveShadow = true; n.renderOrder = 1; scene.add(n); this.netze.push(n);
    }
  }
}
