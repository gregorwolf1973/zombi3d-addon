// Spielfläche und sichtbare Ränder (0.39.0). Die Grenze ist ein geschlossener Linienzug (`ring`, im Uhrzeigersinn auf dem Bildschirm: Norden → Osten → Süden → Westen), je
// Kante mit einer Art (`kante`: Zaun, Bauzaun, Hecke, Lärmschutzwand, Geländer, Betonleitwand der Quarantänesperren) und einer festen Dicke, dazu Kästen (`kisten`: Wracks,
// Lkw, Gitter, Schilder, Masten der Sperren). Wer außerhalb der Fläche steht oder der Kante näher kommt als Dicke + Radius, ist blockiert – Spieler, Zombies, Menschen,
// Fahrzeuge (auch Panzer und Kanone: nichts davon kann Zaun, Wand oder Sperre zerstören) und Wegsuchen fragen dieselbe Kollision (`zu`). Server UND Client.
// Format: client/welt/grenze.json (tools/raender_bauen.mjs); Darstellung: client/raender.mjs.

export const KANTEN = Object.freeze({
  // halbe Dicke (m), Höhe (m) – die Zahlen der Kollision und der Darstellung
  zaun: { dicke: 0.09, hoehe: 1.9 },       // Doppelstabmattenzaun mit Sichtschutzstreifen
  bauzaun: { dicke: 0.16, hoehe: 2.0 },    // Bauzaun auf Betonfüßen mit Sichtschutznetz
  hecke: { dicke: 0.5, hoehe: 2.2 },       // dichte Hecke
  laerm: { dicke: 0.22, hoehe: 3.4 },      // Lärmschutzwand an der B 11
  gelaender: { dicke: 0.09, hoehe: 1.15 }, // Geländer an der Hangkante
  beton: { dicke: 0.42, hoehe: 0.82 },     // Betonleitwand (Jersey) der Sperren; darauf NATO-Draht
});
export const KISTEN = Object.freeze({ wrack0: { hoehe: 1.5 }, wrack1: { hoehe: 1.5 }, lkw: { hoehe: 3.1 }, gitter: { hoehe: 1.1 }, schild: { hoehe: 2.6 }, mast: { hoehe: 6.5 }, sand: { hoehe: 1.05 }, panzer: { hoehe: 2.6 }, marder: { hoehe: 3.0 } });
const ZELLE = 16, REICH = 3, STREIFEN = 8;   // m: Zellgröße des Index; größter Abstand (Dicke + Körper/Fahrzeugkreis), den ein Aufruf prüft
const imPolygon = (ring, x, z) => { let d = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) d = !d; } return d; };

export class Grenze {
  // daten: Inhalt von grenze.json
  constructor(daten) {
    this.ring = daten.ring; this.kante = daten.kante; this.kisten = daten.kisten ?? []; this.sperren = daten.sperren ?? []; this.posten = daten.posten ?? [];
    const n = this.ring.length; this.n = n;
    this.seg = this.ring.map((p, i) => { const q = this.ring[(i + 1) % n], art = KANTEN[this.kante[i]] ? this.kante[i] : 'zaun'; return { x0: p[0], z0: p[1], x1: q[0], z1: q[1], halb: KANTEN[art].dicke, art, hoehe: KANTEN[art].hoehe }; });
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (const [x, z] of this.ring) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    this.x0 = Math.floor(x0 / ZELLE) - 1; this.z0 = Math.floor(z0 / ZELLE) - 1; this.nx = Math.ceil(x1 / ZELLE) + 1 - this.x0; this.nz = Math.ceil(z1 / ZELLE) + 1 - this.z0;
    this.huelle = { x0, x1, z0, z1 };
    // 23.12. Kanten nach Streifen in z: innen() fragt nur die Kanten des eigenen Streifens (vorher bei jeder Kollisionsfrage am Rand den ganzen Ring)
    this.streifen = Array.from({ length: Math.floor((z1 - z0) / STREIFEN) + 1 }, () => []);
    this.ring.forEach((a, i) => { const b = this.ring[(i + n - 1) % n]; for (let q = Math.floor((Math.min(a[1], b[1]) - z0) / STREIFEN); q <= Math.floor((Math.max(a[1], b[1]) - z0) / STREIFEN); q++) this.streifen[q].push(a[0], a[1], b[0], b[1]); });
    this.streifen = this.streifen.map(l => Float64Array.from(l));
    const zellen = Array.from({ length: this.nx * this.nz }, () => null), rand = (x0s, z0s, x1s, z1s, wert) => {   // Wert in alle Zellen, die das Rechteck (mit Reichweite) berührt
      for (let i = Math.floor((x0s - REICH) / ZELLE) - this.x0; i <= Math.floor((x1s + REICH) / ZELLE) - this.x0; i++) for (let j = Math.floor((z0s - REICH) / ZELLE) - this.z0; j <= Math.floor((z1s + REICH) / ZELLE) - this.z0; j++) {
        if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) continue; (zellen[j * this.nx + i] ??= []).push(wert);
      }
    };
    this.seg.forEach((s, k) => {   // entlang der Kante in 4-m-Stücken (lange schräge Kanten sollen nicht ihr ganzes Hüllrechteck zu „nah“ machen); jede Zelle nimmt die Kante nur einmal
      const l = Math.hypot(s.x1 - s.x0, s.z1 - s.z0), m = Math.max(1, Math.ceil(l / 4)), schon = new Set();
      for (let q = 0; q < m; q++) {
        const ax = s.x0 + (s.x1 - s.x0) * q / m, az = s.z0 + (s.z1 - s.z0) * q / m, bx = s.x0 + (s.x1 - s.x0) * (q + 1) / m, bz = s.z0 + (s.z1 - s.z0) * (q + 1) / m;
        for (let i = Math.floor((Math.min(ax, bx) - REICH) / ZELLE) - this.x0; i <= Math.floor((Math.max(ax, bx) + REICH) / ZELLE) - this.x0; i++) for (let j = Math.floor((Math.min(az, bz) - REICH) / ZELLE) - this.z0; j <= Math.floor((Math.max(az, bz) + REICH) / ZELLE) - this.z0; j++) {
          const c = j * this.nx + i; if (i < 0 || j < 0 || i >= this.nx || j >= this.nz || schon.has(c)) continue; schon.add(c); (zellen[c] ??= []).push(k);
        }
      }
    });
    this.kasten = this.kisten.map(([cx, cz, a, b, gier, art]) => { const h = Math.hypot(a, b); return { cx, cz, a, b, su: Math.sin(gier), cu: Math.cos(gier), art, hoehe: KISTEN[art]?.hoehe ?? 1.5, r: h }; });
    this.fahrbar = this.kasten.filter(k => k.art === 'panzer' || k.art === 'marder');   // 0.58.0: Postenpanzer fahren – nicht im festen Raster, sondern immer geprüft
    this.kasten.forEach((k, i) => { if (!this.fahrbar.includes(k)) rand(k.cx - k.r, k.cz - k.r, k.cx + k.r, k.cz + k.r, 100000 + i); });
    // Liste je Zelle: nur die Zellen, die nah an einer Kante oder einem Kasten liegen, werden genau geprüft; alle anderen sind ganz drinnen oder ganz draußen (Mittelpunkt)
    this.zelle = zellen.map(l => l && Int32Array.from(l));
    this.drin = new Uint8Array(this.nx * this.nz);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) this.drin[j * this.nx + i] = imPolygon(this.ring, (this.x0 + i + 0.5) * ZELLE, (this.z0 + j + 0.5) * ZELLE) ? 1 : 0;
  }
  // Liegt (x, z) innerhalb der Fläche? (ohne Dicke und Abstand)
  innen(x, z) {
    const l = this.streifen[Math.floor((z - this.huelle.z0) / STREIFEN)]; if (!l) return false; let d = false;
    for (let i = 0; i < l.length; i += 4) { const az = l[i + 1], bz = l[i + 3]; if ((az > z) !== (bz > z) && x < (l[i + 2] - l[i]) * (z - az) / (bz - az) + l[i]) d = !d; }
    return d;
  }
  // beweglichen Kasten (Index wie kisten) versetzen
  setzeKasten(i, cx, cz, gier) { const k = this.kasten[i]; if (!this.fahrbar.includes(k)) return; k.cx = cx; k.cz = cz; k.su = Math.sin(gier); k.cu = Math.cos(gier); }
  // Ist ein Körper (Kreis r) bei (x, z) blockiert: draußen, an einer Kante (Dicke + r) oder in einem Kasten?
  zu(x, z, r) {
    for (const b of this.fahrbar) {
      const px = x - b.cx, pz = z - b.cz; if (b.aus || Math.abs(px) > b.r + r || Math.abs(pz) > b.r + r) continue;
      const u = Math.abs(px * b.su + pz * b.cu) - b.a, v = Math.abs(px * b.cu - pz * b.su) - b.b, du = Math.max(u, 0), dv = Math.max(v, 0);
      if ((u <= 0 && v <= 0) || du * du + dv * dv < r * r) return true;
    }
    const i = Math.floor(x / ZELLE) - this.x0, j = Math.floor(z / ZELLE) - this.z0;
    if (i < 0 || j < 0 || i >= this.nx || j >= this.nz) return true;
    const l = this.zelle[j * this.nx + i];
    if (!l) return !this.drin[j * this.nx + i];
    if (!this.innen(x, z)) return true;
    for (let q = 0; q < l.length; q++) {
      const k = l[q];
      if (k < 100000) {
        const s = this.seg[k], dx = s.x1 - s.x0, dz = s.z1 - s.z0, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / l2)) : 0, ex = x - s.x0 - t * dx, ez = z - s.z0 - t * dz, rr = s.halb + r;
        if (ex * ex + ez * ez < rr * rr) return true;
      } else {
        const b = this.kasten[k - 100000], px = x - b.cx, pz = z - b.cz, u = Math.abs(px * b.su + pz * b.cu) - b.a, v = Math.abs(px * b.cu - pz * b.su) - b.b;
        if (u <= 0 && v <= 0) return true; const du = Math.max(u, 0), dv = Math.max(v, 0); if (du * du + dv * dv < r * r) return true;
      }
    }
    return false;
  }
  // Abstand von (x, z) zur nächsten Kante des Rings (m, ohne Dicke); langsam – nur für Werkzeuge und Prüfungen
  abstand(x, z) {
    let best = Infinity; for (const s of this.seg) { const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / l2)) : 0; best = Math.min(best, Math.hypot(x - s.x0 - t * dx, z - s.z0 - t * dz)); }
    return best;
  }
  // Strahl (x0,z0) → (x1,z1) gegen Kanten und Kästen: Anteil t des ersten Treffers und Höhe der getroffenen Wand, sonst { t: 1, hoehe: 0 }. Für Schüsse: eine Wand hält nur, was darunter fliegt.
  strahl(x0, z0, x1, z1) {
    const rx = x1 - x0, rz = z1 - z0; let best = 1, hoehe = 0;
    const treffe = (ax, az, bx, bz, h) => {
      const sx = bx - ax, sz = bz - az, d = rx * sz - rz * sx; if (Math.abs(d) < 1e-12) return;
      const t = ((ax - x0) * sz - (az - z0) * sx) / d, u = ((ax - x0) * rz - (az - z0) * rx) / d;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && t < best) { best = t; hoehe = h; }
    };
    const huelle = this.huelle; if (Math.max(x0, x1) < huelle.x0 || Math.min(x0, x1) > huelle.x1 || Math.max(z0, z1) < huelle.z0 || Math.min(z0, z1) > huelle.z1) return { t: 1, hoehe: 0 };
    const n = Math.max(1, Math.ceil(Math.hypot(rx, rz) / ZELLE)), gesehen = new Set();
    for (let q = 0; q <= n; q++) {
      const x = x0 + rx * q / n, z = z0 + rz * q / n, i = Math.floor(x / ZELLE) - this.x0, j = Math.floor(z / ZELLE) - this.z0;
      for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) {
        const ii = i + a, jj = j + c; if (ii < 0 || jj < 0 || ii >= this.nx || jj >= this.nz) continue;
        const l = this.zelle[jj * this.nx + ii]; if (!l) continue;
        for (const k of l) {
          if (gesehen.has(k)) continue; gesehen.add(k);
          if (k < 100000) { const s = this.seg[k]; treffe(s.x0, s.z0, s.x1, s.z1, s.hoehe); }
          else { const b = this.kasten[k - 100000], ecken = [[-b.a, -b.b], [b.a, -b.b], [b.a, b.b], [-b.a, b.b]].map(([u, v]) => [b.cx + u * b.su + v * b.cu, b.cz + u * b.cu - v * b.su]); for (let e = 0; e < 4; e++) treffe(ecken[e][0], ecken[e][1], ecken[(e + 1) % 4][0], ecken[(e + 1) % 4][1], b.hoehe); }
        }
      }
    }
    for (const b of this.fahrbar) {
      if (b.aus) continue; const ecken = [[-b.a, -b.b], [b.a, -b.b], [b.a, b.b], [-b.a, b.b]].map(([u, v]) => [b.cx + u * b.su + v * b.cu, b.cz + u * b.cu - v * b.su]);
      for (let e = 0; e < 4; e++) treffe(ecken[e][0], ecken[e][1], ecken[(e + 1) % 4][0], ecken[(e + 1) % 4][1], b.hoehe);
    }
    return { t: best, hoehe };
  }
}
