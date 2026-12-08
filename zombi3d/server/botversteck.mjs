// Bots und Verstecke (P7): Ein angeschlagener oder waffenloser Bot versteckt sich vor Jägern, wenn gerade keiner hinsieht; versteckt sich der Mensch,
// macht der Bot in der Nähe mit. Heraus, sobald es eine Weile ruhig ist (oder jemand Hilfe braucht), spätestens nach `max` Sekunden.
import { anhalten } from './botweg.mjs';
import { tx } from './botplan.mjs';
import { hatFernwaffe } from './botkampf.mjs';

export const BOTVERSTECK = { weit: 10, mitWeit: 14, lp: 45, min: 4, ruhe: 3, max: 40, pause: 20 };

// true = das Versteck bestimmt, was der Bot in diesem Denkschritt tut
export function botVersteck(raum, sid, l, b, zs, jaeger, mensch) {
  const sys = raum.bots, spiel = raum.verstecke, jetzt = sys.zeit, T = BOTVERSTECK; if (!spiel) return false;
  const mit = !!mensch?.l.versteckt && mensch.d < T.mitWeit;
  if (l.versteckt) {
    anhalten(b);
    if (jaeger.some(e => e.d < 8) || zs.some(e => e.d < 4)) b.ruhigSeit = null; else b.ruhigSeit ??= jetzt;
    const lange = jetzt - (b.drinSeit ??= jetzt), ruhig = b.ruhigSeit !== null && jetzt - b.ruhigSeit >= T.ruhe, hilfe = !jaeger.length && sys.liegender(sid, l);
    if (lange >= T.max || hilfe || (lange >= T.min && ruhig && !mit)) { spiel.verlassen(sid); b.versteckPause = jetzt + T.pause; return false; }
    return true;
  }
  b.drinSeit = null; b.ruhigSeit = null;
  if (jetzt < (b.versteckPause ?? 0)) return false;
  const not = jaeger.length > 0 && (l.lp < T.lp || (!hatFernwaffe(l) && !l.w.nahkampf));
  if (!mit && !not) return false;
  if (zs.some(e => e.sicht && e.d < 14)) return false;   // einer sieht her: Verstecken verriete nur den Ort
  const v = spiel.frei(l, mit ? T.mitWeit : T.weit); if (!v) return false;
  if (Math.hypot(v.x - l.x, v.z - l.z) < 0.9) {
    if (!spiel.betreten(sid, v.id)) return false;
    anhalten(b); b.drinSeit = jetzt; if (!b.afk) sys.sagen(sid, tx(b, 'Ich verstecke mich!', 'Hiding!')); return true;
  }
  b.tun = { key: 'versteck', ziel: { x: v.x, z: v.z, ebene: v.ebene }, halt: 0.5, rennen: true };
  return true;
}
