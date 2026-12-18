// Neue Stationen am Schießstand bei Brandl (gemeinsam/stationen.mjs): Paket 1 Sprengplatz (Theorie, Vorführung Handgranate und Artilleriegranate, Wirkung
// ansehen, Fragen) und Paket 2 Handgranatenwurf (Theorie, drei Zielkreise 15/25/35 m: entsichern mit E, werfen mit 4, vor der Detonation in Deckung; Fragen).
// Texte: client/schiesslehrer/stationen.json (Sonnet-Entwurf, von Opus gegengelesen). Der Server führt den Ablauf, der Client zeigt Fenster, Auftrag, Stimme.
// Client → Server: 'stMenue' (an der Tafel), 'stStart' 'sp' | 'hg', 'stLos' (nach der Erklärung / „Nochmal“), 'stEntsichern', 'stAntwort' n, 'stZu'.
// Server → Client: 'stMenue' { lektionen }, 'st' (Ausgabe) oder null, 'stRuf' Ereignis (Satzgruppe der Texte oder 'pfeifen').
import fs from 'node:fs';
import { RUECKWEG } from './schiesslehrer.mjs';
import { abzeichenSetzen } from './lehrsaal.mjs';   // 14.12. Vorteile nach bestandener Stationsübung
import { ART } from './aufklaerung.mjs';
import { SP, imGefahrenbereich, hinterWand } from '../gemeinsam/stationen.mjs';
import { GRANATE } from '../gemeinsam/granaten.mjs';
import { DP, torDurchflug, fzTreffer, hilfeRadius } from '../gemeinsam/drohnenplatz.mjs';
import { UH, raumAn } from '../gemeinsam/uebungshaus.mjs';

const TEXTE = (() => { try { return JSON.parse(fs.readFileSync(new URL('../client/schiesslehrer/stationen.json', import.meta.url), 'utf8')); } catch { return null; } })();
// Paket 3: Drohnenausbildung an der eigenen Tafel (gemeinsam/drohnenplatz.mjs): Torparcours (FPV), Aufklärung (Beobachtungsdrohne), Angriff auf einen BTR (FPV)
// Paket 4: Häuserkampf im Übungshaus (gemeinsam/uebungshaus.mjs): ganzes Haus säubern (Flur und vier Räume, „Raum frei“ mit E) und ein Raum mit Handgranate
export const ST_PLAETZE = Object.freeze({ sp: ['sprengplatz', 'handgranate'], dp: ['drohne_parcours', 'drohne_beob', 'drohne_angriff'], hk: ['hk_haus', 'hk_granate'] });
export const HK = Object.freeze({ granateRaum: 2, gut: 90 });   // Raum der Granatenübung (hinten links); s: so schnell gilt das Haus als gut genommen
export const ST_LEKTIONEN = Object.values(ST_PLAETZE).flat();
const DROHNE_FUER = { drohne_parcours: 'fpv', drohne_beob: 'beob', drohne_angriff: 'fpv' };
const platzVon = id => Object.keys(ST_PLAETZE).find(p => ST_PLAETZE[p].includes(id));
export const ST = Object.freeze({
  fragen: 3, ansehenMin: 20, ansehenMax: 120, nah: 18, warnTakt: 8, abbruch: { sp: 55, dp: 30, hk: 25 },   // 14.12. Gregor: wer weggeht, beendet die Übung (Sprengplatz: Ansehen der Dummys bis ~45 m)
  // Vorführung: Zeitpunkte in s ab „Los“ (der Zähler steht, solange jemand im Gefahrenbereich ist und gleich etwas knallt)
  ablauf: { wurf: 5, hgDanach: 12, artAn: 22, pfeifen: 28, einschlag: 30.5, artDanach: 33, ansehen: 42 },
  artVersatz: 3,   // m neben der Mitte schlägt die Artilleriegranate ein
});
const fragenVon = id => TEXTE?.[id]?.fragen ?? [];
const mischen = (n, k, rnd) => { const l = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l.slice(0, k); };

export class StationSystem {
  constructor(raum, datei, rnd = Math.random) {
    this.raum = raum; this.datei = datei; this.rnd = rnd; this.u = new Map(); this.zeit = 0; this.vorf = null;   // vorf: sid der laufenden Vorführung (eine zur Zeit)
    const sp = this.sp;
    if (sp && raum.dummies) raum.dummies.dazu(sp.dinge.map(d => ({ x: d.x, z: d.z, w: d.w, art: d.art, fig: d.fig, gruppe: 'sp', bleibt: true })));
    const dp = this.dp;
    if (dp && raum.dummies) {   // Zielfahrzeuge: der BTR des Angriffs steht immer, die drei Fahrzeuge der Aufklärung nur während einer Übung
      raum.dummies.dazu([{ x: dp.angriff.x, z: dp.angriff.z, w: dp.angriff.w, art: 'fz', fz: dp.angriff.fz, gruppe: 'dpZiel', bleibt: true }]);
      raum.dummies.dazu(DP.beobFz.map((fz, i) => ({ ...dp.beob[i], art: 'fz', fz, gruppe: 'dpBeob', bleibt: true, weg: true })));
    }
    const an = (art, f) => raum.onMessage?.(art, (c, m) => { if (raum.lauf.has(c.sessionId)) f(c.sessionId, m); });
    an('stMenue', sid => this.menue(sid));
    an('stStart', (sid, id) => this.start(sid, String(id ?? '')));
    an('stLos', sid => this.los(sid));
    an('stEntsichern', sid => this.entsichern(sid));
    an('stAntwort', (sid, n) => this.antwort(sid, Math.round(Number(n))));
    an('stZu', sid => this.zu(sid));
    an('stMelden', sid => this.raumMelden(sid));
    // Würfe der Übenden: nur entsichert; Detonation bewerten (Lage der Granate, Deckung des Werfers)
    const G = raum.granaten;
    if (G?.werfen) {
      const werfen = G.werfen.bind(G);
      G.werfen = (id, a) => {
        const u = this.u.get(id), hg = u?.id === 'handgranate' && u.phase === 'uebung', hk = u?.id === 'hk_granate' && u.phase === 'uebung' && !u.granateDrin;
        if ((hg || hk) && Array.isArray(a) && a[0] === 0 && !u.entsichert) { this.ruf(id, 'hinweis_entsichern'); return null; }
        const g = werfen(id, a);
        if (g && hg && g.art === 'granate') { g.station = id; u.entsichert = false; u.unterwegs = true; this.ruf(id, 'deckung'); this.senden(id); }
        if (g && hk && g.art === 'granate') { g.hk = id; u.entsichert = false; u.unterwegs = true; this.ruf(id, 'handgranate'); this.senden(id); }
        return g;
      };
    }
    if (G?.explodieren) { const alt = G.explodieren.bind(G); G.explodieren = g => { alt(g); if (g.station) this.detonation(g); if (g.hk) this.hkDetonation(g); }; }
    // Pappkameraden des Übungshauses: Treffer auf Zivilisten zählen als Fehler
    if (raum.dummies) raum.dummies.treffer = (dm, id) => { if (dm.gruppe === 'hk') this.hkTreffer(dm, id); };
    const uh = this.uh;
    if (uh && raum.dummies) raum.dummies.dazu(uh.scheiben.map(c => ({ x: c.x, z: c.z, w: c.w, art: 'scheibe', bild: c.bild, raum: c.raum, gruppe: 'hk', bleibt: true })));
    // Drohnen: das Zielfahrzeug hält sie auf (es ist kein Hindernis der Kollision), Zünden bewerten, Markieren der Aufklärung zählen
    const D = raum.drohnen;
    if (D?.aufprall) {
      const auf = D.aufprall.bind(D);
      D.aufprall = (a, b, nah) => {
        const t = auf(a, b, nah), ende = t ?? b, f = this.zielFz(); if (!f) return t;
        const boden = raum.welt.gelaende.terrainAn(f.x, f.z), s = fzTreffer(f, boden, 2.6, a, ende);
        return s == null ? t : { x: a.x + (ende.x - a.x) * s, y: a.y + (ende.y - a.y) * s, z: a.z + (ende.z - a.z) * s };
      };
    }
    if (D?.zuenden) { const alt = D.zuenden.bind(D); D.zuenden = sid => { const d = raum.lauf.get(sid)?.drohne, p = d && { x: d.x, y: d.y, z: d.z, art: d.art }; const ok = alt(sid); if (ok && p) this.drohneGezuendet(sid, p); return ok; }; }
    if (D?.markieren) { const alt = D.markieren.bind(D); D.markieren = (sid, a) => { const n = alt(sid, a); this.markiert(sid, a); return n; }; }
  }
  get dp() { return this.raum.welt.standDp ?? null; }
  get uh() { return this.raum.welt.standUh ?? null; }
  zielFz() { return this.raum.dummies?.liste.find(d => d.gruppe === 'dpZiel' && !d.weg) ?? null; }
  get sp() { return this.raum.welt.standSp ?? null; }
  name(sid) { return this.raum.state?.spieler?.get(sid)?.name ?? ''; }
  tafel(platz) { return platz === 'dp' ? this.dp?.tafel : platz === 'hk' ? this.uh?.tafel : this.sp?.tafel; }
  // an welcher Tafel steht l? 'sp' (Sprengplatz), 'dp' (Drohnen) oder null
  nahDran(l, sid = null) {
    for (const p of Object.keys(ST_PLAETZE)) { const t = this.tafel(p); if (t && Math.hypot(l.x - t.x, l.z - t.z) <= (p === 'dp' ? DP.reichweite : p === 'hk' ? UH.reichweite : SP.reichweite)) return p; }
    const u = sid && this.u.get(sid), t = u && this.tafel(u.platz);   // 13.12. Gregor „der Knopf ‚Zurück zur Tafel‘ funktioniert nicht“: nach der eigenen Übung steht man selten 4 m vor der Tafel – dann reicht RUECKWEG m
    return t && Math.hypot(l.x - t.x, l.z - t.z) <= RUECKWEG ? u.platz : null;
  }
  lektionen(sid, platz = 'sp') { const fertig = new Set(this.datei?.lektionen?.(this.name(sid)) ?? []); return ST_PLAETZE[platz].map(id => ({ id, fertig: fertig.has(id) })); }
  ruf(sid, e) { this.raum.clientSenden(sid, 'stRuf', e); }
  menue(sid) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.fz != null) return;
    const platz = this.nahDran(l, sid); if (!platz) { this.raum.clientSenden(sid, 'meldung', 'Zur Tafel „Sprengplatz“, „Drohnen“ oder „Häuserkampf“ gehen.'); return; }
    this.raum.clientSenden(sid, 'stMenue', { platz, lektionen: this.lektionen(sid, platz) });
  }
  start(sid, id) {
    const l = this.raum.lauf.get(sid); if (!l || l.unten || l.fz != null || !ST_LEKTIONEN.includes(id) || this.nahDran(l, sid) !== platzVon(id)) return;
    this.zu(sid, false); this.raum.sl?.zu?.(sid); this.raum.abc?.zu?.(sid);   // eine laufende Lektion endet
    this.u.set(sid, { id, platz: platzVon(id), phase: 'erklaerung', t: 0, frage: 0, richtig: 0, letzte: null, fragen: [], stufe: 0, ergebnis: null, entsichert: false, unterwegs: false, warten: false });
    this.senden(sid);
  }
  los(sid) {
    const u = this.u.get(sid); if (!u || (u.phase !== 'erklaerung' && u.phase !== 'nochmal')) return;
    if (u.id === 'sprengplatz') {
      if (this.vorf && this.vorf !== sid && this.u.get(this.vorf)?.phase === 'vorfuehrung') { this.raum.clientSenden(sid, 'meldung', 'Gerade läuft eine Vorführung – gleich nochmal versuchen.'); return; }
      this.vorf = sid; this.raum.dummies?.erneuern('sp'); Object.assign(u, { phase: 'vorfuehrung', t: 0, schritt: 0, warnT: 0 }); this.ruf(sid, 'achtung');
    } else if (u.platz === 'dp') this.drohnenUebung(sid, u);
    else if (u.platz === 'hk') this.hkUebung(sid, u);
    else { Object.assign(u, { phase: 'uebung', t: 0, ergebnis: null, entsichert: false, unterwegs: false }); this.granateGeben(sid); }
    this.senden(sid);
  }
  granateGeben(sid) { const l = this.raum.lauf.get(sid); if (l?.inv && l.inv.zaehle('granate') < 1) { l.inv.hinzu('granate', 2); if (l.w) l.w.aenderung = true; } }
  entsichern(sid) { const u = this.u.get(sid); if (u?.id !== 'handgranate' || u.phase !== 'uebung' || u.unterwegs || u.entsichert) return; u.entsichert = true; this.ruf(sid, 'entsichert'); this.senden(sid); }
  zuFragen(sid, u) { Object.assign(u, { phase: 'fragen', frage: 0, richtig: 0, letzte: null, fragen: mischen(fragenVon(u.id).length, ST.fragen, this.rnd) }); }
  antwort(sid, n) {
    const u = this.u.get(sid); if (u?.phase !== 'fragen') return;
    const f = fragenVon(u.id)[u.fragen[u.frage]], ok = !!f && f.richtig === n;
    u.letzte = { ok, frage: u.fragen[u.frage] }; if (ok) u.richtig++; u.frage++;
    if (u.frage >= u.fragen.length) { u.phase = 'ende'; u.fragenOk = u.richtig === u.fragen.length; if (u.fragenOk) { this.datei?.lektionEintragen?.(this.name(sid), u.id); if (u.id === 'hk_haus' && u.ergebnis?.e === 'gut') this.datei?.lektionEintragen?.(this.name(sid), 'hk_gut'); abzeichenSetzen(this.raum, sid); } }
    this.senden(sid);
  }
  zu(sid, melden = true) {
    if (this.vorf === sid) this.vorf = null;
    const u = this.u.get(sid); if (u?.id === 'drohne_beob' && this.beobVon === sid) { this.raum.dummies?.versetzen('dpBeob', []); this.beobVon = null; }
    if (this.hkVon === sid) this.hkVon = null;
    if (this.u.delete(sid) && melden) this.raum.clientSenden(sid, 'st', null);
  }

  // ── Paket 4: Häuserkampf ──
  hkRaeume(u) { return u.id === 'hk_granate' ? [HK.granateRaum] : this.uh.raeume.map(r => r.i); }
  hkUebung(sid, u) {
    if (this.hkVon && this.hkVon !== sid && this.u.get(this.hkVon)?.phase === 'uebung') { this.raum.clientSenden(sid, 'meldung', 'Gerade übt jemand anderes im Haus – gleich nochmal versuchen.'); return; }
    this.hkVon = sid; this.raum.dummies?.erneuern('hk');
    Object.assign(u, { phase: 'uebung', t: 0, ergebnis: null, frei: [], fehler: 0, entsichert: false, unterwegs: false, granateDrin: false });
    if (u.id === 'hk_granate') this.granateGeben(sid);
  }
  hkScheiben(r) { return this.raum.dummies?.liste.filter(d => d.gruppe === 'hk' && d.raum === r) ?? []; }
  // „Raum frei“ (Taste E): im Raum, alle Feinde dort liegen → gemeldet; sonst Fehler. Granatenübung: E entsichert, bis die Granate im Raum war
  raumMelden(sid) {
    const u = this.u.get(sid), l = this.raum.lauf.get(sid), H = this.uh; if (u?.platz !== 'hk' || u.phase !== 'uebung' || !l || !H) return;
    if (u.id === 'hk_granate' && !u.granateDrin) { if (!u.entsichert && !u.unterwegs) { u.entsichert = true; this.ruf(sid, 'entsichert'); this.senden(sid); } return; }
    const r = raumAn(H, l.x, l.z);
    if (r < 0 || !this.hkRaeume(u).includes(r)) { this.ruf(sid, 'draussen'); return; }
    if (u.frei.includes(r)) return;
    if (this.hkScheiben(r).some(d => d.bild === 'feind' && d.liegt == null)) { u.fehler++; this.ruf(sid, 'nicht_frei'); this.senden(sid); return; }
    u.frei.push(r);
    if (this.hkRaeume(u).every(i => u.frei.includes(i))) {
      const zeit = Math.round(u.t), gut = !u.fehler && (u.id === 'hk_granate' || zeit <= HK.gut);
      u.ergebnis = { e: gut ? 'gut' : 'fehler', zeit, fehler: u.fehler }; this.ruf(sid, gut ? 'haus_frei' : 'haus_frei_fehler');
      this.hkVon = null; this.zuFragen(sid, u);
    } else this.ruf(sid, 'raum_frei');
    this.senden(sid);
  }
  hkTreffer(dm, id) {
    const sid = id ?? this.hkVon, u = sid && this.u.get(sid); if (u?.platz !== 'hk' || u.phase !== 'uebung') return;
    // 14.12. keine Zivilisten mehr im Übungshaus (gemeinsam/uebungshaus.mjs) – Treffer zählen nur über „Raum frei“
  }
  hkDetonation(g) {
    const sid = g.hk, u = this.u.get(sid); if (u?.id !== 'hk_granate' || u.phase !== 'uebung') return;
    u.unterwegs = false;
    if (raumAn(this.uh, g.x, g.z) === HK.granateRaum) { u.granateDrin = true; this.ruf(sid, 'rein'); }
    else { this.ruf(sid, 'granate_daneben'); this.granateGeben(sid); }
    this.senden(sid);
  }

  // ── Paket 3: Drohnen ──
  drohneGeben(sid, art) {
    const D = this.raum.drohnen, l = this.raum.lauf.get(sid); if (!D?.stand || !l) return;
    if (D.stand(l, art) < 1) { D.setzen(l, art, 1); D.vorrat(sid, l); }
  }
  drohnenUebung(sid, u) {
    const dp = this.dp; Object.assign(u, { phase: 'uebung', t: 0, ergebnis: null, tor: 0, flugT: null, fliegt: false, gefunden: [], ziele: [], hilfe: null });
    if (u.id === 'drohne_beob') {   // drei Verstecke zufällig; nur eine Aufklärungsübung zur Zeit (die Fahrzeuge sind für alle zu sehen)
      if (this.beobVon && this.beobVon !== sid && this.u.get(this.beobVon)?.phase === 'uebung') { this.raum.clientSenden(sid, 'meldung', 'Gerade klärt jemand anderes auf – gleich nochmal versuchen.'); u.phase = 'erklaerung'; return; }
      this.beobVon = sid;
      u.ziele = mischen(dp.beob.length, DP.beobAnzahl, this.rnd).map(i => ({ ...dp.beob[i] })); u.gefunden = u.ziele.map(() => false);
      this.raum.dummies?.versetzen('dpBeob', u.ziele);
    }
    if (u.id === 'drohne_angriff') this.raum.dummies?.erneuern('dpZiel');
    if (!this.raum.drohnen?.krieg) this.raum.clientSenden(sid, 'meldung', 'Drohnen gibt es nur in der Spielart Gefecht.');
    this.drohneGeben(sid, DROHNE_FUER[u.id]);
  }
  // Takt einer Drohnenübung: Flug verfolgen (Start, Tore, Verlust)
  drohnenSchritt(sid, u, l, dt) {
    const d = l.drohne, soll = DROHNE_FUER[u.id];
    if (d && !u.fliegt) {   // gestartet
      u.fliegt = true; u.letzt = { x: d.x, y: d.y, z: d.z };
      if (d.art !== soll) { this.ruf(sid, 'falsche_drohne'); }
      else if (u.id === 'drohne_parcours') { u.tor = 0; u.flugT = 0; }
      this.senden(sid);
    }
    if (!d && u.fliegt) {   // gelandet, abgestürzt, gezündet oder abgebrochen
      u.fliegt = false; u.flugT = null;
      if (u.id === 'drohne_parcours' && u.phase === 'uebung') { u.ergebnis = { e: 'verloren', tor: u.tor }; this.ruf(sid, 'verloren'); u.tor = 0; }
      else if (u.id === 'drohne_beob' && u.phase === 'uebung') this.ruf(sid, 'verloren');
      if (u.phase === 'uebung') this.drohneGeben(sid, soll);
      this.senden(sid); return;
    }
    if (u.id === 'drohne_beob' && u.phase === 'uebung' && !u.hilfe && u.t >= DP.hilfeNach) {   // 13.12. Gregor: Suchkreise (18.12.: nach 1 min) um die noch nicht gefundenen Fahrzeuge (Mitte versetzt, damit es Suche bleibt)
      u.hilfe = u.ziele.map(p => { const w = this.rnd() * Math.PI * 2, a = this.rnd() * DP.hilfeVersatz; return [Math.round(p.x + Math.sin(w) * a), Math.round(p.z + Math.cos(w) * a)]; });
      this.ruf(sid, 'hilfe'); this.senden(sid);
    }
    if (u.id === 'drohne_beob' && u.phase === 'uebung' && u.hilfe) { const r = hilfeRadius(u.t); if (r !== u.hilfeR) { u.hilfeR = r; this.senden(sid); } }   // 18.12. Kreise schrumpfen
    if (!d || d.art !== soll || u.id !== 'drohne_parcours') return;
    u.flugT += dt;
    const dp = this.dp, t = dp.tore[u.tor], b = { x: d.x, y: d.y, z: d.z };
    if (t && torDurchflug(t, this.raum.welt.gelaende.terrainAn(t.x, t.z) + t.h, u.letzt, b)) {
      u.tor++;
      if (u.tor >= dp.tore.length) {
        const zeit = Math.round(u.flugT * 10) / 10, gut = zeit <= DP.parcoursGut;
        u.ergebnis = { e: gut ? 'gut' : 'langsam', zeit }; this.ruf(sid, gut ? 'gut' : 'langsam'); u.fliegt = false;
        this.raum.drohnen?.ende?.(sid, 'abbruch');   // Übung geschafft: die Drohne landet
        this.zuFragen(sid, u);
      } else this.ruf(sid, 'tor');
      this.senden(sid);
    }
    u.letzt = b;
  }
  drohneGezuendet(sid, p) {
    const u = this.u.get(sid); if (u?.id !== 'drohne_angriff' || u.phase !== 'uebung' || p.art !== 'fpv') return;
    const f = this.zielFz(); if (!f) return;
    const d = Math.hypot(p.x - f.x, p.z - f.z), hoch = p.y - this.raum.welt.gelaende.terrainAn(f.x, f.z), treffer = d <= 3.2 && hoch <= 4;
    u.ergebnis = { e: treffer ? 'treffer' : 'daneben', d: Math.round(d) }; u.fliegt = false; this.ruf(sid, treffer ? 'treffer' : 'daneben');
    if (treffer) this.zuFragen(sid, u); else this.drohneGeben(sid, 'fpv');
    this.senden(sid);
  }
  markiert(sid, a) {
    const u = this.u.get(sid), l = this.raum.lauf.get(sid); if (u?.id !== 'drohne_beob' || u.phase !== 'uebung' || l?.drohne?.art !== 'beob' || !Array.isArray(a)) return;
    const [x, z, r] = a.slice(0, 3).map(v => Number(v) / 100); if (![x, z, r].every(Number.isFinite)) return;
    let neu = 0;
    u.ziele.forEach((p, i) => { if (!u.gefunden[i] && Math.hypot(p.x - x, p.z - z) <= Math.max(r, DP.markR)) { u.gefunden[i] = true; neu++; } });
    if (!neu) { this.ruf(sid, 'nichts'); return; }
    if (u.gefunden.every(Boolean)) { u.ergebnis = { e: 'gut' }; this.ruf(sid, 'gut'); this.raum.drohnen?.ende?.(sid, 'abbruch'); u.fliegt = false; this.zuFragen(sid, u); }
    else this.ruf(sid, 'gefunden');
    this.senden(sid);
  }
  ausgabe(u) {
    const a = { id: u.id, platz: u.platz, phase: u.phase, t: Math.floor(u.t), frage: u.frage, richtig: u.richtig, letzte: u.letzte, fragen: u.fragen, fragenOk: u.fragenOk ?? false };
    if (u.id === 'handgranate') Object.assign(a, { stufe: u.stufe, ziel: SP.ziele[u.stufe] ?? null, entsichert: u.entsichert, unterwegs: u.unterwegs, ergebnis: u.ergebnis });
    else if (u.platz === 'hk') Object.assign(a, { frei: u.frei?.length ?? 0, raeume: this.uh ? this.hkRaeume(u).length : 0, fehler: u.fehler ?? 0, entsichert: u.entsichert, unterwegs: u.unterwegs, granateDrin: u.granateDrin, ergebnis: u.ergebnis });
    else if (u.platz === 'dp') Object.assign(a, { tor: u.tor, tore: this.dp?.tore.length ?? 0, flugT: u.flugT == null ? null : Math.floor(u.flugT), fliegt: u.fliegt, gefunden: u.gefunden?.filter(Boolean).length ?? 0, ziele: u.ziele?.length ?? 0, ergebnis: u.ergebnis,
      kreise: u.phase === 'uebung' && u.hilfe ? u.hilfe.filter((_, i) => !u.gefunden[i]).map(([x, z]) => [x, z, hilfeRadius(u.t)]) : null });
    else Object.assign(a, { warten: u.warten, schritt: u.schritt ?? 0 });
    return a;
  }
  senden(sid) { const u = this.u.get(sid); if (u) this.raum.clientSenden(sid, 'st', this.ausgabe(u)); }

  // Detonation einer Übungsgranate: im Zielkreis? Werfer in Deckung (hinter der Wand oder liegend)?
  detonation(g) {
    const sid = g.station, u = this.u.get(sid), l = this.raum.lauf.get(sid), sp = this.sp; if (!u || u.phase !== 'uebung' || !l || !sp) return;
    u.unterwegs = false;
    const Z = sp.ziele[u.stufe], d = Math.hypot(g.x - Z.x, g.z - Z.z), W = sp.wand, ex = Math.sin(W.w), ez = Math.cos(W.w);
    const weit = (g.x - W.x) * ex + (g.z - W.z) * ez, liegt = l.anim === 'liegen' || l.anim === 'kriechen', gedeckt = hinterWand(sp, l.x, l.z) || (liegt && Math.hypot(l.x - g.x, l.z - g.z) > GRANATE.radius);
    let e;
    if (!gedeckt) e = 'ohne_deckung';
    else if (d <= Z.r) e = 'gut';
    else if (Math.abs(weit - Z.ab) > Math.abs((g.x - W.x) * ez - (g.z - W.z) * ex)) e = weit < Z.ab ? 'zu_kurz' : 'zu_weit';
    else e = 'daneben';
    u.ergebnis = { e, ab: Math.round(weit), d: Math.round(d * 10) / 10 }; this.ruf(sid, e);
    if (e === 'gut') { u.stufe++; if (u.stufe === 2 && this.datei?.lektionEintragen?.(this.name(sid), 'hg25')) abzeichenSetzen(this.raum, sid); if (u.stufe >= SP.ziele.length) this.zuFragen(sid, u); }   // 14.12. 25 m geschafft = Silber (gemeinsam/vorteile.mjs)
    this.granateGeben(sid); this.senden(sid);
  }

  // Vorführung des Sprengplatzes (ein Takt)
  vorfuehrung(sid, u, dt) {
    const r = this.raum, sp = this.sp, A = ST.ablauf, jetzt = u.t;
    const drin = [...r.lauf.values()].some(q => !q.unten && imGefahrenbereich(sp, q.x, q.z, SP.absperrung + 1));
    u.warten = drin && (jetzt < A.wurf || (jetzt >= A.artAn && jetzt < A.pfeifen));   // gleich knallt es: erst wenn alle draußen sind (fliegt die Granate schon, geht es weiter)
    if (u.warten) { if ((u.warnT -= dt) <= 0) { u.warnT = ST.warnTakt; this.ruf(sid, 'warnung_gefahrenbereich'); this.senden(sid); } return; }
    u.warnT = 0; u.t += dt;
    const schritt = (bei, f) => { if (jetzt < bei && u.t >= bei) f(); };
    schritt(A.wurf, () => { u.schritt = 1; this.handgranate(); this.ruf(sid, 'zaehlen'); });
    schritt(A.hgDanach, () => { u.schritt = 2; this.ruf(sid, 'handgranate_danach'); });
    schritt(A.artAn, () => { u.schritt = 3; this.ruf(sid, 'artillerie_an'); });
    schritt(A.pfeifen, () => { for (const q of r.lauf.keys()) this.ruf(q, 'pfeifen'); });
    schritt(A.einschlag, () => { u.schritt = 4; this.artillerie(); });
    schritt(A.artDanach, () => this.ruf(sid, 'artillerie_danach'));
    schritt(A.ansehen, () => { Object.assign(u, { phase: 'ansehen', t: 0, warst: false }); this.vorf = null; this.ruf(sid, 'ansehen'); });
    if (u.phase !== 'vorfuehrung' || (u.t | 0) !== (jetzt | 0)) this.senden(sid);
  }
  handgranate() {
    const sp = this.sp, w = sp.werfer, G = this.raum.granaten;
    const ok = G?.wurfVon?.({ id: 'brandl', x: w.x, z: w.z, seite: 'bw' }, { x: w.x, z: w.z, eb: 0 }, sp.mitte, 'granate');
    if (!ok) { const E = this.raum.einschlaege, y = this.raum.welt.gelaende.terrainAn(sp.mitte.x, sp.mitte.z); E?.ausloesen(sp.mitte.x, y + 0.2, sp.mitte.z, 1); E?.sprengen(sp.mitte.x, sp.mitte.z, { radius: GRANATE.radius, soldat: GRANATE.schaden, spieler: GRANATE.spieler }, null, 'Handgranate (Vorführung)'); }
  }
  artillerie() {
    const sp = this.sp, E = this.raum.einschlaege; if (!E) return;
    const a = this.rnd() * Math.PI * 2, x = sp.mitte.x + Math.sin(a) * ST.artVersatz, z = sp.mitte.z + Math.cos(a) * ST.artVersatz, y = this.raum.welt.gelaende.terrainAn(x, z);
    // 13.12. Gregor „Wirkung der Artilleriegranate verstärken“: volle Stärke und der Wirkradius der echten Granate (server/aufklaerung.mjs ART) – die Dummys
    // fallen bis 25 m, Splitterlöcher weiter draußen; Menschen nimmt die Vorführung nichts (sie stehen hinter der Mauer, gesperrt ist nur SP.absperrung)
    E.ausloesen(x, y + 0.2, z, 3); E.sprengen(x, z, { radius: ART.radius, soldat: 0, spieler: 0 }, null, 'Artillerie (Vorführung)');
  }

  schritt(dt) {
    this.zeit += dt;
    for (const [sid, u] of this.u) {
      const l = this.raum.lauf.get(sid), T = this.tafel(u.platz), sp = this.sp;
      if (!l || !T) { this.zu(sid, false); continue; }
      if (l.unten) { this.zu(sid); continue; }   // am Boden
      if (Math.hypot(l.x - T.x, l.z - T.z) > (ST.abbruch[u.platz] ?? 55)) { this.zu(sid); this.raum.clientSenden(sid, 'meldung', 'Übung abgebrochen'); continue; }   // weggegangen
      if (u.platz === 'hk') { if (u.phase === 'uebung') { const vorher = u.t | 0; u.t += dt; if ((u.t | 0) !== vorher) this.senden(sid); } continue; }
      if (u.platz === 'dp') { if (u.phase === 'uebung') { const vorher = u.t | 0; u.t += dt; this.drohnenSchritt(sid, u, l, dt); if (u.phase === 'uebung' && (u.t | 0) !== vorher && u.fliegt && u.id === 'drohne_parcours') this.senden(sid); } continue; }
      if (u.phase === 'vorfuehrung') { this.vorfuehrung(sid, u, dt); continue; }
      if (u.phase === 'ansehen') {
        const vorher = u.t | 0; u.t += dt;
        if (Math.hypot(l.x - sp.mitte.x, l.z - sp.mitte.z) < ST.nah) u.warst = true;
        if ((u.warst && u.t >= ST.ansehenMin && this.nahDran(l)) || u.t >= ST.ansehenMax) { this.ruf(sid, 'ansehen_ende'); this.zuFragen(sid, u); this.senden(sid); }
        else if ((u.t | 0) !== vorher) this.senden(sid);
        continue;
      }
      if (u.phase === 'uebung') { const vorher = u.t | 0; u.t += dt; if ((u.t | 0) !== vorher && (u.t | 0) % 5 === 0) this.senden(sid); }
    }
  }
}
