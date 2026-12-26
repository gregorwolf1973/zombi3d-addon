// 16.12.2026 Sportplätze: hohe Maschendrahtzäune, Koppel- und Rohrgeländer, Tennisnetze, Fußballtore, Bänke, Schiedsrichterstühle, Flutlichtmasten, Körbe als Zaunstücke
// (Unterarten ZS, gemeinsam/zaeune.mjs). stueckSport wird von client/zaeune.mjs je Stück aufgerufen; B: Netze je Material { holz, netz, gruen, hell }.
import * as THREE from 'three';
import { ZS } from '../gemeinsam/zaeune.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Textur statt Einheitsfarbe (CC0, client/sperrbild.mjs)

const zufall = k => { const s = Math.sin(k * 12.9898) * 43758.5453; return s - Math.floor(s); };
// 22.12. Gregor: „seitlich sehe ich die Maschendrahtzäune gar nicht“ – der Draht hat Dicke: je flacher der Blick, desto dichter liegen die Maschen hintereinander.
// Farbe fest statt aus dem Bild (die durchsichtigen Bildpunkte sind schwarz und machten den Draht in den verkleinerten Bildstufen dunkel).
function geflecht(mat, farbe) {
  mat.color.setHex(farbe);
  mat.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
    float drahtA = texture2D(map, vMapUv).a, drahtC = abs(dot(normalize(vNormal), normalize(vViewPosition)));
    diffuseColor.a *= 1.0 - pow(1.0 - min(drahtA, 0.999), 1.0 / max(drahtC, 0.07));`); };
  mat.customProgramCacheKey = () => 'geflecht'; return mat;
}
export function sportMaterialien() {
  const bild = (w, h, malen) => { const c = document.createElement('canvas'); c.width = w; c.height = h; malen(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  // Maschen 1 × 1 m, durchscheinend statt ausgestanzt: in der Ferne bleibt ein feiner Schleier, statt dass der Zaun verschwindet
  const maschen = bild(256, 256, g => { g.strokeStyle = '#fff'; g.lineWidth = 3; for (let x = -256; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 256); g.lineTo(x + 256, 0); g.stroke(); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 256, 256); g.stroke(); } });
  const netz = bild(256, 256, g => { g.strokeStyle = 'rgba(232,234,232,0.9)'; g.lineWidth = 2.5; for (let x = 0; x <= 256; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); g.beginPath(); g.moveTo(0, x); g.lineTo(256, x); g.stroke(); } });
  const durch = map => new THREE.MeshLambertMaterial({ map, transparent: true, alphaTest: 0.03, depthWrite: false, side: THREE.DoubleSide });
  return { maschen: geflecht(durch(maschen), 0x5c7a5c), garten: geflecht(durch(maschen), 0x8f9d90), netz: durch(netz), gruen: texturieren(new THREE.MeshLambertMaterial({ color: 0x3f6047, vertexColors: true }), SP.lack, 1.0, 0.6), hell: texturieren(new THREE.MeshLambertMaterial({ color: 0xdfe2e2, vertexColors: true }), SP.lack, 1.0, 0.5) };
}
// Stab zwischen zwei Punkten, Querschnitt 2·a × 2·b (b nach oben bzw. bei senkrechten Stäben quer)
const _u = new THREE.Vector3(), _s = new THREE.Vector3(), _o = new THREE.Vector3(), OBEN = new THREE.Vector3(0, 1, 0), _x = new THREE.Vector3();
export function stab(bau, p, q, a, b = a, hell = 1) {
  _u.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(); _s.crossVectors(_u, Math.abs(_u.y) > 0.95 ? _x.set(1, 0, 0) : OBEN).normalize(); _o.crossVectors(_s, _u);
  const P = (m, s, o) => [m[0] + _s.x * a * s + _o.x * b * o, m[1] + _s.y * a * s + _o.y * b * o, m[2] + _s.z * a * s + _o.z * b * o], E = [[-1, -1], [1, -1], [1, 1], [-1, 1]], h = [0.8, 0.72, 1, 0.9], UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
  for (let i = 0; i < 4; i++) { const [s0, o0] = E[i], [s1, o1] = E[(i + 1) % 4], f = h[i] * hell; bau.viereck([P(p, s0, o0), P(p, s1, o1), P(q, s1, o1), P(q, s0, o0)], UV, [f, f, f, f]); }
  bau.viereck([P(q, -1, -1), P(q, 1, -1), P(q, 1, 1), P(q, -1, 1)], UV, [hell, hell, hell, hell]); bau.viereck([P(p, -1, 1), P(p, 1, 1), P(p, 1, -1), P(p, -1, -1)], UV, [hell, hell, hell, hell]);
}
const tuch = (bau, p, q, r, s) => { const b = Math.hypot(q[0] - p[0], q[2] - p[2], q[1] - p[1]), h = Math.hypot(s[0] - p[0], s[1] - p[1], s[2] - p[2]); bau.viereck([p, q, r, s], [[0, 0], [b, 0], [b, h], [0, h]]); };

// Gartenzaun aus Maschendraht (Zaun-Unterart ZU_MASCHEN): Geflecht, runde Pfosten und drei Spanndrähte als Körper. B: { garten, hell }.
// pfosten = schon gesetzte Stellen des Feldes: aneinanderstoßende Stücke teilen sich einen Pfosten.
export function gartenMaschen(B, s, k, y0, y1, liegt, pfosten) {
  const l = Math.hypot(s.dx, s.dz) || 1, ux = s.dx / l, uz = s.dz / l, kipp = zufall(k + 3) < 0.5 ? 1 : -1, H = s.h;
  const P = (t, h) => { const y = y0 + (y1 - y0) * t / l; return liegt ? [s.x0 + ux * t - uz * kipp * h, y + 0.05, s.z0 + uz * t + ux * kipp * h] : [s.x0 + ux * t, y + h, s.z0 + uz * t]; };
  tuch(B.garten, P(0, 0.02), P(l, 0.02), P(l, H), P(0, H));
  for (const t of [0, l]) {
    if (!liegt) { const q = P(t, 0), n = Math.round(q[0] * 4) + ':' + Math.round(q[2] * 4); if (pfosten.has(n)) continue; pfosten.add(n); }
    stab(B.hell, P(t, liegt ? 0 : -0.25), P(t, H + 0.07), 0.03, 0.03, 0.62);
  }
  for (const h of [0.06, H * 0.52, H - 0.02]) stab(B.hell, P(0, h), P(l, h), 0.007, 0.007, 0.6);
}

export function stueckSport(B, s, k, y0, y1, liegt, boden) {
  const l = Math.hypot(s.dx, s.dz) || 1, ux = s.dx / l, uz = s.dz / l, nx = -uz, nz = ux, kipp = zufall(k + 3) < 0.5 ? 1 : -1;
  // (t längs in m, quer in m, Höhe) → Welt; umgelegt: um die Grundlinie zur Seite gekippt
  const P = (t, q, h) => { const f = t / l, y = y0 + (y1 - y0) * f; return liegt ? [s.x0 + ux * t + nx * kipp * h, y + 0.05 + Math.max(0, Math.abs(q) * 0.6), s.z0 + uz * t + nz * kipp * h] : [s.x0 + ux * t + nx * q, y + h, s.z0 + uz * t + nz * q]; };
  const H = s.h;
  switch (s.sub) {
    case ZS.HOCH: {
      tuch(B.maschen, P(0, 0, 0.02), P(l, 0, 0.02), P(l, 0, H), P(0, 0, H)); stab(B.gruen, P(0, 0, -0.2), P(0, 0, H + 0.06), 0.035); stab(B.gruen, P(l, 0, -0.2), P(l, 0, H + 0.06), 0.035);
      for (const h of H > 3 ? [0.06, H / 2, H] : [0.06, H]) stab(B.gruen, P(0, 0, h), P(l, 0, h), 0.018); return;
    }
    case ZS.KOPPEL: stab(B.holz, P(0, 0, -0.2), P(0, 0, H + 0.08), 0.06); stab(B.holz, P(l, 0, -0.2), P(l, 0, H + 0.08), 0.06); for (const h of [0.45, 0.85, H - 0.05]) stab(B.holz, P(0, 0.07, h), P(l, 0.07, h), 0.025, 0.06); return;
    case ZS.WEIDE: stab(B.holz, P(0, 0, -0.25), P(0, 0, H + 0.06), 0.055); stab(B.holz, P(l, 0, -0.25), P(l, 0, H + 0.06), 0.055); for (const h of [0.45, 0.8, H - 0.05]) stab(B.hell, P(0, 0.06, h), P(l, 0.06, h), 0.006, 0.006, 0.4); return;
    case ZS.HOLM: stab(B.hell, P(0, 0, -0.1), P(0, 0, H), 0.03, 0.03, 0.8); stab(B.hell, P(0, 0, H), P(l, 0, H), 0.03, 0.03, 0.85); stab(B.hell, P(0, 0, H * 0.5), P(l, 0, H * 0.5), 0.02, 0.02, 0.75); stab(B.hell, P(l, 0, -0.1), P(l, 0, H), 0.03, 0.03, 0.8); return;
    case ZS.TENNIS: {   // Netz hängt zur Mitte durch, weißes Band oben und Mittelgurt
      const n = 6, hoch = t => H - 0.12 * Math.sin(Math.PI * Math.min(1, Math.max(0, t / l))); for (const t of [0, l]) stab(B.gruen, P(t, 0, -0.1), P(t, 0, H + 0.12), 0.045);
      for (let i = 0; i < n; i++) { const a = l * i / n, b = l * (i + 1) / n; for (const q of [-0.004, 0.004]) tuch(B.maschen, P(a, q, 0.04), P(b, q, 0.04), P(b, q, hoch(b)), P(a, q, hoch(a))); stab(B.hell, P(a, 0, hoch(a)), P(b, 0, hoch(b)), 0.012, 0.035); }
      stab(B.hell, P(l / 2, 0, 0.02), P(l / 2, 0, hoch(l / 2)), 0.03, 0.01); return;
    }
    case ZS.TOR: {   // Stück = hintere Bodenlinie; die Torlinie liegt um die Tiefe der Seitenteile davor (s.tief, Seite s.vor)
      const T = (s.tief ?? 1) * (s.vor ?? 1), o = T * 0.45, r = 0.06;
      if (liegt) { stab(B.hell, P(0, 0, 0), P(l, 0, 0), r); stab(B.hell, P(0, 0, H), P(l, 0, H), r); for (const t of [0, l]) stab(B.hell, P(t, 0, 0), P(t, 0, H), r); tuch(B.netz, P(0, 0, 0), P(l, 0, 0), P(l, 0, H), P(0, 0, H)); return; }
      for (const t of [0, l]) { stab(B.hell, P(t, T, 0), P(t, T, H), r); stab(B.hell, P(t, 0, 0.03), P(t, T, 0.03), 0.03); stab(B.hell, P(t, T, H), P(t, o, H), 0.02); stab(B.hell, P(t, o, H), P(t, 0, 0.03), 0.02); tuch(B.netz, P(t, 0, 0.03), P(t, T, 0.03), P(t, T, H), P(t, o, H)); }
      stab(B.hell, P(0, T, H), P(l, T, H), r); stab(B.hell, P(0, 0, 0.03), P(l, 0, 0.03), 0.03); tuch(B.netz, P(0, 0, 0.03), P(l, 0, 0.03), P(l, o, H), P(0, o, H)); tuch(B.netz, P(0, o, H), P(l, o, H), P(l, T, H), P(0, T, H)); return;
    }
    case ZS.TORSEITE: return;   // nur Hindernis, gezeichnet mit der Rückseite
    case ZS.BANK: for (const t of [0.12, l - 0.12]) { stab(B.gruen, P(t, -0.2, 0), P(t, -0.2, 0.44), 0.025); stab(B.gruen, P(t, 0.2, 0), P(t, 0.2, 0.44), 0.025); if (!liegt) stab(B.gruen, P(t, -0.22, 0.44), P(t, -0.3, 0.86), 0.02); } for (const q of [-0.14, 0, 0.14]) stab(B.holz, P(0, q, 0.46), P(l, q, 0.46), 0.06, 0.018); if (!liegt) for (const h of [0.62, 0.78]) stab(B.holz, P(0, -0.26, h), P(l, -0.26, h), 0.012, 0.05); return;
    case ZS.STUHL: for (const t of [0, l]) for (const q of [-0.42, 0.42]) stab(B.gruen, P(t, q, 0), P(t, q * 0.6, 1.5), 0.025); for (const h of [0.35, 0.7, 1.05]) stab(B.gruen, P(0, 0.42 - h * 0.11, h), P(l, 0.42 - h * 0.11, h), 0.02); if (liegt) return;
      stab(B.hell, P(0, 0, 1.52), P(l, 0, 1.52), 0.25, 0.02); stab(B.hell, P(0, -0.26, 1.8), P(l, -0.26, 1.8), 0.015, 0.2); for (const t of [0, l]) stab(B.gruen, P(t, -0.24, 1.72), P(t, 0.24, 1.72), 0.02); return;
    case ZS.MAST: { const t = l / 2; stab(B.hell, P(t, 0, -0.3), P(t, 0, H), 0.11, 0.11, 0.75); stab(B.hell, P(t - 1.4, 0, H), P(t + 1.4, 0, H), 0.05, 0.05, 0.75); for (const d of [-1.2, 0, 1.2]) stab(B.hell, P(t + d - 0.35, 0.25, H + 0.22), P(t + d + 0.35, 0.25, H + 0.22), 0.1, 0.26, 1.1); return; }
    case ZS.KORB: {   // Stück zeigt vom Mast zum Feld
      const a = liegt ? 0 : 1.1; stab(B.gruen, P(0, 0, -0.2), P(0, 0, H), 0.06); stab(B.gruen, P(0, 0, H - 0.1), P(a, 0, H - 0.1), 0.04); if (liegt) return; stab(B.hell, P(a, -0.9, H), P(a, 0.9, H), 0.02, 0.52);
      for (let i = 0; i < 8; i++) { const c = i / 8 * 6.283, d = (i + 1) / 8 * 6.283; stab(B.gruen, P(a + 0.28 + Math.cos(c) * 0.23, Math.sin(c) * 0.23, H - 0.35), P(a + 0.28 + Math.cos(d) * 0.23, Math.sin(d) * 0.23, H - 0.35), 0.012); } for (let i = 0; i < 8; i++) { const c = i / 8 * 6.283, d = (i + 1) / 8 * 6.283, m = (w, r, h) => P(a + 0.28 + Math.cos(w) * r, Math.sin(w) * r, H - h); tuch(B.netz, m(c, 0.13, 0.75), m(d, 0.13, 0.75), m(d, 0.23, 0.36), m(c, 0.23, 0.36)); } return;
    }
  }
  void boden;
}
// Tiefe und Richtung der Tore aus ihren Seitenteilen (einmal vorab)
export function toreOrdnen(zaeune) {
  for (const s of zaeune.seg) { if (s.sub !== ZS.TOR) continue; const l = Math.hypot(s.dx, s.dz), q = zaeune.gruppen.get(s.grp).map(k => zaeune.seg[k]).find(o => o.sub === ZS.TORSEITE); if (!q) continue; s.tief = Math.sqrt(q.l2); s.vor = ((q.x0 - s.x0) * -s.dz + (q.z0 - s.z0) * s.dx) / l > 0 ? 1 : -1; }
}
