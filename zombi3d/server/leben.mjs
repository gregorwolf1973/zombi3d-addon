// Spieler-Leben (serverseitig): Schaden, am Boden, Wiederbeleben (E halten ≤ 2 m, 4 s → 30 % LP, nur mit großem Medikit, das dabei verbraucht wird), Neustart am Safehouse.
// Nach Ablauf der Zeit (0.26.0) entscheiden Menschen selbst (Frage: neu starten oder warten, ohne Zwang); Bots, Vertretungen und getrennte Figuren starten von selbst neu.
// Regeln aus der Aufgabe M1 (Vorbild 2D: `liegtAmBoden`, `aufhelfen` – dort 40 px/3 s; hier 2 m/4 s).
// Alle Zeiten laufen als Sekunden-Zähler in `Lauf` (spieler.mjs), damit Tests mit festem dt arbeiten können.
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import { AUFSTEHEN_DAUER, SPIELER_LP, HELFEN_REICHWEITE, HELFEN_DAUER, HELFEN_LP, WIEDERBELEBEN_MIT, UNTEN_MAX, ALLE_UNTEN, SCHUTZ_NEU, SCHUTZ_BELEBT, FRAGE } from '../gemeinsam/regeln.mjs';
import { wirkung } from '../gemeinsam/faehigkeiten.mjs';

// Schaden an einem Spieler; true, wenn er dadurch zu Boden geht. Während der Schutzzeit (Neustart/Wiederbeleben) passiert nichts.
export function schadenSpieler(lauf, menge) {
  if (lauf.unten || lauf.schutzT > 0 || menge <= 0) return false;
  lauf.lp = Math.max(0, lauf.lp - menge);
  if (lauf.lp > 0) return false;
  zuBoden(lauf);
  return true;
}
// Die Figur geht zu Boden (0 Leben, Ansteckung): normaler Ablauf mit Wiederbeleben bzw. Neustart. Die Infektion ist damit „abgehandelt“ (Medikit hilft dagegen nicht).
export function zuBoden(lauf) {
  lauf.lp = 0; lauf.unten = true; lauf.untenSek = 0; lauf.hilfe = 0; lauf.anim = 'stehen'; lauf.queue.length = 0; lauf.infekt = 0; lauf.infektF = 1;
}

// 0.84.1 an Ort und Stelle wieder auf die Beine (Wiederbeleben; Unverwundbar einschalten, während man liegt)
export function aufstehenLassen(lauf, lp = SPIELER_LP) {
  Object.assign(lauf, { unten: false, untenSek: 0, hilfe: 0, frage: FRAGE.keine, rest: 0, lp, schutzT: SCHUTZ_BELEBT, anim: 'stehen', aufT: AUFSTEHEN_DAUER });
}

export function neustartSpieler(lauf, platz) {
  Object.assign(lauf, { x: platz.x, z: platz.z, blick: platz.blick, lp: SPIELER_LP, durst: 100, hunger: 100, unten: false, untenSek: 0, frage: FRAGE.keine, ebene: 0, hilfe: 0, infekt: 0, infektF: 1, schutzT: SCHUTZ_NEU, anim: 'stehen', treffT: 0, aufT: 0, kniet: false, hingelegt: false, drohne: null, drohnen: undefined });
}

// 0.98.1 Gregor: Bots dürfen das große Medikit des Liegenden nehmen und ihn damit aufheben (zuerst seines, sonst ihr eigenes); Menschen brauchen ein eigenes
export const botHelfer = h => !!(h.bot || h.afkBot);
export const belebenMit = (helfer, liegender) => helfer.inv.zaehle(WIEDERBELEBEN_MIT) > 0 || (botHelfer(helfer) && liegender.inv.zaehle(WIEDERBELEBEN_MIT) > 0);
// Wird gefragt, wer da liegt? Menschen, die selbst spielen. Bots, Vertretungen (abwesend) und getrennte Figuren starten ohne Frage neu.
export const wirdGefragt = l => !l.bot && !l.afkBot && !l.verwaist;

// Ein Schritt für alle Spieler. laeufe: Map id → Lauf; team: { alle } (Zähler „alle am Boden“); neustart(id, lauf) setzt zurück (Rückgabe: Bündel oder null).
// Liefert Ereignisse [{ art: 'belebt'|'neustart'|'frage', id, helfer?, buendel? }].
export function lebenSchritt(laeufe, dt, team, neustart) {
  const ereignisse = [];
  for (const l of laeufe.values()) { l.schutzT -= dt; l.klingT -= dt; l.schlagT -= dt; l.helfenT -= dt; l.treffT -= dt; l.aufT -= dt; l.kniet = false; if (l.unten) l.untenSek += dt; }
  for (const [id, u] of laeufe) {
    if (!u.unten) continue;
    const [hid, helfer] = [...laeufe].find(([, h]) => h !== u && !h.unten && h.helfenT > 0 && belebenMit(h, u) && Math.hypot(h.x - u.x, h.z - u.z) <= HELFEN_REICHWEITE) ?? [];
    if (helfer) helfer.kniet = true;   // Helfer kniet (Clip knien)
    u.hilfe = helfer ? Math.min(1, u.hilfe + dt * wirkung.heilen(helfer.st) * (1 + vt(helfer.vt, 'eh', 'beleben')) / HELFEN_DAUER) : Math.max(0, u.hilfe - dt / 2);
    if (u.hilfe >= 1) {
      (botHelfer(helfer) && u.inv.zaehle(WIEDERBELEBEN_MIT) > 0 ? u : helfer).inv.entferne(WIEDERBELEBEN_MIT, 1);   // Bot: erst das Medikit des Liegenden
      aufstehenLassen(u, Math.round(SPIELER_LP * HELFEN_LP));
      ereignisse.push({ art: 'belebt', id, helfer: hid });
    }
  }
  const alle = laeufe.size > 0 && [...laeufe.values()].every(l => l.unten);
  team.alle = alle ? team.alle + dt : 0;
  for (const [id, l] of laeufe) {
    if (!l.unten) { l.frage = FRAGE.keine; l.rest = 0; continue; }
    if (team.alle >= ALLE_UNTEN || l.untenSek >= UNTEN_MAX) {
      if (!wirdGefragt(l)) { const buendel = neustart(id, l); ereignisse.push({ art: 'neustart', id, buendel: buendel ? 1 : 0 }); }
      else if (!l.frage) { l.frage = FRAGE.offen; ereignisse.push({ art: 'frage', id }); }
    }
    l.rest = l.unten && !(l.frage && wirdGefragt(l)) ? Math.max(0, Math.ceil(Math.min(UNTEN_MAX - l.untenSek, alle ? ALLE_UNTEN - team.alle : Infinity))) : 0;   // s bis zur Frage bzw. zum Neustart
  }
  if (alle && [...laeufe.values()].every(l => !l.unten)) team.alle = 0;
  return ereignisse;
}

// Spieler stoßen einander ab (Kreise je 0,4 m), aber nie in Wände; wer am Boden liegt, wird nicht geschoben
export function spielerTrennen(laeufe, kollision, r = 0.4) {
  const l = [...laeufe.values()].filter(x => !x.unten);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i], b = l[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d >= 2 * r) continue;
    const ux = d < 1e-4 ? 1 : dx / d, uz = d < 1e-4 ? 0 : dz / d, s = (2 * r - d) / 2;
    [a.x, a.z] = kollision.bewege(a.x, a.z, a.x - ux * s, a.z - uz * s, undefined, a.ebene ?? 0);
    [b.x, b.z] = kollision.bewege(b.x, b.z, b.x + ux * s, b.z + uz * s, undefined, b.ebene ?? 0);
    for (const p of [a, b]) if (kollision.ebeneNach) p.ebene = kollision.ebeneNach(p.x, p.z, p.ebene ?? 0);
  }
}
