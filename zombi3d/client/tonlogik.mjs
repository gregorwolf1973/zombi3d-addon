// Reine Ton-Logik ohne Web Audio (testbar, tests/p5_ton.test.mjs). Vorbild: zombies/client/ton_regeln.mjs + tonlogik.mjs und ton.mjs.

export const STIMMEN_MAX = 16, ZOMBIE_MAX = 10, QUELLE_MAX = 3;   // gleichzeitige Einzeltöne; je Schütze höchstens 3 Schusstöne
export const SCHUSS_MAX_SEK = 0.45, SCHUSS_AUSKLANG = 0.15;      // langer Nachhall wird gekürzt und blendet am Ende weich aus
export const HOERWEITE = 112.5;                                   // m (Vorbild 900 px): ab hier sind Waffen anderer nicht mehr zu hören (außer Schüsse, s. u.)
export const SCHUSS_WEITE = 320, KANONE_WEITE = 900;   // 0.90.1 etwas leiser in der Ferne (Gregor: zu viele Schüsse)
//   // 0.84.0 Gefechtslärm trägt weit (vorher 160/300 m)              // m: Schüsse von Mitspielern, Bots und Turmwaffen tragen weiter und klingen flacher ab
export const FREMD_SCHUSS_MAX = 8;                                // höchstens so viele Stimmen für fremde Schüsse: Zombies bleiben neben einem Feuergefecht hörbar
// Rang einer Stimme: verdrängt wird zuerst der niedrigste Rang, darin die leiseste Stimme
export const RANG = { sonst: 0, schuss: 1, warnung: 2, eigen: 3 };
// Schwelle für den Einsatz (Anteil an der Spitze): Knalle haben einen harten Anschlag (leises Rauschen davor darf weg), alles andere darf leise anschwellen
export const KNALL_TOENE = new Set(['schussPistole', 'schussGewehr', 'schussSchrot', 'kanone', 'bordkanone']);
export const EINSATZ_KNALL = 0.05, EINSATZ_SONST = 0.01, EINSATZ_VORLAUF = 0.005;   // s Vorlauf vor dem ersten lauten Wert

// Räumliche Töne (Panner, Modell „inverse“): bis `ref` m volle Lautstärke, danach ref / (ref + rolloff × (d − ref)). Der Hörer sitzt am Kopf der Figur.
// Zombierufe fallen steil ab, damit nahe deutlich lauter sind als ferne; Warnlaute (Sprungansatz, Kreischer) und alles andere tragen weiter.
export const RAUM_KLANG = { ref: 5, rolloff: 1.4 }, ZOMBIE_KLANG = { ref: 2.5, rolloff: 1.8 };
export const abstandPegel = (d, { ref, rolloff } = RAUM_KLANG) => ref / (ref + rolloff * Math.max(0, d - ref));

// Hordengeräusch: Pegel 0..HORDE_MAX aus den Abständen (m) der bewegten Zombies – mehr als 5 braucht es, die Zahl hebt ihn bis 20, der mittlere Abstand der
// HORDE_NAHE nächsten gewichtet ihn (bis HORDE_VOLL m voll, ab HORDE_FERN m nur noch HORDE_REST). Insgesamt leiser als die Rufe naher Zombies.
export const HORDE_MAX = 0.55, HORDE_NAHE = 5, HORDE_VOLL = 6, HORDE_FERN = 30, HORDE_REST = 0.2;
export function hordenPegel(abstaende) {
  const menge = Math.max(0, Math.min(1, (abstaende.length - 5) / 15)); if (!menge) return 0;
  const nah = [...abstaende].sort((a, b) => a - b).slice(0, HORDE_NAHE), d = nah.reduce((s, a) => s + a, 0) / nah.length;
  return menge * HORDE_MAX * Math.max(HORDE_REST, Math.min(1, 1 - (d - HORDE_VOLL) / (HORDE_FERN - HORDE_VOLL) * (1 - HORDE_REST)));
}

// Töne mit leicht wechselnder Tonhöhe und Abstandsdämpfung wie im 2D-Spiel (Handwaffen; Turmwaffen klingen wie ferne Schüsse, siehe knall in ton.mjs)
export const WAFFEN_TOENE = new Set(['schussPistole', 'schussGewehr', 'schussSchrot', 'schussArmbrust', 'nachladen', 'huelse', 'leer', 'treffer',
  'hiebFaust', 'hiebMesser', 'hiebSchlaeger', 'trefferFaust', 'trefferMesser', 'trefferSchlaeger']);
export const ZOMBIE_TOENE = new Set(['entdeckt', 'angriff', 'stoehnen', 'kriecher', 'zombieTod']);

export const tonhoeheZufall = (r = Math.random()) => 0.94 + r * 0.12;
// 0.95.0 Gregor (spielt ohne Kopfhörer): Entfernung muss man hören – 10 m = 1, 50 m ≈ 0,35, 150 m ≈ 0,12, 300 m ≈ 0,04 (log-log zwischen den Stützpunkten),
// zur Hörweite hin blendet es auf 0 aus (letzte 10 %).
export const ENTFERNUNG = [[10, 1], [50, 0.35], [150, 0.12], [300, 0.04]];
export function entfernungsPegel(d, weite) {
  const P = ENTFERNUNG; let b;
  if (d <= P[0][0]) b = 1;
  else if (d >= P[P.length - 1][0]) b = P[P.length - 1][1] * P[P.length - 1][0] / d;
  else { let i = 1; while (d > P[i][0]) i++; const [d0, v0] = P[i - 1], [d1, v1] = P[i], f = Math.log(d / d0) / Math.log(d1 / d0); b = v0 * (v1 / v0) ** f; }
  return b * Math.max(0, Math.min(1, (weite - d) / (weite * 0.1)));
}
export const fernDaempfung = d => entfernungsPegel(d, HOERWEITE);
export const schussDaempfung = (d, weite = SCHUSS_WEITE) => entfernungsPegel(d, weite);
// 0.95.0 Ton: Lautsprecher oder Kopfhörer. HRTF taugt nur im Kopfhörer; über Lautsprecher trennt „equalpower“ (Pegel nach Winkel, volles Links/Rechts bei 90°) deutlich besser.
export const TON_MODI = ['lautsprecher', 'kopfhoerer'];
export const panModell = modus => (modus === 'kopfhoerer' ? 'HRTF' : 'equalpower');
// Pegel links/rechts (equalpower) für eine Quelle im Winkel zur Blickrichtung (bx, bz) → (dx, dz): -1 links … +1 rechts (Blick = -z, rechts = +x wie in three.js, y oben)
export function lautsprecherPan(bx, bz, dx, dz) {
  const l = Math.hypot(bx, bz) * Math.hypot(dx, dz); if (!(l > 1e-6)) return 0;
  const quer = (bx * dz - bz * dx) / l;   // sin des Winkels, rechts positiv (für Blick (0,-1) und Quelle (1,0) → bx*dz-bz*dx = +1)
  return Math.max(-1, Math.min(1, quer)) || 0;
}
// Stille am Anfang einer Aufnahme: Sekunden bis kurz vor den Einsatz (erster Wert über `anteil` der Spitze, über alle Kanäle). Die Aufnahme selbst bleibt unverändert,
// der Versatz gilt nur beim Abspielen einzelner Töne – Schleifen, Musik und Durchsagen laufen von vorn.
export function einsatzVersatz(kanaele, rate, anteil = EINSATZ_SONST, vorlauf = EINSATZ_VORLAUF) {
  let spitze = 0;
  for (const d of kanaele) for (let i = 0; i < d.length; i++) { const a = d[i] < 0 ? -d[i] : d[i]; if (a > spitze) spitze = a; }
  if (spitze < 1e-4) return 0;   // praktisch stumm: nichts abschneiden
  const schwelle = spitze * anteil; let erst = Infinity;
  for (const d of kanaele) { const ende = Math.min(d.length, erst); for (let i = 0; i < ende; i++) if (d[i] > schwelle || d[i] < -schwelle) { erst = i; break; } }
  return Math.max(0, erst / rate - vorlauf);
}
// Richtung hören: Der Panner (HRTF) trennt links und rechts gut, vorn und hinten kaum – darum klingt, was hinter der Blickrichtung liegt, leicht dumpf.
export const VORN_HZ = 20000, HINTEN_HZ = 4000;
// Grenzfrequenz des Tiefpasses für eine Quelle im Abstand (dx, dz) bei Blickrichtung (bx, bz): vorn und seitlich offen, nach hinten stetig dumpfer
export function hintenFrequenz(bx, bz, dx, dz) {
  const l = Math.hypot(bx, bz) * Math.hypot(dx, dz); if (!(l > 1e-6) || Math.hypot(dx, dz) < 0.5) return VORN_HZ;
  const h = Math.max(0, Math.min(1, -(bx * dx + bz * dz) / l));
  return VORN_HZ * (HINTEN_HZ / VORN_HZ) ** h;
}
// Woher kommt eine Menge (Horde)? Mittlere Richtung von (x, z) zu den Orten { x, z }: { x, z } = Punkt in dieser Richtung im mittleren Abstand (mindestens 4 m),
// anteil = Bündelung 0 (rundum verteilt: kein Ort) … 1 (alle aus einer Richtung). null ohne Orte.
export function schwerpunktRichtung(x, z, orte) {
  let sx = 0, sz = 0, weit = 0, n = 0;
  for (const o of orte) { const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz); if (d < 1e-3) { n++; continue; } sx += dx / d; sz += dz / d; weit += d; n++; }
  if (!n) return null;
  const l = Math.hypot(sx, sz), anteil = Math.min(1, l / n), r = Math.max(4, weit / n);
  return l > 1e-6 ? { x: x + sx / l * r, z: z + sz / l * r, anteil } : { x, z, anteil: 0 };
}
// { ende: s nach Start, ab: Beginn des Ausblendens } oder null (kurz genug)
export const schussKuerzung = dauer => (dauer > SCHUSS_MAX_SEK ? { ab: SCHUSS_MAX_SEK - SCHUSS_AUSKLANG, ende: SCHUSS_MAX_SEK } : null);

// Platz für eine neue Stimme? stimmen: laufende Töne { ende, v, zombie, quelle, eigen, rang } (wird verändert). Rückgabe { ok, verdraengt }.
// prio (eigene Rückmeldungen, Schüsse, Zombie-Tod, Warnlaute) wird nie verworfen und verdrängt notfalls die Stimme mit dem niedrigsten Rang, darin die leiseste:
// eigene vor Warnlauten vor fremden Schüssen vor allem anderen. Fremde Schüsse belegen zusammen höchstens maxFremd Stimmen.
// Hat dieselbe Quelle schon maxQuelle Töne laufen, löst der neue den ältesten ab.
export const rangVon = q => (q.eigen ? RANG.eigen : q.rang ?? RANG.sonst);
export function stimmeZuweisen(stimmen, { jetzt, zombie = false, v, quelle = null, prio = false, eigen = false, rang }, { max = STIMMEN_MAX, maxZombie = ZOMBIE_MAX, maxQuelle = QUELLE_MAX, maxFremd = FREMD_SCHUSS_MAX } = {}) {
  for (let i = stimmen.length - 1; i >= 0; i--) if (stimmen[i].ende <= jetzt) stimmen.splice(i, 1);
  const verdraengt = [], mein = rangVon({ eigen, rang });
  const raus = q => { stimmen.splice(stimmen.indexOf(q), 1); verdraengt.push(q); };
  if (quelle != null) {
    const gleiche = stimmen.filter(q => q.quelle === quelle);
    while (gleiche.length >= maxQuelle) raus(gleiche.shift());   // Liste ist nach Startzeit sortiert: erstes = ältestes
  }
  const leisest = liste => liste.reduce((m, q) => (!m || rangVon(q) < rangVon(m) || (rangVon(q) === rangVon(m) && q.v < m.v) ? q : m), null);
  if (mein === RANG.schuss) {
    const fremde = stimmen.filter(q => rangVon(q) === RANG.schuss);
    if (fremde.length >= maxFremd) { const l = leisest(fremde); if (l.v > v) return { ok: false, verdraengt }; raus(l); }   // leiser als alle laufenden fremden Schüsse: geht im Gefecht unter
  }
  for (const [liste, grenze, nurZombie] of [[() => stimmen, max, false], [() => stimmen.filter(q => q.zombie), maxZombie, true]]) {
    if (nurZombie && !zombie) continue;
    const l0 = liste(); if (l0.length < grenze) continue;
    const l = leisest(l0);
    if (!l || (!prio && (rangVon(l) > mein || (rangVon(l) === mein && l.v >= v)))) return { ok: false, verdraengt };
    raus(l);
  }
  return { ok: true, verdraengt };
}

// Schritte: Ton-Id je Untergrund (gemeinsam/boden.mjs) und Abstimmung der mitgelieferten Aufnahmen (Tonhöhe): Asphalt dumpfer, Fliesen heller,
// Kies = die knirschende Schnee-Aufnahme höher, Waldboden = die Gras-Aufnahme tiefer. Eigene Dateien aus der Verwaltung bleiben unverstimmt.
export const SCHRITT_ID = { asphalt: 'schrittAsphalt', beton: 'schrittBeton', schotter: 'schrittSchotter', gras: 'schrittGras', wald: 'schrittWald', holz: 'schrittHolz' };
export const SCHRITT_KLANG = { schrittAsphalt: 1, schrittBeton: 1, schrittSchotter: 1, schrittGras: 1, schrittWald: 1, schrittHolz: 1 }   // 0.99.73: Gregors Auswahl unverändert in der Tonhöhe   // 9.12.: sanfter (neue Aufnahmen, Tonhöhe kaum ändern);
