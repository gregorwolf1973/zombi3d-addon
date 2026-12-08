// Unkomprimierte TGA (24/32 Bit, Typ 2 – so liegen die Rocketbox-Texturen vor) lesen: { width, height, channels, data (RGB/RGBA, erste Zeile oben) }
import fs from 'node:fs';
export function tgaLesen(datei) {
  const b = fs.readFileSync(datei), typ = b[2], w = b.readUInt16LE(12), h = b.readUInt16LE(14), bpp = b[16], k = bpp / 8, oben = !!(b[17] & 0x20);
  if (typ !== 2 || (bpp !== 24 && bpp !== 32) || b[1] !== 0) throw new Error(`TGA-Form nicht unterstützt (${datei}: Typ ${typ}, ${bpp} Bit)`);
  const ab = 18 + b[0]; if (b.length < ab + w * h * k) throw new Error('TGA zu kurz: ' + datei);
  const data = Buffer.alloc(w * h * k);
  for (let y = 0; y < h; y++) {
    const q = ab + (oben ? y : h - 1 - y) * w * k, z = y * w * k;
    for (let x = 0; x < w * k; x += k) { data[z + x] = b[q + x + 2]; data[z + x + 1] = b[q + x + 1]; data[z + x + 2] = b[q + x]; if (k === 4) data[z + x + 3] = b[q + x + 3]; }
  }
  return { width: w, height: h, channels: k, data };
}
