// 0.96.0 Panzer halten eine feste Trefferzahl aus (Gregor): Panzerfaust 3 zerstört jeden gepanzerten Kampf-/Schützenpanzer mit einem Treffer, die RPG-7 braucht je Fahrzeug
// [min, max] Treffer (beim ersten Treffer ausgewürfelt, dann fest). Server UND Tests; Seite des Treffers zählt bei Raketen nicht mehr (Kanone/Artillerie rechnen weiter mit der Panzerung).
// Leopard 1 PzF oder 2–3 RPG; T-Panzer (T-90 = t80, 2S19) 1 PzF oder 1–2 RPG; Marder/Puma/Lynx/Boxer/Skyranger 1 PzF oder 2 RPG; Schützenpanzer von N (BTR-82) 1 PzF oder 1–2 RPG.
export const RPG_TREFFER = {
  leopard: [2, 3], pzh: [2, 3], bueffel: [2, 3],
  t80: [1, 2], haubitze: [1, 2],
  marder: [2, 2], puma: [2, 2], lynx: [2, 2], boxer: [2, 2], skyranger: [2, 2],
  btr82: [1, 2], buk: [1, 2], panzir: [1, 2],
};
// Maschinenkanonen: feste Trefferzahl je Ziel, die Seite des Treffers zählt nicht. 24.12. Gregor: „Puma-Schüsse auf BTR oder T-80 … erst nach vielen Treffern: BTR 25, T-80 40“;
// 25.12. Gregor: „Der Marder hat gerade zwei BTR mit wenigen Schüssen zerstört, es sollte min. 30 Schüsse brauchen“ – die Fahrzeuge der KI rechneten noch mit Wucht und Panzerung (BTR nach
// 5, Marder von der Seite nach 10 Treffern). Jetzt gilt für Spieler und KI beider Seiten dieselbe Tabelle: 30 mm (Puma, Boxer, Skyranger, BTR-82, Lynx) …
export const MK_TREFFER = { btr82: 30, t80: 40, lynx: 40, haubitze: 30, buk: 15, panzir: 15 };   // Fahrzeuge von N (t80 = T-90)
export const MK_BW = { marder: 40, boxer: 40, skyranger: 30, puma: 45, pzh: 30, bueffel: 50, leopard: 60 };   // Fahrzeuge der Bundeswehr: nur gegen die KI von N; der Spieler beschädigt eigene nicht
// … und die schwächere 20-mm-Kanone des Marder: mehr Treffer, gegen Kampfpanzer ohne Wirkung (fehlt hier)
export const MK_SCHWACH = { marder: { btr82: 40, lynx: 55, haubitze: 45, buk: 22, panzir: 22 } };
// Treffer, die die Maschinenkanone von `schuetze` (Fahrzeugart) bei `ziel` braucht; Infinity = wirkungslos. ki: auch auf Fahrzeuge der Bundeswehr
export const mkAnzahl = (ziel, schuetze = null, ki = false) => (MK_SCHWACH[schuetze] ?? MK_TREFFER)[ziel] ?? (ki && !MK_SCHWACH[schuetze] ? MK_BW[ziel] : undefined) ?? Infinity;
// 25.12. Panzerkanone (120/125 mm), Leopard des Spielers und KI gleich: so viel Panzerschaden je Treffer. Mit PANZERUNG (server/kriegswaffen.mjs) von vorn: T-90, Puma, Lynx 2, Leopard 3,
// Schützenpanzer 1; Seite und Heck immer 1. Vorher: Spieler 1 Treffer für alles, KI 12–15 Treffer von vorn.
export const KANONE_WUCHT = 250;
export const PZF_TREFFER = 1;   // eine Panzerfaust 3 genügt immer
// Anzahl RPG-7-Treffer für dieses Fahrzeug: rnd() ∈ [0,1)
export const rpgAnzahl = (art, rnd = Math.random) => { const [a, b] = RPG_TREFFER[art] ?? [1, 1]; return a + Math.floor(rnd() * (b - a + 1)); };
// Anteil der Panzerung, den ein Treffer nimmt: 'pzf' alles, 'rpg' 1/n, 'mk' 1/n (n = mkAnzahl)
export const raketenAnteil = (sorte, n, art = null) => (sorte === 'mk' ? 1 / (n || mkAnzahl(art)) : sorte === 'pzf' ? 1 / PZF_TREFFER : 1 / n);
