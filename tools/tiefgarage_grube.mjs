// 13.12.2026 Tiefgarage Neue Mitte (gemeinsam/tiefgarage.mjs): Das Höhenmodell (DGM) zeigt unter der Egerlandstraße noch die Baugrube der Garagen-
// erweiterung (bis 4,5 m tief, gut 20 m breit) und die Einschnitte der Rampen. Dieses Werkzeug füllt sie einmalig in client/welt/hoehe.bin auf:
// Zellen im Bereich des Egerlandstraßen-Arms (Streifen um die Achse), die tiefer als GRENZE liegen, bekommen die harmonische Fortsetzung der Ränder
// (Laplace, Jacobi-Schritte) – so liegt die Straße wieder auf Höhe der Gehwege. Die Rampen schneidet das Spiel selbst (Shader-Loch, Höhenfunktion).
// Aufruf: node tools/tiefgarage_grube.mjs [--schreiben]   (ohne --schreiben nur Bericht)
import fs from 'node:fs';
const W = new URL('../zombi3d/client/welt/', import.meta.url).pathname;
const meta = JSON.parse(fs.readFileSync(W + 'meta.json')), roh = fs.readFileSync(W + 'hoehe.bin');
const h = new Float32Array(roh.buffer.slice(roh.byteOffset, roh.byteOffset + roh.byteLength));
const n = meta.nh, R = meta.raster, x0 = meta.xw, z0 = meta.zn;   // Zelle (i, j): x = xw + i·R, z = zn + j·R (wie gemeinsam/gelaende.mjs)
const GRENZE = -1.0;
// Bereich: Streifen um die Achse der Egerlandstraße (von Rampe E2 bis E3, verlängert), 46 m breit
const A = [-345, 334], B = [-188, 457], BREIT = 23;
const dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
const imStreifen = (x, z) => { const l = (x - A[0]) * ux + (z - A[1]) * uz, q = Math.abs(-(x - A[0]) * uz + (z - A[1]) * ux); return l >= 0 && l <= L && q <= BREIT; };
// dazu beide Arme der Garage (+2 m): Mulden der alten Treppenschächte am Aufzug und am Platz würden sonst in die Garagendecke ragen
const { TG } = await import('../zombi3d/gemeinsam/tiefgarage.mjs');
const imArm = (x, z) => TG.arme.some(({ a, b, w }) => { const ddx = b[0] - a[0], ddz = b[1] - a[1], LL = Math.hypot(ddx, ddz), l = ((x - a[0]) * ddx + (z - a[1]) * ddz) / LL, q = Math.abs(-(x - a[0]) * ddz + (z - a[1]) * ddx) / LL; return l >= -2 && l <= LL + 2 && q <= w / 2 + 2; });
const imBereich = (x, z) => imStreifen(x, z) || imArm(x, z);
const idx = (i, j) => j * n + i, frei = [];
for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i * R, z = z0 + j * R; if (imBereich(x, z) && h[idx(i, j)] < GRENZE) frei.push(idx(i, j)); }
const unbekannt = new Uint8Array(n * n); for (const k of frei) unbekannt[k] = 1;
const neu = Float32Array.from(h);
let mittel = 0; for (const k of frei) mittel += h[k]; mittel /= frei.length || 1;
for (const k of frei) neu[k] = -0.5;   // Startwert
for (let it = 0; it < 4000; it++) {
  let max = 0;
  for (const k of frei) {
    const i = k % n, j = (k - i) / n, nb = [];
    if (i > 0) nb.push(neu[k - 1]); if (i < n - 1) nb.push(neu[k + 1]); if (j > 0) nb.push(neu[k - n]); if (j < n - 1) nb.push(neu[k + n]);
    const v = nb.reduce((a, b) => a + b, 0) / nb.length; max = Math.max(max, Math.abs(v - neu[k])); neu[k] = v;
  }
  if (max < 1e-4) { console.log('fertig nach', it, 'Schritten'); break; }
}
let hoch = 0; for (const k of frei) hoch = Math.max(hoch, neu[k] - h[k]);
console.log(`Zellen aufgefüllt: ${frei.length} (${frei.length * R * R} m²), vorher Mittel ${mittel.toFixed(2)} m, angehoben bis ${hoch.toFixed(2)} m`);
if (process.argv.includes('--schreiben')) { fs.writeFileSync(W + 'hoehe.bin', Buffer.from(neu.buffer)); console.log('hoehe.bin geschrieben'); }
