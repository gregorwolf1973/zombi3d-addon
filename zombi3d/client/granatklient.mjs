// 0.55.0 Handgranate und Molotow im Bild: dieselbe Flugbahn wie der Server ('gw'), Explosion bzw. Flammen ('ge'). Anzeige „4 Granate · 5 Molotow“ (antippbar).
import * as THREE from 'three';
import { GRANATEN_ARTEN, MOLOTOW, SCHRITT, abwurf, flug, brandStaerke } from '../gemeinsam/granaten.mjs';
import { TRAUMA } from './knalltrauma.mjs';
import { tasteVon } from './tastenbelegung.mjs';
import { dingGeometrie, dingMaterial } from './bodendinge.mjs';

const NAMEN = ['Granate', 'Molotow', 'Rauch'];
export class GranatKlient {
  // k: { netz, szene, gelaende, kollision, effekte, ton: () => Ton, fahrK, waffen: () => WaffenKlient, frei: () => bool (kein Menü offen) }
  constructor(k) {
    Object.assign(this, k);
    this.fliegend = new Map(); this.feuer = []; this.zahl = [0, 0, 0]; this.geworfen = 0;
    this.netz.ereignis.gw = ([id, art, x, z, dx, dy, dz, eb]) => {
      const g = abwurf(GRANATEN_ARTEN[art], x / 100, z / 100, this.gelaende.hoeheAn(x / 100, z / 100, eb), [dx / 1000, dy / 1000, dz / 1000], eb);
      g.o = this.modell(art); g.o.position.set(g.x, g.y, g.z); this.szene.scene.add(g.o); this.fliegend.set(id, g);
      this.beiWurf?.(x / 100, z / 100);   // 0.99.101 der Werfer holt aus (client/geste.mjs)
    };
    this.netz.ereignis.ge = ([id, art, x, y, z, , alter = 0]) => {
      const g = this.fliegend.get(id); g?.o.removeFromParent(); this.fliegend.delete(id);
      const p = [x / 100, y / 100, z / 100];
      if (art === 0) this.detonation(p, id, alter); else if (art === 2) { this.fahrK.rauch.nebel(p, alter / 10); if (!alter) this.ton()?.spiele('huelse', p, 0.8, 0.55); } else this.brennen(p, alter / 10);   // 0.79.0 Nebelwand
    };
    const el = this.el = document.createElement('div'); el.id = 'granaten'; el.hidden = true;
    // Tablet: unten in der Mitte (rechts liegen dort die Aktionsknöpfe)
    el.style.cssText = 'position:fixed;display:flex;gap:6px;z-index:5;' + (matchMedia('(pointer: coarse)').matches ? 'left:50%;transform:translateX(-50%);bottom:72px' : 'right:14px;bottom:100px');
    GRANATEN_ARTEN.forEach((a, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.art = a;
      b.style.cssText = 'font:inherit;font-size:13px;color:#fff;background:rgba(20,20,20,.6);border:1px solid rgba(255,255,255,.25);border-radius:6px;padding:8px 12px;touch-action:none';
      b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.werfen(i); }); el.appendChild(b);
    });
    document.body.appendChild(el);
    addEventListener('keydown', e => { const i = e.code === tasteVon('granate') ? 0 : e.code === tasteVon('molotow') ? 1 : -1; if (i >= 0 && !e.repeat && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) this.werfen(i); });
  }
  stand(zahl) {
    this.zahl = zahl ?? [0, 0, 0]; this.el.hidden = !this.zahl.some(n => n > 0);
    [...this.el.children].forEach((b, i) => { b.hidden = !(this.zahl[i] > 0); b.textContent = `${4 + i} ${NAMEN[i]} ×${this.zahl[i]}`; });
  }
  werfen(art) {
    const w = this.waffen(); if (!(this.zahl[art] > 0) || !this.frei() || !w) return false;
    const d = this.szene.kamera.getWorldDirection(new THREE.Vector3());
    const senden = () => { try { this.netz.raum?.send('werfen', [art, d.x, d.y, d.z]); } catch { return false; } this.geworfen++; return true; };
    // 0.99.101 erst ausholen, dann fliegt sie: die Nachricht geht zum Abwurfzeitpunkt des Clips an den Server (0: keine Wurfbewegung, sofort)
    if (this.wirft) return false;
    const warten = this.ausholen?.(art) ?? 0;   // 18.12. art: die Ego-Hand zeigt die passende Granate
    if (!warten) return senden();
    this.wirft = setTimeout(() => { this.wirft = null; senden(); }, warten * 1000); return true;
  }
  // 0.99.297 Wurfkörper wie die Fundstücke (client/bodendinge.mjs): Splittergranate (ohne abgesprungenen Hebel), Flasche mit brennendem Lappen, Rauchwurfkörper DM25-Art
  modell(art) {
    const id = ['granate_wurf', 'molotow', 'rauch'][art], mass = [1.15, 1.1, 1.15][art], geo = dingGeometrie(id), m = new THREE.Mesh(geo, dingMaterial()), g = new THREE.Group();
    const mitte = geo.boundingBox.getCenter(new THREE.Vector3()), h = geo.boundingBox.max.y - geo.boundingBox.min.y;
    m.scale.setScalar(mass); m.position.copy(mitte).multiplyScalar(-mass); g.add(m);
    if (art === 1) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa030 })); l.position.set(0, (h / 2 - 0.012) * mass, 0); g.add(l); }
    return g;
  }
  // 0.83.0 Handgranate: kurzer Blitz, Staub, Splitter und Pulverrauch wie ein kleiner Einschlag (client/truemmer.mjs) – kein Feuerball, nichts brennt nach
  detonation(p, id, alter) {
    const t = this.truemmer?.(); if (t) return void t.einschlag(p, 1, (Number(id) || 1) * 7919, false, !!alter, { granate: true });
    if (alter) return;
    this.fahrK.rauch.pool.einschlag(p); this.fahrK.blitzen([p[0], p[1] + 0.3, p[2]], 2, 220); this.ton()?.spiele('einschlag', p, 1.6, 1.1, { knall: true, weite: 300, trauma: TRAUMA.klein });
  }
  // Brandfläche: Flammen, Rauch und Brandfleck (client/rauch.mjs), so lange wie der Server Schaden rechnet
  brennen(p, alter = 0) {
    if (alter >= MOLOTOW.dauer) return;
    this.fahrK.rauch.flaeche(p, MOLOTOW.radius, MOLOTOW.dauer, this.gelaende, alter); this.feuer.push({ p, t: alter });
    if (alter) return;
    this.fahrK.blitzen([p[0], p[1] + 0.3, p[2]], 1.2, 120); this.ton()?.spiele('fensterBruch', p, 0.9, 0.9);   // 0.83.0 Flasche zerspringt (kein Unfallgeräusch)
    this.effekte.funken.ausstossen(p[0], p[1] + 0.3, p[2], 40, { streu: 4, auf: 3, leben: 0.6 });
  }
  aktualisieren(dt) {
    this.stand(this.waffen()?.inv.g);
    for (const g of this.fliegend.values()) {
      for (let rest = Math.min(dt, 0.25); rest > 1e-6; rest -= SCHRITT) flug(g, Math.min(SCHRITT, rest), this.kollision, this.gelaende);
      g.o.position.set(g.x, g.y, g.z); if (!g.liegt) { g.o.rotation.x += dt * 9; g.o.rotation.z += dt * 4; }
      if (g.t > 8) { g.o.removeFromParent(); for (const [id, q] of this.fliegend) if (q === g) this.fliegend.delete(id); }
    }
    for (let i = this.feuer.length - 1; i >= 0; i--) {
      const f = this.feuer[i]; f.t += dt;
      if (f.t >= MOLOTOW.dauer) { this.feuer.splice(i, 1); continue; }
      if (Math.random() < dt * 14 * brandStaerke(f.t)) this.effekte.funken.ausstossen(f.p[0] + (Math.random() - 0.5) * 4, f.p[1] + 0.4, f.p[2] + (Math.random() - 0.5) * 4, 4, { streu: 0.8, auf: 3, leben: 0.7 });
    }
  }
}
