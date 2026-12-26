// 0.64.0 Effekte, die sich aus dem Spielgeschehen ergeben (nur Optik): brennende Zombies im Molotow, Material der Einschläge, Staub und Spuren hinter
// Fahrzeugen, Regen und Morgennebel. Schwache Grafikstufe (Tablet): kein Regen, weniger brennende Zombies.
import { amContainer } from '../gemeinsam/hafen.mjs';
import { aufDach } from '../gemeinsam/hochdach.mjs';
import { nassUntergrund } from '../gemeinsam/nassboden.mjs';
import { winterGras } from './winterfarbe.mjs';
import { NASS } from './gezeichnetboden.mjs';
import * as THREE from 'three';
import { Flammen } from './feuer.mjs';
import { MOLOTOW, brandStaerke } from '../gemeinsam/granaten.mjs';
import { untergrund } from '../gemeinsam/boden.mjs';
import { UG } from '../gemeinsam/tiefgarage.mjs';
import { ART } from './rauchpool.mjs';
export const STAUB_FAHNE = { ab: 1.5, takt: 0.14, boden: { schotter: 1, wald: 0.75, gras: 0.4, asphalt: 0.08, beton: 0.08, holz: 0 } };   // m/s, s, Anteil je Untergrund
import { FAHRZEUGE, FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';
import { ZOMBIE_ANIM } from '../gemeinsam/regeln.mjs';
import { BORA, wetterZustand, windGrund, boe, windMitBoe } from '../gemeinsam/wetter.mjs';
import { infoLaden } from './info.mjs';
const WINDART = typeof document !== 'undefined' ? (await infoLaden()).level?.wind ?? null : null;   // 25.12. Kertsch: Seewind, 26.12. Wetrowsk: Bora
import { wind, windSetzen } from './wind.mjs';
import { SCHNEE } from './winterfarbe.mjs';
import { Schneefall } from './schneefall.mjs';

const BRENNT_NACH = 5;               // s brennt ein Zombie nach, wenn er die Fläche verlässt
const BRENNEN_MAX = 14, BRENNEN_SCHWACH = 6;
const SPUR_MAX = 700, SPUR_BLEIBT = 45;   // Spurstücke; s bis verblasst
const TROPFEN = 1500, REGEN_KASTEN = [34, 18, 34];
const LIEGT = new Set([ZOMBIE_ANIM.indexOf('sterben'), ZOMBIE_ANIM.indexOf('liegen')]);

class Spuren {
  constructor(scene) {
    this.pos = new Float32Array(SPUR_MAX * 12); this.farbe = new Float32Array(SPUR_MAX * 16); this.alter = new Float32Array(SPUR_MAX).fill(1e9); this.deck = new Float32Array(SPUR_MAX); this.k = 0;
    const g = new THREE.BufferGeometry(), idx = [];
    for (let i = 0; i < SPUR_MAX; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.farbe, 4));
    this.netz = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    this.netz.frustumCulled = false; this.netz.renderOrder = 1; scene.add(this.netz); this.uhr = 0;
  }
  // Stück von a nach b (je [x, y, z]), quer = halbe Breite als [x, z]
  neu(a, b, quer, deck) {
    const i = this.k++ % SPUR_MAX;
    this.pos.set([a[0] - quer[0], a[1], a[2] - quer[1], a[0] + quer[0], a[1], a[2] + quer[1], b[0] + quer[0], b[1], b[2] + quer[1], b[0] - quer[0], b[1], b[2] - quer[1]], i * 12);
    this.alter[i] = 0; this.deck[i] = deck; this.faerben(i); this.netz.geometry.attributes.position.needsUpdate = true;
  }
  faerben(i) { const a = this.deck[i] * Math.max(0, Math.min(1, (SPUR_BLEIBT - this.alter[i]) / (SPUR_BLEIBT * 0.5))); for (let e = 0; e < 4; e++) this.farbe.set([0.03, 0.022, 0.014, a], i * 16 + e * 4); this.netz.geometry.attributes.color.needsUpdate = true; }
  aktualisieren(dt) {
    if ((this.uhr += dt) < 0.5) return;
    for (let i = 0; i < SPUR_MAX; i++) if (this.alter[i] < SPUR_BLEIBT) { this.alter[i] += this.uhr; this.faerben(i); }
    this.uhr = 0;
  }
}

function regenNetz(scene) {
  const p = new Float32Array(TROPFEN * 6), ende = new Float32Array(TROPFEN * 2);
  for (let i = 0; i < TROPFEN; i++) { const q = [Math.random() * REGEN_KASTEN[0], Math.random() * REGEN_KASTEN[1], Math.random() * REGEN_KASTEN[2]]; p.set(q, i * 6); p.set(q, i * 6 + 3); ende[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aEnde', new THREE.BufferAttribute(ende, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uZeit: { value: 0 }, uStaerke: { value: 0 }, uHell: { value: 1 }, uFarbe: { value: new THREE.Color(0.72, 0.78, 0.86) } },
    vertexShader: `attribute float aEnde; uniform float uZeit; varying float vA; varying float vNah;
      const vec3 K = vec3(${REGEN_KASTEN.map(v => v.toFixed(1)).join(', ')});
      void main() {
        vec3 w = mod(position + vec3(1.2, -13.0, 0.5) * uZeit - cameraPosition, K) - K * 0.5 + cameraPosition;
        w += vec3(0.05, -0.55, 0.02) * aEnde; float dk = distance(w, cameraPosition); vA = (1.0 - aEnde * 0.7) * smoothstep(0.8, 2.5, dk); vNah = 1.0 - smoothstep(2.5, 9.0, dk);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: `uniform float uStaerke; uniform float uHell; uniform vec3 uFarbe; varying float vA; varying float vNah; void main() { gl_FragColor = vec4(uFarbe * (1.0 + 0.25 * vNah) * uHell, (0.26 + 0.14 * vNah) * uStaerke * vA); }` });   // 19.12. Gregor: „Regen zu hell, besonders nachts oder bei trübem Wetter“ – Farbe vom Himmel (Nebelfarbe), blasser
  const l = new THREE.LineSegments(g, mat); l.frustumCulled = false; l.renderOrder = 11; scene.add(l); return l;
}

export class Wirkungen {
  // fahr: () => Fahrzeugliste; panzer: () => Postenpanzer; feuer: () => Brandflächen [{ p, t }]
  constructor({ szene, gelaende, daten, effekte, ton, fahr, panzer, feuer, rauch = () => null, wetterWahl = '', lautRegen = () => 1, wetterEingabe = () => ({ abs: 13, o: {} }), windEigen = () => false, windTempo = () => {} }) {
    this.kollision = daten?.kollision ?? null;
    Object.assign(this, { szene, gelaende, daten, effekte, ton, fahr, panzer, feuer, rauch, wetterWahl, lautRegen, wetterEingabe, windEigen, windTempo });
    this.windG = [0.5, 0.3]; this.windSaat = 0;
    this.flammen = new Flammen(szene.scene, BRENNEN_MAX * 3); this.brennt = new Map(); this.spuren = new Spuren(szene.scene); this.raeder = new Map();
    this.schneefall = SCHNEE ? new Schneefall(szene.scene) : null;   // 26.12. Wetrowsk
    this.regen = regenNetz(szene.scene); this.zeit = 0; this.wetterT = 0; this.w = { regen: 0, nebel: 0, b: 0 }; this.rauschen = null;
    effekte.material = (p, art) => this.material(p, art);
    // 22.12. Untergrund und Bodenhöhe für Dreckspritzer und Mündungsdruck (client/effekte.mjs): nass → 'schlamm'/'wasser' (gemeinsam/nassboden.mjs)
    effekte.untergrund = (x, z, y = Infinity) => { if (gelaende.tg?.untenAn(x, y, z) || (y < Infinity && gelaende.hoch?.bei(x, y, z))) return 'beton';   // 24.12. Tiefgarage
      const innen = (daten.innen?.hausAn(x, z) ?? -1) >= 0, b = untergrund(daten.boden, daten.innen, x, z, 0); if (innen) return b;
      const n = nassUntergrund(daten, x, z, b, false).boden; if (n === 'wasser' || n === 'schlamm' || b === 'asphalt' || b === 'beton' || b === 'holz') return n;
      // 22.12. Gregor („Schüsse in den Schlamm zeigen teilweise Blätter“): der sichtbare Schlamm (client/schlammbild.mjs) reicht weiter als der nasse – dort spritzt Matsch oder fliegen Schollen, nie Gras und Laub
      const [m, w] = daten.schlamm?.an(x, z) ?? [0, 0]; if (m >= 0.3) return m * w >= 0.28 ? 'schlamm' : 'acker'; return n; };
    effekte.grasTon = (x, z) => { const c = this.wiese?.()?.mat?.color; return winterGras(c ? [c.r, c.g, c.b] : [0.085, 0.105, 0.04], x, z); };
    effekte.hoehe = (x, z, y = Infinity) => { const D = y < Infinity ? gelaende.hoch?.an(x, z) : null; return D && y > D.y - 0.6 ? D.y : Math.max(gelaende.hoeheAn(x, z, gelaende.tg?.untenAn(x, y, z) ? UG : 0), gelaende.meer ?? -Infinity); };   /* LVL3: auf dem Wasserspiegel, nicht am Meeresgrund */ effekte.auge = () => szene.kamera?.position;
  }
  schwach() { return (this.szene.stufe?.effekte ?? 1) < 0.7; }
  boden(x, z) { return untergrund(this.daten.boden, this.daten.innen, x, z, 0); }
  // woraus besteht, was getroffen wurde? (client/effekte.mjs)
  material(p, art) {
    if (art === 'baum') return 'holz';
    if (this.gelaende.tg?.untenAn(p[0], p[1], p[2]) && art !== 'auto') return 'stein';   // 24.12. Tiefgarage: alles Beton
    if (art === 'boden') return this.boden(p[0], p[2]) === 'beton' ? 'stein' : 'erde';
    for (const f of this.fahr()) if (Math.hypot(f.x - p[0], f.z - p[2]) < (FAHRZEUGE[f.art]?.l ?? 5) / 2 + 0.3) return 'blech';
    if (art === 'wand' && this.kollision?.containerBis && amContainer(this.kollision, p[0], p[2])) return 'blech';   // LVL3: Container am Kai
    return 'putz';
  }
  brennen(dt, zombies, hoehe) {
    const flaechen = this.feuer();
    if (flaechen.length) for (const z of zombies) for (const f of flaechen) {
      const r = MOLOTOW.radius * (0.5 + 0.5 * brandStaerke(f.t));
      if (Math.abs(z.x - f.p[0]) < r && Math.abs(z.z - f.p[2]) < r && Math.hypot(z.x - f.p[0], z.z - f.p[2]) < r) { this.brennt.set(z.id, BRENNT_NACH); break; }
    }
    let n = 0; const max = this.schwach() ? BRENNEN_SCHWACH : BRENNEN_MAX;
    if (this.brennt.size) {
      const da = new Map(zombies.map(z => [z.id, z]));
      for (const [id, rest] of this.brennt) {
        const z = da.get(id), neu = rest - dt; if (!z || neu <= 0) { this.brennt.delete(id); continue; } this.brennt.set(id, neu);
        if (n++ >= max) continue;
        const y = hoehe(z.x, z.z), a = Math.min(1, neu / 1.5), s = (Number(String(id).replace(/\D/g, '')) * 0.618) % 1;
        if (LIEGT.has(z.anim)) for (const [v, b] of [[-0.45, 0.6], [0.1, 0.8], [0.55, 0.5]]) this.flammen.setze(z.x + Math.sin(z.blick) * v, y, z.z + Math.cos(z.blick) * v, b, b * 0.9, s + v, a);
        else { this.flammen.setze(z.x + 0.08, y + 0.05, z.z, 0.75, 1.15, s, a); this.flammen.setze(z.x - 0.1, y + 0.75, z.z + 0.05, 0.6, 0.95, s + 0.37, a); this.flammen.setze(z.x, y + 1.35, z.z - 0.04, 0.38, 0.6, s + 0.71, a * 0.85); }
        if (Math.random() < dt * 5) this.effekte.funken.ausstossen(z.x, y + 1.2, z.z, 2, { streu: 0.6, auf: 2, leben: 0.6 });
      }
    }
    this.flammen.fertig(dt);
  }
  // 12.12. Gregor: Kettenfahrzeuge wirbeln beim Fahren Staub auf, besonders auf Schotter und Erde – weiche Wolken (Rauchpool) hinter beiden Ketten,
  // Menge nach Untergrund und Tempo, bei Regen kaum; alle STAUB_FAHNE.takt s ein Schub
  staubFahne(r, punkte, ux, uz, v) {
    const pool = this.rauch?.(); if (!pool || v < STAUB_FAHNE.ab) return;
    const jetzt = this.zeit ?? 0, seit = jetzt - (r.fahneT ?? -1e9); if (seit >= 0 && seit < STAUB_FAHNE.takt) return; r.fahneT = jetzt;   // zeit läuft nach 3600 s über
    const [x, , z] = punkte[0], f = (STAUB_FAHNE.boden[this.boden(x, z)] ?? 0.15) * (1 - 0.85 * Math.min(1, this.w.regen ?? 0)) * Math.min(1.6, v / 6); if (f < 0.05) return;
    const kam = this.szene.kamera.position; if (Math.abs(kam.x - x) > 160 || Math.abs(kam.z - z) > 160) return;
    pool.boden = this.gelaende.hoeheAn(x, z);
    for (const p of punkte) for (let i = 0, n = pool.zahl(f > 0.6 ? 2 : 1); i < n; i++) {
      const j = () => Math.random() - 0.5;
      pool.neu(ART.STAUB, p[0] - ux * 0.8 + j() * 0.6, p[1] + 0.4, p[2] - uz * 0.8 + j() * 0.6, -ux * v * 0.15 + j() * 0.8, 0.45 + Math.random() * 0.5, -uz * v * 0.15 + j() * 0.8,
        0.9, 3 + Math.random() * 2, Math.min(0.55, 0.22 + 0.3 * f), 3 + Math.random() * 1.8, 1.1, 0.05);
    }
  }
  // ein Fahrzeug an (x, z), Breite b; kette: Panzer (breite Spur, auch auf Asphalt)
  fahrzeug(k, x, z, laenge, breite, kette, dt, staub = true) {
    let r = this.raeder.get(k); if (!r) { this.raeder.set(k, { x, z, t: 0, punkte: null }); return; }
    const dx = x - r.x, dz = z - r.z, d = Math.hypot(dx, dz); r.t += dt;
    if (d > 6) { r.x = x; r.z = z; r.punkte = null; r.t = 0; return; }   // versetzt (neues Spiel)
    if (d < 0.7) { if (r.t > 1) { r.x = x; r.z = z; r.t = 0; r.punkte = null; } return; }
    const v = d / r.t, ux = dx / d, uz = dz / d, weich = this.boden(x, z) !== 'beton', deck = weich ? 0.38 : kette ? 0.16 : 0;
    const punkte = [-1, 1].map(s => { const px = x - ux * laenge * 0.35 + uz * s * breite * 0.4, pz = z - uz * laenge * 0.35 - ux * s * breite * 0.4; return [px, this.gelaende.hoeheAn(px, pz) + 0.035, pz]; });
    const quer = [uz * (kette ? 0.27 : 0.11), -ux * (kette ? 0.27 : 0.11)];
    if (deck && r.punkte) punkte.forEach((p, i) => this.spuren.neu(r.punkte[i], p, quer, deck));
    if (staub && v > (kette ? 0.8 : 4) && (weich || kette)) for (const p of punkte) this.effekte.staub.ausstossen(p[0] - ux * 0.5, p[1] + 0.2, p[2] - uz * 0.5, weich ? Math.min(5, 1 + Math.round(v / 3)) : 1, { streu: 0.8, auf: 0.9, leben: weich ? 1.1 : 0.6 });
    if (kette) this.staubFahne(r, punkte, ux, uz, v);
    r.punkte = deck ? punkte : null; r.x = x; r.z = z; r.t = 0;
  }
  fahrzeuge(dt, v) {
    for (const f of this.fahr()) { const m = FAHRZEUGE[f.art]; if (m && Math.abs(f.v) > 0.5 && Math.abs(f.x - v.x) < 90 && Math.abs(f.z - v.z) < 90) this.fahrzeug('f' + f.k, f.x, f.z, m.l, m.b, FAHRKLASSE[f.art] === 'panzer', dt); }
    this.panzer().forEach((p, i) => { if (p?.o) this.fahrzeug('p' + i, p.x, p.z, 6.5, 3.2, true, dt, false); });   // Staub macht dort schon client/militaerklient.mjs
    this.spuren.aktualisieren(dt);
  }
  regenTon(staerke) {
    const ton = this.ton(), ctx = ton?.listener?.context; if (!ctx || ctx.state !== 'running' || (!this.rauschen && staerke < 0.01)) return;
    if (!this.rauschen) {
      const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.002 ? 1 : 0.35);
      const q = ctx.createBufferSource(), hoch = ctx.createBiquadFilter(), tief = ctx.createBiquadFilter(), laut = ctx.createGain(); q.buffer = b; q.loop = true; hoch.type = 'highpass'; hoch.frequency.value = 500; tief.type = 'lowpass'; tief.frequency.value = 5000; laut.gain.value = 0;
      q.connect(hoch).connect(tief).connect(laut).connect(ton.listener.getInput()); q.start(); this.rauschen = laut;
    }
    // 0.90.1 nur bei Änderung: in jedem Bild ein neues Automationsereignis ließ die Zeitleiste wachsen (Regen bremste das Spiel)
    const ziel = Math.round(staerke * 0.16 * this.lautRegen() * 200) / 200;   // 0.90.2 eigener Regler „Regen“ im Spielmenü
    if (ziel === this.rauschenZiel) return;
    this.rauschenZiel = ziel; this.rauschen.gain.cancelScheduledValues(ctx.currentTime); this.rauschen.gain.setTargetAtTime(ziel, ctx.currentTime, 0.4);
  }
  wetterSchritt(dt, v, stunde) {
    if ((this.wetterT -= dt) <= 0) {
      this.wetterT = 0.5;
      // 0.98.0 Gregor: Bewölkung b, Schauer und Morgennebel aus der Spielzeit (gemeinsam/wetter.mjs); ?wetter=aus (heiter, kein Regen/Nebel), regen, nebel, klar, bedeckt, trueb
      const W = this.wetterWahl, e = this.wetterEingabe(), z = ['klar', 'bedeckt', 'trueb'].includes(W) ? wetterZustand(e.abs, { ...e.o, lage: W }) : wetterZustand(e.abs, e.o);
      const ziel = W === 'aus' ? { regen: 0, nebel: 0, b: 0.35 } : W === 'regen' ? { regen: 1, nebel: 0, b: 0.95 } : W === 'nebel' ? { regen: 0, nebel: 1, b: 0.5 } : W === 'sturm' ? { regen: 0, nebel: BORA.nebel, b: 0.97, schnee: 1, sturm: 1 } : W === 'schnee' ? { regen: 0, nebel: 0, b: 0.8, schnee: 0.5, sturm: 0 } : z;
      this.w = { ...ziel, b: this.w.b > 0 || this.w.regen > 0 ? this.w.b + (ziel.b - this.w.b) * 0.4 : ziel.b };   // Wechsel der Lage ohne Sprung
      this.szene.wetterSetzen(this.w.regen, this.w.nebel, this.w.b, this.w.sturm);
      this.nass ??= this.w.regen;   // Start mitten im Regen: schon nass
      this.windG = windGrund(e.abs, ziel, e.o?.saat ?? 0, WINDART); this.windSaat = e.o?.saat ?? 0;   // 12.12. Wind zum Wetter (gemeinsam/wetter.mjs)
    }
    this.windSchritt();
    // 12.12. nasser Boden und Pfützen (client/gezeichnetboden.mjs): bei Regen in 1–3 min nass, trocknet danach in etwa 15 min; Pfützen erst bei viel Nässe, auf schwachen Geräten keine
    if (this.nass != null) { const r = this.w.regen; this.nass = r > 0.05 ? Math.min(1, this.nass + dt * r / 90) : Math.max(0, this.nass - dt / 900); NASS.value.set(this.nass, this.schwach() ? 0 : Math.max(0, Math.min(1, (this.nass - 0.3) / 0.6))); }
    const drinnen = !aufDach(v.ebene) && (this.daten.innen?.hausAn(v.x, v.z) ?? -1) >= 0, sicht = this.schwach() ? 0 : this.w.regen;
    this.zeit = (this.zeit + dt) % 3600;
    const u = this.regen.material.uniforms; u.uZeit.value = this.zeit; u.uStaerke.value = sicht; u.uHell.value = 1 - 0.35 * this.szene.dunkel; const nf = this.szene.scene.fog?.color; if (nf) u.uFarbe.value.copy(nf).convertLinearToSRGB().multiplyScalar(1.12).addScalar(0.02);   // Tropfen spiegeln den Himmel: nachts fast schwarz, trüb grau
    this.regen.visible = sicht > 0.01 && !drinnen;
    this.regenTon(this.w.regen * (drinnen ? 0.35 : 1));
    this.schneefall?.aktualisieren(dt, this.w, [wind.x, wind.z], { drinnen, farbe: nf, hell: 1 - this.szene.dunkel, ton: this.ton(), laut: this.lautRegen(), schwach: this.schwach(), hoehe: this.szene.renderer?.domElement?.height ?? 800 });
  }
  // jedes Bild: Grundwind + Böe auf Rauch, Feuer und Pflanzen (am Schießstand stellt das Menü den Wind, windEigen)
  windSchritt() {
    if (this.windEigen()) return;
    const [x, z] = windMitBoe(this.windG, boe(performance.now() / 1000, this.windSaat), WINDART);
    windSetzen(x, z, this.windG[0], this.windG[1]); wind.duenner = 0; this.windTempo(Math.hypot(x, z));
  }
  aktualisieren(dt, zombies, v, stunde, hoehe) { this.brennen(dt, zombies, hoehe); this.fahrzeuge(dt, v); this.wetterSchritt(dt, v, stunde); }
}
