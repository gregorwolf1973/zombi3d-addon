// 0.70.0 Gefecht: feindliche Soldaten (erfundene Armee mit „N“, Modelle client/modelle/figuren/g_s1–g_s5, CREDITS.md). Auf dem Server laufen sie im Zombie-System
// (Treffer, Panzer, Bots, Netz gelten damit unverändert), haben aber ihr eigenes Verhalten (server/gegner_ki.mjs); gezeichnet werden sie wie Helden (client/gegnerklient.mjs).
export const GEGNER = Object.freeze({
  g_s1: { name: 'Feindlicher Schütze 1', waffe: 'ak' }, g_s2: { name: 'Feindlicher Schütze 2', waffe: 'ak' }, g_s3: { name: 'Feindlicher MG-Schütze', waffe: 'pkm' },
  g_s4: { name: 'Feindlicher Schütze 3', waffe: 'ak' }, g_s5: { name: 'Feindlicher Schütze 4', waffe: 'ak' },
  g_s6: { name: 'Feindlicher Panzerschütze', waffe: 'rpg7', figur: 'g_s5' }, g_s7: { name: 'Feindlicher Scharfschütze', waffe: 'scharf', figur: 'g_s4' },   // 0.73.0
  // 0.77.0 Seitenwahl: Soldaten der Bundeswehr als KI-Gegner für Spieler auf der Seite N (Figuren der Bundeswehrposten). Nur hinten anhängen: Netz-Index.
  b_s1: { name: 'Soldat der Bundeswehr', waffe: 'gewehr', figur: 'bw_m5', seite: 'bw' }, b_s2: { name: 'Soldat der Bundeswehr', waffe: 'gewehr', figur: 'bw_m6', seite: 'bw' },
  b_s3: { name: 'MG-Schütze der Bundeswehr', waffe: 'mg3', figur: 'bw_m5', seite: 'bw' }, b_s4: { name: 'Soldatin der Bundeswehr', waffe: 'gewehr', figur: 'bw_f1', seite: 'bw' },
  b_s5: { name: 'Panzerabwehr der Bundeswehr', waffe: 'panzerfaust', figur: 'bw_f2', seite: 'bw' }, b_s6: { name: 'Scharfschütze der Bundeswehr', waffe: 'scharf', figur: 'bw_m6', seite: 'bw' },
  // 24.12. Gregor: ukrainische Soldaten helfen der Bundeswehr in Kertsch – Figuren der Seite N in MM-14-Tarn mit gelbem Klebeband (client/bwgesichter.mjs uniformAnlegen). gesicht: erlaubte Gesichter (0 = eigenes)
  u_s1: { name: 'Ukrainischer Soldat', waffe: 'ak', figur: 'g_s1', seite: 'bw', land: 'ua', gesicht: [1, 2, 3] }, u_s2: { name: 'Ukrainischer Soldat', waffe: 'ak', figur: 'g_s3', seite: 'bw', land: 'ua', gesicht: [0] },
  u_s3: { name: 'Ukrainischer MG-Schütze', waffe: 'pkm', figur: 'g_s4', seite: 'bw', land: 'ua', gesicht: [0, 1, 2] },
  b_s7: { name: 'Zielfernrohrschütze der Bundeswehr', waffe: 'g28', figur: 'bw_m6', seite: 'bw' },   // 25.12. G28 im Trupp; das G22 (b_s6) bleibt den Scharfschützen in Häusern
});
export const istUkrainer = z => GEGNER[z?.soldat]?.land === 'ua';
// Anteil ukrainischer Trupps auf der Seite der Bundeswehr, je Level (ohne Eintrag: keine); Panzerabwehr und Scharfschütze stellt weiter die Bundeswehr
export const UKRAINER = Object.freeze({ kertsch: 0.45, wetrowsk: 0.35 }), UA_WAFFEN = Object.freeze({ schuetze: 'ak', mg: 'pkm', pzabw: 'panzerfaust', scharf: 'scharf', dm: 'g28' });
export const waffenDerSeite = (seite, level, rnd) => (seite === 'bw' && UKRAINER[level] && rnd() < UKRAINER[level] ? UA_WAFFEN : SEITEN_WAFFEN[seite]);
// Seite einer Soldatenart: 'n' (Angreifer) oder 'bw'; passende Arten je Seite und Waffe
export const soldatSeite = art => GEGNER[art]?.seite ?? 'n';
// 25.12. Gregor: „Die N-Soldaten sollen auch eine Granatpistole haben, die GP-30“ – jeder vierte Schütze der Seite N trägt sie unter dem Lauf. Aus der Netz-Nummer gerechnet:
// Server (Schießen, Beute) und Client (Modell) kommen zum selben Ergebnis, ohne ein Feld mehr im Netz. Er schießt damit auf 40–150 m, auch auf jemanden hinter einer Deckung.
export const GP30_KI = Object.freeze({
  jeder: 4, nah: 40, fern: 150, vorrat: 4,          // m, Granaten je Schütze
  erste: [8, 20], pause: [24, 45],                  // s je Trupp: nach dem ersten Kontakt, zwischen zwei Granaten
  eigene: 11,                                       // m: so nah am Ziel darf kein eigener Soldat stehen
  fehl: [1.5, 0.03], warnschuss: [7, 10],           // m: übliche Ablage (fest + je m Entfernung); die erste Granate eines Trupps schlägt so weit daneben ein
  rakete: Object.freeze({ soldat: 100, spieler: 50 }),
});
export const traegtGp = (art, nr) => soldatSeite(art) === 'n' && GEGNER[art]?.waffe === 'ak' && Number(nr) % GP30_KI.jeder === 0;
export const waffeVon = (art, nr) => (traegtGp(art, nr) ? 'akgp' : GEGNER[art]?.waffe);
// Soldatenart gleichverteilt aus der Liste (0.99.8: der feste 80-%-Anteil von g_s5 ist weg, alle Figuren gleich oft)
export const waehleArt = (liste, rnd) => liste[Math.floor(rnd() * liste.length)];
export const artenMit = (seite, waffe) => Object.keys(GEGNER).filter(a => soldatSeite(a) === seite && GEGNER[a].waffe === waffe);
// je Seite: Waffe des Schützen, des MG, der Panzerabwehr, des Scharfschützen (Haus, Dach) und des Zielfernrohrschützen im Trupp (dm)
export const SEITEN_WAFFEN = Object.freeze({ n: { schuetze: 'ak', mg: 'pkm', pzabw: 'rpg7', scharf: 'scharf', dm: 'scharf' }, bw: { schuetze: 'gewehr', mg: 'mg3', pzabw: 'panzerfaust', scharf: 'scharf', dm: 'g28' } });
export const GEGNER_ARTEN = Object.freeze(Object.keys(GEGNER));
// reich: ab hier wird geschossen; salve: Schüsse je Feuerstoß; takt/pause in s; nah/fern: Trefferchance eines Schusses aus nächster Nähe bzw. an der Grenze der Reichweite
// 9.12. (Gregor „Feindwaffen zu schwach“): Grundschaden AK/G36 7→20, MG 6→14, Scharfschütze 48→100, kürzere Pausen, im Nahkampf treffsicherer – in der Größenordnung der Spielerwaffen (AK-74 34, G95 100)
// 12.12. Gregor: Sturmgewehre/MG reichen 120 m (statt 100), Scharfschütze 200 m (statt 140) – geschossen wird trotzdem nur innerhalb der Sicht (sichtGrenze: Nebel, Nacht, Gerät)
export const GEGNER_WAFFEN = Object.freeze({
  ak: { reich: 120, abfall: 100, kurve: 55, salve: [3, 5], takt: 0.12, pause: [1.0, 2.0], schaden: 20, nah: 0.6, fern: 0.08 },
  pkm: { reich: 120, abfall: 100, kurve: 70, salve: [8, 14], takt: 0.09, pause: [1.6, 3], schaden: 14, nah: 0.45, fern: 0.07 },
  // 0.73.0: Panzerschütze (ein Geschoss, lange Pause) und Scharfschütze (trifft aus der Ferne, ein Treffer ≈ halbe Lebenskraft; `sicht` = Faktor der Sichtweite)
  rpg7: { reich: 90, salve: [1, 1], takt: 0.1, pause: [14, 22], schaden: 0, nah: 1, fern: 1, rakete: { name: 'RPG-7', reichweite: 150, streuung: 0.022, schaden: 150, rakete: { tempo: 80, radius: 3, soldat: 150, spieler: 45, panzer: 55, sorte: 'rpg', haus: { radius: 4.5, spieler: 65 } } } },
  // 0.77.0 Bundeswehr: G36 wie AK, MG3 wie PKM (schneller), Panzerfaust 3 (trifft besser, wirkt stärker)
  gewehr: { reich: 120, abfall: 100, kurve: 55, salve: [2, 4], takt: 0.11, pause: [1.0, 2.0], schaden: 20, nah: 0.6, fern: 0.09 },
  mg3: { reich: 120, abfall: 100, kurve: 70, salve: [10, 16], takt: 0.06, pause: [1.6, 3], schaden: 14, nah: 0.45, fern: 0.07 },
  panzerfaust: { reich: 110, salve: [1, 1], takt: 0.1, pause: [16, 24], schaden: 0, nah: 1, fern: 1, rakete: { name: 'Panzerfaust 3', reichweite: 200, streuung: 0.012, schaden: 300, rakete: { tempo: 110, radius: 3.5, soldat: 200, spieler: 50, panzer: 85, sorte: 'pzf', haus: { radius: 5, spieler: 70 } } } },
  g28: { reich: 180, kurve: 120, salve: [1, 2], takt: 0.5, pause: [2.8, 4.8], schaden: 60, nah: 0.8, fern: 0.32, sicht: 1.4 },   // 25.12. öfter als das G22, je Treffer schwächer
  scharf: { reich: 200, kurve: 140, salve: [1, 1], takt: 0.1, pause: [5, 8], schaden: 100, nah: 0.85, fern: 0.4, sicht: 1.6 },
});
// 10.12. Gregor (Recherche: Panzerabwehr wird gegen Fahrzeuge, Stellungen, Häuser und Gruppen eingesetzt, nicht gegen einzelne Soldaten; die Hohlladung streut im Freien
// kaum Splitter): Panzerschützen beider Seiten feuern die Rakete nur auf Fahrzeuge und auf Gruppen ab RAKETE_ZIEL.gruppe Gegnern im Umkreis RAKETE_ZIEL.umkreis m um das Ziel,
// auf Gegner in Häusern, an Fenstern und in Stellungen nur mit Verwaltung → Feindliche Soldaten → raketeDeckung (Vorgabe aus). Sonst nehmen sie die Zweitwaffe (etwas
// schwächer als ein Schütze). Jeder Panzerschütze trägt RAKETEN_JE_SCHUETZE Raketen (Schütze 2–3 Schuss), danach nur noch die Zweitwaffe.
// Wirkung im Freien: radius/spieler oben; schlägt sie an oder in einem Haus ein, gelten die Werte unter haus (server/kriegswaffen.mjs einschlag).
export const RAKETE_ZIEL = Object.freeze({ gruppe: 5, umkreis: 6 });
export const RAKETEN_JE_SCHUETZE = 3;
export const ZWEITWAFFE = Object.freeze({
  rpg7: Object.freeze({ ...GEGNER_WAFFEN.ak, salve: [2, 4], pause: [1.4, 2.6], nah: 0.5, fern: 0.06, art: 'ak' }),
  panzerfaust: Object.freeze({ ...GEGNER_WAFFEN.gewehr, salve: [2, 3], pause: [1.4, 2.6], nah: 0.5, fern: 0.07, art: 'gewehr' }),
});
export const GEGNER_SICHT = 150, GEGNER_SICHT_NACHT = 35;   // m: so weit entdecken sie Ziele (nur mit freier Sicht); Vorgaben, einstellbar unter „Feindliche Soldaten“
export const MUENDUNGSFEUER = 3;   // s: wer geschossen hat, ist auch nachts so weit zu sehen wie am Tag
// 0.99.81 Paket 2 Schwierigkeit im Krieg (Verwaltung → Feindliche Soldaten → Schwierigkeit, einst.truppen.stufe): mehr = Faktor auf Gegnerzahlen (Abstände
// durch ihn geteilt, server/aufgaben.mjs verschaerfen), trupp = Männer je Trupp mehr/weniger, genau/schaden = nur für Schüsse auf Spieler und Bots (server/gegner_ki.mjs)
export const STUFE = Object.freeze({ leicht: { mehr: 0.7, trupp: -1, genau: 0.75, schaden: 0.8 }, normal: { mehr: 1, trupp: 0, genau: 1, schaden: 1 }, schwer: { mehr: 1.3, trupp: 1, genau: 1.15, schaden: 1.2 } });
export const stufe = T => STUFE[T?.stufe] ?? STUFE.normal;
