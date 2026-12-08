// Eigene Wege der Zombies zu einem Punkt, den sie gehört oder gesehen haben (Geräusch, letzte Sichtstelle, Suchort, Hordenziel): A* auf dem Raster des
// Wegfelds (server/wegfeld.mjs), begehbare Häuser gesperrt (dort führt Innen.lenken). Die Rechenzeit je Server-Tick ist gedeckelt: ist das Budget verbraucht,
// kommt der nächste Zombie einen Tick später dran. Dazu: begrenzte Drehrate und das Erkennen von Hängern.
import { gangFrei } from './ki_gang.mjs';
import { RICHTUNGEN } from './wegfeld.mjs';

export const SUCH_MAX = 9000, TICK_BUDGET = 22000;   // erschlossene Zellen je Suche / je Tick
export const DREH = 7;                               // rad/s: schneller dreht kein Zombie
const NAH_GENUG = 3;                                 // m: so nah muss ein Weg ans Ziel führen, sonst gilt es als unerreichbar
const PFAD_ALT = 6, NEU_FRUEH = 0.5, PRUEF = 0.3;    // s

export class ZombieWege {
  constructor(wf) {
    this.wf = wf; this.rest = TICK_BUDGET; this.suchen = 0;
    this.sp = wf.speicher();
    this.heap = new Int32Array(SUCH_MAX * 8 + 16); this.hw = new Int32Array(this.heap.length); this.hn = 0;
  }
  neuerTick() { this.rest = TICK_BUDGET; }
  rein(c, w) {
    const h = this.heap, v = this.hw; if (this.hn >= h.length) return; let i = this.hn++;
    while (i > 0) { const p = (i - 1) >> 1; if (v[p] <= w) break; h[i] = h[p]; v[i] = v[p]; i = p; }
    h[i] = c; v[i] = w;
  }
  raus() {
    const h = this.heap, v = this.hw, aus = h[0], c = h[--this.hn], w = v[this.hn]; let i = 0;
    for (;;) { let k = 2 * i + 1; if (k >= this.hn) break; if (k + 1 < this.hn && v[k + 1] < v[k]) k++; if (v[k] >= w) break; h[i] = h[k]; v[i] = v[k]; i = k; }
    h[i] = c; v[i] = w; return aus;
  }
  // freie Zelle bei (x, z): die Zelle selbst oder die nächste im Umkreis von 3 Zellen
  freieZelle(x, z) {
    const wf = this.wf, c = wf.zelle(x, z); if (c >= 0 && !wf.zu(c)) return c;
    const i0 = Math.floor(x + wf.ox), j0 = Math.floor(z + wf.oz), n = wf.n; let best = -1, bd = 1e9;
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= n || j >= n || wf.zu(j * n + i)) continue;
      const d = (i - wf.ox + 0.5 - x) ** 2 + (j - wf.oz + 0.5 - z) ** 2; if (d < bd) { bd = d; best = j * n + i; }
    }
    return best;
  }
  // Weg von (x0, z0) nach (x1, z1): { punkte, art: 'da' (reicht bis ans Ziel) | 'teil' (Suchgrenze: bis zur nächstbesten Zelle) }, null = unerreichbar,
  // undefined = Budget dieses Ticks verbraucht (später wieder fragen)
  suche(x0, z0, x1, z1) {
    if (this.rest <= 0) return undefined;
    const wf = this.wf, { n, ox, oz } = wf, s = this.freieZelle(x0, z0), t = this.freieZelle(x1, z1); if (s < 0 || t < 0) return null;
    const { marke, fertig, g, vor } = this.sp, m = ++this.sp.lauf, ti = t % n, tj = (t - ti) / n;
    const schaetz = (i, j) => { const a = Math.abs(i - ti), b = Math.abs(j - tj); return Math.round((a > b ? 5 * a + 2 * b : 5 * b + 2 * a) * 1.2); };   // leicht gierig: viel weniger Zellen
    this.suchen++; this.hn = 0; marke[s] = m; g[s] = 0; vor[s] = -1; this.rein(s, 0);
    let best = s, bd = Infinity, erschlossen = 0, da = false;
    while (this.hn && erschlossen < SUCH_MAX) {
      const c = this.raus(); if (fertig[c] === m) continue; fertig[c] = m; erschlossen++;
      const i = c % n, j = (c - i) / n, d = (i - ti) ** 2 + (j - tj) ** 2;
      if (d < bd) { bd = d; best = c; }
      if (c === t) { da = true; break; }
      for (let r = 0, bits = wf.nach[c]; bits; r++, bits >>= 1) {
        if (!(bits & 1)) continue;
        const k = c + wf.dc[r]; if (fertig[k] === m) continue;
        const v = g[c] + (r < 4 ? 5 : 7); if (marke[k] === m && g[k] <= v) continue;
        marke[k] = m; g[k] = v; vor[k] = c; this.rein(k, v + schaetz(i + RICHTUNGEN[r][0], j + RICHTUNGEN[r][1]));
      }
    }
    this.rest -= erschlossen;
    const mitte = c => { const i = c % n; return { x: i - ox + 0.5, z: (c - i) / n - oz + 0.5 }; };
    const e = mitte(best), nah = Math.hypot(e.x - x1, e.z - z1) <= NAH_GENUG;
    if (!da && !nah && (erschlossen < SUCH_MAX || best === s || Math.hypot(e.x - x1, e.z - z1) > Math.hypot(x0 - x1, z0 - z1) - 2)) return null;   // abgeschlossen oder kein Fortschritt
    const punkte = []; for (let c = best, z = 0; c >= 0 && c !== s && z < 4000; c = vor[c], z++) punkte.push(mitte(c));
    punkte.reverse(); if (!punkte.length) punkte.push(e);
    return { punkte, art: da || nah ? 'da' : 'teil' };
  }
}

const JE_FELD = new WeakMap();   // je Wegfeld (also je Welt) einmal
export function wegeVon(wf) { let w = JE_FELD.get(wf); if (!w) JE_FELD.set(wf, w = new ZombieWege(wf)); return w; }

// Richtung (Winkel) auf dem eigenen Weg von z nach (tx, tz); null = dorthin führt kein Weg. Der Weg wird je Zombie gemerkt (z.pf) und nur neu gesucht,
// wenn das Ziel gewandert ist, er alt oder zu Ende ist
export function wegRichtung(z, tx, tz, ctx) {
  const jetzt = ctx.zeit ?? 0, gerade = Math.atan2(tx - z.x, tz - z.z), dZiel = Math.hypot(tx - z.x, tz - z.z);
  let p = z.pf;
  const nein = z.pfNein;   // eben erst vergeblich gesucht: nicht jeden Tick neu
  if (nein && jetzt < nein.bis && jetzt >= nein.t && Math.hypot(nein.tx - tx, nein.tz - tz) < 1.5) return null;
  const gewandert = p && Math.hypot(p.tx - tx, p.tz - tz) > Math.max(1.5, dZiel * 0.12);
  if (!p || ((gewandert || jetzt >= p.bis) && jetzt - p.t >= NEU_FRUEH)) {
    const r = ctx.wege.suche(z.x, z.z, tx, tz);
    if (r === null) { z.pf = null; if (jetzt > 0) z.pfNein = { tx, tz, t: jetzt, bis: jetzt + 1 + (Number(z.id) % 5) * 0.1 }; return null; }
    if (r) p = z.pf = { punkte: r.punkte, art: r.art, i: 0, tx, tz, t: jetzt, bis: jetzt + PFAD_ALT + (Number(z.id) % 5) * 0.4, pruef: jetzt };
    else if (!p) return gerade;
  }
  const l = p.punkte;
  while (p.i < l.length - 1 && Math.hypot(l[p.i].x - z.x, l[p.i].z - z.z) < 0.6) p.i++;
  if (jetzt >= p.pruef) {   // abkürzen: die fernste geradewegs erreichbare Zelle voraus
    p.pruef = jetzt + PRUEF;
    for (const s of [12, 8, 5, 3, 2, 1]) { const q = l[p.i + s]; if (q && gangFrei(ctx.kollision, z.x, z.z, q.x, q.z, z.ebene ?? 0, 0)) { p.i += s; break; } }
  }
  const q = l[p.i];
  if (p.i >= l.length - 1 && Math.hypot(q.x - z.x, q.z - z.z) < 0.6) {   // am Ende des Wegs
    p.bis = jetzt;
    return p.art === 'da' ? gerade : Math.atan2(q.x - z.x, q.z - z.z);
  }
  return Math.atan2(q.x - z.x, q.z - z.z);
}

// z.blick höchstens DREH rad/s auf w drehen; liefert den Tempofaktor (in engen Kehren langsamer, sonst liefe er große Bögen)
export function lenke(z, w, dt) {
  const d = Math.atan2(Math.sin(w - z.blick), Math.cos(w - z.blick)), max = DREH * dt;
  if (Math.abs(d) <= max) { z.blick = w; return 1; }
  z.blick = Math.atan2(Math.sin(z.blick + Math.sign(d) * max), Math.cos(z.blick + Math.sign(d) * max));
  return Math.max(0.3, Math.cos(Math.abs(d) - max));
}

// Fortschritt messen, während er laufen will (v = gewolltes Tempo in m/s): in 1 s weniger als 0,3 m → hängt (z.haengtN zählt in Folge), der Weg wird neu
// gesucht, und er weicht kurz seitlich aus (z.seitT, abwechselnd links und rechts)
export function haengt(z, dt, v) {
  let m = z.mess;
  if (!m || m.tick !== z.tickNr - 1) { z.mess = { x: z.x, z: z.z, t: 0, tick: z.tickNr }; z.haengtN = 0; return false; }
  m.tick = z.tickNr; m.t += dt; if (m.t < 1 - 1e-6) return false;
  const fest = Math.hypot(z.x - m.x, z.z - m.z) < Math.min(0.3, v * 0.5);
  m.x = z.x; m.z = z.z; m.t = 0;
  if (!fest) { z.haengtN = 0; return false; }
  z.haengtN = (z.haengtN ?? 0) + 1; z.pf = null; z.fw = null; z.pfZwang = 3;
  z.seitT = 0.3 + 0.15 * Math.min(z.haengtN, 3); z.seitR = -(z.seitR || (Number(z.id) % 2 ? 1 : -1));   // 0.99.0 eigenes Feld: z.seite ist bei Soldaten die Seite (Bundeswehr/N), das Minuszeichen machte daraus NaN
  return true;
}
