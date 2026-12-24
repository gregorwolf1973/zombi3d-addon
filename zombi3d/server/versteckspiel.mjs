// Verstecke im Spiel (P7; Zombie-Seite siehe server/verstecke.mjs aus P6): Nachricht 'verstecken' [id] hinein, 'verstecken' ohne Id heraus. Versteckt
// (lauf.versteckt) bleibt die Figur an der Stelle davor stehen, ist unsichtbar (Netz: flags Bit 4), unverwundbar und kann nichts tun. Wer beim Verstecken
// gesehen wird, verrät den Ort: diese Zombies kommen und holen einen sicher heraus. Andere suchen wie gewohnt und finden einen nur manchmal.
import { versteckListe, VERSTECK_REICH } from '../gemeinsam/versteckorte.mjs';
import { bemerkt } from './zombie_ki.mjs';
import { aktionAbbrechen } from './aktionen.mjs';
import { STAERKEN } from './ki_staerke.mjs';

export const FINDE_CHANCE = [0.2, 0.4, 0.65];   // je Nachsehen ohne Zeuge: leicht, normal, schwer
export const ZEUGE_SUCHT_S = 40;
// Nachrichten, die versteckt nichts bewirken
export const VERSTECKT_GESPERRT = new Set(['schuss', 'schlag', 'tuer', 'oeffne', 'nimm', 'nimmAlles', 'lege', 'aufheben', 'aufhebenAlle', 'buendel', 'helfen', 'einsteigen', 'geheim', 'barrikade', 'klettern', 'pznehmen', 'nsfuellen']);

export class VersteckSpiel {
  constructor(raum) {
    this.raum = raum; this.v = raum.zombies.verstecke;
    for (const o of versteckListe(raum.welt.innen)) this.v.melden(o).haus = o.haus;
    this.v.findet = (v, z) => z?.suche?.gesehen === v.id || raum.zombies.rnd() < FINDE_CHANCE[Math.max(0, STAERKEN.indexOf(raum.einst.ki?.staerke ?? 'normal'))];
    raum.zombies.gefunden = id => this.entdeckt(id);
    raum.onMessage('verstecken', (c, id) => { if (typeof id === 'string') this.betreten(c.sessionId, id); else this.verlassen(c.sessionId); });
  }

  betreten(sid, id) {
    const raum = this.raum, l = raum.lauf.get(sid), v = this.v.liste.get(id);
    if (!l || !v || l.versteckt || l.unten || l.aufT > 0 || l.fz != null) return false;
    if ((v.ebene ?? 0) !== (l.ebene ?? 0) || Math.hypot(v.x - l.x, v.z - l.z) > VERSTECK_REICH + 0.4 || !raum.welt.kollision.sichtfrei(l.x, l.z, v.x, v.z, v.ebene, v.ebene)) return false;
    const zombies = [...raum.zombies.liste.values()], ctx = { einst: raum.einst, kollision: raum.welt.kollision, tageszeit: raum.zeit };
    const zeugen = zombies.filter(z => !z.tot && !z.liegt && ((z.ziel === sid && z.verloren === 0) || bemerkt(z, l, ctx)));   // vor dem Verstecken prüfen: wer sieht es?
    if (!this.v.belegen(id, sid)) { raum.clientSenden(sid, 'meldung', 'Da steckt schon jemand'); return false; }
    aktionAbbrechen(raum, sid);
    const vorher = { x: l.x, z: l.z, e: l.ebene ?? 0 };
    l.versteckt = id; l.zielt = 0; l.helfenT = 0; l.anim = 'stehen'; l.x = v.x; l.z = v.z;
    for (const z of zeugen) {
      z.ziel = null; z.punkt = null; z.punktSuche = false; z.horde = null; z.reakT = 0.3;
      z.suche = { orte: [{ x: v.x, z: v.z, ebene: v.ebene, art: 'versteck', id, haus: v.haus }], i: 0, t: ZEUGE_SUCHT_S, schau: 0, klemm: 0, best: Infinity, gesehen: id };
    }
    const fund = raum.zufallsfunde?.versteck(sid, v, vorher);   // erstes Verstecken eines Menschen an diesem Ort
    if (fund) raum.clientSenden(sid, 'meldung', fund);
    return true;
  }
  verlassen(sid) {
    const l = this.raum.lauf.get(sid); this.v.verlassen(sid);
    if (!l?.versteckt) return false;
    l.versteckt = null; return true;
  }
  entdeckt(sid) { this.v.verlassen(sid); const l = this.raum.lauf.get(sid); if (l) { l.versteckt = null; this.raum.clientSenden(sid, 'meldung', 'Ein Zombie hat dich entdeckt!'); } }
  // wer liegt, in ein Fahrzeug gerät oder versetzt wurde, ist nicht mehr versteckt
  schritt() {
    for (const [sid, l] of this.raum.lauf) {
      if (!l.versteckt) continue;
      const v = this.v.liste.get(l.versteckt);
      if (l.unten || l.fz != null || !v || v.wer !== sid || Math.hypot(v.x - l.x, v.z - l.z) > 0.5) this.verlassen(sid);
    }
  }
  // freies Versteck in der Nähe, das ohne Wand dazwischen oder im selben Haus liegt (für Bots)
  frei(l, r) { const k = this.raum.welt.kollision, innen = this.raum.welt.innen, hk = innen?.hausAn(l.x, l.z) ?? -1; return this.v.nahe(l.x, l.z, r, l.ebene ?? 0, true).find(v => v.haus === hk || k.sichtfreiBreit(l.x, l.z, v.x, v.z, 0.35, v.ebene)) ?? null; }
}
