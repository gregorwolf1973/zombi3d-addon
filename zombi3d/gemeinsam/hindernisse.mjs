// Niedrige Hindernisse (Autos) als gedrehte Rechtecke: Kollision für Figuren (Kreis gegen Rechteck) und Schüsse (Strahl, nur bis AUTO_HOEHE).
// Server UND Client (Vorhersage). Sicht (Zombie-Sicht, Kamera) bleibt frei: Autos sind niedrig. Gitter wie Kollision (32 m).
import { zellSchluessel as zs } from './raster.mjs';
import { ROHR, rohrReich, rohrStrecke, rohrSperrt } from './rohr.mjs';

export const AUTO_LAENGE = 4.4, AUTO_BREITE = 1.9, AUTO_HOEHE = 1.5;   // m
export const WANNE = 0.6, AUFBAU_L = 0.55, AUFBAU_B = 0.78;   // 0.83.1 Schussform: Wanne bis 60 % der Höhe auf ganzer Fläche, darüber Aufbau (Turm/Kabine) 55 % lang, 78 % breit
const ZELLE = 32;
export const KISTE_STEIG = 0.55;   // 0.99.22 Gregor: „Warum kann ich nicht über 2 Paletten steigen?“ – niedrige Kisten-/Palettenstapel (bis 3 Paletten à 0,17 m) übersteigt man (opt.nied)
export const WRACK_STEIG = 1.3;   // 0.99.40 Gregor: „Ich kann nicht über Autowracks klettern“ – ausgebrannte/plattgewalzte Fahrzeuge bis 1,3 m (Pkw-Wrack ≈ 1,15 m) wie niedrige Stapel übersteigen
// Gregor 8.12.: „Flache Autos sollen von Menschen und Fahrzeugen überwunden werden können“ – plattgewalzte Autos (0,55 m) sperren niemanden mehr; ausgebrannte (höher)
// bleiben Hindernis. opt.flach: Abfrage will sie trotzdem sehen (Darstellung: Fahrzeug hebt sich beim Überfahren)
export const FLACH_H = 0.75;
// 20.12. Gregor („man kann nicht über die umgefallenen Stämme kriechen“): liegend kriecht man über niedrige Stapel und liegende Stämme (kiste bis KISTE_STEIG) – siehe treffer
const steigbar = a => (a.kiste && a.h <= KISTE_STEIG) || (a.platt && a.h <= WRACK_STEIG);
export const LIEGT_HOEHE = 0.35, LIEGT_FREI = LIEGT_HOEHE + 0.05;   // m: Höhe des liegenden Spielers; ab dieser Bodenfreiheit (gemeinsam/fahrzeuge.mjs BODENFREI) kriecht er unter dem Fahrzeug durch

export class Hindernisse {
  // autos: [{ x, z, w, l?, b?, h?, kl?, kv?, weich? }] w = Blickrichtung der Längsachse (Vorwärts = (sin w, cos w)); l/b/h = Maße je Fahrzeug (gemeinsam/fahrzeuge.mjs), sonst Standardauto.
  // kl/kv: Kollisionslänge und Versatz der Kollisionsmitte nach vorn (Leopard: nur die Wanne). Einträge tragen k (Index), weich (ein Panzer walzt es platt) und platt (Wrack).
  constructor(autos = [], laenge = AUTO_LAENGE, breite = AUTO_BREITE) {
    this.liste = autos.map((a, k) => { const l = a.kl ?? a.l ?? laenge, b = a.b ?? breite; return this.lage({ k, art: a.art ?? null, kv: a.kv ?? 0, hl: l / 2, hb: b / 2, h: a.h ?? AUTO_HOEHE, r: Math.hypot(l, b) / 2, weich: !!a.weich, kiste: !!a.kiste, frei: a.frei ?? 0, platt: false, mid: a.mid ?? null, gid: a.gid ?? null, pid: a.pid ?? null, umfahr: !!a.umfahr, kulisse: !!a.kulisse, rohr: !!(a.art && ROHR[a.art]), rz: a.art && ROHR[a.art] ? Math.max(Math.hypot(l, b) / 2, rohrReich(a.art)) : 0, tw: null, rw: 0, rs: null, form: a.sperre === 'zahn' || a.sperre === 'igel' ? a.sperre : null, stumpf: a.sperre === 'stumpf', verhau: a.sperre === 'verhau', vi: a.vi ?? -1, weg: false, zellen: [] }, a.x, a.z, a.w); });
    this.gitter = new Map(); this.rohrN = this.liste.reduce((n, a) => n + (a.rohr ? 1 : 0), 0);   // rohrN: so viele Fahrzeuge haben ein Kanonenrohr (gemeinsam/rohr.mjs)
    for (const a of this.liste) this.einhaengen(a);
  }
  // (x, z, w) = Fahrzeugmitte und Richtung; die Kollisionsmitte liegt kv m davor
  lage(a, x, z, w) { a.ux = Math.sin(w); a.uz = Math.cos(w); a.x = x + a.ux * a.kv; a.z = z + a.uz * a.kv; return a; }
  einhaengen(a) {
    a.zellen.length = 0;
    const rz = a.rz || a.r;   // 21.12. mit Kanonenrohr: bis zur Mündung
    for (let cx = Math.floor((a.x - rz) / ZELLE); cx <= Math.floor((a.x + rz) / ZELLE); cx++)
      for (let cz = Math.floor((a.z - rz) / ZELLE); cz <= Math.floor((a.z + rz) / ZELLE); cz++) { const s = zs(cx, cz); if (!this.gitter.has(s)) this.gitter.set(s, []); this.gitter.get(s).push(a.k); a.zellen.push(s); }
  }
  // Fahrzeug k steht jetzt an (x, z) mit Richtung w (fahrende Fahrzeuge, 0.16.0)
  versetze(k, x, z, w, eb) {   // eb: Geschoss (Tiefgarage); ohne Angabe bleibt es
    const a = this.liste[k]; if (!a) return; if (eb !== undefined) a.eb = eb;
    for (const s of a.zellen) { const l = this.gitter.get(s), i = l.indexOf(k); if (i >= 0) l.splice(i, 1); }
    this.lage(a, x, z, w); this.einhaengen(a);
  }
  // Kreis (x, z, r) berührt ein Auto? opt: { ohne: Index, der nicht zählt (das eigene Fahrzeug), panzer: weiche Autos zählen nicht (werden gewalzt) }
  // 0.99.22 niedriger Stapel (kiste, h ≤ KISTE_STEIG) bei (x, z): { t: 1 innen … 0 am Rand der Zone reich, h } oder null (gemeinsam/kollision.mjs niedrigAn)
  niedrigKiste(x, z, reich) {
    const l = this.gitter.get(zs(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); if (!l) return null;
    let best = null;
    for (const k of l) {
      const a = this.liste[k]; if (a.weg || !steigbar(a)) continue;
      const dx = x - a.x, dz = z - a.z; if (dx * dx + dz * dz > (a.r + reich) ** 2) continue;
      const lang = dx * a.ux + dz * a.uz, quer = dx * a.uz - dz * a.ux, aus = Math.hypot(Math.max(Math.abs(lang) - a.hl, 0), Math.max(Math.abs(quer) - a.hb, 0));
      const t = aus < reich ? 1 - aus / reich : 0; if (t > 0 && (!best || t > best.t)) best = { t, h: a.h };
    }
    return best;
  }
  // 21.12. Turm- und Rohrwinkel des Fahrzeugs k (rad; Turm in der Welt, Rohr auf = positiv); ohne Aufruf zeigt das Rohr nach vorn
  turmSetzen(k, turm, rohr) { const a = this.liste[k]; if (a) { a.tw = turm; a.rw = rohr; } }
  // Strecke des Rohrs von Eintrag a (zwischengespeichert, solange Lage und Winkel gleich bleiben); y0fn(art, x, z, w) = Höhe am Fahrzeug
  rohrLage(a, y0fn) {
    const w = Math.atan2(a.ux, a.uz), tw = a.tw ?? w, mx = a.x - a.ux * a.kv, mz = a.z - a.uz * a.kv, c = a.rs;
    if (c && c.mx === mx && c.mz === mz && c.w === w && c.tw === tw && c.rw === a.rw) return c;
    const s = rohrStrecke(a.art, mx, mz, w, tw, a.rw, y0fn ? y0fn(a.art, mx, mz, w) : 0, c ?? {}); s.mx = mx; s.mz = mz; s.w = w; s.tw = tw; s.rw = a.rw;
    return (a.rs = s);
  }
  // Sperrt ein Kanonenrohr den Körper (x, z, r)? boden(x, z) = Boden unter dem Körper; weg = Fahrzeuge ohne Turm (abgesprengt); nur Geschoss 0
  rohrTrifft(x, z, r, opt, boden, y0fn, weg) {
    const l = this.gitter.get(zs(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); if (!l) return false;
    let g = null;
    for (const k of l) {
      const a = this.liste[k]; if (!a.rohr || a.weg || k === opt?.ohne || (a.eb ?? 0) !== 0 || weg?.has(k)) continue;
      const dx = x - a.x, dz = z - a.z; if (dx * dx + dz * dz > (a.rz + r) ** 2) continue;
      if (rohrSperrt(this.rohrLage(a, y0fn), x, z, r, g ??= boden ? boden(x, z) : 0, opt)) return true;
    }
    return false;
  }
  // 21.12. Stämme des Baumverhaus unter einer Wanne (Mitte cx/cz, Achse ux/uz, halbe Länge/Breite): Einträge
  verhauUnter(cx, cz, ux, uz, hl, hb) {
    const V = (this.verhaue ??= this.liste.filter(a => a.verhau)), aus = [];
    for (const a of V) {
      if (Math.hypot(a.x - cx, a.z - cz) > a.hl + hl + hb) continue;
      for (let t = -a.hl; t <= a.hl; t += 0.5) { const dx = a.x + a.ux * t - cx, dz = a.z + a.uz * t - cz; if (Math.abs(dx * ux + dz * uz) <= hl + a.hb && Math.abs(dx * uz - dz * ux) <= hb + a.hb) { aus.push(a); break; } }
    }
    return aus;
  }
  trifft(x, z, r = 0, opt = null) { return this.treffer(x, z, r, opt) !== null; }
  // … und welches (Eintrag oder null); opt.nurWeich: nur die weichen
  treffer(x, z, r = 0, opt = null) {
    const l = this.gitter.get(zs(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); if (!l) return null;
    for (const k of l) {
      const a = this.liste[k];
      if (a.weg || (opt?.umfahr && a.umfahr) || (opt?.ohneKulisse && a.kulisse) || (a.eb ?? 0) !== (opt?.eb ?? 0)) continue;   // 13.12. eb: Fahrzeug in der Tiefgarage (UG) – nur für Fragen im selben Geschoss   // 9.12. Straßenmöbel, über die ein Panzer/Lkw gefahren ist (gemeinsam/moebelbruch.mjs), bzw. für sie kein Hindernis
      if (a.platt && a.h <= FLACH_H && !opt?.flach) continue;
      if (opt && (k === opt.ohne || k === opt.partner || (opt.panzer && (a.weich || a.stumpf || a.verhau)) || (opt.nurWeich && !a.weich) || (opt.liegt && (a.frei >= LIEGT_FREI || (a.kiste && a.h <= KISTE_STEIG))) || (opt.nied && steigbar(a)))) continue;   // 0.96.0 liegend unter hohen Fahrzeugen durchkriechen
      const dx = x - a.x, dz = z - a.z;
      if (dx * dx + dz * dz > (a.r + r) ** 2) continue;
      const lang = dx * a.ux + dz * a.uz, quer = dx * a.uz - dz * a.ux;   // Lage im Autorahmen
      const ex = Math.max(Math.abs(lang) - a.hl, 0), ez = Math.max(Math.abs(quer) - a.hb, 0);
      if (ex * ex + ez * ez < r * r || (Math.abs(lang) <= a.hl && Math.abs(quer) <= a.hb)) return a;
    }
    return null;
  }
  // Waagerechter Strahl (x0,z0) → (x1,z1) gegen alle Autos: kleinster Anteil t (0..1) mit erlaubt(t, auto) wahr, sonst 1. erlaubt prüft die Höhe.
  strahl(x0, z0, x1, z1, erlaubt = () => true) {
    let best = 1; const dx = x1 - x0, dz = z1 - z0, gesehen = new Set();
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (ZELLE / 2)));
    for (let i = 0; i <= n; i++) {
      const x = x0 + dx * i / n, z = z0 + dz * i / n;
      for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) {
        const l = this.gitter.get(zs(Math.floor(x / ZELLE) + cx, Math.floor(z / ZELLE) + cz)); if (!l) continue;
        for (const k of l) {
          if (gesehen.has(k)) continue; gesehen.add(k);
          const a = this.liste[k]; if (a.weg) continue;
          // Strahl in den Autorahmen drehen, dann Schnitt mit dem Rechteck (Slab-Verfahren)
          const px = (x0 - a.x) * a.uz - (z0 - a.z) * a.ux, pl = (x0 - a.x) * a.ux + (z0 - a.z) * a.uz, dq = dx * a.uz - dz * a.ux, dl = dx * a.ux + dz * a.uz;
          let t0 = 0, t1 = 1, ok = true;
          for (const [p, d, h] of [[pl, dl, a.hl], [px, dq, a.hb]]) {
            if (Math.abs(d) < 1e-12) { if (Math.abs(p) > h) ok = false; continue; }
            let ta = (-h - p) / d, tb = (h - p) / d; if (ta > tb) [ta, tb] = [tb, ta];
            t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
          }
          if (!ok || t0 > t1 || t0 >= best) continue;
          // 0.83.1 Aufbau (Turm, Kabine): schmaler und kürzer als die Wanne – Schüsse knapp über die Wanne hinweg gehen vorbei. erlaubt(t, a, aus, aufbau)
          let u0 = 0, u1 = 1, drin = true;
          for (const [p, d, h] of [[pl, dl, a.hl * AUFBAU_L], [px, dq, a.hb * AUFBAU_B]]) {
            if (Math.abs(d) < 1e-12) { if (Math.abs(p) > h) drin = false; continue; }
            let ta = (-h - p) / d, tb = (h - p) / d; if (ta > tb) [ta, tb] = [tb, ta];
            u0 = Math.max(u0, ta); u1 = Math.min(u1, tb);
          }
          const f = erlaubt(t0, a, t1, drin && u0 <= u1 ? [u0, u1] : null);
          if (f === true) best = t0; else if (typeof f === 'number' && f < best) best = f;
        }
      }
    }
    return best;
  }
}
