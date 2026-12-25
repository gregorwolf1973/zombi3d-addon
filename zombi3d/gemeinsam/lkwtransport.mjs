// 13.12. Gregor: „Abwechslung! Mal ein NH90, mal ein LKW.“ – Transport-Unimog der Bundeswehr (server/lkwtransport.mjs, client/lkwklient.mjs):
// holt die Spieler vor dem Haupteingang des Safehouse ab, fährt über die Straßen hinter der eigenen Linie bis vor den Einbruch, alle sitzen ab, Nachschub liegt am Heck.
// Im Wechsel mit dem NH90 (server/grossangriff.mjs). Man sitzt hinten auf der Pritsche unter der Plane und schaut aus dem offenen Heck.
//  tempo m/s auf gerader Strecke, kurve: in Kurven langsamer (Tempo = kurve / Richtungsänderung auf den nächsten 12 m in rad, mindestens 3,5 m/s), beschl/brems m/s², anfahrt m: von so weit hinten kommt er,
//  abfahrtS s nach dem ersten Mitspieler an Bord (sofort, wenn alle Lebenden drin sind), leerS s ohne Mitspieler, dann fährt er leer zurück,
//  reich m: E an der Heckklappe, aufsitzenS s, ziel: m vor dem Einbruch (Straßenknoten auf der eigenen Seite), absitzenS s, nah m: kein Lkw, wenn der Einbruch so nah ist
export const LKW = { art: 'unimog', tempo: 14, kurve: 5, beschl: 2.5, brems: 4, anfahrt: 450, abfahrtS: 120, leerS: 300, reich: 3.2, aufsitzenS: 2, ziel: [140, 320], absitzenS: 5, nah: 250, rueck: 500, abholNah: 120,
  ausweichTakt: 0.25, ausweichVor: 32, ausweichHinter: 7, ausweichAnlauf: 14, ausweichR: 1.3, spuren: [2.4, -2.4, 3.2, -3.2, 4, -4], querTempo: 2.2, ausweichTempo: 6 };   // 13.12. Ausweichen (server/lkwtransport.mjs ausweichen)
export const LKW_PHASEN = ['', 'anfahrt', 'warten', 'fahrt', 'absitzen', 'rueck'];
export const TRANSPORT_NR = 950;   // Netzkennung des Transport-Unimog im Fahrzeugvorrat (gemeinsam/postenpanzer.mjs autosMitPosten)

// Heck des Lkw (Mitte der Ladekante) und Standplatz davor für E: f = { x, z, w }, l = Länge
export function heckPunkt(f, l, ab = 0) {
  const ux = Math.sin(f.w), uz = Math.cos(f.w), d = l / 2 + ab;
  return { x: f.x - ux * d, z: f.z - uz * d };
}
