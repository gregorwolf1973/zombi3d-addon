// Welt im Browser: Weltdaten laden (Gelände, Grundrisse, Kollision – die ganze Karte), Grafik je Weltkachel vorbereiten (Gelände bodenkacheln.mjs, Häuser
// haeuser.mjs). Gelände und Kollision sind dieselben Klassen wie auf dem Server (gemeinsam/).
import { garagenBuchten } from '../gemeinsam/garagen.mjs';
import { autosMitPosten } from '../gemeinsam/postenpanzer.mjs';
import { mitVerlassenenBussen } from '../gemeinsam/verlassenebusse.mjs';
import { Gelaende } from '../gemeinsam/gelaende.mjs';
import { Kollision, hausOberkanten, imPolygon } from '../gemeinsam/kollision.mjs';
import { baueHaeuser } from './haeuser.mjs';
import { Innen } from '../gemeinsam/innenwelt.mjs';
import { behaelterListe } from '../gemeinsam/innenbehaelter.mjs';
import { Gelaendekacheln } from './bodenkacheln.mjs';
import { binLesen, instanzenVon } from '../gemeinsam/binaer.mjs';
import { Boden } from '../gemeinsam/boden.mjs';
import { mitStamm } from '../gemeinsam/baeume.mjs';
import { buschKreise } from '../gemeinsam/buesche.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { InnenKacheln } from './innenkacheln.mjs';
import { Zaeune } from '../gemeinsam/zaeune.mjs';
import { Grenze } from '../gemeinsam/grenze.mjs';
import { kistenHindernisse } from '../gemeinsam/kisten.mjs';
import { TorFrei, torStreifen } from '../gemeinsam/torfrei.mjs';
import { moebelRechnen, umfahrListe, hindernisse as moebelHindernisse } from '../gemeinsam/strassenmoebel.mjs';
import { tankHindernisse } from '../gemeinsam/tankstellen.mjs';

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
  const [meta, hb, grund, stand, bh, inn, bb, strassen, pflanzen, inst, grenzeRoh, zaeuneRoh, ausstattung, infoRoh] = await Promise.all([json('meta.json'), binaer('hoehe.bin'), json('haeuser_grund.json'), json('baeume.json'), json('behaelter.json'), json('innen/index.json').catch(() => null), optional('boden.bin', 'arrayBuffer'), optional('strassen.json', 'json'), optional('pflanzen.json', 'json'), binaer('haeuser_inst.bin'), optional('grenze.json', 'json'), optional('zaeune.json', 'json'), optional('ausstattung.json', 'json'), optional('haeuser_info.json', 'json')]);
  bh.autos = mitVerlassenenBussen(bh.autos);   // verlassene Linienbusse (gemeinsam/verlassenebusse.mjs), wie auf dem Server
  if (strassen && ausstattung?.zebra?.length) strassen.zebra = [...(strassen.zebra ?? []), ...ausstattung.zebra];   // 0.99.43 weitere Zebrastreifen aus OSM (tools/ausstattung_bauen.py)
  const hausInfo = infoRoh?.haeuser ?? null;   // 0.63.0 Gebäudeklasse (Garagen)
  const torFrei = hausInfo ? new TorFrei(torStreifen(grund, hausInfo, instanzenVon(binLesen(inst), 'tor'))) : new TorFrei();   // Garagentore: 5 m frei (gemeinsam/torfrei.mjs), wie auf dem Server
  felsenWeg(pflanzen, grund); if (pflanzen) torFrei.buescheOhne(pflanzen);
  const baeume = mitStamm(stand);   // [x, z, Höhe, Stammradius] wie auf dem Server
  const kollision = new Kollision(grund, rahmen(meta), baeume); kollision.setzeBuesche(buschKreise(pflanzen));
  const grenze = grenzeRoh ? new Grenze(grenzeRoh) : null; kollision.setzeGrenze(grenze);
  kollision.setzeAutos(autosMitPosten(bh.autos, grenze), kistenHindernisse(bh.behaelter, bh.paletten));
  const zaeune = zaeuneRoh ? new Zaeune(torFrei.zaeuneDaten(zaeuneRoh)) : null; kollision.setzeZaeune(zaeune); kollision.torFrei = torFrei;   // Spielfläche mit sichtbaren Rändern (0.39.0)
  // 0.99.43 Straßenmöbel: gleiche Rechnung wie auf dem Server (server/welt.mjs), vor den Innenräumen; die großen Stücke sind Hindernisse
  const moebel = ausstattung && strassen ? moebelRechnen({ strassen, ausstattung, halb: meta, ringe: grund, frei: (x, z, r) => !kollision.blockiert(x, z, r) && !torFrei.imStreifen(x, z, r) }) : [];
  const tankH = strassen ? tankHindernisse({ ringe: grund, sj: strassen }) : [];   // Paket L2: Stützen und Zapfsäulen der Tankstellen, wie auf dem Server (gemeinsam/tankstellen.mjs)
  if (moebel.length || tankH.length) kollision.setzeAutos(autosMitPosten(bh.autos, grenze), [...kistenHindernisse(bh.behaelter, bh.paletten), ...moebelHindernisse(moebel), ...tankH]);
  if (moebel.length) kollision.setzeMoebel(umfahrListe(moebel));   // 9.12. Panzer/Lkw fahren durch Straßenmöbel (gemeinsam/moebelbruch.mjs)
  const gelaende = new Gelaende(new Float32Array(hb), meta), innen = inn ? new Innen({ version: inn.version, haeuser: [] }) : null;   // M4a: begehbare Häuser; die Pläne kommen je Weltkachel (client/innenkacheln.mjs)
  const innenKacheln = inn ? new InnenKacheln({ innen, index: inn, basis: BASIS }) : null;
  if (innenKacheln?.lagerKachel !== null && innenKacheln) innenKacheln.einbauen(innenKacheln.lagerKachel, await innenKacheln.hole(innenKacheln.lagerKachel));   // das Safehouse wird gleich gebraucht (Startpunkt)
  if (innen) { kollision.setzeInnen(innen); gelaende.innen = innen; }
  if (hausInfo) kollision.setzeHoehen(hausOberkanten(hausInfo)); kollision.boden = (x, z) => gelaende.terrainAn(x, z);   // 11.12. angelehnte Bäume (gemeinsam/baumanlehnen.mjs)   // 0.84.1 Firsthöhen (Schüsse über niedrige Häuser)
  if (hausInfo && inst) kollision.setzeGaragen(garagenBuchten(grund, hausInfo, instanzenVon(binLesen(inst), 'tor')));   // begehbare offene Garagen, wie auf dem Server
  return { meta, gelaende, kollision, grenze, baeume, behaelter: behaelterListe(bh.behaelter, innen), behaelterRoh: bh.behaelter, autos: bh.autos, paletten: bh.paletten ?? [], innen, innenKacheln, grund, hausInfo, boden: bb ? new Boden(new Uint8Array(bb), meta) : null, strassen, ausstattung, moebel, pflanzen, inst: binLesen(inst) };
}

// 0.99.61 liegt (x, z) in einem begehbaren Haus? Aus den Grundrissen (die Innenpläne kommen erst je Kachel nach); Zellen zu 16 m
function begehbarAn(ringe) {
  const Z = 16, zellen = new Map();
  for (const r of ringe) { if (!r?.length) continue; const xs = r.map(q => q[0]), zs = r.map(q => q[1]); for (let i = Math.floor(Math.min(...xs) / Z); i <= Math.floor(Math.max(...xs) / Z); i++) for (let j = Math.floor(Math.min(...zs) / Z); j <= Math.floor(Math.max(...zs) / Z); j++) { const k = i + ',' + j; if (!zellen.has(k)) zellen.set(k, []); zellen.get(k).push(r); } }
  return zellen.size ? (x, z) => (zellen.get(Math.floor(x / Z) + ',' + Math.floor(z / Z)) ?? []).some(r => imPolygon(r, x, z)) : null;
}

// Häuser und Gelände vorbereiten: gezeichnet wird je Kachel (KachelPlan in client/spiel.mjs). Bäume (nah als Modell, fern als Bild) zeichnet client/pflanzen.mjs
export function baueWelt({ scene, renderer }, daten) {
  const { innen } = daten;
  const tp = daten.innenKacheln ? [...daten.innenKacheln.index.haeuser.filter(h => h[2] !== null).map(h => ({ x: h[2], z: h[3] })), ...innen.haeuser.flatMap(h => h.zugaenge ?? [])] : innen ? innen.haeuser.flatMap(h => (h.haustuer ? [h.haustuer, ...(h.zugaenge ?? [])] : [])) : [], tuerRaster = Raster.vonPunkten(tp, t => [t.x, t.z], 4);
  const haus = baueHaeuser({ scene, renderer, basis: BASIS, inst: daten.inst, grund: daten.grund, info: daten.hausInfo, ohneTuer: (x, z) => tuerRaster.bereich(x - 0.6, z - 0.6, x + 0.6, z + 0.6).some(t => Math.abs(t.x - x) < 0.6 && Math.abs(t.z - z) < 0.6),
    innenAn: begehbarAn(daten.innenKacheln ? [...daten.innenKacheln.nrs].map(nr => daten.grund?.[nr]) : innen?.haeuser.map(h => h.plan.ring) ?? []), oeffnungen: (x, z, r) => tuerRaster.bereich(x - r, z - r, x + r, z + r) });   // 0.99.61 Tore/Türen an begehbaren Häusern
  const boden = new Gelaendekacheln({ scene, renderer, daten, basis: BASIS });
  return { haus, boden };
}
