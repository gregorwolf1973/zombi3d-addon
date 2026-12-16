// 0.98.0 Nachbearbeitung (nur Mittel/Hoch, nie auf „niedrig“ = Tablet): Bloom für Feuer, Ambient Occlusion (GTAO) und leichte Vignette.
// Reine Zahlenlogik steht oben (im Test ohne Browser prüfbar), der EffectComposer wird erst gebaut und geladen, wenn er gebraucht wird – auf „niedrig“ wird nie ein Byte davon geholt.
// nach = 0: nichts (direkt auf den Schirm), 1: Bloom nur solange Feuer im Bild ist, 2: GTAO + Bloom (+ Vignette) immer.
export const NACH_AUS = 0, NACH_FEUER = 1, NACH_VOLL = 2;
export const BLOOM = { staerke: 0.32, radius: 0.55, schwelle: 1.05 };   // Schwelle über 1: nur wirklich helles (Feuer, Mündungsfeuer, Funken) leuchtet, sonnenbeschienene Wände nicht
export const VIGNETTE = { innen: 0.45, dunkel: 0.38 };   // multiplikativ abdunkeln ab 45 % Abstand von der Mitte, am Rand um 38 % (die three.js-Vignette mischt zu Grau und hellt Schwarz auf)
// 16.12. Schattierung, Leuchten und Randabdunklung rechnet der letzte Durchgang (Ausgabe) gleich mit, statt fünfmal nacheinander das ganze Bild zu lesen und zu schreiben. Auf Geräten mit
// gemeinsamem Speicher (Laptop-Grafik, Tablet) bremst jeder solche Durchgang auch den Prozessor. Rechnung wie vorher: × mix(1, AO), + Leuchten, × Rand, dann Tonwerte.
export const SCHLUSS = {
  uniforms: { tAO: { value: null }, aoStaerke: { value: 0 }, tLeuchten: { value: null }, leuchten: { value: 0 }, innen: { value: VIGNETTE.innen }, dunkel: { value: 0 } },
  kopf: 'uniform sampler2D tDiffuse, tAO, tLeuchten; uniform float aoStaerke, leuchten, innen, dunkel;',
  farbe: `vec4 c = texture2D( tDiffuse, vUv );
			if ( aoStaerke > 0.0 ) { vec4 a = texture2D( tAO, vUv ); c.rgb *= mix( vec3( 1.0 ), a.rgb, aoStaerke ); }
			if ( leuchten > 0.0 ) { vec4 b = texture2D( tLeuchten, vUv ); c.rgb += b.rgb * b.a; }
			if ( dunkel > 0.0 ) { float r = length( ( vUv - 0.5 ) * vec2( 1.0, 0.8 ) ) * 1.6; c.rgb *= 1.0 - dunkel * smoothstep( innen, 1.1, r ); }
			gl_FragColor = c;`,
};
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
  constructor(renderer, scene, kamera) {
    Object.assign(this, { renderer, scene, kamera }); this.teilchen = null; this.nach = 0; this.feuerT = 1e9; this.c = null; this.baut = null; this.fehler = false; this.letzteGroesse = '';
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
        const bild = new RenderPass(this.scene, this.kamera), ao = new GTAOPass(this.scene, this.kamera, g.x, g.y, { depthTexture: ziel.depthTexture });
        // wie GTAOPass.render ohne das Mischen ins Bild; die Tiefe liegt im Ziel der Welt (gelesener Puffer)
        ao.render = (rr, wb, rb) => {
          const u = ao.gtaoMaterial.uniforms, k = ao.camera; u.tDepth.value = ao.pdMaterial.uniforms.tDepth.value = rb.depthTexture; u.cameraNear.value = k.near; u.cameraFar.value = k.far;
          u.cameraProjectionMatrix.value.copy(k.projectionMatrix); u.cameraProjectionMatrixInverse.value.copy(k.projectionMatrixInverse); u.cameraWorldMatrix.value.copy(k.matrixWorld);
          ao.renderPass(rr, ao.gtaoMaterial, ao.gtaoRenderTarget, 0xffffff, 1.0); ao.pdMaterial.uniforms.cameraProjectionMatrixInverse.value.copy(k.projectionMatrixInverse); ao.renderPass(rr, ao.pdMaterial, ao.pdRenderTarget, 0xffffff, 1.0);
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
        const aus = new OutputPass(), sch = this.schluss = aus.uniforms; for (const [k, v] of Object.entries(SCHLUSS.uniforms)) sch[k] = { value: v.value }; sch.tAO.value = ao.pdRenderTarget.texture; sch.tLeuchten.value = bloom.renderTargetsHorizontal[0].texture;
        const fs = aus.material.fragmentShader; aus.material.fragmentShader = fs.replace('uniform sampler2D tDiffuse;', SCHLUSS.kopf).replace('gl_FragColor = texture2D( tDiffuse, vUv );', SCHLUSS.farbe); if (!aus.material.fragmentShader.includes('aoStaerke > 0.0') || !aus.material.fragmentShader.includes(SCHLUSS.kopf)) throw new Error('OutputShader hat sich geändert');
        // 0.99.37 Rauch und Staub gleich nach der Welt ins selbe Ziel, mit dessen Tiefe als Textur (client/szene.mjs partikelZeichnen)
        const teil = { enabled: true, needsSwap: false, clear: false, renderToScreen: false, setSize() {}, dispose() {}, render: (rr, wb, rb) => this.teilchen?.(rb) };
        for (const p of [bild, teil, ao, bloom, aus]) c.addPass(p);
        Object.assign(this, { c, bild, ao, bloom, aus }); this.einstellen(); this.beiFertig?.();   // 0.99.54 Vorwärmer: Programme fürs Zwischenbild
      } catch (e) { this.fehler = true; console.warn('Nachbearbeitung nicht verfügbar:', e.message); }
    })();
    return this.baut;
  }
  einstellen() { if (!this.c) return; const voll = this.nach >= NACH_VOLL; this.ao.enabled = voll; this.schluss.dunkel.value = voll ? VIGNETTE.dunkel : 0; this.bloom.enabled = true; }
  // Rückgabe true: der Composer hat das Bild auf den Schirm gezeichnet
  rendern(dt, feuerSicht, aus = false, weich = false) {
    this.feuerT = feuerSicht ? 0 : this.feuerT + dt;
    if (!nachbildAn(this.nach, this.feuerT, aus || this.fehler, weich)) return false;
    if (!this.c) { this.vorbereiten(); return false; }
    const g = this.renderer.getDrawingBufferSize(this.gv), k = g.x + 'x' + g.y;
    if (k !== this.letzteGroesse) { this.letzteGroesse = k; this.c.setSize(g.x, g.y); this.ziel.setSize(g.x, g.y); const d = this.ziel.depthTexture; if (d.image.width !== g.x || d.image.height !== g.y) { d.image.width = g.x; d.image.height = g.y; d.dispose(); } }
    this.bloom.enabled = bloomAn(this.nach, this.feuerT); this.schluss.leuchten.value = this.bloom.enabled ? 1 : 0; this.schluss.aoStaerke.value = this.ao.enabled ? AO.staerke : 0; this.c.readBuffer = this.ziel; this.c.writeBuffer = this.c.renderTarget1; this.c.render(dt); return true;
  }
  freigeben() { this.c?.dispose?.(); this.ziel?.dispose(); this.c = null; this.baut = null; }
}
