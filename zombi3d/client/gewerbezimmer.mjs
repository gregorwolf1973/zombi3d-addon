// 17.12. Räume hinter den Fenstern der Gewerbebauten (Plan: gemeinsam/gewerberaum.mjs): Büro, Lager mit Regalen, Paletten und Fässern, Werkstatt mit Autos, Maschinenhalle.
// GLSL für den Glas-Shader (client/nachtlicht.mjs fensterMaterial): ein Strahl je Bildpunkt gegen Raumkasten und einfache Körper (Quader, stehende Zylinder, Autoprofil) – echte Tiefe und
// Verdeckung, keine Texturen, kein zweiter Durchgang. Raumkoordinaten: x ab linker Wand, y ab Boden, z ab Scheibe nach innen; alle Fenster eines Raums rechnen im selben Raum.
// Stufe 1 (Tablet) und ferne Fenster: nur Raumkasten, Regale und Möbel als flaches Bild auf der Rückwand.
export const GEWERBE_GLSL = `
float gT; vec3 gN, gP; float gM, gS; vec3 gA, gB;   // bester Treffer: Strecke, Normale, Punkt; Stoff, Saat, Quader
#define GWF(r, g, b) pow(vec3(r, g, b), vec3(2.2))
void gwQuader(vec3 o, vec3 inv, vec3 a, vec3 b, float m, float s) {
  vec3 p = (a - o) * inv, q = (b - o) * inv, lo = min(p, q), hi = max(p, q); float n = max(lo.x, max(lo.y, lo.z)), f = min(hi.x, min(hi.y, hi.z));
  if (n < f && n > 0.01 && n < gT) { gT = n; gM = m; gS = s; gA = a; gB = b; gN = n == lo.x ? vec3(-sign(inv.x), 0.0, 0.0) : n == lo.y ? vec3(0.0, -sign(inv.y), 0.0) : vec3(0.0, 0.0, -sign(inv.z)); }
}
void gwFass(vec3 o, vec3 d, vec2 c, float r, float y0, float y1, float m, float s) {   // stehender Zylinder
  vec2 e = o.xz - c; float A = dot(d.xz, d.xz), B = dot(e, d.xz), C = dot(e, e) - r * r, w = B * B - A * C; if (w <= 0.0) return;
  float t = (-B - sqrt(w)) / A, y = o.y + d.y * t;
  if (t > 0.01 && t < gT && y > y0 && y < y1) { gT = t; gM = m; gS = s; gA = vec3(c.x, y0, c.y); gB = vec3(r, y1, r); gN = vec3((e + d.xz * t) / r, 0.0).xzy; }
  else if (d.y < 0.0 && o.y > y1) { t = (y1 - o.y) / d.y; vec2 q = e + d.xz * t; if (t < gT && dot(q, q) < r * r) { gT = t; gM = m + 0.5; gS = s; gA = vec3(c.x, y0, c.y); gB = vec3(r, y1, r); gN = vec3(0.0, 1.0, 0.0); } }
}
// Auto von der Seite: Höhe des Umrisses an der Stelle x (0..4.3 m), sch: 0 Limousine … 1 Kasten
float gwAutoHoch(float x, float k) {
  float haube = 0.70 + 0.16 * smoothstep(0.0, 1.1, x), dach = 1.43 + 0.35 * k, v = smoothstep(1.0, 1.75, x), h = 1.0 - smoothstep(mix(3.2, 4.1, k), mix(3.95, 4.28, k), x);
  return mix(mix(haube, 0.92, step(2.5, x)), dach, v * h) * smoothstep(-0.12, 0.10, x) * smoothstep(4.42, 4.2, x);
}
void gwAuto(vec3 o, vec3 d, vec3 a, float s) {   // a: vordere untere Ecke; Länge 4,3 m in x, Breite 1,72 m in z
  float k = step(0.72, fract(s * 7.3)), t0 = (a.z - o.z) / d.z, t1 = (a.z + 1.72 - o.z) / d.z, vx = fract(s * 3.1) < 0.5 ? 1.0 : -1.0; if (t0 > gT || t1 < 0.0) return; t0 = max(t0, 0.02);
  vec3 p = o + d * t0 - a, q = o + d * t1 - a; if (max(p.x, q.x) < 0.0 || min(p.x, q.x) > 4.3 || min(p.y, q.y) > 1.9 || max(p.y, q.y) < 0.0) return;
  float t = t0, dt = (t1 - t0) / 12.0, vor = t0; bool drin = false;
  for (int i = 0; i <= 12; i++) { p = o + d * t - a; float x = vx > 0.0 ? p.x : 4.3 - p.x; if (p.y > 0.2 && p.y < gwAutoHoch(x, k) && x > 0.0 && x < 4.3) { drin = true; break; } if (i == 0) { float r = min(length(vec2(x - 0.82, p.y - 0.32)), length(vec2(x - 3.42, p.y - 0.32))); if (r < 0.32) { drin = true; break; } } vor = t; t += dt; }
  if (!drin || t > gT) return;
  if (t > t0 + 1e-4) for (int i = 0; i < 5; i++) { float m = 0.5 * (vor + t); p = o + d * m - a; float x = vx > 0.0 ? p.x : 4.3 - p.x; if (p.y > 0.2 && p.y < gwAutoHoch(x, k) && x > 0.0 && x < 4.3) t = m; else vor = m; }
  gT = t; gS = s; gA = a; gB = vec3(vx, k, 0.0); gM = t > t0 + 1e-4 ? 8.0 : 7.0; float x = (o + d * t - a).x; x = vx > 0.0 ? x : 4.3 - x;
  gN = gM > 7.5 ? normalize(vec3(-(gwAutoHoch(x + 0.04, k) - gwAutoHoch(x - 0.04, k)) / 0.08 * vx, 1.0, 0.0)) : vec3(0.0, 0.0, -1.0);
}
// Palettenregal: Fach 2,7 m breit, Ebenen 1,55 m, Vorderkante z0, Tiefe 1,05 m
void gwRegal(vec3 o, vec3 d, vec3 inv, float z0, float B, float H, float s, float fern) {
  float t = (z0 - o.z) * inv.z; if (t > gT) return; vec3 p = o + d * t; float n = floor(B / 2.7), rand = 0.5 * (B - n * 2.7), hoch = min(H - 0.35, 1.55 * floor((H - 0.2) / 1.55) + 0.12); if (n < 1.0) return;
  float u = (p.x - rand) / 2.7, v = p.y / 1.55;
  if (t > 0.0 && p.x > rand - 0.05 && p.x < B - rand + 0.05 && p.y < hoch && p.y > 0.0) {
    float st = abs(u - floor(u + 0.5)) * 2.7, tr = abs(v - floor(v + 0.5)) * 1.55;
    if (st < 0.05) { gT = t; gM = 1.0; gN = vec3(0.0, 0.0, -1.0); gS = s; return; }
    if (tr < 0.065 && v > 0.5) { gT = t; gM = 2.0; gN = vec3(0.0, 0.0, -1.0); gS = s; return; }
  }
  // Ladung: Kisten auf Paletten, drei je Fach; die Zelle am Eintritt und die nächsten zwei in Blickrichtung
  float zx = floor((p.x - rand) / 0.9), vy = floor(p.y / 1.55), sx = sign(d.x);
  for (int i = 0; i < 3; i++) {
    float c = zx + float(i) * sx; if (c < 0.0 || c >= n * 3.0) continue;
    for (int j = 0; j < 2; j++) {
      float e = vy + float(j) * sign(d.y); if (e < 0.0 || (e + 1.0) * 1.55 > H) continue; float r = fzH2(vec2(c + s * 91.0, e * 7.0 + floor(z0 * 3.0))); if (r < 0.22) continue;
      float y = e * 1.55 + (e > 0.0 ? 0.065 : 0.0), x = rand + c * 0.9 + 0.08, hk = 0.55 + 0.75 * fract(r * 17.0);
      gwQuader(o, inv, vec3(x, y, z0 + 0.06), vec3(x + 0.74, y + 0.13, z0 + 0.98), 3.0, r);
      if (fract(r * 5.3) < 0.2) { gwFass(o, d, vec2(x + 0.37, z0 + 0.45), 0.29, y + 0.13, y + 1.0, 6.0, fract(r * 31.0)); }
      else gwQuader(o, inv, vec3(x + 0.02, y + 0.13, z0 + 0.08 + 0.06 * fract(r * 43.0)), vec3(x + 0.72, y + 0.13 + hk, z0 + 0.95), 4.0, r);
    }
  }
  for (int j = 0; j < 2; j++) { float e = vy + float(j) * sign(d.y) + (d.y < 0.0 ? 0.0 : 1.0); if (e >= 1.0 && e * 1.55 < hoch) gwQuader(o, inv, vec3(rand, e * 1.55 - 0.03, z0), vec3(B - rand, e * 1.55 + 0.03, z0 + 1.05), 2.5, s); }
}
// Loses am Boden zwischen z0 und z0 + 1,3 m: leer, Palette mit Kartons, Fässer, Gitterbox; Raster 1,7 m
void gwBoden(vec3 o, vec3 d, vec3 inv, float z0, float B, float s, float leer) {
  float t = max((z0 - o.z) * inv.z, 0.0), c0 = floor((o.x + d.x * t) / 1.7), sx = sign(d.x);
  for (int i = 0; i < 4; i++) {
    float c = c0 + float(i) * sx; if (c < 0.0 || (c + 1.0) * 1.7 > B) continue; float r = fzH2(vec2(c * 3.0 + s * 57.0, z0)); if (r < leer) continue; r = (r - leer) / (1.0 - leer);
    float x = c * 1.7 + 0.2 + 0.2 * fract(r * 9.0), z = z0 + 0.25 * fract(r * 23.0);
    if (r < 0.42) { gwQuader(o, inv, vec3(x, 0.0, z), vec3(x + 1.2, 0.14, z + 0.8), 3.0, r); gwQuader(o, inv, vec3(x + 0.04, 0.14, z + 0.03), vec3(x + 0.62, 0.5 + 0.5 * fract(r * 37.0), z + 0.77), 4.0, r); gwQuader(o, inv, vec3(x + 0.64, 0.14, z + 0.05), vec3(x + 1.16, 0.42 + 0.35 * fract(r * 51.0), z + 0.75), 4.0, fract(r * 3.0)); }
    else if (r < 0.8) { for (int k = 0; k < 3; k++) { float q = fzH(r * 71.0 + float(k)); if (k == 2 && q < 0.4) continue; gwFass(o, d, vec2(x + 0.3 + 0.62 * (k == 1 ? 1.0 : 0.0) + (k == 2 ? 0.3 : 0.0), z + 0.3 + (k == 2 ? 0.55 : 0.0)), 0.29, 0.0, 0.88, 6.0, q); } }
    else { gwQuader(o, inv, vec3(x, 0.12, z), vec3(x + 1.2, 0.95, z + 0.8), 5.0, r); gwQuader(o, inv, vec3(x + 0.05, 0.0, z + 0.05), vec3(x + 1.15, 0.12, z + 0.75), 1.0, r); }
  }
}
// alle Gegenstände eines Raums gegen den Strahl o + t·d
void gwDinge(vec3 o, vec3 d, vec3 inv, float art, float s, float B, float H, float D, float f1, float f2, float f3, float fern) {
  bool buero = art < 1.5, lager = art > 1.5 && art < 2.5, kfz = art > 2.5 && art < 3.5;
  if (buero) {
    // Schreibtische entlang der Fenster (Raster 2,3 m), Bildschirm, Stuhl, Schränke an der Rückwand
    float zt = 0.75 + 0.5 * f1, c0 = floor((o.x + d.x * max((zt - 0.4) * inv.z, 0.0)) / 2.3), sx = sign(d.x);
    for (int i = 0; i < 3; i++) { float c = c0 + float(i) * sx; if (c < 0.0 || (c + 1.0) * 2.3 > B + 0.5) continue; float r = fzH2(vec2(c, s * 40.0)), x = c * 2.3 + 0.35; if (r < 0.12) continue;
      gwQuader(o, inv, vec3(x, 0.70, zt), vec3(x + 1.6, 0.74, zt + 0.8), 10.0, s); gwQuader(o, inv, vec3(x + 0.02, 0.0, zt + 0.1), vec3(x + 0.42, 0.70, zt + 0.75), 11.0, s); gwQuader(o, inv, vec3(x + 1.54, 0.0, zt + 0.05), vec3(x + 1.58, 0.70, zt + 0.75), 1.5, s);
      gwQuader(o, inv, vec3(x + 0.62, 0.86, zt + 0.18), vec3(x + 1.16, 1.19, zt + 0.22), 12.0, r); gwQuader(o, inv, vec3(x + 0.86, 0.74, zt + 0.18), vec3(x + 0.92, 0.9, zt + 0.21), 12.5, r);
      if (r > 0.4) gwQuader(o, inv, vec3(x + 0.1, 0.74, zt + 0.35), vec3(x + 0.38, 0.76 + 0.16 * fract(r * 9.0), zt + 0.6), 13.0, r);
      float xs = x + 0.55 + 0.5 * fract(r * 5.0); gwQuader(o, inv, vec3(xs, 0.44, zt + 0.95), vec3(xs + 0.48, 0.52, zt + 1.4), 12.6, r); gwQuader(o, inv, vec3(xs + 0.03, 0.55, zt + 1.36), vec3(xs + 0.45, 1.05, zt + 1.43), 12.6, r); gwQuader(o, inv, vec3(xs + 0.2, 0.05, zt + 1.14), vec3(xs + 0.27, 0.44, zt + 1.21), 12.5, r); }
    float xk = floor((o.x + d.x * (D - 0.45) * inv.z) / 1.0);
    for (int i = 0; i < 3; i++) { float c = xk + float(i) * sx - (i == 2 ? 3.0 * sx : 0.0), r = fzH2(vec2(c, s * 73.0)); if (c < 0.0 || (c + 1.0) > B || r < 0.35 || abs(c + 0.5 - B * (0.25 + 0.5 * f2)) < 1.05) continue; gwQuader(o, inv, vec3(c + 0.01, 0.0, D - 0.45), vec3(c + 0.99, r < 0.7 ? 1.95 : 1.15, D), 11.0, floor(r * 2.8) * 0.3 + s * 0.1); }
  } else if (lager) {
    if (D > 4.0) gwRegal(o, d, inv, D - 1.2, B, H, s, fern); if (D > 8.5) gwRegal(o, d, inv, D - 5.0, B, H, f1, fern);
    gwBoden(o, d, inv, 0.75, B, s, 0.45); if (D > 5.5) gwBoden(o, d, inv, 2.6, B, f2, 0.6);
  } else {
    float zh = D - 0.75;
    if (kfz) {
      float n = max(1.0, floor((B - 0.6) / 5.4)), br = (B - 0.6) / n, za = 1.5 + 0.5 * f1, c0 = floor((o.x + d.x * (za - o.z) * inv.z - 0.3) / br), sx = sign(d.x);
      for (int i = 0; i < 3; i++) { float c = c0 + (i == 2 ? -1.0 : float(i)) * sx; if (c < 0.0 || c >= n) continue; float r = fzH2(vec2(c, s * 29.0)), x = 0.3 + c * br + 0.5 * (br - 4.3); if (r < 0.15) continue; bool hub = r > 0.5 && H > 3.9; float y = hub ? 1.45 : 0.0;
        gwAuto(o, d, vec3(x, y, za), fract(r * 13.7));
        if (hub) for (int q = 0; q < 2; q++) { float z = q == 0 ? za - 0.42 : za + 1.92; gwQuader(o, inv, vec3(x + 1.95, 0.0, z), vec3(x + 2.25, 3.1, z + 0.22), 9.0, s); gwQuader(o, inv, vec3(x + 0.9, 1.32, z + (q == 0 ? 0.2 : -0.6)), vec3(x + 3.3, 1.45, z + (q == 0 ? 0.8 : 0.02)), 9.0, s); } }
    } else {
      // Maschinen im Raster 3,4 m: Sockel, Aufbau, Bedienfeld
      float zm = 1.4 + 0.7 * f1, c0 = floor((o.x + d.x * (zm - o.z) * inv.z) / 3.4), sx = sign(d.x);
      for (int i = 0; i < 3; i++) { float c = c0 + (i == 2 ? -1.0 : float(i)) * sx; if (c < 0.0 || (c + 1.0) * 3.4 > B + 0.6) continue; float r = fzH2(vec2(c, s * 83.0)), x = c * 3.4 + 0.5, m = fract(r * 7.0); if (r < 0.18) continue;
        if (m < 0.4) { gwQuader(o, inv, vec3(x, 0.0, zm), vec3(x + 2.1, 0.78, zm + 0.75), 14.0, r); gwQuader(o, inv, vec3(x, 0.78, zm + 0.1), vec3(x + 0.6, 1.3, zm + 0.7), 14.0, r); gwQuader(o, inv, vec3(x + 1.5, 0.78, zm + 0.2), vec3(x + 1.85, 1.15, zm + 0.6), 14.0, r); gwQuader(o, inv, vec3(x + 0.6, 0.97, zm + 0.36), vec3(x + 1.5, 1.05, zm + 0.44), 1.5, r); }   // Drehbank
        else if (m < 0.7) { gwQuader(o, inv, vec3(x + 0.3, 0.0, zm), vec3(x + 1.3, 0.9, zm + 0.9), 14.0, r); gwQuader(o, inv, vec3(x + 0.6, 0.9, zm + 0.55), vec3(x + 1.0, 2.05, zm + 0.9), 14.0, r); gwQuader(o, inv, vec3(x + 0.55, 1.6, zm + 0.1), vec3(x + 1.05, 2.1, zm + 0.6), 14.0, r); gwFass(o, d, vec2(x + 0.8, zm + 0.3), 0.06, 1.2, 1.6, 1.5, r); gwQuader(o, inv, vec3(x + 0.1, 0.9, zm + 0.1), vec3(x + 1.5, 0.98, zm + 0.5), 1.5, r); }   // Säulenbohrmaschine, Fräse
        else { gwQuader(o, inv, vec3(x, 0.0, zm), vec3(x + 2.2, 1.95, zm + 1.1), 14.0, r); gwQuader(o, inv, vec3(x + 1.75, 1.05, zm - 0.12), vec3(x + 2.15, 1.6, zm), 12.0, r); gwQuader(o, inv, vec3(x + 0.35, 0.9, zm - 0.02), vec3(x + 1.5, 1.65, zm), 12.2, r); } }   // geschlossene Maschine mit Sichtscheibe
      if (D > 7.0) gwBoden(o, d, inv, 4.0, B, f3, 0.4);
    }
    if (H > 4.1) {   // Hallenkran: gelber Träger längs der Halle, Laufkatze mit Haken
    float yk = H - 0.95, zk = D * 0.42, xk = B * (0.3 + 0.4 * f2); gwQuader(o, inv, vec3(0.0, yk, zk), vec3(B, yk + 0.34, zk + 0.22), 17.0, s); gwQuader(o, inv, vec3(xk - 0.35, yk - 0.22, zk - 0.2), vec3(xk + 0.35, yk + 0.1, zk + 0.42), 14.0, 0.6);
    gwFass(o, d, vec2(xk, zk + 0.11), 0.018, yk - 1.1, yk - 0.2, 1.5, s); gwQuader(o, inv, vec3(xk - 0.09, yk - 1.3, zk + 0.03), vec3(xk + 0.09, yk - 1.08, zk + 0.19), 17.0, s);
  }
  // Rückwand: Werkbank mit Schubladen, Werkzeugwagen, Fässer, Reifen
    float c0 = floor((o.x + d.x * (zh - o.z) * inv.z) / 2.4), sx = sign(d.x);
    for (int i = 0; i < 3; i++) { float c = c0 + (i == 2 ? -1.0 : float(i)) * sx; if (c < 0.0 || (c + 1.0) * 2.4 > B) continue; float r = fzH2(vec2(c * 1.7 + 3.0, s * 47.0)), x = c * 2.4 + 0.1;
      if (r < 0.55) { gwQuader(o, inv, vec3(x, 0.84, zh), vec3(x + 2.1, 0.91, D), 10.0, r); gwQuader(o, inv, vec3(x + 0.05, 0.0, zh + 0.06), vec3(x + 0.7, 0.84, D), 15.0, r); gwQuader(o, inv, vec3(x + 1.98, 0.0, zh + 0.06), vec3(x + 2.05, 0.84, D), 1.5, r); if (r > 0.2) gwQuader(o, inv, vec3(x + 1.0, 0.91, zh + 0.2), vec3(x + 1.0 + 0.5 * fract(r * 9.0) + 0.15, 1.1 + 0.15 * fract(r * 19.0), D - 0.15), 13.0, r); }
      else if (r < 0.75) { gwQuader(o, inv, vec3(x + 0.3, 0.12, zh + 0.1), vec3(x + 1.0, 1.0, D - 0.1), 15.0, 0.9); gwFass(o, d, vec2(x + 1.6, D - 0.4), 0.29, 0.0, 0.88, 6.0, fract(r * 21.0)); }
      else if (kfz) { gwFass(o, d, vec2(x + 0.45, D - 0.4), 0.32, 0.0, 0.22 * (2.0 + floor(3.0 * fract(r * 11.0))), 16.0, r); gwFass(o, d, vec2(x + 1.2, D - 0.4), 0.32, 0.0, 0.22 * (2.0 + floor(3.0 * fract(r * 17.0))), 16.0, r); }
      else gwFass(o, d, vec2(x + 0.5, D - 0.4), 0.29, 0.0, 0.88, 6.0, fract(r * 33.0)); }
  }
}
// ra: Raum (linke Wand ab Fenstermitte, Breite, Tiefe, Art + Saat), ry: Boden unter der Scheibe, Raumhöhe. Ausgabe wie fzZimmer
void gwRaum(vec2 uv, vec3 rd, vec2 gr, vec4 ra, vec2 ry, float fern, bool voll, out vec3 alb, out float sTag, out float sLampe) {
  float art = floor(ra.w + 1e-4), s = fract(ra.w), B = ra.y, H = ry.y, D = ra.z, f1 = fzH(s * 3.7), f2 = fzH(s * 8.9), f3 = fzH(s * 15.1);
  vec3 o = vec3((uv.x - 0.5) * gr.x - ra.x, uv.y * gr.y - ry.x, 0.0), d = normalize(vec3(rd.x, rd.y, -rd.z)); d.z = max(d.z, 0.02); if (abs(d.x) < 1e-4) d.x = 1e-4; if (abs(d.y) < 1e-4) d.y = 1e-4;
  vec3 inv = 1.0 / d; float tx = ((d.x > 0.0 ? B : 0.0) - o.x) * inv.x, ty = ((d.y > 0.0 ? H : 0.0) - o.y) * inv.y, tz = (D - o.z) * inv.z;
  gT = min(tz, min(tx, ty)); gM = 0.0; gS = s; gN = gT == tz ? vec3(0.0, 0.0, -1.0) : gT == tx ? vec3(-sign(d.x), 0.0, 0.0) : vec3(0.0, -sign(d.y), 0.0);
  bool buero = art < 1.5, lager = art > 1.5 && art < 2.5, nah = voll && fern < 0.98;
  if (nah) gwDinge(o, d, inv, art, s, B, H, D, f1, f2, f3, fern);
  vec3 p = o + d * gT; gP = p; vec3 q = p - gA, g = gB - gA; float scharf = 1.0 - fern, hell2 = 0.0;
  if (gM < 0.5) {
    // Raumkasten
    float kante = gN.z != 0.0 ? min(min(p.x, B - p.x), min(p.y, H - p.y)) : gN.x != 0.0 ? min(min(p.z, D - p.z), min(p.y, H - p.y)) : min(min(p.x, B - p.x), min(p.z, D - p.z)), ecke = 0.6 + 0.4 * smoothstep(0.0, 0.6, kante);
    if (gN.y > 0.5) {
      if (buero) alb = mix(GWF(0.36, 0.38, 0.41), GWF(0.44, 0.40, 0.34), step(0.5, f2)) * (0.88 + 0.12 * fzV(p.xz * 22.0)) * (1.0 - 0.18 * scharf * max(fzLinie(p.x / 0.5, 0.01, fern), fzLinie(p.z / 0.5, 0.01, fern)));
      else { alb = GWF(0.50, 0.50, 0.48) * (0.72 + 0.4 * fzV(p.xz * 0.9 + s * 30.0)) * (0.92 + 0.08 * fzV(p.xz * 9.0)); alb *= 1.0 - 0.22 * smoothstep(0.6, 0.9, fzV(p.xz * 2.6 + s * 70.0) * 0.7 + 0.3 * fzV(p.xz * 11.0));   // Beton mit Ölflecken
        alb *= 1.0 - 0.35 * max(fzLinie(p.x / 5.0, 0.002, fern), fzLinie(p.z / 5.0, 0.002, fern)); if (lager && abs(p.z - (D > 8.5 ? D - 5.4 : D - 1.6)) < 0.05) alb = GWF(0.80, 0.64, 0.12) * (0.6 + 0.4 * fzV(p.xz * 7.0)); }
    } else if (gN.y < -0.5) {
      if (buero) { alb = GWF(0.80, 0.80, 0.77) * (1.0 - 0.35 * max(fzLinie(p.x / 0.625, 0.02, fern), fzLinie(p.z / 0.625, 0.02, fern))); }
      else { alb = GWF(0.46, 0.47, 0.48) * (0.82 + 0.18 * sin(p.x * 25.0) * scharf); float tr = abs(fract(p.x / 4.0) - 0.5) * 4.0; if (tr < 0.14) alb = GWF(0.34, 0.20, 0.15); else if (tr < 0.3) alb *= 0.6; }   // Trapezblech, Träger alle 4 m
    } else {
      float u = gN.z != 0.0 ? p.x : p.z;
      if (buero) { alb = mix(GWF(0.80, 0.79, 0.75), GWF(0.70, 0.74, 0.76), f3) * (0.94 + 0.06 * fzV(vec2(u, p.y) * 4.0)) * (p.y < 0.09 ? 0.4 : 1.0);
        float xt = B * (0.25 + 0.5 * f2); if (gN.z != 0.0 && abs(p.x - xt) < 0.52 && p.y < 2.08) alb = abs(p.x - xt) > 0.45 || p.y > 2.02 ? GWF(0.42, 0.43, 0.44) : GWF(0.56, 0.46, 0.34) * (0.9 + 0.1 * fzV(vec2(p.x * 30.0, p.y * 2.0))) * (length(vec2(p.x - xt - 0.36, p.y - 1.02)) < 0.05 ? 0.3 : 1.0);
        else if (gN.z != 0.0 && voll) { float w = floor(p.x / 1.9), r = fzH2(vec2(w, s * 19.0)); vec2 m = vec2(fract(p.x / 1.9) * 1.9 - 0.95, p.y - 1.75); if (r > 0.4 && abs(p.x - xt) > 1.3 && abs(m.x) < 0.5 && abs(m.y) < 0.34) alb = abs(m.x) > 0.47 || abs(m.y) > 0.31 ? GWF(0.3, 0.3, 0.3) : r > 0.75 ? GWF(0.86, 0.87, 0.87) * (1.0 - 0.4 * step(0.6, fzV(m * vec2(9.0, 26.0) + r * 9.0)) * step(abs(m.x), 0.38)) : mix(GWF(0.45, 0.55, 0.62), GWF(0.60, 0.52, 0.36), fzV(m * 5.0 + r * 20.0)); } }
      else if (lager) { alb = GWF(0.60, 0.60, 0.57) * (0.86 + 0.14 * fzV(vec2(u, p.y) * 2.0)) * (1.0 - 0.28 * max(fzLinie(p.y / 0.25, 0.03, fern), fzLinie(u / 0.5 + 0.5 * mod(floor(p.y / 0.25), 2.0), 0.015, fern))); }   // Betonsteine
      else { vec3 oel = f3 < 0.4 ? GWF(0.28, 0.38, 0.34) : f3 < 0.7 ? GWF(0.32, 0.37, 0.46) : GWF(0.45, 0.42, 0.34); alb = (p.y < 1.35 ? oel : GWF(0.70, 0.69, 0.64)) * (0.90 + 0.07 * fzV(vec2(u, p.y) * 2.4 + s * 9.0) + 0.03 * fzV(vec2(u, p.y) * 9.0)); alb *= 1.0 - 0.3 * smoothstep(0.5, 0.0, p.y);
        if (H > 4.1 && gN.z != 0.0 && p.y > 2.55 && p.y < min(3.75, H - 0.6)) { vec2 m = vec2(fract(p.x / 2.6) * 2.6 - 1.3, p.y - 2.55); float spr = min(abs(abs(m.x) - 0.36), 1.06 - abs(m.x)); if (abs(m.x) < 1.06 && fzH2(vec2(floor(p.x / 2.6), s * 33.0)) > 0.12) { alb = m.y < 0.05 || p.y > min(3.75, H - 0.6) - 0.05 || spr < 0.03 ? GWF(0.25, 0.26, 0.27) : vec3(0.75, 0.82, 0.9) * (1.5 + 0.4 * fzV(m * 2.0 + s * 9.0)); hell2 = spr < 0.03 || m.y < 0.05 ? 0.0 : 1.0; } }   // Fenster der Gegenseite
        if (gN.z != 0.0 && voll) { float w = floor(p.x / 2.4), r = fzH2(vec2(w * 1.7 + 3.0, s * 47.0)); vec2 m = vec2(fract(p.x / 2.4) * 2.4 - 1.15, p.y - 1.75);   // Lochwand mit Werkzeug über der Werkbank
          if (r < 0.55 && abs(m.x) < 0.95 && abs(m.y) < 0.42) { alb = GWF(0.40, 0.44, 0.47); vec2 z = vec2(m.x / 0.16, m.y / 0.4 + 0.02); vec2 i = floor(z), f = fract(z) - 0.5; float h = fzH2(i + r * 60.0); float stiel = step(abs(f.x), 0.10) * step(abs(f.y), 0.34 * (0.6 + 0.4 * h)), kopf = step(abs(f.x), 0.16 + 0.2 * fract(h * 7.0)) * step(abs(f.y - 0.26 * (0.6 + 0.4 * h)), 0.07); if (h > 0.2) alb = mix(alb, fract(h * 13.0) < 0.5 ? GWF(0.15, 0.15, 0.16) : fract(h * 13.0) < 0.75 ? GWF(0.62, 0.16, 0.10) : GWF(0.62, 0.62, 0.62), max(stiel, kopf) * (1.0 - fern)); } } }
      if (!nah && !buero && gN.z != 0.0 && p.y < H - 0.7) {   // fern und Tablet: Regal bzw. Gerät als Bild auf der Rückwand
        vec2 z = vec2(p.x / 0.9, p.y / 1.55), i = floor(z), f = fract(z); float r = fzH2(i + s * 91.0);
        if (lager) { alb *= 0.45; if (r > 0.22 && f.x > 0.08 && f.x < 0.92 && f.y < 0.35 + 0.5 * fract(r * 17.0)) alb = GWF(0.60, 0.45, 0.28) * (0.75 + 0.4 * fract(r * 5.0)); if (f.y > 0.94) alb = GWF(0.72, 0.34, 0.10); if (fract(p.x / 2.7) < 0.035) alb = GWF(0.16, 0.26, 0.45); }
        else if (p.y < 0.9 && r > 0.3) alb = GWF(0.25, 0.28, 0.30) * (0.8 + 0.4 * r);
      }
    }
    alb *= ecke;
    if (nah && fern < 0.35 && gN.y > -0.5) {   // Schlagschatten: Licht kommt vom Fenster schräg herein
      vec3 n = gN, l = normalize(vec3(0.12, 0.85, -0.62)), so = p + n * 0.01; if (n.z < -0.5) l = normalize(vec3(0.1, 0.25, -1.0)); gT = 1.6; gwDinge(so, l, 1.0 / l, art, s, B, H, D, f1, f2, f3, fern);
      if (gT < 1.59) alb *= mix(mix(0.38, 1.0, smoothstep(0.15, 1.6, gT)), 1.0, fern / 0.35); gN = n; gM = 0.0; }
  } else {
    float nq = fzV(p.xy * 6.0 + p.zz * 5.0 + gS * 40.0), kx = min(q.x, g.x - q.x), ky = min(q.y, g.y - q.y), kz = min(q.z, g.z - q.z);
    vec2 c = gN.z != 0.0 ? q.xy : gN.x != 0.0 ? q.zy : q.xz;
    if (gM < 1.2) alb = GWF(0.14, 0.24, 0.42) * (0.8 + 0.3 * nq);                          // Regalständer blau
    else if (gM < 1.8) alb = GWF(0.48, 0.49, 0.50);                                         // blanker Stahl
    else if (gM < 2.2) alb = GWF(0.74, 0.34, 0.08) * (0.8 + 0.3 * nq);                      // Träger orange
    else if (gM < 2.8) alb = GWF(0.40, 0.36, 0.30) * 0.7;
    else if (gM < 3.5) alb = GWF(0.56, 0.44, 0.30) * (0.7 + 0.4 * nq) * (gN.y < 0.5 && q.y > 0.03 && q.y < 0.10 && fract(c.x / 0.4 + 0.12) > 0.25 ? 0.18 : 1.0);   // Palette
    else if (gM < 4.5) {                                                                    // Kartons: Stöße, Klebeband, manche in Folie
      float w = fract(gS * 7.7); alb = (w < 0.7 ? GWF(0.64, 0.49, 0.32) : w < 0.85 ? GWF(0.74, 0.74, 0.72) : GWF(0.30, 0.38, 0.46)) * (0.84 + 0.2 * nq); vec2 k = vec2(0.24 + 0.14 * fract(gS * 3.0), 0.22 + 0.12 * fract(gS * 11.0)), e = c / k;
      if (gN.y < 0.5) { alb *= 1.0 - 0.5 * max(fzLinie(e.x, 0.025, fern), fzLinie(e.y, 0.025, fern)); alb *= 0.88 + 0.2 * fzH2(floor(e) + gS * 13.0); if (w < 0.7 && abs(fract(e.y) - 0.5) < 0.06) alb *= 1.15; vec2 l = fract(e) - vec2(0.7, 0.3); if (w < 0.7 && abs(l.x) < 0.14 && abs(l.y) < 0.12 && fzH2(floor(e) * 3.0 + gS) > 0.5) alb = GWF(0.80, 0.80, 0.78); }
      else alb *= 1.0 - 0.3 * fzLinie(e.x, 0.03, fern); }
    else if (gM < 5.5) { vec2 k = fract(c / 0.07); alb = GWF(0.22, 0.24, 0.26) * (0.6 + 1.2 * scharf * step(0.8, max(k.x, k.y))); if (min(min(kx, kz), ky) > -1.0 && (ky < 0.05 || min(c.x, (gN.z != 0.0 ? g.x : g.z) - c.x) < 0.05)) alb = GWF(0.46, 0.47, 0.48); }   // Gitterbox
    else if (gM < 6.2) {                                                                    // Fass: zwei Sicken, Rost, manchmal Warnzeichen
      float h = (p.y - gA.y) / (gB.y - gA.y), w = gS; alb = w < 0.35 ? GWF(0.12, 0.26, 0.46) : w < 0.55 ? GWF(0.50, 0.12, 0.09) : w < 0.7 ? GWF(0.18, 0.36, 0.24) : w < 0.85 ? GWF(0.66, 0.50, 0.10) : GWF(0.22, 0.22, 0.22);
      alb *= 0.85 + 0.25 * nq; alb = mix(alb, GWF(0.36, 0.20, 0.12), smoothstep(0.55, 0.8, fzV(vec2(atan(gN.x, gN.z) * 4.0, p.y * 7.0) + w * 50.0)) * 0.8); float si = min(abs(h - 0.34), abs(h - 0.67)); alb *= si < 0.018 ? 1.5 : si < 0.035 ? 0.55 : 1.0; alb *= h > 0.97 || h < 0.03 ? 1.4 : 1.0;
      vec2 l = vec2(atan(gN.x, -gN.z) * 0.29, h - 0.5); if (w > 0.6 && abs(l.x) + abs(l.y * 0.88) < 0.11) alb = abs(l.x) + abs(l.y * 0.88) > 0.09 ? vec3(0.02) : GWF(0.85, 0.62, 0.10); }
    else if (gM < 6.8) { float r = length(p.xz - gA.xz) / gB.x; alb = GWF(0.30, 0.31, 0.32) * (r > 0.9 ? 1.6 : 0.9 + 0.2 * nq); if (length(p.xz - gA.xz - vec2(0.17, 0.05)) < 0.035) alb = vec3(0.03); }
    else if (gM < 8.5) {                                                                    // Auto: Scheiben, Räder, Türfugen, Leuchten
      float x = gB.x > 0.0 ? q.x : 4.3 - q.x, w = fract(gS * 5.1), dh = gwAutoHoch(x, gB.y); vec3 lack = w < 0.2 ? GWF(0.62, 0.64, 0.66) : w < 0.4 ? GWF(0.10, 0.16, 0.30) : w < 0.55 ? GWF(0.46, 0.08, 0.07) : w < 0.75 ? GWF(0.10, 0.10, 0.11) : w < 0.9 ? GWF(0.74, 0.74, 0.72) : GWF(0.20, 0.30, 0.22); alb = lack * (0.9 + 0.1 * nq);
      if (gM < 7.5) {
        float r = min(length(vec2(x - 0.82, q.y - 0.32)), length(vec2(x - 3.42, q.y - 0.32))); bool glas = q.y > 0.90 && q.y < dh - 0.07 && x > 1.2 && x < mix(3.75, 4.1, gB.y);
        if (glas) { alb = GWF(0.10, 0.12, 0.14); if (abs(x - 2.35) < 0.04 || abs(x - 3.15) < 0.03) alb = lack * 0.5; }
        else { if (abs(x - 1.32) < 0.008 || abs(x - 2.35) < 0.008 || abs(x - 3.2) < 0.008) alb *= 0.35; if (q.y < 0.36) alb *= 0.5; if (abs(q.y - 0.80) < 0.014 && (abs(x - 2.15) < 0.09 || abs(x - 3.0) < 0.09)) alb = vec3(0.02); if (x < 0.22 && q.y > 0.55 && q.y < 0.68) alb = GWF(0.75, 0.75, 0.72); if (x > 4.1 && q.y > 0.62 && q.y < 0.82) alb = GWF(0.50, 0.05, 0.04); }
        if (r < 0.38) alb = vec3(0.008); if (r < 0.32) alb = r > 0.21 ? GWF(0.10, 0.10, 0.10) : r > 0.19 ? GWF(0.30, 0.30, 0.30) : GWF(0.55, 0.56, 0.58) * (0.45 + 0.55 * step(0.0, sin(atan(q.y - 0.32, (x < 2.0 ? x - 0.82 : x - 3.42)) * 5.0)));
      } else if (x > 1.12 && x < 1.72 || x > mix(3.25, 4.12, gB.y) && x < mix(3.9, 4.26, gB.y)) alb = GWF(0.12, 0.14, 0.17); }
    else if (gM < 9.5) alb = (fract((p.y + q.x) / 0.3) < 0.5 && p.y < 0.35 ? GWF(0.05, 0.05, 0.05) : GWF(0.72, 0.52, 0.08)) * (0.8 + 0.2 * nq);   // Hebebühne
    else if (gM < 10.5) alb = GWF(0.60, 0.46, 0.31) * (0.8 + 0.25 * fzV(vec2(q.x * 3.0, q.z * 30.0)));
    else if (gM < 11.5) { alb = mix(GWF(0.66, 0.67, 0.66), GWF(0.50, 0.40, 0.28), step(0.45, gS)); float n = max(1.0, floor(g.y / 0.38)); if (gN.z != 0.0) { alb *= 1.0 - 0.55 * (g.y < 0.8 || gS > 0.5 ? fzLinie(q.y / g.y * n, 0.02, fern) : fzLinie(q.x / g.x * 2.0 + 0.5, 0.012, fern)); if (abs(q.x - g.x * 0.5 + (g.y > 0.8 && gS < 0.5 ? 0.06 : 0.0)) < (g.y > 0.8 && gS < 0.5 ? 0.012 : 0.07) && abs(fract(q.y / g.y * n) - 0.6) < 0.06) alb *= 0.35; } }   // Schränke
    else if (gM < 12.1) alb = gN.z < -0.5 ? GWF(0.10, 0.10, 0.11) : vec3(0.012);          // Bildschirm von hinten
    else if (gM < 12.3) alb = mix(GWF(0.10, 0.13, 0.14), GWF(0.30, 0.36, 0.38), step(0.5, fract((q.x + q.y) * 1.3)) * 0.15);
    else if (gM < 12.7) alb = GWF(0.13, 0.14, 0.16) * (0.8 + 0.3 * nq);
    else if (gM < 13.5) alb = (fract(gS * 5.0) < 0.5 ? GWF(0.78, 0.77, 0.73) : GWF(0.30, 0.36, 0.42)) * (gN.y > 0.5 ? 1.0 : 0.75 + 0.25 * step(0.4, fract(q.y / 0.025)));   // Papier, Kleinzeug
    else if (gM < 14.5) { alb = (fract(gS * 11.0) < 0.5 ? GWF(0.30, 0.42, 0.36) : fract(gS * 11.0) < 0.8 ? GWF(0.42, 0.46, 0.50) : GWF(0.52, 0.48, 0.38)) * (0.78 + 0.3 * nq); if (min(kx, ky) < 0.02 && gN.z != 0.0) alb *= 0.7; if (gN.z != 0.0 && g.x > 1.9) alb *= 1.0 - 0.4 * fzLinie(q.x / 0.7, 0.01, fern); }   // Maschinen
    else if (gM < 15.5) { alb = (gS > 0.5 ? GWF(0.58, 0.10, 0.07) : GWF(0.28, 0.32, 0.36)) * (0.85 + 0.2 * nq); if (gN.z != 0.0) { alb *= 1.0 - 0.6 * fzLinie(q.y / g.y * 5.0, 0.04, fern); if (abs(q.x - g.x * 0.5) < g.x * 0.3 && abs(fract(q.y / g.y * 5.0) - 0.75) < 0.07) alb = GWF(0.5, 0.5, 0.5); } }   // Schubladen
    else if (gM > 16.5) alb = GWF(0.76, 0.55, 0.09) * (0.85 + 0.2 * nq) * (gN.z != 0.0 && g.y > 0.3 && g.y < 0.36 && (q.y < 0.05 || q.y > 0.29) ? 1.25 : 0.9);   // Kran
    else alb = GWF(0.09, 0.09, 0.09) * (gN.y > 0.5 ? (length(p.xz - gA.xz) < 0.19 ? 0.15 : 1.2) : 0.5 + 0.9 * smoothstep(0.02, 0.06, abs(fract(p.y / 0.22) - 0.0)) * smoothstep(0.02, 0.06, 1.0 - fract(p.y / 0.22)));   // Reifen
    if (gN.y > 0.5) alb *= 1.12; alb *= 0.75 + 0.25 * smoothstep(0.0, 0.25, p.y);   // Bodenschatten
  }
  // Licht: Tageslicht fällt durch die ganze Fensterreihe (reicht in Hallen weiter), Leuchtstoffröhren alle 4 m
  float w = gN.z < -0.5 ? 1.0 : gN.y > 0.5 ? 0.95 : gN.y < -0.5 ? 0.5 : 0.68;
  sTag = w * mix(1.75, 0.7, smoothstep(0.0, 1.0, p.z / max(D, buero ? 5.0 : 9.0))) * (0.8 + 0.35 * f1);
  vec3 L = vec3((floor(p.x / 4.0) + 0.5) * 4.0, H - 0.2, clamp(p.z, D * 0.25, D * 0.75)); float dl = length(p - L);
  sLampe = w * (0.4 + 2.0 / (1.0 + 0.28 * dl * dl)); if (hell2 > 0.5) { sTag = 1.6; sLampe = 0.02; }
  if (gM < 0.5 && gN.y < -0.5 && abs(p.x - L.x) < (buero ? 0.6 : 0.75) && abs(fract(p.z / 2.6) - 0.5) * 2.6 < (buero ? 0.3 : 0.07)) { alb = vec3(buero ? 0.75 : 0.85); sLampe = 1.8; }
}
// Büros: Lamellen, halb gezogen; Hallen: nichts vor der Scheibe
vec4 gwVorhang(vec2 uv, vec4 ra, float s, float fern) {
  if (ra.w > 2.0 || fzH(s * 79.3) < 0.5) return vec4(0.0); float h = 0.45 + 0.45 * fzH(s * 109.7), lam = fract(uv.y * 34.0);
  return uv.y > h ? vec4(vec3(0.66, 0.67, 0.66) * mix(0.8, 0.45 + 0.55 * smoothstep(0.0, 0.5, lam), 1.0 - fern), 0.97) : uv.y > h - 0.025 ? vec4(0.3, 0.3, 0.3, 0.97) : vec4(0.0);
}`;
