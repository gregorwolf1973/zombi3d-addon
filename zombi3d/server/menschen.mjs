// Menschen der Stadt (0.32.0; Kern aus dem 2D-Vorbild zombies-addon/zombies/server/menschen.mjs): Zu Spielbeginn stehen sie in der Nähe des Startplatzes,
// gehen entlang von Straßen und Wegen umher und fliehen vor Zombies. Zombies bemerken und jagen sie wie Spieler (beute() → ZombieSystem). Ein Biss genügt:
// der Mensch taumelt, fällt und steht nach 30 s bis zum eingestellten Höchstwert als Zombie auf (Obergrenze lebender Zombies erreicht: später).
// Spieler und Bots können sie nicht verletzen (Schüsse und Schläge gehen an ihnen vorbei, Fahrzeuge schieben sie beiseite). Immer draußen, Erdgeschoss.
import { versteckSuchen, VERSTECK_ANTEIL, ENTDECKT, SICHER, RUHE, HOCKEN_MAX, NEU_NACH } from './menschversteck.mjs';
import { fussNetz, fussWeg, WEG_MIN, WEG_MAX } from './fussweg.mjs';
import { Mensch } from './menschschema.mjs';
import { leichenBleiben } from './leichen.mjs';
import { zombieGehen, laermHoeren } from './zombie_ki.mjs';
import { stellungHoeren } from './gegner_ki.mjs';
import { ZombieWege, wegRichtung, haengt, lenke } from './ki_weg.mjs';
import { gangFrei } from './ki_gang.mjs';
import { wert } from './ki_staerke.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { MENSCH_ARTEN, MA, istMensch, gestaltWaehlen, gestaltCode, gestaltAus, zivilArten } from '../gemeinsam/menschen.mjs';
import { ZA, ZOMBIE_TYPEN, zombieTempoFaktor, zombieGroesse, ZOMBIE_SICHT_RADIUS, KOERPER_RADIUS, zuCm, winkelZuStufe } from '../gemeinsam/regeln.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { lagerFuer, imLager, LAGER } from '../gemeinsam/auffanglager.mjs';   // 20.12. Auffanglager (Königsdorf)

import { alltagSchritt, alltagAbbrechen, humpelnVielleicht, gangArt, gartenVielleicht, aufBankSetzen, ALLTAG } from './menschalltag.mjs';   // 25.12. Sitzen, Reden, Telefonieren, Tragen, Gärtnern, Humpeln
import { sagen } from './stimmen.mjs';
import { FRAUEN } from '../gemeinsam/stimmen.mjs';
const BITTEN_AB = 12;   // m: so weit weg darf der Spieler sein, bevor der folgende Mensch bittet (0.51.9)
const stimmeVon = m => (MENSCH_ARTEN[m.typ]?.name.startsWith('frau') ? FRAUEN[[...String(m.id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7) % FRAUEN.length] : 'm');   // 0.84.3 jede Frau behält ihre Stimme (FRAUEN)
const istFrau = m => stimmeVon(m) !== 'm';
export const TEMPO_GEHEN_M = 1.3, FLUCHT_TEMPO = 3.7, FLUCHT_MUEDE = 3.0;   // m/s: ein jagender Zombie (≈ 4,2 m/s) holt sie mit der Zeit ein
export const PUSTE_S = 9;                       // s Flucht, dann außer Atem
export const VERWANDLUNG_MIN = 30;              // s: früher steht niemand auf (außer der Höchstwert ist kleiner)
export const FOLGE_ABSTAND = 2.2;               // m: so dicht bleibt ein folgender Mensch hinter seinem Spieler stehen
export const GEFAHR_SICHT = 18, GEFAHR_NAH = 6; // m: Zombie mit freier Sicht bzw. ganz nah → Flucht
const SCHUSS_AB = 8, SCHUSS_MIN = 60, SCHUSS_MAX = 100;   // m: leiser (Armbrust) stört nicht; so weit fliehen sie vor Schüssen
const KNALL_FLUCHT = 7;   // s mindestens auf der Flucht nach einem Einschlag
// 0.86.0 Gefecht (Gregor): bei Einschlägen werfen sich Zivilisten hin, flüchten durch die nächste Tür ins Haus oder ducken sich in Deckung; erst nach Ruhe kommen Neue heraus
export const KRIEG = {
  hinNah: 25,        // m: so nah an einer Explosion werfen sich alle hin
  hinAnteil: 0.3,    // weiter weg (bis hinWeit) wirft sich dieser Anteil hin
  hinWeit: 50,
  liegen: [5, 12],   // s am Boden, dann aufstehen und weglaufen
  tuerWeit: 45,      // m: so weit laufen sie zu einer Haustür
  tuerKnall: 12,     // m: Türen näher am Einschlag meiden sie
  unruhe: 90,        // s nach dem letzten Knall: niemand tritt neu heraus, Versteckte bleiben in Deckung
};
const TAUMEL_S = 1.0, PRUEF_TAKT = 0.3, FLUCHT_NACH = 3, SCHREI_TAKT = 2.5, SCHREI_WEIT = 16, HILFE_HOERWEITE = 70, HILFE_MIN = 4, HILFE_SPANNE = 2;   // Hilferuf an Clients: m Umkreis; je Mensch alle 4–6 s
const START_MIN = 25, START_MAX = 150, ZIEL_MIN = 6, ZIEL_MAX = 40, RADIUS = 0.35;
// 0.61.0 Wege: Menschen starten an Haustüren abseits der Spieler, gehen zu einem Ziel (Haus oder Ort der Karte) und verschwinden dort; anderswo kommt jemand neu
const NEU_MIN = 40, NEU_MAX = 140, WEG_VON_ALLEN = 260, ORT_ANTEIL = 0.45, NACH = [3, 15], SUCHEN = 4;   // m, Anteil, s, Zielversuche je Weg
const SICHT = ZOMBIE_SICHT_RADIUS, SICHT_HYSTERESE = 20;

const SCHREI_PAUSE = 9;   // s
export const HINTEN = Object.freeze({ level: ['kertsch', 'wetrowsk'], anteil: 0.8, abstand: 30 });   // 26.12. so viele stehen bevorzugt mindestens abstand m hinter unserer Linie
const LAGER_TEMPO = 0.7, LAGER_RAND = 0.9;   // 20.12. im Auffanglager gehen sie langsam (Faktor auf TEMPO_GEHEN_M) und halten diesen Abstand zum Zaun
// Stützpunkte aller Straßen und Wege alle ~4 m (je Welt einmal)
const PUNKTE = new WeakMap();
export function wegPunkte(welt) {
  let l = PUNKTE.get(welt); if (l) return l;
  l = [];
  for (const s of welt.strassen ?? []) for (let i = 0; i + 3 < s.p.length; i += 2) {
    const [ax, az, bx, bz] = s.p.slice(i, i + 4), len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / 4)), rand = (s.b ?? 2) / 2 - 0.3;   // am Fahrbahnrand bzw. auf dem Gehweg
    for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, nx = -(bz - az) / (len || 1), nz = (bx - ax) / (len || 1); for (const q of [rand, -rand]) l.push([x + nx * q, z + nz * q]); }
  }
  PUNKTE.set(welt, l); return l;
}
// … im Ortsraster: für Ziele in der Nähe, ohne alle Punkte der Karte durchzugehen
const RASTER = new WeakMap();
const punktRaster = welt => RASTER.get(welt) ?? RASTER.set(welt, Raster.vonPunkten(wegPunkte(welt), p => p, 16)).get(welt);

export class MenschenSystem {
  constructor(raum, rnd = Math.random) {
    this.raum = raum; this.rnd = rnd; this.liste = new Map(); this.nachschub = []; this.wegFrei = 1; this.schemata = new Map(); this.sichtbar = new Map(); this.nr = 0; this.zeit = 0;
    this.wege = new ZombieWege(raum.welt.wegfeld);   // eigene Suche mit eigenem Zeitbudget je Takt (nimmt den Zombies nichts weg)
  }
  get einst() { return this.raum.einst.menschen ?? { anzahl: 0, autos: 0, verwandlung: 0 }; }
  // 20.12. Gregor: „Die Zivilisten in Königsdorf sind fehl am Platz, verlege sie weit hinter die Front in ein Auffanglager.“ Welt mit gebauter Linie: alle leben im Lager
  get lager() { return lagerFuer(this.raum.welt.vtg); }
  get heim() { return this.raum.welt.start[0]; }
  frei(x, z, r = RADIUS) { const w = this.raum.welt; return !w.kollision.blockiert(x, z, r) && !((w.innen?.hausAn(x, z) ?? -1) >= 0); }

  // 26.12. Gregor: „es gibt zu wenige Zivilisten“ – in Kertsch bevorzugt hinter unserer Linie: die Punkte aus der Liste, die dort liegen (sonst alle)
  hinten(liste) {
    const e = this.raum.einst, f = e.spielart === 'gefecht' && HINTEN.level.includes(e.level) ? this.raum.gegner?.front : null; if (!f) return liste;
    const h = liste.filter(([x, z]) => jenseits(f, { x, z }) < -HINTEN.abstand); return h.length ? h : liste;
  }
  // 0.37.0 (große Karte): Zusätzlich zu den Menschen am Startplatz stehen ferne über die Karte verteilt, so viele wie auf der Fläche über die 500-m-Karte hinaus
  // dazukommt, höchstens so viele wie am Startplatz (die Kartengröße ändert die Spielstärke am Start nicht)
  fernZahl() { if (this.lager) return 0; const r = rahmen(this.raum.welt.meta), n = this.einst.anzahl; return Math.min(n, Math.round(n * Math.max(0, r.g * r.g / 250000 - 1))); }
  neuStart() { this.liste.clear(); this.nachschub = []; this.unruheBis = 0; this.aufstellen(this.einst.anzahl); this.aufstellenFern(this.fernZahl()); }
  // n Menschen auf Straßen und Wegen weiter als START_MAX vom Startplatz, über die Karte verteilt (Wegpunkte, nicht in Sicht der Startplätze)
  aufstellenFern(n) {
    if (this.lager) return;
    const s = this.heim, fern = wegPunkte(this.raum.welt).filter(([x, z]) => Math.hypot(x - s.x, z - s.z) > START_MAX + 80), hint = this.hinten(fern);
    for (let k = 0; k < n && fern.length; k++) for (let v = 0, l = this.rnd() < HINTEN.anteil ? hint : fern; v < 100; v++) {
      const p = l[Math.floor(this.rnd() * l.length)], x = p[0] + (this.rnd() - 0.5) * 2, z = p[1] + (this.rnd() - 0.5) * 2;
      if (!this.frei(x, z, 0.5) || [...this.liste.values()].some(q => Math.hypot(q.x - x, q.z - z) < 25)) continue;
      const m = this.neu(x, z); m.fern = true; aufBankSetzen(this, m, q => Math.hypot(q.x - s.x, q.z - s.z) > START_MAX); break;
    }
  }
  // Anzahl in der Verwaltung geändert: Überzählige gehen (Gesunde zuerst), Fehlende kommen am Startplatz dazu
  anzahlAendern(vorher) {
    const n = this.einst.anzahl - vorher;
    if (n < 0) this.nachschub.splice(0, -n);
    if (n > 0) this.aufstellen(n);
    else for (const m of [...this.liste.values()].filter(q => !q.fern).sort((a, b) => (a.gebissen ? 1 : 0) - (b.gebissen ? 1 : 0)).slice(0, -n)) this.liste.delete(m.kennung);
    const fern = [...this.liste.values()].filter(q => q.fern), soll = this.fernZahl();   // ferne Menschen gleichen sich an
    if (fern.length < soll) this.aufstellenFern(soll - fern.length); else for (const m of fern.slice(0, fern.length - soll)) this.liste.delete(m.kennung);
  }
  // n Menschen rund um den Startplatz, jeder schon irgendwo unterwegs auf seinem Weg
  aufstellen(n) {
    if (this.lager) return this.aufstellenLager(n);
    const s = this.heim, nah = wegPunkte(this.raum.welt).filter(([x, z]) => { const d = Math.hypot(x - s.x, z - s.z); return d >= START_MIN && d <= START_MAX; }), hint = this.hinten(nah);
    const da = () => [...this.liste.values(), ...this.raum.welt.start];
    for (let k = 0; k < n; k++) for (let v = 0; v < 200; v++) {
      let x, z;
      if (nah.length && v < 150) { const l = v < 100 && this.rnd() < HINTEN.anteil ? hint : nah, p = l[Math.floor(this.rnd() * l.length)]; x = p[0] + (this.rnd() - 0.5) * 0.6; z = p[1] + (this.rnd() - 0.5) * 0.6; }
      else { const w = this.rnd() * Math.PI * 2, d = START_MIN + this.rnd() * (START_MAX - START_MIN); x = s.x + Math.sin(w) * d; z = s.z + Math.cos(w) * d; }
      if (!this.frei(x, z, 0.5) || da().some(q => Math.hypot(q.x - x, q.z - z) < (v < 150 ? 8 : 1))) continue;
      const m = this.neu(x, z); m.traegt = this.rnd() < ALLTAG.tragAnteil; this.wegPlanen(m); m.steht = this.rnd() * 2; aufBankSetzen(this, m, p => { const d = Math.hypot(p.x - s.x, p.z - s.z); return d > 8 && d < START_MAX; }); break;
    }
  }

  // 20.12. freie Plätze im Lager (Raster 1,5 m, 0,8 m Abstand zu Zaun, Zelten und Möbeln), einmal je Welt gerechnet
  lagerPunkte() {
    if (this.lagerListe) return this.lagerListe;
    const L = LAGER, l = [], r = LAGER_RAND;
    for (let x = L.x - L.halbX + r; x <= L.x + L.halbX - r; x += 1.5) for (let z = L.z - L.halbZ + r; z <= L.z + L.halbZ - r; z += 1.5) if (this.frei(x, z, 0.6)) l.push([x, z]);
    return (this.lagerListe = l);
  }
  // n Zivilisten im Lager: weit auseinander, jeder steht oder geht schon irgendwohin
  aufstellenLager(n) {
    const P = this.lagerPunkte(), da = () => [...this.liste.values()];
    for (let k = 0; k < n && P.length; k++) for (let v = 0; v < 60; v++) {
      const [x, z] = P[Math.floor(this.rnd() * P.length)];
      if (da().some(q => Math.hypot(q.x - x, q.z - z) < (v < 40 ? 3 : 1.2))) continue;
      const m = this.neu(x, z); m.lagerhaft = true; m.steht = this.rnd() * 6; break;
    }
  }
  // im Lager: stehen (Köpfe drehen), ein Stück gehen, wieder stehen; bei Einschlägen hinwerfen. Verlassen den Zaun nie (Tor gilt als zu für sie).
  lagerSchritt(m, dt, ctx) {
    if (m.liegt) { m.netzAnim = MA.deckung; m.anim = 'stehen'; if ((m.liegt.t -= dt) <= 0) { humpelnVielleicht(m, m.liegt.ort, this.rnd); m.liegt = null; m.steht = 1 + this.rnd() * 2; } return; }
    if (m.humpelT > 0) m.humpelT -= dt;
    if (alltagSchritt(this, m, dt, (q, ziel, t) => this.hin(q, ziel, t, ctx))) return;
    m.netzAnim = MA.stehen; m.anim = 'stehen';
    if (m.steht > 0) {
      m.steht -= dt; if ((m.blickT = (m.blickT ?? 0) - dt) <= 0) { m.blickT = 2 + this.rnd() * 4; m.blick += (this.rnd() - 0.5) * 2.6; }
      return;
    }
    if (!m.ziel) {
      const P = this.lagerPunkte(); let best = null;
      for (let v = 0; v < 8 && P.length; v++) { const p = P[Math.floor(this.rnd() * P.length)], d = Math.hypot(p[0] - m.x, p[1] - m.z); if (d >= 3 && d <= 16) { best = p; break; } }
      if (!best) { m.steht = 3; return; }
      m.ziel = { x: best[0], z: best[1] };
    }
    if (Math.hypot(m.ziel.x - m.x, m.ziel.z - m.z) < 1) { m.ziel = null; m.steht = 4 + this.rnd() * 14; return; }
    const x = m.x, z = m.z; this.weitergehen(m, dt, ctx);
    if (!imLager(m.x, m.z, -LAGER_RAND * 0.5)) { m.x = x; m.z = z; m.ziel = null; m.steht = 1; }
  }

  // ein Ziel für m suchen (Ort der Karte oder Haustür in WEG_MIN–WEG_MAX) und den Weg dorthin; false = keiner gefunden
  wegPlanen(m) {
    const welt = this.raum.welt, netz = fussNetz(welt), passt = q => { const d = Math.hypot(q.x - m.x, q.z - m.z); return d >= WEG_MIN && d <= WEG_MAX; };
    const orte = netz.orte.filter(passt), tueren = netz.tuerRaster.bereich(m.x - WEG_MAX, m.z - WEG_MAX, m.x + WEG_MAX, m.z + WEG_MAX).filter(passt);
    for (let v = 0; v < SUCHEN; v++) {
      const l = orte.length && (this.rnd() < ORT_ANTEIL || !tueren.length) ? orte : tueren; if (!l.length) break;
      const ziel = l[Math.floor(this.rnd() * l.length)], weg = fussWeg(welt, m.x, m.z, ziel); if (!weg) continue;
      m.weg = weg; m.wegNr = 0; m.zielArt = ziel.art ?? 'haus'; m.ziel = { x: weg[0][0], z: weg[0][1] };
      return true;
    }
    m.weg = null; return false;
  }
  // wer als Spieler zählt (auch am Steuer); ohne Spieler gilt der Startplatz
  mitten() { const l = [...this.raum.lauf.values()].filter(q => !q.verwaist); return l.length ? l : [this.heim]; }
  // jemand Neues tritt aus einer Haustür: NEU_MIN–NEU_MAX von einem Spieler, möglichst nicht in dessen Blick, mit Ziel
  neuAusTuer() {
    if (this.lager) { if ([...this.liste.values()].filter(q => q.lagerhaft && !q.gebissen).length < this.einst.anzahl) this.aufstellenLager(1); return true; }   // 20.12. im Lager: Ersatz erscheint im Lager
    const netz = fussNetz(this.raum.welt), mitten = this.mitten(), k = this.raum.welt.kollision;
    const p = mitten[Math.floor(this.rnd() * mitten.length)], l = netz.tuerRaster.bereich(p.x - NEU_MAX, p.z - NEU_MAX, p.x + NEU_MAX, p.z + NEU_MAX);
    for (let v = 0; v < 30 && l.length; v++) {
      const t = l[Math.floor(this.rnd() * l.length)];
      if (Math.hypot(t.x - p.x, t.z - p.z) > NEU_MAX || mitten.some(q => { const d = Math.hypot(q.x - t.x, q.z - t.z); return d < NEU_MIN || (v < 20 && d < NEU_MAX && k.sichtfrei(q.x, q.z, t.x, t.z)); })) continue;
      if (!this.frei(t.x, t.z) || [...this.liste.values()].some(q => Math.hypot(q.x - t.x, q.z - t.z) < 6)) continue;
      const m = this.neu(t.x, t.z); if (!this.wegPlanen(m)) { this.liste.delete(m.kennung); continue; }
      m.steht = 0; m.traegt = this.rnd() < ALLTAG.tragAnteil; return m;
    }
    return null;
  }
  // angekommen oder weit weg von allen: er ist „drin“, später kommt anderswo jemand neu
  fortgegangen(m) {
    this.liste.delete(m.kennung);
    if (m.zusatz || m.lagerhaft) return;   // aus einem Auto gestiegen: kein Ersatz; im Lager bleibt jeder
    if (!m.fern) this.nachschub.push(this.zeit + NACH[0] + this.rnd() * (NACH[1] - NACH[0]));
    else this.aufstellenFern(1);
  }
  // alle sichtbaren Gestalten: Menschen und verwandelte Menschen (auch als Leiche)
  gestalten() { return [...this.liste.values(), ...[...(this.raum.zombies?.liste.values() ?? [])].map(z => gestaltAus(z.aus)).filter(Boolean)]; }
  neu(x, z, gestalt = gestaltWaehlen(this.gestalten(), this.rnd, zivilArten(this.raum.einst.level), this.raum.einst.level)) {
    const id = String(++this.nr), m = { id, kennung: '~m' + id, mensch: true, typ: gestalt.typ, farbe: gestalt.farbe, x, z, ebene: 0, blick: this.rnd() * Math.PI * 2, anim: 'stehen', netzAnim: MA.stehen,
      ziel: null, steht: this.rnd() * 5, flucht: 0, fluchtT: 0, fluchtW: 0, schreck: 0, pruefT: this.rnd() * PRUEF_TAKT, schreiT: 0, tickNr: 0, umgehT: 0, gebissen: null };
    this.liste.set(m.kennung, m); return m;
  }
  // Ziele für die Zombies: alle, die noch nicht gebissen sind
  beute() { const aus = new Map(); for (const [id, m] of this.liste) if (!m.gebissen && !m.versteckt) aus.set(id, m); return aus; }

  // Treffer eines Zombies auf eine Kennung; true = galt einem Menschen (zu Fuß oder am Steuer)
  treffer(id) {
    if (!istMensch(id)) return false;
    const m = this.liste.get(id);
    if (m) this.beissen(m); else if (id[1] === 'f') this.raum.verkehr?.herausziehen(Number(id.slice(2)));
    return true;
  }
  beissen(m) {
    if (m.gebissen) return false; alltagAbbrechen(m);
    const max = this.einst.verwandlung, min = Math.min(VERWANDLUNG_MIN, max);
    m.gebissen = { t: 0, nach: max > 0 ? min + this.rnd() * (max - min) : 0 }; m.netzAnim = MA.getroffen; m.anim = 'stehen'; m.flucht = 0; m.ziel = null; m.weg = null; m.versteck = null; m.versteckt = false;
    return true;
  }
  // Gebissene: taumeln, liegen, aufstehen als Zombie (bzw. ohne Verwandlung: liegen bleiben wie eine Leiche)
  gebissenSchritt(m, dt) {
    const g = m.gebissen, zs = this.raum.zombies; g.t += dt; m.netzAnim = g.t < TAUMEL_S ? MA.getroffen : MA.liegen;
    if (!g.nach) { if (g.t > this.raum.einst.leicheS && !leichenBleiben(this.raum.einst)) this.liste.delete(m.kennung); return; }   /* 20.12. Gregor: in Geretsried/Königsdorf bleiben sie liegen */
    if (g.t >= g.nach && zs.lebend < zs.deckel) this.verwandeln(m);
  }
  verwandeln(m) {
    const zs = this.raum.zombies, arten = zs.arten().filter(t => zombieTempoFaktor(t) >= 1), figur = MENSCH_ARTEN[m.typ].wie ?? m.typ, eigene = ZOMBIE_TYPEN.indexOf('zr_' + MENSCH_ARTEN[figur].name);
    // 0.37.0: er wird zur Zombie-Art seiner eigenen Figur (gleicher Körper, Zombiegesicht), sofern die Verwaltung sie zulässt; sonst eine der erlaubten Arten in seiner Gestalt
    const typ = arten.includes(eigene) ? eigene : arten.length ? arten[Math.floor(this.rnd() * arten.length)] : zs.zufallsTyp();
    // Er bleibt als er selbst erkennbar (`aus`, client/zombiefiguren.mjs). Die Größe eines Zombies folgt aus seiner Nummer (Darstellung und Trefferzonen, regeln.mjs zombieGroesse):
    // Nummern überspringen, bis sie zu seiner Körpergröße passt (±4 cm).
    const hoehe = MENSCH_ARTEN[m.typ].hoehe; for (let v = 0; v < 100 && Math.abs(zombieGroesse(String(zs.nr + 1)) - hoehe) > 0.04; v++) zs.nr++;
    const z = zs.spawn(m.x, m.z, typ, 0, {}, 0); z.aus = gestaltCode(figur, m.farbe);
    z.blick = m.blick; z.aufstehT = wert(this.raum.einst.ki, 'aufstehS'); z.anim = ZA.aufstehen; z.verwandelt = true;   // verwandelt: zählt nicht gegen den Nachschub (zombies.mjs)
    this.liste.delete(m.kennung); return z;
  }

  // Zombies, die diesem Menschen gefährlich sind
  gefahren(m, zombies) {
    const k = this.raum.welt.kollision;
    return zombies.filter(z => { const d = Math.abs(z.x - m.x) + Math.abs(z.z - m.z) > GEFAHR_SICHT * 1.5 ? Infinity : Math.hypot(z.x - m.x, z.z - m.z); return d < GEFAHR_NAH || (d < GEFAHR_SICHT && k.sichtfrei(m.x, m.z, z.x, z.z)); });
  }
  // 0.69.0 Einschlag bei (x, z): alle im Umkreis erschrecken und rennen davon (versteckte bleiben, wo sie sind)
  knall(x, z, weit, stark = true) {
    if (stark) this.raum.bewohner?.knall(x, z);   // 23.12. Bewohner in den Häusern werfen sich hin
    const krieg = this.raum.einst.spielart === 'gefecht'; if (krieg) this.unruheBis = this.zeit + KRIEG.unruhe;
    for (const m of this.liste.values()) {
      const d = Math.hypot(m.x - x, m.z - z);
      if (m.tot || m.gebissen || d > weit) continue;
      if (!m.lagerhaft || d < KRIEG.hinWeit) { m.knallT = this.zeit; if (m.tut || m.traegt) alltagAbbrechen(m); }
      if (m.lagerhaft) { if (krieg && !m.liegt && d < KRIEG.hinWeit) m.liegt = { t: KRIEG.liegen[0] + this.rnd() * (KRIEG.liegen[1] - KRIEG.liegen[0]), ort: { x, z } }; continue; }   // 20.12. im Lager nur hinwerfen, nie wegrennen
      if (krieg && !m.folgt && this.kriegReaktion(m, x, z, d, stark)) continue;
      if (m.versteck) continue;
      if (m.flucht > 0 && m.knallOrt && Math.hypot(m.knallOrt.x - x, m.knallOrt.z - z) < 12) { m.flucht = Math.max(m.flucht, KNALL_FLUCHT + this.rnd() * 5); continue; }   // Dauerfeuer: nur länger fliehen
      if (!(m.flucht > 0)) { m.schreck = 0.15 + this.rnd() * 0.7; m.fluchtT = 0; }
      m.knallOrt = { x, z }; m.fluchtW = this.fluchtRichtung({ x: m.x, z: m.z, fluchtW: Math.atan2(m.x - x, m.z - z) }, [m.knallOrt]);
      m.flucht = KNALL_FLUCHT + this.rnd() * 5; m.ziel = null; m.weg = null; m.steht = 0;
    }
  }
  // 0.71.0 Gefecht: Schüsse und Explosionen – im Umkreis `weit` laufen die Zivilisten davon
  schuss(x, z, weit) { stellungHoeren(this.raum.zombies?.liste?.values() ?? [], x, z, weit); if (this.raum.einst.spielart === 'gefecht' && weit >= SCHUSS_AB) this.knall(x, z, Math.min(SCHUSS_MAX, Math.max(SCHUSS_MIN, weit)), weit >= 100); }
  // 0.86.0 Gefecht: hinwerfen, ins Haus flüchten oder in Deckung; true = erledigt (sonst die übliche Flucht)
  kriegReaktion(m, x, z, d, stark) {
    if (m.liegt) { m.liegt.t = Math.max(m.liegt.t, 2 + this.rnd() * 3); m.liegt.ort = { x, z }; return true; }   // bleibt liegen, solange es kracht
    if (m.zuflucht) return true;
    if (m.versteck) { m.versteck.krieg = true; m.versteck.ruhe = 0; return true; }
    if ((stark && d < KRIEG.hinNah) || (d < KRIEG.hinWeit && this.rnd() < KRIEG.hinAnteil)) {
      m.liegt = { t: KRIEG.liegen[0] + this.rnd() * (KRIEG.liegen[1] - KRIEG.liegen[0]), ort: { x, z } }; m.flucht = 0; m.schreck = 0; m.ziel = null; m.weg = null;
      if (this.rnd() < 0.5) this.losrennen(m);   // Schrei beim Hinwerfen
      return true;
    }
    if (this.tuerFlucht(m, x, z)) return true;
    const v = versteckSuchen(this.raum.welt, m, [{ x, z }], (a, b) => this.frei(a, b), (a, b) => [...this.liste.values()].some(q => q !== m && q.versteck && Math.hypot(q.versteck.x - a, q.versteck.z - b) < 1.2));
    if (v) { m.versteck = { ...v, t: 0, ruhe: 0, hockt: 0, krieg: true }; m.schreck = 0.2 + this.rnd() * 0.4; m.flucht = 0; m.ziel = null; m.weg = null; m.knallOrt = { x, z }; return true; }
    return false;
  }
  // zur nächsten Haustür (weg vom Einschlag) rennen und hinein; false = keine erreichbar
  tuerFlucht(m, x, z) {
    const W = KRIEG.tuerWeit, welt = this.raum.welt, dk = Math.hypot(m.x - x, m.z - z);
    const l = fussNetz(welt).tuerRaster.bereich(m.x - W, m.z - W, m.x + W, m.z + W)
      .map(t => ({ t, d: Math.hypot(t.x - m.x, t.z - m.z) })).filter(e => e.d <= W && Math.hypot(e.t.x - x, e.t.z - z) > Math.max(KRIEG.tuerKnall, dk * 0.6)).sort((a, b) => a.d - b.d);
    for (const { t } of l.slice(0, 3)) {
      const weg = fussWeg(welt, m.x, m.z, t); if (!weg || weg.length > 40) continue;
      m.weg = weg; m.wegNr = 0; m.ziel = { x: weg[0][0], z: weg[0][1] }; m.zielArt = 'haus'; m.zuflucht = true; m.flucht = 0; m.steht = 0; m.schreck = 0.1 + this.rnd() * 0.4;
      return true;
    }
    return false;
  }
  // am Boden liegen (Hände über dem Kopf), danach aufstehen und vom letzten Einschlag weg rennen
  liegenSchritt(m, dt, zombies) {
    const L = m.liegt; m.netzAnim = MA.deckung; m.anim = 'stehen';
    if ((L.t -= dt) > 0 && !zombies.some(z => Math.hypot(z.x - m.x, z.z - m.z) < GEFAHR_NAH)) return;
    humpelnVielleicht(m, L.ort, this.rnd); m.liegt = null; m.knallOrt = L.ort; m.fluchtT = 0; m.schreck = 0.3;
    m.fluchtW = this.fluchtRichtung({ x: m.x, z: m.z, fluchtW: Math.atan2(m.x - L.ort.x, m.z - L.ort.z) }, [L.ort]);
    if (!this.tuerFlucht(m, L.ort.x, L.ort.z)) m.flucht = KNALL_FLUCHT + this.rnd() * 5;
  }
  // beste Fluchtrichtung: 16 Winkel, 4 m voraus – weit von allen Gefahren, frei, ohne Zickzack
  fluchtRichtung(m, gefahr) {
    const k = this.raum.welt.kollision; let best = m.fluchtW, bw = -Infinity;
    for (let i = 0; i < 16; i++) {
      const w = i / 16 * Math.PI * 2, x = m.x + Math.sin(w) * 4, z = m.z + Math.cos(w) * 4;
      let d = 30; for (const g of gefahr) d = Math.min(d, Math.hypot(g.x - x, g.z - z) + Math.hypot(g.x - (m.x + x) / 2, g.z - (m.z + z) / 2) * 0.5);
      const note = d + Math.cos(w - m.fluchtW) * 0.8 - (gangFrei(k, m.x, m.z, x, z, 0, 0) && this.frei(x, z) ? 0 : 25);
      if (note > bw) { bw = note; best = w; }
    }
    return best;
  }
  // Notbehelf ohne Weg (abseits des Fußnetzes): ein Stück zu einem Wegpunkt in der Nähe, sonst querfeldein
  neuesZiel(m) {
    const l = punktRaster(this.raum.welt).bereich(m.x - ZIEL_MAX, m.z - ZIEL_MAX, m.x + ZIEL_MAX, m.z + ZIEL_MAX).filter(([x, z]) => { const d = Math.hypot(x - m.x, z - m.z); return d >= ZIEL_MIN && d <= ZIEL_MAX; });
    for (let v = 0; v < 12 && l.length; v++) {
      const k = Math.floor(this.rnd() * l.length), [x, z] = l[k];
      if (this.frei(x, z)) return (m.ziel = { x, z });
      l[k] = l[l.length - 1]; l.pop();   // belegt: nicht noch einmal ziehen
    }
    for (let v = 0; v < 20; v++) {   // kein Weg in der Nähe: querfeldein
      const w = this.rnd() * Math.PI * 2, x = m.x + Math.sin(w) * ZIEL_MIN * 1.5, z = m.z + Math.cos(w) * ZIEL_MIN * 1.5;
      if (this.frei(x, z)) return (m.ziel = { x, z });
    }
    return (m.ziel = null);
  }

  // ein Schritt von m (Richtung w): nie in ein Haus
  gehen(m, w, weg, ctx) {
    const x = m.x, z = m.z, ging = zombieGehen(m, w, weg, ctx);
    if ((this.raum.welt.innen?.hausAn(m.x, m.z) ?? -1) >= 0) { m.x = x; m.z = z; m.ebene = 0; return false; }
    m.ebene = 0; return ging;
  }
  // Hilferuf eines fliehenden Menschen hörbar machen: Nachricht 'hr' [x, z in cm] an alle Clients im Umkreis (Muster wie schlagTon in server/tueren.mjs)
  hilferuf(m) {
    if ((m.rufN = (m.rufN ?? 0) + 1) % 2 === 1) {   // 0.84.3 auch Frauen rufen mit Stimme (dazwischen die Aufnahme)
      sagen(this.raum, 'hilfe', stimmeVon(m), m.x, m.z, this.rnd); return; }   // 0.51.9: jeder zweite Ruf mit Stimme und Text („Hilfe!“)
    this.hoerbar('hr', m);
  }
  hoerbar(was, m) { for (const c of this.raum.clients) { const l = this.raum.lauf.get(c.sessionId); if (l && Math.hypot(m.x - l.x, m.z - l.z) <= HILFE_HOERWEITE) c.send(was, [Math.round(m.x * 100), Math.round(m.z * 100)]); } }
  // 0.63.0 Schrei beim Losrennen: nur Frauen (für Männer fehlt eine Aufnahme), je Mensch höchstens alle SCHREI_PAUSE s
  losrennen(m) { if (!istFrau(m) || this.zeit < (m.schreiAb ?? 0)) return; m.schreiAb = this.zeit + SCHREI_PAUSE; this.hoerbar('schrei', m); }
  lebendSchritt(m, dt, ctx, zombies) {
    m.tickNr++; if (m.umgehT > 0) m.umgehT -= dt;
    if (m.lagerhaft) return this.lagerSchritt(m, dt, ctx);
    if (m.versteckAus > 0) m.versteckAus -= dt;
    if (m.liegt) return this.liegenSchritt(m, dt, zombies);
    if (m.zuflucht && m.schreck > 0) { m.schreck -= dt; m.netzAnim = MA.stehen; m.anim = 'stehen'; return; }
    if (m.versteck && this.verstecktSchritt(m, dt, ctx, zombies)) return;
    if ((m.pruefT -= dt) <= 0) {
      m.pruefT = PRUEF_TAKT; const g = this.gefahren(m, zombies);
      if (g.length) {
        if (!(m.flucht > 0)) { m.schreck = 0.3 + this.rnd() * 0.8; m.fluchtT = 0; m.fluchtW = m.blick; }
        m.flucht = FLUCHT_NACH; m.fluchtW = this.fluchtRichtung(m, g); m.ziel = null; m.weg = null; m.zuflucht = false;
        if ((m.versteckLust ??= this.rnd() < VERSTECK_ANTEIL) && !m.folgt && !(m.versteckAus > 0)) {
          const v = versteckSuchen(this.raum.welt, m, g, (x, z) => this.frei(x, z), (x, z) => [...this.liste.values()].some(q => q !== m && q.versteck && Math.hypot(q.versteck.x - x, q.versteck.z - z) < 1.2));
          if (v) { m.versteck = { ...v, t: 0, ruhe: 0, hockt: 0 }; m.schreck = Math.min(m.schreck, 0.5); }
        }
      }
    }
    if (m.humpelT > 0) m.humpelT -= dt;
    if (m.flucht > 0) {
      m.flucht -= dt; if (m.tut || m.traegt) alltagAbbrechen(m);
      if (m.schreck > 0) { m.schreck -= dt; m.netzAnim = MA.stehen; m.anim = 'stehen'; return; }
      m.fluchtT += dt;
      if (m.fluchtT <= dt) this.losrennen(m);
      if ((m.schreiT -= dt) <= 0) { m.schreiT = SCHREI_TAKT; laermHoeren(zombies, m.x, m.z, SCHREI_WEIT, this.rnd); }
      if (((m.hilfeT ?? 0) - dt) <= 0) { m.hilfeT = HILFE_MIN + this.rnd() * HILFE_SPANNE; this.hilferuf(m); } else m.hilfeT = (m.hilfeT ?? 0) - dt;   // hörbar für Spieler im Umkreis (Nachricht 'hr')   // Hilferufe locken weitere an (ohne Merker: keine Horden)
      lenke(m, m.fluchtW, dt);
      const G = gangArt(m, true), ging = this.gehen(m, m.blick, (m.fluchtT > PUSTE_S ? FLUCHT_MUEDE : FLUCHT_TEMPO) * G.f * dt, ctx);
      if (!ging && m.knallOrt) m.fluchtW = this.fluchtRichtung(m, [m.knallOrt]);   // nach einem Einschlag an der Wand: andere Richtung suchen
      m.netzAnim = ging ? G.anim : MA.stehen; m.anim = ging ? 'rennen' : 'stehen';
      return;
    }
    m.netzAnim = MA.stehen; m.anim = 'stehen';
    if (m.folgt && this.folgen(m, dt, ctx)) return;   // 0.49.0 Drei-Tage-Bogen: schließt sich einem Spieler an (server/bogen.mjs)
    if (alltagSchritt(this, m, dt, (q, ziel, t) => this.hin(q, ziel, t, ctx))) return;
    if (m.steht > 0) {
      m.steht -= dt;
      if (m.ratlos) { if ((m.blickT = (m.blickT ?? 0) - dt) <= 0) { m.blickT = 1.2 + this.rnd() * 2; m.blick += (this.rnd() - 0.5) * 2.4; } if (m.steht <= 0) m.ratlos = false; }   // 20.12. ratlos beim liegengebliebenen Auto: umsehen, dann weitergehen
      return;
    }
    if (!m.ziel) {   // höchstens eine Wegsuche je Takt (schont den Server)
      if (this.wegFrei <= 0) return;
      this.wegFrei--; if (!this.wegPlanen(m) && !this.neuesZiel(m)) { m.steht = 2; return; }
    }
    const d = Math.hypot(m.ziel.x - m.x, m.ziel.z - m.z);
    if (d < (m.weg ? 1.2 : 1)) {
      if (!m.weg) { m.ziel = null; return; }
      if (++m.wegNr >= m.weg.length) { if (gartenVielleicht(this, m)) { m.wegNr = m.weg.length - 1; return; } this.fortgegangen(m); return; }
      m.ziel = { x: m.weg[m.wegNr][0], z: m.weg[m.wegNr][1] };
      return this.weitergehen(m, dt, ctx);
    }
    this.weitergehen(m, dt, ctx);
  }
  weitergehen(m, dt, ctx) {
    const d = Math.hypot(m.ziel.x - m.x, m.ziel.z - m.z);
    const direkt = d < 20 && gangFrei(ctx.kollision, m.x, m.z, m.ziel.x, m.ziel.z, 0, 0.3);
    const w = direkt ? Math.atan2(m.ziel.x - m.x, m.ziel.z - m.z) : wegRichtung(m, m.ziel.x, m.ziel.z, ctx);
    if (w === null) { m.ziel = null; m.weg = null; m.steht = 1; m.zuflucht = false; return; }
    lenke(m, w, dt * (m.weg ? (m.zuflucht ? 3 : 1.6) : 0.6));
    const G = gangArt(m, m.zuflucht), tempo = (m.zuflucht ? FLUCHT_TEMPO : TEMPO_GEHEN_M * (m.lagerhaft ? LAGER_TEMPO : 1)) * G.f, ging = this.gehen(m, m.blick, tempo * dt, ctx);
    if (ging) { m.netzAnim = G.anim; m.anim = m.zuflucht ? 'rennen' : 'gehen'; }
    if (haengt(m, dt, tempo) && m.haengtN >= 3) { m.ziel = null; m.weg = null; m.haengtN = 0; m.zuflucht = false; }
  }

  // 25.12. ein Schritt zu einer Stelle in der Nähe (Bank, Gesprächspartner, Beet): true = da, false = unterwegs, null = kommt nicht hin
  hin(m, ziel, dt, ctx) {
    const d = Math.hypot(ziel.x - m.x, ziel.z - m.z); if (d < 0.35) { m.netzAnim = MA.stehen; return true; }
    const direkt = gangFrei(ctx.kollision, m.x, m.z, ziel.x, ziel.z, 0, 0.3), w = direkt ? Math.atan2(ziel.x - m.x, ziel.z - m.z) : wegRichtung(m, ziel.x, ziel.z, ctx); if (w === null) return null;
    lenke(m, w, dt * 2); const G = gangArt(m, false), tempo = TEMPO_GEHEN_M * G.f * (m.lagerhaft ? LAGER_TEMPO : 1), ging = this.gehen(m, m.blick, Math.min(d, tempo * dt), ctx);
    m.netzAnim = ging ? G.anim : MA.stehen; m.anim = ging ? 'gehen' : 'stehen'; if (haengt(m, dt, tempo) && m.haengtN >= 3) { m.haengtN = 0; return null; }
    return false;
  }

  // Unterwegs ins Versteck oder dort in der Hocke; false = aufgegeben oder vorbei (dann gilt wieder das Übliche)
  verstecktSchritt(m, dt, ctx, zombies) {
    const v = m.versteck, naechster = zombies.reduce((a, z) => Math.min(a, Math.hypot(z.x - m.x, z.z - m.z)), Infinity);
    const auf = (sperre = 0) => { m.versteck = null; m.versteckt = false; m.versteckAus = sperre; m.pruefT = 0; return false; };
    if (naechster < (v.hockt ? ENTDECKT : 3)) return auf(NEU_NACH);   // entdeckt: laufen
    const d = Math.hypot(v.x - m.x, v.z - m.z);
    if (!v.hockt && d > 0.45) {
      if (m.schreck > 0) { m.schreck -= dt; m.netzAnim = MA.stehen; m.anim = 'stehen'; return true; }
      if ((v.t += dt) > 15) return auf(NEU_NACH);
      const direkt = d < 20 && gangFrei(ctx.kollision, m.x, m.z, v.x, v.z, 0, 0.3), w = direkt ? Math.atan2(v.x - m.x, v.z - m.z) : wegRichtung(m, v.x, v.z, ctx);
      if (w === null) return auf(NEU_NACH);
      lenke(m, w, dt * 2);
      const ging = this.gehen(m, m.blick, Math.min(d, FLUCHT_TEMPO * dt), ctx);
      m.netzAnim = ging ? MA.rennen : MA.stehen; m.anim = ging ? 'rennen' : 'stehen';
      return true;
    }
    v.hockt += dt; m.flucht = 0; m.netzAnim = MA.ducken; m.anim = 'stehen';
    lenke(m, Math.atan2(v.vx - m.x, v.vz - m.z), dt * 2);   // Blick durchs Gebüsch zu den Zombies
    if (!m.versteckt && naechster > ENTDECKT) {
      m.versteckt = true;
      for (const z of zombies) if (z.ziel === m.kennung && Math.hypot(z.x - m.x, z.z - m.z) > SICHER) { z.ziel = null; z.zuletzt = null; }   // wer weit genug weg ist, verliert ihn
    }
    v.ruhe = naechster > GEFAHR_SICHT * 1.5 && !(v.krieg && this.zeit < (this.unruheBis ?? 0)) ? v.ruhe + dt : 0;
    if (v.ruhe > RUHE || (v.hockt > HOCKEN_MAX && !v.krieg)) { auf(v.ruhe > RUHE ? 0 : NEU_NACH); m.steht = 1; }
    return true;
  }

  // Folgen (Drei-Tage-Bogen): zum Spieler, ist eine Tür des Safehouse nahe, zu ihr; dicht dran stehen bleiben. false = niemand mehr zu folgen
  folgen(m, dt, ctx) {
    const l = this.raum.lauf.get(m.folgt); if (!l) { m.folgt = null; return false; }
    const tuer = (this.raum.bogen?.tuerenSafehouse() ?? []).map(t => ({ x: t.x, z: t.z, d: Math.hypot(t.x - m.x, t.z - m.z) })).sort((a, b) => a.d - b.d)[0];
    const ziel = tuer && tuer.d < 25 ? tuer : l, d = Math.hypot(ziel.x - m.x, ziel.z - m.z);
    // 0.51.9: läuft der Spieler davon, bittet der Mensch („Bitte bleib da!“, „Lass mich nicht allein!“)
    if ((m.bittT = (m.bittT ?? 2) - dt) <= 0 && ziel === l && d > BITTEN_AB) { m.bittT = 7 + this.rnd() * 6; sagen(this.raum, 'bleib', stimmeVon(m), m.x, m.z, this.rnd); }
    if (ziel === l && d < FOLGE_ABSTAND) { lenke(m, Math.atan2(l.x - m.x, l.z - m.z), dt * 0.6); return true; }
    const direkt = d < 20 && gangFrei(ctx.kollision, m.x, m.z, ziel.x, ziel.z, 0, 0.3), w = direkt ? Math.atan2(ziel.x - m.x, ziel.z - m.z) : wegRichtung(m, ziel.x, ziel.z, ctx);
    if (w === null) return true;
    lenke(m, w, dt); const schnell = d > 8, ging = this.gehen(m, m.blick, (schnell ? FLUCHT_TEMPO * 0.85 : TEMPO_GEHEN_M * 1.5) * dt, ctx);
    if (ging) { m.netzAnim = schnell ? MA.rennen : MA.gehen; m.anim = schnell ? 'rennen' : 'gehen'; }
    return true;
  }

  schritt(dt) {
    this.zeit += dt;
    if (this.nachschub.length && this.nachschub[0] <= this.zeit && !(this.zeit < (this.unruheBis ?? 0))) { this.nachschub.shift(); if (!this.neuAusTuer()) this.nachschub.push(this.zeit + 5); }   // 0.86.0 bei Gefechtslärm kommt niemand heraus
    if (!this.liste.size) return;
    this.wege.neuerTick(); this.wegFrei = 1;
    if ((this.weitT = (this.weitT ?? 0) - dt) <= 0) {   // alle 5 s: wer weit von allen Spielern ist, macht Platz für jemanden in der Nähe
      this.weitT = 5; const mitten = this.mitten();
      const weit = [...this.liste.values()].find(m => !m.fern && !m.lagerhaft && !m.gebissen && !m.folgt && mitten.every(p => Math.hypot(p.x - m.x, p.z - m.z) > WEG_VON_ALLEN));
      if (weit) this.fortgegangen(weit);
    }
    const k = this.raum.welt.kollision, ctx = { kollision: k, wege: this.wege, zeit: this.zeit };
    const zombies = [...this.raum.zombies.liste.values()].filter(z => !z.tot && !(z.ebene > 0) && z.liegt?.art !== 'lauern');
    const spieler = [...this.raum.lauf.values()].filter(l => l.fz == null && !l.versteckt && !l.anBord && !(l.ebene > 0));
    for (const m of [...this.liste.values()]) {
      if (m.gebissen) { this.gebissenSchritt(m, dt); continue; }
      this.lebendSchritt(m, dt, ctx, zombies);
      if (!m.tut?.sitzt) for (const p of spieler) {   // nicht in Spielern stehen (die Spieler bleiben unberührt)
        const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz), min = RADIUS + KOERPER_RADIUS;
        if (d < min && d > 1e-4) [m.x, m.z] = k.bewege(m.x, m.z, m.x + dx / d * (min - d), m.z + dz / d * (min - d), RADIUS, 0);
      }
    }
  }

  // ---- Netz: Zustand und Sichtfilter (wie bei den Zombies) ----
  abgleich() {
    const st = this.raum.state.menschen;
    for (const [id, m] of this.liste) {
      let s = this.schemata.get(id);
      if (!s) { s = new Mensch(); s.typ = m.typ; s.farbe = m.farbe; this.kopieren(s, m); st.set(id, s); this.schemata.set(id, s); continue; }
      this.kopieren(s, m);
    }
    for (const id of [...this.schemata.keys()]) if (!this.liste.has(id)) { st.delete(id); this.schemata.delete(id); }
  }
  kopieren(s, m) {
    const g = m.gebissen, lp = g ? Math.max(1, g.nach ? Math.min(100, Math.floor(g.t / g.nach * 10) * 10) : 1) : 0;
    for (const [n, v] of [['x', zuCm(m.x)], ['z', zuCm(m.z)], ['blick', winkelZuStufe(m.blick)], ['anim', m.netzAnim], ['lp', lp]]) if (s[n] !== v) s[n] = v;
  }
  sicht(client, ich) {
    let ids = this.sichtbar.get(client.sessionId); if (!ids) this.sichtbar.set(client.sessionId, ids = new Set());
    for (const [id, s] of this.schemata) {
      const m = this.liste.get(id); if (!m) continue;
      const d = Math.hypot(m.x - ich.x, m.z - ich.z);
      if (ids.has(id)) { if (d > SICHT + SICHT_HYSTERESE) { client.view.remove(s); ids.delete(id); } }
      else if (d <= SICHT) { client.view.add(s); ids.add(id); }
    }
    for (const id of ids) if (!this.schemata.has(id)) ids.delete(id);
  }
  austritt(sid) { this.sichtbar.delete(sid); }
}
