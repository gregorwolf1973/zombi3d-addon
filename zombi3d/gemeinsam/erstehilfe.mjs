// Ausbildung Schritt 2 (Gregor 11.12.2026, Plan zombi3d-quellen/plan-ausbildung.md): Station „Erste Hilfe“ am Schießstand. Server und Client teilen diese Datei:
// Handgriffe, Fälle der vier Stufen, Ablauf und Bewertung (der Server rechnet, der Client zeigt), dazu die Aufstellung am Stand.
// Inhalt nach dem Wiki: ueberlebenshandbuch:de:k15_erste_hilfe (Ablauf, Seitenlage, Wiederbelebung, Blutungen, Schock, Verbrennungen – Stand ERC 2021),
// krisenvorsorge:lernunterlagen:uebersetzungen:tccc_fertigkeiten (Care Under Fire, MARCH) und …:erste_hilfe_zivilisten (Zonen, Tourniquet, Wundtamponade).
// Alle Texte selbst formuliert. Nur Handgriffe für Ersthelfer – keine ärztlichen Maßnahmen, nichts über öffentliche Ausbildungsunterlagen hinaus.
//
// Ein Fall: `folge` = Liste von Schritten, jeder Schritt eine Gruppe von Handgriffen, die in beliebiger Reihenfolge kommen dürfen (z. B. Notruf und Atmung prüfen).
// Ein Handgriff aus einem späteren Schritt = „zu früh“ (Fehler, zählt je Handgriff einmal, bleibt wählbar); einer, der nicht in den Fall gehört = falsch
// (Fehler mit Begründung, Knopf gesperrt). Handgriffe mit `mini` starten ein Minispiel (Takt der Herzdruckmassage, Halten beim Verband/Tourniquet).

export const EH_STUFEN = Object.freeze([
  { n: 1, name: 'Bürger', abzeichen: 'Bürger', kurz: 'Eigenschutz, Notruf 112, stabile Seitenlage, Wiederbelebung, Druckverband' },
  { n: 2, name: 'Helfer', abzeichen: 'Bronze', kurz: 'dazu Schock, Defibrillator (AED), Wundversorgung' },
  { n: 3, name: 'Soldat', abzeichen: 'Silber', kurz: 'Erst Deckung, Tourniquet, MARCH-Schema, Wundtamponade, Rettungsdecke' },
  { n: 4, name: 'Führer / Spezialist', abzeichen: 'Gold', kurz: 'mehrere Verwundete (Triage), Tourniquet-Kontrolle, Abtransport unter Drohnen, verzögerte Evakuierung' },
]);
export const EH = Object.freeze({
  faelle: 3,                                    // Fälle je Übung
  fehlerMax: 2,                                 // höchstens so viele Fehler insgesamt, sonst nicht bestanden
  zeit: { 1: 300, 2: 330, 3: 420, 4: 480 },     // s Bearbeitungszeit (nur während eines Falls; die Pause zwischen den Fällen zählt nicht)
  reichweite: 4,                                // m um die Tafel: Übung starten
  taktMin: 100, taktMax: 120, taktAnteil: 0.6,  // Herzdruckmassage: so viele Drücke müssen im Takt sein
  druecke: 30, zyklen: 2,                       // 30 : 2, zwei Durchgänge
  halten: { druckverband: 2.5, tourniquet: 3, tamponade: 3 },   // s Knopf halten
});

const K15 = 'ueberlebenshandbuch:de:k15_erste_hilfe', TCCC = 'krisenvorsorge:lernunterlagen:uebersetzungen:tccc_fertigkeiten', ZIVIL = 'krisenvorsorge:lernunterlagen:uebersetzungen:erste_hilfe_zivilisten';
const DROHNEN = 'krisenvorsorge:lernunterlagen:uebersetzungen:drohnen_verhalten';

// Handgriffe: t = Knopftext, falsch = warum er hier nicht hingehört (wenn der Fall nichts Eigenes sagt), mini = Minispiel, wirkt = Änderung an der Übungspuppe
// (p = Index der Puppe im Fall, sonst die erste; pose, verband, tq, decke, aed, seal, polster: siehe client/uebungspuppe.mjs)
export const GRIFFE = Object.freeze({
  umgebung: { t: 'Umgebung prüfen, Eigenschutz (Handschuhe)' },
  absichern: { t: 'Unfallstelle absichern (Warnweste, Warnblinker, Warndreieck)' },
  ansprechen: { t: 'Laut ansprechen, an den Schultern rütteln' },
  atmung: { t: 'Kopf überstrecken, Atmung prüfen (höchstens 10 s)' },
  notruf: { t: 'Um Hilfe rufen, Notruf 112 (lassen)' },
  notruf_aed: { t: 'Notruf 112 und AED holen lassen' },
  seitenlage: { t: 'Stabile Seitenlage', falsch: 'Die Seitenlage ist nur für Bewusstlose, die normal atmen.', wirkt: { pose: 'seite' } },
  hlw: { t: 'Herzdruckmassage 30 : 2', mini: 'takt', falsch: 'Herzdruckmassage nur, wenn jemand bewusstlos ist und nicht normal atmet.' },
  hlw_weiter: { t: 'Sofort weiter drücken (30 : 2)', mini: 'takt' },
  aed: { t: 'AED anschließen, Anweisungen folgen, Schock auslösen (niemand berührt ihn)', wirkt: { aed: true } },
  aed_warten: { t: 'Mit dem Drücken warten, bis der AED da ist', falsch: 'Jede Minute ohne Herzdruckmassage senkt die Überlebenschance – sofort drücken, der AED kommt dazu.' },
  abdruecken: { t: 'Sofort fest direkt auf die Wunde drücken' },
  druckverband: { t: 'Druckverband anlegen', mini: 'halten', dauer: EH.halten.druckverband, wirkt: { verband: true } },
  hochhalten: { t: 'Arm hochhalten statt drücken', falsch: 'Hochhalten stillt keine Blutung (ERC-Leitlinien). Fest direkt auf die Wunde drücken!' },
  nachsehen: { t: 'Kompresse immer wieder anheben und nachsehen', falsch: 'Nicht nachsehen – jedes Anheben reißt das Gerinnsel auf. Fest drücken und liegen lassen.' },
  hinlegen: { t: 'Hinlegen lassen', wirkt: { pose: 'ruecken' } },
  aufsetzen: { t: 'Aufsetzen und an die Wand lehnen', falsch: 'Bewusstlose oder Menschen im Schock nicht aufsetzen – sie gehören flach hin.' },
  wasser: { t: 'Etwas zu trinken geben', falsch: 'Nichts zu trinken geben: Wer bewusstlos wird oder operiert werden muss, kann daran ersticken.' },
  beine_hoch: { t: 'Beine leicht hochlagern (Schocklage)', falsch: 'Die Beine hoch nur beim Schock – und nicht bei Verletzungen an Kopf, Brust, Bauch oder Beinen.', wirkt: { pose: 'beine' } },
  zudecken: { t: 'Zudecken, beruhigen, nicht allein lassen', wirkt: { decke: true } },
  betreuen: { t: 'Beruhigen, nicht allein lassen, Atmung beobachten' },
  keimfrei: { t: 'Wunde keimfrei abdecken', wirkt: { verband: true } },
  umpolstern: { t: 'Fremdkörper stecken lassen und rundherum abpolstern', wirkt: { polster: true } },
  herausziehen: { t: 'Fremdkörper herausziehen', falsch: 'Steckende Fremdkörper nie herausziehen – sie verschließen oft das Gefäß, danach kann es stark bluten.' },
  salbe: { t: 'Salbe oder Puder auf die Wunde', falsch: 'Keine Salben, Puder oder Hausmittel auf Wunden – nur keimfrei abdecken.' },
  kuehlen: { t: 'Mit kühlem Leitungswasser (etwa 20 °C) kühlen' },
  eis: { t: 'Mit Eis kühlen', falsch: 'Kein Eis – es schädigt die Haut zusätzlich. Kühles Leitungswasser, etwa 20 °C.' },
  blasen: { t: 'Blasen aufstechen', falsch: 'Brandblasen nie öffnen – sie schützen vor Keimen.' },
  hausmittel: { t: 'Mehl, Öl oder Zahnpasta darauf', falsch: 'Keine Hausmittel auf Verbrennungen – sie verschmutzen die Wunde und halten die Hitze.' },
  // Stufe 3/4
  feuerkampf: { t: 'Erst Deckung nehmen und Feuer erwidern' },
  hinrennen: { t: 'Sofort zum Verwundeten rennen', falsch: 'Unter Feuer erst Deckung und Feuerüberlegenheit – wer ungedeckt hinrennt, wird selbst getroffen.' },
  tq: { t: 'Tourniquet hoch und fest anlegen, Uhrzeit notieren', mini: 'halten', dauer: EH.halten.tourniquet, wirkt: { tq: true }, falsch: 'Hier hilft kein Tourniquet.' },
  druckverband_feuer: { t: 'Unter Feuer einen Druckverband wickeln', falsch: 'Unter Feuer keine Zeit für Verbände: Tourniquet, dann raus aus dem Feuer.' },
  retten: { t: 'Verwundeten in Deckung ziehen', wirkt: { pose: 'ruecken' } },
  anweisen: { t: 'Zurufen: selbst Tourniquet anlegen und in Deckung kriechen' },
  ausziehen: { t: 'Unter Feuer Helm und Schutzweste abnehmen', falsch: 'Unter Feuer bleibt die Schutzausrüstung dran – erst in Deckung wird untersucht.' },
  sweep: { t: 'In Deckung: ganzen Körper nach Blutungen abtasten' },
  atemweg: { t: 'Atemwege prüfen und frei machen' },
  brust: { t: 'Brustkorb und Rücken absuchen (Atmung, Wunden)' },
  rettungsdecke: { t: 'Rettungsdecke, vor Auskühlen schützen', wirkt: { decke: true } },
  meldung: { t: 'Verwundung melden, Abtransport anfordern' },
  tq_lockern: { t: 'Tourniquet regelmäßig lockern', falsch: 'Ein Tourniquet wird nicht gelockert – das macht erst der Arzt. Sonst blutet es wieder.' },
  druck_sofort: { t: 'Sofort mit Faust oder Knie fest auf die Wunde drücken' },
  tamponade: { t: 'Wunde fest ausstopfen (Wundtamponade), 3 Minuten drücken', mini: 'halten', dauer: EH.halten.tamponade, wirkt: { polster: true } },
  locker_abdecken: { t: 'Wunde nur locker abdecken', falsch: 'Eine starke Blutung stillt man nicht mit lockerem Abdecken – fest drücken und ausstopfen.' },
  chestseal: { t: 'Ventilpflaster (Chest Seal) auf Ein- und Ausschuss kleben', wirkt: { seal: true } },
  sitzen_lassen: { t: 'Bei Bewusstsein sitzen lassen (Atmen fällt leichter)', wirkt: { pose: 'sitzen' } },
  brust_stopfen: { t: 'Brustwunde mit Kompressen ausstopfen', falsch: 'Brustkorbwunden nicht ausstopfen – luftdicht mit Ventilpflaster verschließen.' },
  flach_beine: { t: 'Flach hinlegen und Beine hoch', falsch: 'Bei Brustverletzung nicht flach mit Beinen hoch – das erschwert das Atmen. Sitzend oder Seitenlage.' },
  // Stufe 4 (mehrere Verwundete: Puppe A = 0, B = 1, C = 2)
  sichern: { t: 'Lage beurteilen: Deckung, Gefahr weiterer Einschläge' },
  triage: { t: 'Alle Verwundeten kurz sichten und einteilen (Triage)' },
  b_tq: { t: 'B: Tourniquet hoch und fest am Oberarm', mini: 'halten', dauer: EH.halten.tourniquet, wirkt: { p: 1, tq: true } },
  b_seite: { t: 'B: Atemweg frei, stabile Seitenlage', wirkt: { p: 1, pose: 'seite' } },
  c_selbst: { t: 'C: selbst verbinden lassen, B mit überwachen' },
  a_kontrolle: { t: 'A: Tourniquet kontrollieren (fest? Uhrzeit vermerkt?)' },
  a_zuerst: { t: 'Zuerst A – er schreit am lautesten', falsch: 'Wer schreit, atmet. Der Stille mit der starken Blutung ist zuerst dran.' },
  a_lockern: { t: 'A: Tourniquet lockern, damit das Bein durchblutet wird', falsch: 'Ein Tourniquet wird nicht gelockert – das macht erst der Arzt.' },
  der_reihe: { t: 'Einen nach dem anderen komplett versorgen', falsch: 'Bei mehreren Verwundeten erst sichten, dann das Lebensbedrohliche bei allen zuerst.' },
  tq_kontrolle: { t: 'Tourniquet nachkontrollieren: Blutung steht? Uhrzeit vermerkt?' },
  karte: { t: 'Verwundetenkarte ausfüllen und am Verwundeten befestigen' },
  gedeckt_warten: { t: 'Gedeckt warten, Drohnenlage beobachten und melden' },
  weg_gedeckt: { t: 'Abtransport auf gedecktem Weg, in Sprüngen, mit Sicherung' },
  uebergabe: { t: 'Übergabe: was passiert ist, wann, welche Maßnahmen' },
  offen_fahren: { t: 'Sofort mit dem Fahrzeug über die freie Wiese', falsch: 'Drohnen sehen und treffen Fahrzeuge im offenen Gelände – gedeckt bleiben und Wege mit Deckung nehmen.' },
  tq_ab: { t: 'Tourniquet abnehmen – es blutet ja nicht mehr', falsch: 'Das Tourniquet bleibt dran, bis ein Arzt übernimmt – es blutet nur nicht, WEIL es sitzt.' },
  dauerfunk: { t: 'Ununterbrochen funken, bis jemand antwortet', falsch: 'Langes Funken kann geortet werden. Kurz, vorbereitet, dann Funkstille.' },
  isolieren: { t: 'Vom kalten Boden auf eine trockene, isolierende Unterlage' },
  ueberwachen: { t: 'Regelmäßig prüfen und aufschreiben: Atmung, Bewusstsein, Verbände' },
  allein: { t: 'Ihn allein lassen und Hilfe holen', falsch: 'Ein schwer Verwundeter wird nie allein gelassen – einer bleibt und überwacht.' },
  sofort_los: { t: 'Trotz Drohnen sofort bei Tageslicht losgehen', falsch: 'Wer bei Tageslicht unter Drohnen ins Freie geht, gefährdet alle. Gedeckt versorgen, bei Dunkelheit verlegen.' },
  // ---- 12.12.: neue Fälle (je Stufe 8)
  // Stufe 1: Verschlucken, Krampfanfall, Schlaganfall, Herzinfarkt
  rueckenschlaege: { t: 'Nach vorn beugen, fünfmal kräftig zwischen die Schulterblätter schlagen' },
  oberbauch: { t: 'Fünf Oberbauchkompressionen (Heimlich-Handgriff)' },
  finger_mund: { t: 'Blind mit dem Finger im Mund nach dem Bissen fischen', falsch: 'Nicht blind mit dem Finger im Mund fischen.' },
  zeit_messen: { t: 'Ruhe bewahren, Zeit messen' },
  schuetzen: { t: 'Gegenstände wegräumen, Kopf weich polstern' },
  festhalten: { t: 'Festhalten, damit er sich nicht verletzt', falsch: 'Einen Krampfanfall hält man nicht fest. Schützen: Gegenstände wegräumen, Kopf weich polstern.' },
  zaehne: { t: 'Etwas zwischen die Zähne schieben', falsch: 'Nichts zwischen die Zähne schieben.' },
  fast: { t: 'Schlaganfall-Test: Gesicht, Arm und Sprache prüfen' },
  zeit_notieren: { t: 'Uhrzeit des Beginns merken' },
  oberkoerper: { t: 'Oberkörper leicht erhöht lagern', wirkt: { pose: 'sitzen' } },
  tablette: { t: 'Eine Schmerztablette geben', falsch: 'Keine Medikamente auf eigene Faust geben.' },
  abwarten: { t: 'Abwarten, ob es von selbst wieder vergeht', falsch: 'Nicht abwarten: Bei diesen Zeichen zählt jede Minute – sofort 112.' },
  kleidung_oeffnen: { t: 'Beengende Kleidung öffnen' },
  selbst_fahren: { t: 'Ihn selbst schnell ins Krankenhaus fahren', falsch: 'Nicht selbst ins Krankenhaus fahren – sofort 112 rufen.' },
  // Stufe 2: Unterzuckerung, Knochenbruch, Kopfverletzung, Allergie
  zucker: { t: 'Traubenzucker oder gezuckerten Saft geben' },
  nach_viertelstunde: { t: 'Nach etwa 15 Minuten Besserung prüfen, danach etwas essen lassen' },
  light: { t: 'Eine Light-Limonade geben', falsch: 'Keine Light-Produkte – gebraucht wird echter Zucker.' },
  nichts_geben: { t: 'Nichts geben und auf den Rettungsdienst warten', falsch: 'Im Zweifel lieber Zucker geben – eine Überzuckerung ist weniger gefährlich als eine unbehandelte Unterzuckerung.' },
  ruhigstellen: { t: 'In der vorgefundenen Lage ruhigstellen (Polster, Decken, Dreiecktuch)' },
  einrenken: { t: 'Den Knochen einrenken und zurückschieben', falsch: 'Nicht einrenken, Knochen nicht zurückschieben.' },
  durchbewegen: { t: 'Aufstehen lassen und ausprobieren, ob es noch geht', falsch: 'Verletzte nicht unnötig bewegen – in der vorgefundenen Lage ruhigstellen.' },
  tuch_druck: { t: 'Sauberes Tuch auf die blutende Stelle drücken (nicht auf eine eingedrückte Stelle)' },
  weiterarbeiten: { t: 'Aufstehen und weiterarbeiten lassen', falsch: 'Nach Bewusstlosigkeit, Erbrechen und Verwirrtheit: Ruhe, keine Anstrengung, sofort 112.' },
  autoinjektor: { t: 'Adrenalin-Autoinjektor in den äußeren Oberschenkel spritzen' },
  zweite_dosis: { t: 'Nach etwa fünf Minuten ohne Besserung zweite Dosis in den anderen Oberschenkel' },
  injektor_arm: { t: 'Den Autoinjektor in den Oberarm spritzen', falsch: 'Der Autoinjektor gehört in den äußeren Oberschenkel, notfalls durch die Kleidung.' },
  // Stufe 3
  atmung_neu: { t: 'Atmung neu beurteilen: sehen, hören, fühlen' },
  pflaster_ab: { t: 'Das Pflaster wieder abnehmen', wirkt: { seal: false } },
  zweites_pflaster: { t: 'Ein zweites Pflaster darüberkleben', falsch: 'Wird es nach dem Pflaster schlechter, nimmt man es ab – man verstärkt es nicht.' },
  tq_neubewertung: { t: 'Neu prüfen: Blutung und Puls unterhalb des Tourniquets' },
  tq_weiterdrehen: { t: 'Knebel weiterdrehen, bis Blutung und Puls weg sind' },
  knebel_sichern: { t: 'Knebel unter der Halteklammer und dem Sicherungsband sichern' },
  zweites_unten: { t: 'Zweites Tourniquet unterhalb des ersten anlegen', falsch: 'Ein zweites Tourniquet kommt direkt oberhalb des ersten, nicht darunter.' },
  // Stufe 4
  gruppe_warnen: { t: 'Alle in der Gruppe über die Gefahr informieren' },
  aussteigen: { t: 'Anhalten, aussteigen, sofort Schutz suchen' },
  verteilen: { t: 'Die Gruppe geht in verschiedene Richtungen auseinander' },
  warten_zehn: { t: 'Mindestens zehn Minuten warten, Umgebung beobachten' },
  unters_auto: { t: 'Mit dem Verwundeten unter das Fahrzeug kriechen', falsch: 'Niemals unter Fahrzeugen verstecken – sie bieten keinen Schutz und können selbst Ziele sein.' },
  im_auto: { t: 'Im Fahrzeug bleiben und weiterfahren', falsch: 'Das Auto schützt nicht! Anhalten, aussteigen, Schutz suchen.' },
  gleich_los: { t: 'Gleich nach dem Einschlag aufstehen und weiterfahren', falsch: 'Nach einer Explosion mindestens zehn Minuten warten, bis keine Gefahr mehr besteht.' },
  kopf_pruefen: { t: 'Auf Zeichen einer Kopfverletzung achten: Bewusstsein, Kopfschmerz, Erbrechen, Sehen' },
  kopf_melden: { t: 'Dem Sanitäter melden: wie gefunden, wie bei Bewusstsein, welche Beschwerden' },
  kopf_ignorieren: { t: 'Das ist nur ein Brummschädel – nicht melden', falsch: 'Anzeichen einer Kopfverletzung werden dem medizinischen Personal gemeldet.' },
  a_tq: { t: 'A: Tourniquet hoch und fest am Oberschenkel', mini: 'halten', dauer: EH.halten.tourniquet, wirkt: { p: 0, tq: true } },
  b_pflaster: { t: 'B: Ventilpflaster auf Ein- und Ausschuss', wirkt: { p: 1, seal: true } },
  c_abdruecken: { t: 'C: Wunde selbst abdrücken lassen, mit beobachten' },
  b_zuerst: { t: 'Zuerst B – es zischt so laut', falsch: 'Erst die massive Blutung stoppen, dann Atemwege und Atmung – so die Reihenfolge nach MARCH. A blutet stark.' },
  nasse_kleidung: { t: 'Nasse Kleidung entfernen, trockene am Körper lassen' },
  reiben: { t: 'Kräftig abreiben und massieren, damit ihm warm wird', falsch: 'Nicht reiben und nicht massieren – kaltes Blut aus Armen und Beinen kann das Herz gefährden.' },
  schnaps: { t: 'Einen Schluck Schnaps zum Aufwärmen geben', falsch: 'Kein Alkohol – höchstens warme, gesüßte Getränke.' },
  herumlaufen: { t: 'Ihn aufstehen und herumlaufen lassen, damit ihm warm wird', falsch: 'Unterkühlte nicht aktiv bewegen, sondern vorsichtig und waagerecht lagern.' },
  schockzeichen: { t: 'Schockzeichen prüfen: Atmung, Bewusstsein, Haut' },
});

// Puppen: wunde = Stelle (client/uebungspuppe.mjs WUNDEN), pose = Anfangslage, blutet = Blutlache wächst, bis versorgt (verband/tq/polster)
export const FAELLE = Object.freeze([
  // ---- Stufe 1: Bürger
  { id: 'b_seitenlage', stufe: 1, titel: 'Reglos auf dem Gehweg', lage: 'Ein älterer Mann liegt reglos auf dem Gehweg. Kein Verkehr, keine Gefahr in Sicht. Du bist zuerst da.',
    folge: [['umgebung'], ['ansprechen'], ['notruf', 'atmung'], ['seitenlage'], ['zudecken']], ablenker: ['hlw', 'aufsetzen', 'wasser'],
    befund: { ansprechen: 'Er reagiert nicht.', atmung: 'Er atmet normal: Der Brustkorb hebt und senkt sich regelmäßig.' },
    puppen: [{ pose: 'ruecken' }], seite: K15, anker: 'bewusstlos_atmet_normal', merke: 'Bewusstlos und atmet normal → stabile Seitenlage, zudecken, Atmung immer wieder prüfen.' },
  { id: 'b_unfall', stufe: 1, titel: 'Radfahrer auf der Landstraße', lage: 'Nach einem Sturz liegt ein Radfahrer reglos auf der Landstraße. Autos fahren vorbei.',
    folge: [['absichern'], ['ansprechen'], ['notruf', 'atmung'], ['seitenlage'], ['zudecken']], ablenker: ['hlw', 'aufsetzen', 'wasser'],
    befund: { ansprechen: 'Keine Reaktion.', atmung: 'Er atmet normal.' }, falsch: {},
    puppen: [{ pose: 'ruecken' }], seite: K15, anker: 'der_ablauf', merke: 'Erst die Unfallstelle absichern – sonst wirst du selbst zum Opfer.' },
  { id: 'b_hlw', stufe: 1, titel: 'Zusammengebrochen im Park', lage: 'Ein Mann bricht im Park zusammen und bleibt liegen. Andere Spaziergänger sind in der Nähe.',
    folge: [['umgebung'], ['ansprechen'], ['notruf', 'atmung'], ['hlw']], ablenker: ['seitenlage', 'beine_hoch', 'wasser'],
    befund: { ansprechen: 'Er reagiert nicht.', atmung: 'Keine normale Atmung – nur seltene, schnappende Atemzüge (Schnappatmung). Kreislaufstillstand!' },
    falsch: { seitenlage: 'Schnappatmung ist keine normale Atmung – sofort Herzdruckmassage, keine Seitenlage.' },
    puppen: [{ pose: 'ruecken' }], seite: K15, anker: 'bewusstlos_atmet_nicht_normal', merke: 'Keine normale Atmung → sofort drücken: 5–6 cm tief, 100–120 pro Minute, 30 : 2.' },
  { id: 'b_blutung', stufe: 1, titel: 'Schnitt mit der Flex', lage: 'Ein Handwerker hat sich mit der Flex tief in den Unterarm geschnitten. Er sitzt auf dem Boden, es blutet stark. Die Maschine ist aus.',
    folge: [['umgebung'], ['abdruecken'], ['notruf', 'hinlegen'], ['druckverband'], ['zudecken']], ablenker: ['hochhalten', 'nachsehen', 'wasser'],
    befund: {}, puppen: [{ pose: 'sitzen', wunde: 'unterarm_l', blutet: true }], seite: K15, anker: 'starke_blutungen',
    merke: 'Starke Blutung → sofort fest drücken, dann Druckverband. Hochhalten stillt nicht.' },
  // ---- Stufe 2: Helfer (Bronze)
  { id: 'h_aed', stufe: 2, titel: 'Im Sportheim', lage: 'Im Sportheim bricht ein Spieler zusammen. Ein Mannschaftskollege steht neben dir, an der Wand hängt ein Defibrillator (AED).',
    folge: [['umgebung'], ['ansprechen'], ['notruf_aed', 'atmung'], ['hlw'], ['aed'], ['hlw_weiter']], ablenker: ['seitenlage', 'aed_warten', 'beine_hoch'],
    befund: { ansprechen: 'Keine Reaktion.', atmung: 'Er atmet nicht normal.', aed: 'Der AED sagt: „Schock empfohlen“ – Schock ausgelöst. „Beginnen Sie sofort mit der Herzdruckmassage.“' },
    puppen: [{ pose: 'ruecken' }], seite: K15, anker: 'bewusstlos_atmet_nicht_normal', merke: 'Drücken, bis der AED klebt; nach dem Schock sofort weiterdrücken.' },
  { id: 'h_schock', stufe: 2, titel: 'Nach starkem Blutverlust', lage: 'Eine Frau hat viel Blut verloren; der Druckverband am Unterarm hält. Sie sitzt, ist blass, kalt, schweißig, unruhig, ihr Puls rast.',
    folge: [['notruf', 'hinlegen'], ['beine_hoch'], ['zudecken']], ablenker: ['wasser', 'aufsetzen', 'hlw'],
    befund: {}, puppen: [{ pose: 'sitzen', wunde: 'unterarm_l', verband: true, frau: true }], seite: K15, anker: 'schock',
    merke: 'Schock: hinlegen, Beine leicht hoch, zudecken, beruhigen, nichts zu trinken, 112.' },
  { id: 'h_fremdkoerper', stufe: 2, titel: 'Splitter im Oberschenkel', lage: 'Beim Holzspalten ist ein langer Splitter in den Oberschenkel gefahren und steckt fest. Es blutet wenig, der Mann liegt.',
    folge: [['umgebung'], ['umpolstern'], ['keimfrei'], ['notruf', 'betreuen']], ablenker: ['herausziehen', 'salbe', 'beine_hoch'],
    befund: {}, puppen: [{ pose: 'ruecken', wunde: 'oberschenkel_r', splitter: true }], seite: K15, anker: '',
    merke: 'Steckende Fremdkörper bleiben drin, werden abgepolstert und keimfrei abgedeckt.' },
  { id: 'h_verbrennung', stufe: 2, titel: 'Heißes Fett', lage: 'Heißes Fett hat einem Mann den Unterarm verbrannt – größer als seine Handfläche, Blasen bilden sich.',
    folge: [['kuehlen'], ['notruf', 'keimfrei'], ['betreuen']], ablenker: ['eis', 'blasen', 'hausmittel'],
    befund: {}, puppen: [{ pose: 'sitzen', wunde: 'unterarm_l', brand: true }], seite: K15, anker: 'verbrennungen',
    merke: 'Verbrennung: kühles Wasser (etwa 20 °C), keimfrei abdecken, größer als die Handfläche → 112.' },
  // ---- Stufe 3: Soldat (Silber)
  { id: 's_beschuss', stufe: 3, titel: 'Getroffen unter Feuer', lage: 'Unter Feuer! Ein Kamerad ist am Oberschenkel getroffen und blutet stark – hellrot, spritzend. Der Feind schießt weiter.',
    folge: [['feuerkampf'], ['tq'], ['retten'], ['atemweg'], ['brust'], ['rettungsdecke'], ['meldung']], ablenker: ['hinrennen', 'druckverband_feuer', 'tq_lockern'],
    befund: { tq: 'Die Blutung steht. Uhrzeit auf das Tourniquet geschrieben.', atemweg: 'Er spricht – die Atemwege sind frei.', brust: 'Keine weiteren Wunden.' },
    puppen: [{ pose: 'ruecken', wunde: 'oberschenkel_r', blutet: true, tarn: true }], seite: TCCC, anker: '',
    merke: 'Unter Feuer: Deckung und Feuerkampf, Tourniquet, raus aus dem Feuer. In Deckung dann MARCH: Blutung, Atemwege, Atmung, Kreislauf, Wärme.' },
  { id: 's_selbsthilfe', stufe: 3, titel: 'Über offenes Gelände', lage: 'Unter Beschuss: Ein Kamerad 15 m vor dir ist am Arm getroffen. Er ist ansprechbar und kann sich bewegen. Zwischen euch liegt offenes Gelände.',
    folge: [['feuerkampf'], ['anweisen'], ['sweep'], ['rettungsdecke'], ['meldung']], ablenker: ['hinrennen', 'ausziehen', 'tq_lockern'],
    befund: { anweisen: 'Er legt sich selbst das Tourniquet an und kriecht zu dir in Deckung.', sweep: 'Keine weitere Blutung.' },
    wirkt: { anweisen: { tq: true, pose: 'ruecken' } },
    puppen: [{ pose: 'sitzen', wunde: 'oberarm_l', blutet: true, tarn: true }], seite: ZIVIL, anker: '',
    merke: 'Kann der Verwundete selbst handeln, leitet man ihn an – niemand läuft ungedeckt ins Feuer.' },
  { id: 's_leiste', stufe: 3, titel: 'Blutung in der Leiste', lage: 'Feuerpause, ihr seid in Deckung. Ein Kamerad blutet stark aus einer Wunde in der Leiste – dort hält kein Tourniquet.',
    folge: [['druck_sofort'], ['tamponade'], ['druckverband'], ['atemweg'], ['brust'], ['rettungsdecke'], ['meldung']], ablenker: ['tq', 'locker_abdecken', 'nachsehen'],
    befund: { tamponade: 'Die Blutung steht.', atemweg: 'Atemwege frei.', brust: 'Keine weiteren Wunden.' },
    falsch: { tq: 'In der Leiste, Achsel oder am Hals hält kein Tourniquet – dort wird ausgestopft (Wundtamponade).' },
    puppen: [{ pose: 'ruecken', wunde: 'leiste_r', blutet: true, tarn: true }], seite: TCCC, anker: '',
    merke: 'Wo kein Tourniquet geht (Leiste, Achsel, Hals): Wunde fest ausstopfen, 3 Minuten drücken, Druckverband darüber.' },
  { id: 's_brust', stufe: 3, titel: 'Durchschuss am Brustkorb', lage: 'In Deckung: Ein Kamerad hat einen Durchschuss am Brustkorb. Beim Einatmen zischt es aus der Wunde, er ringt nach Luft. Er ist wach.',
    folge: [['sweep'], ['atemweg'], ['chestseal'], ['sitzen_lassen'], ['rettungsdecke'], ['meldung']], ablenker: ['brust_stopfen', 'flach_beine', 'tq'],
    befund: { sweep: 'Keine starke Blutung an Armen und Beinen.', atemweg: 'Atemwege frei.' },
    falsch: { tq: 'Keine Blutung an Armen oder Beinen – hier braucht es kein Tourniquet.' },
    puppen: [{ pose: 'ruecken', wunde: 'brust_l', tarn: true }], seite: TCCC, anker: '',
    merke: 'Offene Brustkorbwunde: Ein- und Ausschuss mit Ventilpflaster verschließen, sitzend lagern, warm halten.' },
  // ---- Stufe 4: Führer / Spezialist (Gold)
  { id: 'g_triage', stufe: 4, titel: 'Drei Verwundete nach einem Einschlag', lage: 'Nach einem Einschlag: A schreit und hält sein Bein – ein Tourniquet sitzt, es blutet nicht. B liegt still und blutet stark aus dem Oberarm. C sitzt, hat Splitter in der Schulter und spricht klar.',
    folge: [['sichern'], ['triage'], ['b_tq'], ['b_seite'], ['c_selbst', 'a_kontrolle'], ['meldung']], ablenker: ['a_zuerst', 'a_lockern', 'der_reihe'],
    befund: { triage: 'B zuerst (Blutung, ohne Bewusstsein), dann A und C.', b_tq: 'Bei B steht die Blutung.', b_seite: 'B atmet normal.' },
    puppen: [{ pose: 'ruecken', wunde: 'unterschenkel_r', tq: true, tarn: true }, { pose: 'ruecken', wunde: 'oberarm_l', blutet: true, tarn: true }, { pose: 'sitzen', wunde: 'schulter_r', tarn: true }],
    namen: ['A', 'B', 'C'], seite: TCCC, anker: '', merke: 'Mehrere Verwundete: erst sichten, dann das Lebensbedrohliche bei allen. Laut heißt: er atmet.' },
  { id: 'g_drohne', stufe: 4, titel: 'Abtransport unter Drohnen', lage: 'Ein Verwundeter (Tourniquet am Bein seit 40 Minuten) muss 800 m zurück zum Sanitätstrupp. Über dem Gelände kreist eine feindliche Drohne, FPV-Drohnen jagen Fahrzeuge.',
    folge: [['tq_kontrolle'], ['karte', 'rettungsdecke'], ['gedeckt_warten'], ['weg_gedeckt'], ['uebergabe']], ablenker: ['offen_fahren', 'tq_ab', 'dauerfunk'],
    befund: { tq_kontrolle: 'Das Tourniquet sitzt fest, keine Blutung, Uhrzeit steht drauf.', gedeckt_warten: 'Die Drohne dreht ab – Lücke für den Abtransport.' },
    puppen: [{ pose: 'ruecken', wunde: 'oberschenkel_l', tq: true, tarn: true }], seite: 'krisenvorsorge:lernunterlagen:uebersetzungen:drohnen_verhalten', anker: '',
    merke: 'Unter Drohnen: gedeckt bleiben, Lücken nutzen, gedeckte Wege – das Tourniquet bleibt dran.' },
  { id: 'g_verzoegert', stufe: 4, titel: 'Warten auf die Nacht', lage: 'Wegen Drohnen und Beschuss ist kein Abtransport vor Einbruch der Dunkelheit möglich – noch sechs Stunden. Der Verwundete hat ein Tourniquet am Arm, ist wach und friert. Ihr liegt auf nassem Boden.',
    folge: [['sichern'], ['tq_kontrolle'], ['isolieren', 'rettungsdecke'], ['ueberwachen', 'karte']], ablenker: ['tq_lockern', 'allein', 'sofort_los'],
    befund: { tq_kontrolle: 'Fest, keine Blutung, Uhrzeit vermerkt.' },
    puppen: [{ pose: 'ruecken', wunde: 'oberarm_r', tq: true, tarn: true }], seite: TCCC, anker: '',
    merke: 'Verzögerte Evakuierung: gedeckt bleiben, gegen Kälte schützen (Unterlage und Decke), regelmäßig überwachen und aufschreiben.' },
  // ---- 12.12.: weitere Fälle aus den Wiki-Lernunterlagen (Quellenbelege: zombi3d-quellen/ausbildung/neue_faelle_quellen.txt)
  // ---- Stufe 1: Bürger
  { id: 'b_ersticken', stufe: 1, titel: 'Verschluckt im Restaurant', lage: 'Im Restaurant fasst sich eine Frau plötzlich an den Hals. Sie kann nicht mehr sprechen und nicht husten, ihr Gesicht läuft blau an. Eben hat sie noch ein Stück Fleisch gegessen.',
    folge: [['rueckenschlaege', 'notruf'], ['oberbauch'], ['betreuen']], ablenker: ['finger_mund', 'wasser', 'hlw'],
    befund: { rueckenschlaege: 'Der Bissen sitzt fest, sie bekommt keine Luft.', oberbauch: 'Der Bissen springt heraus, sie atmet wieder.' },
    falsch: { wasser: 'Wer nicht atmen kann, dem hilft Trinken nicht – erst Rückenschläge, dann Oberbauchkompression.', hlw: 'Sie ist wach und kann nur nicht atmen – Wiederbelebung erst, wenn sie bewusstlos wird.' },
    puppen: [{ frau: true, pose: 'sitzen' }], seite: K15, anker: 'ersticken_und_fremdkoerper',
    merke: 'Kann jemand nicht husten und nicht atmen: fünf Rückenschläge, fünf Oberbauchkompressionen im Wechsel, 112. Auch danach ärztlich untersuchen lassen.' },
  { id: 'b_krampf', stufe: 1, titel: 'Krampfanfall auf dem Marktplatz', lage: 'Auf dem Marktplatz stürzt ein Mann und krampft: Arme und Beine zucken heftig. Ein Passant sagt, es sei sein erster Anfall.',
    folge: [['zeit_messen', 'schuetzen'], ['atmung'], ['seitenlage'], ['notruf', 'zudecken']], ablenker: ['festhalten', 'zaehne', 'wasser'],
    befund: { zeit_messen: 'Nach etwa einer Minute hören die Zuckungen von selbst auf. Er ist verwirrt und schläfrig.', atmung: 'Er atmet normal.' },
    falsch: { wasser: 'Beim Krampfanfall wird nichts eingeflößt.' },
    puppen: [{ pose: 'ruecken' }], seite: K15, anker: 'krampfanfall',
    merke: 'Krampfanfall: Zeit messen, schützen, nicht festhalten, nichts zwischen die Zähne. Danach Seitenlage; beim ersten Anfall oder nach über fünf Minuten 112.' },
  { id: 'b_schlaganfall', stufe: 1, titel: 'Schiefer Mundwinkel beim Frühstück', lage: 'Beim Frühstück hängt bei einer älteren Frau plötzlich der linke Mundwinkel, sie kann den linken Arm nicht mehr heben und spricht verwaschen. Sie ist wach und hat Angst.',
    folge: [['fast'], ['notruf', 'zeit_notieren'], ['oberkoerper'], ['betreuen']], ablenker: ['wasser', 'tablette', 'abwarten'],
    befund: { fast: 'Der Mundwinkel hängt einseitig, ein Arm sinkt ab, die Sprache ist verwaschen.' },
    falsch: { wasser: 'Beim Schlaganfall nichts zu essen oder zu trinken geben.', tablette: 'Beim Schlaganfall werden keine Medikamente gegeben.' },
    puppen: [{ frau: true, pose: 'sitzen' }], seite: K15, anker: 'schlaganfall',
    merke: 'Schlaganfall: Gesicht, Arm, Sprache, Zeit. Sofort 112, Uhrzeit des Beginns merken, Oberkörper erhöht, nichts zu essen oder zu trinken.' },
  { id: 'b_herzinfarkt', stufe: 1, titel: 'Druck in der Brust im Büro', lage: 'Im Büro klagt ein älterer Kollege über Druck und Enge in der Brust, seit etwa zehn Minuten, es strahlt in den linken Arm aus. Er schwitzt kalt, ist blass und hat Angst. Er will lieber selbst ins Krankenhaus fahren.',
    folge: [['notruf'], ['oberkoerper', 'kleidung_oeffnen'], ['betreuen']], ablenker: ['selbst_fahren', 'abwarten', 'hlw'],
    befund: { betreuen: 'Er ist wach und atmet. Würde er bewusstlos und atmete nicht normal, begänne jetzt die Wiederbelebung.' },
    puppen: [{ pose: 'sitzen' }], seite: K15, anker: 'herzinfarkt',
    merke: 'Herzinfarkt-Zeichen: sofort 112, nicht abwarten, nicht selbst fahren. Mit erhöhtem Oberkörper hinsetzen, Kleidung öffnen, nicht allein lassen.' },
  // ---- Stufe 2: Helfer (Bronze)
  { id: 'h_unterzucker', stufe: 2, titel: 'Zittern und Schwitzen', lage: 'Ein Bekannter mit Diabetes, der Insulin spritzt, zittert plötzlich, schwitzt stark und wirkt verwirrt. Er ist bei Bewusstsein und kann schlucken.',
    folge: [['ansprechen'], ['zucker'], ['nach_viertelstunde', 'betreuen']], ablenker: ['light', 'seitenlage', 'nichts_geben'],
    befund: { ansprechen: 'Er antwortet langsam und verwirrt, ist aber wach.', zucker: 'Er schluckt es ohne Probleme.', nach_viertelstunde: 'Es geht ihm besser, er ist wieder klar.' },
    falsch: { seitenlage: 'Er ist bei Bewusstsein und kann schlucken – er braucht Zucker, keine Seitenlage.' },
    puppen: [{ pose: 'sitzen' }], seite: K15, anker: 'unterzuckerung_bei_diabetes',
    merke: 'Unterzuckerung bei Bewusstsein: sofort schnell wirkenden Zucker, nach etwa 15 Minuten prüfen, dann essen. Bewusstlos: nichts in den Mund, Seitenlage, 112.' },
  { id: 'h_bruch', stufe: 2, titel: 'Offener Bruch beim Fußball', lage: 'Beim Fußballspiel ist ein Spieler schwer gestürzt. Sein rechter Unterschenkel ist verformt, der Knochen hat die Haut durchstoßen. Es blutet kaum. Er liegt und hat starke Schmerzen.',
    folge: [['umgebung'], ['keimfrei', 'ruhigstellen'], ['notruf', 'betreuen']], ablenker: ['einrenken', 'durchbewegen', 'salbe'],
    befund: {}, puppen: [{ pose: 'ruecken', wunde: 'unterschenkel_r' }], seite: K15, anker: 'knochenbrueche',
    merke: 'Brüche nicht einrenken. In der vorgefundenen Lage ruhigstellen, offene Brüche keimfrei abdecken, Knochen nicht zurückschieben, nicht unnötig bewegen.' },
  { id: 'h_kopf', stufe: 2, titel: 'Von der Leiter gefallen', lage: 'Ein Mann ist von der Leiter gefallen und mit dem Kopf aufgeschlagen. Er war kurz bewusstlos, ist jetzt wach, aber verwirrt und hat sich übergeben. Am Kopf blutet eine Wunde.',
    folge: [['umgebung'], ['ansprechen'], ['notruf', 'tuch_druck'], ['betreuen']], ablenker: ['weiterarbeiten', 'beine_hoch', 'allein'],
    befund: { ansprechen: 'Er ist wach, aber verwirrt und wiederholt immer dieselbe Frage.', tuch_druck: 'Die Blutung lässt nach. Die Schädelknochen fühlen sich unverletzt an.' },
    falsch: { allein: 'Nicht allein lassen – er muss beobachtet werden.' },
    puppen: [{ pose: 'sitzen' }], seite: K15, anker: 'kopfverletzung_und_gehirnerschuetterung',
    merke: 'Kopfverletzung mit Bewusstlosigkeit, Erbrechen oder Verwirrtheit: 112. Blutung mit direktem Druck stillen, nicht auf eine eingedrückte Stelle. Nicht allein lassen.' },
  { id: 'h_allergie', stufe: 2, titel: 'Wespenstich mit Atemnot', lage: 'Auf einem Fest wird eine Frau von einer Wespe gestochen. Nach Minuten schwellen Lippen und Gesicht, sie hat Nesselsucht und pfeifende Atmung, ihr ist schwindlig. Aus ihrer Tasche holt sie einen Adrenalin-Autoinjektor.',
    folge: [['notruf', 'autoinjektor'], ['sitzen_lassen'], ['zweite_dosis'], ['betreuen']], ablenker: ['beine_hoch', 'abwarten', 'injektor_arm'],
    befund: { autoinjektor: 'Der Autoinjektor ist ausgelöst. Sie atmet noch schwer.', sitzen_lassen: 'Fünf Minuten sind um, sie atmet noch immer schwer.', zweite_dosis: 'Die zweite Dosis ist gegeben.' },
    falsch: { beine_hoch: 'Bei Atemnot bleibt sie sitzen – flach hinlegen mit Beinen hoch nur ohne Atemnot.' },
    puppen: [{ frau: true, pose: 'sitzen' }], seite: K15, anker: 'schwere_allergische_reaktion_anaphylaxie',
    merke: 'Schwere allergische Reaktion: sofort 112, Autoinjektor so früh wie möglich in den äußeren Oberschenkel, nach fünf Minuten ohne Besserung zweite Dosis. Auch bei Besserung ins Krankenhaus.' },
  // ---- Stufe 3: Soldat (Silber)
  { id: 's_amputation', stufe: 3, titel: 'Mine: Unterschenkel abgerissen', lage: 'Eine Mine hat einem Kameraden den rechten Unterschenkel abgerissen. Es blutet stark. Ihr seid in Deckung, es fallen keine Schüsse mehr.',
    folge: [['sichern'], ['tq'], ['sweep'], ['atemweg'], ['rettungsdecke', 'karte'], ['meldung']], ablenker: ['tamponade', 'tq_lockern', 'locker_abdecken'],
    befund: { tq: 'Die Blutung steht. Uhrzeit auf das Tourniquet geschrieben.', sweep: 'Keine weitere Blutung.', atemweg: 'Er spricht – die Atemwege sind frei.' },
    falsch: { tamponade: 'Bei einer Amputation am Bein stoppt das Tourniquet die Blutung – ausgestopft wird nur, wo kein Tourniquet hält.', locker_abdecken: 'Eine Amputation blutet stark – hier gehört sofort ein Tourniquet hin.' },
    puppen: [{ pose: 'ruecken', wunde: 'unterschenkel_r', blutet: true, tarn: true }], seite: TCCC, anker: 'phase_der_taktischen_verwundetenversorgung_tactical_field_care',
    merke: 'Massive Blutung an einer Amputationsstelle: sofort Tourniquet. Dann Körper absuchen, Atemwege, Wärme, Karte ausfüllen, melden.' },
  { id: 's_bewusstlos', stufe: 3, titel: 'Bewusstlos mit Blutung', lage: 'In Deckung: Ein Kamerad liegt bewusstlos am Boden. Aus seinem linken Oberarm spritzt Blut, eine Verletzung von Hals oder Wirbelsäule ist nicht zu sehen.',
    folge: [['tq'], ['sweep'], ['atemweg'], ['seitenlage'], ['rettungsdecke'], ['meldung']], ablenker: ['sitzen_lassen', 'hlw', 'tq_lockern'],
    befund: { tq: 'Die Blutung steht. Uhrzeit auf das Tourniquet geschrieben.', sweep: 'Keine weitere Blutung.', atemweg: 'Er atmet, aber ohne Bewusstsein.' },
    falsch: { sitzen_lassen: 'Sitzend lagert man nur bei Bewusstsein – Bewusstlose gehören in die stabile Seitenlage.', hlw: 'Er atmet – keine Herzdruckmassage.' },
    puppen: [{ pose: 'ruecken', wunde: 'oberarm_l', blutet: true, tarn: true }], seite: TCCC, anker: 'phase_der_taktischen_verwundetenversorgung_tactical_field_care',
    merke: 'Erst die massive Blutung, dann die Atemwege. Wer bewusstlos ist und atmet, kommt in die stabile Seitenlage.' },
  { id: 's_ventil', stufe: 3, titel: 'Ventilpflaster, Atmung wird schlechter', lage: 'Bei einem Kameraden hast du einen Brustdurchschuss vorn und hinten mit Ventilpflaster verschlossen. Nach einigen Minuten wird seine Atemnot schlimmer, er wird unruhig. Er liegt auf dem Rücken.',
    folge: [['atmung_neu'], ['pflaster_ab'], ['sitzen_lassen'], ['rettungsdecke'], ['meldung']], ablenker: ['zweites_pflaster', 'brust_stopfen', 'flach_beine'],
    befund: { atmung_neu: 'Er ringt nach Luft, die Atmung ist schlechter als vorher.', pflaster_ab: 'Das Pflaster ist ab, die Wunde ist wieder offen. Die Atmung weiter beobachten.' },
    puppen: [{ pose: 'ruecken', wunde: 'brust_l', seal: true, tarn: true }], seite: ZIVIL, anker: '',
    merke: 'Wird es nach dem luftdichten Verband schlechter, nimmt man ihn wieder ab. Atmung immer neu beurteilen, sitzend lagern, warm halten, melden.' },
  { id: 's_nachziehen', stufe: 3, titel: 'Tourniquet hält nicht dicht', lage: 'In Deckung: Ein Kamerad blutet stark aus dem rechten Oberschenkel. Du legst ein Tourniquet an, doch es sickert noch Blut durch und am Fuß ist der Puls zu fühlen.',
    folge: [['tq'], ['tq_neubewertung'], ['tq_weiterdrehen'], ['knebel_sichern'], ['rettungsdecke'], ['meldung']], ablenker: ['tq_lockern', 'zweites_unten', 'tq_ab'],
    befund: { tq: 'Das Tourniquet sitzt, aber der Oberschenkel blutet noch durch.', tq_neubewertung: 'Es blutet noch, und am Fuß ist der Puls zu fühlen.', tq_weiterdrehen: 'Die Blutung steht, am Fuß ist kein Puls mehr.' },
    falsch: { tq_ab: 'Es blutet noch – das Tourniquet bleibt dran und wird weiter angezogen.' },
    wirkt: { tq: { tq: false }, tq_weiterdrehen: { tq: true } },
    puppen: [{ pose: 'ruecken', wunde: 'oberschenkel_r', blutet: true, tarn: true }], seite: TCCC, anker: 'anleitung_zum_anlegen_des_tourniquets_cat',
    merke: 'Nach dem Anlegen immer neu prüfen: Blutung und Puls. Blutet es noch, den Knebel weiterdrehen oder direkt oberhalb ein zweites Tourniquet anlegen. Danach den Knebel sichern.' },
  // ---- Stufe 4: Führer / Spezialist (Gold)
  { id: 'g_fahrzeug', stufe: 4, titel: 'Drohne über der Straße', lage: 'Eure Gruppe fährt auf einer Straße. Hinten im Fahrzeug liegt ein Verwundeter, Tourniquet am Bein seit 15 Minuten. Über euch brummt eine Drohne.',
    folge: [['gruppe_warnen'], ['aussteigen'], ['verteilen', 'retten'], ['warten_zehn'], ['tq_kontrolle'], ['meldung']], ablenker: ['unters_auto', 'im_auto', 'gleich_los'],
    befund: { warten_zehn: 'Nach zehn Minuten ist es ruhig, die Drohne ist nicht mehr zu hören.', tq_kontrolle: 'Das Tourniquet sitzt fest, keine Blutung, Uhrzeit steht drauf.' },
    puppen: [{ pose: 'ruecken', wunde: 'oberschenkel_l', tq: true, tarn: true }], seite: DROHNEN, anker: 'wenn_sie_sich_in_einem_fahrzeug_fortbewegen',
    merke: 'Drohne gehört: Gruppe warnen, anhalten, aussteigen, Schutz suchen – das Auto schützt nicht und nie unter ein Fahrzeug. Mindestens zehn Minuten warten, dann erst weiter.' },
  { id: 'g_kopf', stufe: 4, titel: 'Nach der Explosion bewusstlos', lage: 'Nach einer Explosion habt ihr einen Kameraden bewusstlos gefunden, jetzt ist er wach. Am rechten Oberarm sitzt seit 25 Minuten ein Tourniquet. Er klagt über Kopfschmerzen, Ohrenklingeln und Doppeltsehen und hat erbrochen. Ein Sanitäter kommt gleich.',
    folge: [['kopf_pruefen'], ['tq_kontrolle'], ['karte'], ['kopf_melden']], ablenker: ['kopf_ignorieren', 'tq_ab', 'allein'],
    befund: { kopf_pruefen: 'Er war bewusstlos, klagt über Kopfschmerzen, Ohrenklingeln und Doppeltsehen, hat erbrochen.', tq_kontrolle: 'Fest, keine Blutung, Uhrzeit vermerkt.' },
    puppen: [{ pose: 'ruecken', wunde: 'oberarm_r', tq: true, tarn: true }], seite: TCCC, anker: 'phase_der_taktischen_verwundetenversorgung_tactical_field_care',
    merke: 'Zeichen einer Kopfverletzung gehören zur Übergabe: wie gefunden, bewusstlos oder wach, Kopfschmerz, Erbrechen, Ohrenklingeln, Doppeltsehen, Schwindel.' },
  { id: 'g_triage2', stufe: 4, titel: 'Bein, Brust und Arm', lage: 'Nach einem Einschlag: A liegt und blutet stark aus dem Oberschenkel. B hat einen Durchschuss am Brustkorb, es zischt, er ist wach. C sitzt mit einer Wunde am Unterarm und spricht klar.',
    folge: [['sichern'], ['triage'], ['a_tq'], ['b_pflaster'], ['c_abdruecken'], ['meldung']], ablenker: ['b_zuerst', 'brust_stopfen', 'der_reihe'],
    befund: { triage: 'A blutet massiv, B hat eine zischende Brustwunde, C ist leicht verletzt: erst die starke Blutung, dann die Brust, C zuletzt.', a_tq: 'Bei A steht die Blutung.', b_pflaster: 'Das Ventilpflaster klebt, B atmet leichter.' },
    puppen: [{ pose: 'ruecken', wunde: 'oberschenkel_r', blutet: true, tarn: true }, { pose: 'sitzen', wunde: 'brust_l', tarn: true }, { pose: 'sitzen', wunde: 'unterarm_l', tarn: true }],
    namen: ['A', 'B', 'C'], seite: TCCC, anker: 'phase_der_taktischen_verwundetenversorgung_tactical_field_care',
    merke: 'Mehrere Verwundete: erst sichten. Nach MARCH kommt die massive Blutung vor der Atmung. Wer wach ist und klar spricht, drückt seine Wunde selbst ab.' },
  { id: 'g_nass', stufe: 4, titel: 'Durchnässt in der Nacht', lage: 'Ihr habt bei Nacht einen Bach durchquert. Der Verwundete – Tourniquet am linken Oberarm – ist bis auf die Haut durchnässt, liegt auf feuchtem Boden und zittert stark. Der Abtransport dauert noch Stunden.',
    folge: [['sichern'], ['tq_kontrolle'], ['nasse_kleidung'], ['isolieren', 'rettungsdecke'], ['ueberwachen', 'meldung']], ablenker: ['reiben', 'schnaps', 'herumlaufen'],
    befund: { tq_kontrolle: 'Fest, keine Blutung, Uhrzeit vermerkt.' },
    puppen: [{ pose: 'ruecken', wunde: 'oberarm_l', tq: true, tarn: true }], seite: K15, anker: 'unterkuehlung',
    merke: 'Unterkühlung: nasse Kleidung weg, trockene dran lassen, vom kalten Boden auf eine isolierende Unterlage, Decke. Nicht reiben, kein Alkohol, nicht herumlaufen lassen.' },
  { id: 'g_schock', stufe: 4, titel: 'Er wird blass und unruhig', lage: 'Zwei Stunden nach dem Beschuss: Ein Verwundeter mit Tourniquet am rechten Oberschenkel, die Blutung steht. Jetzt atmet er schneller, wirkt verwirrt und seine Haut ist blass, kalt und klamm.',
    folge: [['tq_kontrolle'], ['schockzeichen'], ['isolieren', 'rettungsdecke'], ['ueberwachen', 'meldung']], ablenker: ['wasser', 'beine_hoch', 'aufsetzen'],
    befund: { tq_kontrolle: 'Fest, keine Blutung, Uhrzeit vermerkt.', schockzeichen: 'Schnelle Atmung, verwirrt, Haut blass, kalt und klamm: Schockzeichen.' },
    falsch: { beine_hoch: 'Bei Verletzungen an den Beinen werden die Beine nicht hochgelagert.' },
    puppen: [{ pose: 'ruecken', wunde: 'oberschenkel_r', tq: true, tarn: true }], seite: TCCC, anker: 'phase_der_taktischen_verwundetenversorgung_tactical_field_care',
    merke: 'Schockzeichen: schnelle Atmung, Verwirrtheit, blasse, kalte, klamme Haut. Blutung stoppen, warm und trocken halten, flach lagern, nichts zu trinken, überwachen und melden.' },
]);
export const FALL = Object.freeze(Object.fromEntries(FAELLE.map(f => [f.id, f])));

// 11.12.2026 (Gregor „gleich mit“): Übergabe an den Rettungsdienst ab Stufe 2 – nach dem letzten Handgriff wählt der Spieler, was er dem Rettungsdienst
// (Jan) sagt. [richtig, [falsch, warum], [falsch, warum]]; Stufe 3/4 nach dem Schema MIST (Was ist passiert, Verletzungen, Zustand, Maßnahmen).
export const UEBERGABE = Object.freeze({
  h_aed: ['Junger Mann, beim Sport zusammengebrochen, keine normale Atmung. Herzdruckmassage sofort begonnen, der AED hat einmal geschockt, danach weiter gedrückt.',
    ['Ein Mann ist umgefallen, wohl ein Schwächeanfall. Wir haben ihn hingelegt.', 'Das Wichtigste fehlt: Kreislaufstillstand, Herzdruckmassage und der Schock des AED.'],
    ['Junger Mann, zusammengebrochen. Wir haben gewartet, bis der AED da war, dann geschockt.', 'Falsch gehandelt: Gedrückt wird sofort, nicht erst, wenn der AED da ist.']],
  h_schock: ['Frau, starke Blutung am linken Unterarm, der Druckverband hält. Jetzt Schockzeichen: blass, kalt, schweißig, schneller Puls. Hingelegt, Beine hoch, zugedeckt.',
    ['Frau, Schnitt am Arm, alles in Ordnung. Sie hat etwas getrunken und sitzt.', 'Sie ist im Schock – das muss der Rettungsdienst wissen. Und trinken ist falsch.'],
    ['Frau im Schock. Mehr weiß ich nicht.', 'Zu wenig: Was ist passiert, und was hast du getan?']],
  h_fremdkoerper: ['Mann, ein Holzsplitter steckt im rechten Oberschenkel, blutet wenig. Splitter drin gelassen, abgepolstert, keimfrei abgedeckt.',
    ['Mann, Splitter im Bein. Ich habe ihn herausgezogen und die Wunde verbunden.', 'Steckende Fremdkörper zieht man nicht heraus.'],
    ['Mann mit einer Beinverletzung, er liegt.', 'Zu wenig: Welcher Fremdkörper, wo, blutet es, was hast du getan?']],
  h_verbrennung: ['Mann, Verbrennung durch heißes Fett am Unterarm, größer als die Handfläche, mit Blasen. Mit Leitungswasser gekühlt, keimfrei abgedeckt.',
    ['Mann, Verbrennung am Arm. Wir haben Eis darauf gelegt und die Blasen geöffnet.', 'Eis und Blasen öffnen sind falsch.'],
    ['Kleine Verbrennung, nichts Schlimmes.', 'Größer als die Handfläche ist nicht klein – genau berichten.']],
  s_beschuss: ['Schuss in den rechten Oberschenkel, starke Blutung. Ansprechbar, Atemwege frei, keine weiteren Wunden. Tourniquet mit Uhrzeit, Rettungsdecke.',
    ['Schuss ins Bein. Tourniquet angelegt.', 'Zu knapp: Seit wann sitzt das Tourniquet, wie ist sein Zustand?'],
    ['Schuss ins Bein. Das Tourniquet habe ich zwischendurch gelockert, damit das Bein durchblutet wird.', 'Ein Tourniquet wird nicht gelockert.']],
  s_selbsthilfe: ['Schuss in den linken Oberarm. Ansprechbar, keine weitere Blutung. Hat sich selbst ein Tourniquet angelegt, Uhrzeit vermerkt, Rettungsdecke.',
    ['Armverletzung, er hat sich selbst geholfen.', 'Zu wenig: Wo genau, und seit wann sitzt das Tourniquet?'],
    ['Schuss in den Arm. Ich bin zu ihm gerannt und habe Helm und Weste abgenommen.', 'Unter Feuer hinrennen und die Schutzausrüstung abnehmen sind beide falsch.']],
  s_leiste: ['Schuss in die rechte Leiste, starke Blutung. Wunde ausgestopft, drei Minuten gedrückt, Druckverband, die Blutung steht. Atemwege frei, Rettungsdecke.',
    ['Blutung in der Leiste, Tourniquet angelegt.', 'In der Leiste hält kein Tourniquet.'],
    ['Wunde in der Leiste, blutet noch etwas. Ich habe immer wieder nachgesehen.', 'Nachsehen reißt das Gerinnsel auf – eine blutende Wunde wird ausgestopft.']],
  s_brust: ['Durchschuss am linken Brustkorb, die Wunde zischt, Atemnot, wach. Ein- und Ausschuss mit Ventilpflaster verschlossen, sitzend gelagert, Rettungsdecke.',
    ['Brustschuss, mit Kompressen ausgestopft, flach gelagert, Beine hoch.', 'Brustwunden werden mit Ventilpflaster verschlossen, nicht ausgestopft. Flach mit Beinen hoch erschwert das Atmen.'],
    ['Er hat Atemnot.', 'Zu wenig: Durchschuss, Ventilpflaster auf beiden Wunden, Lagerung.']],
  g_triage: ['Drei Verwundete nach einem Einschlag. B: starke Blutung am Oberarm, bewusstlos, Tourniquet, Seitenlage, zuerst abtransportieren. A: Tourniquet am Unterschenkel, kontrolliert. C: Splitter in der Schulter, ansprechbar.',
    ['Drei Verwundete. A schreit am lautesten, den bitte zuerst.', 'Wer schreit, atmet. B ist bewusstlos und hat stark geblutet – er ist am dringendsten.'],
    ['Drei Verwundete, alle versorgt.', 'Zu wenig: Wer ist wie schwer verletzt, wer zuerst, welche Maßnahmen?']],
  g_drohne: ['Tourniquet am linken Oberschenkel seit über 40 Minuten, Uhrzeit vermerkt. Die Blutung steht. Verwundetenkarte ausgefüllt, Rettungsdecke.',
    ['Tourniquet am Bein, unterwegs abgenommen, weil es nicht mehr blutet.', 'Das Tourniquet bleibt dran, bis ein Arzt übernimmt.'],
    ['Beinverletzung, Tourniquet.', 'Zu wenig: Seit wann sitzt das Tourniquet? Das entscheidet über das Bein.']],
  g_verzoegert: ['Tourniquet am rechten Oberarm seit über sechs Stunden, Uhrzeit vermerkt. Wach, unterkühlt. Isoliert, Rettungsdecke, regelmäßig überwacht und aufgeschrieben.',
    ['Armverletzung, hat lange gewartet, ist kalt.', 'Zu wenig: Seit wann sitzt das Tourniquet, was wurde gegen die Kälte getan, wie waren die Werte?'],
    ['Tourniquet am Arm, zwischendurch gelockert, damit der Arm nicht abstirbt.', 'Ein Tourniquet wird nicht gelockert.']],
  h_unterzucker: ['Mann mit Zuckerkrankheit, zittert, schwitzt, verwirrt, bei Bewusstsein. Traubenzucker und gezuckerten Saft gegeben, nach etwa 15 Minuten wieder klar, danach etwas gegessen.',
    ['Mann mit Schwächeanfall. Er hat eine Light-Limonade getrunken.', 'Light-Produkte helfen nicht – er braucht echten Zucker. Und der Hinweis auf die Zuckerkrankheit fehlt.'],
    ['Mann ist komisch. Ich habe nichts gegeben, weil ich nicht wusste, ob sein Zucker zu hoch oder zu tief ist.', 'Im Zweifel gibt man Zucker – eine unbehandelte Unterzuckerung ist gefährlicher.']],
  h_bruch: ['Mann, offener Bruch am rechten Unterschenkel, der Knochen hat die Haut durchstoßen, es blutet kaum. Nicht eingerenkt, Wunde keimfrei abgedeckt, in der vorgefundenen Lage ruhiggestellt.',
    ['Mann mit Beinbruch. Ich habe den Knochen zurückgeschoben und das Bein gerade gezogen.', 'Knochen nicht zurückschieben und nicht einrenken.'],
    ['Mann hat sich das Bein verletzt.', 'Zu wenig: Welcher Bruch, offen oder geschlossen, was hast du getan?']],
  h_kopf: ['Mann, von der Leiter gefallen und mit dem Kopf aufgeschlagen, kurz bewusstlos, jetzt wach, aber verwirrt, hat erbrochen, Wunde am Kopf. Mit sauberem Tuch gedrückt, nicht allein gelassen, beobachtet.',
    ['Mann ist gestürzt und hat sich den Kopf gestoßen. Er arbeitet schon wieder.', 'Nach Bewusstlosigkeit, Erbrechen und Verwirrtheit gehört er in ärztliche Hände.'],
    ['Mann mit Kopfverletzung, ich habe die Beine hochgelagert.', 'Bei Kopfverletzungen werden die Beine nicht hochgelagert.']],
  h_allergie: ['Frau, Wespenstich, Schwellung von Lippen und Gesicht, Nesselsucht, Atemnot. Autoinjektor in den äußeren Oberschenkel gegeben, nach fünf Minuten ohne Besserung die zweite Dosis, sitzend gelagert.',
    ['Frau hat einen Wespenstich und ist etwas geschwollen. Ich habe sie hingelegt und abgewartet.', 'Bei schwerer allergischer Reaktion sofort Adrenalin und 112. Bei Atemnot bleibt sie sitzen.'],
    ['Frau mit Allergie. Ich habe ihr den Autoinjektor in den Oberarm gegeben.', 'Der Autoinjektor gehört in den äußeren Oberschenkel.']],
  s_amputation: ['Mine, rechter Unterschenkel abgerissen, starke Blutung. Tourniquet hoch und fest, Blutung steht, Uhrzeit notiert. Atemwege frei, keine weitere Blutung, Rettungsdecke, Verwundetenkarte ausgefüllt.',
    ['Minenverletzung am Bein. Ich habe einen Druckverband angelegt.', 'Bei einer Amputation am Bein gehört ein Tourniquet hin, kein Druckverband.'],
    ['Minenverletzung am Bein, Tourniquet angelegt. Die Uhrzeit weiß ich nicht mehr.', 'Die Uhrzeit des Tourniquets gehört auf das Sicherungsband und die Karte.']],
  s_bewusstlos: ['Splitter im linken Oberarm, starke Blutung, Tourniquet mit Uhrzeit. Bewusstlos, atmet normal, Atemwege frei gemacht, stabile Seitenlage, Rettungsdecke.',
    ['Verwundeter ist bewusstlos. Ich habe ihn sitzend gelagert, damit er besser atmet.', 'Bewusstlose gehören in die stabile Seitenlage, nicht in eine sitzende Haltung.'],
    ['Arm verletzt, er schläft gerade.', 'Bewusstlosigkeit ist kein Schlaf. Melde: bewusstlos, atmet, Blutung, Maßnahmen.']],
  s_ventil: ['Durchschuss am linken Brustkorb, Ein- und Ausschuss mit Ventilpflaster verschlossen. Danach wurde die Atmung schlechter, deshalb Pflaster wieder abgenommen. Er sitzt, die Atmung wird beobachtet, Rettungsdecke.',
    ['Brustschuss, Ventilpflaster klebt, die Atemnot nimmt zu. Ich habe ein zweites Pflaster darübergeklebt.', 'Wird es nach dem Pflaster schlechter, nimmt man es ab – man verstärkt es nicht.'],
    ['Brustschuss, Atemnot. Mehr nicht.', 'Zu wenig: Was wurde gemacht, und was hat sich danach verändert?']],
  s_nachziehen: ['Schuss in den rechten Oberschenkel, starke Blutung. Das erste Tourniquet blutete noch durch, am Fuß war der Puls fühlbar. Knebel weitergedreht, jetzt keine Blutung und kein Puls, Knebel gesichert, Uhrzeit notiert, Rettungsdecke.',
    ['Schuss ins Bein, das Tourniquet blutete noch. Ich habe es gelockert und neu angelegt.', 'Ein Tourniquet wird nicht gelockert. Man dreht weiter oder legt ein zweites direkt oberhalb an.'],
    ['Schuss ins Bein, ein zweites Tourniquet unterhalb des ersten angelegt.', 'Das zweite Tourniquet kommt direkt oberhalb des ersten, nicht darunter.']],
  g_fahrzeug: ['Drohne über der Straße, Gruppe ausgestiegen und in Deckung. Verwundeter mit Tourniquet am linken Oberschenkel seit etwa 15 Minuten, Blutung steht. Zehn Minuten gewartet, die Lage ist ruhig, bereit zum Abtransport.',
    ['Drohne gehört, wir sind im Fahrzeug geblieben und weitergefahren. Ein Verwundeter mit Tourniquet.', 'Das Auto schützt nicht – anhalten, aussteigen, Schutz suchen.'],
    ['Der Verwundete lag unter dem Fahrzeug, Tourniquet am Bein.', 'Niemals unter Fahrzeugen verstecken – sie bieten keinen Schutz.']],
  g_kopf: ['Explosion, Kamerad bewusstlos gefunden, jetzt wach. Er klagt über Kopfschmerzen, Ohrenklingeln und Doppeltsehen, hat erbrochen. Tourniquet am rechten Oberarm seit 25 Minuten, Blutung steht, Karte ausgefüllt.',
    ['Armverletzung durch Explosion, Tourniquet seit 25 Minuten. Die Kopfschmerzen sind harmlos.', 'Zeichen einer Kopfverletzung müssen gemeldet werden.'],
    ['Kopfverletzung, wach.', 'Zu wenig: wie gefunden, welche Beschwerden, Tourniquet mit Uhrzeit, Maßnahmen.']],
  g_triage2: ['Drei Verwundete nach einem Einschlag. A: starke Blutung am rechten Oberschenkel, Tourniquet, Blutung steht. B: Brustdurchschuss, Ventilpflaster, wach, atmet. C: Wunde am linken Unterarm, ansprechbar, drückt selbst ab.',
    ['Drei Verwundete. B zischt am lautesten, den bitte zuerst.', 'Erst die starke Blutung stoppen, dann die Atmung – A blutet massiv.'],
    ['Drei Verwundete, alle versorgt.', 'Zu wenig: Wer ist wie schwer verletzt, welche Maßnahmen bei wem?']],
  g_nass: ['Verwundeter mit Tourniquet am linken Oberarm, Uhrzeit vermerkt. Durchnässt und unterkühlt. Nasse Kleidung entfernt, trockene am Körper, auf isolierende Unterlage, Rettungsdecke, regelmäßig überwacht und aufgeschrieben.',
    ['Verwundeter ist nass und friert. Wir haben ihn kräftig abgerieben und ihm einen Schnaps gegeben.', 'Nicht reiben und kein Alkohol – Wärme kommt von Decke und Unterlage.'],
    ['Verwundeter friert, wir haben ihm eine Jacke gegeben.', 'Zu wenig: Tourniquet mit Uhrzeit, nasse Kleidung, Überwachung – was wurde getan?']],
  g_schock: ['Tourniquet am rechten Oberschenkel seit über zwei Stunden, Blutung steht. Jetzt Schockzeichen: schnelle Atmung, verwirrt, Haut blass, kalt und klamm. Flach gelagert, isoliert, Rettungsdecke, regelmäßig überwacht.',
    ['Beinverletzung, er ist im Schock. Ich habe die Beine hochgelagert und ihm zu trinken gegeben.', 'Bei Verletzungen an den Beinen werden sie nicht hochgelagert, und im Schock bekommt niemand etwas zu trinken.'],
    ['Beinverletzung, ihm geht es schlechter.', 'Zu wenig: Seit wann Tourniquet, welche Schockzeichen, was wurde getan?']],
});

// Untersuchen per Klick auf das Körperbild: Zonen, Wundstellen der Puppen (client/uebungspuppe.mjs WUNDEN) und Handgriffe, die man mit einem Klick erledigt
export const ZONEN = Object.freeze({ kopf: 'Kopf', brust: 'Brust und Schultern', bauch: 'Bauch und Leiste', arm_l: 'Linker Arm', arm_r: 'Rechter Arm', bein_l: 'Linkes Bein', bein_r: 'Rechtes Bein' });
const WUNDE_ZONE = { unterarm_l: 'arm_l', oberarm_l: 'arm_l', oberarm_r: 'arm_r', oberschenkel_r: 'bein_r', oberschenkel_l: 'bein_l', unterschenkel_r: 'bein_r', leiste_r: 'bauch', brust_l: 'brust', schulter_r: 'brust' };
export const zoneDerWunde = w => WUNDE_ZONE[w] ?? null;
const ZONE_GRIFFE = { kopf: ['ansprechen', 'atmung', 'atemweg'], brust: ['brust'] };
export const BEFUND_TEXT = Object.freeze({
  nichts: 'Keine Verletzung zu sehen.', brand: 'Verbrennung mit Blasen, größer als die Handfläche.', brandAb: 'Verbrennung, keimfrei abgedeckt.',
  splitter: 'Ein Holzsplitter steckt fest, es blutet wenig.', splitterAb: 'Der Splitter steckt, rundherum abgepolstert.',
  brust: 'Wunde am Brustkorb, beim Einatmen zischt es.', brustAb: 'Das Ventilpflaster klebt.', tq: 'Das Tourniquet sitzt, keine Blutung.',
  verband: 'Der Verband sitzt, keine Blutung mehr.', blutet: 'Starke Blutung!', wunde: 'Eine Wunde, sie blutet kaum.',
});
function zonenBefund(p, zone) {
  if (!p || zoneDerWunde(p.wunde) !== zone) return BEFUND_TEXT.nichts;
  if (p.brand) return p.verband ? BEFUND_TEXT.brandAb : BEFUND_TEXT.brand;
  if (p.splitter) return p.polster ? BEFUND_TEXT.splitterAb : BEFUND_TEXT.splitter;
  if (p.wunde === 'brust_l') return p.seal ? BEFUND_TEXT.brustAb : BEFUND_TEXT.brust;
  if (p.tq) return BEFUND_TEXT.tq;
  if (p.verband || p.polster) return BEFUND_TEXT.verband;
  return p.blutet ? BEFUND_TEXT.blutet : BEFUND_TEXT.wunde;
}

// Was Jan (der Ausbilder, client/ausbilder.mjs) sagt, außer den Texten der Fälle. Alles wird vorab vertont (tools/eh_stimme.py), englisch über client/texte/en.json.
export const EH_SAETZE = Object.freeze({
  gruss: 'Hallo, ich bin Jan, Rettungssanitäter. Ich bilde dich heute in Erster Hilfe aus.',
  wahl: 'Wähl eine Stufe. In Stufe 1 kannst du vorher mit mir üben.',
  wieder: 'Schön, dass du wieder da bist. Welche Stufe?',
  lernen: 'Wir üben zusammen. Wenn du nicht weiterweißt, drück H, dann zeige ich dir den nächsten Schritt.',
  pruefung: 'Die Prüfung beginnt. Ab jetzt sage ich nichts mehr vor.',
  koerper: 'Du kannst ihn auch untersuchen: Klick auf den Körper.',
  richtig: ['Richtig.', 'Gut.', 'Genau so.'],
  tipp: 'Das ist jetzt dran.',   // 12.12. Gregor: Luvvoice sprach „Schau her“ wie „show“ – ohne das Wort
  zuFrueh: 'Zu früh.',
  geloest: 'Gut gemacht.',
  uebergabe: 'Ich bin jetzt der Rettungsdienst. Was sagst du mir bei der Übergabe?',
  uebergabeMist: 'Übergabe nach dem Schema MIST: Was ist passiert, welche Verletzungen, welcher Zustand, welche Maßnahmen.',
  uebergabeOk: 'Danke, damit kann ich arbeiten.',
  takt: 'Drück im Takt, hundert bis hundertzwanzig Mal pro Minute.',
  beatmen: 'Jetzt zweimal beatmen.',
  halten: { druckverband: 'Kompresse auf die Wunde, Polster darüber, fest umwickeln – gedrückt halten.', tamponade: 'Wunde fest ausstopfen und drücken – gedrückt halten.', tq: 'Hoch und fest anziehen, Knebel drehen, bis die Blutung steht – gedrückt halten.' },
  knapp: 'Noch dreißig Sekunden.',
  bestanden: 'Bestanden. Glückwunsch!',
  nicht: 'Leider nicht bestanden. Schau dir die Fehler an und versuch es noch einmal.',
  lernEnde: 'Gut geübt. Wenn du dich sicher fühlst, mach die Prüfung.',
});
// Vorlage für „zu früh“ (je Handgriff vertont, wenn nur einer offen ist)
export const zuFrueh = texte => `Zu früh – zuerst: ${texte.join(' / ')}.`;

// Sprechen: Texte werden satzweise vertont (Satzende oder „Wort:“), Schlüssel = Prüfsumme des Satzes in der Sprache des Spielers (FNV-1a, 32 Bit).
// Gleiche Regeln hier, im Client und im Werkzeug tools/eh_sprechtexte.mjs.
export const saetze = text => String(text ?? '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?…]|[A-Za-zÄÖÜäöüß)]:)\s+/).filter(s => /[A-Za-zÄÖÜäöüß0-9]/.test(s));
export function sprechSchluessel(satz, sprache = 'de') {
  let h = 0x811c9dc5;
  for (const c of `${sprache}|${satz}`) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return (sprache === 'de' ? '' : sprache + '_') + h.toString(36);
}

// kleiner Zufall mit Saat (Server: Math.random; Tests: fest)
function mischen(a, rnd) { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }

// Neue Übung der Stufe: EH.faelle Fälle (alle verschieden), Knöpfe je Fall gemischt. lernen: Jan gibt Tipps, keine Zeitgrenze, wird nicht gespeichert;
// 12.12. (Gregor: „Gibt es nur die drei Fälle? … Nächster Fall oder Wiederholen einbauen“): Üben geht in jeder Stufe, mit allen Fällen der Stufe in gemischter Reihenfolge,
// auf Wunsch beginnend mit einem gewählten Fall (fallId); fallWiederholen beginnt den aktuellen Fall von vorn.
export function uebungNeu(stufe, rnd = Math.random, lernen = false, fallId = null) {
  const pool = FAELLE.filter(f => f.stufe === stufe); if (!pool.length) return null;
  let faelle = mischen(pool, rnd).map(f => f.id);
  if (!lernen) faelle = faelle.slice(0, EH.faelle);
  else if (fallId && faelle.includes(fallId)) faelle = [fallId, ...faelle.filter(x => x !== fallId)];
  const u = { stufe, faelle, i: -1, fehler: 0, zeit: 0, limit: EH.zeit[stufe] ?? 300, protokoll: [], ende: null, rnd, lernen: !!lernen };
  fallBeginnen(u); return u;
}
export function fallWiederholen(u) {
  if (!u?.lernen || u.ende || !u.fall) return false;
  u.i--; fallBeginnen(u); return true;
}
function fallBeginnen(u) {
  u.i++; const f = FALL[u.faelle[u.i]];
  const alle = [...new Set([...f.folge.flat(), ...f.ablenker])];
  u.fall = { id: f.id, knoepfe: mischen(alle, u.rnd), schritt: 0, erledigt: [], falsch: [], frueh: [], verlauf: [], befund: [], puppen: f.puppen.map(p => ({ ...p })), mini: null, geloest: false, fehler: 0,
    tipp: false, getastet: f.puppen.map(() => []), uebergabe: null };
}
export const aktuellerFall = u => (u?.fall ? FALL[u.fall.id] : null);
const griffText = (f, id) => GRIFFE[id]?.t ?? id;
const offeneGriffe = u => { const F = aktuellerFall(u), z = u.fall; return F.folge[z.schritt]?.filter(x => !z.erledigt.includes(x)) ?? []; };
const bereit = u => !!u && !u.ende && !!u.fall && !u.fall.geloest && !u.fall.mini && !u.fall.uebergabe;

// Ein Handgriff. → { ok, text } (text: Rückmeldung für die Liste)
export function griffWaehlen(u, id) {
  if (!bereit(u)) return { ok: false, text: '' };
  const F = aktuellerFall(u), z = u.fall, g = GRIFFE[id];
  if (!g || !z.knoepfe.includes(id) || z.erledigt.includes(id) || z.falsch.includes(id)) return { ok: false, text: '' };
  const offen = offeneGriffe(u);
  if (offen.includes(id)) {
    if (g.mini) { z.mini = { art: g.mini, griff: id, dauer: g.dauer ?? 0, druecke: EH.druecke, zyklen: F.folge.flat().includes('hlw_weiter') ? 1 : EH.zyklen }; z.tipp = false; return { ok: true, text: '' }; }
    return griffAusfuehren(u, id);
  }
  const spaeter = F.folge.slice(z.schritt + 1).some(s => s.includes(id));
  const fehlerText = spaeter ? zuFrueh(offen.map(x => griffText(F, x))) : (F.falsch?.[id] ?? g.falsch ?? 'Gehört hier nicht dazu.');
  if (spaeter) { if (!z.frueh.includes(id)) { z.frueh.push(id); fehler(u, id, fehlerText); } else z.verlauf.push({ id, ok: false, text: fehlerText }); }
  else { z.falsch.push(id); fehler(u, id, fehlerText); }
  return { ok: false, text: fehlerText };
}
function fehler(u, id, text) { u.fehler++; u.fall.fehler++; u.fall.verlauf.push({ id, ok: false, text }); u.protokoll.push({ fall: u.fall.id, id, text }); if (u.lernen) u.fall.tipp = true; }
function griffAusfuehren(u, id, zusatz = '') {
  const F = aktuellerFall(u), z = u.fall, g = GRIFFE[id];
  z.erledigt.push(id); z.tipp = false;
  const wirkt = { ...(g.wirkt ?? {}), ...(F.wirkt?.[id] ?? {}) }, p = z.puppen[wirkt.p ?? 0];
  if (p) for (const [k, v] of Object.entries(wirkt)) if (k !== 'p') p[k] = v;
  const befund = F.befund?.[id]; if (befund) z.befund.push(befund);
  z.verlauf.push({ id, ok: true, text: [befund, zusatz].filter(Boolean).join(' ') });
  if (F.folge[z.schritt].every(x => z.erledigt.includes(x))) z.schritt++;
  if (z.schritt >= F.folge.length) {
    if (UEBERGABE[F.id]) z.uebergabe = { reihe: mischen([0, 1, 2], u.rnd), falsch: [] };   // erst noch die Übergabe
    else z.geloest = true;
  }
  return { ok: true, text: befund ?? '' };
}
// Ergebnis eines Minispiels: { abgebrochen } oder Takt { rate (pro Minute), anteil (0–1 im Bereich) } oder Halten { fertig: true }
export function miniFertig(u, e = {}) {
  const z = u?.fall; if (!z?.mini || u.ende) return { ok: false, text: '' };
  const m = z.mini; z.mini = null;
  if (e.abgebrochen) return { ok: false, text: '' };
  if (m.art === 'takt') {
    const rate = Math.round(Number(e.rate) || 0), anteil = Math.max(0, Math.min(1, Number(e.anteil) || 0));
    const gut = anteil >= EH.taktAnteil, info = `Takt Ø ${rate}/min, ${Math.round(anteil * 100)} % im Bereich ${EH.taktMin}–${EH.taktMax}.`;
    if (!gut) fehler(u, m.griff, `${rate < EH.taktMin ? 'Zu langsam' : rate > EH.taktMax ? 'Zu schnell' : 'Zu unregelmäßig'} gedrückt (${info}) – 100–120 pro Minute, etwa wie „Stayin’ Alive“.`);
    return griffAusfuehren(u, m.griff, info);
  }
  return griffAusfuehren(u, m.griff);
}
// Übergabe: pos = Stelle in der angezeigten Reihe (die richtige Antwort ist auf dem Client nicht erkennbar)
export function uebergabeWaehlen(u, pos) {
  const z = u?.fall, ue = z?.uebergabe; if (!ue || u.ende || z.geloest) return { ok: false, text: '' };
  const k = ue.reihe[pos]; if (k == null || ue.falsch.includes(k)) return { ok: false, text: '' };
  if (k === 0) { z.uebergabe = null; z.geloest = true; z.tipp = false; z.verlauf.push({ id: 'uebergabe', ok: true, text: EH_SAETZE.uebergabeOk }); return { ok: true, text: EH_SAETZE.uebergabeOk }; }
  ue.falsch.push(k); const warum = UEBERGABE[z.id][k][1]; fehler(u, 'uebergabe', warum); return { ok: false, text: warum };
}
// Lernmodus: Jan zeigt den nächsten Schritt
export function tippGeben(u) { if (u?.lernen && u.fall && !u.ende && !u.fall.geloest) u.fall.tipp = true; }
// Klick auf das Körperbild: Befund der Zone; passt ein offener Handgriff zur Zone (Kopf: ansprechen, Atmung, Atemwege; Brust: absuchen), ist er damit erledigt,
// beim Abtasten des ganzen Körpers (sweep) zählt jede Zone einmal. Kein Fehler, nur Zeit.
export function koerperUntersuchen(u, zone, p = 0) {
  if (!bereit(u) || !ZONEN[zone]) return { ok: false, text: '' };
  const z = u.fall; p = Math.max(0, Math.min(z.puppen.length - 1, Math.round(Number(p)) || 0));
  if (!z.getastet[p].includes(zone)) z.getastet[p].push(zone);
  const offen = offeneGriffe(u), passt = (ZONE_GRIFFE[zone] ?? []).find(g => offen.includes(g) && !GRIFFE[g].mini);
  if (passt) return griffAusfuehren(u, passt);
  if (offen.includes('sweep') && z.getastet[p].length >= Object.keys(ZONEN).length) return griffAusfuehren(u, 'sweep');
  const text = zonenBefund(z.puppen[p], zone);
  z.verlauf.push({ id: 'koerper', ok: true, info: true, ort: ZONEN[zone], text, p }); return { ok: true, text };
}
// Zeit läuft nur während eines ungelösten Falls; bei Ablauf ist die Übung vorbei (nicht bestanden; beim Lernen ohne Grenze)
export function zeitSchritt(u, dt) {
  if (!u || u.ende || !u.fall || u.fall.geloest) return;
  u.zeit += dt; if (u.zeit >= u.limit && !u.lernen) uebungBeenden(u, 'zeit');
}
// nach einem gelösten Fall: nächster Fall oder Ende
export function weiter(u) {
  if (!u || u.ende || !u.fall?.geloest) return false;
  if (u.i + 1 >= u.faelle.length) uebungBeenden(u); else fallBeginnen(u);
  return true;
}
export function uebungBeenden(u, grund = '') {
  const bestanden = !u.lernen && !grund && u.fehler <= EH.fehlerMax && u.zeit <= u.limit;
  u.ende = { bestanden, lernen: !!u.lernen, grund: grund === 'zeit' ? 'Zeit abgelaufen' : grund === 'abbruch' ? 'Abgebrochen' : !u.lernen && u.fehler > EH.fehlerMax ? `Zu viele Fehler (${u.fehler}, erlaubt ${EH.fehlerMax})` : '',
    zeit: Math.round(u.zeit), fehler: u.fehler,
    faelle: u.faelle.slice(0, u.i + 1).map(id => { const f = FALL[id]; return { id, titel: f.titel, merke: f.merke, folge: f.folge.map(s => s.map(g => GRIFFE[g].t).join(' / ')), seite: f.seite, anker: f.anker,
      uebergabe: UEBERGABE[id]?.[0] ?? '', fehler: u.protokoll.filter(p => p.fall === id).map(p => ({ griff: GRIFFE[p.id]?.t ?? p.id, text: p.text })) }; }) };
  return u.ende;
}
// Ausgabe an den Client (ohne Lösung des laufenden Falls; beim Lernen mit Tipp)
export function uebungAusgabe(u) {
  if (!u) return null;
  const F = aktuellerFall(u), z = u.fall, st = EH_STUFEN[u.stufe - 1], ue = z?.uebergabe;
  const tipp = !u.lernen || !z?.tipp || z.geloest ? null : ue ? { uebergabe: ue.reihe.indexOf(0) } : { griffe: offeneGriffe(u) };
  return { stufe: u.stufe, stufeName: st.name === st.abzeichen ? st.name : `${st.name} (${st.abzeichen})`, nr: u.i + 1, anzahl: u.faelle.length, fehler: u.fehler, fehlerMax: EH.fehlerMax, zeit: Math.round(u.zeit), limit: u.limit, lernen: u.lernen,
    fall: z && { titel: F.titel, lage: F.lage, namen: F.namen ?? null, knoepfe: z.knoepfe.map(id => ({ id, t: GRIFFE[id].t, erledigt: z.erledigt.includes(id), falsch: z.falsch.includes(id) })),
      verlauf: z.verlauf.map(v => ({ t: v.info ? '' : GRIFFE[v.id]?.t ?? v.id, ok: v.ok, info: !!v.info, ort: v.ort ?? '', text: v.text, p: v.p ?? 0 })), puppen: z.puppen, mini: z.mini, geloest: z.geloest, merke: z.geloest ? F.merke : '',
      uebergabe: ue ? { mist: u.stufe >= 3, wahl: ue.reihe.map(k => ({ t: k === 0 ? UEBERGABE[F.id][0] : UEBERGABE[F.id][k][0], falsch: ue.falsch.includes(k) })) } : null, tipp },
    ende: u.ende };
}

// ---- Aufstellung am Schießstand: links hinter der Startreihe (quer positiv = links, Blick die Bahn hinauf; wie gemeinsam/standbuehne.mjs).
// Drei Übungspuppen nebeneinander (Kopf zur Bahn), die Tafel davor (zur Startreihe gedreht), dahinter Unimog und Feldbetten der Sanitätsstelle
// (gemeinsam/sanitaet.mjs sanTeile, Reihe nach links). frei(x, z, r): kein Baum, Busch, Haus, Auto. → { tafel, puppen, knien, san } oder null
export const EH_LAGE = Object.freeze({ e: -11, q: 18, puppeAbstand: 2.6, sanHinten: -7 });
// Puppen hintereinander entlang der Bahn (Kopf nach vorn), damit neben jeder Platz zum Knien ist und die Kamera hinter dem Helfer frei auf sie blickt;
// der Helfer kniet rechts neben der Brust (zur Startreihe hin), die Tafel steht vorn am Ende der Reihe.
export function ehAufstellung(m, ux, uz, frei, sanTeileFn, unimogL) {
  const welt = (e, q) => ({ x: m.x + ux * e + uz * q, z: m.z + uz * e - ux * q }), wBahn = Math.atan2(ux, uz), wLinks = Math.atan2(uz, -ux), A = EH_LAGE.puppeAbstand;
  for (const de of [0, -4, 4, -8, -12]) for (const dq of [0, 4, 8, 12, -3]) {
    const e = EH_LAGE.e + de, q = EH_LAGE.q + dq;
    const puppen = [-1, 0, 1].map(i => ({ ...welt(e + i * A, q + 2), w: wBahn }));
    const knien = [-1, 0, 1].map(i => { const k = welt(e + i * A + 0.3, q + 2 - 0.8); return { ...k, blick: Math.atan2(uz, -ux) }; });   // Blick quer zur Bahn nach links = auf die Puppe
    const t = welt(e + 1.5 * A + 1.6, q + 2), tafel = { ...t, w: Math.atan2(m.x - t.x, m.z - t.z) };   // Vorderseite zur Mitte des Stands
    const san = { ...welt(e + EH_LAGE.sanHinten, q + unimogL / 2 - 2), w: wLinks }, st = sanTeileFn(san.x, san.z, san.w);
    const ok = frei(tafel.x, tafel.z, 0.6) && puppen.every(p => frei(p.x, p.z, 1.1)) && knien.every(k => frei(k.x, k.z, 0.5))
      && [-2, 0, 2].every(v => frei(san.x + Math.sin(san.w) * v, san.z + Math.cos(san.w) * v, 1.5)) && st.betten.every(b => frei(b.x, b.z, 1.1));
    if (ok) return { tafel, puppen, knien, san };
  }
  return null;
}
