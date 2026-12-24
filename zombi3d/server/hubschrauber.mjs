// 13.12. Gregor: „Sollte uns ein LKW hinbringen, oder ein Hubschrauber – das wäre cool, mit Blick von oben 20 m über den Dächern, über das Feindgebiet.
// Funksprüche der Piloten, wir bringen euch zum Platz xxx, dort steigt ihr aus, Waffen und Munition fassen und dann werft ihr den Feind zurück.“
// Ablauf (Phasen, gemeinsam/hubschrauber.mjs PHASEN): Großangriff weit vom Safehouse (server/grossangriff.mjs) → 'anflug' (aus dem eigenen Hinterland aufs Dach)
// → 'dach' (Gerüst neben der Haustür hinauf, E, HELI.leiterS s; 14.12. oben auf dem begehbaren Dach (gemeinsam/safedach.mjs) zur Maschine laufen, E an der Tür
// einsteigen; ab dem ersten Mitspieler an Bord HELI.abflugS s, sofort wenn alle Lebenden drin sind)
// → 'start' → 'flug' (HELI.reise m über dem Höchsten unter der Bahn) ⇄ 'schweben' (E an Bord: abseilen; die Bots folgen) → 'landen' (alle steigen aus,
// Nachschub liegt am Boden) → 'rueck' (fliegt ins Hinterland und verschwindet). Wer an Bord ist, hat `anBord` (wie im Evakuierungsbus: unsichtbar, unverwundbar).
// Client → Server: 'heli' (E: Leiter/aussteigen/abseilen). Server → alle: 'heli' [Phase, x, y, z (cm), w (mrad), v (cm/s), Uhr (s), [Insassen], [[sid, Seil 0–100]], Pkt]
import { HELI, PHASEN, GUNNER, safeLage, safeTuer, bahn, bahnOrt, reiseHoehen } from '../gemeinsam/hubschrauber.mjs';
import { schussBahn } from '../gemeinsam/kanone.mjs';
import { unterBeschuss } from './gegner_ki.mjs';
import { SEITE, NORDOST, frontQuer, frontPunkt, linieAn, jenseits } from '../gemeinsam/front.mjs';
import { aktionStarten, aktionAbbrechen } from './aktionen.mjs';
import { funk, NACHSCHUB } from './auftraege.mjs';
import { DACH_EB } from '../gemeinsam/safedach.mjs';

const SENDEN = 0.1, WENDE = 1.1;   // s zwischen zwei Meldungen, rad/s Drehen
const cm = v => Math.round(v * 100), SP = 'sp:';
const zufall = (rnd, [a, b]) => a + rnd() * (b - a);
const bw = l => (l.seite ?? SEITE.BW) !== SEITE.N;

export class Hubschrauber {
  constructor(raum, rnd = Math.random) {
    this.raum = raum; this.rnd = rnd; this.neuStart();
    raum.onMessage('heli', c => this.taste(c.sessionId));
  }
  neuStart() { if (this.h) for (const sid of this.h.insassen) this.raus(sid, this.lage() ? { x: this.lage().leiter.fx, z: this.lage().leiter.fz } : null); this.h = null; this.sendT = 0; this.gesendet = false; this.flaeche()?.setzeHeli(null); }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  get welt() { return this.raum.welt; }
  lage() { return (this._lage ??= safeLage(this.welt.hausInfo, this.welt.hausStart) ?? false) || null; }
  // 22.12. Wohin die Abholung bringt: aufs Dach; hat das Safehouse keins zum Landen (Hangar in Königsdorf), auf den Boden vor die Haustür
  heim() {
    const L = this.lage(); if (L) return L.dach;
    if (this._heim === undefined) { const t = safeTuer(this.welt.hausInfo, this.welt.hausStart); this._heim = t ? this.landeplatzNah({ x: t.x + t.nx * 14, z: t.z + t.nz * 14 }) : null; }
    return this._heim;
  }
  boden(x, z) { return this.welt.gelaende.terrainAn(x, z); }
  hoch(x, z) { const g = this.boden(x, z), d = this.welt.kollision.dachAn?.(x, z); return Math.max(g + 12, Number.isFinite(d) ? d : -Infinity); }   // Bäume bis etwa 12 m
  menschen() { return [...this.raum.lauf].filter(([, l]) => !l.bot && !l.afkBot && !l.verwaist && bw(l) && !l.unten); }

  // Großangriff bei ziel (Mitte des Einbruchs), pkt = „Pkt 0603“: Hubschrauber schicken, wenn das Ziel weit genug vom Safehouse liegt; true = er kommt
  rufen(ziel, pkt, { immer = false } = {}) {
    const L = this.lage(); if (!this.krieg || this.h || !L || !ziel) return false;
    if (!immer && Math.hypot(ziel.x - L.dach.x, ziel.z - L.dach.z) < HELI.fern) return false;
    const land = this.landeplatz(ziel); if (!land) return false;
    const r = { x: -NORDOST.x, z: -NORDOST.z }, a = { x: L.dach.x + r.x * HELI.anflugWeit, z: L.dach.z + r.z * HELI.anflugWeit };
    const reise = reiseHoehen(a.x, a.z, L.dach.x, L.dach.z, (x, z) => this.hoch(x, z)).slice(0, -1);
    const b = bahn([...reise, { x: L.dach.x, y: Math.max(L.dach.y + 14, reise.at(-1).y), z: L.dach.z }, L.dach]);
    this.h = { phase: 'anflug', b, s: 0, v: HELI.tempo, x: a.x, y: reise[0].y, z: a.z, w: Math.atan2(L.dach.x - a.x, L.dach.z - a.z), insassen: new Set(), seil: new Map(), wunsch: new Set(), uhr: null, t: 0, pause: 0, land, ziel, pkt };
    funk(this, `Hier Adler 1-1, NH90 im Anflug auf das Dach des Safehouse. Wir bringen euch zum ${pkt}. Gerüst rechts neben dem Haupteingang. Ende.`);
    this.sendT = 0; return true;
  }
  // 13.12. Gregor: „Beim Auftrag ‚Abholpunkt erreichen' soll uns der NH90 oder Unimog abholen“ – landet nahe beim Abholpunkt (ort), wartet wie auf dem Dach
  // (E an der Maschine: einsteigen), fliegt zum Safehouse, landet auf dem Dach; alle steigen am Gerüst aus (this.abgeholt zählt, server/auftraege.mjs)
  abholen(ort, pkt) {
    if (!this.krieg || this.h || !ort || !this.heim()) return false;
    const land = this.landeplatzNah(ort); if (!land) return false;
    const r = { x: -NORDOST.x, z: -NORDOST.z }, a = { x: land.x + r.x * HELI.anflugWeit, z: land.z + r.z * HELI.anflugWeit };
    const reise = reiseHoehen(a.x, a.z, land.x, land.z, (x, z) => this.hoch(x, z)).slice(0, -1);
    const b = bahn([...reise, { x: land.x, y: Math.max(land.y + 14, reise.at(-1).y), z: land.z }, land]);
    this.h = { phase: 'anflug', abhol: true, b, s: 0, v: HELI.tempo, x: a.x, y: reise[0].y, z: a.z, w: Math.atan2(land.x - a.x, land.z - a.z), insassen: new Set(), seil: new Map(), wunsch: new Set(), uhr: null, t: 0, pause: 0, land, ziel: ort, pkt };
    funk(this, `Hier Adler 1-1, NH90 im Anflug auf den Abholpunkt ${pkt}. Haltet die Landezone frei. Ende.`);
    this.sendT = 0; return true;
  }
  // freie Landezone möglichst nahe am Abholpunkt (bis HELI.abholSuche m): kein Haus, kein Dach, nichts im Umkreis HELI.landeR, in der Spielfläche
  landeplatzNah(ort) {
    const k = this.welt.kollision;
    for (let r = 0; r <= HELI.abholSuche; r += 4) for (let i = 0; i < Math.max(1, Math.round(r / 3)); i++) {
      const a = i / Math.max(1, Math.round(r / 3)) * Math.PI * 2 + r * 0.37, x = ort.x + Math.sin(a) * r, z = ort.z + Math.cos(a) * r;
      if ((k.grenze && !k.grenze.innen(x, z)) || k.blockiert(x, z, HELI.landeR) || Number.isFinite(k.dachAn?.(x, z)) || (this.welt.innen?.hausAn(x, z) ?? -1) >= 0) continue;
      return { x, z, y: this.boden(x, z) };
    }
    return null;
  }
  // freier Platz HELI.landeAbst m vor dem Einbruch auf der eigenen Seite: kein Haus, nichts im Weg im Umkreis HELI.landeR, in der Spielfläche
  landeplatz(ziel) {
    const f = this.raum.gegner.front, k = this.welt.kollision, q0 = frontQuer(f, ziel), [a, b] = HELI.landeAbst;
    for (let v = 0; v < 200; v++) {
      const q = q0 + (this.rnd() - 0.5) * (80 + v * 2), d = a + this.rnd() * (b - a + v), p = frontPunkt(f, linieAn(f, q) - d, q);
      if ((k.grenze && !k.grenze.innen(p.x, p.z)) || jenseits(f, p) > -60 || k.blockiert(p.x, p.z, HELI.landeR) || Number.isFinite(k.dachAn?.(p.x, p.z)) || (this.welt.innen?.hausAn(p.x, p.z) ?? -1) >= 0) continue;
      return { x: p.x, z: p.z, y: this.boden(p.x, p.z) };
    }
    return null;
  }

  // E: am Gerüstfuß hinauf aufs Dach (Aktion 'leiter', server/m3.mjs ruft leiterFertig); auf dem Dach an der Maschine einsteigen oder am Gerüst hinunter;
  // an Bord auf dem Dach wieder aussteigen (aufs Dach), im Flug abseilen
  taste(sid) {
    const h = this.h, l = this.raum.lauf.get(sid), L = this.lage(), D = this.flaeche(); if (!l || (!L && !h?.abhol)) return false;
    const frei = !l.unten && l.fz == null && !l.anBord;
    if (frei && D && l.ebene === DACH_EB) {   // auf dem Dach
      if (h && !h.abhol && (h.phase === 'dach' || h.phase === 'anflug') && Math.hypot(l.x - h.x, l.z - h.z) <= HELI.abholReich + 0.4) {
        if (h.phase === 'anflug') { this.raum.clientSenden(sid, 'meldung', 'Der Hubschrauber landet gleich – warte, bis er steht'); return false; }
        return aktionStarten(this.raum, sid, 'leiter', HELI.einsteigS, { x: l.x, z: l.z, was: 'ein' });
      }
      if (Math.hypot(l.x - D.oben.x, l.z - D.oben.z) <= HELI.leiterReich + 0.4) return aktionStarten(this.raum, sid, 'leiter', HELI.leiterS, { x: l.x, z: l.z, was: 'runter' });
      return false;
    }
    if (!h) return false;
    if (h.insassen.has(sid)) {
      if (h.phase === 'dach') { if (h.abhol || !D) this.raus(sid, h.abhol ? this.tuerBoden() : { x: L.leiter.fx, z: L.leiter.fz }); else this.raus(sid, this.tuerDach(), DACH_EB); this.botsNachsehen(); this.sendT = 0; return true; }
      if (h.phase === 'flug' || h.phase === 'schweben') return this.abseilen(sid);
      return false;
    }
    if (h.phase !== 'dach' && h.phase !== 'anflug') { this.raum.clientSenden(sid, 'meldung', 'Der Hubschrauber ist schon weg'); return false; }
    if (h.abhol) {   // am Abholpunkt: an der Maschine einsteigen
      if (!frei || (l.ebene ?? 0) !== 0 || Math.hypot(l.x - h.x, l.z - h.z) > HELI.abholReich + 0.4) return false;
      if (h.phase === 'anflug') { this.raum.clientSenden(sid, 'meldung', 'Der Hubschrauber landet gleich – warte, bis er steht'); return false; }
      return aktionStarten(this.raum, sid, 'leiter', HELI.einsteigS, { x: l.x, z: l.z, was: 'ein' });
    }
    if (!frei || (l.ebene ?? 0) !== 0 || Math.hypot(l.x - L.leiter.fx, l.z - L.leiter.fz) > HELI.leiterReich + 0.4) return false;
    return aktionStarten(this.raum, sid, 'leiter', HELI.leiterS, { x: l.x, z: l.z, was: D ? 'hinauf' : 'ein' });   // auch im Anflug: oben zusehen, wie er landet
  }
  // Ende der Aktion 'leiter' (server/m3.mjs)
  leiterFertig(sid, was) {
    const l = this.raum.lauf.get(sid), D = this.flaeche(), L = this.lage(); if (!l) return false;
    if (was === 'hinauf' && D) { aktionAbbrechen(this.raum, sid); this.raum.verstecke?.verlassen(sid); Object.assign(l, { x: D.oben.x, z: D.oben.z, ebene: DACH_EB, anim: 'stehen', hingelegt: false }); l.queue.length = 0; return true; }
    if (was === 'runter' && L) { Object.assign(l, { ebene: 0, anim: 'stehen', hingelegt: false }); l.queue.length = 0; const o = this.frei(L.leiter.fx, L.leiter.fz) ?? { x: L.leiter.fx, z: L.leiter.fz }; l.x = o.x; l.z = o.z; return true; }
    return this.einsteigen(sid);
  }
  flaeche() { return this.welt.gelaende.dach ?? null; }   // begehbares Dach (gemeinsam/safedach.mjs)
  // neben der rechten Tür auf dem Dach (oder am Gerüst oben, wenn dort kein Platz ist)
  tuerDach() { const h = this.h, r = { x: Math.cos(h.w), z: -Math.sin(h.w) }, a = HELI.tuerSeite * 2.2; return { x: h.x + r.x * a, z: h.z + r.z * a }; }
  einsteigen(sid) {
    const h = this.h, l = this.raum.lauf.get(sid); if (!h || !l || h.phase !== 'dach' || h.insassen.has(sid)) return false;
    aktionAbbrechen(this.raum, sid); this.raum.verstecke?.verlassen(sid); this.raum.fahr?.aussteigen(sid, true);
    Object.assign(l, { anBord: true, heli: true, zielt: 0, helfenT: 0, anim: 'stehen', lampe: false, x: h.x, z: h.z, ebene: 0 }); l.queue.length = 0; h.insassen.add(sid);
    if (!l.bot && h.uhr === null) { h.uhr = HELI.abflugS; funk(this, `Adler 1-1: Erster Mann an Bord. Abflug in ${Math.round(HELI.abflugS / 60)} Minuten oder sobald alle drin sind. Ende.`); }
    if (!l.bot) this.botsNachsehen();
    this.sendT = 0; return true;
  }
  // Bots der Bundeswehr steigen mit ein, solange ein Mitspieler an Bord ist (und wieder aus, wenn keiner mehr drin ist)
  botsNachsehen() {
    const h = this.h, L = this.lage(); if (!h || h.phase !== 'dach') return;
    const mensch = [...h.insassen].some(s => !this.raum.lauf.get(s)?.bot);
    for (const [sid, l] of this.raum.lauf) {
      if (!l.bot || !bw(l) || l.unten) continue;
      const bei = h.abhol ? { x: h.x, z: h.z } : { x: L.leiter.fx, z: L.leiter.fz };
      if (mensch && !h.insassen.has(sid) && !l.anBord && l.fz == null && Math.hypot(l.x - bei.x, l.z - bei.z) < 80) this.einsteigen(sid);
      else if (!mensch && h.insassen.has(sid)) this.raus(sid, h.abhol ? this.tuerBoden() : bei);
    }
  }
  // aussteigen bzw. ankommen: frei bei p (sonst ringsum), anBord aus
  raus(sid, p = null, eb = 0) {
    const h = this.h, l = this.raum.lauf.get(sid); h?.insassen.delete(sid); h?.seil.delete(sid); h?.wunsch.delete(sid); if (!l) return;
    l.anBord = false; l.heli = false; l.ebene = eb; l.queue.length = 0;
    if (p) { const o = this.frei(p.x, p.z, eb) ?? p; l.x = o.x; l.z = o.z; }
  }
  // freier Platz bei (x, z) auf Ebene eb (auf dem Dach: nicht im Rumpf, nicht über den Rand)
  frei(x, z, eb = 0) {
    const k = this.welt.kollision, D = this.flaeche(), ok = (px, pz) => !k.blockiert(px, pz, 0.45, eb) && (eb !== DACH_EB || (D && D.auf(px, pz) && Math.hypot(px - D.M.x, pz - D.M.z) < 40));
    for (let r = 0; r <= 8; r += 0.8) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + r, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (ok(px, pz)) return { x: px, z: pz }; if (!r) break; }
    return null;
  }
  tuerBoden() { const h = this.h, r = { x: Math.cos(h.w), z: -Math.sin(h.w) }; return { x: h.x + r.x * HELI.tuerSeite * 2.2, z: h.z + r.z * HELI.tuerSeite * 2.2 }; }   // neben der rechten Tür am Boden
  abseilen(sid) {
    const h = this.h, k = this.welt.kollision, l = this.raum.lauf.get(sid); if (!h || !l || h.seil.has(sid)) return false;
    const s = bahnOrt(h.b, h.s); if (h.phase === 'flug' && (s?.w === null || h.y - this.boden(h.x, h.z) < 8)) { this.raum.clientSenden(sid, 'meldung', 'Jetzt nicht – erst im Reiseflug'); return false; }
    if (Number.isFinite(k.dachAn?.(h.x, h.z)) || !this.frei(h.x, h.z)) { this.raum.clientSenden(sid, 'meldung', 'Hier nicht – unter uns ist ein Dach. Gleich noch einmal versuchen'); return false; }
    h.wunsch.add(sid); if (h.phase === 'flug') { h.phase = 'schweben'; funk(this, 'Adler 1-1: Wir halten, Seil ist draußen – abseilen! Ende.'); }
    this.sendT = 0; return true;
  }

  schritt(dt) {
    const h = this.h; if (!h) return;
    if (!this.krieg) { this.neuStart(); this.raum.broadcast('heli', [0]); return; }
    for (const sid of [...h.insassen]) if (!this.raum.lauf.has(sid)) { h.insassen.delete(sid); h.seil.delete(sid); }
    h.t += dt;
    if (h.phase === 'dach') this.dach(dt);
    else if (h.phase === 'start') { if (h.t >= HELI.startS) this.phase('flug'); }
    else if (h.phase === 'schweben') this.schweben(dt);
    else if (h.phase === 'landen') { if (h.t >= HELI.absitzenS) this.zurueck(); }
    else if (this.folgen(dt)) {   // Ende der Bahn erreicht
      if (h.phase === 'anflug' && h.abhol) { this.phase('dach'); funk(this, `Adler 1-1: Gelandet am Abholpunkt ${h.pkt}. Einsteigen mit E an der Maschine. Abflug, sobald alle drin sind. Ende.`); }
      else if (h.phase === 'anflug') { this.phase('dach'); funk(this, 'Adler 1-1: Auf dem Dach gelandet. Rauf über das Gerüst rechts neben dem Haupteingang, E zum Einsteigen. Ende.'); }   // vertont (client/transportfunk.mjs p_dach)
      else if (h.phase === 'flug') this.landen();
      else if (h.phase === 'rueck') { this.h = null; this.flaeche()?.setzeHeli(null); this.raum.broadcast('heli', [0]); return; }
    }
    for (const sid of h.insassen) { const l = this.raum.lauf.get(sid); l.x = h.x; l.z = h.z; l.queue.length = 0; }   // die Insassen fliegen mit
    this.dachSperre();
    if (this.h) this.gunnerSchritt(dt);
    if ((this.sendT -= dt) <= 0) { this.sendT = SENDEN; this.senden(); }
  }
  // Doorgunner (GUNNER): sucht alle 0,5 s einen Feind (Soldat oder Spieler der Seite N, kein Fahrzeug) auf der Türseite in Reichweite, schießt Feuerstöße mit
  // großer Streuung; Treffer wie das Koax-MG. Die Clients zeichnen Mündung und Leuchtspur am gezeichneten Hubschrauber ('hs' [Einschlag x, y, z cm, Art])
  gunnerSchritt(dt) {
    const h = this.h, g = h.gunner ??= { lade: zufall(this.rnd, GUNNER.pause), stoss: 0, ziel: null, suchT: 0 }, r = this.raum;
    if (!GUNNER.phasen.includes(h.phase) || !r.kolonnen) { g.stoss = 0; return; }
    const tx = Math.cos(h.w), tz = -Math.sin(h.w), m = [h.x + tx * 1.4 * HELI.massstab, h.y + 1.6 * HELI.massstab, h.z + tz * 1.4 * HELI.massstab];   // Tür: Modell +x
    if ((g.suchT -= dt) <= 0) {
      g.suchT = 0.5; let best = null, bd = GUNNER.reich;
      for (const t of r.kolonnen.feinde(SEITE.BW)) {
        if (t.fz) continue;
        const dx = t.x - m[0], dz = t.z - m[2], d = Math.hypot(dx, dz); if (d >= bd || d < 8) continue;
        if (Math.acos(Math.max(-1, Math.min(1, (dx * tx + dz * tz) / d))) > GUNNER.winkel) continue;
        best = t; bd = d;
      }
      g.ziel = best;
    }
    if (g.stoss <= 0) { if (!g.ziel) return; if ((g.lade -= dt) > 0) return; g.stoss = Math.round(zufall(this.rnd, GUNNER.stoss)); g.takt = 0; }
    if ((g.takt -= dt) > 0) return;
    g.takt = GUNNER.takt; g.stoss--; if (g.stoss <= 0) g.lade = zufall(this.rnd, GUNNER.pause);
    const t = g.ziel; if (!t) { g.stoss = 0; return; }
    const ziel = [t.x, this.boden(t.x, t.z) + (t.y ?? 1), t.z]; let d = ziel.map((c, i) => c - m[i]); const L = Math.hypot(...d) || 1; d = d.map(c => c / L);
    const f = GUNNER.fehler; d = d.map(c => c + (this.rnd() - 0.5) * 2 * f); const n = Math.hypot(...d); d = d.map(c => c / n);
    const ziele = []; for (const z of r.zombies.liste.values()) if (!z.tot && (z.ebene ?? 0) === 0 && !(z.soldat && z.seite === SEITE.BW)) ziele.push(z);
    for (const [sid, l] of r.lauf) if (!l.unten && !l.anBord && l.fz == null && (l.ebene ?? 0) === 0 && !bw(l)) ziele.push({ id: SP + sid, x: l.x, z: l.z, hingelegt: !!l.hingelegt, geduckt: !!l.geduckt });
    const b = schussBahn({ m, d, reichweite: GUNNER.reich + 60, kollision: this.welt.kollision, gelaende: this.welt.gelaende, zombies: ziele }), [ix, iy, iz] = b.punkt;
    if (b.art === 'zombie' && String(b.id).startsWith(SP)) r.spielerGetroffen?.(String(b.id).slice(SP.length), GUNNER.voll, false, undefined, 'rumpf', 'Doorgunner NH90 – Volltreffer');
    if (b.art !== 'luft') {
      r.einschlaege?.sprengen(ix - d[0] * 0.4, iz - d[2] * 0.4, { radius: GUNNER.radius, soldat: GUNNER.soldat, spieler: GUNNER.spieler, schont: SEITE.BW }, null, 'Doorgunner NH90 (BW)');
      for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && z.seite !== SEITE.BW && Math.hypot(z.x - ix, z.z - iz) < 15) unterBeschuss(z, 3);
      r.menschen?.schuss(ix, iz, 100); r.zombies.merkeLaerm?.(ix, iz);
    }
    r.broadcast('hs', [cm(ix), cm(iy), cm(iz), ['luft', 'boden', 'haus', 'baum', 'auto', 'zombie'].indexOf(b.art)]);
  }
  phase(p) { this.h.phase = p; this.h.t = 0; this.sendT = 0; }
  // 14.12. steht er auf dem Safehouse-Dach, sperrt sein Rumpf dort (gemeinsam/safedach.mjs); sonst nicht
  dachSperre() { const h = this.h, L = this.lage(), D = this.flaeche(); if (!D) return; D.setzeHeli(h && L && Math.hypot(h.x - L.dach.x, h.z - L.dach.z) < 1 && Math.abs(h.y - L.dach.y) < 0.6 ? h : null); }
  // auf der Bahn weiter: Tempo bis HELI.tempo, vor dem Ende bremsen, senkrecht höchstens HELI.steig; true = am Ende
  folgen(dt) {
    const h = this.h, rest = h.b.lang - h.s, o = bahnOrt(h.b, h.s);
    let soll = Math.min(HELI.tempo, Math.sqrt(2 * HELI.beschl * Math.max(0, rest)) + 1); if (o?.w === null) soll = Math.min(soll, HELI.steig);
    h.v = soll > h.v ? Math.min(soll, h.v + HELI.beschl * dt) : Math.max(soll, h.v - 2 * HELI.beschl * dt);
    h.s = Math.min(h.b.lang, h.s + h.v * dt); const p = bahnOrt(h.b, h.s); h.x = p.x; h.y = p.y; h.z = p.z;
    if (p.w !== null) { let d = p.w - h.w; d = Math.atan2(Math.sin(d), Math.cos(d)); h.w += Math.max(-WENDE * dt, Math.min(WENDE * dt, d)); }
    return h.s >= h.b.lang - 0.05;
  }
  dach(dt) {
    const h = this.h, alle = this.menschen(), drin = alle.filter(([s]) => h.insassen.has(s)).length;
    if (h.uhr !== null) h.uhr -= dt;
    if (drin && (drin >= alle.length || h.uhr <= 0) && h.abhol) {   // vom Abholpunkt aufs Dach des Safehouse
      const D = this.heim(), reise = reiseHoehen(h.x, h.z, D.x, D.z, (x, z) => this.hoch(x, z)), y0 = Math.max(h.y + 14, reise[0].y);
      h.b = bahn([{ x: h.x, y: h.y, z: h.z }, { x: h.x, y: y0, z: h.z }, ...reise.slice(1, -1), { x: D.x, y: Math.max(D.y + 14, reise.at(-1).y), z: D.z }, D]);
      h.s = 0; h.v = 0; h.pkt = 'Safehouse'; this.phase('start');
      funk(this, `Adler 1-1: Abflug! Wir bringen euch zum Safehouse. Flugzeit etwa ${Math.max(1, Math.round(h.b.lang / HELI.tempo / 10) * 10)} Sekunden. Ende.`);
      return;
    }
    if (drin && (drin >= alle.length || h.uhr <= 0)) {
      const L = this.lage(), reise = reiseHoehen(L.dach.x, L.dach.z, h.land.x, h.land.z, (x, z) => this.hoch(x, z));
      const y0 = Math.max(L.dach.y + 14, reise[0].y), y1 = h.land.y + 14;
      h.b = bahn([L.dach, { x: L.dach.x, y: y0, z: L.dach.z }, ...reise.slice(1, -1), { x: h.land.x, y: Math.max(y1, reise.at(-1).y), z: h.land.z }, { x: h.land.x, y: h.land.y, z: h.land.z }]);
      h.s = 0; h.v = 0; this.phase('start');
      funk(this, `Adler 1-1: Abflug! Wir bringen euch zum ${h.pkt}. Flugzeit etwa ${Math.max(1, Math.round(h.b.lang / HELI.tempo / 10) * 10)} Sekunden. Wer früher raus will: E zum Abseilen. Ende.`);
      return;
    }
    if (!drin && h.t > HELI.dachWarten) { funk(this, 'Adler 1-1: Niemand an Bord, wir fliegen zurück. Ende.'); this.zurueck(); }
  }
  schweben(dt) {
    const h = this.h; h.v = Math.max(0, h.v - 8 * dt);
    if (h.v > 0.5) { this.folgenOhneTempo(dt); return; }
    const y0 = this.boden(h.x, h.z), hoehe = Math.max(1, h.y - y0);
    for (const sid of h.wunsch) {   // wer abseilen will, geht ans Seil; mit dem ersten Menschen folgen die Bots im Abstand HELI.seilBot
      if (h.seil.has(sid)) continue;
      h.seil.set(sid, { t: 0, dauer: hoehe / HELI.seilTempo });
      if (!this.raum.lauf.get(sid)?.bot) { let n = 1; for (const b of h.insassen) if (this.raum.lauf.get(b)?.bot && !h.seil.has(b) && !h.wunsch.has(b)) h.seil.set(b, { t: -HELI.seilBot * n++, dauer: hoehe / HELI.seilTempo }); }
    }
    h.wunsch.clear();
    for (const [sid, s] of [...h.seil]) if ((s.t += dt) >= s.dauer) { this.raus(sid, { x: h.x, z: h.z }); }
    if (h.seil.size) { h.pause = 0; return; }
    if ((h.pause += dt) < HELI.seilPause) return;
    h.pause = 0;
    if (![...h.insassen].some(s => !this.raum.lauf.get(s)?.bot)) { funk(this, 'Adler 1-1: Alle draußen, wir drehen ab. Viel Glück! Ende.'); this.zurueck(); }
    else this.phase('flug');
  }
  folgenOhneTempo(dt) { const h = this.h; h.s = Math.min(h.b.lang, h.s + h.v * dt); const p = bahnOrt(h.b, h.s); h.x = p.x; h.y = p.y; h.z = p.z; }
  landen() {
    if (this.h.abhol) return this.ankunftSafehouse();
    const h = this.h, f = { x: Math.sin(h.w), z: Math.cos(h.w) }, r = { x: Math.cos(h.w), z: -Math.sin(h.w) }; let i = 0;
    for (const sid of [...h.insassen]) { const a = 3.5 + (i % 3) * 1.3, b = (Math.floor(i / 3) - 1) * 1.3; this.raus(sid, { x: h.x + r.x * a + f.x * b, z: h.z + r.z * a + f.z * b }); i++; }
    for (const [id, n] of NACHSCHUB) this.raum.boden?.legeHin({ id, n }, h.x + r.x * 6 + (this.rnd() - 0.5) * 2, h.z + r.z * 6 + (this.rnd() - 0.5) * 2, 0);
    funk(this, `Adler 1-1: Gelandet beim ${h.pkt}. Absitzen! Munition und Ausrüstung liegen neben uns – fasst sie und werft den Feind zurück. Ende.`);
    this.phase('landen');
  }
  // Abholung: auf dem Dach des Safehouse gelandet – alle steigen am Fuß des Gerüsts aus
  ankunftSafehouse() {
    const h = this.h, L = this.lage(); let i = 0;
    for (const sid of [...h.insassen]) {   // 14.12. Menschen steigen auf dem Dach aus (hinunter übers Gerüst), Bots stehen gleich unten
      if (!L) { const p = this.tuerBoden(); this.raus(sid, { x: p.x + (i % 3) - 1, z: p.z + Math.floor(i / 3) }); i++; continue; }   // 22.12. ohne Dach: am Boden neben der Maschine
      if (this.flaeche() && !this.raum.lauf.get(sid)?.bot) this.raus(sid, this.tuerDach(), DACH_EB);
      else { this.raus(sid, { x: L.leiter.fx + L.leiter.nx * (1 + (i % 3)), z: L.leiter.fz + L.leiter.nz * (1 + (i % 3)) }); i++; }
    }
    this.abgeholt = (this.abgeholt ?? 0) + 1;
    funk(this, L ? 'Adler 1-1: Am Safehouse gelandet. Absitzen! Runter über das Gerüst. Ende.' : 'Adler 1-1: Am Safehouse gelandet. Absitzen! Ende.');
    this.phase('landen');
  }
  zurueck() {
    const h = this.h; for (const sid of [...h.insassen]) this.raus(sid, { x: h.x, z: h.z });
    const r = { x: -NORDOST.x, z: -NORDOST.z }, y = Math.max(h.y + 12, this.hoch(h.x, h.z) + HELI.reise);
    h.b = bahn([{ x: h.x, y: h.y, z: h.z }, { x: h.x, y, z: h.z }, { x: h.x + r.x * HELI.rueckWeit, y: y + 25, z: h.z + r.z * HELI.rueckWeit }]); h.s = 0; h.v = 0; this.phase('rueck');
  }
  senden() {
    const h = this.h; if (!h) return;
    this.raum.broadcast('heli', [PHASEN.indexOf(h.phase), cm(h.x), cm(h.y), cm(h.z), Math.round(h.w * 1000), cm(h.v), h.uhr === null ? -1 : Math.max(0, Math.ceil(h.uhr)), [...h.insassen], [...h.seil].map(([s, q]) => [s, Math.max(0, Math.min(100, Math.round(100 * q.t / q.dauer)))]), h.pkt ?? '', h.abhol ? 1 : 0]);
  }
  beitritt(client) { if (this.h) { this.sendT = 0; } else client.send('heli', [0]); }
}
