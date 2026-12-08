// Rollen (P6): Schleicher (leise und geduckt von hinten oder der Seite), Kreischer (ruft mit seinem Schrei andere herbei, hält Abstand), Brecher (zäh und groß,
// rammt Türen auf, taumelt von leichten Treffern nicht), Lauerer (liegt wie tot und steht auf, wenn man nahe ist). Anteile je Rolle in der Verwaltung.
import { ZA, ROLLE, zombieTempoFaktor } from '../gemeinsam/regeln.mjs';
import { wert } from './ki_staerke.mjs';
import { wegpunkt, hinterWinkel, winkel, RING_NAH, NAH_DIREKT } from './ki_einkreisen.mjs';

export const BRECHER = { lp: 2.2, zaeh: 1.8, tempo: 0.85, schaden: 1.5, tuer: 8, taumelAb: 0.25 };   // tuer = Faktor auf den Türschaden; taumelAb = Anteil der LP
export const SCHLEICHER = { lp: 0.8, leise: 0.8, hast: 1.15, nah: 2.6, blickWeit: 14, blickKegel: 0.7 };
export const KREISCHER = { lp: 0.9, nah: 7, fern: 14, hoert: 30 };
export const ANTEIL_MAX = 0.9, LAUERER_DRINNEN = 3;

// Rolle für einen neuen Zombie. drinnen: in einem Haus (dort lauern mehr); horde: Horden-Zombies lauern nicht
export function rolleWaehlen(einst, typ, rnd, { drinnen = false, horde = false } = {}) {
  const ki = einst.ki;
  if (!ki?.rollen || einst.zombieWerfer?.[typ] || zombieTempoFaktor(typ) < 1) return ROLLE.normal;
  const f = wert(ki, 'anteilF') / 100;
  const liste = [[ROLLE.schleicher, ki.schleicher * f], [ROLLE.kreischer, ki.kreischer * f], [ROLLE.brecher, ki.brecher * f], [ROLLE.lauerer, horde ? 0 : ki.lauerer * f * (drinnen ? LAUERER_DRINNEN : 1)]];
  const summe = liste.reduce((a, [, p]) => a + (p || 0), 0), k = summe > ANTEIL_MAX ? ANTEIL_MAX / summe : 1;
  let r = rnd();
  for (const [rolle, p] of liste) { if ((r -= (p || 0) * k) < 0) return rolle; }
  return ROLLE.normal;
}

export function rolleSetzen(z, rolle) {
  z.rolle = rolle;
  const lp = f => { z.lp = z.lpMax = Math.round(z.lpMax * f); };
  if (rolle === ROLLE.schleicher) lp(SCHLEICHER.lp);
  else if (rolle === ROLLE.kreischer) { lp(KREISCHER.lp); z.schreiPause = 0; }
  else if (rolle === ROLLE.brecher) { lp(BRECHER.lp); z.zaeh = BRECHER.zaeh; z.tempoF *= BRECHER.tempo; z.schadenF = BRECHER.schaden; }
  else if (rolle === ROLLE.lauerer) { z.liegt = { t: Infinity, art: 'lauern' }; z.anim = ZA.liegen; }
  return z;
}

// Lauerer steht auf (Spieler nahe, getroffen oder gerufen)
export function wecken(z, ki, ziel = null) {
  if (z.liegt?.art !== 'lauern') return false;
  z.liegt = null; z.aufstehT = wert(ki, 'aufstehS'); z.anim = ZA.aufstehen;
  if (ziel) { z.ziel = ziel; z.zuletzt = null; z.verloren = 0; z.reakT = 0; z.punkt = null; z.horde = null; }
  return true;
}
export function lauerSchritt(z, ctx) {
  const ki = ctx.einst.ki;
  for (const [id, p] of ctx.spieler) {
    if (p.versteckt || (p.ebene ?? 0) !== (z.ebene ?? 0) || Math.hypot(p.x - z.x, p.z - z.z) > wert(ki, 'lauerNah')) continue;
    if (!ctx.kollision.sichtfrei(z.x, z.z, p.x, p.z, z.ebene ?? 0)) continue;
    z.blick = Math.atan2(p.x - z.x, p.z - z.z); wecken(z, ki, id); return;
  }
}

// Schleicher auf dem Weg zum Ziel: { wp (Wegpunkt hinter dem Ziel oder null), tempo, leise }
export function schleicherSchritt(z, ziel, d) {
  const gesehen = d < SCHLEICHER.blickWeit && Math.abs(winkel(Math.atan2(z.x - ziel.x, z.z - ziel.z) - (ziel.blick ?? 0))) < SCHLEICHER.blickKegel;
  if (d <= SCHLEICHER.nah) return { wp: null, tempo: 1, leise: false };
  if (gesehen) return { wp: null, tempo: SCHLEICHER.hast, leise: false };   // entdeckt: nichts mehr zu verbergen
  return { wp: wegpunkt(z, ziel, z.platz ?? { ring: 0, w: hinterWinkel(z, ziel), r: RING_NAH }), tempo: SCHLEICHER.leise, leise: true };
}

// Schrei: alle im Umkreis ohne Ziel eilen herbei, die nahen jagen sofort; Lauerer stehen auf
export function rufen(z, sid, ziel, ctx) {
  const ki = ctx.einst.ki, weit = wert(ki, 'ruftWeit'); let n = 0;
  for (const o of ctx.alle()) {
    if (o === z || o.tot) continue;
    const d = Math.hypot(o.x - z.x, o.z - z.z); if (d > weit) continue;
    if (wecken(o, ki, sid)) { n++; continue; }
    if (o.ziel || o.liegt) continue;
    o.punkt = { x: ziel.x + (ctx.rnd() * 2 - 1) * 4, z: ziel.z + (ctx.rnd() * 2 - 1) * 4, e: ziel.ebene ?? 0 }; o.punktSuche = true; o.punktEilig = true; o.suche = null; o.horde = null; o.laermQ = null;
    if (d <= weit / 2) { o.ziel = sid; o.zuletzt = { x: ziel.x, z: ziel.z, e: ziel.ebene ?? 0 }; o.verloren = -8; o.reakT = ctx.rnd() * 0.8; }   // nah genug: jagt gleich (mit mehr Geduld)
    n++;
  }
  z.gerufen = n; return n;
}

// Kreischer mit Ziel: true = dieser Tick gehört ihm (schreien, Abstand halten, stehen); false = normal weiter (näher kommen, in die Enge getrieben: Nahkampf)
export function kreischerSchritt(z, sid, ziel, d, frei, ctx, dt, gehen) {
  const zu = Math.atan2(ziel.x - z.x, ziel.z - z.z);
  if (z.schreiT > 0) {
    z.blick = zu; z.anim = ZA.schrei;
    if ((z.schreiT -= dt) <= 0) { rufen(z, sid, ziel, ctx); z.schreiPause = wert(ctx.einst.ki, 'schreiPause'); }
    return true;
  }
  if (z.schreiPause > 0) z.schreiPause -= dt;
  else if (d < KREISCHER.hoert && (frei || d < KREISCHER.hoert / 2)) { z.schreiT = wert(ctx.einst.ki, 'schreiS'); z.blick = zu; z.anim = ZA.schrei; return true; }
  if (!frei || d > KREISCHER.fern || d < NAH_DIREKT) return false;
  z.blick = zu;
  if (d < KREISCHER.nah) { if (!gehen(z, zu + Math.PI, ctx.einst.zombieTempoKmh / 3.6 * z.tempoF * 0.8 * dt, ctx)) return false; z.blick = zu; z.anim = ZA.gehen; return true; }
  z.anim = ZA.stehen; return true;
}
