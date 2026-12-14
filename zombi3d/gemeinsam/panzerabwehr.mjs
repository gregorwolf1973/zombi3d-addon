// Station „Panzerabwehr“ bei Brandl (12.12. Gregor: „Erkläre Visiermarken PZF 3, RPG und Schießtraining“): Erklärung der Marken im Zielfernrohr
// (client/visier.mjs), dann Schießen auf einen Übungspanzer in vier Stufen. Reine Logik ohne Raum (Server: server/panzerabwehr.mjs, Tests: tests/panzerabwehr.test.mjs).
// Stufe 1 Entfernung angesagt · 2 Entfernung schätzen (wechselt nach jedem Treffer) · 3 Vorhalten (fährt quer) · 4 RPG-7, Panzer rollt an.
export const PZA_STUFEN = [
  { stufe: 1, waffe: 'panzerfaust', schuss: 3, treffer: 2, abstand: [200], haltung: 'frontal' },
  { stufe: 2, waffe: 'panzerfaust', schuss: 4, treffer: 3, abstand: [200, 300, 400], haltung: 'frontal', wechsel: true, verdeckt: true },
  { stufe: 3, waffe: 'panzerfaust', schuss: 4, treffer: 2, abstand: [200], haltung: 'quer', tempo: 5.6 },   // 5,6 m/s = 20 km/h → zwei Kreuze
  { stufe: 4, waffe: 'rpg7', schuss: 3, treffer: 2, abstand: [400], haltung: 'anfahrt', durch: 100 },
];
export const PZA_ANZAHL = PZA_STUFEN.length;
export const pzaStufe = n => PZA_STUFEN.find(s => s.stufe === n) ?? null;
export const pzaFrei = (stufe, beste) => stufe >= 1 && stufe <= PZA_ANZAHL && stufe <= beste + 1;

// phase: 'erklaerung' → 'drill' → 'bestanden' | 'nochmal'
export function pzaNeu(stufe) {
  const S = pzaStufe(Math.round(Number(stufe))); if (!S) return null;
  return { stufe: S.stufe, phase: 'erklaerung', schuss: 0, treffer: 0, abstand: null, fehler: null, letzter: null };
}
export function pzaStarten(u) { Object.assign(u, { phase: 'drill', schuss: 0, treffer: 0, fehler: null, letzter: null, abstand: null }); return u; }

// nächstes Ziel: { abstand, haltung, tempo }; in Stufe 2 nie zweimal dieselbe Entfernung hintereinander
export function pzaZiel(u, rnd = Math.random) {
  const S = pzaStufe(u.stufe), frei = S.abstand.length > 1 ? S.abstand.filter(a => a !== u.abstand) : S.abstand;
  u.abstand = frei[Math.floor(rnd() * frei.length) % frei.length];
  return { abstand: u.abstand, haltung: S.haltung, tempo: S.tempo ?? null };
}

// Fehlschuss einordnen. laengs: Einschlag minus Zielmitte entlang der Schusslinie (m, negativ = davor; Infinity = kein Einschlag),
// quer: seitlicher Abstand zur Hülle (m, + rechts, 0 = innerhalb der Breite), halbTief: halbe Tiefe des Ziels entlang der Schusslinie,
// fahrt: seitliche Geschwindigkeit des Ziels (m/s, + nach rechts)
export function pzaFehlerArt({ laengs = 0, quer = 0, halbTief = 2, fahrt = 0 }) {
  const lang = laengs > halbTief, kurz = laengs < -halbTief;
  if (Math.abs(fahrt) > 0.5 && Math.abs(quer) > 0.3) return Math.sign(quer) === Math.sign(fahrt) ? 'vorn' : 'hinten';
  if (kurz) return 'kurz';
  if (lang) return 'weit';
  return 'daneben';
}

// ein Schuss der Übung ist eingeschlagen → 'treffer' | 'fehler' (u.fehler = Art); danach evtl. Phase 'bestanden' bzw. 'nochmal'
export function pzaSchuss(u, ok, art = 'daneben') {
  if (u.phase !== 'drill') return null;
  const S = pzaStufe(u.stufe); u.schuss++;
  if (ok) u.treffer++; else u.fehler = art;
  u.letzter = ok ? 'treffer' : art;
  if (u.treffer >= S.treffer) u.phase = 'bestanden';
  else if (S.treffer - u.treffer > S.schuss - u.schuss) u.phase = 'nochmal';   // nicht mehr zu schaffen
  return ok ? 'treffer' : 'fehler';
}
// Stufe 4: der Panzer ist zu nah heran
export function pzaDurch(u) { if (u.phase !== 'drill') return false; u.phase = 'nochmal'; u.fehler = 'durch'; u.letzter = 'durch'; return true; }

// was der Client bekommt (in Stufe 2 ohne Entfernung)
export function pzaAusgabe(u) {
  const S = pzaStufe(u.stufe);
  return { stufe: u.stufe, phase: u.phase, waffe: S.waffe, schuss: u.schuss, schussMax: S.schuss, treffer: u.treffer, noetig: S.treffer, abstand: S.verdeckt ? null : u.abstand, haltung: S.haltung, fehler: u.fehler, letzter: u.letzter };
}
