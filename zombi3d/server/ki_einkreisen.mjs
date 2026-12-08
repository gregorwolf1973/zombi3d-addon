// Einkreisen (P6): Die Angreifer eines Ziels (Mensch oder Bot) bekommen Plätze rund um das Ziel – innen die Angriffsplätze, außen Warteplätze – statt in einer
// Kette hintereinander zu laufen. Verteilt wird je Ziel alle TAKT s; jeder Zombie bekommt z.platz = { ring (0 innen, 1 außen), w (Winkel vom Ziel aus), r }.
// Plätze in Wänden oder ohne Sicht vom Ziel aus entfallen. Gelaufen wird in zombie_ki.mjs über `wegpunkt` (Bogen um das Ziel herum). Winkel wie `blick`: sin = x, cos = z.
import { ZOMBIE_RADIUS, ROLLE } from '../gemeinsam/regeln.mjs';
import { wert } from './ki_staerke.mjs';

export const RING_NAH = 1.15, RING_FERN = 2.7;   // m Abstand vom Ziel (nah: innerhalb der Angriffsreichweite)
export const BOGEN = 2.8;                       // m: Radius des Bogens um das Ziel (außerhalb von NAH_DIREKT, sonst käme keiner herum)
export const NAH_DIREKT = 2.2;               // m: so dicht dran wird nicht mehr umgangen – Gesicht zum Ziel, direkt drauf, nie zurück
export const PLAETZE_FERN = 12, UMKREIS = 14, TAKT = 0.3;
const GLEICH_BONUS = 0.4, DRANG = 3;           // rad: alten Platz behalten; Gewicht, mit dem sich die Angreifer auseinanderhalten

export const winkel = a => Math.atan2(Math.sin(a), Math.cos(a));

// Freie Plätze um das Ziel: [{ ring, w, r, i }]
export function plaetze(ziel, kollision, nah = 8, fern = PLAETZE_FERN, dreh = 0) {
  const aus = [], eb = ziel.ebene ?? 0;
  for (const [ring, n, r] of [[0, nah, RING_NAH], [1, fern, RING_FERN]]) for (let i = 0; i < n; i++) {
    const w = winkel(dreh + (i + ring * 0.5) / n * Math.PI * 2), x = ziel.x + Math.sin(w) * r, z = ziel.z + Math.cos(w) * r;
    if (kollision && (kollision.blockiert(x, z, ZOMBIE_RADIUS, eb) || !kollision.sichtfrei(ziel.x, ziel.z, x, z, eb))) continue;
    aus.push({ ring, w, r, i });
  }
  return aus;
}

// Reine Verteilung. angreifer: [{ id, x, z, wunsch? (bevorzugter Winkel), platz? (bisher) }], frei: Plätze aus `plaetze`. Der nächste wählt zuerst;
// jeder nimmt einen Platz nahe seinem eigenen Winkel, der zugleich Abstand zu den schon vergebenen hält (Lücke 360°/Anzahl, höchstens 120°). Ergebnis: Map id → Platz
export function verteilen(angreifer, frei, ziel) {
  const aus = new Map(), belegt = [], offen = frei.slice();
  const sortiert = angreifer.map(a => ({ a, d: Math.hypot(a.x - ziel.x, a.z - ziel.z) })).sort((p, q) => p.d - q.d || (p.a.id < q.a.id ? -1 : 1));
  const luecke = Math.min(Math.PI * 2 / 3, Math.PI * 2 / Math.max(2, angreifer.length));
  for (const { a } of sortiert) {
    const eigen = a.wunsch ?? Math.atan2(a.x - ziel.x, a.z - ziel.z);
    let ring = 0; if (!offen.some(p => p.ring === 0)) ring = 1;
    let best = -1, bw = Infinity;
    offen.forEach((p, k) => {
      if (p.ring !== ring) return;
      let eng = Math.PI; for (const b of belegt) if (b.ring === ring) eng = Math.min(eng, Math.abs(winkel(p.w - b.w)));
      let kosten = Math.abs(winkel(p.w - eigen)) + DRANG * Math.max(0, luecke - eng);
      if (a.platz && a.platz.ring === p.ring && Math.abs(winkel(p.w - a.platz.w)) < 0.3) kosten -= GLEICH_BONUS;
      if (kosten < bw - 1e-9) { bw = kosten; best = k; }
    });
    if (best < 0) continue;   // mehr Angreifer als Plätze: ohne Platz hinterher
    const p = offen.splice(best, 1)[0]; belegt.push(p); aus.set(a.id, p);
  }
  return aus;
}

// Winkel hinter dem Rücken des Ziels (Schleicher): schräg links oder rechts hinten, je Zombie gleich
export const hinterWinkel = (z, ziel) => winkel((ziel.blick ?? 0) + Math.PI + (Number(z.id) % 3 - 1) * 0.6);

export class Einkreisen {
  constructor() { this.t = 0; }
  schritt(dt, lebende, spieler, kollision, ki) {
    if ((this.t -= dt) > 0) return; this.t = TAKT;
    const je = new Map();
    for (const z of lebende) {
      const p = z.ziel && !z.liegt ? spieler.get(z.ziel) : null;
      if (!p || (p.ebene ?? 0) !== (z.ebene ?? 0) || Math.hypot(p.x - z.x, p.z - z.z) > UMKREIS) { z.platz = null; continue; }
      let l = je.get(z.ziel); if (!l) je.set(z.ziel, l = []); l.push(z);
    }
    for (const [sid, liste] of je) {
      const p = spieler.get(sid);
      const a = liste.map(z => ({ id: z.id, x: z.x, z: z.z, platz: z.platz, wunsch: z.rolle === ROLLE.schleicher ? hinterWinkel(z, p) : undefined }));
      // so viele Innenplätze wie Angreifer (mindestens 3), gedreht auf den Nächsten – so schließt sich der Ring gleichmäßig; an Wänden das volle Raster
      const max = wert(ki, 'ringNah'), n = Math.max(3, Math.min(max, a.length)), erster = a.reduce((b, c) => (Math.hypot(c.x - p.x, c.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? c : b));
      const dreh = Math.atan2(erster.x - p.x, erster.z - p.z);
      let frei = plaetze(p, kollision, n, PLAETZE_FERN, dreh);
      if (frei.filter(q => q.ring === 0).length < Math.min(a.length, n)) frei = plaetze(p, kollision, max, PLAETZE_FERN, dreh);
      const m = verteilen(a, frei, p);
      for (const z of liste) z.platz = m.get(z.id) ?? null;
    }
  }
}

// Wohin läuft ein Zombie mit Platz, solange er noch anrückt (weiter als NAH_DIREKT)? { x, z, warten } oder null (geradewegs auf das Ziel zu). Weit weg: seitlich versetzt ankommen; nah, aber auf der
// falschen Seite: im Bogen herum statt durch das Ziel; Warteplatz erreicht: stehen.
export function wegpunkt(z, ziel, platz) {
  const dx = z.x - ziel.x, dz = z.z - ziel.z, d = Math.hypot(dx, dz), eigen = Math.atan2(dx, dz), diff = winkel(platz.w - eigen);
  if (d > UMKREIS) return null;
  const punkt = (w, r) => ({ x: ziel.x + Math.sin(w) * r, z: ziel.z + Math.cos(w) * r, warten: false });
  if (Math.abs(diff) < 0.35) {
    if (platz.ring === 0) return d <= platz.r + 1.2 ? punkt(platz.w, platz.r) : null;
    const q = punkt(platz.w, platz.r); q.warten = Math.hypot(q.x - z.x, q.z - z.z) < 0.45; return q;
  }
  const w = eigen + Math.max(-0.7, Math.min(0.7, diff));   // Bogen außerhalb der Angriffsreichweite, sonst bliebe er vorne hängen
  return punkt(w, d > 5 ? Math.max(d * 0.65, BOGEN) : Math.max(BOGEN, Math.min(d, platz.r + 2.5)));
}
