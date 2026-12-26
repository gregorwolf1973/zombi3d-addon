// Häuser aus den Weltdaten: Wände (Putz/Holz/Blech, Verwitterung im Shader), Dächer (Ziegel/Kies, Moos/Schmutz), Holz- und Blechteile, Fenster/Türen/Tore/Läden
// als InstancedMesh. Seit 0.36.0 je Weltkachel (gemeinsam/kacheln.mjs): Netze aus welt/kacheln/h_<i>_<j>.bin, Instanzen aus welt/haeuser_inst.bin (einmal geladen, auch
// für das Nachtlicht). Materialien, Texturen und die kleinen Bausteine (Fensterrahmen …) gibt es nur einmal – kein Neuübersetzen beim Nachladen.
import { TEXTUREN } from './texturordner.mjs';
import { weltSprache } from '../gemeinsam/weltschrift.mjs';
import * as THREE from 'three';
import { ULTRA, TEIL, WAND_RELIEF_FARBE, WAND_RELIEF_NORMAL, WAND_ABNUTZUNG } from './ultra.mjs';
import { schnittAnwenden, dachLochAnwenden } from './innenschnitt.mjs';
import { fensterMaterial, glasEinfach } from './nachtlicht.mjs';
import { uebersetzen } from './vorwaermen.mjs';
import { fensterHaeuser } from '../gemeinsam/nachtlicht.mjs';
import { bandFelder } from '../gemeinsam/fensterband.mjs';
import { raeumePlanen } from '../gemeinsam/gewerberaum.mjs';
import { FENSTER_B, FENSTER_H } from './fensterzimmer.mjs';
import { binLesen, instanzenVon, jeKachel } from '../gemeinsam/binaer.mjs';
import { hole } from './kachelhol.mjs';
import { wandStil, NEU, ALT } from '../gemeinsam/hausstil.mjs';
import { sonderListe } from '../gemeinsam/sonderhaeuser.mjs';
import { INNEN_VOR, torLoch } from '../gemeinsam/garagen.mjs';
import { garagenVerzeichnis } from '../gemeinsam/garagen.mjs';
import { reihenWand } from './reihenwand.mjs';
import { kreuzJeHaus } from '../gemeinsam/fensterkreuz.mjs';
import { graffitiPlaetze } from './graffitiplatz.mjs';
import { daecherFaerben, garagenNetz, garagenAutos, garagenMoebel } from './garagen.mjs';
import { SPAREN, FENSTER_SPAR } from './sparen.mjs';
import { InstanzSicht } from './instanzsicht.mjs';
import { baueSolar } from './solar.mjs';
import { baueDachdinge } from './dachdinge.mjs';
import { Dachschaden, DACH_SD } from './dachschaden.mjs';
import { baueEingang } from './eingang.mjs';
import { baueFassaden } from './fassaden.mjs';
import { krimWand, krimDach } from './krimwand.mjs';
import { AKZENT, laedenAnsetzen } from '../gemeinsam/fassaden.mjs';
import { texturieren, FELD as SP } from './sperrbild.mjs';   // 20.12. P5: Rahmen, Simse, Bretter, Tore, Türen, Garagen
import { SCHNEE, verschneit } from './schnee.mjs';   // 26.12. Wetrowsk
// 20.12. Gregors Putzauswahl: Atlas 3 × 2 (welt/texturen/putz6_c.webp, ambientCG CC0 – zombi3d-quellen/waffen-texturen/werkzeug/atlas_putz6.py):
// 0 F2 PaintedPlaster017, 1 F10 Plaster005, 2 F14 PaintedPlaster008, 3 E53 PaintedPlaster013, 4 E50 PaintedPlaster007, 5 E55 Plaster007. Feld und Farbe je Haus
// wählt gemeinsam/hausstil.mjs (70 % F2, 20 % F10, Rest je 2,5 %); es steht in vStil.w ab Bit 1 (Bit 0 = Klinkerton).
const PUTZ_GLSL = `
vec3 putzT(vec2 g) { float f = mod(floor(vStil.w * 0.5 + 0.01), 8.0);   // Putzfeld je Haus aus gemeinsam/hausstil.mjs (Atlas 3 × 2, oben 0–2, unten 3–5)
  vec2 o = vec2(mod(f, 3.0) / 3.0, f < 2.5 ? 0.5 : 0.0), sk = vec2(0.3253, 0.492);
  return textureGrad(tPutz, o + vec2(0.0027, 0.004) + fract(g) * sk, dFdx(g) * sk, dFdy(g) * sk).rgb; }
`;

const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fbm(vec2 p){ return 0.5*vn(p)+0.3*vn(p*2.1+3.7)+0.2*vn(p*4.3+9.1); }
`;
// 0.99.11 Gregor „Einschusslöcher echter“: ein Loch je Zelle zs (m) mit Anteil `anteil`, Lage gestreut um `streu` (m), Größe 0,6–1,5, ausgefranster Rand.
// Rückgabe: x = abgeplatzter Rand, y = Krater, z = Kern (schwarz), w = Höhe im Loch (−1 unten … 1 oben, für Licht von oben)
const EINSCHUSS_GLSL = `
vec4 einschussL(vec2 q, vec2 zs, vec2 streu, float anteil, float s0){
  vec2 id = floor(q / zs), f = (fract(q / zs) - 0.5) * zs;
  float a = fract(sin(dot(id + s0, vec2(127.1, 311.7))) * 43758.5453), b = fract(sin(dot(id + s0, vec2(269.5, 183.3))) * 43758.5453);
  if (fract(a * 13.7 + b * 5.3) < 1.0 - anteil) return vec4(0.0);
  vec2 o = f - (vec2(a, b) - 0.5) * streu; float l = max(length(o), 1e-4), w = atan(o.y, o.x);
  float r = l / (0.6 + 0.9 * fract(a * 7.1 + b * 3.3)) * (1.0 + 0.12 * sin(w * 3.0 + a * 20.0) + 0.1 * sin(w * 7.0 + b * 30.0) + 0.07 * sin(w * 13.0 + a * b * 50.0));
  return vec4(smoothstep(0.085, 0.06, r), smoothstep(0.05, 0.034, r), smoothstep(0.022, 0.015, r), o.y / l);
}`;

// inst: binLesen(welt/haeuser_inst.bin); ohneTuer(x, z): Haustür-Instanz weglassen (begehbare Häuser haben ein eigenes, drehbares Türblatt)
// 0.99.61 innenAn(x, z): Punkt liegt in einem begehbaren Haus; oeffnungen(x, z, r): Haustüren/Zugänge der Innenpläne um (x, z) ({ x, z, art?, b?, y0?, y1? })
// weg: Grundrisse, deren Häuser nicht gezeichnet werden (13.12. Rampenhäuschen über der Tiefgarage, gemeinsam/tiefgarage.mjs)
// 18.12. Bretter vor einer Tür (P Fußpunkt Mitte, Q Drehung, b/h Maße der Öffnung, i Saat): 2 im Kreuz oder 3 quer, leicht schief, je Brett eigener Holzton
const _bm = new THREE.Matrix4(), _bp = new THREE.Vector3(), _bq = new THREE.Quaternion(), _bs = new THREE.Vector3(), _bz = new THREE.Vector3(0, 0, 1), _bd = new THREE.Quaternion();
const brettZufall = (i, q) => { const v = Math.sin(i * 12.9898 + q * 78.233) * 43758.5453; return v - Math.floor(v); };
export function brettVorTuer(aus, P, Q, b, h, i) {
  const z = q => brettZufall(i, q), dick = 0.025, vor = 0.016, kreuz = z(1) < 0.45;   // vor: vor der Wandfläche, auf Rahmen und Mauer genagelt
  const brett = (cx, cy, laenge, breite, winkel, q) => {
    _bd.setFromAxisAngle(_bz, winkel); _bq.copy(Q).multiply(_bd);
    _bp.set(cx, cy, vor).applyQuaternion(Q).add(P); _bs.set(laenge, breite, dick);
    const hell = 0.75 + 0.35 * z(q), c = new THREE.Color().setRGB(0.55 * hell, 0.42 * hell, 0.28 * hell, THREE.SRGBColorSpace);
    aus.push([_bm.compose(_bp, _bq, _bs).clone(), c]);
  };
  if (kreuz) { const w = b + 0.12, hh = h * 0.78, L = Math.hypot(w, hh), a = Math.atan2(hh, w); brett(0, h * 0.5, L, 0.16, a, 2); brett(0, h * 0.5, L, 0.16, -a, 3); }
  else for (const [k, y] of [[0, 0.3], [1, 0.55], [2, 0.82]]) brett((z(4 + k) - 0.5) * 0.08, h * y + (z(7 + k) - 0.5) * 0.1, b + 0.22, 0.15 + 0.04 * z(10 + k), (z(13 + k) - 0.5) * 0.16, 16 + k);
}
export function baueHaeuser({ scene, renderer, basis = 'welt/', inst, ohneTuer = null, grund = null, info = null, innenAn = null, oeffnungen = null, weg = null, regeln = null, dachDa = null, laeden = [], gelaende = null }) {
  const sonder = sonderListe(grund, info);   // 13.12. Feuerwehr, Rathaus, Klinkerhäuser mit festem Stil
  const reihen = reihenWand(grund, info);   // 13.12. Reihenhäuser: je Einheit eigener Putzton, Tür/Läden, Fuge (client/reihenwand.mjs)
  const garagen = grund && info ? garagenVerzeichnis(grund, info) : null;   // 0.63.0 Dächer und offene Tore
  const lader = new THREE.TextureLoader();
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const tex = (url, srgb = true) => {
    const t = lader.load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(8, maxAniso);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  // 23.12. Putz und Graffiti liegen nur im Ordner welt/ und gelten für alle Karten: mit `basis` fehlten sie in Königsdorf, und die verputzten Häuser waren schwarz
  const T = { putz: tex(`welt/texturen/putz6_c${TEIL.wand ? '' : '_k'}.webp`), graffiti: tex(`welt/texturen/graffiti${weltSprache() === 'ru' ? '_ru' : ''}.webp`),   // 20.12. P5: vier Putze (putzT unten)
    holz: tex(TEXTUREN + 'holz_c.jpg'), blech: tex(TEXTUREN + 'blech_c.jpg'), kies: tex(TEXTUREN + 'kies_c.jpg'),
    dach: tex(TEXTUREN + 'dach_c.jpg'), dachN: tex(TEXTUREN + 'dach_n.jpg', false), blechN: tex(TEXTUREN + 'blech_n.jpg', false) };

  // ---- Himmel-Umgebung für spiegelndes Glas
  const pm = new THREE.PMREMGenerator(renderer);
  const sk = new THREE.Scene();
  { const g = new THREE.SphereGeometry(50, 24, 16), c = [], p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 50;
      const col = y > 0 ? new THREE.Color(0.55, 0.72, 1.0).lerp(new THREE.Color(1.0, 0.98, 0.95), Math.pow(1 - y, 2.5)) : new THREE.Color(0.30, 0.28, 0.24).lerp(new THREE.Color(0.8, 0.8, 0.78), 1 + y * 2 > 1 ? 1 : 1 + y * 2);
      c.push(col.r, col.g, col.b); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    sk.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); }
  const envMap = pm.fromScene(sk, 0.04).texture;

  const srgbVertex = sh => { sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = pow(vColor.rgb, vec3(2.2));'); };
  const netzArten = [];   // [Name im Binärformat, Material, hat wm-Attribut]

  // 0.76.0 Kriegskarte (client/kriegsschaden.mjs): Textur über das Kampfgebiet, R = Ruß je Haus (0 heil … 1 ausgebrannt), G = Dach (0 heil, ~0,5 Loch, 1 eingestürzt);
  // uKriegA = (x0, z0, 1/Breite, 1/Tiefe) in m. Ohne Krieg ein schwarzes Pixel.
  const kriegU = { tKrieg: { value: new THREE.DataTexture(new Uint8Array(4), 1, 1) }, uKriegA: { value: new THREE.Vector4(0, 0, 0, 0) }, uKriegY: { value: 0 } }; kriegU.tKrieg.value.needsUpdate = true;   // uKriegY: Bezugshöhe der Traufenhöhe in B/A (16 Bit, 1 cm)
  // ---- Wand
  const hausFarben = new Map();   // Haus-Nummer → längste Wand { ton: linear [r, g, b], alter, holz, klinker, rot }
  const KRIM = weltSprache() === 'ru';   // 25.12. LVL3 Kertsch: alte, bunte Häuser (client/krimwand.mjs)
  const wandMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  wandMat.onBeforeCompile = sh => {
    srgbVertex(sh);
    sh.uniforms.tPutz = { value: T.putz }; sh.uniforms.tGraffiti = { value: T.graffiti }; sh.uniforms.tHolz = { value: T.holz }; sh.uniforms.tBlech = { value: T.blech }; Object.assign(sh.uniforms, kriegU); sh.uniforms.tReihe = { value: reihen?.tex ?? new THREE.DataTexture(new Float32Array(12), 3, 1, THREE.RGBAFormat, THREE.FloatType) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRh; varying float vRh; attribute float aFa; varying float vFa; attribute vec4 wm; attribute vec4 aStil; varying vec4 vWm; varying vec2 vWUv; varying vec4 vStil; varying vec2 vKw; attribute vec4 aGraf; varying vec4 vGraf;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWm = wm; vRh = aRh; vFa = aFa; vWUv = uv; vStil = aStil; vGraf = aGraf; vKw = (modelMatrix * vec4(position, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vGraf; varying float vRh; varying float vFa; uniform sampler2D tReihe; varying vec4 vWm; varying vec2 vWUv; varying vec4 vStil; varying vec2 vKw; uniform sampler2D tKrieg; uniform vec4 uKriegA; uniform sampler2D tPutz; uniform sampler2D tHolz; uniform sampler2D tBlech; uniform sampler2D tGraffiti;\n' + PUTZ_GLSL + '' + NOISE + EINSCHUSS_GLSL)
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float mt = mod(vWm.w, 10.0); float rev = step(9.5, vWm.w);
        float u = vWUv.x, v = vWUv.y;
        float gz = step(2.5, mt) * step(vWm.z - 0.04, v);
        float isWood = clamp(step(0.5, mt) * step(mt, 1.5) + gz, 0.0, 1.0);
        float isMetal = step(1.5, mt) * step(mt, 2.5);
        float plaster = 1.0 - clamp(isWood + isMetal, 0.0, 1.0);
        vec3 base = diffuseColor.rgb;
        // 13.12. Reihenhäuser (gemeinsam/reihenhaus.mjs): je Einheit eigener Putzton, Holz im OG, dunkle Fuge zwischen den Einheiten an Vorder- und Rückseite
        float rhId = floor(vRh + 0.5), fuge = 0.0, fugeSchatten = 1.0, holzE = vStil.y;
        if (rhId > 0.5 && plaster > 0.5) {
          int hi = int(rhId) - 1, tx = (hi % 170) * 3, ty = hi / 170;
          vec4 t0 = texelFetch(tReihe, ivec2(tx, ty), 0), t1 = texelFetch(tReihe, ivec2(tx + 1, ty), 0), t2 = texelFetch(tReihe, ivec2(tx + 2, ty), 0);
          vec2 dd = vKw - t0.xy; float aa = dot(dd, t0.zw) + 0.5 * t1.x, bb = dd.x * t0.w - dd.y * t0.z;
          float wE = t1.x / t1.z, kE = clamp(floor(aa / wE), 0.0, t1.z - 1.0), sh = mod(kE, 6.0);
          float pk = kE < 5.5 ? t2.x : t2.y, tz = sh < 0.5 ? 1.0 : sh < 1.5 ? 16.0 : sh < 2.5 ? 256.0 : sh < 3.5 ? 4096.0 : sh < 4.5 ? 65536.0 : 1048576.0;
          float code = mod(floor(pk / tz), 16.0), pi = mod(code, 8.0);
          vec3 pal = pi < 0.5 ? vec3(0.93, 0.92, 0.88) : pi < 1.5 ? vec3(0.89, 0.84, 0.70) : pi < 2.5 ? vec3(0.92, 0.85, 0.56) : pi < 3.5 ? vec3(0.89, 0.74, 0.70) : pi < 4.5 ? vec3(0.76, 0.76, 0.74) : pi < 5.5 ? vec3(0.69, 0.75, 0.62) : pi < 6.5 ? vec3(0.91, 0.75, 0.58) : vec3(0.72, 0.77, 0.81);
          base = pow(pal, vec3(2.2)) * 1.3 * (1.0 + 0.1 * (h21(vec2(rhId, kE)) - 0.5)); holzE = code > 7.5 ? 1.0 : 0.0;
          float jj = floor(aa / wE + 0.5), dj = abs(aa - jj * wE), gueltig = (jj > 0.5 && jj < t1.z - 0.5) || (jj < 0.5 && mod(t1.w, 2.0) > 0.5) || (jj > t1.z - 0.5 && t1.w > 1.5) ? 1.0 : 0.0;
          float fass = step(0.5 * t1.y - 0.45, abs(bb)) * step(-0.2, aa) * step(aa, t1.x + 0.2);
          fuge = gueltig * fass * (1.0 - smoothstep(0.025, 0.04, dj)) * (1.0 - 0.7 * clamp(fwidth(u) * 22.0 - 0.4, 0.0, 1.0));
          fugeSchatten = 1.0 - gueltig * fass * 0.2 * (1.0 - smoothstep(0.03, 0.22, dj));
        }
        base = mix(base, vec3(0.30, 0.19, 0.10), gz);
        float nS = vn(vec2(u, v) * 17.0), nM = fbm(vec2(u, v) * 2.2);
        vec3 texP = putzT(vWUv * 0.5).rgb * 2.0;
        vec3 texH = texture2D(tHolz, mix(vWUv, vWUv.yx, gz) * 0.7).rgb * 2.0;
        vec3 texB = texture2D(tBlech, vWUv.yx * 0.9).rgb * 2.0;
        // 0.57.0 Zustand und Stil je Haus (gemeinsam/hausstil.mjs): vStil = Zustand 0 alt … 2 neu, Holz ab Obergeschoss, Klinker 1 Sockel / 2 ganz, Klinkerton
        float alter = floor(vStil.x + 0.5), neu = step(1.5, alter);
        float spuren = alter < 0.5 ? 1.0 : (neu > 0.5 ? 0.0 : 0.35);
        float og = step(0.5, holzE) * step(2.85, v) * plaster;
        float kl = plaster * (step(1.5, vStil.z) + step(0.5, vStil.z) * step(vStil.z, 1.5) * step(v, 0.95));
        float weit = clamp(fwidth(u) * 22.0 + fwidth(v) * 22.0 - 0.4, 0.0, 1.0);   // fern: Fugen weich verschwinden lassen (kein Flimmern)
        if (og > 0.5) {
          base = alter < 0.5 ? vec3(0.13, 0.085, 0.05) : vec3(0.27, 0.14, 0.065); isWood = 1.0; plaster = 0.0; texH = texture2D(tHolz, vWUv.yx * 0.7).rgb * 2.0;
          float brett = smoothstep(0.0, 0.09, fract(v / 0.17)); base *= mix(0.45 + 0.55 * brett, 0.95, weit);
        }
        if (kl > 0.5) {
          float reihe = floor(v / 0.085), bx = u / 0.25 + 0.5 * mod(reihe, 2.0);
          float stein = smoothstep(0.0, 0.14, fract(v / 0.085)) * smoothstep(0.0, 0.05, fract(bx));
          vec3 ton = mod(vStil.w + 0.01, 2.0) > 0.5 ? vec3(0.47, 0.29, 0.13) : vec3(0.38, 0.1, 0.06);
          vec3 ziegel = ton * (0.78 + 0.44 * h21(vec2(floor(bx), reihe)));
          base = mix(mix(vec3(0.42, 0.40, 0.36), ziegel, stein), ton * 0.9 + 0.05, weit); plaster = 0.0; texP = mix(vec3(1.0), texP, 0.4);
        }
        vec3 tex = mix(mix(texP, texH, isWood), texB, isMetal);
        tex = mix(tex, mix(vec3(1.0), tex, 0.35), neu * (1.0 - isWood));
        vec3 c = base * tex * mix(0.92 + 0.16 * nS, 1.0, neu) * mix(1.22, 1.14, neu);
        float sock = 1.0 - smoothstep(0.46, 0.54, v + (nS - 0.5) * 0.05 * (1.0 - neu));
        c = mix(c, mix(c * 0.42, vec3(0.075, 0.08, 0.085), neu), sock * (0.25 + 0.75 * plaster) * (1.0 - step(0.5, kl)));
        float sp = 1.0 - smoothstep(0.5, 1.5, v + (nM - 0.5) * 1.0);
        c = mix(c, c * vec3(0.45, 0.41, 0.36), sp * 0.7 * spuren);
        float top = vWm.z - v, hallRel = 0.0;
        // 16.12. Hallen (gemeinsam/fassaden.mjs hallenWert): 1 Trapezblech, 2 Betonplatten, 3 Paneele; Zehner = Farbe des Attikabands
        float fa = floor(vFa + 0.5), fArt = mod(fa, 10.0);
        if (fArt > 0.5 && rev < 0.5 && gz < 0.5 && kl < 0.5 && og < 0.5) {
          vec3 ton = diffuseColor.rgb * 1.12; float su = u - vWm.x, fu = fwidth(u) + 1e-4, fv = fwidth(v) + 1e-4, sockel = step(v, 0.6);
          if (fArt < 1.5) {   // Trapezblech: Obergurt, Flanke im Schatten, Untergurt, Flanke im Licht
            float p = fract(su / 0.33), kante = min(fu / 0.33 * 1.5, 0.4), l = smoothstep(0.42 - kante, 0.42 + kante, p) * (1.0 - smoothstep(0.54 - kante, 0.54 + kante, p)), h = smoothstep(0.88 - kante, 0.88 + kante, p), t = smoothstep(0.5, 0.56, p) * (1.0 - smoothstep(0.86, 0.92, p)), fern = clamp(fu / 0.33 * 2.4 - 0.5, 0.0, 1.0);
            c = ton * mix((1.0 - 0.42 * l + 0.16 * h - 0.13 * t), 0.9, fern) * (0.95 + 0.1 * nM);
            float stoss = 1.0 - smoothstep(0.012, 0.012 + fv * 1.5, abs(mod(v - 0.6, 5.2) - 0.02)); c *= 1.0 - 0.35 * stoss * (1.0 - fern);
            hallRel = 0.035 * (1.0 - smoothstep(0.42, 0.54, p) + smoothstep(0.88, 1.0, p)) * (1.0 - fern);
          } else if (fArt < 2.5) {   // Betonfertigteile 5,0 × 2,5 m mit Fuge, Poren und Ankerlöchern
            vec2 q = vec2(su / 5.0, v / 2.5), id = floor(q), f = fract(q) * vec2(5.0, 2.5), r = min(f, vec2(5.0, 2.5) - f);
            float fuge2 = max(1.0 - smoothstep(0.012, 0.018 + fu * 1.5, r.x), 1.0 - smoothstep(0.012, 0.018 + fv * 1.5, r.y)), fase = 1.0 - smoothstep(0.02, 0.07, min(r.x, r.y));
            vec2 an = abs(f - vec2(2.5, 1.25)) - vec2(1.9, 0.75); float anker = 1.0 - smoothstep(0.03, 0.03 + fu * 1.5, length(an));
            c = mix(vec3(0.36, 0.355, 0.335), ton, 0.3) * (0.88 + 0.24 * h21(id + 3.1)) * (0.86 + 0.28 * fbm(vec2(u, v) * 0.8 + 5.0)) * (0.93 + 0.14 * nS) * texP;
            c *= 1.0 - 0.3 * smoothstep(0.55, 0.85, vn(vec2(u * 2.6, v * 0.22) + 9.0)) * exp(-(2.5 - f.y) * 0.8);
            c *= (1.0 - 0.12 * fase) * (1.0 - 0.45 * anker); c = mix(c, vec3(0.05), fuge2 * 0.85); hallRel = -0.012 * max(fuge2, anker); sockel = 0.0;
          } else {   // Paneele: waagerechte Elemente 1,0 m mit feinen Sicken, senkrechte Stöße alle 6 m
            float fy = fract(v - 0.6), fern = clamp(fv * 9.0 - 0.5, 0.0, 1.0), nut = (1.0 - smoothstep(0.016, 0.02 + fv * 1.5, min(fy, 1.0 - fy))), sicke = 0.5 + 0.5 * sin(fy * 125.6), sx = mod(su, 6.0), st2 = 1.0 - smoothstep(0.02, 0.026 + fu * 1.5, min(sx, 6.0 - sx));
            c = ton * (0.97 + 0.05 * sicke * (1.0 - fern)) * (0.96 + 0.08 * h21(vec2(floor(v - 0.6), floor(su / 6.0)))) * (0.96 + 0.08 * nM); c *= 1.0 - 0.55 * nut; c = mix(c, c * 0.62, st2);
            hallRel = -0.008 * nut + 0.001 * sicke * (1.0 - fern);
          }
          if (fArt < 1.5 || fArt > 2.5) c = mix(c, vec3(0.27, 0.265, 0.25) * (0.85 + 0.3 * nM) * (0.9 + 0.2 * nS), sockel);   // Betonsockel
          c = mix(c, c * vec3(0.6, 0.56, 0.5), (1.0 - smoothstep(0.1, 1.3, v + (nM - 0.5) * 1.2)) * 0.6);   // Spritzwasser
          float ak = floor(fa / 10.0); vec3 akz = ak < 0.5 ? AKZ0 : ak < 1.5 ? AKZ1 : ak < 2.5 ? AKZ2 : ak < 3.5 ? AKZ3 : AKZ4;
          if (top > -0.02 && top < 0.62) { float sp2 = fract(su / 0.33); c = akz * (0.95 + 0.1 * nM) * (top > 0.55 ? 0.6 : 1.0); hallRel = 0.02; }   // Attikaband
        }
        float stz = smoothstep(0.55, 0.85, vn(vec2(u * 3.5, v * 0.35) + 4.0)) * (1.0 - smoothstep(0.0, 3.0, top)) * step(0.0, top);
        c *= 1.0 - 0.3 * stz * spuren;
        c *= mix(1.0, 0.9 + 0.2 * nM, 0.15 + 0.85 * spuren);
        float du = max(min(u - vWm.x, vWm.y - u), 0.0);
        float ao = 1.0 - 0.32 * exp(-du * 1.6);
        ao *= 1.0 - 0.16 * exp(-max(top, 0.0) * 1.6) * step(0.0, top);
        c *= ao * mix(1.0, 0.55, rev);
        c = mix(c * fugeSchatten, vec3(0.012), fuge * 0.85);
        // 20.12. P5 Graffiti (welt/texturen/graffiti.webp, selbst erzeugt mit OFL-Schriften, zombi3d-quellen/graffiti/graffiti.py, 4 × 4 Felder): Platz je Wand aus
        // client/graffitiplatz.mjs (vGraf = u0, Breite, v0, Feld + 2) – immer ganz auf der Wand und frei von Fenstern und Türen; Ruß und Einschläge liegen darüber
        if (vGraf.w > 1.5 && rev < 0.5) { float gx = (u - vGraf.x) / vGraf.y, gy = (v - vGraf.z) / (vGraf.y * 0.5);
          if (gx > 0.0 && gx < 1.0 && gy > 0.0 && gy < 1.0) { float fi = vGraf.w - 2.0;
            vec4 gf = texture2D(tGraffiti, vec2((mod(fi, 4.0) + gx) / 4.0, 1.0 - (floor(fi / 4.0) + 1.0 - gy) / 4.0));
            c = mix(c, gf.rgb * mix(1.0, 0.75, spuren), gf.a * 0.92); } }
        // 0.76.0 Ruß (Kriegskarte): Fahnen steigen aus der Wand auf, ausgebrannte Häuser fast ganz schwarz
        vec2 kuv = (vKw - uKriegA.xy) * uKriegA.zw;
        float russ = uKriegA.z > 0.0 && kuv.x > 0.0 && kuv.x < 1.0 && kuv.y > 0.0 && kuv.y < 1.0 ? texture2D(tKrieg, kuv).r : 0.0;
        float russV = v;
        ${TEIL.wand && !KRIM ? WAND_ABNUTZUNG : ''}
        if (russ > 0.02) {
          float fahne = smoothstep(0.3, 0.7, fbm(vec2(u * 0.9, v * 0.22) + vec2(7.3, 1.1)) + (russV - 2.0) * 0.06);
          float brand = smoothstep(0.55, 0.85, vn(vec2(u * 0.45, v * 0.3) + 11.0));
          float s = clamp(russ * (0.25 + 0.75 * max(fahne, brand * step(0.6, russ))), 0.0, 1.0);
          if (russ > 0.8) s = max(s, 0.35 + 0.25 * nM + 0.3 * smoothstep(0.0, 2.5, v - vWm.z + 3.0));   // ausgebrannt: fleckig grau-schwarz, oben am dunkelsten
          c = mix(c, vec3(0.032, 0.028, 0.026) * (0.6 + 0.8 * nS), s * 0.95);
        }
        // 0.97 Einschusslöcher (Garagen und Häuser im Kampfgebiet); 0.99.11 echter: verschieden groß, ausgefranst, Krater mit Licht von oben,
        // teils Ziegel darunter, dazu MG-Garben als Reihen (einzelne 4-m-Stücke in manchen 0,9-m-Bändern)
        if (russ > 0.2) {
          float an = smoothstep(0.55, 0.75, vn(vec2(u, v) * 0.35 + 21.0)) * smoothstep(0.2, 0.5, russ);
          vec4 L = einschussL(vec2(u, v), vec2(0.53), vec2(0.28), 0.17, 0.0);
          float reihe = step(0.8, fract(sin(floor(v / 0.9) * 91.7 + floor(u / 4.0) * 17.3) * 4375.5));
          if (reihe > 0.0) { vec4 L2 = einschussL(vec2(u, v), vec2(0.3, 0.9), vec2(0.2, 0.06), 0.75, 7.0); if (L2.x > L.x) L = L2; }
          float ziegelig = step(0.5, vn(vec2(u, v) * 0.25 + 33.0));
          vec3 krater = mix(vec3(0.2, 0.19, 0.18), vec3(0.4, 0.19, 0.13), ziegelig) * (0.8 + 0.4 * nS);
          c = mix(c, c * 1.4 + 0.06, L.x * an * 0.8);
          c = mix(c, krater * (0.75 - 0.35 * L.w), L.y * an);
          c = mix(c, vec3(0.012), L.z * an);
        }
        ${TEIL.wand ? WAND_RELIEF_FARBE + ' if (fArt > 0.5) wRel = hallRel;' + (KRIM ? '' : ' wRel -= 0.022 * abPutz + 0.004 * abRand;') : ''}
        diffuseColor.rgb = c;
      }`.replace(/AKZ(\d)/g, (_, i) => `vec3(${AKZENT[i].map(v => ((v / 255) ** 2.2).toFixed(4)).join(', ')})`).replace(/^[^]*$/, KRIM ? krimWand : '$&'));
    if (TEIL.wand) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nfloat wRel = 0.0, blechU = 0.0;').replace('#include <normal_fragment_maps>', WAND_RELIEF_NORMAL).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.42, blechU);');   // 15.12.
  };
  wandMat.customProgramCacheKey0 = () => 'hauswand';   // 0.76.2 eigener Programmschlüssel: sonst teilen gleich gebaute Materialien (Innenwände, Türen) das Programm samt Kriegskarte
  schnittAnwenden(wandMat, true);
  netzArten.push(['wand', wandMat, true]);

  // ---- Dach (Ziegel getönt per Luftbildfarbe) und flaches Dach (Kies)
  const blotch = `
        vec2 wp = vRW.xz;
        float m1 = fbm(wp * 0.9 + vRW.y * 0.3); float moss = smoothstep(0.60, 0.78, m1);
        float dirt = smoothstep(0.52, 0.82, fbm(wp * 0.35 + 11.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.09, 0.035), moss * MOSS);
        diffuseColor.rgb *= 1.0 - 0.32 * dirt;`;
  const dachShader = (moos, krim = false) => sh => {
    srgbVertex(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vRW = (modelMatrix * vec4(position, 1.0)).xyz;');
    Object.assign(sh.uniforms, kriegU);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW; uniform sampler2D tKrieg; uniform vec4 uKriegA;\n' + NOISE + DACH_SD)
      .replace('#include <color_fragment>', '#include <color_fragment>\n{' + DACH_KRIEG + blotch.replace('MOSS', krim ? '0.12' : moos) + '}'); if (krim) sh.fragmentShader = krimDach(sh.fragmentShader);
  };
  // Kriegskarte G: Abstand zum Rand des Dachschadens (client/dachschaden.mjs). Die Kante folgt den Ziegeln: einzelne fehlen schon davor oder hängen noch darüber, der Rand ist verkohlt
  const DACH_KRIEG = `
        float sd = dachSd(vRW.xz);
        if (sd > -1.6) { sd += (h21(floor(vMapUv * vec2(4.3, 3.8)) + 0.5) - 0.5) * 0.5; if (sd > 0.0) discard; diffuseColor.rgb *= mix(1.0, 0.22, smoothstep(-1.4, 0.0, sd)); }`;
  const dachMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: T.dach, normalMap: T.dachN, roughness: 0.85, color: new THREE.Color(2.0, 2.0, 2.0) });
  T.dach.repeat.set(1 / 1.3, 1 / 1.3); T.dachN.repeat.set(1 / 1.3, 1 / 1.3); dachMat.normalScale.set(1.2, 1.2);
  dachMat.onBeforeCompile = dachShader('0.6', KRIM); dachMat.customProgramCacheKey0 = () => 'dach06';
  schnittAnwenden(dachMat); dachLochAnwenden(dachMat);   // 0.99.152 Dachlöcher der Hallen (client/hallenschaden.mjs)
  netzArten.push(['dach', dachMat]);
  const kiesMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: T.kies, roughness: 0.95, color: new THREE.Color(2.0, 2.0, 2.0) });
  T.kies.repeat.set(1 / 1.0, 1 / 1.0);
  kiesMat.onBeforeCompile = dachShader('0.12'); kiesMat.customProgramCacheKey0 = () => 'dach012';
  schnittAnwenden(kiesMat); dachLochAnwenden(kiesMat);
  netzArten.push(['flach', kiesMat]);

  // ---- Holz (Stirnbrett, Untersicht, Balkon, Vordach) und Blech (Rinne, Attika)
  const holzMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: T.holz, roughness: 0.8, color: new THREE.Color(2.0, 2.0, 2.0) });
  // 0.97 Gregor: „da fliegt ein 4-Eck“ – bei weggerissenem Dach blieben Stirnbrett, Untersicht und Dachrinne (Holz/Blech) als schwebender Rahmen stehen: dort ab Traufhöhe weglassen
  const traufeWeg = (versatz = 0.7, srgb = true) => sh => {
    if (srgb) srgbVertex(sh); Object.assign(sh.uniforms, kriegU);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vRW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRW; uniform sampler2D tKrieg; uniform vec4 uKriegA; uniform float uKriegY;' + DACH_SD)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 kuv = (vRW.xz - uKriegA.xy) * uKriegA.zw;
          if (uKriegA.z > 0.0 && kuv.x > 0.0 && kuv.x < 1.0 && kuv.y > 0.0 && kuv.y < 1.0) { vec4 k = texture2D(tKrieg, kuv);
            if (k.g > 0.3 && vRW.y > uKriegY + (floor(k.b * 255.0 + 0.5) * 256.0 + floor(k.a * 255.0 + 0.5)) * 0.01 - ${versatz.toFixed(2)} && dachSd(vRW.xz) > 0.0) discard; } }`);
  };
  holzMat.onBeforeCompile = traufeWeg(); holzMat.customProgramCacheKey0 = () => 'traufeweg';
  schnittAnwenden(holzMat, true);
  netzArten.push(['holz', holzMat]);
  const blechMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: T.blech, normalMap: T.blechN, roughness: 0.5, metalness: 0.4, envMap, envMapIntensity: 0.8, color: new THREE.Color(2.0, 2.0, 2.0) });
  blechMat.onBeforeCompile = traufeWeg(); blechMat.customProgramCacheKey0 = () => 'traufeweg';
  if (ULTRA) {   // 16.12. Dachkante und Rinne in Zinkgrau statt im Wandton: die Häuser bekommen oben einen Abschluss
    const alt = blechMat.onBeforeCompile; blechMat.envMap = null; blechMat.customProgramCacheKey0 = () => 'traufeweg-u';
    blechMat.onBeforeCompile = (sh, r) => { alt.call(blechMat, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.135, 0.14, 0.145) * (0.6 + dot(diffuseColor.rgb, vec3(0.5))), 0.85);'); };
  }
  schnittAnwenden(blechMat, true);
  netzArten.push(['metall', blechMat]);

  // ---- kleine Geometrie-Bausteine (Einheit Meter, Ursprung unten Mitte, Wandfläche z = 0, außen +z)
  // 13.12. (Gregor): Wer ganz nah ans Fenster geht, will hinaussehen – Kreuzstock und Sprossen werden unter ~1,6 m Abstand zur Kamera gerastert durchsichtig, unter 1 m ganz
  function kreuzAusblenden(mat) {
    const alt = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh, r) => {
      alt?.call(mat, sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKreuz; varying float vKreuz;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vKreuz = aKreuz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vKreuz;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (vKreuz > 0.5) { float sichtbar = smoothstep(1.0, 1.6, distance(vSW, cameraPosition)); float b = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (sichtbar < b) discard; }`);
    };
    const key = mat.customProgramCacheKey?.bind(mat);
    mat.customProgramCacheKey = () => (key ? key() : '') + '|kreuz';
  }
  class GB {
    constructor() { this.p = []; this.n = []; this.c = []; }
    q(a, b, c, d, n, col) { for (const k of [a, b, c, a, c, d]) { this.p.push(...k); this.n.push(...n); this.c.push(...col); } }
    box(x0, x1, y0, y1, z0, z1, col = [1, 1, 1], f = 'fblrtu') {
      if (f.includes('f')) this.q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], col);
      if (f.includes('k')) this.q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], col);
      if (f.includes('l')) this.q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], col);
      if (f.includes('r')) this.q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], col);
      if (f.includes('t')) this.q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], col);
      if (f.includes('u')) this.q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], col);
      return this;
    }
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); return g;
    }
  }
  const W0 = FENSTER_B, H0 = FENSTER_H;
  const fensterGeoBauen = kreuz => {   // Rahmen (+ Kreuzstock + Sprossen), Glas ~0,15 m hinter der Wandfläche
    const g = new GB(), a = -W0 / 2, b = W0 / 2, ft = 0.06, z0 = -0.17, z1 = -0.08;
    g.box(a, a + ft, 0, H0, z0, z1, undefined, 'fr'); g.box(b - ft, b, 0, H0, z0, z1, undefined, 'fl');
    g.box(a + ft, b - ft, 0, ft, z0, z1, undefined, 'ft'); g.box(a + ft, b - ft, H0 - ft, H0, z0, z1, undefined, 'fu');
    const nA = g.p.length / 3, mitKreuz = geo => { const k = new Float32Array(geo.attributes.position.count); k.fill(1, nA); geo.setAttribute('aKreuz', new THREE.BufferAttribute(k, 1)); return geo; };   // 13.12. aKreuz = 1: Kreuzstock/Sprossen (blenden ganz nah aus, kreuzAusblenden)
    if (!kreuz) return mitKreuz(g.build());
    g.box(-0.025, 0.025, ft, H0 - ft, z0, z1, undefined, 'flr');
    g.box(a + ft, b - ft, H0 * 0.66 - 0.025, H0 * 0.66 + 0.025, z0, z1, undefined, 'ftu');
    for (const sx of [-0.28, 0.28]) g.box(sx - 0.009, sx + 0.009, ft, H0 * 0.66 - 0.025, z1 - 0.01, z1 + 0.004, [0.9, 0.9, 0.9], 'f');
    g.box(a + ft, -0.025, H0 * 0.33 - 0.009, H0 * 0.33 + 0.009, z1 - 0.01, z1 + 0.004, [0.9, 0.9, 0.9], 'f');
    g.box(0.025, b - ft, H0 * 0.33 - 0.009, H0 * 0.33 + 0.009, z1 - 0.01, z1 + 0.004, [0.9, 0.9, 0.9], 'f');
    return mitKreuz(g.build());
  };
  const fensterGeo = fensterGeoBauen(true), fensterGeoOhne = fensterGeoBauen(false);   // Paket 3 (Gregor 7.12.): bei 70 % der Häuser ohne Kreuz (kreuzVon)
  const glasGeo = new THREE.PlaneGeometry(W0 - 0.1, H0 - 0.1).translate(0, H0 / 2, -0.12);
  const sillGeo = new GB().box(-0.5, 0.5, -0.045, 0.0, -0.03, 0.13).build();
  // 17.12. Fensterladen: Rahmen, Lamellen und Beschläge als Bild auf einem 4 cm dicken Brett, dahinter eine dunkle Kante als Schattenfuge zur Wand
  const ladenGeo = (() => {
    const g = new GB(), w = 0.54, h = 1.45, uv = []; g.box(-w / 2, w / 2, 0, h, 0.012, 0.052, [1, 1, 1], 'frltu'); g.box(-w / 2 - 0.012, w / 2 + 0.012, -0.018, h + 0.006, 0.002, 0.005, [0.16, 0.16, 0.16], 'f');
    for (let i = 0; i < g.p.length; i += 3) { const vorn = g.n[i + 2] > 0.5 && i < 18; uv.push(vorn ? (g.p[i] / w + 0.5) : 0.02, vorn ? g.p[i + 1] / h : 0.02); }   // Kanten: Farbe des Rahmens
    const b = g.build(); b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return b;
  })();
  const ladenBild = (() => {
    const c = document.createElement('canvas'), W = 128, H = 320; c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#ececec'; x.fillRect(0, 0, W, H);
    let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(0,0,0,${0.07 * r()})`; x.fillRect(r() * W, r() * H, 1.5, 20 + r() * 60); }   // Maserung
    for (const [y0, y1] of [[18, 150], [170, 302]]) {
      x.fillStyle = '#3c3c3c'; x.fillRect(16, y0, W - 32, y1 - y0);
      for (let y = y0 + 1; y < y1 - 4; y += 11) { const v = x.createLinearGradient(0, y, 0, y + 11); v.addColorStop(0, '#ffffff'); v.addColorStop(0.45, '#d8d8d8'); v.addColorStop(0.72, '#9a9a9a'); v.addColorStop(0.8, '#333333'); v.addColorStop(1, '#222222'); x.fillStyle = v; x.fillRect(18, y, W - 36, 11); }
      x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 2; x.strokeRect(16, y0, W - 32, y1 - y0); x.fillStyle = 'rgba(255,255,255,0.55)'; x.fillRect(16, y1 + 1, W - 32, 2);
    }
    x.strokeStyle = 'rgba(0,0,0,0.3)'; x.lineWidth = 3; x.strokeRect(0, 0, W, H);
    for (const y of [8, 304]) { x.fillStyle = '#1d1d1e'; x.fillRect(0, y, W, 7); x.fillStyle = '#4b4b4d'; for (const q of [12, 40, 88, 116]) { x.beginPath(); x.arc(q, y + 3.5, 2.3, 0, 7); x.fill(); } }   // Bandeisen mit Nägeln
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  const tuerGeo = (() => {   // Haustür 1,1 x 2,1, Füllung + Lichtausschnitt
    const g = new GB(), w = 1.1, h = 2.1, z0 = -0.16, z1 = -0.07;
    g.box(-w / 2, w / 2, 0, h, z0, z1, [1, 1, 1], 'f');
    g.box(-w / 2, -w / 2 + 0.07, 0, h, z0, z1 + 0.02, [0.85, 0.85, 0.85], 'frlt'); g.box(w / 2 - 0.07, w / 2, 0, h, z0, z1 + 0.02, [0.85, 0.85, 0.85], 'flrt');
    g.box(-w / 2, w / 2, h - 0.07, h, z0, z1 + 0.02, [0.85, 0.85, 0.85], 'ftu');
    g.box(-0.3, 0.3, 1.0, 1.85, z1 + 0.003, z1 + 0.012, [0.07, 0.09, 0.12], 'f');
    g.box(-0.3, 0.3, 0.2, 0.9, z1 + 0.003, z1 + 0.012, [0.9, 0.9, 0.9], 'f');
    g.box(0.36, 0.40, 0.95, 1.08, z1 + 0.003, z1 + 0.05, [0.7, 0.68, 0.6], 'ft');
    return g.build();
  })();
  // 18.12. Gregor: „von außen sieht es so aus, als ob man hinein kann“ – jede gezeichnete Tür-Instanz ist eine Tür, durch die man nicht kommt (begehbare Häuser haben
  // ein eigenes, drehbares Türblatt). Sie bekommt aufgenagelte Bretter, wie beim Verbarrikadieren: Einheitsbrett 1 x 1 x 1, je Tür zwei (Kreuz) oder drei (quer)
  const brettGeo = (() => {
    const g = new GB(); g.box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5, [1, 1, 1], 'flrtu');
    for (const x of [-0.46, 0.46]) g.box(x - 0.012, x + 0.012, -0.18, -0.06, 0.5, 0.52, [0.25, 0.23, 0.2], 'f');   // Nägel an beiden Enden
    return g.build();
  })();
  const torGeo = (() => {    // Einheitsfläche 1 x 1, wird skaliert (Garagentor / Rolltor mit Rippen)
    const g = new GB(), z0 = -0.17, z1 = -0.12;
    g.box(-0.5, 0.5, 0, 1, z0, z1, [1, 1, 1], 'f');
    for (let i = 1; i < 14; i++) g.box(-0.5, 0.5, i / 14 - 0.004, i / 14 + 0.004, z1, z1 + 0.012, [0.55, 0.55, 0.55], 'ft');
    return g.build();
  })();
  const streifenGeo = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0.014);
  const streifenTex = (() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256; const x = c.getContext('2d');
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 16; i++) {
      const px = 8 + r() * 112, w = 3 + r() * 9, len = 90 + r() * 160, a = 0.25 + r() * 0.5;
      const gr = x.createLinearGradient(0, 0, 0, len); gr.addColorStop(0, `rgba(0,0,0,${a})`); gr.addColorStop(0.6, `rgba(0,0,0,${a * 0.5})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.fillRect(px - w / 2, 0, w, len);
    }
    const t = new THREE.CanvasTexture(c); return t;
  })();

  // ---- Instanzen: einmal gelesen, je Kachel aufgeteilt
  const tmpC = new THREE.Color(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const liste = Object.fromEntries(['fenster', 'laden', 'tuer', 'tor'].map(k => { const l = instanzenVon(inst, k); l.je = jeKachel(l.kachel); return [k, l]; }));
  if (grund && info) { liste.fenster = bandFelder(liste.fenster, liste.tor, liste.tuer, grund, info, weg ?? []); liste.fenster.je = jeKachel(liste.fenster.kachel); } const feldAb = liste.fenster.ab ?? liste.fenster.n;   // 17.12. Felder der Fensterbänder als Scheiben
  laedenAnsetzen(liste.laden, liste.fenster);   // 17.12. Läden an den Fensterrahmen
  const stdMat = (extra = {}, ganz = null) => schnittAnwenden(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0, ...extra }), true, ganz);
  const dh = (i, d, id) => { // hash 0..1
    let h = (i * 2654435761 + id * 40503) >>> 0; h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
  const fenster = [];
  { const f = liste.fenster; for (let i = 0; i < f.n; i++) { const o = i * f.st; fenster.push({ x: f.a[o], y: f.a[o + 1], z: f.a[o + 2], yaw: f.a[o + 3], sx: f.a[o + 4], sy: f.a[o + 5], klein: !!f.a[o + 9] }); } }
  // Paket 3: Kreuzstock und Sprossen je Haus fest – 30 % der Häuser behalten sie. Haus = Grundriss, in dem ein Punkt 0,4 m hinter dem Fenster liegt (ohne Grundriss: 8-m-Raster)
  const kreuzVon = kreuzJeHaus(fenster, grund, dh, sonder);
  const tueren = []; { const t = liste.tuer; for (let i = 0; i < t.n; i++) { const o = i * t.st, a = t.a; tueren.push({ x: a[o], y: a[o + 1], z: a[o + 2], yaw: a[o + 3], farbe: [a[o + 6] / 255, a[o + 7] / 255, a[o + 8] / 255] }); } }
  const glasMat = fensterMaterial(new THREE.MeshStandardMaterial({ color: 0x1d2a38, metalness: 0.95, roughness: 0.06, envMap: ULTRA ? null : envMap, envMapIntensity: 1.0, side: THREE.DoubleSide }));   // M4a: auch von innen sichtbar; P4: leuchtet nachts
  glasMat.depthWrite = false;   // 13.12. Gregor: von innen war hinter der Scheibe kein Rauch zu sehen (das Glas trug sich in den Tiefenpuffer ein, später gezeichneter Rauch fiel weg)
  // 19.12. Windows (Chrome über Direct3D 11): das volle Fensterglas (Zimmer, Vorhänge, Risse …) braucht dort beim ersten Start ~100 s zum Übersetzen, alles andere ~10 s.
  // Darum zeigen die Scheiben zuerst ein schlichtes Glas; das volle wird im Hintergrund übersetzt (beide Programmvarianten: Bildschirm und Zwischenbild der
  // Nachbearbeitung) und ersetzt es, sobald es fertig ist (glasVorbereiten, spiel.mjs). Auf schnellen Rechnern nach Sekundenbruchteilen.
  const glasSchlicht = glasEinfach(new THREE.MeshStandardMaterial({ color: 0x1d2a38, metalness: 0.95, roughness: 0.06, envMap: ULTRA ? null : envMap, envMapIntensity: 1.0, side: THREE.DoubleSide }));
  glasSchlicht.depthWrite = false; glasMat.forceSinglePass = glasSchlicht.forceSinglePass = true;   // wie es client/szene.mjs (einPass) ohnehin setzt – sonst bereitete glasVorbereiten die falschen Varianten vor (Vorder-/Rückseite einzeln) und das Spiel baute beim Zeichnen am Stück neu
  // 25.12. Gregor: „die Schatten der Häuser haben Löcher, wo die Fenster sind“ – Scheiben auf der sonnenabgewandten Seite werfen Schatten (nur Rückseite zur Sonne), die zur Sonne lassen das Licht ins Zimmer
  glasMat.shadowSide = glasSchlicht.shadowSide = THREE.BackSide;
  const glasSchatten = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });   // im Schatten 0,12 m größer als die Scheibe: sonst fiele rundum ein Lichtschlitz durch
  glasSchatten.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = vec3(position.x * ${((W0 + 0.02) / (W0 - 0.1)).toFixed(4)}, (position.y - ${(H0 / 2).toFixed(4)}) * ${((H0 + 0.02) / (H0 - 0.1)).toFixed(4)} + ${(H0 / 2).toFixed(4)}, position.z);`); };
  let glasJetzt = glasSchlicht, glasBereit = null;
  const glasVorbereiten = (scene, nurZiel = false) => glasBereit ??= (async () => {
    const probe = new THREE.InstancedMesh(glasGeo, glasMat, 1); probe.receiveShadow = true;   // wie die Scheiben (Instanzen, Schatten empfangen, keine Farben je Instanz)
    const zwischen = new THREE.WebGLRenderTarget(1, 1), kamera = new THREE.PerspectiveCamera();   // jedes Zwischenbild ergibt dieselbe Variante (linear, ohne Tonwerte)
    try { await uebersetzen(renderer, probe, kamera, scene, zwischen, nurZiel); } catch { /* dann eben beim ersten Zeichnen */ }
    zwischen.dispose(); probe.dispose?.();
    const warte = Number(new URLSearchParams(globalThis.location?.search ?? '').get('glaswarte')) || 0; if (warte > 0) await new Promise(r => setTimeout(r, warte * 1000));   // Prüfen: ?glaswarte=20 tut, als bräuchte das volle Glas so lange (Windows)
    glasJetzt = glasMat; for (const e of glasKacheln) e.netz.material = glasMat;
  })();
  const rahmenMat = texturieren(stdMat({ roughness: 0.5, side: THREE.DoubleSide }), SP.kunststoff, 0.5, 0.45), simsMat = texturieren(stdMat({ roughness: 0.8 }), SP.beton, 0.8, 0.7);   // 20.12. P5: Rahmen Kunststoff, Simse Beton
  kreuzAusblenden(rahmenMat);
  const streifMat = schnittAnwenden(new THREE.MeshLambertMaterial({ map: streifenTex, transparent: true, depthWrite: false, color: 0x2a2620, opacity: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), true);
  // 0.97 Gregor: „Garage unbeschädigt neben zerstörten Häusern“ – Tore im Kampfgebiet: verrußt, verbeult (dunkle Beulen mit hellem Rand) und durchlöchert (Kriegskarte R wie bei den Wänden)
  const brettMat = texturieren(stdMat({ roughness: 0.85 }), SP.brett, 1.0, 0.9);
  const torMat = texturieren(stdMat({ roughness: 0.5, metalness: 0.2 }), SP.lack, 1.0, 0.6), torAlt = torMat.onBeforeCompile, torSchl = torMat.customProgramCacheKey;
  torMat.onBeforeCompile = (sh, r) => {
    torAlt.call(torMat, sh, r); Object.assign(sh.uniforms, kriegU);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tKrieg; uniform vec4 uKriegA;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 kuv = (vSW.xz - uKriegA.xy) * uKriegA.zw;
          float russ = uKriegA.z > 0.0 && kuv.x > 0.0 && kuv.x < 1.0 && kuv.y > 0.0 && kuv.y < 1.0 ? texture2D(tKrieg, kuv).r : 0.0;
          if (russ > 0.15) {
            vec2 tp = vec2(vSW.x + vSW.z, vSW.y) * 4.0, ti = floor(tp), tf = fract(tp) - 0.5;
            float a = fract(sin(dot(ti, vec2(127.1, 311.7))) * 43758.5453), b = fract(sin(dot(ti, vec2(269.5, 183.3))) * 43758.5453);
            float beule = step(0.62, a) * smoothstep(0.38, 0.1, length(tf - (vec2(a, b) - 0.5) * 0.4)), loch = step(0.9, b) * step(0.5, a) * smoothstep(0.1, 0.06, length(tf));
            float s = russ * (0.55 + 0.4 * b) * (1.0 - 0.5 * smoothstep(0.0, 2.2, vSW.y - floor(vSW.y)));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.03), clamp(s, 0.0, 0.9));
            diffuseColor.rgb *= 1.0 - 0.45 * beule * russ + 0.25 * smoothstep(0.1, 0.0, abs(length(tf) - 0.3)) * beule;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.01), loch);
          } }`);
  };
  torMat.customProgramCacheKey = () => torSchl() + 'tor';
  const einfachArten = { laden: [ladenGeo, 0.54, 1.45, stdMat({ roughness: 0.75, map: ladenBild, ...(TEIL.wand ? { bumpMap: ladenBild, bumpScale: 2 } : {}) }, 0.25)], tuer: [tuerGeo, 1.1, 2.1, texturieren(stdMat({ roughness: 0.55 }), SP.lack, 0.8, 0.5), ohneTuer], tor: [torGeo, 1, 1, torMat] };
  const nf = Math.max(1, fenster.length);
  const garagenMat = texturieren(schnittAnwenden(Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }), { onBeforeCompile: traufeWeg(0.25, false), customProgramCacheKey0: () => 'garagentraufe' }), true), SP.beton, 1.2, 0.6);   // 0.97: Blechkante des Flachdachs entfällt, wenn das Dach weggerissen ist (sonst schwebt ein Rahmen)
  const stats = { fenster: fenster.length, ...Object.fromEntries(Object.keys(einfachArten).map(k => [k, liste[k].n])) };
  // Nachtlicht je Fenster (client/nachtlicht.mjs schreibt hier hinein, lichtGeaendert() überträgt in die stehenden Kacheln)
  // 0.74.0 kaputt je Fenster (0 heil, 1 Einschüsse, 2 eingestürzt, 3 ganz heraus; client/scheibenbruch.mjs, client/kriegsschaden.mjs), mit dem Licht übertragen
  // 0.99.251 loch: je Fenster bis zu 2 Einschussstellen (u, v auf der Scheibe, −1 = keine; dann wählt der Glas-Shader selbst)
  const licht = new Float32Array(nf * 4), art = new Float32Array(nf * 2), kaputt = new Float32Array(nf), loch = new Float32Array(nf * 4).fill(-1), durch = new Float32Array(nf), glasKacheln = new Set(), hausVon = grund ? fensterHaeuser(fenster, grund) : null, raeume = hausVon && info ? raeumePlanen(fenster.map(f => ({ x: f.x, y: f.y, z: f.z, yaw: f.yaw, b: f.sx, h: f.sy })), hausVon, info, grund, feldAb) : null;   // 0.99.0 durch: 1 = Scheibe durchsichtig (begehbares Haus in der Nähe)
  const lichtKopieren = e => { e.ids.forEach((i, n) => { e.licht.array.set(licht.subarray(i * 4, i * 4 + 4), n * 4); e.art.array.set(art.subarray(i * 2, i * 2 + 2), n * 2); e.kap.array[n] = kaputt[i]; e.loch.array.set(loch.subarray(i * 4, i * 4 + 4), n * 4); e.durch.array[n] = durch[i]; }); e.loch.needsUpdate = true; e.durch.needsUpdate = true; e.licht.needsUpdate = true; e.art.needsUpdate = true; e.kap.needsUpdate = true; };

  // ---- eine Kachel
  const geo = (bin, name, ex) => {
    const g = new THREE.BufferGeometry();
    g.setIndex(new THREE.BufferAttribute(bin.feld(name + '_idx'), 1));
    g.setAttribute('position', new THREE.BufferAttribute(bin.feld(name + '_pos'), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(bin.feld(name + '_nrm'), 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(bin.feld(name + '_uv'), 2));
    g.setAttribute('color', new THREE.BufferAttribute(bin.feld(name + '_col'), 3, true));
    if (ex) g.setAttribute('wm', new THREE.BufferAttribute(bin.feld(name + '_ex'), 4));
    g.computeBoundingSphere(); return g;
  };
  // Dreiecke der weggelassenen Häuser aus dem Kachelnetz nehmen (Schwerpunkt im Grundriss oder bis 0,8 m daneben: Wände und Traufen)
  const wegBox = weg?.map(r => { const xs = r.map(p => p[0]), zs = r.map(p => p[1]); return { r, x0: Math.min(...xs) - 0.8, x1: Math.max(...xs) + 0.8, z0: Math.min(...zs) - 0.8, z1: Math.max(...zs) + 0.8 }; }) ?? [];
  const randAb = (r, x, z) => { let m = Infinity; for (let i = 0; i < r.length; i++) { const [ax, az] = r[i], [bx, bz] = r[(i + 1) % r.length], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; };
  const inRing = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const istWeg = (x, z) => wegBox.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && (inRing(b.r, x, z) || randAb(b.r, x, z) < 0.8));
  // regeln (16.12. client/kaufmarkt.mjs): behalten = Wand des Nachbarhauses, die auf derselben Linie steht; ohne = Fenster/Tür/Tor nicht zeichnen; dach = Farbe
  function ohneWeg(g, name) {
    const p = g.attributes.position.array, idx = g.index.array, f = g.attributes.color.array; let raus = 0;
    const neu = []; for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3; if (istWeg((p[a] + p[b] + p[c]) / 3, (p[a + 2] + p[b + 2] + p[c + 2]) / 3) && !regeln?.behalten(name, f[a], f[a + 1], f[a + 2])) { raus++; continue; } neu.push(idx[i], idx[i + 1], idx[i + 2]); }
    if (raus) g.setIndex(new THREE.BufferAttribute(new (idx.constructor)(neu), 1));
  }
  function* bauen(t, buf) {   // in Häppchen (KachelPlan); erst am Ende kommt etwas in die Szene
    const bin = binLesen(buf), inhalt = { netze: {}, alle: [], klein: [], glas: null };
    const dazu = o => { inhalt.alle.push(o); return o; };
    const tops = new Map(), offen = []; let gelesen = null;
    for (const [name, mat, ex] of netzArten) {
      if (!bin.kopf[name + '_idx']?.[2]) continue;
      const g = geo(bin, name, ex);
      if (weg?.length) ohneWeg(g, name);
      if (regeln && name === 'dach') { regeln.dach(g); dachDa?.(g); }
      if (garagen && (name === 'flach' || name === 'dach')) daecherFaerben(garagen, g, name === 'flach', tops);
      if (name === 'wand') {
        const s = wandStil(bin.feld('wand_col'), bin.feld('wand_ex'), bin.feld('wand_pos'), sonder, KRIM);
        g.setAttribute('color', new THREE.BufferAttribute(s.farben, 3, true)); g.setAttribute('aStil', new THREE.BufferAttribute(s.stil, 4)); g.setAttribute('aRh', new THREE.BufferAttribute(reihen ? reihen.attribut(g.attributes.position.array) : new Float32Array(g.attributes.position.count), 1)); inhalt.alterBei = s.alterBei;
        gelesen = fassaden?.lesen(t, bin, s.stil) ?? null; for (const [nr, w] of gelesen?.waende ?? []) { const e = w.reduce((a, b) => (b.u1 - b.u0 > a.u1 - a.u0 ? b : a)).ecke * 3; const i = e / 3 * 4; hausFarben.set(nr, { ton: [0, 1, 2].map(k => (s.farben[e + k] / 255) ** 2.2), alter: s.stil[i], holz: !!s.stil[i + 1], klinker: s.stil[i + 2], rot: !(s.stil[i + 3] & 1) }); } g.setAttribute('aFa', new THREE.BufferAttribute(gelesen?.fa ?? new Float32Array(g.attributes.position.count), 1));
        { const oe = ['fenster', 'laden', 'tuer', 'tor'].flatMap(k => { const l = liste[k]; return (l.je.get(t.k) ?? []).map(i => { const o = i * l.st, a = l.a; return { x: a[o], y: a[o + 1], z: a[o + 2], b: a[o + 4], h: a[o + 5] }; }); });   // 20.12. Graffiti immer ganz (client/graffitiplatz.mjs)
          g.setAttribute('aGraf', new THREE.BufferAttribute(graffitiPlaetze(g.attributes.position.array, g.attributes.uv.array, g.index.array, bin.feld('wand_ex'), bin.feld('wand_nrm'), s.stil, oe), 4)); }   // 16.12. Hallen und Wohnblocks (client/fassaden.mjs)
      }
      const o = new THREE.Mesh(g, mat); o.castShadow = true; o.receiveShadow = true; o.name = name; inhalt.netze[name] = dazu(o);
    }
    const mk = (geom, mat, n) => { const m = new THREE.InstancedMesh(geom, mat, Math.max(n, 1)); m.count = n; m.receiveShadow = true; return dazu(m); };
    yield;
    const ids = (liste.fenster.je.get(t.k) ?? []).filter(i => !regeln?.ohne('fenster', liste.fenster.a[i * liste.fenster.st], liste.fenster.a[i * liste.fenster.st + 2])), n = ids.length;
    if (n) {
      const f = liste.fenster, glas = glasGeo.clone(), nk = ids.reduce((s, i) => s + kreuzVon[i], 0), sills = mk(sillGeo, simsMat, n), streif = mk(streifenGeo, streifMat, n);
      const frames = nk ? mk(fensterGeo, rahmenMat, nk) : null, framesO = nk < n ? mk(fensterGeoOhne, rahmenMat, n - nk) : null, scheiben = mk(glas, glasJetzt, n); scheiben.castShadow = !SPAREN; scheiben.customDepthMaterial = glasSchatten;
      let ns = 0, ik = 0, io = 0;
      ids.forEach((i, k) => {
        const o = i * f.st, x = f.a[o], y = f.a[o + 1], z = f.a[o + 2], yaw = f.a[o + 3], sx = f.a[o + 4], sy = f.a[o + 5], klein = f.a[o + 9];
        Q.setFromAxisAngle(Y, yaw); P.set(x, y, z); S.set(sx / W0, sy / H0, 1); M.compose(P, Q, S); scheiben.setMatrixAt(k, M);
        const r = kreuzVon[i] ? frames : framesO, j = kreuzVon[i] ? ik++ : io++; if (i >= feldAb) { M.makeScale(0, 0, 0).setPosition(x, y, z); r.setMatrixAt(j, M); sills.setMatrixAt(k, M); r.setColorAt(j, tmpC.setRGB(0, 0, 0)); sills.setColorAt(k, tmpC); return; }   // Feld eines Fensterbands: Rahmen malt client/fassaden.mjs
        r.setMatrixAt(j, M);
        tmpC.setRGB(f.a[o + 6] / 255, f.a[o + 7] / 255, f.a[o + 8] / 255, THREE.SRGBColorSpace); r.setColorAt(j, tmpC);
        S.set(sx + 0.2, 1, 1); M.compose(P, Q, S); sills.setMatrixAt(k, M); tmpC.setRGB(0.72, 0.70, 0.66); sills.setColorAt(k, tmpC);
        const zustand = inhalt.alterBei?.(x, z) ?? ALT;   // Regenspuren: alte Häuser überall, normale nur vereinzelt, neue keine
        if (!klein && zustand !== NEU && (zustand === ALT || dh(i, 0, 2) < 0.3)) { S.set(sx + 0.1, 0.9 + dh(i, 0, 1) * 1.5, 1); P.set(x, y - 0.05, z); M.compose(P, Q, S); streif.setMatrixAt(ns++, M); }
      });
      streif.count = ns; streif.visible = ns > 0;
      inhalt.glas = { ids, licht: new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), art: new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2), kap: new THREE.InstancedBufferAttribute(new Float32Array(n), 1), loch: new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-1), 4), durch: new THREE.InstancedBufferAttribute(new Float32Array(n), 1), netz: scheiben };
      { const ra = new Float32Array(n * 4), rh = new Float32Array(n * 2); if (raeume) ids.forEach((i, k) => { ra.set(raeume.raum.subarray(i * 4, i * 4 + 4), k * 4); rh.set(raeume.hoch.subarray(i * 2, i * 2 + 2), k * 2); }); glas.setAttribute('aRaum', new THREE.InstancedBufferAttribute(ra, 4)); glas.setAttribute('aRaumH', new THREE.InstancedBufferAttribute(rh, 2)); }   // 17.12. Räume der Gewerbebauten
      glas.setAttribute('aLicht', inhalt.glas.licht); glas.setAttribute('aArt', inhalt.glas.art); glas.setAttribute('aKap', inhalt.glas.kap); glas.setAttribute('aLoch', inhalt.glas.loch); glas.setAttribute('aDurch', inhalt.glas.durch);
      inhalt.klein.push(...[frames, framesO].filter(Boolean), sills); if (ns) inhalt.klein.push(streif);
    }
    yield;
    const bretter = [];   // [Matrix, Farbe] der Bretter vor den Hüllen-Türen
    for (const [name, [geom, W, H, mat, ohne]] of Object.entries(einfachArten)) {
      const f = liste[name], nummern = (f.je.get(t.k) ?? []).filter(i => !regeln?.ohne(name, f.a[i * f.st], f.a[i * f.st + 2])); if (!nummern.length) continue;
      const m = mk(geom, mat, nummern.length * (name === 'tor' ? 4 : 1));
      let j = 0;
      nummern.forEach((i) => {
        const o = i * f.st, k = j++;
        if (ohne?.(f.a[o], f.a[o + 2])) { M.makeScale(0, 0, 0).setPosition(f.a[o], f.a[o + 1], f.a[o + 2]); m.setMatrixAt(k, M); m.setColorAt(k, tmpC.setRGB(0, 0, 0)); return; }   // nicht zeichnen
        Q.setFromAxisAngle(Y, f.a[o + 3]); P.set(f.a[o], f.a[o + 1], f.a[o + 2]); S.set(f.a[o + 4] / W, f.a[o + 5] / H, 1);
        // 0.99.61 Gregor („Türen und Garagentore beim Safehaus“): an begehbaren Häusern steht die Innenwand bündig mit der Fassade; Tür und Tor sitzen 7–17 cm
        // tiefer und verschwanden hinter ihrer tapezierten Außenseite. Dort rücken sie INNEN_VOR nach außen; ein Rolltor über Haustür/Zugang bekommt dessen Öffnung ausgespart
        const yaw = f.a[o + 3], nx = Math.sin(yaw), nz = Math.cos(yaw);
        if ((name === 'tor' || name === 'tuer') && innenAn?.(f.a[o] - nx * 0.6, f.a[o + 2] - nz * 0.6)) {
          P.x += nx * INNEN_VOR; P.z += nz * INNEN_VOR;
          if (name === 'tor') {
            const B = f.a[o + 4], Hh = f.a[o + 5], rx = Math.cos(yaw), rz = -Math.sin(yaw), loch = torLoch(oeffnungen?.(f.a[o], f.a[o + 2], B / 2 + 0.6) ?? [], f.a[o], f.a[o + 2], rx, rz, nx, nz, B, Hh);
            if (loch) {
              let erst = true; const P0 = P.clone(), stueck = (u0, u1, y0, y1) => { if (u1 - u0 < 0.02 || y1 - y0 < 0.02) return; const kk = erst ? k : j++; erst = false; P.set(P0.x + rx * (u0 + u1) / 2, P0.y + y0, P0.z + rz * (u0 + u1) / 2); S.set(u1 - u0, y1 - y0, 1); M.compose(P, Q, S); m.setMatrixAt(kk, M); tmpC.setRGB(f.a[o + 6] / 255, f.a[o + 7] / 255, f.a[o + 8] / 255, THREE.SRGBColorSpace); m.setColorAt(kk, tmpC); };
              stueck(-B / 2, loch.u0, 0, Hh); stueck(loch.u1, B / 2, 0, Hh); stueck(loch.u0, loch.u1, loch.y1, Hh); stueck(loch.u0, loch.u1, 0, loch.y0);
              if (erst) { M.makeScale(0, 0, 0); m.setMatrixAt(k, M); }
              return;
            }
          }
        }
        const auf = name === 'tor' ? garagen?.offenes(i, f.a[o], f.a[o + 2], f.a[o + 3], f.a[o + 4]) : null;
        if (auf) { offen.push({ i, o: auf, tor: { x: f.a[o], y: f.a[o + 1], z: f.a[o + 2], yaw: f.a[o + 3], breite: f.a[o + 4], hoehe: f.a[o + 5] } }); P.y += f.a[o + 5] * 0.87; S.y *= 0.13; }   // offen: das Tor ist hochgeschoben
        M.compose(P, Q, S); m.setMatrixAt(k, M);
        tmpC.setRGB(f.a[o + 6] / 255, f.a[o + 7] / 255, f.a[o + 8] / 255, THREE.SRGBColorSpace);
        const rf = reihen && (name === 'tuer' || name === 'laden') ? reihen.farbe(name, f.a[o], f.a[o + 2], f.a[o + 3]) : null; if (rf) tmpC.setRGB(rf[0], rf[1], rf[2], THREE.SRGBColorSpace);   // 13.12. Reihenhaus: eigene Tür-/Ladenfarbe je Einheit
        m.setColorAt(k, tmpC);
        if (name === 'tuer') brettVorTuer(bretter, P, Q, f.a[o + 4], f.a[o + 5], i);
      });
      m.count = j;
      if (name === 'laden') inhalt.klein.push(m);
    }
    if (bretter.length) { const b = mk(brettGeo, brettMat, bretter.length); bretter.forEach(([mm, c], n) => { b.setMatrixAt(n, mm); b.setColorAt(n, c); }); b.castShadow = false; }
    if (garagen) {
      const g = garagenNetz(garagen, tops, offen, gelaende); if (g) { const m = new THREE.Mesh(g, garagenMat); m.receiveShadow = true; dazu(m); }
      const autos = garagenAutos(offen, gelaende); if (autos) { dazu(autos); inhalt.klein.push(autos); } const gm = garagenMoebel(offen, garagenMat, gelaende); if (gm) { dazu(gm); inhalt.klein.push(gm); }
    }
    if (gelesen?.waende.size) {
      const oeff = k => { const l = liste[k]; return (l.je.get(t.k) ?? []).filter(i => (k !== 'fenster' || i < feldAb) && !regeln?.ohne(k, l.a[i * l.st], l.a[i * l.st + 2])).map(i => { const o = i * l.st, a = l.a; return { x: a[o], y: a[o + 1], z: a[o + 2], yaw: a[o + 3], b: a[o + 4], h: a[o + 5], klein: k === 'fenster' && !!a[o + 9] }; }); };
      const fn = yield* fassaden.netze(gelesen, oeff('fenster'), oeff('tor'), oeff('tuer'), oeff('laden')); if (fn.fern) dazu(fn.fern); if (fn.nah) { dazu(fn.nah); inhalt.klein.push(fn.nah); }
    }
    { const sm = solar.fuerKachel(t.k); if (sm) dazu(sm); }
    { const em = eingang?.fuerKachel(t); if (em) { dazu(em); inhalt.klein.push(em); } }   // 13.12. Hauseingänge: Lampe, Matte, Kübel (client/eingang.mjs), nur in der Nähe
    for (const dm of dachdinge.fuerKachel(t.k)) dazu(dm);   // 13.12. Dachfenster, Schornsteine, Schüsseln (welt/dachdinge.bin)
    for (const o of inhalt.alle) if (o.isInstancedMesh) o.computeBoundingSphere();   // Kachel außerhalb des Bildes wird nicht gezeichnet
    if (fensterSicht) for (const o of inhalt.klein) if (o.isInstancedMesh) fensterSicht.merken(o);   // 12.12. Sparmodus: Fensterteile je Fenster nur bis FENSTER_SPAR
    if (inhalt.glas) { glasKacheln.add(inhalt.glas); lichtKopieren(inhalt.glas); }
    if (SCHNEE) for (const o of inhalt.alle) if (!o.isGroup) verschneit(o.material, { seite: 0.22 });   // 26.12. Dächer, Simse, Rahmen (Garagenautos stehen im Trockenen)
    if (inhalt.alle.length) scene.add(...inhalt.alle);
    haus.beiKachel?.(inhalt);   // 25.12. eingestürzte Hausabschnitte ausschneiden (client/einsturz.mjs)
    dachschaden.dazu(inhalt);   // 16.12. Dachstuhl, Giebel-Innenseiten und Schutt zerschossener Dächer
    return inhalt;
  }
  function entladen(inhalt) {
    dachschaden.weg(inhalt);
    if (inhalt.glas) glasKacheln.delete(inhalt.glas);
    for (const o of inhalt.alle) {
      scene.remove(o);
      if (o.isGroup) { o.userData.weg = true; continue; }   // Garagenautos: Netze und Werkstoffe sind geteilt
      if (o.isInstancedMesh) { o.dispose(); if (o.geometry === inhalt.glas?.netz.geometry) o.geometry.dispose(); }   // gemeinsame Bausteine bleiben
      else o.geometry.dispose();
    }
    fensterSicht?.weg(new Set(inhalt.klein));
    inhalt.alle.length = 0; inhalt.netze = {};
  }
  const dachschaden = new Dachschaden({ scene, schnitt: schnittAnwenden, fenster, ziegelMat: Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, map: T.dach, normalMap: T.dachN, roughness: 0.9, side: THREE.DoubleSide, color: new THREE.Color(2.0, 2.0, 2.0) }), { onBeforeCompile: srgbVertex, customProgramCacheKey0: () => 'dachstueck' }) });
  const fensterSicht = SPAREN ? new InstanzSicht() : null;
  const dachdinge = baueDachdinge({ basis, renderer, kriegU });
  const eingang = baueEingang({ info });
  // Ruß und weggerissene Dächer wie an Garagen und Toren (Kriegskarte)
  const fassaden = baueFassaden({ grund, info, weg, innenAn, laeden, oeffnungen, material: (werte, dazuSh) => { const weg2 = traufeWeg(0.25, false);
    return schnittAnwenden(Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, ...werte }), { onBeforeCompile: sh => { weg2(sh); dazuSh(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 kf = (vRW.xz - uKriegA.xy) * uKriegA.zw; if (uKriegA.z > 0.0 && kf.x > 0.0 && kf.x < 1.0 && kf.y > 0.0 && kf.y < 1.0) diffuseColor.rgb *= 1.0 - 0.8 * texture2D(tKrieg, kf).r; }`); }, customProgramCacheKey0: () => 'fassaden' }), true); } });
  const solar = baueSolar({ basis, renderer, envMap, kriegU });   // Solarmodule auf den Dächern (welt/solar.bin, tools/solar_bauen.py)
  const haus = {}, kachel = {   // haus.beiKachel(inhalt): Rückruf für neu gebaute Kacheln
    holen: t => hole(`${basis}kacheln/h_${t.i}_${t.j}.bin`).then(async b => { await solar.bereit; await dachdinge.bereit; return b; }),
    bauen, entladen,
    klein(inhalt, an) { for (const o of inhalt.klein) o.visible = an; },   // Rahmen, Simse, Spuren, Läden: nur in der Nähe (kachelRadien nah)
  };
  const spiegel = [{ mat: glasMat, tag: 1.0, nacht: 0.12 }, { mat: glasSchlicht, tag: 1.0, nacht: 0.12 }, { mat: blechMat, tag: 0.8, nacht: 0.1 }, { mat: solar.mat, tag: 0.9, nacht: 0.06 }];   // 13.12. Solarmodule spiegeln nachts nicht mehr den Taghimmel   // Umgebungs-Spiegelungen je Tageszeit (client/nachtlicht.mjs)
  // 17.12. Fassadenfarbe (linear) eines Hauses am Ort (x, z), im Obergeschoss og samt Holzverschalung – wie im Wand-Shader oben; null = Kachel noch nicht geladen
  const wandFarbe = (nr, x, z, og = false) => {
    const h = hausFarben.get(nr); if (!h) return null; const e = reihen?.aussen(x, z) ?? h;
    if (og && e.holz) return h.alter < 1 ? [0.13, 0.085, 0.05] : [0.27, 0.14, 0.065]; return h.klinker > 3 ? [0.58, 0.56, 0.5] : h.klinker > 2 ? [0.5, 0.4, 0.255] : h.klinker > 1 ? (h.rot ? [0.38, 0.1, 0.06] : [0.47, 0.29, 0.13]) : e.ton;
  };
  return Object.assign(haus, { wandFarbe, hausVon, feldAb, stats, envMap, tueren, fenster, spiegel, licht, art, kaputt, loch, durch, kriegU, dachschaden, lichtGeaendert: () => { for (const e of glasKacheln) lichtKopieren(e); }, kachel, glasVorbereiten,
    fensterSicht: (x, z) => fensterSicht?.aktualisieren(x, z, FENSTER_SPAR) });
}

