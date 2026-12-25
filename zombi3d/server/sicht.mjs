// 21.12. Gregor: „die Bots scheinen durch Rauch und Qualm hindurchsehen zu können, selbiges bei den N-Soldaten. Weiter scheinen die Drachenzähne keine Deckung zu geben.“
// Eine Sichtregel für alle Schützen, die im Grundriss sehen: Bots (botkampf.mjs), bemannte Fahrzeuge (kolonne.mjs), Wachen (militaer.mjs), Lagebild (lagebild.mjs).
// Vorher prüfte jeder etwas anderes; Fahrzeuge, Drachenzähne, Igel, Stämme und Büsche fehlten überall außer bei den N-Soldaten (gegner_ki.mjs siehtZiel, mit Fenstern und Geschossen).
// Dazu: Deckung gegen Splitter (einschlag.mjs sprengen, granaten.mjs flaeche). Gemessen und festgehalten in tests/sicht_deckung.test.mjs.
import { sitzFuss } from '../gemeinsam/vorruecken.mjs';

export const AUGE = Object.freeze({ steht: 1.55, kniet: 1.0, liegt: 0.35, fahrzeug: 2.4 });
export const augeHoch = o => (o.hingelegt || o.liegt === true ? AUGE.liegt : o.geduckt ? AUGE.kniet : AUGE.steht);
// steht p im Grundriss des Hindernisses a (das eigene Fahrzeug, das Zielfahrzeug, wer aufsitzt)? Das verdeckt ihn nicht
const drin = (a, p) => { const dx = p.x - a.x, dz = p.z - a.z; return Math.abs(dx * a.ux + dz * a.uz) <= a.hl && Math.abs(dx * a.uz - dz * a.ux) <= a.hb; };

// Hindernis (Fahrzeug, Drachenzahn, Igel, Kiste …) zwischen a und b ({ x, y, z }), das bis über die Linie reicht? gilt(hindernis) = zählt mit
export function hindernisZwischen(k, a, b, boden, gilt = null) {
  const unter = (f, h) => (!gilt || gilt(h)) && a.y + (b.y - a.y) * f < boden(a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f) + h.h && !drin(h, a) && !drin(h, b);
  return (k.hind?.strahl(a.x, a.z, b.x, b.z, unter) ?? 1) < 1 || (k.zus?.strahl(a.x, a.z, b.x, b.z, unter) ?? 1) < 1 || !!k.festZwischen?.(a, b, boden);   // 25.12. auch Sanitätswagen, Kisten der Vorposten, A400M
}
// Freie Sicht von Auge hA (m über dem Boden) bei `von` auf die höchste Stelle hB des Ziels, Erdgeschoss. Das Billige zuerst.
export function blickFrei(raum, von, ziel, hA = augeHoch(von), hB = augeHoch(ziel)) {
  const w = raum.welt, k = w.kollision, g = w.gelaende;
  if (raum.nebelSperrt?.(von.x, von.z, ziel.x, ziel.z) || !k.sichtfrei(von.x, von.z, ziel.x, ziel.z, 0)) return false;
  if (!g?.hoeheAn) return true;
  const a = { x: von.x, y: g.hoeheAn(von.x, von.z, 0) + hA, z: von.z }, b = { x: ziel.x, y: g.hoeheAn(ziel.x, ziel.z, 0) + sitzFuss(ziel) + hB, z: ziel.z };
  if (g.verdeckt?.(a, b)) return false;
  const boden = (x, z) => (g.terrainAn ? g.terrainAn(x, z) : g.hoeheAn(x, z, 0));
  return !hindernisZwischen(k, a, b, boden) && !k.stammZwischen?.(a, b, boden) && !k.grenzeZwischen?.(a, b, boden) && !k.buschZwischen?.(a, b, boden);
}

// Splitter: Anteil des Schadens, der o trifft, wenn es bei (x, z) kracht. Ganz hinter fester Deckung (Drachenzahn, Fahrzeug, Kiste) fast nichts, ragt der Kopf heraus die Hälfte;
// ein Panzerigel ist offen und hält nur einen Teil ab. Direkt daneben (nah) hilft nichts, schwere Geschosse kommen eher durch.
export const SPLITTER = Object.freeze({ nah: 1.2, ganz: 0.15, halb: 0.5, igel: 0.5, schwerAb: 8, schwer: 0.3, hoch: 0.5 });
export function splitterAnteil(welt, x, z, o, radius = 5) {
  const k = welt.kollision, g = welt.gelaende; if ((o.ebene ?? 0) !== 0 || !k.hind || !g?.hoeheAn || Math.hypot(o.x - x, o.z - z) < SPLITTER.nah) return 1;
  const boden = (xx, zz) => (g.terrainAn ? g.terrainAn(xx, zz) : g.hoeheAn(xx, zz, 0)), a = { x, y: boden(x, z) + SPLITTER.hoch, z }, y0 = g.hoeheAn(o.x, o.z, 0), kopf = augeHoch(o), p = h => ({ x: o.x, y: y0 + h, z: o.z });
  const schutz = gilt => (!hindernisZwischen(k, a, p(kopf * 0.6), boden, gilt) ? 1 : hindernisZwischen(k, a, p(kopf), boden, gilt) ? SPLITTER.ganz : SPLITTER.halb);
  const fest = schutz(h => h.form !== 'igel' && !h.umfahr && !h.kulisse), s = fest < 1 ? fest : schutz(h => h.form === 'igel') < 1 ? SPLITTER.igel : 1;
  return s < 1 && radius >= SPLITTER.schwerAb ? Math.max(s, SPLITTER.schwer) : s;
}
