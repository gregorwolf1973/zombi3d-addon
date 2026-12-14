// Station „Schießlehrer“ am Schießstand (Ausbildung 3d, gemeinsam/schiesslehrer.mjs): nur im Raum 'schiessstand'. Der Server führt Lektion, Übung und Fragen,
// der Client zeigt Tafel, Lehrer, Untertitel und Stimme (client/schiesslehrerui.mjs). Klappscheiben auf der Bahn kippen bei Treffer für SL.umklapp s um.
// Client → Server: 'slMenue' (an der Tafel), 'slStart' Lektion, 'slUebung' (nach der Erklärung), 'slNochmal', 'slAntwort' n, 'slZu'.
// Server → Client: 'slMenue' { lektionen }, 'sl' (lektionAusgabe) oder null, 'slSchuss' (der Lehrer schießt zur Vorführung durch den Busch), 'scheiben' [ab, …] umgeklappt.
import { abzeichenSetzen } from './lehrsaal.mjs';
import fs from 'node:fs';
import { PRUEF, pruefungNeu, pirschSchritt, pruefSchuss, pruefAusgabe } from '../gemeinsam/schiesslehrer.mjs';
import { sichtweite, siehtZiel } from './gegner_ki.mjs';
import { bahnWaehlen } from '../gemeinsam/schiesslehrer.mjs';
import { SL, UEBUNGEN, LEKTIONEN, lektionNeu, uebungStarten, uebungSchuss, uebungSchritt, antworten, lektionAusgabe, durchScheibe, scheibeGetroffen, SCHEIBE } from '../gemeinsam/schiesslehrer.mjs';

const TEXTE = (() => { try { return JSON.parse(fs.readFileSync(new URL('../client/schiesslehrer/lektionen.json', import.meta.url), 'utf8')); } catch { return null; } })();
const fragenVon = id => TEXTE?.lektionen.find(l => l.id === id)?.fragen ?? [];
export const RUECKWEG = 150;   // m um die Tafel: „Zurück zur Tafel“ nach der eigenen Übung
const komma = v => v.toFixed(1).replace('.', ',');

export class SchiesslehrerSystem {
  constructor(raum, datei) {
    this.raum = raum; this.datei = datei; this.u = new Map(); this.unten = new Map();   // sid → Lektion; Scheibe (Index) → umgeklappt bis (s)
    this.zeit = 0;
    const an = (art, f) => raum.onMessage(art, (c, m) => { if (raum.lauf.has(c.sessionId)) f(c.sessionId, m); });
    an('slMenue', sid => this.menue(sid));
    an('slStart', (sid, id) => this.start(sid, String(id ?? '')));
    an('slUebung', sid => this.tun(sid, u => { if (u.phase === 'erklaerung') this.uebung(sid, u); }));
    an('slNochmal', sid => this.tun(sid, u => { if (u.phase === 'nochmal' || u.phase === 'uebung') this.uebung(sid, u); }));
    an('slAntwort', (sid, n) => this.tun(sid, u => { antworten(u, Math.round(Number(n)), fragenVon(u.id)); if (u.phase === 'ende') this.fertig(sid, u); }));
    an('slZu', sid => this.zu(sid));
  }
  get platz() { return this.raum.welt.standSl; }
  get scheiben() { return this.raum.welt.standScheiben ?? []; }
  name(sid) { return this.raum.state.spieler.get(sid)?.name ?? ''; }
  // 12.12. drei Bahnen (gemeinsam/schiesslehrer.mjs BAHNEN): die am wenigsten belegte – Lektionen, Prüfung und Panzerabwehr zusammen gezählt
  bahnFuer(sid) { const belegt = []; for (const m of [this.u, this.raum.pza?.u]) for (const [s, u] of m ?? []) if (s !== sid && u?.bahn) belegt.push(u.bahn); return bahnWaehlen(belegt); }
  // 13.12. Gregor „der Knopf ‚Zurück zur Tafel‘ funktioniert nicht“: nach der eigenen Übung steht man selten 4 m vor der Tafel – dann reicht RUECKWEG m
  nahDran(l, sid = null) { const t = this.platz?.tafel; if (!t) return false; const d = Math.hypot(l.x - t.x, l.z - t.z); return d <= SL.reichweite || (!!sid && d <= RUECKWEG && !!(this.u.has(sid) || this.raum.abc?.u?.has(sid) || this.raum.pza?.u?.has(sid))); }
  lektionen(sid) { const fertig = new Set(this.datei?.lektionen?.(this.name(sid)) ?? []); return LEKTIONEN.map(id => ({ id, fertig: fertig.has(id), uebung: !!UEBUNGEN[id] })); }
  // Prüfung frei, wenn alle Lektionen erledigt sind (im Testmenü angemeldete: immer); stufe = beste bisherige Schützenschnur
  pruefung(sid) { const L = this.lektionen(sid), l = this.raum.lauf.get(sid); return { frei: !!this.raum.welt.standPosten && (L.every(x => x.fertig) || !!l?.su), stufe: this.datei?.stufe?.(this.name(sid), 'schiessen') ?? 0 }; }
  menue(sid) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.fz != null) return;
    if (!this.nahDran(l, sid)) { this.raum.clientSenden(sid, 'meldung', 'Zur Tafel „Schießlehrer“ gehen.'); return; }
    this.raum.clientSenden(sid, 'slMenue', { lektionen: this.lektionen(sid), pruefung: this.pruefung(sid), abc: this.raum.abc?.menue(sid) ?? null, pza: this.raum.pza?.menue(sid) ?? null });   // 4a ABC-Stufen
  }
  start(sid, id) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.fz != null || !this.nahDran(l, sid)) return;
    const alt = this.u.get(sid); if (alt) this.windZurueck(alt);
    this.raum.abc?.zu(sid); this.raum.pza?.zu(sid);   // ein laufender ABC-Drill bzw. eine Panzerabwehr-Übung endet
    if (id === 'pruefung' && !this.pruefung(sid).frei) { this.raum.clientSenden(sid, 'meldung', 'Erst alle sieben Lektionen abschließen.'); return; }
    const u = id === 'pruefung' ? pruefungNeu() : lektionNeu(id); if (!u) return;
    u.bahn = this.bahnFuer(sid); this.u.set(sid, u); this.senden(sid);
  }
  uebung(sid, u) {
    this.windZurueck(u); uebungStarten(u, this.zeit);
    const U = UEBUNGEN[u.id];
    if (U?.wind != null && this.raum.standWind !== U.wind) { u.windVorher = this.raum.standWind; this.raum.standWind = U.wind; this.raum.standWindMelden?.(); }   // Übung Zielfernrohr: 6 m/s
  }
  windZurueck(u) { if (u.windVorher != null) { this.raum.standWind = u.windVorher; u.windVorher = null; this.raum.standWindMelden?.(); } }
  tun(sid, f) { const u = this.u.get(sid); if (!u) return; f(u); this.senden(sid); }
  fertig(sid, u) { this.windZurueck(u); if ((!UEBUNGEN[u.id] || u.bestanden) && u.fragenOk) this.datei?.lektionEintragen?.(this.name(sid), u.id); }
  zu(sid) { const u = this.u.get(sid); if (u) this.windZurueck(u); this.u.delete(sid); this.raum.clientSenden(sid, 'sl', null); }
  senden(sid) { const u = this.u.get(sid); if (u) this.raum.clientSenden(sid, 'sl', { ...(u.id === 'pruefung' ? { ...pruefAusgabe(u), posten: this.raum.welt.standPosten } : lektionAusgabe(u)), bahn: u.bahn }); }
  // Prüfung beendet: Schützenschnur eintragen (alle Stufen bis zur erreichten; fehler = Fehlschüsse)
  pruefFertig(sid, u) { for (let k = 1; k <= u.stufe; k++) this.datei?.eintragen?.(this.name(sid), 'schiessen', k, { zeit: Math.round(u.dauer ?? 0), fehler: PRUEF.schuss - u.treffer }); abzeichenSetzen(this.raum, sid); }   // 3a Schützenschnur am Schild/Ärmel
  sichtKtx() { const r = this.raum, w = r.welt; return { einst: r.einst, zeit: r.zombies?.zeit ?? 0, tageszeit: r.tageszeit ?? null, gelaende: w.gelaende, kollision: w.kollision, boden: w.boden ?? null, innen: w.innen, leucht: null }; }

  // Schuss eines Spielers am Stand (server/schiessstand.mjs standSchuss): Klappscheiben prüfen, Übung zählen. Liefert die Meldung für die Tafel oder null
  schuss(sid, o, r, flug) {
    const l = this.raum.lauf.get(sid); if (!l || !flug?.sa) return null;
    const g = this.raum.welt.gelaende, u = this.u.get(sid);
    let treffer = null, nah = null;
    for (const s of this.scheiben) {
      if ((this.unten.get(s.id) ?? -1) > this.zeit) continue;
      const q = durchScheibe({ ...s, y: g.terrainAn(s.x, s.z) + (s.sockel ?? 0) + SCHEIBE.mitte }, flug.sa, flug.art, flug.wind); if (!q) continue;
      const vorher = r.art !== 'nichts' && Math.hypot(r.punkt[0] - o[0], r.punkt[1] - o[1], r.punkt[2] - o[2]) < q.t - 0.5;   // Boden, Wand, Fahrzeug davor
      if (!vorher && scheibeGetroffen(q)) { treffer = s; break; }
      if (!vorher && (!u?.bahn || s.nah || s.bahn === u.bahn) && (!nah || Math.hypot(q.dx, q.dy) < Math.hypot(nah.q.dx, nah.q.dy))) nah = { s, q };   // Ablage nur zur eigenen Bahn
    }
    if (treffer) { this.unten.set(treffer.id, this.zeit + SL.umklapp); this.scheibenSenden(); }
    const kreuz = !!(treffer && !treffer.nah && u?.bahn && treffer.bahn && treffer.bahn !== u.bahn), kreuzBahn = treffer?.bahn;   // 12.12. Kreuzschuss: Scheibe einer fremden Bahn – fällt, zählt aber nicht
    if (kreuz) { this.raum.clientSenden(sid, 'slRuf', 'kreuz'); treffer = null; nah = null; }
    if (u?.id === 'pruefung') { pruefSchuss(u, { w: flug.art, scheibe: treffer && !treffer.nah ? treffer.ab : null }); if (u.phase === 'ende') this.pruefFertig(sid, u); this.senden(sid); }
    else if (u) { const liegt = l.anim === 'liegen' || l.anim === 'kriechen'; uebungSchuss(u, { w: flug.art, liegt, scheibe: treffer?.ab ?? null, ort: { x: l.x, z: l.z }, zeit: this.zeit }); if (u.phase === 'ende') this.fertig(sid, u); this.senden(sid); }
    if (kreuz) return { text: `Kreuzschuss – das war Bahn ${kreuzBahn}, du schießt auf Bahn ${u.bahn}`, ok: false };
    if (treffer) return { text: `Scheibe ${treffer.ab} m · Treffer`, ok: true };
    const U = u?.phase === 'uebung' ? UEBUNGEN[u.id] : null;
    if (nah && (U?.scheiben?.includes(nah.s.ab) || Math.hypot(nah.q.dx, nah.q.dy) < 3)) {   // knapp daneben oder Übungsscheibe: wie weit
      const { dx, dy } = nah.q, ex = Math.max(0, Math.abs(dx) - SCHEIBE.b / 2), ey = Math.max(0, Math.abs(dy) - SCHEIBE.h / 2), teile = [];
      if (ey > 0) teile.push(`${komma(ey)} m zu ${dy > 0 ? 'hoch' : 'tief'}`); if (ex > 0) teile.push(`${komma(ex)} m ${dx > 0 ? 'rechts' : 'links'}`);
      return { text: `Scheibe ${nah.s.ab} m · daneben: ${teile.join(', ')}`, ok: false };
    }
    return null;
  }
  scheibenSenden() { this.raum.broadcast?.('scheiben', [...this.unten].filter(([, t]) => t > this.zeit).map(([id]) => id)); }

  schritt(dt) {
    this.zeit += dt;
    if (this.unten.size && [...this.unten.values()].some(t => t <= this.zeit && t > this.zeit - dt)) this.scheibenSenden();   // wieder aufgestellt
    for (const [sid, u] of this.u) {
      const l = this.raum.lauf.get(sid);
      if (!l) { this.windZurueck(u); this.u.delete(sid); continue; }
      if (u.id === 'pruefung') {
        u.dauer = (u.dauer ?? 0) + dt; if (u.phase !== 'pirsch') continue;
        const P = this.raum.welt.standPosten, ctx = this.sichtKtx(), z = { x: P.x, z: P.z, ebene: 0, blick: u.blick };
        const vorher = u.phase, schaute = u.schaut; pirschSchritt(u, l, P, sichtweite(l, ctx, z) * PRUEF.sichtF, siehtZiel(z, l, ctx), dt);
        if ((u.sendT = (u.sendT ?? 0) - dt) <= 0 || u.phase !== vorher || u.schaut !== schaute) { u.sendT = 0.25; this.senden(sid); }
        continue;
      }
      if (u.phase !== 'uebung') continue;
      const vorher = u.phase, gez = u.gezeigt; uebungSchritt(u, l, this.platz, this.zeit, dt);
      if (UEBUNGEN[u.id]?.art === 'deckung' && !u.schussGezeigt && u.t >= 2) {   // Vorführung: der Lehrer schießt durch den Busch, die Nahscheibe kippt
        u.schussGezeigt = true; const nah = this.scheiben.find(s => s.nah); if (nah) { this.unten.set(nah.id, this.zeit + SL.umklapp); this.scheibenSenden(); }
        this.raum.clientSenden(sid, 'slSchuss', 1);
      }
      if (u.phase !== vorher || u.gezeigt !== gez || (u.t | 0) !== ((u.t - dt) | 0)) this.senden(sid);   // jede Sekunde (Zeit in der Anzeige)
    }
  }
}
