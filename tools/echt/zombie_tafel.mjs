// Tafel aus Bildschirmfotos: zombie_tafel.mjs <ordner> <ausgabe.jpg> <vorsatz> [spalten=4] [x,y,b,h Ausschnitt] [Maßstab=0.5]  – setzt alle Bilder <vorsatz>*.png im Raster zusammen (Name unten eingeblendet)
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
const [ordner, aus, vor, sp = '4', rg = '250,230,740,490', ms = '0.5'] = process.argv.slice(2);
const [x, y, b, h] = rg.split(',').map(Number), w = Math.round(b * +ms), hh = Math.round(h * +ms), spalten = +sp;
const dateien = fs.readdirSync(ordner).filter(f => f.startsWith(vor) && f.endsWith('.png')).sort();
const zeilen = Math.ceil(dateien.length / spalten), teile = [];
for (const [i, f] of dateien.entries()) {
  const bild = await sharp(path.join(ordner, f)).extract({ left: x, top: y, width: b, height: h }).resize(w, hh).toBuffer();
  const beschr = Buffer.from(`<svg width="${w}" height="16" xmlns="http://www.w3.org/2000/svg"><rect width="${w}" height="16" fill="#000" fill-opacity="0.6"/><text x="4" y="12" font-size="11" fill="#fff" font-family="sans-serif">${f.replace('.png', '')}</text></svg>`);
  teile.push({ input: bild, left: (i % spalten) * w, top: Math.floor(i / spalten) * hh }, { input: beschr, left: (i % spalten) * w, top: Math.floor(i / spalten) * hh + hh - 16 });
}
await sharp({ create: { width: spalten * w, height: zeilen * hh, channels: 3, background: '#222' } }).composite(teile).jpeg({ quality: 88 }).toFile(aus);
console.log(dateien.length, 'Bilder →', aus);
