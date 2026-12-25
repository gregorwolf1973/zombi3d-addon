// 16.12. Gezeichneter Boden der Grafikstufe „Ultra“ (Baustein von client/gezeichnetboden.mjs, sonst nie geladen): dieselben sechs Schichten mit Relief und Rauheit
// (welt/texturen/boden_ultra_*, tools/boden_ultra_bauen.mjs), Fahrbahn neben Gehwegen sichtbar abgesenkt (Bordstein mit Stirnfläche, Fase, Fugen und eigenem Sonnenschatten),
// Fahrspuren, Schmutz an der Rinne, nasse Flächen spiegeln den Himmel. Das Gelände bleibt eben: Die Absenkung wird nur im Bild gerechnet (Sehstrahl bis zur tieferen
// Fahrbahn verfolgt) und läuft zur Straßenmitte hin aus – Autos und Füße stehen dort genau auf der Fahrbahn.
export const BORD = { hoehe: 0.085, auslauf: 1.5, weit: 45 };   // m: Höhe der Bordsteinkante, Breite bis zur vollen Höhe der Fahrbahn, Sichtweite der Absenkung

export const ULTRA_DEKL = `
uniform sampler2DArray bNormalen; varying float vBy;
vec3 bKipp = vec3(0.0); float bRau = 0.95, bWasser = 0.0;   // Neigung der Fläche (Welt x, z), Rauheit
struct Bo { vec3 c; vec3 n; };                // n = Neigung x, z und Rauheit
Bo uLies(float s, vec2 w, vec2 wx, vec2 wy, float k) {
  vec3 p = vec3(w * k, s), n = textureGrad(bNormalen, p, wx * k, wy * k).rgb;
  return Bo(textureGrad(bSchichten, p, wx * k, wy * k).rgb, vec3(n.r * 2.0 - 1.004, 1.004 - n.g * 2.0, n.b));   // Bild: oben = -z
}
Bo uMix(Bo a, Bo b, float t) { return Bo(mix(a.c, b.c, t), mix(a.n, b.n, t)); }
Bo uZwei(float s, vec2 w, vec2 wx, vec2 wy, float k, float t) {
  mat2 D = mat2(0.8, 0.6, -0.6, 0.8); Bo a, b;
  if (t < 1.0) a = uLies(s, w, wx, wy, k);
  if (t > 0.0) { b = uLies(s, D * w + 17.3, D * wx, D * wy, k * 0.61); b.n.xy = b.n.xy * D; }
  if (t <= 0.0) return a; if (t >= 1.0) return b; return uMix(a, b, t);
}
vec3 uWeg(vec2 w) { return (textureLod(bWege, (w - bOrtW.xy) * bOrtW.z, 0.0).rgb - 0.5) * /*REICH2*/; }
float uTief(vec3 d) { return ${BORD.hoehe.toFixed(3)} * (1.0 - smoothstep(-0.6, -0.35, d.y)) * (1.0 - smoothstep(0.05, ${BORD.auslauf.toFixed(2)}, - d.x)); }
`;

// 21.12. „Eigene Einstellung“ ohne Bodenrelief: keine Normalen-/Rauheitskarte (halb so viele Texturzugriffe), Farbe in halber Auflösung; Bordsteine, Spuren und Pfützen bleiben
export const ohneRelief = t => t.replace('uniform sampler2DArray bNormalen; ', '').replace(', n = textureGrad(bNormalen, p, wx * k, wy * k).rgb;', ';').replace('vec3(n.r * 2.0 - 1.004, 1.004 - n.g * 2.0, n.b)', 'vec3(0.0, 0.0, 0.88)');

export const ULTRA_FARBE = `
{
  vec2 w = vBw, wx = dFdx(w), wy = dFdy(w); vec3 strahl = vec3(vBw.x, vBy, vBw.y) - cameraPosition;
  vec3 d = (texture2D(bWege, (w - bOrtW.xy) * bOrtW.z).rgb - 0.5) * /*REICH2*/;
  /*RAND*/
  float px = max(length(wx), length(wy)) * 0.6 + 0.012, weite = length(strahl), stirn = 0.0, tief = 0.0; vec2 zurKante = vec2(0.0);
  // Fahrbahn abgesenkt: Sehstrahl weiter bis zur tieferen Fahrbahn; kommt er vorher unter den Gehweg, sieht man die Stirnfläche des Bordsteins
  if (weite < ${BORD.weit.toFixed(1)} && d.x < 0.06 && d.x > -2.6 && d.y < -0.3 && strahl.y < -0.05) {
    vec2 q = vec2(0.15, 0.0); zurKante = vec2(uWeg(w + q.xy).x - uWeg(w - q.xy).x, uWeg(w + q.yx).x - uWeg(w - q.yx).x); zurKante /= max(length(zurKante), 1e-4);
    if (d.x < 0.0) {
      float nahB = 1.0 - smoothstep(${(BORD.weit * 0.6).toFixed(1)}, ${BORD.weit.toFixed(1)}, weite); vec2 o = strahl.xz / - strahl.y;
      tief = uTief(d) * nahB; vec3 d1 = uWeg(w + o * tief); if (d1.x < 0.0) tief = uTief(d1) * nahB; d1 = uWeg(w + o * tief);
      if (d1.x > 0.0) { float f = d.x / (d.x - d1.x); stirn = 1.0; tief *= f; w += o * tief; d = vec3(0.0, d1.yz); } else { w += o * tief; d = d1; }
    }
  }
  vec4 rg = texture2D(bRauschen, w / 67.0), rm = texture2D(bRauschen, w / 14.0 + 0.31), rf = texture2D(bRauschen, w / 3.3 + 0.62);
  float kA = stirn > 0.5 ? 0.0 : 1.0 - smoothstep(-px, px, d.x), mischen = smoothstep(0.36, 0.64, rm.r), nah = 1.0 - smoothstep(0.05, 0.16, px);
  Bo B = Bo(vec3(0.0), vec3(0.0, 0.0, 0.0)); float kP = 1.0 - smoothstep(-px, px, d.y);
  if (kA < 0.999 && stirn < 0.5) {
    vec2 wackel = (rm.gb - 0.5) * 1.5 + (rf.rg - 0.5) * 0.8;
    vec3 f = texture2D(bFlaechen, (w + wackel - bOrtF.xy) * bOrtF.z).rgb;
    vec4 g = vec4(clamp(1.0 - f.r - f.g - f.b, 0.0, 1.0), f);
    g = max(g + (vec4(rf.b, rm.a, rf.a, rm.g) - 0.5) * 0.42 * smoothstep(vec4(0.0), vec4(0.35), g), 0.0);
    g = max(g - (max(max(g.x, g.y), max(g.z, g.w)) - 0.16), 0.0); g /= max(dot(g, vec4(1.0)), 0.001);
    if (kP < 0.996) {
      if (g.x > 0.004) { Bo b = uZwei(0.0, w, wx, wy, 0.42, mischen); B.c += g.x * z3dWinterGras(b.c * mix(vec3(1.0), vec3(1.28, 1.12, 0.84), smoothstep(0.5, 0.85, rg.g)) * (0.9 + 0.22 * rm.a), w);   B.n += g.x * vec3(b.n.xy * 0.7, 0.95); }   // 20.12. Winterton (client/winterfarbe.mjs, Deklaration über DEKL in gezeichnetboden.mjs)
      if (g.y > 0.004) { Bo b = uZwei(1.0, w, wx, wy, 0.31, mischen); B.c += g.y * b.c; B.n += g.y * vec3(b.n.xy, 0.92); }
      if (g.z > 0.004) { Bo b = uZwei(5.0, w, wx, wy, 0.95, mischen); B.c += g.z * b.c; B.n += g.z * vec3(b.n.xy, 0.9); }
      if (g.w > 0.004) { Bo b = uLies(4.0, w, wx, wy, 0.25); B.c += g.w * b.c * (0.86 + 0.28 * rm.b); B.n += g.w * b.n; }
      B.c *= 0.84 + 0.32 * mix(rg.r, rm.g, 0.35);
      float ds = d.z + (rf.r - 0.5) * 0.55, kS = 1.0 - smoothstep(-max(px, 0.14), max(px, 0.14), ds);
      if (kS > 0.004) { Bo b = uZwei(5.0, w, wx, wy, 1.05, mischen); b.c *= 0.9 + 0.2 * rm.g; b.n.z = 0.9; B = uMix(B, b, kS); }
      float bank = (1.0 - smoothstep(0.12, 0.62, d.x + (rf.g - 0.5) * 0.6)) * smoothstep(0.0, 0.3, d.y);
      if (bank > 0.004) { Bo b = uLies(5.0, w, wx, wy, 1.0); b.c *= 0.8; B = uMix(B, b, bank * 0.8); }
    }
    if (kP > 0.004) {
      Bo b = uLies(2.0, w, wx, wy, 0.58);
      { vec4 rv = texture2D(bRauschen, w / 140.0 + 0.47); float t7 = smoothstep(0.44, 0.56, rv.g), t8 = smoothstep(0.62, 0.72, rv.b);   // 20.12. Pflaster wechselt: Verbund, Platten, Kleinpflaster
        if (t7 > 0.004) { Bo b7 = uLies(7.0, w, wx, wy, 0.66); b = uMix(b, b7, t7); }
        if (t8 > 0.004) { Bo b8 = uLies(8.0, w, wx, wy, 1.0); b = uMix(b, b8, t8); } }
      b.c *= 0.84 + 0.32 * mix(rm.b, rg.a, 0.4);
      b.c *= mix(vec3(1.0), vec3(0.74, 0.75, 0.66), smoothstep(0.52, 0.8, rf.r * 0.5 + rm.g * 0.5));   // Schmutz und Moos in Flecken
      b.c *= 1.0 - 0.38 * smoothstep(-0.14 - px, -0.14 + px, d.y); B = uMix(B, b, kP);
    }
  }
  float geh = 1.0 - smoothstep(-0.6, -0.35, d.y), e = - d.x;   // e = Abstand vom Fahrbahnrand nach innen
  if (kA > 0.004) {
    /*ASPHALT*/ Bo b = uZwei(3.0, w, wx, wy, 0.36, mischen);
    { float t6 = smoothstep(0.45, 0.6, texture2D(bRauschen, w / 160.0 + 0.13).r); if (t6 > 0.004) { Bo b6 = uLies(6.0, w, wx, wy, 0.3); b = uMix(b, b6, t6); } }   // 20.12. Asphalt wechselt: glatt / rissig und geflickt
    b.c *= 0.82 + 0.36 * mix(rg.b, rm.b, 0.3);
    float flick = rm.a + (rf.r - 0.5) * 0.03, fl = smoothstep(0.69 - px * 0.1, 0.70 + px * 0.1, flick);
    b.c *= 1.0 - 0.10 * fl; float naht = (1.0 - smoothstep(0.002, 0.007 + px * 0.12, abs(flick - 0.695))) * nah * smoothstep(0.5, 0.62, rg.a); b.c *= 1.0 - 0.45 * naht; b.n.z = mix(b.n.z, 0.5, naht);   // Flicken mit Bitumennaht
    float spur = exp(- pow((e - 0.95) / 0.3, 2.0)) + exp(- pow((e - 2.35) / 0.3, 2.0)); b.c *= 1.0 - 0.13 * spur * (0.5 + rg.r); b.n.z -= 0.1 * spur;   // abgefahrene Radspuren
    b.c = mix(b.c, b.c * vec3(0.5, 0.5, 0.56), 0.4 * smoothstep(0.84, 0.94, rm.b * 0.6 + rf.a * 0.5) * nah);
    float rissN = rf.b + (rm.r - 0.5) * 0.35, riss = (1.0 - smoothstep(0.0, 0.008 + px * 0.6, abs(rissN - 0.5))) * smoothstep(0.5, 0.75, rg.b) * nah; b.c *= 1.0 - 0.65 * riss;
    b.c = mix(b.c, vec3(0.085, 0.07, 0.05) * (0.7 + 0.6 * rf.g), 0.5 * (1.0 - smoothstep(0.05, 0.55 + 0.5 * rm.g, e)) * (0.35 + 0.65 * rf.r));   // Staub und Erde am Rand
    b.c *= 1.0 - geh * 0.35 * (1.0 - smoothstep(0.0, 0.10, e));                                             // Ecke vor dem Bordstein
    B = uMix(B, b, kA); /*ENDE*/
  }
  float stein = stirn > 0.5 ? 1.0 : (1.0 - kA) * (1.0 - smoothstep(0.15 - px, 0.15 + px, d.x)) * geh;
  if (stein > 0.004) {
    Bo b = uLies(4.0, w, wx, wy, 0.9); b.c *= 1.15 * (0.85 + 0.3 * rf.a); b.c *= 1.0 - 0.45 * smoothstep(0.135 - px, 0.145 + px, d.x) * (1.0 - stirn); b.n.xy *= 0.5;
    if (dot(zurKante, zurKante) > 0.5) {
      float l = dot(w, vec2(- zurKante.y, zurKante.x)), fuge = (1.0 - smoothstep(0.004, 0.008 + px, abs(fract(l) - 0.5))) * nah; b.c *= 1.0 - 0.55 * fuge;   // ein Stein je Meter
      if (stirn > 0.5) { b.c *= 0.95 - 0.35 * smoothstep(0.3, 1.0, tief / ${BORD.hoehe.toFixed(3)}); b.n.xy = - zurKante * 6.0; } else b.n.xy -= zurKante * 1.4 * (1.0 - smoothstep(0.0, 0.025 + px, d.x));   // Stirnfläche, gefaste Kante
    }
    B = uMix(B, b, stein);
  }
  vec3 c = B.c; bKipp = B.n; bRau = B.n.z;
  #if NUM_DIR_LIGHTS > 0
  if (tief > 0.004 && stirn < 0.5) { vec3 so = (vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz; float lang = tief * dot(so.xz, zurKante) / max(so.y, 0.15); c *= 1.0 - 0.5 * (1.0 - smoothstep(lang - 0.015 - px, lang + 0.015 + px, e)) * step(0.005, lang); }   // Schatten des Bordsteins
  #endif
  if (stirn < 0.5) {
    vec3 vorL = c; /*LAUB*/
    bRau = mix(bRau, 0.8, step(0.02, distance(c, vorL)));
  }
  float glatt = 0.0;
  if (bNass.x > 0.004) {
    float weg = max(max(kA, stein), 0.8 * kP); c *= 1.0 - bNass.x * (0.18 + 0.2 * weg); bWasser = 0.6 * bNass.x * weg; bRau = mix(bRau, mix(0.7, 0.34, weg), bNass.x);
    if (bNass.y > 0.004 && weg > 0.01 && stirn < 0.5) {
      float rinne = (1.0 - smoothstep(0.0, 0.9, e)) * kA, senke = rm.r * 0.62 + rg.b * 0.38 + 0.22 * rinne + (rf.g - 0.5) * 0.06, s = mix(0.9, 0.75, bNass.y);
      glatt = smoothstep(s, s + 0.03 + px * 0.05, senke) * weg; c *= 1.0 - 0.6 * glatt; bRau = mix(bRau, 0.03, glatt); bWasser = mix(bWasser, 2.2, glatt);   // Pfützen: spiegelglatt, der Himmel spiegelt sich von selbst
    }
  }
  diffuseColor.rgb *= c; bKipp.xy *= 1.0 - glatt;
}
`;
export const ULTRA_RELIEF = `{
  vec3 wn = (vec4(normal, 0.0) * viewMatrix).xyz; wn = normalize(wn + vec3(bKipp.x, 0.0, bKipp.y) * 1.15); normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
}`;
export const mitReichweite = (t, r) => t.replaceAll('/*REICH2*/', (2 * r).toFixed(1));
// rauer Boden streut: ohne das glänzten Wiese und trockene Straße bei flachem Blick wie mit Reif überzogen
export const ULTRA_GLANZ = `#include <lights_fragment_end>
 { float matt = mix(1.0, 0.12, smoothstep(0.3, 0.75, roughnessFactor)); reflectedLight.indirectSpecular *= matt * (1.0 + bWasser); reflectedLight.directSpecular *= mix(1.0, matt, 0.6); }`;
