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
