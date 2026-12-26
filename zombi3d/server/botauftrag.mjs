// 24.12. Gregor: „Die Bots bleiben beim Auftrag immer stehen und rücken nur vor, wenn ich Q3 drücke.“ Bots kennen jetzt das Auftragsziel und gehen von selbst dorthin.
// Einstellung truppen.botAuftrag: 'aus' (wie früher: server/botvor.mjs), 'mit' (Vorgabe: höchstens ZUG.voraus m vor dem Spieler, bei Feindkontakt ZUG.leine m), 'voraus' (ohne
// ihn bis ans Ziel). Der Befehl „Zum Auftrag“ (b.befehl.art 'auftrag') ist „voraus“ für die angesprochenen Bots. Andere Befehle, „Folgen“ und „Stellung halten“ gehen vor.
// Zug (sys.zuege): Weg vom Spieler zum Ziel, zwei Gruppen springen im Wechsel von Deckung zu Deckung daran entlang – eine sichert, die andere springt. Bei Feindkontakt
// kämpft server/botgefecht.mjs (dort gilt b.zug wie „Vorrücken“), danach geht es nach ZUG.halten s ohne Feind weiter. Am Ziel suchen sie die Gegner des Auftrags und
// halten ringsum; die Schlusshandlung (sprengen, befreien, einsteigen …) bleibt beim Spieler.
import { endziel } from './einsatz.mjs';
import { deckungSuchen } from './gegner_deckung.mjs';
import { erreichbar } from './botvor.mjs';
import { feindBekannt, rufen } from './botlage.mjs';

export const ZUG = {
  takt: 0.5, voraus: 40, leine: 45,                       // s; m vor dem Spieler; m vom Spieler bei Feindkontakt
  sprung: 24, sprungFeind: 12, mind: 6, da: 2.2, hoechstens: 10, ruhe: 1, ruheFeind: 3,   // m je Sprung (vor die andere Gruppe), kürzester Sprung, „angekommen“; s je Sprung, s sichern dazwischen
  neben: 6, deckR: 6, aufholen: 14, vorsprung: 12, marsch: 1.2,                       // m nebeneinander, m Suche nach Deckung, m vor dem Spieler, wenn er überholt hat; m Vorsprung mehr, wenn er schneller als marsch m/s geht
  ring: 8, ringFz: 14, jagd: 60, wehrJagd: 20, wehrAb: 15, zielWeg: 12, abweg: 25, rest: 15, etappe: 30,    // m: Kreis am Ziel, um ein Feindfahrzeug, Gegner des Auftrags so nah am Ziel suchen, bei Halte-Aufträgen, ab so weit vor dem Ziel verteidigen, neuer Weg ab, Spieler so weit neben dem Weg, Weg endet so nah am Ziel, so viel muss eine Etappe bringen
  zurueck: 1.5, zurueckPause: 8, tempo: 0.8,              // s, die der Spieler zurückgeht, bis sie ihm folgen; s Pause danach; m/s
  halten: 4, ueberfall: 6, druck: 6, hinlegen: 5, nachBefehl: 6,    // s nach dem letzten Feind; s nach dem letzten Beschuss; s Deckung bei Dauerfeuer, dann im Wechsel weiter; s Warten bis zum Hinlegen; s nach „Vorrücken“, bis es von selbst weitergeht
};
const STUFE = { aus: 0, mit: 1, voraus: 2 };
const ab = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const tx = (b, de, en) => (b?.en ? en : de);
const imHaus = (raum, o) => (raum.welt.innen?.hausAn(o.x, o.z) ?? -1);
const zielHaus = (raum, Z) => Z.a?.d?.H?.k ?? (Z.ziel ? imHaus(raum, Z.ziel) : -1);   // Hallen: der Ort ist das Tor, es zählt die Halle
export const botAuftragStufe = raum => (raum.einst.spielart === 'gefecht' ? STUFE[raum.einst.truppen?.botAuftrag ?? 'mit'] ?? 1 : 0);

// offene Aufträge mit Ort (ohne die in der Tiefgarage) und ein laufender Einbruch: [{ id, ort: {x, z}, a }]
export function auftragsZiele(raum) {
  const E = raum.grossangriff?.eintrag?.() ?? null, V = raum.einsatz?.endkampf ? endziel(raum)?.botZiel() ?? null : null;   // LVL3/4: zum Frachter bzw. zur Raketenstellung
  return [...(V ? [{ id: 'endziel', ort: V, a: null }] : []), ...(raum.aufgaben?.offene?.() ?? []).filter(a => a.ort && !a.ort.e).map(a => ({ id: a.id, ort: a.ort, a })), ...(E ? [{ id: 'einbruch', ort: { x: E.ort[0], z: E.ort[1] }, a: null }] : [])];
}
// Konvoi, Leopard bergen: beim Spieler bleiben, sobald er dort ist. Halten, Schützen, Drohnenschwarm: am Ziel verteidigen, nicht den Angreifern entgegen
const begleiten = Z => !!(Z.a?.d?.K || Z.a?.d?.leo);
const halteAuftrag = Z => { const d = Z.a?.d; return !!d && (d.soll != null || d.phase === 'halten' || d.phase === 'lkw' || 'sky' in d); };
// lebende Gegner des Auftrags: Besatzung, Wachen, Angriffstrupps, Stellungen, Einbruch
export function auftragsGegner(raum, Z) {
  const d = Z.a?.d, T = new Set();
  if (Z.id === 'endziel') for (const t of endziel(raum)?.trupps ?? []) T.add(t);
  if (Z.id === 'einbruch') for (const s of raum.grossangriff?.lauf?.stellen ?? []) for (const t of s.trupps ?? []) T.add(t);
  if (d) for (const t of [d.H?.trupp, d.wache, d.wachen, d.trupp, ...(d.trupps ?? []), ...(d.stellungen ?? []).filter(q => !q.leer).map(q => q.t)]) if (t && typeof t === 'object') T.add(t);
  return T.size ? [...(raum.zombies?.liste.values() ?? [])].filter(z => z.trupp && T.has(z.trupp) && !z.tot && !z.gefangen) : [];
}

// ---------- Weg ----------
// Punkt vor dem Eingang, wenn p in einem Haus liegt (hin: wohin es geht bzw. woher er kommt)
function vorDieTuer(raum, p, hin, hk = imHaus(raum, p)) {
  const h = hk >= 0 ? raum.welt.innen.haeuser[hk] : null, d = h ? raum.welt.innen.eingang(h, p.x, p.z, hin.x, hin.z) ?? h.haustuer : null; return d ? { x: d.x + d.nx * 1.6, z: d.z + d.nz * 1.6 } : p;
}
// Weite Ziele: die Wegsuche bricht nach einer Zahl Zellen ab, dann geht es in Etappen (Z.teil: Weg endet unterwegs und wird rechtzeitig verlängert)
function wegLegen(raum, Z, von0) {
  const von = vorDieTuer(raum, von0, Z.ziel), nach = vorDieTuer(raum, Z.ziel, von, zielHaus(raum, Z)), w = raum.bots.weg?.pfad(von.x, von.z, nach.x, nach.z, 3); Z.pfadT = raum.bots.zeit; Z.P = null; Z.teil = false; if (!w) return false;
  const P = [{ x: von.x, z: von.z, s: 0 }]; for (const q of w.punkte) { const v = P.at(-1), l = ab(v, q); if (l > 0.01) P.push({ x: q.x, z: q.z, s: v.s + l }); }
  if (ab(P.at(-1), nach) > ZUG.rest) { if (ab(P.at(-1), nach) > ab(von, nach) - ZUG.etappe) return false; Z.teil = true; }   // nicht zu erreichen bzw. nur eine Etappe
  Z.P = P; Z.L = P.at(-1).s; return true;
}
export function punktAn(P, s) {
  if (s <= 0) return P[0]; let a = 0, e = P.length - 1; if (s >= P[e].s) return P[e];
  while (e - a > 1) { const m = (a + e) >> 1; if (P[m].s <= s) a = m; else e = m; }
  const f = (s - P[a].s) / (P[e].s - P[a].s || 1); return { x: P[a].x + (P[e].x - P[a].x) * f, z: P[a].z + (P[e].z - P[a].z) * f, s };
}
const richtungAn = (P, s) => { const a = punktAn(P, s - 3), b = punktAn(P, s + 6), l = ab(a, b) || 1; return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }; };
export function naechsterAn(P, o) { let s = 0, d = Infinity; for (const q of P) { const e = ab(q, o); if (e < d) { d = e; s = q.s; } } return { s, d }; }

// ---------- Zug planen (alle ZUG.takt s) ----------
const mitglieder = (raum, Z) => raum.bots.botListe().filter(([, q, c]) => c.zug === Z && !q.unten);
function platzGeben(raum, Z, gruppe) {
  const k = raum.welt.kollision, P = punktAn(Z.P, Z.S[gruppe]), t = richtungAn(Z.P, Z.S[gruppe]), rx = -t.z, rz = t.x, gefahr = { x: P.x + t.x * 60, z: P.z + t.z * 60, e: 0 }, G = Z.gruppen[gruppe], haus = imHaus(raum, P);
  const belegt = mitglieder(raum, Z).map(([, , c]) => c.zugP).filter(Boolean), blick = Math.atan2(t.x, t.z);
  G.forEach(([, , c], i) => {
    const quer = (i - (G.length - 1) / 2) * ZUG.neben + (G.length % 2 ? (gruppe ? 2.5 : -2.5) : 0), R = f => ({ x: P.x + rx * quer * f, z: P.z + rz * quer * f }), ref = R(1);
    const ok = q => q && !k.blockiert(q.x, q.z, 0.45, 0) && imHaus(raum, q) === haus && belegt.every(o => ab(o, q) > 1.5) && erreichbar(raum, P, q);
    const d = haus < 0 ? deckungSuchen({ x: ref.x, z: ref.z, ebene: 0 }, gefahr, k, Math.random, { min: 10, max: 400, wunsch: 60, radius: ZUG.deckR, belegt, buesche: false, neben: 3 }) : null;
    const p = [d, ref, R(0.6), R(0.3), { x: P.x, z: P.z }].find(ok) ?? { x: P.x, z: P.z };
    c.zugP = { x: p.x, z: p.z, blick: blick + (quer > 1 ? -0.4 : quer < -1 ? 0.4 : 0), gruppe }; c.zugDa = null; c.zugFest = 0; belegt.push(c.zugP);
  });
}
function gruppenBilden(raum, Z) {
  const M = mitglieder(raum, Z).sort((p, q) => p[2].nr - q[2].nr), key = M.map(([s]) => s).join(); if (key === Z.key) return false;
  Z.key = key; Z.gruppen = [M.filter((_, i) => i % 2 === 0), M.filter((_, i) => i % 2 === 1)]; return true;
}
const mitte = (Z, g) => { const G = Z.gruppen[g].length ? Z.gruppen[g] : Z.gruppen[1 - g]; return G.length ? G.reduce((a, [, l]) => a + naechsterAn(Z.P, l).s, 0) / G.length : 0; };
function sprung(raum, Z, g, s) { Z.S[g] = s; Z.seit = raum.bots.zeit; Z.ruheBis = null; platzGeben(raum, Z, g); }

function takt(raum, Z, m) {
  const jetzt = raum.bots.zeit, neu = gruppenBilden(raum, Z); if (!Z.gruppen[0].length) return;
  const sM = Z.stufe === 1 ? naechsterAn(Z.P, m.l).s : null, grenze = sM == null ? Z.L : Math.min(Z.L, sM + ZUG.voraus); Z.wehrt = halteAuftrag(Z) && !!Z.S && !Z.teil && Z.L - Math.max(...Z.S) < ZUG.wehrAb;
  if (sM != null) { const v = Z.gm ??= { s: sM, t: jetzt }; if (jetzt - v.t >= 1.5) { Z.gang = (sM - v.s) / (jetzt - v.t); v.s = sM; v.t = jetzt; } }   // m/s, mit denen der Spieler auf dem Weg vorankommt
  const kontakt = mitglieder(raum, Z).some(([, , c]) => c.gf && jetzt - (c.gf.zuletzt ?? -1e9) < ZUG.halten);
  if (kontakt) { Z.kontakt = jetzt; return; }
  if (neu || !Z.S || Z.kontakt != null) {   // erster Plan, andere Mitglieder oder nach einem Gefecht: ab dort, wo sie jetzt sind
    Z.kontakt = null; Z.S = [Math.min(grenze, mitte(Z, 0)), Math.min(grenze, mitte(Z, 1))]; Z.dran = Z.S[0] <= Z.S[1] ? 0 : 1; if (!Z.gruppen[1].length) Z.dran = 0;
    const hinten = Z.dran, s = Math.min(grenze, Math.max(Z.S[1 - hinten], sM ?? 0) + ZUG.sprung * 0.6); for (const g of [0, 1]) platzGeben(raum, Z, g); sprung(raum, Z, hinten, Math.max(Z.S[hinten], s)); return;
  }
  const vorn = Math.max(...Z.S);
  const feind = feindBekannt(raum, 'bw'), zuegig = !feind && Z.gang > ZUG.marsch;
  if (sM != null && sM > vorn - (zuegig ? ZUG.vorsprung : 4) && grenze - vorn >= ZUG.mind) {   // der Spieler hat sie eingeholt bzw. geht zügig (kein Feind bekannt): alle zugleich vor ihn, sonst im Wechsel
    const weit = ZUG.aufholen + (zuegig ? ZUG.vorsprung : 0); sprung(raum, Z, 1, Math.min(grenze, sM + weit - 5)); sprung(raum, Z, 0, Math.min(grenze, sM + weit)); Z.dran = 0; return;
  }
  const da = Z.gruppen[Z.dran].every(([, l, c]) => c.zugP && ab(l, c.zugP) <= ZUG.da); if (!da && jetzt - Z.seit < ZUG.hoechstens) return;
  Z.ruheBis ??= jetzt + (feind ? ZUG.ruheFeind : ZUG.ruhe); if (jetzt < Z.ruheBis) return;
  const o = Z.gruppen[1 - Z.dran].length ? 1 - Z.dran : Z.dran, s = Math.min(grenze, Z.S[Z.dran] + (feind ? ZUG.sprungFeind : ZUG.sprung));
  if (s - Z.S[o] < Math.min(ZUG.mind, Math.max(0.5, Z.L - Z.S[o]))) return;   // an der Grenze: sichern, bis der Spieler nachkommt
  Z.dran = o; sprung(raum, Z, o, s); Z.zahl++;
}

// geht der Spieler zurück (weg vom Ziel)? Dann folgen sie ihm eine Weile wie bisher
function gehtZurueck(raum, Z, l) {
  const jetzt = raum.bots.zeit, v = Z.v ??= { x: l.x, z: l.z, t: jetzt }; if (jetzt - v.t < 0.9) return jetzt < (Z.folgenBis ?? 0);
  const dt = jetzt - v.t, dx = (l.x - v.x) / dt, dz = (l.z - v.z) / dt, t = Z.P ? richtungAn(Z.P, naechsterAn(Z.P, l).s) : null; Object.assign(v, { x: l.x, z: l.z, t: jetzt });
  const zur = t && Math.hypot(dx, dz) > ZUG.tempo && dt < 5 && (dx * t.x + dz * t.z) / Math.hypot(dx, dz) < -0.4; Z.zurT = zur ? (Z.zurT ?? 0) + dt : 0;
  if (Z.zurT >= ZUG.zurueck) Z.folgenBis = jetzt + ZUG.zurueckPause; return jetzt < (Z.folgenBis ?? 0);
}
function zugPlan(raum, key, stufe, l, m) {
  const sys = raum.bots, jetzt = sys.zeit, alle = sys.zuege ??= new Map(); let Z = alle.get(key); if (Z && jetzt < Z.naechst && jetzt >= Z.naechst - ZUG.takt) return Z.aus ? null : Z;
  if (!Z) alle.set(key, Z = { stufe, zahl: 0, gruppen: [[], []], S: null }); Z.naechst = jetzt + ZUG.takt; Z.aus = true;
  const von = stufe === 1 ? m.l : l, Q = auftragsZiele(raum), nah = Q.reduce((a, q) => (!a || ab(q.ort, von) < ab(a.ort, von) ? q : a), null), alt = Q.find(q => q.id === Z.id);
  const q = alt && nah && ab(nah.ort, von) > ab(alt.ort, von) * 0.6 ? alt : nah; if (!q) { Z.id = null; return null; }
  const neu = q.id !== Z.id, wandert = !Z.ziel || ab(Z.ziel, q.ort) > ZUG.zielWeg, abseits = stufe === 1 && Z.P && jetzt - Z.pfadT > 5 && naechsterAn(Z.P, m.l).d > ZUG.abweg;
  Z.id = q.id; Z.a = q.a;
  const weiter = Z.teil && Z.S && Z.L - Math.max(...Z.S) < ZUG.etappe && jetzt - Z.pfadT > 3;
  if (neu || wandert || abseits || weiter || (!Z.P && jetzt - Z.pfadT > 5)) { Z.ziel = { x: q.ort.x, z: q.ort.z }; Z.S = null; Z.gm = null; wegLegen(raum, Z, von); if (neu) Z.gemeldet = false; }
  if (stufe === 1 && begleiten(Z) && ab(m.l, q.ort) <= ZUG.voraus) return null;
  if (!Z.P || (stufe === 1 && gehtZurueck(raum, Z, m.l))) return null;
  Z.aus = false; takt(raum, Z, m); return Z;
}

// ---------- je Bot ----------
// Gehört der Bot gerade zu einem Zug? (server/bots.mjs denken, jeder Takt) → b.zug
// (b.zug bleibt während der Rechnung stehen: sonst fehlte der gerade denkende Bot in seiner Gruppe)
export function zugFuer(raum, sid, l, b, mensch) { return (b.zug = zugVon(raum, sid, l, b, mensch)); }
function zugVon(raum, sid, l, b, mensch) {
  const befehl = b.befehl?.art === 'auftrag', stufe = befehl ? 2 : botAuftragStufe(raum), pa = b.plan?.auftrag;
  if (!stufe || raum.einst.spielart !== 'gefecht' || (l.seite ?? 'bw') !== 'bw' || b.afk || l.fz != null || l.anBord || (!befehl && (b.befehl || b.taktik)) || (pa && !(pa.art === 'suchen' && pa.gelegenheit))) return null;
  if (stufe === 1) {
    if (!mensch || mensch.l.fz != null || mensch.l.anBord || (mensch.l.ebene ?? 0) !== 0) return null;
    const h = imHaus(raum, mensch.l), Z = raum.bots.zuege?.get(mensch.sid); if (h >= 0 && !(Z?.ziel && zielHaus(raum, Z) === h)) return null;   // im Haus (außer am Ziel) bleiben sie bei ihm
  }
  const Z = zugPlan(raum, stufe === 1 ? mensch.sid : 'voraus', stufe, l, mensch);
  if (!Z) { if (befehl && !auftragsZiele(raum).length) { b.befehl = null; raum.bots.planBis = 0; raum.bots.sagen(sid, tx(b, 'Kein Auftrag mehr – ich komme zurück.', 'No mission left – coming back.'), true); } return null; }
  if (!Z.gemeldet && !befehl) { Z.gemeldet = true; raum.bots.sagen(sid, tx(b, 'Wir gehen zum Auftrag.', 'Heading for the objective.')); }
  return Z;
}
// am Ziel (oder dicht davor)? In Stufe 1 nur, solange der Spieler nahe genug ist
function amZiel(raum, Z, l, mensch) { return Z.S && !Z.teil && Z.L - Math.max(...Z.S) < 1 && (ab(l, Z.ziel) < ZUG.ringFz + ZUG.rest || (zielHaus(raum, Z) >= 0 && (ab(l, Z.P.at(-1)) < ZUG.ring + 6 || imHaus(raum, l) === zielHaus(raum, Z)))) && (Z.stufe === 2 || (mensch && (ab(mensch.l, Z.ziel) <= ZUG.leine || (imHaus(raum, mensch.l) >= 0 && imHaus(raum, mensch.l) === zielHaus(raum, Z))))); }
function zielPlatz(raum, Z, sid, l, b, mensch) {
  const feinde = auftragsGegner(raum, Z).filter(z => ab(z, Z.ziel) < (Z.wehrt ? ZUG.wehrJagd : Z.a?.d?.H ? ZUG.jagd * 2 : ZUG.jagd) && (Z.stufe === 2 || !mensch || ab(z, mensch.l) <= ZUG.leine)), jetzt = raum.bots.zeit;
  const frei = feinde.filter(z => !(b.zugMeide?.get(z.id) > jetzt)), z = frei.length ? frei.reduce((a, q) => (ab(q, l) + ((q.ebene ?? 0) === (l.ebene ?? 0) ? 0 : 15) < ab(a, l) + ((a.ebene ?? 0) === (l.ebene ?? 0) ? 0 : 15) ? q : a)) : null;
  if (z) return { x: z.x, z: z.z, ebene: z.ebene ?? 0, halt: 2, feind: z.id };
  const M = mitglieder(raum, Z), nr = Math.max(0, M.findIndex(([s]) => s === sid)), alt = b.zugRing; if (alt && alt.id === Z.id && ab(alt.um, Z.ziel) < ZUG.zielWeg) return alt;
  const k = raum.welt.kollision, haus = zielHaus(raum, Z); let p = null;
  for (let i = 0; i < 12 && !p; i++) { const w = nr / Math.max(1, M.length) * Math.PI * 2 + i * 0.55, r = haus >= 0 ? 4 + (nr % 3) * 2 + i * 0.5 : Z.a?.art === 'zerstoeren' ? ZUG.ringFz : ZUG.ring, q = { x: Z.ziel.x + Math.sin(w) * r, z: Z.ziel.z + Math.cos(w) * r }; if (!k.blockiert(q.x, q.z, 0.45, 0) && imHaus(raum, q) === haus) p = { ...q, blick: w }; }
  return (b.zugRing = { ...(p ?? { x: l.x, z: l.z, blick: 0 }), ebene: 0, halt: 1.3, id: Z.id, um: { ...Z.ziel } });
}
// Ein Denk-Takt ohne Kampfziel: zum eigenen Platz springen, dort sichern. true = entschieden
export function zugSchritt(raum, sid, l, b, mensch) {
  const Z = b.zug, jetzt = raum.bots.zeit; if (!Z?.S) return false;
  const ziel = amZiel(raum, Z, l, mensch), p = ziel ? zielPlatz(raum, Z, sid, l, b, mensch) : b.zugP; if (!p) return false;
  const eb = l.ebene ?? 0, d = ab(l, p), halt = p.halt ?? 1.3;
  if (b.erg?.key === 'zug' && b.erg.r === 'fest') {   // kommt nicht hin: Gegner eine Weile meiden, sonst den Platz auf dem Weg nehmen, beim zweiten Mal hier bleiben
    b.erg = null; b.mess = null; b.pfad = null; b.wp = null;
    if (p.feind != null) (b.zugMeide ??= new Map()).set(p.feind, jetzt + 20);
    else if (ziel) b.zugRing = { ...p, x: l.x, z: l.z };
    else { b.zugFest = (b.zugFest ?? 0) + 1; const q = b.zugFest > 1 ? l : punktAn(Z.P, Z.S[p.gruppe] ?? 0); b.zugP = { ...p, x: q.x, z: q.z }; }
    return true;
  }
  if (d > halt || eb !== (p.ebene ?? 0)) {
    b.zugDa = null; b.tun = { key: 'zug', ziel: { x: p.x, z: p.z, ebene: p.ebene ?? 0 }, halt: halt * 0.6, rennen: p.feind == null && d > 5 };
    b.gedanke = p.feind != null ? 'Auftrag: sucht Gegner' : ziel ? 'Auftrag: am Ziel' : 'Auftrag: springt vor'; return true;
  }
  b.zugDa ??= jetzt; b.tun = null; if (p.blick != null) b.ein.b = p.blick;
  b.liegt = eb === 0 && imHaus(raum, l) < 0 && (jetzt - b.zugDa > ZUG.hinlegen || feindBekannt(raum, 'bw')); b.gedanke = ziel ? 'Auftrag: hält am Ziel' : 'Auftrag: sichert'; return true;
}

// Befehl „Zum Auftrag“ (Befehlsleiste, Chat)
export function auftragBefehl(raum, sid, ziele, en, frisch) {
  const da = auftragsZiele(raum).length > 0, von = raum.lauf.get(sid); let erster = true;
  for (const [bid, l, b] of ziele) {
    b.en = en; if (l.unten) continue;
    if (!da) { raum.bots.sagen(bid, tx(b, 'Wir haben gerade keinen Auftrag.', 'We have no mission right now.'), true); break; }
    frisch(raum, bid, l, b); b.befehl = { art: 'auftrag', fuer: sid }; if (erster || ziele.length === 1) raum.bots.sagen(bid, tx(b, 'Verstanden, wir gehen zum Auftrag!', 'Copy, heading for the objective!'), true); erster = false;
  }
  if (da && von) rufen(raum, ziele[0][0], ziele[0][1], ziele[0][2], 'zug', 'Mir nach!', 'On me!'); return 'auftrag';
}
