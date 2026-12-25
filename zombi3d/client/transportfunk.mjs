// 13.12. Gregor: „vertone die Funksprüche“ – NH90-Pilot (Adler 1-1, server/hubschrauber.mjs) und Lkw-Fahrer (Kranich 2, server/lkwtransport.mjs) sprechen.
// Bausteine in client/toene/transport/ (Chatterbox Multilingual, Vorbilder CML-TTS Deutsch Sprecher 8732 = Pilot, 12415 = Fahrer, mit Funkklang):
// Sätze mit Zielpunkt bestehen aus Anfang („… zum Punkt“), den Ziffern des Punkts (je Stimme null … neun) und dem Rest. Die Flugzeit spricht niemand.
const D = 'transport/';
const ziffern = (st, pkt) => [...pkt].map(c => `${D}${st}_z${c}.ogg`);
const MUSTER = [
  [/Hier Adler 1-1, NH90 im Anflug auf das Dach des Safehouse\. Wir bringen euch zum Pkt (\d+)/, m => ['p_anflug_a', m[1], 'p_anflug_b']],
  [/Adler 1-1: Auf dem Dach gelandet/, () => ['p_dach']],
  [/Adler 1-1: Erster Mann an Bord/, () => ['p_erster']],
  [/Adler 1-1: Abflug! Wir bringen euch zum Pkt (\d+)/, m => ['p_abflug_a', m[1], 'p_abflug_b']],
  [/Adler 1-1: Wir halten, Seil ist draußen/, () => ['p_seil']],
  [/Adler 1-1: Alle draußen, wir drehen ab/, () => ['p_alle']],
  [/Adler 1-1: Gelandet beim Pkt (\d+)/, m => ['p_ziel_a', m[1], 'p_ziel_b']],
  [/Adler 1-1: Niemand an Bord/, () => ['p_leer']],
  [/Hier Kranich 2, Transport-Lkw auf dem Weg zum Safehouse\. Wir bringen euch zum Pkt (\d+)/, m => ['k_anfahrt_a', m[1], 'k_anfahrt_b']],
  [/Kranich 2: Erster Mann aufgesessen/, () => ['k_erster']],
  [/Kranich 2: Wir sind getroffen/, () => ['k_getroffen']],
  [/Kranich 2: Stehen vor dem Haupteingang/, () => ['k_da']],
  [/Kranich 2: Abfahrt! Wir bringen euch zum Pkt (\d+)/, m => ['k_abfahrt_a', m[1], 'k_abfahrt_b']],
  [/Kranich 2: Niemand aufgesessen/, () => ['k_leer']],
  [/Kranich 2: Wir sind beim Pkt (\d+)/, m => ['k_ziel_a', m[1], 'k_ziel_b']],
];
// 25.12. LVL3 Kertsch: A400M „Atlas 5-4“ (a_*, Pilotenstimme), Trupps des A400M (t_*) und Frachter (s_*, beide Fahrerstimme). Gesprochen wird teils kürzer
// als der Text (Mannzahl der Trupps, Fahrzeugverlust beim Niederlage-Funk, Ort bei Abbruch und Verlust). Quellen: zombi3d-quellen/stimmen/transport/kertsch.
const LADUNG = ['Maschinenraum', 'Laderaum', 'Vorschiff'];
const TRUPP = 'Trupp (Adler|Biber|Dachs|Falke)', klein = n => n.toLowerCase();
const STEHT = /(?:Haus bei Pkt \d+ ist in unserer Hand|(?:Der Stützpunkt|Der Verbandsplatz) bei Pkt \d+ steht|Die Drohnenrampe bei Pkt \d+ ist einsatzbereit)/;
const VERLOREN = { 'Der Stützpunkt': 'biber', 'Der Verbandsplatz': 'dachs', 'Die Drohnenrampe': 'falke' };
MUSTER.push(
  [/Hier Atlas 5-4, A400M im Anflug auf die Wiese beim Pkt (\d+)/, m => ['a_anflug_wiese_a', m[1], 'a_anflug_b']],
  [/Hier Atlas 5-4, A400M im Anflug auf den Landestreifen beim Pkt (\d+)/, m => ['a_anflug_streifen_a', m[1], 'a_anflug_b']],
  [/Hier Atlas 5-4, noch eine halbe Minute bis zur Landung beim Pkt (\d+)\. Zuerst rollt der (\S+)/, m => ['a_einflug_a', m[1], m[2] === 'Puma' ? 'a_einflug_puma_b' : 'a_einflug_b']],
  [/Atlas 5-4: Gelandet beim Pkt (\d+)\. Rampe ist unten – (\d+) Mann/, m => ['a_gelandet_a', m[1], m[2] === '16' || m[2] === '8' ? `a_gelandet_${m[2]}_b` : 'a_gelandet_b']],
  [/Hier Atlas 5-4\. Feindpanzer an der Landebahn beim Pkt (\d+)/, m => ['a_warte_a', m[1], 'a_warte_b']],   // 25.12. server/landebahn.mjs
  [/Hier Atlas 5-4\. Auf der Landebahn liegt ein Wrack/, () => ['a_neben']],
  [/Atlas 5-4: Die Bahn ist nicht frei, wir starten durch/, () => ['a_durch']],
  [/Trupp Luchs, Panzerabwehr: Feindpanzer beim Pkt (\d+)/, m => ['t_luchs_a', m[1], 't_luchs_b']],
  [/Trupp Luchs: Der Feindpanzer ist zerstört/, () => ['t_luchs_frei']],
  [/Achtung, wir sprengen das Wrack auf der Landebahn/, () => ['t_spreng']],
  [/Atlas 5-4: Rampe zu/, () => ['a_zu']],
  [/Atlas 5-4: Treffer am Triebwerk/, () => ['a_treffer']],
  [/Atlas 5-4: Raketenstart/, () => ['a_rakete']],
  [new RegExp(`${TRUPP}, \\d+ Mann und ein Puma sind gelandet\\..*?Pkt (\\d+)`), m => [`t_${klein(m[1])}_land_a`, m[2], `t_${klein(m[1])}_land_b`]],
  [new RegExp(`${TRUPP}: Sind bei Pkt (\\d+), wir bauen auf`), m => [`t_${klein(m[1])}_da_a`, m[2], 't_aufbau_b']],
  [new RegExp(`${TRUPP}: (?=${STEHT.source}).*?Pkt (\\d+)`), m => [`t_${klein(m[1])}_da_a`, m[2], `t_${klein(m[1])}_steht_b`]],
  [new RegExp(`${TRUPP}: Kommen nicht durch`), m => [`t_${klein(m[1])}_abbruch`]],
  [new RegExp(`${TRUPP} meldet sich nicht mehr`), m => [`t_${klein(m[1])}_still`]],
  [/Trupp Adler: Der Sturm auf das Haus/, () => ['t_adler_sturm']],
  [/Trupp Adler: Am Haus bei Pkt \d+ ist kein Durchkommen/, () => ['t_adler_dicht']],
  [/Trupp Adler: Das Haus bei Pkt \d+ ist verloren/, () => ['t_adler_verloren']],
  [/(Der Stützpunkt|Der Verbandsplatz|Die Drohnenrampe) bei Pkt \d+ ist verloren\. Der Feind/, m => [`t_${VERLOREN[m[1]]}_ueberrannt`]],
  [/Der Frachter macht die Leinen los in (\d+):(\d\d) min/, m => { const s = 60 * m[1] + Number(m[2]); return [[600, 300, 120, 60, 30].includes(s) ? `s_leinen_${s}` : 's_leinen']; }],
  [/Sprengladung im Bereich (\S+) sitzt, ([12]) von 3/, m => [LADUNG.includes(m[1]) ? `s_ladung${LADUNG.indexOf(m[1])}_${m[2]}` : null]],
  [/Alle Ladungen sind scharf.*?ihr habt (\d+) Sekunden/, m => [m[1] === '40' ? 's_scharf_40' : 's_scharf']],
  [/Der Rumpf ist aufgerissen/, () => ['s_rumpf']],
  [/Sieg! Der Frachter liegt auf Grund/, () => ['s_versenkt']],
  [/Das Schiff ist ausgelaufen, der Feind ist über See entkommen/, () => ['s_ausgelaufen']],
);
const SPRECHER = /Adler 1-1|Kranich 2|Atlas 5-4|Trupp |Frachter|Sprengladung|Alle Ladungen|Das Schiff|Landebahn|ist verloren\. Der Feind/;
const ZIFFERN = { p: 'p', k: 'k', a: 'p', t: 'k', s: 'k' };   // wessen Ziffern (Pilot oder Fahrer) zu welchem Baustein gehören
// Dateien (relativ zu toene/) für diesen Funktext oder null
export function transportTeile(text) {
  if (typeof text !== 'string' || !SPRECHER.test(text)) return null;
  for (const [re, f] of MUSTER) {
    const m = re.exec(text); if (!m) continue;
    const teile = f(m); if (teile.includes(null)) return null;
    const st = ZIFFERN[teile[0][0]];
    return teile.flatMap(t => (/^\d+$/.test(t) ? ziffern(st, t) : [`${D}${t}.ogg`]));
  }
  return null;
}
