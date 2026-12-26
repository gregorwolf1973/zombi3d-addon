// 19.12. LVL2 Stufe 4: Sperren und Netze der Verteidigungslinie zeichnen (verteidigung.json; Kollision: gemeinsam/sperren.mjs, Erdwerke: client/erdwerke.mjs).
// Drachenzähne (Beton), Panzerigel (Stahlträger), Baumverhau (Stämme), Stacheldraht (client/raender.mjs drahtNetz), Sandsäcke vor den Kampfständen,
// Tarnnetze über Grabenstücken und Panzerdeckungslöchern, Drohnennetze als Tunnel über den Verbindungsgräben, Unterstände als Erdhügel.
import * as THREE from 'three';
import { ZAHN, IGEL } from '../gemeinsam/sperren.mjs';
import { drahtNetz } from './raender.mjs';
import { zeltNetz, reihe, zeltTeileZeichnen } from './tarnzelt.mjs';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { EW_PROFIL } from '../gemeinsam/erdwerke.mjs';
import { stammGeometrie, STAMM } from './stammbau.mjs';
import { tarnTextur } from './graben.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. Beton, Rost, Rinde (Gregor: „Drachenzähne mit Textur, alles mehr Realität“)
import { schneeAuf } from './schnee.mjs';   // 26.12. Wetrowsk

const zufall = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const FELD = 250;

function instanzen(geo, mat, liste, setzen, name) {
  if (!liste.length) return null;
  const im = new THREE.InstancedMesh(geo, mat, liste.length), O = new THREE.Object3D();
  liste.forEach((e, i) => { O.position.set(0, 0, 0); O.rotation.set(0, 0, 0); O.scale.set(1, 1, 1); setzen(O, e, i); O.updateMatrix(); im.setMatrixAt(i, O.matrix); });
  im.castShadow = im.receiveShadow = true; im.name = name; im.computeBoundingSphere?.(); return im;
}

// Netzbahn entlang einer Linie: halbe Breite B, Höhe über dem Gelände hq(q) (q quer, Rand = ±B)
function bahn(P, B, hq, gel, mat, schritt = 0.5, nq = 10) {
  const pos = [], uv = [], idx = []; let s = 0, reihen = 0;
  for (let i = 0; i + 1 < P.length; i++) {
    const a = P[i], b = P[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01) continue;
    const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, k = Math.max(1, Math.ceil(L / schritt));
    for (let j = i ? 1 : 0; j <= k; j++) {
      const t = L * j / k, x = a[0] + ux * t, z = a[1] + uz * t;
      for (let n = 0; n <= nq; n++) { const q = -B + 2 * B * n / nq, xx = x - uz * q, zz = z + ux * q; pos.push(xx, Math.max(gel.terrainAn(xx, zz), gel.hoeheAn(xx, zz)) + hq(q, s + t), zz);   /* 20.12. über Wall und Brustwehr (vorher stachen sie durch das Netz: „zerrissene Netze“) */ uv.push((s + t) / 1.6, (q + B) / 1.6); }
      reihen++;
    }
    s += L;
  }
  for (let r = 0; r + 1 < reihen; r++) for (let n = 0; n < nq; n++) { const a = r * (nq + 1) + n, d = a + nq + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; return m;
}
let drohnenTex = null;
function drohnenTextur() {   // Fischernetz: dunkle Maschen 10 cm, Rest durchsichtig
  if (drohnenTex) return drohnenTex;
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  g.strokeStyle = 'rgba(52,58,44,1)'; g.lineWidth = 4;   // 20.12. dicker: dünne Maschen fielen in der Ferne unter alphaTest weg (Netz wirkte zerrissen)
  for (let k = 0; k <= N; k += N / 8) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, N); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(N, k); g.stroke(); }
  drohnenTex = new THREE.CanvasTexture(c); drohnenTex.wrapS = drohnenTex.wrapT = THREE.RepeatWrapping; drohnenTex.colorSpace = THREE.SRGBColorSpace; drohnenTex.anisotropy = 4;
  return drohnenTex;
}

export function sperrenZeichnen(scene, daten) {
  const V = daten.vtg, gel = daten.gelaende; if (!V || !gel) return null;
  const t0 = performance.now(), gruppe = new THREE.Group(); gruppe.name = 'sperren';
  const h = (x, z) => gel.hoeheAn(x, z), r = zufall(1973);
  // Drachenzähne: Pyramidenstumpf, Beton mit leichter Farbstreuung
  const zahnGeo = new THREE.CylinderGeometry(ZAHN.oben / Math.SQRT2, ZAHN.unten / Math.SQRT2, ZAHN.h + 0.15, 4, 1); zahnGeo.rotateY(Math.PI / 4); zahnGeo.translate(0, (ZAHN.h + 0.15) / 2 - 0.15, 0);
  const zaehne = instanzen(zahnGeo, texturieren(new THREE.MeshStandardMaterial({ color: 0x9a968c, roughness: 0.92 }), SP.beton, 1.3, 0.95, 0.38), V.drachenzaehne ?? [], (O, [x, z, w]) => { O.position.set(x, h(x, z), z); O.rotation.set((r() - 0.5) * 0.06, w, (r() - 0.5) * 0.06); }, 'drachenzaehne');
  if (zaehne) { const c = new THREE.Color(); for (let i = 0; i < zaehne.count; i++) { c.setHSL(0.11, 0.05, 0.5 + (r() - 0.5) * 0.12); zaehne.setColorAt(i, c); } gruppe.add(zaehne); }
  // Panzerigel: drei Stahlträger, je zwei Instanzen-Teile kreuzweise
  const traeger = new THREE.BoxGeometry(0.16, 0.16, IGEL.arm);
  const igelTeile = (V.igel ?? []).flatMap(([x, z, w]) => [0, 1, 2].map(k => [x, z, w, k]));
  const igel = instanzen(traeger, texturieren(new THREE.MeshStandardMaterial({ color: 0x4e4440, roughness: 0.8, metalness: 0.3 }), SP.rost, 0.9, 0.8), igelTeile, (O, [x, z, w, k]) => {
    O.position.set(x, h(x, z) + 0.55, z);
    if (k === 0) O.rotation.set(0.62, w, 0); else if (k === 1) O.rotation.set(-0.62, w + Math.PI / 2, 0); else O.rotation.set(Math.PI / 2, w + Math.PI / 4, 0.62);
  }, 'panzerigel'); if (igel) gruppe.add(igel);
  // Baumverhau: liegende Stämme (entlang der Gier), leicht gekippt
  // 20.12. Gregor („zu gerade, ohne Äste, mit runden Zylinder-Enden“): vier krumme Stämme mit Ästen und gesplitterten Enden (client/stammbau.mjs), je Instanz auf Länge/Dicke skaliert, zufällig herum gedreht
  const VH = V.verhau ?? [], kipp = VH.map(() => (r() - 0.5) * 0.12), rk = zufall(1974), farben = VH.map(() => { const w = rk(); return new THREE.Color(w < 0.45 ? 0x1d1915 : w < 0.75 ? 0x3a2e24 : 0x5c4632).multiplyScalar(0.9 + rk() * 0.2); });   // Kulisse: verkohlt, angekohlt, Holz
  const vhMat = texturieren(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), SP.rinde, 0.9, 0.95);
  // 21.12. vom Panzer überrollt (server/zerstoerung.mjs walzen, 'wz' v): der Stamm bricht und wird flach in den Boden gedrückt (VH_PLATT der Dicke, in 0,2 s)
  const VH_PLATT = 0.35, vhPlatz = new Map(), vhStand = new Map(), vhOrt = (O, i, k) => { const [x, z, w, l, d] = VH[i], dreh = (i * 7919) % 2 ? Math.PI : 0; O.position.set(x, h(x, z) + d * k / 2 - 0.05, z); O.rotation.set(kipp[i] * k, w + dreh, 0); O.scale.set(d / STAMM.d * (1 + 0.25 * (1 - k)), d / STAMM.d * k, l / STAMM.l); };
  const vhO = new THREE.Object3D(), vhSetzen = (i, k) => { const p = vhPlatz.get(i); if (!p) return; vhStand.set(i, k); vhOrt(vhO, i, k); vhO.updateMatrix(); p.netz.setMatrixAt(p.n, vhO.matrix); p.netz.instanceMatrix.needsUpdate = true; };
  gruppe.verhau = {
    lage: i => VH[i] ?? null,
    platt: (i, sofort = false) => { if (!VH[i] || (vhStand.get(i) ?? 1) < 1) return false; if (sofort || typeof requestAnimationFrame !== 'function') { vhSetzen(i, VH_PLATT); return true; } const t0 = performance.now(), los = () => { const t = Math.min(1, (performance.now() - t0) / 200); vhSetzen(i, 1 - (1 - VH_PLATT) * t); if (t < 1) requestAnimationFrame(los); }; vhSetzen(i, 0.99); requestAnimationFrame(los); return true; },
  };
  for (let v = 0; v < 4; v++) {
    const nr = VH.map((_, i) => i).filter(i => i % 4 === v), geo = stammGeometrie(v + 1);
    const vh = instanzen(geo, vhMat, nr, (O, i) => vhOrt(O, i, 1), 'baumverhau');
    if (vh) { nr.forEach((i, j) => { vh.setColorAt(j, farben[i]); vhPlatz.set(i, { netz: vh, n: j }); }); gruppe.add(vh); }
  }
  // Unterstände: flacher Erdhügel über dem Raum, Eingang zum Verbindungsgraben
  const huegel = new THREE.SphereGeometry(1, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const unterst = (V.stuetzpunkte ?? []).flatMap(sp => sp.unterstand ?? []);
  const uh = instanzen(huegel, new THREE.MeshStandardMaterial({ color: 0x5b4a33, roughness: 1 }), unterst, (O, u) => { O.position.set(u.x, h(u.x, u.z) - 0.1, u.z); O.rotation.set(0, u.w, 0); O.scale.set((u.b ?? 2) / 2 + 0.7, 0.8, (u.l ?? 3) / 2 + 0.7); }, 'unterstaende');
  if (uh) gruppe.add(uh);
  // Stacheldraht: Rollen à 5 m, je 250-m-Feld ein Netz
  const felder = new Map();
  for (const l of V.draht ?? []) for (let i = 0; i + 1 < l.length; i++) {
    const [ax, az] = l[i], [bx, bz] = l[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, k = Math.floor(mx / FELD) + '|' + Math.floor(mz / FELD);
    (felder.get(k) ?? felder.set(k, []).get(k)).push([mx, mz, Math.atan2(bx - ax, bz - az), L / 2]);
  }
  for (const rollen of felder.values()) { const m = drahtNetz(rollen, h); if (m) { m.name = 'stacheldraht'; gruppe.add(m); } }
  // 20.12. Gregor: keine Sandsäcke mehr an den Kampfständen der Gräben (schwebten auf der Brustwehr, wirkten wie Fremdkörper)
  const saecke = [];
  // Netze
  const tarn = new THREE.MeshStandardMaterial({ map: tarnTextur(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1 });
  const drohne = new THREE.MeshStandardMaterial({ map: drohnenTextur(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1, color: 0x9aa58a });
  const pfosten = [], zelt = { netze: [], pfosten: [], seile: [], heringe: [] }, GB = EW_PROFIL.graben.oben + 0.45;
  // Grabennetz je Linienstück: Pfosten beidseits neben dem Graben alle ~3 m, Seiten abgespannt, Enden nur an den Linienenden
  const grabenZelt = (P, h) => { for (let i = 0; i + 1 < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az); if (L < 1) continue;
    const u = reihe(-L / 2, L / 2, 3);
    zeltNetz({ x: (ax + bx) / 2, z: (az + bz) / 2, richtung: Math.atan2(bx - ax, bz - az), u0: -L / 2 - (i ? 0.4 : 0.9), u1: L / 2 + (i + 2 < P.length ? 0.4 : 0.9), v0: -GB - 1.1, v1: GB + 1.1,
      offen: { hinten: i > 0, vorn: i + 2 < P.length }, pfosten: u.flatMap(q => [[q, -GB, h], [q, GB, h]]) }, gel, zelt); } };
  for (const sp of V.stuetzpunkte ?? []) for (const n of sp.netze ?? []) {
    if (n.art === 'tarn') grabenZelt(n.p, 1.0);   // 21.12. auf Pfosten wie ein Zelt (vorher flach auf der Grabenkante)
    else if (n.art === 'drohne') {
      gruppe.add(bahn(n.p, 1.7, q => (Math.abs(q) < 1.25 ? 2.3 + 0.08 * Math.cos(q * 2.5) : 2.3 * (1.7 - Math.abs(q)) / 0.45 + 0.02), gel, drohne, 0.6, 12));
      for (let i = 0; i + 1 < n.p.length; i++) { const [ax, az] = n.p[i], [bx, bz] = n.p[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
        for (let t = 0; t < L; t += 4) for (const s of [-1.25, 1.25]) pfosten.push([ax + ux * t - uz * s, az + uz * t + ux * s]); }
    }
  }
  for (const p of V.panzerstellungen ?? []) {   // 21.12. Tarnnetz über dem Panzerdeckungsloch auf Pfosten an beiden Seiten und vorn, hinten offen (Ausfahrt über die Rampe), hoch genug für den Turm
    const W = EW_PROFIL.panzerloch.oben + 0.6, L = p.l / 2, seite = reihe(-L, L + 0.8, 3.2);
    zeltNetz({ x: p.x, z: p.z, richtung: p.blick, u0: -L - 1.2, u1: L + 2.4, v0: -W - 1.3, v1: W + 1.3, aus: 1.3, durchhang: 0.018, offen: { hinten: true },
      pfosten: [...seite.flatMap(u => [[u, -W, 2.35], [u, W, 2.35]]), [L + 1.1, 0, 2.75]] }, gel, zelt);
  }
  const pf = instanzen(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6).translate(0, 1.15, 0), texturieren(new THREE.MeshStandardMaterial({ color: 0x4e3d2a, roughness: 0.9 }), SP.rinde, 0.7, 0.9), pfosten, (O, [x, z]) => O.position.set(x, gel.terrainAn(x, z), z), 'netzpfosten');
  if (pf) gruppe.add(pf);
  // 19.12. Gregors Frontbild: überdachte Grabenstücke – Rundhölzer quer über den Graben (alle 0,55 m), darüber Maschendraht; je Graben höchstens ein Abschnitt (~45 %)
  const tarnPkt = (V.stuetzpunkte ?? []).flatMap(sp => (sp.netze ?? []).flatMap(n => n.p)), balken = [], decke = [];
  (V.erdwerke?.linien ?? []).forEach((l, li) => {
    if (l.art !== 'graben' || l.p.length < 4 || (Math.sin(li * 12.9898 + 4.1) * 43758.5453 % 1 + 1) % 1 > 0.45) return;
    const k = 1 + (li % (l.p.length - 3)), [ax, az] = l.p[k], [bx, bz] = l.p[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < 3) return;
    if (tarnPkt.some(([x, z]) => Math.hypot(x - (ax + bx) / 2, z - (az + bz) / 2) < 5)) return;
    const ux = (bx - ax) / L, uz = (bz - az) / L, t0 = 0.6, t1 = L - 0.6;
    for (let t = t0; t <= t1; t += 0.2) {   /* 20.12. Gregor („Soldat steht in der Luft“): Hölzer dicht an dicht statt alle 0,55 m – man sieht, worauf er steht */ const x = ax + ux * t, z = az + uz * t, hl = gel.terrainAn(x - uz * 0.95, z + ux * 0.95), hr = gel.terrainAn(x + uz * 0.95, z - ux * 0.95); balken.push([x, z, Math.atan2(ux, uz), (hl + hr) / 2 + 0.07, r()]); }
    decke.push([[ax + ux * t0, az + uz * t0], [ax + ux * t1, az + uz * t1]]);
  });
  const rund = new THREE.CylinderGeometry(0.085, 0.095, 1.95, 7, 1); rund.rotateZ(Math.PI / 2);
  const bm = instanzen(rund, texturieren(new THREE.MeshStandardMaterial({ color: 0x5a4430, roughness: 0.95 }), SP.rinde, 0.7, 0.9), balken, (O, [x, z, w, y, f]) => { O.position.set(x, y, z); O.rotation.set(0, w, (f - 0.5) * 0.08); O.scale.set(1, 0.85 + 0.3 * f, 0.85 + 0.3 * f); }, 'grabendecke');
  if (bm) gruppe.add(bm);
  for (const p of decke) gruppe.add(bahn(p, 1.0, () => 0.17, gel, drohne, 0.5, 4));
  for (const p of decke) grabenZelt(p, 1.05);   // 21.12. Gregor: Tarnnetz auf Pfosten auch über den abgedeckten Grabenstücken
  // 21.12. Gregor: auch über einigen Kampfständen – vorn offen und höher (Schießscharte), hinten und seitlich abgespannt; nicht neben anderen Netzen
  const netzOrte = [...tarnPkt, ...decke.flat()];
  (V.erdwerke?.staende ?? []).forEach((k, i) => {
    if ((k.art !== 'kampf' && k.art !== 'mg') || (Math.sin(i * 7.31 + 2.2) * 43758.5453 % 1 + 1) % 1 > 0.35) return;
    if (netzOrte.some(([x, z]) => Math.hypot(x - k.x, z - k.z) < 7)) return;
    const x = k.x + Math.sin(k.blick) * 0.3, z = k.z + Math.cos(k.blick) * 0.3;
    zeltNetz({ x, z, richtung: k.blick, u0: -2.1, u1: 2.5, v0: -2.0, v1: 2.0, aus: 0.9, offen: { vorn: true }, pfosten: [[1.75, -1.45, 1.5], [1.75, 1.45, 1.5], [-1.1, -1.45, 1.2], [-1.1, 1.45, 1.2]] }, gel, zelt);
    netzOrte.push([k.x, k.z]);
  });
  zeltTeileZeichnen(gruppe, zelt, { netzMat: tarn, pfostenMat: texturieren(new THREE.MeshStandardMaterial({ color: 0x4e3d2a, roughness: 0.9 }), SP.rinde, 0.7, 0.9), mergeGeometries });
  // 20.12. Gregor („Gras in den Wänden“): die überhängenden Grasbüschel an den Grabenkanten (19.12.) sind wieder weg
  scene.add(schneeAuf(gruppe));
  console.log(`[sperren] ${V.drachenzaehne?.length ?? 0} Zähne, ${V.igel?.length ?? 0} Igel, ${V.verhau?.length ?? 0} Stämme, ${saecke.length} Sandsackreihen, ${gruppe.children.length} Netze in ${Math.round(performance.now() - t0)} ms`);
  return gruppe;
}
