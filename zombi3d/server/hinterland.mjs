// 0.97.0 Gregor: „Weiter hinten im Hinterland soll die Feuerwehr löschen, die Polizei die Straßen abriegeln, damit keine Zivilautos ins Kriegsgebiet fahren.“
// Nur Spielart Krieg. (a) Polizeisperren: wo eine Straße die Linie SPERR_VOR m hinter der Front (eigene Seite) quert, steht ein Polizeiwagen quer mit zwei Polizisten
// (der Zivilverkehr meidet alles dahinter: server/verkehr.mjs KAMPF_VOR > SPERR_VOR, die Wagen wenden also vor der Sperre). (b) Feuerwehr: ein Haus hinter der Sperrlinie brennt,
// das Löschfahrzeug (ein Fahrzeug des Fahrsystems) fährt auf den Straßen hin, Feuerwehrleute spritzen, nach 60–120 s ist der Brand aus. Polizisten und Feuerwehrleute sind
// einfache Figuren ohne Kampf (die Darstellung macht client/hinterlandklient.mjs); Granaten können sie töten. Server → Client: 'hint' { s: Sperren, e: Einsatz }.
import { fahrNetz, bahnVon, bahnPunkt, bahnWinkel } from './strassennetz.mjs';
import { jenseits, NORDOST, SEITE } from '../gemeinsam/front.mjs';
import { FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';
import { FZ_BLAULICHT } from './fahrschema.mjs';

export const HINTERLAND = Object.freeze({
  sperrVor: 200,         // m hinter der Linie stehen die Sperren (Gregor: 150–250)
  sperrAbstand: 110,     // m: mindestens so weit auseinander
  sperrMax: 2,           // so viele Polizeiwagen gibt es auf der Karte (zwei)
  brandVon: 260, brandBis: 650, brandNah: 520,   // m hinter der Linie (Brandort), höchstens so weit vom Startplatz
  anfahrt: 320,          // m: so weit vor dem Brand beginnt die Fahrt des Löschfahrzeugs (sichtbar)
  tempo: 9,              // m/s
  erste: [15, 30], pause: [90, 180], loeschen: [60, 120], danach: 20,   // s
  hausWeit: [5, 24],     // m: Brandhaus liegt so weit von der Straße
  tot: 35,               // so viel Splitterschaden tötet einen Polizisten oder Feuerwehrmann
});
// 0.99.62 Gregor: „Polizisten an der Straßensperre stehen dumm rum“ – sie kämpfen nicht, gehen aber in Deckung: Feind (Soldat/Spieler der Gegenseite) oder ein Einschlag
// in der Nähe → geduckt hinter den Polizeiwagen (auf der dem Feind abgewandten Seite, Blick zum Feind); ein feindlicher Panzer nah → sie rennen von ihm weg.
// Nach ruhe s ohne Gefahr gehen sie zurück an ihren Platz. lage: 0 Posten, 1 Deckung, 2 Flucht. Der Server bewegt sie (für Granatentreffer), der Client läuft mit.
export const POLIZEI = Object.freeze({ feind: 55, knall: 45, panzer: 40, ruhe: 25, takt: 0.5, gehen: 3.2, rennen: 5.5, hinter: 2.4, flucht: [28, 20, 12] });
export const FIGUR_POLIZEI = ['rb_polizistin', 'rb_polizistin'], FIGUR_FEUERWEHR = 'rb_feuerwehr';
const cm = v => Math.round(v * 100), mrad = w => Math.round(w * 1000);
const norm = w => { w %= 2 * Math.PI; return w < 0 ? w + 2 * Math.PI : w; };

export class HinterlandSystem {
  constructor(raum, rnd = Math.random) {
    this.raum = raum; this.rnd = rnd; this.zeit = 0; this.sperren = []; this.einsatz = null; this.pause = 0; this.stand = 0;
  }
  get an() { return this.raum.einst.spielart === 'gefecht' && !!this.raum.gegner?.front; }
  get front() { return this.raum.gegner.front; }
  zwischen([a, b]) { return a + this.rnd() * (b - a); }
  frei(x, z, r = 0.45) { const w = this.raum.welt; return !w.kollision.blockiert(x, z, r) && !((w.innen?.hausAn(x, z) ?? -1) >= 0); }

  // ---------- Aufbau ----------
  neuStart() {
    this.abbauen(); this.frontAlt = this.an ? this.front.d : null;
    if (!this.an) { this.senden(); return; }
    this.sperrenBauen();
    this.pause = this.zwischen(HINTERLAND.erste);
    this.senden();
  }
  einstellungenGeaendert() { if ((this.an ? this.front.d : null) !== this.frontAlt) this.neuStart(); }
  // alles zurück: Polizeiwagen und Löschfahrzeug an ihre Parkplätze, Brand aus
  abbauen() {
    const fahr = this.raum.fahr;
    for (const s of this.sperren) if (s.k >= 0) this.heim(fahr.liste[s.k]);
    if (this.einsatz) { if (this.einsatz.wehr >= 0) this.heim(fahr.liste[this.einsatz.wehr]); }
    this.sperren = []; this.einsatz = null;
  }
  heim(f) {
    if (!f) return;
    const a = this.raum.welt.autos[f.k]; f.hinterland = null; f.flags &= ~FZ_BLAULICHT; f.klasse = FAHRKLASSE[f.art] ?? null; f.v = 0; f.lenk = 0;
    if (a) this.raum.fahr.hinstellen(f, a.x, a.z, a.w);
  }
  // Straßenknoten, an denen die Straße die Sperrlinie quert (eigene Seite), nahe dem Startplatz zuerst, mindestens sperrAbstand m auseinander
  kreuzungen() {
    const f = this.front, netz = fahrNetz(this.raum.welt), s = this.raum.welt.start[0], L = -HINTERLAND.sperrVor, aus = [];
    for (const a of netz.knoten) {
      if (a.zufahrt || a.b < 4) continue;
      const ja = jenseits(f, a); if (ja > L || ja < L - 12) continue;
      let ziel = null; for (const j of a.nach.keys()) if (jenseits(f, netz.knoten[j]) > ja) ziel = netz.knoten[j];
      if (ziel) aus.push({ a, ziel, d: Math.hypot(a.x - s.x, a.z - s.z) });
    }
    aus.sort((p, q) => p.d - q.d);
    const wahl = [];
    for (const k of aus) { if (wahl.length >= HINTERLAND.sperrMax) break; if (wahl.every(o => Math.hypot(o.a.x - k.a.x, o.a.z - k.a.z) >= HINTERLAND.sperrAbstand)) wahl.push(k); }
    return wahl;
  }
  sperrenBauen() {
    const fahr = this.raum.fahr, autos = fahr.liste.filter(f => f.art === 'polizei' && f.nr === undefined && !f.platt && !f.insassen.length);
    for (const { a, ziel } of this.kreuzungen()) {
      const f = autos.shift(); if (!f) break;
      const w = Math.atan2(ziel.x - a.x, ziel.z - a.z), quer = norm(w + Math.PI / 2);   // Straßenrichtung (zur Front) / Wagen quer zur Straße
      const sx = Math.cos(w), sz = -Math.sin(w);   // 0.97 Querachse der Straße = Längsachse des quergestellten Wagens (vorher längs der Straße gerechnet: die Polizisten standen im Auto)
      const leute = [];
      for (const q of [-1.6, 1.6]) {   // zwei Polizisten vor dem Wagen (auf der Seite der Front), schauen zum Gegner
        for (const v of [2.7, 3.5, 4.3]) { const x = a.x + Math.sin(w) * v + sx * q, z = a.z + Math.cos(w) * v + sz * q; if (this.frei(x, z)) { leute.push({ x, z, hx: x, hz: z, tx: x, tz: z, lage: 0, blick: Math.atan2(NORDOST.x, NORDOST.z) + (this.rnd() - 0.5) * 0.5, figur: FIGUR_POLIZEI[leute.length % 2], tot: false }); break; } }
      }
      if (!leute.length) continue;
      fahr.hinstellen(f, a.x, a.z, quer); f.klasse = null; f.hinterland = { art: 'sperre' }; f.flags &= ~FZ_BLAULICHT;
      this.sperren.push({ k: f.k, x: a.x, z: a.z, w, leute });
    }
  }

  // ---------- Löscheinsatz ----------
  // Dijkstra über das Fahrnetz: Knotenfolge von a nach b oder null
  weg(netz, von, nach) {
    const dist = new Map([[von.i, 0]]), vor = new Map(), offen = [von.i], fertig = new Set();
    while (offen.length) {
      let bi = 0; for (let i = 1; i < offen.length; i++) if (dist.get(offen[i]) < dist.get(offen[bi])) bi = i;
      const u = offen.splice(bi, 1)[0]; if (fertig.has(u)) continue; fertig.add(u);
      if (u === nach.i) break;
      for (const [v, l] of netz.knoten[u].nach) { const d = dist.get(u) + l; if (d < (dist.get(v) ?? Infinity)) { dist.set(v, d); vor.set(v, u); offen.push(v); } }
    }
    if (!vor.has(nach.i) && von !== nach) return null;
    const pfad = []; for (let u = nach.i; u !== undefined; u = vor.get(u)) pfad.push(netz.knoten[u]);
    return pfad.reverse();
  }
  // Brandort: ein Haus am Straßenrand weit genug hinter der Sperrlinie; liefert { haus: [x, z], strasse: Knoten, pfad }
  brandWaehlen() {
    const f = this.front, netz = fahrNetz(this.raum.welt), s = this.raum.welt.start[0], innen = this.raum.welt.innen; if (!innen) return null;
    const kand = netz.knoten.filter(k => { const j = jenseits(f, k); return !k.zufahrt && j <= -HINTERLAND.brandVon && j >= -HINTERLAND.brandBis && Math.hypot(k.x - s.x, k.z - s.z) < HINTERLAND.brandNah; });
    for (let v = 0; v < 60 && kand.length; v++) {
      const k = kand[Math.floor(this.rnd() * kand.length)], w = this.rnd() * Math.PI * 2;
      for (let d = HINTERLAND.hausWeit[0]; d <= HINTERLAND.hausWeit[1]; d += 1.5) {
        const x = k.x + Math.sin(w) * d, z = k.z + Math.cos(w) * d;
        if ((innen.hausAn(x, z) ?? -1) < 0) continue;
        if (this.raum.welt.kollision.sichtfrei(k.x, k.z, x - Math.sin(w) * 2, z - Math.cos(w) * 2, 0)) { let hx = x, hz = z; for (const t of [3, 2, 1]) if ((innen.hausAn(x + Math.sin(w) * t, z + Math.cos(w) * t) ?? -1) >= 0) { hx = x + Math.sin(w) * t; hz = z + Math.cos(w) * t; break; }   // etwas tiefer ins Haus hinein
          return { haus: [hx, hz], strasse: k }; }
        break;
      }
    }
    return null;
  }
  einsatzStarten() {
    const fahr = this.raum.fahr, netz = fahrNetz(this.raum.welt), ziel = this.brandWaehlen(); if (!ziel) return false;
    const f = fahr.liste.find(g => g.art === 'feuerwehr' && g.nr === undefined && !g.platt && !g.insassen.length && !g.hinterland); if (!f) return false;
    const a = this.raum.welt.autos[f.k], start = netz.knoten.reduce((b, k) => (Math.hypot(k.x - a.x, k.z - a.z) < Math.hypot(b.x - a.x, b.z - a.z) ? k : b), netz.knoten[0]);
    const pfad = this.weg(netz, start, ziel.strasse); if (!pfad || pfad.length < 2) return false;
    // nur die letzten `anfahrt` m der Strecke fahren (das Fahrzeug steht sonst irgendwo weit weg)
    let l = 0, ab = pfad.length - 1; while (ab > 0 && l < HINTERLAND.anfahrt) { l += Math.hypot(pfad[ab].x - pfad[ab - 1].x, pfad[ab].z - pfad[ab - 1].z); ab--; }
    const bahn = bahnVon(pfad.slice(ab).map(k => [k.x, k.z])); if (bahn.lang < 8) return false;
    const [x0, z0] = bahnPunkt(bahn, 0), w0 = bahnWinkel(bahn, 0);
    fahr.hinstellen(f, x0, z0, w0); f.klasse = null; f.flags |= FZ_BLAULICHT; f.v = 0;
    f.hinterland = { art: 'wehr', s: 0 };
    this.einsatz = { id: ++this.stand, phase: 0, haus: ziel.haus, wehr: f.k, bahn, s: 0, leute: [], t: 0, dauer: this.zwischen(HINTERLAND.loeschen), pose: { x: x0, z: z0, w: w0 } };
    return true;
  }
  // Feuerwehrleute am Haus: zwischen Wagen und Haus, schauen zum Haus
  mannschaft(e) {
    const f = e.pose, [hx, hz] = e.haus, d = Math.hypot(hx - f.x, hz - f.z) || 1, ux = (hx - f.x) / d, uz = (hz - f.z) / d, n = 2 + Math.floor(this.rnd() * 2), leute = [];
    for (let i = 0; i < n * 3 && leute.length < n; i++) {
      const vor = 3.5 + (i % 3) * 1.4, q = ((i % 2) ? 1 : -1) * (1 + Math.floor(i / 2) * 0.8), x = f.x + ux * vor - uz * q, z = f.z + uz * vor + ux * q;
      if (this.frei(x, z)) leute.push({ x, z, blick: Math.atan2(hx - x, hz - z), figur: FIGUR_FEUERWEHR, tot: false });
    }
    return leute;
  }
  // Fahrzeug folgt der Bahn (Aufruf aus FahrSystem.schritt statt der Fahrphysik)
  fahre(f) {
    const e = this.einsatz; if (!e || e.wehr !== f.k) { f.v = 0; return; }
    const p = e.pose; f.x = p.x; f.z = p.z; f.w = norm(p.w); f.v = e.phase === 0 ? HINTERLAND.tempo : 0; f.lenk = 0;
  }

  // ---------- Takt ----------
  schritt(dt) {
    if (!this.an) { if (this.sperren.length || this.einsatz) this.neuStart(); return; }
    if (this.frontAlt === undefined || this.frontAlt === null) this.neuStart();   // Raum gleich als Krieg gestartet: beim ersten Takt aufbauen
    this.zeit += dt;
    this.polizei(dt);
    const e = this.einsatz;
    if (!e) { if ((this.pause -= dt) <= 0) { this.pause = this.einsatzStarten() ? this.zwischen(HINTERLAND.pause) : 30; if (this.einsatz) this.senden(); } return; }
    const f = this.raum.fahr.liste[e.wehr];
    if (!f || f.platt) { this.einsatzEnde(); return; }
    e.t += dt;
    if (e.phase === 0) {
      e.s = Math.min(e.bahn.lang, e.s + HINTERLAND.tempo * dt);
      const [x, z] = bahnPunkt(e.bahn, e.s); e.pose = { x, z, w: bahnWinkel(e.bahn, e.s) };
      if (e.s >= e.bahn.lang) { e.phase = 1; e.t = 0; f.v = 0; e.leute = this.mannschaft(e); this.senden(); }
    } else if (e.phase === 1) {
      if (e.t >= e.dauer || !e.leute.some(l => !l.tot)) { e.phase = 2; e.t = 0; f.flags &= ~FZ_BLAULICHT; this.senden(); }
    } else if (e.t >= HINTERLAND.danach) this.einsatzEnde();
  }
  // ---------- Polizei in Deckung ----------
  gefahr(x, z) {
    const r = this.raum; let feind = null, fd = POLIZEI.feind, panzer = null, pd = POLIZEI.panzer;
    for (const q of r.gegner?.soldaten?.(SEITE.N) ?? []) { const d = Math.hypot(q.x - x, q.z - z); if (d < fd) { fd = d; feind = q; } }
    for (const l of r.lauf?.values?.() ?? []) if (l.seite === SEITE.N && !l.tot) { const d = Math.hypot(l.x - x, l.z - z); if (d < fd) { fd = d; feind = l; } }
    for (const p of r.gegner?.panzer?.() ?? []) if (p.seite === SEITE.N) { const d = Math.hypot(p.x - x, p.z - z); if (d < pd) { pd = d; panzer = p; } }
    return { feind, panzer };
  }
  // Ziel hinter dem Wagen: dem Feind abgewandt, seitlich versetzt je Polizist; flüchten: vom Panzer weg, so weit es frei ist
  deckungsPlatz(s, l, i, von) {
    const ux = von.x - s.x, uz = von.z - s.z, d = Math.hypot(ux, uz) || 1, ax = ux / d, az = uz / d, q = i ? 1.1 : -1.1;
    for (const h of [POLIZEI.hinter, POLIZEI.hinter + 0.8, POLIZEI.hinter + 1.6]) { const x = s.x - ax * h - az * q, z = s.z - az * h + ax * q; if (this.frei(x, z)) return [x, z]; }
    return [l.hx, l.hz];
  }
  fluchtPlatz(l, p) {
    const ux = l.x - p.x, uz = l.z - p.z, d = Math.hypot(ux, uz) || 1;
    for (const w of [0, 0.6, -0.6, 1.2, -1.2]) {
      const c = Math.cos(w), sn = Math.sin(w), ax = (ux * c - uz * sn) / d, az = (ux * sn + uz * c) / d;
      for (const m of POLIZEI.flucht) { const x = l.x + ax * m, z = l.z + az * m; if (this.frei(x, z)) return [x, z]; }
    }
    return [l.x, l.z];
  }
  knall(x, z) { for (const s of this.sperren) if (Math.hypot(s.x - x, s.z - z) < POLIZEI.knall) { s.alarm = POLIZEI.ruhe; s.von = { x, z }; } }
  polizei(dt) {
    let geaendert = false;
    for (const s of this.sperren) {
      for (const l of s.leute) if (!l.tot && (l.x !== l.tx || l.z !== l.tz)) {   // laufen
        const dx = l.tx - l.x, dz = l.tz - l.z, d = Math.hypot(dx, dz), v = (l.lage === 2 ? POLIZEI.rennen : POLIZEI.gehen) * dt;
        if (d <= v) { l.x = l.tx; l.z = l.tz; } else { l.x += dx / d * v; l.z += dz / d * v; }
      }
      if ((s.pruefT = (s.pruefT ?? 0) - dt) > 1e-6) continue;
      s.pruefT = POLIZEI.takt;
      const { feind, panzer } = this.gefahr(s.x, s.z);
      if (feind) { s.alarm = POLIZEI.ruhe; s.von = { x: feind.x, z: feind.z }; }
      else if (s.alarm > 0) s.alarm -= POLIZEI.takt;
      s.leute.forEach((l, i) => {
        if (l.tot) return;
        let lage = 0, ziel = [l.hx, l.hz], blick = l.blick;
        if (panzer) { lage = 2; ziel = l.lage === 2 && Math.hypot(l.tx - panzer.x, l.tz - panzer.z) > 15 ? [l.tx, l.tz] : this.fluchtPlatz(l, panzer); blick = Math.atan2(ziel[0] - l.x, ziel[1] - l.z); }
        else if (s.alarm > 0 && s.von) { lage = 1; ziel = l.lage === 1 ? [l.tx, l.tz] : this.deckungsPlatz(s, l, i, s.von); blick = Math.atan2(s.von.x - ziel[0], s.von.z - ziel[1]); }
        else if (l.lage !== 0) blick = Math.atan2(NORDOST.x, NORDOST.z);
        if (lage !== l.lage || Math.abs(ziel[0] - l.tx) > 0.3 || Math.abs(ziel[1] - l.tz) > 0.3 || Math.abs(blick - l.blick) > 0.3) { l.lage = lage; l.tx = ziel[0]; l.tz = ziel[1]; l.blick = blick; geaendert = true; }
      });
    }
    if (geaendert) this.senden();
  }
  einsatzEnde() {
    const e = this.einsatz; if (!e) return;
    this.heim(this.raum.fahr.liste[e.wehr]); this.einsatz = null; this.senden();
  }

  // ---------- Granaten ----------
  // schaden(o) → Schaden an der Figur o (aus EinschlagSystem.sprengen)
  sprengen(schaden) {
    let geaendert = false;
    for (const l of [...this.sperren.flatMap(s => s.leute), ...(this.einsatz?.leute ?? [])]) if (!l.tot && schaden(l) >= HINTERLAND.tot) { l.tot = true; geaendert = true; }
    if (geaendert) this.senden();
  }

  // ---------- Netz ----------
  nachricht() {
    // [x, z, blick, figur, tot] – Polizisten dazu [lage, Ziel x, Ziel z, Heimat x, Heimat z] (Heimat: feste Kennung im Client)
    const leute = ls => ls.map(l => [cm(l.x), cm(l.z), mrad(l.blick), l.figur === FIGUR_FEUERWEHR ? 2 : FIGUR_POLIZEI.indexOf(l.figur), l.tot ? 1 : 0, ...(l.hx !== undefined ? [l.lage, cm(l.tx), cm(l.tz), cm(l.hx), cm(l.hz)] : [])]);
    const e = this.einsatz;
    return { n: this.stand, s: this.sperren.map(s => [s.k, cm(s.x), cm(s.z), mrad(s.w), leute(s.leute)]),
      e: e ? { id: e.id, phase: e.phase, haus: [cm(e.haus[0]), cm(e.haus[1])], wehr: e.wehr, dauer: Math.round(e.dauer), leute: leute(e.leute) } : null };
  }
  senden() { this.raum.broadcast?.('hint', this.nachricht()); }
  beitritt(client) { client.send('hint', this.nachricht()); }
}
