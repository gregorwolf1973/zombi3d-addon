// 24.12. Gregor („Die Straßen in Kertsch, die musst du besser machen, alt, rissig, so wie die Straße in der Testumgebung“): alter Asphalt für Level mit strasse: 'alt' (gemeinsam/levelkatalog.mjs).
// Grundlage ist der rissige Asphalt aus dem Testfeld (welt/texturen/strasse_alt_*, asphalt_02 von Poly Haven, CC0) als zusätzliche Schicht des Bodens; dazu gerechnet: ausgebrochene Ränder,
// dunkle Flicken mit Bitumennaht (längs der Straße), Netzrisse in Feldern, lange Risse, Schlaglöcher bis auf den Schotter, Sand und Staub am Rand. Andere Level: die Shader bleiben Zeichen für Zeichen gleich.
import { infoLaden } from './info.mjs';
export const ALT = typeof document !== 'undefined' && (await infoLaden()).level?.strasse === 'alt';
export const LOCH_ZELLE = 6.5;   // m: höchstens ein Schlagloch je Feld
// Schlaglöcher allein (auch für die Markierung): x Tiefe 0–1, y Bruchrand, zw Richtung von der Mitte weg
export const ALT_LOCH = `
float asH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float asN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(asH(i), asH(i + vec2(1, 0)), f.x), mix(asH(i + vec2(0, 1)), asH(i + vec2(1, 1)), f.x), f.y); }
vec4 asLoch(vec2 w) {
  vec4 a = vec4(0.0); vec2 i = floor(w / ${LOCH_ZELLE.toFixed(1)} - 0.5); float wo = (asN(w * 1.9) - 0.5) * 0.34 + (asN(w * 6.0) - 0.5) * 0.16;
  for (int k = 0; k < 4; k++) {
    vec2 c = i + vec2(k & 1, k >> 1); if (asH(c + 3.1) > 0.36) continue;
    vec2 m = (c + 0.5 + 0.7 * (vec2(asH(c + 11.0), asH(c + 23.0)) - 0.5)) * ${LOCH_ZELLE.toFixed(1)}, l = w - m; float t = asH(c + 5.0) * 3.14, r = asH(c + 37.0); r = 0.2 + 0.6 * r * r;
    vec2 q = vec2(l.x * cos(t) + l.y * sin(t), (l.y * cos(t) - l.x * sin(t)) * 1.45); float s = length(q) + wo * min(1.0, r * 2.2);
    float tief = 1.0 - smoothstep(r * 0.62, r, s); if (tief > a.x) a.xzw = vec3(tief, normalize(l + 1e-4)); a.y = max(a.y, 1.0 - smoothstep(r, r + 0.3, s));
  }
  return a;
}
`;
const DEKL = ALT_LOCH + `
float asT = 0.0;   // Tiefe des Schlaglochs an dieser Stelle
// Erde: x Kies statt Staub, y trockenes Gras, z Helligkeit
vec3 altErde(vec4 rg, vec4 rm, vec4 rf) { return vec3(smoothstep(0.44, 0.8, rm.r * 0.5 + rg.b * 0.35 + rf.g * 0.3), smoothstep(0.55, 0.68, rg.r * 0.45 + rm.b * 0.4 + rf.a * 0.55 - 0.18), 0.84 + 0.32 * rf.r); }
vec2 asWeg(vec2 w) { return (textureLod(bWege, (w - bOrtW.xy) * bOrtW.z, 0.0).rg - 0.5) * 8.0; }
// Flicken: x Fläche, y Naht, z Farbton
vec3 asFlick(vec2 w, float px) {
  vec3 a = vec3(0.0); vec2 i = floor(w / 5.0 - 0.5);
  for (int k = 0; k < 4; k++) {
    vec2 c = i + vec2(k & 1, k >> 1); float h = asH(c + 71.0); if (h > 0.42) continue;
    vec2 m = (c + 0.5 + 0.5 * (vec2(asH(c + 13.0), asH(c + 29.0)) - 0.5)) * 5.0, l = w - m; if (dot(l, l) > 5.5) continue;
    vec2 q = vec2(0.5, 0.0), g = vec2(asWeg(m + q.xy).x - asWeg(m - q.xy).x, asWeg(m + q.yx).x - asWeg(m - q.yx).x); g = dot(g, g) > 0.01 ? normalize(g) : vec2(1.0, 0.0);
    vec2 u = abs(vec2(dot(l, g), dot(l, vec2(-g.y, g.x)))) - vec2(0.3 + 0.8 * asH(c + 43.0), 0.4 + 1.4 * asH(c + 47.0)); float s = max(u.x, u.y) + (asN(w * 3.0) - 0.5) * 0.09 + (asN(w * 14.0) - 0.5) * 0.03;
    float f = 1.0 - smoothstep(-px, px + 0.01, s); if (f >= a.x) a = vec3(f, a.y, asH(c + 53.0)); a.y = max(a.y, 1.0 - smoothstep(0.015, 0.045 + px, abs(s)));
  }
  return a;
}
// Netzrisse: Abstand zur nächsten Fuge zwischen unregelmäßigen Schollen (Felder von 22 cm)
float asNetz(vec2 w) {
  vec2 p = w * 4.5 + 0.7 * vec2(asN(w * 2.6), asN(w * 2.6 + 19.0)), i = floor(p), f = fract(p); float a = 8.0, b = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), r = g + vec2(asH(i + g), asH(i + g + 41.7)) - f; float s = dot(r, r); if (s < a) { b = a; a = s; } else if (s < b) b = s; }
  return sqrt(b) - sqrt(a);
}
`;
// d.x = Abstand zum Fahrbahnrand (innen negativ): ohne Gehweg bricht der Rand aus
const RAND = 'if (abs(d.x) < 1.2 && d.y > 0.0) d.x += 0.12 + (asN(vBw * 0.9) - 0.5) * 0.5 + (asN(vBw * 3.7) - 0.5) * 0.34;';
const belag = ultra => `
    ${ultra ? 'Bo b = uZwei(ALTS, w, wx, wy, 0.32, mischen); vec3 a = b.c;' : 'float e = - d.x; vec3 a = bZwei(ALTS, w, wx, wy, 0.32, mischen);'}
    float asNah = 1.0 - smoothstep(0.03, 0.12, px), asMit = 1.0 - smoothstep(0.12, 0.4, px);
    a *= vec3(1.1, 1.07, 1.0) * (0.68 + 0.62 * mix(rg.b, rm.b, 0.35));                                      // ausgebleicht, von Abschnitt zu Abschnitt verschieden
    vec3 fl = asMit > 0.0 ? asFlick(w, px) * asMit : vec3(0.0); vec4 lo = asMit > 0.0 ? asLoch(w) * vec4(asMit, asMit, 1.0, 1.0) : vec4(0.0);
    a = mix(a, a * mix(vec3(0.5, 0.51, 0.54), vec3(0.8, 0.8, 0.82), fl.z), fl.x * 0.95); a *= 1.0 - 0.55 * fl.y * asNah;   // Flicken, Bitumennaht
    float zone = smoothstep(0.47, 0.62, 0.5 * rg.b + 0.5 * rm.r + 0.22 * lo.y) * (1.0 - 0.85 * fl.x), risse = 0.0;
    if (zone * asNah > 0.01) risse = (1.0 - smoothstep(0.02, 0.085 + px * 3.0, asNetz(w))) * zone * asNah;
    float lang = asN(w * 0.21 + 0.35 * vec2(asN(w * 1.7), asN(w * 1.7 + 7.0))), quer = asN(w * 0.33 + 57.0 + 0.3 * asN(w * 2.1 + 3.0));
    risse = max(risse, max(1.0 - smoothstep(0.0, 0.004 + px * 0.12, abs(lang - 0.5)), 1.0 - smoothstep(0.0, 0.003 + px * 0.12, abs(quer - 0.45))) * asNah * (1.0 - 0.7 * fl.x));   // lange Risse
    a *= (1.0 - 0.68 * risse) * (1.0 - 0.13 * zone * (1.0 - asNah));
    a = mix(a, a * vec3(0.5, 0.5, 0.55), 0.6 * smoothstep(0.8, 0.92, rm.b * 0.65 + rf.a * 0.5) * asNah);     // Öl
    float spur = exp(- pow((e - 0.95) / 0.32, 2.0)) + exp(- pow((e - 2.4) / 0.32, 2.0)); a *= 1.0 - 0.1 * spur;
    float sand = (1.0 - smoothstep(0.05, 0.9 + 1.5 * rm.g, e)) * (0.3 + 0.7 * rf.r); a = mix(a, vec3(0.205, 0.172, 0.128) * (0.75 + 0.5 * rf.g), 0.68 * sand);   // Sand und Staub
    a *= 1.0 - 0.3 * lo.y * (1.0 - lo.x) * asNah;                                                             // zerbröselter Rand
    if (lo.x > 0.01) { vec3 grund = bLies(5.0, w, wx, wy, ${ultra ? '1.05' : '0.62'}) * vec3(0.66, 0.57, 0.46) * (0.62 + 0.5 * rf.b); a = mix(a, grund * (1.0 - 0.35 * lo.x), smoothstep(0.08, 0.4, lo.x)); }   // Schlagloch bis auf den Schotter
    asT = lo.x * asNah;
    ${ultra ? 'b.c = a; b.n.z = mix(mix(b.n.z, 0.62, fl.x), 0.95, max(lo.x, sand)); b.n.xy *= 1.0 - 0.6 * fl.x; b.n.xy -= lo.zw * 2.6 * lo.x * (1.0 - lo.x) * asNah; B = uMix(B, b, kA);' : 'c = mix(c, a, kA);'}
`;
// Quelltext des Bodenshaders (client/gezeichnetboden.mjs FARBE bzw. client/bodenultra.mjs ULTRA_FARBE) umbauen; schicht: Nummer der zusätzlichen Texturschicht
export const altDekl = t => (ALT ? t + DEKL : t);
export function altFarbe(t, ultra, schicht, an = ALT) {
  if (!an) return t;
  const s = schicht.toFixed(1), ERDE = 'vec3 er = altErde(rg, rm, rf), mi = textureGrad(bSchichten, vec3(w * 0.1, 5.0), vec2(0.4, 0.0), vec2(0.0, 0.4)).rgb * vec3(1.04, 0.98, 0.89) * er.z;', teile = [
    // 25.12. Kiesflächen in Kertsch: festgetretene, staubige Erde, Kies nur stellenweise, trockene Grasbüschel
    ultra ? ['if (g.z > 0.004) { Bo b = uZwei(5.0, w, wx, wy, 0.95, mischen);', `if (g.z > 0.004) { ${ERDE} Bo b = uZwei(5.0, w, wx, wy, 0.95, mischen); b.c = mix(mi, b.c, 0.16 + 0.7 * er.x); b.n.xy *= 0.3 + 0.7 * er.x; if (er.y > 0.01) { Bo gr = uLies(0.0, w, wx, wy, 0.42); gr.c *= vec3(1.3, 1.08, 0.66); b = uMix(b, gr, er.y * 0.85); }`]
      : ['if (g.z > 0.004) c += g.z * bZwei(5.0, w, wx, wy, 0.47, mischen);', `if (g.z > 0.004) { ${ERDE} vec3 b = mix(mi, bZwei(5.0, w, wx, wy, 0.47, mischen), 0.16 + 0.7 * er.x); if (er.y > 0.01) b = mix(b, bLies(0.0, w, wx, wy, 0.42) * vec3(1.3, 1.08, 0.66), er.y * 0.85); c += g.z * b; }`], [/\/\*RAND\*\//, RAND], [/\/\*ASPHALT\*\/[\s\S]*?\/\*ENDE\*\//, belag(ultra).replaceAll('ALTS', s)], ['rm.r * 0.62 + rg.b * 0.38', 'rm.r * 0.62 + rg.b * 0.38 + 0.3 * asT'],
    // Gehwege sind hier geteert wie die Straße, nur heller und ohne Verbundpflaster
    ...(ultra ? [['uLies(2.0, w, wx, wy, 0.58)', `uZwei(${s}, w, wx, wy, 0.4, mischen)`], ['if (t7 > 0.004)', 'if (false)'], ['if (t8 > 0.004)', 'if (false)']] : [['bLies(2.0, w, wx, wy, 0.58)', `bZwei(${s}, w, wx, wy, 0.4, mischen)`], ['bH = dot(c, vec3(0.3, 0.55, 0.15)) * (1.0 - glatt);', 'bH = (dot(c, vec3(0.3, 0.55, 0.15)) - 1.3 * asT) * (1.0 - glatt);']])];
  for (const [a, b] of teile) { const neu = t.replace(a, () => b); if (neu === t) throw new Error('Alte Straße: Stelle fehlt – ' + a); t = neu; }
  return t;
}
