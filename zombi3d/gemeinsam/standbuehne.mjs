// 11.12. Gregor: „Erstelle eine Bühne, auf die ich steigen kann, um weiter sehen zu können. 1, 2, 3 m hoch.“ – drei Podeste hinter der Startreihe des
// Schießstands (server/schiessstand.mjs), Server UND Client gleich: Höhe über gelaende.hoeheAn (Kamera, Figur, Schussursprung, Sicht folgen von selbst),
// Geländer als Hindernisse (kollision.setzeBuehne; nur Figuren, Schüsse gehen hindurch), gezeichnet in client/standbuehne.mjs.
// Ortsangaben in Bahnkoordinaten: ent = entlang der Schussbahn (vorn positiv, Startreihe bei 0), quer = links positiv (Blick die Bahn hinauf; wie server/schiessstand.mjs).
// Lage auf der B11-Wiese (Pkt 0210) gesucht: 12 m rechts der Startreihe, 7 m dahinter ist kein Baum, Busch, Haus oder Auto im Weg; server/schiessstand.mjs
// schneidet von dort einen zweiten Fächer frei (PODEST_FAECHER).
export const PODESTE = Object.freeze([{ h: 1, q: -17 }, { h: 2, q: -12 }, { h: 3, q: -7 }]);
export const PODEST_FAECHER = Object.freeze({ q: -12, rand: 9 });
export const PODEST = Object.freeze({ vorn: -7, tief: 3, breit: 3, rampeB: 1.6, rampeJeM: 2, gel: 0.1, gelH: 1.0 });   // m; Rampe 2 m lang je Meter Höhe

// m = { x, z } Mitte des Stands, (ux, uz) Richtung der Bahn, boden(x, z) Geländehöhe (gelaende.terrainAn)
export function standBuehne(m, ux, uz, boden) {
  const welt = (e, q) => [m.x + ux * e + uz * q, m.z + uz * e - ux * q];
  const P = PODEST, e1 = P.vorn, e0 = e1 - P.tief, hb = P.breit / 2, rb = P.rampeB / 2, w = Math.atan2(ux, uz);
  const podeste = PODESTE.map(({ h, q }) => {
    const lang = h * P.rampeJeM, [cx, cz] = welt((e0 + e1) / 2, q), [rx, rz] = welt(e0 - lang, q);
    return { h, q, lang, oben: boden(cx, cz) + h, unten: boden(rx, rz) };   // Deck waagrecht über der Mitte; Rampe vom Boden an ihrem Fuß hinauf
  });
  // Höhe der Bühne an (x, z), sonst -Infinity
  const y = (x, z) => {
    const dx = x - m.x, dz = z - m.z, e = dx * ux + dz * uz;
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
  return { y, raender, podeste, welt, w, e0, e1 };
}

// gelaende.hoeheAn so erweitern, dass im Erdgeschoss die Bühne zählt (nur in der Weltkopie des Stands bzw. im Stand-Client)
export function buehneEinbauen(gelaende, kollision, b) {
  if (gelaende.buehne) return;
  const alt = gelaende.hoeheAn.bind(gelaende);
  gelaende.hoeheAn = (x, z, eb = 0) => { const t = alt(x, z, eb); if (eb) return t; const h = b.y(x, z); return h > t ? h : t; };
  gelaende.buehne = b;
  kollision?.setzeBuehne?.(b.raender);
}
