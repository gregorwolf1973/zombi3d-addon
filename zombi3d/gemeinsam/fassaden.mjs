// 16.12. Fassaden (Gregor: „Hausfassaden“, Hallen und Wohnblocks): Plan der plastischen Teile je Haus – reine Rechnung (tests/fassaden.test.mjs), Darstellung client/fassaden.mjs.
// Wohnblocks: Balkone, Gesimse, farbige Brüstungsfelder, Rollläden, Hauseingang. Hallen: Torrahmen, Rammschutz, Fensterbänder, Firmenschild, Lampen, Lüftung; die Wandart (Trapezblech,
// Betonplatten, Paneele) zeichnet der Wand-Shader (client/haeuser.mjs, Attribut aFa). Nur sichtbar, keine Kollision: An begehbaren Häusern
// (Erdgeschoss und 1. Stock) verdeckt deshalb nichts ein Fenster, an dem ein Schütze stehen kann – dort nur flache Geländer, Balkone und Rollläden erst darüber.
import { hash01 } from './front.mjs';
import { SONDERHAEUSER } from './sonderhaeuser.mjs';
import { imRing } from './orte.mjs';
import { Raster } from './raster.mjs';
import { blockWert, blockFarbe, krimBalkon } from './krimhaus.mjs';

export const SAAT = 1612, GESCHOSS = 2.8, BRUESTUNG = 0.9;
export const BALKON = { tief: 1.25, flach: 0.3, flachHoch: 0.88, betretbar: 5, platte: 0.16, hoch: 1.0, rand: 0.35, breitMax: 5.6, frei: 2.6 };
export const FARBEN = [[178, 92, 66], [204, 158, 74], [98, 122, 140], [122, 140, 104], [150, 150, 148], [186, 120, 96]];       // Felder und Balkonbrüstungen der Blocks
export const AKZENT = [[44, 84, 134], [150, 44, 40], [58, 100, 74], [62, 66, 72], [190, 104, 40]];                               // Attikaband, Torrahmen und Schild der Hallen
export const FIRMEN = ['METALLBAU', 'SPEDITION', 'SCHREINEREI', 'BAUSTOFFE', 'KÄLTETECHNIK', 'DRUCKEREI', 'LAGERHAUS', 'ELEKTROTECHNIK'];   // Gattungen, keine echten Firmen
export const HALLENART = { blech: 1, beton: 2, paneel: 3 };

export const istBlock = h => h.kl === 'wohn' && h.etagen >= 3 && h.area > 180;
export const istAmt = h => h.fn === '31001_1098';   // 25.12. Kertsch: Schulen und Ämter – groß wie ein Wohnblock, aber ohne Balkone
export const istHaus = h => h.kl === 'wohn' && !istBlock(h);   // 17.12. Wohn- und Reihenhäuser
export const istHalle = h => h.kl === 'gewerbe' && h.etagen <= 2 && h.area > 250;
// → [{ nr, art: 'block' | 'halle' | 'haus', ring, h, box, z(i) }]; weg: Grundrisse, die nicht gezeichnet werden. Häuser mit eigenen Zutaten (Rathaus, Feuerwehr, Kaufmarkt …) bleiben, wie sie sind
export function fassadenZiele(grund, info, weg = []) {
  const ohne = new Set(weg), aus = [];
  info.forEach((h, nr) => {
    const art = istBlock(h) ? 'block' : istHalle(h) ? 'halle' : istHaus(h) ? 'haus' : null, ring = grund[nr], s = SONDERHAEUSER[h.id]; if (!art || !ring?.length || ohne.has(ring)) return;
    if (s && (s.zusatz || s.stil?.blech || (art === 'halle' && s.stil?.klinker))) return;
    const X = ring.map(p => p[0]), Z = ring.map(p => p[1]), z = i => hash01(nr, i, SAAT);
    aus.push({ nr, art, ring, h, echt: !!s, z, box: [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)] });
  });
  return aus;
}
const raster = new WeakMap(), zielRaster = ziele => { let r = raster.get(ziele); if (!r) { r = new Raster(16); for (const z of ziele) r.setze(z.box[0] - 1, z.box[2] - 1, z.box[1] + 1, z.box[3] + 1, z); raster.set(ziele, r); } return r; };
// Wandart + Akzentfarbe einer Halle als eine Zahl (Attribut aFa): Art + 10 · Farbe
export const hallenWert = z => { const w = z.z(1); return (w < 0.42 ? HALLENART.blech : w < 0.68 ? HALLENART.beton : HALLENART.paneel) + 10 * Math.floor(z.z(2) * AKZENT.length); };

// Wände der Ziele aus dem Wandnetz einer Kachel: je Dreieck das Haus, in dem ein Punkt 0,3 m hinter der Wand liegt. → { fa: Float32 je Ecke, waende: Map nr → [{ nx, nz, tx, tz, d, u0, u1, y0, traufe }] }
export function waendeLesen(ziele, pos, nrm, ex, idx, zgVon = z => z.h.zg, krim = false) {
  const fa = new Float32Array(pos.length / 3), waende = new Map(), m = 127;
  if (!ziele.length) return { fa, waende };
  const R = zielRaster(ziele);
  // je Wand (gleiche Maße in ex, gleiche Ebene) entscheidet die Mehrheit ihrer Dreiecke, zu welchem Haus sie gehört – sonst spränge die Wandart an Stößen mitten in der Fläche
  const gruppen = new Map(); let letzt = null, lg = null, la = 0;
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], x = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3, z = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3;
    if (ex[a * 4 + 3] >= 10 || Math.abs(nrm[a * 3 + 1]) > 12) continue;
    const nah = R.bei(x, z); if (!nah.length) continue;
    let nx = nrm[a * 3] / m, nz = nrm[a * 3 + 2] / m; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const d = nx * x + nz * z; let g = lg;   // meist dieselbe Wand wie beim vorigen Dreieck
    if (!lg || ex[a * 4] !== ex[la * 4] || ex[a * 4 + 1] !== ex[la * 4 + 1] || ex[a * 4 + 2] !== ex[la * 4 + 2] || nrm[a * 3] !== nrm[la * 3] || nrm[a * 3 + 2] !== nrm[la * 3 + 2] || Math.abs(lg.d - d) >= 0.3 || Math.abs(lg.x - x) + Math.abs(lg.z - z) >= 150) {
      const key = `${ex[a * 4]},${ex[a * 4 + 1]},${ex[a * 4 + 2]},${nrm[a * 3]},${nrm[a * 3 + 2]}`, l0 = gruppen.get(key) ?? gruppen.set(key, []).get(key);
      g = l0.find(g => Math.abs(g.d - d) < 0.3 && Math.abs(g.x - x) + Math.abs(g.z - z) < 150); if (!g) l0.push(g = { d, x, z, nx, nz, ecken: [], stimmen: new Map() });
    }
    lg = g; la = a;
    g.ecken.push(a, b, c);
    const px = x - nx * 0.3, pz = z - nz * 0.3, passt = q => px > q.box[0] && px < q.box[1] && pz > q.box[2] && pz < q.box[3] && imRing(q.ring, px, pz), q = letzt && passt(letzt) ? letzt : nah.find(passt);
    if (q) letzt = q; g.stimmen.set(q, (g.stimmen.get(q) ?? 0) + 1);
  }
  for (const l of gruppen.values()) for (const g of l) {
    const q = [...g.stimmen].sort((a, b) => b[1] - a[1])[0][0]; if (!q) continue;
    if (q.art === 'halle') { const w = q.wert ??= hallenWert(q); for (const i of g.ecken) fa[i] = w; }
    if (krim && q.art === 'block' && ex[g.ecken[0] * 4 + 3] === 0) { const w = q.wert ??= blockWert(q); for (const i of g.ecken) fa[i] = w; }   // 25.12. Kertsch: Plattenbau oder Ziegelbau mit Farbmuster
    const w = { nx: g.nx, nz: g.nz, tx: g.nz, tz: -g.nx, d: 0, u0: Infinity, u1: -Infinity, y0: Infinity, yMax: -Infinity, traufe: zgVon(q) + ex[g.ecken[0] * 4 + 2], stoff: ex[g.ecken[0] * 4 + 3], ecke: g.ecken[0] };   // stoff: 0 Putz, 1 Holz, 2 Blech, 3 Putz mit Holzgiebel; ecke: zum Nachschlagen von Farbe und Stil
    let s = 0; for (const i of g.ecken) { const x = pos[i * 3], z = pos[i * 3 + 2], y = pos[i * 3 + 1], u = x * w.tx + z * w.tz; s += x * w.nx + z * w.nz; w.u0 = Math.min(w.u0, u); w.u1 = Math.max(w.u1, u); w.y0 = Math.min(w.y0, y); w.yMax = Math.max(w.yMax, y); }
    w.d = s / g.ecken.length; (waende.get(q.nr) ?? waende.set(q.nr, []).get(q.nr)).push(w);
  }
  return { fa, waende };
}

// Fenster, Tore und Türen { x, y, z, yaw, b, h } den Wänden zuordnen → w.f, w.t mit u (Mitte)
// tuer: Haustür aus haeuser_info [x, y, z, nx, nz] (Wohnblocks) oder Türen { x, y, z, yaw } (Wohnhäuser; Hallen: dort ist die „Haustür“ der Daten das Tor)
// 17.12. Gregor: „Türe und Briefkästen“ – am Hang liegt der Hausboden bis 1,3 m über der Höhe aus haeuser_info: Rahmen und Briefkästen der Wohnblocks saßen so viel zu tief.
// Maßgeblich ist die Höhe der Tür-Instanz [{ x, y, z }]; → [x, y, z, nx, nz] wie in haeuser_info
export function haustuerVon(z, tueren) {
  const t = z.h.tuer; if (!t) return t; let y = t[1], nah = 1.5; for (const o of tueren) { const d = Math.hypot(o.x - t[0], o.z - t[2]); if (d < nah) { nah = d; y = o.y; } }
  return [t[0], y, t[2], t[3], t[4]];
}
export function oeffnungenZuordnen(waende, fenster, tore, tuer) {
  for (const w of waende) { w.f = []; w.t = []; w.tuer = null; }
  if (tuer?.length && typeof tuer[0] === 'object') { for (const o of tuer) { const w = waende.find(w => { const u = o.x * w.tx + o.z * w.tz; return w.nx * Math.sin(o.yaw) + w.nz * Math.cos(o.yaw) > 0.97 && Math.abs(o.x * w.nx + o.z * w.nz - w.d) < 0.25 && u > w.u0 && u < w.u1; }); if (w) w.tuer ??= { ...o, u: o.x * w.tx + o.z * w.tz }; } tuer = null; }
  const zu = (o, yaw) => { const nx = Math.sin(yaw), nz = Math.cos(yaw); return waende.find(w => { const u = o.x * w.tx + o.z * w.tz; return w.nx * nx + w.nz * nz > 0.97 && Math.abs(o.x * w.nx + o.z * w.nz - w.d) < 0.25 && u > w.u0 - 0.1 && u < w.u1 + 0.1; }); };
  for (const [l, k] of [[fenster, 'f'], [tore, 't']]) for (const o of l) { const w = zu(o, o.yaw); if (w) w[k].push({ ...o, u: o.x * w.tx + o.z * w.tz }); }
  if (tuer) { const o = { x: tuer[0], y: tuer[1], z: tuer[2] }, w = zu(o, Math.atan2(tuer[3], tuer[4])); if (w) w.tuer = { ...o, u: o.x * w.tx + o.z * w.tz }; }
  return waende;
}
// Fensterachsen einer Wand: [{ u, b, f: [Fenster von unten nach oben] }]
export function achsen(w) {
  const aus = [];
  for (const f of [...w.f].filter(f => !f.klein).sort((a, b) => a.u - b.u || a.y - b.y)) { const s = aus.find(s => Math.abs(s.u - f.u) < 0.35); if (s) s.f.push(f); else aus.push({ u: f.u, b: f.b, f: [f] }); }
  for (const s of aus) s.f.sort((a, b) => a.y - b.y);
  return aus;
}
const schneidet = (r, l, rand = 0) => l.some(q => r.u0 < q.u1 + rand && r.u1 > q.u0 - rand && r.y0 < q.y1 + rand && r.y1 > q.y0 - rand);
const belegt = w => [...w.f.map(f => ({ u0: f.u - f.b / 2, u1: f.u + f.b / 2, y0: f.y, y1: f.y + f.h })), ...w.t.map(t => ({ u0: t.u - t.b / 2, u1: t.u + t.b / 2, y0: t.y, y1: t.y + t.h })), ...(w.tuer ? [{ u0: w.tuer.u - 0.6, u1: w.tuer.u + 0.6, y0: w.tuer.y, y1: w.tuer.y + 2.2 }] : [])];

// → Teile { art, w, u0, u1, y0, y1, … } eines Wohnblocks
// begehbar: bis BALKON.betretbar m über der Haustür nur flache Geländer und keine Rollläden; bebaut(x, z): steht dort ein (anderes) Haus?; laeden: [{ x, z }] Schilder und Schaufenster bleiben frei
export function blockPlan(z, waende, { begehbar = false, bebaut = () => false, laeden = [], krim = false } = {}) {
  const aus = [], farbe = FARBEN[Math.floor(z.z(3) * FARBEN.length)], felder = !krim && !z.echt && z.z(4) < 0.55, alleGesimse = z.z(5) < 0.6, rollo = [[236, 235, 230], [168, 170, 172], [206, 194, 168]][Math.floor(z.z(6) * 3)];
  const ladenNah = (w, u) => laeden.some(l => Math.abs(l.x * w.nx + l.z * w.nz - w.d) < 9 && Math.abs(l.x * w.tx + l.z * w.tz - u) < 5);
  const grenze = begehbar ? (waende.find(w => w.tuer)?.tuer.y ?? z.h.tuer?.[1] ?? z.h.zg) + BALKON.betretbar : -Infinity;   // Fenster darunter bleiben frei
  waende.forEach((w, wi) => {
    if (!w.f.length) return; const A = w.achsen = achsen(w), reihen = [];
    for (const s of A) for (let i = 1; i < s.f.length; i++) {
      const a = s.f[i - 1], b = s.f[i], luecke = b.y - a.y - a.h; if (luecke < 0.7 || luecke > 2) continue;
      if (felder && a.b > 0.9) aus.push({ art: 'feld', w, u0: s.u - a.b / 2, u1: s.u + a.b / 2, y0: a.y + a.h, y1: b.y - 0.05, farbe });
      const y = b.y - BRUESTUNG; let r = reihen.find(r => Math.abs(r.y - y) < 0.12); if (!r) reihen.push(r = { y, u0: Infinity, u1: -Infinity }); r.u0 = Math.min(r.u0, s.u); r.u1 = Math.max(r.u1, s.u);
    }
    reihen.sort((a, b) => a.y - b.y);
    if (!felder && !krim) (alleGesimse ? reihen : reihen.slice(0, 1)).forEach(r => {   // bis zur Hausecke, wenn das letzte Fenster nahe daran liegt
      const u0 = r.u0 - w.u0 < 3.5 ? w.u0 - 0.04 : r.u0 - 1, u1 = w.u1 - r.u1 < 3.5 ? w.u1 + 0.04 : r.u1 + 1; aus.push({ art: 'gesims', w, u0, u1, y0: r.y - 0.12, y1: r.y + 0.04 });
    });
  });
  // Balkone: an der Wand mit den meisten Achsen (Türseite nur, wenn es keine andere gibt), dazu manchmal an der zweiten
  if (!z.h.balkon && (krim ? !istAmt(z.h) : z.z(7) < 0.85)) {
    const wahl = waende.filter(w => (w.achsen?.length ?? 0) >= 2).sort((a, b) => (b.achsen.length - (b.tuer ? 3 : 0)) - (a.achsen.length - (a.tuer ? 3 : 0))).slice(0, z.z(8) < (krim ? 0.8 : 0.5) ? 2 : 1), gel = Math.floor(z.z(9) * 3); let nummer = 0;
    for (const w of wahl) {
      const A = w.achsen; let i = z.z(10) < 0.5 || A.length < 4 ? 0 : 1;
      while (i < A.length) {
        const p = A[i], q = A[i + 1], zwei = q && q.u + q.b / 2 - (p.u - p.b / 2) + 2 * BALKON.rand <= BALKON.breitMax, u0 = Math.max(w.u0 + 0.1, p.u - p.b / 2 - (zwei ? BALKON.rand : 1.1)), u1 = Math.min(w.u1 - 0.1, (zwei ? q : p).u + (zwei ? q : p).b / 2 + BALKON.rand);
        const um = (u0 + u1) / 2, frei = [u0, um, u1].every(u => [0.8, BALKON.frei].every(d => !bebaut(w.tx * u + w.nx * (w.d + d), w.tz * u + w.nz * (w.d + d)))), tuerDrunter = w.tuer && w.tuer.u > u0 - 1 && w.tuer.u < u1 + 1;
        if (u1 - u0 > 1.9 && frei && !tuerDrunter && !ladenNah(w, um)) for (const f of p.f.slice(1)) {
          const g = zwei ? q.f.find(g => Math.abs(g.y - f.y) < 0.3) : f; if (!g || f.y - p.f[0].y < 2.2) continue;
          const y = Math.min(f.y, g.y) - BRUESTUNG, flach = f.y < grenze; const kb = krim ? krimBalkon(z.nr, nummer++) : null;
          aus.push({ art: kb ? 'kbalkon' : 'balkon', w, u0, u1, y0: y, y1: y + (flach ? BALKON.flachHoch : BALKON.hoch), tief: flach ? BALKON.flach : kb ? kb.tief : BALKON.tief, flach, kb, oben: Math.min(y + 2.62, w.traufe - 0.15), gelaender: gel, farbe: kb ? blockFarbe(z) : farbe, tuer: { u: f.u, b: f.b, y1: f.y } });
        }
        i += zwei ? 3 : 2;
      }
    }
  }
  const balkone = aus.filter(t => t.art === 'balkon' || t.art === 'kbalkon');
  if (balkone.length) for (let i = aus.length - 1; i >= 0; i--) { const t = aus[i]; if (t.art === 'feld' && balkone.some(b => b.w === t.w && t.u0 < b.u1 && t.u1 > b.u0)) aus.splice(i, 1); }   // hinter dem Geländer kein Feld
  waende.forEach((w, wi) => w.f.forEach((f, i) => {
    if (krim) {   // statt Rollläden: hier und da eine Klimaanlage unter dem Fenster oder eine Schüssel daneben, nie vor einer Scheibe
      const r = hash01(z.nr * 64 + wi, i, SAAT + 6), hinter = balkone.some(b => b.w === w && f.u + f.b / 2 > b.u0 && f.u - f.b / 2 < b.u1); if (f.klein || hinter || r > 0.13) return;
      aus.push(r < 0.09 ? { art: 'klima', w, u0: f.u - 0.4, u1: f.u + 0.4, y0: f.y - 0.72, y1: f.y - 0.18 } : { art: 'schuessel', w, u0: f.u + f.b / 2 + 0.12, u1: f.u + f.b / 2 + 0.82, y0: f.y + 0.1, y1: f.y + 0.8 }); return;
    }
    if (f.klein || f.h < 1 || f.y < grenze) return; const r = hash01(z.nr * 64 + wi, i, SAAT + 1); if (r < 0.4) return;
    aus.push({ art: 'rollladen', w, u0: f.u - f.b / 2, u1: f.u + f.b / 2, y1: f.y + f.h, y0: f.y + f.h * (1 - (r < 0.62 ? 0.14 : r < 0.84 ? 0.28 : 0.44)), farbe: rollo });   // nie tiefer als knapp zur Hälfte: man soll sehen, wer am Fenster steht
  }));
  const wt = waende.find(w => w.tuer); if (wt) aus.push({ art: 'eingang', w: wt, u0: wt.tuer.u - 0.85, u1: wt.tuer.u + 0.85, y0: wt.tuer.y, y1: wt.tuer.y + 2.45, farbe, kasten: !schneidet({ u0: wt.tuer.u + 0.95, u1: wt.tuer.u + 1.75, y0: wt.tuer.y + 0.9, y1: wt.tuer.y + 1.6 }, belegt(wt)) });
  return aus;
}

// → Teile einer Halle
export function hallenPlan(z, waende, _ = {}) {
  const aus = [], farbe = AKZENT[Math.floor(hallenWert(z) / 10)]; let nummer = 0, schild = null;
  for (const w of waende) {
    const voll = belegt(w), L = w.u1 - w.u0, unten = w.y0, oben = Math.min(w.traufe, w.yMax) - 0.1;
    for (const t of [...w.t].sort((a, b) => a.u - b.u)) {
      const r = { u0: t.u - t.b / 2, u1: t.u + t.b / 2, y0: t.y, y1: t.y + t.h }, kasten = t.y + t.h + 0.55 < oben; nummer++;
      aus.push({ art: 'tor', w, ...r, farbe, kasten, nummer: nummer <= 8 ? nummer : 0, schutz: t.b > 2.4 ? [t.u - t.b / 2 - 0.36, t.u + t.b / 2 + 0.36].filter(u => !w.tuer || Math.abs(u - w.tuer.u) > 0.95) : [], rahmen: [-1, 1].map(s => w.tuer && Math.abs(t.u + s * (t.b / 2 + 0.1) - w.tuer.u) < 0.7 ? 0.06 : 0.2), lampe: t.y + t.h + 1.1 < oben });
      voll.push({ u0: r.u0 - 0.5, u1: r.u1 + 0.5, y0: r.y0, y1: r.y1 + (kasten ? 1 : 0.25) });
    }
    if (w.tuer) { aus.push({ art: 'htuer', w, u0: w.tuer.u - 0.9, u1: w.tuer.u + 0.9, y0: w.tuer.y, y1: w.tuer.y + 2.5, farbe, dach: !w.t.some(t => Math.abs(t.u - w.tuer.u) < t.b / 2 + 0.95) }); voll.push({ u0: w.tuer.u - 0.9, u1: w.tuer.u + 0.9, y0: w.tuer.y, y1: w.tuer.y + 2.7 }); }
    // Fensterband: Nachbarfenster gleicher Höhe werden zu einem Band verbunden
    const f = [...w.f].sort((a, b) => a.u - b.u); let band = null; const schluss = () => { if (band && band.felder.length) { aus.push(band); voll.push({ u0: band.u0, u1: band.u1, y0: band.y0 - 0.1, y1: band.y1 + 0.1 }); } band = null; };
    f.forEach((b, i) => {
      const a = f[i - 1], lu = a ? { u0: a.u + a.b / 2, u1: b.u - b.b / 2, y0: b.y, y1: b.y + b.h } : null;
      if (band && Math.abs(a.y - b.y) < 0.05 && Math.abs(a.h - b.h) < 0.05 && lu.u1 - lu.u0 < 6 && lu.u1 > lu.u0 && !schneidet({ ...lu, u0: lu.u0 + 0.05, u1: lu.u1 - 0.05 }, voll)) { band.felder.push([lu.u0, lu.u1]); band.u1 = b.u + b.b / 2; }
      else { schluss(); band = { art: 'band', w, u0: b.u - b.b / 2, u1: b.u + b.b / 2, y0: b.y, y1: b.y + b.h, felder: [] }; }
    });
    schluss();
    // Schild: auf der Torseite, über allem, so groß wie Platz ist
    if (!schild && w.t.length && L > 7) {
      const mu = w.t.reduce((s, t) => s + t.u, 0) / w.t.length;
      suche: for (const hoch of [1.1, 0.85, 0.62]) { const breit = hoch * 6.2; if (breit > L - 1) continue;
        for (const y1 of [oben - 0.75, oben - 1.2, oben - 1.8, oben - 2.6]) for (let k = 0; k < 40; k++) { const u = mu + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.8, r = { u0: u - breit / 2, u1: u + breit / 2, y0: y1 - hoch, y1 }; if (r.u0 < w.u0 + 0.4 || r.u1 > w.u1 - 0.4 || r.y0 < unten + 2.4 || schneidet(r, voll, 0.12)) continue; schild = { art: 'schild', w, ...r, farbe, text: Math.floor(z.z(11) * FIRMEN.length) }; aus.push(schild); voll.push(r); break suche; } }
    }
    if (L > 9 && oben - unten > 2) for (const u of [w.u0 + 0.45, w.u1 - 0.45]) { const r = { u0: u - 0.07, u1: u + 0.07, y0: unten, y1: oben }; if (!schneidet(r, voll, 0.05)) { aus.push({ art: 'rohr', w, ...r }); voll.push(r); } }
    if (L > 6 && oben - unten > 2.6) for (let i = 0; i < Math.min(4, Math.floor(L / 9) + 1); i++) {   // Lüftungsgitter und Schaltkästen
      const u = w.u0 + 1 + (L - 2) * hash01(z.nr * 64 + i, Math.round(w.d), SAAT + 2), kasten = hash01(z.nr * 64 + i, Math.round(w.d), SAAT + 3) < 0.3, y = unten + (kasten ? 0.9 : 1.6 + 1.2 * hash01(i, z.nr, SAAT + 4)), r = { u0: u - (kasten ? 0.25 : 0.4), u1: u + (kasten ? 0.25 : 0.4), y0: y, y1: y + (kasten ? 0.7 : 0.55) };
      if (r.y1 < oben - 0.8 && !schneidet(r, voll, 0.25)) { aus.push({ art: kasten ? 'kasten' : 'gitter', w, ...r }); voll.push(r); }
    }
  }
  return aus;
}

// ---- 17.12. Wohn- und Reihenhäuser (Gregor „ja“ zu A und B): Läden am Fensterrahmen, abgesetzter Sockel, Regenrohre, Fensterfaschen, Rollladenkästen, Briefkasten, Hausnummer
// laeden, fenster: flache Felder aus welt/haeuser_inst.bin ({ a, st, n }). Die Läden hingen 21 cm neben dem Fenster – hier rücken sie an den Rahmen, jeder halb so breit wie das Fenster und genau so hoch
export const LADEN_LUFT = 0.02;
export function laedenAnsetzen(laeden, fenster) {
  const f = fenster, l = laeden, R = new Raster(4); let n = 0;
  for (let i = 0; i < f.n; i++) if (!f.a[i * f.st + 9]) R.punkt(f.a[i * f.st], f.a[i * f.st + 2], i * f.st);
  for (let i = 0; i < l.n; i++) {
    const o = i * l.st, x = l.a[o], y = l.a[o + 1], z = l.a[o + 2], yaw = l.a[o + 3], rx = Math.cos(yaw), rz = -Math.sin(yaw); let best = -1, bd = 1.6;
    for (const q of R.bereich(x - 1.6, z - 1.6, x + 1.6, z + 1.6)) { if (Math.cos(f.a[q + 3] - yaw) < 0.99 || Math.abs(f.a[q + 1] - y) > 0.4) continue; const d = Math.hypot(f.a[q] - x, f.a[q + 2] - z); if (d < bd) { bd = d; best = q; } }
    if (best < 0) continue;
    const u = (x - f.a[best]) * rx + (z - f.a[best + 2]) * rz, b = f.a[best + 4], breit = b / 2, neu = Math.sign(u) * (b / 2 + LADEN_LUFT + breit / 2); if (Math.abs(u) < b / 2) continue;
    l.a[o] = f.a[best] + rx * neu; l.a[o + 1] = f.a[best + 1]; l.a[o + 2] = f.a[best + 2] + rz * neu; l.a[o + 4] = breit; l.a[o + 5] = f.a[best + 5]; n++;
  }
  return n;
}

export const SOCKEL = { hoch: 0.56, tief: 0.035 }, ROHR = { r: 0.045, d: 0.1 };
export const SOCKELFARBEN = { alt: [[112, 109, 102], [124, 114, 101], [96, 95, 94]], neu: [[58, 60, 63], [74, 74, 73], [112, 112, 108]] };
// → Teile eines Wohnhauses. klappen: hat Fensterläden; begehbar: Rollläden nur als Kasten (kein Schütze verdeckt); zugaenge(w) → [[u0, u1]] weitere Türen; rinne(w, u) → { y, d } Dachrinne über der Wand oder null;
// stil(w) → { alter 0–2, klinker 0–2 }; lampe: Seite der Außenlampe (gemeinsam/eingang.mjs) ±1 | 0
export function hausPlan(z, waende, { klappen = false, begehbar = false, bebaut = () => false, zugaenge = () => [], rinne = () => null, stil = () => ({ alter: 1, klinker: 0 }), lampe = 0, krim = false } = {}) {
  const aus = [], zg = z.h.zg, fasche = krim ? z.z(12) < 0.7 : !klappen && z.z(12) < 0.55, rollo = !krim && !klappen && z.z(13) < 0.6, rolloF = [[236, 235, 230], [168, 170, 172], [206, 194, 168]][Math.floor(z.z(6) * 3)];
  const frei = (w, u, d = 0.3) => !bebaut(w.tx * u + w.nx * (w.d + d), w.tz * u + w.nz * (w.d + d));
  for (const w of waende) {
    const L = w.u1 - w.u0, putz = w.stoff === 0 || w.stoff === 3, st = stil(w), voll = belegt(w), zu = zugaenge(w); if (L < 0.7 || w.yMax - zg < 1.9 || w.y0 > zg + 0.4) continue;   // Stufen, Attiken und Gauben auslassen
    const y1 = zg + SOCKEL.hoch;
    if (putz && !st.klinker) {
      // freie Stücke zwischen Türen, Toren, tiefen Fenstern und angebauten Häusern
      const luecken = [...voll.filter(q => q.y0 < y1 + 0.02).map(q => [q.u0 - 0.02, q.u1 + 0.02]), ...zu], n = Math.max(1, Math.round(L / 0.8)); for (let i = 0; i < n; i++) { const a = w.u0 + L * i / n, b = w.u0 + L * (i + 1) / n; if (!frei(w, (a + b) / 2)) luecken.push([a - 0.01, b + 0.01]); }
      luecken.sort((a, b) => a[0] - b[0]); let u = w.u0; const stueck = (a, b) => { if (b - a > 0.12) aus.push({ art: 'sockel', w, u0: a === w.u0 ? a - SOCKEL.tief : a, u1: b === w.u1 ? b + SOCKEL.tief : b, y0: w.y0, y1, farbe: SOCKELFARBEN[st.alter > 1 ? 'neu' : 'alt'][Math.floor(z.z(14) * 3)], stein: st.alter < 2 && z.z(15) < 0.22 }); };
      for (const [a, b] of luecken) { if (a > u) stueck(u, Math.min(a, w.u1)); u = Math.max(u, b); } if (u < w.u1) stueck(u, w.u1);
    }
    // Regenrohr an den Enden einer Traufseite (kurze Wände: nur eines)
    if (L > 3) for (const u of L > 13 ? [w.u1 - 0.28, w.u0 + 0.28] : [z.z(16) < 0.5 ? w.u1 - 0.28 : w.u0 + 0.28]) {
      const r = rinne(w, u); if (!r || r.y < zg + 2 || !frei(w, u) || !frei(w, u, 0.8)) continue; const q = { u0: u - 0.07, u1: u + 0.07, y0: w.y0, y1: r.y };
      if (schneidet(q, voll, 0.04) || zu.some(([a, b]) => u > a - 0.1 && u < b + 0.1) || (klappen && w.f.some(f => Math.abs(f.u - u) < f.b + 0.12))) continue; aus.push({ art: 'fallrohr', w, u, ...q, yr: r.y, dr: r.d, farbe: st.alter > 1 ? [172, 176, 179] : [[146, 151, 155], [120, 84, 62]][Math.floor(z.z(17) * 2)] });
    }
    for (const f of w.f) {
      if (fasche && putz) aus.push({ art: 'fasche', w, u0: f.u - f.b / 2, u1: f.u + f.b / 2, y0: f.y, y1: f.y + f.h });
      if (rollo && !f.klein && f.h > 1) { const t = begehbar ? 0.14 : [0.14, 0.14, 0.3, 0.44][Math.floor(hash01(z.nr * 64 + Math.round(f.u * 10), Math.round(f.y * 10), SAAT + 5) * 4)]; aus.push({ art: 'rollladen', w, u0: f.u - f.b / 2, u1: f.u + f.b / 2, y1: f.y + f.h, y0: f.y + f.h * (1 - t), farbe: rolloF }); }
    }
    if (w.tuer) {   // Briefkasten und Klingel gegenüber der Lampe, Hausnummer auf der Lampenseite
      const t = w.tuer, s = lampe || (z.z(18) < 0.5 ? 1 : -1), platz = (u, b, y0, y1) => { const q = { u0: u - b / 2, u1: u + b / 2, y0: t.y + y0, y1: t.y + y1 }; return q.u0 > w.u0 + 0.05 && q.u1 < w.u1 - 0.05 && !schneidet(q, voll.filter(v => v.u0 !== t.u - 0.6), klappen ? 0.6 : 0.05) ? q : null; };
      for (const k of [-s, s]) { const q = platz(t.u + k * 1.0, 0.36, 1.05, 1.42); if (q) { aus.push({ art: 'brief', w, ...q, farbe: [[70, 74, 78], [196, 199, 201], [60, 92, 70], [150, 44, 40]][Math.floor(z.z(19) * 4)], klingel: t.u + k * 0.7 }); break; } }
      for (const k of [s, -s]) { const q = platz(t.u + k * 0.95, 0.3, 1.55, 1.77); if (q) { aus.push({ art: 'nummer', w, ...q, zahl: 1 + Math.floor(z.z(20) * 68) }); break; } }
    }
  }
  return aus;
}
