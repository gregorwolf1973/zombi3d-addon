// Ausbildung 3d „Schießlehrer-Station“ am Schießstand (12.12.2026, Plan zombi3d-quellen/plan-ausbildung-schritt3.md): Hauptfeldwebel Brandl erklärt in
// sieben Lektionen, was die Schießmechanik (3b) und die Tarnung (3c) wirklich tun, danach je eine kurze Übung, die der Server prüft, und drei Fragen.
// Texte (gesprochen und Untertitel): client/schiesslehrer/lektionen.json (Sonnet-Entwurf, von Opus gegengelesen); Stimme client/toene/schiess/ (Chatterbox).
// Klappscheiben auf der Bahn (100–400 m): Treffer über die echte Flugbahn (gemeinsam/ballistik.mjs kugelVersatz, wie gemeinsam/schuss.mjs kugelSchuss).
// Ohne three.js, damit Server und Tests dasselbe rechnen.
import { kugelVersatz, KUGEL } from './ballistik.mjs';

export const SL = Object.freeze({ reichweite: 4, nahScheibe: 25, umklapp: 2.5, fragenZahl: 3, prueffragen: 0 });
export const SL_LAGE = Object.freeze({ e: -11, q: -27 });   // m vor der Startreihe (e) und quer (q < 0: rechts; Erste Hilfe links, q 18)
// Klappscheibe: grüne Figur (Kopf und Rumpf) 0,5 m breit, 0,75 m hoch, Mitte 0,55 m über dem Boden (unten ein Erdwall)
export const SCHEIBE = Object.freeze({ b: 0.5, h: 0.75, mitte: 0.55, quer: -8 });
// 12.12. Gregor: „Die Entfernungen sind zu groß, auf 200 m sieht man nur noch schemenhaft“: 50–200 m für MG und Gewehr, 300/400 m bleiben für das Zielfernrohr
export const SCHEIBEN_AB = [50, 100, 150, 200, 300, 400];
// 12.12. Gregor: „Es können mehrere Menschen gleichzeitig da sein … genug Scheiben“: drei Bahnen nebeneinander, je vor einem Liegeplatz auf dem Schützenhügel
// (q < 0: rechts; Bahn 1 links).
// 12.12. Gregor: „Ich liege auf Bahn 1 und sehe nur 3 oder 4 Scheiben, die dahinter sind verdeckt“ – vorher standen sie nur ±0,45 m versetzt: ein fester Versatz in Metern
// wird mit der Entfernung ein immer kleinerer Winkel, so lagen 300 m hinter 150 m und 400 m hinter 200 m, dazu die 1,25 m breiten Kugelfänge. Jetzt hat jede Scheibe
// (samt Sockel, Erdwall, Kugelfang: höchstens AUFBAU_BREIT m) vom Liegeplatz ihren eigenen Blickwinkel: 400 m in der Mitte, nach außen immer näher, abwechselnd
// links/rechts, 0,3 Strich Luft dazwischen (VERSATZ: m links der Bahnmitte, aus den Winkeln gerechnet; tests/schiesslehrer prüft, dass sich nichts überdeckt).
// 13.12. Gregor: „Bahn 2+3 weg. Bahn 1, Ziele … desto weiter weg, desto weiter links“: eine Bahn mitten auf dem Schützenhügel (HUEGEL.q), die Scheiben rücken
// mit der Entfernung nach links (50 m 2,5 m rechts der Mitte … 400 m 4,4 m links); vom Liegeplatz hat trotzdem jede ihren eigenen Blickwinkel (≥ 0,6 Strich Luft).
export const BAHNEN = Object.freeze([{ nr: 1, q: -8 }]);   // links davon die Zielpanzer (q 0 … 24), rechts die Entfernungstafeln
export const AUFBAU_BREIT = 0.9;
// 14.12. Gregor: „50 m ganz rechts, 100 m bischen weiter links und so weiter, so, dass ich im Liegen immer alle Scheiben sehe und die Schilder rechts daneben“:
// ein Fächer nach Blickwinkel vom Liegeplatz (Grad, + = rechts der Bahnmitte): 400 m auf der Bahnmitte … 50 m 17,5° rechts, zusammen gut 20° (im Liegen alle im Bild).
// Rechts neben jeder Scheibe ihr Entfernungsschild (client/schiesslehrer.mjs SCHILD_X, 2,4 × 1,2 m wie bisher). VERSATZ: m links der Bahnmitte (rechts negativ).
export const WINKEL = Object.freeze({ 400: -0.5, 300: 2.5, 200: 6, 150: 9.5, 100: 13.5, 50: 17.5 });
import { HUEGEL } from './standbuehne.mjs';
export const VERSATZ = Object.freeze(Object.fromEntries(Object.entries(WINKEL).map(([ab, g]) => [ab, -Math.round((ab - HUEGEL.e) * Math.tan(g * Math.PI / 180) * 10) / 10])));
export const SCHILD = Object.freeze({ x: 2.2, b: 2.4, h: 1.2, unten: 1.2 });   // Mitte m rechts der Scheibe (lokal +x), Breite, Höhe, Unterkante
export const bahnQ = nr => (BAHNEN.find(b => b.nr === nr) ?? BAHNEN[1]).q;
// Bahn für einen neuen Schützen: die am wenigsten belegte (belegt = Liste der Bahnnummern der anderen), bei Gleichstand die kleinste Nummer
export function bahnWaehlen(belegt) { const n = nr => belegt.filter(b => b === nr).length; return BAHNEN.map(b => b.nr).sort((a, b) => n(a) - n(b) || a - b)[0]; }
// Sockel unter einer Scheibe (Erdwall), damit sie vom Schützenhügel aus im Liegen ganz zu sehen ist: Sichtlinie vom Auge zur Unterkante über das Gelände
// (boden = gelaende.terrainAn, auge = { x, z, y }) mit SICHT_LUFT Abstand. Höchstens SOCKEL_MAX m; Scheiben ohne nötigen Sockel bleiben bei 0.
export const SICHT_LUFT = 0.15, SOCKEL_MAX = 2;
export function scheibeSockel(s, auge, boden) {
  const dx = s.x - auge.x, dz = s.z - auge.z, d = Math.hypot(dx, dz); if (!(d > 10)) return 0;
  const unten = boden(s.x, s.z) + SCHEIBE.mitte - SCHEIBE.h / 2;
  let r = 0;
  for (let a = 8; a < d - 3; a += 2) {
    const t = a / d, g = boden(auge.x + dx * t, auge.z + dz * t) + SICHT_LUFT;   // Sichtlinie bei t: auge.y + (unten + r − auge.y)·t ≥ g
    r = Math.max(r, (g - auge.y) / t + auge.y - unten);
  }
  return Math.round(Math.min(SOCKEL_MAX, Math.max(0, r)) * 100) / 100;
}
// 12.12. Gregor: „Ich finde die 100-m-Bahn nicht … entferne einen Großteil der Büsche … das 100-m-Ziel ist im Liegen nicht sichtbar“: im Stand keine Büsche auf der Bahn
// (von … bis m ab der Startreihe, halb m beiderseits der Mittellinie – dort fahren auch die Zielpanzer), auf den ersten `maehen` m kein Gras (Blick im Liegen)
import { grabenAbstand } from './graben.mjs';
const GRABEN_FREI = 3.5;   // m um die Mittellinie des Übungsgrabens
export const BAHN_FREI = Object.freeze({ von: -4, bis: 420, halb: 30, rechts: 40, maehen: 40 });   // 12.12. halb 25 → 30: Zielpanzer der drei Schützen bis q 24; 14.12. rechts bis q −40 (Scheibenfächer samt Schildern bis q −37)
// 12.12. auch rund um den Übungsgraben (gemeinsam/graben.mjs): keine Büsche, kein Gras, keine liegenden Stämme
// 13.12. Gregor „Baumstümpfe im Weg“: in diesem breiteren Streifen um die Bahn bleibt von gefällten Bäumen kein Stumpf (server/schiessstand.mjs, client/spiel.mjs)
export const STUMPF_FREI = Object.freeze({ halb: 80, nach: 30 });
export function ohneStumpf(m, ux, uz, x, z) { const dx = x - m.x, dz = z - m.z, e = dx * ux + dz * uz, q = dx * uz - dz * ux; return (e >= BAHN_FREI.von - 10 && e <= BAHN_FREI.bis + STUMPF_FREI.nach && Math.abs(q) <= STUMPF_FREI.halb) || aufBahn(m, ux, uz, x, z); }
export function aufBahn(m, ux, uz, x, z, bis = BAHN_FREI.bis) { const dx = x - m.x, dz = z - m.z, e = dx * ux + dz * uz, q = dx * uz - dz * ux; return (e >= BAHN_FREI.von && e <= bis && q <= BAHN_FREI.halb && q >= -BAHN_FREI.rechts) || grabenAbstand(e, q) < GRABEN_FREI; }

// Übungen je Lektion (Texte in lektionen.json); der Server zählt Schüsse und Treffer bzw. prüft Lage und Bewegung
export const UEBUNGEN = Object.freeze({
  anschlag: { art: 'schiessen', waffen: ['mg3', 'pkm', 'mg5'], liegen: true, scheiben: [100], schuss: 10, treffer: 5 },
  atmung: { art: 'schiessen', waffen: ['scharf'], liegen: true, scheiben: [200], schuss: 5, treffer: 3 },
  zielfernrohr: { art: 'schiessen', waffen: ['scharf'], scheiben: [300, 400], schuss: 5, treffer: 2, wind: 6 },
  deckung: { art: 'deckung', zeit: 40, zeigen: 4 },          // erst schießt der Lehrer durch den Busch (zeigen s), dann hinter die Sandsäcke legen
  tarnen: { art: 'wechsel', weit: 5, zeit: 10, versuche: 3 },
  bewegen: { art: 'spruenge', anzahl: 3, maxAuf: 5, minWeg: 3, zeit: 120 },
  haeuserkampf: null,
});
export const LEKTIONEN = Object.keys(UEBUNGEN);

const welt = (m, ux, uz) => (e, q) => ({ x: m.x + ux * e + uz * q, z: m.z + uz * e - ux * q });
// Aufstellung der Station rechts hinter der Startreihe: Tafel, Platz des Lehrers, Sandsackstellung (Deckung, Sprünge), Busch mit Nahscheibe 25 m dahinter.
// frei(x, z, r): Platz ohne Hindernis. Ergebnis oder null
export function slAufstellung(m, ux, uz, frei) {
  const W = welt(m, ux, uz), wBahn = Math.atan2(ux, uz);
  for (const de of [0, -4, 4, -8, 8]) for (const dq of [0, -4, 4, -8]) {
    const e = SL_LAGE.e + de, q = SL_LAGE.q + dq;
    const t = W(e, q), tafel = { ...t, w: Math.atan2(m.x - t.x, m.z - t.z) };
    const sand = { ...W(e + 6, q - 1), w: wBahn }, liegen = { ...W(e + 3.9, q - 1), blick: wBahn };   // hinter den Sandsäcken liegen, Blick die Bahn hinauf
    const busch = W(e + 6 + 12, q - 1), nah = { ...W(e + 6 + SL.nahScheibe, q - 1), w: wBahn };
    const fx = Math.sin(tafel.w), fz = Math.cos(tafel.w), lehrer = { x: t.x + fx * 1.0 + fz * 1.4, z: t.z + fz * 1.0 - fx * 1.4 };   // neben der Tafel (wie Jan), nicht davor
    const ok = frei(tafel.x, tafel.z, 0.6) && frei(sand.x, sand.z, 1.4) && frei(liegen.x, liegen.z, 0.6) && frei(busch.x, busch.z, 1.2) && frei(nah.x, nah.z, 0.6) && frei(lehrer.x, lehrer.z, 0.5);
    if (ok) return { tafel, sand, liegen, busch, nah, lehrer };
  }
  return null;
}
// Klappscheiben: je Bahn und Entfernung eine (die Zielpanzer stehen links davon). schild: rechts daneben steht die Entfernungstafel
export function scheibenAufstellung(m, ux, uz) {
  const W = welt(m, ux, uz), w = Math.atan2(-ux, -uz);   // Vorderseite zum Schützen
  return BAHNEN.flatMap((b, k) => SCHEIBEN_AB.map((e, i) => ({ id: k * SCHEIBEN_AB.length + i, ab: e, bahn: b.nr, ...W(e, b.q + (VERSATZ[e] ?? 0)), versatz: VERSATZ[e] ?? 0, w, schild: b.nr === BAHNEN.length, stufe: i })));
}

// Wo fliegt die Kugel durch die Ebene der Scheibe? sa = { o, d, auge } wie gemeinsam/schuss.mjs (d: Abgangsrichtung), art (KUGEL) und wind [x, z] oder null.
// sch = { x, z, w, y (Mitte über NN) }. → { t (m entlang d), dx (rechts +), dy (oben +) } relativ zur Scheibenmitte, oder null (fliegt nicht hin)
export function durchScheibe(sch, sa, art, wind) {
  const { o, d, auge } = sa, n = [-Math.sin(sch.w), 0, -Math.cos(sch.w)];   // Normale weg vom Schützen
  const dn = d[0] * n[0] + d[2] * n[2]; if (dn <= 0.2) return null;
  const t0 = Math.max(0, (auge[0] - o[0]) * d[0] + (auge[1] - o[1]) * d[1] + (auge[2] - o[2]) * d[2]);
  const kugel = !!(wind && KUGEL[art]);
  const punkt = t => { const v = kugel ? kugelVersatz(art, Math.max(0, t - t0), d, wind) : [0, 0, 0]; return [o[0] + d[0] * t + v[0], o[1] + d[1] * t + v[1], o[2] + d[2] * t + v[2]]; };
  let t = ((sch.x - o[0]) * n[0] + (sch.z - o[2]) * n[2]) / dn;
  for (let i = 0; i < 2; i++) { const p = punkt(t); t -= ((p[0] - sch.x) * n[0] + (p[2] - sch.z) * n[2]) / dn; }
  if (!(t > 0)) return null;
  const p = punkt(t), rx = -n[2], rz = n[0];   // rechts aus Sicht des Schützen
  return { t, dx: (p[0] - sch.x) * rx + (p[2] - sch.z) * rz, dy: p[1] - sch.y };
}
export const scheibeGetroffen = q => !!q && Math.abs(q.dx) <= SCHEIBE.b / 2 && Math.abs(q.dy) <= SCHEIBE.h / 2;

// ── Übungsstand je Spieler (vom Server geführt) ─────────────────────────────────────────────────────────────────
// u = { id, phase: 'erklaerung' | 'uebung' | 'fragen' | 'ende', t, schuss, treffer, … }
export function lektionNeu(id) {
  if (!LEKTIONEN.includes(id)) return null;
  return { id, phase: 'erklaerung', t: 0, schuss: 0, treffer: 0, frage: 0, richtig: 0, hinweis: null, bestanden: false };
}
export function uebungStarten(u, zeit) {
  const U = UEBUNGEN[u.id]; if (!U) { u.phase = 'fragen'; return u; }
  Object.assign(u, { phase: 'uebung', t: 0, schuss: 0, treffer: 0, start: zeit, hinweis: null, spruenge: 0, auf: null, wechsel: null, versuche: 0, gezeigt: false });
  return u;
}
// Schuss während der Übung: w = Waffenart, liegt = Figur liegt, scheibe = getroffene Scheibe (ab) oder null
export function uebungSchuss(u, { w, liegt, scheibe, ort, zeit }) {
  if (u.phase !== 'uebung') return u;
  const U = UEBUNGEN[u.id];
  if (U?.art === 'schiessen') {
    if (!U.waffen.includes(w)) { u.hinweis = 'waffe'; return u; }
    if (U.liegen && !liegt) { u.hinweis = 'liegen'; return u; }
    u.schuss++; if (scheibe != null && U.scheiben.includes(scheibe)) u.treffer++;
    u.hinweis = null;
    if (u.treffer >= U.treffer) bestehen(u);
    else if (u.schuss >= U.schuss) { u.phase = 'nochmal'; }
  } else if (U?.art === 'wechsel') {
    if (!u.wechsel) { u.wechsel = { x: ort.x, z: ort.z, t: zeit }; u.versuche++; }
  }
  return u;
}
function bestehen(u) { u.phase = 'fragen'; u.bestanden = true; u.frage = 0; u.richtig = 0; }
// Jede Sekunde bzw. jeden Takt: l = Lauf { x, z, anim }, platz = Aufstellung, zeit = Spielzeit (s)
export function uebungSchritt(u, l, platz, zeit, dt) {
  if (u.phase !== 'uebung') return u;
  const U = UEBUNGEN[u.id]; u.t += dt;
  const liegt = l.anim === 'liegen' || l.anim === 'kriechen';
  if (U.art === 'deckung') {
    if (u.t >= U.zeigen) u.gezeigt = true;
    if (u.gezeigt && liegt && platz?.liegen && Math.hypot(l.x - platz.liegen.x, l.z - platz.liegen.z) <= 1.3) bestehen(u);
    else if (u.t > U.zeit) u.phase = 'nochmal';
  } else if (U.art === 'wechsel' && u.wechsel) {
    const weg = Math.hypot(l.x - u.wechsel.x, l.z - u.wechsel.z);
    if (weg >= U.weit) bestehen(u);
    else if (zeit - u.wechsel.t > U.zeit) { u.wechsel = null; if (u.versuche >= U.versuche) u.phase = 'nochmal'; else u.hinweis = 'langsam'; }
  } else if (U.art === 'spruenge') {
    if (!liegt) {
      u.auf ??= { t: zeit, x: l.x, z: l.z, war: u.lagWeg };
      if (zeit - u.auf.t > U.maxAuf) { u.hinweis = 'lange'; u.zulange = true; }
    } else {
      if (u.auf) {
        const weg = Math.hypot(l.x - u.auf.x, l.z - u.auf.z);
        if (!u.zulange && weg >= U.minWeg) u.spruenge++;
        u.auf = null; u.zulange = false;
      }
      u.lagWeg = true;
      if (u.spruenge >= U.anzahl) bestehen(u);
    }
    if (u.t > U.zeit) u.phase = 'nochmal';
  }
  return u;
}
// Antwort auf Frage u.frage (Index der Antwort); fragen = Liste aus lektionen.json
export function antworten(u, wahl, fragen) {
  if (u.phase !== 'fragen') return null;
  const f = fragen?.[u.frage]; if (!f) return null;
  const ok = Number(wahl) === f.richtig; if (ok) u.richtig++;
  u.frage++; u.letzte = { ok, richtig: f.richtig };
  if (u.frage >= Math.min(SL.fragenZahl, fragen.length)) { u.phase = 'ende'; u.fragenOk = u.richtig >= Math.min(SL.fragenZahl, fragen.length) - 1; }
  return ok;
}
// Ausgabe an den Client (klein halten)
export function lektionAusgabe(u) {
  const U = UEBUNGEN[u.id];
  return { id: u.id, phase: u.phase, schuss: u.schuss, treffer: u.treffer, soll: U?.treffer ?? null, von: U?.schuss ?? null, spruenge: u.spruenge ?? 0, frage: u.frage, richtig: u.richtig,
    letzte: u.letzte ?? null, hinweis: u.hinweis, t: Math.round(u.t), bestanden: u.bestanden, fragenOk: u.fragenOk ?? null, gezeigt: !!u.gezeigt, wechsel: !!u.wechsel };
}

// ── Prüfung: unbemerkt an einen Beobachtungsposten heranpirschen, dann zehn Schuss auf die Klappscheiben (Schützenschnur-Wertung des Spiels) ─────
// Der Posten schaut hin und her (Sichtkegel ±kegel°, schwenkt ±schwenk° um die Richtung zum Start, eine Runde in periode s) und sieht als Übungsposten
// nur sichtF der Sichtweite eines Soldaten (server/gegner_ki.mjs sichtweite mit Tarnung): Liegend still im Gras bemerkt er einen erst unter etwa 29 m –
// wer sich nur bewegt, während er wegschaut, kommt bis auf ziel m heran. warn: ab dem 1,6-Fachen der Entfernung zeigt das Auge, dass er herschaut.
export const PRUEF = Object.freeze({ weg: 120, ziel: 30, kegel: 30, schwenk: 60, periode: 12, sichtF: 0.5, warn: 1.6, zeit: 420, schuss: 10, stufen: [5, 7, 9, 10], weit: 300, waffen: ['gewehr', 'ak', 'scharf', 'g28', 'mg3', 'mg5', 'pkm'] });
const rad = g => g * Math.PI / 180, winkelDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
// Posten: hinter der Feuerlinie (weg von der Schussbahn), PRUEF.weg m von der Tafel. Gewählt wird die Richtung mit dem meisten Gras/Waldboden auf dem Weg
// (bodenArt(x, z) → 'gras' | 'wald' | …, gemeinsam/boden.mjs) und ohne Haus in 30 m um den Posten (12.12.: die erste Wahl lag zwischen Häusern)
export function postenAufstellung(sl, ux, uz, frei, bodenArt = () => 'gras', haus = () => false) {
  let best = null;
  for (const g of [0, 15, -15, 30, -30, 45, -45]) {
    const a = Math.PI + g * Math.PI / 180, l = Math.cos(a), q = Math.sin(a), dx = ux * l + uz * q, dz = uz * l - ux * q;   // (längs, quer) → Welt
    const x = sl.tafel.x + dx * PRUEF.weg, z = sl.tafel.z + dz * PRUEF.weg; if (!frei(x, z, 0.6)) continue;
    let gras = 0, n = 0, haeuser = 0;
    for (let s = 10; s <= PRUEF.weg; s += 10) { n++; const b = bodenArt(sl.tafel.x + dx * s, sl.tafel.z + dz * s); if (b === 'gras' || b === 'wald') gras++; }
    for (let r = 0; r <= 30; r += 10) for (let j = 0; j < 8; j++) if (haus(x + Math.sin(j * Math.PI / 4) * r, z + Math.cos(j * Math.PI / 4) * r)) haeuser++;
    let strasse = 0; for (let r = 0; r <= 8; r += 4) for (let j = 0; j < 8; j++) { const b = bodenArt(x + Math.sin(j * Math.PI / 4) * r, z + Math.cos(j * Math.PI / 4) * r); if (b !== 'gras' && b !== 'wald') strasse++; }   // nicht auf oder an der Straße
    const wert = gras / n - haeuser * 0.2 - strasse * 0.1 - Math.abs(g) / 900;
    if (!best || wert > best.wert) best = { x, z, grund: Math.atan2(-dx, -dz), wert };
  }
  return best ? { x: best.x, z: best.z, grund: best.grund } : null;
}
export const postenBlick = (posten, t) => posten.grund + rad(PRUEF.schwenk) * Math.sin(t / PRUEF.periode * Math.PI * 2);
export function pruefungNeu() { return { id: 'pruefung', phase: 'pirsch', t: 0, schuss: 0, treffer: 0, weit: 0, schaut: false, blick: 0, abstand: null, stufe: 0 }; }
// je Takt in der Pirsch: l = Lauf, posten, sicht = Sichtweite des Postens auf l (m, schon mit sichtF), frei = Sichtlinie frei
export function pirschSchritt(u, l, posten, sicht, frei, dt) {
  if (u.phase !== 'pirsch') return u;
  u.t += dt; u.blick = postenBlick(posten, u.t);
  const d = Math.hypot(l.x - posten.x, l.z - posten.z), imKegel = Math.abs(winkelDiff(Math.atan2(l.x - posten.x, l.z - posten.z), u.blick)) <= rad(PRUEF.kegel);
  u.abstand = Math.round(d); u.schaut = imKegel && frei && d < sicht * PRUEF.warn;
  if (imKegel && frei && d < sicht) { u.phase = 'gesehen'; return u; }
  if (d <= PRUEF.ziel) { u.phase = 'schiessen'; u.t = 0; return u; }
  if (u.t > PRUEF.zeit) u.phase = 'gesehen';
  return u;
}
export function pruefSchuss(u, { w, scheibe }) {
  if (u.phase !== 'schiessen' || !PRUEF.waffen.includes(w)) return u;
  u.schuss++; if (scheibe != null && scheibe >= 100) { u.treffer++; if (scheibe >= PRUEF.weit) u.weit++; }
  if (u.schuss >= PRUEF.schuss) { u.phase = 'ende'; u.stufe = pruefStufe(u.treffer, u.weit); }
  return u;
}
// Stufe 1–4 (Bronze, Silber, Gold, Meisterschütze); 4 nur mit 10 Treffern, davon mindestens drei auf 300 m oder weiter
export function pruefStufe(treffer, weit) { const S = PRUEF.stufen; return treffer >= S[3] && weit >= 3 ? 4 : treffer >= S[2] ? 3 : treffer >= S[1] ? 2 : treffer >= S[0] ? 1 : 0; }
export const pruefAusgabe = u => ({ id: 'pruefung', phase: u.phase, schuss: u.schuss, treffer: u.treffer, weit: u.weit, von: PRUEF.schuss, schaut: u.schaut, blick: Math.round(u.blick * 100) / 100, abstand: u.abstand, stufe: u.stufe, t: Math.round(u.t) });
