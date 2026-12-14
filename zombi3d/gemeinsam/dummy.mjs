// Paket 0 der neuen Stationen am Schießstand (12.12.2026, Gregor: „findest du einen Dummy für Schuss- und Sprengversuche … fleischfarben, mit Kleidung …
// ohne Gürtel und ohne Pfosten“): frei stehende Übungsfigur (Zivilfigur mit glattem, fleischfarbenem Kopf, client/dummy.mjs). Schüsse hinterlassen
// Einschusslöcher, Sprengungen (Handgranate, Einschlag, Rakete) Splitterlöcher auf der zugewandten Seite; nah an der Sprengung fällt der Dummy um und
// steht nach DUMMY.liegen s wieder auf. Die Löcher bleiben (höchstens DUMMY.max je Dummy, die ältesten gehen zuerst).
// Trefferkörper: senkrechter Zylinder (Rumpf und Beine) und Kugel (Kopf) – grob, der Client setzt das Loch per Strahl genau auf die Figur.
// Ein Loch: [y (m über den Füßen), a (Winkel um die Hochachse, 0 = Vorderseite), da (Flugrichtung, Winkel wie a), art (0 Kugel, 1 Splitter)].
// Ohne three.js: Server, Client und Tests rechnen dasselbe.

export const DUMMY = Object.freeze({ r: 0.21, rumpf: 1.5, kopfY: 1.63, kopfR: 0.13, max: 80, liegen: 30, fallNah: 0.5, splitterWeit: 1.8, splitterMax: 28 });
// Arten (Paket 1 Sprengplatz): Trefferzylinder y0…y1 mit Radius r; n = Anteil Splitterlöcher; faellt = kippt bei naher Sprengung; kopf = Kugel für den Kopf
export const DUMMY_ARTEN = Object.freeze({
  dummy: { r: DUMMY.r, y0: 0, y1: DUMMY.rumpf, kopf: true, faellt: true, n: 1 },
  schild: { r: 0.5, y0: 0.95, y1: 1.65, kopf: false, faellt: false, n: 0.7 },
  wrack: { r: 2.1, y0: 0.15, y1: 1.4, kopf: false, faellt: false, n: 2 },
  fz: { r: 2.2, y0: 0.3, y1: 2.6, kopf: false, faellt: false, n: 3 },
  scheibe: { r: 0.26, y0: 0.25, y1: 1.8, kopf: false, faellt: true, klappt: true, fallR: 0.8, n: 0.6 },   // Paket 4: Pappkamerad (Feind oder Zivilist, dm.bild) – klappt beim Treffer um   // Paket 3: Zielfahrzeug der Drohnenausbildung (Modell dm.fz)
});
const artVon = dm => DUMMY_ARTEN[dm.art] ?? DUMMY_ARTEN.dummy;
// 13.12. Gregor „Dummys … ausziehen, kpl. fleischfarben“: alle mit dem glattesten Umriss (T-Shirt), client/dummy.mjs färbt alles in Haut
export const DUMMY_FIGUREN = ['mz_mann_shirt'];
export const DUMMY_REIHE = Object.freeze({ e: 20, q: [28, 31.5, 35], schritt: [0, 4, -4, 8, 12] });   // Bahnkoordinaten (vorn e, links q) wie gemeinsam/schiesslehrer.mjs

const welt = (m, ux, uz) => (e, q) => ({ x: m.x + ux * e + uz * q, z: m.z + uz * e - ux * q });
const winkel = a => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a; };

// Dummyreihe vor der Startreihe links (hinter ihr ist bis weit hinaus Wiese); Vorderseite zur Startreihe. frei(x, z, r) → Platz ohne Hindernis
export function dummyAufstellung(m, ux, uz, frei, R = DUMMY_REIHE) {
  const W = welt(m, ux, uz), w = Math.atan2(-ux, -uz);
  for (const de of R.schritt) {
    const l = R.q.map((q, i) => ({ ...W(R.e + de, q), w, fig: DUMMY_FIGUREN[i % DUMMY_FIGUREN.length] }));
    if (l.every(d => frei(d.x, d.z, 0.6))) return l;
  }
  return [];
}

// Strahl o + d·t (d Einheitsvektor, [x, y, z]) gegen den Dummy (Füße auf Höhe boden). → { t, loch } oder null; bis = weiteste Entfernung
export function dummyStrahl(dm, boden, o, d, bis) {
  const D = DUMMY, A = artVon(dm), px = o[0] - dm.x, pz = o[2] - dm.z, py = o[1] - boden;
  let best = null;
  // Zylinder (Rumpf und Beine; Schild, Wrack)
  const a = d[0] * d[0] + d[2] * d[2], b = 2 * (px * d[0] + pz * d[2]), c = px * px + pz * pz - A.r * A.r, disk = b * b - 4 * a * c;
  if (a > 1e-9 && disk >= 0) {
    const t = (-b - Math.sqrt(disk)) / (2 * a), y = py + d[1] * t;
    if (t > 0 && t < bis && y >= A.y0 && y <= A.y1) best = { t, x: px + d[0] * t, y, z: pz + d[2] * t };
  }
  if (!A.kopf) return best && { t: best.t, loch: [best.y, winkel(Math.atan2(best.x, best.z) - dm.w), winkel(Math.atan2(d[0], d[2]) - dm.w), 0] };
  // Kugel (Kopf)
  const kx = px, ky = py - D.kopfY, kz = pz, kb = kx * d[0] + ky * d[1] + kz * d[2], kc = kx * kx + ky * ky + kz * kz - D.kopfR * D.kopfR, kd = kb * kb - kc;
  if (kd >= 0) { const t = -kb - Math.sqrt(kd); if (t > 0 && t < bis && (!best || t < best.t)) best = { t, x: px + d[0] * t, y: py + d[1] * t, z: pz + d[2] * t }; }
  if (!best) return null;
  return { t: best.t, loch: [best.y, winkel(Math.atan2(best.x, best.z) - dm.w), winkel(Math.atan2(d[0], d[2]) - dm.w), 0] };
}
export const dummyTeil = (y, art = 'dummy') => (art === 'schild' ? 'Schild' : art === 'wrack' ? 'Wrack' : art === 'fz' ? 'Fahrzeug' : art === 'scheibe' ? 'Scheibe' : y > DUMMY.kopfY - DUMMY.kopfR - 0.05 ? 'Kopf' : y > 0.95 ? 'Oberkörper' : y > 0.8 ? 'Bauch' : 'Bein');

// Sprengung bei (x, z) mit Wirkradius radius (m): Splitterlöcher auf der zugewandten Seite, nah dran fällt der Dummy (Richtung weg von der Sprengung).
// → { loecher, faellt (Winkel, wohin der Kopf fällt) oder null } oder null (zu weit)
export function dummySprengung(dm, x, z, radius, rnd = Math.random) {
  const D = DUMMY, A = artVon(dm), dx = dm.x - x, dz = dm.z - z, d = Math.max(0, Math.hypot(dx, dz) - (A.r - D.r)), weit = radius * D.splitterWeit;
  if (d > weit) return null;
  const n = Math.round(D.splitterMax * A.n * Math.pow(1 - d / weit, 1.5)), zu = Math.atan2(-dx, -dz), loecher = [];   // zu: Richtung vom Dummy zur Sprengung
  for (let i = 0; i < n; i++) {
    const a = winkel(zu - dm.w + (rnd() - 0.5) * 2.4), y = A.kopf ? 0.05 + rnd() * (D.kopfY + 0.05) : A.y0 + rnd() * (A.y1 - A.y0);
    loecher.push([y, a, winkel(Math.atan2(dx, dz) - dm.w + (rnd() - 0.5) * 0.3), 1]);
  }
  return { loecher, faellt: A.faellt && d < radius * (A.fallR ?? D.fallNah) ? Math.atan2(dx || 1e-6, dz) : null };
}

// Zustand eines Dummys (Server): Löcher anhängen, älteste fallen heraus
export function lochDazu(dm, liste) { dm.loecher.push(...liste); if (dm.loecher.length > DUMMY.max) dm.loecher.splice(0, dm.loecher.length - DUMMY.max); }
// fürs Netz: Löcher gerundet (cm, Hundertstel rad)
export const dummyAusgabe = (dm, i) => ({ i, art: dm.art ?? 'dummy', x: dm.x, z: dm.z, w: dm.w, y: dm.y, fig: dm.fig, fz: dm.fz, bild: dm.bild, weg: dm.weg ? 1 : undefined, l: dm.liegt, h: dm.loecher.map(([y, a, da, art]) => [Math.round(y * 100), Math.round(a * 100), Math.round(da * 100), art]) });
