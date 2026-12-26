// 26.12. „Gefechtsbild“ (Gregor, Vorbild Battlefield-Trailer: Staub, Feuer, Licht, Wucht) – nur Ultra und „Eigene Einstellung“, zwei Schalter in client/ultra.mjs:
//  TEIL.gefecht     Explosionswolken und Brandrauch (client/grossfeuer.mjs) mit Sonnen- und Schattenseite statt flach, vor Wänden weich auslaufend, von frischen Explosionen angeleuchtet;
//                   dazu Staubfahnen hinter wegfliegenden Brocken, dünner Staub, der nach Einschlägen stehen bleibt, Funken als Striche, die am Boden abprallen, schwebende Glut,
//                   Sonnenstrahlen im Dunst (client/nachbild.mjs)
//  TEIL.unschaerfe  Bewegungsunschärfe aus der Kamerabewegung (client/nachbild.mjs)
// Die anderen Stufen bekommen denselben Shadertext und dieselben Teilchen wie vorher.
// Regel (Merkzettel Grafik-Plan): keine Stufe darf mehr verdecken als die andere – der zusätzliche Staub ist darum dünn (BANK.alpha, im Shader noch auf höchstens die Hälfte gedämpft) und wird mit tools/gefechtsbild.mjs nachgemessen.
import * as THREE from 'three';
import { wind } from './wind.mjs';
import { SONNE_F, HIMMEL_F } from './ultra.mjs';

export const LICHTER = 4;   // wie MAXL in client/grossfeuer.mjs
const rnd = (a, b) => a + Math.random() * (b - a), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---- gemeinsames Licht für allen Rauch -----------------------------------------------------------------------------------------------------------------------
// uLP xyz Ort, w Reichweite (m); uLC Farbe × Stärke; gSonne/gHimmel Helligkeit wie bei Lambert (÷ π), gSonneV Richtung zur Sonne im Kameraraum
export function rauchLicht() {
  return { uLP: { value: Array.from({ length: LICHTER }, () => new THREE.Vector4(0, -999, 0, 1)) }, uLC: { value: Array.from({ length: LICHTER }, () => new THREE.Vector3()) },
    gSonne: { value: V(0.6, 0.6, 0.6) }, gHimmel: { value: V(0.43, 0.43, 0.43) }, gSonneV: { value: V(0, 0.7, 0.7) } };
}
export function lichtRechnen(u, szene, kamera) {
  const so = szene?.sonne, he = szene?.hemi; if (!so || !he) return;
  const r = u.gSonneV.value.copy(so.position).sub(so.target.position).normalize(), hoch = Math.max(0, Math.min(1, (r.y + 0.05) / 0.15)); r.transformDirection(kamera.matrixWorldInverse);
  u.gSonne.value.set(so.color.r, so.color.g, so.color.b).multiplyScalar(so.intensity / Math.PI * hoch * SONNE_F);   // wie die Flächen der Welt auf Ultra: Sonne kräftig, Schattenseite dunkler
  u.gHimmel.value.set(he.color.r + he.groundColor.r, he.color.g + he.groundColor.g, he.color.b + he.groundColor.b).multiplyScalar(0.5 * he.intensity / Math.PI * HIMMEL_F);
}
// Helligkeit einer Explosion t Sekunden nach dem Knall: greller Blitz, danach glimmt der Feuerball in der Wolke nach
export const BLITZ = { grell: 7, ab: 6, glut: 1.5, glutAb: 1.4, bis: 2.6, weit: [20, 24] };
export const blitzStaerke = (t, s) => t < 0 || t >= BLITZ.bis ? 0 : s * (BLITZ.grell * Math.exp(-t * BLITZ.ab) + BLITZ.glut * Math.exp(-t * BLITZ.glutAb) * (1 - t / BLITZ.bis));

// ---- Bausteine für den Shader der Bildfolgen (client/grossfeuer.mjs) --------------------------------------------------------------------------------------------
const tausch = (s, alt, neu) => { if (!s.includes(alt)) throw new Error('Gefechtsbild: Shaderstelle fehlt: ' + alt.slice(0, 50)); return s.replace(alt, () => neu); };
export function flipbookVS(vs) {
  vs = tausch(vs, 'void main(){', `uniform float uStreck; uniform vec3 gSonneV; varying vec2 vE; varying vec3 vBlitz; varying vec2 vZurS;
void main(){
  float cw = cos(aA.x), sw = sin(aA.x); if (uCyl > 0.5) { cw = 1.0; sw = 0.0; }
  vE = vec2(cw * position.x - sw * position.y, sw * position.x + cw * position.y) * 2.0;
  vZurS = vec2(cw * gSonneV.x + sw * gSonneV.y, cw * gSonneV.y - sw * gSonneV.x);   // Richtung zur Sonne im (mitgedrehten) Bild`);
  vs = tausch(vs, '  vec3 w = aPos + right * p.x + up * p.y;', `  if (uStreck > 0.5) { vec2 q = position.xy * aSize; p = vec2(cw * q.x - sw * q.y, sw * q.x + cw * q.y); }   // Funken: erst strecken, dann in Flugrichtung drehen
  vec3 w = aPos + right * p.x + up * p.y;`);
  // Lichter je Ecke statt je Ballen: die zum Feuer gewandte Seite leuchtet
  vs = tausch(vs, '    lit = uAmb;', '    vec3 bl = vec3(0.0);');
  vs = tausch(vs, 'float d = distance(aPos, uLP[i].xyz);', 'float d = distance(mix(aPos, w, 0.8), uLP[i].xyz);');
  vs = tausch(vs, 'lit += uLC[i] * k * k; }', 'bl += uLC[i] * k * k; }\n    vBlitz = bl;');
  return tausch(vs, '  vec3 lit = vec3(1.0);', '  vec3 lit = vec3(1.0); vBlitz = vec3(0.0);');
}
export function flipbookFS(fs) {
  fs = tausch(fs, 'void main(){', `#include <packing>
uniform sampler2D gTiefe; uniform float gWeich, gWeiss, uLit, uBall; uniform vec2 gNF, gBild; uniform vec3 gSonne, gHimmel, gSonneV, uAmb; varying vec2 vE; varying vec3 vBlitz; varying vec2 vZurS;
void main(){`);
  fs = tausch(fs, '  if (al < 0.004) discard;', `  if (gWeich > 0.5) {   // vor Wänden, Boden und Fahrzeugen weich auslaufen
    float sz = -perspectiveDepthToViewZ(texture2D(gTiefe, gl_FragCoord.xy / gBild).x, gNF.x, gNF.y);
    al *= smoothstep(0.0, 1.0, clamp((sz - vTiefe) / min(3.0, 0.1 + vSz * 0.14), 0.0, 1.0));
  }
  if (al < 0.004) discard;
  if (gWeiss > 0.5) { gl_FragColor = vec4(1.0, 1.0, 1.0, al); return; }   // nur die Deckung (client/szene.mjs rauchVorSchatten)`);
  return tausch(fs, '  col = uAdd > 0.5 ?', `  if (uLit > 0.5) {
    vec3 n = vec3(vE, sqrt(max(0.0, 1.0 - min(1.0, dot(vE, vE)))));
    float dichte = bild(f0, vUv + vZurS * 0.10).a * maske, wand = 0.5 + 0.5 * dot(n, gSonneV), gegen = max(0.0, -gSonneV.z);
    float sonnig = wand * wand * (0.3 + 0.95 * exp(-1.9 * dichte)) * 1.55 + gegen * gegen * (1.0 - al) * 0.6;   // Schattenseite, Selbstschatten der Ballen, heller Saum im Gegenlicht
    vec3 l = gHimmel * (0.92 + 0.22 * vE.y) + gSonne * sonnig;
    col = col * l * uAmb + mix(vec3(0.55), t.rgb, 0.5) * max(vTint, vec3(0.14)) * vBlitz * (0.45 + 0.55 * al);
  } else {   // Feuer: orange Flanken, nur der heiße Kern hell (vorher überstrahlte alles zu Weiß); was in der Bildfolge nur Grauschleier ist, fällt weg (sonst stand eine blasse Scheibe um den Feuerball)
    float hell = max(t.r, max(t.g, t.b)), feuer = clamp((t.r - t.b) * 1.6 + smoothstep(0.7, 0.92, hell), 0.0, 1.0) * smoothstep(0.12, 0.6, t.r);
    vec3 gf = mix(vec3(pow(t.r, 1.1), pow(t.g, 2.3) * 0.9, pow(t.b, 3.4)), vec3(1.0, 0.8, 0.5), smoothstep(0.6, 0.95, t.b)) * (0.8 + 0.9 * hell * hell);
    gf.g = min(gf.g, gf.r * 0.74);   // Glut ist nie grünlich: Grün bleibt unter Rot
    // 0.99.404 Feuerball: satte Glut, die erst durch Überlagern gelb und weiß wird, mit Struktur im Kern; beim Verlöschen kühlt er ab (rot, vom Rand her kleiner) – vorher stand er als grauer Fleck vor dem schwarzen Rauch
    float glut = uAdd * uLum * step(uBall, 0.5), kalt = glut * (1.0 - smoothstep(0.05, 0.5, vFA.y)), korn = glut > 0.5 ? bild(mod(f0 + 19.0, uGrid.z), 0.5 + vE * 0.21).g * bild(mod(f0 + 7.0, uGrid.z), 0.5 - vE.yx * 0.3).g : 1.0;
    if (uAdd > 0.5) { col = uLum > 0.5 ? gf * vTint * mix(vec3(1.0), mix(vec3(1.7, 0.72, 0.2), vec3(1.3, 0.34, 0.05), kalt) * (0.35 + 0.95 * korn), glut) : col; if (uLum > 0.5) al *= smoothstep(0.06 + 0.6 * kalt, 0.3 + 0.66 * kalt, hell * mix(1.0, 0.55 + 0.45 * korn, glut)) * uBall; } else col = mix(col * (gHimmel + gSonne * 0.5), gf * vTint, feuer);
  }
  col = uAdd > 0.5 ?`);
}

// ---- zusätzliche Teilchen ----------------------------------------------------------------------------------------------------------------------------------
export const BANK = { alpha: 0.14, dauer: [8, 12], je: 7, max: 120, nah: [9, 20] };   // dünner Staub, der nach einem Einschlag stehen bleibt und mit dem Wind abzieht; nah (m): dichter an der Kamera wird er durchsichtig – er darf niemandem mehr Sicht nehmen als auf den anderen Stufen
export const FAHNEN = { je: 7, max: 60, takt: 0.034 };                  // Brocken, die eine Staubfahne hinter sich herziehen
export const STAUBTON = { erde: [0.40, 0.34, 0.26], haus: [0.58, 0.54, 0.48], stahl: [0.2, 0.19, 0.18] };
const G = 9.81;

export class GefechtsZusatz {
  // feuer: Grossfeuer (Schichten bank, spur, glut, funken)
  constructor(feuer) { this.f = feuer; this.wurf = []; this.blitze = []; this.glutT = 0; this.staub = 0; }
  blitz(x, y, z, s) { this.blitze.push({ p: V(x, y, z), s: Math.min(1.6, s), t: 0 }); if (this.blitze.length > 8) this.blitze.shift(); }
  // Staubfahnen: n Brocken im Bogen nach außen; glimmend = die ersten Zehntelsekunden glühen sie
  fahnen(x, y, z, s, n, ton, glimmend) {
    for (let i = 0; i < n && this.wurf.length < FAHNEN.max; i++) {
      const w = (i + Math.random() * 0.8) / n * 6.283, e = rnd(0.45, 1.25), v = rnd(9, 17) * Math.sqrt(s);
      this.wurf.push({ x, y, z, vx: Math.cos(w) * Math.cos(e) * v, vy: Math.sin(e) * v + 2, vz: Math.sin(w) * Math.cos(e) * v, t: 0, T: rnd(0.9, 1.7) * Math.sqrt(s), n: 0, s, ton, heiss: glimmend && Math.random() < 0.6 });
    }
  }
  bank(x, y, z, s, ton, boden) {
    for (let i = 0; i < BANK.je; i++) {
      const w = i / BANK.je * 6.283 + rnd(-0.4, 0.4), v = rnd(2, 4.5) * Math.sqrt(s);
      this.f.bank.emit({ pos: V(x + Math.cos(w) * s, y + rnd(0.8, 2.2) * Math.sqrt(s), z + Math.sin(w) * s), size: rnd(3, 5) * Math.sqrt(s), sizeEnd: rnd(6, 10) * Math.sqrt(s), life: rnd(...BANK.dauer), vel: V(Math.cos(w) * v, rnd(0.1, 0.6), Math.sin(w) * v),
        drag: 0.9, acc: 0.03, wind: 0.35, spin: rnd(-0.04, 0.04), fadeIn: 0.08, fadeOut: 0.3, tint: ton.map(q => q * rnd(0.9, 1.1)), alpha: BANK.alpha * rnd(0.7, 1.2), span: 26, grow: 1.2, boden });
    }
  }
  glut(x, y, z, n, s) {
    for (let i = 0; i < n; i++) { const w = Math.random() * 6.283, v = rnd(0.5, 4) * s;
      this.f.glut.emit({ pos: V(x + Math.cos(w) * rnd(0, 1.5) * s, y + rnd(0, 2.5) * s, z + Math.sin(w) * rnd(0, 1.5) * s), vel: V(Math.cos(w) * v, rnd(1.5, 5) * s, Math.sin(w) * v), acc: -0.35, drag: 0.8, wind: 0.5, wirr: 5,
        size: rnd(0.05, 0.1), sizeEnd: 0.03, life: rnd(1.8, 4.5), fadeIn: 0.02, fadeOut: 0.55, tint: [5.5, 1.9 + rnd(-0.5, 0.6), 0.45], rot: 0 }); }
  }
  // Explosion mit Feuerball (Fahrzeug, Munition, Treibstoff)
  explosion(x, y, z, s, boden) {
    this.blitz(x, y + 2.2 * s, z, s); this.fahnen(x, y + 1, z, s, Math.round(FAHNEN.je * Math.min(1.5, 0.6 + 0.5 * s)), STAUBTON.stahl, true); this.bank(x, y, z, s, STAUBTON.erde, boden); this.glut(x, y + 1.5, z, Math.round(22 * s), Math.sqrt(s));
  }
  // Granat- oder Bombeneinschlag ohne großen Feuerball (client/truemmer.mjs); s 1–3
  einschlag(p, s, boden, haus) {
    const g = [0.7, 1, 1.5][s - 1] ?? 1, ton = haus ? STAUBTON.haus : STAUBTON.erde, y = Math.max(p[1], boden);
    this.blitz(p[0], y + 1.2, p[2], g * 0.9); this.fahnen(p[0], y + 0.5, p[2], g, 4 + 2 * s, ton, false); this.bank(p[0], y, p[2], g, ton, boden - 0.2);
  }
  // Lichter für den Rauch, die stärksten zuerst: [{ p, c, k, r }]
  lichter(aus) { for (const b of this.blitze) { const k = blitzStaerke(b.t, b.s); if (k > 0.04) aus.push({ p: b.p, c: [1, 0.55 + 0.12 * Math.exp(-b.t * 6), 0.22], k, r: BLITZ.weit[0] + BLITZ.weit[1] * b.s }); } }
  schritt(dt, hoerer) {
    for (const b of this.blitze) b.t += dt; while (this.blitze[0]?.t > BLITZ.bis) this.blitze.shift();
    const F = this.f, w = wind.feuer;
    for (let i = this.wurf.length - 1; i >= 0; i--) {
      const q = this.wurf[i]; q.t += dt; const br = Math.exp(-0.35 * dt);
      q.vx *= br; q.vz *= br; q.vy = q.vy * br - G * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      if (q.t >= q.T || q.y < F.boden(q.x, q.z, -1e3) - 0.1) { this.wurf[i] = this.wurf[this.wurf.length - 1]; this.wurf.pop(); continue; }
      const rest = 1 - q.t / q.T;
      for (q.n = Math.min(3, q.n + dt / FAHNEN.takt); q.n >= 1; q.n--) {
        const zur = q.n - 1, gr = (0.6 + 0.6 * rest) * Math.sqrt(q.s);   // verteilt über den Weg dieses Bildes
        F.spur.emit({ pos: V(q.x - q.vx * dt * zur * 0.5, q.y - q.vy * dt * zur * 0.5, q.z - q.vz * dt * zur * 0.5), size: gr, sizeEnd: gr * rnd(3, 4.4), life: rnd(1.1, 2.2), vel: V(q.vx * 0.08 + w.x * 0.2, q.vy * 0.06, q.vz * 0.08 + w.z * 0.2), drag: 1.2, acc: -0.15, wind: 0.5,
          spin: rnd(-0.3, 0.3), fadeIn: 0.05, fadeOut: 0.3, tint: q.ton, alpha: 0.35 + 0.35 * rest, span: 36, grow: 0.8 });
        if (q.heiss && q.t < 0.55) F.glut.emit({ pos: V(q.x, q.y, q.z), size: 0.22, sizeEnd: 0.05, life: 0.28, fadeIn: 0.02, fadeOut: 0.3, tint: [6, 2.4, 0.5], rot: 0 });
      }
    }
    // Glut über brennenden Wracks und Häusern in der Nähe
    this.glutT += dt; if (this.glutT > 0.12) {
      const T = this.glutT; this.glutT = 0; let n = 0;
      for (const [l, h, st] of [[F.wracks, 1.5, 9], [F.haeuser, 5, 12]]) for (const q of l.values()) {
        if (n > 5) break; const d = Math.hypot(q.x - hoerer.x, q.z - hoerer.z); if (d > 130 || !(F.brennt(q) > 0.1)) continue;
        n++; if (Math.random() < st * T) this.glut(q.x, (q.y ?? q.y0) + h, q.z, 1, 1);
      }
    }
    // wie viel Staub steht um die Kamera (0…1)? Sonnenstrahlen sind darin deutlicher zu sehen
    let m = 0; for (const p of F.bank.p) { const d2 = (p.x - hoerer.x) ** 2 + (p.z - hoerer.z) ** 2; if (d2 < 3600) m += 1 - d2 / 3600; }
    this.staub += (Math.min(1, m / 16) - this.staub) * Math.min(1, dt * 1.5);
  }
  leeren() { this.wurf.length = this.blitze.length = 0; this.staub = 0; }
}

// ---- Nachbearbeitung: Sonnenstrahlen und Bewegungsunschärfe (client/nachbild.mjs) -----------------------------------------------------------------------------------
export const STRAHLEN = { teiler: 4, grund: 0.42, staub: 0.7, rand: 1.7 };   // Viertelauflösung; Stärke bei klarer Luft, dazu je Staub; Abstand der Sonne von der Bildmitte (−1…1), ab dem nichts mehr zu sehen ist
export const strahlKraft = (sonneKraft, staub, x, y) => Math.max(0, sonneKraft) * (STRAHLEN.grund + STRAHLEN.staub * staub) * Math.max(0, Math.min(1, (STRAHLEN.rand - Math.hypot(x, y)) / 0.8));
export const STRAHLEN_FS = `varying vec2 vUv; uniform sampler2D tBild, tTiefe; uniform vec2 sonne; uniform float seitenV;
void main() {
  vec2 m = floor( mod( gl_FragCoord.xy, 4.0 ) * 0.5 ), d = ( sonne - vUv ) / 24.0, u = vUv + d * ( m.x * 2.0 + m.y + 0.5 ) * 0.25; float s = 0.0, w = 1.0;   // Versatz in 2 × 2 Blöcken: hebt sich in den vier Proben des Schlussbildes genau auf
  for ( int i = 0; i < 24; i ++ ) {   // Weg zur Sonne: wo der Himmel frei ist, kommt Licht; Häuser, Bäume und Rauch werfen Schatten
    if ( u.x > 0.0 && u.x < 1.0 && u.y > 0.0 && u.y < 1.0 && texture2D( tTiefe, u ).x > 0.99999 ) {
      float l = dot( texture2D( tBild, u ).rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); vec2 q = ( sonne - u ) * vec2( seitenV, 1.0 );
      float e = dot( q, q ); s += ( smoothstep( 0.15, 1.1, l ) * exp( - e * 3.4 ) + 2.2 * exp( - e * 90.0 ) ) * w;   // heller Himmel, dazu die Sonne selbst: an Dachkanten und Bäumen entstehen Lichtbahnen
    }
    w *= 0.965; u += d;
  }
  gl_FragColor = vec4( vec3( s / 24.0 ), 1.0 );
}`;
// Weichzeichner des Leuchtens (UnrealBloomPass): dort endet die Glocke schon bei einer Streuung – um sehr helles Feuer stand darum eine blasse Scheibe mit scharfem Rand. Hier läuft sie fast bis null aus.
export function glockeWeich(radius) { const s = radius / 2.4, r = Math.exp(-0.5 * (radius / s) ** 2), k = Array.from({ length: radius }, (_, i) => Math.exp(-0.5 * i * i / (s * s)) - r), sum = k[0] + 2 * k.slice(1).reduce((a, b) => a + b, 0); return k.map(v => v / sum); }   // − r: am Rand wirklich null, sonst blieb beim ersten Blitz eine blasse Kreisscheibe
export const VOLL_VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

// blende: Anteil des Bildes, den der „Verschluss“ offen ist; nah: bis hierher (m) bleibt alles scharf (eigene Figur, eigenes Fahrzeug); max: längste Spur (Anteil der Bildhöhe)
export const UNSCHAERFE = { blende: 0.42, max: 0.028, nah: [3, 9], nahFahrzeug: [12, 26], sprung: 4, dreh: 0.6, zoom: 38 };
// Darf dieses Bild verwischt werden? weg = Kameraweg seit dem letzten Bild (m), dreh = Drehung (rad), fov = Bildwinkel (Grad)
export const unschaerfeAn = (weg, dreh, fov) => weg < UNSCHAERFE.sprung && dreh < UNSCHAERFE.dreh && fov >= UNSCHAERFE.zoom && (weg > 0.0008 || dreh > 0.0004);
const VERWISCHEN = `vec4 c = texture2D( tDiffuse, vUv ); float verwischt = 0.0;
			if ( bewegung > 0.0 ) {
				float z = texture2D( tTiefe, vUv ).x; vec4 q = bewMat * vec4( vec3( vUv, z ) * 2.0 - 1.0, 1.0 );
				vec2 zug = ( vUv - ( q.xy / q.w * 0.5 + 0.5 ) ) * bewegung * smoothstep( bewNah.x, bewNah.y, bewNF.x * bewNF.y / ( bewNF.y - z * ( bewNF.y - bewNF.x ) ) );
				float lang = length( zug * vec2( seitenV, 1.0 ) ); if ( lang > ${UNSCHAERFE.max.toFixed(3)} ) zug *= ${UNSCHAERFE.max.toFixed(3)} / lang;
				if ( lang > 0.0007 ) {
					float v = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5; vec3 su = c.rgb;
					for ( int i = 0; i < 6; i ++ ) su += texture2D( tDiffuse, vUv + zug * ( ( float( i ) + 0.5 + v ) / 6.0 - 0.5 ) ).rgb;
					c.rgb = su / 7.0; verwischt = smoothstep( 0.002, 0.012, lang );
				}
			}`;
export const schlussUniforms = () => ({ tStrahlen: { value: null }, strahlen: { value: 0 }, strahlPx: { value: new THREE.Vector2(0.004, 0.007) }, strahlFarbe: { value: V(1, 0.9, 0.7) }, bewMat: { value: new THREE.Matrix4() }, bewegung: { value: 0 }, bewNF: { value: new THREE.Vector2(0.1, 1000) }, bewNah: { value: new THREE.Vector2(...UNSCHAERFE.nah) } });
// setzt die beiden Teile in den schon erweiterten Schlussshader ein
export function schlussErweitern(fs, { strahlen = false, unschaerfe = false }) {
  if (!strahlen && !unschaerfe) return fs;
  fs = tausch(fs, 'uniform vec3 stimmung, sonne;', 'uniform vec3 stimmung, sonne; uniform sampler2D tStrahlen; uniform float strahlen, bewegung; uniform vec2 strahlPx; uniform vec3 strahlFarbe; uniform mat4 bewMat; uniform vec2 bewNF, bewNah;');
  if (unschaerfe) { fs = tausch(fs, 'vec4 c = texture2D( tDiffuse, vUv );', VERWISCHEN); fs = tausch(fs, 'mix( vec3( 1.0 ), a.rgb, aoStaerke )', 'mix( vec3( 1.0 ), a.rgb, aoStaerke * ( 1.0 - 0.6 * verwischt ) )'); }
  if (strahlen) fs = tausch(fs, 'float weich = max( druck, zielRand );', 'if ( strahlen > 0.0 ) {   // vier weiche Proben über 4 × 4 Punkte: das Streumuster des Strahlen-Durchgangs mittelt sich weg\n\t\t\t\tfloat st = 0.0; for ( int i = 0; i < 4; i ++ ) st += texture2D( tStrahlen, vUv + strahlPx * vec2( i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0 ) ).r;\n\t\t\t\tc.rgb += strahlFarbe * st * 0.25 * strahlen;\n\t\t\t}\n\t\t\tfloat weich = max( druck, zielRand );');
  return fs;
}
