// Evakuierung im Client (P3): Anzeige oben in der Mitte (Funkruf, Wartezeit mit Richtung und Entfernung zum Treffpunkt, Einsteigen), Lichtsäule am Treffpunkt,
// der heranfahrende Bus (vorhandenes Busmodell; gesperrte Fläche für die Vorhersage, sobald er steht), E am Bus und das Abschlussbild.
// Stand vom Server ('evak', 'abschluss', 'neu'; server/evakuierung.mjs).
import { schlussBauen } from './feldzugklient.mjs';
import * as THREE from 'three';
import { lichtsaeule } from './lichtsaeule.mjs';
import { modellLage } from './weltobjekte.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { stueck } from '../gemeinsam/innenstuecke.mjs';

const $ = id => document.getElementById(id);
const BORD_REICH = 3, FUNK_WEIT = 8, SAEULE_H = 90;
const uhr = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export class EvakKlient {
  constructor({ netz, scene, gelaende, kollision, innen, weltobjekte }) {
    Object.assign(this, { netz, scene, gelaende, kollision, innen });
    this.stand = { phase: 'aus' }; this.t = 1; this.bus = null; this.lage = null; this.ergebnis = null; this.beiNeu = () => {};
    this.modell = weltobjekte.fahrzeuge?.modelle.get('bus') ?? null;
    this.safe = innen?.haeuser.find(h => h.plan.lager) ?? null;
    this.el = $('evak'); this.text = $('evak-text'); this.knopf = $('evak-knopf');
    this.knopf.onclick = () => { this.netz.senden2(this.knopf.dataset.art); this.knopf.blur(); };
    this.saeule = lichtsaeule({ radius: 1.2, hoehe: SAEULE_H, farbe: 0x3ee07a, deckung: 0.4, ecken: 14 }); scene.add(this.saeule);
    netz.ereignis.evak = m => this.setzen(m);
    netz.ereignis.abschluss = m => this.abschluss(m);
    netz.ereignis.neu = () => { this.ergebnis = null; $('abschluss').hidden = true; this.beiNeu(); };
    $('abschluss-zu').onclick = () => { $('abschluss').hidden = true; };
  }
  get drin() { return !!((this.netz.ich?.flags ?? 0) & 32); }
  get offen() { return !$('abschluss').hidden; }
  setzen(m) {
    const alt = this.stand; this.stand = m; this.t = 1;
    this.saeule.visible = !!m.treff && ['warten', 'anfahrt', 'einsteigen'].includes(m.phase);
    if (this.saeule.visible) this.saeule.position.set(m.treff[0], this.gelaende.hoeheAn(m.treff[0], m.treff[1]) + SAEULE_H / 2, m.treff[1]);
    if (m.bus) {
      const [x, z, w, steht] = m.bus;
      if (!this.bus) { this.bus = this.bauen(); this.scene.add(this.bus); this.lage = { x, z, w }; }
      this.ziel = { x, z, w };
      this.kollision.sperre = steht ? stueck(x, z, Math.sin(w), Math.cos(w), FAHRZEUGE.bus.l / 2, FAHRZEUGE.bus.b / 2) : null;
    } else { if (this.bus) { this.scene.remove(this.bus); this.bus = null; } this.kollision.sperre = null; }
    if (alt.erledigt !== m.erledigt || alt.noetig !== m.noetig || alt.phase !== m.phase) this.kopfzeile();
    if (m.phase !== 'sieg' && m.phase !== 'gescheitert') this.ergebnis = null;
  }
  // Überschrift der Aufgabenliste: Fortschritt bis zum Funkruf
  kopfzeile() {
    const k = document.querySelector('#aufgaben .kopf'), m = this.stand; if (!k) return;
    k.textContent = m.phase === 'aufgaben' && m.noetig ? `Aufgaben · Funkruf ${m.erledigt}/${m.noetig}` : 'Aufgaben';
  }
  bauen() {
    const g = new THREE.Group(), l = FAHRZEUGE.bus.l;
    if (this.modell) { const lage = modellLage(this.modell, l), k = this.modell.clone(true); k.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); const innen = new THREE.Group(); innen.scale.setScalar(lage.f); innen.position.set(lage.x, lage.y, lage.z); innen.add(k); g.add(innen); }
    else { const k = new THREE.Mesh(new THREE.BoxGeometry(FAHRZEUGE.bus.b, 2.8, l), new THREE.MeshLambertMaterial({ color: 0xd9a521 })); k.position.y = 1.5; g.add(k); }
    return g;
  }
  abstandBus(v) {
    const b = this.stand.bus; if (!b) return Infinity;
    const dx = v.x - b[0], dz = v.z - b[1], u = Math.sin(b[2]), w = Math.cos(b[2]);
    return Math.hypot(Math.max(Math.abs(dx * u + dz * w) - FAHRZEUGE.bus.l / 2, 0), Math.max(Math.abs(dx * w - dz * u) - FAHRZEUGE.bus.b / 2, 0));
  }
  amFunk(v, funkgeraet, kiste) { return funkgeraet || (!v.ebene && ((kiste && Math.hypot(v.x - kiste.x, v.z - kiste.z) <= FUNK_WEIT) || (!!this.safe && this.innen.haeuser[this.innen.hausAn(v.x, v.z)] === this.safe))); }
  // E-Taste: einsteigen / aussteigen, sonst null
  angebot(v) {
    const m = this.stand; if (m.phase !== 'einsteigen') return null;
    if (this.drin) return { hinweis: 'E: Aussteigen', tun: () => this.netz.senden2('bus') };
    if (!v.ebene && this.abstandBus(v) <= BORD_REICH) return { hinweis: 'E: In den Bus einsteigen', tun: () => this.netz.senden2('bus') };
    return null;
  }
  // für die Eckkarte
  karte() { const m = this.stand; return m.treff && this.saeule.visible ? { treff: { x: m.treff[0], z: m.treff[1] }, bus: m.bus ? { x: m.bus[0], z: m.bus[1], w: m.bus[2] } : null } : null; }

  abschluss(m) {
    this.ergebnis = m; this.ergebnisAb = performance.now();
    $('abschluss').hidden = false; $('abschluss').classList.toggle('niederlage', !m.sieg);
    $('abschluss-titel').textContent = m.titel ?? (m.sieg ? '🚌 Gerettet!' : 'Gescheitert');   // 0.99.81 Krieg: „Sieg!“/„Niederlage“ (server/einsatz.mjs)
    $('abschluss-text').textContent = m.text != null ? m.text : m.sieg ? `An Bord: ${m.gerettet.join(', ')}${m.zurueck?.length ? ` · zurückgeblieben: ${m.zurueck.join(', ')}` : ''}` : m.grund ?? '';
    const F = $('abschluss-feldzug'); if (F) { F.hidden = !m.rueck; F.replaceChildren(...(m.rueck ? [schlussBauen(m.rueck)] : [])); } $('abschluss').classList.toggle('feldzug', !!m.rueck);
    this.beiAbschluss?.(m);
  }

  // jedes Bild: Bus weich nachführen, Anzeige dreimal je Sekunde. o = { v, yaw, funkgeraet, kiste, frei }
  aktualisieren(dt, o) {
    if (this.bus && this.ziel) {
      const a = Math.min(1, dt * 8), p = this.lage; p.x += (this.ziel.x - p.x) * a; p.z += (this.ziel.z - p.z) * a; p.w += Math.atan2(Math.sin(this.ziel.w - p.w), Math.cos(this.ziel.w - p.w)) * a;
      this.bus.position.set(p.x, this.gelaende.terrainAn(p.x, p.z), p.z); this.bus.rotation.y = p.w;
    }
    if ((this.t += dt) < 0.3) return; this.t = 0;
    if (this.ergebnis && !$('abschluss').hidden) { const rest = Math.max(0, this.ergebnis.neuIn - Math.floor((performance.now() - this.ergebnisAb) / 1000)); $('abschluss-neu').textContent = this.ergebnis.feldzug ? `Weiter nach ${this.ergebnis.feldzug} in ${rest} s` : this.ergebnis.feldzug === '' ? `Der Feldzug beginnt von vorn in ${rest} s` : `Neues Spiel in ${rest} s`; }
    const m = this.stand, v = o.v; let text = '', knopf = null;
    if (m.phase === 'bereit') {
      const da = this.amFunk(v, o.funkgeraet, o.kiste); text = da ? '📻 Hilfe rufen!' : '📻 Funkruf im Safehouse möglich';
      if (da) knopf = ['funkruf', 'Funkruf'];
    } else if (m.phase === 'warten' || m.phase === 'anfahrt') text = `🚌 Bus in ${uhr(m.rest)} · Treffpunkt ${this.weg(m.treff, v, o.yaw)}`;
    else if (m.phase === 'einsteigen') {
      text = `🚌 ${this.drin ? 'An Bord' : 'Einsteigen ' + this.weg(m.treff, v, o.yaw)} · ${m.drin}/${m.alle} · ${uhr(m.rest)}`;
      if (this.drin) knopf = ['bus', 'Aussteigen']; else if (!v.ebene && this.abstandBus(v) <= BORD_REICH) knopf = ['bus', 'Einsteigen'];
    } else if (m.phase === 'gescheitert') text = `Evakuierung gescheitert · ${uhr(m.rest)}`;
    this.el.hidden = !text; document.body.classList.toggle('evak', !!text);
    if (this.text.textContent !== text) this.text.textContent = text;
    this.knopf.hidden = !knopf || !o.frei; if (knopf) { this.knopf.dataset.art = knopf[0]; if (this.knopf.textContent !== knopf[1]) this.knopf.textContent = knopf[1]; }
    this.kopfzeile();
  }
  // Entfernung und Pfeil (zur Blickrichtung der Kamera)
  weg(ziel, v, yaw) {
    if (!ziel) return '';
    const dx = ziel[0] - v.x, dz = ziel[1] - v.z, d = Math.hypot(dx, dz); if (d < 8) return 'hier';
    const w = Math.atan2(dx * Math.cos(yaw) - dz * Math.sin(yaw), -dx * Math.sin(yaw) - dz * Math.cos(yaw)), pfeil = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][(Math.round(w / (Math.PI / 4)) + 8) % 8];
    return `${Math.round(d / 5) * 5} m ${pfeil}`;
  }
}
