// Welt im Browser: Weltdaten laden (Gelände, Grundrisse, Kollision – die ganze Karte), Grafik je Weltkachel vorbereiten (Gelände bodenkacheln.mjs, Häuser
// haeuser.mjs). Gelände und Kollision sind dieselben Klassen wie auf dem Server (gemeinsam/).
import { autosMitPosten } from '../gemeinsam/postenpanzer.mjs';
import { Gelaende } from '../gemeinsam/gelaende.mjs';
import { Kollision, hausOberkanten } from '../gemeinsam/kollision.mjs';
import { baueHaeuser } from './haeuser.mjs';
import { Innen } from '../gemeinsam/innenwelt.mjs';
import { behaelterListe } from '../gemeinsam/innenbehaelter.mjs';
import { Gelaendekacheln } from './bodenkacheln.mjs';
import { binLesen } from '../gemeinsam/binaer.mjs';
import { Boden } from '../gemeinsam/boden.mjs';
import { mitStamm } from '../gemeinsam/baeume.mjs';
import { buschKreise } from '../gemeinsam/buesche.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { InnenKacheln } from './innenkacheln.mjs';
import { Zaeune } from '../gemeinsam/zaeune.mjs';
import { Grenze } from '../gemeinsam/grenze.mjs';
import { kistenHindernisse } from '../gemeinsam/kisten.mjs';

import { infoLaden } from './info.mjs';
export const BASIS = ((await infoLaden()).level?.welt ?? 'welt') + '/';   // Ordner der Weltdaten des aktiven Levels (Server: gemeinsam/levelkatalog.mjs, /info)
const json = async n => (await fetch(BASIS + n)).json();

// Daten (ohne Grafik): so früh wie möglich laden
// 0.96.1 Gregor: „Stein vor Garage – unrealistisch“, „Soldat im Stein“: Felsbrocken (Rock_*) haben keine Kollision, in Wohngebieten stehen sie nur im Weg und sehen
// künstlich aus – näher als FELS_ABSTAND m an einem Haus werden sie nicht gesetzt (Pflanzendatei bleibt unverändert)
export const FELS_ABSTAND = 14;
export function felsenWeg(pflanzen, grund) {
  const ein = pflanzen?.arten?.map((n, i) => (/^Rock_/.test(n) ? i : -1)).filter(i => i >= 0); if (!ein?.length) return 0;
  const Z = FELS_ABSTAND, zelle = new Map(), key = (a, b) => a * 100003 + b;
  for (const r of grund ?? []) for (const q of r ?? []) { const k = key(Math.floor(q[0] / Z), Math.floor(q[1] / Z)); (zelle.get(k) ?? zelle.set(k, []).get(k)).push(q); }
  const nah = (x, z) => { const a = Math.floor(x / Z), b = Math.floor(z / Z); for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (const q of zelle.get(key(i, j)) ?? []) if (Math.hypot(q[0] - x, q[1] - z) < Z) return true; return false; };
  const vorher = pflanzen.p.length; pflanzen.p = pflanzen.p.filter(e => !ein.includes(e[2]) || !nah(e[0], e[1])); return vorher - pflanzen.p.length;
}
export async function ladeWeltdaten() {
  const optional = async (n, wie) => { try { const r = await fetch(BASIS + n); return r.ok ? await r[wie]() : null; } catch { return null; } };   // Boden/Straßen (tools/boden_vorbereiten.py)
  const binaer = n => fetch(BASIS + n).then(r => { if (!r.ok) throw new Error(n + ': HTTP ' + r.status); return r.arrayBuffer(); });
  const [meta, hb, grund, stand, bh, inn, bb, strassen, pflanzen, inst, grenzeRoh, zaeuneRoh] = await Promise.all([json('meta.json'), binaer('hoehe.bin'), json('haeuser_grund.json'), json('baeume.json'), json('behaelter.json'), json('innen/index.json').catch(() => null), optional('boden.bin', 'arrayBuffer'), optional('strassen.json', 'json'), optional('pflanzen.json', 'json'), binaer('haeuser_inst.bin'), optional('grenze.json', 'json'), optional('zaeune.json', 'json')]);
  felsenWeg(pflanzen, grund);
  const baeume = mitStamm(stand);   // [x, z, Höhe, Stammradius] wie auf dem Server
  const kollision = new Kollision(grund, rahmen(meta), baeume); kollision.setzeBuesche(buschKreise(pflanzen));
  const grenze = grenzeRoh ? new Grenze(grenzeRoh) : null; kollision.setzeGrenze(grenze);
  kollision.setzeAutos(autosMitPosten(bh.autos, grenze), kistenHindernisse(bh.behaelter, bh.paletten));
  const zaeune = zaeuneRoh ? new Zaeune(zaeuneRoh) : null; kollision.setzeZaeune(zaeune);   // Spielfläche mit sichtbaren Rändern (0.39.0)
  const gelaende = new Gelaende(new Float32Array(hb), meta), innen = inn ? new Innen({ version: inn.version, haeuser: [] }) : null;   // M4a: begehbare Häuser; die Pläne kommen je Weltkachel (client/innenkacheln.mjs)
  const innenKacheln = inn ? new InnenKacheln({ innen, index: inn, basis: BASIS }) : null;
  if (innenKacheln?.lagerKachel !== null && innenKacheln) innenKacheln.einbauen(innenKacheln.lagerKachel, await innenKacheln.hole(innenKacheln.lagerKachel));   // das Safehouse wird gleich gebraucht (Startpunkt)
  if (innen) { kollision.setzeInnen(innen); gelaende.innen = innen; }
  const hausInfo = (await optional('haeuser_info.json', 'json'))?.haeuser ?? null;   // 0.63.0 Gebäudeklasse (Garagen)
  if (hausInfo) kollision.setzeHoehen(hausOberkanten(hausInfo));   // 0.84.1 Firsthöhen (Schüsse über niedrige Häuser)
  return { meta, gelaende, kollision, grenze, baeume, behaelter: behaelterListe(bh.behaelter, innen), behaelterRoh: bh.behaelter, autos: bh.autos, paletten: bh.paletten ?? [], innen, innenKacheln, grund, hausInfo, boden: bb ? new Boden(new Uint8Array(bb), meta) : null, strassen, pflanzen, inst: binLesen(inst) };
}

// Häuser und Gelände vorbereiten: gezeichnet wird je Kachel (KachelPlan in client/spiel.mjs). Bäume (nah als Modell, fern als Bild) zeichnet client/pflanzen.mjs
export function baueWelt({ scene, renderer }, daten) {
  const { innen } = daten;
  const tp = daten.innenKacheln ? [...daten.innenKacheln.index.haeuser.filter(h => h[2] !== null).map(h => ({ x: h[2], z: h[3] })), ...innen.haeuser.flatMap(h => h.zugaenge ?? [])] : innen ? innen.haeuser.flatMap(h => (h.haustuer ? [h.haustuer, ...(h.zugaenge ?? [])] : [])) : [], tuerRaster = Raster.vonPunkten(tp, t => [t.x, t.z], 4);
  const haus = baueHaeuser({ scene, renderer, basis: BASIS, inst: daten.inst, grund: daten.grund, info: daten.hausInfo, ohneTuer: (x, z) => tuerRaster.bereich(x - 0.6, z - 0.6, x + 0.6, z + 0.6).some(t => Math.abs(t.x - x) < 0.6 && Math.abs(t.z - z) < 0.6) });
  const boden = new Gelaendekacheln({ scene, renderer, daten, basis: BASIS });
  return { haus, boden };
}
