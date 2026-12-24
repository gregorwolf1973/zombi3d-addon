// Stimmen (0.51.9, Gregor): kurze Rufe von Soldaten und Menschen – Ton + Text über dem Kopf. Aufnahmen client/toene/stimme_<id>_<stimme>.ogg, einmalig erzeugt mit
// Piper (MIT) und den Stimmen Thorsten, Thorsten emotional (wütend) und Kerstin (alle CC0); Bauskript und Satzliste: zombi3d-quellen/piper/bau.py, saetze.json.
// Netz: 'sag' [Satz-Nr., Stimme-Nr., x cm, z cm] (Server → Spieler in Hörweite); Satz-Nr. = Index in SAETZE, Stimme-Nr. = Index in STIMMEN.
export const STIMMEN = ['soldat', 'm', 'w', 'eigen_m', 'eigen_w'];
export const FRAUEN = ['w'];   // 0.84.3 Frauenstimme (Google über freetts.com, Gregors Wahl); weitere Stimmen hier anhängen (und hinten an STIMMEN)
// 0.56.0 Eigene Aufnahmen der Soldaten (nicht im Repo, Asset-Ordner toene/eigen_<Satz>_<m|w>.mp3; liegen welche da, rufen die Wachen nur noch damit)
export const SAETZE = Object.freeze([
  { id: 'halt', text: 'Halt!', art: 'soldat' }, { id: 'stopp', text: 'Stopp!', art: 'soldat' }, { id: 'stehen', text: 'Stehen bleiben!', art: 'soldat' },
  { id: 'weiter', text: 'Keinen Schritt weiter!', art: 'soldat' }, { id: 'feuer', text: 'Feuer frei!', art: 'soldat' }, { id: 'kontakt', text: 'Kontakt! Zombies!', art: 'soldat' },
  { id: 'hilfe', text: 'Hilfe!', art: 'hilfe' }, { id: 'hilfebitte', text: 'Hilfe! Bitte helft mir!', art: 'hilfe' }, { id: 'hierher', text: 'Hilfe! Hier drüben!', art: 'hilfe' },
  { id: 'bleib', text: 'Bitte bleib da!', art: 'bleib' }, { id: 'allein', text: 'Lass mich nicht allein!', art: 'bleib' }, { id: 'warte', text: 'Warte auf mich!', art: 'bleib' },
  { id: 'langsam', text: 'Nicht so schnell!', art: 'bleib' },
  // nur mit eigener Aufnahme (neue Sätze hinten anhängen: das Netz überträgt die Nummer)
  { id: 'bewegung', text: 'Keine Bewegung!', art: 'soldat', nurEigen: true }, { id: 'feuer2', text: 'Feuer!', art: 'soldat', nurEigen: true }, { id: 'gesindel', text: 'Dreckiges Gesindel!', art: 'soldat', nurEigen: true },
  { id: 'kontaktkurz', text: 'Kontakt!', art: 'soldat', nurEigen: true }, { id: 'zombies', text: 'Zombies!', art: 'soldat', nurEigen: true },
  // 23.12. Bewohner, die sich im Haus verstecken (server/bewohner.mjs)
  { id: 'nichtschiessen', text: 'Nicht schießen! Bitte, nicht schießen!', art: 'zivil' }, { id: 'wohnehier', text: 'Ich wohne hier! Ich tu euch nichts.', art: 'zivil' }, { id: 'vorbei', text: 'Ist es vorbei? Sind sie weg?', art: 'zivil' },
  { id: 'bleibeunten', text: 'Ich bleibe hier unten, bis es ruhig ist.', art: 'zivil' }, { id: 'passtauf', text: 'Passt auf euch auf da draußen!', art: 'zivil' },
]);
// 0.63.0: die weiblichen Computerstimmen für „Hilfe!“ sind gelöscht – Frauen rufen mit der Aufnahme (Ton `hilferuf`) und schreien beim Wegrennen (`menschSchrei`)
export const STIMME_DATEIEN = SAETZE.filter(s => !s.nurEigen).flatMap(s => (s.art === 'soldat' ? ['soldat'] : ['m', ...FRAUEN]).map(st => `stimme_${s.id}_${st}.ogg`));

// Eine lange Aufnahme in einzelne Rufe zerlegen: [[Beginn, Dauer] s] – getrennt, wo es mindestens `pause` s leise ist
export function abschnitte(werte, rate, { schwelle = 0.04, pause = 0.12, kurz = 0.25, lang = 2.2 } = {}) {
  const n = Math.max(1, Math.round(rate * 0.02)), laut = [];
  let spitze = 0; for (let i = 0; i < werte.length; i += n) { let m = 0; for (let k = i; k < Math.min(werte.length, i + n); k++) m = Math.max(m, Math.abs(werte[k])); laut.push(m); spitze = Math.max(spitze, m); }
  const aus = []; let ab = -1, still = 0;
  const ende = bis => { if (ab >= 0) { const d = (bis - ab) * n / rate; if (d >= kurz) aus.push([+(ab * n / rate).toFixed(3), +Math.min(lang, d).toFixed(3)]); } ab = -1; };
  laut.forEach((m, i) => { if (m > schwelle * spitze) { if (ab < 0) ab = i; still = 0; } else if (ab >= 0 && ++still * n / rate >= pause) ende(i - still + 1); });
  ende(laut.length - still);
  return aus;
}
export const stimmeDatei = (satz, stimme) => (STIMMEN[stimme]?.startsWith('eigen_') ? `${STIMMEN[stimme].replace('eigen', 'eigen_' + SAETZE[satz]?.id)}.mp3` : `stimme_${SAETZE[satz]?.id}_${STIMMEN[stimme]}.ogg`);
// Eigene Aufnahmen unter den Dateinamen im Asset-Ordner: [[Satz-Nr., Stimme-Nr.], …]
export function eigeneRufe(dateien) {
  return (dateien ?? []).flatMap(d => { const m = /^eigen_([a-z0-9]+)_(m|w)\.mp3$/.exec(d), s = m ? SAETZE.findIndex(t => t.id === m[1]) : -1; return s >= 0 ? [[s, STIMMEN.indexOf('eigen_' + m[2])]] : []; });
}
// zufälliger Satz einer Art (rnd: 0..1)
export function satzWaehlen(art, rnd) { const l = SAETZE.map((s, i) => [s, i]).filter(([s]) => s.art === art && !s.nurEigen); return l[Math.floor(rnd() * l.length)]?.[1] ?? 0; }
// 0.99.42 Gefechtsrufe (Paket A): wer eine Handgranate wirft, ruft „Handgranate!“, wer nahe am Einschlag steht, kurz darauf „Deckung!“ (beide Seiten, auf Englisch
// „Grenade!“ / „Take cover!“). Netz: 'ruf' [Ruf-Nr., x cm, z cm, Verzug ms]; Aufnahmen client/toene/stimme_<id>_soldat.ogg (gemeinsam/toene.mjs RUF_DATEIEN)
export const RUFE = Object.freeze([{ id: 'handgranate', text: 'Handgranate!' }, { id: 'deckung', text: 'Deckung!' }]);
export const RUF = { weite: 80, deckungUm: 11, verzug: [350, 650] };   // m Hörweite; m um den Einschlag; ms bis „Deckung!“
export const rufDatei = nr => `stimme_${RUFE[nr]?.id}_soldat.ogg`;
export const STIMME_WEITE = { soldat: 90, hilfe: 70, bleib: 50, zivil: 14 };   // m: so weit hört man den Ruf
