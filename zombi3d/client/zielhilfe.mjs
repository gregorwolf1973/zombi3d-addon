// Touch: Zielhilfe und automatisches Schießen (Reine Geometrie auf dem Strahltest des Schusses, gemeinsam/schuss.mjs – dieselben Wände, Autos, Bäume).
// - „über einem Zombie“: der Fadenkreuz-Strahl trifft einen lebenden Zombie in Waffenreichweite, ohne dass vorher Wand oder Mitspieler im Weg ist → Auto-Feuer.
// - Zielhilfe: steht ein Zombie mit freier Schusslinie nahe am Fadenkreuz (Kegel), wird das Wischen langsamer (bremse) und der Blick sanft zur Körpermitte
//   gezogen (zug: Winkelabstand yaw/pitch, auch bei Kriechern: deren Körpermitte liegt tiefer). Nie durch Wände, nie auf Mitspieler (sie zählen als Hindernis).
import { schiesse, KOERPER } from '../gemeinsam/schuss.mjs';
import { ZOMBIE_NENNHOEHE, zombieHoehe, zombieForm } from '../gemeinsam/regeln.mjs';

// bremse: Faktor auf die Wischgeschwindigkeit nahe/über einem Zombie; kegel: Halbwinkel (rad), in dem gezogen wird; zug: Zuggeschwindigkeit (1/s)
export const HILFE_STUFEN = { aus: { bremse: 1, kegel: 0, zug: 0 }, schwach: { bremse: 0.6, kegel: 0.06, zug: 3 }, stark: { bremse: 0.35, kegel: 0.12, zug: 7 } };

export function koerpermitte(z, fussY) {
  const form = zombieForm(z.typ, z.anim, z.merkmal), K = form.koerper ?? KOERPER, f = (z.id !== undefined ? zombieHoehe(z.id, z.typ) / ZOMBIE_NENNHOEHE : 1) * form.faktor;
  return fussY + (K.rumpfUnten + K.rumpfOben) / 2 * f;
}
const yawVon = d => Math.atan2(-d[0], -d[2]);   // wie Steuerung.yaw: Blick = (−sin yaw, −cos yaw)
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// a: { o, d, auge, reichweite, ziele (lebende Zombies), spieler (Mitspieler), kollision, gelaende, stufe, zug (false = nur prüfen) }
// zoom = 1 / Vergrößerung beim Zielen (Standard 1): der Kegel bleibt auf dem Bildschirm gleich groß
// → { ueber: Zombie-ID | null, zug: { yaw, pitch } | null, bremse }
export function zielAnalyse(a) {
  const { o, d, auge, reichweite, ziele, spieler = [], kollision, gelaende, ebene = 0 } = a, st = HILFE_STUFEN[a.stufe] ?? HILFE_STUFEN.aus;
  const schuss = dir => schiesse({ o, d: dir, auge, reichweite, ziele, spieler, kollision, gelaende, ebene });
  const r = schuss(d), ueber = r.art === 'zombie' ? r.id : null;
  let zug = null; const kegel = st.kegel * (a.zoom ?? 1);
  if (kegel > 0 && a.zug !== false) {
    const kand = [];
    for (const z of ziele) {
      if (Math.hypot(z.x - auge[0], z.z - auge[2]) > reichweite) continue;
      const c = [z.x, koerpermitte(z, gelaende.hoeheAn(z.x, z.z, z.e ?? 0)), z.z], v = [c[0] - o[0], c[1] - o[1], c[2] - o[2]], l = Math.hypot(v[0], v[1], v[2]);
      if (l < 0.5) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / l)));
      if (ang <= kegel) kand.push({ id: z.id, dir: v.map(x => x / l), ang });
    }
    kand.sort((p, q) => p.ang - q.ang);
    for (const k of kand.slice(0, 3)) {   // freie Schusslinie zur Körpermitte? (sonst Wand/Mitspieler/anderer Zombie davor)
      const h = schuss(k.dir);
      if (h.art === 'zombie' && h.id === k.id) { zug = { yaw: wrap(yawVon(k.dir) - yawVon(d)), pitch: -(Math.asin(k.dir[1]) - Math.asin(d[1])) }; break; }
    }
  }
  return { ueber, zug, bremse: ueber !== null || zug ? st.bremse : 1 };
}

// Soll die Waffe von selbst feuern? (Schalter an – seit 0.92.0 auch am PC, Taste B –, Waffe mit Munition, Spiel läuft, Fadenkreuz auf lebendem Zombie)
export const autoFeuerSoll = ({ schalter, touch, art, munition, menueOffen, unten, ueber }) => !!schalter && !!touch && !!art && munition > 0 && !menueOffen && !unten && ueber !== null && ueber !== undefined;
