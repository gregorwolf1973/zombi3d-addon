// Weltdaten für den Server laden (Höhenraster, Grundrisse, Startpunkt, Bäume). Dieselben Dateien lädt der Client per fetch.
import { tgEinbauen } from '../gemeinsam/tiefgarage.mjs';
import { istGeretsried } from '../gemeinsam/ortswelt.mjs';
import { dachEinbauen } from '../gemeinsam/safedach.mjs';
import { garagenBuchten } from '../gemeinsam/garagen.mjs';
import { binLesen, instanzenVon } from '../gemeinsam/binaer.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { Gelaende } from '../gemeinsam/gelaende.mjs';
import { Kollision } from '../gemeinsam/kollision.mjs';
import { startplaetze, lagerVon } from '../gemeinsam/start.mjs';
import { Innen } from '../gemeinsam/innenwelt.mjs';
import { behaelterListe } from '../gemeinsam/innenbehaelter.mjs';
import { Wegfeld } from './wegfeld.mjs';
import { meerEinbauen } from '../gemeinsam/meer.mjs';
import { hafenEinbauen } from '../gemeinsam/hafen.mjs';
import { hochdachEinbauen } from '../gemeinsam/hochdach.mjs';
import { einsturzEinbauen } from '../gemeinsam/einsturz.mjs';
import { mitStamm, nadelSetzen, haselMarkieren, baumArt, istHaselArt } from '../gemeinsam/baeume.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { Boden } from '../gemeinsam/boden.mjs';
import { ladeInnenDaten } from './innendateien.mjs';
import { buschKreise } from '../gemeinsam/buesche.mjs';
import { Grenze } from '../gemeinsam/grenze.mjs';
import { kistenHindernisse } from '../gemeinsam/kisten.mjs';
import { ausstattungRechnen, kleinListe } from '../gemeinsam/strassenausstattung.mjs';
import { moebelRechnen, krimBaenke, umfahrListe, hindernisse as moebelHindernisse, strassenBehaelter } from '../gemeinsam/strassenmoebel.mjs';
import { tankHindernisse, tankWeg } from '../gemeinsam/tankstellen.mjs';
import { autosMitPosten } from '../gemeinsam/postenpanzer.mjs';
import { autosVomZaun } from '../gemeinsam/autozaun.mjs';
import { parkbuchtenRechnen, buchtBaeume, mitParkAutos } from '../gemeinsam/parkbuchten.mjs';
import { mitSchraegenAutos } from '../gemeinsam/strassenchaos.mjs';   // 13.12. Paket C3: schräg abgestellte Autos
import { mitVerlassenenBussen } from '../gemeinsam/verlassenebusse.mjs';
import { mitAnhaengern, anhaengerBehaelter } from '../gemeinsam/anhaenger.mjs';
import { mitZusatzAutos, zusatzBehaelter, autoPlaetze, kofferraeumeZuordnen } from '../gemeinsam/zusatzautos.mjs';
import { Zaeune } from '../gemeinsam/zaeune.mjs';
import { mitReihenZaeunen } from '../gemeinsam/reihengaerten.mjs';
import { TorFrei, torStreifen } from '../gemeinsam/torfrei.mjs';
import { gartenLagen, gartenBruchListe, gartenHindernisse } from '../gemeinsam/gartendinge.mjs';
import { kirchenHindernisse } from '../gemeinsam/kirchenfassade.mjs';
import { kulissenHindernisse } from '../gemeinsam/kulissen.mjs';
import { MoebelBruch } from '../gemeinsam/moebelbruch.mjs';
import { hausOberkanten } from '../gemeinsam/kollision.mjs';
import { spHoehen, spPflanzen, spZaeune } from '../gemeinsam/sportplaetze.mjs';
import { kmStrassen, kmPflanzen, kmAutos, kmHindernisse, kmWeg } from '../gemeinsam/kaufmarkt.mjs';
import { mitLochPanzern } from '../gemeinsam/lochpanzer.mjs';
import { mitKrimAutos } from '../gemeinsam/krimautos.mjs';
import { LEVEL_KATALOG } from '../gemeinsam/levelkatalog.mjs';
import { lageAufGelaende } from '../gemeinsam/fahren.mjs';
import { erdwerkeEinbauen, erdwerkeFreiraeumen } from '../gemeinsam/erdwerke.mjs';
import { flugfeldPflanzenWeg } from '../gemeinsam/transportflug.mjs';   // 20.12. Flugfeld ohne Büsche
import { sperrenHindernisse } from '../gemeinsam/sperren.mjs';
import { drahtRollen } from '../gemeinsam/draht.mjs';
import { felderBauen, felderFreiraeumen } from '../gemeinsam/felder.mjs';
import { hochgrasBauen, tarnfelder } from '../gemeinsam/hochgras.mjs';
import { schlammBauen, schlammEinbauen, schlammPflanzenWeg, schlammStuempfe, stumpfHindernisse } from '../gemeinsam/schlamm.mjs';
import { bsEinbauen, bsZaunDaten, bsHoehen, bsInnenEinbauen } from '../gemeinsam/baustelle.mjs';

export function ladeWelt(ordner) {
  const json = n => JSON.parse(fs.readFileSync(path.join(ordner, n), 'utf8'));
  const meta = json('meta.json');
  const b = fs.readFileSync(path.join(ordner, 'hoehe.bin'));
  const hoehe = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));   // eigener Puffer (Ausrichtung)
  const gelaende = new Gelaende(hoehe, meta), gr = istGeretsried(meta), nurGr = f => (gr ? f : a => a);   // LVL2: Sonderobjekte mit festen Geretsried-Koordinaten nur dort (gemeinsam/ortswelt.mjs)
  const vtg = fs.existsSync(path.join(ordner, 'verteidigung.json')) ? json('verteidigung.json') : null, ewDaten = vtg?.erdwerke ?? null;   // 19.12. LVL2 Stufe 4: Gräben, Trichter (gemeinsam/erdwerke.mjs)
  const baeumeRoh = json('baeume.json'); nadelSetzen(meta.nadel); haselMarkieren(baeumeRoh, json('haeuser_grund.json'));   // 12.12. Stadtbäume → Haselsträucher (gemeinsam/baeume.mjs), wie im Client
  const sjPb = fs.existsSync(path.join(ordner, 'strassen.json')) ? json('strassen.json') : null, pb = parkbuchtenRechnen({ strassen: sjPb, ringe: json('haeuser_grund.json'), halb: meta });   // 13.12. Paket C1: Parkbuchten (gemeinsam/parkbuchten.mjs), wie im Client
  const felder = felderBauen(meta, { strassen: sjPb?.strassen, ringe: json('haeuser_grund.json'), autos: json('behaelter.json').autos }), sm = vtg ? schlammBauen(vtg, meta, { strassen: sjPb?.strassen, ringe: json('haeuser_grund.json') }) : felder?.schlamm(meta) ?? null;   // 19.12. Schlamm (gemeinsam/schlamm.mjs), wie im Client
  baeumeRoh.push(...buchtBaeume(pb)); felderFreiraeumen(felder, baeumeRoh, 1.5); erdwerkeFreiraeumen(ewDaten, baeumeRoh); const stuempfe = schlammStuempfe(felder ? null : sm, baeumeRoh, (x, z) => istHaselArt(baumArt(x, z)));   // zerschossene Bäume → Stümpfe, wie im Client   // keine Bäume in Gräben und Trichtern, wie im Client   // Bäume der Baumscheiben (nach den Haselsträuchern)
  const baeume = mitStamm(baeumeRoh);   // [x, z, Höhe, Stammradius]
  const kollision = new Kollision(json('haeuser_grund.json'), rahmen(meta), baeume); meerEinbauen(kollision, gelaende);   // LVL3: das Meer sperrt, vor dem Wegfeld
  kollision.belaubt = LEVEL_KATALOG.some(l => l.welt === path.basename(ordner) && l.jahr === 'fruehling'); kollision.laubDuenn = kollision.belaubt;   // 26.12. im Frühling verdecken auch die Laubbäume die Sicht
  // Garagentore: 5 m frei (gemeinsam/torfrei.mjs), einmal gerechnet; gleiche Regel wie im Client
  const ibDatei = path.join(ordner, 'haeuser_inst.bin'), ib = fs.existsSync(ibDatei) ? fs.readFileSync(ibDatei) : null, info = json('haeuser_info.json'), grundTor = json('haeuser_grund.json');
  const inst = ib ? binLesen(ib.buffer.slice(ib.byteOffset, ib.byteOffset + ib.byteLength)) : null;
  const torFrei = inst ? new TorFrei(torStreifen(grundTor, info.haeuser, instanzenVon(inst, 'tor'))) : new TorFrei();
  const pfl = fs.existsSync(path.join(ordner, 'pflanzen.json')) ? json('pflanzen.json') : null; kmPflanzen(pfl, info.haeuser); spPflanzen(pfl, info.haeuser); spHoehen(gelaende, info.haeuser); felder?.hoehen(gelaende);
  if (pfl) { torFrei.buescheOhne(pfl); erdwerkeFreiraeumen(ewDaten, pfl.p, 0.3, 0.12); flugfeldPflanzenWeg(pfl, ordner); schlammPflanzenWeg(sm, pfl.p); felderFreiraeumen(felder, pfl.p); }
  const buesche = pfl ? buschKreise(pfl) : [];
  if (buesche.length) kollision.setzeBuesche(buesche);   // große Büsche, vor dem Wegfeld
  kollision.torFrei = torFrei;
  const deckungen = [...buesche, ...baeume.map(b => ({ x: b[0], z: b[1], r: b[3], baum: true }))];   // 0.61.0: hier hocken sich Menschen hin
  const grenze = fs.existsSync(path.join(ordner, 'grenze.json')) ? new Grenze(json('grenze.json')) : null;   // Spielfläche mit sichtbaren Rändern (0.39.0), vor dem Wegfeld
  kollision.setzeGrenze(grenze);
  bsEinbauen(kollision, meta); bsHoehen(kollision, (x, z) => gelaende.terrainAn(x, z));   // 13.12. Baustelle Lorenzareal (gemeinsam/baustelle.mjs), wie im Client vor Möbeln, Schildern und Wegfeld
  if (fs.existsSync(path.join(ordner, 'zaeune.json'))) kollision.setzeZaeune(new Zaeune(spZaeune(mitReihenZaeunen(torFrei.zaeuneDaten(bsZaunDaten(json('zaeune.json'))), { ringe: grundTor, haeuser: info.haeuser, strassen: fs.existsSync(path.join(ordner, 'strassen.json')) ? json('strassen.json') : null, torFrei, halb: meta, grenze }), info.haeuser)));   // 13.12. + Reihenhaus-Grenzen (gemeinsam/reihengaerten.mjs), wie im Client   // 0.66.0: Zäune, Hecken, Mauern – vor dem Wegfeld
  kollision.setzeHoehen(hausOberkanten(info.haeuser)); kollision.boden = (x, z) => gelaende.terrainAn(x, z);   // 11.12. angelehnte Bäume (gemeinsam/baumanlehnen.mjs)   // 0.84.1 Schüsse fliegen über niedrige Häuser hinweg
  if (inst) kollision.setzeGaragen(garagenBuchten(json('haeuser_grund.json'), info.haeuser, instanzenVon(inst, 'tor')));   // begehbare offene Garagen, vor dem Wegfeld
  const bh = json('behaelter.json'); const plaetze = autoPlaetze(bh.autos); bh.autos = mitLochPanzern(kmAutos(nurGr(mitZusatzAutos)(mitSchraegenAutos(nurGr(mitAnhaengern)(nurGr(mitVerlassenenBussen)(mitParkAutos(bh.autos, pb, sjPb))), sjPb, json('haeuser_grund.json'))), info.haeuser), vtg); bh.behaelter = kofferraeumeZuordnen(bh.behaelter, plaetze, bh.autos);   // 0.99.x verlassene Linienbusse   // durchsuchbare Behälter + Autos (tools/behaelter_vorbereiten.py)
  if (LEVEL_KATALOG.some(l => l.welt === path.basename(ordner) && l.schrift === 'ru')) { mitKrimAutos(bh.autos, sjPb?.strassen); }   // Kertsch: russische Wagen (gemeinsam/krimautos.mjs)
  autosVomZaun(bh.autos, kollision.zaeune, bh.behaelter);   // 18.12. kein geparktes Auto mit einer Ecke im Gartenzaun (gemeinsam/autozaun.mjs), wie im Client
  kollision.setzeAutos(autosMitPosten(bh.autos, grenze), kistenHindernisse(bh.behaelter, bh.paletten));      // vor dem Wegfeld: Zombies laufen um Autos und Kisten herum
  // 0.99.43 Straßenmöbel (gemeinsam/strassenmoebel.mjs): wie auf dem Client vor den Innenräumen gerechnet, die großen Stücke sind Hindernisse
  const ausstattung = fs.existsSync(path.join(ordner, 'ausstattung.json')) ? json('ausstattung.json') : null, sjM = fs.existsSync(path.join(ordner, 'strassen.json')) ? kmStrassen(json('strassen.json'), info.haeuser) : null;
  const moebel = ausstattung && sjM ? moebelRechnen({ strassen: sjM, ausstattung, halb: meta, ringe: json('haeuser_grund.json'), haeuser: info.haeuser, frei: (x, z, r) => !kollision.blockiert(x, z, r) && !torFrei.imStreifen(x, z, r) }) : krimBaenke({ haeuser: info.haeuser, frei: (x, z, r) => !kollision.blockiert(x, z, r) && !torFrei.imStreifen(x, z, r) });
  const tankH = sjM ? [...tankHindernisse({ ringe: json('haeuser_grund.json'), sj: sjM, info: info.haeuser }), ...kmHindernisse(info.haeuser)] : [];   // Paket L2: Stützen und Zapfsäulen der Tankstellen (gemeinsam/tankstellen.mjs), fest, ohne Id (nicht umfahrbar)
  if (moebel.length || tankH.length) kollision.setzeAutos(autosMitPosten(bh.autos, grenze), [...kistenHindernisse(bh.behaelter, bh.paletten), ...moebelHindernisse(moebel), ...tankH]);
  // 9.12. Panzer/Lkw fahren durch Straßenmöbel, Verkehrszeichen und Ampeln (gemeinsam/moebelbruch.mjs; Schilder/Ampeln sind kein Hindernis, nur Bruchprüfung)
  const ausstOrte = ausstattung && sjM ? ausstattungRechnen({ strassen: sjM, ausstattung, halb: meta, frei: (x, z) => !kollision.blockiert(x, z, 0.3) && !torFrei.imStreifen(x, z, 0.3) }) : null;
  kollision.setzeMoebel(umfahrListe(moebel), kleinListe(ausstOrte));
  let innen = null;                    // M4a: begehbare Häuser (client/welt/innen/, tools/innen_vorbereiten.mjs; server/innendateien.mjs)
  const innenDaten = ladeInnenDaten(ordner);
  if (innenDaten) { innen = new Innen(innenDaten); kollision.setzeInnen(innen); gelaende.innen = innen; bsInnenEinbauen(innen, kollision); }   // 13.12. begehbare Rohbau-Blöcke
  // 0.99.150 Gregor 11.12.: Hintergärten (Gartenhaus, Trampolin …) wie im Client gerechnet – Panzer/Lkw walzen sie platt (gemeinsam/gartendinge.mjs, gemeinsam/moebelbruch.mjs)
  if (sjM) { const lagen = gartenLagen({ ringe: json('haeuser_grund.json'), haeuser: info.haeuser ?? [], strassen: sjM, zaeune: kollision.zaeune, grenze, halb: meta, kollision, hoehe: (x, z) => gelaende.terrainAn(x, z) }, torFrei); if (lagen.length) { kollision.gartenBruch = new MoebelBruch(gartenBruchListe(lagen)); kollision.gartenLagen = lagen; kollision.festDazu(gartenHindernisse(lagen)); } }
  for (const h of innen?.haeuser ?? []) if (h.plan.halle === true && !h.plan.hangar) kollision.festDazu(kirchenHindernisse(h.plan));   // 17.12. Säulen, Kübel, Glocke und Kreuz vor dem Safehouse
  if (gr) kollision.festDazu(kulissenHindernisse());   // Litfaßsäulen, Großflächen, Schlauchturm, Kübel
  tgEinbauen(gelaende, kollision, meta);   // 13.12. Tiefgarage Neue Mitte (gemeinsam/tiefgarage.mjs), vor dem Wegfeld
  dachEinbauen(gelaende, kollision, info.haeuser, info.start);
  hafenEinbauen(gelaende, kollision, fs.existsSync(path.join(ordner, 'hafen.json')) ? { ...json('hafen.json'), krim: fs.existsSync(path.join(ordner, 'krim.json')) ? json('krim.json') : null } : null);   // LVL3 Kertsch: Kai, Kräne, Frachter (gemeinsam/hafen.mjs), vor dem Wegfeld
  erdwerkeEinbauen(gelaende, kollision, ewDaten); kollision.rohrY0 = (art, x, z, w) => lageAufGelaende(gelaende, art, x, z, w).y;   // 21.12. Höhe am Panzer für sein Kanonenrohr (gemeinsam/rohr.mjs)
  kollision.festDazu(sperrenHindernisse(vtg)); kollision.setzeDraht('linie', drahtRollen(vtg?.draht)); kollision.festDazu(stumpfHindernisse(stuempfe)); if (sm) { sm.senken((x, z) => gelaende.terrainAn(x, z)); schlammEinbauen(kollision, sm); }   // 19.12. Erdwerke, Sperren und Schlamm (gemeinsam/erdwerke.mjs, gemeinsam/sperren.mjs), vor dem Wegfeld, wie im Client   // 14.12. Safehouse-Dach begehbar (gemeinsam/safedach.mjs)
  if (sjM) for (const k of [...tankWeg({ ringe: json('haeuser_grund.json'), sj: sjM, info: info.haeuser }), ...kmWeg(info.haeuser)]) if (kollision.polys[k]) kollision.polys[k].tot = true;   // 13.12. Tankdächer: offenes Dach statt Block (gemeinsam/tankstellen.mjs)
  hochdachEinbauen(gelaende, kollision, fs.existsSync(path.join(ordner, 'hochdach.json')) ? json('hochdach.json') : null, json('haeuser_grund.json'));   // LVL3 Kertsch: begehbare Hochhausdächer (gemeinsam/hochdach.mjs)
  einsturzEinbauen(gelaende, kollision, json('haeuser_grund.json'), info.haeuser);   // 25.12. einstürzende Häuser (gemeinsam/einsturz.mjs), zuletzt vor dem Wegfeld
  const wegfeld = new Wegfeld(kollision, rahmen(meta));
  const sj = fs.existsSync(path.join(ordner, 'strassen.json')) ? json('strassen.json') : {}, strassen = sj.strassen ?? [], orte = sj.orte ?? [], parken = sj.parken ?? [];   // P3: Anfahrt des Evakuierungsbusses
  const lager = lagerVon(innen);   // Safehouse = Kirche
  // 12.12. Ausbildung 3c: Untergrund (Gras, Wald …) für die Tarnung (gemeinsam/tarnung.mjs), dasselbe 1-m-Raster wie die Schrittgeräusche im Client
  const bodenDatei = path.join(ordner, 'boden.bin'), boden = fs.existsSync(bodenDatei) ? new Boden(new Uint8Array(fs.readFileSync(bodenDatei)), meta) : null;
  const hochgras = kollision.hochgras = hochgrasBauen(meta, { strassen, ringe: json('haeuser_grund.json') });   // 26.12. Streifen mit hohem Gras am Straßenrand, wie im Client
  return { vtg, felder, hochgras, tarnfelder: tarnfelder(felder, hochgras), stuempfe, parkbuchten: pb, boden, ausst: ausstOrte, meta, gelaende, kollision, grenze, wegfeld, innen, strassen, wasser: sj.wasser ?? [], orte, parken, deckungen, moebel, behaelter: behaelterListe([...bh.behaelter, ...strassenBehaelter(moebel), ...(gr ? anhaengerBehaelter() : []), ...(gr ? zusatzBehaelter(bh.autos) : [])], innen), autos: bh.autos, paletten: bh.paletten ?? [], start: lager ? lager.start : startplaetze(info.start, kollision, baeume), kiste: lager?.kiste ?? null , hausInfo: info.haeuser ?? [], hausStart: info.start ?? null };   // hausInfo/hausStart: 13.12. Safehouse-Dach und Leiter (gemeinsam/hubschrauber.mjs)
}
