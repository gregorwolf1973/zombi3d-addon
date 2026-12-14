// 11.12. Gregor: „Erstelle eine Bühne, auf die ich steigen kann, um weiter sehen zu können. 1, 2, 3 m hoch.“ – drei Podeste hinter der Startreihe des
// Schießstands (server/schiessstand.mjs), Server UND Client gleich: Höhe über gelaende.hoeheAn (Kamera, Figur, Schussursprung, Sicht folgen von selbst),
// Geländer als Hindernisse (kollision.setzeBuehne; nur Figuren, Schüsse gehen hindurch), gezeichnet in client/standbuehne.mjs.
// Ortsangaben in Bahnkoordinaten: ent = entlang der Schussbahn (vorn positiv, Startreihe bei 0), quer = links positiv (Blick die Bahn hinauf; wie server/schiessstand.mjs).
// Lage auf der B11-Wiese (Pkt 0210) gesucht: 12 m rechts der Startreihe, 7 m dahinter ist kein Baum, Busch, Haus oder Auto im Weg; server/schiessstand.mjs
// schneidet von dort einen zweiten Fächer frei (PODEST_FAECHER).
// 12.12. Gregor: „Entferne die drei Holzpodeste wieder“ – der Schützenhügel ersetzt sie (Code bleibt für eine spätere Bühne)
import { grabenBauen, grabenEinbauen } from './graben.mjs';
export const PODESTE = Object.freeze([]);
export const PODEST_FAECHER = Object.freeze({ q: -12, rand: 9 });
export const PODEST = Object.freeze({ vorn: -7, tief: 3, breit: 3, rampeB: 1.6, rampeJeM: 2, gel: 0.1, gelH: 1.0 });   // m; Rampe 2 m lang je Meter Höhe
// 12.12. Gregor: „Im Liegen sieht man nur ein Stückchen der Klappfallscheibe. Mach dort einen Hübel mit einer Reihe Sandsäcke, wo ich mich hinlegen soll“:
// Schützenhügel auf der Scheibenbahn (quer wie gemeinsam/schiesslehrer.mjs SCHEIBE.quer) an der Startreihe. Die Bahn steigt bei 70–100 m um 2 m an;
// erst ab 2,5 m Höhe sieht man im Liegen darüber. Oben eben (oben: halbe Länge/Breite), ringsum weich auslaufend (hang: hinten/vorn/seitlich m), vorn eine Sandsackreihe.
// 12.12. Gregor: „Mach den Hügel länger, so dass die Kiste ganz drauf steht“: oben nach hinten verlängert (obenHinten m hinter e), die Kiste steht auf KISTE (e, q).
export const HUEGEL = Object.freeze({ e: 1, q: -8, h: 2.5, oben: [1.5, 4.6], obenHinten: 5, hang: { hinten: 6, vorn: 3.5, seite: 4 }, auge: 0.35 });
export const KISTE = Object.freeze({ e: -2.6, q: -6 });
// weicher Übergang 1 → 0 über die Strecke l
const weich = (a, l) => (a <= 0 ? 1 : a >= l ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * a / l));
// Höhe des Hügels über dem Gelände in Bahnkoordinaten (0 außerhalb)
export function huegelAnteil(e, q) {
  const H = HUEGEL, de = e - H.e, dq = Math.abs(q - H.q);
  const fe = de >= 0 ? weich(de - H.oben[0], H.hang.vorn) : weich(-de - H.obenHinten, H.hang.hinten);
  return fe * weich(dq - H.oben[1], H.hang.seite);
}

// m = { x, z } Mitte des Stands, (ux, uz) Richtung der Bahn, boden(x, z) Geländehöhe (gelaende.terrainAn)
export function standBuehne(m, ux, uz, boden) {
  const welt = (e, q) => [m.x + ux * e + uz * q, m.z + uz * e - ux * q];
  const P = PODEST, e1 = P.vorn, e0 = e1 - P.tief, hb = P.breit / 2, rb = P.rampeB / 2, w = Math.atan2(ux, uz);
  const podeste = PODESTE.map(({ h, q }) => {
    const lang = h * P.rampeJeM, [cx, cz] = welt((e0 + e1) / 2, q), [rx, rz] = welt(e0 - lang, q);
    return { h, q, lang, oben: boden(cx, cz) + h, unten: boden(rx, rz) };   // Deck waagrecht über der Mitte; Rampe vom Boden an ihrem Fuß hinauf
  });
  const [hx, hz] = welt(HUEGEL.e, HUEGEL.q), huegelOben = boden(hx, hz) + HUEGEL.h;   // Deck des Hügels waagrecht über seiner Mitte
  // Höhe der Bühne an (x, z), sonst -Infinity
  const y = (x, z) => {
    const dx = x - m.x, dz = z - m.z, e = dx * ux + dz * uz;
    { const q = dx * uz - dz * ux, f = huegelAnteil(e, q); if (f > 0) { const b = boden(x, z); return b + (huegelOben - b) * f; } }
    if (e > e1 || e < e0 - 3 * P.rampeJeM) return -Infinity;
    const q = dx * uz - dz * ux;
    for (const p of podeste) {
      const a = Math.abs(q - p.q);
      if (a <= hb && e >= e0) return p.oben;
      if (a <= rb && e < e0 && e >= e0 - p.lang) return p.unten + (p.oben - p.unten) * (e - (e0 - p.lang)) / p.lang;
    }
    return -Infinity;
  };
  // Geländer (gemeinsam/hindernisse.mjs: Länge entlang w): Deck vorn, links, rechts, hinten neben der Rampe; Rampe beidseits
  const raender = [], g = P.gel, rand = (e, q, l, quer) => { const [x, z] = welt(e, q); raender.push({ x, z, w: quer ? w + Math.PI / 2 : w, l, b: g, h: 1.2 }); };
  for (const p of podeste) {
    rand(e1 + g / 2, p.q, P.breit + 2 * g, true);
    rand((e0 + e1) / 2, p.q - hb - g / 2, P.tief, false); rand((e0 + e1) / 2, p.q + hb + g / 2, P.tief, false);
    const seg = hb - rb; rand(e0 - g / 2, p.q - rb - seg / 2, seg, true); rand(e0 - g / 2, p.q + rb + seg / 2, seg, true);
    rand(e0 - p.lang / 2, p.q - rb - g / 2, p.lang, false); rand(e0 - p.lang / 2, p.q + rb + g / 2, p.lang, false);
  }
  return { y, raender, podeste, welt, w, e0, e1, boden, huegel: { x: hx, z: hz, oben: huegelOben }, graben: grabenBauen(m, ux, uz, boden) };   // 12.12. Übungsgraben (gemeinsam/graben.mjs)
}

// gelaende.hoeheAn so erweitern, dass im Erdgeschoss die Bühne zählt (nur in der Weltkopie des Stands bzw. im Stand-Client)
export function buehneEinbauen(gelaende, kollision, b) {
  if (gelaende.buehne) return;
  const alt = gelaende.hoeheAn.bind(gelaende);
  gelaende.hoeheAn = (x, z, eb = 0) => { const t = alt(x, z, eb); if (eb) return t; const h = b.y(x, z); return h > t ? h : t; };
  gelaende.buehne = b;
  kollision?.setzeBuehne?.(b.raender);
  if (b.graben) grabenEinbauen(gelaende, kollision, b.graben);
}
