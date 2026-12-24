// Paket 4 (Gregor 7.12.): „Im feindlichen Hinterland kann ich von der Drohne aus keine Panzer oder andere Gefechtsfahrzeuge finden.“
// Bereitstellungsräume der Seite N: hinter den Einfallstraßen (server/einfall.mjs), die dem Safehouse am nächsten liegen, BEREIT.tief m jenseits der Linie, stehen
// je ein T-90 und ein BTR-82 (im ersten Raum dazu ein Lkw) neben der Straße, mit Blick zur Linie, bemannt und in Stellung (server/kolonne.mjs bemannen, bleibt),
// dazu zwei Mann Sicherung (Sonderstreife, server/streifen.mjs). Die Fahrzeuge kommen aus dem Pool (gemeinsam/postenpanzer.mjs ZIEL_MEHR); Kolonnen holen sie
// nicht weg; die höchsten Nummern zuerst, die Ziele der Drohnenaufklärung (server/drohne.mjs zielSetzen) nehmen die ersten. Wracks bleiben stehen; ein neues Spiel stellt alles neu auf.
import { fahrNetz } from './strassennetz.mjs';
import { jenseits, frontQuer, SEITE } from '../gemeinsam/front.mjs';
import { fahrzeugFrei } from '../gemeinsam/fahren.mjs';
import { einfallStrassen } from './einfall.mjs';
import { WEG } from '../gemeinsam/postenpanzer.mjs';

export const BEREIT = { raeume: 2, abstand: 180, tief: [230, 380], arten: [['t80', 'btr82', 'kamaz'], ['t80', 'btr82']], laenge: 14, seite: [9, -9, 12, -12, 6.5, -6.5, 15, -15], wache: 2, ring: 16 };

export class Bereitstellung {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.raeume = []; this.gebaut = false; }
  get an() { const r = this.raum; return r.einst.spielart === 'gefecht' && !!r.fahr && !!r.gegner?.front && r.einst.truppen?.ziele !== false; }
  neuStart() { this.abbauen(); }
  abbauen() {
    const r = this.raum;
    for (const R of this.raeume) if (R.wache) r.streifen?.entfernen(R.wache);
    for (const f of r.fahr?.liste ?? []) if (f.bereit) f.bereit = false;
    this.raeume = []; this.gebaut = false;
  }
  schritt() {
    if (!this.an) { if (this.gebaut) this.abbauen(); return; }
    if (!this.gebaut && this.raum.lauf.size) { this.gebaut = true; this.aufbauen(); }
  }
  // Räume an den Einfallstraßen nahe dem Safehouse (Linie t = 0), mindestens BEREIT.abstand m auseinander
  aufbauen() {
    const r = this.raum, f = r.gegner.front, E = [...einfallStrassen(r.welt, f)].sort((a, b) => Math.abs(a.t) - Math.abs(b.t)), wahl = [];
    for (const e of E) {
      if (this.raeume.length >= BEREIT.raeume) break; if (!wahl.every(w => Math.abs(w.t - e.t) >= BEREIT.abstand)) continue;
      const R = this.raumBauen(e, BEREIT.arten[this.raeume.length % BEREIT.arten.length]); if (!R) continue;
      wahl.push(e); this.raeume.push(R);
    }
    return this.raeume.length;
  }
  // von der Einfallstraße aus die Straße hinauf ins Feindgebiet bis zur Tiefe; dort die Fahrzeuge neben die Straße
  raumBauen(e, arten) {
    const r = this.raum, f = r.gegner.front, K = fahrNetz(r.welt).knoten, J = k => jenseits(f, k), [t0, t1] = BEREIT.tief, soll = t0 + this.rnd() * (t1 - t0);
    // Breitensuche über die Straßen auf der Seite N (ohne Zufahrten); unter den Knoten in Solltiefe der, der entlang der Linie der Einfallstraße am nächsten liegt
    // (sonst führten zwei Einfallstraßen oft in dieselbe Gegend), sonst der tiefste
    const von = new Map([[e.n, -1]]); let reihe = [e.n], i = -1, best = Infinity, tiefst = e.n;
    for (let s = 0; s < 400 && reihe.length; s++) {
      const neu = []; for (const a of reihe) for (const [j] of K[a].nach) if (!von.has(j) && !K[j].zufahrt && J(K[j]) > -5) {
        von.set(j, a); neu.push(j); const jj = J(K[j]); if (jj > J(K[tiefst])) tiefst = j;
        if (jj >= soll && jj <= t1 + 60) { const q = Math.abs(frontQuer(f, K[j]) - e.t); if (q < best) { best = q; i = j; } }
      }
      reihe = neu;
    }
    if (i < 0) i = tiefst;
    const pfad = []; for (let q = i; q >= 0; q = von.get(q)) pfad.unshift(q);
    if (pfad.length < 3 || J(K[i]) < t0 * 0.6) return null;
    const k = K[i], vor = K[pfad[pfad.length - 3]], w = Math.atan2(vor.x - k.x, vor.z - k.z), dx = Math.sin(w), dz = Math.cos(w), nx = Math.cos(w), nz = -Math.sin(w);   // Blick zurück zur Linie
    if (this.raeume.some(o => Math.hypot(o.mitte.x - k.x, o.mitte.z - k.z) < BEREIT.abstand * 0.8)) return null;   // zu nah am vorigen Raum
    const R = { e, mitte: { x: k.x, z: k.z }, fz: [], wache: null };
    arten.forEach((art, n) => {
      const g = this.poolFahrzeug(art); if (!g) return;
      suche: for (const v of [0, -8, 8, -16, 16, -26]) for (const o of BEREIT.seite) {
        const a = -n * BEREIT.laenge + v, x = k.x + dx * a + nx * o, z = k.z + dz * a + nz * o;
        if (!this.platzFrei(art, g, x, z, w)) continue;
        const h = r.fahr.postenFreigeben(g.nr, x, z, w, w); if (!h) break suche;
        Object.assign(h, { klasse: null, bereit: true }); r.kolonnen?.bemannen(h, SEITE.N, true); R.fz.push(h); break suche;
      }
    });
    if (!R.fz.length) return null;
    const ring = []; for (let q = 0; q < 10; q++) { const a = q / 10 * Math.PI * 2, x = R.mitte.x + Math.sin(a) * BEREIT.ring, z = R.mitte.z + Math.cos(a) * BEREIT.ring; if (this.frei(x, z)) ring.push({ x, z }); }
    if (ring.length >= 4 && r.streifen?.sonder) R.wache = r.streifen.sonder(SEITE.N, ring, BEREIT.wache, Math.floor(this.rnd() * ring.length));
    return R;
  }
  poolFahrzeug(art) { return this.raum.fahr.liste.findLast(q => q.art === art && q.nr !== undefined && !q.auftragPool && !q.schema && !q.platt && !q.kolonne && q.x >= WEG / 2) ?? null; }
  frei(x, z, r = 0.6) { const w = this.raum.welt, k = w.kollision; return !(k.grenze && !k.grenze.innen(x, z)) && !k.blockiert(x, z, r) && !((w.innen?.hausAn(x, z) ?? -1) >= 0); }
  platzFrei(art, g, x, z, w) { return this.frei(x, z, 2) && fahrzeugFrei(this.raum.welt.kollision, art, g.k, x, z, w, false, 0, true) && ![...this.raum.lauf.values()].some(p => Math.hypot(p.x - x, p.z - z) < 12); }
  // für Tests und die Drohne: wo stehen die Räume (Mitte, Fahrzeuge, Querlage)
  lage() { const f = this.raum.gegner.front; return this.raeume.map(R => ({ x: R.mitte.x, z: R.mitte.z, t: Math.round(frontQuer(f, R.mitte)), tief: Math.round(jenseits(f, R.mitte)), fz: R.fz.map(g => g.art) })); }
}
