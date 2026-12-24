// 23.12.2026 Niedrige Dachflächen in die Hauspläne eintragen (plan.dt, gemeinsam/dachschnitt.mjs): Dachdreiecke aus welt/kacheln/h_*.bin, die über dem Haus tiefer als die Zimmerdecke liegen.
// Nach jedem Lauf von innen_vorbereiten.mjs oder haeuser.py ausführen; ein zweiter Lauf ändert nichts. Aufruf: node tools/dachschnitt_eintragen.mjs [welt|welt_koenigsdorf] [--pruefen]
import fs from 'node:fs'; import path from 'node:path';
import { binLesen } from '../zombi3d/gemeinsam/binaer.mjs';
import { imPolygon, randAbstand } from '../zombi3d/gemeinsam/kollision.mjs';
import { GESCHOSS_H, RAUM_HOEHE } from '../zombi3d/gemeinsam/innenplan.mjs';

const TIEF = 0.03, DRIN = 0.35, ZELLE = 16;   // m: ab so viel unter der Decke zählt eine Dachfläche; so weit muss sie ins Haus reichen (der Dachüberstand des Nachbarhauses zählt nicht)
const r2 = v => Math.round(v * 100) / 100 || 0;   // || 0: nie −0

export function dachDreiecke(ordner) {   // Zelle → [[9 Zahlen]]
  const Z = new Map();
  for (const f of fs.readdirSync(path.join(ordner, 'kacheln')).filter(n => /^h_.*\.bin$/.test(n))) {
    const b = fs.readFileSync(path.join(ordner, 'kacheln', f)), bin = binLesen(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
    for (const art of ['dach', 'flach']) {
      if (!bin.kopf[art + '_idx']?.[2]) continue; const p = bin.feld(art + '_pos'), I = bin.feld(art + '_idx');
      for (let i = 0; i < I.length; i += 3) {
        const t = [0, 1, 2].flatMap(q => [...p.subarray(I[i + q] * 3, I[i + q] * 3 + 3)]);
        if (Math.abs((t[3] - t[0]) * (t[8] - t[2]) - (t[5] - t[2]) * (t[6] - t[0])) < 0.01) continue;   // senkrechte Stirnflächen
        for (let x = Math.floor(Math.min(t[0], t[3], t[6]) / ZELLE); x <= Math.floor(Math.max(t[0], t[3], t[6]) / ZELLE); x++) for (let z = Math.floor(Math.min(t[2], t[5], t[8]) / ZELLE); z <= Math.floor(Math.max(t[2], t[5], t[8]) / ZELLE); z++) { const k = x + ':' + z; (Z.get(k) ?? Z.set(k, []).get(k)).push(t); }
      }
    }
  }
  return Z;
}
export function niedrigeFlaechen(plan, Z) {
  if (plan.halle || plan.rohbau || plan.kirche || plan.raumH) return [];
  const oben = plan.yf + (plan.og ? GESCHOSS_H : 0) + RAUM_HOEHE, [x0, z0, x1, z1] = plan.bbox, l = new Set();
  for (let x = Math.floor(x0 / ZELLE); x <= Math.floor(x1 / ZELLE); x++) for (let z = Math.floor(z0 / ZELLE); z <= Math.floor(z1 / ZELLE); z++) for (const t of Z.get(x + ':' + z) ?? []) l.add(t);
  const aus = [];
  for (const t of l) {
    if (Math.min(t[1], t[4], t[7]) > oben) continue; let tief = false; const N = 24;
    for (let i = 0; i <= N && !tief; i++) for (let j = 0; j <= N - i; j++) { const a = i / N, b = j / N, c = 1 - a - b, x = a * t[0] + b * t[3] + c * t[6], z = a * t[2] + b * t[5] + c * t[8]; if (a * t[1] + b * t[4] + c * t[7] < oben - TIEF && imPolygon(plan.ring, x, z) && randAbstand(plan.ring, x, z) > DRIN) { tief = true; break; } }
    if (tief) aus.push(t.map(r2));
  }
  return aus.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1] || a[3] - b[3]).flat();
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const welt = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'welt', pruefen = process.argv.includes('--pruefen');
  const ordner = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'zombi3d', 'client', welt), Z = dachDreiecke(ordner), dir = path.join(ordner, 'innen'); let haeuser = 0, dreiecke = 0, geaendert = 0, bytes = 0;
  for (const f of fs.readdirSync(dir).filter(n => /^k\d+\.json$/.test(n))) {
    const alt = fs.readFileSync(path.join(dir, f), 'utf8'), d = JSON.parse(alt);
    for (const p of d.haeuser) { const dt = niedrigeFlaechen(p, Z); if (dt.length) { p.dt = dt; haeuser++; dreiecke += dt.length / 9; } else delete p.dt; }
    const neu = JSON.stringify(d); if (neu !== alt) { geaendert++; bytes += neu.length - alt.length; if (!pruefen) fs.writeFileSync(path.join(dir, f), neu); }
  }
  console.log(`${welt}: ${haeuser} Häuser, ${dreiecke} Dachdreiecke, ${geaendert} Dateien ${pruefen ? 'wären zu ändern' : 'geändert'}, +${(bytes / 1024).toFixed(0)} KB`); if (pruefen && geaendert) process.exitCode = 1;
}
