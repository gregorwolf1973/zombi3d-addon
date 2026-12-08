// Weltkacheln (0.36.0): Die Welt ist ein Raster quadratischer Kacheln (meta.kachel, 250 m) über meta.groesse. Hier steht, welche Kachel wo liegt und was um den
// Betrachter geladen sein muss (KachelPlan: je Ebene Radius mit Hysterese, Laden in der Reihenfolge der Nähe, Bauen mit Zeitbudget je Bild, Freigeben).
// Ohne three.js und ohne DOM, in Node prüfbar (tests/kacheln.test.mjs). Gezeichnet wird in client/ (haeuser, boden, weltobjekte, pflanzen, laternen, schilder).
// Kachel (i, j): i von Westen, j von SÜDEN (wie die Namen luftbild_i_j.jpg und kacheln/h_i_j.bin); Nummer k = i · n + j.

import { rahmen } from './karte.mjs';
// m um den Betrachter, in denen die Pläne der begehbaren Häuser geladen sind (client/innenkacheln.mjs; Türzustände meldet der Server bis 150 m)
export const INNEN_RADIUS = 170;
export const kachelZahl = meta => Math.max(1, Math.round(meta.groesse / meta.kachel));

export function kachelListe(meta) {
  const n = kachelZahl(meta), ka = meta.kachel, r = rahmen(meta), aus = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x0 = r.xw + i * ka, z0 = r.zs - (j + 1) * ka;   // z = Süd: j = 0 ist die südliche Reihe
    aus.push({ k: i * n + j, i, j, x0, z0, x1: x0 + ka, z1: z0 + ka, ka });
  }
  return aus;
}
// Nummer der Kachel bei (x, z); außerhalb der Karte die nächste Randkachel
export function kachelNr(meta, x, z) {
  const n = kachelZahl(meta), r = rahmen(meta), grenze = v => Math.max(0, Math.min(n - 1, v));
  return grenze(Math.floor((x - r.xw) / meta.kachel)) * n + grenze(Math.floor((r.zs - z) / meta.kachel));
}
// m vom Punkt zum Rechteck der Kachel (0 = darin)
export const abstandKachel = (t, x, z) => Math.hypot(Math.max(t.x0 - x, 0, x - t.x1), Math.max(t.z0 - z, 0, z - t.z1));

// Ladebereiche (m ab dem Betrachter bis zum Kachelrand) zur Grafikstufe (client/qualitaetsregler.mjs, `sicht` = Ende des Nebels).
// Der Nebel rechnet mit der Bildtiefe: am Bildrand ist ein Ding im Abstand d erst so stark verdeckt wie in der Mitte bei 0,7 · d – daher die Zuschläge.
//  (0.45.0: auf niedrigen Stufen, sicht ≤ 260, reicht nah nur 100 m: Fensterrahmen, Läden, Tonnen)
//  boden: Gelände (sehr billig, darf nie fehlen) · welt: Häuser, Bäume, Fahrzeuge, Laternen, Schilder · nah: Kleinteile (Fensterrahmen, Läden, Tonnen)
//  fein: scharfes Bodenbild (sonst das kleine) · klein: Laternen, Fahrzeuge/Tonnen/Kisten (`dinge`), Schilder (0.37.0)
export function kachelRadien(stufe) {
  const s = stufe?.sicht ?? 480;
  return { boden: s * 1.45 + 30, welt: s * 1.3 + 40, nah: s <= 260 ? 100 : Math.max(260, s * 0.6), fein: Math.min(400, Math.max(150, s * 0.55)), klein: Math.max(260, s * 0.8 + 20), innen: INNEN_RADIUS };   // klein (0.37.0): Kleinteile (Fahrzeuge, Tonnen, Laternen, Schilder) – weiter weg stehen sie im Nebel; spart Zeichenaufrufe
}

export class KachelPlan {
  // kacheln: kachelListe(meta); gleichzeitig: höchstens so viele Abrufe zugleich; uhr: ms (Tests)
  constructor(kacheln, { gleichzeitig = 4, uhr = () => performance.now() } = {}) {
    this.kacheln = kacheln; this.ebenen = []; this.gleichzeitig = gleichzeitig; this.laeuft = 0; this.uhr = uhr; this.punkte = []; this.deckel = Infinity; this.melden = null; this.zeiten = {};   // deckel: Ladebereiche höchstens so weit (m), z. B. beim Start   // melden, zeiten: Prüfung (Ereignisse, Bauzeit je Ebene in ms)
  }
  // def: { name, radius() → m, luft (m Hysterese vor dem Freigeben), braucht (Name einer früheren Ebene, deren Kachel erst stehen muss), weich (darf fehlen, ohne dass die
  // Ladeanzeige erscheint), holen(t) → Promise (Daten; ohne holen sofort baubereit), bauen(t, daten) → Inhalt (oder, als Generatorfunktion, in Häppchen: yield
  // zwischen den Schritten, return Inhalt; erst der letzte Schritt darf etwas Bleibendes anlegen), entladen(Inhalt, t), beiAbstand(Inhalt, m, t) }
  ebene(def) {
    const e = { luft: 60, weich: false, braucht: null, holen: null, bauen: () => null, entladen: () => {}, beiAbstand: null, ...def, zellen: this.kacheln.map(() => ({ z: 'leer', daten: null, inhalt: null, nr: 0, d: Infinity, sperre: 0 })) };
    if (e.braucht && !this.finden(e.braucht)) throw new Error(`Ebene ${e.name}: ${e.braucht} fehlt`);
    this.ebenen.push(e); return e;
  }
  finden(name) { return this.ebenen.find(e => e.name === name) ?? null; }
  inhalt(name, k) { const c = this.finden(name)?.zellen[k]; return c?.z === 'da' ? c.inhalt : null; }
  // alle stehenden Inhalte einer Ebene: [[Inhalt, Kachel], …]
  stehende(name) { const e = this.finden(name), aus = []; e?.zellen.forEach((c, k) => { if (c.z === 'da') aus.push([c.inhalt, this.kacheln[k]]); }); return aus; }

  abstand(t) { let d = Infinity; for (const p of this.punkte) d = Math.min(d, abstandKachel(t, p.x, p.z)); return d; }
  // punkte: Betrachter und gegebenenfalls Orte, an denen er gleich sein wird [{ x, z }]
  planen(punkte) {
    this.punkte = punkte;
    const wunsch = [];
    for (let i = 0; i < this.ebenen.length; i++) {
      const e = this.ebenen[i], r = e.radius(), rl = Math.min(r, this.deckel);
      for (const t of this.kacheln) {
        const c = e.zellen[t.k], d = c.d = this.abstand(t);
        if (d <= rl) { if (c.z === 'leer') wunsch.push({ e, t, c, rang: d + i * 0.01 }); }
        else if (d <= r) { /* gewünscht, aber später */ }
        else if (d > r + e.luft && c.z !== 'leer') this.freigeben(e, t);
        if (c.z === 'da') e.beiAbstand?.(c.inhalt, d, t);
      }
    }
    wunsch.sort((a, b) => a.rang - b.rang);
    for (const w of wunsch) {
      if (w.c.sperre > this.uhr()) continue;   // eben gescheitert
      if (!w.e.holen) { w.c.z = 'bereit'; continue; }
      if (this.laeuft >= this.gleichzeitig) continue;
      this.abrufen(w.e, w.t, w.c);
    }
  }
  abrufen(e, t, c) {
    c.z = 'laedt'; this.laeuft++; const nr = ++c.nr;
    return Promise.resolve().then(() => e.holen(t)).then(
      daten => { this.laeuft--; if (c.nr === nr && c.z === 'laedt') { c.z = 'bereit'; c.daten = daten; } this.melden?.('geholt', e.name, t.k); this.wecken?.(); },
      fehler => { this.laeuft--; if (c.nr === nr && c.z === 'laedt') { c.z = 'leer'; c.sperre = this.uhr() + 3000; c.fehler = fehler; } console.warn(`Kachel ${t.i}/${t.j} (${e.name}): ${fehler?.message ?? fehler}`); this.wecken?.(); });
  }
  // Kachel einer Ebene freigeben; zuerst die Ebenen, die auf ihr aufbauen
  freigeben(e, t) {
    const c = e.zellen[t.k];
    for (const a of this.ebenen) if (a.braucht === e.name && a.zellen[t.k].z !== 'leer') this.freigeben(a, t);
    if (c.z === 'da') { e.entladen(c.inhalt, t); this.melden?.('frei', e.name, t.k); }
    c.nr++; c.z = 'leer'; c.daten = null; c.inhalt = null; c.lauf = null;
  }
  // Baubereites bauen, das Nächste zuerst, bis `budget` ms verbraucht sind (mindestens ein Schritt). Rückgabe: Zahl der Schritte
  arbeiten(budget = 4) {
    const bereit = [];
    this.ebenen.forEach((e, i) => e.zellen.forEach((c, k) => { if (c.z === 'bereit' || c.z === 'baut') bereit.push({ e, t: this.kacheln[k], c, rang: c.d + i * 0.01 }); }));
    if (!bereit.length) return 0;
    bereit.sort((a, b) => a.rang - b.rang);
    const ende = this.uhr() + budget; let n = 0, weiter = true;
    while (weiter) {
      weiter = false;
      for (const b of bereit) {
        if ((b.c.z !== 'bereit' && b.c.z !== 'baut') || (b.e.braucht && this.finden(b.e.braucht).zellen[b.t.k].z !== 'da')) continue;
        this.schritt(b); n++;
        if (this.uhr() >= ende) return n;
        weiter = true;
      }
    }
    return n;
  }
  schritt({ e, t, c }) {
    const t0 = this.uhr();
    try {
      let inhalt;
      if (c.z === 'bereit') { inhalt = e.bauen(t, c.daten); c.daten = null; if (typeof inhalt?.next === 'function') { c.z = 'baut'; c.lauf = inhalt; } }
      if (c.z === 'baut') { const s = c.lauf.next(); if (!s.done) return; inhalt = s.value; c.lauf = null; }
      c.inhalt = inhalt; c.z = 'da'; e.beiAbstand?.(inhalt, c.d, t); this.melden?.('gebaut', e.name, t.k);
    } catch (f) { c.z = 'leer'; c.daten = null; c.lauf = null; c.sperre = this.uhr() + 3000; console.error(`Kachel ${t.i}/${t.j} (${e.name}) nicht gebaut`, f); }
    finally { const z = this.zeiten[e.name] ??= { n: 0, ms: 0, max: 0 }, ms = this.uhr() - t0; z.n++; z.ms = Math.round(z.ms + ms); z.max = Math.max(z.max, Math.round(ms)); }
  }
  // Fehlt im Umkreis r (m) um (x, z) etwas Sichtbares? (nur Ebenen ohne `weich`, nur innerhalb ihres Radius)
  fehlt(x, z, r = Infinity) {
    for (const e of this.ebenen) {
      if (e.weich) continue;
      const g = Math.min(r, e.radius());
      for (const t of this.kacheln) if (e.zellen[t.k].z !== 'da' && abstandKachel(t, x, z) <= g) return true;
    }
    return false;
  }
  // Wie viel von dem, was um die Punkte (planen) gebraucht wird, steht? → { da, soll }
  fortschritt() {
    let da = 0, soll = 0;
    for (const e of this.ebenen) { const r = Math.min(e.radius(), this.deckel); for (const c of e.zellen) if (c.d <= r) { soll++; if (c.z === 'da') da++; } }
    return { da, soll };
  }
  // Alles um die Punkte laden und bauen (Spielstart, Sprung an einen fernen Ort). beiStand({ da, soll }) nach jedem Schritt; warte() lässt den Browser zeichnen
  async alles(punkte, { beiStand = null, warte = () => new Promise(ok => setTimeout(ok, 0)), grenzeMs = 60000, budget = 12, radius = Infinity } = {}) {
    const ende = this.uhr() + grenzeMs; this.deckel = radius;
    try { return await this.alleLaden(punkte, beiStand, warte, ende, budget); } finally { this.deckel = Infinity; }
  }
  async alleLaden(punkte, beiStand, warte, ende, budget) {
    for (;;) {
      this.planen(punkte); const gebaut = this.arbeiten(budget);
      const f = this.fortschritt(); beiStand?.(f);
      if (f.da >= f.soll) return true;
      if (this.uhr() > ende) return false;
      if (gebaut) await warte(); else await new Promise(ok => { const t = setTimeout(ok, 100); this.wecken = () => { clearTimeout(t); this.wecken = null; ok(); }; });
    }
  }
  stand() { return Object.fromEntries(this.ebenen.map(e => [e.name, e.zellen.filter(c => c.z === 'da').length])); }
}
