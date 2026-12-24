// 0.99.25 Gregor 7.12.: „Hecken neben Wegen, nicht darauf.“ – Nachfilter für zombi3d/client/welt/zaeune.json.
// tools/zaeune_bauen.mjs prüfte gegen die rohen OSM-Linien mit schmaler Breite und vertauschte bei Straßen die Gehwegseiten (gl/gr); gezeichnet werden die Wege aber geglättet (glatteLinie) und durch das
// Überblenden der Bodentextur breiter. Hier wird jedes Stück gegen die gezeichneten Wege geprüft: der Abstand der Mitte muss halbe Wegbreite + Überblendung
// + halbe Dicke des Zauns/der Hecke + Luft sein (nur Fuß-, Rad- und Feldwege; an Straßen wie bisher nur die Mitte, aber an der geglätteten Linie). Stücke längs eines Wegs werden an den Wegrand geschoben (bis 2,5 m, nicht in Häuser/Hindernisse); was quer liegt, wird herausgeschnitten, Reste unter KURZ_M fallen weg (ohneKurze).
// Aufruf: node tools/zaeune_wege_frei.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { glatteLinie, istFahrbahn } from '../zombi3d/gemeinsam/bodenkarte.mjs';
import { HALB, ohneKurze } from '../zombi3d/gemeinsam/zaeune.mjs';
import { ladeWelt } from '../zombi3d/server/welt.mjs';
import { imPolygon, randNah } from '../zombi3d/gemeinsam/kollision.mjs';

const ordner = fileURLToPath(new URL('../zombi3d/client/welt/', import.meta.url));
const strassen = JSON.parse(fs.readFileSync(ordner + 'strassen.json', 'utf8')).strassen;
const datei = ordner + 'zaeune.json', zaeune = JSON.parse(fs.readFileSync(datei, 'utf8'));
const UEBERBLEND = 0.9, LUFT = 0.15, SCHRITT = 0.2, REST = 0.6;

// Strecken mit Reichweite je Seite (links/rechts in Linienrichtung)
const Z = 8, raster = new Map(), sch = (i, j) => i * 100003 + j;
for (const s of strassen) {
  if (s.t === 'rail' || !s.p || s.p.length < 4) continue;
  const p = glatteLinie(s.p), fahr = istFahrbahn(s);
  const links = fahr ? s.b / 2 + (s.gl || 0) + 0.25 : Math.max(1.2, s.b) / 2 + UEBERBLEND, rechts = fahr ? s.b / 2 + (s.gr || 0) + 0.25 : links;   // Straßen: Grundstückszäune stehen zu Recht an der Gehwegkante – nur die Mitte zählt (wie zaeune_bauen)
  for (let i = 0; i + 3 < p.length; i += 2) {
    const st = { ax: p[i], az: p[i + 1], bx: p[i + 2], bz: p[i + 3], links, rechts, fahr }, r = Math.max(links, rechts) + 1;
    for (let a = Math.floor((Math.min(st.ax, st.bx) - r) / Z); a <= Math.floor((Math.max(st.ax, st.bx) + r) / Z); a++)
      for (let b = Math.floor((Math.min(st.az, st.bz) - r) / Z); b <= Math.floor((Math.max(st.az, st.bz) + r) / Z); b++) (raster.get(sch(a, b)) ?? raster.set(sch(a, b), []).get(sch(a, b))).push(st);
  }
}
// liegt (x, z) mit dem Rand `zusatz` auf einem Weg?
const aufWeg = (x, z, zusatz) => (raster.get(sch(Math.floor(x / Z), Math.floor(z / Z))) ?? []).some(w => {
  const dx = w.bx - w.ax, dz = w.bz - w.az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - w.ax) * dx + (z - w.az) * dz) / l2));
  const vx = x - w.ax - t * dx, vz = z - w.az - t * dz, halb = (dx * vz - dz * vx > 0 ? w.rechts : w.links);
  return Math.hypot(vx, vz) < halb + (w.fahr ? 0 : zusatz);
});

// nächste Weg- oder Straßenstrecke zum Punkt: { w, d (vorzeichenbehaftet, + = rechts), ux, uz (Richtung) }
const naechsterWeg = (x, z) => {
  let best = null, bd = Infinity;
  for (const w of raster.get(sch(Math.floor(x / Z), Math.floor(z / Z))) ?? []) {
    const dx = w.bx - w.ax, dz = w.bz - w.az, L = Math.hypot(dx, dz) || 1, l2 = L * L, t = Math.max(0, Math.min(1, ((x - w.ax) * dx + (z - w.az) * dz) / l2));
    const vx = x - w.ax - t * dx, vz = z - w.az - t * dz, d = Math.hypot(vx, vz);
    if (d < bd) { bd = d; best = { w, d: (dx * vz - dz * vx > 0 ? 1 : -1) * d, ux: dx / L, uz: dz / L }; }
  }
  return best;
};
// Häuser, Hindernisse, Türachsen: dorthin wird nicht verschoben
const grund = JSON.parse(fs.readFileSync(ordner + 'haeuser_grund.json', 'utf8')), hraster = new Map();
grund.forEach(p => { if (!p?.length) return; const xs = p.map(q => q[0]), zs = p.map(q => q[1]); for (let a = Math.floor((Math.min(...xs) - 1) / Z); a <= Math.floor((Math.max(...xs) + 1) / Z); a++) for (let b = Math.floor((Math.min(...zs) - 1) / Z); b <= Math.floor((Math.max(...zs) + 1) / Z); b++) (hraster.get(sch(a, b)) ?? hraster.set(sch(a, b), []).get(sch(a, b))).push(p); });
const welt = ladeWelt(fileURLToPath(new URL('../zombi3d/client/welt/', import.meta.url))), kol = welt.kollision;
const belegt = (x, z) => (hraster.get(sch(Math.floor(x / Z), Math.floor(z / Z))) ?? []).some(p => imPolygon(p, x, z) || randNah(p, x, z, 0.6)) || !!kol.hind?.trifft(x, z, 0.4, null) || !!kol.grenze?.zu(x, z, 0.9);
const KNICK = Math.cos(35 * Math.PI / 180), SCHIEB_MAX = 2.5;

const r2 = v => Math.round(v * 100) / 100;
const punkteFrei = (x0, z0, x1, z1, zusatz, n) => { const f = []; for (let k = 0; k <= n; k++) f.push(!aufWeg(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n, zusatz)); return f; };
let aus = [], geschnitten = 0, ganz = 0, geschoben = 0;
for (const s of zaeune.l) {
  const [art, h, x0, z0, x1, z1] = s, L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(L / SCHRITT)), zusatz = HALB[art] + LUFT;
  const frei = punkteFrei(x0, z0, x1, z1, zusatz, n);
  if (frei.every(Boolean)) { aus.push(s); continue; }
  // längs zum Weg: an den Wegrand schieben (Gregor: „neben Wegen“)
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, nw = naechsterWeg(mx, mz);
  if (nw && L > 0.3 && Math.abs(((x1 - x0) * nw.ux + (z1 - z0) * nw.uz) / L) > KNICK) {
    const nx = -nw.uz, nz = nw.ux, seite = nw.d >= 0 ? 1 : -1;   // Normale: rechts (+) der Wegrichtung
    const da = (x0 - nw.w.ax) * nx + (z0 - nw.w.az) * nz, db = (x1 - nw.w.ax) * nx + (z1 - nw.w.az) * nz;
    const soll = (seite > 0 ? nw.w.rechts : nw.w.links) + (nw.w.fahr ? 0 : zusatz) + 0.05, sa = Math.max(0, soll - da * seite), sb = Math.max(0, soll - db * seite);   // je Endpunkt nur so weit wie nötig: gemeinsame Ecken der Nachbarstücke bleiben beisammen
    if (Math.max(sa, sb) > 0 && Math.max(sa, sb) <= SCHIEB_MAX) {
      const q = [x0 + nx * seite * sa, z0 + nz * seite * sa, x1 + nx * seite * sb, z1 + nz * seite * sb];
      if (punkteFrei(...q, zusatz, n).every(Boolean) && ![0, 0.5, 1].some(t => belegt(q[0] + (q[2] - q[0]) * t, q[1] + (q[3] - q[1]) * t))) { aus.push([art, h, ...q.map(r2), ...s.slice(6)]); geschoben++; continue; }
    }
  }
  geschnitten++; let a = -1, teile = 0;
  for (let k = 0; k <= n + 1; k++) {
    if (k <= n && frei[k]) { if (a < 0) a = k; continue; }
    if (a >= 0 && (k - 1 - a) / n * L >= REST) { const t0 = a / n, t1 = (k - 1) / n; aus.push([art, h, r2(x0 + (x1 - x0) * t0), r2(z0 + (z1 - z0) * t0), r2(x0 + (x1 - x0) * t1), r2(z0 + (z1 - z0) * t1), ...s.slice(6)]); teile++; }
    a = -1;
  }
  if (!teile) ganz++;
}
const vor = aus.length; aus = ohneKurze(aus);
const km = l => l.reduce((a, [, , x0, z0, x1, z1]) => a + Math.hypot(x1 - x0, z1 - z0), 0) / 1000;
console.log(`${zaeune.l.length} Stücke (${km(zaeune.l).toFixed(2)} km): ${geschoben} an den Wegrand geschoben, ${geschnitten} geschnitten (${ganz} ganz entfernt); ${vor - aus.length} Stummel weg → ${aus.length} Stücke (${km(aus).toFixed(2)} km)`);
fs.writeFileSync(datei, JSON.stringify({ ...zaeune, l: aus }));
