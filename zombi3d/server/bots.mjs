// Bots: simulierte Mitspieler (Vorbild: zombies-addon server/bots.mjs + raum.mjs botsAnpassen/afkPruefen). Ein Bot ist eine normale Spielerfigur (Lauf + Schema-Spieler,
// Kennung „bot-<n>“, Name mit 🤖) ohne Client: je Tick legt er EINE Eingabe in seine Warteschlange, gelaufen wird wie bei Menschen (Lauf.abarbeiten → bewegeSpieler);
// Schießen, Schlagen, Durchsuchen, Türen und Wiederbeleben gehen über dieselben Funktionen wie die Nachrichten der Clients. In Fahrzeuge steigen Bots nur auf Befehl (server/botfahrt.mjs).
// Anzahl: Einstellung bots.anzahl bei einem Menschen, jeder weitere Mensch ersetzt einen. AFK: Wer bots.afk Sekunden nichts tut, wird von derselben Steuerung
// gespielt (lauf.afkBot: folgen, kämpfen, versorgen – kein Planer), bis er wieder etwas tut; bricht die Verbindung ab, bleibt die Figur bots.vertretung Sekunden.
// Takt: Denken alle DENK_TAKT s je Bot (versetzt), Lenken je Tick (billig), Wege selten (server/botweg.mjs). Planer und Chat-Befehle: server/botplan.mjs.
import { ZF_GEWEHRE } from '../gemeinsam/waffen.mjs';
import { BESCHUSS_S, HALTEN_S } from './gegner_ki.mjs';
import { schutz } from './artillerieschutz.mjs';
import { SPIELER_LAGE_S } from '../gemeinsam/lagezeiten.mjs';
import { startBeitritt } from './startausruestung.mjs';
import { heldenErlaubt, HELDEN_BW, HELDEN_N, HELDEN_ZIVIL, HELDEN_NIE_BOT } from '../gemeinsam/regeln.mjs';
import { staerkenSetzen } from './staerken.mjs';
import { Spieler, Lauf } from './spieler.mjs';
import { netzKopieren } from './netzfeld.mjs';
import { HELFEN_REICHWEITE, EINGABE_MAX_D, WIEDERBELEBEN_MIT, FRAGE } from '../gemeinsam/regeln.mjs';
import { belebenMit } from './leben.mjs';
import { BotWeg, geheZu, anhalten } from './botweg.mjs';
import { beuteSchritt, granateWerfen, panzerSchuss } from './botbeute.mjs';
import { lage, zielWahl, waffeWaehlen, feuern, versorgen, nahkampfWerte, willNehmen } from './botkampf.mjs';
import { planSchritt, befehl, tx, BOTPLAN, KOMMEN } from './botplan.mjs';
import { aktionAbbrechen } from './aktionen.mjs';
import { imFahrzeug, fluchtSchritt } from './botfahrt.mjs';
import { sprungAusweichen } from './botgefahr.mjs';
import { botVersteck } from './botversteck.mjs';
import { wachePruefen, wacheEnde, wacheSchritt } from './botwache.mjs';
import { deckPerson, deckSchritt, notwehr, DECK, HILFE } from './botbefehle.mjs';
import { waffeWechseln } from './waffen.mjs';
import { liegeplatzSchritt } from './liegeplatz.mjs';
import { gefechtSchritt, gefechtHalten, ueberfallSchritt } from './botgefecht.mjs';
import { vorSpieler } from './botvor.mjs';
import { munitionHolen } from './botmunition.mjs';
import { lageAn, lageBeurteilen, lageSchritt, gemeinsamesZiel, belebenErlaubt, verwundetUnterwegs } from './botlage.mjs';
import { marschSchritt, nachziehen } from './botmarsch.mjs';
import { zugFuer, zugSchritt } from './botauftrag.mjs';

export const BOT_NAMEN = ['Resi', 'Vroni', 'Sepp', 'Wastl', 'Kathi', 'Hias', 'Burgi', 'Girgl', 'Loisl', 'Zenzi'];   // wie im 2D-Spiel
export const BOT_MARKE = ' 🤖';
export const DENK_TAKT = 0.25;       // s
export const HORDE_AB = 5;           // so viele jagende Zombies im Umkreis HORDE_UMKREIS: zurückweichen
const HORDE_UMKREIS = 14, AFK_TAKT = 1, HILFE_WEITE = 60;
const PASSIV = new Set(['ping', 'sichtw', 'rtc', 'sprachBereit', 'sprachKann', 'sprachFormat', 'sprachWeg', 'spricht', 'autoNehmen', 'fenster', 'botstand']);   // Nachrichten, die nichts über Anwesenheit sagen
const abstand = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const ohneMarke = n => String(n).replace(BOT_MARKE, '').trim().toLowerCase();
export const neuerBot = (nr, afk = false) => ({ nr, afk, ein: { dx: 0, dz: 0, s: 0, b: 0 }, plan: { rolle: 'begleiter', auftrag: null, pause: 0 }, befehl: null, tun: null, denkBis: 0 });

export class BotSystem {
  constructor(raum) {
    this.raum = raum; this.zeit = 0; this.dt = 0.05; this.nr = 0; this.afkT = 0;
    this.vergeben = new Map();   // Behälter-Id → Bot, der dorthin unterwegs ist
    this.gesperrt = new Map();   // Behälter-Id → Zeit, bis zu der das Ziel gemieden wird
  }
  get weg() {   // je Welt einmal (teilt die Sperrzellen des Wegfelds)
    const w = this.raum.welt; if (w.botWeg) return w.botWeg; const weg = w.botWeg = new BotWeg(w);
    // 17.12. das Raster des Safehouse gleich ganz rechnen (~0,2 s): sonst baut es sich in 6-ms-Scheiben über ~15 s auf, und bis dahin liefen Bots geradeaus gegen die Kirchenbänke
    const hk = w.innen?.haeuser.findIndex(h => h.plan.lager) ?? -1; if (hk >= 0) weg.hausGitter(w, hk, 0, true);
    return weg;
  }
  get einst() { return this.raum.einst.bots ?? { anzahl: 0, afk: 0, vertretung: 0 }; }

  // ---------- Listen ----------
  botListe() { const r = []; for (const [sid, l] of this.raum.lauf) if (l.bot) r.push([sid, l, l.bot]); return r.sort((a, b) => a[2].nr - b[2].nr); }
  menschen() { return [...this.raum.lauf].filter(([, l]) => !l.bot && !l.afkBot && !l.unten && !l.suUnsichtbar); }   // Gregor 8.12.: wer unsichtbar ist (Testmenü), ist für die Bots nicht da
  naechsterMensch(l) { let best = null; for (const [sid, m] of this.raum.lauf) { if (m.bot || m.afkBot || m.unten || m.suUnsichtbar) continue; const d = abstand(l, m); if (!best || d < best.d) best = { sid, l: m, d }; } return best; }
  naechsterMitspieler(sid, l) { let best = null; for (const [s, m] of this.raum.lauf) { if (s === sid || m.afkBot || m.unten || m.suUnsichtbar) continue; const d = abstand(l, m) + (m.bot ? 30 : 0); if (!best || d < best.d) best = { sid: s, l: m, d }; } return best; }
  abstandMenschen(l) { return this.naechsterMensch(l)?.d ?? 0; }
  sagen(sid, text, erzwingen = false) {
    const b = this.raum.lauf.get(sid)?.bot; if (!b || !text) return;
    if (!erzwingen && this.zeit - (b.chatT ?? -1e9) < BOTPLAN.chatPause) return;
    b.chatT = this.zeit; this.raum.chat.sagen(sid, text);
  }
  befehl(sid, text, ziel) { return befehl(this.raum, sid, text, ziel); }

  // ---------- Anzahl ----------
  anpassen() {
    const raum = this.raum, menschen = [...raum.lauf.values()].filter(l => !l.bot).length, ids = this.botListe().map(([sid]) => sid);
    const soll = menschen > 0 ? Math.max(0, Math.round(this.einst.anzahl) + 1 - menschen) : 0;
    while (ids.length > soll) raum.figurEntfernen(ids.pop());
    while (ids.length < soll) ids.push(this.neu());
    this.eindeutig();
  }
  // Figur und Name gibt es bei Bots nie doppelt: `andere` = Schema-Spieler, mit denen sich ein Bot nicht überschneiden darf
  // 0.96.0 Gregor: im Krieg zuerst Soldaten der eigenen Seite (BW bzw. N), erst wenn alle vergeben sind Zivilisten; Zombie-Spielart wie bisher
  freieFigur(andere, seite = 'bw') {
    const belegt = new Set(andere.map(p => p.figur));
    if (this.raum.einst.spielart === 'gefecht') {
      const aus = this.raum.einst.heldenAus, nimm = liste => { const frei = liste.filter(f => !belegt.has(f) && !aus?.includes(f) && !HELDEN_NIE_BOT.includes(f)); return frei.length ? frei[Math.floor(Math.random() * frei.length)] : null; };
      const f = nimm(seite === 'n' ? HELDEN_N : HELDEN_BW) ?? nimm(HELDEN_ZIVIL); if (f) return f;
    }
    const erlaubt = heldenErlaubt(this.raum.einst.heldenAus), ohne = erlaubt.filter(f => !HELDEN_NIE_BOT.includes(f)), alle = ohne.length ? ohne : erlaubt, frei = alle.filter(f => !belegt.has(f)), wahl = frei.length ? frei : alle;
    return wahl[Math.floor(Math.random() * wahl.length)];
  }
  freierName(andere, nr) {
    const belegt = new Set(andere.map(p => ohneMarke(p.name)));
    let n = BOT_NAMEN.find(x => !belegt.has(ohneMarke(x)));
    for (let i = nr; !n; i++) if (!belegt.has(ohneMarke('Bot ' + i))) n = 'Bot ' + i;
    return n + BOT_MARKE;
  }
  // Kommt (oder wechselt) ein Mensch auf Figur oder Namen eines Bots, weicht der Bot; Menschen (auch vertretene) bleiben, unter Bots der ältere
  eindeutig() {
    const raum = this.raum, fest = [...raum.state.spieler].filter(([sid]) => raum.lauf.get(sid) && !raum.lauf.get(sid).bot).map(([, p]) => p), bots = this.botListe();
    for (const [i, [sid, l]] of bots.entries()) {
      const p = raum.state.spieler.get(sid), spaeter = bots.slice(i + 1).map(([s]) => raum.state.spieler.get(s));
      if (fest.some(q => ohneMarke(q.name) === ohneMarke(p.name))) { const alt = p.name; p.name = l.name = this.freierName([...fest, ...spaeter], l.bot.nr); raum.punkte.umbenennen(alt, p.name); }
      if (fest.some(q => q.figur === p.figur)) { p.figur = this.freieFigur([...fest, ...spaeter], l.seite); raum.staerkenNeu(sid); }
      fest.push(p);
    }
  }
  neu() {
    const raum = this.raum, sid = 'bot-' + (++this.nr);
    const benutzt = new Set([...raum.lauf.values()].map(l => l.platz)); let platz = 0; while (benutzt.has(platz)) platz++;
    const plaetze = raum.welt.start, l = new Lauf(plaetze[platz % plaetze.length], raum.einst.startMagazine, raum.einst.tragegrenze);
    l.platz = platz; l.bot = neuerBot(this.nr); l.bot.denkBis = this.zeit + Math.random() * DENK_TAKT; l.bot.ein.b = l.blick;
    const mensch = [...raum.lauf.values()].find(m => !m.bot && !m.unten && m.fz == null);   // in die Nähe des ersten Menschen (wenn der nicht am Start steht)
    if (mensch && abstand(mensch, l) > 12) { const o = this.platzBei(mensch); if (o) Object.assign(l, o); }
    const p = new Spieler(), andere = [...raum.state.spieler.values()];
    p.name = this.freierName(andere, this.nr); l.name = p.name;
    if (raum.einst.spielart === 'gefecht' && mensch?.seite === 'n') l.seite = 'n';   // 0.96.0 Gregor: Bots stehen auf der Seite des Menschen
    p.figur = this.freieFigur(andere, l.seite);
    Object.defineProperty(l, 'figur', { get: () => p.figur, configurable: true });   // 12.12. Tarnung (gemeinsam/tarnung.mjs)
    startBeitritt(raum.einst, l, undefined, false);   // Krieg mit Ausrüstungswahl: Bots starten mit eigener Ausstattung statt mit der Pistole (server/startausruestung.mjs botStartDinge)
    if (!l.inv.zaehle('medikit')) l.inv.hinzu('medikit', 1);   // 0.99.79 Gregor: „die Bots sollen am Anfang ein großes Medikit dabei haben“ (auch im Zombiespiel)
    staerkenSetzen(l, p.figur, raum.einst.staerken);
    raum.lauf.set(sid, l); netzKopieren(p, l); p.anim = 'stehen';
    raum.state.spieler.set(sid, p); raum.state.anzahl = raum.state.spieler.size;
    return sid;
  }
  platzBei(m) {
    const k = this.raum.welt.kollision, eb = m.ebene ?? 0;
    for (const r of [2.5, 3.5, 5]) for (let i = 0; i < 10; i++) {
      const w = m.blick + Math.PI + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.6, x = m.x + Math.sin(w) * r, z = m.z + Math.cos(w) * r;
      if (!k.blockiert(x, z, 0.5, eb) && k.sichtfrei(m.x, m.z, x, z, eb) && k.ebeneNach(x, z, eb) === eb) return { x, z, ebene: eb };
    }
    return null;
  }

  // ---------- AFK und Vertretung ----------
  // jede Nachricht eines Clients (SpielRaum.onMessage): zählt sie als „ist da“? Eingaben 'e' nur mit Bewegung, Zielen oder gedrehtem Blick
  ruehrt(sid, art, daten) {
    if (PASSIV.has(art)) return;
    const l = this.raum.lauf.get(sid); if (!l || l.bot) return;
    if (art === 'e') {
      if (!Array.isArray(daten)) return;
      const bl = Number(daten[5]), alt = l.eBlick; if (Number.isFinite(bl)) l.eBlick = bl;
      const gedreht = Number.isFinite(alt) && Number.isFinite(bl) && Math.abs(Math.atan2(Math.sin(bl - alt), Math.cos(bl - alt))) > 0.03;
      if (!(Math.abs(Number(daten[1])) > 0.01 || Math.abs(Number(daten[2])) > 0.01 || daten[6] || gedreht)) return;
    } else if (art === 'helfen' && !daten) return;
    l.aktivT = this.zeit; l.regMs = performance.now();   // 0.99.77 Wanduhr für die Pause (bots.zeit steht in der Pause still, server/raum.mjs pausePruefen)
    if (l.afkBot && !l.botModus) this.zurueck(sid, l);   // im Bot-Modus beendet nur der Knopf die Vertretung
  }
  afkStart(sid, l, text) {
    const p = this.raum.state.spieler.get(sid);
    l.afkSeq = l.queue.length ? l.queue[l.queue.length - 1].n : p?.seq ?? 0; l.queue.length = 0;   // Rückstand verwerfen: die letzte Nummer gilt als verarbeitet
    l.afkBot = neuerBot(-1, true); l.afkBot.ein.b = l.blick;
    this.raum.broadcast('meldung', `${p?.name ?? 'Spieler'} ${text}`);
  }
  zurueck(sid, l) {
    l.afkBot = null; l.queue.length = 0; l.guthaben = 0; l.helfenT = 0; l.zielt = 0;   // was sich während der Vertretung angestaut hat, verfällt
    this.raum.broadcast('meldung', `${this.raum.state.spieler.get(sid)?.name ?? 'Spieler'} ist wieder da.`);
  }
  // 0.92.0 Bot-Modus (Gregor: „Bot Mode an, PC steuert Held“): Nachricht 'botmodus' 1/0. Wie die Abwesend-Vertretung, aber gewollt: Eingaben beenden ihn nicht,
  // nur der Knopf (Taste K); der Bot plant und kämpft wie ein richtiger Bot. Antwort 'botmodus' 1/0 an den Client.
  botModus(sid, an) {
    const l = this.raum.lauf.get(sid); if (!l || l.bot || l.verwaist) return;
    if (an && !l.botModus) {
      if (l.fz != null || l.anBord) { this.raum.clientSenden(sid, 'meldung', 'Bot-Modus: erst aussteigen'); this.raum.clientSenden(sid, 'botmodus', 0); return; }
      if (l.wache) wacheEnde(this.raum, sid, l);
      if (!l.afkBot) this.afkStart(sid, l, 'lässt jetzt einen Bot für sich spielen.');
      l.botModus = true; l.afkBot.modus = true;
      l.botHalt = { x: l.x, z: l.z, ebene: l.ebene ?? 0 };   // 0.99.128 der Held bleibt, wo er beim Einschalten stand
    } else if (!an && l.botModus) { l.botModus = false; l.aktivT = this.zeit; if (l.afkBot) this.zurueck(sid, l); }
    this.raum.clientSenden(sid, 'botmodus', l.botModus ? 1 : 0);
  }
  // Nachricht 'fenster' (Wache, server/botwache.mjs): Wer als Abwesender wieder ein Fenster öffnet, ist zurück (nicht beim Abschlussbild, das von selbst aufgeht)
  fenster(sid, offen) {
    const l = this.raum.lauf.get(sid); if (!l || l.bot || l.verwaist) return;
    const ende = ['sieg', 'gescheitert'].includes(this.raum.evak?.phase);
    if (offen && !l.fenster && l.afkBot && !l.botModus && this.einst.wache && !ende) { l.aktivT = this.zeit; this.zurueck(sid, l); }
    l.fenster = offen; wachePruefen(this.raum, sid, l);
  }
  afkPruefen() {
    const sek = this.einst.afk;
    for (const [sid, l] of [...this.raum.lauf]) {
      if (l.bot) continue;
      if (l.verwaist) { if (this.zeit >= l.verwaist || !this.raum.clients.length) { this.raum.figurEntfernen(sid); this.anpassen(); } continue; }
      l.aktivT ??= this.zeit;
      if (l.fenster && this.einst.wache && !l.unten) l.aktivT = this.zeit;   // offenes Fenster: kein Abwesend (dort sichert die Wache)
      if (l.unten && l.frage !== FRAGE.offen) l.aktivT = this.zeit;   // wer liegt, kann nichts tun: abwesend ist nur, wer die Neustart-Frage unbeantwortet lässt (und wer „Warten“ wählt, wartet)
      if (!l.afkBot && sek > 0 && l.fz == null && !l.anBord && this.zeit - l.aktivT >= sek) this.afkStart(sid, l, 'ist abwesend – ein Bot übernimmt.');
      else if (l.afkBot && !(sek > 0) && !l.botModus) this.zurueck(sid, l);
    }
  }
  // Verbindung weg (nicht selbst gegangen): die Figur bleibt als Vertretung; true = bleibt
  austritt(client, code) {
    const raum = this.raum, sid = client.sessionId, l = raum.lauf.get(sid), zeit = this.einst.vertretung;
    if (!l || l.bot || code === 4000 || !(zeit > 0) || !raum.clients.some(c => c.sessionId !== sid)) return false;
    raum.fahr.aussteigen(sid, true); raum.sicht.delete(sid); raum.sichtZ.delete(sid); raum.tueren.austritt(sid); raum.chat.austritt(sid); raum.sprache.austritt(sid);
    l.fenster = false; wacheEnde(raum, sid, l);
    l.verwaist = this.zeit + zeit; l.queue.length = 0;
    if (!l.afkBot) this.afkStart(sid, l, 'hat die Verbindung verloren – ein Bot übernimmt.');
    return true;
  }
  // Wiederbeitritt unter demselben Namen: Ort und Zustand der vertretenen Figur (die alte Figur wird entfernt, ihr Inventar geht über den Spielstand über)
  uebernehmen(name) {
    for (const [sid, l] of this.raum.lauf) {
      if (!l.verwaist || String(this.raum.state.spieler.get(sid)?.name).toLowerCase() !== String(name).toLowerCase()) continue;
      const alt = { x: l.x, z: l.z, ebene: l.ebene, blick: l.blick, lp: l.lp, unten: l.unten, untenSek: l.untenSek, hilfe: l.hilfe, platz: l.platz };
      this.raum.figurEntfernen(sid, true); this.raum.broadcast('meldung', `${name} ist wieder da.`);
      return alt;
    }
    return null;
  }

  // ---------- Tick ----------
  schritt(dt, jetzt) {
    this.zeit += dt; this.dt = dt; if (this.raum.welt.botWeg) this.raum.welt.botWeg.gitterRest = 6;   // ms je Takt für neue Hausraster (server/botweg.mjs hausGitter)
    if ((this.afkT -= dt) <= 0) { this.afkT = AFK_TAKT; this.afkPruefen(); }
    for (const [sid, l] of this.raum.lauf) {
      if (l.gk) continue;   // 12.12. Bots der Grabenübung steuert server/grabenkampf.mjs
      if (l.fenster || l.wache) wachePruefen(this.raum, sid, l);
      if (l.wache) { wacheSchritt(this.raum, sid, l, dt, jetzt); continue; }
      const b = l.bot ?? l.afkBot; if (!b) continue;
      if (b.ort && abstand(b.ort, l) > 4) { b.pfad = null; b.wp = null; b.tun = null; b.denkBis = 0; }   // versetzt (Neustart am Safehouse)
      (b.ort ??= {}).x = l.x; b.ort.z = l.z;
      if (l.fz != null && l.bot && !l.unten) { anhalten(b); b.tun = null; if (this.zeit >= b.denkBis) { b.denkBis = this.zeit + DENK_TAKT; imFahrzeug(this.raum, sid, l, b); } if (b.fahrt) fluchtSchritt(this.raum, sid, l, b, dt); continue; }   // Mitfahrer/Schütze (server/botfahrt.mjs)
      if (l.fz == null) b.fahrt = null;
      if (l.unten || l.aufT > 0 || l.fz != null || l.anBord) { anhalten(b); b.tun = null; continue; }
      if (l.aktion?.art === 'klettern' || l.aktion?.art === 'barrikade') { anhalten(b); b.tun = null; handeln(this.raum, sid, l, b, dt, jetzt); continue; }   // P3: stillhalten, bis Brett bzw. Klettern fertig ist
      if (this.zeit >= b.denkBis) { b.denkBis = this.zeit + DENK_TAKT; const t = performance.now(), wege = this.weg?.pfade ?? 0; denken(this.raum, sid, l, b); b.gedanke ??= gedankeAus(b); this.raum.messer?.teil(`[bot] denkt „${b.gedanke ?? ''}“, Wege ${(this.weg?.pfade ?? 0) - wege}`, performance.now() - t); }   // 26.12. ab 8 ms einzeln im Protokoll (server/taktmesser.mjs)
      sprungAusweichen(this.raum, sid, l, b);   // P6: ansetzenden Zombies ausweichen
      const tH = performance.now(), wegeH = this.weg?.pfade ?? 0; handeln(this.raum, sid, l, b, dt, jetzt); this.raum.messer?.teil(`[bot] handelt ${b.tun?.key ?? ''}, Wege ${(this.weg?.pfade ?? 0) - wegeH}`, performance.now() - tH);
    }
    // 0.99.18 Testmenü „Bot-Gedanken“: alle 0,5 s an die Superuser, die es eingeschaltet haben
    if ((this.gedT = (this.gedT ?? 0) - dt) <= 0) {
      this.gedT = 0.5;
      const an = [...this.raum.lauf].filter(([, l]) => l.suGedanken).map(([id]) => id);
      if (an.length) { const liste = [...this.raum.lauf].filter(([, l]) => l.bot ?? l.afkBot).map(([id, l]) => [id, (l.bot ?? l.afkBot).gedanke ?? '']); for (const id of an) this.raum.clientSenden(id, 'bg', liste); }
    }
  }
  // wer hebt den Liegenden auf? Der nächste gesteuerte (Bot oder Vertretung) mit großem Medikit, bei einem Menschen auch der zweitnächste
  liegender(sid, l) {
    let best = null;
    for (const [uid, u] of this.raum.lauf) {
      if (!u.unten || uid === sid || abstand(l, u) > HILFE_WEITE) continue;
      const helfer = [...this.raum.lauf].filter(([, h]) => (h.bot || h.afkBot) && !h.unten && !h.anBord && belebenMit(h, u)).sort((p, q) => abstand(p[1], u) - abstand(q[1], u)).map(([s]) => s);
      const rang = helfer.indexOf(sid); if (rang < 0 || rang > (u.bot ? 0 : 1)) continue;
      const d = abstand(l, u); if (!best || d < best.d) best = { sid: uid, l: u, d };
    }
    return best;
  }
  // Tür (Haus- oder Zimmertür) näher als r am Bot, im selben Geschoss
  tuerNahe(l, r = 1.0) {
    const innen = this.raum.welt.innen, hk = innen ? innen.hausAn(l.x, l.z) : -1; if (hk < 0) return null;
    this.tueren ??= new Map();
    let liste = this.tueren.get(hk); if (!liste) { liste = [...innen.tueren.values()].filter(t => t.hk === hk); this.tueren.set(hk, liste); }
    return liste.find(t => (t.ebene ?? 0) === (l.ebene ?? 0) && abstand(t, l) < r) ?? null;
  }
}

// Fluchtpunkt: 10 m in die Richtung, in der die jagenden Zombies am weitesten weg sind (frei erreichbar), nahe am Menschen bevorzugt
export function fluchtpunkt(raum, l, jaeger, mensch) {
  const sys = raum.bots, k = raum.welt.kollision, eb = l.ebene ?? 0, drin = (raum.welt.innen?.hausAn(l.x, l.z) ?? -1) >= 0;
  const naehe = p => { let d = 1e9; for (const e of jaeger) d = Math.min(d, abstand(p, e.z)); return d; };
  let best = null, bw = naehe(l) + 1;
  for (let i = 0; i < 12; i++) {
    const w = i * Math.PI / 6, p = { x: l.x + Math.sin(w) * 10, z: l.z + Math.cos(w) * 10, ebene: eb };
    if (drin ? !k.sichtfreiBreit(l.x, l.z, p.x, p.z, 0.35, eb) || k.blockiert(p.x, p.z, 0.4, eb) : !sys.weg.frei(l.x, l.z, p.x, p.z)) continue;
    const wert = naehe(p) - (mensch ? Math.max(0, abstand(p, mensch.l) - 15) * 0.5 : 0);
    if (wert > bw) { bw = wert; best = p; }
  }
  return best;
}

// 0.99.18 was ein Bot gerade tut, wenn denken() es nicht selbst beschrieben hat (Testmenü „Bot-Gedanken“)
const TUN_TEXT = { deckung: 'zur Deckung', guck: 'zum Guckpunkt', folgen: 'folgt', hilfe: 'hilft auf', flucht: 'flieht', seite: 'tritt zur Seite', nahkampf: 'Nahkampf', tuer: 'macht Tür frei', safe: 'zum Safehouse', verwundet: 'verwundet → Deckung', artillerie: 'weicht der Artillerie aus', marsch: 'marschiert', posten: 'auf dem Weg', sturm: 'Häuserkampf', zug: 'zum Auftrag' };
export function gedankeAus(b) {
  const t = b.tun ? (TUN_TEXT[b.tun.key] ?? b.tun.key) : b.liegt ? 'liegt' : 'steht';
  return t + (b.feuer ? ' – schießt' : '') + (b.erg?.r === 'fest' && b.tun ? ' (hängt fest)' : '') + (b.lage?.urteil && b.lage.urteil !== 'ruhe' ? ' [' + b.lage.urteil + ']' : '');
}

// Entscheiden (alle DENK_TAKT s): setzt b.tun (Gehziel oder null = stehen), b.feuer/b.schlag (Zombie-Id), b.helfen
function denken(raum, sid, l, b) {
  const sys = raum.bots, jetzt = sys.zeit, eb = l.ebene ?? 0;
  b.tun = null; b.feuer = null; b.schlag = null; b.helfen = false; b.liegt = false; b.liegtFeuer = false; b.darfImmer = false; b.gedanke = null;
  const zs = lage(raum, l), jaeger = zs.filter(e => e.jagt), jagtNah = jaeger[0]?.d ?? 99, deck = deckPerson(raum, l, b), ruft = kommtZu(raum, l, b), mensch = deck ?? ruft ?? sys.naechsterMensch(l);
  // 0.99.77 „kommt“: Vorrang fürs Kommen, solange der Rufer weiter als KOMMEN.da m weg ist; unter direktem Beschuss (≤ KOMMEN.beschuss s) darf er kurz Deckung nehmen
  const daR = b.lage?.feind > 0 ? KOMMEN.daFeind : KOMMEN.da;   // bei bekanntem Feind folgt er mit 5–10 m Abstand (folgen)
  const eilt = !!ruft && (ruft.d > daR || (ruft.l.ebene ?? 0) !== eb), feuerAuf = (raum.zombies?.zeit ?? 0) - (b.beschossen ?? -1e9) < KOMMEN.beschuss, zaudern = !eilt || feuerAuf;
  if (ruft) kommenMelden(sys, sid, l, b, ruft, eilt, daR);
  const kl = lageAn(raum, b);   // 0.99.1 Gregor: Lagebeurteilung im Krieg (server/botlage.mjs), höchstens 1×/s
  if (kl) { lageBeurteilen(raum, sid, l, b, zs); b.zurDeckung = verwundetUnterwegs(l, b); } else { b.lage = null; b.zurDeckung = false; }
  b.niederhalten = false; zugFuer(raum, sid, l, b, mensch);   // 24.12. selbständig zum Auftrag (server/botauftrag.mjs)
  versorgen(raum, sid, l, b, jagtNah);
  if (l.aktion) { if (jagtNah < 5 || (zs[0]?.d ?? 99) < 3) aktionAbbrechen(raum, sid); else return; }   // durchsucht/verbindet sich: stehen bleiben, solange es geht
  if (raum.evak?.phase === 'einsteigen' && l.versteckt) raum.verstecke.verlassen(sid);
  if (raum.evak?.botSchritt(sid, l, b)) return;   // P3: zum Evakuierungsbus (hat Vorrang vor dem Kämpfen)
  if (botVersteck(raum, sid, l, b, zs, jaeger, mensch)) return;   // P7: verstecken bzw. versteckt bleiben
  if (b.ruhig && l.w.aktiv !== 0) waffeWechseln(l, 0);   // „Nicht schießen“ (server/botbefehle.mjs): Nahkampfwaffe in die Hand
  const reich = b.ruhig ? 0 : waffeWaehlen(raum, l, b, zs.find(e => e.sicht && (e.jagt || e.d < 10))?.d ?? 20);
  if (!b.ruhig && !reich && munitionHolen(raum, sid, l, b, mensch, false)) return;   // 20.12. Krieg: leer geschossen → Nachschub beim Kameraden statt Fäuste (server/botmunition.mjs)
  // 1. vor einer Horde zurückweichen (rennen; wer keinen Ausweg hat, kämpft)
  const viele = jaeger.filter(e => e.d < HORDE_UMKREIS).length, sturm = raum.haeuserkampf?.botDabei(sid);   // Paket 3a: im Häuserkampf nicht vor der Hausbesatzung zurück (Feindsoldaten zählen im Gefecht als Jäger)
  if ((viele >= HORDE_AB && !sturm) || (viele >= 3 && l.lp < 40) || (!reich && jagtNah < 8 && (l.lp < 35 || viele >= 3))) {   // nur ein Messer: schon vor dreien oder angeschlagen zurück
    if (!b.flucht || jetzt >= b.flucht.bis) b.flucht = { ziel: fluchtpunkt(raum, l, jaeger, mensch), bis: jetzt + 1 };
    if (b.flucht.ziel) { b.tun = { key: 'flucht', ziel: b.flucht.ziel, halt: 0.5, rennen: true }; if (!b.afk) sys.sagen(sid, tx(b, 'Zu viele – zurück!', 'Too many – fall back!')); return; }
  }
  // 2. Kampfziel
  nachziehen(raum, sid, b);
  const art = (l.seite ?? 'bw') === 'bw' && l.fz == null && raum.artAlarm?.length ? schutz(raum, 'bw', l, b) : null;   // 0.99.145 Artillerie: raus aus dem Zielgebiet
  if (art) {
    b.feuer = null;
    if (art.da) { b.liegt = true; b.darfImmer = true; b.ein.b = Math.atan2(art.mitte.x - l.x, art.mitte.z - l.z); }
    else b.tun = { key: 'artillerie', ziel: { x: art.ziel.x, z: art.ziel.z, ebene: 0 }, halt: 1, rennen: true };
    if (!b.afk) sys.sagen(sid, tx(b, 'Artillerie! Raus hier!', 'Artillery! Get out of here!'));
    return;
  }
  const marschiert = kl && !!(b.marsch || b.befehl?.art === 'dorthin');
  const fern = !marschiert && mensch && mensch.d > (eilt ? 8 : 22) && !b.zug;   // der Mensch ist weitergezogen: nur noch wehren, sonst hinterher
  const zu = id => (b.zu?.get(id) ?? 0) > jetzt, weite = reich ? reich * 0.95 : 12;
  // beim Decken zuerst, wer den Gedeckten angreift oder nahe bei ihm ist
  let ziel = b.ruhig ? null : (deck && zielWahl(sid, zs.filter(e => e.z.ziel === deck.sid || abstand(e.z, deck.l) < DECK.wahl), weite, zu)) || zielWahl(sid, zs, weite, zu);
  if (ziel && fern && ziel.z.ziel !== sid && ziel.d > 8) ziel = null;
  if (kl && ziel && !deck && !b.ruhig) {   // 0.99.1 Gregor: gemeinsames Ziel (worauf der Mensch schießt bzw. der zuerst gemeldete), außer jemand greift ihn selbst aus der Nähe an
    const gz = gemeinsamesZiel(raum, l, zs, weite, zu);
    if (gz && !(ziel.d < 15 && ziel.z.ziel === sid)) ziel = gz;
  }
  if (!l.aktion && panzerSchuss(raum, sid, l, b, zs)) return;
  if (ziel && !l.aktion) granateWerfen(raum, sid, l, b, zs);   // 0.96.0 Panzerfaust/RPG gegen Panzer, Handgranate gegen Gruppen (server/botbeute.mjs)
  if (b.ruhig) b.schlag = notwehr(l, zs)?.z.id ?? null;
  if (ziel && reich) { b.feuer = ziel.z.id; if (b.zielId !== ziel.z.id) { b.zielId = ziel.z.id; b.feuerAb = jetzt + 0.2 + Math.random() * 0.3; } }   // neues Ziel: kurze Reaktionszeit
  // 3. Liegenden Mitspieler aufheben (schießt dabei weiter)
  const um = b.befehl?.art === 'hilf' ? raum.lauf.get(b.befehl.fuer) : null;   // „Hilf mir“: dieser Bot geht auf jeden Fall hin
  const befohlen = um?.unten && belebenMit(l, um) && abstand(l, um) <= HILFE.weit ? { sid: b.befehl.fuer, l: um, d: abstand(l, um) } : null;
  let liegt = jagtNah > 3 ? befohlen ?? sys.liegender(sid, l) : null;
  if (liegt && !befohlen && kl && !belebenErlaubt(raum, sid, l, b, liegt)) liegt = null;   // 0.99.1 Feind überlegen: erst Rauch bzw. niederhalten
  if (liegt) {
    if (liegt.d <= HELFEN_REICHWEITE - 0.3 && (liegt.l.ebene ?? 0) === eb) { b.helfen = true; if (!b.feuer) b.ein.b = Math.atan2(liegt.l.x - l.x, liegt.l.z - l.z); }
    else { b.tun = { key: 'hilfe', ziel: { x: liegt.l.x, z: liegt.l.z, ebene: liegt.l.ebene ?? 0 }, halt: 1.3, rennen: true }; b.feuer = ziel && ziel.d < 6 && reich ? ziel.z.id : null; }
    if (!b.afk) sys.sagen(sid, tx(b, `Ich helfe ${raum.state.spieler.get(liegt.sid)?.name ?? 'dir'} auf!`, `Helping ${raum.state.spieler.get(liegt.sid)?.name ?? 'you'} up!`));
    return;
  }
  // Paket 3a Gregor: „Spieler-Bots nehmen nicht am Stack teil“ – Häuserkampf der eigenen Seite in der Nähe: hinten an der Reihe anstellen, mit hinein (server/haeuserkampf.mjs)
  const hk = !deck && !eilt && !befohlen && !marschiert ? raum.haeuserkampf?.botAuftrag(sid, l, b, mensch) : null;
  if (hk) {
    if (hk.still) b.feuer = null;   // an der Wand bleibt die Reihe still, Feuerschutz geben die anderen
    if (abstand(l, hk.ziel) > hk.halt || eb !== hk.ziel.ebene) b.tun = { key: 'sturm', ziel: hk.ziel, halt: hk.halt, rennen: false };   // 11.12. im Angriff gehen
    else if (hk.blick != null && !b.feuer) b.ein.b = hk.blick;
    return;
  }
  if (kl && zaudern && lageSchritt(raum, sid, l, b, mensch)) return;   // 0.99.1 verwundet zurück, absetzen, allein zurück zur Gruppe, Leine zum Menschen
  if (marschiert && marschSchritt(raum, sid, l, b, ziel, reich)) return;   // 0.99.113 Befehle „Dorthin“, „Vorrücken“, „Flankieren“, „Einsickern“ (server/botmarsch.mjs)
  if (kl && zaudern && !(ziel && reich) && !deck && ueberfallSchritt(raum, sid, l, b)) return;   // 0.99.18 Feuerüberfall, Schütze nicht zu sehen: Deckung bzw. hinlegen und beobachten
  if (ziel && reich && !deck && zaudern && gefechtSchritt(raum, sid, l, b, ziel, reich)) return;   // 0.89.0 im Krieg: Deckung, Feuer und Bewegung (server/botgefecht.mjs)
  if (ziel && !(eilt && reich)) {   // eilt: schießt im Gehen (b.feuer bleibt) und folgt unten
    if (reich) {   // stehen und schießen; steht dauernd jemand in der Schussbahn: 2,5 m zur Seite treten
      if ((b.gesperrtN ?? 0) >= 3 && ziel.d > 4) {
        const w = Math.atan2(ziel.z.x - l.x, ziel.z.z - l.z), k = raum.welt.kollision; b.gesperrtN = 0;
        for (const s of b.nr % 2 ? [1, -1] : [-1, 1]) {
          const p = { x: l.x + Math.cos(w) * 2.5 * s, z: l.z - Math.sin(w) * 2.5 * s, ebene: eb };
          if (!k.blockiert(p.x, p.z, 0.4, eb) && k.sichtfreiBreit(l.x, l.z, p.x, p.z, 0.3, eb)) { b.ausweich = { ziel: p, bis: jetzt + 1.5 }; break; }
        }
      }
      if (b.ausweich && jetzt < b.ausweich.bis && abstand(l, b.ausweich.ziel) > 0.4) b.tun = { key: 'seite', ziel: b.ausweich.ziel, halt: 0.4, rennen: false };
      else if (deck && deck.d > DECK.nach) deckSchritt(raum, sid, l, b, deck, jaeger);   // zu weit zurück: schießend nachrücken
      return;
    }
    const nk = nahkampfWerte(l);
    if (ziel.jagt || ziel.d < 3) {   // ohne Schusswaffe keinen ruhigen Zombie reizen
      b.schlag = ziel.z.id;
      if (ziel.d > nk.reichweite - 0.3 && !raum.welt.kollision.barrikadeZwischen(l.x, l.z, ziel.z.x, ziel.z.z, eb)) b.tun = { key: 'nahkampf', ziel: { x: ziel.z.x, z: ziel.z.z, ebene: ziel.z.ebene ?? 0 }, halt: nk.reichweite - 0.5, rennen: ziel.d > 4 };
      return;
    }
  }
  if (!ziel && !deck && !b.modus && munitionHolen(raum, sid, l, b, mensch, true)) return;   // 20.12. Reserve knapp: in Ruhe beim Kameraden nachfüllen
  if (!ziel && !deck && !b.modus && beuteSchritt(raum, sid, l, b, zs, willNehmen)) return;   // 0.96.0 Beute vom Boden (≤ 15 m Umweg, kein Feind nah)
  if (!ziel && !deck && !eilt && gefechtHalten(raum, sid, l, b)) return;   // 0.89.0 nach Feindkontakt in der Deckung bleiben
  // 4. Auftrag des Planers (Vertretungen folgen nur)
  if ((!b.afk || b.modus) && deck) return deckSchritt(raum, sid, l, b, deck, jaeger);   // 0.92.0 Bot-Modus: spielt wie ein richtiger Bot (Deckung, Planer)
  if (b.modus && !b.befehl && l.botHalt) {   // 0.99.128 Gregor: im Bot-Modus bleibt der eigene Held am Ort (Deckung und Kampf oben), er läuft keinem nach
    const h = l.botHalt, d = abstand(l, h);
    if (d > 1.5 || (l.ebene ?? 0) !== h.ebene) b.tun = { key: 'posten', ziel: h, halt: 0.8, rennen: d > 6 };
    return;
  }
  if (b.zug && zugSchritt(raum, sid, l, b, mensch)) return;
  const pa = b.plan.auftrag;   // 0.96.0 Gregor: im Krieg ohne Befehl vor dem Spieler in Deckung (nur Beutesuchen aus Gelegenheit weicht)
  if ((!b.afk || b.modus) && (!pa || (pa.art === 'suchen' && pa.gelegenheit)) && vorSpieler(raum, sid, l, b, mensch)) return;
  if ((!b.afk || b.modus) && planSchritt(raum, sid, l, b)) return;
  folgen(raum, sid, l, b, b.afk ? sys.naechsterMitspieler(sid, l) : mensch);
}

// 0.99.77 „kommt“: der Rufer (b.befehl.fuer), solange der Vorrang läuft und er steht; sonst null (dann folgt der Bot wie immer dem nächsten Menschen)
function kommtZu(raum, l, b) {
  const bf = b.befehl; if (bf?.art !== 'komm' || raum.bots.zeit >= (b.kommBis ?? 0)) return null;
  const m = raum.lauf.get(bf.fuer); if (!m || m.bot || m.afkBot || m.unten || m.suUnsichtbar) return null;
  return { sid: bf.fuer, l: m, d: abstand(l, m) };
}
// „Bin da!“ beim Ankommen; kommt er nicht weiter (geheZu 'fest'): erst geradewegs zum Rufer (b.kommDirekt, folgen), beim zweiten Mal „Komme nicht durch!“
function kommenMelden(sys, sid, l, b, ruft, eilt, daR) {
  if (!eilt) { if (!b.kommDa && b.kommWeg && ruft.d <= daR) { b.kommDa = true; b.kommDirekt = false; sys.sagen(sid, tx(b, 'Bin da!', "I'm here!"), true); } return; }
  b.kommDa = false; b.kommWeg = true;
  if (b.erg?.key === 'folgen' && b.erg.r === 'fest') {
    b.erg = null; b.pfad = null; b.wp = null; b.kommFest = (b.kommFest ?? 0) + 1; b.kommDirekt = true;
    if (b.kommFest === 2) sys.sagen(sid, tx(b, 'Komme nicht durch!', "Can't get through!"), true);
  }
}

// 13.12. Gregor: „Generell sollen nicht so viele Bots in Räume kommen, oft ist es zu gedrängt, gerade wenn ich mit vielen Bots spiele.“ Geht der Mensch in ein Haus, folgen ihm nur
// HAUS_FOLGEN.max Bots (wer schon drin ist zuerst, sonst die nächsten); die anderen bleiben draußen HAUS_FOLGEN.rand m vor dem Haus auf ihrer Seite und sichern. true = wartet draußen
export const HAUS_FOLGEN = { max: 2, rand: 3, nah: 1.5 };
function draussenWarten(raum, sid, l, b, m) {
  const sys = raum.bots, innen = raum.welt.innen, hk = innen.hausAn(m.l.x, m.l.z), drin = q => innen.hausAn(q.x, q.z) === hk;
  const folger = sys.botListe().filter(([s2, bl, bb]) => s2 === sid || drin(bl) || (bb.folgtWem === m.sid && sys.zeit - (bb.folgtT ?? -1e9) < 1))   // wer schon drin ist, belegt einen Platz
    .sort((p, q) => (drin(q[1]) - drin(p[1])) || abstand(p[1], m.l) - abstand(q[1], m.l));
  if (folger.findIndex(([s]) => s === sid) < HAUS_FOLGEN.max) return false;
  const h = innen.haeuser[hk]; if (!h?.bbox) return false;   // hausAn liefert den Index
  const R = HAUS_FOLGEN.rand, [x0, z0, x1, z1] = [h.bbox[0] - R, h.bbox[1] - R, h.bbox[2] + R, h.bbox[3] + R];
  let x = Math.min(x1, Math.max(x0, l.x)), z = Math.min(z1, Math.max(z0, l.z));
  if (x > x0 && x < x1 && z > z0 && z < z1) {   // im Rechteck (drinnen oder dicht an der Wand): zum nächsten Rand
    const e = [[x - x0, x0, z], [x1 - x, x1, z], [z - z0, x, z0], [z1 - z, x, z1]].sort((p, q) => p[0] - q[0])[0]; x = e[1]; z = e[2];
  }
  const k = raum.welt.kollision;
  if (k.blockiert(x, z, 0.4, 0)) for (let i = 1; i < 12; i++) { const w = i * 0.9, px = x + Math.sin(w) * (1 + i * 0.4), pz = z + Math.cos(w) * (1 + i * 0.4); if (!k.blockiert(px, pz, 0.4, 0) && innen.hausAn(px, pz) < 0) { x = px; z = pz; break; } }
  b.folgt = false;
  if (Math.hypot(l.x - x, l.z - z) < HAUS_FOLGEN.nah && (l.ebene ?? 0) === 0 && innen.hausAn(l.x, l.z) < 0) { b.tun = null; return true; }   // draußen am Platz: stehen und sichern
  b.tun = { key: 'folgen', ziel: { x, z, ebene: 0 }, halt: 0.8, rennen: false };
  return true;
}
// Dem Menschen folgen: fester Platz schräg hinter ihm; nah genug → stehen bleiben (nicht in einer Tür). Niemand da: zum eigenen Platz im Safehouse
function folgen(raum, sid, l, b, m) {
  const sys = raum.bots, k = raum.welt.kollision, eb = l.ebene ?? 0;
  if (!m) { const p = raum.welt.start[(l.platz ?? 0) % raum.welt.start.length]; if (abstand(l, p) > 2 || eb) b.tun = { key: 'safe', ziel: { x: p.x, z: p.z, ebene: 0 }, halt: 1, rennen: true }; return; }
  const an = m.l, ae = an.ebene ?? 0, d = m.d, drin = (raum.welt.innen?.hausAn(an.x, an.z) ?? -1) >= 0;
  const nah = drin ? 2.4 : 3.5, weit = !drin && b.lage?.feind > 0;   // 0.99.1 Gregor: bei bekanntem Feind 5–10 m Abstand zueinander statt dicht hinter dem Menschen
  const innen = raum.welt.innen, getrennt = innen && innen.hausAn(l.x, l.z) !== innen.hausAn(an.x, an.z);   // 0.99.58 Wand dazwischen (anderes Haus bzw. drinnen/draußen): nie „nah genug“
  b.folgtWem = m.sid; b.folgtT = sys.zeit;
  if (drin && draussenWarten(raum, sid, l, b, m)) return;   // 13.12. höchstens HAUS_FOLGEN.max Bots mit ins Haus
  if (!weit && ae === eb && !getrennt && d < (b.folgt ? nah : nah + 1.2)) {
    b.folgt = false;
    const t = sys.tuerNahe(l);
    if (t) {   // Tür frei machen: 1,6 m zur Seite des Bots
      const s = (l.x - t.x) * t.nx + (l.z - t.z) * t.nz >= 0 ? 1 : -1;
      for (const f of [s, -s]) { const p = { x: t.x + f * t.nx * 1.6, z: t.z + f * t.nz * 1.6, ebene: eb }; if (!k.blockiert(p.x, p.z, 0.35, eb)) { b.tun = { key: 'tuer', ziel: p, halt: 0.3, rennen: false }; break; } }
    }
    return;
  }
  b.folgt = true;
  const nr = Math.max(0, sys.botListe().findIndex(([s]) => s === sid)), w = an.blick + Math.PI + ((nr % 2) - 0.5) * (weit ? 2.2 : 1.2), r = weit ? 5 + (nr >> 1) * 3.5 : (drin ? 1.6 : 2.4) + (nr >> 1) * 1.1;
  let ziel = { x: an.x + Math.sin(w) * r, z: an.z + Math.cos(w) * r, ebene: ae }, halt = 0.7;
  if (b.kommDirekt || d > (weit ? 20 : 12) || k.blockiert(ziel.x, ziel.z, 0.4, ae) || !k.sichtfrei(an.x, an.z, ziel.x, ziel.z, ae)) { ziel = { x: an.x, z: an.z, ebene: ae }; halt = nah - 0.5; }
  if (weit && ae === eb && !getrennt && abstand(l, ziel) < (halt === 0.7 ? 1.2 : nah)) { b.folgt = false; b.tun = null; return; }   // am Platz: stehen bleiben
  b.tun = { key: 'folgen', ziel, halt, rennen: d > 7 || an.anim === 'rennen' };
}

// 0.99.20 Hausecken sichern (server/eckesichern.mjs): im Gefecht beim freien Gehen, ohne Feindkontakt, nicht beschossen, kein Feuer – nie auf der Flucht oder im Sprung
const ECKE_TUN = new Set(['folgen', 'vor', 'beute', 'holen', 'posten', 'safe', 'bus', 'fz', 'deck', 'bauk']);
function eckeErlaubt(raum, b) {
  if (!ECKE_TUN.has(b.tun?.key) || !lageAn(raum, b) || b.feuer || b.schlag || b.absetz || b.abhauen) return false;
  if (b.lage && b.lage.urteil !== 'ruhe') return false;
  return (raum.zombies?.zeit ?? 0) - (b.beschossen ?? -1e9) > 5;
}
// Ausführen (jeden Tick): lenken, schießen/schlagen/helfen, Eingabe in die Warteschlange
// 0.81.0 Spieler der anderen Seite als Ziel (wie in botkampf.lage) oder null
function feindSpieler(raum, l, id) {
  const q = id != null ? raum.lauf.get(id) : null; if (!q || q.unten || (q.seite ?? 'bw') === (l.seite ?? 'bw')) return null;
  return { id, x: q.x, z: q.z, ebene: q.ebene ?? 0, spieler: true, hingelegt: !!q.hingelegt, geduckt: !!q.geduckt };
}
// 11.12. Gregor: wie die Soldaten – direkter Beschuss wirkt BESCHUSS_S; hinlegen im Gefecht nur dann (Ausnahme Scharfschützengewehr, Hinterhalt/Artillerie: b.darfImmer)
const beschossen = (raum, b) => (raum.zombies?.zeit ?? 0) - (b.beschossen ?? -1e9) < BESCHUSS_S;
const darfLiegen = (raum, l, b) => raum.einst.spielart !== 'gefecht' || b.darfImmer || beschossen(raum, b) || ZF_GEWEHRE.includes(l.w.plaetze[l.w.aktiv - 1]?.art);
export function handeln(raum, sid, l, b, dt, jetzt) {
  if (b.tun) b.erg = { key: b.tun.key, r: geheZu(raum, sid, l, b, b.tun.ziel, { ...b.tun, ecke: eckeErlaubt(raum, b) }) }; else { anhalten(b); b.ecke = null; }
  let zielt = 0;
  const z = raum.zombies.liste.get(b.feuer ?? b.schlag) ?? feindSpieler(raum, l, b.feuer);   // 0.81.0 auch ein Spieler der anderen Seite
  if (z && !z.tot) {
    const w = Math.atan2(z.x - l.x, z.z - l.z);
    if (b.feuer) {
      zielt = 1; b.ein.b = w; b.ein.s = b.liegtFeuer && darfLiegen(raum, l, b) ? 2 : 0; l.blick = w;   // 0.99.18 ohne Deckung bzw. am Guckpunkt liegend schießen
      if (feuern(raum, sid, l, b, z) === 'gesperrt' && abstand(l, z) < 1.5 && !(l.klingT > 0)) raum.schlagen(sid, w);   // Bahn versperrt und der Zombie steht vor ihm: zuschlagen
    }
    else if (abstand(l, z) <= nahkampfWerte(l).reichweite && (z.ebene ?? 0) === (l.ebene ?? 0)) { b.ein.b = w; if (!(l.klingT > 0)) raum.schlagen(sid, w); }
  }
  if (b.helfen) l.helfenT = 1;
  if (b.liegt && !zielt) { b.ein.s = darfLiegen(raum, l, b) ? 2 : 0; b.ein.dx = 0; b.ein.dz = 0; }   // 0.89.0 zwischen den Feuerstößen hinlegen
  liegeplatzSchritt(raum, sid, l, b);   // 0.99.57 nicht in einen anderen Liegenden hinein: erst zum freien Fleck (server/liegeplatz.mjs)
  // Gregor 8.12.: Hinlegen und Aufstehen dauern wie bei Spielern und Soldaten (gemeinsam/lagezeiten.mjs) – so lange bleibt der Bot am Ort und wechselt die Lage nicht erneut
  // (vorher lief er schon los, während die Figur noch aufstand: sah aus wie viel zu schnelles Kriechen/geducktes Gehen)
  if (b.lageT > 0) { b.lageT -= dt; b.ein.s = b.lageWar ? 2 : b.ein.s === 2 ? 0 : b.ein.s; b.ein.dx = 0; b.ein.dz = 0; }
  else if ((b.ein.s === 2) !== !!b.lageWar && b.ein.s !== 1 && raum.bots.zeit - (b.lageSeit ?? -1e9) < HALTEN_S) { b.ein.s = b.lageWar ? 2 : 0; if (b.lageWar) b.ein.dx = b.ein.dz = 0; }   // 11.12. Haltung mindestens HALTEN_S
  else if ((b.ein.s === 2) !== !!b.lageWar) { b.lageSeit = raum.bots.zeit; b.lageWar = b.ein.s === 2; b.lageT = b.lageWar ? SPIELER_LAGE_S.ab : SPIELER_LAGE_S.auf; b.ein.dx = 0; b.ein.dz = 0; }
  l.botDuck = raum.einst.spielart === 'gefecht' && b.ein.s === 0 && !!(b.ein.dx || b.ein.dz) && beschossen(raum, b);   // 11.12. gebückt gehen unter Beschuss (nur Darstellung)
  l.queue.push({ n: l.afkSeq ?? 0, dx: b.ein.dx, dz: b.ein.dz, s: b.ein.s, z: zielt, d: Math.min(dt, EINGABE_MAX_D), b: b.ein.b });
  l.letzte = jetzt;
}
