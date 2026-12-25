// Haustüren der begehbaren Häuser (M4a): E öffnet/schließt (Nachricht 'tuer' id), Zombies hämmern an geschlossene Türen, bis sie zerbrechen.
// Regeln aus dem 2D-Vorbild (zombies/server/raum.mjs tuerSchlag): Tür 100 HP, 4 HP/s je hämmerndem Zombie, Lärm 27,5 m je Sekunde Hämmern, 37,5 m beim Zerbrechen;
// zerbrochene Türen bleiben offen. Zombies öffnen Türen nicht von selbst. Zustand liegt in Innen (gemeinsam/innenwelt.mjs), Netz: 'td' [[id, z]] (0 zu, 1 offen, 2 kaputt).
// Sichtfilter: jeder Client bekommt nur Türen im Umkreis TUER_SICHT; Änderungen werden alle 0,5 s je Client abgeglichen (auch beim Beitritt und beim Näherkommen).
import { TUER_HP, TUER_SCHADEN, TUER_LAERM, TUER_BRUCH_LAERM } from '../gemeinsam/innenwelt.mjs';
import { laermHoeren } from './zombie_ki.mjs';
import { barrSeite, zugangName, inOeffnung } from '../gemeinsam/barrikade.mjs';
import { SCHLAG_REICH } from './barrikaden.mjs';

export const TUER_SICHT = 150;      // m
export const TUER_REICH = 2.4;      // m: so nah muss man an der Tür stehen
export const TUER_SCHLAG_HOERWEITE = 60;   // m: so weit schickt der Server Türschläge zum Client
const WHG_AUF = 1.15;                // m: so nah öffnen Bots und Soldaten eine Wohnungstür
const TUER_FREI = 0.85;             // m: schließt nicht, wenn ein Zombie näher an der Türöffnung steht

export class TuerSystem {
  constructor(raum) { this.raum = raum; this.innen = raum.welt.innen; this.gesendet = new Map(); this.t = 0; this.laermT = new Map(); }
  get da() { return !!this.innen; }
  zurueck() { this.innen?.tuerenZurueck(); this.gesendet.clear(); this.t = 0; }   // P3: neues Spiel

  // Spieler `sid` bedient die Tür `id` (umschalten)
  umschalten(sid, id) {
    const l = this.raum.lauf.get(sid), t = this.innen?.tueren.get(id);
    if (!l || l.unten || !t || !(t.haus || t.whg) || (t.whg && (t.ebene ?? 0) !== (l.ebene ?? 0))) return false;
    if (Math.hypot(t.x - l.x, t.z - l.z) > TUER_REICH) return false;
    const was = t.whg ? 'Die Wohnungstür' : t.fenster ? 'Das Fenster' : t.zugang ? 'Die Seitentür' : 'Die Tür';
    if (t.barr > 0) { this.raum.clientSenden(sid, 'meldung', `${was} ist verbarrikadiert`); return false; }
    if (t.kaputt) { this.raum.clientSenden(sid, 'meldung', `${was} ist zerbrochen`); return false; }
    if (t.fenster && barrSeite(t, l.x, l.z) > 0) { this.raum.clientSenden(sid, 'meldung', 'Das Fenster geht nur von innen auf'); return false; }
    if (t.offen) {   // schließen: nichts darf in der Türöffnung stehen
      // Spieler (auch man selbst) stören nur, wenn sie in der Öffnung selbst stehen – dicht davor lässt sich schließen
      const im = [...this.raum.lauf.values()].some(q => !q.unten && (q.ebene ?? 0) === (t.ebene ?? 0) && inOeffnung(t, q.x, q.z)) || [...this.raum.zombies.liste.values()].some(z => !z.tot && (z.ebene ?? 0) === (t.ebene ?? 0) && Math.hypot(z.x - t.x, z.z - t.z) < TUER_FREI);
      if (im || [...this.raum.zombies.liste.values()].some(z => !z.tot && z.kletter?.id === id)) { this.raum.clientSenden(sid, 'meldung', `Es steht jemand ${t.fenster ? 'im Fenster' : 'in der Tür'}`); return false; }
    }
    this.innen.setzeTuer(id, t.offen ? 0 : 1); this.t = 0; return true;   // sofort an alle in der Nähe
  }

  // Ein Zombie schlägt gegen die geschlossene Tür oder Scheibe `id` (dt = Länge des Ticks, beim Brecher mit Türfaktor; roh = Länge ohne Faktor)
  schlag(id, dt, z, roh = dt) {
    const t = this.innen?.tueren.get(id); if (!t) return;
    if (t.barr > 0) { this.raum.barrikaden?.schlag(t, roh, z); return; }   // P3: zuerst die Bretter
    if (t.offen || t.kaputt) return;
    if (t.zugang && (Math.hypot(z.x - t.x, z.z - t.z) > SCHLAG_REICH || (t.fenster && this.raum.barrikaden && !this.raum.barrikaden.platzAn(t, z)))) return;   // Seitentür/Fenster: nur aus der Nähe, an die Scheibe nur wenige zugleich
    t.hp = Math.max(0, t.hp - dt * (t.fenster ? TUER_HP / (this.raum.einst.barrikaden?.scheibe ?? 12) : TUER_SCHADEN));
    const u = (this.laermT.get(id) ?? 0) - dt;
    if (u <= 0) { this.laermT.set(id, 1); this.schlagTon(t); laermHoeren([...this.raum.zombies.liste.values()], z.x, z.z, TUER_LAERM, this.raum.zombies.rnd, this.raum.welt.kollision, true, z.ebene ?? 0); } else this.laermT.set(id, u);
    if (t.hp <= 0) {
      this.innen.setzeTuer(id, 2); this.t = 0;
      laermHoeren([...this.raum.zombies.liste.values()], z.x, z.z, TUER_BRUCH_LAERM, this.raum.zombies.rnd, this.raum.welt.kollision, true, z.ebene ?? 0);
      for (const [sid, l] of this.raum.lauf) if (this.innen.hausAn(l.x, l.z) === t.hk) this.raum.clientSenden(sid, 'meldung', t.zugang ? (t.fenster ? 'Ein Fenster ist zerbrochen!' : `Die ${zugangName(t)} ist zerbrochen!`) : 'Die Tür ist zerbrochen!');
    }
  }

  // Türschlag hörbar machen (0.15.0): Nachricht 'ts' [x, z in cm] an alle Clients im Umkreis, höchstens einmal je Sekunde und Tür
  schlagTon(t) {
    for (const c of this.raum.clients) { const l = this.raum.lauf.get(c.sessionId); if (l && Math.hypot(t.x - l.x, t.z - l.z) <= TUER_SCHLAG_HOERWEITE) c.send('ts', [Math.round(t.x * 100), Math.round(t.z * 100)]); }
  }

  // alle 0,5 s: Türzustände im Umkreis jedes Clients abgleichen
  schritt(dt) {
    if (this.innen && (this.whgT = (this.whgT ?? 0) - dt) <= 0) { this.whgT = 0.2; this.wohnungstueren(); }
    if (!this.innen || (this.t -= dt) > 0) return; this.t = 0.5;
    for (const c of this.raum.clients) {
      const l = this.raum.lauf.get(c.sessionId); if (!l) continue;
      const bekannt = this.gesendet.get(c.sessionId) ?? this.gesendet.set(c.sessionId, new Map()).get(c.sessionId), neu = [];
      for (const [id, t] of this.innen.tueren) {
        if (!t.haus && !t.whg) continue;
        const z = this.innen.tuerZustand(id);
        if (Math.hypot(t.x - l.x, t.z - l.z) > TUER_SICHT) continue;
        if (bekannt.get(id) !== z) { bekannt.set(id, z); neu.push([id, z]); }
      }
      if (neu.length) c.send('td', neu);
    }
  }
  // 25.12. Hochhäuser: Bots, Soldaten und Zombies öffnen Wohnungstüren im Vorbeigehen (Wege führen hindurch, Innen.gitterBauen kennt nur Haustüren). Nur wer sich bewegt: Posten in den Wohnungen lassen sie zu
  wohnungstueren() {
    const innen = this.innen; if (!(this._block ??= innen.haeuser.some(h => h.whg))) return;
    const an = (q, geht) => {
      const eb = q.ebene ?? 0; if (eb > 1) return;
      for (const h of innen.nahe(q.x, q.z, 0)) if (h.whg) for (const d of h.whg[eb]) if (!d.offen && !d.kaputt && Math.hypot(d.x - q.x, d.z - q.z) < WHG_AUF && geht(q)) { innen.setzeTuer(d.id, 1); this.t = 0; }
    };
    const bewegt = q => { const m = q.whgM, da = m && (m.x - q.x) ** 2 + (m.z - q.z) ** 2 > 0.0025; q.whgM = { x: q.x, z: q.z }; return da; };
    for (const l of this.raum.lauf.values()) if (l.bot && !l.unten && l.fz == null) an(l, bewegt);
    for (const z of this.raum.zombies.liste.values()) if (!z.tot) an(z, bewegt);
  }
  austritt(sid) { this.gesendet.delete(sid); }
}
