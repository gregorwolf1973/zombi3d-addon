// Bots und Fahrzeuge (server/bots.mjs, botplan.mjs): Auf den Befehl „einsteigen“ laufen Bots zum Fahrzeug eines Menschen und steigen ein wie ein Mensch
// (FahrSystem.einsteigen: Reichweite EINSTIEG, freie Plätze). Steigt der letzte Mensch aus, steigen sie auch aus. Selbst fahren sie nur, um Zombies an den
// Scheiben abzuschütteln (am Steuer); sonst steigen sie aus und kämpfen, sobald eine Scheibe zerbrochen ist (0.31.0).
// Im Panzer ist der zweite Insasse der Schütze: ein Bot auf diesem Platz richtet den Turm auf Zombies und feuert (nie in die Nähe von Mitspielern zu Fuß).
import { PLAETZE, TURM } from '../gemeinsam/fahrzeuge.mjs';
import { winkelDiff, fahrSchritt, fahrHoehe } from '../gemeinsam/fahren.mjs';
import { muendung, schussBahn, zielWinkel, WAFFEN_TURM } from '../gemeinsam/kanone.mjs';
import { EINSTIEG } from './fahren.mjs';
import { tx } from './botplan.mjs';

const FLUCHT_S = 3, FLUCHT_MIN = 4, AUSSTEIG_NACH = 1, WEG_NEU = 1.5;   // s Fluchtfahrt; m, die frei sein müssen; s nach dem Bruch bis zum Aussteigen; s bis zur neuen Wegsuche
const FLUCHT_GAS = [0.6, -1], FLUCHT_LENK = [0, 1, -1];  // vorwärts gedrosselt (kein Unfallschaden), sonst rückwärts
export const EINSTEIG_WEITE = 60;   // m: weiter weg lohnt der Weg nicht („Zu weit weg“)
const SCHUSS_WEITE = 70, SCHUSS_MIN = { kanone: 14, mk: 5 };   // m: Bot-Schütze feuert nur in diesem Bereich (Kanone: Flächenschaden, nicht vor die eigene Wanne)
const mensch = (raum, sid) => { const l = raum.lauf.get(sid); return !!l && !l.bot; };
export const menschDrin = (raum, f) => f.insassen.some(s => mensch(raum, s));
export const freiePlaetze = f => (PLAETZE[f.klasse] ?? 0) - f.insassen.length;

// Fahrzeug für „einsteigen“: das des Sprechers, sonst das nächste (zu ihm), in dem ein Mensch sitzt
export function fahrzeugFuer(raum, sid) {
  const fahr = raum.fahr, l = raum.lauf.get(sid), eigen = fahr.von(sid); if (eigen) return eigen;
  let best = null, bd = 1e9;
  for (const f of fahr.liste) { if (!f.insassen.length || !menschDrin(raum, f)) continue; const d = Math.hypot(f.x - l.x, f.z - l.z); if (d < bd) { bd = d; best = f; } }
  return best;
}

// Auftrag „ein“: zum Fahrzeug laufen und einsteigen; true = der Auftrag bestimmt diesen Schritt
export function einsteigenSchritt(raum, sid, l, b, a) {
  const fahr = raum.fahr, sys = raum.bots, f = fahr.liste[a.k];
  const ende = text => { if (text) sys.sagen(sid, text, true); b.befehl = null; b.plan.auftrag = null; b.tun = null; return false; };
  if (!f || !fahr.fahrbar(f) || !menschDrin(raum, f)) return ende();   // der Mensch ist ausgestiegen
  if (freiePlaetze(f) <= 0) return ende(tx(b, 'Kein Platz mehr.', 'No room left.'));
  if (f.glas >= 1 && fahr.bedraengt(f)) return false;   // Zombies an der kaputten Scheibe: erst draußen kämpfen, der Auftrag bleibt
  if (fahr.abstand(f, l.x, l.z) <= EINSTIEG && (l.ebene ?? 0) === 0) { b.tun = null; if (!fahr.einsteigen(sid, a.k)) return ende(tx(b, 'Kein Platz mehr.', 'No room left.')); return true; }
  if (b.erg?.key === 'fz' && b.erg.r === 'fest') return ende(tx(b, 'Ich komme nicht hin.', "I can't get there."));
  b.tun = { key: 'fz', ziel: { x: f.x, z: f.z, ebene: 0 }, halt: f.b / 2 + 1.3, rennen: true };
  return true;
}

// Wohin kommt man von hier weg? Fahrschritt probeweise je Gas und Lenkung: { g, l } mit dem weitesten freien Weg, null = eingeklemmt
export function fluchtweg(raum, f) {
  const e = raum.fahr.einst; let best = null;
  for (const g of FLUCHT_GAS) for (const l of FLUCHT_LENK) {
    const c = { art: f.art, k: f.k, x: f.x, z: f.z, w: f.w, v: 0, lenk: 0 };
    for (let i = 0; i < FLUCHT_S * 10; i++) fahrSchritt(c, { g, l, b: 0, st: 0, la: 0, d: 0.1 }, raum.welt.kollision, e, raum.welt.gelaende);
    const weg = Math.hypot(c.x - f.x, c.z - f.z), wert = weg + (g > 0 ? 2 : 0) - (l ? 0.5 : 0);
    if (weg >= FLUCHT_MIN && (!best || wert > best.wert)) best = { g, l, wert };
  }
  return best;
}
// jeden Tick, solange der Bot am Steuer flieht: Gas für FLUCHT_S, dann bremsen bis zum Stand
export function fluchtSchritt(raum, sid, l, b, dt) {
  const fahr = raum.fahr, f = fahr.von(sid), a = b.fahrt, jetzt = raum.bots.zeit;
  if (!f || f.insassen[0] !== sid || (jetzt >= a.bis && Math.abs(f.v) < 0.1)) { b.fahrt = null; return; }
  const gas = jetzt < a.bis;
  fahr.eingabe(sid, [f.seq + f.queue.length + 1, gas ? a.g : 0, gas ? a.l : 0, gas ? 0 : 1, dt, 0, 0]);
}

// Bot sitzt im Fahrzeug (alle DENK_TAKT s): ohne Menschen an Bord aussteigen; bei Zombies an den Scheiben wegfahren oder aussteigen; als Schütze im Panzer zielen und feuern
export function imFahrzeug(raum, sid, l, b) {
  const fahr = raum.fahr, f = fahr.von(sid); if (!f) return;
  if (!menschDrin(raum, f)) { fahr.aussteigen(sid); b.fahrt = null; if (b.befehl?.art === 'ein') b.befehl = null; b.plan.auftrag = null; return; }
  if (!fahr.bedraengt(f)) b.raus = null;
  else {
    const jetzt = raum.bots.zeit, fahrer = f.insassen[0] === sid;
    if (fahrer && !(b.fahrt && jetzt < b.fahrt.bis) && jetzt >= (b.wegAb ?? 0)) {
      const weg = fluchtweg(raum, f);
      if (weg) { b.fahrt = { ...weg, bis: jetzt + FLUCHT_S }; raum.bots.sagen(sid, tx(b, 'Festhalten, ich fahr los!', 'Hold on, driving off!')); }
      else b.wegAb = jetzt + WEG_NEU;   // eingeklemmt: nicht jeden Takt neu rechnen
    }
    if (f.glas >= 1 && !(fahrer && b.fahrt)) {
      b.raus ??= jetzt + (fahrer ? 0 : AUSSTEIG_NACH);
      if (jetzt >= b.raus) { b.raus = null; fahr.aussteigen(sid); raum.bots.sagen(sid, tx(b, 'Raus hier!', 'Get out!')); return; }   // draußen kämpft er (server/bots.mjs); „einsteigen“ gilt weiter
    }
  }
  const T = TURM[f.art]; if (!T || b.ruhig || fahr.schuetze(f) !== sid || f.insassen[0] === sid) return;   // b.ruhig: „Nicht schießen“
  const welt = raum.welt, gel = welt.gelaende, y0 = fahrHoehe(gel, f), e = fahr.einst[T.waffe], min = SCHUSS_MIN[T.waffe] ?? 8;
  const zuFuss = [...raum.lauf.values()].filter(q => q.fz == null);
  let ziel = null, bw = 1e9;
  for (const z of raum.zombies.liste.values()) {
    if (z.tot || (z.ebene ?? 0) !== 0 || welt.innen?.hausAn(z.x, z.z) >= 0) continue;
    const d = Math.hypot(z.x - f.x, z.z - f.z); if (d < min || d > SCHUSS_WEITE || !(z.ziel || d < 35)) continue;
    if (zuFuss.some(q => Math.hypot(q.x - z.x, q.z - z.z) < e.radius + 3)) continue;   // kein Mitspieler im Wirkungsbereich
    const w = d * (z.ziel ? 0.6 : 1); if (w < bw) { bw = w; ziel = z; }
  }
  if (!ziel) { if (f.turmZiel != null) fahr.turmZielSetzen(f, f.w, 0); return; }
  const p = [ziel.x, gel.terrainAn(ziel.x, ziel.z) + 0.9, ziel.z], zw = zielWinkel(f, y0, p);
  fahr.turmZielSetzen(f, zw.turm, zw.rohr);
  if (f.kuehl > 0 || Math.abs(winkelDiff(f.turm, zw.turm)) > 0.03 || Math.abs(f.rohr - zw.rohr) > 0.03) return;
  const mu = muendung(f, y0), zombies = [...raum.zombies.liste.values()].filter(z => !z.tot && (z.ebene ?? 0) === 0);
  const bahn = schussBahn({ m: mu.m, d: mu.d, reichweite: WAFFEN_TURM[T.waffe].reichweite, kollision: welt.kollision, gelaende: gel, zombies, k: f.k, zaun: 'hart' });
  if (bahn.art !== 'zombie' && !(bahn.art === 'boden' && Math.hypot(bahn.punkt[0] - ziel.x, bahn.punkt[2] - ziel.z) < Math.max(1, e.radius * 0.5))) return;   // Haus, Baum oder Auto davor: nicht feuern
  if (zuFuss.some(q => Math.hypot(q.x - bahn.punkt[0], q.z - bahn.punkt[2]) < e.radius + 2)) return;
  fahr.feuern(sid);
}
