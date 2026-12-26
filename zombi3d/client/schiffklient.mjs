// LVL3 Kertsch: Frachter im Endkampf (server/schiff.mjs, gemeinsam/hafen.mjs) – Sprengladungen an Bord (E), blinkende Zünder, Brand, Sinken, Auslaufen.
// Nachricht 'schiff' [Phase, Ladungen (Bits), Rumpf 0–100, Rest s]. Gezeichnet ist das Schiff in client/hafen.mjs (Modell im Drehpunkt 'schiffdreh' an der Schiffsmitte).
import * as THREE from 'three';
import { SCHIFF as S, LADUNGEN, schiffPunkt, schiffWeg } from '../gemeinsam/hafen.mjs';

const NAH = 2.2, SINKT_S = 26, WEG_S = 60;   // m, s bis zum Grund, s Fahrt beim Auslaufen
const glatt = t => t * t * (3 - 2 * t);
export function ladungsNetz() {
  const g = new THREE.Group(), k = new THREE.MeshStandardMaterial({ color: 0x4c5138, roughness: 0.9 }), band = new THREE.MeshStandardMaterial({ color: 0x1d1e1c, roughness: 0.7 });
  const kiste = (b, h, t, x, y, z, m) => { const n = new THREE.Mesh(new THREE.BoxGeometry(b, h, t), m); n.position.set(x, y, z); n.castShadow = true; g.add(n); return n; };
  for (const [x, z] of [[-0.17, 0], [0.17, 0.04], [0, 0.3]]) { kiste(0.3, 0.2, 0.26, x, 0.1, z, k); kiste(0.31, 0.04, 0.27, x, 0.11, z, band); }
  kiste(0.18, 0.09, 0.12, 0, 0.245, 0.03, band); g.lampe = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), new THREE.MeshStandardMaterial({ color: 0x300404, emissive: 0xff2010, emissiveIntensity: 0 })); g.lampe.position.set(0.05, 0.3, 0.03); g.add(g.lampe); return g;
}

export class SchiffKlient {
  // feuer(): Großfeuer (client/grossfeuer.mjs) oder null; ton(name, x, z, laut)
  constructor({ scene, daten, netz, feuer = () => null }) {
    Object.assign(this, { netz, daten, feuer }); this.s = daten.hafen?.schiff ?? null; this.phase = 0; this.bits = 0; this.rumpf = 100; this.rest = 0; this.t = 0; this.seit = 0; this.brandT = 0; this.brandBis = 120; if (!this.s) return;
    this.meer = daten.gelaende.meer; this.dreh = scene.getObjectByName('schiffdreh') ?? null; this.stellen = LADUNGEN.map(l => { const [x, z] = schiffPunkt(this.s, l.u, l.v); return { x, z, y: this.meer + (l.oben ? S.back : S.deck), name: l.name }; });
    this.netze = this.stellen.map(p => { const n = ladungsNetz(); n.position.set(p.x, p.y, p.z); n.rotation.y = this.s.w; n.visible = false; scene.add(n); return n; });
    netz.ereignis.schiff = d => this.stand(d); if (netz.schiff) this.stand(netz.schiff);
  }
  stand([phase, bits, rumpf, rest]) {
    const alt = this.phase; Object.assign(this, { bits, rumpf, rest }); this.t = 0; this.netze.forEach((n, i) => { n.visible = !!(bits >> i & 1) && phase <= 2; });
    if (phase === alt) return; this.phase = phase; this.seit = 0; const w = phase >= 3; schiffWeg(this.daten.gelaende, this.daten.kollision, w);
    if (phase < 3 && this.dreh) { this.dreh.position.set(this.s.x, this.meer, this.s.z); this.dreh.rotation.set(0, 0, 0); this.dreh.visible = true; }
    if (phase === 3 && alt < 3) { const f = this.feuer(); this.stellen.forEach((p, i) => { f?.explosion([p.x, p.y, p.z], 1.7); if (typeof setTimeout === 'function') setTimeout(() => f?.explosion([p.x + 3 - 3 * i, p.y - 0.5, p.z + 2], 1.25), 500 + 450 * i); }); }   // Folgeexplosionen im Laderaum
    if (phase === 4 && alt < 3) this.seit = SINKT_S;   // später beigetreten: liegt schon auf Grund
  }
  // E-Hinweis an einer freien Stelle (client/spiel.mjs)
  angebot(v) {
    if (!this.s || this.phase !== 1) return null; let i = -1, bd = NAH; this.stellen.forEach((p, k) => { const d = Math.hypot(p.x - v.x, p.z - v.z); if (!(this.bits >> k & 1) && d <= bd) { bd = d; i = k; } });
    return i < 0 ? null : { hinweis: `E: Sprengladung anbringen – ${this.stellen[i].name} (5 s)`, tun: () => this.netz.senden2('ladung', i) };
  }
  aktualisieren(dt) {
    if (!this.s) return; this.t += dt; this.seit += dt;
    if (this.bits && this.phase <= 2) { const an = this.phase === 2 ? (this.t * 5) % 1 < 0.5 : this.t % 1.4 < 0.12; for (const n of this.netze) if (n.visible) n.lampe.material.emissiveIntensity = an ? 6 : 0; }
    const f = this.feuer(), brennt = this.phase === 3 || this.phase === 4 || (this.phase === 1 && this.rumpf < 70);
    if (this.phase === 1 && brennt && f?.bereit?.() && (this.brandT -= dt) <= 0) { this.brandT = 0.16; for (let i = 0; i < (this.rumpf < 35 ? 2 : 1); i++) { const p = this.stellen[i]; f.fahne(p.x + Math.random() * 3 - 1.5, p.y + 1, p.z + Math.random() * 3 - 1.5, true); } }
    // 24.12. gesprengt: an allen drei Stellen lodert es wie bei einem brennenden Panzer (Flammen, schwere schwarze Säule, client/grossfeuer.mjs wrack); das Feuer sinkt mit dem Deck bis auf den Wasserspiegel
    this.stellen.forEach((p, i) => { const k = 'schiff' + i, q = f?.wracks?.get(k); if (this.phase !== 3 && this.phase !== 4) { if (q) f.stopp(k); return; } if (!q) { if (this.seit < 1 || this.seit < this.brandBis) f?.wrack?.(k, p.x, p.y - 0.6, p.z, this.s.w, 11, 9); } else { const t = this.sinken(); q.menge = 2.2; q.x = p.x - Math.cos(this.s.w) * 3.5 * t; q.z = p.z + Math.sin(this.s.w) * 3.5 * t; q.y = Math.max(this.meer - 0.4, p.y - 0.6 - t * 6); } });
    if (!this.dreh) return;
    if (this.phase === 3 || this.phase === 4) {   // sinkt über das Heck, legt sich vom Kai weg auf die Seite und bleibt auf Grund liegen; Aufbau und Masten ragen heraus
      const t = this.sinken(), q = (this.dreh.lage ??= new THREE.Quaternion()), a = (this.dreh.achse ??= new THREE.Vector3());
      this.dreh.position.set(this.s.x + Math.cos(this.s.w) * -3.5 * t, this.meer - 7.2 * t, this.s.z + Math.sin(this.s.w) * 3.5 * t);
      this.dreh.quaternion.setFromAxisAngle(a.set(Math.sin(this.s.w), 0, Math.cos(this.s.w)), 0.24 * t).multiply(q.setFromAxisAngle(a.set(Math.cos(this.s.w), 0, -Math.sin(this.s.w)), -0.045 * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.5)));
    } else if (this.phase === 5) {   // läuft aus: erst vom Kai weg, dann nach vorn
      const t = Math.min(1, this.seit / WEG_S), q = 30 * glatt(Math.min(1, t * 2.5)), l = 90 * t * t; this.dreh.position.set(this.s.x - Math.cos(this.s.w) * q + Math.sin(this.s.w) * l, this.meer, this.s.z + Math.sin(this.s.w) * q + Math.cos(this.s.w) * l);
    }
  }
  sinken() { return this.phase === 4 && this.seit >= SINKT_S ? 1 : glatt(Math.min(1, this.seit / SINKT_S)); }
}
