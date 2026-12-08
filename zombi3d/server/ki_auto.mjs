// Zombies an stehenden Fahrzeugen (0.31.0): Wer jemanden in einem ungepanzerten, stehenden Fahrzeug bemerkt (Sicht/Gehör wie sonst, zombie_ki.mjs), sucht sich
// eine freie Stelle an den Scheiben (gemeinsam/scheiben.mjs), geht um die Karosserie herum dorthin, trommelt (Schadenszustand: server/fahren.mjs) und greift,
// sobald eine Scheibe zerbrochen ist, die Insassen an. Anfahren schüttelt sie ab (FahrSystem.abschuetteln).
import { trommelStellen } from '../gemeinsam/scheiben.mjs';
import { lokalZuWelt, weltZuLokal } from '../gemeinsam/fahrzeuge.mjs';
import { ZOMBIE_RADIUS } from '../gemeinsam/regeln.mjs';
import { gangFrei } from './ki_gang.mjs';
import { lenke } from './ki_weg.mjs';

export const STELLE_RAND = ZOMBIE_RADIUS + 0.08;   // m Körpermitte ↔ Wanne
const DA = 0.3, NOCH_DA = 0.6, WARTE_ABSTAND = 0.9, ECKEN_NAH = 8, NEU_WAEHLEN = 1.5, AUFGEBEN = 5, GEDRAENGE = 1.2;
export const SCHLAG_TAKT = 0.55;                   // s je hörbarem Schlag

const welt = (f, s, weg = 0) => {   // Stelle (um weg m nach außen) in Weltkoordinaten
  const aussen = [[weg, 0], [0, weg], [-weg, 0], [0, -weg]][s.seite], [x, z] = lokalZuWelt(f, s.vor + aussen[0], s.quer + aussen[1]);
  return { x, z };
};
// Blickrichtung an der Stelle: zur Scheibe
export const blickZurScheibe = (f, seite) => f.w + [Math.PI, -Math.PI / 2, 0, Math.PI / 2][seite];

// Schneidet die Strecke (im Fahrzeugrahmen) das Rechteck ±a × ±b um die Wannenmitte?
function schneidet([l0, q0], [l1, q1], a, b) {
  let t0 = 0, t1 = 1;
  for (const [p, d, h] of [[l0, l1 - l0, a], [q0, q1 - q0, b]]) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) >= h) return false; continue; }
    let u = (-h - p) / d, v = (h - p) / d; if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u); t1 = Math.min(t1, v);
  }
  return t0 < t1;
}
// Weg um die Wanne herum: { weg (Länge), ecke (nächster Zwischenpunkt [vor, quer] oder null = geradeaus) }
export function umWanne(f, x, z, ziel) {
  const A = f.kl / 2 + ZOMBIE_RADIUS - 0.02, B = f.b / 2 + ZOMBIE_RADIUS - 0.02, lokal = p => { const [l, q] = weltZuLokal(f, p.x, p.z); return [l - f.kv, q]; };
  const p = lokal({ x, z }), t = lokal(ziel), ab = (u, v) => Math.hypot(u[0] - v[0], u[1] - v[1]);
  if (!schneidet(p, t, A, B)) return { weg: ab(p, t), ecke: null };
  const ecken = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [i * (A + 0.3), j * (B + 0.3)]);
  let best = null;
  for (let i = 0; i < 4; i++) {
    const c = ecken[i], da = ab(p, c); if (da < 0.3 || schneidet(p, c, A, B)) continue;
    let rest = schneidet(c, t, A, B) ? Infinity : ab(c, t);
    if (rest === Infinity) for (const d of [ecken[(i + 1) % 4], ecken[(i + 3) % 4]]) rest = Math.min(rest, ab(c, d) + ab(d, t));
    if (!best || da + rest < best.weg) best = { weg: da + rest, ecke: c };
  }
  if (!best) return { weg: ab(p, t), ecke: null };
  const [ex, ez] = lokalZuWelt(f, best.ecke[0] + f.kv, best.ecke[1]);
  return { weg: best.weg, ecke: { x: ex, z: ez } };
}

// Freie Stelle wählen: nah (um die Wanne herum gemessen), Gedränge meidend – so verteilen sie sich rundum. Sind alle besetzt, wartet er hinter der nächsten
function waehlen(z, p, f, stellen, ctx) {
  const besetzt = [];
  for (const o of ctx.alle()) if (o !== z && !o.tot && o.auto?.k === f.k && o.auto.i >= 0 && !o.auto.warten && ctx.spieler.get(o.ziel)?.fz === f.k) besetzt.push(o.auto.i);
  let frei = null, voll = null;
  stellen.forEach((s, i) => {
    if (i === p.meide) return;
    const q = welt(f, s); if (ctx.kollision.blockiert(q.x, q.z, ZOMBIE_RADIUS)) return;
    let kosten = umWanne(f, z.x, z.z, q).weg - (i === p.i ? 1 : 0);
    if (besetzt.includes(i)) { if (!voll || kosten < voll.kosten) voll = { i, kosten }; return; }
    for (const j of besetzt) if (Math.hypot(stellen[j].vor - s.vor, stellen[j].quer - s.quer) < GEDRAENGE) kosten += 2;
    if (!frei || kosten < frei.kosten) frei = { i, kosten };
  });
  const w = frei ?? voll;
  p.i = w ? w.i : -1; p.warten = !frei;
}

// Ein Tick für einen Zombie, dessen Ziel (Lauf) in einem stehenden Fahrzeug sitzt. h: { gehen, richtung, tempo (m/s), angriffTakt, wirkung }
export function autoSchritt(z, ziel, ctx, dt, h) {
  const f = ctx.fahr.liste[ziel.fz], rnd = ctx.rnd;
  let p = z.auto; if (p?.k !== f.k) p = z.auto = { k: f.k, i: -1, t: 0, seit: 0, schlag: rnd() * SCHLAG_TAKT, meide: -1, warten: false, da: false };
  const stellen = trommelStellen(f.art, STELLE_RAND);
  let s = stellen[p.i], q = s ? welt(f, s, p.warten ? WARTE_ABSTAND : 0) : null, d = q ? Math.hypot(q.x - z.x, q.z - z.z) : Infinity;
  p.da = d < (p.da ? NOCH_DA : DA);
  if (!p.da || p.warten) {
    if (!p.da) p.seit += dt;
    if (p.seit > AUFGEBEN && d < 4) { p.meide = p.i; p.i = -1; p.seit = 0; }   // kommt nicht hin: eine andere Stelle
    if ((p.t -= dt) <= 0 || p.i < 0) {
      p.t = NEU_WAEHLEN * (0.8 + rnd() * 0.4); waehlen(z, p, f, stellen, ctx);
      s = stellen[p.i]; q = s ? welt(f, s, p.warten ? WARTE_ABSTAND : 0) : null; d = q ? Math.hypot(q.x - z.x, q.z - z.z) : Infinity; p.da = d < DA;
    }
  }
  if (!q) { z.anim = 0; return; }
  if (!p.da) {
    z.zustand = 'jagen';
    const nah = ctx.fahr.abstand(f, z.x, z.z) < ECKEN_NAH, zw = (nah ? umWanne(f, z.x, z.z, q).ecke : null) ?? q;
    const direkt = ctx.kollision.sichtfrei(z.x, z.z, zw.x, zw.z, z.ebene ?? 0, 0) && gangFrei(ctx.kollision, z.x, z.z, zw.x, zw.z, z.ebene ?? 0, 0.1);
    const w = h.richtung(z, { x: zw.x, z: zw.z, e: 0 }, ctx, direkt) ?? Math.atan2(zw.x - z.x, zw.z - z.z), dz = Math.hypot(zw.x - z.x, zw.z - z.z);
    let kehre = 1; if (dz < 1.5) z.blick = w; else kehre = lenke(z, w, dt);   // dicht davor ohne Wendekreis, sonst umkreist er die Stelle
    z.anim = h.gehen(z, z.blick, Math.min(h.tempo * dt * kehre, dz), ctx) ? (h.tempo > 2.5 ? 2 : 1) : 0;
    return;
  }
  p.seit = 0; z.blick = blickZurScheibe(f, s.seite);
  if (p.warten) { z.anim = 0; return; }                                    // zweite Reihe
  z.zustand = 'angreifen'; z.anim = 3; z.trommelt = true;
  ctx.fahr.trommeln(f, s.seite, dt);
  if ((p.schlag -= dt) <= 0) { p.schlag = SCHLAG_TAKT * (0.85 + rnd() * 0.3); ctx.fahr.klopfen(f, s.seite); }
  if (f.glas < 1) return;
  if (z.angriffT <= 0) { z.angriffT = h.angriffTakt; z.wirkT = h.wirkung; }  // durch die kaputte Scheibe: trifft irgendeinen Insassen
  if (z.wirkT > 0 && (z.wirkT -= dt) <= 0) {
    const drin = (f.zivil ? [f.zivil.id] : f.insassen).filter(i => ctx.spieler.has(i));
    if (drin.length) ctx.schaden(drin[Math.floor(rnd() * drin.length)], ctx.einst.zombieSchaden * (z.schadenF ?? 1));
  }
}
