// Sprachübertragung, Serverteil (aus dem 2D-Vorbild zombies-addon server/raum.mjs übernommen): WebRTC-Signalisierung zwischen den Spielern
// ('rtc', 'sprachPartner', 'sprachStart', 'spricht'), Funkgeräte (wer eins trägt, steht in 'sprachPartner') und der Ausweichweg über den Server
// ('sprachWeg', 'sprachKann', 'sprachFormat', Binärnachricht 'sprachDaten'; Paketform siehe gemeinsam/sprache_kodierung.mjs), wenn die direkte
// Verbindung eines Paars nicht zustande kommt. Die Sprache selbst läuft sonst direkt zwischen den Browsern.
import { lautstaerke, sprachOrt, hatFunkDing } from '../gemeinsam/sprache_regeln.mjs';
import { laermHoeren } from './zombie_ki.mjs';
import { hoer } from './staerken.mjs';

const RTC_MAX = 20000;                        // größte Signalisierungsnachricht (JSON-Zeichen)
const SPRACH_PAKET_MAX = 2048;                // größtes Sprachpaket über den Server (Bytes)
const SPRACH_RATE = 60, SPRACH_BURST = 90;    // Sprachpakete je Sekunde und Absender (Eimer: Nachfüllrate, Größe; 16.12. 30 → 90: nach einem Hänger von 1 s kommen 50 Pakete auf einmal)
const SPRICHT_PAUSE = 250;                    // ms: höchstens 4 Wechsel je Sekunde und Spieler
const REDEN_LAERM = 25;                       // m: so weit lockt Reden Zombies (Option reden_lockt)

export class SprachSystem {
  constructor(raum) {
    this.raum = raum; this.x = new Map(); this.zaehler = 0; this.uhr = 0; this.funkStand = '';
    raum.onMessage('sprachBereit', c => { const x = this.von(c.sessionId); if (!x) return; this.neu(c.sessionId); x.bereit = true; this.start(c); this.partner(); });
    raum.onMessage('rtc', (c, m) => this.rtcWeiter(c, m));
    raum.onMessage('spricht', (c, m) => this.sprichtSetzen(c.sessionId, !!m?.an));
    raum.onMessage('sprachWeg', (c, m) => this.weg(c, m));
    raum.onMessage('sprachKann', (c, m) => this.kann(c, m));
    raum.onMessage('_$bsprachDaten', (c, m) => this.daten(c, m));   // Binärnachrichten (sendBytes) kommen mit Vorsatz _$b
  }
  einst() { return this.raum.einst.sprache ?? { an: true }; }
  einstellungenGeaendert() { this.raum.broadcast('spracheEinst', { einst: this.einst() }); }   // Verwaltung hat Hörweite/Funk/an geändert: gilt bei allen sofort
  von(sid) { return this.x.get(sid); }
  client(sid) { return this.raum.clients.find(c => c.sessionId === sid); }
  hatFunk(sid) { return hatFunkDing(this.raum.lauf.get(sid)?.inv); }
  ort(sid) { const l = this.raum.lauf.get(sid); return l ? sprachOrt(l.x, l.z, l.ebene, this.raum.welt.innen, this.hatFunk(sid)) : null; }
  // wie laut hört `hoerer` den `sprecher`?
  laut(hoerer, sprecher) {
    const k = this.raum.welt.kollision;
    return lautstaerke(this.ort(hoerer), this.ort(sprecher), this.einst(), (a, b) => k.sichtfrei(a.x, a.z, b.x, b.z, a.ebene, b.ebene));
  }

  beitritt(sid) { this.x.set(sid, { bereit: false, serverPartner: new Set(), nr: 0, kannOpus: false, format: -1, eimer: null, spricht: false, sprichtZeit: 0, sprichtOffen: undefined }); }
  austritt(sid) { this.neu(sid); this.x.delete(sid); this.partner(); }

  // nur an den neuen Client: ICE-Server und Sprach-Einstellungen
  start(client) { client.send('sprachStart', { ice: this.raum.einst.ice ?? [], einst: this.einst() }); }
  // alle Spieler, deren Seite die Sprache gestartet hat, dazu wer ein Funkgerät trägt und die Namen (die Spielerliste im Zustand ist durch den Sichtfilter unvollständig)
  partner() {
    const ids = [], funk = [], namen = {};
    for (const [sid, x] of this.x) { if (!x.bereit) continue; ids.push(sid); if (this.hatFunk(sid)) funk.push(sid); namen[sid] = this.raum.state.spieler.get(sid)?.name ?? ''; }
    this.funkStand = funk.join();
    this.raum.broadcast('sprachPartner', { ids, funk, namen });
  }

  // Signalisierung: nur an genau einen anderen Spieler weiterreichen
  rtcWeiter(client, m) {
    const an = String(m?.an ?? ''), von = client.sessionId;
    if (!an || an === von || !this.einst().an || !this.x.get(an)?.bereit || !this.x.get(von)) return;
    let groesse = Infinity;
    try { groesse = JSON.stringify(m.daten ?? null).length; } catch { /* zirkulär o. ä. */ }
    if (groesse > RTC_MAX) return;
    this.client(an)?.send('rtc', { von, daten: m.daten });
  }

  // ---------- Sprache über den Server (Ausweichweg) ----------
  // Paar auf Server-Weg: x.serverPartner (Set von sessionIds, symmetrisch); Absender-Nr. = 1 Byte je Spieler
  nr(sid) {
    const x = this.x.get(sid); if (!x) return 0;
    if (x.nr) return x.nr;
    const belegt = new Set([...this.x.values()].map(e => e.nr));
    let n = (this.zaehler = (this.zaehler % 255) + 1);
    for (let i = 0; i < 255 && belegt.has(n); i++) n = n % 255 + 1;
    return (x.nr = n);
  }
  // Beitritt (neue Seite) oder Verlassen: alle Server-Paare des Spielers lösen, die anderen erfahren es (dann wieder WebRTC)
  neu(sid) {
    for (const [anderer, y] of this.x) {
      if (anderer === sid || !y.serverPartner.delete(sid)) continue;
      this.client(anderer)?.send('sprachWeg', { mit: sid, server: false });
      this.formatMelden(anderer);
    }
    const x = this.x.get(sid);
    if (x?.serverPartner.size) { x.serverPartner.clear(); this.formatMelden(sid); }
  }
  weg(client, m) {
    const von = client.sessionId, mit = String(m?.mit ?? ''), x = this.x.get(von), y = this.x.get(mit);
    if (!x || !y || von === mit || !m?.server || !this.einst().an || !y.bereit) return;
    x.serverPartner.add(mit); y.serverPartner.add(von);
    client.send('sprachWeg', { mit, server: true, nr: this.nr(mit) });
    this.client(mit)?.send('sprachWeg', { mit: von, server: true, nr: this.nr(von) });
    this.formatMelden(von); this.formatMelden(mit);
  }
  kann(client, m) {
    const x = this.x.get(client.sessionId); if (!x) return;
    x.kannOpus = m?.opus === true;
    this.formatMelden(client.sessionId);   // auch die Formate derer neu prüfen, die diesen Client als Server-Partner haben
    for (const anderer of x.serverPartner) this.formatMelden(anderer);
  }
  // Format je Absender: Opus nur, wenn er selbst und alle seine Server-Partner Opus können; sonst μ-law
  formatMelden(sid) {
    const x = this.x.get(sid); if (!x) return;
    let format = x.kannOpus ? 0 : 1;
    for (const q of x.serverPartner) if (!this.x.get(q)?.kannOpus) format = 1;
    if (x.format === format) return;
    x.format = format;
    this.client(sid)?.send('sprachFormat', { format });
  }
  // Binärpaket eines Spielers an seine Server-Partner in Hörweite (oder per Funk)
  daten(client, bytes) {
    const t0 = performance.now(), von = client.sessionId, x = this.x.get(von);
    if (!x || !x.serverPartner.size || !bytes?.length || bytes.length > SPRACH_PAKET_MAX || !this.einst().an) return;
    const e = x.eimer ??= { n: SPRACH_BURST, t: t0 };
    e.n = Math.min(SPRACH_BURST, e.n + (t0 - e.t) * SPRACH_RATE / 1000); e.t = t0;
    if (e.n < 1) return;
    e.n -= 1;
    if (bytes[0] !== 0 && bytes[0] !== 1) return;   // unbekanntes Format
    let paket = null;
    for (const ziel of x.serverPartner) {
      const c = this.client(ziel); if (!c || !this.x.get(ziel)) continue;
      const l = this.laut(ziel, von);
      if (!(l.nah > 0.01 || l.funk > 0.01)) continue;
      if (!paket) { paket = new Uint8Array(bytes.length + 1); paket[0] = this.nr(von); paket.set(bytes, 1); }
      c.sendBytes('sprachDaten', paket);
    }
  }

  // „spricht gerade“ (Anzeige bei den anderen, Funk-Knacken): an alle, höchstens 4 Wechsel je Sekunde
  sprichtSetzen(sid, an) {
    const x = this.x.get(sid); if (!x) return;
    if (an && !this.einst().an) an = false;
    const jetzt = Date.now();
    if (jetzt - x.sprichtZeit < SPRICHT_PAUSE) { x.sprichtOffen = an; return; }   // zu schnell: später (im Takt) nachholen
    x.sprichtOffen = undefined; x.sprichtZeit = jetzt;
    if (x.spricht === an) return;
    x.spricht = an;
    this.raum.broadcast('spricht', [sid, an ? 1 : 0]);
  }

  // im Takt: aufgeschobene Wechsel nachholen, Funkgeräte abgleichen (aufgehoben/abgelegt), Reden lockt Zombies
  schritt(dt) {
    const jetzt = Date.now();
    for (const [sid, x] of this.x) if (x.sprichtOffen !== undefined && jetzt - x.sprichtZeit >= SPRICHT_PAUSE) this.sprichtSetzen(sid, x.sprichtOffen);
    this.uhr -= dt; if (this.uhr > 0) return;
    this.uhr = 0.5;
    const funk = [...this.x].filter(([sid, x]) => x.bereit && this.hatFunk(sid)).map(([sid]) => sid).join();
    if (funk !== this.funkStand) this.partner();
    const sp = this.einst();
    if (!sp.an || !sp.redenLockt) return;
    for (const [sid, x] of this.x) {
      const l = this.raum.lauf.get(sid); if (!x.spricht || !l || l.unten) continue;
      laermHoeren([...this.raum.zombies.liste.values()], l.x, l.z, REDEN_LAERM * hoer(l), this.raum.zombies.rnd, null, false, l.ebene ?? 0, this.raum.zombies);
    }
  }
}
