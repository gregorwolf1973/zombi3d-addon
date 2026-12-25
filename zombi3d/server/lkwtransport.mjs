// 13.12. Gregor: „Abwechslung! Mal ein NH90, mal ein LKW.“ – Transport-Unimog vom Safehouse zum Einbruch (Werte: gemeinsam/lkwtransport.mjs LKW).
// Ablauf: Großangriff weit vom Safehouse (server/grossangriff.mjs, im Wechsel mit dem NH90) → 'anflug'… hier 'anfahrt' (aus dem eigenen Hinterland über die Straßen
// vor den Haupteingang) → 'warten' (E an der Heckklappe: aufsitzen; ab dem ersten Mitspieler LKW.abfahrtS s, sofort, wenn alle Lebenden drin sind) → 'fahrt'
// (über die Straßen bis zu einem Knoten LKW.ziel m vor dem Einbruch auf der eigenen Seite) → 'absitzen' (alle hinter dem Heck, Nachschub daneben) → 'rueck' (fährt weg,
// dann zurück in den Vorrat). Wer aufsitzt, hat `anBord` wie im NH90 (unsichtbar, unverwundbar, fährt mit). Das Fahrzeug ist ein gewöhnliches aus dem Vorrat
// (TRANSPORT_NR), der Server setzt seine Lage selbst (server/fahren.mjs ruft fahre(f), wenn f.transport) – fahren kann es kein Spieler (klasse null).
// Client → Server: 'lkw' (E). Server → alle: 'lkw' [Phase, Fahrzeug k, Uhr (s), [Insassen], Pkt]
import { LKW, LKW_PHASEN, TRANSPORT_NR, heckPunkt } from '../gemeinsam/lkwtransport.mjs';
import { SEITE, NORDOST, jenseits } from '../gemeinsam/front.mjs';
import { safeTuer } from '../gemeinsam/hubschrauber.mjs';
import { fahrNetz, naechsterKnoten, bahnVon, bahnPunkt, bahnWinkel } from './strassennetz.mjs';
import { wegeZu } from './kolonne.mjs';
import { gelaendeWeg } from './gelaendeweg.mjs';
import { aktionStarten, aktionAbbrechen } from './aktionen.mjs';
import { funk, NACHSCHUB } from './auftraege.mjs';

const SENDEN = 0.5, RUF = 'Kranich 2';   // s zwischen zwei Meldungen; Rufname des Fahrers
const bw = l => (l.seite ?? SEITE.BW) !== SEITE.N;
const norm = w => Math.atan2(Math.sin(w), Math.cos(w));

export class LkwTransport {
  constructor(raum, rnd = Math.random) {
    this.raum = raum; this.rnd = rnd; this.t = null; this.sendT = 0;
    raum.onMessage('lkw', c => this.taste(c.sessionId));
  }
  neuStart() {
    if (this.t) { for (const sid of this.t.insassen) this.raus(sid); this.parken(); }
    this.t = null; this.sendT = 0;
  }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  get welt() { return this.raum.welt; }
  get f() { return this.t ? this.raum.fahr?.liste[this.t.k] ?? null : null; }
  menschen() { return [...this.raum.lauf].filter(([, l]) => !l.bot && !l.afkBot && !l.verwaist && bw(l) && !l.unten); }
  // Haupteingang des Safehouse (Tür aus haeuser_info.json): Punkt vor der Tür
  tuer() {
    // 22.12. direkt aus der Haustür (vorher über das Gerüst aus safeLage: ohne Haushöhe, z. B. Hangar, gab es keine Abholung)
    const t = safeTuer(this.welt.hausInfo, this.welt.hausStart); return t && { x: t.x + t.nx * 4.25, z: t.z + t.nz * 4.25, nx: t.nx, nz: t.nz };
  }

  // Großangriff bei ziel (Mitte des Einbruchs), pkt = „Pkt 0603“: Lkw schicken; true = er kommt
  rufen(ziel, pkt, { immer = false } = {}) {
    const f0 = this.raum.fahr?.liste.find(g => g.nr === TRANSPORT_NR), T = this.tuer();
    if (!this.krieg || this.t || !f0 || !T || !ziel) return false;
    if (!immer && Math.hypot(ziel.x - T.x, ziel.z - T.z) < LKW.nah) return false;
    const netz = fahrNetz(this.welt), front = this.raum.gegner.front;
    // Abholpunkt vor der Tür (über den Platz, querfeldein vom nächsten Straßenknoten); der Lkw setzt rückwärts heran, die Ladefläche zur Tür
    const vor = { x: T.x + T.nx * 8, z: T.z + T.nz * 8 };
    const abhol = netz.knoten.filter(k => !k.zufahrt && Math.hypot(k.x - vor.x, k.z - vor.z) < 250).sort((p, q) => Math.hypot(p.x - vor.x, p.z - vor.z) - Math.hypot(q.x - vor.x, q.z - vor.z))[0];
    if (!abhol) return false;
    const quer = Math.hypot(abhol.x - vor.x, abhol.z - vor.z) > 6 ? gelaendeWeg(this.welt, LKW.art, { x: abhol.x, z: abhol.z }, vor, { max: 4000 }) : null;
    const zuAbhol = wegeZu(netz, abhol);
    // Start: erreichbarer Knoten etwa LKW.anfahrt m hinter dem Safehouse (vom Feind weg)
    const s0 = { x: abhol.x - NORDOST.x * LKW.anfahrt, z: abhol.z - NORDOST.z * LKW.anfahrt };
    const start = netz.knoten.filter(k => Number.isFinite(zuAbhol.dist[k.i]) && zuAbhol.dist[k.i] > 150 && jenseits(front, k) < -80).sort((a, b) => Math.hypot(a.x - s0.x, a.z - s0.z) - Math.hypot(b.x - s0.x, b.z - s0.z))[0];
    // Ziel: Knoten LKW.ziel m vor dem Einbruch, auf der eigenen Seite, vom Abholpunkt aus erreichbar
    const [a, b] = LKW.ziel, zum = netz.knoten.filter(k => { const d = Math.hypot(k.x - ziel.x, k.z - ziel.z); return d >= a && d <= b && jenseits(front, k) < -50 && Number.isFinite(zuAbhol.dist[k.i]) && !k.zufahrt; });
    if (!start || !zum.length) return false;
    const end = zum.sort((p, q) => jenseits(front, q) - jenseits(front, p))[Math.floor(this.rnd() * Math.min(4, zum.length))];   // unter den vier vordersten (der Linie nächsten)
    const strasseHin = this.punkte(netz, zuAbhol, start), strasseWeg = this.punkte(netz, wegeZu(netz, end), abhol);
    if (!strasseHin || !strasseWeg) return false;
    const teile = [{ bahn: bahnVon(strasseHin), rueck: false }];
    if (quer) teile.push({ bahn: quer, rueck: true });   // rückwärts über den Platz an die Tür
    const fahrt = bahnVon([...(quer ? [...quer.p].reverse() : []), ...strasseWeg]);
    if (teile[0].bahn.lang < 50 || fahrt.lang < 30) return false;
    const p0 = bahnPunkt(teile[0].bahn, 0), w0 = bahnWinkel(teile[0].bahn, 0);
    const f = this.raum.fahr.postenFreigeben(TRANSPORT_NR, p0[0], p0[1], w0, w0); if (!f) return false;
    Object.assign(f, { klasse: null, transport: true, v: 0, lenk: 0 });
    this.t = { k: f.k, phase: 'anfahrt', teile, i: 0, s: 0, v: 0, t: 0, fahrt, uhr: null, insassen: new Set(), ziel, pkt, end: { x: end.x, z: end.z } };
    funk(this, `Hier ${RUF}, Transport-Lkw auf dem Weg zum Safehouse. Wir bringen euch zum ${pkt}. Aufsitzen hinten an der Ladefläche vor dem Haupteingang. Ende.`);
    this.sendT = 0; return true;
  }
  // 13.12. Gregor: „Beim Auftrag ‚Abholpunkt erreichen‘ soll uns der NH90 oder Unimog abholen.“ – umgekehrte Fahrt: vom Safehouse zum Abholpunkt ort,
  // dort aufsitzen (E am Heck), zurück vor den Haupteingang, absitzen (ohne Nachschub). Danach zählt this.abgeholt hoch (server/auftraege.mjs abholen).
  abholen(ort, pkt) {
    const f0 = this.raum.fahr?.liste.find(g => g.nr === TRANSPORT_NR), T = this.tuer();
    if (!this.krieg || this.t || !f0 || !T || !ort) return false;
    const netz = fahrNetz(this.welt), vor = { x: T.x + T.nx * 8, z: T.z + T.nz * 8 }, nah = (p, r, ok = () => true) => netz.knoten.filter(k => !k.zufahrt && ok(k) && Math.hypot(k.x - p.x, k.z - p.z) < r).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    const heim = nah(vor, 250); if (!heim) return false;
    // 22.12. das Straßennetz ist nicht überall verbunden (Königsdorf): nur Knoten, die vom Safehouse aus erreichbar sind; sonst vom Safehouse querfeldein zum Abholpunkt
    const vonHeim = wegeZu(netz, heim), bei = nah(ort, LKW.abholNah, k => Number.isFinite(vonHeim.dist[k.i]));
    const quer = bei ? null : gelaendeWeg(this.welt, LKW.art, { x: heim.x, z: heim.z }, { x: ort.x, z: ort.z }, { max: 60000 }); if (!bei && !quer) return false;
    const zuBei = bei ? wegeZu(netz, bei) : vonHeim, s0 = { x: heim.x - NORDOST.x * 150, z: heim.z - NORDOST.z * 150 };
    const start = netz.knoten.filter(k => Number.isFinite(zuBei.dist[k.i]) && zuBei.dist[k.i] > 150).sort((a, b) => Math.hypot(a.x - s0.x, a.z - s0.z) - Math.hypot(b.x - s0.x, b.z - s0.z))[0];
    const hin = start && this.punkte(netz, bei ? zuBei : vonHeim, start), weg = bei ? this.punkte(netz, vonHeim, bei) : [...quer.p].reverse(); if (!hin || !weg) return false;
    const teile = [{ bahn: bahnVon(quer ? [...hin, ...quer.p.slice(1)] : hin), rueck: false }], fahrt = bahnVon(weg); if (teile[0].bahn.lang < 50 || fahrt.lang < 30) return false;
    const p0 = bahnPunkt(teile[0].bahn, 0), w0 = bahnWinkel(teile[0].bahn, 0);
    const f = this.raum.fahr.postenFreigeben(TRANSPORT_NR, p0[0], p0[1], w0, w0); if (!f) return false;
    Object.assign(f, { klasse: null, transport: true, v: 0, lenk: 0 });
    this.t = { k: f.k, phase: 'anfahrt', teile, i: 0, s: 0, v: 0, t: 0, fahrt, uhr: null, insassen: new Set(), ziel: ort, pkt, end: { x: heim.x, z: heim.z }, abhol: true };
    funk(this, `Hier ${RUF}, Transport-Lkw auf dem Weg zum Abholpunkt ${pkt}. Aufsitzen hinten an der Ladefläche. Ende.`);
    this.sendT = 0; return true;
  }
  // Punkte vom Knoten von über die kürzesten Wege (w = wegeZu(netz, ziel)) bis zum Ziel
  punkte(netz, w, von) {
    if (!Number.isFinite(w.dist[von.i])) return null;
    const pkt = []; for (let i = von.i; i >= 0; i = w.vor[i]) pkt.push([netz.knoten[i].x, netz.knoten[i].z]);
    return pkt.length > 1 ? pkt : null;
  }
  get teil() { const t = this.t; return t?.teile?.[t.i] ?? null; }

  // E: hinten an der Ladefläche aufsitzen (Aktion 'aufsitzen', server/m3.mjs ruft einsteigen); an Bord beim Warten wieder absitzen
  taste(sid) {
    const t = this.t, l = this.raum.lauf.get(sid), f = this.f; if (!t || !l || !f) return false;
    if (t.insassen.has(sid)) { if (t.phase === 'warten') { this.raus(sid, this.hinten()); this.botsNachsehen(); this.sendT = 0; return true; } return false; }
    if (t.phase !== 'warten') { this.raum.clientSenden(sid, 'meldung', t.phase === 'anfahrt' ? 'Der Lkw kommt gleich' : 'Der Lkw ist schon weg'); return false; }
    const h = heckPunkt(f, f.l ?? 5.5, 0.6);
    if (l.unten || l.fz != null || l.anBord || (l.ebene ?? 0) !== 0 || Math.hypot(l.x - h.x, l.z - h.z) > LKW.reich + 0.4) return false;
    return aktionStarten(this.raum, sid, 'aufsitzen', LKW.aufsitzenS, { x: l.x, z: l.z });
  }
  einsteigen(sid) {
    const t = this.t, l = this.raum.lauf.get(sid); if (!t || !l || t.phase !== 'warten' || t.insassen.has(sid)) return false;
    const f = this.f; aktionAbbrechen(this.raum, sid); this.raum.verstecke?.verlassen(sid); this.raum.fahr?.aussteigen(sid, true);
    Object.assign(l, { anBord: true, lkw: true, zielt: 0, helfenT: 0, anim: 'stehen', lampe: false, x: f.x, z: f.z, ebene: 0 }); l.queue.length = 0; t.insassen.add(sid);
    if (!l.bot && t.uhr === null) { t.uhr = LKW.abfahrtS; funk(this, `${RUF}: Erster Mann aufgesessen. Abfahrt in ${Math.round(LKW.abfahrtS / 60)} Minuten oder sobald alle drauf sind. Ende.`); }
    if (!l.bot) this.botsNachsehen();
    this.sendT = 0; return true;
  }
  // Bots der Bundeswehr sitzen mit auf, solange ein Mitspieler drauf ist
  botsNachsehen() {
    const t = this.t, f = this.f; if (!t || !f || t.phase !== 'warten') return;
    const mensch = [...t.insassen].some(s => !this.raum.lauf.get(s)?.bot);
    for (const [sid, l] of this.raum.lauf) {
      if (!l.bot || !bw(l) || l.unten) continue;
      if (mensch && !t.insassen.has(sid) && !l.anBord && l.fz == null && Math.hypot(l.x - f.x, l.z - f.z) < 80) this.einsteigen(sid);
      else if (!mensch && t.insassen.has(sid)) this.raus(sid, this.hinten());
    }
  }
  hinten() { const f = this.f; return f ? heckPunkt(f, f.l ?? 5.5, 1.4) : null; }
  raus(sid, p = null) {
    const t = this.t, l = this.raum.lauf.get(sid); t?.insassen.delete(sid); if (!l) return;
    l.anBord = false; l.lkw = false; l.ebene = 0; l.queue.length = 0;
    if (p) { const o = this.frei(p.x, p.z) ?? p; l.x = o.x; l.z = o.z; }
  }
  frei(x, z) {
    const k = this.welt.kollision;
    for (let r = 0; r <= 8; r += 0.8) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + r, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (!k.blockiert(px, pz, 0.45)) return { x: px, z: pz }; if (!r) break; }
    return null;
  }

  schritt(dt) {
    const t = this.t; if (!t) return; this.dt = dt;
    if (!this.krieg || !this.f) { this.neuStart(); this.raum.broadcast('lkw', [0]); return; }
    if (this.f.platt) {   // zerschossen: alle springen ab, das Wrack bleibt liegen
      for (const sid of [...t.insassen]) { this.raus(sid, this.hinten()); this.raum.spielerGetroffen?.(sid, 15, false, undefined, 'rumpf', 'Transport-Lkw getroffen'); }
      funk(this, `${RUF}: Wir sind getroffen! Alle runter! Ende.`); this.f.transport = false; this.t = null; this.raum.broadcast('lkw', [0]); return;
    }
    for (const sid of [...t.insassen]) if (!this.raum.lauf.has(sid)) t.insassen.delete(sid);
    t.t += dt;
    if (t.phase === 'warten') this.warten(dt);
    else if (t.phase === 'absitzen') { if (t.t >= LKW.absitzenS) this.zurueck(); }
    else if (this.teil && t.s >= this.teil.bahn.lang - 0.05) {
      if (t.i + 1 < t.teile.length) { t.i++; t.s = 0; t.v = 0; }
      else if (t.phase === 'anfahrt') { this.phase('warten'); t.teile = null; funk(this, t.abhol ? `${RUF}: Stehen am Abholpunkt ${t.pkt}. Hinten aufsitzen, E an der Ladefläche. Ende.` : `${RUF}: Stehen vor dem Haupteingang des Safehouse. Hinten aufsitzen, E an der Ladefläche. Ende.`); }
      else if (t.phase === 'fahrt') this.absitzen();
      else if (t.phase === 'rueck') { this.parken(); this.t = null; this.raum.broadcast('lkw', [0]); return; }
    }
    const f = this.f; for (const sid of t.insassen) { const l = this.raum.lauf.get(sid); l.x = f.x; l.z = f.z; l.queue.length = 0; }   // die Aufgesessenen fahren mit
    if ((this.sendT -= dt) <= 0) { this.sendT = SENDEN; this.senden(); }
  }
  phase(p) { this.t.phase = p; this.t.t = 0; this.sendT = 0; }
  // Lage des Fahrzeugs (aus server/fahren.mjs je Takt): auf der Bahn vorwärts, in Kurven langsamer, vor dem Ende bremsen
  fahre(f) {
    const t = this.t, T = this.teil; if (!t || t.k !== f.k || !T) { f.v = 0; f.lenk = 0; return; }
    const dt = this.dt ?? 0.05, b = T.bahn, rest = b.lang - t.s, vmax = T.rueck ? 3 : LKW.tempo;
    const knick = Math.abs(norm(bahnWinkel(b, Math.min(b.lang, t.s + 12)) - bahnWinkel(b, t.s))), kurve = Math.max(3.5, LKW.kurve / Math.max(knick, 1e-3));
    const dreh = Math.abs(norm(bahnWinkel(b, t.s) + (T.rueck ? Math.PI : 0) - f.w)), soll = Math.min(vmax, kurve, Math.sqrt(2 * LKW.brems * Math.max(0, rest)) + 0.3, dreh > 0.5 ? 2 : Infinity, t.qWart || Math.abs((t.q ?? 0) - (t.qZiel ?? 0)) > 0.3 ? LKW.ausweichTempo : Infinity);   // beim Spurwechsel langsamer   // stark gedreht: erst langsam einschwenken
    t.v = soll > t.v ? Math.min(soll, t.v + LKW.beschl * dt) : Math.max(soll, t.v - LKW.brems * 1.5 * dt);
    t.s = Math.min(b.lang, t.s + t.v * dt);
    const dq = this.ausweichen(f, b, t, T, dt);
    const wb = bahnWinkel(b, t.s), [x0, z0] = bahnPunkt(b, t.s), x = x0 + Math.cos(wb) * t.q, z = z0 - Math.sin(wb) * t.q;   // seitlich versetzt (rechts der Bahn = +q)
    const w = wb + (T.rueck ? Math.PI : 0) + (t.v > 0.5 ? Math.atan2(dq, t.v) * (T.rueck ? -1 : 1) : 0), d = norm(w - f.w);
    f.x = x; f.z = z; f.w = norm(f.w + Math.max(-1.2 * dt, Math.min(1.2 * dt, d))); f.v = T.rueck ? -t.v : t.v; f.lenk = Math.max(-0.5, Math.min(0.5, d * 2)) * (T.rueck ? -1 : 1);
  }
  // 13.12. Gregor: „Wenn möglich soll der Unimog Hindernissen ausweichen, damit er nicht direkt durch Panzer und Autos fährt, wenn es nicht geht, dann eben doch durchfahren.“
  // Alle LKW.ausweichTakt s: steht auf den nächsten LKW.ausweichVor m der Spur ein Fahrzeug/Hindernis (Hindernisse ohne ihn selbst), nimmt er die nächste freie
  // Spur LKW.spuren daneben (dort auch keine Häuser, Bäume, Zäune); keine frei → Spur 0, er fährt durch. Ist die Bahn wieder frei, kehrt er zurück. Gibt die Querfahrt (m/s) zurück.
  ausweichen(f, b, t, T, dt) {
    t.q ??= 0; t.qZiel ??= 0;
    if (!T.rueck && (t.qT = (t.qT ?? 0) - dt) <= 0) {
      t.qT = LKW.ausweichTakt; const k = this.raum.welt.kollision, opt = { ohne: f.k };
      const punkt = (d, q) => { const [px, pz] = bahnPunkt(b, t.s + d), w2 = bahnWinkel(b, t.s + d); return [px + Math.cos(w2) * q, pz - Math.sin(w2) * q]; };
      // erstes Hindernis auf der eigenen Spur (Abstand längs) und auf der Spur q; die Nebenspur muss nur bis kurz hinter das Hindernis frei sein
      const erstes = q => { for (let d = -LKW.ausweichHinter; d <= LKW.ausweichVor && t.s + d < b.lang; d += 2) { if (t.s + d < 0) continue; if (k.hind?.trifft(...punkt(d, q), LKW.ausweichR, opt)) return d; } return Infinity; };
      const d0 = erstes(0), bis = Math.min(LKW.ausweichVor, Math.max(d0, 0) + 10);
      const frei = (q, ab) => { for (let d = ab; d <= bis && t.s + d < b.lang; d += 2) { if (t.s + d < 0) continue; if (k.blockiert(...punkt(d, q), LKW.ausweichR, 0, opt)) return false; } return true; };
      // 25.12.: Die Spur muss erst ab LKW.ausweichAnlauf m vor dem Hindernis frei sein (vorher auf ganzer Länge ab dem Heck – stand weiter vorn am Rand etwas, scherte er zu spät
      // aus und streifte das Auto). Ist sie bis dahin belegt, fährt er langsam weiter (qWart) und schert dann aus; auf der Nebenspur bleibt er, solange sie vor ihm frei ist.
      t.qWart = false;
      if (d0 === Infinity) t.qZiel = 0;
      else if (!(t.qZiel && frei(t.qZiel, Math.abs(t.q - t.qZiel) < 0.5 ? 0 : Math.max(0, Math.min(d0 - LKW.ausweichAnlauf, 6))))) {
        const q = LKW.spuren.find(w => frei(w, Math.max(-LKW.ausweichHinter, d0 - LKW.ausweichAnlauf)));
        if (q === undefined) t.qZiel = 0; else if (d0 <= LKW.ausweichAnlauf || frei(q, -LKW.ausweichHinter)) t.qZiel = q; else { t.qZiel = 0; t.qWart = true; }
      }
    }
    if (T.rueck) { t.qZiel = 0; t.qWart = false; }
    const alt = t.q; t.q += Math.max(-LKW.querTempo * dt, Math.min(LKW.querTempo * dt, t.qZiel - t.q)); return dt > 0 ? (t.q - alt) / dt : 0;
  }
  warten(dt) {
    const t = this.t, alle = this.menschen(), drin = alle.filter(([s]) => t.insassen.has(s)).length;
    if (t.uhr !== null) t.uhr -= dt;
    if (drin && (drin >= alle.length || t.uhr <= 0)) {
      t.teile = [{ bahn: t.fahrt, rueck: false }]; t.i = 0; t.s = 0; t.v = 0; this.phase('fahrt');
      if (t.abhol) funk(this, `${RUF}: Abfahrt! Wir bringen euch zurück zum Safehouse. Festhalten. Ende.`); else funk(this, `${RUF}: Abfahrt! Wir bringen euch zum ${t.pkt}, Fahrzeit etwa ${Math.max(1, Math.round(t.fahrt.lang / LKW.tempo / 0.7 / 10) * 10)} Sekunden. Festhalten. Ende.`);
      return;
    }
    if (!drin && t.t > LKW.leerS) { funk(this, `${RUF}: Niemand aufgesessen, wir fahren zurück. Ende.`); this.zurueck(); }
  }
  absitzen() {
    const t = this.t, f = this.f, h = heckPunkt(f, f.l ?? 5.5, 1.5), ux = Math.sin(f.w), uz = Math.cos(f.w), rx = Math.cos(f.w), rz = -Math.sin(f.w); let i = 0;
    for (const sid of [...t.insassen]) { const a = (i % 3 - 1) * 1.3, b = Math.floor(i / 3) * 1.3; this.raus(sid, { x: h.x + rx * a - ux * b, z: h.z + rz * a - uz * b }); i++; }
    if (t.abhol) { this.abgeholt = (this.abgeholt ?? 0) + 1; funk(this, `${RUF}: Wir sind am Safehouse. Absitzen! Ende.`); t.teile = null; this.phase('absitzen'); return; }
    for (const [id, n] of NACHSCHUB) this.raum.boden?.legeHin({ id, n }, h.x + rx * 3 + (this.rnd() - 0.5) * 1.5, h.z + rz * 3 + (this.rnd() - 0.5) * 1.5, 0);
    funk(this, `${RUF}: Wir sind beim ${t.pkt}. Absitzen! Munition und Ausrüstung liegen hinter dem Lkw – fasst sie und werft den Feind zurück. Ende.`);
    t.teile = null; this.phase('absitzen');
  }
  // zurück: über die Straßen LKW.rueck m nach hinten (vom Feind weg), dann in den Vorrat
  zurueck() {
    const t = this.t, f = this.f; for (const sid of [...t.insassen]) this.raus(sid, this.hinten());
    const netz = fahrNetz(this.welt), von = naechsterKnoten(netz, f.x, f.z), z0 = { x: f.x - NORDOST.x * LKW.rueck, z: f.z - NORDOST.z * LKW.rueck };
    const w = von && wegeZu(netz, von), ziel = w && netz.knoten.filter(k => Number.isFinite(w.dist[k.i]) && w.dist[k.i] > 120).sort((a, b) => Math.hypot(a.x - z0.x, a.z - z0.z) - Math.hypot(b.x - z0.x, b.z - z0.z))[0];
    const p = ziel && this.punkte(netz, wegeZu(netz, ziel), von);
    if (!p) { this.parken(); this.t = null; this.raum.broadcast('lkw', [0]); return; }
    t.teile = [{ bahn: bahnVon([[f.x, f.z], ...p]), rueck: false }]; t.i = 0; t.s = 0; t.v = 0; this.phase('rueck');
  }
  parken() { const f = this.f; if (f) { f.transport = false; f.v = 0; this.raum.fahr.postenZurueck(g => g === f); } }
  senden() {
    const t = this.t; if (!t) return;
    this.raum.broadcast('lkw', [LKW_PHASEN.indexOf(t.phase), t.k, t.uhr === null ? -1 : Math.max(0, Math.ceil(t.uhr)), [...t.insassen], t.pkt ?? '', t.abhol ? 1 : 0]);
  }
}
