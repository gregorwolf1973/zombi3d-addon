// Zusammenbau: Startseite → Welt laden → verbinden → Spielschleife. Alles Weitere steckt in den Modulen (siehe ARCHITEKTUR.md).
import { dreckUmgebung } from './dreck.mjs';
import { aufDach } from '../gemeinsam/hochdach.mjs';
import { hochdachAngebot, hochdachWeg } from './dachweg.mjs';   // 14.12. begehbares Safehouse-Dach
import { weichDrehen, kopfSoll, kopfNach } from './soldatlogik.mjs';
import { kopfDrehen } from './soldatpose.mjs';
import { duckGehen, naeher, DUCK } from './soldatpose.mjs';
import { SanitaetKlient } from './sanitaet.mjs';
import { LeuchtKugeln } from './leuchtkugel.mjs';
import { sprache as uiSprache, spracheMerken, spracheDatei } from './sprachstart.mjs';   // 0.99.39: zuerst – lädt das Wörterbuch und hakt die Übersetzung ein
import { funkZeigen, funkVorrang } from '../gemeinsam/funkfilter.mjs';
import { FunkSchlange } from '../gemeinsam/funkschlange.mjs';
import { SPAREN, ZOMBIES_SPARSAM } from './sparen.mjs';   // 0.65.1, früh: er greift in den Modell-Lader ein
import { ScheibenBruch } from './scheibenbruch.mjs';
import { FensterKletternKlient } from './fensterklettern.mjs';
import { AutoZugang } from './autozugang.mjs';
import { gestenLaden, abwurfZeit } from './geste.mjs';
import { WURF_DINGE } from './egoding.mjs';   // 18.12. Granate in der Ego-Hand
import { GlasBoden } from './glasboden.mjs';
import { SchmerzLaute } from './schmerzlaute.mjs';
import { StrassenAusstattung } from './strassenausstattung.mjs';
import { ParkbuchtenDarstellung } from './parkbuchten.mjs';
import { KreideDarstellung } from './kreidebilder.mjs';
import { KofferDarstellung } from './strassenchaos.mjs';
import { gleiseZeichnen } from './gleise.mjs';
import { krimZeichnen } from './krim.mjs';
import { imQuadrat } from '../gemeinsam/krimmass.mjs';
import { krimHorizont } from './krimbauten.mjs';
import { StrassenMoebel } from './strassenmoebel.mjs';
import { sichtweite, bildFaktor } from './instanzsicht.mjs';
import { StellungenKlient } from './stellungenklient.mjs';
import { LeichensackKlient } from './leichensack.mjs';
import { ausstattungRechnen, kleinListe } from '../gemeinsam/strassenausstattung.mjs';
import * as THREE from 'three';
import { baueSzene } from './szene.mjs';
import { Vorwaermer, vorzeichnen, schattenUebersetzen, durchgaengeUebersetzen, programmeAbwarten } from './vorwaermen.mjs';
import { luft, eilen, vorrang, shaderZugleich } from './luft.mjs';   // 22.12. Auswahl bleibt beim Laden bedienbar
import { StartVerlauf } from './startverlauf.mjs';
import { musterBauen, dateienVorab } from './startmuster.mjs';
import { moebelTexturVorab } from './moebelmaterial.mjs';
import { moebelFormenVorab } from './wohnmoebel.mjs';
import { blattVorab } from './mkspuren.mjs';
import { NACH_VOLL } from './nachbild.mjs';
import { GrafikStand } from './grafikstand.mjs';
import { ladeWeltdaten, baueWelt, BASIS } from './welt.mjs';
import { KachelWelt } from './kachelwelt.mjs';
import { Staffel } from './staffel.mjs';
import { raenderBauen, drahtGassenAnwenden } from './raender.mjs';
import { ZaunDarstellung } from './zaeune.mjs';
import { GartenDarstellung } from './gartendinge.mjs';
import { GranatKlient } from './granatklient.mjs';
import { Truemmer } from './truemmer.mjs';
import { KriegsSchaden } from './kriegsschaden.mjs';
import { HallenSchadenKlient } from './hallenschaden.mjs';
import { MilitaerKlient } from './militaerklient.mjs';
import { HinterlandKlient } from './hinterlandklient.mjs';
import { StuetzpunktKlient } from './stuetzpunktklient.mjs';
import { GegnerKlient, istGegner } from './gegnerklient.mjs';
import { RaketenKlient } from './raketenklient.mjs';
import { BossKlient } from './bossklient.mjs';
import { HORIZONT } from './winterfarbe.mjs';
import { kulisseBauen } from './kulisse.mjs';
import { Kartendienst } from './kartendienst.mjs';
import { vorab } from './kachelhol.mjs';
import { START_RADIUS } from './kachelwelt.mjs';
import { kachelListe, kachelRadien, abstandKachel } from '../gemeinsam/kacheln.mjs';
import { lagerVon } from '../gemeinsam/start.mjs';
import { feldzugKarte, gebietVeraltet } from './feldzugklient.mjs';
import { infoLaden } from './info.mjs';
import { spielartLaden, krieg } from './spielart.mjs';
import { gefalleneZeichnen } from './gefallene.mjs';
import { Figur, figurLaden } from './figur.mjs';
import { trachtSetzen } from './tracht.mjs';   // 10.12. Helm/Weste am Körper, wenn getragen
import { aermelSetzen } from './aermel.mjs';
import { fernglasSetzen } from './fernglas.mjs';   // 12.12. Fernglas vor den Augen (Flag-Bit 11)
import { schulterSetzen, vordermann, ausSetzen } from './schulter.mjs';   // 12.12. Grabenkampf: Hand auf der Schulter (Flag-Bit 12), „AUS“ im Duellsimulator (Bit 13)
import { GRABEN_TAFEL } from '../gemeinsam/graben.mjs';
import { maskeSetzen } from './abcmaske.mjs';   // 4a ABC-Schutzmaske an der Figur   // 3a Ärmelabzeichen
import { LAGE_EILE } from './lagewechsel.mjs';   // 20.12. keine Sperre mehr beim Hinlegen/Aufstehen (Gregor)
import { startwahlBauen } from './startwahl.mjs';
import { heldenWahlBauen } from './heldenwahl.mjs';
import { Testzugang } from './testzugang.mjs';
import { SuMenue } from './sumenue.mjs';
import { Netz } from './netz.mjs';
import { Steuerung } from './steuerung.mjs';
import { kameraSetzen, KAMERAS } from './kamera.mjs';
import { Sprung } from './sprung.mjs';
import { Hud } from './hud.mjs';
import * as Einst from './einstellungen.mjs';
import { ZombieDarstellung, zombieFigurenLaden } from './zombiefiguren.mjs';
import { MenschenDarstellung } from './menschenklient.mjs';
import { BewohnerKlient } from './bewohnerklient.mjs';
import { Effekte } from './effekte.mjs';
import { Wirkungen } from './wirkungen.mjs';
import { unbeleuchtetHell } from '../gemeinsam/tageszeit.mjs';
import { WurfKlient } from './wurfklient.mjs';
import { BlutBoden } from './blut.mjs';
import { BlutSchirm } from './blutschirm.mjs';
import { StartMenue } from './startmenue.mjs';
import { EigenGrafik } from './eigengrafik.mjs';
import { Schusseffekte } from './schusseffekte.mjs';
import { Ton } from './ton.mjs';
import { Geraeusche } from './geraeusche.mjs';   // Geräuschwelt 0.15.0
import { tonRuhe } from './tonruhe.mjs';
import { KontoFenster, sitzungLesen, sitzungKopf } from './konto.mjs';
import { traumaOverlay, HEADSET } from './knalltrauma.mjs';
import { FUNK_DINGE } from '../gemeinsam/sprache_regeln.mjs';
import { waffenmodelleLaden, kisteLaden, glanz } from './waffenmodelle.mjs';
import { Huelsen, HUELSEN } from './huelsen.mjs';   // 25.12.
import { weltobjekteBauen } from './weltobjekte.mjs';
import { BodenWahl } from './gezeichnetboden.mjs';
import { ULTRA, ULTRA_LICHT, TEIL } from './ultra.mjs';
import { Wiese } from './wiese.mjs';
import { Mulden } from './mulden.mjs';
import { trichterHoeren } from './erdwerke.mjs';
import { FelderBild } from './felderbild.mjs';
import { Schilder } from './schilder.mjs';
import { Werbung } from './werbung.mjs';
import { Einrichtungen } from './einrichtungen.mjs';
import { kmLinien } from '../gemeinsam/kaufmarkt.mjs';
import { OrtAnzeige } from './ortanzeige.mjs';
import { pflanzenBauen } from './pflanzen.mjs';
import { InnenHaeuser } from './innenhaus.mjs';
import { ZerstoerKlient } from './zerstoerung.mjs';
import { EinsturzBild } from './einsturz.mjs';
import { moebelLaden } from './innenmodelle.mjs';
import { VersteckKlient } from './versteckklient.mjs';
import { GeheimKlient } from './geheimklient.mjs';
import { BarrikadeKlient } from './barrikadeklient.mjs';
import { EvakKlient } from './evakklient.mjs';
import { PunkteKlient, punkteTabelle, BestenFenster } from './punkteklient.mjs';
import { LageKlient } from './lageklient.mjs';
import { BehaelterKlient, dingName } from './behaelterklient.mjs';
import { behaelterListe } from '../gemeinsam/innenbehaelter.mjs';
import { InventarUi } from './inventarui.mjs';
import { BodenFenster } from './bodenfenster.mjs';
import { VersorgungUi } from './versorgungui.mjs';
import { Lampen, ROT, ROT_INNEN } from './lampe.mjs';
import { LICHT_AB } from '../gemeinsam/fahrlicht.mjs';
import { TagNacht } from './tageszeit.mjs';
import { funkVon, FUNK_DATEIEN } from '../gemeinsam/funk.mjs';
import { GP_DATEIEN } from '../gemeinsam/geplauder.mjs';   // 19.12. Geplauder der Soldaten
import { scharfTeile, scharfSprechen } from './scharfansage.mjs';
import { transportTeile } from './transportfunk.mjs';
import { Nachtsicht } from './nachtsicht.mjs';
import { DrohneKlient } from './drohneklient.mjs';
import { NachschubKlient } from './nachschubklient.mjs';   // 21.12. Munitionspunkte und Abwurf
import { HeliKlient } from './hubschrauberklient.mjs';
import { A400mKlient } from './a400mklient.mjs';
import { VorpostenKlient } from './vorpostenklient.mjs';
import { LkwKlient } from './lkwklient.mjs';
import { AufklaerungKlient } from './aufklaerungklient.mjs';
import { NachtLicht } from './nachtlicht.mjs';
import { EgoSicht } from './egosicht.mjs';
import { WaffenKlient } from './waffenklient.mjs';
import { StandMunition } from './standmunition.mjs';
import { anflugTon } from './anflug.mjs';   // 14.12. Ausbildung Sprengplatz: Artillerie im Anflug hören   // 14.12. Schießstand: Fenster „Munition aus – Nachladen“
import { richtung8, richtungVier } from './animwahl.mjs';
import { WAFFEN_ID, WAFFEN, waffenPlatz, ZF_GEWEHRE } from '../gemeinsam/waffen.mjs';
import { TEMPO_GEHEN, TEMPO_RENNEN, TEMPO_SCHLEICHEN, TEMPO_DUCKEN, SCHLAG_DAUER, HELFEN_REICHWEITE, MAX_ZOMBIES_GEZEICHNET, HELDEN, heldenAuswahl, heldenErlaubt, heldSeite, HELDEN_KRIEG_GRUPPEN, ZOMBIE_TYPEN, vonCm, WIEDERBELEBEN_MIT } from '../gemeinsam/regeln.mjs';
import { NAHKAMPF, GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { ChatUi } from './chat.mjs';
import * as Sprache from './sprache.mjs';
import { sprecherLeiser } from './ausbilder.mjs';
import { sprachOrt } from '../gemeinsam/sprache_regeln.mjs';
import { Touch, touchAn, eingabeLag } from './touch.mjs';
import { SchiffKlient } from './schiffklient.mjs';
import { Gischt } from './gischt.mjs';
import { AufgabenUi } from './aufgabenui.mjs';
import { Tipps } from './tipps.mjs';
import { QuizUi } from './quizui.mjs';
import { FahrNetz, FZ_PLATT } from './fahrnetz.mjs';
import { autosMitPosten, KONVOI_NR } from '../gemeinsam/postenpanzer.mjs';
import { FahrKlient } from './fahrklient.mjs';
import { kameraFahrzeug } from './kamera.mjs';
import { FAHRZEUGE, TURM, fahrzeugArt, zielSeite, NUR_POOL, PANZERKLASSE, FAHRKLASSE, lokalZuWelt } from '../gemeinsam/fahrzeuge.mjs';
// 0.99.79 Gregor: „im Leo kein Klangtrauma“ – in einem Panzer (Kampf-/Schützenpanzer) schützt die Wanne: kein Piepen, kein Tunnelblick
const imPanzer = () => { const k = fahrNetz?.eigen?.k, art = k != null ? fahrNetz.fz.get(k)?.art : null; return !!art && (!!PANZERKLASSE[art] || FAHRKLASSE[art] === 'panzer'); };
import { Minikarte, luftVorladen } from './minikarte.mjs';
import { NeustartUi } from './neustartui.mjs';
import { WacheKlient } from './wacheklient.mjs';
import { Befehlsleiste } from './befehlsleiste.mjs';
import { zielUnterKreuz } from './befehlslogik.mjs';
import { BuendelKlient } from './buendelklient.mjs';
import { heldStand, wirkung } from '../gemeinsam/faehigkeiten.mjs';
import { texturDeckel, zaehler as texturZaehler } from './texturdeckel.mjs';
import { Sprechblasen } from './sprechblase.mjs';
import { tauschBauen } from './tauschfenster.mjs';
import { tasteVon } from './tastenbelegung.mjs';
import { standBuehne, buehneEinbauen } from '../gemeinsam/standbuehne.mjs';
import { aufBahn, BAHN_FREI, ohneStumpf } from '../gemeinsam/schiesslehrer.mjs';
import { pfeilWinkel } from './trefferpfeil.mjs';
import { SchuetzenMarken } from './schuetzenmarke.mjs';
import { Beschuss } from './beschuss.mjs';
import { BaumStoss } from './baumstoss.mjs';
// 19.12. Paket A1/A4: Druck unter Beschuss (Bildrand, dumpfer Ton, Zittern) und Kamera-Ruck bei Treffer und Druckwelle (client/beschuss.mjs)
const beschuss = new Beschuss();
let druckSicht = null, druckAlt = -1;
function beschussSchritt(dt) {
  const frei = !!ton?.traumaErlaubt?.(); beschuss.schritt(dt); const w = frei ? beschuss.wert : 0;
  if (Math.abs(w - druckAlt) > 0.015 || (w === 0 && druckAlt !== 0)) {
    druckAlt = w; ton?.druckSetzen?.(w);
    if (!druckSicht) { druckSicht = document.createElement('div'); druckSicht.id = 'druck-sicht'; druckSicht.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:0;display:none;background:radial-gradient(ellipse farthest-corner at 50% 50%, transparent 40%, rgba(8,6,4,0.9) 100%)'; document.body.prepend(druckSicht); }   // vorn im Dokument, z-index 0: über dem Bild, unter allen Anzeigen
    druckSicht.style.display = w > 0.01 ? 'block' : 'none'; druckSicht.style.opacity = (w * 0.75).toFixed(3);
  }
  if (wk) wk.druck = w;
  const nb = szene.nachbild; if (nb) {   // 19.12. Paket B (client/nachbild.mjs paketB)
    nb.druck = w; nb.gefecht = frei ? beschuss.gefecht : 0; nb.tag = 1 - (szene.dunkel ?? 0); nb.trueb = Math.min(1, (szene.regen ?? 0) + (szene.nebel ?? 0));
    const wh = szene.wolkenhimmel; nb.sonneRichtung = wh?.richtung ?? null; nb.sonneKraft = wh && wh.bild?.sonne > 0.01 && wh.richtung.y > 0.02 ? wh.sonne.material.opacity * Math.min(1, wh.richtung.y / 0.12) : 0;   // auch auf Hoch/Ultra (Sonne dort in der Kuppel): Deckkraft = Bewölkung/Wetter
    nb.imFahrzeug = !!fahrNetz?.eigen;   // 26.12. Bewegungsunschärfe: das eigene Fahrzeug bleibt scharf (client/gefechtsbild.mjs)
    nb.zielRand = steuerung.egoModus && wk && !wk.fernrohr ? wk.zielF ?? 0 : 0;
  }
}
// 19.12. A5: Abstand (m) vom Auge bis zur nächsten Wand oder Mauer in Blickrichtung (höchstens 1,2 m; steil nach unten oder oben zählt nicht)
const _wb = new THREE.Vector3();
function egoWandAbstand(eb) {
  if (!steuerung.egoModus) return null;
  const c = szene.kamera, p = c.position, d = c.getWorldDirection(_wb), L = 1.2; if (Math.hypot(d.x, d.z) < 0.5) return null;
  const x1 = p.x + d.x * L, z1 = p.z + d.z * L; let f = kollision.strahl(p.x, p.z, x1, z1, eb, null, [p.y, p.y + d.y * L]);
  const g = kollision.grenze?.strahl(p.x, p.z, x1, z1); if (g && g.t < f && p.y < gelaende.hoeheAn(p.x, p.z, eb) + g.hoehe) f = g.t;
  const m = !eb && kollision.zaeune?.strahl(p.x, p.z, x1, z1, true); if (m && m.t < f && p.y < gelaende.hoeheAn(p.x, p.z, 0) + m.h) f = m.t;
  return f < 1 ? f * L : null;
}
let baumStoss = null;
function kameraRuck() {
  const imFz = !!fahrNetz?.eigen && !kameraFrei && !drohne?.aktiv && baumStoss?.kamera();   // 21.12. Panzer fährt einen Baum um
  const r = imFz || (ton?.traumaErlaubt?.() ? beschuss.ruck() : null); if (!r || (!r.nick && !r.gier && !r.roll)) return;
  const c = szene.kamera; c.rotateY(r.gier); c.rotateX(r.nick); c.rotateZ(r.roll); c.updateMatrixWorld();
}
import { ParadeKlient } from './parade.mjs';   // 14.12. Parade auf der B11 (Schießstand)   // 14.12. roter Pfeil zum Schützen bei einem Treffer   // 12.12. Schießstand: Bahn frei von Büschen
import { buehneZeichnen } from './standbuehne.mjs';
import { DummyAnzeige } from './dummy.mjs';                                  // 12.12. Paket 0: Schuss- und Sprengdummys (server/dummies.mjs)
import { SpPlatz } from './stationen.mjs';                                    // Paket 1+2: Spreng- und Wurfplatz
import { wandEinbauen } from '../gemeinsam/stationen.mjs';
import { stationenFrei } from '../gemeinsam/drohnenplatz.mjs';
import { uhEinbauen } from '../gemeinsam/uebungshaus.mjs';
import { windSetzen, wind, DUENNER_STAND } from './wind.mjs';
import { EntfernungsMesser, entfernungMessen, windRelativ } from './entfernung.mjs';
import { VISIERE } from './visierlinie.mjs';
import { augenGemerkt, augenEinstellen } from './holovisier.mjs';   // 20.12. Testmenü-Regler Augenabstand G95

const $ = id => document.getElementById(id);
const einst = Einst.laden();
const q = new URLSearchParams(location.search);
const KLEINES_WEG = q.get('fern') !== 'alt';   // 23.12. Schutt und Straßendinge unter 2 Bildpunkten nicht zeichnen (client/instanzsicht.mjs); ?fern=alt zum Vergleich
if (q.has('kleinetexturen') || matchMedia('(pointer: coarse)').matches) texturDeckel(512);   // 0.51.3: Tablet „Speicher voll“ – große Texturen beim Laden auf 512 verkleinern
window.__z3dTexturen = texturZaehler;
// 0.51.5: Ladezeiten fürs Protokoll (einmal im ersten Leistungsbericht): bis „Spielen“, von Klick bis Spielbeginn; MB = Dateien gesamt, netz = wirklich übertragen
// 9.12. Gregor „Die Soldatenauswahl funktioniert erst nach einigen Sekunden“: Profil: das erste Zeichnen der Welt hinter dem Startbildschirm wartete am Stück (1,3 s lokal),
// bis alle Shader gelinkt waren (three: getUniforms → onFirstUse). Hinter der Auswahl wird die Welt darum gar nicht gezeichnet; seit 22.12. übernimmt das vorzeichnen() in Häppchen.
let letzteBildMs = 0;   // Dauer des letzten Bilds (einschwingen)
let zeichenMs = null;   // Dauer des letzten Zeichnens der Welt (Messung)
let grafikStand = null;   // 19.12. Fortschritt „Grafik wird vorbereitet“ zwischen Klick und Spielbeginn (client/grafikstand.mjs)
const verlauf = new StartVerlauf(); window.__z3dVerlauf = verlauf;   // 22.12. ein Balken für den ganzen Start (client/startverlauf.mjs)
const ladeZeit = { teile: [], letzte: 0, gesendet: false, n: 0, marke(was) {
  if (grafikStand) grafikStand.phase = was; verlauf.marke(was);
  const t = performance.now(), e = performance.getEntriesByType('resource').slice(this.n); this.n += e.length;
  let mb = 0, netz = 0; for (const r of e) { mb += r.decodedBodySize || r.encodedBodySize || 0; netz += r.transferSize || 0; }
  if (was !== 'klick') this.teile.push(`${was} ${((t - this.letzte) / 1000).toFixed(1)}s ${e.length} Dateien ${(mb / 1048576).toFixed(1)} MB netz ${(netz / 1048576).toFixed(1)} MB`);
  this.letzte = t;
} };
performance.setResourceTimingBufferSize?.(5000);

const szene = baueSzene($('cv'));
const sprechblasen = new Sprechblasen(szene.scene);   // 0.51.9: Rufe von Soldaten und Menschen
const vorwaermer = new Vorwaermer(szene.renderer, szene.scene, szene.kamera); vorwaermer.an = false;
let nvZiel = null;   // 23.12. Zwischenbild der Nachtsicht, sobald sie vorbereitet ist: Neues in der Welt wird dann auch dafür übersetzt
vorwaermer.ziel = () => szene.nachbild.c?.renderTarget1 ?? nvZiel; szene.nachbild.beiFertig = () => { if (vorwaermer.an) vorwaermer.zwischenbild(); };
vorwaermer.nurZiel = () => !szene.regler && (szene.nachbild.nach ?? 0) >= NACH_VOLL && !szene.nachbild.fehler;   // 22.12. Hoch/Ultra zeichnen nie direkt auf den Schirm: halb so viele Programme
//   // 0.99.54 auch für die Nachbearbeitung vorwärmen   // Shader-Vorwärmen (0.46.0): ab Spielstart wird jedes neue Objekt vor dem Zeichnen übersetzt
szene.bildGrenzeSetzen(einst.bildrate > 0 ? einst.bildrate : 0); szene.qualitaetSetzen(q.get('qualitaet') ?? einst.qualitaet);   // 'auto' = Regler (E8); ?qualitaet=mittel legt die Stufe für Messungen fest
await spielartLaden();   // 0.69.0 Zombieapokalypse oder Krieg: Beschriftungen, Knöpfe, Logo (gleich zu Beginn)
// Startseite sofort (Zweig startwahl, Gregor: „die Auswahl der Soldaten könnte schon starten, während im Hintergrund weiter geladen wird“): Figurenwahl, Name, Sprache und
// Zugangscode stehen gleich; die Welt lädt dahinter weiter. Wer „Spielen“ drückt, bevor sie fertig ist, sieht am Knopf den Ladestand – am Ende des Moduls geht es von selbst los.
const AUSWAHL = heldenAuswahl(location.search, krieg());   // Startseite: Standardauswahl, mit ?helden=comic die Comic-Helden, mit ?helden=real die realistischen
// Heldenmodelle laden erst bei Bedarf (gewählter Held, Mitspieler): geladen → heldenDaten[name] (null = fehlt, dann Platzhalter bzw. die Vorgabefigur)
const heldenDaten = {};
const heldHolen = n => figurLaden(n).then(d => (heldenDaten[n] = d));
const heldDaten = n => heldenDaten[n] ?? heldenDaten[AUSWAHL[0]] ?? null;
let wahl = HELDEN.includes(q.get('figur')) ? q.get('figur') : AUSWAHL.includes(einst.figur) ? einst.figur : AUSWAHL[0];
// Krieg: die Seite folgt dem Reiter bzw. Helden (heldSeite); ?seite= in der Adresse bestimmt die Startfigur, sofern keine passende gewählt ist
if (krieg() && ['bw', 'n'].includes(q.get('seite')) && heldSeite(wahl) !== q.get('seite')) wahl = AUSWAHL.find(n => heldSeite(n) === q.get('seite')) ?? wahl;
heldHolen(wahl);   // 0.46.1: gewählten Helden schon jetzt laden, parallel zur Welt – vorher erst auf der fertigen Startseite (dort hinter dem restlichen Nachladen 4–6 s)
// Ausrüstungswahl im Krieg (client/startwahl.mjs): 4 Plätze, gemerkt im Browser; /info.startwahl fehlt, wenn die Verwaltung sie ausgeschaltet hat
let startWahl = null;
let weltFertig = false, startWunsch = false, losWarten = false;   // losWarten: Ladebild wartet auf „Loslegen“
$('start-name').value = q.get('name') ?? einst.name;
$('start-sprache').value = uiSprache; $('start-sprache').onchange = e => { spracheMerken(e.target.value); const u = new URL(location.href); u.searchParams.delete('lang'); location.href = u.href; };   // 0.99.39 Sprache: neu laden
const heldenListe = heldenErlaubt((await infoLaden()).heldenAus, AUSWAHL);   // Verwaltung: abgewählte Helden fehlen
const heldenWahl = heldenWahlBauen({ liste: $('start-helden'), canvas: $('held-3d'), werte: $('held-werte'), lade: $('held-lade') }, wahl, n => { wahl = n; einst.figur = n; startWahl?.seiteSetzen(heldSeite(n)); },
  n => vorrang(heldHolen(n)).then(d => { if (!d) $('start-hinweis').textContent = 'Hinweis: Figurenmodelle fehlen (modelle/figuren/), Platzhalterfigur wird genutzt.'; return d; }), heldenListe, krieg() ? HELDEN_KRIEG_GRUPPEN : undefined);
{ const sw = krieg() ? (await infoLaden()).startwahl : null;
  if (sw) { $('start-ausruestung').hidden = false; $('start').classList.add('mit-startwahl');
    startWahl = startwahlBauen($('start-ausruestung'), { seite: heldSeite(wahl), aus: sw.aus, gemerkt: einst.startwahl, beiWahl: l => { einst.startwahl = l; Einst.speichern(einst); heldenWahl.buehne.tracht(l); } }); heldenWahl.buehne.tracht(startWahl.wahl()); } }
// Zugangscode (server/zugang.mjs): Feld nur, wenn der Server einen verlangt (/info.code); der Code wird im Browser gemerkt (localStorage)
const CODE_KEY = 'z3d_zugangscode';
const codeLesen = () => { try { return localStorage.getItem(CODE_KEY) ?? ''; } catch { return ''; } };
const codeMerken = c => { try { c ? localStorage.setItem(CODE_KEY, c) : localStorage.removeItem(CODE_KEY); } catch { /* privates Fenster */ } };
if ((await infoLaden()).staerken === false) $('held-werte').parentElement.classList.add('aus');   // Verwaltung: Stärken ausgeschaltet
if ((await infoLaden()).code) { $('start-zugang').hidden = false; $('start-code').value = codeLesen(); }
// 15.12. Benutzerkonto (client/konto.mjs): angemeldet steht der Name fest, der Zugangscode entfällt
if ((await infoLaden()).level?.quelle) $('quelle').firstChild.nodeValue = (await infoLaden()).level.quelle + ' ';   // 24.12. Kertsch: andere Kartenquellen als in Bayern
const info0 = await infoLaden(), codePflicht = !!info0.code, pcFassung = !!info0.pc;   // 18.12. PC-Fassung (server/index.mjs pc): ohne Konten, ohne Spendenhinweis
// 18.12. PC-Fassung: Lizenzschlüssel (server/lizenz.mjs). Ohne gültigen Schlüssel lässt der Server niemanden beitreten; eingeben geht nur am PC mit dem Spiel.
async function lizenzFreischalten() {
  const d = $('lizenzdialog'), ok = $('lz-ok'); d.hidden = false;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
    $('lz-text').textContent = 'Gefecht3D ist auf dem PC, auf dem das Spiel läuft, noch nicht freigeschaltet. Bitte dort den Lizenzschlüssel eingeben und diese Seite danach neu laden.';
    $('lz-schluessel').hidden = true; ok.textContent = 'Neu laden'; ok.onclick = () => location.reload(); return new Promise(() => {});
  }
  $('lz-schluessel').focus();
  return new Promise(fertig => { ok.onclick = async () => {
    ok.disabled = true; $('lz-fehler').textContent = '';
    try {
      const r = await fetch('lizenz', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ schluessel: $('lz-schluessel').value }) }), j = await r.json().catch(() => ({}));
      if (j.ok) { d.hidden = true; fertig(j.nr); } else $('lz-fehler').textContent = j.grund ?? 'Der Schlüssel ist ungültig.';
    } catch { $('lz-fehler').textContent = 'Keine Verbindung zum Spiel – läuft das Startfenster noch?'; }
    ok.disabled = false;
  }; });
}
if (pcFassung) { document.body.classList.add('pc'); $('start-konto').hidden = true; if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) { const v = $('start-verwaltung'); v.hidden = false; v.onclick = () => window.open('verwaltung.html', '_blank'); } }   // Einstellungen nur am PC, auf dem das Spiel läuft (Verwaltung nur lokal)
if (pcFassung) { const nr = info0.lizenz ?? await lizenzFreischalten(); const l = $('start-lizenz'); l.textContent = `🔑 ${String(nr).padStart(4, "0")}`; l.title = "Lizenz"; l.hidden = false; }
const konto = new KontoFenster({ codeNoetig: codePflicht, code: () => $('start-code').value.trim(), name: () => $('start-name').value.trim(), beiCode: c => { codeMerken(c); $('start-code').value = c; }, beiWechsel: k => {
  const n = $('start-name'); if (k) n.value = k.name; n.readOnly = !!k; $('start-zugang').hidden = !!k || !codePflicht; $('start-hinweis').textContent = k || pcFassung ? '' : 'Als Gast werden Fortschritte nicht dauerhaft gespeichert.'; } });
await konto.starten();
$('start-knopf').disabled = false; $('start-knopf').textContent = 'Weiter';
void feldzugKarte($('start-feldzug'));   // 24.12. Feldzug: Gebiet, Lage und Fortschritt
if ((await infoLaden()).weltNeu) {   // niemand spielt: der Erste darf die zerstörte Welt neu beginnen
  const k = $('start-weltneu'); k.hidden = false;
  k.onclick = async () => {
    if (!confirm('Welt neu beginnen? Alle Zerstörungen werden endgültig verworfen.')) return;
    k.disabled = true;
    const code = $('start-zugang').hidden ? '' : $('start-code').value.trim().slice(0, 40);
    const a = await fetch('weltneu', { method: 'POST', headers: { ...sitzungKopf(), ...(code ? { 'x-zombi3d-code': code } : {}) } }).then(r => r.json()).catch(() => ({}));
    if (a.ok) { k.hidden = true; $('start-hinweis').textContent = 'Die Welt ist neu.'; } else { k.disabled = false; $('start-hinweis').textContent = a.grund || 'Das hat nicht geklappt.'; }
  };
}
let zumStand = new URLSearchParams(location.search).has('stand');   // 11.12. Knopf „Schießstand“: derselbe Start, nur in den Raum 'schiessstand'
if ((await infoLaden()).schiessstand) { const k = $('start-stand'); k.hidden = false; k.onclick = () => { zumStand = true; k.disabled = true; $('start-form').requestSubmit(); }; }
$('start-form').onsubmit = e => { e.preventDefault(); if (losWarten) return; eilen(); verlauf.weiter = true; $('start').classList.add('laden'); if (weltFertig) return void starten($('start-name').value.trim()); startWunsch = true; $('start-knopf').disabled = true; $('start-knopf').textContent = 'Lade Welt …'; };
if (q.has('auto')) eilen();   // Tests und Direktstart: keine Auswahl, volle Fahrt
ladeZeit.marke('auswahl');
const daten = await ladeWeltdaten(); ladeZeit.marke('daten');
const { gelaende, kollision } = daten;
const startOrt = lagerVon(daten.innen)?.start[0] ?? { x: 0, z: 0 };   // dort wird zuerst geladen (Safehouse)
for (const t of kachelListe(daten.meta)) if (abstandKachel(t, startOrt.x, startOrt.z) <= Math.min(START_RADIUS, kachelRadien(szene.stufe).welt)) vorab(`${BASIS}kacheln/h_${t.i}_${t.j}.bin`);   // die Häuserdateien laden schon, während der Rest vorbereitet wird
Staffel.beschriften = new URLSearchParams(location.search).has('beschriften');
const staffel = new Staffel(szene.scene);   // 0.37.0: neue Kachel-Netze gestaffelt in die Szene (Ruckler beim ersten Zeichnen vermeiden)
const weltGrafik = await baueWelt({ scene: staffel, renderer: szene.renderer }, daten);
if (daten.vtg?.tote?.length) gefalleneZeichnen(staffel, daten).catch(e => console.warn('[gefallene]', e));   // 19.12. LVL2: Gefallene als Kulisse (client/gefallene.mjs)
const kartenDienst = new Kartendienst();   // 0.36.0: Karten je Kachel im Hintergrund
await luft();
const nachtLicht = new NachtLicht({ haus: weltGrafik.haus, daten, scene: staffel, ort: startOrt, dienst: kartenDienst });   // P4: Fenster und Lichtschein bei Nacht
if (daten.innen && !SPAREN) { await moebelTexturVorab(); await moebelFormenVorab(luft); }
const innenH = daten.innen ? new InnenHaeuser({ scene: szene.scene, innen: daten.innen, modelle: await moebelLaden(), szene, basis: BASIS, gelaende: daten.gelaende, meta: daten.meta, hausInfo: daten.hausInfo }) : null;   // M4a: begehbare Häuser
innenH?.tuerFarbenSetzen(weltGrafik.haus.tueren); if (innenH) { innenH.nacht = nachtLicht; innenH.wandFarbe = weltGrafik.haus.wandFarbe; }
const weltobjekte = await weltobjekteBauen(staffel, daten);
if (innenH) innenH.fzModelle = weltobjekte.fahrzeuge?.modelle;   // 0.99.49 Werkstattfahrzeuge in den Großhallen: dieselben Modelle
const raender = await raenderBauen({ scene: staffel, daten });
await luft();
const zaunD = daten.kollision.zaeune ? new ZaunDarstellung({ scene: szene.scene, zaeune: daten.kollision.zaeune, gelaende: daten.gelaende, sparsam: SPAREN, ringe: daten.grund }) : null;   // 0.66.0: Gartenzäune, Hecken, Mauern
await luft();
const gartenD = new GartenDarstellung({ scene: szene.scene, daten, sparsam: SPAREN, krieg });   // Hintergärten: Gartenhaus, Wäschespinne, Terrassentisch … (Kulisse)
// 20.12. Gregor: „Wenn ich mit der Drohne fliege, verbessern sich einige Ansichten nicht (Bäume, Blätter)“ – Detailstufe von Bäumen, Pflanzen, Zäunen und Gärten
// folgt im Drohnenflug der Kamera statt der Figur
const lodOrt = () => (drohne?.aktiv ? szene.kamera.position : netz.vor);
const pflanzen = await pflanzenBauen(szene.scene, daten.gelaende, daten.baeume, szene.renderer, daten.meta, daten.pflanzen, daten.kollision);   // Bäume (nah Modell, fern Bild) und Büsche/Gras (0.11.1, E13)
const kulisse = await kulisseBauen({ scene: staffel, basis: BASIS, daten, sparsam: SPAREN, fernBaeume: pflanzen.fernNetz, meer: weltGrafik.meer });   // 0.39.0: Gelände, Häuser, Wald, Isar und Alpen hinter den Rändern (client/kulisse.mjs)   // 0.39.0: Zäune, Hecken, Lärmschutzwand, Geländer, Quarantänesperren (client/raender.mjs)   // Autos, Mülltonnen, Kisten (M3)
await luft();
const ausstT0 = performance.now(), ausstOrte = daten.strassen ? ausstattungRechnen({ strassen: daten.strassen, ausstattung: daten.ausstattung, halb: daten.meta, frei: (x, z) => !daten.kollision.blockiert(x, z, 0.3) && !daten.kollision.torFrei.imStreifen(x, z, 0.3) }) : null;
if (ausstOrte) daten.kollision.setzeKlein(kleinListe(ausstOrte));   // 9.12. Verkehrszeichen/Ampeln fallen unter Panzer/Lkw (Ids nach den Möbeln)
daten.ausstLinien = ausstOrte?.linien ?? []; if (daten.strassen?.inseln) daten.ausstLinien.push(...kmLinien());   // 16.12. Parkbuchten des Kaufmarkts   // 0.99.43 Halte- und Wartelinien (zum gezeichneten Boden)
await luft();
const gleise = gleiseZeichnen(staffel, daten.gelaende, daten.ausstattung?.gleise ?? (daten.krim ? daten.strassen?.strassen.filter(s => s.t === 'rail' && s.p?.length >= 4).flatMap(s => imQuadrat(s.p, 746)) : null), ausstOrte?.bue);
await luft(); const krimBild = daten.krim ? krimZeichnen(staffel, daten, nachtLicht.laternen) : null, krimFern = HORIZONT === 'kertsch' && kulisse ? krimHorizont(staffel, (x, z) => kulisse.hoeheGrob(x, z)) : null;   // 25.12. LVL3 Kertsch: Leitungen, Gasrohre, Haltestellen, Schilf, Müll   // 13.12. Industriegleis mit Bahnübergängen (client/gleise.mjs)
await luft();
const strassenAusst = new StrassenAusstattung({ scene: staffel, daten, orte: ausstOrte, moebelBruch: daten.kollision.moebelBruch });   // Verkehrszeichen, Ampeln, Gullys, Flicken (client/strassenausstattung.mjs)
await luft();
new ParkbuchtenDarstellung({ scene: staffel, daten, pb: daten.parkbuchten });
await luft();
new KreideDarstellung({ scene: staffel, daten });
await luft();
new KofferDarstellung({ scene: staffel, daten });   // 13.12. Paket C3: Koffer neben schräg abgestellten Autos (client/strassenchaos.mjs)   // 13.12. Paket C2: Kreidebilder auf den Spielstraßen (client/kreidebilder.mjs)   // 13.12. Paket C1: Parkbuchten und Baumscheiben (client/parkbuchten.mjs)
strassenAusst.ms = Math.round(performance.now() - ausstT0);
await luft();
const strassenMoebel = new StrassenMoebel({ scene: staffel, daten, basis: 'modelle/strasse/', deckel: ausstOrte?.deckel, ampeln: ausstOrte?.ampeln ?? [], moebelBruch: daten.kollision.moebelBruch, ampelId0: ausstOrte ? daten.kollision.moebelBruch.nM + ausstOrte.schilder.length : 0 });   // Bänke, Haltestellen, Container … (client/strassenmoebel.mjs)
await luft();
const bodenWahl = new BodenWahl({ scene: staffel, renderer: szene.renderer, boden: weltGrafik.boden, daten, basis: BASIS, pflanzen, dienst: kartenDienst });
if (daten.gelaende.decks) pflanzen.entfernen((x, z, busch) => !busch && daten.gelaende.decks.an(x, z) !== null);   // 25.12. Gregor: „Auf dem Deck des Schiffes wächst Gras“ – kein Gras und keine Blumen auf Kai, Stegen und Schiff
if (daten.gelaende.terrasse) { const t = daten.gelaende.terrasse; pflanzen.entfernen((x, z) => x > t.x0 && x < t.x1 && z > t.z0 - 8 && z < t.z1); }   // LVL4: auf der Raketenstellung wächst nichts
dreckUmgebung(daten.gelaende);   // 20.12. Schlamm auf der Kleidung (client/dreck.mjs)
const mulden = new Mulden(szene.scene, daten.gelaende); pflanzen.entfernen((x, z) => mulden.nah(x, z)); mulden.neuHoeren.push(() => pflanzen.neuPruefen());   // 26.12. Handgranaten
const wiese = TEIL.gras ? new Wiese({ scene: szene.scene, gelaende: daten.gelaende, bodenWahl, meta: daten.meta, gesperrt: daten.gelaende.erdwerke ? (x, z, ...r) => pflanzen.grasGesperrt(x, z, ...r) || !daten.gelaende.erdwerke.grasFrei(x, z, 0.15) : pflanzen.grasGesperrt, wind: pflanzen.wind }) : null; if (wiese) wiese.an = true;   // 15.12. Ultra: echte Halme
const feldGesperrt = daten.gelaende.erdwerke ? (x, z) => pflanzen.grasGesperrt(x, z) || !daten.gelaende.erdwerke.grasFrei(x, z, 0.6) : pflanzen.grasGesperrt;
const felderBild = daten.felder ? new FelderBild({ scene: szene.scene, gelaende: daten.gelaende, felder: daten.felder, wind: pflanzen.wind, gesperrt: feldGesperrt }) : null;   // 24.12. Weizen, Raps, Schlammseen (Kertsch)
const hochgrasBild = daten.hochgras ? new FelderBild({ scene: szene.scene, gelaende: daten.gelaende, felder: daten.hochgras, wind: pflanzen.wind, gesperrt: feldGesperrt }) : null;   // 26.12. hohes Gras am Straßenrand (gemeinsam/hochgras.mjs)
if (daten.gelaende.erdwerke) pflanzen.entfernen((x, z, busch) => busch ? daten.gelaende.erdwerke.loch(x, z) < 0.75 : !daten.gelaende.erdwerke.grasFrei(x, z, 0.3), true);   // 26.12. Blumen und Büsche schwebten über frischen Trichtern
trichterHoeren.push(l => { felderBild?.trichterNeu(l); hochgrasBild?.trichterNeu(l); pflanzen.neuPruefen(); });
await bodenWahl.setzen(q.get('boden') ?? 'gezeichnet');   // 12.12. Gregor: Luftbild als 3D-Boden weg (Menüpunkt entfernt), nur noch gezeichnet; die Eckkarte zeigt weiter Luftbilder (client/minikarte.mjs). ?boden=luft nur für Prüfbilder
await luft();
const schilder = new Schilder({ scene: staffel, daten });   // Straßenschilder, Fassadenschilder, Kreuz auf der Kirche
await luft();
const werbung = new Werbung({ scene: staffel, daten, sparsam: SPAREN, krieg, laternen: nachtLicht.orte, umgeknickt: () => nachtLicht.umMap }); nachtLicht.beiUmknicken = i => werbung.laterneUm(i);   // 13.12. Planen, Großflächen, Plakate, Aufsteller, Litfaßsäulen (client/werbung.mjs)
await luft();
const einrichtungen = new Einrichtungen({ scene: staffel, daten, fenster: weltGrafik.haus.fenster, sparsam: SPAREN });   // 13.12. Feuerwehr, Rathaus, Kaufhaus: Zutaten (client/einrichtungen.mjs, Tabelle gemeinsam/sonderhaeuser.mjs)
// 0.36.0: Weltkacheln – gezeichnet und im Speicher ist nur, was um den Betrachter gebraucht wird (Reihenfolge = Rang bei gleichem Abstand)
let standSicht = 0;   // 11.12. Schießstand: Mindestsicht (Nebel und Kachel-Laderadius), sonst 0
const kachelWelt = new KachelWelt({ staffel, meta: daten.meta, stufe: () => (standSicht > (szene.stufe?.sicht ?? 1e9) ? { ...szene.stufe, sicht: standSicht } : szene.stufe), anzeige: an => { if ($('kachelladen').hidden === an) $('kachelladen').hidden = !an; } });
{ const haus = weltGrafik.haus.kachel, dinge = weltobjekte.kachel, nah = d => d <= kachelWelt.radien().nah;
  if (daten.innenKacheln) kachelWelt.ebene('innen', 'innen', daten.innenKacheln.ebene);   // 0.37.0: Pläne der begehbaren Häuser je Weltkachel nachladen
  kachelWelt.ebene('boden', 'boden', weltGrafik.boden.grund);
  kachelWelt.ebene('fein', 'fein', { ...weltGrafik.boden.fein, braucht: 'boden', weich: true, luft: 40 });
  kachelWelt.ebene('haus', 'welt', { ...haus, beiAbstand: (e, d) => haus.klein(e, nah(d)) });
  kachelWelt.ebene('dinge', 'klein', { ...dinge, beiAbstand: (e, d) => dinge.klein(e, nah(d)) });
  kachelWelt.ebene('baeume', 'welt', pflanzen.kachel);
  if (nachtLicht.laternen) kachelWelt.ebene('laternen', 'klein', nachtLicht.laternen.kachel);
  if (raender) kachelWelt.ebene('raender', 'klein', raender.kachel);
  kachelWelt.ebene('werbung', 'klein', { bauen: function* (t) { return yield* werbung.bauen(t.k); }, entladen: (_, t) => werbung.entladen(t.k) });
  kachelWelt.ebene('einrichtungen', 'welt', { braucht: 'haus', bauen: function* (t) { return yield* einrichtungen.bauen(t.k); }, entladen: (_, t) => einrichtungen.entladen(t.k) });
  kachelWelt.ebene('schilder', 'klein', { braucht: 'haus', bauen: function* (t) { return yield* schilder.bauen(t.k, Object.values(kachelWelt.plan.inhalt('haus', t.k).netze)); }, entladen: (_, t) => schilder.entladen(t.k) });
}
const ortAnzeige = new OrtAnzeige($('uhr'), daten.strassen?.strassen);   // „Wo bin ich?“: Straßenname neben der Uhr
const waffenModelle = await waffenmodelleLaden(), kisteModell = await kisteLaden();
heldenWahl.buehne.waffenSetzen(waffenModelle);   // 0.99.100 Vorschau zeigt die gewählte Waffe
let gischt = null;
let hinterland = null, stuetz = null, militaer = null, gegner = null, raketen = null, granaten = null, truemmer = null, schmerz = null, schuetzen = null, parade = null;
szene.scene.add(szene.kamera);                  // Kamera in der Szene: der Hörer (AudioListener) hängt daran
const ego = await new EgoSicht(waffenModelle).laden(), sfx = new Schusseffekte(szene.scene, szene), leuchtspur = sfx.leuchtspur.bind(sfx), egoWaermer = new Vorwaermer(szene.renderer, ego.scene, ego.kamera); egoWaermer.an = false;
sfx.leuchtspur = (a, b, ...r) => { nachtLicht.schuss(a, b); return leuchtspur(a, b, ...r); };   // Treffer am Leuchtenkopf: Lampe aus   // Ego-Ansicht (E5): Viewmodel in eigener Szene, nach der Welt gezeichnet
Object.assign(sfx.einschuesse, { kollision, gelaende, netzeAn: (x, z) => {   // 0.99.11 Einschusslöcher an der gezeichneten Wand: Häusernetze der Kacheln um (x, z)
  const aus = []; for (const t of kachelWelt.plan.kacheln) if (x > t.x0 - 8 && x < t.x1 + 8 && z > t.z0 - 8 && z < t.z1 + 8) { const n = kachelWelt.plan.inhalt('haus', t.k)?.netze; if (n) aus.push(...Object.values(n)); }
  return aus; } });
let ehUi = null;   // Station Erste Hilfe am Schießstand (client/erstehilfeui.mjs)
let bossK = null, geraeusche = null, zombieListe = [], zdListe = [], ton = null, wk = null, ui = null, behaelter = null, zerst = null, einsturz = null, chat = null, sprache = null, aufgabenUi = null, schiffK = null, stellungK = null, quizUi = null, versorgungUi = null, geheim = null;   // aufgabenUi/quizUi: Aufgaben im HUD, Quiz beim Durchsuchen (0.15.0)
let autoStufenT = 0;
const lampen = new Lampen(szene.scene);
let sichtMeldT = 0, sichtGemeldet = 0;   // 0.99.153 Paket K
const tagNacht = new TagNacht(szene, $('uhr'));   // Tag und Nacht (0.24.0): Spielzeit vom Server, Licht/Himmel/Nebel/Uhr; ?zeit=21:45 hält sie für Prüfbilder fest
if (q.has('zeit')) { const [hh, mm = 0] = q.get('zeit').split(':').map(Number); if (Number.isFinite(hh)) tagNacht.festsetzen(hh + (mm || 0) / 60); }
tagNacht.aktualisieren();
const nachtsicht = new Nachtsicht($('cv'), tagNacht); sfx.nachtsichtAn = () => nachtsicht.an;   // 0.95.0 Feindfeuer unter Nachtsicht heller
// 12.12. Mündungsfeuer als Stern in der Röhre (client/nachtsicht.mjs): nur bei freier Sicht (Wände, Hügel)
nachtsicht.kamera = szene.kamera;
// 23.12. Programme für die Nachtsicht im Hintergrund übersetzen: sobald es dämmert leise (ein Teil je Bild), beim Druck auf N zügig; höchstens 8 s, dann eben beim Zeichnen
let nvWarm = null, nvEilig = false; egoWaermer.ziel = () => nvZiel;
nachtsicht.waermen = (eilig = true) => { nvEilig ||= eilig; return nvWarm ??= (async () => {
  nvZiel = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }); const luft = () => (nvEilig ? (performance.now() - nvT > 8 ? new Promise(r => setTimeout(() => { nvT = performance.now(); r(); }, 0)) : null) : new Promise(r => requestAnimationFrame(r))), takt = { luft, gleichzeitig: () => (nvEilig ? 8 : 2), ziel: nvZiel, nurZiel: true }; let nvT = performance.now();
  try { await Promise.race([(async () => { await egoWaermer.stueckweise(true, takt); if (!szene.nachbild.c?.renderTarget1) await vorwaermer.stueckweise(true, takt); })(), new Promise(r => { const uhr = setInterval(() => { if (nvEilig) { clearInterval(uhr); setTimeout(r, 8000); } }, 200); })]); } catch (e) { console.warn('[nachtsicht]', e); }
})(); };
nachtsicht.sicht = p => { const k = szene.kamera.position; return kollision.sichtfrei(k.x, k.z, p.x, p.z) && !gelaende.verdeckt?.({ x: k.x, y: k.y, z: k.z }, { x: p.x, y: p.y, z: p.z }); };
sfx.nvStern = (p, s) => nachtsicht.stern(p, s); sfx.nvGrell = (p, s) => nachtsicht.grell(p, s);
let lsStation = null, lsUi = null, lsLaden = null;   // 3a Lehrsaal (lsStarten)
const blockiert = () => hud.menueOffen() || evak.offen || punkte.offen || !!geheim?.offen || !!ui?.fensterOffen || !!chat?.tippt || !!quizUi?.offen || !!ehUi?.offen || !!lsUi?.offen;   // Menü, Inventar/Fundfenster offen oder es wird im Chat getippt: keine Spielaktionen
let neustartUi = null, buendel = null, wache = null, befehle = null;   // befehle: Befehlsleiste für die Bots (kein „Fenster“: die Wache bleibt aus)
// Wache (server/botwache.mjs): bei diesen offenen Fenstern sichert ein Bot die Figur. Chat: solange getippt wird; am Touch-Gerät schon bei offenem Chat (er verdeckt die
// Knöpfe) – außer man läuft oder feuert dabei weiter
const fensterOffen = () => spielt && (blockiert() || (touch.an && !!chat?.offen && !steuerung.stick && !steuerung.feuer) || touch.anordnenAn);
const mausFangen = () => { vollbildAn(); if (!touch.an && !neustartUi?.gefragt) $('cv').requestPointerLock?.()?.catch?.(() => {}); };
// 21.12. Gregor: „mir gefällt, dass es dann fast in Vollansicht läuft“ – Vollbild beim Loslegen und beim Zurückklicken ins Spiel (Einstellung vollbild, Standard an).
// Der Browser erlaubt es nur aus einem Klick/Tastendruck heraus; Esc verlässt es wie gewohnt.
function vollbildAn() {
  if (einst.vollbild === false || q.has('auto') || document.fullscreenElement || !document.fullscreenEnabled || navigator.userActivation?.isActive === false) return;
  document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => {});
}   // Touch-Steuerung arbeitet ohne Pointer Lock; solange man zum Neustart gefragt wird, bleibt die Maus frei
const zd = new ZombieDarstellung(szene.scene, await zombieFigurenLaden(location.search, krieg() ? [] : (await infoLaden()).zombieArten || null), Number(q.get('zmax')) || (SPAREN ? ZOMBIES_SPARSAM : MAX_ZOMBIES_GEZEICHNET));
await luft();
const effekte = new Effekte(szene.scene);
// 25.12. ausgeworfene Hülsen der Figuren; der Boden: Gelände bzw. Hausboden, sonst die Höhe, auf der der Schütze steht (Obergeschoss, Dach)
Huelsen.welt = new Huelsen(szene.scene, { zahl: SPAREN ? HUELSEN.zahlSpar : HUELSEN.zahl, glanz, boden: (x, z, y) => { const h = gelaende?.hoeheAn(x, z, 0) ?? y; return Math.abs(h - y) < 0.6 ? h : y; } }); Huelsen.kamera = szene.kamera;
const sprung = new Sprung(); let leerVorher = false;   // 20.12. Fallen in Gräben, Leertaste springt (client/sprung.mjs)
const entfernungsMesser = new EntfernungsMesser();   // 12.12. Entfernung und Wind am Fadenkreuz
const wirkungen = new Wirkungen({ rauch: () => fahrK?.rauch?.pool, lautRegen: () => einst.lautRegen ?? 1, szene, gelaende, daten, effekte, ton: () => ton, fahr: () => fahrK?.liste ?? [], panzer: () => [...(militaer?.panzer ?? []), ...(militaer?.marder ?? [])], feuer: () => granaten?.feuer ?? [], wetterWahl: new URLSearchParams(location.search).get('wetter') ?? '', wetterEingabe: () => tagNacht.wetterEingabe(), windEigen: () => !!netz.stand, windTempo: v => pflanzen?.windTempo?.(v) });   // 0.64.0
wirkungen.wiese = () => wiese;   // 22.12. Grundfarbe der Halme für fliegendes Gras
sfx.beiSchuss = (p, d, form) => effekte.muendungsdruck(p, d, form);   // 22.12. Mündungsdruck im Liegen
const wuerfe = new WurfKlient(szene.scene, { ort: (x, z, eb) => gelaende.hoeheAn(x, z, eb), effekte, ton: () => ton });   // Steine/Dosen der werfenden Zombies
await luft();
const blut = new BlutBoden(szene.scene, (x, z, eb) => gelaende.hoeheAn(x, z, eb));
blut.wand = (p, d) => { const t = kollision.strahl(p[0], p[2], p[0] + d[0] * 2.4, p[2] + d[2] * 2.4, 0, null, [p[1], p[1]]); return t < 1 ? sfx.einschuesse.wandFlaeche([p[0] + d[0] * 2.4 * t, p[1], p[2] + d[2] * 2.4 * t], d) : null; };   // 16.12. Wand hinter dem Getroffenen
effekte.blut.landen = (x, z, dick, vx, vz) => blut.tropfen(x, z, blut.ebene ?? 0, dick, vx, vz);
blut.mesh.material.uniforms.sonne.value.copy(szene.sonnenRichtung); const blutSchirm = new BlutSchirm();
await luft();
const menschenD = new MenschenDarstellung(szene.scene, (x, z) => gelaende.hoeheAn(x, z) + kollision.stammHub(x, z), blut);   // 0.32.0: Menschen der Stadt
// E8: Grafikstufe (fest oder Automatik) → Pflanzen, Zombie-Animation, Partikel (nur Zahlen, keine Materialwechsel)
szene.beiStufe = s => { nachtLicht.stufe(s); pflanzen.detail(s.gras, s.radius); pflanzen.windStaerke(s.effekte < 0.7 ? 0 : 1); zd.detail = { faktor: s.anim, vollN: s.vollN, schattenN: s.schattenN, lodAb: s.lodAb }; effekte.menge = s.effekte; blut.menge = s.effekte; };
szene.beiStufe(szene.stufe);   // Lachen unter Leichen, Spritzer am Boden

function schnellHeilen() { if (spielt && !blockiert() && !fahrK.drin && !netz.ich.unten) ui?.schnellHeilen(); }
const steuerung = new Steuerung($('cv'), { beiMenue: menue, beiKamera: kameraUmschalten, beiSchlag: schlagen, beiWaffe: n => { if (!quizUi?.taste(n === 0 ? 2 : n - 1)) wk?.waehlen(n); }, beiNachladen: () => wk?.nachladen(), beiE: eAktion, beiZweit: zweitAktion, beiPunkte: () => { if (spielt && !blockiert()) punkte.umschalten(true); }, beiInventar: inventarUmschalten, beiLampe: lampeSchalten, beiNachtsicht: nachtsichtSchalten, beiFernglas: fernglasSchalten, beiDrohne: drohneSchalten, beiNachschub: nachschubRufen, beiWerfer: () => { if (spielt && !blockiert()) wk?.werfer(); }, beiAutoFeuer: () => { if (spielt && !blockiert()) autoFeuerSchalten(); }, beiBotModus: () => { if (spielt && (botModusAn ? !chat?.tippt : !blockiert())) botModusSchalten(); }, beiHeilen: schnellHeilen, beiChat: () => { if (spielt && !hud.menueOffen()) chat?.oeffnen(); }, beiSprechen: an => sprache?.taste(an), beiFahrTaste: (code, wdh) => spielt && !blockiert() && fahrK.taste(code, wdh), beiKarte: () => { if (spielt && !blockiert()) minikarte?.umschalten(); }, beiKartenZoom: n => { if (spielt && !blockiert()) minikarte?.zoomen(n); } });
// 0.92.0 Bot-Modus (Gregor: „Bot Mode an, PC steuert Held“): Taste K oder Knopf; der Server lässt den Vertretungs-Bot spielen, die Figur folgt dem Server (netz.gefuehrt),
// Eingaben beenden ihn nicht – nur K/Knopf. Anzeige oben wie bei der Wache.
let botModusAn = false;
function botModusSchalten(an = !botModusAn) { netz.senden2('botmodus', an ? 1 : 0); }
function botModusZeigen(an) {
  if (an === botModusAn) return; botModusAn = an; if (wache) wache.botModus = an;
  document.body.classList.toggle('botmodus', an); const m = $('menu-botmodus'); if (m) m.textContent = an ? '🤖 Bot-Modus beenden (K)' : '🤖 Bot spielen lassen (K)';
  const el = $('botmodus-zeile'); if (el) el.hidden = !an;
  hud.meldung(an ? '🤖 Bot-Modus an – der Bot spielt deinen Helden. K beendet ihn.' : 'Bot-Modus aus – du spielst wieder selbst.');
}
// 0.92.0 automatisch feuern ein/aus (Taste B, auch am PC; im Panzer: Autofeuer der Kanone, dieselbe Einstellung)
function autoFeuerSchalten(an = !einst.touchAutoFeuer) { einst.touchAutoFeuer = an; Einst.speichern(einst); const c = $('menu-touchauto'); if (c) c.checked = an; hud.meldung(`Automatisch feuern ${an ? 'an' : 'aus'} (B)`); fahrK.erfAnzeige?.(); }
function nachtsichtSchalten() { if (spielt && !blockiert() && (document.body.classList.contains('krieg') || nachtsicht.an)) { nachtsicht.schalten(); suMenue.setzeSchalter('su-nachtsicht', nachtsicht.an); } }
let drohne = null, nachschub = null;
function nachschubRufen() { if (spielt && krieg() && !blockiert() && !netz.ich.unten) nachschub?.rufen(); }   // 22.12. Nachschub-Trupp (client/nachschubklient.mjs, server/nachschub.mjs)
function drohneSchalten(art = 'fpv') { if (spielt && document.body.classList.contains('krieg') && (drohne?.aktiv || !blockiert())) drohne?.schalten(art); }
// 12.12. Fernglas (Taste Z bzw. Knopf): Soldaten im Gefecht und am Schießstand haben es immer, sonst nur als Fund im Inventar
function fernglasSchalten() {
  if (!spielt || blockiert() || !wk) return;
  const an = !wk.fernglas, B = document.body.classList;
  if (an && (fahrK.drin || netz.ich.unten)) return;
  if (an && !(B.contains('krieg') || B.contains('stand') || ui?.inv.p.some(p => p[0] === 'fernglas'))) { hud.meldung?.('Du hast kein Fernglas'); return; }
  wk.fernglas = an; netz.senden2('fernglas', an); $('t-fernglas')?.classList.toggle('an', an);
}
function lampeSchalten() { if (spielt && !blockiert()) netz.senden2('lampe'); }
steuerung.egoModus = einst.kamera === 'ego'; steuerung.abstand = einst.abstand; steuerung.mausFaktor = einst.maus; steuerung.mausYInvert = einst.mausYInvert;
// Touch-Steuerung (0.13.0): automatisch auf Tablets, sonst aus (Einstellung „Touch-Steuerung“, zum Prüfen ?touch=1)
const touch = new Touch($('cv'), steuerung, { erfassung: () => fahrK.erfassungSchalten(), autoFeuer: () => fahrK.autofeuerSchalten(), e: eAktion, zweit: zweitAktion, nachladen: () => wk?.nachladen(), waffe: n => { if (spielt && !blockiert()) wk?.waehlen(n); }, werfer: () => { if (spielt && !blockiert()) wk?.werfer(); }, inventar: inventarUmschalten, lampe: lampeSchalten, nachtsicht: nachtsichtSchalten, fernglas: fernglasSchalten, drohne: drohneSchalten, verband: schnellHeilen, kamera: kameraUmschalten, menue: () => menue(), fahrTaste: code => { if (spielt && !blockiert()) fahrK.taste(code); } });
const tipps = new Tipps({ el: $('tipp'), an: () => einst.tipps !== false, touch: () => touch.an, krieg });   // 0.99.81 Tipps für Einsteiger
touch.aussehen(einst.touchGroesse, einst.touchDeckkraft); touch.setzen(touchAn(einst.touch, location.search)); touch.feuerLinks(einst.touchFeuerLinks);
const EIGENE_AN = ULTRA && (q.get('qualitaet') ?? einst.qualitaet) === 'eigene';
const hud = new Hud(einst, {
  beiAenderung: (k, v) => { if (k === 'qualitaet' && v === 'eigene') return;   // 21.12. erst der Knopf „Übernehmen“ speichert (client/eigengrafik.mjs)
    einst[k] = v; Einst.speichern(einst); if (k === 'tipps' && v) tipps.zuruecksetzen(); if (k === 'kamera') steuerung.egoModus = v === 'ego'; if (k === 'qualitaet') { szene.qualitaetSetzen(v); const amStart = !$('start').hidden; if (amStart && $('start-name').value.trim()) { einst.name = $('start-name').value.trim(); Einst.speichern(einst); } if (((v === 'ultra') !== ULTRA || EIGENE_AN || (v === 'ultra' || v === 'hoch') !== ULTRA_LICHT) && (amStart || confirm(v === 'ultra' ? 'Ultra braucht eine schnelle Grafikkarte und gilt nach dem Neuladen der Seite. Jetzt neu laden?' : 'Die neue Grafikstufe gilt ganz erst nach dem Neuladen der Seite. Jetzt neu laden?'))) { window.__z3dNeuladen = true; location.reload(); } } if (k === 'kantenTouch' && confirm('Die Kantenglättung gilt erst nach dem Neuladen der Seite. Jetzt neu laden?')) { window.__z3dNeuladen = true; location.reload(); } if (k === 'bildrate') szene.bildGrenzeSetzen(v); if (k === 'lautstaerke' || k === 'lautMusik' || k === 'lautRede') window.__startmusik?.setzen?.(einst); if (k === 'abstand') steuerung.abstand = v; if (k === 'maus') steuerung.mausFaktor = v; if (k === 'mausYInvert') steuerung.mausYInvert = v; if (k === 'lautstaerke') ton?.lautstaerke(v); if (k === 'tonModus') ton?.modusSetzen(v); if (k === 'mikro') sprache?.mikroArt(v); if (k === 'stimmen') sprache?.stimmen(v); if (k === 'touch') touch.setzen(touchAn(v, location.search)); if (k === 'autoNehmen') ui?.autoMelden(); if (k === 'touchGroesse' || k === 'touchDeckkraft') touch.aussehen(einst.touchGroesse, einst.touchDeckkraft); if (k === 'touchFeuerLinks') touch.feuerLinks(v); if (k === 'kartenbild' || k === 'kartenDeck') minikarte?.einstellen(einst); },
  beiWeiter: () => menue(false),
});
new StartMenue();   // 16.12. Grafik & Ton auf dem Anmeldebildschirm
new EigenGrafik({ einst, auswahlen: [$('menu-qualitaet'), $('sm-qualitaet')], uebernehmen: werte => {   // 21.12. Stufe „Eigene Einstellung“: Häkchen speichern und neu laden
  einst.qualitaet = 'eigene'; einst.grafikEigen = werte; if (!$('start').hidden && $('start-name').value.trim()) einst.name = $('start-name').value.trim(); Einst.speichern(einst);
  const u = new URL(location.href), alt = u.href; u.searchParams.delete('qualitaet'); u.searchParams.delete('eigen'); window.__z3dNeuladen = true; if (u.href === alt) location.reload(); else location.replace(u.href);
} });
$('menu-touchreset').onclick = () => { touch.lageZuruecksetzen(); hud.meldung?.('Knöpfe zurückgesetzt'); };
$('menu-touchanordnen').onclick = () => { menue(false); touch.anordnen(true); };
const netz = new Netz(kollision);
await luft();
nachschub = new NachschubKlient({ netz, scene: szene.scene, gelaende, rufen: nachschubRufen });
drohne = new DrohneKlient({ netz, steuerung, scene: szene.scene, gelaende, hud, ton: () => ton });   // 0.72.0 FPV-Drohne
const HELI_AUSSEN = { x: -1e5, z: -1e5, ebene: 0 }, heli = new HeliKlient({ netz, steuerung, scene: szene.scene, gelaende, hud, ton: () => ton, daten, waffenModelle, schuss: (m, halter, lauf) => fahrK.schussEreignis(m, halter, lauf) });   // 13.12. NH90 vom Safehouse-Dach (client/hubschrauberklient.mjs)
const vorposten = new VorpostenKlient({ netz, scene: szene.scene, gelaende, kollision: daten.kollision, rauch: () => fahrK?.rauch?.pool });   // 24.12. Stützpunkt, Verbandsplatz, Drohnenrampe der A400M-Trupps
const a400 = new A400mKlient({ netz, scene: szene.scene, gelaende, ton: () => ton, sfx, steuerung, kollision });   // 19.12. A400M landet einmal pro Runde (client/a400mklient.mjs)
const bewohner = innenH ? new BewohnerKlient({ netz, innen: daten.innen, innenH }) : null;   // 23.12. Bewohner in den Häusern (Krieg)
const versteck = new VersteckKlient({ netz, innen: daten.innen });   // P7: Schrank, Bett …
await luft();
const barr = new BarrikadeKlient({ netz, scene: szene.scene, innen: daten.innen });   // P3: Barrikaden am Safehouse
await luft();
const evak = new EvakKlient({ netz, scene: szene.scene, gelaende, kollision, innen: daten.innen, weltobjekte });   // P3: Funkruf, Bus, Abschluss
evak.beiNeu = () => { if (ui?.fensterOffen) fensterZu(); if (geheim?.offen) geheim.schliessen(); };
evak.beiAbschluss = m => { if (m.rueck) geraeusche?.startlied.nochmal(); punkte.umschalten(false); if (ui?.fensterOffen) fensterZu(); steuerung.loesen(); touch.loesen(); document.exitPointerLock?.(); $('abschluss-punkte').replaceChildren(...(punkte.stand.an && m.punkte?.length ? [punkteTabelle(m.punkte, punkte.ich)] : [])); };
const lage = new LageKlient({ netz });   // 0.90.2 wer ist online, Truppstärke (Taste U)
const punkte = new PunkteKlient({ netz, beiAuf: () => { steuerung.loesen(); touch.loesen(); document.exitPointerLock?.(); }, beiZu: () => { if (!ui?.fensterOffen) mausFangen(); }, code: () => codeLesen() });
// Fahrzeuge (0.16.0): Netz/Vorhersage und alles Sichtbare; früh angelegt, damit die Lichter vor dem ersten Bild in der Szene sind
const fahrNetz = new FahrNetz(netz, kollision, gelaende, autosMitPosten(daten.autos, daten.grenze));
await blattVorab(luft);
const fahrK = new FahrKlient({ netz, fahr: fahrNetz, szene, gelaende, kollision, steuerung, daten, weltobjekte, hud, ton: () => ton, effekte, sfx, touch, behaelter: () => behaelter, geraeusche: () => geraeusche ,
  einst, einstMerken: o => { Object.assign(einst, o); Einst.speichern(einst); }, seite: () => (krieg() ? einst.seite : null) ?? 'bw', feinde: seite => gegner?.feinde(seite) ?? [], waffen: () => wk });   // 0.92.0 Zielerfassung; 12.12. waffen: Ton des Koax-MG
await luft();
const lkwK = new LkwKlient({ netz, steuerung, scene: szene.scene, hud, fahrK });   // 13.12. Transport-Lkw zum Einbruch, im Wechsel mit dem NH90 (client/lkwklient.mjs)
const transport = { get drin() { return heli.drin || lkwK.drin || a400.drin; }, angebot: v => a400.angebot() ?? heli.angebot(v) ?? lkwK.angebot(v) ?? hochdachAngebot(kollision.hoch, v, netz, steuerung.yaw + Math.PI), kamera: c => a400.kamera(c) || heli.kamera(c) || lkwK.kamera(c) };   // NH90, Lkw oder (24.12. Einflug nach Kertsch) A400M
fahrK.dar.nato = new Set(autosMitPosten(daten.autos, daten.grenze).flatMap((a, k) => (a.nr >= KONVOI_NR ? [k] : [])));   // 0.99.145 Konvoi-Unimogs in NATO-Tarnung
fahrK.dar.wrackboden.pflanzenSetzen(pflanzen);   // 20.12. kein Gras und keine Büsche im Erdfleck um Wracks (client/wrackboden.mjs)
await luft();
const sanitaet = new SanitaetKlient({ netz, scene: szene.scene, gelaende: daten.gelaende, kollision: daten.kollision, modelle: () => weltobjekte.fahrzeuge?.modelle, laden: art => weltobjekte.fahrzeuge?.nachladen?.(art) });   // Sanitätsstelle (server/sanitaet.mjs)
// Ausbildung Schritt 2: Station Erste Hilfe am Schießstand – Tafel und Übungspuppen (client/uebungspuppe.mjs), Fenster (client/erstehilfeui.mjs), Ausbilder Jan mit Stimme
// (client/ausbilder.mjs), Server server/erstehilfe.mjs. 11.12.2026: alles erst geladen, wenn der Schießstand eine Station meldet – das normale Spiel lädt davon nichts.
let ehStation = null, ehJan = null, ehStimme = null, ehLaden = null, ehLief = false, ehBlick = null;
const EH_REICHWEITE = 4;   // m um die Tafel (gemeinsam/erstehilfe.mjs EH.reichweite)
function ehStarten(platz) {
  ehLaden ??= Promise.all([import('./uebungspuppe.mjs'), import('./erstehilfeui.mjs'), import('./ausbilder.mjs')]).then(([P, U, A]) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'erstehilfe.css'; document.head.append(css);
    ehStation = new P.ErsteHilfeStation({ scene: szene.scene, gelaende: daten.gelaende });
    ehStimme = new A.EhStimme({ einst }); ehJan = new A.Ausbilder({ scene: szene.scene, gelaende: daten.gelaende, waffenModelle });
    ehUi = new U.ErsteHilfeUi({ stimme: ehStimme, senden: (a, d) => netz.senden2(a, d), beiAuf: () => { steuerung.loesen(); touch.loesen(); document.exitPointerLock?.(); }, beiZu: () => { if (!ui?.fensterOffen) mausFangen(); }, beiUebung: a => {
      ehStation.uebungZeigen(a);
      const lauf = !!a && !a.ende, k = ehStation.platz?.knien?.[1], p = ehStation.platz?.puppen?.[1];
      if (lauf && !ehLief && k) { steuerung.yaw = k.blick + Math.PI; steuerung.pitch = 0.95; }   // Ego: auf die Puppe hinunter (Figur blickt (sin, cos), Kamera yaw = blick + π)
      // außen: feste Kamera vom Kopfende (bei drei Verwundeten hinter dem Helfer); der Verletzte liegt in der Mitte der freien Fläche neben dem Fenster
      ehBlick = lauf && k && p ? { k, p, weit: a.fall?.puppen?.length > 1 } : null; ehBlickSetzen();
      ehLief = lauf; } });
    netz.ereignis.ehMenue = m => ehUi.menue(m); netz.ereignis.eh = a => ehUi.zeigen(a);
    // 12.12.: untersuchen per Klick auf den Verletzten (Raycast auf die Figur), Schild mit der Körperzone am Mauszeiger
    const cv = szene.renderer.domElement, strahl = new THREE.Raycaster(), ndc = new THREE.Vector2();
    const treffer = e => { if (!ehUi?.untersuchbar || !ehStation) return null; const r = cv.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); strahl.setFromCamera(ndc, szene.kamera); return ehStation.zoneBei(strahl); };
    cv.addEventListener('click', e => { const t = treffer(e); if (t) ehUi.untersuchen(t); });
    let zoneT = 0; cv.addEventListener('pointermove', e => { const jetzt = performance.now(); if (jetzt - zoneT < 60) return; zoneT = jetzt; ehUi?.zoneZeigen(treffer(e), e.clientX, e.clientY); });
    addEventListener('resize', () => ehBlickSetzen());
    return true;
  }).catch(e => { console.warn('Station Erste Hilfe nicht geladen:', e.message); ehLaden = null; return false; });
  ehLaden.then(ok => { if (ok) { ehStation.setzen(platz); for (const p of platz?.puppen ?? []) pflanzen.aussparen?.(p.x, p.z, 2); } });
}
// Ausbildung 3d: Station Schießlehrer (client/schiesslehrer.mjs, client/schiesslehrerui.mjs, server/schiesslehrer.mjs) – Tafel, Klappscheiben, Hauptfeldwebel Brandl
let slPosten = null, slStation = null, slLehrer = null, slStimme = null, slUi = null, slLaden = null, abcUi = null, pzaUi = null, gkUi = null;
// Paket 0–2: Dummys (überall im Stand), Spreng- und Wurfplatz mit Brandl (client/stationen.mjs, client/stationui.mjs, server/stationen.mjs)
let dummyAnz = null, spPlatz = null, stUi = null, stSp = null, brandlBei = null, dpPlatz = null, stDp = null, uhHaus = null, stUh = null;   // Paket 3: Drohnenplatz (client/drohnenplatz.mjs), Paket 4: Übungshaus (client/uebungshaus.mjs)
netz.ereignis.dummies = l => (dummyAnz ??= new DummyAnzeige({ scene: szene.scene, gelaende })).setzen(l);
netz.ereignis.dummy = a => (dummyAnz ??= new DummyAnzeige({ scene: szene.scene, gelaende })).aendern(a);
function stStarten(sp, M, ux, uz, dp = null, uh = null) {
  if (stSp) return; stSp = sp; stDp = dp; stUh = uh;
  if (uh) { uhEinbauen(kollision, uh); import('./uebungshaus.mjs').then(U => { if (stUh === uh && !uhHaus) (uhHaus = new U.UhHaus({ scene: szene.scene, gelaende })).setzen(uh); }).catch(e => console.warn('Übungshaus nicht geladen:', e.message)); }
  (spPlatz = new SpPlatz({ scene: szene.scene, gelaende })).setzen(sp); wandEinbauen(kollision, sp);
  if (dp) import('./drohnenplatz.mjs').then(D => { if (stDp === dp && !dpPlatz) (dpPlatz = new D.DpPlatz({ scene: szene.scene, gelaende })).setzen(dp); }).catch(e => console.warn('Drohnenplatz nicht geladen:', e.message));
  pflanzen.entfernen?.((x, z) => stationenFrei(M, ux, uz, x, z)); kollision.setzeBuesche?.(kollision.buesche.filter(q => !stationenFrei(M, ux, uz, q.x, q.z)));   // Gelände ohne Bäume und Büsche (wie der Server)
  Promise.all([slLaden, import('./stationui.mjs')]).then(([ok, U]) => {
    if (!ok || stUi) return;
    stUi = new U.StationUi({ sl: slUi, senden: (a, d) => netz.senden2(a, d), eFrei: () => eAnderes(netz.vor, 'st') });
    netz.ereignis.stMenue = m => stUi.menue(m); netz.ereignis.st = a => stUi.zeigen(a); netz.ereignis.stRuf = e => stUi.rufen(e);
  }).catch(e => console.warn('Sprengplatz nicht geladen:', e.message));
}
const stAngebot = v => {
  if (!spielt || !stSp || blockiert() || netz.ich.unten || fahrK?.drin) return null;
  const bei = T => T && Math.hypot(v.x - T.x, v.z - T.z) < 3.5;
  return bei(stSp.tafel) ? { hinweis: 'E: Sprengplatz (Brandl)', tun: () => netz.senden2('stMenue') } : bei(stDp?.tafel) ? { hinweis: 'E: Drohnen (Brandl)', tun: () => netz.senden2('stMenue') } : bei(stUh?.tafel) ? { hinweis: 'E: Häuserkampf (Brandl)', tun: () => netz.senden2('stMenue') } : null;
};
// 12.12. Grabenkampf: Grabentafel vor dem Übungsgraben (gemeinsam/graben.mjs GRABEN_TAFEL), Brandl steht daneben
const gkOrt = () => { const G = gelaende.graben; if (!G) return null; if (!G.gkOrt) { const [x, z] = G.welt(GRABEN_TAFEL.e, GRABEN_TAFEL.q), [lx, lz] = G.welt(GRABEN_TAFEL.e + 1.2, GRABEN_TAFEL.q - 1); G.gkOrt = { tafel: { x, z }, lehrer: { x: lx, z: lz } }; } return G.gkOrt; };
const gkAngebot = v => {
  const o = spielt && !blockiert() && !netz.ich.unten && !fahrK?.drin ? gkOrt() : null;
  return o && Math.hypot(v.x - o.tafel.x, v.z - o.tafel.z) < 3.5 ? { hinweis: 'E: Grabenkampf (Brandl)', tun: () => { if (!slLaden) return; slLaden.then(() => netz.senden2('gkMenue')); } } : null;
};
// Brandl steht an der Tafel, die der Spieler näher hat (oder an der seine Lektion läuft); bei der Vorführung am Rand der Wurfwand. Wechsel = Sprung, kein Fußmarsch über 70 m
function brandlPlatz(kam) {
  const sl = slStation?.platz; if (!stSp) return sl;
  const a = stUi?.a, d = p => Math.hypot(kam.position.x - p.x, kam.position.z - p.z);
  const orte = { sl, sp: stSp, dp: stDp, hk: stUh, gk: gkOrt() };
  let bei = a ? (a.platz ?? 'sp') : gkUi?.a ? 'gk' : slUi?.a ? 'sl' : null;
  if (!bei) bei = Object.keys(orte).filter(k => orte[k]?.tafel).sort((x, y) => d(orte[x].tafel) - d(orte[y].tafel))[0] ?? 'sl';
  if (bei !== brandlBei) { brandlBei = bei; if (slLehrer) slLehrer.pos = null; }
  if (bei === 'sl' || !orte[bei]) return sl;
  const o = orte[bei]; return { tafel: o.tafel, lehrer: a?.phase === 'vorfuehrung' && bei === 'sp' ? o.werfer : o.lehrer };
}
function slStarten(platz, scheiben, bahn = null) {
  slLaden ??= Promise.all([import('./schiesslehrer.mjs'), import('./schiesslehrerui.mjs'), import('./ausbilder.mjs'), import('./abcui.mjs'), import('./pzaui.mjs'), import('./grabenui.mjs')]).then(([S, U, A, B, P, GU]) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'schiesslehrer.css'; document.head.append(css);
    slStation = new S.SchiessStation({ scene: szene.scene, gelaende: daten.gelaende });
    slStimme = new A.EhStimme({ einst, basis: 'toene/schiess/' });
    // Brandl steht neben der Tafel; bei der Vorführung „Deckung“ zielt er auf die Nahscheibe hinter dem Busch
    slLehrer = new A.Ausbilder({ scene: szene.scene, gelaende: daten.gelaende, waffenModelle, figur: 'bw_m6', name: 'Brandl', waffe: 'gewehr', zielFn: (pl, a, kam) => {
      const vor = a?.id === 'deckung' && a.phase === 'uebung' && !a.gezeigt, L = vor ? slVorfuehrPlatz(pl) : pl.lehrer;
      return { x: L.x, z: L.z, zielt: vor, sieht: vor ? pl.nah : { x: kam.position.x, z: kam.position.z } };
    } });
    // Prüfung: Beobachtungsposten (Figur der Gegenseite), schaut hin und her (gemeinsam/schiesslehrer.mjs postenBlick, Winkel vom Server)
    slPosten = new A.Ausbilder({ scene: szene.scene, gelaende: daten.gelaende, waffenModelle, figur: 'g_s2', name: 'Posten', waffe: 'ak', zielFn: (pl, a) => ({ x: a.posten.x, z: a.posten.z, sieht: { x: a.posten.x + Math.sin(a.blick) * 10, z: a.posten.z + Math.cos(a.blick) * 10 } }) });
    slUi = new U.SchiesslehrerUi({ stimme: slStimme, senden: (a, d) => netz.senden2(a, d), beiAuf: () => { steuerung.loesen(); touch.loesen(); document.exitPointerLock?.(); }, beiZu: () => { if (!ui?.fensterOffen) mausFangen(); } });
    netz.ereignis.slMenue = m => slUi.menue(m); netz.ereignis.sl = a => slUi.zeigen(a); netz.ereignis.slRuf = r => slUi.ruf(r); netz.ereignis.scheiben = ids => slStation.scheibenSetzen(ids);
    // 4a ABC-Abwehr bei Brandl (client/abcui.mjs): Wind des Schießstands wie standWind unten
    abcUi = new B.AbcUi({ sl: slUi, senden: (a, d) => netz.senden2(a, d), eFrei: () => eAnderes(netz.vor, 'sl'), scene: szene.scene, gelaende: daten.gelaende, wind: () => { const m = netz.stand; if (!m || m.ux == null) return [3, 0]; const v = Number(m.wind ?? 3); return [-m.uz * v, m.ux * v]; } });
    netz.ereignis.abc = a => abcUi.zeigen(a); netz.ereignis.abcRuf = e => abcUi.rufen(e);
    pzaUi = new P.PzaUi({ sl: slUi, senden: (a, d) => netz.senden2(a, d) }); netz.ereignis.pza = a => pzaUi.zeigen(a); netz.ereignis.pzaEreignis = e => pzaUi.ereignis(e);   // 12.12. Panzerabwehr bei Brandl
    gkUi = new GU.GkUi({ sl: slUi, senden: (a, d) => netz.senden2(a, d), scene: szene.scene, gelaende: daten.gelaende, ton: () => ton });   // 12.12. Grabenkampf (client/grabenui.mjs)
    netz.ereignis.gkMenue = m => gkUi.menue(m); netz.ereignis.gk = a => gkUi.zeigen(a); netz.ereignis.gkEreignis = e => gkUi.ereignis(e);
    netz.ereignis.slSchuss = () => {   // Vorführung: Schuss durch den Busch auf die Nahscheibe
      const N = slStation.platz?.nah; if (!N || !wk) return; const L = slVorfuehrPlatz(slStation.platz);
      const mp = new THREE.Vector3(L.x, gelaende.hoeheAn(L.x, L.z, 0) + 1.45, L.z), p = [N.x, gelaende.hoeheAn(N.x, N.z, 0) + 0.55, N.z];
      sfx.leuchtspur(mp, p); sfx.muendungsblitz(mp, 0.55, 5, false, new THREE.Vector3(p[0] - mp.x, p[1] - mp.y, p[2] - mp.z).normalize()); wk.schussTon('gewehr', mp, 1, false, false, null);
    };
    return true;
  }).catch(e => { console.warn('Station Schießlehrer nicht geladen:', e.message); slLaden = null; return false; });
  slLaden.then(ok => { if (ok) { slStation.setzen(platz, scheiben, bahn); abcUi.windsackSetzen(platz); for (const q of [platz.tafel, platz.sand, platz.busch, platz.nah]) pflanzen.aussparen?.(q.x, q.z, 2); } });
}
// Ausbildung 3a: Lehrsaal (client/schiesslehrer.mjs LehrsaalStation, client/lehrsaalui.mjs, server/lehrsaal.mjs)
function lsStarten(platz) {
  lsLaden ??= Promise.all([import('./schiesslehrer.mjs'), import('./lehrsaalui.mjs')]).then(([S, U]) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'lehrsaal.css'; document.head.append(css);
    lsStation = new S.LehrsaalStation({ scene: szene.scene, gelaende: daten.gelaende });
    lsUi = new U.LehrsaalUi({ senden: (a, d) => netz.senden2(a, d), beiAuf: () => { steuerung.loesen(); touch.loesen(); document.exitPointerLock?.(); }, beiZu: () => { if (!ui?.fensterOffen) mausFangen(); } });
    netz.ereignis.lsMenue = m => lsUi.menue(m); netz.ereignis.ls = a => lsUi.zeigen(a);
    return true;
  }).catch(e => { console.warn('Lehrsaal nicht geladen:', e.message); lsLaden = null; return false; });
  lsLaden.then(ok => { if (ok) { lsStation.setzen(platz); for (const q of [platz.tafel, ...platz.baenke]) pflanzen.aussparen?.(q.x, q.z, 1.5); } });
}
const lsAngebot = v => (spielt && lsStation?.platz && !blockiert() && !netz.ich.unten && !fahrK?.drin && lsStation.naheTafel(v.x, v.z, 5) ? { hinweis: 'E: Lehrsaal (Prüfungen)', tun: () => netz.senden2('lsMenue') } : null);
const slVorfuehrPlatz = pl => ({ x: pl.liegen.x + Math.cos(pl.sand.w) * 0.9, z: pl.liegen.z - Math.sin(pl.sand.w) * 0.9 });   // neben der Liegestelle hinter den Sandsäcken: Schusslinie durch den Busch
const slAngebot = v => (spielt && slStation?.platz && !blockiert() && !netz.ich.unten && !fahrK?.drin && slStation.naheTafel(v.x, v.z, 3.5) ? { hinweis: 'E: Schießlehrer', tun: () => netz.senden2('slMenue') } : null);
function ehBlickSetzen() { steuerung.festBlick = ehBlick ? ehKamera(ehBlick.k, ehBlick.p, ehBlick.weit, ehUi?.freiNdc?.() ?? { x: 0, y: 0 }) : null; }
// frei: Mitte der freien Bildfläche (−1 … 1); der Blick wird so gedreht, dass der Verletzte dort erscheint statt in der Bildmitte
function ehKamera(k, p, weit, frei) {
  const y = gelaende.hoeheAn(p.x, p.z, 0) + 0.25;
  let von;
  if (!weit) { const hx = Math.sin(p.w ?? 0), hz = Math.cos(p.w ?? 0); von = [p.x - hx * 2.9, y + 2.2, p.z - hz * 2.9]; }   // einzelne Puppe: vom Fußende schräg von oben – Helfer und Jan knien hinten links und rechts, verdecken ihn nicht
  else { const dx = p.x - k.x, dz = p.z - k.z, l = Math.hypot(dx, dz) || 1; von = [k.x - dx / l * 5, y + 3.8, k.z - dz / l * 5]; }   // drei Verwundete: hinter dem Helfer, die Reihe quer im Bild
  const cam = szene.kamera, tv = Math.tan(cam.fov * Math.PI / 360), th = tv * cam.aspect;
  const v = new THREE.Vector3(p.x - von[0], y - von[1], p.z - von[2]), d = v.length(); v.normalize();
  const rechts = new THREE.Vector3().crossVectors(v, new THREE.Vector3(0, 1, 0)).normalize(), oben = new THREE.Vector3().crossVectors(rechts, v);
  const ziel = new THREE.Vector3(p.x, y, p.z).addScaledVector(rechts, -frei.x * d * th).addScaledVector(oben, -frei.y * d * tv);
  return { von, x: ziel.x, y: ziel.y, z: ziel.z };
}
const ehAngebot = v => (spielt && ehStation && !blockiert() && !netz.ich.unten && !fahrK?.drin && ehStation.naheTafel(v.x, v.z, EH_REICHWEITE - 0.5) ? { hinweis: 'E: Erste-Hilfe-Ausbildung', tun: () => netz.senden2('ehMenue') } : null);
const leuchtKugeln = new LeuchtKugeln({ netz, scene: szene.scene, boden: (x, z) => gelaende.hoeheAn(x, z), tagNacht, kamera: () => szene.kamera, rauch: () => fahrK?.rauch });   // Vorfeldbeleuchtung der Stellungen (server/leuchtkugel.mjs)
const aufklaerung = new AufklaerungKlient({ netz, scene: szene.scene, ton: () => ton, rauch: fahrK.rauch, kamera: () => szene.kamera });   // 0.80.0 feindliche Aufklärungsdrohne
await luft();
const kriegsschaden = new KriegsSchaden({ scene: szene.scene, haus: weltGrafik.haus, daten, gelaende, kollision, fahrK, pflanzen });
const hallenK = new HallenSchadenKlient({ scene: szene.scene, gelaende, effekte, feuer: () => fahrK.feuer, dachY: (x, z) => kriegsschaden.dachHoehe(x, z), hell: () => 1 - (nachtLicht.faktor ?? 0), imHaus: nr => { const k = innenH?.drin ?? -1; return k >= 0 && daten.innen?.haeuser[k]?.nr === nr; } });   // 0.99.152 Paket F: zerschossene Hallen
await luft();
const glasBoden = new GlasBoden({ scene: szene.scene, haus: weltGrafik.haus, gelaende });   // 0.99.40 Scherben unter kaputten Fenstern
const scheiben = new ScheibenBruch({ haus: weltGrafik.haus, netz, effekte, ton: () => ton });
const kletterF = new FensterKletternKlient({ innen: daten.innen, scheiben, netz }); barr.beiKlettern = id => kletterF.abreissen(id, netz.vor);   // 0.99.50 durch zerschossene Fenster klettern   // 0.83.0 zerschossene Fenster   // 0.74.0 zersprungene Fenster, Krater, Schutt, Rauch, Tote entlang der Front
let besten = null;   // Bestenlisten-Fenster (Startseite, Menü)
let suUnsichtbar = false, kameraFrei = false, eigene = null, blick = 0, spielt = false, klingT = 0, schlagT = 0, helfenT = 0, helfenAn = false, probe = null;
const EIGENE_ANIM = new Set(['boden', 'aufstehen', 'helfen', 'treffer', 'durchsuchen', 'aufheben']);   // vom Server bestimmt (sonst Vorhersage bzw. lokaler Schlag)
const perf = { bild: 0, zd: 0 };   // gleitende Mittel in ms (Headless-Messung)
netz.ereignis.wf = m => wuerfe.abwurf(m); netz.ereignis.wi = m => wuerfe.aufprall(m);   // Wurf eines Zombies: Abwurf / Aufprall (Treffer kommt als 'getroffen')
netz.ereignis.getroffen = menge => { blutSchirm.treffer(menge);
  if (menge > 0) { const q = schuetzen?.letzter(), v = netz.vor, b = q && v ? szene.kamera.getWorldDirection(new THREE.Vector3()) : null; beschuss.treffer(menge, b ? pfeilWinkel(v.x, v.z, b.x, b.z, q.x, q.z) : null); }   // 19.12. A4 Kamera-Ruck von der Trefferseite weg
  if (menge >= 5) { const v = netz.vor, eb = v.ebene ?? 0, q = schuetzen?.letzter(), rx = q ? v.x - q.x : Math.random() - 0.5, rz = q ? v.z - q.z : Math.random() - 0.5, y = gelaende.hoeheAn(v.x, v.z, eb); blut.ebene = eb; if (steuerung.egoModus === false) effekte.spritzen(v.x, y + 1.2, v.z, menge > 30, false, rx, rz, y); blut.spritzer(v.x, v.z, eb, rx, rz, 0.16, 2); blut.anWand(v.x, y + 1.2, v.z, rx, rz, menge > 30 ? 2 : 1); }   // 16.12. eigener Treffer
  hud.treffer(); geraeusche?.getroffen(); tipps.ereignis('getroffen'); };
await luft();
const leichensaecke = new LeichensackKlient({ netz, scene: szene.scene, gelaende: daten.gelaende });   // 10.12.
const stellungen = new StellungenKlient({ netz, scene: szene.scene, gelaende: daten.gelaende, kollision: daten.kollision });   // 0.99.46 Sandsackwälle der BW-Stellungen
// Treffer auf einen Zombie: [x, z (cm), tot, Trefferhöhe (cm), Zone 0 Rumpf/1 Kopf/2 Bein, Zombie-Nr] (Nahkampf: nur die ersten drei) → Blut, Zucken
netz.ereignis.zombieTreffer = ([cx, cz, tot, h, zone, id, w]) => {   // w: Flugrichtung des Geschosses in 1/100 rad (24.12.); ohne Angabe vom eigenen Spieler weg
  const x = vonCm(cx), z = vonCm(cz);
  const eb = netz.vor.ebene ?? 0;   // Treffer meist im eigenen Geschoss; ohne Zombie-Eintrag (Nahkampf) zählt das des Spielers
  const zo = id ? zdListe?.find(q => q.id === String(id)) : null, ebz = zo?.ebene ?? eb;
  if (h === undefined) geraeusche?.nahTreffer(x, gelaende.hoeheAn(x, z, ebz) + 1.2, z, schlagT > -0.6 && Math.hypot(x - netz.vor.x, z - netz.vor.z) < NAHKAMPF[nahArt()].reichweite + 1.5 ? nahArt() : null, netz.fremde());   // Nahkampftreffer
  const yb = gelaende.hoeheAn(x, z, ebz), yt = yb + (h === undefined ? 1.2 : h / 100), rx = w === undefined ? x - netz.vor.x : Math.sin(w / 100), rz = w === undefined ? z - netz.vor.z : Math.cos(w / 100); blut.ebene = ebz;
  effekte.spritzen(x, yt, z, !!tot, zone === 1, rx, rz, yb);
  blut.spritzer(x, z, ebz, rx, rz, tot ? 0.3 : zone === 1 ? 0.24 : 0.18, tot ? 4 : zone === 1 ? 3 : 2); if (Math.hypot(x - netz.vor.x, z - netz.vor.z) < 120) blut.anWand(x, yt, z, rx, rz, zone === 1 ? 3 : tot ? 2 : 1);
  if (id) zd.zucken(String(id), x - rx, z - rz, zone === 1 ? 1.6 : 1);
};
netz.ereignis.ursache = t => { hud.todesUrsache = t; const e = $('neustart-titel'); if (e) e.textContent = 'Du liegst am Boden (' + t + ')'; };   // 0.96.1 Todesursache im Bild
// Funk entzerren: Funksprüche (📻) laufen einzeln durch die Warteschlange (3 s Pause, nach 10 s verworfen, Wichtiges zuerst; gemeinsam/funkschlange.mjs), alles andere sofort
const funkSchlange = new FunkSchlange(), funkAnzeigen = t => { if (funkVon(t)?.id === 'deckung') { funkSchlange.sofort(t, performance.now()); hud.meldung(t); funkHoeren(t); } else if (typeof t === 'string' && t.startsWith('📻')) funkSchlange.ein(t, performance.now(), funkVorrang(t)); else { hud.meldung(t); funkHoeren(t); } };
setInterval(() => { if (sprache?.vorrang.spricht) { funkSchlange.halten(250); return; } const t = funkSchlange.naechster(performance.now()); if (t) { hud.meldung(t); funkHoeren(t); } }, 250);
nachtLicht.melde = l => netz.senden2('la', l); netz.ereignis.laa = l => nachtLicht.lampenStand(l);
netz.ereignis.meldung = t => { if (hud.menueOffen()) suMenue.antwort(t); if (!funkZeigen(t, einst.funk)) return; funkAnzeigen(t); };
netz.ereignis.funk = m => { if (!Array.isArray(m)) return; const [t, x, z] = m, v = netz.vor; if (!funkZeigen(t, einst.funk, Number.isFinite(x) ? Math.hypot(x - v.x, z - v.z) : null)) return; funkAnzeigen(t); };   // 0.99.23 Funkfilter mit Ort
// 0.84.3 gesprochene Funksprüche; 0.98.3: noch nicht geladen → erst laden, dann sprechen; ohne Aufnahme: Funkrauschen mit Piepton, damit man merkt, dass Funk kommt
function funkHoeren(t) {
  if (!ton || typeof t !== 'string' || !t.includes('📻')) return;
  const tt = transportTeile(t); if (tt) { scharfSprechen(ton, tt).then(ok => { if (!ok) ton.funkPiep(); }, () => ton.funkPiep()); return; }   // 13.12. NH90-Pilot und Lkw-Fahrer (Bausteine, client/transportfunk.mjs)
  if (!t.includes('„')) return;
  const teile = scharfTeile(t, uiSprache === 'en'); if (teile) { scharfSprechen(ton, teile).then(ok => { if (!ok) ton.funkPiep(); }, () => ton.funkPiep()); return; }   // 12.12. Scharfschützen-Warnung aus Bausteinen
  const f = funkVon(t); if (!f || (f.de === false && uiSprache !== 'en')) { ton.funkPiep(); return; }   // 0.99.317 de: false → deutsche Aufnahme fehlt noch
  const d = spracheDatei(`funk_${f.id}.ogg`), los = () => { if (!ton.spiele('funk', null, 1, 1, { eigen: true, datei: d })) ton.funkPiep(); };
  if (ton.festeDatei(d)) los(); else ton.laden(d).then(los, () => ton.funkPiep());
}
// 0.99.4 Countdown bis zum Granateinschlag (server/aufklaerung.mjs 'cd'): gesprochen (Funkstimme) und groß in der Bildmitte oben
let cdEl = null, cdUhr = 0;
netz.ereignis.cd = k => {
  if (typeof k !== 'number') return;
  const d = spracheDatei(`funk_cd_${k}.ogg`), los = () => ton?.spiele('funk', null, 1, 1, { eigen: true, datei: d });
  if (ton) { if (ton.festeDatei(d)) los(); else ton.laden(d).then(los, () => {}); }
  if (!cdEl) { cdEl = document.createElement('div'); cdEl.id = 'countdown'; Object.assign(cdEl.style, { position: 'fixed', left: '50%', top: '16%', transform: 'translateX(-50%)', font: 'bold 72px system-ui, sans-serif', color: '#ffd34d', textShadow: '0 0 12px #000, 0 2px 4px #000', pointerEvents: 'none', zIndex: 40, transition: 'opacity 0.4s' }); document.body.appendChild(cdEl); }
  cdEl.textContent = k > 0 ? String(k) : 'Einschlag!'; cdEl.style.opacity = '1';
  clearTimeout(cdUhr); cdUhr = setTimeout(() => { cdEl.style.opacity = '0'; }, k > 0 ? 1100 : 1500);
};
fahrK.feuerInnen = () => innenH?.feuerF ?? 1;   // 24.12. Feuerschein im Haus nur schwach (kein Schatten, schien durch die Wände)
netz.ereignis.front = m => { front = m; kriegsschaden.setzen(m); scheiben.anwenden(); };
netz.ereignis.zeit = m => tagNacht.vomServer(m);   // Spielzeit (server/tageszeit.mjs)
netz.ereignis.kiZeiten = m => Object.assign(zd.zeiten, m);   // Dauer von Sprung, Schrei, Liegen, Aufstehen: die Zombie-Bewegungen richten sich danach
netz.ereignis.nachtlicht = m => nachtLicht.setzen(m);   // Verwaltung: Licht bei Nacht
netz.ereignis.egoansicht = m => ego.armeWaehlen(m.arme, true);   // Verwaltung: Ego-Arme (im Browser gemerkt, damit der nächste Start gleich die richtigen lädt)
// Superuser-Testmenü (server/superuser.mjs): erscheint im Menü, sobald der Server die Anmeldung bestätigt hat; davor steht dort die Anmeldung (client/testzugang.mjs)
const testzugang = new Testzugang({ netz, beiEsc: () => menue(false) });
const nachtsichtSu = () => { nachtsicht.schalten(); suMenue.setzeSchalter('su-nachtsicht', nachtsicht.an); };   // Testmenü: geht in beiden Spielarten
const suMenue = new SuMenue({ netz, zu: () => menue(false), nachtsicht: nachtsichtSu, windZeigen: () => standWind(), augen: { wert: () => augenGemerkt() ?? VISIERE.gewehr.augen, setzen: v => augenEinstellen(v) },   // 24.12. Reiter statt Auswahllisten (client/sumenue.mjs)
  beiBefehl: wert => {   // was der Browser selbst macht
    const [befehl, art, , groesse] = wert.split(':');
    if (befehl === 'nv') { nachtsicht.farbeSetzen(art); if (!nachtsicht.an) nachtsichtSu(); hud.meldung('Nachtsicht ' + (art === 'weiss' ? 'weiß' : 'grün')); return true; }
    if (befehl === 'einschlag') { einschlagWunsch = Number(groesse) || 2; menue(false); return true; }   // 0.96.0 kommt nach dem Schließen des Menüs (menue)
    return false;
  } });
netz.ereignis.su = m => { suUnsichtbar = !!m?.unsichtbar; testzugang.angemeldet(!!m?.an); suMenue.zustand(m); if (!m?.gedanken) for (const f of fremde.values()) f.gedankeSetzen?.(''); };
netz.ereignis.sprungliste = m => suMenue.sprungliste(m);
netz.ereignis.sprungblick = w => { blick = w; steuerung.yaw = w + Math.PI; steuerung.pitch = Math.min(steuerung.pitch, 0.1); };   // 24.12. nach dem Sprung zum Ziel schauen
let standTafelT = 0;
netz.ereignis.standTreffer = m => { const el = $('stand-tafel'); el.textContent = m.text; el.classList.toggle('treffer', !!m.ok); el.hidden = false; clearTimeout(standTafelT); standTafelT = setTimeout(() => { el.hidden = true; }, 8000); };   // 11.12. Entfernung, Treffer, Abweichung
// 11.12. Schießstand: Wind quer zur Bahn (von links nach rechts), damit der Rauch aus dem Blickfeld zieht; Stärke im Menü (nur hier im Browser)
const standWind = () => { const m = netz.stand; if (!m || m.ux == null) return; const v = Number(m.wind ?? 3), feld = $('stand-wind'); if (feld) feld.value = String(v);   // 11.12. Stärke vom Server (gilt für alle, auch die Nebelsperre)
  windSetzen(-m.uz * v, m.ux * v); wind.duenner = DUENNER_STAND; const gf = fahrK?.feuer; if (gf?.himmelAn) gf.himmelSetzen(gf.himmelAn); };   // ferne Säulen neigen sich mit dem neuen Wind   // vom Wind geschobener Rauch wird dünner (DUENNER_STAND je m)
netz.ereignis.stand = m => { standWind(); if (truemmer) truemmer.uebung = true;   // 12.12. Übungsplatz: Krater und Trümmer verschwinden (client/truemmer.mjs UEBUNG_S)
  if (m?.eh) ehStarten(m.eh); if (m?.sl) slStarten(m.sl, m.scheiben, m.ux != null ? { x: m.x, z: m.z, ux: m.ux, uz: m.uz } : null); if (m?.ls) lsStarten(m.ls); if (m?.ux != null && !gelaende.buehne) { const b = standBuehne({ x: m.x, z: m.z }, m.ux, m.uz, (x, z) => gelaende.terrainAn(x, z)); buehneEinbauen(gelaende, kollision, b); buehneZeichnen(szene.scene, b);   // 11.12. Podeste 1, 2, 3 m
    const M = { x: m.x, z: m.z }; pflanzen.entfernen?.((x, z, busch) => aufBahn(M, m.ux, m.uz, x, z, busch ? BAHN_FREI.bis : BAHN_FREI.maehen));   // 12.12. Bahn frei: Büsche weg, vorn gemäht (server/schiessstand.mjs ebenso)
    kollision.setzeBuesche?.(kollision.buesche.filter(q => !aufBahn(M, m.ux, m.uz, q.x, q.z)));
    { const sf = (x, z) => ohneStumpf(M, m.ux, m.uz, x, z) || stationenFrei(M, m.ux, m.uz, x, z); kollision.stumpfFrei = sf;   // 13.12. keine Baumstümpfe auf der Bahn (wie server/schiessstand.mjs); schon gefällte vorher ('wz' kommt vor 'stand')
      kollision.baumStumpf?.forEach((s, k) => { if (s && sf(kollision.baeume[k][0], kollision.baeume[k][1])) kollision.baumStumpf[k] = 0; }); pflanzen.stuempfeWeg?.(sf); } if (m.sp) stStarten(m.sp, M, m.ux, m.uz, m.dp, m.uh); }
  document.body.classList.add('stand'); suMenue.imStand(m); if (!standSicht) { standSicht = 1100; szene.mindestSicht(standSicht); } };   // 11.12. Ziele auf 400 m: Nebel erst ab 750 m; 13.12. 1100 m, Dunst erst ab 900 m (client/szene.mjs STAND_DUNST)   // 11.12. gekürztes Menü (stil.css .nicht-stand)
netz.ereignis.bg = l => { for (const [id, t] of l) fremde.get(id)?.gedankeSetzen?.(t); };   // 0.99.18 Testmenü „Bot-Gedanken“ (server/bots.mjs)   // 0.95.0 Unsichtbar
let einschlagWunsch = 0;
netz.ereignis.td = l => { for (const [id, z] of l) { daten.innen?.setzeTuer(id, z); geraeusche?.tuerZustand(id, z); } };   // Haustüren im Umkreis (Sichtfilter des Servers)
netz.ereignis.belebt = () => hud.meldung('Du wurdest wiederbelebt');
netz.ereignis.neustart = bue => hud.meldung(bue ? 'Neustart am Safehouse – deine Ausrüstung liegt, wo du gefallen bist (siehe Karte)' : 'Neustart am Safehouse');

// Schlag: Faust-Clip, Blick zur Kamerarichtung (Third-Person: Figur dreht sich zum Fadenkreuz), Treffer rechnet der Server
function schlagen() {
  if (!spielt || blockiert() || netz.ich.unten || versteck.drin || evak.drin || klingT > 0) return;
  klingT = NAHKAMPF[wk && wk.inv.a === 0 && wk.nk ? wk.nk : 'faust'].abkling;   // Platz 3 = Nahkampfwaffe, sonst Faust
  schlagT = SCHLAG_DAUER; blick = steuerung.yaw + Math.PI; ego.schlag(SCHLAG_DAUER);   // (stand seit 0.4.0 versehentlich im Kommentar der Zeile darüber: der eigene Schlag war nicht zu sehen)
  netz.schlag(blick);
  geraeusche?.hieb(nahArt(), null);
}
const nahArt = () => (wk && wk.inv.a === 0 && wk.nk ? wk.nk : 'faust');
const fremde = new Map();   // id → Figur
let minikarte = null;
// Eckkarte (client/minikarte.mjs): eigene Lage und Blickrichtung, Safehouse (Kiste), Mitspieler/Bots, offene Aufgaben mit Ort, Fahrzeuge – keine Zombies
let front = null;   // 0.72.2 Demarkationslinie (Krieg)
// 0.92.0 Karte im Krieg (Gregor: „Eigene Panzer etc. anzeigen. Autos nicht anzeigen“): nur Militärfahrzeuge; eigene Seite blau, Feinde rot und nur,
// wenn sie in den letzten KARTE_GESICHTET s gesichtet wurden (freie Sicht von mir bis 600 m oder ein Mitspieler/Bot bis 250 m). Außerhalb des Kriegs wie bisher alle.
const KARTE_GESICHTET = 30, gesichtet = new Map();   // k → Zeit (s)
let sichtT = 0;
// 0.99.63 Lagekarte der eigenen Seite (server/lagebild.mjs): Feindfahrzeuge und Sichtungen; seit() = s seit dem Empfang (das Alter zählt hier weiter)
let lageKarte = null;
netz.ereignis.lb = m => { const t = performance.now() / 1000; lageKarte = { fz: m[0] ?? [], gr: m[1] ?? [], v: (lageKarte?.v ?? 0) + 1, seit: () => performance.now() / 1000 - t }; };
function kartenFahrzeuge(v, s) {
  const aus = [], A = daten.autos ?? [], kr = krieg(), ich = (kr ? einst.seite : null) ?? 'bw', jetzt = performance.now() / 1000;
  const pruefen = kr && jetzt - sichtT > 0.5; if (pruefen) sichtT = jetzt;
  const andere = pruefen ? netz.fremde().filter(f => !((f.flags ^ (netz.ich.flags ?? 0)) & 64)) : null;
  const extra = []; for (const k of fahrNetz.fz.keys()) if (k >= A.length) extra.push(k);   // Pool-Fahrzeuge (Kolonnen) stehen hinter der Weltliste
  for (let i = 0; i < A.length + extra.length; i++) {
    const k = i < A.length ? i : extra[i - A.length], p = fahrNetz.lage(k); if (!p || Math.abs(p.x - v.x) > 600 || Math.abs(p.z - v.z) > 600) continue;
    const art = fahrNetz.fz.get(k)?.art ?? fahrzeugArt(A[k], k), m = FAHRZEUGE[art]; let farbe = '#4fc3f7', panzer = false;   // Art: Pool-Fahrzeuge (Kolonnen) bekommen sie vom Server
    if (kr) {
      if (!(m?.ziel || NUR_POOL[art]) || fahrNetz.fz.get(k)?.flags & FZ_PLATT) continue;
      panzer = true;
      if (zielSeite(art) !== ich) {
        if (lageKarte) continue;   // 0.99.63 Feindfahrzeuge zeigt die Lagekarte (wie die ganze Seite sie sieht)
        if (pruefen && (Math.hypot(p.x - v.x, p.z - v.z) < 600 && kollision.strahl(v.x, v.z, p.x, p.z, 0) > 0.98 || andere.some(f => Math.hypot(p.x - f.x, p.z - f.z) < 250))) gesichtet.set(k, jetzt);
        if (!(jetzt - (gesichtet.get(k) ?? -1e9) < KARTE_GESICHTET)) continue;
        farbe = '#ff5252';
      }
    }
    aus.push({ x: p.x, z: p.z, w: p.w, l: m?.l ?? 4.5, b: m?.b ?? 1.9, farbe, panzer });
  }
  return aus;
}
function karteZeichnen(dt, v) {
  const s = netz.raum?.state;
  if (drohne?.aktiv) v = drohne.d;   // 13.12. Gregor: im Drohnenflug zeigt die Karte die Gegend unter der Drohne (Blick = Flugrichtung)
  const such = (stUi?.a?.kreise ?? []).map(([x, z, r]) => ({ x, z, r, sym: '?', such: true }));   // 13.12. Drohnen-Aufklärung: Suchkreise (seit 18.12. nach 1 min, schrumpfend) (such: kein Ziel des gelben Pfeils, client/minikarte.mjs)
  const kameraden = netz.fremde().filter(f => !(f.flags & 32) && !((f.flags ^ (netz.ich.flags ?? 0)) & 64));
  minikarte?.aktualisieren(dt, { ich: v, yaw: steuerung.yaw, fahrt: fahrK.drin, front,
    safe: s && (s.kisteX || s.kisteZ) ? { x: vonCm(s.kisteX), z: vonCm(s.kisteZ) } : null,
    safe2: stuetz?.mitte && krieg() && einst.seite !== 'n' ? stuetz.mitte : null,   // Paket 4: zweites Safehouse im Lager am Kaufland
    evak: evak.karte(), buendel: buendel?.eigene(),
    spieler: kameraden.filter(f => f.anim !== 'boden').map(f => ({ x: f.x, z: f.z, name: f.name, bot: !!f.bot || !!(f.flags & 8) })), unten: kartenUnten(kameraden),
    aufgaben: (aufgabenUi?.liste ?? []).filter(a => a.ort && !a.ok).map(a => ({ x: a.ort[0], z: a.ort[1], sym: a.sym, r: a.r, linie: a.linie })).concat(such, nachschub?.marken() ?? [], vorposten.marken(), fahrK.marken()), gitter: krieg(),   // 0.94.0 Koordinatengitter und Haltebereich im Krieg
    fahrzeuge: () => kartenFahrzeuge(v, s), lage: krieg() ? lageKarte : null });   // 0.51.1: nur nahe Fahrzeuge (die Karte zeigt höchstens 1,5 × Sicht)
}
// 14.12. Gregor: Kameraden am Boden, solange man sie wiederbeleben kann – aus der Liste des Servers (auch außer Sicht, server/untenliste.mjs),
// dazu nahe Liegende aus dem Spielstand, falls die Liste noch nicht da ist. Bots hellblau, Menschen rot (client/minikarte.mjs)
function kartenUnten(kameraden) {
  const aus = new Map((netz.unten ?? []).map(([id, x, z, name, bot]) => [id, { x: x / 100, z: z / 100, name, bot: !!bot }]));
  for (const f of kameraden) if (f.anim === 'boden') aus.set(f.id, { x: f.x, z: f.z, name: f.name ?? aus.get(f.id)?.name ?? '', bot: !!f.bot || !!(f.flags & 8) }); else aus.delete(f.id);   // in Sicht und wieder auf den Beinen: sofort weg
  aus.delete(netz.id); return [...aus.values()];
}
let pzfRest = null;   // 0.99.152 Angebot des Servers: so viel Panzerabwehr-Munition liegt am Schützenpanzer in Reichweite (null = keines)
netz.ereignis.pzn = m => { pzfRest = Array.isArray(m) && m.length ? m[0] : null; };
// E: Bodengegenstand aufheben (hat Vorrang, wenn er in Reichweite liegt) oder Behälter durchsuchen/öffnen; der Server prüft Abstand und Zustand
// 14.12. Gregor: „wenn ich eine Übung mittendrin verlasse und woanders E drücke, soll die neue Übung starten oder die Kiste durchsucht werden“ –
// gibt es hier etwas anderes für E (andere Tafel, Kiste, Gegenstand), fangen Handgranaten-, Häuserkampf- und ABC-Übung E nicht mehr ab (ausser: die eigene Tafel)
function eAnderes(v, ausser) {
  if (!v || !spielt) return false;
  if (ehAngebot(v) || lsAngebot(v) || gkAngebot(v) || (ausser !== 'sl' && slAngebot(v)) || (ausser !== 'st' && stAngebot(v))) return true;
  const n = behaelter?.naechste?.(v.x, v.z, v.ebene); return !!(n?.behaelter || n?.boden);
}
function eAktion() {
  if (!spielt || blockiert() || netz.ich.unten) return;
  if (fahrK.drin) { fahrNetz.aussteigen(); return; }   // im Fahrzeug: E = aussteigen
  const hA = transport.angebot(netz.vor); if (hA) { hA.tun(); return; }   // 13.12. NH90: Leiter, aussteigen, abseilen
  const bus = evak.angebot(netz.vor); if (bus) { bus.tun(); return; }   // P3: Evakuierungsbus
  const gef = !ui?.aktionT ? aufgabenUi?.angebot(netz.vor) ?? schiffK?.angebot(netz.vor) ?? stellungK?.angebot(netz.vor) : null; if (gef) { gef.tun(); return; }   // 0.94.0 Gefangenen befreien
  const ehA = ehAngebot(netz.vor); if (ehA) { ehA.tun(); return; }   // Station Erste Hilfe (Schießstand)
  const slA = slAngebot(netz.vor) ?? stAngebot(netz.vor) ?? gkAngebot(netz.vor); if (slA) { slA.tun(); return; }   // 3d Station Schießlehrer
  const lsA = lsAngebot(netz.vor); if (lsA) { lsA.tun(); return; }   // 3a Lehrsaal
  if (pzfRest != null && !ui?.aktionT) { netz.senden2('pznehmen'); return; }   // 0.99.152 Panzerabwehr-Munition am Schützenpanzer (der Server prüft alles)
  if (versteck.drin) { versteck.verlassen(); return; }   // versteckt: E = herauskommen
  if (hilfeZiel || ui?.aktionT) return;
  const bue = buendelZiel(netz.vor); if (bue) { buendel.nehmen(bue); return; }
  const n = behaelter.naechste(netz.vor.x, netz.vor.z, netz.vor.ebene), t = tuerNah(netz.vor);
  const nsA = fahrK.drin ? null : nachschub?.angebot(netz.vor, n.boden ? Math.hypot(n.boden.x - netz.vor.x, n.boden.z - netz.vor.z) : Infinity); if (nsA && !n.gezielt) { nsA.tun(); return; }   // 21.12. Munitionskiste
  const ba = n.boden ? null : barrAngebot(netz.vor, n);
  if (ba) { barr.tun(ba.e); return; }
  const fz = n.boden ? null : fahrK.kandidat(netz.vor);   // Fahrzeug zum Einsteigen (am Heck eines Autos durchsucht E den Kofferraum)
  const vs = n.boden || fz ? null : besonderes(netz.vor, n, t);
  if (n.boden) {
    if (!n.gezielt && behaelter.bodenListe(netz.vor.x, netz.vor.z, netz.vor.ebene ?? 0).length >= 2) ui.boden.oeffnen(netz.vor);   // mehrere Dinge, keines im Fadenkreuz: Bodenfenster
    else if (istWaffe(n.boden)) eHalten = { id: n.boden.id, t: performance.now() };   // Paket 3: kurz = aufheben, lang = tauschen (eHaltenPruefen)
    else netz.senden2('aufheben', n.boden.id);
  }
  else if (fz) fahrNetz.einsteigen(fz.k);
  else if (vs) vs.tun();
  else if (t && !t.kaputt && (!n.behaelter || Math.hypot(t.x - netz.vor.x, t.z - netz.vor.z) <= Math.hypot(n.behaelter.x - netz.vor.x, n.behaelter.z - netz.vor.z))) { if (t.offen) autoZ.zuGemacht(t); netz.senden2('tuer', t.id); }
  else if (n.behaelter) netz.senden2('oeffne', n.behaelter.id);
}
// Paket 3 (Gregor 7.12.): Waffen am Boden – Anzeige „Name 12/30“, langes E tauscht gegen die Waffe auf demselben Platz (auch bei vollem Inventar)
// Tür zum Bedienen: im Erdgeschoss Haustüren (und Seitentüren, Fenster), im Hochhaus auch Wohnungstüren – dort auch im Obergeschoss (gemeinsam/wohnblock.mjs)
function tuerNah(v) { const eb = v.ebene ?? 0; return eb > 1 ? null : daten.innen?.naechsteTuer(v.x, v.z, 2.4, eb) ?? null; }
const eGehalten = () => !!steuerung.tasten[tasteVon('aufheben')] || (steuerung.touchModus && !!steuerung.tasten.KeyE);   // 0.99.150 E ist umbelegbar (Touch setzt weiter KeyE)
const E_LANG = 0.45, _zielD = new THREE.Vector3();   // s
let eHalten = null;
const istWaffe = b => GEGENSTAENDE[b?.item]?.typ === 'waffe';
function waffeText(b) {
  const w = WAFFEN[b.item], name = w?.name ?? dingName(b.item), mag = w?.magazin && b.mag != null ? ` ${b.mag}/${w.magazin}` : '';
  const alt = wk?.inv?.p?.[waffenPlatz(b.item)], tausch = alt ? ` · E halten: gegen ${WAFFEN[alt[0]]?.name ?? alt[0]} tauschen` : '';
  return `E: ${name}${mag} aufheben${tausch}`;
}
function eHaltenPruefen() {
  if (!eHalten) return;
  const lang = (performance.now() - eHalten.t) / 1000 >= E_LANG;
  if (eGehalten() && !lang) return;
  netz.senden2(lang ? 'tauschen' : 'aufheben', eHalten.id); eHalten = null;
}
// Ausrüstungsbündel in Reichweite, wenn weder Behälter noch Tür deutlich näher sind
function buendelZiel(v) {
  const b = buendel?.naechstes(v); if (!b) return null;
  const d = q => (q ? Math.hypot(q.x - v.x, q.z - v.z) : Infinity), n = behaelter.naechste(v.x, v.z, v.ebene), t = tuerNah(v);
  return d(b) <= Math.min(d(n.behaelter), d(t)) + 0.3 ? b : null;
}
// P3: Barrikade am Safehouse, wenn sie näher ist als der nächste Behälter
function barrAngebot(v, n) {
  if (fahrK.drin || versteck.drin) return null;
  const a = barr.angebot(v, (ui?.inv.p ?? []).reduce((s, p) => s + (p[0] === 'bretter' ? p[1] : 0), 0)) ?? kletterF.angebot(v); if (!a) return null;   // 0.99.50 zerschossene Fenster
  if (a.e.art === 'klettern' || a.e.art === 'fklettern') return a;   // an Brettern und offenen Fenstern gewinnt das Klettern – auch gegen einen Behälter an der Tür
  const t = daten.innen?.naechsteTuer(v.x, v.z); return n?.behaelter && t && Math.hypot(n.behaelter.x - v.x, n.behaelter.z - v.z) < Math.hypot(t.x - v.x, t.z - v.z) ? null : a;
}
// 18.12. Gregor: „Türen öffnen und durch Fenster steigen soll ohne E gehen“ (client/autozugang.mjs; Einstellung autoZugang, Standard an)
const autoZ = new AutoZugang();
function autoZugangSchritt(dt, e) {
  if (!spielt || einst.autoZugang === false || netz.ich.unten || fahrK.drin || versteck.drin || ui?.aktionT || hilfeZiel || netz.gefuehrt || botModusAn || drohne.aktiv || transport.drin) return;
  const v = netz.vor; if (v.ebene > 1) return;
  const tuer = tuerNah(v), a = v.ebene ? null : barrAngebot(v, null);
  const fenster = a?.o && (a.e.art === 'klettern' || a.e.art === 'fklettern') ? { o: a.o, a } : null;
  const r = autoZ.schritt(dt, { x: v.x, z: v.z, dx: e.dx, dz: e.dz, tuer: tuer && !tuer.kaputt ? tuer : null, fenster });
  if (r?.art === 'tuer') netz.senden2('tuer', r.t.id);
  else if (r?.art === 'fenster') barr.tun(r.a.e);
}
function zweitAktion() {
  if (!spielt || blockiert() || netz.ich.unten || ui?.aktionT) return;
  barr.tun(barrAngebot(netz.vor, null)?.x);
}
function barrKnopf(a) {
  const k = $('t-klettern'), name = a?.x?.name ?? '';
  if (k.hidden !== !name) k.hidden = !name;
  if (name && k.textContent !== name) k.textContent = name;
}
function inventarUmschalten() {
  if (!spielt || hud.menueOffen() || netz.ich.unten) return;
  ui.umschalten(); if (ui.fensterOffen) document.exitPointerLock?.(); else mausFangen();
}
function fensterZu() { ui.schliessen(); ui.fundSchliessen(); mausFangen(); }
let hilfeZiel = null;

function menue(an, ohneLock) {
  if (besten?.offen) { if (an === undefined) besten.schliessen(); return; }   // Bestenliste liegt über dem Menü
  if (befehle?.offen) {   // Befehlsleiste offen: Esc (der Browser löst den Zeiger) schließt nur sie; der Menü-Knopf öffnet das Menü
    if (an === true && befehle.mausGeloest) return;   // Rechtsklick: Maus zum Klicken in der Leiste
    befehle.schliessen(false); if (an === true) return;
  }
  if (evak.offen) { if (an === undefined) $('abschluss').hidden = true; return; }   // P3: Abschlussbild
  if (punkte.offen) { if (an === undefined) punkte.umschalten(false); return; }
  if (an === true && neustartUi?.selbstGeloest()) return;   // die Neustart-Frage hat die Maus freigegeben: kein Menü
  if (geheim?.offen) { if (an === undefined) geheim.schliessen(); return; }   // Zettel offen: Esc schließt ihn
  if (quizUi?.offen) { if (an === undefined) quizUi.schliessen(); return; }
  if (slUi?.offen) { if (an === undefined) slUi.schliessen(); return; }   // 12.12. Gregor: „Kurs beginnen öffnet im Hintergrund das Esc-Menü“ – Schießlehrer- und Lehrsaal-Fenster wie Erste Hilfe
  if (lsUi?.offen) { if (an === undefined) lsUi.schliessen(); return; }
  if (ehUi?.offen) { if (an === undefined) ehUi.schliessen(); return; }   // Erste-Hilfe-Fenster: Esc schließt es, der freigegebene Mauszeiger öffnet kein Menü   // Quizfrage offen: Esc = nicht antworten, kein Menü
  if (ui?.fensterOffen) { if (an === undefined) fensterZu(); return; }   // Inventar/Fund offen: Esc schließt es, der freigegebene Mauszeiger öffnet kein Menü
  minikarte?.umschalten(false);
  if (chat?.offen && !touch.an) { if (an === undefined) chat.schliessen(); return; }   // Chat offen (Maus ist dafür freigegeben): Esc schließt ihn, kein Menü
  an = an ?? !hud.menueOffen();
  hud.menue(an);
  if (!an && einschlagWunsch) { const g = einschlagWunsch; einschlagWunsch = 0; setTimeout(() => netz.senden2('su', { befehl: 'einschlag', groesse: g, abstand: 21 }), 800); }   // 0.96.0 Testmenü: Einschlag 21 m voraus erst nach dem Schließen des Menüs
  if (an) { testzugang.beschriften(); suMenue.geoeffnet(); besten?.laden(); }
  if (!an && !ohneLock) mausFangen();
}
function kameraUmschalten() {
  einst.kamera = einst.kamera === 'ego' ? 'dritte' : 'ego';
  steuerung.egoModus = einst.kamera === 'ego'; hud.kameraAnzeigen(einst.kamera); Einst.speichern(einst);
}

// Welt um das Safehouse laden, bevor man mitspielen kann
await Promise.all([nachtLicht.fertig, luftVorladen(BASIS, daten.meta, startOrt), kachelWelt.vorladen(startOrt.x, startOrt.z, f => verlauf.teil('start', 0.5 + 0.5 * f.da / Math.max(1, f.soll)))]);
ladeZeit.marke('start'); window.__z3dOffline?.phase?.(null);
// 22.12. Alles, was die Grafikkarte braucht, schon während der Auswahl – in Häppchen (client/luft.mjs) und mit höchstens zwei Shadern gleichzeitig: Shader der Welt,
// Schatten und Nachbearbeitung, Texturen, dann jedes Netz einmal klein vorgezeichnet; dazu die Dateien und Modelle, die sonst erst nach „Weiter“ kämen. Wer gleich
// klickt, wartet am Ladebild auf den Rest – dann ohne Pausen.
szene.entschaerfen();
const gezeichnet = new WeakSet();   // schon vorgezeichnete Netze
async function vorabWaermen() {
  if (vorwaermer.nurZiel()) await szene.nachbild.baut;   // das Zwischenbild gehört zur Programmfassung
  const takt = { luft, gleichzeitig: shaderZugleich };
  await vorwaermer.stueckweise(true, { ...takt, stand: (f, g) => verlauf.teil('vshader', f / g) });
  await egoWaermer.stueckweise(true, takt); vorwaermer.an = egoWaermer.an = true;   // was ab jetzt dazukommt (Fahrzeugmodelle, Kacheln), wärmt der Vorwärmer einzeln vor
  weltGrafik.haus.glasVorbereiten?.(szene.scene, vorwaermer.nurZiel()); ladeZeit.marke('vshader');   // 19.12. volles Fensterglas im Hintergrund (client/haeuser.mjs)
  await probeVorwaermen(takt); ladeZeit.marke('vschatten');
  await texturenHochladen([szene.scene, ego.scene], f => verlauf.teil('vtexturen', f)); ladeZeit.marke('vtexturen');
  await weltVorzeichnen(f => verlauf.teil('vzeichnen', f)); ladeZeit.marke('vzeichnen');
  // Soldaten, Waffen, Fahrzeuge, Menschen: je Art ein Muster, danach derselbe Weg (client/startmuster.mjs)
  if (SPAREN || q.has('auto') && !q.has('probe')) return;
  const dateien = dateienVorab(); await musterBauen({ scene: szene.scene, held: wahl, heldHolen, waffenModelle, fahrzeuge: weltobjekte.fahrzeuge, krieg: krieg(), stand: f => verlauf.teil('vmuster', f) }); ladeZeit.marke('vmuster');
  szene.entschaerfen(); await vorwaermer.stueckweise(false, { ...takt, stand: (f, g) => verlauf.teil('vmusterbild', 0.7 * f / g) }); await probeVorwaermen(takt); await texturenHochladen([szene.scene]); await weltVorzeichnen(f => verlauf.teil('vmusterbild', 0.7 + 0.3 * f)); await dateien; ladeZeit.marke('vmusterbild');
}
const weltVorzeichnen = stand => vorzeichnen({ renderer: szene.renderer, scene: szene.scene, kamera: szene.kamera, ziel: vorwaermer.nurZiel(), luft, gesehen: gezeichnet, nurSichtbar: !!SPAREN, stand: (f, g) => stand?.(f / g) });   // Tablet: nur, was ohnehin gleich ins Bild kommt (Speicher)
const vorabGewaermt = vorabWaermen().catch(e => { console.warn('[vorab]', e); vorwaermer.an = egoWaermer.an = true; });
besten = new BestenFenster({ knoepfe: [$('start-besten'), $('menu-besten')], code: () => $('start-code').value.trim() || codeLesen(), ich: () => einst.name });   // P3: eigenes Fenster

async function starten(name) {
  ladeZeit.marke('klick'); grafikStandStarten(); $('start-knopf').disabled = true; $('start-knopf').textContent = 'Verbinde …'; window.__z3dOffline?.phase?.('nach');   // Ladeanzeige: Laden nach dem Beitritt (Töne, Animationen)
  einst.name = name; Einst.speichern(einst);
  const code = $('start-zugang').hidden ? '' : $('start-code').value.trim().slice(0, 40);
  const seite = krieg() ? heldSeite(wahl) : '';   // Krieg: Reiter/Held bestimmt die Seite (BW und Zivil = bw, N = n)
  if (krieg()) { einst.seite = seite; Einst.speichern(einst); }
  try { await netz.verbinden(name, wahl, '', code, seite, startWahl?.wahl() ?? null, zumStand, konto.konto ? sitzungLesen() : ''); if (!konto.konto) codeMerken(code); ladeZeit.marke('verbunden'); }
  catch (err) {
    if (await gebietVeraltet(err)) return;   // 24.12. Feldzug: anderes Gebiet, Seite lädt neu
    const text = String(err?.message ?? err);
    if (/Anmeldung ist abgelaufen/.test(text)) { konto.setzen(null); konto.oeffnen('anmelden', text); } else if (/gehört zu einem Konto/.test(text)) konto.oeffnen('anmelden', text);
    if (/Zugangscode/.test(text)) { $('start-zugang').hidden = false; if (/Falscher/.test(text)) codeMerken(''); $('start-code').focus(); }
    zumStand = false; $('start-stand').disabled = false;
    grafikStand?.ende(); grafikStand = null; eilen(false); startWunsch = verlauf.weiter = false; $('start').classList.remove('laden'); $('start-knopf').textContent = 'Weiter'; $('start-hinweis').textContent = text; $('start-knopf').disabled = false; window.__z3dOffline?.phase?.(null, true); return;
  }
  if (!(await heldHolen(wahl))) await heldHolen(AUSWAHL[0]);
  ladeZeit.marke('held'); await kachelWelt.vorladen(netz.vor.x, netz.vor.z);   // meist schon da (Start am Safehouse)
  ladeZeit.marke('kacheln');   // 9.12. Messpunkte zwischen Klick und erstem Bild (Gregor: „Spiel starten dauert lange, obwohl die 69 MB geladen sind“); Auswertung im Server-Log [ladezeit]
  heldenWahl.ende();
  eigene = new Figur(heldDaten(wahl), '', waffenModelle); eigene.griffH?.kennungSetzen(name); eigene.tempoF = netz.tempoF;
  netz.ereignis.staerke = () => { if (eigene) eigene.tempoF = netz.tempoF; };
  ton = new Ton(szene.kamera, einst.lautstaerke); ton.modus = einst.tonModus ?? 'lautsprecher'; ton.beiTraumaSicht = traumaOverlay(); /* 0.96.1 Knalltrauma nur mit eigener Figur am Ort */ ton.beiKnall = umwerfen; ton.gehoerschutz = () => ui?.inv.fk === HEADSET.id;   /* 0.99.147 nur das angelegte Headset schützt */ /* 0.99.92 Kampf-Headset */ ton.traumaErlaubt = () => spielt && !netz.ich.unten && !kameraFrei && !drohne?.aktiv && !suUnsichtbar && !imPanzer();
  ton.beiZack = r => beschuss.zack(r); ton.beiEinschlag = d => beschuss.einschlag(d); ton.beiDetonation = (p, vol) => { const h = ton.hoererOrt(); beschuss.detonation(Math.hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2]), vol / 1.6); };   /* 19.12. A1/A4 */ await ton.starten(szene.scene); ladeZeit.marke('ton');   // 0.95.0 Ton-Modus, Tunnelblick; nach dem Klick: AudioContext darf starten
  setTimeout(() => { for (const d of FUNK_DATEIEN) ton.festeDatei(spracheDatei(d)); }, 20000);
  setTimeout(() => { if (krieg()) for (const d of GP_DATEIEN) ton.festeDatei(spracheDatei(d)); }, 30000);   // 19.12. Geplauder vorladen (nur Gefecht)   // 0.84.3 Funksprüche vorladen (sonst wäre der erste stumm), nach den wichtigen Tönen – 0.98.2 stand seit 0.95.0 versehentlich im Kommentar (Funk stumm)
  geraeusche = new Geraeusche({ ton, einst, szene: szene.scene, daten, hoehe: (x, z, eb) => gelaende.hoeheAn(x, z, eb) });
  geraeusche.phase = id => (id === 'ich' ? eigene : fremde.get(id))?.trittPhase?.() ?? null;   // 0.99.74 Schritte im Takt der Laufanimation   // Töne nach Zuordnung des Servers (tonEinst), Dateien laden nacheinander
  netz.ereignis.tonEinst = m => geraeusche.einstellung(m); netz.ereignis.eilmeldung = m => geraeusche.eilmeldung(m); netz.ereignis.ruf = m => geraeusche.ruf(m); netz.ereignis.gp = m => geraeusche.geplauder(m); netz.ereignis.ua = m => geraeusche.uaRuf(m); netz.ereignis.lz = m => geraeusche.lauerzeichen(m); netz.ereignis.ts = m => geraeusche.tuerSchlag(m, barr.schlag(m)); netz.ereignis.hr = m => geraeusche.hilferuf(m); netz.ereignis.schrei = m => geraeusche.schrei(m); geraeusche.blase = sprechblasen; netz.ereignis.sag = m => geraeusche.sag(m); barr.beiAenderung = (t, alt, neu) => geraeusche?.barrikade(t, alt, neu);
  netz.ereignis.dg = l => drahtGassenAnwenden(szene.scene, daten.kollision.drahtLuecken(l));   // 20.12. Gassen im Stacheldraht (server/zerstoerung.mjs)
  netz.ereignis.ks = ([id, ms]) => weltobjekte.kisten.wackeln(id, ms);   // 0.65.0 Kiste wird durchsucht
  ui = new InventarUi(netz, einst); egoDingVerbinden(); ui.beiZu = () => { if (!ui.fensterOffen) mausFangen(); }; behaelter = new BehaelterKlient({ netz, scene: szene.scene, gelaende, behaelter: behaelterListe(daten.behaelterRoh, daten.innen), kisteModell, waffenModelle, kollision, innen: daten.innen }); ui.beiStand = m => behaelter.gesehen(m); ui.boden = new BodenFenster({ ui, netz, behaelter }); { const tausch = tauschBauen({ ui, netz, behaelter }), meldungAlt = netz.ereignis.meldung; netz.ereignis.meldung = t => { tausch.meldung(t); meldungAlt(t); }; }   // 0.99.150 volles Inventar: Tauschfenster (client/tauschfenster.mjs)
  behaelter.zielStrahl = () => { if (steuerung.draufsicht) return null; const k = szene.kamera, d = k.getWorldDirection(_zielD); return { o: [k.position.x, k.position.y, k.position.z], d: [d.x, d.y, d.z] }; };   // Paket 3: Fadenkreuz wählt
  behaelter.gesperrt = id => /^a\d+$/.test(id) && (fahrNetz.zivil(Number(id.slice(1))) || fahrNetz.platt(Number(id.slice(1))));   // Kofferraum eines besetzten Zivilautos (0.32.0); 9.12. Gregor: auch Wracks nicht durchsuchbar
  wk = new WaffenKlient({ netz, hud, ton, effekte, sfx, szene, gelaende, kollision, steuerung, einst, drinnen: (x, z) => !aufDach(netz.vor?.ebene) && (daten.innen?.hausAn(x, z) ?? -1) >= 0, figur: () => eigene, fremde, ego, schlagen });
  netz.ereignis.anflug = m => { if (Array.isArray(m) && m.length >= 4) anflugTon(m, netz.vor, einst.lautstaerke ?? 1); };
  { const sm = new StandMunition({ senden: a => netz.senden2(a), fangen: mausFangen }); wk.beiLeer = () => { if (netz.stand && pzaUi?.a?.phase !== 'drill') sm.zeigen(); }; }   // 14.12. Schießstand: Munition geht nie aus
  raketen = new RaketenKlient({ netz, scene: szene.scene, sfx, effekte, waffen: () => wk, feuer: () => fahrK.feuer, rauch: () => fahrK.rauch, kamera: () => szene.kamera.position, boden: (x, z) => gelaende.terrainAn(x, z) });   // 0.73.0
  schmerz = new SchmerzLaute(() => ton);   // 0.99.42 Schmerz-, Sterbe- und Verwundetenlaute (client/schmerzlaute.mjs)
  gegner = new GegnerKlient({ netz, szene, gelaende, kollision, sfx, waffenModelle, schmerz, fenster: () => kriegsschaden?.brettOrte, heldDaten: n => heldenDaten[n], heldHolen, waffen: () => wk, sparen: SPAREN, fahrK });   // 0.70.0: feindliche Soldaten
  schuetzen = new SchuetzenMarken({ boden: (x, z, eb) => gelaende.hoeheAn(x, z, eb), gefallen: nr => gegner.gefallen(nr) }); gegner.beiSchuss = (nr, x, z, eb) => schuetzen.schuss(nr, x, z, eb); gegner.seite = () => (krieg() ? einst.seite : null) ?? 'bw'; netz.ereignis.so = m => schuetzen.melden(m);   // 26.12. wo steht, wer mich trifft?
  parade = new ParadeKlient({ szene, gelaende, waffenModelle, heldDaten: n => heldenDaten[n], heldHolen, ton: () => ton, meldung: t => hud.meldung(t), sparsam: !!SPAREN }); netz.ereignis.parade = m => parade.starten(m);
  militaer = new MilitaerKlient({ netz, szene, gelaende, sfx, posten: daten.grenze?.posten ?? [], kisten: daten.grenze?.kisten ?? [], grenze: kollision.grenze, effekte, fahrK, waffenModelle, heldDaten: n => heldenDaten[n], heldHolen, waffen: () => wk });   // 0.48.0: Bundeswehrposten
  truemmer = new Truemmer({ scene: szene.scene, gelaende, innen: daten.innen, effekte, fahrK, ton: () => ton, kamera: szene.kamera }); truemmer.mulden = mulden; truemmer.feuer = () => fahrK.feuer ?? null; truemmer.kopf = () => ({ frei: !!ton?.traumaErlaubt?.() && !steuerung.imFahrzeug && (aufDach(netz.vor?.ebene) || !netz.vor?.ebene && (daten.innen?.hausAn(netz.vor?.x ?? 0, netz.vor?.z ?? 0) ?? -1) < 0), helm: !!((netz.ich.flags ?? 0) & 128) }); truemmer.hausBrand = (x, z) => kriegsschaden.treffer(null, x, z); truemmer.pool.dach = (x, z) => kriegsschaden.dachHoehe(x, z); netz.ereignis.bum = m => { if (m.leer) nachtLicht.zimmerZurueck(); truemmer.vomServer(m); }; truemmer.uebung = !!netz.stand; { const e = truemmer.einschlag.bind(truemmer); truemmer.einschlag = (p, s, saat, haus, alt, o) => { nachtLicht.druck(p[0], p[2], o?.granate ? 7 : 4 + 4 * s); nachtLicht.zimmerAus(p[0], p[1], p[2]); kriegsschaden?.bretterBei?.(p[0], p[1], p[2], o?.granate ? 1.2 : 1.6 + 0.9 * (s - 1)); return e(p, s, saat, haus, alt, o); }; }   // 13.12. Gregor: Einschlag an einem Haus – Zimmerlicht aus, Bretter weg (nachtLicht.zimmerAus, kriegsschaden.bretterBei)   // 0.69.0 Einschläge; 0.97.0 Gregor: Trümmer bleiben auf dem Dach liegen (dach)
  hinterland = new HinterlandKlient({ netz, szene, gelaende, effekte, fahrK, kriegsschaden: () => kriegsschaden, heldDaten: n => heldenDaten[n], heldHolen, waffenModelle });   // 0.97.0 Polizeisperren und Feuerwehr im Hinterland
  stuetz = new StuetzpunktKlient({ netz, szene, gelaende, effekte, fahrK, heldDaten: n => heldenDaten[n], heldHolen, waffenModelle });   // 0.96.0 Bundeswehr-Stützpunkt mit Kulissen-Haubitzen
  gestenVerbinden();
  granaten = new GranatKlient({ netz, szene, gelaende, kollision, effekte, ton: () => ton, fahrK, truemmer: () => truemmer, waffen: () => wk, frei: () => !blockiert() && !steuerung.imFahrzeug && !netz.ich.unten, ausholen: art => { const w = eigene?.geste('werfen') ? abwurfZeit() : 0; ego.dingWerfen(WURF_DINGE[art] ?? 'granate', w); return w; }, beiWurf: wurfZeigen });   // 0.55.0
  if (militaer.wachen.length) setTimeout(() => hud.meldung('Bundeswehr: Posten an den Ausfallstraßen – grüne Lichtsäulen und „BW“ auf der Karte (M)'), 9000);
  ui.wk = wk;
  versorgungUi = new VersorgungUi({ netz, ui, ton: () => ton, ort: () => szene.kamera.position, meldung: t => hud.meldung(t), held: () => wahl, frei: () => spielt && !blockiert() && !netz.ich.unten });
  chat = new ChatUi({ netz, meldung: (t, n) => { if (!befehle?.antwort(n)) hud.meldung(t); }, beiAuf: () => { befehle?.schliessen(false); steuerung.loesen(); document.exitPointerLock?.(); }, beiZu: mausFangen, ziel: kreuzZiel });
  befehle = new Befehlsleiste({ netz, rampe: () => vorposten.hat('rampe'), darf: () => spielt && !blockiert(), touch: () => touch.an, mausFangen, ziel: kreuzZiel });
  steuerung.befehlTaste = e => befehle.taste(e);
  aufgabenUi = new AufgabenUi({ netz, scene: szene.scene, gelaende, fzLage: k => fahrK.dar?.objekte.get(k)?.g ?? null, fzArt: k => fahrNetz.fz.get(k)?.art ?? null });   // 0.99.92 Säule auf dem Konvoi-Lkw
  if (daten.hafen && weltGrafik.meer) gischt = new Gischt({ wand: weltGrafik.meer.userData.wand, meer: gelaende.meer, schiff: daten.hafen.schiff ?? null, effekte, laeuft: () => !(schiffK?.phase >= 3), sparsam: SPAREN });
  if (daten.hafen?.schiff && !daten.hafen.schiff.kulisse) schiffK = new SchiffKlient({ scene: szene.scene, daten, netz, feuer: () => fahrK.feuer ?? null });   // LVL3 Kertsch: Frachter
  if (daten.hafen?.terrasse) import('./stellungsklient.mjs').then(m => { stellungK = new m.StellungsKlient({ scene: szene.scene, daten, netz, feuer: () => fahrK.feuer ?? null }); }).catch(e => console.warn('[stellung]', e));   // LVL4 Wetrowsk: Raketenstellung
  quizUi = new QuizUi({ netz, beiAuf: () => { steuerung.loesen(); touch.loesen(); document.exitPointerLock?.(); }, beiZu: () => { if (!ui.fensterOffen) mausFangen(); } });
  $('chatknopf').onclick = () => chat.umschalten(!touch.an);   // Touch: Tastatur erst beim Antippen des Eingabefelds
  if (q.get('sprache') !== 'aus') sprache = Sprache.starte({ raum: netz.raum, meineId: netz.id, ac: ton.listener.context, orte: sprachOrte, frei: (a, b) => kollision.sichtfrei(a.x, a.z, b.x, b.z, a.ebene, b.ebene),
    meldung: t => hud.meldung(t), mikro: einst.mikro, stimmen: einst.stimmen, beiStand: st => hud.sprache(st), beiVorrang: f => { ton.vorrangSetzen(f); sprecherLeiser(f); }, nurServer: q.get('sprache') === 'server' });
  tonRuhe({ ac: ton.listener.context, beiRuhe: an => { ton.stummSetzen(an); geraeusche.ruhe(an); sprache?.stumm(an); }, nachholen: () => geraeusche.nachholen() });   // Tab verdeckt / App im Hintergrund: aller Ton aus
  mikroKnopf();
  einsturz = new EinsturzBild({ scene: szene.scene, wurzel: szene.scene, gelaende, kollision, innen: daten.innen, innenH, haus: weltGrafik.haus, info: daten.hausInfo, effekte, rauch: fahrK.rauch, kamera: szene.kamera, ton: () => ton, beben: w => { truemmer.beben = Math.max(truemmer.beben, w); } });   // 25.12. einstürzende Häuser
  zerst = new ZerstoerKlient({ netz, kollision, innen: daten.innen, innenH, pflanzen, effekte, gelaende, behaelter: () => behaelter, hallen: hallenK, einsturz: () => einsturz, ton: () => ton });   // Bäume fällen, Wandlöcher (E6)
  baumStoss = zerst.baumStoss = new BaumStoss({ ton: () => ton, fahrK: () => fahrK, kollision, gelaende }); zerst.verhau = () => weltGrafik.sperren?.verhau;   // 21.12. Töne und Ruckeln an Bäumen
  zerst.beiLoch = (loch, hk) => { const h = daten.innen?.haeuser[hk]; if (h) { const y = loch.ebene ? loch.y - 0.5 : h.plan.yf; if (!loch.ebene) fahrK?.mkSpuren?.lochKranz(loch, y); fahrK?.mkSpuren?.innenKrater(innenH?.gebaut.get(hk), loch, y); } };   // 19.12. Krater an der Innenwand hinter einem frischen Durchbruch
  minikarte = new Minikarte({ daten, basis: BASIS, einst, beiZoom: n => { einst.kartenZoom = n; Einst.speichern(einst); } });
  buendel = new BuendelKlient({ netz, scene: szene.scene, gelaende, kollision });
  neustartUi = new NeustartUi({ netz, frei: () => spielt && !blockiert(), beiZu: mausFangen,
    beiAuf: () => { steuerung.loesen(); touch.loesen(); if (ui.fensterOffen) { ui.schliessen(); ui.fundSchliessen(); } document.exitPointerLock?.(); } });
  steuerung.mausFrei = () => neustartUi.gefragt || !!ehUi?.offen;   // Erste Hilfe: Klick auf den Verletzten untersucht, fängt die Maus nicht
  if (innenH) geheim = new GeheimKlient({ netz, scene: szene.scene, innen: daten.innen, innenH, behaelter: () => behaelter, kollision, beiAuf: () => { steuerung.loesen(); touch.loesen(); document.exitPointerLock?.(); }, beiZu: () => { if (!ui.fensterOffen) mausFangen(); } });   // P7
  wache = new WacheKlient({ netz, offen: fensterOffen });
  netz.ereignis.botmodus = v => botModusZeigen(!!Number(v));   // 0.92.0 Antwort des Servers
  netz.ereignis.pause = v => { const el = $('pause-zeile'); if (el) el.hidden = !Number(v); };   // 0.99.77 Server pausiert, solange kein Mensch spielt (server/raum.mjs pausePruefen)
  netz.vorabAbspielen();   // Nachrichten vom Beitritt (inv, bzAlle, bdAlle, chatVerlauf) jetzt auswerten
  if (netz.letzteWaffen) wk.bestand(netz.letzteWaffen);
  szene.scene.add(eigene.gruppe);
  ladeZeit.marke('systeme'); await vorabGewaermt; ladeZeit.marke('welt'); szene.entschaerfen(); await Promise.all([vorwaermer.rest(), egoWaermer.rest()]); vorwaermer.an = egoWaermer.an = true;   // alles Vorhandene (auch Unsichtbares) jetzt übersetzen, später nur noch Neues, parallel
  ladeZeit.marke('rest'); await grafikStand?.fertigAbwarten(); ladeZeit.marke('shader');   // 19.12. Windows/Ultra: auf alle Shader warten (mit Anzeige und Ausweg), statt im ersten Bild einzufrieren
  blick = netz.vor.blick; steuerung.yaw = blick + Math.PI;   // Kamera hinter die Figur
  ladeZeit.marke('aufbau');
  if (SPAREN || !q.has('auto') || q.has('probe')) { vorwaermer.grenzeMs = egoWaermer.grenzeMs = 30000; await texturenHochladen([szene.scene, ego.scene]); ladeZeit.marke('texturen'); await probeVorwaermen(); await weltVorzeichnen(); ladeZeit.marke('vorab'); await einschwingen(); ladeZeit.marke('einschwingen'); await rundumZeichnen(); ladeZeit.marke('rundum'); vorwaermer.grenzeMs = egoWaermer.grenzeMs = null; } ladeZeit.erstes = true; grafikStand?.ende(); grafikStand = null; verlauf.ende(); if (window.__z3dOffline) window.__z3dOffline.zu = true; if (!q.has('auto')) await loslegenAbwarten(); window.__z3dOffline?.phase?.(null);   // Tests (?auto) spielen gleich los, ?probe=1 misst es (0.99.353: dieser Hinweis stand vorher mitten in der Zeile und schaltete den Rest ab)
  $('start').hidden = true; $('start').classList.remove('laden'); $('hud').hidden = false; $('uhr').hidden = false; $('hilfe').hidden = false; $('leiste').hidden = false;
  window.__startmusik?.ausblenden();   // 0.99.135 Lademusik leiser werden lassen und stoppen
  // Zurück-Taste/-Geste (Handy, Tablet, Alt+←) verlässt die Seite nicht: schließt erst offene Fenster, sonst Menü. Schließen/Neuladen von Hand fragt nach (nicht beim Neuladen nach Updates).
  history.pushState({ z3d: 1 }, '');
  addEventListener('popstate', () => {
    history.pushState({ z3d: 1 }, '');
    if (besten?.offen) besten.schliessen(); else if (evak.offen) $('abschluss').hidden = true; else if (punkte.offen) punkte.umschalten(false); else if (quizUi?.offen) quizUi.schliessen(); else if (minikarte?.gross) minikarte.umschalten(false); else if (chat?.offen) chat.schliessen(); else if (ui?.fensterOffen) fensterZu(); else menue(true, true);
  });
  addEventListener('beforeunload', e => { if (!window.__z3dNeuladen && navigator.userActivation?.hasBeenActive !== false) { e.preventDefault(); e.returnValue = ''; } });
  steuerung.aktiv = true; spielt = true;
  if (!q.has('auto')) mausFangen();
}
// 19.12. Gregor (Windows, Ultra): über 4 Minuten nach „Verbinden“ ohne Anzeige. Jetzt Fortschritt der Shader, Ausweg auf die kleinere Stufe, Zwischenstände ins Server-Protokoll
function grafikStandStarten() {
  grafikStand?.ende();
  grafikStand = new GrafikStand(szene.renderer, { scene: szene.scene, stufe: q.get('qualitaet') ?? einst.qualitaet, melden: t => netz.senden2('grafikstand', t),
    kleiner: stufe => { einst.qualitaet = stufe; Einst.speichern(einst); const u = new URL(location.href); u.searchParams.delete('qualitaet'); window.__z3dNeuladen = true; location.replace(u.href); } }).start();
}
// 12.12. Tablet (Gregor): In den ersten zwei Minuten nach dem Start hing das Spiel sekundenlang (0–7 Bilder/s) – Figuren, Fahrzeuge, Texturen und Puffer
// kamen erst mit den ersten echten Spielbildern auf die Grafikkarte. Jetzt laufen diese Bilder noch hinter dem Ladebildschirm (Spiel läuft, Steuerung aus),
// bis zehn Bilder hintereinander unter EINSCHWING_MS bleiben und EINSCHWING_STILL_MS lang keine Datei mehr nachgeladen wurde (Figuren, Fahrzeuge kommen erst
// nach dem Beitritt) – frühestens nach EINSCHWING_MIN_S, höchstens EINSCHWING_MAX_S Sekunden. Nur im Sparmodus.
const TON_DATEI = /\.(mp3|ogg|wav|m4a|opus)(\?|$)/i, EINSCHWING_MS = 150, EINSCHWING_STILL_MS = 1500, EINSCHWING_MIN_S = 3, EINSCHWING_MAX_S = 60;
// 20.12. Gregor: „der Start dauert lange und es unterbricht dauernd, erst nach 1 min kann ich was machen“. Gemessen: im ersten Spielbild baute three noch rund 300 Shader
// (Schatten-Fassungen, Nachbearbeitung, Heldin und Waffen aus der eigenen Sicht) am Stück und lud die großen Texturen hoch – 2,4–2,8 s Standbild am PC, unter Windows (D3D11) ein
// Vielfaches. Darum jetzt auf allen Geräten: erst alle Texturen hochladen (hinter dem Ladebild, in Häppchen), dann ein paar echte Spielbilder hinter dem Ladebild zeichnen, bis
// keine neuen Shader mehr dazukommen und alle fertig übersetzt sind. Ohne Sparmodus wird nicht auf ruhige Bildzeiten und Dateien gewartet (nachgeladene Kacheln und Modelle
// wärmt der Vorwärmer einzeln vor, client/vorwaermen.mjs) – höchstens PROBE_MAX_S.
const PROBE_MIN_BILDER = 4, PROBE_STILL_MS = 800, PROBE_MAX_S = 25;
// 21.12. was das erste Probebild sonst am Stück übersetzt (Gregor, OpenGL: 14,8 s Standbild): Schatten-Fassungen und Nachbearbeitung im Hintergrund, mit Anzeige warten
async function probeVorwaermen(takt) {
  const R = szene.renderer, p = await schattenUebersetzen(R, szene.scene, szene.kamera, undefined, takt); await luft();
  durchgaengeUebersetzen(R, szene.nachbild.durchgaenge?.() ?? [], p);
  await programmeAbwarten(p);
}
async function texturenHochladen(szenen, stand = null) {
  const R = szene.renderer, gesehen = new Set(), liste = [];
  const nimm = t => { if (t?.isTexture && !t.isRenderTargetTexture && !gesehen.has(t) && (t.image || t.isDataTexture || t.isData3DTexture || t.isDataArrayTexture)) { gesehen.add(t); liste.push(t); } };
  for (const sz of szenen) sz?.traverse(o => { for (const m of Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) {
    for (const v of Object.values(m)) nimm(v);
    if (m.uniforms) for (const u of Object.values(m.uniforms)) Array.isArray(u?.value) ? u.value.forEach(nimm) : nimm(u?.value);
  } });
  let n = 0;
  for (const t of liste) {
    stand?.(++n / liste.length); if (R.properties.get(t).__webglTexture) continue;
    try { R.initTexture(t); } catch { /* dann eben beim ersten Zeichnen */ }
    await luft();
  }
}
// 21.12. Gregor: „Ladebild am Anfang … und nach XX s, wenn alles geladen hat, kann man loslegen“. Gemessen (Linux/OpenGL): nach dem Start entstehen keine neuen
// Shader mehr, die Hänger der ersten Minute (bis 2 s, ohne neue Programme) kommen vom Treiber beim ersten Zeichnen neuer Dinge. Darum dreht sich die Kamera hinter dem
// Ladebild einmal rundum (RUNDUM Richtungen) und bleibt je Richtung, bis RUNDUM_RUHIG Bilder hintereinander unter RUNDUM_MS liegen (höchstens RUNDUM_MAX_S je Richtung).
const RUNDUM = 8, RUNDUM_MS = 80, RUNDUM_RUHIG = 3, RUNDUM_MAX_S = 6;
async function rundumZeichnen() {
  const knopf = $('start-knopf'), yaw0 = steuerung.yaw, R = szene.renderer;
  for (let i = 0; i < RUNDUM; i++) {
    knopf.textContent = 'Umgebung wird gezeichnet …'; verlauf.teil('rundum', i / RUNDUM);
    steuerung.yaw = yaw0 + (i + 1) * 2 * Math.PI / RUNDUM;
    const bis = performance.now() + RUNDUM_MAX_S * 1000; let ruhig = 0, bilder = 0;
    while (performance.now() < bis && (ruhig < RUNDUM_RUHIG || bilder < 3)) {
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); bilder++;
      const progs = R.info.programs ?? [];
      ruhig = letzteBildMs < RUNDUM_MS && progs.every(p => p.isReady?.() !== false) ? ruhig + 1 : 0;
    }
  }
  steuerung.yaw = yaw0;
}
// Knopf „Loslegen“ (auch Enter/Leertaste): erst dann Steuerung, Mausfang und Vollbild – der Klick erlaubt beides (losWarten steht oben bei weltFertig)
function loslegenAbwarten() {
  const knopf = $('start-knopf');
  losWarten = true; knopf.disabled = false; knopf.classList.add('loslegen'); knopf.textContent = 'Loslegen';
  return new Promise(fertig => {
    const los = e => { e?.preventDefault?.(); removeEventListener('keydown', taste, true); knopf.removeEventListener('click', los); losWarten = false; knopf.classList.remove('loslegen'); fertig(); };
    const taste = e => { if (e.code === 'Enter' || e.code === 'Space' || e.code === 'NumpadEnter') los(e); };
    addEventListener('keydown', taste, true); knopf.addEventListener('click', los); knopf.focus?.();
  });
}
async function einschwingen() {
  const knopf = $('start-knopf'), start = performance.now(), ende = start + (SPAREN ? EINSCHWING_MAX_S : PROBE_MAX_S) * 1000, R = szene.renderer;
  let bilder = 0, progsZahl = -1, progsSeit = start;
  knopf.textContent = 'Grafik wird vorbereitet …';
  spielt = true; steuerung.aktiv = false;
  // 12.12. nur Grafikdateien zählen: Töne (Schritte, Rufe) laden erst beim ersten Abspielen und hielten die Wartezeit offen (Tablet 21,5 s, davon die meisten Dateien Töne)
  let gut = 0, gesehen = 0, stillSeit = start;
  while (performance.now() < ende) {
    await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));   // nach dem Bild dieses Takts
    const jetzt = performance.now(), alle = performance.getEntriesByType('resource');
    for (; gesehen < alle.length; gesehen++) if (!TON_DATEI.test(alle[gesehen].name)) stillSeit = jetzt;
    gut = letzteBildMs < EINSCHWING_MS ? gut + 1 : 0; bilder++;
    const progs = R.info.programs ?? []; if (progs.length !== progsZahl) { progsZahl = progs.length; progsSeit = jetzt; }
    if (!SPAREN && bilder >= PROBE_MIN_BILDER && jetzt - progsSeit > PROBE_STILL_MS && progs.every(p => p.isReady?.() !== false)) break;
    if (SPAREN && gut >= 10 && jetzt - stillSeit > EINSCHWING_STILL_MS && jetzt - start > EINSCHWING_MIN_S * 1000) break;
  }
}
// Orte für die Sprach-Lautstärke: eigener (mit Rechts-Vektor der Kamera für links/rechts) und die der sichtbaren Mitspieler
function sprachOrte() {
  const v = netz.vor, andere = new Map();
  for (const f of netz.fremde()) andere.set(f.id, sprachOrt(f.x, f.z, f.ebene, daten.innen));
  return { ich: { ...sprachOrt(v.x, v.z, v.ebene, daten.innen), rx: Math.cos(steuerung.yaw), rz: -Math.sin(steuerung.yaw) }, andere };
}
// Mikrofonknopf: bei „Taste halten“ spricht man, solange er gedrückt ist; sonst schaltet er das Mikrofon an/aus (wie im 2D-Spiel)
function mikroKnopf() {
  const k = $('sprachknopf'); if (!sprache) { k.hidden = true; return; }
  let pid = null;
  k.addEventListener('pointerdown', e => {
    e.preventDefault();
    if (einst.mikro === 'taste') { pid = e.pointerId; try { k.setPointerCapture(pid); } catch { /* egal */ } sprache.taste(true); return; }
    einst.mikro = einst.mikro === 'aus' ? 'offen' : 'aus'; Einst.speichern(einst); hud.mikroAnzeigen(einst.mikro); sprache.mikroArt(einst.mikro);
    hud.meldung(einst.mikro === 'aus' ? 'Mikrofon aus' : 'Mikrofon an');
  });
  const los = e => { if (e.pointerId === pid) { pid = null; sprache.taste(false); } };
  k.addEventListener('pointerup', los); k.addEventListener('pointercancel', los); k.addEventListener('contextmenu', e => e.preventDefault());
}

const uhr = new THREE.Clock();
// 0.99.22 Gregor: „wenn ich renne, bleiben die anderen stehen und springen“ – Messung (0.99.21): Zeitgeber und WebSocket-Nachrichten warteten bis zu 10 s,
// während die Bilder flüssig liefen (längstes Bild 60 ms, Server-Schleife ≤ 70 ms, im Heimnetz genauso). Chrome zieht bei voller Grafiklast das nächste Bild den
// gewöhnlichen Aufgaben vor. Darum wird das nächste Bild erst aus einer gewöhnlichen Aufgabe (MessageChannel) angefordert: Bis dahin wartende Nachrichten laufen vorher.
const bildKanal = new MessageChannel(); bildKanal.port1.onmessage = () => requestAnimationFrame(bild);
const naechstesBild = () => bildKanal.port2.postMessage(0);
// 0.99.35 Gregor 7.12.: Bildrate begrenzen (Menü, einst.bildrate: 0 = aus, 30/45/60). Ein Bild fällt aus, solange seit dem letzten gezeichneten weniger als
// ein Takt vergangen ist (1 ms Spiel, damit 60 bei 60 Hz nicht jedes zweite Bild verliert); der Takt läuft fest weiter, damit die Rate nicht nach unten driftet.
let bildTakt = 0;
// 0.99.162 Tablet-Fehlersuche: Zeit je Abschnitt der Bildschleife (ms); bei langen Bildern in der Hängerzeile als [name:ms …]
// 0.99.164 Tablet-Fehlersuche: reine Grafikzeit je Bild (EXT_disjoint_timer_query_webgl2, falls das Gerät es kann) und Wartezeit bis der Grafikchip fertig ist
// (fenceSync, auf ganze Bilder gerundet); in der [leistung]-Zeile als „gpuz Mittel/Spitze ms×Anzahl fertig …“
// 12.12. Gregor: Die ausführliche Messung der Tablet-Fehlersuche (11./12.12.) bleibt im Code, läuft aber nur mit Schalter.
// Für Claude, nicht in der Verwaltung (Gregor 12.12.): an mit der Datei /data/messung im Add-on (server/index.mjs messungAn) oder ?messen=1: GPU-Zeiten, lange Bilder, Stichproben-Profil, Abschnittsuhren, neue Shader. Die Grundzeile [leistung] bleibt immer.
const MESSEN = q.get('messen') === '1' || !!(await infoLaden()).messung;
const gpuMess = (() => {
  const gl = szene.renderer.getContext(), gl2 = typeof gl.fenceSync === 'function', ext = gl2 ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null, offen = [], zaun = [];
  const leer = () => ({ n: 0, summe: 0, max: 0, zn: 0, zsumme: 0, zmax: 0, verw: 0 }); let st = leer(), aktiv = null;
  return {
    start() { if (MESSEN && ext && !aktiv && offen.length < 4) { aktiv = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, aktiv); } },
    ende() {
      if (!MESSEN) return;
      if (aktiv) { gl.endQuery(ext.TIME_ELAPSED_EXT); offen.push(aktiv); aktiv = null; }
      while (offen.length && gl.getQueryParameter(offen[0], gl.QUERY_RESULT_AVAILABLE)) { const q = offen.shift(); if (gl.getParameter(ext.GPU_DISJOINT_EXT)) st.verw++; else { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; st.n++; st.summe += ms; st.max = Math.max(st.max, ms); } gl.deleteQuery(q); }
      if (!gl2) return;
      const j = performance.now();
      while (zaun.length && gl.getSyncParameter(zaun[0].s, gl.SYNC_STATUS) === gl.SIGNALED) { const z = zaun.shift(), ms = j - z.t; st.zn++; st.zsumme += ms; st.zmax = Math.max(st.zmax, ms); gl.deleteSync(z.s); }
      if (zaun.length < 3) { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) zaun.push({ s, t: j }); }
    },
    text() { const s = st; st = leer(); return `${s.n ? Math.round(s.summe / s.n) + '/' + Math.round(s.max) + 'ms×' + s.n : ext ? '-' : 'ohne'}${s.verw ? ' verw' + s.verw : ''} fertig ${s.zn ? Math.round(s.zsumme / s.zn) + '/' + Math.round(s.zmax) + 'ms×' + s.zn : '-'}`; },
  };
})();
// 12.12. nur mit MESSEN: Hänger mit neuem Shaderprogramm – welche Objekte benutzen es? „{Typ:Materialname@Eltern/Objekt …}“
const programmeBekannt = new Set();
function neueProgramme(r) {
  const neu = new Map(); for (const pr of r.info.programs ?? []) if (!programmeBekannt.has(pr.id)) { programmeBekannt.add(pr.id); neu.set(pr, null); }
  if (!neu.size) return '';
  const pfad = o => { const n = []; for (let q = o; q && q.parent && n.length < 3; q = q.parent) n.unshift(q.name || q.type); return n.join('/'); };
  const suche = wurzel => wurzel?.traverse(o => { if (!o.material) return; for (const mt of [].concat(o.material)) { const cp = r.properties.get(mt)?.currentProgram; if (cp && neu.has(cp) && !neu.get(cp)) neu.set(cp, `${cp.type.replace('Material', '')}:${mt.name || '-'}@${pfad(o)}${o.isInstancedMesh ? ' I' : ''}${o.isSkinnedMesh ? ' S' : ''}${o.visible ? '' : ' unsichtbar'}`); } });
  suche(szene.scene); suche(ego?.szene ?? ego?.scene);
  return ' {' + [...neu].map(([pr, t]) => t ?? pr.type + ':?').join(' ; ').slice(0, 300) + '}';
}
let ebeneVorher = 0;
let abT = 0; const abZeit = {}; const T = n => { const j = performance.now(); abZeit[n] = (abZeit[n] ?? 0) + j - abT; abT = j; };
// 23.12. Ein Fehler in einem Bild hielt bisher das ganze Spiel an, weil das nächste Bild erst am Ende angefordert wurde. Jetzt fällt nur dieses eine Bild aus.
let bildFehlerT = -1e9;
function bild() {
  try { bildInhalt(); } catch (e) {
    const jetzt = performance.now();
    if (jetzt - bildFehlerT > 60_000) { bildFehlerT = jetzt; console.error('[Bild]', e); } else window.__z3dFehler?.('bild', e);
    try { szene.renderer.setRenderTarget(null); } catch { /* Grafikkontext verloren */ }
  }
  naechstesBild();
}
function bildInhalt() {
  if (ladeZeit.erstes) { ladeZeit.erstes = false; ladeZeit.marke('bild1'); requestAnimationFrame(() => requestAnimationFrame(() => { ladeZeit.marke('bild3'); ladeZeit.fertig = true; })); }
  const grenze = einst.bildrate > 0 ? einst.bildrate : 0;
  if (grenze) { const jetzt = performance.now(), takt = 1000 / grenze; if (jetzt - bildTakt < takt - 1) return; bildTakt = jetzt - bildTakt > 2 * takt ? jetzt : bildTakt + takt; }
  const bildStart = performance.now(); abT = bildStart;
  const roh = uhr.getDelta(), dt = Math.min(roh, 0.1); letzteBildMs = roh * 1000;   // dt begrenzt (gleich dem Server-Eingabestück), FPS-Anzeige misst echte Zeit
  leistungsMesser.max = Math.max(leistungsMesser.max, roh * 1000); if (roh > 0.3) leistungsMesser.lang++;
  { // 0.51.0: Ursache jedes Hängers (> 0,25 s): was im langen Bild neu dazukam – Shaderprogramme, Texturen, Geometrien (Fehlersuche Tablet)
    const r = szene.renderer, m = leistungsMesser, p = r.info.programs?.length ?? 0, t = r.info.memory.textures, g = r.info.memory.geometries;
    if (roh > 0.25 && m.spitzen.length < 8 && m.vorher) m.spitzen.push(`${Math.round(roh * 1000)}ms p${p - m.vorher[0]} t${t - m.vorher[1]} g${g - m.vorher[2]}${MESSEN ? ` a${Math.round(m.arbeit)} z${Math.round(m.zeichnen)}${m.abText}${p > m.vorher[0] ? neueProgramme(r) : ''}` : ''}`);   // 12.12. nur mit MESSEN: wer die neuen Programme braucht   // 0.99.159 a/z: Arbeit/Zeichnen des vorigen Bilds in ms (der Rest der Lücke lag außerhalb der Bildschleife)
    m.vorher = [p, t, g];
  }
  szene.renderer.info.reset();   // Hänger (0.44.1); Zählung über beide Durchgänge
  if (spielt) {
    wache.aktualisieren(); beschussSchritt(dt); parade?.aktualisieren(dt, szene.kamera);
    const menueOffen = blockiert();
    tipps.schritt(dt, { frei: !menueOffen, unten: netz.ich.unten, aufgaben: aufgabenUi?.liste });   // 0.99.81
    if (menueOffen && befehle.offen) befehle.schliessen(false);   // ein Fenster geht vor
    if ((ui.fensterOffen || quizUi.offen) && document.pointerLockElement) document.exitPointerLock?.();   // Fenster offen (z. B. Fund nach dem Durchsuchen): Maus freigeben
    const e = menueOffen || drohne.aktiv || transport.drin ? { dx: 0, dz: 0, s: steuerung.liegt ? 2 : steuerung.duckt ? 4 : 0 } : steuerung.eingabe();   // im Menü bleibt man liegen
    if (eigene) eigene.lageEile = steuerung.liegAuf ? LAGE_EILE : 1;
    // Blickrichtung der Figur: Ego = Kamerarichtung, Third-Person = Laufrichtung (weich gedreht)
    const zielend = !!wk && (wk.zielt || wk.schussT > 0 || (!!wk.art && steuerung.feuer));   // beim Zielen/Schießen blickt die Figur zum Fadenkreuz
    if (netz.gefuehrt) blick = netz.vor.blick;   // Wache: die Figur dreht der Bot, die Kamera bleibt, wie der Spieler sie gelassen hat
    else if (steuerung.egoModus || zielend) blick = steuerung.yaw + Math.PI;
    else if ((e.dx || e.dz) && schlagT <= 0) { let d = Math.atan2(e.dx, e.dz) - blick; d = Math.atan2(Math.sin(d), Math.cos(d)); blick += d * Math.min(1, dt * 12); }
    // im Fahrzeug (0.16.0): die Eingabe fährt (Vorhersage in client/fahrnetz.mjs), der eigene Ort ist der des Fahrzeugs
    const fz = fahrK.drin ? fahrK.fahren(dt, roh, menueOffen) : null;
    if (wk?.fernglas && (fz || netz.ich.unten || wk.zielt)) { wk.fernglas = false; netz.senden2('fernglas', false); $('t-fernglas')?.classList.remove('an'); }   // 12.12. Einsteigen, Treffer oder Zielen: Fernglas weg
    if (fz || netz.ich.unten) { steuerung.liegt = false; steuerung.duckModus = false; }   // 0.75.0 im Fahrzeug bzw. am Boden: nicht mehr hingelegt
    if (fz) { netz.vor.x = fz.x; netz.vor.z = fz.z; netz.vor.ebene = 0; netz.vor.anim = 'stehen'; } else { netz.schritt(dt, e, blick); if (!menueOffen) autoZugangSchritt(dt, e); }
    const v = netz.vor, yBoden = gelaende.hoeheAn(v.x, v.z, v.ebene) + kollision.moebelHub(v.x, v.z, v.ebene) + (v.ebene ? 0 : kollision.stammHub(v.x, v.z));
    const leer = !!steuerung.tasten?.Space && !menueOffen, zuFuss = !fz && !netz.gefuehrt && !netz.ich.unten && !v.hingelegt && !drohne.aktiv && !transport.drin;
    const dachWechsel = aufDach(v.ebene) !== aufDach(ebeneVorher); ebeneVorher = v.ebene;   // 24.12. Gregor: „beim Landen auf dem Safehouse sehe ich kurz das Innere“ – die Figur stieg mit Klettertempo vom Kirchenboden aufs Dach
    const y = sprung.schritt(Math.min(roh, 0.1), yBoden, zuFuss && !dachWechsel, leer && !leerVorher, s => {   // harte Landung: Dreck um die Füße, Schlammgeräusch (lauter bei tieferem Fall)
      effekte.erde.ausstossen(v.x, yBoden + 0.05, v.z, 16, { streu: 1.3, auf: 1.4, leben: 0.7 }); effekte.klumpen.ausstossen(v.x, yBoden + 0.05, v.z, 8, { streu: 1.0, auf: 1.8, leben: 0.8 });
      ton?.spiele('schrittSchlamm', null, Math.min(1, 0.5 + s * 0.08), 0.85, { eigen: true }); setTimeout(() => ton?.spiele('schrittSchlamm', null, 0.6, 0.95, { eigen: true }), 90);
    }, v.x, v.z); leerVorher = leer;   // + Möbel-, Zaun- und Stammhöhe beim Drübersteigen (0.90.0 Stämme)
    klingT -= roh; schlagT -= roh;   // echte Zeit (nicht das auf 0,1 s begrenzte dt): Abklingzeit und Schlag-Clip laufen auch bei niedriger Bildrate richtig
    const waffeArt = wk?.art ?? wk?.nk ?? 'faust', richtung = e.dx || e.dz ? richtung8(e.dx, e.dz, blick) : 'vor';
    eigene.setzeAnim(EIGENE_ANIM.has(netz.ich.anim) ? netz.ich.anim : schlagT > 0 ? 'schlagen' : v.anim, { waffe: waffeArt, zielt: netz.gefuehrt ? !!(netz.ich.flags & 1) : !!wk?.zielt, richtung }); eigene.tempoSetzen((netz.tempoF ?? 1) * (e.s === 3 && v.anim === 'gehen' ? TEMPO_SCHLEICHEN / TEMPO_GEHEN : e.s === 4 && v.anim === 'gehen' ? TEMPO_DUCKEN / TEMPO_GEHEN : 1)); eigene.kniet = !!v.geduckt; eigene.setzePose(v.x, y, v.z, blick);   /* 0.99.80 schleichen: Beine im halben Takt */ eigene.nurSchatten(steuerung.egoModus && !kameraFrei); eigene.sichtbar(!fz && !versteck.drin && !evak.drin && !transport.drin); trachtSetzen(eigene, wahl, netz.ich.flags ?? 0, heldDaten(wahl)?.szene); aermelSetzen(eigene, netz.ich.abz ?? 0); maskeSetzen(eigene, (netz.ich.flags ?? 0) & 1024); fernglasSetzen(eigene, !!wk?.fernglas && !fz && !netz.ich.unten); eigene.aktualisieren(dt); eigene.dw = naeher(eigene.dw ?? 0, v.geduckt && v.anim === 'gehen' ? 1 : 0, dt, DUCK.zeit); if (eigene.dw > 0) duckGehen(eigene, eigene.dw, y, blick);
    eigene.haltungAnwenden(dt, netz.gefuehrt ? new THREE.Vector3(v.x + Math.sin(blick) * 30, y + 1.5, v.z + Math.cos(blick) * 30) : figurZiel(v, y), netz.gefuehrt ? !!(netz.ich.flags & 1) : zielend);   // Waffe in Zielrichtung, Hände an die Griffpunkte (in Ego nur noch für den Schatten)
    T('eigene'); fremdeAktualisieren(dt); T('fremde'); militaer?.aktualisieren(dt); T('militaer'); hinterland?.aktualisieren(dt); T('hinterland'); stuetz?.aktualisieren(dt); sprechblasen.aktualisieren(dt); T('stuetz');
    wk?.aktualisieren(roh, { x: v.x, y, z: v.z }, blockiert() || !!fz || versteck.drin || evak.drin || drohne.aktiv || transport.drin || botModusAn);   // 0.92.0 im Bot-Modus schießt der Bot   // im Fahrzeug (und an der Drohne) ruhen die Handwaffen
    { // 12.12. Gregor: Entfernung vom Schützen bis zum Ziel unter dem Fadenkreuz (Scharfschützengewehr im Zielfernrohr, Richtschütze im Panzer), Wind im Zielfernrohr (client/entfernung.mjs)
      const zf = !!wk?.fernrohr && ZF_GEWEHRE.includes(wk.art) && !menueOffen, pz = !!fz && !!fahrK.fahr?.eigen?.schuetze && !menueOffen;
      const von = zf ? [v.x, y + (v.anim === 'liegen' || v.anim === 'kriechen' ? 0.4 : 1.5), v.z] : pz ? [fz.x, gelaende.terrainAn(fz.x, fz.z) + 2.2, fz.z] : null;
      entfernungsMesser.schritt(roh, von ? { art: zf ? 'scharf' : 'panzer', wind: zf ? windRelativ([wind.grund.x, wind.grund.z], steuerung.yaw) : null } : null, () => {
        const k = szene.kamera; return entfernungMessen({ o: k.getWorldPosition(new THREE.Vector3()).toArray(), d: k.getWorldDirection(new THREE.Vector3()).toArray(), von, kollision, gelaende, ziele: wk?.zombieZiele().filter(z => z.anim !== 4) ?? [], ebene: zf ? v.ebene ?? 0 : 0, ab: pz ? Math.hypot(k.position.x - fz.x, k.position.z - fz.z) + (FAHRZEUGE[fahrK.fahr.eigenes()?.art]?.l ?? 7) * 0.6 : 0 });
      });
    }
    aufklaerung.aktualisieren(Math.min(roh, 0.1)); leuchtKugeln.aktualisieren(Math.min(roh, 0.1));
    nachschub.aktualisieren(); drohne.aktualisieren(roh, v, menueOffen); if (drohne.aktiv) hud.fadenkreuz(false); heli.aktualisieren(Math.min(roh, 0.1), v); a400.aktualisieren(Math.min(roh, 0.1), v); vorposten.aktualisieren(dt, szene.kamera); lkwK.aktualisieren(Math.min(roh, 0.1), v); szene.drohneNebel(drohne.aktiv);
    T('waffe'); granaten?.aktualisieren(dt); truemmer?.aktualisieren(dt); T('truemmer'); { const bf = KLEINES_WEG ? bildFaktor(szene.kamera, szene.renderer.domElement.height) : 0, sw = sichtweite(szene.scene); kriegsschaden.aktualisieren(dt, v, szene.kamera.position, sw, bf); weltGrafik.schrott?.sicht?.aktualisieren(szene.kamera.position.x, szene.kamera.position.z, sw, bf); strassenMoebel.aktualisieren(szene.kamera.position, sw, bf); } T('kriegsschaden'); hallenK.aktualisieren(dt, v); scheiben.aktualisieren(); weltGrafik.haus.fensterSicht?.(szene.kamera.position.x, szene.kamera.position.z); kletterF.melden(v, dt); glasBoden.aktualisieren(); fahrK.aktualisieren(dt, roh, v); nachtLicht.ueberfahren(fahrK.liste);   /* 0.99.28 Panzer knicken Laternen um */ if (fz) hud.fadenkreuz(!!fahrNetz.eigen?.schuetze && !menueOffen, 7);
    T('hallen_strasse'); innenH?.aktualisieren(Math.min(roh, 1), transport.drin ? HELI_AUSSEN : aufDach(v.ebene) ? { x: v.x, z: v.z, ebene: 0, dach: true } : v, steuerung.egoModus && !kameraFrei && !transport.drin ? szene.kamera.position.y : null);   // 13.12. im NH90 ist man draußen (sonst fehlte das Kirchendach)
    geheim?.aktualisieren(roh, v); barr.aktualisieren(roh);   // v.ebene: Geschoss   // echte Zeit: Türschwung und Abdunkeln laufen auch bei niedriger Bildrate richtig
    T('innen'); if (!kameraFrei) { if (fz) kameraFahrzeug(szene.kamera, gelaende, steuerung, { x: fz.x, y: gelaende.tg?.nah(fz.x, fz.z) ? gelaende.hoeheAn(fz.x, fz.z, fz.eb ?? 0) : fahrK.kameraBoden(fz, Math.min(roh, 0.1)), z: fz.z, w: fz.w, eb: fz.eb ?? 0, turm: !!TURM[fz.art], steil: (TURM[fz.art]?.rohrMax ?? 0) > 1 }, fahrK.dar.masse(fz.art), kollision); else kameraSetzen(szene.kamera, gelaende, steuerung, v.x, y - sprung.dip, v.z, kollision, netz.ich.unten || !!v.hingelegt, (innenH?.drin ?? -1) >= 0 || !!uhHaus?.drin(v.x, v.z), v.ebene, Math.min(roh, 1)); if (!fz) kameraRuck(); }
    if (drohne.aktiv) { drohne.kamera(szene.kamera); eigene.nurSchatten(false); }
    if (!kameraFrei && transport.kamera(szene.kamera)) hud.fadenkreuz(false);   // 13.12. im NH90: Sitz an der offenen Tür
    drohne.markenZeigen(szene.kamera); drohne.warner?.zeigen(szene.kamera, einst.seite !== 'n'); schuetzen?.aktualisieren(dt, szene.kamera, spielt);   // 0.88.0 markierte Feinde   // kameraFrei: nur Prüfwerkzeug (Ansicht von oben)
    karteZeichnen(roh, v); ortAnzeige.aktualisieren(roh, drohne?.aktiv ? drohne.d : v);   // 13.12. Straßenname unter der Drohne
    T('kamera_karte'); zombiesZeichnen(dt); T('zombies'); { const ml = netz.menschen(), tote = kriegsschaden.toteNah(v.x, v.z); const bew = bewohner?.zeigen(dt, v, innenH.drin, innenH.eb) ?? []; menschenD.aktualisieren(dt, tote.length || bew.length ? ml.concat(tote, bew) : ml, szene.kamera, zd.detail, szene.dunkel); } geraeusche?.aktualisieren(roh, v, zombieListe, netz.fremde()); effekte.aktualisieren(dt); Huelsen.welt.aktualisieren(dt); wirkungen.aktualisieren(dt, zombieListe, v, tagNacht.stunde(), (x, z) => gelaende.hoeheAn(x, z)); wuerfe.aktualisieren(dt); blut.leichen(zdListe); blut.aktualisieren(dt); weltobjekte.kisten.takt(dt, behaelter?.zustand); sfx.aktualisieren(roh); lebenUndHelfen(roh, v); behaelterAnzeigen(v, y); lampenAktualisieren(v, y); pflanzen.aktualisieren(lodOrt().x, lodOrt().z, roh);
    T('menschen_geraeusche'); aufgabenUi.aktualisieren(roh, v, steuerung.yaw); weltGrafik.hafen?.aktualisieren(szene.kamera.position.x, szene.kamera.position.z, roh); gischt?.aktualisieren(Math.min(roh, 0.1), szene.kamera.position.x, szene.kamera.position.z, performance.now() / 1000); krimBild?.aktualisieren(szene.kamera.position.x, szene.kamera.position.z, performance.now() / 1000); einsturz?.aktualisieren(dt, szene.kamera.position.x, szene.kamera.position.z); weltGrafik.hochdaecher?.aktualisieren(v.x, v.z, v.ebene ?? 0); schiffK?.aktualisieren(roh); stellungK?.aktualisieren(roh); quizUi.aktualisieren(); ehStation?.aktualisieren(roh); ehUi?.aktualisieren(roh); slStation?.aktualisieren(roh); abcUi?.aktualisieren(roh, szene.kamera); pzaUi?.aktualisieren(roh); gkUi?.aktualisieren(roh); dummyAnz?.aktualisieren(roh); spPlatz?.aktualisieren(roh); uhHaus?.aktualisieren(szene.kamera, netz.vor); dpPlatz?.markieren(stUi?.a?.id === 'drohne_parcours' && stUi.a.phase === 'uebung' ? stUi.a.tor : null); if (slStation?.platz) { const bp = brandlPlatz(szene.kamera); slLehrer?.aktualisieren(roh, szene.kamera, bp, bp === slStation.platz ? slUi?.a : null, !!slStimme?.spricht); const pa = slUi?.a?.id === 'pruefung' && slUi.a.posten && slUi.a.phase !== 'ende' ? slUi.a : null; if (pa) slPosten?.aktualisieren(roh, szene.kamera, slStation.platz, pa, false); else slPosten?.fig?.sichtbar?.(false); } ehJan?.aktualisieren(roh, szene.kamera, ehStation?.platz, ehUi?.a && !ehUi.a.ende ? ehUi.a : null, ehStimme?.spricht); if (geraeusche) geraeusche.stille = !!ehUi?.offen;
    T('aufgaben_eh'); const ks = netz.raum?.state; evak.aktualisieren(roh, { v, yaw: steuerung.yaw, funkgeraet: !!ui.inv.p.some(p => FUNK_DINGE.includes(p[0])), kiste: ks && { x: vonCm(ks.kisteX), z: vonCm(ks.kisteZ) }, frei: !blockiert() && !netz.ich.unten });
    T('evak'); { const h = Math.max(weltGrafik.tiefgarage?.aktualisieren(szene.kamera.position) ?? 0, weltGrafik.unterfuehrung?.aktualisieren(szene.kamera.position) ?? 0); ton?.hallSetzen?.(h); }   // 13.12. Hall in der Tiefgarage
    zaunD?.aktualisieren(lodOrt().x, lodOrt().z); werbung.zaeunePruefen(); gartenD.aktualisieren(lodOrt().x, lodOrt().z); raender?.aktualisieren(performance.now() / 1000, szene.dunkel); tagNacht.aktualisieren(); nachtsicht.aktualisieren(szene.dunkel, roh); szene.sonneFolgt(v.x, y, v.z); nachtLicht.aktualisieren(szene.dunkel, undefined, szene.nachtStaerke);
    if (!nvWarm && !SPAREN && szene.dunkel > 0.3 && krieg()) nachtsicht.vorbereiten(false);   // schwache Geräte: erst beim Druck auf N
    T('zaun_tag_licht'); const hell = unbeleuchtetHell(szene.dunkel, szene.nachtStaerke); blut.helligkeit(hell); effekte.helligkeit(hell);
    // Ego-Ansicht: Viewmodel (Waffe + Arme) – nicht im Fahrzeug, nicht am Boden, nicht beim Durchsuchen/Aufheben
    T('blut'); ego.setzen(waffeArt, eigene.variante ?? 0);
    { const wa = wk?.platz ?? null, geladen = wk?.rohrVoll ?? true; if (ego.obj?.userData.gurt) { const g = wa?.[1]; ego.obj.userData.gurtRest = g; if (eigene?.waffenObjekt) eigene.waffenObjekt.userData.gurtRest = g; } if (ego.kopfAn !== geladen) ego.kopfSetzen(geladen); if (eigene && eigene.kopfAn !== geladen) eigene.kopfSetzen(geladen); }   // 0.99.147 Gefechtskopf nur bei geladenem Rohr
    ego.aktualisieren(roh, { zf: wk?.art === 'gl40' || wk?.art === 'gp30' ? wk.zf : 1, sichtbar: steuerung.egoModus && !wk?.fernrohr && !drohne.aktiv && !transport.drin && !fz && !versteck.drin && !evak.drin && !kameraFrei && !EIGENE_ANIM.has(netz.ich.anim), zielF: wk?.zielF ?? 0, wandAbstand: egoWandAbstand(v.ebene ?? 0), laden: wk?.nachladend ? 1 - wk.nachladeT / (wk.nachladeGes || 1) : null, anim: v.anim, hell: { hemi: szene.hemi.intensity, sonne: szene.sonne.intensity, richtung: szene.sonnenRichtung, farben: szene, dunkel: szene.dunkel, nachtStaerke: szene.nachtStaerke, lampe: !!(netz.ich.flags & 4), schein: nachtLicht.scheinAn(v.x, y + 1.3, v.z) }, kamera: szene.kamera }); if (wk) wk.egoSichtbar = ego.sichtbar;   // 20.12. ohne Fadenkreuzstriche nur, wenn das Ego-Visier zu sehen ist
    T('ego'); hud.aktualisieren(roh, { ping: netz.ping, spieler: netz.anzahl, zombies: netz.zombieZahl, rennen: steuerung.dauerlauf ? 'an (Dauer)' : steuerung.rennen ? (touch.an ? 'an' : 'an (Shift)') : 'aus', kamera: KAMERAS[einst.kamera], touch: touch.an, grafik: szene.stufenText() });
  }
  T('hud'); const ort = kameraFrei || drohne?.aktiv ? szene.kamera.position : spielt ? netz.vor : startOrt;
  kachelWelt.aktualisieren(Math.min(roh, 0.5), ort.x, ort.z); nachtLicht.ort(ort.x, ort.z);
  // 0.99.153 Paket K: eigene Sichtweite (Nebel-fern in m: Grafikstufe × Nacht × Wetter, client/szene.mjs nebelSetzen) an den Server – auf diesen Spieler schießt niemand weiter, als sein Gerät zeichnet.
  // Nur bei Änderung um mehr als 4 %, sonst alle 30 s (neue Verbindung); server/raum.mjs 'sichtw'
  T('kachel'); if ((sichtMeldT -= roh) <= 0 && szene.nebelFern > 0) { const neu = Math.round(szene.nebelFern); if (Math.abs(neu - sichtGemeldet) > 0.04 * sichtGemeldet || sichtMeldT < -30) { sichtGemeldet = neu; netz.senden2('sichtw', neu); sichtMeldT = 1; } }
  if ((autoStufenT -= roh) <= 0) { autoStufenT = 0.4; weltobjekte.autoStufen?.(ort.x, ort.z, szene.stufe); }   // geparkte Autos: Fernstufe/ausblenden nach Abstand (0.45.0)
  if (kulisse) { kulisse.setzeRadius(szene.stufe.sicht * Math.max(0.5, szene.nebelF) + 20); kulisse.aktualisieren(kachelWelt.punkte(ort.x, ort.z)); kulisse.vorBild(szene.kamera, szene.scene.fog.color, szene); krimFern?.aktualisieren(szene.kamera, szene.scene.fog, szene); }
  wiese?.aktualisieren(szene.kamera); if (felderBild || hochgrasBild) { const walzer = (fahrK?.liste ?? []).filter(f => Math.abs(f.x - ort.x) + Math.abs(f.z - ort.z) < 120).map(f => ({ x: f.x, z: f.z, r: (FAHRZEUGE[f.art]?.b ?? 2) / 2 })), ich = spielt && netz.vor && !steuerung.imFahrzeug && !(netz.vor.ebene > 0) ? netz.vor : null; felderBild?.aktualisieren(szene.kamera, roh, walzer, ich); hochgrasBild?.aktualisieren(szene.kamera, roh, walzer, ich); }
  T('kulisse'); szene.vorBild(roh, spielt && !document.hidden);   // Schattentakt, Qualitätsregler (E8)
  const ruhig = truemmer?.wackeln(szene.kamera);
  const nv = nachtsicht.vor(szene.renderer);   // 0.87.0 Nachtsicht: erst in ein Bild zeichnen, dann durch die Röhre
  T('vorbild'); gpuMess.start(); szene.feuerSicht = !!fahrK.feuer?.sichtbar?.(szene.kamera); szene.weichSicht = (fahrK.rauch?.weich?.zahl ?? 0) > 0; if (spielt) { const t0 = performance.now(); nachtLicht.vorWelt(); szene.zeichnen(roh, nv); nachtLicht.nachWelt(); zeichenMs = performance.now() - t0; } ruhig?.();
  T('zeichnen'); if (spielt && nv && ego.sichtbar && ego._vis && (wk?.zielF ?? 0) > 0.25) nachtsicht.weltMessen(szene.renderer);   // 26.12. Blick durchs Visier
  if (spielt) ego.rendern(szene.renderer, szene, nv);   // zweiter Durchgang: Tiefe löschen, Viewmodel darüber
  if (nv) nachtsicht.nach(szene.renderer);
  gpuMess.ende(); T('rest'); perf.bild += (roh * 1000 - perf.bild) * 0.1;
  leistungsMesser.arbeit = performance.now() - bildStart; leistungsMesser.zeichnen = zeichenMs;
  leistungsMesser.abText = MESSEN && leistungsMesser.arbeit > 200 ? ' [' + Object.entries(abZeit).filter(e => e[1] >= 15).sort((a, b) => b[1] - a[1]).map(([n, z]) => `${n}:${Math.round(z)}`).join(' ') + ']' : ''; for (const k in abZeit) delete abZeit[k];
}

// Zombies zeichnen (höchstens MAX_ZOMBIES_GEZEICHNET, Animations-LOD); probe = künstliche Zombies für die Bildzeit-Messung
function zombiesZeichnen(dt) {
  const t0 = performance.now(), cam = szene.kamera, liste = probe ? (probe.liste ?? probeListe(probe.n)) : netz.zombies();
  zdListe = liste; (bossK ??= new BossKlient({ spiele: (...a) => ton?.spiele(...a) })).schritt(dt, liste, cam.position);
  raketen?.aktualisieren(dt); gegner?.aktualisieren(dt, liste); zombieListe = liste.some(istGegner) ? liste.filter(z => !istGegner(z)) : liste;   // 0.70.0: Soldaten zeichnet der GegnerKlient
  zd.aktualisieren(dt, zombieListe, cam, (x, z, eb) => gelaende.hoeheAn(x, z, eb) + (eb ? 0 : (daten.innen?.fensterHub(x, z) ?? 0) + kollision.stammHub(x, z)) + kollision.moebelHub(x, z, eb));   // Zombies steigen über die Brüstung der Safehouse-Fenster und über liegende Stämme
  perf.zd += (performance.now() - t0 - perf.zd) * 0.1;
}
function probeListe(n) {   // n Zombies im Blickfeld der Kamera (6–60 m), Animationen und Typen gemischt
  const cam = szene.kamera, d = new THREE.Vector3(); cam.getWorldDirection(d); const w0 = Math.atan2(d.x, d.z), t = performance.now() / 1000, aus = [];
  for (let i = 0; i < n; i++) {
    const w = w0 + ((i * 37) % 60 - 30) * Math.PI / 180, r = 6 + (i * 54) / n, x = cam.position.x + Math.sin(w) * r, z = cam.position.z + Math.cos(w) * r;
    aus.push({ id: 'p' + i, typ: i % ZOMBIE_TYPEN.length, x, z, blick: w + Math.PI + Math.sin(t + i) * 0.3, anim: [2, 1, 3, 0][i % 4], lp: 20 });
  }
  return aus;
}
// Lebensbalken, Am-Boden-Anzeige und Wiederbeleben (E halten bei einem Liegenden in HELFEN_REICHWEITE; Wiederholung alle 0,4 s, der Server verwirft sonst)
function lebenUndHelfen(dt, v) {
  hud.leben(netz.ich); neustartUi?.aktualisieren(netz.ich); versorgungUi?.aktualisieren(dt);
  let ziel = null, best = HELFEN_REICHWEITE;
  const fremde = netz.fremde();
  if (!netz.ich.unten) for (const f of fremde) { const d = Math.hypot(f.x - v.x, f.z - v.z); if (f.anim === 'boden' && d <= best) { best = d; ziel = f; } }
  schmerz?.verletzte(fremde.filter(f => f.anim === 'boden').map(f => ({ id: f.id, x: f.x, z: f.z, y: gelaende.hoeheAn(f.x, f.z, f.ebene ?? 0) })), v, dt);   // 0.99.42 Verwundete stöhnen
  const medikit = !!ui?.inv.p.some(p => p[0] === WIEDERBELEBEN_MIT);
  hud.helfenHinweis(ziel, medikit); hilfeZiel = medikit ? ziel : null;   // ohne Medikit bleibt E fürs Durchsuchen frei
  const an = !!hilfeZiel && eGehalten() && !blockiert();
  helfenT -= dt;
  if (an && (helfenT <= 0 || !helfenAn)) { netz.helfen(true); helfenT = 0.4; }
  if (!an && helfenAn) netz.helfen(false);
  helfenAn = an;
}

const LIEGT_AUF = new Set(['zettel', 'stueck', 'schluessel']), GEHEIM_VORRANG = 0.45;   // m
// Versteck oder Geheimnis in Reichweite, wenn es näher ist als Tür und Behälter: { hinweis, tun } (sonst null)
function besonderes(v, n, t) {
  const d = q => (q ? Math.hypot(q.x - v.x, q.z - v.z) : 1e9), s = versteck.naechstes(v), g = geheim?.naechstes(v);
  const o = g && d(g) <= d(s) ? g : s; if (!o || d(o) >= d(t)) return null;
  // Zettel, Andenken und Schlüssel liegen oft auf durchsuchbaren Möbeln (Schreibtisch, Fernsehschrank …): sie gehen knapp vor, sonst käme man schlecht heran
  if (d(o) >= d(n.behaelter) + (o === g && LIEGT_AUF.has(g.art) ? GEHEIM_VORRANG : 0)) return null;
  return o === g ? { hinweis: geheim.hinweis(g), tun: () => geheim.nimm(g) } : { hinweis: versteck.hinweis(s), tun: () => versteck.betreten(s) };
}
// E-Hinweis und Markierung des nächsten Behälters/Bodengegenstands; Fortschrittsbalken und Fenster
function behaelterAnzeigen(v, y) {
  eHaltenPruefen();
  barrKnopf(!blockiert() && !netz.ich.unten && !ui.aktionT ? barrAngebot(v, behaelter.naechste(v.x, v.z, v.ebene)) : null);
  if (fahrK.drin) { behaelter.markieren(null, 0); hud.kistenHinweis(null); ui.aktualisieren(v, behaelter); return; }   // im Fahrzeug: E steigt aus (Anzeige unten)
  const hA = transport.angebot(v); if (hA) { behaelter.markieren(null, 0); hud.kistenHinweis(blockiert() ? null : hA.hinweis); ui.aktualisieren(v, behaelter); return; }   // 13.12. NH90
  versteck.aktualisieren();
  const bus = evak.angebot(v);
  if (bus) { behaelter.markieren(null, 0); hud.kistenHinweis(blockiert() ? null : bus.hinweis); ui.aktualisieren(v, behaelter); return; }
  const gef = !blockiert() && !netz.ich.unten && !ui.aktionT ? aufgabenUi?.angebot(v) ?? schiffK?.angebot(v) ?? stellungK?.angebot(v) : null;   // 0.94.0 Gefangener in Reichweite
  if (gef) { behaelter.markieren(null, 0); hud.kistenHinweis(gef.hinweis); ui.aktualisieren(v, behaelter); return; }
  const ehA = ehAngebot(v) ?? slAngebot(v) ?? stAngebot(v) ?? gkAngebot(v) ?? lsAngebot(v); if (ehA) { behaelter.markieren(null, 0); hud.kistenHinweis(ehA.hinweis); ui.aktualisieren(v, behaelter); return; }   // Tafel „Erste Hilfe“
  if (pzfRest != null && !blockiert() && !netz.ich.unten && !ui.aktionT) { behaelter.markieren(null, 0); hud.kistenHinweis(`E: Panzerabwehr-Munition nehmen (${pzfRest} übrig)`); ui.aktualisieren(v, behaelter); return; }
  if (versteck.drin) { behaelter.markieren(null, 0); hud.kistenHinweis(blockiert() ? null : 'E: Herauskommen'); ui.aktualisieren(v, behaelter); return; }
  const n = behaelter.naechste(v.x, v.z, v.ebene), t = performance.now() / 1000, frei = !blockiert() && !netz.ich.unten && !hilfeZiel && !ui.aktionT;
  const bue = frei ? buendelZiel(v) : null;
  if (bue) { behaelter.markieren(null, t); hud.kistenHinweis(buendel.hinweis(bue)); ui.aktualisieren(v, behaelter); return; }
  const nsA = frei && !n.gezielt ? nachschub?.angebot(v, n.boden ? Math.hypot(n.boden.x - v.x, n.boden.z - v.z) : Infinity) : null;   // 21.12. Munitionskiste
  if (nsA) { behaelter.markieren(null, t); hud.kistenHinweis(nsA.hinweis); ui.aktualisieren(v, behaelter); return; }
  const fzK = frei && !n.boden ? fahrK.kandidat(v) : null;
  if (fzK) { behaelter.markieren(null, t); hud.kistenHinweis(fahrK.hinweisText(fzK)); ui.aktualisieren(v, behaelter); return; }
  const td = tuerNah(v), dTuer = td ? Math.hypot(td.x - v.x, td.z - v.z) : 1e9, tuerZuerst = !n.boden && td && (!n.behaelter || dTuer <= Math.hypot(n.behaelter.x - v.x, n.behaelter.z - v.z));   // Haustür (M4a): E öffnet/schließt
  const ba = frei && !n.boden ? barrAngebot(v, n) : null;
  if (ba) { behaelter.markieren(null, t); const bh = einst.autoZugang !== false && ba.o && (ba.e.art === 'klettern' || ba.e.art === 'fklettern') ? AutoZugang.hinweis(ba.hinweis) : ba.hinweis; hud.kistenHinweis(touch.an ? bh.replace(/ · X: .*$/, '') : bh); ui.aktualisieren(v, behaelter); return; }
  const vs = frei && !n.boden ? besonderes(v, n, td) : null;
  if (vs) { behaelter.markieren(null, t); hud.kistenHinweis(vs.hinweis); ui.aktualisieren(v, behaelter); return; }
  behaelter.markieren(frei && !tuerZuerst ? (n.boden ? { art: 'tonne', x: n.boden.x, z: n.boden.z, b: 0 } : n.behaelter) : null, t);
  hud.kistenHinweis(frei && tuerZuerst ? (td.kaputt ? `${td.fenster ? 'Das Fenster' : 'Die Tür'} ist zerbrochen` : `E: ${td.fenster ? 'Fenster' : td.whg ? 'Wohnungstür' : 'Tür'} ${td.offen ? 'schließen' : 'öffnen'}`) : frei && (n.boden || n.behaelter) ? (n.boden ? (istWaffe(n.boden) ? waffeText(n.boden) : `E: ${dingName(n.boden.item)}${n.boden.n > 1 ? ' × ' + n.boden.n : ''} aufheben`) : behaelter.text(n.behaelter, ui?.inv.p)) : frei ? hochdachWeg(kollision.hoch, v, steuerung.yaw + Math.PI) : null);
  ui.aktualisieren(v, behaelter);
}
// Taschenlampe: eigene (Slot 0) und bis zu drei fremde mit Flag Bit 2. Freie Slots leuchten für die nächsten Fahrzeuge mit Licht (höchstens zwei, client/fahrlicht.mjs)
const KLAPPE = { zeit: 14, such: 6, weit: 120, innen: 1.2, hoch: 1.35, neigung: 0.55 };   // s offen nach dem Absitzen; m Suche des Fahrzeugs; m Sichtweite; m vom Heck nach innen; Höhe; Neigung
let klappen = [];   // { x, z, bis } – Nachricht 'klappe' (server/kolonne.mjs absitzen)
netz.ereignis.klappe = m => { if (Array.isArray(m)) klappen.push({ x: m[0] / 100, z: m[1] / 100, bis: performance.now() / 1000 + KLAPPE.zeit }); };
function lampenAktualisieren(v, y) {
  const an = !!(netz.ich.flags & 4) && !netz.ich.unten && !fahrK.drin && !versteck.drin, ego = steuerung.egoModus, frei = [];
  if (an) lampen.setzen(0, true, { x: v.x, y: y + (ego ? 1.6 : 1.4), z: v.z }, steuerung.yaw + Math.PI, ego ? steuerung.pitch : Math.min(0.3, Math.max(0.05, steuerung.pitch * 0.3)), undefined, innenH?.dunkel ?? 0);   // der Strahl folgt der Kamera (Fadenkreuz)
  else frei.push(0);
  let k = 1; for (const f of netz.fremde()) { if (k < 4 && (f.flags & 4) && !(f.flags & 16)) lampen.setzen(k++, true, { x: f.x, y: gelaende.hoeheAn(f.x, f.z, f.ebene) + 1.4, z: f.z }, f.blick, 0.12, undefined, (daten.innen?.hausAn(f.x, f.z) ?? -1) >= 0 ? 1 : 0); }
  // 13.12. Gregor: „Im Krieg macht man kein Licht an, wenn dann rotes im Innenraum des Schützenpanzers, beim Absetzen, wenn die Klappe hinten offen ist“ und rote Lampe
  // des Truppführers – nachts im Gefecht vor den Fahrzeuglichtern (die brennen dort nur nach Taste L)
  if (krieg() && szene.dunkel >= LICHT_AB) {
    const jetzt = performance.now() / 1000; klappen = klappen.filter(q => q.bis > jetzt);
    for (const q of klappen) {
      if (k >= 4) break; let f = null, fd = KLAPPE.such;
      for (const g of fahrK.liste ?? []) { const d = Math.hypot(g.x - q.x, g.z - q.z); if (d < fd) { fd = d; f = g; } }
      if (!f || Math.hypot(f.x - v.x, f.z - v.z) > KLAPPE.weit) continue;
      const L = FAHRZEUGE[f.art]?.l ?? 6, [x, z] = lokalZuWelt(f, -(L / 2 - KLAPPE.innen), 0), o = fahrK.dar.objekt(f.k);
      lampen.setzen(k++, true, { x: x - Math.sin(f.w + Math.PI) * 0.45, y: (o?.y ?? gelaende.hoeheAn(f.x, f.z, 0)) + KLAPPE.hoch, z: z - Math.cos(f.w + Math.PI) * 0.45 }, f.w + Math.PI, KLAPPE.neigung, ROT_INNEN);
    }
    if (k < 4) for (const t of gegner?.fuehrer(v.x, v.z, 4 - k) ?? []) lampen.setzen(k++, true, t, t.blick, 0.35, ROT);
  }
  for (; k < 4; k++) frei.push(k);
  const autos = fahrK.licht.naechste(2, v);
  frei.forEach((slot, i) => { const a = autos[i]; lampen.setzen(slot, !!a, a, a?.w, 0.1); });
}

// Weltpunkt unter dem Fadenkreuz (30 m entlang des Kamerastrahls; Kamera aus dem letzten Bild)
const _zp = new THREE.Vector3(), _zr = new THREE.Vector3();
let festerPunkt = null;   // nur Prüfwerkzeug: fester Zielpunkt statt Kamerastrahl (freie Kamera)
function fadenkreuzPunkt() { if (festerPunkt) return festerPunkt; const c = szene.kamera; c.getWorldDirection(_zr); return _zp.copy(c.position).addScaledVector(_zr, 30); }
// Wohin die eigene Figur die Waffe hält: beim steilen Blick im Haus auf den Punkt, auf den auch geschossen wird (sonst zeigte sie in den Boden)
function figurZiel(v, y) { const d = steuerung.innenSteil && !festerPunkt ? wk?.draufsichtZiel({ x: v.x, y, z: v.z }) : null; return d ? _zp.set(d.x, d.y, d.z) : fadenkreuzPunkt(); }
// Punkt unter der Bildmitte am Boden bzw. vor einer Wand [x, z, ebene] für „Dorthin“ (client/befehlslogik.mjs; geprüft wird er auf dem Server)
function kreuzZiel() {
  const c = szene.kamera, d = c.getWorldDirection(new THREE.Vector3());
  return zielUnterKreuz({ o: c.position, d, ich: netz.vor, boden: (x, z, eb) => gelaende.hoeheAn(x, z, eb), frei: (x0, z0, x1, z1, eb) => kollision.sichtfrei(x0, z0, x1, z1, eb) });
}
// 0.99.101 Gesten (client/geste.mjs). Fremder Wurf: die stehende Figur am Abwurfort holt aus (ab kurz vor dem Abwurf, die Granate fliegt schon)
function wurfZeigen(x, z) {
  let wer = null, bd = 0.8;
  for (const fig of Figur.alle) { const p = fig.gruppe.position, d = Math.hypot(p.x - x, p.z - z); if (fig.gruppe.visible && fig.gruppe.parent && d < bd) { bd = d; wer = fig; } }
  if (wer && wer !== eigene && wer.gst?.art !== 'werfen') wer.geste('werfen', { ab: Math.max(0, abwurfZeit() - 0.15) });
}
// Explosion: stehende, gehende, rennende Figuren im Umkreis (0,6 × Knalltrauma-Radius) ohne Wand dazwischen fallen um
function umwerfen(p, trauma) {
  for (const fig of Figur.alle) {
    const q = fig.gruppe.position;
    if (!fig.gruppe.visible || !fig.gruppe.parent || !['stehen', 'gehen', 'rennen', 'sprinten'].includes(fig.anim)) continue;
    if (Math.hypot(q.x - p[0], q.z - p[2]) > trauma * 0.6 || Math.abs(q.y - p[1]) > 2.5 || !kollision.sichtfrei(p[0], p[2], q.x, q.z, 0)) continue;
    if (fig === eigene && (fahrK.drin || versteck.drin || evak.drin)) continue;
    fig.geste('umgeworfen');
  }
}
// 18.12. Ego-Sicht: beim eigenen Heilen den Gegenstand in den Händen zeigen (Server schickt ihn als vierten Wert von 'aktion'; nicht, wenn die Wache verbindet)
function egoDingVerbinden() {
  const start = netz.ereignis.aktion, ende = netz.ereignis.aktionEnde;
  netz.ereignis.aktion = m => { start?.(m); if (m[0] === 'heilen' && !m[2] && m[3]) ego.dingHeilen(m[3], m[1]); };
  netz.ereignis.aktionEnde = m => { ende?.(m); if (m[0] === 'heilen' && !m[1]) ego.dingAbbrechen(); };
}
function gestenVerbinden() {
  gestenLaden();
  netz.ereignis.geste = ([id, art, dauer, x, z]) => {
    const fig = id === netz.id ? eigene : fremde.get(id); if (!fig) return;
    if (!art) { fig.gesteAus('knien'); fig.gesteAus('klettern'); return; }
    fig.geste(art === 'klettern' ? 'klettern' : 'knien', { dauer, nach: x === undefined ? null : { x: x / 100, z: z / 100 } });
  };
}
function fremdeAktualisieren(dt) {
  const liste = netz.fremde(), da = new Set();
  for (const f of liste) {
    da.add(f.id);
    let fig = fremde.get(f.id);
    if (fig && fig.heldName !== f.figur) { if (f.figur in heldenDaten) { fig.entsorgen(); fremde.delete(f.id); fig = null; } else heldHolen(f.figur); }   // Bot hat die Figur gewechselt (bis das Modell da ist, bleibt die alte)
    if (!fig && !(f.figur in heldenDaten)) { heldHolen(f.figur); continue; }   // Modell noch unterwegs: die Figur erscheint, sobald es da ist
    if (fig && fig.spielerName !== f.name) { fig.spielerName = f.name; fig.nameSetzen(fig.feindS ? '' : f.name + (fig.vertreten ? ' 🤖' : '') + (fig.infiziert ? ' ☣' : '')); }
    if (!fig) { fig = new Figur(heldDaten(f.figur), f.name, waffenModelle); fig.heldName = f.figur; fig.spielerName = f.name; if (netz.staerke?.an) fig.tempoF = wirkung.tempo(heldStand(f.figur)); fremde.set(f.id, fig); szene.scene.add(fig.gruppe); }
    const infiziertF = f.infekt > 0; if (fig.infiziert !== infiziertF) { fig.infiziert = infiziertF; fig.nameSetzen(fig.feindS ? '' : f.name + (fig.vertreten ? ' 🤖' : '') + (infiziertF ? ' ☣' : '')); }   // Ansteckung (Paket D): Mitspieler sehen es am Namensschild
    const vertreten = !!(f.flags & 8); if (fig.vertreten !== vertreten) { if (fig.vertreten !== undefined || vertreten) fig.nameSetzen(fig.feindS ? '' : f.name + (vertreten ? ' 🤖' : '') + (fig.infiziert ? ' ☣' : '')); fig.vertreten = vertreten; }   // ein Bot vertritt den abwesenden Spieler (server/bots.mjs)
    const feindS = !!((f.flags ^ (netz.ich.flags ?? 0)) & 64); if (fig.feindS !== feindS) { fig.feindS = feindS; fig.nameSetzen(feindS ? '' : f.name + (fig.vertreten ? ' 🤖' : '') + (fig.infiziert ? ' ☣' : '')); }   // 0.77.0 Spieler der anderen Seite: ohne Namensschild
    trachtSetzen(fig, f.figur, f.flags ?? 0, heldDaten(f.figur)?.szene);   // 10.12. Helm/Weste, wenn getragen (client/tracht.mjs)
    if ((fig.schildAbz ?? 0) !== (f.abz ?? 0)) fig.nameSetzen(fig.schildName ?? '', f.abz ?? 0);   // 3a Abzeichen am Namensschild …
    aermelSetzen(fig, f.abz ?? 0); maskeSetzen(fig, (f.flags ?? 0) & 1024); fernglasSetzen(fig, (f.flags ?? 0) & 2048); schulterSetzen(fig, (f.flags ?? 0) & 4096 ? vordermann(fig, [...fremde.values(), eigene]) : null); ausSetzen(fig, (f.flags ?? 0) & 8192);   // 4a ABC-Schutzmaske (Flag-Bit 10)   // … und am Ärmel (client/aermel.mjs)
    fig.sichtbar(!f.fz && !(f.flags & 48));   // Insassen eines Fahrzeugs, Versteckte und wer im Bus sitzt sind nicht zu sehen
    // Bewegungsrichtung zur Blickrichtung aus der Verschiebung seit dem letzten Bild (für Seitwärts-/Rückwärts-Clips)
    const vx = fig.letzte ? (f.x - fig.letzte.x) / Math.max(dt, 1e-3) : 0, vz = fig.letzte ? (f.z - fig.letzte.z) / Math.max(dt, 1e-3) : 0; fig.letzte = { x: f.x, z: f.z };
    // 0.99.75 Gregor: „Die BW-Soldaten zappeln zu viel, die Schritte sind zu schnell – mehr wie die N-Soldaten“. Darstellung wie client/gegnerklient.mjs:
    // Geschwindigkeit geglättet (Netzruckeln), Beintakt nach dem Ist-Tempo; bei Bots zusätzlich Richtung (4 statt 8, erst nach 0,4 s), Gehen/Stehen (0,3 s),
    // Zielhaltung (2 s nach dem letzten Zielen) gehalten und die Drehung weich nachgeführt. Nur das Bild – Lage und Treffer bleiben, wie der Server sie meldet.
    const bot = !!(f.flags & 8) || String(f.id).startsWith('bot-') || !!f.name?.endsWith('🤖'), ruhe = fig.ruhe ??= { vx: 0, vz: 0, r: 'vor', rNeu: 'vor', rT: 0, anim: f.anim, aNeu: f.anim, aT: 0, zielT: 9, blick: f.blick };
    const k = Math.min(1, dt / 0.25); ruhe.vx += (Math.min(12, Math.max(-12, vx)) - ruhe.vx) * k; ruhe.vz += (Math.min(12, Math.max(-12, vz)) - ruhe.vz) * k;
    const vg = Math.hypot(ruhe.vx, ruhe.vz), lauf = vg > 0.4, lad = !!(f.flags & 2);
    let anim = f.anim, richtung = lauf ? richtung8(ruhe.vx, ruhe.vz, f.blick) : 'vor', zielt = !!(f.flags & 1), blick = f.blick;
    if (bot) {
      const ruhig = a => a === 'stehen' || a === 'gehen' || a === 'rennen';
      if (anim !== ruhe.anim && ruhig(anim) && ruhig(ruhe.anim)) { if (anim !== ruhe.aNeu) { ruhe.aNeu = anim; ruhe.aT = 0; } if ((ruhe.aT += dt) < 0.3) anim = ruhe.anim; }
      ruhe.anim = anim;
      richtung = richtungVier(richtung);
      if (richtung !== ruhe.r) { if (richtung !== ruhe.rNeu) { ruhe.rNeu = richtung; ruhe.rT = 0; } if ((ruhe.rT += dt) < 0.4) richtung = ruhe.r; }
      ruhe.r = richtung;
      ruhe.zielT = zielt ? 0 : ruhe.zielT + dt; if (anim !== 'rennen' && ruhe.zielT < 2) zielt = true;
      ruhe.lb ??= ruhe.blick; blick = weichDrehen(ruhe, f.blick, dt);
    }
    fig.setzeAnim(anim, { waffe: WAFFEN_ID[f.waffe] ?? 'faust', zielt, richtung });
    if (anim === 'gehen' || anim === 'rennen') fig.tempoSetzen(Math.max(0.3, Math.min(1.6, vg / (anim === 'rennen' ? TEMPO_RENNEN : TEMPO_GEHEN))));
    if (lad && !fig.laedt) fig.ueberlagern('nachladen', 4); else if (!lad && fig.laedt) { fig.ueberAus(); fig.kopfSetzen(true); } fig.laedt = lad;   // 0.99.147 nachgeladen: der Gefechtskopf steckt wieder
    const fy = gelaende.hoeheAn(f.x, f.z, f.ebene) + kollision.moebelHub(f.x, f.z, f.ebene) + (f.ebene ? 0 : kollision.stammHub(f.x, f.z));
    fig.kniet = !!(f.flags & 512); fig.setzePose(f.x, fy, f.z, blick); fig.aktualisieren(dt); fig.schildAnpassen(szene.kamera);
    fig.dw = naeher(fig.dw ?? 0, anim === 'gehen' && f.flags & 512 ? 1 : 0, dt, DUCK.zeit); duckGehen(fig, fig.dw, fy, blick);   // 11.12. Bot unter Beschuss: gebückt (vor der Haltung, wie gegnerklient)
    fig.haltungAnwenden(dt, new THREE.Vector3(f.x + Math.sin(blick) * 30, fy + 1.5, f.z + Math.cos(blick) * 30), zielt);   // Neigung kommt nicht übers Netz: Lauf waagerecht nach vorn
    if (bot) kopfDrehen(fig, kopfNach(ruhe, !zielt && (anim === 'stehen' || anim === 'gehen' || anim === 'rennen') ? kopfSoll({ koerper: blick, ziel: f.blick, schaut: anim === 'stehen', zeit: performance.now() / 1000, saat: String(f.id).length + (f.name?.charCodeAt(0) ?? 0) }) : 0, dt));   // 11.12. Bots drehen den Kopf
  }
  for (const [id, fig] of fremde) if (!da.has(id)) { fig.entsorgen(); fremde.delete(id); }
}

// Testschnittstelle (Headless-Prüfung, siehe tools/pruefen_browser.mjs); vorspulen: nur Prüfung (Software-Renderer 1–2 Bilder/s bei dt-Grenze 0,1 s)
// Leistungsmeldung (0.44.0): alle 10 s Bildrate, Stufe, Auflösung, Grafikchip, Zeichenaufrufe an den Server (Add-on-Protokoll, Fehlersuche Tablet)
const leistungsMesser = { max: 0, lang: 0, spitzen: [], vorher: null, arbeit: 0, zeichnen: 0, lange: [], abText: '' };
// 0.99.159 Gregor 11.12. „auf dem Tablet hängt das Bild dauernd und sehr lang, 30 s“: lange Bilder (≥ 250 ms) mit dem Skript, das darin am längsten lief
// (Long Animation Frames, Chrome 123+): Dauer, s = Skriptzeit, r = ab Zeichenbeginn, b = blockiert, dann Aufrufart:Funktion@Datei:ms; fehlt die Schnittstelle, lange Aufgaben
if (MESSEN) try {
  new PerformanceObserver(l => { for (const e of l.getEntries()) {
    if (e.duration < 250 || leistungsMesser.lange.length >= 6) continue;
    const sk = [...(e.scripts ?? [])].sort((a, b) => b.duration - a.duration), s = sk[0], st = sk.reduce((n, q) => n + q.duration, 0);
    leistungsMesser.lange.push(`${Math.round(e.duration)}ms s${Math.round(st)} r${e.renderStart ? Math.round(e.startTime + e.duration - e.renderStart) : '-'} b${Math.round(e.blockingDuration ?? 0)}` + (s ? ` ${s.invokerType ?? ''}:${String(s.sourceFunctionName || s.invoker || '').slice(0, 30)}@${String(s.sourceURL || '').split('/').pop().slice(0, 24)}:${Math.round(s.duration)}` : ''));
  } }).observe({ type: 'long-animation-frame' });
} catch { try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.duration >= 250 && leistungsMesser.lange.length < 6) leistungsMesser.lange.push(`${Math.round(e.duration)}ms aufgabe`); }).observe({ type: 'longtask' }); } catch { /* keine Messung */ } }
globalThis.__geladen = [];   // __geladen: was seit der letzten Meldung nachgeladen wurde (Ton, Zombie-Modell, Bewegungen) mit Dauer in ms
// 0.99.161 Tablet-Fehlersuche: Stichproben-Profil (JS Self-Profiling, braucht den Kopf „Document-Policy: js-profiling“ aus server/index.mjs) – nur im Sparmodus
// (oder ?profil=1) und nur die ersten 5 Spielminuten; je 10-s-Fenster die Funktionen mit der meisten Eigenzeit (e) und Gesamtzeit (g) in % der Stichproben
const profil = { an: MESSEN && (q.get('profil') !== null ? q.get('profil') !== '0' : SPAREN), rest: 300, p: null, text: '' };
const profilNeu = () => { try { profil.p = new globalThis.Profiler({ sampleInterval: 10, maxBufferSize: 4000 }); } catch (e) { profil.an = false; profil.text = 'nicht möglich: ' + String(e?.message ?? e).slice(0, 80); } };
const profilAuswerten = spur => {
  const name = f => { if (!f) return '?'; const d = f.resourceId != null ? String(spur.resources[f.resourceId] ?? '').split('/').pop().split('?')[0] : ''; return `${f.name || '(anonym)'}${d ? '@' + d + ':' + (f.line ?? '') : ''}`; };
  const eigen = new Map(), gesamt = new Map(); let leer = 0;
  for (const smp of spur.samples) {
    if (smp.stackId == null) { leer++; continue; }
    const st = spur.stacks[smp.stackId], oben = name(spur.frames[st.frameId]); eigen.set(oben, (eigen.get(oben) ?? 0) + 1);
    const gesehen = new Set(); for (let s = st; s; s = s.parentId != null ? spur.stacks[s.parentId] : null) { const n = name(spur.frames[s.frameId]); if (!gesehen.has(n)) { gesehen.add(n); gesamt.set(n, (gesamt.get(n) ?? 0) + 1); } }
  }
  const n = spur.samples.length || 1, top = (m, k, weg) => [...m].filter(([f]) => !weg?.test(f)).sort((a, b) => b[1] - a[1]).slice(0, k).map(([f, z]) => `${f} ${Math.round(z * 100 / n)}`).join(', ');
  return `${n} leer${Math.round(leer * 100 / n)} e: ${top(eigen, 10)} | g: ${top(gesamt, 10, /^(bild|bildInhalt|naechstesBild|\(anonym\))@/)} | spiel: ${top(gesamt, 10, /three\.module\.js|^(bild|bildInhalt|naechstesBild|\(anonym\))@/)}`;
};
if (profil.an) profilNeu();
setInterval(() => {
  if (profil.p && spielt && !document.hidden) { const p = profil.p; profil.p = null; p.stop().then(spur => { profil.text = profilAuswerten(spur); }, () => {}); if ((profil.rest -= 10) > 0) profilNeu(); }
  if (!spielt || document.hidden) { leistungsMesser.max = 0; leistungsMesser.lang = 0; leistungsMesser.spitzen.length = 0; leistungsMesser.lange.length = 0; return; }
  const r = szene.renderer, gl = r.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const nm = netz.netzMessung();
  netz.senden2('leistung', { gpuz: MESSEN ? gpuMess.text() : undefined, netz: nm.t, netzSchlecht: nm.schlecht, ladezeit: ladeZeit.gesendet || !ladeZeit.fertig ? undefined : (ladeZeit.gesendet = true, ladeZeit.teile.join(' · ') + ' · sw ' + !!navigator.serviceWorker?.controller), fps: Math.round(hud.fps), stufe: szene.name + (szene.regler ? ':' + szene.regler.stufe : ''), px: +r.getPixelRatio().toFixed(2), dpr: devicePixelRatio, b: innerWidth, h: innerHeight,
    gpu: dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)).slice(0, 80) : '?', calls: r.info.render.calls, dreiecke: r.info.render.triangles, ua: navigator.userAgent.slice(0, 120),
    spr: sprache?.kurz() ?? '', max: Math.round(leistungsMesser.max), lang: leistungsMesser.lang, heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1, heapG: MESSEN && performance.memory ? `${Math.round(performance.memory.totalJSHeapSize / 1048576)}/${Math.round(performance.memory.jsHeapSizeLimit / 1048576)}` : '', lange: MESSEN ? leistungsMesser.lange.splice(0).join(' | ').slice(0, 600) : undefined, geo: r.info.memory.geometries, tex: r.info.memory.textures, prog: r.info.programs?.length ?? 0, spitzen: leistungsMesser.spitzen.splice(0).join(' '), kachel: `${kachelWelt.eiligN}/${kachelWelt.nachN}`, ort: `${Math.round(szene.kamera.position.x)},${Math.round(szene.kamera.position.z)}`, laden: globalThis.__geladen.splice(0).join(',').slice(0, 300), prof: profil.text.slice(0, 1400), eingabe: eingabeLag.n ? `${Math.round(eingabeLag.summe / eingabeLag.n)}/${Math.round(eingabeLag.max)}ms×${eingabeLag.n}` : '' });   // 0.99.78 Touch: Warteschlange der Berührungen Mittel/Spitze
  profil.text = ''; leistungsMesser.max = 0; leistungsMesser.lang = 0; kachelWelt.eiligN = kachelWelt.nachN = 0; eingabeLag.max = eingabeLag.summe = eingabeLag.n = 0;
}, 10000);
// 0.64.0 FPS-Zeile und Tastenhilfe nur auf Wunsch: F3 (gemerkt im Browser); ?info=1 zeigt sie gleich
const INFO_KEY = 'z3d.infos', merken = an => { document.body.classList.toggle('infos', an); try { localStorage.setItem(INFO_KEY, an ? '1' : ''); } catch { /* gesperrt */ } };
try { document.body.classList.toggle('infos', new URLSearchParams(location.search).get('info') === '1' || localStorage.getItem(INFO_KEY) === '1'); } catch { /* gesperrt */ }
addEventListener('keydown', e => { if (e.code !== 'F3') return; e.preventDefault(); merken(!document.body.classList.contains('infos')); });
window.__z3d = { get einsturz() { return einsturz; }, get schiffK() { return schiffK; }, get stellungK() { return stellungK; }, get bewohner() { return bewohner; }, get a400() { return a400; }, get vorposten() { return vorposten; }, get effekte() { return effekte; }, get blutSchirm() { return blutSchirm; }, get wiese() { return wiese; }, get werbung() { return werbung; }, get schuetzen() { return schuetzen; }, get parade() { return parade; }, get einrichtungen() { return einrichtungen; }, get slPosten() { return slPosten; }, get slUi() { return slUi; }, get abcUi() { return abcUi; }, get pzaUi() { return pzaUi; }, get gkUi() { return gkUi; }, get ehStation() { return ehStation; }, get ehUi() { return ehUi; }, get ehJan() { return ehJan; }, leichensaecke, kletterF, gartenD, leuchtKugeln, sanitaet, stellungen, strassenAusst, strassenMoebel, ausstOrte, moebel: daten.moebel, get hinterland() { return hinterland; }, get stuetz() { return stuetz; }, aufklaerung, kartenFahrzeuge, get botModusAn() { return botModusAn; }, scheiben, get raketen() { return raketen; }, get drohne() { return drohne; }, get heli() { return heli; }, get lkw() { return lkwK; }, get nachtsicht() { return nachtsicht; }, get gegner() { return gegner; }, get truemmer() { return truemmer; }, kriegsschaden, hallenK, wirkungen, get militaer() { return militaer; }, get granaten() { return granaten; }, sprechblasen, vorwaermer, get besten() { return besten; }, staffel, raender, kulisse, kachelWelt, kartenDienst, bodenWahl, schilder, ortAnzeige, get neustartUi() { return neustartUi; }, get buendel() { return buendel; }, nachtLicht, menschenD, versteck, barr, evak, punkte, get geheim() { return geheim; }, heldenWahl, heldenDaten, tagNacht, blut, wuerfe, fahrNetz, fahrK, get zerst() { return zerst; }, get geraeusche() { return geraeusche; }, touch, get chat() { return chat; }, get aufgabenUi() { return aufgabenUi; }, get quizUi() { return quizUi; }, get wache() { return wache; }, get befehle() { return befehle; }, kreuzZiel, get sprache() { return sprache; }, innenH, pflanzen, festPunkt: () => { if (!festerPunkt) festerPunkt = fadenkreuzPunkt().clone(); }, festLoesen: () => { festerPunkt = null; }, get kameraFrei() { return kameraFrei; }, set kameraFrei(v) { kameraFrei = v; }, weltobjekte, lampen, get ui() { return ui; }, get versorgungUi() { return versorgungUi; }, get behaelter() { return behaelter; }, daten, netz, steuerung, szene, einst, hud, gelaende, kollision, fremde, zd, effekte, sfx, perf, schlagen, get wk() { return wk; }, get minikarte() { return minikarte; }, get ton() { return ton; }, get eigene() { return eigene; }, ego, waffenModelle, vorspulen: sek => { eigene?.mixer?.update(sek); for (const f of fremde.values()) f.mixer?.update(sek); for (const f of zd.aktiv.values()) f.mixer?.update(sek); }, probeSetzen: n => { probe = n ? (Array.isArray(n) ? { liste: n } : { n }) : null; }, starten, menue, kameraUmschalten, get fps() { return hud.fps; }, get blick() { return blick; } };
ladeZeit.marke('spiel'); window.__bereit = true;
window.__z3dOffline?.bereit?.(await infoLaden());   // Offline-Speicher (E8, offline.js/sw.js): Stand abgleichen, geladene Dateien nachtragen, alte Caches aufräumen
weltFertig = true;   // ab hier startet „Spielen“ sofort; ein früherer Klick (startWunsch) wird jetzt eingelöst
// 12.12. Bildschleife vor dem Start anwerfen: Wer „Spielen“ schon während des Ladens drückt (am Tablet üblich), wartete sonst den ganzen Start ohne ein
// einziges Bild ab – das Einschwingen (einschwingen) lief ins Leere und beim Aufdecken kam alles auf einmal auf die Grafikkarte (Tablet: 4,3 s Hänger).
bild();
if (q.has('auto')) await starten(q.get('name') ?? 'Test'); else if (startWunsch) await starten($('start-name').value.trim());
