// 14.12. Gregor: „Im Schießtraining eine Parade auf der B11: eine Kompanie mit 12×12 Mann in Reihe und Glied, von Süd nach Nord, wenden und zurück,
// vorneweg ein Hauptmann, im Stechschritt, die Schritte laut und deutlich, Gefechtsausrüstung mit Helm und G95. Erstmal 200 m.“
// Stufe 1 (zum Ansehen): ein Glied (12 Mann) + Hauptmann. 14.12. Gregor: „Lord-Helmchen-Helme, rechter Fuß schief, Schritte ungleich – es muss kein
// Stechschritt sein, einfach ein Marsch. Mach dann die 10 Reihen.“ → Gleichschritt (ZDv-Werte 114 Schritte/min, 80 cm) mit der Gehbewegung, 10 Glieder à 12. Der Server schickt nur Weg und Startzeit (server/parade.mjs), jeder Client rechnet daraus
// dieselbe Lage (paradeLage) und zeichnet die Figuren (client/parade.mjs). Ohne three.js, testbar (tests/parade.test.mjs).
//
// Ablauf (s ab Start): stillgestanden → „Im Gleichschritt – marsch!“ → STRECKE m nach Norden → „Kompanie – halt!“ → „Kompanie – kehrt!“ (jeder dreht
// sich auf der Stelle), der Hauptmann geht seitlich vorbei an die neue Spitze → zurück → „halt!“ → „Rührt euch!“ → stehen bleiben, dann weg.
export const PARADE = Object.freeze({
  glieder: 10, breite: 12,           // 10 Glieder à 12 Mann
  seit: 0.75, tief: 1.25,            // m Abstand nebeneinander / hintereinander
  takt: 114, schritt: 0.8,           // Schritte je Minute, m je Schritt (Gleichschritt) → 1,52 m/s
  strecke: 200,                      // m bis zum Wenden
  vorlauf: 4, halt: 2.5, kehrt: 1.2, // s stillgestanden vor dem Abmarsch; s vom Halt bis „kehrt“; s für die Kehrtwendung
  chefVor: 5, chefTempo: 1.6,        // Hauptmann m vor dem ersten Glied; m/s beim Wechsel an die neue Spitze
  ende: 25,                          // s nach dem letzten Halt bleiben sie stehen
  start: -70,                        // m entlang der Bahn (Bahnkoordinate e) ab dem die Spitze losmarschiert
});
export const tempo = (P = PARADE) => P.takt / 60 * P.schritt;   // m/s

// Weg: Mittellinie der B11 als Liste [x, z, …] (server/parade.mjs paradeWeg) → Hilfsfunktionen für Ort und Richtung nach Bogenlänge s
export function wegMessen(flach) {
  const p = [], s = [0];
  for (let i = 0; i < flach.length; i += 2) p.push([flach[i], flach[i + 1]]);
  for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  return { p, s, laenge: s.at(-1) ?? 0 };
}
// Ort { x, z, rx, rz } (rx/rz: Einheitsrichtung des Weges) bei Bogenlänge s (außerhalb: auf der Verlängerung)
export function wegPunkt(W, s) {
  const { p, s: S } = W; if (p.length < 2) return { x: p[0]?.[0] ?? 0, z: p[0]?.[1] ?? 0, rx: 0, rz: 1 };
  let i = 1; while (i < S.length - 1 && S[i] < s) i++;
  const a = p[i - 1], b = p[i], l = S[i] - S[i - 1] || 1, f = (s - S[i - 1]) / l, rx = (b[0] - a[0]) / l, rz = (b[1] - a[1]) / l;
  return { x: a[0] + (b[0] - a[0]) * f, z: a[1] + (b[1] - a[1]) * f, rx, rz };
}

// Zeitplan (s ab Start) für den Weg der Spitze (Bogenlänge 0 … P.strecke)
export function zeitplan(P = PARADE) {
  const v = tempo(P), hin = P.strecke / v, tiefe = (P.glieder - 1) * P.tief;
  const chefWeg = 2 * P.chefVor + tiefe + 2 * 2.5;   // seitlich am Block vorbei (je 2,5 m quer hin und zurück)
  const t1 = P.vorlauf, t2 = t1 + hin, t3 = t2 + P.halt, t4 = t3 + P.kehrt, t5 = t4 + Math.max(2, chefWeg / P.chefTempo) + 1, t6 = t5 + hin, t7 = t6 + P.halt;
  return { v, hin, tiefe, abmarsch: t1, halt1: t2, kehrt: t3, kehrtEnde: t4, zurueck: t5, halt2: t6, ruehrt: t7, ende: t7 + P.ende };
}
// Kommandos des Hauptmanns: [s ab Start, Text]; der Client spielt die Aufnahme (falls vorhanden) bzw. zeigt den Text
export function kommandos(P = PARADE) {
  const Z = zeitplan(P);
  return [[0.5, 'Kompanie – stillgestanden!', 'k_still'], [Z.abmarsch - 2, 'Im Gleichschritt – marsch!', 'k_marsch'], [Z.halt1 - 2.2, 'Kompanie – halt!', 'k_halt'], [Z.kehrt - 0.9, 'Kompanie – kehrt!', 'k_kehrt'],
    [Z.zurueck - 2, 'Im Gleichschritt – marsch!', 'k_marsch'], [Z.halt2 - 2.2, 'Kompanie – halt!', 'k_halt'], [Z.ruehrt + 0.5, 'Rührt euch!', 'k_ruehrt']];
}
export const KOMMANDO_IDS = ['k_still', 'k_marsch', 'k_halt', 'k_kehrt', 'k_ruehrt'];   // Aufnahmen client/toene/parade/<id>.ogg (Hauptmann, Chatterbox)

// Lage zur Zeit t (s ab Start): { spitze (Bogenlänge der Spitze), richtung (+1 hin, −1 zurück), gang ('steht'|'marsch'|'kehrt'), schritte (gezählte Schritte,
// Fußaufsatz bei jeder ganzen Zahl, alle im Gleichschritt), drehung (0…1 in der Kehrtwendung), soldaten: [{ s (Bogenlänge), quer (m links +), blick (±1 zur Wegrichtung) }],
// chef: { s, quer, gang, blick }, fertig }
export function paradeLage(t, P = PARADE) {
  const Z = zeitplan(P), v = Z.v; let spitze = 0, richtung = 1, gang = 'steht', schritte = 0, drehung = 0;
  if (t < Z.abmarsch) { spitze = 0; }
  else if (t < Z.halt1) { spitze = (t - Z.abmarsch) * v; gang = 'marsch'; schritte = (t - Z.abmarsch) * P.takt / 60; }
  else if (t < Z.zurueck) { spitze = P.strecke; if (t >= Z.kehrt) { drehung = Math.min(1, (t - Z.kehrt) / P.kehrt); if (drehung < 1) gang = 'kehrt'; richtung = drehung >= 0.5 ? -1 : 1; } }
  else if (t < Z.halt2) { spitze = P.strecke - (t - Z.zurueck) * v; richtung = -1; gang = 'marsch'; schritte = (t - Z.zurueck) * P.takt / 60; }
  else { spitze = 0; richtung = -1; drehung = 1; }
  if (t >= Z.kehrt && t < Z.zurueck) richtung = drehung >= 1 ? -1 : 1;
  // Die Spitze (hin: erstes Glied) steht bei `spitze`, die übrigen dahinter; nach der Kehrtwendung ist das letzte Glied vorn – die Lage bleibt, nur die Blickrichtung kehrt um
  const soldaten = [];
  for (let g = 0; g < P.glieder; g++) for (let b = 0; b < P.breite; b++) soldaten.push({ s: spitze - g * P.tief, quer: ((P.breite - 1) / 2 - b) * P.seit, blick: t >= Z.kehrt + P.kehrt / 2 ? -1 : 1 });
  // Hauptmann: hin chefVor m vor dem ersten Glied; beim Wenden geht er links am Block vorbei vor das (neue) erste Glied, also hinter das bisherige letzte
  const vorn = spitze + P.chefVor, hinten = spitze - Z.tiefe - P.chefVor;
  let chef = { s: vorn, quer: 0, gang: gang === 'kehrt' ? 'steht' : gang, blick: 1 };
  if (t >= Z.kehrtEnde && t < Z.zurueck) {
    const weg = [[vorn, 0], [spitze + 2, (P.breite / 2) * P.seit + 2.5], [spitze - Z.tiefe - 2, (P.breite / 2) * P.seit + 2.5], [hinten, 0]];
    let rest = (t - Z.kehrtEnde) * P.chefTempo, i = 0, s = vorn, q = 0, bx = -1, fertig = true;
    for (; i < 3; i++) { const [a0, a1] = weg[i], [b0, b1] = weg[i + 1], l = Math.hypot(b0 - a0, b1 - a1); if (rest <= l) { const f = rest / l; s = a0 + (b0 - a0) * f; q = a1 + (b1 - a1) * f; bx = b0 >= a0 ? 1 : -1; fertig = false; break; } rest -= l; }
    if (fertig) { s = hinten; q = 0; }
    chef = { s, quer: q, gang: fertig ? 'steht' : 'gehen', blick: fertig ? -1 : bx, richtungQuer: fertig ? null : [weg[Math.min(i + 1, 3)][0] - s, weg[Math.min(i + 1, 3)][1] - q] };
  } else if (t >= Z.zurueck) chef = { s: spitze - Z.tiefe - P.chefVor, quer: 0, gang, blick: -1 };
  else if (t >= Z.kehrt) chef = { s: vorn, quer: 0, gang: 'steht', blick: 1 };
  if (t >= Z.zurueck) for (const s of soldaten) s.blick = -1;
  return { spitze, richtung, gang, schritte, drehung, soldaten, chef, fertig: t >= Z.ende, ruehrt: t >= Z.ruehrt };
}
