# Zombi3D

Kooperatives 3D-Zombiespiel im Browser (später bis 10 Spieler). Dieser Stand (0.3.0) kann: gemeinsam in der Spielwelt laufen, Zombies bekämpfen (Nahkampf und Schusswaffen), zu Boden gehen und wiederbelebt werden. Durchsuchen folgt.

## Installation und Zugang

- Port 2567 (Container) ist auf 8776 gelegt. Gespielt wird über `http://<HA-Adresse>:8776`; für Zugang von außen den Port hinter Reverse Proxy oder Cloudflare-Tunnel legen (WebSockets nötig).
- In der HA-Seitenleiste erscheint „Zombi3D“ (nur für Administratoren): das ist die **Verwaltung** (siehe unten), nicht das Spiel.
- Figuren, Zombies und Waffen (Sketchfab, CC BY 4.0, Comic-Zombies von Jungle Jim und chaofrankj CC BY 4.0, Quaternius CC0; welche Arten vorkommen, stellst du je Level in der Verwaltung ein; Animationen Quaternius CC0) sowie Möbel (CC0, Quaternius/Kenney) sind im Add-on enthalten, es muss nichts nach `/share/zombi3d` kopiert werden. Optional dort: Tondateien in `toene/` (Zombie-Stöhnen, Schüsse, Türen, Musik, Eilmeldungen …; sie sind nicht im Repo, weil viele nicht frei lizenziert sind). Welche Datei zu welchem Geräusch gehört, stellst du in der Verwaltung im Reiter „Ton“ ein (Waffen- und Nahkampfgeräusche direkt bei der jeweiligen Waffe im Reiter „Waffen“); die Vorgabe nutzt die Dateinamen des 2D-Spiels. Ohne Dateien spielt das Spiel erzeugte Ersatztöne. Beim Beitritt wählst du eine von vier Figuren (Matt, Lis, Sam, Shaun); die Wahl wird im Browser gemerkt und auch den anderen Spielern gezeigt. Safehouse ist die Kirche: Start, Kiste und Neustart liegen dort (Schikane aus Barrikaden hinter der Tür).

## Ränder der Karte und Kulisse (ab 0.39.0)

Die Spielfläche endet nicht mehr an einer unsichtbaren Wand, sondern an echten Linien: im Westen jenseits der B 11 (Zaun und Bauzaun), im Osten an der Hangkante über der Isar (Holzgeländer), im Norden und Süden mitten durch die Wohngebiete (Bauzaun mit Sichtschutz, Doppelstabmattenzaun, Hecke). An jeder Straße, jedem Weg und jedem Gleis, die aus der Fläche hinausführen, steht eine **Quarantänesperre**: Betonleitwände mit NATO-Draht und Warnleuchten, querstehende Wracks, ein Panzer-Lkw, Absperrgitter, Schilder „Sperrgebiet · Quarantäne“ und nachts ein Flutlichtmast. Nichts davon ist durchlässig – weder für Spieler noch für Zombies, Menschen, Bots oder Fahrzeuge; auch Panzer und Kanone können Zäune, Wände und Sperren nicht durchbrechen; Schüsse halten an der Wand (die Betonleitwand ist 0,82 m hoch, darüber fliegt ein Schuss weiter). Zombies kommen nie von außen: Nachschub und Horden erscheinen nur innerhalb der Fläche.

**Bundeswehrposten (ab 0.48.0):** An der B 11 im Norden und Süden und am Südende der Böhmerwaldstraße stehen Posten mit je vier Soldaten, Leopard, Zelt, Sandsäcken und Flutlicht. Die Soldaten schießen auf Zombies in Sicht bis 55 m, solange ein Spieler in der Nähe ist; sie sind unverwundbar. Grüne Lichtsäulen und das Zeichen „BW“ auf Karte (M) und Minikarte zeigen, wo sie stehen. Unter den Zombies sind auch gefallene Soldaten in Flecktarn (Verwaltung → Level → Zombie-Arten, Gruppe „Bundeswehr (Flecktarn)“).

**Tagruhe (ab 0.48.0):** Verwaltung → Level → „Zombies ruhen tagsüber“ (ab Werk an). Tagsüber dösen die Zombies in Gruppen von zwei bis vier in Häusern; Lärm (Schüsse, Rennen, Türen, Autos), Nähe unter 3 m oder ein Treffer wecken sie. Wache Zombies sehen bei Tag nur ein Viertel so weit, sie folgen vor allem Geräuschen. Im Freien erscheint tagsüber höchstens alle 120 s einer (einstellbar). Horden gibt es nur nachts; ab der Abenddämmerung wachen alle auf.

**Drei-Tage-Bogen (ab 0.49.0):** Verwaltung → Level → „Spielablauf“ (ab Werk an). Tag 1: Safehouse verbarrikadieren (3 Barrikaden). Jede Nacht ab der Abenddämmerung alle 3 Minuten eine Horde zum Safehouse. Mittlere Tage: Menschen retten – sie folgen, wer bis auf 4 m herankommt, und sind an einer Tür des Safehouse in Sicherheit; fehlen Menschen, kommen zu Tagesbeginn welche dazu. Letzter Tag: Benzinkanister ins Safehouse bringen (abgegeben wird automatisch, wer drinnen steht), danach gibt die Evakuierung den Funkruf frei. Einstellbar: Tage 2–5 (Vorgabe 3), Menschen je Rettungstag (10), Benzinkanister (2). Neuer Tag = Sonnenaufgang.

**Bundeswehrposten (ab 0.50.0):** Verwaltung → Level → „Bundeswehr“. „Panzer an den Posten feuern“ (ab Werk an): Der Leopard zielt auf Gruppen ab 3 Zombies in 25–160 m Entfernung und feuert etwa alle 9 s (Schaden und Radius wie die Kanone des fahrbaren Leopard); nie, wenn ein Spieler näher als 9 m am Einschlag oder 2,5 m an der Schussbahn steht. „Kein Zombie-Nachschub im Umkreis der Posten“ (Vorgabe 70 m, 0 = aus). „Munition in Behältern nahe den Posten“ (Vorgabe 25 %, Umkreis 80 m).

**Posten fallen (ab 0.51.0):** Verwaltung → Level → „Bundeswehr“ → „Posten fallen am Abend von Tag“ (Vorgabe 3, 0 = nie). Tage zählen ab Spielbeginn, ein neuer Tag beginnt mit Sonnenaufgang. Am Fall-Tag kommt eine Spielstunde vor der Abenddämmerung ein Funkspruch; ab der Nacht greift an jedem Posten mit einem Spieler im Umkreis von 300 m eine Horde (14 Zombies) an, andere Posten fallen still. Nach 25 s fällt alle 4 s ein Soldat und steht als Flecktarn-Zombie auf. Danach schweigt der Panzer, Nachschub und Munition sind wie überall, und am Posten liegt Beute (60 Gewehr-, 45 Pistolenmunition, Medikit, 2 Verbände; verfällt nicht).

**Kopfschuss tötet sofort (ab 0.48.0, seit 0.51.2 milder):** Verwaltung → Kampf → „Kopfschuss tötet sofort, Körpertreffer zählen weniger“, ab Werk an. Ein Kopfschuss tötet jeden Zombie sofort; Kugeln in Rumpf und Beine machen nur einen Teil des Schadens: „Körpertreffer: Schaden geteilt durch“ (Vorgabe 3, Pistole 9 Treffer statt 3; 100 = praktisch nur Kopfschüsse). Nahkampf, Fahrzeuge und Explosionen wirken voll. Bots zielen auf den Kopf.

Dahinter liegt, rund 500 m tief, eine **Kulisse**: Gelände und Luftbild, einfache Häuser, Wald, die Isar mit ihrem Kiesbett als Wasserfläche und am Horizont im Süden die **Alpen** (aus dem Höhenmodell gerechnete Silhouetten, passend zu Tag, Abend und Nacht). Sie ist nicht begehbar, wird wie die Welt in Kacheln erst in Sichtweite geladen und kostet wenig (rund ein Zeichenaufruf je geladene Kachel und je Teil).

Die **Karte** (Taste M, in der großen Karte der Knopf „Ganze Karte“ oder **−** über die weiteste Stufe hinaus) zeigt die Grenze, die Sperren (rote Rauten), Gewässer, das Safehouse und deine Lage mit Blickrichtung; die Übersicht zeigt die ganze Karte auf einmal.

## Laden der Welt (ab 0.36.0)

Die Spielwelt ist in Kacheln zu 250 m geteilt. Gezeichnet und im Speicher ist nur, was um die eigene Figur gebraucht wird; wie weit, richtet sich nach der Grafikstufe (je weiter die Sicht, desto weiter). Fernes bekommt ein kleineres Bodenbild und keine Fensterrahmen. Vor „Spielen“ wird die Umgebung des Safehouse geladen (Prozent auf dem Knopf), unterwegs wird im Hintergrund nachgeladen – beim Fahren ein Stück voraus. Nur wenn in der Nähe etwas fehlt (Sprung an einen fernen Ort, sehr langsames Netz), erscheint kurz „Umgebung wird geladen“. Die Karte ist seit 0.37.0 1,5 × 1,5 km groß (Geretsried zwischen B 11 und Isarhang, 36 Kacheln); die Pläne der begehbaren Häuser laden erst, wenn du dich auf etwa 170 m näherst (bis dahin ist ein Haus ein fester Block), und im Spiel ist nie mehr als ein Teil der Karte im Speicher. Die Ränder der Karte sind unsichtbare Wände (ein eigenes Paket gestaltet sie später). Am Spiel selbst ändert sich nichts.

## Verwaltung (ab 0.14.0)

Seitenleiste → **Zombi3D**. Jede Änderung wird sofort gespeichert (`/data/einstellungen.json`, bleibt bei Updates und Neustarts erhalten) und gilt im laufenden Spiel ohne Neustart. „↺“ stellt die Vorgabe eines Werts wieder her.

- **Level:** Werte je Level (Geretsried, Königsdorf, Kertsch, Wetrowsk; in Klammern die Vorgaben für Geretsried): Zombies draußen = Grundzahl (8) + je Spieler (5) × Spielerzahl, Lebenspunkte (100), Schaden je Schlag (12, Takt 0,9 s), Tempo beim Jagen (15 km/h), Sichtweite (21 m), Horde je Spieler (8, 0 = keine Horden), erste Horde nach (90 s), Abstand der Horden (240 s), Dauer einer Horde (600 s).
- **Zombie-Arten je Level:** Karten mit Bild, Name und Häkchen für alle Comic-Zombies und alle realistischen Zombies. Der Server erzeugt nur die angehakten Arten, gleich verteilt. Ist keine angehakt, kommen die Comic-Arten. Kriecher sind niedrig und langsam. Nach einer Änderung verschwinden untätige Zombies der abgewählten Arten sofort.
- **Allgemein:** Kampf (Reserve-Magazine beim Start 2, Waffenschaden 100 %, Faustschlag 25, Schüsse treffen Mitspieler aus, Leichen 10 s), Durchsuchen und Inventar (Fundmenge 100 %, Nachfüllzeit 900 s, Inventarplätze 8), Sprechen und Funk (an, Hörweite 40 m, durch die Decke 35 %, durch die Hauswand 10 %, Funkkanal 70 %, Reden lockt Zombies aus), Netz (Sichtradius 400 m). Reserve-Magazine gelten für neu beitretende Spieler.
- **Aufgaben und Quiz (ab 0.15.0):** je Level Aufgaben gleichzeitig (3, 0 = aus), Belohnung (100 %), Umfang (100 %), Pause bis zur nächsten Aufgabe (30 s), Quizfrage beim Durchsuchen (30 %, 0 = kein Quiz), Zusatzfunde bei richtiger Antwort (2). Unter „Allgemein“: Antwortzeit (30 s) und die Adresse des Wikis für den Link „Im Wiki nachlesen“. Die Fragen kommen von der Wiki-Seite `krisenvorsorge:spielfragen` (über `/share/dokuwiki/…`), sonst aus der mitgelieferten Liste.
- **Superuser:** Passwort für den Testzugang setzen oder löschen (mindestens 8 Zeichen, gespeichert wird nur ein scrypt-Hash). „Testzugang“ im laufenden Spiel im Menü (Esc) aufklappen und das Passwort eingeben; im Menü erscheint dann das Testmenü: alle Waffen, Schalldämpfer, Munition, unverwundbar (nach jeder Anmeldung an), auffüllen, Autoschlüssel, Horde 10/25, Zombies weg, Sprung zu den Bundeswehrposten (Nord B 11, Süd B 11, Süd Böhmerwaldstraße). Fünf Fehlversuche sperren den Zugang für eine Minute.
- **Spiel:** wer gerade spielt, Zahl der Zombies, Einstellungen herunterladen (ohne Passwort-Hash), alle Werte auf Vorgabe.

Die Verwaltung ist nur über die Seitenleiste erreichbar (Home-Assistant-Anmeldung), nicht über den Spielport.

## Optionen

Seit 0.14.0 stehen nur noch die Vermittlungsserver für die Sprache in den Add-on-Optionen (sie gelten nach einem Neustart des Add-ons):

- `stun_server`, `turn_server`, `turn_username`, `turn_password` (leer): Leer = keine; im Heimnetz finden sich die Browser direkt. Für Mitspieler von außen z. B. `stun:stun.l.google.com:19302`, bei strengem NAT zusätzlich ein TURN-Server. Klappt die direkte Verbindung nicht, läuft die Sprache über den Spielserver.

## Chat, Sprechen, Funk (ab 0.13.0)

- **Enter** oder Knopf „Chat“: Nachricht an alle. **T** halten = Sprechtaste (wenn in den Einstellungen „Taste halten“ gewählt ist), Knopf „Mikro“ = Mikrofon an/aus. Das Mikrofon gibt der Browser nur über https frei.
- Mitspieler hört man nach Entfernung (bis 40 m voll). Tragen zwei Spieler ein **Funkgerät** im Inventar, hören sie sich überall.
- **Tablet/Handy:** links Stick (weit = rennen), rechts wischen = Blick (die untere rechte Fläche bleibt frei zum Zielen), Knöpfe für Feuer, Zielen, Laden, Waffe, E, Mikro in einer Spalte am rechten Rand unter der Leiste; oben rechts Inventar, Lampe, Kamera, Chat, Menü. Größe und Deckkraft im Menü.

## Bots (simulierte Mitspieler)

- Solange nur ein Mensch spielt, laufen Bots mit (Verwaltung → „Bots“: Vorgabe 2; jeder weitere Mensch ersetzt einen). Sie heißen Resi, Vroni, Sepp … mit 🤖 hinter dem Namen und spielen einen zufälligen Helden – nie denselben wie ein Mensch oder ein anderer Bot (wählt ein Mensch seine Figur oder seinen Namen, wechselt der Bot).
- Sie folgen, öffnen Türen, gehen Treppen, schießen auf Zombies (nie durch Wände, nie an Mitspielern vorbei), laden nach, nehmen bessere Waffen, Munition und Verbandszeug, verbinden sich, heben Liegende auf und weichen vor Horden zurück. Einer bleibt immer beim Menschen, die anderen durchsuchen die Häuser im Umkreis. In Fahrzeuge steigen sie nur auf Befehl; selbst fahren sie nur, um Zombies an den Scheiben zu entkommen.
- **Befehle im Chat** (deutsch oder englisch, mit Namen oder „alle“/„bots“ davor; kurze Befehle ohne Anrede gelten für alle): „Resi, komm“ / „folgt mir“ / „follow me“ · „bleib hier“ / „stay here“ (hält Wache) · „durchsuchen“ / „search“ · „zum Safehouse“ / „back to base“ · „hol Verband“ / „hol Munition“ / „get ammo“ (bringt es dir) · „einsteigen“ / „steig ein“ / „get in“ (in dein Fahrzeug, solange Platz ist; im Panzer bedient der erste Bot den Turm) · „aussteigen“ / „raus“ / „get out“ · „frei“ (entscheidet wieder selbst). Steigst du aus, steigen auch die Bots aus.
- **Abwesend:** Wer 60 s nichts tut (einstellbar, 0 = nie), wird von einem Bot gespielt (🤖 am Namen), bis er wieder eine Taste drückt oder die Maus bewegt. Bricht die Verbindung ab, bleibt die Figur 120 s; wer mit demselben Namen wieder beitritt, übernimmt sie dort, wo sie steht.

## Steuerung

Niedrige Möbel (bis 0,8 m: Betten, Couchtische, Fernsehschränke …) überwindet man ohne Taste: etwa 0,3 s dagegen laufen, dann steigt die Figur mit halbem Tempo darüber. Hohe Möbel, Wände und Fenster halten weiter auf.

WASD gehen, Shift halten = rennen, CapsLock = Dauerrennen, V = Kamera wechseln (Third-Person / Ego), Esc = Menü (Kamera, Grafik, Kamera-Abstand, Lautstärke).
Linke Maustaste (gehalten) = Schlag bzw. Feuer, rechte Maustaste (gehalten) = Zielen (kein Rennen beim Zielen), R = Nachladen, F = Schlag (auch mit Waffe), 1/2/3 oder Mausrad = Faust / Waffenplatz 1 / Waffenplatz 2, Strg + Mausrad = Kamera-Zoom (Third-Person; auch im Menü), E = Waffenkiste öffnen, E halten = Mitspieler wiederbeleben (bis 2 m, 4 s; geht nur mit einem großen Medikit, das dabei verbraucht wird). Maus vorher per Klick fangen.

**Im Gefecht:** Das G28 schießt Einzelfeuer: ein Druck, ein Schuss, für den nächsten loslassen und neu drücken. Taste 7 (oder die Zahl der Waffe noch einmal, am Handy der Knopf „GP-30“) schaltet bei der AK mit Granatwerfer zwischen Gewehr und Granatwerfer um. Beim Zielen stellt das Mausrad die Entfernung ein. Am Turm von Leopard, Marder und Puma wählt Taste 1 die Kanone und Taste 2 das Maschinengewehr. Taste 6 ruft zu Fuß den Nachschub und im Kampffahrzeug einen Munitions-Lkw.

**Reichweiten:** Pistole 60 m, Gewehr 150 m, Schrotflinte 30 m. Voller Schaden bis 28,75 / 51,75 / 20 m, dahinter sinkt er bis zur Grenze auf die Hälfte. Weit entfernte Ziele nur im Stehen und mit Zielen. Bots schießen höchstens bis zum Beginn des Abfalls.

**Eckkarte:** antippen/anklicken oder Taste M vergrößert sie. Zoom in fünf Stufen mit den Knöpfen **+** und **−** an der Karte, mit dem Mausrad über der Karte oder den Tasten **+** und **−** (auch Ziffernblock), am Handy mit zwei Fingern auf der Karte; die Stufe bleibt gespeichert. Bei gefangenem Mauszeiger sind die Knöpfe ausgeblendet (dann die Tasten nehmen), das Mausrad wechselt dort wie gewohnt die Waffe.

Start: Pistole mit 15 Schuss und zwei Reserve-Magazinen. Neben dem Safehouse steht eine Waffenkiste (bis 2,5 m, E): sie tauscht Platz 2 zwischen Gewehr und Schrotflinte und füllt Munition auf (Vorgriff auf das Durchsuchen in M3). Schüsse sind laut: Zombies im Umkreis von ca. 47 m (Gewehr 66 m) laufen zur Schussstelle. Treffer am Kopf zählen doppelt; Häuser und Baumstämme halten Kugeln auf.

## Fahrzeuge (ab 0.16.0)

Mit **E** steigt man in ein Fahrzeug ein und wieder aus. Leopard, Marder, Unimog, Feuerwehr und Rettungswagen fahren sofort; Autos, Polizeiwagen, Lastwagen und Bus brauchen einen **Autoschlüssel** aus dem Durchsuchen (er passt überall und bleibt im Inventar). Im Bus fahren bis zu 20 Leute mit; er braucht viel Platz zum Wenden. Der erste fährt; im Panzer bedient der zweite den Turm – allein macht das der Fahrer. Motor, Kanone und Martinshorn locken Zombies an.
- **Sicher ist man nur im Leopard, im Marder, im Evakuierungsbus – und in Fahrt** (ab etwa 5 km/h). Steht ein anderes Fahrzeug, kommen Zombies, die die Insassen sehen, an die Scheiben und trommeln dagegen; sind sie zerbrochen, greifen sie Fahrer und Mitfahrer an. Anfahren schüttelt sie ab, Aussteigen geht jederzeit. Zerbrochene Scheiben bleiben es bis zum nächsten Spiel. Bots fahren am Steuer davon, sonst steigen sie bei zerbrochener Scheibe aus und kämpfen.

- **PC:** WASD fahren, Leertaste bremsen, **T** Tempostufe (30 / 50 / 70 / 100 km/h, soweit unter dem Höchsttempo des Fahrzeugs, zuletzt das Höchsttempo; die Wahl wird gemerkt, ohne eigene Wahl 50 km/h), Umschalt langsam; die Lenkung baut sich bei Rädern in etwa einer Sekunde auf (kurzes Tippen lenkt nur leicht), beim Rückwärtsfahren bleibt der Blick nach vorn, Maus = Kamera und Turm, linke Maustaste = Kanone (Leopard) bzw. Bordkanone (Marder), **L** Licht (nachts brennt es bei besetzten und rollenden Fahrzeugen von selbst), **H** Blaulicht und Martinshorn (Polizeiwagen, Feuerwehr, Rettungswagen), **R** Radio (Autos).
- **Tablet:** Stick = Gas und Lenkung, Knöpfe Raus, Tempo, Licht/Blaulicht/Radio, Bremse und der Feuerknopf für die Turmwaffe; Wischen dreht Kamera und Turm.
- Panzer walzen Zombies und Autos platt, Autos überfahren Zombies ab etwa 30 km/h. Ein harter Aufprall verletzt die Insassen eines Autos.
- In der **Verwaltung** stellt man je Level ein, welche Fahrzeuge fahrbar sind, und in der Gruppe „Fahrzeuge“ Tempo, Schlüssel, Walzen, Lärm, die Haltbarkeit der Scheiben und die Werte der Kanonen.
- **Kanone und Umgebung:** Die Leopard-Kanone fällt Bäume und reißt Löcher in die Wände begehbarer Häuser (nicht am Safehouse) – durch das Loch kann man gehen und schießen, Zombies kommen aber auch herein. Die Marder-Bordkanone braucht dafür mehrere Treffer; Panzer walzen Bäume um. Ein Pfeil am Boden und in der Fahranzeige zeigt die Fahrtrichtung (rückwärts orange). In der Verwaltung abschaltbar („Bäume fällbar“, „Kanone reißt Löcher in Hauswände“, „Wandloch: Breite“).

Plattgewalzte Autos (0.26.1) bleiben als zerknautschte Wracks mit Scherben, Trümmern und Ölfleck liegen – bei allen Spielern gleich.

## Menschen und Zivilverkehr (ab 0.32.0)

- Zu Spielbeginn (und mit jedem neuen Spiel) stehen Menschen in der Nähe des Startplatzes und ein paar Zivilautos fahren mit Fahrer durch die Straßen. Zombies jagen sie wie euch; ein Biss genügt, danach stehen sie als Zombie auf (ist die Obergrenze lebender Zombies erreicht, später).
- Ihr könnt sie nicht verletzen: Schüsse und Schläge gehen an ihnen vorbei, eure Fahrzeuge schieben sie beiseite. Ein besetztes Zivilauto lässt sich nicht übernehmen oder plattwalzen. Wird der Fahrer herausgezogen, ist es ein gewöhnliches Auto.
- Verwaltung → Level: „Menschen zu Spielbeginn“ (12), „Zivilautos zu Spielbeginn“ (4), „Verwandlung spätestens nach“ (180 s; 0 = Gebissene bleiben liegen). Änderungen der Anzahl wirken sofort.
- **Aussehen (ab 0.34.0):** zwölf verschiedene Frauen und Männer. Bei 12 Menschen ist jede Figur einmal da; bei mehr (und bei herausgezogenen Fahrern) wiederholen sich Figuren mit anderer Farbe des Oberteils – nie zwei völlig gleiche.
- Wer sich verwandelt, bleibt als er selbst erkennbar (fahle Haut, Blut) und ist als Zombie so groß wie vorher. Tempo, Stimme und Verhalten richten sich wie bisher nach der Zombie-Art, die der Server zufällig wählt.

## Quellen

Geodaten © Bayerische Vermessungsverwaltung, CC BY 4.0 (Gelände DGM1, Luftbild DOP20, LoD2-Gebäude, Einzelbäume). Alpenpanorama: Contains modified Copernicus DEM GLO-30 data (2021), © DLR e. V. und Airbus Defence and Space GmbH, im Auftrag der EU und der ESA. Texturen: ambientCG (CC0). Menschen der Stadt: Microsoft Rocketbox (MIT, © 2020 Microsoft). Gemälde in den Häusern: Metropolitan Museum of Art und Cleveland Museum of Art, Open Access (CC0). Figuren und Waffen: Sketchfab-Urheber (CC BY 4.0, Namen und Links in CREDITS.md), Kiste: Quaternius (CC0), siehe `client/modelle/QUELLEN.txt`.

## Aufgaben und Quiz (ab 0.15.0)

- Oben rechts stehen bis zu drei **gemeinsame Aufgaben** mit Fortschritt: Zombies erledigen, Behälter durchsuchen, ein markiertes Haus oder ein Sonderfahrzeug durchsuchen, ein Fahrzeug erkunden, Benzinkanister (oder Messer, Baseballschläger) zur Waffenkiste in der Kirche bringen, einen Mitspieler wiederbeleben. Pfeil und Meter zeigen den Weg, am Ziel steht eine gelbe Lichtsäule. Ist eine Aufgabe erledigt, bekommt jeder Spieler die Belohnung ins Inventar.
- Beim **Durchsuchen** kommt manchmal eine Quizfrage (Antwort anklicken oder antippen, am PC auch 1/2/3; ✕ oder Esc = nicht antworten). Richtig beantwortet liegen zusätzliche Funde im Behälter.

## Helden, Durst und Hunger

- **Heldenwahl:** auf der Startseite nach Frauen und Männern geordnet, mit großer 3D-Vorschau (mit Maus oder Finger drehen). Modelle werden erst bei der Auswahl geladen.
- **Stärken:** jeder Held hat 12 Punkte auf Zielen (je Stufe 8 % Chance auf einen Schuss ohne Munitionsverbrauch), Tempo (+4 %), Zähigkeit (Schaden 1 / (1 + 0,1 je Stufe)), Ausdauer (Durst/Hunger −10 %), Leise (Hörweite −8 %), Sanitäter (Aufhelfen und Verbände +15 %), Tragen (+1 Platz ab Stufe 3, +2 ab 5). Verwaltung → „Helden“ schaltet sie ab.
- **Durst und Hunger:** Durst ist nach 60, Hunger nach 90 Minuten leer (Verwaltung → „Durst und Hunger“, auch abschaltbar). Leer kostet 0,25 Leben je Sekunde bis zum Zusammenbrechen. Ein Tipp auf die Anzeige über dem Lebensbalken bzw. **G** (trinken) und **B** (essen) nimmt etwas aus dem Inventar. Wasserflasche +45, Konserve +45, Riegel +20. Unter 20 % Durst ertönt alle 22–30 s ein Warnton (`toene/durst-frau.mp3`, `durst-mann.mp3`, Tonzuordnung). Bots versorgen sich selbst und nehmen davon keinen Schaden.
- **Vorräte** finden sich in Häusern, Möbeln, Mülltonnen, Kisten, Garagen und Kofferräumen in den Mengen des 2D-Spiels (Verwaltung → „Durchsuchen und Inventar“ → „Vorräte“; Anteil der Möbel mit Vorräten 30 %). Bretter lassen sich vorerst nur sammeln.

## Ansteckung (ab 0.42.0)

Zombiebisse können Spieler und Bots anstecken. Einstellbar je Level in der Verwaltung (Gruppe „Ansteckung“): **an/aus**, **Chance je Biss** (Vorgabe 12 %), **Zeit bis zur Folge** (Vorgabe 90 min; die Uhr ruht im Safehouse, am Boden und im Evakuierungsbus) und **Folge**: „Am Boden, dann Neustart“ (die Figur geht zu Boden, normaler Ablauf mit Wiederbeleben oder Neustart; ein Medikit hilft dann nicht gegen die Infektion) oder „Wird zum Zombie“ (an ihrer Stelle steht ein normaler Zombie, die Figur startet neu). Bots haben dieselbe Folge. Infizierte laufen mit Tempo ×0,85, sehen einen grünlichen Bildrand und die Restzeit („Infiziert – 1:12:30“); Mitspieler sehen ein ☣ am Namensschild. Heilung: die **Spritze** (selten in Warenregalen, Badschränken, Wohnhäusern und Kofferräumen; benutzen wie einen Verband, Taste H). Bots spritzen sich selbst, wenn sie eine haben.

## Durchsuchen und Inventar (ab 0.4.0)

- **E** am Behälter durchsucht ihn (Balken, Stehenbleiben nötig, Treffer oder Bewegung brechen ab; es ist etwas laut). Orte: Haustüren und Garagentore (Häuser werden nur von außen durchsucht), Mülltonnen, Kisten an Gewerbebauten, Kofferräume und die Safehouse-Kiste (Grundausstattung). Wer einen Behälter durchsucht hat, macht ihn für alle leer: der Rest bleibt für andere nehmbar, bis er nach der Nachfüllzeit wieder ungesucht ist.
- **Funde:** nach dem Durchsuchen öffnet sich die Fundliste von selbst; **E**, Leertaste oder Enter nimmt alles und schließt das Fenster, eine Zifferntaste oder ein Klick auf die Zeile nimmt nur diesen Fund (Umschalt- oder Rechtsklick = ein Stück). Ein leerer Behälter öffnet kein Fenster. Im Menü: „Funde beim Durchsuchen sofort nehmen“ und „Munition und Verbände im Vorbeigehen aufnehmen“ (Vorgabe an; selbst Abgelegtes bleibt liegen). **H** benutzt einen Verband. **E** an einem Gegenstand am Boden hebt ihn auf. **I** oder **Tab** öffnet das Inventar (Raster mit Stapeln, Klick = wählen, Doppelklick/Enter = benutzen, Rechtsklick oder Entf = ablegen, Waffen ausrüsten: Pistole Platz 1, Gewehr/Schrotflinte Platz 2, Messer/Schläger Platz 3 = Nahkampf), **L** schaltet die Taschenlampe, **1/2/3** wählen Platz 1/2/Nahkampf.
- Verband (+45 LP, 1,5 s) und Medikit (+100 LP, 3 s) heilen; der Rucksack erhöht die Tragegrenze auf 16 Plätze; der Schalldämpfer halbiert den Lärm der Pistole; Benzinkanister haben noch keine Funktion. Der Inventarstand gehört dem Namen: wer mit demselben Namen wieder beitritt, bekommt ihn zurück (bis zum Serverneustart). Wer mit dem großen Medikit gerettet wird, behält seine Ausrüstung; beim Neustart am Safehouse siehe unten.

## Am Boden und Neustart (ab 0.26.0)

- Wer am Boden liegt, kann mit einem großen Medikit wiederbelebt werden und behält alles. Nach 60 s (liegen alle, auch allein: nach 10 s) fragt das Spiel: **Im Safehouse neu starten** (Taste N) oder **Warten** (Taste W). Wer wartet, behält unten den Knopf; es gibt keinen Zwangs-Neustart. Bots, abwesende Spieler (die Frage bleibt unbeantwortet, siehe „Abwesend nach“) und getrennte Verbindungen starten von selbst neu; wer liegend das Spiel verlässt, zählt ebenfalls als Neustart.
- Im Safehouse wacht man **nur mit einem Messer** auf. Alles Getragene (Waffen samt Magazin, Munition, Inventar, Rucksack, Lampe, Funkgerät, Schalldämpfer, Autoschlüssel) bleibt als Bündel liegen, wo man gefallen ist; eigene Bündel stehen orange in der Eckkarte. **E** (Handy: Knopf E) holt es zurück, auch bei fremden; was nicht passt, bleibt liegen. Bündel verschwinden erst mit dem neuen Spiel. Zettel, Andenken, Punkte und Stufen bleiben. Bots ohne Schusswaffe holen sich eine aus der Safehouse-Kiste oder suchen sich eine.
- Für jedes verbrauchte große Medikit (Wiederbeleben oder Selbstheilung) wird ein neues in einem Möbel irgendeines Hauses versteckt (mindestens 60 m vom Safehouse und 30 m von Spielern); ein schon durchsuchtes Möbel wird dadurch wieder durchsuchbar.

## Begehbare Häuser (ab 0.5.0)

- Wohnhäuser sind betretbar (nur Erdgeschoss; Treppen und Obergeschosse kommen später). **E** an der Haustür öffnet und schließt sie (nicht möglich, solange jemand in der Türöffnung steht). Offene Türen benutzen auch Zombies; eine geschlossene Tür hält sie auf, bis sie sie nach etwa 25 s Hämmern (100 HP, 4 HP/s je Zombie) eintreten – das ist laut und lockt weitere an. Zerbrochene Türen bleiben offen.
- Drinnen suchst du Möbel mit **E** ab (Kühlschrank, Herd/Spüle, Küchenschränke, Schränke, Kleiderschränke/Regale, Badschrank, Kommoden); zwischen dir und dem Möbel darf keine Wand sein. Die Art `Haus durchsuchen` von außen gibt es nur noch für Häuser am Kartenrand.
- **Läden (ab 0.37.0):** Supermärkte, Getränkemarkt, Baumarkt, Tankstelle, Kramladen und Sanitätshaus sind begehbar (offene Halle, Regalreihen, Theke). Die **Warenregale** geben Verbandszeug, Taschenlampen, Medikits und vor allem Vorräte (Wasser, Konserven, Riegel); Waffen sind dort selten. Die Gebäude tragen erfundene Namen (Korbwunder Markt, Tankstelle, Pillendreher Apotheke …) und stehen auf der Eckkarte.
- Ist man im Haus, wird Dach und Obergeschoss dieses Hauses ausgeblendet; drinnen ist es dunkler, die Fenster leuchten. Die Taschenlampe (L) hilft.
- **Kamera im Haus (ab 0.35.0):** Sie bleibt etwas näher als draußen (höchstens 3,8 m) und blickt steiler, weich beim Betreten und Verlassen; mit Maus bzw. Wischen lässt sie sich weiter neigen. Näher heran rückt sie nur, wenn eine Wand die Sicht wirklich verdeckt. Beim steilen Blick schießt die Figur auf den Punkt unter dem Fadenkreuz (wie in der Draufsicht); wer den Blick nach oben zieht, schießt wieder geradlinig entlang der Bildmitte. Beim Zielen und in der Ego-Sicht ändert sich nichts.
- Gelegentlich erscheint ein Zombie in einem Raum eines Hauses (nie in Sichtweite).
- Werkzeuge: `node tools/innen_vorbereiten.mjs` erzeugt `client/welt/innen/` (index.json + eine Datei je Weltkachel) neu (deterministisch).

## Obergeschoss und Treppe (ab 0.6.0)

- Die meisten Häuser haben ein Obergeschoss (Schlaf-/Kinderzimmer, Bad), erreichbar über eine Treppe im Flur oder Nachbarraum: einfach hineinlaufen, die Höhe folgt der Treppe. Im Haus verschwindet immer alles über deinem Geschoss (im Erdgeschoss auch das Obergeschoss), die Kamera bleibt über den Wänden.
- Möbel im Obergeschoss (Kleiderschrank, Nachttisch, Kommode, Badschrank) durchsuchst du wie unten mit **E**; zwischen den Geschossen geht das nicht (andere Ebene). Zombies folgen dir über die Treppe. Die Decke hält Kugeln, Sicht und halb den Lärm auf.

## Licht bei Nacht

- **Fenster:** Mit der Dämmerung gehen in einigen Häusern Lichter an, wohnungsweise und für alle Mitspieler gleich: warmes Lampenlicht, kühles Fernseherlicht, vereinzelt flackerndes Licht. Die meisten Häuser bleiben dunkel; ausgebrannte immer, verbarrikadierte zeigen höchstens Ritzen. Das Safehouse ist hell.
- **Lichtschein:** Aus beleuchteten Fenstern fällt Licht auf Boden und Umgebung. In Häusern ist es nachts dunkel bläulich, in beleuchteten Wohnungen warm.
- **Straßenlaternen** stehen entlang der Straßen; einige sind kaputt, einige flackern. Wer im Lichtkreis steht (Helden, Zombies, Fahrzeuge, eigene Arme), ist heller zu sehen. Durch die Masten kann man hindurchgehen und -fahren.
- Das Licht ist nur Darstellung: Wie gut Zombies nachts sehen, hängt wie bisher von Uhrzeit und Taschenlampe ab.
- Verwaltung → „Licht bei Nacht“: Anteil beleuchteter Häuser, Laternen an/aus, Anteil kaputt und flackernd.

## Ego-Arme (ab 0.26.0)

Verwaltung → „Ego-Ansicht“ → „Ego-Arme“: Welche Arme und Hände man in der Ich-Perspektive sieht. Gilt für alle Spieler und sofort (ohne Neustart). Zur Wahl:

- Bisherige: schlichte Handschuhe (Vorgabe)
- Dunkle Jacke, Lederhandschuhe („Fps arms“, DJMaesen)
- Abgetragene Jacke, offene Fingerkuppen („Arms6“, DJMaesen)
- Tarnjacke, fingerlose Handschuhe („FPS Arms“, Tactical_Beard)

Waffenhaltung und Griffe sind bei allen gleich. Lizenzen (CC BY 4.0) stehen in den Credits.

## Räume, Verstecke und Geheimnisse

Jedes Haus hat einen festen Zustand: bewohnt-verlassen, geplündert, ausgebrannt oder verbarrikadiert – mit passenden Farben, Spuren, umgestürzten Möbeln und Barrieren (Kistenstapel, umgestürzte Tische, Fässer – an der Wand, nie vor Türen, Treppen oder Behältern; seit 0.35.2 keine Zäune mehr), die Wege verengen, aber nie ganz versperren. Vor und hinter jeder Tür bleibt 1,2 m frei. Etwa 4 von 10 Räumen sind weiß gestrichen (Bad und Küche immer, ausgebrannte Häuser nie), die übrigen tapeziert. An freien Wänden hängen gemeinfreie Gemälde (ab 0.35.0; in geplünderten Häusern weniger, in ausgebrannten keine); reißt eine Kanone ein Loch, verschwinden die Bilder an dieser Stelle. Im Gewerbegebiet stehen vier Lagerhallen mit Kisten und Regalen offen. Die Möbel zeigen Holz, Stoff, Metall, Keramik und Kunststoff in je Haus abgestimmten Farben; je nach Zustand sind sie verstaubt, zerkratzt, verrostet oder verkohlt.

**Verstecken:** vor einem Wandschrank oder neben einem Bett E drücken (am Handy den E-Knopf), erneut zum Herauskommen. Versteckt sieht und trifft einen niemand; wer dabei gesehen wird, wird aber herausgeholt, und suchende Zombies sehen manchmal nach.

**Geheimnisse:** Notizzettel (zusammen eine Geschichte, nachzulesen über den Zähler oben links bzw. unter der Uhr), Andenken zum Sammeln, abgeschlossene Zimmer (der Schlüssel liegt im selben Haus), Vorräte hinter Regalen und unter losen Dielen. Gefundenes gilt für alle. Mengen und der Anteil, den Bots finden dürfen: Verwaltung, Gruppe „Geheimnisse“.

## Realistische Zombies (ab 0.37.0)

- Die zwölf Menschen der Stadt erscheinen als Zombies: gleicher Körper wie die Lebenden, Zombiegesicht, fahle Haut, verdreckte und blutige Kleidung. Das ist der Standard; die Comic-Zombies und die älteren realistischen Modelle bleiben in der Verwaltung zuschaltbar.
- **Verwaltung → Level → Zombie-Arten:** Der Schalter „Darstellung: Realistische Zombies / Comic-Zombies“ wählt für das Level eine ganze Familie; darunter lassen sich einzelne Arten an- und abhaken und die Werfer einstellen. Ist keine Art angehakt, gelten die realistischen.
- Gebissene Menschen werden zum Zombie ihrer eigenen Figur (gleiche Kleidung und Größe).
- Je Figur zwei Gesichter und zwei Stufen der Kleidungsschäden, dazu die Oberteilfarben der Menschen; unter den gleichzeitig gezeichneten Zombies einer Figur sieht nie einer wie der andere aus.
- Optional (nicht im Repository, wegen der Mixamo-Bedingungen): `/share/zombi3d/zombieanim/zr_<figur>.glb` – Kriechen, Schrei, Sprung, Umfallen, Aufstehen, Schleichen. Ohne diese Dateien laufen die Zombie-Bewegungen der Menschen (Schlurfen, Angriff, Treffer, Tod). Die zwölf Dateien liegen bei einem Build mit Mixamo-Quellen unter `assets/zombieanim/` (`node tools/echt/zombie_anim.mjs zr_mann_polo,…`, Liste in `gemeinsam/regeln.mjs` `ZOMBIE_TYPEN_ZIVIL`) und müssen auf den Home-Assistant-Rechner nach `/share/zombi3d/zombieanim/` kopiert werden.
- Speicher: Die Zombie-Texturen (je 1024², zusammen 4 MB als WebP) werden erst beim ersten Auftreten geladen; auf kleinen Geräten verkleinert das Spiel sie auf 512².

## Zombie-Bewegungen (ab 0.26.0)

- Tote Kriecher (Kriecher-Arten und Läufer nach Beinschüssen) liegen immer flach, mit Oberkörper und Kopf am Boden – auch für später Beigetretene. Dafür braucht es keine Dateien.
- Optional eigene Bewegungen für Kriechen, Tod der Kriecher, Schrei, Sprungangriff, Umfallen, Aufstehen (auch Lauerer) und geducktes Schleichen: je Zombie-Art eine Datei in `/share/zombi3d/zombieanim/<art>.glb`. Sie werden aus Mixamo-Bewegungen gebaut (`tools/echt/zombie_anim.mjs`) und dürfen wegen der Mixamo-Bedingungen nicht ins Repository. Die Dauer richtet sich nach den Zeiten des Servers (Verwaltung → „Gegner-Verhalten“ → Stärke). Fehlt eine Datei, bleibt es bei der bisherigen Darstellung.

## Bäume und Büsche (ab 0.33.0)

Baumstämme und große Büsche sind Hindernisse für Spieler, Bots, Zombies und Menschen. Durch Büsche kann man schießen und sehen, Fahrzeuge fahren darüber. An Stämmen bleiben Fahrzeuge und Kugeln hängen; Panzer walzen Bäume um. Blumen, Farne, Gras und Steine sind reine Zierde.

## Barrikaden am Safehouse

- Das Safehouse (Kirche) hat **neun Zugänge**: die Haustür, an der Eingangsseite zwei Fenster, an den beiden Seiten je eine Seitentür und zwei Fenster; die Rückwand ist zu. Zu Spielbeginn sind Seitentüren und Fenster geschlossen.
- Tagsüber Bretter finden (in der Safehouse-Kiste liegen 24, sie füllt sich nach), **von innen** vor den Zugang stellen und **X** (Handy: Knopf „Brett anbringen“) – je Brett +35 %, 3 s, höchstens 100 %. Reparieren geht genauso. Man darf dabei beliebig dicht davor stehen (bis 1,9 m weit); wer in der offenen Öffnung steht, tritt dabei einen kleinen Schritt zurück. Ein Zombie draußen vor der geschlossenen oder schon vernagelten Öffnung stört nicht (ab 0.35.0); steht jemand in der offenen Öffnung oder steigt hindurch, geht es nicht.
- Durch die Lücken sieht und schießt man; hindurch kommt niemand. **Hinüberklettern** mit **E** (Handy: **E**), von beiden Seiten, auch unter Angriff. Ohne Barrikade und mit Brettern in der Tasche öffnet **E** die Tür oder das Fenster, **X** bringt ein Brett an.
- **Fenster:** von innen mit **E** öffnen und schließen. Durch offene oder zerbrochene Fenster schießt man und klettert hindurch (laufen geht dort nicht). Eine heile Scheibe hält Schüsse und Blicke ab.
- **Zombies** schlagen Seitentüren und Scheiben ein (eine Scheibe hält einem Zombie 12 s stand), steigen durch offene Fenster ein (je Fenster einer nach dem anderen, 2,2 s – ein Treffer wirft sie zurück) und schlagen die Bretter ab (2 %/s je Zombie, höchstens vier zugleich je Tür und zwei je Fenster; der Brecher viermal so schnell). Sind an einem Zugang schon fünf, suchen weitere einen anderen.
- Bots nehmen Bretter mit, reparieren zerbrochene und beschädigte Zugänge zuerst, dann die Haustür, nachts oder bei Zombies davor auch die übrigen (höchstens zwei Bots gleichzeitig). Chat „verbarrikadieren“ oder „reparieren“: ein Zugang nach dem anderen, solange Bretter da sind. Hinein und hinaus nehmen Bots die Haustür.
- Verwaltung → Allgemein → „Barrikaden am Safehouse“: an/aus, Haltbarkeit je Brett, Bauzeit, Schaden, Brecher-Faktor, Bots bauen mit, Bretter in der Kiste, Haltbarkeit der Scheibe, Zombies je Fenster, Dauer des Einsteigens, Andrang je Zugang. („An/aus“ betrifft die Bretter; Seitentüren und Fenster bleiben.)

## Evakuierung (Levelziel)

- Erst **3 Aufgaben** erledigen (Fortschritt in der Überschrift der Aufgabenliste), dann **Funkruf** (Knopf oben): im Safehouse bzw. an der Waffenkiste oder überall mit Funkgerät; der Funkspruch dauert 4 s.
- Treffpunkt auf einer Straße: grüne Lichtsäule, auf der Eckkarte und mit Entfernung oben. Während der Wartezeit (3 min) kommen **Angriffswellen**; der Bus fährt sichtbar heran.
- Steht der Bus: **E** bzw. Knopf „Einsteigen“. Er fährt ab, sobald alle Mitspieler an Bord sind (Bots laufen mit; spätestens nach 20 s sind sie dabei), sonst nach 3 min mit denen, die drin sind. Im Bus ist man sicher und kann wieder aussteigen.
- **Sieg:** Abschlussbild, nach 30 s ein neues Spiel (Aufgaben, Zombies, Behälter, Ausrüstung, Barrikade und Uhr beginnen von vorn; gefällte Bäume, Wandlöcher und umgestellte Fahrzeuge bleiben).
- **Gescheitert** (alle am Boden oder niemand eingestiegen): Der Bus fährt weg, nach 90 s kann neu gerufen werden (wahlweise stattdessen neues Spiel).
- Verwaltung → Allgemein → „Evakuierung“: an/aus, Zahl der Aufgaben, Wartezeiten, Wellen und alles Weitere.

## Benutzerkonten

- **Registrieren:** Startseite → „Anmelden“ → „Neues Konto anlegen“ mit Spielername, Mailadresse, eigenem Passwort (mindestens 8 Zeichen) und Zugangscode (falls gesetzt). Danach genügen Mailadresse und Passwort.
- **Gespeichert** werden nur bei Konten: Abzeichen, Lektionen, Erfahrung, Bestenliste und Inventar. Gäste können mitspielen, ihr Stand geht beim Neustart des Servers verloren.
- **Dateien** in `/data`: `konten.json` (Passwörter nur als scrypt-Hash, Sitzungen nur als SHA-256) und `spielstaende.json` (Inventar; „Neues Spiel“ leert es).
- **Passwort vergessen:** Verwaltung → Zugang → „Benutzerkonten“ → „Neues Passwort“. Es werden keine Mails verschickt, Mailadressen sind ungeprüft.

## Punkte und Bestenliste

- Punkte gibt es für erledigte Zombies (10), Aufgaben (100, alle), Wiederbeleben (50), Bretter (15), Zettel (40), Andenken (20), Schlüssel und Verstecke (10), Rettung mit dem Bus (300) und je Minute auf den Beinen (5).
- Oben steht der eigene Stand (**⭐**); antippen oder **P** zeigt die Übersicht aller (Bots abgeblendet) und die Bestenliste. Nach der Evakuierung zeigt das Abschlussbild die Übersicht.
- **Bestenliste:** je Name das beste Ergebnis eines Spiels, dauerhaft nur mit Benutzerkonto, gespeichert in `/data/bestenliste.json` (nur Name und Punkte, ohne Bots und ohne unverwundbaren Testzugang). Sie öffnet sich als Fenster von der Startseite und aus dem Menü (bei Zugangscode erst mit eingegebenem Code); sie steht auch in der Verwaltung → „Spiel“, dort auch „zurücksetzen“.
- Verwaltung → Allgemein → „Punkte und Bestenliste“: an/aus und alle Punktwerte.

## Aufleveln

- Punkte werden zu **Erfahrung**; je Stufe (wie im 2D-Spiel: 100, 283, 520 …) gibt es **einen Fähigkeitspunkt**. Er kommt auf die Grundstärke des gespielten Helden (Zielen, Tempo, Zähigkeit, Ausdauer, Leise, Sanitäter, Tragen), je Fähigkeit höchstens Stufe 5, insgesamt höchstens 10 Punkte.
- **⭐ · Stufe** oben antippen (oder **P**) → Reiter „Fähigkeiten“: **+** verteilt, „Neu verteilen“ gibt alle Punkte zurück (z. B. nach einem Heldenwechsel). Der Knopf oben blinkt, wenn ein Punkt frei ist.
- Je Spielername dauerhaft in `/data/erfahrung.json`. Bots leveln nicht.
- Verwaltung → Allgemein → „Aufleveln“: an/aus, Erfahrung je Punkt, Erfahrung für die erste Stufe, Höchstzahl der Punkte; Reiter „Spiel“: alle Stufen zurücksetzen.

