// Welt im Browser: Weltdaten laden (Gelände, Grundrisse, Kollision – die ganze Karte), Grafik je Weltkachel vorbereiten (Gelände bodenkacheln.mjs, Häuser
// haeuser.mjs). Gelände und Kollision sind dieselben Klassen wie auf dem Server (gemeinsam/).
import { schriftSetzen } from '../gemeinsam/weltschrift.mjs';
import { tgEinbauen } from '../gemeinsam/tiefgarage.mjs';
import { mitLochPanzern } from '../gemeinsam/lochpanzer.mjs';
import { lageAufGelaende } from '../gemeinsam/fahren.mjs';
import { erdwerkeEinbauen, erdwerkeFreiraeumen } from '../gemeinsam/erdwerke.mjs';
import { flugfeldPflanzenWeg } from '../gemeinsam/transportflug.mjs';   // 20.12. Flugfeld ohne Büsche
import { sperrenHindernisse } from '../gemeinsam/sperren.mjs';
import { drahtRollen } from '../gemeinsam/draht.mjs';
import { hochgrasBauen } from '../gemeinsam/hochgras.mjs';
import { felderBauen, felderFreiraeumen } from '../gemeinsam/felder.mjs';   // 24.12. Weizen, Raps, Acker, Schlammvulkane (Kertsch)
import { schlammBauen, schlammEinbauen, schlammPflanzenWeg, schlammStuempfe, stumpfHindernisse } from '../gemeinsam/schlamm.mjs';
import { erdwerkeZeichnen } from './erdwerke.mjs';
import { sperrenZeichnen } from './sperren.mjs';
import { schlammZeichnen } from './schlammbild.mjs';
import { schrottZeichnen } from './schrott.mjs';
import { lagerZeichnen } from './auffanglager.mjs';   // 20.12. Auffanglager der Zivilisten (Königsdorf)
import { TEIL } from './ultra.mjs';
import { istGeretsried } from '../gemeinsam/ortswelt.mjs';
import { dachEinbauen } from '../gemeinsam/safedach.mjs';
import { garagenBuchten } from '../gemeinsam/garagen.mjs';
import { autosMitPosten } from '../gemeinsam/postenpanzer.mjs';
import { parkbuchtenRechnen, buchtBaeume, mitParkAutos } from '../gemeinsam/parkbuchten.mjs';
import { autosVomZaun } from '../gemeinsam/autozaun.mjs';
import { mitKrimAutos } from '../gemeinsam/krimautos.mjs';
import { mitSchraegenAutos } from '../gemeinsam/strassenchaos.mjs';   // 13.12. Paket C3: schräg abgestellte Autos
import { mitVerlassenenBussen } from '../gemeinsam/verlassenebusse.mjs';
import { mitAnhaengern, anhaengerBehaelter } from '../gemeinsam/anhaenger.mjs';
import { mitZusatzAutos, zusatzBehaelter, autoPlaetze, kofferraeumeZuordnen } from '../gemeinsam/zusatzautos.mjs';
import { Gelaende } from '../gemeinsam/gelaende.mjs';
import { Kollision, hausOberkanten, imPolygon } from '../gemeinsam/kollision.mjs';
import { baueHaeuser } from './haeuser.mjs';
import { tgZeichnen } from './tiefgarage.mjs';
import { ufZeichnen } from './unterfuehrung.mjs';   // 24.12. Radweg-Unterführung B11
import { bsZeichnen } from './baustelle.mjs';
import { bsEinbauen, bsHoehen, bsInnenEinbauen } from '../gemeinsam/baustelle.mjs';
import { Innen } from '../gemeinsam/innenwelt.mjs';
import { behaelterListe } from '../gemeinsam/innenbehaelter.mjs';
import { Gelaendekacheln } from './bodenkacheln.mjs';
import { binLesen, instanzenVon } from '../gemeinsam/binaer.mjs';
import { Boden } from '../gemeinsam/boden.mjs';
import { meerEinbauen } from '../gemeinsam/meer.mjs';
import { meerZeichnen } from './meer.mjs';
import { hafenEinbauen, tankNummern } from '../gemeinsam/hafen.mjs';
import { hafenZeichnen } from './hafen.mjs';
import { hochdachEinbauen } from '../gemeinsam/hochdach.mjs';
import { einsturzEinbauen } from '../gemeinsam/einsturz.mjs';
import { hochdachZeichnen } from './hochdach.mjs';
import { mitStamm, nadelSetzen, haselMarkieren, baumArt, istHaselArt } from '../gemeinsam/baeume.mjs';
import { buschKreise } from '../gemeinsam/buesche.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { InnenKacheln } from './innenkacheln.mjs';
import { Zaeune } from '../gemeinsam/zaeune.mjs';
import { mitReihenZaeunen } from '../gemeinsam/reihengaerten.mjs';
import { Grenze } from '../gemeinsam/grenze.mjs';
import { kistenHindernisse } from '../gemeinsam/kisten.mjs';
import { TorFrei, torStreifen } from '../gemeinsam/torfrei.mjs';
import { moebelRechnen, krimBaenke, umfahrListe, hindernisse as moebelHindernisse, strassenBehaelter } from '../gemeinsam/strassenmoebel.mjs';
import { spHoehen, spPflanzen, spZaeune } from '../gemeinsam/sportplaetze.mjs';
import { Sportplaetze } from './sportplaetze.mjs';
import { kmStrassen, kmPflanzen, kmAutos, kmHindernisse, kmWeg } from '../gemeinsam/kaufmarkt.mjs';
import { gartenLagen, gartenHindernisse } from '../gemeinsam/gartendinge.mjs';
import { kirchenHindernisse } from '../gemeinsam/kirchenfassade.mjs';
import { kulissenHindernisse } from '../gemeinsam/kulissen.mjs';
import { tankHindernisse, tankWeg } from '../gemeinsam/tankstellen.mjs';

import { infoLaden } from './info.mjs';
import { luft } from './luft.mjs';
import { frontRichtungSetzen } from '../gemeinsam/front.mjs';
import { kampfplaetzeSetzen } from '../gemeinsam/kampfplatz.mjs';
import { laedenListe } from '../gemeinsam/laeden.mjs';
import { Kaufmarkt, kmHausregeln } from './kaufmarkt.mjs';
const LEVEL_INFO = (await infoLaden()).level; frontRichtungSetzen(LEVEL_INFO?.front); kampfplaetzeSetzen(LEVEL_INFO?.id); schriftSetzen(LEVEL_INFO?.schrift);   // LVL2: Richtung zum Feind je Level, vor allem anderen setzen (gemeinsam/front.mjs)
export const BASIS = (LEVEL_INFO?.welt ?? 'welt') + '/';   // Ordner der Weltdaten des aktiven Levels (Server: gemeinsam/levelkatalog.mjs, /info)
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
  if (strassen) strassen.laeden = (await optional('laeden.json', 'json'))?.laeden ?? [];
  const [hafen, krim] = meta.meer ? await Promise.all([optional('hafen.json', 'json'), optional('krim.json', 'json')]) : [null, null]; if (hafen) hafen.krim = krim;   // LVL3 Kertsch
  const hochdach = meta.meer ? await optional('hochdach.json', 'json') : null;   // LVL3 Kertsch: begehbare Hochhausdächer
  const vtg = await optional('verteidigung.json', 'json'), ewDaten = vtg?.erdwerke ?? null;   // 19.12. LVL2 Stufe 4: Gräben, Trichter (gemeinsam/erdwerke.mjs)   // 13.12. Läden aus OSM (nur Art und Lage, client/schilder.mjs)
  await luft(); const gr = istGeretsried(meta), nurGr = f => (gr ? f : a => a);   // LVL2: Sonderobjekte mit festen Geretsried-Koordinaten nur dort (gemeinsam/ortswelt.mjs), wie auf dem Server
  await luft(); const pb = parkbuchtenRechnen({ strassen, ringe: grund, halb: meta });   // 13.12. Paket C1: Parkbuchten (gemeinsam/parkbuchten.mjs), wie auf dem Server
  await luft(); const plaetze = autoPlaetze(bh.autos); bh.autos = mitLochPanzern(kmAutos(nurGr(mitZusatzAutos)(mitSchraegenAutos(nurGr(mitAnhaengern)(nurGr(mitVerlassenenBussen)(mitParkAutos(bh.autos, pb, strassen))), strassen, grund)), infoRoh?.haeuser), vtg); bh.behaelter = kofferraeumeZuordnen(bh.behaelter, plaetze, bh.autos);   // verlassene Linienbusse (gemeinsam/verlassenebusse.mjs), wie auf dem Server
  await luft(); if (strassen && ausstattung?.zebra?.length) strassen.zebra = [...(strassen.zebra ?? []), ...ausstattung.zebra];   // 0.99.43 weitere Zebrastreifen aus OSM (tools/ausstattung_bauen.py)
  await luft(); const hausInfo = infoRoh?.haeuser ?? null; kmStrassen(strassen, hausInfo); kmPflanzen(pflanzen, hausInfo); spPflanzen(pflanzen, hausInfo);   // 16.12. Kaufmarkt (gemeinsam/kaufmarkt.mjs), wie auf dem Server    // 0.63.0 Gebäudeklasse (Garagen)
  await luft(); const torFrei = hausInfo ? new TorFrei(torStreifen(grund, hausInfo, instanzenVon(binLesen(inst), 'tor'))) : new TorFrei();   // Garagentore: 5 m frei (gemeinsam/torfrei.mjs), wie auf dem Server
  if (LEVEL_INFO?.schrift === 'ru') mitKrimAutos(bh.autos, strassen?.strassen);   // Kertsch: russische Wagen (gemeinsam/krimautos.mjs), wie auf dem Server
  await luft(); felsenWeg(pflanzen, grund); const felder = felderBauen(meta, { strassen: strassen?.strassen, ringe: grund, autos: bh.autos }), sm = vtg ? schlammBauen(vtg, meta, { strassen: strassen?.strassen, ringe: grund }) : felder?.schlamm(meta) ?? null; if (felder) sm.felder = true;   // 19.12. Schlamm (gemeinsam/schlamm.mjs), wie auf dem Server
  await luft(); if (pflanzen) { torFrei.buescheOhne(pflanzen); erdwerkeFreiraeumen(ewDaten, pflanzen.p, 0.3, 0.12); flugfeldPflanzenWeg(pflanzen, BASIS); schlammPflanzenWeg(sm, pflanzen.p); felderFreiraeumen(felder, pflanzen.p); }
  await luft(); nadelSetzen(meta.nadel); haselMarkieren(stand, grund);   // 12.12. Stadtbäume → Haselsträucher (gemeinsam/baeume.mjs), wie auf dem Server
  await luft(); stand.push(...buchtBaeume(pb)); felderFreiraeumen(felder, stand, 1.5); erdwerkeFreiraeumen(ewDaten, stand); const stuempfe = schlammStuempfe(felder ? null : sm, stand, (x, z) => istHaselArt(baumArt(x, z)));   // zerschossene Bäume → Stümpfe, wie auf dem Server   // keine Bäume in Gräben und Trichtern, wie auf dem Server   // Bäume der Baumscheiben (nach den Haselsträuchern, wie auf dem Server)
  await luft(); const baeume = mitStamm(stand);   // [x, z, Höhe, Stammradius] wie auf dem Server
  await luft(); const kollision = new Kollision(grund, rahmen(meta), baeume); kollision.setzeBuesche(buschKreise(pflanzen));
  await luft(); const grenze = grenzeRoh ? new Grenze(grenzeRoh) : null; kollision.setzeGrenze(grenze);
  await luft(); kollision.setzeAutos(autosMitPosten(bh.autos, grenze), kistenHindernisse(bh.behaelter, bh.paletten));
  await luft(); bsEinbauen(kollision, meta);   // 13.12. Baustelle Lorenzareal (gemeinsam/baustelle.mjs), wie auf dem Server vor Möbeln und Schildern
  await luft(); const zaeune = zaeuneRoh ? new Zaeune(spZaeune(mitReihenZaeunen(torFrei.zaeuneDaten(zaeuneRoh), { ringe: grund, haeuser: hausInfo, strassen, torFrei, halb: meta, grenze }), hausInfo)) : null;   // 13.12. + Reihenhaus-Grenzen (gemeinsam/reihengaerten.mjs), wie auf dem Server
  await luft(); kollision.setzeZaeune(zaeune); kollision.torFrei = torFrei;   // Spielfläche mit sichtbaren Rändern (0.39.0)
  await luft(); if (autosVomZaun(bh.autos, zaeune, bh.behaelter)) kollision.setzeAutos(autosMitPosten(bh.autos, grenze), kollision.fest);   // 18.12. wie auf dem Server (gemeinsam/autozaun.mjs); die festen Hindernisse bleiben
  // 0.99.43 Straßenmöbel: gleiche Rechnung wie auf dem Server (server/welt.mjs), vor den Innenräumen; die großen Stücke sind Hindernisse
  await luft(); const moebel = ausstattung && strassen ? moebelRechnen({ strassen, ausstattung, halb: meta, ringe: grund, haeuser: hausInfo, frei: (x, z, r) => !kollision.blockiert(x, z, r) && !torFrei.imStreifen(x, z, r) }) : krimBaenke({ haeuser: hausInfo, frei: (x, z, r) => !kollision.blockiert(x, z, r) && !torFrei.imStreifen(x, z, r) });
  await luft(); const tankH = strassen ? [...tankHindernisse({ ringe: grund, sj: strassen, info: hausInfo }), ...kmHindernisse(hausInfo)] : [];   // Paket L2: Stützen und Zapfsäulen der Tankstellen, wie auf dem Server (gemeinsam/tankstellen.mjs)
  await luft(); if (moebel.length || tankH.length) kollision.setzeAutos(autosMitPosten(bh.autos, grenze), [...kistenHindernisse(bh.behaelter, bh.paletten), ...moebelHindernisse(moebel), ...tankH]);
  await luft(); if (moebel.length) kollision.setzeMoebel(umfahrListe(moebel));   // 9.12. Panzer/Lkw fahren durch Straßenmöbel (gemeinsam/moebelbruch.mjs)
  await luft(); const gelaende = new Gelaende(new Float32Array(hb), meta), innen = inn ? new Innen({ version: inn.version, haeuser: [] }) : null;   // M4a: begehbare Häuser; die Pläne kommen je Weltkachel (client/innenkacheln.mjs)
  await luft(); meerEinbauen(kollision, gelaende); spHoehen(gelaende, hausInfo); felder?.hoehen(gelaende);   // 16.12. Hügel des Dirtparks (gemeinsam/sportplaetze.mjs), wie auf dem Server
  await luft(); bsHoehen(kollision, (x, z) => gelaende.terrainAn(x, z));   // 13.12. Oberkanten der Baustellen-Teile
  await luft(); const innenKacheln = inn ? new InnenKacheln({ innen, index: inn, basis: BASIS }) : null;
  await luft(); if (innenKacheln?.lagerKachel !== null && innenKacheln) innenKacheln.einbauen(innenKacheln.lagerKachel, await innenKacheln.hole(innenKacheln.lagerKachel));   // das Safehouse wird gleich gebraucht (Startpunkt)
  await luft(); if (innen) { kollision.setzeInnen(innen); gelaende.innen = innen; bsInnenEinbauen(innen, kollision); }   // 13.12. begehbare Rohbau-Blöcke (wie auf dem Server)
  // 17.12. Gartendinge und Außenteile der Kirche sind feste Hindernisse, an derselben Stelle gerechnet wie auf dem Server
  await luft(); if (strassen) { kollision.gartenLagen = gartenLagen({ ringe: grund, haeuser: hausInfo ?? [], strassen, zaeune, grenze, halb: meta, kollision, hoehe: (x, z) => gelaende.terrainAn(x, z) }, torFrei); kollision.festDazu(gartenHindernisse(kollision.gartenLagen)); }
  for (const h of innen?.haeuser ?? []) if (h.plan.halle === true && !h.plan.hangar) kollision.festDazu(kirchenHindernisse(h.plan));
  await luft(); if (gr) kollision.festDazu(kulissenHindernisse());   // Litfaßsäulen, Großflächen, Schlauchturm, Kübel
  await luft(); tgEinbauen(gelaende, kollision, meta);   // 13.12. Tiefgarage Neue Mitte (gemeinsam/tiefgarage.mjs), wie auf dem Server
  await luft(); dachEinbauen(gelaende, kollision, hausInfo, infoRoh?.start);
  await luft(); hafenEinbauen(gelaende, kollision, hafen);   // LVL3 Kertsch (gemeinsam/hafen.mjs), wie auf dem Server
  await luft(); erdwerkeEinbauen(gelaende, kollision, ewDaten); kollision.rohrY0 = (art, x, z, w) => lageAufGelaende(gelaende, art, x, z, w).y;   // 21.12. Höhe am Panzer für sein Kanonenrohr (gemeinsam/rohr.mjs)
  await luft(); kollision.festDazu(sperrenHindernisse(vtg)); kollision.setzeDraht('linie', drahtRollen(vtg?.draht)); kollision.festDazu(stumpfHindernisse(stuempfe)); if (sm) { sm.senken((x, z) => gelaende.terrainAn(x, z)); schlammEinbauen(kollision, sm); gelaende.schlammKarte = sm; }   // 19.12. Erdwerke, Sperren und Schlamm (gemeinsam/erdwerke.mjs, gemeinsam/sperren.mjs), wie auf dem Server   // 14.12. Safehouse-Dach begehbar (gemeinsam/safedach.mjs), wie auf dem Server
  await luft(); const tankDaecher = strassen && hausInfo ? [...tankWeg({ ringe: grund, sj: strassen, info: hausInfo }), ...kmWeg(hausInfo)] : []; for (const k of tankDaecher) if (kollision.polys[k]) kollision.polys[k].tot = true;   // 13.12. Tankdächer: offenes Dach statt Block, wie auf dem Server
  await luft(); if (hausInfo) kollision.setzeHoehen(hausOberkanten(hausInfo)); kollision.boden = (x, z) => gelaende.terrainAn(x, z);   // 11.12. angelehnte Bäume (gemeinsam/baumanlehnen.mjs)   // 0.84.1 Firsthöhen (Schüsse über niedrige Häuser)
  await luft(); hochdachEinbauen(gelaende, kollision, hochdach, grund);   // LVL3 Kertsch (gemeinsam/hochdach.mjs), wie auf dem Server
  await luft(); if (hausInfo && inst) kollision.setzeGaragen(garagenBuchten(grund, hausInfo, instanzenVon(binLesen(inst), 'tor')));   // begehbare offene Garagen, wie auf dem Server
  if (hausInfo) einsturzEinbauen(gelaende, kollision, grund, hausInfo);   // 25.12. einstürzende Häuser (gemeinsam/einsturz.mjs), wie auf dem Server
  await luft(); const hochgras = hochgrasBauen(meta, { strassen: strassen?.strassen, ringe: grund });   // 26.12. hohes Gras am Straßenrand (gemeinsam/hochgras.mjs), wie auf dem Server
  return { stuempfe, felder, hochgras, schlamm: sm, vtg, hafen, krim, ewDaten, tankDaecher, parkbuchten: pb, hausStart: infoRoh?.start ?? null, meta, gelaende, kollision, grenze, baeume, behaelter: behaelterListe([...bh.behaelter, ...strassenBehaelter(moebel), ...(gr ? anhaengerBehaelter() : []), ...(gr ? zusatzBehaelter(bh.autos) : [])], innen), behaelterRoh: [...bh.behaelter, ...strassenBehaelter(moebel), ...(gr ? anhaengerBehaelter() : []), ...(gr ? zusatzBehaelter(bh.autos) : [])], autos: bh.autos, paletten: bh.paletten ?? [], innen, innenKacheln, grund, hausInfo, boden: bb ? new Boden(new Uint8Array(bb), meta) : null, strassen, ausstattung, moebel, pflanzen, inst: binLesen(inst) };
}

// 0.99.61 liegt (x, z) in einem begehbaren Haus? Aus den Grundrissen (die Innenpläne kommen erst je Kachel nach); Zellen zu 16 m
function begehbarAn(ringe) {
  const Z = 16, zellen = new Map();
  for (const r of ringe) { if (!r?.length) continue; const xs = r.map(q => q[0]), zs = r.map(q => q[1]); for (let i = Math.floor(Math.min(...xs) / Z); i <= Math.floor(Math.max(...xs) / Z); i++) for (let j = Math.floor(Math.min(...zs) / Z); j <= Math.floor(Math.max(...zs) / Z); j++) { const k = i + ',' + j; if (!zellen.has(k)) zellen.set(k, []); zellen.get(k).push(r); } }
  return zellen.size ? (x, z) => (zellen.get(Math.floor(x / Z) + ',' + Math.floor(z / Z)) ?? []).some(r => imPolygon(r, x, z)) : null;
}

// Häuser und Gelände vorbereiten: gezeichnet wird je Kachel (KachelPlan in client/spiel.mjs). Bäume (nah als Modell, fern als Bild) zeichnet client/pflanzen.mjs
export async function baueWelt({ scene, renderer }, daten) {
  const { innen } = daten;
  const tp = daten.innenKacheln ? [...daten.innenKacheln.index.haeuser.filter(h => h[2] !== null).map(h => ({ x: h[2], z: h[3] })), ...innen.haeuser.flatMap(h => h.zugaenge ?? [])] : innen ? innen.haeuser.flatMap(h => (h.haustuer ? [h.haustuer, ...(h.zugaenge ?? [])] : [])) : [], tuerRaster = Raster.vonPunkten(tp, t => [t.x, t.z], 4);
  await luft(); const kaufmarkt = new Kaufmarkt({ scene, daten });   // 16.12. client/kaufmarkt.mjs
  await luft(); const haus = baueHaeuser({ scene, renderer, gelaende: daten.gelaende, laeden: laedenListe(daten.strassen?.laeden), regeln: kmHausregeln(daten), dachDa: g => kaufmarkt.dachNetz(g), basis: BASIS, inst: daten.inst, grund: daten.grund, info: daten.hausInfo, ohneTuer: (x, z) => tuerRaster.bereich(x - 0.6, z - 0.6, x + 0.6, z + 0.6).some(t => Math.abs(t.x - x) < 0.6 && Math.abs(t.z - z) < 0.6),
    innenAn: begehbarAn(daten.innenKacheln ? [...daten.innenKacheln.nrs].map(nr => daten.grund?.[nr]) : innen?.haeuser.map(h => h.plan.ring) ?? []), oeffnungen: (x, z, r) => tuerRaster.bereich(x - r, z - r, x + r, z + r), weg: [...(daten.kollision?.tg?.weg ?? []), ...(daten.tankDaecher ?? []), ...tankNummern(daten.hafen, daten.hausInfo)].map(k => daten.grund[k]) });   // + 13.12. Tankdächer (gemeinsam/tankstellen.mjs)   // 0.99.61 Tore/Türen an begehbaren Häusern
  await luft(); const boden = new Gelaendekacheln({ scene, renderer, daten, basis: BASIS });
  await luft(); const tiefgarage = tgZeichnen(scene, daten.gelaende), unterfuehrung = ufZeichnen(scene, daten.gelaende);
  const erdwerke = erdwerkeZeichnen(scene, daten, TEIL.schlamm ? 'ultra' : 'mittel'), sperren = sperrenZeichnen(scene, daten), schlamm = schlammZeichnen(scene, daten, TEIL.schlamm ? 'ultra' : 'mittel'), schrott = schrottZeichnen(scene, daten), lager = lagerZeichnen(scene, daten);   // 19.12. Schlamm, Kettenspuren, Erdbrocken, Staub (client/schlammbild.mjs)
    // 19.12. LVL2 Stufe 4: Gräben, Panzergraben, Trichter (client/erdwerke.mjs), Sperren und Netze (client/sperren.mjs)
  const meer = meerZeichnen(scene, daten.gelaende, daten.hafen), hafen = await hafenZeichnen(scene, daten), hochdaecher = await hochdachZeichnen(scene, daten);   // LVL3 Kertsch (client/meer.mjs)
  const baustelle = bsZeichnen(scene, daten);   // 13.12. Baustelle Lorenzareal (client/baustelle.mjs)   // 13.12. Tiefgarage Neue Mitte (client/tiefgarage.mjs)
  const sport = new Sportplaetze({ scene, daten });   // 16.12. Beläge und Linien der Sportplätze
  return { haus, boden, tiefgarage, unterfuehrung, baustelle, kaufmarkt, sport, erdwerke, sperren, schlamm, schrott, lager, meer, hafen, hochdaecher };
}
