// Animierte Ego-Waffen (Probe 0.43): fertige Arme+Waffe mit eigenen Clips (Sketchfab „FPS Character Animation Pack“, Cristian David Duque Camacho, CC BY)
// statt der gerechneten Arme aus egosicht.mjs. Optional: liegt die Datei nicht im Asset-Ordner (assets/egowaffen/<waffe>.glb, nicht im Repo, bis die Herkunft
// aller Teile geklärt ist), bleibt die gerechnete Ego-Waffe. Die Kamera sitzt am Kopfknochen des Pakets (CB-Head): der Kopf folgt den Clips, wir rechnen ihn
// jedes Bild heraus, damit Arme und Waffe relativ zur Ego-Kamera so stehen, wie der Animator sie aus der Kopfkamera gesehen hat.
import * as THREE from 'three';
import { visierAnbauen, visierAusMessung } from './visierlinie.mjs';
import { GLTFLoader } from './lib/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './lib/jsm/libs/meshopt_decoder.module.js';
import { infoLaden } from './info.mjs';
import { faustBallen } from './egofaust.mjs';

// Waffe → Datei und Abgleich. kopf: Name des Kopfknochens; dreh: Drehung vom Kopfrahmen in den Kamerarahmen (Kamera blickt −z, oben +y); versatz: Feinlage in m (Kamerarahmen)
// waffe: ein Knoten des Waffenskeletts – die Mündung ist das Ende des Waffennetzes entlang seiner längsten Ausdehnung, das weiter vom Kopf weg liegt (beim Laden bestimmt);
// blitz: Größe des Mündungsfeuers gegenüber der gerechneten Waffe (das Paket steht weiter von der Kamera weg). Alle drei Pakete stammen vom selben Urheber und Rig.
// Lage der Kamera im Kopfrahmen von Hand eingemessen (Prüfbilder, tools/pruefen_egohand.mjs): Blick = lokale x-Achse des Kopfknochens, oben = −z; versatz zieht die Kamera zurück
// (die Pakete sind größer als unsere Welt, der Animator hatte ein weiteres Sichtfeld). Nachrechnen: tools/egopaket_lage.mjs (Waffe im Kopfrahmen: Lauf = +y, Oberseite = +x).
export const EGO_PAKETE = {
  pistole: { datei: 'pistole.glb', laenge: 0.2, oben: '-z', kopf: 'CB-Head', dreh: [-Math.PI / 2, -Math.PI / 2, 0], versatz: [0, 0, -1.2], waffe: 'DEF_Cuerpo', vorn: '+y', blitz: 2.2 },   // vorn: Laufrichtung am Waffenknochen (Hahn liegt bei −y)
  gewehr: { datei: 'ak47.glb', kopf: 'CB-Head', dreh: [-Math.PI / 2, -Math.PI / 2, 0], versatz: [0.05, 0.03, -0.8], huefte: [0.03, -0.07, 0], waffe: 'Grip', vorn: '-y', blitz: 1.4, ersatz: { modell: 'modelle/gewehr.glb', laenge: 0.88 } },   // 0.99.6 G95 statt der AK des Pakets   // Magazin und Verschluss liegen bei −y vor dem Griff
  // schrot (saps12.glb): liegt mit dieser Lage hinter der Kamera – Rig weicht ab, noch offen
  // 0.52.0 Fäuste: „Fists (2025) | First Person Animations“ von 1Matzh (Sketchfab, CC BY 4.0), verschlankt (79 Knochen) – optional in client/modelle/ego/ (nicht im öffentlichen Repo; ohne Datei bleiben die gerechneten Arme). Knoten „EgoKopf“ = Kamera.
  // Messer: dieselben Arme, das Spielmesser sitzt in der rechten Faust (inHand), Stich = rechter Schlag. faust: Finger dieser Hände übernehmen die geballte Haltung aus dem Clip „Block_Loop“
  faust: { pfad: 'modelle/ego/faust.glb', kopf: 'EgoKopf', dreh: [0, 0, 0], versatz: [0, 0, 0], nahkampf: true, faust: 'LR', boxer: true, rollen: { Equip: 'Equip', Idle: 'Idle', Walk: 'Walk', Run: 'Sprint_Type_1', Fire: 'Punch_R', Fire2: 'Punch_L' } },
  messer: { pfad: 'modelle/ego/faust.glb', kopf: 'EgoKopf', dreh: [0, 0, 0], versatz: [0, 0, 0], nahkampf: true, faust: 'R', rollen: { Equip: 'Equip', Idle: 'Idle', Walk: 'Walk', Run: 'Sprint_Type_1', Fire: 'Punch_R' } },
};
// Rollen der Clips und ihre Namensenden in den Paketen (RIG_UE5_Comando_[AK_]<Ende>); bei mehreren Treffern gewinnt das längste Ende (Aim_Fire vor Fire)
const ALIAS = { Equip: ['Equip'], Idle: ['Idle'], Aim_Idle: ['Aim_Idle', 'Idle_Aim'], Walk: ['Walk'], Aim_Walk: ['Aim_Walk', 'Walk_Aim'], Run: ['Run'], Fire: ['Fire'], Aim_Fire: ['Aim_Fire'],
  Pump: ['Accion_Fire'], ReloadIn: ['IdleToReload'], Reload: ['Reload'], ReloadOut: ['ReloadToIdle'], Change: ['Change'], Hold: ['Hold'] };
function rolle(name) { let best = null, l = 0; for (const [r, enden] of Object.entries(ALIAS)) for (const e of enden) if (name.endsWith('_' + e) && e.length > l) { best = r; l = e.length; } return best; }
const _m = new THREE.Matrix4(), _k = new THREE.Matrix4(), _r = new THREE.Matrix4(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _eins = new THREE.Vector3(1, 1, 1);

// Knoten per Namensanfang finden (der Sketchfab-Export hängt _NN an)
const knoten = (g, name) => { let t = null; g.traverse(o => { if (!t && (o.name === name || o.name.startsWith(name + '_'))) t = o; }); return t; };

// Waffe vermessen im Rahmen des Waffenknotens kn (aktuelle Pose): längste Achse des Waffennetzes; vorn = das Ende, das weiter vom Kopf weg liegt (Mittelpunkt der Ecken in den
// äußersten 3 %), hinten = das andere Ende, mitte = Schwerpunkt aller Ecken (liegt wegen Griff und Magazin unter der Laufachse)
function waffeVermessen(szene, kn, kopf, vorn = null) {
  szene.updateMatrixWorld(true); let netz = null; szene.traverse(o => { if (!netz && o.isSkinnedMesh && o.skeleton.bones.includes(kn)) netz = o; });   // das Netz, dessen Skelett den Waffenknochen trägt
  if (!netz) return null;
  netz.skeleton?.update();
  const n = netz.geometry.attributes.position.count, schritt = Math.max(1, Math.floor(n / 20000)), pts = [], v = new THREE.Vector3();
  for (let i = 0; i < n; i += schritt) { (netz.isSkinnedMesh ? netz.getVertexPosition(i, v) : v.fromBufferAttribute(netz.geometry.attributes.position, i)).applyMatrix4(netz.matrixWorld); pts.push(kn.worldToLocal(v.clone())); }
  const box = new THREE.Box3().setFromPoints(pts), groesse = box.getSize(new THREE.Vector3()), a = vorn ? vorn[1] : groesse.x >= groesse.y && groesse.x >= groesse.z ? 'x' : groesse.y >= groesse.z ? 'y' : 'z';
  const lo = box.min[a], hi = box.max[a], rand = (hi - lo) * 0.03, mitte = sel => { const q = pts.filter(sel), c = new THREE.Vector3(); for (const x of q) c.add(x); return c.divideScalar(q.length || 1); };
  const plus = mitte(q => q[a] > hi - rand), minus = mitte(q => q[a] < lo + rand), k = kn.worldToLocal(kopf.getWorldPosition(new THREE.Vector3())), vornPlus = vorn ? vorn[0] === '+' : plus.distanceTo(k) >= minus.distanceTo(k);
  const v0 = vornPlus ? plus : minus, h0 = vornPlus ? minus : plus, m0 = mitte(() => true), lv = v0.clone().sub(h0).normalize(), dm = m0.clone().sub(h0); dm.addScaledVector(lv, -dm.dot(lv));
  const oben = dm.lengthSq() > 1e-14 ? dm.normalize().negate() : null;
  if (oben) { const i = [0, 1, 2].filter(j => j !== 'xyz'.indexOf(a)).reduce((b, j) => Math.abs(oben.getComponent(j)) > Math.abs(oben.getComponent(b)) ? j : b); const sg = Math.sign(oben.getComponent(i)); oben.set(0, 0, 0).setComponent(i, sg); }   // auf die nächste Knochenachse (Waffenknochen liegen achsparallel)   // 20.12. Visier: oben = weg vom Schwerpunkt (Griff und Magazin hängen unter dem Lauf)
  return { vorn: v0, hinten: h0, mitte: m0, achse: a, groesse: groesse.toArray(), oben, pts };
}

export class EgoPaket {
  constructor(art, def, gltf) {
    this.art = art; this.def = def; this.szene = gltf.scene; this.halter = new THREE.Group(); this.halter.add(this.szene);
    // Metall ohne Umgebungsbild wird in three.js schwarz (die Ego-Szene hat nur Halbkugel- und Sonnenlicht): Metallanteil kräftig senken, etwas rauer
    this.szene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; for (const m of [].concat(o.material)) if (m.isMeshStandardMaterial) { m.metalness = Math.min(m.metalness, 0.25); m.roughness = Math.max(m.roughness, 0.55); } } });
    this.kopf = knoten(this.szene, def.kopf); if (!this.kopf) throw new Error('Kopfknochen fehlt: ' + def.kopf);
    this.mixer = new THREE.AnimationMixer(this.szene); this.akt = {};
    const eigen = def.rollen && Object.fromEntries(Object.entries(def.rollen).map(([r, ende]) => ['rig|' + ende, r]));   // Pakete mit festen Clip-Namen (Fäuste)
    for (const c of gltf.animations) { const r = eigen ? eigen[c.name] : rolle(c.name); if (r) this.akt[r] = this.mixer.clipAction(c); }
    for (const n of ['Fire', 'Fire2', 'Aim_Fire', 'Pump', 'Equip', 'Change', 'ReloadIn', 'Reload', 'ReloadOut']) if (this.akt[n]) { this.akt[n].setLoop(THREE.LoopOnce, 1); this.akt[n].clampWhenFinished = true; }
    this.laden = ['ReloadIn', 'Reload', 'ReloadOut'].map(n => this.akt[n]).filter(Boolean);   // Nachladen in Teilen (Schrotflinte) oder ein Clip
    this.basis = null; this.einmal = null; this.ladenAn = false;
    const mk = def.waffe ? knoten(this.szene, def.waffe) : null; this.muendung = new THREE.Object3D(); (mk ?? this.szene).add(this.muendung); this.blitzFaktor = def.blitz ?? 1;
    this.versatz = new THREE.Vector3(...(def.versatz ?? [0, 0, 0])); this.huefte = new THREE.Vector3(...(def.huefte ?? [0, 0, 0])); this.hw = 1; this.dreh = new THREE.Matrix4().makeRotationFromEuler(_e.set(...def.dreh));   // Kamera relativ zum Kopf   // huefte: zusätzlicher Versatz ohne Zielen (m, Kamerarahmen)
    this.waffe = mk && waffeVermessen(this.szene, mk, this.kopf, def.vorn);   // in der Ruhepose (in animierten Posen liefert getVertexPosition hier Unsinn); die Waffe ist starr
    if (this.waffe) this.muendung.position.copy(this.waffe.vorn);
    this.geeicht = true;
    if (this.waffe && def.oben) this.waffe.oben = new THREE.Vector3().setComponent('xyz'.indexOf(def.oben[1]), def.oben[0] === '-' ? -1 : 1);   // von Hand eingemessen
    if (def.ersatz && this.waffe) this.ersatzEinsetzen(mk, def.ersatz);
    else if (this.waffe) this.visier = visierAusMessung(mk, this.waffe, art, def.laenge);   // 20.12. Kimme und Korn aus der Form des Paketmodells (Pistole: oben = −z von Hand)
    if (this.waffe) delete this.waffe.pts;
    // Nachbesserungen nach dem Mixer: fest (Knochen → Drehung, geballte Finger) und zusatz (Knochen → Zusatzdrehung, Unterarm beim Messer)
    this.fest = []; this.zusatz = []; this.vorher = new Map();
    const ballen = def.faust && gltf.animations.find(c => c.name === 'rig|Block_Loop');
    for (const t of ballen?.tracks ?? []) {
      const m = /^(DEF-(?:f_[a-z]+|thumb)0\d([LR]))(?:_\d+)?\.quaternion$/.exec(t.name); if (!m || !def.faust.includes(m[2])) continue;
      const k = this.szene.getObjectByName(t.name.slice(0, -'.quaternion'.length)); if (k) this.fest.push([k, new THREE.Quaternion().fromArray(t.values, 0)]);
    }
    // 10.12. Gregor: geschlossene Boxerfaust statt der Block_Loop-Finger (client/egofaust.mjs), nur bei bloßen Fäusten (boxer) – das Messer braucht die offenere Greifhaltung; passt das Skelett nicht, bleibt Block_Loop
    for (const [k, q] of def.boxer ? [...def.faust].flatMap(sd => faustBallen(this.szene, sd)) : []) { const e = this.fest.find(([b]) => b === k); if (e) e[1] = q; else this.fest.push([k, q]); }
    this.ausziehen();
  }
  // 0.99.6 Gregor: „Erst sehe ich das G95, dann wird es durch das alte Gewehr ersetzt“ – das Paket bringt seine AK mit. Die AK-Netze (Skelett mit dem Waffenknochen) werden
  // ausgeblendet, das Spielmodell hängt am Waffenknochen: Lauf = Richtung hinten → vorn der AK, oben = weg vom Magazin(knochen), Größe = AK-Länge im Paket / echte Länge
  // (e.laenge m); Ursprung = Griffpunkt des Spielmodells am Knochen-Ursprung (Pistolengriff).
  // 12.12. Gregor: „beim Laden immer noch eine Kontur einer AK47“ – die AK sofort ausblenden; nur wenn das G95 fehlt, kommt sie zurück.
  ersatzEinsetzen(mk, e) {
    const akNetze = []; this.szene.traverse(o => { if (o.isSkinnedMesh && o.skeleton.bones.includes(mk)) { akNetze.push(o); o.visible = false; } });
    const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
    const art = this.art; lader.loadAsync(e.modell).then(g => {
      const w = this.waffe, i = 'xyz'.indexOf(w.achse), lauf = new THREE.Vector3().setComponent(i, this.def.vorn?.[0] === '-' ? -1 : 1), L = w.groesse[i];   // Laufachse des Pakets (vorn)
      const mag = mk.children.find(c => /^Magazine/.test(c.name)), m = mag ? mag.position.clone() : new THREE.Vector3(0, 0, -1);
      const oben = m.addScaledVector(lauf, -m.dot(lauf)).normalize().negate(), rechts = new THREE.Vector3().crossVectors(lauf, oben).normalize(), s = L / e.laenge;
      // Seelenachse: Mündung der AK (w.vorn) quer zur Laufachse gegen die Mündungshöhe des Spielmodells (Marker „muendung“) – beide Läufe auf einer Linie
      const mu = g.scene.getObjectByName('muendung'), hoch = w.vorn.dot(oben) - (mu ? mu.position.y * s : 0), seit = w.vorn.dot(rechts) - (mu ? mu.position.z * s : 0);
      const modell = g.scene; modell.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; for (const mt of [].concat(o.material)) if (mt.isMeshStandardMaterial) { mt.metalness = Math.min(mt.metalness, 0.25); mt.roughness = Math.max(mt.roughness, 0.55); } } });
      modell.matrixAutoUpdate = false; modell.matrix.makeBasis(lauf, oben, rechts).scale(new THREE.Vector3().setScalar(s)).setPosition(oben.clone().multiplyScalar(hoch).addScaledVector(rechts, seit)); modell.matrixWorldNeedsUpdate = true;
      mk.add(modell); this.ersatz = modell; this.visier = visierAnbauen(modell, art);   // 20.12. Holo-Visier und Vergrößerer am G95
    }, err => { console.info('Ego-Ersatzwaffe fehlt:', err.message); for (const o of akNetze) o.visible = true; });
  }
  // Waffe gezogen: Ziehen-Clip, danach der Grundzustand
  ausziehen() { this.einmalSpielen(this.akt.Equip ? 'Equip' : null); }
  // Einmal-Clip (Ziehen, Schuss, Durchladen): volles Gewicht, die Grundhaltung tritt dafür zurück (three.js mittelt gleich gewichtete Clips)
  einmalSpielen(n) {
    const a = n && this.akt[n]; if (!a) return;
    if (this.einmal && this.einmal !== a) this.einmal.stop();
    a.reset().setEffectiveWeight(1).play(); this.einmal = a;
  }
  feuer() { this.ruheT = 0; this.einmalSpielen(this.akt.Aim_Fire ? 'Aim_Fire' : 'Fire'); }   // aus der schussbereiten Haltung
  // Nahkampf: Schlag/Stich, abwechselnd rechts/links, so schnell wie der Schlag im Spiel (dauer s) – der Clip darf etwas nachschwingen
  schlag(dauer = 0.4) {
    this.seite = !this.seite; const n = !this.seite && this.akt.Fire2 ? 'Fire2' : 'Fire', a = this.akt[n]; if (!a) return;
    a.timeScale = Math.max(1, a.getClip().duration / (dauer * 1.6)); this.einmalSpielen(n);
  }
  // Bewegung des Mixers, danach unsere Nachbesserungen. Vorher die reinen Mixer-Werte zurücklegen: three.js schreibt unveränderte Werte nicht neu, sonst liefe die Zusatzdrehung auf
  bewegen(dt) {
    for (const [k, q] of this.vorher) k.quaternion.copy(q);
    this.mixer.update(dt);
    for (const [k] of [...this.fest, ...this.zusatz]) { let q = this.vorher.get(k); if (!q) this.vorher.set(k, q = new THREE.Quaternion()); q.copy(k.quaternion); }
    for (const [k, q] of this.fest) k.quaternion.copy(q);
    for (const [k, q] of this.zusatz) k.quaternion.multiply(q);
  }
  // Waffe (Messer) in die rechte Faust legen: in der Grundhaltung den Unterarm so drehen, dass der Daumen nach oben zeigt, dann die Klinge entlang der Griffachse
  // der Faust (kleiner Finger → Zeigefinger), leicht nach vorn geneigt
  inHand(obj) {
    if (this.inhand) { this.inhand.removeFromParent(); this.inhand = null; }
    const hand = knoten(this.szene, 'DEF-handR'), arm = knoten(this.szene, 'DEF-forearmR'), arm2 = knoten(this.szene, 'DEF-forearmR001'), zeige = knoten(this.szene, 'DEF-f_index01R'), klein = knoten(this.szene, 'DEF-f_pinky01R');
    if (!obj || !hand || !arm || !arm2 || !zeige || !klein) return false;
    const ruhe = this.akt.Idle; ruhe?.reset().setEffectiveWeight(1).play(); this.zusatz = []; this.bewegen(0.001); this.kopfRaus();
    const basis = this.halter.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
    const oben = new THREE.Vector3(0, 1, 0).applyQuaternion(basis), vorn = new THREE.Vector3(0, 0, -1).applyQuaternion(basis);
    const ort = k => k.getWorldPosition(new THREE.Vector3()), neuLesen = () => (this.halter.parent ?? this.halter).updateMatrixWorld(true);
    neuLesen();
    const f = ort(hand).sub(ort(arm)).normalize(), quer = v => v.clone().addScaledVector(f, -v.dot(f)).normalize();
    const a0 = quer(ort(zeige).sub(ort(klein))), a1 = quer(oben), winkel = Math.atan2(f.dot(a0.clone().cross(a1)), a0.dot(a1)) * 0.85;
    // auf beide Unterarmstücke verteilt (weniger verdrehte Haut)
    this.zusatz = [[arm, arm2], [arm2, hand]].map(([k, kind]) => [k, new THREE.Quaternion().setFromAxisAngle(kind.position.clone().normalize(), winkel / 2)]);
    this.bewegen(0); neuLesen();
    // Mitte der Fingerbeuge je Finger (Mittel der drei Glieder): dazwischen liegt der Griff
    const beuge = n => { const c = new THREE.Vector3(); for (const i of ['01', '02', '03']) c.add(ort(knoten(this.szene, 'DEF-f_' + n + i + 'R') ?? zeige)); return c.divideScalar(3); };
    const ci = beuge('index'), cp = beuge('pinky'), achse0 = ci.clone().sub(cp).normalize(), achse = ci.clone().sub(cp).normalize().addScaledVector(vorn, 1.3).normalize(), mitte = ci.clone().add(cp).multiplyScalar(0.5).lerp(ort(hand), 0.15).addScaledVector(achse0, -0.025);
    // Messer in eigenen Koordinaten: längste Ausdehnung = Klingenrichtung, Spitze = das vom Griffpunkt weiter entfernte Ende
    obj.position.set(0, 0, 0); obj.quaternion.identity(); obj.scale.multiplyScalar(0.85); obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj), g = box.getSize(new THREE.Vector3()), a = g.x >= g.y && g.x >= g.z ? 'x' : g.y >= g.z ? 'y' : 'z';
    const griff = obj.userData.griffP?.clone().multiply(obj.scale) ?? new THREE.Vector3(), dir = new THREE.Vector3(); dir[a] = box.max[a] - griff[a] >= griff[a] - box.min[a] ? 1 : -1;
    obj.quaternion.setFromUnitVectors(dir, achse); obj.position.copy(mitte).sub(griff.applyQuaternion(obj.quaternion));
    obj.updateMatrix(); const welt = obj.matrix.clone(); hand.add(obj);
    welt.premultiply(new THREE.Matrix4().copy(hand.matrixWorld).invert()).decompose(obj.position, obj.quaternion, obj.scale);
    obj.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
    this.inhand = obj; ruhe?.stop(); return true;
  }
  // Kopf herausrechnen: halter = Versatz · Drehung · Kopf⁻¹ – nur Ort und Drehung des Kopfes (seine Skalierung bliebe sonst am ganzen Modell hängen)
  kopfRaus() {
    this.szene.updateMatrixWorld(true);
    _k.copy(this.szene.matrixWorld).invert().multiply(this.kopf.matrixWorld); _k.decompose(_p, _q, _s); _m.compose(_p, _q, _eins).invert();
    _r.makeTranslation(this.versatz.x + this.huefte.x * this.hw, this.versatz.y + this.huefte.y * this.hw, this.versatz.z + this.huefte.z * this.hw).multiply(this.dreh).multiply(_m);
    // nur Lage und Drehung übernehmen, keine Skalierung des Kopfknochens
    _r.decompose(this.halter.position, this.halter.quaternion, this.halter.scale); this.halter.scale.setScalar(1);
  }
  // z: { zielF, anim ('stehen' | 'gehen' | 'rennen'), laden (0..1 | null) }
  aktualisieren(dt, z) {
    { const f = Math.min(1, Math.max(0, (z.zielF ?? 0) / 0.7)); this.hw = 1 - f * f * (3 - 2 * f); }   // Hüftversatz weich weg beim Zielen
    const zielt = (z.zielF ?? 0) > 0.5, geht = z.anim === 'gehen' || z.anim === 'rennen', renn = z.anim === 'rennen' && !zielt;
    // Grundhaltung: schussbereit (Ziel-Clips); erst nach 5 s ohne Schuss, Zielen und Nachladen gesenkt (Idle/Walk der Pakete: Waffe unten)
    this.ruheT = zielt || z.laden != null ? 0 : (this.ruheT ?? 0) + dt; const entspannt = this.ruheT > 5;
    let wunsch = renn ? 'Run' : entspannt ? (geht ? 'Walk' : 'Idle') : geht ? 'Aim_Walk' : 'Aim_Idle';
    if (!this.akt[wunsch]) wunsch = wunsch === 'Aim_Walk' ? 'Walk' : 'Idle';   // Pakete ohne Ziel-Clips (Fäuste)
    // Grundhaltungen: Gewichte selbst führen (weich überblenden); während Schuss/Durchladen/Nachladen auf null
    const b = this.akt[wunsch] ?? this.akt.Idle, k = Math.min(1, dt * 8), still = this.einmal || this.ladenAn || z.laden != null ? 0 : 1;
    this.gw ??= new Map();
    for (const r of ['Idle', 'Aim_Idle', 'Walk', 'Aim_Walk', 'Run']) {
      const a = this.akt[r]; if (!a) continue;
      const w = (this.gw.get(a) ?? 0) + ((a === b ? 1 : 0) - (this.gw.get(a) ?? 0)) * k; this.gw.set(a, w);
      if (w > 0.002) { if (!a.isRunning()) a.play(); a.setEffectiveWeight(Math.max(0.0001, w * still)); } else if (a.isRunning()) a.stop();
    }
    this.basis = b;
    // Nachladen: die Clips folgen dem Fortschritt der Spiel-Uhr (Dauer kommt vom Server); mehrere Teile anteilig nach ihrer Länge
    if (this.laden.length) {
      if (z.laden != null) {
        const ges = this.laden.reduce((s, a) => s + a.getClip().duration, 0); let t = Math.min(0.999, z.laden) * ges;
        for (const a of this.laden) {
          const d = a.getClip().duration, hier = t >= 0 && t < d; t -= d;
          if (hier) { if (!a.isRunning() || a.getEffectiveWeight() < 0.5) a.reset().setEffectiveWeight(1).play(); a.paused = true; a.time = t + d; }
          else if (a.isRunning()) { a.stop(); }
        }
        if (!this.ladenAn) { this.einmal?.fadeOut(0.06); this.einmal = null; this.ladenAn = true; }
      } else if (this.ladenAn) { for (const a of this.laden) { a.paused = false; a.stop(); } this.ladenAn = false; }
    }
    if (this.einmal && this.einmal.time >= this.einmal.getClip().duration - 1e-3) {
      const war = this.einmal; this.einmal.stop(); this.einmal = null;
      if ((war === this.akt.Fire || war === this.akt.Aim_Fire) && this.akt.Pump) this.einmalSpielen('Pump');   // Schrotflinte: durchladen
    }
    const t = globalThis.__paketTest; if (t) { if (t.dreh) this.dreh.makeRotationFromEuler(_e.set(...t.dreh)); if (t.versatz) this.versatz.fromArray(t.versatz); if (t.huefte) this.huefte.fromArray(t.huefte); }   // Prüfwerkzeug (tools/pruefen_egohand.mjs, EGO_BILDER … paket)
    this.bewegen(dt); this.kopfRaus();
  }
  frei() { this.mixer.stopAllAction(); this.szene.traverse(o => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material)) { for (const t of Object.values(m)) if (t?.isTexture) t.dispose(); m.dispose(); } } }); }
}

// Paket laden (oder null, wenn es für diese Waffe keins gibt bzw. die Datei fehlt). Zwischengespeichert je Waffe.
const geladen = new Map();
export function egoPaketLaden(art) {
  const def = EGO_PAKETE[art]; if (!def) return Promise.resolve(null);
  if (!geladen.has(art)) {
    const lader = new GLTFLoader(); lader.setMeshoptDecoder(MeshoptDecoder);
    // nur laden, was der Server hat (/info → egowaffen im Asset-Ordner, ego = client/modelle/ego): sonst stünde ein 404 in der Konsole; def.pfad liegt nicht im öffentlichen Repo
    const holen = def.pfad ? infoLaden().then(i => (i.ego ?? []).includes(def.pfad.replace(/^.*\/|\.glb$/g, '')) ? lader.loadAsync(def.pfad) : Promise.reject(new Error('nicht im Repo'))) : infoLaden().then(i => (i.egowaffen ?? []).includes(def.datei.replace(/\.glb$/, '')) ? lader.loadAsync('assets/egowaffen/' + def.datei) : Promise.reject(new Error('nicht im Asset-Ordner')));
    geladen.set(art, holen.then(g => new EgoPaket(art, def, g), e => { console.info('Ego-Paket ' + art + ' nicht da:', e.message); return null; }));
  }
  return geladen.get(art);
}
