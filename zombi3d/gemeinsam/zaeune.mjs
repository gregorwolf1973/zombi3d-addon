// Gartenzäune, Hecken und Mauern (0.66.0) aus client/welt/zaeune.json (tools/zaeune_bauen.mjs). Server UND Client.
// Format: { l: [[art, höhe, x0, z0, x1, z1, bau?], …] } – Stücke bis 2,5 m; art 0 = Zaun, 1 = Hecke, 2 = Mauer; bau = 1: Bauzaun (13.12., tools/baustelle_bauen.py).
// Zäune und niedrige Hecken/Mauern (≤ KLETTER_HOCH) sind kein Hindernis: wer hineinläuft, klettert langsam hinüber (zaunTiefe → Tempo und Höhe).
// Hohe Hecken und Mauern sperren Körper, Blicke und Schüsse. Kriecher kommen nirgends hinüber. Fahrzeuge fahren Zäune ab BRECH_TEMPO um
// (ein Panzer alles); Hecken und Mauern halten sie auf.
export const ZA_ZAUN = 0, ZA_HECKE = 1, ZA_MAUER = 2;
export const HECKE_KLETTER = 1.0;   // 0.99.152 Gregor 11.12.: Hecken nur bis 1,0 m überkletterbar (Zäune immer, Mauern bis KLETTER_HOCH)
export const KLETTER_HOCH = 1.4, KLETTER_TEMPO = 0.75, KLETTER_TEMPO_ZOMBIE = 0.28, BRECH_TEMPO = 5.5;   // m; Anteil des Tempos beim Klettern (24.12. Gregor: Spieler rasch hinüber, vorher auch 0,28; Zombies und Soldaten der KI weiter langsam); m/s (20 km/h)
export const HALB = [0.08, 0.35, 0.18];   // halbe Dicke je Art
// 16.12. Unterarten der Sportplätze (gemeinsam/sportplaetze.mjs, gezeichnet von client/sportdinge.mjs), Feld 8 der Stücke; 0–4: gemeinsam/zaunarten.mjs.
// HOCH = hoher Maschendraht/Ballfang, KOPPEL = Holzgeländer, HOLM = Rohrgeländer, TENNIS = Netz. Alle lassen Blicke und Schüsse durch; SPERRT: nicht überkletterbar; FEST: nur Panzer und Explosionen
export const ZS = { HOCH: 5, KOPPEL: 6, HOLM: 7, TENNIS: 8, TOR: 9, TORSEITE: 10, BANK: 11, STUHL: 12, MAST: 13, KORB: 14, WEIDE: 15 };   // 26.12. WEIDE: Weidezaun in Königsdorf (Holzpfosten, drei Drähte; tools/zaeune_koenigsdorf.mjs), kippt wie die Sportteile
// 25.12. LVL3 Kertsch (tools/krim_ausstattung.mjs, gezeichnet von client/krimzaun.mjs): BLECH Wellasbest- und Blechzaun, TOR Blechtor – verdecken den Blick, Kugeln gehen durch, man klettert hinüber;
// BETON Plattenzaun ПО-2 – hält Körper, Blick und Kugeln auf, nur Panzer und Explosionen legen ihn um; WELLE und STAB niedrige Metallzäune, durchsichtig. Feld 10 der Stücke: Farbe
export const ZK = { BLECH: 20, TOR: 21, BETON: 22, WELLE: 23, STAB: 24 };
const SPERRT = new Set([ZS.HOCH, ZS.TOR, ZS.TORSEITE, ZS.STUHL, ZS.MAST, ZS.KORB, ZK.BETON]), FEST = new Set([ZS.MAST, ZS.KORB, ZK.BETON]), SICHTSCHUTZ = new Set([ZK.BLECH, ZK.TOR]);
// 25.12. Gregor: „in die Zäune und Betonwände möchte ich mit einer Grapi, Granate, PZF usw. ein Loch machen können, damit ich durch kann“ – weg[k]: LIEGT = umgefahren, LOCH = aufgesprengt
// (nur Reste und Brocken bleiben, client/zaunloch.mjs; begehbar wie ein liegendes Stück). Teile der Sportplätze kippen wie bisher, Masten hält eine kleine Sprengung aus
export const LIEGT = 1, LOCH = 2;
export const SPRENGWEITE = { granate: [1.6, 0.35], 1: [1.5, 0.6], 2: [2.8, 1.2], 3: [6, 2.5] };   // m: so nah muss die Explosion am Zaun sein, so weit reicht die Lücke zu jeder Seite (ganze Stücke, je bis 2,5 m); Zahlen: Einschlagstärke (server/einschlag.mjs)
const ganz = s => s.sub >= ZS.KOPPEL && s.sub <= ZS.WEIDE, mast = s => s.sub === ZS.MAST || s.sub === ZS.KORB;
const REICH = 0.35, HUB_ANTEIL = 0.6, ZELLE = 8, RAND = 2;
const schluessel = (i, j) => (i + 4096) * 8192 + (j + 4096);
const abstand = (s, x, z) => { const t = Math.max(0, Math.min(1, ((x - s.x0) * s.dx + (z - s.z0) * s.dz) / s.l2)); return Math.hypot(x - s.x0 - t * s.dx, z - s.z0 - t * s.dz); };

// Alleinstehende Stummel weglassen (tools/zaeune_bauen.mjs): Stücke, die sich an den Enden berühren, zählen zusammen; Gruppen unter `mind` m wirken wie
// vergessene Reste. l = Liste im Format von zaeune.json → gefilterte Liste
export const KURZ_M = 3;
export function ohneKurze(l, mind = KURZ_M) {
  const eltern = l.map((_, k) => k), wurzel = k => eltern[k] === k ? k : (eltern[k] = wurzel(eltern[k])), gitter = new Map(), zelle = (x, z) => schluessel(Math.floor(x / 4), Math.floor(z / 4));
  const seg = l.map(([, , x0, z0, x1, z1]) => ({ x0, z0, x1, z1, dx: x1 - x0, dz: z1 - z0, l2: (x1 - x0) ** 2 + (z1 - z0) ** 2 || 1e-6 }));
  seg.forEach((s, k) => { for (const q of [0, 0.5, 1]) { const c = zelle(s.x0 + s.dx * q, s.z0 + s.dz * q); (gitter.get(c) ?? gitter.set(c, []).get(c)).push(k); } });
  seg.forEach((s, k) => { for (const [x, z] of [[s.x0, s.z0], [s.x1, s.z1]]) for (let i = -4; i <= 4; i += 4) for (let j = -4; j <= 4; j += 4) for (const o of gitter.get(zelle(x + i, z + j)) ?? []) if (o !== k && abstand(seg[o], x, z) < 0.35) eltern[wurzel(o)] = wurzel(k); });
  const lang = new Map(); seg.forEach((s, k) => lang.set(wurzel(k), (lang.get(wurzel(k)) ?? 0) + Math.sqrt(s.l2)));
  return l.filter((_, k) => lang.get(wurzel(k)) >= mind);
}

// 0.99.152 Gregor 11.12. (Paket L4): Hecken waren bis 2,4 m hohe Wände (Kappe der Daten). Jetzt 1,0–1,8 m: die Höhe aus den Daten (0,8–2,4) wird auf 1,0–1,7 gestaucht,
// dazu eine sanfte Schwankung nach dem Ort (±0,1 m, gleich für Nachbarstücke) – Server (Sicht, Schuss, Klettern) und Client (Zeichnung) lesen dasselbe s.h.
export const HECKE_MIN = 1.0, HECKE_MAX = 1.8;
const heckeRauschen = (x, z) => Math.sin(x * 0.21 + z * 0.13) * 0.55 + Math.sin(x * 0.07 - z * 0.19 + 1.3) * 0.45;
export function heckeHoehe(h, x0, z0, x1, z1) {
  const basis = HECKE_MIN + Math.max(0, Math.min(1, (h - 0.8) / 1.6)) * 0.7;
  return +Math.max(HECKE_MIN, Math.min(HECKE_MAX, basis + 0.1 * heckeRauschen((x0 + x1) / 2, (z0 + z1) / 2))).toFixed(2);
}
export class Zaeune {
  constructor(daten) {
    this.reihen = daten?.reihen ?? null;   // 13.12. Reihenhaus-Gärten (gemeinsam/reihengaerten.mjs): Dinge + Wege neben den Zaunstücken; Feld 7 = bau (Bauzaun Lorenzareal), Feld 8 = Unterart der Reihenhaus-Grenze
    this.seg = (daten?.l ?? []).map(([art, h0, x0, z0, x1, z1, bau, sub, grp, ton]) => { const h = art === ZA_HECKE ? heckeHoehe(h0, x0, z0, x1, z1) : h0; return { art, h, sub, x0, z0, x1, z1, dx: x1 - x0, dz: z1 - z0, l2: (x1 - x0) ** 2 + (z1 - z0) ** 2 || 1e-6, bau: bau === 1, halb: HALB[art] ?? 0.1, durch: sub >= 5 && sub < 20 || sub >= ZK.WELLE, fest: FEST.has(sub), dicht: SICHTSCHUTZ.has(sub), ton, grp: grp || undefined, kletter: SPERRT.has(sub) ? false : art === ZA_ZAUN || h <= (art === ZA_HECKE ? HECKE_KLETTER : KLETTER_HOCH) }; });
    this.weg = new Uint8Array(this.seg.length); this.neu = []; this.version = 0; this.gitter = new Map();
    this.gruppen = new Map(); this.seg.forEach((s, k) => { if (s.grp) (this.gruppen.get(s.grp) ?? this.gruppen.set(s.grp, []).get(s.grp)).push(k); });   // Teile, die zusammen fallen (Fußballtore)
    this.seg.forEach((s, k) => {
      for (let i = Math.floor((Math.min(s.x0, s.x1) - RAND) / ZELLE); i <= Math.floor((Math.max(s.x0, s.x1) + RAND) / ZELLE); i++)
        for (let j = Math.floor((Math.min(s.z0, s.z1) - RAND) / ZELLE); j <= Math.floor((Math.max(s.z0, s.z1) + RAND) / ZELLE); j++) {
          const c = schluessel(i, j); (this.gitter.get(c) ?? this.gitter.set(c, []).get(c)).push(k);
        }
    });
  }
  bei(x, z) { return this.gitter.get(schluessel(Math.floor(x / ZELLE), Math.floor(z / ZELLE))); }
  // Blockiert für einen Körper (Kreis r ≤ 1,5 m)? hopt.fahrzeug: { tempo, panzer }; hopt.kriecher: auch Niedriges sperrt
  blockiert(x, z, r, hopt = null) {
    const l = this.bei(x, z); if (!l) return false;
    const fz = !!hopt?.fahrzeug; if (fz && hopt.panzer) return false;
    for (let q = 0; q < l.length; q++) {
      const k = l[q], s = this.seg[k]; if (this.weg[k]) continue;
      if (fz && hopt.hecken && s.art === ZA_HECKE) continue;   // Gregor 8.12.: Lkw fahren durch Hecken (Panzer durch alles, oben)
      if (fz ? s.art === ZA_ZAUN && !s.fest && Math.abs(hopt.tempo ?? 0) >= BRECH_TEMPO : s.kletter && !hopt?.kriecher) continue;
      if (abstand(s, x, z) < s.halb + r) return true;
    }
    return false;
  }
  // wie tief steckt eine Figur gerade in etwas, über das man klettert? → { t: 0..1, h }
  kletternAn(x, z) {
    const l = this.bei(x, z); let t = 0, h = 0; if (!l) return null;
    for (let q = 0; q < l.length; q++) {
      const k = l[q], s = this.seg[k]; if (this.weg[k] || !s.kletter) continue;
      const R = s.halb + REICH, d = abstand(s, x, z); if (d < R && 1 - d / R > t) { t = 1 - d / R; h = s.h; }
    }
    return t > 0 ? { t, h } : null;
  }
  hub(x, z) { const k = this.kletternAn(x, z); return k ? k.h * HUB_ANTEIL * Math.sin(Math.min(1, k.t * 1.6) * Math.PI / 2) : 0; }
  // Fahrzeug bricht durch: Zäune (Panzer: alles) im Kreis r fallen. → Anzahl neu gefallener Stücke
  brechen(x, z, r, panzer = false) {
    const l = this.bei(x, z); let n = 0; if (!l) return 0;
    for (let q = 0; q < l.length; q++) {
      const k = l[q], s = this.seg[k]; if (this.weg[k] || (!panzer && (s.art !== ZA_ZAUN || s.fest))) continue;
      if (abstand(s, x, z) < s.halb + r) { this.fallen(k); this.neu.push(k); n++; }
    }
    return n;
  }
  // Explosion bei (x, z), `ueber` m über dem Boden: das nächste Stück im Umkreis `reich` und seine Nachbarn bis `breit` m neben der Stelle werden aufgesprengt → Anzahl
  aufsprengen(x, z, reich, breit = 0.5, { ueber = 0, stark = false } = {}) {
    let nah = -1, best = Infinity; const geht = k => !this.weg[k] && (stark || !mast(this.seg[k])) && ueber < this.seg[k].h + Math.min(1, reich / 2);
    const um = (px, pz, r, f) => { const gesehen = new Set(); for (let a = px - r; a < px + r + ZELLE; a += ZELLE) for (let b = pz - r; b < pz + r + ZELLE; b += ZELLE) for (const k of this.bei(Math.min(a, px + r), Math.min(b, pz + r)) ?? []) if (!gesehen.has(k)) { gesehen.add(k); if (geht(k)) f(k, abstand(this.seg[k], px, pz) - this.seg[k].halb); } };
    um(x, z, reich, (k, d) => { if (d <= reich && d < best) { best = d; nah = k; } }); if (nah < 0) return 0;
    const s = this.seg[nah], t = Math.max(0, Math.min(1, ((x - s.x0) * s.dx + (z - s.z0) * s.dz) / s.l2)), fx = s.x0 + t * s.dx, fz = s.z0 + t * s.dz, alle = [nah]; um(fx, fz, breit, (k, d) => { if (k !== nah && d <= breit) alle.push(k); });
    let n = 0; for (const k of alle) if (this.fallen(k, ganz(this.seg[k]) ? LIEGT : LOCH)) { this.neu.push(k); n++; }
    return n;
  }
  // Geschoss mit Sprengkopf von (x0, z0) nach (x1, z1): erstes Stück, an dem es hochgeht → { t: 0..1, k }. hoehe(t): Höhe der Bahn über dem Boden. Hart (Mauern, Betonplatten) hält jedes auf;
  // alle: auch Latten-, Blech- und Maschendrahtzäune (Panzerfaust und Granatpistole des Spielers), aber erst ab Anteil ab (davor ist es noch nicht scharf). sammeln: Liste aller weichen Stücke auf der Bahn
  strahlSpreng(x0, z0, x1, z1, hoehe, alle = false, ab = 0, sammeln = null) {
    const rx = x1 - x0, rz = z1 - z0, n = Math.max(1, Math.ceil(Math.hypot(rx, rz) / (ZELLE / 2))); let best = 1, nr = -1, alt = null;
    for (let i = 0; i <= n && (i - 2) / n < best; i++) {
      const l = this.bei(x0 + rx * i / n, z0 + rz * i / n); if (!l || l === alt) continue; alt = l;
      for (let q = 0; q < l.length; q++) {
        const k = l[q], s = this.seg[k]; if (this.weg[k] || s.art === ZA_HECKE || (s.durch && s.h < 1.5)) continue;
        const hart = !s.kletter && !s.durch && !s.dicht; if (!hart && !alle) continue;
        const d = rx * s.dz - rz * s.dx; if (Math.abs(d) < 1e-12) continue;
        const t = ((s.x0 - x0) * s.dz - (s.z0 - z0) * s.dx) / d, u = ((s.x0 - x0) * rz - (s.z0 - z0) * rx) / d;
        if (!(t >= (hart ? 0 : ab) && t < best && u >= -0.02 && u <= 1.02) || !(hoehe(t) < s.h)) continue;
        if (sammeln && !hart) { sammeln.push([t, k]); continue; } best = t; nr = k;
      }
    }
    return { t: best, k: nr };
  }
  fallen(k, art = LIEGT) { if (!this.seg[k] || this.weg[k]) return false; this.weg[k] = art; if (this.seg[k].grp) for (const o of this.gruppen.get(this.seg[k].grp)) this.weg[o] = 1; this.version++; return true; }
  stellen() { if (this.weg.some(v => v)) { this.weg.fill(0); this.version++; } this.neu.length = 0; }
  // 26.12. niedrige Hecke oder Mauer (übersteigbar) zwischen a und b ({ x, y, z }), die bis über die Blicklinie reicht: nur Sichtschutz für die KI (kollision.buschZwischen) – der Spieler sieht auch nicht hindurch
  niedrigZwischen(a, b, boden) {
    const rx = b.x - a.x, rz = b.z - a.z, n = Math.max(1, Math.ceil(Math.hypot(rx, rz) / (ZELLE / 2)));
    for (let i = 0; i <= n; i++) {
      const l = this.bei(a.x + rx * i / n, a.z + rz * i / n); if (!l) continue;
      for (let q = 0; q < l.length; q++) {
        const k = l[q], s = this.seg[k]; if (!s.kletter || (s.art !== ZA_HECKE && s.art !== ZA_MAUER) || s.durch || this.weg[k]) continue;
        const d = rx * s.dz - rz * s.dx; if (Math.abs(d) < 1e-12) continue;
        const t = ((s.x0 - a.x) * s.dz - (s.z0 - a.z) * s.dx) / d, u = ((s.x0 - a.x) * rz - (s.z0 - a.z) * rx) / d;
        if (t > 0 && t < 1 && u >= -0.02 && u <= 1.02 && a.y + (b.y - a.y) * t < boden(a.x + rx * t, a.z + rz * t) + s.h) return true;
      }
    }
    return false;
  }
  // erstes Stück, das Blick oder Schuss aufhält (nicht Kletterbares): { t: 0..1, h }; schuss: 0.75.0 Hecken lassen Kugeln durch (nur Sichtschutz)
  // gehen: auch hohe Maschendrahtzäune zählen (Weg für einen Körper, nicht für Blick und Kugel)
  strahl(x0, z0, x1, z1, schuss = false, gehen = false) {
    const rx = x1 - x0, rz = z1 - z0, n = Math.max(1, Math.ceil(Math.hypot(rx, rz) / (ZELLE / 2))); let best = 1, h = 0;
    for (let i = 0; i <= n; i++) {
      const l = this.bei(x0 + rx * i / n, z0 + rz * i / n); if (!l) continue;
      for (let q = 0; q < l.length; q++) {
        const k = l[q], s = this.seg[k]; if ((s.kletter && (gehen || !s.dicht)) || this.weg[k] || (s.durch && !gehen) || (schuss && (s.art === ZA_HECKE || s.dicht))) continue;
        const d = rx * s.dz - rz * s.dx; if (Math.abs(d) < 1e-12) continue;
        const t = ((s.x0 - x0) * s.dz - (s.z0 - z0) * s.dx) / d, u = ((s.x0 - x0) * rz - (s.z0 - z0) * rx) / d;
        if (t >= 0 && t < best && u >= -0.02 && u <= 1.02) { best = t; h = s.h; }
      }
    }
    return { t: best, h };
  }
}
