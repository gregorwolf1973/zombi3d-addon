// 20.12. Gregor (Bilder Schützengraben): „Gräben teils mit Sandsäcken verstärkt … Säcke sollen natürlich fallen und wo sie nicht aufliegen runterhängen.
// Sandsackwälle im Verbund 2–3 Reihen dicht verlegen. Textur Jutesack dicht, fein.“ – Säcke einzeln verformt (liegen auf dem, was unter ihnen ist; über
// einer Kante knicken sie ab und hängen), Wälle im Verbund (Läufer- und Binderlagen wechseln), Jute als feines Leinwandgewebe aus dem Programm (keine Fremddatei).
import * as THREE from 'three';

export function zufall(s) { s = s >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

// ---- Jute: Leinwandbindung, je Faden eigene Dicke und Helligkeit, feine Fasern; Farbe + Normalen
export function juteTexturen(px = 512, faeden = 128) {
  if (typeof document === 'undefined') return { farbe: null, relief: null };   // Tests ohne Browser
  const r = zufall(11), zelle = px / faeden, H = new Float32Array(px * px), F = new Float32Array(px * px);
  const kette = Array.from({ length: faeden }, () => [0.8 + 0.3 * r(), 0.9 + 0.2 * r()]), schuss = Array.from({ length: faeden }, () => [0.8 + 0.3 * r(), 0.9 + 0.2 * r()]);
  const faser = new Float32Array(px * px); for (let i = 0; i < px * px; i++) faser[i] = r();
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const fx = x / zelle, fy = y / zelle, i = Math.floor(fx) % faeden, j = Math.floor(fy) % faeden, u = fx % 1, v = fy % 1, oben = (i + j) % 2 === 0;
    const pk = Math.max(0, 1 - ((u - 0.5) / (0.5 * kette[i][0])) ** 2), ps = Math.max(0, 1 - ((v - 0.5) / (0.5 * schuss[j][0])) ** 2);
    const bogenK = 0.55 + 0.45 * Math.sin(Math.PI * v), bogenS = 0.55 + 0.45 * Math.sin(Math.PI * u);   // Faden wölbt sich über den kreuzenden
    const hk = Math.sqrt(pk) * (oben ? bogenK : 0.5 * bogenK), hs = Math.sqrt(ps) * (oben ? 0.5 * bogenS : bogenS);
    const fa = (faser[y * px + x] + faser[y * px + ((x + 1) % px)] + faser[((y + 1) % px) * px + x]) / 3;   // Faserrauschen
    const k = hk >= hs; H[y * px + x] = Math.max(hk, hs) * (0.88 + 0.24 * fa);
    F[y * px + x] = (k ? kette[i][1] : schuss[j][1]) * (0.9 + 0.2 * fa) * (k ? 1 : 0.94);
  }
  const fc = document.createElement('canvas'); fc.width = fc.height = px; const fg = fc.getContext('2d'), fi = fg.createImageData(px, px);
  const nc = document.createElement('canvas'); nc.width = nc.height = px; const ng = nc.getContext('2d'), ni = ng.createImageData(px, px);
  const h = (x, y) => H[((y + px) % px) * px + ((x + px) % px)];
  for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
    const o = (y * px + x) * 4, hh = H[y * px + x], hell = (0.68 + 0.32 * Math.min(1, hh * 1.25)) * F[y * px + x];
    fi.data[o] = Math.min(255, 152 * hell); fi.data[o + 1] = Math.min(255, 133 * hell); fi.data[o + 2] = Math.min(255, 100 * hell); fi.data[o + 3] = 255;
    const dx = (h(x + 1, y) - h(x - 1, y)) * 2.2, dy = (h(x, y + 1) - h(x, y - 1)) * 2.2, l = Math.hypot(dx, dy, 1);
    ni.data[o] = 128 - 127 * dx / l; ni.data[o + 1] = 128 + 127 * dy / l; ni.data[o + 2] = 255 / l; ni.data[o + 3] = 255;
  }
  fg.putImageData(fi, 0, 0); ng.putImageData(ni, 0, 0);
  const t = (c, srgb) => { const x = new THREE.CanvasTexture(c); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 8; if (srgb) x.colorSpace = THREE.SRGBColorSpace; return x; };
  return { farbe: t(fc, true), relief: t(nc, false) };
}

// ---- Ein Sack: Kissenform (Nähte an den Rändern, gewölbte Mitte), ein Ende abgebunden und umgeschlagen
// Maße nach THW/LSBG Hamburg (gefüllt ca. 50 × 25–30 cm, 15–20 kg) – hier prall und nass: kaum biegsam, gibt nur wenig nach
export const SACK = { L: 0.5, B: 0.29, T: 0.14, nachgeben: 0.03, knickMax: 0.32, auflage: 0.62 };
const VORLAGEN = new Map();
function vorlageFuer(seg = [16, 4, 10]) {
  const k = seg.join(','); if (VORLAGEN.has(k)) return VORLAGEN.get(k);
  const g = new THREE.BoxGeometry(2, 2, 2, ...seg), p = g.attributes.position;
  const V = []; for (let i = 0; i < p.count; i++) V.push([p.getX(i), p.getY(i), p.getZ(i)]);
  const v = { idx: [...g.index.array], V }; VORLAGEN.set(k, v); return v;
}

// Bau: merkt sich die Oberfläche aller gelegten Säcke (Höhenraster 2 cm) über dem Boden boden(x, z)
export class Sackbau {
  constructor(boden, zelle = 0.02, seg) { this.vorlage = vorlageFuer(seg); this.boden = boden; this.z = zelle; this.H = new Map(); this.pos = []; this.uv = []; this.farbe = []; this.idx = []; this.anzahl = 0; }
  k(x, z) { return Math.round(x / this.z) * 100003 + Math.round(z / this.z); }
  hoehe(x, z) { const b = this.boden(x, z), h = this.H.get(this.k(x, z)); return h === undefined ? b : Math.max(b, h); }
  stempel(x, z, y, r = 0.026) { const n = Math.ceil(r / this.z); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const kk = this.k(x + a * this.z, z + b * this.z), o = this.H.get(kk); if (o === undefined || y > o) this.H.set(kk, y); } }
  // Sack mit Mitte (x, z), Drehung yaw (Längsachse), Zufall rnd; liefert false, wenn er zu wenig Auflage hätte
  setze(x, z, yaw, rnd, { abbinden = rnd() < 0.5 ? 1 : -1, ton = null } = {}) {
    const L = SACK.L * (0.94 + 0.1 * rnd()), B = SACK.B * (0.94 + 0.1 * rnd()), T = SACK.T * (0.9 + 0.18 * rnd()), cy = Math.cos(yaw), sy = Math.sin(yaw);
    const spalten = new Map();   // je (u, w) einmal Auflage rechnen
    const lokal = (u, w) => { const zip = Math.max(0, (u * abbinden - 0.8) / 0.2), ohr = Math.abs(w) ** 6 * Math.abs(u) ** 6; const X = u * L / 2 * (1 + 0.07 * zip + 0.04 * ohr), Z = w * B / 2 * (1 - 0.1 * zip + 0.02 * ohr); /* Umschlag als flacher Lappen, Ecken als Ohren (Gregors Fotos) */ return [X, Z, zip]; };
    for (const [u, , w] of this.vorlage.V) { const s = u.toFixed(3) + ',' + w.toFixed(3); if (spalten.has(s)) continue; const [X, Z] = lokal(u, w); spalten.set(s, { u, w, X, Z, wx: x + X * cy - Z * sy, wz: z + X * sy + Z * cy }); }
    const S = [...spalten.values()]; for (const c of S) c.s = this.hoehe(c.wx, c.wz);
    // Auflage: der Kern liegt auf dem höchsten Punkt darunter (abzüglich Nachgeben), der Rest schmiegt sich an oder hängt
    const kern = S.filter(c => Math.abs(c.u) < 0.55 && Math.abs(c.w) < 0.6), y0 = Math.max(...kern.map(c => c.s)) - SACK.nachgeben * 0.5;
    // Nachbarn derselben Lage drücken nur seitlich (kein Hinaufklettern); kleine Mulden füllt der Sack aus, über einer echten Kante (> 15 cm tiefer) knickt er ab
    const ziel = y0 - SACK.nachgeben, kante = c => c.s < ziel - 0.06;
    const tr = S.filter(c => !kante(c)); if (tr.length < S.length * SACK.auflage) return false;   // zu weit über der Kante: würde abrutschen
    for (const c of S) {
      c.knick = 0;
      if (!kante(c)) { c.unten = Math.min(Math.max(c.s, ziel), y0 + 0.015); continue; }
      let bd = 1e9, best = null; for (const t of tr) { const d = Math.hypot(t.X - c.X, t.Z - c.Z); if (d < bd) { bd = d; best = t; } }
      const w = Math.min(SACK.knickMax, bd * 2.2), fall = bd * Math.sin(w), zurueck = bd * (1 - Math.cos(w));   // nasser Sand: steif, neigt sich nur wenig über die Kante
      const ux = (best.wx - c.wx) / (bd || 1), uz = (best.wz - c.wz) / (bd || 1); c.wx += ux * zurueck; c.wz += uz * zurueck; c.ox = -ux; c.oz = -uz;
      c.unten = Math.max(ziel - fall, this.hoehe(c.wx, c.wz)); c.knick = w;
    }
    // Ton: frisch, alt, verdreckt – unten dunkler (Erde, Nässe)
    const t0 = ton ?? [[1, 0.98, 0.94], [0.9, 0.87, 0.8], [0.7, 0.65, 0.57], [0.82, 0.78, 0.7]][Math.floor(rnd() * 4)], fl = rnd();
    const ph = [rnd() * 6.3, rnd() * 6.3, rnd() * 6.3, rnd() * 6.3], falte = (u, w) => 0.05 * Math.sin(u * 6.5 + ph[0]) * Math.sin(w * 4.5 + ph[1]) + 0.025 * Math.sin(u * 14 + w * 3 + ph[2]) + 0.02 * Math.sin(w * 13 - u * 5 + ph[3]);   // prall: nur flache Dellen
    const basis = this.pos.length / 3;
    for (const [u, v, w] of this.vorlage.V) {
      const c = spalten.get(u.toFixed(3) + ',' + w.toFixed(3)), [, , zip] = lokal(u, w);
      const dicke = T * Math.max(0, 1 - Math.abs(u) ** 2.6) ** 0.6 * Math.max(0, 1 - Math.abs(w) ** 2.2) ** 0.55 * (1 - 0.7 * zip) * (1 + 0.15 * Math.min(1, c.knick));
      const bauch = 1 + 0.05 * (1 - v * v) * (1 - Math.abs(u) * 0.7);   // seitlich ausgebaucht
      const k = (v + 1) / 2 * dicke * (v > 0 ? 1 + falte(u, w) : 1) + (zip > 0 && v > 0 ? -0.25 * dicke * zip : 0), kc = Math.cos(c.knick), ks = Math.sin(c.knick);   // hängender Teil: Dicke kippt mit nach außen
      const ox = (c.wx - x) * bauch + (c.knick ? c.ox * k * ks : 0), oz = (c.wz - z) * bauch + (c.knick ? c.oz * k * ks : 0);
      this.pos.push(x + ox, c.unten + k * kc, z + oz);
      this.uv.push((c.X + (v < 0 ? 0.37 : 0)) / 0.3, (c.Z + v * 0.04) / 0.3);
      const dreck = Math.max(0, 0.5 - (v + 1) / 2) * 0.9 + 0.25 * fl * (1 - Math.abs(w)), d = 1 - 0.45 * dreck;
      this.farbe.push(t0[0] * d, t0[1] * d * 0.98, t0[2] * d * 0.95);
    }
    for (const i of this.vorlage.idx) this.idx.push(basis + i);
    for (const c of S) this.stempel(c.wx, c.wz, c.unten + T * Math.sqrt(Math.max(0, 1 - Math.abs(c.u) ** 5)) * Math.sqrt(Math.max(0, 1 - Math.abs(c.w) ** 3.5)) * 0.92);
    this.anzahl++; return true;
  }
  // Wall im Verbund: lagen Lagen, tiefe Säcke dicht hintereinander; Läufer- und Binderlagen wechseln, Fugen versetzt
  wall({ x, z, richtung, laenge, lagen = 4, tiefe = 2, rnd, ruecksprung = 0.015 }) {
    const ux = Math.cos(richtung), uz = Math.sin(richtung), nx = -uz, nz = ux, L = SACK.L * 0.97, B = SACK.B * 0.97;
    for (let la = 0; la < lagen; la++) {
      const binder = la % 2 === 1, zur = la * ruecksprung;
      if (!binder) for (let r = 0; r < tiefe; r++) for (let a = (la % 4 === 2 ? L / 2 : 0) + L / 2; a < laenge; a += L) {
        const q = (r + 0.5) * B + zur; this.setze(x + ux * a + nx * q + (rnd() - 0.5) * 0.03, z + uz * a + nz * q + (rnd() - 0.5) * 0.03, richtung + (rnd() - 0.5) * 0.12, rnd);
      }
      else for (let a = B / 2 + (la % 4 === 3 ? B / 2 : 0); a < laenge; a += B) for (let r = 0; r < Math.max(1, Math.round(tiefe * B / L + 0.4)); r++) {
        const q = (r + 0.5) * L + zur; this.setze(x + ux * a + nx * q + (rnd() - 0.5) * 0.03, z + uz * a + nz * q + (rnd() - 0.5) * 0.03, richtung + Math.PI / 2 + (rnd() - 0.5) * 0.12, rnd);
      }
    }
  }
  geometrie() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.farbe, 3)); g.setIndex(this.idx); g.computeVertexNormals(); return g;
  }
  netz(tex) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.farbe, 3)); g.setIndex(this.idx); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ map: tex.farbe, normalMap: tex.relief, normalScale: new THREE.Vector2(0.55, 0.55), vertexColors: true, roughness: 0.93, metalness: 0 });
    const n = new THREE.Mesh(g, m); n.castShadow = n.receiveShadow = true; return n;
  }
}

// Für viele Säcke im Spiel: einzelne Säcke auf ebenem Boden als Vorlage (Mitte 0, Unterseite 0), als InstancedMesh vervielfacht
export function sackVarianten(n, seg, saat = 1) {
  return Array.from({ length: n }, (_, i) => { const b = new Sackbau(() => 0, 0.02, seg), r = zufall(saat * 97 + i * 13 + 5); b.setze(0, 0, 0, r, { ton: [1, 1, 1] }); return b.geometrie(); });
}
let JUTE = null;
export function juteMaterial() {
  if (!JUTE) { const t = juteTexturen(); JUTE = new THREE.MeshStandardMaterial({ map: t.farbe, normalMap: t.relief, normalScale: new THREE.Vector2(0.55, 0.55), vertexColors: true, roughness: 0.93, metalness: 0 }); }
  return JUTE;
}
