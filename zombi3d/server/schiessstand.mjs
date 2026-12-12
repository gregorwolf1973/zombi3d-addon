// Schießstand (11.12., Gregor: „Shooting range für den Anmeldebildschirm“): eigener Raum 'schiessstand' neben dem Spiel, dieselbe SpielRaum-Klasse mit dem
// Schalter `stand`, aber eine eigene Kopie der Welt (SpielRaum.standWelt, beim Serverstart geladen): Löcher, gefällte Bäume und Wracks im Stand bleiben dort
// und verschwinden, wenn der Raum zugeht. Alle Spieler teilen sich einen Stand; er läuft in der eingestellten Spielart (Zombies oder Krieg).
// Platz (Gregor 11.12.: „aus großer Entfernung, 400 m“): Wiese westlich der B11 bei Pkt 0210, Schussbahn nach Norden. Mit Baumkronen gerechnet hat die Karte
// nirgends 400 m freie Sicht (Prüfung: zombi3d-quellen/schiessstand/); hier stehen nur Bäume im Weg – die werden in der Stand-Welt gefällt (nach außen).
// Zielpanzer (standZiel): 100–400 m auf der Bahn, stehend frontal/seitlich, querfahrend (Oval) oder anrollend; bemannt über server/kolonne.mjs,
// schießen zurück (schaltbar), sehen und schießen im Stand bis STAND_SICHT. Abgeschaltet: Kolonnen, Artillerie, Aufträge, Menschen, Verkehr, Bots, Nachschub an Zombies und
// Trupps; nichts wird gespeichert (Spielstand, Punkte, Erfahrung, Weltstand). Feinde und Fahrzeuge ruft jeder selbst über das Stand-Menü (Teilmenge des
// Testmenüs, STAND_BEFEHLE in server/superuser.mjs); die Waffenkiste am Start ist unerschöpflich.
import { WAFFEN, MUNITIONSARTEN } from '../gemeinsam/waffen.mjs';
import { GEGENSTAENDE, GEFECHT_OHNE, munitionsItem, stapelMax } from '../gemeinsam/gegenstaende.mjs';
import { pktText } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { SU_WAFFEN } from './superuser.mjs';
import { bahnVon } from './strassennetz.mjs';
import { BORD } from './kolonne.mjs';
import { ZIELARTEN, zielSeite, FAHRNAME, FAHRZEUGE, wrackWeich } from '../gemeinsam/fahrzeuge.mjs';
import { WEG } from '../gemeinsam/postenpanzer.mjs';
import { standBuehne, buehneEinbauen, PODEST, PODEST_FAECHER } from '../gemeinsam/standbuehne.mjs';
import { seiteGetroffen } from './kriegswaffen.mjs';
import { abstandZurHuelle } from './fahren.mjs';
import { WANNE } from '../gemeinsam/hindernisse.mjs';
import { ehAufstellung } from '../gemeinsam/erstehilfe.mjs';
import { sanTeile, sanHindernisse } from '../gemeinsam/sanitaet.mjs';
import { ErsteHilfeSystem } from './erstehilfe.mjs';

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
  'hinterland', 'aufklaerung', 'kolonnen', 'bereitstellung', 'feindhaeuser', 'grossangriff', 'vorruecken', 'haeuserkampf', 'fahrzeugwache', 'streifen', 'stellungen',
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
      || (e2 >= 0.3 && e2 <= STAND_BAHN.laenge && Math.abs(q2) <= PODEST_FAECHER.rand + e2 * tan + krone);
    if (!imFaecher) continue;
    faellen.push([i, Math.atan2(uz * Math.sign(quer || 1), -ux * Math.sign(quer || 1))]);   // quer zur Bahn nach außen (Richtung (sin w, cos w) wie Einschläge)
  }
  welt.start = start.length ? start : [{ ...m, blick }]; welt.kiste = null; welt.standMitte = m; welt.standBahn = { x: m.x, z: m.z, ux, uz, w: b }; welt.standBaeume = faellen;
  buehneEinbauen(welt.gelaende, k, standBuehne(m, ux, uz, (x, z) => welt.gelaende.terrainAn(x, z)));   // Podeste 1, 2, 3 m
  // Ausbildung Schritt 2: Station Erste Hilfe links hinter der Startreihe (gemeinsam/erstehilfe.mjs) – Tafel, drei Übungspuppen, Unimog und Feldbetten
  welt.standEh = ehAufstellung(m, ux, uz, (x, z, r) => !k.blockiert(x, z, r) && (inn?.hausAn(x, z) ?? -1) < 0 && !(welt.gelaende.buehne?.y(x, z) > -Infinity), sanTeile, FAHRZEUGE.unimog.l);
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
  for (const [k, w] of raum.welt.standBaeume ?? []) raum.zerst.baumFaellen(k, w, false);   // Schussbahn frei (wer beitritt, bekommt sie liegend: zerst.beitritt)
  raum.kolonnen.sichtM = STAND_SICHT; raum.standZiele = []; raum.standFeuer = true; raum.standWind = STAND_WIND; raum.nebelWind = () => standWindVektor(raum); trefferEinrichten(raum);
  // Station Erste Hilfe: Übungen (server/erstehilfe.mjs) und die Sanitätsstelle an ihrem festen Platz statt an der Straße (server/sanitaet.mjs; heilt hier nicht)
  raum.eh = new ErsteHilfeSystem(raum, raum.constructor.ausbildung);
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

// ---- 11.12. Gregor: „Entfernung, Treffer oder wie weit daneben sollen angezeigt werden“ – nach jedem Schuss eine Tafel für den Schützen ('standTreffer'):
// Ziel ist der Zielpanzer, der der Schusslinie am nächsten ist. Gewehre: der Strahl (server/schiessen.mjs ruft raum.standSchuss), Raketen: der Einschlag
// (kriegswaffen.einschlag und panzerTreffer werden hier umhüllt). „daneben“ zählt ab der Hülle, nicht ab der Mitte.
const SEITE_TEXT = { vorn: 'vorn', seite: 'Seite', hinten: 'Heck', oben: 'oben' };
const komma = v => v.toFixed(1).replace('.', ',');
function trefferEinrichten(raum) {
  raum.standSchuss = (id, o, d, r, wd) => {
    const end = r.punkt ?? o.map((c, i) => c + d[i] * wd.reichweite * Math.min(1, r.t ?? 1));
    standMelden(raum, id, o, d, end, r.art === 'auto' ? 'auto' : r.art, null, wd.reichweite);
  };
  const kw = raum.kriegswaffen; if (!kw) return;
  const einschlag = kw.einschlag.bind(kw), panzer = kw.panzerTreffer.bind(kw);
  let letzter = null;
  kw.panzerTreffer = (t, ...rest) => { const e = panzer(t, ...rest); letzter = { f: t.f, e }; return e; };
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
  const m = { text: `${name} · ${ent} m · ${text}`, ok };
  raum.clientSenden(id, 'standTreffer', m);
  return m;
}

// Beitritt: Bescheid an den Client (Menü „Schießstand“, Grenze), Menü sofort freigeben
export function standBeitritt(raum, client, l) {
  const m = raum.welt.standMitte; l.stand = true;
  client.send('stand', standNachricht(raum));
  client.send('meldung', `Schießstand an der B11 (${pktText(m.x, m.z, rahmen(raum.welt.meta))}): Schussbahn 400 m nach Norden. Waffen aus der Kiste, Zielpanzer und Feinde im Menü (Esc).`);
}

const standNachricht = raum => { const m = raum.welt.standMitte; const B = raum.welt.standBahn; const eh = raum.welt.standEh; return { x: m.x, z: m.z, r: STAND_RADIUS, feuer: !!raum.standFeuer, wind: raum.standWind ?? STAND_WIND, ux: B.ux, uz: B.uz, eh: eh ? { tafel: eh.tafel, puppen: eh.puppen, knien: eh.knien } : null }; };

// jeden Takt: Zielpanzer fahren und schießen; jede Sekunde: wer den Stand verlässt, steht wieder am Start (zu Fuß; ein Fahrzeug bleibt draußen stehen)
export function standSchritt(raum, dt) {
  zieleSchritt(raum, dt); raum.eh?.schritt(dt);
  if ((raum.standT = (raum.standT ?? 0) - dt) > 0) return; raum.standT = 1;
  const m = raum.welt.standMitte, plaetze = raum.welt.start;
  for (const [sid, l] of raum.lauf) {
    if (l.bot || Math.hypot(l.x - m.x, l.z - m.z) <= STAND_RADIUS) continue;
    raum.fahr.aussteigen(sid, true); raum.verstecke.verlassen(sid);
    const p = plaetze[(l.platz ?? 0) % plaetze.length]; l.x = p.x; l.z = p.z; l.ebene = 0; l.queue.length = 0;
    raum.clientSenden(sid, 'meldung', 'Ende des Schießstands – zurück an den Start.');
  }
}

// Obergrenzen für die Befehle des Stand-Menüs; Text = abgelehnt
export function standGrenze(raum, befehl) {
  const lebend = [...raum.zombies.liste.values()].filter(z => !z.tot), soldaten = lebend.filter(z => z.soldat).length;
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
  const belegt = raum.standZiele.filter(z => Math.abs(z.abstand - abstand) < 30).length, seit = belegt ? (belegt % 2 ? 1 : -1) * Math.ceil(belegt / 2) * 14 : 0;   // nebeneinander, nicht ineinander
  const P = (ent, quer) => [B.x + px * ent + qx * quer, B.z + pz * ent + qz * quer];
  const [x, z] = P(abstand, seit), zuMir = Math.atan2(-px, -pz), quer = Math.atan2(qx, qz);
  const g = raum.fahr.postenFreigeben(f.nr, x, z, haltung === 'seitlich' || haltung === 'quer' ? quer : zuMir, zuMir); if (!g) return 'Kein Platz';
  g.klasse = null;
  const K = raum.kolonnen.bemannen(g, 'n', true);
  if (K && haltung === 'quer') {   // Oval quer zur Bahn: vorn nach rechts, 15 m dahinter zurück; Naht in der Mitte der vorderen Geraden (Ecken werden in bahnVon gerundet)
    const h = Math.min(abstand * Math.tan(STAND_BAHN.halb * Math.PI / 180) - 4, 45), hb = Math.max(12, h);
    K.bahn = bahnVon([P(abstand, seit), P(abstand, seit + hb), P(abstand + 15, seit + hb), P(abstand + 15, seit - hb), P(abstand, seit - hb), P(abstand, seit)]); K.s = 0; K.v = QUER_TEMPO; K.rund = true;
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
    if (raum.standFeuer && BORD[g.art]) raum.kolonnen.bordwaffe(K, g, feinde ??= raum.kolonnen.feinde(K.seite), dt);
    else if (g.kz) g.kz.ziel = null;
  }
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
  return `Zielpanzer schießen zurück: ${raum.standFeuer ? 'an' : 'aus'}`;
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
