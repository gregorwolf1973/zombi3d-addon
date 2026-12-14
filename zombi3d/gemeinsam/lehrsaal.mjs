// Ausbildung 3a (Plan zombi3d-quellen/plan-ausbildung-schritt3.md): Lehrsaal am Schießstand und Abzeichen.
// Lehrsaal: an der Tafel je Bereich und Stufe eine Prüfung aus den Spielfragen (Wiki-Seite krisenvorsorge:spielfragen, Spalten Bereich/Stufe):
// LEHRSAAL.fragen Fragen (gibt es weniger, alle vorhandenen), LEHRSAAL.noetig richtig = bestanden; unter LEHRSAAL.mindest Fragen bleibt die Prüfung gesperrt.
// Abzeichen (Farbe 0 keins, 1 Bronze, 2 Silber, 3 Gold, 4 Meisterschütze) je Bereich EH / Schießen / Lehrsaal, im Spieler-Schema gepackt (Feld abz).
export const LEHRSAAL = Object.freeze({ fragen: 10, noetig: 0.8, mindest: 8, reichweite: 4 });
export const LS_LAGE = Object.freeze({ e: -15, q: -6 });   // m vor der Startreihe und quer (zwischen Erster Hilfe q 18 und Schießlehrer q −27)
export const LS_BEREICHE = Object.freeze([
  { id: 'vorsorge', name: 'Vorsorge' }, { id: 'schutz', name: 'Schutz bei Gefahr' }, { id: 'eh', name: 'Erste Hilfe' },
  { id: 'brand', name: 'Brand und ABC' }, { id: 'fuehren', name: 'Führen und Recht' }, { id: 'draussen', name: 'Draußen überleben' },
]);
const NAME_ID = new Map(LS_BEREICHE.map(b => [b.name.toLowerCase(), b.id]));
export const bereichId = name => NAME_ID.get(String(name ?? '').trim().toLowerCase()) ?? null;
export const pruefKey = (id, stufe) => id + stufe;   // Schlüssel in ausbildung.json (ls: { vorsorge1: … })
export const ABZ_STUFEN = Object.freeze(['', 'Bronze', 'Silber', 'Gold', 'Meisterschütze']);
export const ABZ_FARBE = Object.freeze(['', '#c98a4b', '#d7dbe0', '#e6c14a', '#e6c14a']);
export const LS_ABZ = Object.freeze([3, 6]);   // Lehrsaal: Bronze ab 3 bestandenen Prüfungen, Silber ab 6, Gold mit allen offenen

const welt = (m, ux, uz) => (e, q) => ({ x: m.x + ux * e + uz * q, z: m.z + uz * e - ux * q });
// Tafel mit zwei Bankreihen davor; frei(x, z, r) wie bei den anderen Stationen
export function lsAufstellung(m, ux, uz, frei) {
  const W = welt(m, ux, uz);
  for (const de of [0, -4, 4, -8]) for (const dq of [0, 4, -4, 8]) {
    const e = LS_LAGE.e + de, q = LS_LAGE.q + dq, t = W(e, q);
    const tafel = { ...t, w: Math.atan2(ux, uz) };   // Vorderseite zeigt die Bahn hinauf, die Bänke stehen davor (Richtung Bahn)
    const baenke = [W(e + 2.6, q - 1.2), W(e + 2.6, q + 1.2), W(e + 4.2, q - 1.2), W(e + 4.2, q + 1.2)].map(b => ({ ...b, w: tafel.w }));
    if (frei(t.x, t.z, 0.8) && baenke.every(b => frei(b.x, b.z, 0.9))) return { tafel, baenke };
  }
  return null;
}

// Angebot: alle Bereiche/Stufen mit Zahl der Fragen; bestanden(key) → Ergebnis oder null
export function lsAngebot(fragen, bestanden = () => null) {
  const n = new Map();
  for (const f of fragen ?? []) { const id = bereichId(f.bereich); if (id && f.stufe) { const k = pruefKey(id, f.stufe); n.set(k, (n.get(k) ?? 0) + 1); } }
  const liste = [];
  for (const b of LS_BEREICHE) for (let s = 1; s <= 4; s++) {
    const k = pruefKey(b.id, s), anzahl = n.get(k) ?? 0; if (!anzahl) continue;
    liste.push({ key: k, id: b.id, name: b.name, stufe: s, anzahl, fragen: Math.min(anzahl, LEHRSAAL.fragen), frei: anzahl >= LEHRSAAL.mindest, bestanden: bestanden(k) });
  }
  return liste;
}
export const noetig = n => Math.ceil(n * LEHRSAAL.noetig - 1e-9);

// Prüfung: zufällige Auswahl, Antworten gemischt (mischen(f) → { antworten, richtigIndex })
export function lsPruefungNeu(fragen, id, stufe, mischen, zufall = Math.random) {
  const pool = (fragen ?? []).filter(f => bereichId(f.bereich) === id && f.stufe === stufe);
  if (pool.length < LEHRSAAL.mindest) return null;
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(zufall() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const liste = pool.slice(0, LEHRSAAL.fragen).map(f => ({ f, ...mischen(f) }));
  return { key: pruefKey(id, stufe), id, stufe, name: LS_BEREICHE.find(b => b.id === id)?.name ?? id, liste, nr: 0, richtig: 0, letzte: null, ende: null, start: Date.now() };
}
// Antwort i auf die aktuelle Frage; danach zeigt letzte das Ergebnis, weiter() geht zur nächsten
export function lsAntworten(p, i) {
  if (!p || p.ende || p.letzte) return false;
  const q = p.liste[p.nr]; const ok = i === q.richtigIndex;
  if (ok) p.richtig++;
  p.letzte = { gewaehlt: i, korrekt: q.richtigIndex, ok, seite: q.f.seite || '' };
  return true;
}
export function lsWeiter(p) {
  if (!p || p.ende || !p.letzte) return false;
  p.letzte = null; p.nr++;
  if (p.nr >= p.liste.length) { const n = p.liste.length; p.ende = { richtig: p.richtig, n, noetig: noetig(n), bestanden: p.richtig >= noetig(n), zeit: Math.round((Date.now() - p.start) / 1000), fehler: n - p.richtig }; }
  return true;
}
export function lsAusgabe(p) {
  if (!p) return null;
  const q = p.liste[p.nr];
  return { name: p.name, stufe: p.stufe, nr: p.nr, n: p.liste.length, richtig: p.richtig, noetig: noetig(p.liste.length), ende: p.ende,
    frage: p.ende ? null : { thema: q.f.thema, text: q.f.frage, antworten: q.antworten }, letzte: p.letzte };
}

// Abzeichen packen: eh 0–3 (Bit 0–1), Schießen 0–4 (Bit 2–4), Lehrsaal 0–3 (Bit 5–6), ABC 0–3 (Bit 7–8, 4a; Schemafeld seit 12.12. uint16)
export const abzPacken = ({ eh = 0, schiessen = 0, ls = 0, abc = 0, pza = 0 }) => (eh & 3) | ((schiessen & 7) << 2) | ((ls & 3) << 5) | ((abc & 3) << 7) | ((pza & 3) << 9);
export const abzLesen = v => ({ eh: v & 3, schiessen: (v >> 2) & 7, ls: (v >> 5) & 3, abc: (v >> 7) & 3, pza: (v >> 9) & 3 });
// aus den Stufen: EH-Stufe 1 = Bürger (ohne Abzeichen), 2–4 = Bronze–Gold; Schießen 1–4 direkt; Lehrsaal nach Zahl der bestandenen Prüfungen
export function abzeichen(ehStufe, schiessStufe, lsBestanden, lsOffen, abcStufe = 0, pzaStufe = 0) {
  const ls = lsBestanden <= 0 ? 0 : lsOffen > 0 && lsBestanden >= lsOffen ? 3 : lsBestanden >= LS_ABZ[1] ? 2 : lsBestanden >= LS_ABZ[0] ? 1 : 0;
  return { eh: Math.max(0, Math.min(3, ehStufe - 1)), schiessen: Math.max(0, Math.min(4, schiessStufe)), ls, abc: Math.max(0, Math.min(3, abcStufe - 1)), pza: Math.max(0, Math.min(3, pzaStufe - 1)) };   // ABC wie EH: Stufe 1 ohne Abzeichen
}
