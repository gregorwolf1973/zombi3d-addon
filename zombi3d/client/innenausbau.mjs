// 17.12. Innenausbau der begehbaren Wohnhäuser: Fußleisten, Türzargen, Fensterbänke, Heizkörper, Vorhänge, Lichtschalter und Steckdosen – vorher standen die Möbel vor kahlen Wänden.
// Reine Funktion Plan → eine Geometrie je Haus (Farben je Eckpunkt, ein Zeichenaufruf). Nur Optik: keine Kollision, alles liegt höchstens 12 cm vor der Wand.
import { Puffer } from './innengeometrie.mjs';
import { RAUM_HOEHE } from '../gemeinsam/innenplan.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { MOEBEL } from '../gemeinsam/moebelkatalog.mjs';
import { ZUSTAND_LOOK } from '../gemeinsam/innendeko.mjs';
import { mulberry32, hashText } from '../gemeinsam/zufall.mjs';

const LEISTEN = [[0.82, 0.81, 0.77], [0.8, 0.79, 0.76], [0.36, 0.22, 0.12], [0.5, 0.34, 0.19], [0.25, 0.15, 0.09]], STOFFE = [[0.62, 0.56, 0.44], [0.42, 0.16, 0.12], [0.3, 0.34, 0.2], [0.17, 0.25, 0.38], [0.5, 0.5, 0.49], [0.72, 0.7, 0.64], [0.5, 0.36, 0.14]];
const WEISS = [0.8, 0.8, 0.77], STAHL = [0.45, 0.46, 0.47], VORHANG_IN = new Set(['wohnzimmer', 'schlafzimmer', 'kinderzimmer', 'wohnkueche']), HEIZUNG_NICHT = new Set(['kueche']);
const FLIESEN = [[[0.78, 0.79, 0.78], [0.16, 0.3, 0.42]], [[0.74, 0.7, 0.6], [0.42, 0.26, 0.14]], [[0.6, 0.7, 0.68], [0.74, 0.75, 0.73]], [[0.8, 0.8, 0.78], [0.28, 0.29, 0.3]], [[0.72, 0.6, 0.56], [0.5, 0.24, 0.22]]], KUECHE = new Set(['herd', 'spuele', 'kschrank']);   // [Grundfliese, Zierreihe]
export const AUSBAU_TIEFE = 0.125;   // m vor der Wand, mehr ragt nichts in den Raum
const HOCH = 0.075, DICK = 0.016, ZARGE = 0.075;

export const hatAusbau = plan => !(plan.gross || plan.halle || plan.lager || plan.rohbau || plan.kirche);

export function ausbauGeometrie(plan) {
  const P = new Puffer(); for (const g of [plan, plan.og]) if (g) geschoss(P, plan, g); return P.geo();
}

function geschoss(P, plan, g) {
  const rnd = mulberry32(hashText(plan.id + '#ausbau' + (g === plan ? '' : 'o'))), hausTon = LEISTEN[Math.floor(mulberry32(hashText(plan.id + '#leiste'))() * LEISTEN.length)];
  const L = ZUSTAND_LOOK[plan.zustand] ?? ZUSTAND_LOOK.bewohnt, verbrannt = plan.zustand === 'ausgebrannt', hell = verbrannt ? 0.3 : 0.35 + 0.65 * L.wand, yf = g.yf + 0.004, ton = (c, k = 1) => c.map((v, i) => v * hell * k * L.ton[i]);
  const raum = (x, z) => g.raeume.findIndex(r => r.polys.some(pg => imPolygon(pg, x, z)));
  const moebel = g.moebel.map(m => { const k = MOEBEL[m.art]; return !k || k.flach || k.deko ? null : { x: m.x, z: m.z, c: Math.cos(m.w), s: Math.sin(m.w), b: k.b / 2 + 0.04, t: (m.u ? k.h : k.t) / 2 + 0.04, h: (m.y ?? 0) + (m.u ? k.t : k.h) }; }).filter(Boolean);
  const steht = (x, z, ab) => moebel.some(m => { const dx = x - m.x, dz = z - m.z; return m.h > ab && Math.abs(dx * m.c - dz * m.s) < m.b && Math.abs(dx * m.s + dz * m.c) < m.t; });
  const platten = g.moebel.filter(m => KUECHE.has(m.art) && !m.u).map(m => { const k = MOEBEL[m.art]; return { x: m.x, z: m.z, c: Math.cos(m.w), s: Math.sin(m.w), b: k.b / 2 + 0.06, t: k.t / 2 + 0.25 }; }), platte = (x, z) => platten.some(m => { const dx = x - m.x, dz = z - m.z; return Math.abs(dx * m.c - dz * m.s) < m.b && Math.abs(dx * m.s + dz * m.c) < m.t; });
  const fliesenArt = Math.floor(mulberry32(hashText(plan.id + '#fliese'))() * FLIESEN.length);
  const imLoch = (x, z) => g.waende.some(w => w.loecher?.length && (() => { const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], l = Math.hypot(dx, dz), px = x - w.a[0], pz = z - w.a[1], u = (px * dx + pz * dz) / l; return Math.abs(px * dz - pz * dx) / l < 0.45 && [...w.loecher, ...(w.oe ?? []).filter(q => q[4] === 'loch' || q[4] === 'bresche')].some(q => u > q[0] - 0.1 && u < q[1] + 0.1); })());
  // Rahmen an der Wandfläche: o = Punkt auf der Fläche, t entlang, n in den Raum; Quader u0…u1 × y0…y1 × q0…q1 (Rückseite fehlt)
  const rahmen = (ox, oz, tx, tz, nx, nz) => {
    const pt = (u, y, q) => [ox + tx * u + nx * q, yf + y, oz + tz * u + nz * q], rechts = tx * nz - tz * nx > 0, uv = [0, 0];   // rechts: t, hoch und n bilden ein Rechtssystem
    const flaeche = (a, b, c, d, n, f) => { P.f = () => f; if (rechts) P.quad(a, b, c, d, n, uv, uv, uv, uv); else P.quad(b, a, d, c, n, uv, uv, uv, uv); };
    return { pt, flaeche, kasten(u0, u1, y0, y1, q0, q1, f, unten = false) {
      flaeche(pt(u0, y0, q1), pt(u1, y0, q1), pt(u1, y1, q1), pt(u0, y1, q1), [nx, 0, nz], f);
      flaeche(pt(u0, y1, q1), pt(u1, y1, q1), pt(u1, y1, q0), pt(u0, y1, q0), [0, 1, 0], f.map(v => v * 1.06));
      flaeche(pt(u1, y0, q1), pt(u1, y0, q0), pt(u1, y1, q0), pt(u1, y1, q1), [tx, 0, tz], f.map(v => v * 0.9)); flaeche(pt(u0, y0, q0), pt(u0, y0, q1), pt(u0, y1, q1), pt(u0, y1, q0), [-tx, 0, -tz], f.map(v => v * 0.9));
      if (unten) flaeche(pt(u0, y0, q0), pt(u1, y0, q0), pt(u1, y0, q1), pt(u0, y0, q1), [0, -1, 0], f.map(v => v * 0.7));
    } };
  };

  for (const w of g.waende) {
    const dx = w.b[0] - w.a[0], dz = w.b[1] - w.a[1], len = Math.hypot(dx, dz); if (len < 0.25) continue;
    const tx = dx / len, tz = dz / len, oe = [...(w.oe ?? [])].sort((a, b) => a[0] - b[0]), h = w.d / 2;
    for (const s of [1, -1]) {
      const nx = -tz * s, nz = tx * s, R = rahmen(w.a[0] + nx * h, w.a[1] + nz * h, tx, tz, nx, nz), vor = u => raum(w.a[0] + tx * u + nx * (h + 0.12), w.a[1] + tz * u + nz * (h + 0.12));
      // Fußleiste: überall, wo davor ein Raum liegt, außer in Türen und Wandlöchern
      const zu = oe.filter(o => o[2] < 0.09).map(o => [o[0] - (o[4] === 'tuer' ? ZARGE : 0), o[1] + (o[4] === 'tuer' ? ZARGE : 0)]), n = Math.max(1, Math.ceil(len / 0.15)); let ab = null;
      const imUmriss = u => imPolygon(plan.ring, w.a[0] + tx * u + nx * h, w.a[1] + tz * u + nz * h);
      const leiste = (a, b) => { while (a < b && !imUmriss(a)) a += 0.02; while (b > a && !imUmriss(b)) b -= 0.02; let u = a; for (const [o0, o1] of zu) { if (o1 <= u || o0 >= b) continue; if (o0 - u > 0.04) stueck(u, o0); u = Math.max(u, o1); } if (b - u > 0.04) stueck(u, b); };
      const stueck = (a, b) => { const f = ton(hausTon, 0.95); R.flaeche(R.pt(a, 0, DICK), R.pt(b, 0, DICK), R.pt(b, HOCH, DICK), R.pt(a, HOCH, DICK), [nx, 0, nz], f); R.flaeche(R.pt(a, HOCH, DICK), R.pt(b, HOCH, DICK), R.pt(b, HOCH + 0.006, 0), R.pt(a, HOCH + 0.006, 0), [0, 1, 0], f.map(v => v * 1.1)); };
      for (let i = 0; i <= n; i++) { const rv = i < n ? vor(len * (i + 0.5) / n) : -1, da = rv >= 0 && g.raeume[rv].typ !== 'bad'; if (da && ab === null) ab = len * i / n; if (!da && ab !== null) { leiste(ab, len * i / n); ab = null; } }
      // Türen: Zarge auf der Wand, schmale Laibung, Lichtschalter neben der Klinke
      for (const o of oe) {
        if (o[4] !== 'tuer' || o[2] > 0.05 || vor((o[0] + o[1]) / 2) < 0) continue; const mx = w.a[0] + tx * (o[0] + o[1]) / 2, mz = w.a[1] + tz * (o[0] + o[1]) / 2; if (imLoch(mx, mz)) continue;
        const f = ton(hausTon), [u0, u1, , y1] = o;
        R.kasten(u0 - ZARGE, u0, 0, y1 + ZARGE, 0, 0.022, f); R.kasten(u1, u1 + ZARGE, 0, y1 + ZARGE, 0, 0.022, f); R.kasten(u0, u1, y1, y1 + ZARGE, 0, 0.022, f, true);
        for (const [u, r] of [[u0 + 0.006, 1], [u1 - 0.006, -1]]) R.flaeche(...(r > 0 ? [R.pt(u, 0, 0.022), R.pt(u, 0, -h), R.pt(u, y1, -h), R.pt(u, y1, 0.022)] : [R.pt(u, 0, -h), R.pt(u, 0, 0.022), R.pt(u, y1, 0.022), R.pt(u, y1, -h)]), [tx * r, 0, tz * r], f.map(v => v * 0.85));
        const su = s > 0 ? u1 + 0.2 : u0 - 0.2; if (su > 0.1 && su < len - 0.1 && vor(su) >= 0 && !oe.some(q => q !== o && su > q[0] - 0.08 && su < q[1] + 0.08)) { R.kasten(su - 0.041, su + 0.041, 1.05, 1.132, 0, 0.011, ton(WEISS)); R.kasten(su - 0.026, su + 0.026, 1.065, 1.117, 0.011, 0.016, ton(WEISS, 0.9)); }
      }
      // Fliesen: Bad rundum bis 1,6 m (um die Dusche bis 2 m), Küche als Spiegel über der Arbeitsplatte; Fuge = dunkle Fläche dahinter
      const FL = 0.2, nf = Math.floor(len / FL + 0.5), db = len / Math.max(1, nf);
      for (let i = 0; i < nf; i++) {
        const um = (i + 0.5) * db, ri = vor(um); if (ri < 0 || !imUmriss(um)) continue; const typ = g.raeume[ri].typ, bad = typ === 'bad'; if (!bad && typ !== 'kueche' && typ !== 'wohnkueche') continue;
        const p = q => [w.a[0] + tx * um + nx * (h + q), w.a[1] + tz * um + nz * (h + q)], y0 = bad ? 0 : 0.9, y1 = bad ? (steht(...p(0.15), 1.8) ? 2 : 1.6) : 1.5; if (!bad && (!platte(...p(0.2)) || steht(...p(0.2), 1.6))) continue;
        const [grund, zier] = FLIESEN[fliesenArt]; let u0 = i * db, u1 = u0 + db; while (u0 < u1 && !imUmriss(u0)) u0 += 0.02; while (u1 > u0 && !imUmriss(u1)) u1 -= 0.02;
        const FUGE = ton([0.42, 0.41, 0.39]), sperr = oe.filter(o => o[1] > u0 + 0.01 && o[0] < u1 - 0.01);
        const fuge = (a, b, ya, yb) => R.flaeche(R.pt(a, ya, 0.004), R.pt(b, ya, 0.004), R.pt(b, yb, 0.004), R.pt(a, yb, 0.004), [nx, 0, nz], FUGE); if (!sperr.length) fuge(u0, u1, y0, y1);
        for (let y = y0, r = 0; y < y1 - 0.01; y += FL, r++) {
          let a = u0, b = u1, ya = y, yb = y + FL, weg = false; for (const o of sperr) { const rand = o[4] === 'tuer' ? ZARGE : 0; if (o[3] + rand <= ya + 0.005 || o[2] >= yb - 0.005) continue; if (o[2] > ya && o[0] <= u0 && o[1] >= u1) yb = o[2]; else if (o[0] - rand > a + 0.02 && o[1] >= b) b = o[0] - rand; else if (o[1] + rand < b - 0.02 && o[0] <= a) a = o[1] + rand; else weg = true; }
          if (weg || b - a < 0.02 || yb - ya < 0.02 || (verbrannt && rnd() < 0.3)) continue;   // ausgebrannt: ein Teil ist abgeplatzt
          const oben = y + FL >= y1 - 0.01, v = 0.94 + 0.1 * rnd(), fe = ton(bad && oben ? zier : grund, v), e = 0.003;
          if (sperr.length) fuge(a, b, ya, yb);
          R.flaeche(R.pt(a + e, ya + e, 0.008), R.pt(b - e, ya + e, 0.008), R.pt(b - e, yb - e, 0.008), R.pt(a + e, yb - e, 0.008), [nx, 0, nz], fe);
        }
      }
      // Steckdose
      if (len > 1.6 && rnd() < 0.6) { const u = len * (0.2 + 0.6 * rnd()); if (vor(u - 0.05) >= 0 && vor(u + 0.05) >= 0 && !oe.some(q => u > q[0] - 0.12 && u < q[1] + 0.12)) { R.kasten(u - 0.041, u + 0.041, 0.26, 0.342, 0, 0.012, ton(WEISS)); R.kasten(u - 0.02, u + 0.02, 0.281, 0.321, 0.012, 0.0125, ton(WEISS, 0.35)); } }
    }
  }

  // Fenster: f liegt 13 cm vor der inneren Wandfläche (gemeinsam/innenplan.mjs fensterListe), n zeigt in den Raum
  for (const f of g.fenster) {
    const fx = f.x - f.nx * 0.13, fz = f.z - f.nz * 0.13, tx = f.nz, tz = -f.nx, ri = raum(fx + f.nx * 0.3, fz + f.nz * 0.3), zufall = [rnd(), rnd(), rnd(), rnd()]; if (ri < 0 || imLoch(fx, fz)) continue;
    const R = rahmen(fx, fz, tx, tz, f.nx, f.nz), b = f.b / 2, typ = g.raeume[ri].typ, frei = (u, q, ab) => { const x = fx + tx * u + f.nx * q, z = fz + tz * u + f.nz * q; return raum(x, z) === ri && !steht(x, z, ab); };
    let l0 = -b - 0.05, l1 = b + 0.05; const drin = u => raum(fx + tx * u + f.nx * 0.06, fz + tz * u + f.nz * 0.06) >= 0; while (l0 < -0.1 && !drin(l0)) l0 += 0.03; while (l1 > 0.1 && !drin(l1)) l1 -= 0.03;   // in schmalen Vorsprüngen kürzer
    if (f.y0 > 0.4 && l1 - l0 > 0.3) R.kasten(l0, l1, f.y0 - 0.032, f.y0 + 0.004, -0.02, 0.11, ton(hausTon[0] > 0.6 ? WEISS : hausTon, 1.02), true);   // Fensterbank
    const hb = Math.min(b, 0.65), passt = f.y0 > 0.52 && !HEIZUNG_NICHT.has(typ) && [-hb, -hb / 2, 0, hb / 2, hb].every(u => frei(u, 0.07, 0.15));
    if (passt) {   // Gliederheizkörper: Sammelrohre oben und unten, Glieder, Anschluss zum Boden
      const o = Math.min(0.68, f.y0 - 0.07), c = ton(WEISS, 0.94), c2 = ton(WEISS, 0.7), n = Math.round(hb * 2 / 0.062), d = hb * 2 / n;
      R.kasten(-hb, hb, 0.13, o - 0.02, 0.035, 0.05, c2); for (let i = 0; i < n; i++) R.kasten(-hb + d * i + 0.007, -hb + d * (i + 1) - 0.007, 0.11, o, 0.03, 0.1, c);
      R.kasten(-hb - 0.035, -hb, 0.14, 0.17, 0.05, 0.08, c2); R.kasten(-hb - 0.05, -hb - 0.03, 0, 0.175, 0.055, 0.075, ton(STAHL)); R.kasten(hb, hb + 0.07, o - 0.07, o - 0.02, 0.045, 0.09, ton(WEISS, 0.85));
    }
    if (!VORHANG_IN.has(typ) || plan.zustand === 'verbarrikadiert') continue;
    const ys = Math.min(RAUM_HOEHE - 0.08, f.y1 + 0.14), weg = verbrannt ? 1 : plan.zustand === 'gepluendert' ? 0.45 : 0.08, stoff = ton(STOFFE[Math.floor(mulberry32(hashText(`${plan.id}#stoff${g === plan ? '' : 'o'}${ri}`))() * STOFFE.length)]);
    if (!frei(-b - 0.4, 0.08, 1.6) || !frei(b + 0.4, 0.08, 1.6)) continue;
    R.kasten(-b - 0.44, b + 0.44, ys - 0.012, ys + 0.012, 0.062, 0.086, ton(STAHL, 0.6), true); for (const u of [-b - 0.4, b + 0.4]) R.kasten(u - 0.012, u + 0.012, ys - 0.02, ys + 0.02, 0, 0.064, ton(STAHL, 0.6), true);
    for (const r of [-1, 1]) {
      if (zufall[r < 0 ? 0 : 1] < weg) continue; const lang = frei(r * (b + 0.12), 0.08, 0.1) && frei(r * (b + 0.34), 0.08, 0.1), yu = lang ? 0.035 : Math.max(0.3, f.y0 - 0.16), u0 = b - 0.02, breit = 0.38, N = 18, phase = zufall[2] * 6;
      const welle = (i, v) => { const w = phase + i / N * Math.PI * 9, a = 0.016 + 0.012 * v; return { u: r * (u0 + breit * (i / N) * (0.9 + 0.1 * v) + (1 - v) * 0.015), q: 0.076 + Math.sin(w) * a, s: Math.sin(w) }; };
      for (let i = 0; i < N; i++) for (const [v0, v1] of [[0, 0.5], [0.5, 1]]) {   // v: 0 oben … 1 unten
        const e = [[i, v1], [i + 1, v1], [i + 1, v0], [i, v0]].map(([k, v]) => { const p = welle(k, v), m = welle(k - 0.5, v), n = welle(k + 0.5, v), du = n.u - m.u, dq = n.q - m.q, l = Math.hypot(du, dq) || 1; return { p: R.pt(p.u, ys - 0.015 + (yu - ys + 0.015) * v, p.q), n: [(-dq * tx + du * f.nx) / l * r, 0, (-dq * tz + du * f.nz) / l * r], f: stoff.map(c => c * (0.72 + 0.3 * p.s)) }; });
        for (const [A, B, C] of [[e[0], e[1], e[2]], [e[0], e[2], e[3]]]) for (const vorn of [true, false]) {
          const kx = (B.p[1] - A.p[1]) * (C.p[2] - A.p[2]) - (B.p[2] - A.p[2]) * (C.p[1] - A.p[1]), kz = (B.p[0] - A.p[0]) * (C.p[1] - A.p[1]) - (B.p[1] - A.p[1]) * (C.p[0] - A.p[0]), richtig = (kx * f.nx + kz * f.nz > 0) === vorn;
          for (const T of richtig ? [A, B, C] : [A, C, B]) { P.p.push(...T.p); P.n.push(...(vorn ? T.n : T.n.map(c => -c))); P.uv.push(0, 0); P.c.push(...T.f); }
        }
      }
    }
  }
  P.f = null;
}
