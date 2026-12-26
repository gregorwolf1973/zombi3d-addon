// 0.99.43 Straßenmöbel zeichnen (Standorte und Maße: gemeinsam/strassenmoebel.mjs). Modelle aus client/modelle/strasse/ (Poly Haven CC0, Sketchfab CC BY –
// siehe CREDITS; aufbereitet mit tools/strassenmoebel_bauen.mjs) als InstancedMesh je Art; was es nicht als Modell gibt (Poller, Fahrradbügel, Briefkasten,
// Streugutbehälter, Telefonzelle, Mülltonnenhäuschen, Kotbeutelspender, Parkautomat), wird hier gebaut – ein Netz für alle (Formen: moebelformen.mjs, moebelbau.mjs).
// 0.99.152 Gregor 11.12.: Paket L1 – Altglas, Briefkasten, Häuschen (mit Tonnen als Modell), Streugut, Telefonzelle (Glas als eigenes durchsichtiges Netz), Parkautomat und
// Kotbeutelspender realistischer; Atlas mit Aufdrucken und Holz; die Netze zeigen nur Stücke in Sichtweite (Index wird mit aktualisieren() neu gelegt).
import { ws } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { stueckMasse, reichweite2 } from './instanzsicht.mjs';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { MOEBEL } from '../gemeinsam/strassenmoebel.mjs';
import { Bau, AMPEL } from './strassenausstattung.mjs';
import { tonnenMaterial, TONNEN_FARBEN } from './muelltonne.mjs';
import { Form } from './moebelformen.mjs';
import { moebelBauen, ATLAS, ZELLEN } from './moebelbau.mjs';
import { SPAREN, KLEINKRAM_SPAR } from './sparen.mjs';
import { verschneit } from './schnee.mjs';   // 26.12. Wetrowsk

// 12.12. Tablet (Gregor): im Sparmodus diese Netze nur bis KLEINKRAM_SPAR (client/sparen.mjs)
const KLEINKRAM = new Set(['moebel_schachtdeckel', 'moebel_muelleimer', 'moebel_haeuschen_tonnen', 'moebel_bank', 'moebel_ampel_kfz', 'moebel_ampel_fuss', 'moebel_haltestelle']);

export const MODELLE = {
  haltestelle: 'haltestelle.glb', litfass: 'litfass.glb', verteilerkasten: 'verteilerkasten.glb', strommast: 'strommast.glb', hydrant: 'hydrant.glb',
  bank: 'bank.glb', muelleimer: 'muelleimer.glb', schaukel: 'schaukel.glb', wippe: 'wippe.glb', klettergeruest: 'klettergeruest.glb', pflanzkuebel: 'pflanzkuebel.glb', leitwand: 'betonleitwand.glb',
};

// Modell → { geo (Gruppen je Material), mats } in Metern: Boden y = 0, Mitte über (0, 0), Höhe wie in MOEBEL
function vorbereiten(szene, h, lang = 0) {
  szene.updateMatrixWorld(true);
  szene.updateMatrixWorld(true);   // gepackte Koordinaten (Meshopt): Maßstab sitzt in den Elternknoten
  const teile = []; szene.traverse(o => { if (o.isMesh && o.geometry?.attributes.position) teile.push(o); });
  const bb = new THREE.Box3(); for (const o of teile) bb.expandByObject(o, true);
  const gr = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3()), f = lang ? lang / Math.max(gr.x, gr.z, 1e-3) : h / Math.max(gr.y, 1e-3);
  const korr = new THREE.Matrix4().makeScale(f, f, f).multiply(new THREE.Matrix4().makeTranslation(-c.x, -bb.min.y, -c.z));
  const mitUv = teile.every(o => o.geometry.attributes.uv), geos = [], mats = [];
  for (const o of teile) {
    const g = o.geometry.clone(); for (const n of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(n) || (n === 'uv' && !mitUv)) g.deleteAttribute(n);
    for (const n of Object.keys(g.attributes)) g.setAttribute(n, alsFloat(g.attributes[n]));   // gepackt (Int16 normiert): sonst kappt applyMatrix4 auf ±1
    if (!g.attributes.normal) g.computeVertexNormals();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(korr, o.matrixWorld)); geos.push(g.index ? g.toNonIndexed() : g);
    const m = (Array.isArray(o.material) ? o.material[0] : o.material).clone(); if (!mitUv) m.map = null; mats.push(m);
  }
  const geo = mergeGeometries(geos, true); return geo ? { geo, mats } : null;
}

function alsFloat(a) {
  if (a.array instanceof Float32Array && !a.isInterleavedBufferAttribute && !a.normalized) return a;
  const n = a.itemSize, o = new Float32Array(a.count * n), hol = [a.getX, a.getY, a.getZ, a.getW];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) o[i * n + k] = hol[k].call(a, i);
  return new THREE.BufferAttribute(o, n);
}

// 0.99.152 Atlas für die selbst gebauten Möbel (Zellen: moebelbau.mjs ZELLEN): weiß, Holz (grafik/bretter_atlas.jpg rechte Hälfte, Poly Haven CC0), Aufdrucke
function atlasTextur() {
  const c = document.createElement('canvas'); c.width = c.height = ATLAS; const g = c.getContext('2d'), Z = n => ZELLEN[n];
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  const holz = Z('holz'); g.fillStyle = '#7a5a3a'; g.fillRect(...holz);
  const feld = (n, bg) => { const r = Z(n); g.fillStyle = bg; g.fillRect(...r); g.save(); g.beginPath(); g.rect(...r); g.clip(); return r; };
  const text = (t, x, y, px, farbe, breite) => { g.fillStyle = farbe; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold ' + px + 'px Arial, Helvetica, sans-serif'; g.fillText(ws(t), x, y, breite); };
  let r = feld('streugut', '#fff'); text('STREUGUT', r[0] + r[2] / 2, r[1] + r[3] / 2, 104, '#111', r[2] - 30); g.restore();
  r = feld('leerung', '#fff'); text('Leerung', r[0] + 80, r[1] + 34, 34, '#111', 140); g.fillStyle = '#111'; g.fillRect(r[0] + 12, r[1] + 58, 136, 3);
  for (const [i, t] of ['Mo–Fr', '16:30', 'Sa', '12:00', 'So', 'keine'].entries()) { text(t, r[0] + (i % 2 ? 112 : 50), r[1] + 92 + (i >> 1) * 44, 28, '#111', 90); } g.restore();
  for (const [i, t] of ['WEISSGLAS', 'BRAUNGLAS', 'GRÜNGLAS'].entries()) { r = feld('glas' + i, '#fff'); text(t, r[0] + r[2] / 2, r[1] + r[3] / 2, 62, '#1a1a1a', r[2] - 20); g.restore(); }
  r = feld('display', '#0c2418'); text('PARKEN', r[0] + 64, r[1] + 30, 30, '#8fe6a8', 110); text('0,00 €', r[0] + 64, r[1] + 68, 34, '#c8ffd8', 110); g.restore();
  r = feld('pschild', '#1b4fa6'); g.strokeStyle = '#fff'; g.lineWidth = 6; g.strokeRect(r[0] + 5, r[1] + 5, r[2] - 10, r[3] - 10); text('P', r[0] + 48, r[1] + 52, 78, '#fff'); g.restore();
  r = feld('telefon', '#2a2a2e'); text('TELEFON', r[0] + 128, r[1] + 32, 46, '#f2f2f2', 230); g.restore();
  r = feld('pfote', '#1d7a3c'); g.fillStyle = '#fff'; const cx = r[0] + 64, cy = r[1] + 70;
  g.beginPath(); g.ellipse(cx, cy + 14, 24, 19, 0, 0, 7); g.fill(); for (const [dx, dy] of [[-30, -14], [-11, -32], [11, -32], [30, -14]]) { g.beginPath(); g.ellipse(cx + dx, cy + dy + 6, 9, 12, 0, 0, 7); g.fill(); } g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const bild = new Image(); bild.onload = () => { g.drawImage(bild, 512, 0, 512, 512, holz[0], holz[1], holz[2], holz[3]); t.needsUpdate = true; }; bild.src = 'grafik/bretter_atlas.jpg';
  return t;
}

export class StrassenMoebel {
  // daten: Weltdaten (gelaende, moebel), basis: Pfad zu den Modellen
  // deckel: Schachtdeckel [[x, z, w]] (gemeinsam/strassenausstattung.mjs) – als Modell, flach im Asphalt; ampeln: [{ x, z, w, fuss }] – Signalgeber am Mast
  constructor({ scene, daten, basis = 'modelle/strasse/', deckel = [], ampeln = [], moebelBruch = null, ampelId0 = 0 }) {
    this.scene = scene; this.netze = []; this.fehlt = []; const liste = daten.moebel ?? []; if (!liste.length && !deckel.length && !ampeln.length) return;
    const hoehe = (x, z) => daten.gelaende.hoeheAn(x, z, 0);
    this.liste = liste;
    // 9.12. umgefahrene Möbel (gemeinsam/moebelbruch.mjs, Id = Index in liste) ausblenden: Instanz auf Skala 0, bei den selbst gebauten die Dreiecke des Stücks entwerten
    this.sitz = new Map(); this.bereich = new Map(); this.wegIds = new Set(); this.einfach = null; this.teile = []; this.tonnenSitz = new Map();
    if (moebelBruch) { moebelBruch.hoerer.push(id => (id >= 0 ? this.ausblenden(id) : this.alleZeigen())); for (const id of moebelBruch.wegListe()) this.wegIds.add(id); }
    // selbst gebaute Stücke: sofort; undurchsichtig (Atlas + Ecken-Farben) und Glas getrennt
    const b = new Form(), gl = new Form(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), haeuschen = []; this.teile = [];
    liste.forEach((m, id) => {
      if (MODELLE[m.art]) return;
      const y = hoehe(m.x, m.z) - 0.03; b.stell(m.x, y, m.z, m.w); gl.stell(m.x, y, m.z, m.w); const a0 = b.i.length, g0 = gl.i.length, r = moebelBauen(m.art, b, gl, m.farbe, id); if (!r) return;
      this.bereich.set(id, { m: [a0, b.i.length], g: [g0, gl.i.length] }); if (r.tonnen) haeuschen.push({ id, m, t: r.tonnen });
    });
    const teil = (form, name, mat, art) => {
      if (!form.i.length) return; const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(form.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(form.n, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(form.uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(form.c, 3)); geo.setIndex(new THREE.Uint32BufferAttribute(Uint32Array.from(form.i), 1)); geo.computeBoundingSphere();
      const n = new THREE.Mesh(geo, mat); n.name = name; n.receiveShadow = true; n.castShadow = art === 'm'; n.frustumCulled = false; verschneit(n.material); scene.add(n); this.netze.push(n);
      const segs = []; for (const [id, r] of this.bereich) if (r[art][1] > r[art][0]) segs.push([r[art][0], r[art][1], liste[id].x, liste[id].z, id]);
      this.teile.push({ netz: n, art, master: geo.index.array.slice(), orig: geo.index.array.slice(), segs }); return n;
    };
    this.atlas = b.i.length ? atlasTextur() : null;
    this.einfach = teil(b, 'moebelEinfach', new THREE.MeshStandardMaterial({ vertexColors: true, map: this.atlas, roughness: 0.8, metalness: 0 }), 'm');
    const glas = new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xffffff, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
    const glasNetz = teil(gl, 'moebelGlas', glas, 'g'); if (glasNetz) glasNetz.renderOrder = 2;
    for (const id of this.wegIds) this.ausblenden(id);
    this.tonnenSitz = new Map();
    // Modelle: nachladen, dann je Art ein InstancedMesh
    const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
    // 12.12. Gregor: Kanaldeckel als flaches Bild (2 Dreiecke statt ~400) – von oben abfotografiert vom früheren Modell schachtdeckel.glb (Poly Haven, CC0; Original in zombi3d-quellen)
    const deckelLaden = deckel.length ? new THREE.TextureLoader().loadAsync(basis + 'schachtdeckel_oben.png').then(tex => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const geo = new THREE.PlaneGeometry(0.65, 0.65).rotateX(-Math.PI / 2), mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.85, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const netz = new THREE.InstancedMesh(geo, mat, deckel.length); netz.name = 'moebel_schachtdeckel'; netz.receiveShadow = true;
      deckel.forEach(([x, z, w], i) => { M.compose(new THREE.Vector3(x, hoehe(x, z) + 0.004, z), Q.setFromAxisAngle(Y, w), new THREE.Vector3(1, 1, 1)); netz.setMatrixAt(i, M); });
      netz.computeBoundingSphere(); verschneit(netz.material); this.scene.add(netz); this.netze.push(netz); this.sichtNetz(netz);
    }).catch(e => { this.fehlt.push('schachtdeckel'); console.warn('Straßenmöbel fehlt:', 'schachtdeckel_oben.png', e.message); }) : null;
    const ampelnLaden = ['kfz', 'fuss'].map(art => {
      const ids = []; ampeln.forEach((a, j) => { if (!!a.fuss === (art === 'fuss')) ids.push(ampelId0 + j); }); const orte = ids.map(id => ampeln[id - ampelId0]); if (!orte.length) return null;
      return lader.loadAsync(basis + 'ampel_' + art + '.glb').then(g => {
        const v = vorbereiten(g.scene, AMPEL[art].h); if (!v) return;
        const netz = new THREE.InstancedMesh(v.geo, v.mats, orte.length); netz.name = 'moebel_ampel_' + art; netz.castShadow = netz.receiveShadow = true;
        orte.forEach((a, i) => { const sx = Math.sin(a.w), sz = Math.cos(a.w); M.compose(new THREE.Vector3(a.x + sx * AMPEL.vor, hoehe(a.x, a.z) + AMPEL[art].unten, a.z + sz * AMPEL.vor), Q.setFromAxisAngle(Y, a.w), new THREE.Vector3(1, 1, 1)); netz.setMatrixAt(i, M); this.sitz.set(ids[i], { netz, i, M: M.clone() }); if (this.wegIds.has(ids[i])) this.ausblenden(ids[i]); });
        netz.computeBoundingSphere(); verschneit(netz.material); this.scene.add(netz); this.netze.push(netz); this.sichtNetz(netz);
      }).catch(e => { this.fehlt.push('ampel_' + art); console.warn('Straßenmöbel fehlt:', 'ampel_' + art + '.glb', e.message); });
    });
    // 0.99.152 Tonnen im Mülltonnenhäuschen: dasselbe Modell wie die Parkmülleimer (muelleimer.glb, Höhe 1,05 m), Instanzen je Häuschen
    const tonnenLaden = haeuschen.length ? lader.loadAsync(basis + 'muelleimer.glb').then(g => {
      const v = vorbereiten(g.scene, 1.05); if (!v) return; v.mats = v.mats.map(tonnenMaterial);
      const orte = haeuschen.flatMap(h => h.t.map(([x, z, k]) => ({ id: h.id, m: h.m, x, z, k })));
      const netz = new THREE.InstancedMesh(v.geo, v.mats, orte.length); netz.name = 'moebel_haeuschen_tonnen'; netz.castShadow = netz.receiveShadow = true;
      orte.forEach((o, i) => {
        const c = Math.cos(o.m.w), s = Math.sin(o.m.w), x = o.m.x + o.x * c + o.z * s, zz = o.m.z - o.x * s + o.z * c;
        M.compose(new THREE.Vector3(x, hoehe(x, zz) + 0.03, zz), Q.setFromAxisAngle(Y, o.m.w), new THREE.Vector3(1, 1, 1)); netz.setMatrixAt(i, M); netz.setColorAt(i, new THREE.Color(TONNEN_FARBEN[o.k % TONNEN_FARBEN.length]));
        if (!this.tonnenSitz.has(o.id)) this.tonnenSitz.set(o.id, []); this.tonnenSitz.get(o.id).push({ netz, i, M: M.clone() }); if (this.wegIds.has(o.id)) this.ausblenden(o.id);
      });
      netz.computeBoundingSphere(); verschneit(netz.material); this.scene.add(netz); this.netze.push(netz); this.sichtNetz(netz);
    }).catch(e => { this.fehlt.push('haeuschen_tonnen'); console.warn('Straßenmöbel fehlt:', 'Tonnen im Häuschen', e.message); }) : null;
    this.fertig = Promise.all([deckelLaden, tonnenLaden, ...ampelnLaden, ...Object.entries(MODELLE).map(async ([art, datei]) => {
      const ids = []; liste.forEach((m, id) => { if (m.art === art) ids.push(id); }); const orte = ids.map(id => liste[id]); if (!orte.length) return;
      let v = null; try { v = vorbereiten((await lader.loadAsync(basis + datei)).scene, MOEBEL[art].h); } catch (e) { this.fehlt.push(art); console.warn('Straßenmöbel fehlt:', datei, e.message); return; }
      if (!v) return;
      if (art === 'muelleimer') v.mats = v.mats.map(tonnenMaterial);   // 9.12. vier Farben wie die Tonnen an den Häusern
      const netz = new THREE.InstancedMesh(v.geo, v.mats, orte.length); netz.name = 'moebel_' + art; netz.castShadow = art !== 'strommast' || true; netz.receiveShadow = true;
      const P = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
      orte.forEach((m, i) => {
        const c = Math.cos(m.w), s = Math.sin(m.w), l = MOEBEL[art].l / 2, t = MOEBEL[art].b / 2;   // breite Stücke: auf die tiefste Ecke stellen (am Hang nicht schwebend)
        const y = Math.min(...[[0, 0], [l, t], [-l, t], [l, -t], [-l, -t]].map(([u, w2]) => hoehe(m.x + u * c + w2 * s, m.z - u * s + w2 * c)));
        M.compose(P.set(m.x, y - 0.02, m.z), Q.setFromAxisAngle(Y, m.w), S); netz.setMatrixAt(i, M); this.sitz.set(ids[i], { netz, i, M: M.clone() }); if (this.wegIds.has(ids[i])) this.ausblenden(ids[i]);
        if (art === 'muelleimer') netz.setColorAt(i, new THREE.Color(TONNEN_FARBEN[Math.abs(Math.round(m.x * 7 + m.z * 13)) % TONNEN_FARBEN.length]));
      });
      netz.computeBoundingSphere(); verschneit(netz.material); this.scene.add(netz); this.netze.push(netz); this.sichtNetz(netz);
    })]);
  }
  // 0.99.143 nur zeichnen, was in Sichtweite steht: Jede Art ist ein InstancedMesh über die ganze Karte. `voll` behält alle Lagen (und Farben); aktualisieren() schiebt
  // die Stücke in Reichweite nach vorn und setzt count. Umgefahrene (Skala 0) fallen dabei ganz heraus.
  sichtNetz(netz) {
    netz.userData.voll = netz.instanceMatrix.array.slice(); netz.userData.farben = netz.instanceColor ? netz.instanceColor.array.slice() : null; netz.userData.zahl = netz.count; netz.userData.mass = stueckMasse(netz);
    netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage); netz.frustumCulled = false; this.neu = true;
    if (SPAREN && KLEINKRAM.has(netz.name)) netz.userData.weit = KLEINKRAM_SPAR;
  }
  // auge: Kamera, weit: Reichweite in m (Infinity = alles). Rechnet nur neu, wenn sich die Kamera 12 m bewegt hat, die Reichweite sich ändert oder Möbel dazukamen/fielen.
  aktualisieren(auge, weit = Infinity, faktor = 0) {
    const a = this.auge ?? (this.auge = { x: 1e9, z: 1e9, w: -1 });
    if (!this.neu && a.w === weit && a.f === faktor && ((weit === Infinity && !faktor) || (auge.x - a.x) ** 2 + (auge.z - a.z) ** 2 < 144)) return;
    a.x = auge.x; a.z = auge.z; a.w = weit; a.f = faktor; this.neu = false; const w2 = weit * weit;
    for (const t of this.teile ?? []) {   // selbst gebaute Netze: nur Stücke in Reichweite zeichnen (Index neu legen)
      const live = t.netz.geometry.index.array; live.fill(0);
      for (const [a0, a1, x, z] of t.segs) { if (weit !== Infinity && (x - auge.x) ** 2 + (z - auge.z) ** 2 > w2) continue; live.set(t.master.subarray(a0, a1), a0); }
      t.netz.geometry.index.needsUpdate = true;
    }
    for (const netz of this.netze) {
      const voll = netz.userData.voll; if (!voll) continue;
      const ziel = netz.instanceMatrix.array, f = netz.userData.farben, fz = netz.instanceColor?.array, wn = Math.min(weit, netz.userData.weit ?? Infinity), wn2 = wn * wn, mass = faktor ? netz.userData.mass : null; let k = 0;
      for (let i = 0, n = netz.userData.zahl; i < n; i++) {
        const o = i * 16; if (voll[o] === 0 && voll[o + 5] === 0 && voll[o + 10] === 0) continue;
        if (wn !== Infinity || mass) { const d2 = (voll[o + 12] - auge.x) ** 2 + (voll[o + 14] - auge.z) ** 2; if (d2 > wn2 || (mass && d2 > reichweite2(mass[i], faktor))) continue; }
        for (let j = 0; j < 16; j++) ziel[k * 16 + j] = voll[o + j];
        if (f) { fz[k * 3] = f[i * 3]; fz[k * 3 + 1] = f[i * 3 + 1]; fz[k * 3 + 2] = f[i * 3 + 2]; }
        k++;
      }
      netz.count = k; netz.visible = k > 0; netz.instanceMatrix.needsUpdate = true; if (fz) netz.instanceColor.needsUpdate = true;
    }
  }
  // Möbel id (Index in der Möbelliste) ist umgefahren: unsichtbar machen (kommt das Modell erst später, merkt sich wegIds es)
  ausblenden(id) {
    this.wegIds.add(id);
    const s = this.sitz.get(id); if (s) { const Z = new THREE.Matrix4().makeScale(0, 0, 0); Z.setPosition(s.M.elements[12], s.M.elements[13], s.M.elements[14]); if (s.netz.userData.voll) { s.netz.userData.voll.set(Z.elements, s.i * 16); this.neu = true; } else s.netz.setMatrixAt(s.i, Z); }
    for (const sz of this.tonnenSitz.get(id) ?? []) { const Z = new THREE.Matrix4().makeScale(0, 0, 0); Z.setPosition(sz.M.elements[12], sz.M.elements[13], sz.M.elements[14]); sz.netz.userData.voll?.set(Z.elements, sz.i * 16); this.neu = true; }
    const r = this.bereich.get(id); if (r) for (const t of this.teile) { t.master.fill(0, r[t.art][0], r[t.art][1]); this.neu = true; }
  }
  // neue Runde: alles wieder da
  alleZeigen() {
    for (const s of this.sitz.values()) { s.netz.userData.voll.set(s.M.elements, s.i * 16); this.neu = true; }
    for (const l of this.tonnenSitz.values()) for (const sz of l) { sz.netz.userData.voll?.set(sz.M.elements, sz.i * 16); this.neu = true; }
    for (const t of this.teile) { t.master.set(t.orig); this.neu = true; }
    this.wegIds.clear();
  }
}
