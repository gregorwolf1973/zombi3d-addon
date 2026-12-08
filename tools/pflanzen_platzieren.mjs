// Büsche, Blumen, Farne, Gras und Steine auf grüne Flächen setzen (0.11.1) → zombi3d/client/welt/pflanzen.json
// Grün = Luftbild-Pixel mit g deutlich über r und b; nicht in Häusern, nicht an Autos, Behältern, Baumstämmen. Fester Zufall (wiederholbar).
// Format: { arten: [name …], p: [[x, z, art, skala, drehung] …] } (x/z auf 0,1 m, Drehung in Grad). Aufruf: node tools/pflanzen_platzieren.mjs
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { ladeWelt } from '../zombi3d/server/welt.mjs';
import { imPolygon } from '../zombi3d/gemeinsam/kollision.mjs';
import { Hindernisse } from '../zombi3d/gemeinsam/hindernisse.mjs';
import { mitMassen } from '../zombi3d/gemeinsam/fahrzeuge.mjs';
import { rahmen } from '../zombi3d/gemeinsam/karte.mjs';
import { Raster } from '../zombi3d/gemeinsam/raster.mjs';
import { regelnAn, REGELN } from './pflanzen_regeln.mjs';
import { grasAusduennen, pruefer, GRAS_STAND } from './pflanzen_gras.mjs';

const ORDNER = process.env.ZOMBI3D_WELT || path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/welt');
const welt = ladeWelt(ORDNER), meta = welt.meta, R = rahmen(meta), KA = meta.kachel, k = welt.kollision;
k.setzeBuesche([]);   // die bisherigen Büsche zählen beim neuen Verteilen nicht
const autos = new Hindernisse(mitMassen(welt.autos)), hindAlt = k.hind; k.hind = null;
const bilder = {};
const NK = Math.round(meta.groesse / KA);
for (let i = 0; i < NK; i++) for (let j = 0; j < NK; j++) { const { data, info } = await sharp(path.join(ORDNER, `luftbild_${i}_${j}.jpg`)).raw().toBuffer({ resolveWithObject: true }); bilder[i + '_' + j] = { data, w: info.width, h: info.height, c: info.channels }; }
// Pixel am Weltpunkt (x, z): Kachel i (x), j (0 = Süd); Bildzeile 0 = kleinstes z der Kachel (wie die UV in client/welt.mjs)
const farbe = (x, z) => {
  const i = Math.min(NK - 1, Math.max(0, Math.floor((x - R.xw) / KA))), j = Math.min(NK - 1, Math.max(0, Math.floor((R.zs - z) / KA))), b = bilder[i + '_' + j];
  const x0 = R.xw + i * KA, z0 = R.zs - (j + 1) * KA, px = Math.min(b.w - 1, Math.floor((x - x0) / KA * b.w)), py = Math.min(b.h - 1, Math.floor((z - z0) / KA * b.h)), o = (py * b.w + px) * b.c;
  return [b.data[o], b.data[o + 1], b.data[o + 2]];
};
const gruen = (x, z) => { const [r, g, b] = farbe(x, z), s = r + g + b; return g > r * 1.06 && g > b * 1.04 && s > 110 && s < 560; };
const behaelter = Raster.vonPunkten(welt.behaelter, b => [b.x, b.z], 8);
const frei = (x, z, r) => !k.blockiert(x, z, r) && !(k.innen && k.innen.hausAn(x, z) >= 0) && !autos.trifft(x, z, r + 0.6) && !behaelter.bereich(x - 1.8, z - 1.8, x + 1.8, z + 1.8).some(b => Math.hypot(b.x - x, b.z - z) < 1.8)
  && !welt.start.some(s => Math.hypot(s.x - x, s.z - z) < 4) && x > R.xw + 4 && x < R.xe - 4 && z > R.zn + 4 && z < R.zs - 4;
let saat = 12345; const zufall = () => (saat = (saat * 1103515245 + 12345) % 2147483648) / 2147483648;
const ARTEN = ['Bush_Common', 'Bush_Common_Flowers', 'Plant_1_Big', 'Plant_7', 'Fern_1', 'Flower_3_Group', 'Flower_4_Group', 'Grass_Common_Short', 'Grass_Wispy_Short', 'Rock_Medium_1'];
const p = [], zahl = {};
const nimm = (x, z, art, s) => { p.push([+x.toFixed(1), +z.toFixed(1), art, +s.toFixed(2), Math.floor(zufall() * 360)]); zahl[ARTEN[art]] = (zahl[ARTEN[art]] ?? 0) + 1; };
for (let gx = R.xw + 2; gx < R.xe - 2; gx += 2.2) for (let gz = R.zn + 2; gz < R.zs - 2; gz += 2.2) {
  const x = gx + (zufall() - 0.5) * 2, z = gz + (zufall() - 0.5) * 2;
  if (!gruen(x, z)) continue;
  const w = zufall();
  if (w < 0.045) { if (frei(x, z, 0.9)) nimm(x, z, zufall() < 0.75 ? 0 : 1, 0.7 + zufall() * 0.6); }
  else if (w < 0.075) { if (frei(x, z, 0.4)) nimm(x, z, 2 + Math.floor(zufall() * 5), 0.8 + zufall() * 0.6); }
  else if (w < 0.08) { if (frei(x, z, 0.5)) nimm(x, z, 9, 0.5 + zufall() * 0.7); }
  else if (w < 0.5) { if (frei(x, z, 0.2)) nimm(x, z, zufall() < 0.6 ? 7 : 8, 0.45 + zufall() * 0.35); }   // Gras knöchel- bis kniehoch
}
k.hind = hindAlt;
// E11: Größen und Menge nachträglich, damit die Zufallsfolge gleich bleibt; danach Gras nur unter Bäumen und auf großen Wiesen dicht (pflanzen_gras.mjs)
const fertig = grasAusduennen(ARTEN, regelnAn(ARTEN, p), pruefer(ORDNER));
fs.writeFileSync(path.join(ORDNER, 'pflanzen.json'), JSON.stringify({ hinweis: 'tools/pflanzen_platzieren.mjs, Quaternius Stylized Nature MegaKit (CC0)', arten: ARTEN, regeln: REGELN, gras: GRAS_STAND, p: fertig }));
console.log(p.length, '→', fertig.length, 'Pflanzen (vor den Regeln:', JSON.stringify(zahl) + ')', (fs.statSync(path.join(ORDNER, 'pflanzen.json')).size / 1024).toFixed(0) + ' KB');
// 0.37.0: Einzelbäume, deren Stamm im Grundriss eines Hauses steht (Baumdaten über Dächern), entfallen – im begehbaren Haus sperrten sie Zimmer und Treppen
{
  const ringe = Raster.vonRingen(k.polys.map(p => p.ring), 1, 16), alt = JSON.parse(fs.readFileSync(path.join(ORDNER, 'baeume.json'), 'utf8'));
  const neu = alt.filter(([x, z]) => !ringe.bei(x, z).some(r => imPolygon(r, x, z)));
  if (neu.length !== alt.length) { fs.writeFileSync(path.join(ORDNER, 'baeume.json'), JSON.stringify(neu)); console.log('Bäume im Haus entfernt:', alt.length - neu.length, 'von', alt.length); }
}
// 0.33.0: große Büsche sind Hindernisse – störende entfernen, Baumstämme prüfen (schreibt pflanzen.json und baeume.json)
const { pruefen } = await import('./hindernisse_pruefen.mjs'), e = pruefen(ORDNER);
fs.writeFileSync(path.join(ORDNER, 'pflanzen.json'), JSON.stringify(e.pflanzen)); fs.writeFileSync(path.join(ORDNER, 'baeume.json'), JSON.stringify(e.baeume));
console.log('Büsche entfernt:', JSON.stringify(e.entfernt), '· Bäume gedeckelt:', e.gedeckelt.length, '· noch abgeschnitten:', e.offen.length);
