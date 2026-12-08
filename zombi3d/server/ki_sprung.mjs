// Sprungangriff (P6): auf den letzten Metern duckt sich der Zombie sichtbar (Ansatz, ZA.ansatz) und springt dann auf die Stelle, an der das Ziel kurz vor dem
// Absprung stand (SPERRE) – wer zur Seite geht, wird verfehlt, der Zombie strauchelt dann kurz. Treffer beim Ansatz oder im Flug brechen den Sprung ab
// (ZombieSystem.treffer). Je Ziel beginnt nur alle `sprungFolge` s ein Sprung. z.sprung = { t, flug, ziel, px, pz, vx, vz }
import { ZA, zombieTempoFaktor, ROLLE } from '../gemeinsam/regeln.mjs';
import { wert } from './ki_staerke.mjs';
import { treffbar } from './treffbar.mjs';

export const SPRUNG_MIN = 2.2, SPRUNG_MAX = 4.8;   // m Abstand zum Ziel beim Ansatz
export const SPRUNG_FLUG = 0.45, SPRUNG_SPERRE = 0.25;   // s Flugzeit; so lange vor dem Absprung liegt die Landestelle fest
export const SPRUNG_TREFFER = 1.3, SPRUNG_ERHOLEN = 0.9;
const LANDE_VOR = 0.8;   // m: so weit vor der gemerkten Stelle landet er (Armlänge)

// Darf und will dieser Zombie jetzt ansetzen? Dann true (z.sprung ist gesetzt)
export function sprungVersuchen(z, ziel, d, ctx, dt) {
  const ki = ctx.einst.ki;
  if (!ki?.sprung || z.sprungPause > 0 || z.angriffT > 0 || d < SPRUNG_MIN || d > SPRUNG_MAX || z.kriecht || zombieTempoFaktor(z.typ) < 1 || z.rolle === ROLLE.brecher) return false;
  if ((z.ebene ?? 0) !== (ziel.ebene ?? 0) || (ctx.sprungSperre?.get(z.ziel) ?? -1) > ctx.zeit) return false;
  if (ctx.rnd() >= wert(ki, 'sprungChance') * dt) return false;
  if (!ctx.kollision.sichtfreiBreit(z.x, z.z, ziel.x, ziel.z, 0.35, z.ebene ?? 0)) return false;
  z.sprung = { t: wert(ki, 'sprungVorlauf'), flug: false, ziel: z.ziel, px: null, pz: null };
  ctx.sprungSperre?.set(z.ziel, ctx.zeit + wert(ki, 'sprungFolge'));
  z.anim = ZA.ansatz; z.blick = Math.atan2(ziel.x - z.x, ziel.z - z.z);
  return true;
}

export function sprungAbbrechen(z, ki) { if (!z.sprung) return; z.sprung = null; z.sprungPause = wert(ki, 'sprungPause') * 0.6; }

// Ein Tick während Ansatz oder Flug; gehen = zombieGehen (Kollision)
export function sprungSchritt(z, ctx, dt, gehen) {
  const s = z.sprung, ki = ctx.einst.ki, ziel = ctx.spieler.get(s.ziel);
  if (!ki?.sprung || (!ziel && !s.flug)) { sprungAbbrechen(z, ki); z.anim = ZA.stehen; return; }
  s.t -= dt;
  if (!s.flug) {                                                     // Ansatz: geduckt, folgt dem Ziel mit dem Blick, bis die Landestelle festliegt
    z.anim = ZA.ansatz;
    if (s.px === null) {
      z.blick = Math.atan2(ziel.x - z.x, ziel.z - z.z);
      if (s.t <= SPRUNG_SPERRE) { s.px = ziel.x; s.pz = ziel.z; }
    }
    if (s.t <= 0) {
      const dx = s.px - z.x, dz = s.pz - z.z, d = Math.hypot(dx, dz) || 1, weit = Math.max(0, Math.min(d - LANDE_VOR, SPRUNG_MAX));
      s.vx = dx / d * weit / SPRUNG_FLUG; s.vz = dz / d * weit / SPRUNG_FLUG; s.flug = true; s.t = SPRUNG_FLUG; z.blick = Math.atan2(dx, dz); z.anim = ZA.sprung;
    }
    return;
  }
  z.anim = ZA.sprung;
  const v = Math.hypot(s.vx, s.vz); if (v > 0) gehen(z, Math.atan2(s.vx, s.vz), v * Math.min(dt, dt + s.t), ctx);
  if (s.t > 0) return;
  z.sprung = null; z.sprungPause = wert(ki, 'sprungPause') * (0.8 + ctx.rnd() * 0.4);
  const da = ziel && Math.hypot(ziel.x - z.x, ziel.z - z.z) <= SPRUNG_TREFFER && treffbar(z, ziel, ctx.kollision);   // auch nicht durch Bretter oder Fenster
  if (da) { ctx.schaden(s.ziel, ctx.einst.zombieSchaden * wert(ki, 'sprungSchaden') * (z.schadenF ?? 1)); z.angriffT = 0.7; z.anim = ZA.angreifen; }
  else { z.taumelT = SPRUNG_ERHOLEN; z.anim = ZA.treffer; }          // verfehlt: strauchelt (verwundbar)
}
