// Schießstand (11.12., Gregor: „Shooting range für den Anmeldebildschirm“): eigener Raum 'schiessstand' neben dem Spiel, dieselbe SpielRaum-Klasse mit dem
// Schalter `stand`, aber eine eigene Kopie der Welt (SpielRaum.standWelt, beim Serverstart geladen): Löcher, gefällte Bäume und Wracks im Stand bleiben dort
// und verschwinden, wenn der Raum zugeht. Alle Spieler teilen sich einen Stand; er läuft in der eingestellten Spielart (Zombies oder Krieg).
// Platz (Gregor 11.12.: „aus großer Entfernung, 400 m“): Wiese westlich der B11 bei Pkt 0210, Schussbahn nach Norden. Mit Baumkronen gerechnet hat die Karte
// nirgends 400 m freie Sicht (Prüfung: zombi3d-quellen/schiessstand/); hier stehen nur Bäume im Weg – die werden in der Stand-Welt gefällt (nach außen).
// Zielpanzer (standZiel): 100–400 m auf der Bahn, stehend frontal/seitlich, querfahrend (Oval) oder anrollend; bemannt über server/kolonne.mjs,
// schießen zurück (schaltbar), sehen und schießen im Stand bis STAND_SICHT. Abgeschaltet: Kolonnen, Artillerie, Aufträge, Menschen, Verkehr, Bots, Nachschub an Zombies und
// Trupps; nichts wird gespeichert (Spielstand, Punkte, Erfahrung, Weltstand). Feinde und Fahrzeuge ruft jeder selbst über das Stand-Menü (Teilmenge des
// Testmenüs, STAND_BEFEHLE in server/superuser.mjs); die Waffenkiste am Start ist unerschöpflich.
import { paradeBeitritt, paradeSchritt } from './parade.mjs';
import { WAFFEN, MUNITIONSARTEN } from '../gemeinsam/waffen.mjs';
import { GEGENSTAENDE, GEFECHT_OHNE, munitionsItem, stapelMax } from '../gemeinsam/gegenstaende.mjs';
import { pktText } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { SU_WAFFEN } from './superuser.mjs';
import { bahnVon } from './strassennetz.mjs';
import { BORD } from './kolonne.mjs';
import { ZIELARTEN, zielSeite, FAHRNAME, FAHRZEUGE, wrackWeich } from '../gemeinsam/fahrzeuge.mjs';
import { WEG } from '../gemeinsam/postenpanzer.mjs';
import { grabenAbstand } from '../gemeinsam/graben.mjs';
import { standBuehne, buehneEinbauen, PODEST, PODEST_FAECHER, HUEGEL, KISTE } from '../gemeinsam/standbuehne.mjs';
import { seiteGetroffen } from './kriegswaffen.mjs';
import { abstandZurHuelle } from './fahren.mjs';
import { WANNE } from '../gemeinsam/hindernisse.mjs';
import { ehAufstellung } from '../gemeinsam/erstehilfe.mjs';
import { sanTeile, sanHindernisse } from '../gemeinsam/sanitaet.mjs';
import { ErsteHilfeSystem } from './erstehilfe.mjs';
import { SchiesslehrerSystem } from './schiesslehrer.mjs';
import { lsAufstellung } from '../gemeinsam/lehrsaal.mjs';
import { LehrsaalSystem } from './lehrsaal.mjs';
import { AbcSystem } from './abc.mjs';
import { DummySystem } from './dummies.mjs';
import { GkSystem } from './grabenkampf.mjs';                                      // 12.12. Grabenkampf-Ausbildung am Übungsgraben                                      // 12.12. Paket 0: Schuss- und Sprengdummys
import { dummyAufstellung } from '../gemeinsam/dummy.mjs';
import { StationSystem } from './stationen.mjs';                                  // Paket 1+2: Sprengplatz, Handgranatenwurf
import { spAufstellung, wandEinbauen } from '../gemeinsam/stationen.mjs';
import { dpAufstellung, stationenFrei } from '../gemeinsam/drohnenplatz.mjs';
import { uhAufstellung, uhEinbauen } from '../gemeinsam/uebungshaus.mjs';
import { PzaSystem } from './panzerabwehr.mjs';
import { slAufstellung, scheibenAufstellung, scheibeSockel, postenAufstellung, SL, aufBahn, bahnQ, ohneStumpf } from '../gemeinsam/schiesslehrer.mjs';

export const STAND_RADIUS = 500;                         // m um die Mitte; wer weiter weg ist, steht wieder am Start
export const STAND_GRENZE = { soldaten: 30, zombies: 60, ziele: 4 };   // höchstens gleichzeitig (Last auf dem Server)
export const STAND_ORT = { x: -710, z: 260, bahn: 202.5 };   // Pkt 0210; bahn: Schussrichtung in Grad (Richtung (sin, cos), wie Fahrzeuge)
export const KISTE_FREI = 4;   // m um die Kiste: Abgelegtes geht zurück in die Kiste
export const STAND_BAHN = { laenge: 430, halb: 7.5, rand: 4 };   // freigeschnittener Fächer: Länge m, halber Winkel °, Zuschlag m an der Spitze
export const STAND_SICHT = 450;                          // m: so weit sehen und schießen die Zielpanzer im Stand (sonst KOLONNE.sicht 240)
export const STAND_ABSTAENDE = [100, 200, 300, 400];
export const STAND_HALTUNGEN = ['frontal', 'seitlich', 'quer', 'anfahrt'];
const QUER_TEMPO = 7, ANFAHRT_TEMPO = 6, ANFAHRT_HALT = 50;   // m/s (≈ 25 km/h), m/s, m vor dem Schützen
const AUS = () => {};
// Systeme, die im Stand nicht rechnen (ihr Takt wird stillgelegt; was sie beim Anlegen aufgestellt haben, bleibt stehen, liegt aber außerhalb des Stands)
const STILL = ['militaer', 'evak', 'bogen', 'aufgaben', 'einsatz', 'quiz', 'geheim', 'barrikaden', 'kriegsschaden', 'einschlaege', 'leucht', 'sanitaet', 'stuetzpunkt',
  'hinterland', 'aufklaerung', 'kolonnen', 'bereitstellung', 'feindhaeuser', 'auflauern', 'hochdach', 'grossangriff', 'vorruecken', 'haeuserkampf', 'fahrzeugwache', 'streifen', 'stellungen',
  'bergung', 'grosshallen', 'menschen'];

// Die Kopie der Welt für den Stand umstellen (einmal nach dem Laden): Startplätze am Südende der Wiese mit Blick die Bahn hinauf, Waffenkiste daneben
// (raum.kistePlatz nimmt 3 m neben dem ersten Startplatz), welt.standMitte für die Grenze, welt.standBahn (Richtung) und welt.standBaeume (zu fällen: [Index, Fallrichtung]).
export function standWeltVorbereiten(welt) {
  const k = welt.kollision, inn = welt.innen, frei = (x, z) => !k.blockiert(x, z, 0.8) && (inn?.hausAn(x, z) ?? -1) < 0;
  let m = null;
  for (let r = 0; r <= 30 && !m; r += 3) for (let i = 0; i < (r ? 16 : 1); i++) { const w = i / 16 * Math.PI * 2, x = STAND_ORT.x + Math.sin(w) * r, z = STAND_ORT.z + Math.cos(w) * r; if (frei(x, z)) { m = { x, z }; break; } }
  m ??= { x: STAND_ORT.x, z: STAND_ORT.z };
  const b = STAND_ORT.bahn * Math.PI / 180, ux = Math.sin(b), uz = Math.cos(b), blick = b, start = [];   // Figur blickt (sin, cos) – die Kamera (yaw = blick + π) −(sin, cos): die Bahn hinauf
  for (let i = 0; start.length < 10 && i < 60; i++) {   // nebeneinander quer zur Bahn, eine Reihe dahinter
    const quer = ((i % 10) - 4.5) * 1.6, zur = -Math.floor(i / 10) * 1.8, x = m.x + uz * quer + ux * zur, z = m.z - ux * quer + uz * zur;
    if (frei(x, z)) start.push({ x, z, blick });
  }
  const tan = Math.tan(STAND_BAHN.halb * Math.PI / 180), faellen = [];
  for (let i = 0; i < k.baeume.length; i++) {
    const [bx, bz, h] = k.baeume[i], dx = bx - m.x, dz = bz - m.z, ent = dx * ux + dz * uz, quer = dx * uz - dz * ux, krone = Math.max(2.5, 0.3 * (h ?? 8));
    const e2 = ent - PODEST.vorn, q2 = quer - PODEST_FAECHER.q;   // zweiter Fächer vor den Podesten (gemeinsam/standbuehne.mjs)
    const imFaecher = (ent >= 3 && ent <= STAND_BAHN.laenge && Math.abs(quer) <= STAND_BAHN.rand + ent * tan + krone)
      || (e2 >= 0.3 && e2 <= STAND_BAHN.laenge && Math.abs(q2) <= PODEST_FAECHER.rand + e2 * tan + krone)
      || grabenAbstand(ent, quer) < 3.5;   // 12.12. Übungsgraben (gemeinsam/graben.mjs)
    if (!imFaecher && !stationenFrei(m, ux, uz, bx, bz)) continue;   // Paket 1+2: auch das Gelände des Spreng- und Wurfplatzes
    faellen.push([i, Math.atan2(uz * Math.sign(quer || 1), -ux * Math.sign(quer || 1))]);   // quer zur Bahn nach außen (Richtung (sin w, cos w) wie Einschläge)
  }
  k.setzeBuesche(k.buesche.filter(q => !aufBahn(m, ux, uz, q.x, q.z) && !stationenFrei(m, ux, uz, q.x, q.z)));   // 12.12. keine Büsche auf der Bahn (wie client/spiel.mjs: auch nicht gezeichnet)
  welt.start = start.length ? start : [{ ...m, blick }]; welt.kiste = [m.x + ux * KISTE.e + uz * KISTE.q, m.z + uz * KISTE.e - ux * KISTE.q]; welt.standMitte = m;   /* 12.12. Waffenkiste oben auf dem Schützenhügel */ welt.standBahn = { x: m.x, z: m.z, ux, uz, w: b }; welt.standBaeume = faellen;
  buehneEinbauen(welt.gelaende, k, standBuehne(m, ux, uz, (x, z) => welt.gelaende.terrainAn(x, z)));   // Podeste 1, 2, 3 m
  // Ausbildung Schritt 2: Station Erste Hilfe links hinter der Startreihe (gemeinsam/erstehilfe.mjs) – Tafel, drei Übungspuppen, Unimog und Feldbetten
  welt.standEh = ehAufstellung(m, ux, uz, (x, z, r) => !k.blockiert(x, z, r) && (inn?.hausAn(x, z) ?? -1) < 0 && !(welt.gelaende.buehne?.y(x, z) > -Infinity), sanTeile, FAHRZEUGE.unimog.l);
  // Ausbildung 3d: Station Schießlehrer rechts hinter der Startreihe (Tafel, Sandsäcke, Busch, Nahscheibe 25 m) und Klappscheiben auf 100–400 m (gemeinsam/schiesslehrer.mjs)
  welt.standSl = slAufstellung(m, ux, uz, (x, z, r) => !k.blockiert(x, z, r) && (inn?.hausAn(x, z) ?? -1) < 0 && !(welt.gelaende.buehne?.y(x, z) > -Infinity));
  welt.standLs = lsAufstellung(m, ux, uz, (x, z, r) => !k.blockiert(x, z, r) && (inn?.hausAn(x, z) ?? -1) < 0 && !(welt.gelaende.buehne?.y(x, z) > -Infinity));   // 3a Lehrsaal
  welt.standScheiben = scheibenAufstellung(m, ux, uz);
  { const hg = welt.gelaende.buehne?.huegel; if (hg) for (const s of welt.standScheiben) { const q = bahnQ(s.bahn), auge = { x: m.x + ux * HUEGEL.e + uz * q, z: m.z + uz * HUEGEL.e - ux * q, y: hg.oben + HUEGEL.auge }; s.sockel = scheibeSockel(s, auge, (x, z) => welt.gelaende.terrainAn(x, z)); } }   // 12.12. vom eigenen Liegeplatz auf dem Schützenhügel aus sichtbar
  welt.standPosten = welt.standSl ? postenAufstellung(welt.standSl, ux, uz, (x, z, r) => !k.blockiert(x, z, r) && (inn?.hausAn(x, z) ?? -1) < 0 && Math.hypot(x - m.x, z - m.z) < STAND_RADIUS - 20, (x, z) => welt.boden?.bei(x, z) ?? 'gras', (x, z) => (inn?.hausAn(x, z) ?? -1) >= 0) : null;   // Prüfung: Beobachtungsposten
  // 12.12. Paket 0–2: Dummyreihe links vor der Startreihe; Spreng- und Wurfplatz links hinter ihr (gemeinsam/dummy.mjs, gemeinsam/stationen.mjs)
  { const frei = (x, z, r) => !k.blockiert(x, z, r) && (inn?.hausAn(x, z) ?? -1) < 0 && !(welt.gelaende.buehne?.y(x, z) > -Infinity);
    welt.standDummies = dummyAufstellung(m, ux, uz, frei); welt.standSp = spAufstellung(m, ux, uz, frei); wandEinbauen(k, welt.standSp); welt.standDp = dpAufstellung(m, ux, uz);
    welt.standUh = uhAufstellung(m, ux, uz, (x, z) => welt.gelaende.terrainAn(x, z)); uhEinbauen(k, welt.standUh); }   // Paket 4: Übungshaus (Häuserkampf)
  if (welt.standSl) welt.standScheiben.push({ id: welt.standScheiben.length, ab: SL.nahScheibe, nah: true, x: welt.standSl.nah.x, z: welt.standSl.nah.z, w: Math.atan2(-ux, -uz) });
  return m;
}

// Inhalt der unerschöpflichen Waffenkiste: jede Waffe des Testmenüs mit vollem Magazin, Wurfwaffen, Westen, Helm, je ein Stapel Munition, Heilung
export function standInhalt(spielart) {
  const aus = [];
  for (const id of SU_WAFFEN) {
    const g = GEGENSTAENDE[id]; if (!g || (spielart === 'gefecht' && GEFECHT_OHNE.has(id))) continue;   // schalldaempfer ist kein Gegenstand
    if (WAFFEN[id] && g.typ === 'waffe') aus.push({ id, n: 1, mag: WAFFEN[id].magazin });
    else if (g.typ === 'weste' || g.typ === 'helm') aus.push({ id, n: 1, mag: 100 });
    else aus.push({ id, n: g.typ === 'wurf' ? Math.min(4, stapelMax(id)) : 1 });
  }
  for (const art of MUNITIONSARTEN) { const id = munitionsItem(art); if (GEGENSTAENDE[id]) aus.push({ id, n: stapelMax(id) }); }
  for (const [id, n] of [['medikit', 3], ['verband', 5]]) if (GEGENSTAENDE[id]) aus.push({ id, n: Math.min(n, stapelMax(id)) });
  return aus;
}

// im Raum (SpielRaum.onCreate, nach dem Anlegen aller Systeme, vor dem Aufstellen von Menschen und Verkehr)
export function standEinrichten(raum) {
  for (const n of STILL) if (raum[n]) raum[n].schritt = AUS;
  raum.aufgaben.ausgabe = () => [];                                          // kein Aufgabenfeld (Drei-Tage-Bogen, Aufträge)
  raum.menschen.neuStart = AUS; raum.verkehr.neuStart = AUS;                   // keine Passanten und kein Zivilverkehr
  raum.zombies.nachschub = AUS; raum.zombies.hordenSchritt = AUS;              // Zombies nur auf Wunsch (Befehl horde/boss)
  const G = raum.gegner, gNeu = G.neuStart.bind(G);
  G.besatzung = AUS; G.neuStart = () => { gNeu(); G.t = Infinity; }; G.t = Infinity;   // keine Trupps von selbst; gerufene Trupps führt G.schritt weiter
  raum.bots.anpassen = AUS; raum.bots.austritt = () => false;                  // keine Mitspieler-Bots, keine Vertretung nach Verbindungsabbruch
  raum.punkte.sichern = AUS; raum.erfahrung.gib = AUS;                         // keine Bestenliste, kein Aufleveln
  raum.verwerfen = true;                                                       // kein Weltstand (server/weltstand.mjs)
  { const kol = raum.welt.kollision, B = raum.welt.standBahn, M = raum.welt.standMitte; if (B && M) kol.stumpfFrei = (x, z) => ohneStumpf(M, B.ux, B.uz, x, z) || stationenFrei(M, B.ux, B.uz, x, z); }   // 13.12. Gregor: keine Baumstümpfe auf der Bahn (client/spiel.mjs ebenso)
  for (const [k, w] of raum.welt.standBaeume ?? []) raum.zerst.baumFaellen(k, w, false);   // Schussbahn frei (wer beitritt, bekommt sie liegend: zerst.beitritt)
  { const kol = raum.welt.kollision, B = raum.welt.standBahn, M = raum.welt.standMitte;   // 12.12. Gregor: Stamm lag vor der 100-m-Scheibe – Stämme auf der Bahn platt und ohne Hindernis
    for (const q of [...kol.staemme]) { let drin = false; const L = kol.baeume[q.k]?.[2] ?? q.L; for (let t = 0; t <= L && !drin; t += 1.5) { const x = q.x0 + q.ux * t, z = q.z0 + q.uz * t; drin = aufBahn(M, B.ux, B.uz, x, z) || stationenFrei(M, B.ux, B.uz, x, z); } if (drin) { raum.zerst.platt.add(q.k); kol.stammWeg(q.k); } } }   // ganze Baumhöhe wie client/pflanzen.mjs kippen
  raum.kolonnen.sichtM = STAND_SICHT; raum.standZiele = []; raum.standFeuer = true; raum.standWind = STAND_WIND; raum.nebelWind = () => standWindVektor(raum); trefferEinrichten(raum);
  if (raum.einschlaege) raum.einschlaege.vergessen = true;   // 12.12. Gregor: beim Üben bleiben keine Krater liegen (client/truemmer.mjs UEBUNG_S)
  // Station Erste Hilfe: Übungen (server/erstehilfe.mjs) und die Sanitätsstelle an ihrem festen Platz statt an der Straße (server/sanitaet.mjs; heilt hier nicht)
  raum.eh = new ErsteHilfeSystem(raum, raum.constructor.ausbildung);
  raum.sl = new SchiesslehrerSystem(raum, raum.constructor.ausbildung); raum.ls = new LehrsaalSystem(raum, raum.constructor.ausbildung); raum.abc = new AbcSystem(raum, raum.constructor.ausbildung); raum.pza = new PzaSystem(raum, raum.constructor.ausbildung);
  raum.dummies = new DummySystem(raum); raum.st = new StationSystem(raum, raum.constructor.ausbildung); raum.gk = new GkSystem(raum, raum.constructor.ausbildung);   // 12.12. Grabenkampf (nach Dummys und Stationen: umhüllt deren Treffer)   // Paket 0–2 (nach trefferEinrichten: umhüllt standSchuss)   // 4a ABC-Abwehr bei Brandl   // 3a Lehrsaal
  raum.standWindMelden = () => raum.broadcast('stand', standNachricht(raum));   // 3d Schießlehrer
  const S = raum.sanitaet;
  if (S) { S.aufbauen = () => { S.platz = raum.welt.standEh?.san ?? null; raum.welt.kollision.setzeSan?.(sanHindernisse(S.platz)); raum.broadcast?.('san', S.nachricht()); }; S.platz = undefined; }
  raum.zeit.wetterLage?.('klar'); raum.zeit.stellen?.(12);                     // klare Sicht, Mittag (im Menü änderbar)
  // unerschöpfliche Waffenkiste: nach jedem Nehmen/Hineinlegen wieder voll
  const B = raum.behaelter, kiste = B.liste.get('safe');
  if (kiste) {
    const voll = () => { kiste.inhalt = standInhalt(raum.einst.spielart); kiste.eigen = false; kiste.t = 0; };
    voll();
    for (const art of ['nehmen', 'legen']) {
      const alt = B[art].bind(B);
      B[art] = (sid, id, ...rest) => { const ok = alt(sid, id, ...rest); if (id === kiste.id) { voll(); B.fundSenden(sid, kiste, art === 'legen'); B.melde(kiste); } return ok; };
    }
  }
  // 11.12. Gregor: „Sobald Inventar neben der Kiste liegt, kann ich nichts mehr aus der Kiste nehmen“ (E hebt zuerst Bodengegenstände auf, client/spiel.mjs):
  // was im Umkreis KISTE_FREI abgelegt wird, kommt zurück in die (unerschöpfliche) Kiste statt auf den Boden
  const bo = raum.boden;
  if (bo) {
    const lege = bo.legeHin.bind(bo), anKiste = (x, z, e) => !e && raum.kiste && Math.hypot(x - raum.kiste.x, z - raum.kiste.z) < KISTE_FREI;
    bo.legeHin = (item, x, z, e = 0) => (anKiste(x, z, e) ? { id: 0, item: { ...item }, x, z, e } : lege(item, x, z, e));
    for (const b of [...bo.liste.values()]) if (anKiste(b.x, b.z, b.e)) bo.entferne(b.id);
  }
}

// 14.12. Gregor: „auf dem Schießstand soll die Munition nie ausgehen“ – OK im Fenster „Munition aus – Nachladen“ (client/standmunition.mjs) füllt jede
// getragene Waffe: Magazin voll, Vorrat mindestens vier Magazine (Inventar-Platzgrenze gilt, server/inventar.mjs). Nicht in der Panzerabwehr-Übung (Schuss abgezählt).
export function standMunition(raum, sid) {
  const l = raum.lauf.get(sid); if (!raum.stand || !l?.w || l.unten || raum.pza?.u.get(sid)?.phase === 'drill') return false;
  for (const p of l.w.plaetze.flatMap(q => (q?.werfer ? [q, q.werfer] : [q]))) {
    const wd = p && WAFFEN[p.art]; if (!wd) continue;
    p.mag = wd.magazin;
    if (MUNITIONSARTEN.includes(wd.munition)) l.w.munition[wd.munition] = Math.max(l.w.munition[wd.munition] ?? 0, wd.magazin * 4);
  }
  l.w.nachladenT = 0; l.w.aenderung = true;
  return true;
}

// ---- 11.12. Gregor: „Entfernung, Treffer oder wie weit daneben sollen angezeigt werden“ – nach jedem Schuss eine Tafel für den Schützen ('standTreffer'):
// Ziel ist der Zielpanzer, der der Schusslinie am nächsten ist. Gewehre: der Strahl (server/schiessen.mjs ruft raum.standSchuss), Raketen: der Einschlag
// (kriegswaffen.einschlag und panzerTreffer werden hier umhüllt). „daneben“ zählt ab der Hülle, nicht ab der Mitte.
const SEITE_TEXT = { vorn: 'vorn', seite: 'Seite', hinten: 'Heck', oben: 'oben' };
const komma = v => v.toFixed(1).replace('.', ',');
function trefferEinrichten(raum) {
  raum.standSchuss = (id, o, d, r, wd, flug) => {
    const s = raum.sl?.schuss(id, o, r, flug); if (s) { raum.clientSenden(id, 'standTreffer', s); return; }   // 3d Klappscheiben zuerst
    const end = r.punkt ?? o.map((c, i) => c + d[i] * wd.reichweite * Math.min(1, r.t ?? 1));
    standMelden(raum, id, o, d, end, r.art === 'auto' ? 'auto' : r.art, null, wd.reichweite);
  };
  const kw = raum.kriegswaffen; if (!kw) return;
  const einschlag = kw.einschlag.bind(kw), panzer = kw.panzerTreffer.bind(kw);
  let letzter = null;
  kw.panzerTreffer = (t, ...rest) => {
    if (raum.pza?.istUebungsziel(t.f) || raum.pza?.istUebungsziel(t.g)) { const e = { seite: seiteGetroffen(t.f.w, rest[1]?.[0] ?? 0, rest[1]?.[2] ?? 1), anteil: 1, zerstoert: false }; letzter = { f: t.f, e }; return e; }   // Übungspanzer der Panzerabwehr bleibt ganz
    const e = panzer(t, ...rest); letzter = { f: t.f, e }; return e;
  };
  kw.einschlag = g => {
    letzter = null; const Z = standZieleAuf(raum); einschlag(g);   // vorher: ein zerstörtes Ziel zählt nicht mehr
    const l = g.von != null ? raum.lauf.get(g.von) : null; if (!l || l.bot || l.afkBot) return;
    const o = [l.x, raum.welt.gelaende.hoeheAn(l.x, l.z, l.ebene ?? 0) + 1.5, l.z];
    if (g.luft) return standMelden(raum, g.von, o, g.d, null, 'luft', null, g.wd.reichweite, true, Z);
    standMelden(raum, g.von, o, g.d, g.b.punkt, letzter ? 'auto' : g.b.art, letzter, g.wd.reichweite, true, Z);
  };
}
// o Ursprung, d Flugrichtung, p Einschlag/Ende ([x, y, z] oder null), art wie gemeinsam/schuss.mjs, pz Ergebnis von panzerTreffer (Raketen)
const standZieleAuf = raum => (raum.standZiele ?? []).filter(z => !z.g.platt && z.g.x < 1e5);
export function standMelden(raum, id, o, d, p, art, pz, reichweite, rakete = false, Z = standZieleAuf(raum)) {
  if (!Z.length) return null;
  const welt = raum.welt, dl = Math.hypot(d[0], d[2]) || 1, hx = d[0] / dl, hz = d[2] / dl, rx = -hz, rz = hx;   // waagrecht: Flugrichtung und rechts davon
  let best = null;
  for (const z of Z) {
    const g = z.g, kv = g.kv ?? 0, cx = g.x + Math.sin(g.w) * kv, cz = g.z + Math.cos(g.w) * kv, vx = cx - o[0], vz = cz - o[2], vor = vx * hx + vz * hz;
    if (vor < 0) continue;
    const quer = vx * rx + vz * rz; if (!best || Math.abs(quer) < Math.abs(best.quer)) best = { z, g, cx, cz, vor, quer };
  }
  if (!best) return null;
  const { g, vor } = best, l = raum.lauf.get(id), name = FAHRNAME[g.art] ?? g.art, ent = Math.round(Math.hypot(best.cx - (l?.x ?? o[0]), best.cz - (l?.z ?? o[2])));
  const hl = (g.kl ?? g.l ?? 7) / 2, hb = (g.b ?? 3.4) / 2, h = welt.kollision.hind?.liste[g.k]?.h ?? g.h ?? 2.4, ax = Math.sin(g.w), az = Math.cos(g.w);
  const halbBreit = Math.abs(hl * (ax * rx + az * rz)) + Math.abs(hb * (az * rx - ax * rz)), halbTief = Math.abs(hl * (ax * hx + az * hz)) + Math.abs(hb * (az * hx - ax * hz));
  const boden = welt.gelaende.terrainAn(best.cx, best.cz);
  let ok = false, text;
  if (art === 'auto' && p && (pz ? pz.f === g : abstandZurHuelle(g, p[0], p[2]) <= 0.6)) {
    const seite = pz?.e?.seite ?? seiteGetroffen(g.w, d[0], d[2]), teil = p[1] - boden > WANNE * h ? 'Turm' : 'Wanne';
    ok = true; text = `Treffer ${teil} ${SEITE_TEXT[seite] ?? seite}` + (pz?.e ? (pz.e.zerstoert ? ' – zerstört' : ` – Panzerung ${Math.round(pz.e.anteil * 100)} %`) : '');
  } else {
    const teile = [], seitlich = -best.quer, sv = Math.sign(seitlich) * Math.max(0, Math.abs(seitlich) - halbBreit);
    const pv = p ? (p[0] - o[0]) * hx + (p[2] - o[2]) * hz : Infinity;
    if (art === 'luft') teile.push(`kein Einschlag bis ${reichweite} m`);
    else if (!rakete && art === 'nichts' && pv < vor - halbTief) teile.push(`außer Reichweite (${reichweite} m)`);
    else if (pv < vor - halbTief) teile.push(`zu kurz: Einschlag ${Math.round(vor - pv)} m davor`);
    else if (rakete) teile.push(`drüber: Einschlag ${Math.round(Math.max(0, pv - vor))} m dahinter`);
    else { const y = o[1] + d[1] / dl * vor, ueber = y - (boden + h), unter = boden - y; if (ueber > 0) teile.push(`${komma(ueber)} m zu hoch`); else if (unter > 0) teile.push(`${komma(unter)} m zu tief`); }
    if (Math.abs(sv) >= 0.05) teile.push(`${komma(Math.abs(sv))} m ${sv > 0 ? 'rechts' : 'links'}`);
    text = 'daneben' + (teile.length ? ': ' + teile.join(', ') : '');
  }
  const verdeckt = raum.pza?.verdeckt(id), m = { text: verdeckt ? `${name} · ${ok ? 'Treffer' : 'daneben'}` : `${name} · ${ent} m · ${text}`, ok };   // Panzerabwehr Stufe 2: Entfernung selbst schätzen
  if (rakete && raum.pza) { const pv = p ? (p[0] - o[0]) * hx + (p[2] - o[2]) * hz : Infinity, sv = Math.sign(-best.quer) * Math.max(0, Math.abs(best.quer) - halbBreit); raum.pza.schuss(id, { ok, z: best.z, laengs: pv - vor, quer: art === 'luft' ? 0 : sv, halbTief, rx, rz }); }
  raum.clientSenden(id, 'standTreffer', m);
  return m;
}

// Beitritt: Bescheid an den Client (Menü „Schießstand“, Grenze), Menü sofort freigeben
export function standBeitritt(raum, client, l) {
  const m = raum.welt.standMitte; l.stand = true;
  client.send('stand', standNachricht(raum)); raum.dummies?.beitritt(client); paradeBeitritt(raum, client);
  client.send('meldung', `Gefechtsausbildung an der B11 (${pktText(m.x, m.z, rahmen(raum.welt.meta))}): Schussbahn 400 m nach Norden. Waffen aus der Kiste, Zielpanzer und Feinde im Menü (Esc).`);
}

const standNachricht = raum => { const m = raum.welt.standMitte; const B = raum.welt.standBahn; const eh = raum.welt.standEh; return { x: m.x, z: m.z, r: STAND_RADIUS, feuer: !!raum.standFeuer, wind: raum.standWind ?? STAND_WIND, ux: B.ux, uz: B.uz, eh: eh ? { tafel: eh.tafel, puppen: eh.puppen, knien: eh.knien } : null, sl: raum.welt.standSl ?? null, ls: raum.welt.standLs ?? null, sp: raum.welt.standSp ?? null, dp: raum.welt.standDp ?? null, uh: raum.welt.standUh ?? null, scheiben: raum.welt.standScheiben ?? [] }; };   // 3d Schießlehrer + Klappscheiben

// jeden Takt: Zielpanzer fahren und schießen; jede Sekunde: wer den Stand verlässt, steht wieder am Start (zu Fuß; ein Fahrzeug bleibt draußen stehen)
export function standSchritt(raum, dt) {
  zieleSchritt(raum, dt); raum.eh?.schritt(dt); raum.sl?.schritt(dt); raum.abc?.schritt(dt); raum.pza?.schritt(dt); raum.dummies?.schritt(dt); raum.st?.schritt(dt); raum.gk?.schritt(dt);
  schuetzenSchritt(raum);   // 12.12. Gregor: Ersatz gefallener Schützen
  paradeSchritt(raum);   // 14.12. Parade auf der B11 (server/parade.mjs)
  if ((raum.standT = (raum.standT ?? 0) - dt) > 0) return; raum.standT = 1;
  const m = raum.welt.standMitte, plaetze = raum.welt.start;
  for (const [sid, l] of raum.lauf) {
    if (l.bot || Math.hypot(l.x - m.x, l.z - m.z) <= STAND_RADIUS) continue;
    raum.fahr.aussteigen(sid, true); raum.verstecke.verlassen(sid);
    const p = plaetze[(l.platz ?? 0) % plaetze.length]; l.x = p.x; l.z = p.z; l.ebene = 0; l.queue.length = 0;
    raum.clientSenden(sid, 'meldung', 'Ende der Gefechtsausbildung – zurück an den Start.');
  }
}

// Obergrenzen für die Befehle des Stand-Menüs; Text = abgelehnt
export function standGrenze(raum, befehl) {
  const lebend = [...raum.zombies.liste.values()].filter(z => !z.tot), soldaten = lebend.filter(z => z.soldat).length;
  if (befehl === 'standschuetzen' && soldaten >= STAND_GRENZE.soldaten) return `Schon ${soldaten} Soldaten im Stand – erst aufräumen`;
  if (['trupp', 'verstaerkung'].includes(befehl) && soldaten >= STAND_GRENZE.soldaten) return `Schon ${soldaten} Soldaten im Stand – erst aufräumen`;
  if (['horde', 'boss'].includes(befehl) && lebend.length - soldaten >= STAND_GRENZE.zombies) return `Schon ${lebend.length - soldaten} Zombies im Stand – erst aufräumen`;
  return null;
}

// ---- Zielpanzer ----
// Befehl 'standziel' { art, abstand, haltung }: ein Fahrzeug aus dem Ziel-Pool (wie Testmenü „Feindfahrzeuge“) auf die Bahn stellen, bemannt von der Gegenseite
export function standZiel(raum, l, m) {
  if (raum.einst.spielart !== 'gefecht') return 'Zielpanzer gibt es nur in der Spielart Krieg';
  const art = String(m.art ?? 't80'), abstand = STAND_ABSTAENDE.includes(Number(m.abstand)) ? Number(m.abstand) : 200, haltung = STAND_HALTUNGEN.includes(m.haltung) ? m.haltung : 'frontal';
  if (!ZIELARTEN.includes(art) || zielSeite(art) !== 'n') return 'Unbekanntes Zielfahrzeug';
  raum.standZiele = raum.standZiele.filter(z => !z.g.platt && z.g.x < 1e5);
  if (raum.standZiele.length >= STAND_GRENZE.ziele) return `Schon ${STAND_GRENZE.ziele} Zielpanzer auf der Bahn – erst aufräumen`;
  const f = raum.fahr.liste.find(g => g.art === art && g.nr !== undefined && !g.schema); if (!f) return 'Kein freies Fahrzeug dieser Art';
  const B = raum.welt.standBahn, px = B.ux, pz = B.uz, qx = B.uz, qz = -B.ux;   // p: die Bahn hinauf, q: quer
  const belegt = raum.standZiele.filter(z => Math.abs(z.abstand - abstand) < 30).length, seit = Number.isFinite(m.seit) ? m.seit : belegt ? (belegt % 2 ? 1 : -1) * Math.ceil(belegt / 2) * 14 : 0;   // nebeneinander, nicht ineinander (Panzerabwehr: seit je Bahn)
  const P = (ent, quer) => [B.x + px * ent + qx * quer, B.z + pz * ent + qz * quer];
  const [x, z] = P(abstand, seit), zuMir = Math.atan2(-px, -pz), quer = Math.atan2(qx, qz);
  const g = raum.fahr.postenFreigeben(f.nr, x, z, haltung === 'seitlich' || haltung === 'quer' ? quer : zuMir, zuMir); if (!g) return 'Kein Platz';
  g.klasse = null;
  const K = raum.kolonnen.bemannen(g, 'n', true);
  if (K && haltung === 'quer') {   // Oval quer zur Bahn: vorn nach rechts, 15 m dahinter zurück; Naht in der Mitte der vorderen Geraden (Ecken werden in bahnVon gerundet)
    const h = Math.min(abstand * Math.tan(STAND_BAHN.halb * Math.PI / 180) - 4, 45), hb = Math.max(12, h);
    K.bahn = bahnVon([P(abstand, seit), P(abstand, seit + hb), P(abstand + 15, seit + hb), P(abstand + 15, seit - hb), P(abstand, seit - hb), P(abstand, seit)]); K.s = (Number(m.phase) || 0) % 1 * K.bahn.lang; K.v = QUER_TEMPO; K.rund = true;   // phase: mehrere Schützen – ihre Panzer fahren hintereinander dieselbe Runde
  } else if (K && haltung === 'anfahrt') { K.bahn = bahnVon([P(abstand, seit), P(ANFAHRT_HALT, seit * 0.3)]); K.s = 0; K.v = ANFAHRT_TEMPO; }
  raum.standZiele.push({ g, K, abstand, haltung });
  return `${FAHRNAME[art] ?? art} auf ${abstand} m, ${{ frontal: 'frontal', seitlich: 'seitlich', quer: 'fährt quer', anfahrt: 'rollt an' }[haltung]}${raum.standFeuer && BORD[art] ? ' – schießt zurück' : ''}`;
}
function zieleSchritt(raum, dt) {
  const Z = raum.standZiele; if (!Z?.length) return;
  let feinde = null;
  for (const z of Z) {
    const { g, K } = z; if (g.platt || g.x > 1e5 || g.kolonne?.K !== K) continue;
    if (K.bahn) { K.s += K.v * dt; if (K.rund) K.s %= K.bahn.lang; else if (K.s >= K.bahn.lang) { K.s = K.bahn.lang; K.v = 0; } }
    if (raum.standFeuer && BORD[g.art] && !z.ruhig) raum.kolonnen.bordwaffe(K, g, feinde ??= raum.kolonnen.feinde(K.seite), dt);
    else if (g.kz) g.kz.ziel = null;
  }
}
// ein Zielpanzer zurück in den Pool (Panzerabwehr-Übung, server/panzerabwehr.mjs)
export function standZielWeg(raum, z) {
  if (!z?.g) return; const g = z.g;
  raum.kolonnen.liste = raum.kolonnen.liste.filter(K => !K.glieder.includes(g)); g.kolonne = null; g.kz = null;
  if (!g.platt) raum.fahr.postenZurueck(f => f === g);
  raum.standZiele = (raum.standZiele ?? []).filter(x => x !== z);
}
// alle Zielpanzer zurück in den Pool (Wracks bleiben als Wrack liegen: server/fahren.mjs postenZurueck)
export function standZieleWeg(raum) {
  const Z = new Set((raum.standZiele ?? []).map(z => z.g)); if (!Z.size) return 0;
  raum.kolonnen.liste = raum.kolonnen.liste.filter(K => !K.glieder.some(g => Z.has(g)));
  for (const g of Z) { g.kolonne = null; g.kz = null; }
  raum.fahr.postenZurueck(f => Z.has(f)); raum.standZiele = [];
  return Z.size;
}
// 11.12. Gregor „einige Rauchwolken ziehen nach rechts, andere nach links“: der Wind des Stands gilt für alle (Rauch im Client, Nebelsperre hier),
// darum stellt ihn der Server ein (vorher nur im Browser). Quer zur Bahn von links nach rechts, v m/s.
export const STAND_WIND = 3, STAND_WINDE = [0, 1, 3, 6, 10];
export const standWindVektor = raum => { const B = raum.welt.standBahn, v = raum.standWind ?? STAND_WIND; return [-B.uz * v, B.ux * v]; };
export function standWindSetzen(raum, wert) {
  const v = Number(wert); if (!STAND_WINDE.includes(v)) return 'Unbekannte Windstärke';
  raum.standWind = v; raum.broadcast('stand', standNachricht(raum));
  return v ? `Wind ${v} m/s` : 'Wind aus';
}
export function standFeuerUmschalten(raum) {
  raum.standFeuer = !raum.standFeuer; raum.broadcast('stand', standNachricht(raum));
  return `Feinde schießen zurück: ${raum.standFeuer ? 'an' : 'aus'}`;
}

// 11.12. Gregor: „Es braucht einen Knopf ‚alle Wracks entfernen‘“ – zerstörte Fahrzeuge aus dem Pool (Zielpanzer, gerufene Fahrzeuge) und Wrack-Reserveplätze
// verschwinden (Platz WEG, wie fahr.postenZurueck), zerstörte geparkte Autos stehen wieder heil an ihrem Platz (wie verkehr.heilen)
export function standWracksWeg(raum) {
  const F = raum.fahr, welt = raum.welt, h = welt.kollision.hind; if (!F) return 'Keine Fahrzeuge';
  let weg = 0, heil = 0;
  const pool = new Set(F.liste.filter(f => f.platt && f.x < 1e5 && f.nr !== undefined));
  const zu = F.schliesst; F.schliesst = true; F.postenZurueck(f => pool.has(f)); F.schliesst = zu; weg += pool.size;   // schliesst: kein Umbuchen in einen Wrackplatz
  for (const f of F.liste) {
    if (!f.platt || f.x > 1e5) continue;
    for (const sid of [...f.insassen]) F.aussteigen(sid, true);
    const r = Math.hypot(f.l, f.b) / 2 + 1.5, ax = f.x, az = f.z;
    if (f.wrack) {
      raum.state?.fahrzeuge.delete(String(f.k)); F.aktiv.delete(f);
      Object.assign(f, { schema: null, x: WEG, z: WEG, v: 0, platt: false, flags: 0, feld: { x: WEG, z: WEG, w: f.w } }); h?.versetze(f.k, WEG, WEG, f.w); weg++;
    } else {
      const a = welt.autos?.[f.k];
      Object.assign(f, { platt: false, flags: 0, glas: 0, seiten: 0, angriffBis: 0, brandAb: 0, v: 0 });
      if (a) Object.assign(f, { x: a.x, z: a.z, w: a.w, turm: a.w, feld: { x: a.x, z: a.z, w: a.w } });
      h?.versetze(f.k, f.x, f.z, f.w); const e = h?.liste[f.k]; if (e) Object.assign(e, { platt: false, h: FAHRZEUGE[f.art].h, weich: wrackWeich(f.art) });
      if (f.schema) F.kopieren(f); welt.wegfeld?.neuBerechnen?.(f.x, f.z, r); heil++;
    }
    welt.wegfeld?.neuBerechnen?.(ax, az, r);
  }
  raum.standZiele = (raum.standZiele ?? []).filter(z => !z.g.platt && z.g.x < 1e5);
  return weg + heil ? `${weg} Wracks entfernt` + (heil ? `, ${heil} Autos wieder heil` : '') : 'Keine Wracks da';
}

// ---- 12.12. Gregor: „Feindliche Schützen auf 100–400 m, die dort stehen, gehen und laufen, hin und her“ ----
// Echte Feinde der Seite N (wie im Gefecht, Treffer/Tod wie üblich), geführt über z.standDenken (server/zombies.mjs ruft es statt der Gegner-KI):
// Feuer aus (raum.standFeuer, derselbe Schalter wie bei den Zielpanzern) → nur ihr Weg, kein Schuss; Feuer an → die Gegner-KI sieht und schießt (STAND_SICHT gilt dort
// nur über die Waffenreichweite), ihr Ort und ihr Takt bleiben aber der Weg. Gefallene werden nach SCHUETZEN_ERSATZ_S in derselben Entfernung an anderer Stelle ersetzt.
import { artenMit, waehleArt, GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { feuern, siehtZiel, sichtGrenze, REAK } from './gegner_ki.mjs';
import { ZOMBIE_TYPEN, ZA } from '../gemeinsam/regeln.mjs';
export const STAND_VERHALTEN = ['stehen', 'gehen', 'laufen', 'liegen'];   // 12.12. liegen: bleibt am Platz, schießt genauer, wechselt nach Beschuss die Stellung
export const STAND_SCHUETZEN_ANZAHL = [1, 3, 6];
export const SCHUETZEN_ERSATZ_S = 10;
const SCHUETZEN_TEMPO = { gehen: 1.4, laufen: 3.5 }, SCHUETZEN_WEG = [20, 30], SCHUETZEN_PAUSE = [1, 3], SCHUETZEN_RAND = 1.5;   // m/s, m Weglänge, s Pause an den Enden, m Abstand zur Fächerkante
const TAN_FAECHER = Math.tan(STAND_BAHN.halb * Math.PI / 180);
const zw = (rnd, [a, b]) => a + rnd() * (b - a);
// Wegpunkt auf der Bahn: ent m die Bahn hinauf, quer m nach rechts (Blick die Bahn hinauf)
const bahnPunkt = (B, ent, quer) => [B.x + B.ux * ent + B.uz * quer, B.z + B.uz * ent - B.ux * quer];
// freie Sicht (Augenhöhe, große Büsche und Gelände) vom Wegpunkt zur Mitte der Startlinie
function sichtZumStart(raum, B, ent, quer) {
  const g = raum.welt.gelaende, k = raum.welt.kollision, [x, z] = bahnPunkt(B, ent, quer), boden = (a, b) => g.terrainAn(a, b);
  const a = { x, y: boden(x, z) + 1.6, z }, b = { x: B.x, y: boden(B.x, B.z) + 1.6, z: B.z };
  return !k.buschZwischen?.(a, b, boden) && !g.verdeckt?.(a, b);
}
function schuetzeStellen(raum, e) {
  const zs = raum.zombies, B = raum.welt.standBahn, k = raum.welt.kollision, rnd = raum.rnd ?? Math.random;
  const abstand = e.abstand === 'gemischt' ? STAND_ABSTAENDE[Math.floor(rnd() * STAND_ABSTAENDE.length)] : e.abstand;
  const verh = e.verhalten === 'gemischt' ? STAND_VERHALTEN[Math.floor(rnd() * STAND_VERHALTEN.length)] : e.verhalten;
  const halb = Math.max(1, abstand * TAN_FAECHER - SCHUETZEN_RAND), laenge = verh === 'stehen' || verh === 'liegen' ? 0 : Math.min(zw(rnd, SCHUETZEN_WEG), 2 * halb);
  const art = waehleArt(artenMit('n', 'ak'), rnd);
  for (let v = 0; v < 30; v++) {
    const qa = -halb + rnd() * (2 * halb - laenge), ent = abstand + (rnd() - 0.5) * 6, [x, z] = bahnPunkt(B, ent, qa);
    if (k.blockiert(x, z, 0.6) || (qa + laenge > -8.5 && qa < -3.5 && v < 20)) continue;
    if (v < 25 && !(sichtZumStart(raum, B, ent, qa) && sichtZumStart(raum, B, ent, qa + laenge))) continue;   // 12.12. kein Busch/Hügel zwischen ihm und der Startlinie: man sieht ihn, er sieht einen   // quer −6 m stehen die Klappscheiben (Schießlehrer): erst Wege daneben suchen, bei 100 m reicht der Fächer sonst nicht
    const q = zs.spawn(x, z, ZOMBIE_TYPEN.indexOf(art), 0, {}, 0); if (!q) return null;
    q.blick = Math.atan2(-B.ux, -B.uz); q.seite = 'n';   // zur Bahn zurück, auf den Schützen am Start
    q.standSchuetze = { abstand, verh, ent, qa, qb: qa + laenge, q: qa, ri: 1, halb, pause: zw(rnd, SCHUETZEN_PAUSE), drehT: 2 + rnd() * 5 };
    q.standDenken = schuetzeDenken; q.standRaum = raum;
    return q;
  }
  return null;
}
// 'standschuetzen' { abstand: 100|200|300|400|'gemischt', verhalten: 'stehen'|'gehen'|'laufen'|'gemischt', anzahl: 1|3|6 }
export function standSchuetzen(raum, l, m) {
  if (raum.einst.spielart !== 'gefecht') return 'Feindliche Schützen gibt es nur in der Spielart Krieg';
  const abstand = m.abstand === 'gemischt' ? 'gemischt' : STAND_ABSTAENDE.includes(Number(m.abstand)) ? Number(m.abstand) : 200;
  const verhalten = m.verhalten === 'gemischt' ? 'gemischt' : STAND_VERHALTEN.includes(m.verhalten) ? m.verhalten : 'stehen';
  const anzahl = STAND_SCHUETZEN_ANZAHL.includes(Number(m.anzahl)) ? Number(m.anzahl) : 1;
  const lebend = [...raum.zombies.liste.values()].filter(z => !z.tot && z.soldat).length;
  if (lebend + anzahl > STAND_GRENZE.soldaten) return `Nur noch ${Math.max(0, STAND_GRENZE.soldaten - lebend)} Soldaten möglich – erst aufräumen`;
  const S = raum.standSchuetzen ??= [];
  let n = 0; for (let i = 0; i < anzahl; i++) { const e = { abstand, verhalten, z: null, ersatz: null }; if ((e.z = schuetzeStellen(raum, e))) { S.push(e); n++; } }
  return n ? `${n} Schütze${n > 1 ? 'n' : ''} auf ${abstand === 'gemischt' ? '100–400' : abstand} m, ${verhalten}${raum.standFeuer ? ' – schießen zurück' : ''}` : 'Kein Platz für Schützen';
}
// ersetzt Gefallene nach SCHUETZEN_ERSATZ_S (jeden Takt, billig)
function schuetzenSchritt(raum) {
  const S = raum.standSchuetzen; if (!S?.length) return;
  const zeit = raum.zombies.zeit;
  for (const e of S) {
    if (e.z && !e.z.tot && raum.zombies.liste.get(e.z.id) === e.z) continue;
    if (e.ersatz === null) { e.ersatz = zeit + SCHUETZEN_ERSATZ_S; e.z = null; }
    if (zeit >= e.ersatz && [...raum.zombies.liste.values()].filter(z => !z.tot && z.soldat).length < STAND_GRENZE.soldaten) { const z = schuetzeStellen(raum, e); if (z) { e.z = z; e.ersatz = null; } else e.ersatz = zeit + 2; }
  }
}
// Aufräumen: die Schützen verschwinden (superuser 'aufraeumen' leert die Zombie-Liste) und kommen nicht wieder
export function standSchuetzenWeg(raum) { const n = (raum.standSchuetzen ?? []).filter(e => e.z && !e.z.tot).length; raum.standSchuetzen = []; return n; }
// Haken von server/zombies.mjs: statt soldatDenken. Mit Feuer läuft die Gegner-KI (schießt, wenn sie jemanden sieht) und der Ort wird danach auf den Weg zurückgesetzt.
// 12.12. Gregor (über code-9e): gehende/laufende Schützen schießen nicht aus der Bewegung – sie bleiben stehen, gehen ANSCHLAG_S s in Anschlag, schießen
// (Einzelschuss bzw. Feuerstoß) und gehen dann WEITER_S s weiter, bevor sie wieder anhalten. Modus w.modus: 'gehen' | 'anschlag' | 'feuer'.
export const ANSCHLAG_S = [2, 3], WEITER_S = [4, 8], FEUER_HOECHSTENS = 5;
function schuetzeDenken(z, ctx, dt, denken) {
  const w = z.standSchuetze, raum = z.standRaum, rnd = ctx.rnd, B = raum.welt.standBahn, feuer = !!raum.standFeuer, liegt = w.verh === 'liegen', geht = w.verh === 'gehen' || w.verh === 'laufen';
  w.modus ??= 'gehen'; w.weiterT = (w.weiterT ?? 0) - dt;
  if (liegt) stellungWechseln(z, w, rnd, dt);
  const darf = liegt ? !w.wechsel : !geht || w.modus === 'feuer';   // aus der Bewegung, im Anschlag und beim Stellungswechsel kein Schuss
  if (feuer) {
    z.puppe = false;
    if (!darf && z.s) z.s.reak = Math.max(z.s.reak ?? 0, 0.2);   // Gegner-KI (bis 100 m): feuern() wartet
    denken(z, ctx, dt); z.hingelegt = liegt && w.wechsel?.art !== 'sprung'; z.geduckt = false;
    if (z.s) { z.s.lag = false; z.s.lageT = 0; if (darf) z.s.reak = 0; }
  }
  const nahSieht = feuer && z.s?.sieht && z.ziel, mf0 = z.mfBis;
  if (feuer && !nahSieht) fernFeuer(z, ctx, dt, darf);   // jenseits der AK-Reichweite der Gegner-KI (100 m)
  if (z.mfBis !== mf0) w.schuss = { modus: w.modus, n: (w.schuss?.n ?? 0) + 1 };   // für Tests: Zustand beim Schuss
  const sieht = feuer && (nahSieht || z.standZiel);
  if (geht && feuer) {
    if (w.modus === 'gehen' && sieht && w.weiterT <= 0) { w.modus = 'anschlag'; w.modusT = zw(rnd, ANSCHLAG_S); }
    else if (w.modus === 'anschlag') { if (!sieht) w.modus = 'gehen'; else if ((w.modusT -= dt) <= 0) { w.modus = 'feuer'; w.modusT = FEUER_HOECHSTENS; if (z.s) { z.s.pause = 0; z.s.rest = 0; z.s.reak = 0; } } }
    else if (w.modus === 'feuer' && (!sieht || (z.s?.pause ?? 0) > 0 || (w.modusT -= dt) <= 0)) { w.modus = 'gehen'; w.weiterT = zw(rnd, WEITER_S); }   // Schuss/Feuerstoß vorbei
  } else w.modus = 'gehen';
  let anim = ZA.stehen;
  if (geht && w.modus !== 'gehen') { if (z.standZiel) z.blick = Math.atan2(z.standZiel.x - z.x, z.standZiel.z - z.z); }   // steht im Anschlag
  else if (geht) {
    if (w.pause > 0) w.pause -= dt;
    else {
      const ziel = w.ri > 0 ? w.qb : w.qa, rest = ziel - w.q, schritt = SCHUETZEN_TEMPO[w.verh] * dt;
      if (Math.abs(rest) <= schritt) { w.q = ziel; w.ri = -w.ri; w.pause = zw(rnd, SCHUETZEN_PAUSE); }
      else { w.q += Math.sign(rest) * schritt; anim = w.verh === 'laufen' ? ZA.rennen : ZA.gehen; }
      z.blick = Math.atan2(Math.sign(rest) * B.uz, -Math.sign(rest) * B.ux);   // Fahrtrichtung quer zur Bahn
    }
  } else if (liegt) { if (w.wechsel) { anim = w.wechsel.art === 'sprung' ? ZA.rennen : ZA.gehen; z.blick = Math.atan2(Math.sign(w.wechsel.nach - w.q) * B.uz, -Math.sign(w.wechsel.nach - w.q) * B.ux); } else if (!sieht) z.blick = Math.atan2(-B.ux, -B.uz); }
  else if (!sieht && (w.drehT -= dt) <= 0) { w.drehT = 3 + rnd() * 6; z.blick = Math.atan2(-B.ux, -B.uz) + (rnd() - 0.5) * 2.4; }   // gelegentlich umsehen
  const [x, zz] = bahnPunkt(B, w.ent, w.q); z.x = x; z.z = zz;
  if (liegt) z.hingelegt = w.wechsel?.art !== 'sprung';
  if (geht && w.modus === 'anschlag') z.anim = ZA.angreifen;   // Gewehr im Anschlag, noch kein Schuss
  else if (!(sieht && z.anim === ZA.angreifen && darf)) z.anim = anim;
}
// Liegender Schütze: Schießt man neben ihn (gegner_ki unterBeschuss → s.feuerT springt hoch), wechselt er nach WECHSEL_WARTE s die Stellung um WECHSEL_WEG m
// zur Seite, robbend (TEMPO_ROBBEN) oder in einem kurzen Sprung (aufstehen, rennen, wieder hinlegen); immer im Fächer der Bahn
export const WECHSEL_WARTE = [2, 4], WECHSEL_WEG = [5, 10], TEMPO_ROBBEN = 0.7, TEMPO_SPRUNG = 3.5;
function stellungWechseln(z, w, rnd, dt) {
  const ft = z.s?.feuerT ?? 0, neu = ft > (w.feuerAlt ?? 0) + 0.5; w.feuerAlt = ft;
  if (neu && !w.wechsel && w.wechselT == null) w.wechselT = zw(rnd, WECHSEL_WARTE);
  if (w.wechselT != null && (w.wechselT -= dt) <= 0) {
    w.wechselT = null; const weg = zw(rnd, WECHSEL_WEG), rand = w.halb ?? 10;
    let r = rnd() < 0.5 ? -1 : 1; if (Math.abs(w.q + r * weg) > rand) r = -r;
    w.wechsel = { nach: Math.max(-rand, Math.min(rand, w.q + r * weg)), art: rnd() < 0.5 ? 'robben' : 'sprung' };
  }
  if (!w.wechsel) return;
  const rest = w.wechsel.nach - w.q, schritt = (w.wechsel.art === 'sprung' ? TEMPO_SPRUNG : TEMPO_ROBBEN) * dt;
  if (Math.abs(rest) <= schritt) { w.q = w.wechsel.nach; w.wechsel = null; if (z.s) z.s.reak = Math.max(z.s.reak ?? 0, 1); } else w.q += Math.sign(rest) * schritt;   // neu eingerichtet: kurz zielen
}
// 12.12. Gregor: Schützen auf 200–400 m schießen zurück. Die Gegner-KI sieht und schießt nur bis 100 m (GEGNER_WAFFEN.ak); darüber sucht der Schütze selbst
// (alle SCHUETZEN_SUCH_S s: freie Sichtlinie zum nächsten Feind am Stand) und schießt mit STAND_AK (unter 200 m Feuerstöße) bzw. STAND_AK_EINZEL (ab 200 m Einzelschüsse, längere Pausen).
// Trefferchance je Schuss eines ruhig stehenden Schützen nach STAND_TREFFER (Gregor 12.12., Faustwerte; Liegen ist darin schon enthalten, kein LIEGT_TREFFER):
// 200 m 12 % stehend / 5 % liegend, 300 m 6 / 2,5 %, 400 m 4 / 1,5 %; 100 m (angenommen) 25 / 10 %, dazwischen linear. Ab 200 m trifft der 2. und jeder weitere
// Schuss eines Feuerstoßes nicht. Rennen, Ducken, Schwierigkeit wirken wie bei der Gegner-KI (gegner_ki.mjs schiessen).
const SCHUETZEN_SUCH_S = 0.6;
export const STAND_TREFFER = Object.freeze([[100, 0.25, 0.10], [200, 0.12, 0.05], [300, 0.06, 0.025], [400, 0.04, 0.015]]);
export const EINZEL_AB = 200;
// liegender Schütze (aufgelegt, ruhig): etwa doppelt so oft – 200 m 25 / 10 %, 300 m 12 / 5 %, 400 m 8 / 3 % (Gregor 12.12.); 100 m angenommen 45 / 20 %
export const STAND_TREFFER_LIEGT = Object.freeze([[100, 0.45, 0.20], [200, 0.25, 0.10], [300, 0.12, 0.05], [400, 0.08, 0.03]]);
export function standTreffer(d, ziel, S, T = STAND_TREFFER) {
  if (d >= EINZEL_AB && (S?.folge ?? 0) > 0) return 0;
  const sp = ziel?.hingelegt ? 2 : 1;
  if (d <= T[0][0]) return T[0][sp];
  for (let i = 1; i < T.length; i++) if (d <= T[i][0]) { const [d0, d1] = [T[i - 1][0], T[i][0]], f = (d - d0) / (d1 - d0); return T[i - 1][sp] + (T[i][sp] - T[i - 1][sp]) * f; }
  return T.at(-1)[sp];
}
export const STAND_AK = Object.freeze({ ...GEGNER_WAFFEN.ak, reich: STAND_SICHT, treffer: standTreffer, pause: [1.6, 3.2] });
export const STAND_AK_EINZEL = Object.freeze({ ...STAND_AK, salve: [1, 1], pause: [6, 10] });   // feuern() nimmt die Pause × 0,6 → 3,6–6 s
const liegtTreffer = (d, ziel, S) => standTreffer(d, ziel, S, STAND_TREFFER_LIEGT);
export const STAND_AK_LIEGT = Object.freeze({ ...STAND_AK, treffer: liegtTreffer }), STAND_AK_LIEGT_EINZEL = Object.freeze({ ...STAND_AK_EINZEL, treffer: liegtTreffer });
function fernFeuer(z, ctx, dt, darf = true) {
  const S = z.s; if (!S) return;
  if ((z.standSuchT = (z.standSuchT ?? 0) - dt) <= 0) {
    z.standSuchT = SCHUETZEN_SUCH_S; let best = null, bd = Infinity;
    for (const [id, p] of ctx.spieler) {
      if (!p || p.tot || p.versteckt || p.anBord || (p.seite ?? 'bw') === z.seite) continue;
      const d = Math.hypot(p.x - z.x, p.z - z.z); if (d < bd && d <= STAND_AK.reich && d <= sichtGrenze(ctx, p) && siehtZiel(z, p, ctx)) { best = p; bd = d; z.standZielId = id; }
    }
    if (best && best !== z.standZiel) S.reak = REAK[0] + (ctx.rnd ?? Math.random)() * (REAK[1] - REAK[0]);   // Schrecksekunde beim Entdecken
    z.standZiel = best;
  }
  const p = z.standZiel; if (!p || p.tot) { z.standZiel = null; return; }
  z.ziel = z.standZielId;   // schiessen() trifft z.ziel
  if (!darf) return;
  const d = Math.hypot(p.x - z.x, p.z - z.z), liegt = z.standSchuetze?.verh === 'liegen', W = d >= EINZEL_AB ? (liegt ? STAND_AK_LIEGT_EINZEL : STAND_AK_EINZEL) : (liegt ? STAND_AK_LIEGT : STAND_AK);
  if (S.standW !== W) { S.standW = W; S.rest = 0; }   // Wechsel Feuerstoß ↔ Einzelschuss: neu ansetzen
  feuern(z, p, d, W, ctx, dt);
}
