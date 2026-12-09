// 0.70.0 Gefecht: feindliche Soldaten (erfundene Armee mit „N“, Modelle client/modelle/figuren/g_s1–g_s5, CREDITS.md). Auf dem Server laufen sie im Zombie-System
// (Treffer, Panzer, Bots, Netz gelten damit unverändert), haben aber ihr eigenes Verhalten (server/gegner_ki.mjs); gezeichnet werden sie wie Helden (client/gegnerklient.mjs).
export const GEGNER = Object.freeze({
  g_s1: { name: 'Feindlicher Schütze 1', waffe: 'ak' }, g_s2: { name: 'Feindlicher Schütze 2', waffe: 'ak' }, g_s3: { name: 'Feindlicher MG-Schütze', waffe: 'pkm' },
  g_s4: { name: 'Feindlicher Schütze 3', waffe: 'ak' }, g_s5: { name: 'Feindlicher Schütze 4', waffe: 'ak' },
  g_s6: { name: 'Feindlicher Panzerschütze', waffe: 'rpg7', figur: 'g_s5' }, g_s7: { name: 'Feindlicher Scharfschütze', waffe: 'scharf', figur: 'g_s4' },   // 0.73.0
  // 0.77.0 Seitenwahl: Soldaten der Bundeswehr als KI-Gegner für Spieler auf der Seite N (Figuren der Bundeswehrposten). Nur hinten anhängen: Netz-Index.
  b_s1: { name: 'Soldat der Bundeswehr', waffe: 'gewehr', figur: 'bw_m5', seite: 'bw' }, b_s2: { name: 'Soldat der Bundeswehr', waffe: 'gewehr', figur: 'bw_a2', seite: 'bw' },
  b_s3: { name: 'MG-Schütze der Bundeswehr', waffe: 'mg3', figur: 'soldat', seite: 'bw' }, b_s4: { name: 'Soldatin der Bundeswehr', waffe: 'gewehr', figur: 'bw_f1', seite: 'bw' },
  b_s5: { name: 'Panzerabwehr der Bundeswehr', waffe: 'panzerfaust', figur: 'bw_f2', seite: 'bw' }, b_s6: { name: 'Scharfschütze der Bundeswehr', waffe: 'scharf', figur: 'bw_m6', seite: 'bw' },
});
// Seite einer Soldatenart: 'n' (Angreifer) oder 'bw'; passende Arten je Seite und Waffe
export const soldatSeite = art => GEGNER[art]?.seite ?? 'n';
// Soldatenart gleichverteilt aus der Liste (0.99.8: der feste 80-%-Anteil von g_s5 ist weg, alle Figuren gleich oft)
export const waehleArt = (liste, rnd) => liste[Math.floor(rnd() * liste.length)];
export const artenMit = (seite, waffe) => Object.keys(GEGNER).filter(a => soldatSeite(a) === seite && GEGNER[a].waffe === waffe);
// je Seite: Waffe des Schützen, des MG, der Panzerabwehr und des Scharfschützen
export const SEITEN_WAFFEN = Object.freeze({ n: { schuetze: 'ak', mg: 'pkm', pzabw: 'rpg7', scharf: 'scharf' }, bw: { schuetze: 'gewehr', mg: 'mg3', pzabw: 'panzerfaust', scharf: 'scharf' } });
export const GEGNER_ARTEN = Object.freeze(Object.keys(GEGNER));
// reich: ab hier wird geschossen; salve: Schüsse je Feuerstoß; takt/pause in s; nah/fern: Trefferchance eines Schusses aus nächster Nähe bzw. an der Grenze der Reichweite
// 9.12. (Gregor „Feindwaffen zu schwach“): Grundschaden AK/G36 7→20, MG 6→14, Scharfschütze 48→100, kürzere Pausen, im Nahkampf treffsicherer – in der Größenordnung der Spielerwaffen (AK-74 34, G95 100)
export const GEGNER_WAFFEN = Object.freeze({
  ak: { reich: 55, salve: [3, 5], takt: 0.12, pause: [1.0, 2.0], schaden: 20, nah: 0.6, fern: 0.08 },
  pkm: { reich: 70, salve: [8, 14], takt: 0.09, pause: [1.6, 3], schaden: 14, nah: 0.45, fern: 0.07 },
  // 0.73.0: Panzerschütze (ein Geschoss, lange Pause) und Scharfschütze (trifft aus der Ferne, ein Treffer ≈ halbe Lebenskraft; `sicht` = Faktor der Sichtweite)
  rpg7: { reich: 90, salve: [1, 1], takt: 0.1, pause: [14, 22], schaden: 0, nah: 1, fern: 1, rakete: { name: 'RPG-7', reichweite: 150, streuung: 0.022, schaden: 150, rakete: { tempo: 80, radius: 4.5, soldat: 150, spieler: 65, panzer: 55 } } },
  // 0.77.0 Bundeswehr: G36 wie AK, MG3 wie PKM (schneller), Panzerfaust 3 (trifft besser, wirkt stärker)
  gewehr: { reich: 55, salve: [2, 4], takt: 0.11, pause: [1.0, 2.0], schaden: 20, nah: 0.6, fern: 0.09 },
  mg3: { reich: 70, salve: [10, 16], takt: 0.06, pause: [1.6, 3], schaden: 14, nah: 0.45, fern: 0.07 },
  panzerfaust: { reich: 110, salve: [1, 1], takt: 0.1, pause: [16, 24], schaden: 0, nah: 1, fern: 1, rakete: { name: 'Panzerfaust 3', reichweite: 200, streuung: 0.012, schaden: 300, rakete: { tempo: 110, radius: 5, soldat: 200, spieler: 70, panzer: 85 } } },
  scharf: { reich: 140, salve: [1, 1], takt: 0.1, pause: [5, 8], schaden: 100, nah: 0.85, fern: 0.4, sicht: 1.6 },
});
export const GEGNER_SICHT = 90, GEGNER_SICHT_NACHT = 35;   // m: so weit entdecken sie Ziele (nur mit freier Sicht); Vorgaben, einstellbar unter „Feindliche Soldaten“
export const MUENDUNGSFEUER = 3;   // s: wer geschossen hat, ist auch nachts so weit zu sehen wie am Tag
