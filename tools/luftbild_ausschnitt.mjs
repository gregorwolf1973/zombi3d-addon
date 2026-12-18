// 16.12.2026 Ausschnitt des amtlichen Luftbilds (client/welt/luftbild_*.jpg) mit Gitter in Spielkoordinaten, zum Ausmessen. Optional Bäume und Umrisse.
// Aufruf: node tools/luftbild_ausschnitt.mjs aus.jpg x0 z0 x1 z1 [Pixel je m = 10] [gitter m = 10]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const W = path.join(path.dirname(fileURLToPath(import.meta.url)), '../zombi3d/client/welt/'), sharp = createRequire(import.meta.url)('sharp');
const [aus, ...z] = process.argv.slice(2), [x0, z0, x1, z1, pm = 10, gi = 10] = z.map(Number), M = JSON.parse(fs.readFileSync(W + 'meta.json')), j = n => JSON.parse(fs.readFileSync(W + n));
const B = Math.round((x1 - x0) * pm), H = Math.round((z1 - z0) * pm), teile = [];
for (let a = 0; a < M.groesse / M.kachel; a++) for (let b = 0; b < M.groesse / M.kachel; b++) {
  const kx = M.xw + a * M.kachel, kz = M.zn + b * M.kachel, ax = Math.max(x0, kx), az = Math.max(z0, kz), ex = Math.min(x1, kx + M.kachel), ez = Math.min(z1, kz + M.kachel); if (ex <= ax || ez <= az) continue;
  const f = `${W}luftbild_${a}_${M.groesse / M.kachel - 1 - b}.jpg`, m = await sharp(f).metadata(), p = m.width / M.kachel, l = Math.round((ax - kx) * p), t = Math.round((az - kz) * p);
  teile.push({ input: await sharp(f).extract({ left: l, top: t, width: Math.min(m.width - l, Math.round((ex - ax) * p)), height: Math.min(m.height - t, Math.round((ez - az) * p)) }).resize(Math.round((ex - ax) * pm), Math.round((ez - az) * pm), { fit: 'fill' }).toBuffer(), left: Math.round((ax - x0) * pm), top: Math.round((az - z0) * pm) });
}
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${B}" height="${H}">`; const X = x => (x - x0) * pm, Z = v => (v - z0) * pm;
for (let x = Math.ceil(x0 / gi) * gi; x <= x1; x += gi) svg += `<line x1="${X(x)}" x2="${X(x)}" y1="0" y2="${H}" stroke="#ff0" stroke-opacity=".45"/><text x="${X(x) + 2}" y="14" font-size="14" fill="#ff0">${x}</text>`;
for (let v = Math.ceil(z0 / gi) * gi; v <= z1; v += gi) svg += `<line y1="${Z(v)}" y2="${Z(v)}" x1="0" x2="${B}" stroke="#ff0" stroke-opacity=".45"/><text x="2" y="${Z(v) - 2}" font-size="14" fill="#ff0">${v}</text>`;
if (!process.env.OHNE) { for (const r of j('haeuser_grund.json')) if (r.some(p => p[0] > x0 && p[0] < x1 && p[1] > z0 && p[1] < z1)) svg += `<polygon points="${r.map(p => X(p[0]) + ',' + Z(p[1])).join(' ')}" fill="none" stroke="#0ff" stroke-width="1.5"/>`;
  for (const b of j('baeume.json')) if (b[0] > x0 && b[0] < x1 && b[1] > z0 && b[1] < z1) svg += `<circle cx="${X(b[0])}" cy="${Z(b[1])}" r="6" fill="none" stroke="#f0f" stroke-width="2"/>`; }
await sharp({ create: { width: B, height: H, channels: 3, background: '#000' } }).composite([...teile, { input: Buffer.from(svg + '</svg>') }]).jpeg({ quality: 88 }).toFile(aus); console.log(aus, B, H);
