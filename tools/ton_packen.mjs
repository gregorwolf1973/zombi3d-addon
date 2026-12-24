// Töne eines Ordners zur Sammeldatei der PC-Fassung packen (server/tonpaket.mjs). Aufruf (tools/pc_paket.py): node tools/ton_packen.mjs <Ordner> <Zieldatei>
import fs from 'node:fs';
import path from 'node:path';
import { packen, auspacken } from '../zombi3d/server/tonpaket.mjs';

const [ordner, ziel] = process.argv.slice(2);
if (!ordner || !ziel) { console.error('Aufruf: node tools/ton_packen.mjs <Ordner> <Zieldatei>'); process.exit(1); }
const dateien = fs.readdirSync(ordner).filter(f => /\.(mp3|ogg|wav)$/i.test(f)).sort().map(f => [f, fs.readFileSync(path.join(ordner, f))]);
if (!dateien.length) { console.error('keine Töne in ' + ordner); process.exit(1); }
fs.writeFileSync(ziel, packen(dateien));
const zurueck = auspacken(fs.readFileSync(ziel));
for (const [n, b] of dateien) if (!zurueck.get(n)?.equals(b)) { console.error('Gegenprobe falsch: ' + n); process.exit(1); }
console.log(`Töne: ${dateien.length} Dateien in ${path.basename(ziel)} (${(fs.statSync(ziel).size / 1e6).toFixed(1)} MB), Gegenprobe gleich`);
