// Schuss- und Sprengdummys im Schießstand (gemeinsam/dummy.mjs, Paket 0 der neuen Stationen): der Server prüft Schüsse und Sprengungen, merkt sich die Löcher
// und ob ein Dummy liegt; jeder Client zeichnet sie (client/dummy.mjs). Eingehängt durch Umhüllen der vorhandenen Wege, damit server/schiessstand.mjs nur
// das System anlegt: raum.standSchuss (Gewehrkugeln), granaten.explodieren (Handgranate), einschlaege.sprengen (Einschlag, Rakete, Drohne, Panzerkanone).
// Server → Client: 'dummies' [dummyAusgabe …] (Beitritt, Aufstellung), 'dummy' dummyAusgabe (ein Dummy hat sich geändert).
import { DUMMY, DUMMY_ARTEN, dummyStrahl, dummySprengung, dummyTeil, lochDazu, dummyAusgabe } from '../gemeinsam/dummy.mjs';
import { GRANATE } from '../gemeinsam/granaten.mjs';
import { WIRKUNG } from './einschlag.mjs';

export class DummySystem {
  constructor(raum, liste = raum.welt.standDummies ?? []) {
    this.raum = raum; this.zeit = 0;
    this.liste = liste.map(d => ({ ...d, loecher: [], liegt: null, aufBei: 0 }));
    const schuss = raum.standSchuss;
    if (schuss) raum.standSchuss = (id, o, d, r, wd, flug) => { const m = this.schuss(o, d, r, wd, id); if (m) { raum.clientSenden(id, 'standTreffer', m); return; } schuss(id, o, d, r, wd, flug); };
    const G = raum.granaten;
    if (G?.explodieren) { const alt = G.explodieren.bind(G); G.explodieren = g => { alt(g); if (!(g.ebene > 0)) this.sprengung(g.x, g.z, GRANATE.radius); }; }
    const E = raum.einschlaege;
    if (E?.sprengen) { const alt = E.sprengen.bind(E); E.sprengen = (x, z, s, ...rest) => { alt(x, z, s, ...rest); const W = WIRKUNG[s] ?? s; this.sprengung(x, z, W?.radius ?? 5); }; }
  }
  boden(dm) { return dm.y ?? this.raum.welt.gelaende.terrainAn(dm.x, dm.z); }   // 12.12. y: feste Höhe (Pappkameraden im Übungsgraben, server/grabenkampf.mjs)
  // Gewehrkugel o + d·t: der nächste stehende Dummy vor dem Einschlag (Boden, Wand, Fahrzeug, Figur) bekommt ein Loch → Meldung für die Treffertafel oder null
  schuss(o, d, r, wd, id = null) {
    const n = Math.hypot(d[0], d[1], d[2]) || 1, e = [d[0] / n, d[1] / n, d[2] / n];
    const bis = r?.punkt && r.art !== 'nichts' ? Math.hypot(r.punkt[0] - o[0], r.punkt[1] - o[1], r.punkt[2] - o[2]) : wd?.reichweite ?? 400;
    let best = null;
    for (const [i, dm] of this.liste.entries()) {
      if (dm.liegt != null || dm.weg) continue;
      const h = dummyStrahl(dm, this.boden(dm), o, e, best ? best.t : bis); if (h) best = { ...h, i };
    }
    if (!best) return null;
    const dm = this.liste[best.i]; lochDazu(dm, [best.loch]);
    const art = dm.art ?? 'dummy';
    if (DUMMY_ARTEN[art]?.klappt && dm.liegt == null) { dm.liegt = Math.round(Math.atan2(e[0], e[2]) * 100) / 100; dm.aufBei = dm.bleibt ? Infinity : this.zeit + DUMMY.liegen; }   // Pappkamerad klappt nach hinten um
    this.melden(best.i); this.treffer?.(dm, id);
    if (art === 'scheibe') return { text: `${dm.bild === 'zivil' ? 'Zivilist' : 'Feind'} · ${Math.round(best.t)} m · Treffer`, ok: dm.bild !== 'zivil' };
    return { text: `${art === 'dummy' ? 'Dummy' : dummyTeil(0, art)} · ${Math.round(best.t)} m · Treffer${art === 'dummy' ? ' ' + dummyTeil(best.loch[0]) : ''}`, ok: true };
  }
  // Sprengung bei (x, z): Splitter nur mit freier Linie (Wand, Haus, Fahrzeug dazwischen schützen)
  sprengung(x, z, radius, rnd = Math.random) {
    const k = this.raum.welt.kollision;
    for (const [i, dm] of this.liste.entries()) {
      if (dm.weg) continue;
      const w = dummySprengung(dm, x, z, radius, rnd); if (!w) continue;
      if (Math.hypot(dm.x - x, dm.z - z) > 0.8 && !k.sichtfrei(x, z, dm.x, dm.z, 0)) continue;
      if (dm.liegt == null) lochDazu(dm, w.loecher);   // ein liegender Dummy zeigt der Sprengung nicht dieselbe Seite: keine neuen Löcher
      if (w.faellt != null && dm.liegt == null) { dm.liegt = Math.round(w.faellt * 100) / 100; dm.aufBei = dm.bleibt ? Infinity : this.zeit + DUMMY.liegen; this.treffer?.(dm, null); }   // Sprengplatz: liegt bis zum Erneuern
      if (w.loecher.length || w.faellt != null) this.melden(i);
    }
  }
  melden(i) { this.raum.broadcast?.('dummy', dummyAusgabe(this.liste[i], i)); }
  beitritt(client) { client.send('dummies', this.liste.map(dummyAusgabe)); }
  // Dummys frisch (alle oder die mit gruppe, z. B. 'sp' des Sprengplatzes): ohne Löcher und stehend
  erneuern(gruppe = null) { for (const [i, dm] of this.liste.entries()) if (!gruppe || dm.gruppe === gruppe) { dm.loecher = []; dm.liegt = null; this.melden(i); } }
  // Paket 3: Dummys der Gruppe an neue Plätze (Liste { x, z, w, fz }) oder ausblenden (Plätze fehlen: weg), frisch ohne Löcher
  versetzen(gruppe, plaetze = []) {
    let n = 0;
    for (const [i, dm] of this.liste.entries()) {
      if (dm.gruppe !== gruppe) continue;
      const p = plaetze[n++];
      Object.assign(dm, p ?? {}, { weg: !p, loecher: [], liegt: null }); this.melden(i);
    }
  }
  dazu(liste) { for (const d of liste) { this.liste.push({ ...d, loecher: [], liegt: null, aufBei: 0 }); this.melden(this.liste.length - 1); } }
  schritt(dt) {
    this.zeit += dt;
    for (const [i, dm] of this.liste.entries()) if (dm.liegt != null && this.zeit >= dm.aufBei) { dm.liegt = null; this.melden(i); }
  }
}
