// SpielRaum: server-autoritativ. Tick 50 ms (Eingaben, Leben, Zombies), Patch 100 ms (Zustand + Sichtfilter an die Clients).
import { autosAusWracks } from './weltstand.mjs';
import { abzeichenSetzen } from './lehrsaal.mjs';
import { scharfMelden } from './scharfmeldung.mjs';
import { geraetSicht } from '../gemeinsam/sichtweite.mjs';
import { befehlWeg } from './botbefehle.mjs';
import { SanitaetSystem } from './sanitaet.mjs';
import { GeplauderSystem } from './geplauder.mjs';
import { LeuchtSystem } from './leuchtkugel.mjs';
import { nebelSperrt } from '../gemeinsam/nebel.mjs';
import { Nachschub } from './nachschub.mjs';
import { MunLkw } from './munlkw.mjs';
import { Qualm } from './qualm.mjs';   // 21.12. Qualm von Wracks, Bränden und Einschlägen sperrt die Sicht
import { monitorEventLoopDelay } from 'node:perf_hooks';
const schleife = monitorEventLoopDelay({ resolution: 20 }); schleife.enable();   // 0.99.21 Hänger der Ereignisschleife (auch außerhalb des Takts: GC, große Nachrichten), in der [leistung]-Zeile als „el“
import { KriegsWaffen } from './kriegswaffen.mjs';
import { PzfNachschub } from './pzfnachschub.mjs';
import { streuen } from '../gemeinsam/schuss.mjs';
import { Taktmesser } from './taktmesser.mjs';
import { BossSystem } from './boss.mjs';
import { heldenErlaubt } from '../gemeinsam/regeln.mjs';
import { Room, ServerError } from '@colyseus/core';
import { StateView, Encoder } from '@colyseus/schema';
import { Spieler, Zustand, Lauf, FIGUREN, sauberName } from './spieler.mjs';
import { Zombie } from './zombieschema.mjs';
import { netzKopieren, zombieKopieren } from './netzfeld.mjs';
import { ZombieSystem } from './zombies.mjs';
import { schadenSpieler, neustartSpieler, lebenSchritt, spielerTrennen } from './leben.mjs';
import { TICK_MS, PATCH_MS, MAX_SPIELER, SCHLAG_ABKLING, SCHLAG_DAUER, TREFFER_DAUER, ZOMBIE_SICHT_RADIUS, FRAGE, zuCm, SPIELER_LP, flugRichtung } from '../gemeinsam/regeln.mjs';
import { DACH } from '../gemeinsam/safedach.mjs';
import { ausOptionen } from './einstellungen.mjs';
import { schiessen } from './schiessen.mjs';
import { waffeWechseln, werferSchalten, nachladenStarten, waffenSchritt, ausgabe } from './waffen.mjs';
import { werferLeer } from './autowaffen.mjs';
import { m3Anmelden, m3Schritt, m3Beitritt, m3Austritt, aktionAbbrechen } from './m3.mjs';
import { NAHKAMPF } from '../gemeinsam/gegenstaende.mjs';
import { waffenAnwenden } from '../gemeinsam/waffenwerte.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { TuerSystem } from './tueren.mjs';
import { Chat } from './chat.mjs';
import { SprachSystem } from './sprache.mjs';
import { Durchsagen } from './radio.mjs';
import * as SU from './superuser.mjs';
import { standEinrichten, standBeitritt, standSchritt, standMunition } from './schiessstand.mjs';
import { pruefeZugang } from './zugang.mjs';
import { AufgabenSystem } from './aufgaben.mjs';
import { QuizSystem } from './quiz.mjs';
import { FahrSystem } from './fahren.mjs';
import { ZerstoerSystem } from './zerstoerung.mjs';
import { KriegsSchaden } from './kriegsschaden.mjs';
import { UntenListe } from './untenliste.mjs';
import { SEITE } from '../gemeinsam/front.mjs';
import { Militaer } from './militaer.mjs';
import { GranatSystem } from './granaten.mjs';
import { Scheiben } from './scheiben.mjs';
import { DrohnenSystem } from './drohne.mjs';
import { BotSystem } from './bots.mjs';
import { botStand } from './botbefehle.mjs';
import { staerkenSetzen, staerkeNachricht, hoer } from './staerken.mjs';
import { zombieZeiten } from './ki_treffer.mjs';
import { wirkung } from '../gemeinsam/faehigkeiten.mjs';
import { versorgungSchritt } from './versorgung.mjs';
import { ansteckungSchritt, anstecken } from './ansteckung.mjs';
import { Tageszeit } from './tageszeit.mjs';
import { BogenSystem } from './bogen.mjs';
import { EinschlagSystem } from './einschlag.mjs';
import { AufklaerungSystem } from './aufklaerung.mjs';
import { FlakSystem } from './flak.mjs';
import { KolonnenSystem } from './kolonne.mjs';
import { Lagebild } from './lagebild.mjs';
import { Bereitstellung } from './bereitstellung.mjs';
import { FeindHaeuser } from './feindhaeuser.mjs';
import { Auflauern } from './auflauern.mjs';
import { BewohnerSystem } from './bewohner.mjs';
import { GrossAngriff } from './grossangriff.mjs';
import { Hubschrauber } from './hubschrauber.mjs';
import { Vorposten } from './vorposten.mjs';
import { Transportflug } from './transportflug.mjs';
import { LkwTransport } from './lkwtransport.mjs';
import { endziel, EinsatzSystem, mensch } from './einsatz.mjs';
import { SchiffSystem } from './schiff.mjs';
import { RaketenStellung } from './raketenstellung.mjs';
import { HochdachSystem } from './hochdach.mjs';
import { Lage } from './lage.mjs';
import { GegnerSystem } from './gegner.mjs';
import { SchuetzenOrt, vonSoldat } from './schuetzenort.mjs';
import { RAKETEN_JE_SCHUETZE, GP30_KI } from '../gemeinsam/gegner.mjs';
import { richten } from '../gemeinsam/ballistik.mjs';
import { VersteckSpiel, VERSTECKT_GESPERRT } from './versteckspiel.mjs';
import { GeheimSystem } from './geheim.mjs';
import { BarrikadenSystem } from './barrikaden.mjs';
import { FensterKlettern } from './fensterklettern.mjs';
import { EvakSystem } from './evakuierung.mjs';
import { PunkteSystem } from './punkte.mjs';
import { ErfahrungSystem } from './erfahrung.mjs';
import { Inventar, bindeMunition } from './inventar.mjs';
import { neueWaffen } from '../gemeinsam/waffen.mjs';
import { startBeitritt, startNeu } from './startausruestung.mjs';
import { spielstandDa } from './spielstand.mjs';
import { spielstandLoeschen, spielstandZwischen } from './spielstand.mjs';
import { BuendelSystem } from './buendel.mjs';
import { medikitVerstecken } from './medikit.mjs';
import { ZufallsFunde } from './zufallsfunde.mjs';
import { MenschenSystem } from './menschen.mjs';
import { westeWirkt, helmWirkt } from '../gemeinsam/westen.mjs';
import { VerkehrSystem } from './verkehr.mjs';
import { HinterlandSystem } from './hinterland.mjs';
import { StuetzpunktSystem } from './stuetzpunkt.mjs';
import { VorrueckSystem } from './vorruecken.mjs';
import { StrassenRaeumer } from './strassenraeumer.mjs';   // 23.12. Büffel räumt Wracks vor dem Vorstoß
import { FahrzeugwacheSystem } from './fahrzeugwache.mjs';
import { StreifenSystem } from './streifen.mjs';
import { StellungenSystem } from './stellungen.mjs';
import { Linie } from './linie.mjs';
import { BergungSystem } from './bergung.mjs';
import { GrosshallenSystem } from './grosshallen.mjs';
import { HaeuserkampfSystem } from './haeuserkampf.mjs';

const SICHT_HYSTERESE = 20;   // m: Entfernen erst etwas weiter draußen als Hinzufügen
const BUS_GESPERRT = new Set(['verstecken', 'funkruf', 'benutze', 'ablege']);   // P3: zusätzlich zu den Aktionen, die versteckt nicht gehen
const WACHE_GESPERRT = new Set(['schuss', 'schlag']);   // während der Wache (offenes Fenster) kämpft nur der Bot
const FERN = 80;              // m: Zombies weiter als das von allen Spielern werden nur jeden 2. Patch aktualisiert
const LIEGT_SPLITTER = 0.5;   // 0.75.0 Splitterschaden für Hingelegte

Encoder.BUFFER_SIZE = 64 * 1024;   // 23.12. ab Werk 16 kB: im großen Gefecht lief der Puffer über (17× im HA-Log), der ganze Stand wurde dann ein zweites Mal verpackt
// Systeme, die je Takt nacheinander laufen; jedes wird einzeln gemessen (server/taktmesser.mjs teil), damit ein langsamer Takt den Schuldigen nennt (24.12.)
const SPIELSTAND = ['punkte', 'erfahrung', 'bogen', 'aufgaben', 'einsatz', 'quiz'];
const GEFECHT = ['kriegsschaden', 'einschlaege', 'leucht', 'sanitaet', 'geplauder', 'stuetzpunkt', 'hinterland', 'drohnen', 'aufklaerung', 'flak', 'kolonnen', 'bereitstellung', 'feindhaeuser', 'auflauern', 'hochdach', 'grossangriff', 'heli', 'transportflug', 'vorposten', 'lkw', 'vorruecken', 'raeumer', 'haeuserkampf', 'fahrzeugwache', 'streifen', 'stellungen', 'linie', 'bergung', 'grosshallen', 'lage'];

export class SpielRaum extends Room {
  static welt = null;                 // { meta, gelaende, kollision, wegfeld, start } – setzt index.mjs
  static einstellungen = ausOptionen();
  static toeneDateien = () => [];     // Dateinamen im Asset-Ordner toene/ (setzt index.mjs; Töne: gemeinsam/toene.mjs)
  static bestenliste = null;           // P3: dauerhafte Bestenliste (setzt index.mjs)
  static ausbildung = null;            // Ausbildung: bestandene Stufen je Name (server/ausbildung.mjs, setzt index.mjs)
  static erfahrung = null;             // P3: Erfahrung je Name (setzt index.mjs)
  static konten = null;                // 15.12. Benutzerkonten (server/konten.mjs, setzt index.mjs)
  static alle = new Set();            // laufende Räume (nur für Werkzeuge/Tests, z. B. tools/pruefen_browser.mjs)
  static staende = new Set();         // 11.12. laufende Schießstände (server/schiessstand.mjs; nicht in `alle`: Vorratsraum, Verwaltung und „Welt neu“ meinen das Spiel)
  static standWelt = null;            // 11.12. eigene Kopie der Welt für den Schießstand (setzt index.mjs, wenn der Stand eingeschaltet ist)
  maxClients = MAX_SPIELER;
  // Colyseus' eigener Patch-Zeitgeber ist praktisch aus (11 Tage); gesendet wird nach jedem n-ten Schritt, damit state.takt zu den Positionen passt.
  // NICHT null setzen: dann startet Colyseus einen 16-ms-Takt.
  patchRate = 1e9;

  // jede Client-Nachricht meldet zuerst dem Bot-System, dass der Spieler da ist (AFK-Erkennung, server/bots.mjs)
  onMessage(art, cb) { return super.onMessage(art, (client, daten) => { this.bots?.ruehrt(client.sessionId, art, daten); if (WACHE_GESPERRT.has(art) && this.lauf.get(client.sessionId)?.wache) return; if (VERSTECKT_GESPERRT.has(art) && this.lauf.get(client.sessionId)?.versteckt) return; if ((VERSTECKT_GESPERRT.has(art) || BUS_GESPERRT.has(art)) && this.lauf.get(client.sessionId)?.anBord) return; return cb(client, daten); }); }

  setSimulationInterval(cb, ms = TICK_MS) {
    let n = 0;
    const jeder = Math.max(1, Math.round(PATCH_MS / ms));
    return super.setSimulationInterval(dt => {
      const messer = (this.messer ??= new Taktmesser()); messer.start();
      const t0 = performance.now(); cb(dt); messer.marke('Übriges'); if (++n % jeder === 0) { this.broadcastPatch(); this.sendePufferMessen(); messer.marke('Versand'); } const d = performance.now() - t0;
      if (d > 100) {   // 0.44.1: Hänger finden. 23.12.: ab 100 ms (vorher 150), Versand mitgemessen; höchstens alle 5 s eine Zeile, [+3] = drei weitere seit der letzten
        if ((this.langsamT ?? 0) < t0) { this.langsamT = t0 + 5000; console.log(`[server langsam] Takt ${d | 0} ms, Zombies ${this.zombies?.liste?.size ?? '?'}, Spieler ${this.lauf?.size ?? '?'} (${messer.bericht()})${this.langsamN ? ` [+${this.langsamN}]` : ''}`); this.langsamN = 0; }
        else this.langsamN = (this.langsamN ?? 0) + 1;
      }
    }, ms);
  }

  // läuft bei der Anfrage zum Beitreten: Zugangscode, dann Testzugang (Superuser) prüfen – nur mit in der Verwaltung gesetztem Passwort; Fehlversuche je IP und Name begrenzt (wie im 2D-Vorbild)
  static async onAuth(_token, optionen = {}, kontext = {}) {
    if (SpielRaum.weltWechsel) throw new ServerError(503, 'Das Gebiet wechselt gerade – bitte einen Augenblick warten.');   // 24.12. Feldzug (server/index.mjs levelWechseln)
    if (optionen?.level && optionen.level !== SpielRaum.einstellungen.level) throw new ServerError(409, 'Das Gebiet hat gewechselt – die Seite lädt neu.');   // stand beim Wechsel noch auf der Startseite: hat die alte Welt geladen
    // Zugangscode (server/zugang.mjs): gilt für jeden Beitritt – damit auch für Chat und Sprache, die nur im Raum laufen
    // 15.12. Angemeldet (server/konten.mjs): die Sitzung ersetzt den Zugangscode, der Name kommt aus dem Konto. Als Gast sind Namen von Konten gesperrt.
    if (SpielRaum.lizenz && !SpielRaum.lizenz.gueltig) throw new ServerError(403, 'Gefecht3D ist noch nicht freigeschaltet: bitte am PC, auf dem das Spiel läuft, den Lizenzschlüssel eingeben.');   // 18.12. PC-Fassung (server/lizenz.mjs)
    const konto = optionen?.sitzung ? SpielRaum.konten?.sitzung(optionen.sitzung) : null;
    if (optionen?.sitzung && !konto) throw new ServerError(403, 'Die Anmeldung ist abgelaufen – bitte neu anmelden');
    if (!konto) {
      const z = pruefeZugang(SpielRaum.einstellungen.zugang, optionen?.code, kontext?.headers, kontext?.ip);
      if (!z.ok) throw new ServerError(403, z.grund);
      if (SpielRaum.konten?.vergeben(sauberName(optionen?.name, ''))) throw new ServerError(403, 'Dieser Spielername gehört zu einem Konto – bitte anmelden oder einen anderen Namen wählen');
    }
    const schluessel = SU.schluesselFuer(kontext?.ip, konto?.name ?? sauberName(optionen?.name, ''));
    return { konto: konto?.name ?? null, ...SU.anmelden(SpielRaum.einstellungen.superuserHash, optionen?.testzugang, schluessel), schluessel };   // schluessel: auch für die Anmeldung im Spiel
  }

  onCreate(optionen = {}) {
    this.vorrat = !!optionen?.vorrat; if (this.vorrat) this.autoDispose = false;   // 9.12. Vorratsraum (server/index.mjs): angelegt, rechnet aber erst beim ersten Beitritt
    this.stand = !!optionen?.stand && !!SpielRaum.standWelt;   // 11.12. Schießstand: eigene Welt, eigene Liste
    this.welt = this.stand ? SpielRaum.standWelt : SpielRaum.welt; this.einst = SpielRaum.einstellungen; this.feldzug = this.stand ? null : SpielRaum.feldzug ?? null;   // 24.12. Feldzug (server/feldzug.mjs)
    (this.stand ? SpielRaum.staende : SpielRaum.alle).add(this);
    if (this.einst.waffen) waffenAnwenden(this.einst.waffen);   // Waffenwerte der Verwaltung (überschreibt WAFFEN/NAHKAMPF)
    this.state = new Zustand();
    this.lauf = new Map();            // sessionId → Lauf (genaue Werte, Warteschlange)
    this.sicht = new Map();           // sessionId → Set der sichtbaren Spieler-Ids
    this.sichtZ = new Map();          // sessionId → Set der sichtbaren Zombie-Ids
    this.zSchema = new Map();         // Zombie-Id → Schema-Objekt
    this.zombies = new ZombieSystem({ welt: this.welt, einst: SpielRaum.einstellungen });
    this.zombies.gruppe = () => this.lauf.values();   // P6: die Regie sieht alle, auch Liegende und Insassen
    this.tueren = new TuerSystem(this); this.zombies.tueren = this.tueren;   // M4a: Haustüren
    this.barrikaden = new BarrikadenSystem(this);   // P3: Bretter vor den Zugängen des Safehouse (server/barrikaden.mjs)
    this.fensterKlettern = new FensterKlettern(this);   // 0.99.50 durch zerschossene Fenster klettern
    this.team = { alle: 0 };
    this.patchNr = 0;
    this.start = performance.now();
    this.kistePlatz();
    m3Anmelden(this);                 // Behälter, Boden, Inventar-Nachrichten (server/m3.mjs)
    this.buendel = new BuendelSystem(this);   // Ausrüstungsbündel Gefallener (server/buendel.mjs)
    this.aufgaben = new AufgabenSystem(this); this.quiz = new QuizSystem(this);   // gemeinsame Aufgaben, Quiz beim Durchsuchen (0.15.0; nach m3Anmelden: brauchen die Behälter)
    this.zerst = new ZerstoerSystem(this);   // Bäume fällen, Wandlöcher (E6)
    this.fahr = new FahrSystem(this); this.zombies.fahr = this.fahr; this.zombies.raum = this;   // Fahrzeuge fahren (0.16.0; nach m3Anmelden: der Kofferraum fährt mit)
    this.chat = new Chat(this); this.sprache = new SprachSystem(this); this.radio = new Durchsagen(this);   // Töne/Eilmeldungen (0.15.0); Text-Chat, Sprach-Signalisierung/Funk/Serverweg (0.13.0)
    this.zeit = new Tageszeit(this.einst); this.zombies.tageszeit = this.zeit;   // Spielzeit Tag/Nacht (server/tageszeit.mjs): Start = Startzeit der Verwaltung
    this.verstecke = new VersteckSpiel(this);   // P7: Schrank, Bett … (server/versteckspiel.mjs)
    this.geheim = new GeheimSystem(this);   // P7: Zettel, Schlüssel, geheime Vorräte (server/geheim.mjs; nach m3Anmelden: legt Behälter an)
    this.evak = new EvakSystem(this);   // P3: Evakuierung als Levelziel (server/evakuierung.mjs)
    this.bogen = new BogenSystem(this);   // 0.49.0: Drei-Tage-Bogen (server/bogen.mjs)
    this.punkte = new PunkteSystem(this, SpielRaum.bestenliste);   // P3: Punkte und Bestenliste (server/punkte.mjs)
    this.erfahrung = new ErfahrungSystem(this, SpielRaum.erfahrung);   // P3: Aufleveln (server/erfahrung.mjs)
    this.punkte.beiPunkten = (sid, p) => this.erfahrung.gib(sid, p);
    this.zufallsfunde = new ZufallsFunde(this);   // Funde in Fahrzeugen, Verstecken und bei Zombies (server/zufallsfunde.mjs)
    this.zombies.beiTod = (z, jager) => { this.punkte.zombie(jager); if (z.boss) this.boss.gefallen(z, jager); else if (z.soldat) this.kriegswaffen.gefallen(z); else this.zufallsfunde.zombie(z, jager); };
    this.nachschub = new Nachschub(this);   // 21.12. Munitionspunkte und Abwurf
    this.pzfNachschub = new PzfNachschub(this);   // 0.99.152 PzF-Munition an Schützenpanzern (server/pzfnachschub.mjs)
    this.kriegswaffen = new KriegsWaffen(this);   // 0.73.0: Panzerabwehr, Beutewaffen, Waffenlager (server/kriegswaffen.mjs)
    this.zombies.feindGranate = (z, ort) => this.granaten.feindWurf(z, ort);
    this.zombies.feindRauch = (z, ort) => this.granaten.feindWurf(z, ort, 'rauch');   // 0.79.0 Nebelwand
    this.zombies.nebel = this.nebelSperrt = (x0, z0, x1, z1) => nebelSperrt(this.granaten.nebel, x0, z0, x1, z1, this.qualm.liste());
    this.zombies.scharfMeldung = (z, ziel) => scharfMelden(this, z, ziel, this.zombies.zeit);   // 12.12. Gregor: Warnung nach dem ersten Schuss eines Scharfschützen
    this.zombies.raketeFrei = (z, p) => this.kriegswaffen.frei(z, p);   // 26.12. nicht aufs Wrack vor dem Ziel
    this.zombies.feindRakete = (z, ziel, wd) => { if (z.soldat) { z.raketen = (z.raketen ?? RAKETEN_JE_SCHUETZE) - 1; if (z.raketen < 0) return; }   // 10.12. jeder Panzerschütze trägt RAKETEN_JE_SCHUETZE Raketen
      const y = this.welt.gelaende.hoeheAn(z.x, z.z, z.ebene ?? 0) + (z.geduckt ? 1.1 : 1.45), ty = this.welt.gelaende.hoeheAn(ziel.x, ziel.z, ziel.ebene ?? 0) + 1.1; const v = [ziel.x - z.x, ty - y, ziel.z - z.z], l = Math.hypot(...v) || 1, m = [z.x, y, z.z]; this.kriegswaffen.feuern(null, m, m, streuen(v.map(c => c / l), wd.streuung, this.zombies.rnd), wd, z); this.menschen?.schuss(z.x, z.z, 90); };
    // 25.12. GP-30 der Seite N (server/gegner_ki.mjs werferSchuss): Bogenbahn auf den Ort, mit Ablage; die erste Granate eines Trupps geht als Warnung deutlich daneben
    this.zombies.feindWerfer = (z, ort, warnung) => {
      const G = this.welt.gelaende, rnd = this.zombies.rnd, K = GP30_KI, m = [z.x, G.hoeheAn(z.x, z.z, 0) + 1.3, z.z];
      const w = warnung ? Math.atan2(ort.x - z.x, ort.z - z.z) + (rnd() < 0.5 ? -1 : 1) * Math.PI / 2 + (rnd() - 0.5) * 1.1 : rnd() * Math.PI * 2;   // Warnung seitlich: der flache Bogen streut in der Weite von selbst
      const r = warnung ? K.warnschuss[0] + rnd() * (K.warnschuss[1] - K.warnschuss[0]) : (K.fehl[0] + K.fehl[1] * Math.hypot(ort.x - z.x, ort.z - z.z)) * (0.3 + rnd() * 1.3), x = ort.x + Math.sin(w) * r, y = ort.z + Math.cos(w) * r;
      const wd = { ...WAFFEN.gp30, rakete: { ...WAFFEN.gp30.rakete, ...K.rakete } };
      this.kriegswaffen.feuern(null, m, m, richten(m, [x, G.hoeheAn(x, y, 0) + 0.2, y], wd.rakete.tempo), wd, z, true); this.menschen?.schuss(z.x, z.z, 60); return true;
    };
    this.barrikaden.beiBau = (sid, pct) => this.punkte.brett(sid, pct / Math.max(1, this.einst.barrikaden.brett));
    this.geheim.beiFund = (sid, e) => this.punkte.fund(sid, e.art);
    this.evak.beiEnde = (sieg, bord) => { if (sieg) this.punkte.evakuiert(bord); this.punkte.sichern(); this.punkte.senden(); };
    this.bots = new BotSystem(this);   // simulierte Mitspieler, AFK-Vertretung (server/bots.mjs)
    this.scheiben = new Scheiben(this);   // 0.83.0 zerschossene Fenster
    this.qualm = new Qualm(this);
    this.granaten = new GranatSystem(this);   // 0.55.0: Handgranate und Molotow
    this.boss = new BossSystem(this); this.zombies.stoss = (id, z) => this.boss.stoss(id, z);   // 0.65.0: Boss-Zombies (server/boss.mjs)
    this.militaer = new Militaer(this);   // 0.48.0: Bundeswehrposten an den Ausfallstraßen (server/militaer.mjs)
    this.menschen = new MenschenSystem(this); this.verkehr = new VerkehrSystem(this); this.zombies.beute = () => { const m = this.menschen.beute(); for (const e of this.militaer?.ziele() ?? []) m.set(...e); this.gegner?.ziele(m); return m; };   // 0.32.0: Menschen und Zivilautos zu Spielbeginn
    this.schuetzen = new SchuetzenOrt(this); this.gegner = new GegnerSystem(this); this.zombies.panzerBedrohung = () => this.gegner.panzer();   // 0.70.0: feindliche Soldaten (Gefecht, server/gegner.mjs)
    this.drohnen = new DrohnenSystem(this);   // 0.72.0
    this.kriegsschaden = new KriegsSchaden(this);   // 0.74.0 Wandlöcher und Wracks entlang der Front
    this.aufklaerung = new AufklaerungSystem(this);
    this.grossangriff = new GrossAngriff(this);   // 0.89.0
    this.heli = new Hubschrauber(this);   // 13.12. NH90 vom Safehouse-Dach zum Einbruch (server/hubschrauber.mjs)
    this.vorposten = new Vorposten(this);   // 24.12. Trupps des A400M mit eigenem Auftrag (server/vorposten.mjs)
    this.transportflug = new Transportflug(this);   // 19.12. A400M landet einmal pro Runde (server/transportflug.mjs)
    this.munLkw = new MunLkw(this);   // 25.12. Munitions-Lkw für Panzer (server/munlkw.mjs)
    this.lkw = new LkwTransport(this);   // 13.12. im Wechsel: Transport-Unimog vom Haupteingang (server/lkwtransport.mjs)
    this.schiff = new SchiffSystem(this);   // LVL3 Kertsch: Endkampf am Frachter (server/schiff.mjs); ohne hafen.json untätig
    this.stellung = new RaketenStellung(this);   // LVL4 Wetrowsk: Endkampf an der Raketenstellung (server/raketenstellung.mjs); ohne Terrasse untätig
    this.einsatz = new EinsatzSystem(this);   // 0.99.81 Einsatz mit Ende im Krieg: Endkampf, Sieg, Niederlage (server/einsatz.mjs)
    this.haeuserkampf = new HaeuserkampfSystem(this);   // 0.99.0 Häuserkampf: Soldaten stürmen besetzte Häuser (server/haeuserkampf.mjs)
    this.fahrzeugwache = new FahrzeugwacheSystem(this);   // 0.99.0 Wachen an verlassenen Militärfahrzeugen (server/fahrzeugwache.mjs)
    this.streifen = new StreifenSystem(this);   // 0.99.0 Zwei-Mann-Streifen im Hinterland beider Seiten (server/streifen.mjs)
    this.geplauder = new GeplauderSystem(this);   // 19.12. Soldaten reden miteinander (server/geplauder.mjs)
    this.sanitaet = new SanitaetSystem(this);   // Sanitätsstelle: Unimog mit Rotem Kreuz und Feldbetten (server/sanitaet.mjs)
    this.leucht = new LeuchtSystem(this); this.zombies.leucht = this.leucht;   // Vorfeldbeleuchtung der Stellungen bei Nacht (server/leuchtkugel.mjs)
    this.bergung = new BergungSystem(this);   // 10.12. Feind birgt seine Toten (server/bergung.mjs)
    this.linie = new Linie(this);   // 20.12. LVL2 Stufe 5: Feuervorbereitung, Gassen, Besatzung der Kampfstände (server/linie.mjs)
    this.stellungen = new StellungenSystem(this);   // 0.99.46 Paket C: BW-Stellungen an Kreuzungen (server/stellungen.mjs)
    this.grosshallen = new GrosshallenSystem(this);   // 0.99.47 Paket D: Besatzung der Großhallen (server/grosshallen.mjs)
    this.vorruecken = new VorrueckSystem(this);   // 0.97.0 Infanterie rückt mit Panzern vor (server/vorruecken.mjs)
    this.raeumer = new StrassenRaeumer(this);
    this.lage = new Lage(this);   // 0.90.2 wer ist online, Truppstärke (server/lage.mjs)
    this.flak = new FlakSystem(this);   // 0.89.0 Skyranger schießt Drohnen ab (server/flak.mjs)
    this.lampen = new Map(); this.sichernT = 20;   // ausgeschossene (w = null) und umgeknickte Laternen: Nummer → Fallrichtung
    this.onMessage('la', (client, l) => {
      if (!Array.isArray(l)) return;
      const neu = [];
      for (const [i, w] of l.slice(0, 40).filter(Array.isArray)) {
        if (!Number.isInteger(i) || i < 0 || i >= 20000 || (w !== null && !Number.isFinite(w)) || this.lampen.get(i) === w || (w === null && this.lampen.has(i))) continue;
        this.lampen.set(i, w); neu.push([i, w]);
      }
      if (neu.length) this.broadcast('laa', neu, { except: client });
    });
    this.bereitstellung = new Bereitstellung(this);   // Paket 4: Panzer im feindlichen Hinterland
    this.bewohner = new BewohnerSystem(this);   // 23.12. Bewohner, die in den Häusern ausharren (nur Krieg)
    this.hochdach = new HochdachSystem(this);   // 24.12. LVL3 Kertsch: begehbare Hochhausdächer
    this.auflauern = new Auflauern(this);   // 24.12. Feinde lauern den Spielern im Feindgebiet auf
    this.feindhaeuser = new FeindHaeuser(this);   // Paket 4: jedes 7. Haus im Feindgebiet besetzt
    this.lagebild = new Lagebild(this);   // 0.99.63 Lagekarte je Seite
    this.kolonnen = new KolonnenSystem(this);   // 0.82.0 Panzerkolonnen   // 0.80.0 feindliche Aufklärungsdrohne mit Artillerie
    this.einschlaege = new EinschlagSystem(this);   // 0.69.0: Einschläge (Gefecht, server/einschlag.mjs)
    this.stuetzpunkt = new StuetzpunktSystem(this);   // 0.96.0 Bundeswehr-Stützpunkt auf dem Parkplatz mit Kulissen-Haubitzen (server/stuetzpunkt.mjs)
    this.hinterland = new HinterlandSystem(this);   // 0.97.0 Polizeisperren und Feuerwehr im Hinterland (server/hinterland.mjs)
    if (this.stand) standEinrichten(this);   // 11.12. Schießstand: Takte stilllegen, unerschöpfliche Kiste (vor Menschen/Verkehr: die bleiben dann weg)
    this.verkehr.neuStart(); this.menschen.neuStart();
    this.onMessage('grafikstand', (client, t) => {   // 19.12. Fortschritt „Grafik wird vorbereitet“ (client/grafikstand.mjs): höchstens 60 Zeilen je Client, frühestens alle 5 s
      const l = this.lauf.get(client.sessionId), j = Date.now(); if (!l || typeof t !== 'string') return;
      if ((l.grafikN = (l.grafikN ?? 0) + 1) > 60 || j - (l.grafikT ?? 0) < 5000 && !/^(fertig|ausweg|detail)/.test(t)) return; l.grafikT = j;
      console.log(`[grafik] ${String(this.state.spieler.get(client.sessionId)?.name ?? '').slice(0, 40)} ${t.replace(/[\r\n]/g, ' ').slice(0, t.startsWith('detail') || t.startsWith('fertig') ? 1500 : 600)}`);
    });
    this.onMessage('leistung', (client, d) => {   // 0.44.0: Leistungswerte der Clients ins Protokoll (höchstens alle 30 s je Client, schlechte Fenster alle 10 s)
      const l = this.lauf.get(client.sessionId), j = Date.now(); if (!l || !d || typeof d !== 'object') return;
      if (d.ladezeit && !l.ladezeitGemeldet && (l.ladezeitGemeldet = true)) console.log(`[ladezeit] ${String(this.state.spieler.get(client.sessionId)?.name ?? '').slice(0, 40)} ${String(d.ladezeit).replace(/[\r\n]/g, ' ').slice(0, 900)} | ${String(d.ua ?? '').slice(0, 120)}`);   // 0.51.5: einmal je Seitenaufruf
      const sn = l.srvNetz, bw = client.ref?._socket?.bytesWritten, nun = performance.now();
      const srv = sn ? { lueck: sn.lueck, puf: sn.puf, kbs: sn.bw0 != null && Number.isFinite(bw) && nun > sn.bwT ? (bw - sn.bw0) / 1.024 / (nun - sn.bwT) : 0, spitze: (sn.spitze ?? 0) / 1024 } : { lueck: 0, puf: 0, kbs: 0, spitze: 0 };
      if (sn) { sn.lueck = 0; sn.puf = 0; if (Number.isFinite(bw)) { sn.bw0 = bw; sn.bwT = nun; } sn.spitze = 0; }   // 0.99.15 je Meldefenster des Clients
      const schlecht = Number(d.lang) > 0 || Number(d.fps) < 15 || d.netzSchlecht === true || srv.lueck > 1000 || srv.puf > 65536; if ((l.leistungT ?? 0) > j && !(schlecht && (l.leistungS ?? 0) <= j)) return; l.leistungT = j + 30000; l.leistungS = j + 9000;   // 0.51.0: schlechte Zeitfenster (Hänger, < 15 Bilder/s) alle 10 s
      const k = v => String(v ?? '').replace(/[\r\n]/g, ' ').slice(0, 120);
      queueMicrotask(() => schleife.reset());
      console.log(`[leistung] ${k(this.state.spieler.get(client.sessionId)?.name)} fps ${k(d.fps)} netz ${k(d.netz)} max ${k(d.max)} ms lang ${k(d.lang)} heap ${k(d.heap)} MB${d.heapG ? ` (belegt/Grenze ${k(d.heapG)})` : ''} geo ${k(d.geo)} tex ${k(d.tex)} prog ${k(d.prog)} geladen ${k(d.laden)} haenger ${String(d.spitzen ?? '').replace(/[\r\n]/g, ' ').slice(0, 1200)}${d.lange ? ` lange ${String(d.lange).replace(/[\r\n]/g, ' ').slice(0, 600)}` : ''} srv ${Math.round(srv.lueck)}ms/${Math.round(srv.puf / 1024)}KB/${srv.kbs.toFixed(1)}~${srv.spitze.toFixed(1)}KB/s el ${Math.round(schleife.max / 1e6)}ms ort ${k(d.ort)} kachelEilig/nach ${k(d.kachel)} stufe ${k(d.stufe)} eingabe ${k(d.eingabe)}${d.spr ? ` spr ${k(d.spr)}` : ''} px ${k(d.px)} dpr ${k(d.dpr)} ${k(d.b)}x${k(d.h)} calls ${k(d.calls)} dreiecke ${k(d.dreiecke)} gpu ${k(d.gpu)}${d.gpuz ? ` gpuz ${k(d.gpuz)}` : ''} | ${k(d.ua)}`);
      if (d.prof) console.log(`[profil] ${k(this.state.spieler.get(client.sessionId)?.name)} ${String(d.prof).replace(/[\r\n]/g, ' ').slice(0, 1400)}`);   // 0.99.161 Stichproben-Profil des Clients (client/spiel.mjs profil)
    });
    this.onMessage('e', (client, a) => {
      const l = this.lauf.get(client.sessionId); if (!l) return;
      if (l.afkBot || l.wache) { if (Array.isArray(a) && Number.isFinite(Number(a[0]))) l.afkSeq = Number(a[0]) >>> 0; return; }   // ein Bot vertritt bzw. sichert die Figur: Eingaben nur quittieren
      const j = performance.now(), m = (l.srvNetz ??= { puf: 0, lueck: 0, letzt: 0 }); if (m.letzt) m.lueck = Math.max(m.lueck, j - m.letzt); m.letzt = j;   // 0.99.15 Gegenmessung (sendePufferMessen)
      l.annehmen(a, j);
    });
    this.onMessage('fenster', (client, an) => this.bots.fenster(client.sessionId, an === 1 || an === true));
    this.onMessage('botmodus', (client, an) => this.bots.botModus(client.sessionId, an === 1 || an === true));   // 0.92.0 Bot-Modus (server/bots.mjs)   // Wache: Fenster offen/zu (server/botwache.mjs)
    this.onMessage('botstand', client => client.send('botstand', botStand(this)));   // Befehlsleiste: was tun die Bots gerade? (server/botbefehle.mjs)
    this.onMessage('tuer', (client, id) => { if (typeof id === 'string' && this.lauf.get(client.sessionId)?.fz == null) this.tueren.umschalten(client.sessionId, id); });
    this.onMessage('ping', (client, t) => client.send('pong', t));
    this.onMessage('sichtw', (client, m) => { const l = this.lauf.get(client.sessionId); if (l) l.geraetSicht = geraetSicht(Number(m)); });   // 0.99.153 Paket K: Nebel-fern des Geräts (gemeinsam/sichtweite.mjs kampfGrenze)
    this.onMessage('schlag', (client, w) => this.schlagen(client.sessionId, Number(w)));
    this.onMessage('schuss', (client, a) => { if (this.lauf.get(client.sessionId)?.fz == null) schiessen(this, client.sessionId, a); });   // im Fahrzeug schießt nur die Turmwaffe
    this.onMessage('nachladen', client => this.nachladen(client.sessionId));
    this.onMessage('werfen', (client, a) => this.granaten.werfen(client.sessionId, a));
    this.onMessage('fb', (client, l) => this.scheiben.melden(client, l));
    this.onMessage('waffe', (client, n) => { const l = this.lauf.get(client.sessionId); if (Number(n) === 9) { if (l && !l.unten && l.fz == null) werferSchalten(l); return; }   // 25.12. 9 = Granatwerfer unter dem Lauf an/aus
      if (l && !l.unten && l.fz == null && waffeWechseln(l, Number(n)) && l.wache) l.wache.waffeVor = l.w.aktiv; });   // während der Wache selbst gewählt: gilt auch danach
    this.onMessage('su', (client, m) => {   // Testmenü (server/superuser.mjs); wer nicht angemeldet ist, bekommt keine Antwort
      const l = this.lauf.get(client.sessionId); if (!l?.su && !this.stand) return;   // im Schießstand hat jeder das Stand-Menü
      const text = SU.befehl(this, client, m); if (text) client.send('meldung', text);
      client.send('su', SU.status(l));
    });
    this.onMessage('standMunition', client => { if (this.stand) standMunition(this, client.sessionId); });   // 14.12. Schießstand: Munition geht nie aus (Fenster „Munition aus“)
    this.onMessage('suAnmelden', (client, pw) => SU.imSpiel(this, client, SpielRaum.einstellungen.superuserHash, pw));   // Testzugang aus dem Esc-Menü
    this.onMessage('neustartWahl', (client, w) => this.neustartWahl(client.sessionId, w));   // am Boden: 'neustart' oder 'warten'
    this.onMessage('hochdach', client => this.hochdach.taste(client.sessionId));   // LVL3: E an der Tür zum Treppenhaus
    this.onMessage('ladung', (client, i) => this.endziel?.ladungStart(client.sessionId, i));   // LVL3: E an einer Stelle für Sprengladungen
    this.onMessage('befreien', (client, id) => this.aufgaben.befreienStart(client.sessionId, id));   // 0.94.0 E bei einem Gefangenen (Aufträge im Krieg)
    this.onMessage('helfen', (client, an) => { const l = this.lauf.get(client.sessionId); if (l) l.helfenT = an ? 1 : 0; });   // E gehalten: Client wiederholt alle 0,4 s
    if (!this.stand) SpielRaum.weltstand?.anwenden(this);   // Schäden von früher (der Schießstand beginnt immer heil)
    if (!this.stand && this.bots) void this.bots.weg;   // 23.12. Wegraster samt Safehouse (~0,3 s am PC) schon beim Anlegen des Raums; vorher stand der Server still, sobald der erste Bot im Safehouse losging
    this.setSimulationInterval(dt => this.takten(dt / 1000), TICK_MS);
  }

  onDispose() {
    for (const [sid, l] of [...this.lauf ?? []]) if (!l.bot) this.figurEntfernen(sid);   // übrige Vertretungen: Stand sichern, bevor die Bündel weitergereicht werden
    this.buendel?.uebergeben();
    if (!this.vorrat && !this.verwerfen && this.fahr && this.zerst) SpielRaum.weltstand?.sichern(this);
    this.punkte?.sichern(); this.erfahrung?.datei.speichern(); SpielRaum.alle.delete(this); SpielRaum.staende.delete(this); if (SpielRaum.vorratAnlegen && !this.stand) setTimeout(() => SpielRaum.vorratAnlegen?.(), 2000);   // 9.12. nächsten Vorratsraum bereitlegen
    this.fahr?.aufraeumen(); this.zerst?.zurueck(); this.bewohner?.aufraeumen(); this.welt.innen?.tuerenZurueck(); this.geheim?.aufraeumen(); this.barrikaden?.aufraeumen(); this.evak?.aufraeumen();   // 9.12. war versehentlich hinter dem Kommentar gelandet: Bäume/Wandlöcher blieben kaputt
  }

  onJoin(client, optionen = {}, auth = null) {
    if (this.vorrat) { this.vorrat = false; this.autoDispose = true; }   // 9.12. Vorratsraum wird zum Spielraum (leer → wieder schließen wie jeder Raum)
    if (auth?.konto) this.namenTrennen(auth.konto, 'Du hast dich an einem anderen Gerät oder in einem anderen Fenster angemeldet.', true);   // je Konto eine Figur, sonst gäbe es das Inventar doppelt
    const benutzt = new Set([...this.lauf.values()].map(l => l.platz));
    let platz = 0; while (benutzt.has(platz)) platz++;
    const name = auth?.konto ?? sauberName(optionen.name, 'Spieler ' + (platz + 1)), alt = this.bots.uebernehmen(name);   // alt: die nach einem Verbindungsabbruch vertretene Figur desselben Namens
    const plaetze = this.welt.start, lauf = new Lauf(plaetze[platz % plaetze.length], this.einst.startMagazine, this.einst.tragegrenze);
    lauf.platz = platz; if (alt) Object.assign(lauf, alt);
    const p = new Spieler();
    p.name = name;
    p.figur = FIGUREN.includes(optionen.figur) && !this.einst.heldenAus?.includes(optionen.figur) ? optionen.figur : heldenErlaubt(this.einst.heldenAus)[0];
    Object.defineProperty(lauf, 'figur', { get: () => p.figur, configurable: true });   // 12.12. Tarnung (gemeinsam/tarnung.mjs): Kleidung der Figur
    lauf.sprache = optionen.sprache === 'en' ? 'en' : 'de';   // 0.99.39 Sprache der Oberfläche (Quiz nur deutsch: server/quiz.mjs)
    lauf.seite = this.einst.spielart === 'gefecht' && optionen.seite === SEITE.N ? SEITE.N : alt?.seite ?? SEITE.BW;   // 0.77.0 Seitenwahl im Gefecht: Bundeswehr oder N
    if (lauf.seite === SEITE.N && !alt && !this.stand) Object.assign(lauf, this.gegner.startN(platz));   // im Schießstand starten alle am Stand   // Seite N beginnt hinter ihrer Linie
    // Ausrüstungswahl im Krieg (server/startausruestung.mjs): nur für neue Soldaten – wer vertreten wurde (alt) oder in diesem Spiel schon dabei war, behält seine Ausrüstung
    const startText = startBeitritt(this.einst, lauf, optionen.ausruestung, !!alt || (!this.stand && spielstandDa(name)));
    this.lauf.set(client.sessionId, lauf);
    netzKopieren(p, lauf); p.anim = 'stehen';
    this.state.spieler.set(client.sessionId, p);
    abzeichenSetzen(this, client.sessionId);   // 12.12. Ausbildung 3a: Abzeichen aus ausbildung.json (server/lehrsaal.mjs)
    staerkenSetzen(lauf, p.figur, this.einst.staerken, this.erfahrung.plus(client.sessionId));
    client.view = new StateView();
    client.view.add(p);               // der eigene Spieler ist immer sichtbar
    this.sicht.set(client.sessionId, new Set([client.sessionId]));
    this.sichtZ.set(client.sessionId, new Set());
    this.state.anzahl = this.state.spieler.size;
    m3Beitritt(this, client, p.name, lauf);   // gesicherter Stand desselben Namens, Behälter-/Bodenstand
    client.send('staerke', staerkeNachricht(lauf, this.einst.staerken)); client.send('ef', this.erfahrung.stand(client.sessionId)); this.lage.senden(client);
    client.send('waffenEinst', this.einst.waffen); client.send('kiZeiten', zombieZeiten(this.einst.ki)); client.send('zeit', this.zeit.nachricht()); if (this.einst.nachtlicht) client.send('nachtlicht', this.einst.nachtlicht);
    if (this.einst.egoansicht) client.send('egoansicht', this.einst.egoansicht);
    this.chat.beitritt(client); this.sprache.beitritt(client.sessionId); this.radio.beitritt(client); this.geheim.beitritt(client);
    this.schiff.beitritt(client); this.stellung.beitritt(client); this.bewohner.beitritt(client); this.buendel.beitritt(client); this.transportflug.beitritt(client); this.vorposten.beitritt(client); this.lagebild.beitritt(client); this.granaten.beitritt(client); this.scheiben.beitritt(client); if (this.lampen.size) client.send('laa', [...this.lampen]); this.aufgaben.beitritt(client); this.einsatz.beitritt(client); this.fahr.beitritt(client); this.hinterland.beitritt(client); this.stuetzpunkt.beitritt(client); this.stellungen.beitritt(client); this.bergung.beitritt(client); this.leucht.beitritt(client); this.sanitaet.beitritt(client); this.zerst.beitritt(client); this.einschlaege.beitritt(client); this.gegner.beitritt(client); client.send('spielart', this.einst.spielart); this.barrikaden.beitritt(client); this.evak.beitritt(client); this.militaer.beitritt(client); this.punkte.beitritt(client);
    if (startText) client.send('meldung', startText);
    lauf.suSchluessel = auth?.schluessel;
    if (this.stand) { standBeitritt(this, client, lauf); if (!auth?.su) client.send('su', SU.status(lauf)); }   // 11.12. Schießstand: Menü für alle
    if (auth?.su) SU.freischalten(client, lauf, p.name);
    else if (auth?.grund) { console.log(`[Superuser] Anmeldung von ${p.name} abgelehnt: ${auth.grund}`); client.send('meldung', `Testzugang abgelehnt: ${auth.grund}`); }
    this.bots.anpassen();
  }

  // Die Verwaltung hat Werte geändert (server/index.mjs anwenden; this.einst ist dasselbe Objekt und schon neu). vorher = die alten Werte
  // 0.69.0 Die Spielart wurde umgeschaltet: Bescheid geben, alle trennen (ohne Bot-Vertretung) und keinen Spielstand mitnehmen
  spielartWechsel() {
    if (this.wechsel) return; this.wechsel = true; this.lock();
    this.broadcast('spielart', this.einst.spielart);
    setTimeout(() => Promise.resolve(this.disconnect()).catch(() => {}).finally(() => spielstandLoeschen()), 300);
  }

  // 24.12. Feldzug: Raum für den Gebietswechsel räumen. Wer am Boden liegt, steht vorher auf – sonst bliebe seine Ausrüstung als Bündel im alten Gebiet liegen
  gebietVerlassen(m) {
    if (this.wechsel) return; this.wechsel = true; this.lock();
    for (const l of this.lauf.values()) if (!l.bot && l.unten) { l.unten = false; l.lp = Math.max(1, l.lp); }
    this.broadcast('feldzug', m);
  }

  einstellungenGeaendert(vorher = {}) {
    const e = this.einst;
    if (e.spielart === 'gefecht') this.aufgaben?.verschaerfen();   // zuerst die Runde anwenden: sonst spränge die Linie des Feldzugs bei jeder Änderung hin und zurück
    for (const [id, l] of this.lauf) if (l.inv.basis !== e.tragegrenze) { l.inv.basis = e.tragegrenze; l.inv.geaendert = true; void id; }   // Tragegrenze sofort (zu viel Getragenes bleibt, bis es abgelegt wird)
    if (e.waffen && JSON.stringify(vorher.waffen) !== JSON.stringify(e.waffen)) {   // Waffenwerte: sofort für Server und alle Clients; zu volle Magazine auf die neue Größe kürzen
      waffenAnwenden(e.waffen);
      for (const l of this.lauf.values()) for (const p of l.w.plaetze) if (p && WAFFEN[p.art] && p.mag > WAFFEN[p.art].magazin) { p.mag = WAFFEN[p.art].magazin; l.w.aenderung = true; }
      this.broadcast('waffenEinst', e.waffen);
    }
    if (vorher.staerken !== e.staerken || JSON.stringify(vorher.aufleveln) !== JSON.stringify(e.aufleveln)) this.erfahrung.alleNeu();
    if (vorher.versorgung?.an !== e.versorgung?.an) { this.broadcast('versorgungEinst', { an: !!e.versorgung?.an }); if (!e.versorgung?.an) for (const l of this.lauf.values()) l.durst = l.hunger = 100; }
    if (String(vorher.zombieArten) !== String(e.zombieArten)) this.zombies.artenBereinigen();
    if (JSON.stringify(vorher.ki) !== JSON.stringify(e.ki)) { this.zombies.kiBereinigen(); this.broadcast('kiZeiten', zombieZeiten(e.ki)); }   // P6: abgeschaltete Verhalten sofort beenden; Zeiten für die Bewegungen
    if (JSON.stringify(vorher.sprache) !== JSON.stringify(e.sprache)) this.sprache.einstellungenGeaendert();
    if (JSON.stringify(vorher.ton) !== JSON.stringify(e.ton)) this.radio.einstellungenGeaendert();
    if (JSON.stringify(vorher.fahr) !== JSON.stringify(e.fahr)) this.fahr.einstellungenGeaendert();
    if (e.spielart === 'gefecht' && vorher.truppen?.linie !== e.truppen?.linie) this.broadcast('front', this.gegner.front);
    if (this.zeit.geaendert(vorher.zeit) | (JSON.stringify(vorher.wetter) !== JSON.stringify(e.wetter))) this.broadcast('zeit', this.zeit.nachricht());   // 0.98.0 Gregor: auch bei geändertem Wetter
    if (e.nachtlicht && JSON.stringify(vorher.nachtlicht) !== JSON.stringify(e.nachtlicht)) this.broadcast('nachtlicht', e.nachtlicht);   // Licht bei Nacht
    if (e.egoansicht && JSON.stringify(vorher.egoansicht) !== JSON.stringify(e.egoansicht)) this.broadcast('egoansicht', e.egoansicht);   // Ego-Arme
    if (JSON.stringify(vorher.bots) !== JSON.stringify(e.bots)) this.bots.anpassen();
    if (JSON.stringify(vorher.geheim) !== JSON.stringify(e.geheim)) { this.geheim.aufbauen(); this.geheim.senden(); }
    if (JSON.stringify(vorher.barrikaden) !== JSON.stringify(e.barrikaden)) this.barrikaden.einstellungenGeaendert();
    if (vorher.evak?.an !== e.evak?.an) this.evak.einstellungenGeaendert();
    if (vorher.menschen?.autos !== e.menschen?.autos) this.verkehr.einstellungenGeaendert();
    this.hinterland?.einstellungenGeaendert(); this.stuetzpunkt?.einstellungenGeaendert();
    if (vorher.menschen?.anzahl !== e.menschen?.anzahl) this.menschen.anzahlAendern(vorher.menschen?.anzahl ?? 0);
  }

  // Figur eines Kontos aus dem Spiel nehmen und die Verbindung beenden (zweite Anmeldung, Konto gesperrt oder gelöscht); der Spielstand wird dabei gesichert.
  // nurVerbunden: eine vom Bot vertretene Figur bleibt (bots.uebernehmen führt sie weiter)
  namenTrennen(name, text, nurVerbunden = false) {
    const k = String(name).toLowerCase();
    for (const [sid, l] of [...this.lauf]) {
      if (l.bot || (nurVerbunden && l.verwaist) || String(this.state.spieler.get(sid)?.name).toLowerCase() !== k) continue;
      const c = this.clients.find(x => x.sessionId === sid); c?.send('abgeloest', text); this.figurEntfernen(sid); c?.leave(4000);   // wer gerade am Boden liegt, startet neu: die Ausrüstung bleibt als Bündel liegen
    }
    if (!nurVerbunden) this.bots.anpassen();
  }
  onLeave(client, code) {
    if (!this.lauf.has(client.sessionId)) return;   // schon entfernt (namenTrennen)
    if (!this.wechsel && this.bots.austritt(client, code)) return;   // Verbindung abgebrochen: ein Bot vertritt die Figur, bis der Spieler zurück ist (server/bots.mjs)
    this.figurEntfernen(client.sessionId); this.bots.anpassen();
  }
  // Figur (Mensch oder Bot) aus dem Spiel nehmen; der Spielstand von Menschen wird gesichert. uebernahme: derselbe Spieler kommt wieder und übernimmt die Figur
  figurEntfernen(sid, uebernahme = false) {
    const l = this.lauf.get(sid);
    this.fahr.aussteigen(sid, true); this.verstecke.verlassen(sid);
    if (l && !l.bot) {
      if (l.unten && !uebernahme) this.neustart(sid, l);   // liegend gegangen: das zählt als Neustart (Ausrüstung bleibt als Bündel liegen)
      if (!this.stand) m3Austritt(this.state.spieler.get(sid)?.name, l); this.punkte.sichern();   // aus dem Schießstand nimmt niemand Ausrüstung ins Spiel mit
      this.erfahrung.datei.speichern();
    }
    this.state.spieler.delete(sid);
    this.tueren.austritt(sid);
    this.lauf.delete(sid); this.sicht.delete(sid); this.sichtZ.delete(sid);
    this.state.anzahl = this.state.spieler.size;
    this.chat.austritt(sid); this.sprache.austritt(sid); this.menschen.austritt(sid);
  }

  // Ein Fehler in einem Spieltakt darf nicht den ganzen Server beenden: protokollieren (je Meldung höchstens einmal pro Minute) und weiterspielen
  takten(dt) {
    if (this.vorrat) return;   // 9.12. Vorratsraum: steht still, bis jemand beitritt
    if ((this.sichernT -= dt) <= 0 && !this.verwerfen) { this.sichernT = 20; SpielRaum.weltstand?.sichern(this, true); spielstandZwischen(this); }
    try { if (this.pausePruefen()) { this.pausiert(dt); return; } this.schritt(dt); } catch (e) {
      const art = String(e?.message ?? e), jetzt = performance.now(), merk = this.taktFehler ??= new Map();
      const f = merk.get(art) ?? { n: 0, ab: 0 }; f.n++;
      if (jetzt >= f.ab) { f.ab = jetzt + 60_000; console.error(`[Spieltakt] Fehler (bisher ${f.n}-mal):`, e); }
      if (merk.size >= 50) merk.clear();
      merk.set(art, f);
    }
  }

  // 0.99.77 Gregor: „das Spiel pausiert, wenn ich länger als 20 s nicht gespielt habe bzw. kein anderer Mensch spielt“. Spielt = rührt sich (bots.ruehrt, Wanduhr
  // l.regMs), Bot-Modus, oder liegt am Boden und hat „Warten“ gewählt. Ohne Menschen (nur Vertretungen) auch Pause. true = Pause; Wechsel melden alle Clients ('pause' 1/0).
  pausePruefen() {
    const sek = this.einst.bots?.pause, jetzt = performance.now();
    let an = false;
    if (sek > 0) {
      const menschen = [...this.lauf.values()].filter(l => !l.bot && !l.verwaist);
      an = !menschen.some(l => l.botModus || (l.unten && l.frage === FRAGE.warten) || jetzt - (l.regMs ??= jetzt) < sek * 1000);
    }
    if (an !== !!this.pauseSeit) {
      if (an) this.pauseSeit = jetzt;
      else { const d = jetzt - this.pauseSeit; this.pauseSeit = 0; this.zeit.anker.t += d; this.broadcast('zeit', this.zeit.nachricht()); }   // die Tageszeit steht in der Pause mit
      this.broadcast('pause', an ? 1 : 0);
    }
    return an;
  }
  // in der Pause: nur die Eingaben der Menschen abarbeiten (Stehen und Blick; wer sich bewegt, beendet die Pause), damit ihre Warteschlangen nicht volllaufen
  pausiert(dt) {
    for (const [id, l] of this.lauf) {
      if (l.bot || l.afkBot) continue;
      const seq = l.abarbeiten(dt, this.welt.kollision, performance.now()), p = this.state.spieler.get(id);
      if (p && seq >= 0) p.seq = seq;
    }
  }
  // 0.99.15 Gegenmessung zum Stocken beim Rennen (Gregor: Lücken bis 20 s, danach alle Zustände auf einmal): Sendepuffer je Client (Bytes, die der Server nicht
  // loswird = Stau Richtung Tunnel) und Lücken zwischen den Eingaben ('e', alle 50 ms) – landen in der [leistung]-Zeile des Clients als „srv …“
  sendePufferMessen() {
    const jetzt = performance.now();
    for (const c of this.clients ?? []) {
      const l = this.lauf.get(c.sessionId), b = c.ref?.bufferedAmount; if (!l || !Number.isFinite(b)) continue; const m = (l.srvNetz ??= { puf: 0, lueck: 0, letzt: 0 }); m.puf = Math.max(m.puf, b);
      // 0.99.20 gesendete Bytes je Sekunde (Mittel und Spitze im Meldefenster): Stocken bei vielen Bots/Soldaten in der Nähe – liegt es an der Menge?
      const bw = c.ref?._socket?.bytesWritten; if (!Number.isFinite(bw)) continue;
      if (m.bw0 == null) { m.bw0 = bw; m.bwT = jetzt; m.sek0 = bw; m.sekT = jetzt; m.spitze = 0; }
      if (jetzt - m.sekT >= 1000) { m.spitze = Math.max(m.spitze, (bw - m.sek0) * 1000 / (jetzt - m.sekT)); m.sek0 = bw; m.sekT = jetzt; }
    }
  }
  schritt(dt) {
    const jetzt = performance.now(); this.taktZeit = jetzt;
    if ((this.zeitSyncT = (this.zeitSyncT ?? 0) + dt) >= 30) { this.zeitSyncT = 0; this.broadcast('zeit', this.zeit.nachricht()); }   // alle 30 s nachführen (Uhren der Clients laufen sonst frei)
    const messe = n => this.messer?.marke(n);
    messe('Vorlauf'); this.militaer.schritt(dt); messe('Bundeswehr'); this.boss.schritt(dt); this.granaten.schritt(dt); this.kriegswaffen.schritt(dt); this.pzfNachschub.schritt(dt); this.nachschub.schritt(dt); this.munLkw.schritt(dt); messe('Boss/Granaten');
    this.bots.schritt(dt, jetzt);   // Bots und Vertretungen legen ihre Eingabe für diesen Tick in die Warteschlange
    for (const [id, lauf] of this.lauf) {
      const selbst = waffenSchritt(lauf, dt); if (selbst) this.clientSenden(id, 'nachladen', selbst); const leer = werferLeer(lauf); if (leer) this.clientSenden(id, 'meldung', leer); lauf.nehmenT -= dt;   // 0.84.2 Panzerfaust/RPG laden selbst nach
      if (lauf.w.aenderung) { lauf.w.aenderung = false; this.clientSenden(id, 'waffen', ausgabe(lauf)); }
      const tE = performance.now(), nE = lauf.queue.length, seq = lauf.abarbeiten(dt, this.welt.kollision, jetzt); this.messer?.teil(`[eingaben] ${nE}${lauf.bot ? ' bot' : ''}`, performance.now() - tE);
      if (lauf.vomDach) this.vomDachGefallen(id, lauf);
      const p = this.state.spieler.get(id);
      if (p && seq >= 0) p.seq = seq;
    }
    messe('Bots/Eingaben'); this.fahr.schritt(dt); messe('Fahrzeuge');   // nach den Eingaben: Fahrzeuge fahren, Insassen fahren mit
    versorgungSchritt(this, dt);   // Durst und Hunger
    (this.untenListe ??= new UntenListe(this)).schritt(dt);   // 14.12. Kameraden am Boden für die Eckkarte (server/untenliste.mjs)
    ansteckungSchritt(this, dt);   // Ansteckung: Uhr und Folge (Paket D)
    m3Schritt(this, dt); this.geheim.schritt(dt); this.tueren.schritt(dt); this.sprache.schritt(dt); this.radio.schritt(dt); this.barrikaden.schritt(dt);
    this.verstecke.schritt(); this.evak.schritt(dt); if (this.stand) standSchritt(this, dt);
    this.zerst.einsturz.schritt(dt); messe('Haus/Versorgung'); this.menschen.schritt(dt); this.bewohner.schritt(dt); messe('Menschen');
    spielerTrennen(new Map([...this.lauf].filter(([, l]) => l.fz == null && !l.versteckt && !l.anBord)), this.welt.kollision);
    const t0 = performance.now(), leben = lebenSchritt(this.lauf, dt, this.team, (id, l) => this.neustart(id, l)); this.messer?.teil('neustart', performance.now() - t0);
    for (const e of leben) {
      if (e.art === 'frage') { this.lauf.get(e.id).aktivT = this.bots.zeit; continue; }   // die Frage steht im Zustand (Spieler.frage); ab jetzt zählt die Abwesenheit
      this.clientSenden(e.id, e.art, e.buendel);
      if (e.art === 'belebt') { this.aufgaben.belebt(); this.punkte.belebt(e.helfer); this.medikitErsetzen(); }
    }
    for (const n of SPIELSTAND) { const t = performance.now(); this[n].schritt(dt); this.messer?.teil(n, performance.now() - t); }
    // Zu Fuß: wer nicht am Boden liegt. Insassen kommen im ZombieSystem dazu, solange ihr Fahrzeug steht und nicht gepanzert ist (FahrSystem.ausgesetzt)
    const lebende = new Map([...this.lauf].filter(([, l]) => !l.unten && l.fz == null && !l.anBord && !l.suUnsichtbar));   // 0.95.0 Testmenü „Unsichtbar“: Zombies und Soldaten sehen den Spieler nicht
    messe('Spielstand'); this.gegner.schritt(dt); messe('Gegner'); this.zombies.schritt(dt, lebende, (id, menge, art, von) => { if (von) this.blutSehen(id, menge, von); if (!this.gegner.treffer(id, menge, von) && !this.militaer?.treffer(id, menge) && !this.menschen.treffer(id)) { if (von && art === 'schuss') this.schuetzen.melden(id, vonSoldat(von)); this.spielerGetroffen(id, menge, art !== 'wurf' && art !== 'schuss', art === 'schuss' ? 'schuss' : undefined); } });
    messe('Zombies/Soldaten'); this.gegner.senden(); this.lagebild.schritt(dt); messe('Lagebild'); for (const n of GEFECHT) { const t = performance.now(); this[n].schritt(dt); this.messer?.teil(n, performance.now() - t); }
    for (const [art, daten] of this.zombies.wuerfe.ereignisse.splice(0)) this.broadcast(art, daten);   // Würfe der werfenden Zombies: 'wf' Abwurf, 'wi' Aufprall (Treffer meldet spielerGetroffen)
    if (this.zombies.meldung) { this.broadcast('meldung', this.zombies.meldung); this.zombies.meldung = null; }
    messe('Gefecht');
    // 0.99.150 Paket E: Verlauf für den Verzugsausgleich erst am Ende des Takts – mit der Uhrzeit, unter der dieser Stand gleich gesendet wird (netzAbgleich: state.takt).
    // Vorher am Anfang des nächsten Takts aufgenommen: der Stand trug eine um einen Takt (50 ms) spätere Zeit, Treffer wurden auf eine 50 ms ältere Lage gerechnet.
    this.zombies.verlaufAufnehmen(this.takt());
  }

  takt() { return performance.now() - this.start; }
  seitTakt() { return this.taktZeit ? Math.min(TICK_MS, Math.max(0, performance.now() - this.taktZeit)) / 1000 : 0; }   // s seit dem letzten Schritt (Feuerpause genau, server/waffen.mjs)   // Server-Uhr in ms (dieselbe Skala wie state.takt)

  nachladen(id) {
    const l = this.lauf.get(id); if (!l || l.unten || l.aufT > 0 || l.fz != null) return;
    const d = nachladenStarten(l); if (d) this.clientSenden(id, 'nachladen', d);
  }

  // Platz der Safehouse-Kiste (Behälter safekiste): in der Kirche der vom Hallenplan vorgesehene Platz, sonst 3 m vom ersten Startplatz, frei von Häusern/Bäumen
  kistePlatz() {
    if (this.welt.kiste) { const [x, z] = this.welt.kiste; this.kiste = { x, z }; this.state.kisteX = zuCm(x); this.state.kisteZ = zuCm(z); return; }
    const s = this.welt.start[0], k = this.welt.kollision;
    let p = { x: s.x + 3, z: s.z };
    for (let i = 0; i < 24; i++) { const w = i * 0.7, x = s.x + Math.sin(w) * 3, z = s.z + Math.cos(w) * 3; if (!k.blockiert(x, z, 0.7)) { p = { x, z }; break; } }
    this.kiste = p; this.state.kisteX = zuCm(p.x); this.state.kisteZ = zuCm(p.z);
  }

  schlagen(id, blick) {
    const l = this.lauf.get(id);
    if (!l || l.unten || l.klingT > 0 || l.fz != null) return false;
    if (Number.isFinite(blick)) l.blick = blick;
    // Platz 3 = Nahkampfwaffe (M3): nur wenn sie in der Hand ist (aktiv 0), sonst Faust (Taste F)
    const nk = NAHKAMPF[l.w.aktiv === 0 && l.w.nahkampf ? l.w.nahkampf : 'faust'];
    l.klingT = nk.abkling; l.schlagT = SCHLAG_DAUER;
    const t = this.zombies.schlag(id, l, l.blick, nk.schaden * this.einst.schlagSchaden / 25, nk.reichweite, nk.laerm * hoer(l));
    for (const { z, tot } of t) this.broadcast('zt', [zuCm(z.x), zuCm(z.z), tot ? 1 : 0]);   // Trefferereignis (Blutspritzer) – klein
    return t.length;
  }

  // quelle: 'schuss' (Gewehrschuss; zone = Trefferzone, ohne Angabe Rumpf) | 'splitter' (Explosion): eine getragene Weste mindert (gemeinsam/westen.mjs); sonst ungemindert
  // 14.12. Gregor: „Wenn ich vom Dach falle, sollen mir LP abgezogen werden“ – über den Rand des Safehouse-Dachs (gemeinsam/safedach.mjs): DACH.sturz der
  // Lebenskraft; unten frei neben die Wand (nicht in ihr stecken bleiben)
  vomDachGefallen(id, l) {
    l.vomDach = false; aktionAbbrechen(this, id);
    const D = this.welt.gelaende.dach, k = this.welt.kollision, G = D?.L.leiter;
    if (G && Math.hypot(l.x - G.x, l.z - G.z) < 2.2) { l.x = G.fx; l.z = G.fz; return; }   // direkt am Gerüst über die Kante: das ist Hinuntersteigen, kein Sturz
    if (D) { const dx = l.x - D.M.x, dz = l.z - D.M.z, d = Math.hypot(dx, dz) || 1; for (let s = 0; s < 6 && k.blockiert(l.x, l.z, 0.45, 0); s++) { l.x += dx / d * 0.5; l.z += dz / d * 0.5; } }
    this.spielerGetroffen(id, SPIELER_LP * DACH.sturz, false, undefined, 'rumpf', 'Sturz vom Dach');
    if (!l.unten) this.clientSenden(id, 'meldung', 'Vom Dach gestürzt!');
  }
  // 24.12. angeschossene Kameraden (Mitspieler, Bots) bluten auch für die anderen; er selbst bekommt 'getroffen'
  blutSehen(id, menge, von) {
    const l = this.lauf.get(id); if (!l || menge < 5 || l.unten || l.schutzT > 0 || l.suUnsterblich || l.versteckt || l.anBord || l.fz != null) return;
    this.broadcast('zt', [zuCm(l.x), zuCm(l.z), 0, l.hingelegt ? 30 : l.geduckt ? 80 : 120, 0, 0, flugRichtung(von.x, von.z, l.x, l.z)], { except: this.clients.find(c => c.sessionId === id) });
  }

  spielerGetroffen(id, menge, biss = false, quelle = undefined, zone = 'rumpf', ursache = undefined) {   // 0.96.1 ursache: Text für die Todesanzeige   // biss: ein Zombiebiss/-schlag (nicht Wurf, Rammen …) kann anstecken
    const l = this.lauf.get(id); if (!l) return;
    if (l.unten || l.schutzT > 0 || l.suUnsterblich || l.versteckt || l.anBord) return;
    if (l.aktion?.art !== 'klettern') aktionAbbrechen(this, id);   // Treffer unterbricht Durchsuchen/Aufheben/Heilen/Bauen (das Hinüberklettern nicht, P3)
    if (quelle === 'splitter' && l.hingelegt) menge *= LIEGT_SPLITTER;   // 0.75.0 flach am Boden fliegen die Splitter meist drüber
    if (quelle && l.w.weste) { const r = westeWirkt(l.w, menge, quelle, zone, this.einst.westen); menge = r.menge; if (r.text) this.clientSenden(id, 'meldung', r.text); }
    if (quelle && l.w.helm) { const r = helmWirkt(l.w, menge, quelle, zone); menge = r.menge; if (r.text) this.clientSenden(id, 'meldung', r.text); }   // 0.93.0
    const fiel = schadenSpieler(l, menge * wirkung.schadenFaktor(l.st)); if (fiel && mensch(l)) this.feldzug?.zaehlen('amBoden');
    if (!fiel) l.treffT = TREFFER_DAUER;
    if (biss && !fiel && anstecken(l, this.einst.ansteckung, this.zombies.rnd)) this.clientSenden(id, 'meldung', 'Du wurdest gebissen und hast dich infiziert! Eine Spritze heilt.');
    this.clientSenden(id, 'getroffen', menge);
    if (fiel) {   // 0.96.1 Gregor: Todesursache nennen (im Bild, als Systemzeile und im Server-Log)
      const grund = ursache ?? (quelle === 'schuss' ? 'Gewehr – feindlicher Schütze' : quelle === 'splitter' ? 'Granate/Explosion' : biss ? 'Zombiebiss' : 'Unbekannt'), name = this.state.spieler.get(id)?.name ?? 'Spieler';
      l.todesUrsache = grund; this.clientSenden(id, 'ursache', grund);
      this.broadcast('meldung', `${name} liegt am Boden! (${grund})`); console.log(`[Tod] ${name}: ${grund}`);
    }
  }

  // Neustart am Safehouse: die Figur hat nur noch ein Messer, die Ausrüstung bleibt als Bündel liegen, wo sie gefallen ist. Liefert das Bündel (oder null)
  neustart(id, l) {
    const plaetze = this.welt.start;
    this.fahr.aussteigen(id, true); this.verstecke.verlassen(id); aktionAbbrechen(this, id);   // erst aussteigen: das Bündel liegt neben dem Fahrzeug
    const buendel = this.buendel.ablegen(this.state.spieler.get(id)?.name ?? l.name, l);
    let platz = l.seite === SEITE.N && this.einst.spielart === 'gefecht' && !this.stand ? this.gegner.startN(l.platz ?? 0) : plaetze[(l.platz ?? 0) % plaetze.length];   // 0.77.0 Seite N: am eigenen Sammelpunkt
    const lager = l.seite !== SEITE.N && this.einst.spielart === 'gefecht' && !this.stand ? this.stuetzpunkt?.safePlatz(l.platz ?? 0) : null;   // Paket 4: am näheren Safehouse (Kirche oder Lager am Kaufland)
    if (lager && Math.hypot(lager.x - l.x, lager.z - l.z) < Math.hypot(platz.x - l.x, platz.z - l.z)) { platz = lager; this.clientSenden(id, 'meldung', 'Du stehst im Lager am Kaufland wieder auf (zweites Safehouse).'); }
    neustartSpieler(l, platz);
    startNeu(this.einst, l, true);   // Ausrüstungswahl im Krieg: nach dem Tod dieselbe Wahl noch einmal (Verwaltung „Nach dem Tod erneut ausgeben“)
    l.queue.length = 0;
    for (const z of [...this.zombies.liste.values()]) if (!z.tot && !(z.soldat && z.seite === l.seite) && Math.hypot(z.x - l.x, z.z - l.z) < 40) this.zombies.liste.delete(z.id);   // Safehouse räumen (eigene Soldaten bleiben)
    return buendel;
  }

  // Antwort eines Liegenden auf die Neustart-Frage (bzw. der Knopf „Im Safehouse neu starten“ während des Wartens)
  neustartWahl(id, wahl) {
    const l = this.lauf.get(id); if (!l?.unten || !l.frage) return false;
    if (wahl === 'warten') { l.frage = FRAGE.warten; return true; }
    if (wahl !== 'neustart') return false;
    this.clientSenden(id, 'neustart', this.neustart(id, l) ? 1 : 0); return true;
  }

  get endziel() { return endziel(this); }   // LVL3/4: Frachter bzw. Raketenstellung
  medikitErsetzen() { return medikitVerstecken(this); }

  // P3: nach der Evakuierung beginnt alles von vorn (Spieler bleiben): Aufgaben, Zombies, Behälter, Boden, Geheimnisse, Türen, Barrikaden, Uhr, Ausrüstung.
  // Alle Schäden (Bäume, Löcher, Türen, Fenster, Barrikaden, Einschläge, Lampen, Wracks) und umgestellte Fahrzeuge bleiben; Menschen und Zivilautos werden neu aufgestellt.
  neuesSpiel() {
    this.punkte.neuStart();
    this.evak.neuStart(); this.schiff.neuStart(); this.stellung.neuStart(); this.einsatz.neuStart();
    for (const sid of [...this.quiz.offen.keys()]) this.quiz.aufloesen(sid, -1, 'abbruch');
    this.geheim.gefunden.clear(); this.geheim.botZahl = {}; this.geheim.aufraeumen();
    for (const b of this.behaelter.liste.values()) { b.inhalt = null; b.quiz = null; b.eigen = false; b.t = 0; b.rest = null; b.extra = null; }
    this.buendel.leeren();
    this.boden.liste.clear(); this.broadcast('bdAlle', []); this.broadcast('bzAlle', []);
    this.geheim.aufbauen(); this.geheim.senden();
    this.zombies.neuStart(); this.boss.neuStart(); this.fahr.neuStart(); { const kaputt = [...(this.welt.innen?.tueren ?? [])].filter(([, t]) => t.kaputt).map(([id]) => id); this.tueren.zurueck(); this.fensterKlettern?.neuStart(); for (const id of kaputt) this.welt.innen.setzeTuer(id, 2); } this.barrikaden.senden(true);
    this.zeit.neuStart(); this.broadcast('zeit', this.zeit.nachricht());
    this.bots.vergeben.clear(); this.bots.gesperrt.clear();
    spielstandLoeschen(); this.team.alle = 0;
    for (const [id, l] of this.lauf) {
      this.verstecke.verlassen(id); this.fahr.aussteigen(id, true); l.anBord = false; aktionAbbrechen(this, id);
      l.inv = new Inventar(this.einst.tragegrenze); l.w = neueWaffen(this.einst.startMagazine); bindeMunition(l); startNeu(this.einst, l, false);   // neues Spiel: gewählte Startausrüstung wieder
      neustartSpieler(l, this.welt.start[(l.platz ?? 0) % this.welt.start.length]); l.queue.length = 0; l.lampe = false;
      this.staerkenNeu(id); if (l.su) SU.ausruesten(l); l.inv.geaendert = true; l.w.aenderung = true;
      const b = l.bot ?? l.afkBot; if (b) { befehlWeg(b); b.plan = { rolle: 'begleiter', auftrag: null, pause: 0 }; b.tun = null; b.pfad = null; b.wp = null; }
    }
    this.bewohner.neuStart(); this.verkehr.neuStart(); this.menschen.neuStart();   // erst jetzt: alle stehen wieder am Startplatz
    autosAusWracks(this);   // 13.12. kein heiles Auto in einem Wrack, das von früher liegen blieb (server/weltstand.mjs)
    this.bogen.neuStart(); this.bogen.war = false;
    this.auflauern?.neuStart(); this.hochdach?.neuStart(); this.heli?.neuStart(); this.transportflug?.neuStart(); this.vorposten?.neuStart(); this.lkw?.neuStart(); this.munLkw?.neuStart(); this.militaer.neuStart(); this.pzfNachschub?.neuStart(); this.nachschub?.neuStart(); this.qualm?.neuStart(); this.lagebild.neuStart(); this.granaten.neuStart(); this.einschlaege.t = null; this.gegner.neuStart(); this.stuetzpunkt.neuStart(); this.hinterland.neuStart(); this.kolonnen.neuStart(); this.bereitstellung.neuStart(); this.feindhaeuser.neuStart(); this.grossangriff.neuStart(); this.raeumer.neuStart(); this.vorruecken.neuStart(); this.haeuserkampf.neuStart(); this.fahrzeugwache.neuStart(); this.streifen.neuStart(); this.stellungen.neuStart(); this.linie.neuStart(); this.bergung.neuStart(); this.grosshallen.neuStart(); this.drohnen.neuStart(); this.aufklaerung.neuStart(); this.flak.neuStart(); this.broadcast('ad', []); this.kriegswaffen.neuStart();
    this.aufgaben = new AufgabenSystem(this); this.broadcast('aufgaben', []);
    this.broadcast('neu'); this.evak.senden(true);
    this.broadcast('meldung', 'Ein neues Spiel beginnt.');
  }

  // Stärken der Figur neu setzen (Heldenwahl + Aufleveln) und dem Spieler mitteilen
  staerkenNeu(id) {
    const l = this.lauf.get(id); if (!l) return;
    staerkenSetzen(l, this.state.spieler.get(id)?.figur, this.einst.staerken, this.erfahrung.plus(id));
    this.clientSenden(id, 'staerke', staerkeNachricht(l, this.einst.staerken));
  }

  clientSenden(id, art, daten) { this.clients.find(c => c.sessionId === id)?.send(art, daten); }

  broadcastPatch() {
    this.netzAbgleich();
    return super.broadcastPatch();
  }

  netzAbgleich() {
    this.state.takt = Math.round(performance.now() - this.start) >>> 0;
    this.patchNr++;
    for (const [id, lauf] of this.lauf) { const p = this.state.spieler.get(id); if (p) netzKopieren(p, lauf); }
    this.fahr.abgleich(); this.zombiesAbgleichen(); this.menschen.abgleich();
    this.sichtAktualisieren();
  }

  // Zombie-Objekte → Schema: neu anlegen, ändern (ferne nur jeden 2. Patch), entfernte löschen
  zombiesAbgleichen() {
    const liste = this.zombies.liste, ps = [...this.lauf.values()];
    for (const [id, z] of liste) {
      let sz = this.zSchema.get(id);
      if (!sz) { sz = new Zombie(); sz.typ = z.typ; sz.aus = z.aus ?? 0; zombieKopieren(sz, z); this.state.zombies.set(id, sz); this.zSchema.set(id, sz); continue; }
      if (this.patchNr % 2 === 0 || z.ziel || z.tot || z.taumelT > 0 || z.liegt || z.aufstehT > 0 || ps.some(p => Math.hypot(p.x - z.x, p.z - z.z) < FERN)) zombieKopieren(sz, z);
    }
    for (const id of [...this.zSchema.keys()]) if (!liste.has(id)) { this.state.zombies.delete(id); this.zSchema.delete(id); }
    const n = this.zombies.lebend; if (this.state.zombieZahl !== n) this.state.zombieZahl = n;
  }

  // Sichtfilter: jeder Client bekommt nur Spieler im Radius (Einstellung sichtRadius) und Zombies im Radius ZOMBIE_SICHT_RADIUS
  sichtAktualisieren() {
    const r = SpielRaum.einstellungen.sichtRadius;
    for (const c of this.clients) {
      const ich = this.lauf.get(c.sessionId), ids = this.sicht.get(c.sessionId), zids = this.sichtZ.get(c.sessionId);
      if (!c.view || !ich || !ids) continue;
      for (const [id, p] of this.state.spieler) {
        if (id === c.sessionId) continue;
        const l = this.lauf.get(id); if (!l) continue;
        const d = Math.hypot(l.x - ich.x, l.z - ich.z);
        if (ids.has(id)) { if (d > r + SICHT_HYSTERESE) { c.view.remove(p); ids.delete(id); } }
        else if (d <= r) { c.view.add(p); ids.add(id); }
      }
      for (const id of ids) if (!this.state.spieler.has(id)) ids.delete(id);
      for (const [id, sz] of this.zSchema) {
        const z = this.zombies.liste.get(id); if (!z) continue;
        const um = ich.drohne ?? ich, d = Math.hypot(z.x - um.x, z.z - um.z);   // 0.72.0: der Drohnenpilot sieht um seine Drohne
        if (zids.has(id)) { if (d > ZOMBIE_SICHT_RADIUS + SICHT_HYSTERESE) { c.view.remove(sz); zids.delete(id); } }
        else if (d <= ZOMBIE_SICHT_RADIUS) { c.view.add(sz); zids.add(id); }
      }
      for (const id of zids) if (!this.zSchema.has(id)) zids.delete(id);
      this.menschen.sicht(c, ich);
    }
  }
}
