// 0.74.0 Gefecht: Kriegsschäden zeichnen – jeder Client selbst, fest aus der Demarkationslinie und ihrer Saat (gemeinsam/front.mjs schaden()), also bei allen gleich.
// Zersprungene Fenster (Glas-Shader, client/nachtlicht.mjs), Rußfahnen über ausgebrannten Fenstern, Krater, Schuttberge an den Häusern, Rauch über brennenden
// Häusern (nur die nächsten) und tote Zivilisten: zurückhaltend gezeigt – liegend oder unter Decken (0.75.0: die Decken zerknautscht und mit durchgesickertem Blut), nicht anwählbar.
// Wandlöcher und ausgebrannte Autos kommen vom Server (server/kriegsschaden.mjs).
import { ws } from '../gemeinsam/weltschrift.mjs';
import { RATHAUS } from '../gemeinsam/rathaus.mjs';
import { kmNummern, kmWeg } from '../gemeinsam/kaufmarkt.mjs';
import * as THREE from 'three';
import { mergeVertices, mergeGeometries } from './lib/jsm/utils/BufferGeometryUtils.js';
import { schaden, hash01, jenseits, NORDOST } from '../gemeinsam/front.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { kampfplatzSchaden } from '../gemeinsam/kampfplatz.mjs';
import { HOCH, wandfuss, kampfschuttPlanen, kampfschuttBauen } from './kampfschutt.mjs';
import { ZIVIL_ARTEN, MA } from '../gemeinsam/menschen.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { kraterBild } from './truemmer.mjs';
import { schrottNetze, randPunkt } from './schrott.mjs';
import { HAUS } from './grossfeuer.mjs';
import { NAH as INNEN_NAH } from './innenhaus.mjs';
import { schnittAnwenden } from './innenschnitt.mjs';
import { SPAREN, KLEINKRAM_SPAR } from './sparen.mjs';
import { DINGE, DINGE_SUMME, dingeLaden, dingeBauen } from './strassendinge.mjs';
import { teppichBauen } from './schuttteppich.mjs';
import { InstanzSicht } from './instanzsicht.mjs';
import { FallStuecke, papierMaterial } from './fensterhang.mjs';
import { FENSTER_B, FENSTER_H, SCHEIBE_B, SCHEIBE_H } from './fensterzimmer.mjs';
import { dachLoch, sdWert } from './dachschaden.mjs';
import { klumpen, schuttTeil, schuttMaterial, teileMaterial, zz as fest } from './truemmerformen.mjs';
import { schuttRandAnwenden } from './lochrand.mjs';
import { grasDaempfer } from './wiese.mjs';
import { mastLiegt, mastGeknickt, mastPlatz } from '../gemeinsam/mastlage.mjs';

const RASTER = 13, KRATER_CHANCE = 0.16, SCHUTT_CHANCE = 0.5, TOTE_MAX = SPAREN ? 14 : 30, TOTE_SICHT = 75, BRAND_WEIT = 900, BRAND_ANTEIL = 0.25;   // 0.87.0 Brände: ein Viertel der schwer getroffenen Häuser, gezeigt werden die nächsten (client/grossfeuer.mjs HAUS)
const BRETT_ANTEIL = 0.4;
const ZEITUNG_ANTEIL = 0.35;   // 13.12. Gregor: an einem Teil der vernagelten Häuser kleben statt Brettern Zeitungen von innen an den Scheiben   // 0.99.150 Anteil der Häuser im Kriegsgebiet mit zugenagelten Fenstern/Tür
const WEIT_M = 450, DACH_MAX = 160, MAST_ABSTAND = 34, MAST_H = 8.5, MAST_MAX = SPAREN ? 500 : 1400, DINGE_MAX = SPAREN ? 250 : 600;   // so weit jenseits der Linie wird gezeichnet

export class KriegsSchaden {
  constructor({ scene, haus, daten, gelaende, kollision, fahrK, pflanzen = null }) {
    this.scene = scene; this.haus = haus; this.daten = daten; this.gelaende = gelaende; this.kollision = kollision; this.fahrK = fahrK; this.pflanzen = pflanzen;
    this.front = null; this.netze = []; this.tote = []; this.decken = []; this.russ = 0; this.kraterZahl = 0; this.haufen = 0; this.brandOrte = []; this.brandAn = new Map(); this.uhr = 0;
  }
  // neue Linie vom Server ('front'); null = kein Krieg
  setzen(f) {
    const alt = this.front; this.front = f;
    if (alt && f && alt.d === f.d && alt.saat === f.saat && JSON.stringify(alt.k) === JSON.stringify(f.k)) return;
    this.leeren(); this.fahrK?.feuer?.himmelSetzen(f ? NORDOST : null); if (!f) { this.kohleBaeume = this.pflanzen?.verkohlen(null) ?? 0; return; }   // 0.85.0 Rauchsäulen über dem Feindgebiet
    const t0 = performance.now();
    this.braendePlanen(f); this.karte(f); this.daecher(); this.teppichZahl = teppichBauen({ haeuser: this.dachHaeuser ?? [], gelaende: this.gelaende, kollision: this.kollision, saat: f.saat ?? 0, sparen: SPAREN, dazu: n => { this.dazu(n); (this.sicht ??= new InstanzSicht()).merken(n); } });   // 0.96.0 Schuttteppich um zerstörte Dächer
    this.masten(f); this.dinge(f); this.fenster(f); this.bretter(f); for (const [x, y, z, r] of this.brettTreffer ?? []) this.bretterBei(x, y, z, r, false); this.krater(f); this.schutt(f); this.kampfschutt(f); this.toteLegen(f); this.verkohlt(f); this.schrott(f);
    console.log(`[kriegsschaden] ${Math.round(performance.now() - t0)} ms, Tote ${this.tote.length}, Brände ${this.brandOrte.length}, verkohlte Bäume ${this.kohleBaeume}, Schrott ${this.schrottZahl}`);
  }
  leeren() {
    for (const n of this.netze) { this.scene.remove(n); n.geometry.dispose(); }
    this.netze = []; this.tote = []; this.decken = []; this.brandOrte = []; this.sicht?.leeren(); this.dingeSicht?.leeren();
    for (const k of this.brandAn.keys()) this.fahrK?.feuer?.hausStopp(k); this.brandAn.clear();
    if (this.haus?.kaputt) { this.haus.kaputt.fill(0); this.haus.vernagelt = null; this.haus.verhaengt = null; this.haus.lichtGeaendert(); }
    this.gefallen?.leeren();
    if (this.haus?.kriegU) this.haus.kriegU.uKriegA.value.set(0, 0, 0, 0);
    this.haus?.dachschaden?.setzen([]);
  }
  dazu(n) { n.matrixAutoUpdate = false; n.updateMatrix(); this.scene.add(n); this.netze.push(n); return n; }

  // Fenster: Einschüsse (1) oder eingestürzt (2, Glas-Shader client/nachtlicht.mjs); über einem Teil der kaputten Fenster eine Rußfahne
  fenster(f) {
    const h = this.haus; if (!h?.kaputt) return;
    const s = f.saat ?? 0, russ = [];
    h.fenster.forEach((w, i) => {
      const st = schaden(f, w.x, w.z), aus = this.russAn(w.x, w.z) > 0.95;   // ausgebranntes Haus (Kriegskarte): alle Scheiben heraus, über jedem Fenster Ruß
      if (aus) { h.kaputt[i] = 2.6; if (!w.klein) russ.push({ ...w, gross: true }); return; }
      if (st <= 0 || hash01(i, 41, s) > st * 0.92) return;
      const stark = hash01(i, 42, s) < st * 0.55;
      h.kaputt[i] = (stark ? 2 : 1) + 0.45 * hash01(i, 43, s);
      if (stark && !w.klein && hash01(i, 44, s) < st * 0.7) russ.push(w);
    });
    h.lichtGeaendert(); this.russ = russ.length;
    if (!russ.length) return;
    this.russMat ??= new THREE.MeshLambertMaterial({ map: russBild(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, color: 0x111111 });
    const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), m = new THREE.InstancedMesh(geo, this.russMat, russ.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    // 0.85.4 oberstes Fenster (keins darüber in derselben Wand): die Fahne endet unter der Dachkante, statt in den Himmel zu ragen
    const oben = w => !h.fenster.some(q => q !== w && q.y > w.y + 0.5 && Math.abs(q.yaw - w.yaw) < 0.1 && Math.hypot(q.x - w.x, q.z - w.z) < 1.5);
    russ.forEach((w, k) => { Q.setFromAxisAngle(Y, w.yaw); const nx = Math.sin(w.yaw), nz = Math.cos(w.yaw); const g = w.gross ? 1.45 : 1, hoch = oben(w) ? Math.min(w.sy * 1.9 * g, RUSS_OBEN) : w.sy * 1.9 * g; M.compose(new THREE.Vector3(w.x + nx * 0.05, w.y + w.sy * 0.55, w.z + nz * 0.05), Q, new THREE.Vector3(w.sx * 1.5 * g, hoch, 1)); m.setMatrixAt(k, M); });
    m.computeBoundingSphere(); m.frustumCulled = false; this.dazu(m);
  }
  // 0.99.150 Gregor 11.12. (Paket C): verbarrikadierte Fassaden – an einem Teil der Häuser im Kriegsgebiet sind Fenster und Haustür mit Brettern, Latten und Platten zugenagelt.
  // Deterministisch je Haus aus der Saat der Linie (hash01), nicht jedes Haus: BRETT_ANTEIL × Schadensstärke der Gegend; im Haus nur ein Teil der Fenster. Eigene Geometrie
  // (Bretter, zwei Fassungen + Platte), je Fassung ein InstancedMesh, nur in Sichtweite gezeichnet (InstanzSicht wie der Schuttteppich); ohne Schatten.
  bretter(f) {
    const h = this.haus; if (!h?.fenster) return;
    const s = f.saat ?? 0, ort = [];   // { x, y, z, yaw, b, hoch, art }
    h.vernagelt = new Set(); h.verhaengt = new Map();   // verhaengt: Fenster → was noch davor hängt (client/scheibenbruch.mjs, client/innenhaus.mjs Tageslicht)
    (this.daten.grund ?? []).forEach((ring, nr) => {
      if (!ring?.length) return;
      let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= ring.length; cz /= ring.length;
      const st = schaden(f, cx, cz); if (st < 0.3 || jenseits(f, { x: cx, z: cz }) > WEIT_M || hash01(nr, 111, s) > BRETT_ANTEIL * Math.min(1, st * 1.4)) return;
      const dicht = 0.45 + 0.4 * hash01(nr, 112, s), fassung = hash01(nr, 113, s);   // Anteil der verschalten Fenster; manche Häuser nur unten (Erdgeschoss), manche rundum
      if (this.brandOrte.some(b => b.nr === nr)) return;   // 24.12. brennende und ausgebrannte Häuser: Papier und Bretter sind verbrannt
      const nurUnten = hash01(nr, 114, s) < 0.55; const zeitung = hash01(nr, 117, s) < ZEITUNG_ANTEIL;
      for (const i of this.fensterVon(nr)) {
        const w = h.fenster[i]; if (w.klein || (nurUnten && w.y > 3.2) || hash01(nr * 61 + i, 115, s) > dicht) continue;
        (h.vernagelt ??= new Set()).add(i);   // 20.12. Gregor (Licht ohne Quelle): hinter Brettern/Zeitung brennt für die Lichtkarte keine Lampe (client/nachtlicht.mjs glasPruefen)
        if (zeitung) { ort.push({ x: w.x, y: w.y, z: w.z, yaw: w.yaw, b: w.sx - 0.1, hoch: w.sy - 0.1, art: 4, v: Math.floor(hash01(nr * 61 + i, 121, s) * 4), f: i, papier: true }); continue; }
        ort.push({ x: w.x, y: w.y, z: w.z, yaw: w.yaw, b: w.sx + 0.28, hoch: w.sy + 0.28, art: hash01(nr * 61 + i, 116, s) < 0.22 ? (hash01(nr * 61 + i, 122, s) < 0.5 ? 3 : 2) : (fassung < 0.5) === (hash01(nr * 61 + i, 120, s) < 0.75) ? 0 : 1, spiegel: hash01(nr * 61 + i, 121, s) < 0.5, w: hash01(nr * 61 + i, 117, s), f: i });
      }
      for (const t of h.tueren ?? []) {
        if (Math.hypot(t.x - cx, t.z - cz) > 40 || this.grundAn(t.x - Math.sin(t.yaw) * 0.5, t.z - Math.cos(t.yaw) * 0.5) !== nr && this.grundAn(t.x + Math.sin(t.yaw) * 0.5, t.z + Math.cos(t.yaw) * 0.5) !== nr) continue;
        if (hash01(nr, 118, s) < 0.7) ort.push({ x: t.x, y: t.y, z: t.z, yaw: t.yaw, b: 1.4, hoch: 2.3, art: 1, w: hash01(nr, 119, s), tuer: true });
      }
    });
    for (const o of ort) { o.wegnehmen = (nach, still) => this.brettWeg(o, nach, still); if (o.f !== undefined) h.verhaengt.set(o.f, o); }
    this.brettZahl = ort.length; this.brettOrte = ort; if (!ort.length) return;   // brettOrte: für Sichtprüfungen
    if (!this.brettMat) { const t = new THREE.TextureLoader().load('grafik/bretter_atlas.jpg'); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; this.brettMat = brettMaterial(t); }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
    for (const art of [0, 1, 2, 3]) {
      const mit = ort.filter(o => o.art === art); if (!mit.length) continue;
      const m = new THREE.InstancedMesh(brettGeometrie(art), this.brettMat, mit.length);
      mit.forEach((o, k) => {
        Q.setFromAxisAngle(Y, o.yaw); const nx = Math.sin(o.yaw), nz = Math.cos(o.yaw), d = o.tuer ? 0.09 : 0.075;
        const u = o.tuer ? 0 : 0.14; M.compose(P.set(o.x + nx * d, o.y - 0.1 + u, o.z + nz * d), Q, S.set(o.spiegel ? -o.b : o.b, o.hoch - u, 1));   // 16.12. Fenster: über der Fensterbank ansetzen (sie stach weiß durch das unterste Brett)
        m.setMatrixAt(k, M);
        const g = 0.8 + 0.35 * o.w; m.setColorAt(k, C.setRGB(g, g * 0.95, g * 0.9));
        o.netz = m; o.i = k;
      });
      m.computeBoundingSphere(); m.frustumCulled = false; this.dazu(m); (this.sicht ??= new InstanzSicht()).merken(m);
    }
    const zt = ort.filter(o => o.art === 4);
    if (zt.length) {   // Zeitungen: ein Rechteck je Fenster 1 cm vor der Scheibe (die liegt 12 cm hinter der Fassade), vier Collagen in einem Bild
      if (!this.zeitungMat) {
        const t = new THREE.CanvasTexture(zeitungBild()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
        this.zeitungBild = t; this.zeitungMat = papierMaterial(t);
      }
      const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, -0.11), m = new THREE.InstancedMesh(geo, this.zeitungMat, zt.length), v = new Float32Array(zt.length);
      zt.forEach((o, k) => { Q.setFromAxisAngle(Y, o.yaw); M.compose(P.set(o.x, o.y + 0.05, o.z), Q, S.set(o.b, o.hoch, 1)); m.setMatrixAt(k, M); v[k] = o.v; o.netz = m; o.i = k; o.loecher = l => this.papierLoecher(o, l); });
      geo.setAttribute('aVar', new THREE.InstancedBufferAttribute(v, 1)); geo.setAttribute('aLoch', new THREE.InstancedBufferAttribute(new Float32Array(zt.length * 4).fill(-1), 4)); m.userData.attribute = ['aVar', 'aLoch'];
      m.computeBoundingSphere(); m.frustumCulled = false; this.dazu(m); (this.sicht ??= new InstanzSicht()).merken(m);
    }
  }
  // 13.12. Gregor: „feind schießt durch ein vernageltes fenster und ich kann ihn nicht treffen“ – der Schuss ging durch, den Schützen sah man hinter Brettern/Zeitung aber
  // nicht. Schießt ein Feind durch so ein Fenster (client/gegnerklient.mjs vorFenster), schlägt er die Verkleidung heraus: Bretter bzw. Zeitung dieses Fensters verschwinden
  // (Instanz in der Vorlage von InstanzSicht auf null skaliert, Ort bleibt). Nur hier im Client; beim Neuaufbau der Front sind sie wieder da.
  // 24.12. Gregor („… aber nicht runterschießen“): Schüsse und Durchklettern nehmen sie auch ab (client/scheibenbruch.mjs); die Stücke fallen sichtbar (client/fensterhang.mjs).
  // nach: Richtung [nx, nz], still: ohne Fallen (Beitritt, neue Front)
  brettWeg(o, nach = null, still = false) {
    if (o.weg || !o.netz) return; o.weg = true; if (o.f !== undefined) this.haus?.verhaengt?.delete(o.f);
    const auge = this.sicht?.auge; if (!still && !o.tuer && auge && (auge.x - o.x) ** 2 + (auge.z - o.z) ** 2 < 120 ** 2) {
      this.gefallen ??= new FallStuecke({ scene: this.scene, hoehe: (x, z, eb) => this.gelaende.hoeheAn(x, z, eb), drinnen: (x, z) => (this.daten.innen?.hausAn(x, z) ?? -1) >= 0 });
      if (o.papier) this.gefallen.papier(this.zeitungBild, o, nach); else this.gefallen.bretter(this.brettMat, o, nach);
    }
    const voll = o.netz.userData.voll; if (voll) { voll.fill(0, o.i * 16, o.i * 16 + 12); this.sicht && (this.sicht.neu = true); }
    else { const M = new THREE.Matrix4().makeScale(0, 0, 0); o.netz.setMatrixAt(o.i, M); o.netz.instanceMatrix.needsUpdate = true; }
  }
  // Einschusslöcher im Papier; l: [[u, v], …] auf der Scheibe (client/scheibenbruch.mjs) → auf dem Blatt (etwas größer als das Glas)
  papierLoecher(o, l) {
    const e = o.netz?.userData.mit?.find(q => q.name === 'aLoch'), w = this.haus?.fenster?.[o.f]; if (!e || !w || o.weg) return;
    const B = w.sx * SCHEIBE_B / FENSTER_B, H = w.sy * SCHEIBE_H / FENSTER_H;
    for (let j = 0; j < 2; j++) { const p = l[j]; e.voll[o.i * 4 + j * 2] = p ? Math.max(0, 0.5 + (p[0] - 0.5) * B / o.b) : -1; e.voll[o.i * 4 + j * 2 + 1] = p ? 0.5 + (p[1] - 0.5) * H / o.hoch : -1; }
    if (this.sicht) this.sicht.neu = true;
  }
  // 13.12. Gregor: „Vernagelte Türen: wenn ich mit PZF/RPG darauf schieße, sollen Tür und Vernagelung aufreißen“ – Einschlag (Nachricht 'bum') bei (x, y, z): Bretter und
  // Zeitungen an Türen und Fenstern im Umkreis r verschwinden. Gemerkt (merken), damit sie auch nach einem Neuaufbau der Front weg bleiben; die Tür selbst bricht der Server.
  bretterBei(x, y, z, r = 1.6, merken = true) {
    if (merken) (this.brettTreffer ??= []).push([x, y, z, r]);
    for (const o of this.brettOrte ?? []) if (!o.weg && Math.hypot(o.x - x, o.z - z) < r + (o.b ?? 1) / 2 && y > o.y - 1.5 && y < o.y + (o.hoch ?? 1) + 1.5) this.brettWeg(o, [o.x - x, o.z - z], !merken);
  }
  // Krater auf freiem Boden (nicht in Häusern), eine gemeinsame Geometrie
  krater(f) {
    let zahl = 0; const s = f.saat ?? 0, pos = [], uv = [], idx = [], R = this.rahmen(), g = this.gelaende, kol = this.kollision;
    for (let i = Math.floor(R.x0 / RASTER); i <= R.x1 / RASTER; i++) for (let j = Math.floor(R.z0 / RASTER); j <= R.z1 / RASTER; j++) {
      const x = (i + hash01(i, j, s + 1)) * RASTER, z = (j + hash01(i, j, s + 2)) * RASTER, st = kampfplatzSchaden(x, z) > 0.3 ? 0 : schaden(f, x, z);   // 26.12. umkämpfte Plätze haben eigene Einschlagstellen (kampfschutt)
      if (st < 0.5 || hash01(i, j, s + 3) > st * KRATER_CHANCE || jenseits(f, { x, z }) > WEIT_M) continue;
      const r = 0.9 + 2.6 * hash01(i, j, s + 4) ** 2; if (kol?.blockiert?.(x, z, r * 0.6)) continue;
      g.auflage(x, z, r * 1.3, hash01(i, j, s + 5) * 6.283, 0.05, pos, uv, idx); zahl++;   // 17.12. auf den Dreiecken des Bodens
    }
    this.kraterZahl = zahl; if (!idx.length) return;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    this.kraterMat ??= new THREE.MeshLambertMaterial({ map: kraterBild(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const m = new THREE.Mesh(geo, this.kraterMat); m.renderOrder = 1; m.frustumCulled = false; this.dazu(m);
  }
  // 20.12. Gregor (Geretsried wie Königsdorf): verkohlte Bäume – bei schwerem Schaden ein Teil (je schwerer, desto mehr), nahe brennenden Häusern mehr (client/pflanzen.mjs verkohlen)
  verkohlt(f) {
    const s = f.saat ?? 0, brand = this.brandOrte;
    this.kohleBaeume = this.pflanzen?.verkohlen(b => {
      const j = jenseits(f, b); if (j < -10 || j > WEIT_M) return false;
      const st = schaden(f, b.x, b.z), nahBrand = brand.some(o => Math.abs(o.x - b.x) < 30 && Math.abs(o.z - b.z) < 30);
      return st >= 0.55 && hash01(Math.round(b.x), Math.round(b.z), s + 31) < (st - 0.5) * 1.1 + (nahBrand ? 0.35 : 0);
    }) ?? 0;
  }
  // 20.12. verkohlte Balken, Bretter, Wellblech, Ziegel und Reifen um ausgebrannte Häuser (client/schrott.mjs, wie im Feindort von Königsdorf)
  schrott(f) {
    const s = f.saat ?? 0, grund = this.daten.grund ?? [], k = this.kollision, g = this.gelaende;
    let q = (Math.floor(hash01(s, 7, 91) * 2147483646) + 1); const r = () => ((q = (q * 16807) % 2147483647) / 2147483647);
    const frei = (x, z) => !k?.blockiert?.(x, z, 0.2);
    const L = { reifen: [], bretter: [], bleche: [], ziegel: [], balken: [] };
    for (const o of this.brandOrte) {
      const ring = grund[o.nr]; if (!ring?.length) continue; const h = [{ g: ring }], an = abst => randPunkt(h, r, frei, abst);
      for (let n = 0; n < 9; n++) { const p = an(6); if (p) L.balken.push([p[0], p[1], r() * 6.28, 1.6 + r() * 2.4, r()]); }
      for (let n = 0; n < 6; n++) { const p = an(7); if (p) L.bretter.push([p[0], p[1], r() * 6.28, 1 + r() * 2, r() * 0.4]); }
      for (let n = 0; n < 2; n++) { const p = an(5); if (p) L.bleche.push([p[0], p[1], r() * 6.28, r()]); }
      for (let n = 0; n < 24; n++) { const p = an(3); if (p) L.ziegel.push([p[0], p[1], r() * 6.28, r()]); }
      if (r() < 0.3) { const p = an(8); if (p) L.reifen.push([p[0], p[1], r() * 6.28, false, 0]); }
    }
    this.schrottZahl = Object.values(L).reduce((a, l) => a + l.length, 0);
    for (const n of schrottNetze(L, (x, z) => g.hoeheAn(x, z, 0), r)) { n.frustumCulled = false; this.dazu(n); (this.dingeSicht ??= new InstanzSicht()).merken(n); }   // 23.12. nur in Sichtweite; Sparmodus bis KLEINKRAM_SPAR
  }
  // Schuttberge vor schwer getroffenen Häusern (Putz/Beton grau, Ziegel rotbraun), dazu einzelne Brocken
  schutt(f) {
    const s = f.saat ?? 0, haufen = [], brocken = [], g = this.gelaende;
    (this.daten.grund ?? []).forEach((ring, nr) => {
      if (!ring?.length) return;
      let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= ring.length; cz /= ring.length;
      const st = schaden(f, cx, cz); if (st < 0.5 || jenseits(f, { x: cx, z: cz }) > WEIT_M || hash01(nr, 51, s) > st * SCHUTT_CHANCE) return;
      const zahl = 1 + Math.floor(hash01(nr, 52, s) * 2.5 * st);
      for (let k = 0; k < zahl; k++) {
        const e = Math.floor(hash01(nr, 60 + k, s) * ring.length), a = ring[e], b = ring[(e + 1) % ring.length], u = 0.15 + 0.7 * hash01(nr, 70 + k, s);
        const ex = b[0] - a[0], ez = b[1] - a[1], l = Math.hypot(ex, ez) || 1; let nx = ez / l, nz = -ex / l;
        const mx = a[0] + ex * u, mz = a[1] + ez * u; if (Math.hypot(mx + nx - cx, mz + nz - cz) < Math.hypot(mx - nx - cx, mz - nz - cz)) { nx = -nx; nz = -nz; }   // nach außen
        const r = 0.6 + 0.7 * hash01(nr, 80 + k, s) * st, x = mx + nx * r * 0.55 + nx * 0.5, z = mz + nz * r * 0.55 + nz * 0.5;   // 0.96.1 Gregor: „Stein vor Garage – unrealistisch“: Haufen höchstens 2,6 m breit und ~0,6 m hoch (vorher bis 5 m / 1,5 m), nie in Wänden, Toren, Zäunen
        if (this.kollision?.blockiert?.(x, z, r * 0.8, 0)) continue;
        haufen.push({ x, z, y: g.hoeheAn(x, z, 0) /* 20.12. Gregor „schwebende Trümmerteile“: mit Gräben und Trichtern */, r, h: Math.min(kampfplatzSchaden(x, z) > 0.3 ? HOCH : 1, r * (0.3 + 0.2 * hash01(nr, 90 + k, s))), w: hash01(nr, 95 + k, s) * 6.283, ziegel: hash01(nr, 99, s) < 0.45 });
        for (let q = 0; q < 8; q++) { const ww = hash01(nr * 7 + k, q, s + 9) * 6.283, d = r * (0.7 + hash01(nr * 7 + k, q, s + 10) * 1.4), bx = x + Math.cos(ww) * d, bz = z + Math.sin(ww) * d; if (this.kollision?.blockiert?.(bx, bz, 0.2, 0)) continue; brocken.push({ x: bx, z: bz, y: g.hoeheAn(bx, bz, 0), gr: 0.07 + 0.16 * hash01(nr * 7 + k, q, s + 11), w: ww, ziegel: hash01(nr, 99, s) < 0.45 }); }
      }
    });
    this.haufen = haufen.length; if (!haufen.length) return;
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), C = new THREE.Color(), V = new THREE.Vector3(), S = new THREE.Vector3();
    const farbe = (z, h) => (z ? C.setRGB(1.15 + 0.2 * h, 0.72 + 0.1 * h, 0.58 + 0.08 * h) : C.setRGB(0.9 + 0.3 * h, 0.9 + 0.29 * h, 0.88 + 0.27 * h));
    this.schuttMat ??= teileMaterial(!SPAREN);
    this.haufenMat ??= schuttMaterial(!SPAREN);   // 0.96.1 glatt schattiert, Farbe/Fleckung je Eckpunkt
    const hg = haufenGeometrie(HAUFEN_FEIN), hm = new THREE.InstancedMesh(hg, this.haufenMat, haufen.length);
    haufen.forEach((p, k) => { Q.setFromEuler(E.set(0, p.w, 0)); M.compose(V.set(p.x, p.y - 0.08, p.z), Q, S.set(p.r, p.h, p.r * 0.8)); hm.setMatrixAt(k, M); hm.setColorAt(k, p.ziegel ? C.setRGB(1, 0.9, 0.85) : C.setRGB(0.9 + 0.2 * hash01(k, 3, 5), 0.9 + 0.2 * hash01(k, 3, 5), 0.9 + 0.2 * hash01(k, 3, 5))); });
    hm.receiveShadow = true; hm.castShadow = !SPAREN; hm.computeBoundingSphere(); hm.frustumCulled = false; this.dazu(hm); (this.sicht ??= new InstanzSicht()).merken(hm);   // 12.12. nur in Sichtweite
    // 20.12. Gregor „die Übergänge zwischen Schutt und Gras fehlen komplett“: um jeden Haufen ein flacher Saum auf dem Gelände (Ringgitter, dem Boden nachgeführt),
    // der unter dem Hügelfuß voll deckt und nach außen krümelig in einen Erd-/Staubsaum ausläuft (schuttRandAnwenden: Deckung als Eckpunktfarbe)
    this.saumMat ??= schuttRandAnwenden(new THREE.MeshLambertMaterial({ map: this.haufenMat.map, color: new THREE.Color(0.85, 0.83, 0.8) }));
    const saum = saumGeometrie(haufen, (x, z) => g.hoeheAn(x, z, 0)), sm = new THREE.Mesh(saum, this.saumMat); sm.name = 'schutt_saum'; sm.receiveShadow = true; this.dazu(sm);
    if (this.grasDaempfer) grasDaempfer.delete(this.grasDaempfer); grasDaempfer.add(this.grasDaempfer = saumGras(haufen));   // Ultra-Halme um die Haufen lichten (client/wiese.mjs)
    const bg = brockenGeometrie(), bm = new THREE.InstancedMesh(bg, this.schuttMat, brocken.length);
    brocken.forEach((p, k) => { Q.setFromEuler(E.set(p.w * 0.3, p.w, p.w * 0.7)); M.compose(V.set(p.x, p.y + p.gr * 0.15, p.z), Q, S.set(p.gr, p.gr, p.gr)); bm.setMatrixAt(k, M); bm.setColorAt(k, farbe(p.ziegel, hash01(k, 4, 6))); });
    bm.computeBoundingSphere(); bm.frustumCulled = false; this.dazu(bm); (this.dingeSicht ??= new InstanzSicht()).merken(bm);   // 12.12. nur in Sichtweite, Sparmodus bis KLEINKRAM_SPAR
  }
  // 26.12. Umkämpfte Plätze (gemeinsam/kampfplatz.mjs): niedriger Schutt am Wandfuß, Sandsäcke vor Fenstern, Hausrat (client/kampfschutt.mjs)
  kampfschutt(f) {
    if (this.grasPlatz) { grasDaempfer.delete(this.grasPlatz); this.grasPlatz = null; } this.platzZahl = 0;
    const g = this.gelaende, k = this.kollision, h = this.haus, t0 = performance.now(), hoehe = (x, z) => (this.grundAn(x, z) >= 0 ? g.terrainAn(x, z) : g.hoeheAn(x, z, 0)) /* unter Häusern das Gelände, nicht der tiefere Fußboden: sonst kippten Teile an der Wand */, zu = (x, z, r) => !!k?.blockiert?.(x, z, r, 0);
    const fuss = wandfuss({ grund: this.daten.grund, tueren: h?.tueren, grundAn: (x, z) => this.grundAn(x, z), blockiert: zu }); if (!fuss.length) return;
    const fenster = (h?.fenster ?? []).filter(w => !w.klein && kampfplatzSchaden(w.x, w.z) > 0.3).map(w => ({ ...w, st: kampfplatzSchaden(w.x, w.z), boden: hoehe(w.x + Math.sin(w.yaw) * 0.3, w.z + Math.cos(w.yaw) * 0.3) })).filter(w => w.y - w.boden > 0.3 && w.y - w.boden < 1.5);
    const plan = kampfschuttPlanen({ fuss, fenster, saat: f.saat ?? 0, sparen: SPAREN, rahmen: this.rahmen(), frei: (x, z, r = 0.05) => this.grundAn(x, z) < 0 && !zu(x, z, r) });
    kampfschuttBauen({ plan, hoehe, haufenGeo: haufenGeometrie(SPAREN ? 1 : 2), sparen: SPAREN, dazu: (n, klein) => { n.computeBoundingSphere(); n.frustumCulled = false; this.dazu(n); (klein ? this.dingeSicht ??= new InstanzSicht() : this.sicht ??= new InstanzSicht()).merken(n); } });
    if (plan.haufen.length) {
      const sm = new THREE.Mesh(saumGeometrie(plan.haufen, hoehe), this.saumMat ??= schuttRandAnwenden(new THREE.MeshLambertMaterial({ map: schuttMaterial(!SPAREN).map, color: new THREE.Color(0.85, 0.83, 0.8) }))); sm.name = 'platz_saum'; sm.receiveShadow = true; this.dazu(sm);
      const pos = [], uv = [], idx = []; for (const p of plan.erde) g.auflage(p.x, p.z, p.r * 1.7, p.w, 0.04, pos, uv, idx);   // Einschlagstellen: Kraterbild mit weichem Rand, erdbraun statt sandfarben
      if (idx.length) { const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); eg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); eg.setIndex(idx); eg.computeVertexNormals();
        const em = new THREE.Mesh(eg, this.erdMat ??= new THREE.MeshLambertMaterial({ map: kraterBild(), color: new THREE.Color(0.5, 0.46, 0.44), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); em.name = 'platz_erde'; em.renderOrder = 1; em.receiveShadow = true; em.frustumCulled = false; this.dazu(em); }
      grasDaempfer.add(this.grasPlatz = saumGras([...plan.haufen, ...plan.erde]));
    }
    this.platzZahl = plan.haufen.length + plan.saecke.length + Object.values(plan.teile).reduce((a, l) => a + l.length, 0); this.platzPlan = plan; this.platzMs = Math.round(performance.now() - t0);   // für Prüfungen
  }
  // tote Zivilisten am Straßenrand: ein Teil zugedeckt (Decke), die übrigen liegen (Menschenfigur, Clip „liegen“, ohne Blut)
  toteLegen(f) {
    const s = f.saat ?? 0, strassen = this.daten.strassen?.strassen ?? [], kand = [];
    strassen.forEach((q, nr) => {
      if (!['residential', 'living_street', 'tertiary', 'secondary', 'primary', 'footway', 'pedestrian', 'unclassified', 'service'].includes(q.t)) return;
      for (let i = 2; i < q.p.length; i += 2) {
        const ax = q.p[i - 2], az = q.p[i - 1], bx = q.p[i], bz = q.p[i + 1], l = Math.hypot(bx - ax, bz - az);
        for (let d = 10; d < l; d += 30) {
          const u = d / l, x = ax + (bx - ax) * u, z = az + (bz - az) * u, st = schaden(f, x, z), j = jenseits(f, { x, z });
          if (st < 0.55 || j < -10 || j > 380 || hash01(nr * 131 + i, d, s + 21) > st * 0.16) continue;
          const nx = -(bz - az) / l, nz = (bx - ax) / l, seite = hash01(nr, i + d, s + 22) < 0.5 ? 1 : -1, ab = (q.b ?? 4) / 2 + 0.6;
          const px = x + nx * ab * seite, pz = z + nz * ab * seite; if (this.kollision?.blockiert?.(px, pz, 0.5)) continue;
          kand.push({ x: px, z: pz, w: hash01(nr, i * 3 + d, s + 23) * 6.283, h: hash01(nr, i + 7 * d, s + 24), j });
        }
      }
    });
    kand.sort((a, b) => a.j - b.j);
    const auswahl = kand.slice(0, TOTE_MAX), decken = [];
    auswahl.forEach((t, i) => {
      if (t.h < 0.55) decken.push(t);
      else this.tote.push({ id: 'tot' + i, typ: ZIVIL_ARTEN[Math.floor(hash01(i, 31, s) * ZIVIL_ARTEN.length)], farbe: Math.floor(hash01(i, 32, s) * 4), x: t.x, z: t.z, blick: t.w, anim: MA.liegen, lp: 0 });
    });
    this.decken = decken; if (!decken.length) return;
    // 0.75.0 drei Fassungen: verschieden zerknautscht, mit Blutflecken (Laken, Wolldecken, Plane)
    this.deckenVar ??= [0, 1, 2].map(v => ({ geo: deckenGeometrie(v), mat: new THREE.MeshStandardMaterial({ roughness: 0.95, side: THREE.DoubleSide, map: deckenBild(v) }) }));
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
    const FARBEN = [[0.88, 0.87, 0.83], [0.42, 0.4, 0.36], [0.3, 0.32, 0.27], [0.8, 0.8, 0.78], [0.22, 0.26, 0.32]];   // Laken, Wolldecken, Plane
    const je = [[], [], []]; decken.forEach((t, k) => je[Math.floor(t.h * 977) % 3].push(t));
    je.forEach((liste, v) => {
      if (!liste.length) return;
      const m = new THREE.InstancedMesh(this.deckenVar[v].geo, this.deckenVar[v].mat, liste.length);
      liste.forEach((t, k) => { Q.setFromAxisAngle(Y, t.w); const g = this.gelaende, y = Math.max(...[[0, 0], [0, 1], [0, -1], [0.5, 0], [-0.5, 0]].map(([a, b]) => g.hoeheAn(t.x + a * Math.cos(t.w) + b * Math.sin(t.w), t.z - a * Math.sin(t.w) + b * Math.cos(t.w), 0))); M.compose(new THREE.Vector3(t.x, y, t.z), Q, new THREE.Vector3(1, 1, 1)); m.setMatrixAt(k, M); m.setColorAt(k, C.setRGB(...FARBEN[Math.floor(t.h * 7.27) % FARBEN.length])); });
      m.receiveShadow = true; m.castShadow = !SPAREN; m.computeBoundingSphere(); m.frustumCulled = false; this.dazu(m);
    });
    // Schuhe schauen am Fußende heraus
    this.schuhMat ??= new THREE.MeshStandardMaterial({ roughness: 0.7, color: 0x1c1915 });
    const sg = new THREE.CapsuleGeometry(0.045, 0.16, 3, 8).rotateX(Math.PI / 2).scale(1.15, 1, 1), sm = new THREE.InstancedMesh(sg, this.schuhMat, decken.length * 2), P = new THREE.Vector3();
    decken.forEach((t, k) => { const g = this.gelaende, c = Math.cos(t.w), sn = Math.sin(t.w); [-0.1, 0.1].forEach((q, j) => { const lx = q, lz = 1.1, x = t.x + lx * c + lz * sn, z = t.z - lx * sn + lz * c; Q.setFromAxisAngle(Y, t.w + q * 1.5); M.compose(P.set(x, g.terrainAn(x, z) + 0.07, z), Q, new THREE.Vector3(1, 1, 1)); sm.setMatrixAt(k * 2 + j, M); }); });
    sm.computeBoundingSphere(); sm.frustumCulled = false; this.dazu(sm);
  }
  // brennende Häuser: Orte vormerken, gezündet werden nur die nächsten (aktualisieren)
  braendePlanen(f) {
    const s = f.saat ?? 0;
    (this.daten.grund ?? []).forEach((ring, nr) => {
      if (!ring?.length || hash01(nr, 61, s) > BRAND_ANTEIL) return;
      let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= ring.length; cz /= ring.length;
      const st = schaden(f, cx, cz); if (st < 0.5 || jenseits(f, { x: cx, z: cz }) > WEIT_M) return;
      this.brandOrte.push({ k: -50000 - nr, x: cx, z: cz, nr });
    });
  }
  // 0.76.0 Kriegskarte für die Haus-Shader (client/haeuser.mjs kriegU): je Haus Ruß (R) und Dachzustand (G), Raster KARTE_M m über alle betroffenen Häuser
  karte(f) {
    const U = this.haus?.kriegU; if (!U) return;
    const s = f.saat ?? 0, brennt = new Set(this.brandOrte.map(b => b.nr)), haeuser = [];
    (this.daten.grund ?? []).forEach((ring, nr) => {
      if (!ring?.length || this.daten.hausInfo?.[nr]?.id === RATHAUS) return;   // 16.12. Rathaus nie ausgebrannt oder mit Dachloch: Gauben, Uhr und Läden (client/rathaus.mjs) blieben sonst in der Luft stehen
      let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= ring.length; cz /= ring.length;
      if (jenseits(f, { x: cx, z: cz }) > WEIT_M) return;
      const st = schaden(f, cx, cz); if (st < 0.3) return;
      const umk = kampfplatzSchaden(cx, cz) > 0.3, h = hash01(nr, 71, s), aus = brennt.has(nr) || (!umk && h < st * 0.22);   // ausgebrannt; 26.12. an umkämpften Plätzen (umk) nicht: beschossen, aber noch bewohnbar – die Dächer bleiben
      const garage = this.daten.hausInfo?.[nr]?.kl === 'garage';   // 0.97 Gregor: „Garage unbeschädigt“ – Garagen und Nebengebäude im Kampfgebiet immer mit Ruß und Einschüssen, oft Loch im Dach oder eingestürzt
      const russ = aus ? 1 : garage ? 0.4 + 0.33 * st * hash01(nr, 72, s) : h < st * 0.8 ? 0.35 + 0.45 * st * hash01(nr, 72, s) : 0;
      const platz = umk && !aus ? Math.min(0.62, Math.max(russ, 0.3 + 0.2 * hash01(nr, 76, s))) : russ;   // 26.12. an umkämpften Plätzen ist keine Fassade ganz heil
      const block = this.daten.hausInfo?.[nr]?.fn === PLATTENBAU;   // LVL3 Kertsch: bis 200 m lange Wohnblocks brennen nur abschnittsweise aus (blockRuss) und stürzen nicht ganz ein
      const dach = aus ? (hash01(nr, 73, s) < 0.55 && !block ? 1 : 0.5) : garage ? (hash01(nr, 74, s) < st * 0.9 ? (hash01(nr, 75, s) < 0.4 ? 1 : 0.5) : 0) : st > 0.6 && hash01(nr, 74, s) < (st - 0.5) * 0.6 ? 0.5 : 0;
      if (kmNummern(this.daten.hausInfo)?.haus === nr || kmWeg(this.daten.hausInfo).includes(nr)) { if (russ) haeuser.push({ ring, russ: Math.min(russ, 0.5), dach: 0, nr, traufe: 99 }); return; }   // 16.12. Kaufmarkt: nur Ruß, Dach und Vordächer bleiben
      if (platz || dach) haeuser.push({ ring, russ: platz, rf: block && aus ? blockRuss(ring, nr, s) : null, dach, nr, traufe: (this.daten.hausInfo?.[nr]?.zg ?? this.gelaende.terrainAn(cx, cz)) + Math.max(1, this.daten.hausInfo?.[nr]?.etagen ?? 2) * 2.6 - 0.15 });
    });
    this.dachHaeuser = haeuser.filter(e => e.dach > 0).sort((a, b) => Math.abs(jenseits(f, a.ring[0] && { x: a.ring[0][0], z: a.ring[0][1] })) - Math.abs(jenseits(f, { x: b.ring[0][0], z: b.ring[0][1] }))); this.kd = null;
    const ix = this.daten.innenKacheln?.index.haeuser, innen = this.innenBoden ??= ix && new Map(ix.filter(h => Number.isFinite(h[7])).map(h => [h[0], { yf: h[7], decken: h[8] }]));
    for (const e of this.dachHaeuser) { const i = this.daten.hausInfo?.[e.nr]; e.f = dachLoch(e); e.zg = i?.zg; e.innen = innen?.get(e.nr); if (Number.isFinite(i?.zg)) e.decke = i.zg + Math.max(1, i.etagen ?? 1) * 2.8 - 0.1; }   // Form des Dachschadens
    this.haus.dachschaden?.setzen(this.dachHaeuser);
    if (!haeuser.length) { U.uKriegA.value.set(0, 0, 0, 0); return; }
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const e of haeuser) for (const p of e.ring) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); }
    x0 -= 4; z0 -= 4; x1 += 4; z1 += 4;
    const yBasis = Math.min(...haeuser.map(e => e.traufe)) - 1;   // Traufenhöhen (B/A, 1 cm) für die Holz-/Blechteile des Dachrands (client/haeuser.mjs)
    const M = KARTE_M, w = Math.min(2048, Math.ceil((x1 - x0) / M)), hh = Math.min(2048, Math.ceil((z1 - z0) / M)), daten = new Uint8Array(w * hh * 4);
    for (const e of haeuser) {   // Grundriss (um 1,5 m erweitert, damit die Wände sicher drin liegen) ins Raster
      let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of e.ring) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }
      for (let j = Math.max(0, Math.floor((b - 1.5 - z0) / M)); j <= Math.min(hh - 1, Math.floor((d + 1.5 - z0) / M)); j++) for (let i = Math.max(0, Math.floor((a - 1.5 - x0) / M)); i <= Math.min(w - 1, Math.floor((c + 1.5 - x0) / M)); i++) {
        const x = x0 + (i + 0.5) * M, z = z0 + (j + 0.5) * M; if (!nahAmRing(e.ring, x, z, 1.5)) continue;
        if (!imPolygon(e.ring, x, z)) { const n = this.grundAn(x, z); if (n >= 0 && n !== e.nr) continue; }   // 16.12. Nachbarhaus Wand an Wand behält sein Dach
        const o = (j * w + i) * 4; daten[o] = Math.max(daten[o], Math.round((e.rf ? e.rf(x, z) : e.russ) * 255)); if (e.dach) daten[o + 1] = Math.max(daten[o + 1], sdWert(e.f(x, z)));
        const tr = Math.min(65535, Math.max(0, Math.round((e.traufe - yBasis) * 100))), alt = daten[o + 2] * 256 + daten[o + 3]; if (tr > alt) { daten[o + 2] = tr >> 8; daten[o + 3] = tr & 255; }
      }
    }
    const t = new THREE.DataTexture(daten, w, hh); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
    this.kd = { daten, w, hh, x0, z0 };
    U.tKrieg.value.dispose?.(); U.tKrieg.value = t; U.uKriegA.value.set(x0, z0, 1 / (w * M), 1 / (hh * M)); U.uKriegY.value = yBasis;
    this.russHaeuser = haeuser.length;
  }
  // 0.76.0 eingestürzte Häuser: Schutt im Inneren (Sparren, Dachstücke, Dachboden: client/dachschaden.mjs)
  daecher() {
    const liste = (this.dachHaeuser ?? []).slice(0, DACH_MAX), info = this.daten.hausInfo, g = this.gelaende; if (!liste.length) return;
    const haufen = [], brocken = [];
    for (const e of liste) {
      const r = e.ring, inf = info?.[e.nr];
      let la = 0, w = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > la) { la = l; w = Math.atan2(b[1] - a[1], b[0] - a[0]); } }
      const ux = Math.cos(w), uz = Math.sin(w), vx = -uz, vz = ux;   // u = Firstrichtung, v = quer
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, cx = 0, cz = 0;
      for (const p of r) { const u = p[0] * ux + p[1] * uz, v = p[0] * vx + p[1] * vz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); cx += p[0]; cz += p[1]; }
      cx /= r.length; cz /= r.length;   // 0.96.0 auch lange Häuser/Hallen (vorher übersprungen: Dach weg, aber nichts zu sehen): Sparren in Reihen, Schutt in Haufen
      const boden = e.innen?.yf ?? inf?.zg ?? g.terrainAn(cx, cz), weg = e.dach > 0.85, breit = v1 - v0;
      if (weg) {   // 0.99.148 niedrige Haufen statt riesiger Kuppeln; Abstand zu Wänden und Türen
        const n = Math.max(1, Math.round((u1 - u0) / 9));
        for (let q = 0; q < n; q++) for (let j = 0; j < 4; j++) {
          const z = i => hash01(e.nr * 31 + q, 600 + j * 10 + i, 3), h = 0.25 + 0.3 * z(0), ru = 0.8 + 0.8 * z(1), rv = 0.6 + 0.6 * z(2);
          const uq = u0 + (u1 - u0) * (q + 0.15 + 0.7 * z(3)) / n, vq = v0 + breit * (0.15 + 0.7 * z(4)), x = uq * ux + vq * vx, y = uq * uz + vq * vz;
          if (!imPolygon(r, x, y) || nahAmRing(r, x, y, Math.max(ru, rv) + 0.6)) continue;
          haufen.push({ x, z: y, y: boden, ru, rv, h, w: w + (z(5) - 0.5) * 1.6 });
          for (let k = 0; k < 9; k++) { const a = z(6) * 6.28 + k * 2.4, d = 0.7 + 0.8 * hash01(e.nr + k, 700 + j, q), bx = x + Math.cos(a) * ru * d, bz = y + Math.sin(a) * rv * d;
            if (imPolygon(r, bx, bz) && !nahAmRing(r, bx, bz, 0.35)) brocken.push({ x: bx, z: bz, y: boden, s: 0.12 + 0.3 * hash01(e.nr + k, 710 + j, q), w: a, kipp: hash01(e.nr + k, 720 + j, q) - 0.5, ziegel: hash01(e.nr + k, 730 + j, q) < 0.3 }); }
        }
      }
    }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
    if (haufen.length) {
      this.haufenMat ??= schuttMaterial(!SPAREN);
      const m = new THREE.InstancedMesh(haufenGeometrie(HAUFEN_FEIN), this.haufenMat, haufen.length);
      haufen.forEach((p, k) => { Q.setFromAxisAngle(V.set(0, 1, 0), -p.w); M.compose(V.set(p.x, p.y - 0.05, p.z), Q, S.set(p.ru, p.h, p.rv)); m.setMatrixAt(k, M); });
      m.receiveShadow = true; m.castShadow = !SPAREN; m.computeBoundingSphere(); m.frustumCulled = false; this.dazu(m); (this.sicht ??= new InstanzSicht()).merken(m);
    }
    if (brocken.length) {
      this.schuttMat ??= teileMaterial(!SPAREN);
      const m = new THREE.InstancedMesh(brockenGeometrie(), this.schuttMat, brocken.length);
      brocken.forEach((p, k) => { Q.setFromEuler(E.set(p.kipp, p.w, p.kipp * 0.6)); M.compose(V.set(p.x, p.y + p.s * 0.15, p.z), Q, S.set(p.s, p.s, p.s)); m.setMatrixAt(k, M); m.setColorAt(k, p.ziegel ? C.setRGB(0.9, 0.5, 0.38) : C.setRGB(0.75, 0.73, 0.7)); });
      m.receiveShadow = true; m.castShadow = !SPAREN; m.computeBoundingSphere(); m.frustumCulled = false; this.dazu(m); (this.dingeSicht ??= new InstanzSicht()).merken(m);
    }
    this.dachZahl = liste.length;
    this.innenHuelle();
  }
  // 0.88.0 Häuser mit Loch im Dach: von oben sah man durch sie hindurch (Innenräume gibt es nur nah am Spieler). Verkohlter Boden und Innenseite der
  // Außenwände (0,3 m nach innen versetzt, bis zur Traufe) als ein Netz für alle betroffenen Häuser.
  innenHuelle() {
    const info = this.daten.hausInfo, g = this.gelaende, pos = [], farbe = [], idx = [], mitte = [], bodenKz = [];
    for (const e of this.dachHaeuser ?? []) {
      if (e.dach <= 0.3) continue;
      const r = e.ring, inf = info?.[e.nr]; if (!r?.length || r.length < 3) continue;
      let cx = 0, cz = 0; for (const p of r) { cx += p[0]; cz += p[1]; } cx /= r.length; cz /= r.length;
      const boden = (inf?.zg ?? g.terrainAn(cx, cz)) + 0.06, traufe = (inf?.zg ?? boden) + Math.max(1, inf?.etagen ?? 2) * 2.6 - 0.1;
      const innen = r.map(p => { const dx = cx - p[0], dz = cz - p[1], l = Math.hypot(dx, dz) || 1, a = Math.min(0.3, l * 0.3); return [p[0] + dx / l * a, p[1] + dz / l * a]; });
      const hell = 0.11 + 0.06 * hash01(e.nr, 700, 3), rad = Math.max(...r.map(p => Math.hypot(p[0] - cx, p[1] - cz))), n0 = pos.length / 3;
      // Boden (Dreiecksfächer reicht nicht für konkave Grundrisse: ShapeUtils)
      const v0 = pos.length / 3, kontur = innen.map(p => new THREE.Vector2(p[0], p[1]));
      for (const p of innen) { pos.push(p[0], boden, p[1]); farbe.push(hell * 0.8, hell * 0.75, hell * 0.7); }
      for (const t of THREE.ShapeUtils.triangulateShape(kontur, [])) idx.push(v0 + t[0], v0 + t[2], v0 + t[1]);
      // Innenwände: je Kante ein Viereck (beidseitig gezeichnet)
      for (let i = 0; i < innen.length; i++) {
        const a = innen[i], b = innen[(i + 1) % innen.length], w0 = pos.length / 3;
        pos.push(a[0], boden, a[1], b[0], boden, b[1], b[0], traufe, b[1], a[0], traufe, a[1]);
        for (let k = 0; k < 4; k++) { const f = k < 2 ? hell * 0.7 : hell * 1.5; farbe.push(f, f * 0.95, f * 0.9); }   // unten verrußt, oben heller Putz
        idx.push(w0, w0 + 1, w0 + 2, w0, w0 + 2, w0 + 3);
      }
      // Mauerkrone (Gregor 8.12. „Häuser ohne Dach: Wände mit Dicke“): der Streifen zwischen Außenwand und Innenseite oben geschlossen – von oben und aus dem
      // Obergeschoss gegenüber sieht man Mauerwerk statt einer papierdünnen Wand mit Spalt. Ziegelrot/Putzgrau je Kante, leicht verrußt.
      for (let i = 0; i < r.length; i++) {
        const j = (i + 1) % r.length, w0 = pos.length / 3, z = hash01(e.nr, 720 + i, 3), f = z < 0.5 ? [0.3, 0.13, 0.09] : [0.26, 0.25, 0.23], d = 0.75 + 0.5 * hash01(e.nr, 740 + i, 3);
        pos.push(r[i][0], traufe, r[i][1], r[j][0], traufe, r[j][1], innen[j][0], traufe, innen[j][1], innen[i][0], traufe, innen[i][1]);
        for (let k = 0; k < 4; k++) farbe.push(f[0] * d, f[1] * d, f[2] * d);
        idx.push(w0, w0 + 2, w0 + 1, w0, w0 + 3, w0 + 2);
      }
      for (let i = n0; i < pos.length / 3; i++) { mitte.push(cx, cz, rad); bodenKz.push(i < n0 + innen.length ? 1 : 0); }
    }
    if (!idx.length) return;
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(farbe, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    geo.setAttribute('boden', new THREE.Float32BufferAttribute(bodenKz, 1));   // 0.96.0 1 = Boden (wird unregelmäßig ausgefranst)
    geo.setAttribute('mitte', new THREE.Float32BufferAttribute(mitte, 3));
    if (!this.huelleMat) {   // nah am Spieler (client/innenhaus.mjs NAH) zeichnen die echten Innenräume: dort ausblenden
      const U = this.huelleU = { uSpieler: { value: new THREE.Vector2(1e9, 1e9) }, uNah: { value: INNEN_NAH } };
      this.huelleMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
      this.huelleMat.onBeforeCompile = sh => {
        Object.assign(sh.uniforms, U);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 mitte; attribute float boden; varying float vNah; varying float vBo; varying vec2 vWp; uniform vec2 uSpieler; uniform float uNah;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBo = boden; vWp = position.xz;\nvNah = max(0.0, distance(mitte.xy, uSpieler) - mitte.z) - uNah;');
        // 0.96.0 Boden: Rauschen schneidet Löcher und gezackte Ränder hinein (vorher eine gerade schwarze Platte in Hausform), dazwischen verkohlt gefleckt
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vNah; varying float vBo; varying vec2 vWp;\nfloat hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh(i), hh(i + vec2(1.0, 0.0)), f.x), mix(hh(i + vec2(0.0, 1.0)), hh(i + vec2(1.0, 1.0)), f.x), f.y); }`).replace('void main() {', 'void main() {\n  if (vNah < 0.0) discard;\n  if (vBo > 0.5) { float n = vn(vWp * 0.55) * 0.6 + vn(vWp * 2.3) * 0.4; if (n > 0.62) discard; }');
        sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  if (vBo > 0.5) diffuseColor.rgb *= 0.55 + 1.2 * vn(vWp * 1.7 + 5.0);');
      };
    }
    const m = new THREE.Mesh(geo, this.huelleMat); m.receiveShadow = true; m.frustumCulled = false; this.dazu(m); this.huellen = idx.length;
  }
  // 0.76.0 Holzmasten mit Freileitungen an Wohn- und Nebenstraßen (Kampfgebiet und 500 m davor): im Feindgebiet schief, abgeknickt oder umgestürzt,
  // die Leitungen hängen bis auf die Straße oder sind gerissen. Reine Kulisse (kein Hindernis).
  masten(f) {
    const s = f.saat ?? 0, strassen = this.daten.strassen?.strassen ?? [], kol = this.kollision, g = this.gelaende, masten = [], drahte = [], mastOrte = this.mastOrte = [];
    const ARTEN = new Set(['residential', 'tertiary', 'unclassified', 'living_street', 'secondary']);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), S = new THREE.Vector3(1, 1, 1);
    strassen.forEach((q, nr) => {
      if (!ARTEN.has(q.t) || q.p.length < 4 || masten.length >= MAST_MAX) return;
      let rest = MAST_ABSTAND * hash01(nr, 1, s + 81), vorher = null;
      for (let i = 2; i < q.p.length; i += 2) {
        const ax = q.p[i - 2], az = q.p[i - 1], bx = q.p[i], bz = q.p[i + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.1) continue;
        const nx = (bz - az) / l, nz = -(bx - ax) / l, ab = (q.b ?? 5) / 2 + 1.3;
        for (let d = rest; d < l; d += MAST_ABSTAND) {
          const x = ax + (bx - ax) * d / l + nx * ab, z = az + (bz - az) * d / l + nz * ab, j = jenseits(f, { x, z });
          if (j < -500 || j > WEIT_M || kol?.blockiert?.(x, z, 0.3)) { vorher = null; continue; }
          const k = masten.length, st = schaden(f, x, z), h = hash01(nr * 31 + i, Math.round(d), s + 82);
          let lage = j < 0 || st < 0.5 || h > st * 0.45 ? 0 : h < st * 0.1 ? 2 : 1;   // 0 steht, 1 schief, 2 umgestürzt (0.83.0 deutlich weniger: die meisten Masten stehen noch)
          let kipp = lage === 0 ? (h - 0.5) * 0.03 : lage === 1 ? 0.12 + 0.35 * hash01(k, 2, s + 83) : Math.PI / 2;
          let dreh = Math.atan2(bx - ax, bz - az), fall = dreh + (hash01(k, 4, s + 84) < 0.5 ? Math.PI / 2 : -Math.PI / 2) + (hash01(k, 5, s + 84) - 0.5);
          // 23.12. umgestürzt: nur dahin, wo auf ganzer Länge Platz ist (sonst bleibt er schief stehen); der Querträger liegt quer zum Mast flach mit auf
          if (lage === 2) { const w = mastPlatz((a, b, q) => !!kol?.blockiert?.(a, b, q), x, z, fall, MAST_H); if (w === null) { lage = 1; kipp = 0.12 + 0.2 * hash01(k, 2, s + 83); } else { fall = w; dreh = Math.sin(w - dreh) > 0 ? w - Math.PI / 2 : w + Math.PI / 2; } }
          let y = g.hoeheAn(x, z, 0); const knick = lage === 2 && hash01(k, 6, s + 85) < 0.2;   // abgeknickt: ein Stumpf bleibt stehen
          // Mast: Fuß (bzw. Knickstelle) und Richtung
          const fuss = knick ? 2 + 1.5 * hash01(k, 7, s) : 0;
          if (lage === 2) {   // liegt auf dem gezeichneten Boden bzw. lehnt am Stumpf, Spitze am Boden (gemeinsam/mastlage.mjs)
            const boden = (a, b) => Math.max(g.hoeheAn(a, b, 0), g.netzAn?.(a, b) ?? -1e9), o = knick ? mastGeknickt(boden, x, z, fall, MAST_H - fuss, y + fuss) : mastLiegt(boden, x, z, fall, MAST_H); kipp = o.kipp; if (!knick) y = o.y;
          }
          E.set(kipp, fall, 0); Q.setFromEuler(E);
          M.compose(V.set(x, y + fuss, z), Q, S.set(1, MAST_H - fuss, 1)); masten.push(M.clone());
          if (knick) { E.set(0, 0, 0); Q.setFromEuler(E); M.compose(V.set(x, y, z), Q, S.set(1, fuss, 1)); masten.push(M.clone()); }
          // Querträger oben: drei Aufhängepunkte quer zur Straße
          const oben = [-0.65, 0, 0.65].map(o => new THREE.Vector3(Math.cos(dreh) * o, MAST_H - fuss - 0.25, -Math.sin(dreh) * o));
          const tr = new THREE.Matrix4().compose(V.set(x, y + fuss, z), Q, new THREE.Vector3(1, 1, 1)), punkte = oben.map(p => p.clone().applyMatrix4(tr));
          masten.push(new THREE.Matrix4().compose(punkte[1], new THREE.Quaternion().setFromEuler(new THREE.Euler(kipp, fall, 0, 'YXZ')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), dreh - fall)), new THREE.Vector3(1.5, 0.12, 0.12)).multiply(new THREE.Matrix4().makeScale(1, 1, 1)));
          const neu = { punkte, lage, x, z, y }; mastOrte.push({ x, z, lage, knick, fall });
          if (vorher) for (let w = 0; w < 3; w++) {
            const a = vorher.punkte[w], b = punkte[w], kaputt = Math.max(vorher.lage, lage), r = hash01(k, 10 + w, s + 86);
            if (kaputt === 0) drahte.push(kette(a, b, 0.9 + 0.6 * r, g));   // 0.83.0 hängt sichtbar durch (34 m Feld)
            else if (r < 0.6) {   // gerissen: beide Enden hängen herab und liegen auf der Straße
              const mx = (a.x + b.x) / 2 + (r - 0.17) * 6, mz = (a.z + b.z) / 2 + (hash01(k, 20 + w, s) - 0.5) * 6, boden = g.terrainAn(mx, mz) + 0.03;
              drahte.push(kette(a, new THREE.Vector3(mx - (b.x - a.x) * 0.08, boden, mz - (b.z - a.z) * 0.08), 0.2), kette(b, new THREE.Vector3(mx + (b.x - a.x) * 0.08, boden, mz + (b.z - a.z) * 0.08), 0.2));
            } else drahte.push(kette(a, b, Math.max(0.6, Math.min(a.y, b.y) - (g.terrainAn((a.x + b.x) / 2, (a.z + b.z) / 2) + 0.05 + r * 1.5)), g));   // hängt tief durch, teils bis auf den Boden
          }
          vorher = neu;
        }
        rest = MAST_ABSTAND - ((l - rest) % MAST_ABSTAND);
      }
    });
    this.mastZahl = masten.length; if (!masten.length) return;
    this.mastMat ??= new THREE.MeshStandardMaterial({ color: 0x3d2f22, roughness: 0.95 });
    const geo = new THREE.CylinderGeometry(0.1, 0.13, 1, 7).translate(0, 0.5, 0), m = new THREE.InstancedMesh(geo, this.mastMat, masten.length);
    masten.forEach((mm, k) => m.setMatrixAt(k, mm));
    // Querträger sind Würfel: eigene Geometrie wäre schöner, der Zylinder (flach skaliert) reicht aus der Ferne
    m.castShadow = !SPAREN; m.receiveShadow = true; m.computeBoundingSphere(); m.frustumCulled = false; this.dazu(m);
    if (drahte.length) {
      const pos = []; for (const d of drahte) for (let i = 1; i < d.length; i++) pos.push(d[i - 1].x, d[i - 1].y, d[i - 1].z, d[i].x, d[i].y, d[i].z);
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      this.drahtMat ??= new THREE.LineBasicMaterial({ color: 0x1a1a1a });
      const l = new THREE.LineSegments(lg, this.drahtMat); l.frustumCulled = false; this.dazu(l);
    }
  }
  // 0.76.1 Alltagsgegenstände an Straßen und Gehwegen (client/strassendinge.mjs): diesseits abgestellt, jenseits meist umgekippt; Modelle kommen nachgeladen
  dinge(f) {
    const s = f.saat ?? 0, strassen = this.daten.strassen?.strassen ?? [], kol = this.kollision, g = this.gelaende, orte = [];
    const ARTEN = new Set(['residential', 'tertiary', 'unclassified', 'living_street', 'secondary', 'pedestrian', 'service', 'footway']);
    const artWahl = r => { let x = r * DINGE_SUMME; for (let i = 0; i < DINGE.length; i++) if ((x -= DINGE[i].w) <= 0) return i; return -1; };   // −1: Platz bleibt leer
    strassen.forEach((q, nr) => {
      if (!ARTEN.has(q.t) || orte.length >= DINGE_MAX) return;
      for (let i = 2; i < q.p.length; i += 2) {
        const ax = q.p[i - 2], az = q.p[i - 1], bx = q.p[i], bz = q.p[i + 1], l = Math.hypot(bx - ax, bz - az); if (l < 1) continue;
        for (let d = 6 + 20 * hash01(nr, i, s + 90); d < l; d += 22) {
          const u = d / l, h = hash01(nr * 17 + i, Math.round(d), s + 91), mx = ax + (bx - ax) * u, mz = az + (bz - az) * u, j = jenseits(f, { x: mx, z: mz });
          if (j < -500 || j > WEIT_M) continue;
          const st = schaden(f, mx, mz); if (h > 0.18 + 0.5 * st) continue;   // im Kampfgebiet dichter
          const seite = hash01(nr, i * 7 + d, s + 92) < 0.5 ? 1 : -1, ab = (q.b ?? 4) / 2 + 0.4 + 1.8 * hash01(nr, i + d, s + 93) * (j > 0 ? 1.6 : 1) - (j > 0 && hash01(nr, d, s + 94) < 0.3 ? (q.b ?? 4) / 2 : 0);
          const nx = -(bz - az) / l * seite, nz = (bx - ax) / l * seite, x = mx + nx * ab, z = mz + nz * ab;
          if (kol?.blockiert?.(x, z, 0.4) || kol?.torFrei?.imStreifen(x, z, 0.4)) continue;
          const art = artWahl(hash01(nr, i * 3 + d, s + 95)); if (art < 0) continue;
          const liegt = j > 0 && hash01(nr, i * 5 + d, s + 96) < 0.75;
          orte.push({ x, z, y: g.terrainAn(x, z), w: Math.atan2(bx - ax, bz - az) + (liegt ? (hash01(nr, d, s + 97) - 0.5) * 3 : (hash01(nr, d, s + 98) - 0.5) * 0.4), liegt, art });
        }
      }
    });
    this.dingeOrte = orte; if (!orte.length) return;
    const front = this.front;
    // 12.12. Straßendinge nur in Sichtweite (vorher alle der Karte, z. B. 85 Fahrräder im Bild), im Sparmodus bis KLEINKRAM_SPAR
    dingeLaden().then(modelle => { if (this.front !== front) return; this.dingeZahl = dingeBauen(modelle, orte, n => { this.dazu(n); (this.dingeSicht ??= new InstanzSicht()).merken(n); }, !SPAREN); }).catch(e => console.warn('Straßendinge:', e.message));
  }
  russAn(x, z) { const k = this.kd; if (!k) return 0; const i = Math.floor((x - k.x0) / KARTE_M), j = Math.floor((z - k.z0) / KARTE_M); return i < 0 || j < 0 || i >= k.w || j >= k.hh ? 0 : k.daten[(j * k.w + i) * 4] / 255; }
  // Liste für die Menschendarstellung: nur die Toten in der Nähe
  toteNah(x, z) { return this.tote.length ? this.tote.filter(t => Math.abs(t.x - x) < TOTE_SICHT && Math.abs(t.z - z) < TOTE_SICHT) : LEER; }
  aktualisieren(dt, v, auge = v, weit = Infinity, faktor = 0) {   // faktor: Bildpunkte je Meter in 1 m Abstand (instanzsicht.mjs bildFaktor)
    this.haus?.dachschaden?.aktualisieren(auge); this.gefallen?.aktualisieren(dt);
    this.huelleU?.uSpieler.value.set(v.x, v.z); this.sicht?.aktualisieren(auge.x, auge.z, weit, faktor); this.dingeSicht?.aktualisieren(auge.x, auge.z, SPAREN ? Math.min(weit, KLEINKRAM_SPAR) : weit, faktor);   // 0.99.144 Schuttteppich nur in Sichtweite der Kamera
    if (!this.front || !this.brandOrte.length || (this.uhr -= dt) > 0) return;
    this.uhr = 2;
    const feuer = this.fahrK?.feuer; if (!feuer) return;
    const nah = this.brandOrte.map(b => ({ b, d: Math.hypot(b.x - v.x, b.z - v.z) })).filter(e => e.d < BRAND_WEIT).sort((a, b) => a.d - b.d).slice(0, HAUS.nah + HAUS.saeulen).map(e => e.b);
    const soll = new Set(nah.map(b => b.k));
    for (const k of [...this.brandAn.keys()]) if (!soll.has(k)) { feuer.hausStopp(k); this.brandAn.delete(k); }
    for (const b of nah) if (!this.brandAn.has(b.k)) { this.hausZuenden(b.k, b.nr, b.x, b.z, Infinity); this.brandAn.set(b.k, true); }
  }
  // 0.87.0 Haus (Index in daten.grund) an (x, z) oder −1: eigenes Raster über die Grundrisse (die Nummern von daten.innen sind andere)
  grundAn(x, z) {
    const G = this.daten.grund ?? [];
    if (!this.grundRaster) {
      const R = this.grundRaster = new Map();
      G.forEach((ring, nr) => { if (!ring?.length) return; let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of ring) { a = Math.min(a, p[0]); b = Math.min(b, p[1]); c = Math.max(c, p[0]); d = Math.max(d, p[1]); }
        for (let i = Math.floor(a / 32); i <= Math.floor(c / 32); i++) for (let j = Math.floor(b / 32); j <= Math.floor(d / 32); j++) { const k = i * 100003 + j; let l = R.get(k); if (!l) R.set(k, l = []); l.push(nr); } });
    }
    for (const nr of this.grundRaster.get(Math.floor(x / 32) * 100003 + Math.floor(z / 32)) ?? []) if (imPolygon(G[nr], x, z)) return nr;
    return -1;
  }
  // Fenster je Haus: einmal zugeordnet (Punkt knapp hinter der Scheibe, in beiden Richtungen probiert)
  fensterVon(nr) {
    const h = this.haus; if (!h?.fenster) return [];
    if (!this.fensterJe) { this.fensterJe = new Map(); h.fenster.forEach((w, i) => { const nx = Math.sin(w.yaw), nz = Math.cos(w.yaw); let n = this.grundAn(w.x - nx * 0.4, w.z - nz * 0.4); if (n < 0) n = this.grundAn(w.x + nx * 0.4, w.z + nz * 0.4); if (n < 0) return; let l = this.fensterJe.get(n); if (!l) this.fensterJe.set(n, l = []); l.push(i); }); }
    return this.fensterJe.get(nr) ?? [];
  }
  // Haus nr brennt: Flammen aus den (nicht kleinen) Fenstern, die Scheiben sind heraus; dauer s (Infinity = Kriegsgebiet)
  hausZuenden(k, nr, x, z, dauer) {
    const h = this.haus, feuer = this.fahrK?.feuer; if (!feuer) return null;
    const idx = this.fensterVon(nr), fenster = [];
    let dach = -Infinity;
    for (const i of idx) { const w = h.fenster[i]; dach = Math.max(dach, w.y + w.sy); if (w.klein) continue; fenster.push({ x: w.x, y: w.y, z: w.z, nx: Math.sin(w.yaw), nz: Math.cos(w.yaw), sx: w.sx, sy: w.sy }); if (h.kaputt) h.kaputt[i] = 2.6; }
    if (idx.length && h.kaputt) h.lichtGeaendert();
    const y0 = this.gelaende.terrainAn(x, z), inf = this.daten.hausInfo?.[nr]; if (Number.isFinite(inf?.hf) && Number.isFinite(inf?.zg)) dach = inf.zg + inf.hf - 1; if (!isFinite(dach)) dach = y0 + 6;   // First (haeuser_info.json)
    return feuer.haus(k, x, y0, z, dach + 1, fenster, dauer);
  }
  // 0.97.0 Gregor: Dachhöhe (m) des Hauses bei (x, z) aus haeuser_info.json (First, für Trümmer auf dem Dach) oder NaN
  dachHoehe(x, z) { const nr = this.grundAn(x, z); const inf = nr >= 0 ? this.daten.hausInfo?.[nr] : null; return Number.isFinite(inf?.hf) && Number.isFinite(inf?.zg) ? inf.zg + (inf.hf - 1) * 0.75 : NaN; }
  // Einschlag in Haus nr (client/truemmer.mjs): das Haus fängt Feuer und brennt lange (auch außerhalb des Kriegsgebiets)
  treffer(nr, x, z) {
    if (nr === null) nr = this.grundAn(x, z); if (nr < 0) return null;
    const ring = this.daten.grund?.[nr]; if (!ring?.length || this.brandAn.has(-50000 - nr) || this.fahrK?.feuer?.haeuser.has(-60000 - nr)) return null;
    let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= ring.length; cz /= ring.length;
    return this.hausZuenden(-60000 - nr, nr, cx, cz, HAUS.feuer);
  }
  rahmen() { const R = rahmen(this.daten.meta); return { x0: R.xw, x1: R.xe, z0: R.zn, z1: R.zs }; }
}
const LEER = [];
const RUSS_OBEN = 0.9;   // m: höchstens so hoch über dem obersten Fenster (darüber ist meist die Dachkante)
const KARTE_M = 1;
// Leitung von a nach b als Kette (Durchhang d m in der Mitte, Parabel), 10 Stücke; g: Gelände, damit sie nicht unter den Boden hängt
function kette(a, b, d, g = null) {
  const aus = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; let y = a.y + (b.y - a.y) * t - d * 4 * t * (1 - t);
    if (g) y = Math.max(y, g.terrainAn(x, z) + 0.03);
    aus.push(new THREE.Vector3(x, y, z));
  }
  return aus;
}   // m je Rasterzelle der Kriegskarte
// liegt (x, z) im Ring oder höchstens r davor?
function nahAmRing(ring, x, z, r) {
  let drin = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) drin = !drin;
  }
  if (drin) return true;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, az] = ring[j], [bx, bz] = ring[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    if (Math.hypot(ax + dx * t - x, az + dz * t - z) <= r) return true;
  }
  return false;
}

// Rußfahne: unten dicht über dem Fenstersturz, nach oben ausfransend
// LVL3: Ruß eines langen Wohnblocks – je angefangene 45 m Hauslänge eine Brandstelle (9–15 m), dorthin voll verrußt, dazwischen nur grau
const PLATTENBAU = '31001_1099';
function blockRuss(ring, nr, s) {
  const lang = Math.max(...ring.map(p => Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]))), n = Math.max(1, Math.round(lang / 45)), orte = [];
  for (let i = 0; i < n; i++) { const a = Math.floor(hash01(nr, 301 + i, s) * ring.length), p = ring[a], q = ring[(a + 1) % ring.length], t = hash01(nr, 331 + i, s); orte.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, 9 + 6 * hash01(nr, 361 + i, s)]); }
  return (x, z) => { let v = 0.28; for (const [a, b, r] of orte) { const d = Math.hypot(x - a, z - b); v = Math.max(v, d < r ? 1 : 1 - (d - r) / 9); } return v; };
}
function russBild() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128; const g = c.getContext('2d');
  for (let i = 0; i < 40; i++) {
    const y = 128 - (i / 40) * 128, x = 32 + Math.sin(i * 1.7) * 6 * (i / 40), r = 14 + 14 * (i / 40), a = 0.22 * (1 - i / 44);
    const v = g.createRadialGradient(x, y, 0, x, y, r); v.addColorStop(0, `rgba(10,9,8,${a})`); v.addColorStop(1, 'rgba(10,9,8,0)'); g.fillStyle = v; g.fillRect(0, 0, 64, 128);
  }
  // 0.85.4 nach oben ganz auslaufen (sonst endet die Fahne mit einer geraden Kante)
  const v = g.createLinearGradient(0, 0, 0, 128); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.45, 'rgba(0,0,0,1)'); v.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = v; g.fillRect(0, 0, 64, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// 20.12. Saum um die Schutthaufen: je Haufen ein Ringgitter (SAUM_RINGE × SAUM_SEG) von 0,5 r bis SAUM_AUSSEN r, Ellipse wie der Hügel (r × 0,8 r, gedreht um w),
// jeder Punkt 1,5 cm über dem Gelände (hoehe(x, z)), Deckung innen 1, ab dem Hügelfuß nach außen auf 0; uv in Weltmetern wie das Schuttbild des Hügels
const SAUM_RINGE = 6, SAUM_SEG = 20, SAUM_AUSSEN = 1.75;
export function saumGeometrie(haufen, hoehe) {
  const pos = [], col = [], uv = [], idx = [];
  for (const p of haufen) {
    const c = Math.cos(p.w), s = Math.sin(p.w), basis = pos.length / 3;
    for (let k = 0; k <= SAUM_RINGE; k++) {
      const t = k / SAUM_RINGE, f = 0.5 + (SAUM_AUSSEN - 0.5) * t, d = k === SAUM_RINGE ? 0 : Math.max(0, Math.min(1, 1 - (f - 0.85) / (SAUM_AUSSEN - 0.85) * 1.15));
      for (let j = 0; j < SAUM_SEG; j++) {
        const a = j / SAUM_SEG * 6.2832, wob = 1 + 0.18 * Math.sin(a * 3 + p.x) * t + 0.1 * Math.sin(a * 5 + p.z) * t, lx = Math.cos(a) * p.r * f * wob, lz = Math.sin(a) * p.r * 0.8 * f * wob;
        const x = p.x + lx * c + lz * s, z = p.z - lx * s + lz * c;   // wie Euler(0, w): x' = x cos + z sin, z' = −x sin + z cos
        pos.push(x, hoehe(x, z) + 0.015, z); col.push(d, d, d); uv.push(x * 0.36, -z * 0.36);
      }
    }
    for (let k = 0; k < SAUM_RINGE; k++) for (let j = 0; j < SAUM_SEG; j++) {
      const a = basis + k * SAUM_SEG + j, b = basis + k * SAUM_SEG + (j + 1) % SAUM_SEG, cc = b + SAUM_SEG, dd = a + SAUM_SEG;
      idx.push(a, cc, dd, a, b, cc);   // von oben gegen den Uhrzeigersinn (Normale nach oben)
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
// Gras um die Haufen: unter dem Hügel und dem dichten Saum keins, nach außen bis SAUM_AUSSEN r wieder voll (Ellipse wie saumGeometrie, Raster 8 m für die Suche)
export function saumGras(haufen) {
  const R = 8, netz = new Map(), schl = (i, j) => i * 100003 + j;
  for (const p of haufen) { const w = p.r * SAUM_AUSSEN * 1.2; for (let i = Math.floor((p.x - w) / R); i <= Math.floor((p.x + w) / R); i++) for (let j = Math.floor((p.z - w) / R); j <= Math.floor((p.z + w) / R); j++) { const k = schl(i, j); if (!netz.has(k)) netz.set(k, []); netz.get(k).push(p); } }
  return (x, z) => {
    const l = netz.get(schl(Math.floor(x / R), Math.floor(z / R))); if (!l) return 1; let f = 1;
    for (const p of l) { const dx = x - p.x, dz = z - p.z, c = Math.cos(p.w), s = Math.sin(p.w), lx = dx * c - dz * s, lz = dx * s + dz * c, e = Math.hypot(lx / p.r, lz / (p.r * 0.8)); if (e < SAUM_AUSSEN) f = Math.min(f, Math.max(0, Math.min(1, (e - 0.9) / (SAUM_AUSSEN - 0.9)))); }
    return f;
  };
}
// 0.96.1 Schutthaufen: glatter, unregelmäßiger Hügel (Radius 1, Höhe 1) aus Betonbrocken und Putz, mit grauer Fleckung und einzelnen Ziegelstellen als Eckpunktfarbe
// 12.12. Tablet (Gregor, Bildvergleich Nr. 3): im Sparmodus grobe Haufen (80 statt 320 Dreiecke)
const HAUFEN_FEIN = SPAREN ? 1 : 3;
export function haufenGeometrie(fein = 3) {   // 0.99.152 auch für client/hallenschaden.mjs; fein: Unterteilung der Kugel (3 = 320 Dreiecke, 2 = 180, 1 = 80)
  // 16.12. Oberfläche aus dem Schuttbild (schuttMaterial, uv von oben), dazu bei fein > 1 herausragende Brocken; die Eckfarbe hellt nur noch auf, dunkelt den Fuß ab und tönt Ziegelstellen
  const kugel = mergeVertices(new THREE.IcosahedronGeometry(1, fein).deleteAttribute('uv').deleteAttribute('normal')), p = kugel.attributes.position;
  const rau = (x, y, z) => Math.sin(x * 5.3 + z * 3.1) * Math.cos(y * 4.7 - x * 2.9) + 0.5 * Math.sin(x * 13.1 + y * 9.7 + z * 11.3);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 0.84 + 0.14 * rau(x, y, z) + 0.04 * Math.sin(x * 31 + z * 27 + y * 23);   // grobe Hügel plus feine Brocken
    const flanke = Math.max(0, y); y = flanke * (0.35 + 0.65 * flanke) * (0.8 + 0.2 * Math.abs(rau(z, x, y))) + (flanke > 0 ? 0.05 * fest(i, 3) : 0); p.setXYZ(i, x * n, y, z * n);   // Fuß läuft flach aus statt wie eine halbe Kugel
  }
  kugel.computeVertexNormals(); const teile = [kugel];
  if (fein > 1) for (let k = 0; k < 22; k++) { const w = fest(k, 1) * 6.283, d = Math.sqrt(fest(k, 2)) * 0.95, r = 0.08 + 0.15 * fest(k, 4) ** 2, g = klumpen(r, k + 30, 0, 1.5).deleteAttribute('uv'); g.computeVertexNormals(); g.rotateY(w * 3); g.translate(Math.cos(w) * d, Math.max(0.02, (1 - d * d) * 0.72 - r * 0.2), Math.sin(w) * d); teile.push(mergeVertices(g)); }
  const g = teile.length > 1 ? mergeGeometries(teile) : kugel, q = g.attributes.position, col = new Float32Array(q.count * 3), uv = new Float32Array(q.count * 2);
  for (let i = 0; i < q.count; i++) {
    const x = q.getX(i), y = q.getY(i), z = q.getZ(i), ziegel = rau(x * 2.1, y * 2.1, z * 2.1) > 0.8, t = (0.55 + 0.45 * Math.min(1, y * 4)) * (1.25 + 0.2 * rau(x * 3.7, y * 3.7, z * 3.7));
    col.set(ziegel ? [1.06 * t, 0.9 * t, 0.83 * t] : [t, t, 0.98 * t], i * 3); const l = Math.hypot(x, z) || 1, f = 0.36 * (1 + 0.35 * (1 - y)); uv.set([x * f + x / l * (1 - y) * 0.12, -z * f - z / l * (1 - y) * 0.12], i * 2);   // an der steilen Flanke enger, damit sich das Bild nicht streckt
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
// Brocken: unregelmäßiger Stein (Beton/Ziegel) aus dem Oberflächenblatt (teileMaterial)
export const brockenGeometrie = () => schuttTeil('brocken', [1.1, 0.5, 0.85]);
// zugedeckter Körper: Decke über Kopf, Rumpf und Beinen (Länge ~1,8 m), weich fallende Ränder. 0.75.0: zerknautscht (Falten in mehreren Richtungen, feine
// Knitter, ein umgeschlagener Zipfel), der Saum nicht gerade; v = Fassung 0–2
function deckenGeometrie(v = 0) {
  const g = new THREE.PlaneGeometry(1.15, 2.05, 28, 48).rotateX(-Math.PI / 2), p = g.attributes.position;
  const glocke = (x, z, cx, cz, rx, rz, h) => h * Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2);
  const zz = k => { const t = Math.sin(v * 12.9898 + k * 78.233) * 43758.5453; return t - Math.floor(t); };
  const falten = Array.from({ length: 7 }, (_, k) => ({ w: zz(k) * Math.PI, f: 5 + 9 * zz(k + 10), ph: zz(k + 20) * 6.28, a: 0.007 + 0.016 * zz(k + 30) }));
  const ecke = { x: zz(40) < 0.5 ? -0.5 : 0.5, z: zz(41) < 0.5 ? -0.95 : 0.95 };
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i); const z = p.getZ(i);   // z: -1,0 Kopf … +1,0 Füße
    const koerper = Math.max(glocke(x, z, 0, -0.74, 0.12, 0.13, 0.22),                                  // Kopf
      glocke(x, z, 0, -0.25, 0.24, 0.38, 0.27),                                                       // Oberkörper
      glocke(x, z, -0.08, 0.45, 0.11, 0.42, 0.17), glocke(x, z, 0.08, 0.45, 0.11, 0.42, 0.17),                                                        // Beine
      glocke(x, z, -0.09, 0.88, 0.06, 0.07, 0.13), glocke(x, z, 0.09, 0.88, 0.06, 0.07, 0.13));   // Fußspitzen
    let falte = 0; for (const q of falten) falte += q.a * Math.sin((x * Math.cos(q.w) + z * Math.sin(q.w)) * q.f + q.ph);
    const knitter = 0.004 * Math.sin(x * 41 + z * 23 + v) * Math.sin(x * 17 - z * 37);
    const rand = Math.min(1, (0.575 - Math.abs(x)) / 0.2, (1.025 - Math.abs(z)) / 0.2);   // zum Saum hin liegen die Falten flacher auf
    const zipfel = glocke(x, z, ecke.x, ecke.z, 0.16, 0.14, 0.035);
    x *= 1 - 0.05 * (0.5 + 0.5 * Math.sin(z * 6.5 + v * 2.1)) * (Math.abs(x) > 0.5 ? 1 : 0);   // Saum nicht gerade
    p.setX(i, x); p.setY(i, Math.max(0.012, koerper + 0.022 + (falte + knitter) * (0.45 + 0.55 * Math.max(0, rand)) + zipfel));
  }
  g.computeVertexNormals(); return g;
}
// 0.75.0 Stoff der Decke (Graustufen, die Instanzfarbe färbt) mit Schmutz und durchgesickertem, getrocknetem Blut; v = Fassung (Lage der Flecken)
function deckenBild(v = 0) {
  const B = 128, H = 256, c = document.createElement('canvas'); c.width = B; c.height = H; const g = c.getContext('2d');
  const zz = k => { const t = Math.sin(v * 91.345 + k * 47.853) * 24634.6345; return t - Math.floor(t); };
  const bild = g.createImageData(B, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < B; x++) {   // Gewebe: feines Rauschen und Fadenlauf
    const n = 218 + 22 * (zz(x * 7.1 + y * 13.7) - 0.5) + ((x + y) % 4 === 0 ? -6 : 0) + (y % 3 === 0 ? -4 : 0), o = (y * B + x) * 4;
    bild.data[o] = bild.data[o + 1] = bild.data[o + 2] = n; bild.data[o + 3] = 255;
  }
  g.putImageData(bild, 0, 0);
  const fleck = (cx, cy, r, farbe, n) => { for (let k = 0; k < n; k++) { const a = zz(cx + k * 3.3) * 6.28, d = r * 0.6 * zz(cy + k * 5.1), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * 1.3, rr = r * (0.35 + 0.5 * zz(k + cx)); const q = g.createRadialGradient(x, y, 0, x, y, rr); q.addColorStop(0, farbe(0.75)); q.addColorStop(0.7, farbe(0.55)); q.addColorStop(1, farbe(0)); g.fillStyle = q; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } };
  const dreck = a => `rgba(70,58,42,${a * 0.35})`, blut = a => `rgba(105,14,10,${a})`, alt = a => `rgba(58,8,6,${a})`;
  for (let k = 0; k < 6; k++) fleck(zz(k + 50) * B, (k % 2 ? 0.85 : 0.1) * H + zz(k + 60) * 30, 22, dreck, 4);   // Straßenschmutz an den Enden
  const brust = [0.36, 0.3, 0.42][v] * H, seite = (zz(70) - 0.5) * 30;
  fleck(B / 2 + seite, brust, 26 + 10 * zz(71), blut, 14); fleck(B / 2 + seite + 4, brust + 6, 12, alt, 6);   // Brust: durchgesickert, innen dunkler
  if (v !== 1) { fleck(B / 2 + (zz(72) - 0.5) * 16, 0.12 * H, 14, blut, 8); fleck(B / 2, 0.12 * H, 6, alt, 3); }   // am Kopf
  if (v === 2) { fleck(B * 0.3, 0.62 * H, 12, blut, 6); for (let k = 0; k < 9; k++) fleck(B * (0.08 + 0.1 * zz(k + 80)), brust + 40 * (zz(k + 90) - 0.5), 3, alt, 1); }   // Bein, Tropfen am Rand
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// 0.99.150 Bretterverschlag in Einheitsmaßen (x −0,5 … 0,5, y 0 … 1, z 0 … 0,04), Maße kommen aus der Instanzskala (z bleibt 1 = 4 cm dick).
// Textur: client/grafik/bretter_atlas.jpg (links Sperrholz, rechts Bretter, Poly Haven CC0). art 0: 5 waagrechte Bretter, leicht schief, jedes mit eigenem Streifen der Brettertextur
// (Maserung längs); 1: 4 Bretter + Diagonallatte; 2: eine Sperrholzplatte; 3: zwei Platten nebeneinander mit Fuge. Platten: dunkle Kanten, Schraubenköpfe, Wasserflecken (dunkler nach unten).
// 13.12. Zeitungen von innen an der Scheibe: vier Collagen (je 256 × 320) aus vergilbten Blättern einer erfundenen Lokalzeitung, mit Klebestreifen und Lücken
function zeitungBild() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 320; const g = c.getContext('2d');
  let a = 4711; const r = () => (a = (a * 16807) % 2147483647) / 2147483647;
  const TITEL = ['Isar-Loisach-Bote', 'Geretsrieder Rundschau', 'Isar-Loisach-Bote', 'Wochenblatt'], ZEILE = ['STADT WIRD GERÄUMT', 'Ausgangssperre verlängert', 'Wo ist die Bundeswehr?', 'Wasser knapp', 'Kämpfe an der B11', 'Schulen bleiben zu'];
  for (let v = 0; v < 4; v++) {
    g.save(); g.translate(v * 256, 0); g.beginPath(); g.rect(0, 0, 256, 320); g.clip();
    g.fillStyle = '#1c232b'; g.fillRect(0, 0, 256, 320);   // dunkle Scheibe in den Lücken
    const n = 3 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) {
      const w = 150 + r() * 110, h = 190 + r() * 120, x = (i % 2) * 110 - 10 + r() * 30, y = (i < 2 ? -10 : 130) + r() * 40, w0 = (r() - 0.5) * 0.12;
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(w0); g.translate(-w / 2, -h / 2);
      const t = 200 + r() * 30; g.fillStyle = `rgb(${t}, ${t - 6}, ${t - 30})`; g.fillRect(0, 0, w, h);
      g.fillStyle = '#222'; g.font = '700 17px Georgia, serif'; g.textBaseline = 'top'; g.fillText(ws(TITEL[(v + i) % 4]), 8, 6); g.fillRect(6, 27, w - 12, 2);
      g.font = '800 15px Arial, sans-serif'; g.fillText(ws(ZEILE[Math.floor(r() * ZEILE.length)]), 8, 34);
      const bild = r() < 0.6; if (bild) { g.fillStyle = `rgb(${110 + r() * 40}, ${110 + r() * 40}, ${105 + r() * 30})`; g.fillRect(8, 56, w * 0.5, h * 0.25); }   // Foto
      g.fillStyle = 'rgba(40,40,40,0.55)';
      for (let col = 0; col < 3; col++) for (let ln = 0; ln < 40; ln++) { const yy = 58 + ln * 6, xx = 8 + col * (w - 16) / 3; if (yy > h - 6) break; if (bild && xx < 8 + w * 0.5 && yy < 60 + h * 0.25) continue; g.fillRect(xx, yy, (w - 16) / 3 - 6 - r() * 8, 2); }
      g.fillStyle = 'rgba(225,210,160,0.75)'; g.fillRect(-6, -4, 30, 12); g.fillRect(w - 24, -4, 30, 12);   // Klebestreifen
      g.restore();
    }
    g.restore();
  }
  return c;
}
// 16.12. Die Vorderseiten laufen im Uhrzeigersinn (bei gespiegelten Instanzen umgekehrt): three drehte bei DoubleSide die Normale um, die meisten Bretter waren nur von hinten beleuchtet,
// also fast schwarz. Hier gilt immer die Normale aus der Geometrie.
export function brettMaterial(map) {
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;'); };
  m.customProgramCacheKey0 = () => 'brett'; return schnittAnwenden(m, true, 0.25);   // 17.12. schluckt ein Wandloch das Fenster, fallen auch seine Bretter weg (sie hingen frei im Loch); drinnen fällt alles über dem Geschoss weg wie die Wand
}
function brettGeometrie(art) {
  const pos = [], nor = [], col = [], uvs = [], idx = [], z0 = 0, z1 = 0.04;
  const zuf = (() => { let a = 12345 + art * 777; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  const MITTE = () => [0.75, 0.5];
  // pts: vier oder mehr Ecken (x, y, im Uhrzeigersinn wie bisher, sternförmig um die erste); farbe: [r, g, b] oder Funktion (x, y) → [r, g, b]; uvf: (x, y) → [u, v] im Atlas; vor: Höhe über z1
  const kasten = (pts, farbe, vor = 0, uvf = MITTE) => {
    const v0 = pos.length / 3, F = typeof farbe === 'function' ? farbe : () => farbe;
    for (const [x, y] of pts) { pos.push(x, y, z1 + vor); nor.push(0, 0, 1); col.push(...F(x, y)); uvs.push(...uvf(x, y)); }
    for (let i = 1; i < pts.length - 1; i++) idx.push(v0, v0 + i, v0 + i + 1);
    for (let i = 0; i < pts.length; i++) {   // Kanten
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, k = pos.length / 3, d = F(ax, ay).map(c => c * 0.6);
      for (const [x, y, z] of [[ax, ay, z0], [bx, by, z0], [bx, by, z1 + vor], [ax, ay, z1 + vor]]) { pos.push(x, y, z); nor.push(dy / l, -dx / l, 0); col.push(...d); uvs.push(...MITTE()); }
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3, k, k + 2, k + 1, k, k + 3, k + 2);
    }
  };
  const getoent = (g, b) => [g * 1.1 * b, g * b, g * 0.9 * b];
  const schraube = (x, y) => kasten([[x - 0.012, y - 0.009], [x - 0.012, y + 0.009], [x + 0.012, y + 0.009], [x + 0.012, y - 0.009]], [0.55, 0.55, 0.58], 0.007);
  // eine Sperrholzplatte x0..x1: vier Streifen übereinander (Farbe nach unten dunkler = Wasserflecken), Textur-Ausschnitt je Platte verschieden, Kanten/Schrauben
  const platte = (x0, x1, y0, y1, t0) => {
    const fleck = zuf() < 0.6 ? 0.2 + 0.5 * zuf() : -1, fx = x0 + (x1 - x0) * zuf();   // Wasserlauf: dunkler Streifen von oben
    const farbe = (x, y) => { const h = (y - y0) / (y1 - y0), g = 0.78 - 0.2 * (1 - h) ** 2 - (fleck > 0 ? fleck * 0.45 * Math.max(0, 1 - Math.abs(x - fx) / 0.12) * h : 0); return [g, g * 0.94, g * 0.86]; };
    const uvf = (x, y) => [(t0 + 0.46 * (x - x0) / (x1 - x0)) * 0.5, 0.02 + 0.96 * (y - y0) / (y1 - y0)];
    const n = 4; for (let k = 0; k < n; k++) { const a = y0 + (y1 - y0) * k / n, b = y0 + (y1 - y0) * (k + 1) / n; kasten([[x0, a], [x0, b], [x1, b], [x1, a]], farbe, 0, uvf); }
    for (const [ax, ay, bx, by] of [[x0, y0, x1, y0 + 0.012], [x0, y1 - 0.012, x1, y1], [x0, y0, x0 + 0.01, y1], [x1 - 0.01, y0, x1, y1]]) kasten([[ax, ay], [ax, by], [bx, by], [bx, ay]], [0.2, 0.15, 0.1], 0.002, MITTE);   // dunkle Plattenkanten
    const m = 0.045; for (const [x, y] of [[x0 + m, y0 + m * 1.5], [x1 - m, y0 + m * 1.5], [x0 + m, y1 - m * 1.5], [x1 - m, y1 - m * 1.5], [(x0 + x1) / 2, y0 + m * 1.5], [(x0 + x1) / 2, y1 - m * 1.5], [x0 + m, (y0 + y1) / 2], [x1 - m, (y0 + y1) / 2]]) schraube(x, y);
  };
  if (art >= 2) {
    kasten([[-0.5, 0], [-0.5, 1], [0.5, 1], [0.5, 0]], [0.03, 0.025, 0.02], -0.02);   // dunkle Fläche hinter den Fugen
    if (art === 2) platte(-0.5, 0.5, 0, 1, 0.02); else { platte(-0.5, -0.004, 0, 1, 0.02); platte(0.004, 0.5, 0.01, 0.99, 0.5); }
  } else {
    kasten([[-0.5, 0], [-0.5, 1], [0.5, 1], [0.5, 0]], [0.03, 0.025, 0.02], -0.02);   // dunkle Fläche hinter den Fugen
    const n = art === 0 ? 5 : 4, h = 1 / n;
    for (let i = 0; i < n; i++) {
      const xa = -0.5 - 0.02 - 0.05 * zuf(), xb = 0.5 + 0.02 + 0.05 * zuf(), ya = i * h + 0.012, yb = (i + 1) * h - 0.012, tilt = (zuf() - 0.5) * 0.07, dy = (xb - xa) * tilt, g = 0.7 + 0.35 * zuf(), tb = 0.02 + 0.8 * zuf();
      const uvf = (x, y) => [0.5 + (tb + 0.1 * (y - ya) / (yb - ya)) * 0.5, 0.03 + 0.94 * (x - xa) / (xb - xa)];   // Maserung längs des Bretts
      const f = zuf() < 0.3 ? getoent(g, 1.25) : getoent(g, 1);
      // 16.12. Gregor: „Verschlagbretter verbessern“ – Enden schräg gesägt oder abgesplittert, jedes Brett etwas anders weit vor der Wand, zwei Nägel je Ende statt einer Schraube
      const bh = yb - ya, vor = 0.012 * zuf(), ende = (x, dir) => { const w = zuf(), q = j => x - dir * j; return w < 0.7 ? [[q(0.035 * zuf()), 0], [q(0.035 * zuf()), 1]] : [[q(0.01), 0], [q(0.02 + 0.03 * zuf()), 0.3], [q(0.005), 0.42], [q(0.03 + 0.05 * zuf()), 0.55 + 0.2 * zuf()], [q(0.04 + 0.05 * zuf()), 1]]; };
      const li = ende(xa, -1).map(([x, t]) => [x, ya + bh * t]), re = ende(xb, 1).map(([x, t]) => [x, ya + bh * t + dy]).reverse(), mi = [(xa + xb) / 2, ya + dy / 2];
      kasten([mi, ...li, [(xa + xb) / 2, yb + dy / 2], ...re], f, vor, uvf);
      for (const sx of [-0.4, 0.4]) for (const t of [0.28, 0.72]) kasten([[sx - 0.007, ya + bh * t - 0.007 + (sx - xa) / (xb - xa) * dy], [sx - 0.007, ya + bh * t + 0.007 + (sx - xa) / (xb - xa) * dy], [sx + 0.007, ya + bh * t + 0.007 + (sx - xa) / (xb - xa) * dy], [sx + 0.007, ya + bh * t - 0.007 + (sx - xa) / (xb - xa) * dy]], [0.16, 0.13, 0.12], vor + 0.004);
    }
    if (art === 1) kasten([[-0.46, 0.04], [-0.38, 0.04], [0.46, 0.96], [0.38, 0.96]], getoent(0.8, 1), 0.02, (x, y) => [0.5 + 0.2 * 0.5 + 0.1 * (x + 0.5) * 0.5, y]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}
