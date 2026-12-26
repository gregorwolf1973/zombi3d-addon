// 0.80.0 Feindliche Aufklärungsdrohne mit Artillerie (nur Krieg, Verwaltung „Feindliche Soldaten“ → „Aufklärungsdrohne alle“).
// Eine Starrflügeldrohne der einen Seite fliegt hoch über die Spieler der anderen Seite und kreist dort. Wen sie im Freien sieht, beobachtet sie;
// nach BEOB_S s (liegend langsamer, im Haus, im Nebel und versteckt gar nicht) ruft sie Artillerie: erst ein Einschießen etwas daneben,
// dann eine Feuerwalze auf die zuletzt gesehene Stelle. Man kann sie abschießen (TREFFER Treffer, server/schiessen.mjs).
// Server → Client 'ad': [[nr, x, y, z in cm, Kurs in 1/100 rad, 0 lebt | 1 stürzt]] alle SEND_TAKT s an alle, [] = keine mehr.
import { artillerieAlarm } from './artillerieschutz.mjs';
import { artillerieDarf } from './artillerieregel.mjs';
import { funkSenden } from './funksenden.mjs';
import { spurMerken, spurTreffer } from './drohnenspur.mjs';
import { frontLage, frontQuer, frontPunkt, SEITE } from '../gemeinsam/front.mjs';
import { COUNTDOWN } from '../gemeinsam/funk.mjs';

// 0.90.0 Gregor: „Artillerieschläge nur alle 5 min, und dann die Einschläge dichter aufeinander“ – je Seite ein Schlag in SCHLAG.pause s
// (Aufklärungsdrohne, Geschütze, Beobachtungsdrohne gemeinsam), Streuung und Dauer der Walze dafür kleiner
// 0.91.2 Gregor: „60 Schuss in 3 Salven auf 3 Zielerfassungen erlauben, dann Nachladen 5 min“ – je Seite ein Magazin von `salven` Salven zu `salve` Granaten,
// zwischen zwei Salven mindestens `abstand` s; ist es leer, lädt die Seite `nachladen` s nach. Wirkung je Granate: ART (unten).
// 0.93.0 Gregor: „20 Artilleriegranaten pro Angriff ist zu viel, reduziere es auf 10“ – salve 10 (Walze weiter walzeS s, also 1 Granate je s)
// 0.99.11 Gregor: „Magazin 2 Salven zu 8 Granaten“, „die ersten 3 min keine Artillerie“ (schon s ab Spielbeginn, auch kein Zufallseinschlag: server/einschlag.mjs)
export const SCHLAG = Object.freeze({ salven: 2, salve: 8, abstand: 8, nachladen: 300, walzeS: 8, streu: 8, pause: 300, schon: 180 });
// 0.91.2 Gregor: „Explosion viel größer und stärker, im Umkreis von 20 m lebt nichts mehr, Autos werden zerstört, Panzer schwer beschädigt; besser treffen:
// sind Panzer im Ziel, 50 % auf die Panzer; bei vielen Soldaten mehr Streuung“. Hauswände schützen weiter (Sichtlinie zum Einschlag).
// 0.92.1 Gregor: „Ein Panzer, der bei einem Artillerieeinschlag getroffen wird, explodiert in einem riesigen Feuerball“ – Volltreffer (bis panzerNah m) zerstört,
// jede Zerstörung durch Artillerie meldet 'fzc' mit Art 3 (client/fahrklient.mjs: großer Feuerball und Nachexplosionen der Munition)
// 13.12. Gregor „Wirkung der Artilleriegranate verstärken“ (Bild und Schaden): tödlich bis 25 m (vorher 20), dazu Splitter bis 50 m (Schaden am Rand 25 m: splitter,
// nach außen bis 40 % abnehmend; Deckung schützt wie beim Kern); sichtbar eine Stärke größer (server/einschlag.mjs EINSCHLAG, client/truemmer.mjs).
export const ART = Object.freeze({ radius: 25, splitter: { radius: 50, soldat: 160, spieler: 60 }, staerke: 3, panzerAnteil: 0.5, zielR: 45, gruppe: 3, gruppeStreu: 5, panzerStreu: 1.5,
  auftragM: 33,   // 26.12. m Mindestabstand feindlicher Einschläge zur Mitte eines Fahrzeugs, an dem ein Auftrag hängt (außerhalb von radius)
  ohneWarnung: 52,   // 10.12. Gregor: „Einschläge ganz ohne Warnung sollen immer etwas weiter entfernt einschlagen“ – m Mindestabstand zu jedem Spieler und Bot (13.12. außerhalb der Splitter)
  panzerNah: 4, panzerVoll: 1, festR: 30, panzerRand: [0.5, 0.1] });   // Anteil der Panzerung: Volltreffer bis panzerNah m, dann linear von [0] bis [1] am Rand
// 0.92.1 Gregor: „Beim Artillerieschlag der Feinde gegen uns sollen alle Geschosse dort einschlagen, wo wir uns befunden hatten, als die Drohne den Standort
// gemeldet hat, Umkreis 30 m; vorher noch mal ein Funkspruch ‚Volle Deckung, Granateinschlag!‘“ – Auftrag der Aufklärungsdrohne: fest (nicht nachgerichtet,
// kein Einschießen), alle Granaten gleich verteilt im Kreis festR um die gemeldete Stelle
// 0.99.24 Gregor: „Feinddrohne zu treffen ist zu einfach“ – 7 statt 3 Treffer, Trefferkugel 1,2 statt 1,8 m; nach einem Treffer weicht sie ausweichen s aus
// (dreht die Kreisrichtung um, fliegt schneller und steigt oder sinkt bis ausweichHoch m)
export const AUFKL = Object.freeze({
  hoehe: 65, radius: 45, tempo: 24, kreisTempo: 18, folgen: 5, weit: 260, dauer: 150,   // m über Grund, m Kreis, m/s Anflug, m/s im Kreis, m/s folgt dem Ziel, m Anflug, s über dem Gebiet
  sicht: 130, beob: 18, liegend: 0.4, pause: 35,                                     // m Sicht (waagrecht), s bis zum Feuer, Faktor liegend, s bis zum nächsten Feuerauftrag
  vorlauf: 9, vorlaufFest: [7, 7], einschiessen: 16, walze: 8, walzeS: 10, streu: 18, treffer: 4, botTreffer: 4 / 7, groesse: 1.8, ausweichen: 3, ausweichHoch: 10,   // s bis zum ersten Einschlag, m daneben, Einschläge, s Dauer, m Streuung, Treffer bis Absturz, m Trefferkugel
});
// 0.93.0 Gregor: „Nachdem die Drohne über uns geflogen ist und der Funkspruch ankam, sollen 20–30 s bis zum Einschlag vergehen“ – fester Auftrag:
// Vorlauf vorlaufFest s (zufällig) + 4 s Warten der Walze = erster Einschlag 20–30 s nach „Volle Deckung!“
// 0.99.4 Gregor: „Nach der Ansage ‚Volle Deckung‘ ein Countdown: noch 8 Sekunden, noch 5, 4, 3, 2, 1, Granateinschlag“ – fester Vorlauf 7 s + 4 s = Einschlag
// 11 s nach dem Funk; COUNTDOWN (gemeinsam/funk.mjs) = s vor dem ersten Einschlag, je Zahl 'cd' an die Spieler der beschossenen Seite
const SEND_TAKT = 0.2, cm = v => Math.round(v * 100);
export const GESCHUETZ = Object.freeze({ v: 380, schuss: 6, rohr: { pzh: 3.4, haubitze: 3.0 } });   // m/s Flug, Mündungsfeuer je Auftrag, m Rohrhöhe
// 0.88.0 Soldaten und Bots der anderen Seite schießen auf die Drohne: je Mann und Sekunde Trefferchance p bei 0 m, linear auf 0 bei weit m (Raumabstand); alle zusammen höchstens max
const NACHT_AB = 0.6;   // Dunkelheit (server/tageszeit.mjs dunkel), ab der keine Aufklärungsdrohne fliegt
export const ABWEHR = { weit: 220, p: 0.025, max: 0.15 };

export class AufklaerungSystem {
  constructor(raum, rnd = Math.random) { this.raum = raum; this.rnd = rnd; this.neuStart(); }
  neuStart() { this.liste = []; this.feuer = []; this.nr = 0; this.t = {}; this.sendT = 0; this.leerGesendet = true; this.mag = {}; this.schuesse = []; this.beginn = this.uhr ?? 0; }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  get nacht() { return (this.raum.zeit?.dunkel?.() ?? 0) > NACHT_AB || !!this.raum.zeit?.stuermt?.(); }   // 26.12. im Schneesturm fliegt sie auch nicht
  boden(x, z) { return this.raum.welt.gelaende.terrainAn(x, z); }
  // Spieler, die eine Drohne der Seite `seite` beobachten kann
  ziele(seite) { return [...this.raum.lauf].filter(([, l]) => !l.unten && !l.suUnsichtbar && (l.seite ?? SEITE.BW) !== seite); }
  sichtbar(l) {
    const r = this.raum;
    if (l.versteckt || l.suUnsichtbar || l.anBord || l.fz != null || (l.ebene ?? 0) !== 0 || (r.welt.innen?.hausAn(l.x, l.z) ?? -1) >= 0) return 0;
    if (r.granaten?.nebel?.some(n => Math.hypot(n.x - l.x, n.z - l.z) < 5)) return 0;   // im Nebel
    return l.hingelegt ? AUFKL.liegend : 1;
  }
  // eine Drohne der Seite `seite` losschicken (zum Testen auch von Hand); false = kein Ziel
  starten(seite) {
    const ziele = this.ziele(seite); if (!ziele.length) return false;
    const [sid, l] = ziele[Math.floor(this.rnd() * ziele.length)], f = this.raum.gegner.front, sg = seite === SEITE.BW ? -1 : 1;
    const o = frontPunkt(f, frontLage(f, l) + sg * AUFKL.weit, frontQuer(f, l) + (this.rnd() - 0.5) * 120);
    const d = { nr: ++this.nr, seite, x: o.x, z: o.z, y: this.boden(o.x, o.z) + AUFKL.hoehe, kurs: 0, heim: { x: o.x, z: o.z }, phase: 'anflug', ziel: sid, mitte: { x: l.x, z: l.z }, w: 0, t: 0, beob: new Map(), pauseBis: 0, treffer: 0, faellt: 0, gemeldet: false };
    this.liste.push(d); return d;
  }
  // Magazin der Seite: { rest: Salven, bis: frühestens wieder (s, Uhr) }; leer → nach dem Nachladen wieder voll
  magazin(seite) {
    const m = (this.mag ??= {})[seite] ??= { rest: SCHLAG.salven, bis: -1e9 }, uhr = this.uhr ?? 0;
    if (m.rest <= 0 && uhr >= m.bis) { m.rest = SCHLAG.salven; m.bis = -1e9; }
    return m;
  }
  // s bis die Artillerie der Seite wieder schießen darf (0 = frei)
  frei(seite) { return Math.max(0, this.magazin(seite).bis - (this.uhr ?? 0), this.schonRest()); }
  schonRest() { return Math.max(0, (this.beginn ?? 0) + SCHLAG.schon - (this.uhr ?? 0)); }
  // 0.99.11 (b) Gregor: Geschütze nur auf Ziele, die eine Drohne der Seite sieht – kreisende Aufklärungsdrohne im Umkreis AUFKL.sicht (server/kolonne.mjs aufgeklaert)
  siehtDrohne(seite, x, z) { return !this.nacht && this.liste.some(d => d.seite === seite && d.phase === 'kreisen' && !d.faellt && Math.hypot(d.x - x, d.z - z) < AUFKL.sicht); }
  salvenRest(seite) { return this.magazin(seite).rest; }
  // Feuerauftrag annehmen (true) oder ablehnen, solange die Pause läuft: eine Salve aus dem Magazin
  auftrag(a) {
    // 10.12. Gregor: „Jeder Artillerieangriff von N per Feinddrohne nur 1x, danach fliegt die Drohne weg.“ Gilt auch für Geschütze, die auf Sicht der Drohne schießen
    const melder = a.seite !== SEITE.N ? null : a.drohne ?? this.liste.find(d => d.seite === a.seite && d.phase === 'kreisen' && !d.faellt && Math.hypot(d.x - a.x, d.z - a.z) < AUFKL.sicht);
    if (melder?.geschossen) return false;
    if (this.frei(a.seite) > 0) return false;
    if (!artillerieDarf(this.raum, a.seite, a.x, a.z)) return false;   // nur gegen Überzahl, nie auf eigene Fahrzeuge; sonst kommt ein Schützentrupp (server/artillerieregel.mjs)
    const m = this.magazin(a.seite), uhr = this.uhr ?? 0;
    m.rest--; m.bis = uhr + (m.rest > 0 ? SCHLAG.abstand : SCHLAG.nachladen);
    a.walze = SCHLAG.salve; a.walzeS = SCHLAG.walzeS; a.streu = a.fest ? ART.festR : Math.min(a.streu ?? AUFKL.streu, SCHLAG.streu); a.s = ART.staerke;
    if (melder) { melder.geschossen = true; a.melder = melder; }
    a.gewarnt = !!a.cd?.length;   // nur die Aufklärungsdrohne sagt „Volle Deckung!“ an (mit Countdown)
    this.feuer.push(a); artillerieAlarm(this.raum, a); if (!a.geschuetz) this.abfeuern(a); return true;
  }
  // 0.92.1 Gregor: „Warum schießt die PzH 2000 noch nicht?“ – Feueraufträge der Drohnen (Aufklärung, Beobachtung) feuert sichtbar das nächste eigene
  // Steilfeuergeschütz (Bundeswehr PzH 2000, Seite N 2S19): Turm auf das Ziel, Mündungsfeuer im Takt der Walze, so dass die Granaten zur Walze einschlagen
  abfeuern(a) {
    const r = this.raum, art = a.seite === SEITE.BW ? 'pzh' : 'haubitze', ab = q => Math.hypot(q.x - a.x, q.z - a.z);
    const g = (r.fahr?.liste ?? []).filter(q => q.art === art && !q.platt && q.x < 1e5 && !q.insassen?.length && !q.stuetz).sort((p, q) => ab(p) - ab(q))[0]; if (!g) return null;
    const w = Math.atan2(a.x - g.x, a.z - g.z), flug = ab(g) / GESCHUETZ.v, n = Math.min(a.walze ?? AUFKL.walze, GESCHUETZ.schuss), dauer = a.walzeS ?? AUFKL.walzeS;
    const start = Math.max(0, (a.warte ?? 4) - a.t - flug);
    g.turm = w; g.rohr = 0.9; r.fahr.aktivieren?.(g);
    for (let i = 0; i < n; i++) this.schuesse.push({ t: start + i * dauer / n, g, w, ziel: [a.x, a.z] });
    return g;
  }
  schussTakt(dt) {
    if (!this.schuesse?.length) return;
    const r = this.raum;
    for (const s of this.schuesse) if ((s.t -= dt) <= 0 && !s.g.platt) {
      const { g, w } = s, rohr = GESCHUETZ.rohr[g.art] ?? 3, y0 = this.boden(g.x, g.z), m = [g.x + Math.sin(w) * rohr * 0.5, y0 + rohr, g.z + Math.cos(w) * rohr * 0.5];
      r.broadcast('kn', [g.k, 0, ...m.map(cm), cm(m[0] + Math.sin(w) * 60), cm(m[1] + 80), cm(m[2] + Math.cos(w) * 60), 0]);   // Mündungsfeuer, Granate steigt (wie server/kolonne.mjs)
      r.menschen?.schuss(g.x, g.z, 200);
    }
    this.schuesse = this.schuesse.filter(s => s.t > 0 && !s.g.platt);
  }
  schritt(dt) {
    this.uhr = (this.uhr ?? 0) + dt; this.schussTakt(dt);
    const r = this.raum, alle = r.einst.truppen?.aufklaerung;
    if (!this.krieg) { if (this.liste.length) this.neuStart(); return; }
    const nacht = this.nacht;   // 0.88.0 (Gregor): nachts sieht die Drohne nichts – keine neuen, kreisende fliegen heim
    if (alle > 0) for (const seite of [SEITE.N, SEITE.BW]) {
      if (nacht || (seite === SEITE.N && r.grossangriff?.ruhtN())) continue;   // 0.99.85 Ruhephase
      if (!this.ziele(seite).length || this.liste.some(d => d.seite === seite)) { this.t[seite] = Math.min(this.t[seite] ?? alle * 0.5, alle); continue; }
      if ((this.t[seite] = (this.t[seite] ?? alle * 0.5) - dt) <= 0) { this.t[seite] = alle * (0.8 + this.rnd() * 0.4); this.starten(seite); }
    }
    for (const d of [...this.liste]) { this.fliegen(d, dt); spurMerken(d, d, dt); }
    this.artillerie(dt);
    if ((this.sendT -= dt) <= 0) { this.sendT = SEND_TAKT; this.senden(); }
  }
  fliegen(d, dt) {
    const r = this.raum; d.t += dt;
    if (d.faellt) {   // abgeschossen: trudelt herunter
      d.faellt += dt; d.y -= dt * (8 + d.faellt * 9); d.x += Math.sin(d.kurs) * dt * 12; d.z += Math.cos(d.kurs) * dt * 12; d.kurs += dt * 2.5;
      if (d.y <= this.boden(d.x, d.z) + 0.3) { r.einschlaege?.ausloesen(d.x, this.boden(d.x, d.z) + 0.3, d.z, 1); this.weg(d); }
      return;
    }
    const zielL = r.lauf.get(d.ziel);
    if (d.phase !== 'heim' && (d.t > AUFKL.dauer + 30 || !zielL || zielL.unten || (zielL.seite ?? SEITE.BW) === d.seite)) {
      const neu = this.ziele(d.seite).find(([, q]) => Math.hypot(q.x - d.mitte.x, q.z - d.mitte.z) < 200);   // anderer Spieler in der Nähe
      if (neu && d.t <= AUFKL.dauer + 30) d.ziel = neu[0]; else d.phase = 'heim';
    }
    this.abwehr(d, dt);
    if (d.faellt) return;
    const zl = r.lauf.get(d.ziel);
    if (d.phase === 'anflug' && this.nacht) d.phase = 'heim';
    if (d.phase === 'anflug') {
      d.mitte = { x: zl.x, z: zl.z };
      if (this.zu(d, d.mitte, AUFKL.tempo, dt) < AUFKL.radius) { d.phase = 'kreisen'; d.w = Math.atan2(d.x - d.mitte.x, d.z - d.mitte.z); d.t = 0; }
    } else if (d.phase === 'kreisen') {
      if (d.t > AUFKL.dauer || this.nacht) d.phase = 'heim';
      const sieht = this.beobachten(d, dt);
      if (sieht) { const s = Math.min(1, AUFKL.folgen * dt / Math.max(0.01, Math.hypot(sieht.x - d.mitte.x, sieht.z - d.mitte.z))); d.mitte.x += (sieht.x - d.mitte.x) * s; d.mitte.z += (sieht.z - d.mitte.z) * s; }
      const aus = (d.ausweichT = Math.max(0, (d.ausweichT ?? 0) - dt)) > 0;
      d.w += (d.dreh ?? 1) * AUFKL.kreisTempo * (aus ? 1.6 : 1) / AUFKL.radius * dt;
      const x = d.mitte.x + Math.sin(d.w) * AUFKL.radius, z = d.mitte.z + Math.cos(d.w) * AUFKL.radius;
      d.kurs = Math.atan2(x - d.x, z - d.z); d.x = x; d.z = z; d.y += (this.boden(x, z) + AUFKL.hoehe + (aus ? d.ausweichY ?? 0 : 0) - d.y) * Math.min(1, dt * (aus ? 1.2 : 0.5));
    } else if (this.zu(d, d.heim, AUFKL.tempo, dt) < 5) this.weg(d);
    if (!d.gemeldet && d.phase === 'kreisen' && !this.nacht) { d.gemeldet = true; this.funk(d, '📻 Funk: „Achtung, Feinddrohne über euch! Artillerie droht. Deckung nehmen oder Drohne bekämpfen!“'); }
  }
  // gerade Flugstrecke auf p zu; Rückgabe = Restabstand
  zu(d, p, v, dt) {
    const a = Math.hypot(p.x - d.x, p.z - d.z), s = Math.min(a, v * dt); if (a > 0.01) { d.kurs = Math.atan2(p.x - d.x, p.z - d.z); d.x += Math.sin(d.kurs) * s; d.z += Math.cos(d.kurs) * s; }
    d.y += (this.boden(d.x, d.z) + AUFKL.hoehe - d.y) * Math.min(1, dt * 0.5); return a - s;
  }
  // Spieler unter der Drohne beobachten; nach AUFKL.beob s Feuerauftrag. Rückgabe = der zuletzt gesehene Spieler (dem folgt der Kreis)
  beobachten(d, dt) {
    let best = null;
    for (const [sid, l] of this.ziele(d.seite)) {
      const f = Math.hypot(l.x - d.x, l.z - d.z) < AUFKL.sicht ? this.sichtbar(l) : 0;
      if (!f) { d.beob.set(sid, Math.max(0, (d.beob.get(sid) ?? 0) - dt * 0.25)); continue; }
      const b = (d.beob.get(sid) ?? 0) + dt * f; d.beob.set(sid, b); d.zuletzt = { x: l.x, z: l.z };
      if (!best || b > best.b) best = { sid, l, b };
    }
    if (!best) return null;
    if (best.sid !== d.ziel && best.b > (d.beob.get(d.ziel) ?? 0)) d.ziel = best.sid;
    if (best.b >= AUFKL.beob && d.t >= d.pauseBis && !this.frei(d.seite)) {
      d.pauseBis = d.t + AUFKL.pause; d.beob.clear();
      if (this.auftrag({ drohne: d, seite: d.seite, x: best.l.x, z: best.l.z, t: -(AUFKL.vorlaufFest[0] + this.rnd() * (AUFKL.vorlaufFest[1] - AUFKL.vorlaufFest[0])), n: 0, fest: true, ohneEinschiessen: true, cd: [...COUNTDOWN] })) this.funk(d, '📻 Funk: „Volle Deckung! Granateinschlag!“');
    }
    return best.l;
  }
  // Feuerauftrag: Einschießen (daneben), 4 s später die Walze auf die Stelle, wo die Drohne das Ziel zuletzt sah
  // 0.88.0 auch Feueraufträge der Geschütze (server/kolonne.mjs artillerie) und der Beobachtungsdrohne: ohneEinschiessen, walze/walzeS/streu/s je Auftrag
  artillerie(dt) {
    const E = this.raum.einschlaege; if (!E) return;
    for (const a of [...this.feuer]) {
      const vor = a.t; a.t += dt;
      const warte = a.warte ?? 4, n = a.walze ?? AUFKL.walze, dauer = a.walzeS ?? AUFKL.walzeS, streu = a.streu ?? AUFKL.streu;
      if (vor < 0 && a.t >= 0 && !a.ohneEinschiessen) {
        const w = this.rnd() * Math.PI * 2, x = a.x + Math.sin(w) * AUFKL.einschiessen, z = a.z + Math.cos(w) * AUFKL.einschiessen;
        this.knall(x, z, 2, a.seite, a.gewarnt);
      }
      while (a.cd?.length && a.t >= warte - a.cd[0]) this.zaehlen(a.seite, a.cd.shift());
      if (a.t < warte) continue;
      if (a.n === 0 && !a.fest && a.drohne?.zuletzt && !a.drohne.faellt && this.liste.includes(a.drohne)) { a.x = a.drohne.zuletzt.x; a.z = a.drohne.zuletzt.z; }   // nachgerichtet
      while (a.n < n && a.t - warte >= a.n * dauer / n) {
        const [x, z] = this.zielpunkt(a, streu);
        this.knall(x, z, a.s ?? (this.rnd() < 0.3 ? 2 : 1), a.seite, a.gewarnt); a.n++;
      }
      if (a.n >= n) {
        this.feuer.splice(this.feuer.indexOf(a), 1);
        if (a.melder && !a.melder.faellt) a.melder.phase = 'heim';   // Angriff vorbei: die Feinddrohne fliegt weg
      }
    }
  }
  // 0.91.2 Wohin fällt die nächste Granate? Panzer der anderen Seite im Ziel: jede zweite auf einen davon; viele Leute: über die Gruppe verteilt; sonst um den Zielpunkt
  zielpunkt(a, streu) {
    const r = this.raum, R = ART.zielR, nah = o => Math.hypot(o.x - a.x, o.z - a.z) < R, rnd = this.rnd, um = (o, s) => { const w = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * s; return [o.x + Math.sin(w) * rr, o.z + Math.cos(w) * rr]; };
    if (a.fest) return um(a, ART.festR);
    if (a.seite) {
      const panzer = (r.kriegswaffen?.fahrzeuge() ?? []).filter(({ g, f }) => r.kriegswaffen.istPanzer(f) && !g?.platt && !f.zerstoert && r.kriegswaffen.seiteVon(g, f) !== a.seite && nah(f));
      if (panzer.length && rnd() < ART.panzerAnteil) return um(panzer[Math.floor(rnd() * panzer.length)].f, ART.panzerStreu);
      const leute = [...[...r.zombies.liste.values()].filter(z => z.soldat && !z.tot && z.seite !== a.seite && nah(z)), ...[...r.lauf.values()].filter(l => !l.unten && (l.seite ?? SEITE.BW) !== a.seite && nah(l))];
      if (leute.length >= ART.gruppe) return um(leute[Math.floor(rnd() * leute.length)], ART.gruppeStreu);
    }
    return um(a, streu);
  }
  // Ohne Warnung: vom nächsten Spieler weg, bis alle mindestens ART.ohneWarnung m entfernt sind; null = dazwischen ist kein Platz
  abstandWahren(x, z) {
    const leute = [...(this.raum.lauf?.values() ?? [])], min = ART.ohneWarnung;
    for (let i = 0; i < 12; i++) {
      let o = null, od = min - 0.01; for (const l of leute) { const d = Math.hypot(l.x - x, l.z - z); if (d < od) { od = d; o = l; } }
      if (!o) return [x, z];
      const w = od > 0.1 ? Math.atan2(x - o.x, z - o.z) : this.rnd() * Math.PI * 2; x = o.x + Math.sin(w) * min; z = o.z + Math.cos(w) * min;
    }
    return null;
  }
  // 26.12. Prüflauf der Aufträge: die Artillerie zerstörte Leopard, Konvoi und Haubitze ohne jede Gegenwehr. Feindliche Granaten schlagen jetzt mindestens ART.auftragM m neben
  // solchen Fahrzeugen ein (nach außen verschoben, der Beschuss bleibt); null = dazwischen ist kein Platz. Wer in einen Einschlag hineinfährt, verliert das Fahrzeug wie bisher
  auftragSchonen(x, z) {
    const F = this.raum.aufgaben?.schutzFahrzeuge?.() ?? [], min = ART.auftragM; if (!F.length) return [x, z];
    for (let i = 0; i < 12; i++) {
      let o = null, od = min - 0.01; for (const g of F) { const d = Math.hypot(g.x - x, g.z - z); if (d < od) { od = d; o = g; } }
      if (!o) return [x, z];
      const w = od > 0.1 ? Math.atan2(x - o.x, z - o.z) + (this.rnd() - 0.5) * 0.5 : this.rnd() * Math.PI * 2, m = min + this.rnd() * 5; x = o.x + Math.sin(w) * m; z = o.z + Math.cos(w) * m;
    }
    return null;
  }
  knall(x, z, s, seite, gewarnt = false) {
    if (seite !== SEITE.BW) { const p = this.auftragSchonen(x, z); if (!p) return; [x, z] = p; }
    if (!gewarnt) { const p = this.abstandWahren(x, z); if (!p) return; [x, z] = p; }
    const r = this.raum, k = r.welt.kollision; if (k.grenze && !k.grenze.innen(x, z)) return;
    const haus = (r.welt.innen?.hausAn(x, z) ?? -1) >= 0, y = this.boden(x, z) + (haus ? 1.4 : 0.2);
    r.einschlaege.ausloesen(x, y, z, Math.min(3, s + 1)); void seite;   // Granaten unterscheiden keine Seite; 13.12. eine Stärke größer
    r.einschlaege.sprengen(x, z, { radius: ART.radius, soldat: 1e4, spieler: 1e4, splitter: ART.splitter }, null, seite === 'bw' ? 'Artillerie (BW-Panzerhaubitze)' : 'Artillerie (feindlich)');   // im Umkreis von 20 m überlebt niemand ohne Deckung
    r.kriegswaffen?.artillerieTreffer(x, z);
    r.zerst?.hallen?.artillerie(x, z, s);   // 0.99.152 Paket F: Dach- und Wandlöcher in Hallen (server/hallenschaden.mjs)
  }
  // Schuss eines Spielers (server/schiessen.mjs): Strahl o + t·d; 0 = vorbei, 1 = getroffen, 2 = abgeschossen
  beschuss(l, o, d, reichweite) {
    let aus = 0;
    for (const q of this.liste) {
      if (q.faellt || q.seite === (l.seite ?? SEITE.BW)) continue;
      if (!spurTreffer(q, q, o, d, reichweite * 1.5, AUFKL.groesse)) continue;   // 23.12. auch dort, wo der Schütze sie noch sieht
      aus = Math.max(aus, 1);
      if (!(q.ausweichT > 0)) { q.ausweichT = AUFKL.ausweichen; q.dreh = -(q.dreh ?? 1); q.ausweichY = (this.rnd() < 0.5 ? -1 : 1) * AUFKL.ausweichHoch * (0.5 + this.rnd() * 0.5); }   // 0.99.24 ausweichen
      if (++q.treffer >= AUFKL.treffer) { q.faellt = 0.01; q.phase = 'faellt'; aus = 2; this.funk(q, '📻 Funk: „Feinddrohne vernichtet. Ende.“'); }
    }
    return aus;
  }
  abwehr(d, dt) {
    const r = this.raum, k = r.welt.kollision, g = r.welt.gelaende, boden = (x, z) => g.terrainAn(x, z), kand = [];
    const pruefe = (q, soldat) => { const auge = g.hoeheAn(q.x, q.z, q.ebene ?? 0) + 1.55, w = Math.hypot(q.x - d.x, auge - d.y, q.z - d.z); if (w < ABWEHR.weit) kand.push({ q, soldat, auge, p: ABWEHR.p * (1 - w / ABWEHR.weit) }); };
    for (const z of r.zombies.liste.values()) if (z.soldat && !z.tot && z.seite !== d.seite) pruefe(z, true);
    for (const l of r.lauf.values()) if (l.bot && !l.unten && l.fz == null && (l.seite ?? SEITE.BW) !== d.seite) pruefe(l, false);
    if (!kand.length) return;
    const f = Math.min(1, ABWEHR.max / kand.reduce((s, c) => s + c.p, 0));
    for (const c of kand) {
      if (this.rnd() >= c.p * f * dt || !k.durchsicht({ x: c.q.x, y: c.auge, z: c.q.z }, { x: d.x, y: d.y, z: d.z }, boden)) continue;
      if (c.soldat) r.zombies.schuesse.push([Number(c.q.id), cm(d.x), cm(d.z), 0]);
      if ((d.treffer += AUFKL.botTreffer) >= AUFKL.treffer - 1e-6) { d.faellt = 0.01; d.phase = 'faellt'; this.funk(d, '📻 Funk: „Feinddrohne abgeschossen. Ende.“'); return; }
    }
  }
  weg(d) { this.liste.splice(this.liste.indexOf(d), 1); }
  zaehlen(seite, k) { for (const c of this.raum.clients ?? []) if ((this.raum.lauf.get(c.sessionId)?.seite ?? SEITE.BW) !== seite) c.send('cd', k); }
  funk(d, text) { for (const c of this.raum.clients ?? []) if ((this.raum.lauf.get(c.sessionId)?.seite ?? SEITE.BW) !== d.seite) funkSenden(c, text, d, null, this.raum); }   // 0.99.23 mit Ort (Funkfilter)
  senden() {
    if (!this.liste.length && this.leerGesendet) return;
    this.leerGesendet = !this.liste.length;
    this.raum.broadcast('ad', this.liste.map(d => [d.nr, cm(d.x), cm(d.y), cm(d.z), Math.round(d.kurs * 100), d.faellt ? 1 : 0]));
  }
}
