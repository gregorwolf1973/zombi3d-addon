// 0.96.0 Bundeswehr-Stützpunkt im Bild (Server: server/stuetzpunkt.mjs, Nachrichten 'stz' und 'stzs'): Zelte, Feldküche, Tische, Munitionskisten und Paletten als EIN Netz
// (eine einzige Zeichnung, aus Quadern gebaut, Eckfarben statt Texturen), dazu Wachen als Figuren (erst in Kamera-Nähe, Tablet: nur ein Modell). Die Fahrzeuge
// (Haubitzen, Skyranger, Lkw) zeichnet die gewöhnliche Fahrzeugdarstellung. 'stzs' = Kulissenschuss einer Haubitze: großer Mündungsblitz, Feuerzunge, Rauch, Staubring und
// Druckwelle am Boden, lauter Knall mit Nachhall (Ton-Master dämpft nach Entfernung). Keine Einschläge, kein Schaden.
import * as THREE from 'three';
import { Figur } from './figur.mjs';
import { gesichtAnlegen } from './bwgesichter.mjs';
import { haubitzenAbschuss, rohrSpitze } from './haubitzenfeuer.mjs';
import { Feldlager } from './feldlager.mjs';
import { TRAUMA } from './knalltrauma.mjs';

const BAUEN = 170, SICHT = 150, FIGUREN = ['bw_m5', 'bw_f1', 'bw_m6'];
const ROHR_LAENGE = 5.4;   // m vom Drehpunkt des Rohrs bis zur Mündung der Panzerhaubitze 2000 (nur, solange das Modell fehlt)
const KNALL_WEITE = 2400, NACHHALL_WEITE = 1800;

export class StuetzpunktKlient {
  // k: { netz, szene, gelaende, effekte, fahrK, heldDaten(name), heldHolen(name), waffenModelle }
  constructor(k) {
    Object.assign(this, k);
    this.sparsam = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    this.stand = -1; this.mitK = -1; this.mesh = null; this.wachen = []; this.mitte = null; this.schuesse = 0; this.ring = 0;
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
    this.lager?.aktualisieren(dt, kam, this.fahrK?.rauch?.pool);
    for (const w of this.wachen) {
      const d = Math.hypot(kam.position.x - w.x, kam.position.z - w.z);
      if (!w.fig) {
        if (d > BAUEN) continue;
        const daten = this.heldDaten(w.figur);
        if (!daten) { if (daten === undefined && !w.laedt) { w.laedt = true; this.heldHolen(w.figur); } continue; }
        w.fig = new Figur(daten, 'Bundeswehr', this.waffenModelle, { mixamo: false }); w.fig.waffeSetzen('gewehr'); this.szene.scene.add(w.fig.gruppe);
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
    // 22.12. Feuer, Rauch, Druckwelle und Rückstoß: derselbe Abschuss wie bei allen Haubitzen (client/haubitzenfeuer.mjs)
    haubitzenAbschuss(F, k, m, d);
    const vorn = m.clone().addScaledVector(d, 6);
    F.sfx.leuchtspur(vorn, m.clone().addScaledVector(d, 75), 0.16, { teil: 0.9, dauer: 0.4, farbe: 0x24241f, dunkel: true });   // das Geschoss
    // Knall: Kanonenschuss voll, dazu ein tiefer Nachhall; weit zu hören, nach Entfernung gedämpft (Ton-Master)
    const ton = F.ton();
    ton?.spiele('artillerie', m, 3.0, 1, { knall: true, quelle: 'stz' + k, weite: KNALL_WEITE }) || ton?.spiele('kanone', m, 3.0, 0.78, { knall: true, quelle: 'stz' + k, weite: KNALL_WEITE });   // 19.12. Gregor: Bluezone BC0271 cannon shot 012 (ohne Datei wie bisher der Leopard-Knall, tiefer)
    ton?.spiele('einschlag', m, 2.2, 0.55, { knall: true, quelle: 'stzn' + k, weite: NACHHALL_WEITE, trauma: TRAUMA.kanone });
    void n;
  }
}
