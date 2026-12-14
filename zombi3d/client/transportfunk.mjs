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
// Dateien (relativ zu toene/) für diesen Funktext oder null
export function transportTeile(text) {
  if (typeof text !== 'string' || !(text.includes('Adler 1-1') || text.includes('Kranich 2'))) return null;
  for (const [re, f] of MUSTER) {
    const m = re.exec(text); if (!m) continue;
    const st = f(m)[0][0];   // 'p' oder 'k'
    return f(m).flatMap(t => (/^\d+$/.test(t) ? ziffern(st, t) : [`${D}${t}.ogg`]));
  }
  return null;
}
