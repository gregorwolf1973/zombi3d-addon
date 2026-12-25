// Waffenwerte (Server UND Client). Aus dem 2D-Vorbild umgerechnet (zombies/client/welt.mjs WAFFEN/WERTE, 8 px = 1 m); seit 0.30.0 größere Reichweiten:
// bis `abfallAb` (die Reichweite des Vorbilds) voller Schaden, dahinter linear bis SCHADEN_WEIT an der Grenze `reichweite`; `streuZiel` = Streufaktor beim Zielen (sonst STREU_ZIELEN).
// Pistole 15 Schuss, 34 Schaden, Pause 0,45 s, Reichweite 230 px = 28,75 m; „gewehr“ = Jagdgewehr 30 Schuss, 100 Schaden, Pause 1,2 s, 1,8 × Reichweite;
// Schrotflinte 6 Schuss, Pause 0,95 s, Reichweite 20 m (160 px); Nachladen überall 4 s; Schusslärm 380 px = 47,5 m × `laut`.
// 0.x: Werte sind in der Verwaltung einstellbar (gemeinsam/waffenwerte.mjs überschreibt dieses Objekt an Ort und Stelle: Server beim Start/Ändern, Client per Nachricht waffenEinst);
// laerm = Lärmradius des Schusses in m, ton = Ton-Id des Schusses, tonLaut/daempferTon = Lautstärkefaktor, daempfer = Lärmfaktor mit Schalldämpfer (nur Pistole).
// Schrot: Vorbild 70 Haupttreffer + 45 Nebenziele im Kegel 0,45 rad; hier 9 Kugeln × 14 (bis 126 aus nächster Nähe) in einem Streukegel.
export const WAFFEN_ID = ['faust', 'pistole', 'gewehr', 'schrot', 'messer', 'schlaeger', 'armbrust', 'ak', 'pkm', 'mg3', 'scharf', 'rpg7', 'panzerfaust', 'gl40', 'mg5', 'g28', 'akgp', 'gp30'];   // Netz: Index (uint8), neue nur ans Ende (21.12. gl40, mg5; 25.12. g28, akgp, gp30), 0 = Faust (4/5: Nahkampfwaffe auf Platz 3 in der Hand, M3)
export const MUNITIONSARTEN = ['pistole', 'gewehr', 'schrot', 'armbrust', 'rakete', 'gl40', 'vog25'];       // je Waffe eine Munitionsart (Vorrat getrennt)
export const MUNITION_MAX = 300;                                      // Vorbild: so viel Munition trägt man höchstens
export const LAERM_SCHUSS = 380 / 8;                                  // m (Vorbild hoerweiteSchuss)
export const DAEMPFER_FAKTOR = 0.5;                                   // Schalldämpfer auf der Pistole: halber Lärmradius (M3)

export const WAFFEN = {
  pistole: { name: 'Pistole', munition: 'pistole', magazin: 15, nachlade: 4, pause: 0.45, schaden: 34, kugeln: 1, streuung: 0.012, streuZiel: 0.35, reichweite: 60, abfallAb: 230 / 8, laerm: LAERM_SCHUSS * 1, ton: 'schussPistole', tonLaut: 1, daempfer: DAEMPFER_FAKTOR, daempferTon: 1 },
  gewehr: { name: 'G95', munition: 'gewehr', magazin: 30, nachlade: 4, pause: 0.1, schaden: 100, kugeln: 1, streuung: 0.006, streuZiel: 0.25, reichweite: 150, abfallAb: 230 / 8 * 1.8, laerm: LAERM_SCHUSS * 1.4, ton: 'schussG95', tonLaut: 1 },
  schrot: { name: 'Schrotflinte', munition: 'schrot', magazin: 6, nachlade: 4, pause: 0.95, schaden: 14, kugeln: 9, streuung: 0.075, reichweite: 30, abfallAb: 160 / 8, laerm: LAERM_SCHUSS * 1.3, ton: 'schussSchrot', tonLaut: 1 },
  // 0.54.0 Armbrust (Gregor): fast lautlos, ein Bolzen je Schuss, Kopftreffer tötet; verschossene Bolzen lassen sich wieder aufheben (server/schiessen.mjs)
  armbrust: { name: 'Armbrust', munition: 'armbrust', magazin: 1, nachlade: 2, pause: 0.5, schaden: 80, kugeln: 1, streuung: 0.005, streuZiel: 0.3, reichweite: 45, abfallAb: 30, laerm: 4, ton: 'schussArmbrust', tonLaut: 1 },
  // 0.73.0 Gefecht: Sturm- und Maschinengewehre, Scharfschützengewehr, Panzerabwehr. `rakete`: fliegendes Geschoss mit Sprengwirkung (server/kriegswaffen.mjs);
  // `panzer` = Panzerschaden (Leopard und T-72 halten 100 aus, von vorn kommt nur wenig durch, hinten mehr)
  ak: { name: 'AK-74', munition: 'gewehr', magazin: 30, nachlade: 3, pause: 0.13, schaden: 34, kugeln: 1, streuung: 0.016, streuZiel: 0.4, reichweite: 120, abfallAb: 50, laerm: LAERM_SCHUSS * 1.4, ton: 'schussAk', tonLaut: 0.85 },
  pkm: { name: 'PKM', munition: 'gewehr', magazin: 100, nachlade: 6, pause: 0.1, schaden: 34, kugeln: 1, streuung: 0.022, streuZiel: 0.33, reichweite: 150, abfallAb: 60, laerm: LAERM_SCHUSS * 1.5, ton: 'schussPkm', tonHoehe: 0.92, tonLaut: 0.9 },
  mg3: { name: 'MG3', munition: 'gewehr', magazin: 120, nachlade: 6, pause: 0.075, schaden: 34, kugeln: 1, streuung: 0.022, streuZiel: 0.3, reichweite: 160, abfallAb: 60, laerm: LAERM_SCHUSS * 1.6, ton: 'schussMg3', tonHoehe: 1.1, tonLaut: 0.9 },
  // 21.12. Gregor: „Wir brauchen das MG5“ (HK121): Gurt 100 aus dem Kasten, rund 700 Schuss/min (langsamer als das MG3), dafür ruhiger und genauer
  mg5: { name: 'MG5', munition: 'gewehr', magazin: 100, nachlade: 5, pause: 0.086, schaden: 36, kugeln: 1, streuung: 0.017, streuZiel: 0.26, reichweite: 180, abfallAb: 75, laerm: LAERM_SCHUSS * 1.5, ton: 'schussMg5', tonHoehe: 1.04, tonLaut: 0.9 },
  scharf: { name: 'Scharfschützengewehr G22', munition: 'gewehr', magazin: 5, nachlade: 3.5, pause: 1.4, schaden: 220, kugeln: 1, streuung: 0.004, streuZiel: 0.06, reichweite: 400, abfallAb: 300, laerm: LAERM_SCHUSS * 1.6, ton: 'schussG22', tonLaut: 1.1 },
  // 25.12. Gregor: „G28 für die BW“ – Selbstlader 7,62 × 51 für den Zielfernrohrschützen im Trupp (bundeswehr.de: Magazin 10 oder 20, Zielfernrohr 3–20×50, bis 600 m, höchstens 800 m).
  // Ein Körpertreffer reicht bis rund 300 m (100 Lebenspunkte); schneller als das G22, dafür kürzer und etwas ungenauer
  // 25.12. Gregor: „nur einen Schuss geben, dann Knopf loslassen und beim erneuten Drücken bricht der nächste Schuss. Magazin 10 Schuss“ → einzel (client/waffenklient.mjs)
  g28: { name: 'G28', munition: 'gewehr', magazin: 10, einzel: true, nachlade: 2.8, pause: 0.24, schaden: 150, kugeln: 1, streuung: 0.007, streuZiel: 0.06, reichweite: 350, abfallAb: 200, laerm: LAERM_SCHUSS * 1.5, ton: 'schussG28', tonLaut: 1 },
  // 18.12. Gregor: „mit der RPG fliegen die Geschosse durch den Panzer, das Visier stimmt nicht“ – mit 120 m/s fiel die Rakete so stark (14 m auf 200 m), dass sie nur auf genau 200/300 m
  // traf und dazwischen über den Panzer flog; 250 m/s ≈ Mittel der echten PG-7 (115 m/s, Treibsatz bis 295 m/s, direkter Schuss 330 m): trifft mit Mitte bzw. nächster Marke 40–400 m
  rpg7: { name: 'RPG-7', munition: 'rakete', magazin: 1, nachlade: 3.5, pause: 1, schaden: 300, kugeln: 1, streuung: 0.02, streuZiel: 0.35, reichweite: 400, laerm: LAERM_SCHUSS * 2, ton: 'kanone', tonLaut: 0.5, rakete: { tempo: 250, radius: 5, soldat: 300, spieler: 90, panzer: 55, sorte: 'rpg', scharf: 5 } },
  // 18.12. Gregor „PzF auch korrigieren“: 150 → 220 m/s (echte PzF 3: 152 m/s, Treibsatz bis 220 m/s) – vorher trafen die Marken 100–400 zwischen 250 und 375 m kaum
  panzerfaust: { name: 'Panzerfaust 3', munition: 'rakete', magazin: 1, nachlade: 3, pause: 1, schaden: 400, kugeln: 1, streuung: 0.008, streuZiel: 0.3, reichweite: 400, laerm: LAERM_SCHUSS * 2, ton: 'kanone', tonLaut: 0.55, rakete: { tempo: 220, radius: 5, soldat: 400, spieler: 90, panzer: 100, sorte: 'pzf', scharf: 20 } },
  // 21.12. Gregor: Granatwerfer Steyr GL40 (Bundeswehr, nur Spieler). Einzellader, 40-mm-Granate mit 75 m/s in der Bogenbahn (wie die Raketen: Mausblick = Erhöhung,
  // 22° ≈ 400 m, Höchstweite 45° ≈ 570 m; reichweite = Flugweg-Grenze, damit auch steile Schüsse noch aufschlagen), Aufschlagzünder, scharf erst nach 14 m Flugweg (davor Blindgänger), Splitter 5 m (tödlich nah, nach außen schwächer)
  gl40: { name: 'Granatpistole 40 mm', munition: 'gl40', magazin: 1, nachlade: 3, pause: 0.8, schaden: 120, kugeln: 1, streuung: 0.006, streuZiel: 0.2, reichweite: 1000, laerm: LAERM_SCHUSS * 1.3, ton: 'kanone', tonLaut: 0.3, nurSpieler: true, rakete: { tempo: 75, radius: 5, soldat: 130, spieler: 80, panzer: 2, sorte: 'gl', scharf: 14 } },
  // 25.12. Gregor: „Die N-Soldaten sollen auch eine Granatpistole haben, die GP-30“ – AK-74 mit Granatwerfer unter dem Lauf. Zwei Einträge für EINEN Platz: `akgp` ist das Gewehr (Werte der AK-74),
  // `gp30` der Werfer daran (UNTERLAUF, umgeschaltet mit einer Taste, server/waffen.mjs werferSchalten). GP-30: 40 mm, Vorderlader, 76,5 m/s, Visier 100–400 m, wirksam rund 150 m;
  // Granate VOG-25 mit eigener Hülse – passt nicht in die Granatpistole der Bundeswehr (und umgekehrt)
  akgp: { name: 'AK-74 mit GP-30', munition: 'gewehr', magazin: 30, nachlade: 3, pause: 0.13, schaden: 34, kugeln: 1, streuung: 0.016, streuZiel: 0.4, reichweite: 120, abfallAb: 50, laerm: LAERM_SCHUSS * 1.4, ton: 'schussAk', tonLaut: 0.85 },
  gp30: { name: 'Granatwerfer GP-30', munition: 'vog25', magazin: 1, nachlade: 2.5, pause: 0.6, schaden: 120, kugeln: 1, streuung: 0.009, streuZiel: 0.25, reichweite: 1000, laerm: LAERM_SCHUSS * 1.3, ton: 'kanone', tonLaut: 0.3, nurSpieler: true, rakete: { name: 'GP-30', tempo: 76.5, radius: 5, soldat: 130, spieler: 80, panzer: 2, sorte: 'gl', scharf: 12 } },
};

export const UNTERLAUF = { akgp: 'gp30' };   // Waffe auf dem Platz → Granatwerfer unter dem Lauf
export const SCHADEN_WEIT = 0.5;      // Anteil des Schadens an der Grenze der Reichweite
// Schadensanteil in der Entfernung d (m)
export const schadenAnteil = (waffe, d) => {
  const ab = waffe.abfallAb ?? waffe.reichweite, weit = waffe.reichweite - ab;
  return weit > 0 && d > ab ? 1 - (1 - SCHADEN_WEIT) * Math.min(1, (d - ab) / weit) : 1;
};

export const ZONEN = ['rumpf', 'kopf', 'bein', 'arm'];                // Netz: Index in dieser Liste
export const ZONEN_FAKTOR = { rumpf: 1, kopf: 2, bein: 0.7, arm: 0.2 };   // Kopf = doppelter Schaden; 25.12. Gregor: „Arme 20 %“
export const STREU_BEWEGUNG = { stehen: 1, gehen: 1.8, rennen: 3.5 }; // Streuung steigt mit dem Tempo …
export const STREU_ZIELEN = 0.45;                                     // … und sinkt beim Zielen
export const SCHUSS_URSPRUNG_MAX = 4.5;   // m: so weit darf der gemeldete Kamerastrahl-Ursprung vom Spieler entfernt sein
// 0.86.1 was eine Kugel an zivilen Fahrzeugen durchschlägt (gemeinsam/schuss.mjs DURCH): Gewehre Glas und dünnes Blech, Pistole und Schrot nur Glas
export const DURCHSCHLAG = { pistole: 'glas', schrot: 'glas', gewehr: 'blech', ak: 'blech', pkm: 'blech', mg3: 'blech', mg5: 'blech', scharf: 'blech', g28: 'blech', akgp: 'blech' };
export const SCHUSS_AUGEN = 1.5;          // m über dem Boden: „Augenpunkt“ des Schützen für Reichweite und Wände
export const VERZUG_MAX = 1.0;            // s: so weit zurück rechnet der Server die Zombie-Positionen höchstens (Verzugsausgleich); 0.99.13 1 s statt 0,5 s, weil der Vorrat der Darstellung bis 0,9 s wächst (gemeinsam/regeln.mjs VERZUG_GRENZE)
export const HAUS_HOEHE = 12;             // m: Grundrisse haben keine Höhe im Index; darüber fliegt der Schuss hinweg
export const FOV_NORMAL = 60;             // ° Sichtfeld (senkrecht) ohne Zielen
// 18.12. RPG-7 2,7-fach wie die echte PGO-7 (vorher 2,2): mit der flacheren Bahn liegen die Marken enger
export const ZIEL_VERGROESSERUNG = { pistole: 2, gewehr: 1.2, schrot: 1.7, armbrust: 2, ak: 2.5, pkm: 2, mg3: 2, mg5: 4, scharf: 6, g28: 8, rpg7: 2.7, panzerfaust: 3, akgp: 2.5 };   // Zielen (rechte Maustaste): Vergrößerung je Waffe (Mitte des Bildes); 3b Scharfschützengewehr 8 statt 6 (Haltemarken der Strichplatte sonst kaum ablesbar)
export const ZIEL_FOV_FAHRZEUG = 40;      // ° Zielen im Fahrzeug: die Handwaffe ruht, dort zählt sie nicht
export const FAHR_ZOOM = [1.5, 2, 3], FAHR_ZOOM_VORGABE = 1;   // 0.99.152 Gregor 11.12.: Zielen im Panzer (Fahrzeuge mit Turm) in drei Stufen ×1,5 / ×2 / ×3; Vorgabe ×2
const halb = fov => Math.tan(fov * Math.PI / 360);
// ° Sichtfeld, bei dem alles `m`-fach so groß erscheint wie ohne Zielen (über den Tangens, nicht einfach FOV / m)
export const fovVergroessert = m => Math.atan(halb(FOV_NORMAL) / m) * 360 / Math.PI;
export const fahrZoomStufe = n => { const i = n === null || n === undefined || n === '' ? NaN : Math.round(Number(n)); return Number.isFinite(i) ? Math.min(FAHR_ZOOM.length - 1, Math.max(0, i)) : FAHR_ZOOM_VORGABE; };
export const fahrZoomFov = stufe => fovVergroessert(FAHR_ZOOM[fahrZoomStufe(stufe)]);
// 12.12. Gregor: G22 mit Zielfernrohr wie das echte (Schmidt & Bender 3–12×50): drei Stufen ×3 / ×6 / ×12, beim Zielen mit Mausrad oder + / − umschalten
// (client/waffenklient.mjs zfSchalten); Vorgabe ×6 = ZIEL_VERGROESSERUNG.scharf. Die Strichplatte (client/visier.mjs) rechnet aus cam.fov, wächst also mit (erste Bildebene).
// 20.12. G95: Holo-Visier ×1,2 (ZIEL_VERGROESSERUNG; Gregor: großes Blickfeld ums Visier); der Vergrößerer aus 0.99.329 ist wieder weg (Gregor)
// 22.12. Gregor: MG5 mit Zieloptik ZO 4x30i, fest ×4 (ZIEL_VERGROESSERUNG); der Rotpunkt mit ×1,2 ist seit 25.12. weg (Gregor)
export const ZF_GEWEHRE = ['scharf', 'g28'];   // mit Zielfernrohr: beginnen jedes Anlegen bei der kleinsten Stufe, Strichplatte in client/visier.mjs (G28: Schmidt & Bender 3–20×50)
export const ZF_ZOOM = { scharf: [3, 6, 12], g28: [3, 8, 20], gl40: Array(7).fill(1.4), gp30: Array(6).fill(1.4) }, ZF_ZOOM_VORGABE = 1, ZF_VORGABE = {};
// 25.12. Gregor: Granatpistole mit rein mechanischem Visier wie die echte – Klappkimme 50 / 100 m, Leitervisier 150–350 m. Die Stufe (Mausrad beim Zielen) stellt die Kimme;
// das Korn aufs Ziel, der Lauf steht dann um den Wurfwinkel höher (client/waffenklient.mjs schussStrahl, client/gl40modell.mjs). Aus der Hüfte ohne Erhöhung.
export const VISIER_WEITE = { gl40: [50, 100, 150, 200, 250, 300, 350], gp30: [50, 100, 150, 200, 250, 300] };
export const visierWinkel = (art, stufe) => { const L = VISIER_WEITE[art], v = WAFFEN[art]?.rakete?.tempo; return L && v ? Math.asin(Math.min(1, 9.81 * L[zfStufe(art, stufe)] / (v * v))) / 2 : 0; };   // rad über der Visierlinie, Ziel auf gleicher Höhe
export const zfStufe = (art, n) => { const L = ZF_ZOOM[art]; if (!L) return 0; const i = n === null || n === undefined || n === '' ? NaN : Math.round(Number(n)); return Number.isFinite(i) ? Math.min(L.length - 1, Math.max(0, i)) : ZF_VORGABE[art] ?? ZF_ZOOM_VORGABE; };
export const zielVergroesserung = (art, stufe) => ZF_ZOOM[art] ? ZF_ZOOM[art][zfStufe(art, stufe)] : ZIEL_VERGROESSERUNG[art] ?? 1;
export const zielFov = (art, stufe) => fovVergroessert(zielVergroesserung(art, stufe));
export const blickFaktor = fov => halb(fov) / halb(FOV_NORMAL);   // 1 / Vergrößerung: so viel langsamer dreht Maus und Wischen

export const streuungFuer = (waffe, anim, zielt) => waffe.streuung * (STREU_BEWEGUNG[anim] ?? 1) * (zielt ? waffe.streuZiel ?? STREU_ZIELEN : 1);
// Plan Ausbildung 3b (12.12.): Anschlag der Spieler (Bots behalten ihre eigene Treffsicherheit): liegend halbe Streuung; Maschinengewehre aus der Hand
// (stehend, gehend) 2,5-fach, liegend auf dem Zweibein 0,4-fach; robbend (kriechen) liegt das MG nicht auf dem Zweibein
export const MG_ARTEN = ['pkm', 'mg3', 'mg5'];
export const ANSCHLAG = { knien: 0.75, liegen: 0.5, kriechen: 1, mgHand: 2.5, mgKnien: 1.8, mgZweibein: 0.4, mgRobben: 1.5 };
// 24.12. geduckt und still = 'knien' (Streuung 75 %, MG aus der Hand 180 % statt 250 %); in Bewegung zählt der Gang
export const anschlagAnim = l => (l.geduckt && l.anim === 'stehen' ? 'knien' : l.anim);
export const zweibeinAuf = (art, anim) => MG_ARTEN.includes(art) && anim === 'liegen';
export const anschlagFaktor = (art, anim) => (MG_ARTEN.includes(art) ? (anim === 'liegen' ? ANSCHLAG.mgZweibein : anim === 'kriechen' ? ANSCHLAG.mgRobben : anim === 'knien' ? ANSCHLAG.mgKnien : ANSCHLAG.mgHand) : ANSCHLAG[anim] ?? 1);
// 19.12. Paket A3 (Vorlage Squad/Insurgency): Dauerfeuer streut immer mehr. n = Schüsse dieser Serie vor diesem (0 = erster oder nach einer Pause von mindestens
// serieLuecke s); je Schuss +je, höchstens +max. MG auf dem Zweibein liegt fest (je klein). Gezielte Einzelschüsse bleiben so genau wie bisher.
export const SERIE = { je: 0.12, max: 1.5, zweibein: 0.035, luecke: 0.35, pauseMal: 2 };
export const serieLuecke = art => Math.max(SERIE.luecke, (WAFFEN[art]?.pause ?? 0) * SERIE.pauseMal);
export const serieFaktor = (art, anim, n = 0) => 1 + Math.min(SERIE.max, Math.max(0, n) * (zweibeinAuf(art, anim) ? SERIE.zweibein : SERIE.je));
export const streuungSpieler = (art, anim, zielt, serie = 0) => streuungFuer(WAFFEN[art], anim, zielt) * anschlagFaktor(art, anim) * serieFaktor(art, anim, serie);

// Munition-Anzeige: neue Waffen im Spieler-Zustand
// 0.84.3 Platz 1: Pistole oder Panzerabwehr (Panzerfaust, RPG), Platz 2: Gewehre – so trägt man MG3 und Panzerfaust zugleich (Gregor)
export const waffenPlatz = id => (id === 'gp30' ? 1 : id === 'pistole' || WAFFEN[id]?.rakete ? 0 : 1);
export const neueWaffen = (startMagazine = 2) => ({
  plaetze: [{ art: 'pistole', mag: WAFFEN.pistole.magazin }, null], aktiv: 1,
  munition: { pistole: startMagazine * WAFFEN.pistole.magazin, gewehr: 0, schrot: 0, armbrust: 0, rakete: 0, gl40: 0, vog25: 0 },
  nahkampf: null, daempfer: false, weste: null,   // weste: { id, halt } (0.75, gemeinsam/westen.mjs)
  // M3: Nahkampfwaffe auf Platz 3 (messer | schlaeger | null = Faust), Schalldämpfer auf der Pistole
  feuerT: 0, nachladenT: 0, schussNr: 0, aenderung: true,
});
// 25.12. Einzelfeuer (WAFFEN.einzel, G28): ein Schuss je Druck. a = Zustand des Abzugs { n, los }, st = Steuerung { feuer, feuerN Zahl der Drücke, feuerAb ms }, sperre = kurze Schusspause läuft:
// ein Druck darin wartet, bis sie um ist (auch ein schon wieder losgelassener, 0,25 s lang); ein Druck beim Nachladen oder auf das leere Magazin ist damit verbraucht
export function einzelDruck(a, st, jetzt, sperre) {
  const neu = st.feuerN !== a.n, will = st.feuer ? neu || a.los !== false : neu && jetzt - (st.feuerAb ?? -1e9) < 250;
  if (!will || sperre) return false;
  a.n = st.feuerN; a.los = false; return true;
}
