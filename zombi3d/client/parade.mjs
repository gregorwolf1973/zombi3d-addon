// 15.12. Gregor: „die Paradefunktion wieder ausblenden“ – Knopf im Testmenü (index.html: <button data-su="parade" class="nur-stand">) entfernt, Code bleibt.
// 14.12. Parade auf der B11 (gemeinsam/parade.mjs): Hauptmann und Kompanie im Gleichschritt, Marschtritt laut und im Gleichschritt, Kommandos.
// Der Server schickt Weg und Startzeit ('parade', server/parade.mjs); die Lage jeder Figur rechnet paradeLage aus der Zeit. Marsch = Geh-Clip im
// Gleichschritt (gleichschritt), Gewehr über GriffHaltung. 14.12. kein Stechschritt mehr (Gregor: „einfach ein Marsch“).
import * as THREE from 'three';
import { Figur } from './figur.mjs';
import { knochenStd } from './sockets.mjs';
import { anlegen } from './ausruestung.mjs';
import { gesichtAnlegen } from './bwgesichter.mjs';
import { PARADE, wegMessen, wegPunkt, paradeLage, kommandos, zeitplan, KOMMANDO_IDS } from '../gemeinsam/parade.mjs';

const SICHT = 450, GEWEHR_SICHT = 120, FIGUREN = ['bw_m5', 'bw_m6'], CHEF = 'bw_m6';
// Gleichschritt: der Geh-Clip läuft nicht nach der Uhr, sondern steht auf der gemeinsamen Schrittzahl (Fußaufsatz bei Phase 0 und 0,5 = jede ganze Zahl),
// so treten alle zugleich auf, links und rechts gleich weit, im Takt des Marschtritts
export function gleichschritt(fig, schritte) {
  const a = fig.aktiv; if (!a || fig.anim !== 'gehen' || fig.einmal) return;
  const d = a.getClip().duration; a.timeScale = 0; a.time = ((schritte / 2) % 1 + 1) % 1 * d;
}

// Der Geh-Clip tritt nur `clip` m weit (Walk 0,6 m), der Gleichschritt 0,8 m: Hüftschwung um den Faktor weiten (Drehung gegenüber der Ruhepose), sonst rutschen die Füße
const _id = new THREE.Quaternion(), _t = new THREE.Quaternion();
export function schrittWeiten(fig, quelle, faktor) {
  if (faktor <= 1.01) return;
  const k = fig.paradeHuefte ??= ['LeftUpLeg', 'RightUpLeg'].map(n => { const b = knochenStd(fig.gruppe, n); let r = null; quelle?.traverse(o => { if (o.isBone && o.name === b?.name) r = o.quaternion.clone(); }); return b && r ? [b, r, r.clone().invert()] : null; }).filter(Boolean);
  for (const [b, r, ri] of k) { _t.copy(ri).multiply(b.quaternion); b.quaternion.copy(r).multiply(_id.identity().slerp(_t, faktor)); }
}

// Gewehr umgehängt (Marsch): G95 hinter der rechten Schulter, Mündung oben, leicht nach hinten gekippt, Visier nach vorn. Jedes Bild aus Schulter und Blick gelegt.
const _s = new THREE.Vector3(), _v = new THREE.Vector3(), _r = new THREE.Vector3(), _d = new THREE.Vector3(), _w = new THREE.Vector3(), _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const KIPP = 0.22;   // rad nach hinten
function basis(m, x, y) { const z = new THREE.Vector3().crossVectors(x, y).normalize(), yy = new THREE.Vector3().crossVectors(z, x).normalize(); return m.makeBasis(x, yy, z); }
export function umhaengen(fig, blick) {
  const o = fig.paradeGewehr, sch = fig.paradeSchulter ??= knochenStd(fig.gruppe, 'UpperArm_R'); if (!o || !sch) return;
  const u = o.userData.achse; if (!u) return;
  _v.set(Math.sin(blick), 0, Math.cos(blick)); _r.set(-Math.cos(blick), 0, Math.sin(blick));   // vorn, rechts
  _d.set(0, Math.cos(KIPP), 0).addScaledVector(_v, -Math.sin(KIPP)).normalize();
  basis(_m1, u.a.clone(), new THREE.Vector3(0, 1, 0)); basis(_m2, _d.clone(), _w.copy(_v));
  o.quaternion.setFromRotationMatrix(_m2.multiply(_m1.transpose()));
  sch.updateWorldMatrix(true, false); sch.getWorldPosition(_s).addScaledVector(_r, 0.09).addScaledVector(_v, -0.11).addScaledVector(_d, 0.06);
  o.position.copy(_s).addScaledVector(_d, -u.l * 0.5);
}

export class ParadeKlient {
  // k: { szene, gelaende, waffenModelle, heldDaten(name), heldHolen(name), ton: () => Ton, meldung(text), sparsam }
  constructor(k) { Object.assign(this, k); this.aktiv = null; this.figuren = []; }
  starten(m) {
    this.beenden(); if (!m?.weg) return;
    this.aktiv = { W: wegMessen(m.weg), t0: performance.now() - (m.seit ?? 0), kom: kommandos(), komI: 0, tritt: -1, Z: zeitplan() };
    this.stimmeLaden();
    const a = this.aktiv; while (a.komI < a.kom.length && a.kom[a.komI][0] < (m.seit ?? 0) / 1000) a.komI++;   // verpasste Kommandos nicht nachholen
    const n = PARADE.glieder * PARADE.breite; this.figuren = Array.from({ length: n + 1 }, (_, i) => ({ i, name: i === n ? CHEF : FIGUREN[(i * 7 + (i >> 2)) % 2], chef: i === n, fig: null, aus: false }));
  }
  beenden() { for (const f of this.figuren) { f.fig?.entsorgen?.(); f.fig?.gruppe.removeFromParent(); f.fig?.paradeGewehr?.removeFromParent(); } this.figuren = []; this.aktiv = null; }
  // Faktor Soll-/Clip-Schrittlänge (einmal je Clip gemessen: Clip-Tempo × Dauer / 2), höchstens 1,4
  weite(fig) {
    const a = fig.aktiv, n = a && Object.keys(fig.aktionen).find(k => fig.aktionen[k] === a), v = fig.tempo?.[n], d = a?.getClip().duration;
    return v && d ? Math.min(1.4, Math.max(1, PARADE.schritt / (v * d / 2))) : 1;
  }
  markschritt() { this.tritt ??= this.trittBauen(); return this.tritt; }
  // 12 Tritte zu einem: dieselbe Aufnahme mit leichtem Versatz (0–35 ms) und wechselnder Stärke, dazu ein tiefer Stoß – klingt wie viele Stiefel zugleich
  trittBauen() {
    const ton = this.ton?.(); if (!ton?.bereit) return null;
    const quelle = ton.waehle?.('schrittBeton') ?? ton.puffer?.schrittBeton; if (!quelle) return null;
    const ctx = ton.listener.context, sr = quelle.sampleRate, ein = quelle.getChannelData(0), n = Math.min(ein.length, Math.round(sr * 0.35)) + Math.round(sr * 0.04);
    const buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0), ab = Math.round(ton.versatz?.(quelle) * sr || 0);
    for (let m = 0; m < 12; m++) { const v = Math.round(Math.random() * 0.035 * sr), g = 0.55 + Math.random() * 0.45; for (let i = 0; i + ab < ein.length && i + v < n; i++) d[i + v] += ein[i + ab] * g; }
    for (let i = 0; i < Math.round(sr * 0.09); i++) { const t = i / sr; d[i] += Math.sin(2 * Math.PI * 70 * t) * 2.5 * Math.exp(-t * 45); }   // Stoß in den Asphalt
    let spitze = 0; for (const x of d) spitze = Math.max(spitze, Math.abs(x)); if (spitze > 0) for (let i = 0; i < n; i++) d[i] /= spitze;
    (ton.puffer ??= {}).marschtritt = buf; return buf;
  }
  aktualisieren(dt, kamera) {
    const a = this.aktiv; if (!a) return;
    const t = (performance.now() - a.t0) / 1000, L = paradeLage(t), W = a.W;
    if (L.fertig) { this.beenden(); return; }
    while (a.komI < a.kom.length && a.kom[a.komI][0] <= t) { const [, text, id] = a.kom[a.komI]; this.meldung?.(`Hauptmann: „${text}“`); this.rufen(id, W, L); a.komI++; }
    // Marschtritt: bei jedem Aufsetzen ein lauter Tritt aus der Mitte der Kompanie; beim Halt zwei
    const tritt = Math.floor(L.schritte);
    if (L.gang === 'marsch' && tritt !== a.tritt) { a.tritt = tritt; if (tritt > 0) this.trittSpielen(W, L.spitze - a.Z.tiefe / 2, 1); }
    else if (L.gang !== 'marsch' && a.tritt >= 0) { a.tritt = -1; this.trittSpielen(W, L.spitze - a.Z.tiefe / 2, 1); }
    const kx = kamera.position.x, kz = kamera.position.z; this.bild = (this.bild ?? 0) + 1;
    for (const f of this.figuren) {
      const s = f.chef ? L.chef : L.soldaten[f.i]; if (!s) continue;
      const P = wegPunkt(W, s.s), x = P.x + P.rz * s.quer, z = P.z - P.rx * s.quer, weit = Math.hypot(x - kx, z - kz);
      if (!f.fig) { if (weit > SICHT) continue; if (!this.figurBauen(f)) continue; }
      f.fig.sichtbar(weit < SICHT); if (f.fig.paradeGewehr) f.fig.paradeGewehr.visible = weit < GEWEHR_SICHT; if (weit >= SICHT) continue;
      // ferne Figuren seltener rechnen (Bildrate mit 121 Mann): ab 60 m jedes 2., ab 150 m jedes 4. Bild; die Schrittphase steht ohnehin auf der Uhr
      const jedes = weit > 150 ? 4 : weit > 60 ? 2 : 1; f.dt = (f.dt ?? 0) + dt; if ((this.bild + f.i) % jedes && f.aus) continue;
      const fdt = f.dt; f.dt = 0;
      if (!f.aus) f.aus = anlegen(f.fig, 'b_s1', f.name, 4 * f.i + 1, 'bw', this.heldDaten(f.name)?.szene);   // Helm und Weste, ohne Funkgerät
      const weg = Math.atan2(P.rx, P.rz), y = this.gelaende.hoeheAn(x, z, 0);
      let blick = weg + (s.blick < 0 ? Math.PI : 0);
      if (!f.chef && L.gang === 'kehrt') blick = weg + Math.PI * L.drehung;   // Kehrt über die linke Schulter
      if (f.chef && s.richtungQuer) { const [ds, dq] = s.richtungQuer, vx = P.rx * ds + P.rz * dq, vz = P.rz * ds - P.rx * dq; blick = Math.atan2(vx, vz); }
      const geht = f.chef ? s.gang : L.gang;
      f.fig.setzeAnim(geht === 'gehen' || geht === 'marsch' ? 'gehen' : 'stehen', { waffe: 'faust', zielt: false });   // aufrecht, Arme frei (Gewehr umgehängt)
      if (geht === 'marsch') gleichschritt(f.fig, L.schritte);
      f.fig.setzePose(x, y, z, blick); f.fig.aktualisieren(fdt);
      if (geht === 'marsch') schrittWeiten(f.fig, this.heldDaten(f.name)?.szene, this.weite(f.fig));
      umhaengen(f.fig, blick);
    }
  }
  // Kommandos des Hauptmanns (client/toene/parade, Chatterbox): einmal laden, dann laut an seinem Ort
  stimmeLaden() {
    const ton = this.ton?.(); if (!ton?.listener || this.stimmeGeladen) return; this.stimmeGeladen = true;
    for (const id of KOMMANDO_IDS) fetch(`toene/parade/${id}.ogg`).then(r => (r.ok ? r.arrayBuffer() : null)).then(b => b && ton.listener.context.decodeAudioData(b)).then(buf => { if (buf) (ton.puffer ??= {})['parade_' + id] = buf; }).catch(() => {});
  }
  rufen(id, W, L) {
    const ton = this.ton?.(); if (!ton?.bereit || !id) return;
    const s = L.chef, P = wegPunkt(W, s.s), x = P.x + P.rz * s.quer, z = P.z - P.rx * s.quer;
    ton.spiele('parade_' + id, [x, this.gelaende.hoeheAn(x, z, 0) + 1.7, z], 2.6, 1, { knall: true, weite: 600, quelle: 'hauptmann' });
  }
  trittSpielen(W, s, vol) {
    const ton = this.ton?.(); if (!ton?.bereit || !this.markschritt()) return;
    const P = wegPunkt(W, s); ton.spiele('marschtritt', [P.x, this.gelaende.hoeheAn(P.x, P.z, 0) + 0.2, P.z], 2.4 * vol, 1, { knall: true, weite: 600, quelle: 'parade' });
  }
  figurBauen(f) {
    const daten = this.heldDaten(f.name);
    if (!daten) { if (daten === undefined && !this.laedt?.has(f.name)) { (this.laedt ??= new Set()).add(f.name); this.heldHolen(f.name); } return false; }
    f.fig = new Figur(daten, '', this.waffenModelle);
    this.szene.scene.add(f.fig.gruppe);
    if (!f.chef && (f.fig.paradeGewehr = this.waffenModelle?.erzeuge?.('gewehr', 0))) { f.fig.paradeGewehr.traverse(o => { if (o.isMesh) o.castShadow = true; }); const g = f.fig.paradeGewehr; g.updateMatrixWorld(true); const m = g.userData.muendung?.getWorldPosition(new THREE.Vector3()) ?? new THREE.Vector3(0.8, 0, 0); g.userData.achse = { l: m.length() || 0.8, a: m.normalize() }; this.szene.scene.add(g); }
    if (!this.sparsam && (f.chef || f.i % 3 === 0)) gesichtAnlegen(f.fig, f.name, `parade:${f.i}`);
    return true;
  }
}
