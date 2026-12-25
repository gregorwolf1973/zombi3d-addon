// 19.12. Paket A2 (Vorlage CS/Insurgency/Squad, nur die Idee): Rückstoß als festes, lernbares Muster je Waffe statt reinem Zufall.
// Eine Serie zählt die Schüsse ohne Pause (gemeinsam/waffen.mjs serieLuecke, wie die Streuung auf dem Server). Die ersten Schüsse steigen gerade hoch,
// danach flacht der Anstieg ab und die Waffe zieht in einer festen Welle zur Seite (richtung +1 = zuerst nach rechts). Ein kleiner Zufallsanteil bleibt.
// Rückgabe: Faktoren auf VERZIEHEN[art].hoch / .seit (client/waffenklient.mjs); seit > 0 heißt nach rechts.
export const MUSTER = {
  pistole: { richtung: 1, welle: 0.6 }, gewehr: { richtung: 1, welle: 0.45 }, ak: { richtung: 1, welle: 0.5 }, akgp: { richtung: 1, welle: 0.5 }, pkm: { richtung: -1, welle: 0.4 },
  mg3: { richtung: -1, welle: 0.55 }, mg5: { richtung: 1, welle: 0.45 }, schrot: { richtung: 1, welle: 0.5 }, scharf: { richtung: 1, welle: 0.5 }, g28: { richtung: 1, welle: 0.45 },
};
export const RUECK = { gerade: 3, hochAnfang: 1, hochMitte: 0.85, hochSpaet: 0.55, spaetAb: 10, seitAnfang: 0.15, seitWelle: 1, seitZug: 0.35, zufallHoch: 0.2, zufallSeit: 0.4 };
export function rueckstossMuster(art, n, rnd = Math.random) {
  const m = MUSTER[art] ?? { richtung: 1, welle: 0.5 }, R = RUECK;
  const hoch = (n < R.gerade ? R.hochAnfang : n < R.spaetAb ? R.hochMitte : R.hochSpaet) * (1 - R.zufallHoch / 2 + R.zufallHoch * rnd());
  const form = n < R.gerade ? R.seitAnfang : R.seitZug + R.seitWelle * Math.sin((n - R.gerade) * m.welle);
  const seit = m.richtung * form + R.zufallSeit * (rnd() - 0.5);
  return { hoch, seit };
}
