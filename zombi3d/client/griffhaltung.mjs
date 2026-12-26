// Waffenhaltung der Außenansicht über Griffpunkte (E5, für alle Helden mit Mixamo-Skelett; die Comic-Helden bleiben bei haltung.mjs).
// Statt die Waffe starr in die Hand zu hängen und den Oberkörper nachzubiegen, wird die WAFFE geführt: Sie liegt relativ zur rechten Schulter bzw. zur Brustmitte und zeigt in Zielrichtung;
// die rechte Hand greift per IK den Punkt `griff`, die linke den Punkt `vorder` (Handfläche, nicht Handgelenk). Beine, Rumpf und Kopf kommen weiter aus den Mixamo-Clips; beim Zielen
// neigt sich die Wirbelsäule nur um einen Teil der Blickneigung (fester Winkel, kein Nachregeln). Alle Maße wachsen mit der Armlänge des Helden – einzustellen bleibt je Held nur die Waffengröße.
// Ist die Haltung nicht „frei“ (Treffer, am Boden, Schlag, Aufheben …) oder die Waffe eine Nahkampfwaffe, sitzt die Waffe in der Hand (Gewicht 0) und folgt dem Clip.
import * as THREE from 'three';
import { knochenStd } from './sockets.mjs';
import { weltDrehen, griffZiel, stuetzZiel, waffeAusHand, armAnZiel, schlaegerQuat, zweitGriffZiel, HAND_ABSTAND } from './griffik.mjs';
import { schwungLage, SCHWUNG_AUSSEN } from './schwung.mjs';
import { HELDEN_FRAUEN } from '../gemeinsam/regeln.mjs';

const GRAD = Math.PI / 180, ARM_BEZUG = 0.5;   // m: Armlänge (Schulter–Handgelenk), für die die Maße unten gelten
// Posen: anker = 'schulter' (rechtes Schultergelenk) | 'mitte' (zwischen den Schultern); ort = Griffpunkt der Waffe [rechts, oben, vorn] in m; gier (nach links) / nick (nach oben) / roll in Grad;
// anschlag: der Kolben liegt an der Schulter (ort = Kolbenende, der Griff liegt um die Kolbenlänge davor); ohne gier/nick zeigt die Waffe auf das Ziel.
export const POSEN = {
  lang: {
    ziel: { anker: 'schulter', ort: [-0.035, -0.11, 0.03], anschlag: true },
    bereit: { anker: 'schulter', ort: [-0.08, -0.27, 0.18], gier: 55, nick: -8, roll: -6 },   // 0.99.105 Gregor („linke Hand vorne am Gewehr, 3 cm nach dem Magazin beginnt der kleine Finger“): näher an die Brust, sonst reichte der linke Arm nicht und die Hand rutschte zum Griff. 0.99.101 Gregor: Gewehr verschwand im Körper (Weste); nach seinen Fotos (BW-Bereithaltung): fast waagerecht quer vor der Brust, Mündung links vorn (vorher [-0.02, -0.25, 0.2], gier 32, nick −22, roll −8)
    rennen: { anker: 'schulter', ort: [-0.07, -0.24, 0.2], gier: 58, nick: 36, roll: -10 },
    laden: { anker: 'schulter', ort: [-0.04, -0.22, 0.22], gier: 40, nick: 24, roll: -30 },
    haengen: { anker: 'mitte', ort: [0.06, -0.32, 0.17], gier: 15, nick: -68, roll: 0, frei: true },   // 12.12. Fernglas vor den Augen: Gewehr hängt am Riemen vor der Brust, Mündung nach unten
  },
  kurz: {
    ziel: { anker: 'mitte', ort: [0.05, -0.02, 0.4] },
    bereit: { anker: 'mitte', ort: [0.06, -0.2, 0.3], gier: 0, nick: -32 },
    rennen: null,   // Pistole beim Rennen: in der Hand, die Arme schwingen mit dem Clip
    laden: { anker: 'mitte', ort: [0.1, -0.18, 0.26], gier: 25, nick: 30, roll: -20 },
  },
};
// 0.99.121 Gregor („Soldaten haben hängende Schultern, wenn sie ein Gewehr tragen“): mit Langwaffe in der Griffhaltung beide Schultergelenke anheben – das Schlüsselbein
// dreht sich um sein Brustende, Arme und Gewehr gehen mit.
// 26.12. Gregor (Bild der Startseite): „einige Soldaten haben auch so komische Schultern“ – gehoben wurde in Zentimetern (3, 5 oder 7 cm). Das Schlüsselbein der Figuren ist
// aber nur 12–16 cm lang: 7 cm waren 26–34°, 5 cm 19–24°, bei kleinen Frauenfiguren schon 3 cm bis 20° – die Schulter saß am Hals. Jetzt zählt der Winkel, je Person
// 4 bis 9° (Frauen 4 bis 6°), an jeder Figur gleich; ein Mensch hebt sie beim Tragen einer Waffe um höchstens 11–15°. SCHULTERN.fest setzt für Prüfbilder alle auf einen Wert.
export const SCHULTERN = { grad: [4, 9], frau: [4, 6], fest: null };
// 23.12. Gregor („einige Zivilisten haben so verrenkte Schultern“): die Hebung gilt nur für Soldaten; in Hemd oder Top zog sie ab 5 cm sichtbar die Schulterkappen hoch.
const SOLDAT = /^(bw_|g_|soldat$|romy$|greta$)/;
// Grad, um die das Schlüsselbein gehoben wird
export function schulterHoehe(kennung, held) {
  if (held && !SOLDAT.test(held)) return 0;
  let h = 2166136261; for (const c of String(kennung)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const [von, bis] = HELDEN_FRAUEN.includes(held) || /^bw_f/.test(held ?? '') ? SCHULTERN.frau : SCHULTERN.grad;
  return von + (bis - von) * ((h >>> 8) % 1000) / 999;
}
const WIRBEL = [['Spine', 0.2], ['Spine1', 0.2], ['Spine2', 0.2]];   // Anteil der Blickneigung je Wirbel (zusammen 60 %)
const MAX_NICK = 55 * GRAD, MAX_GIER = 70 * GRAD;
// Nahkampfwaffe in der Hand: rechten Arm um so viel Grad vom Körper abspreizen (Einsatzkraft: Beintasche steht weit vor, Messer verschwand darin, der Schläger lief hindurch)
export const ABSPREIZEN = {};
const HANDGELENK = 58 * GRAD;   // Stützhand: so weit darf sie gegen den Unterarm gebeugt sein (Grenze rund 60–70°)
const ARME_UNTEN = ['stehen', 'gehen', 'rennen', 'sprinten'];
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _pH = new THREE.Vector3(), _qH = new THREE.Quaternion(), _pC = new THREE.Vector3(), _qC = new THREE.Quaternion(), _m = new THREE.Matrix4(), _qd = new THREE.Quaternion();
const _fr = new THREE.Vector3(), _fv = new THREE.Vector3(), _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3(), _hoch = new THREE.Vector3(0, 1, 0);
const _zp = new THREE.Vector3(), _zq = new THREE.Quaternion(), _pol = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _eins = new THREE.Vector3(1, 1, 1);

export class GriffHaltung {
  // koerper = Skelettwurzel, gruppe = Figur (Blickwinkel = gruppe.rotation.y), rahmen = { R, L } Handrahmen (griffik.handRahmen bzw. Hand-Socket)
  constructor(koerper, gruppe, rahmen, held = null, kennung = null) {
    const k = n => knochenStd(koerper, n);
    this.abspreizen = (ABSPREIZEN[held] ?? 0) * GRAD; this.sp = 0;
    this.gruppe = gruppe; this.wirbel = WIRBEL.map(([n, f]) => [k(n), f]).filter(([b]) => b);
    this.held = held; this.kennungSetzen(kennung ?? Math.random()); this.schl = [[k('Clavicle_R'), k('UpperArm_R')], [k('Clavicle_L'), k('UpperArm_L')]].filter(([c, a]) => c && a);
    this.R = { arm: k('UpperArm_R'), unter: k('Forearm_R'), hand: k('Hand_R'), rahmen: rahmen.R }; this.L = { arm: k('UpperArm_L'), unter: k('Forearm_L'), hand: k('Hand_L'), rahmen: rahmen.L };
    this.ok = [this.R, this.L].every(a => a.arm && a.unter && a.hand && a.rahmen);
    this.w = 0; this.wl = 0; this.aim = 0; this.rf = 0; this.ort = new THREE.Vector3(); this.richt = new THREE.Vector3(0, 0, 1); this.roll = 0; this.start = true; this.masse = 1; this.armL = ARM_BEZUG;
    if (this.ok) {   // Armlänge in der Ruhepose → Maßstab für die Posen
      koerper.updateWorldMatrix(true, true);
      const p = b => b.getWorldPosition(new THREE.Vector3());
      this.armL = p(this.L.arm).distanceTo(p(this.L.unter)) + p(this.L.unter).distanceTo(p(this.L.hand)); this.masse = this.armL / ARM_BEZUG;
    }
  }
  // waffe = Waffenobjekt (Kind der Figurgruppe; userData griffP, dreh, vorder, skala, hintenX, klasse 'lang' | 'kurz' | 'nah'); o = { ziel (Weltpunkt | null), zielt, anim, frei, laden (0..1 | null), ruck, dt }
  anwenden(waffe, o) {
    if (!this.ok || !waffe) { this.w = this.wl = this.aim = this.sp = 0; this.start = true; return; }
    const kl = waffe.userData.klasse, posen = POSEN[kl], dt = o.dt ?? 0.016, k = Math.min(1, dt * 10), g = this.gruppe, s = waffe.userData.skala ?? 1;
    const art = !posen || !o.frei ? null : o.fernglas && posen.haengen ? 'haengen' : o.laden != null ? 'laden' : o.zielt && o.ziel ? 'ziel' : o.anim === 'rennen' || o.anim === 'sprinten' ? 'rennen' : 'bereit', pose = art ? posen[art] : null;
    this.w += ((pose ? 1 : 0) - this.w) * k; this.aim += ((art === 'ziel' ? 1 : 0) - this.aim) * k;
    this.wl += ((pose && !pose.frei && waffe.userData.vorder ? 1 : 0) - this.wl) * k;
    this.rf += ((art === 'bereit' ? 1 : 0) - this.rf) * k;
    g.updateMatrixWorld(true);
    // Wirbelsäule: Teil der Blickneigung (um die Querachse der Figur)
    const b = g.rotation.y, vor = _x.set(Math.sin(b), 0, Math.cos(b)), rechts = _z.set(-Math.cos(b), 0, Math.sin(b));
    if (this.aim > 0.01 && o.ziel) {
      this.R.arm.getWorldPosition(_v); _d.copy(o.ziel).sub(_v);
      const nick = THREE.MathUtils.clamp(Math.atan2(_d.y, Math.hypot(_d.x, _d.z)), -MAX_NICK, MAX_NICK) * this.aim;
      for (const [bn, f] of this.wirbel) weltDrehen(bn, _qd.setFromAxisAngle(rechts, nick * f));
    }
    if (this.abspreizen) {   // um die Achse „unten × rechts“: der hängende Arm geht nach außen
      this.sp += ((!posen && ARME_UNTEN.includes(o.anim) ? 1 : 0) - this.sp) * k;
      if (this.sp > 0.005) weltDrehen(this.R.arm, _qd.setFromAxisAngle(_v.set(0, -1, 0).cross(rechts).normalize(), this.abspreizen * this.sp));
    }
    const hoch = SCHULTERN.fest ?? this.hoch; if (kl === 'lang' && this.w > 0.005 && hoch) this.schulternHeben(hoch * GRAD * this.w);
    // Lage aus der Hand (Clip): gilt allein bei Gewicht 0 (Nahkampf, Treffer, Boden …)
    waffeAusHand(this.R.rahmen, waffe, _pH, _qH, s);
    if (this.w < 0.005) { this.start = true; return this.setzen(waffe, _pH, _qH, s); }
    // Lage an Schulter/Brust
    if (pose) {
      const m = this.masse, zielRicht = _d;
      const anker = this.R.arm.getWorldPosition(_v); if (pose.anker === 'mitte') anker.add(this.L.arm.getWorldPosition(_y)).multiplyScalar(0.5);
      // Richtung in Figurkoordinaten (rechts, oben, vorn): aus dem Ziel oder aus gier/nick der Pose
      let gier = (pose.gier ?? 0) * GRAD, nick = (pose.nick ?? 0) * GRAD;
      if (pose.gier === undefined && o.ziel) {
        zielRicht.copy(o.ziel).sub(anker).addScaledVector(rechts, -pose.ort[0] * m); zielRicht.y -= pose.ort[1] * m;
        nick = THREE.MathUtils.clamp(Math.atan2(zielRicht.y, Math.hypot(zielRicht.x, zielRicht.z)), -MAX_NICK, MAX_NICK);
        gier = THREE.MathUtils.clamp(Math.atan2(-zielRicht.dot(rechts), zielRicht.dot(vor)), -MAX_GIER, MAX_GIER);
      }
      const soll = _y.set(-Math.sin(gier) * Math.cos(nick), Math.sin(nick), Math.cos(gier) * Math.cos(nick));   // [rechts, oben, vorn]
      const ort = _zp.set(pose.ort[0] * m, pose.ort[1] * m, pose.ort[2] * m); if (pose.anschlag) ort.addScaledVector(soll, -(waffe.userData.hintenX ?? -0.25) * s);
      const kk = this.start ? 1 : Math.min(1, dt * 9); this.start = false;
      this.ort.lerp(ort, kk); this.richt.lerp(soll, kk).normalize(); this.roll += ((pose.roll ?? 0) * GRAD - this.roll) * kk; this.anker = pose.anker;
    }
    const anker = this.R.arm.getWorldPosition(_v); if (this.anker === 'mitte') anker.add(this.L.arm.getWorldPosition(_y)).multiplyScalar(0.5);
    // 0.99.102 Gregor (Startseite: Gewehr schief, linker Ellbogen hoch): die Bereithaltung folgt der Schulterlinie, nicht der Blickrichtung der Figur – die Mixamo-Steh-
    // bewegung mit Gewehr dreht den Oberkörper stark zur Seite, das Gewehr lag dann quer zum Körper und die Stützhand musste um ihn herumgreifen. Zielen bleibt in Blickrichtung.
    const fr = _fr.copy(rechts), fv = _fv.copy(vor);
    if (this.rf > 0.005) {
      _t1.subVectors(this.R.arm.getWorldPosition(_t1), this.L.arm.getWorldPosition(_t2)); _t1.y = 0;
      if (_t1.lengthSq() > 1e-6) { fr.lerp(_t1.normalize(), this.rf).normalize(); fv.crossVectors(_hoch, fr).normalize(); }
    }
    const d = _d.set(0, 0, 0).addScaledVector(fr, this.richt.x).addScaledVector(fv, this.richt.z); d.y = this.richt.y; d.normalize();
    _pC.copy(anker).addScaledVector(fr, this.ort.x).addScaledVector(fv, this.ort.z); _pC.y += this.ort.y;
    const ruck = o.ruck ?? 0; if (ruck > 0.01) _pC.addScaledVector(d, -0.035 * ruck);
    const oben = _y.set(0, 1, 0).addScaledVector(d, -d.y).normalize(), seit = _z.crossVectors(d, oben);   // Waffenrahmen: +x Lauf, +y oben, +z rechts
    _qC.setFromRotationMatrix(_m.makeBasis(d, oben, seit));
    if (this.roll) _qC.multiply(_qd.setFromAxisAngle(_x.set(1, 0, 0), this.roll));
    if (ruck > 0.01) _qC.multiply(_qd.setFromAxisAngle(_x.set(0, 0, 1), 0.07 * ruck));   // Rückstoß hebt den Lauf
    const w = this.w * this.w * (3 - 2 * this.w);
    _pC.lerpVectors(_pH, _pC, w); _qC.copy(_qH.slerp(_qC, w));   // (slerpQuaternions darf nicht auf eines seiner Argumente schreiben)
    this.setzen(waffe, _pC, _qC, s);
    if (pose?.frei) return;   // hängt am Riemen: die Hände halten das Fernglas (client/fernglas.mjs)
    // Arme: rechte Hand an den Griff, linke an den Vorderschaft (rückt zum Griff hin, wenn der Arm nicht reicht; beim Nachladen ans Magazin)
    this.pol(this.R, this.L, 0.35); griffZiel(waffe, _zp, _zq); armAnZiel(this.R, _zp, _zq, _pol, Math.min(1, w * 3));
    if (this.wl > 0.01 && waffe.userData.vorder) {
      const stuetz = kl === 'kurz' ? 'seite' : 'unter', L = this.L, schulter = L.arm.getWorldPosition(_v), weit = this.armL * 0.97 + L.rahmen.position.length() * 0.3;
      const lad = o.laden != null && pose ? Math.sin(Math.PI * Math.min(1, o.laden)) : 0, mag = lad > 0 ? _x.set(-0.45 * waffe.userData.vorder.x, -0.1 - 0.05 * Math.sin(o.laden * Math.PI * 4), 0).multiplyScalar(lad) : null;
      let zurueck = 0; stuetzZiel(waffe, stuetz, _zp, _zq, 0, mag);
      for (let i = 0; i < 10 && _zp.distanceTo(schulter) > weit && kl !== 'kurz'; i++) { zurueck += 0.025; stuetzZiel(waffe, stuetz, _zp, _zq, zurueck, mag); }
      this.pol(L, this.R, 0.6); armAnZiel(L, _zp, _zq, _pol, this.wl * this.wl * (3 - 2 * this.wl), HANDGELENK);
    }
  }
  // Beidhändiger Schläger-Schwung (schwung.mjs), nach anwenden() im selben Bild (die Waffe liegt dort in der rechten Hand): Oberkörper mitdrehen, Schläger führen,
  // beide Hände per IK an den Griff. p = Anteil des Schwungs 0..1
  schwingen(waffe, p) {
    if (!this.ok || !waffe) return;
    const l = schwungLage(SCHWUNG_AUSSEN, p), w = l.w, s = waffe.userData.skala ?? 1, g = this.gruppe, b = g.rotation.y, m = this.masse;
    if (w < 0.005) return;
    for (const [bn] of this.wirbel) weltDrehen(bn, _qd.setFromAxisAngle(_v.set(0, 1, 0), l.dreh * w / this.wirbel.length));
    g.updateMatrixWorld(true);
    const vor = _x.set(Math.sin(b), 0, Math.cos(b)), rechts = _z.set(-Math.cos(b), 0, Math.sin(b));
    const welt = ([r, o, v], aus) => { aus.set(0, o, 0).addScaledVector(rechts, r).addScaledVector(vor, v); return aus; };
    waffeAusHand(this.R.rahmen, waffe, _pH, _qH, s);
    schlaegerQuat(welt(l.richtung, _d), welt(l.finger, _v), _qC);
    // Griffpunkt (Mitte des Griffs) an den Ort ab der Mitte zwischen den Schultern
    welt(l.ort, _pC).multiplyScalar(m).add(this.R.arm.getWorldPosition(_v).add(this.L.arm.getWorldPosition(_y)).multiplyScalar(0.5));
    _pC.sub(_v.set(waffe.userData.griffP.x, 0, 0).multiplyScalar(s).applyQuaternion(_qC));
    _pC.lerpVectors(_pH, _pC, w); _qC.copy(_qH.slerp(_qC, w));
    this.setzen(waffe, _pC, _qC, s);
    const k = Math.min(1, w * 2.5);
    this.pol(this.R, this.L, 0.55); griffZiel(waffe, _zp, _zq); armAnZiel(this.R, _zp, _zq, _pol, k);
    this.pol(this.L, this.R, 0.55); zweitGriffZiel(waffe, HAND_ABSTAND * m, _zp, _zq); armAnZiel(this.L, _zp, _zq, _pol, k);
  }
  kennungSetzen(kennung) { this.hoch = schulterHoehe(kennung, this.held); }
  // Schlüsselbeine um w (rad) nach oben drehen; steht eines schon steil, nie weiter als bis 60° über die Waagerechte
  schulternHeben(w) {
    for (const [c, a] of this.schl) {
      c.getWorldPosition(_t1); a.getWorldPosition(_t2).sub(_t1); const l = _t2.length(), q = Math.hypot(_t2.x, _t2.z); if (l < 1e-4 || q < 1e-4) continue;
      const alt = Math.atan2(_t2.y, q), neu = Math.max(alt, Math.min(alt + w, Math.PI / 3)), f = Math.cos(neu) / q;
      _t1.copy(_t2).normalize(); _t2.set(_t2.x * f, Math.sin(neu), _t2.z * f); weltDrehen(c, _qd.setFromUnitVectors(_t1, _t2.normalize()));
    }
  }
  // Ellbogen-Hinweis: nach unten und nach außen (von der anderen Schulter weg)
  pol(arm, gegen, aussen) { arm.arm.getWorldPosition(_pol).sub(gegen.arm.getWorldPosition(_y)).normalize().multiplyScalar(aussen); _pol.y -= 1; return _pol; }
  // Weltlage → lokale Matrix der Waffe (Kind der Figurgruppe)
  setzen(waffe, pos, quat, s) {
    _m.compose(pos, quat, _eins.set(s, s, s)); waffe.matrix.copy(waffe.parent.matrixWorld).invert().multiply(_m); waffe.matrixAutoUpdate = false; waffe.matrixWorld.copy(_m);
    for (const c of waffe.children) c.updateMatrixWorld(true);
  }
}
