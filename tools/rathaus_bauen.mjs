// 16.12. Rathaus nach Gregors Bildern: schneidet die Wände des Rathauses neu (Öffnungen nach gemeinsam/rathaus.mjs), versetzt/ergänzt die Fenster in haeuser_inst.bin, entfernt das Rolltor im
// Giebel und färbt das Dach (rote Ziegel, dunkler Turmhelm). Nach haeuser.py und wandluecken_schliessen.mjs ausführen; ein zweiter Lauf ändert nichts. Aufruf: node tools/rathaus_bauen.mjs
import fs from 'node:fs'; import path from 'node:path'; import { binLesen, instanzenVon } from '../zombi3d/gemeinsam/binaer.mjs'; import { RATHAUS, RH_MITTE, rathausFenster } from '../zombi3d/gemeinsam/rathaus.mjs'; import { amUmriss } from '../zombi3d/gemeinsam/sonderhaeuser.mjs';
export const ROT = [142, 84, 66], HELM = [78, 72, 70], TIEF = 0.15, TRAUFE = 10.11, GIEBEL = [-391.8, 542.75], STOSS = [[-392.995, 542.05], [-390.635, 543.465]], LAIBUNG = [222, 219, 208];
const W = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/welt'), ab = f => new Uint8Array(fs.readFileSync(f)).buffer;

function packen(bin, felder) {
  const kopf = {}, teile = []; let off = 0;
  for (const [k, [typ, , , ...rest]] of Object.entries(bin.kopf)) { const A = felder[k] ?? bin.feld(k), b = Buffer.from(A.buffer, A.byteOffset, A.byteLength), pad = (4 - b.length % 4) % 4; kopf[k] = [typ, off, b.length, ...rest]; teile.push(b, Buffer.alloc(pad)); off += b.length + pad; }
  let hj = Buffer.from(JSON.stringify(kopf)); hj = Buffer.concat([hj, Buffer.alloc((4 - hj.length % 4) % 4, 32)]); const l = Buffer.alloc(4); l.writeUInt32LE(hj.length); return Buffer.concat([l, hj, ...teile]);
}
const imRing = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

// Wände: Dreiecke je LoD2-Wand (gleiches wand_ex, gleiche Ebene) → Umriss oben/unten je Streifen → neu aus Streifen mit Öffnungen
export function waendeNeu(bin, ring, fenster) {
  const F = Object.fromEntries(['pos', 'nrm', 'uv', 'col', 'ex', 'idx'].map(k => [k, bin.feld('wand_' + k)])), gruppen = new Map(), weg = new Set(), X = ring.map(p => p[0]), Z = ring.map(p => p[1]), box = [Math.min(...X) - 1, Math.max(...X) + 1, Math.min(...Z) - 1, Math.max(...Z) + 1];
  for (let t = 0; t < F.idx.length; t += 3) {
    const v = [0, 1, 2].map(i => F.idx[t + i]), cx = v.reduce((s, i) => s + F.pos[i * 3], 0) / 3, cz = v.reduce((s, i) => s + F.pos[i * 3 + 2], 0) / 3;
    if (cx < box[0] || cx > box[1] || cz < box[2] || cz > box[3] || !(amUmriss(ring, cx, cz, 0.3) || imRing(ring, cx, cz) || amUmriss(ring, cx, cz, 1.6))) continue;
    const e = v[0] * 4, key = [F.ex[e], F.ex[e + 1], F.ex[e + 2]].map(q => q.toFixed(2)).join(); (gruppen.get(key) ?? gruppen.set(key, []).get(key)).push({ t, v, flag: F.ex[e + 3] });
  }
  const neu = { pos: [], nrm: [], uv: [], col: [], ex: [], idx: [] }; let gesetzt = 0; const offen = new Set(fenster);
  // gleiche Maße an zwei Wänden: nach Ebene trennen
  const flaechen = [];
  for (const g of gruppen.values()) {
    const wand = g.filter(q => Math.abs(q.flag) < 0.5 && Math.abs(F.nrm[q.v[0] * 3 + 1]) < 10), je = new Map();
    for (const q of wand) { const i = q.v[0], n = [F.nrm[i * 3] / 127, F.nrm[i * 3 + 2] / 127], l = Math.hypot(...n); n[0] /= l; n[1] /= l; const d = n[0] * F.pos[i * 3] + n[1] * F.pos[i * 3 + 2], k = [...je.keys()].find(k => k.n[0] * n[0] + k.n[1] * n[1] > 0.99 && Math.abs(k.d - d) < 0.12) ?? { n, d }; (je.get(k) ?? je.set(k, []).get(k)).push(q); }
    for (const [E, t] of je) flaechen.push({ ...E, t, rest: g.filter(q => Math.abs(q.flag) >= 0.5 || Math.abs(F.nrm[q.v[0] * 3 + 1]) >= 10) });
  }
  for (const f of flaechen) {
    const ecken = [...new Set(f.t.flatMap(q => q.v))].map(i => ({ u: F.uv[i * 2], x: F.pos[i * 3], y: F.pos[i * 3 + 1], z: F.pos[i * 3 + 2], i })).sort((a, b) => a.u - b.u), a = ecken[0], b = ecken.at(-1), du = b.u - a.u; if (du < 0.3) continue;
    { const l = Math.hypot(b.x - a.x, b.z - a.z), m = [(b.z - a.z) / l, -(b.x - a.x) / l], sg = m[0] * f.n[0] + m[1] * f.n[1] < 0 ? -1 : 1; f.n = m.map(v => v * sg); f.d = f.n[0] * a.x + f.n[1] * a.z; }   // die gespeicherten Normalen sind auf 1/127 gerundet
    const X = u => a.x + (b.x - a.x) * (u - a.u) / du, Zz = u => a.z + (b.z - a.z) * (u - a.u) / du, U = (x, z) => a.u + ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / (du * du) * du;
    const rund = u => Math.round(u * 1e4) / 1e4, hier = [...offen].filter(w => { const u = U(w.x, w.z), q = Math.hypot(X(u) - w.x, Zz(u) - w.z); return w.nx * f.n[0] + w.nz * f.n[1] > 0.97 && q < 0.15 && u - w.b / 2 > a.u + 0.02 && u + w.b / 2 < b.u - 0.02; });
    const laib = f.rest.filter(q => { const x = q.v.reduce((s, i) => s + F.pos[i * 3], 0) / 3, z = q.v.reduce((s, i) => s + F.pos[i * 3 + 2], 0) / 3, d = f.n[0] * x + f.n[1] * z - f.d, u = U(x, z); return d < 0.02 && d > -0.3 && u > a.u - 0.1 && u < b.u + 0.1; });
    if (!hier.length && !laib.length) continue;
    const spann = (u, oben) => { let m = oben ? -Infinity : Infinity; for (const q of f.t) for (let i = 0; i < 3; i++) { const p = q.v[i], r = q.v[(i + 1) % 3], u0 = F.uv[p * 2], u1 = F.uv[r * 2]; if (Math.min(u0, u1) > u || Math.max(u0, u1) < u || Math.abs(u1 - u0) < 1e-5) continue; const y = F.pos[p * 3 + 1] + (F.pos[r * 3 + 1] - F.pos[p * 3 + 1]) * (u - u0) / (u1 - u0); m = oben ? Math.max(m, y) : Math.min(m, y); } return m; };
    const L = hier.map(w => { const u = U(w.x, w.z); return { w, u0: rund(u - w.b / 2), u1: rund(u + w.b / 2), y0: w.y, y1: w.y + w.h }; });
    const S = [...new Set([...ecken.map(e => rund(e.u)), ...L.flatMap(l => [l.u0, l.u1])])].sort((p, q) => p - q), zg = a.y - F.uv[a.i * 2 + 1], col = [...F.col.subarray(a.i * 3, a.i * 3 + 3)], ex = [...F.ex.subarray(a.i * 4, a.i * 4 + 4)];
    // Südgiebel: drei Wandstücke (links, über dem Vorbau, rechts) – an den Stößen keine dunkle Eckenschattierung, überall dieselbe Traufe
    if (hier.some(w => w.giebel)) { const mitte = hier.some(w => w.s === RH_MITTE), E = ecken; ex[2] = TRAUFE; const naheB = Math.hypot(b.x - GIEBEL[0], b.z - GIEBEL[1]) < Math.hypot(a.x - GIEBEL[0], a.z - GIEBEL[1]); if (mitte || !naheB) ex[0] = E[0].u - 50 - (mitte ? 1 : 0); if (mitte || naheB) ex[1] = E.at(-1).u + 50 + (mitte ? 1 : 0); }
    const viereck = (p, n, uv, c, e) => {   // p: 4 Ecken im Umlauf
      const g = neu.pos.length / 3; p.forEach((q, i) => { neu.pos.push(...q); neu.nrm.push(...n.map(v => Math.round(v * 127))); neu.uv.push(...uv[i]); neu.col.push(...c); neu.ex.push(...e); });
      for (const [i, j, k] of [[0, 1, 2], [0, 2, 3]]) { const e1 = p[j].map((v, h) => v - p[i][h]), e2 = p[k].map((v, h) => v - p[i][h]), kr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; if (Math.hypot(...kr) < 1e-7) continue; neu.idx.push(...(kr[0] * n[0] + kr[1] * n[1] + kr[2] * n[2] >= 0 ? [i, j, k] : [i, k, j]).map(v => g + v)); }
    };
    const n = [f.n[0], 0, f.n[1]];
    for (let i = 0; i + 1 < S.length; i++) {
      const u0 = S[i], u1 = S[i + 1]; if (u1 - u0 < 1e-3) continue; const e = Math.min(5e-4, (u1 - u0) / 4), gerade = oben => { const ya = spann(u0 + e, oben), yb = spann(u1 - e, oben), st = (yb - ya) / (u1 - u0 - 2 * e); return [ya - st * e, yb + st * e]; }, un = gerade(false), ob = gerade(true);
      if (![...un, ...ob].every(Number.isFinite)) throw new Error('Wandprofil offen bei ' + X(u0).toFixed(1) + '/' + Zz(u0).toFixed(1));
      let von = un; const teil = bis => { if (bis[0] - von[0] < 1e-3 && bis[1] - von[1] < 1e-3) return; viereck([[X(u0), von[0], Zz(u0)], [X(u1), von[1], Zz(u1)], [X(u1), bis[1], Zz(u1)], [X(u0), bis[0], Zz(u0)]], n, [[u0, von[0] - zg], [u1, von[1] - zg], [u1, bis[1] - zg], [u0, bis[0] - zg]], col, ex); };
      for (const l of L.filter(l => l.u0 <= u0 + 1e-3 && l.u1 >= u1 - 1e-3).sort((p, q) => p.y0 - q.y0)) { if (l.y1 > Math.min(...ob) - 0.1 || l.y0 < Math.max(...un) + 0.1) throw new Error('Fenster ragt über die Wand: Kante ' + l.w.k + ' s ' + l.w.s.toFixed(1) + ' y ' + l.y0); teil([l.y0, l.y0]); von = [l.y1, l.y1]; }
      teil(ob);
    }
    const exL = [ex[0], ex[1], ex[2], 10], hin = (u, y) => [X(u) - f.n[0] * TIEF, y, Zz(u) - f.n[1] * TIEF], vor = (u, y) => [X(u), y, Zz(u)], r = [(X(b.u) - X(a.u)) / Math.hypot(b.x - a.x, b.z - a.z), 0, (Zz(b.u) - Zz(a.u)) / Math.hypot(b.x - a.x, b.z - a.z)];
    for (const l of L) {
      offen.delete(l.w); gesetzt++; const v0 = l.y0 - zg, v1 = l.y1 - zg;
      viereck([vor(l.u0, l.y0), hin(l.u0, l.y0), hin(l.u0, l.y1), vor(l.u0, l.y1)], r, [[0, v0], [TIEF, v0], [TIEF, v1], [0, v1]], LAIBUNG, exL);
      viereck([vor(l.u1, l.y0), hin(l.u1, l.y0), hin(l.u1, l.y1), vor(l.u1, l.y1)], r.map(v => -v), [[0, v0], [TIEF, v0], [TIEF, v1], [0, v1]], LAIBUNG, exL);
      viereck([vor(l.u0, l.y0), vor(l.u1, l.y0), hin(l.u1, l.y0), hin(l.u0, l.y0)], [0, 1, 0], [[l.u0, 0], [l.u1, 0], [l.u1, TIEF], [l.u0, TIEF]], LAIBUNG, exL);
      viereck([vor(l.u0, l.y1), vor(l.u1, l.y1), hin(l.u1, l.y1), hin(l.u0, l.y1)], [0, -1, 0], [[l.u0, 0], [l.u1, 0], [l.u1, TIEF], [l.u0, TIEF]], LAIBUNG, exL);
    }
    for (const q of [...f.t, ...laib]) weg.add(q.t);
  }
  if (offen.size) throw new Error('keine Wand für ' + [...offen].map(w => `Kante ${w.k} s ${w.s.toFixed(1)} y ${w.y}`).join('; '));
  // Stoßkanten am Giebel (4 cm Versatz neben dem Vorbau): die handbreiten Stirnflächen bekamen die volle Eckenschattierung und sahen aus wie ein Riss
  for (let i = 0; i < F.pos.length / 3; i++) if (F.pos[i * 3 + 1] > 2 && STOSS.some(([x, z]) => Math.hypot(F.pos[i * 3] - x, F.pos[i * 3 + 2] - z) < 0.06) && F.ex[i * 4] > -40 && F.ex[i * 4 + 1] < 40 && Math.abs(F.ex[i * 4 + 3]) < 0.5) { F.ex[i * 4] -= 50; F.ex[i * 4 + 1] += 50; F.ex[i * 4 + 2] = TRAUFE; F.nrm[i * 3] = -65; F.nrm[i * 3 + 1] = 0; F.nrm[i * 3 + 2] = 109; }   // Licht wie die Giebelwand daneben
  const neuNr = new Map(), alle = { pos: [], nrm: [], uv: [], col: [], ex: [], idx: [] }, B = { pos: 3, nrm: 3, uv: 2, col: 3, ex: 4 };
  for (let t = 0; t < F.idx.length; t += 3) { if (weg.has(t)) continue; for (let i = 0; i < 3; i++) { const v = F.idx[t + i]; let m = neuNr.get(v); if (m === undefined) { m = neuNr.size; neuNr.set(v, m); for (const [k, st] of Object.entries(B)) for (let j = 0; j < st; j++) alle[k].push(F[k][v * st + j]); } alle.idx.push(m); } }
  const g0 = neuNr.size; for (const k of Object.keys(B)) for (const v of neu[k]) alle[k].push(v); for (const v of neu.idx) alle.idx.push(g0 + v);
  return { felder: Object.fromEntries(Object.keys(alle).map(k => ['wand_' + k, new F[k].constructor(alle[k])])), gesetzt, weg: weg.size, neu: neu.idx.length / 3 };
}

export function dachFaerben(bin, ring) {
  const p = bin.feld('dach_pos'), n = bin.feld('dach_nrm'), c = bin.feld('dach_col').slice(); let zahl = 0;
  for (let i = 0; i < p.length / 3; i++) { if (!imRing(ring, p[i * 3], p[i * 3 + 2]) && !amUmriss(ring, p[i * 3], p[i * 3 + 2], 0.95)) continue; const steil = n[i * 3 + 1] < 75 && p[i * 3 + 1] > 9.5; c.set(steil ? HELM : ROT, i * 3); zahl++; }
  return { dach_col: c, zahl };
}

export function fensterNeu(inst, ring, fenster) {
  const f = instanzenVon(inst, 'fenster'), t = instanzenVon(inst, 'tor'), alt = []; for (let i = 0; i < f.n; i++) { const x = f.a[i * f.st], z = f.a[i * f.st + 2]; if (amUmriss(ring, x, z, 0.6) || imRing(ring, x, z)) alt.push(i); }
  const kachel = f.kachel[alt[0]], mehr = Math.max(0, fenster.length - alt.length), a = new Float32Array((f.n + mehr) * f.st), k = new Uint16Array(f.n + mehr); a.set(f.a); k.set(f.kachel);
  if (alt.length > fenster.length) throw new Error('mehr alte als neue Fenster');
  fenster.forEach((w, j) => { const i = j < alt.length ? alt[j] : f.n + j - alt.length; a.set([w.x, w.y, w.z, Math.atan2(w.nx, w.nz), w.b, w.h, 238, 238, 232, w.klein ? 1 : 0], i * f.st); k[i] = kachel; });
  const bleibt = []; for (let i = 0; i < t.n; i++) if (!amUmriss(ring, t.a[i * t.st], t.a[i * t.st + 2], 0.6)) bleibt.push(i);
  const ta = new Float32Array(bleibt.length * t.st), tk = new Uint16Array(bleibt.length); bleibt.forEach((i, j) => { ta.set(t.a.subarray(i * t.st, (i + 1) * t.st), j * t.st); tk[j] = t.kachel[i]; });
  return { felder: { i_fenster: a, t_fenster: k, i_tor: ta, t_tor: tk }, kachel, mehr, tore: t.n - bleibt.length };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const info = JSON.parse(fs.readFileSync(W + '/haeuser_info.json')).haeuser, nr = info.findIndex(h => h.id === RATHAUS), ring = JSON.parse(fs.readFileSync(W + '/haeuser_grund.json'))[nr], fenster = rathausFenster(ring);
  const inst = binLesen(ab(W + '/haeuser_inst.bin')), I = fensterNeu(inst, ring, fenster);
  let datei = null; for (const f of fs.readdirSync(W + '/kacheln').filter(f => /^h_\d+_\d+\.bin$/.test(f))) { const b = binLesen(ab(`${W}/kacheln/${f}`)); if (!b.kopf.dach_pos) continue; const p = b.feld('dach_pos'); for (let i = 0; i < p.length; i += 3) if (imRing(ring, p[i], p[i + 2]) && p[i + 1] > 12) { datei = f; break; } if (datei) break; }
  const bin = binLesen(ab(`${W}/kacheln/${datei}`)), w = waendeNeu(bin, ring, fenster), d = dachFaerben(bin, ring);
  fs.writeFileSync(`${W}/kacheln/${datei}`, packen(bin, { ...w.felder, dach_col: d.dach_col })); fs.writeFileSync(W + '/haeuser_inst.bin', packen(inst, I.felder));
  const m = fs.readFileSync(W + '/meta.json', 'utf8'); fs.writeFileSync(W + '/meta.json', m.replace(/"dreiecke": (\d+)/, (_, z) => `"dreiecke": ${+z + w.neu - w.weg}`));
  console.log(`${datei} (Kachel ${I.kachel}): ${w.gesetzt} Öffnungen, Wanddreiecke ${w.weg} → ${w.neu}; Fenster ${fenster.length} (${I.mehr} neu), ${I.tore} Tor entfernt, ${d.zahl} Dachecken gefärbt`);
}
