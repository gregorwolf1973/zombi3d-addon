// Soldatengesichter (BW 0.99.7, N 1.0): Die Rocketbox-Soldaten beider Seiten (Bundeswehr bw_m5, bw_m6, bw_f1, bw_f2; Gefecht-Gegner g_s1–g_s4) tragen als Abwechslung
// auch andere Rocketbox-Gesichter (Zivilisten der Stadt, Berufsfiguren, die Gesichter der anderen N-Soldaten).
// Rocketbox-Köpfe teilen Netz und UV-Lage des Gesichts (Augen, Mund, Ohren dreieck-genau gleich; Kopfhaut und Hals nach derselben Abwicklung). Darum wird die Kopftextur
// des Zivilisten direkt im Texturraum übertragen – ohne Kameraprojektion, ohne eingebackenes Licht:
//   - Hauptinsel (Gesicht, Kopfhaut, Hals): Zivilist, wo seine Insel liegt; zum unteren Hals (Halsketten der Zivilisten) und zu Lücken hin weich in die Haut des Soldaten
//     übergehend, deren Farbe per Mittelwert/Streuung je Kanal an die Gesichtshaut des Zivilisten angeglichen wird.
//   - Inseln, die im Zivilisten gleich liegen (Augäpfel, Mundraum, Zähne): Zivilist.
//   - eigene Inseln des Soldaten: Uniform (Mütze, Kragen) bleibt; Haarknoten der Soldatinnen bekommen die Haarfarbe des Zivilisten.
//   - Uniform erkennt das Werkzeug am Unterschied der Tarnfassungen der Quelle (ACU ↔ Flecktarn bzw. Digitaltarn): dort bleibt die Textur des Soldaten unverändert.
//   - Hände/Unterarme: Haut der Körpertextur (nur an den Armen) mit derselben Farbangleichung; eigene Körpertextur nur, wenn der Ton merklich abweicht und Haut zu sehen ist.
// Quellen (nur lokal): ~/code/zombi3d-quellen/zivilisten|berufe/<Avatar>/<id>_head_color.tga, berufe/Military_*/ (Tarnfassungen), berufe/bau/<Avatar>_vorab.glb (Netz, UV;
// fehlende mit node rocketbox_vorab.mjs <Avatar> bauen).
// Ausgabe: zombi3d/client/modelle/bwgesichter/<figur>_<n>.webp (Kopf) und <figur>_<n>_koerper.webp (Hände), Liste in zombi3d/gemeinsam/bwgesichter.mjs.
// Aufruf: node bw_gesichter.mjs [figur,…] [--vorschau <ordner>]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { leser, HIER } from './zombie_lib.mjs';
import { tgaLesen } from './tga.mjs';
import { GESICHTER } from '../../zombi3d/gemeinsam/bwgesichter.mjs';

const Q = path.join(os.homedir(), 'code/zombi3d-quellen'), BAU = path.join(Q, 'berufe/bau');
const FIGUREN = path.join(HIER, '../../zombi3d/client/modelle/figuren'), AUS = path.join(HIER, '../../zombi3d/client/modelle/bwgesichter');
const S = 1024;
// Soldat: Quellordner, Kennung der Texturen
// Soldat: Quellordner, Kennung der Texturen, Tarnfassung der Spielfigur (Uniform = Unterschied zu ACU), Vorab-GLB (Netz), haende: nackte Hände (Gesicht → Hautton der Hände)
const SOLDATEN = {
  bw_m5: { ordner: 'Military_Male_05', id: 'sm022', haende: true }, bw_m6: { ordner: 'Military_Male_06', id: 'sm021', haende: true }, bw_f1: { ordner: 'Military_Female_01', id: 'sf003' }, bw_f2: { ordner: 'Military_Female_02', id: 'sf004' },
  // Gefecht-Gegner (Seite N): Digitaltarn, eigene Vorab-GLB; g_s2 ohne Handschuhe, g_s3 mit hochgekrempelten Ärmeln (Haut am Unterarm)
  g_s1: { ordner: 'Military_Male_01', id: 'sm002', tarn: 'digital', vorab: 'Military_Male_01_gefecht' }, g_s2: { ordner: 'Military_Male_02', id: 'sm024', tarn: 'digital', vorab: 'Military_Male_02_gefecht', haende: true },
  g_s3: { ordner: 'Military_Male_03', id: 'sm004', tarn: 'digital', vorab: 'Military_Male_03_gefecht' }, g_s4: { ordner: 'Military_Male_04', id: 'sm005', tarn: 'digital', vorab: 'Military_Male_04_gefecht' },
};
// Gesichtsquelle: Zivilist (zivilisten/) oder Rocketbox-Berufsfigur (berufe/); datei = andere Kopftextur desselben Ordners (Police_Male_03 enthält zwei Gesichter)
const quelle = (avatar, datei) => { const o = fs.existsSync(path.join(Q, 'zivilisten', avatar)) ? path.join(Q, 'zivilisten', avatar) : path.join(Q, 'berufe', avatar);
  const f = fs.readdirSync(o).filter(d => /_head_color(_acu)?\.tga$/.test(d)).find(d => !datei || d.startsWith(datei + '_')); if (!f) throw new Error('Kopftextur fehlt: ' + avatar + ' ' + (datei ?? '')); return path.join(o, f); };

const stufe = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const klemme = (v, a = 0, b = 255) => Math.min(b, Math.max(a, v));
const lum = (d, o) => 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2];

async function rgb(quelle, w = S, h = S) {
  let s; if (typeof quelle === 'string' && quelle.endsWith('.tga')) { const t = tgaLesen(quelle); s = sharp(t.data, { raw: { width: t.width, height: t.height, channels: t.channels } }); } else s = sharp(quelle);
  return s.removeAlpha().resize(w, h, { kernel: 'lanczos3' }).raw().toBuffer();
}
// Kopf-/Körperprimitiv einer Vorab-GLB (Bindepose, Meter): { pos, uv, idx }
async function netz(avatar, art) {
  const doc = await (await leser()).read(path.join(BAU, avatar + '_vorab.glb'));
  const p = doc.getRoot().listMeshes()[0].listPrimitives().find(q => new RegExp(`_${art}$`).test(q.getMaterial().getName()));
  const hand = doc.getRoot().listNodes().find(n => n.getName() === 'LeftHand')?.getWorldMatrix()[12];
  return { pos: p.getAttribute('POSITION').getArray(), uv: p.getAttribute('TEXCOORD_0').getArray(), idx: p.getIndices().getArray(), hand: Math.abs(hand ?? 9) };
}
// Texturen einer Spiel-GLB nach Materialnamen (…_head, …_body)
async function spielTexturen(figur) {
  const doc = await (await leser()).read(path.join(FIGUREN, figur + '.glb')), aus = {};
  for (const m of doc.getRoot().listMaterials()) { const t = m.getBaseColorTexture(); if (t) aus[m.getName().replace(/^s?[mf]\d+_/, '')] = { bild: Buffer.from(t.getImage()), groesse: t.getSize() }; }
  return aus;
}
// Dreiecke im Texturraum rastern: ruf(o, t, a, b, c) je Texel (o = y·S + x)
function rastern(n, ruf, rand = 0.5) {
  for (let t = 0; t < n.idx.length / 3; t++) {
    const i = n.idx[t * 3], j = n.idx[t * 3 + 1], k = n.idx[t * 3 + 2], x0 = n.uv[i * 2] * S, y0 = n.uv[i * 2 + 1] * S, x1 = n.uv[j * 2] * S, y1 = n.uv[j * 2 + 1] * S, x2 = n.uv[k * 2] * S, y2 = n.uv[k * 2 + 1] * S;
    const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2); if (Math.abs(d) < 1e-9) continue;
    const tol = [Math.hypot(x2 - x1, y2 - y1), Math.hypot(x0 - x2, y0 - y2), Math.hypot(x1 - x0, y1 - y0)].map(l => -rand * l / Math.abs(d));
    for (let y = Math.max(0, Math.floor(Math.min(y0, y1, y2) - 1)); y <= Math.min(S - 1, Math.ceil(Math.max(y0, y1, y2) + 1)); y++)
      for (let x = Math.max(0, Math.floor(Math.min(x0, x1, x2) - 1)); x <= Math.min(S - 1, Math.ceil(Math.max(x0, x1, x2) + 1)); x++) {
        const px = x + 0.5, py = y + 0.5, a = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / d, b = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / d, c = 1 - a - b;
        if (a >= tol[0] && b >= tol[1] && c >= tol[2]) ruf(y * S + x, t, a, b, c);
      }
  }
}
// UV-Inseln (zusammenhängende Dreiecke über gemeinsame Ecken): Inselnummer je Dreieck
function inseln(n) {
  const ecke = new Int32Array(n.pos.length / 3).map((_, i) => i), f = i => { while (ecke[i] !== i) i = ecke[i] = ecke[ecke[i]]; return i; };
  for (let t = 0; t < n.idx.length / 3; t++) { const a = f(n.idx[t * 3]); for (let e = 1; e < 3; e++) { const b = f(n.idx[t * 3 + e]); if (a !== b) ecke[b] = a; } }
  return Int32Array.from({ length: n.idx.length / 3 }, (_, t) => f(n.idx[t * 3]));
}
const uvSchluessel = (n, t) => [0, 1, 2].map(e => { const i = n.idx[t * 3 + e]; return Math.round(n.uv[i * 2] * 4000) + ',' + Math.round(n.uv[i * 2 + 1] * 4000); }).sort().join(';');
// Weichzeichnen (Kastenfilter, zweimal) einer Float-Karte
function weich(a, r) {
  let q = a;
  for (let n = 0; n < 2; n++) {
    const t = new Float32Array(S * S), z = new Float32Array(S * S), m = 2 * r + 1;
    for (let y = 0; y < S; y++) { let s = 0; for (let x = -r; x <= r; x++) s += q[y * S + klemme(x, 0, S - 1)]; for (let x = 0; x < S; x++) { t[y * S + x] = s / m; s += q[y * S + Math.min(S - 1, x + r + 1)] - q[y * S + Math.max(0, x - r)]; } }
    for (let x = 0; x < S; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[klemme(y, 0, S - 1) * S + x]; for (let y = 0; y < S; y++) { z[y * S + x] = s / m; s += t[Math.min(S - 1, y + r + 1) * S + x] - t[Math.max(0, y - r) * S + x]; } }
    q = z;
  }
  return q;
}
function wachsen(m, r) { let q = m; for (let s = 0; s < r; s++) { const n = q.slice(); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = y * S + x; if (q[o]) continue; if ((x > 0 && q[o - 1]) || (x < S - 1 && q[o + 1]) || (y > 0 && q[o - S]) || (y < S - 1 && q[o + S])) n[o] = 1; } q = n; } return q; }
function schrumpfen(m, r) { const inv = m.map(v => (v ? 0 : 1)); return wachsen(inv, r).map(v => (v ? 0 : 1)); }
// Mittel und Streuung je Kanal über Texel-Liste
function statistik(d, liste) {
  const m = [0, 0, 0], q = [0, 0, 0]; for (const o of liste) for (let e = 0; e < 3; e++) { m[e] += d[o * 3 + e]; q[e] += d[o * 3 + e] ** 2; }
  const n = liste.length; return { m: m.map(v => v / n), s: q.map((v, e) => Math.sqrt(Math.max(1, v / n - (m[e] / n) ** 2))) };
}
// lineare Farbangleichung je Kanal: Quelle-Statistik → Ziel-Statistik (Streuungsverhältnis begrenzt)
const angleich = (von, nach, grenzen = [0.6, 1.6]) => [0, 1, 2].map(e => { const a = klemme(nach.s[e] / von.s[e], ...grenzen); return [a, nach.m[e] - a * von.m[e]]; });

async function soldatLaden(figur) {
  const s = SOLDATEN[figur], ordner = path.join(Q, 'berufe', s.ordner), tex = await spielTexturen(figur);
  const kopf = await rgb(tex.head.bild), koerper = await rgb(tex.body.bild), dateien = fs.readdirSync(ordner);
  // Uniform: Unterschied ACU ↔ Flecktarn
  const tarn = async art => { const a = dateien.find(d => d.startsWith(`${s.id}_${art}_color_acu`)), b = dateien.find(d => d.startsWith(`${s.id}_${art}_color_${s.tarn ?? 'flecktarn'}`)); if (!a || !b) return null;
    const A = await rgb(path.join(ordner, a)), B = await rgb(path.join(ordner, b)), u = new Float32Array(S * S); for (let o = 0; o < S * S; o++) u[o] = stufe(20, 80, Math.abs(A[o * 3] - B[o * 3]) + Math.abs(A[o * 3 + 1] - B[o * 3 + 1]) + Math.abs(A[o * 3 + 2] - B[o * 3 + 2])); return u; };   // weich: Randtexel der Uniform mischen (keine helle/dunkle Naht)
  const kopfNetz = await netz(s.vorab ?? s.ordner, 'head'), insel = inseln(kopfNetz);
  // Hände (T-Haltung: Arme waagrecht): Körperdreiecke jenseits des Handgelenks
  // Arme (|x| > 0,3 m): nur dort wird Haut gesucht (Stiefel, Gurte bleiben); 2 = nackte Hand (ganz angleichen)
  const kn = await netz(s.vorab ?? s.ordner, 'body'), haende = new Uint8Array(S * S);
  rastern(kn, (o, t) => { const x = [0, 1, 2].reduce((a, e) => a + Math.abs(kn.pos[kn.idx[t * 3 + e] * 3]), 0) / 3; if (s.haende && x > kn.hand - 0.02) haende[o] = 2; else if (x > 0.3) haende[o] = Math.max(haende[o], 1); });
  return { figur, ...s, kopf, koerper, haende, kopfTex: tex.head, koerperTex: tex.body, uniformKopf: await tarn('head'), uniformKoerper: await tarn('body'), kopfNetz, insel };
}

async function variante(sol, avatar, opt) {
  const C = await rgb(quelle(avatar, opt.datei)), zn = await netz(avatar, 'head'), zinsel = inseln(zn);
  // Hauptinsel = größte; Dreieck-Schlüssel des Zivilisten
  const groesste = ins => { const z = new Map(); for (const i of ins) z.set(i, (z.get(i) ?? 0) + 1); return [...z].sort((a, b) => b[1] - a[1])[0][0]; };
  const zHaupt = groesste(zinsel), sHaupt = groesste(sol.insel), zSchl = new Set(); for (let t = 0; t < zinsel.length; t++) zSchl.add(uvSchluessel(zn, t));
  // Inseln des Soldaten: Anteil gleicher Dreiecke
  const gleichAnteil = new Map(); for (let t = 0; t < sol.insel.length; t++) { const i = sol.insel[t], g = gleichAnteil.get(i) ?? [0, 0]; g[0] += zSchl.has(uvSchluessel(sol.kopfNetz, t)) ? 1 : 0; g[1]++; gleichAnteil.set(i, g); }
  // Texel-Karten: art 1 = Hauptinsel, 2 = gleiche Insel, 3 = eigene Insel; gesicht = Dreieck liegt im Zivilisten gleich (für die Hautstatistik)
  const art = new Uint8Array(S * S), gesicht = new Uint8Array(S * S), vS = new Float32Array(S * S);
  // eigene Inseln der Soldatinnen rechts unten (u > 0,35) sind Haare (Knoten, Zopf): Art 4
  const schwer = new Map(); for (let t = 0; t < sol.insel.length; t++) { const i = sol.insel[t], g = schwer.get(i) ?? [0, 0, 0]; g[0] += sol.kopfNetz.uv[sol.kopfNetz.idx[t * 3] * 2]; g[2] += sol.kopfNetz.uv[sol.kopfNetz.idx[t * 3] * 2 + 1]; g[1]++; schwer.set(i, g); }
  const haarInsel = i => sol.figur.startsWith('bw_f') && schwer.get(i)[0] / schwer.get(i)[1] > 0.35;
  // Augen- und Mundinseln (links unten) bleiben in jedem Fall, wie sie sind (Art 5)
  const augeMund = i => { const g = schwer.get(i); return g[0] / g[1] < 0.33 && g[2] / g[1] > 0.58; };
  rastern(sol.kopfNetz, (o, t, a, b, c) => { const i = sol.insel[t]; art[o] = i === sHaupt ? 1 : gleichAnteil.get(i)[0] / gleichAnteil.get(i)[1] > 0.8 ? 2 : haarInsel(i) ? 4 : augeMund(i) ? 5 : 3; if (i === sHaupt && zSchl.has(uvSchluessel(sol.kopfNetz, t))) gesicht[o] = 1; });
  const zDeck = new Uint8Array(S * S); rastern(zn, (o, t) => { if (zinsel[t] === zHaupt) zDeck[o] = 1; });
  // Gewicht des Zivilisten auf der Hauptinsel: innerhalb seiner Insel (Rand eingezogen, weich), über dem Hals
  // Lücken zwischen den Inseln (die Abwicklung von Kopfhaut und Hals weicht etwas ab): Zivilist nach außen fortsetzen (Mittel der gültigen Nachbarn), bis 16 Texel
  const Cf = Float32Array.from(C), gueltig = schrumpfen(zDeck, 1), dist = new Uint8Array(S * S).fill(255); for (let o = 0; o < S * S; o++) if (gueltig[o]) dist[o] = 0;
  for (let s = 1; s <= 16; s++) { const neu = []; for (let o = 0; o < S * S; o++) { if (dist[o] < s) continue; let n = 0; const m = [0, 0, 0];
      for (const q of [o - 1, o + 1, o - S, o + S]) if (q >= 0 && q < S * S && dist[q] < s && Math.abs((q % S) - (o % S)) <= 1) { for (let e = 0; e < 3; e++) m[e] += Cf[q * 3 + e]; n++; }
      if (n) neu.push([o, m.map(v => v / n)]); }
    for (const [o, m] of neu) { dist[o] = s; for (let e = 0; e < 3; e++) Cf[o * 3 + e] = m[e]; } }
  const deck = weich(Float32Array.from(dist, d => (d <= 12 ? 1 : 0)), 2), hals = opt.hals ?? 0.6;
  // Hautstatistik: Gesichts-Texel, die bei beiden Haut sind (mittlere Helligkeiten, ohne Augen, Brauen, Bart, Lippen)
  const kandidaten = []; for (let o = 0; o < S * S; o++) { const v = Math.floor(o / S) / S, u = (o % S) / S; if (gesicht[o] && v > 0.33 && v < 0.5 && Math.abs(u - 0.5) > 0.05 && Math.abs(u - 0.5) < 0.2) kandidaten.push(o); }
  const mitte = (d, liste) => { const l = liste.map(o => lum(d, o * 3)).sort((a, b) => a - b), lo = l[Math.floor(l.length * 0.3)], hi = l[Math.floor(l.length * 0.9)]; return liste.filter(o => { const x = lum(d, o * 3); return x >= lo && x <= hi && d[o * 3] >= d[o * 3 + 2]; }); };
  const hautS = statistik(sol.kopf, mitte(sol.kopf, kandidaten)), hautC = statistik(C, mitte(C, kandidaten)), haut = angleich(hautS, hautC);
  // Haarfarbe: Scheitel der Hauptinsel (v < 0.12)
  const scheitel = []; for (let o = 0; o < S * S; o++) if (art[o] === 1 && zDeck[o] && o / S < 0.12 * S) scheitel.push(o);
  const haarS = statistik(sol.kopf, scheitel), haarC = statistik(C, scheitel), haar = angleich(haarS, haarC, [0.5, 2]);
  let diff = 0, nd = 0; for (let o = 0; o < S * S; o++) if (gesicht[o] && Math.floor(o / S) > 0.3 * S && Math.floor(o / S) < 0.5 * S) { for (let e = 0; e < 3; e++) diff += Math.abs(haut[e][0] * sol.kopf[o * 3 + e] + haut[e][1] - C[o * 3 + e]); nd++; }
  const aus = Buffer.from(sol.kopf), U = sol.uniformKopf;
  for (let o = 0; o < S * S; o++) {
    const a = art[o]; if (!a) continue; const v = Math.floor(o / S) / S;
    let r = [0, 0, 0];
    if (a === 1) { const w = deck[o] * (1 - stufe(hals, hals + 0.04, v)), T = v < 0.25 ? haar : haut; for (let e = 0; e < 3; e++) { const f = T[e][0] * sol.kopf[o * 3 + e] + T[e][1]; r[e] = f + (Cf[o * 3 + e] - f) * w; } }
    else if (a === 2) for (let e = 0; e < 3; e++) r[e] = C[o * 3 + e];
    else if (a === 4) for (let e = 0; e < 3; e++) r[e] = haar[e][0] * sol.kopf[o * 3 + e] + haar[e][1];
    else if (a === 3) {   // eigene Inseln (Kragen, Mütze, Brille): nur hautfarbene Texel (Hautsaum am Kragen) angleichen
      const su = sol.kopf[o * 3] + sol.kopf[o * 3 + 1] + sol.kopf[o * 3 + 2] + 1e-3, hs = hautS.m[0] + hautS.m[1] + hautS.m[2], dc = Math.hypot(sol.kopf[o * 3] / su - hautS.m[0] / hs, sol.kopf[o * 3 + 1] / su - hautS.m[1] / hs);
      const w = (1 - stufe(0.025, 0.05, dc)) * stufe(0.3, 0.5, lum(sol.kopf, o * 3) / lum(hautS.m, 0)); if (w <= 0) continue;
      for (let e = 0; e < 3; e++) { const x = sol.kopf[o * 3 + e]; r[e] = x + (haut[e][0] * x + haut[e][1] - x) * w; }
    }
    else continue;
    const bleibt = U ? U[o] : 0; for (let e = 0; e < 3; e++) aus[o * 3 + e] = klemme(Math.round(r[e] + (sol.kopf[o * 3 + e] - r[e]) * bleibt));
  }
  // Ränder auffüllen (Mip-Stufen): Texel außerhalb aller Inseln übernehmen bis 8 Texel weit das Mittel ihrer Nachbarn auf der Insel (sonst schimmert der alte Ton an den Nähten)
  { const da = Uint8Array.from(art, a => (a ? 1 : 0));
    for (let s2 = 0; s2 < 8; s2++) { const neu = []; for (let o = 0; o < S * S; o++) { if (da[o]) continue; const m = [0, 0, 0]; let n = 0;
        for (const q of [o - 1, o + 1, o - S, o + S]) if (q >= 0 && q < S * S && da[q] && Math.abs((q % S) - (o % S)) <= 1) { for (let e = 0; e < 3; e++) m[e] += aus[q * 3 + e]; n++; }
        if (n) neu.push([o, m]); n && neu[neu.length - 1].push(n); }
      for (const [o, m, n] of neu) { da[o] = 1; for (let e = 0; e < 3; e++) aus[o * 3 + e] = Math.round(m[e] / n); } } }
  const kopfW = await sharp(aus, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 82, effort: 6, smartSubsample: true }).toBuffer();
  // Hände: Haut der Körpertextur (nicht Uniform, Farbart nahe der Gesichtshaut des Soldaten) angleichen
  let koerperW = null, abw = Math.max(...[0, 1, 2].map(e => Math.abs(haut[e][0] * hautS.m[e] + haut[e][1] - hautS.m[e])));
  if (!sol.figur.startsWith('bw_f') && abw > 8) {
    let haut2 = 0; const K = Buffer.from(sol.koerper), sm = hautS.m, ss = sm[0] + sm[1] + sm[2], ref = [sm[0] / ss, sm[1] / ss];
    for (let o = 0; o < S * S; o++) {
      const uk = sol.uniformKoerper?.[o] ?? 0; if (uk > 0.99) continue; const r0 = K[o * 3], g0 = K[o * 3 + 1], b0 = K[o * 3 + 2], su = r0 + g0 + b0 + 1e-3, dc = Math.hypot(r0 / su - ref[0], g0 / su - ref[1]), l = lum(K, o * 3) / lum(sm, 0);
      if (!sol.haende[o]) continue; const w = (sol.haende[o] === 2 ? 1 : (1 - stufe(0.03, 0.07, dc)) * stufe(0.2, 0.4, l) * (1 - stufe(1.8, 2.4, l))) * (1 - uk); if (w <= 0) continue; if (w > 0.5) haut2++;
      for (let e = 0; e < 3; e++) { const x = K[o * 3 + e]; K[o * 3 + e] = klemme(Math.round(x + (haut[e][0] * x + haut[e][1] - x) * w)); }
    }
    if (haut2 > 300) koerperW = await sharp(K, { raw: { width: S, height: S, channels: 3 } }).webp({ quality: 80, effort: 6, smartSubsample: true }).toBuffer();   // sonst keine sichtbare Haut (Handschuhe)
  }
  return { kopfW, koerperW, aus, info: `Haut ${hautS.m.map(Math.round)} → ${hautC.m.map(Math.round)}, Abweichung ${abw.toFixed(0)}, Gesichtsunterschied ${(diff / nd / 3).toFixed(1)}` };
}

if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const arg = process.argv.slice(2), vi = arg.indexOf('--vorschau'), vorschau = vi >= 0 ? path.resolve(arg[vi + 1]) : null;
  fs.mkdirSync(AUS, { recursive: true });
  const nur = arg.find((a, i) => !a.startsWith('--') && (vi < 0 || i !== vi + 1))?.split(',');
  for (const [figur, liste] of Object.entries(GESICHTER)) {
    if (nur && !nur.includes(figur)) continue;
    const sol = await soldatLaden(figur);
    for (const [n, v] of liste.entries()) {
      const r = await variante(sol, v.avatar, v), name = `${figur}_${n + 1}`;
      fs.writeFileSync(path.join(AUS, name + '.webp'), r.kopfW);
      const kp = path.join(AUS, name + '_koerper.webp'); if (r.koerperW) fs.writeFileSync(kp, r.koerperW); else if (fs.existsSync(kp)) fs.rmSync(kp);
      if (!!r.koerperW !== !!v.koerper) console.log(`  ACHTUNG ${name}: koerper in gemeinsam/bwgesichter.mjs auf ${!!r.koerperW} setzen`);
      console.log(`${name} ← ${v.avatar}: Kopf ${(r.kopfW.length / 1024).toFixed(0)} KB${r.koerperW ? `, Körper ${(r.koerperW.length / 1024).toFixed(0)} KB` : ''}; ${r.info}`);
      if (vorschau) { fs.mkdirSync(vorschau, { recursive: true }); await sharp(r.aus, { raw: { width: S, height: S, channels: 3 } }).png().toFile(path.join(vorschau, name + '_kopf.png')); }
    }
  }
}
