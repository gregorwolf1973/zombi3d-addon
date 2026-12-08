// 0.99.20 Hausecken sichern (Gregor: „Kein Soldat rennt im Gefecht um eine Hausecke, hinter der Feind lauern könnte. Er stellt sich mit dem Rücken an die Hauswand
// und schaut schnell über seine Schulter hinter die Ecke, schnell zurück. Hat er nichts gesehen, guckt er nochmal etwas länger, erst dann geht er um die Ecke.“)
// Für beide Seiten gleich (fair): Spieler-Bots (server/botweg.mjs geheZu) und Soldaten der KI (server/gegner_ki.mjs vor). Nur im Gefecht, nur ohne Feindkontakt und
// nur beim freien Gehen (Folgen, Marsch, Geräusch nachgehen …), nie auf der Flucht oder im Sprung zur Deckung.
// Ablauf je Ecke: hin (Warteplatz S an der Wand, ECKE.zurueck m vor der Ecke) → an (kurz stehen, Rücken zur Wand) → guck1 (Schritt hinaus zum Guckplatz Q, knapp
// hinter der Ecke, Blick die verdeckte Wand entlang, ECKE.guck1 s) → zurueck (wieder S, ECKE.pause s) → guck2 (Q, ECKE.guck2 s) → fertig. Wer am Guckplatz steht,
// sieht und wird gesehen: Die Sichtprüfungen beider Seiten laufen unverändert weiter, Feindkontakt bricht das Sichern ab (das entscheidet der Aufrufer).
// Eine gesicherte Ecke (je Seite) gilt ECKE.gesichert s; steht schon ein Kamerad hinter der Ecke, geht man ohne Halt weiter.
export const ECKE = { vor: 7, wandWeit: 5, wand: 0.45, zurueck: 0.8, raus: 0.3, warte: 0.4, guck1: 0.6, pause: 1.0, guck2: 1.6, gesichert: 20, max: 12, hinMax: 5, freund: 14, ziel: 30 };

const dot = (a, b) => a.x * b.x + a.z * b.z;
const sub = (a, b) => ({ x: a.x - b.x, z: a.z - b.z });
const einheit = (v) => { const l = Math.hypot(v.x, v.z) || 1; return { x: v.x / l, z: v.z / l }; };
const ab = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const winkel = v => Math.atan2(v.x, v.z);

// Liegt eine Ecke voraus, um die der Weg führt und hinter die man nicht sieht? P = Standort, voraus = Punkte des Weges (nächster Wegpunkt, Pfad, Ziel).
// Liefert die Ecke mit Warteplatz S, Guckplatz Q und den Blickrichtungen, sonst null.
export function eckeVoraus(k, P, voraus, eb = 0) {
  if (eb || !k.eckenBei) return null;
  let best = null;
  for (const e of k.eckenBei(P.x, P.z, ECKE.vor + 1)) {
    // beide Lesarten: Wand a = Wand, an der er entlanggeht (er steht davor), Wand b = die verdeckte Seite hinter der Ecke
    for (const [pa, na, pb, nb] of [[e.p0, e.n0, e.p2, e.n2], [e.p2, e.n2, e.p0, e.n0]]) {
      const C = e.c, rel = sub(P, C), vorA = dot(rel, na), hinterB = dot(rel, nb);
      if (vorA < 0.1 || vorA > ECKE.wandWeit || hinterB > -0.05) continue;   // nicht an dieser Wand oder schon um die Ecke
      const ua = einheit(sub(C, pa)), tb = einheit(sub(pb, C));
      const bisEcke = dot(sub(C, P), ua); if (bisEcke < -0.3 || bisEcke > ECKE.vor) continue;
      if (!voraus.some(T => T && dot(sub(T, C), nb) > 0.5 && ab(T, C) < ECKE.ziel)) continue;   // der Weg führt nicht um diese Ecke
      const H = { x: C.x + nb.x * 1.5 + tb.x * 4, z: C.z + nb.z * 1.5 + tb.z * 4 };
      if (k.strahl(P.x, P.z, H.x, H.z, 0) >= 1) continue;   // er sieht schon hinter die Ecke
      const S = { x: C.x - ua.x * ECKE.zurueck + na.x * ECKE.wand, z: C.z - ua.z * ECKE.zurueck + na.z * ECKE.wand };
      const Q = { x: C.x + na.x * ECKE.wand + nb.x * ECKE.raus, z: C.z + na.z * ECKE.wand + nb.z * ECKE.raus };
      if (k.blockiert(S.x, S.z, 0.3, 0) || k.blockiert(Q.x, Q.z, 0.3, 0)) continue;
      const d = ab(P, C); if (best && d >= best.d) continue;
      best = { key: e.key, d, C, S, Q, nb, blickWand: winkel(einheit({ x: na.x * 0.5 + ua.x, z: na.z * 0.5 + ua.z })), blickGuck: winkel(einheit({ x: tb.x + nb.x * 0.6, z: tb.z + nb.z * 0.6 })) };
    }
  }
  return best;
}

// Gesicherte Ecken je Welt (an der Kollision, beide Seiten teilen sie) und Seite (gilt ECKE.gesichert s)
const gesichertListe = k => (k.eckenGesichert ??= new Map());
export function gesichert(k, key, seite, jetzt) { const g = gesichertListe(k).get(key); return !!g && jetzt - (g[seite] ?? -1e9) < ECKE.gesichert; }
export function merken(k, key, seite, jetzt) { const L = gesichertListe(k); const g = L.get(key) ?? {}; g[seite] = jetzt; L.set(key, g); if (L.size > 500) L.clear(); }
// steht schon ein Kamerad (Position aus `freunde`) hinter der Ecke?
const freundDahinter = (E, freunde) => (typeof freunde === 'function' ? freunde() : freunde).some(f => f && dot(sub(f, E.C), E.nb) > 0.5 && ab(f, E.C) < ECKE.freund);

// Ein Schritt. k = Kollision der Welt, h = Merkplatz des Zustands (Bot: b, Soldat: z.s), P = Standort, voraus = Wegpunkte, jetzt = Zeit (s, beide Seiten raum.zombies.zeit),
// seite, freunde = Positionen der eigenen Seite (Liste oder Funktion, nur bei einer neuen Ecke gebraucht).
// Rückgabe null (normal weitergehen) oder { ziel: Punkt|null (null = stehen), blick, gedanke, phase }
export function eckeSchritt(k, h, P, voraus, jetzt, seite, freunde = []) {
  let E = h.ecke;
  if (E && jetzt - (E.zuletzt ?? jetzt) > 0.5) h.ecke = E = null;   // zwischendurch etwas anderes getan (Sprung in Deckung …): Ecke neu beurteilen
  if (E && (jetzt - E.start > ECKE.max || (E.phase === 'hin' && jetzt - E.start > ECKE.hinMax))) { merken(k, E.key, seite, jetzt); h.ecke = E = null; return null; }   // hängt: Ecke aufgeben
  if (!E) {
    if ((h.eckePruef ?? -1) > jetzt) return null;
    h.eckePruef = jetzt + 0.3;   // Suche höchstens ~3×/s
    const neu = eckeVoraus(k, P, voraus, P.ebene ?? 0);
    if (!neu || gesichert(k, neu.key, seite, jetzt) || freundDahinter(neu, freunde)) return null;
    E = h.ecke = { ...neu, phase: 'hin', start: jetzt, seit: jetzt };
  }
  E.zuletzt = jetzt;
  const weiter = (phase) => { E.phase = phase; E.seit = jetzt; E.da = null; };
  // angekommen auf 0,18 m; wer nach 1,5 s knapp davor hängt (Vorsprung, Fallrohr), gilt auch als da
  const hinUndWarten = (punkt, blick, dauer, gedanke, naechste, blickWeg = blick) => {
    if (!E.da) { const r = ab(P, punkt); if (r > 0.18 && !(jetzt - E.seit > 1.5 && r < 0.7)) return { ziel: punkt, blick: blickWeg, gedanke, phase: E.phase }; E.da = jetzt; }
    if (jetzt - E.da < dauer) return { ziel: null, blick, gedanke, phase: E.phase };
    weiter(naechste); return eckeSchritt(k, h, P, voraus, jetzt, seite, freunde);
  };
  switch (E.phase) {
    case 'hin': return hinUndWarten(E.S, E.blickWand, ECKE.warte, 'zur Hausecke', 'guck1', null);
    case 'guck1': return hinUndWarten(E.Q, E.blickGuck, ECKE.guck1, 'späht um die Ecke', 'zurueck');
    case 'zurueck': return hinUndWarten(E.S, E.blickWand, ECKE.pause, 'an der Ecke – wartet', 'guck2');
    case 'guck2': return hinUndWarten(E.Q, E.blickGuck, ECKE.guck2, 'späht länger um die Ecke', 'fertig');
    default: merken(k, E.key, seite, jetzt); h.ecke = null; return null;   // fertig: weitergehen
  }
}
// Abbruch (Feindkontakt, Flucht, anderes Ziel)
export function eckeAbbrechen(h) { h.ecke = null; }
