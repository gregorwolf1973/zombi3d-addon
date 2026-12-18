// Blick von außen durch die Fenster (0.99.0): Schein-Zimmer hinter jeder Scheibe („Interior Mapping“, ein Strahl-Box-Schnitt im Fenster-Raum, alles prozedural im
// Glas-Shader von client/nachtlicht.mjs fensterMaterial – keine Texturen, kein zweiter Durchgang). Dazu die Logik, welche Häuser ihr echtes Innere zeigen
// (Glas durchsichtig) und welche das Schein-Zimmer: reine Funktionen ohne three.js (tests/paket0990_fenster.test.mjs).

// Stufe aus der Grafikstufe (client/qualitaetsregler.mjs, Feld `fenster`): 2 = voll (Vorhänge, Möbel, Muster), 1 = nur Raumkasten (Tablet), 0 = aus (alte Scheibe)
// Fenstermaße (m) wie in client/haeuser.mjs: Rahmen W0 × H0, Scheibe 0,1 m kleiner
export const FENSTER_B = 1.1, FENSTER_H = 1.35, SCHEIBE_B = FENSTER_B - 0.1, SCHEIBE_H = FENSTER_H - 0.1;
export const TAG_HELL = 0.42;   // Helligkeit des Schein-Zimmers am Tag (Faktor auf Albedo × Lichtform; Ziel: 0,25–0,4 der Außenwand)
export const fensterStufeU = { value: 2 };
// Reichweite des durchsichtigen Glases an begehbaren Häusern (m); nach Grafikstufe (Feld `fensterNah`)
export const DURCH_VOLL = 30, DURCH_TABLET = 20, DURCH_HYSTERESE = 6;
export const durchReichweite = stufe => (stufe >= 2 ? DURCH_VOLL : stufe >= 1 ? DURCH_TABLET : 0);

// Abstand eines Hauses (Umrissrechteck bbox [x0, z0, x1, z1]) zum Betrachter
export const hausAbstand = (b, x, z) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));
// Welche Häuser zeigen ihr echtes Inneres? `bisher`: Menge der bisher durchsichtigen Hausnummern (Hysterese: erst jenseits der Reichweite + DURCH_HYSTERESE wieder
// zu), `haeuser`: [{ nr, bbox }] der Häuser mit gezeichnetem Innenraum. Rückgabe: neue Menge. Stufe 0 (aus): leer
export function durchsichtigeHaeuser(haeuser, x, z, stufe, bisher = new Set()) {
  const lim = durchReichweite(stufe), aus = new Set();
  if (lim <= 0) return aus;
  for (const h of haeuser) { const d = hausAbstand(h.bbox, x, z); if (d <= lim || (bisher.has(h.nr) && d <= lim + DURCH_HYSTERESE)) aus.add(h.nr); }
  return aus;
}
// 18.12. Gregor: „von außen sieht es so aus, als ob man hinein kann, aber durch Fenster oder Türen kann man nicht“ – das Schein-Zimmer nur noch an Fenstern,
// hinter denen ein echter Raum liegt (Erdgeschoss begehbarer Häuser, Obergeschoss nur mit Treppe, Hallen ganz). Alle anderen (Garagen, Nebengebäude, Gewerbe
// ohne Innenplan, Dachgeschoss) bekommen aDurch = ZU: Rollladen, zugezogene Vorhänge oder Jalousie (fzZu)
export const ZU = 2;
// Räume je Hausnummer aus dem Index der Innenpläne (Einträge [nr, kachel, tx, tz, lager, zustand, thema, yf, decken]) und geladenen Plänen ({ nr, plan })
export function raeumeVon(index = [], haeuser = []) {
  const m = new Map();
  for (const h of index) m.set(h[0], { yf: h[7], decken: h[8], halle: !!h[4] || !!h[6] });
  for (const h of haeuser) if (!m.has(h.nr)) m.set(h.nr, { yf: h.plan.yf ?? 0, decken: h.plan.raumH ? 0 : h.plan.og ? 2 : 1, halle: !!h.plan.halle });
  return m;
}
// Fenster ohne Raum dahinter: fenster [{ y (Unterkante) }], hausVon[i] Hausnummer (−1 unbekannt: bleibt), raeume aus raeumeVon, frei: Häuser mit eigener Darstellung
// (Rathaus, Kaufmarkt) bleiben wie sie sind. Rückgabe: Menge der Fensternummern
export function fensterOhneRaum(fenster, hausVon, raeume, frei = new Set(), geschoss = 2.8) {
  const aus = new Set();
  fenster.forEach((f, i) => {
    const k = hausVon[i]; if (k == null || k < 0 || frei.has(k)) return;
    const r = raeume.get(k); if (!r) { aus.add(i); return; }
    if (r.halle || r.decken === 0) return;
    if (f.y > r.yf + (r.decken >= 2 ? 2 * geschoss - 0.4 : geschoss + 0.1)) aus.add(i);
  });
  return aus;
}
export const mengeGleich = (a, b) => { if (a.size !== b.size) return false; for (const k of a) if (!b.has(k)) return false; return true; };

// Instanz-Attribut aDurch (0 = Schein-Zimmer, 1 = durchsichtig) für die Fenster der Häuser in `menge`; `vonHaus`: Map Hausnummer → Fensternummern. Gibt die geänderten Fenster zurück
export function durchSchreiben(durch, vonHaus, menge) {
  let n = 0;
  for (const [k, ids] of vonHaus) { const w = menge.has(k) ? 1 : 0; for (const i of ids) if (durch[i] !== w) { durch[i] = w; n++; } }
  return n;
}

const PALETTE = `
vec3 fzTapete(float h) {   // gedeckte Wandtöne (sRGB, unten nach linear gewandelt)
  vec3 c = h < 0.125 ? vec3(0.80, 0.74, 0.60) : h < 0.25 ? vec3(0.58, 0.64, 0.54) : h < 0.375 ? vec3(0.54, 0.60, 0.68) : h < 0.5 ? vec3(0.74, 0.62, 0.58)
    : h < 0.625 ? vec3(0.78, 0.77, 0.73) : h < 0.75 ? vec3(0.72, 0.60, 0.38) : h < 0.875 ? vec3(0.58, 0.48, 0.38) : vec3(0.64, 0.50, 0.44);
  return pow(c, vec3(2.2));
}
vec3 fzStoff(float h) {   // Vorhänge: gedeckt, etwas dunkler
  vec3 c = h < 0.2 ? vec3(0.55, 0.30, 0.28) : h < 0.4 ? vec3(0.34, 0.42, 0.34) : h < 0.6 ? vec3(0.62, 0.55, 0.40) : h < 0.8 ? vec3(0.36, 0.40, 0.52) : vec3(0.70, 0.66, 0.60);
  return pow(c, vec3(2.2));
}`;

// GLSL: Funktionen des Schein-Zimmers. fzZimmer liefert die Farbe (Albedo) und die Beleuchtungsformen für Tageslicht und Lampe; Vorhänge/Jalousie als Überlagerung fzVorhang.
export const ZIMMER_GLSL = `
float fzH(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float fzH2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fzV(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fzH2(i), fzH2(i + vec2(1.0, 0.0)), f.x), mix(fzH2(i + vec2(0.0, 1.0)), fzH2(i + vec2(1.0, 1.0)), f.x), f.y); }
// Linie bei ganzzahligem c (Breite w im Wertebereich von c), geglättet nach Bildschirmableitung: flimmert nicht in der Ferne
float fzLinie(float c, float w, float fern) { float d = abs(fract(c + 0.5) - 0.5), a = min(fwidth(c), 0.5) * 1.3 + 0.002; return (1.0 - smoothstep(w, w + a, d)) * (1.0 - fern) * clamp(0.5 / max(a * 2.0, 0.001), 0.0, 1.0); }
${PALETTE}
// uv 0..1 auf der Scheibe, rd Strahl im Fenster-Raum (z nach außen), gr Größe der Scheibe (m), s Saat 0..1, fern 0..1 (Detail ausblenden), voll: Stufe 2
// aus: alb Farbe, sTag Tageslichtform, sLampe Lampenform (beides um 1)
void fzZimmer(vec2 uv, vec3 rd, vec2 gr, float s, float fern, bool voll, out vec3 alb, out float sTag, out float sLampe) {
  float W = gr.x, rl = 0.25 + 1.7 * fzH(s * 3.1), rr = 0.25 + 1.7 * fzH(s * 5.7), D = 2.8 + 1.9 * fzH(s * 7.3);
  float fl = -(0.78 + 0.14 * fzH(s * 9.1)), ce = fl + 2.5 + 0.15 * fzH(s * 11.3);
  vec3 o = vec3((uv.x - 0.5) * W, uv.y * gr.y, 0.0), d = vec3(rd.x, rd.y, -rd.z);
  d = normalize(d); d.z = max(d.z, 0.03); if (abs(d.x) < 1e-4) d.x = 1e-4; if (abs(d.y) < 1e-4) d.y = 1e-4;
  float xl = -0.5 * W - rl, xr = 0.5 * W + rr;
  float tx = d.x > 0.0 ? (xr - o.x) / d.x : (xl - o.x) / d.x, ty = d.y > 0.0 ? (ce - o.y) / d.y : (fl - o.y) / d.y, tz = D / d.z;
  float t = min(tz, min(tx, ty));
  vec3 p = o + d * t;
  vec3 wand = fzTapete(fzH(s * 13.7));
  // Flächen: 0 Rückwand, 1 Seitenwand, 2 Boden, 3 Decke
  float hinten = step(tz, min(tx, ty)), seite = (1.0 - hinten) * step(tx, ty), quer = (1.0 - hinten) * (1.0 - seite);
  float boden = quer * step(d.y, 0.0), decke = quer * step(0.0, d.y);
  vec2 c = hinten > 0.5 ? p.xy : seite > 0.5 ? p.zy : p.xz;   // Koordinaten auf der Fläche
  float kante;   // Abstand zur nächsten Raumkante (für die Eckenverdunklung)
  if (hinten > 0.5) kante = min(min(p.x - xl, xr - p.x), min(p.y - fl, ce - p.y));
  else if (seite > 0.5) kante = min(min(p.z, D - p.z), min(p.y - fl, ce - p.y));
  else kante = min(min(p.x - xl, xr - p.x), min(p.z, D - p.z));
  float ecke = 0.62 + 0.38 * smoothstep(0.0, 0.55, kante);
  if (boden > 0.5) {
    bool teppich = fzH(s * 17.9) < 0.35;
    vec3 holz = pow(mix(vec3(0.52, 0.36, 0.22), vec3(0.34, 0.22, 0.13), fzH(s * 19.3)), vec3(2.2));
    if (teppich) { alb = pow(mix(vec3(0.46, 0.40, 0.36), vec3(0.34, 0.38, 0.40), fzH(s * 23.1)), vec3(2.2)) * (0.9 + 0.1 * fzV(c * 18.0)); }
    else { float br = floor(c.x / 0.15); alb = holz * (0.78 + 0.34 * fzH(br * 3.7 + s * 31.0)) * (1.0 - 0.45 * fzLinie(c.x / 0.15, 0.03, fern)); }
  } else if (decke > 0.5) {
    alb = vec3(0.80, 0.80, 0.77);
  } else {
    alb = wand * (seite > 0.5 ? 0.86 : 1.0);
    if (voll) {
      float art = fzH(s * 29.3);
      if (art < 0.3) alb *= 1.0 - 0.10 * fzLinie(c.x / 0.22, 0.2, fern);                         // Streifentapete
      if (fzH(s * 37.1) < 0.4 && p.y < fl + 1.0) alb = pow(vec3(0.38, 0.28, 0.19), vec3(2.2));
      alb *= 0.92 + 0.08 * fzV(c * vec2(5.0, 3.0) + s * 40.0);                                  // Putz leicht fleckig
      if (hinten > 0.5) {
        // Möbel an der Rückwand: Schrank oder Regal; Bild
        float cx = mix(xl + 0.6, xr - 0.6, fzH(s * 41.3)), bw = 0.9 + 0.8 * fzH(s * 43.7), hh = 1.1 + 1.0 * fzH(s * 47.9);
        if (fzH(s * 53.3) < 0.7 && abs(p.x - cx) < bw * 0.5 && p.y < fl + hh) {
          vec3 holz = pow(mix(vec3(0.30, 0.20, 0.12), vec3(0.20, 0.13, 0.09), fzH(s * 59.1)), vec3(2.2));
          float reg = step(0.5, fzH(s * 61.7)), fach = fzLinie((p.y - fl) / 0.36, 0.05, fern) * reg;
          float zeile = floor((p.y - fl) / 0.36), buch = reg * (1.0 - fach) * step(0.35, fzH2(vec2(floor(p.x * 22.0), zeile) + s * 7.0));   // Bücherrücken: schmale Streifen
          vec3 rueck = mix(holz * 1.6, fzStoff(fzH2(vec2(floor(p.x * 22.0), zeile) + s * 5.0)) * 0.55, 0.65);
          alb = mix(holz * (1.0 + 0.4 * fach), rueck, buch * (1.0 - fern * 0.6));
          if (fzLinie((p.x - cx) / (bw * 0.5), 0.02, fern) > 0.5 && reg < 0.5) alb *= 0.7;   // Schranktür-Fuge in der Mitte
          if (reg < 0.5) alb *= 1.0 - 0.3 * fzLinie((p.x - cx) / (bw * 0.5) * 0.5 + 0.25, 0.03, fern);
        } else if (fzH(s * 67.7) < 0.45 && abs(p.x - mix(xl + 0.6, xr - 0.6, fzH(s * 71.3))) < 0.32 && abs(p.y - (fl + 1.55)) < 0.24) {
          alb = abs(p.y - (fl + 1.55)) > 0.19 || abs(p.x - mix(xl + 0.6, xr - 0.6, fzH(s * 71.3))) > 0.27 ? pow(vec3(0.45, 0.38, 0.30), vec3(2.2)) : fzStoff(fzH(s * 73.1));   // Bild mit Rahmen
        }
      }
    }
  }
  // Licht: Tag dringt vom Fenster her ein (nahe Flächen hell, hinten dunkler), die Lampe hängt in der Raummitte unter der Decke
  float tiefe = clamp(p.z / D, 0.0, 1.0);
  sTag = (boden > 0.5 ? 0.85 : decke > 0.5 ? 0.6 : 1.0) * mix(1.0, 0.35, tiefe) * ecke * (0.6 + 0.8 * fzH(s * 127.1));   // je Fenster unterschiedlich hell
  vec3 L = vec3(0.5 * (xl + xr), ce - 0.15, D * 0.5);
  float dl = length(p - L);
  sLampe = (decke > 0.5 ? 1.15 : 1.0) * (0.35 + 1.6 / (1.0 + 0.55 * dl * dl)) * ecke;
  if (decke > 0.5 && length(p.xz - L.xz) < 0.22) { alb = vec3(1.0); sLampe = 1.7; }   // Lampenschirm
}
// Überlagerung in der Scheibe: Vorhänge links/rechts, Gardine, Jalousie halb unten. Rückgabe: Albedo in rgb, Deckkraft in a. voll: sonst nichts
vec4 fzVorhang(vec2 uv, float s, float fern) {
  vec4 r = vec4(0.0);
  float art = fzH(s * 79.3);
  if (art < 0.5) {   // Vorhänge links und rechts (halb durchscheinend, Stofffalten)
    float breite = 0.10 + 0.22 * fzH(s * 83.9), einseitig = fzH(s * 89.1), links = uv.x, rechts = 1.0 - uv.x;
    float m = (einseitig < 0.2) ? links : (einseitig < 0.4) ? rechts : min(links, rechts);
    float rand = breite + 0.03 * sin(uv.y * 5.0 + s * 20.0);
    float a = 1.0 - smoothstep(rand - 0.015, rand + 0.015, m);
    float falten = 0.78 + 0.22 * sin(uv.x * 62.0 + sin(uv.y * 3.0) * 0.6) * (1.0 - fern);
    r = vec4(fzStoff(fzH(s * 97.3)) * falten, a * 0.72);
  }
  if (fzH(s * 101.3) < 0.38) {   // Gardine: feines helles Netz über die ganze Scheibe, oben dichter
    float netz = 1.0 - 0.25 * (1.0 - fern) * sin(uv.x * 150.0) * sin(uv.y * 120.0);
    float a = (0.09 + 0.12 * uv.y) * netz;
    r = vec4(mix(r.rgb, vec3(0.78, 0.76, 0.70), a / max(r.a + a, 0.001) * 0.6), clamp(r.a + a * (1.0 - r.a), 0.0, 1.0));
  }
  if (fzH(s * 107.9) < 0.2) {   // Jalousie halb heruntergelassen: waagerechte Lamellen von oben bis zur Höhe h
    float h = 0.35 + 0.5 * fzH(s * 109.7);
    if (uv.y > h) { float lam = fract(uv.y * 26.0); float f = mix(1.0, smoothstep(0.0, 0.25, lam) * (1.0 - 0.3 * lam), 1.0 - fern); r = vec4(vec3(0.70, 0.68, 0.62) * (0.7 + 0.3 * f), 0.96); }
    else if (uv.y > h - 0.02) r = vec4(0.25, 0.24, 0.22, 0.96);
  }
  return r;
}
// 18.12. Fenster ohne Raum dahinter (aDurch = ZU): Rollladen (ganz oder fast ganz unten), zugezogene Vorhänge oder geschlossene Jalousie; Gewerbe: Jalousie oder
// Milchglasfolie. alb Farbe, tagF Anteil des Tageslichts, lampF wie viel Zimmerlicht nachts durchscheint
void fzZu(vec2 uv, float s, float fern, bool gw, out vec3 alb, out float tagF, out float lampF) {
  float art = fzH(s * 131.7), ton = fzH(s * 137.3);
  if (gw) {
    if (art < 0.65) {   // Lamellen-Jalousie, Lamellen leicht schräg: oben hell, unten im Schatten
      float lam = fract(uv.y * 30.0), tonG = 0.62 + 0.2 * ton;
      alb = pow(vec3(tonG, tonG, tonG * 0.96), vec3(2.2)) * mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.45, lam), 1.0 - fern) * (1.0 - 0.25 * fzLinie(uv.x * 3.0, 0.01, fern));
      tagF = 0.38; lampF = 0.2;
    } else {   // Milchglasfolie: graugrün, oben heller, wolkig, dahinter schemenhaft ein Regal
      float wolkig = 0.85 + 0.15 * fzV(uv * vec2(6.0, 9.0) + s * 30.0), regal = 1.0 - 0.25 * step(0.3, uv.y) * step(uv.y, 0.85) * step(0.5, fract(uv.y * 4.0 + 0.1)) * step(0.2, uv.x) * step(uv.x, 0.75);
      alb = pow(vec3(0.52, 0.56, 0.55), vec3(2.2)) * (0.75 + 0.25 * uv.y) * wolkig * regal; tagF = 0.32; lampF = 0.55;
    }
    return;
  }
  if (art < 0.45) {   // Rollladen: Lamellen, unten manchmal ein Spalt (dahinter dunkel)
    float spalt = fzH(s * 139.1) < 0.4 ? 0.04 + 0.12 * fzH(s * 149.9) : 0.0;
    vec3 farbe = ton < 0.35 ? vec3(0.62, 0.62, 0.60) : ton < 0.6 ? vec3(0.72, 0.68, 0.58) : ton < 0.8 ? vec3(0.42, 0.33, 0.25) : vec3(0.82, 0.82, 0.80);
    if (uv.y < spalt) { alb = vec3(0.01); tagF = 0.3; lampF = 1.0; return; }
    float lam = fract((uv.y - spalt) * 22.0), fuge = fzLinie((uv.y - spalt) * 22.0, 0.06, fern);
    alb = pow(farbe, vec3(2.2)) * (0.84 + 0.16 * smoothstep(0.0, 0.5, lam)) * (1.0 - 0.45 * fuge);
    tagF = 0.62; lampF = 0.04 * fuge;
  } else if (art < 0.82) {   // Vorhänge zugezogen: zwei Bahnen, Falten, in der Mitte ein schmaler Spalt
    float mitte = 0.5 + 0.06 * (fzH(s * 151.3) - 0.5), falten = 0.8 + 0.2 * sin(uv.x * 58.0 + sin(uv.y * 3.0 + s * 9.0) * 0.7) * (1.0 - fern);
    float spalt = 1.0 - smoothstep(0.004, 0.014, abs(uv.x - mitte));
    alb = fzStoff(fzH(s * 157.7)) * falten * (1.0 - 0.85 * spalt);
    tagF = 0.4; lampF = 0.5 + 0.5 * spalt;
  } else {   // Jalousie geschlossen: helle schmale Lamellen
    float lam = fract(uv.y * 34.0);
    alb = pow(vec3(0.78, 0.77, 0.73), vec3(2.2)) * mix(1.0, 0.7 + 0.3 * smoothstep(0.0, 0.35, lam), 1.0 - fern);
    tagF = 0.5; lampF = 0.18;
  }
}
// Staub und leichter Schmutz auf der Scheibe: 0..1 (unten und am Rand stärker)
float fzStaub(vec2 uv, float s) {
  float n = fzV(uv * vec2(7.0, 11.0) + s * 50.0) * 0.6 + fzV(uv * vec2(23.0, 41.0) + s * 20.0) * 0.4;
  float rand = max(smoothstep(0.82, 1.0, abs(uv.x - 0.5) * 2.0), smoothstep(0.7, 0.0, uv.y) * 0.8);
  return clamp(smoothstep(0.52, 0.92, n) * 0.35 + rand * 0.25, 0.0, 0.7);
}`;
