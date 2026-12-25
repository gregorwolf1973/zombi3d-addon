// Schema (was an die Clients geht) und Laufzeitdaten je Spieler (bleiben auf dem Server).
import { schema, t } from '@colyseus/schema';
import { bewegeSpieler } from '../gemeinsam/bewegung.mjs';
import { DACH_EB } from '../gemeinsam/safedach.mjs';
import { EINGABE_MAX_D, EINGABE_GUTHABEN_MAX, SPIELER_LP, HELDEN } from '../gemeinsam/regeln.mjs';
import { neueWaffen } from '../gemeinsam/waffen.mjs';
import { Zombie } from './zombieschema.mjs';
import { Fahrzeug } from './fahrschema.mjs';
import { Mensch } from './menschschema.mjs';
import { Inventar, bindeMunition } from './inventar.mjs';
import { TRAG_PLAETZE } from '../gemeinsam/gegenstaende.mjs';

// x, z in ganzen Zentimetern, blick in 256 Stufen (siehe gemeinsam/regeln.mjs), seq = letzte verarbeitete Eingabe-Nummer
export const Spieler = schema({
  name: t.string(), figur: t.string(),
  x: t.int32(), z: t.int32(), blick: t.uint8(),
  anim: t.string(),            // stehen | gehen | rennen | schlagen | durchsuchen | aufheben | boden … (siehe ANIMATIONEN)
  seq: t.uint32(),
  lp: t.uint8(),               // Lebenspunkte 0–100
  durst: t.uint8(), hunger: t.uint8(),   // 100 = satt, 0 = leer (server/versorgung.mjs)
  ebene: t.uint8(),            // Geschoss (M4b): 0 = Erdgeschoss/draußen, 1 = Obergeschoss
  hilfe: t.uint8(),            // Wiederbeleben-Fortschritt 0–100 % (nur am Boden)
  rest: t.uint8(),             // Sekunden bis zur Neustart-Frage bzw. (Bots, Vertretungen) bis zum Neustart (nur am Boden)
  frage: t.uint8(),            // am Boden: 0 noch nicht gefragt, 1 „neu starten oder warten?“ offen, 2 wartet (gemeinsam/regeln.mjs FRAGE)
  waffe: t.uint8(),            // aktive Waffe: Index in WAFFEN_ID (0 = Faust, 4/5 = Messer/Schläger)
  flags: t.uint16(),           // Bit 0 = zielt, Bit 1 = lädt nach, Bit 2 = Taschenlampe an (für die Darstellung bei den anderen), Bit 3 = ein Bot vertritt den Spieler … Bit 7/8 = Helm/Weste getragen (10.12., uint16)
  infekt: t.uint16(),          // Ansteckung: Restsekunden bis zur Folge (0 = gesund; Paket D, server/ansteckung.mjs)
  fz: t.uint16(),              // sitzt in Fahrzeug Nr. fz − 1 (0 = zu Fuß; 0.16.0, server/fahren.mjs; uint16 seit 0.37.0: auf der 1,5-km-Karte gibt es über 255 Fahrzeuge)
  abz: t.uint16(),              // 12.12. Ausbildung 3a: Abzeichen Erste Hilfe / Schießen / Lehrsaal gepackt (gemeinsam/lehrsaal.mjs abzPacken)
}, 'Spieler');

export const Zustand = schema({
  takt: t.uint32(),            // Serveruhr in ms (Zeitachse für die Interpolation)
  anzahl: t.uint8(),           // Spielerzahl (die Map ist durch den Sichtfilter nicht vollständig)
  spieler: t.map(Spieler).view(),
  zombies: t.map(Zombie).view(),   // Sichtfilter wie bei den Spielern (SpielRaum.sichtAktualisieren)
  zombieZahl: t.uint16(),          // alle lebenden Zombies (die Map ist gefiltert)
  fahrzeuge: t.map(Fahrzeug),      // nur benutzte Fahrzeuge (server/fahrschema.mjs), Schlüssel = Index in der Autoliste
  kisteX: t.int32(), kisteZ: t.int32(),   // Safehouse-Kiste (cm; seit M3 ein normaler Behälter der Art safekiste)
  menschen: t.map(Mensch).view(),   // Menschen der Stadt (0.32.0, server/menschen.mjs), Sichtfilter wie bei den Zombies
}, 'Zustand');

export const FIGUREN = HELDEN;   // Spielfiguren zur Wahl (gemeinsam/regeln.mjs)

export function sauberName(n, vorgabe) {
  const s = String(n ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);
  return s || vorgabe;
}

// Laufzeitdaten: genaue Position, Warteschlange der Eingaben
export class Lauf {
  constructor(platz, startMagazine = 2, tragePlaetze = TRAG_PLAETZE) {
    this.inv = new Inventar(tragePlaetze); this.w = neueWaffen(startMagazine); bindeMunition(this);   // Munition = Gegenstände im Inventar
    this.st = null; this.tempoF = 1;   // Heldenstärken (server/staerken.mjs)
    this.zielt = 0; this.nehmenT = 0; this.aktion = null; this.lampe = false; this.fz = null; this.versteckt = null; this.anBord = false;   // anBord: im Evakuierungsbus (P3)   // fz: Index des Fahrzeugs, in dem der Spieler sitzt (server/fahren.mjs)
      // aktion: { art: durchsuchen|aufheben|heilen, t, dauer, … } (server/aktionen.mjs)
    Object.assign(this, { x: platz.x, z: platz.z, blick: platz.blick, anim: 'stehen', queue: [], guthaben: 0, letzte: 0,
      ebene: 0, lp: SPIELER_LP, durst: 100, hunger: 100, unten: false, untenSek: 0, frage: 0, hilfe: 0, rest: 0, infekt: 0, infektF: 1, schutzT: 0, klingT: 0, schlagT: 0, helfenT: 0, treffT: 0, aufT: 0, kniet: false, hingelegt: false, lgw: null });   // 0.99.150 lgw: Hinlegen/Aufstehen verschiebt den Standort (gemeinsam/bewegung.mjs)
  }
  // Eingabe [n, dx, dz, s, d, b, z] (z = zielt 0/1, optional; Client sendet Zahlen; hier hart geprüft)
  annehmen(a, jetzt) {
    if (!Array.isArray(a) || a.length < 6) return false;
    const [n, dx, dz, s, d, b] = a.map(Number);
    if (![n, dx, dz, d, b].every(Number.isFinite)) return false;
    this.queue.push({ n: n >>> 0, dx: Math.max(-1, Math.min(1, dx)), dz: Math.max(-1, Math.min(1, dz)), s: s === 2 ? 2 : s === 3 ? 3 : s === 4 ? 4 : s ? 1 : 0, z: a[6] ? 1 : 0, sp: a[7] ? 1 : 0, d: Math.min(Math.max(d, 0), EINGABE_MAX_D), b });
    if (this.queue.length > 60) this.queue.splice(0, this.queue.length - 60);
    this.letzte = jetzt;
    return true;
  }
  // Warteschlange in Echtzeit abarbeiten (dt in s); gibt die zuletzt verarbeitete Nummer zurück (oder -1)
  abarbeiten(dt, kollision, jetzt) {
    this.guthaben = Math.min(EINGABE_GUTHABEN_MAX, this.guthaben + dt);
    let seq = -1;
    while (this.queue.length && this.guthaben + 1e-9 >= this.queue[0].d) {
      const e = this.queue.shift();
      this.guthaben -= e.d; this.zielt = e.z; if (!this.unten && !(this.aufT > 0) && this.fz == null && !this.versteckt && !this.anBord) { const eb0 = this.ebene; bewegeSpieler(this, e, kollision); if (eb0 === DACH_EB && this.ebene !== DACH_EB) this.vomDach = true; } seq = e.n;   // 14.12. über den Dachrand gelaufen (server/raum.mjs sturz)
    }
    if ((!this.queue.length && jetzt - this.letzte > 300) || this.fz != null) this.anim = 'stehen';   // Client schweigt (Tab im Hintergrund): stehenbleiben
    return seq;
  }
}
