// 20.12. Gregor: „Zivilisten in Königsdorf … verlege sie weit hinter die Front in ein Auffanglager.“ Das Lager zeichnen (Lage, Zaun und Zelte: gemeinsam/auffanglager.mjs,
// Kollision dort; Zivilisten: server/menschen.mjs): festgetretener Boden und Schotterweg zur Straße, Bauzaun mit offenem Tor, Gruppenzelte und Feldküche (client/feldlager.mjs),
// Dixi-Klos, Wasserkanister, Rotkreuz-Tafel, Rettungswagen und Unimog (Modelle der Fahrzeuge, nur Kulisse). Alles aus Eigenbau, nichts Fremdes.
import * as THREE from 'three';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { Feldlager } from './feldlager.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { LAGER, lagerFuer, welt, zaunFelder, torFluegel, ZELTE, TISCHE, KUECHE, KISTEN, KLOS, KANISTER, SCHILD, FAHRZEUGE_LAGER, WEG_ZUR_STRASSE } from '../gemeinsam/auffanglager.mjs';

const zufall = s => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const leinwand = (b, h = b) => { const c = document.createElement('canvas'); c.width = b; c.height = h; return c; };
const tex = (c, wdh = false) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; if (wdh) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const cm = v => Math.round(v * 100), mrad = v => Math.round(v * 1000);

// festgetretener Boden: Lehm und Splitt, an den Rändern ausgefranst (ein Quadrat von 60 m, das Lager liegt in der Mitte)
function bodenTextur(r) {
  const N = 1024, c = leinwand(N), g = c.getContext('2d'), M = 60, px = m => m / M * N, hx = (LAGER.halbX + 1.6) / M, hz = (LAGER.halbZ + 1.6) / M;
  g.clearRect(0, 0, N, N);
  for (let i = 0; i < 9000; i++) {   // Flecken, die zum Rand hin dünner werden
    const x = 0.5 + (r() - 0.5) * 2 * hx * 1.04, y = 0.5 + (r() - 0.5) * 2 * hz * 1.06, e = Math.min(1 - Math.abs(x - 0.5) / hx, 1 - Math.abs(y - 0.5) / hz);
    if (e <= 0 || r() > Math.min(1, e * 6 + 0.04) || false) continue;
    const k = 112 + r() * 36, rad = px(0.2 + r() * 0.7); g.fillStyle = `rgba(${k + 14},${k + 4},${k - 14},${0.22 + r() * 0.3})`;
    g.beginPath(); g.ellipse(x * N, y * N, rad, rad * (0.5 + r() * 0.5), r() * 6.28, 0, 6.28); g.fill();
  }
  for (let i = 0; i < 5000; i++) { const x = 0.5 + (r() - 0.5) * 2 * hx * 0.98, y = 0.5 + (r() - 0.5) * 2 * hz * 0.98; g.fillStyle = r() < 0.5 ? 'rgba(70,58,42,0.5)' : 'rgba(176,166,146,0.55)'; g.fillRect(x * N, y * N, 1 + r() * 2.5, 1 + r() * 2); }
  return tex(c);
}
function wegTextur(r) {   // Schotterstreifen quer zur Fahrtrichtung (v), Ränder ausgefranst, Fahrspuren
  const W = 256, H = 512, c = leinwand(W, H), g = c.getContext('2d');
  for (let i = 0; i < 2600; i++) {
    const v = r(), y = r() * H, e = 1 - Math.abs(v - 0.5) * 2; if (r() > Math.min(1, e * 4 + 0.05)) continue;
    const k = 118 + r() * 60; g.fillStyle = `rgba(${k + 10},${k + 2},${k - 14},${0.4 + r() * 0.45})`; const rad = 2 + r() * 7; g.beginPath(); g.ellipse(v * W, y, rad, rad * 0.8, 0, 0, 6.28); g.fill();
  }
  g.fillStyle = 'rgba(70,58,44,0.28)'; for (const v of [0.34, 0.66]) g.fillRect(v * W - 6, 0, 12, H);
  return tex(c, true);
}
function gitterTextur() {   // Schweißgitter des Bauzauns
  const c = leinwand(64), g = c.getContext('2d'); g.strokeStyle = 'rgba(86,90,88,1)'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 2.5); g.lineTo(64, 2.5); g.moveTo(2.5, 0); g.lineTo(2.5, 64); g.stroke();
  return tex(c, true);
}
function schildTextur() {
  const c = leinwand(1024, 512), g = c.getContext('2d');
  g.fillStyle = '#f2f1ec'; g.fillRect(0, 0, 1024, 512); g.strokeStyle = '#b2261e'; g.lineWidth = 14; g.strokeRect(10, 10, 1004, 492);
  g.fillStyle = '#c4271e'; g.fillRect(120, 116, 80, 280); g.fillRect(20, 216, 280, 80);   // Kreuz wie das Rote Kreuz: vier gleich lange Balken
  g.fillStyle = '#222'; g.textAlign = 'left'; g.font = 'bold 72px sans-serif'; g.fillText('AUFFANGLAGER', 320, 232); g.font = '40px sans-serif'; g.fillText('Zivilbevölkerung · Betreuung', 320, 300); g.fillText('Bitte einzeln eintreten', 320, 356);
  return tex(c);
}

export function lagerZeichnen(scene, daten) {
  const L = lagerFuer(daten.vtg), gel = daten.gelaende; if (!L || !gel || typeof document === 'undefined') return null;
  const t0 = performance.now(), gruppe = new THREE.Group(); gruppe.name = 'auffanglager';
  const hT = (x, z) => gel.terrainAn(x, z), O = new THREE.Object3D();
  const inst = (geo, mat, liste, setzen, name) => {
    if (!liste.length) return null; const im = new THREE.InstancedMesh(geo, mat, liste.length);
    liste.forEach((e, i) => { O.position.set(0, 0, 0); O.rotation.set(0, 0, 0); O.scale.set(1, 1, 1); setzen(O, e, i); O.updateMatrix(); im.setMatrixAt(i, O.matrix); });
    im.castShadow = im.receiveShadow = true; im.name = name; im.computeBoundingSphere(); gruppe.add(im); return im;
  };

  // ---- Boden: auf den Dreiecken des gezeichneten Bodens ----
  { const pos = [], uv = [], idx = []; gel.auflage(L.x, L.z, 30, 0, 0.05, pos, uv, idx);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: bodenTextur(zufall(77)), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.receiveShadow = true; m.name = 'lagerboden'; m.renderOrder = 1; gruppe.add(m);
  }
  // ---- Schotterweg zur Straße: Band von 3,6 m, Punkte alle 1 m auf einem Streckenzug ----
  { const P = WEG_ZUR_STRASSE.map(([u, v]) => welt(u, v)), pos = [], uv = [], idx = [], B = 1.8; let s = 0, reihen = 0;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i], b = P[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, k = Math.max(1, Math.ceil(len / 1));
      for (let j = i ? 1 : 0; j <= k; j++) {
        const t = len * j / k, x = a[0] + ux * t, z = a[1] + uz * t;
        for (let n = 0; n <= 4; n++) { const q = -B + 2 * B * n / 4, xx = x - uz * q, zz = z + ux * q; pos.push(xx, gel.netzAn(xx, zz) + 0.055, zz); uv.push(n / 4, (s + t) / 7); }
        reihen++;
      }
      s += len;
    }
    for (let q = 0; q + 1 < reihen; q++) for (let n = 0; n < 4; n++) { const a = q * 5 + n, d = a + 5; idx.push(a, d, a + 1, a + 1, d, d + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: wegTextur(zufall(5)), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.receiveShadow = true; m.name = 'lagerweg'; m.renderOrder = 1; gruppe.add(m);
  }

  // ---- Bauzaun: Rohrrahmen, Schweißgitter, Betonfüße (Felder 3,5 m × 2 m) ----
  const felder = [...zaunFelder(), ...torFluegel()], H = L.zaunH, Z = L.zaunL;
  const stahl = texturieren(new THREE.MeshStandardMaterial({ color: 0xa6aaa8, roughness: 0.55, metalness: 0.7 }), SP.rost, 1.2, 0.25);
  const rohr = new THREE.CylinderGeometry(0.021, 0.021, 1, 6).rotateX(Math.PI / 2);   // Länge 1 entlang z
  inst(rohr, stahl, felder.flatMap(f => [0.04, H - 0.03, 0.62, 1.25].map(y => ({ f, y }))), (o, { f, y }) => { o.position.set(f.x, hT(f.x, f.z) + y, f.z); o.rotation.y = f.w; o.scale.set(1, 1, f.l - 0.04); }, 'zaunrohre');
  const pfosten = new THREE.CylinderGeometry(0.021, 0.021, H - 0.02, 6).translate(0, (H - 0.02) / 2, 0);
  inst(pfosten, stahl, felder.flatMap(f => [-1, 1].map(s => ({ f, s }))), (o, { f, s }) => { const x = f.x + Math.sin(f.w) * s * (f.l / 2 - 0.03), z = f.z + Math.cos(f.w) * s * (f.l / 2 - 0.03); o.position.set(x, hT(x, z) + 0.02, z); }, 'zaunpfosten');
  const gt = gitterTextur(); gt.repeat.set(Z / 0.27, (H - 0.1) / 0.27);
  const gitter = new THREE.MeshLambertMaterial({ map: gt, alphaTest: 0.4, side: THREE.DoubleSide });
  inst(new THREE.PlaneGeometry(1, H - 0.1).rotateY(Math.PI / 2).translate(0, H / 2, 0), gitter, felder, (o, f) => { o.position.set(f.x, hT(f.x, f.z), f.z); o.rotation.y = f.w; o.scale.set(1, 1, f.l - 0.06); }, 'zaungitter');
  const fuss = new THREE.BoxGeometry(0.8, 0.14, 0.16).translate(0, 0.07, 0), beton = texturieren(new THREE.MeshStandardMaterial({ color: 0xb1aea4, roughness: 0.95 }), SP.beton, 0.9, 0.9, 0.12);
  inst(fuss, beton, felder.flatMap(f => [-1, 1].map(s => ({ f, s }))), (o, { f, s }) => { const x = f.x + Math.sin(f.w) * s * (f.l / 2 - 0.1), z = f.z + Math.cos(f.w) * s * (f.l / 2 - 0.1); o.position.set(x, hT(x, z) - 0.02, z); o.rotation.y = f.w + Math.PI / 2; }, 'zaunfuesse');

  // ---- Zelte, Feldküche, Tische, Kisten (client/feldlager.mjs): Einheiten in cm und mrad wie die Nachricht des Stützpunkts ----
  const o4 = ([u, v, w, ...e]) => { const [x, z] = welt(u, v); return [cm(x), cm(z), mrad(w), ...e]; };
  const farbe = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
  const WEISS = { wand: farbe(0xd8d5c7), dach: farbe(0xe2dfd2), dachHell: farbe(0xf0eee5), schmutz: farbe(0x8a8068) }, SAND = { wand: farbe(0xb19d78), dach: farbe(0xb9a780), dachHell: farbe(0xcbbb94), schmutz: farbe(0x6a5c44) };
  const art = ZELTE.map(([, , , gross], i) => (gross ? 'weiss' : i % 3 === 0 ? 'sand' : 'olive'));   // große Zelte: Rotkreuz (weiß); Schlafzelte: Wechsel aus Sand und Bundeswehr-Oliv
  const m = { zelte: ZELTE.map(o4), kueche: o4(KUECHE), tische: TISCHE.map(o4), kisten: KISTEN.map(([u, v, w, pal]) => o4([u, v, w, pal])), zeltOpt: art.map(a => ({ ohneNetz: true, pal: a === 'weiss' ? WEISS : a === 'sand' ? SAND : null })) };
  const feld = new Feldlager(m, (x, z) => gel.hoeheAn(x, z, 0), gruppe);

  // ---- rotes Kreuz an der Rückwand der weißen Zelte ----
  { const rot = new THREE.MeshLambertMaterial({ color: 0xc4271e, side: THREE.DoubleSide });
    ZELTE.forEach(([u, v, w, gross], i) => {
      if (art[i] !== 'weiss') return;
      const [x, z] = welt(u, v), hl = 4.2 + 0.1, dx = -Math.sin(w), dz = -Math.cos(w), g = new THREE.Group(), y = hT(x + dx * hl, z + dz * hl) + 1.0;
      for (const [b, h] of [[1.1, 0.36], [0.36, 1.1]]) { const k = new THREE.Mesh(new THREE.PlaneGeometry(b, h), rot); g.add(k); }
      g.position.set(x + dx * hl, y, z + dz * hl); g.rotation.y = Math.atan2(dx, dz); gruppe.add(g);
    });
  }
  // ---- Dixi-Klos ----
  { const kunst = texturieren(new THREE.MeshStandardMaterial({ color: 0x3f78b4, roughness: 0.6 }), SP.kunststoff, 0.8, 0.5), weiss = new THREE.MeshStandardMaterial({ color: 0xe9e8e2, roughness: 0.7 }), tuer = new THREE.MeshStandardMaterial({ color: 0x2f5f94, roughness: 0.6 });
    for (const [u, v] of KLOS) {
      const [x, z] = welt(u, v), y = Math.max(hT(x - 0.6, z - 0.6), hT(x + 0.6, z - 0.6), hT(x - 0.6, z + 0.6), hT(x + 0.6, z + 0.6)), k = new THREE.Group();
      const kor = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.15, 1.1), kunst); kor.position.y = 1.075 - 0.1; const dach = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 1.22), weiss); dach.position.y = 2.05 + 0.06 - 0.1 + 0.0;
      const td = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.8, 0.04), tuer); td.position.set(0, 0.9, -0.56); const gr = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, 0.05), weiss); gr.position.set(0.28, 1.0, -0.59);
      const sock = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.2, 1.16), kunst); sock.position.y = -0.0;
      for (const me of [kor, dach, td, gr, sock]) { me.castShadow = me.receiveShadow = true; k.add(me); }
      k.position.set(x, y, z); gruppe.add(k);
    }
  }
  // ---- Wasserkanister (20 l) ----
  { const kan = new THREE.MeshStandardMaterial({ color: 0x4d5b34, roughness: 0.7 }), geo = new THREE.BoxGeometry(0.34, 0.46, 0.16).translate(0, 0.23, 0), kappe = new THREE.BoxGeometry(0.07, 0.07, 0.07).translate(0.09, 0.495, 0);
    inst(geo, kan, KANISTER, (o, [u, v], i) => { const [x, z] = welt(u, v); o.position.set(x, hT(x, z), z); o.rotation.y = i * 1.9; }, 'kanister');
    inst(kappe, new THREE.MeshStandardMaterial({ color: 0x222218, roughness: 0.6 }), KANISTER, (o, [u, v], i) => { const [x, z] = welt(u, v); o.position.set(x, hT(x, z), z); o.rotation.y = i * 1.9; }, 'kanisterkappen');
  }
  // ---- Rotkreuz-Tafel vor dem Tor: zwei Pfosten, weiße Tafel mit rotem Kreuz und Schrift ----
  { const [x, z] = welt(SCHILD.u, SCHILD.v), y = Math.max(hT(x - 1.2, z), hT(x + 1.2, z)), g = new THREE.Group(), holz = texturieren(new THREE.MeshStandardMaterial({ color: 0x6a5440, roughness: 0.95 }), SP.rinde, 0.7, 0.9);
    for (const s of [-1.2, 1.2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.6, 0.1), holz); p.position.set(s, 1.3, 0); p.castShadow = true; g.add(p); }
    const tafel = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.35, 0.05), new THREE.MeshLambertMaterial({ color: 0xffffff })), bild = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.35), new THREE.MeshLambertMaterial({ map: schildTextur() }));
    tafel.position.set(0, 1.85, 0); bild.position.set(0, 1.85, -0.03); bild.rotation.y = Math.PI; tafel.castShadow = true; g.add(tafel, bild);
    g.position.set(x, y - 0.02, z); g.rotation.y = 0; gruppe.add(g);
  }
  // ---- Fahrzeuge (nur Kulisse; Kollision: gemeinsam/auffanglager.mjs) ----
  const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
  for (const f of FAHRZEUGE_LAGER) lader.loadAsync(`modelle/fahrzeuge/${f.art}.glb`).then(gl => {
    const mod = gl.scene; mod.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(mod), sz = bb.getSize(new THREE.Vector3()), mi = bb.getCenter(new THREE.Vector3()), s = FAHRZEUGE[f.art].l / Math.max(sz.x, sz.z);
    const innen = new THREE.Group(); innen.scale.setScalar(s); innen.position.set(-mi.x * s, -bb.min.y * s, -mi.z * s); innen.add(mod);
    mod.traverse(me => { if (me.isMesh) { me.castShadow = me.receiveShadow = true; } });
    const [x, z] = welt(f.u, f.v), g = new THREE.Group(), lh = FAHRZEUGE[f.art], hl = lh.l / 2, hb = lh.b / 2, ux = Math.sin(f.w), uz = Math.cos(f.w);
    const y = Math.max(...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => hT(x + ux * hl * a - uz * hb * b, z + uz * hl * a + ux * hb * b))) + 0.02;   // auf dem höchsten Radstand, nie im Boden
    g.add(innen); g.position.set(x, y, z); g.rotation.y = f.w; g.name = 'lager_' + f.art; gruppe.add(g);
  }).catch(e => console.warn('Lagerfahrzeug nicht geladen:', f.art, e.message));

  scene.add(gruppe);
  console.log(`[auffanglager] ${felder.length} Zaunfelder, ${ZELTE.length} Zelte in ${Math.round(performance.now() - t0)} ms`);
  return { gruppe, feld };
}
