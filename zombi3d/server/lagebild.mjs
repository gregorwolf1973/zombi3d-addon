// 0.99.63 Gregor: „Alle Feindfahrzeuge sollen in der Karte angezeigt werden, Feindsichtungen ebenfalls, bis die es entweder nicht mehr gibt oder die Gegend wieder geräumt ist.“
// Gemeinsames Lagebild je Seite (nur Gefecht): was eigene Leute sehen – Spieler, Bots, Soldaten, eigene Kolonnenfahrzeuge, Aufklärungsdrohnen, Markierungen der
// Beobachtungsdrohne. Feindfahrzeuge einzeln (Art, live solange gesehen, sonst letzte bekannte Stelle), Infanterie in Gruppen (≤ LAGE.gruppe m) mit Anzahl.
// Eine Marke verschwindet, wenn der Feind tot/zerstört bzw. verschwunden ist, oder wenn eigene Leute bis LAGE.geraeumt m an die Stelle kommen und dort niemanden sehen.
// Kein Zeitlimit. Neue Fahrzeuge meldet der Funk (höchstens alle LAGE.funk s je Seite). Nachricht 'lb' an die Seite: [Fahrzeuge [x, z (cm), Art, Alter s, live], Gruppen [x, z, n, Alter, live]].
import { blickFrei, augeHoch, AUGE } from './sicht.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { FAHRNAME } from '../gemeinsam/fahrzeuge.mjs';
import { pktText } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';

export const LAGE = { takt: 1, sicht: 220, sichtFz: 320, liegt: 0.6, gruppe: 30, geraeumt: 40, seher: 14, funk: 20 };   // s, m, m, Faktor, m, m, geprüfte Beobachter je Ziel, s
const cm = v => Math.round(v * 100);
const andere = s => (s === SEITE.BW ? SEITE.N : SEITE.BW);

export class Lagebild {
  constructor(raum) { this.raum = raum; this.seher = new WeakMap(); this.neuStart(); }   // seher: Ziel → wer es zuletzt sah
  neuStart() { this.t = 0; this.zeit = 0; this.nr = 0; this.arbeit = null; this.konto = 0; this.seiten = { [SEITE.BW]: this.leer(), [SEITE.N]: this.leer() }; }
  leer() { return { fz: new Map(), gr: [], gesendet: '', funkT: -1e9 }; }
  get an() { return this.raum.einst.spielart === 'gefecht'; }

  schritt(dt) {
    if (!this.an) { if (this.zeit) this.neuStart(); return; }
    // 23.12. Die Blicke verteilen sich auf die Takte der Sekunde: vorher rechnete ein einziger Takt alles, im großen Gefecht auf HA über 100 ms – jede Sekunde ein Ruck
    this.zeit += dt; this.t += dt; const ende = this.t >= LAGE.takt;
    if (!this.arbeit) { this.gesichtet = { [SEITE.BW]: new Set(), [SEITE.N]: new Set() }; this.konto = 0; this.arbeit = this.blicke(); }
    this.konto += (this.ziele ?? 0) * dt / (LAGE.takt * 0.9);
    while (ende || this.konto >= 1) { this.konto--; if (this.arbeit.next().done) break; }
    if (!ende) return; this.t = 0; this.arbeit = null;
    for (const s of [SEITE.BW, SEITE.N]) { this.auswerten(s, this.gesichtet[s]); this.senden(s); }
  }
  // je Schritt ein Ziel: wer von wem gesehen wird (this.gesichtet je Seite)
  *blicke() {
    let n = 0;
    for (const s of [SEITE.BW, SEITE.N]) {
      const augen = this.beobachter(s), { fz, inf } = this.feinde(s);
      for (const [l, weit] of [[fz, LAGE.sichtFz], [inf, LAGE.sicht]]) for (const t of l) { t.x = t.ref.x; t.z = t.ref.z; n++; if (this.gesehen(s, t, augen, weit)) this.gesichtet[s].add(t.ref); yield; }
    }
    this.ziele = n;   // so viele Ziele hat die nächste Runde ungefähr
  }

  // eigene Augen der Seite s: { x, z, weit }
  beobachter(s) {
    const r = this.raum, aus = [];
    for (const l of r.lauf.values()) {
      if (l.unten || (l.seite ?? SEITE.BW) !== s) continue;
      const g = l.fz != null ? r.fahr?.liste?.[l.fz] : null; aus.push(g ? { ref: g, x: g.x, z: g.z, auge: AUGE.fahrzeug } : { ref: l, x: l.x, z: l.z, auge: augeHoch(l) });
    }
    for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && !z.gefangen && z.seite === s) aus.push({ ref: z, x: z.x, z: z.z, auge: AUGE.steht });
    for (const K of r.kolonnen?.liste ?? []) if (K.seite === s) for (const g of K.glieder) if (!g.platt && g.kolonne?.K === K) aus.push({ ref: g, x: g.x, z: g.z, auge: AUGE.fahrzeug });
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
    nah.sort((a, b) => a[0] - b[0]); if (nah.length > LAGE.seher) nah.length = LAGE.seher;
    const letzter = t.ref && this.seher.get(t.ref), j = letzter ? nah.findIndex(e => e[1].ref === letzter) : -1; if (j > 0) nah.unshift(nah.splice(j, 1)[0]);   // wer ihn eben noch sah, wird zuerst gefragt: meist genügt ein Strahl
    for (const [d, o] of nah) if (d < 3 || blickFrei(r, o, t, o.auge ?? AUGE.steht, t.art ? AUGE.fahrzeug : augeHoch(t))) { if (t.ref && o.ref) this.seher.set(t.ref, o.ref); return true; }
    return false;
  }

  // gesichtet: Ziele, die in der letzten Sekunde jemand der Seite s gesehen hat (blicke)
  auswerten(s, gesichtet) {
    const r = this.raum, S = this.seiten[s], augen = this.beobachter(s), { fz, inf } = this.feinde(s), jetzt = this.zeit;
    const markiert = new Set((r.drohnen?.markierte?.(s) ?? []).map(m => m.fz ?? null).filter(Boolean));
    const geraeumt = p => augen.some(o => Math.hypot(o.x - p.x, o.z - p.z) < LAGE.geraeumt);
    // Fahrzeuge
    const da = new Set();
    for (const f of fz) {
      da.add(f.ref); const sieht = markiert.has(f.ref) || gesichtet.has(f.ref), e = S.fz.get(f.ref);
      if (sieht) {
        if (!e) { S.fz.set(f.ref, { id: ++this.nr, art: f.art, x: f.x, z: f.z, t: jetzt, live: true }); this.funk(s, f); }
        else Object.assign(e, { art: f.art, x: f.x, z: f.z, t: jetzt, live: true });
      } else if (e) e.live = false;
    }
    for (const [ref, e] of S.fz) if (!da.has(ref) || ref.platt || ref.zerstoert || (!e.live && geraeumt(e))) S.fz.delete(ref);
    // Infanterie in Gruppen
    const seen = inf.filter(t => gesichtet.has(t.ref)), lebt = new Set(inf.map(t => t.ref));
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
