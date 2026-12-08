// PNG-Teil von tools/logo_bauen.py: liest von der Standardeingabe [{ datei, svg }] und rendert jedes SVG in seiner Pixelgröße mit sharp (librsvg).
import sharp from 'sharp';

let ein = ''; for await (const stueck of process.stdin) ein += stueck;
for (const { datei, svg } of JSON.parse(ein)) await sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toFile(datei);
