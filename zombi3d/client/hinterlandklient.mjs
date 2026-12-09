// 0.97.0 Gregor: Hinterland im Krieg (Server: server/hinterland.mjs, Nachricht 'hint'): Polizisten an den Straßensperren (der Polizeiwagen ist ein gewöhnliches Fahrzeug),
// Feuerwehrleute am brennenden Haus mit Wasserstrahl (Tropfen als Partikel, keine eigenen Zeichenaufrufe), der Brand erlischt nach dem Einsatz. Figuren entstehen erst
// in der Nähe der Kamera (Tablet: nur ein Polizeimodell, keine zusätzliche Last durch weit entfernte Figuren).
import { Figur } from './figur.mjs';

const BAUEN = 170, SICHT = 150, NAMEN = ['rb_polizistin', 'rb_polizistin', 'rb_feuerwehr'], TITEL = ['Polizei', 'Polizei', 'Feuerwehr'];
export class HinterlandKlient {
  // k: { netz, szene, gelaende, effekte, fahrK, kriegsschaden: () => KriegsSchaden, heldDaten(name), heldHolen(name), waffenModelle }
  constructor(k) {
    Object.assign(this, k);
    this.sparsam = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.leute = new Map(); this.einsatz = null; this.brand = null; this.aus = null; this.spritz = 0;
    this.netz.ereignis.hint = m => this.setzen(m);
  }
  figurName(i) { return this.sparsam && i < 2 ? NAMEN[0] : NAMEN[i]; }
  setzen(m) {
    const neu = new Map();
    const dazu = (art, [x, z, blick, i, tot, lage, tx, tz, hx, hz]) => {
      const id = hx !== undefined ? `${art}${hx},${hz}` : `${art}${x},${z}`, alt = this.leute.get(id);   // 0.99.62 Polizisten laufen: Kennung = fester Postenplatz
      const o = alt ?? { x: x / 100, z: z / 100, i, fig: null, laedt: false }; neu.set(id, o);
      o.blick = blick / 1000; o.lage = lage ?? 0; o.tx = (tx ?? x) / 100; o.tz = (tz ?? z) / 100;
      if (Math.hypot(o.x - x / 100, o.z - z / 100) > 6) { o.x = x / 100; o.z = z / 100; }   // weit daneben (Beitritt): springen
      o.tot = !!tot; if (o.fig) o.fig.sichtbar(!tot);
    };
    for (const s of m.s ?? []) for (const l of s[4]) dazu('s', l);
    for (const l of m.e?.leute ?? []) dazu('e', l);
    for (const [id, o] of this.leute) if (!neu.has(id) && o.fig) o.fig.entsorgen();
    this.leute = neu;
    const e = m.e;
    if (e && (!this.einsatz || this.einsatz.id !== e.id)) this.brandStart(e);
    if (e?.phase >= 2 && this.brand && !this.aus) this.brandAus();
    if (!e && this.einsatz) { if (this.brand && !this.aus) this.brandAus(); this.einsatz = null; }
    else this.einsatz = e;
  }
  // Das Haus brennt schon bei der Anfahrt (Ortsangabe aus dem Einsatz)
  brandStart(e) {
    this.brandStopp();
    const ks = this.kriegsschaden(); if (!ks) return;
    let x = e.haus[0] / 100, z = e.haus[1] / 100, nr = ks.grundAn(x, z);
    for (let i = 0; nr < 0 && i < 16; i++) { const w = i * Math.PI / 8, r = 1.5 + (i >> 3) * 2; nr = ks.grundAn(x + Math.sin(w) * r, z + Math.cos(w) * r); }   // Grundriss der Karte und Hausplan weichen etwas ab
    if (nr < 0) return;
    ks.treffer(nr, x, z); this.brand = { nr, k: -60000 - nr, x, z }; this.aus = null;
  }
  // Wasser marsch: die Flammen sinken in wenigen Sekunden, dann verschwindet das Feuer
  brandAus() {
    const q = this.fahrK?.feuer?.haeuser.get(this.brand.k); if (q) q.dauer = q.alter + 8;
    this.aus = { t: 14 };
  }
  brandStopp() { if (this.brand) { this.fahrK?.feuer?.hausStopp(this.brand.k); this.brand = null; this.aus = null; } }
  aktualisieren(dt) {
    const kam = this.szene.kamera;
    if (this.aus && (this.aus.t -= dt) <= 0) this.brandStopp();
    for (const o of this.leute.values()) {
      const d = Math.hypot(kam.position.x - o.x, kam.position.z - o.z);
      if (!o.fig) {
        if (d > BAUEN || o.tot) continue;
        const name = this.figurName(o.i), daten = this.heldDaten(name);
        if (!daten) { if (daten === undefined && !o.laedt) { o.laedt = true; this.heldHolen(name); } continue; }
        o.fig = new Figur(daten, TITEL[o.i], this.waffenModelle); o.fig.waffeSetzen?.('faust'); this.szene.scene.add(o.fig.gruppe);
      }
      const sicht = d < SICHT && !o.tot; o.fig.sichtbar(sicht); if (!sicht) continue;
      // 0.99.62 Posten / Deckung (geduckt hinter dem Wagen) / Flucht: zum Ziel laufen wie der Server (server/hinterland.mjs POLIZEI)
      const dx = o.tx - o.x, dz = o.tz - o.z, weg = Math.hypot(dx, dz), v = (o.lage === 2 ? 5.5 : 3.2) * dt;
      let anim = o.lage === 1 ? 'durchsuchen' : 'stehen', blick = o.blick;
      if (weg > 0.05) { const s = Math.min(1, v / weg); o.x += dx * s; o.z += dz * s; anim = o.lage === 2 ? 'rennen' : 'gehen'; blick = Math.atan2(dx, dz); }
      const y = this.gelaende.hoeheAn(o.x, o.z, 0);
      o.fig.setzeAnim(anim, { waffe: 'faust', zielt: false, richtung: 'vor' });
      o.fig.setzePose(o.x, y, o.z, blick); o.fig.aktualisieren(dt); o.fig.schildAnpassen(kam);
    }
    this.strahl(dt);
  }
  // Wasserstrahl vom ersten lebenden Feuerwehrmann zum Haus, solange der Einsatz läuft
  strahl(dt) {
    const e = this.einsatz, w = this.effekte?.wasser; if (!e || e.phase !== 1 || !w) return;
    const kam = this.szene.kamera, h = { x: e.haus[0] / 100, z: e.haus[1] / 100 };
    if (Math.hypot(kam.position.x - h.x, kam.position.z - h.z) > 200) return;
    this.spritz += dt * 70;
    const n = Math.floor(this.spritz); if (!n) return; this.spritz -= n;
    let q = 0;
    for (const o of this.leute.values()) {
      if (o.i !== 2 || o.tot) continue;
      if (q++ > 1) break;   // höchstens zwei Strahlen
      const px = o.x + Math.sin(o.blick) * 0.6, pz = o.z + Math.cos(o.blick) * 0.6, py = this.gelaende.hoeheAn(o.x, o.z, 0) + 1.3, ty = this.gelaende.hoeheAn(h.x, h.z, 0) + 3.2;
      const dx = h.x - px + (q - 1.5) * 1.2, dz = h.z - pz, d = Math.hypot(dx, dz), T = Math.max(0.45, Math.min(2.2, d / 11));
      w.ausstossen(px, py, pz, n, { v: [dx / T, (ty - py) / T + 4.5 * T, dz / T], streu: 0.3, auf: 0, leben: T * 1.1 });
    }
  }
}
