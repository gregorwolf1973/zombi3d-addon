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

// ---------- 0.99.264 Gregor 14.12. „Mündungsfeuer verbessern“ (Vorbilder: MG3 mit sternförmiger Flammenblüte aus dem Feuerdämpfer; Pistole mit wolkigem Feuerball
// und orangem Ring) – Form je Waffe: mg = Blüte aus 6 Blättern, gewehr = 4 kleine Blätter + Flamme nach vorn, pistole = Feuerball, glimmen = mit Schalldämpfer.
export const FLAMMEN_FORM = Object.freeze({ mg3: 'mg', mg5: 'mg', pkm: 'mg', gewehr: 'gewehr', ak: 'gewehr', akgp: 'gewehr', scharf: 'gewehr', g28: 'gewehr', pistole: 'pistole', schrot: 'pistole' });
export const flammenForm = (art, gedaempft = false) => (gedaempft && FLAMMEN_FORM[art] ? 'glimmen' : FLAMMEN_FORM[art] ?? null);
// 24.12. Gregor: „MG-Mündungsfeuer vergrößern“ – Blätter der MG rund die Hälfte länger (1,0/1,35 → 1,55/1,95)
export const BLUETE = Object.freeze({ mg: { blaetter: 6, laenge: [1.55, 1.95], vor: 0.3 }, gewehr: { blaetter: 4, laenge: [0.45, 0.65], vor: 0.45 } });   // laenge: × Größe (Tag, Nacht); vor: Neigung nach vorn (rad)

// ein Flammenblatt (Vorbild MG3-Foto): klares, längliches Oval – an der Mündung schmal und weiß-gelb, bauchig gelb, Rand und Spitze orange, weich auslaufend
function blattBild() {
  const [c, g] = leinwand(128, 64), r = zufallsfolge(23);
  const oval = (x0, x1, h) => { g.beginPath(); g.moveTo(x0, 32); g.bezierCurveTo(x0 + (x1 - x0) * 0.25, 32 - h * 1.15, x1 - (x1 - x0) * 0.15, 32 - h, x1, 32); g.bezierCurveTo(x1 - (x1 - x0) * 0.15, 32 + h, x0 + (x1 - x0) * 0.25, 32 + h * 1.15, x0, 32); g.closePath(); };
  g.filter = 'blur(3px)';
  const aussen = g.createLinearGradient(2, 0, 124, 0); aussen.addColorStop(0, 'rgba(255,200,90,0.9)'); aussen.addColorStop(0.6, 'rgba(255,140,30,0.75)'); aussen.addColorStop(1, 'rgba(240,80,10,0.35)');
  g.fillStyle = aussen; oval(2, 124, 22); g.fill();
  g.globalCompositeOperation = 'lighter'; g.filter = 'blur(2px)';
  const innen = g.createLinearGradient(4, 0, 112, 0); innen.addColorStop(0, 'rgba(255,255,240,1)'); innen.addColorStop(0.5, 'rgba(255,235,150,0.85)'); innen.addColorStop(1, 'rgba(255,190,80,0)');
  g.fillStyle = innen; oval(4, 112, 13); g.fill();
  g.filter = 'blur(1.5px)';   // unruhige Flammenstruktur
  for (let k = 0; k < 18; k++) { const x = 20 + r() * 95, y = 32 + (r() - 0.5) * 26 * Math.sin((x - 4) / 120 * Math.PI), rad = 3 + r() * 6; g.fillStyle = `rgba(255,${Math.round(150 + r() * 80)},60,0.25)`; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill(); }
  g.filter = 'none';
  return textur(c);
}
let blatt = null;
export const blattTextur = () => (blatt ??= blattBild());

// Blüte als EINE Geometrie (ein Zeichenaufruf): n Blätter quer um die Laufachse (+x), um `vor` nach vorn geneigt, jedes aus zwei gekreuzten Flächen.
// Länge 1 = längstes Blatt; Breite ~0,55 der Länge. Mehrere Varianten (Saat) mit ungleichen Blättern und Winkeln.
export function blueteGeo(n, saat, vor) {
  const r = zufallsfolge(saat), pos = [], uv = [], idx = [];
  for (let i = 0; i < n; i++) {
    const phi = (i + (r() - 0.5) * 0.35) / n * Math.PI * 2, tau = vor * (0.7 + r() * 0.6), L = 0.7 + r() * 0.3, B = L * (0.56 + r() * 0.1);
    const rad = [0, Math.cos(phi), Math.sin(phi)], d = [Math.sin(tau), rad[1] * Math.cos(tau), rad[2] * Math.cos(tau)];   // Blattrichtung
    const tang = [0, -Math.sin(phi), Math.cos(phi)], quer2 = [d[1] * tang[2] - d[2] * tang[1], d[2] * tang[0] - d[0] * tang[2], d[0] * tang[1] - d[1] * tang[0]];   // zweite Fläche: Blattrichtung × Tangente
    for (const q of [tang, quer2]) {
      const b = pos.length / 3;
      for (const [s, h] of [[0, -0.5], [1, -0.5], [1, 0.5], [0, 0.5]]) { pos.push(d[0] * L * s + q[0] * B * h, d[1] * L * s + q[1] * B * h, d[2] * L * s + q[2] * B * h); uv.push(s, h + 0.5); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
const geos = {};
export const blueteGeos = form => (geos[form] ??= [7, 31, 83].map(s => blueteGeo(BLUETE[form].blaetter, s + BLUETE[form].blaetter, BLUETE[form].vor)));

// Feuerball der Pistole: wolkige Kugel (heller Kern, ausgefranster Rand) mit dünnem orangem Ring außen
function feuerball(saat) {
  const [c, g] = leinwand(128, 128), r = zufallsfolge(saat); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 30; i++) {
    const w = r() * Math.PI * 2, a = r() ** 0.7 * 30, x = 64 + Math.cos(w) * a, y = 64 + Math.sin(w) * a, rad = 12 + r() * 16, hell = 1 - a / 34;
    const v = g.createRadialGradient(x, y, 0, x, y, rad); v.addColorStop(0, `rgba(255,${Math.round(190 + 60 * hell)},${Math.round(90 + 140 * hell)},0.45)`); v.addColorStop(1, 'rgba(255,110,20,0)');
    g.fillStyle = v; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  const k = g.createRadialGradient(64, 64, 0, 64, 64, 26); k.addColorStop(0, 'rgba(255,253,235,0.9)'); k.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = k; g.beginPath(); g.arc(64, 64, 26, 0, Math.PI * 2); g.fill();
  g.globalCompositeOperation = 'source-over'; g.lineWidth = 2 + r() * 1.5; const a0 = r() * 6.28;   // Ring: nur ein Teil des Umfangs deutlich (wie die Druckwelle im Bild)
  g.filter = 'blur(1px)'; for (let s = 0; s < 2; s++) { g.strokeStyle = `rgba(255,${110 + s * 30},30,${0.42 - s * 0.16})`; g.beginPath(); g.ellipse(64, 64, 50 - s * 3, 47 - s * 3, a0, a0 + 0.6, a0 + 0.6 + 3.6 + r()); g.stroke(); } g.filter = 'none';
  return textur(c);
}
let baelle = null;
export const feuerbaelle = () => (baelle ??= [13, 59, 101].map(feuerball));

// Blüte von hinten (Ego-Sicht): n breite Blätter gleichmäßig verteilt um einen hellen Kern
function bluetenStern(n, saat) {
  const [c, g] = leinwand(128, 128), r = zufallsfolge(saat); g.translate(64, 64); g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const w = (i + (r() - 0.5) * 0.3) / n * Math.PI * 2, lang = 44 + r() * 18, breit = 11 + r() * 6;
    g.save(); g.rotate(w);
    const v = g.createLinearGradient(0, 0, lang, 0); v.addColorStop(0, 'rgba(255,240,190,0.95)'); v.addColorStop(0.5, 'rgba(255,180,70,0.75)'); v.addColorStop(1, 'rgba(255,100,15,0)');
    g.fillStyle = v; g.beginPath(); g.moveTo(4, -3); g.bezierCurveTo(lang * 0.35, -breit * 1.2, lang * 0.95, -breit * 0.9, lang, 0); g.bezierCurveTo(lang * 0.95, breit * 0.9, lang * 0.35, breit * 1.2, 4, 3); g.closePath(); g.fill(); g.restore();
  }
  const k = g.createRadialGradient(0, 0, 0, 0, 0, 20); k.addColorStop(0, 'rgba(255,253,235,1)'); k.addColorStop(1, 'rgba(255,190,90,0)'); g.fillStyle = k; g.beginPath(); g.arc(0, 0, 20, 0, Math.PI * 2); g.fill();
  return textur(c);
}
function glimmBild() {
  const [c, g] = leinwand(64, 64), k = g.createRadialGradient(32, 32, 0, 32, 32, 30); k.addColorStop(0, 'rgba(255,225,160,0.7)'); k.addColorStop(0.35, 'rgba(255,150,60,0.25)'); k.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = k; g.beginPath(); g.arc(32, 32, 30, 0, Math.PI * 2); g.fill(); return textur(c);
}
let egoB = null, glimm = null;
export const glimmTextur = () => (glimm ??= glimmBild());
// Sprite-Bild der Ego-Sicht je Form (zufällige Variante); null = bisheriger Stern
export function egoBild(form) {
  egoB ??= { mg: [5, 17, 29].map(s => bluetenStern(6, s)), gewehr: [3, 37, 71].map(s => bluetenStern(4, s)) };
  if (form === 'pistole') return feuerbaelle()[Math.floor(Math.random() * 3)];
  if (form === 'glimmen') return glimmTextur();
  return egoB[form]?.[Math.floor(Math.random() * 3)] ?? blitzWahl();
}
