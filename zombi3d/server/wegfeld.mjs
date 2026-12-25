// Wegfeld (Flussfeld) auf einem 1-m-Raster: Wegkosten jeder Zelle zum nächsten gejagten Spieler (Dijkstra mit Eimern, 8 Nachbarn, gerade 5, schräg 7,
// kein Eckenschneiden), Häuser, stehende Baumstämme und dünne Wände zwischen zwei Zellmitten sind gesperrt. Zombies laufen bergab im Feld und steuern dabei die
// fernste Zelle an, die sie geradewegs erreichen – wie `baueFeld`/`feldRichtung` im 2D-Vorbild (dort Kachelkarte 4 m, hier 1 m). Reine Serverlaufzeit.
// Eigene Ziele ohne wahrgenommenen Spieler (Geräusch, letzte Sichtstelle, Suche, Horde): server/ki_weg.mjs auf demselben Raster.
import { ZOMBIE_RADIUS, KARTEN_RAND } from '../gemeinsam/regeln.mjs';
import { imPolygon, UEBER_STAEMME } from '../gemeinsam/kollision.mjs';
import { gangFrei } from './ki_gang.mjs';
import { rahmenVon } from '../gemeinsam/karte.mjs';

const GERADE = 5, SCHRAEG = 7, EIMER = SCHRAEG + 1;
const TIEFE = 90 * GERADE;    // ≈ 90 m: weiter ist das Feld nicht nötig (die Jagd endet bei 64 m; sonst eigene Wege)
const VORAUS = 14, STUFEN = [13, 10, 7, 5, 3, 2, 1];   // so viele Zellen schaut `punkt` höchstens voraus; geprüfte Stufen (fernste zuerst)
export const KANTE_O = 1, KANTE_S = 2;   // Bits in `kante`: Übergang nach Osten (i+1) bzw. Süden (j+1) versperrt
export const RICHTUNGEN = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];   // Reihenfolge der Bits in `nach` (ab 4: schräg)

// Weiter als so viel (m) von jedem Hindernis weg ist eine Zelle samt ihren Nachbarn sicher frei: Körper, halbe Zelle zur Kante und eine Zelle Spielraum
const NAH_RAND = ZOMBIE_RADIUS + 0.05 + 1.2;
// n×n: 1 = in der Nähe eines Hindernisses (nur diese Zellen werden beim Aufbau geprüft; 0.36.0, sonst wächst der Serverstart mit der Kartenfläche)
export function nahMaske(k, halb, n, rand = NAH_RAND) {
  const R = rahmenVon(halb), m = new Uint8Array(n * n);
  const kasten = (x0, z0, x1, z1, r = 0) => {
    const i0 = Math.max(0, Math.floor(x0 - r - rand + R.ox - 0.5)), i1 = Math.min(n - 1, Math.ceil(x1 + r + rand + R.ox - 0.5));
    const j0 = Math.max(0, Math.floor(z0 - r - rand + R.oz - 0.5)), j1 = Math.min(n - 1, Math.ceil(z1 + r + rand + R.oz - 0.5));
    for (let j = j0; j <= j1; j++) if (i1 >= i0) m.fill(1, j * n + i0, j * n + i1 + 1);
  };
  // Kartenrand (Randwand: Kollision.blockiert)
  kasten(R.xw - 5, R.zn - 5, R.xw + KARTEN_RAND, R.zs + 5); kasten(R.xe - KARTEN_RAND, R.zn - 5, R.xe + 5, R.zs + 5); kasten(R.xw - 5, R.zn - 5, R.xe + 5, R.zn + KARTEN_RAND); kasten(R.xw - 5, R.zs - KARTEN_RAND, R.xe + 5, R.zs + 5);
  if (k.grenze) {   // sichtbare Ränder (gemeinsam/grenze.mjs): Kanten und Kästen samt Dicke; Zellen weit draußen sind unerreichbar und müssen nicht geprüft werden
    for (const s of k.grenze.seg) { const l = Math.hypot(s.x1 - s.x0, s.z1 - s.z0), m = Math.max(1, Math.ceil(l / 3)); for (let q = 0; q <= m; q++) { const x = s.x0 + (s.x1 - s.x0) * q / m, z = s.z0 + (s.z1 - s.z0) * q / m; kasten(x, z, x, z, s.halb + 1); } }
    for (const b of k.grenze.kasten) kasten(b.cx, b.cz, b.cx, b.cz, b.r);
  }
  for (const p of k.polys) kasten(p.x0, p.z0, p.x1, p.z1);
  for (const h of k.innen?.haeuser ?? []) kasten(h.bbox[0], h.bbox[1], h.bbox[2], h.bbox[3], 0.5);
  for (const a of k.hind?.liste ?? []) if (!a.weg) kasten(a.x, a.z, a.x, a.z, a.r);
  k.baeume.forEach(([x, z], i) => kasten(x, z, x, z, k.baumR[i]));
  for (const b of k.buesche) kasten(b.x, b.z, b.x, b.z, b.r);
  // 0.99.153 Paket G (Gregor: „Ein Trupp tritt auf der Stelle“): hohe Hecken und Mauern (nicht überkletterbar, gemeinsam/zaeune.mjs) fehlten hier – abseits von Häusern
  // wurden ihre Zellen nie geprüft, Wegfeld und eigene Wege (server/ki_weg.mjs) führten geradewegs hindurch, und Soldaten, Bots und Zombies liefen davor auf der Stelle.
  // Seit 0.99.152 sind Hecken schon ab 1,0 m gesperrt, seitdem trifft es fast jede Hecke. Überkletterbare Stücke bleiben frei (zombieGehen: langsam hinüber).
  for (const s of k.zaeune?.seg ?? []) if (!s.kletter) kasten(Math.min(s.x0, s.x1), Math.min(s.z0, s.z1), Math.max(s.x0, s.x1), Math.max(s.z0, s.z1), s.halb);
  for (const s of k.staemme) kasten(Math.min(s.x0, s.x1), Math.min(s.z0, s.z1), Math.max(s.x0, s.x1), Math.max(s.z0, s.z1), s.r);
  for (const b of k.tg?.kaesten ?? []) kasten(...b);   // 23.12. Rampen und Treppen der Tiefgarage (gemeinsam/tiefgarage.mjs): fehlten hier, Wege führten durch ihre Wände
  if (k.sperre) kasten(k.sperre.cx, k.sperre.cz, k.sperre.cx, k.sperre.cz, Math.hypot(k.sperre.hl, k.sperre.ht));   // stehender Evakuierungsbus
  return m;
}

export class Wegfeld {
  constructor(kollision, halb) {
    const R = rahmenVon(halb); this.k = kollision; this.R = R; this.halb = R.halb; this.ox = R.ox; this.oz = R.oz; this.n = Math.round(R.g);
    const n = this.n;
    this.gesperrt = new Uint8Array(n * n); this.kante = new Uint8Array(n * n);
    this.stamm = new Uint8Array(n * n);   // Zellen auf liegenden Stämmen: Zombies steigen drüber (nicht gesperrt), Bots gehen herum (server/botweg.mjs)
    const nah = this.nah = nahMaske(kollision, R, n);
    for (let j = 0, c = 0; j < n; j++) for (let i = 0; i < n; i++, c++) if (nah[c]) this.zellePruefen(i, j);
    for (let j = 0, c = 0; j < n; j++) for (let i = 0; i < n; i++, c++) if (nah[c]) this.kantePruefen(i, j);
    this.haus = new Uint8Array(n * n);   // Zellen in begehbaren Häusern: hinein führen die Türen (Innen.lenken), nicht das Raster
    for (const h of kollision.innen?.haeuser ?? []) {
      const [x0, z0, x1, z1] = h.bbox;
      for (let j = Math.max(0, Math.floor(z0 + R.oz)); j <= Math.min(n - 1, Math.floor(z1 + R.oz)); j++) for (let i = Math.max(0, Math.floor(x0 + R.ox)); i <= Math.min(n - 1, Math.floor(x1 + R.ox)); i++)
        if (imPolygon(h.ring, i - R.ox + 0.5, j - R.oz + 0.5)) this.haus[j * n + i] = 1;
    }
    this.nach = new Uint8Array(n * n);   // je Zelle: in welche der 8 Richtungen geht es weiter (vorab, damit die Suchen schnell bleiben)
    for (let j = 0, c = 0; j < n; j++) for (let i = 0; i < n; i++, c++) if (nah[c] || i === 0 || j === 0 || i === n - 1 || j === n - 1) this.nachPruefen(i, j); else this.nach[c] = 255;
    this.dc = RICHTUNGEN.map(([di, dj]) => dj * n + di);
    this.feld = new Int16Array(n * n).fill(-1); this.quelle = new Int16Array(n * n);
    this.eimer = Array.from({ length: EIMER }, () => []);
  }
  // Arbeitsspeicher der Wegsuchen auf diesem Raster (server/ki_weg.mjs, server/botweg.mjs): sie laufen nacheinander und teilen ihn sich; `lauf` zählt je Suche
  speicher() { const N = this.n * this.n; return (this._sp ??= { marke: new Int32Array(N), fertig: new Int32Array(N), g: new Int32Array(N), vor: new Int32Array(N), q: new Int32Array(N), lauf: 0 }); }
  zellePruefen(i, j) {
    const c = j * this.n + i, x = i - this.ox + 0.5, z = j - this.oz + 0.5;
    this.gesperrt[c] = this.k.blockiert(x, z, ZOMBIE_RADIUS + 0.05, 0, UEBER_STAEMME) ? 1 : 0;
    this.stamm[c] = this.k.staemme.length && this.k.stammTrifft(x, z, ZOMBIE_RADIUS + 0.05) ? 1 : 0;
  }
  // Passt der Körper auch zwischen zwei freien Zellmitten durch? (12-cm-Zäune und Wandsplitter liegen sonst unbemerkt dazwischen)
  kantePruefen(i, j) {
    const n = this.n, c = j * n + i, x = i - this.ox + 0.5, z = j - this.oz + 0.5; let b = 0;
    if (!this.gesperrt[c]) {
      if (i + 1 < n && !this.gesperrt[c + 1] && this.k.blockiert(x + 0.5, z, ZOMBIE_RADIUS, 0, UEBER_STAEMME)) b |= KANTE_O;
      if (j + 1 < n && !this.gesperrt[c + n] && this.k.blockiert(x, z + 0.5, ZOMBIE_RADIUS, 0, UEBER_STAEMME)) b |= KANTE_S;
    }
    this.kante[c] = b;
  }
  // Sperrfläche im Umkreis r um (x, z) neu bestimmen (ein Fahrzeug steht jetzt woanders, server/fahren.mjs)
  // nurNah: nur Zellen prüfen, die in der Nähe eines Hindernisses liegen (die Maske vom Aufbau; für Werkzeuge, die ohne Ortsangabe die ganze Fläche neu rechnen)
  neuBerechnen(x, z, r, nurNah = false) {
    const { n, ox, oz } = this, i0 = Math.max(0, Math.floor(x - r + ox)), i1 = Math.min(n - 1, Math.floor(x + r + ox)), j0 = Math.max(0, Math.floor(z - r + oz)), j1 = Math.min(n - 1, Math.floor(z + r + oz));
    const nm = nurNah ? this.nah : null;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (!nm || nm[j * n + i]) this.zellePruefen(i, j);
    for (let j = Math.max(0, j0 - 1); j <= j1; j++) for (let i = Math.max(0, i0 - 1); i <= i1; i++) if (!nm || nm[j * n + i]) this.kantePruefen(i, j);
    for (let j = Math.max(0, j0 - 2); j <= Math.min(n - 1, j1 + 1); j++) for (let i = Math.max(0, i0 - 2); i <= Math.min(n - 1, i1 + 1); i++) if (!nm || nm[j * n + i] || i === 0 || j === 0 || i === n - 1 || j === n - 1) this.nachPruefen(i, j);
  }
  // 25.12. Haus teilweise eingestürzt oder wieder aufgebaut: ganz = voller Umriss, steht = Umriss der stehenden Teile (null: nicht begehbar, dort sperrt der Block)
  hausNeu(ganz, steht) {
    const { ox, oz, n } = this, xs = ganz.map(p => p[0]), zz = ganz.map(p => p[1]);
    for (let j = Math.max(0, Math.floor(Math.min(...zz) + oz)); j <= Math.min(n - 1, Math.floor(Math.max(...zz) + oz)); j++) for (let i = Math.max(0, Math.floor(Math.min(...xs) + ox)); i <= Math.min(n - 1, Math.floor(Math.max(...xs) + ox)); i++) { const x = i - ox + 0.5, z = j - oz + 0.5; if (imPolygon(ganz, x, z)) this.haus[j * n + i] = steht && imPolygon(steht, x, z) ? 1 : 0; }
  }
  nachPruefen(i, j) { const c = j * this.n + i; let b = 0; RICHTUNGEN.forEach(([di, dj], r) => { if (this.schritt(c, i, j, di, dj) >= 0) b |= 1 << r; }); this.nach[c] = b; }
  zelle(x, z) { const i = Math.floor(x + this.ox), j = Math.floor(z + this.oz); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i; }
  zu(c) { return this.gesperrt[c] || this.haus[c]; }
  // Geht es von Zelle c (i, j) einen Schritt (di, dj) weiter? Ziel frei, Kante frei, schräg: beide Nachbarn frei (nicht um Ecken schneiden)
  schritt(c, i, j, di, dj) {
    const n = this.n, a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= n || b >= n) return -1;
    const m = b * n + a; if (this.zu(m)) return -1;
    const k = this.kante;
    if (!di || !dj) return k[di + dj > 0 ? c : m] & (di ? KANTE_O : KANTE_S) ? -1 : m;
    const quer = c + di, hoch = c + dj * n;   // beide Umwege um die Ecke müssen offen sein
    if (this.zu(quer) || this.zu(hoch)) return -1;
    if (k[di > 0 ? c : quer] & KANTE_O || k[di > 0 ? hoch : m] & KANTE_O || k[dj > 0 ? c : hoch] & KANTE_S || k[dj > 0 ? quer : m] & KANTE_S) return -1;
    return m;
  }
  // punkte: [{x, z, sid?}] (Spieler, die gerade gejagt werden; sid: wessen Punkt es ist)
  bauen(punkte) {
    const { feld, quelle, eimer, nach, dc } = this;
    feld.fill(-1); for (const e of eimer) e.length = 0;
    this.punkte = punkte;
    let offen = 0;
    punkte.forEach((p, k) => { const c = this.zelle(p.x, p.z); if (c >= 0 && feld[c] < 0) { feld[c] = 0; quelle[c] = k; eimer[0].push(c); offen++; } });
    for (let w = 0; offen > 0; w++) {
      const e = eimer[w % EIMER];
      for (let q = 0; q < e.length; q++) {
        const c = e[q]; offen--;
        if (feld[c] !== w || w >= TIEFE) continue;   // inzwischen kürzer erreicht
        for (let r = 0, bits = nach[c]; bits; r++, bits >>= 1) {
          if (!(bits & 1)) continue;
          const m = c + dc[r], v = w + (r < 4 ? GERADE : SCHRAEG);
          if (feld[m] >= 0 && feld[m] <= v) continue;
          feld[m] = v; quelle[m] = quelle[c]; eimer[v % EIMER].push(m); offen++;
        }
      }
      e.length = 0;
    }
  }
  // günstigster Nachbar der Zelle c (Gleichstand: der zum Ziel (zx, zz) nähere) oder −1
  tiefer(c, zx, zz) {
    const { n, feld, ox, oz, dc } = this, i = c % n, j = (c - i) / n; let best = -1, bw = feld[c] < 0 ? Infinity : feld[c], bd = Infinity;
    for (let r = 0, bits = this.nach[c]; bits; r++, bits >>= 1) {
      if (!(bits & 1)) continue;
      const m = c + dc[r], w = feld[m]; if (w < 0 || w > bw) continue;
      const d = Math.hypot(zx - (i + RICHTUNGEN[r][0] - ox + 0.5), zz - (j + RICHTUNGEN[r][1] - oz + 0.5));
      if (w < bw || (best >= 0 && d < bd)) { bw = w; best = m; bd = d; }
    }
    return best;
  }
  // Wegpunkt {x, z} für einen Zombie bei (x, z): die fernste Zelle des Wegs bergab, die er geradewegs erreicht (sonst die nächste); null: kein Weg im Feld.
  // sid: nur, wenn der Weg wirklich zu diesem Spieler führt
  punkt(x, z, zx, zz, sid = null) {
    const { n, ox, oz } = this; let c = this.zelle(x, z); if (c < 0) return null;
    const kette = [];
    for (let s = 0; s < VORAUS; s++) { const m = this.tiefer(c, zx, zz); if (m < 0) break; kette.push(m); c = m; if (this.feld[m] === 0) break; }
    if (!kette.length) return null;
    if (sid !== null && this.punkte?.[this.quelle[kette[kette.length - 1]]]?.sid !== sid) return null;
    const mitte = m => ({ x: m % n - ox + 0.5, z: Math.floor(m / n) - oz + 0.5 });
    for (const s of STUFEN) { if (s >= kette.length) continue; const p = mitte(kette[s]); if (gangFrei(this.k, x, z, p.x, p.z, 0, 0)) return p; }
    return mitte(kette[0]);
  }
  // Richtung (Winkel wie `blick`: sin = x, cos = z) zum Wegpunkt oder null
  richtung(x, z, zx, zz, sid = null) { const p = this.punkt(x, z, zx, zz, sid); return p ? Math.atan2(p.x - x, p.z - z) : null; }
  // Wegstrecke in Metern bis zum nächsten Ziel (−1: nicht im Feld)
  wert(x, z) { const c = this.zelle(x, z); return c < 0 || this.feld[c] < 0 ? -1 : this.feld[c] / GERADE; }
}
