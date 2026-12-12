// Weltdaten für den Server laden (Höhenraster, Grundrisse, Startpunkt, Bäume). Dieselben Dateien lädt der Client per fetch.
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
import { mitStamm } from '../gemeinsam/baeume.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { ladeInnenDaten } from './innendateien.mjs';
import { buschKreise } from '../gemeinsam/buesche.mjs';
import { Grenze } from '../gemeinsam/grenze.mjs';
import { kistenHindernisse } from '../gemeinsam/kisten.mjs';
import { ausstattungRechnen, kleinListe } from '../gemeinsam/strassenausstattung.mjs';
import { moebelRechnen, umfahrListe, hindernisse as moebelHindernisse } from '../gemeinsam/strassenmoebel.mjs';
import { tankHindernisse } from '../gemeinsam/tankstellen.mjs';
import { autosMitPosten } from '../gemeinsam/postenpanzer.mjs';
import { mitVerlassenenBussen } from '../gemeinsam/verlassenebusse.mjs';
import { Zaeune } from '../gemeinsam/zaeune.mjs';
import { TorFrei, torStreifen } from '../gemeinsam/torfrei.mjs';
import { gartenLagen, gartenBruchListe } from '../gemeinsam/gartendinge.mjs';
import { MoebelBruch } from '../gemeinsam/moebelbruch.mjs';
import { hausOberkanten } from '../gemeinsam/kollision.mjs';

export function ladeWelt(ordner) {
  const json = n => JSON.parse(fs.readFileSync(path.join(ordner, n), 'utf8'));
  const meta = json('meta.json');
  const b = fs.readFileSync(path.join(ordner, 'hoehe.bin'));
  const hoehe = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));   // eigener Puffer (Ausrichtung)
  const gelaende = new Gelaende(hoehe, meta);
  const baeume = mitStamm(json('baeume.json'));   // [x, z, Höhe, Stammradius]
  const kollision = new Kollision(json('haeuser_grund.json'), rahmen(meta), baeume);
  // Garagentore: 5 m frei (gemeinsam/torfrei.mjs), einmal gerechnet; gleiche Regel wie im Client
  const ibDatei = path.join(ordner, 'haeuser_inst.bin'), ib = fs.existsSync(ibDatei) ? fs.readFileSync(ibDatei) : null, info = json('haeuser_info.json'), grundTor = json('haeuser_grund.json');
  const inst = ib ? binLesen(ib.buffer.slice(ib.byteOffset, ib.byteOffset + ib.byteLength)) : null;
  const torFrei = inst ? new TorFrei(torStreifen(grundTor, info.haeuser, instanzenVon(inst, 'tor'))) : new TorFrei();
  const pfl = fs.existsSync(path.join(ordner, 'pflanzen.json')) ? json('pflanzen.json') : null; if (pfl) torFrei.buescheOhne(pfl);
  const buesche = pfl ? buschKreise(pfl) : [];
  if (buesche.length) kollision.setzeBuesche(buesche);   // große Büsche, vor dem Wegfeld
  kollision.torFrei = torFrei;
  const deckungen = [...buesche, ...baeume.map(b => ({ x: b[0], z: b[1], r: b[3], baum: true }))];   // 0.61.0: hier hocken sich Menschen hin
  const grenze = fs.existsSync(path.join(ordner, 'grenze.json')) ? new Grenze(json('grenze.json')) : null;   // Spielfläche mit sichtbaren Rändern (0.39.0), vor dem Wegfeld
  kollision.setzeGrenze(grenze);
  if (fs.existsSync(path.join(ordner, 'zaeune.json'))) kollision.setzeZaeune(new Zaeune(torFrei.zaeuneDaten(json('zaeune.json'))));   // 0.66.0: Zäune, Hecken, Mauern – vor dem Wegfeld
  kollision.setzeHoehen(hausOberkanten(info.haeuser)); kollision.boden = (x, z) => gelaende.terrainAn(x, z);   // 11.12. angelehnte Bäume (gemeinsam/baumanlehnen.mjs)   // 0.84.1 Schüsse fliegen über niedrige Häuser hinweg
  if (inst) kollision.setzeGaragen(garagenBuchten(json('haeuser_grund.json'), info.haeuser, instanzenVon(inst, 'tor')));   // begehbare offene Garagen, vor dem Wegfeld
  const bh = json('behaelter.json'); bh.autos = mitVerlassenenBussen(bh.autos);   // 0.99.x verlassene Linienbusse   // durchsuchbare Behälter + Autos (tools/behaelter_vorbereiten.py)
  kollision.setzeAutos(autosMitPosten(bh.autos, grenze), kistenHindernisse(bh.behaelter, bh.paletten));      // vor dem Wegfeld: Zombies laufen um Autos und Kisten herum
  // 0.99.43 Straßenmöbel (gemeinsam/strassenmoebel.mjs): wie auf dem Client vor den Innenräumen gerechnet, die großen Stücke sind Hindernisse
  const ausstattung = fs.existsSync(path.join(ordner, 'ausstattung.json')) ? json('ausstattung.json') : null, sjM = fs.existsSync(path.join(ordner, 'strassen.json')) ? json('strassen.json') : null;
  const moebel = ausstattung && sjM ? moebelRechnen({ strassen: sjM, ausstattung, halb: meta, ringe: json('haeuser_grund.json'), frei: (x, z, r) => !kollision.blockiert(x, z, r) && !torFrei.imStreifen(x, z, r) }) : [];
  const tankH = sjM ? tankHindernisse({ ringe: json('haeuser_grund.json'), sj: sjM }) : [];   // Paket L2: Stützen und Zapfsäulen der Tankstellen (gemeinsam/tankstellen.mjs), fest, ohne Id (nicht umfahrbar)
  if (moebel.length || tankH.length) kollision.setzeAutos(autosMitPosten(bh.autos, grenze), [...kistenHindernisse(bh.behaelter, bh.paletten), ...moebelHindernisse(moebel), ...tankH]);
  // 9.12. Panzer/Lkw fahren durch Straßenmöbel, Verkehrszeichen und Ampeln (gemeinsam/moebelbruch.mjs; Schilder/Ampeln sind kein Hindernis, nur Bruchprüfung)
  const ausstOrte = ausstattung && sjM ? ausstattungRechnen({ strassen: sjM, ausstattung, halb: meta, frei: (x, z) => !kollision.blockiert(x, z, 0.3) && !torFrei.imStreifen(x, z, 0.3) }) : null;
  kollision.setzeMoebel(umfahrListe(moebel), kleinListe(ausstOrte));
  let innen = null;                    // M4a: begehbare Häuser (client/welt/innen/, tools/innen_vorbereiten.mjs; server/innendateien.mjs)
  const innenDaten = ladeInnenDaten(ordner);
  if (innenDaten) { innen = new Innen(innenDaten); kollision.setzeInnen(innen); gelaende.innen = innen; }
  // 0.99.150 Gregor 11.12.: Hintergärten (Gartenhaus, Trampolin …) wie im Client gerechnet – Panzer/Lkw walzen sie platt (gemeinsam/gartendinge.mjs, gemeinsam/moebelbruch.mjs)
  if (sjM) { const lagen = gartenLagen({ ringe: json('haeuser_grund.json'), haeuser: info.haeuser ?? [], strassen: sjM, zaeune: kollision.zaeune, grenze, halb: meta, kollision, hoehe: (x, z) => gelaende.terrainAn(x, z) }, torFrei); if (lagen.length) { kollision.gartenBruch = new MoebelBruch(gartenBruchListe(lagen)); kollision.gartenLagen = lagen; } }
  const wegfeld = new Wegfeld(kollision, rahmen(meta));
  const sj = fs.existsSync(path.join(ordner, 'strassen.json')) ? json('strassen.json') : {}, strassen = sj.strassen ?? [], orte = sj.orte ?? [], parken = sj.parken ?? [];   // P3: Anfahrt des Evakuierungsbusses
  const lager = lagerVon(innen);   // Safehouse = Kirche
  return { ausst: ausstOrte, meta, gelaende, kollision, grenze, wegfeld, innen, strassen, orte, parken, deckungen, moebel, behaelter: behaelterListe(bh.behaelter, innen), autos: bh.autos, paletten: bh.paletten ?? [], start: lager ? lager.start : startplaetze(info.start, kollision, baeume), kiste: lager?.kiste ?? null };
}
