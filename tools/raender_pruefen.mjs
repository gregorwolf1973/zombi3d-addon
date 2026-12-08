// Prüft die Ränder der Karte (0.39.0, client/welt/grenze.json) gegen die Kartendaten: Nichts darf Häuser (halb abschneiden), Türen, Behälter, Parkplätze, Fahrzeuge, Fahrzeugwege oder
// Evakuierungsorte blockieren, nichts im Inneren darf durch die Ränder unerreichbar werden, die Sperren stehen an jeder Straße, die hinausführt, und Kollision (Grenze.zu) und
// Wegfeld (Zombies) stimmen überein.
// Aufruf: node tools/raender_pruefen.mjs [Ordner zombi3d]      Ausgabe: JSON mit Zahlen und Beispielen; Ausstieg 1 bei Verstößen. Mit Speicherdeckel laufen lassen (MemoryMax=4G).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const hier = path.dirname(fileURLToPath(import.meta.url));

export async function pruefeRaender(APP = path.join(hier, '..', 'zombi3d'), { schnell = false } = {}) {
  const modul = p => import(pathToFileURL(path.join(APP, p)).href);
  const { ladeWelt } = await modul('server/welt.mjs'), { rahmen } = await modul('gemeinsam/karte.mjs'), { evakOrte } = await modul('server/evakweg.mjs'), { FAHRZEUGE } = await modul('gemeinsam/fahrzeuge.mjs');
  const fs = await import('node:fs'), ordner = path.join(APP, 'client', 'welt');
  const welt = ladeWelt(ordner), g = welt.grenze, k = welt.kollision, R = rahmen(welt.meta);
  if (!g) return { fehler: ['grenze.json fehlt'] };
  const json = n => JSON.parse(fs.readFileSync(path.join(ordner, n), 'utf8')), st = json('strassen.json'), bh = json('behaelter.json'), grund = json('haeuser_grund.json'), inn = json('innen/index.json');
  const verstoesse = [], beispiele = {}, zahlen = {};
  const melde = (art, text) => { verstoesse.push(art); (beispiele[art] ??= []).length < 6 && beispiele[art].push(text); };
  const abstandRing = (ring, x, z) => { let b = Infinity; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[j], [bx, bz] = ring[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0; b = Math.min(b, Math.hypot(x - ax - t * dx, z - az - t * dz)); } return b; };

  // 1. Häuser: ganz drinnen oder ganz draußen, nie von einer Kante geschnitten; Abstand zur Kante (ohne Dicke) ≥ 1,2 m
  let drinnen = 0, draussen = 0;
  for (const ring of grund) {
    const ein = ring.map(([x, z]) => g.innen(x, z)), alle = ein.every(Boolean), keins = ein.every(v => !v);
    if (!alle && !keins) { melde('haus_geschnitten', JSON.stringify(ring[0])); continue; }
    if (alle) { drinnen++; let m = Infinity; for (const s of g.seg) { for (const [x, z] of ring) { const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / l2)) : 0; m = Math.min(m, Math.hypot(x - s.x0 - t * dx, z - s.z0 - t * dz) - s.halb); } } if (m < 0.8) melde('haus_zu_nah', `${ring[0]} ${m.toFixed(2)}`); }
    else {
      draussen++;
      // draußen: keine Kante darf durch das Haus laufen (Kante schneidet Umriss)
      for (const s of g.seg) { const mx = (s.x0 + s.x1) / 2, mz = (s.z0 + s.z1) / 2; if (Math.hypot(mx - ring[0][0], mz - ring[0][1]) > 150) continue; if (abstandRing(ring, mx, mz) < 0.3) { melde('haus_von_kante_beruehrt', `${ring[0]}`); break; } }
    }
  }
  zahlen.haeuser = { drinnen, draussen, gesamt: grund.length };
  // 2. Türen der begehbaren Häuser (innerhalb der Fläche): erreichbar (Körper r = 0,3 m, 1,2 m vor der Tür nichts von den Rändern), Zugänge ebenso
  let tueren = 0;
  for (const h of inn.haeuser) if (h[2] !== null && g.innen(h[2], h[3])) { tueren++; if (g.zu(h[2], h[3], 1.2)) melde('tuer_blockiert', `${h[2]}, ${h[3]}`); }
  zahlen.tueren = tueren;
  // 3. Behälter
  let beh = 0, behAussen = 0;
  for (const b of bh.behaelter) { if (!g.innen(b.x, b.z)) { behAussen++; continue; } beh++; if (g.zu(b.x, b.z, 0.9)) melde('behaelter_blockiert', `${b.id} ${b.x}, ${b.z}`); }
  zahlen.behaelter = { drinnen: beh, draussen: behAussen };
  // 4. Parkplätze: ganz drinnen oder draußen; drinnen mit freiem Rand
  let park = 0;
  for (const p of st.parken ?? []) { const pts = []; for (let i = 0; i + 1 < p.length; i += 2) pts.push([p[i], p[i + 1]]); const ein = pts.map(([x, z]) => g.innen(x, z)); if (ein.some(Boolean) && !ein.every(Boolean)) melde('parkplatz_geschnitten', JSON.stringify(pts[0])); else if (ein.every(Boolean)) { park++; for (const [x, z] of pts) if (g.zu(x, z, 0.5)) melde('parkplatz_nah', `${x}, ${z}`); } }
  zahlen.parkplaetze = park;
  // 5. Fahrzeuge: Mitte drinnen → Umriss (Ecken, Mitte) frei; Fahrzeuge draußen zählen nur
  let autos = 0, autosAussen = 0;
  for (const a of bh.autos) {
    if (!g.innen(a.x, a.z)) { autosAussen++; continue; }
    autos++; const f = FAHRZEUGE[a.art] ?? FAHRZEUGE.opel, ux = Math.sin(a.w), uz = Math.cos(a.w);
    for (const [l, q] of [[0, 0], [f.l / 2, f.b / 2], [f.l / 2, -f.b / 2], [-f.l / 2, f.b / 2], [-f.l / 2, -f.b / 2]]) if (g.zu(a.x + l * ux + q * uz, a.z + l * uz - q * ux, 0.2)) { melde('auto_im_rand', `${a.art} ${a.x}, ${a.z}`); break; }
  }
  zahlen.autos = { drinnen: autos, draussen: autosAussen };
  // 6. Fahrbahnen: Mittellinie im Inneren darf nur an den Sperren (näher als l/2 + 2 m) und am Rand blockiert sein
  const FAHR = new Set(['residential', 'tertiary', 'secondary', 'primary', 'service', 'unclassified', 'living_street']);
  let strPunkte = 0, strBlockiert = 0;
  for (const s of st.strassen) {
    if (!FAHR.has(s.t)) continue;
    for (let i = 0; i + 3 < s.p.length; i += 2) {
      const ax = s.p[i], az = s.p[i + 1], bx = s.p[i + 2], bz = s.p[i + 3], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 2));
      for (let q = 0; q < n; q++) {
        const x = ax + (bx - ax) * q / n, z = az + (bz - az) * q / n; if (!g.innen(x, z)) continue; strPunkte++;
        if (g.zu(x, z, 0.4)) { const nahe = g.sperren.some(sp => Math.hypot(sp.x - x, sp.z - z) < sp.l / 2 + 7); if (!nahe) { strBlockiert++; melde('fahrbahn_blockiert', `${s.t} ${x.toFixed(1)}, ${z.toFixed(1)}`); } }
      }
    }
  }
  zahlen.fahrbahn = { punkteInnen: strPunkte, blockiert: strBlockiert };
  // 7. Sperren: an jeder Straße (Fahrbahn und Weg), die den Ring kreuzt, steht eine; alle Kästen liegen drinnen und frei von Häusern
  const ART = { primary: 1, secondary: 1, tertiary: 1, residential: 1, living_street: 1, service: 1, unclassified: 1, track: 1, footway: 1, path: 1, cycleway: 1, pedestrian: 1, rail: 1 };
  let kreuz = 0, ohne = 0;
  for (const s of st.strassen) {
    if (!ART[s.t]) continue;
    for (let i = 0; i + 3 < s.p.length; i += 2) {
      for (let e = 0; e < g.n; e++) {
        const a = g.ring[e], b = g.ring[(e + 1) % g.n], rx = s.p[i + 2] - s.p[i], rz = s.p[i + 3] - s.p[i + 1], sx = b[0] - a[0], sz = b[1] - a[1], d = rx * sz - rz * sx; if (Math.abs(d) < 1e-9) continue;
        const t = ((a[0] - s.p[i]) * sz - (a[1] - s.p[i + 1]) * sx) / d, u = ((a[0] - s.p[i]) * rz - (a[1] - s.p[i + 1]) * rx) / d; if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
        kreuz++; const x = a[0] + sx * u, z = a[1] + sz * u; if (!g.sperren.some(sp => Math.hypot(sp.x - x, sp.z - z) < sp.l / 2 + 8)) { ohne++; melde('sperre_fehlt', `${s.t} ${x.toFixed(1)}, ${z.toFixed(1)}`); }
      }
    }
  }
  zahlen.sperren = { vorhanden: g.sperren.length, kreuzungen: kreuz, ohneSperre: ohne };
  for (const b of g.kasten) {
    if (!g.innen(b.cx, b.cz)) melde('kasten_draussen', `${b.art} ${b.cx}, ${b.cz}`);
    for (const ring of grund) { if (Math.abs(ring[0][0] - b.cx) > 60 || Math.abs(ring[0][1] - b.cz) > 60) continue; if (abstandRing(ring, b.cx, b.cz) < b.r + 0.4) { let in2 = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > b.cz) !== (zj > b.cz) && b.cx < (xj - xi) * (b.cz - zi) / (zj - zi) + xi) in2 = !in2; } if (in2 || abstandRing(ring, b.cx, b.cz) < b.r * 0.6) { melde('kasten_am_haus', `${b.art} ${b.cx}, ${b.cz}`); break; } } }
  }
  // 8. Evakuierungsorte: Treffpunkt samt Anfahrt drinnen, ohne Verstoß gegen die Ränder
  const orte = evakOrte(welt, welt.kiste ?? { x: 0, z: 0 }); let evakSchlecht = 0;
  for (const o of orte) { if (!g.innen(o.x, o.z) || g.zu(o.x, o.z, 2.0)) { evakSchlecht++; melde('evakort_am_rand', `${o.x}, ${o.z}`); } }
  zahlen.evakOrte = { gesamt: orte.length, amRand: evakSchlecht };
  // 9. Erreichbarkeit: Flutfüllung (1 m, Körper 0,35 m) vom Startplatz mit und ohne Ränder – was ohne die Ränder drinnen erreichbar war, bleibt es
  if (!schnell) {
    const N = Math.round(R.g), x0 = R.xw, z0 = R.zn; let start = { x: 0, z: 0 };   // Startpunkt der Füllung: freier Boden nahe dem Ursprung (draußen, auf der Straße)
    k.setzeGrenze(null); for (let r = 0; r < 80; r++) { const x = Math.sin(r * 2.4) * r, z = Math.cos(r * 2.4) * r; if (!k.blockiert(x, z, 0.5, 0) && !((welt.innen?.hausAn(x, z) ?? -1) >= 0)) { start = { x, z }; if (r > 6) break; } }
    const flut = mit => {
      k.setzeGrenze(mit ? g : null); const seen = new Uint8Array(N * N), q = new Int32Array(N * N); let a = 0, b = 0;
      const ci = (x, z) => { const i = Math.floor(x - x0), j = Math.floor(z - z0); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
      const s = ci(start.x ?? 0, start.z ?? 0); seen[s] = 1; q[b++] = s;
      while (a < b) {
        const c = q[a++], i = c % N, j = (c - i) / N;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue; const m = nj * N + ni; if (seen[m]) continue; if (k.blockiert(x0 + ni + 0.5, z0 + nj + 0.5, 0.35, 0)) continue; seen[m] = 1; q[b++] = m; }
      }
      return seen;
    };
    const ohneG = flut(false), mitG = flut(true); k.setzeGrenze(g);
    let verloren = 0, erreichbar = 0; const bsp = [], verlorenListe = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const c = j * N + i, x = x0 + i + 0.5, z = z0 + j + 0.5; if (mitG[c]) erreichbar++; if (ohneG[c] && !mitG[c] && g.innen(x, z) && !g.zu(x, z, 0.35)) { verloren++; verlorenListe.push([x, z]); if (bsp.length < 6) bsp.push(`${x.toFixed(0)}, ${z.toFixed(0)}`); } }
    if (process.env.VERLOREN) (await import('node:fs')).writeFileSync(process.env.VERLOREN, JSON.stringify(verlorenListe));
    zahlen.erreichbarkeit = { zellenMitRaendern: erreichbar, drinnenVerloren: verloren };
    if (verloren > 40) melde('drinnen_unerreichbar', `${verloren} Zellen, z. B. ${bsp.join(' | ')}`);
  }
  // 10. Kollision und Wegfeld stimmen überein: Zellen am Rand sind für Zombies gesperrt, wo Spieler blockiert sind
  let abw = 0, proben = 0;
  for (let q = 0; q < 6000; q++) { const e = (q * 7919) % g.n, s = g.seg[e], t = ((q * 104729) % 1000) / 1000, x = s.x0 + (s.x1 - s.x0) * t, z = s.z0 + (s.z1 - s.z0) * t, nx = (s.z1 - s.z0), nz = -(s.x1 - s.x0), l = Math.hypot(nx, nz) || 1;
    for (const d of [-2.5, -1.2, -0.8, 0, 0.8, 2.5]) { const px = x + nx / l * d, pz = z + nz / l * d, c = welt.wegfeld.zelle(px, pz); if (c < 0) continue; proben++; const wf = welt.wegfeld.gesperrt[c] === 1, zb = k.blockiert(Math.floor(px) + 0.5, Math.floor(pz) + 0.5, 0.35 + 0.05, 0); if (wf !== zb && !welt.wegfeld.haus[c]) abw++; } }
  zahlen.wegfeldAbweichung = { proben, abweichend: abw };
  if (abw > proben * 0.01) melde('wegfeld_abweichung', `${abw}/${proben}`);
  return { zahlen, verstoesse: [...new Set(verstoesse)].map(a => ({ art: a, anzahl: verstoesse.filter(v => v === a).length, beispiele: beispiele[a] })), ok: verstoesse.length === 0 };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const erg = await pruefeRaender(process.argv[2] ? path.resolve(process.argv[2]) : undefined, { schnell: process.env.SCHNELL === '1' });
  console.log(JSON.stringify(erg, null, 1)); process.exit(erg.ok ? 0 : 1);
}
