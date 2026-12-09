// Behälter und Bodengegenstände im Client: Zustand je Behälter (Nachrichten 'bz'/'bzAlle'), nächster erreichbarer Behälter für den E-Hinweis,
// Markierung (Tür: leuchtender Türrahmen, sonst Bodenring), Bodengegenstände ('bd'/'bd-'/'bdAlle') als kleine Objekte, Safehouse-Kiste (Schema kisteX/kisteZ).
// Die Orte kommen aus welt/behaelter.json (daten.behaelter); der Server prüft alles noch einmal.
import * as THREE from 'three';
import { BEHAELTER_ARTEN, BODEN_REICHWEITE, GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { vonCm } from '../gemeinsam/regeln.mjs';
import { bodenObjekt, BODEN_SCHEIN } from './bodendinge.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
const REICH_MAX = Math.max(...Object.values(BEHAELTER_ARTEN).map(a => a.reichweite));

export class BehaelterKlient {
  constructor({ netz, scene, gelaende, behaelter, kisteModell, waffenModelle = null, kollision = null, innen = null }) {
    this.waffenModelle = waffenModelle;
    this.kollision = kollision; this.innen = innen; this.netz = netz; this.scene = scene; this.gelaende = gelaende; this.kisteModell = kisteModell;
    this.liste = behaelter.map(b => ({ ...b })); this.zustand = new Map(); this.nurBleibt = new Map(); this.boden = new Map(); this.safe = null; this.ziel = null;
    const e = netz.ereignis;
    e.bz = ([id, z]) => { this.zustand.set(id, z); this.nurBleibt.delete(id); };
    e.bzAlle = l => { this.zustand.clear(); this.nurBleibt.clear(); for (const [id, z] of l) this.zustand.set(id, z); };
    e.bd = z => this.bodenDa(z);
    e['bd-'] = id => this.bodenWeg(id);
    e.bdAlle = l => { for (const id of [...this.boden.keys()]) this.bodenWeg(id); for (const z of l) this.bodenDa(z); };
    // Markierungen: Türrahmen (Rechteck-Umriss) und Ring (Boden)
    const mat = new THREE.LineBasicMaterial({ color: 0xffd34d, transparent: true, depthTest: false });
    this.rahmen = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1.2, 2.2)), mat); this.rahmen.renderOrder = 20; this.rahmen.visible = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.7, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd34d, transparent: true, opacity: 0.85, depthTest: false })); this.ring.renderOrder = 20; this.ring.visible = false;
    scene.add(this.rahmen, this.ring);
    // 0.37.0: Häuser, deren Plan nachgeladen wird: Haus-Behälter an der Tür entfallen, die Möbelbehälter innen kommen dazu
    innen?.beiNeu.push(neu => {
      const nrs = new Set(neu.map(h => h.nr));
      for (let i = this.liste.length - 1; i >= 0; i--) { const b = this.liste[i]; if (b.art === 'haus' && nrs.has(Number(b.id.slice(1)))) this.liste.splice(i, 1); }
      const da = new Set(this.liste.map(q => q.id)); this.liste.push(...innen.behaelter(neu).filter(b => !da.has(b.id)).map(b => ({ ...b }))); this.rasterVon = null;
    });
  }
  bodenDa([id, item, n, cx, cz, mag, e, alt]) {
    this.bodenWeg(id);
    const o = bodenObjekt(item, this.waffenModelle, id), x = vonCm(cx), z = vonCm(cz); o.position.set(x, this.gelaende.hoeheAn(x, z, e ?? 0), z); this.scene.add(o);
    this.boden.set(id, { id, item, n, mag, x, z, e: e ?? 0, obj: o, seit: performance.now() / 1000 - (alt ?? 0) });
    if ((alt ?? 0) >= BODEN_SCHEIN) o.userData.schein.visible = false;
  }
  bodenWeg(id) { const b = this.boden.get(id); if (b) { b.obj.removeFromParent(); this.boden.delete(id); } }

  // Safehouse-Kiste: erscheint, sobald der Server ihren Platz im Schema meldet
  safeAktualisieren() {
    const s = this.netz.raum?.state; if (this.safe || !s || !(s.kisteX || s.kisteZ)) return;
    const x = vonCm(s.kisteX), z = vonCm(s.kisteZ); this.safe = { id: 'safe', art: 'safekiste', x, z, b: 0 }; this.liste.push(this.safe);
    if (this.kisteModell) { this.kisteModell.position.set(x, this.gelaende.hoeheAn(x, z), z); this.kisteModell.rotation.y = 0.4; this.scene.add(this.kisteModell); }
  }

  // Nächster Behälter und nächster Bodengegenstand in Reichweite um (x, z)
  naechste(x, z, eb = 0) {
    this.safeAktualisieren();
    let bh = null, bd = 1e9;
    const nah = this.nahListe(x, z, false), fahrend = this.fahrend;   // 0.51.1: zwei Listen statt einer zusammengefügten je Bild
    const hk = this.innen?.hausAn(x, z) ?? -1, durchWand = b => hk >= 0 && !BEHAELTER_ARTEN[b.art].innen && this.innen.hausAn(b.x, b.z) !== hk;   // 0.99.60 Gregor: „Garage im Safehouse?“ – von drinnen nichts draußen durch die Wand (Rolltor-Fundort)
    for (let li = 0; li < 2; li++) for (const b of li ? fahrend : nah) { if ((b.ebene ?? 0) !== eb) continue; const dx = b.x - x, dz = b.z - z, r = BEHAELTER_ARTEN[b.art].reichweite; if (Math.abs(dx) > r || Math.abs(dz) > r || this.gesperrt?.(b.id) || durchWand(b)) continue; const d = Math.hypot(dx, dz); if (d <= r && d < bd && !(BEHAELTER_ARTEN[b.art].innen && this.kollision && !this.kollision.sichtfrei(x, z, b.x, b.z, eb, b.ebene ?? 0))) { bd = d; bh = b; } }   // Möbel im Haus: keine Wand dazwischen
    let it = null; bd = BODEN_REICHWEITE;
    for (const b of this.boden.values()) { const d = Math.hypot(b.x - x, b.z - z); if (b.e !== eb) continue; if (d <= bd) { bd = d; it = b; } }
    const ziel = this.gezielt(x, z, eb);   // Paket 3 (Gregor 7.12.): das Fadenkreuz entscheidet, sonst der nächste
    return { behaelter: bh, boden: ziel ?? it, gezielt: !!ziel };
  }
  // Bodengegenstand unter dem Fadenkreuz: kleinster Abstand zum Blickstrahl (zielStrahl() → { o, d } der Kamera), höchstens ZIEL_ABSTAND m daneben, in Reichweite
  gezielt(x, z, eb = 0) {
    const s = this.zielStrahl?.(); if (!s) return null;
    let best = null, bd = ZIEL_ABSTAND;
    for (const b of this.boden.values()) {
      if (b.e !== eb || Math.hypot(b.x - x, b.z - z) > ZIEL_REICH) continue;
      const p = b.obj?.position ?? { x: b.x, y: s.o[1] - 1.5, z: b.z }, vx = p.x - s.o[0], vy = p.y + 0.05 - s.o[1], vz = p.z - s.o[2], t = vx * s.d[0] + vy * s.d[1] + vz * s.d[2]; if (t <= 0) continue;
      const q = Math.hypot(vx - t * s.d[0], vy - t * s.d[1], vz - t * s.d[2]); if (q < bd) { bd = q; best = b; }
    }
    return best;
  }
  // Alle Bodengegenstände in Reichweite auf Ebene eb, der nächste zuerst (Bodenfenster, client/bodenfenster.mjs)
  bodenListe(x, z, eb = 0) {
    return [...this.boden.values()].filter(b => b.e === eb && Math.hypot(b.x - x, b.z - z) <= BODEN_REICHWEITE).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
  }
  // Behälter, die bei (x, z) in Frage kommen: ein Ortsraster (die Liste einer großen Karte ist lang), dazu die Kofferräume (sie fahren mit, client/fahrklient.mjs)
  nahListe(x, z, mitFahrend = true) {
    if (this.rasterVon !== this.liste || this.rasterZahl !== this.liste.length) {
      this.rasterVon = this.liste; this.rasterZahl = this.liste.length; this.fahrend = this.liste.filter(b => b.art === 'auto');
      this.raster = Raster.vonPunkten(this.liste.filter(b => b.art !== 'auto'), b => [b.x, b.z], 8);
    }
    const r = this.raster.bereich(x - REICH_MAX, z - REICH_MAX, x + REICH_MAX, z + REICH_MAX); return mitFahrend ? [...r, ...this.fahrend] : r;
  }
  // Fundstand eines Behälters (Nachricht 'fund'): liegt nur noch Unnehmbares drin, merken (der Hinweis verspricht dann nichts)
  gesehen(m) { if (m.r === 0 && m.nicht?.length) this.nurBleibt.set(m.id, m.nicht); else this.nurBleibt.delete(m.id); }
  // E-Hinweis; inv = eigene Inventarplätze [[Art, …], …]. Die Waffenkiste lässt sich immer öffnen (hineinlegen).
  text(b, inv = []) {
    const z = this.zustand.get(b.id) ?? 0, a = BEHAELTER_ARTEN[b.art], name = a.name.replace(' durchsuchen', '');
    if (a.innen && z === 0) return `E: ${a.name} durchsuchen`;
    const bleibt = z === 2 && this.nurBleibt.get(b.id)?.every(art => inv.some(p => p[0] === art)) ? this.nurBleibt.get(b.id) : null;
    if (b.art === 'safekiste') return z === 1 ? `E: ${name} – leer, hineinlegen` : bleibt ? `E: ${name} öffnen` : z === 2 ? `E: ${name} – etwas liegt noch drin` : `E: ${a.name}`;
    if (bleibt) return `${name}: nichts für dich (${bleibt.map(dingName).join(', ')} hast du schon)`;
    return z === 1 ? `${name}: leer` : z === 2 ? `E: ${name} – etwas liegt noch drin` : `E: ${a.name}`;
  }

  // Markierung auf das Ziel setzen (null = aus); t = Zeit für das Pulsieren
  markieren(b, t) {
    this.rahmen.visible = this.ring.visible = false;
    const jetzt = performance.now() / 1000; let alt = false;   // Gregor 8.12.: Schein und Ring eines Fundstücks nur in der ersten Minute, das Fundstück bleibt
    for (const q of this.boden.values()) { const a = jetzt - q.seit >= BODEN_SCHEIN; if (a) q.obj.userData.schein.visible = false; if (a && b && b.art === 'tonne' && q.x === b.x && q.z === b.z) alt = true; }
    if (!b || alt) return;
    const y = this.gelaende.hoeheAn(b.x, b.z, b.ebene ?? 0), puls = 0.75 + 0.25 * Math.sin(t * 6);
    if (b.art === 'haus' || b.art === 'garage') { this.rahmen.visible = true; this.rahmen.position.set(b.x - Math.sin(b.b) * 0.85, y + (b.art === 'garage' ? 1.2 : 1.1), b.z - Math.cos(b.b) * 0.85); this.rahmen.rotation.y = b.b; this.rahmen.scale.set(b.art === 'garage' ? 2.4 : 1, b.art === 'garage' ? 0.9 : 1, 1); this.rahmen.material.opacity = puls; }
    else { this.ring.visible = true; const r = b.art === 'auto' ? 2.2 : b.art === 'kiste' ? 1.4 : BEHAELTER_ARTEN[b.art].innen ? 0.6 : 0.9; this.ring.position.set(b.x, y + 0.05, b.z); this.ring.scale.setScalar(r * (0.95 + 0.05 * puls)); this.ring.material.opacity = puls; }
  }
}
export const dingName = id => GEGENSTAENDE[id]?.name ?? id;
const ZIEL_ABSTAND = 0.45, ZIEL_REICH = BODEN_REICHWEITE + 0.3;   // m: Fadenkreuz-Treffer neben dem Gegenstand; Reichweite (Server erlaubt BODEN_REICHWEITE + 0.4)
