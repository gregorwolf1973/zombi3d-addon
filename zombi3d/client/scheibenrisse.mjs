// Zerschlagene Fahrzeugscheiben (0.31.0, wie echtes Autoglas seit 0.35.2): sparsame Überlagerung – je betroffener Scheibe ein Viereck knapp vor der Karosserie
// (gemeinsam/scheiben.mjs). Die Stufe (rissStufe aus `glas`) gilt für alle betroffenen Scheiben, gezeichnet wird je Glasart anders:
// - Frontscheibe (Verbundglas): Spinnennetz-Risse ab dem Aufschlagpunkt, die Scheibe bleibt im Rahmen. Stufe 1 ein kleines Netz, Stufe 2 ein großes Netz mit
//   zweitem Aufschlag und Trübung, Stufe 3 (Totalschaden) dichtes Netz mit einer eingedrückten, dunklen Mulde samt hellem Wulstrand (gezeichnet, die Fläche bleibt eben).
// - Seiten- und Heckscheiben (Einscheibensicherheitsglas): zerbröseln in viele kleine Krümel. Stufe 1 ein Krümelfleck um den Aufschlag, Stufe 2 die ganze Scheibe
//   ist Krümel, unten fallen sie schon heraus, Stufe 3 der Rahmen ist leer, nur ein paar Krümel kleben am Rand; dazu liegen Krümel am Boden neben dem Auto.
// Texturen je Art, Scheibe und Stufe erst bei Bedarf gezeichnet (Seitenverhältnis der Scheibe, damit Krümel und Netze rund bleiben), Geometrie einmal.
import * as THREE from 'three';
import { scheibenEcken, SCHEIBEN } from '../gemeinsam/scheiben.mjs';

export const rissStufe = glas => (glas >= 100 ? 3 : glas >= 50 ? 2 : glas > 0 ? 1 : 0);
const H_PX = 72, B_MAX = 640;   // Texturhöhe und größte Breite in Pixeln

function zufall(start) { let n = start % 2147483647 || 7; return () => ((n = (n * 16807) % 2147483647) / 2147483647); }

// Spinnennetz um (x, y): n Radialrisse bis Länge `lang` (px), Ringe dazwischen (unregelmäßige Vielecke)
function netz(g, r, x, y, n, lang, ringe) {
  const arme = [];
  for (let i = 0; i < n; i++) {
    const w = (i + r() * 0.7) / n * Math.PI * 2, l = lang * (0.55 + r() * 0.6), p = [[x, y]];
    for (let s = 1; s <= 6; s++) p.push([x + Math.cos(w + (r() - 0.5) * 0.3) * l * s / 6, y + Math.sin(w + (r() - 0.5) * 0.3) * l * s / 6]);
    arme.push(p);
  }
  const strich = (p, dunkel, hell, lb) => { g.beginPath(); p.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.strokeStyle = dunkel; g.lineWidth = lb + 1.6; g.stroke(); g.strokeStyle = hell; g.lineWidth = lb; g.stroke(); };
  for (const p of arme) strich(p, 'rgba(10,14,18,0.5)', 'rgba(242,249,252,0.95)', 1.1);
  for (let k = 1; k <= ringe; k++) { const s = Math.min(6, Math.round(k * 6 / (ringe + 1) + 0.5)), ring = arme.map(a => a[s]); strich([...ring, ring[0]], 'rgba(10,14,18,0.35)', 'rgba(235,245,250,0.8)', 0.8); }
}
// Krümel: Pflaster aus kleinen Vielecken (Zellgröße c px) in Bereichen, in denen `wo(x, y)` wahr ist; hell, leicht unterschiedlich getönt
function kruemel(g, r, B, H, c, wo, dichte = 1) {
  for (let y = 0; y < H + c; y += c) for (let x = 0; x < B + c; x += c) {
    const cx = x + (r() - 0.5) * c * 0.9, cy = y + (r() - 0.5) * c * 0.9; if (!wo(cx, cy) || r() > dichte) continue;
    const a = 0.42 + r() * 0.38, w = r() * Math.PI, rr = c * (0.62 + r() * 0.4);
    g.beginPath(); for (let i = 0; i < 4; i++) { const t = w + i * Math.PI / 2 + (r() - 0.5) * 0.7; g.lineTo(cx + Math.cos(t) * rr, cy + Math.sin(t) * rr); } g.closePath();
    g.fillStyle = `rgba(${192 + (r() * 46) | 0},${210 + (r() * 36) | 0},${220 + (r() * 30) | 0},${a})`; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.6; g.stroke();
  }
}
// Blick in den leeren Fensterrahmen: dunkler Innenraum, unten etwas heller (Sitz) – wo(x, y) bestimmt die Stellen
function innenraum(g, B, H, wo, tiefe = 0.8) {
  for (let x = 0; x < B; x += 2) for (let y = 0; y < H; y += 2) if (wo(x + 1, y + 1)) { const f = y / H; g.fillStyle = `rgba(${14 + f * 22 | 0},${17 + f * 22 | 0},${20 + f * 22 | 0},${tiefe})`; g.fillRect(x, y, 2, 2); }
}
// unregelmäßiger Rand: Radius je Winkel
const rand = (r, n = 12) => Array.from({ length: n }, () => 0.75 + r() * 0.5);
const imFleck = (rd, cx, cy, rx, ry) => (x, y) => { const dx = (x - cx) / rx, dy = (y - cy) / ry, d = Math.hypot(dx, dy), w = (Math.atan2(dy, dx) + Math.PI) / (Math.PI * 2) * rd.length, i = Math.floor(w) % rd.length, f = w - Math.floor(w), k = rd[i] * (1 - f) + rd[(i + 1) % rd.length] * f; return d < k; };

export function zeichnen(art, seite, stufe, aspekt) {
  const H = H_PX, B = Math.max(H, Math.min(B_MAX, Math.round(H * aspekt))), c = document.createElement('canvas'); c.width = B; c.height = H;
  const g = c.getContext('2d'), r = zufall(1000 * stufe + 37 * seite + art.length * 7 + 11);
  if (seite === 0) {   // Frontscheibe: Verbundglas
    const x0 = B * (0.32 + r() * 0.36), y0 = H * (0.38 + r() * 0.25), lang = H * 1.1;
    if (stufe >= 2) { const t = g.createRadialGradient(x0, y0, 0, x0, y0, H * 1.5); t.addColorStop(0, `rgba(222,234,238,${stufe === 2 ? 0.3 : 0.45})`); t.addColorStop(1, 'rgba(222,234,238,0)'); g.fillStyle = t; g.fillRect(0, 0, B, H); }   // Trübung um den Aufschlag, ohne harte Kante
    netz(g, r, x0, y0, stufe === 1 ? 11 : 16, lang * (stufe === 1 ? 0.55 : 1), stufe === 1 ? 2 : 4);
    if (stufe >= 2) netz(g, r, B - x0 * 0.8 + (r() - 0.5) * B * 0.2, H * (0.3 + r() * 0.4), 12, lang * (stufe === 2 ? 0.6 : 0.9), stufe === 2 ? 3 : 4);
    if (stufe === 3) {   // eingedrückt: dunkle, unregelmäßige Mulde mit hellem Wulstrand, darin zerbrochene Fugen
      const rd = rand(r, 14), mx = B * 0.5, my = H * 0.5, rx = Math.min(B * 0.3, H * 1.3), ry = H * 0.42;
      const grad = g.createRadialGradient(mx, my, 2, mx, my, rx); grad.addColorStop(0, 'rgba(2,4,6,0.88)'); grad.addColorStop(0.7, 'rgba(6,9,12,0.55)'); grad.addColorStop(1, 'rgba(6,9,12,0)');
      g.save(); g.beginPath(); rd.forEach((f, i) => { const w = i / rd.length * Math.PI * 2; g.lineTo(mx + Math.cos(w) * rx * f, my + Math.sin(w) * ry * f); }); g.closePath(); g.fillStyle = grad; g.fill(); g.strokeStyle = 'rgba(240,248,252,0.85)'; g.lineWidth = 1.6; g.stroke(); g.restore();
      kruemel(g, r, B, H, 3, imFleck(rd, mx, my, rx * 0.85, ry * 0.85), 0.25);
    }
  } else {   // Seiten- und Heckscheiben: Einscheibensicherheitsglas
    const cx = B * (0.25 + r() * 0.5), cy = H * (0.35 + r() * 0.3), c0 = 3.4;
    if (stufe === 1) {   // Krümelfleck um den Aufschlag, ringsum noch heil
      const rd = rand(r, 14), rx = Math.min(B * 0.3, H * 1.9), ry = H * 0.66, fleck = imFleck(rd, cx, cy, rx, ry);
      kruemel(g, r, B, H, c0, fleck, 1); kruemel(g, r, B, H, c0 * 0.7, (x, y) => fleck(x, y) && r() < 0.5, 1);
    } else if (stufe === 2) {   // alles Krümel; unten sind sie schon herausgefallen (dunkler Innenraum), oben Lücken
      const grenze = x => H * (0.55 + 0.08 * Math.sin(x / (B / 9) + 1)), luecke = Array.from({ length: 5 }, () => [r() * B, r() * H * 0.4, H * (0.1 + r() * 0.14)]);
      const leer = (x, y) => y >= grenze(x) || luecke.some(([lx, ly, lr]) => Math.hypot(x - lx, y - ly) < lr);
      innenraum(g, B, H, leer); kruemel(g, r, B, H, c0, (x, y) => !leer(x, y), 1); kruemel(g, r, B, H, c0 * 0.7, (x, y) => !leer(x, y) && r() < 0.5, 1);
      kruemel(g, r, B, H, c0, (x, y) => y > grenze(x) && y < grenze(x) + H * 0.08, 0.7);   // Rest am Rand der Lücke
    } else {   // leerer Rahmen: man sieht in den Innenraum, nur ein paar Krümel kleben unten und in den Ecken
      innenraum(g, B, H, () => true, 0.84);
      kruemel(g, r, B, H, c0, (x, y) => y > H * 0.86 || (x < c0 * 1.5 && y > H * 0.4) || (x > B - c0 * 1.5 && y > H * 0.4), 0.7);
    }
  }
  // weiche Ränder: die gemessene Scheibe passt nicht überall genau auf das Modell, harte Kanten fielen auf
  g.globalCompositeOperation = 'destination-in';
  for (const [x1, y1, x2, y2] of [[0, 0, Math.min(B * 0.5, H * 0.35), 0], [B, 0, B - Math.min(B * 0.5, H * 0.35), 0], [0, 0, 0, H * 0.2], [0, H, 0, H * 0.8]]) {
    const f = g.createLinearGradient(x1, y1, x2, y2); f.addColorStop(0, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,1)'); g.fillStyle = f; g.fillRect(0, 0, B, H);
  }
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// Krümel am Boden neben dem Auto (liegende Fläche, durchsichtig, helle Splitter)
function zeichneBoden() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'), r = zufall(99);
  for (let i = 0; i < 90; i++) {
    const x = r() * 256, y = 32 + (r() - 0.5) * 60 * (0.4 + r() * 0.6), w = r() * Math.PI, s = 1 + r() * 2.6;
    g.beginPath(); for (let k = 0; k < 4; k++) { const t = w + k * Math.PI / 2 + (r() - 0.5) * 0.6; g.lineTo(x + Math.cos(t) * s, y + Math.sin(t) * s); } g.closePath();
    g.fillStyle = `rgba(${200 + (r() * 50) | 0},${220 + (r() * 30) | 0},${228 + (r() * 24) | 0},${0.45 + r() * 0.45})`; g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class ScheibenRisse {
  constructor() { this.mat = new Map(); this.geo = new Map(); this.boden = null; this.abst = new Map(); this.pass = new Map(); this.strahl = new THREE.Raycaster(); }
  material(art, seite, stufe) {
    const e = scheibenEcken(art, seite); if (!e) return null;
    const s = SCHEIBEN[art].s, key = art + seite + stufe; let m = this.mat.get(key); if (m) return m;
    const map = zeichnen(art, seite, stufe, e.breite / Math.max(0.15, s[3] - s[2]));
    m = new THREE.MeshLambertMaterial({ map, emissive: 0x383d42, emissiveMap: map, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    this.mat.set(key, m); return m;
  }
  bodenMaterial() { return this.boden ??= new THREE.MeshLambertMaterial({ map: zeichneBoden(), emissive: 0x30363a, transparent: true, depthWrite: false, side: THREE.DoubleSide }); }
  // Abstand der Scheibe von der Außenhaut: Die Fahrzeuge sind Foto-Scans, ihre Scheiben liegen je nach Modell einige Zentimeter weiter innen oder außen als die gemessenen
  // Ecken. Ein paar Strahlen von außen gegen die Mitte der Scheibe zeigen, wo das Modell wirklich liegt; der Mittelwert gilt für die Art (einmal gemerkt).
  abstand(art, seite, modell) {
    const key = art + seite; let a = this.abst.get(key); if (a !== undefined) return a;
    const e = modell ? scheibenEcken(art, seite, 0) : null; if (!e) return 0.025;
    modell.updateWorldMatrix(true, true);
    const seiten = []; modell.traverse(o => { if (o.isMesh && o.material && !Array.isArray(o.material)) { seiten.push([o.material, o.material.side]); o.material.side = THREE.DoubleSide; } });   // die Scan-Flächen sind nicht überall nach außen gerichtet
    const [p0, p1, p2, p3] = e.ecken.map(p => new THREE.Vector3(...p)), n = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(p1, p0), new THREE.Vector3().subVectors(p3, p0)).normalize();
    const proben = [[0.5, 0.5], [0.3, 0.4], [0.7, 0.4], [0.3, 0.65], [0.7, 0.65]], werte = [];
    for (const [u, v] of proben) {
      const p = p0.clone().lerp(p1, u).lerp(p3.clone().lerp(p2, u), v), o = modell.localToWorld(p.clone().addScaledVector(n, 1)), o0 = modell.localToWorld(p.clone()), eins = o.distanceTo(o0) || 1;
      this.strahl.set(o, modell.localToWorld(p.clone().addScaledVector(n, 0)).sub(o).normalize()); this.strahl.far = 2 * eins;
      const t = this.strahl.intersectObject(modell, true)[0]; if (t) werte.push(1 - t.distance / eins);   // > 0: die Haut liegt vor der gemessenen Scheibe
    }
    for (const [m, sd] of seiten) m.side = sd;
    werte.sort((x, y) => x - y); a = werte.length ? Math.max(0.025, Math.min(0.3, werte[Math.floor(werte.length / 2)] + 0.012)) : 0.025;
    this.abst.set(key, a); return a;
  }
  // Front- und Heckscheibe an das Modell anpassen: zwei Strahlen von vorn bzw. hinten in der Mitte (unten und oben in der Scheibe) liefern die Lage der Außenhaut;
  // daraus [z unten, z oben] (m, Fahrzeugrahmen). null, wenn nichts getroffen wird (dann gelten die gemessenen Werte).
  passung(art, seite, modell) {
    const key = art + seite; if (this.pass.has(key)) return this.pass.get(key);
    const s = SCHEIBEN[art]?.s; if (!modell || !s || (seite !== 0 && seite !== 2)) { this.pass.set(key, null); return null; }
    const r = seite === 0 ? 1 : -1, y1 = s[2] + 0.05, y2 = s[3] - 0.05, zs = [];
    modell.updateWorldMatrix(true, true);
    const seiten = []; modell.traverse(o => { if (o.isMesh && o.material && !Array.isArray(o.material)) { seiten.push([o.material, o.material.side]); o.material.side = THREE.DoubleSide; } });
    for (const y of [y1, y2]) {
      const o = modell.localToWorld(new THREE.Vector3(0, y, r * 5)), o0 = modell.localToWorld(new THREE.Vector3(0, y, r * 4)), eins = o.distanceTo(o0) || 1;
      this.strahl.set(o, modell.localToWorld(new THREE.Vector3(0, y, r * 4)).sub(o).normalize()); this.strahl.far = 6 * eins;
      const t = this.strahl.intersectObject(modell, true)[0]; zs.push(t ? r * (5 - t.distance / eins) : null);
    }
    for (const [m, sd] of seiten) m.side = sd;
    let aus = null;
    if (zs[0] !== null && zs[1] !== null) { const k = (zs[1] - zs[0]) / (y2 - y1); aus = [zs[0] - k * 0.05, zs[1] + k * 0.05]; if (Math.abs(aus[0] - (seite === 0 ? SCHEIBEN[art].v[0] : SCHEIBEN[art].h[0])) > 0.6) aus = null; }
    this.pass.set(key, aus); return aus;
  }
  // Viereck der Scheibe, senkrecht zur Scheibe um den Abstand zur Außenhaut nach außen versetzt
  geometrie(art, seite, modell = null) {
    const fit = this.passung(art, seite, modell), ab = fit ? 0.012 : this.abstand(art, seite, modell), key = art + seite + ab.toFixed(3) + (fit ? 'p' : ''); let g = this.geo.get(key); if (g !== undefined) return g;
    const e = scheibenEcken(art, seite, 0, fit);
    if (!e) { this.geo.set(key, null); return null; }
    const [a, b, c, d] = e.ecken.map(p => new THREE.Vector3(...p)), nrm = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(b, a), new THREE.Vector3().subVectors(d, a)).normalize();   // Normale zeigt aus dem Fahrzeug heraus
    const pos = []; for (const p of [a, b, c, d]) { p.addScaledVector(nrm, ab); pos.push(p.x, p.y, p.z); }   // bei der schrägen Frontscheibe wirkt ein Versatz nach vorn sonst kaum
    g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    this.geo.set(key, g); return g;
  }
  // Boden neben einer Seiten-/Heckscheibe: liegende Fläche mit Krümeln (Fahrzeugrahmen), null ohne Scheibe
  bodenGeometrie(art, seite) {
    const key = art + seite + 'b'; let g = this.geo.get(key); if (g !== undefined) return g;
    const e = scheibenEcken(art, seite, 0); if (!e) { this.geo.set(key, null); return null; }
    const xs = e.ecken.map(p => p[0]), zs = e.ecken.map(p => p[2]), r = seite === 1 ? 1 : seite === 3 ? -1 : 0;
    let x0, x1, z0, z1;
    if (r) { x0 = r > 0 ? Math.max(...xs) + 0.12 : -Math.max(...xs.map(Math.abs)) - 0.12 - 0.5; x1 = r > 0 ? Math.max(...xs) + 0.12 + 0.5 : -Math.max(...xs.map(Math.abs)) - 0.12; z0 = Math.min(...zs) + 0.1; z1 = Math.max(...zs) - 0.1; }
    else { x0 = Math.min(...xs) * 0.9; x1 = Math.max(...xs) * 0.9; const hinten = Math.min(...zs) - 0.1; z0 = hinten - 0.5; z1 = hinten; }   // Heck: hinter dem Auto
    g = new THREE.BufferGeometry(); const y = 0.03;
    g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(r ? [0, 0, 0, 1, 1, 1, 1, 0] : [0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    this.geo.set(key, g); return g;
  }
  // unsichtbare Probe zum Vorwärmen von Textur und Shader
  probe() {
    const g = new THREE.Group();
    for (const [s, st] of [[0, 1], [0, 3], [1, 1], [1, 2], [1, 3]]) { const m = this.material('opel', s, st), geo = this.geometrie('opel', s); if (!m || !geo) continue; const q = new THREE.Mesh(geo, m); q.frustumCulled = false; q.receiveShadow = true; g.add(q); }
    const b = new THREE.Mesh(this.bodenGeometrie('opel', 1), this.bodenMaterial()); b.frustumCulled = false; g.add(b);
    return g;
  }
  // Gruppe der Scheiben (Fahrzeugrahmen) für Stufe 1–3 und die Bits `seiten`, null = nichts zu zeigen
  bauen(art, stufe, seiten, modell = null) {
    if (!stufe || !seiten) return null;
    const g = new THREE.Group(); g.name = 'risse';
    for (let s = 0; s < 4; s++) {
      if (!(seiten & (1 << s))) continue;
      const geo = this.geometrie(art, s, modell), m = this.material(art, s, stufe); if (!geo || !m) continue;
      const q = new THREE.Mesh(geo, m); q.receiveShadow = true; q.renderOrder = 2; g.add(q);
      if (s !== 0 && stufe === 3) { const bg = this.bodenGeometrie(art, s); if (bg) { const b = new THREE.Mesh(bg, this.bodenMaterial()); b.renderOrder = 1; g.add(b); } }
    }
    return g.children.length ? g : null;
  }
}
