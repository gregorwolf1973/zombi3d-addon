// Leopard an den Bundeswehrposten (0.50.0): Lage aus welt/grenze.json (Kasten 'panzer' der Sperre, gebaut von tools/raender_bauen.mjs) – für Server (server/militaer.mjs: zielen,
// feuern) und Client (client/militaerklient.mjs: Modell mit drehbarem Turm) gleich gerechnet. Das Modell hat die echte Länge (FAHRZEUGE.leopard.l, mit Rohr); die Wanne
// (= Kollisionskasten) liegt kv m hinter der Modellmitte, darum steht die Modellmitte so weit vor der Kastenmitte. Rückgabe je Posten (Index wie grenze.posten) oder null.
import { FAHRZEUGE, ZIELARTEN, zielAktiv } from './fahrzeuge.mjs';
import { TRANSPORT_NR } from './lkwtransport.mjs';
import { MUNLKW_NR } from './munlkw.mjs';

export const MARDER_NR = 100;   // 0.51.8: Netzkennung der Posten-Marder = Posten + MARDER_NR ('milp', 'kn' mit −1 − Kennung)
export const POSTEN_NAH = 40;   // m: so weit darf der Panzerkasten von der Postenmitte entfernt sein

// art: 'leopard' (Kasten 'panzer') oder seit 0.51.7 'marder' (Kasten 'marder', neben dem Leopard)
const KASTEN = { leopard: 'panzer', marder: 'marder' };
export function postenPanzer(grenze, art = 'leopard') {
  const kisten = (grenze?.kisten ?? []).filter(k => k[5] === KASTEN[art]), kv = FAHRZEUGE[art].kv ?? 0;
  return (grenze?.posten ?? []).map(p => {
    if (!p[KASTEN[art]]) return null;
    const k = kisten.map(k => ({ k, d: Math.hypot(k[0] - p.x, k[1] - p.z) })).filter(e => e.d < POSTEN_NAH).sort((a, b) => a.d - b.d)[0]?.k; if (!k) return null;
    const w = k[4];
    return { art, x: k[0] - Math.sin(w) * kv, z: k[1] - Math.cos(w) * kv, w, turm: w, rohr: 0, kiste: grenze.kisten.indexOf(k), kv };
  });
}

// 0.69.1 Verlassene Postenpanzer: jeder steht von Anfang an in der Fahrzeugliste (Server und Client), aber weit außerhalb der Karte geparkt. Fällt sein Posten,
// holt der Server ihn an die Stelle des Standpanzers – dann ist er ein gewöhnliches Fahrzeug (server/fahren.mjs postenFreigeben).
export const WEG = 1e6;
export const ZIEL_NR = 200;   // Netzkennungen der feindlichen Fahrzeuge
// 0.89.0 Puma und Skyranger stehen auch an den Bundeswehrposten (server/drohne.mjs postenFahrzeuge): je Art bis zu 4 weitere, Kennung ZIEL_MEHR_NR + Artindex × 4 + n
export const ZIEL_MEHR = { puma: 4, skyranger: 4, t80: 2, btr82: 2 }, ZIEL_MEHR_NR = 400;   // Paket 4: je zwei T-90/BTR-82 mehr für die Bereitstellungsräume (server/bereitstellung.mjs)
// 0.99.40 einstellbare Angriffe (Verwaltung → Angriffe): mehr Fahrzeuge im Vorrat außerhalb der Karte, Kennung KOLONNEN_NR + Artindex × 8 + n
export const KOLONNEN_MEHR = { t80: 6, btr82: 6, kamaz: 2, boxer: 2, leopard: 3, marder: 3, puma: 2 }, KOLONNEN_NR = 600;
// 0.99.145 Gregor: „ersetze den Konvoi durch 3 tarnfarbene Unimog“ – eigener Vorrat außerhalb der Karte (der Client malt sie in NATO-Tarnung)
export const WRACK_JE = 6;   // so viele Wracks je Militärfahrzeugart bleiben liegen, danach verschwindet das älteste
export const KONVOI_NR = 900, KONVOI_LKW = 3;
// 22.12. Bergepanzer Büffel: zwei im Vorrat, ganz am Ende der Liste (Netzkennungen davor bleiben); steht nie von selbst da
export const BUEFFEL_NR = 810, BUEFFEL_ZAHL = 2;
// 22.12. zwei PzH nur für Aufträge (beschützen, Drohnenschwarm): die vier normalen stehen am Stützpunkt und im Hinterland, die Aufträge kamen nie. Kennung < KONVOI_NR (Client-Tarnung)
export const AUFTRAG_PZH_NR = 800, AUFTRAG_PZH = 2;
export function autosMitPosten(autos, grenze) {
  const liste = ['leopard', 'marder'].flatMap(art => postenPanzer(grenze, art).map((f, p) => f && { art, x: WEG, z: WEG, w: f.w, posten: p, nr: p + (art === 'marder' ? MARDER_NR : 0) }).filter(Boolean));
  const ziele = ZIELARTEN.flatMap((art, i) => [0, 1, 2, 3].map(n => ({ art, x: WEG, z: WEG, w: 0, nr: ZIEL_NR + i * 4 + n }))).filter(z => zielAktiv(z.art));   // 0.72.0: geparkt wie die Postenpanzer; 0.82.0 je Art vier (Ziel + Kolonnen)
  const mehr = ZIELARTEN.flatMap((art, i) => Array.from({ length: ZIEL_MEHR[art] ?? 0 }, (_, n) => ({ art, x: WEG, z: WEG, w: 0, nr: ZIEL_MEHR_NR + i * 4 + n }))).filter(z => zielAktiv(z.art));   // 0.89.0 für die Posten
  const kol = ZIELARTEN.flatMap((art, i) => Array.from({ length: KOLONNEN_MEHR[art] ?? 0 }, (_, n) => ({ art, x: WEG, z: WEG, w: 0, nr: KOLONNEN_NR + i * 8 + n }))).filter(z => zielAktiv(z.art));   // 0.99.40
  const konvoi = Array.from({ length: KONVOI_LKW }, (_, n) => ({ art: 'unimog', x: WEG, z: WEG, w: 0, nr: KONVOI_NR + n }));
  const transport = [{ art: 'unimog', x: WEG, z: WEG, w: 0, nr: TRANSPORT_NR }];   // 13.12. Transport-Unimog zum Einbruch (server/lkwtransport.mjs)
  const wracks = ['leopard', 'marder', ...ZIELARTEN.filter(zielAktiv), 'unimog'].flatMap(art => Array.from({ length: WRACK_JE }, () => ({ art, x: WEG, z: WEG, w: 0, wrack: true })));
  const auftragPzh = Array.from({ length: zielAktiv('pzh') ? AUFTRAG_PZH : 0 }, (_, n) => ({ art: 'pzh', x: WEG, z: WEG, w: 0, nr: AUFTRAG_PZH_NR + n, auftragPool: true }));
  return [...(autos ?? []), ...liste, ...ziele, ...mehr, ...kol, ...konvoi, ...wracks, ...transport, ...auftragPzh, ...Array.from({ length: BUEFFEL_ZAHL }, (_, n) => ({ art: 'bueffel', x: WEG, z: WEG, w: 0, nr: BUEFFEL_NR + n })), ...Array.from({ length: BUEFFEL_ZAHL }, () => ({ art: 'bueffel', x: WEG, z: WEG, w: 0, wrack: true })), { art: 'unimog', x: WEG, z: WEG, w: 0, nr: MUNLKW_NR }];   // Neues nur hinten anhängen (Netzkennung = Platz in der Liste)
}

// Liegt (x, z) im ruhigen Umkreis r eines Postens? (kein Zombie-Nachschub; weniger Munition) – gefallene Posten (Set der Indizes) zählen nicht mehr
export function amPosten(grenze, x, z, r, gefallen = null) { return r > 0 && (grenze?.posten ?? []).some((p, i) => !gefallen?.has(i) && Math.hypot(p.x - x, p.z - z) < r); }
