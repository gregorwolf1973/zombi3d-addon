// 0.99.46 Paket C (Gregor 8.12.): Bundeswehr-Stellungen an wichtigen Kreuzungen im eigenen Gebiet.
// Nur Krieg/Gefecht; Verwaltung „Stellungen an Kreuzungen“ (truppen.stellungen).
// Bis STG.anzahl Stellungen an T- und X-Kreuzungen des Fahrnetzes (server/strassennetz.mjs), STG.tiefe m hinter der Linie auf der BW-Seite
// (gemeinsam/front.mjs jenseits < 0), untereinander mindestens STG.abstand m. Wichtige Kreuzungen (mehr Arme, breitere Straßen) zuerst.
// Jede Stellung liegt an der Ecke der Kreuzung, die am meisten zum Feind zeigt: ein Sandsackwall nach vorn, zwei kurze an den Seiten (Kollision auf Server
// und Client: gemeinsam/kollision.mjs setzeZusatz; gezeichnet: client/stellungenklient.mjs mit client/raender.mjs sandwall). Dahinter 2–3 Soldaten, einer mit MG.
// Sie bleiben in der Stellung: Feind in Reichweite → schießen, sonst geduckt Blick nach vorn; vom Platz abgedrängt → zurück (z.sturm wie server/fahrzeugwache.mjs).
// Erster Feindkontakt: Funk „Stellung n: Feindkontakt!“ an die BW. Ein Puma nur an großen Kreuzungen (höchstens STG.puma; vom Fahrzeugvorrat bleibt einer übrig).
// Leistung: die Besatzung gibt es nur, solange ein Spieler (kein Bot) näher als STG.ruhe m ist; aufgestellt wird sie, wenn einer auf STG.aktiv m herankommt.
// Gefallen: nach STG.ersatz s eine neue Besatzung, wenn kein Spieler näher als STG.nah m ist.
// Server → Client: 'stg' { w: [[x·100, z·100, Gier·100, halbe Länge·100]] } (einmal je Aufbau und beim Beitritt).
import { funkSenden } from './funksenden.mjs';
import { ZOMBIE_RADIUS, ZOMBIE_TYPEN, ZA } from '../gemeinsam/regeln.mjs';
import { artenMit, waehleArt, SEITEN_WAFFEN, GEGNER, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { SEITE, jenseits } from '../gemeinsam/front.mjs';
import { fahrzeugFrei } from '../gemeinsam/fahren.mjs';
import { fahrNetz } from './strassennetz.mjs';
import { WAND, waelleAls, drahtAus } from '../gemeinsam/stellungen.mjs';
import { vor, feuern, LAUF, KNIEN, STEHEN, WACH } from './gegner_ki.mjs';

export const STG = { anzahl: 16, abstand: 120, tiefe: [40, 900], puma: 3, aktiv: 400, ruhe: 460, nah: 150, ersatz: [240, 360], takt: 1, funk: 90, ruhig: 8, mann: [2, 3] };
const abst = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const norm = w => Math.atan2(Math.sin(w), Math.cos(w));
const FUSSWEG = new Set(['footway', 'path', 'cycleway', 'steps', 'pedestrian']);
const strecke = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * u, z - az - dz * u); };
// Fahrbahnen als Raster (20 m): fahrbahn(x, z, rand) = liegt der Punkt auf einer Fahrbahn (halbe Breite + rand)?
export function fahrbahnRaster(strassen = []) {
  const Z = 20, g = new Map(), key = (i, j) => i * 100003 + j;
  for (const s of strassen) {
    if (FUSSWEG.has(s.t) || !s.p) continue; const h = (s.b ?? 4) / 2;
    for (let i = 0; i + 3 < s.p.length; i += 2) {
      const seg = [s.p[i], s.p[i + 1], s.p[i + 2], s.p[i + 3], h], r = h + 3;
      for (let a = Math.floor((Math.min(seg[0], seg[2]) - r) / Z); a <= Math.floor((Math.max(seg[0], seg[2]) + r) / Z); a++)
        for (let b = Math.floor((Math.min(seg[1], seg[3]) - r) / Z); b <= Math.floor((Math.max(seg[1], seg[3]) + r) / Z); b++) { const k = key(a, b); if (!g.has(k)) g.set(k, []); g.get(k).push(seg); }
    }
  }
  return (x, z, rand = 0.5) => (g.get(key(Math.floor(x / Z), Math.floor(z / Z))) ?? []).some(([ax, az, bx, bz, h]) => strecke(x, z, ax, az, bx, bz) < h + rand);
}

// Richtung zum Feind an p (Gefälle von jenseits)
export function feindRichtung(front, p) {
  const gx = jenseits(front, { x: p.x + 2, z: p.z }) - jenseits(front, { x: p.x - 2, z: p.z }), gz = jenseits(front, { x: p.x, z: p.z + 2 }) - jenseits(front, { x: p.x, z: p.z - 2 });
  return Math.atan2(gx, gz);
}

export class StellungenSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.liste = []; this.front = null; this.t = 0; this.zeit = 0; }
  get krieg() { return this.raum.einst.spielart === 'gefecht' && !!this.raum.gegner?.front; }
  get an() { return this.krieg && !!this.raum.einst.truppen?.stellungen; }
  neuStart() { this.abbauen(); this.t = 0; this.zeit = 0; }

  schritt(dt) {
    this.zeit += dt;
    if ((this.t -= dt) > 0) return; this.t = STG.takt;
    if (!this.an) { if (this.front) this.abbauen(); return; }
    const f = this.raum.gegner.front; if (this.front !== f) { this.abbauen(); this.aufbauen(f); }
    for (const s of this.liste) this.pruefen(s);
  }

  // ---- Plätze
  plaetze(f) {
    const r = this.raum, w = r.welt, k = w.kollision, netz = fahrNetz(w), [t0, t1] = STG.tiefe, mitte = r.stuetzpunkt?.lage?.mitte;
    const drin = q => !(k.grenze && !k.grenze.innen(q.x, q.z));
    const kand = netz.knoten.filter(q => q.nach.size >= 3 && !q.zufahrt && drin(q) && -jenseits(f, q) >= t0 && -jenseits(f, q) <= t1 && !(mitte && abst(q, mitte) < 80) && abst(q, w.start[0]) > 30)
      .map(q => ({ q, gewicht: Math.min(q.nach.size, 5) * 10 + Math.min(q.b, 12) + this.rnd() * 3, gross: q.nach.size >= 4 }))
      .sort((a, b) => b.gewicht - a.gewicht);
    const aus = [];
    for (const c of kand) {
      if (aus.length >= STG.anzahl) break;
      if (aus.some(s => abst(s.knoten, c.q) < STG.abstand)) continue;
      const s = this.nest(netz, c.q, f); if (!s) continue;
      s.gross = c.gross; aus.push(s);
    }
    return aus;
  }
  // die Ecke der Kreuzung zum Feind: Wälle und Plätze der Besatzung; null = kein Platz
  nest(netz, q, f) {
    const w = this.raum.welt, k = w.kollision, innen = w.innen, feind = feindRichtung(f, q);
    this.fahrbahn ??= fahrbahnRaster(w.strassen);
    const frei = (x, z, r) => !k.blockiert(x, z, r) && (innen?.hausAn(x, z) ?? -1) < 0 && !(k.grenze && !k.grenze.innen(x, z)) && !this.fahrbahn(x, z, r + 0.3);
    const arme = [...q.nach.keys()].map(i => { const n = netz.knoten[i]; return { w: Math.atan2(n.x - q.x, n.z - q.z), b: n.b ?? q.b }; }).sort((a, b) => a.w - b.w);
    const ecken = arme.map((a, i) => { const n = arme[(i + 1) % arme.length], luecke = norm(n.w - a.w) <= 0 ? norm(n.w - a.w) + 2 * Math.PI : norm(n.w - a.w); return { w: a.w + luecke / 2, luecke, b: Math.max(a.b, n.b) }; })
      .filter(e => e.luecke > 0.7).sort((a, b) => Math.cos(b.w - feind) - Math.cos(a.w - feind));
    const W = WAND, T = (x, z) => w.gelaende.terrainAn(x, z), ux = Math.sin(feind), uz = Math.cos(feind), px = uz, pz = -ux;   // u: zum Feind, p: quer
    // Schussfeld (Gregor 9.12.): von p aus bis „weit“ m in Feindrichtung weder Haus, Wand noch ansteigender Hang – sonst steht der Soldat direkt davor
    const schussfeld = (x, z, weit) => {
      const t0 = T(x, z);
      for (let d = 1.5; d <= weit; d += 0.5) {
        const sx = x + ux * d, sz = z + uz * d;
        if ((innen?.hausAn(sx, sz) ?? -1) >= 0 || k.blockiert(sx, sz, 0.3) && !(k.grenze && !k.grenze.innen(sx, sz))) return false;
        if (T(sx, sz) - t0 > 0.5 + 0.04 * d) return false;
      }
      return true;
    };
    let best = null;
    for (const e of ecken) for (const zu of [0, 1.5, 3, 5, 8]) {
      const d = Math.min(16, (e.b / 2 + 3 + zu) / Math.sin(Math.min(e.luecke / 2, Math.PI / 2))), c = { x: q.x + Math.sin(e.w) * d, z: q.z + Math.cos(e.w) * d };
      // vorn in der Mitte ein niedriger Abschnitt (MG kniet dahinter), links und rechts davon hoch; dazu zwei Seitenwälle
      const vn = W.vorn, nied = 0.9, rest = (vn - nied) / 2, mitteQ = nied + rest;
      const wand = (v, u, g, a, h) => [c.x + px * v + ux * u, c.z + pz * v + uz * u, g, a, h];
      const waelle = [wand(0, 1.1, feind + Math.PI / 2, nied, W.nied), wand(mitteQ, 1.1, feind + Math.PI / 2, rest, W.h), wand(-mitteQ, 1.1, feind + Math.PI / 2, rest, W.h), wand(vn + 0.1, -0.1, feind, W.seite, W.h), wand(-(vn + 0.1), -0.1, feind, W.seite, W.h)];
      const posten = [[0, 0.3], [-1, 0.25], [1, 0.25]].map(([v, h]) => ({ x: c.x + px * v + ux * h, z: c.z + pz * v + uz * h }));
      if (!waelle.every(([x, z, g, a]) => [-1, 0, 1].every(t => frei(x + Math.sin(g) * a * t * 0.9, z + Math.cos(g) * a * t * 0.9, 0.5))) || !posten.every(p => frei(p.x, p.z, ZOMBIE_RADIUS + 0.1))) continue;
      // Stacheldrahtrolle quer vor der Stellung (20.12.: hält auf, gemeinsam/draht.mjs), nur wo der Platz frei ist
      let draht = [];
      for (const [vor, q0] of [[11, 3.5], [8, 3], [6, 2.5], [14, 3.5], [8, 1.8]]) {   // so weit voraus wie frei ist (Straße davor: näher oder kürzer)
        const dr = [c.x + ux * vor, c.z + uz * vor];
        if ([-1, -0.5, 0, 0.5, 1].every(t => frei(dr[0] + px * t * q0, dr[1] + pz * t * q0, 0.6))) { draht = [[dr[0], dr[1], norm(feind + Math.PI / 2), q0]]; break; }
      }
      if (!schussfeld(c.x, c.z, 35) || !posten.every(p => schussfeld(p.x, p.z, 20))) continue;
      // Rückendeckung: steigt das Gelände hinter der Stellung an (Hang im Rücken), zählt der Platz mehr
      const rueck = Math.min(1, Math.max(0, T(c.x - ux * 5, c.z - uz * 5) - T(c.x, c.z)) / 2), punkte = Math.cos(e.w - feind) + rueck;
      if (!best || punkte > best.punkte) best = { punkte, s: { knoten: { x: q.x, z: q.z, i: q.i }, c, blick: feind, waelle: waelle.map(([x, z, g, a, h]) => [x, z, norm(g), a, h]), draht, posten } };
      break;
    }
    if (best) return best.s;
    return null;
  }

  // ---- Aufbau
  aufbauen(f) {
    this.front = f; this.nr = 0;
    this.liste = this.plaetze(f).map(s => Object.assign(s, { nr: ++this.nr, zustand: 'ruht', mann: [], trupp: null, ersatzT: 0, kampfT: -1e9, funkT: -1e9, kampf: false, puma: null }));
    this.raum.welt.kollision.setzeZusatz?.(waelleAls(this.liste.flatMap(s => s.waelle)));
    this.raum.welt.kollision.setzeDraht?.('stellungen', drahtAus(this.nachricht()));   // 20.12. Draht hält auf (gemeinsam/draht.mjs), gerundet wie beim Client
    this.pumas();
    this.senden();
  }
  abbauen() {
    for (const s of this.liste) { this.ruhen(s); if (s.puma) this.pumaWeg(s); }
    const hatte = this.liste.length || this.front; this.liste = []; this.front = null;
    if (hatte) { this.raum.welt.kollision.setzeZusatz?.([]); this.raum.welt.kollision.setzeDraht?.('stellungen', []); this.senden(); }
  }
  // je große Kreuzung ein Puma auf der Straße neben der Stellung, bemannt, hält die Stellung
  pumas() {
    const r = this.raum, fahr = r.fahr; if (!fahr) return;
    const netz = fahrNetz(r.welt), kol = r.welt.kollision; let n = 0;
    for (const s of this.liste.filter(q => q.gross)) {
      const frei = fahr.liste.filter(g => g.art === 'puma' && g.nr !== undefined && !g.schema);
      if (n >= STG.puma || frei.length <= 1) break;
      const g = frei[0], q = netz.knoten[s.knoten.i], arme = q ? [...q.nach.keys()].map(i => netz.knoten[i]) : [];
      arme.sort((a, b) => Math.cos(Math.atan2(b.x - q.x, b.z - q.z) - s.blick) - Math.cos(Math.atan2(a.x - q.x, a.z - q.z) - s.blick));
      for (const a of arme) {
        const w = Math.atan2(a.x - q.x, a.z - q.z), x = q.x + Math.sin(w) * 9, z = q.z + Math.cos(w) * 9;   // 9 m in den Arm zum Feind, Bug nach vorn
        if (!fahrzeugFrei(kol, 'puma', g.k, x, z, w, false, 0, true) || fahr.liste.some(o => o !== g && o.x < 1e5 && Math.hypot(o.x - x, o.z - z) < 9)) continue;
        const p = fahr.postenFreigeben(g.nr, x, z, w, w); if (!p) break;
        Object.assign(p, { klasse: null, kreuzStellung: s.nr }); r.kolonnen?.bemannen(p, SEITE.BW, true); s.puma = p; n++; break;
      }
    }
  }
  pumaWeg(s) { const f = s.puma; s.puma = null; if (f && !f.platt) this.raum.fahr?.postenZurueck?.(g => g === f); }

  // ---- Besatzung
  spielerNah(p, r) { for (const l of this.raum.lauf.values()) if (!l.bot && abst(l, p) < r) return true; return false; }
  lebende(s) { const L = this.raum.zombies.liste; return s.mann.filter(z => !z.tot && L.get(z.id) === z); }
  pruefen(s) {
    if (s.zustand === 'ersatz') { if ((s.ersatzT -= STG.takt) > 0 || this.spielerNah(s.c, STG.nah)) return; s.zustand = 'ruht'; }
    if (s.zustand === 'ruht') { if (this.spielerNah(s.c, STG.aktiv)) this.aufstellen(s); return; }
    const da = this.lebende(s);
    if (!da.length) { const gefallen = s.mann.some(z => z.tot); this.truppWeg(s); s.mann = []; s.zustand = gefallen ? 'ersatz' : 'ruht'; s.ersatzT = STG.ersatz[0] + this.rnd() * (STG.ersatz[1] - STG.ersatz[0]); return; }
    s.mann = da; if (s.kampf && this.zeit - s.kampfT > STG.ruhig) s.kampf = false;
    if (!s.kampf && !this.spielerNah(s.c, STG.ruhe)) this.ruhen(s);
  }
  aufstellen(s) {
    const r = this.raum, zs = r.zombies, SW = SEITEN_WAFFEN[SEITE.BW], n = STG.mann[0] + Math.floor(this.rnd() * (STG.mann[1] - STG.mann[0] + 1));
    const t = { ziel: null, art: 'angriff', seit: zs.zeit, seite: SEITE.BW, reihe: false, start: n, nebel: 0, kreuzStellung: s };
    s.mann = [];
    for (let m = 0; m < n; m++) {
      const p = s.posten[m], art = waehleArt(artenMit(SEITE.BW, m === 0 ? SW.mg : SW.schuetze), () => this.rnd());
      const o = zs.spawn(p.x, p.z, ZOMBIE_TYPEN.indexOf(art), 0, {}, 0); if (!o) continue;
      Object.assign(o, { trupp: t, seite: SEITE.BW, kreuzStellung: s, blick: s.blick });
      o.s.stg = { post: p, blick: s.blick + (m ? (m === 1 ? -0.5 : 0.5) : 0) };
      o.sturm = (q, ziel, ctx, dt) => this.halten(s, q, ziel, ctx, dt);
      s.mann.push(o);
    }
    if (!s.mann.length) return false;
    r.gegner.trupps.push(t); s.trupp = t; s.zustand = 'aktiv'; s.kampf = false;
    return true;
  }
  ruhen(s) {
    const zs = this.raum.zombies;
    for (const z of s.mann) if (zs.liste.get(z.id) === z) zs.liste.delete(z.id);
    this.truppWeg(s); s.mann = []; if (s.zustand === 'aktiv') s.zustand = 'ruht';
  }
  truppWeg(s) { const G = this.raum.gegner, i = G.trupps.indexOf(s.trupp); if (i >= 0) G.trupps.splice(i, 1); s.trupp = null; }
  kontakt(s) {
    s.kampfT = this.zeit; if (s.kampf) return; s.kampf = true;
    if (this.zeit - s.funkT < STG.funk) return; s.funkT = this.zeit;
    const r = this.raum, text = `📻 Funk: „Stellung ${s.nr}: Feindkontakt! Ende.“`;
    for (const c of r.clients ?? []) if ((r.lauf.get(c.sessionId)?.seite ?? SEITE.BW) === SEITE.BW) funkSenden(c, text, s.c, null, r);
  }
  // ein Soldat der Stellung (Rückruf aus gegner_ki.mjs denken); true = er handelt hier
  halten(s, z, ziel, ctx, dt) {
    const S = z.s, P = S.stg; if (!P || !this.liste.includes(s) || s.zustand !== 'aktiv') { z.sturm = null; return false; }
    const W = GEGNER_WAFFEN[GEGNER[z.soldat].waffe], d = abst(z, P.post), sieht = !!ziel && S.sieht, e = ziel ? abst(ziel, z) : 1e9;
    if (ziel || S.druck > 0) this.kontakt(s);
    if (ziel) this.raum.leucht?.anfordern(s, ziel);   // nachts: Leuchtkugel über dem Feind (server/leuchtkugel.mjs)
    if (S.deckung) { S.deckung = null; S.phase = 'frei'; }
    S.lageBei = S.deckung ?? null; S.lage = !(sieht && e <= W.reich) && S.druck > 0 ? KNIEN : STEHEN;   // 0.99.145 aufrecht beobachten, unter Beschuss ducken; nie hinlegen: hinter dem Wall sähe er nichts
    z.aufgelegt = /mg|pkm/.test(GEGNER[z.soldat].waffe ?? '') && d < 0.9;   // 21.12. Gregor (MG-Schützen): hinter dem niedrigen Wallstück kniend mit Zweibein aufgelegt
    if (P.knallNeu) { z.wachBis = this.zeit + WACH.dauer; P.knall = P.knallNeu; P.knallT = 6; P.knallNeu = null; }
    if (sieht && e <= W.reich && d < 3) { feuern(z, ziel, e, W, ctx, dt); return true; }
    if (d > 0.8) { if (!vor(z, { x: P.post.x, z: P.post.z, e: 0 }, LAUF, ctx, dt)) z.haengtN = 0; return true; }
    z.anim = ZA.stehen; z.geduckt = S.lage === KNIEN;
    // 0.99.145 Gregor: „aufmerksam wie die N-Soldaten im Haus“ – zum Gegner bzw. zum Knall schauen, sonst das Vorfeld absuchen
    let soll;
    if (ziel) { const o = sieht ? ziel : z.zuletzt ?? ziel; soll = Math.atan2(o.x - z.x, o.z - z.z); }
    else if (P.knallT > 0) { P.knallT -= dt; soll = Math.atan2(P.knall.x - z.x, P.knall.z - z.z); }
    else { if ((P.schauT = (P.schauT ?? 0) - dt) <= 0) { const wl = z.wachBis > this.zeit ? WACH.schauWach : WACH.schau; P.schauT = (wl[0] + this.rnd() * (wl[1] - wl[0])) * 0.5; P.schau = P.blick + (this.rnd() * 2 - 1) * 1.3; } soll = P.schau; }
    const dw = norm(soll - z.blick); z.blick = norm(z.blick + Math.max(-3 * dt, Math.min(3 * dt, dw)));
    return true;
  }

  // ---- Netz
  nachricht() { return { d: this.liste.flatMap(s => s.draht ?? []).map(([x, z, g, a]) => [Math.round(x * 100), Math.round(z * 100), Math.round(g * 100), Math.round(a * 100)]), w: this.liste.flatMap(s => s.waelle).map(([x, z, g, a, h]) => [Math.round(x * 100), Math.round(z * 100), Math.round(g * 100), Math.round(a * 100), Math.round((h ?? WAND.h) * 100)]) }; }
  senden() { this.raum.broadcast?.('stg', this.nachricht()); }
  beitritt(client) { if (this.liste.length) client.send('stg', this.nachricht()); }
}
