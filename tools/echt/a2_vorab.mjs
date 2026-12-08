// 0.91.0 Bundeswehr-Grundkörper bw_a2 („Ukrainian Soldier“ von doctortex, CC BY 4.0): die helle ukrainische Pixeltarnung (Sand, Khaki, Braun) wird zu Flecktarn.
// Wie tools/soldaten_flecktarn.mjs: Tarnfläche erkennen, Muster einsetzen, Falten und Nähte bleiben als Schattierung (fein geglättete gegen weit geglättete Helligkeit).
// Haut, Schwarzes, Oliv und Metall bleiben. Läuft als vorab(doc) in figur_bauen.mjs (vor dem Backen), ändert nur die Diffus-Texturen.
import sharp from 'sharp';
import { flecktarn } from '../soldaten_flecktarn.mjs';

function hsl(r, g, b) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1)); let hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hh *= 60; if (hh < 0) hh += 360;
  return [hh, s, l];
}
// helle Pixeltarnung: sandige bis braune Töne, mäßig gesättigt (Haut ist röter und gesättigter, Oliv grüner)
export const istUkrTarn = (r, g, b) => { const [hh, s, l] = hsl(r, g, b); return l > 0.16 && l < 0.9 && s > 0.05 && s < 0.42 && hh > 24 && hh < 62; };

export async function tarnUmfaerben(png, saat = 11) {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true }), w = info.width, h = info.height, rgb = data;
  const tarn = new Uint8Array(w * h); let n = 0;
  for (let p = 0; p < w * h; p++) if (istUkrTarn(rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2])) { tarn[p] = 1; n++; }
  if (n / (w * h) < 0.12) return null;   // Haut- oder Ausrüstungsblatt ohne nennenswerte Tarnfläche: lassen
  // Lücken schließen (dunkle Pixel der Tarnung): Nachbarn im 5×5-Feld überwiegend Tarnung und nicht ganz dunkel
  const tarn2 = tarn.slice();
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const p = y * w + x; if (tarn[p]) continue;
    const [, s, l] = hsl(rgb[p * 3], rgb[p * 3 + 1], rgb[p * 3 + 2]); if (s > 0.45 || l < 0.1) continue;
    let k = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) k += tarn[p + dy * w + dx]; if (k >= 14) tarn2[p] = 1;
  }
  const m = Math.max(1, Math.round(w / 2048 * 11) | 1);
  const glatt = await sharp(rgb, { raw: { width: w, height: h, channels: 3 } }).greyscale().median(m).blur(1.2 * w / 2048 + 0.3).raw().toBuffer();   // Pixelmuster weg, Falten bleiben
  const weit = await sharp(glatt, { raw: { width: w, height: h, channels: 1 } }).blur(40 * w / 2048).raw().toBuffer();
  const muster = flecktarn(w, h, saat, w / 2048), aus = Buffer.from(rgb);
  for (let p = 0; p < w * h; p++) {
    if (!tarn2[p]) continue;
    const sh = Math.max(0.55, Math.min(1.35, (glatt[p] + 4) / (weit[p] + 4))), l = Math.max(0.72, Math.min(1.1, weit[p] / 160));
    for (let c = 0; c < 3; c++) aus[p * 3 + c] = Math.min(255, Math.round(muster[p * 3 + c] * sh * l));
  }
  return { png: await sharp(aus, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer(), anteil: tarn2.reduce((a, b) => a + b, 0) / (w * h) };
}

// vorab für figur_bauen.mjs: Diffus-Texturen (Spec-Gloss) bzw. Grundfarbe umfärben
export const vorabA2 = () => async doc => {
  const fertig = new Set(); let i = 0;
  for (const mat of doc.getRoot().listMaterials()) {
    const sg = mat.getExtension('KHR_materials_pbrSpecularGlossiness'), tex = sg?.getDiffuseTexture?.() ?? mat.getBaseColorTexture(); if (!tex || fertig.has(tex)) continue;
    fertig.add(tex); const r = await tarnUmfaerben(tex.getImage(), 11 + i++);
    if (r) { tex.setImage(r.png).setMimeType('image/png'); console.log(`  Flecktarn: ${mat.getName()} ${(r.anteil * 100).toFixed(0)} % der Textur`); }
  }
};
