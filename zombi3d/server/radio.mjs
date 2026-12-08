// Geräuschwelt auf dem Server (0.15.0): baut die Nachricht `tonEinst` (Tonzuordnung, Musik des Levels, Lautstärken, Live-Radio) für die Clients
// und schickt die Eilmeldungen (`eilmeldung`) in Abständen. Töne selbst spielt der Client (client/geraeusche.mjs); der Server kennt nur Dateinamen.
// Vorbild: zombies/server/radio.mjs + Einstellungen radioStream/toeneZuordnen. Der Live-Sender wird nie über diesen Server geholt – jedes Gerät verbindet sich selbst.
import { toeneZuordnen, musikFuerLevel } from '../gemeinsam/toene.mjs';

// einst = Laufzeit-Einstellungen (einst.ton aus einstellungen.mjs), vorhanden = Dateinamen im Asset-Ordner toene/
export function tonEinstellung(einst, vorhanden) {
  const t = einst.ton ?? {}, r = t.radio ?? {};
  const zuordnung = toeneZuordnen(t.toene, vorhanden);
  const prz = k => Math.max(0, Math.min(1, (Number(t[k]) || 0) / 100));
  return {
    zuordnung,
    ersatz: Object.fromEntries(Object.entries(t.toene ?? {}).filter(([id]) => !zuordnung[id]).map(([id, q]) => [id, q.laut])),   // geänderte Lautstärke von Tönen ohne Datei (erzeugter Ersatzton)
    musik: musikFuerLevel(einst.level, t.musikLevel, t.toene, vorhanden),
    laut: { zombies: prz('zombies'), waffen: prz('waffen'), musik: prz('musik'), umgebung: prz('umgebung'), stoehnen: t.stoehnen !== false, schritte: t.schritte !== false, schritteLaut: prz('schritteLaut'), zombieSchritte: t.zombieSchritte !== false, stimmenMax: Math.max(1, Math.min(12, Math.round(Number(t.stimmenMax)) || 4)) },
    radio: { an: r.an === true && typeof r.url === 'string' && r.url.startsWith('https://'), url: r.url ?? '', name: r.name ?? '', laut: r.laut ?? 60, vorlauf: r.vorlauf ?? 30, durchsage: r.durchsage ?? 4, autoradioAn: r.autoradioAn !== false, ansagenAn: r.ansagenAn !== false },
  };
}

const ERSTE_MELDUNG_S = 90;

export class Durchsagen {
  constructor(raum) { this.raum = raum; this.t = ERSTE_MELDUNG_S; this.nr = 0; }
  dateien() { return typeof this.raum.constructor.toeneDateien === 'function' ? this.raum.constructor.toeneDateien() : []; }
  einstellung() { return tonEinstellung(this.raum.einst, this.dateien()); }
  beitritt(client) { client.send('tonEinst', this.einstellung()); }
  einstellungenGeaendert() { this.raum.broadcast('tonEinst', this.einstellung()); }
  get ansagenAn() { return this.raum.einst.ton?.radio?.ansagenAn !== false; }
  // Eilmeldung an alle; abwechselnd, falls mehrere Aufnahmen zugeordnet sind. false = Ansagen aus oder keine Aufnahme da
  eilmeldungSenden() {
    if (!this.ansagenAn) return false;
    const z = this.einstellung().zuordnung.durchsage; if (!z) return false;
    const datei = z.dateien[this.nr++ % z.dateien.length];
    this.raum.broadcast('eilmeldung', { datei, laut: z.laut / 100 });
    return true;
  }
  schritt(dt) {
    const min = this.raum.einst.ton?.radio?.durchsage ?? 4;
    if (!this.ansagenAn || !min || !this.raum.lauf.size) return;
    this.t -= dt;
    if (this.t > 0) return;
    this.t = min * 60 * (0.85 + Math.random() * 0.3);
    this.eilmeldungSenden();
  }
}
