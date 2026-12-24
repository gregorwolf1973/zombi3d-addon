// Waffenwerte je Waffe, einstellbar in der Verwaltung (Reiter „Waffen“). Gespeichert wird je Waffen-Id ein Objekt mit Anzeige-Einheiten
// (Streuung in °, Lautstärken in %); `waffenAnwenden` rechnet sie um und überschreibt WAFFEN (gemeinsam/waffen.mjs) und NAHKAMPF (gemeinsam/gegenstaende.mjs)
// an Ort und Stelle – so rechnen Server UND Client (Nachricht `waffenEinst`) überall mit denselben Werten. Die Vorgaben sind die ursprünglichen Werte beider Tabellen.
import { WAFFEN } from './waffen.mjs';
import { NAHKAMPF } from './gegenstaende.mjs';
import { TON_KATALOG } from './toene.mjs';

const RAD = 180 / Math.PI;
export const FERN_IDS = Object.keys(WAFFEN);          // pistole, gewehr, schrot
export const NAH_IDS = Object.keys(NAHKAMPF);         // faust, messer, schlaeger
export const NAH_NAMEN = { faust: 'Faust', messer: 'Messer', schlaeger: 'Schläger' };
// Schussgeräusche zur Auswahl: nur echte Schüsse und Geschütze (23.12.; vorher standen hier auch brechende Bäume und Unfälle)
export const SCHUSS_TON_IDS = TON_KATALOG.filter(t => t.schuss).map(t => t.id);
export const SCHUSS_TON_AUSWAHL = SCHUSS_TON_IDS.map(id => ({ id, name: TON_KATALOG.find(t => t.id === id).name.replace(/^Schuss /, '').replace(/ \(Sehne\)$/, '') }));   // „Schussgeräusch: MG5“

const F = (k, name, vor, min, max, mehr = {}) => ({ k, name, vor, min, max, ...mehr });
// Ursprüngliche Werte (vor jeder Änderung) – einmal beim Laden dieses Moduls gemerkt
const ORIG = Object.fromEntries(FERN_IDS.map(id => [id, { ...WAFFEN[id] }]));
const ORIG_NAH = Object.fromEntries(NAH_IDS.map(id => [id, { ...NAHKAMPF[id] }]));

export const fernFelder = id => {
  const o = ORIG[id], f = [
    F('nachlade', 'Nachladezeit', o.nachlade, 0.3, 30, { einheit: 's' }),
    F('magazin', 'Magazingröße', o.magazin, 1, 200, { ganz: true, einheit: 'Schuss' }),
    F('pause', 'Feuerpause', o.pause, 0.05, 10, { einheit: 's', hilfe: 'Zeit zwischen zwei Schüssen' }),
    F('schaden', 'Schaden je Kugel', o.schaden, 1, 1000, { hilfe: 'Rumpf; Kopf doppelt, Bein 70 %; dazu der Waffenschaden-Faktor unter „Allgemein“' }),
    F('kugeln', 'Kugeln je Schuss', o.kugeln, 1, 30, { ganz: true, hilfe: 'Schrot: mehrere Kugeln im Streukegel' }),
    F('streuung', 'Streuung', o.streuung * RAD, 0, 15, { einheit: '°', hilfe: 'Streukegel im Stehen; Gehen/Rennen mehr, Zielen weniger' }),
    F('reichweite', 'Reichweite', o.reichweite, 3, o.rakete?.sorte === 'gl' ? 1000 : o.rakete || o.reichweite > 300 ? 400 : 300, { einheit: 'm', hilfe: `ab ${String(o.abfallAb).replace('.', ',')} m sinkt der Schaden bis zu dieser Grenze auf die Hälfte; Bots schießen höchstens so weit` }),
    F('laerm', 'Lärmreichweite', o.laerm, 0, 400, { einheit: 'm', hilfe: 'bis dahin locken Schüsse Zombies an; 0 = unhörbar' }),
    { k: 'ton', name: 'Schussgeräusch', vor: o.ton, wahl: true, hilfe: 'welche Waffe man hört; die Fassung des Tons steht darunter' },
    F('tonLaut', 'Lautstärke des Schusses', o.tonLaut * 100, 0, 200, { einheit: '%', hilfe: 'zusätzlich zur Lautstärke des Geräuschs darunter' }),
  ];
  if (o.daempfer !== undefined) f.push(
    F('daempfer', 'Schalldämpfer: Lärmreichweite', o.daempfer * 100, 0, 100, { einheit: '%', hilfe: 'Anteil der Lärmreichweite, wenn die Pistole einen Schalldämpfer trägt' }),
    F('daempferTon', 'Schalldämpfer: Lautstärke', o.daempferTon * 100, 0, 200, { einheit: '%', hilfe: 'Lautstärke des Schusses mit Schalldämpfer' }));
  return f;
};
export const nahFelder = id => {
  const o = ORIG_NAH[id];
  return [
    F('schaden', 'Schaden je Schlag', o.schaden, 1, 1000, { hilfe: 'dazu der Faktor „Faustschlag“ unter „Allgemein“ (25 = unverändert)' }),
    F('abkling', 'Takt (Pause zwischen Schlägen)', o.abkling, 0.1, 5, { einheit: 's' }),
    F('reichweite', 'Reichweite', o.reichweite, 0.5, 6, { einheit: 'm' }),
  ];
};
export const WAFFEN_LISTE = [
  ...FERN_IDS.map(id => ({ id, name: ORIG[id].name, nah: false, felder: fernFelder(id) })),
  ...NAH_IDS.map(id => ({ id, name: NAH_NAMEN[id], nah: true, felder: nahFelder(id) })),
];

const istZahl = v => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isFinite(Number(v));
function wert(f, neu, alt) {
  if (f.wahl) return SCHUSS_TON_IDS.includes(neu) ? neu : SCHUSS_TON_IDS.includes(alt) ? alt : f.vor;
  const roh = istZahl(neu) ? Number(neu) : istZahl(alt) ? Number(alt) : f.vor, n = Math.min(f.max, Math.max(f.min, roh));
  return f.ganz ? Math.round(n) : n;
}
export const waffenVorgabe = () => Object.fromEntries(WAFFEN_LISTE.map(w => [w.id, Object.fromEntries(w.felder.map(f => [f.k, f.vor]))]));
// Gespeicherte Einstellungen von vor 0.30.0 (ohne `waffenStand`): Reichweiten, die noch der alten Vorgabe entsprechen, bekommen die neue; selbst gewählte bleiben
export const WAFFEN_STAND = 7;   // 4: 12.12. G22 400 m (vorher 300 m); 5: 18.12. G95 Feuerpause 0,1 s (vorher 1,2 s, Rest aus der Jagdgewehr-Zeit); 6: 18.12. eigene Einzelschuss-Töne statt „Schuss Gewehr“; 7: 23.12. MG5 mit eigenem Ton (vorher der des PKM)
export function waffenUmstellen(gespeichert) {
  if (!gespeichert?.waffen || gespeichert.waffenStand >= WAFFEN_STAND) return gespeichert;
  const waffen = { ...gespeichert.waffen };
  for (const [id, alt] of [['rpg7', 200], ['panzerfaust', 250]]) if (waffen[id] && Number(waffen[id].reichweite) === alt) waffen[id] = { ...waffen[id], reichweite: ORIG[id].reichweite };   // 11.12. gespeicherte alte Vorgabe → 400 m (Parabelflug)
  if (waffen.scharf && Number(waffen.scharf.reichweite) === 300 && Number(waffen.scharf.abfallAb) === 200) waffen.scharf = { ...waffen.scharf, reichweite: ORIG.scharf.reichweite, abfallAb: ORIG.scharf.abfallAb };   // 12.12. G22: alte Vorgabe 300/200 m → 400/300 m
  if (waffen.gewehr && Math.abs(Number(waffen.gewehr.pause) - 1.2) < 0.001) waffen.gewehr = { ...waffen.gewehr, pause: ORIG.gewehr.pause };   // 18.12. alte Vorgabe 1,2 s → 0,1 s (eigene Werte bleiben)
  for (const id of ['gewehr', 'mg3', 'ak', 'pkm', 'scharf']) if (waffen[id]?.ton === 'schussGewehr' && ORIG[id].ton !== 'schussGewehr') waffen[id] = { ...waffen[id], ton: ORIG[id].ton };   // 18.12. alte Vorgabe → eigener Einzelschuss-Ton (selbst gewählte bleiben)
  if (waffen.mg5?.ton === 'schussPkm') waffen.mg5 = { ...waffen.mg5, ton: ORIG.mg5.ton };   // 23.12.
  for (const id of FERN_IDS) if (waffen[id] && Math.abs(Number(waffen[id].reichweite) - ORIG[id].abfallAb) < 0.01) waffen[id] = { ...waffen[id], reichweite: ORIG[id].reichweite };
  return { ...gespeichert, waffen };
}
// neu = (Teil-)Eingabe, alt = bisherige Werte: Fehlendes und Ungültiges kommt aus alt bzw. der Vorgabe; alte Dateien ohne `waffen` ergeben die Vorgaben
export function bereinigeWaffen(neu, alt) {
  neu = neu && typeof neu === 'object' ? neu : {}; alt = alt && typeof alt === 'object' ? alt : {};
  return Object.fromEntries(WAFFEN_LISTE.map(w => [w.id, Object.fromEntries(w.felder.map(f => [f.k, wert(f, neu[w.id]?.[f.k], alt[w.id]?.[f.k])]))]));
}

// Werte (bereinigt) in die gemeinsamen Tabellen schreiben
export function waffenAnwenden(w) {
  const v = bereinigeWaffen(w);
  for (const id of FERN_IDS) {
    const s = v[id], z = WAFFEN[id];
    Object.assign(z, { nachlade: s.nachlade, magazin: s.magazin, pause: s.pause, schaden: s.schaden, kugeln: s.kugeln, streuung: s.streuung / RAD, reichweite: s.reichweite, laerm: s.laerm, ton: s.ton, tonLaut: s.tonLaut / 100 });
    if (s.daempfer !== undefined) Object.assign(z, { daempfer: s.daempfer / 100, daempferTon: s.daempferTon / 100 });
  }
  for (const id of NAH_IDS) Object.assign(NAHKAMPF[id], { schaden: v[id].schaden, abkling: v[id].abkling, reichweite: v[id].reichweite });
  return v;
}
