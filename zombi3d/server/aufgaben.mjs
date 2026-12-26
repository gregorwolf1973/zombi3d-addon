// Gemeinsame Aufgaben (Prinzip aus dem 2D-Vorbild zombies-addon/zombies/server/aufgaben.mjs: Vorrat an Aufgabenarten mit ziel/text/stand, Ziele wachsen mit
// der Spielerzahl, ein Fortschritt für die ganze Gruppe; hier ohne Evakuierung, dafür mit Belohnung und laufendem Nachschub).
// Bis zu AUFGABEN_MAX (3) laufen gleichzeitig; ist eine erledigt, bekommt JEDER Spieler die Belohnung ins Inventar (was nicht passt, fällt vor die Füße),
// und nach der eingestellten Pause kommt eine neue. Einstellungen je Level (Verwaltung): aufgabenAnzahl, aufgabenBelohnung, aufgabenUmfang, aufgabenPause.
// Arten (an die 3D-Welt angepasst): zombies (erledigen), suchen (N Behälter einer Sorte), haus (Möbel in einem markierten Haus), fahrzeug (Kofferraum eines
// Sonderfahrzeugs), erkunden (Sonderfahrzeug ohne Kofferraum erreichen), bringen (Gegenstände zur Waffenkiste in der Kirche tragen: wer sie im Inventar
// hat und an der Kiste steht, gibt sie ab), retten (Mitspieler wiederbeleben, ab 2 Spielern).
// 0.94.0 Gregor: im Krieg (spielart 'gefecht') gelten statt dieser Arten die Aufträge aus server/auftraege.mjs (Zerstören, Halten, Abholpunkt, Gefangene) – nur für die Bundeswehr.
// Server → Client: 'aufgaben' [{ id, sym, text, f, z, ok, ort?: [x, z], bel? }] an alle bei jeder Änderung und beim Beitritt (nicht im Schema: wenige kleine Nachrichten).
import { UA_RUF } from '../gemeinsam/geplauder.mjs';
import { GEGENSTAENDE, BEHAELTER_ARTEN, GEFECHT_OHNE } from '../gemeinsam/gegenstaende.mjs';
import { fahrzeugArt } from '../gemeinsam/fahrzeuge.mjs';
import { fund, ziehe } from './fundtabellen.mjs';
import { AUFTRAEGE, auftragsFahrzeuge, auftragsTrupps, besuchen, verschont, AUFTRAG_BELOHNUNG, BEFREIEN_M, BEFREIEN_S, bwSpieler, funk } from './auftraege.mjs';
import { gegenwehr } from './gegenwehr.mjs';
import { aktionStarten } from './aktionen.mjs';   // 0.94.0 Aufträge im Krieg
import { stufe } from '../gemeinsam/gegner.mjs';

export const AUFGABEN_MAX = 3;
export const ABGABE_M = 3.5;       // m um die Waffenkiste: hier werden gesuchte Gegenstände abgegeben
export const ERKUNDEN_M = 7;       // m: so nah muss ein Spieler an das Fahrzeug
const TAKT = 0.5, FERTIG_ZEIGEN = 8, HAUS_FERN = 70, HAUS_WEIT = 220, FAHRZEUG_FERN = 50;   // Haus: 70–220 m von der Kirche (gibt es dort keins, jedes ab 70 m)
// Belohnung: Würfe aus dieser Tabelle ('mun' = Munition einer zufälligen Art wie bei den Funden), Zahl = Wert der Aufgabe × Einstellung
export const BELOHNUNG = ['mun', 'mun', 'mun', 'mun', 'verband', 'verband', 'medikit'];

const SUCH = [
  { k: 'auto', arten: ['auto'], name: 'Kofferräume', grund: 3, je: 1 },
  { k: 'garage', arten: ['garage'], name: 'Garagen', grund: 4, je: 1 },
  { k: 'tonne', arten: ['tonne'], name: 'Mülltonnen', grund: 6, je: 2 },
  { k: 'kiste', arten: ['kiste'], name: 'Kistenstapel', grund: 3, je: 1 },
  { k: 'moebel', innen: true, name: 'Möbel in Häusern', grund: 8, je: 2 },
];
const BRING = [
  { ding: 'benzin', name: 'Benzinkanister', grund: 2, je: 1, max: 4 },
  { ding: 'benzin', name: 'Benzinkanister', grund: 2, je: 1, max: 4 },
  { ding: 'messer', name: 'Messer', grund: 2, je: 0, max: 2 },
  { ding: 'schlaeger', name: 'Baseballschläger', grund: 2, je: 0, max: 2 },
];
const FAHRZEUG_NAME = { feuerwehr: 'das Feuerwehrauto', polizei: 'den Streifenwagen', iveco: 'den Lieferwagen', 
  bus: 'den Bus', rtw: 'den Rettungswagen', leopard: 'den Kampfpanzer', marder: 'den Schützenpanzer', unimog: 'den Unimog' };

const stueck = (grund, je, n, u, max = 999) => Math.max(1, Math.min(max, Math.round((grund + je * (n - 1)) * u)));
const wahl = (liste, rnd) => liste[Math.floor(rnd() * liste.length)];

// Aufgabenvorrat. neu(s, rnd) → Daten der Aufgabe { …, ort? } oder null (geht gerade nicht); ziel(d, n, u): n = Spielerzahl, u = Umfang (Faktor);
// stand(d, s) = Fortschritt; durchsucht(d, b) zählt einen frisch durchsuchten Behälter; ab = Mindestzahl Spieler; wert = Größe der Belohnung
export const ARTEN = {
  zombies: {
    sym: '🧟', wert: 2,
    neu: s => ({ basis: s.raum.zombies.besiegt ?? 0 }),
    ziel: (d, n, u) => stueck(12, 4, n, u),
    text: (d, z) => `Erledigt ${z} Zombies`,
    stand: (d, s) => (s.raum.zombies.besiegt ?? 0) - d.basis,
  },
  suchen: {
    sym: '🔍', wert: 2,
    neu: (s, rnd) => ({ v: wahl(SUCH, rnd).k, n: 0 }),
    ziel: (d, n, u) => { const v = SUCH.find(x => x.k === d.v); return stueck(v.grund, v.je, n, u); },
    text: (d, z) => `Durchsucht ${z} ${SUCH.find(x => x.k === d.v).name}`,
    stand: d => d.n,
    durchsucht: (d, b) => { const v = SUCH.find(x => x.k === d.v); if (v.innen ? BEHAELTER_ARTEN[b.art]?.innen : v.arten.includes(b.art)) d.n++; },
  },
  haus: {
    sym: '🏠', wert: 3,
    neu: (s, rnd) => {
      const frei = s.haeuser.map(h => ({ h, ids: h.ids.filter(id => s.raum.behaelter.liste.get(id)?.inhalt === null) })).filter(x => x.ids.length >= 2 && s.fern(x.h, HAUS_FERN));
      if (!frei.length) return null;
      const nah = frei.filter(x => !s.fern(x.h, HAUS_WEIT)), { h, ids } = wahl(nah.length ? nah : frei, rnd);
      return { nr: h.nr, soll: Math.min(3, ids.length), n: 0, ort: { x: h.x, z: h.z } };
    },
    ziel: d => d.soll,
    text: (d, z) => `Durchsucht ${z} Möbel im markierten Haus`,
    stand: d => d.n,
    durchsucht: (d, b) => { if (b.haus === d.nr && b.innen) d.n++; },
  },
  fahrzeug: {
    sym: '🚒', wert: 2,
    neu: (s, rnd) => {
      const frei = s.fahrzeuge.filter(f => f.bid && s.raum.behaelter.liste.get(f.bid)?.inhalt === null && s.fern(f, FAHRZEUG_FERN));
      if (!frei.length) return null;
      const f = wahl(frei, rnd); return { bid: f.bid, art: f.art, n: 0, ort: { x: f.x, z: f.z } };
    },
    ziel: () => 1,
    text: d => `Durchsucht ${FAHRZEUG_NAME[d.art]} (Kofferraum)`,
    stand: d => d.n,
    durchsucht: (d, b) => { if (b.id === d.bid) d.n++; },
  },
  erkunden: {
    sym: '🧭', wert: 1,
    neu: (s, rnd) => {
      const frei = s.fahrzeuge.filter(f => !f.bid && s.fern(f, FAHRZEUG_FERN) && f.art !== s.zuletztErkundet);
      if (!frei.length) return null;
      const f = wahl(frei, rnd); s.zuletztErkundet = f.art; return { art: f.art, n: 0, ort: { x: f.x, z: f.z } };
    },
    ziel: () => 1,
    text: d => `Erkundet ${FAHRZEUG_NAME[d.art]}`,
    stand: d => d.n,
    schritt: (d, s) => { if (!d.n && s.lebende().some(l => Math.hypot(l.x - d.ort.x, l.z - d.ort.z) <= ERKUNDEN_M)) d.n = 1; },
  },
  bringen: {
    sym: '📦', wert: 3,
    neu: (s, rnd) => { const v = wahl(s.raum.bogen?.an ? BRING.filter(x => x.ding !== 'benzin') : BRING.filter(x => !(s.raum.einst.spielart === 'gefecht' && GEFECHT_OHNE.has(x.ding))), rnd);   // mit Drei-Tage-Bogen: Benzin gehört dem letzten Tag
      return { ding: v.ding, n: 0, ort: { x: s.raum.kiste.x, z: s.raum.kiste.z } }; },
    ziel: (d, n, u) => { const v = BRING.find(x => x.ding === d.ding); return stueck(v.grund, v.je, n, u, v.max); },
    text: (d, z) => `Bringt ${z} ${BRING.find(x => x.ding === d.ding).name} zur Waffenkiste in der Kirche`,
    stand: d => d.n,
    schritt: (d, s, a) => s.abgabe(a),
  },
  retten: {
    sym: '⛑️', wert: 2, ab: 2,
    neu: () => ({ n: 0 }),
    ziel: () => 1,
    text: () => 'Belebt einen Mitspieler wieder',
    stand: d => d.n,
  },
};

// Belohnung als Liste [{ id, n }]: anzahl Würfe, gleiche Dinge zusammengefasst
export function belohnung(anzahl, rnd, tabelle = BELOHNUNG) {
  const aus = [];
  for (let i = 0; i < anzahl; i++) { const f = fund(ziehe(tabelle, rnd), rnd); if (!f) continue; const s = aus.find(e => e.id === f.id); if (s) s.n += f.n; else aus.push(f); }
  return aus;
}
export const belohnungText = liste => liste.map(e => (e.n > 1 ? `${e.n} × ` : '') + GEGENSTAENDE[e.id].name).join(', ');

const RUNDE_BASIS = new WeakMap();   // 0.99.45 raum.einst.truppen → eingestellte Werte vor der Steigerung
export class AufgabenSystem {
  constructor(raum) {
    this.raum = raum; this.liste = []; this.pausen = []; this.nr = 0; this.t = TAKT; this.rnd = Math.random; this.letzte = ''; this.geaendert = false; this.dt = TAKT; this.seiten = new Map();
    this.runde = 1; this.erfuellt = 0; this.tObj = null; this.tRunde = 0;   // 0.99.45 Runden (Krieg); tRunde 0: beim ersten Schritt die eingestellten Werte (wieder) herstellen
    if (this.krieg) this.pausen.push(this.auftragPause());   // im Krieg kommt der erste Auftrag nach der Pause
    const fz = raum.feldzug?.stand(); if (fz) { this.runde = fz.runde; this.erfuellt = fz.erfuellt; }   // 24.12. Feldzug: gespeicherter Fortschritt im Gebiet
    const welt = raum.welt;
    // begehbare Häuser mit ihren Möbelbehältern (Ort = vor der Haustür) und die Sonderfahrzeuge (mit Kofferraum: bid)
    const jeHaus = new Map();
    for (const b of raum.behaelter.liste.values()) if (b.innen && b.haus !== undefined) (jeHaus.get(b.haus) ?? jeHaus.set(b.haus, []).get(b.haus)).push(b.id);
    this.haeuser = (welt.innen?.haeuser ?? []).filter(h => !h.plan.halle && jeHaus.has(h.nr)).map(h => {
      const t = h.plan.tueren.find(x => x.haus) ?? { x: (h.bbox[0] + h.bbox[2]) / 2, z: (h.bbox[1] + h.bbox[3]) / 2 };
      return { nr: h.nr, ids: jeHaus.get(h.nr), x: t.x, z: t.z };
    });
    this.fahrzeuge = (welt.autos ?? []).map((a, i) => ({ art: fahrzeugArt(a, i), x: a.x, z: a.z, bid: raum.behaelter.liste.has('a' + i) ? 'a' + i : null })).filter(f => FAHRZEUG_NAME[f.art]);
  }

  get einst() { return this.raum.einst; }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  arten() { return this.krieg ? AUFTRAEGE : ARTEN; }
  auftragPause() { return Math.max(0, Number(this.einst.truppen?.auftragPause) || 0); }
  spielerZahl() { return Math.max(1, this.raum.lauf.size); }
  lebende() { return [...this.raum.lauf.values()].filter(l => !l.unten); }
  fern(o, m) { return Math.hypot(o.x - this.raum.kiste.x, o.z - this.raum.kiste.z) >= m; }
  soll() {
    if (this.krieg) { const T = this.einst.truppen ?? {}; return T.auftraege === false || !bwSpieler(this).length || this.raum.einsatz?.endkampf || this.raum.einsatz?.vorbei ? 0 : Math.max(1, Math.min(2, Math.round(Number(T.auftragAnzahl) || 1))); }   // 0.94.0
    return Math.max(0, Math.min(AUFGABEN_MAX, Math.round(Number(this.einst.aufgabenAnzahl) || 0)));
  }
  offene() { return this.liste.filter(a => !a.ok); }
  schonzeit(g) { return this.krieg && this.offene().some(a => auftragsFahrzeuge([a]).includes(g) && verschont(a, g)); }   // 26.12. server/kriegswaffen.mjs panzerTreffer: noch war kein Spieler dort
  auftragsTrupps() { return this.krieg ? auftragsTrupps(this.offene()) : null; }   // server/gegner.mjs
  schutzFahrzeuge() { return this.krieg ? auftragsFahrzeuge(this.offene()) : []; }   // 26.12. server/aufklaerung.mjs

  // Neue Aufgabe einer Art, die gerade nicht läuft (nicht die zuletzt erledigte, wenn es anders geht); art = bestimmte Art (Tests, Werkzeuge)
  ziehen(art = null) {
    const n = this.spielerZahl(), aktiv = new Set(this.offene().map(a => a.art));
    const ARTEN = this.arten();
    let kandidaten = art ? [art] : Object.keys(ARTEN).filter(k => !aktiv.has(k) && n >= (ARTEN[k].ab ?? 1));
    for (let i = kandidaten.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [kandidaten[i], kandidaten[j]] = [kandidaten[j], kandidaten[i]]; }
    if (kandidaten.length > 1) kandidaten = [...kandidaten.filter(k => k !== this.letzte), ...kandidaten.filter(k => k === this.letzte)];
    for (const k of kandidaten) {
      const A = ARTEN[k], d = A?.neu(this, this.rnd); if (!d) continue;
      const a = { id: String(++this.nr), art: k, sym: A.sym, wert: A.wert, d, ort: d.ort ?? null, f: 0, ok: false, bel: '' };
      a.ziel = A.ziel(d, n, this.umfang()); a.text = A.text(d, a.ziel, this);
      this.liste.push(a); this.geaendert = true; A.start?.(d, this);
      return a;
    }
    return null;
  }
  umfang() { const u = Number(this.einst.aufgabenUmfang); return u > 0 ? u : 1; }

  // Ereignisse aus dem Spiel
  durchsucht(sid, b) { for (const a of this.offene()) this.arten()[a.art]?.durchsucht?.(a.d, b); this.t = TAKT; }   // gleich im nächsten Schritt auswerten
  belebt() { for (const a of this.offene()) if (a.art === 'retten' && !this.krieg) a.d.n++; this.t = TAKT; }

  // 0.94.0 Gefangene befreien (E bei einem Gefangenen, Aktion 'befreien' ~3 s; Nachricht 'befreien' [Nr des Soldaten])
  befreienStart(sid, id) {
    const l = this.raum.lauf.get(sid); if (!this.krieg || !l || l.unten || l.fz != null || l.aktion || (l.seite ?? 'bw') === 'n') return false;
    const z = this.raum.zombies.liste.get(String(id));
    if (!z?.gefangen || z.tot || Math.hypot(z.x - l.x, z.z - l.z) > BEFREIEN_M + 0.5) return false;
    return aktionStarten(this.raum, sid, 'befreien', BEFREIEN_S, { gid: z.id });
  }
  befreit(sid, gid) {
    const l = this.raum.lauf.get(sid); if (!l) return;
    for (const a of this.offene()) if (a.art === 'gefangene' && AUFTRAEGE.gefangene.befreit(a.d, this, sid, gid)) { this.raum.clientSenden(sid, 'meldung', `Kamerad befreit (${a.d.frei}/${a.d.anzahl}) – er schließt sich dir an`); this.t = TAKT; }
  }
  // Testmenü: für einen Auftrag der Art `art` Platz schaffen (läuft die Art schon, wird sie ersetzt; sonst fällt der älteste weg, wenn alle Plätze belegt sind)
  platzMachen(art) {
    const A = this.arten(), o = this.offene(), gleiche = o.find(a => a.art === art), weg = gleiche ?? (o.length >= this.soll() ? o[0] : null);
    if (weg) { A[weg.art]?.aufraeumen?.(weg.d, this); this.liste.splice(this.liste.indexOf(weg), 1); this.geaendert = true; }
  }
  // Test und Werkzeug (Testmenü „Auftrag erledigen“): alle offenen Aufträge gelten als erfüllt
  erledigen() { for (const a of this.offene()) a.d.erzwungen = true; this.t = TAKT; return this.offene().length; }
  // Auftrag gescheitert: Meldung, Aufräumen, Pause, neuer Auftrag
  scheitern(a, grund) {
    console.log(`[auftrag] gescheitert: ${a.art} „${a.text}“ ${a.f}/${a.ziel}${grund ? ' – ' + grund : ''}`);   // 24.12. fürs Nachsehen, wenn etwas „nicht gezählt“ wurde
    this.arten()[a.art]?.aufraeumen?.(a.d, this);
    this.liste.splice(this.liste.indexOf(a), 1); this.geaendert = true; this.letzte = a.art;
    this.pausen.push(this.krieg ? this.auftragPause() : Math.max(0, Number(this.einst.aufgabenPause) || 0));
    if (this.krieg) funk(this, `Auftrag gescheitert: ${a.text}${grund ? ' – ' + grund : ''}. Ende.`); else this.raum.broadcast('meldung', `❌ Aufgabe gescheitert: ${a.text}`);
  }

  // Bringen: wer lebt, an der Waffenkiste steht und das Gesuchte im Inventar hat, gibt es ab (höchstens so viel, wie noch fehlt)
  abgabe(a) {
    const k = this.raum.kiste, d = a.d;
    for (const [sid, l] of this.raum.lauf) {
      const fehlt = a.ziel - d.n; if (fehlt <= 0) return;
      if (l.unten || (l.ebene ?? 0) !== 0 || Math.hypot(l.x - k.x, l.z - k.z) > ABGABE_M) continue;
      const m = l.inv.entferne(d.ding, fehlt); if (m < 1) continue;
      d.n += m;
      this.raum.clientSenden(sid, 'meldung', `${m > 1 ? m + ' × ' : ''}${GEGENSTAENDE[d.ding].name} abgegeben (${Math.min(d.n, a.ziel)}/${a.ziel})`);
    }
  }

  fertig(a) {
    a.ok = true; a.f = a.ziel; a.weg = FERTIG_ZEIGEN; this.geaendert = true; this.letzte = a.art;
    this.raum.evak?.aufgabe(); this.raum.punkte?.aufgabe();
    const A = this.arten()[a.art]; A.aufraeumen?.(a.d, this);
    this.pausen.push(this.krieg ? this.auftragPause() : Math.max(0, Number(this.einst.aufgabenPause) || 0));
    const faktor = Number(this.einst.aufgabenBelohnung) || 0;
    // Krieg: Belohnung aus der Kriegstabelle; Aufträge mit `boden` (Nachschub-LKW) haben sie schon am Boden abgeladen
    const liste = A.boden ? [] : faktor > 0 ? belohnung(Math.max(1, Math.round(a.wert * faktor)), this.rnd, this.krieg ? AUFTRAG_BELOHNUNG : BELOHNUNG) : [];
    for (const l of this.raum.lauf.values()) {
      if (this.krieg && (l.seite ?? 'bw') === 'n') continue;
      for (const e of liste) { const k = l.inv.hinzu(e.id, e.n); if (k < e.n) this.raum.boden.legeHin({ id: e.id, n: e.n - k }, l.x, l.z, l.ebene ?? 0); }
      l.w.aenderung = true;
    }
    a.bel = A.boden ? 'Nachschub liegt am Boden' : belohnungText(liste);
    if (this.krieg) funk(this, `Auftrag erfüllt: ${a.text}${a.bel ? ` – ${a.bel}` : ''}. Ende.`);
    console.log(`[auftrag] erfüllt: ${a.art} „${a.text}“`, this.krieg ? this.erfuellt + 1 : '');
    if (this.krieg) { this.rundeZaehlen(); for (const l of this.raum.lauf.values()) if (!l.bot && (l.seite ?? 'bw') === 'bw' && this.raum.geplauder?.uaRuf?.(l, UA_RUF.nachAuftrag)) break; }   // 24.12. „Slawa Ukrajini!“
    else this.raum.broadcast('meldung', `✅ Aufgabe erledigt: ${a.text}${a.bel ? ` – Belohnung für alle: ${a.bel}` : ''}`);
  }

  // 24.12. ein zurückgeworfener Einbruch zählt wie ein erfüllter Auftrag (server/grossangriff.mjs ZAEHLT)
  einbruchAbgewehrt(pkt) {
    if (!this.krieg) return; const n = this.proRunde, f = n ? this.erfuellt % n + 1 : 0;
    funk(this, n ? `Einbruch bei ${pkt} zurückgeworfen – zählt als erfüllter Auftrag (${f} von ${n}). Ende.` : `Einbruch bei ${pkt} zurückgeworfen. Ende.`);
    console.log(`[auftrag] erfüllt: einbruch „${pkt}“`, this.erfuellt + 1); this.rundeZaehlen();
  }

  // 0.99.45 Paket B: nach je `rundeAuftraege` erfüllten Aufträgen die nächste Runde – mehr Gegner, kürzere Abstände; seit 0.99.81 nach `siegRunden` Runden der Endkampf
  get proRunde() { return Math.max(0, Math.round(Number(this.einst.truppen?.rundeAuftraege) || 0)); }
  rundeZaehlen() {
    this.erfuellt++; this.geaendert = true; const n = this.proRunde; this.raum.feldzug?.merken(this.erfuellt);
    if (!n || this.erfuellt % n) return;
    if (this.raum.einsatz?.rundeGeschafft(this.runde)) return;   // 0.99.81 letzte Runde geschafft: Endkampf statt nächster Runde (server/einsatz.mjs)
    this.runde++; this.verschaerfen();
    funk(this, `Lage verschärft sich: Runde ${this.runde}. Der Feind zieht Kräfte zusammen – mehr Infanterie, mehr Panzer, mehr Artillerie. Ende.`);
  }
  // wirkt auf raum.einst.truppen (Kopie der eingestellten Werte merken; neue Einstellungen aus der Verwaltung gelten als neue Grundlage)
  verschaerfen() {
    const T = this.einst.truppen; if (!T) return;
    if (T !== this.tObj) { this.tObj = T; this.tRunde = 0; }
    if (this.tRunde === this.runde) return;
    let B = RUNDE_BASIS.get(T); if (!B) RUNDE_BASIS.set(T, (B = { ...T }));   // eingestellte Werte je Objekt (ein neues Spiel beginnt wieder mit ihnen)
    const S = stufe(B), f = (1 + (Number(B.rundeSteigerung ?? 25) / 100) * (this.runde - 1)) * S.mehr, mal = (k, max) => { if (Number.isFinite(B[k])) T[k] = Math.min(Math.max(max, B[k]), Math.round(B[k] * f)); }, durch = (k, min) => { if (Number(B[k]) > 0) T[k] = Math.max(Math.min(min, B[k]), Math.round(B[k] / f)); };   // Grenzen nur für die Steigerung
    mal('grund', 40); mal('jeSpieler', 30); mal('haeuser', 30); mal('gaMann', 20); mal('koT80', 4); mal('gaT80', 3);
    if (B.hoechstens > 0) T.hoechstens = Math.max(1, Math.round(B.hoechstens * Math.min(1, S.mehr)));   // 24.12. eine Grenze bleibt eine Grenze: sie wächst nicht mit den Runden, nur „leicht“ senkt sie
    if (Number.isFinite(B.trupp)) T.trupp = Math.max(2, Math.min(10, B.trupp + Math.floor((this.runde - 1) / 2) + S.trupp));   // 0.99.81 Schwierigkeit: ±1 Mann
    if (Number.isFinite(B.linie)) this.linieSetzen(this.raum.feldzug?.linie(B.linie, this.runde) ?? B.linie);
    durch('kolonne', 90); durch('grossangriff', 180); durch('einschlag', 45); durch('aufklaerung', 90); durch('vrAlle', 60); durch('abstand', 5);
    this.tRunde = this.runde;
  }
  // 24.12. Feldzug in Geretsried: Die Demarkationslinie rückt je Runde näher (gemeinsam/feldzug.mjs); Karte, Sperren und Kriegsschäden folgen ihr
  linieSetzen(m) {
    const T = this.einst.truppen, r = this.raum; if (T.linie === m) return;
    T.linie = m; if (!r.gegner || !r.hinterland) return;   // beim Anlegen des Raums lesen alle den neuen Wert selbst
    r.broadcast('front', r.gegner.front); r.hinterland.einstellungenGeaendert();
  }
  rundeEintrag() {
    const n = this.proRunde; if (!this.krieg || !n) return null;
    if (this.raum.einsatz?.an) return this.raum.einsatz.eintrag(this);   // 0.99.81 „Runde 2 von 3“, Endkampf
    return { id: 'runde', sym: '🎖️', text: `Runde ${this.runde}: erfüllte Aufträge bis zur nächsten`, f: this.erfuellt % n, z: n, ok: 0 };
  }

  schritt(dt) {
    for (const a of this.offene()) this.arten()[a.art]?.takt?.(a.d, this, dt);   // je Takt (Bergen: Büffel dreht auf der Stelle)
    if (this.nachlauf?.length) this.nachlauf = this.nachlauf.filter(f => !f(dt));   // was nach dem Auftrag noch wegfährt
    this.t += dt; if (this.t < TAKT) return;
    if (this.krieg && (this.einst.truppen !== this.tObj || this.tRunde !== this.runde)) this.verschaerfen();   // Spielbeginn bzw. neue Werte aus der Verwaltung: Runde darauf anwenden
    const vergangen = this.t; this.t = 0; this.dt = vergangen;
    if (!this.raum.lauf.size) return;   // niemand da: alles ruht
    const ARTEN_ = this.arten(), n = this.spielerZahl(), soll = this.soll(), u = this.umfang();
    this.pausen = this.pausen.map(p => p - vergangen).filter(p => p > 0);
    const vorher = this.liste.length;
    this.liste = this.liste.filter(a => (a.ok ? (a.weg -= vergangen) > 0 : !!ARTEN_[a.art] && n >= (ARTEN_[a.art].ab ?? 1)));   // Erledigtes verschwindet nach kurzer Anzeige; „retten“ entfällt allein
    while (this.offene().length + this.pausen.length > soll && this.pausen.length) this.pausen.pop();           // Anzahl in der Verwaltung gesenkt
    while (this.offene().length > soll) { const a = this.offene().at(-1); ARTEN_[a.art]?.aufraeumen?.(a.d, this); this.liste.splice(this.liste.lastIndexOf(a), 1); }
    if (this.liste.length !== vorher) this.geaendert = true;
    while (this.offene().length + this.pausen.length < soll && this.ziehen()) { /* auffüllen */ }
    if (this.krieg) gegenwehr(this);
    for (const a of this.offene()) {
      const A = ARTEN_[a.art]; if (this.krieg) besuchen(this, a);
      A.schritt?.(a.d, this, a);
      if (a.d.fehl) { this.scheitern(a, a.d.fehl); continue; }
      const ziel = A.ziel(a.d, n, u), f = Math.max(0, Math.min(ziel, a.d.erzwungen ? ziel : A.stand(a.d, this))), text = A.text(a.d, ziel, this), ort = a.d.ort ?? null;
      if (ziel !== a.ziel || f !== a.f || text !== a.text || (ort && (ort.x !== a.ort?.x || ort.z !== a.ort?.z))) { Object.assign(a, { ziel, f, text, ort }); this.geaendert = true; }
      if (f >= ziel && (A.bereit?.(a.d, this) ?? true)) this.fertig(a);
    }
    if (this.krieg) for (const [sid, l] of this.raum.lauf) { const bw = (l.seite ?? 'bw') !== 'n'; if (this.seiten.get(sid) !== bw) { this.seiten.set(sid, bw); this.geaendert = true; } }   // 0.94.0 Seitenwechsel: Liste neu verteilen
    if (this.geaendert) { this.geaendert = false; this.senden(); }
  }

  // 0.94.0 im Krieg bekommt nur die Bundeswehr die Aufträge (Seite N eine leere Liste)
  senden() {
    if (!this.krieg) { this.raum.broadcast('aufgaben', this.ausgabe()); return; }
    const liste = this.ausgabe();
    for (const c of this.raum.clients ?? []) c.send('aufgaben', (this.raum.lauf.get(c.sessionId)?.seite ?? 'bw') === 'n' ? [] : liste);
  }
  ausgabe() {
    const bogen = this.raum.bogen?.eintrag();   // 0.49.0: Abschnitt des Drei-Tage-Bogens als erste Zeile (server/bogen.mjs)
    const runde = this.rundeEintrag(), einbruch = this.krieg ? this.raum.grossangriff?.eintrag() ?? null : null;   // 13.12. laufender Großangriff (server/grossangriff.mjs)
    const ARTEN_ = this.arten();
    return [...(bogen ? [bogen] : []), ...(runde ? [runde] : []), ...(einbruch ? [einbruch] : []), ...this.liste.map(a => ({ id: a.id, sym: a.sym, text: a.text, f: a.f, z: a.ziel, ok: a.ok ? 1 : 0, ...(a.ort ? { ort: [Math.round(a.ort.x * 10) / 10, Math.round(a.ort.z * 10) / 10] } : {}), ...(a.bel ? { bel: a.bel } : {}), ...(a.ok ? {} : ARTEN_[a.art]?.extra?.(a.d) ?? {}) }))];
  }
  beitritt(client) { client.send('aufgaben', this.krieg && (this.raum.lauf.get(client.sessionId)?.seite ?? 'bw') === 'n' ? [] : this.ausgabe()); this.t = TAKT; }
}
