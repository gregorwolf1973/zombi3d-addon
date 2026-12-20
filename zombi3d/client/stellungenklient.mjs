// 0.99.46 Paket C: Sandsackwälle der Bundeswehr-Stellungen an Kreuzungen (Server: server/stellungen.mjs, Nachricht 'stg').
// Kollision wie auf dem Server (gemeinsam/stellungen.mjs waelleAls → kollision.setzeZusatz), gezeichnet als ein Netz (client/raender.mjs sandNetz).
// Die Besatzung sind gewöhnliche Soldaten, der Puma ein gewöhnliches Fahrzeug.
import { WAND, waelleAls, waelleAus, drahtAus } from '../gemeinsam/stellungen.mjs';
import { sandNetz, drahtNetz } from './raender.mjs';

export class StellungenKlient {
  // k: { netz, scene, gelaende, kollision }
  constructor(k) {
    Object.assign(this, k); this.mesh = null; this.draht = null; this.waelle = [];
    this.netz.ereignis.stg = m => this.setzen(m);
  }
  setzen(m) {
    if (this.mesh) { this.scene.remove(this.mesh); for (const t of this.mesh.children) t.geometry.dispose(); this.mesh = null; }
    if (this.draht) { this.scene.remove(this.draht); this.draht.geometry.dispose(); this.draht = null; }
    this.waelle = waelleAus(m);
    this.kollision?.setzeZusatz?.(waelleAls(this.waelle));
    this.mesh = sandNetz(this.waelle, (x, z) => this.gelaende.hoeheAn(x, z, 0), WAND.b);
    if (this.mesh) this.scene.add(this.mesh);
    this.kollision?.setzeDraht?.('stellungen', drahtAus(m));   // 20.12. wie auf dem Server
    this.draht = drahtNetz(drahtAus(m), (x, z) => this.gelaende.hoeheAn(x, z, 0)); if (this.draht) this.scene.add(this.draht);
  }
}
