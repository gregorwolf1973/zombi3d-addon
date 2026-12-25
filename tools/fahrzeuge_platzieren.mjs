// Sonderfahrzeuge auf die Autoplätze aus client/welt/behaelter.json verteilen (0.11.0): Feld `art` je Auto.
// Militär (Leopard, Marder, Unimog) an die freien Plätze nächst dem Safehouse, die übrigen Sonderfahrzeuge verteilt; ein Platz zählt nur,
// wenn das Rechteck (Maße aus gemeinsam/fahrzeuge.mjs, 0,4 m Rand) frei von Häusern, Bäumen und den anderen Fahrzeugen ist. Aufruf: node tools/fahrzeuge_platzieren.mjs
// 13.12. `--nur-militaer`: nur Leopard, Marder und Unimog am Safehouse neu setzen, alle übrigen Autos bleiben wie sie sind (DRY=1: nur anzeigen)
import fs from 'node:fs';
import path from 'node:path';
import { ladeWelt } from '../zombi3d/server/welt.mjs';
import { FAHRZEUGE, mitMassen, fahrzeugArt } from '../zombi3d/gemeinsam/fahrzeuge.mjs';
import { Hindernisse } from '../zombi3d/gemeinsam/hindernisse.mjs';
import { safeLage } from '../zombi3d/gemeinsam/hubschrauber.mjs';
const NUR_MIL = process.argv.includes('--nur-militaer');

const ORDNER = process.env.ZOMBI3D_WELT || path.join(path.dirname(new URL(import.meta.url).pathname), '../zombi3d/client/welt'), DATEI = path.join(ORDNER, 'behaelter.json');
const bh = JSON.parse(fs.readFileSync(DATEI, 'utf8'));
if (!NUR_MIL) for (const a of bh.autos) delete a.art;
const welt = ladeWelt(ORDNER), k = welt.kollision; k.hind = null; k.setzeGrenze(null);   // Prüfung ohne die Autos selbst
const safe = Array.isArray(welt.kiste) ? { x: welt.kiste[0], z: welt.kiste[1] } : (welt.kiste ?? welt.start?.[0]);
const frei = (a, art, liste) => {
  const f = FAHRZEUGE[art], ux = Math.sin(a.w), uz = Math.cos(a.w), rand = 0.4;
  for (let l = -f.l / 2 - rand; l <= f.l / 2 + rand + 1e-6; l += 0.5) for (let q = -f.b / 2 - rand; q <= f.b / 2 + rand + 1e-6; q += 0.5) {
    const x = a.x + ux * l + uz * q, z = a.z + uz * l - ux * q;
    if (k.blockiert(x, z, 0.05) || (k.innen && k.innen.hausAn(x, z) != null && k.innen.hausAn(x, z) >= 0)) return false;   // begehbare Häuser haben keinen Umriss in der Kollision
  }
  const andere = new Hindernisse(mitMassen(liste).filter((_, j) => j !== liste.indexOf(a)));
  for (let l = -f.l / 2; l <= f.l / 2 + 1e-6; l += 0.5) for (let q = -f.b / 2; q <= f.b / 2 + 1e-6; q += 0.5) if (andere.trifft(a.x + ux * l + uz * q, a.z + uz * l - ux * q, 0.3)) return false;
  return true;
};
const vergeben = new Set(), setze = (i, art) => { bh.autos[i].art = art; vergeben.add(i); console.log(`${art.padEnd(14)} Platz ${i} (${bh.autos[i].x.toFixed(0)}, ${bh.autos[i].z.toFixed(0)})`); };
// Militär: nächste freie Plätze zum Safehouse (mind. 12 m Abstand zur Kiste)
const nachAbstand = bh.autos.map((a, i) => [i, Math.hypot(a.x - safe.x, a.z - safe.z)]).filter(([, d]) => d > 12).sort((p, q) => p[1] - q[1]).map(([i]) => i);
// Militär: auf freie, ebene Flächen 15–80 m ums Safehouse (neue Einträge am Ende der Liste; die Indizes der Kofferraum-Behälter bleiben gleich)
bh.autos = bh.autos.filter(a => !a.sonder);
const startPunkte = [safe, ...(welt.start ?? [])];
// Kirchentür (Haustür nächst der Kiste): davor bleibt ein Korridor frei (20 m in Türrichtung, 3 m Abstand)
const tuer = welt.innen?.haeuser.map(h => h.haustuer).filter(Boolean).sort((p, q) => Math.hypot(p.x - safe.x, p.z - safe.z) - Math.hypot(q.x - safe.x, q.z - safe.z))[0];
// 13.12. Gregor: Gerüst zum Dach (NH90) frei und gut sichtbar lassen – kein Militärfahrzeug näher als GERUEST_ABSTAND m an seinem Fuß
const GERUEST_ABSTAND = 22, ger = safeLage(welt.hausInfo, welt.hausStart)?.leiter ?? null;
const korridorFrei = a => { if (!tuer) return true; const h = new Hindernisse(mitMassen([a])); for (let s = 0; s <= 20; s += 1) if (h.trifft(tuer.x + tuer.nx * s, tuer.z + tuer.nz * s, 3)) return false; return true; };
for (const art of ['leopard', 'marder', 'unimog']) {
  let platz = null;
  suche: for (let r = 15; r <= 80; r += 2.5) for (let wi = 0; wi < 36; wi++) {
    const ang = wi * Math.PI / 18, x = safe.x + Math.cos(ang) * r, z = safe.z + Math.sin(ang) * r;
    if (startPunkte.some(s => Math.hypot(s.x - x, s.z - z) < 10)) continue;
    if (ger && Math.hypot(ger.fx - x, ger.fz - z) < GERUEST_ABSTAND) continue;
    for (const w of [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4]) {
      const a = { x, z, w, art, sonder: true }, f = FAHRZEUGE[art], ux = Math.sin(w), uz = Math.cos(w);
      const hs = [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([sl, sq]) => welt.gelaende.hoeheAn(x + ux * sl * f.l / 2 + uz * sq * f.b / 2, z + uz * sl * f.l / 2 - ux * sq * f.b / 2));
      if (Math.max(...hs) - Math.min(...hs) > 0.5) continue;
      const liste = [...bh.autos, a]; if (korridorFrei(a) && frei(a, art, liste)) { platz = a; break suche; }
    }
  }
  if (platz) { bh.autos.push(platz); console.log(`${art.padEnd(14)} frei bei (${platz.x.toFixed(0)}, ${platz.z.toFixed(0)}), ${Math.hypot(platz.x - safe.x, platz.z - safe.z).toFixed(0)} m vom Safehouse`); }
  else console.log(`${art}: keine freie Fläche`);
}
if (NUR_MIL) { if (!process.env.DRY) fs.writeFileSync(DATEI, JSON.stringify(bh)); process.exit(0); }
// übrige Sonderfahrzeuge: feste, gestreute Reihenfolge der Plätze
const reihe = bh.autos.map((_, i) => i).filter(i => !bh.autos[i].sonder).sort((p, q) => ((p * 37) % 43) - ((q * 37) % 43));
const AUSLAND = process.env.ZOMBI3D_AUSLAND === '1';   // LVL3 Kertsch: keine deutschen Einsatzfahrzeuge, keine Bundeswehr im Hinterland (nur bei der eigenen Basis)
for (const art of AUSLAND ? [] : ['bus', 'feuerwehr', 'iveco', 'rtw', 'polizei', 'polizei']) {
  const i = reihe.find(j => !vergeben.has(j) && frei(bh.autos[j], art, bh.autos)); if (i != null) setze(i, art); else console.log(`${art}: kein freier Platz`);
}
// 0.99.1 Bundeswehr im Hinterland: feste Plätze (x, z, Art) hinter der Linie (Vorgabe 150 m: 250–450 m dahinter, bei 30–600 m immer noch diesseits); der nächste freie Platz bekommt die Art
// (Bundeswehr-Geländewagen `bwpkw`, ohne Schlüssel, aus dem Passat getarnt: tools/bwpkw_bauen.mjs; dazu zwei weitere Unimog)
for (const [x, z, art] of AUSLAND ? [] : [[105.8, 170.1, 'bwpkw'], [1.8, 260.2, 'bwpkw'], [-47.3, -18.4, 'bwpkw'], [-721.9, -590.5, 'bwpkw'], [27, 130.5, 'unimog'], [-147.6, 78.6, 'unimog']]) {
  const i = bh.autos.map((a, j) => [j, Math.hypot(a.x - x, a.z - z)]).filter(([j]) => !bh.autos[j].sonder && !vergeben.has(j)).sort((p, q) => p[1] - q[1])[0]?.[0];
  if (i != null && frei(bh.autos[i], art, bh.autos)) setze(i, art); else console.log(`${art}: kein freier Platz bei (${x}, ${z})`);
}
// zivile Autos: ziehen die längeren Arten nur dort, wo sie frei stehen, sonst Opel
for (const [i, a] of bh.autos.entries()) if (!vergeben.has(i) && !a.sonder) { const z = fahrzeugArt({ typ: a.typ }, i); a.art = frei(a, z, bh.autos) ? z : 'opel'; }
const zahl = {}; for (const a of bh.autos) zahl[a.art] = (zahl[a.art] ?? 0) + 1; console.log(JSON.stringify(zahl));
fs.writeFileSync(DATEI, JSON.stringify(bh));
