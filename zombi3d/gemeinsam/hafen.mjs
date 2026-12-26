// LVL3 Kertsch, Stufe 2 (24.12.): Hafen aus <Welt>/hafen.json (tools/lvl3_quelle.py) – Kaikante, Stege, Portalkräne, Tanks und der Frachter. Server und Client rechnen gleich.
// Begehbare Flächen über dem Gelände (Kai, Stege, Schiffsdeck, Gangway) sind „Decks“: Vielecke mit fester oder ansteigender Höhe; Gelaende.terrainAn liefert dort die Deckhöhe.
import { imPolygon, randAbstand } from './kollision.mjs';
import { MoebelBruch } from './moebelbruch.mjs';
import { krimHindernisse } from './krimstrasse.mjs';   // 25.12. Wartehäuschen
import { raketenstellungEinbauen } from './raketenstellung.mjs';   // LVL4 Wetrowsk
export const KAI_H = 1.6, KAI_BREIT = 4, STEG_BREIT = 2.4;   // m über dem Meer; Betonstreifen landeinwärts; schmale Laufstege zwischen den Dalben
const ZELLE = 8, schl = (i, j) => (i + 4096) * 8192 + j + 4096;

export class Decks {
  // liste: [{ ring: [[x, z], …], y, ramp?: { x, z, ux, uz, l, y1 } }] – ramp: Höhe steigt von y am Punkt (x, z) in Richtung (ux, uz) auf der Länge l bis y1
  constructor(liste) {
    this.liste = liste; this.gitter = new Map();
    liste.forEach((d, k) => { const xs = d.ring.map(p => p[0]), zs = d.ring.map(p => p[1]), K = (this.kaesten ??= [])[k] = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; for (let i = Math.floor(K[0] / ZELLE); i <= Math.floor(K[2] / ZELLE); i++) for (let j = Math.floor(Math.min(...zs) / ZELLE); j <= Math.floor(Math.max(...zs) / ZELLE); j++) { const s = schl(i, j); if (!this.gitter.has(s)) this.gitter.set(s, []); this.gitter.get(s).push(k); } });
  }
  // höchstes Deck an (x, z) oder null
  an(x, z) {
    const l = this.gitter.get(schl(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); if (!l) return null; let y = null;
    for (const k of l) { const d = this.liste[k], K = this.kaesten[k]; if (x < K[0] || x > K[2] || z < K[1] || z > K[3] || d.weg || !imPolygon(d.ring, x, z)) continue;   /* 26.12. erst der Kasten: an() ruft jede Geländehöhe am Hafen */ let h = d.y; if (d.ramp) { const r = d.ramp, t = ((x - r.x) * r.ux + (z - r.z) * r.uz) / r.l; h += (r.y1 - d.y) * Math.max(0, Math.min(1, t)); } if (y === null || h > y) y = h; }
    return y;
  }
}

// ---- Frachter: u längs (Bug +), v quer (+ zur Kaiseite); Höhen über dem Meer. 24.12. Maße am Modell abgenommen (client/modelle/hafen/frachter.glb, tools/hafen_bauen.mjs):
// Hauptdeck mit sechs Luken und zwei Bordkränen, achtern das höhere Achterdeck mit dem Aufbau (breiter Gang zur Kaiseite), vorn die Back hinter dem Wellenbrecher.
export const SCHIFF = Object.freeze({
  modell: { laengs: 2, quer: 13.55, wasser: 39.5 },   // Ursprung im Quellmodell: Schiffsmitte, Höhe des Wasserspiegels
  lang: 125, breit: 19.1, deck: 4.58, heck: 7.76, back: 6.04, kiel: -5.84, schanz: 1.0,
  umriss: [[-61.4, -9.5], [-61.4, 9.5], [30, 9.5], [34, 8.9], [38, 8.35], [43, 8.2], [46.5, 7.4], [49.5, 6.5], [52.5, 5.6], [55.5, 4.2], [58.5, 2.6], [61.2, 0], [58.5, -2.6], [55.5, -4.2], [52.5, -5.6], [49.5, -6.5], [46.5, -7.4], [43, -8.2], [38, -8.35], [34, -8.9], [30, -9.5]],
  backAb: 39.4, heckAb: -29.8, luken: [[-25.4, -17.9], [-17.1, -9.6], [-6.4, 1], [1.4, 9], [12.4, 19.9], [20.3, 27.8]], lukeB: 14.8, suell: 2.4,
  aufbau: [[-54.9, -29.9, -8.3, 5.2, 11.3], [-41, -29.9, -9.6, -8.3, 11.3]],   // [u0, u1, v0, v1, Höhe über dem Achterdeck]
  pfosten: [-8, 10.9], treppen: [{ u0: 37.2, u1: 39.5, v0: 6.5, v1: 8.1, nach: 'back' }, { u0: -26.9, u1: -29.9, v0: 5.3, v1: 7.1, nach: 'heck' }],   // je Bordseite; steigen von u0 (Hauptdeck) nach u1
  gang: { u: [-23.3, 25.4], b: 2.2, l: 7.4 },   // Gangways an Luke 1 und Luke 6, zwischen den Portalpfosten des Seitengangs
});
// Endkampf (server/schiff.mjs): drei Stellen für Sprengladungen – vor dem Aufbau, am hinteren Bordkran, auf der Back; oben: auf der Back statt auf dem Hauptdeck
export const LADUNGEN = Object.freeze([{ u: -28.4, v: 0, name: 'Maschinenraum' }, { u: -8, v: 4.6, name: 'Laderaum' }, { u: 49, v: 0, name: 'Vorschiff', oben: true }]);
export const schiffPunkt = (s, u, v) => [s.x + u * Math.sin(s.w) + v * Math.cos(s.w), s.z + u * Math.cos(s.w) - v * Math.sin(s.w)];
const rechteckRing = (s, u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => schiffPunkt(s, u, v));
const spiegel = (v0, v1) => [[v0, v1], [-v1, -v0]];   // dieselbe Fläche auf beiden Bordseiten
export function schiffDecks(s, meer) {
  const S = SCHIFF, y = meer + S.deck, H = { back: meer + S.back, heck: meer + S.heck }, V = S.umriss.filter(([u]) => u > S.backAb), aus = [{ ring: S.umriss.map(([u, v]) => schiffPunkt(s, u, v)), y, schiff: true }];
  const bv = 8.28; aus.push({ ring: [[S.backAb, bv], ...V, [S.backAb, -bv]].map(([u, v]) => schiffPunkt(s, u, v)), y: H.back, schiff: true }, { ring: rechteckRing(s, S.umriss[0][0], S.heckAb, -9.5, 9.5), y: H.heck, schiff: true });
  for (const t of S.treppen) for (const [v0, v1] of spiegel(t.v0, t.v1)) { const r = Math.sign(t.u1 - t.u0), [x, z] = schiffPunkt(s, t.u0, (v0 + v1) / 2); aus.push({ ring: rechteckRing(s, Math.min(t.u0, t.u1 + r * 0.1), Math.max(t.u0, t.u1 + r * 0.1), v0, v1), y, ramp: { x, z, ux: r * Math.sin(s.w), uz: r * Math.cos(s.w), l: Math.abs(t.u1 - t.u0), y1: H[t.nach] }, schiff: true }); }
  const g = S.gang, ux = -Math.cos(s.w), uz = Math.sin(s.w);   // die Gangway steigt vom Kai zum Schiff (−v)
  for (const u of g.u) { const [x, z] = schiffPunkt(s, u, S.breit / 2 + g.l); aus.push({ ring: rechteckRing(s, u - g.b / 2, u + g.b / 2, S.breit / 2 - 0.4, S.breit / 2 + g.l), y: meer + KAI_H, ramp: { x, z, ux, uz, l: g.l, y1: y }, schiff: true }); }
  return aus;
}
export function schiffHindernisse(s) {
  const S = SCHIFF, aus = [], dazu = (u, v, l, b, h, dw = 0) => { const [x, z] = schiffPunkt(s, u, v); aus.push({ x, z, w: s.w + dw, l, b, h, schiff: true }); };
  const block = (u0, u1, v0, v1, h) => dazu((u0 + u1) / 2, (v0 + v1) / 2, u1 - u0, v1 - v0, h);
  // Reling und Schanzkleid rundum, an den Gangways offen
  S.umriss.forEach((a, i) => {
    const c = S.umriss[(i + 1) % S.umriss.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), dw = Math.atan2(c[1] - a[1], c[0] - a[0]);
    const luecken = a[1] > 9 && c[1] > 9 ? S.gang.u.map(u => [u - a[0] - S.gang.b / 2, u - a[0] + S.gang.b / 2]) : []; let t = 0;
    for (const [p, q] of [...luecken, [L, L]]) { if (p - t > 0.2) { const m = (t + p) / 2 / L; dazu(a[0] + (c[0] - a[0]) * m, a[1] + (c[1] - a[1]) * m, p - t, 0.16, S.schanz, dw); } t = q; }
  });
  for (const [u0, u1, v0, v1, h] of S.aufbau) block(u0, u1, v0, v1, h);
  block(S.umriss[0][0], S.aufbau[0][0], -4.6, 4.6, 1);   // offene Bucht am Heck: Geländer ringsum
  for (const [a, b] of S.luken) block(a, b, -S.lukeB / 2, S.lukeB / 2, S.suell);
  for (const u of S.pfosten) dazu(u, 0, 2.6, 2.6, 12);
  // Stirnwände zu Achterdeck und Back neben den Treppen; geschwungene Bordwand vor dem Achterdeck
  const [tb, th] = S.treppen, dh = S.heck - S.deck, db = S.back - S.deck;
  block(S.heckAb - 0.1, S.heckAb + 0.2, -th.v0, th.v0, dh); for (const [v0, v1] of spiegel(th.v1, 9.5)) block(S.heckAb - 0.1, th.u0 - 0.6, v0, v1, dh);
  block(S.backAb, S.backAb + 0.25, -tb.v0, tb.v0, db);
  // Back: Wellenbrecher, Vormast, Ankerwinden, Niedergang
  block(39.9, 41, -7, 7, 3.1); block(41.3, 43, -2.6, 0.8, 12); for (const v of [-3.2, 3.2]) block(45.2, 47.4, v - 1.7, v + 1.7, 1.7); block(53.8, 56.6, -1.2, 1.2, 0.8);
  const g = S.gang; for (const u of g.u) for (const q of [-1, 1]) dazu(u + q * (g.b / 2 + 0.05), S.breit / 2 + g.l / 2, 0.1, g.l, 1.0);
  return aus;
}

// ---- Portalkräne: vier Beine, dazwischen fahren und laufen
// spur, laengs: Abstand der Beine quer und längs zur Fahrtrichtung; drehkranz: Höhe im Quellmodell (tools/hafen_bauen.mjs); die Radwagen (längs) sind brusthoch und geben Deckung
export const KRAN = Object.freeze({ spur: 10.5, laengs: 11.26, bein: [1.5, 1.1], portal: 9, drehkranz: 15.65, wagen: [3.9, 0.9, 1.6] });
const kranEcken = ([x, z, w]) => [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => ({ x: x + a * KRAN.laengs / 2 * Math.sin(w) + b * KRAN.spur / 2 * Math.cos(w), z: z + a * KRAN.laengs / 2 * Math.cos(w) - b * KRAN.spur / 2 * Math.sin(w), w }));
export const kranBeine = k => kranEcken(k).map(e => ({ ...e, l: KRAN.bein[0], b: KRAN.bein[1], h: KRAN.portal }));
export const kranWagen = k => kranEcken(k).map(e => ({ ...e, l: KRAN.wagen[0], b: KRAN.wagen[1], h: KRAN.wagen[2] }));

// ---- Kaikante: je Stück der Küstenlinie ein KAI_BREIT breiter Betonstreifen; Land liegt links der Linie (OSM), in x/z also in Richtung (dz, −dx)
export function kaiStuecke(kai) {
  const aus = [];
  for (const l of kai ?? []) for (let i = 0; i + 1 < l.length; i++) { const [a, b] = [l[i], l[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.5) continue; aus.push({ a, b, L, ux: (b[0] - a[0]) / L, uz: (b[1] - a[1]) / L, nx: (b[1] - a[1]) / L, nz: -(b[0] - a[0]) / L }); }
  return aus;
}
export const kaiRing = (k, breit = KAI_BREIT, ueber = 0.6) => { const a = [k.a[0] - k.ux * ueber, k.a[1] - k.uz * ueber], b = [k.b[0] + k.ux * ueber, k.b[1] + k.uz * ueber]; return [a, b, [b[0] + k.nx * breit, b[1] + k.nz * breit], [a[0] + k.nx * breit, a[1] + k.nz * breit]]; };
export const stegRing = ([x0, z0, x1, z1, b = STEG_BREIT]) => { const L = Math.hypot(x1 - x0, z1 - z0) || 1, ux = (x1 - x0) / L, uz = (z1 - z0) / L, h = b / 2; return [[x0 - ux * 0.5 + uz * h, z0 - uz * 0.5 - ux * h], [x1 + ux * 0.5 + uz * h, z1 + uz * 0.5 - ux * h], [x1 + ux * 0.5 - uz * h, z1 + uz * 0.5 + ux * h], [x0 - ux * 0.5 - uz * h, z0 - uz * 0.5 + ux * h]]; };

// (x, z) → [u, v] auf dem Schiff; amSchiff: innerhalb von Rumpf und Reling (rand: m darüber hinaus)
export const schiffLage = (s, x, z) => { const dx = x - s.x, dz = z - s.z, c = Math.cos(s.w), n = Math.sin(s.w); return [dx * n + dz * c, dx * c - dz * n]; };
export const amSchiff = (s, x, z, rand = 0) => { const [u, v] = schiffLage(s, x, z); return Math.abs(u) <= SCHIFF.lang / 2 + rand && Math.abs(v) <= SCHIFF.breit / 2 + rand; };
// Schiff gesunken oder ausgelaufen (weg = true): Decks und Hindernisse zählen nicht mehr; false: es liegt wieder am Kai. Server und Client
export function schiffWeg(gelaende, kollision, weg) {
  for (const d of gelaende.decks?.liste ?? []) if (d.schiff) d.weg = weg;
  const f = kollision.fest ?? [], l = kollision.hind?.liste ?? [], ab = l.length - f.length; f.forEach((h, i) => { if (h.schiff) l[ab + i].weg = weg; });
}

// ---- Plakate (client/plakatwand.mjs): b, t = Breite und Tiefe des Kastens, unten = Unterkante des Bilds, bild = [Breite, Höhe], h = Höhe der Sperre; Mast und Tafel stehen auf Beinen
export const PLAKAT = Object.freeze({ stele: { b: 1.36, t: 0.3, unten: 0.95, bild: [1.12, 1.68], h: 2.8 }, vitrine: { b: 1.3, t: 0.16, unten: 0.45, bild: [1.18, 1.77], h: 2.3 }, tafel: { b: 3.2, t: 0.1, unten: 0.85, bild: [3.04, 1.9], h: 2.8 }, mast: { b: 6.24, t: 0.4, unten: 3.6, bild: [6, 3.75], h: 7.4, saeule: 0.8 } });
// 25.12. Gregor: „Die Werbeschilder halten Panzer auf, das ist schlecht“ – Panzer und Lkw fahren sie um (kollision.plakatBruch, pid = Index in der Liste), sie kippen und bleiben liegen
export const plakatSperren = liste => (liste ?? []).flatMap((o, pid) => { const P = PLAKAT[o.art]; return P ? [{ pid, umfahr: true, x: o.x, z: o.z, w: o.w + Math.PI / 2, l: P.saeule ?? P.b, b: P.saeule ?? P.t + 0.04, h: P.saeule ? P.unten : P.h }] : []; });

// ---- Container (24.12.): ISO-Maße; Einträge [x, z, w, Fuß (20|40), Lagen, offen?] (Plätze: tools/container_plaetze.mjs). Stapel sind massive Körper wie Hauswände: sie halten
// Schüsse, Blicke und Wege auf (Kollision.ringeDazu). Offene Container (immer eine Lage, Türen am +u-Ende) haben nur drei Wände, man kann hinein.
export const CONTAINER = Object.freeze({ b: 2.44, h: 2.59, l: { 20: 6.06, 40: 12.19 }, wand: 0.12 });
export function containerTeile([x, z, w, fuss, lagen, offen = 0]) {
  const L = CONTAINER.l[fuss] / 2, B = CONTAINER.b / 2, d = CONTAINER.wand, s = Math.sin(w), c = Math.cos(w), ring = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [x + u * s + v * c, z + u * c - v * s]), hoch = CONTAINER.h * lagen;
  return (offen ? [ring(-L, -L + d, -B, B), ring(-L + d, L, -B, -B + d), ring(-L + d, L, B - d, B)] : [ring(-L, L, -B, B)]).map(r => ({ ring: r, hoch }));
}
// Unterkante eines Containers: tiefste Ecke
export const containerBoden = (c, hoehe) => Math.min(...containerTeile([c[0], c[1], c[2], c[3], 1])[0].ring.map(([x, z]) => hoehe(x, z)));
function containerEinbauen(gelaende, kollision, liste) {
  if (!liste?.length || !kollision.ringeDazu) return; const hoehe = (x, z) => gelaende.terrainAn(x, z), teile = liste.flatMap(c => { const y0 = containerBoden(c, hoehe); return containerTeile(c).map(t => ({ ring: t.ring, top: y0 + t.hoch })); });
  const k0 = kollision.ringeDazu(teile.map(t => t.ring)); teile.forEach((t, i) => { Object.assign(kollision.polys[k0 + i], { top: t.top, ohneEcke: true }); });   // ohneEcke: Begleiter sichern nicht jede Containerecke wie eine Hausecke (Kollision.eckenBei)
  kollision.containerAb = k0; kollision.containerBis = k0 + teile.length;
}
// Treffer (x, z) an einem Container? (Metall statt Putz)
export const amContainer = (kollision, x, z, r = 0.08) => { for (let k = kollision.containerAb ?? 0; k < (kollision.containerBis ?? 0); k++) { const p = kollision.polys[k]; if (x > p.x0 - r && x < p.x1 + r && z > p.z0 - r && z < p.z1 + r && (imPolygon(p.ring, x, z) || randAbstand(p.ring, x, z) <= r)) return true; } return false; };

export const plakatBruchListe = liste => liste.map(o => { const P = PLAKAT[o.art] ?? PLAKAT.stele; return { x: o.x, z: o.z, w: o.w + Math.PI / 2, l: P.saeule ?? P.b, b: P.saeule ?? P.t + 0.04 }; });

export function hafenEinbauen(gelaende, kollision, H) {
  if (!H || gelaende.meer == null) return;
  if (H.plakate?.length) kollision.plakatBruch = new MoebelBruch(plakatBruchListe(H.plakate));
  const y = gelaende.meer + KAI_H, decks = [...kaiStuecke(H.kai).map(k => ({ ring: kaiRing(k), y })), ...(H.stege ?? []).map(s => ({ ring: stegRing(s), y })), ...(H.molen ?? []).map(ring => ({ ring, y })), ...(H.schiff ? schiffDecks(H.schiff, gelaende.meer) : [])];
  gelaende.decks = new Decks(decks); gelaende.schiff = H.schiff ?? null;
  kollision.festDazu([...(H.kraene ?? []).flatMap(k => [...kranBeine(k), ...kranWagen(k)]), ...(H.schiff ? schiffHindernisse(H.schiff) : []), ...plakatSperren(H.plakate), ...krimHindernisse(H.krim)]);
  containerEinbauen(gelaende, kollision, H.container);
  if (H.terrasse) raketenstellungEinbauen(gelaende, kollision, H.terrasse);   // LVL4 Wetrowsk: Raketenstellung am Bunker
}
// Häuser-Nummern der Tanks (gezeichnet von client/hafen.mjs statt als Haus; Kollision und Sicht bleiben beim Grundriss)
export const tankNummern = (H, info) => { if (!H?.tanks?.length || !info) return []; const nr = new Map(info.map((h, i) => [h.id, i])); return H.tanks.map(t => nr.get(t.id)).filter(i => i !== undefined); };
