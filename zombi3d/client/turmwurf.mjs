// 0.85.0 Turmwurf: Wird ein Panzer zerstört (gemeinsam/fahrzeuge.mjs TURMWURF), reißt die Munition den Turm ab. Er fliegt brennend hoch, überschlägt sich
// und landet neben der Wanne (0.96.0: flach, aufrecht oder kopfüber, mit der echten Unterkante des Netzes auf dem Boden; Landestelle und Hindernis: gemeinsam/turmlage.mjs). Wohin, steht fest (aus der Fahrzeugnummer): alle Spieler sehen ihn an derselben Stelle, Beitretende gleich dort liegen.
import * as THREE from 'three';
import { hash01 } from '../gemeinsam/front.mjs';
import { FLUG, flugDauer, landung, turmKreis } from '../gemeinsam/turmlage.mjs';
import { turmInnen } from './turminnen.mjs';

export { FLUG, landung };
// 25.12. Gregor: „Beim Landen muss er auch Lärm machen, scheppern oder so.“ – er schlägt auf, hüpft zweimal nach (s, m Höhe) und bleibt liegen; der Ton (tools/aufschlag_ton.py) hat seine Schläge zu denselben Zeiten
export const HUEPF = [[0.7, 0.6], [0.35, 0.15]], SCHALL = 343;
const AUF = new THREE.Vector3(0, 1, 0);

// tiefster Punkt der sichtbaren Netze von `klon` (Ursprung, nur Maßstab) nach Drehung `dreh`: über die echten Eckpunkte, nicht über Kästen (die Kiste eines gedrehten Teils ist zu groß)
export const DUENN = 0.3;   // m: Netze, deren zwei kleinere Maße darunter liegen (Antenne, Stab, Seil), tragen den Turm nicht
export const KLEIN = 0.2;   // 0.99.20 Anteil am Volumen des größten Turmteils: kleinere Teile (Antennenfuß, Lampen, MG samt Lafette) tragen den Turm nicht – kopfüber stand er sonst auf dem MG
export function untersteKante(klon, dreh) {
  klon.updateMatrixWorld(true); const v = new THREE.Vector3(), m = new THREE.Matrix4(), b = new THREE.Box3(), teile = []; let yAlle = Infinity;
  klon.traverse(n => {
    if (!n.isMesh || !n.geometry?.attributes?.position) return;
    for (let o = n; o; o = o.parent) if (o.visible === false) return;
    m.copy(n.matrixWorld); const p = n.geometry.attributes.position; let mi = Infinity; b.makeEmpty();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); b.expandByPoint(v); v.applyQuaternion(dreh); if (v.y < mi) mi = v.y; }
    yAlle = Math.min(yAlle, mi);
    const d = b.getSize(v).toArray().sort((a, c) => a - c);   // 0.98.1 Gregor „der Turm schwebt, er liegt auf der Antenne“: dünne Teile zählen nicht für die Auflage
    teile.push({ mi, duenn: d[1] < DUENN, vol: d[0] * d[1] * d[2] });
  });
  const gross = Math.max(0, ...teile.map(t => t.vol)), y = Math.min(Infinity, ...teile.filter(t => !t.duenn && t.vol >= gross * KLEIN).map(t => t.mi));
  return Number.isFinite(y) ? y : Number.isFinite(yAlle) ? yAlle : 0;
}
// 0.99.20 Anbauteile, die am abgesprengten Turm verschwinden (abgerissen/verbrannt); die Namen der Modelle sind uneinheitlich (T-80: „Radio…“, „L bulb…“)
export const ANBAU_WEG = /^(antennen|abzeichen)$|radio|antenn|bulb|licht|lampe/i;

// 22.12. Gregor: „Der abgesprengte Turm soll lieber ein wenig versunken sein, bevor er schwebt“ – er liegt schräg zum Hang, und 9 von 10 Auflagepunkten stecken mindestens TIEF m im Boden
export const TIEF = 0.12, AUFLAGE = 0.15;
// Auflagepunkte der tragenden Teile nach der Drehung: alle Eckpunkte bis AUFLAGE m über der Unterkante
export function auflagePunkte(klon, dreh, unten) {
  klon.updateMatrixWorld(true); const v = new THREE.Vector3(), aus = []; aus.rumpf = [];   // rumpf: alle Eckpunkte (jeder dritte) – über einem Graben setzen die Schultern des Turms auf den Rändern auf
  klon.traverse(n => { const p = n.isMesh && n.geometry?.attributes?.position; if (!p) return; for (let o = n; o; o = o.parent) if (o.visible === false) return;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(n.matrixWorld).applyQuaternion(dreh); if (v.y > unten - 0.02 && v.y < unten + AUFLAGE) aus.push([v.x, v.y, v.z]); else if (i % 3 === 0 && v.y >= unten) aus.rumpf.push([v.x, v.y, v.z]); } });
  return aus;
}
// Höhe des Turmursprungs über den Auflagepunkten P bei x/z (hoehe: Geländehöhe)
export function sitzHoehe(P, x, z, hoehe, sonst) {
  if (!P.length) return sonst; const h = L => L.map(q => hoehe(x + q[0], z + q[2]) - q[1]).sort((a, b) => a - b), g = h(P), r = h(P.rumpf ?? []), an = (L, u) => L[Math.floor(L.length * u)];
  if (an(g, 0.9) - an(g, 0.1) < 0.5) return an(g, 0.1) - TIEF;
  return Math.max(an(g, 0.1), r.length ? an(r, 0.9) : -Infinity) - TIEF;   // Graben oder Kante: so tief hinein, bis der Rumpf an den Wänden klemmt (10 % stecken darin)
}

export class TurmWurf {
  // gelaende: terrainAn; feuer: Grossfeuer (Rauchfahne, Staub) oder null; ton: () => Ton
  constructor(scene, gelaende, feuer = null, ton = null) { this.scene = scene; this.gelaende = gelaende; this.feuer = feuer; this.ton = ton; this.liste = new Map(); this.q = new THREE.Quaternion(); }
  // o: Darstellung (client/fahrzeugdarstellung.mjs) mit o.turm, o.g; k Fahrzeugnummer; sofort: gleich am Boden (Beitritt, alter Zustand)
  werfen(o, k, sofort) {
    if (!o.turm || this.liste.has(k)) return null;
    o.g.updateMatrixWorld(true);
    const pos = new THREE.Vector3(), q0 = new THREE.Quaternion(), s = new THREE.Vector3(); o.turm.matrixWorld.decompose(pos, q0, s);
    const klon = o.turm.clone(true); klon.position.set(0, 0, 0); klon.quaternion.identity(); klon.scale.copy(s);
    klon.traverse(m => { if (ANBAU_WEG.test(m.name ?? '')) m.visible = false; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });   // 0.98.1 abgebrannt: keine Antenne am Turm (sie trug ihn kopfüber in der Luft)
    const g = new THREE.Group(); g.add(klon); g.name = 'turmwurf';
    o.turm.visible = false;
    // Ziel: neben der Wanne (Landestelle wie auf dem Server), je nach Lage gedreht; die tiefste Ecke des Netzes liegt auf dem Boden
    const L = landung(k), fz = o.g.position, kr = turmKreis(o.art, k, fz.x, fz.z), zx = kr.x, zz = kr.z;
    const q1 = new THREE.Quaternion().setFromAxisAngle(AUF, L.gier), kipp = new THREE.Quaternion();
    if (L.lage === 2) kipp.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI + L.kipp); else kipp.setFromAxisAngle(new THREE.Vector3(1, 0, 0), L.kipp);
    q1.multiply(kipp);
    const e = 1.1, T = (x, z) => this.boden(x, z), hang = new THREE.Vector3(T(zx - e, zz) - T(zx + e, zz), 2 * e, T(zx, zz - e) - T(zx, zz + e)).normalize();   // Hangneigung unter dem Turm
    if (hang.y < 0.85) hang.lerp(AUF, 0.5).normalize(); q1.premultiply(new THREE.Quaternion().setFromUnitVectors(AUF, hang));
    const unten = untersteKante(klon, q1), P = auflagePunkte(klon, q1, unten), ziel = new THREE.Vector3(zx, sitzHoehe(P, zx, zz, T, this.bodenUnter(zx, zz, kr.r) - unten - TIEF), zz);
    try { g.add(this.innen(k, klon, ziel, q1, L.lage === 2)); } catch (err) { console.warn('turminnen', err); }
    const achse = new THREE.Vector3(hash01(k, 6, 851) - 0.5, 0.3, hash01(k, 7, 851) - 0.5).normalize();
    const w = { g, k, o, start: pos, ziel, P, bodenY: T(zx, zz), q0, q1, achse, dreh: 1 + Math.floor(hash01(k, 8, 851) * 2), T: flugDauer(o.art), t: sofort ? flugDauer(o.art) : -0.12, fahne: 0, gelandet: sofort, ab: performance.now() };
    this.liste.set(k, w); this.scene.add(g); this.stellen(w);
    if (!sofort) this.ton?.()?.spiele('kanone', [pos.x, pos.y, pos.z], 1.1, 0.8);   // 0.96.0 Absprengen: dumpfer Knall der Munition (vorhandener Ton)
    return w;
  }
  // Kabel und Schrott aus dem Turminneren (client/turminnen.mjs): Rand und Unterseite aus den Netzen des Turms (ohne Rohr und Kleinteile), im Rahmen des gelandeten Turms
  innen(k, klon, ziel, q1, kopf) {
    klon.updateMatrixWorld(true); const v = new THREE.Vector3(), rohr = klon.getObjectByName('rohr'), netze = [];
    klon.traverse(n => { const p = n.isMesh && n.geometry?.attributes?.position; if (!p) return; for (let o = n; o; o = o.parent) if (o.visible === false || o === rohr) return; const b = new THREE.Box3(), L = []; for (let i = 0; i < p.count; i++) { L.push(v.fromBufferAttribute(p, i).applyMatrix4(n.matrixWorld).clone()); b.expandByPoint(v); } const d = b.getSize(new THREE.Vector3()); netze.push({ L, b, vol: d.x * d.y * d.z }); });
    const gross = netze.reduce((a, n) => n.vol > (a?.vol ?? 0) ? n : a, null), y0 = gross.b.min.y, N = 24, R = new Float32Array(N).fill(0.7);
    for (const q of gross.L) if (q.y < y0 + 0.4) { const i = Math.floor((Math.atan2(q.x, q.z) / 6.2832 + 1) * N) % N; R[i] = Math.max(R[i], Math.min(2.2, Math.hypot(q.x, q.z))); }
    const rand = w => { const a = ((w / 6.2832) % 1 + 1) % 1 * N, i = Math.floor(a) % N; return R[i] + (R[(i + 1) % N] - R[i]) * (a - Math.floor(a)); };
    const inv = q1.clone().invert(), boden = (x, z) => { const w = v.set(x, y0, z).applyQuaternion(q1).add(ziel), wy = this.boden(w.x, w.z); return w.setY(wy).sub(ziel).applyQuaternion(inv).y; };
    return turmInnen(k, { rand, y0, ring: Math.min(1.05, Math.min(...R) * 0.9), kopf, boden });
  }
  // die Meldung „gesprengt“ kam erst nach dem Zustand: den schon liegenden Turm doch noch fliegen lassen
  nochmal(k) { const w = this.liste.get(k); if (w && w.gelandet && w.t >= w.T && performance.now() - (w.ab ?? 0) < 1500) { w.t = -0.12; w.gelandet = false; w.huepf = null; } }
  // begehbarer Boden samt Gräben und Trichtern (terrainAn kennt nur das Rohgelände: der Turm hing über dem Graben)
  boden(x, z) { return this.gelaende.hoeheAn ? this.gelaende.hoeheAn(x, z, 0) : this.gelaende.terrainAn(x, z); }
  // Geländehöhe unter dem Turm: Mitte und Rand (die Mitte zählt, der höchste Randpunkt zu 20 %), damit er am Hang nicht im Boden steckt
  bodenUnter(x, z, r) { const m = this.boden(x, z); let h = m; for (let i = 0; i < 4; i++) h = Math.max(h, this.boden(x + Math.cos(i * 1.571) * r * 0.7, z + Math.sin(i * 1.571) * r * 0.7)); return m + (h - m) * 0.2; }
  zurueck(k) { const w = this.liste.get(k); if (!w) return; this.scene.remove(w.g); if (w.o.turm) w.o.turm.visible = true; this.liste.delete(k); }
  stellen(w) {
    const T = w.T, u = Math.max(0, Math.min(1, w.t / T)), t = u * T;
    const vy = (w.ziel.y - w.start.y) / T + FLUG.schwere * T / 2;   // Wurf: landet nach T genau auf dem Ziel
    w.g.position.set(w.start.x + (w.ziel.x - w.start.x) * u, w.start.y + vy * t - FLUG.schwere * t * t / 2, w.start.z + (w.ziel.z - w.start.z) * u);
    this.q.slerpQuaternions(w.q0, w.q1, u); w.g.quaternion.setFromAxisAngle(w.achse, (1 - u) * u * 4 * Math.PI * w.dreh * 0.5).multiply(this.q); w.nach?.();
  }
  // Aufschlag: weit zu hören, der Schall braucht seine Zeit
  scheppern(p) {
    const h = this.hoerer?.() ?? null, d = h ? Math.hypot(h.x - p[0], h.y - p[1], h.z - p[2]) : 0, an = () => this.ton?.()?.spiele('turmAufschlag', p, 2.2, 0.94 + Math.random() * 0.12, { hall: true, angekommen: true, weite: 700, quelle: 'turm' + Math.round(p[0]) });
    if (d > 20) setTimeout(an, d / SCHALL * 1000); else an();
  }
  huepfen(w, dt) {
    w.huepf += dt; let t = w.huepf, i = 0; while (i < HUEPF.length && t >= HUEPF[i][0]) t -= HUEPF[i++][0];
    if (i > (w.stoss ?? 0)) { w.stoss = i; this.feuer?.aufschlag(w.ziel.x, w.ziel.y, w.ziel.z, i === 1 ? 0.9 : 0.5); }
    this.stellen(w); if (i >= HUEPF.length) { w.huepf = null; w.stoss = 0; return; }
    const s = t / HUEPF[i][0], b = 4 * s * (1 - s); w.g.position.y += HUEPF[i][1] * b; w.g.quaternion.premultiply(this.q.setFromAxisAngle(w.achse, HUEPF[i][1] * 0.3 * b)); w.nach?.();
  }
  aktualisieren(dt) {
    for (const w of this.liste.values()) {
      if (w.huepf != null) { this.huepfen(w, dt); continue; }
      if (w.gelandet) {   // nachträgliche Krater unter dem Turm (jede Sekunde): er sackt nach, statt zu schweben
        if ((w.pruef = (w.pruef ?? Math.random()) - dt) > 0) continue; w.pruef = 1; const T = (x, z) => this.boden(x, z), y = T(w.ziel.x, w.ziel.z);
        if (Math.abs(y - w.bodenY) > 0.04) { w.bodenY = y; w.ziel.y = sitzHoehe(w.P, w.ziel.x, w.ziel.z, T, w.ziel.y); this.stellen(w); }
        continue;
      }
      w.t += dt; if (w.t < 0) continue;
      this.stellen(w);
      if ((w.fahne += dt) > 0.05) { w.fahne = 0; this.feuer?.fahne(w.g.position.x, w.g.position.y + 0.5, w.g.position.z); }
      if (w.t < 0.9 && ((w.stich = (w.stich ?? 0) + dt) > 0.05)) { w.stich = 0; const p = w.g.position; this.feuer?.stichflamme?.(w.start.x, w.start.y, w.start.z, p.x, p.y - 0.3, p.z, 1 - w.t / 0.9); }   // 20.12. Stichflamme trägt den Turm
      if (w.t >= w.T) {
        w.gelandet = true; w.huepf = 0; w.ab = performance.now();
        const p = w.g.position; this.feuer?.aufschlag(p.x, w.ziel.y, p.z, 1.7); this.scheppern([p.x, w.ziel.y + 0.5, p.z]);
      }
    }
  }
}
