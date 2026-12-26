// 14.12. Gregor: „vom Beenden der Übung soll ich etwas haben“ – Vorteile aus der Ausbildung, dauerhaft (auch im Spiel), je Bereich nach Abzeichen:
// Bronze = Grundwert, Silber +10 % des Istwerts, Gold noch einmal +10 % (Meisterschütze beim Schießen noch einmal). Zeiten werden je Stufe 10 % kürzer.
// Stufen je Bereich: server/lehrsaal.mjs vorteilStufen (aus ausbildung.json); im Lauf als l.vt, beim eigenen Client als netz.vorteile.
export const VT_BEREICHE = ['eh', 'schiessen', 'sp', 'hk', 'dr', 'abc', 'pza', 'gk', 'ls'];
export const VORTEILE = Object.freeze({
  eh: { heilen: 0.25, beleben: 0.20 },                  // mehr Heilpunkte; Wiederbeleben schneller
  schiessen: { nachladen: 0.10, rueckstoss: 0.10, tarnen: 0.15 },   // schneller nachladen, weniger Rückstoß, später entdeckt
  sp: { wurf: 0.15, warnung: 1.0 },                     // Handgranate weiter; Artillerie-Warnung s früher
  hk: { tuer: 0.30 },                                    // Fensterklettern schneller (Türen gehen ohnehin sofort auf)
  dr: { akku: 0.30 },                                    // Drohnen-Akku und Reichweite
  abc: { feuer: 0.25, maske: 2.5 },                      // 26.12. weniger Schaden durch Feuer (eigenes Fahrzeug zerstört, Molotow) – vorher brachte das Abzeichen im Gefecht nichts; Maske in s (statt 4 s), nur im ABC-Drill
  pza: { rakete: 0.20 },                                 // Panzerfaust/RPG schneller nachladen
  gk: { splitter: 0.20 },                                // weniger Splitterschaden im Graben
  ls: { ep: 0.10 },                                      // mehr Erfahrung
});
const ZEIT = new Set(['maske']);                         // absolute Zeiten: je Stufe 10 % kürzer statt 10 % mehr
export const VT_NAME = { eh: 'Erste Hilfe', schiessen: 'Schießen', sp: 'Sprengplatz/Handgranate', hk: 'Häuserkampf', dr: 'Drohnen', abc: 'ABC-Abwehr', pza: 'Panzerabwehr', gk: 'Grabenkampf', ls: 'Lehrsaal' };

// Wert eines Vorteils bei Stufe s (0 = keine Ausbildung → 0 bzw. null bei Zeiten)
export function vtWert(bereich, art, s) {
  const g = VORTEILE[bereich]?.[art]; if (g == null || !(s > 0)) return ZEIT.has(art) ? null : 0;
  const k = Math.min(s, 4) - 1;
  return ZEIT.has(art) ? g * 0.9 ** k : g * 1.1 ** k;   // Zeit: je Stufe 10 % des Istwerts kürzer
}
// Vorteil eines Laufs/Spielers: vt = { eh: 2, … } (Stufen)
export const vt = (stufen, bereich, art) => vtWert(bereich, art, stufen?.[bereich] ?? 0);

// Anteil des Splitterschadens, der mit Grabenkampf-Abzeichen übrig bleibt: im Liegen, im Übungsgraben und (26.12., vorher nur dort) in den Gräben und Kampfständen der Karten
export const grabenSchutz = (l, gelaende) => (l.vt?.gk && (l.hingelegt || gelaende?.graben?.drin?.(l.x, l.z) || (!(l.ebene > 0) && gelaende?.erdwerke?.drin?.(l.x, l.z))) ? 1 - vt(l.vt, 'gk', 'splitter') : 1);
export const feuerSchutz = l => 1 - vt(l?.vt, 'abc', 'feuer');

// Text für Tafel und Ansage: „Heilen +25 % (Silber 27,5 %, Gold 30,3 %)“
const pz = v => `${(Math.round(v * 1000) / 10).toString().replace('.', ',')} %`;
const sek = v => `${(Math.round(v * 100) / 100).toString().replace('.', ',')} s`;
const ZEILE = {
  heilen: v => `Heilen +${pz(v)}`, beleben: v => `Wiederbeleben ${pz(v)} schneller`,
  nachladen: v => `Nachladen ${pz(v)} schneller`, rueckstoss: v => `Rückstoß −${pz(v)}`, tarnen: v => `${pz(v)} später entdeckt`,
  wurf: v => `Handgranate ${pz(v)} weiter`, warnung: v => `Artillerie ${sek(v)} vorher hören`,
  tuer: v => `Fensterklettern ${pz(v)} schneller`, akku: v => `Drohnen-Akku und Reichweite +${pz(v)}`,
  feuer: v => `Schaden durch Feuer und im zerstörten Fahrzeug −${pz(v)}`, maske: v => `Maske in ${sek(v)} auf`, gas: v => `Gasschaden −${pz(v)}`, rakete: v => `Panzerfaust/RPG ${pz(v)} schneller nachladen`,
  splitter: v => `Splitterschaden im Graben und liegend −${pz(v)}`, ep: v => `Erfahrung +${pz(v)}`,
};
const ZEILE_EN = {
  heilen: v => `Healing +${pz(v)}`, beleben: v => `Revive ${pz(v)} faster`,
  nachladen: v => `Reload ${pz(v)} faster`, rueckstoss: v => `Recoil −${pz(v)}`, tarnen: v => `Spotted ${pz(v)} later`,
  wurf: v => `Hand grenade ${pz(v)} further`, warnung: v => `Hear artillery ${sek(v)} earlier`,
  tuer: v => `Window climbing ${pz(v)} faster`, akku: v => `Drone battery and range +${pz(v)}`,
  feuer: v => `Damage from fire and in a destroyed vehicle −${pz(v)}`, maske: v => `Mask on in ${sek(v)}`, rakete: v => `Panzerfaust/RPG reload ${pz(v)} faster`,
  splitter: v => `Fragment damage in the trench and lying −${pz(v)}`, ep: v => `Experience +${pz(v)}`,
};
const zahl = t => t.replace(/^\D*?([\d,.]+ (%|s)).*$/, '$1');
// „Heilen +25 % (Silber 27,5 %, Gold 30,3 %)“ je Vorteil des Bereichs; en: englisch (Dezimalpunkt)
export function vtText(bereich, en = false) {
  const Z = en ? ZEILE_EN : ZEILE, P = t => (en ? t.replace(/(\d),(\d)/g, '$1.$2') : t);
  return Object.keys(VORTEILE[bereich] ?? {}).map(a => P(`${Z[a](vtWert(bereich, a, 1))} (${en ? 'silver' : 'Silber'} ${zahl(Z[a](vtWert(bereich, a, 2)))}, ${en ? 'gold' : 'Gold'} ${zahl(Z[a](vtWert(bereich, a, 3)))})`));
}
// eine Zeile für Tafeln und Menüs
export const vtZeile = (bereich, en = false) => `${en ? 'What the training gives you' : 'Das bringt dir die Ausbildung'}: ${vtText(bereich, en).join(' · ')}`;
