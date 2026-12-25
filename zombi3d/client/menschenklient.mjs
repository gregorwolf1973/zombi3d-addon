// Menschen der Stadt zeichnen (0.32.0; seit 0.34.0 realistische Figuren, menschenmodelle.mjs): Modelle erst beim ersten Bedarf, je Mensch ein Zeichenaufruf.
// Sparsam fürs Tablet: nur im Sichtradius und Sichtkegel animiert, fern seltener und mit dem vereinfachten Netz, Schatten nur ganz nah. Gebissene (lp > 0) taumeln,
// liegen in einer Blutlache und werden zunehmend fahl und blutig, bis der Server sie durch einen Zombie in derselben Gestalt ersetzt.
import * as THREE from 'three';
import { menschModell, menschKlon } from './menschenmodelle.mjs';
import { MENSCH_ANIM, MA, MENSCH_WEIT, MENSCH_FERN, MENSCH_NAH, menschTakt } from '../gemeinsam/menschen.mjs';
import { drehen, ruhigeAnim } from '../gemeinsam/glaetten.mjs';
import { kopfDrehen, KOPF_MAX } from './kauern.mjs';
import { MenschDinge } from './menschdinge.mjs';   // 25.12. Handy, Karton, Gießkanne

const SCHATTEN_NAH = 22;   // m
// 0.63.0 Taschenlampen: nachts trägt jeder zehnte Mensch eine – Lichtkegel und Lichtfleck am Boden (nur gemalt, kein echtes Licht: fürs Tablet)
export const LAMPE_AB = 0.45, LAMPE_JE = 10;
export const traegtLampe = id => Number(String(id).replace(/\D/g, '')) % LAMPE_JE === 3;
let lampenTeile = null;
function lampeBauen() {
  if (!lampenTeile) {
    const licht = deck => new THREE.MeshBasicMaterial({ color: 0xfff1c4, transparent: true, opacity: deck, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexColors: true });
    const verlauf = (g, hell) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.fill(hell(p.getX(i), p.getY(i), p.getZ(i)), i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };
    const kegel = new THREE.ConeGeometry(0.75, 4.6, 14, 6, true).translate(0, -2.3, 0).rotateX(-1.31).translate(0.22, 1.12, 0.3);   // Spitze an der Hand, schräg nach vorn unten
    const fleck = new THREE.CircleGeometry(1, 20, 0, Math.PI * 2).rotateX(-Math.PI / 2);
    lampenTeile = { kegel: verlauf(kegel, (x, y, z) => Math.max(0, 1 - (z - 0.3) / 4.4) ** 1.5), kegelMat: licht(0.22),
      fleck: verlauf(fleck, (x, y, z) => Math.max(0, 1 - Math.hypot(x, z)) ** 0.8).scale(0.95, 1, 1.5).translate(0.2, 0.04, 4.3), fleckMat: licht(0.55),
      punkt: new THREE.SphereGeometry(0.045, 8, 6).translate(0.22, 1.12, 0.32), punktMat: new THREE.MeshBasicMaterial({ color: 0xfffbe8 }) };
  }
  const t = lampenTeile, g = new THREE.Group();
  for (const [geo, mat] of [[t.kegel, t.kegelMat], [t.fleck, t.fleckMat], [t.punkt, t.punktMat]]) { const m = new THREE.Mesh(geo, mat); m.renderOrder = 9; g.add(m); }
  return g;
}
const BLENDE = 0.2, EINMAL = new Set([MA.getroffen, MA.liegen]), LAUF = { [MA.gehen]: ['gehen', 1.3], [MA.rennen]: ['rennen', 3.2], [MA.tragen]: ['tragen', 0.6], [MA.humpeln]: ['humpeln', 0.65] };   // Eigentempo der Lauf-Clips aus dem Modell, sonst diese Werte (m/s)

export class MenschenDarstellung {
  constructor(scene, hoehe, blut = null) {
    this.scene = scene; this.hoehe = hoehe; this.blut = blut; this.aktiv = new Map(); this.bild = 0;
    this.kegel = new THREE.Frustum(); this.dinge = new MenschDinge(scene); this.m = new THREE.Matrix4(); this.kugel = new THREE.Sphere(new THREE.Vector3(), 1.4);
  }
  bauen(m) {
    const d = menschModell(m.typ); if (!d) return null;
    const k = menschKlon(d, m.farbe ?? 0), g = new THREE.Group(); g.add(k.wurzel);
    const mixer = new THREE.AnimationMixer(k.wurzel), aktionen = MENSCH_ANIM.map((n, i) => {
      const c = d.clips[n]; if (!c) return null;
      const a = mixer.clipAction(c); if (EINMAL.has(i)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } return a;
    });
    this.scene.add(g);
    const o = { g, netze: [k.nah, k.fern], material: k.material, tempo: d.tempo, mixer, aktionen, anim: -1, dt: 0, x: m.x, z: m.z, v: 0, istFern: false, versatz: Math.random() };
    this.aktiv.set(m.id, o); return o;
  }
  spielen(o, anim, sofort) {
    const neu = o.aktionen[anim], alt = o.aktionen[o.anim];
    o.anim = anim; if (!neu) return;
    neu.reset().play(); if (sofort && EINMAL.has(anim)) neu.time = neu.getClip().duration; else if (!EINMAL.has(anim)) neu.time = o.versatz * neu.getClip().duration;   // nicht alle im Gleichschritt
    if (alt && alt !== neu) { if (sofort) alt.stop(); else neu.crossFadeFrom(alt, BLENDE, false); }
  }
  // liste: Netz.menschen() [{ id, typ, farbe, x, z, blick, anim, lp }]; detail = Grafikstufe (wie bei den Zombies)
  aktualisieren(dt, liste, kam, detail = { faktor: 1, schattenN: 1 }, dunkel = 0) {
    const da = new Set(), c = kam.position; this.bild++;
    this.kegel.setFromProjectionMatrix(this.m.multiplyMatrices(kam.projectionMatrix, kam.matrixWorldInverse));
    const zoom = Math.min(1, Math.tan((kam.fov ?? 60) * Math.PI / 360) / Math.tan(Math.PI / 6));   // Zielen vergrößert: für die Netzstufe zählt, wie groß er erscheint
    for (const m of liste) {
      const d = Math.hypot(m.x - c.x, m.z - c.z); if (d > MENSCH_WEIT) continue;
      let o = this.aktiv.get(m.id); const neu = !o; o ??= this.bauen(m); if (!o) continue;
      da.add(m.id);
      const y = m.y ?? this.hoehe(m.x, m.z); o.g.position.set(m.x, y, m.z); o.g.rotation.y = o.dreh = drehen(o.dreh, m.blick, dt);
      const bew = ruhigeAnim(o, m.anim, dt, MA.stehen, [MA.gehen, MA.rennen, MA.tragen, MA.humpeln]);
      if (dt > 0) { const v = Math.hypot(m.x - o.x, m.z - o.z) / dt; o.v += (Math.min(8, v) - o.v) * Math.min(1, dt * 6); } o.x = m.x; o.z = m.z;
      if (o.anim !== bew) {
        this.dinge.wechsel(o, bew, y, neu);
        if (m.anim === MA.getroffen && !neu) this.blut?.spritzer(m.x, m.z, 0, -Math.sin(m.blick), -Math.cos(m.blick), 0.5, 5);   // er fällt nach hinten: die Lache entsteht dort, wo er liegen wird
        this.spielen(o, bew, neu);
        if (neu) o.mixer.update(0.001);
      }
      if (o.lp !== m.lp) { o.lp = m.lp; o.material.userData.u.uZombie.value = m.lp ? 0.25 + 0.75 * m.lp / 100 : 0; }
      const a = o.aktionen[o.anim], lauf = LAUF[o.anim]; if (a && lauf) a.timeScale = Math.max(0.5, Math.min(1.6, o.v / (o.tempo[lauf[0]] || lauf[1]) || 1));
      const lampe = dunkel >= LAMPE_AB && !m.lp && m.anim !== MA.liegen && m.anim !== MA.ducken && m.anim !== MA.deckung && m.y === undefined && traegtLampe(m.id);   // Versteckte machen sie aus
      if (lampe && !o.lampe) o.g.add(o.lampe = lampeBauen()); if (o.lampe) o.lampe.visible = lampe;
      this.kugel.center.set(m.x, y + 0.9, m.z);
      const takt = menschTakt(d, this.kegel.intersectsSphere(this.kugel), detail.faktor);
      o.dt += dt;
      if (takt && (this.bild + Number(m.id.replace(/\D/g, ''))) % takt === 0) {
        if (m.kopf !== undefined) o.kopf = (o.kopf ?? 0) + (Math.max(-KOPF_MAX, Math.min(KOPF_MAX, Math.atan2(Math.sin(m.kopf), Math.cos(m.kopf)))) - (o.kopf ?? 0)) * Math.min(1, o.dt * 5);   // 23.12. Bewohner im Versteck schauen den Spieler an
        o.mixer.update(o.dt); o.dt = 0; if (o.ding) this.dinge.halten(o); if (Math.abs(o.kopf ?? 0) > 0.01) kopfDrehen(o.kopfKnochen ??= ['Neck', 'Head'].map(n => o.g.getObjectByName(n)).filter(Boolean), o.kopf);
      }
      const fern = d * zoom > (o.istFern ? MENSCH_NAH : MENSCH_FERN) * detail.faktor;
      if (fern !== o.istFern) { o.istFern = fern; o.netze[0].visible = !fern; o.netze[1].visible = fern; }
      const schatten = detail.schattenN > 0 && d < SCHATTEN_NAH; if (o.schatten !== schatten) { o.schatten = schatten; for (const n of o.netze) n.castShadow = schatten; }
    }
    this.dinge.schritt(dt);
    for (const [id, o] of this.aktiv) if (!da.has(id)) { this.scene.remove(o.g); o.mixer.stopAllAction(); o.material.dispose(); for (const n of o.netze) n.skeleton?.dispose(); this.aktiv.delete(id); }
  }
}
