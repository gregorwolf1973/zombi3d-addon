// Spieler-Einstellungen (Kamera, Grafik, Name) in localStorage – jeder Zugriff in try/catch, das Spiel läuft auch ohne Speicher.
const SCHLUESSEL = 'zombi3d.einstellungen';
export const VORGABE = { kantenTouch: false, funk: 'wichtig', kamera: 'ego', qualitaet: 'auto', bildrate: 0, name: '', figur: 'susi', lautstaerke: 0.8, tonModus: 'lautsprecher', lautMusik: 0.2, lautRegen: 0.1, lautRede: 0.5, radioAn: false, lautRadio: 1, ansagenAn: false, lautAnsagen: 1, abstand: 7, maus: 1, mausYInvert: false, mikro: 'offen', stimmen: 1, touch: 'auto', touchGroesse: 1, touchDeckkraft: 0.55, touchFeuerLinks: true, touchAutoFeuer: false, touchZielhilfe: 'schwach', fundAuto: false, tipps: true, autoNehmen: true, autoZugang: true, vollbild: true, kartenbild: 'luft', kartenDeck: 0.6, kartenZoom: 2, boden: 'gezeichnet' };   // maus = Empfindlichkeit (Faktor 0,3–3, gilt auch für das Wischen); mikro: offen | taste | aus; stimmen = Lautstärke der Mitspieler (0–2); touch: auto | an | aus; fundAuto = Funde beim Durchsuchen sofort nehmen; autoNehmen = Munition/Verbände im Vorbeigehen aufnehmen; autoZugang = Türen im Hinlaufen öffnen, durch Fenster steigen (18.12.); kartenbild = Eckkarte luft | karte; kartenDeck = ihre Deckkraft 0,35 | 0,6 | 1; kartenZoom = ihre Zoomstufe 0 (nah) … 4 (weit); boden = Boden der Welt gezeichnet | luft; touchFeuerLinks = zweiter Feuerknopf links; touchAutoFeuer = Touch: feuert von selbst auf Zombies im Fadenkreuz; touchZielhilfe = aus | schwach | stark; radioAn/lautRadio = Autoradio, ansagenAn/lautAnsagen = Eilmeldungen (je Schalter und Lautstärke 0–1)

// Grafikstufen: Schatten, Pixelverhältnis (Obergrenze), Sichtweite (Nebel/Kamera) in m, Auflösung der Schattenkarte
export const QUALITAET = {
  niedrig: { schatten: false, pixel: 1, sicht: 260, schattenKarte: 1024, wolken: false, nach: 0 },
  mittel: { schatten: true, pixel: 1.5, sicht: 480, schattenKarte: 1024, nach: 1 },
  hoch: { schatten: true, pixel: 2, sicht: 720, schattenKarte: 2048, nach: 2 },
  ultra: { schatten: true, pixel: 2, sicht: 900, schattenKarte: 2048, nach: 2, gras: 0 },   // gras 0: statt der einzelnen Grasmodelle wachsen Halme (client/wiese.mjs) – 15.12. client/ultra.mjs: gestaffelte Schatten, gerechneter Himmel, Filmkurve (wirkt nach dem Neuladen der Seite)
  eigene: { schatten: true, pixel: 2, sicht: 900, schattenKarte: 2048, nach: 2, gras: 0 },   // 21.12. „Eigene Einstellung“: wie Ultra, teure Teile einzeln wählbar (client/ultra.mjs TEIL, client/eigengrafik.mjs)
};

export function laden() {
  try {
    const alt = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '{}'), e = { ...VORGABE, ...alt };
    // bis 0.26 galt ein Regler für Radio und Eilmeldungen: sein Wert gilt für beide; stand er auf 0, sind beide ausgeschaltet (Regler wieder auf voll, damit „an“ auch hörbar ist)
    if (alt?.lautAnsagen === undefined && alt?.lautRadio !== undefined) {
      if (Number(alt.lautRadio) === 0) Object.assign(e, { radioAn: false, ansagenAn: false, lautRadio: 1, lautAnsagen: 1 }); else Object.assign(e, { lautAnsagen: alt.lautRadio, radioAn: alt.radioAn ?? true, ansagenAn: alt.ansagenAn ?? true });   // 0.99.137 wer früher hörte, hört weiter (neue Vorgabe ist „aus“)
    }
    if (!e.bodenStand) { e.bodenStand = 1; e.boden = VORGABE.boden; }   // 0.30.0: einmalig auf „Gezeichnet“, danach gilt die eigene Wahl
    if (!e.autoGrafik) { e.autoGrafik = 1; if (e.qualitaet === 'mittel') e.qualitaet = 'auto'; }   // E8: einmalig von der alten Vorgabe „mittel“ auf „Automatisch“ (qualitaet: auto | niedrig | mittel | hoch)
    return e;
  } catch { return { ...VORGABE }; }
}
export function speichern(e) {
  try { localStorage.setItem(SCHLUESSEL, JSON.stringify(e)); } catch { /* privater Modus o. Ä. */ }
}
