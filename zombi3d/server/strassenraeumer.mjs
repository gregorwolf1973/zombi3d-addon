// 23.12. Gregor: „ein Bergepanzer soll beim Vorrücken der BW Wracks beiseite ziehen/schieben, die im Weg stehen bzw. Straßen blockieren“.
// Bei jedem Vorstoß der Bundeswehr (server/vorruecken.mjs) fährt ein Büffel RAEUM.hinter m hinter dem ersten Panzer her. Liegt auf dessen Bahn ein Wrack, hält der Panzer (K.raeumt),
// der Büffel fährt vorbei und räumt: Panzerwracks hängt er an die Stange und zieht sie von der Fahrbahn (server/schleppen.mjs), alles andere – und was sich nicht ziehen
// lässt – drückt er mit dem Schild schräg an den Rand. Vorher wird der ganze Ablauf durchgerechnet (planen): kein Haus, kein Baum, kein anderes Fahrzeug im Weg. Geht nichts
// oder fällt der Büffel aus, fährt der Panzer wie bisher vorbei oder schiebt selbst (server/kolonne.mjs).
import { SEITE } from '../gemeinsam/front.mjs';
import { fahrzeugFrei, winkelDiff, zaunBruch, moebelBruch } from '../gemeinsam/fahren.mjs';
import { FAHRZEUGE, FAHRKLASSE, WALZBAR } from '../gemeinsam/fahrzeuge.mjs';
import { FZ_BRAND } from './fahrschema.mjs';
import { TEIL, SCHLEPP, PANZERWRACK, bugVor, heckVor, nachziehen } from '../gemeinsam/schleppen.mjs';
import { anhaengen, loesen, trennen } from './schleppen.mjs';
import { abstandZurHuelle } from './fahren.mjs';
import { bahnPunkt, bahnWinkel } from './strassennetz.mjs';
import { gelaendeWeg } from './gelaendeweg.mjs';

export const RAEUM = Object.freeze({
  hinter: 40, weit: 45, halt: 32, luft: 2.5,        // m hinter dem Panzer, m Blick auf der Bahn, ab so vielen m vor dem Wrack hält der Panzer, m so breit muss die Bahn neben ihrer Mitte frei sein
  tempo: 5, rueck: 2, schieben: 1.4, ziehen: 1.8,   // m/s
  dreh: 0.7, kuppeln: 6, frist: 90, rand: 28,       // rad/s auf der Stelle, s Ankuppeln, s je Wrack, m höchstens schieben
});
const BUG = (FAHRZEUGE.bueffel.kv ?? 0) + FAHRZEUGE.bueffel.kl / 2;   // m Wannenmitte → Schild
const flach = o => !!o.platt && !(o.flags & FZ_BRAND) && !!WALZBAR[o.art];   // plattgewalztes Auto: stört niemanden
const istWrack = o => (o.platt || o.wrack) && o.x < 1e5 && !flach(o) && !o.gezogenVon && !(o.eb > 0);
const schwer = o => PANZERWRACK.has(o.art);
// halbe Ausdehnung des Fahrzeugs o in Richtung w
const reicht = (o, w) => { const d = o.w - w; return -Math.cos(d) * (o.kv ?? 0) + Math.abs(Math.cos(d)) * (o.kl ?? o.l) / 2 + Math.abs(Math.sin(d)) * o.b / 2; };

export class StrassenRaeumer {
  constructor(raum) { this.raum = raum; this.neuStart(); }
  neuStart() { for (const J of this.liste ?? []) this.los(J); this.liste = []; }
  los(J) { if (J.v) J.v.raeumt = false; if (J.K) J.K.raeumt = false; if (J.g) { J.g.raeumt = null; J.g.teile = (J.g.teile ?? 0) & ~(TEIL.SCHILD | TEIL.KRAN); } }
  // Meldung über N = an die Spieler der Bundeswehr
  funk(J, text) { this.raum.gegner?.funk?.(`📻 Funk: „${text}“`, SEITE.N, J.g ?? J.v?.fz); }
  halten(J, an) { J.v.raeumt = an; const K = J.v.fz.kolonne?.K ?? J.v.K; if (J.K && J.K !== K) J.K.raeumt = false; J.K = K; if (K) K.raeumt = an; }

  schritt(dt) {
    const r = this.raum, V = r.vorruecken; if (!V || !r.fahr) return;
    if (r.einst.spielart !== 'gefecht') { if (this.liste.length) this.neuStart(); return; }
    for (const v of V.liste) if (v.seite === SEITE.BW && !v.raeumer && this.faehrt(v)) { const K = v.fz.kolonne.K, sp = []; for (let s = 0; s < K.s; s += 2) sp.push(bahnPunkt(K.bahn, s)); v.raeumer = { v, K, g: null, spur: sp, weg: [], phase: 'wartet', aus: new Set(), t: 0, pruefT: 0 }; this.liste.push(v.raeumer); }
    for (const J of [...this.liste]) this.denken(J, dt);
  }
  faehrt(v) { const K = v.fz.kolonne?.K; return !!K?.bahn && !v.fz.platt && this.raum.vorruecken.liste.includes(v) && this.raum.kolonnen.liste.includes(K); }

  denken(J, dt) {
    const r = this.raum, { v, g } = J, lead = v.fz;
    if (J.phase === 'abgegeben') { if (g.x > 1e5 || !g.schema && !g.platt) this.liste.splice(this.liste.indexOf(J), 1); else if (!g.insassen.length) this.verschwinden(J, dt); return; }   // Wrack oder vom Spieler übernommen: aufräumen, wenn niemand mehr hinsieht
    if (g && (g.platt || g.x > 1e5 || g.insassen.length)) {   // zerstört oder von einem Spieler übernommen
      if (g.platt) this.funk(J, 'Der Büffel ist ausgefallen! Wir räumen selbst. Ende.');
      this.los(J); J.phase = 'abgegeben'; return;
    }
    if (!this.faehrt(v)) { if (J.phase !== 'heim') this.heim(J); if (!J.g) this.liste.splice(this.liste.indexOf(J), 1); else this.verschwinden(J, dt); return; }
    const e = J.spur.at(-1); if (!e || Math.hypot(lead.x - e[0], lead.z - e[1]) > 2) { J.spur.push([lead.x, lead.z]); if (J.phase === 'folgt') J.weg.push([lead.x, lead.z]); }
    if (!g) return void this.aufstellen(J, dt);
    J.t += dt;
    const schaden = r.kriegswaffen?.schaden?.get?.(g) ?? 0;
    if (J.o) {
      if (schaden > (J.schaden ?? 0) + 1) return void this.abbruch(J, 'Büffel unter Feuer, zieht sich zurück! Ende.');
      if (J.t > RAEUM.frist) return void this.abbruch(J, null);
      return;
    }
    J.schaden = schaden;
    if ((J.pruefT -= dt) > 0) return; J.pruefT = 0.5;
    if (J.phase === 'einreihen' && J.t > 40) { this.halten(J, false); J.phase = 'folgt'; J.weg = this.spurAb(J); }
    if (v.kontakt !== null) { if (J.phase === 'folgt') this.halten(J, false); return; }   // erst kämpfen, dann räumen
    const h = this.voraus(J); if (!h || h.gap > RAEUM.halt) return;
    const plan = this.planen(J, h.o, h.s); if (!plan) { J.aus.add(h.o); return; }
    Object.assign(J, { o: h.o, plan, weg: plan.hin, phase: 'anfahrt', t: 0, schaden }); this.halten(J, true);
    this.funk(J, 'Wrack voraus! Büffel nach vorn, Straße räumen. Ende.');
  }
  // Büffel an den Anfang der Spur stellen, sobald der Panzer weit genug ist und kein Mensch danebensteht; einer bleibt für den Auftrag „Leopard bergen“ im Vorrat
  aufstellen(J, dt) {
    if ((J.pruefT -= dt) > 0) return; J.pruefT = 1;
    const r = this.raum, S = J.spur, lead = J.v.fz; if (S.length < 12) return;
    const frei = r.fahr.liste.filter(f => f.art === 'bueffel' && f.nr !== undefined && !f.schema && !f.platt); if (frei.length < 2) return;
    for (let i = S.length - 1; i > 0; i--) {
      const [x, z] = S[i - 1], d = Math.hypot(lead.x - x, lead.z - z); if (d < 22) continue; if (d > 90) return;
      const w = Math.atan2(S[i][0] - x, S[i][1] - z), f = frei.at(-1);
      if ([...r.lauf.values()].some(l => Math.hypot(l.x - x, l.z - z) < 12) || !fahrzeugFrei(r.welt.kollision, 'bueffel', f.k, x, z, w, false, 0, true)) continue;
      const g = r.fahr.hinstellen(f, x, z, w); if (!g) return;
      trennen(g); g.klasse = FAHRKLASSE.bueffel; g.raeumt = J; J.g = g; J.phase = 'folgt'; J.weg = S.slice(i).map(p => [...p]); return;
    }
  }
  spurAb(J) { let best = 0, bd = Infinity; J.spur.forEach((p, i) => { const d = Math.hypot(p[0] - J.g.x, p[1] - J.g.z); if (d <= bd) { bd = d; best = i; } }); return J.spur.slice(best + 1).map(p => [...p]); }
  // erstes Wrack, das auf der Bahn des Panzers liegt oder in sie hineinragt
  voraus(J) {
    const lead = J.v.fz, K = lead.kolonne.K, B = K.bahn, vorn = (lead.kl ?? lead.l) / 2, kand = this.raum.fahr.liste.filter(o => istWrack(o) && !J.aus.has(o) && Math.hypot(o.x - lead.x, o.z - lead.z) < RAEUM.weit + 15);
    if (kand.length) for (let d = vorn; d <= RAEUM.weit && K.s + d <= B.lang; d += 1.5) { const [x, z] = bahnPunkt(B, K.s + d); for (const o of kand) if (abstandZurHuelle(o, x, z) < RAEUM.luft) return { o, s: K.s + d, gap: d - vorn }; }
    return null;
  }

  // Ablauf durchrechnen: { art: 'schieben', w, lang, hin } oder { art: 'ziehen', bahn: [[x, z, w] …], hin } oder null
  planen(J, o, s) {
    const g = J.g, welt = this.raum.welt, kol = welt.kollision, B = J.v.fz.kolonne.K.bahn, H = kol.hind?.liste ?? [], a = H[o.k], b = H[g.k], alt = [a?.weg, b?.weg];
    const spur = []; for (let u = Math.max(0, s - 22); u <= Math.min(B.lang, s + 26); u += 1.5) spur.push(bahnPunkt(B, u));
    const raus = p => spur.every(([x, z]) => abstandZurHuelle({ ...o, ...p }, x, z) >= RAEUM.luft), haus = (x, z) => (welt.innen?.hausAn?.(x, z) ?? -1) >= 0;
    const frei = (f, p, steht = false) => !haus(p.x, p.z) && !this.imWrack(f, p.x, p.z, p.w, o) && fahrzeugFrei(kol, f.art, f.k, p.x, p.z, p.w, !steht, 0, steht, 0, f !== g), w0 = bahnWinkel(B, s), plaene = [];
    if (a) a.weg = true; if (b) b.weg = true;   // beide bewegen sich gleich: für die Rechnung aus dem Weg
    try {
      const eng = frei(o, o) ? 0 : 3;   // liegt es schon an einem Pfosten oder Baum: die ersten Meter zählen nicht
      if (schwer(o)) {   // ziehen: Heck des Büffels vor den Bug des Wracks, im Bogen von der Fahrbahn
        const v0 = bugVor(o.art) + SCHLEPP.stange - heckVor('bueffel'), start = { x: o.x + Math.sin(o.w) * v0, z: o.z + Math.cos(o.w) * v0, w: o.w }, vor = { x: start.x + Math.sin(o.w) * 2.5, z: start.z + Math.cos(o.w) * 2.5, w: o.w };
        if (frei(g, start) && frei(g, vor)) for (const sg of [1, -1]) for (const kr of [0.16, 0.1, 0.06, 0]) {
          const zug = { art: 'bueffel', ...start }, last = { art: o.art, x: o.x, z: o.z, w: o.w }, bahn = [[zug.x, zug.z, zug.w]];
          for (let l = 0.5; l <= 40; l += 0.5) {
            if (Math.abs(winkelDiff(o.w, zug.w)) < 1.35) zug.w += sg * kr * 0.5;
            zug.x += Math.sin(zug.w) * 0.5; zug.z += Math.cos(zug.w) * 0.5; Object.assign(last, nachziehen(zug, last, 0.5, false));
            if (!frei(g, zug) || (l > eng && !frei(o, last))) break; bahn.push([zug.x, zug.z, zug.w]);
            if (raus(last) && frei(o, last)) { plaene.push({ art: 'ziehen', wert: l - 100 + (frei(o, last, true) ? 0 : 50), bahn, vor }); break; }
          }
        }
      }
      for (const sg of [1, -1]) for (const al of [0.13, 0.3, 0.55, 0.85, 1.15]) for (const dreh of [0, 0.13]) {   // schieben (Panzerwracks nur, wenn Ziehen nicht geht): schräg nach vorn an den Rand; dreh: rad je m, quer liegende Wracks drehen sich dabei längs zur Straße
        const w = w0 + sg * al, dx = Math.sin(w), dz = Math.cos(w), d0 = winkelDiff(o.w, w0), zu = Math.abs(d0) > Math.PI / 2 ? d0 - Math.sign(d0) * Math.PI : d0; if (dreh && Math.abs(zu) < 0.3) continue;
        const lage = l => { const q = { w: o.w + Math.sign(zu) * Math.min(Math.abs(zu), dreh * l), kl: o.kl, kv: o.kv, l: o.l, b: o.b }; return { x: o.x + dx * l, z: o.z + dz * l, w: q.w, weg: reicht(q, w) + BUG + 0.1 }; };
        const p0 = lage(0), an = { x: o.x - dx * (p0.weg + 2), z: o.z - dz * (p0.weg + 2), w }, bahn = [[p0.x, p0.z, p0.w, p0.weg]]; if (!frei(g, an)) continue;
        for (let l = 0.5; l <= RAEUM.rand; l += 0.5) {
          const p = lage(l); if ((l > eng && !frei(o, p)) || !frei(g, { x: p.x - dx * p.weg, z: p.z - dz * p.weg, w })) break; bahn.push([p.x, p.z, p.w, p.weg]);
          if (raus(p) && frei(o, p)) { plaene.push({ art: 'schieben', wert: l + (frei(o, p, true) ? 0 : 50), w, lang: l, vor: an, bahn }); break; }
        }
      }
    } finally { if (a) a.weg = alt[0]; if (b) b.weg = alt[1]; }
    plaene.sort((p, q) => p.wert - q.wert);
    for (const P of plaene.slice(0, 5)) { P.hin = this.wegZu(g, P.vor); if (P.hin) return P; }
    return null;
  }
  wegZu(g, p) {
    if (Math.hypot(g.x - p.x, g.z - p.z) < 1.5) return [[p.x, p.z]];
    const a = this.raum.welt.kollision.hind?.liste[g.k], alt = a?.weg; if (a) a.weg = true;   // er selbst steht sich nicht im Weg
    const scheiben = [...this.raum.fahr.aktiv].filter(o => istWrack(o) && Math.hypot(o.x - g.x, o.z - g.z) < 90).flatMap(o => { const n = Math.max(1, Math.round((o.kl ?? o.l) / o.b)); return Array.from({ length: n }, (_, i) => { const L = (o.kv ?? 0) + ((i + 0.5) / n - 0.5) * (o.kl ?? o.l); return { x: o.x + Math.sin(o.w) * L, z: o.z + Math.cos(o.w) * L, r: o.b / 2 }; }); });
    let b = null;   // zuerst mit Platz für das ausschwenkende Heck
    for (const breiter of [1.2, 0.6, 0.2]) if ((b = gelaendeWeg(this.raum.welt, 'bueffel', { x: g.x, z: g.z }, { x: p.x, z: p.z }, { scheiben, breiter, nah: 2, zelle: 2, rundum: 45 }))) break;
    if (a) a.weg = alt; if (!b) return null;
    const e = b.p.at(-1), roh = Math.hypot(e[0] - p.x, e[1] - p.z) > 0.3 ? [...b.p, [p.x, p.z]] : b.p, aus = [];   // Punkte alle 0,8 m: er folgt der geprüften Linie genau, statt Kurven zu schneiden
    for (let i = 1; i < roh.length; i++) { const [ax, az] = roh[i - 1], [bx, bz] = roh[i], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 0.8)); for (let t = 1; t <= n; t++) aus.push([ax + (bx - ax) * t / n, az + (bz - az) * t / n]); }
    return aus;
  }

  // ---- Bewegung, je Takt aus server/fahren.mjs (statt der Fahrphysik) ----
  fahre(g, dt) {
    const J = g.raeumt, o = J.o, x0 = g.x, z0 = g.z; g.lenk = 0; this.bewegen(J, g, o, dt);
    if (Math.hypot(g.x - x0, g.z - z0) < 1e-4) return; const r = this.raum, k = r.welt.kollision;   // Bäume, Hecken, Zäune und Straßenmöbel geben nach wie unter jedem Panzer (server/kolonne.mjs fahre)
    for (const f of o && (J.phase === 'ziehen' || (J.phase === 'druecken' && J.l > 0)) ? [g, o] : [g]) { const ux = Math.sin(f.w), uz = Math.cos(f.w), kv = f.kv ?? 0; r.zerst?.walzen(f.x + ux * kv, f.z + uz * kv, ux, uz, (f.kl ?? f.l) / 2, f.b / 2, f.w, null, true); }
    zaunBruch(g, k, true); moebelBruch(g, k);
  }
  bewegen(J, g, o, dt) {
    const P = J.plan;
    switch (J.phase) {
      case 'folgt': {
        const lead = J.v.fz, weit = Math.hypot(lead.x - g.x, lead.z - g.z); if (weit < RAEUM.hinter || !J.weg.length) { g.v = 0; return; }
        this.weiter(J, Math.min(RAEUM.tempo, 1 + (weit - RAEUM.hinter) * 0.5), dt); return;
      }
      case 'anfahrt':
        if (!this.weiter(J, RAEUM.tempo, dt)) return;
        if (!this.drehen(g, P.vor.w, dt)) return;
        if (P.art === 'schieben') { J.phase = 'druecken'; J.l = -2; g.teile = (g.teile ?? 0) | TEIL.SCHILD; } else { J.phase = 'ansetzen'; J.l = 2.5; } return;
      case 'druecken': {   // Schild unten: erst 2 m heran, dann das Wrack vor sich her
        const l = Math.min(P.lang, J.l + RAEUM.schieben * dt), u = Math.max(0, l) / 0.5, i = Math.min(P.bahn.length - 1, Math.floor(u)), A = P.bahn[i], B = P.bahn[Math.min(P.bahn.length - 1, i + 1)], [ox, oz, ow, weg] = A.map((v, n) => v + (B[n] - v) * (u - i));
        const ab = weg + Math.max(0, -l), x = ox - Math.sin(P.w) * ab, z = oz - Math.cos(P.w) * ab; if (this.jemandVor(g, x, z, P.w, o)) { g.v = 0; return; }
        J.laerm = (J.laerm ?? 0) - (l - J.l); J.l = l; Object.assign(g, { x, z, w: P.w, v: RAEUM.schieben });
        if (l > 0) { this.raum.fahr.wrackSchieben(o, ox, oz, ow); if (J.laerm <= 0) { J.laerm = 2.2; this.raum.broadcast?.('fzc', [o.k, 1, Math.round(o.x * 100), Math.round(o.z * 100)]); } }
        if (l >= P.lang - 1e-6) { J.phase = 'zurueck'; J.l = 0; } return;
      }
      case 'zurueck': {   // vom Wrack weg
        const ds = RAEUM.rueck * dt, x = g.x - Math.sin(g.w) * ds, z = g.z - Math.cos(g.w) * ds; g.teile &= ~TEIL.SCHILD; J.l += ds;
        if (J.l > 4 || !fahrzeugFrei(this.raum.welt.kollision, 'bueffel', g.k, x, z, g.w, false)) { g.v = 0; this.fertig(J); return; }
        Object.assign(g, { x, z, v: -RAEUM.rueck }); return;
      }
      case 'ansetzen': {   // rückwärts an den Bug des Wracks, dann ankuppeln
        if (J.l > 0) { const l = Math.max(0, J.l - 1 * dt), [x0, z0, w] = P.bahn[0], x = x0 + Math.sin(w) * l, z = z0 + Math.cos(w) * l; J.l = l; Object.assign(g, { x, z, w, v: -1 }); J.kT = 0; return; }
        g.v = 0; g.teile = (g.teile ?? 0) | TEIL.SCHILD | TEIL.KRAN; if ((J.kT += dt) < RAEUM.kuppeln) return;
        g.teile &= ~(TEIL.SCHILD | TEIL.KRAN); if (!anhaengen(g, o, true)) return void this.abbruch(J, null);
        J.phase = 'ziehen'; J.l = 0; return;
      }
      case 'ziehen': {
        if (g.schlepp !== o) return void this.abbruch(J, null);
        const l = J.l + RAEUM.ziehen * dt, i = Math.min(P.bahn.length - 1, Math.floor(l / 0.5)), n = P.bahn[Math.min(P.bahn.length - 1, i + 1)], q = P.bahn[i], f = Math.min(1, l / 0.5 - i);
        const x = q[0] + (n[0] - q[0]) * f, z = q[1] + (n[1] - q[1]) * f; if (this.jemandVor(g, x, z, q[2], o)) { g.v = 0; return; }
        J.l = l; Object.assign(g, { x, z, w: q[2] + winkelDiff(q[2], n[2]) * f, v: RAEUM.ziehen });
        if (i >= P.bahn.length - 1) { loesen(g); g.sperre = o; J.phase = 'vorziehen'; J.l = 0; } return;
      }
      case 'vorziehen': {   // vom abgehängten Wrack weg, damit er wenden kann
        const ds = RAEUM.rueck * dt, x = g.x + Math.sin(g.w) * ds, z = g.z + Math.cos(g.w) * ds; J.l += ds;
        if (J.l > 4 || !fahrzeugFrei(this.raum.welt.kollision, 'bueffel', g.k, x, z, g.w, false)) { g.v = 0; this.fertig(J); return; }
        Object.assign(g, { x, z, v: RAEUM.rueck }); return;
      }
      case 'einreihen': if (this.weiter(J, RAEUM.tempo, dt)) { this.halten(J, false); J.phase = 'folgt'; J.weg = this.spurAb(J); } return;
      case 'heim': this.weiter(J, RAEUM.tempo, dt); return;
      default: g.v = 0;
    }
  }
  // Wrack ist weg: gleich zum nächsten, sonst hinter den Panzer zurück
  fertig(J) {
    const o = J.o; J.aus.add(o); J.klemmN = 0; J.geraeumt = (J.geraeumt ?? 0) + 1; J.o = J.plan = null; J.t = 0; J.pruefT = 0;
    const h = this.voraus(J), plan = h && h.gap <= RAEUM.weit && J.v.kontakt === null ? this.planen(J, h.o, h.s) : null;
    if (plan) { Object.assign(J, { o: h.o, plan, weg: plan.hin, phase: 'anfahrt' }); return; }
    this.funk(J, 'Straße ist frei. Weiter vorrücken! Ende.'); this.einreihen(J);
  }
  einreihen(J) {
    const lead = J.v.fz, S = J.spur; J.phase = 'einreihen'; J.t = 0; J.weg = null;
    for (let i = S.length - 1; i >= 0 && !J.weg; i--) { const d = Math.hypot(S[i][0] - lead.x, S[i][1] - lead.z); if (d < 14) continue; if (d > 34) break; J.weg = this.wegZu(J.g, { x: S[i][0], z: S[i][1] }); i -= 3; }
    if (!J.weg) { J.phase = 'folgt'; J.weg = []; this.halten(J, false); }   // kein Weg zurück: am Rand stehen bleiben, der Panzer fährt vorbei
  }
  abbruch(J, text) {
    if (J.g.schlepp) loesen(J.g); J.g.teile = (J.g.teile ?? 0) & ~(TEIL.SCHILD | TEIL.KRAN); if (J.o) J.aus.add(J.o);
    J.o = J.plan = null; if (text) this.funk(J, text); this.einreihen(J); this.halten(J, false);
  }
  // Vorstoß vorbei: auf der eigenen Spur zurück, verschwinden erst außer Sicht
  heim(J) { if (J.g?.schlepp) loesen(J.g); this.halten(J, false); if (J.g) { J.g.teile &= ~(TEIL.SCHILD | TEIL.KRAN); J.weg = J.spur.slice().reverse().filter((p, i, l) => i >= l.length - this.spurIndex(J)); } J.o = J.plan = null; J.phase = 'heim'; J.t = 0; }
  spurIndex(J) { let best = 0, bd = Infinity; J.spur.forEach((p, i) => { const d = Math.hypot(p[0] - J.g.x, p[1] - J.g.z); if (d < bd) { bd = d; best = i; } }); return best; }
  verschwinden(J, dt) {
    if ((J.pruefT -= dt) > 0) return; J.pruefT = 1; const r = this.raum, g = J.g;
    if ([...r.lauf.values()].some(l => { if (l.bot) return false; const d = Math.hypot(l.x - g.x, l.z - g.z); return d < 60 || (d < 220 && r.welt.kollision.sichtfrei(l.x, l.z, g.x, g.z, 0)); })) return;
    this.los(J); r.fahr.postenZurueck(f => f === g); this.liste.splice(this.liste.indexOf(J), 1);
  }

  // auf der Stelle auf w drehen (Kettenfahrzeug) → true, wenn es passt
  drehen(g, w, dt) { const d = winkelDiff(g.w, w); g.v = 0; if (Math.abs(d) < 0.02) { g.w = w; return true; } g.w += Math.sign(d) * Math.min(Math.abs(d), RAEUM.dreh * dt); return false; }
  // J.weg abfahren → true am Ende
  weiter(J, tempo, dt) {
    const g = J.g, W = J.weg;
    if (J.rueck > 0) {
      const ds = Math.min(J.rueck, 1.5 * dt); J.rueck -= ds; g.x -= Math.sin(g.w) * ds; g.z -= Math.cos(g.w) * ds; g.v = -1.5;
      if (J.rueck <= 0) { g.v = 0; const e = W.at(-1), n = e && this.wegZu(g, { x: e[0], z: e[1] }); if (n) J.weg = n; } return false;
    }
    while (W.length && Math.hypot(W[0][0] - g.x, W[0][1] - g.z) < 0.6) W.shift(); if (!W.length) { g.v = 0; return true; }
    const [tx, tz] = W[Math.min(W.length - 1, 1)], [nx, nz] = W[0], w = Math.atan2(tx - g.x, tz - g.z), d = winkelDiff(g.w, w); if (Math.abs(d) > 0.6) { this.drehen(g, w, dt); return false; }
    const v = Math.min(tempo, Math.max(0, g.v) + 2 * dt), L = Math.hypot(nx - g.x, nz - g.z), ds = Math.min(L, v * dt * (1 - Math.min(0.6, Math.abs(d)))), x = g.x + (nx - g.x) / L * ds, z = g.z + (nz - g.z) / L * ds;
    if (this.jemandVor(g, x, z, g.w, null)) { g.v = 0; return false; }
    const innen = this.raum.welt.innen, w2 = g.w + Math.sign(d) * Math.min(Math.abs(d), 1.1 * dt);
    if ((this.imWrack(g, x, z, w2) && !this.imWrack(g, g.x, g.z, g.w)) || ((innen?.hausAn?.(x, z) ?? -1) >= 0)) {   // er streift etwas: kurz warten, dann neu suchen
      g.v = 0; if ((J.klemmt = (J.klemmt ?? 0) + dt) > 0.5) { J.klemmt = 0;
        const rx = g.x - Math.sin(g.w) * 2.5, rz = g.z - Math.cos(g.w) * 2.5; if (!this.imWrack(g, rx, rz, g.w) && (J.klemmN = (J.klemmN ?? 0) + 1) < 8) { J.rueck = 2.5; return false; }   // zurücksetzen und neu ansetzen
        const e = W.at(-1), n = this.wegZu(g, { x: e[0], z: e[1] }); if (n) J.weg = n; else if (J.o) this.abbruch(J, null); else if (J.phase === 'einreihen') { J.phase = 'folgt'; J.weg = []; this.halten(J, false); } } return false;
    }
    J.klemmt = 0; Object.assign(g, { x, z, w: g.w + Math.sign(d) * Math.min(Math.abs(d), 1.1 * dt), v }); return false;
  }
  // stünde die Wanne an (x, z, w) in einem Wrack?
  imWrack(g, x, z, w, ausser = null) {   // eigene Prüfung: ausgebrannte Panzer ohne Turm sind für Panzer sonst überfahrbar (weich)
    const F = FAHRZEUGE[g.art], ux = Math.sin(w), uz = Math.cos(w);
    for (const o of this.raum.fahr.aktiv) { if (!istWrack(o) || o === g || o === ausser || Math.abs(o.x - x) > 12 || Math.abs(o.z - z) > 12) continue;
      for (const l of [-0.43, -0.2, 0, 0.2, 0.43]) for (const q of [-0.38, 0, 0.38]) { const L = (F.kv ?? 0) + l * (F.kl ?? F.l), Q = q * F.b; if (abstandZurHuelle(o, x + ux * L + uz * Q, z + uz * L - ux * Q) <= 0) return true; } }
    return false;
  }
  // steht ein Mensch, ein Bot oder ein fahrendes Fahrzeug dicht vor der Wanne an (x, z, w)? Dann warten
  jemandVor(g, x, z, w, ausser) {
    const r = this.raum, q = { ...g, x: x + Math.sin(w) * 0.8, z: z + Math.cos(w) * 0.8, w }, vorn = p => (p.x - g.x) * Math.sin(w) + (p.z - g.z) * Math.cos(w) > 0;
    for (const l of r.lauf.values()) if (l.fz == null && !l.unten && vorn(l) && abstandZurHuelle(q, l.x, l.z) < 0.7) return true;
    for (const f of r.fahr.aktiv) if (f !== g && f !== ausser && f !== g.schlepp && f.x < 1e5 && !f.platt && Math.abs(f.x - x) < 12 && Math.abs(f.z - z) < 12 && vorn(f)) for (const s of [-1, 0, 1]) if (abstandZurHuelle(f, x + Math.sin(w) * (BUG + 0.4) + Math.cos(w) * s * 1.6, z + Math.cos(w) * (BUG + 0.4) - Math.sin(w) * s * 1.6) <= 0) return true;
    return false;
  }
}
