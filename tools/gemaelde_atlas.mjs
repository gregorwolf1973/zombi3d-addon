// Gemälde für die Hauswände (0.35.0): setzt gemeinfreie Museumsbilder (CC0, Originale und quellen.json außerhalb des Repos) samt gezeichnetem Rahmen zu einem
// Atlas zusammen. Ausgaben: zombi3d/client/grafik/gemaelde.jpg und zombi3d/gemeinsam/gemaelde.mjs (Ausschnitt je Motiv). Braucht google-chrome.
// Aufruf:  node tools/gemaelde_atlas.mjs [Ordner mit den Originalen]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import os from 'node:os';
import { chromeStarten, tabOeffnen } from './cdp.mjs';

const hier = path.dirname(fileURLToPath(import.meta.url)), spiel = path.join(hier, '..', 'zombi3d');
const QUELLEN = process.argv[2] || path.join(hier, '..', '..', 'zombi3d-quellen', 'gemaelde');
const GROESSE = 1024, ZELLE = 256, LUFT = 3, RAHMEN = 15;   // px
// Rand der Aufnahme abschneiden (Anteil je Seite: Leinwandkante, schwarzer oder grauer Hintergrund)
const BESCHNITT = { aepfel_primeln: 0.032, blumen_glas: 0.035, selbstbildnis_rembrandt: 0.035, selbstbildnis_strohhut: 0.035, weizenfeld: 0.045, weinglas_obst: 0.022, sonnenblumen: 0.015, pflaumenkorb: 0.012 };
const RAHMEN_ART = ['gold', 'holz', 'schwarz'];
// Reihenfolge = Index im Atlas; Gruppen: Landschaften, Porträts, Stillleben
const MOTIVE = ['alpen_dents_du_midi', 'rocky_mountains', 'prater', 'gewitter_berge', 'schroon_mountain', 'weizenfeld', 'bergbach', 'graefin_szechenyi', 'maria_kitscher', 'selbstbildnis_rembrandt', 'selbstbildnis_strohhut', 'aepfel_primeln', 'blumen_glas', 'weinglas_obst', 'pflaumenkorb', 'sonnenblumen'];

const quellen = JSON.parse(fs.readFileSync(path.join(QUELLEN, 'quellen.json'), 'utf8'));
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'gemaelde-'));
fs.writeFileSync(path.join(tmp, 'leer.html'), '<!doctype html><meta charset="utf-8">');
const chrome = await chromeStarten({ port: 9657, gpu: false, flags: ['--allow-file-access-from-files'] });
try {
  const tab = await tabOeffnen(chrome.port, pathToFileURL(path.join(tmp, 'leer.html')).href);
  await tab.warteBis('document.readyState === "complete"', 20000);
  await tab.ev(`(() => { const c = document.createElement('canvas'); c.width = c.height = ${GROESSE}; window.atlas = c; const g = c.getContext('2d'); g.fillStyle = '#2a1d10'; g.fillRect(0, 0, c.width, c.height); })()`);
  const aus = [];
  for (const [i, name] of MOTIVE.entries()) {
    const q = quellen.find(e => e.name === name); if (!q) throw new Error('fehlt in quellen.json: ' + name);
    const url = pathToFileURL(path.resolve(QUELLEN, q.datei)).href;
    const r = await tab.ev(`(async () => {
      const im = new Image(); im.src = ${JSON.stringify(url)}; await im.decode();
      const b = ${BESCHNITT[name] ?? 0.008}, sx = im.naturalWidth * b, sy = im.naturalHeight * b, sw = im.naturalWidth - 2 * sx, sh = im.naturalHeight - 2 * sy;
      const R = ${RAHMEN}, platz = ${ZELLE - 2 * LUFT - 2 * RAHMEN}, f = platz / Math.max(sw, sh), bw = Math.round(sw * f), bh = Math.round(sh * f), w = bw + 2 * R, h = bh + 2 * R;
      const x = ${(i % 4) * ZELLE} + Math.floor((${ZELLE} - w) / 2), y = ${Math.floor(i / 4) * ZELLE} + Math.floor((${ZELLE} - h) / 2);
      const g = window.atlas.getContext('2d'), art = ${JSON.stringify(RAHMEN_ART[i % RAHMEN_ART.length])};
      const farben = { gold: ['#6d5220', '#d9b765', '#8f6f2c', '#f0d58a', '#5a431a'], holz: ['#2e1b0c', '#7a4d27', '#4a2c14', '#9a6a3c', '#24150a'], schwarz: ['#0d0c0b', '#2c2925', '#151311', '#b89a52', '#0a0908'] }[art];
      // Zellenrand in Rahmenfarbe füllen, damit beim Verkleinern (Mipmaps) nichts Fremdes durchblutet
      g.fillStyle = farben[0]; g.fillRect(x - ${LUFT}, y - ${LUFT}, w + ${2 * LUFT}, h + ${2 * LUFT});
      // Profil: Ringe von außen nach innen
      const ringe = [[0, farben[0]], [2, farben[1]], [5, farben[2]], [R - 5, farben[3]], [R - 2, farben[4]]];
      for (const [d, farbe] of ringe) { g.fillStyle = farbe; g.fillRect(x + d, y + d, w - 2 * d, h - 2 * d); }
      // Licht von oben links: obere und linke Leiste heller, untere und rechte dunkler
      const seite = (p, farbe) => { g.fillStyle = farbe; g.beginPath(); p.forEach(([a, c], k) => g[k ? 'lineTo' : 'moveTo'](x + a, y + c)); g.closePath(); g.fill(); };
      seite([[0, 0], [w, 0], [w - R, R], [R, R]], 'rgba(255,240,210,0.16)'); seite([[0, 0], [R, R], [R, h - R], [0, h]], 'rgba(255,240,210,0.07)');
      seite([[0, h], [R, h - R], [w - R, h - R], [w, h]], 'rgba(0,0,0,0.3)'); seite([[w, 0], [w, h], [w - R, h - R], [w - R, R]], 'rgba(0,0,0,0.18)');
      g.imageSmoothingQuality = 'high'; g.drawImage(im, sx, sy, sw, sh, x + R, y + R, bw, bh);
      g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 1.5; g.strokeRect(x + R, y + R, bw, bh);
      return [x, y, w, h];
    })()`);
    aus.push({ name, x: r[0], y: r[1], w: r[2], h: r[3] });
  }
  const jpg = await tab.ev(`window.atlas.toDataURL('image/jpeg', 0.86)`);
  const bild = path.join(spiel, 'client', 'grafik', 'gemaelde.jpg'); fs.writeFileSync(bild, Buffer.from(jpg.split(',')[1], 'base64'));
  const gruppe = n => (MOTIVE.indexOf(n) < 7 ? 'landschaft' : MOTIVE.indexOf(n) < 11 ? 'portraet' : 'stillleben');
  fs.writeFileSync(path.join(spiel, 'gemeinsam', 'gemaelde.mjs'), `// Erzeugt von tools/gemaelde_atlas.mjs – nicht von Hand ändern. Motive des Atlas client/grafik/gemaelde.jpg: x, y, w, h = Bild samt Rahmen in Bildpunkten.
// Alle Werke sind gemeinfrei und von den Museen unter CC0 freigegeben (Angaben: CREDITS.md).
export const ATLAS = ${GROESSE};
export const GEMAELDE = [
${aus.map(a => `  { name: '${a.name}', gruppe: '${gruppe(a.name)}', x: ${a.x}, y: ${a.y}, w: ${a.w}, h: ${a.h} },`).join('\n')}
];
`);
  console.log(`${aus.length} Motive, ${(fs.statSync(bild).size / 1024).toFixed(0)} KB → ${bild}`);
} finally { chrome.beenden(); }
process.exit(0);
