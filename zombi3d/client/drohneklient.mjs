// 0.72.0 FPV-Drohne (nur Krieg): starten (Taste C bzw. Knopf „Drohne“), selber fliegen, mit der Kamera aus der Drohne.
// W/S vor/zurück in Blickrichtung, A/D seitlich, Leertaste steigen, Umschalt schneller; Klick bzw. Feuer = zünden; C = abbrechen.
// 0.88.0 J: Abfangdrohne (zündet selbst nahe feindlicher Drohnen), O: Beobachtungsdrohne (steigt auf 150 m, Kamera nach unten, Mausrad zoomt,
// Klick markiert Feinde, Rechtsklick fordert Artillerie an). Markierte Feinde ('mk') zeigt jeder Spieler der Seite als rote Raute mit Abstand.
// Fremde Drohnen erscheinen als kleine Quadrokopter, Feinddrohnen vom Rechner als Lancet mit Warnanzeige und Ton (client/drohnenwarner.mjs). Der Server entscheidet über Aufprall und Wirkung (server/drohne.mjs).
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import * as THREE from 'three';
import { drohneBauen } from './drohnenmodell.mjs';
import { DROHNE, DROHNEN, DROHNEN_ARTEN, LANCET, HX2, BEOB, drohneSchritt, blickVektor, markRadius } from '../gemeinsam/drohne.mjs';
import { DrohnenWarner } from './drohnenwarner.mjs';

const SENDE_TAKT = 0.05, KLICK_SPERRE = 0.4, LANCET_GROSS = 1.6;   // etwas größer als echt, damit man sie in 55 m Höhe erkennt

export const quadrokopter = (art = 'fpv') => drohneBauen(art);

export class DrohneKlient {
  constructor({ netz, steuerung, scene, gelaende, hud, ton }) {
    Object.assign(this, { netz, steuerung, scene, gelaende, hud, tonQuelle: ton });   // 0.95.0 ton: () => Ton (Haupt-Ton)
    this.d = null; this.rest = DROHNE.jeLeben; this.art = 'fpv'; this.vorrat = { fpv: DROHNE.jeLeben, abfang: DROHNEN.abfang.jeLeben, beob: BEOB.jeLeben }; this.fov = BEOB.zoom[1]; this.marken = []; this.markEl = new Map();
    const mk = this.mkEbene = document.createElement('div'); mk.id = 'marken'; document.body.append(mk);
    netz.ereignis.mk = l => { this.marken = l; }; netz.ereignis.dvorrat = l => { DROHNEN_ARTEN.forEach((a, i) => { this.vorrat[a] = l[i]; }); this.rest = this.vorrat.fpv; this.knopfText(); };
    addEventListener('wheel', e => { if (this.d?.art !== 'beob') return; this.fov = Math.max(BEOB.zoom[0], Math.min(BEOB.zoom[1], this.fov * (e.deltaY > 0 ? 1.18 : 1 / 1.18))); }, { passive: true }); this.t = 0; this.sendT = 0; this.warFeuer = false; this.fremde = new Map(); this.ton = null;
    const e = this.el = document.createElement('div'); e.id = 'drohne-hud'; e.hidden = true; e.innerHTML = '<i></i><b></b><span></span>'; document.body.append(e);
    netz.ereignis.dstart = m => this.beginn(m); netz.ereignis.dende = grund => this.schluss(grund);
    netz.ereignis.artBereit = n => { this.artBis = performance.now() / 1000 + Number(n || 0); };   // 0.99.20 Countdown der Artillerie (server/drohne.mjs artBereitSenden)
    netz.ereignis.dstand = n => { this.rest = n; this.knopfText(); }; netz.ereignis.drp = l => this.stellen(l);
    this.knopfText();
  }
  get aktiv() { return !!this.d; }
  artText() { const r = (this.artBis ?? 0) - performance.now() / 1000; if (this.artBis == null) return ''; if (r <= 0) return ' (bereit)'; const s = Math.ceil(r); return ` (bereit in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')})`; }
  knopfText() {
    const T = { 't-drohne': ['fpv', 'Drohne'], 't-abfang': ['abfang', 'Abfang'], 't-beob': ['beob', 'Beobachtung'] };
    for (const [id, [art, name]] of Object.entries(T)) { const k = document.getElementById(id); if (k) { k.textContent = this.d ? (this.d.art === art ? 'Drohne abbrechen' : name) : `${name} ×${this.vorrat[art] ?? 0}`; k.dataset.n = this.d ? (this.d.art === art ? '✕' : '') : (this.vorrat[art] ?? 0); k.hidden = !!this.d && this.d.art !== art; } }
  }
  // Taste C (FPV), G (Abfang), B (Beobachtung) / Knöpfe: starten bzw. abbrechen
  schalten(art = 'fpv') { this.netz.senden2(this.d ? 'drohneAbbruch' : 'drohneStart', this.d ? undefined : DROHNEN_ARTEN.indexOf(art)); if (!this.d) this.tonAn(art); }
  beginn([x, y, z, rest, ai = 0]) {
    const art = DROHNEN_ARTEN[ai] ?? 'fpv'; this.vorrat[art] = rest; if (art === 'fpv') this.rest = rest;
    this.d = { art, x: x / 100, y: y / 100, z: z / 100, vx: 0, vy: 2, vz: 0 }; this.oben = false; this.fov = BEOB.zoom[1]; this.warZielen = true; this.t = 0; this.warFeuer = true; this.merk = { pitch: this.steuerung.pitch };
    this.steuerung.drohne = true; this.steuerung.pitch = art === 'beob' ? 1.2 : 0.1; this.el.hidden = false; this.el.className = art === 'beob' ? 'beob' : ''; this.knopfText();
  }
  schluss(grund) {
    if (!this.d) return;
    this.d = null; this.steuerung.drohne = false; this.steuerung.pitch = this.merk.pitch; this.steuerung.feuer = false; this.knopfText(); this.tonAus();
    if (this.fovAlt) { this.cam.fov = this.fovAlt; this.cam.updateProjectionMatrix(); this.fovAlt = null; }
    this.el.className = 'weg'; this.el.querySelector('b').textContent = grund === 'boom' ? 'SIGNAL VERLOREN' : grund === 'abgeschossen' ? 'ABGESCHOSSEN' : grund === 'akku' ? 'AKKU LEER – GELANDET' : grund === 'absturz' ? 'ABGESTÜRZT' : 'VERBINDUNG GETRENNT'; this.el.querySelector('span').textContent = '';
    clearTimeout(this.weg); this.weg = setTimeout(() => { if (!this.d) this.el.hidden = true; }, 900);
  }
  // jedes Bild: fliegen, melden, Anzeige; pilot = { x, z }; gesperrt = ein Fenster ist offen
  aktualisieren(dt, pilot, gesperrt) {
    for (const o of this.fremde.values()) { for (const r of o.userData.rotoren) r.rotation.y += dt * 40; if (o.userData.ziel) o.position.lerp(o.userData.ziel, Math.min(1, dt * 10)); }   // 23.12. gleiten statt von Meldung zu Meldung springen (Treffer: server/drohnenspur.mjs)
    this.warner?.aktualisieren(dt);
    const d = this.d; if (!d) return;
    const st = this.steuerung, W0 = DROHNEN[d.art] ?? DROHNE, vf = 1 + vt(this.netz.vorteile, 'dr', 'akku'), W = vf > 1 ? { ...W0, akku: W0.akku * vf, reichweite: W0.reichweite * vf } : W0, e = gesperrt ? { vor: 0, seit: 0, hoch: 0, schnell: false } : { ...st.flugEingabe() };
    const boden = (x, z) => this.gelaende.terrainAn(x, z), beob = d.art === 'beob';
    if (beob) {   // steigt erst auf Arbeitshöhe, dann nicht mehr darunter; fliegt waagrecht, die Kamera schaut schräg nach unten
      const h = d.y - boden(d.x, d.z); if (h >= BEOB.min - 1) this.oben = true; if (!this.oben) e.hoch = 1;
      st.pitch = Math.max(0.55, Math.min(1.55, st.pitch));
    }
    drohneSchritt(d, { yaw: st.yaw, pitch: beob ? 0 : st.pitch, ...e }, Math.min(dt, 0.1), pilot, boden, W);
    if (beob && this.oben) d.y = Math.max(d.y, boden(d.x, d.z) + BEOB.min);
    { const h = this.gelaende.tg?.drohneHier(d.x, d.y, d.z, boden); if (h && h.lo < h.hi) { const y = Math.max(h.lo, Math.min(h.hi, d.y)); if (y !== d.y) { d.y = y; d.vy = 0; } } }   // 13.12. Tiefgarage: zwischen Boden und Decke; Wände und Stützen meldet der Server (Absturz)
    this.t += dt;
    if ((this.sendT -= dt) <= 0) { this.sendT = SENDE_TAKT; this.netz.senden2('dr', [Math.round(d.x * 100), Math.round(d.y * 100), Math.round(d.z * 100)]); }
    const feuer = !gesperrt && st.feuer, zielen = !gesperrt && st.zielen;
    if (feuer && !this.warFeuer && this.t > KLICK_SPERRE) { if (beob) { const p = this.bodenPunkt(); if (p) this.netz.senden2('dmark', [Math.round(p.x * 100), Math.round(p.z * 100), Math.round(markRadius(this.fov) * 100)]); } else this.netz.senden2('drohneZuenden'); }
    if (beob && zielen && !this.warZielen && this.t > KLICK_SPERRE) { const p = this.bodenPunkt(); if (p) this.netz.senden2('dfeuer', [Math.round(p.x * 100), Math.round(p.z * 100)]); }
    this.warFeuer = feuer; this.warZielen = zielen;
    const weit = Math.hypot(d.x - pilot.x, d.z - pilot.z), akku = Math.max(0, W.akku - this.t), h = Math.max(0, Math.round(d.y - boden(d.x, d.z)));
    this.el.querySelector('b').textContent = beob ? `BEOBACHTUNG · AKKU ${Math.floor(akku / 60)}:${String(Math.floor(akku % 60)).padStart(2, '0')}` : `${d.art === 'abfang' ? 'ABFANG · ' : ''}AKKU ${Math.ceil(akku)} s`;
    this.el.querySelector('span').textContent = beob ? `${Math.round(weit)} m · Höhe ${h} m · Zoom ×${(BEOB.zoom[1] / this.fov).toFixed(1)} · Klick: markieren · Rechtsklick: Artillerie${this.artText()} · Mausrad: Zoom` : `${Math.round(weit)} m · Höhe ${h} m`;
    if (beob) { const r = markRadius(this.fov), px = r / Math.max(1, (d.y - boden(d.x, d.z)) / Math.sin(st.pitch) * Math.tan(this.fov * Math.PI / 360)) * innerHeight / 2; this.el.style.setProperty('--mark', Math.max(10, Math.min(innerHeight * 0.45, px)).toFixed(0) + 'px'); }
    this.el.style.setProperty('--rauschen', String(Math.max(0, (weit / W.reichweite - 0.6) * 1.6).toFixed(2)));
    if (this.ton) this.ton.o.frequency.value = 150 + Math.hypot(d.vx, d.vy, d.vz) * 9;
  }
  kamera(cam) {
    const d = this.d, st = this.steuerung, [bx, by, bz] = blickVektor(st.yaw, st.pitch);
    cam.position.set(d.x, d.y, d.z); cam.lookAt(d.x + bx, d.y + by, d.z + bz);
    this.cam = cam;
    if (d.art === 'beob') { this.fovAlt ??= cam.fov; if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); } }
  }
  // Punkt am Boden in der Bildmitte (Blickstrahl der Drohne), sonst null
  bodenPunkt() {
    const d = this.d, st = this.steuerung, [bx, by, bz] = blickVektor(st.yaw, st.pitch);
    for (let t = 2; t < 2500; t += 2) { const x = d.x + bx * t, y = d.y + by * t, z = d.z + bz * t; if (y <= this.gelaende.terrainAn(x, z)) return { x, z }; }
    return null;
  }
  // rote Rauten über markierten Feinden (alle Spieler der Seite); jedes Bild nach dem Setzen der Kamera
  markenZeigen(cam) {
    const da = new Set(), v = this.v ??= new THREE.Vector3(), B = innerWidth, H = innerHeight;
    this.marken.forEach(([x, z, typ, rest], i) => {
      v.set(x / 100, this.gelaende.terrainAn(x / 100, z / 100) + (typ === 1 ? 4 : 2.3), z / 100); const weit = cam.position.distanceTo(v); v.project(cam);
      if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) return;
      let el = this.markEl.get(i); if (!el) { el = document.createElement('div'); el.className = 'marke'; this.mkEbene.append(el); this.markEl.set(i, el); }
      el.style.transform = `translate(${((v.x + 1) / 2 * B).toFixed(0)}px, ${((1 - v.y) / 2 * H).toFixed(0)}px)`; el.textContent = `${Math.round(weit)} m`; el.title = `${['Soldat', 'Fahrzeug', 'Spieler'][typ]} · ${rest} s`; da.add(i);
    });
    for (const [i, el] of this.markEl) if (!da.has(i)) { el.remove(); this.markEl.delete(i); }
  }
  // fremde Drohnen (und die eigene wird nicht gezeigt)
  stellen(liste) {
    const da = new Set();
    this.warner ??= new DrohnenWarner({ netz: this.netz, ton: this.tonQuelle, bild: sid => this.fremde.get(sid) }); this.warner.melden(liste);
    for (const [sid, x, y, z, ai, , wartet] of liste) {
      if (sid === this.netz.id || wartet) continue; da.add(sid); const flieger = ai === LANCET || ai === HX2;   // Flugkörper mit Flügeln: Nase in Flugrichtung
      let o = this.fremde.get(sid); if (!o) { o = quadrokopter(ai === LANCET ? 'lancet' : ai === HX2 ? 'hx2' : DROHNEN_ARTEN[ai]); if (flieger) { o.scale.setScalar(LANCET_GROSS); o.rotation.order = 'YXZ'; } this.fremde.set(sid, o); this.scene.add(o); o.position.set(x / 100, y / 100, z / 100); }
      const Z = o.userData.ziel ??= o.position.clone(), dx = x / 100 - Z.x, dy = y / 100 - Z.y, dz = z / 100 - Z.z; if (Math.hypot(dx, dz) > 0.05) o.rotation.y = Math.atan2(dx, dz); if (flieger && Math.hypot(dx, dy, dz) > 0.05) o.rotation.x = Math.atan2(-dy, Math.hypot(dx, dz));   // im Sturz Nase nach unten
      Z.set(x / 100, y / 100, z / 100); if (o.position.distanceTo(Z) > 15) o.position.copy(Z);
    }
    for (const [sid, o] of this.fremde) if (!da.has(sid)) { this.scene.remove(o); this.fremde.delete(sid); }
  }
  tonAn(art = 'fpv') {
    try {
      // 0.95.0 Gregor (Dauerbrummen): früher eigener AudioContext direkt am Lautsprecher (kein Stummschalten, lief auch im verdeckten Tab) → jetzt über den Haupt-Ton (Master, Begrenzer, Ruhe)
      const t = this.tonQuelle?.(); if (!t?.bereit) return; const k = t.listener.context; this.tonAus();
      const o = k.createOscillator(), f = k.createBiquadFilter(), g = k.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0; o.connect(f).connect(g).connect(t.listener.getInput()); o.start();
      this.ton = { o, g }; g.gain.setTargetAtTime(art === 'beob' ? 0.012 : 0.035, k.currentTime + 0.15, 0.1);
      setTimeout(() => { if (!this.d) this.tonAus(); }, 1500);   // der Server hat den Start abgelehnt
    } catch { /* ohne Ton */ }
  }
  tonAus() { try { this.ton?.o.stop(); this.ton?.g.disconnect(); } catch { /* schon aus */ } this.ton = null; }
}
