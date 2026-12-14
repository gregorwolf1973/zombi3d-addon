// Ausbildung 4a „ABC-Abwehr“ an der Station des Schießlehrers (12.12.2026, Plan zombi3d-quellen/plan-ausbildung-schritt4.md; Gregor: nur als Station,
// Ausbilder Brandl). Vier Stufen, jede ein Drill nach einer kurzen Erklärung; der Server führt ihn (server/abc.mjs), der Client zeigt Auftrag, Maske und Wolke.
// Maske: Taste E bzw. Knopf „Maske“ – aufsetzen dauert ABC.aufsetzen s, ab dem Alarm muss sie nach ABC.grenze s sitzen (Bundeswehr: neun Sekunden).
// Stufe 1 Schutzmaske: dreimal „Gas! Gas! Gas!“ · 2 Alarmzeichen: echte Alarme und andere Rufe gemischt („Deckung!“ → hinlegen, sonst nichts tun)
// 3 Schutz suchen: Maske, dann hinlegen, Maske bis zur Entwarnung aufbehalten · 4 Kampfstoffwolke: quer zum Wind aus der Wolke, nicht mit ihr laufen.
// Ohne three.js: Server und Tests rechnen dasselbe.

export const ABC = Object.freeze({
  grenze: 9, aufsetzen: 4, absetzen: 2, warten: [4, 9], danach: 3, fremdOk: 5, deckungRuf: 3, deckung: 15, entwarnung: [20, 28],
  wolke: { r: 13, start: 45, tempo: [1.5, 3], drin: 10, mitWind: 14, weg: 110 },
});
export const ABC_STUFEN = 4;
export const ABC_ECHT = ['gas', 'abc_alarm', 'sirene'];
export const ABC_FREMD = ['deckung', 'feuer_frei', 'hupe'];
const RUNDEN = [0, 3, 5, 1, 1];

const zufall = (rnd, [a, b]) => a + (b - a) * rnd();
// Rufe der Stufe 2: fünf, darunter mindestens zwei echte Alarme, genau einmal „Deckung!“ und ein weiterer fremder Ruf
export function rufFolge(rnd) {
  const l = [ABC_ECHT[Math.floor(rnd() * 3)], ABC_ECHT[Math.floor(rnd() * 3)], ABC_ECHT[Math.floor(rnd() * 3)], 'deckung', rnd() < 0.5 ? 'feuer_frei' : 'hupe'];
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

// u = Drill eines Spielers. phase: 'erklaerung' → 'drill' → 'bestanden' | 'nochmal' (fehler = Grund)
export function abcNeu(stufe) {
  const s = Math.round(Number(stufe));
  if (!(s >= 1 && s <= ABC_STUFEN)) return null;
  return { id: 'abc', stufe: s, phase: 'erklaerung', runde: 0, runden: RUNDEN[s], maske: 0, maskeT: 0, ruf: null, rufT: 0, warte: 0, fehler: null, t: 0, zeiten: [] };
}
export function abcStarten(u, rnd, l = null, wind = null) {
  Object.assign(u, { phase: 'drill', runde: 0, ruf: null, rufT: 0, fehler: null, t: 0, zeiten: [], warte: zufall(rnd, ABC.warten), liste: u.stufe === 2 ? rufFolge(rnd) : null,
    entwarnung: null, lag: false, sitzt: false, endeT: null, drin: 0, wolke: null, start: l ? { x: l.x, z: l.z } : null });
  if (u.stufe === 4 && l && wind) u.wind = windRichtung(wind);
  return u;
}
// Wind [x, z] in m/s → Einheitsrichtung und Tempo der Wolke (bei Flaute trotzdem ein Lüftchen quer zur Bahn)
export function windRichtung(w) {
  const v = Math.hypot(w[0], w[1]), W = ABC.wolke;
  return { x: v > 0.1 ? w[0] / v : 1, z: v > 0.1 ? w[1] / v : 0, tempo: Math.max(W.tempo[0], Math.min(W.tempo[1], v * 0.5)) };
}
// Taste E: Maske auf- bzw. absetzen (nur ganz auf oder ganz ab umschaltbar)
export function abcMaske(u) {
  if (u.phase !== 'drill') return false;
  if (u.maske === 0) { u.maske = 1; u.maskeT = 0; return true; }
  if (u.maske === 2) { u.maske = 3; u.maskeT = 0; return true; }
  return false;
}
const auf = u => u.maske === 2;
const liegt = l => l.anim === 'liegen' || l.anim === 'kriechen';
function fehlschlag(u, grund) { u.phase = 'nochmal'; u.fehler = grund; }
function naechste(u, rnd) {
  u.runde++; u.ruf = null; u.rufT = 0; u.entwarnung = null; u.sitzt = false;
  if (u.runde >= u.runden) { u.phase = 'bestanden'; return; }
  u.warte = zufall(rnd, ABC.warten);
}

// ein Takt: l = Lauf { x, z, anim }, rnd = Zufall (0–1), dt in s. Liefert ein Ereignis für den Client ('ruf:<id>', 'gut', null)
export function abcSchritt(u, l, rnd, dt) {
  if (u.phase !== 'drill') return null;
  u.t += dt;
  if (u.maske === 1 && (u.maskeT += dt) >= (u.aufsetzen ?? ABC.aufsetzen)) {   // 14.12. u.aufsetzen: kürzer mit ABC-Abzeichen (gemeinsam/vorteile.mjs)
  u.maske = 2; u.maskeT = 0; }
  if (u.maske === 3 && (u.maskeT += dt) >= ABC.absetzen) { u.maske = 0; u.maskeT = 0; }
  if (u.stufe === 4) return wolkeSchritt(u, l, rnd, dt);
  if (!u.ruf) {   // warten auf den nächsten Ruf; die Maske muss vorher ab sein
    if (u.maske !== 0) return null;
    if ((u.warte -= dt) > 0) return null;
    u.ruf = u.stufe === 2 ? u.liste[u.runde] : 'gas'; u.rufT = 0; u.lag = false;
    return 'ruf:' + u.ruf;
  }
  u.rufT += dt;
  const echt = ABC_ECHT.includes(u.ruf);
  if (u.entwarnung != null) {   // Stufe 1/2: Alarm bestanden, nach der Entwarnung die Maske abnehmen (zählt nicht)
    if (u.rufT >= u.entwarnung && u.maske === 0) naechste(u, rnd);
    return u.rufT - dt < u.entwarnung && u.rufT >= u.entwarnung ? 'ruf:entwarnung' : null;
  }
  if (echt) {
    if (auf(u) && !u.sitzt) { u.sitzt = true; u.zeiten.push(Math.round(u.rufT * 10) / 10); }
    if (!u.sitzt && u.rufT > ABC.grenze) { fehlschlag(u, 'zu_langsam'); return null; }
    if (u.stufe === 3) {   // Maske, dann hinlegen; Maske bis zur Entwarnung aufbehalten
      if (u.sitzt && !auf(u)) { fehlschlag(u, 'zu_frueh_ab'); return null; }
      if (liegt(l)) u.lag = true;
      if (!u.lag && u.rufT > ABC.deckung) { fehlschlag(u, 'keine_deckung'); return null; }
      if (u.endeT == null) u.endeT = zufall(rnd, ABC.entwarnung);
      if (u.rufT >= u.endeT) { u.phase = 'bestanden'; return 'ruf:entwarnung'; }
      return null;
    }
    if (u.sitzt) { u.entwarnung = u.rufT + ABC.danach; u.sitzt = false; return 'gut'; }
    return null;
  }
  // fremder Ruf (Stufe 2): keine Maske; bei „Deckung!“ binnen ABC.deckungRuf s hinlegen
  if (u.maske !== 0) { fehlschlag(u, 'falsch_maske'); return null; }
  if (u.ruf === 'deckung' && liegt(l)) u.lag = true;
  if (u.ruf === 'deckung' && !u.lag && u.rufT > ABC.deckungRuf) { fehlschlag(u, 'falsch_deckung'); return null; }
  if (u.rufT >= ABC.fremdOk) { naechste(u, rnd); return 'gut'; }
  return null;
}
// Stufe 4: die Wolke kommt mit dem Wind (Mitte startet ABC.wolke.start m gegen den Wind vor dem Spieler). Bestanden, wenn sie vorbeigezogen ist
// und man nicht zu lange darin stand; wer mit dem Wind davonläuft, fällt durch (sie folgt ihm).
function wolkeSchritt(u, l, rnd, dt) {
  const W = ABC.wolke, R = u.wind ?? { x: 1, z: 0, tempo: 2 };
  if (!u.wolke) {
    if ((u.warte -= dt) > 0) return null;
    u.start = { x: l.x, z: l.z }; u.wolke = { x: l.x - R.x * W.start, z: l.z - R.z * W.start, weg: 0 }; u.ruf = 'gas'; u.rufT = 0;
    return 'ruf:gas';
  }
  u.rufT += dt;
  const w = u.wolke; w.x += R.x * R.tempo * dt; w.z += R.z * R.tempo * dt; w.weg += R.tempo * dt;
  const drin = Math.hypot(l.x - w.x, l.z - w.z) <= W.r;
  if (auf(u) && !u.sitzt) { u.sitzt = true; u.zeiten.push(Math.round(u.rufT * 10) / 10); }
  if ((!u.sitzt && u.rufT > ABC.grenze) || (drin && !auf(u))) { fehlschlag(u, 'zu_langsam'); return null; }
  if (drin) u.drin += dt;
  if (u.drin > W.drin) { fehlschlag(u, 'zu_lange'); return null; }
  const mit = (l.x - u.start.x) * R.x + (l.z - u.start.z) * R.z;   // Weg mit dem Wind
  if (mit > W.mitWind) { fehlschlag(u, 'mit_wind'); return null; }
  const vorbei = ((w.x - l.x) * R.x + (w.z - l.z) * R.z) > W.r + 2;   // Mitte schon jenseits des Spielers
  if (vorbei && !drin && auf(u)) { u.phase = 'bestanden'; return 'ruf:entwarnung'; }
  if (w.weg > W.weg) { if (auf(u) && !drin) { u.phase = 'bestanden'; return 'ruf:entwarnung'; } fehlschlag(u, 'zu_lange'); }
  return null;
}
// Ausgabe an den Client (klein halten)
export const abcAusgabe = u => ({ id: 'abc', stufe: u.stufe, phase: u.phase, runde: u.runde, runden: u.runden, maske: u.maske, ruf: u.ruf, rufT: Math.round(u.rufT * 10) / 10,
  fehler: u.fehler, zeiten: u.zeiten, wolke: u.wolke ? { x: Math.round(u.wolke.x * 10) / 10, z: Math.round(u.wolke.z * 10) / 10, r: ABC.wolke.r } : null,
  wind: u.wind ? { x: Math.round(u.wind.x * 100) / 100, z: Math.round(u.wind.z * 100) / 100 } : null, drin: Math.round(u.drin ?? 0) });
// Stufe frei: die vorige bestanden (beste = höchste bestandene Stufe)
export const abcFrei = (stufe, beste) => stufe >= 1 && stufe <= ABC_STUFEN && stufe <= (beste | 0) + 1;
