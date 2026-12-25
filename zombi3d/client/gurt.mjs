// 25.12. Gregor: „Die Gurtzufuhr bei den MG sollte sich bewegen.“ MG3, MG5 und PKM bekommen einen eigenen Patronengurt (InstancedMesh `gurt`), der mit jedem Schuss um eine
// Patrone weiterrückt; die starren Patronen der Modelle fallen weg (beim MG5 gab es keine). Maße in m im Modellrahmen (x = Laufrichtung, y = oben, z = rechts), abgelesen an
// Schnittbildern (tools/echt). Der Weg beginnt im Gurtkasten und endet im Zuführer; bei den letzten Patronen läuft das Gurtende sichtbar durch.
import * as THREE from 'three';

export const GURT = {
  // MG3: aus der Gurttrommel links hoch, quer durch den Zuführer; `weg` in [y, z]
  mg3: { x: 0.1188, teilung: 0.0166, mass: 1.08, sorte: 'nato', weg: [[-0.012, -0.060], [0.008, -0.0575], [0.0267, -0.0522], [0.0404, -0.0432], [0.0570, -0.0399], [0.0731, -0.0345], [0.0875, -0.0261], [0.0974, -0.0126], [0.1008, 0.0035], [0.1006, 0.0207], [0.0979, 0.0363]],
    alt: n => /^Object_[4-7]$/.test(n) },
  // MG5: aus dem Deckel des Gurtkastens in flachem Bogen in den Zuführer (links)
  mg5: { x: 0.1520, teilung: 0.0162, mass: 1.0, sorte: 'nato', weg: [[0.100, -0.1005], [0.114, -0.0955], [0.1262, -0.0865], [0.1345, -0.074], [0.1365, -0.058], [0.1350, -0.042], [0.1315, -0.027], [0.1285, -0.011], [0.1275, 0.005]] },
  // PKM: rechts aus dem Kasten senkrecht hoch, oben nach links in den Zuführer
  pkm: { x: 0.1790, teilung: 0.0205, mass: 1.05, sorte: 'rand', innen: true, weg: [[-0.052, 0.0655], [-0.034, 0.066], [-0.0168, 0.0662], [0.0100, 0.0681], [0.0360, 0.0681], [0.0605, 0.0710], [0.0852, 0.0733], [0.1010, 0.0610], [0.1056, 0.0390], [0.1050, 0.0190], [0.1045, 0.0010]],
    alt: (n, t) => /^Object_4[1345]$/.test(n) && t.z > -0.02 && t.z < 0.0925 },
};
export const GURT_SPUR = 5;     // jede wievielte Patrone eine Leuchtspur mit roter Spitze ist (daran sieht man den Gurt laufen)
export const GURT_FERN = 28;    // m: so weit weg wird der Gurt an den Waffen der Figuren gezeichnet
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _a = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
const lin = h => new THREE.Color(h);

// Drehkörper um x: profil = [[x, r, farbe], …]; mehrere Teile zu einer Geometrie mit Farben je Ecke
function drehteil(profil, n, von = 0, bis = Math.PI * 2) {
  const pos = [], nor = [], col = [], idx = [];
  for (let i = 0; i < profil.length - 1; i++) {
    const [x0, r0, f0] = profil[i], [x1, r1, f1 = f0] = profil[i + 1]; if (x0 === x1 && r0 === r1) continue;
    const nx = r0 - r1, nr = x1 - x0, nl = Math.hypot(nx, nr) || 1, c = lin(f1), b = pos.length / 3;
    for (let k = 0; k <= n; k++) { const w = von + (bis - von) * k / n, cy = Math.cos(w), cz = Math.sin(w); for (const [x, r] of [[x0, r0], [x1, r1]]) { pos.push(x, r * cy, r * cz); nor.push(nx / nl, nr / nl * cy, nr / nl * cz); col.push(c.r, c.g, c.b); } }
    for (let k = 0; k < n; k++) { const q = b + k * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  }
  return { pos, nor, col, idx };
}
function kasten(x0, x1, y0, y1, z0, z1, farbe) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), c = lin(farbe), n = g.attributes.position.count;
  return { pos: [...g.attributes.position.array], nor: [...g.attributes.normal.array], col: Array.from({ length: n }, () => [c.r, c.g, c.b]).flat(), idx: [...g.index.array] };
}
export function geometrieAus(teile) {
  const pos = [], nor = [], col = [], idx = []; for (const t of teile) { const b = pos.length / 3; pos.push(...t.pos); nor.push(...t.nor); col.push(...t.col); for (const i of t.idx) idx.push(i + b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeBoundingSphere(); return g;
}
const MESSING = 0xc99a3c, KUPFER = 0xb06a3c, BLEI = 0x8a5a3a, STAHL = 0x4b4d50, STAHL_G = 0x565a4c, ROT = 0xc8341e;
// Hülsenprofil: Boden, Ausziehrille, Körper, Schulter, Hals (m; r = Halbmesser)
export const huelsenProfil = (l, r, hals = 0.73, f = 0xffffff, rand = 1) => [[0, 0.0001, f], [0, r * rand, f], [0.0013, r * rand, f], [0.0014, r * 0.86, f], [0.0026, r * 0.86, f], [0.0034, r, f], [l * 0.77, r * 0.965, f], [l * 0.85, r * hals, f], [l, r * hals, f]];
const SORTEN = {
  // 7,62 × 51 mit Zerfallgurtglied M13/DM60: breites Band um die Hülse, schmale Lasche zur nächsten Patrone
  nato: () => [drehteil([...huelsenProfil(0.0512, 0.00597, 0.73, MESSING), [0.0512, 0.0039, KUPFER], [0.0575, 0.0039, KUPFER], [0.064, 0.0029, KUPFER], [0.0695, 0.0012, KUPFER], [0.0711, 0.0002, KUPFER]], 10),
    drehteil([[0.0065, 0.0064, STAHL], [0.0065, 0.0067, STAHL], [0.0205, 0.0067, STAHL], [0.0205, 0.0064, STAHL]], 9, -2.2, 2.2), drehteil([[0.0265, 0.0063, STAHL], [0.0265, 0.0066, STAHL], [0.0345, 0.0066, STAHL], [0.0345, 0.0063, STAHL]], 9, -2.2, 2.2), kasten(0.008, 0.033, 0.0058, 0.0069, -0.0155, 0.001, STAHL)],
  // 7,62 × 54 R mit festem Stahlgurt: Rand am Boden, zwei Laschen
  rand: () => [drehteil([[0, 0.0001, MESSING], [0, 0.0072, MESSING], [0.0016, 0.0072, MESSING], [0.0017, 0.0062, MESSING], [0.041, 0.0058, MESSING], [0.0455, 0.0042, MESSING], [0.0537, 0.0042, MESSING], [0.0537, 0.00395, BLEI], [0.0605, 0.00395, BLEI], [0.069, 0.0026, BLEI], [0.075, 0.001, BLEI], [0.077, 0.0002, BLEI]], 10),
    drehteil([[0.012, 0.0066, STAHL_G], [0.012, 0.0070, STAHL_G], [0.036, 0.0070, STAHL_G], [0.036, 0.0066, STAHL_G]], 9, -2.3, 2.3), kasten(0.014, 0.022, 0.0052, 0.0062, -0.0195, 0.001, STAHL_G), kasten(0.028, 0.034, 0.0052, 0.0062, -0.0195, 0.001, STAHL_G)],
};
const SPITZE = { nato: () => [drehteil([[0.0585, 0.0040, ROT], [0.064, 0.0030, ROT], [0.0697, 0.0013, ROT], [0.0713, 0.0002, ROT]], 8)], rand: () => [drehteil([[0.0625, 0.0040, ROT], [0.069, 0.0027, ROT], [0.0752, 0.0011, ROT], [0.0772, 0.0002, ROT]], 8)] };

// Punkte des Wegs gleichmäßig nach Länge: [y, z, Winkel um x] an der Stelle s (m)
function wegTabelle(weg) {
  const k = new THREE.CatmullRomCurve3(weg.map(([y, z]) => new THREE.Vector3(0, y, z)), false, 'centripetal'), N = 160, p = k.getSpacedPoints(N), lang = k.getLength(), t = new Float32Array((N + 1) * 3);
  for (let i = 0; i <= N; i++) { const a = p[Math.max(0, i - 1)], b = p[Math.min(N, i + 1)]; t[i * 3] = p[i].y; t[i * 3 + 1] = p[i].z; t[i * 3 + 2] = Math.atan2(b.z - a.z, b.y - a.y); }
  for (let i = 1; i <= N; i++) { let d = t[i * 3 + 2] - t[i * 3 - 1]; while (d > Math.PI) { t[i * 3 + 2] -= 2 * Math.PI; d -= 2 * Math.PI; } while (d < -Math.PI) { t[i * 3 + 2] += 2 * Math.PI; d += 2 * Math.PI; } }
  return { lang, an(s, aus) { const u = Math.min(1, Math.max(0, s / lang)) * N, i = Math.min(N - 1, Math.floor(u)), f = u - i; for (let q = 0; q < 3; q++) aus[q] = t[i * 3 + q] * (1 - f) + t[i * 3 + 3 + q] * f; return aus; } };
}
const TABELLEN = {}, FORMEN = {}; const _o = [0, 0, 0];
const tabelle = f => TABELLEN[f] ??= wegTabelle(GURT[f].weg);
// Lage der Patronen: weiter = um wie viele Teilungen der Gurt schon gelaufen ist, rest = Schuss im Kasten samt Gurt (Infinity = voll)
export function gurtLegen(o, f, weiter = 0, rest = Infinity) {
  const G = GURT[f], T = tabelle(f), gurt = o.children[0], spur = o.children[1], n = gurt.count0, ganz = Math.floor(weiter), teil = weiter - ganz; let sp = 0;
  for (let i = 0; i < n; i++) {
    const s = (n - 1 - i + teil) * G.teilung - G.teilung * 0.5, nr = i - ganz, da = s >= 0 && s <= T.lang && i < rest + 1;   // i = 0: die vorderste Patrone (im Zuführer)
    T.an(s, _o); _p.set(G.x, _o[0], _o[1]); _q.setFromAxisAngle(X, _o[2] + (G.innen ? Math.PI / 2 : -Math.PI / 2)); _s.setScalar(da ? G.mass : 0); _m.compose(_p, _q, _s); gurt.setMatrixAt(i, _m);
    if (spur && ((nr % GURT_SPUR) + GURT_SPUR) % GURT_SPUR === 2 && da && sp < spur.count0) spur.setMatrixAt(sp++, _m);
  }
  if (spur) { _m.makeScale(0, 0, 0); while (sp < spur.count0) spur.setMatrixAt(sp++, _m); spur.instanceMatrix.needsUpdate = true; }
  gurt.instanceMatrix.needsUpdate = true;
}
// Beim Laden des Modells: starre Patronen herausnehmen, Gurt einsetzen. glanz(netz) setzt die Spiegelung (client/waffenmodelle.mjs)
export function gurtBauen(g, f, glanz = () => {}) {
  const G = GURT[f]; if (!G) return null;
  if (G.alt) {
    g.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), M = new THREE.Matrix4(), t = new THREE.Vector3(), weg = [];
    g.traverse(m => {
      if (!m.isMesh || !G.alt(m.name, _a.set(0, 0, 0))) return; M.multiplyMatrices(inv, m.matrixWorld); const P = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : P.count, bleibt = [];
      for (let i = 0; i + 2 < n; i += 3) { const j = [0, 1, 2].map(k => ix ? ix.getX(i + k) : i + k); t.set(0, 0, 0); for (const k of j) t.add(_p.fromBufferAttribute(P, k).applyMatrix4(M)); if (!G.alt(m.name, t.multiplyScalar(1 / 3))) bleibt.push(...j); }
      if (!bleibt.length) { weg.push(m); return; }
      if (bleibt.length < n) { const r = new THREE.BufferGeometry(); for (const k of Object.keys(m.geometry.attributes)) r.setAttribute(k, m.geometry.attributes[k]); r.setIndex(bleibt); m.geometry = r; }
    });
    for (const m of weg) m.removeFromParent();
  }
  const F = FORMEN[G.sorte] ??= (() => { const stoff = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.7 }); stoff.name = 'gurt'; return { patrone: geometrieAus(SORTEN[G.sorte]()), spitze: geometrieAus(SPITZE[G.sorte]()), stoff }; })();
  const n = Math.floor(tabelle(f).lang / G.teilung) + 2, o = new THREE.Group(); o.name = 'gurt'; o.userData.gurt = f;
  for (const [geo, zahl, name] of [[F.patrone, n, 'gurt_patronen'], [F.spitze, Math.ceil(n / GURT_SPUR) + 1, 'gurt_spur']]) { const m = new THREE.InstancedMesh(geo, F.stoff, zahl); m.name = name; m.count0 = zahl; m.frustumCulled = false; m.castShadow = false; glanz(m); o.add(m); }
  gurtLegen(o, f); g.add(o); return o;
}
// Je Waffenobjekt (nach dem Klonen): o.userData.gurt.schuss() = eine Patrone weiter; o.userData.gurtRest = Schuss in der Waffe (undefined = voll). Gerechnet beim Zeichnen
// (onBeforeRender wie das Zweibein): kein Aufruf je Bild nötig. dauer = Schussfolge der Waffe in s – der Gurt läuft bei Dauerfeuer fast gleichmäßig.
export function gurtBeleben(o, dauer = 0.09, ego = false) {
  const g = o.getObjectByName('gurt'), f = g?.userData.gurt; if (!f) return null;
  const [gurt, spur] = g.children; for (const m of g.children) m.count0 = m.count;
  let ist = 0, soll = 0, t = 0, rest = Infinity;
  const schritt = (renderer, szene, kamera) => {
    if (!ego) { const e = gurt.matrixWorld.elements, k = kamera.matrixWorld.elements, nah = Math.hypot(e[12] - k[12], e[13] - k[13], e[14] - k[14]) < GURT_FERN; gurt.count = nah ? gurt.count0 : 0; spur.count = nah && !kamera.isOrthographicCamera ? spur.count0 : 0; if (!nah) { ist = soll; return; } }
    const jetzt = performance.now() / 1000, dt = t ? Math.min(0.1, jetzt - t) : 0, r = o.userData.gurtRest ?? Infinity; t = jetzt; if (ist === soll && r === rest) return;
    if (soll - ist > 2) ist = soll - 2; ist = Math.min(soll, ist + dt / (dauer * 0.85)); rest = r; if (ist === soll && soll > 1e4) ist = soll %= GURT_SPUR;
    gurtLegen(g, f, ist, r);
  };
  gurt.onBeforeRender = schritt;
  return (o.userData.gurt = { schuss() { soll++; }, get lage() { return ist; }, get soll() { return soll; }, netz: g });
}
