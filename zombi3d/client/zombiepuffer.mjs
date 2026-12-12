// Zombies aus dem Netzzustand: je Zombie ein Puffer von Zuständen (Serveruhr `takt`), Darstellung etwas in der Vergangenheit, linear interpoliert.
// Gleiches Verfahren wie bei fremden Spielern (netz.mjs), aber für viele kleine Einträge (x, z, blick, anim, typ, lp; Menschen dazu farbe, verwandelte Menschen als Zombie dazu aus).
import { vonCm, stufeZuWinkel } from '../gemeinsam/regeln.mjs';

const PUFFER_MS = 1200;

export class ZombiePuffer {
  constructor() { this.puffer = new Map(); this.zahl = 0; }
  // Aus state.zombies (gefilterte Map) übernehmen; takt = Server-Takt dieses Zustands
  aufnehmen(zombies, takt) {
    const da = new Set();
    zombies.forEach((z, id) => {
      da.add(id);
      let b = this.puffer.get(id); if (!b) { b = { typ: z.typ, farbe: z.farbe ?? 0, aus: z.aus ?? 0, e: [] }; this.puffer.set(id, b); }
      const l = b.e[b.e.length - 1];
      if (l && l.t === takt) return;
      b.e.push({ t: takt, x: vonCm(z.x), z: vonCm(z.z), blick: stufeZuWinkel(z.blick), anim: z.anim, lp: z.lp, eb: z.ebene, merkmal: z.merkmal ?? 0 });
      while (b.e.length > 2 && takt - b.e[0].t > PUFFER_MS) b.e.shift();
    });
    for (const id of [...this.puffer.keys()]) if (!da.has(id)) this.puffer.delete(id);
  }
  // Zustand aller Zombies zur Darstellzeit rt (Server-Takt-Skala); gibt wiederverwendetes Array zurück
  liste(rt) {
    const aus = [];
    for (const [id, b] of this.puffer) {
      const e = b.e; if (!e.length) continue;
      let a = e[0], c = e[e.length - 1];
      for (let i = 0; i < e.length - 1; i++) if (e[i].t <= rt && rt <= e[i + 1].t) { a = e[i]; c = e[i + 1]; break; }
      const f = rt >= c.t ? 1 : rt <= a.t ? 0 : (rt - a.t) / (c.t - a.t);
      let db = c.blick - a.blick; db = Math.atan2(Math.sin(db), Math.cos(db));
      aus.push({ id, typ: b.typ, farbe: b.farbe, aus: b.aus, x: a.x + (c.x - a.x) * f, z: a.z + (c.z - a.z) * f, blick: a.blick + db * f, anim: f >= 1 ? c.anim : a.anim, lp: c.lp, ebene: c.eb, merkmal: f >= 1 ? c.merkmal : a.merkmal });   // 0.99.150 Merkmal (liegt, sitzt …) wie anim erst mit dem Ort: der Server rückt beim Aufstehen den Standort (server/gegner_ki.mjs aufstehenRuecken)
    }
    this.zahl = aus.length;
    return aus;
  }
}
