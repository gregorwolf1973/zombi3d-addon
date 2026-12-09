// 0.58.0 Mündungsfeuer: selbst gezeichnete Sterne (heller Kern, unterschiedlich lange Zacken) und eine Feuerzunge für Turmwaffen. Vier Sternformen im Wechsel.
import * as THREE from 'three';

const leinwand = (b, h) => { const c = document.createElement('canvas'); c.width = b; c.height = h; return [c, c.getContext('2d')]; };
const textur = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
function zufallsfolge(s) { return () => (s = (s * 48271) % 2147483647) / 2147483647; }

function stern(saat) {
  const [c, g] = leinwand(128, 128), r = zufallsfolge(saat), n = 4 + Math.floor(r() * 4);
  g.translate(64, 64); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const w = (i + r() * 0.6) / n * Math.PI * 2, lang = 30 + r() * 33, breit = 5 + r() * 7;
    g.save(); g.rotate(w);
    const v = g.createLinearGradient(0, 0, lang, 0); v.addColorStop(0, 'rgba(255,235,170,0.95)'); v.addColorStop(0.55, 'rgba(255,150,40,0.7)'); v.addColorStop(1, 'rgba(255,90,10,0)');
    g.fillStyle = v; g.beginPath(); g.moveTo(0, -breit); g.quadraticCurveTo(lang * 0.45, -breit * 0.5, lang, 0); g.quadraticCurveTo(lang * 0.45, breit * 0.5, 0, breit); g.closePath(); g.fill(); g.restore();
  }
  const k = g.createRadialGradient(0, 0, 0, 0, 0, 30); k.addColorStop(0, 'rgba(255,252,230,1)'); k.addColorStop(0.4, 'rgba(255,200,100,0.75)'); k.addColorStop(1, 'rgba(255,130,30,0)');
  g.fillStyle = k; g.beginPath(); g.arc(0, 0, 30, 0, Math.PI * 2); g.fill();
  return textur(c);
}
let sterne = null;
export const blitzSterne = () => (sterne ??= [11, 57, 131, 977].map(stern));
export const blitzWahl = () => blitzSterne()[Math.floor(Math.random() * 4)];

// Feuerzunge: links (u = 0) an der Mündung, nach rechts ausfransend
export function zungenTextur() {
  const [c, g] = leinwand(256, 96), r = zufallsfolge(5); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const t = r(), x = 12 + t * 190, y = 48 + (r() - 0.5) * 34 * Math.sin(Math.min(1, t * 1.4) * Math.PI), rad = 10 + 24 * Math.sin(Math.min(1, t * 1.15 + 0.08) * Math.PI) * (0.5 + r() * 0.5);
    const v = g.createRadialGradient(x, y, 0, x, y, rad); const hell = 1 - t;
    v.addColorStop(0, `rgba(255,${Math.round(150 + 100 * hell)},${Math.round(40 + 160 * hell * hell)},0.6)`); v.addColorStop(1, 'rgba(255,80,0,0)');
    g.save(); g.translate(x, y); g.scale(1.9, 1); g.translate(-x, -y); g.fillStyle = v; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); g.restore();
  }
  return textur(c);
}

// Gregor 8.12. (Vorlage: Nachtfoto eines Sturmgewehrs): Mündungsfeuer einer Handwaffe – unruhige, schmale Flamme nach vorn (u = 0 an der Mündung) und kurze
// Zacken quer aus dem Mündungsfeuerdämpfer. Auf zwei gekreuzten Flächen längs des Laufs gezeichnet (client/schusseffekte.mjs), drei Formen im Wechsel.
function gewehrFlamme(saat) {
  const [c, g] = leinwand(256, 128), r = zufallsfolge(saat); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 22; i++) {   // Flamme: viele gestreckte Flecken, vorn schmal und ausgefranst
    const t = r() ** 0.8, x = 26 + t * 205, y = 64 + (r() - 0.5) * (26 - 14 * t), rad = (15 - 8 * t) * (0.6 + r() * 0.7), hell = 1 - t;
    const v = g.createRadialGradient(x, y, 0, x, y, rad); v.addColorStop(0, `rgba(255,${Math.round(170 + 80 * hell)},${Math.round(70 + 170 * hell * hell)},0.7)`); v.addColorStop(1, 'rgba(255,90,10,0)');
    g.save(); g.translate(x, y); g.scale(2.6, 1); g.translate(-x, -y); g.fillStyle = v; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); g.restore();
  }
  for (const sgn of [-1, 1]) {   // Zacken quer, leicht nach vorn geneigt
    const lang = 34 + r() * 22, x0 = 22 + r() * 8, nach = 8 + r() * 16;
    const v = g.createLinearGradient(x0, 64, x0 + nach, 64 + sgn * lang); v.addColorStop(0, 'rgba(255,240,190,0.95)'); v.addColorStop(0.5, 'rgba(255,160,50,0.6)'); v.addColorStop(1, 'rgba(255,90,10,0)');
    g.fillStyle = v; g.beginPath(); g.moveTo(x0 - 7, 64); g.lineTo(x0 + nach, 64 + sgn * lang); g.lineTo(x0 + 9, 64); g.closePath(); g.fill();
  }
  const k = g.createRadialGradient(26, 64, 0, 26, 64, 22); k.addColorStop(0, 'rgba(255,253,235,1)'); k.addColorStop(0.5, 'rgba(255,210,120,0.7)'); k.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = k; g.beginPath(); g.arc(26, 64, 22, 0, Math.PI * 2); g.fill();
  return textur(c);
}
let flammen = null;
export const gewehrFlammen = () => (flammen ??= [3, 41, 97].map(gewehrFlamme));
