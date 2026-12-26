// 0.69.0 Gefecht: Einschläge sichtbar und hörbar machen (Server: server/einschlag.mjs, Nachricht 'bum'). Feuerball, Staubwolke, fliegende Trümmer und
// Hausrat (client/truemmerpool.mjs), Krater mit Rußfleck, Rauchsäule mit Flammen, Kamerawackeln; der Knall kommt aus der Ferne verzögert an.
import * as THREE from 'three';
import { ScheibenBruch } from './scheibenbruch.mjs';
import { TruemmerPool, ARTEN } from './truemmerpool.mjs';
import { ART } from './rauchpool.mjs';
import { DRECK_FARBEN } from './effekte.mjs';
import { trummerFormen, trummerBlatt, staubig, zz } from './truemmerformen.mjs';
import { ULTRA } from './ultra.mjs';
import { wind as WIND } from './wind.mjs';
import { SPAREN } from './sparen.mjs';
import { TRAUMA } from './knalltrauma.mjs';
import { regenPlan } from './truemmerregen.mjs';
import { frischerTrichter, frischerTrichterWeg, frischeTrichterWeg } from './erdwerke.mjs';
import { trichterMass, EW } from '../gemeinsam/erdwerke.mjs';
import { amSchiff } from '../gemeinsam/hafen.mjs';
// Bodenhöhe mit Erdwerken (Trichter, Gräben), aber ohne Hausböden – Dächer und Wände regelt der Pool selbst
export const bodenMitErdwerk = (g, x, z) => { const t = g.terrainAn(x, z), ew = g.erdwerke; return ew?.da?.(x, z) ? ew.hoehe(x, z, t) : t; };   // 20.12. echte Trichter

const KRATER_R = [1.1, 2.1, 4], BEBEN = [[0.3, 25], [0.7, 60], [1.4, 150]], WEITE = [500, 1000, 2000];   // 0.84.0 Einschläge weit hörbar
// Gregor 12.12.: „Bei den Übungsplätzen keine Granateinschläge oder Trümmer liegen bleiben, damit beim Üben nichts stört“ – am Schießstand (uebung) verschwinden
// Krater und alle Trümmer (auch Hausrat) nach UEBUNG_S
export const UEBUNG_S = 30;
const KRATER_SICHT = SPAREN ? 120 : 300, KRATER_WEIT = SPAREN ? 90 : 170;   // 0.96.0 Krater bleiben bis zum Neustart (älteste werden zuerst ersetzt); weiter als KRATER_WEIT m werden sie nicht gezeichnet

// kleine Zufallsfolge aus der Saat des Servers: alle Spieler sehen dieselben Trümmer
const folge = s => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const STOFF = [0x3b4a6b, 0x7a2e2a, 0x5b5f3a, 0xd8d2c4, 0x2b2b2e, 0x8a6f4d, 0x4d6e7a, 0xa8a39a], KABEL = [0x1b1b1b, 0x2f2f33, 0x6b6b6b, 0xd8d8d0, 0x8b5a2b];
const GROSS = new Set(['stuhl', 'topf', 'koffer', 'matratze', 'tuer', 'mauer', 'platte', 'brocken', 'blech']);   // werfen auf „Ultra“ Schatten
// Stücke einer Art ungleich lang und breit (halbe Ziegel, kurze Bretter): Streuung in Länge und Tiefe, fest je Stück (q.ton)
const STRECKEN = { ziegel: [0.45, 0.7], brocken: [0.6, 0.6], erde: [0.6, 0.6], stein: [0.6, 0.7], brett: [0.8, 0.5], splitter: [0.9, 0.5], mauer: [0.6, 0.4], platte: [0.6, 0.5], blech: [0.5, 0.4], fetzen: [0.6, 0.6] };
const BUNT = [0x8c2f2a, 0x2f5d8c, 0x3f6e44, 0xb08a2e, 0x5d3f6e, 0x9a9a92];

// 20.12. Gregor (Geretsried wie Königsdorf): Trichter mit frischem Auswurf – helle Erdstrahlen nach außen, rußiger Brandring am Rand, dunkle feuchte Mulde,
// überall Erdklumpen als Körnung; ausgefranster Rand (0.96.0). Für die Trichter des Kriegsgebiets (client/kriegsschaden.mjs) und frische Einschläge.
// 20.12. Gregor („die Flecken der verbrannten Erde sehen falsch aus“): vorher 1400 gemalte Punkte/Ellipsen. Jetzt echte Bodentexturen aus dem Schlamm-Atlas
// (welt/texturen/schlamm_c_k.webp, Poly Haven CC0: d verbrannter Boden, c aufgewühlte Erde) – Mitte verkohlt, Auswurf in Zungen, Rand in großen, weichen Flecken
// ausgefranst. Bis das Atlasbild geladen ist, gilt dieselbe Form in Grundfarben. Ein Bild für alle (Einschläge, Kriegsschäden, Wrackboden)
let kraterTex = null;
export function kraterBild() {
  if (kraterTex) return kraterTex;
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d');
  const hash = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const wert = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h);
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
  const fbm = (x, y) => wert(x, y) * 0.5 + wert(x * 2.03 + 5.2, y * 2.03 + 1.3) * 0.28 + wert(x * 4.1 + 9.7, y * 4.1 + 3.1) * 0.14 + wert(x * 8.3 + 2.9, y * 8.3 + 7.7) * 0.08;
  const glatt = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // Form je Bildpunkt: Anteil Brand (b), Auswurf (e), Deckkraft (a)
  const form = new Float32Array(N * N * 3);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N * 2 - 1, v = y / N * 2 - 1, d = Math.hypot(u, v), w = Math.atan2(v, u), n = fbm(u * 2.6 + 3, v * 2.6 + 7), m = fbm(u * 7 + 11, v * 7 + 2);
    const zunge = glatt(0.48, 0.7, fbm(Math.cos(w) * 2.2 + 20, Math.sin(w) * 2.2 + 20) * 0.75 + wert(w * 3.2 + 40, 0.5) * 0.35);
    const b = 1 - glatt(0.18, 0.5, d + (n - 0.5) * 0.4);
    const e = (1 - glatt(0.42, 0.62 + 0.3 * zunge, d + (n - 0.5) * 0.25)) * (0.75 + 0.25 * m);
    const a = Math.max(b, e * 0.9) * glatt(0.22, 0.42, m + (1 - d) * 0.45) * (1 - glatt(0.82, 0.97, d + (n - 0.5) * 0.12));
    const o = (y * N + x) * 3; form[o] = b; form[o + 1] = e; form[o + 2] = a;
  }
  const malen = bild => {
    const id = g.createImageData(N, N), D = id.data, W = bild?.width ?? 0, Q = W / 2;
    const probe = (qx, qy, u, v) => { const px = Math.floor(qx + (0.006 + (u - Math.floor(u)) * 0.488) * W), py = Math.floor(qy + (0.006 + (v - Math.floor(v)) * 0.488) * W), k = (py * W + px) * 4; return [bild.data[k], bild.data[k + 1], bild.data[k + 2]]; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const o = (y * N + x) * 3, b = form[o], e = form[o + 1], a = form[o + 2], k = (y * N + x) * 4, u = x / N * 1.7, v = y / N * 1.7;
      let br = [30, 24, 19], er = [104, 86, 66];
      if (bild) { br = probe(Q, Q, u, v); er = probe(0, Q, u + 0.37, v + 0.61); }
      const mitte = 0.45 + 0.55 * (1 - glatt(0.0, 0.25, Math.hypot(x / N * 2 - 1, y / N * 2 - 1)));   // Mitte noch dunkler (Ruß)
      const t = b / Math.max(1e-3, b + e * 0.8);
      for (let i = 0; i < 3; i++) D[k + i] = Math.round(er[i] * 1.08 * (1 - t) + br[i] * 0.62 * (1 - 0.4 * b * mitte) * t);
      D[k + 3] = Math.round(255 * Math.min(1, a));
    }
    g.putImageData(id, 0, 0);
    g.clearRect(0, 0, N, 3); g.clearRect(0, N - 3, N, 3); g.clearRect(0, 0, 3, N); g.clearRect(N - 3, 0, 3, N);   // 17.12. Rand ganz durchsichtig: Gelaende.auflage reicht über das Bild hinaus
  };
  malen(null);
  const t = kraterTex = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const img = new Image(); img.onload = () => { const z = document.createElement('canvas'); z.width = img.width; z.height = img.height; const zg = z.getContext('2d'); zg.drawImage(img, 0, 0);
    malen(zg.getImageData(0, 0, img.width, img.height)); t.needsUpdate = true; };
  img.src = 'welt/texturen/schlamm_c_k.webp';
  return t;
}

const HANGQ = new THREE.Quaternion(), HANGN = new THREE.Vector3(), OBEN = new THREE.Vector3(0, 1, 0);   // 26.12. liegende Stücke nach dem Hang gekippt (truemmerpool.mjs auflegen)
export class Truemmer {
  constructor({ scene, gelaende, innen = null, effekte, fahrK, ton, kamera }) {
    Object.assign(this, { scene, gelaende, innen, effekte, fahrK, ton, kamera });
    this.pool = new TruemmerPool({ sparen: SPAREN, boden: (x, z) => bodenMitErdwerk(gelaende, x, z),   // 20.12. Gregor („Trümmer schweben über neuen Kratern“): Boden mit Trichtern und Gräben, nicht die alte Wiese
      wand: innen ? (x, z) => innen.hausAn(x, z) >= 0 : null });
    this.netze = {}; this.m = new THREE.Object3D(); this.farbe = new THREE.Color();
    const formen = trummerFormen(!SPAREN), blatt = trummerBlatt(!SPAREN), glas = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.5, roughness: 0.08, metalness: 0.2, side: THREE.DoubleSide }),   // 16.12. ein Oberflächenblatt für alle (client/truemmerformen.mjs)
      fest = staubig(new THREE.MeshLambertMaterial({ ...blatt, vertexColors: true })), duenn = staubig(new THREE.MeshLambertMaterial({ ...blatt, vertexColors: true, side: THREE.DoubleSide })), metall = staubig(new THREE.MeshStandardMaterial({ ...blatt, vertexColors: true, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }), 0.3);
    for (const [name, a] of Object.entries(this.pool.arten)) {
      const mat = name === 'scherbe' ? glas : name === 'blech' || name === 'topf' ? metall : name === 'papier' || name === 'fetzen' || name === 'kleidung' ? duenn : fest;
      const n = new THREE.InstancedMesh(formen[name](), mat, a.p.length); n.receiveShadow = !SPAREN; n.castShadow = ULTRA && GROSS.has(name);
      n.frustumCulled = false; n.count = a.p.length; n.visible = false; this.m.scale.setScalar(0); this.m.updateMatrix();
      for (let i = 0; i < a.p.length; i++) { n.setMatrixAt(i, this.m.matrix); n.setColorAt(i, this.farbe.setScalar(1)); }
      scene.add(n); this.netze[name] = n;
    }
    effekte.auswurf.hoehe = (x, z) => ((innen?.hausAn(x, z) ?? -1) >= 0 ? null : bodenMitErdwerk(gelaende, x, z));   // 23.12. jedes Stück landet auf seinem Boden, auch im Trichter
    this.kraterMat = null; this.krater = []; this.nr = 0; this.spaeter = []; this.beben = 0; this.uhr = 0; this.zaehler = 0;
  }
  vomServer(m) {
    if (m.leer) return this.leeren();
    for (const [x, z] of m.weg ?? []) { const k = frischerTrichterWeg(x, z); if (k) this.nachTrichter(k.x, k.z, k.r); }   // 20.12. ältester frischer Trichter fällt aus der Liste des Servers
    if (m.m) this.mulden?.neu(m.m);   // 26.12. Handgranaten (client/mulden.mjs)
    for (const [x, y, z, s, saat, haus, trichter] of m.l ?? []) this.einschlag([x / 100, y / 100, z / 100], s, saat, !!haus, !m.neu, { trichter });
  }
  einschlag(p, s, saat, haus, alt = false, o = {}) {   // o.granate: Handgranate (kleiner Blitz, wenige Funken)
    const r = folge(saat), pool = this.pool, g = this.gelaende, boden = g.terrainAn(p[0], p[2]);
    pool.zufall = r;
    if (o.granate) return void this.handgranate(p, boden, r, alt);
    if (!haus && g.schiff && p[1] > g.meer + 0.6 && amSchiff(g.schiff, p[0], p[2], 1)) return void this.aufDeck(p, s, alt);   // 24.12. auf dem Schiff: Stahl statt Erde
    const unter = haus ? null : this.effekte.untergrund?.(p[0], p[2]);   // vor dem Trichter: was dort lag, fliegt
    if (o.trichter && frischerTrichter(p[0], p[2], s, o.trichter)) this.nachTrichter(p[0], p[2], trichterMass(s, o.trichter).r);   // 20.12. echter Trichter (Höhe sofort, Netz im nächsten Takt) – vor dem Brandfleck, der legt sich in die Schüssel (Gelaende.auflage)
    if ((this.innen?.hausAn(p[0], p[2]) ?? -1) < 0) this.kraterNeu(p[0], p[2], KRATER_R[s - 1] * (haus ? 0.8 : 1), r);
    if ((this.innen?.hausAn(p[0], p[2]) ?? -1) < 0) pool.rand(p[0], p[2], KRATER_R[s - 1] * (haus ? 0.8 : 1));
    ScheibenBruch.aktiv?.druck(p, s, alt);   // 0.83.0 Druckwelle: Scheiben im Umkreis platzen
    if (alt) { if (s >= 2 && haus) this.hausBrand?.(p[0], p[2]); pool.liegen(s, haus, p[0], p[2]); return; }
    this.zaehler++;
    // Trümmer fliegen vom Haus weg
    let nach = null;
    if (haus && this.innen) { let a = 0, b = 0; for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4; if (this.innen.hausAn(p[0] + Math.sin(w) * 2, p[2] + Math.cos(w) * 2) < 0) { a += Math.sin(w); b += Math.cos(w); } } const l = Math.hypot(a, b); if (l > 0.5) nach = [a / l, b / l]; }
    pool.werfen(s, haus, p[0], Math.max(p[1], boden + 0.3), p[2], nach);
    this.wolken(p, s, boden, r, o.granate);
    this.fahrK.blitzen([p[0], p[1] + 0.4, p[2]], o.granate ? 1.5 : [2, 4, 7][s - 1], o.granate ? 140 : [220, 420, 900][s - 1]);
    this.feuer?.()?.einschlag?.(p, s, boden, haus);   // 26.12. client/gefechtsbild.mjs (nur Ultra)
    if (!haus) this.effekte.erdfontaene(p, boden, s, unter);   // 0.97.0 Gregor: dunkle, hohe, schmale Erdfontäne, dazu weit gestreuter Regen; Höhe ≈ 10 / 20 / 35 m; 23.12. mit Form und je Untergrund
    this.effekte.funken.ausstossen(p[0], p[1] + 0.4, p[2], o.granate ? 8 : 25 * s, o.granate ? { streu: 5, auf: 3, leben: 0.2 } : { streu: 4 + 2 * s, auf: 4 + 2 * s, leben: 0.9 });
    if (s === 3) for (let i = 0; i < 3; i++) this.spaeter.push({ t: 0.12 + i * 0.14, fn: () => { const q = [p[0] + (r() - 0.5) * 5, p[1] + 0.5 + r() * 2, p[2] + (r() - 0.5) * 5]; this.fahrK.rauch.pool.explosion(q); this.fahrK.blitzen(q, 4, 600); } });
    const c = this.kamera.position, d = Math.hypot(p[0] - c.x, p[2] - c.z), [stark, weit] = BEBEN[s - 1];
    this.spaeter.push({ t: d > 30 ? d / 343 : 0, fn: () => {
      this.beben = Math.max(this.beben, stark * Math.max(0, 1 - d / weit));
      const ton = this.ton(), opt = { knall: true, weite: WEITE[s - 1], trauma: s === 1 ? TRAUMA.klein : TRAUMA.radius };   // 0.99.91 Knalltrauma-Radius je Stufe
      ton?.spiele('einschlag', p, [2, 2.6, 3][s - 1], [0.95, 0.72, 0.5][s - 1], opt);   // 0.83.0 lauter, ohne Unfallgeräusch; dafür tiefes Grollen
      if (s >= 2 || haus) ton?.spiele('einschlag', p, 1.2 + 0.4 * s, [0.6, 0.45, 0.35][s - 1], { ...opt, quelle: `t${Math.round(p[0])},${Math.round(p[2])}` });
    } });
    this.regenHoeren(p, s, d);
        // 0.97.0 Gregor: Krater rauchen nicht lange (Staubwolke verzieht sich); eine hohe Rauchsäule gibt es nur, wenn etwas brennt (Haus, Fahrzeug)
    if (s >= 2 && haus) this.hausBrand?.(p[0] - (nach?.[0] ?? 0) * 1.5, p[2] - (nach?.[1] ?? 0) * 1.5);   // knapp im Haus (gegen die Wurfrichtung)
  }
  // 24.12. Einschlag an Deck (Frachter in Kertsch): Feuerball, Funken, Blech und schwarzer Qualm, keine Erdfontäne und kein Trichter im Meeresgrund
  aufDeck(p, s, alt) {
    if (alt) return; this.zaehler++; const E = this.effekte, q = [p[0], p[1] + 0.3, p[2]], S = DRECK_FARBEN.stahl, P = this.fahrK.rauch.pool;
    P.explosion(p, true); this.feuer?.()?.explosion?.([p[0], p[1], p[2]], 0.75 + 0.35 * s); this.fahrK.blitzen([p[0], p[1] + 0.6, p[2]], [2, 4, 7][s - 1], [220, 420, 900][s - 1]);
    E.funken.ausstossen(p[0], p[1] + 0.6, p[2], 45 * s, { streu: 6 + 2 * s, auf: 6 + 3 * s, leben: 1.3 });
    E.auswurf.wurf(q, 14 * s, 'stein', { boden: this.gelaende.meer - 0.2, um: 0.8, streu: 0.6, v0: 9 + 3 * s, gr: 0.12 + 0.05 * s, farben: S, leben: 4 }); E.auswurf.wurf(q, 8 * s, 'span', { boden: this.gelaende.meer - 0.2, um: 0.6, streu: 0.75, v0: 11 + 3 * s, gr: 0.18, farben: S, leben: 4 });
    const c = this.kamera.position, d = Math.hypot(p[0] - c.x, p[2] - c.z), [stark, weit] = BEBEN[s - 1];
    this.spaeter.push({ t: d > 30 ? d / 343 : 0, fn: () => { this.beben = Math.max(this.beben, stark * Math.max(0, 1 - d / weit)); const ton = this.ton(), opt = { knall: true, weite: WEITE[s - 1], trauma: s === 1 ? TRAUMA.klein : TRAUMA.radius }; ton?.spiele('einschlag', p, [2, 2.6, 3][s - 1], [0.95, 0.72, 0.5][s - 1], opt); if (s >= 2) ton?.spiele('einschlag', p, 1.2 + 0.4 * s, [0.6, 0.45, 0.35][s - 1], opt); } });
  }
  // 16.12. der herabregnende Dreck ist zu hören (client/truemmerregen.mjs). Ob etwas auf den Kopf fällt, entscheidet sich erst beim Auftreffen:
  // kopf() → { frei: eigener Körper im Freien, helm } (client/spiel.mjs); im Haus, im Fahrzeug oder als Drohne bleibt nur das Prasseln draußen
  regenHoeren(p, s, d, leise = 1) {   // leise: Handgranate (0,45)
    const plan = regenPlan(s, d, Math.random, SPAREN), voll = this.spaeter.length > 80;   // Trommelfeuer: Einzeltöne begrenzen
    const spiele = (id, ort, vol, hoch, o) => { const ton = this.ton(); ton?.spiele(id, ort, Math.min(2, vol * leise / Math.max(0.5, ton.traumaLaut ?? 1)), hoch, o); };   // im Knalltrauma nicht ganz untergehen
    const q = plan.prasseln; if (q) this.spaeter.push({ t: q.t, fn: () => { const c = this.kamera.position, dx = c.x - p[0], dz = c.z - p[2], l = Math.hypot(dx, dz) || 1, n = Math.min(q.naeher, l); spiele('erdregen', [p[0] + dx / l * n, this.gelaende.terrainAn(p[0], p[2]), p[2] + dz / l * n], q.vol, q.hoch); } });
    if (voll) return;
    for (const k of plan.klumpen) this.spaeter.push({ t: k.t, fn: () => { if (!this.kopf?.().frei) return; const h = this.ton()?.hoererOrt(); if (h) spiele('erdklumpen', [h[0] + k.dx, this.gelaende.terrainAn(h[0] + k.dx, h[2] + k.dz), h[2] + k.dz], k.vol, k.hoch); } });
    for (const k of plan.kopf) this.spaeter.push({ t: k.t, fn: () => { const o = this.kopf?.(); if (!o?.frei) return; if (o.helm) spiele('helmTreffer', null, k.vol, k.hoch, { eigen: true }); else spiele('erdklumpen', null, k.vol * 0.4, k.hoch * 1.1, { eigen: true }); } });   // ohne Helm: dumpf auf Mütze und Schulter
  }
  // Handgranate (Gregor 8.12., Grundlage Airburst): greller weißer Blitz, Feuerball ≈ 1 m, kaum zu sehen, Splitterstrahlen rundum – keine Erde, kein Staub, keine Säule.
  // Danach grauer Pulverrauch, der auf ≈ 2 m aufquillt und in einen Dunst übergeht, der ≈ 1 min steht und sich dann verzieht.
  handgranate(p, boden, r, alt = false) {
    const drin = (this.innen?.hausAn(p[0], p[2]) ?? -1) >= 0, y = Math.max(p[1], boden) + 0.3;
    if (!drin) this.kraterNeu(p[0], p[2], 0.45, r);   // kleiner Brandfleck
    ScheibenBruch.aktiv?.druck(p, 1, alt);
    if (alt) return;
    this.zaehler++;
    const pool = this.fahrK.rauch.pool, j = () => r() - 0.5; pool.zufall = r; pool.boden = boden;
    // 20.12. Gregor („Handgranaten-Explosion muss echter werden“, Vorbild DM51/M67): sehr kurzer, heller Blitz, kaum Feuer; dann ein graubrauner Staub-/Erdball von 3–5 m,
    // der in 10–20 s verweht (wenig Schwarz), Erdklumpen 3–8 m hoch, die herabregnen, ein flacher Staubring am Boden und Staubspritzer dort, wo Splitter einschlagen.
    // Im Haus: Putzstaub statt Erde. Alles im Rahmen eines Stärke-1-Einschlags (Tablet: Pool-Mengen ein Drittel).
    this.fahrK.blitzen([p[0], y, p[2]], 2.5, 1800); this.fahrK.exLicht.color.setHex(0xffffff); this.fahrK.exT = 0.1;   // weiß, grell, kürzer als ein Wimpernschlag
    this.fahrK.sfx?.muendungsblitz(new THREE.Vector3(p[0], y, p[2]), 3, 22);
    for (let i = 0; i < 2; i++) pool.neu(ART.FEUER, p[0] + j() * 0.2, y + j() * 0.2, p[2] + j() * 0.2, j(), j(), j(), 0.2, 0.4, 0.8, 0.05 + r() * 0.04, 4);   // kaum Feuer
    this.fahrK.splitter?.rundum([p[0], y, p[2]], pool.zahl(36), r);
    this.effekte.funken.ausstossen(p[0], y, p[2], 10, { streu: 7, auf: 4, leben: 0.25 });
    const ring = pool.zahl(drin ? 8 : 12);   // flacher Staubring, schießt in ≈ 0,3 s auf ≈ 3 m hinaus und bleibt als niedrige Schicht
    for (let i = 0; i < ring; i++) {
      const w = (i / ring) * 6.283 + r() * 0.3, b = 6 + r() * 3, v = 3 * (0.7 + r() * 0.5) * b;
      pool.neu(ART.STAUB, p[0] + Math.cos(w) * 0.4, boden + 0.2 + r() * 0.25, p[2] + Math.sin(w) * 0.4, Math.cos(w) * v, 0.2 + r() * 0.5, Math.sin(w) * v, 0.3, 0.8 + r() * 0.7, 0.3 + r() * 0.25, 2 + r() * 2.5, b, 0.04).still = drin;
    }
    for (let i = 0, n = pool.zahl(drin ? 10 : 15); i < n; i++) {   // Staub-/Erdball: graubraun, 3–5 m Durchmesser, steht ≈ 10–18 s und verweht
      const w = r() * 6.283, v = 1.6 + r() * 2.2, h = r(), erde = !drin && h < 0.3;
      pool.neu(erde ? ART.ERDE : ART.STAUB, p[0] + j() * 0.5, boden + 0.4 + h * 1.1, p[2] + j() * 0.5, Math.cos(w) * v, 0.5 + h * 1.4, Math.sin(w) * v, 0.5, 1.4 + r() * 0.7, erde ? 0.45 + r() * 0.15 : 0.55 + r() * 0.25, (erde ? 6 : 10) + r() * 8, 2.4, 0.05).still = drin;
    }
    for (let i = 0, n = pool.zahl(drin ? 8 : 4); i < n; i++) {   // heller Pulverrauch: wenige, kleine, graue Ballen, ohne Ruß, in 3–6 s weg
      const w = r() * 6.283, v = 0.8 + r() * 1.6;
      pool.neu(ART.RAUCH, p[0] + j() * 0.4, y + r() * 0.6, p[2] + j() * 0.4, Math.cos(w) * v, 0.5 + r() * 1, Math.sin(w) * v, 0.35, 1 + r() * 0.5, 0.35 + r() * 0.2, 3 + r() * 3, 2.2, 0.04).still = drin;
    }
    for (let i = 0, n = pool.zahl(5); i < n; i++) {   // Rauchfetzen: kurze Ketten schräg nach außen, zerfasern nach 2–4 m
      const w = (i + r() * 0.7) / n * 6.283, auf = 0.3 + r() * 0.8, v0 = 3 + r() * 2;
      for (let k = 0; k < 3; k++) { const v = v0 * (1 - k * 0.2), gr = 0.5 - k * 0.1;
        pool.neu(ART.RAUCH, p[0] + j() * 0.2, y + j() * 0.2, p[2] + j() * 0.2, Math.cos(w) * v, auf * v, Math.sin(w) * v, gr * 0.5, gr * 1.5, 0.3 - k * 0.05, 2 + r() * 2, 1.4, 0.03).still = drin; }
    }
    if (drin) {   // im Raum steht ein heller Dunst, draußen nimmt ihn der Wind mit
      for (let i = 0, n = pool.zahl(4); i < n; i++) { const w = r() * 6.283, d = r() * 1.2; pool.neu(ART.DUNST, p[0] + Math.cos(w) * d, boden + 0.8 + r() * 1.2, p[2] + Math.sin(w) * d, Math.cos(w) * 0.25, 0.03, Math.sin(w) * 0.25, 0.8, 2.2 + r() * 1.2, 0.32, 20 + r() * 10, 0.3, 0.01).still = true; }
      this.effekte.putz.ausstossen(p[0], y, p[2], 14, { streu: 3, auf: 3.5, leben: 1.6 });
    } else {
      for (let i = 0, n = pool.zahl(2); i < n; i++) { const w = r() * 6.283, d = r() * 1; pool.neu(ART.DUNST, p[0] + Math.cos(w) * d, boden + 1 + r(), p[2] + Math.sin(w) * d, Math.cos(w) * 0.2, 0.03, Math.sin(w) * 0.2, 0.8, 2 + r(), 0.14, 12 + r() * 6, 0.3, 0.01); }   // nur ein Hauch, ≈ 15 s
      // Erde und Gras: kleine Fontäne 3–8 m hoch (Partikel: v² / 18), dazu wenige echte Erdbrocken, die herabfallen und liegen bleiben (Pool-Boden = bodenMitErdwerk)
      const E = this.effekte;
      E.erdfontaene(p, boden, 0, E.untergrund?.(p[0], p[2]));   // 23.12. je Untergrund
      const tp = this.pool, st = (n) => Math.max(1, Math.round(n * tp.teil));
      for (const [art, n, gr] of [['erde', 12, 0.5], ['brocken', 3, 0.4], ['stein', 4, 0.45]]) for (let i = 0; i < st(n); i++) {
        const w = r() * 6.283, v = 1 + r() * 3.2, vy = 3.5 + r() * 4.5;
        tp.neu(art, p[0] + Math.cos(w) * 0.2, boden + 0.3 + r() * 0.3, p[2] + Math.sin(w) * 0.2, Math.cos(w) * v, vy, Math.sin(w) * v, gr * (0.7 + r() * 0.6), false, 0.3);
      }
      for (let i = 0, n = pool.zahl(7); i < n; i++) {   // Staubspritzer am Boden, wo Splitter einschlagen (Ring 3–8 m)
        const w = r() * 6.283, d = 3 + r() * 5, qx = p[0] + Math.cos(w) * d, qz = p[2] + Math.sin(w) * d, qy = this.gelaende.terrainAn(qx, qz) + 0.15;
        this.spaeter.push({ t: 0.02 + r() * 0.08, fn: () => pool.neu(ART.STAUB, qx, qy, qz, Math.cos(w) * 0.3, 0.9 + r() * 0.6, Math.sin(w) * 0.3, 0.2, 0.7 + r() * 0.4, 0.35, 2.5 + r() * 2, 3, 0.05) });
      }
    }
    const c = this.kamera.position, d = Math.hypot(p[0] - c.x, p[2] - c.z);
    this.spaeter.push({ t: d > 30 ? d / 343 : 0, fn: () => {
      this.beben = Math.max(this.beben, BEBEN[0][0] * Math.max(0, 1 - d / BEBEN[0][1]));
      const ton = this.ton(), opt = { knall: true, weite: WEITE[0], trauma: TRAUMA.klein };   // 20.12. Gregor: trockener, scharfer Knall – der dumpfe 5-s-Ausklang bleibt weg (nur explosion_knall.ogg)
      ton?.spiele('einschlag', p, 2, 1.05, { ...opt, datei: 'explosion_knall.ogg' }) || ton?.spiele('einschlag', p, 2, 1.05, opt);
    } });
    if (!drin) this.regenHoeren(p, 1, d, 0.45);   // danach leise der Erdregen
  }
  wolken(p, s, boden, r, granate = false) {   // Handgranate: kein Feuerball, nur Pulverrauch und Staub
    const pool = this.fahrK.rauch.pool; pool.impuls(p, boden, granate ? 2.5 : [4, 6, 8][s - 1], granate); if (!granate) pool.explosion(p, true); pool.boden = boden;   // Paket 4: Impuls statt langsamer Staubblase
    // 0.97.0 Gregor: bodennahe, dichte Staub-/Rauchwolke, die sich in 3–6 s auf 20–30 m Durchmesser ausbreitet (seitlich schnell, kaum Auftrieb) und in 30–60 s ausduennt
    // Paket 4: schnell aufgehend (Bremse 3–5.5: nach ≈ 0,3 s fast am Ziel statt langsam wachsender Blase), ungleich dicht und groß; Handgranate kleiner und mit weniger Teilchen
    const R = granate ? 3.5 : [5, 9, 13][s - 1];   // Wolkenradius je Stärke: Breite ≈ 10 / 18 / 26 m, bleibt bis ≈ 5 m Höhe
    for (let i = 0, n = pool.zahl(granate ? 26 : 50 + 40 * s); i < n; i++) {
      const w = r() * 6.283, b = 3 + r() * 2.5, reich = R * (0.35 + 0.65 * Math.sqrt(r())), v = reich * b, gross = r();
      pool.neu(r() < 0.45 ? ART.ERDE : r() < 0.5 ? ART.RAUCH : ART.STAUB, p[0] + Math.cos(w), boden + 0.5 + r() * (1.2 + s), p[2] + Math.sin(w), Math.cos(w) * v, 0.2 + r() * 0.5, Math.sin(w) * v, 1 + gross, (granate ? 2.2 : 3 + s) + gross * 2.6, 0.3 + 0.6 * r() * r() + 0.25 * (1 - gross), 30 + r() * 30, b, 0.01 + r() * 0.04);
    }
    // 0.96.0 Gregor (Vorlagen Warschau 1944, Flandern 1917): blumenkohlartige Wolke – viele einzelne Ballen nebeneinander, innen fast schwarzbrauner Erdkern, außen hellgraue Ränder,
    // breit und eher niedrig (steigt auf ≈ 7 / 11 / 15 m, dann bremsen die Ballen); danach zieht eine graue Dunstfahne seitlich weg und trübt die Sicht ein
    const H = granate ? 4 : [7, 11, 15][s - 1], BR = granate ? 1.8 : [2.6, 3.8, 5][s - 1];
    for (let i = 0, n = pool.zahl(granate ? 10 : 22 + 12 * s); i < n; i++) {
      const w = r() * 6.283, d = BR * Math.sqrt(r()), hoch = r(), k = d / BR, bremse = 2.2 + r() * 1.2, vy = H * bremse * (0.35 + 0.65 * hoch) * (1 - 0.35 * k), v = (0.6 + 2.4 * k) * bremse * (0.6 + 0.8 * r());
      const rand = k > 0.55 && r() < 0.65 || hoch > 0.85;   // außen und ganz oben hellgrau, innen Erde
      pool.neu(rand ? ART.RAUCH : ART.ERDE, p[0] + Math.cos(w) * d * 0.5, boden + 0.4 + r() * 1.2, p[2] + Math.sin(w) * d * 0.5, Math.cos(w) * v, vy, Math.sin(w) * v, 1.1 + r() * 0.6, 2 + s * 0.45 + r() * 1.7, rand ? 0.35 + 0.35 * r() : 0.65 + 0.3 * r(), 16 + r() * 14, bremse, 0.02);   // Paket 4: ungleich dicht, Ränder durchsichtiger
    }
    for (let i = 0, n = pool.zahl(granate ? 4 : 8 + 4 * s); i < n; i++) {   // Dunstfahne: große, durchsichtige graue Ballen, treiben mit dem Wind weg und bleiben über eine Minute
      const w = r() * 6.283, d = R * 0.5 * r(), v = (1 + r() * 2) * Math.min(1, Math.hypot(WIND.x, WIND.z) / 0.58), wind = Math.atan2(WIND.z, WIND.x);   // 11.12. Schub in die aktuelle Windrichtung (vorher fest 0,5/0,3: am Schießstand zog die Fahne gegen den übrigen Rauch), bei Flaute keiner
      pool.neu(ART.DUNST, p[0] + Math.cos(w) * d, boden + 2 + r() * 5, p[2] + Math.sin(w) * d, Math.cos(wind) * v * 1.5 + Math.cos(w) * 0.8, 0.1 + r() * 0.3, Math.sin(wind) * v * 1.5 + Math.sin(w) * 0.8, 4, 9 + 2 * s + r() * 5, 0.3 + r() * 0.12, 60 + r() * 40, 0.15, 0.03);
    }
  }
  // 20.12. Gregor („Trümmer schweben über neuen Kratern“): der Boden hat sich gesenkt (oder ist wieder zu) – liegende Stücke und alte Brandflecken im Umkreis neu auflegen
  nachTrichter(x, z, r) {
    const R = r * (EW.krater.rand + 0.3);
    this.pool.neuSetzen(x, z, R); this.mulden?.weg(x, z, r * 1.4);
    for (const k of this.krater) { const u = k.userData; if (!u.auf || Math.hypot(u.xz[0] - x, u.xz[1] - z) > R + u.auf[0]) continue; this.kraterNetz(k.geometry, u.xz[0], u.xz[1], u.auf); }
  }
  kraterNetz(geo, x, z, [s, w]) {
    const pos = [], uv = [], idx = []; this.gelaende.auflage(x, z, s, w, 0.045, pos, uv, idx);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    // 20.12. Gregor (schwarzer bzw. weißer Fleck an Pkt 0509): beim Neuauflegen nach einem frischen Trichter wächst das Netz (Bodendreiecke → 0,4-m-Gitter) – computeVertexNormals
    // behielt die alte, zu kurze Normalen-Liste, die fehlenden Normalen waren auf der Grafikkarte 0 → NaN im Licht → ganze Fläche schwarz (bzw. nach der Nachbearbeitung weiß)
    geo.deleteAttribute('normal'); geo.computeVertexNormals(); geo.computeBoundingSphere();
  }
  kraterNeu(x, z, r, zufall) {
    this.kraterMat ??= new THREE.MeshLambertMaterial({ map: kraterBild(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const geo = new THREE.BufferGeometry(), auf = [r * 1.7, zufall() * 6.283]; this.kraterNetz(geo, x, z, auf);   // 17.12. auf den Dreiecken des Bodens (vorher eigenes Gitter: der Boden stach in hellen Ecken durch)
    const n = new THREE.Mesh(geo, this.kraterMat); n.renderOrder = 1; n.position.set(0, 0, 0); n.userData.xz = [x, z]; n.userData.auf = auf; n.userData.t = this.uhr; this.scene.add(n); this.krater.push(n);
    if (this.krater.length > KRATER_SICHT) { const alt = this.krater.shift(); this.scene.remove(alt); alt.geometry.dispose(); }
  }
  aktualisieren(dt) {
    dt = Math.min(dt, 0.1); this.uhr += dt;
    for (const e of this.spaeter) if ((e.t -= dt) <= 0) e.fn();
    this.spaeter = this.spaeter.filter(e => e.t > 0);
    this.beben *= Math.exp(-3.5 * dt); if (this.beben < 0.005) this.beben = 0;
    this.pool.uebung = !!this.uebung; if (this.uebung) this.pool.leben = UEBUNG_S;
    this.pool.schritt(dt);
    if (this.uebung && this.krater.length && this.uhr - this.krater[0].userData.t > UEBUNG_S) { const alt = this.krater.shift(); this.scene.remove(alt); alt.geometry.dispose(); }
    if ((this.kraterUhr = (this.kraterUhr ?? 0) - dt) <= 0 && this.krater.length > 8) { this.kraterUhr = 0.5; const c = this.kamera.position; for (const k of this.krater) k.visible = Math.hypot(k.userData.xz[0] - c.x, k.userData.xz[1] - c.z) < KRATER_WEIT; }   // 0.96.0 ferne Krater nicht zeichnen
    const m = this.m;
    for (const [name, a] of Object.entries(this.pool.arten)) {
      if (!a.neu.size) continue;
      const n = this.netze[name];
      for (const i of a.neu) {
        const q = a.p[i];
        if (q.an) { m.position.set(q.x, q.y - q.sink, q.z); m.rotation.set(q.ex, q.ey, q.ez); if (q.ruht && (q.nx || q.nz)) m.quaternion.premultiply(HANGQ.setFromUnitVectors(OBEN, HANGN.set(q.nx, 1, q.nz).normalize())); const st = STRECKEN[name]; if (st) m.scale.set(q.gr * (1.15 - st[0] * zz(q.ton * 97)), q.gr, q.gr * (1.15 - st[1] * zz(q.ton * 61))); else m.scale.setScalar(q.gr); } else m.scale.setScalar(0);
        m.updateMatrix(); n.setMatrixAt(i, m.matrix);
        if (q.an && q.alter <= dt + 0.06) { if (name === 'buch' || name === 'koffer') this.farbe.setHex(name === 'buch' ? BUNT[Math.floor(q.ton * BUNT.length)] : q.ton < 0.5 ? 0xffffff : 0x88aacc); else if (name === 'fetzen' || name === 'kleidung') this.farbe.setHex(STOFF[Math.floor(q.ton * STOFF.length)]); else if (name === 'kabel') this.farbe.setHex(KABEL[Math.floor(q.ton * KABEL.length)]); else this.farbe.setScalar(0.72 + q.ton * 0.45); n.setColorAt(i, this.farbe); n.instanceColor.needsUpdate = true; }
      }
      a.neu.clear(); n.instanceMatrix.needsUpdate = true; let hoechst = a.p.length; while (hoechst > 0 && !a.p[hoechst - 1].an) hoechst--; n.count = hoechst; n.visible = hoechst > 0;   // 16.12. nur belegte Plätze zeichnen (die Formen haben mehr Dreiecke als früher)
    }
  }
  // Kamera kurz verwackeln; liefert die Rücknahme (nach dem Zeichnen aufrufen)
  wackeln(kamera) {
    if (!this.beben) return null;
    const alt = kamera.quaternion.clone(), t = this.uhr, b = this.beben * 0.035;
    kamera.rotateX(Math.sin(t * 47) * b); kamera.rotateY(Math.sin(t * 31 + 2) * b * 0.6); kamera.rotateZ(Math.sin(t * 39 + 4) * b * 0.8); kamera.updateMatrixWorld();
    return () => { kamera.quaternion.copy(alt); kamera.updateMatrixWorld(); };
  }
  leeren() {
    this.pool.leeren(); this.mulden?.leeren(); for (const n of this.krater.splice(0)) { this.scene.remove(n); n.geometry.dispose(); } frischeTrichterWeg();
    this.spaeter.length = 0; this.beben = 0;
  }
}
