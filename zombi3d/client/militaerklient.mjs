// Bundeswehrposten im Bild (0.48.0, Server: server/militaer.mjs): die Wachen als Figuren (Flecktarn-Helden mit Gewehr), ihre Schüsse ('mil') mit Mündungsfeuer,
// Leuchtspur und Knall, und über jedem Posten eine grüne Lichtsäule als Wegweiser. Figuren entstehen erst, wenn die Kamera in die Nähe kommt.
import { laufrollenBauen } from './laufrollen.mjs';
import * as THREE from 'three';
import { Figur } from './figur.mjs';
import { gesichtAnlegen } from './bwgesichter.mjs';
import { lichtsaeule } from './lichtsaeule.mjs';
import { laden, modellLage, parkLage } from './weltobjekte.mjs';
import { postenPanzer } from '../gemeinsam/postenpanzer.mjs';
import { MARDER_NR } from '../gemeinsam/postenpanzer.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { FERN_AB, FERN_ZURUECK } from './fahrzeugdarstellung.mjs';
import { sichtweite } from './instanzsicht.mjs';

const TURM_DREH = 2.0;   // rad/s: so schnell schwenkt der Turm des Posten-Leopard (Server wartet POSTEN_PANZER.zielen s)

const BAUEN = 170, SICHT = 150, ZIELT = 4;   // m: Figuren anlegen bzw. zeigen; s: so lange bleibt das Gewehr nach einem Schuss im Anschlag
export class MilitaerKlient {
  // k: { netz, szene, gelaende, sfx, posten, waffenModelle, heldDaten(name) → Daten, null (fehlt) oder undefined (noch nicht geladen), heldHolen(name), waffen: () => WaffenKlient }
  constructor(k) {
    Object.assign(this, k);
    // 0.51.0 Tablet (Touch): alle Wachen mit EINEM Soldatenmodell, schon beim Start geladen – jedes weitere Modell kostet auf dem Tablet beim ersten Zeigen einen Hänger
    const sparsam = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches, eine = this.posten[0]?.soldaten[0]?.[3]; this.sparsam = sparsam;
    this.wachen = this.posten.flatMap((p, posten) => p.soldaten.map(([x, z, blick, figur]) => ({ x, z, blick, figur: sparsam && eine ? eine : figur, posten, ruhe: blick, zielT: 0, fig: null, laedt: false, tot: false })));
    if (sparsam && eine && this.heldDaten(eine) === undefined) { for (const w of this.wachen) w.laedt = true; this.heldHolen(eine); }
    this.saeulen = this.posten.map(p => { const s = lichtsaeule({ radius: 0.7, hoehe: 60, farbe: 0x7dff6a, deckung: 0.28 }); s.position.set(p.x, this.gelaende.hoeheAn(p.x, p.z, 0) + 36, p.z); s.visible = true; this.szene.scene.add(s); return s; });
    this.v = new THREE.Vector3(); this.ziel = new THREE.Vector3(); this.schuesse = 0;
    this.netz.ereignis.militaer = m => this.schuss(m);
    // 0.50.0: Leopard je Posten als eigenes Modell mit drehbarem Turm (server/militaer.mjs: 'milp' Turm drehen, 'kn' mit k < 0 = Schuss des Postens p = −1 − k)
    this.panzer = postenPanzer({ posten: this.posten, kisten: this.kisten ?? [] }).map((f, p) => f && { ...f, nr: p, soll: f.turm, o: null });
    // 0.51.0: gefallene Wachen (server/militaer.mjs 'milw') verschwinden – sie stehen als Flecktarn-Zombies wieder auf; ist ein Posten leer, wird seine Säule rot (Beute)
    this.netz.ereignis.milw = tote => {
      const t = new Set(tote); this.wachen.forEach((w, i) => { w.tot = t.has(i); if (w.fig) w.fig.sichtbar(!w.tot); });
      this.saeulen.forEach((s, p) => s.material.color.setHex(this.wachen.some(w => w.posten === p && !w.tot) ? 0x7dff6a : 0xff5040));
    };
    const fz = nr => (nr >= MARDER_NR ? this.marder?.[nr - MARDER_NR] : this.panzer[nr]);   // 0.51.8: Marder = Posten + MARDER_NR
    this.netz.ereignis.milp = ([p, turm]) => { const f = fz(p); if (f) f.soll = turm / 1000; };
    this.fz = fz;
    // 0.58.0: Panzer fahren vor – Lage [Kennung, x, z (cm), Richtung (mrad), fährt, Turm]; Hindernis (kisten) wandert sofort mit, das Modell gleitet hinterher
    this.netz.ereignis.milf = ([nr, x, z, w, faehrt, turm]) => {
      const f = fz(nr); if (!f) return;
      f.lage = { x: x / 100, z: z / 100, w: w / 1000 }; f.faehrt = faehrt; f.faehrtT = 0; if (faehrt) f.turm = f.soll = turm / 1000;
      this.grenze?.setzeKasten(f.kiste, f.lage.x + Math.sin(f.lage.w) * f.kv, f.lage.z + Math.cos(f.lage.w) * f.kv, f.lage.w);
    };
    const kn = this.netz.ereignis.kn; this.netz.ereignis.kn = m => { if (m[0] < 0) this.panzerSchuss(m); kn?.(m); };
    if (this.panzer.some(Boolean)) laden('fahrzeuge/leopard').then(mod => { if (mod) this.panzerBauen(mod, this.panzer, 'leopard'); });
    // 0.51.7: Schützenpanzer Marder neben dem Leopard (Gregor)
    this.marder = postenPanzer({ posten: this.posten, kisten: this.kisten ?? [] }, 'marder').map((f, p) => f && { ...f, nr: p + MARDER_NR, soll: f.turm, o: null });
    if (this.marder.some(Boolean)) laden('fahrzeuge/marder').then(mod => { if (mod) this.panzerBauen(mod, this.marder, 'marder'); });
  }
  panzerBauen(mod, liste, art) {
    const lage = modellLage(mod, FAHRZEUGE[art].l);
    for (const f of liste) {
      if (!f) continue;
      const klon = mod.clone(true), innen = new THREE.Group(), g = new THREE.Group();
      klon.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      innen.scale.setScalar(lage.f); innen.position.set(lage.x, lage.y, lage.z); innen.add(klon); g.add(innen); laufrollenBauen(klon);   // 25.12. Rollen je Seite ein Netz (Zeichenaufrufe)
      g.matrixAutoUpdate = false; g.matrix.copy(parkLage(this.gelaende, f)); g.matrixWorldNeedsUpdate = true;
      f.o = { g, innen, klon, turm: klon.getObjectByName('turm'), rohr: klon.getObjectByName('rohr') }; this.szene.scene.add(g); this.turmSetzen(f);
    }
    // 11.12. Tablet (Gregor: „Bild hängt dauernd“): wie fahrende Fahrzeuge ab FERN_AB das Fernmodell (<art>_lod.glb) – das volle hat viele Einzelteile = Zeichenaufrufe
    laden('fahrzeuge/' + art + '_lod', true).then(fern => { if (!fern) return; for (const f of liste) { if (!f?.o) continue;
      const k = f.o.fern = fern.clone(true); k.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); k.visible = false; f.o.innen.add(k);
      f.o.fernTurm = k.getObjectByName('turm'); f.o.fernRohr = k.getObjectByName('rohr'); this.turmSetzen(f); } });
  }
  // volles Modell oder Fernmodell nach dem Abstand zur Kamera (wie client/fahrzeugdarstellung.mjs fernSetzen, zurück erst etwas näher)
  fernSetzen(f, kam) {
    const o = f.o; if (!o?.fern) return;
    const d = Math.hypot(kam.position.x - f.x, kam.position.z - f.z), an = d > (o.fernAn ? FERN_AB * FERN_ZURUECK : FERN_AB);
    if (an !== !!o.fernAn) { o.fernAn = an; o.klon.visible = !an; o.fern.visible = an; }
  }
  turmSetzen(f) { const o = f.o; if (!o) return; for (const t of [o.turm, o.fernTurm]) if (t) t.rotation.y = f.turm - f.w; for (const r of [o.rohr, o.fernRohr]) if (r) r.rotation.x = -f.rohr; }
  panzerSchuss(m) { const f = this.fz(-1 - m[0]); if (!f || m[9] == null) return; f.turm = f.soll = m[9] / 1000; f.rohr = m[10] / 1000; this.turmSetzen(f); }
  // Panzermodelle zur gemeldeten Lage gleiten lassen; Staub hinter den Ketten, Motorgeräusch
  fahren(dt) {
    const motoren = [];
    for (const f of [...this.panzer, ...(this.marder ?? [])]) {
      if (!f?.lage) continue;
      const L = f.lage, k = Math.min(1, dt * 9), dw = Math.atan2(Math.sin(L.w - f.w), Math.cos(L.w - f.w));
      f.x += (L.x - f.x) * k; f.z += (L.z - f.z) * k; f.w += dw * k; f.faehrtT += dt;
      const da = Math.hypot(L.x - f.x, L.z - f.z) < 0.02 && Math.abs(dw) < 0.003; if (da) { f.x = L.x; f.z = L.z; f.w = L.w; }
      if (f.o) { f.o.g.matrix.copy(parkLage(this.gelaende, f)); f.o.g.matrixWorldNeedsUpdate = true; this.turmSetzen(f); }
      if (f.faehrt && f.faehrtT < 0.5) {
        motoren.push({ k: -1, art: f.art, x: f.x, z: f.z, v: 3.5, flags: 0, insassen: [1], eigen: false });
        if ((f.staubT = (f.staubT ?? 0) - dt) <= 0) {
          f.staubT = 0.12; const s = Math.sin(f.w), c = Math.cos(f.w);
          for (const q of [-1.3, 1.3]) { const x = f.x - s * 3 + c * q, z = f.z - c * 3 - s * q; this.effekte?.staub.ausstossen(x, this.gelaende.terrainAn(x, z) + 0.2, z, 3, { streu: 0.8, auf: 0.8, leben: 0.9 }); }
        }
      } else if (da) f.lage = null;
    }
    if (this.fahrK) this.fahrK.fremdMotoren = motoren;
  }
  aktualisieren(dt) {
    const kam = this.szene.kamera, sw = sichtweite(this.szene.scene); this.fahren(dt);
    // 0.69.1 verlassener Postenpanzer: er ist jetzt ein Fahrzeug (client/fahrzeugdarstellung.mjs) – Standmodell und Kasten weg
    for (const f of [...this.panzer, ...(this.marder ?? [])]) {
      if (!f) continue;
      const frei = !!this.netz.fahr?.postenFrei(f.nr);
      if (f.o) { f.o.g.visible = !frei && Math.hypot(kam.position.x - f.x, kam.position.z - f.z) < sw; if (!frei) this.fernSetzen(f, kam); }   // 0.99.161 hinter dem Nebel nicht zeichnen (Tablet: drei Leoparden mit Tarnnetz je ~20 Aufrufe in 0,6–1,2 km)
      if (this.grenze?.kasten?.[f.kiste]) this.grenze.kasten[f.kiste].aus = frei;
    }
    for (const f of [...this.panzer, ...(this.marder ?? [])]) {
      if (!f?.o || f.turm === f.soll) continue;
      let d = f.soll - f.turm; d = Math.atan2(Math.sin(d), Math.cos(d));
      f.turm = Math.abs(d) <= TURM_DREH * dt ? f.soll : f.turm + Math.sign(d) * TURM_DREH * dt; this.turmSetzen(f);
    }
    for (const w of this.wachen) {
      const d = Math.hypot(kam.position.x - w.x, kam.position.z - w.z);
      if (!w.fig) {
        if (d > BAUEN) continue;
        const daten = this.heldDaten(w.figur);
        if (!daten) { if (daten === undefined && !w.laedt) { w.laedt = true; this.heldHolen(w.figur); } continue; }
        w.fig = new Figur(daten, 'Bundeswehr', this.waffenModelle, { mixamo: false }); w.fig.waffeSetzen('gewehr'); this.szene.scene.add(w.fig.gruppe);
        if (!this.sparsam) gesichtAnlegen(w.fig, w.figur, `posten:${Math.round(w.x)},${Math.round(w.z)}`);   // 0.99.13 Gesichter von 0.99.7 auch an den Posten (Tablet: ein Modell, ohne)
      }
      w.fig.sichtbar(d < SICHT && !w.tot); if (d >= SICHT || w.tot) continue;
      w.zielT = Math.max(0, w.zielT - dt); if (!w.zielT) w.blick = w.ruhe;
      const y = this.gelaende.hoeheAn(w.x, w.z, 0), zielt = w.zielT > 0;
      w.fig.setzeAnim('stehen', { waffe: 'gewehr', zielt, richtung: 'vor' });
      w.fig.setzePose(w.x, y, w.z, w.blick); w.fig.aktualisieren(dt); w.fig.schildAnpassen(kam);
      w.fig.haltungAnwenden(dt, this.ziel.set(w.x + Math.sin(w.blick) * 30, y + 1.4, w.z + Math.cos(w.blick) * 30), zielt);
    }
  }
  schuss([i, zx, zz, trifft]) {
    const w = this.wachen[i]; if (!w || w.tot) return;
    const x = zx / 100, z = zz / 100; w.blick = Math.atan2(x - w.x, z - w.z); w.zielT = ZIELT; this.schuesse++;
    const y = this.gelaende.hoeheAn(w.x, w.z, 0), mp = (w.fig?.gruppe.visible && w.fig.muendungWelt(this.v)?.clone()) || new THREE.Vector3(w.x, y + 1.4, w.z);
    w.fig?.feuern();
    const daneben = trifft ? 0 : 1.2, punkt = [x + daneben * Math.cos(w.blick), this.gelaende.hoeheAn(x, z, 0) + 1.2, z - daneben * Math.sin(w.blick)];
    this.sfx.kugelSpur(w, mp, punkt); this.sfx.muendungsblitz(mp, 0.55, 8, false, new THREE.Vector3(punkt[0] - mp.x, punkt[1] - mp.y, punkt[2] - mp.z).normalize());
    this.waffen()?.schussTon('gewehr', mp, 0.9, false, false);
  }
}
