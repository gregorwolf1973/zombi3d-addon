// Wege der Bots (server/bots.mjs). Draußen: Breitensuche auf dem 1-m-Raster des Wegfelds (gesperrte Zellen von dort, begehbare Häuser zusätzlich gesperrt –
// hinein geht es nur durch die Haustür), vom Ziel zum Bot, bricht ab, sobald der Bot erreicht ist. Drinnen: Raumgraph, Türen und Treppe über Innen.lenken
// (wie die Zombies, gemeinsam/innenwelt.mjs). geheZu setzt nur die Eingabe des Bots (b.ein); gelaufen wird wie bei Menschen über bewegeSpieler.
import { imPolygon } from '../gemeinsam/kollision.mjs';
import { BARR_REICH } from '../gemeinsam/barrikade.mjs';
import { eckeSchritt } from './eckesichern.mjs';

const MAX_ZELLEN = 12000;      // Abbruch der A*-Suche (erschlossene Zellen; gezielt reicht das auch für lange Wege)
export const WP_TAKT = 0.3;    // s: so oft wird der nächste Wegpunkt neu bestimmt
export const PFAD_TAKT = 1.6;  // s: frühestens dann wird ein Weg draußen neu gesucht (oder wenn das Ziel > 3 m gewandert ist)
const TUER_REICH = 2.2;        // m: ab hier öffnet der Bot eine geschlossene Haustür

export class BotWeg {
  constructor(welt) {
    const wf = welt.wegfeld, n = wf.n;
    this.wf = wf; this.n = n; this.ox = wf.ox; this.oz = wf.oz; this.pfade = 0;
    // Zellen in begehbaren Häusern: dieselben wie im Wegfeld (nur bei fremden Innendaten neu bestimmt)
    this.haus = welt.innen && welt.innen === wf.k?.innen ? wf.haus : new Uint8Array(n * n);
    if (this.haus !== wf.haus) for (const h of welt.innen?.haeuser ?? []) {
      const [x0, z0, x1, z1] = h.bbox;
      for (let j = Math.max(0, Math.floor(z0 + this.oz)); j <= Math.min(n - 1, Math.floor(z1 + this.oz)); j++) for (let i = Math.max(0, Math.floor(x0 + this.ox)); i <= Math.min(n - 1, Math.floor(x1 + this.ox)); i++)
        if (imPolygon(h.ring, i - this.ox + 0.5, j - this.oz + 0.5)) this.haus[j * n + i] = 1;
    }
    this.sp = wf.speicher();
    this.heap = new Int32Array(MAX_ZELLEN * 8 + 16); this.hw = new Int32Array(this.heap.length); this.hn = 0;
  }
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
  verwerfen() { this.hg?.clear(); this.hgBasis?.clear(); }   // Zimmertüren abgeschlossen/aufgeschlossen (Geheimnisse): alle Hausraster neu
  zelle(x, z) { const i = Math.floor(x + this.ox), j = Math.floor(z + this.oz); return i < 0 || j < 0 || i >= this.n || j >= this.n ? -1 : j * this.n + i; }
  zu(c) { return c < 0 || this.wf.gesperrt[c] || this.wf.stamm?.[c] || this.haus[c]; }   // um liegende Stämme gehen Bots herum
  mitte(c) { const i = c % this.n; return { x: i - this.ox + 0.5, z: (c - i) / this.n - this.oz + 0.5 }; }
  // freie Zelle bei (x, z): die Zelle selbst oder die nächste im Umkreis von 3 Zellen
  freieZelle(x, z) {
    const c = this.zelle(x, z); if (c >= 0 && !this.zu(c)) return c;
    const i0 = Math.floor(x + this.ox), j0 = Math.floor(z + this.oz), n = this.n; let best = -1, bd = 1e9;
    for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) {
      const i = i0 + di, j = j0 + dj; if (i < 0 || j < 0 || i >= n || j >= n || this.zu(j * n + i)) continue;
      const d = (i - this.ox + 0.5 - x) ** 2 + (j - this.oz + 0.5 - z) ** 2; if (d < bd) { bd = d; best = j * n + i; }
    }
    return best;
  }
  // Gerade Strecke frei? (alle 0,4 m eine Probe im Raster; die Sperrzellen enthalten schon den Körperradius)
  frei(x0, z0, x1, z1) {
    const l = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.ceil(l / 0.4));
    for (let i = 0; i <= k; i++) { const f = i / k; if (this.zu(this.zelle(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f))) return false; }
    return true;
  }
  // ---- im Haus: eigenes 0,25-m-Raster je Haus, Geschoss und Zustand der Haustür (Körperradius des Spielers; das Raster der Zombies in Innen.pfad rechnet mit 0,4 m
  // und kommt durch schmale Flure nicht). Im Erdgeschoss reicht es 2 m über den Umriss hinaus: der Weg führt durch die offene Haustür bis vor das Haus.
  // Aufbau in Scheiben (je Aufruf höchstens ~6 ms): das Basisraster gilt je Haus, Geschoss und `stand`; ein anderer Türzustand rechnet nur die Zellen um die Türen neu
  // (vorher: Gesamtneubau mit bis zu 89 ms bei jedem Türöffnen). Solange das Raster nicht fertig ist, gibt hausGitter null zurück (der Aufrufer geht dann geradeaus).
  hausGitter(welt, hk, eb, sofort = false) {
    const innen = welt.innen, k = welt.kollision, h = innen.haeuser[hk], ST = 0.25;
    const bkey = hk * 16 + eb + '#' + (h.stand ?? 0);   // stand zählt Wandlöcher und zerstörte Möbel (stueckeBauen): ohne sie plante der Bot nach einem Kanonenloch durch die alte Wand
    let key = bkey + (innen.zu(h) ? 'z' : 'o');
    if (h.zugaenge) key += '|' + h.zugaenge.map(d => (innen.zugangZu(d) ? 1 : 0)).join('');   // Safehouse: auch die Seitentüren zählen
    let G = (this.hg ??= new Map()).get(key); if (G) return G;
    const zelle = (B, i, j) => { const x = B.x0 + i * ST, z = B.z0 + j * ST; innen.whgFrei = true; const zu = k.blockiert(x, z, 0.31, eb) || (eb > 0 && !imPolygon(h.ring, x, z)); innen.whgFrei = false; return zu ? 1 : 0; };   // Wohnungstüren (Hochhaus) öffnet er im Gehen
    const bm = (this.hgBasis ??= new Map());
    let B = bm.get(bkey);
    if (!B) {
      const RAND = 2, nx = Math.ceil((h.bbox[2] - h.bbox[0] + 2 * RAND) / ST) + 1, nz = Math.ceil((h.bbox[3] - h.bbox[1] + 2 * RAND) / ST) + 1;
      B = { ST, x0: h.bbox[0] - RAND, z0: h.bbox[1] - RAND, nx, nz, blk: new Uint8Array(nx * nz), i: 0 };   // im Erdgeschoss 2 m über den Umriss hinaus: der Weg führt durch die offene Haustür bis vor das Haus
      bm.set(bkey, B); if (bm.size > 40) bm.delete(bm.keys().next().value);
    }
    if (B.i < B.nx) {
      const t0 = performance.now(), frist = this.gitterRest ?? 6;   // 23.12. gitterRest: höchstens 6 ms je Takt für alle Bots zusammen (server/bots.mjs schritt), vorher je Bot
      while (B.i < B.nx && (sofort || performance.now() - t0 < frist)) { const i = B.i++; for (let j = 0; j < B.nz; j++) B.blk[i * B.nz + j] = zelle(B, i, j); }
      if (!sofort && this.gitterRest != null) this.gitterRest -= performance.now() - t0;
      if (B.i < B.nx) return null;
    }
    const blk = B.blk.slice();
    for (const d of h.zugaenge ? [h.haustuer, ...h.zugaenge] : [h.haustuer]) {   // Zellen um die Türen im jetzigen Zustand
      if (!d) continue;
      for (let i = Math.max(0, Math.floor((d.x - 1.8 - B.x0) / ST)); i <= Math.min(B.nx - 1, Math.ceil((d.x + 1.8 - B.x0) / ST)); i++)
        for (let j = Math.max(0, Math.floor((d.z - 1.8 - B.z0) / ST)); j <= Math.min(B.nz - 1, Math.ceil((d.z + 1.8 - B.z0) / ST)); j++) blk[i * B.nz + j] = zelle(B, i, j);
    }
    G = { ST, x0: B.x0, z0: B.z0, nx: B.nx, nz: B.nz, blk, felder: new Map() };
    this.hg.set(key, G); if (this.hg.size > 200) this.hg.delete(this.hg.keys().next().value);
    return G;
  }
  // Nächster Wegpunkt im Haus hk (Geschoss eb) von (x0,z0) zum Punkt (gx,gz): Breitensuche vom Ziel (je Zielzelle kurz gemerkt), vom Bot aus so weit voraus,
  // wie der Körper in gerader Linie durchkommt. null = kein Weg
  hausPfad(welt, hk, eb, x0, z0, gx, gz) {
    const G = this.hausGitter(welt, hk, eb); if (!G) return null;
    const { ST, nx, nz, blk } = G;
    const frei = (x, z, r) => {
      const i0 = Math.round((x - G.x0) / ST), j0 = Math.round((z - G.z0) / ST); let best = -1, bd = 1e9;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const u = i0 + a, v = j0 + b; if (u < 0 || v < 0 || u >= nx || v >= nz || blk[u * nz + v]) continue; const d = (G.x0 + u * ST - x) ** 2 + (G.z0 + v * ST - z) ** 2; if (d < bd) { bd = d; best = u * nz + v; } }
      return best;
    };
    const zz = frei(gx, gz, 8), st = frei(x0, z0, 4); if (zz < 0 || st < 0) return null;
    let f = G.felder.get(zz);
    if (!f) {
      f = new Int16Array(nx * nz).fill(-1); const q = new Int32Array(nx * nz); let kopf = 0, ende = 0; f[zz] = 0; q[ende++] = zz; this.pfade++;
      while (kopf < ende) {
        const c = q[kopf++], i = (c / nz) | 0, j = c - i * nz;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          if (!a && !b) continue; const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz || blk[u * nz + v] || f[u * nz + v] >= 0) continue;
          if (a && b && (blk[i * nz + v] || blk[u * nz + j])) continue;
          f[u * nz + v] = f[c] + 1; q[ende++] = u * nz + v;
        }
      }
      if (G.felder.size > 16) G.felder.delete(G.felder.keys().next().value); G.felder.set(zz, f);
    }
    if (f[st] < 0) return null;
    const k = welt.kollision, kette = []; let c = st;
    for (let n = 0; n < 16 && f[c] > 0; n++) {
      const i = (c / nz) | 0, j = c - i * nz; let best = -1, bw = f[c];
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= nx || v >= nz) continue; const w = f[u * nz + v]; if (w >= 0 && w < bw && !(a && b && (blk[i * nz + v] || blk[u * nz + j]))) { bw = w; best = u * nz + v; } }
      if (best < 0) break; c = best; kette.push(c);
    }
    const punkt = c2 => ({ x: G.x0 + ((c2 / nz) | 0) * ST, z: G.z0 + (c2 % nz) * ST });
    if (!kette.length) return f[st] === 0 && !k.blockiert(gx, gz, 0.3, eb) ? { x: gx, z: gz } : punkt(st);
    for (const n of [15, 11, 8, 5, 3, 2, 1]) { if (n >= kette.length) continue; const p = punkt(kette[n]); if (gangFrei(k, x0, z0, p.x, p.z, eb)) return p; }
    return punkt(kette[0]);
  }
  // Weg von (x0,z0) bis auf r Meter an (x1,z1) heran: { punkte: [Zellmitten], rest: Abstand des letzten Punkts zum Ziel } oder null.
  // A* vom Bot aus; endet an der ersten Zelle im Umkreis r des Ziels. Ist keine erreichbar (Ziel in einer Wand, hinter einem Zaun aus Sperrzellen),
  // führt der Weg zur erreichbaren Zelle, die dem Ziel am nächsten liegt – der Aufrufer sieht an `rest`, dass es nicht reicht.
  // 26.12. grenze: m, längere Wege interessieren nicht – die Suche bleibt in der Ellipse um Start und Ziel (vorher: bis 12000 Zellen je unerreichbarem Platz, auf HA Takte bis 300 ms)
  pfad(x0, z0, x1, z1, r = 0.8, grenze = Infinity) {
    const s = this.freieZelle(x0, z0); if (s < 0) return null;
    this.pfade++;
    // A* mit Luftlinien-Heuristik (Kosten 5 gerade / 7 diagonal wie die Zombie-Wege; die Zielzelle liegt bis r Meter vom Ziel entfernt)
    const { n, ox, oz } = this, { marke, fertig, g, vor } = this.sp, m = ++this.sp.lauf, r2 = r * r, ti = Math.floor(x1 + ox), tj = Math.floor(z1 + oz), abzug = Math.floor(r * 5);
    const schaetz = (i, j) => { const a = Math.abs(i - ti), b = Math.abs(j - tj), h = a > b ? 5 * a + 2 * b : 5 * b + 2 * a; return h > abzug ? Math.round((h - abzug) * 1.4) : 0; };   // leicht gierig (1,4): weit weniger erschlossene Zellen, Weg höchstens wenig länger
    let ziel = -1, best = s, bd = 1e18, erschlossen = 0; this.hn = 0; marke[s] = m; g[s] = 0; vor[s] = -1; this.rein(s, 0);
    while (this.hn && erschlossen < MAX_ZELLEN) {
      const c = this.raus(); if (fertig[c] === m) continue; fertig[c] = m; erschlossen++;
      const i = c % n, j = (c - i) / n, d = (i - ox + 0.5 - x1) ** 2 + (j - oz + 0.5 - z1) ** 2;
      if (d < bd) { bd = d; best = c; }
      if (d <= r2) { ziel = c; break; }
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const k = b * n + a; if (fertig[k] === m || this.zu(k)) continue;
        if (di && dj && (this.zu(j * n + a) || this.zu(b * n + i))) continue;   // nicht um Ecken schneiden
        const v = g[c] + (di && dj ? 7 : 5); if (marke[k] === m && g[k] <= v || v + 5 * Math.hypot(a - ti, b - tj) > grenze * 5) continue;
        marke[k] = m; g[k] = v; vor[k] = c; this.rein(k, v + schaetz(a, b));
      }
    }
    if (ziel < 0) ziel = best;
    const punkte = []; for (let c = ziel, z = 0; c >= 0 && c !== s && z < 4000; c = vor[c], z++) punkte.unshift(this.mitte(c));
    if (!punkte.length) punkte.push(this.mitte(ziel));
    return { punkte, rest: Math.sqrt(bd) };
  }
}

export function anhalten(b) { b.ein.dx = 0; b.ein.dz = 0; b.ein.s = 0; b.mess = null; }

// Strecke für den Körper frei? (Wände, Möbel, geschlossene Haustüren; alle 0,25 m eine Probe)
function gangFrei(k, x0, z0, x1, z1, eb) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.25));
  for (let i = 1; i <= n; i++) { const f = i / n; if (k.blockiert(x0 + (x1 - x0) * f, z0 + (z1 - z0) * f, 0.3, eb)) return false; }
  return true;
}
// Im Haus hk: nächster Punkt auf dem Weg zum Ziel. Gleiches Geschoss im selben Haus: über das Hausraster (Türen ergeben sich von selbst). Anderes Geschoss:
// zur Treppe und hinauf/hinunter (Innen.anlauf). Ziel außerhalb: ins Erdgeschoss, zur Haustür (geschlossen → öffnen) und hindurch bis vor das Haus.
function hausWeg(raum, sid, l, b, hk, ziel) {
  const welt = raum.welt, innen = welt.innen, k = welt.kollision, weg = raum.bots.weg, h = innen.haeuser[hk], eb = l.ebene ?? 0;
  const drin = innen.hausAn(ziel.x, ziel.z) === hk, ze = drin ? ziel.ebene ?? 0 : 0;
  let t = ziel;
  if (eb !== ze) { if (!h.treppe) return ziel; t = innen.anlauf({ tuer: { ...h.treppe, treppe: true } }, l.x, l.z, eb); if (gangFrei(k, l.x, l.z, t.x, t.z, eb)) return t; }
  else if (!drin) {
    const d = innen.eingang(h, ziel.x, ziel.z, l.x, l.z, kfOhne(raum, b)) ?? h.haustuer; if (!d) return ziel;   // Haustür, Wandloch (Kanone) oder zerschossenes Fenster: der kürzere Weg
    if (d === h.haustuer && innen.zu(h)) { durch(raum, sid, l, b, d); t = { x: d.x - d.nx * 0.8, z: d.z - d.nz * 0.8 }; }   // erst an die Tür (innen), dann öffnen bzw. hinüberklettern
    else if (d.kfenster) { t = { x: d.x - d.nx * KF_DAVOR, z: d.z - d.nz * KF_DAVOR }; if (Math.hypot(t.x - l.x, t.z - l.z) < KF_START) fensterSteigen(raum, sid, l, b, d); }   // 0.99.58 ans Fenster, hinausklettern
    else t = { x: d.x + d.nx * 1.4, z: d.z + d.nz * 1.4 };
  }
  const w = weg.hausPfad(welt, hk, eb, l.x, l.z, t.x, t.z);
  if (w && t === ziel && Math.hypot(w.x - l.x, w.z - l.z) < 0.2 && Math.hypot(w.x - ziel.x, w.z - ziel.z) > 0.2) b.unerreichbar = true;   // näher geht es nicht (Ziel in einem Möbelstück)
  return w ?? t;
}

// Nächster Wegpunkt zum Ziel { x, z, ebene }
function wegpunkt(raum, sid, l, b, ziel, halt) {
  const sys = raum.bots, innen = raum.welt.innen, weg = sys.weg;
  const tg = raum.welt.kollision.tg?.lenken(l.x, l.z, l.ebene ?? 0, ziel.x, ziel.z, ziel.ebene ?? 0);   // 13.12. Tiefgarage: über Rampen und Treppen
  if (tg && !tg.fern) { b.pfad = null; return tg; }
  if (tg) ziel = { x: tg.x, z: tg.z, ebene: 0 };
  const hk = innen ? innen.hausAn(l.x, l.z) : -1;
  if (hk >= 0) return hausWeg(raum, sid, l, b, hk, ziel);
  const hz = innen ? innen.hausAn(ziel.x, ziel.z) : -1;
  const de = hz >= 0 ? innen.eingang(innen.haeuser[hz], ziel.x, ziel.z, ziel.x, ziel.z, kfOhne(raum, b)) : null;
  const T = de ? { x: de.x + de.nx * 1.4, z: de.z + de.nz * 1.4 } : ziel;   // Ziel in einem Haus: erst vor dessen Eingang (wie Innen.feldZiel, ohne gemiedene Fenster)   // derselbe Eingang wie in feldZiel: Haustür oder Wandloch (vorher ging der Bot vor einem Loch zur Haustür und drehte sich im Kreis)
  if (de && Math.hypot(T.x - l.x, T.z - l.z) < 1.8) {   // vor dem Eingang: hindurch (geschlossene Haustür → öffnen)
    if (de === innen.haeuser[hz].haustuer && innen.zu(innen.haeuser[hz])) { durch(raum, sid, l, b, de); return T; }
    if (de.kfenster) { const v = { x: de.x + de.nx * KF_DAVOR, z: de.z + de.nz * KF_DAVOR }; if (Math.hypot(v.x - l.x, v.z - l.z) < KF_START) fensterSteigen(raum, sid, l, b, de); return v; }   // 0.99.58 einsteigen
    return { x: de.x - de.nx * 1.0, z: de.z - de.nz * 1.0 };
  }
  if (weg.frei(l.x, l.z, T.x, T.z)) { b.pfad = null; return T; }
  if (!b.pfad || sys.zeit >= b.pfadBis || Math.hypot(b.pfadZiel.x - T.x, b.pfadZiel.z - T.z) > 3) {
    if (sys.pfadTick === sys.zeit) { b.vertagt = true; return b.pfad?.[0] ?? T; }   // höchstens eine Pfadsuche je Takt: die anderen Bots warten einen Takt
    sys.pfadTick = sys.zeit;
    const w = weg.pfad(l.x, l.z, T.x, T.z, Math.max(0.6, T === ziel ? halt - 0.25 : 0.6));
    b.pfad = w?.punkte ?? null; b.pfadRest = w?.rest ?? 0; b.pfadBis = sys.zeit + PFAD_TAKT + Math.random() * 0.6; b.pfadZiel = { x: T.x, z: T.z };
  }
  const p = b.pfad; if (!p) return T;
  if (p.length === 1 && T === ziel && b.pfadRest > halt + 0.3 && Math.hypot(p[0].x - l.x, p[0].z - l.z) < 0.7) b.unerreichbar = true;   // näher geht es nicht
  while (p.length > 1 && Math.hypot(p[0].x - l.x, p[0].z - l.z) < 1.0) p.shift();
  for (let i = Math.min(p.length - 1, 8); i > 0; i--) if (weg.frei(l.x, l.z, p[i].x, p[i].z)) { p.splice(0, i); break; }   // abkürzen: der fernste direkt erreichbare Punkt
  return p[0];
}

// 0.99.58 (Punkt 6b Stufe 2) zerschossenes Fenster d (Innen.fensterOeffnen): davor stellen (KF_DAVOR m von der Wandmitte), dann klettern wie ein Spieler
// (server/fensterklettern.mjs, Aktion 'klettern'). Klappt es nicht (kein Landeplatz, besetzt), meidet der Bot das Fenster KF_MEIDEN s.
export const KF_DAVOR = 0.95, KF_START = 1.5, KF_MEIDEN = 20;
function fensterSteigen(raum, sid, l, b, d) {
  const FK = raum.fensterKlettern; if (!FK || l.aktion || !FK.fenster(l, d.kf)) return;   // noch nicht in Reichweite
  if (FK.starten(sid, d.kf)) { b.pfad = null; return; }
  (b.kfMeiden ??= new Map()).set(d.id, raum.bots.zeit + KF_MEIDEN);
}
function kfOhne(raum, b) {
  const m = b.kfMeiden; if (!m?.size) return null;
  for (const [id, bis] of m) if (bis <= raum.bots.zeit) m.delete(id);
  return m.size ? m : null;
}
// versperrte Haustür: Bretter → hinüberklettern (P3), sonst öffnen
function durch(raum, sid, l, b, d) {
  if (!(d.barr > 0)) return tuerAuf(raum, sid, l, b, d.id);
  if (!l.aktion && Math.hypot(d.x - l.x, d.z - l.z) <= BARR_REICH - 0.1 && raum.barrikaden?.klettern(sid)) b.pfad = null;
}
function tuerAuf(raum, sid, l, b, id) {
  const t = raum.welt.innen.tueren.get(id), sys = raum.bots;
  if (!t || sys.zeit < (b.tuerBis ?? 0) || Math.hypot(t.x - l.x, t.z - l.z) > TUER_REICH) return;
  b.tuerBis = sys.zeit + 0.6; raum.tueren.umschalten(sid, id);
}

// 0.99.20 eigene Seite (Menschen, Bots, Soldaten der KI) für das Ecken-Sichern: steht schon einer hinter der Ecke?
function freunde(raum, l) {
  const seite = l.seite ?? 'bw', aus = [];
  for (const q of raum.lauf.values()) if (q !== l && !q.unten && (q.seite ?? 'bw') === seite) aus.push(q);
  for (const z of raum.zombies?.liste.values() ?? []) if (z.soldat && !z.tot && z.seite === seite) aus.push(z);
  return aus;
}
// Zum Ziel { x, z, ebene } gehen: 'da' (näher als halt, gleiches Geschoss) | 'unterwegs' | 'fest' (6 s ohne Fortschritt: Ziel aufgeben)
// ecke (0.99.20, server/eckesichern.mjs): unterwegs Hausecken sichern – nur beim freien Gehen ohne Feindkontakt (handeln in server/bots.mjs entscheidet)
export function geheZu(raum, sid, l, b, ziel, { halt = 0.7, rennen = true, ecke = false } = {}) {
  const dach = raum.hochdach?.botWeg(sid, l, ziel);   // 24.12. LVL3: auf ein Hochhausdach und hinunter geht es durchs Treppenhaus
  if (dach) { if (dach.da) { anhalten(b); b.mess = null; return 'unterwegs'; } ziel = dach.ziel; halt = 0.4; }
  const sys = raum.bots, jetzt = sys.zeit, eb = l.ebene ?? 0, ze = ziel.ebene ?? 0;
  const d = Math.hypot(ziel.x - l.x, ziel.z - l.z);
  if (eb === ze && d <= halt) { anhalten(b); b.wp = null; b.ecke = null; return 'da'; }
  if (!ecke) b.ecke = null;
  else if (!eb && !(raum.welt.innen?.hausAn(l.x, l.z) >= 0)) {
    const war = !!b.ecke, w = eckeSchritt(raum.welt.kollision, b, l, [b.wp, ...(b.pfad?.slice(0, 5) ?? []), ziel], raum.zombies?.zeit ?? jetzt, l.seite ?? 'bw', () => freunde(raum, l));
    if (w) {
      b.gedanke = w.gedanke; b.mess = null;
      if (w.ziel) { const dx = w.ziel.x - l.x, dz = w.ziel.z - l.z, n = Math.hypot(dx, dz) || 1; b.ein.dx = dx / n; b.ein.dz = dz / n; b.ein.s = 0; b.ein.b = w.blick ?? Math.atan2(dx, dz); }
      else { b.ein.dx = 0; b.ein.dz = 0; b.ein.s = 0; if (w.blick != null) b.ein.b = w.blick; }
      return 'unterwegs';
    }
    if (war) b.gedanke = null;   // Ecke gesichert: alten Gedanken nicht stehen lassen
  }
  const z0 = b.wpZiel;
  if (!b.wp || jetzt >= b.wpBis || Math.hypot(b.wp.x - l.x, b.wp.z - l.z) < 0.45 || !z0 || z0.ebene !== ze || Math.hypot(z0.x - ziel.x, z0.z - ziel.z) > 1) {
    b.unerreichbar = false; b.vertagt = false; b.wp = wegpunkt(raum, sid, l, b, ziel, halt); b.wpBis = jetzt + (b.vertagt ? sys.dt : WP_TAKT); b.wpZiel = { x: ziel.x, z: ziel.z, ebene: ze };
  }
  if (l.aktion?.art === 'klettern') { anhalten(b); b.wp = null; b.mess = null; return 'unterwegs'; }   // klettert gerade
  const wx = b.wp.x - l.x, wz = b.wp.z - l.z, wl = Math.hypot(wx, wz) || 1;
  let dx = wx / wl, dz = wz / wl;
  // festhängen: 1 s ohne Fortschritt → Weg neu und kurz seitlich ausweichen
  b.mess ??= { x: l.x, z: l.z, t: jetzt, n: 0 };
  if (jetzt - b.mess.t > 1) {
    if (Math.hypot(l.x - b.mess.x, l.z - b.mess.z) < 0.35) { b.mess.n++; b.pfad = null; b.wpBis = 0; b.seitT = 0.3 + 0.15 * Math.min(b.mess.n, 3); b.seite = -(b.seite || 1); }
    else b.mess.n = 0;
    b.mess.x = l.x; b.mess.z = l.z; b.mess.t = jetzt;
    if (b.mess.n >= 6) { anhalten(b); b.wp = null; return 'fest'; }
  }
  if (b.unerreichbar) { anhalten(b); b.wp = null; return 'fest'; }
  if (b.seitT > 0) { b.seitT -= sys.dt; [dx, dz] = [dx * 0.3 - dz * b.seite, dz * 0.3 + dx * b.seite]; }
  const nah = eb === ze && d < 1.6;   // das letzte Stück gehen: genauer
  b.ein.dx = dx; b.ein.dz = dz; b.ein.s = rennen && !nah && wl > 0.8 ? 1 : 0; b.ein.b = Math.atan2(dx, dz);
  return 'unterwegs';
}
