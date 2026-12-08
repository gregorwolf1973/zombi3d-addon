// Legt fest, welche Versorgungskisten auf einer Palette stehen und wo daneben Palettenstapel liegen, und schreibt das in client/welt/behaelter.json
// (Feld p / lose je Kiste, Liste paletten). Nach tools/behaelter_vorbereiten.py laufen lassen:  node tools/kisten_stellen.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ladeWelt } from '../zombi3d/server/welt.mjs';
import { KISTE, PALETTE, kisteDreh } from '../zombi3d/gemeinsam/kisten.mjs';

const ordner = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'zombi3d', 'client', 'welt'), datei = path.join(ordner, 'behaelter.json');
const daten = JSON.parse(fs.readFileSync(datei, 'utf8'));
const welt = ladeWelt(ordner), kol = welt.kollision;
kol.setzeAutos(daten.autos);   // ohne die Kisten eines früheren Laufs
const tueren = (welt.innen?.haeuser ?? []).flatMap(h => [h.haustuer, ...(h.zugaenge ?? [])].filter(Boolean)).concat(daten.behaelter.filter(b => b.art === 'haus' || b.art === 'garage'));
const andere = daten.behaelter.filter(b => b.art === 'tonne'), gelegt = [];
const abstand = (px, pz, r) => { const ux = Math.sin(r.w), uz = Math.cos(r.w), dx = px - r.x, dz = pz - r.z; return Math.hypot(Math.max(Math.abs(dx * ux + dz * uz) - r.l / 2, 0), Math.max(Math.abs(dx * uz - dz * ux) - r.b / 2, 0)); };
const punkte = r => { const ux = Math.sin(r.w), uz = Math.cos(r.w), a = []; for (const s of [-0.5, -0.25, 0, 0.25, 0.5]) for (const q of [-0.5, 0, 0.5]) a.push([r.x + ux * s * r.l + uz * q * r.b, r.z + uz * s * r.l - ux * q * r.b]); return a; };
function frei(r, luft) {
  if (punkte(r).some(([x, z]) => kol.blockiert(x, z, luft))) return false;
  if (tueren.some(t => abstand(t.x, t.z, r) < 1.2) || andere.some(t => abstand(t.x, t.z, r) < 0.45)) return false;
  return !gelegt.some(g => punkte(r).some(([x, z]) => abstand(x, z, g) < 0.15) || punkte(g).some(([x, z]) => abstand(x, z, r) < 0.15));
}
let s = 20261204; const zufall = () => (s = (s * 48271) % 2147483647) / 2147483647;
const kisten = daten.behaelter.filter(b => b.art === 'kiste'), paletten = [];
for (const k of kisten) {   // erst alle Kisten selbst, dann die Nebenstapel
  delete k.p; delete k.lose;
  const r = { x: k.x, z: k.z, w: kisteDreh(k), l: KISTE.l, b: KISTE.b };
  if (!frei(r, 0.05)) { k.lose = 1; continue; }
  const auf = { ...r, l: PALETTE.l, b: PALETTE.b };
  if (zufall() < 0.5 && frei(auf, 0.05)) { k.p = 1; gelegt.push(auf); } else gelegt.push(r);
}
for (const k of kisten) {
  if (k.lose || zufall() > 0.85) continue;
  const w = kisteDreh(k), erst = zufall() < 0.5 ? 1 : -1;
  for (const [seite, weit] of [[erst, 1.65], [-erst, 1.65], [erst, 2.1], [-erst, 2.1]]) {
    const r = { x: k.x + Math.sin(w) * seite * weit, z: k.z + Math.cos(w) * seite * weit, w: w + (zufall() - 0.5) * 0.5, l: PALETTE.l, b: PALETTE.b };
    if (!frei(r, 0.3)) continue;
    const oben = zufall() < 0.35 ? 1 : 0;
    paletten.push([+r.x.toFixed(2), +r.z.toFixed(2), +r.w.toFixed(3), oben ? 1 : 2 + Math.floor(zufall() * 4), oben]); gelegt.push(r); break;
  }
}
daten.paletten = paletten;
fs.writeFileSync(datei, JSON.stringify(daten));
console.log('Kisten', kisten.length, 'auf Palette', kisten.filter(k => k.p).length, 'nur Zierde (zu eng)', kisten.filter(k => k.lose).length, 'Nebenstapel', paletten.length, 'davon mit Kiste', paletten.filter(p => p[4]).length);
