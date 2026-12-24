// 20.12. Gregor (Bilder Schützengraben, Sandsäcke): „Gräben teils befestigt (Holzwände) und teils mit Sandsäcken verstärkt … Sandsackwälle im Verbund
// 2–3 Reihen dicht verlegen. Textur Jutesack dicht, fein.“ – je Grabenseite abschnittsweise (11 m) Holzverbau (echte Bohlen + Pfosten, client/grabenholz.mjs),
// Sandsackwand (Läufer, Fugen versetzt, bündig in der Wand) oder blanke Erde; an Kampf- und MG-Ständen vorn eine Brustwehr aus Säcken.
// Säcke: wenige vorgeformte Formen (client/sandsack.mjs) als InstancedMesh je 32-m-Feld, nah fein, ab 28 m grob, ab 110 m aus.
import * as THREE from 'three';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { SACK, sackVarianten, juteMaterial, zufall } from './sandsack.mjs';
import { holzwand, holzTextur } from './grabenholz.mjs';

export const VERBAU = { abschnitt: 11, holz: 0.42, sack: 0.62, sackLaenge: 6, feld: 32, fein: 28, weg: 110, lageH: SACK.T * 0.86 };
const hash = (a, b, c) => { const v = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return v - Math.floor(v); };
// Art je Linie, 11-m-Abschnitt und Seite (+1 Feindseite, −1 hinten): 'holz' | 'sack' | 'erde'
export function verbauArt(nr, k, seite) { const h = hash(nr, k, seite); return h < VERBAU.holz ? 'holz' : h < VERBAU.sack ? 'sack' : 'erde'; }

// Wandstücke mit Verbau: { L, s, seite, n, rich, art, a, b, fuss, hoch }. 21.12. auch client/erdwerke.mjs braucht sie, bevor es die Grabenwände zieht (s.sack):
// hinter Sandsäcken wird die Erdwand ausgehoben, sonst stecken die Säcke in der Erde
export function verbauStuecke(ew, nh) {
  const boden = bodenAn(ew, nh), aus = [], seg = ew.T.abschnitte.filter(s => s.linie.pr.holz === true); for (const s of seg) s.sack = null;
  // liegt (x, z) in einem Grabenteil (Sohle + 5 cm)? – dann ragte die Wand dort in den Graben (Knick, Kreuzung)
  const imGraben = (x, z, ich) => ew.T.taschen.some(k => Math.hypot(k.x - x, k.z - z) < k.r + 1.8) || seg.some(s => { if (s === ich) return false; const dx = x - s.a[0], dz = z - s.a[1], t = Math.max(0, Math.min(s.L, dx * s.u[0] + dz * s.u[1]));
    return Math.hypot(dx - s.u[0] * t, dz - s.u[1] * t) < s.linie.pr.oben - 0.05; });
  for (const L of ew.T.linien) {
    if (L.pr.holz !== true) continue;   // nur Schützen- und Verbindungsgräben
    const pr = L.pr, rampe = pr.rampe ?? 3;
    for (const s of L.abschnitte) {
      for (const seite of [1, -1]) {
        const n = [s.n[0] * seite, s.n[1] * seite], rich = Math.atan2(s.u[1], s.u[0]);
        // Stücke dieses Abschnitts je 11-m-Feld (globale Lauflänge T), 0,6 m Abstand zu den Knicken, nicht in den Rampen
        const von = Math.max(0.6, rampe - s.t0), bis = Math.min(s.L - 0.6, L.lang - rampe - s.t0); if (bis - von < 1) continue;
        for (let k = Math.floor((s.t0 + von) / VERBAU.abschnitt); k * VERBAU.abschnitt < s.t0 + bis; k++) {
          const art = verbauArt(L.nr, k, seite); if (art === 'erde') continue;
          let a = Math.max(von, k * VERBAU.abschnitt - s.t0 + 0.15), b = Math.min(bis, (k + 1) * VERBAU.abschnitt - s.t0 - 0.15);
          if (art === 'sack') { const m = (a + b) / 2; a = Math.max(a, m - VERBAU.sackLaenge / 2); b = Math.min(b, m + VERBAU.sackLaenge / 2); }
          if (b - a < 1) continue;
          // nur der längste Lauf, dessen Wandfuß und -krone frei von anderen Grabenteilen sind (Schritte 0,25 m)
          { let best = null, von2 = null; for (let t = a; t <= b + 1e-6; t += 0.25) {
              const frei = [pr.sohle + 0.08, pr.oben + 0.1].every(q => !imGraben(s.a[0] + s.u[0] * t + n[0] * q, s.a[1] + s.u[1] * t + n[1] * q, s));
              if (frei && von2 === null) von2 = t; if ((!frei || t + 0.25 > b + 1e-6) && von2 !== null) { const e = frei ? t : t - 0.25; if (!best || e - von2 > best[1] - best[0]) best = [von2, e]; von2 = null; } }
            if (!best) continue; [a, b] = best; if (b - a < 1.5) continue; }
          const fuss = t => { const q = pr.sohle, x = s.a[0] + s.u[0] * t + n[0] * q, z = s.a[1] + s.u[1] * t + n[1] * q; return [x, z, boden(x - n[0] * 0.15, z - n[1] * 0.15)]; };
          const [fx, fz, fy] = fuss((a + b) / 2), kx = s.a[0] + s.u[0] * (a + b) / 2 + n[0] * pr.oben, kz = s.a[1] + s.u[1] * (a + b) / 2 + n[1] * pr.oben;
          const hoch = Math.min(pr.tiefe + 0.05, boden(kx + n[0] * 0.05, kz + n[1] * 0.05) - fy); if (!(hoch > 0.8)) continue;
          const st = { L, s, seite, n, rich, art, a, b, fuss, fy, hoch };
          if (art === 'sack') { const Lg = SACK.L * 0.98, z = Math.floor((b - a) / Lg), m = (a + b) / 2; st.a = m - z * Lg / 2; st.b = m + z * Lg / 2; st.zahl = z; (s.sack ??= []).push(st); }   // ganze Säcke, Enden bündig
          aus.push(st);
        }
      }
    }
  }
  return aus;
}
const bodenAn = (ew, nh) => (x, z) => { const o = nh(x, z), h = ew.flaeche(x, z, o).h; return Number.isFinite(h) ? h : o; };

export function grabenVerbau(gruppe, ew, nh, { sparsam = false, stuecke = verbauStuecke(ew, nh) } = {}) {
  const t0 = performance.now(), boden = bodenAn(ew, nh);
  const holzTeile = [], saecke = [];   // saecke: [x, y, z, yaw, neig, ton, laenge]
  const rnd = zufall(20261220);
  for (const { s, seite, n, rich, art, a, b, fuss, fy, hoch, zahl, L } of stuecke) {
    const pr = L.pr;
    if (art === 'holz') {
      // Bohlen liegen an der Wand (Neigung wie die Wand), Start am Wandfuß
      const [x0, z0] = fuss(a), neig = Math.atan2(pr.oben - pr.sohle, hoch);
      holzTeile.push(holzwand({ x: x0 - n[0] * 0.03, z: z0 - n[1] * 0.03, richtung: rich, laenge: b - a, sohle: fy, hoehe: hoch + 0.05, rnd, nach: seite * (s.n[0] * -s.u[1] + s.n[1] * s.u[0] >= 0 ? 1 : -1), neigung: neig }));
    } else if (!sparsam) {
      // Sandsackwand: Läufer im Verbund, jede zweite Lage um eine halbe Sacklänge versetzt (halbe Säcke an den Enden). 21.12. Gregor „die Sandsäcke im Kampfstand sind verschüttet“: vorher
      // ragten sie nur 4 cm aus der Erde und ihre Lage galt für das ganze Stück (Mitte). Jetzt steht die Reihe frei am Rand der Sohle (die bleibt so breit wie vorher), oben 10 cm nach hinten
      // geneigt, die Erdwand dahinter ist ausgehoben (client/erdwerke.mjs); jeder Sack folgt der Sohle und der Grabenkante an seiner Stelle
      const Lg = SACK.L * 0.98, P = (t, q) => [s.a[0] + s.u[0] * t + n[0] * q, s.a[1] + s.u[1] * t + n[1] * q], sohle = t => boden(...P(t, pr.sohle - 0.15)), kante = t => boden(...P(t, pr.oben + 0.05));
      for (let la = 0; la < 20; la++) for (let i = 0; i <= zahl - (la % 2 ? 0 : 1); i++) {
        const halb = la % 2 === 1 && (i === 0 || i === zahl), t = la % 2 ? (i === 0 ? a + Lg / 4 : i === zahl ? b - Lg / 4 : a + i * Lg) : a + (i + 0.5) * Lg;
        const y = sohle(t) + la * VERBAU.lageH, h = kante(t) - sohle(t); if (!(y + SACK.T * 0.5 < kante(t))) continue;
        const [x, z] = P(t, pr.sohle + SACK.B / 2 + 0.1 * Math.min(1, la * VERBAU.lageH / h)), steig = Math.atan((sohle(t + 0.25) - sohle(t - 0.25)) / 0.5);
        saecke.push([x + (rnd() - 0.5) * 0.02, y, z + (rnd() - 0.5) * 0.02, rich + (rnd() - 0.5) * 0.06, steig + (rnd() - 0.5) * 0.04, rnd(), halb ? 0.52 : 1]);
      }
    }
  }
  // Brustwehr vor Kampf-, MG- und Panzerabwehrständen: 2 Säcke tief, 2 Lagen, ~2,6 m breit, auf der Wallkrone. 20.12. Gregor: Enden abgestuft – die untere Lage steht je Ende
  // 0,4 Sacklänge vor der oberen (stabil wie ein echter Sandsackhaufen)
  const BRUST = new Set(['kampf', 'mg', 'pzabw', 'pzabw_wechsel']);
  for (const k of ew.T.taschen) {
    if (!BRUST.has(k.art)) continue;
    const bx = Math.sin(k.blick), bz = Math.cos(k.blick), qx = bz, qz = -bx, d0 = k.r + 0.75, rich = Math.atan2(qz, qx), Lg = SACK.L * 0.98;
    for (let la = 0; la < 2; la++) for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
      const halbL = 1.3 - la * 0.4 * Lg, v = -halbL + Lg / 2 + i * Lg; if (v > halbL - Lg / 2 + 0.01) continue;
      const d = d0 + r * SACK.B * 0.98 - la * 0.04, x = k.x + bx * d + qx * v, z = k.z + bz * d + qz * v;
      const y = boden(x, z) + la * VERBAU.lageH - 0.02; if (!Number.isFinite(y)) continue;
      saecke.push([x, y, z, rich + (rnd() - 0.5) * 0.1, (rnd() - 0.5) * 0.08, rnd()]);
    }
  }
  // Holz: ein Netz je Verbau-Gruppe (Boxen, billig)
  if (holzTeile.length) { const m = new THREE.Mesh(mergeGeometries(holzTeile), new THREE.MeshStandardMaterial({ map: holzTextur(), roughness: 0.9 })); m.castShadow = m.receiveShadow = true; m.name = 'grabenholz'; gruppe.add(m); }
  // Säcke: je Feld zwei InstancedMesh-Sätze (fein / grob), je Form eins
  const formen = { fein: sackVarianten(3, [8, 2, 5], 3), grob: sackVarianten(3, [4, 1, 3], 3) }, mat = juteMaterial(), felder = new Map();
  for (const [i, sk] of saecke.entries()) { const key = Math.floor(sk[0] / VERBAU.feld) + ',' + Math.floor(sk[2] / VERBAU.feld); (felder.get(key) ?? felder.set(key, []).get(key)).push([i % 3, sk]); }
  const O = new THREE.Object3D(), C = new THREE.Color(), TOENE = [[0.86, 0.83, 0.77], [0.76, 0.72, 0.65], [0.6, 0.55, 0.47], [0.7, 0.66, 0.58]], liste = [];
  for (const [key, ein] of felder) {
    const [fx, fz] = key.split(',').map(Number), mitte = new THREE.Vector3((fx + 0.5) * VERBAU.feld, 0, (fz + 0.5) * VERBAU.feld), satz = { mitte, fein: [], grob: [] };
    for (const stufe of ['fein', 'grob']) for (let f = 0; f < 3; f++) {
      const meine = ein.filter(e => e[0] === f); if (!meine.length) continue;
      const im = new THREE.InstancedMesh(formen[stufe][f], mat, meine.length); im.name = 'sandsaecke';
      meine.forEach(([, [x, y, z, yaw, neig, ton, lang = 1]], j) => {
        O.position.set(x, y, z); O.rotation.set(0, -yaw, neig); O.scale.set(lang, 0.95 + ton * 0.1, 1); O.updateMatrix(); im.setMatrixAt(j, O.matrix);
        const t = TOENE[Math.floor(ton * 4) % 4]; im.setColorAt(j, C.setRGB(t[0], t[1], t[2]));
      });
      im.castShadow = stufe === 'fein'; im.receiveShadow = true; im.computeBoundingSphere(); im.visible = false; gruppe.add(im); satz[stufe].push(im);
    }
    liste.push(satz);
  }
  // Sichtbarkeit nach Abstand zur Kamera (alle 0,4 s)
  let zuletzt = 0; const kam = new THREE.Vector3();
  const pflegen = kamera => {
    const jetzt = performance.now(); if (jetzt - zuletzt < 400) return; zuletzt = jetzt; kamera.getWorldPosition(kam);
    for (const s of liste) { const d = Math.hypot(s.mitte.x - kam.x, s.mitte.z - kam.z) - VERBAU.feld * 0.7, fein = d < VERBAU.fein, da = d < VERBAU.weg;
      for (const m of s.fein) m.visible = fein; for (const m of s.grob) m.visible = da && !fein; }
  };
  console.log(`[grabenverbau] ${holzTeile.length} Holzwände, ${saecke.length} Sandsäcke in ${liste.length} Feldern, ${Math.round(performance.now() - t0)} ms`);
  return { pflegen, anzahl: saecke.length };
}
