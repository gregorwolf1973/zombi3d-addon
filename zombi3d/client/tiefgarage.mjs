// 13.12.2026 Tiefgarage Neue Mitte zeichnen (Rohbau, Schritt 1): Boden, Decke und Außenwände der beiden Arme, runde Stützen mit gelbem Sockel,
// Lichtbänder, Rampen E1–E3 mit Seitenwänden, Höhenbalken (2,8 m) über dem Tor und Glasdach, Treppen F1/F2 mit Stufen und Geländer, Aufzugschacht,
// Oberlicht am T-Knoten. Schritt 2 (Ausbau, nach dem Foto der Fahrspuren unter der Egerlandstraße): Asphalt, Mittelgasse mit Rinne und Pfeilen, Querparker,
// gelber Gehweg, Einbahnspur mit Längsparkern, Zebrastreifen an Treppen und Aufzug, Lichtbänder, rote Sprinklerrohre, geparkte Autos (gemeinsam: g.autos),
// Schild „PARKEN IM ZENTRUM“ an jeder Rampe, Höhenschild 2,8 m, grüne Ausgangsschilder. Das Innere wird nur in der Nähe gezeichnet (aktualisieren). Über Rampen und Treppen verwirft das Gelände (client/graben.mjs tgLochSetzen). Rechnung: gemeinsam/tiefgarage.mjs (gelaende.tg).
import * as THREE from 'three';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P6: Betontextur (Poly Haven dirty_concrete CC0)
import { netzHoehe, tgLochSetzen } from './graben.mjs';
import { tgArmeSetzen } from './innenschnitt.mjs';
import { autoTeile } from './garagen.mjs';
import { ufLoecher } from './unterfuehrung.mjs';

const FARBE = { boden: 0x46474a, decke: 0xc9c7c0, wand: 0xdedcd5, sockelwand: 0x8a8984, weiss: 0xe9e9e4, gelb: 0xe7bd1c, rinne: 0x333438, rohr: 0xa3271f, sockel: 0x55534f, rampe: 0x5d5d59, stufe: 0x8f8c85, kante: 0xa9a69e, balken: 0xe2b417, schacht: 0x6f7880 };

// Dreiecke sammeln: Vierecke (a, b, c, d gegen den Uhrzeigersinn von der sichtbaren Seite), eine Farbe je Fläche
class Netz {
  constructor() { this.p = []; this.c = []; }
  vier(a, b, c, d, farbe) {
    const f = new THREE.Color(farbe);
    for (const q of [a, b, c, a, c, d]) { this.p.push(q[0], q[1], q[2]); this.c.push(f.r, f.g, f.b); }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
}

export function tgZeichnen(scene, gelaende) {
  const g = gelaende?.tg?.garage; if (!g) return null;
  const T = g.T, nh = netzHoehe(gelaende), gruppe = new THREE.Group(), innen = new THREE.Group(); gruppe.name = 'tiefgarage'; innen.name = 'tiefgarage_innen'; gruppe.add(innen);
  const beton = new Netz(), deckeN = new Netz(), W = (A, l, q, y) => { const [x, z] = g.welt(A, l, q); return [x, y, z]; };
  const { boden, decke } = g;

  // ---- Gelände über Rampen und Treppen ausschneiden (bis zum Tor, samt Wänden)
  tgLochSetzen([...g.zonen.map(zn => [zn.A.ax, zn.A.az, zn.A.ux, zn.A.uz, zn.A.L, zn.A.hw + T.wand]), ...ufLoecher(gelaende.tg.uf)]);   // 24.12. + Unterführung B11
  tgArmeSetzen(g.arme.map(a => [a.A.ax, a.A.az, a.A.ux, a.A.uz, a.A.L, a.A.hw]), decke + T.decke);   // Hauswände unter dem Gelände nicht in die Garage

  // ---- Arme: Boden, Decke, Außenwände (wo außen weder der andere Arm noch eine Rampe/Treppe anschließt)
  for (const a of g.arme) {
    const A = a.A, h = A.hw;
    beton.vier(W(A, 0, h, boden), W(A, A.L, h, boden), W(A, A.L, -h, boden), W(A, 0, -h, boden), FARBE.boden);
    // Decke mit Öffnungen über Rampen und Treppen, die im Arm liegen (13.12. Gregor: in den Abgängen sah man nicht hinunter): Streifen je 0,5 m, nahe einer Zone in Zellen
    const D = 0.5, nahZ = (l0, l1) => g.zonen.some(zn => { for (const l of [l0, l1]) for (const q of [-h, 0, h]) { const [x, z] = g.welt(A, l, q), [zl, zq] = g.lokal(zn.A, x, z); if (zl > -2 && zl < zn.A.L2 + 2 && Math.abs(zq) < zn.A.hw + h + 2) return true; } return false; });
    for (let l0 = 0; l0 < A.L - 1e-6; l0 += D) {
      const l1 = Math.min(A.L, l0 + D);
      if (!nahZ(l0, l1)) { deckeN.vier(W(A, l0, -h, decke), W(A, l1, -h, decke), W(A, l1, h, decke), W(A, l0, h, decke), FARBE.decke); continue; }
      for (let q0 = -h; q0 < h - 1e-6; q0 += D) { const q1 = Math.min(h, q0 + D), [cx, cz] = g.welt(A, (l0 + l1) / 2, (q0 + q1) / 2); const Z = g.zoneAn(cx, cz, 0.05); if (!Z || Z.l >= Z.zn.A.L) deckeN.vier(W(A, l0, q0, decke), W(A, l1, q0, decke), W(A, l1, q1, decke), W(A, l0, q1, decke), FARBE.decke); }
    }
    const kanten = [[[0, -h], [A.L, -h], [0, -1]], [[A.L, -h], [A.L, h], [1, 0]], [[A.L, h], [0, h], [0, 1]], [[0, h], [0, -h], [-1, 0]]];   // [von, bis, außen (l, q)]
    for (const [[l0, q0], [l1, q1], [nl, nq]] of kanten) {
      const n = Math.max(1, Math.round(Math.hypot(l1 - l0, q1 - q0) / 0.5));
      for (let i = 0; i < n; i++) {
        const la = l0 + (l1 - l0) * i / n, qa = q0 + (q1 - q0) * i / n, lb = l0 + (l1 - l0) * (i + 1) / n, qb = q0 + (q1 - q0) * (i + 1) / n;
        // 24.12. Gregor („eine Ecke hat ein Loch, durch das ich hindurchsehen kann“): am Rand einer Öffnung (anderer Arm, Tor einer Rampe oder Treppe) in 5-cm-Stücken statt ganz oder gar nicht
        const auf = u => { const [x, z] = g.welt(A, la + (lb - la) * u + nl * 0.05, qa + (qb - qa) * u + nq * 0.05); return g.imRaum(x, z); };
        const proben = Array.from({ length: 11 }, (_, k) => auf(k / 10)), alle = proben.every(Boolean), keine = !proben.some(Boolean); if (alle) continue;
        for (let k = 0, K = keine ? 1 : 10; k < K; k++) {
          if (!keine && proben[k] && proben[k + 1]) continue;
          const l2 = la + (lb - la) * k / K, q2 = qa + (qb - qa) * k / K, l3 = la + (lb - la) * (k + 1) / K, q3 = qa + (qb - qa) * (k + 1) / K;
          beton.vier(W(A, l2, q2, boden), W(A, l3, q3, boden), W(A, l3, q3, boden + 1), W(A, l2, q2, boden + 1), FARBE.sockelwand);   // grauer Sockel, darüber weiß
          beton.vier(W(A, l2, q2, boden + 1), W(A, l3, q3, boden + 1), W(A, l3, q3, decke), W(A, l2, q2, decke), FARBE.wand);
        }
      }
    }
  }

  // ---- Rampen und Treppen
  const gelaender = [];   // [x0, y0, z0, x1, y1, z1]
  for (const zn of g.zonen) {
    const A = zn.A, h = A.hw, w = T.wand, L = A.L, treppe = zn.art === 'treppe';
    const yZ = l => zn.top + (boden - zn.top) * Math.max(0, Math.min(1, l / L));
    const oben = (l, q) => { const [x, z] = g.welt(A, l, q); return nh(x, z) + 0.1; };   // knapp über dem Geländenetz
    const N = Math.max(2, Math.ceil(L / 1));
    // 24.12. Gregor: „die Wände rechts und links sollen oben gerade sein und nicht der Bodenhöhe angepasst“ – eine waagrechte Krone je Rampe, links und rechts gleich hoch,
    // knapp über der höchsten Stelle des Geländes an den Wänden (vorher folgte sie jedem Buckel, an der Rathaus-Rampe über 1 m Unterschied)
    let krone = -Infinity; for (let l = 0; l <= L + w + 0.01; l += 0.25) for (const q of [h, h + w, -h, -h - w]) krone = Math.max(krone, oben(Math.min(l, L + w), q));
    zn.krone = krone;
    // Anlauf: 0,6 m knapp unter dem Geländenetz (deckt den Spalt an der Kante des Lochs)
    beton.vier(W(A, -0.6, h, oben(-0.6, h) - 0.16), W(A, 0.02, h, oben(0, h) - 0.1), W(A, 0.02, -h, oben(0, -h) - 0.1), W(A, -0.6, -h, oben(-0.6, -h) - 0.16), treppe ? FARBE.stufe : FARBE.rampe);
    if (!treppe) {   // Fahrbahn: oben genau am Geländenetz, dann gleichmäßig zum Garagenboden
      for (let i = 0; i < N; i++) {
        const la = L * i / N, lb = L * (i + 1) / N, ya = q => (i === 0 ? oben(0, q) - 0.1 : yZ(la)), yb = yZ(lb);
        beton.vier(W(A, la, h, ya(h)), W(A, lb, h, yb), W(A, lb, -h, yb), W(A, la, -h, ya(-h)), FARBE.rampe);
      }
      beton.vier(W(A, L, h, boden), W(A, L + T.ueber, h, boden), W(A, L + T.ueber, -h, boden), W(A, L, -h, boden), FARBE.boden);   // Fuge zum Garagenboden
    } else {   // Stufen (Auftritt + Setzstufe); die Physik geht die mittlere Schräge
      const n = Math.max(3, Math.round((zn.top - boden) / 0.175)), lauf = L / n, d = (zn.top - boden) / n;
      for (let i = 0; i < n; i++) {
        const la = i * lauf, lb = la + lauf, y = zn.top - (i + 0.5) * d, yv = i === 0 ? zn.top : zn.top - (i - 0.5) * d;
        beton.vier(W(A, la, h, y), W(A, lb, h, y), W(A, lb, -h, y), W(A, la, -h, y), FARBE.stufe);
        beton.vier(W(A, la, -h, yv), W(A, la, -h, y), W(A, la, h, y), W(A, la, h, yv), FARBE.kante);
      }
    }
    // Seitenwände: innen vom Boden der Zone bis über das Gelände, Krone, außen ein Stück herab (Bordstein)
    for (const s of [-1, 1]) {
      for (let i = 0; i < N; i++) {
        const la = L * i / N, lb = L * (i + 1) / N, qi = s * h, qa = s * (h + w);
        const ta = krone, tb = krone, ua = yZ(la) - 0.3, ub = yZ(lb) - 0.3;
        const innen = [W(A, la, qi, ua), W(A, lb, qi, ub), W(A, lb, qi, tb), W(A, la, qi, ta)];
        beton.vier(...(s > 0 ? innen : [innen[1], innen[0], innen[3], innen[2]]), FARBE.wand);
        const deckel = [W(A, la, qi, ta), W(A, lb, qi, tb), W(A, lb, qa, tb), W(A, la, qa, ta)];
        beton.vier(...(s > 0 ? deckel : [deckel[1], deckel[0], deckel[3], deckel[2]]), FARBE.kante);
        const aussen = [W(A, lb, qa, oben(lb, qa) - 0.6), W(A, la, qa, oben(la, qa) - 0.6), W(A, la, qa, ta), W(A, lb, qa, tb)];   // außen bis unter das Gelände
        beton.vier(...(s > 0 ? aussen : [aussen[1], aussen[0], aussen[3], aussen[2]]), FARBE.kante);
        if (!zn.glas || lb < L - zn.glas) gelaender.push([...W(A, la, s * (h + w / 2), ta + 1.0), ...W(A, lb, s * (h + w / 2), tb + 1.0)]);
      }
    }
    for (const s of [-1, 1]) {   // Stirnseite der Wände an der Straße
      const a = s * h, b = s * (h + w), u = Math.min(oben(0, a), oben(0, b)) - 0.6; beton.vier(W(A, 0, a, u), W(A, 0, b, u), W(A, 0, b, krone), W(A, 0, a, krone), FARBE.wand);
      // 24.12. Überstand der Zone hinter dem Tor: wo der Arm (schräg zur Rampe) noch nicht begonnen hat, fehlten Seitenwand und Decke
      const M = 20, im = l => { const [x, z] = g.welt(A, l, a + s * 0.03); return g.imArm(x, z); };
      for (let i = 0; i < M; i++) { const l2 = L + T.ueber * i / M, l3 = L + T.ueber * (i + 1) / M; if (im(l2) && im(l3)) continue;
        beton.vier(W(A, l2, a, boden), W(A, l3, a, boden), W(A, l3, a, boden + 1), W(A, l2, a, boden + 1), FARBE.sockelwand); beton.vier(W(A, l2, a, boden + 1), W(A, l3, a, boden + 1), W(A, l3, a, decke), W(A, l2, a, decke), FARBE.wand); }
    }
    { const D = 0.1; for (let l = L; l < L + T.ueber - 1e-6; l += D) for (let q = -h; q < h - 1e-6; q += 0.25) {
      const q1 = Math.min(h, q + 0.25); if ([[l, q], [l + D, q], [l, q1], [l + D, q1]].every(([a, b]) => g.imArm(...g.welt(A, a, b)))) continue;
      deckeN.vier(W(A, l, q, decke), W(A, l + D, q, decke), W(A, l + D, q1, decke), W(A, l, q1, decke), FARBE.decke); } }
    // Sturz über dem Tor: vorn (Rampe) von der Durchfahrtshöhe bis zum Gelände, Unterseite, hinten (Garage) bis zur Decke
    const yS = boden + T.durchfahrt, b = h + w, tS = Math.max(krone, oben(L, 0));
    beton.vier(W(A, L, -b, yS), W(A, L, b, yS), W(A, L, b, tS), W(A, L, -b, tS), FARBE.wand);
    beton.vier(W(A, L, b, yS), W(A, L, -b, yS), W(A, L + w, -b, yS), W(A, L + w, b, yS), FARBE.balken);
    beton.vier(W(A, L + w, b, yS), W(A, L + w, -b, yS), W(A, L + w, -b, decke), W(A, L + w, b, decke), FARBE.balken);
    beton.vier(W(A, L, b, tS), W(A, L + w, b, tS), W(A, L + w, -b, tS), W(A, L, -b, tS), FARBE.kante);
    { const u = Math.min(oben(L + w, 0), oben(L + w, b), oben(L + w, -b)) - 0.6;   // Rückseite und Enden des Sturzes bis unter das Gelände
      beton.vier(W(A, L + w, b, u), W(A, L + w, -b, u), W(A, L + w, -b, tS), W(A, L + w, b, tS), FARBE.kante);
      for (const s of [-1, 1]) beton.vier(W(A, L, s * b, u), W(A, L + w, s * b, u), W(A, L + w, s * b, tS), W(A, L, s * b, tS), FARBE.kante); }
    zn.sturzOben = tS;
  }
  const mat = texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, emissive: 0x1a1a18 }), SP.beton, 1.6, 0.65);
  const m = new THREE.Mesh(beton.geo(), mat); m.receiveShadow = true; m.castShadow = true; gruppe.add(m);
  const dm = new THREE.Mesh(deckeN.geo(), texturieren(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, emissive: 0x6a6964 }), SP.beton, 1.6, 0.5));   // von unten angestrahlt (Lichtbänder)
  dm.castShadow = true; innen.add(dm);

  // ---- Stützen (weiß, gelber Sockel) und Lichtbänder an der Decke
  const H = decke - boden, sGeo = new THREE.CylinderGeometry(T.saeulen.r, T.saeulen.r, H, 14), fGeo = new THREE.CylinderGeometry(T.saeulen.r + 0.015, T.saeulen.r + 0.015, 0.9, 14);
  const st = new THREE.InstancedMesh(sGeo, texturieren(new THREE.MeshStandardMaterial({ color: 0xe9e8e2, roughness: 0.8, emissive: 0x202020 }), SP.beton, 1.2, 0.45), g.saeulen.length);
  const fu = new THREE.InstancedMesh(fGeo, texturieren(new THREE.MeshStandardMaterial({ color: 0xe3b51b, roughness: 0.7, emissive: 0x201800 }), SP.lack, 1.0, 0.6), g.saeulen.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
  g.saeulen.forEach((s, i) => { st.setMatrixAt(i, M.makeTranslation(s.x, boden + H / 2, s.z)); fu.setMatrixAt(i, M.makeTranslation(s.x, boden + 0.45, s.z)); });
  for (const o of [st, fu]) { o.computeBoundingSphere(); o.receiveShadow = true; innen.add(o); }
  ausbau(g, innen, W);

  // ---- Geländer (Rohr) an offenen Rampen- und Treppenwänden
  if (gelaender.length) {
    const rohr = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 6), texturieren(new THREE.MeshStandardMaterial({ color: 0x8b9096, metalness: 0.6, roughness: 0.4 }), SP.lack, 0.8, 0.6), gelaender.length * 2);
    const A = new THREE.Vector3(), B = new THREE.Vector3(), U = new THREE.Vector3(0, 1, 0); let k = 0;
    for (const [x0, y0, z0, x1, y1, z1] of gelaender) {
      A.set(x0, y0, z0); B.set(x1, y1, z1); const d = B.clone().sub(A), L = d.length();
      Q.setFromUnitVectors(U, d.normalize()); rohr.setMatrixAt(k++, M.compose(P.copy(A).lerp(B, 0.5), Q, S.set(1, L, 1)));
      Q.identity(); rohr.setMatrixAt(k++, M.compose(P.set(x0, y0 - 0.5, z0), Q, S.set(1, 1, 1)));   // Pfosten
    }
    rohr.computeBoundingSphere(); gruppe.add(rohr);
  }

  // ---- Glasdächer über dem unteren Teil der Rampen (Stahlrahmen, Scheiben)
  const glas = new THREE.MeshStandardMaterial({ color: 0xbfd8e6, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false });
  const stahl = texturieren(new THREE.MeshStandardMaterial({ color: 0x4d5257, metalness: 0.7, roughness: 0.45 }), SP.lack, 1.0, 0.7);
  const gl = new Netz(), rahmen = [];
  for (const zn of g.zonen) {
    if (!zn.glas) continue;
    const A = zn.A, b = A.hw + T.wand / 2, L = A.L, l0 = L - zn.glas, y = zn.dachY;
    const krone = () => zn.krone;
    gl.vier(W(A, l0, -b, y), W(A, L, -b, y), W(A, L, b, y), W(A, l0, b, y), 0xffffff);   // Dach
    for (const s of [-1, 1]) gl.vier(W(A, l0, s * b, krone(l0, s * b)), W(A, L, s * b, krone(L, s * b)), W(A, L, s * b, y), W(A, l0, s * b, y), 0xffffff);   // Seiten
    gl.vier(W(A, L, -b, zn.sturzOben), W(A, L, b, zn.sturzOben), W(A, L, b, y), W(A, L, -b, y), 0xffffff);   // Stirn über dem Tor
    for (let l = l0; l <= L + 0.01; l += zn.glas / 4) for (const s of [-1, 1]) rahmen.push([W(A, l, s * b, krone(l, s * b)), y]);
  }
  if (gl.p.length) {
    const gm = new THREE.Mesh(gl.geo(), glas); gm.renderOrder = 2; gruppe.add(gm);
    const pf = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 1, 0.09), stahl, rahmen.length);
    rahmen.forEach(([[x, y0, z], y1], i) => pf.setMatrixAt(i, M.compose(P.set(x, (y0 + y1) / 2, z), Q.identity(), S.set(1, y1 - y0, 1))));
    pf.computeBoundingSphere(); gruppe.add(pf);
  }

  // ---- Aufzugschacht unten (oben steht das Aufzughaus der Welt) und Oberlicht am T-Knoten
  { const a = T.aufzug, sch = new THREE.Mesh(new THREE.BoxGeometry(a.b, H, a.b), texturieren(new THREE.MeshStandardMaterial({ color: FARBE.schacht, metalness: 0.5, roughness: 0.4, emissive: 0x111418 }), SP.lack, 1.5, 0.6));
    sch.position.set(a.x, boden + H / 2, a.z); innen.add(sch); }
  { const o = T.oberlicht, y = gelaende.terrainAn(o.x, o.z), r = o.b / 2;
    const sockel = new THREE.Mesh(new THREE.CylinderGeometry(r, r + 0.1, 0.6, 5), texturieren(new THREE.MeshStandardMaterial({ color: FARBE.kante, roughness: 0.9 }), SP.beton, 1.2, 0.8));
    sockel.position.set(o.x, y + 0.2, o.z); sockel.castShadow = sockel.receiveShadow = true; gruppe.add(sockel);
    const kuppel = new THREE.SphereGeometry(0.9, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), km = new THREE.MeshStandardMaterial({ color: 0xf2f4f0, roughness: 0.25, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 3; i++) { const w = i * Math.PI * 2 / 3, k = new THREE.Mesh(kuppel, km); k.position.set(o.x + Math.cos(w) * 1.3, y + 0.5, o.z + Math.sin(w) * 1.3); gruppe.add(k); }
    const hell = new THREE.Mesh(new THREE.CircleGeometry(r * 0.85, 5), new THREE.MeshBasicMaterial({ color: 0xeef4ff, side: THREE.DoubleSide }));
    hell.rotation.x = Math.PI / 2; hell.position.set(o.x, decke - 0.02, o.z); innen.add(hell); }

  // Schilder an den Rampen (oben am Glashaus „PARKEN IM ZENTRUM“, am Torbalken 2,8 m)
  for (const zn of g.zonen) {
    if (zn.art !== 'rampe') continue;
    const A = zn.A, b = A.hw + T.wand, wA = Math.atan2(A.ux, A.uz);
    const [sx, sz] = g.welt(A, A.L - zn.glas - 0.08, 0);
    gruppe.add(schild(parkSchild(EINFAHRT[zn.name] ?? 'EINFAHRT'), 2 * b + 0.6, 1.45, sx, zn.dachY - 0.75, sz, wA + Math.PI, 0x1d5fc4));
    const [hx, hz] = g.welt(A, A.L - 0.03, 0);
    gruppe.add(schild(hoehenSchild(), 0.75, 0.75, hx, boden + T.durchfahrt + 0.45, hz, wA + Math.PI, null));
  }
  // grüne Ausgangsschilder unten an Treppen und Aufzug
  for (const zn of g.zonen) {
    if (zn.art !== 'treppe') continue;
    const A = zn.A, [x, z] = g.welt(A, A.L + 0.8, 0);
    innen.add(schild(ausgangSchild('AUSGANG'), 1.3, 0.36, x, decke - 0.3, z, Math.atan2(A.ux, A.uz), 0x1b8a3c));
  }
  { const a = T.aufzug, arm = g.arme.find(r => (([l, q]) => l >= 0 && l <= r.A.L && Math.abs(q) <= r.A.hw)(g.lokal(r.A, a.x, a.z)));
    if (arm) { const [, q] = g.lokal(arm.A, a.x, a.z), w = Math.atan2(arm.A.ux, arm.A.uz) + (q > 0 ? -Math.PI / 2 : Math.PI / 2), nx = Math.sin(w), nz = Math.cos(w);
      innen.add(schild(ausgangSchild('AUFZUG'), 1.1, 0.36, a.x + nx * (a.b / 2 + 0.02), boden + 2.4, a.z + nz * (a.b / 2 + 0.02), w, 0x1b8a3c)); } }

  scene.add(gruppe);
  // Inneres nur zeichnen, wenn die Kamera nah ist: unter der Erde oder bis 45 m an einer Rampe/Treppe (von dort sieht man hinein)
  const G = g.garage ?? g, zN = G.zonen.map(zn => G.welt(zn.A, zn.A.L, 0));   // 24.12. g ist der Verbund mit der Unterführung an der B11: dort „nah“ zeichnete die ganze Garage mit
  return {
    gruppe, innen,
    aktualisieren(k) {
      gruppe.visible = G.nah(k.x, k.z, 250);
      const unten = gruppe.visible && G.nah(k.x, k.z) && k.y < gelaende.terrainAn(k.x, k.z) - 0.5;
      innen.visible = gruppe.visible && (unten || zN.some(([x, z]) => Math.hypot(k.x - x, k.z - z) < 45));
      if (!unten) return 0;   // Hallanteil (client/ton.mjs hallSetzen): im Untergeschoss voll, in Rampen/Treppen ab halber Tiefe ansteigend
      const Z = G.zoneAn(k.x, k.z); return Z && Z.l < Z.zn.A.L ? Math.max(0, Math.min(1, (Z.p - 0.4) / 0.5)) : 1;
    },
  };
}

const EINFAHRT = { E1: 'EINFAHRT RATHAUS', E2: 'EINFAHRT NORD', E3: 'EINFAHRT SÜD' };
// Schild als dünne Platte: vorn Bild (Canvas), hinten Farbe (null: Rückseite grau)
function schild(c, b, h, x, y, z, yaw, rueck) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const vorn = new THREE.MeshBasicMaterial({ map: t }), sonst = new THREE.MeshStandardMaterial({ color: rueck ?? 0x8a8d90, roughness: 0.6 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(b, h, 0.06), [sonst, sonst, sonst, sonst, vorn, sonst]);
  m.position.set(x, y, z); m.rotation.y = yaw; return m;
}
const leinwand = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const verbot = (g, x, y, r) => { g.fillStyle = '#d8232a'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.fillRect(x - r * 0.62, y - r * 0.17, r * 1.24, r * 0.34); };
const pfeilRund = (g, x, y, r) => { g.strokeStyle = '#fff'; g.lineWidth = r * 0.16; g.beginPath(); g.arc(x, y, r * 0.9, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(x, y - r * 0.55); g.lineTo(x, y + r * 0.45); g.moveTo(x - r * 0.4, y + 0.05 * r); g.lineTo(x, y + r * 0.5); g.lineTo(x + r * 0.4, y + 0.05 * r); g.stroke(); };
// „PARKEN IM ZENTRUM“ nach dem Vorbild an der Rathaus-Einfahrt (selbst gezeichnet): großes P, oben Schrift, unten Ausfahrt (Verbot) und Einfahrt (Pfeile), grüne Anzeige
function parkSchild(einfahrt) {
  const [c, g] = leinwand(1600, 280);
  g.fillStyle = '#1d5fc4'; g.fillRect(0, 0, 1600, 280); g.strokeStyle = '#e8eef8'; g.lineWidth = 6; g.strokeRect(6, 6, 1588, 268);
  g.fillStyle = '#fff'; g.font = 'bold 230px sans-serif'; g.textBaseline = 'middle'; g.fillText('P', 40, 150);
  g.font = '82px sans-serif'; g.fillText('PARKEN IM', 260, 82); const w = g.measureText('PARKEN IM ').width; g.font = 'bold 82px sans-serif'; g.fillText('ZENTRUM', 260 + w, 82);
  g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(260, 140, 1300, 4);
  g.fillStyle = '#fff'; g.font = '62px sans-serif';
  verbot(g, 300, 212, 30); g.fillText('AUSFAHRT', 345, 214); const a = g.measureText('AUSFAHRT').width; verbot(g, 380 + a, 212, 30);
  const x0 = 480 + a; pfeilRund(g, x0, 212, 32); g.fillText(einfahrt, x0 + 45, 214); const e = g.measureText(einfahrt).width; pfeilRund(g, x0 + 85 + e, 212, 32);
  g.fillStyle = '#111'; g.fillRect(1330, 30, 240, 80); g.fillStyle = '#39e05a'; g.font = 'bold 44px monospace'; g.fillText('FREI', 1395, 72);
  return c;
}
function hoehenSchild() {
  const [c, g] = leinwand(256, 256);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#d8232a'; g.lineWidth = 30; g.beginPath(); g.arc(128, 128, 106, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#111'; g.font = 'bold 70px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('2,8 m', 128, 132);
  g.beginPath(); g.moveTo(128, 40); g.lineTo(112, 62); g.lineTo(144, 62); g.fill(); g.beginPath(); g.moveTo(128, 222); g.lineTo(112, 200); g.lineTo(144, 200); g.fill();
  return c;
}
function ausgangSchild(text) {
  const [c, g] = leinwand(512, 140);
  g.fillStyle = '#1b8a3c'; g.fillRect(0, 0, 512, 140); g.fillStyle = '#fff'; g.font = 'bold 68px sans-serif'; g.textBaseline = 'middle'; g.fillText(text, 30, 74);
  g.lineWidth = 12; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(400, 70); g.lineTo(480, 70); g.moveTo(450, 40); g.lineTo(482, 70); g.lineTo(450, 100); g.stroke();
  return c;
}

// ---- Ausbau unten: Markierungen, Lichtbänder, Rohre, Autos
function ausbau(g, innen, W) {
  const T = g.T, P = T.parken, { boden, decke } = g, yM = boden + 0.012;
  const mark = new Netz(), frei = (x, z) => g.imArm(x, z) && !(g.zoneAn(x, z)?.p <= 1);
  const flach = (A, l0, l1, q0, q1, f) => mark.vier(W(A, l0, q1, yM), W(A, l1, q1, yM), W(A, l1, q0, yM), W(A, l0, q0, yM), f);
  const pfeil = (A, l, q, d, f) => {   // d = ±1 Fahrtrichtung entlang l
    flach(A, l - d * 1.2, l + d * 0.4, q - 0.12, q + 0.12, f);
    const s = W(A, l + d * 1.3, q, yM), a = W(A, l + d * 0.35, q - 0.5, yM), b = W(A, l + d * 0.35, q + 0.5, yM);
    mark.vier(a, s, b, b, f);
  };
  const rinnen = [], lichter = [], rohre = [];
  g.arme.forEach(a => {
    const A = a.A, wA = Math.atan2(A.ux, A.uz);
    for (let l = 0; l < A.L; l += 1) {
      const [x, z] = g.welt(A, l + 0.5, 0); if (!frei(x, z)) continue;
      flach(A, l, l + 1, -0.15, 0.15, FARBE.rinne);   // Rinne mit Gitter (helle Ränder)
      for (const q of [-0.15, 0.15]) flach(A, l, l + 1, q - 0.025, q + 0.025, 0x7a7c80);
      for (const s of [-1, 1]) {
        const [wx, wz] = g.welt(A, l + 0.5, s * (P.weg[0] + P.weg[1]) / 2);
        if (l >= P.l0 - 3 && l < A.L - P.ende + 3 && frei(wx, wz)) flach(A, l, l + 1, s > 0 ? P.weg[0] : -P.weg[1], s > 0 ? P.weg[1] : -P.weg[0], FARBE.gelb);   // Gehweg
      }
    }
    for (let l = 14; l < A.L - 8; l += 24) {   // Pfeile: rechts fahren (links ist +q)
      for (const [q, d] of [[-1.75, 1], [1.75, -1], [-12.2, -1], [12.2, 1]]) { const [x, z] = g.welt(A, l, q); if (frei(x, z)) pfeil(A, l, q, d, FARBE.weiss); }
    }
    // Lichtbänder über der Mittelgasse und den Einbahnspuren, Sprinklerrohre
    for (let l = 1; l < A.L - 1; l += 1.7) for (const q of [-2.4, 2.4, -12.2, 12.2]) { const [x, z] = g.welt(A, l, q); if (g.imArm(x, z)) lichter.push([x, z, wA]); }
    for (const q of [-6.2, 6.2, -14.8, 14.8]) { const [x0, z0] = g.welt(A, 0.3, q), [x1, z1] = g.welt(A, A.L - 0.3, q); rohre.push([x0, z0, x1, z1]); }
  });
  // Stellplätze: weiße Trennlinien; Zebrastreifen über die Mittelgasse vor Treppen und Aufzug
  for (const b of g.buchten) { const A = g.arme[b.arm].A; for (const l of [b.l0, b.l1]) flach(A, l - 0.06, l + 0.06, Math.min(b.q0, b.q1), Math.max(b.q0, b.q1), FARBE.weiss); if (!b.quer) flach(A, b.l0, b.l1, b.q0 - 0.06, b.q0 + 0.06, FARBE.weiss); }
  const zebra = (x, z) => { const a = g.arme.find(r => (([l, q]) => l >= 0 && l <= r.A.L && Math.abs(q) <= r.A.hw)(g.lokal(r.A, x, z))); if (!a) return; const [l] = g.lokal(a.A, x, z);
    for (let q = -3.25; q < 3.3; q += 1.0) flach(a.A, l - 1.25, l + 1.25, q, q + 0.5, FARBE.gelb); };
  for (const zn of g.zonen) if (zn.art === 'treppe') zebra(...g.welt(zn.A, zn.A.L + 1.5, 0));
  zebra(T.aufzug.x, T.aufzug.z);
  const mm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mk = new THREE.Mesh(mark.geo(), mm); mk.receiveShadow = true; innen.add(mk);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1), Y = new THREE.Vector3(0, 1, 0);
  const li = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.06, 1.45), new THREE.MeshBasicMaterial({ color: 0xf4f7ff }), lichter.length);
  lichter.forEach(([x, z, r], i) => { Q.setFromAxisAngle(Y, r); li.setMatrixAt(i, M.compose(V.set(x, decke - 0.04, z), Q, S)); });
  li.computeBoundingSphere(); innen.add(li);
  const ro = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8), texturieren(new THREE.MeshStandardMaterial({ color: FARBE.rohr, roughness: 0.5 }), SP.lack, 0.8, 0.6), rohre.length);
  rohre.forEach(([x0, z0, x1, z1], i) => { const L = Math.hypot(x1 - x0, z1 - z0); Q.setFromUnitVectors(Y, V.set(x1 - x0, 0, z1 - z0).normalize()); ro.setMatrixAt(i, M.compose(V.set((x0 + x1) / 2, decke - 0.18, (z0 + z1) / 2), Q, S.set(1, L, 1))); });
  ro.computeBoundingSphere(); innen.add(ro); S.set(1, 1, 1);
  // geparkte Autos: je Modellart und Teil ein InstancedMesh (Modelle wie in den offenen Garagen, client/garagen.mjs)
  const jeArt = new Map(); for (const c of g.autos) { if (!jeArt.has(c.art)) jeArt.set(c.art, []); jeArt.get(c.art).push(c); }
  for (const [art, liste] of jeArt) autoTeile(art).then(tl => {
    if (!tl) return;
    for (const t of tl) {
      const im = new THREE.InstancedMesh(t.geo, t.mat, liste.length), W0 = new THREE.Matrix4(), R = new THREE.Matrix4();
      liste.forEach((c, i) => { W0.makeRotationY(c.yaw).setPosition(c.x, boden + 0.02, c.z); im.setMatrixAt(i, R.copy(W0).multiply(t.m)); });
      im.computeBoundingSphere(); im.receiveShadow = true; innen.add(im);
    }
  });
}
