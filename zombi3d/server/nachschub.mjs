// 21.12./22.12. Nachschub (Regeln: gemeinsam/nachschub.mjs), nur im Gefecht. Taste 6 ruft einen Trupp aus 2 Trägern der eigenen Seite (Soldaten des Gegner-Systems,
// server/gegner.mjs trupp, Auftrag „Punkt“): Start hinter der eigenen Linie außer Sicht, geduckt mit Rucksack zum Rufer (server/gegner_ki.mjs), dort ablegen, Rückzug,
// außer Sicht verschwinden. Jeder Träger hat eine Füllung (für einen Spieler); fällt er unterwegs, bleibt seine Füllung als Kiste an seiner Stelle liegen.
// Seite N bekommt alle feindTakt s einen Trupp zu einer Stelle hinter ihrer Linie (abfangen, plündern). Kisten nimmt jede Seite; jede Füllung einmal, dann ist die Kiste leer und weg.
// Server → Client: 'nsp' [[id, x cm, z cm, Drehung mrad, Seite 0 bw | 1 n, Füllungen, 1 = auf die Karte (eigene Seite)], …] bei jeder Änderung und beim Beitritt, 'nss' s bis zum nächsten Ruf.
// Client → Server: 'nsfuellen' id, 'nsruf'.
import { NACHSCHUB as N, TRAEGER_AUS, fehlt, reserveZiel, himmel } from '../gemeinsam/nachschub.mjs';
import { WAFFEN, UNTERLAUF } from '../gemeinsam/waffen.mjs';
import { aktiveWaffe } from './waffen.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { linieAn, frontPunkt, frontLage, frontQuer, SEITE } from '../gemeinsam/front.mjs';
import { zuCm } from '../gemeinsam/regeln.mjs';

const seiteVon = l => l.seite ?? 'bw', FUSSWEGE = new Set(['footway', 'path', 'steps', 'cycleway', 'track']);
export class Nachschub {
  constructor(raum, rnd = Math.random) {
    this.raum = raum; this.wuerfel = rnd;   /* eigener Name: Tests legen allen rnd eine gemeinsame feste Folge unter */  this.nr = 0; this.punkte = []; this.trupps = []; this.neuStart();
    raum.onMessage('nsfuellen', (c, id) => this.fuellen(c.sessionId, id)); raum.onMessage('nsruf', c => this.rufen(c.sessionId));
  }
  get an() { return this.raum.einst.spielart === 'gefecht'; }
  neuStart() {
    for (const a of this.trupps ?? []) for (const q of a.leute) this.raum.zombies?.liste.delete(q.id);
    this.punkte = []; this.trupps = []; this.t = 1; this.zeit = 0; this.feindT = N.feindTakt / 2; this.griff = new Map(); this.sperre = new Map(); this.hinweis = new Map(); this.kanten = null;
  }
  // ---------- Orte ----------
  // Straßenraster (32 m), damit keine Kiste auf der Fahrbahn steht (Gregor: Autos fuhren über den Kampfstand)
  strasse(x, z) {
    if (!this.kanten) { this.kanten = new Map(); for (const s of this.raum.welt.strassen ?? []) { const p = s.p ?? []; if (FUSSWEGE.has(s.t) || !Array.isArray(p) && !p.length) continue; for (let i = 0; i + 3 < p.length; i += 2) { const k = [p[i], p[i + 1], p[i + 2], p[i + 3], (s.b ?? 6) / 2 + 1.8];
      for (let a = Math.floor((Math.min(k[0], k[2]) - 8) / 32); a <= (Math.max(k[0], k[2]) + 8) / 32; a++) for (let b = Math.floor((Math.min(k[1], k[3]) - 8) / 32); b <= (Math.max(k[1], k[3]) + 8) / 32; b++) { const key = a + ',' + b; if (!this.kanten.has(key)) this.kanten.set(key, []); this.kanten.get(key).push(k); } } } }
    return (this.kanten.get(Math.floor(x / 32) + ',' + Math.floor(z / 32)) ?? []).some(([x0, z0, x1, z1, r]) => { const dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - x0 - dx * t, z - z0 - dz * t) < r; });
  }
  frei(x, z, r = 0.7, strasse = true) {
    const w = this.raum.welt, k = w.kollision, g = w.gelaende; if ((k.grenze && !k.grenze.innen(x, z)) || k.blockiert(x, z, r) || (w.innen?.hausAn(x, z) ?? -1) >= 0 || k.erdwerke?.drin?.(x, z) || (strasse && this.strasse(x, z))) return false;
    const h = [[r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => g.terrainAn(x + a, z + b)); return Math.max(...h) - Math.min(...h) < 0.4;   // fast eben: die Kisten sollen nicht schweben
  }
  ort(x, z, von, bis, strasse = true) { if (von <= 0 && this.frei(x, z, 0.7, strasse)) return { x, z }; for (let r = Math.max(0.8, von); r <= bis; r += 0.8) for (let i = 0, a = this.wuerfel() * 6.28; i < 12; i++, a += 0.524) { const p = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r }; if (this.frei(p.x, p.z, 0.7, strasse)) return p; } return null; }
  // Kiste mit `ladung` Füllungen (je Träger eine) nahe x/z; auf der Straße nur, wenn es nicht anders geht (ein Gefallener liegt, wo er liegt)
  kiste(x, z, seite, ladung) {
    const o = this.ort(x, z, 0, 5) ?? this.ort(x, z, 0, 5, false) ?? { x, z };
    const p = { id: ++this.nr, x: o.x, z: o.z, w: this.wuerfel() * 6.28, seite, ladung, bis: this.zeit + N.bleibt, genommen: new Set() };
    this.punkte.push(p); this.senden(); return p;
  }
  // Start eines Trupps: weg m hinter der eigenen Linie, auf Höhe von x/z, frei und nicht im Haus
  startOrt(x, z, seite) {
    const f = this.raum.gegner?.front, k = this.raum.welt.kollision; if (!f) return null;
    const sg = seite === SEITE.BW ? -1 : 1, lage = frontLage(f, { x, z }), quer = frontQuer(f, { x, z });
    for (let v = 0; v < 80; v++) {   // erst weiter hinten, dann (Kartenrand) näher, höchstens bis 50 m
      const d = Math.max(50, N.weg + (v % 2 ? -1 : 1) * Math.floor(v / 2) * 5), o = frontPunkt(f, lage + sg * d, quer + (this.wuerfel() - 0.5) * (30 + v * 2));
      if ((k.grenze && !k.grenze.innen(o.x, o.z)) || k.blockiert(o.x, o.z, 1) || (this.raum.welt.innen?.hausAn(o.x, o.z) ?? -1) >= 0) continue;
      return o;
    }
    return null;
  }
  // ---------- Trupp ----------
  truppSchicken(seite, ziel, sid = null) {
    const r = this.raum, g = r.gegner, start = this.startOrt(ziel.x, ziel.z, seite); if (!g || !start) return null;
    const vor = g.trupps.length, n = g.trupp(g.spieler(seite), 2, 0, false, false, seite, start, ['schuetze', this.wuerfel() < 0.5 ? 'pzabw' : 'schuetze']);
    if (n < 1 || g.trupps.length === vor) return null;
    const t = g.trupps.at(-1); t.punkt = { x: ziel.x, z: ziel.z }; t.nachschub = true;
    const a = { nr: ++this.nr, t, seite, sid, start, ruf: { x: ziel.x, z: ziel.z }, ziel: { x: ziel.x, z: ziel.z }, phase: 'hin', seit: this.zeit, nah: Infinity, nahT: this.zeit, neu: 0, leute: [] };
    for (const z of r.zombies.liste.values()) if (z.trupp === t) { z.traeger = a.nr; z.marsch = a.ziel; z.aus = TRAEGER_AUS; a.leute.push(z); }
    this.trupps.push(a); return a;
  }
  sag(sid, text) { if (sid && this.raum.lauf.has(sid)) this.raum.clientSenden(sid, 'meldung', text); }
  rufen(sid) {
    const l = this.raum.lauf.get(sid), nein = t => { this.sag(sid, t); return false; }; if (!this.an || !l || l.unten) return false;
    if (l.fz != null && this.raum.fahr?.liste[l.fz]?.mun) return this.raum.munLkw?.rufen(sid) ?? false;   // 25.12. im Panzer kommt der Munitions-Lkw (server/munlkw.mjs)
    const bis = this.sperre.get(sid) ?? 0; if (bis > this.zeit) return nein(`Nachschub wieder in ${Math.floor((bis - this.zeit) / 60)}:${String(Math.ceil(bis - this.zeit) % 60).padStart(2, '0')} min`);
    if (this.trupps.some(a => a.sid === sid && a.phase === 'hin')) return nein('Der Nachschub ist schon unterwegs');
    const a = this.truppSchicken(seiteVon(l), { x: l.x, z: l.z }, sid); if (!a) return nein('Kein Weg für einen Nachschub-Trupp');
    this.sperre.set(sid, this.zeit + N.sperre); this.raum.clientSenden(sid, 'nss', N.sperre);
    this.sag(sid, `Nachschub-Trupp kommt: ${a.leute.length} Mann aus dem ${himmel(a.start.x - l.x, a.start.z - l.z)}, etwa ${Math.round(Math.hypot(a.start.x - l.x, a.start.z - l.z) / 10) * 10} m`);
    return true;
  }
  // Angekommen: die Lebenden legen ihre Füllungen zusammen ab und ziehen sich zurück
  ablegen(a, bei) {
    const lebend = a.leute.filter(q => !q.tot && !q.abgelegt); a.phase = 'zurueck'; a.seit = this.zeit; a.t.punkt = { ...a.start }; for (const q of a.leute) q.marsch = a.start;
    if (!lebend.length) return null;
    for (const q of lebend) q.abgelegt = true;
    const d = Math.hypot(a.ziel.x - bei.x, a.ziel.z - bei.z), f = d > 1.6 ? (d - 1.4) / d : 0, p = this.kiste(bei.x + (a.ziel.x - bei.x) * f, bei.z + (a.ziel.z - bei.z) * f, a.seite, lebend.length);
    const l = a.sid && this.raum.lauf.get(a.sid);
    if (l) this.sag(a.sid, `Nachschub ist da: Munition für ${lebend.length === 2 ? 'zwei' : 'einen'} – ${Math.max(1, Math.round(Math.hypot(p.x - l.x, p.z - l.z)))} m im ${himmel(p.x - l.x, p.z - l.z)} (E: auffüllen)`);
    return p;
  }
  // Kein Durchkommen weit weg vom Ziel: ungesehen an einer anderen Stelle neu ansetzen (höchstens 2×); false = geht nicht, dann wird abgelegt
  umsetzen(a, lebend) {
    if (a.neu >= 2 || [...this.raum.lauf.values()].some(p => !p.bot && !p.afkBot && lebend.some(q => Math.hypot(p.x - q.x, p.z - q.z) < N.sicht))) return false;
    const o = this.startOrt(a.ziel.x, a.ziel.z, a.seite); if (!o) return false;
    a.neu++; a.start = o; a.nah = Infinity; a.nahT = this.zeit; for (const [i, q] of lebend.entries()) { q.x = o.x + i * 0.9; q.z = o.z; q.haengtN = 0; q.pf = null; q.fw = null; } return true;
  }
  schrittTrupps() {
    const r = this.raum, Z = r.zombies.liste;
    for (const a of [...this.trupps]) {
      for (const q of a.leute) if (q.tot && !q.abgelegt) {   // gefallen: seine Füllung bleibt an seiner Stelle liegen
        q.abgelegt = true; const p = this.kiste(q.x, q.z, a.seite, 1), l = a.sid && r.lauf.get(a.sid);
        if (l) this.sag(a.sid, `Ein Nachschub-Träger ist gefallen – seine Munition liegt ${Math.round(Math.hypot(p.x - l.x, p.z - l.z))} m im ${himmel(p.x - l.x, p.z - l.z)}`);
      }
      const lebend = a.leute.filter(q => !q.tot && Z.get(q.id) === q);
      if (!lebend.length) { this.trupps.splice(this.trupps.indexOf(a), 1); continue; }
      if (a.phase === 'hin') {
        const l = a.sid && r.lauf.get(a.sid);
        // Ziel ist die Stelle des Rufs; steht der Rufer noch in der Nähe (begleiten m), geht es direkt zu ihm – einem Davonlaufenden rennen sie nicht hinterher
        a.ziel = l && !l.unten && (l.ebene ?? 0) === 0 && l.fz == null && !l.anBord && Math.hypot(l.x - a.ruf.x, l.z - a.ruf.z) < N.begleiten ? { x: l.x, z: l.z } : { ...a.ruf };
        a.t.punkt = { ...a.ziel }; for (const q of lebend) q.marsch = a.ziel;
        const vorn = lebend.reduce((b, q) => { const d = Math.hypot(q.x - a.ziel.x, q.z - a.ziel.z); return d < b.d ? { q, d } : b; }, { q: lebend[0], d: Infinity });
        if (vorn.d < a.nah - 1) { a.nah = vorn.d; a.nahT = this.zeit; }
        const steckt = this.zeit - a.nahT;   // s ohne Fortschritt (Graben, Draht, Mauer um den Rufer)
        if (vorn.d < N.ankunft || this.zeit - a.seit > N.wartet || (steckt > N.steckt[0] && vorn.d < N.nahGenug) || steckt > N.steckt[1] && !this.umsetzen(a, lebend)) this.ablegen(a, vorn.q);
        continue;
      }
      // Rückzug: außer Sicht (kein Spieler näher als sicht m) verschwinden, spätestens nach abzug s
      const fern = lebend.every(q => [...r.lauf.values()].every(p => p.bot || p.afkBot || Math.hypot(p.x - q.x, p.z - q.z) > N.sicht));
      const amStart = lebend.every(q => Math.hypot(q.x - a.start.x, q.z - a.start.z) < 15);
      if ((fern && (amStart || this.zeit - a.seit > 25)) || this.zeit - a.seit > N.abzug) {
        for (const q of lebend) Z.delete(q.id);
        r.gegner.trupps = r.gegner.trupps.filter(t => t !== a.t); this.trupps.splice(this.trupps.indexOf(a), 1);
      }
    }
  }
  // Seite N: alle feindTakt s ein Trupp zu einer Stelle hinter ihrer Linie, auf Höhe eines Spielers der Bundeswehr (dort sieht man ihn kommen)
  feindTrupp() {
    const r = this.raum, f = r.gegner?.front; if (!f) return false;
    const bw = [...r.lauf.values()].filter(l => !l.bot && !l.unten && seiteVon(l) === SEITE.BW); if (!bw.length || this.trupps.some(a => a.seite === SEITE.N && a.phase === 'hin')) return false;
    const l = bw[Math.floor(this.wuerfel() * bw.length)], quer = frontQuer(f, l) + (this.wuerfel() - 0.5) * 80, tief = N.feindTiefe[0] + this.wuerfel() * (N.feindTiefe[1] - N.feindTiefe[0]);
    const o = frontPunkt(f, linieAn(f, quer) + tief, quer), ziel = this.ort(o.x, o.z, 0, 20); if (!ziel) return false;
    return !!this.truppSchicken(SEITE.N, ziel);
  }
  // ---------- Auffüllen ----------
  arten(l) { return [...new Set([...l.w.plaetze.filter(Boolean).map(p => p.art), ...l.inv.plaetze.map(p => p.id)].filter(a => WAFFEN[a]).flatMap(a => (UNTERLAUF[a] ? [a, UNTERLAUF[a]] : [a])))]; }
  fuellen(sid, id) {
    const r = this.raum, l = r.lauf.get(sid), p = this.punkte.find(q => q.id === id); if (!p || !l || l.unten || l.fz != null || l.anBord || l.versteckt || (l.ebene ?? 0) !== 0) return false;
    if (Math.hypot(p.x - l.x, p.z - l.z) > N.reich + 0.6 || (this.griff.get(sid) ?? -1) > this.zeit) return false;
    if (p.dauer) { const bis = p.zuletzt?.get(sid) ?? 0; if (bis > this.zeit) { this.sag(sid, `Hier wieder in ${Math.floor((bis - this.zeit) / 60)}:${String(Math.ceil(bis - this.zeit) % 60).padStart(2, '0')} min`); return false; } }   // 24.12. Kiste eines Stützpunkts (server/vorposten.mjs): bleibt, je Spieler alle p.dauer s
    if (p.genommen.has(sid)) { this.sag(sid, 'Deine Füllung hast du schon – der Rest ist für die anderen'); return false; }
    const dazu = []; let voll = false, geladen = false;
    for (const q of l.w.plaetze.flatMap(p => (p?.werfer ? [p, p.werfer] : [p]))) if (q && WAFFEN[q.art] && q.mag < WAFFEN[q.art].magazin && !(l.w.nachladenT > 0)) { q.mag = WAFFEN[q.art].magazin; geladen = true; }
    for (const [ding, n] of fehlt(this.arten(l), x => l.inv.zaehle(x))) { const im = l.inv.hinzu(ding, n); if (im) dazu.push(`${im} ${GEGENSTAENDE[ding].name}`); if (im < n) voll = true; }
    l.w.aenderung = true; this.griff.set(sid, this.zeit + N.pause); this.hinweis.set(sid, this.zeit + N.hinweis);
    if (!dazu.length && !geladen) { this.sag(sid, voll ? 'Kein Platz im Inventar' : 'Du hast alles – die Kiste bleibt für die anderen'); return true; }
    if (p.dauer) { (p.zuletzt ??= new Map()).set(sid, this.zeit + p.dauer); this.sag(sid, `Aufgefüllt: ${dazu.length ? dazu.join(' · ') : 'Waffen nachgeladen'}${voll ? ' – mehr passt nicht (Rucksack?)' : ''}`); return true; }
    p.genommen.add(sid); p.ladung--; if (p.ladung <= 0) { this.punkte.splice(this.punkte.indexOf(p), 1); } this.senden();
    this.sag(sid, `Aufgefüllt: ${dazu.length ? dazu.join(' · ') : 'Waffen nachgeladen'}${voll ? ' – mehr passt nicht (Rucksack?)' : ''}${p.ladung > 0 ? ' · in der Kiste ist noch eine Füllung' : ' · die Kiste ist leer'}`);
    return true;
  }
  // ---------- Übertragung und Takt ----------
  liste(seite) { return this.punkte.map(p => [p.id, zuCm(p.x), zuCm(p.z), Math.round(p.w * 1000), p.seite === 'n' ? 1 : 0, p.ladung, p.seite === seite ? 1 : 0]); }
  anSpieler(sid, l) { if (!l.bot) { this.raum.clientSenden(sid, 'nsp', this.an ? this.liste(seiteVon(l)) : []); this.raum.clientSenden(sid, 'nss', Math.max(0, Math.ceil((this.sperre.get(sid) ?? 0) - this.zeit))); } }
  senden() { for (const [sid, l] of this.raum.lauf) this.anSpieler(sid, l); }
  naechster(l, sid) { let best = null, bd = Infinity; for (const p of this.punkte) { if (p.genommen.has(sid)) continue; const d = Math.hypot(p.x - l.x, p.z - l.z); if (d < bd) { bd = d; best = p; } } return best && { p: best, d: bd }; }
  // Reserve der Waffe in der Hand unter einem Magazin (Einzellader: letzter Schuss)
  knapp(l) { const q = aktiveWaffe(l), W = q && WAFFEN[q.art]; return !!W && reserveZiel(q.art) > 0 && (l.w.munition[W.munition] ?? 0) < W.magazin * N.knapp; }
  schritt(dt) {
    this.zeit += dt; if (!this.an) { if (this.punkte.length || this.trupps.length) { this.neuStart(); this.senden(); } return; }
    if ((this.t -= dt) > 0) return; this.t = 1;
    this.schrittTrupps();
    if ((this.feindT -= 1) <= 0) { this.feindT = N.feindTakt; this.feindTrupp(); }
    const weg = this.punkte.filter(p => p.bis < this.zeit); if (weg.length) { this.punkte = this.punkte.filter(p => !weg.includes(p)); this.senden(); }
    for (const [sid, l] of this.raum.lauf) {
      if (l.bot || l.afkBot || l.unten || l.fz != null) continue;
      if (l.nsSeite !== seiteVon(l)) { l.nsSeite = seiteVon(l); this.anSpieler(sid, l); }   // Beitritt, Seitenwechsel
      if (!this.knapp(l) || (this.hinweis.get(sid) ?? 0) > this.zeit) continue;
      this.hinweis.set(sid, this.zeit + N.hinweis); const n = this.naechster(l, sid), rufbar = (this.sperre.get(sid) ?? 0) <= this.zeit;
      this.sag(sid, `Munition knapp${n && n.d < 150 ? ` – Kiste ${Math.round(n.d)} m im ${himmel(n.p.x - l.x, n.p.z - l.z)}` : ''}${rufbar ? ' – Taste 6: Nachschub anfordern' : ''}`);
    }
    for (const m of [this.griff, this.sperre, this.hinweis]) for (const sid of m.keys()) if (!this.raum.lauf.has(sid)) m.delete(sid);
  }
}
