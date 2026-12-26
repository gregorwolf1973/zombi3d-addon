// 0.98.0 Nachbearbeitung (nur Mittel/Hoch, nie auf „niedrig“ = Tablet): Bloom für Feuer, Ambient Occlusion (GTAO) und leichte Vignette.
// Reine Zahlenlogik steht oben (im Test ohne Browser prüfbar), der EffectComposer wird erst gebaut und geladen, wenn er gebraucht wird – auf „niedrig“ wird nie ein Byte davon geholt.
// nach = 0: nichts (direkt auf den Schirm), 1: Bloom nur solange Feuer im Bild ist, 2: GTAO + Bloom (+ Vignette) immer.
import { glockeWeich } from './glocke.mjs';

export const NACH_AUS = 0, NACH_FEUER = 1, NACH_VOLL = 2;
export const BLOOM = { staerke: 0.32, radius: 0.55, schwelle: 1.05 };   // Schwelle über 1: nur wirklich helles (Feuer, Mündungsfeuer, Funken) leuchtet, sonnenbeschienene Wände nicht
export const VIGNETTE = { innen: 0.45, dunkel: 0.38 };   // multiplikativ abdunkeln ab 45 % Abstand von der Mitte, am Rand um 38 % (die three.js-Vignette mischt zu Grau und hellt Schwarz auf)
// 16.12. Schattierung, Leuchten und Randabdunklung rechnet der letzte Durchgang (Ausgabe) gleich mit, statt fünfmal nacheinander das ganze Bild zu lesen und zu schreiben. Auf Geräten mit
// gemeinsamem Speicher (Laptop-Grafik, Tablet) bremst jeder solche Durchgang auch den Prozessor. Rechnung wie vorher: × mix(1, AO), + Leuchten, × Rand, dann Tonwerte.
export const SCHLUSS = {
  uniforms: { tAO: { value: null }, aoStaerke: { value: 0 }, aoNebel: { value: [1e8, 2e8, 0.1, 1000] }, tLeuchten: { value: null }, leuchten: { value: 0 }, innen: { value: VIGNETTE.innen }, dunkel: { value: 0 },
    druck: { value: 0 }, zielRand: { value: 0 }, stimmung: { value: [0, 0, 0] }, korn: { value: 0 }, kornZeit: { value: 0 }, sonne: { value: [0, 0, 0] }, tTiefe: { value: null }, seitenV: { value: 1 } },
  kopf: 'uniform sampler2D tDiffuse, tAO, tLeuchten, tTiefe; uniform float aoStaerke, leuchten, innen, dunkel, druck, zielRand, korn, kornZeit, seitenV; uniform vec3 stimmung, sonne; uniform vec4 aoNebel;',   // aoNebel: Nebel nah, fern, Kamera nah, fern (m)
  farbe: `vec4 c = texture2D( tDiffuse, vUv );
			if ( aoStaerke > 0.0 ) {   // 26.12. Wo Nebel davorliegt, keine Eckenschatten: Sie kommen erst nach dem Nebel aufs Bild und zeichneten im Schneesturm ferne Bäume und Häuser dunkel nach
				float tiefe = aoNebel.z * aoNebel.w / max( aoNebel.w - texture2D( tTiefe, vUv ).x * ( aoNebel.w - aoNebel.z ), 1e-4 );
				vec4 a = texture2D( tAO, vUv ); a.rgb = mix( a.rgb, vec3( 1.0 ), smoothstep( aoNebel.x, aoNebel.y, tiefe ) );
				c.rgb *= mix( vec3( 1.0 ), a.rgb, aoStaerke );   // diese Zeile ändert client/gefechtsbild.mjs auf Ultra
			}
			if ( leuchten > 0.0 ) { vec4 b = texture2D( tLeuchten, vUv ); c.rgb += b.rgb * b.a; }
			float weich = max( druck, zielRand );
			if ( weich > 0.0 ) {
				vec2 v = vUv - 0.5; float b = weich * smoothstep( 0.12, 0.55, length( v * vec2( 1.0, 0.8 ) ) ) * 0.007;
				if ( b > 0.0 ) { vec2 o = normalize( v + 1e-5 ) * b, q = vec2( - o.y, o.x );
					c.rgb = ( c.rgb * 2.0 + texture2D( tDiffuse, vUv + o ).rgb + texture2D( tDiffuse, vUv - o ).rgb + texture2D( tDiffuse, vUv + q ).rgb + texture2D( tDiffuse, vUv - q ).rgb ) / 6.0; }
				if ( druck > 0.0 ) { float y = dot( c.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); c.rgb = mix( c.rgb, vec3( y ), druck * 0.45 ); }
			}
			if ( dunkel > 0.0 ) { float r = length( ( vUv - 0.5 ) * vec2( 1.0, 0.8 ) ) * 1.6; c.rgb *= 1.0 - dunkel * smoothstep( innen, 1.1, r ); }
			gl_FragColor = c;`,
  // 19.12. Paket B: nach Tonwerten und sRGB (also auf den Bildschirmfarben) Sonnenreflex, Farbstimmung und Filmkorn – je nur, wenn der Wert nicht 0 ist
  ende: `
			if ( sonne.z > 0.0 ) {
				float sicht = 0.0; vec2 s = sonne.xy, e = vec2( 0.006, 0.0 ), f = vec2( 0.0, 0.006 );
				sicht += texture2D( tTiefe, s ).x >= 0.99999 ? 0.2 : 0.0; sicht += texture2D( tTiefe, s + e ).x >= 0.99999 ? 0.2 : 0.0; sicht += texture2D( tTiefe, s - e ).x >= 0.99999 ? 0.2 : 0.0;
				sicht += texture2D( tTiefe, s + f ).x >= 0.99999 ? 0.2 : 0.0; sicht += texture2D( tTiefe, s - f ).x >= 0.99999 ? 0.2 : 0.0;
				if ( sicht > 0.0 ) {
					vec2 a = ( vUv - s ) * vec2( seitenV, 1.0 ), achse = 0.5 - s; float k = sonne.z * sicht;
					vec3 l = vec3( 1.0, 0.86, 0.62 ) * 0.16 * exp( - length( a ) * 7.0 ) + vec3( 1.0, 0.9, 0.75 ) * 0.05 * exp( - abs( a.y ) * 90.0 ) * exp( - abs( a.x ) * 3.0 );
					vec2 g1 = ( vUv - ( s + achse * 0.7 ) ) * vec2( seitenV, 1.0 ), g2 = ( vUv - ( s + achse * 1.3 ) ) * vec2( seitenV, 1.0 ), g3 = ( vUv - ( s + achse * 1.75 ) ) * vec2( seitenV, 1.0 );
					l += vec3( 0.55, 0.8, 1.0 ) * 0.055 * ( 1.0 - smoothstep( 0.02, 0.03, length( g1 ) ) ) + vec3( 1.0, 0.7, 0.45 ) * 0.045 * ( 1.0 - smoothstep( 0.045, 0.06, length( g2 ) ) )
						+ vec3( 0.6, 1.0, 0.75 ) * 0.035 * ( 1.0 - smoothstep( 0.07, 0.09, length( g3 ) ) );
					gl_FragColor.rgb += l * k;
				}
			}
			if ( stimmung.x != 0.0 || stimmung.y != 0.0 || stimmung.z != 0.0 ) {
				vec3 cg = gl_FragColor.rgb; float y = dot( cg, vec3( 0.2126, 0.7152, 0.0722 ) );
				cg = mix( vec3( y ), cg, 1.0 + stimmung.y );
				cg = ( cg - 0.5 ) * ( 1.0 + stimmung.z ) + 0.5;
				cg *= vec3( 1.0 + 0.05 * stimmung.x, 1.0 + 0.01 * stimmung.x, 1.0 - 0.06 * stimmung.x );
				gl_FragColor.rgb = clamp( cg, 0.0, 1.0 );
			}
			if ( korn > 0.0 ) {
				float n = fract( sin( dot( gl_FragCoord.xy + vec2( 37.0, 17.0 ) * kornZeit, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5;
				float y = dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); gl_FragColor.rgb = clamp( gl_FragColor.rgb + n * korn * ( 1.2 - y ), 0.0, 1.0 );
			}
		`,
};
// Eigenen Schlussteil in den OutputShader von three.js einsetzen (Kopf, Farbe vor den Tonwerten, Ende nach sRGB vor der letzten Klammer)
export function schlussShader(fs) {
  const ende = fs.lastIndexOf('}'), neu = fs.replace('uniform sampler2D tDiffuse;', SCHLUSS.kopf).replace('gl_FragColor = texture2D( tDiffuse, vUv );', SCHLUSS.farbe);
  if (!neu.includes('aoStaerke > 0.0') || !neu.includes(SCHLUSS.kopf) || !fs.includes('sRGBTransferOETF') || ende < 0) throw new Error('OutputShader hat sich geändert');
  const e2 = neu.lastIndexOf('}'); return neu.slice(0, e2) + SCHLUSS.ende + neu.slice(e2);
}
// 19.12. Paket B (nur „Hoch“ und „Ultra“, wo das Zwischenbild immer läuft – auf „Mittel“ käme es nur mit Feuer im Bild und würde springen):
// Farbstimmung je Tageszeit, Wetter und Gefechtslage, leichtes Filmkorn, weicher Bildrand beim Zielen über Kimme und Korn, Sonnenreflex.
// tag 0…1 (1 = heller Tag), trueb 0…1 (Regen + Nebel), gefecht 0…1 (client/beschuss.mjs). Rückgabe [Wärme, Sättigung, Kontrast] (0 = unverändert)
export const STIMMUNG = { warm: 0.6, kalt: 0.9, satt: 0.08, grau: 0.28, nachtGrau: 0.15, kontrast: 0.05, gefechtKontrast: 0.08, korn: 0.022, kornNacht: 0.018, zielRand: 0.6, flare: 0.9 };
export function stimmungFuer(tag, trueb, gefecht) {
  const S = STIMMUNG, klar = 1 - trueb;
  return [S.warm * tag * klar - S.kalt * (1 - tag), S.satt * tag * klar - S.grau * trueb - S.nachtGrau * (1 - tag), S.kontrast * klar + S.gefechtKontrast * gefecht];
}
export const kornFuer = tag => STIMMUNG.korn + STIMMUNG.kornNacht * (1 - tag);
export const AO = { radius: 1.1, abstufung: 1.4, staerke: 0.9, aufloesung: 0.5 };   // aufloesung (0.99.27): Anteil der Bildgröße für GTAO und Entrauschen
export const FEUER_NACHLAUF = 1.2;   // s: Bloom bleibt nach dem letzten sichtbaren Feuer noch kurz an (kein Flackern beim Wegschauen)

// Soll der Composer jetzt zeichnen? nach = Stufe, feuerT = Sekunden seit dem letzten sichtbaren Feuer, aus = Nachtsicht o. Ä. zeichnet selbst,
// weich (0.99.37) = Rauch oder Staub im Bild: auf „mittel“ dann auch ohne Feuer (nur für die Tiefe der weichen Teilchen, ohne Bloom)
export function nachbildAn(nach, feuerT, aus = false, weich = false) {
  if (aus || !(nach > 0)) return false;
  return nach >= NACH_VOLL || feuerT < FEUER_NACHLAUF || !!weich;
}
export const bloomAn = (nach, feuerT) => nach >= NACH_VOLL || feuerT < FEUER_NACHLAUF;

export class Nachbild {
  constructor(renderer, scene, kamera, teile = {}) {   // teile { gefecht, unschaerfe } (26.12., client/ultra.mjs TEIL)
    Object.assign(this, { renderer, scene, kamera, teile }); this.teilchen = null; this.rauchVorSchatten = null; this.nach = 0; this.feuerT = 1e9; this.c = null; this.baut = null; this.fehler = false; this.letzteGroesse = '';
  }
  // 21.12. für client/vorwaermen.mjs durchgaengeUebersetzen: [Material, Vollbild-Netz, Bildziel] je Durchgang (GTAO, Entrauschen, Bloom), so wie render sie zeichnet
  durchgaenge() {
    if (!this.c) return [];
    const { ao, bloom } = this, a = ao.fsQuad?._mesh, b = bloom.fsQuad?._mesh, H = bloom.renderTargetsHorizontal;
    return [[ao.gtaoMaterial, a, ao.gtaoRenderTarget], [ao.pdMaterial, a, ao.pdRenderTarget], [bloom.materialHighPassFilter, b, bloom.renderTargetBright],
      ...bloom.separableBlurMaterials.map((m, i) => [m, b, H[i]]), [bloom.compositeMaterial, b, H[0]], ...(this.strahlen ? [[this.strahlen.mat, this.strahlen.netz, this.strahlen.ziel]] : [])];
  }
  stufeSetzen(nach) { this.nach = nach; if (nach > 0 && !this.c && !this.baut) this.vorbereiten(); if (this.c) this.einstellen(); }
  // die Module erst jetzt laden (dynamisches import: auf „niedrig“ nie)
  vorbereiten() {
    this.baut ??= (async () => {
      try {
        const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { GTAOPass }, { OutputPass }] = await Promise.all([
          import('./lib/jsm/postprocessing/EffectComposer.js'), import('./lib/jsm/postprocessing/RenderPass.js'), import('./lib/jsm/postprocessing/UnrealBloomPass.js'),
          import('./lib/jsm/postprocessing/GTAOPass.js'), import('./lib/jsm/postprocessing/OutputPass.js')]);
        const THREE = await import('three'), r = this.renderer, g = r.getDrawingBufferSize(this.gv = new THREE.Vector2());
        const ziel = new THREE.WebGLRenderTarget(g.x, g.y, { type: THREE.HalfFloatType, samples: r.capabilities.isWebGL2 ? 4 : 0, depthTexture: new THREE.DepthTexture(g.x, g.y) });   // Kantenglättung wie auf dem Schirm; Tiefe für GTAO gleich mit (kein zweiter Szenendurchgang für Normalen)
        // 16.12. nur die Welt braucht die vierfache Kantenglättung: die folgenden Durchgänge (ein bildfüllendes Dreieck) laufen in zwei einfache Puffer statt jedes Mal vierfach zu zeichnen und aufzulösen
        const c = new EffectComposer(r, new THREE.WebGLRenderTarget(g.x, g.y, { type: THREE.HalfFloatType, depthBuffer: false })); c.setPixelRatio(1); c.setSize(g.x, g.y); this.ziel = ziel;
        c.swapBuffers = () => { const gelesen = c.readBuffer; c.readBuffer = c.writeBuffer; c.writeBuffer = gelesen === ziel ? (c.readBuffer === c.renderTarget1 ? c.renderTarget2 : c.renderTarget1) : gelesen; };
        const T = this.teile, GB = this.gb = T.gefecht || T.unschaerfe ? await import('./gefechtsbild.mjs') : null;   // 26.12. client/gefechtsbild.mjs, nur wenn gewählt
        const bild = new RenderPass(this.scene, this.kamera), ao = new GTAOPass(this.scene, this.kamera, g.x, g.y, { depthTexture: ziel.depthTexture });
        // wie GTAOPass.render ohne das Mischen ins Bild; die Tiefe liegt im Ziel der Welt (gelesener Puffer)
        ao.render = (rr, wb, rb) => {
          const u = ao.gtaoMaterial.uniforms, k = ao.camera; u.tDepth.value = ao.pdMaterial.uniforms.tDepth.value = rb.depthTexture; u.cameraNear.value = k.near; u.cameraFar.value = k.far;
          u.cameraProjectionMatrix.value.copy(k.projectionMatrix); u.cameraProjectionMatrixInverse.value.copy(k.projectionMatrixInverse); u.cameraWorldMatrix.value.copy(k.matrixWorld);
          ao.renderPass(rr, ao.gtaoMaterial, ao.gtaoRenderTarget, 0xffffff, 1.0); ao.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(k.projectionMatrixInverse); ao.renderPass(rr, ao.pdMaterial, ao.pdRenderTarget, 0xffffff, 1.0);
          this.rauchVorSchatten?.(ao.pdRenderTarget, rb);   // 25.12. hinter Rauch keine Eckenschatten (client/szene.mjs)
        }; ao.needsSwap = false;
        const aoGroesse = ao.setSize.bind(ao); ao.setSize = (w, h) => aoGroesse(Math.max(1, Math.round(w * AO.aufloesung)), Math.max(1, Math.round(h * AO.aufloesung))); ao.setSize(g.x, g.y);   // 0.99.27 halbe Auflösung (Tiefe in voller): ein Viertel der Pixelarbeit, AO ist ohnehin weich
        ao.updateGtaoMaterial({ radius: AO.radius, distanceExponent: AO.abstufung, thickness: 1, scale: 1.0, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
        ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 8 });
        const bloom = new UnrealBloomPass(new THREE.Vector2(g.x / 2, g.y / 2), BLOOM.staerke, BLOOM.radius, BLOOM.schwelle);   // halbe Auflösung: billiger, weicher
        // wie UnrealBloomPass.render ohne das Mischen ins Bild
        bloom.render = (rr, wb, rb) => {
          const q = bloom.fsQuad, H = bloom.renderTargetsHorizontal, V = bloom.renderTargetsVertical, alt = rr.autoClear, deck = rr.getClearAlpha(); rr.getClearColor(bloom._oldClearColor); rr.autoClear = false; rr.setClearColor(bloom.clearColor, 0);
          const in_ = (mat, ziel2) => { q.material = mat; rr.setRenderTarget(ziel2); rr.clear(); q.render(rr); };
          bloom.highPassUniforms.tDiffuse.value = rb.texture; bloom.highPassUniforms.luminosityThreshold.value = bloom.threshold; in_(bloom.materialHighPassFilter, bloom.renderTargetBright);
          let quelle = bloom.renderTargetBright;
          for (let i = 0; i < bloom.nMips; i++) { const m = bloom.separableBlurMaterials[i], u = m.uniforms; u.colorTexture.value = quelle.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; in_(m, H[i]); u.colorTexture.value = H[i].texture; u.direction.value = UnrealBloomPass.BlurDirectionY; in_(m, V[i]); quelle = V[i]; }
          const c2 = bloom.compositeMaterial.uniforms; c2.bloomStrength.value = bloom.strength; c2.bloomRadius.value = bloom.radius; c2.bloomTintColors.value = bloom.bloomTintColors; in_(bloom.compositeMaterial, H[0]);
          rr.setClearColor(bloom._oldClearColor, deck); rr.autoClear = alt;
        };
        for (const m of bloom.separableBlurMaterials) m.uniforms.gaussianCoefficients.value = glockeWeich(m.uniforms.gaussianCoefficients.value.length);   // 26.12. ohne scharfen Rand
        const aus = new OutputPass(), sch = this.schluss = aus.uniforms; for (const [k, v] of Object.entries(SCHLUSS.uniforms)) sch[k] = { value: v.value }; sch.tAO.value = ao.pdRenderTarget.texture; sch.tLeuchten.value = bloom.renderTargetsHorizontal[0].texture;
        aus.material.fragmentShader = schlussShader(aus.material.fragmentShader); sch.tTiefe.value = ziel.depthTexture;
        // 26.12. Sonnenstrahlen und Bewegungsunschärfe (client/gefechtsbild.mjs): nur wenn gewählt, sonst bleibt der Schlussshader Zeichen für Zeichen gleich
        const strahlen = this.strahlen = T.gefecht ? await this.strahlenBauen(THREE, g) : null;
        if (GB) { for (const [k, v] of Object.entries(GB.schlussUniforms())) sch[k] = v; if (strahlen) sch.tStrahlen.value = strahlen.ziel.texture; aus.material.fragmentShader = GB.schlussErweitern(aus.material.fragmentShader, { strahlen: !!strahlen, unschaerfe: !!T.unschaerfe }); }
        if (T.unschaerfe) this.vorher = { an: false, vp: new THREE.Matrix4(), jetzt: new THREE.Matrix4(), inv: new THREE.Matrix4(), ort: new THREE.Vector3(), dreh: new THREE.Quaternion() };
        // 0.99.37 Rauch und Staub gleich nach der Welt ins selbe Ziel, mit dessen Tiefe als Textur (client/szene.mjs partikelZeichnen)
        const teil = { enabled: true, needsSwap: false, clear: false, renderToScreen: false, setSize() {}, dispose() {}, render: (rr, wb, rb) => this.teilchen?.(rb) };
        for (const p of [bild, teil, ao, bloom, ...(strahlen ? [strahlen] : []), aus]) c.addPass(p);
        Object.assign(this, { c, bild, ao, bloom, aus }); this.einstellen(); this.beiFertig?.();   // 0.99.54 Vorwärmer: Programme fürs Zwischenbild
      } catch (e) { this.fehler = true; console.warn('Nachbearbeitung nicht verfügbar:', e.message); }
    })();
    return this.baut;
  }
  // Durchgang „Strahlen“: Viertelauflösung, liest Bild und Tiefe der Welt samt Rauch
  async strahlenBauen(THREE, g) {
    const { STRAHLEN, STRAHLEN_FS, VOLL_VS } = this.gb, { FullScreenQuad } = await import('./lib/jsm/postprocessing/Pass.js'), ziel = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const mat = new THREE.ShaderMaterial({ vertexShader: VOLL_VS, fragmentShader: STRAHLEN_FS, depthTest: false, depthWrite: false, uniforms: { tBild: { value: null }, tTiefe: { value: null }, sonne: { value: new THREE.Vector2() }, seitenV: { value: 1 } } }), q = new FullScreenQuad(mat);
    const p = { enabled: true, needsSwap: false, clear: false, renderToScreen: false, ziel, mat, netz: q._mesh, dispose() { ziel.dispose(); mat.dispose(); }, setSize: (w, h) => ziel.setSize(Math.max(1, Math.round(w / STRAHLEN.teiler)), Math.max(1, Math.round(h / STRAHLEN.teiler))),
      render: (rr, wb, rb) => { mat.uniforms.tBild.value = rb.texture; mat.uniforms.tTiefe.value = this.ziel.depthTexture; mat.uniforms.seitenV.value = this.schluss.seitenV.value; this.schluss.strahlPx.value.set(1 / ziel.width, 1 / ziel.height); rr.setRenderTarget(ziel); q.render(rr); } };
    p.setSize(g.x, g.y); return p;
  }
  // Kamerabewegung seit dem letzten Bild für die Unschärfe; Sprünge (Teleport, Kamerawechsel, langer Hänger) und Zielfernrohr bleiben scharf
  bewegungRechnen(dt) {
    const v = this.vorher, u = this.schluss, k = this.kamera; if (!v) return; const { UNSCHAERFE, unschaerfeAn } = this.gb;
    v.jetzt.multiplyMatrices(k.projectionMatrix, k.matrixWorldInverse); const p = v.p ??= v.ort.clone(), d = v.d ??= v.dreh.clone(); p.setFromMatrixPosition(k.matrixWorld); d.setFromRotationMatrix(k.matrixWorld);
    const an = v.an && dt < 0.12 && unschaerfeAn(p.distanceTo(v.ort), d.angleTo(v.dreh), k.fov);
    if (an) { u.bewMat.value.multiplyMatrices(v.vp, v.inv.copy(v.jetzt).invert()); u.bewNF.value.set(k.near, k.far); u.bewNah.value.set(...(this.imFahrzeug ? UNSCHAERFE.nahFahrzeug : UNSCHAERFE.nah)); }
    u.bewegung.value = an ? UNSCHAERFE.blende : 0; v.vp.copy(v.jetzt); v.ort.copy(p); v.dreh.copy(d); v.an = true;
  }
  einstellen() { if (!this.c) return; const voll = this.nach >= NACH_VOLL; this.ao.enabled = voll; this.schluss.dunkel.value = voll ? VIGNETTE.dunkel : 0; this.bloom.enabled = true; }
  // Rückgabe true: der Composer hat das Bild auf den Schirm gezeichnet
  rendern(dt, feuerSicht, aus = false, weich = false) {
    this.feuerT = feuerSicht ? 0 : this.feuerT + dt;
    if (!nachbildAn(this.nach, this.feuerT, aus || this.fehler, weich)) { if (this.vorher) this.vorher.an = false; return false; }
    if (!this.c) { this.vorbereiten(); return false; }
    const g = this.renderer.getDrawingBufferSize(this.gv), k = g.x + 'x' + g.y;
    if (k !== this.letzteGroesse) { this.letzteGroesse = k; this.c.setSize(g.x, g.y); this.ziel.setSize(g.x, g.y); const d = this.ziel.depthTexture; if (d.image.width !== g.x || d.image.height !== g.y) { d.image.width = g.x; d.image.height = g.y; d.dispose(); } }
    this.paketB(dt); this.bewegungRechnen(dt);
    this.bloom.enabled = bloomAn(this.nach, this.feuerT); this.schluss.leuchten.value = this.bloom.enabled ? 1 : 0; this.schluss.aoStaerke.value = this.ao.enabled ? AO.staerke : 0; { const f = this.scene.fog, k = this.kamera; this.schluss.aoNebel.value = f ? [f.near, Math.max(f.far, f.near + 1), k.near, k.far] : [1e8, 2e8, k.near, k.far]; } this.c.readBuffer = this.ziel; this.c.writeBuffer = this.c.renderTarget1; this.c.render(dt); return true;
  }
  // 19.12. Paket B: Werte setzt client/spiel.mjs (tag, trueb, gefecht, druck, zielRand, sonneRichtung, sonneKraft); auf „Mittel“ bleibt alles aus
  paketB(dt) {
    const u = this.schluss, voll = this.nach >= NACH_VOLL, tag = this.tag ?? 1, st = voll ? stimmungFuer(tag, this.trueb ?? 0, this.gefecht ?? 0) : [0, 0, 0];
    u.stimmung.value = st; u.korn.value = voll && !this.ohneKorn ? kornFuer(tag) : 0; u.kornZeit.value = (u.kornZeit.value + dt * 7.3) % 100;
    u.druck.value = voll ? this.druck ?? 0 : 0; u.zielRand.value = voll ? (this.zielRand ?? 0) * STIMMUNG.zielRand : 0;
    const g = this.gv; u.seitenV.value = g.x / Math.max(1, g.y);
    let sz = 0, st2 = 0; const d = this.sonneRichtung, k = this.kamera;
    if (voll && d && (this.sonneKraft ?? 0) > 0.02) {
      const p = this._sp ??= k.position.clone(); p.copy(d).multiplyScalar(1000).add(k.position).project(k);
      if (this.strahlen && p.z < 1) { st2 = this.gb.strahlKraft(this.sonneKraft, this.staub ?? 0, p.x, p.y); this.strahlen.mat.uniforms.sonne.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5); }
      if (p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1) { sz = STIMMUNG.flare * this.sonneKraft * (1 - Math.max(0, Math.hypot(p.x, p.y) - 0.6) / 0.6); u.sonne.value = [p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, Math.max(0, sz)]; }
    }
    if (!(sz > 0)) u.sonne.value = [0, 0, 0];
    if (this.strahlen) { u.strahlen.value = st2; this.strahlen.enabled = st2 > 0.004; if (this.sonnenFarbe) u.strahlFarbe.value.set(this.sonnenFarbe.r, this.sonnenFarbe.g, this.sonnenFarbe.b); }
  }
  freigeben() { this.c?.dispose?.(); this.ziel?.dispose(); this.c = null; this.baut = null; }
}
