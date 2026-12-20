// Zeichen der markanten Gebäude (selbst gezeichnet, Canvas 2D) – gemeinsam für die Fassadenschilder (client/schilder.mjs) und die Karte (client/minikarte.mjs).
import { ORT_ARTEN } from '../gemeinsam/orte.mjs';

// Sinnbild in der Mitte (x, y), halbe Größe r, Farbe f (Hintergrund = Farbe der Art)
export function zeichen(g, art, x, y, r, f = ORT_ARTEN[art].schrift) {
  g.save(); g.translate(x, y); g.scale(r / 10, r / 10); g.fillStyle = g.strokeStyle = f; g.lineWidth = 2.4; g.lineCap = g.lineJoin = 'round';
  const rund = (a, b, c) => { g.beginPath(); g.arc(a, b, c, 0, 2 * Math.PI); };
  const zug = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); };
  if (art === 'kirche') { g.fillRect(-2, -9, 4, 18); g.fillRect(-7, -5, 14, 4); }
  else if (art === 'markt') { zug(-9, -7, -6, -7, -4, 3, 6, 3, 8, -4, -5, -4); g.stroke(); rund(-3, 7, 1.8); g.fill(); rund(5, 7, 1.8); g.fill(); }
  else if (art === 'tankstelle') { g.fillRect(-6, -8, 8, 14); g.clearRect(-4, -6, 4, 5); zug(2, -3, 7, -3, 7, 4); g.stroke(); g.fillRect(-8, 6, 12, 3); }
  else if (art === 'schule') { zug(-9, -2, 0, -9, 9, -2); g.stroke(); g.strokeRect(-7, -2, 14, 10); g.fillRect(-1.5, 3, 3, 5); g.fillRect(-5, 0, 3, 3); g.fillRect(2, 0, 3, 3); }
  else if (art === 'apotheke' || art === 'arzt') { g.fillRect(-2.5, -8, 5, 16); g.fillRect(-8, -2.5, 16, 5); }
  else if (art === 'feuerwehr') { g.beginPath(); g.moveTo(0, -9); g.quadraticCurveTo(8, -1, 4, 6); g.quadraticCurveTo(0, 9, -4, 6); g.quadraticCurveTo(-8, -1, 0, -9); g.fill(); }
  else if (art === 'rathaus') { zug(-9, -3, 0, -9, 9, -3); g.stroke(); for (const a of [-6, -2, 2, 6]) g.fillRect(a - 1, -2, 2, 9); g.fillRect(-9, 7, 18, 2); }
  else if (art === 'laden') { g.strokeRect(-7, -2, 14, 10); zug(-9, -2, -6, -8, 6, -8, 9, -2); g.stroke(); g.fillRect(-2, 3, 4, 5); }
  else if (art === 'getraenke') { g.fillRect(-4, -3, 8, 12); g.fillRect(-2, -9, 4, 6); }
  else if (art === 'baustoffe') { for (const [a, b] of [[-9, 2], [1, 2], [-4, -6]]) g.fillRect(a, b, 8, 6); }
  else if (art === 'reifen') { g.lineWidth = 4; rund(0, 0, 7); g.stroke(); rund(0, 0, 2); g.fill(); }
  else if (art === 'sanitaet' || art === 'tierarzt') {
    if (art === 'sanitaet') { g.fillRect(-2.5, -8, 5, 16); g.fillRect(-8, -2.5, 16, 5); }
    else { g.beginPath(); g.ellipse(0, 3, 5, 4.5, 0, 0, 2 * Math.PI); g.fill(); for (const [a, b] of [[-7, -2], [-3, -6.5], [3, -6.5], [7, -2]]) { rund(a, b, 2.2); g.fill(); } }
  } else if (art === 'lager' || art === 'halle' || art === 'hangar') { zug(-9, -3, 0, -9, 9, -3); g.stroke(); g.strokeRect(-7, -2, 14, 10); g.fillRect(-3, 2, 6, 6); }
  else if (art === 'kinderhaus') { rund(0, 0, 5); g.fill(); for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4; zug(Math.cos(w) * 7, Math.sin(w) * 7, Math.cos(w) * 9.5, Math.sin(w) * 9.5); g.stroke(); } }
  else if (art === 'heim') { zug(-9, -4, -9, 8); g.stroke(); zug(-9, 3, 9, 3, 9, 8); g.stroke(); rund(-4, -1, 2.5); g.fill(); g.fillRect(0, -2, 8, 4); }
  else { g.beginPath(); for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4; g.moveTo(0, 0); g.lineTo(Math.cos(w) * 8.5, Math.sin(w) * 8.5); } g.stroke(); rund(0, 0, 8.5); g.stroke(); }
  g.restore();
}
// Plakette für die Karte: Kreis in der Farbe der Art mit Zeichen
export function plakette(g, art, x, y, r) {
  g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fillStyle = ORT_ARTEN[art].farbe; g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#111'; g.stroke();
  zeichen(g, art, x, y, r * 0.72);
}
