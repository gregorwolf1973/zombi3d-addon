// 0.74.0 Gefecht: Kriegsschäden zu Spielbeginn, fest aus der Demarkationslinie (gemeinsam/front.mjs schaden()): jenseits der Linie schwer, diesseits nur nahe der Linie.
// Der Server macht, was alle gleich sehen und was zählt: Löcher in den Wänden begehbarer Häuser (echte Öffnungen, server/zerstoerung.mjs – auch zerbrochene
// Haustüren) und ausgebrannte Autos (Wracks ohne Feuer). Zersprungene Fenster, Ruß, Krater, Schutt, Rauch und Tote zeichnet jeder Client selbst aus derselben
// Linie und Saat (client/kriegsschaden.mjs). Einmal je Raum und Linienabstand; die Welt gehört dem Prozess und wird am Raumende zurückgestellt.
import { schaden, hash01, jenseits } from '../gemeinsam/front.mjs';
import { FAHRKLASSE, wrackHoehe, BRAND_RAUCH, turmFliegt } from '../gemeinsam/fahrzeuge.mjs';
import { turmKreis } from '../gemeinsam/turmlage.mjs';
import { KriegsBaeume } from './kriegsbaeume.mjs';
import { FZ_PLATT, FZ_BRAND, FZ_BLAULICHT, FZ_RADIO, FZ_LICHT, FZ_RUSS } from './fahrschema.mjs';

export const ECKE_M = 1.2;   // m: so weit bleibt ein Loch von der Hausecke weg
export const LOECHER_MAX = 140, WRACKS_MAX = 28, WEIT_M = 420;   // höchstens so viele; nur bis WEIT_M jenseits der Linie (dahinter sieht es keiner)
const AUTO_KLASSEN = new Set(['pkw', 'laster', 'bus', 'polizei', 'rtw', 'feuerwehr']);

export class KriegsSchaden {
  constructor(raum) { this.raum = raum; this.d = null; this.loecher = 0; this.wracks = 0; this.haeuser = new Set(); this.baeume = new KriegsBaeume(raum); }
  get an() { return this.raum.einst.spielart === 'gefecht'; }
  // jeden Takt: einmal je Linienabstand anwenden
  schritt(dt = 0) {
    if (!this.an) return; this.baeume.schritt(dt);
    const f = this.raum.gegner?.front; if (!f || f.d === this.d) return;
    this.d = f.d; this.anwenden(f);
  }
  anwenden(f) {
    const t0 = performance.now(), r = this.raum, innen = r.welt.innen, zerst = r.zerst, s = f.saat ?? 0;
    // Häuser: zuerst die nahe der Linie (dort wird gekämpft)
    const kand = [];
    for (const h of innen?.haeuser ?? []) {
      const p = h.plan; if (!p || !(p.ring?.length >= 3) || p.halle || p.lager || this.haeuser.has(h.nr)) continue;
      const c = mitte(p.ring), j = jenseits(f, c); if (j > WEIT_M) continue;
      const st = schaden(f, c.x, c.z); if (!(st >= 0.3) || hash01(h.nr, 1, s) > st * 0.85) continue;
      kand.push({ h, st, j: Math.abs(j) });
    }
    kand.sort((a, b) => a.j - b.j);
    const neu = [];
    for (const { h, st } of kand) {
      if (this.loecher >= LOECHER_MAX) break;
      this.haeuser.add(h.nr);
      const ring = h.plan.ring, zahl = 1 + Math.floor(hash01(h.nr, 2, s) * 3 * st);
      for (let i = 0; i < zahl && this.loecher < LOECHER_MAX; i++) {
        const e = Math.floor(hash01(h.nr, 10 + i, s) * ring.length), a = ring[e], b = ring[(e + 1) % ring.length], breite = 1.1 + 1.4 * hash01(h.nr, 30 + i, s);
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]), rand = (breite / 2 + ECKE_M) / L; if (rand >= 0.5) continue;   // 0.84.1 nie an der Hausecke (sah aus wie eine durchsichtige Ecke)
        const u = rand + (1 - 2 * rand) * hash01(h.nr, 20 + i, s), x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u;
        const loch = zerst.lochReissen(x, h.plan.yf + 1, z, breite, { still: true });   // still: zu Spielbeginn stürzt nichts ein
        if (loch) { this.loecher++; neu.push([h.nr, loch.wi, Math.round(loch.u0 * 100), Math.round(loch.u1 * 100)]); }
      }
    }
    if (neu.length) r.broadcast('wz', { b: [], l: neu, neu: 0 });
    // ausgebrannte Autos (ohne Feuer: sie brennen schon lange nicht mehr)
    const fahr = r.fahr, autos = (fahr?.liste ?? []).filter(g => !g.platt && !g.zivil && g.nr === undefined && AUTO_KLASSEN.has(FAHRKLASSE[g.art]) && !g.insassen.length)
      .map(g => ({ g, j: jenseits(f, g), st: schaden(f, g.x, g.z) })).filter(a => a.j < WEIT_M && a.st > 0.3 && hash01(a.g.k, 3, s) < a.st * 0.7).sort((a, b) => Math.abs(a.j) - Math.abs(b.j));
    for (const { g } of autos) { if (this.wracks >= WRACKS_MAX) break; if (ausbrennen(fahr, r, g)) this.wracks++; }
    this.baeume.anwenden(f);   // 26.12. zuletzt: Die Wracks stehen jetzt fest
    const ms = performance.now() - t0; if (ms > 50) console.log(`[kriegsschaden] ${this.loecher} Löcher, ${this.wracks} Wracks in ${Math.round(ms)} ms`);
  }
}

const mitte = ring => { let x = 0, z = 0; for (const p of ring) { x += p[0]; z += p[1]; } return { x: x / ring.length, z: z / ring.length }; };

// wie FahrSystem.plattmachen(g, 2), aber still (kein Knall, kein Feuer): das Wrack ist längst ausgebrannt
function ausbrennen(fahr, raum, g) {
  if (g.platt) return false;
  g.platt = true; g.v = 0; g.flags = (g.flags & ~(FZ_BLAULICHT | FZ_RADIO | FZ_LICHT | FZ_RUSS)) | FZ_PLATT | FZ_BRAND;
  g.brandAb = performance.now() - (BRAND_RAUCH + 5) * 1000;
  const a = raum.welt.kollision.hind?.liste[g.k]; if (a) { a.platt = true; a.h = wrackHoehe(g.art, g.k, true); }
  if (turmFliegt(g.art)) raum.welt.kollision.setzeTurm(g.k, turmKreis(g.art, g.k, g.x, g.z));   // 0.96.0
  fahr.aktivieren(g);
  return true;
}
