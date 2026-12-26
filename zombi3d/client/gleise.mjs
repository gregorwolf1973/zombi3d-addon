// 13.12.2026 Industriegleis Geretsried (stillgelegt, rostig): Schotterbett mit Holzschwellen und Unkraut als eine flache Bandfläche (Textur, durchsichtiger
// Rand), darauf zwei rostige Schienen (Kopf + zwei Flanken). An Bahnübergängen (gemeinsam/strassenausstattung.mjs: bahnuebergaenge) kein Bett, sondern
// Betonplatten in der Fahrbahn mit bündigen Schienen und dunklen Spurrillen. Linien: ausstattung.json „gleise“ (tools/gleise_bauen.py, OSM), geglättet
// wie die Schilder-Rechnung. Gezeichnet in Feldern (GLEIS.feld m) für das Wegschneiden außerhalb der Sicht; nichts davon ist Hindernis.
import * as THREE from 'three';
import { netzHoehe } from './graben.mjs';
import { gleisLinie, BUE } from '../gemeinsam/strassenausstattung.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)
import { schneeAuf } from './schnee.mjs';   // 26.12. Wetrowsk

// 24.12. Gregor: „Gleise sind zu hoch gezeichnet“ (Schienenkopf 24 cm über dem Gelände): Das stillgelegte Gleis liegt eingesunken im Schotter, die Schiene schaut 7 cm heraus,
// das Bett liegt 2–4 cm über dem Gelände. Damit das Gelände trotzdem nicht durchsticht, ist es feiner unterteilt (1 m längs, vier Streifen quer).
export const GLEIS = { spur: 1.435, kopf: 0.07, hoehe: 0.07, bett: BUE.gleisB, schritt: 1, ueber: 0.02, wulst: 0.02, feld: 250, platteRand: 1.2, schwelle: 0.65 };
const TEX_L = GLEIS.schwelle * 4;   // Länge eines Texturfelds längs des Gleises (4 Schwellen)

function bettTextur() {
  const PX = 96, c = document.createElement('canvas'); c.width = Math.round(GLEIS.bett * PX); c.height = Math.round(TEX_L * PX);   // x quer, y längs
  const g = c.getContext('2d'), W = c.width, H = c.height, m = v => v * PX, mitte = W / 2, r = (a, b) => a + Math.random() * (b - a);
  // Schotter: graubraun, zum Rand ausgefranst (durchsichtig), unter den Schienen Roststaub
  for (let y = 0; y < H; y += 2) { const rand = m(0.12) + Math.sin(y * 0.11) * 6 + r(-5, 5); g.fillStyle = '#7d766b'; g.fillRect(rand, y, W - 2 * rand, 2); }
  for (let i = 0; i < 9000; i++) { const x = r(m(0.15), W - m(0.15)), y = r(0, H); g.fillStyle = ['#8d867a', '#6b645a', '#9a9387', '#5c564e', '#a39c90'][i % 5]; g.fillRect(x, y, r(2, 5), r(2, 4)); }
  for (const s of [-1, 1]) { const gr = g.createLinearGradient(mitte + s * m(GLEIS.spur / 2) - m(0.35), 0, mitte + s * m(GLEIS.spur / 2) + m(0.35), 0); gr.addColorStop(0, 'rgba(110,60,30,0)'); gr.addColorStop(0.5, 'rgba(110,60,30,0.45)'); gr.addColorStop(1, 'rgba(110,60,30,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
  // Holzschwellen 2,6 × 0,26 m, verwittert
  for (let k = 0; k < 4; k++) {
    const y = m((k + 0.5) * GLEIS.schwelle) - m(0.13), x0 = mitte - m(1.3) + r(-3, 3);
    g.fillStyle = '#4a3b2c'; g.fillRect(x0, y, m(2.6), m(0.26));
    for (let i = 0; i < 14; i++) { g.fillStyle = i % 2 ? 'rgba(30,22,15,0.5)' : 'rgba(110,95,75,0.35)'; g.fillRect(x0, y + r(2, m(0.26) - 2), m(2.6), 1.5); }
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x0, y + m(0.26), m(2.6), 3);
    for (const s of [-1, 1]) { g.fillStyle = '#3a2a20'; g.fillRect(mitte + s * m(GLEIS.spur / 2) - m(0.09), y + 3, m(0.18), m(0.26) - 6); }   // Rippenplatten
  }
  // Unkraut: Grasbüschel zwischen den Schwellen und am Rand
  for (let i = 0; i < 160; i++) {
    const x = Math.random() < 0.6 ? mitte + r(-m(1.4), m(1.4)) : (Math.random() < 0.5 ? r(m(0.15), m(0.5)) : r(W - m(0.5), W - m(0.15))), y = r(0, H);
    g.strokeStyle = ['#5d7a32', '#6f8a3c', '#4d6528', '#8a8f45'][i % 4]; g.lineWidth = 1.6;
    for (let j = 0; j < 7; j++) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + r(-8, 8), y + r(-9, 9)); g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function platteTextur() {   // Betonplatten im Übergang: helle Fugen alle 1,2 m
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#77756f'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1600; i++) { g.fillStyle = ['#6c6a64', '#827f78', '#5f5d58'][i % 3]; g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2); }
  g.fillStyle = '#3c3b38'; g.fillRect(0, 0, 128, 3);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Linie in Abständen von höchstens GLEIS.schritt m abtasten: [{ x, z, s (Weg), tx, tz }]
function abtasten(p) {
  const out = []; let weg = 0;
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l = Math.hypot(dx, dz); if (l < 1e-4) continue;
    const n = Math.max(1, Math.ceil(l / GLEIS.schritt));
    for (let k = 0; k < n; k++) out.push({ x: ax + dx * k / n, z: az + dz * k / n, s: weg + l * k / n, tx: dx / l, tz: dz / l });
    weg += l;
  }
  const L = out[out.length - 1]; if (L) { const l = Math.hypot(p[p.length - 2] - L.x, p[p.length - 1] - L.z); out.push({ x: p[p.length - 2], z: p[p.length - 1], s: L.s + l, tx: L.tx, tz: L.tz }); }
  for (let i = 1; i + 1 < out.length; i++) { const a = out[i - 1], b = out[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; out[i].tx = dx / l; out[i].tz = dz / l; }   // Richtung gemittelt (glatte Kanten)
  return out;
}

class Bau {   // nicht indizierte Dreiecke mit UV
  constructor() { this.p = []; this.uv = []; }
  vier(a, b, c, d, ua, ub, uc, ud) { for (const [q, u] of [[a, ua], [b, ub], [c, uc], [a, ua], [c, uc], [d, ud]]) { this.p.push(q[0], q[1], q[2]); this.uv.push(u[0], u[1]); } }
  netz(mat, name) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals(); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.name = name; m.receiveShadow = true; return m;
  }
}

// gleise: ausstattung.json „gleise“; bue: ausstattungRechnen(...).bue
export function gleiseZeichnen(scene, gelaende, gleise, bue = []) {
  if (!gleise?.length || !gelaende) return null;
  const h = netzHoehe(gelaende), gruppe = new THREE.Group(); gruppe.name = 'gleise';
  const D = THREE.DoubleSide;   // Umlaufsinn egal: three.js dreht die Normale der Rückseite
  const mat = {
    bett: new THREE.MeshStandardMaterial({ map: bettTextur(), alphaTest: 0.5, side: D, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    platte: new THREE.MeshStandardMaterial({ map: platteTextur(), side: D, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
    rost: texturieren(new THREE.MeshStandardMaterial({ color: 0x6a3d24, side: D, roughness: 0.85, metalness: 0.35 }), SP.rost, 0.6, 0.8),
    kopf: texturieren(new THREE.MeshStandardMaterial({ color: 0x7d4a2c, side: D, roughness: 0.7, metalness: 0.45 }), SP.rost, 0.5, 0.5),
    rille: new THREE.MeshStandardMaterial({ color: 0x1c1b1a, side: D, roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
  };
  // Bahnübergang an Stelle (x, z)? → halbe Länge der Platte längs des Gleises (Fahrbahn schräg gekreuzt: länger)
  const imUebergang = (x, z) => bue.some(b => { const sin = Math.abs(b.gx * b.uz - b.gz * b.ux) || 0.3, halb = (b.b / 2) / Math.max(0.3, sin) + GLEIS.platteRand; return Math.hypot(x - b.x, z - b.z) < halb; });
  // 26.12. je Feld ein Netz über alle Gleise statt je Gleisstück drei: Die 172 kurzen Stücke am Bahnhof in Wetrowsk brauchten 357 Zeichenaufrufe, ein Drittel des ganzen Bildes
  const felder = new Map(), feldVon = (x, z) => { const s = Math.floor(x / GLEIS.feld) + ':' + Math.floor(z / GLEIS.feld); let f = felder.get(s); if (!f) felder.set(s, f = { bett: new Bau(), platte: new Bau(), rost: new Bau(), kopf: new Bau(), rille: new Bau() }); return f; };
  for (const roh of gleise) {
    const P = abtasten(gleisLinie(roh)); if (P.length < 2) continue;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], ma = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, ue = imUebergang(ma.x, ma.z), bau = feldVon(ma.x, ma.z);
      const quer = (q, d) => [q.x - q.tz * d, q.z + q.tx * d];   // d > 0: links der Fahrtrichtung
      const ya = (x, z) => h(x, z);
      if (!ue) {   // Bett: vier Streifen mit eigener Höhe, damit es auf Böschungen nicht schwebt
        const B = GLEIS.bett / 2, va = a.s / TEX_L, vb = b.s / TEX_L, hoch = d => GLEIS.ueber + (Math.abs(d) < B - 0.01 ? GLEIS.wulst : 0);
        for (const [d0, d1] of [[B, B / 2], [B / 2, 0], [0, -B / 2], [-B / 2, -B]]) {
          const u0 = 0.5 - d0 / GLEIS.bett, u1 = 0.5 - d1 / GLEIS.bett;
          const [ax0, az0] = quer(a, d0), [ax1, az1] = quer(a, d1), [bx1, bz1] = quer(b, d1), [bx0, bz0] = quer(b, d0);
          bau.bett.vier([ax0, ya(ax0, az0) + hoch(d0), az0], [ax1, ya(ax1, az1) + hoch(d1), az1], [bx1, ya(bx1, bz1) + hoch(d1), bz1], [bx0, ya(bx0, bz0) + hoch(d0), bz0], [u0, va], [u1, va], [u1, vb], [u0, vb]);
        }
      } else {     // Betonplatten zwischen und neben den Schienen
        const B = GLEIS.spur / 2 + 0.6;
        const [ax0, az0] = quer(a, B), [ax1, az1] = quer(a, -B), [bx1, bz1] = quer(b, -B), [bx0, bz0] = quer(b, B);
        bau.platte.vier([ax0, ya(ax0, az0) + 0.02, az0], [ax1, ya(ax1, az1) + 0.02, az1], [bx1, ya(bx1, bz1) + 0.02, bz1], [bx0, ya(bx0, bz0) + 0.02, bz0], [0, a.s / 1.2], [B * 2 / 1.2, a.s / 1.2], [B * 2 / 1.2, b.s / 1.2], [0, b.s / 1.2]);
      }
      // Schienen: Kopf oben, Flanken innen/außen; im Übergang bündig mit Spurrille innen
      for (const seite of [1, -1]) {
        const m0 = seite * GLEIS.spur / 2, k = GLEIS.kopf / 2;
        const [aix, aiz] = quer(a, m0 - k), [aox, aoz] = quer(a, m0 + k), [bix, biz] = quer(b, m0 - k), [box, boz] = quer(b, m0 + k);
        const ha = ya((aix + aox) / 2, (aiz + aoz) / 2), hb = ya((bix + box) / 2, (biz + boz) / 2);
        if (ue) {
          const ta = ha + 0.03, tb = hb + 0.03;
          bau.kopf.vier([aix, ta, aiz], [bix, tb, biz], [box, tb, boz], [aox, ta, aoz], [0, 0], [0, 1], [1, 1], [1, 0]);
          const [rax, raz] = quer(a, m0 - seite * (k + 0.06)), [rbx, rbz] = quer(b, m0 - seite * (k + 0.06)), [sax, saz] = quer(a, m0 - seite * k), [sbx, sbz] = quer(b, m0 - seite * k);
          bau.rille.vier([rax, ha + 0.028, raz], [rbx, hb + 0.028, rbz], [sbx, hb + 0.028, sbz], [sax, ha + 0.028, saz], [0, 0], [0, 1], [1, 1], [1, 0]);
          continue;
        }
        const ta = ha + GLEIS.ueber + GLEIS.wulst + GLEIS.hoehe, tb = hb + GLEIS.ueber + GLEIS.wulst + GLEIS.hoehe, fa = ha + GLEIS.ueber, fb = hb + GLEIS.ueber;
        bau.kopf.vier([aix, ta, aiz], [bix, tb, biz], [box, tb, boz], [aox, ta, aoz], [0, 0], [0, 1], [1, 1], [1, 0]);
        bau.rost.vier([aox, fa, aoz], [aox, ta, aoz], [box, tb, boz], [box, fb, boz], [0, 0], [0, 1], [1, 1], [1, 0]);
        bau.rost.vier([bix, fb, biz], [bix, tb, biz], [aix, ta, aiz], [aix, fa, aiz], [0, 0], [0, 1], [1, 1], [1, 0]);
      }
    }
  }
  for (const f of felder.values()) for (const [b, m, n] of [[f.bett, mat.bett, 'gleisbett'], [f.platte, mat.platte, 'gleisplatte'], [f.rost, mat.rost, 'schiene'], [f.kopf, mat.kopf, 'schienenkopf'], [f.rille, mat.rille, 'spurrille']]) { const netz = b.netz(m, n); if (netz) gruppe.add(netz); }
  scene.add(schneeAuf(gruppe, { menge: 0.86, seite: 0.2 }));
  return { gruppe, dreiecke: gruppe.children.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0) };
}
