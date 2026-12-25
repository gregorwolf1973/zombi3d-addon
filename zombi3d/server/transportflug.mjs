// 19.12. Gregor: A400M der Luftwaffe landet einmal pro Runde auf der Wiese (gemeinsam/transportflug.mjs LANDEBAHN), lädt Verstärkung und Nachschub aus
// und startet wieder. Der Feind schießt Fliegerfäuste, der A400M wirft Täuschkörper; Treffer zeigen Rauch, er stürzt nicht ab.
// Lage und Ablauf rechnet gemeinsam/transportflug.mjs flugLage aus der Zeit; der Server schickt nur die Uhr.
// Server → alle: 'a4' ['t', Zehntelsekunden seit Anflugbeginn, Level] · ['pal', Level] (Beitritt: Paletten liegen schon) · ['weg'] (vorbei) · ['neu'] (Neustart: Paletten weg)
//   't' und 'pal' mit der Nummer der Spur (SPUREN), 't' dazu mit der Zeit des Durchstartens (Zehntelsekunden, −1 = nein)
//   · ['an', [Sitzungen an Bord]] (24.12. Einflug: die Spieler kommen selbst mit der ersten Maschine; Client → Server 'a4raus' überspringt)
//   · ['fk', Startpunkt x,y,z cm, Ziel x,y,z cm, Flugzeit ms, Treffer 0/1] (Fliegerfaust; das Geschoss selbst kommt als 'rk' wie alle Raketen)
import { A400, LANDEBAHN, zeitplan, flugLage, rampenFuss, palettenOrte, mass, anMaschine, freieSeite, versetzt, DURCH } from '../gemeinsam/transportflug.mjs';
import { Landebahn, BAHN } from './landebahn.mjs';
import { SEITE, NORDOST, frontQuer, frontPunkt, linieAn } from '../gemeinsam/front.mjs';
import { funk, pkt, PALETTE } from './auftraege.mjs';
import { gelaendeWeg } from './gelaendeweg.mjs';
import { bahnVon } from './strassennetz.mjs';
import { FAHRNAME } from '../gemeinsam/fahrzeuge.mjs';
import { rumpfTrifft } from '../gemeinsam/flugrumpf.mjs';

const SENDEN = 0.5, cm = v => Math.round(v * 100);
// Fliegerfaust: chance je Anflug/Abflug, zeit s im Abschnitt, tempo m/s, reich m, treffer Anteil, abstand m hinter der feindlichen Linie
export const FLIEGERFAUST = { chance: 0.7, anflug: [12, 32], abflug: [3, 18], tempo: 600, reich: 4500, treffer: 0.25, abstand: [120, 320] };
export const RUF = 'Atlas 5-4';
// 24.12. Fracht (LANDEBAHN.fracht): Schrittgeschwindigkeit aus dem Laderaum (m/s), so viel m Bahn ohne Halt trotz Feindsicht, m vor der eigenen Linie als erstes Ziel;
// aussteigen: s nach dem Öffnen, bis die Spieler hinter dem Fahrzeug hinauslaufen
export const FRACHT = { tempo: 3.2, ohneHalt: 70, vorLinie: 30, aussteigen: 11 };
const bw = l => (l.seite ?? SEITE.BW) === SEITE.BW;

export class Transportflug {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.insassen = new Set(); this.pruefung = new Landebahn(this); this.neuStart(); raum.onMessage?.('a4raus', c => this.ueberspringen(c.sessionId)); }
  get Z() { const m = mass(this.bahn); if (this._m !== m) { this._m = m; this._Z = zeitplan(m); } return this._Z; }
  neuStart() {
    for (const sid of [...this.insassen ?? []]) this.raus(sid); this.sprang = new Set(); this.erster = true; this.flugNr = 0; this.rundeT = 0; this.versatz = 0; this.bereit = false; this.pruefT = 0; this.palettenQ = new Set(); this.pruefung.neuStart(); this.rumpf(null);
    const war = this.f; this.f = null; this.warte = A400.ankunft; this.runde = null; this.sendT = 0; if (war || this.paletten) this.raum.broadcast?.('a4', ['neu']); this.paletten = false; this.palettenListe = [];
  }
  get basis() { return this.raum.einst.spielart === 'gefecht' ? LANDEBAHN[this.raum.einst.level] ?? null : null; }
  get bahn() { return versetzt(this.basis, this.versatz); }   // 25.12. Spur dieser Maschine: neben der eigentlichen Bahn, wenn dort ein Wrack liegt (server/landebahn.mjs)
  boden = (x, z) => this.raum.welt.gelaende.terrainAn(x, z);
  lage(t = this.f?.t) { return this.f ? flugLage(t, this.bahn, this.boden, mass(this.bahn), this.f.durch ?? null) : null; }
  uhr() { return ['t', Math.round(this.f.t * 10), this.raum.einst.level, this.versatz, this.f.durch == null ? -1 : Math.round(this.f.durch * 10)]; }
  // 25.12. Rumpf der stehenden Maschine als Hindernis (gemeinsam/flugrumpf.mjs); wer darin steht, tritt zur Seite
  rumpf(l) {
    const k = this.raum.welt?.kollision; if (!k?.setzeFlugzeug) return; k.setzeFlugzeug(l ? { x: l.x, z: l.z, w: l.w, y: l.y, ohne: this.f?.K?.glieder?.[0]?.k ?? -1 } : null); if (!l) return;
    for (const o of [...this.raum.lauf.values(), ...(this.raum.zombies?.liste.values() ?? [])]) if (!o.anBord && !(o.ebene > 0) && !o.tot && o.fz == null && rumpfTrifft(k.flug, o.x, o.z, 0.4)) { const p = this.frei(o.x, o.z); if (p) { o.x = p.x; o.z = p.z; if (o.queue) o.queue.length = 0; } }
  }

  // Testmenü oder Rundentakt: Anflug beginnen; false, wenn kein Level mit Bahn oder schon einer unterwegs ist
  starten(einflug = false) {
    if (!this.basis || this.f) return false; const P = this.pruefung, q = P.waehlen(); this.versatz = q ?? 0; const L = this.bahn;
    if (q === null) P.raeumen(P.imWeg(L), einflug); else if (q && !einflug) funk(this, 'Hier Atlas 5-4. Auf der Landebahn liegt ein Wrack, wir landen daneben. Ende.');
    this.f = { t: 0, ereignis: new Set(), fk: [this.rnd() < FLIEGERFAUST.chance, this.rnd() < FLIEGERFAUST.chance], fkT: [this.zufall(FLIEGERFAUST.anflug), this.zufall(FLIEGERFAUST.abflug)] };
    const h = flugLage(this.Z.oeffnen, L, this.boden);
    this.f.pkt = pkt(this, h); this.f.halt = h; this.f.art = L.fracht?.[this.flugNr++ % L.fracht.length] ?? null; this.f.einflug = einflug; this.erster = false;
    if (einflug) { this.f.fk[0] = false; this.anBord(); funk(this, `Hier ${RUF}, noch eine halbe Minute bis zur Landung beim ${this.f.pkt}. Zuerst rollt der ${FAHRNAME[this.f.art] ?? 'Panzer'} hinaus, dann ihr. Viel Glück. Ende.`); }
    else funk(this, `Hier ${RUF}, A400M im Anflug auf ${L.ort ?? 'die Wiese'} beim ${this.f.pkt}. Wir bringen Verstärkung und Nachschub. Haltet die Bahn frei. Ende.`);
    this.sendT = 0; return true;
  }
  zufall([a, b]) { return a + this.rnd() * (b - a); }
  einmal(name) { if (this.f.ereignis.has(name)) return false; this.f.ereignis.add(name); return true; }

  // 25.12. darf die nächste Maschine kommen? Bei einem Feindpanzer am Halteplatz wartet sie, und der Trupp Luchs räumt ihn weg (server/landebahn.mjs)
  kommen(dt) { if (!this.pruefung.freigabe(dt)) return false; this.bereit = false; this.fluege++; return this.starten(); }
  // Testmenü: sofort (oder sobald der Feindpanzer weg ist)
  rufen() { if (!this.basis) return null; if (this.f) this.rumpf(null); this.f = null; if (this.kommen(0)) return 'fliegt'; this.bereit = true; this.pruefT = 1; return 'wartet'; }

  schritt(dt) {
    if (!this.bahn) return;
    const runde = this.raum.aufgaben?.runde ?? 1, B = this.bahn, M = mass(B);
    if (this.runde !== runde) { this.runde = runde; this.fluege = 0; this.rundeT = 0; this.warte = B.ankunft ?? A400.ankunft; }   // einmal pro Runde (B.fluege: öfter), A400.ankunft s nach ihrem Beginn
    this.rundeT += dt; const P = this.pruefung; P.sprengen(dt);
    if (!this.f) {
      if (this.erster && B.einflug && runde === 1 && this.reisende().length) { this.fluege++; this.starten(true); return; }   // 24.12. Beginn des Gebiets: die Spieler landen selbst mit der ersten Maschine
      if (this.warte > 0 && (this.warte -= dt) <= 0) { this.bereit = true; this.pruefT = 0; }
      if (this.bereit && (this.pruefT -= dt) <= 0) { this.pruefT = 1; this.kommen(1); } return;
    }
    const f = this.f, Z = this.Z; f.t += dt;
    if (f.t >= Z.ende) { this.f = null; this.warte = this.naechster(B); this.raum.broadcast('a4', ['weg']); return; }
    const l = this.lage(); if (!l) { this.f = null; this.fluege--; this.flugNr--; this.warte = BAHN.runde; this.raum.broadcast('a4', ['weg']); return; }   // durchgestartet und außer Sicht: neuer Anflug
    if (f.durch == null && f.t < Z.ausrollen && (f.pruefT = (f.pruefT ?? 0) - dt) <= 0) {
      f.pruefT = 1; const warum = P.anflug(f, Z); if (warum) { f.durch = f.t; f.fk[1] = false; P.wieder++; this.sendT = 0; funk(this, 'Atlas 5-4: Die Bahn ist nicht frei, wir starten durch und kommen noch einmal. Ende.'); }
    }
    if (f.durch != null) { if ((this.sendT -= dt) <= 0) { this.sendT = SENDEN; this.raum.broadcast('a4', this.uhr()); } return; }
    if (f.t >= Z.oeffnen && f.t < Z.wenden && this.einmal('steht')) { P.wieder = 0; f.steht = l; }
    if (f.steht && !f.rumpf && f.t >= Z.oeffnen + 0.6) { f.rumpf = true; this.rumpf(f.steht); }   // nach dem Laden: das Fahrzeug darin zählt nicht
    if (f.t >= Z.schliessen && f.t < Z.wenden && this.einmal('wegfrei')) P.start(Z);
    if (f.steht && f.t >= Z.wenden - 0.2 && !f.los) { f.halteT = (f.halteT ?? 0) + dt; if (P.start(Z).length && f.halteT < 40) f.t = Z.wenden - 0.2; else { f.los = true; this.rumpf(null); } }   // steht noch etwas auf dem Weg zum Start: warten
    if (f.einflug && f.t < Z.ausrollen) this.anBord();   // wer währenddessen dazukommt, sitzt auch drin
    if (f.art && f.t >= Z.oeffnen + 0.5 && this.einmal('laden')) { if (B.vorposten) f.vp = this.raum.vorposten?.zuteilen(l) ?? null; f.K = this.panzerLaden(l, f.art, f.vp); }   // steht im Laderaum, solange das Heck noch zu ist
    if (f.K && f.t >= Z.entladen && this.einmal('panzer')) f.K.tempo = FRACHT.tempo;
    if (f.K && f.K.s > 45 && this.einmal('panzerDraussen')) f.K.tempo = undefined;
    if (this.insassen.size && f.t >= Z.entladen + (f.K ? FRACHT.aussteigen : 2) && this.einmal('raus')) this.alleRaus(l);
    for (let i = 0; i < 4; i++) if (f.t >= Z.entladen + M.soldatenS + i * 4 && this.einmal('soldaten' + i)) { const n = Math.ceil(M.soldaten / 4); if (f.vp) this.raum.vorposten.absetzen(f.vp, rampenFuss(l, A400, 1), i, n); else this.verstaerkung(l, n); if (f.vp && i === 3) this.raum.vorposten.gelandet(f.vp); }   // in vier Gruppen die Rampe herunter
    if (f.t >= Z.entladen + M.palettenS && this.einmal('paletten')) this.nachschub(l);
    if (f.t >= Z.entladen && this.einmal('gelandet')) funk(this, `${RUF}: Gelandet beim ${f.pkt}. Rampe ist unten – ${M.soldaten} Mann Verstärkung und ${A400.paletten} Paletten Munition und Sanitätsmaterial. Ende.`);
    if (f.t >= Z.schliessen && this.einmal('zu')) funk(this, `${RUF}: Rampe zu, wir starten. Viel Glück da unten. Ende.`);
    if (f.fk[0] && f.t >= f.fkT[0] && this.einmal('fk0')) this.fliegerfaust(f.t);
    if (f.fk[1] && f.t >= Z.abflug + f.fkT[1] && this.einmal('fk1')) this.fliegerfaust(f.t);
    if (f.trefferMeldung && f.t >= f.trefferMeldung) { f.trefferMeldung = 0; funk(this, `${RUF}: Treffer am Triebwerk zwei, wir bleiben in der Luft. Ende.`); }
    if ((this.sendT -= dt) <= 0) { this.sendT = SENDEN; this.raum.broadcast('a4', this.uhr()); }
  }
  // s bis zur nächsten Maschine dieser Runde (0 = keine mehr); LANDEBAHN.wellen: feste Zeiten ab Rundenbeginn, mehrere hintereinander
  naechster(B) {
    if (!B.wellen) return this.fluege < (B.fluege ?? 1) ? B.wieder ?? 0 : 0;
    const ab = B.wellen.flatMap(([t, n]) => Array(n).fill(t))[this.fluege]; return ab == null ? 0 : Math.max(B.zwischen ?? 15, ab - this.rundeT);
  }
  beitritt(client) { if (this.insassen.size) client.send('a4', ['an', [...this.insassen]]); if (this.paletten) client.send('a4', ['pal', this.raum.einst.level, [...this.palettenQ]]); if (this.f) client.send('a4', this.uhr()); }

  // 24.12. Einflug: Spieler und Bots der Bundeswehr sitzen in der Maschine (l.anBord wie im NH90: unsichtbar, unverwundbar); ihr Ort ist schon der Halteplatz, damit dort alles geladen ist
  reisende() { return [...this.raum.lauf].filter(([sid, l]) => bw(l) && !l.unten && l.fz == null && !l.anBord && !l.versteckt && !this.sprang.has(sid)); }
  anBord() {
    const neu = this.reisende(), h = this.f.halt; if (!neu.length) return;
    for (const [sid, l] of neu) { Object.assign(l, { anBord: true, zielt: 0, helfenT: 0, anim: 'stehen', lampe: false, x: h.x, z: h.z, ebene: 0 }); l.queue.length = 0; this.insassen.add(sid); }
    this.meldeInsassen();
  }
  meldeInsassen() { this.raum.broadcast('a4', ['an', [...this.insassen]]); }
  raus(sid, p = null) {
    this.insassen.delete(sid); const l = this.raum.lauf.get(sid); if (!l?.anBord) return;
    l.anBord = false; l.ebene = 0; l.queue.length = 0; if (p) { const o = this.frei(p.x, p.z) ?? p; l.x = o.x; l.z = o.z; }
  }
  // zu zweit nebeneinander die Rampe hinunter
  alleRaus(l) { let i = 0; for (const sid of [...this.insassen]) { this.raus(sid, anMaschine(l, A400.rampeEnde - 2 - (i >> 1) * 1.6, i % 2 ? 1 : -1)); i++; } this.meldeInsassen(); }
  // E im Flug: gleich am Safehouse anfangen; ist kein Mensch mehr an Bord, kommen die Bots mit
  ueberspringen(sid) {
    if (!this.insassen.has(sid)) return false; const S = this.raum.welt.start, heim = s => { const l = this.raum.lauf.get(s); this.sprang.add(s); this.raus(s, S?.[(l?.platz ?? 0) % S.length] ?? null); };
    heim(sid); if (![...this.insassen].some(s => this.raum.lauf.get(s) && !this.raum.lauf.get(s).bot)) for (const s of [...this.insassen]) heim(s);
    this.meldeInsassen(); return true;
  }
  frei(x, z) {
    const k = this.raum.welt.kollision; if (!k?.blockiert) return { x, z };
    for (let r = 0; r <= 8; r += 0.8) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + r, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (!k.blockiert(px, pz, 0.45)) return { x: px, z: pz }; if (!r) break; }
    return null;
  }

  // Fracht: ein Panzer steht im Laderaum, Bug zur Rampe, fährt hinaus, auf der Seite, zu der die Maschine nicht wendet, an ihr vorbei und bis kurz vor die eigene Linie.
  // Technik wie der Vorstoß (server/vorruecken.mjs): Kolonne mit einem Glied, danach Einzelfahrzeug mit Feuer und Bewegung
  panzerLaden(l, art, vp = null) {   // vp: Auftrag des Trupps, der Panzer fährt auf seiner Höhe an die Linie
    const r = this.raum, Ko = r.kolonnen, fr = r.gegner?.front; if (!Ko || !fr || !r.fahr) return null;
    const glieder = Ko.gliederFuer([art]); if (!glieder.length) return null;
    const s = freieSeite(l, this.bahn), o = (vor, quer) => anMaschine(l, vor, quer * s), pkte = [[4.5, 0], [-2.5, 0], [-8.5, 0], [-15, 0]].map(([a, q]) => { const p = o(a, q); return [p.x, p.z]; });
    const weiter = (a, b) => gelaendeWeg(r.welt, art, { x: a[0], z: a[1] }, b, { max: 4000 });
    for (const p of [o(-25, 12), o(-14, 30), o(26, 33)]) { const w = weiter(pkte.at(-1), p); pkte.push(...(w ? w.p.slice(1) : [[p.x, p.z]])); }
    const von = pkte.at(-1), q0 = frontQuer(fr, vp ?? { x: von[0], z: von[1] }); let ziel = null;
    for (const dq of [0, 40, -40, 80, -80, 140, -140]) { const z = frontPunkt(fr, linieAn(fr, q0 + dq) - FRACHT.vorLinie, q0 + dq), w = weiter(von, z); if (w && w.lang > 20) { pkte.push(...w.p.slice(1)); ziel = z; break; } }
    const K = Ko.aufBahn(SEITE.BW, bahnVon(pkte), glieder, ziel ?? { x: von[0], z: von[1] });
    return Object.assign(K, { tempo: 0, vorruecken: true, einzel: true, sprungBis: FRACHT.ohneHalt });
  }

  // Verstärkung: ein Trupp BW-Soldaten hinter der Rampe; gegner.trupp gibt ihm das Ziel (nächster Feind)
  verstaerkung(l, n = A400.soldaten) {
    const p = rampenFuss(l, A400, 1), g = this.raum.gegner; if (!g) return 0;
    return g.trupp(g.spieler(SEITE.BW), n, 0, false, false, SEITE.BW, { x: p.x, z: p.z });
  }
  // Nachschub: je Palette einmal PALETTE, nebeneinander hinter der Rampe (die Paletten selbst zeichnet client/a400mklient.mjs an denselben Stellen)
  nachschub(l) {
    const b = this.raum.boden; if (!b) return;
    for (const q of palettenOrte(l, A400.paletten, this.bahn)) for (const [id, n] of PALETTE) b.legeHin({ id, n }, q.x + (this.rnd() - 0.5) * 1.6, q.z + (this.rnd() - 0.5) * 1.6, 0);
    this.paletten = true; this.palettenQ.add(this.versatz); (this.palettenListe ??= []).push(...palettenOrte(l, A400.paletten, this.bahn).map(q => ({ x: q.x, z: q.z })));   // 25.12. dort laden auch Panzer nach (server/fahrzeugmun.mjs)
  }

  // Fliegerfaust von jenseits der Linie auf den A400M: Täuschkörper lenken sie meist ab (Ziel hinter und unter der Maschine), sonst Treffer am Triebwerk
  fliegerfaust(t) {
    const g = this.raum.gegner, fr = g?.front; if (!fr) return;
    const jetzt = this.lage(t); if (!jetzt) return;
    const quer = frontQuer(fr, jetzt) + (this.rnd() - 0.5) * 300, s = frontPunkt(fr, linieAn(fr, quer) + this.zufall(FLIEGERFAUST.abstand), quer);
    const start = { x: s.x, y: this.boden(s.x, s.z) + 1.6, z: s.z };
    let flug = Math.hypot(jetzt.x - start.x, jetzt.y - start.y, jetzt.z - start.z) / FLIEGERFAUST.tempo;
    if (flug * FLIEGERFAUST.tempo > FLIEGERFAUST.reich) return;
    const dort = this.lage(t + flug) ?? jetzt; flug = Math.hypot(dort.x - start.x, dort.y - start.y, dort.z - start.z) / FLIEGERFAUST.tempo;
    const treffer = this.rnd() < FLIEGERFAUST.treffer, sx = Math.sin(dort.w), sz = Math.cos(dort.w);
    const ziel = treffer ? { x: dort.x + Math.cos(dort.w) * 6.8 + sx * 10.9, y: dort.y + 4.7, z: dort.z - Math.sin(dort.w) * 6.8 + sz * 10.9 }   // inneres rechtes Triebwerk (Propeller 1 im Modell)
      : { x: dort.x - sx * 45, y: dort.y - 18, z: dort.z - sz * 45 };   // bei den Täuschkörpern hinter der Maschine
    const ms = Math.round(flug * 1000);
    this.raum.broadcast('rk', [cm(start.x), cm(start.y), cm(start.z), cm(ziel.x), cm(ziel.y), cm(ziel.z), ms, 0]);
    this.raum.broadcast('a4', ['fk', cm(start.x), cm(start.y), cm(start.z), cm(ziel.x), cm(ziel.y), cm(ziel.z), ms, treffer ? 1 : 0]);
    funk(this, `${RUF}: Raketenstart! Täuschkörper raus!`);
    if (treffer) this.f.trefferMeldung = t + flug + 1.5;
  }
}
