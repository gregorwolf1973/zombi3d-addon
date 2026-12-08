// Pläne der begehbaren Häuser lesen (0.37.0): client/welt/innen/index.json + k<Nr>.json je Weltkachel (tools/innen_vorbereiten.mjs). Der Server hält alle,
// der Client lädt nur die Kacheln der Umgebung (client/innenkacheln.mjs). Ohne Verzeichnis `innen/` gilt noch die alte Gesamtdatei innen.json.
import fs from 'node:fs';
import path from 'node:path';

export function ladeInnenDaten(ordner) {
  const alt = path.join(ordner, 'innen.json'), dir = path.join(ordner, 'innen');
  if (!fs.existsSync(path.join(dir, 'index.json'))) return fs.existsSync(alt) ? JSON.parse(fs.readFileSync(alt, 'utf8')) : null;
  const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')), haeuser = [];
  for (const k of new Set(index.haeuser.map(h => h[1]))) haeuser.push(...JSON.parse(fs.readFileSync(path.join(dir, `k${k}.json`), 'utf8')).haeuser);
  haeuser.sort((a, b) => a.nr - b.nr);   // wie früher in der Gesamtdatei: nach Haus-Nummer
  return { version: index.version, haeuser };
}
