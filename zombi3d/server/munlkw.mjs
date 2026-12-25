// 25.12. Munitions-Lkw für Panzer der Bundeswehr (Werte: gemeinsam/munlkw.mjs): 'nsruf' (Taste 6) aus einem Fahrzeug mit begrenzter Munition. Ablauf:
// 'anfahrt' (Straße, das letzte Stück querfeldein bis neben das Fahrzeug) → 'laden' (Ladestelle; daneben eine Kiste für die Besatzung) → 'rueck' (denselben Weg zurück, außer Sicht weg).
// Das Fahrzeug kommt aus dem Vorrat (MUNLKW_NR), seine Lage setzt der Server (server/fahren.mjs: f.transport === 'mun'). Fahrweise und Ausweichen wie der Transport-Lkw.
import { MUNLKW as M, MUNLKW_NR } from '../gemeinsam/munlkw.mjs';
import { himmel } from '../gemeinsam/nachschub.mjs';
import { SEITE, jenseits, NORDOST } from '../gemeinsam/front.mjs';
import { fahrNetz, bahnVon, bahnPunkt, bahnWinkel } from './strassennetz.mjs';
import { wegeZu } from './kolonne.mjs';
import { gelaendeWeg, pruefer } from './gelaendeweg.mjs';
import { LkwTransport } from './lkwtransport.mjs';
import { funk } from './auftraege.mjs';

const RUF = 'Maultier', abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), mmss = s => `${Math.floor(s / 60)}:${String(Math.ceil(s) % 60).padStart(2, '0')}`;
export class MunLkw {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.t = null; this.sperre = 0; }
  neuStart() { if (this.t) this.parken(); this.t = null; this.sperre = 0; }
  get welt() { return this.raum.welt; }
  get f() { return this.t ? this.raum.fahr?.liste[this.t.k] ?? null : null; }
  get teil() { const t = this.t; return t?.teile?.[t.i] ?? null; }
  parken() { const f = this.f; if (f) { f.transport = false; f.v = 0; this.raum.fahr.postenZurueck(g => g === f); } }
  // Ladestelle, solange er steht (server/fahrzeugmun.mjs)
  stelle() { const f = this.f; return this.t?.phase === 'laden' && f && !f.platt ? { x: f.x, z: f.z } : null; }
  sag(sid, text) { this.raum.clientSenden(sid, 'meldung', text); }
  rufen(sid) {
    const r = this.raum, l = r.lauf.get(sid), z = l && r.fahr?.liste[l.fz], nein = t => { this.sag(sid, t); return false; }; if (r.einst.spielart !== 'gefecht' || !z?.mun || l.unten) return false;
    if ((l.seite ?? SEITE.BW) !== SEITE.BW) return nein('Den Munitions-Lkw gibt es nur bei der Bundeswehr');
    if (this.t) return nein(this.t.phase === 'laden' ? 'Der Munitions-Lkw steht schon bereit' : this.t.phase === 'rueck' ? 'Der Munitions-Lkw holt gerade neue Munition' : 'Der Munitions-Lkw ist schon unterwegs');
    if (this.sperre > 0) return nein(`Munitions-Lkw wieder in ${mmss(this.sperre)} min`);
    const weg = this.weg(z), f0 = r.fahr.liste.find(g => g.nr === MUNLKW_NR); if (!weg || !f0) return nein('Hierher kommt kein Munitions-Lkw durch');
    const b = weg.teile[0].bahn, p = bahnPunkt(b, 0), w = bahnWinkel(b, 0), f = r.fahr.postenFreigeben(MUNLKW_NR, p[0], p[1], w, w); if (!f) return nein('Hierher kommt kein Munitions-Lkw durch');
    Object.assign(f, { klasse: null, transport: 'mun', v: 0, lenk: 0 }); this.t = { k: f.k, phase: 'anfahrt', teile: weg.teile, punkte: weg.punkte, i: 0, s: 0, v: 0, t: 0, sid, fz: z.k }; this.sperre = M.sperre;
    const lang = weg.teile.reduce((s, q) => s + q.bahn.lang, 0);
    funk(this, `Hier ${RUF}, Munitions-Lkw aus dem ${himmel(p[0] - z.x, p[1] - z.z)}, in etwa ${Math.max(20, Math.round(lang / 8 / 10) * 10)} Sekunden bei euch. Bleibt stehen. Ende.`); return true;
  }
  // Weg: Start auf der eigenen Seite → Straßen → querfeldein bis neben das Fahrzeug z
  weg(z) {
    const netz = fahrNetz(this.welt), front = this.raum.gegner?.front, wer = [...this.raum.lauf.values()].filter(p => !p.bot && !p.afkBot), P = pruefer(this.welt, M.art);
    const nah = netz.knoten.filter(k => abst(k, z) < M.knoten).sort((a, b) => abst(a, z) - abst(b, z)); if (!nah.length) return null;
    // Halteplätze um das Fahrzeug, zuerst die von der Front abgewandten
    const plaetze = []; for (const r of M.neben) for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, x = z.x + Math.sin(a) * r, zz = z.z + Math.cos(a) * r; if (P.frei(x, zz)) plaetze.push({ x, z: zz, wert: Math.sin(a) * NORDOST.x + Math.cos(a) * NORDOST.z }); }
    plaetze.sort((a, b) => a.wert - b.wert); if (!plaetze.length) return null;
    // Straßenpunkte in der Nähe, mindestens 25 m auseinander (die nächsten allein lägen alle auf derselben Straße)
    const bei = []; for (const k of nah) { if (bei.every(q => abst(q, k) >= 25)) bei.push(k); if (bei.length >= 7) break; }
    const wege = bei.map(k => [k, wegeZu(netz, k)]), hier = front ? jenseits(front, z) : 0; let versuch = 0;
    // Start weit hinter der eigenen Linie; gibt das Straßennetz dort nichts her (Königsdorf), näher oder weiter weg, zuletzt nur nicht näher am Feind als das Fahrzeug selbst
    for (const [von, bis, hinter] of [[...M.hinten, -40], [110, 800, -15], [90, 1500, hier + 15]]) for (const [k, w] of wege) {
      const start = netz.knoten.filter(q => w.dist[q.i] >= von && w.dist[q.i] <= bis && (!front || jenseits(front, q) < hinter) && wer.every(p => abst(p, q) > M.frei))
        .sort((p, q) => (front ? jenseits(front, p) - jenseits(front, q) : 0) || w.dist[p.i] - w.dist[q.i])[0]; if (!start) continue;
      const strasse = []; for (let i = start.i; i >= 0; i = w.vor[i]) strasse.push([netz.knoten[i].x, netz.knoten[i].z]);
      for (const o of plaetze.slice(0, 12).filter((q, i) => i % 4 === 0)) {
        if (++versuch > 14) return null; const quer = gelaendeWeg(this.welt, M.art, { x: k.x, z: k.z }, o, { max: 9000 }); if (!quer) continue;
        const punkte = [...strasse, ...quer.p.slice(1)], bahn = bahnVon(punkte); if (bahn.lang > 40) return { punkte, teile: [{ bahn, rueck: false }] };
      }
    }
    return null;
  }
  schritt(dt) {
    this.sperre = Math.max(0, this.sperre - dt); const t = this.t, f = this.f; if (!t) return; this.dt = dt; t.t += dt;
    if (this.raum.einst.spielart !== 'gefecht' || !f) { this.neuStart(); return; }
    if (f.platt) { funk(this, `${RUF}: Der Munitions-Lkw ist zerstört! Ende.`); f.transport = false; this.t = null; return; }
    if (t.phase === 'laden') {
      const z = this.raum.fahr.liste.find(g => g.mun?.ladend && abst(g, f) < 20); if (z) t.lud = true; t.voll = t.lud && !z ? (t.voll ?? 0) + dt : 0;
      if (t.t > M.steht || t.voll > M.fertig) { funk(this, `${RUF}: Wir fahren zurück und laden neu. Viel Erfolg. Ende.`); t.teile = [{ bahn: bahnVon([[f.x, f.z], ...[...t.punkte].reverse().slice(1)]), rueck: false }]; Object.assign(t, { phase: 'rueck', i: 0, s: 0, v: 0, q: 0, qZiel: 0, t: 0 }); }
      return;
    }
    const T = this.teil, am = T && t.s >= T.bahn.lang - 0.05;
    if (t.phase === 'anfahrt') {
      // steht das Fahrzeug nicht mehr da und kommt er ihm unterwegs nah genug, hält er dort
      const z = this.raum.fahr.liste[t.fz], nahDran = z && !z.platt && Math.abs(z.v) < 0.5 && abst(z, f) < M.neben[1] && T.bahn.lang - t.s < 60;
      if (am || nahDran) {
        Object.assign(t, { phase: 'laden', t: 0, teile: null, v: 0 }); f.v = 0; const N = this.raum.nachschub, ux = Math.sin(f.w), uz = Math.cos(f.w); N?.kiste?.(f.x - ux * 4.4, f.z - uz * 4.4, SEITE.BW, 2);
        funk(this, `${RUF}: Munitions-Lkw steht bereit. Bis auf 12 Meter heranfahren und stehen bleiben. Munition für die Besatzung liegt am Heck. Ende.`);
      }
      return;
    }
    if (am || (t.t > 8 && [...this.raum.lauf.values()].every(p => p.bot || p.afkBot || abst(p, f) > M.frei))) { this.parken(); this.t = null; }
  }
  fahre(f) { if (this.t?.teile) LkwTransport.prototype.fahre.call(this, f); else { f.v = 0; f.lenk = 0; } }
  ausweichen(...a) { return LkwTransport.prototype.ausweichen.apply(this, a); }
}
