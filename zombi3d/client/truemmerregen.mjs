// 16.12. Gregor: „Bei einer Artillerieexplosion die Trümmer, die runterregnen, die muss man hören: Dreck, der auf den Boden fällt und auf den Helm.“
// Ablauf eines Einschlags nach Gehör (reine Rechnung, ohne three/WebAudio): Prasseln der Erde (am nächsten Rand des Streukreises), einzelne Klumpen rund um den
// Hörer und Treffer auf Helm oder Uniform. Zeiten und Weiten passen zur sichtbaren Erdfontäne (client/truemmer.mjs einschlag: 10 / 20 / 35 m hoch).
export const REGEN = Object.freeze({
  weit: [16, 28, 42],          // m: so weit um den Einschlag fällt noch Dreck herunter (je Stärke 1–3)
  beginn: [1.0, 1.2, 1.4],     // s nach dem Knall: die ersten Klumpen kommen an
  ende: [3.0, 4.3, 5.8],       // s: die letzten
  klumpen: [7, 12, 18], kopf: [3, 5, 8],   // höchstens so viele Einzeltöne (direkt am Einschlag)
  hoerbar: 70,                 // m hinter dem Streukreis: ab hier hört man das Prasseln nicht mehr
});
// 26.12. Gregor: „klingt wie Glockenspiel“ – Tonhöhen nur noch eng gestreut (vorher 0,7–1,45: jeder Treffer ein anderer Ton, zusammen eine Melodie)
// s: Stärke 1–3, d: Abstand des Hörers (m), r: Zufall 0..1, sparen: Tablet (weniger Einzeltöne)
// → { prasseln: { t, vol, hoch, naeher } | null, klumpen: [{ t, dx, dz, vol, hoch }], kopf: [{ t, vol, hoch }] }; t = s nach dem Einschlag
export function regenPlan(s, d, r, sparen = false) {
  const i = s - 1, R = REGEN.weit[i], a = REGEN.beginn[i], spanne = REGEN.ende[i] - a, nah = Math.max(0, 1 - d / R) ** 0.6;
  const zeit = () => a + spanne * Math.min(1, r() ** 1.35);   // anfangs dicht, dann tröpfelt es nach
  const prasseln = d < R + REGEN.hoerbar ? { t: a, vol: [1, 1.3, 1.6][i], hoch: [1.15, 0.95, 0.75][i], naeher: Math.min(Math.max(0, d - 2), R * 0.7) } : null;
  const reihe = (n, f) => Array.from({ length: n }, f).sort((x, y) => x.t - y.t);
  const klumpen = reihe(Math.round(REGEN.klumpen[i] * nah * (sparen ? 0.5 : 1)), () => { const w = r() * 6.283, l = 1 + r() * 5, g = r() ** 2; return { t: zeit(), dx: Math.cos(w) * l, dz: Math.sin(w) * l, vol: 0.45 + 0.8 * g, hoch: 1.14 - 0.26 * g }; });   // g: Größe – viele kleine, wenige dicke (tiefer und lauter)
  const kopf = reihe(nah > 0 ? Math.max(1, Math.round(REGEN.kopf[i] * nah)) : 0, () => { const g = r() ** 1.6; return { t: zeit(), vol: 0.35 + 0.65 * g, hoch: 1.06 - 0.12 * g }; });
  return { prasseln, klumpen, kopf };
}
