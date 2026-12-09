// 0.98.0 Nachbearbeitung (nur Mittel/Hoch, nie auf „niedrig“ = Tablet): Bloom für Feuer, Ambient Occlusion (GTAO) und leichte Vignette.
// Reine Zahlenlogik steht oben (im Test ohne Browser prüfbar), der EffectComposer wird erst gebaut und geladen, wenn er gebraucht wird – auf „niedrig“ wird nie ein Byte davon geholt.
// nach = 0: nichts (direkt auf den Schirm), 1: Bloom nur solange Feuer im Bild ist, 2: GTAO + Bloom (+ Vignette) immer.
export const NACH_AUS = 0, NACH_FEUER = 1, NACH_VOLL = 2;
export const BLOOM = { staerke: 0.32, radius: 0.55, schwelle: 1.05 };   // Schwelle über 1: nur wirklich helles (Feuer, Mündungsfeuer, Funken) leuchtet, sonnenbeschienene Wände nicht
export const VIGNETTE = { innen: 0.45, dunkel: 0.38 };   // multiplikativ abdunkeln ab 45 % Abstand von der Mitte, am Rand um 38 % (die three.js-Vignette mischt zu Grau und hellt Schwarz auf)
export const VIGNETTE_SHADER = {
  uniforms: { tDiffuse: { value: null }, innen: { value: VIGNETTE.innen }, dunkel: { value: VIGNETTE.dunkel } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
  fragmentShader: 'uniform sampler2D tDiffuse; uniform float innen, dunkel; varying vec2 vUv; void main() { vec4 c = texture2D( tDiffuse, vUv ); float r = length( ( vUv - 0.5 ) * vec2( 1.0, 0.8 ) ) * 1.6; c.rgb *= 1.0 - dunkel * smoothstep( innen, 1.1, r ); gl_FragColor = c; }',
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
        const [{ EffectComposer }, { RenderPass }, { UnrealBloomPass }, { GTAOPass }, { ShaderPass }, { OutputPass }] = await Promise.all([
          import('./lib/jsm/postprocessing/EffectComposer.js'), import('./lib/jsm/postprocessing/RenderPass.js'), import('./lib/jsm/postprocessing/UnrealBloomPass.js'),
          import('./lib/jsm/postprocessing/GTAOPass.js'), import('./lib/jsm/postprocessing/ShaderPass.js'), import('./lib/jsm/postprocessing/OutputPass.js')]);
        const THREE = await import('three'), r = this.renderer, g = r.getDrawingBufferSize(this.gv = new THREE.Vector2());
        const ziel = new THREE.WebGLRenderTarget(g.x, g.y, { type: THREE.HalfFloatType, samples: r.capabilities.isWebGL2 ? 4 : 0, depthTexture: new THREE.DepthTexture(g.x, g.y) });   // Kantenglättung wie auf dem Schirm; Tiefe für GTAO gleich mit (kein zweiter Szenendurchgang für Normalen)
        const c = new EffectComposer(r, ziel); c.setPixelRatio(1); c.setSize(g.x, g.y);
        const bild = new RenderPass(this.scene, this.kamera), ao = new GTAOPass(this.scene, this.kamera, g.x, g.y, { depthTexture: ziel.depthTexture });
        const aoRender = ao.render.bind(ao);   // die Tiefe liegt abwechselnd in einem der beiden Puffer des Composers: je Bild den gerade gezeichneten nehmen
        ao.render = (rr, wb, rb, ...a) => { ao.gtaoMaterial.uniforms.tDepth.value = ao.pdMaterial.uniforms.tDepth.value = rb.depthTexture; return aoRender(rr, wb, rb, ...a); };
        const aoGroesse = ao.setSize.bind(ao); ao.setSize = (w, h) => aoGroesse(Math.max(1, Math.round(w * AO.aufloesung)), Math.max(1, Math.round(h * AO.aufloesung))); ao.setSize(g.x, g.y);   // 0.99.27 halbe Auflösung (Tiefe in voller): ein Viertel der Pixelarbeit, AO ist ohnehin weich
        ao.output = GTAOPass.OUTPUT.Default; ao.blendIntensity = AO.staerke; ao.updateGtaoMaterial({ radius: AO.radius, distanceExponent: AO.abstufung, thickness: 1, scale: 1.0, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
        ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1, rings: 2, samples: 8 });
        const bloom = new UnrealBloomPass(new THREE.Vector2(g.x / 2, g.y / 2), BLOOM.staerke, BLOOM.radius, BLOOM.schwelle);   // halbe Auflösung: billiger, weicher
        const vig = new ShaderPass(VIGNETTE_SHADER);
        const aus = new OutputPass();
        // 0.99.37 Rauch und Staub gleich nach der Welt ins selbe Ziel, mit dessen Tiefe als Textur (client/szene.mjs partikelZeichnen)
        const teil = { enabled: true, needsSwap: false, clear: false, renderToScreen: false, setSize() {}, dispose() {}, render: (rr, wb, rb) => this.teilchen?.(rb) };
        for (const p of [bild, teil, ao, bloom, vig, aus]) c.addPass(p);
        Object.assign(this, { c, bild, ao, bloom, vig, aus }); this.einstellen(); this.beiFertig?.();   // 0.99.54 Vorwärmer: Programme fürs Zwischenbild
      } catch (e) { this.fehler = true; console.warn('Nachbearbeitung nicht verfügbar:', e.message); }
    })();
    return this.baut;
  }
  einstellen() { if (!this.c) return; const voll = this.nach >= NACH_VOLL; this.ao.enabled = voll; this.vig.enabled = voll; this.bloom.enabled = true; }
  // Rückgabe true: der Composer hat das Bild auf den Schirm gezeichnet
  rendern(dt, feuerSicht, aus = false, weich = false) {
    this.feuerT = feuerSicht ? 0 : this.feuerT + dt;
    if (!nachbildAn(this.nach, this.feuerT, aus || this.fehler, weich)) return false;
    if (!this.c) { this.vorbereiten(); return false; }
    const g = this.renderer.getDrawingBufferSize(this.gv), k = g.x + 'x' + g.y;
    if (k !== this.letzteGroesse) { this.letzteGroesse = k; this.c.setSize(g.x, g.y); for (const t of [this.c.renderTarget1, this.c.renderTarget2]) { const d = t.depthTexture; if (d && (d.image.width !== g.x || d.image.height !== g.y)) { d.image.width = g.x; d.image.height = g.y; d.dispose(); } } }
    this.bloom.enabled = bloomAn(this.nach, this.feuerT); this.c.render(dt); return true;
  }
  freigeben() { this.c?.dispose?.(); this.c = null; this.baut = null; }
}
