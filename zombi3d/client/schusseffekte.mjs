// Schuss-Darstellung: Mündungsfeuer (Sprite) + kurzer Lichtblitz (feste Punktlichtquellen, kein Shader-Neubau; 0.84.1 nachts heller, weiter, mehrere), Leuchtspur, Einschlagslöcher (Decals).
import * as THREE from 'three';
import { blitzWahl, blitzSterne, zungenTextur, gewehrFlammen, blattTextur, blueteGeos, feuerbaelle, glimmTextur, BLUETE } from './blitztextur.mjs';
import { SPAREN } from './sparen.mjs';
import { Einschuesse } from './einschuesse.mjs';

const SPUREN = 40, BLITZE = 6, ZUNGEN = 12, BLUETEN = 8;   // 0.99.264 Blüten: Flammenblätter der MG/Gewehre   // Zungen: auch die Flammen der Handwaffen (Gregor 8.12.)
const X = new THREE.Vector3(1, 0, 0), _q = new THREE.Quaternion();
// 0.84.1 Mündungslicht: mehrere feste Punktlichter (von Anfang an in der Szene, Intensität 0 → kein Shader-Neubau). Nachts heller und weiter,
// damit Wände, Autos und Bäume im Feuerschein aufblitzen. Tablet: nur eines (jedes Punktlicht kostet in jedem Bildpunkt)
export const LICHTER = SPAREN ? 1 : 3, LICHT_WEITE = [16, 34], LICHT_NACHT = 2.6, BLITZ_NACHT = 0.6, BLITZ_DAUER = [0.07, 0.11];
export const NV_FEIND = { groesse: 2.5, dauer: [0.12, 0.18], spur: { v: 800, dauer: 0.3, teil: 4.5, dicke: 0.025, px: 3.5, daneben: [0.5, 1] } };   // 0.95.1 dünner Strich: 2,5 cm, 4,5 m lang, auf dem Schirm höchstens 3,5 px; läuft 0,5–1 m am Spieler vorbei   // 0.95.0 Feindfeuer unter Nachtsicht; Leuchtspur jeder 4. Kugel: 800 m/s, 0,3 s
export const nachtAnteil = d => Math.max(0, Math.min(1, ((d ?? 0) - 0.25) / 0.6));   // szene.dunkel → 0 (Tag) … 1 (tiefe Nacht)

export class Schusseffekte {
  constructor(scene, szene = null) {
    this.scene = scene; this.szene = szene;
    // 0.58.0 mehrere Mündungsblitze gleichzeitig (Spieler, Wachen, Panzer), jedes Mal eine andere Sternform
    this.blitze = Array.from({ length: BLITZE }, () => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: blitzSterne()[0], blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); m.visible = false; m.renderOrder = 12; scene.add(m); return { m, t: 0 }; });
    this.blitzNr = 0; this.blitzT = 0;
    // Feuerzungen der Turmwaffen: zwei gekreuzte Flächen längs des Rohrs
    const zunge = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0), kreuz = zunge.clone().rotateX(Math.PI / 2), zm = new THREE.MeshBasicMaterial({ map: zungenTextur(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide });
    this.zungen = Array.from({ length: ZUNGEN }, () => { const g = new THREE.Group(), mat = zm.clone(); g.add(new THREE.Mesh(zunge, mat), new THREE.Mesh(kreuz, mat)); g.visible = false; g.traverse(o => { o.renderOrder = 12; }); scene.add(g); return { g, mat, t: 0, hell: 1 }; });
    this.zungeBild = zm.map;
    this.zungeNr = 0;
    // 0.99.264 Gregor (Vorbild MG3): Flammenblüte quer um den Lauf – eine Geometrie je Blüte (ein Zeichenaufruf), Varianten je Schuss
    const bm = new THREE.MeshBasicMaterial({ map: blattTextur(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, side: THREE.DoubleSide });
    this.blueten = Array.from({ length: BLUETEN }, () => { const mat = bm.clone(), m = new THREE.Mesh(blueteGeos('mg')[0], mat); m.visible = false; m.renderOrder = 12; m.frustumCulled = false; scene.add(m); return { m, mat, t: 0, hell: 1 }; });
    this.blueteNr = 0;
    this.lichter = Array.from({ length: LICHTER }, () => { const l = new THREE.PointLight(0xffc57a, 0, LICHT_WEITE[0], 1.6); scene.add(l); return { l, t: 0, dauer: 1, staerke: 0 }; });   // von Anfang an in der Szene: ändert die Lichtzahl später nicht
    this.licht = this.lichter[0].l;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.spuren = Array.from({ length: SPUREN }, () => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.visible = false; m.frustumCulled = false; m.renderOrder = 3; scene.add(m); return { m, t: 0, von: new THREE.Vector3(), d: new THREE.Vector3(), l: 0, teil: 0, dauer: 0.1, dicke: 0.03 }; });
    this.spurNr = 0;
    this.einschuesse = new Einschuesse(scene);   // 0.99.11 bleibende Einschusslöcher (vorher 48 dunkle Flecken, nach 12 s weg)
  }
  // Mündungsfeuer bei Weltposition p; groesse in m; staerke = Lichtstärke
  // 0.95.0 Gregor: feind = Mündungsfeuer eines Gegners; unter Nachtsicht ×2,5 größer, 0,12–0,18 s lang und mit mehr Licht (man soll Schützen im Dunkeln ausmachen)
  // d (Vector3, Schussrichtung): Handwaffe – statt des runden Sterns eine Flamme längs des Laufs mit Zacken quer (am Tag kleiner und blasser), dazu nur ein kleiner Kern
  // 0.99.264 form (client/blitztextur.mjs flammenForm): mg = Blüte aus 6 Blättern + kurze Flamme, gewehr = bisherige Flamme + 4 kleine Blätter,
  // pistole = wolkiger Feuerball mit Ring, glimmen = mit Schalldämpfer nur ein schwacher Schein, alt = bisherige Flamme (Raketenwerfer); ohne form: gewehr bei d, sonst Stern
  muendungsblitz(p, groesse = 0.45, staerke = 7, feind = false, d = null, form = null) {
    const n0 = this.nacht(), welt = groesse > 0.01, f = form ?? (d ? 'gewehr' : null);
    if (f === 'glimmen') { groesse *= 0.3; staerke *= 0.25; }
    else if (d && welt) {
      if (f === 'mg' || f === 'gewehr') this.bluete(p, d, groesse * (BLUETE[f].laenge[0] + (BLUETE[f].laenge[1] - BLUETE[f].laenge[0]) * n0), f, 0.65 + 0.35 * n0, 0.05 + 0.03 * n0);
      if (f === 'gewehr' || f === 'mg' || f === 'alt') this.feuerzunge(p, d, groesse * (0.75 + 0.5 * n0) * (f === 'mg' ? 0.95 : 1), groesse * (0.42 + 0.2 * n0), { bild: gewehrFlammen()[Math.floor(Math.random() * 3)], hell: 0.6 + 0.4 * n0, dauer: 0.06 + 0.03 * n0 });
      if (f !== 'pistole') groesse *= 0.45;   // Kern: bei der Blüte nur ein kleiner Schein
    }
    if (d) this.beiSchuss?.(p, d, f);   // 22.12. Mündungsdruck wirbelt im Liegen Gras/Matsch/Staub auf (client/effekte.mjs muendungsdruck, gesetzt in client/spiel.mjs)
    if (d && this.rauchPool && f !== 'glimmen') this.schussrauch(p, d, groesse < 0.01 ? 0.6 : 0);   // Ego (Mündungsfeuer am Viewmodel, groesse ~0): p liegt auf dem Sehstrahl durch die Viewmodel-Mündung (egosicht.muendungWelt), Rauch 0,35 m davor   // 0.99.150 Mündungsrauch
    const e = this.blitze[this.blitzNr++ % BLITZE], m = e.m;
    const n = n0, nv = feind && !!this.nachtsichtAn?.();
    const ball = f === 'pistole' && welt && !nv;   // Feuerball etwas vor der Mündung, größer
    m.position.copy(p); if (ball && d) m.position.addScaledVector(d, groesse * 0.45);
    m.scale.setScalar(groesse * (ball ? 1.2 + 0.25 * n : 1.1 + Math.random() * 0.7) * (1 + BLITZ_NACHT * n) * (nv ? NV_FEIND.groesse : 1));
    m.material.map = ball ? feuerbaelle()[Math.floor(Math.random() * 3)] : f === 'glimmen' && !nv ? glimmTextur() : blitzWahl(); m.material.rotation = Math.random() * 6.28; m.material.opacity = ball ? 0.7 + 0.3 * n : 1; m.visible = true; this.anheften(e, m);
    e.t = nv ? NV_FEIND.dauer[0] + Math.random() * (NV_FEIND.dauer[1] - NV_FEIND.dauer[0]) : (ball ? 0.06 : 0.07) + 0.03 * n;
    this.lichtBlitz(p, staerke * (1 + LICHT_NACHT * n) * (nv ? 1.6 : 1), n);
  }
  // 22.12. Gregor („Mündungsfeuer beim Doorgunner an der falschen Stelle“): am fliegenden Hubschrauber und fahrenden Panzer blieb das Feuer in der Luft stehen, während die
  // Mündung weiterzog. halter (Object3D, z. B. Rohr oder Waffe) setzen, Feuer zeigen, halter wieder leeren: das Feuer geht bis zum Erlöschen mit.
  anheften(e, o) {
    const h = this.halter; e.halter = h ?? null; if (!h) return;
    h.updateWorldMatrix(true, false); (e.hp ??= new THREE.Vector3()).copy(o.position); h.worldToLocal(e.hp); (e.hq ??= new THREE.Quaternion()).copy(h.getWorldQuaternion(_q)).invert().multiply(o.quaternion);
  }
  nachziehen(e, o) { const h = e.halter; if (!h) return; h.updateWorldMatrix(true, false); h.localToWorld(o.position.copy(e.hp)); if (!o.isSprite) o.quaternion.copy(h.getWorldQuaternion(_q)).multiply(e.hq); }
  // 0.99.264 Flammenblüte ab Mündung p, Laufrichtung d; laenge = längstes Blatt (m)
  bluete(p, d, laenge, form, hell, dauer) {
    const b = this.blueten[this.blueteNr++ % BLUETEN], v = blueteGeos(form);
    b.m.geometry = v[Math.floor(Math.random() * v.length)]; b.m.position.copy(p); b.m.quaternion.setFromUnitVectors(X, d); b.m.rotateX(Math.random() * 6.28);
    b.m.scale.setScalar(laenge * (0.85 + Math.random() * 0.3)); b.hell = hell; b.mat.opacity = hell; b.t = dauer; b.m.visible = true; this.anheften(b, b.m);
  }
  // 0.99.150 Gregor 11.12.: Mündungsrauch der Handwaffen – höchstens alle 40 ms (Dauerfeuer) und nur bis 80 m Entfernung zur Kamera (Dauerfeuer, viele Schützen)
  schussrauch(p, d, vor = 0) {
    const jetzt = performance.now(), kam = this.szene?.kamera?.position;
    const schl = vor > 0 ? 'ego' : Math.round(p.x / 3) + ',' + Math.round(p.z / 3), T = (this.rauchTs ??= new Map());   // eigene Schüsse (Ego) nie gesperrt, Fremde je Schütze/Zelle 40 ms
    if ((vor <= 0 && jetzt - (T.get(schl) ?? 0) < 40) || (kam && p.distanceToSquared(kam) > 6400)) return;
    if (T.size > 64) T.clear();
    T.set(schl, jetzt); this.rauchPool.schussrauch([p.x + d.x * vor, p.y + d.y * vor, p.z + d.z * vor], [d.x, d.y, d.z], (this.rauchK ?? 1) * (vor > 0 ? 0.65 : 1)); this.rauchK = 1;   // Ego: kleiner, sonst füllt der Rauch dicht vor der Linse das Bild
  }
  nacht() { return nachtAnteil(this.szene?.dunkel); }
  // Lichtschein an der Mündung: ein freies Licht, sonst das schwächste bzw. das am weitesten von der Kamera (Nahes geht vor)
  lichtBlitz(p, staerke, n = this.nacht()) {
    if (!(staerke > 0)) return;
    const kam = this.szene?.kamera?.position, ab = q => kam ? q.distanceToSquared(kam) : 0, rest = e => e.t > 0 ? e.staerke * e.t / e.dauer : 0;
    let w = null;
    for (const e of this.lichter) { if (e.t <= 0) { w = e; break; } if (!w || rest(e) * 1e4 / (1 + ab(e.l.position)) < rest(w) * 1e4 / (1 + ab(w.l.position))) w = e; }
    if (w.t > 0 && kam && ab(p) > ab(w.l.position) && rest(w) > staerke * 0.5) return;   // alle belegt und dieses weiter weg: lassen
    w.l.position.copy(p); w.l.distance = LICHT_WEITE[0] + (LICHT_WEITE[1] - LICHT_WEITE[0]) * n; w.staerke = staerke; w.dauer = w.t = BLITZ_DAUER[0] + (BLITZ_DAUER[1] - BLITZ_DAUER[0]) * n * Math.random(); w.l.intensity = staerke;
  }
  // Feuerzunge ab Mündung p in Richtung d (Vector3), laenge/breite in m
  feuerzunge(p, d, laenge, breite, o = null) {
    const z = this.zungen[this.zungeNr++ % ZUNGEN];
    z.g.position.copy(p); z.g.quaternion.setFromUnitVectors(X, d); z.g.rotateX(Math.random() * 3.14);
    z.g.scale.set(laenge * (0.8 + Math.random() * 0.45), breite * (0.8 + Math.random() * 0.4), breite * (0.8 + Math.random() * 0.4)); z.mat.map = o?.bild ?? this.zungeBild; z.hell = o?.hell ?? 1; z.mat.opacity = z.hell; z.g.visible = true; z.t = o?.dauer ?? 0.09; this.anheften(z, z.g);
  }
  // Leuchtspur von a nach b (Arrays/Vector3): ein kurzer Streifen, der die Strecke entlangfliegt; dicke in m
  // 20.12. Gregor „Die Schüsse sollen nur noch 1× alle 3–4 Patronen eine Leuchtspur ziehen“ (wie gegurtete Leuchtspurmunition): Zähler je Schütze
  // (schuetze: Kennung oder Objekt); die erste Spur nach 1–4 Schuss, danach jede 3. oder 4.
  kugelSpur(schuetze, a, b, dicke, o) {
    const M = typeof schuetze === 'object' && schuetze ? (this.spurZw ??= new WeakMap()) : (this.spurZs ??= new Map()); if (M.size > 2000) M.clear();
    const z = M.get(schuetze) ?? { n: 0, bis: 1 + Math.floor(Math.random() * 4) }; M.set(schuetze, z);
    if (++z.n < z.bis) return; z.n = 0; z.bis = Math.random() < 0.5 ? 3 : 4; this.leuchtspur(a, b, dicke, o);
  }
  leuchtspur(a, b, dicke = 0.03, o = null) {
    const s = this.spuren[this.spurNr++ % SPUREN];
    s.von.set(a.x ?? a[0], a.y ?? a[1], a.z ?? a[2]); s.d.set(b.x ?? b[0], b.y ?? b[1], b.z ?? b[2]).sub(s.von);
    const l = s.d.length(); if (l < 0.3) return;
    s.d.divideScalar(l); s.l = l; s.teil = o?.teil ?? Math.min(l, 2.5 + dicke * 50); s.px = o?.px ?? 0; s.dauer = o?.dauer ?? Math.min(0.22, Math.max(0.07, l / 380)); s.t = 0; s.dicke = dicke; s.m.material.color.setHex(o?.farbe ?? 0xffe9a8); s.m.material.blending = o?.dunkel ? THREE.NormalBlending : THREE.AdditiveBlending;   // dunkel: sichtbares Geschoss (PzH)
    s.m.visible = true; this.spurSetzen(s);
  }
  // 0.95.0 Gregor: helle Leuchtspur einer Feindwaffe (jede 4. Kugel von MG und Bordwaffen): ein Strich vom Schützen in Schussrichtung, 800 m/s, 0,3 s, auch ohne Nachtsicht
  // zu sehen (heller und dicker als die gewöhnliche Spur), unter Nachtsicht noch dicker. Fliegt über das Ziel hinaus, höchstens v × dauer.
  feindSpur(von, punkt, trifft = true) {
    const a = new THREE.Vector3(von.x ?? von[0], von.y ?? von[1], von.z ?? von[2]), d = new THREE.Vector3(punkt.x ?? punkt[0], punkt.y ?? punkt[1], punkt.z ?? punkt[2]).sub(a), l = d.length(); if (l < 1) return;
    const S = NV_FEIND.spur, kam = this.szene?.kamera?.position;
    // 0.95.1 geht die Bahn durch die Kamera (den Spieler): 0,5–1 m seitlich daneben vorbei, die Spur endet auf Höhe des Spielers
    if (kam) { const t = kam.clone().sub(a).dot(d) / l; if (t > 0 && t < l + 2 && a.clone().addScaledVector(d, t / l).distanceTo(kam) < S.daneben[0]) {
      const seite = new THREE.Vector3(-d.z, 0, d.x).normalize().multiplyScalar((Math.random() < 0.5 ? -1 : 1) * (S.daneben[0] + Math.random() * (S.daneben[1] - S.daneben[0])));
      d.copy(kam).add(seite).sub(a); }
    }
    const l2 = d.length(), reich = S.v * S.dauer, laenge = Math.min(reich, trifft || kam && l2 < l + 3 ? l2 : Math.max(l2, 60) * 1.4);
    this.leuchtspur(a, a.clone().addScaledVector(d.divideScalar(l2), laenge), S.dicke, { teil: Math.min(S.teil, laenge), dauer: laenge / S.v, farbe: 0xfff4c0, px: S.px });
  }
  spurSetzen(s) {
    const kopf = Math.min(s.l, s.teil + (s.l - s.teil) * Math.min(1, s.t / s.dauer)), ende = Math.max(0, kopf - s.teil);
    s.m.position.copy(s.von).addScaledVector(s.d, (kopf + ende) / 2);
    let dick = s.dicke;
    if (s.px) { const k = this.szene?.kamera, h = innerHeight || 720; if (k) { const ab = Math.max(0.5, s.m.position.distanceTo(k.position)); dick = Math.min(dick, s.px * ab * 2 * Math.tan((k.fov ?? 60) * Math.PI / 360) / h); } }   // 0.95.1 nahe an der Kamera nie dicker als px Bildpunkte
    s.m.scale.set(dick, dick, kopf - ende);
    s.m.lookAt(s.von.x + s.d.x * s.l, s.von.y + s.d.y * s.l, s.von.z + s.d.z * s.l);
  }
  // Einschlagsloch an Punkt p (Wand/Baum: zeigt gegen die Schussrichtung d, Boden: nach oben)
  loch(p, d, boden = false, art = null, stoff = null, wand = undefined) { this.einschuesse.setzen(p, d, boden ? 'boden' : art ?? 'wand', stoff, wand); }
  aktualisieren(dt) {
    for (const [l, k] of [[this.blitze, 'm'], [this.blueten, 'm'], [this.zungen, 'g']]) for (const e of l) if (e.halter && e[k].visible) this.nachziehen(e, e[k]);
    for (const e of this.lichter) if (e.t > 0) { e.t -= dt; const f = Math.max(0, e.t / e.dauer); e.l.intensity = e.staerke * f * (0.75 + 0.25 * Math.random()); }   // leichtes Flackern
    for (const e of this.blitze) if (e.m.visible && (e.t -= dt) <= 0) e.m.visible = false;
    for (const b of this.blueten) if (b.m.visible) { b.t -= dt; b.mat.opacity = b.hell * Math.max(0, Math.min(1, b.t / 0.04)); if (b.t <= 0) b.m.visible = false; }
    for (const z of this.zungen) if (z.g.visible) { z.t -= dt; z.mat.opacity = z.hell * Math.max(0, Math.min(1, z.t / 0.06)); if (z.t <= 0) z.g.visible = false; }
    for (const s of this.spuren) if (s.m.visible) { s.t += dt; if (s.t >= s.dauer + 0.02) s.m.visible = false; else this.spurSetzen(s); }
  }
}
