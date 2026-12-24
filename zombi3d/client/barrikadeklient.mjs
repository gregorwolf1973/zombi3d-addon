// Barrikaden im Client (P3): Bretter vor den Zugängen des Safehouse (Haustür, Seitentüren, Fenster) zeichnen (Zahl nach Haltbarkeit, wackeln bei Schlägen), für die
// Vorhersage sperren (Innen.setzeBarrikade) und sagen, was E bzw. der zweite Knopf (X, Handy „Klettern“/„Tür“/„Fenster“) an der Stelle tut.
// Stand vom Server ('bar'), Regeln: server/barrikaden.mjs.
import * as THREE from 'three';
import { verschlagBrett, trummerBlatt } from './truemmerformen.mjs';
import { SPAREN } from './sparen.mjs';
import { barrikadeTueren, naechsteBarrikade, barrSeite } from '../gemeinsam/barrikade.mjs';

const BRETTER = [[0.55, 0.05], [1.18, -0.07], [0.86, 0.12], [1.5, 0.03], [0.26, -0.1], [1.8, -0.04]];   // Höhe (m), Schräge (rad)

export class BarrikadeKlient {
  constructor({ netz, scene, innen }) {
    this.netz = netz; this.innen = innen; this.tueren = barrikadeTueren(innen); this.werte = new Map(); this.obj = new Map(); this.wackel = 0; this.an = true;
    // 16.12. Gregor: „Verschlagbretter verbessern“ – echte Holzoberfläche, abgesplitterte Enden, Nägel; je Breite und Brett eine Form, ein gemeinsames Material
    const holz = new THREE.MeshLambertMaterial({ ...trummerBlatt(!SPAREN), vertexColors: true }), formen = new Map(), form = (b, i) => { const k = b.toFixed(2) + '|' + i; if (!formen.has(k)) formen.set(k, verschlagBrett(b, i + 1)); return formen.get(k); };
    for (const t of this.tueren) {
      const g = new THREE.Group(), h = innen.haeuser[t.hk];
      // je Brett zwei Ansichten: innen in der Laibung und außen vor dem Türfeld der Außenwand (von draußen ist das Innere nicht zu sehen)
      // Fenster: dieselben sechs Bretter über die Öffnung zwischen Brüstung und Sturz verteilt
      for (const aussen of [false, true]) BRETTER.forEach(([yt, s], i) => {
        const y = t.fenster ? t.y0 + (t.y1 - t.y0) * (yt - 0.12) / 1.82 + 0.03 : yt;
        const b = new THREE.Mesh(form(t.b + 0.4, i), holz); b.position.set(0, y, (aussen ? 0.27 : -0.16) + (aussen ? 1 : -1) * (i % 2) * 0.045); b.rotation.z = s; b.castShadow = true; b.visible = false; b.userData.nr = i;
        g.add(b);
      });
      g.position.set(t.x, h.plan.yf, t.z); g.rotation.y = Math.atan2(t.nx, t.nz); scene.add(g); this.obj.set(t.id, g);
    }
    netz.ereignis.bar = l => this.stand(l);
  }
  stand(l) {
    for (const [id, w] of l ?? []) {
      const alt = this.werte.get(id);
      this.an = w >= 0; this.werte.set(id, Math.max(0, w)); this.innen?.setzeBarrikade(id, w);
      if (alt !== undefined && alt !== Math.max(0, w)) { const t = this.tueren.find(q => q.id === id); if (t) this.beiAenderung?.(t, alt, Math.max(0, w)); }   // Geräusch (Annageln, Durchbrechen)
      const g = this.obj.get(id); if (!g) continue;
      const n = w > 0 ? Math.max(1, Math.ceil(w / 100 * BRETTER.length - 1e-6)) : 0;
      for (const b of g.children) b.visible = b.userData.nr < n;
    }
  }
  wert(t) { return this.werte.get(t.id) ?? 0; }
  // Türschlag (Nachricht 'ts', x/z in cm): Bretter wackeln
  // Rückgabe: 'brett' (Schlag auf die Bretter), 'fenster' (auf die Scheibe eines Zugangs) oder null (gewöhnliche Tür)
  schlag([x, z]) {
    for (const t of this.tueren) if (Math.hypot(t.x - x / 100, t.z - z / 100) < 0.6) { if (this.wert(t) > 0) { this.wackel = 0.35; return 'brett'; } return t.fenster ? 'fenster' : null; }
    return null;
  }
  aktualisieren(dt) {
    if (this.wackel <= 0) return;
    this.wackel -= dt;
    for (const g of this.obj.values()) for (const b of g.children) { const i = b.userData.nr; b.rotation.z = BRETTER[i][1] + (this.wackel > 0 ? Math.sin(this.wackel * 60 + i * 2) * this.wackel * 0.12 : 0); }
  }
  // Was geht hier? v = eigener Ort, bretter = Zahl im Inventar → { hinweis, e: { art, id }, x: { art, id, name } | null } oder null (gewöhnliche Tür)
  angebot(v, bretter) {
    const t = naechsteBarrikade(this.tueren, v.x, v.z, v.ebene ?? 0); if (!t || (!this.an && !this.innen?.fensterFrei(t))) return null;   // Barrikaden abgeschaltet: durch offene Fenster klettert man trotzdem
    if (!this.an) bretter = 0;
    const w = this.wert(t), drin = barrSeite(t, v.x, v.z) < 0, stand = w > 0 ? `Barrikade ${w} %` : '';
    const frei = !!this.innen?.fensterFrei(t) && !(w > 0), tuer = { art: 'tuer', id: t.id, name: t.fenster ? 'Fenster' : 'Tür' };
    if (drin && bretter > 0 && w < 100) return {
      hinweis: `E: ${w > 0 || frei ? 'Klettern' : tuer.name} · X: Brett anbringen (${bretter})${stand ? ' · ' + stand : ''}`,   // E = klettern, X = Brett (Gregor, 2.12.)
      e: w > 0 || frei ? { art: 'klettern' } : tuer, x: { art: 'barrikade', name: 'Brett anbringen' }, o: t };
    if (w > 0) return { hinweis: `E: Hinüberklettern · ${stand}${drin && !bretter ? ' · Bretter zum Reparieren fehlen' : ''}`, e: { art: 'klettern' }, x: null, o: t };
    if (frei) {   // offenes oder zerbrochenes Fenster: durchklettern; ein offenes lässt sich von innen schließen
      const zu = drin && !t.kaputt;
      return { hinweis: `E: Durchs Fenster klettern${zu ? ' · X: Fenster schließen' : ''}`, e: { art: 'klettern' }, x: zu ? tuer : null, o: t };
    }
    return null;
  }
  tun(a) { if (!a) return; this.netz.senden2(a.art, a.id); if (a.art === 'fklettern') this.beiKlettern?.(a.id); }
}
