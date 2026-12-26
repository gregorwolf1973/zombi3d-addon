// 26.12. Gregor: „überall zerstörte Panzer und Gebäude, aber die Bäume haben alle Blätter und sehen gesund aus“ – jeder Baum sieht aus wie seine Umgebung.
// Stufen eines Baums (Netz 'wz' a: [[Baum, Stufe]], sie steigen nur): 0 heil, 1–3 gelichtet (server/zerstoerung.mjs), 4 kahl und grau, 5 verkohlt; ab KAHL_AB verdeckt er niemanden mehr.
import { hash01 } from './front.mjs';
export const STUFE = Object.freeze({ LICHT: 1, STARK: 2, FAST_KAHL: 3, KAHL: 4, KOHLE: 5 }), KAHL_AB = 2, FAELLT = -1;
export const LAUB_STUFE = Object.freeze([1, 0.6, 0.35, 0.12, 0, 0]), LAUB_LIEGEND = 0.25;   // Laubanteil je Stufe; umgestürzt bleibt höchstens ein Viertel
export const laubAnteil = (stufe, liegt) => Math.min(LAUB_STUFE[Math.max(0, Math.min(LAUB_STUFE.length - 1, stufe | 0))], liegt ? LAUB_LIEGEND : 1);
// Je Level. nah: Anteile neben Ruinen, Wracks und Bränden [verkohlt, kahl, abgebrochen, Rest welk?]; ruine: ab diesem Schaden (gemeinsam/front.mjs schaden) zählt ein Haus als Ruine;
// gebiet: übriges Kampfgebiet [kahl, abgebrochen, stark gelichtet, gelichtet], linie: m vor der eigenen Linie, bis dahin läuft es aus. Geretsried und Königsdorf: Dezember, die Bäume sind
// ohnehin fast kahl – dort nur neben Ruinen und Wracks. Wetrowsk: Winter, kahl – dort zählt nur verkohlt und abgebrochen.
export const KRIEGSBAUM = Object.freeze({
  geretsried: { nah: [0.22, 0.2, 0.1, 0.5], ruine: 0.75, gebiet: null },
  koenigsdorf: { nah: [0.3, 0.25, 0.16, 0.8], ruine: 0.6, gebiet: [0.08, 0.05, 0.3, 0.3], linie: 90 },
  kertsch: { nah: [0.33, 0.33, 0.2, 1], ruine: 0.55, gebiet: [0.18, 0.09, 0.43, 0.3], linie: 150 },
  wetrowsk: { nah: [0.33, 0.33, 0.18, 1], ruine: 0.55, gebiet: [0.12, 0.06, 0.4, 0.3], linie: 120 },
});
export const NAH_RUINE = 12, NAH_WRACK = 10;   // m ab Hauswand bzw. Wrackmitte
// Was wird aus dem Baum bei (x, z)? nah: steht neben Ruine, Wrack oder Brand; j: m jenseits der Linie; st: Schaden dort; s: Saat → Stufe oder FAELLT
export function baumSchicksal(R, { x, z, nah, j, st, s = 0 }) {
  const a = Math.round(x * 10), b = Math.round(z * 10), u = hash01(a, b, s + 211);
  if (j >= -10 && st >= 0.55 && hash01(Math.round(x), Math.round(z), s + 31) < (st - 0.5) * 1.1) return STUFE.KOHLE;   // 20.12. schwer getroffene Gegend: dieselben Bäume wie bisher
  if (nah) { const [k, l, f, w] = R.nah; return u < k ? STUFE.KOHLE : u < k + l ? STUFE.KAHL : u < k + l + f ? FAELLT : hash01(b, a, s + 212) < w ? STUFE.FAST_KAHL : 0; }
  if (!R.gebiet) return 0; const g = j >= 0 ? 1 : Math.max(0, 1 + j / R.linie); if (g <= 0) return 0;
  const [k, f, v, l] = R.gebiet; return u < k * g ? STUFE.KAHL : u < (k + f) * g ? FAELLT : u < (k + f + v) * g ? STUFE.STARK : u < (k + f + v + l) * g ? STUFE.LICHT : 0;
}
// Haselstrauch: Gerippe ohne Laub (server/zerstoerung.mjs haselKahl)?
export function haselSchicksal(R, { x, z, nah, j, s = 0 }) {
  const u = hash01(Math.round(x * 10), Math.round(z * 10), s + 213); if (nah) return u < R.nah[3] * 0.75;
  const g = !R.gebiet ? 0 : j >= 0 ? 1 : Math.max(0, 1 + j / R.linie); return u < 0.35 * g;
}
