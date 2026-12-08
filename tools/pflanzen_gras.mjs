// Gras seltener (zweite Filterstufe nach pflanzen_regeln.mjs): dicht bleibt es nur unter Bäumen (Baum im Umkreis 4 m) und auf großen Wiesen (mindestens 85 %
// Gras oder Wald im Bodenraster bis 10 m nach jeder Seite), sonst steht nur noch ab und zu ein Büschel. Welche Büschel bleiben, entscheidet ein fester Zufall aus dem
// Ort; andere Pflanzen und Steine bleiben unverändert. Der Merker `gras` in pflanzen.json verhindert, dass ein zweiter Lauf weiter ausdünnt.
// Direktaufruf (auf eine vorhandene Liste ohne Merker): node tools/pflanzen_gras.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Boden } from '../zombi3d/gemeinsam/boden.mjs';
import { hashText, mulberry32 } from '../zombi3d/gemeinsam/zufall.mjs';
import { Raster } from '../zombi3d/gemeinsam/raster.mjs';

export const GRAS_STAND = 'v1';
export const GRAS_ARTEN = new Set(['Grass_Common_Short', 'Grass_Wispy_Short']);
export const BAUM_NAH = 4, WIESE_UMKREIS = 10, WIESE_ANTEIL = 0.85;   // m, m (Fenster 21 × 21 m), Anteil
export const BEHALTEN_DICHT = 0.9, BEHALTEN_SONST = 0.1;
const GRUEN = new Set(['gras', 'wald']);

// Prüffunktion (x, z) → dicht? aus den Weltdaten: baeume = [[x, z, h]], boden = Boden
export function dichtPruefer(baeume, boden) {
  const gitter = Raster.vonPunkten(baeume, b => b, 16);
  return (x, z) => {
    if (gitter.bereich(x - BAUM_NAH, z - BAUM_NAH, x + BAUM_NAH, z + BAUM_NAH).some(([bx, bz]) => Math.hypot(bx - x, bz - z) <= BAUM_NAH)) return true;
    let n = 0, gruen = 0;
    for (let a = -WIESE_UMKREIS; a <= WIESE_UMKREIS; a++) for (let b = -WIESE_UMKREIS; b <= WIESE_UMKREIS; b++) { n++; if (GRUEN.has(boden.bei(x + a, z + b))) gruen++; }
    return gruen / n >= WIESE_ANTEIL;
  };
}
export const behalten = (x, z, dicht) => mulberry32(hashText(`gras ${x},${z}`))() < (dicht ? BEHALTEN_DICHT : BEHALTEN_SONST);
export const grasAusduennen = (arten, p, dicht) => p.filter(([x, z, art]) => !GRAS_ARTEN.has(arten[art]) || behalten(x, z, dicht(x, z)));
// Prüffunktion aus einem Weltordner
export function pruefer(ordner) {
  const json = n => JSON.parse(fs.readFileSync(path.join(ordner, n)));
  return dichtPruefer(json('baeume.json'), new Boden(new Uint8Array(fs.readFileSync(path.join(ordner, 'boden.bin'))), json('meta.json')));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ordner = process.env.ZOMBI3D_WELT || path.join(path.dirname(fileURLToPath(import.meta.url)), '../zombi3d/client/welt'), datei = path.join(ordner, 'pflanzen.json'), d = JSON.parse(fs.readFileSync(datei));
  if (d.gras === GRAS_STAND) console.log('Gras ist schon ausgedünnt – nichts zu tun.');
  else {
    const dicht = pruefer(ordner), p = grasAusduennen(d.arten, d.p, dicht);
    const zahl = (liste, nurDicht) => liste.filter(([x, z, art]) => GRAS_ARTEN.has(d.arten[art]) && (nurDicht === undefined || dicht(x, z) === nurDicht)).length;
    console.log(`Pflanzen ${d.p.length} → ${p.length}, Gras ${zahl(d.p)} → ${zahl(p)} (dicht ${zahl(d.p, true)} → ${zahl(p, true)}, sonst ${zahl(d.p, false)} → ${zahl(p, false)})`);
    fs.writeFileSync(datei, JSON.stringify({ ...d, gras: GRAS_STAND, p }));
  }
}
