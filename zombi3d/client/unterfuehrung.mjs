// 24.12.2026 Radweg-Unterführung unter der B11 in Geretsried Süd zeichnen (Rechnung: gemeinsam/tiefgarage.mjs UF, OSM-Weg 40642073): Asphaltweg mit Mittelstrich und
// Rinne, Betonwände mit dunklem Sockel und Farbband, Decke, zwei Portale mit Brüstung und Geländer, Flügelwände, die gerade zum Weg hin abfallen, Wannenleuchten (eine
// ist ausgefallen) und das blaue Schild „Geh- und Radweg“. Das Gelände über den offenen Enden verwirft client/graben.mjs (ufLoecher), wie bei der Tiefgarage.
import * as THREE from 'three';
import { texturieren, FELD as SP } from './sperrbild.mjs';
import { netzHoehe } from './graben.mjs';

const FARBE = { weg: 0x55565a, strich: 0xe4e4de, rinne: 0x3b3c40, wand: 0xc9c6bd, sockel: 0x7d7b75, band: 0x2f6f9f, decke: 0xb9b6ad, kopf: 0xaaa69c, kante: 0x96938a };
const UEBER = [2.2, 1.9];   // so weit reicht das Geländeloch am Nord- und am Südtor unter die Platte (dort liegt das Gelände noch im Einschnitt)

// Löcher im Gelände: je Ende der offene Einschnitt samt Wänden und das Stück unter der Platte
export function ufLoecher(uf) {
  return uf ? uf.zonen.map((zn, i) => [zn.A.ax, zn.A.az, zn.A.ux, zn.A.uz, zn.A.L + UEBER[i], zn.A.hw + uf.T.wand]) : [];
}

export function ufZeichnen(scene, gelaende) {
  const g = gelaende?.tg?.uf; if (!g) return null;
  const T = g.T, nh = netzHoehe(gelaende), gruppe = new THREE.Group(); gruppe.name = 'unterfuehrung';
  const pos = [], far = [], C = new THREE.Color(), W = (A, l, q, y) => { const [x, z] = g.welt(A, l, q); return [x, y, z]; };
  const vier = (a, b, c, d, f) => { C.set(f); for (const p of [a, b, c, a, c, d]) { pos.push(p[0], p[1], p[2]); far.push(C.r, C.g, C.b); } };
  const { boden, decke } = g, w = T.wand, rohre = [];

  // ---- Röhre: Weg, Wände (Sockel, Fläche, Farbband), Decke
  const A = g.arme[0].A, h = A.hw, N = Math.round(A.L);
  const strich = (B, l0, l1, q0, q1, y0, y1, f) => vier(W(B, l0, q1, y0 + 0.012), W(B, l1, q1, y1 + 0.012), W(B, l1, q0, y1 + 0.012), W(B, l0, q0, y0 + 0.012), f);
  for (let i = 0; i < N; i++) {
    const a = A.L * i / N, b = A.L * (i + 1) / N;
    vier(W(A, a, h, boden), W(A, b, h, boden), W(A, b, -h, boden), W(A, a, -h, boden), FARBE.weg);
    vier(W(A, a, -h, decke), W(A, b, -h, decke), W(A, b, h, decke), W(A, a, h, decke), FARBE.decke);
    if (i % 3 === 1) strich(A, a, b, -0.06, 0.06, boden, boden, FARBE.strich);
    for (const s of [-1, 1]) {
      strich(A, a, b, Math.min(s * h, s * (h - 0.22)), Math.max(s * h, s * (h - 0.22)), boden, boden, FARBE.rinne);
      for (const [y0, y1, f] of [[boden, boden + 0.35, FARBE.sockel], [boden + 0.35, boden + 1.15, FARBE.wand], [boden + 1.15, boden + 1.4, FARBE.band], [boden + 1.4, decke, FARBE.wand]]) {
        const v = [W(A, a, s * h, y0), W(A, b, s * h, y0), W(A, b, s * h, y1), W(A, a, s * h, y1)]; vier(...(s > 0 ? v : [v[1], v[0], v[3], v[2]]), f);
      }
    }
  }
  // ---- offene Enden: Weg, Flügelwände mit gerader, zum Weg hin fallender Krone, Portal mit Brüstung
  const tore = [];
  g.zonen.forEach((zn, k) => {
    const B = zn.A, L = B.L, n = Math.ceil(L), yW = l => g.zoneH(zn, l / L), oben = (l, q) => { const [x, z] = g.welt(B, l, q); return nh(x, z); }, kopf = T.kappe[k] + 0.32;
    vier(W(B, -0.7, h, oben(-0.7, h * 0.4) - 0.05), W(B, 0.02, h, yW(0)), W(B, 0.02, -h, yW(0)), W(B, -0.7, -h, oben(-0.7, -h * 0.4) - 0.05), FARBE.weg);   // Anschluss an den Weg draußen
    for (let i = 0; i < n; i++) {
      const a = L * i / n, b = L * (i + 1) / n; vier(W(B, a, h, yW(a)), W(B, b, h, yW(b)), W(B, b, -h, yW(b)), W(B, a, -h, yW(a)), FARBE.weg);
      if (i % 3 === 1) strich(B, a, b, -0.06, 0.06, yW(a), yW(b), FARBE.strich);
    }
    for (const s of [-1, 1]) {
      // Krone: Gerade vom Portalkopf zum freien Ende, so flach wie möglich und überall 10 cm über dem Gelände an der Wand
      let ende = yW(0) + 0.35; for (let l = 0; l <= L - 0.3; l += 0.2) for (const q of [h, h + w, h + w + 0.3]) ende = Math.max(ende, kopf + (oben(l, s * q) + 0.1 - kopf) * L / (L - l));
      ende = Math.min(ende, kopf); const kr = l => ende + (kopf - ende) * l / L, qi = s * h, qa = s * (h + w);
      for (let i = 0; i < n; i++) {
        const a = L * i / n, b = L * (i + 1) / n, um = v => (s > 0 ? v : [v[1], v[0], v[3], v[2]]), sa = Math.min(yW(a) + 0.35, kr(a)), sb = Math.min(yW(b) + 0.35, kr(b));
        vier(...um([W(B, a, qi, yW(a) - 0.2), W(B, b, qi, yW(b) - 0.2), W(B, b, qi, sb), W(B, a, qi, sa)]), FARBE.sockel); vier(...um([W(B, a, qi, sa), W(B, b, qi, sb), W(B, b, qi, kr(b)), W(B, a, qi, kr(a))]), FARBE.wand);
        vier(...um([W(B, a, qi, kr(a)), W(B, b, qi, kr(b)), W(B, b, qa, kr(b)), W(B, a, qa, kr(a))]), FARBE.kante);
        vier(...um([W(B, b, qa, Math.min(oben(b, qa), kr(b)) - 0.6), W(B, a, qa, Math.min(oben(a, qa), kr(a)) - 0.6), W(B, a, qa, kr(a)), W(B, b, qa, kr(b))]), FARBE.kopf);
      }
      vier(W(B, 0, qi, yW(0) - 0.3), W(B, 0, qa, yW(0) - 0.3), W(B, 0, qa, kr(0)), W(B, 0, qi, kr(0)), FARBE.wand);
      const m = s * (h + w / 2); for (let i = 0; i < n; i++) if (kr(L * i / n) > yW(L * i / n) + 0.9) rohre.push([W(B, L * i / n, m, kr(L * i / n)), W(B, L * (i + 1) / n, m, kr(L * (i + 1) / n))]);
    }
    // Portal: Stirn über dem Tor, seitlich 1,1 m in die Böschung, Brüstung 32 cm über der Platte, dahinter die Platte bis über das Gelände
    const br = h + w + 1.1, tief = l => W(B, L, l, Math.min(oben(L, l), T.kappe[k]) - 0.8), t = 0.35;
    vier(W(B, L, -h, decke), W(B, L, h, decke), W(B, L, h, kopf), W(B, L, -h, kopf), FARBE.kopf);
    for (const s of [-1, 1]) { const v = [tief(s * (h + w)), tief(s * br), W(B, L, s * br, kopf), W(B, L, s * (h + w), kopf)]; vier(...(s > 0 ? v : [v[1], v[0], v[3], v[2]]), FARBE.kopf); const o = [W(B, L, s * h, kopf - 0.4), W(B, L, s * (h + w), kopf - 0.4), W(B, L, s * (h + w), kopf), W(B, L, s * h, kopf)]; vier(...(s > 0 ? o : [o[1], o[0], o[3], o[2]]), FARBE.kopf); }
    vier(W(B, L, -br, kopf), W(B, L, br, kopf), W(B, L + t, br, kopf), W(B, L + t, -br, kopf), FARBE.kante);
    vier(W(B, L + t, br, kopf - 0.9), W(B, L + t, -br, kopf - 0.9), W(B, L + t, -br, kopf), W(B, L + t, br, kopf), FARBE.kopf);
    for (const s of [-1, 1]) vier(W(B, L, s * br, kopf - 1.3), W(B, L + t, s * br, kopf - 1.3), W(B, L + t, s * br, kopf), W(B, L, s * br, kopf), FARBE.kopf);
    const e = L + UEBER[k] + 0.3, kp = l => { const [x, z] = g.welt(B, l, 0); return g.kappeAn(x, z); }, bq = h + 0.5;
    vier(W(B, L + t, bq, kp(L + t)), W(B, e, bq, kp(e)), W(B, e, -bq, kp(e)), W(B, L + t, -bq, kp(L + t)), FARBE.kante);
    for (const s of [-1, 1]) vier(W(B, L + t, s * bq, kp(L) - 0.7), W(B, e, s * bq, kp(e) - 0.7), W(B, e, s * bq, kp(e)), W(B, L + t, s * bq, kp(L)), FARBE.kopf);
    const q = L + t / 2; for (let i = 0; i < 5; i++) rohre.push([W(B, q, -br + 0.1 + (2 * br - 0.2) * i / 5, kopf), W(B, q, -br + 0.1 + (2 * br - 0.2) * (i + 1) / 5, kopf)]);
    tore.push({ B, L, kopf });
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(far, 3)); geo.computeVertexNormals(); geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, side: THREE.DoubleSide, emissive: 0x141412 }), SP.beton, 1.6, 0.7)); m.castShadow = m.receiveShadow = true; gruppe.add(m);

  // ---- Geländer: Handlauf 1,0 m, Knieleiste, Pfosten
  const O = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), E = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3();
  const stab = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.025, 0.025, 1, 6), texturieren(new THREE.MeshStandardMaterial({ color: 0x7e8488, metalness: 0.6, roughness: 0.45 }), SP.lack, 0.8, 0.6), rohre.length * 4); let n = 0;
  for (const [a, b] of rohre) {
    D.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = D.length(); Q.setFromUnitVectors(Y, D.normalize());
    for (const y of [1, 0.5]) stab.setMatrixAt(n++, O.compose(V.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + y, (a[2] + b[2]) / 2), Q, E.set(1, L, 1)));
    Q.identity(); for (const p of [a, b]) stab.setMatrixAt(n++, O.compose(V.set(p[0], p[1] + 0.5, p[2]), Q, E.set(1, 1, 1)));
  }
  stab.computeBoundingSphere(); stab.castShadow = true; gruppe.add(stab);

  // ---- Wannenleuchten unter der Decke, die dritte ist aus
  const wA = Math.atan2(A.ux, A.uz), lampe = new THREE.BoxGeometry(0.22, 0.07, 1.2), an = new THREE.MeshBasicMaterial({ color: 0xfff2d8 }), aus = new THREE.MeshStandardMaterial({ color: 0x8c8c86, roughness: 0.6 });
  for (let i = 0; i < 4; i++) { const [x, z] = g.welt(A, A.L * (i + 0.5) / 4, 0), l = new THREE.Mesh(lampe, i === 2 ? aus : an); l.position.set(x, decke - 0.04, z); l.rotation.y = wA; gruppe.add(l); }

  // ---- Schild „Geh- und Radweg“ (Zeichen 240) an der Stirn über jedem Tor
  const bild = new THREE.CanvasTexture(schildBild()); bild.colorSpace = THREE.SRGBColorSpace; bild.anisotropy = 4;
  const sm = new THREE.MeshStandardMaterial({ map: bild, transparent: true, alphaTest: 0.5, roughness: 0.5 });
  for (const { B, L, kopf } of tore) { const [x, z] = g.welt(B, L - 0.03, h - 0.5), s = new THREE.Mesh(new THREE.CircleGeometry(0.3, 28), sm); s.position.set(x, (decke + kopf) / 2, z); s.rotation.y = Math.atan2(B.ux, B.uz) + Math.PI; gruppe.add(s); }

  scene.add(gruppe);
  const [mx, mz] = g.welt(A, A.L / 2, 0);
  return { gruppe, aktualisieren(k) {   // liefert den Hallanteil wie client/tiefgarage.mjs (im Tunnel hörbar, aber kürzer als in der Garage)
    const d = Math.hypot(k.x - mx, k.z - mz); gruppe.visible = d < 260; if (d > 20 || !g.nah(k.x, k.z)) return 0;
    const Z = g.zoneAn(k.x, k.z); if (k.y > decke + 0.1) return 0; return Z ? Math.max(0, Math.min(0.6, (Z.p - 0.6) * 1.5)) : g.imArm(k.x, k.z) ? 0.6 : 0;
  } };
}

// rundes blaues Schild: oben Fußgänger, unten Fahrrad, weißer Trennstrich (selbst gezeichnet)
function schildBild() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#f4f4f4'; g.beginPath(); g.arc(128, 128, 126, 0, Math.PI * 2); g.fill(); g.fillStyle = '#1a56a8'; g.beginPath(); g.arc(128, 128, 119, 0, Math.PI * 2); g.fill();
  g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 6; g.beginPath(); g.moveTo(14, 130); g.lineTo(242, 130); g.stroke();
  const zug = (b, ...p) => { g.lineWidth = b; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.stroke(); };
  g.beginPath(); g.arc(112, 34, 9, 0, Math.PI * 2); g.fill(); zug(13, [112, 53], [110, 80]); zug(8, [110, 82], [98, 116]); zug(8, [111, 82], [126, 114]); zug(6, [112, 56], [97, 74]); zug(6, [113, 56], [130, 72]);   // Erwachsener
  g.beginPath(); g.arc(150, 60, 7, 0, Math.PI * 2); g.fill(); zug(9, [150, 74], [149, 92]); zug(6, [149, 94], [142, 116]); zug(6, [149, 94], [158, 116]); zug(5, [150, 76], [131, 74]);   // Kind an der Hand
  g.lineWidth = 6; for (const x of [88, 168]) { g.beginPath(); g.arc(x, 194, 25, 0, Math.PI * 2); g.stroke(); } zug(6, [88, 194], [108, 164], [150, 164], [168, 194]); zug(6, [108, 164], [122, 194], [150, 164]); zug(6, [88, 194], [122, 194]); zug(6, [104, 156], [108, 164]); zug(6, [97, 155], [112, 155]); zug(6, [150, 164], [146, 148], [160, 146]);
  return c;
}
