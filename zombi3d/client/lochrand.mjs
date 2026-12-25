// Rand und Schutt eines Wandlochs (E6): Mauerwerk an Laibung und Sturz mit herausstehenden Ziegeln, Ziegelkragen um die Öffnung (unter dem abgeplatzten Putz der
// Außenhaut), Schwelle, Schuttrampe nach draußen und lose Brocken. Reine Geometrie in Weltkoordinaten (zwei Netze: Ziegel, Schutt); Materialien in client/innenhaus.mjs.
import * as THREE from 'three';
import { Puffer, BRUCHZONE } from './innengeometrie.mjs';
import { RAUM_HOEHE } from '../gemeinsam/innenplan.mjs';
import { LOCH_HOEHE, ogHoehe } from '../gemeinsam/wandloch.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
import { imPolygon } from '../gemeinsam/kollision.mjs';

const KRAGEN = 0.55, SCHICHT = 0.0625;   // m: Breite des Ziegelkragens; Höhe einer Ziegelschicht

export function ziegelTextur() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), r = mulberry32(7);
  g.fillStyle = '#8f887d'; g.fillRect(0, 0, 256, 256);
  const reihen = 8, h = 256 / reihen, b = 128;
  for (let j = 0; j < reihen; j++) for (let i = -1; i < 2; i++) {
    const x = i * b + (j % 2 ? b / 2 : 0), t = r();
    g.fillStyle = `rgb(${Math.round(128 + t * 50)},${Math.round(58 + t * 26)},${Math.round(42 + t * 18)})`; g.fillRect(x + 3, j * h + 3, b - 6, h - 6);
    g.fillStyle = 'rgba(0,0,0,0.14)'; for (let n = 0; n < 5; n++) g.fillRect(x + 3 + r() * (b - 14), j * h + 3 + r() * (h - 10), 4 + r() * 8, 2 + r() * 3);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// 20.12. Gregor „die Übergänge zwischen Schutt und Gras fehlen komplett“: Der Schutt (Kies-Textur) läuft am Rand aus. Die Eckpunktfarbe trägt die Deckung
// (lochrandGeometrie); ein Rauschen in Weltkoordinaten (eigene Varying vSR) entscheidet je Pixel: Kies, dunkler Erd-/Staubsaum oder nichts (discard),
// sodass Krümel und Erdflecken ins Gras hinein auslaufen. Vor schnittAnwenden aufrufen (die Kette ruft dieses onBeforeCompile zuerst); auch für die Säume der Schutthaufen (client/kriegsschaden.mjs).
const RAND_GLSL = `float srH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float srN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(srH(i), srH(i + vec2(1, 0)), f.x), mix(srH(i + vec2(0, 1)), srH(i + vec2(1, 1)), f.x), f.y); }`;
export function schuttRandAnwenden(mat) {
  mat.vertexColors = true;
  const alt = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    alt?.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSR;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSR = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSR;\n' + RAND_GLSL)
      .replace('#include <color_fragment>', `float srD = vColor.r;
  if (srD < 0.999) {
    float srA = 0.5 * srN(vSR.xz * 2.3) + 0.3 * srN(vSR.xz * 7.0 + 3.1) + 0.2 * srN(vSR.xz * 23.0 + 7.7);   // grobe Lappen, Flecken, Krümel
    float srG = srA * 0.85 + 0.08;
    if (srG > srD + 0.2) discard;
    vec3 erde = mix(vec3(0.15, 0.125, 0.09), vec3(0.24, 0.22, 0.19), srN(vSR.xz * 4.0 + 1.3)) * (0.8 + 0.4 * srN(vSR.xz * 11.0));   // Erde und Mauerstaub
    float kies = smoothstep(srD + 0.02, srD - 0.1, srG);   // 1 = Kies, 0 = Erdsaum
    diffuseColor.rgb = mix(erde, diffuseColor.rgb * mix(0.62, 1.0, smoothstep(0.1, 0.7, srD)), kies);
  }`);
  };
  mat.customProgramCacheKey0 = () => 'schuttrand'; mat.customProgramCacheKey = () => 'schuttrand';   // schnittAnwenden ersetzt den zweiten und liest den ersten
  return mat;
}

// 20.12. Gras (client/wiese.mjs) vor einem Außenloch o (lochOeffnungen): unter dem dichten Kies keins, im Saum lichter, wie die Deckung im Kegelgitter (kern, draußen)
export function lochGras(o, x, z) {
  const dx = x - o.x, dz = z - o.z, q = dx * o.nx + dz * o.nz, hd = o.d / 2; if (q < hd - 0.1 || q > hd + 4) return 1;
  const u = dx * o.ux + dz * o.uz, hb = (o.u1 - o.u0) / 2, du = Math.max(0, Math.abs(u) - (hb * 0.85 + 0.25)), dq = Math.max(0, q - hd - 1.55);
  return Math.max(0, Math.min(1, (Math.hypot(du, dq) - 0.15) / 1.1));
}

// Viereck mit gewünschter Normale (Reihenfolge wird passend gedreht)
function viereck(P, a, b, c, d, n, uv) {
  const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const s = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
  if (s >= 0) P.quad(a, b, c, d, n, uv[0], uv[1], uv[2], uv[3]); else P.quad(a, d, c, b, n, uv[0], uv[3], uv[2], uv[1]);
}
// 19.12. Klotz aus acht frei liegenden Ecken (abgebrochene Ziegel, Brocken): e(a, b, c) mit a, b, c ∈ {−1, 1}; Normale je Fläche aus den Diagonalen, nach außen
function klotz(P, e, k = 2) {
  const E = {}; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) E[a + ',' + b + ',' + c] = e(a, b, c);
  const m = [0, 1, 2].map(i => Object.values(E).reduce((t, p) => t + p[i], 0) / 8), d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const ecke = (x, y) => { const v = [0, 0, 0]; v[ax] = s; v[(ax + 1) % 3] = x; v[(ax + 2) % 3] = y; return E[v.join(',')]; };
    const A = ecke(-1, -1), B = ecke(1, -1), C = ecke(1, 1), D = ecke(-1, 1), d1 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], d2 = [D[0] - B[0], D[1] - B[1], D[2] - B[2]];
    let n = [d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]];
    const l = Math.hypot(...n) || 1, f = [(A[0] + C[0]) / 2 - m[0], (A[1] + C[1]) / 2 - m[1], (A[2] + C[2]) / 2 - m[2]], o = n[0] * f[0] + n[1] * f[1] + n[2] * f[2] < 0 ? -1 : 1;
    n = n.map(x => x / l * o); const x = d(A, B) * k, y = d(A, D) * k;
    viereck(P, A, B, C, D, n, [[0, 0], [x, 0], [x, y], [0, y]]);
  }
}

// 19.12. Gregor „Verzahnung beachten, jeweils 50:50 Versatz“: Klotz in Wandkoordinaten (e → [u, y, q], pt → Welt) mit wandfesten UV wie der Kragen (u·k, y·k),
// damit das Fugenbild der Bruchsteine mit der Wand durchläuft. Stoßfugen der Schicht M (y-Raster SCHICHT ab yf): alle 0,25 m, jede zweite Schicht um 0,125 m versetzt
// (ziegelTextur: Canvas-Zeile j versetzt, wenn j ungerade; flipY → Schicht M versetzt, wenn M gerade)
const STEIN = 0.25, schichtVon = y => Math.floor(y / SCHICHT + 1e-6);
export const fuge = (M, u, wie = 0) => { const b = M % 2 ? 0 : STEIN / 2, t = (u - b) / STEIN; return b + (wie > 0 ? Math.ceil(t - 1e-6) : wie < 0 ? Math.floor(t + 1e-6) : Math.round(t)) * STEIN; };
function klotzL(P, e, pt, k = 2) {
  const L = {}; for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) L[a + ',' + b + ',' + c] = e(a, b, c);
  const W = {}; for (const key in L) W[key] = pt(...L[key]);
  const m = [0, 1, 2].map(i => Object.values(W).reduce((t, p) => t + p[i], 0) / 8);
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const ecke = (x, y) => { const v = [0, 0, 0]; v[ax] = s; v[(ax + 1) % 3] = x; v[(ax + 2) % 3] = y; return v.join(','); };
    const ks = [ecke(-1, -1), ecke(1, -1), ecke(1, 1), ecke(-1, 1)], [A, B, C, D] = ks.map(q => W[q]), d1 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], d2 = [D[0] - B[0], D[1] - B[1], D[2] - B[2]];
    let n = [d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]];
    const l = Math.hypot(...n) || 1, f = [(A[0] + C[0]) / 2 - m[0], (A[1] + C[1]) / 2 - m[1], (A[2] + C[2]) / 2 - m[2]], o = n[0] * f[0] + n[1] * f[1] + n[2] * f[2] < 0 ? -1 : 1;
    n = n.map(x => x / l * o);
    const uv = ks.map(q => { const [u, y, w] = L[q]; return ax === 0 ? [w * k, y * k] : ax === 1 ? [u * k, w * k] : [u * k, y * k]; });   // a = u-Achse (Stirn), b = y (oben/unten), c = q (Ansicht)
    viereck(P, A, B, C, D, n, uv);
  }
}

// 0.99.38: läuft die Außenwand am Ende `e` ('a' | 'b') gerade in eine andere Außenwand weiter? Dann reicht der Ziegelkragen über das Wandende hinaus – der Shader
// (client/innenschnitt.mjs imWandloch) spart die Außenhaut gezackt bis rund 0,4 m über den Lochrand aus, sonst sähe man dort durch die Hauswand
function weiter(plan, w, e) {
  const p = w[e], L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1, ux = (w.b[0] - w.a[0]) / L, uz = (w.b[1] - w.a[1]) / L;
  return plan.waende.some(v => v !== w && v.aus && ['a', 'b'].some(f => { if (Math.hypot(v[f][0] - p[0], v[f][1] - p[1]) > 0.05) return false; const g = v[f === 'a' ? 'b' : 'a'], l = Math.hypot(g[0] - p[0], g[1] - p[1]) || 1; return ((g[0] - p[0]) * ux + (g[1] - p[1]) * uz) / l * (e === 'a' ? -1 : 1) > 0.95; }));
}

// plan = Hausplan, oeffnungen = lochOeffnungen(haus) (gemeinsam/wandloch.mjs), hoehe(x, z) = Boden (Gelände samt Rampe). → { ziegel, schutt } (BufferGeometry)
export function lochrandGeometrie(plan, oeffnungen, hoehe) {
  const Z = new Puffer(), S = new Puffer();
  // 20.12. Gregor „die Übergänge zwischen Schutt und Gras fehlen komplett“: Deckung je Eckpunkt (1 = voller Kies, 0 = nichts) als Eckpunktfarbe; der Shader
  // (schuttRandAnwenden) lässt den Kies dort krümelig in einen Erdsaum auslaufen statt an einer geraden Kante zu enden. Alles andere im Puffer hat Deckung 1.
  const deck = new WeakMap(); S.f = q => { const d = deck.get(q) ?? 1; return [d, d, d]; };
  for (const o of oeffnungen) {
    // 24.12. Bresche im Obergeschoss (gemeinsam/wandloch.mjs breschen): beginnt über der Brüstung (o.unten) – alles hier rechnet ab der Unterkante des Lochs
    const unten = o.unten ?? 0, yf = plan.yf + (o.eb ? ogHoehe(plan) : 0) + unten, H = (o.h ?? LOCH_HOEHE) - unten;   // 0.99.38 ein geschlucktes Fenster macht das Loch höher
    const w = (o.eb ? plan.og : plan).waende[o.wi], { ux, uz, nx, nz, u0, u1 } = o, hd = o.d / 2, qa = o.aus ? hd + 0.012 : hd + 0.004,   /* 19.12. Gregor: nichts steht nach außen vor – die Laibung endet am Ziegelkragen hinter dem Putz */ qi = -hd - 0.004, r = mulberry32(Math.round((o.x * 31 + o.z * 17 + u0 * 7) * 100) | 0);
    const pt = (u, y, q) => [w.a[0] + ux * u + nx * q, yf + y, w.a[1] + uz * u + nz * q], U = [ux, 0, uz], N = [nx, 0, nz], k = 2;
    // 19.12. Wandtiefe in Steinbreiten (n = 0 innen); bei Außenwänden ist die äußere Steinlage (qb..qa) rund ums Loch trichterförmig weiter weggebrochen (Treffer
    // von außen). Die Innenwand hat dort keine Fassadenseite (client/innengeometrie.mjs BRUCHZONE); dahinter (qb) liegt die nächste Lage frei
    const tiefe = qa - qi, nT = Math.max(1, Math.round(tiefe / 0.115)), sb = tiefe / nT, qb = o.aus && nT > 1 ? qa - sb : qa;
    // Laibungen und Sturz (Mauerwerk im Wandquerschnitt) – bei Außenwänden bis zur äußeren Steinlage
    viereck(Z, pt(u0 + 0.004, 0, qi), pt(u0 + 0.004, 0, qb), pt(u0 + 0.004, H, qb), pt(u0 + 0.004, H, qi), U, [[0, 0], [(qb - qi) * k, 0], [(qb - qi) * k, H * k], [0, H * k]]);
    viereck(Z, pt(u1 - 0.004, 0, qi), pt(u1 - 0.004, 0, qb), pt(u1 - 0.004, H, qb), pt(u1 - 0.004, H, qi), [-ux, 0, -uz], [[0, 0], [(qb - qi) * k, 0], [(qb - qi) * k, H * k], [0, H * k]]);
    viereck(Z, pt(u0, H - 0.004, qi), pt(u1, H - 0.004, qi), pt(u1, H - 0.004, qb), pt(u0, H - 0.004, qb), [0, -1, 0], [[0, 0], [(u1 - u0) * k, 0], [(u1 - u0) * k, (qb - qi) * k], [0, (qb - qi) * k]]);
    // Ziegelkragen auf der Außenseite der Wand (sichtbar, wo die Außenhaut weggebrochen ist) – nur Außenwände
    if (o.aus) {
      const q = qa, a = weiter(plan, w, 'a') ? u0 - KRAGEN : Math.max(0, u0 - KRAGEN), b = weiter(plan, w, 'b') ? u1 + KRAGEN : Math.min(o.L, u1 + KRAGEN), oben = Math.min((w.h ?? RAUM_HOEHE) - unten + (unten ? 0.14 : 0), H + KRAGEN);   // 24.12. Obergeschoss: über die Schnittkante der Außenhaut (innenhaus.mjs: Raumhöhe + 0,12), sonst blieb ein Spalt zum Himmel
      const fl = (ua, ub, ya, yb, qq = q) => { if (ub - ua > 0.01 && yb - ya > 0.01) viereck(Z, pt(ua, ya, qq), pt(ub, ya, qq), pt(ub, yb, qq), pt(ua, yb, qq), N, [[ua * k, ya * k], [ub * k, ya * k], [ub * k, yb * k], [ua * k, yb * k]]); };
      if (unten) fl(a, b, -Math.min(unten, KRAGEN * 0.7), 0);   // unter der ausgebrochenen Brüstung
      if (qb === qa) { fl(a, u0, 0, H); fl(u1, b, 0, H); fl(a, b, H, oben); }
      else {
        // Bruchzone: links/rechts ML/MR breit, oben TB hoch; darin die äußere Steinlage Schicht für Schicht, dahinter (qb) die freigelegte nächste Lage
        const ML = Math.min(BRUCHZONE, u0 - a), MR = Math.min(BRUCHZONE, b - u1), TB = Math.min(SCHICHT * 5, oben - H), ua = u0 - ML, ub = u1 + MR;
        fl(a, ua, 0, oben); fl(ub, b, 0, oben); fl(ua, ub, H + TB, oben);
        fl(ua, u0, 0, H, qb); fl(u1, ub, 0, H, qb); fl(ua, ub, H, H + TB, qb);
        // ein Stück äußere Lage in Schicht M von uA bis uB (auf Stoßfugen); endA/endB: dort abgebrochen – meist an der Fuge (kaum abgeschlagen), roh = mitten im Stein
        const stein = (M, uA, uB, endA, endB, rohA = false, rohB = false) => {
          uA = Math.max(uA, ua); uB = Math.min(uB, ub); if (uB - uA < 0.03) return;
          const ab = (end, roh) => [0, 1, 2, 3].map(() => end ? r() * (roh ? 0.05 : 0.012) : 0), jA = ab(endA, rohA), jB = ab(endB, rohB), y0 = M * SCHICHT, y1 = Math.min(y0 + SCHICHT, oben);
          klotzL(Z, (aa, bb, cc) => { const ii = (bb > 0 ? 2 : 0) + (cc > 0 ? 1 : 0), roh = aa < 0 ? rohA : rohB;
            return [aa < 0 ? uA + jA[ii] : uB - jB[ii], (bb > 0 ? y1 - 0.003 : y0 + 0.003) - (bb > 0 && roh ? r() * 0.012 : 0), cc < 0 ? qb : qa - (cc > 0 && roh ? r() * sb * 0.4 : 0)]; }, pt, k);
        };
        // seitlich: jede Schicht endet auf einer Stoßfuge hinter der Laibung (Zufallsweg); durch den halben Versatz greifen die Schichten ineinander (Verzahnung).
        // Ab und zu ist ein Stein mitten durchgebrochen (halbe Länge, rohe Bruchkante).
        let vl = r(), vr = r();
        for (let M = 0; M * SCHICHT < H - 0.01; M++) {
          vl = Math.min(1, Math.max(0, vl + (r() - 0.5) * 0.7)); vr = Math.min(1, Math.max(0, vr + (r() - 0.5) * 0.7));
          const y = (M + 0.5) * SCHICHT, t = Math.max(0, (y - H * 0.6) / (H * 0.4)), hl = r() < 0.2, hr = r() < 0.2;
          const el = fuge(M, u0 - Math.min(ML, 0.03 + 0.2 * vl + 0.08 * t), -1) + (hl ? STEIN / 2 : 0), er = fuge(M, u1 + Math.min(MR, 0.03 + 0.2 * vr + 0.08 * t), 1) - (hr ? STEIN / 2 : 0);
          stein(M, ua, Math.min(el, u0 - 0.02), false, true, false, hl); stein(M, Math.max(er, u1 + 0.02), ub, true, false, hr, false);
        }
        // über dem Sturz: Steine im Verband; je Stelle fehlen unterschiedlich viele Schichten (an den Ecken mehr: runder Ausbruch)
        const M0 = Math.ceil(H / SCHICHT - 1e-6), M1 = Math.floor((H + TB) / SCHICHT + 1e-6), sp = Math.ceil((ub - ua) / (STEIN / 2)) + 1;
        const fehlt = Array.from({ length: sp }, (_, i) => { const m = Math.min(i, sp - 1 - i) / 2; return Math.min(M1 - M0, Math.floor(r() * 3.2) + (m < 2 ? Math.round(2 - m) : 0)); });
        for (let M = M0; M < M1; M++) {
          let start = null, sRoh = false;
          for (let u = fuge(M, ua, -1); u < ub + STEIN; u += STEIN) {
            const mitte = Math.min(ub, Math.max(ua, u + STEIN / 2)), da = u < ub && M - M0 >= fehlt[Math.min(sp - 1, Math.floor((mitte - ua) / (STEIN / 2)))];
            if (da && start === null) { start = u; sRoh = false; }
            else if (!da && start !== null) { stein(M, start, u, start > ua + 0.01, true, sRoh, false); start = null; }
          }
          if (start !== null) stein(M, start, ub, start > ua + 0.01, false, sRoh, false);
        }
      }
    }
    // 19.12. Gregor: „Der Durchbruch sollte echter aussehen und unregelmäßiger sein“, „Steine nach außen sind falsch, wenn dann stehen einige nach innen; abgebrochen
    // und ausgefranzt“. Der Treffer kam von außen: außen ist das Mauerwerk bis zur Laibung weg, Reste stehen nur im inneren Teil der Wand. Jede Ziegelschicht endet
    // woanders (Zufallsweg), die Wandtiefe ist in Steinbreiten geteilt, die äußere fehlt immer, die inneren werden nach innen länger. Jeder Rest hat ein schräg
    // abgebrochenes Ende (Ecken einzeln gekürzt, Kanten abgeschlagen), dazu kleine Splitter. Obere Ecken bogenförmig, am Sturz hängen innen Steine herab.
    const zahn = Math.min(0.3, (u1 - u0) * 0.12), ecke = Math.min(0.6, (u1 - u0) * 0.28), eckH = Math.min(0.85, H * 0.38), hS = SCHICHT * 0.46;
    // Rest eines Steins: von der Laibung (u = ub) um l in die Öffnung, Höhe y ± hS, Tiefe q0..q1; Ende schräg und abgeschlagen
    const rest = (ub, seite, l, y, q0, q1, oben = 0, unten = 0, roh = true) => {   // 19.12. roh = mitten im Stein gebrochen, sonst an der Stoßfuge (kaum abgeschlagen)
      const end = [0, 1, 2, 3].map(() => roh ? l - Math.min(0.06, l * 0.55) * r() : l - 0.012 * r()), ein = [0, 1, 2, 3].map(() => r() * (roh ? 1 : 0.25));
      klotzL(Z, (a, b, c) => {
        const i = (b > 0 ? 2 : 0) + (c > 0 ? 1 : 0), u = a < 0 ? ub - seite * 0.01 : ub + seite * end[i];
        const yy = y + b * hS - (a > 0 ? b * hS * (b > 0 ? oben : unten) * ein[i] : 0), q = (c < 0 ? q0 : q1) - (a > 0 ? c * (q1 - q0) * 0.25 * ein[(i + 1) % 4] : 0);
        return [u, yy, q];
      }, pt, k);
      if (r() < 0.35 && y > 0.4) { const s = 0.015 + r() * 0.025, u = ub + seite * (l * (0.2 + 0.5 * r())), q = q0 + r() * (q1 - q0);   // Splitter auf dem Stein
        klotz(Z, (a, b, c) => pt(u + a * s * (0.7 + 0.6 * r()), y + hS + s * 0.5 + b * s * 0.5 * (0.6 + 0.6 * r()), q + c * s * (0.7 + 0.6 * r())), k); }
    };
    for (const [seite, ub] of [[1, u0], [-1, u1]]) {
      let v = r();
      for (let y = SCHICHT / 2, M = 0; y < H - 0.01; y += SCHICHT, M++) {
        v = Math.min(1, Math.max(0, v + (r() - 0.5) * 0.6));
        let l = zahn * v * v + (r() < 0.12 ? 0.1 + r() * 0.08 : 0);
        const t = (y - (H - eckH)) / eckH; if (t > 0) l = Math.max(l, ecke * Math.pow(t, 1.7) * (0.8 + 0.4 * r()));
        if (y < 0.35 && !unten) l = Math.min(l, 0.06); else if (y < 0.35) l = Math.max(l, ecke * 0.6 * Math.pow(1 - y / 0.35, 1.6) * (0.7 + 0.5 * r()));   // unten frei: man geht hindurch
        for (let n = 0; n < nT; n++) {   // n = 0 innen
          if (nT > 1 && n === nT - 1) break;   // die äußere Steinbreite ist immer weg
          // Ende auf der Stoßfuge dieser Schicht (Verband), manchmal ein halber Stein mit roher Bruchkante
          const ziel = ub + seite * l * (1 - n / nT) * (0.75 + 0.5 * r()), halb = r() < 0.25, f = fuge(M, ziel, -seite) + (halb ? seite * STEIN / 2 : 0), ln = (f - ub) * seite;
          if (ln < 0.03 || ln > l + STEIN / 2) continue;
          rest(ub, seite, ln, y, qi + n * sb + 0.004, qi + (n + 1) * sb - 0.004, 0.5, 0.3, halb);
        }
      }
    }
    // am Sturz hängen innen Steine herab, Schicht für Schicht im Verband (jede tiefere Schicht um einen halben Stein versetzt), unterste Kante abgebrochen
    const MH = schichtVon(H);
    for (let uc = u0 + ecke * 0.7 + r() * 0.1; uc < u1 - ecke * 0.7; uc += STEIN * (1 + Math.floor(r() * 2))) {
      if (r() < 0.3) continue;
      const anz = 1 + Math.floor(r() * r() * 3.5), q1 = qi + sb * (nT > 1 ? 1 + Math.floor(r() * (nT - 1)) : 1);
      for (let kk = 0; kk < anz; kk++) {
        const M = MH - kk, a = Math.max(u0 + 0.01, fuge(M, uc, -1)), b = Math.min(u1 - 0.01, fuge(M, uc, -1) + STEIN), y1 = Math.min(H - 0.004, (M + 1) * SCHICHT), y0 = M * SCHICHT;
        if (b - a < 0.03 || y1 - y0 < 0.01) continue;
        const unten = kk === anz - 1 ? [0, 1, 2, 3].map(() => r() * (y1 - y0) * 0.6) : [0, 0, 0, 0];
        klotzL(Z, (aa, bb, cc) => [aa < 0 ? a : b, bb > 0 ? y1 : y0 + 0.003 + unten[(aa > 0 ? 2 : 0) + (cc > 0 ? 1 : 0)], cc < 0 ? qi + 0.004 : q1 - 0.004], pt, k);
      }
    }
    if (unten) {   // Brüstung: Oberseite aus Mauerwerk, darauf stehen gebliebene Steine und Splitter; kein Schuttkegel (der liegt im Zimmer und unten im Garten)
      viereck(Z, pt(u0, 0.003, qi), pt(u1, 0.003, qi), pt(u1, 0.003, qb), pt(u0, 0.003, qb), [0, 1, 0], [[0, 0], [(u1 - u0) * k, 0], [(u1 - u0) * k, (qb - qi) * k], [0, (qb - qi) * k]]);
      for (let M = 0; M < 3; M++) for (let u = fuge(M, u0, -1); u < u1; u += STEIN) {
        const a = Math.max(u0 + 0.01, u), b = Math.min(u1 - 0.01, u + STEIN), rd = Math.min(a - u0, u1 - b) / (u1 - u0); if (b - a < 0.05 || r() < (M === 0 ? 0.35 : M === 1 ? 0.5 + rd * 1.6 : 0.72 + rd * 1.6)) continue;
        const q1 = qi + sb * Math.max(1, nT - 1 - (r() < 0.4 ? 1 : 0)), kipp = [0, 1, 2, 3].map(() => r() * SCHICHT * (M ? 0.5 : 0.25)); klotzL(Z, (aa, bb, cc) => [aa < 0 ? a : b, bb > 0 ? (M + 1) * SCHICHT - 0.003 - kipp[(aa > 0 ? 2 : 0) + (cc > 0 ? 1 : 0)] : M * SCHICHT + 0.003, cc < 0 ? qi + 0.004 : q1 - 0.004], pt, k);
      }
      for (let i = 0; i < 26; i++) { const s = 0.012 + r() * r() * 0.05, u = u0 + r() * (u1 - u0), q = qi + r() * (qb - qi); klotz(r() < 0.6 ? Z : S, (a, b, c) => pt(u + a * s * (0.7 + 0.6 * r()), 0.004 + s * 0.6 + b * s * 0.6, q + c * s * (0.7 + 0.6 * r())), k); }
      continue;
    }
    // Schwelle (unter der Wand fehlt der Raumboden)
    viereck(S, pt(u0, 0.006, qi - 0.02), pt(u1, 0.006, qi - 0.02), pt(u1, 0.006, qa + 0.02), pt(u0, 0.006, qa + 0.02), [0, 1, 0], [[0, 0], [u1 - u0, 0], [u1 - u0, qa - qi], [0, qa - qi]]);
    // Schuttrampe nach draußen: folgt dem begehbaren Boden (Innen.boden: Rampe vom Hausboden zum Gelände)
    if (o.aus) {
      const nu = 8, nq = 6, pu = i => u0 - 0.35 + (u1 - u0 + 0.7) * i / nu, pq = j => qa + 0.02 + 1.55 * j / nq, gp = [];
      for (let j = 0; j <= nq; j++) for (let i = 0; i <= nu; i++) { const p = pt(pu(i), 0, pq(j)), rand = i === 0 || i === nu || j === nq; p[1] = j === 0 ? yf + 0.006 : hoehe(p[0], p[2]) + (rand ? 0.01 : (0.03 + r() * 0.05) * (j <= 2 ? 1.8 : 1)); deck.set(p, j === nq ? 0 : rand ? 0.2 : j === nq - 1 ? 0.6 : 1); gp.push(p); }   // an der Wand etwas höher (Schuttkegel); Rand läuft aus
      for (let j = 0; j < nq; j++) for (let i = 0; i < nu; i++) { const a = gp[j * (nu + 1) + i], b = gp[j * (nu + 1) + i + 1], c = gp[(j + 1) * (nu + 1) + i + 1], d = gp[(j + 1) * (nu + 1) + i]; viereck(S, a, b, c, d, [0, 1, 0], [[a[0] * 0.5, a[2] * 0.5], [b[0] * 0.5, b[2] * 0.5], [c[0] * 0.5, c[2] * 0.5], [d[0] * 0.5, d[2] * 0.5]]); }
    }
    // lose Brocken: draußen mehr, drinnen weniger; Ziegel und Putzstücke gemischt
    // 19.12. Gregor „die ganze Wand muss ja irgendwo geblieben sein“: Schuttkegel aus der Wandmasse (2,5 × 2,2 × 0,3 m ≈ 1,6 m³, locker ≈ 2,5 m³). Der Treffer kam
    // von außen, darum liegt der größere Kegel innen. In der Lochmitte ein flacherer Trampelpfad (man versinkt sonst im Schutt; der begehbare Boden kennt den Kegel nicht).
    const um = (u0 + u1) / 2, hb = (u1 - u0) / 2;
    const kegel = o.aus ? { [1]: { h: 0.3, l: 1.9 }, [-1]: { h: 0.45, l: 2.3 } } : { [1]: { h: 0.32, l: 1.6 }, [-1]: { h: 0.32, l: 1.6 } };
    // im Haus nur so weit, wie der Raum vor dem Loch reicht (Flur, Abstellkammer): an drei Stellen entlang der Normale abtasten
    for (const sd of o.aus ? [-1] : [1, -1]) {
      const frei = [-hb * 0.7, 0, hb * 0.7].map(du => {
        const an = d => { const p = pt(um + du, 0, sd * (hd + d)); return plan.raeume.findIndex(rr => rr.polys.some(pg => imPolygon(pg, p[0], p[2]))); }, ri = an(0.3);
        if (ri < 0) return 0.6; let d = 0.3; while (d < kegel[sd].l + 0.4 && an(d + 0.1) === ri) d += 0.1; return d;
      });
      kegel[sd].l = Math.max(0.5, Math.min(kegel[sd].l, Math.min(...frei) - 0.25)); kegel[sd].h = Math.min(kegel[sd].h, kegel[sd].l * 0.22);
    }
    const kegelH = (u, q) => {   // Höhe des Kegels über dem Boden an (u, q), ohne Rauschen
      const sd = q < 0 ? -1 : 1, K = kegel[sd], d = Math.abs(q) - hd; if (d < 0) return 0;
      const du = Math.max(0, Math.abs(u - um) - hb * 0.85), breit = Math.max(0, 1 - du / 0.7), lang = Math.max(0, 1 - d / K.l), pfad = Math.exp(-(((u - um) / 0.5) ** 2));
      return K.h * Math.pow(breit, 1.4) * Math.pow(lang, 1.3) * (1 - 0.7 * pfad);
    };
    const boden = (u, q) => { const p = pt(u, 0, q); return Math.abs(q) > hd + 0.3 && o.aus && q > 0 ? hoehe(p[0], p[2]) : yf; };
    for (const sd of [1, -1]) {
      // 20.12. draußen reicht das Gitter 0,7 m (drinnen 0,25 m) über den Kegel hinaus; die Deckung fällt vom Kern zum Rand rund ab (keine Rechteckecken)
      const K = kegel[sd], draussen = o.aus && sd > 0, ext = draussen ? 0.7 : 0.25, saum = draussen ? 1.25 : 0.6, nu = draussen ? 22 : 16, nq = draussen ? 14 : 10, gp = [];
      const bu = hb * 0.85 + 0.75 + ext, pu = i => um - bu + 2 * bu * i / nu, ql = K.l * 1.02 + ext, pq = j => sd * (hd + 0.01 + ql * j / nq);
      const kern = (u, q) => { const du = Math.max(0, Math.abs(u - um) - (hb * 0.85 + 0.25)), dq = Math.max(0, Math.abs(q) - hd - (K.l - 0.35)); return Math.max(0, Math.min(1, 1 - Math.hypot(du, dq) / saum)); };
      for (let j = 0; j <= nq; j++) for (let i = 0; i <= nu; i++) { const u = pu(i), q = pq(j), rand = i === 0 || i === nu || j === nq, hh = kegelH(u, q); const p = pt(u, 0, q); p[1] = boden(u, q) + (rand ? 0.005 : hh + (hh > 0.02 ? (r() - 0.5) * 0.06 : 0) + 0.008); deck.set(p, rand ? 0 : kern(u, q)); gp.push(p); }
      for (let j = 0; j < nq; j++) for (let i = 0; i < nu; i++) {
        const a = gp[j * (nu + 1) + i], b = gp[j * (nu + 1) + i + 1], c = gp[(j + 1) * (nu + 1) + i + 1], d = gp[(j + 1) * (nu + 1) + i];
        const e1 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], e2 = [d[0] - b[0], d[1] - b[1], d[2] - b[2]]; let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        if (n[1] < 0) n = n.map(x => -x); const l = Math.hypot(...n) || 1;
        viereck(S, a, b, c, d, n.map(x => x / l), [[a[0] * 0.5, a[2] * 0.5], [b[0] * 0.5, b[2] * 0.5], [c[0] * 0.5, c[2] * 0.5], [d[0] * 0.5, d[2] * 0.5]]);
      }
    }
    // lose Brocken auf dem Kegel und darum herum: klobige Bruchstücke (jede Ecke anders), ab und zu ein Mauerstück aus mehreren Steinen; draußen und drinnen
    const brocken = (sd, n, streu = false) => {   // streu (20.12.): kleine Krümel im Saum um den Kegel, die verstreut ins Gras auslaufen
      const K = kegel[sd];
      for (let i = 0; i < n; i++) {
        const u = streu ? um + (r() - 0.5) * 2 * (hb + 1.0) * Math.sqrt(r()) : um + (r() - 0.5) * 2 * (hb + 0.7) * (0.4 + 0.6 * r()), q = sd * (hd + 0.05 + (streu ? K.l * (0.5 + 0.7 * Math.sqrt(r())) + 0.2 * r() : r() * r() * K.l * 1.25)), gross = !streu && r() < 0.08;
        const s = gross ? 0.14 + r() * 0.1 : streu ? 0.012 + r() * r() * 0.04 : 0.03 + r() * r() * 0.11, dreh = r() * Math.PI, kipp = (r() - 0.5) * 0.7, p = pt(u, 0, q);
        const y = boden(u, q) + kegelH(u, q) - s * 0.25, c = Math.cos(dreh), sn = Math.sin(dreh);
        const f = [0, 1, 2, 3, 4, 5, 6, 7].map(() => 0.55 + 0.6 * r()), lang = gross ? 1.3 + r() * 0.6 : 0.7 + r() * 0.6, flach = gross ? 0.45 : 0.6;
        klotz(r() < (streu ? 0.3 : 0.65) ? Z : S, (a, b, cc) => { const g = f[(a > 0 ? 4 : 0) + (b > 0 ? 2 : 0) + (cc > 0 ? 1 : 0)], x = a * s * lang * g, z = cc * s * 0.8 * g, h = b * s * flach * (b > 0 ? g : 1);
          return [p[0] + c * x - sn * z, y + s * flach + h + kipp * x * 0.5, p[2] + sn * x + c * z]; }, gross ? 2 : 0.7);   // kleines UV: ein Stück zeigt einen Stein; Mauerstücke mit Fugen
      }
    };
    if (o.aus) { brocken(1, 140); brocken(1, 110, true); brocken(-1, 190); } else { brocken(1, 90); brocken(-1, 90); }
  }
  return { ziegel: Z.geo(), schutt: S.geo() };
}
