// 16.12. Gregor: „da ist wieder ein Streifen der kurzen Hauswand, durch den man durchsehen kann“ – tools/haeuser.py lässt Wandstücke bis 30 cm Länge weg (dort passt kein Fenster hin,
// gezeichnet wurden sie aber auch nicht). Dieses Werkzeug ergänzt sie in welt/kacheln/h_*.bin: je Grundrisskante ohne gezeichnete Wand ein Viereck mit Höhe, Farbe und Stoff der
// beiden Nachbarwände. Nach jedem Lauf von haeuser.py ausführen; ein zweiter Lauf ändert nichts. Aufruf: node tools/wandluecken_schliessen.mjs [welt|welt_koenigsdorf] [--pruefen]
import fs from 'node:fs'; import path from 'node:path'; import { binLesen } from '../zombi3d/gemeinsam/binaer.mjs';

export const LAENGE = [0.02, 0.5], NAH = 0.03, DRAUF = 0.008;   // m: Kantenlängen, um die es geht; Nachbarwand an der Ecke; so dicht liegt eine vorhandene Wand auf der Kante (Grundrisse sind auf 1 cm gerundet)
const imRing = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

// bin: Kachel (binLesen) → { strecken(x, z), lote(x, z) }: waagrechte Spuren der Wände und ihre senkrechten Kanten, in 2-m-Zellen
function waende(bin) {
  const p = bin.feld('wand_pos'), n = bin.feld('wand_nrm'), I = bin.feld('wand_idx'), S = new Map(), L = new Map(), ein = (M, x, z, w) => { const k = Math.floor(x / 2) + ':' + Math.floor(z / 2); (M.get(k) ?? M.set(k, []).get(k)).push(w); };
  const gesehen = new Set();
  for (let t = 0; t < I.length; t += 3) for (let q = 0; q < 3; q++) {
    const a = I[t + q], b = I[t + (q + 1) % 3]; if (Math.abs(n[a * 3 + 1]) > 40) continue;
    const l = Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 2] - p[b * 3 + 2]), h = Math.abs(p[a * 3 + 1] - p[b * 3 + 1]), k = Math.min(a, b) * 4e6 + Math.max(a, b); if (gesehen.has(k)) continue; gesehen.add(k);
    if (l < 0.004 && h > 0.3) ein(L, p[a * 3], p[a * 3 + 2], { x: p[a * 3], z: p[a * 3 + 2], a, b });
    else if (l >= 0.012) { const s = [p[a * 3], p[a * 3 + 2], p[b * 3], p[b * 3 + 2], Math.min(p[a * 3 + 1], p[b * 3 + 1])], m = Math.ceil(l / 1.5); let alt = ''; for (let i = 0; i <= m; i++) { const x = s[0] + (s[2] - s[0]) * i / m, z = s[1] + (s[3] - s[1]) * i / m, c = Math.floor(x / 2) + ':' + Math.floor(z / 2); if (c !== alt) ein(S, x, z, s); alt = c; } }
  }
  const um = M => (x, z) => { const o = [], i = Math.floor(x / 2), j = Math.floor(z / 2); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = M.get((i + a) + ':' + (j + b)); if (l) for (const q of l) o.push(q); } return o; };
  return { p, n, strecken: um(S), lote: um(L) };
}
const abstand = (s, x, z) => { const dx = s[2] - s[0], dz = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz || 1e-9))); return Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t); };

// fehlende Stücke einer Kachel: [{ haus, laenge, p: [4 Ecken], n, quelle: [Ecke a, Ecke b] }]
export function luecken(bin, ringe) {
  if (!bin.kopf.wand_idx) return [];
  const W = waende(bin), aus = [];
  ringe.forEach((r, haus) => r.forEach((a, i) => {
    const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < LAENGE[0] || l > LAENGE[1]) return;
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l;
    const da = W.strecken(mx, mz).filter(s => abstand(s, mx, mz) < Math.min(DRAUF, l * 0.4) && Math.abs((s[2] - s[0]) * dx + (s[3] - s[1]) * dz) > 0.8 * Math.hypot(s[2] - s[0], s[3] - s[1]));   // was auf dieser Kante schon gezeichnet ist (oft nur der Dachrand ganz oben)
    const abY = da.reduce((m, s) => Math.min(m, s[4]), Infinity);
    let nx = dz, nz = -dx; if (imRing(r, mx + nx * 0.05, mz + nz * 0.05)) { nx = -nx; nz = -nz; }
    const vor = r[(i + r.length - 1) % r.length], nach = r[(i + 2) % r.length];
    const ende = (e, andere) => {   // senkrechte Kanten der Nachbarwand an dieser Ecke; zuerst die, deren Wand längs der Nachbarkante des Grundrisses läuft
      const el = Math.hypot(andere[0] - e[0], andere[1] - e[1]) || 1, ex = (andere[0] - e[0]) / el, ez = (andere[1] - e[1]) / el, l = W.lote(e[0], e[1]).filter(q => Math.hypot(q.x - e[0], q.z - e[1]) < NAH), quer = l.filter(q => Math.abs(W.n[q.a * 3] * ex + W.n[q.a * 3 + 2] * ez) < 0.25 * 127);
      let u = null, o = null; for (const q of quer.length ? quer : l) for (const v of [q.a, q.b]) { const y = W.p[v * 3 + 1]; if (!u || y < u.y) u = { y, v }; if (!o || y > o.y) o = { y, v }; } return u && o.y - u.y > 0.8 ? { u, o } : null;   // nur der Dachrand (50 cm) steht hier: keine Wand
    };
    const A = ende(a, vor), B = ende(b, nach); if (!A && !B) { if (!da.length) aus.push({ haus, laenge: l, ohne: true, x: mx, z: mz }); return; }
    const qa = A ?? B, qb = B ?? A, unten = Math.max(qa.u.y, qb.u.y); if (abY < unten + 0.3) return;   // Wand ist da
    aus.push({ haus, laenge: l, x: mx, z: mz, n: [nx, 0, nz], a, b, qa, qb, oben: [Math.min(qa.o.y, abY), Math.min(qb.o.y, abY)] });
  }));
  return aus;
}

// Ergänzt die Stücke und gibt den neuen Dateiinhalt zurück
export function ergaenzt(buf, stuecke) {
  const bin = binLesen(buf), alt = {}; for (const k of Object.keys(bin.kopf)) alt[k] = bin.feld(k);
  const neu = { pos: [], nrm: [], uv: [], col: [], ex: [], idx: [] }, n0 = alt.wand_pos.length / 3, gesehen = new Set();
  for (const s of stuecke) {
    if (s.ohne) continue; const k = [s.a, s.b].map(q => q.map(v => v.toFixed(2)).join()).sort().join('|'); const doppelt = gesehen.has(k + s.n[0].toFixed(1)); if (doppelt) continue; gesehen.add(k + s.n[0].toFixed(1));
    const g = n0 + neu.pos.length / 3, v = s.qa.u.v, u0 = alt.wand_uv[v * 2], zg = alt.wand_pos[v * 3 + 1] - alt.wand_uv[v * 2 + 1], unten = Math.min(s.qa.u.y, s.qb.u.y);
    const ecken = [[s.a[0], unten, s.a[1]], [s.b[0], unten, s.b[1]], [s.b[0], s.oben[1], s.b[1]], [s.a[0], s.oben[0], s.a[1]]];
    ecken.forEach((e, i) => { neu.pos.push(...e); neu.nrm.push(Math.round(s.n[0] * 127), 0, Math.round(s.n[2] * 127)); neu.uv.push(u0 + (i === 1 || i === 2 ? s.laenge : 0), e[1] - zg); neu.col.push(...alt.wand_col.subarray(v * 3, v * 3 + 3)); neu.ex.push(...alt.wand_ex.subarray(v * 4, v * 4 + 4)); });
    const [a, b, c] = ecken, e1 = b.map((q, i) => q - a[i]), e2 = c.map((q, i) => q - a[i]), kx = e1[1] * e2[2] - e1[2] * e2[1], kz = e1[0] * e2[1] - e1[1] * e2[0];
    neu.idx.push(...(kx * s.n[0] + kz * s.n[2] >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]).map(q => g + q));
  }
  const kopf = {}, teile = []; let off = 0;
  for (const [k, [typ, , , ...rest]] of Object.entries(bin.kopf)) {
    const m = k.match(/^wand_(\w+)$/), A = alt[k], N = m ? new A.constructor(A.length + neu[m[1]].length) : A; if (m) { N.set(A); N.set(neu[m[1]], A.length); }
    const b = Buffer.from(N.buffer, N.byteOffset, N.byteLength), pad = (4 - b.length % 4) % 4; kopf[k] = [typ, off, b.length, ...rest]; teile.push(b, Buffer.alloc(pad)); off += b.length + pad;
  }
  let hj = Buffer.from(JSON.stringify(kopf)); hj = Buffer.concat([hj, Buffer.alloc((4 - hj.length % 4) % 4, 32)]); const l = Buffer.alloc(4); l.writeUInt32LE(hj.length);
  return { daten: Buffer.concat([l, hj, ...teile]), zahl: neu.idx.length / 6 };
}

// Alle Kacheln: kacheln = Map Name → ArrayBuffer; gibt { neu: Map Name → Buffer, zahl, offen } zurück. Zwei fehlende Stücke nebeneinander brauchen einen weiteren Durchgang.
export function schliessen(kacheln, ringe) {
  const stand = new Map(kacheln), neu = new Map(), key = s => s.haus + ':' + s.x.toFixed(3) + ':' + s.z.toFixed(3); let zahl = 0, offen = 0;
  for (let lauf = 0; lauf < 6; lauf++) {
    const da = new Map(), zaehl = new Map(); for (const [f, buf] of stand) { const bin = binLesen(buf); if (bin.kopf.wand_idx) da.set(f, luecken(bin, ringe)); }
    // ein Haus gehört in genau eine Kachel: ein Stück fehlt nur, wenn es in allen Kacheln fehlt, und kommt dorthin, wo seine Nachbarwände sind
    for (const l of da.values()) for (const s of l) zaehl.set(key(s), (zaehl.get(key(s)) ?? 0) + 1);
    const fertig = new Set(); let mehr = 0;
    for (const [f, l] of da) {
      const st = l.filter(s => !s.ohne && zaehl.get(key(s)) === da.size && !fertig.has(key(s))); for (const s of st) fertig.add(key(s)); if (!st.length) continue;
      const e = ergaenzt(stand.get(f), st); mehr += e.zahl; neu.set(f, e.daten); stand.set(f, e.daten.buffer.slice(e.daten.byteOffset, e.daten.byteOffset + e.daten.byteLength));
    }
    zahl += mehr; offen = [...zaehl].filter(([k, n]) => n === da.size && !fertig.has(k)).length; if (!mehr) break;
  }
  return { neu, zahl, offen };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const W = path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/' + (process.argv.find(a => /^welt(_\w+)?$/.test(a)) ?? 'welt')), pruefen = process.argv.includes('--pruefen'), kacheln = new Map();
  for (const f of fs.readdirSync(W + '/kacheln').filter(f => /^h_\d+_\d+\.bin$/.test(f))) { const b = fs.readFileSync(`${W}/kacheln/${f}`); kacheln.set(f, b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); }
  const { neu, zahl, offen } = schliessen(kacheln, JSON.parse(fs.readFileSync(W + '/haeuser_grund.json')));
  if (!pruefen) {
    for (const [f, d] of neu) fs.writeFileSync(`${W}/kacheln/${f}`, d);
    const m = fs.readFileSync(W + '/meta.json', 'utf8'); if (zahl) fs.writeFileSync(W + '/meta.json', m.replace(/"dreiecke": (\d+)/, (_, d) => `"dreiecke": ${+d + 2 * zahl}`));   // Prüfzahl der Weltdaten
  }
  console.log(`${zahl} Wandstücke ${pruefen ? 'fehlen' : 'ergänzt'}, ${offen} ohne Nachbarwand (offen)`);
}
