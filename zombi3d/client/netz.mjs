// Verbindung zum Server: Eingaben senden, Client-Vorhersage + Abgleich für den eigenen Spieler, Interpolation für fremde Spieler.
// Colyseus-SDK kommt als globales `Colyseus` (vendor/colyseus.js, vom Server ausgeliefert).
import { gebietWechselZeigen } from './feldzugklient.mjs';
import { infoLaden } from './info.mjs';
import { sprache } from './uebersetzung.mjs';
import { spielartAnders, wechselZeigen } from './spielart.mjs';
import { waffenAnwenden } from '../gemeinsam/waffenwerte.mjs';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
const lageStand = v => ({ h: v.hingelegt, anim: v.anim, g: v.lgw && { ...v.lgw } });   // 0.99.150 Lage und laufende Verschiebung beim Hinlegen/Aufstehen (gemeinsam/bewegung.mjs)
import { vonCm, stufeZuWinkel, INTERPOLATION_MS, FIGUREN_VERZUG_MS, VERZUG_GRENZE, VERZUG_ABKLANG, VERZUG_RUNTER, SPIELER_LP } from '../gemeinsam/regeln.mjs';
import { ZombiePuffer } from './zombiepuffer.mjs';
import { wirkung } from '../gemeinsam/faehigkeiten.mjs';
import { INFEKT_TEMPO } from '../gemeinsam/ansteckung.mjs';

const FLUSH_D = 0.05;       // s: so lang ist ein Eingabestück (20 Nachrichten/s)
const SNAP_ABSTAND = 1.5;   // m: größerer Fehler → Vorhersage springt auf den Serverwert
const PUFFER_MS = 1500;

// Verbindung weg (Server neu gestartet, Add-on aktualisiert, Netz weg): deutlich anzeigen, sonst läuft die Figur scheinbar weiter, aber nichts kommt beim Server an.
// Sobald der Server wieder antwortet, lädt die Seite neu (Name und Held stehen im Browser).
function verbindungVerloren(basis, code, text = '') {   // text: gewollt getrennt, nicht von selbst neu laden
  if (document.getElementById('getrennt')) return;
  const d = document.createElement('div'); d.id = 'getrennt';
  d.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(10,14,20,.72);color:#fff;font:600 20px system-ui,sans-serif;text-align:center;padding:20px';
  d.textContent = 'Verbindung zum Server verloren' + (code ? ` (${code})` : '') + ' – die Seite lädt neu, sobald der Server wieder da ist …';
  if (text) { const k = document.createElement('button'); k.textContent = 'Zur Startseite'; k.onclick = () => { window.__z3dNeuladen = true; location.reload(); }; const s = document.createElement('p'); s.textContent = text; d.textContent = ''; d.style.flexDirection = 'column'; d.append(s, k); }
  document.body.appendChild(d); document.exitPointerLock?.(); if (text) return;
  const pruefe = () => fetch(basis + 'info', { cache: 'no-store' }).then(r => { if (r.ok) { window.__z3dNeuladen = true; location.reload(); } else setTimeout(pruefe, 3000); }, () => setTimeout(pruefe, 3000));
  setTimeout(pruefe, 2000);
}

export class Netz {
  constructor(kollision) {
    this.kollision = kollision; this.raum = null; this.id = null; this.ping = 0; this.anzahl = 1;
    this.n = 0; this.pending = []; this.stueck = null; this.tempoF = 1; this.staerke = null;
    this.vor = { x: 0, z: 0, blick: 0, anim: 'stehen', ebene: 0 };     // vorhergesagter eigener Zustand
    this.puffer = new Map();                                  // id → [{t, x, z, blick, anim}] (t = Server-Takt)
    this.namen = new Map();                                   // id → { name, figur }
    this.versatz = null;
    // 0.99.7 Gregor: „Wenn ich renne, bleiben die anderen stehen und springen, wenn ich aufhöre“ – Messung für die Leistungsmeldung (client/spiel.mjs):
    // Zustände, größte Lücke (ms), Lücken > 300 ms (davon beim Rennen), wie weit die Darstellung den Daten vorausläuft (ms, > 0 = Figuren stehen), Rennzeit (s)
    // 0.99.13 Messung bei Gregor: beim Rennen kamen die Zustände in Schüben (Lücken 0,3–1,6 s bei 10/s im Mittel) – der feste Vorrat von 200 ms lief leer, alle standen
    // und sprangen dann. Jetzt wächst der Vorrat mit der gemessenen Verspätung (Jitter-Puffer): verzug = FIGUREN_VERZUG_MS … VERZUG_GRENZE ms, schnell hoch, langsam herunter.
    this.spaet = 0; this.verzug = FIGUREN_VERZUG_MS;
    this.netzMess = { n: 0, max: 0, lang: 0, rennLang: 0, voraus: -1e9, vorausRenn: -1e9, rennS: 0, letzt: 0 };                                      // lokale Zeit − Server-Takt (ms)
    this.fehler = 0; this.getrennt = false;
    this.zp = new ZombiePuffer(); this.zombieZahl = 0;                           // Zombies (interpoliert, siehe zombiepuffer.mjs)
    this.mp = new ZombiePuffer();                                                // Menschen der Stadt (0.32.0, dieselben Felder)
    this.ich = { lp: SPIELER_LP, unten: false, hilfe: 0, rest: 0, anim: 'stehen', starr: false };            // eigener Serverzustand: Leben, am Boden, Wiederbeleben
    this.ereignis = { getroffen: () => {}, zombieTreffer: () => {}, meldung: () => {}, belebt: () => {}, neustart: () => {}, waffen: () => {}, nachladen: () => {}, leer: () => {}, marker: () => {}, schussFremd: () => {}, militaer: () => {} };   // Rückrufe (spiel.mjs); M3-Nachrichten (inv, fund, bz, bzAlle, bd, bd-, bdAlle, aktion, aktionEnde) landen ebenfalls hier
    this.vorab = [];            // M3-Nachrichten, die vor der Anmeldung der Rückrufe ankommen (z. B. 'inv' beim Beitritt)
  }
  async verbinden(name, figur, testzugang = '', code = '', seite = '', ausruestung = null, stand = false, sitzung = '') {   // sitzung: angemeldetes Konto (client/konto.mjs); 11.12. stand: in den Schießstand (server/schiessstand.mjs)
    const basis = location.origin + location.pathname.replace(/[^/]*$/, '');
    const raum = await new Colyseus.Client(basis).joinOrCreate(stand ? 'schiessstand' : 'zombi3d', { name, figur, sprache, level: (await infoLaden()).level?.id, ...(sitzung ? { sitzung } : {}), ...(seite ? { seite } : {}), ...(testzugang ? { testzugang } : {}), ...(code ? { code } : {}), ...(ausruestung ? { ausruestung } : {}) });   // ausruestung: Wahl der Startseite im Krieg (client/startwahl.mjs)
    this.raum = raum; this.id = raum.sessionId;
    // 0.99.21 Gregor: das Stocken bleibt auch im Heimnetz ohne Tunnel. Messung, wo es hängt: a = wie spät ein 50-ms-Zeitgeber höchstens kam (Hauptthread mit Zeichnen
    // ausgelastet, Nachrichten warten), w = größte Lücke zwischen zwei eingehenden WebSocket-Nachrichten (so, wie der Hauptthread sie abarbeitet)
    this.taskMess = { spaet: 0, wsLuecke: 0, wsLetzt: 0 };
    const tick = soll => setTimeout(() => { const j = performance.now(); this.taskMess.spaet = Math.max(this.taskMess.spaet, j - soll); tick(j + 50); }, 50);
    tick(performance.now() + 50);
    try { raum.connection?.transport?.ws?.addEventListener('message', () => { const j = performance.now(), T = this.taskMess; if (T.wsLetzt) T.wsLuecke = Math.max(T.wsLuecke, j - T.wsLetzt); T.wsLetzt = j; }); } catch { /* andere Transportart */ }
    raum.onLeave(code => { this.getrennt = true; if (!this.wechsel) verbindungVerloren(basis, code); });
    raum.onMessage('abgeloest', t => { this.wechsel = true; verbindungVerloren(basis, 0, t); });   // 15.12. Konto an anderer Stelle angemeldet oder gesperrt
    raum.onMessage('spielart', art => { if (spielartAnders(art)) { this.wechsel = true; wechselZeigen(art); } });   // 0.69.0 Spielart umgeschaltet
    raum.onMessage('feldzug', m => { this.wechsel = true; gebietWechselZeigen(m, basis); });   // 24.12. Feldzug: nächstes Gebiet
    raum.onMessage('staerke', m => { this.staerke = m; this.tempoF = this.vor.tempoF = wirkung.tempo(m); this.ereignis.staerke?.(m); });   // Heldenstärken: Vorhersage mit demselben Tempo
    raum.onMessage('pong', t => { this.ping = Math.round(performance.now() - t); });
    raum.onMessage('schiff', m => { this.schiff = m; this.ereignis.schiff?.(m); });   // LVL3 Endkampf am Frachter (client/schiffklient.mjs)
    raum.onMessage('raketen', m => { this.raketen = m; this.ereignis.raketen?.(m); });   // LVL4 Raketenstellung (client/stellungsklient.mjs)
    raum.onMessage('vp', m => { this.vp = m; this.ereignis.vp?.(m); });   // 24.12. Vorposten der A400M-Trupps (client/vorpostenklient.mjs); merken: kommt vor dem Spiel-Zusammenbau an
    raum.onMessage('bm', m => this.ereignis.marschmarke?.(m));   // 0.99.113 Marke am Ziel eines Befehls
    raum.onMessage('getroffen', m => this.ereignis.getroffen(m));
    raum.onMessage('so', m => this.ereignis.so?.(m));   // 26.12. Ort des Schützen, der mich trifft (client/schuetzenmarke.mjs), kommt vor 'getroffen'
    raum.onMessage('zt', m => this.ereignis.zombieTreffer(m));
    raum.onMessage('meldung', m => this.ereignis.meldung(m));
    raum.onMessage('su', m => { this.su = m; this.ereignis.su?.(m); });   // Superuser-Testmenü (nur nach Anmeldung mit Testzugang)
    raum.onMessage('stand', m => { this.stand = m; this.ereignis.stand?.(m); });   // 11.12. im Schießstand: Mitte und Radius
    raum.onMessage('standTreffer', m => this.ereignis.standTreffer?.(m));
    for (const art of ['slMenue', 'sl', 'scheiben', 'slSchuss', 'lsMenue', 'ls', 'abc', 'abcRuf', 'pza', 'pzaEreignis', 'slRuf']) raum.onMessage(art, m => this.ereignis[art]?.(m));
    for (const art of ['dummies', 'dummy', 'stMenue', 'st', 'stRuf', 'gkMenue', 'gk', 'gkEreignis', 'heli', 'hs', 'lkw', 'a4', 'sprungliste', 'sprungblick']) raum.onMessage(art, m => this.ereignis[art]?.(m));   // 12.12. Paket 0–2: Dummys, Sprengplatz (client/dummy.mjs, client/stationui.mjs)   // 12.12. Ausbildung 3d Schießlehrer (client/schiesslehrerui.mjs)
    raum.onMessage('ehMenue', m => this.ereignis.ehMenue?.(m)); raum.onMessage('eh', m => this.ereignis.eh?.(m));   // Station Erste Hilfe am Schießstand (client/erstehilfeui.mjs)   // 11.12. Tafel nach jedem Schuss im Schießstand
    raum.onMessage('suAbgelehnt', m => this.ereignis.suAbgelehnt?.(m));
    raum.onMessage('ursache', m => this.ereignis.ursache?.(m));   // 0.96.1 Todesursache
    raum.onMessage('belebt', () => this.ereignis.belebt());
    raum.onMessage('neustart', m => this.ereignis.neustart(m));
    raum.onMessage('waffen', m => { this.letzteWaffen = m; this.ereignis.waffen(m); });   // merken: kommt oft vor dem Spiel-Zusammenbau an
    raum.onMessage('nachladen', m => this.ereignis.nachladen(m));
    raum.onMessage('leer', () => this.ereignis.leer());
    raum.onMessage('marker', m => this.ereignis.marker(m));
    raum.onMessage('sp', m => this.ereignis.schussFremd(m));
    raum.onMessage('mil', m => this.ereignis.militaer(m));
    raum.onMessage('vorteile', m => { this.vorteile = m && typeof m === 'object' ? m : null; });   // 14.12. eigene Ausbildungsstufen (gemeinsam/vorteile.mjs)
    raum.onMessage('anflug', m => this.ereignis.anflug?.(m));
    raum.onMessage('parade', m => this.ereignis.parade?.(m));   // 14.12. Parade auf der B11 (server/parade.mjs)   // 14.12. Artillerie im Anflug (nur mit Ausbildung Sprengplatz)
    raum.onMessage('unten', m => { this.unten = Array.isArray(m) ? m : []; });   // 14.12. eigene Leute am Boden, auch außer Sicht (server/untenliste.mjs)
    raum.onMessage('lage', m => { this.lage = m; this.ereignis.lage?.(m); });   // 0.90.2 wer ist online, Truppstärke (server/lage.mjs)
    raum.onMessage('waffenEinst', m => { try { waffenAnwenden(m); } catch { /* alte Werte bleiben */ } });   // Waffenwerte der Verwaltung (beim Beitritt und nach jeder Änderung)
    for (const n of ['dg', 'lb', 'funk', 'bum', 'klappe', 'inv', 'fund', 'bz', 'bzAlle', 'ks', 'at', 'bd', 'bd-', 'bdAlle', 'aktion', 'aktionEnde', 'buendel', 'td', 'chat', 'chatVerlauf', 'cd', 'tonEinst', 'eilmeldung', 'ts', 'hr', 'schrei', 'gw', 'ge', 'geste', 'sag', 'ruf', 'gp', 'ua', 'lz', 'aufgaben', 'quiz', 'quizErgebnis', 'fzEinst', 'fzmun', 'fzlade', 'pzn', 'nsp', 'nss', 'kn', 'luftz', 'milp', 'milw', 'milf', 'fzc', 'fzt', 'wf', 'wi', 'wz', 'zeit', 'kiZeiten', 'nachtlicht', 'egoansicht', 'versorgungEinst', 'geheim', 'zettel', 'bar', 'evak', 'abschluss', 'neu', 'punkte', 'ef', 'wache', 'botmodus', 'pause', 'botstand', 'gs', 'dstart', 'dende', 'dstand', 'artBereit', 'drp', 'front', 'rk', 'ad', 'fb', 'fba', 'laa', 'mk', 'dvorrat', 'hint', 'stz', 'stg', 'sack', 'stzs', 'vs', 'bg', 'lk', 'san', 'bwl', 'bwz']) raum.onMessage(n, m => (this.ereignis[n] ? this.ereignis[n](m) : this.vorab.push([n, m])));
    for (const n of ['sprachStart', 'sprachPartner', 'spricht', 'rtc', 'sprachWeg', 'sprachFormat', 'sprachDaten']) raum.onMessage(n, () => {});   // Sprache (client/sprache.mjs) meldet sich erst nach dem Zusammenbau an: bis dahin still verwerfen
    raum.onStateChange(st => this.zustand(st));
    setInterval(() => { try { raum.send('ping', performance.now()); } catch { /* getrennt */ } }, 2000);
    await new Promise(ok => { const w = () => (raum.state?.spieler?.get(this.id) ? ok() : setTimeout(w, 30)); w(); });
    const ich = raum.state.spieler.get(this.id);
    this.vor = { x: vonCm(ich.x), z: vonCm(ich.z), blick: stufeZuWinkel(ich.blick), anim: 'stehen', ebene: ich.ebene ?? 0, tempoF: this.tempoF };
  }

  // Jeden Frame: eigene Bewegung sofort anwenden (Vorhersage) und als Stücke zu 50 ms an den Server schicken
  schritt(dt, e, blick) {
    dt = Math.min(dt, 0.1);
    if (this.gefuehrt) return this.folgen(dt);
    if (this.ich.starr || (this.ich.flags & 48)) e = { dx: 0, dz: 0, s: 0 };   // am Boden, versteckt (P7) oder im Bus (P3): kein Laufen (der Server verwirft die Eingaben ohnehin)
    this.rennt = e.s === 1 && !!(e.dx || e.dz);   // 0.99.7 Messung (unten zustand/netzMessung)
    if (this.letzterTakt != null) { const v = this.darstellTakt() - this.letzterTakt, m = this.netzMess; m.voraus = Math.max(m.voraus, v); if (this.rennt) { m.vorausRenn = Math.max(m.vorausRenn, v); m.rennS += dt; } }
    const s = this.stueck;
    if (s && (s.dx !== e.dx || s.dz !== e.dz || s.s !== e.s || s.z !== (e.z ?? 0) || s.sp !== (e.sp ?? 0))) this.senden();
    this.stueck ??= { dx: e.dx, dz: e.dz, s: e.s, z: e.z ?? 0, sp: e.sp ?? 0, d: 0, b: blick, lg0: lageStand(this.vor), dr0: this.vor.druck ?? 0 };   // 0.99.150 lg0: Lage vor dieser Eingabe (Abgleich)
    this.stueck.d += dt; this.stueck.b = blick;
    bewegeSpieler(this.vor, { ...e, b: blick }, this.kollision, dt);
    if (this.stueck.d >= FLUSH_D) this.senden();
  }
  // Wache (client/wacheklient.mjs): Solange der Bot die eigene Figur führt, gibt es keine Vorhersage und keine Eingaben – die Figur folgt weich dem Serverstand
  fuehren(an) {
    if (an === !!this.gefuehrt) return;
    this.gefuehrt = an; this.soll = null; this.stueck = null; this.pending = [];
  }
  folgen(dt) {
    const s = this.soll, v = this.vor; if (!s) return;
    const f = Math.hypot(s.x - v.x, s.z - v.z) > 4 ? 1 : Math.min(1, dt * 10);   // weit weg (Neustart): springen
    v.x += (s.x - v.x) * f; v.z += (s.z - v.z) * f; v.blick += Math.atan2(Math.sin(s.blick - v.blick), Math.cos(s.blick - v.blick)) * f; v.anim = s.anim; v.ebene = s.ebene;
  }
  schlag(blick) { try { this.raum?.send('schlag', Math.round(blick * 1000) / 1000); } catch { /* getrennt */ } }
  // Schuss: Kamerastrahl (Ursprung o, Richtung d), zielt 0/1, rt = Server-Takt, zu dem die Zombies gezeichnet werden (Verzugsausgleich)
  schuss(o, d, zielt) { try { this.raum?.send('schuss', [...o.map(v => Math.round(v * 100) / 100), ...d.map(v => Math.round(v * 10000) / 10000), zielt ? 1 : 0, Math.round(this.darstellTakt())]); } catch { /* getrennt */ } }
  netzMessung() { const m = this.netzMess, r = v => v < -1e8 ? '-' : Math.round(v), t = `${m.n}/${r(m.max)}/${m.lang}/${m.rennLang}/${r(m.voraus)}/${r(m.vorausRenn)}/${m.rennS.toFixed(1)}/v${Math.round(this.verzug)}/a${Math.round(this.taskMess?.spaet ?? 0)}/w${Math.round(this.taskMess?.wsLuecke ?? 0)}`, schlecht = m.lang > 0 || m.voraus > 150;
    if (this.taskMess) { this.taskMess.spaet = 0; this.taskMess.wsLuecke = 0; }
    Object.assign(m, { n: 0, max: 0, lang: 0, rennLang: 0, voraus: -1e9, vorausRenn: -1e9, rennS: 0 }); return { t, schlecht }; }
  darstellTakt() { return performance.now() - (this.versatz ?? 0) - this.verzug; }
  get verzugExtra() { return this.verzug - FIGUREN_VERZUG_MS; }   // so viel mehr Vorrat als vorgesehen (auch für Mitspieler und Fahrzeuge)
  nachladen() { try { this.raum?.send('nachladen'); } catch { /* getrennt */ } }
  waffe(n) { try { this.raum?.send('waffe', n); } catch { /* getrennt */ } }
  // allgemeine Nachricht (M3: 'oeffne', 'nimm', 'nimmAlles', 'benutze', 'ablege', 'ausruesten', 'abruesten', 'aufheben', 'lampe')
  senden2(art, daten) { try { this.raum?.send(art, daten); } catch { /* getrennt */ } }
  vorabAbspielen() { for (const [n, m] of this.vorab.splice(0)) this.ereignis[n]?.(m); }
  helfen(an) { try { this.raum?.send('helfen', an ? 1 : 0); } catch { /* getrennt */ } }
  senden() {
    const s = this.stueck; this.stueck = null;
    if (!s || s.d <= 0 || !this.raum || this.getrennt) return;
    const n = ++this.n, r = v => Math.round(v * 1000) / 1000;
    this.pending.push({ n, dx: s.dx, dz: s.dz, s: s.s, sp: s.sp, d: s.d, b: s.b, lg0: s.lg0, dr0: s.dr0 });
    this.raum.send('e', [n, r(s.dx), r(s.dz), s.s, r(s.d), r(s.b), s.z, s.sp]);
  }

  zustand(st) {
    const jetzt = performance.now(), takt = st.takt;
    const v = jetzt - takt;   // erste Zustände haben noch keinen Takt (NaN): überspringen
    if (Number.isFinite(v)) this.versatz = this.versatz === null || v < this.versatz ? v : this.versatz + (v - this.versatz) * 0.05;   // frühester Zustellzeitpunkt zählt
    if (Number.isFinite(v)) { const s = v - this.versatz; if (s < 3000) this.spaet = Math.max(s, this.spaet * VERZUG_ABKLANG); const ziel = Math.min(VERZUG_GRENZE, Math.max(FIGUREN_VERZUG_MS, this.spaet + 80)); this.verzug += Math.max(-VERZUG_RUNTER, Math.min(50, ziel - this.verzug)); }   // Hänger > 3 s (Laden, Tab im Hintergrund) zählen nicht
    if (!Number.isFinite(takt)) return;
    { const m = this.netzMess; if (m.letzt) { const g = jetzt - m.letzt; m.max = Math.max(m.max, g); if (g > 300) { m.lang++; if (this.rennt) m.rennLang++; } } m.letzt = jetzt; m.n++; this.letzterTakt = takt; }
    this.anzahl = st.anzahl; this.zombieZahl = st.zombieZahl; this.zp.aufnehmen(st.zombies, takt); if (st.menschen) this.mp.aufnehmen(st.menschen, takt);
    this.fahr?.zustand(st, takt);   // Fahrzeuge (client/fahrnetz.mjs)
    const da = new Set();
    st.spieler.forEach((p, id) => {
      da.add(id);
      if (id === this.id) return this.abgleichen(p);
      const b = this.puffer.get(id) ?? (this.puffer.set(id, []), this.puffer.get(id));
      const n = this.namen.get(id); if (!n || n.name !== p.name || n.figur !== p.figur || n.abz !== (p.abz ?? 0)) this.namen.set(id, { name: p.name, figur: p.figur, abz: p.abz ?? 0 });   // abz: Abzeichen (3a)   // Bots wechseln Figur/Namen, wenn ein Mensch sie belegt
      if (!b.length || b[b.length - 1].t !== takt) b.push({ t: takt, x: vonCm(p.x), z: vonCm(p.z), blick: stufeZuWinkel(p.blick), anim: p.anim, lp: p.lp, hilfe: p.hilfe, waffe: p.waffe, flags: p.flags, ebene: p.ebene, fz: p.fz, infekt: p.infekt ?? 0 });
      while (b.length > 2 && takt - b[0].t > PUFFER_MS) b.shift();
    });
    for (const id of [...this.puffer.keys()]) if (!da.has(id)) { this.puffer.delete(id); this.namen.delete(id); }
  }

  // Serverstand + noch unbestätigte Eingaben nachrechnen und mit der Vorhersage vergleichen
  abgleichen(p) {
    this.ich = { lp: p.lp, durst: p.durst, hunger: p.hunger, flags: p.flags, abz: p.abz ?? 0, unten: p.anim === 'boden', hilfe: p.hilfe, rest: p.rest, frage: p.frage, infekt: p.infekt ?? 0, anim: p.anim, starr: p.anim === 'boden' || p.anim === 'aufstehen' };
    const infF = p.infekt > 0 ? INFEKT_TEMPO : 1; this.vor.infektF = infF;   // Ansteckung: Vorhersage mit demselben Tempo wie der Server (Tempo ×0,85)
    this.ich.fz = p.fz;   // sitzt im Fahrzeug Nr. fz − 1 (0 = zu Fuß): die Lage kommt dann vom Fahrzeug (client/fahrnetz.mjs)
    if (p.fz) { this.pending = []; this.stueck = null; this.vor.x = vonCm(p.x); this.vor.z = vonCm(p.z); this.vor.ebene = 0; this.vor.anim = 'stehen'; return; }
    if (this.gefuehrt) { this.pending = []; this.soll = { x: vonCm(p.x), z: vonCm(p.z), blick: stufeZuWinkel(p.blick), anim: p.anim, ebene: p.ebene }; return; }
    this.pending = this.pending.filter(e => e.n > p.seq);
    if (this.ich.starr) { this.pending = []; this.vor.x = vonCm(p.x); this.vor.z = vonCm(p.z); this.vor.ebene = p.ebene; return; }
    const z = { x: vonCm(p.x), z: vonCm(p.z), blick: this.vor.blick, anim: this.vor.anim, ebene: p.ebene, tempoF: this.tempoF, infektF: infF };
    { const l = this.pending[0]?.lg0 ?? this.stueck?.lg0 ?? lageStand(this.vor); z.hingelegt = l.h; z.anim = l.anim; z.lgw = l.g && { ...l.g }; }
    z.druck = this.pending[0]?.dr0 ?? this.stueck?.dr0 ?? this.vor.druck ?? 0;   // 20.12. Gregor „ich hänge noch immer an den Gräben, dann zappelt das Bild“: ohne den Drückzähler (gemeinsam/bewegung.mjs STEIG_ZEIT) sperrte die Wand im Nachrechnen, beim Server nicht – Rückzug bei jedem Stand   // 0.99.150 Hinlegen/Aufstehen verschiebt den Standort (gemeinsam/bewegung.mjs): Lage wie vor der ersten unbestätigten Eingabe
    for (const e of this.pending) bewegeSpieler(z, e, this.kollision);
    if (this.stueck) bewegeSpieler(z, this.stueck, this.kollision);
    const fehler = Math.hypot(z.x - this.vor.x, z.z - this.vor.z); this.fehler = fehler;
    this.vor.ebene = z.ebene;   // Geschoss aus Serverstand + unbestätigten Eingaben (Treppe)
    if (fehler > SNAP_ABSTAND) { this.vor.x = z.x; this.vor.z = z.z; }
    else if (fehler > 0.05) { this.vor.x += (z.x - this.vor.x) * 0.25; this.vor.z += (z.z - this.vor.z) * 0.25; }
  }

  // Zombies zur Darstellzeit: [{ id, typ, x, z, blick, anim, lp }]
  zombies() { return this.zp.liste(this.darstellTakt()); }
  menschen() { return this.mp.liste(this.darstellTakt()); }

  // Fremde Spieler zur Darstellzeit (Server-Takt − Verzug), linear interpoliert
  fremde() {
    const rt = performance.now() - (this.versatz ?? 0) - INTERPOLATION_MS - this.verzugExtra, aus = [];
    for (const [id, b] of this.puffer) {
      if (!b.length) continue;
      let a = b[0], c = b[b.length - 1];
      for (let i = 0; i < b.length - 1; i++) if (b[i].t <= rt && rt <= b[i + 1].t) { a = b[i]; c = b[i + 1]; break; }
      const f = rt >= c.t ? 1 : rt <= a.t ? 0 : (rt - a.t) / (c.t - a.t);
      let db = c.blick - a.blick; db = Math.atan2(Math.sin(db), Math.cos(db));
      aus.push({ id, ...this.namen.get(id), x: a.x + (c.x - a.x) * f, z: a.z + (c.z - a.z) * f, blick: a.blick + db * f, anim: f >= 1 ? c.anim : a.anim, lp: c.lp, hilfe: c.hilfe, waffe: c.waffe, flags: c.flags, ebene: c.ebene, fz: c.fz, infekt: c.infekt });
    }
    return aus;
  }
}
