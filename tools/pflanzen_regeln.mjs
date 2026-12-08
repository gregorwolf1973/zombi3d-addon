// Größen-/Mengenregeln für pflanzen.json (E11): Blumengruppen und große Blattpflanze waren 1,6–3,5 m hoch → kniehoch und nur noch jede dritte;
// Steine auf 10 % der Größe. Nachbearbeitung der fertigen Liste: die Zufallsfolge von pflanzen_platzieren.mjs bleibt unberührt, alle anderen Pflanzen stehen wie vorher.
// Direktaufruf (einmalig auf eine vorhandene Liste ohne Feld `regeln`): node tools/pflanzen_regeln.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REGELN = 'e11';
const SKALA_VON = 0.8, SKALA_BIS = 1.4;   // Streuung der Skala aus pflanzen_platzieren.mjs (Büschelpflanzen)
// modell: Höhe des Modells in m bei Skala 1; von/bis: Zielhöhe in m
export const NIEDRIG = { Flower_3_Group: { modell: 2.05, von: 0.3, bis: 0.6 }, Flower_4_Group: { modell: 2.49, von: 0.3, bis: 0.6 }, Plant_1_Big: { modell: 2.35, von: 0.4, bis: 0.7 } };
export const JEDE_NTE = 3, STEIN_FAKTOR = 0.1;

export function regelnAn(arten, p) {
  const zahl = {}, aus = [];
  for (const e of p) {
    const [x, z, art, s, dreh] = e, name = arten[art], r = NIEDRIG[name];
    if (r) {
      zahl[name] = (zahl[name] ?? 0) + 1;
      if ((zahl[name] - 1) % JEDE_NTE) continue;
      const t = Math.max(0, Math.min(1, (s - SKALA_VON) / (SKALA_BIS - SKALA_VON))), rand = 0.005;   // Rand gegen das Runden
      aus.push([x, z, art, +((r.von + rand + t * (r.bis - r.von - 2 * rand)) / r.modell).toFixed(3), dreh]);
    } else if (name === 'Rock_Medium_1') aus.push([x, z, art, +(s * STEIN_FAKTOR).toFixed(3), dreh]);
    else aus.push(e);
  }
  return aus;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const datei = path.join(process.env.ZOMBI3D_WELT || path.join(path.dirname(fileURLToPath(import.meta.url)), '../zombi3d/client/welt'), 'pflanzen.json'), d = JSON.parse(fs.readFileSync(datei));
  if (d.regeln === REGELN) console.log('Regeln sind schon angewendet – nichts zu tun.');
  else { const p = regelnAn(d.arten, d.p); console.log(d.p.length, '→', p.length, 'Pflanzen'); fs.writeFileSync(datei, JSON.stringify({ ...d, regeln: REGELN, p })); }
}
