// 25.12.2026 Gregor: Bewegungen der Soldaten, „Verwundete ziehen“. Ein Soldat der Bundeswehr, den ein Schuss (nicht Kopf, nicht Sprengwirkung) umwirft, ist nicht immer gleich tot: er liegt
// verwundet auf dem Rücken. Ein Kamerad in der Nähe läuft hin, zieht ihn rückwärts gehend aus der Schusslinie, kniet und verbindet ihn; danach humpelt er mit knapp der halben Kraft weiter.
// Kommt keiner, rappelt er sich nach einer Weile selbst auf. Ein weiterer Treffer tötet ihn wie sonst. Der Gegner schießt nicht auf Verwundete (server/gegner.mjs ziele).
// Zahlen: gemeinsam/soldatentun.mjs VERWUNDET. Darstellung: client/soldatenbewegung.mjs.
import { ZA, ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { VERWUNDET as V, HUMPELN_KI } from '../gemeinsam/soldatentun.mjs';
import { zombieGehen } from './zombie_ki.mjs';

const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const tauglich = (q, w) => q !== w && q.soldat && !q.tot && q.seite === w.seite && !q.verwundet && !q.rettet && !q.stellung && !q.reiter && !q.kletter && !q.puppe && !q.unbewaffnet && !q.traeger && (q.ebene ?? 0) === (w.ebene ?? 0);
// statt zu fallen: verwundet liegen bleiben? (server/zombies.mjs treffer, kurz vor dem Tod); alle = alle Soldaten, von = Ort des Schützen
export function verwunden(z, alle, { schuss, kopf, schaden, von, rnd, kollision = null }) {
  if (!z.soldat || z.seite !== 'bw' || z.verwundet || !schuss || kopf || schaden > V.schadenMax || z.reiter || z.stellung || z.puppe || z.standDenken || z.kletter || (z.ebene ?? 0) !== 0 || z.unbewaffnet) return false;
  let liegen = 0, nah = false; for (const q of alle) { if (q.verwundet && !q.tot) liegen++; else if (!nah && tauglich(q, z) && abst(q, z) < V.kamerad) nah = true; }
  if (!nah || liegen >= V.zugleich || rnd() > V.anteil) return false;
  const mx = z.x - Math.sin(z.blick ?? 0) * V.rueck, mz = z.z - Math.cos(z.blick ?? 0) * V.rueck; if (kollision && (kollision.blockiert(mx, mz, 0.4, 0) || !kollision.sichtfrei(z.x, z.z, mx, mz, 0, 0))) return false;   // hinter ihm eine Wand: kein Platz zum Liegen
  if (z.rettet) { z.rettet.verwundet && (z.rettet.verwundet.retter = null); z.rettet = null; }
  z.verwundet = { t: 0, retter: null, von: von ? { x: von.x, z: von.z } : null, suche: 0.6 }; z.lp = Math.max(1, z.lpMax * 0.08); z.x = mx; z.z = mz; z.ziel = null; z.zuletzt = null; z.laedtT = 0; z.hingelegt = true; z.geduckt = false; z.anim = ZA.stehen; return true;
}
// der Verwundete selbst: liegen, auf einen Kameraden warten
export function verwundetSchritt(z, ctx, dt) {
  const W = z.verwundet; W.t += dt;
  if (W.auf) { z.anim = ZA.stehen; z.hingelegt = false; if ((W.auf -= dt) <= 0) z.verwundet = null; return; }   // steht gerade auf
  z.anim = ZA.stehen; z.hingelegt = true; z.geduckt = false; z.ziel = null; z.s.lag = true;
  if (W.retter && (W.retter.tot || W.retter.verwundet || W.retter.rettet !== z)) W.retter = null;
  if (!W.retter && (W.suche -= dt) <= 0) {
    W.suche = 1; let best = null, bd = V.kamerad * 1.3;
    for (const q of ctx.alle()) if (tauglich(q, z)) { const d = abst(q, z) + (q.s?.druck > 0 ? 6 : 0); if (d < bd) { bd = d; best = q; } }
    if (best) { W.retter = best; best.rettet = z; best.rettung = { phase: 'hin', t: 0 }; }
  }
  if (!W.retter && W.t > V.warten) aufstehen(z, ctx);
}
// er steht dort auf, wo seine Füße liegen (die Figur richtet sich über den Füßen auf)
function aufstehen(z, { rnd, kollision }) {
  z.verwundet.auf = V.auf; z.verwundet.retter = null; [z.x, z.z] = kollision.bewege(z.x, z.z, z.x + Math.sin(z.blick) * V.rueck, z.z + Math.cos(z.blick) * V.rueck, ZOMBIE_RADIUS, 0); z.lp = Math.max(z.lp, z.lpMax * V.lp); z.hingelegt = false; z.humpelt = HUMPELN_KI.zeit[0] + rnd() * (HUMPELN_KI.zeit[1] - HUMPELN_KI.zeit[0]);
}
const loslassen = z => { const w = z.rettet; if (w?.verwundet?.retter === z) w.verwundet.retter = null; z.rettet = null; z.rettung = null; };
// der Kamerad; true = dieser Takt ist erledigt. laufen(z, ort) = Weg dorthin (server/gegner_ki.mjs vor)
export function retterSchritt(z, ctx, dt, laufen) {
  const w = z.rettet, W = w?.verwundet, R = z.rettung; if (!W || W.auf || w.tot || W.retter !== z || !R) { loslassen(z); return false; }
  R.t += dt; z.hingelegt = false; const d = abst(z, w);
  if (R.phase === 'hin') {
    // zum Kopfende (Kopf bei −blick); steht dort etwas, genügt es, bei ihm zu sein
    const k = { x: w.x - Math.sin(w.blick) * V.abstand, z: w.z - Math.cos(w.blick) * V.abstand, e: 0 }, frei = !ctx.kollision.blockiert(k.x, k.z, ZOMBIE_RADIUS, 0);
    if (frei ? Math.hypot(k.x - z.x, k.z - z.z) < 0.45 : d < 1.15) { R.phase = 'ziehen'; R.t = 0; R.ziel = zugZiel(z, w, W.von, ctx); return true; }
    if (R.t > 14 || !laufen(z, frei ? k : { x: w.x, z: w.z, e: 0 })) { z.haengtN = 0; if (R.t > 14) loslassen(z); }
    return true;
  }
  if (R.phase === 'ziehen') {
    const Z = R.ziel, rest = Z ? Math.hypot(Z.x - z.x, Z.z - z.z) : 0;
    if (!Z || rest < 0.5 || R.t > 16) { R.phase = 'verbinden'; R.t = 0; return true; }
    const r = Math.atan2(Z.x - z.x, Z.z - z.z), ging = zombieGehen(z, r, Math.min(rest, V.tempo * dt), ctx); z.anim = ging ? ZA.gehen : ZA.stehen; z.geduckt = false;
    if (!ging && (R.fest = (R.fest ?? 0) + dt) > 1) { R.ziel = null; return true; }
    // der Verwundete hängt an seinen Händen: Kopf zum Kameraden, Füße schleifen hinterher
    const dx = w.x - z.x, dz = w.z - z.z, l = Math.hypot(dx, dz) || 1, a = V.abstand; [w.x, w.z] = ctx.kollision.bewege(w.x, w.z, z.x + dx / l * a, z.z + dz / l * a, ZOMBIE_RADIUS * 0.6, 0);
    w.blick = Math.atan2(w.x - z.x, w.z - z.z); z.blick = w.blick; return true;
  }
  z.anim = ZA.stehen; z.geduckt = true; z.blick = Math.atan2(w.x - z.x, w.z - z.z);
  if (R.t > V.verbinden) { loslassen(z); aufstehen(w, ctx); z.geduckt = false; }
  return true;
}
// wohin ziehen: weg vom Schützen, am liebsten dorthin, wo er nicht mehr hinsieht
export function zugZiel(z, w, von, ctx) {
  const weg = von && Math.hypot(von.x - w.x, von.z - w.z) > 0.5 ? Math.atan2(w.x - von.x, w.z - von.z) : Math.atan2(z.x - w.x, z.z - w.z), k = ctx.kollision; let ersatz = null;
  for (const l of V.zug) for (const a of [0, 0.5, -0.5, 1, -1, 1.5, -1.5]) {
    const x = w.x + Math.sin(weg + a) * l, y = w.z + Math.cos(weg + a) * l; if (k.blockiert(x, y, 0.5, 0) || !k.sichtfrei(w.x, w.z, x, y, 0, 0) || !k.sichtfrei(z.x, z.z, x, y, 0, 0)) continue;
    if (!von || !k.sichtfrei(von.x, von.z, x, y, 0, 0)) return { x, z: y }; ersatz ??= { x, z: y };
  }
  return ersatz;
}
