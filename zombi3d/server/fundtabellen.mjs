// Fundtabellen je Behälterart. Aus dem 2D-Vorbild (zombies-addon client/welt.mjs BEUTE/ziehe): Tabellen mit Wiederholungen (Häufigkeit = Anteil der Einträge,
// null = nichts), 1 + 45 % Chance auf einen zweiten Wurf je Behälter, Möbel meist leer, Autos mit 15 % Extra-Munition. Die Tabellen sind auf die Gegenstände
// von M3 (gemeinsam/gegenstaende.mjs) abgebildet: was es hier nicht gibt (Seil, Kleidung …), ist durch null ersetzt; Wasser, Konserven, Riegel und Bretter siehe unten (VORRAT_2D).
// 'mun' = Munition einer zufälligen Art (Pistole 5 : Gewehr 2 : Schrot 2). Eigene Ergänzungen (nicht im Vorbild): Schalldämpfer, Benzinkanister, Medikit-Funde. Autoschlüssel: Zusatzfund (SCHLUESSEL_CHANCE).
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';

const N = null;
export const FUNDTABELLEN = {
  // Wohnhaus von außen durchsucht = Küche + Schränke + Bad: reichhaltiger als jedes einzelne Möbel (Vorbild kuehlschrank/schrank/spind/herd/bad zusammen)
  haus: ['verband', 'verband', 'verband', 'medikit', 'spritze', 'mun', 'mun', 'mun', 'taschenlampe', 'taschenlampe', 'messer', 'messer', 'schlaeger', 'rucksack', 'pistole', 'gewehr', 'schrot', 'schalldaempfer', 'funkgeraet', 'armbrust', 'mun_armbrust', 'molotow', ...Array(15).fill(N)],
  // M4a: Möbel in begehbaren Häusern, Tabellen des 2D-Vorbilds (client/welt.mjs BEUTE) auf die Gegenstände von M3 abgebildet; was es hier nicht gibt (Wasser, Essen,
  // Bretter, Schlüssel, Kleidung, Brechstange, Sense, Pfeil, Radio, Seil, Armbrust) ist durch „nichts“ ersetzt (gleiche Länge wie im Vorbild).
  // schrank: Vorbild-Tabelle; kommode und Küchenschrank nutzen sie ebenfalls (Vorbild: kommode/garderobe → schrank); spind = Kleiderschrank/Regal (Vorbild spind).
  schrank: ['verband', N, N, N, 'mun', 'mun', 'medikit', N, N, N, N, 'funkgeraet', N, N, N, N],   // Funkgerät an der Stelle des Vorbilds (0.13.0)
  kschrank: ['verband', N, N, N, 'mun', 'mun', 'medikit', N, N, N, N, 'funkgeraet', N, N, N, N],
  kommode: ['verband', N, N, N, 'mun', 'mun', 'medikit', N, N, N, N, 'funkgeraet', N, N, N, N],
  spind: ['mun', 'mun', 'mun', 'verband', 'schlaeger', N, 'pistole', 'medikit', 'rucksack', 'rucksack', N, N, 'gewehr', 'schrot', 'funkgeraet', N, N, 'granate', 'armbrust'],
  herd: ['messer', 'messer', N, N, N, N],   // Vorbild: Herd/Spüle oft ein Messer (Essen/Wasser fehlen in M3)
  // Eigen (nicht im Vorbild): Kühlschrank enthält hier Medikamente, weil Essen/Wasser in M3 fehlen (sonst immer leer); Badschrank (Vorbild: bad ohne Tabelle) Verbandszeug
  kuehlschrank: ['medikit', 'verband', N, N, N, N],
  badschrank: ['verband', 'verband', 'medikit', N, N, 'spritze'],   // 0.42.0 Paket D: Spritze (heilt die Infektion) selten, nur Orte mit Medizin
  // 0.37.0 Warenregal in Läden: Verbrauchsgüter und Hausapotheke, wenig Waffen (die liegen in Wohnhäusern und Kisten)
  laden: ['verband', 'verband', 'medikit', 'spritze', 'taschenlampe', 'taschenlampe', 'messer', 'rucksack', 'mun', ...Array(13).fill(N)],   // Apotheke/Warenregal: Spritze
  geheimvorrat: ['granate', 'schutzweste', 'medikit', 'mun', 'mun', 'mun', 'verband', 'rucksack', 'gewehr', 'schrot', 'pistole', 'medikit'],   // P7: lohnt sich (keine Nieten)
  // Weitere Einrichtung (Katalogfeld such, eigen): es sind viele Stücke, darum meist leer; Funde passend zum Möbel
  truhe: ['verband', 'mun', 'schlaeger', 'taschenlampe', 'fernglas', ...Array(15).fill(N)],
  waschmaschine: ['verband', 'verband', 'taschenlampe', ...Array(27).fill(N)],        // Verbandsstoff, in der Hosentasche vergessenes
  fernsehschrank: ['taschenlampe', 'funkgeraet', 'mun', ...Array(24).fill(N)],
  muelleimer: ['messer', 'verband', ...Array(26).fill(N)],
  // 13.12. Gregor: Streugutbehälter und Hundebeutelspender an der Straße sind durchsuchbar (statt der Gewerbekisten). Im Streugut ist manchmal etwas versteckt, im Spender fast nie
  streugut: ['mun', 'mun', 'verband', 'messer', 'benzin', 'taschenlampe', 'granate', ...Array(13).fill(N)],
  kotbeutel: ['verband', ...Array(14).fill(N)],
  plane: ['benzin', 'benzin', 'taschenlampe', 'schlaeger', 'verband', 'mun', 'rucksack', 'messer', ...Array(10).fill(N)],   // 13.12. Planenanhänger: Werkzeug, Kanister, Kram
  schreibtisch: ['mun', 'taschenlampe', 'funkgeraet', 'messer', 'fernglas', ...Array(21).fill(N)],
  werkbank: ['messer', 'schlaeger', 'benzin', 'benzin', 'taschenlampe', 'schalldaempfer', ...Array(12).fill(N)],
  karton: ['verband', 'mun', 'taschenlampe', ...Array(18).fill(N)],
  // 0.99.49 Hallen: Stahlschrank wie Spind, Waffenschrank mit Waffen, Gitterbox mit Werkstattkram, Munitionskisten mit Munition
  stahlschrank: ['mun', 'mun', 'verband', 'taschenlampe', 'rucksack', 'funkgeraet', 'medikit', ...Array(10).fill(N)],
  waffenschrank: ['gewehr', 'gewehr', 'pistole', 'schrot', 'mun', 'mun', 'mun', 'granate', 'schutzweste', 'splitterweste', N, N, N, N],
  gitterbox: ['benzin', 'benzin', 'taschenlampe', 'schlaeger', 'verband', ...Array(12).fill(N)],
  munkiste: ['mun', 'mun', 'mun', 'mun', 'granate', N, N, N],
  kiste_offen: ['mun', 'verband', 'messer', 'benzin', ...Array(16).fill(N)],
  // Garage = Werkbank/Werkzeugschrank (Vorbild) + Benzin
  garage: ['molotow', 'molotow', 'schlaeger', 'armbrust', 'mun_armbrust', 'messer', 'messer', 'benzin', 'benzin', 'benzin', 'taschenlampe', 'taschenlampe', 'verband', 'mun', 'schalldaempfer', 'rucksack', 'funkgeraet', 'splitterweste', N, N, N, N, N],
  // Hausmüll: meist leer, selten etwas Brauchbares (Vorbild muelltonne)
  tonne: ['verband', 'mun', 'taschenlampe', N, N, N, N, N, N, N, N],
  // Kisten und Paletten an Gewerbebauten (Vorbild container/hochregal/kartonstapel)
  kiste: ['mun', 'mun', 'verband', 'verband', 'rucksack', 'taschenlampe', 'benzin', 'medikit', 'schlaeger', 'messer', 'funkgeraet', 'splitterweste', 'helm', N, N, N, N],   // 0.75: Weste selten (Gewerbekisten)
  // Kofferraum (Vorbild auto: Verband, Spritze, Tasche, Taschenlampe, Schrotflinte, Funkgerät …)
  auto: ['verband', 'medikit', 'rucksack', 'taschenlampe', 'schrot', 'benzin', 'benzin', 'mun', 'funkgeraet', 'armbrust'],
};
// Autoschlüssel als Zusatzfund (0.16.0, Vorbild server/pkw.mjs schluesselFund: Möbel, Kofferraum): Chance je Behälterart, × Fundmenge × Einstellung „Autoschlüssel-Funde“
export const SCHLUESSEL_CHANCE = { haus: 0.14, garage: 0.16, kommode: 0.08, schrank: 0.06, spind: 0.05, auto: 0.08, kiste: 0.03, schreibtisch: 0.02 };
export const AUTO_SPRITZE = 0.06;                        // 0.42.0 Paket D: Zusatzfund Spritze im Kofferraum (auch Rettungswagen), selten
export const AUTO_MUNITION = 0.15;                       // Vorbild AUTO_MUNITION
export const WURF_ZWEITER = 0.45;                        // Vorbild: 45 % Chance auf einen zweiten Fund
export const WURF_EXTRA = { haus: 2, garage: 1, kiste: 1, tonne: 0, auto: 0, geheimvorrat: 2 };   // Möbel (M4a): keine Extrawürfe, Vorbild: 1 + 45 % zweiter Wurf   // zusätzliche Würfe (Haus von außen = mehrere Möbel)
const MUN_ARTEN = ['pistole', 'pistole', 'pistole', 'pistole', 'pistole', 'gewehr', 'gewehr', 'schrot', 'schrot'];

// Fest eingestellter Inhalt der Safehouse-Kiste (Grundausstattung, ersetzt die Waffenkiste aus M2)
export const SAFEKISTE = [['gewehr', 1], ['schrot', 1], ['mun_pistole', 30], ['mun_gewehr', 30], ['mun_schrot', 12], ['verband', 3], ['medikit', 3], ['taschenlampe', 1], ['rucksack', 1], ['funkgeraet', 2]];   // zwei Funkgeräte: Sprachfunk von Anfang an möglich

// Vorräte (Wasser, Konserven, Riegel, Bretter) kommen zusätzlich zur Ausrüstung oben, mit den Mengen des 2D-Vorbilds: Möbel enthalten nur zu einem Anteil überhaupt etwas
// (MOEBEL_ANTEIL 30 %, einstellbar), dann 1 Wurf + 45 % zweiter Wurf aus den nicht leeren Einträgen der 2D-Tabelle; Kofferräume immer ein Wurf aus der ganzen Tabelle.
// Je Tabelle: Zahl der Einträge je Vorrat, `gesamt` = Länge, aus der gezogen wird (Möbel: ohne die leeren Einträge).
export const VORRAT_ARTEN = ['wasser', 'konserve', 'riegel', 'bretter'];
export const VORRAT_2D = {
  kuehlschrank: { wasser: 2, konserve: 3, gesamt: 5 },
  herd: { wasser: 2, konserve: 1, gesamt: 5 },
  schrank: { bretter: 2, konserve: 1, gesamt: 14 },
  spind: { bretter: 1, gesamt: 17 },
  laden: { wasser: 4, konserve: 4, riegel: 3, gesamt: 12 },
  bad: { wasser: 3, riegel: 1, gesamt: 5 },
  muelltonne: { konserve: 1, wasser: 1, riegel: 1, gesamt: 4 },
  kartonstapel: { konserve: 3, wasser: 2, riegel: 1, bretter: 1, gesamt: 8 },
  werkbank: { bretter: 2, gesamt: 8 },
  auto: { wasser: 1, konserve: 1, bretter: 1, gesamt: 10, immer: true },
};
// Behälterart hier → 2D-Behälter; ein von außen durchsuchtes Haus steht für Küche, Schrank und Bad
export const VORRAT_QUELLEN = { kuehlschrank: ['kuehlschrank'], herd: ['herd'], kschrank: ['schrank'], schrank: ['schrank'], kommode: ['schrank'], spind: ['spind'], laden: ['laden'], badschrank: ['bad'], geheimvorrat: ['spind', 'kuehlschrank'],
  tonne: ['muelltonne'], kiste: ['kartonstapel'], garage: ['werkbank'], auto: ['auto'], plane: ['werkbank'], haus: ['kuehlschrank', 'herd', 'schrank', 'bad'],
  truhe: ['spind'], karton: ['spind'], werkbank: ['werkbank'], stahlschrank: ['spind'] };   // übrige Einrichtung (Waschmaschine, Mülleimer, …): keine Vorräte
export const SAFE_VORRAT = [['wasser', 3], ['konserve', 2], ['riegel', 2], ['bretter', 4]];   // Vorrat am Safehouse zum Start (Bretter: erste Barrikade, P3)
const ganzzahl = (k, rnd) => Math.floor(k) + (k % 1 && rnd() < k % 1 ? 1 : 0);

// v = { moebel: Anteil 0..1, wasser, konserve, riegel, bretter: Faktor (1 = wie 2D) } oder null = keine Vorräte. Liefert [{ id, n }]
export function vorraete(art, rnd, v, faktor = 1) {
  const summe = new Map();
  if (!v || faktor <= 0 || !VORRAT_ARTEN.some(id => v[id] > 0)) return [];
  for (const q of VORRAT_QUELLEN[art] ?? []) {
    const t = VORRAT_2D[q]; if (!t.immer && !(rnd() < v.moebel)) continue;
    const wuerfe = 1 + (rnd() < WURF_ZWEITER ? 1 : 0);
    for (let i = 0; i < wuerfe; i++) {
      let r = Math.floor(rnd() * t.gesamt);
      const id = VORRAT_ARTEN.find(a => (r -= t[a] ?? 0) < 0); if (!id) continue;
      const n = ganzzahl((v[id] ?? 0) * faktor, rnd); if (n > 0) summe.set(id, (summe.get(id) ?? 0) + n);
    }
  }
  return [...summe].map(([id, n]) => ({ id, n }));
}

export { mulberry32, hashText } from '../gemeinsam/zufall.mjs';

export const ziehe = (tabelle, rnd) => tabelle[Math.floor(rnd() * tabelle.length)];

// Ein Fund als Inventar-Eintrag: { id, n, mag? } (auch für Aufgaben-Belohnungen und Quiz-Zusatzfunde)
export function fund(code, rnd) {
  if (code === 'mun') code = 'mun_' + MUN_ARTEN[Math.floor(rnd() * MUN_ARTEN.length)];
  const g = GEGENSTAENDE[code]; if (!g) return null;
  if (g.typ === 'munition') return { id: code, n: g.fund };
  if (g.typ === 'waffe') return { id: code, n: 1, mag: Math.floor(WAFFEN[code].magazin / 2) };   // gefundene Waffen sind halb geladen
  return { id: code, n: 1 };
}

// Inhalt eines Behälters der Art `art` auswürfeln. faktor = Fundmenge-Faktor (Option fundmenge: 1 = Vorbild, 0 = nie etwas). Liefert [{ id, n, mag? }] (gleiche Stapel zusammengefasst)
// 18.12. Gregor (Gefecht): „In den Häusern sollte man Essen, Wasser, Taschenlampe usw. finden – alles, was nicht rein militärisch ist.“ Nur im Gefecht (gefecht = true):
// - Häuser, Läden und Garagen (GEFECHT_HAUS) enthalten nichts rein Militärisches (GEFECHT_MILITAER): so ein Fund wird zu einem zivilen Fund aus GEFECHT_ZIVIL;
//   Jagd- und Privatwaffen (Pistole, Schrotflinte, Armbrust, ihre Munition, Molotow) bleiben selten. Militär gibt es an Posten, bei Gefallenen, in Kisten.
// - Je Möbel zusätzlich mit GEFECHT_ZIVIL_CHANCE ein ziviler Fund passend zum Möbel (Haus von außen: zwei Versuche)
// - Vorräte (Wasser, Konserven, Riegel) in doppelt so vielen Möbeln (Anteil aus der Verwaltung × 2, höchstens alle)
export const GEFECHT_MILITAER = new Set(['gewehr', 'ak', 'scharf', 'g28', 'granate', 'splitterweste', 'schutzweste', 'helm', 'kampfheadset', 'mun_gewehr', 'mun_rakete', 'schalldaempfer']);
const ZIVIL = { kueche: ['messer', 'messer', 'taschenlampe', 'verband'], bad: ['verband', 'verband', 'medikit', 'spritze'],
  wohnen: ['taschenlampe', 'taschenlampe', 'verband', 'verband', 'rucksack', 'fernglas', 'funkgeraet', 'messer', 'medikit'],
  werkstatt: ['benzin', 'benzin', 'taschenlampe', 'messer', 'rucksack', 'verband'], laden: ['taschenlampe', 'verband', 'verband', 'medikit', 'rucksack', 'messer'] };
export const GEFECHT_ZIVIL = { haus: [...ZIVIL.wohnen, ...ZIVIL.kueche, ...ZIVIL.bad], herd: ZIVIL.kueche, kuehlschrank: ZIVIL.kueche, kschrank: ZIVIL.kueche, badschrank: ZIVIL.bad,
  schrank: ZIVIL.wohnen, kommode: ZIVIL.wohnen, spind: ZIVIL.wohnen, truhe: ZIVIL.wohnen, karton: ZIVIL.wohnen, schreibtisch: ZIVIL.wohnen, fernsehschrank: ZIVIL.wohnen,
  waschmaschine: ZIVIL.wohnen, muelleimer: ZIVIL.kueche, laden: ZIVIL.laden, garage: ZIVIL.werkstatt, werkbank: ZIVIL.werkstatt, gitterbox: ZIVIL.werkstatt };
export const GEFECHT_HAUS = new Set(Object.keys(GEFECHT_ZIVIL));
export const GEFECHT_ZIVIL_CHANCE = 0.35, GEFECHT_VORRAT = 2;
// 25.12. Militärkisten im Gefecht: dazu je Eintrag Chance, Gegenstand, Anzahl (vorher lagen nirgends 40-mm-Granaten oder Raketen)
export const GEFECHT_KISTE = {
  munkiste: [[0.7, 'mun_gewehr', 30], [0.4, 'mun_gl40', 3], [0.12, 'mun_vog25', 2], [0.25, 'mun_rakete', 1], [0.35, 'granate', 2]],
  waffenschrank: [[0.5, 'mun_gewehr', 30], [0.25, 'mun_gl40', 2], [0.1, 'mun_vog25', 2], [0.15, 'mun_rakete', 1], [0.25, 'granate', 2]],
  geheimvorrat: [[0.6, 'mun_gewehr', 30], [0.35, 'mun_gl40', 3], [0.25, 'mun_rakete', 2], [0.4, 'granate', 2]],
  kiste: [[0.2, 'mun_gewehr', 20], [0.08, 'mun_gl40', 2], [0.05, 'mun_rakete', 1], [0.1, 'granate', 1]],
};
export const GEFECHT_SAFEKISTE = [['mun_gewehr', 60], ['granate', 4], ['mun_gl40', 4], ['mun_rakete', 2]];   // in der Safehouse-Kiste zusätzlich
export function fuellen(art, rnd, faktor = 1, schluessel = 1, vorrat = null, kisteBretter = null, gefecht = false) {   // kisteBretter: Bretter in der Safehouse-Kiste (Verwaltung → Barrikaden)
  if (art === 'safekiste') return [...SAFEKISTE.map(([id, n]) => [id, n + (gefecht ? GEFECHT_SAFEKISTE.find(q => q[0] === id)?.[1] ?? 0 : 0)]), ...(gefecht ? GEFECHT_SAFEKISTE.filter(([id]) => !SAFEKISTE.some(q => q[0] === id)) : []), ...SAFE_VORRAT.filter(([id]) => vorrat?.[id] > 0)].flatMap(([id, n]) => {
    if (GEGENSTAENDE[id].typ === 'waffe') return [{ id, n: 1, mag: WAFFEN[id].magazin }];
    if (id !== 'bretter' || kisteBretter === null) return [{ id, n }];
    const m = GEGENSTAENDE[id].stapel; return Array.from({ length: Math.ceil(kisteBretter / m) }, (_, i) => ({ id, n: Math.min(m, kisteBretter - i * m) }));   // in Stapeln
  });
  const tabelle = FUNDTABELLEN[art]; if (!tabelle || faktor <= 0) return [];
  let wuerfe = 1 + (rnd() < WURF_ZWEITER ? 1 : 0) + (WURF_EXTRA[art] ?? 0);
  const skaliert = wuerfe * faktor; wuerfe = Math.floor(skaliert) + (rnd() < skaliert - Math.floor(skaliert) ? 1 : 0);
  const aus = [];
  const dazu = f => { if (!f) return; const s = f.mag === undefined && aus.find(e => e.id === f.id && e.mag === undefined); if (s) s.n += f.n; else aus.push(f); };
  const haus = gefecht && GEFECHT_HAUS.has(art), zivil = () => fund(ziehe(GEFECHT_ZIVIL[art], rnd), rnd);
  for (let i = 0; i < wuerfe; i++) { const f = fund(ziehe(tabelle, rnd), rnd); dazu(haus && f && GEFECHT_MILITAER.has(f.id) ? zivil() : f); }
  if (haus) for (let i = 0; i < (art === 'haus' ? 2 : 1); i++) if (rnd() < GEFECHT_ZIVIL_CHANCE * Math.min(1, faktor)) dazu(zivil());
  if (art === 'auto' && rnd() < AUTO_MUNITION * Math.min(1, faktor)) dazu(fund('mun_pistole', rnd));
  if (art === 'auto' && rnd() < AUTO_SPRITZE * Math.min(1, faktor)) dazu(fund('spritze', rnd));
  if (SCHLUESSEL_CHANCE[art] && schluessel > 0 && rnd() < SCHLUESSEL_CHANCE[art] * Math.min(1, faktor) * schluessel) dazu(fund('autoschluessel', rnd));
  if (gefecht) for (const [p, id, n] of GEFECHT_KISTE[art] ?? []) if (rnd() < p * Math.min(1, faktor)) dazu({ id, n });
  for (const f of vorraete(art, rnd, haus && vorrat ? { ...vorrat, moebel: Math.min(1, vorrat.moebel * GEFECHT_VORRAT) } : vorrat, faktor)) dazu(f);   // zuletzt: die Würfe für die Ausrüstung bleiben, wie sie waren
  return aus;
}
