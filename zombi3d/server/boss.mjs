// 0.65.0 Boss-Zombies: höchstens einer zur Zeit. Er erscheint außer Sicht, wenn es nicht mehr Tag ist (Tagruhe: nie) und die Wartezeit um ist,
// beim Großangriff (server/militaer.mjs) oder über das Testmenü. Er wittert Spieler und zieht auf sie zu. Wer ihn erledigt, findet reiche Beute.
// Werte: einst.boss { an, abstand (min), lp (×), schaden (×), angriff }; Maße und Arten: gemeinsam/boss.mjs.
import { BOSSE, BOSS_ARTEN } from '../gemeinsam/boss.mjs';
import { ZOMBIE_TYPEN, ZOMBIE_RADIUS, KOERPER_RADIUS } from '../gemeinsam/regeln.mjs';

const WITTERN_S = 3, NEU_VERSUCH_S = 30, ERSTER_ANTEIL = 0.5;   // s; der erste kommt nach dem halben Abstand
export const BOSS_PUNKTE = 10;   // zählt wie so viele erledigte Zombies

export class BossSystem {
  constructor(raum) { this.raum = raum; this.nr = 0; this.neuStart(); }
  neuStart() { this.t = null; this.witternT = 0; }
  get einst() { return this.raum.einst.boss ?? { an: false }; }
  lebt() { for (const z of this.raum.zombies.liste.values()) if (z.boss && !z.tot) return z; return null; }
  spielende() { return new Map([...this.raum.lauf].filter(([, l]) => !l.unten)); }
  // Boss rufen: art (BOSS_ARTEN) oder abwechselnd; ort { x, z } oder außer Sicht um die Spieler. null: es gibt schon einen oder es ist kein Platz
  rufen(art = null, ort = null) {
    const zs = this.raum.zombies, e = this.einst; if (this.lebt()) return null;
    const p = ort ?? zs.spawnPunkt(this.spielende(), 55); if (!p) return null;
    if (!BOSSE[art]) art = BOSS_ARTEN[this.nr++ % BOSS_ARTEN.length];
    const B = BOSSE[art], z = zs.spawn(p.x, p.z, ZOMBIE_TYPEN.indexOf(art), 0, {}, 0);
    z.boss = art; z.lp = z.lpMax = Math.round(this.raum.einst.zombieLp * (e.lp ?? 30) * B.lp); z.schadenF = (e.schaden ?? 3) * B.schaden; z.tempoF = B.tempo; z.zaeh = 1;
    this.witternT = 0;
    this.raum.broadcast('meldung', `⚠️ ${B.name} ist aufgetaucht!`);
    return z;
  }
  schritt(dt) {
    const z = this.lebt();
    if (z) {   // er wittert: ohne Ziel zieht er zum nächsten Spieler
      if ((this.witternT -= dt) > 0) return; this.witternT = WITTERN_S;
      if (z.ziel) return;
      let best = null, bd = Infinity; for (const l of this.spielende().values()) { const d = Math.hypot(l.x - z.x, l.z - z.z); if (!l.versteckt && !l.suUnsichtbar && d < bd) { best = l; bd = d; } }
      if (best) { z.punkt = { x: best.x, z: best.z, e: best.ebene ?? 0 }; z.punktSuche = true; z.punktEilig = true; z.suche = null; z.angreifer = this.raum.zombies.zeit + 60; }
      return;
    }
    const e = this.einst; if (!e.an || !this.raum.zombies.nachschubAn || !this.spielende().size || this.raum.zeit?.ruhe()) return;
    this.t ??= e.abstand * 60 * ERSTER_ANTEIL;
    if ((this.t -= dt) <= 0) this.t = this.rufen() ? e.abstand * 60 : NEU_VERSUCH_S;
  }
  // Der Schlag eines Bosses schleudert die Figur ein Stück zurück (nicht aus dem Fahrzeug, nie durch Wände)
  stoss(id, z) {
    const l = this.raum.lauf.get(id), B = BOSSE[z.boss]; if (!l || !B || l.unten || l.fz != null || l.anBord || l.versteckt || l.suUnsichtbar || l.suUnsterblich || l.schutzT > 0) return;
    const dx = l.x - z.x, dz = l.z - z.z, d = Math.hypot(dx, dz) || 1, k = this.raum.welt.kollision, n = Math.ceil(B.stoss / 0.2);
    for (let i = 0; i < n; i++) [l.x, l.z] = k.bewege(l.x, l.z, l.x + dx / d * B.stoss / n, l.z + dz / d * B.stoss / n, KOERPER_RADIUS, l.ebene ?? 0);
  }
  // Boss erledigt: Beute rund um den Körper, Punkte für den Schützen
  gefallen(z, jager) {
    const r = this.raum, l = r.lauf.get(jager) ?? [...r.lauf.values()][0]; if (!l) return;
    const beute = [{ id: 'medikit', n: 1 }, { id: 'spritze', n: 1 }, { id: 'granate', n: 2 }, ...[0, 1, 2].map(() => r.zufallsfunde.ziehe('zombie', l, 0.15, 1))];
    beute.forEach((item, i) => {
      const w = i / beute.length * Math.PI * 2; let x = z.x + Math.sin(w) * 1.4, y = z.z + Math.cos(w) * 1.4;
      if (r.welt.kollision.blockiert(x, y, ZOMBIE_RADIUS, z.ebene ?? 0)) { x = z.x; y = z.z; }
      r.boden.legeHin(item, x, y, z.ebene ?? 0);
    });
    for (let i = 1; i < BOSS_PUNKTE; i++) r.punkte.zombie(jager);
    r.broadcast('meldung', `${BOSSE[z.boss].name} ist besiegt! Beute liegt bei seinem Körper.`);
    this.t = this.einst.abstand * 60;
  }
}
