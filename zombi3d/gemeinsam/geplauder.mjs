// 19.12.2026 Geplauder (Gregor: „Die Soldaten sollen immer wieder mal leise miteinander reden“ – nur zu hören, ohne Sprechblase, deutsch und englisch).
// Eigene Soldaten (Trupps, Streifen, Bots) in der Nähe eines Spielers führen kurze Wortwechsel: auf Patrouille geflüstert, im Gefecht gerufen, danach gedämpft.
// Der Server (server/geplauder.mjs) wählt Wechsel und Sprecher und schickt jede Zeile einzeln ('gp' [Wechsel, Zeile, x cm, z cm]) – mit dem Ort, an dem der
// Sprecher gerade steht. Der Client (client/geraeusche.mjs geplauder) spielt die Aufnahme räumlich ab.
// Aufnahmen: Chatterbox lokal (zombi3d-quellen/stimmen/geplauder, Vorbilder CML-TTS 1897/989/5753 bzw. LibriTTS-R 1089/908/4077, CC BY 4.0),
// eingebaut mit tools/geplauder_einbauen.py → client/toene/stimme_gp_<Wechsel>_<Zeile>.ogg (englisch mit Vorsilbe en_, wie die anderen Stimmen).
// Ein Wechsel mit drei Zeilen braucht drei Sprecher.

export const GP_ARTEN = Object.freeze(['leise', 'gefecht', 'danach']);

// [Kennung, Art, [[deutsch, englisch], …]]
export const WECHSEL = Object.freeze([
  ['p1', 'leise', [['Hoffentlich werfen die Panzer den Feind zurück.', 'I hope the tanks push the enemy back.'], ['Ja, das hoffe ich auch.', 'Yeah, I hope so too.'], ['Jetzt aber leise.', 'Now keep it down.']]],
  ['p2', 'leise', [['Hörst du das auch?', 'Did you hear that?'], ['Da ist nichts. Weiter geht es.', "There's nothing there. Keep moving."]]],
  ['p3', 'leise', [['Wie lange noch bis zur Ablösung?', 'How long until we get relieved?'], ['Zwei Stunden, wenn wir Glück haben.', "Two hours, if we're lucky."]]],
  ['p4', 'leise', [['Mir ist saukalt heute.', "I'm freezing out here."], ['Beweg die Zehen, das hilft.', 'Wiggle your toes, it helps.']]],
  ['p5', 'leise', [['Hast du noch Wasser?', 'Got any water left?'], ['Eine halbe Feldflasche. Teil sie dir gut ein.', 'Half a canteen. Make it last.']]],
  ['p6', 'leise', [['Halt mehr Abstand, Mann.', 'Keep your spacing, man.'], ['Verstanden, ich bleib hinten.', "Copy, I'll drop back."]]],
  ['p7', 'leise', [['Da vorne, war das eine Bewegung?', 'Up ahead, was that movement?'], ['Nur eine Katze. Ganz ruhig.', 'Just a cat. Easy.']]],
  ['p8', 'leise', [['Hast du was von daheim gehört?', 'Heard anything from home?'], ['Seit einer Woche nichts mehr.', 'Nothing in a week.']]],
  ['p9', 'leise', [['Wenn das vorbei ist, schlaf ich drei Tage durch.', "When this is over, I'm sleeping for three days."], ['Ich schlafe vier Tage.', "I'll take four."]]],
  ['p10', 'leise', [['Augen auf an der Kreuzung.', 'Eyes open at the crossroads.'], ['Ich übernehme die linke Seite.', "I've got the left side."]]],
  ['p11', 'leise', [['Riechst du das? Da brennt was.', "Smell that? Something's burning."], ['Das kommt von der Stadt rüber.', "It's drifting over from town."]]],
  ['p12', 'leise', [['Ich hab seit gestern nichts Warmes gegessen.', "I haven't had a hot meal since yesterday."], ['Heute Abend gibt es vielleicht was aus der Feldküche.', 'Maybe the field kitchen shows up tonight.']]],
  ['g1', 'gefecht', [['Deck mich, ich greife an!', "Cover me, I'm moving up!"], ['Alles klar! Bleib unten, ich schieße über dich weg!', "Got it! Stay low, I'm firing over you!"]]],
  ['g2', 'gefecht', [['Feind, zwei Uhr, an der Hausecke!', 'Enemy, two o clock, by the corner of the house!'], ['Gesehen, ich hab ihn!', "Seen him, I've got him!"]]],
  ['g3', 'gefecht', [['Ich muss nachladen!', 'I need to reload!'], ['Mach, ich decke dich!', "Go ahead, I've got you covered!"]]],
  ['g4', 'gefecht', [['Stellungswechsel, jetzt!', 'Changing position, now!'], ['Geh, ich halte sie nieder!', "Go, I'll keep their heads down!"]]],
  ['g5', 'gefecht', [['Sprung auf, marsch, marsch!', 'Up and move, go, go!'], ['Bin drüben! Komm nach!', "I'm across! Come on over!"]]],
  ['g6', 'gefecht', [['Wo ist der Schütze?', "Where's the shooter?"], ['Im Dachfenster, drittes von links!', 'Roof window, third from the left!']]],
  ['g7', 'gefecht', [['Ladehemmung, verdammt!', "Damn it, my weapon's jammed!"], ['Ich übernehme, geh in Deckung!', "I've got it, get into cover!"]]],
  ['g8', 'gefecht', [['Meine Munition wird knapp!', "I'm running low on ammo!"], ['Hier, fang das Magazin!', 'Here, catch this mag!']]],
  ['d1', 'danach', [['Ist bei euch alles in Ordnung?', 'Everyone okay over there?'], ['Hier, alles gut.', 'Here, all good.'], ['Bei mir auch, alles klar.', "Same here, I'm fine."]]],
  ['d2', 'danach', [['Das war verdammt knapp.', 'That was way too close.'], ['Viel zu knapp, Mann.', 'Much too close, man.']]],
  ['d3', 'danach', [['Gib die Lage durch, ich sichere.', "Send the report, I'll cover."], ['Alles klar, ich melde es.', "Got it, I'll call it in."]]],
  ['d4', 'danach', [['Hat jemand was abbekommen?', 'Anybody hit?'], ['Nur ein Kratzer, geht schon.', "Just a scratch, I'm fine."]]],
]);

// Zeiten in s, Wege in m
export const GP = Object.freeze({
  erst: 40,                                   // frühestens so lange nach dem Beitritt
  pause: { leise: [45, 91], gefecht: [10.5, 21], danach: [0, 0] },   // 24.12. Gregor: „Anzahl der Gespräche 30 % erhöhen“ (vorher 60–120 und 15–30; ein Wechsel dauert selbst rund 6 s)
    // zwischen zwei Wechseln, die ein Spieler hört
  hoeren: { leise: 40, gefecht: 90, danach: 60 },   // 24.12. Gregor: „weiter entfernt noch hören“ (vorher 16/50/28); so weit hört ein Spieler die Zeile (vom Sprecher aus)
  paar: { leise: 8, gefecht: 22, danach: 14 },      // so nah stehen die Sprecher beieinander
  kampf: 150,                                 // Feind (Soldat der Gegenseite) so nah am Spieler: Gefecht
  ruhe: 25,                                   // so lange kein Feind in der Nähe: Gefecht vorbei → einmal „danach“
  danachBis: 90,                              // findet sich so lange niemand für „danach“, entfällt es
  luecke: [0.3, 0.7],                         // Pause zwischen zwei Zeilen
  fern: { leise: 9, gefecht: 14, danach: 11 },      // bis zu diesem Abstand (m) klingt die Zeile voll, danach fällt sie langsam ab (Client)
  laut: { leise: 0.25, gefecht: 0.55, danach: 0.35 },   // Abspiel-Lautstärke (Client); Gregor 19.12.: „nicht zu laut“ – Hintergrund, leiser als Rufe und Funk
});

// Länge jeder Zeile in s (die längere von deutsch und englisch, ohne Stille), geschrieben von tools/geplauder_einbauen.py
// DAUER-ANFANG
export const GP_DAUER = Object.freeze({ d1: [1.71, 1.45, 1.87], d2: [1.72, 1.79], d4: [1.37, 2.09], g1: [2.34, 3.69], g3: [1.44, 1.89], g4: [1.6, 2.31], g6: [1.11, 2.36], g7: [2.14, 2.17], p1: [2.55, 2.24, 2.71], p3: [1.98, 1.79], p4: [1.42, 2.26], p6: [1.89, 2.17], p7: [2.13, 2.33], p9: [2.85, 1.51], p10: [1.91, 1.61], p12: [2.47, 3.13], d3: [1.95, 1.97], g2: [2.78, 1.81], g5: [2.09, 1.72], g8: [2.46, 2.19], p2: [1.03, 2.49], p5: [1.22, 3.01], p8: [2.02, 1.67], p11: [2.42, 1.76] });
// DAUER-ENDE
// 24.12. Ruf der ukrainischen Soldaten („Slawa Ukrajini!“ – „Herojam slawa!“): nach einem erfüllten Auftrag oder wenn das Gefecht vorbei ist, ab und zu; einer ruft, oft antwortet ein zweiter.
// Nachricht 'ua' [0 Ruf | 1 Antwort, Fassung, x cm, z cm]; Aufnahmen: Piper „ukrainian_tts“ (Sprecher mykyta, Datensatz CC0), zombi3d-quellen/stimme-ukrainisch
export const UA_RUF = Object.freeze({ weite: 70, pause: 75, nachAuftrag: 0.9, nachGefecht: 0.6, antwort: 0.75, antwortNach: 1.9, antwortNah: 25, laut: 0.8, fern: 14, fassungen: [3, 2] });
export const uaDatei = (art, nr) => `ukrainisch_${art ? 'heroyam' : 'slava'}_${nr}.ogg`;
export const zeilenDauer = (id, zeile) => GP_DAUER[id]?.[zeile] ?? 2.5;

export const gpDatei = (nr, zeile) => `stimme_gp_${WECHSEL[nr][0]}_${zeile}.ogg`;   // deutsch; englisch: client/uebersetzung.mjs spracheDatei setzt en_ davor
export const GP_DATEIEN = WECHSEL.flatMap(([, , z], nr) => z.map((_, i) => gpDatei(nr, i)));
