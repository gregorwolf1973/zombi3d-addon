// 0.96.0 Panzer halten eine feste Trefferzahl aus (Gregor): Panzerfaust 3 zerstört jeden gepanzerten Kampf-/Schützenpanzer mit einem Treffer, die RPG-7 braucht je Fahrzeug
// [min, max] Treffer (beim ersten Treffer ausgewürfelt, dann fest). Server UND Tests; Seite des Treffers zählt bei Raketen nicht mehr (Kanone/Artillerie rechnen weiter mit der Panzerung).
// Leopard 1 PzF oder 2–3 RPG; T-Panzer (T-90 = t80, 2S19) 1 PzF oder 1–2 RPG; Marder/Puma/Lynx/Boxer/Skyranger 1 PzF oder 2 RPG; Schützenpanzer von N (BTR-82) 1 PzF oder 1–2 RPG.
export const RPG_TREFFER = {
  leopard: [2, 3], pzh: [2, 3], bueffel: [2, 3],
  t80: [1, 2], haubitze: [1, 2],
  marder: [2, 2], puma: [2, 2], lynx: [2, 2], boxer: [2, 2], skyranger: [2, 2],
  btr82: [1, 2], buk: [1, 2], panzir: [1, 2],
};
// 24.12. Gregor: „Puma-Schüsse auf BTR oder T-80 sollen den zerstören, aber erst nach vielen Treffern: BTR 25, T-80 40“ – Maschinenkanone eines Spielers auf gepanzerte
// Feindfahrzeuge (t80 = T-90); die übrigen sinngemäß dazwischen. Eigene Fahrzeuge fehlen: dort bleibt die MK ohne Wirkung. Seite des Treffers zählt nicht.
export const MK_TREFFER = { btr82: 25, t80: 40, lynx: 30, haubitze: 30, buk: 15, panzir: 15 };
export const PZF_TREFFER = 1;   // eine Panzerfaust 3 genügt immer
// Anzahl RPG-7-Treffer für dieses Fahrzeug: rnd() ∈ [0,1)
export const rpgAnzahl = (art, rnd = Math.random) => { const [a, b] = RPG_TREFFER[art] ?? [1, 1]; return a + Math.floor(rnd() * (b - a + 1)); };
// Anteil der Panzerung, den ein Treffer nimmt: 'pzf' alles, 'rpg' 1/n, 'mk' 1/MK_TREFFER
export const raketenAnteil = (sorte, n, art = null) => (sorte === 'mk' ? 1 / (MK_TREFFER[art] ?? Infinity) : sorte === 'pzf' ? 1 / PZF_TREFFER : 1 / n);
