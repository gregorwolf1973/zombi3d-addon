// 0.99.63 Gregor: „Alle Feindfahrzeuge sollen in der Karte angezeigt werden, Feindsichtungen ebenfalls, bis die es entweder nicht mehr gibt oder die Gegend wieder geräumt ist.“
// Gemeinsames Lagebild je Seite (nur Gefecht): was eigene Leute sehen – Spieler, Bots, Soldaten, eigene Kolonnenfahrzeuge, Aufklärungsdrohnen, Markierungen der
// Beobachtungsdrohne. Feindfahrzeuge einzeln (Art, live solange gesehen, sonst letzte bekannte Stelle), Infanterie in Gruppen (≤ LAGE.gruppe m) mit Anzahl.
// Eine Marke verschwindet, wenn der Feind tot/zerstört bzw. verschwunden ist, oder wenn eigene Leute bis LAGE.geraeumt m an die Stelle kommen und dort niemanden sehen.
// Kein Zeitlimit. Neue Fahrzeuge meldet der Funk (höchstens alle LAGE.funk s je Seite). Nachricht 'lb' an die Seite: [Fahrzeuge [x, z (cm), Art, Alter s, live], Gruppen [x, z, n, Alter, live]].
import { SEITE } from '../gemeinsam/front.mjs';
import { FAHRNAME } from '../gemeinsam/fahrzeuge.mjs';
import { pktText } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';

export const LAGE = { takt: 1, sicht: 220, sichtFz: 320, liegt: 0.6, gruppe: 30, geraeumt: 40, seher: 14, funk: 20 };   // s, m, m, Faktor, m, m, geprüfte Beobachter je Ziel, s
const cm = v => Math.round(v * 100);
const andere = s => (s === SEITE.BW ? SEITE.N : SEITE.BW);

export class Lagebild {
  constructor(raum) { this.raum = raum; this.neuStart(); }
  neuStart() { this.t = 0; this.zeit = 0; this.nr = 0; this.seiten = { [SEITE.BW]: this.leer(), [SEITE.N]: this.leer() }; }
  leer() { return { fz: new Map(), gr: [], gesendet: '', funkT: -1e9 }; }
  get an() { return this.raum.einst.spielart === 'gefecht'; }

  schritt(dt) {
    if (!this.an) { if (this.zeit) this.neuStart(); return; }
    this.zeit += dt; if ((this.t += dt) < LAGE.takt) return; this.t = 0;
    for (const s of [SEITE.BW, SEITE.N]) { this.auswerten(s); this.senden(s); }
  }

  // eigene Augen der Seite s: { x, z, weit }
  beobachter(s) {
    const r = this.raum, aus = [];
    for (const l of r.lauf.values()) {
      if (l.unten || (l.seite ?? SEITE.BW) !== s) continue;
      const g = l.fz != null ? r.fahr?.liste?.[l.fz] : null; aus.push(g ? { x: g.x, z: g.z } : { x: l.x, z: l.z });
    }
    for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && !z.gefangen && z.seite === s) aus.push({ x: z.x, z: z.z });
    for (const K of r.kolonnen?.liste ?? []) if (K.seite === s) for (const g of K.glieder) if (!g.platt && g.kolonne?.K === K) aus.push({ x: g.x, z: g.z });
    return aus;
  }
  // Feinde der Seite s: Fahrzeuge { ref, x, z, w, art } und Infanterie { ref, x, z, liegt }
  feinde(s) {
    const r = this.raum, fz = [], inf = [];
    for (const K of r.kolonnen?.liste ?? []) if (K.seite !== s) for (const g of K.glieder) if (!g.platt && g.kolonne?.K === K) fz.push({ ref: g, x: g.x, z: g.z, w: g.w ?? 0, art: g.art });
    for (const g of r.fahr?.liste ?? []) {   // bemannte Fahrzeuge der anderen Seite (Spieler, Bots)
      if (!g || g.platt || g.zerstoert || g.kolonne || !g.insassen?.length) continue;
      const fahrer = r.lauf.get(g.insassen[0]); if (!fahrer || (fahrer.seite ?? SEITE.BW) === s) continue;
      fz.push({ ref: g, x: g.x, z: g.z, w: g.w ?? 0, art: g.art });
    }
    for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && !z.gefangen && z.seite !== s && !z.reiter) inf.push({ ref: z, x: z.x, z: z.z, liegt: !!z.hingelegt });
    for (const l of r.lauf.values()) if (!l.unten && !l.anBord && !l.versteckt && !l.suUnsichtbar && l.fz == null && (l.seite ?? SEITE.BW) !== s) inf.push({ ref: l, x: l.x, z: l.z, liegt: !!l.hingelegt });
    return { fz, inf };
  }
  // sieht jemand der Seite das Ziel t? (die nächsten LAGE.seher Beobachter in Reichweite, freie Sicht, kein Nebel), dazu Drohnen
  gesehen(s, t, augen, weit) {
    const r = this.raum, k = r.welt.kollision, w = weit * (t.liegt ? LAGE.liegt : 1);
    if (r.aufklaerung?.siehtDrohne?.(s, t.x, t.z)) return true;
    const nah = []; for (const o of augen) { const d = Math.hypot(o.x - t.x, o.z - t.z); if (d < w) nah.push([d, o]); }
    nah.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(nah.length, LAGE.seher); i++) { const o = nah[i][1]; if (nah[i][0] < 3 || (k.sichtfrei(o.x, o.z, t.x, t.z, 0) && !r.nebelSperrt?.(o.x, o.z, t.x, t.z))) return true; }
    return false;
  }

  auswerten(s) {
    const r = this.raum, S = this.seiten[s], augen = this.beobachter(s), { fz, inf } = this.feinde(s), jetzt = this.zeit;
    const markiert = new Set((r.drohnen?.markierte?.(s) ?? []).map(m => m.fz ?? null).filter(Boolean));
    const geraeumt = p => augen.some(o => Math.hypot(o.x - p.x, o.z - p.z) < LAGE.geraeumt);
    // Fahrzeuge
    const da = new Set();
    for (const f of fz) {
      da.add(f.ref); const sieht = markiert.has(f.ref) || this.gesehen(s, f, augen, LAGE.sichtFz), e = S.fz.get(f.ref);
      if (sieht) {
        if (!e) { S.fz.set(f.ref, { id: ++this.nr, art: f.art, x: f.x, z: f.z, t: jetzt, live: true }); this.funk(s, f); }
        else Object.assign(e, { art: f.art, x: f.x, z: f.z, t: jetzt, live: true });
      } else if (e) e.live = false;
    }
    for (const [ref, e] of S.fz) if (!da.has(ref) || ref.platt || ref.zerstoert || (!e.live && geraeumt(e))) S.fz.delete(ref);
    // Infanterie in Gruppen
    const seen = inf.filter(t => this.gesehen(s, t, augen, LAGE.sicht)), lebt = new Set(inf.map(t => t.ref));
    for (const g of S.gr) { for (const ref of [...g.mit.keys()]) if (!lebt.has(ref)) g.mit.delete(ref); g.live = false; }
    for (const t of seen) {
      let g = S.gr.find(q => q.mit.has(t.ref));
      if (!g) { let bd = LAGE.gruppe; for (const q of S.gr) { const d = Math.hypot(q.x - t.x, q.z - t.z); if (d < bd) { bd = d; g = q; } } }
      if (!g) { g = { id: ++this.nr, x: t.x, z: t.z, mit: new Map(), t: jetzt, live: true }; S.gr.push(g); }
      g.mit.set(t.ref, { x: t.x, z: t.z }); g.live = true; g.t = jetzt;
    }
    for (const g of S.gr) if (g.mit.size) { let x = 0, z = 0; for (const p of g.mit.values()) { x += p.x; z += p.z; } g.x = x / g.mit.size; g.z = z / g.mit.size; }
    S.gr = S.gr.filter(g => g.mit.size && (g.live || !geraeumt(g)));
  }

  funk(s, f) {
    const r = this.raum, S = this.seiten[s]; if (this.zeit - S.funkT < LAGE.funk || !r.gegner?.funk) return;
    S.funkT = this.zeit; const wo = r.welt.meta ? pktText(f.x, f.z, rahmen(r.welt.meta)) : 'in der Nähe';
    r.gegner.funk(`Feind gesichtet: ${FAHRNAME[f.art] ?? 'Fahrzeug'} bei ${wo}.`, andere(s), { x: f.x, z: f.z });   // funk(text, seite) geht an die Spieler, die nicht `seite` sind
  }

  liste(s) {
    const S = this.seiten[s], j = this.zeit;
    return [[...S.fz.values()].map(e => [cm(e.x), cm(e.z), e.art, Math.round(j - e.t), e.live ? 1 : 0]), S.gr.map(g => [cm(g.x), cm(g.z), g.mit.size, Math.round(j - g.t), g.live ? 1 : 0])];
  }
  senden(s) {
    const r = this.raum, S = this.seiten[s], l = this.liste(s), text = JSON.stringify(l.map(a => a.map(e => [e[0], e[1], e[2], e[4]])));   // Alter zählt der Client selbst weiter
    if (text === S.gesendet && this.zeit % 10 >= LAGE.takt) return;   // unverändert: nur alle 10 s (Alter abgleichen)
    S.gesendet = text;
    for (const c of r.clients ?? []) if ((r.lauf.get(c.sessionId)?.seite ?? SEITE.BW) === s) c.send('lb', l);
  }
  beitritt(client) { const s = this.raum.lauf.get(client.sessionId)?.seite ?? SEITE.BW; if (this.an) client.send('lb', this.liste(s)); }
}
