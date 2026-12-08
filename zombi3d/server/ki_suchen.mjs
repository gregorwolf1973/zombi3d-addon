// Suchen (P6): Nach verlorenem Ziel läuft der Zombie an die letzte Stelle und sucht dann Verstecke (server/verstecke.mjs), Räume der Häuser in der Nähe und die
// Umgebung ab. Mehrere Suchende teilen sich die Orte (belegt). z.suche = { orte: [{ x, z, ebene, art, haus?, id? }], i, t (Restzeit), schau, klemm, best }
import { ZOMBIE_RADIUS, ZA } from '../gemeinsam/regeln.mjs';
import { wert } from './ki_staerke.mjs';
import { gangFrei } from './ki_gang.mjs';
import { wegRichtung, lenke } from './ki_weg.mjs';

export const SUCHE = { haus: 14, versteck: 18, umNah: 4, umFern: 11, da: 1.1, schauS: 1.4, klemmS: 5, tempo: 0.65, belegtS: 15, wegTakt: 0.15 };

export class Suchsystem {
  constructor() { this.belegt = new Map(); this.raeume = null; }
  // Raumplätze je Haus (einmal je Welt gebraucht)
  plaetzeVon(innen, nr) {
    if (!this.raeume) { this.raeume = new Map(); for (const p of innen.zombiePlaetze()) (this.raeume.get(p.haus) ?? this.raeume.set(p.haus, []).get(p.haus)).push(p); }
    return this.raeume.get(nr) ?? [];
  }
  orte(punkt, ctx) {
    const ki = ctx.einst.ki, anzahl = wert(ki, 'sucheOrte'), frei = k => !((this.belegt.get(k) ?? -1) > ctx.zeit), aus = [];
    const nimm = (o, k) => { if (aus.length < anzahl && frei(k)) { this.belegt.set(k, ctx.zeit + SUCHE.belegtS); aus.push(o); } };
    for (const v of ctx.verstecke?.nahe(punkt.x, punkt.z, SUCHE.versteck) ?? []) nimm({ x: v.x, z: v.z, ebene: v.ebene, art: 'versteck', id: v.id }, 'v:' + v.id);
    const innen = ctx.innen;
    if (innen) {
      const haeuser = innen.haeuser.map(h => ({ h, d: Math.hypot(Math.max(h.bbox[0] - punkt.x, 0, punkt.x - h.bbox[2]), Math.max(h.bbox[1] - punkt.z, 0, punkt.z - h.bbox[3])) }))
        .filter(e => e.d < SUCHE.haus && !(ki.staerke === 'leicht' && innen.zu(e.h))).sort((a, b) => a.d - b.d).slice(0, 2);   // leicht: geschlossene Häuser bleiben zu
      for (const { h } of haeuser) {
        const raum = this.plaetzeVon(innen, h.nr).map(p => ({ p, d: Math.hypot(p.x - punkt.x, p.z - punkt.z) + ctx.rnd() * 5 })).sort((a, b) => a.d - b.d).slice(0, Math.ceil(anzahl * 0.7));
        for (const { p } of raum) nimm({ x: p.x, z: p.z, ebene: p.ebene, art: 'raum', haus: innen.haeuser.indexOf(h) }, `r:${p.x}:${p.z}:${p.ebene}`);
      }
    }
    for (let v = 0; v < 24 && aus.length < anzahl; v++) {   // Rest: freie Punkte drumherum
      const w = ctx.rnd() * Math.PI * 2, d = SUCHE.umNah + ctx.rnd() * (SUCHE.umFern - SUCHE.umNah), x = punkt.x + Math.sin(w) * d, z = punkt.z + Math.cos(w) * d;
      if (ctx.kollision.blockiert(x, z, ZOMBIE_RADIUS + 0.2) || (innen?.hausAn(x, z) ?? -1) >= 0) continue;
      nimm({ x, z, ebene: 0, art: 'umgebung' }, `u:${Math.round(x / 3)}:${Math.round(z / 3)}`);
    }
    return aus;
  }
  beginnen(z, punkt, ctx) {
    const orte = this.orte(punkt, ctx);
    z.suche = orte.length ? { orte, i: 0, t: wert(ctx.einst.ki, 'sucheS'), schau: 0, klemm: 0, best: Infinity } : null;
    return !!z.suche;
  }
}

const weiter = s => { s.i++; s.klemm = 0; s.best = Infinity; s.schau = 0; };

// Ein Tick Suche; false = Suche beendet (dann gilt das übrige Verhalten). tempo = Jagdtempo in m/s, gehen = zombieGehen
export function sucheSchritt(z, ctx, dt, tempo, gehen) {
  const s = z.suche;
  if ((s.t -= dt) <= 0 || s.i >= s.orte.length) { z.suche = null; return false; }
  const o = s.orte[s.i], d = Math.hypot(o.x - z.x, o.z - z.z), eb = z.ebene ?? 0; z.zustand = 'suchen';
  if (s.schau > 0) { z.blick += dt * z.drehF; z.anim = ZA.stehen; if ((s.schau -= dt) <= 0) weiter(s); return true; }
  if (d < SUCHE.da && o.ebene === eb && (o.art !== 'versteck' || ctx.kollision.sichtfrei(z.x, z.z, o.x, o.z, eb))) {   // in ein Versteck sieht er nicht durch die Wand: erst durch die Tür
    s.schau = SUCHE.schauS; z.anim = ZA.stehen;
    const wer = o.art === 'versteck' ? ctx.verstecke?.durchsuchen(o.id, z) : null;
    if (wer) { z.suche = null; z.ziel = wer; z.zuletzt = { x: o.x, z: o.z, e: eb }; z.verloren = 0; z.reakT = 0.4; z.blick = Math.atan2(o.x - z.x, o.z - z.z); ctx.gefunden?.(wer, z); }
    return true;
  }
  if (d < s.best - 0.4) { s.best = d; s.klemm = 0; } else if (!(s.gesehen && s.tuer) && (s.klemm += dt) > SUCHE.klemmS) { weiter(s); return true; }   // kommt nicht näher: nächster Ort
  // Weg: gerade, wenn der Körper durchpasst; sonst über die Türen (Haus), aus der Ferne erst zum Eingang, draußen über den eigenen Weg. Nur alle WEG_TAKT s neu (über die Zombies verteilt)
  if ((s.wegT = (s.wegT ?? 0) - dt) <= 0 || s.wegI !== s.i) {
    s.wegT = SUCHE.wegTakt * (0.8 + 0.4 * ((Number(z.id) % 5) / 4)); s.wegI = s.i; s.px = o.x; s.pz = o.z; s.tuer = null; s.weit = false;
    if (o.ebene !== eb || !gangFrei(ctx.kollision, z.x, z.z, o.x, o.z, eb)) {
      const l = ctx.innen?.lenken(z.x, z.z, o.x, o.z, eb, o.ebene);
      if (l) { s.px = l.x; s.pz = l.z; s.tuer = l.tuer; }
      else {
        if (o.haus !== undefined && ctx.innen.hausAn(z.x, z.z) !== o.haus) { const t = ctx.innen.eingang(ctx.innen.haeuser[o.haus], o.x, o.z, z.x, z.z); if (t) { s.px = t.x + t.nx * 1.4; s.pz = t.z + t.nz * 1.4; } }
        s.weit = !!ctx.wege && !(ctx.innen?.hausAn(z.x, z.z) >= 0);
      }
    }
  }
  z.haemmerTuer = s.tuer;
  const v = tempo * SUCHE.tempo, w = s.weit ? wegRichtung(z, s.px, s.pz, ctx) : Math.atan2(s.px - z.x, s.pz - z.z);
  if (w === null) { weiter(s); z.anim = ZA.stehen; return true; }   // dorthin führt kein Weg: nächster Ort
  const kehre = lenke(z, w, dt);
  z.anim = gehen(z, z.blick, v * dt * kehre, ctx) ? (v > 2.5 ? ZA.rennen : ZA.gehen) : ZA.stehen;
  return true;
}
