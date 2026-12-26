// M3: Durchsuchen, Gegenstände, Inventar – Nachrichten, Tick-Schritt und Anbindung an den Raum (SpielRaum ruft m3Anmelden/m3Schritt/m3Beitritt/m3Austritt).
// Client → Server: 'oeffne' id, 'nimm' [id, index, itemId, n?], 'nimmAlles' id, 'lege' [id, platz, n?] (nur Waffenkiste), 'benutze' i, 'ablege' [i, n], 'ausruesten' i oder [i, wunschplatz 0/1], 'abruesten' z (0/1 Waffenplatz, 2 Nahkampf, 3 Dämpfer),
// 'aufheben' id, 'tauschen' id (Paket 3: Waffe vom Boden gegen die auf demselben Platz), 'lampe'. Server → Client: 'inv' (eigener Stand, nur an den Besitzer), 'fund', 'bz'/'bzAlle', 'bd'/'bd-'/'bdAlle', 'aktion', 'aktionEnde', 'meldung'.
import { BehaelterSystem } from './behaelter.mjs';
import { Boden } from './boden.mjs';
import { aktionStarten, aktionAbbrechen, aktionenSchritt } from './aktionen.mjs';
import { ausruesten, abruesten, benutzen, heilenFertig } from './ausruestung.mjs';
import { spielstandSichern, spielstandLaden } from './spielstand.mjs';
import { autoNehmen, AUTO_TAKT } from './autonehmen.mjs';
import { autoWaffen, merken } from './autowaffen.mjs';
import { versorgen } from './versorgung.mjs';
import { BODEN_REICHWEITE, GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { WAFFEN, waffenPlatz } from '../gemeinsam/waffen.mjs';
import { WIEDERBELEBEN_MIT } from '../gemeinsam/regeln.mjs';

// 24.12. Gregor: „Dinge aufheben soll 0 Sekunden dauern“ – ohne Aktion, Balken und Abbruch (vorher 0,5 s)
function aufhebenSofort(raum, id, daten) {
  const l = raum.lauf.get(id); if (!l || l.unten || l.aufT > 0 || l.aktion) return;
  aktionFertig(raum, id, l, { art: 'aufheben', ...daten });
}

import { funkAktiv } from '../gemeinsam/sprache_regeln.mjs';
const invAus = l => ({ ...l.inv.ausgabe(), fk: funkAktiv(l) });   // 0.99.147 fk = angelegtes Funkgerät
export function m3Anmelden(raum) {
  raum.behaelter = new BehaelterSystem(raum, [...(raum.welt.behaelter ?? []), { id: 'safe', art: 'safekiste', x: raum.kiste.x, z: raum.kiste.z, b: 0 }]);
  raum.boden = new Boden((art, d) => raum.broadcast(art, d));
  const lauf = c => { const l = raum.lauf.get(c.sessionId); return l && !l.unten ? l : null; };
  const zuFuss = c => { const l = lauf(c); return l && l.fz == null ? l : null; };   // im Fahrzeug: nichts durchsuchen oder aufheben
  const zahl = v => Math.floor(Number(v));
  const meldung = (c, r) => { if (r?.text) c.send('meldung', r.text); c.send('inv', invAus(raum.lauf.get(c.sessionId))); raum.lauf.get(c.sessionId).w.aenderung = true; };
  raum.onMessage('oeffne', (c, id) => { if (typeof id === 'string' && zuFuss(c)) raum.behaelter.oeffnen(c.sessionId, id); });
  raum.onMessage('nimm', (c, a) => { if (Array.isArray(a) && lauf(c)) raum.behaelter.nehmen(c.sessionId, String(a[0]), zahl(a[1]), String(a[2]), a[3] === undefined ? undefined : Number(a[3])); });
  raum.onMessage('lege', (c, a) => { if (Array.isArray(a) && zuFuss(c)) raum.behaelter.legen(c.sessionId, String(a[0]), zahl(a[1]), a[2] === undefined ? undefined : Number(a[2])); });   // [id, Inventarplatz, n?]
  raum.onMessage('nimmAlles', (c, id) => { if (lauf(c)) raum.behaelter.alleNehmen(c.sessionId, String(id)); });
  raum.onMessage('benutze', (c, i) => {
    const l = lauf(c); if (!l || l.aktion) return;
    const r = benutzen(l, zahl(i), { westeMax: raum.einst.westen?.haltbarkeit });
    if (r.aktion) aktionStarten(raum, c.sessionId, r.aktion.art, r.aktion.dauer, { id: r.aktion.id });
    else meldung(c, r);
  });
  raum.onMessage('versorgen', (c, wert) => { const l = lauf(c); if (l && !l.aktion) meldung(c, versorgen(l, String(wert))); });   // Tipp auf die Durst-/Hunger-Anzeige
  raum.onMessage('ausruesten', (c, m) => { const l = lauf(c); if (l && !l.aktion) { const i = Array.isArray(m) ? m[0] : m, wunsch = Array.isArray(m) && (m[1] === 0 || m[1] === 1) ? m[1] : undefined, id = l.inv.plaetze[zahl(i)]?.id, r = ausruesten(l, zahl(i), wunsch); meldung(c, r); if (r.ok && id) l.w.handwahl = id; merken(l); } });   // 12.12. von Hand gewählt: die Automatik verdrängt sie nicht (server/autowaffen.mjs)
  raum.onMessage('abruesten', (c, z) => { const l = lauf(c); if (!l) return; const a = l.w.plaetze[zahl(z)]?.art ?? null; const r = abruesten(l, zahl(z)); meldung(c, r); if (r.ok) merken(l, a); });   // 0.84.2 von Hand Abgelegtes nicht gleich wieder anlegen
  raum.onMessage('ablege', (c, a) => {
    const l = lauf(c); if (!l || !Array.isArray(a)) return;
    const item = l.inv.nimm(zahl(a[0]), Number.isFinite(Number(a[1])) ? Math.max(1, zahl(a[1])) : Infinity); if (!item) return;
    let x = l.x + Math.sin(l.blick) * 0.9, z = l.z + Math.cos(l.blick) * 0.9;
    if (raum.welt.kollision.blockiert(x, z, 0.2, l.ebene ?? 0)) { x = l.x; z = l.z; }
    raum.boden.legeHin(item, x, z, l.ebene ?? 0).keinAuto = true; meldung(c, { text: `${GEGENSTAENDE[item.id].name} abgelegt` });
  });
  raum.onMessage('aufheben', (c, id) => {
    const l = zuFuss(c), b = raum.boden.liste.get(zahl(id)); if (!l || !b || l.aktion || Math.hypot(b.x - l.x, b.z - l.z) > BODEN_REICHWEITE + 0.4 || (b.e ?? 0) !== (l.ebene ?? 0)) return;
    if (l.inv.platzFuer(b.item.id) < 1) return c.send('meldung', 'Kein Platz im Inventar');
    aufhebenSofort(raum, c.sessionId, { bid: b.id });
  });
  // 19.12. Gregor: „Alles nehmen“ am Boden (Bodenfenster) – ein Griff für alles in Reichweite (statt je Stück), was nicht passt, bleibt liegen
  raum.onMessage('aufhebenAlle', (c, ids) => {
    const l = zuFuss(c); if (!l || l.aktion || !Array.isArray(ids)) return;
    const bids = [...new Set(ids.slice(0, 40).map(zahl))].filter(i => { const b = raum.boden.liste.get(i); return b && Math.hypot(b.x - l.x, b.z - l.z) <= BODEN_REICHWEITE + 0.4 && (b.e ?? 0) === (l.ebene ?? 0); });
    if (!bids.length) return;
    if (!bids.some(i => l.inv.platzFuer(raum.boden.liste.get(i).item.id) >= 1)) return c.send('meldung', 'Kein Platz im Inventar');
    aufhebenSofort(raum, c.sessionId, { bids });
  });
  // Paket 3 (Gregor 7.12.): langes E auf eine Waffe am Boden – tauscht sie gegen die Waffe auf ihrem Platz (die alte bleibt dort liegen), auch bei vollem Inventar
  raum.onMessage('tauschen', (c, id) => {
    const l = zuFuss(c), b = raum.boden.liste.get(zahl(id)); if (!l || !b || l.aktion || Math.hypot(b.x - l.x, b.z - l.z) > BODEN_REICHWEITE + 0.4 || (b.e ?? 0) !== (l.ebene ?? 0)) return;
    if (GEGENSTAENDE[b.item.id]?.typ !== 'waffe') return;
    aufhebenSofort(raum, c.sessionId, { bid: b.id, tausch: true });
  });
  // 0.99.150 Gregor 11.12.: volles Inventar – Tauschfenster (client/tauschfenster.mjs). 'tausch' [art, id, Inventarplatz, …]: das gewählte Ding aus dem Inventar kommt auf den Boden,
  // der Fund ins Inventar. art 'boden' [art, id, platz] (Bodenstück), 'nimm' [art, id, platz, Fundplatz, itemId, n?] (Behälter), 'buendel' [art, id, platz]. Passt der Fund danach
  // immer noch nicht, wird alles zurückgelegt (Meldung, nichts geändert). Reichweite und Platz prüft der Server (wie bei 'aufheben', 'nimm', 'buendel').
  raum.onMessage('tausch', (c, a) => {
    const l = zuFuss(c); if (!l || l.aktion || !Array.isArray(a)) return;
    const art = String(a[0]), id = art === 'boden' ? zahl(a[1]) : String(a[1]), i = zahl(a[2]), p = l.inv.plaetze[i]; if (!p) return;
    if (art === 'boden') { const b = raum.boden.liste.get(id); if (!b || Math.hypot(b.x - l.x, b.z - l.z) > BODEN_REICHWEITE + 0.4 || (b.e ?? 0) !== (l.ebene ?? 0)) return; }
    else if (art !== 'nimm' && art !== 'buendel') return;
    const item = l.inv.nimm(i, Infinity); if (!item) return;
    let x = l.x + Math.sin(l.blick) * 0.9, z = l.z + Math.cos(l.blick) * 0.9;
    if (raum.welt.kollision.blockiert(x, z, 0.2, l.ebene ?? 0)) { x = l.x; z = l.z; }
    const weg = raum.boden.legeHin(item, x, z, l.ebene ?? 0); weg.keinAuto = true;
    let ok = false;
    if (art === 'boden') {
      const b = raum.boden.liste.get(id), k = l.inv.hinzu(b.item.id, b.item.n, b.item.mag); ok = k > 0;
      if (k >= b.item.n) raum.boden.entferne(b.id); else if (k > 0) { b.item.n -= k; raum.boden.senden('bd-', b.id); raum.boden.senden('bd', raum.boden.zeile(b)); }
      if (ok) c.send('meldung', `${GEGENSTAENDE[b.item.id].name} aufgenommen, ${GEGENSTAENDE[item.id].name} abgelegt`);
    } else if (art === 'nimm') ok = raum.behaelter.nehmen(c.sessionId, id, zahl(a[3]), String(a[4]), a[5] === undefined ? undefined : Number(a[5]));
    else ok = raum.buendel?.nimm(c.sessionId, id) ?? false;
    if (!ok) { raum.boden.entferne(weg.id); l.inv.hinzu(item.id, item.n, item.mag); c.send('meldung', 'Auch nach dem Ablegen passt der Fund nicht – nichts geändert'); }
    c.send('inv', invAus(l)); l.w.aenderung = true;
  });
  raum.onMessage('autoNehmen', (c, v) => { const l = raum.lauf.get(c.sessionId); if (l) l.autoNehmen = v === true || v === 1; });   // Munition/Verbände im Vorbeigehen aufnehmen
  raum.onMessage('fernglas', (c, an) => { const l = lauf(c); if (!l) return; an = !!an && !l.unten && l.fz == null; if (an && !(raum.einst?.spielart === 'gefecht' || raum.constructor.ausbildung || l.inv.zaehle('fernglas'))) return c.send('meldung', 'Du hast kein Fernglas'); l.fernglas = an; });   // 12.12. Fernglas vor den Augen (Flag-Bit 11)
  raum.onMessage('lampe', c => { const l = lauf(c); if (l) { if (!l.lampe && !l.inv.zaehle('taschenlampe')) return c.send('meldung', 'Du hast keine Taschenlampe'); l.lampe = !l.lampe; c.send('meldung', l.lampe ? 'Taschenlampe an' : 'Taschenlampe aus'); } });   // auch L meldet sich: am Tag sieht man das Licht kaum
}

// Taschenlampe: einmal aufgehoben, gehört sie dem Spieler (bleibt im Inventar); L schaltet. (Fehlt sie im Inventar, geht die Lampe aus.)
function lampeTick(l) { if (l.lampe && !l.inv.zaehle('taschenlampe')) l.lampe = false; }

export function m3Beitritt(raum, client, name, l) {
  if (!raum.stand) spielstandLaden(name, l); l.name = name;   // 11.12. Schießstand: ohne gesicherten Spielstand
  client.send('inv', invAus(l));
  client.send('versorgungEinst', { an: !!raum.einst.versorgung?.an });
  client.send('bzAlle', raum.behaelter.alleZustaende());
  client.send('bdAlle', raum.boden.alle());
}
export function m3Austritt(name, l) { if (l) spielstandSichern(name, l); }

function aktionFertig(raum, id, l, a) {
  const client = raum.clients.find(c => c.sessionId === id);
  if (a.art === 'durchsuchen') raum.behaelter.durchsucht(id, a.id);
  else if (a.art === 'barrikade') raum.barrikaden.gebaut(id, a.tuer);
  else if (a.art === 'klettern' && a.kf) raum.fensterKlettern?.drueber(id, a.kf);   // 0.99.50 durch ein zerschossenes Fenster (server/fensterklettern.mjs)
  else if (a.art === 'klettern') raum.barrikaden.drueber(id, a.tuer);
  else if (a.art === 'funk') raum.evak.starten(id);
  else if (a.art === 'befreien') raum.aufgaben.befreit(id, a.gid);
  else if (a.art === 'ladung') raum.endziel?.ladungFertig(id, a.nr);   // LVL3/4 Sprengladung am Frachter bzw. an der Raketenstellung
  else if (a.art === 'aufsitzen') raum.lkw?.einsteigen(id);   // 13.12. Transport-Lkw (server/lkwtransport.mjs)
  else if (a.art === 'treppenhaus') raum.hochdach?.fertig(id, a);   // LVL3 Kertsch: Hochhausdächer (server/hochdach.mjs)
  else if (a.art === 'leiter') raum.heli?.leiterFertig(id, a.was);   // 13.12. Steigleiter zum Hubschrauber auf dem Safehouse-Dach (server/hubschrauber.mjs)   // 0.94.0 Gefangene befreien (server/auftraege.mjs)
  else if (a.art === 'heilen') {
    if (!heilenFertig(l, a.id)) return;
    client?.send('meldung', GEGENSTAENDE[a.id].gegen ? `${GEGENSTAENDE[a.id].name} benutzt: Infektion geheilt` : `${GEGENSTAENDE[a.id].name} benutzt: ${Math.round(l.lp)} LP`);
    if (a.id === WIEDERBELEBEN_MIT) raum.medikitErsetzen();   // für jedes verbrauchte große Medikit liegt irgendwo ein neues
  }
  else if (a.art === 'aufheben' && a.tausch) { const t = waffeTauschen(raum, l, a.bid); if (t) client?.send('meldung', t); }
  else if (a.art === 'aufheben' && a.bids) {
    const namen = []; let voll = false;
    for (const bid of a.bids) {
      const b = raum.boden.liste.get(bid); if (!b) continue;
      const k = l.inv.hinzu(b.item.id, b.item.n, b.item.mag);
      if (k >= b.item.n) raum.boden.entferne(b.id); else { voll = true; if (k > 0) { b.item.n -= k; raum.boden.senden('bd-', b.id); raum.boden.senden('bd', raum.boden.zeile(b)); } }
      if (k > 0) namen.push(GEGENSTAENDE[b.item.id].name);
    }
    client?.send('meldung', namen.length ? `${namen.length > 3 ? namen.length + ' Dinge' : namen.join(', ')} aufgenommen${voll ? ' – Rest passt nicht' : ''}` : 'Kein Platz im Inventar');
  }
  else if (a.art === 'aufheben') {
    const b = raum.boden.liste.get(a.bid); if (!b) return;
    const k = l.inv.hinzu(b.item.id, b.item.n, b.item.mag);
    if (k >= b.item.n) raum.boden.entferne(b.id); else if (k > 0) { b.item.n -= k; raum.boden.senden('bd-', b.id); raum.boden.senden('bd', raum.boden.zeile(b)); }
    if (k > 0) client?.send('meldung', `${GEGENSTAENDE[b.item.id].name} aufgenommen`); else client?.send('meldung', 'Kein Platz im Inventar');
  }
  l.w.aenderung = true;
}

// Paket 3: Bodenwaffe b auf ihren Waffenplatz, die bisherige dort an b's Stelle ablegen; der Platz kommt in die Hand. Liefert den Meldetext oder null
export function waffeTauschen(raum, l, bid) {
  const b = raum.boden.liste.get(bid); if (!b || GEGENSTAENDE[b.item.id]?.typ !== 'waffe') return null;
  const w = l.w, platz = waffenPlatz(b.item.id), alt = w.plaetze[platz];
  w.plaetze[platz] = { art: b.item.id, mag: b.item.mag ?? 0 };
  if (b.item.n > 1) { b.item.n--; raum.boden.senden('bd-', b.id); raum.boden.senden('bd', raum.boden.zeile(b)); } else raum.boden.entferne(b.id);
  if (alt) { raum.boden.legeHin({ id: alt.art, n: 1, mag: alt.mag }, b.x, b.z, b.e ?? 0).keinAuto = true; merken(l, alt.art); }   // nicht gleich wieder automatisch anlegen
  w.aktiv = platz + 1; w.nachladenT = 0; w.aenderung = true;
  return alt ? `${WAFFEN[b.item.id]?.name ?? GEGENSTAENDE[b.item.id].name} genommen, ${WAFFEN[alt.art]?.name ?? alt.art} liegen gelassen` : `${WAFFEN[b.item.id]?.name ?? GEGENSTAENDE[b.item.id].name} genommen`;
}

export function m3Schritt(raum, dt) {
  raum.behaelter.schritt(dt); raum.boden.schritt(dt);
  aktionenSchritt(raum, dt, (id, l, a) => aktionFertig(raum, id, l, a));
  raum.m3AutoT = (raum.m3AutoT ?? 0) + dt; const auto = raum.m3AutoT >= AUTO_TAKT; if (auto) raum.m3AutoT = 0;
  for (const [id, l] of raum.lauf) {
    lampeTick(l);
    if (auto && l.autoNehmen) { const t = autoNehmen(raum.boden, l); if (t.length) { raum.clientSenden(id, 'meldung', t.join(' · ')); l.w.aenderung = true; } }
    if (l.inv.angelegt) { raum.clientSenden(id, 'meldung', l.inv.angelegt); l.inv.angelegt = null; }
    if (l.inv.geaendert && !l.bot && !l.afkBot) { const t = autoWaffen(l); if (t) raum.clientSenden(id, 'meldung', t); }   // 0.84.2 Waffen von selbst anlegen
    if (l.inv.geaendert) { l.inv.geaendert = false; raum.clientSenden(id, 'inv', invAus(l)); l.w.aenderung = true; }
  }
}
export { aktionAbbrechen };
