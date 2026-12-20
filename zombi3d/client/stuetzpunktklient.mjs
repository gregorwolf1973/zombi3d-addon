// 0.96.0 Bundeswehr-Stützpunkt im Bild (Server: server/stuetzpunkt.mjs, Nachrichten 'stz' und 'stzs'): Zelte, Feldküche, Tische, Munitionskisten und Paletten als EIN Netz
// (eine einzige Zeichnung, aus Quadern gebaut, Eckfarben statt Texturen), dazu Wachen als Figuren (erst in Kamera-Nähe, Tablet: nur ein Modell). Die Fahrzeuge
// (Haubitzen, Skyranger, Lkw) zeichnet die gewöhnliche Fahrzeugdarstellung. 'stzs' = Kulissenschuss einer Haubitze: großer Mündungsblitz, Feuerzunge, Rauch, Staubring und
// Druckwelle am Boden, lauter Knall mit Nachhall (Ton-Master dämpft nach Entfernung). Keine Einschläge, kein Schaden.
import * as THREE from 'three';
import { Figur } from './figur.mjs';
import { gesichtAnlegen } from './bwgesichter.mjs';
import { ART } from './rauchpool.mjs';
import { Feldlager } from './feldlager.mjs';
import { TRAUMA } from './knalltrauma.mjs';

const BAUEN = 170, SICHT = 150, FIGUREN = ['bw_m5', 'bw_f1', 'bw_m6'];
const ROHR_LAENGE = 5.4;   // m vom Drehpunkt des Rohrs bis zur Mündung der Panzerhaubitze 2000 (nur, solange das Modell fehlt)
// 12.12. Mündung aus dem Modell: Mitte der Mündungsbremse = 25 cm hinter dem vordersten Punkt des Rohrs (Achse +z im Rohrknoten), gemerkt je Knoten
function rohrSpitze(rohr) {
  if (rohr.userData.spitze !== undefined) return rohr.userData.spitze;
  rohr.updateMatrixWorld(true); const inv = rohr.matrixWorld.clone().invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), pkte = [];
  rohr.traverse(m => { if (!m.isMesh || !m.geometry?.attributes.position) return; M.multiplyMatrices(inv, m.matrixWorld); const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) pkte.push(v.fromBufferAttribute(P, i).applyMatrix4(M).clone()); });
  if (!pkte.length) return (rohr.userData.spitze = null);
  const zmax = Math.max(...pkte.map(q => q.z)), vorn = pkte.filter(q => q.z > zmax - 0.5), mx = vorn.reduce((a, q) => a + q.x, 0) / vorn.length, my = vorn.reduce((a, q) => a + q.y, 0) / vorn.length;
  return (rohr.userData.spitze = new THREE.Vector3(mx, my, zmax - 0.25));
}
const KNALL_WEITE = 2400, NACHHALL_WEITE = 1800;

export class StuetzpunktKlient {
  // k: { netz, szene, gelaende, effekte, fahrK, heldDaten(name), heldHolen(name), waffenModelle }
  constructor(k) {
    Object.assign(this, k);
    this.sparsam = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.stand = -1; this.mitK = -1; this.glut = []; this.mesh = null; this.wachen = []; this.mitte = null; this.schuesse = 0; this.ring = 0;
    this.netz.ereignis.stz = m => this.setzen(m); this.netz.ereignis.stzs = m => this.schuss(m);
  }
  y(x, z) { return this.gelaende.hoeheAn(x, z, 0); }
  setzen(m) {
    const mit = m.an ? m.mit ?? -1 : -1; if (mit !== this.mitK) { const d = this.fahrK?.dar; if (this.mitK >= 0) d?.tarnen(this.mitK, false); if (mit >= 0) d?.tarnen(mit, true); this.mitK = mit; }   // Paket 4: Unimog der Sicherung im Flecktarn
    if (m.n === this.stand && this.mesh) return;
    this.abbauen(); this.stand = m.n;
    if (!m.an) { this.mitte = null; return; }
    this.mitte = { x: m.c[0] / 100, z: m.c[1] / 100 }; this.phase = m.ph;
    this.lager = new Feldlager(m, (x, z) => this.y(x, z), this.szene.scene); this.mesh = this.lager.meshes[0];   // 0.99.0 Zelte, Feldküche, Tische, Kisten: client/feldlager.mjs
    const eine = this.sparsam ? FIGUREN[0] : null;
    this.wachen = (m.wachen ?? []).map(([x, z, blick, i]) => ({ x: x / 100, z: z / 100, blick: blick / 1000, figur: eine ?? FIGUREN[i] ?? FIGUREN[0], fig: null, laedt: false }));
    if (eine && this.heldDaten(eine) === undefined) { for (const w of this.wachen) w.laedt = true; this.heldHolen(eine); }
  }
  abbauen() {
    if (this.lager) { this.lager.abbauen(); this.lager = null; this.mesh = null; }
    for (const w of this.wachen) if (w.fig) w.fig.entsorgen();
    this.wachen = [];
  }
  aktualisieren(dt) {
    const kam = this.szene.kamera; this.ziel ??= new THREE.Vector3();
    for (const e of this.glut) if ((e.t -= dt) <= 0 && !e.fertig) { e.fertig = true; this.fahrK.sfx.muendungsblitz(e.m, e.g, e.st); this.fahrK.sfx.feuerzunge(e.m, e.d, e.g * 0.8, e.g * 0.3); }
    if (this.glut.length && this.glut.every(e => e.fertig)) this.glut.length = 0;
    this.lager?.aktualisieren(dt, kam, this.fahrK?.rauch?.pool);
    for (const w of this.wachen) {
      const d = Math.hypot(kam.position.x - w.x, kam.position.z - w.z);
      if (!w.fig) {
        if (d > BAUEN) continue;
        const daten = this.heldDaten(w.figur);
        if (!daten) { if (daten === undefined && !w.laedt) { w.laedt = true; this.heldHolen(w.figur); } continue; }
        w.fig = new Figur(daten, 'Bundeswehr', this.waffenModelle); w.fig.waffeSetzen('gewehr'); this.szene.scene.add(w.fig.gruppe);
        if (!this.sparsam) gesichtAnlegen(w.fig, w.figur, `wache:${Math.round(w.x)},${Math.round(w.z)}`);   // 1.0 Gesichter von Zivilisten (am Tablet nicht: dort nur ein Modell)
      }
      w.fig.sichtbar(d < SICHT); if (d >= SICHT) continue;
      const y = this.y(w.x, w.z);
      w.fig.setzeAnim('stehen', { waffe: 'gewehr', zielt: false, richtung: 'vor' });
      w.fig.setzePose(w.x, y, w.z, w.blick); w.fig.aktualisieren(dt); w.fig.schildAnpassen(kam);
      w.fig.haltungAnwenden(dt, this.ziel.set(w.x + Math.sin(w.blick) * 30, y + 1.4, w.z + Math.cos(w.blick) * 30), false);   // legt das Gewehr in die Hände
    }
  }

  // ---------- Kulissenschuss ----------
  // [k, n]: Fahrzeug k feuert den n-ten Schuss der Salve. Mündung aus dem Rohrknoten des Modells (sonst aus der Lage des Fahrzeugs)
  schuss([k, n]) {
    const F = this.fahrK, V = THREE.Vector3, o = F.dar.objekte.get(k), l = F.fahr.lage(k); if (!l) return;
    let p, d;
    let spitze = null;
    if (o?.rohr && o.g.visible) { o.g.updateMatrixWorld(true); p = o.rohr.getWorldPosition(new V()); d = o.rohr.getWorldDirection(new V()); const sp = rohrSpitze(o.rohr); if (sp) spitze = o.rohr.localToWorld(sp.clone()); }
    else {   // Modell (noch) nicht gebaut: Rohr aus Turm- und Rohrwinkel des Zustands
      const t = l.turm ?? l.w ?? 0, r = l.rohr ?? 0.8; p = new V(l.x, this.gelaende.terrainAn(l.x, l.z) + 2.7, l.z); d = new V(Math.sin(t) * Math.cos(r), Math.sin(r), Math.cos(t) * Math.cos(r));
    }
    const m = spitze ?? p.clone().addScaledVector(d, ROHR_LAENGE), y0 = this.gelaende.terrainAn(m.x, m.z), fern = m.clone().addScaledVector(d, 60);
    this.schuesse++; this.letzter = { k, n, m: m.toArray(), d: d.toArray() };
    // Mündungsblitz und Feuerzunge: viel größer als bei der Kanone des Leopard
    // Gregor 8.12. (Vorlage: Foto PzH 2000 in Afghanistan): die Mündungsbremse bläst quer aus – große graubraune Wolke seitlich der Mündung; davor (≈ 6 m) ein zweiter
    // Ballen mit dem Feuerball an der Spitze; das Geschoss ist kurz als dunkler Strich zu sehen
    const quer = new V(d.z, 0, -d.x).normalize(), hoch = new V().crossVectors(quer, d).normalize(), vorn = m.clone().addScaledVector(d, 6), R = F.rauch.pool, zf = Math.random, jj = () => zf() - 0.5;
    R.boden = y0;
    for (let i = 0, nn = R.zahl(18); i < nn; i++) {   // seitlich aus der Mündungsbremse: zwei Fächer links/rechts, etwas nach hinten und nach oben/unten
      const sgn = i % 2 ? 1 : -1, v = 5 + zf() * 9, b = 2.2 + zf(), a2 = jj() * 1.6, art = zf() < 0.45 ? ART.STAUB : zf() < 0.5 ? ART.RUSS : ART.RAUCH;
      R.neu(art, m.x + jj() * 0.6, m.y + jj() * 0.6, m.z + jj() * 0.6, (quer.x * sgn * Math.cos(a2) + hoch.x * Math.sin(a2) - d.x * 0.25) * v, (hoch.y * Math.sin(a2) - d.y * 0.25) * v + 0.3, (quer.z * sgn * Math.cos(a2) + hoch.z * Math.sin(a2) - d.z * 0.25) * v, 0.7, 2 + zf() * 1.6, 0.6 + zf() * 0.3, 4 + zf() * 3.5, b, 0.12);
    }
    // 12.12. Gregor (Fotos PzH 2000): aus den Seitenöffnungen der Mündungsbremse (ganz vorn am Rohr) schlagen zwei Feuerstöße quer heraus, etwas nach hinten
    for (const sgn of [-1, 1]) {
      const q = quer.clone().multiplyScalar(sgn).addScaledVector(d, -0.25).normalize(), fq = m.clone().addScaledVector(q, 1.2);
      F.sfx.feuerzunge(m, q, 4.2, 1.7, { dauer: 0.14 }); F.sfx.muendungsblitz(fq, 2.6, 0);
      for (let i = 0, nn = R.zahl(5); i < nn; i++) R.neu(ART.FEUER, fq.x + jj() * 0.8, fq.y + jj() * 0.8, fq.z + jj() * 0.8, q.x * 7 + jj() * 2, q.y * 7 + jj() * 2 + 0.5, q.z * 7 + jj() * 2, 1, 1.2 + zf() * 0.7, 1, 0.14 + zf() * 0.1, 3);
    }
    for (let i = 0, nn = R.zahl(14); i < nn; i++) {   // Ballen voraus: schießt mit dem Geschoss nach vorn und bleibt bei ≈ 6 m stehen
      const b = 3 + zf(), v = (4.5 + zf() * 3) * b, art = zf() < 0.5 ? ART.STAUB : ART.RAUCH;
      R.neu(art, m.x + d.x * 1.2 + jj(), m.y + d.y * 1.2 + jj(), m.z + d.z * 1.2 + jj(), (d.x + jj() * 0.35) * v, (d.y + jj() * 0.35) * v, (d.z + jj() * 0.35) * v, 0.8, 1.9 + zf() * 1.5, 0.55 + zf() * 0.3, 3.5 + zf() * 3, b, 0.1);
    }
    for (let i = 0, nn = R.zahl(7); i < nn; i++) R.neu(ART.FEUER, vorn.x + jj() * 1.8, vorn.y + jj() * 1.8, vorn.z + jj() * 1.8, d.x * 5 + jj() * 3, d.y * 5 + jj() * 3, d.z * 5 + jj() * 3, 1, 1.7 + zf() * 0.8, 1, 0.16 + zf() * 0.12, 3);   // Feuerball an der Spitze
    F.sfx.muendungsblitz(vorn, 5.5, 40); F.sfx.muendungsblitz(m, 2.6, 0);
    F.sfx.feuerzunge(m, d, 8.5, 2.2, { dauer: 0.12 });
    F.sfx.leuchtspur(vorn, m.clone().addScaledVector(d, 75), 0.16, { teil: 0.9, dauer: 0.4, farbe: 0x24241f, dunkel: true });   // das Geschoss
    this.glut.push(...[[0.07, 6.2, 30], [0.14, 5.0, 22], [0.22, 3.8, 14], [0.32, 2.6, 8]].map(([t, g, st]) => ({ t, g: g * 0.7, st, m: vorn.clone(), d: d.clone() })));   // Nachglühen: der Blitz bleibt gut eine Drittelsekunde sichtbar
    // Rauch aus der Mündung (zwei Wolken), Staub unter dem Rohr
    F.rauch.pool.muendung(m.toArray(), d.toArray(), y0);
    // Druckwelle und Staubring am Boden um das Geschütz
    const gx = p.x, gz = p.z, gy = this.gelaende.terrainAn(gx, gz), st = this.effekte.staub, pool = F.rauch.pool; pool.boden = gy;
    const N = this.sparsam ? 14 : 24;
    for (let i = 0; i < N; i++) {
      const w = i / N * Math.PI * 2 + Math.random() * 0.2, v = 6 + Math.random() * 5;
      pool.neu(ART.STAUB, gx + Math.cos(w) * 3.2, gy + 0.4, gz + Math.sin(w) * 3.2, Math.cos(w) * v, 0.15 + Math.random() * 0.3, Math.sin(w) * v, 0.9, 2.6 + Math.random() * 1.4, 0.5, 3.2 + Math.random() * 1.6, 1.7, 0.05);
      if (i % 3 === 0) st.ausstossen(gx + Math.cos(w) * 3, gy + 0.3, gz + Math.sin(w) * 3, 3, { v: [Math.cos(w) * 7, 0.4, Math.sin(w) * 7], streu: 0.5, auf: 0.4, leben: 1.2 });
    }
    st.ausstossen(m.x, y0 + 0.4, m.z, 30, { streu: 4, auf: 1.2, leben: 1.4 });
    F.blitzen([gx, gy + 0.3, gz], 3.1, 360, true); F.sfx.nvGrell?.(vorn, 1.3);   // Lichtblitz und Stoßwelle (Ring am Boden)
    // Knall: Kanonenschuss voll, dazu ein tiefer Nachhall; weit zu hören, nach Entfernung gedämpft (Ton-Master)
    const ton = F.ton();
    ton?.spiele('artillerie', m, 3.0, 1, { knall: true, quelle: 'stz' + k, weite: KNALL_WEITE }) || ton?.spiele('kanone', m, 3.0, 0.78, { knall: true, quelle: 'stz' + k, weite: KNALL_WEITE });   // 19.12. Gregor: Bluezone BC0271 cannon shot 012 (ohne Datei wie bisher der Leopard-Knall, tiefer)
    ton?.spiele('einschlag', m, 2.2, 0.55, { knall: true, quelle: 'stzn' + k, weite: NACHHALL_WEITE, trauma: TRAUMA.kanone });
    void n;
  }
}
