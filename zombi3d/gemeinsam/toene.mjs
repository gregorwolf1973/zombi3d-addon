// Geräuschwelt (0.15.0): Katalog der Töne, Vorgaben der Zuordnung und die Auswahl der vorhandenen Dateien – für Server (Verwaltung, tonEinst) und Client.
// Die Tondateien (meist Pixabay, keine CC-Lizenz) liegen NICHT im Repo, sondern im Asset-Ordner (lokal assets/toene/, auf HA /share/zombi3d/toene/);
// der Server nennt sie in /info → toeneDateien. Ohne Datei spielt der Client seine selbst erzeugten Rückfalltöne (client/ton.mjs).
// Zuordnung = { tonId: { dateien: [Dateiname …], laut: 0..100 } }; Vorbild: zombies/server/einstellungen.mjs (TON_KATALOG, zuordnung.json).

// art: einmal | schleife | musik; gruppe: Reiter-Überschrift in der Verwaltung
import { STIMME_DATEIEN, SAETZE } from './stimmen.mjs';
import { FUNK_DATEIEN } from './funk.mjs';
import { GP_DATEIEN } from './geplauder.mjs';   // 19.12. Geplauder der Soldaten
export const TON_KATALOG = [
  { id: 'entdeckt', name: 'Zombie entdeckt dich (Schrei)', gruppe: 'Zombies', art: 'einmal' },
  { id: 'angriff', name: 'Zombie jagt / greift an (Kreischen, lautes Stöhnen)', gruppe: 'Zombies', art: 'einmal' },
  { id: 'stoehnen', name: 'Zombie stöhnt (Alltag, ruhig)', gruppe: 'Zombies', art: 'einmal' },
  { id: 'kriecher', name: 'Kriecher knurrt', gruppe: 'Zombies', art: 'einmal' },
  { id: 'zombieTod', name: 'Zombie stirbt', gruppe: 'Zombies', art: 'einmal' },
  { id: 'horde', name: 'Hordengeräusch', gruppe: 'Zombies', art: 'schleife' },
  { id: 'hilferuf', name: 'Mensch ruft um Hilfe (flieht)', gruppe: 'Menschen', art: 'einmal' },
  { id: 'menschSchrei', name: 'Frau schreit beim Wegrennen (ein Stück aus der Aufnahme)', gruppe: 'Menschen', art: 'einmal' },
  { id: 'stimmeMensch', name: 'Menschen rufen („Hilfe!“, „Bitte bleib da!“, mit Text über dem Kopf)', gruppe: 'Menschen', art: 'einmal' },
  { id: 'funk', name: 'Funksprüche (gesprochen, mit Funkrauschen)', gruppe: 'Menschen', art: 'einmal' },
  { id: 'stimmeSoldat', name: 'Soldaten rufen („Halt!“, „Stopp!“, mit Text über dem Kopf)', gruppe: 'Menschen', art: 'einmal' },
  { id: 'soldatRuf', name: 'Soldaten rufen im Gefecht („Handgranate!“, „Deckung!“)', gruppe: 'Menschen', art: 'einmal' },
  { id: 'soldatTreffer', name: 'Soldat wird getroffen (Schmerzlaut)', gruppe: 'Menschen', art: 'einmal' },
  { id: 'soldatTod', name: 'Soldat stirbt (Sterbelaut)', gruppe: 'Menschen', art: 'einmal' },
  { id: 'verletzt', name: 'Verwundete am Boden stöhnen (bis zum Wiederbeleben)', gruppe: 'Menschen', art: 'einmal' },
  { id: 'menschGebissen', name: 'Spieler wird getroffen', gruppe: 'Spieler', art: 'einmal' },
  { id: 'durstFrau', name: 'Durst (Heldin, bei großem Durst alle 22–30 s)', gruppe: 'Spieler', art: 'einmal' },
  { id: 'durstMann', name: 'Durst (Held, bei großem Durst alle 22–30 s)', gruppe: 'Spieler', art: 'einmal' },
  { id: 'schussPistole', name: 'Schuss Pistole', gruppe: 'Waffen', art: 'einmal' },
  { id: 'schussGewehr', name: 'Schuss Gewehr', gruppe: 'Waffen', art: 'einmal' },
  // 18.12. Einzelschüsse je Waffe (Sonniss-Aufnahmen, geschnitten; Dateien nur im Asset-Ordner): Köpfe, eigene Schüsse, Nachhall nach dem letzten Schuss
  ...[['G95', 'G95'], ['Mg3', 'MG3'], ['Ak', 'AK-74'], ['Pkm', 'PKM'], ['G22', 'G22']].flatMap(([k, n]) => [
    { id: 'schuss' + k, name: `Schuss ${n} (Einzelschüsse)`, gruppe: 'Waffen', art: 'einmal' },
    { id: 'schuss' + k + 'Ego', name: `Schuss ${n}, eigener (Mikrofon an der Waffe; leer = wie oben)`, gruppe: 'Waffen', art: 'einmal' },
    { id: 'schuss' + k + 'Hall', name: `${n}: Nachhall nach dem letzten Schuss`, gruppe: 'Waffen', art: 'einmal' }]),
  { id: 'schussSchrot', name: 'Schuss Schrotflinte', gruppe: 'Waffen', art: 'einmal' },
  { id: 'schussArmbrust', name: 'Schuss Armbrust (Sehne)', gruppe: 'Waffen', art: 'einmal' },
  { id: 'nachladen', name: 'Nachladen', gruppe: 'Waffen', art: 'einmal' },
  { id: 'huelse', name: 'Hülse fällt (nur in Häusern)', gruppe: 'Waffen', art: 'einmal' },
  { id: 'leer', name: 'Leerklick (Magazin leer)', gruppe: 'Waffen', art: 'einmal' },
  { id: 'treffer', name: 'Treffer-Rückmeldung (eigener Schuss)', gruppe: 'Waffen', art: 'einmal' },
  { id: 'hiebFaust', name: 'Faust: Ausholen', gruppe: 'Nahkampf', art: 'einmal' },
  { id: 'trefferFaust', name: 'Faust trifft', gruppe: 'Nahkampf', art: 'einmal' },
  { id: 'hiebMesser', name: 'Messer: Stichbewegung', gruppe: 'Nahkampf', art: 'einmal' },
  { id: 'trefferMesser', name: 'Messer trifft (Stich)', gruppe: 'Nahkampf', art: 'einmal' },
  { id: 'hiebSchlaeger', name: 'Schläger: Hieb', gruppe: 'Nahkampf', art: 'einmal' },
  { id: 'trefferSchlaeger', name: 'Schläger trifft', gruppe: 'Nahkampf', art: 'einmal' },
  ...[['Asphalt', 'Asphalt (Straße)'], ['Beton', 'Fliesen / Beton'], ['Schotter', 'Schotter / Kies'], ['Gras', 'Gras'], ['Wald', 'Waldboden'], ['Holz', 'Holz (Wohnräume, Obergeschoss)'], ['Schlamm', 'Nasser Schlamm'], ['Wasser', 'Wasser (Pfütze, Trichter)']]
    .map(([k, n]) => ({ id: 'schritt' + k, name: 'Schritte: ' + n, gruppe: 'Schritte', art: 'einmal' })),
  { id: 'tuerAuf', name: 'Tür öffnet', gruppe: 'Türen', art: 'einmal' },
  { id: 'tuerZu', name: 'Tür schließt', gruppe: 'Türen', art: 'einmal' },
  { id: 'tuerSchlag', name: 'Zombie hämmert gegen eine Tür', gruppe: 'Türen', art: 'einmal' },
  { id: 'brettSchlag', name: 'Zombie schlägt auf die Bretter einer Barrikade', gruppe: 'Türen', art: 'einmal' },
  { id: 'holzBruch', name: 'Tür oder Barrikade bricht', gruppe: 'Türen', art: 'einmal' },
  { id: 'fensterBruch', name: 'Hausfenster zerbricht', gruppe: 'Türen', art: 'einmal' },
  { id: 'annageln', name: 'Brett wird angenagelt', gruppe: 'Türen', art: 'einmal' },
  { id: 'truheLeer', name: 'Behälter leer', gruppe: 'Umgebung', art: 'einmal' },
  { id: 'stadt', name: 'Stadt, ferne Autos (Grundgeräusch)', gruppe: 'Umgebung', art: 'schleife' },
  { id: 'panzerFahrt', name: 'Panzer fährt (Ketten)', gruppe: 'Fahrzeuge', art: 'schleife' },
  { id: 'kanone', name: 'Kanone des Leopard (Abschuss)', gruppe: 'Fahrzeuge', art: 'einmal' },
  { id: 'einschlag', name: 'Granate schlägt ein', gruppe: 'Fahrzeuge', art: 'einmal' },
  { id: 'erdregen', name: 'Dreck prasselt nach einem Einschlag herunter', gruppe: 'Fahrzeuge', art: 'einmal' },
  { id: 'erdklumpen', name: 'Erdklumpen fällt neben dir auf den Boden', gruppe: 'Fahrzeuge', art: 'einmal' },
  { id: 'artillerie', name: 'Haubitze feuert (Abschuss)', gruppe: 'Fahrzeuge', art: 'einmal' },   // 19.12. Gregor: Bluezone BC0271 tank artillery cannon shot 012
  { id: 'geschossknall', name: 'Überflieger: Kugel knallt nah vorbei', gruppe: 'Waffen', art: 'einmal' },   // 19.12. Sonniss (Pole Position, Gamemaster Audio)
  { id: 'querschlaeger', name: 'Querschläger (Kugel prallt ab und heult)', gruppe: 'Waffen', art: 'einmal' },
  { id: 'einschlagWand', name: 'Einschlag: Kugel in Mauer/Putz/Stein', gruppe: 'Waffen', art: 'einmal' },
  { id: 'einschlagMetall', name: 'Einschlag: Kugel in Blech', gruppe: 'Waffen', art: 'einmal' },
  { id: 'einschlagHolz', name: 'Einschlag: Kugel in Holz/Baum', gruppe: 'Waffen', art: 'einmal' },
  { id: 'einschlagBoden', name: 'Einschlag: Kugel in den Boden', gruppe: 'Waffen', art: 'einmal' },
  { id: 'helmTreffer', name: 'Dreck fällt auf den Helm', gruppe: 'Fahrzeuge', art: 'einmal' },
  { id: 'bordkanone', name: 'Bordkanone des Marder', gruppe: 'Fahrzeuge', art: 'einmal' },
  { id: 'martinshorn', name: 'Martinshorn (Polizeiwagen)', gruppe: 'Fahrzeuge', art: 'schleife' },
  { id: 'unfall', name: 'Unfall / Auto wird plattgewalzt', gruppe: 'Fahrzeuge', art: 'einmal' },
  { id: 'scheibeSchlag', name: 'Zombie schlägt gegen eine Fahrzeugscheibe', gruppe: 'Fahrzeuge', art: 'einmal' },
  { id: 'scheibeBruch', name: 'Fahrzeugscheibe zerbricht', gruppe: 'Fahrzeuge', art: 'einmal' },
  { id: 'autoradio', name: 'Autoradio (ohne Live-Sender)', gruppe: 'Radio', art: 'schleife' },
  { id: 'durchsage', name: 'Eilmeldung (Sprachdatei)', gruppe: 'Radio', art: 'einmal' },
  { id: 'startmusik', name: 'Musik (wenn dem Level keine zugewiesen ist)', gruppe: 'Musik', art: 'musik' },
];
export const TON_IDS = TON_KATALOG.map(t => t.id);

// Mitgelieferte Schrittgeräusche (9.12.: Beton/Gras Fantozzi, Holz GboxMikeFozzy, Schnee Kenney; alle CC0; Reihenfolge L,R,L,R,L für die Fußfolge) unter client/toene/ – immer vorhanden, ohne Asset-Ordner
const fuenf = name => [0, 1, 2, 3, 4].map(i => `footstep_${name}_00${i}.ogg`);
// 0.99.73 Gregors Auswahl (Hörprobe zombi3d-quellen/schritte-auswahl): Aufsetzer 4 ms nach Dateibeginn, Spitze gleich, Mono. Asphalt 7 × step_cloth1 + 3 × step_lth1
// (HaelDB, CC0; Reihenfolge ergibt je Fuß 70/30, leicht verschieden hoch), Kies 10 Varianten (Ali_6868 CC0 über congusbongus, CC BY 3.0), Gras seit 12.12. 10 Schnitte aus
// freesound 846017 (outoftheboxcm, CC0) und Laub gravel gekürzt (TinyWorlds, CC0), Metall step_metal (HaelDB, CC0; noch ohne Untergrund)
const zehn = name => Array.from({ length: 10 }, (_, i) => `schritt_${name}_${i}.ogg`);
// 20.12. nasse Untergründe (Gregor): Schlamm 10 (OpenGameArt rubberduck + TinyWorlds, CC0), Wasser 8 (congusbongus, CC BY 3.0; 3 davon in der Tonhöhe verschoben), siehe CREDITS.md
const reiheN = (name, n) => Array.from({ length: n }, (_, i) => `schritt_${name}_${i}.ogg`);
export const SCHRITTE_NEU = [...zehn('asphalt'), ...zehn('kies'), ...zehn('gras'), 'schritt_laub.ogg', 'schritt_metall.ogg', ...reiheN('schlamm', 10), ...reiheN('wasser', 8)];
const kenney = name => [0, 1, 2, 3, 4].map(i => `${name}_00${i}.ogg`);
// 18.12. Einzelschüsse (Sonniss GDC, lizenzfrei, nicht weitergeben → nur Asset-Ordner): sz_<art>_01.ogg …, Nachhall sz_<art>_hall.ogg
const reihe = (k, n) => Array.from({ length: n }, (_, i) => `sz_${k}_${String(i + 1).padStart(2, '0')}.ogg`);   // ebenso: Holz-, Brett- und Glasschläge für Türen und Barrikaden (0.39.1)
export const EXPLOSIONEN = ['explosion_knall.ogg', 'explosion_dumpf.ogg'];   // 0.83.1 von Gregor ausgewählt (OpenGameArt, CC0: qubodup, NenadSimic)
export const FEUER_DATEI = 'feuer_schleife.mp3';   // 0.98.3 Lagerfeuer „Campfire“ von SaschaRettberg (freesound 661388, CC0), Schleife an brennenden Häusern (client/feuerton.mjs)
// 0.99.39 englische Fassungen der Funksprüche und Rufe (client/uebersetzung.mjs spracheDatei; Piper, Stimmen Norman/Joe/LJSpeech, gemeinfrei bzw. CC0)
// 0.99.42 Gefechtsrufe (Piper, Thorsten emotional bzw. John, CC0; zombi3d-quellen/piper/rufe_a.py) und Schmerzlaute (OpenGameArt: HaelDB, mieki256, qubodup,
// Badre-Eddine – CC0; schmerz_treffer_1 = „pain2“ von Michel Baradari, CC BY 3.0, siehe CREDITS)
export const RUF_DATEIEN = ['stimme_handgranate_soldat.ogg', 'stimme_deckung_soldat.ogg'];
export const SCHMERZ = { treffer: ['schmerz_treffer_1.ogg', 'schmerz_treffer_2.ogg'], tod: ['schmerz_tod_1.ogg', 'schmerz_tod_2.ogg', 'schmerz_tod_3.ogg'], verletzt: ['schmerz_verletzt.mp3'] };
export const EN_DATEIEN = [...STIMME_DATEIEN, ...FUNK_DATEIEN, ...RUF_DATEIEN, ...GP_DATEIEN].map(d => 'en_' + d);
export const TRUHE_DATEI = 'truhe_leer_schublade.ogg';   // 18.12. Gregor: „truhe passt“ (OpenGameArt „Various Sound Effects“, drawer_open, laleksic, CC0)
export const DURST = { frau: 'durst_frau.ogg', mann: 'durst_mann.ogg' };   // 18.12. Gregors Wahl auf der Hörprobenseite (PC-Fassung, Stimmen mit klarer Lizenz)
export const MITGELIEFERT = [FEUER_DATEI, TRUHE_DATEI, DURST.frau, DURST.mann, ...['concrete', 'wood', 'grass', 'snow'].flatMap(fuenf), ...SCHRITTE_NEU, ...['impactWood_heavy', 'impactPlank_medium', 'impactGlass_heavy'].flatMap(kenney), ...STIMME_DATEIEN, ...FUNK_DATEIEN, ...RUF_DATEIEN, ...GP_DATEIEN, ...Object.values(SCHMERZ).flat(), ...EN_DATEIEN, ...EXPLOSIONEN];   // + Stimmen (0.51.9, Piper, CC0)
export const istMitgeliefert = d => MITGELIEFERT.includes(d);
export const dateiPfad = datei => `${istMitgeliefert(datei) ? '' : 'assets/'}toene/${encodeURIComponent(datei)}`;

// Vorgaben (aus dem 2D-Spiel: Dateien und Lautstärke in %)
export const TON_VORGABE = {
  entdeckt: { dateien: ['freesound_community-monster-zombie-scream-105972.mp3', 'dragon-studio-zombie-scream-324752.mp3'], laut: 90 },
  angriff: { dateien: ['dragon-studio-zombie-screech-sound-effect-312865.mp3', 'dragon-studio-zombie-scream-324752.mp3', 'freesound_community-monster-zombie-scream-105972.mp3'], laut: 100 },   // jagende/angreifende Zombies: deutlich lauter als das ruhige Stöhnen
  stoehnen: { dateien: ['dragon-studio-zombie-sound-357975.mp3', 'dragon-studio-zombie-sound-2-357976.mp3', 'dragon-studio-zombie-sfx-450450.mp3'], laut: 28 },
  kriecher: { dateien: ['phatphrogstudio-zombie-voice-growl-477834.mp3', 'vilches86-zombie-15965.mp3'], laut: 40 },
  zombieTod: { dateien: ['dragon-studio-zombie-dying-sound-357974.mp3'], laut: 80 },
  horde: { dateien: ['freesound_community-zombie-horde-87204.mp3', 'zombie-horde-growls-and-snarls-7c0b158d.mp3'], laut: 38 },
  hilferuf: { dateien: ['hilferufe.mp3'], laut: 90 },
  menschSchrei: { dateien: ['dragon-studio-woman-screaming-sfx-screaming-sound-effect-320169.mp3'], laut: 85 },   // 0.63.0
  stimmeMensch: { dateien: STIMME_DATEIEN.filter(d => !d.endsWith('_soldat.ogg')), laut: 95 },   // 0.51.9: mitgeliefert (gemeinsam/stimmen.mjs)
  funk: { dateien: FUNK_DATEIEN, laut: 85 },   // 0.84.3 gemeinsam/funk.mjs
  stimmeSoldat: { dateien: STIMME_DATEIEN.filter(d => d.endsWith('_soldat.ogg')), laut: 100 },   // 0.40.0: Datei im Asset-Ordner (nicht im Repo)
  soldatRuf: { dateien: [...RUF_DATEIEN, ...RUF_DATEIEN.map(d => 'en_' + d)], laut: 100 },   // gespielt wird die Datei der Sprache (alle vier zum Vorladen)
  soldatTreffer: { dateien: SCHMERZ.treffer, laut: 85 },
  soldatTod: { dateien: SCHMERZ.tod, laut: 90 },
  verletzt: { dateien: SCHMERZ.verletzt, laut: 70 },
  menschGebissen: { dateien: ['dragon-studio-woman-screaming-sfx-screaming-sound-effect-320169.mp3'], laut: 70 },
  durstFrau: { dateien: [DURST.frau], laut: 70 },   // 18.12. mitgeliefert (Chatterbox, CML-TTS 3731), vorher durst-frau.mp3 im Asset-Ordner
  durstMann: { dateien: [DURST.mann], laut: 70 },   // 18.12. mitgeliefert (Chatterbox, CML-TTS 6880)
  schussPistole: { dateien: ['mrfriends-pistol-shot-233473.mp3', 'universfield-gunshot-352466.mp3'], laut: 70 },
  schussGewehr: { dateien: ['gewehr-schuss.mp3'], laut: 80 },
  schussG95: { dateien: reihe('g95', 12), laut: 80 }, schussG95Ego: { dateien: reihe('g95ego', 7), laut: 75 }, schussG95Hall: { dateien: ['sz_g95_hall.ogg', 'sz_g95ego_hall.ogg'], laut: 70 },   // HK416 (Pole Position)
  schussMg3: { dateien: reihe('mgx', 6), laut: 80 }, schussMg3Ego: { dateien: [], laut: 80 }, schussMg3Hall: { dateien: ['sz_mgx_hall.ogg'], laut: 70 },   // 19.12. Gregor: erste Salve aus Watson Wu „BR XM8 Auto Distant Exterior“ (vorher MG 42)
  schussAk: { dateien: [...reihe('ak', 45), ...reihe('akstoss', 12)], laut: 75 }, schussAkEgo: { dateien: [], laut: 75 }, schussAkHall: { dateien: ['sz_ak_hall.ogg', 'sz_akstoss_hall.ogg'], laut: 65 },   // AK-47 (Pole Position, Watson Wu)
  schussPkm: { dateien: reihe('mg3', 40), laut: 80 }, schussPkmEgo: { dateien: [], laut: 80 }, schussPkmHall: { dateien: ['sz_mg3_hall.ogg'], laut: 70 },   // MG 42, tiefer gestimmt (WAFFEN.pkm.tonHoehe)
  schussG22: { dateien: reihe('g22', 17), laut: 90 }, schussG22Ego: { dateien: reihe('g22ego', 17), laut: 85 }, schussG22Hall: { dateien: ['sz_g22_hall.ogg', 'sz_g22ego_hall.ogg'], laut: 80 },   // Barrett M98B .338 (Pole Position)
  schussSchrot: { dateien: ['flutie8211-gun-shot-and-echo-549910.mp3'], laut: 80 },
  nachladen: { dateien: ['melbeebelbee-gun-full-reload-384507.mp3'], laut: 48 },
  huelse: { dateien: ['freesound_community-12-gauge-shell-drop-47604.mp3'], laut: 38 },
  schussArmbrust: { dateien: [], laut: 70 },   // nur der erzeugte Ton (Sehne)
  leer: { dateien: [], laut: 100 },
  treffer: { dateien: [], laut: 100 },
  hiebFaust: { dateien: [], laut: 70 },
  trefferFaust: { dateien: [], laut: 80 },
  hiebMesser: { dateien: [], laut: 70 },
  trefferMesser: { dateien: [], laut: 80 },
  hiebSchlaeger: { dateien: [], laut: 80 },
  trefferSchlaeger: { dateien: [], laut: 90 },
  // Schritte: je Untergrund eine Aufnahme-Familie; die Wiedergabe stimmt sie passend ab (client/tonlogik.mjs SCHRITT_KLANG)
  schrittAsphalt: { dateien: zehn('asphalt'), laut: 40 },   // 0.99.73 Gregor: neue Schritte, leise (40 %)
  schrittBeton: { dateien: zehn('asphalt'), laut: 40 },
  schrittSchotter: { dateien: zehn('kies'), laut: 40 },
  schrittGras: { dateien: zehn('gras'), laut: 40 },   // 12.12. Gregor: Foley-Gang durch Gras (freesound 846017, CC0), 10 Schnitte statt einer Datei
  schrittWald: { dateien: ['schritt_laub.ogg'], laut: 40 },
  schrittHolz: { dateien: fuenf('wood'), laut: 100 },
  schrittSchlamm: { dateien: reiheN('schlamm', 10), laut: 40 },   // 20.12.
  schrittWasser: { dateien: reiheN('wasser', 8), laut: 40 },
  tuerAuf: { dateien: ['dragon-studio-door-opening-454242.mp3', 'dragon-studio-open-door-stock-sfx-454246.mp3', 'soundreality-opening-door-411632.mp3'], laut: 48 },
  tuerZu: { dateien: ['dragon-studio-door-slam-478362.mp3'], laut: 45 },
  tuerSchlag: { dateien: kenney('impactWood_heavy'), laut: 100 },   // Türen und Barrikaden gut hörbar (Gregor, 2.12.)
  brettSchlag: { dateien: kenney('impactPlank_medium'), laut: 100 },
  holzBruch: { dateien: kenney('impactWood_heavy'), laut: 100 },
  fensterBruch: { dateien: kenney('impactGlass_heavy'), laut: 100 },
  annageln: { dateien: kenney('impactPlank_medium'), laut: 85 },
  truheLeer: { dateien: [TRUHE_DATEI], laut: 45 },   // 18.12. mitgeliefert (laleksic, CC0), vorher truhe_leer.mp3 im Asset-Ordner (Herkunft unklar)
  stadt: { dateien: ['stadt-ferne-autos.mp3'], laut: 28 },
  panzerFahrt: { dateien: ['u_3rdmeaw7un-tank-track-ratteling-197409.mp3'], laut: 55 },
  kanone: { dateien: ['gearpile-explosion-3-386885.mp3'], laut: 100 },
  einschlag: { dateien: EXPLOSIONEN, laut: 100 },
  artillerie: { dateien: ['sz_artillerie_01.ogg'], laut: 100 },
  geschossknall: { dateien: [...reihe('crack', 9), 'sz_zisch_01.ogg'], laut: 90 },
  querschlaeger: { dateien: reihe('querschlaeger', 3), laut: 80 },
  einschlagWand: { dateien: ['sz_einschlag_wand_01.ogg'], laut: 75 },
  einschlagMetall: { dateien: reihe('einschlag_metall', 2), laut: 80 },
  einschlagHolz: { dateien: kenney('impactPlank_medium'), laut: 60 },
  einschlagBoden: { dateien: ['sz_einschlag_wand_01.ogg'], laut: 55 },
  erdregen: { dateien: [], laut: 90 }, erdklumpen: { dateien: [], laut: 90 }, helmTreffer: { dateien: [], laut: 90 },   // 16.12. erzeugte Töne (client/ersatztoene.mjs)
  bordkanone: { dateien: ['gewehr-schuss.mp3'], laut: 90 },
  martinshorn: { dateien: ['krankenwagen.mp3'], laut: 70 },
  unfall: { dateien: ['rsf_studios-car-crash-swerving-and-crash-592672.mp3'], laut: 80 },
  scheibeSchlag: { dateien: [], laut: 80 },
  scheibeBruch: { dateien: [], laut: 90 },
  autoradio: { dateien: ['alex-morgan-car-car-music-545487.mp3'], laut: 35 },
  durchsage: { dateien: ['eilmeldung_allgemein.mp3'], laut: 100 },
  startmusik: { dateien: ['bombinsound-relaxing-romantic-chill-version-7-devil-eyes-632524.mp3', 'twowingbeats-hiding-from-zombies-soundtrack-236663.mp3'], laut: 55 },
};
// Musik je Level (Vorgabe, wenn in der Verwaltung nichts gewählt ist); unbekannte Level nehmen `startmusik`
export const MUSIK_LEVEL_VORGABE = {
  geretsried: ['geoffharvey-infestation-382980.mp3', 'franzian-deo-apocalypse-469581.mp3', 'twowingbeats-hiding-from-zombies-soundtrack-236663.mp3'],
};

export const DATEI_RE = /^[\w.\-]+\.(mp3|ogg|wav)$/i;   // nur einfache Dateinamen (kein Pfad) aus dem Asset-Ordner
const istDatei = d => typeof d === 'string' && d.length <= 200 && DATEI_RE.test(d);
const prozent = (v, vor) => { const n = Number(v); return Number.isFinite(n) ? Math.round(Math.min(100, Math.max(0, n))) : vor; };

// Eingabe aus der Verwaltung → gespeicherte Form: nur bekannte ids, gültige Dateinamen (höchstens 12), Lautstärke 0–100; fehlende Teile kommen aus `alt`.
// Gespeichert wird nur, was von der Vorgabe abweicht (sonst wirkt eine spätere Änderung der Vorgabe nicht).
export function bereinigeToene(neu, alt) {
  const aus = {};
  for (const id of TON_IDS) {
    const n = neu && typeof neu === 'object' ? neu[id] : undefined, a = alt && typeof alt === 'object' ? alt[id] : undefined;
    if (n === null) continue;   // null = diesen Ton auf die Vorgabe zurücksetzen
    const v = TON_VORGABE[id] ?? { dateien: [], laut: 60 };
    const quelle = n && typeof n === 'object' ? n : a && typeof a === 'object' ? a : null;
    if (!quelle) continue;
    const dateien = Array.isArray(quelle.dateien) ? [...new Set(quelle.dateien.filter(istDatei))].slice(0, 12) : v.dateien;
    const laut = prozent(quelle.laut, v.laut);
    if (laut !== v.laut || dateien.join('|') !== v.dateien.join('|')) aus[id] = { dateien, laut };
  }
  return aus;
}
export function bereinigeMusikLevel(neu, alt, levelIds) {
  const aus = {};
  for (const id of levelIds) {
    if (neu && typeof neu === 'object' && neu[id] === null) continue;   // null = Vorgabe des Levels
    const q = neu && typeof neu === 'object' && Array.isArray(neu[id]) ? neu[id] : alt && typeof alt === 'object' && Array.isArray(alt[id]) ? alt[id] : null;
    if (q) aus[id] = [...new Set(q.filter(istDatei))].slice(0, 12);
  }
  return aus;
}

// Zuordnung für den Client: Vorgabe + Änderungen, aber nur Dateien, die es wirklich gibt (`vorhanden` = Dateinamen mit Endung).
// Töne ohne vorhandene Datei fehlen im Ergebnis → der Client nimmt den erzeugten Rückfallton. Reihenfolge der Dateien bleibt.
export function toeneZuordnen(aenderungen, vorhanden) {
  const da = new Set([...(vorhanden ?? []), ...MITGELIEFERT]), aus = {};
  for (const id of TON_IDS) {
    const q = aenderungen?.[id] ?? TON_VORGABE[id]; if (!q) continue;
    const dateien = (q.dateien ?? []).map(d => (!da.has(d) && /\.wav$/.test(d) && da.has(d.slice(0, -4) + '.ogg') ? d.slice(0, -4) + '.ogg' : d)).filter(d => da.has(d));   // 0.99.72 mitgelieferte WAV wurden OGG: alte Zuordnungen umdeuten
    if (dateien.length) aus[id] = { dateien, laut: q.laut };
  }
  return aus;
}
// Musikliste eines Levels (vorhandene Dateien); leer gewählt = Vorgabe des Levels, dann `startmusik`
export function musikFuerLevel(levelId, musikLevel, aenderungen, vorhanden) {
  const da = new Set(vorhanden ?? []), pick = l => (l ?? []).filter(d => da.has(d));
  const eigene = pick(musikLevel?.[levelId]); if (eigene.length) return eigene;
  const vor = pick(MUSIK_LEVEL_VORGABE[levelId]); if (vor.length) return vor;
  return pick((aenderungen?.startmusik ?? TON_VORGABE.startmusik).dateien);
}

// Live-Radio: nur https-Adressen (die Geräte holen den Stream selbst beim Sender). durchsage = alle … Minuten Eilmeldung (0 = aus).
// an = Live-Sender statt der Datei „autoradio“; autoradioAn und ansagenAn schalten das Autoradio bzw. die Eilmeldungen ganz ab (unabhängig voneinander).
export const RADIO_VORGABE = { an: false, url: '', name: '', laut: 60, vorlauf: 30, durchsage: 4, autoradioAn: true, ansagenAn: true };
export function bereinigeRadio(neu, alt) {
  const n = neu && typeof neu === 'object' ? neu : {}, a = alt && typeof alt === 'object' ? alt : {}, v = RADIO_VORGABE;
  const url = typeof (n.url ?? a.url) === 'string' ? String(n.url ?? a.url).trim().slice(0, 500) : '';
  const zahl = (k, min, max) => { const x = Number(n[k] ?? a[k]); return Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : v[k]; };
  const schalter = k => (typeof n[k] === 'boolean' ? n[k] : typeof a[k] === 'boolean' ? a[k] : v[k]);
  return {
    an: schalter('an'), autoradioAn: schalter('autoradioAn'), ansagenAn: schalter('ansagenAn'),
    url: url.startsWith('https://') ? url : '', name: String(n.name ?? a.name ?? '').slice(0, 60),
    laut: Math.round(zahl('laut', 0, 100)), vorlauf: Math.round(zahl('vorlauf', 0, 120)), durchsage: Math.round(zahl('durchsage', 0, 30)),
  };
}

// Anzeigenamen der Tondateien (Verwaltung: Listen, Auswahl, Hörprobe). Schlüssel = Dateiname im Asset-Ordner bzw. client/toene/.
// Der Dateiname selbst wird in der Verwaltung nirgends gezeigt. Namen aus Dateiname, Zweck (TON_VORGABE) und Länge (Frames gezählt, auf 0,1 s);
// „Kopie“ = Datei mit gleichem Inhalt wie eine andere. Der Betreiber kann jeden Namen ändern (Einstellung tonNamen, überlebt Neustart).
export const TON_DATEI_NAMEN = {
  'alex-morgan-car-car-music-545487.mp3': 'Autoradio-Musik (18,8 s)',
  'alexis_gaming_cam-radio-338296.mp3': 'Radio-Knacken, kurz (0,4 s)',
  'alice_soundz-zombie-sound-224167.mp3': 'Zombie-Laute, lang (30,1 s)',
  'bombinsound-relaxing-romantic-chill-version-7-devil-eyes-632524.mp3': 'Chill-Musik „Devil Eyes“ (29,7 s)',
  'digitalstore07-new-message-alert-430414.mp3': 'Nachrichtenton (1,1 s)',
  'dragon-studio-dog-bark-382732.mp3': 'Hundebellen 1 (0,3 s)',
  'dragon-studio-free-dog-bark-419014.mp3': 'Hundebellen 2 (0,8 s)',
  'dragon-studio-door-opening-454242.mp3': 'Tür öffnet sich 1 (1,8 s)',
  'dragon-studio-open-door-stock-sfx-454246.mp3': 'Tür öffnet sich 2 (2,5 s)',
  'soundreality-opening-door-411632.mp3': 'Tür öffnet sich 3 (2,0 s)',
  'dragon-studio-door-slam-478362.mp3': 'Türschlag (2,2 s)',
  'dragon-studio-female-zombie-screams-324744.mp3': 'Zombie-Schreie weiblich (32,3 s)',
  'dragon-studio-woman-screaming-sfx-screaming-sound-effect-320169.mp3': 'Frauenschrei (8,2 s)',
  'dragon-studio-zombie-dying-sound-357974.mp3': 'Zombie stirbt (8,2 s)',
  'dragon-studio-zombie-scream-324752.mp3': 'Zombie-Schrei (8,2 s)',
  'dragon-studio-zombie-screech-sound-effect-312865.mp3': 'Zombie-Kreischen (8,2 s)',
  'dragon-studio-zombie-sound-357975.mp3': 'Zombie-Stöhnen 1 (8,2 s)',
  'dragon-studio-zombie-sound-2-357976.mp3': 'Zombie-Stöhnen 2 (8,2 s)',
  'dragon-studio-zombie-sfx-450450.mp3': 'Zombie-Stöhnen 3 (4,0 s)',
  'durst-frau.mp3': 'Durst, Heldin (4,1 s)',
  'durst-mann.mp3': 'Durst, Held (3,9 s)',
  'truhe_leer_schublade.ogg': 'Behälter leer, Schublade (0,9 s)', 'durst_frau.ogg': 'Durst, Heldin (neu)', 'durst_mann.ogg': 'Durst, Held (neu)',
  'eilmeldung_allgemein.mp3': 'Eilmeldung allgemein (18,7 s)',
  'eilmeldung_allgemein_en.mp3': 'Eilmeldung allgemein, englisch (18,4 s)',
  'eilmeldung_geretsried_frau.mp3': 'Eilmeldung Geretsried, Sprecherin (20,3 s)',
  'eilmeldung_geretsried_mann.mp3': 'Eilmeldung Geretsried, Sprecher (20,4 s)',
  'flutie8211-gun-shot-and-echo-549910.mp3': 'Schuss mit Hall (5,1 s)',
  'schuss_schrot.mp3': 'Schrotschuss (5,0 s)',
  'franzian-deo-apocalypse-469581.mp3': 'Musik „Apocalypse“ (45,6 s)',
  'freesound_community-12-gauge-shell-drop-47604.mp3': 'Hülse fällt, Schrotflinte (2,7 s)',
  'freesound_community-monster-zombie-scream-105972.mp3': 'Monster-Zombie-Schrei (1,4 s)',
  'freesound_community-samsung-whistle-soundalike-105086.mp3': 'Pfeifton (1,0 s)',
  'freesound_community-wasser-kleiner-bach4-31822.mp3': 'Kleiner Bach (47,3 s)',
  'freesound_community-zombie-horde-87204.mp3': 'Zombie-Horde (3,2 s)',
  'gearpile-explosion-3-386885.mp3': 'Explosion (3,0 s)',
  'geoffharvey-infestation-382980.mp3': 'Musik „Infestation“ (59,0 s)',
  'gewehr-schuss.mp3': 'Gewehrschuss (2,0 s)',
  'schuss_gewehr.mp3': 'Gewehrschuss, Kopie (2,0 s)',
  'hilferufe.mp3': 'Hilferufe (3,4 s)',
  'hriday-talur-dominion-ccby3.mp3': 'Musik „Dominion“ (250,3 s)',
  'klingelton1.mp3': 'Klingelton (2,1 s)',
  'krankenwagen.mp3': 'Martinshorn, Krankenwagen (8,9 s)',
  'maittre-overdrive-ccby3.mp3': 'Musik „Overdrive“ (176,1 s)',
  'melbeebelbee-gun-full-reload-384507.mp3': 'Waffe nachladen (1,1 s)',
  'mrfriends-pistol-shot-233473.mp3': 'Pistolenschuss 1 (1,7 s)',
  'universfield-gunshot-352466.mp3': 'Pistolenschuss 2 (1,1 s)',
  'schuss_pistole.mp3': 'Pistolenschuss, Kopie (1,7 s)',
  'olenchic-alarm-110066.mp3': 'Alarm (19,0 s)',
  'phatphrogstudio-zombie-voice-growl-477834.mp3': 'Zombie-Knurren (2,2 s)',
  'pink_sound-illusion-drill-hip-hop-background-music-for-video-34-second-580219.mp3': 'Hip-Hop-Hintergrundmusik (34,6 s)',
  'rsf_studios-car-crash-swerving-and-crash-592672.mp3': 'Autounfall (5,1 s)',
  'soldat_halt_stehen_bleiben.wav': 'Soldat: „Halt, stehen bleiben“ (1,6 s)',
  'soldat_keine_bewegung.wav': 'Soldat: „Keine Bewegung“ (1,7 s)',
  'son_duquotidient-message-envoye-iphone-apple-391098.mp3': 'Nachricht gesendet, iPhone (0,5 s)',
  'stadt-ferne-autos.mp3': 'Stadt, ferne Autos (30,0 s)',
  'tanweraman-car-pass-by-337871.mp3': 'Auto fährt vorbei (3,5 s)',
  'truhe_leer.mp3': 'Behälter leer (2,7 s)',
  'twowingbeats-hiding-from-zombies-soundtrack-236663.mp3': 'Musik „Hiding from Zombies“ (158,5 s)',
  'u_3rdmeaw7un-tank-track-ratteling-197409.mp3': 'Panzerketten rasseln (5,0 s)',
  'vilches86-zombie-15965.mp3': 'Zombie-Stimme (5,5 s)',
  'wasser-schnell.mp3': 'Wasser, schnell fließend (15,3 s)',
  'zombie-horde-growls-and-snarls-7c0b158d.mp3': 'Zombie-Horde, Knurren und Fauchen (32,1 s)',
  // mitgeliefert: Stimmen (0.51.9, Piper mit CC0-Stimmen)
  ...Object.fromEntries(SAETZE.filter(t => !t.nurEigen).flatMap(t => (t.art === 'soldat' ? [['soldat', 'Soldat']] : [['m', 'Mann'], ['w', 'Frau']]).map(([st, wer]) => [`stimme_${t.id}_${st}.ogg`, `${wer}: „${t.text}“`]))),
  'stimme_handgranate_soldat.ogg': 'Ruf „Handgranate!“ (0,9 s)', 'stimme_deckung_soldat.ogg': 'Ruf „Deckung!“ (0,6 s)',
  'en_stimme_handgranate_soldat.ogg': 'Ruf „Grenade!“, englisch (0,6 s)', 'en_stimme_deckung_soldat.ogg': 'Ruf „Take cover!“, englisch (0,8 s)',
  'schmerz_treffer_1.ogg': 'Getroffen, Aufschrei (0,6 s, Michel Baradari, CC BY 3.0)', 'schmerz_treffer_2.ogg': 'Getroffen, kurzer Schrei (0,5 s, qubodup, CC0)',
  'schmerz_tod_1.ogg': 'Sterbelaut, Stöhnen (1,0 s, HaelDB, CC0)', 'schmerz_tod_2.ogg': 'Sterbelaut, kurz (0,5 s, HaelDB, CC0)', 'schmerz_tod_3.ogg': 'Sterbelaut, Röcheln (0,7 s, mieki256, CC0)',
  'schmerz_verletzt.mp3': 'Verwundeter stöhnt (2,0 s, Badre-Eddine, CC0)',
  'explosion_knall.ogg': 'Explosion, Knall (1,2 s, qubodup, CC0)', 'explosion_dumpf.ogg': 'Explosion, dumpf und fern (5,1 s, NenadSimic, CC0)',
  // mitgeliefert (client/toene/, Kenney „Impact Sounds“, CC0; Schritte seit 9.12.: Fantozzi/GboxMikeFozzy, CC0, siehe CREDITS.md)
  'footstep_concrete_000.ogg': 'Schritt Beton 1 (0,3 s)', 'footstep_concrete_001.ogg': 'Schritt Beton 2 (0,3 s)', 'footstep_concrete_002.ogg': 'Schritt Beton 3 (0,3 s)', 'footstep_concrete_003.ogg': 'Schritt Beton 4 (0,3 s)', 'footstep_concrete_004.ogg': 'Schritt Beton 5 (0,3 s)',
  'footstep_grass_000.ogg': 'Schritt Gras 1 (0,3 s)', 'footstep_grass_001.ogg': 'Schritt Gras 2 (0,3 s)', 'footstep_grass_002.ogg': 'Schritt Gras 3 (0,3 s)', 'footstep_grass_003.ogg': 'Schritt Gras 4 (0,3 s)', 'footstep_grass_004.ogg': 'Schritt Gras 5 (0,3 s)',
  'footstep_snow_000.ogg': 'Schritt Schnee 1 (0,3 s)', 'footstep_snow_001.ogg': 'Schritt Schnee 2 (0,3 s)', 'footstep_snow_002.ogg': 'Schritt Schnee 3 (0,3 s)', 'footstep_snow_003.ogg': 'Schritt Schnee 4 (0,3 s)', 'footstep_snow_004.ogg': 'Schritt Schnee 5 (0,3 s)',
  ...Object.fromEntries([1, 2, 3, 4, 5].flatMap(i => [[`impactWood_heavy_00${i - 1}.ogg`, `Holzschlag schwer ${i} (0,3 s)`], [`impactPlank_medium_00${i - 1}.ogg`, `Brettschlag ${i} (0,8 s)`], [`impactGlass_heavy_00${i - 1}.ogg`, `Glasschlag ${i} (${['0,2', '0,4', '0,3', '0,2', '0,4'][i - 1]} s)`]])),
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [[`schritt_asphalt_${i}.ogg`, `Schritt Asphalt ${i + 1} (${i === 3 || i === 4 || i === 9 ? 'Leder' : 'Stoff'})`], [`schritt_kies_${i}.ogg`, `Schritt Kies ${i + 1}`], [`schritt_gras_${i}.ogg`, `Schritt Gras ${i + 1} (Foley)`]]).flat()),
  ...Object.fromEntries(Array.from({ length: 10 }, (_, i) => [`schritt_schlamm_${i}.ogg`, `Schritt Schlamm ${i + 1} (CC0)`])), ...Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`schritt_wasser_${i}.ogg`, `Schritt Wasser ${i + 1} (CC BY 3.0)`])),
  'schritt_laub.ogg': 'Schritt Laub (0,3 s, TinyWorlds, CC0)', 'schritt_metall.ogg': 'Schritt Metall (0,2 s, HaelDB, CC0)',
  'footstep_wood_000.ogg': 'Schritt Holz 1 (0,3 s)', 'footstep_wood_001.ogg': 'Schritt Holz 2 (0,3 s)', 'footstep_wood_002.ogg': 'Schritt Holz 3 (0,3 s)', 'footstep_wood_003.ogg': 'Schritt Holz 4 (0,3 s)', 'footstep_wood_004.ogg': 'Schritt Holz 5 (0,3 s)',
};
export const TON_NAME_MAX = 60;
// Ersatz für unbekannte Dateien (neu hinzugekommen): Dateiname ohne Endung, Trennzeichen zu Leerzeichen, erster Buchstabe groß
export function namenAusDatei(d) {
  const s = String(d).replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : 'Ton';
}
// Eingabe eines Anzeigenamens: HTML-Reste und Steuerzeichen raus, Leerraum zusammenziehen, höchstens TON_NAME_MAX Zeichen; leer = null
export function bereinigeTonName(s) {
  if (typeof s !== 'string') return null;
  const t = s.replace(/<[^>]*>/g, '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, TON_NAME_MAX);
  return t || null;
}
// Anzeigename einer Datei: Änderung des Betreibers, sonst Tabelle, sonst aus dem Dateinamen
export const tonDateiName = (d, eigene = {}) => bereinigeTonName(eigene?.[d]) ?? TON_DATEI_NAMEN[d] ?? namenAusDatei(d);
// Gespeichert werden nur Änderungen: { datei: name }; null oder leer = Vorgabe zurück. Nur gültige Dateinamen (wie DATEI_RE), höchstens 500.
export function bereinigeTonNamen(neu, alt) {
  const aus = {};
  const eintrag = (d, n) => { if (istDatei(d)) { const t = bereinigeTonName(n); if (t) aus[d] = t; } };
  if (alt && typeof alt === 'object') for (const [d, n] of Object.entries(alt)) eintrag(d, n);
  if (neu && typeof neu === 'object') for (const [d, n] of Object.entries(neu)) {
    if (n === null || n === '') delete aus[d]; else eintrag(d, n);
  }
  return Object.fromEntries(Object.entries(aus).slice(0, 500));
}
// Anzeigenamen für die Verwaltung: alle vorhandenen Dateien, mitgelieferte, Vorgaben und alle in den Einstellungen genannten
export function tonNamenFuerAnzeige(vorhanden, werte = {}) {
  const alle = new Set([...(vorhanden ?? []), ...MITGELIEFERT, ...Object.values(TON_VORGABE).flatMap(v => v.dateien), ...Object.values(MUSIK_LEVEL_VORGABE).flat(),
    ...Object.values(werte.toene ?? {}).flatMap(t => t?.dateien ?? []), ...Object.values(werte.musikLevel ?? {}).flat()]);
  return Object.fromEntries([...alle].map(d => [d, tonDateiName(d, werte.tonNamen)]));
}
