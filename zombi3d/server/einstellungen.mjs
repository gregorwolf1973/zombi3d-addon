// Einstellungen des Spiels: werden auf der Verwaltungsseite (HA-Seitenleiste, server/verwaltung.mjs) geändert und gelten sofort.
// Gespeichert in /data/einstellungen.json (Prinzip und `EinstellungsDatei` aus dem 2D-Vorbild zombies-addon/zombies/server/einstellungen.mjs).
// Zwei Formen: die gespeicherte (`grundwerte`/`bereinige`: Gruppen, Werte je Level unter zombies.level[id]) und die flache Laufzeitform für das
// aktive Level (`laufzeit`), mit der Raum, Zombies, Behälter und Sprache rechnen. Add-on-Optionen gibt es nur noch für STUN/TURN (`iceAus`).
import { fuerSpielart, kriegLaufzeit } from './spielart.mjs';
import { ZEIT_VORGABE } from '../gemeinsam/tageszeit.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { ZOMBIE_NORMAL, ZOMBIE_TYPEN_COMIC, ZOMBIE_TYPEN_ZIVIL, ZOMBIE_TYPEN_MILITAER, ZOMBIE_SPAWN, ZOMBIE_NAMEN, ZOMBIE_ART, ZOMBIE_GRUPPEN, zombieGruppe, HELDEN_STANDARD, HELDEN_KRIEG_NEU, HELDEN_NAMEN } from '../gemeinsam/regeln.mjs';
import { LEVEL_KATALOG, katalogEintrag, bereinigeFolge, aktiveFolge } from '../gemeinsam/levelkatalog.mjs';
import { hashe, hashGueltig, SU_MIN_LAENGE } from './superuser.mjs';
import { bereinigeWaffen, waffenVorgabe, waffenUmstellen, WAFFEN_STAND, WAFFEN_LISTE, SCHUSS_TON_AUSWAHL } from '../gemeinsam/waffenwerte.mjs';
import { INFEKT_CHANCE, INFEKT_MINUTEN, INFEKT_FOLGEN } from '../gemeinsam/ansteckung.mjs';
import { WURF_WAHL, WURF_STANDARD } from '../gemeinsam/wurf.mjs';
import { CODE_MAX } from './zugang.mjs';
import { START_KATALOG } from '../gemeinsam/startausruestung.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { KI_AUS } from './ki_staerke.mjs';
import { EGO_ARME, EGO_ARME_VORGABE } from '../gemeinsam/egoarme.mjs';
import { bereinigeToene, bereinigeMusikLevel, bereinigeRadio, bereinigeTonNamen, TON_KATALOG, TON_VORGABE, MUSIK_LEVEL_VORGABE } from '../gemeinsam/toene.mjs';

const F = (k, name, vor, min, max, mehr = {}) => ({ k, name, vor, min, max, ...mehr });
const B = (k, name, vor, mehr = {}) => ({ k, name, vor, bool: true, ...mehr });
const W = (k, name, vor, mehr = {}) => ({ k, name, vor, wahl: true, ...mehr });   // Auswahl aus `optionen` ({ id, name })
const T = (k, name, vor, mehr = {}) => ({ k, name, vor, text: true, ...mehr });   // Textfeld: Webadresse (http/https) oder leer

// Werte je Level (Tabelle zombies.level[id], Vorbild: „Zombies je Level“); dazu je Level die Zombie-Arten (arten: { name: bool })
export const LEVEL_FELDER = [
  F('grund', 'Zombies: Grundzahl', 8, 0, 200, { hilfe: 'Zombies draußen = Grundzahl + je Spieler × Spielerzahl' }),
  F('jeSpieler', 'Zombies je Spieler', 5, 0, 60),
  F('hoechstens', 'Zombies gleichzeitig höchstens', 40, 10, 150, { ganz: true, hilfe: 'Obergrenze für alle lebenden Zombies, auch Horden und Wellen; Überzählige verschwinden außer Sicht' }),
  F('lp', 'Lebenspunkte', 100, 1, 5000),
  F('schaden', 'Schaden je Schlag', 12, 0, 100, { hilfe: 'ein Schlag alle 0,9 s' }),
  F('tempo', 'Tempo beim Jagen', 15, 3, 40, { einheit: 'km/h' }),
  F('sicht', 'Sichtweite', 21, 3, 80, { einheit: 'm' }),
  F('horde', 'Horde: Zombies je Spieler', 8, 0, 100, { hilfe: '0 = keine Horden' }),
  F('hordeStart', 'Erste Horde nach', 90, 5, 3600, { einheit: 's' }),
  F('hordeAbstand', 'Abstand der Horden', 360, 20, 7200, { einheit: 's' }),
  F('hordeDauer', 'Horde löst sich auf nach', 600, 30, 7200, { einheit: 's' }),
  // 0.15.0: Aufgaben und Quiz je Level (server/aufgaben.mjs, server/quiz.mjs); titel = Zwischenüberschrift in der Verwaltung
  F('aufgaben', 'Aufgaben gleichzeitig', 3, 0, 3, { ganz: true, titel: 'Aufgaben', hilfe: '0 = keine Aufgaben' }),
  F('aufgabenBelohnung', 'Belohnung', 100, 0, 500, { einheit: '%', hilfe: 'Munition und Verbandszeug für jeden Spieler; 0 = keine' }),
  F('aufgabenUmfang', 'Umfang der Aufgaben', 100, 25, 400, { einheit: '%', hilfe: 'Stückzahlen (Zombies, Behälter, Gegenstände)' }),
  F('aufgabenPause', 'Neue Aufgabe nach', 30, 0, 3600, { einheit: 's', hilfe: 'Pause nach einer erledigten Aufgabe' }),
  F('quizChance', 'Quizfrage beim Durchsuchen', 30, 0, 100, { einheit: '%', titel: 'Quiz', hilfe: 'Wahrscheinlichkeit je Behälter; 0 = kein Quiz' }),
  F('quizBonus', 'Zusatzfunde bei richtiger Antwort', 2, 0, 6, { ganz: true, hilfe: 'Waffen, Munition, Verbandszeug' }),
  // 0.16.0: welche Fahrzeuge in diesem Level fahrbar sind (server/fahren.mjs)
  B('fzPanzer', 'Panzer fahrbar', true, { titel: 'Fahrzeuge', hilfe: 'Leopard und Marder, ohne Schlüssel' }),
  B('fzLkw', 'Unimog fahrbar', true, { hilfe: 'ohne Schlüssel' }),
  B('fzPkw', 'Autos fahrbar', true, { hilfe: 'mit Autoschlüssel aus dem Durchsuchen' }),
  B('fzPolizei', 'Polizeiwagen fahrbar', true, { hilfe: 'mit Autoschlüssel; Blaulicht und Martinshorn' }),
  // E7: weitere Fahrzeuge
  B('fzLaster', 'Lastwagen fahrbar', true, { hilfe: 'mit Autoschlüssel; 3 Plätze' }),
  B('fzBus', 'Bus fahrbar', true, { hilfe: 'mit Autoschlüssel; 20 Plätze, großer Wendekreis' }),
  B('fzFeuerwehr', 'Feuerwehr fahrbar', true, { hilfe: 'ohne Schlüssel; Blaulicht und Martinshorn, 6 Plätze' }),
  B('fzRtw', 'Rettungswagen fahrbar', true, { hilfe: 'ohne Schlüssel; Blaulicht und Martinshorn' }),
  // 0.32.0: Menschen und Zivilverkehr zu Spielbeginn (server/menschen.mjs, server/verkehr.mjs)
  F('menschen', 'Menschen zu Spielbeginn', 12, 0, 40, { ganz: true, titel: 'Menschen und Verkehr', hilfe: 'in der Nähe des Startplatzes; sie fliehen vor Zombies, Gebissene werden selbst welche; 0 = keine' }),
  F('zivilautos', 'Zivilautos zu Spielbeginn', 4, 0, 8, { ganz: true, hilfe: 'fahren mit Fahrer durch die Straßen; 0 = keine' }),
  F('autoFlucht', 'Autos werden verlassen', 50, 0, 100, { einheit: '%', hilfe: 'Chance, dass die Insassen anhalten und weglaufen, wenn Zombies ans Auto kommen; selten auch ohne Grund. Das leere Auto kann gefahren werden; 0 = nie' }),
  F('verwandlung', 'Verwandlung spätestens nach', 180, 0, 900, { einheit: 's', hilfe: 'Gebissene stehen nach 30 s bis zu diesem Wert als Zombie auf; 0 = keine Verwandlung (sie bleiben liegen)' }),
  // 0.42.0 Paket D: Ansteckung durch Zombiebisse (server/ansteckung.mjs)
  B('ansteckung', 'Ansteckung durch Zombiebisse', true, { titel: 'Ansteckung', hilfe: 'Bisse können Spieler und Bots anstecken: Tempo ×0,85, grüner Bildrand, Restzeit im Bild; heilt die Spritze; aus: nie' }),
  F('ansteckChance', 'Ansteckungs-Chance je Biss', INFEKT_CHANCE, 0, 100, { einheit: '%', hilfe: 'Vorgabe wie im 2D-Spiel (12 %)' }),
  F('ansteckMinuten', 'Zeit bis zur Folge', INFEKT_MINUTEN, 1, 600, { einheit: 'min', hilfe: 'Vorgabe 90 min (2D: 5400 s); die Uhr ruht im Safehouse' }),
  // 0.49.0: Drei-Tage-Bogen (server/bogen.mjs)
  B('bogen', 'Drei-Tage-Bogen bis zur Evakuierung', true, { titel: 'Spielablauf', hilfe: 'Tag 1 Safehouse sichern, jede Nacht verschanzen (Horden ziehen zum Safehouse), dazwischen Menschen retten, am letzten Tag Benzin bringen und den Bus rufen; aus: Evakuierung nach erledigten Aufgaben wie bisher' }),
  F('bogenTage', 'Tage bis zur Evakuierung', 3, 2, 5, { ganz: true }),
  F('bogenMenschen', 'Menschen retten je Rettungstag', 10, 1, 30, { ganz: true }),
  F('bogenBenzin', 'Benzinkanister am letzten Tag', 2, 0, 10, { ganz: true }),
  // 0.48.0 Paket E: Zombies ruhen tagsüber (server/zombies.mjs, server/zombie_ki.mjs)
  B('tagruhe', 'Zombies ruhen tagsüber', true, { titel: 'Tagruhe', hilfe: 'tagsüber dösen sie in kleinen Gruppen in Häusern; Lärm, Nähe oder Treffer wecken sie; im Tageslicht sehen sie kaum (nur 1/4 der Sichtweite). Horden nur nachts, ab der Dämmerung kommen alle heraus' }),
  F('tagDraussen', 'Tagsüber draußen höchstens einer je', 120, 10, 3600, { einheit: 's', hilfe: 'so selten erscheint tagsüber ein Zombie im Freien' }),
  B('milPanzer', 'Panzer an den Posten feuern auf Zombiegruppen', true, { titel: 'Bundeswehr', hilfe: 'der Leopard an jedem Posten schießt auf Gruppen ab 3 Zombies (25–160 m), nie in die Nähe von Spielern; der Knall lockt weitere Zombies an' }),
  F('milRuhe', 'Kein Zombie-Nachschub im Umkreis der Posten', 70, 0, 200, { einheit: 'm', hilfe: 'hier ist man ziemlich sicher; 0 = überall Nachschub' }),
  F('milFall', 'Posten fallen am Abend von Tag', 3, 0, 20, { ganz: true, hilfe: '0 = nie. Eine Spielstunde vor der Dämmerung kommt eine Funkwarnung, nachts greift eine Horde an, die Soldaten werden zu Flecktarn-Zombies; danach liegt Beute am Posten' }),
  B('milSterblich', 'Zombies können die Wachen töten', true, { titel: 'Bundeswehr', hilfe: 'eine Wache hält etwa zehn Bisse aus; ist keine mehr da, ist der Posten gefallen' }),
  B('milVor', 'Panzer fahren auf die Zombies vor', true, { titel: 'Bundeswehr', hilfe: 'der Marder rückt ab 5 Zombies im Umkreis von 100 m bis zu 25 m vor, der Leopard ab 15 ein kurzes Stück; danach fahren sie zurück' }),
  F('milAngriff', 'Großangriff, wenn alle Spieler an einem Posten sind: Zombies', 150, 0, 400, { ganz: true, hilfe: 'einmal je Posten und Spiel; sie kommen in Wellen. 0 = aus' }),
  F('milMunition', 'Munition in Behältern nahe den Posten', 25, 0, 100, { einheit: '%', hilfe: 'Anteil der sonst gefundenen Munition im Umkreis von 80 m um die Posten' }),
  W('ansteckFolge', 'Folge der Ansteckung', 'boden', { optionen: INFEKT_FOLGEN, hilfe: '„Am Boden“: die Figur geht zu Boden, normaler Ablauf mit Wiederbeleben/Neustart (ein Medikit hilft dann nicht); „Wird zum Zombie“: an ihrer Stelle entsteht ein Zombie, die Figur startet neu. Gilt auch für Bots' }),
];
// Werfende Zombie-Arten (je Level und Art, Verwaltung → Zombie-Arten): welche Arten aus Abstand mit Steinen/Dosen werfen und wie
export const WERFER_FELDER = [
  B('an', 'Wirft aus Abstand', false, { hilfe: 'aus: Nahkämpfer wie alle anderen' }),
  F('abstand', 'Wurfabstand', 11, 4, 30, { einheit: 'm', hilfe: 'diesen Abstand hält er; kommt man näher als etwa die Hälfte, weicht er zurück' }),
  F('takt', 'Wurftakt', 2.5, 0.8, 15, { einheit: 's', hilfe: 'Pause zwischen zwei Würfen' }),
  F('schaden', 'Schaden je Treffer', 8, 0, 100),
  W('geschoss', 'Wurfgeschoss', 'zufall', { optionen: WURF_WAHL }),
  F('genau', 'Treffgenauigkeit', 60, 0, 100, { einheit: '%', hilfe: '100 = trifft einen stehenden Spieler immer; wer läuft, kann ausweichen' }),
];
export const werferVorgabe = art => ({ ...Object.fromEntries(WERFER_FELDER.map(f => [f.k, f.vor])), an: WURF_STANDARD.includes(art) });
// Werte für alle Level, in Gruppen (gespeichert als werte[gruppe.id][feld.k])
export const GRUPPEN = [
  { id: 'spielart', titel: 'Spielart', felder: [
    W('art', 'Was wird gespielt?', 'zombies', { optionen: [{ id: 'zombies', name: 'Zombieapokalypse' }, { id: 'gefecht', name: 'Krieg' }] }),
  ] },
  { id: 'truppen', titel: 'Feindliche Soldaten', felder: [
    // 0.99.81 Paket 2: ein Schalter für alles darunter (gemeinsam/gegner.mjs STUFE, wirkt über server/aufgaben.mjs verschaerfen und server/gegner_ki.mjs)
    W('stufe', 'Schwierigkeit', 'normal', { optionen: [{ id: 'leicht', name: 'leicht' }, { id: 'normal', name: 'normal' }, { id: 'schwer', name: 'schwer' }], titel: 'Schwierigkeit', hilfe: 'wirkt zusätzlich auf die Werte unten: leicht = 30 % weniger Gegner, seltener Angriffe und Artillerie, kleinere Trupps, Feinde treffen Spieler und Bots seltener und schwächer; schwer = 30 % mehr und stärker' }),
    F('einschlag', 'Zufälliger Einschlag (Granate oder Fliegerbombe) alle', 300, 0, 3600, { einheit: 's', hilfe: 'irgendwo 40 bis 110 m um einen Spieler, trifft auch Spieler und Soldaten; 0 = aus' }),
    F('aufklaerung', 'Feindliche Aufklärungsdrohne (ruft Artillerie) alle', 360, 0, 3600, { einheit: 's', hilfe: 'kreist hoch über den Spielern; wer länger im Freien gesehen wird, bekommt Artilleriefeuer. Häuser, Nebel und Liegen helfen, abschießen geht; 0 = aus' }),
    F('grund', 'Soldaten gleichzeitig: Grundzahl', 4, 0, 40, { ganz: true }),
    F('jeSpieler', 'dazu je Spieler', 10, 0, 30, { ganz: true, hilfe: 'Bots zählen halb' }),
    F('hoechstens', 'höchstens gleichzeitig', 40, 0, 80, { ganz: true, hilfe: 'gilt für alle feindlichen Soldaten zusammen, auch für Großangriffe, Kolonnen und Aufträge; 0 = keine Grundbesetzung' }),
    F('trupp', 'Männer je Trupp', 5, 2, 10, { ganz: true, hilfe: 'jeder Trupp hat ein Maschinengewehr' }),
    F('haeuser', 'Besetzte Häuser jenseits der Linie (gleichzeitig)', 5, 0, 30, { ganz: true, hilfe: 'die Besatzung schießt aus den Fenstern, oft aus dem Obergeschoss, und wechselt nach ein paar Feuerstößen das Fenster; zählt nicht zu den Trupps; 0 = keine' }),
    F('jeHaus', 'Soldaten je besetztem Haus', 3, 1, 6, { ganz: true, hilfe: 'einer davon mit Maschinengewehr' }),
    B('feindhaeuser', 'Jedes 7. Haus im Feindgebiet besetzt', true, { hilfe: 'feste Häuser jenseits der Linie mit 2–4 Mann an den Fenstern oben und unten; sie eröffnen das Feuer erst ab 50 m und gehen danach hinter der Wand in Deckung oder wechseln das Fenster. Besetzt, sobald jemand auf 160 m herankommt (höchstens 8 zugleich); ersetzt die zufällig besetzten Häuser' }),
    B('dachschuetzen', 'Schützen auf Hochhausdächern (Kertsch)', true, { hilfe: 'auf den Dächern der Hochhäuser jenseits der Linie stehen ein oder zwei Mann hinter der Brüstung, höchstens auf 3 Dächern zugleich; die ersten Schüsse gehen daneben. Hinauf geht es durch die Stahltür im 1. Obergeschoss (Taste E)' }),
    F('abstand', 'Pause zwischen zwei Trupps', 25, 5, 300, { einheit: 's' }),
    F('hinterhalt', 'Trupps, die sich in den Hinterhalt legen', 35, 0, 100, { einheit: '%', hilfe: 'sie lauern versteckt und schießen erst aus der Nähe oder wenn man sie beschießt' }),
    W('auflauern', 'Auflauern im Feindgebiet', 'mittel', { optionen: [{ id: 'aus', name: 'aus' }, { id: 'selten', name: 'selten' }, { id: 'mittel', name: 'mittel' }, { id: 'oft', name: 'oft' }], hilfe: 'wer zu Fuß durchs Feindgebiet geht, dem lauern ein oder zwei Mann auf: hinter Hecken, Mauern und Wracks, in Nischen, an Fenstern (mittel: etwa alle 80 bis 150 m, danach 1 bis 2 Minuten Ruhe). Wer rennt, wird weit gehört; wer schleicht, hört sie zuerst. Sie zählen zur Höchstzahl' }),   // 24.12. server/auflauern.mjs
    // 10.12. Panzerschützen (gemeinsam/gegner.mjs RAKETE_ZIEL): Rakete auf Fahrzeuge und Gruppen ab 5 Gegnern; dieser Schalter erlaubt sie auch gegen Häuser, Fenster und Stellungen
    B('raketeDeckung', 'Panzerfaust/RPG auch auf Gegner in Häusern, an Fenstern und in Stellungen', false, { hilfe: 'Panzerschützen beider Seiten schießen ihre Rakete sonst nur auf Fahrzeuge und auf Gruppen ab 5 Gegnern dicht beieinander, auf einzelne Soldaten nehmen sie das Gewehr. Jeder hat 3 Raketen.' }),
    F('sichtTag', 'Sichtweite am Tag', 150, 10, 250, { einheit: 'm', hilfe: 'so weit entdecken sie Spieler, Bots und Wachen bei freier Sicht' }),
    F('sichtNacht', 'Sichtweite in dunkler Nacht', 35, 5, 250, { einheit: 'm', hilfe: 'in der Dämmerung gleitend dazwischen; wer die Taschenlampe an hat oder gerade geschossen hat, wird so weit wie am Tag gesehen' }),
    F('linie', 'Demarkationslinie: Abstand vom Safehouse nach Nordosten', 120, 30, 600, { einheit: 'm', hilfe: 'der Gegner kommt immer aus Nordosten, von jenseits dieser Linie; sie ist auf der Karte eingezeichnet' }),
    B('ziele', 'Feindliche Fahrzeuge als Ziele aufstellen', true, { hilfe: 'T-90, BTR-82 und Buk stehen abseits auf Straßen; wirkt ab neuem Spiel' }),
    // 0.96.0 Bundeswehr-Stützpunkt (server/stuetzpunkt.mjs): Zelte, Feldküche, Nachschub und Wachen auf dem Parkplatz bei Pkt 0203–0304; drei Panzerhaubitzen feuern nur als Kulisse, weichen Aufklärungsdrohnen in den Wald (Pkt 0504) aus
    B('stuetzpunkt', 'Bundeswehr-Stützpunkt', true, { hilfe: 'Lager auf dem Parkplatz mit Zelten, Feldküche, Nachschub-Lkw und Wachen; dahinter drei Panzerhaubitzen 2000 (feuern nur zur Kulisse, ohne Einschläge) mit einem Skyranger; vor feindlichen Aufklärungsdrohnen weichen sie in den Wald aus; wirkt ab neuem Spiel' }),
    // 0.99.0 Häuserkampf (server/haeuserkampf.mjs): Trupps stürmen besetzte Häuser – Annäherung an die Wand mit Feuerschutz, Tür eintreten, Handgranate, Räumen Raum für Raum bis ins Obergeschoss
    B('haeuserkampf', 'Häuserkampf', true, { hilfe: 'Etwa alle 4 Minuten stürmt ein Trupp ein von Gegnern besetztes Haus (Bundeswehr gegen Häuser der Seite N, Seite N gegen Häuser der Bundeswehr oder mit Spielern darin): Er nähert sich im toten Winkel der Hauswand, ein Teil gibt Feuerschutz auf die Fenster, vier Mann stellen sich in einer Reihe an der Tür an, einer tritt sie ein, einer wirft eine Handgranate in den ersten Raum (nie, wenn eigene Leute drin sind), dann räumen sie Raum für Raum („Raum frei!“) und über die Treppe das Obergeschoss. Die Verteidiger wechseln dann nicht mehr ans Fenster, sondern halten Eingang und Treppe' }),
    // 0.99.0 Fahrzeugwache (server/fahrzeugwache.mjs): verlassene Militärfahrzeuge werden von 4 Soldaten der Gegenseite bewacht
    B('fahrzeugwache', 'Wachen an verlassenen Fahrzeugen', true, { hilfe: 'Steht ein Panzer, Schützenpanzer oder Lkw etwa 45 Sekunden ohne Besatzung (verlassen von Spielern oder Soldaten), schickt die Gegenseite 4 Soldaten: Sie kommen außer Sicht, sichern das Fahrzeug rundum aus der Deckung (nicht einsteigen!), feuern auf jeden Feind und bleiben, bis sie ausgeschaltet sind. Höchstens 3 bewachte Fahrzeuge je Seite; fährt das Fahrzeug weg, lösen sie sich auf' }),
    // 0.99.0 Streifen (server/streifen.mjs): je Seite drei Zwei-Mann-Streifen auf Rundwegen im eigenen Hinterland
    B('streifen', 'Streifen im Hinterland', true, { hilfe: 'Je Seite gehen drei Streifen zu zwei Mann 150–700 m hinter der Linie einen Rundweg über Straßen und Wege ab: im Schritt mit gesenkter Waffe, an 4–6 Punkten bleiben sie stehen und schauen sich um. Bei Feindkontakt kämpfen sie und melden ihn über Funk, danach gehen sie weiter. Gefallene Streifen werden nach 3–5 Minuten ersetzt (außer Sicht der Gegenseite). Sie sind nur unterwegs, wenn ein Spieler in der Nähe ist (etwa 500 m)' }),
    B('bergen', 'Feind birgt seine Toten', true, { hilfe: 'Ist es um einen gefallenen Soldaten von Seite N 60 Sekunden lang ruhig, gehen zwei Soldaten hin, knien 6 Sekunden neben ihm und legen einen Leichensack an den nächsten Straßenrand. Höchstens 40 Säcke, der älteste verschwindet. Der Bergetrupp ist abgelenkt, bei Beschuss kämpft er' }),
    B('stellungen', 'Stellungen an Kreuzungen', true, { hilfe: 'Die Bundeswehr hält bis zu 16 Stellungen an wichtigen Kreuzungen im eigenen Gebiet, mindestens 120 m auseinander: Sandsackwälle an der Ecke zum Feind, dahinter 2 bis 3 Soldaten mit MG, an großen Kreuzungen dazu ein Puma. Die Besatzung bleibt in der Stellung und meldet Feindkontakt über Funk. Gefallene werden nach 4 bis 6 Minuten ersetzt. Besetzt sind die Stellungen nur, wenn ein Spieler in der Nähe ist (etwa 400 m)' }),
    B('hallen', 'Besetzte Großhallen', true, { hilfe: 'In den Großhallen mit Galerie hat sich meist der Feind festgesetzt (etwa 8 von 10 Hallen), unten und oben auf der Galerie. Dazu gibt es den Auftrag „Halle einnehmen“. Besetzt sind die Hallen nur, wenn ein Spieler in der Nähe ist (etwa 230 m)' }),
    // 0.99.40 Gregor: „Ich möchte einstellen können, wie viele Panzer welchen Typs, wie viele Soldaten bei den jeweiligen Angriffen beteiligt sind, und wann oder wie oft sie vorkommen.“
    // Die Fahrzeuge kommen aus dem Vorrat außerhalb der Karte (gemeinsam/postenpanzer.mjs KOLONNEN_MEHR); reicht er nicht, fahren weniger.
    F('gegenwehr', 'Gegenwehr gegen Fahrzeuge', 1, 0, 2, { ganz: true, hilfe: 'bei Aufträgen: Panzerabwehrtrupps auf Leopard, Marder, Puma und Skyranger, die näher als 500 m am Ziel sind; 0 = aus, 1 = normal, 2 = stark' }),
    F('grossangriff', 'Großangriff der Seite N alle', 900, 0, 7200, { einheit: 's', titel: 'Angriffe: Großangriff (Seite N)', hilfe: 'Panzer, Schützenpanzer und Infanterie der Seite N greifen zugleich an; die Bundeswehr stößt mit Leopard, Marder und Infanterie dagegen vor; 0 = aus' }),
    F('gaRuhe', 'Ruhe nach einem Großangriff', 120, 0, 900, { einheit: 's', hilfe: 'keine neuen Trupps, Kolonnen, Aufklärungsdrohnen und Zufallseinschläge der Seite N; der Funk meldet Beginn und Ende; 0 = keine Ruhephase' }),   // 0.99.85
    W('gaOrt', 'Wo der Feind einbricht', 'gemischt', { optionen: [{ id: 'gemischt', name: 'meist irgendwo an der Front' }, { id: 'front', name: 'irgendwo an der Front' }, { id: 'nah', name: 'nahe bei den Spielern' }], hilfe: 'Die Einbruchstelle wechselt; Funk, Auftragsliste und Karte nennen den Planquadrat-Punkt. „Meist irgendwo“: etwa jeder dritte Angriff kommt nahe bei einem Spieler' }),   // 13.12.
    F('gaStellen', 'Stellen an der Linie', 3, 1, 4, { ganz: true, hilfe: 'zufällig eine weniger bis so viele, 70 bis 130 m auseinander' }),
    F('gaT80', 'Kampfpanzer T-90 je Stelle', 1, 0, 3, { ganz: true }),
    F('gaBtr', 'Schützenpanzer BTR-82 je Stelle', 1, 0, 3, { ganz: true }),
    F('gaMann', 'Infanterie je Stelle', 6, 0, 20, { ganz: true, hilfe: 'dazu sitzen auf dem T-90 oft 3 bis 5 Mann auf (bei „Vorrücken mit Infanterie“)' }),
    B('gsAn', 'Gegenstoß der Bundeswehr', true, { titel: 'Angriffe: Gegenstoß (Bundeswehr)', hilfe: 'antwortet auf einen Großangriff und stößt gegen dessen stärkste Stelle vor; der Leopard fährt voraus, der Marder gibt Feuerschutz' }),
    F('gsNach', 'Gegenstoß spätestens nach', 120, 10, 900, { einheit: 's', hilfe: 'gerechnet ab Beginn des Großangriffs' }),
    F('gsVerlust', 'oder sobald der Großangriff verloren hat', 33, 5, 100, { einheit: '%' }),
    F('gsLeopard', 'Kampfpanzer Leopard', 1, 0, 3, { ganz: true }),
    F('gsMarder', 'Schützenpanzer Marder', 1, 0, 3, { ganz: true }),
    F('gsMann', 'Panzergrenadiere', 12, 0, 30, { ganz: true, hilfe: 'fahren im Marder mit und sitzen 120 bis 150 m vor dem Ziel ab, bei Feindkontakt schon früher; dann folgen sie dem Leopard, ohne Marder gehen sie von Anfang an zu Fuß' }),
    F('kolonne', 'Panzerkolonne alle', 360, 0, 3600, { einheit: 's', titel: 'Angriffe: Panzerkolonnen', hilfe: 'je Seite; fährt über die Straßen heran, hält in Sichtweite, die Infanterie sitzt ab, Panzer und Schützenpanzer feuern; 0 = aus' }),
    F('koT80', 'Seite N: Kampfpanzer T-90', 2, 0, 4, { ganz: true }),
    F('koBtr', 'Seite N: Schützenpanzer BTR-82', 1, 0, 3, { ganz: true }),
    F('koKamaz', 'Seite N: Lkw Kamaz', 1, 0, 3, { ganz: true }),
    F('koBoxer', 'Bundeswehr: Radpanzer Boxer', 3, 0, 4, { ganz: true }),
    F('koLeopard', 'Bundeswehr: Kampfpanzer Leopard', 0, 0, 3, { ganz: true }),
    F('koMarder', 'Bundeswehr: Schützenpanzer Marder', 0, 0, 3, { ganz: true }),
    F('koPuma', 'Bundeswehr: Schützenpanzer Puma', 0, 0, 3, { ganz: true }),
    // 0.97.0 Infanterie rückt mit Panzern vor (server/vorruecken.mjs): Bundeswehr-Panzer mit Infanterie im Gänsemarsch dahinter, Seite N mit Aufgesessenen (oft ohne Infanterie)
    B('vorruecken', 'Infanterie rückt mit Panzern vor', true, { titel: 'Angriffe: Vorrücken mit Infanterie', hilfe: 'Abwechselnd rückt ein Leopard/Marder der Bundeswehr mit Infanterie im Gänsemarsch dahinter und ein T-90 der Seite N vor (dort sitzt oft Infanterie auf, oft fährt er allein); der Panzer fährt langsam ohne zu warten und hält nur bei Feindkontakt, die Infanterie sitzt ab und geht in Deckung; die Bundeswehr-Infanterie bekämpft zuerst Panzerabwehrschützen' }),
    F('vrAlle', 'Vorrücken etwa alle', 300, 60, 3600, { einheit: 's', hilfe: 'abwechselnd die Seiten' }),
    F('vrMann', 'Bundeswehr: Infanterie hinter dem Panzer', 6, 0, 20, { ganz: true }),
    F('vrReiter', 'Seite N: Aufgesessene auf dem T-90 höchstens', 5, 0, 8, { ganz: true, hilfe: 'zufällig 3 bis so viele' }),
    F('vrOhne', 'Seite N: T-90 ohne Infanterie', 20, 0, 100, { einheit: '%' }),
    F('lp', 'Lebenspunkte', 100, 20, 500),
    F('schaden', 'Waffenschaden', 100, 0, 300, { einheit: '%' }),
    F('genau', 'Treffgenauigkeit', 100, 10, 200, { einheit: '%' }),
    // 0.94.0 Aufträge der Bundeswehr (server/auftraege.mjs): Zerstören, Halten (Nachschub-LKW), Abholpunkt, Gefangene befreien; Ziele nennen einen Gitterpunkt („Pkt 4712“)
    B('auftraege', 'Aufträge für die Bundeswehr', true, { titel: 'Aufträge', hilfe: 'Zerstören, Punkt halten, Abholpunkt erreichen, Gefangene befreien; Meldung per Funk, Marke auf der Karte' }),
    F('auftragAnzahl', 'Aufträge gleichzeitig', 1, 1, 2, { ganz: true }),
    F('auftragPause', 'Neuer Auftrag nach', 45, 0, 3600, { einheit: 's', hilfe: 'Pause nach einem erledigten oder gescheiterten Auftrag; auch bis zum ersten' }),
    W('botAuftrag', 'Bots gehen selbständig zum Auftrag', 'mit', { optionen: [{ id: 'mit', name: 'mit mir (höchstens 40 m voraus)' }, { id: 'voraus', name: 'voraus, auch ohne mich' }, { id: 'aus', name: 'aus (nur auf Befehl)' }], hilfe: 'Zwei Gruppen springen im Wechsel von Deckung zu Deckung, am Ziel suchen sie die Gegner und halten ringsum. Befehle (Taste Q) gehen vor; „Zum Auftrag“ schickt sie auch bei „aus“ los' }),
    F('auftragFrist', 'Frist für Aufträge', 25, 0, 120, { einheit: 'min', hilfe: 'Zerstören, Gefangene, Stellungen räumen, Abholen: danach gescheitert, außer jemand ist am Ziel (150 m); 0 = keine Frist. Eine Änderung gilt auch für den laufenden Auftrag' }),
    F('auftragHalten', 'Haltezeit beim Auftrag „Punkt halten“', 4, 1, 30, { einheit: 'min', hilfe: 'so lange muss mindestens ein Spieler im Umkreis von 30 m bleiben; dann bringt ein Nachschub-LKW Munition, Verbände und Helm' }),
    F('auftragAbschnitt', 'Dauer beim Auftrag „Abschnitt halten“', 6, 1, 30, { einheit: 'min', hilfe: 'so lange muss die Linie zwischen den beiden Lichtsäulen gegen die Angriffswellen gehalten werden; verloren, wenn 3 Feinde länger als 20 s dahinter sind' }),
    // 0.99.45 Paket B: Runden mit Steigerung (server/aufgaben.mjs runde); seit 0.99.81 mit Einsatzende (siegRunden)
    F('rundeAuftraege', 'Neue Runde nach … erfüllten Aufträgen', 5, 0, 50, { ganz: true, titel: 'Runden', hilfe: 'dann meldet der Funk „Lage verschärft sich“: mehr Soldaten gleichzeitig, größere Trupps, häufiger Panzerkolonnen, Großangriffe, Artillerie und Einschläge, bei jedem Auftrag mehr Widerstand; 0 = aus (dann auch kein Einsatzende)' }),
    F('rundeSteigerung', 'Steigerung je Runde', 25, 0, 100, { einheit: '%', hilfe: 'so viel mehr Gegner bzw. so viel kürzere Abstände je Runde gegenüber der Einstellung oben' }),
    // 0.99.81 Paket 1 „Einsatz mit Ende“ (server/einsatz.mjs)
    F('siegRunden', 'Einsatz endet nach … Runden', 3, 0, 20, { ganz: true, titel: 'Einsatzende', hilfe: 'danach der Endkampf: ein letzter, verstärkter Großangriff. Zerschlagen oder 10 Minuten gehalten = Sieg; liegen alle Mitspieler der Bundeswehr am Boden = Niederlage; 0 = endlos' }),
    F('schiffMin', 'Kertsch: Das Schiff läuft aus nach', 15, 5, 60, { einheit: 'min', ganz: true, hilfe: 'Endkampf im dritten Gebiet: So lange bleibt Zeit, den Frachter zu versenken' }),
    F('siegNeu', 'Neues Spiel nach dem Einsatzende nach', 30, 5, 600, { einheit: 's' }),
    // 24.12. Feldzug (server/feldzug.mjs): Geretsried → Königsdorf → …
    B('feldzug', 'Feldzug: nach dem gewonnenen Endkampf geht es im nächsten Gebiet weiter', true, { titel: 'Feldzug', hilfe: 'erst Geretsried, dann Königsdorf; die Ausrüstung bleibt, erfüllte Aufträge und Schäden werden je Gebiet gespeichert. Wie viele Aufträge nötig sind, bestimmen „Neue Runde nach“ mal „Einsatz endet nach“. Aus = das Spiel bleibt im aktiven Level' }),
    // 60 m: Die Linie folgt Straßen und springt; so liegen die drei Runden wirklich auseinander, und in Runde 1 bleibt genug Feindgebiet für alle Aufträge (bei 400 m fanden „Gefangene“ und „Räumen“ keinen Platz)
    F('feldzugFront', 'Geretsried: Der Feind rückt je Runde näher um', 60, 0, 200, { einheit: 'm', hilfe: 'nur im Feldzug: Die Demarkationslinie beginnt weiter weg und erreicht in der letzten Runde den oben eingestellten Abstand; 0 = sie bleibt stehen' }),
  ] },
  { id: 'kampf', titel: 'Kampf', felder: [
    F('startMagazine', 'Reserve-Magazine beim Start', 2, 0, 20, { hilfe: 'Pistole, je 15 Schuss; gilt für neu beitretende Spieler' }),
    F('waffenSchaden', 'Waffenschaden', 100, 10, 500, { einheit: '%' }),
    F('schlagSchaden', 'Faustschlag', 25, 1, 1000, { hilfe: 'Schaden der Faust; Messer und Schläger im selben Verhältnis' }),
    B('friendlyFire', 'Schüsse treffen Mitspieler', false),
    B('nurKopf', 'Kopfschuss tötet sofort, Körpertreffer zählen weniger', true, { hilfe: 'ein Kopfschuss tötet jeden Zombie; Schüsse in Rumpf und Beine machen nur einen Teil des Schadens (siehe unten). Nahkampf, Fahrzeuge und Explosionen wie bisher' }),
    F('rumpfTeiler', 'Körpertreffer: Schaden geteilt durch', 3, 1, 100, { hilfe: 'nur mit dem Schalter darüber: 3 = dreimal so viele Treffer nötig; 100 = praktisch nur Kopfschüsse' }),
    F('splitterSplitter', 'Splitterschutzweste: Splitterschutz', 50, 0, 100, { einheit: '%', titel: 'Schutzwesten', hilfe: 'so viel weniger Schaden durch Granaten, Einschläge und Raketensplitter, solange die Weste hält' }),
    F('splitterSchuss', 'Splitterschutzweste: Schussschutz', 20, 0, 100, { einheit: '%', hilfe: 'weniger Schaden durch Gewehrschüsse in den Rumpf (Kopf und Beine bleiben ungeschützt)' }),
    F('schutzSchuss', 'Schusssichere Weste (Klasse IV): Schussschutz', 60, 0, 100, { einheit: '%', hilfe: 'weniger Schaden durch Gewehrschüsse in den Rumpf' }),
    F('schutzSplitter', 'Schusssichere Weste (Klasse IV): Splitterschutz', 50, 0, 100, { einheit: '%', hilfe: 'weniger Schaden durch Explosionen' }),
    F('westeHalt', 'Westen: Haltbarkeit', 100, 1, 1000, { hilfe: 'Punkte je Weste; jeder abgefangene Treffer zieht den abgefangenen Schaden ab, bei 0 schützt sie nicht mehr' }),
    F('westeSoldat', 'Westen: Fund bei gefallenen Soldaten', 8, 0, 100, { einheit: '%', titel: 'Westenfunde', hilfe: 'Chance, dass ein gefallener feindlicher Soldat eine Weste trägt (nur Spielart Krieg); an den Bundeswehrposten liegen immer Westen bereit' }),
    F('leiche', 'Leichen bleiben liegen', 180, 1, 600, { einheit: 's', hilfe: 'dazu Blutlachen; höchstens 60 Leichen gleichzeitig' }),
  ] },
  { id: 'startwahl', titel: 'Ausrüstungswahl beim Start (Krieg)', felder: [   // gemeinsam/startausruestung.mjs, server/startausruestung.mjs
    B('an', 'Spieler wählen ihre Startausrüstung', true, { hilfe: '4 Plätze auf der Startseite, schwere Waffen belegen 2; ersetzt Pistole und Reserve-Magazine. Wer schon im Spiel war, behält seine Ausrüstung' }),
    B('neu', 'Nach dem Tod erneut ausgeben', true, { hilfe: 'aus: man steht mit leeren Händen wieder auf und holt sein Bündel' }),
    ...START_KATALOG.map((e, i) => B('d_' + e.id, e.id === 'munition' ? 'Munition (Reserve zur gewählten Waffe)' : GEGENSTAENDE[e.id]?.name ?? e.id, true, i ? {} : { titel: 'Zur Wahl stehen' })),
  ] },
  { id: 'schiessstand', titel: 'Gefechtsausbildung', felder: [   // 11.12. server/schiessstand.mjs
    B('an', 'Gefechtsausbildung am Anmeldebildschirm', true, { hilfe: 'eigener Übungsplatz an der Werkstatthalle: Waffen aus einer unerschöpflichen Kiste, Feinde und Fahrzeuge selbst rufen. Braucht etwa 160 MB Arbeitsspeicher und verlängert den Serverstart um einige Sekunden; gilt ab dem nächsten Start des Add-ons' }),
  ] },
  { id: 'gegner', titel: 'Gegner-Verhalten', felder: [
    W('staerke', 'Stärke', 'normal', { optionen: [{ id: 'leicht', name: 'leicht' }, { id: 'normal', name: 'normal' }, { id: 'schwer', name: 'schwer' }], hilfe: 'wie schnell und wie oft die Verhalten greifen; Lebenspunkte und Schaden stehen je Level oben' }),
    B('einkreisen', 'Einkreisen', true, { hilfe: 'Angreifer verteilen sich rund um ihr Ziel statt hintereinander zu laufen' }),
    B('haken', 'Haken schlagen', true, { hilfe: 'wer unter Beschuss oder im Visier ist, läuft teils im Zickzack oder geduckt an' }),
    B('sprung', 'Sprungangriff', true, { hilfe: 'auf den letzten Metern, vorher kurz sichtbar geduckt: zur Seite ausweichen' }),
    B('trefferfolgen', 'Trefferfolgen', true, { hilfe: 'Beinschüsse machen Kriecher, schwere Treffer werfen um' }),
    B('suchen', 'Gründlich suchen', true, { hilfe: 'nach verlorenem Ziel Häuser und Umgebung absuchen' }),
    B('regie', 'Spielleiter (Ruhe und Wellen)', true, { hilfe: 'passt Nachschub und Horden dem Zustand der Gruppe an (Leben, Munition, Verletzte, Nacht)' }),
    B('rollen', 'Besondere Zombies', true, { titel: 'Rollen', hilfe: 'Anteile unten; werfende und kriechende Arten bekommen keine Rolle' }),
    F('schleicher', 'Anteil Schleicher', 10, 0, 100, { einheit: '%', hilfe: 'leise, kommt von hinten oder der Seite' }),
    F('kreischer', 'Anteil Kreischer', 5, 0, 100, { einheit: '%', hilfe: 'ruft mit seinem Schrei andere herbei' }),
    F('brecher', 'Anteil Brecher', 6, 0, 100, { einheit: '%', hilfe: 'zäh und groß, rammt Türen auf' }),
    F('lauerer', 'Anteil Lauerer', 6, 0, 100, { einheit: '%', hilfe: 'liegt wie tot und steht auf, wenn man nahe ist (in Häusern häufiger)' }),
  ] },
  { id: 'helden', titel: 'Helden', felder: [
    B('staerken', 'Helden haben eigene Stärken', true, { hilfe: 'Zielen, Tempo, Zähigkeit, Ausdauer, Leise, Sanitäter, Tragen – je Held fest mit gleicher Punktsumme (wie im 2D-Spiel); aus: alle gleich' }),
    ...[...HELDEN_STANDARD, ...HELDEN_KRIEG_NEU].map(n => B('h_' + n, HELDEN_NAMEN[n] ?? n, true, { held: n })),   // 0.60.0 je Held: in der Heldenwahl angeboten
  ] },
  { id: 'versorgung', titel: 'Durst und Hunger', felder: [
    B('an', 'Durst und Hunger', true, { hilfe: 'wer leer läuft, verliert 0,25 Leben je Sekunde (wie im 2D-Spiel); Bots versorgen sich selbst und nehmen keinen Schaden' }),
    F('durstMinuten', 'Durst ist leer nach', 60, 5, 600, { einheit: 'min', hilfe: 'die Stärke „Ausdauer“ verlängert das' }),
    F('hungerMinuten', 'Hunger ist leer nach', 90, 5, 600, { einheit: 'min' }),
  ] },
  { id: 'barrikaden', titel: 'Barrikaden am Safehouse', felder: [
    B('an', 'Barrikaden bauen', true, { hilfe: 'Bretter vor die Zugänge des Safehouse (Haustür, Seitentüren, Fenster) nageln und reparieren (E); Zombies brechen sie auf, man klettert hinüber' }),
    F('brett', 'Haltbarkeit je Brett', 35, 5, 100, { einheit: '%', hilfe: 'eine volle Barrikade hat 100 %' }),
    F('dauer', 'Bauzeit je Brett', 3, 0.5, 30, { einheit: 's' }),
    F('schaden', 'Schaden je Zombie', 2, 0.1, 50, { einheit: '%/s' }),
    F('zugleich', 'Zombies gleichzeitig an den Brettern', 4, 1, 20, { ganz: true, hilfe: 'mehr richten keinen zusätzlichen Schaden an' }),
    F('brecher', 'Brecher: Schaden-Faktor', 4, 1, 20, { einheit: '×' }),
    B('bots', 'Bots bauen mit', true, { hilfe: 'ein Bot holt Bretter (Kiste) und repariert; auch per Chat: „verbarrikadieren“' }),
    F('kiste', 'Bretter in der Safehouse-Kiste', 24, 0, 60, { ganz: true, hilfe: 'liegen nach dem Nachfüllen wieder drin (Funde → Bretter auf 0: keine)' }),
    F('scheibe', 'Fensterscheibe hält einem Zombie stand', 12, 1, 120, { einheit: 's' }),
    F('fensterZugleich', 'Zombies gleichzeitig je Fenster', 2, 1, 20, { ganz: true }),
    F('klettern', 'Zombie steigt durchs Fenster in', 2.2, 0.5, 10, { einheit: 's', hilfe: 'immer nur einer je Fenster; ein Treffer wirft ihn zurück' }),
    F('andrang', 'Andrang je Zugang', 5, 1, 50, { ganz: true, hilfe: 'sind so viele Zombies an einem Zugang, suchen sich weitere einen anderen' }),
  ] },
  { id: 'evakuierung', titel: 'Evakuierung (Levelziel)', felder: [
    B('an', 'Evakuierung als Levelziel', true, { hilfe: 'nach genug erledigten Aufgaben Hilfe rufen (Safehouse oder Funkgerät), am Treffpunkt auf den Bus warten und einsteigen' }),
    F('aufgaben', 'Aufgaben bis zum Funkruf', 3, 0, 30, { ganz: true, hilfe: 'sind die Aufgaben des Levels abgeschaltet, geht der Funkruf sofort' }),
    F('wartezeit', 'Wartezeit auf den Bus', 180, 10, 900, { einheit: 's' }),
    F('einsteigezeit', 'Der Bus wartet höchstens', 180, 20, 900, { einheit: 's', hilfe: 'danach fährt er mit denen ab, die drin sind' }),
    F('welle', 'Angriffswellen alle', 45, 0, 600, { einheit: 's', hilfe: '0 = keine Wellen' }),
    F('staerke', 'Stärke der Wellen', 100, 0, 400, { einheit: '%' }),
    F('neuNach', 'Neues Spiel nach dem Sieg', 30, 5, 600, { einheit: 's' }),
    F('pause', 'Pause nach einem Fehlschlag', 90, 5, 900, { einheit: 's', hilfe: 'dann kann neu gerufen werden' }),
    B('niederlageNeu', 'Nach einem Fehlschlag neues Spiel', false),
  ] },
  { id: 'punkte', titel: 'Punkte und Bestenliste', felder: [
    B('an', 'Punkte zählen', true, { hilfe: 'Anzeige im Spiel, Abschlussübersicht, Bestenliste' }),
    B('bestenliste', 'Dauerhafte Bestenliste', true, { hilfe: 'je Name das beste Ergebnis eines Spiels (nur Name und Punkte, ohne Bots); auf der Startseite zu sehen, zurücksetzen im Reiter „Spiel“' }),
    F('zombie', 'Zombie erledigt', 10, 0, 1000, { ganz: true, hilfe: 'im Krieg: Gegner ausgeschaltet' }),
    F('fahrzeug', 'Feindfahrzeug zerstört (Krieg)', 50, 0, 5000, { ganz: true }),   // 0.99.81
    F('aufgabe', 'Aufgabe erledigt (für alle)', 100, 0, 5000, { ganz: true }),
    F('belebt', 'Mitspieler wiederbelebt', 50, 0, 5000, { ganz: true }),
    F('brett', 'Brett an der Barrikade', 15, 0, 1000, { ganz: true }),
    F('zettel', 'Notizzettel gefunden', 40, 0, 1000, { ganz: true }),
    F('andenken', 'Andenken gefunden', 20, 0, 1000, { ganz: true }),
    F('fund', 'Schlüssel oder Geheimversteck', 10, 0, 1000, { ganz: true }),
    F('evak', 'Mit dem Bus gerettet', 300, 0, 10000, { ganz: true, hilfe: 'im Krieg: Sieg im Endkampf' }),
    F('minute', 'Je Minute überlebt', 5, 0, 500, { ganz: true }),
  ] },
  { id: 'aufleveln', titel: 'Aufleveln', felder: [
    B('an', 'Aufleveln', true, { hilfe: 'Punkte werden zu Erfahrung (je Spielername dauerhaft); je Stufe ein Punkt für eine Stärke. Braucht „Punkte zählen“ und „Helden haben eigene Stärken“' }),
    F('faktor', 'Erfahrung je Punkt', 100, 0, 1000, { einheit: '%' }),
    F('basis', 'Erfahrung für die erste Stufe', 100, 10, 5000, { ganz: true, hilfe: 'jede weitere Stufe braucht mehr (Stufe^1,5, wie im 2D-Spiel)' }),
    F('max', 'Höchstens verteilbare Punkte', 10, 0, 35, { ganz: true, hilfe: 'je Fähigkeit bleibt die Obergrenze Stufe 5' }),
  ] },
  { id: 'funde', titel: 'Durchsuchen und Inventar', felder: [
    F('menge', 'Fundmenge', 100, 0, 500, { einheit: '%', hilfe: '100 = wie im 2D-Spiel, 0 = nie etwas' }),
    F('nachfuellzeit', 'Behälter füllen sich nach', 900, 0, 7200, { einheit: 's', hilfe: '0 = nie; die Safehouse-Kiste immer nach 90 s' }),
    F('tragegrenze', 'Inventarplätze ohne Rucksack', 8, 4, 40, { ganz: true, hilfe: 'mit Rucksack + 8' }),
    F('vorratMoebel', 'Möbel mit Vorräten', 30, 0, 100, { einheit: '%', titel: 'Vorräte', hilfe: 'Anteil der Küchen-, Bad- und anderen Möbel, in denen Vorräte liegen können (2D-Vorgabe 30 %); Kofferräume immer' }),
    F('wasser', 'Wasserflaschen', 100, 0, 500, { einheit: '%', hilfe: '100 = wie im 2D-Spiel, 0 = keine; die Fundmenge oben gilt zusätzlich' }),
    F('konserven', 'Konservendosen', 100, 0, 500, { einheit: '%' }),
    F('riegel', 'Riegel', 100, 0, 500, { einheit: '%' }),
    F('bretter', 'Bretter', 100, 0, 500, { einheit: '%' }),
  ] },
  { id: 'zufallsfunde', titel: 'Zufallsfunde', felder: [
    F('fahrzeug', 'Fund beim ersten Einsteigen', 50, 0, 100, { einheit: '%', ganz: true, hilfe: 'je Fahrzeug und Spiel ein Versuch, nur für Menschen: Munition, Verband, Taschenlampe, Funkgerät oder Benzin; 0 = aus' }),
    F('versteck', 'Fund beim ersten Verstecken', 30, 0, 100, { einheit: '%', ganz: true, hilfe: 'je Versteck und Spiel ein Versuch, nur für Menschen; 0 = aus' }),
    F('zombie', 'Fund bei einem erledigten Zombie', 3, 0, 100, { einheit: '%', ganz: true, hilfe: 'Munition oder Verband liegt beim Körper, nur wenn ein Mensch ihn erledigt; 0 = aus' }),
    F('daempfer', 'Davon Schalldämpfer', 8, 0, 100, { einheit: '%', ganz: true, hilfe: 'Anteil an den Funden in Fahrzeugen und Verstecken, bei Zombies ein Viertel davon' }),
    F('daempferPolizei', 'Davon Schalldämpfer im Polizeiwagen', 25, 0, 100, { einheit: '%', ganz: true }),
    F('daempferMax', 'Schalldämpfer aus Zufallsfunden je Spiel', 2, 0, 20, { ganz: true, hilfe: 'höchstens so viele; Behälter zählen nicht mit' }),
  ] },
  { id: 'geheimnisse', titel: 'Geheimnisse', felder: [
    B('an', 'Geheimnisse in den Häusern', true, { hilfe: 'Notizzettel mit einer Geschichte, Andenken, abgeschlossene Zimmer mit Schlüssel, Vorräte hinter Regalen und unter losen Dielen' }),
    F('zettel', 'Notizzettel', 8, 0, 8, { ganz: true, hilfe: 'Seiten der Geschichte' }),
    F('andenken', 'Andenken zum Sammeln', 12, 0, 60, { ganz: true }),
    F('schloesser', 'Abgeschlossene Zimmer', 6, 0, 40, { ganz: true, hilfe: 'der Schlüssel liegt im selben Haus' }),
    F('regale', 'Vorräte hinter Regalen', 8, 0, 40, { ganz: true }),
    F('dielen', 'Vorräte unter losen Dielen', 8, 0, 40, { ganz: true }),
    F('botAnteil', 'Davon dürfen Bots finden', 25, 0, 100, { einheit: '%', hilfe: '0 = Bots finden nichts' }),
  ] },
  { id: 'fahrzeuge', titel: 'Fahrzeuge', felder: [
    F('panzerTempo', 'Panzer: Höchsttempo', 60, 10, 120, { einheit: 'km/h', hilfe: 'Leopard und Marder; welche Fahrzeuge fahrbar sind, steht je Level oben' }),
    F('lkwTempo', 'Unimog: Höchsttempo', 70, 10, 140, { einheit: 'km/h' }),
    F('pkwTempo', 'Autos: Höchsttempo', 90, 10, 200, { einheit: 'km/h' }),
    F('polizeiTempo', 'Polizeiwagen: Höchsttempo', 100, 10, 200, { einheit: 'km/h' }),
    F('lasterTempo', 'Lastwagen: Höchsttempo', 80, 10, 140, { einheit: 'km/h' }),
    F('busTempo', 'Bus: Höchsttempo', 80, 10, 140, { einheit: 'km/h' }),
    F('feuerwehrTempo', 'Feuerwehr: Höchsttempo', 90, 10, 160, { einheit: 'km/h' }),
    F('rtwTempo', 'Rettungswagen: Höchsttempo', 110, 10, 200, { einheit: 'km/h' }),
    B('schluessel', 'Autos brauchen einen Autoschlüssel', true, { hilfe: 'Autos, Polizeiwagen, Lastwagen und Bus; aus: alles ist sofort fahrbar' }),
    F('schluesselFund', 'Autoschlüssel-Funde', 100, 0, 500, { einheit: '%', hilfe: 'Häufigkeit beim Durchsuchen' }),
    B('walzen', 'Panzer walzt Zombies und Autos', true, { hilfe: 'aus: der Panzer überfährt Zombies nur wie ein Auto und lässt Autos ganz' }),
    F('ueberfahren', 'Überfahren: Schaden', 100, 0, 500, { einheit: '%', hilfe: 'Autos und Unimog; 100 = ein Zombie stirbt ab etwa 30 km/h' }),
    F('laerm', 'Fahrlärm lockt Zombies', 100, 0, 300, { einheit: '%', hilfe: 'Reichweite von Motor, Kanone und Martinshorn; 0 = lockt nie' }),
    F('kanoneSchaden', 'Leopard-Kanone: Schaden', 500, 10, 5000, { hilfe: 'in der Mitte, am Rand die Hälfte' }),
    F('kanoneRadius', 'Leopard-Kanone: Radius', 10, 1, 20, { einheit: 'm' }),
    F('kanonePause', 'Leopard-Kanone: Nachladen', 4, 0.5, 60, { einheit: 's' }),
    F('mkSchaden', 'Marder-Bordkanone: Schaden', 150, 10, 2000),
    F('mkRadius', 'Marder-Bordkanone: Radius', 1.5, 0.5, 6, { einheit: 'm' }),
    F('mkPause', 'Marder-Bordkanone: Pause je Schuss', 0.3, 0.1, 5, { einheit: 's' }),
    B('baeumeFaellen', 'Bäume fällbar', true, { hilfe: 'Leopard-Kanone sofort, Marder-Bordkanone nach mehreren Treffern; Panzer walzen Bäume um' }),
    B('wandLoecher', 'Kanone reißt Löcher in Hauswände', true, { hilfe: 'begehbare Häuser: man kann hindurchgehen und -schießen, Zombies kommen herein; nie am Safehouse' }),
    F('lochBreite', 'Wandloch: Breite', 2.5, 1.5, 4, { einheit: 'm', hilfe: 'Höhe 2,2 m; die Bordkanone reißt schmalere Löcher' }),
    F('einsturz', 'Hausteil stürzt ein ab', 40, 0, 100, { einheit: '%', hilfe: 'so viel der Außenwand von Erdgeschoss und 1. Obergeschoss muss in einem Hausabschnitt weggeschossen sein (bei der Hälfte davon rieselt und knirscht es); 0 = Häuser stürzen nie ein; nie das Safehouse' }),
    F('scheibe', 'Fahrzeugscheiben halten einem Zombie stand', 50, 3, 600, { einheit: 's', hilfe: 'steht ein Fahrzeug (nicht Panzer, nicht der Evakuierungsbus), trommeln Zombies gegen die Scheiben, bis sie brechen; drei Zombies brauchen ein Drittel der Zeit, mehr als vier zählen nicht. Anfahren schüttelt sie ab' }),
  ] },
  { id: 'zeit', titel: 'Tag und Nacht', felder: [
    F('tagMinuten', 'Länge eines Spieltags', 45, 1, 1440, { einheit: 'min', hilfe: 'echte Minuten für 24 Spielstunden (Vorgabe 45)' }),
    F('startStunde', 'Startzeit', 15, 0, 24, { einheit: 'Uhr', hilfe: 'Uhrzeit beim Start des Levels als Dezimalzahl: 15 = 15:00, 21,5 = 21:30; eine Änderung stellt die Uhr sofort dorthin' }),
    F('nachtBeginn', 'Nacht ab', ZEIT_VORGABE.nachtBeginn, 0, 24, { einheit: 'Uhr', hilfe: 'volle Dunkelheit; davor 3 Spielstunden Abenddämmerung (22 = 22:00, 23,5 = 23:30)' }),
    F('nachtEnde', 'Nacht bis', ZEIT_VORGABE.nachtEnde, 0, 24, { einheit: 'Uhr', hilfe: 'danach 3 Spielstunden Morgendämmerung (3,5 = 3:30)' }),
    F('nachtDunkel', 'Nachtdunkelheit', 100, 0, 100, { einheit: '%', regler: 5, hilfe: '100 = dunkle Nacht, 0 = helle Nacht wie früher; wirkt sofort' }),
    B('anhalten', 'Zeit anhalten', false, { hilfe: 'die Uhr bleibt stehen (Tageszeit fest, z. B. zum Testen)' }),
    B('wirkung', 'Nacht wirkt auf die Zombies', true, { hilfe: 'Sicht der Zombies nachts und mehr Horden' }),
    F('sichtOhne', 'Nachts: Sicht auf Spieler ohne Licht', 45, 10, 100, { einheit: '%', hilfe: 'Sichtweite der Zombies in voller Nacht (ganz nah bemerken sie dich weiter)' }),
    F('sichtLampe', 'Nachts: Sicht auf Spieler mit Lampe', 130, 100, 300, { einheit: '%', hilfe: 'wer die Taschenlampe an hat, wird von weiter gesehen' }),
    F('horde', 'Nachts: Häufigkeit der Horden', 130, 100, 400, { einheit: '%', hilfe: '130 = etwa ein Drittel kürzere Abstände in voller Nacht' }),
  ] },
  { id: 'wetter', titel: 'Wetter', felder: [   // 0.98.0 Gregor: Bewölkung als langsamer Verlauf, Regen nur als kurzer Schauer bei trübem Himmel (gemeinsam/wetter.mjs)
    F('trueb', 'Anteil trüber Tage', 20, 0, 100, { einheit: '%', regler: 5, hilfe: 'wie oft der Himmel ganz zuzieht (dunkelgrau, ohne Sonne); 0 = nie trüb und kein Regen. Mit „bedeckt“ zusammen etwa 40 % der Zeit bei 20' }),
    W('schauer', 'Schauer', 'normal', { optionen: [{ id: 'aus', name: 'aus' }, { id: 'selten', name: 'selten' }, { id: 'normal', name: 'normal' }], hilfe: 'kurzer Regen (1–4 Minuten) nur bei trübem Himmel; aus = es regnet nie' }),
  ] },
  { id: 'egoansicht', titel: 'Ego-Ansicht', felder: [
    W('arme', 'Ego-Arme', EGO_ARME_VORGABE, { optionen: EGO_ARME.map(({ id, name }) => ({ id, name })), hilfe: 'Arme und Hände in der Ich-Perspektive; gilt sofort für alle Spieler' }),
  ] },
  { id: 'nachtlicht', titel: 'Licht bei Nacht', felder: [
    F('haeuser', 'Beleuchtete Häuser', 35, 0, 100, { einheit: '%', ganz: true, hilfe: 'in so vielen Häusern brennt nachts Licht (nicht in ausgebrannten; verbarrikadierte nur durch Ritzen); das Safehouse ist immer hell' }),
    B('laternen', 'Straßenlaternen leuchten', true, { hilfe: 'aus: Stromausfall, die Masten bleiben dunkel stehen' }),
    F('kaputt', 'Laternen kaputt', 15, 0, 100, { einheit: '%', ganz: true }),
    F('flackern', 'Laternen flackern', 10, 0, 100, { einheit: '%', ganz: true, hilfe: 'Anteil der Laternen mit Wackelkontakt' }),
  ] },
  { id: 'boss', titel: 'Boss-Zombies', felder: [
    B('an', 'Boss-Zombies erscheinen', true, { hilfe: 'höchstens einer zur Zeit, nicht während der Tagruhe' }),
    F('abstand', 'Abstand zwischen zwei Bossen', 15, 2, 240, { einheit: 'min', ganz: true, hilfe: 'der erste kommt nach der halben Zeit' }),
    F('lp', 'Zähigkeit', 30, 5, 200, { einheit: '×', ganz: true, hilfe: 'Vielfaches der Lebenspunkte eines Zombies' }),
    F('schaden', 'Schlagkraft', 3, 1, 10, { einheit: '×', hilfe: 'Vielfaches des Zombie-Schadens' }),
    B('angriff', 'Beim Großangriff kommt ein Boss mit', true),
  ] },
  { id: 'bots', titel: 'Bots (simulierte Mitspieler)', felder: [
    F('anzahl', 'Bots bei einem Spieler', 2, 0, 9, { ganz: true, hilfe: 'jeder weitere Mensch ersetzt einen Bot; 0 = keine. Befehle im Chat: „Resi, komm“, „alle bleibt hier“, „durchsuchen“, „zum Safehouse“, „hol Verband“, „frei“' }),
    F('pause', 'Spiel pausiert, wenn kein Mensch spielt, nach', 20, 0, 600, { einheit: 's', hilfe: '0.99.77 Gregor: rührt sich so lange kein Mensch (Bewegen, Drehen, Schießen, Befehle; Bot-Modus und Warten am Boden zählen als „spielt“), stehen Angriffe, Kolonnen, Artillerie, Gegner und Bots still, bis sich wieder jemand rührt; 0 = nie' }),
    F('afk', 'Abwesend nach', 60, 0, 3600, { einheit: 's', hilfe: 'wer so lange nichts tut, wird von einem Bot gespielt, bis er zurück ist; 0 = nie. Wer am Boden liegt, gilt erst als abwesend, wenn er die Neustart-Frage so lange unbeantwortet lässt' }),
    B('wache', 'Bot sichert bei offenen Fenstern', true, { hilfe: 'solange Inventar, Menü, Fund, Chat, Quiz oder Punkte offen sind, bleibt die Figur stehen und ein Bot wehrt Zombies ab; beim Schließen übernimmt der Spieler sofort wieder. Wer so lange im Fenster bleibt, gilt nicht als abwesend' }),
    F('wacheLp', 'Bot sichert: Verband und Flucht unter', 30, 0, 100, { einheit: '%', ganz: true, hilfe: 'Lebenspunkte: darunter nimmt der Bot zuerst einen Verband; reicht das nicht oder ist alle Munition verschossen, läuft er bei Gefahr zu Mitspielern oder ins Safehouse. Das große Medikit rührt er nie an' }),
    F('vertretung', 'Nach Verbindungsabbruch bleibt die Figur', 120, 0, 3600, { einheit: 's', hilfe: 'ein Bot spielt sie; wer mit demselben Namen wiederkommt, übernimmt sie an Ort und Stelle; 0 = Figur verschwindet sofort' }),
  ] },
  // 14.12. Gregor: Stream der Anfangsmusik in der Verwaltung einstellen (Reiter Ton, client/verwaltung.mjs; client/startmusik.js über /anfangsmusik.js, server/index.mjs). Läuft beim Laden und in der
  // Kirche weiter (client/kirchenmusik.mjs). Aus oder leer: beim Laden „Dominion“, in der Kirche Bachs „Air“. Nur ein Verweis, keine Datei im Spiel.
  // 0.99.270 Gregor 15.12.: Auswahl zwischen dem eigenen Lied „Geretsried“ (Vorgabe, client/toene/geretsried.mp3) und dem Stream; die Stream-Adresse bleibt gespeichert.
  { id: 'anfangsmusik', titel: 'Anfangsmusik', felder: [
    B('an', 'Anfangsmusik abspielen', true, { hilfe: 'läuft beim Laden und danach in der Safehouse-Kirche; aus = beim Laden „Dominion“, in der Kirche Bachs „Air“. Lautstärke stellt jeder Spieler im Spielmenü (Regler „Anfangsmusik“)' }),
    W('quelle', 'Was wird gespielt?', 'lied', { optionen: [{ id: 'lied', name: 'Wenn der Osten brennt' }, { id: 'stream', name: 'Stream' }], hilfe: '„Wenn der Osten brennt“ = eigenes Lied; „Stream“ = Musik aus dem Netz mit Adresse und Startsekunde darunter' }),
    T('adresse', 'Adresse des Streams', 'https://anchor.fm/s/44fe4374/podcast/play/50795839/https%3A%2F%2Fd3ctxlq1ktw2nl.cloudfront.net%2Fproduction%2F2022-3-19%2F260520867-44100-2-afc5571f43898.mp3', { hilfe: 'Webadresse einer Audiodatei (MP3, OGG …), z. B. einer Podcast-Folge; gilt nur bei „Stream“, leer = aus' }),
    F('ab', 'Start bei', 52, 0, 36000, { einheit: 's', ganz: true, hilfe: 'nur Stream: ab dieser Sekunde spielen; am Ende beginnt er wieder hier' }),
  ] },
  { id: 'quiz', titel: 'Quiz beim Durchsuchen', felder: [
    F('zeit', 'Antwortzeit', 30, 5, 300, { einheit: 's', hilfe: 'danach gilt die Frage als nicht beantwortet' }),
    T('wikiAdresse', 'Adresse des Wikis', '', { hilfe: 'z. B. https://wiki.example.org – für den Link „Im Wiki nachlesen“ nach der Antwort; leer = kein Link' }),
  ] },
  { id: 'sprache', titel: 'Sprechen und Funk', felder: [
    B('an', 'Sprechen zwischen den Spielern', true),
    F('hoerweite', 'Hörweite', 40, 5, 500, { einheit: 'm', hilfe: 'bis dahin voll, danach klingt es über weitere 50 % aus' }),
    F('stockwerk', 'Durch die Decke', 35, 0, 100, { einheit: '%' }),
    F('drinnenDraussen', 'Durch die Hauswand', 10, 0, 100, { einheit: '%' }),
    F('funk', 'Lautstärke des Funkkanals', 70, 0, 100, { einheit: '%' }),
    B('redenLockt', 'Reden lockt Zombies an', false, { hilfe: 'im Umkreis von 25 m' }),
  ] },
  { id: 'ton', titel: 'Ton (Lautstärken für alle Spieler)', felder: [
    F('zombies', 'Zombie-Geräusche', 100, 0, 100, { einheit: '%', hilfe: 'Stöhnen, Schreie, Sterben, Hordengeräusch' }),
    F('waffen', 'Waffen und Türen', 100, 0, 100, { einheit: '%' }),
    F('musik', 'Musik', 25, 0, 100, { einheit: '%', hilfe: 'Hintergrundmusik des Levels' }),
    F('umgebung', 'Umgebung', 70, 0, 100, { einheit: '%', hilfe: 'Grundgeräusch der Stadt, Behälter, Schritte' }),
    B('stoehnen', 'Zombies stöhnen', true),
    B('schritte', 'Schritte hörbar', true),
    F('schritteLaut', 'Lautstärke der Schritte', 60, 0, 100, { einheit: '%', hilfe: 'Zombies und Mitspieler (beim Rennen lauter), die eigenen leise' }),
    B('zombieSchritte', 'Schritte der Zombies hörbar', true),
    F('stimmenMax', 'Zombie-Stimmen gleichzeitig', 4, 1, 12, { ganz: true, hilfe: 'bei vielen Zombies hören nur die nächsten; ruhiges Stöhnen weicht dem Kreischen der Angreifer' }),
  ] },
  { id: 'netz', titel: 'Netz', felder: [
    F('sichtRadius', 'Sichtradius für Mitspieler', 400, 20, 2000, { einheit: 'm', hilfe: 'weiter entfernte Spieler werden nicht übertragen' }),
  ] },
];

// Zahl in Grenzen; ungültig (kein Zahlenwert) → Rückfallwert
const istZahl = v => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v));
// Webadresse (wie im 2D-Vorbild bereinigeUrl): nur http/https ohne Leer- und Sonderzeichen, sonst leer
export function bereinigeUrl(w) {
  const t = String(w ?? '').trim().slice(0, 500);   // 14.12. Podcast-Adressen sind lang
  return /^https?:\/\/[^\s"'<>]+$/i.test(t) ? t : '';
}
function wert(f, neu, alt) {
  if (f.text) return bereinigeUrl(typeof neu === 'string' ? neu : typeof alt === 'string' ? alt : f.vor);
  if (f.wahl) { const ids = f.optionen.map(o => o.id); return ids.includes(neu) ? neu : ids.includes(alt) ? alt : f.vor; }
  if (f.bool) return typeof neu === 'boolean' ? neu : typeof alt === 'boolean' ? alt : f.vor;
  const roh = istZahl(neu) ? Number(neu) : istZahl(alt) ? Number(alt) : f.vor, n = Math.min(f.max, Math.max(f.min, roh));
  return f.ganz ? Math.round(n) : n;
}
const felder = (liste, neu, alt) => Object.fromEntries(liste.map(f => [f.k, wert(f, neu?.[f.k], alt?.[f.k])]));

// Zombie-Arten je Level: { name: bool } für alle Arten aus ZOMBIE_NORMAL; Vorgabe (0.37.0): die zwölf realistischen (Rocketbox) an, Comic und ältere realistische aus
export const artenVorgabe = () => Object.fromEntries(ZOMBIE_NORMAL.map(n => [n, ZOMBIE_TYPEN_ZIVIL.includes(n) || ZOMBIE_TYPEN_MILITAER.includes(n)]));   // 0.48.0: Flecktarn-Soldaten ebenfalls an
function bereinigeArten(neu, alt) {
  const vor = artenVorgabe();
  return Object.fromEntries(ZOMBIE_NORMAL.map(n => [n, typeof neu?.[n] === 'boolean' ? neu[n] : typeof alt?.[n] === 'boolean' ? alt[n] : vor[n]]));
}
// Netz-Indizes der Arten, die der Server erzeugt: die angehakten; ist keine angehakt, die Vorgabe (ZOMBIE_SPAWN)
export function artenIndizes(arten) {
  const an = ZOMBIE_NORMAL.map((n, i) => (arten?.[n] ? i : -1)).filter(i => i >= 0);
  return an.length ? an : ZOMBIE_SPAWN.slice();
}
// Werfer je Art: alte Dateien ohne `werfer` bekommen die Vorgabe (zwei Comic-Arten werfen)
const bereinigeWerfer = (neu, alt) => Object.fromEntries(ZOMBIE_NORMAL.map(n => [n, Object.fromEntries(WERFER_FELDER.map(f => [f.k, wert({ ...f, vor: werferVorgabe(n)[f.k] }, neu?.[n]?.[f.k], alt?.[n]?.[f.k])]))]));
// 26.12. Gregor: „es gibt zu wenige Zivilisten“ – abweichende Vorgaben je Level (Kertsch: 19 statt 12, mit den fernen 38 statt 24)
export const LEVEL_VORGABEN = Object.freeze({ kertsch: { menschen: 19 }, wetrowsk: { menschen: 15 } });
const levelFelder = id => LEVEL_FELDER.map(f => (LEVEL_VORGABEN[id]?.[f.k] === undefined ? f : { ...f, vor: LEVEL_VORGABEN[id][f.k] }));
const bereinigeLevel = (neu, alt) => Object.fromEntries(LEVEL_KATALOG.map(k => [k.id, { ...felder(levelFelder(k.id), neu?.[k.id], alt?.[k.id]), arten: bereinigeArten(neu?.[k.id]?.arten, alt?.[k.id]?.arten), werfer: bereinigeWerfer(neu?.[k.id]?.werfer, alt?.[k.id]?.werfer) }]));
// Laufzeit: Netz-Index der Art → Wurfwerte, nur für Arten, die erzeugt werden UND werfen
export function werferIndizes(arten, werfer) {
  const aus = {};
  const da = new Set(artenIndizes(arten));
  for (const [i, n] of ZOMBIE_NORMAL.entries()) { const w = werfer?.[n]; if (w?.an && da.has(i)) aus[i] = { abstand: w.abstand, takt: w.takt, schaden: w.schaden, geschoss: w.geschoss, genau: w.genau }; }
  return aus;
}

// e = neue (Teil-)Eingabe, a = bisherige Werte: Fehlendes und Ungültiges kommt aus a bzw. der Vorgabe
export function bereinige(e = {}, a = {}) {
  e = e && typeof e === 'object' ? e : {}; a = a && typeof a === 'object' ? a : {};
  // Superuser: nur der scrypt-Hash wird gespeichert; ein Klartext-Passwort (superuserPasswort, mindestens 8 Zeichen) wird sofort gehasht
  const suHash = e.superuserLoeschen === true ? ''
    : typeof e.superuserPasswort === 'string' && e.superuserPasswort.length >= SU_MIN_LAENGE ? hashe(e.superuserPasswort)
    : hashGueltig(e.superuserHash) ? e.superuserHash : hashGueltig(a.superuserHash) ? a.superuserHash : '';
  // Zugangscode (server/zugang.mjs): wie beim Superuser nur der Hash; Klartext (zugangscode) wird sofort gehasht, zugangLoeschen entfernt ihn. heimnetzFrei: Heimnetz ohne Code
  const zugHash = e.zugangLoeschen === true ? ''
    : typeof e.zugangscode === 'string' && e.zugangscode.trim() ? hashe(e.zugangscode.trim().slice(0, CODE_MAX))
    : hashGueltig(e.zugangHash) ? e.zugangHash : hashGueltig(a.zugangHash) ? a.zugangHash : '';
  const heimnetzFrei = typeof e.heimnetzFrei === 'boolean' ? e.heimnetzFrei : typeof a.heimnetzFrei === 'boolean' ? a.heimnetzFrei : true;
  const levelFolge = bereinigeFolge(e.levelFolge, a.levelFolge), aktiv = aktiveFolge(levelFolge);
  const level = [e.level, a.level].find(id => katalogEintrag(id) && aktiv.includes(id)) ?? aktiv[0];
  return {
    superuserHash: suHash, zugangHash: zugHash, heimnetzFrei,
    level, levelFolge,                                                    // aktives Level und Reihenfolge/Schalter der Level (gemeinsam/levelkatalog.mjs)
    zombies: { level: bereinigeLevel(e.zombies?.level, a.zombies?.level) },
    ...Object.fromEntries(GRUPPEN.map(g => [g.id, felder(g.felder, e[g.id], a[g.id])])),
    waffen: bereinigeWaffen(e.waffen, a.waffen),                          // Waffenwerte je Waffe (gemeinsam/waffenwerte.mjs); alte Dateien ohne waffen → Vorgaben
    waffenStand: WAFFEN_STAND, truppenStand: TRUPPEN_STAND, zeitStand: ZEIT_STAND, kanoneStand: KANONE_STAND, menschenStand: MENSCHEN_STAND,                                            // einmalige Umstellung alter Dateien (waffenUmstellen)
    toene: bereinigeToene(e.toene, a.toene),                              // Tonzuordnung: nur Abweichungen von der Vorgabe (gemeinsam/toene.mjs)
    musikLevel: bereinigeMusikLevel(e.musikLevel, a.musikLevel, LEVEL_KATALOG.map(k => k.id)),   // Musikdateien je Level (leer = Vorgabe)
    radio: bereinigeRadio(e.radio, a.radio),                              // Live-Radio und Eilmeldungen
    tonNamen: bereinigeTonNamen(e.tonNamen, a.tonNamen),                  // Anzeigenamen der Tondateien, nur Änderungen (gemeinsam/toene.mjs)
  };
}
export const grundwerte = () => bereinige({});

// Alte Add-on-Optionen (bis 0.13.0, heute nur noch Tests und Werkzeuge) → gespeicherte Form; die Zombie-Werte gelten für alle Level
export function vonOptionen(o = {}) {
  // Tests und Werkzeuge (erkennbar an zombies_grund) laufen ohne Aufgaben und Quiz, solange sie `aufgaben`/`quiz_chance` nicht nennen: sonst kämen ihnen
  // Belohnungen und Fragen dazwischen. Das Add-on kennt diese Optionen nicht – dort gelten die Vorgaben.
  const ruhe = o.zombies_grund !== undefined ? 0 : undefined;
  const lv = { grund: o.zombies_grund, jeSpieler: o.zombies_je_spieler, hoechstens: o.zombies_hoechstens, lp: o.zombie_lp, schaden: o.zombie_schaden, tempo: o.zombie_tempo, sicht: o.zombie_sicht,
    horde: o.horde_je_spieler, hordeStart: o.horde_start, hordeAbstand: o.horde_abstand, hordeDauer: o.horde_dauer, arten: o.zombie_arten, werfer: o.zombie_werfer ?? (ruhe !== undefined ? Object.fromEntries(ZOMBIE_NORMAL.map(n => [n, { an: false }])) : undefined),   // Tests: niemand wirft, solange sie es nicht verlangen
    fzPanzer: o.fahr_panzer, fzLkw: o.fahr_lkw, fzPkw: o.fahr_pkw, fzPolizei: o.fahr_polizei, fzLaster: o.fahr_laster, fzBus: o.fahr_bus, fzFeuerwehr: o.fahr_feuerwehr, fzRtw: o.fahr_rtw,
    menschen: o.menschen ?? ruhe, zivilautos: o.zivilautos ?? ruhe, autoFlucht: o.auto_flucht ?? ruhe, verwandlung: o.verwandlung, ansteckung: o.ansteckung ?? (ruhe !== undefined ? false : undefined), ansteckChance: o.ansteck_chance, ansteckMinuten: o.ansteck_minuten, ansteckFolge: o.ansteck_folge, tagruhe: o.tagruhe ?? (ruhe !== undefined ? false : undefined), tagDraussen: o.tag_draussen, bogen: o.bogen ?? (ruhe !== undefined ? false : undefined), bogenTage: o.bogen_tage, bogenMenschen: o.bogen_menschen, bogenBenzin: o.bogen_benzin, milPanzer: o.mil_panzer ?? (ruhe !== undefined ? false : undefined), milRuhe: o.mil_ruhe ?? (ruhe !== undefined ? 0 : undefined), milMunition: o.mil_munition ?? (ruhe !== undefined ? 100 : undefined), milFall: o.mil_fall ?? (ruhe !== undefined ? 0 : undefined), milAngriff: o.mil_angriff ?? (ruhe !== undefined ? 0 : undefined), milSterblich: o.mil_sterblich ?? (ruhe !== undefined ? false : undefined),   // Tests (zombies_grund gesetzt): ohne Menschen und Verkehr, solange sie `menschen` bzw. `zivilautos` nicht nennen
    aufgaben: o.aufgaben ?? ruhe, aufgabenBelohnung: o.aufgaben_belohnung, aufgabenUmfang: o.aufgaben_umfang, aufgabenPause: o.aufgaben_pause, quizChance: o.quiz_chance ?? ruhe, quizBonus: o.quiz_bonus };
  return bereinige({
    spielart: { art: o.spielart },
    schiessstand: ruhe === undefined || o.schiessstand ? o.schiessstand : { an: false },   // Tests: ohne zweite Welt (spart 5 s und 160 MB je Server), solange sie ihn nicht nennen
    startwahl: ruhe === undefined || o.startwahl ? o.startwahl : { an: false },   // Tests (zombies_grund gesetzt): Start wie bisher mit der Pistole, solange sie `startwahl` nicht nennen
    truppen: ruhe === undefined ? o.truppen : o.truppen ? { auflauern: 'aus', ...o.truppen } : { auflauern: 'aus', grund: 0, jeSpieler: 0, einschlag: 0, ziele: false, auftraege: false, stuetzpunkt: false, vorruecken: false, haeuserkampf: false, fahrzeugwache: false, streifen: false, stellungen: false, bergen: false, hallen: false, feindhaeuser: false },   // Tests (zombies_grund gesetzt): keine Soldaten, solange sie `truppen` nicht nennen
    zombies: { level: Object.fromEntries(LEVEL_KATALOG.map(k => [k.id, lv])) },
    kampf: { startMagazine: o.start_magazine, waffenSchaden: o.waffen_schaden, schlagSchaden: o.schlag_schaden, friendlyFire: o.friendly_fire, leiche: o.leiche_sekunden,
      nurKopf: o.nur_kopf ?? (ruhe !== undefined ? false : undefined), rumpfTeiler: o.rumpf_teiler },   // Tests (zombies_grund gesetzt): jeder Treffer kann töten, solange sie `nur_kopf` nicht nennen
    funde: { menge: o.fundmenge, nachfuellzeit: o.nachfuellzeit, tragegrenze: o.tragegrenze, vorratMoebel: o.vorrat_moebel,
      ...Object.fromEntries(['wasser', 'konserven', 'riegel', 'bretter'].map(k => [k, ruhe !== undefined && !o.vorraete ? 0 : undefined])) },   // Tests (zombies_grund gesetzt): ohne Vorräte, solange sie `vorraete` nicht nennen
    sprache: { an: o.sprache, hoerweite: o.sprache_hoerweite, funk: o.funk_lautstaerke, redenLockt: o.reden_lockt },
    quiz: { zeit: o.quiz_zeit, wikiAdresse: o.wiki_adresse },
    gegner: ruhe === undefined ? o.gegner : { ...KI_AUS, ...o.gegner },   // Tests (zombies_grund gesetzt): ohne die P6-Verhalten, solange sie `gegner` nicht nennen
    bots: { anzahl: o.bots ?? ruhe, afk: o.afk_sekunden ?? ruhe, pause: o.pause_sekunden ?? ruhe, vertretung: o.vertretung ?? ruhe, wache: o.wache ?? (ruhe !== undefined ? false : undefined), wacheLp: o.wache_lp },   // Tests (zombies_grund gesetzt): ohne Bots und Wache, solange sie `bots` bzw. `wache` nicht nennen
    netz: { sichtRadius: o.sicht_radius },
    boss: ruhe === undefined || o.boss ? o.boss : { an: false },   // Tests (zombies_grund gesetzt): ohne Bosse, solange sie `boss` nicht nennen
    versorgung: { an: o.versorgung ?? (ruhe !== undefined ? false : undefined), durstMinuten: o.durst_minuten, hungerMinuten: o.hunger_minuten },   // Tests (zombies_grund gesetzt): ohne Durst/Hunger, solange sie `versorgung` nicht nennen
    barrikaden: ruhe === undefined || o.barrikaden ? o.barrikaden : { bots: false },   // Tests (zombies_grund gesetzt): Bots bauen nur, wenn sie `barrikaden` nennen
    punkte: o.punkte, aufleveln: o.aufleveln,
    evakuierung: ruhe === undefined || o.evakuierung ? o.evakuierung : { an: false },   // Tests (zombies_grund gesetzt): ohne Evakuierung, solange sie `evakuierung` nicht nennen
    geheimnisse: ruhe === undefined || o.geheimnisse ? o.geheimnisse : { an: false },   // Tests (zombies_grund gesetzt): ohne Geheimnisse (keine abgeschlossenen Türen), solange sie `geheimnisse` nicht nennen
    zufallsfunde: ruhe === undefined || o.zufallsfunde ? o.zufallsfunde : { fahrzeug: 0, versteck: 0, zombie: 0 },   // Tests (zombies_grund gesetzt): keine Zufallsfunde, solange sie `zufallsfunde` nicht nennen
    helden: { staerken: o.faehigkeiten ?? (ruhe !== undefined ? false : undefined), ...Object.fromEntries((o.helden_aus ?? []).map(n => ['h_' + n, false])) },   // Tests (zombies_grund gesetzt): alle Helden gleich, solange sie `faehigkeiten` nicht nennen
    zeit: { tagMinuten: o.tag_minuten, startStunde: o.zeit_start, nachtBeginn: o.nacht_beginn, nachtEnde: o.nacht_ende, anhalten: o.zeit_anhalten, wirkung: o.nacht_wirkung },
    fahrzeuge: { schluessel: o.fahr_schluessel, schluesselFund: o.schluessel_fund ?? ruhe, scheibe: o.fahr_scheibe, kanonePause: o.kanone_pause, mkPause: o.mk_pause, laerm: o.fahr_laerm, baeumeFaellen: o.baeume_faellen, wandLoecher: o.wand_loecher, lochBreite: o.loch_breite, einsturz: o.einsturz },   // Tests (zombies_grund gesetzt): keine Schlüssel-Zusatzfunde
  });
}

// Laufzeitform für das aktive Level (flach; Namen wie bis 0.13.0). optionen = Add-on-Optionen (nur STUN/TURN)
export function laufzeit(w, optionen = {}) {
  const r = grundLaufzeit(w, optionen);
  return w.spielart.art === 'gefecht' ? kriegLaufzeit(r) : r;   // server/spielart.mjs
}
function grundLaufzeit(w, optionen) {
  const lv = w.zombies.level[w.level];
  return {
    spielart: 'zombies',
    level: w.level, superuserHash: w.superuserHash, zugang: { hash: w.zugangHash, heimnetzFrei: w.heimnetzFrei },
    sichtRadius: w.netz.sichtRadius,
    schiessstand: { an: !!w.schiessstand?.an },                         // 11.12. Schießstand (server/schiessstand.mjs; wirkt ab dem nächsten Start)
    startwahl: { an: w.startwahl.an, neu: w.startwahl.neu, aus: START_KATALOG.map(e => e.id).filter(id => w.startwahl['d_' + id] === false) },   // Ausrüstungswahl im Krieg (server/startausruestung.mjs)
    truppen: { ...w.truppen },                                            // 0.70.0: feindliche Soldaten (server/gegner.mjs)
    boss: { ...w.boss },                                                  // 0.65.0: Boss-Zombies (server/boss.mjs)
    staerken: w.helden.staerken,                                          // Heldenstärken (server/staerken.mjs)
    heldenAus: [...HELDEN_STANDARD, ...HELDEN_KRIEG_NEU].filter(n => w.helden['h_' + n] === false),
    geheim: { ...w.geheimnisse },                                        // P7: Mengen der Geheimnisse (server/geheim.mjs)
    zufall: { fahrzeug: w.zufallsfunde.fahrzeug / 100, versteck: w.zufallsfunde.versteck / 100, zombie: w.zufallsfunde.zombie / 100,   // Zufallsfunde (server/zufallsfunde.mjs): Chancen und Anteile 0..1
      daempfer: w.zufallsfunde.daempfer / 100, daempferPolizei: w.zufallsfunde.daempferPolizei / 100, daempferMax: w.zufallsfunde.daempferMax },
    barrikaden: { ...w.barrikaden },                                     // P3: Barrikaden am Safehouse (server/barrikaden.mjs)
    evak: { ...w.evakuierung },                                          // P3: Evakuierung (server/evakuierung.mjs)
    punkte: { ...w.punkte },                                             // P3: Punkte und Bestenliste (server/punkte.mjs)
    aufleveln: { ...w.aufleveln },                                       // P3: Aufleveln (server/erfahrung.mjs)
    versorgung: { an: w.versorgung.an, durstMin: w.versorgung.durstMinuten, hungerMin: w.versorgung.hungerMinuten },   // Durst und Hunger (server/versorgung.mjs)
    zombiesGrund: lv.grund, zombiesJeSpieler: lv.jeSpieler,             // Zombies draußen = Grund + je Spieler × Spielerzahl (Vorbild Level 1: 8 + 5 × n)
    zombiesMax: lv.hoechstens,                                           // Obergrenze gleichzeitig lebender Zombies (server/zombies.mjs)
    zombieLp: lv.lp, zombieSchaden: lv.schaden,                          // je Schlag (Takt 0,9 s ≈ 13 LP/s wie im Vorbild 14/s)
    zombieTempoKmh: lv.tempo, zombieSichtM: lv.sicht,
    zombieWerfer: werferIndizes(lv.arten, lv.werfer),                    // werfende Arten: Netz-Index → { abstand, takt, schaden, geschoss, genau }
    zombieArten: artenIndizes(lv.arten),                                  // Netz-Indizes der Arten, die der Server erzeugt (gleich verteilt)
    ki: { ...w.gegner },                                                  // P6: Gegner-Verhalten (server/ki_*.mjs, server/regie.mjs)
    hordeJeSpieler: lv.horde, hordeStartS: lv.hordeStart, hordeAbstandS: lv.hordeAbstand, hordeDauerS: lv.hordeDauer,   // horde 0 = keine Horden
    schlagSchaden: w.kampf.schlagSchaden, leicheS: w.kampf.leiche,
    startMagazine: w.kampf.startMagazine,                                 // Reserve-Magazine der Pistole beim Start (je 15 Schuss, zusätzlich zum geladenen)
    waffenFaktor: w.kampf.waffenSchaden / 100, friendlyFire: w.kampf.friendlyFire, nurKopf: w.kampf.nurKopf, rumpfTeiler: w.kampf.rumpfTeiler ?? 3,
    westen: { splitterSplitter: w.kampf.splitterSplitter ?? 50, splitterSchuss: w.kampf.splitterSchuss ?? 20, schutzSchuss: w.kampf.schutzSchuss ?? 60, schutzSplitter: w.kampf.schutzSplitter ?? 50, haltbarkeit: w.kampf.westeHalt ?? 100, soldat: w.kampf.westeSoldat ?? 8 },   // 0.75: Schutzwesten (gemeinsam/westen.mjs)
    tagruhe: { an: lv.tagruhe, draussen: lv.tagDraussen },
    militaer: { panzer: lv.milPanzer, ruhe: lv.milRuhe, munition: lv.milMunition, fall: lv.milFall, angriff: lv.milAngriff, sterblich: lv.milSterblich, vorfahren: lv.milVor },   // 0.50.0 Bundeswehrposten: Panzer, sicherer Umkreis, knappe Munition
    bogen: { an: lv.bogen, tage: lv.bogenTage, menschen: lv.bogenMenschen, benzin: lv.bogenBenzin },   // 0.49.0 Drei-Tage-Bogen              // 0.48.0 Paket E: Zombies ruhen tagsüber
    ansteckung: { an: lv.ansteckung, chance: lv.ansteckChance / 100, dauer: lv.ansteckMinuten * 60, folge: lv.ansteckFolge },   // 0.42.0 Paket D: Ansteckung (server/ansteckung.mjs)
    menschen: { anzahl: lv.menschen, autos: lv.zivilautos, flucht: lv.autoFlucht, verwandlung: lv.verwandlung },   // 0.32.0: Menschen und Zivilautos zu Spielbeginn
    // Aufgaben und Quiz (0.15.0): Anzahl gleichzeitig (0 = aus), Belohnung und Umfang als Faktor, Pause in s; Quiz: Chance in %, Zusatzfunde, Antwortzeit in s, Wiki für den Erklär-Link
    aufgabenAnzahl: lv.aufgaben, aufgabenBelohnung: lv.aufgabenBelohnung / 100, aufgabenUmfang: lv.aufgabenUmfang / 100, aufgabenPause: lv.aufgabenPause,
    quizChance: lv.quizChance, quizBonus: lv.quizBonus, quizZeit: w.quiz.zeit, wikiAdresse: w.quiz.wikiAdresse,
    anfangsmusik: { ...w.anfangsmusik },   // 14.12. Stream der Anfangsmusik (server/index.mjs /anfangsmusik.js)
    vorrat: ['wasser', 'konserven', 'riegel', 'bretter'].some(k => w.funde[k] > 0) ? { moebel: w.funde.vorratMoebel / 100, wasser: w.funde.wasser / 100, konserve: w.funde.konserven / 100, riegel: w.funde.riegel / 100, bretter: w.funde.bretter / 100 } : null,   // Vorräte beim Durchsuchen (server/fundtabellen.mjs)
    fundFaktor: w.funde.menge / 100, nachfuellzeit: w.funde.nachfuellzeit, tragegrenze: w.funde.tragegrenze,
    // Sprache (Werte wie im 2D-Vorbild): Hörweite in m, Dämpfung durch Decke und Hauswand, Lautstärke des Funkkanals (0..1)
    sprache: { an: w.sprache.an, hoerweite: w.sprache.hoerweite, stockwerk: w.sprache.stockwerk / 100, drinnenDraussen: w.sprache.drinnenDraussen / 100, funk: w.sprache.funk / 100, redenLockt: w.sprache.redenLockt },
    // Fahrzeuge (0.16.0): je Level fahrbare Klassen, Höchsttempo in m/s (auch für die Vorhersage der Clients), Turmwaffen, Wirkung
    fahr: { an: { panzer: lv.fzPanzer, lkw: lv.fzLkw, pkw: lv.fzPkw, polizei: lv.fzPolizei, laster: lv.fzLaster, bus: lv.fzBus, feuerwehr: lv.fzFeuerwehr, rtw: lv.fzRtw }, schluessel: w.fahrzeuge.schluessel, schluesselFund: w.fahrzeuge.schluesselFund / 100,
      vmax: { panzer: w.fahrzeuge.panzerTempo / 3.6, lkw: w.fahrzeuge.lkwTempo / 3.6, pkw: w.fahrzeuge.pkwTempo / 3.6, polizei: w.fahrzeuge.polizeiTempo / 3.6,
        laster: w.fahrzeuge.lasterTempo / 3.6, bus: w.fahrzeuge.busTempo / 3.6, feuerwehr: w.fahrzeuge.feuerwehrTempo / 3.6, rtw: w.fahrzeuge.rtwTempo / 3.6 },
      scheibe: w.fahrzeuge.scheibe,   // s je Zombie bis zum Scheibenbruch
      walzen: w.fahrzeuge.walzen, ueberfahren: w.fahrzeuge.ueberfahren / 100, laerm: w.fahrzeuge.laerm / 100,
      kanone: { schaden: w.fahrzeuge.kanoneSchaden, radius: w.fahrzeuge.kanoneRadius, pause: w.fahrzeuge.kanonePause }, mk: { schaden: w.fahrzeuge.mkSchaden, radius: w.fahrzeuge.mkRadius, pause: w.fahrzeuge.mkPause },
      // E6: baumWalzen gilt auch für die Vorhersage der Clients (gemeinsam/fahren.mjs); zerst = server/zerstoerung.mjs
      baumWalzen: w.fahrzeuge.baeumeFaellen, zerst: { baeume: w.fahrzeuge.baeumeFaellen, loecher: w.fahrzeuge.wandLoecher, lochBreite: w.fahrzeuge.lochBreite, einsturz: w.fahrzeuge.einsturz } },
    waffen: w.waffen,                                                     // je Waffe (Anzeige-Einheiten); Raum/Client wenden sie mit waffenAnwenden an
    ton: { ...w.ton, toene: w.toene, musikLevel: w.musikLevel, radio: w.radio },   // Geräuschwelt (server/radio.mjs baut daraus die Nachricht tonEinst)
    bots: { anzahl: w.bots.anzahl, afk: w.bots.afk, pause: w.bots.pause, vertretung: w.bots.vertretung, wache: w.bots.wache, wacheLp: w.bots.wacheLp },   // simulierte Mitspieler, AFK-Vertretung (server/bots.mjs), Wache (server/botwache.mjs)
    wetter: { ...w.wetter },   // 0.98.0 Gregor: Wetter (server/tageszeit.mjs schickt es mit der Spielzeit)
    egoansicht: { ...w.egoansicht },   // Arme der Ego-Ansicht (nur die Clients, Nachricht `egoansicht`)
    nachtlicht: { ...w.nachtlicht },   // Licht bei Nacht (nur die Clients, Nachricht `nachtlicht`)
    zeit: { ...w.zeit, sichtOhne: w.zeit.sichtOhne / 100, sichtLampe: w.zeit.sichtLampe / 100, horde: w.zeit.horde / 100 },   // Tag und Nacht (server/tageszeit.mjs)
    ice: iceAus(optionen),
  };
}
// Kurzweg für Tests und Werkzeuge: alte Optionen → Laufzeitform
export const ausOptionen = (o = {}) => laufzeit(vonOptionen(o), o);

// ICE-Server für die Sprachverbindungen (WebRTC) aus den Add-on-Optionen (wie im 2D-Vorbild bleiben sie dort: das TURN-Passwort gehört nicht in die Verwaltung).
// Leer = keine: im Heimnetz finden sich die Browser direkt. Für Mitspieler von außen: stun_server (z. B. stun:stun.l.google.com:19302), bei strengem NAT zusätzlich turn_server.
export function iceAus(o = {}) {
  const ice = [];
  const stun = String(o.stun_server ?? '').trim();
  if (stun && stun.toLowerCase() !== 'aus') ice.push({ urls: stun });
  const turn = String(o.turn_server ?? '').trim();
  if (turn) {
    const eintrag = { urls: turn };
    if (o.turn_username) eintrag.username = String(o.turn_username);
    if (o.turn_password) eintrag.credential = String(o.turn_password);
    ice.push(eintrag);
  }
  return ice;
}

// 0.99.11 Gregor: Aufklärungsdrohne „Vorgabe 6 min“, Zufallseinschlag seltener (5 min) – einmalig: Dateien mit den alten Vorgaben (240 s, 120 s) bekommen die neuen
export const TRUPPEN_STAND = 2;   // 2: 11.12. Sichtweite am Tag 90 → 150 m
export function truppenUmstellen(g) {
  if (!g?.truppen || (g.truppenStand ?? 0) >= TRUPPEN_STAND) return g;
  const t = { ...g.truppen }; if ((g.truppenStand ?? 0) < 1) { if (t.aufklaerung === 240) t.aufklaerung = 360; if (t.einschlag === 120) t.einschlag = 300; } if (t.sichtTag === 90) t.sichtTag = 150;
  return { ...g, truppen: t, truppenStand: TRUPPEN_STAND };
}

// 24.12. gespeicherte alte Vorgabe der Nacht (22:00–5:30) einmalig auf die neue umstellen; eigene Zeiten bleiben
const ZEIT_STAND = 1;
export function zeitUmstellen(g) {
  if (!g?.zeit || (g.zeitStand ?? 0) >= ZEIT_STAND) return g;
  const alt = Number(g.zeit.nachtBeginn) === 22 && Number(g.zeit.nachtEnde) === 5.5;
  return { ...g, zeit: alt ? { ...g.zeit, nachtBeginn: ZEIT_VORGABE.nachtBeginn, nachtEnde: ZEIT_VORGABE.nachtEnde } : g.zeit, zeitStand: ZEIT_STAND };
}

// 25.12. Gregor: Panzergranate stärker – gespeicherte alte Vorgaben (400, 5 m) einmalig auf die neuen (500, 10 m); eigene Werte bleiben
export const KANONE_STAND = 1;
export function kanoneUmstellen(g) {
  if (!g?.fahrzeuge || (g.kanoneStand ?? 0) >= KANONE_STAND) return g;
  const f = { ...g.fahrzeuge }; if (f.kanoneSchaden === 400) f.kanoneSchaden = 500; if (f.kanoneRadius === 5) f.kanoneRadius = 10;
  return { ...g, fahrzeuge: f, kanoneStand: KANONE_STAND };
}

// 26.12. gespeicherte alte Vorgabe der Zivilisten in Kertsch (12) einmalig auf die neue umstellen; eigene Werte bleiben
export const MENSCHEN_STAND = 1;
export function menschenUmstellen(g) {
  if (!g?.zombies?.level || (g.menschenStand ?? 0) >= MENSCHEN_STAND) return g;
  const level = { ...g.zombies.level }; if (level.kertsch?.menschen === 12) level.kertsch = { ...level.kertsch, menschen: LEVEL_VORGABEN.kertsch.menschen };
  return { ...g, zombies: { ...g.zombies, level }, menschenStand: MENSCHEN_STAND };
}

// Datei mit den Einstellungen (datei = null: nur im Arbeitsspeicher, z. B. Tests). Ohne Datei beginnen die Werte bei `start` (gespeicherte Form).
export class EinstellungsDatei {
  constructor(datei, start = null) {
    this.datei = datei;
    let gespeichert = null;
    try { if (datei) gespeichert = JSON.parse(fs.readFileSync(datei, 'utf8')); } catch { /* erster Start */ }
    this.werte = gespeichert ? bereinige(menschenUmstellen(kanoneUmstellen(zeitUmstellen(truppenUmstellen(waffenUmstellen(gespeichert)))))) : start ? bereinige(start) : grundwerte();
    if (gespeichert?.superuserPasswort || gespeichert?.zugangscode || (gespeichert?.truppen && (gespeichert.truppenStand ?? 0) < TRUPPEN_STAND) || (gespeichert?.zeit && (gespeichert.zeitStand ?? 0) < ZEIT_STAND) || (gespeichert?.fahrzeuge && (gespeichert.kanoneStand ?? 0) < KANONE_STAND) || (gespeichert?.zombies && (gespeichert.menschenStand ?? 0) < MENSCHEN_STAND)) this.aendern({});   // Klartext → Hash; Umstellung sofort speichern   // Klartext aus der Datei: sofort als Hash zurückschreiben
  }

  aendern(neu) {
    if (neu && typeof neu === 'object' && ('superuserHash' in neu || 'zugangHash' in neu)) { neu = { ...neu }; delete neu.superuserHash; delete neu.zugangHash; }   // einen Hash gibt es nur aus der Datei, nie über die Oberfläche
    this.werte = bereinige(neu, this.werte);
    if (this.datei) {
      try {
        fs.mkdirSync(path.dirname(this.datei), { recursive: true });
        fs.writeFileSync(this.datei + '.neu', JSON.stringify(this.werte, null, 2), { mode: 0o600 });
        fs.renameSync(this.datei + '.neu', this.datei);
      } catch (e) { console.error('Einstellungen nicht gespeichert:', e.message); }
    }
    return this.werte;
  }
}

// Einstellungen für Browser/Verwaltung: nie Hash oder Passwort, nur „gesetzt“
export function oeffentlich(werte) {
  const { superuserHash, superuserPasswort, zugangHash, zugangscode, zugangLoeschen, ...rest } = werte;
  return { ...rest, superuserGesetzt: hashGueltig(superuserHash), zugangGesetzt: hashGueltig(zugangHash) };
}
// Für den Export: ohne Superuser-Hash/-Passwort
export function ohneGeheimnisse(werte) {
  const { superuserHash, superuserPasswort, superuserGesetzt, superuserLoeschen, zugangHash, zugangscode, zugangGesetzt, zugangLoeschen, ...rest } = werte ?? {};
  return JSON.parse(JSON.stringify(rest));
}

// Beschreibung für die Verwaltungsseite (sie baut ihre Felder daraus; die Seite lädt unter HA-Ingress keine Dateien aus gemeinsam/)
export const beschreibung = (art = 'zombies') => fuerSpielart(vollBeschreibung(), art);
const vollBeschreibung = () => ({
  gruppen: GRUPPEN, waffenListe: WAFFEN_LISTE, schussTonAuswahl: SCHUSS_TON_AUSWAHL, levelFelder: LEVEL_FELDER, levelKatalog: LEVEL_KATALOG, tonKatalog: TON_KATALOG, tonVorgabe: TON_VORGABE, musikVorgabe: MUSIK_LEVEL_VORGABE,
  werferFelder: WERFER_FELDER, werferVorgabe: Object.fromEntries(ZOMBIE_NORMAL.map(n => [n, werferVorgabe(n)])),
  zombieGruppen: ZOMBIE_GRUPPEN.map(g => [g.id, g.titel]),
  zombieArten: ZOMBIE_NORMAL.map((id, i) => ({ id, name: ZOMBIE_NAMEN[id] ?? id, comic: ZOMBIE_TYPEN_COMIC.includes(id), gruppe: zombieGruppe(id), kriecher: (ZOMBIE_ART[i]?.tempo ?? 1) < 1 })),
});
