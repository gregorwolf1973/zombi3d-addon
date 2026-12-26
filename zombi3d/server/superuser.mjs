// Superuser (Testzugang): Anmeldung per Passwort beim Beitritt (Option `testzugang`) oder im Spiel (Nachricht 'suAnmelden', Esc-Menü) und Testbefehle (Nachricht 'su').
// Aus dem 2D-Vorbild (zombies-addon/zombies/server/superuser.mjs) übernommen: Das Passwort steht NIRGENDS im Code, gespeichert wird nur der scrypt-Hash
// in den Einstellungen (Verwaltung → „Superuser-Passwort“, einstellungen.json → superuserHash). Ohne Hash gibt es keinen Superuser.
import { frontQuer, frontPunkt, linieAn } from '../gemeinsam/front.mjs';
import { ZIELARTEN, FAHRZEUGE, FAHRKLASSE } from '../gemeinsam/fahrzeuge.mjs';
import { BOSS_ARTEN } from '../gemeinsam/boss.mjs';
import crypto from 'node:crypto';
import { WAFFEN, MUNITIONSARTEN, UNTERLAUF, waffenPlatz } from '../gemeinsam/waffen.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { SPIELER_LP } from '../gemeinsam/regeln.mjs';
import { STUETZ } from './stuetzpunkt.mjs';
import { mitteVon, pktText } from '../gemeinsam/gitter.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { aufstehenLassen } from './leben.mjs';
import { merken } from './autowaffen.mjs';
import { AUFTRAG_ARTEN } from './auftraege.mjs';
import { SPRUNG_DYN, SPRUNG_ZOMBIES, dynZiel, festOrt, FEST_ORTE } from './sprungziele.mjs';
import { sprungListe, sprungPunkt, blickZu } from './sprungorte.mjs';
import { paradeUmschalten } from './parade.mjs';
import { testBefehl } from './schleppen.mjs';
import { standGrenze, standZiel, standSchuetzen, standSchuetzenWeg, standZieleWeg, standFeuerUmschalten, standWindSetzen, standWracksWeg } from './schiessstand.mjs';

// ---------- Hash ----------
export const SU_MAX_LAENGE = 200, SU_MIN_LAENGE = 8;
export function hashe(passwort) {
  const salz = crypto.randomBytes(16);
  const h = crypto.scryptSync(String(passwort).slice(0, SU_MAX_LAENGE), salz, 32);
  return `scrypt$${salz.toString('hex')}$${h.toString('hex')}`;
}
export function hashGueltig(s) { return typeof s === 'string' && /^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/.test(s); }
// zeitkonstanter Vergleich; ohne gültigen Hash immer false
export function pruefe(passwort, hash) {
  if (!hashGueltig(hash) || typeof passwort !== 'string' || !passwort) return false;
  const [, salz, soll] = hash.split('$');
  const ist = crypto.scryptSync(passwort.slice(0, SU_MAX_LAENGE), Buffer.from(salz, 'hex'), 32);
  return crypto.timingSafeEqual(ist, Buffer.from(soll, 'hex'));
}

// ---------- Fehlversuche: höchstens 5 je Minute je Schlüssel (IP, Name) ----------
const versuche = new Map();
const FENSTER = 60000, MAX_FEHL = 5;
export function begrenzungZuruecksetzen() { versuche.clear(); }
const frisch = k => { const j = Date.now(), l = (versuche.get(k) ?? []).filter(t => j - t < FENSTER); if (l.length) versuche.set(k, l); else versuche.delete(k); return l; };
export const gesperrt = schluessel => schluessel.some(k => k && frisch(k).length >= MAX_FEHL);
export const fehlversuch = schluessel => { for (const k of schluessel) if (k) versuche.set(k, [...frisch(k), Date.now()]); };

// Schlüssel der Fehlversuch-Begrenzung: IP und Name
export const schluesselFuer = (ip, name) => [ip ? 'ip:' + ip : 'ohne-ip', 'name:' + String(name).toLowerCase()];

// Anmeldung prüfen: { su: bool, grund?, art? } (art: keins | gesperrt | falsch); versucht wird nur, wenn der Client ein Passwort mitschickt
export function anmelden(hash, passwort, schluessel = []) {
  if (typeof passwort !== 'string' || !passwort) return { su: false };
  if (!hashGueltig(hash)) return { su: false, art: 'keins', grund: 'Es ist kein Superuser-Passwort eingerichtet (Verwaltung)' };
  if (gesperrt(schluessel)) return { su: false, art: 'gesperrt', grund: 'Zu viele Fehlversuche – bitte eine Minute warten' };
  if (pruefe(passwort, hash) || (passwort.trim() !== passwort && pruefe(passwort.trim(), hash))) return { su: true };   // Handy-Tastaturen hängen gern ein Leerzeichen an
  fehlversuch(schluessel);
  return { su: false, art: 'falsch', grund: 'Falsches Passwort' };
}

// ---------- Freischalten ----------
// Superuser haben immer eine Taschenlampe (bei der Anmeldung und nach dem Neustart der Runde)
export function ausruesten(lauf) { if (lauf.inv && !lauf.inv.zaehle('taschenlampe')) lauf.inv.hinzu('taschenlampe', 1); }
// nach jeder Anmeldung (Start oder im Spiel) ist „unverwundbar“ gleich an
export function freischalten(client, lauf, name) {
  lauf.su = true; lauf.suUnsterblich = true;
  ausruesten(lauf);
  console.log(`[Superuser] ${name ?? client.sessionId} hat sich angemeldet`);
  client.send('su', status(lauf));
}
// Anmeldung aus dem laufenden Spiel (Nachricht 'suAnmelden'): dieselbe Prüfung und Begrenzung wie beim Beitritt
export function imSpiel(raum, client, hash, passwort) {
  const l = raum.lauf.get(client.sessionId); if (!l || typeof passwort !== 'string' || !passwort) return;
  if (l.su) { client.send('su', status(l)); return; }
  const name = raum.state.spieler.get(client.sessionId)?.name, r = anmelden(hash, passwort, l.suSchluessel ?? schluesselFuer(null, name));
  if (r.su) return freischalten(client, l, name);
  console.log(`[Superuser] Anmeldung von ${name} abgelehnt: ${r.grund}`);
  client.send('suAbgelehnt', { art: r.art, grund: r.grund });
}

// ---------- Befehle (Testmenü im Spiel, nur für angemeldete Superuser) ----------
// 24.12. Sprung während des Einflugs im A400M: der Spieler verlässt die Maschine (sonst blieb die Kamera am Flugzeug); im NH90 geht kein Sprung
const vomFlug = (raum, id, l) => { if (l.anBord) raum.transportflug?.ueberspringen(id); };
const imHeli = (raum, id, l) => !!l.anBord && !raum.transportflug?.insassen.has(id);
export const SU_BEFEHLE = ['status', 'unsterblich', 'auffuellen', 'horde', 'zombies_weg', 'schluessel', 'waffe', 'munition', 'bundeswehr', 'uhrzeit', 'wetterlage', 'boss', 'einschlag', 'trupp', 'drohne', 'ziel', 'aufklaerung', 'verstaerkung', 'kolonne', 'fahrzeug', 'grossangriff', 'einbruch', 'einbruchlkw', 'a400', 'gegenstoss', 'vorstoss', 'haeuserkampf', 'fahrzeugwache', 'streife', 'auftrag', 'unsichtbar', 'springen', 'gedanken', 'ort', 'bueffel', 'sprungliste', 'punkt'];
const vorrat = art => (WAFFEN[art] ? WAFFEN[art].magazin * 4 : 4);
export const status = lauf => ({ an: true, unsterblich: !!lauf?.suUnsterblich, unsichtbar: !!lauf?.suUnsichtbar, gedanken: !!lauf?.suGedanken, ...(lauf?.stand ? { stand: true } : {}) });   // 11.12. stand: Menü als Schießstand-Menü
// 11.12. Schießstand (server/schiessstand.mjs): diese Befehle hat dort jeder, ohne Anmeldung – und auch Superuser nur diese (Springen/Orte führten aus dem Stand)
export const STAND_BEFEHLE = ['status', 'unsterblich', 'unsichtbar', 'auffuellen', 'horde', 'boss', 'zombies_weg', 'schluessel', 'waffe', 'munition', 'uhrzeit', 'wetterlage', 'trupp', 'drohne', 'ziel', 'verstaerkung', 'fahrzeug', 'aufraeumen', 'standziel', 'standschuetzen', 'standfeuer', 'standwind', 'parade', 'wrackweg'];   // 0.99.18 gedanken   // 0.95.0 unsichtbar
export const SU_WAFFEN = ['pistole', 'gewehr', 'schrot', 'armbrust', 'ak', 'akgp', 'pkm', 'mg3', 'mg5', 'g28', 'scharf', 'rpg7', 'panzerfaust', 'gl40', 'granate', 'molotow', 'messer', 'schlaeger', 'schalldaempfer', 'splitterweste', 'schutzweste', 'helm'];

// Waffenwahl im Testmenü: ausrüsten und in die Hand nehmen; die ersetzte Waffe kommt ins Inventar (ist es voll, verfällt sie). Schalldämpfer: an/ab
export function waffeGeben(l, art, westeMax = 100) {
  const w = l.w; w.aenderung = true;
  if (art === 'schalldaempfer') { w.daempfer = !w.daempfer; return `Schalldämpfer (Pistole): ${w.daempfer ? 'an' : 'aus'}`; }
  const g = GEGENSTAENDE[art], name = art === 'gewehr' ? 'Sturmgewehr' : g.name;
  if (g.typ === 'helm') { const alt = l.w.helm; l.w.helm = { id: art, halt: 100 }; if (alt && alt.id !== art) l.inv.hinzu(alt.id, 1, Math.round(alt.halt)); return `${g.name} aufgesetzt`; }
  if (g.typ === 'weste') { const alt = l.w.weste; l.w.weste = { id: art, halt: westeMax }; if (alt && alt.id !== art) l.inv.hinzu(alt.id, 1, Math.round(alt.halt)); return `${g.name} angezogen`; }
  if (g.typ === 'wurf') return l.inv.hinzu(art, 4) > 0 ? `${name} erhalten` : 'Inventar voll';
  let weg = '';
  const ablegen = (id, mag) => { if (l.inv.hinzu(id, 1, mag) < 1) weg = ` (Inventar voll: ${GEGENSTAENDE[id].name} verworfen)`; };
  if (g.typ === 'nahkampf') {
    if (w.nahkampf && w.nahkampf !== art) ablegen(w.nahkampf);
    w.nahkampf = art; w.aktiv = 0;
  } else {
    const platz = waffenPlatz(art), alt = w.plaetze[platz], wd = WAFFEN[art];
    if (alt && alt.art !== art) ablegen(alt.art, alt.mag);
    w.plaetze[platz] = { art, mag: wd.magazin }; w.aktiv = platz + 1; const uw = UNTERLAUF[art]; if (uw) { w.plaetze[platz].werfer = { art: uw, mag: 1 }; w.munition[WAFFEN[uw].munition] = Math.max(w.munition[WAFFEN[uw].munition] ?? 0, 10); }
    w.munition[wd.munition] = Math.max(w.munition[wd.munition], wd.munition === 'rakete' ? 6 : wd.magazin > 1 ? Math.min(150, wd.magazin * 2) : 10);
  }
  w.nachladenT = 0;
  return `${name} in der Hand${weg}`;
}

// führt einen Befehl aus; Rückgabe = Meldung an den Superuser (Text) oder null. Wer nicht Superuser ist, bekommt nichts.
// 0.95.0 Sprungziele des Testmenüs: { x, z, text } oder null („nichts aktiv“). Gesucht wird, was dem Spieler am nächsten ist.
export const SPRUNG_ARTEN = ['gross_n', 'gross_bw', 'angriff_n', 'angriff_bw', 'stuetzpunkt', 'wald'];   // 0.96.0 dazu der Bundeswehr-Stützpunkt
export function sprungZiel(raum, l, art) {
  const nah = liste => liste.reduce((b, o) => { const d = Math.hypot(o.x - l.x, o.z - l.z); return !b || d < b.d ? { ...o, d } : b; }, null);
  const mitte = (o, text) => o && { x: o.x, z: o.z, text };
  const L = raum.grossangriff?.lauf;
  if (art === 'gross_n') {   // laufender Großangriff der Seite N: Kolonne, sonst Trupp, sonst die Linie
    const o = (L?.stellen ?? []).map(s => { const g = s.K?.glieder.find(q => !q.platt) ?? s.trupp?.glieder?.find(q => !q.tot) ?? null; return { x: g?.x ?? s.auf.x, z: g?.z ?? s.auf.z }; });
    return mitte(nah(o), 'Beim Großangriff (N)');
  }
  if (art === 'gross_bw') {   // Gegenstoß der Bundeswehr (Kolonne, sonst Linie der Stelle)
    const G = L?.gegen; if (!G || G.fehl) return null;
    const g = G.K?.glieder.find(q => !q.platt); const p = g ?? G.s?.auf; return p ? { x: p.x, z: p.z, text: 'Beim Gegenstoß (BW)' } : null;
  }
  if (art === 'angriff_n') {   // nächster aktiver Feindtrupp (Soldaten der Seite N, nicht in Gefangenschaft/Stellung) oder nächste Feindkolonne
    const so = raum.gegner.soldaten('n').filter(z => !z.stellung).map(z => ({ x: z.x, z: z.z }));
    const ko = (raum.kolonnen?.liste ?? []).filter(K => K.seite === 'n').flatMap(K => K.glieder.filter(g => !g.platt && g.kolonne?.K === K).map(g => ({ x: g.x, z: g.z })));
    return mitte(nah([...so, ...ko]), 'Beim Angriff (N)');
  }
  if (art === 'angriff_bw') {   // nächste Soldaten oder Bots der Bundeswehr im Kampf (haben ein Ziel bzw. feuern)
    const so = raum.gegner.soldaten('bw').filter(z => z.ziel != null).map(z => ({ x: z.x, z: z.z }));
    const bo = [...raum.lauf.values()].filter(q => q !== l && q.bot && !q.unten && q.fz == null && (q.seite ?? 'bw') === 'bw' && q.zielt).map(q => ({ x: q.x, z: q.z }));
    return mitte(nah([...so, ...bo]), 'Beim Angriff (BW)');
  }
  if (art === 'stuetzpunkt') { const S = raum.stuetzpunkt, m = S?.aufgebaut && S.lage?.mitte; return m ? { x: m.x, z: m.z, text: 'Am Kaufland-Stützpunkt (' + S.pktText() + ')' } : null; }   // 0.96.0
  if (SPRUNG_DYN.includes(art)) return dynZiel(raum, l, art);   // 14.12. weitere Ziele (server/sprungziele.mjs)
  if (art === 'wald') { const m = mitteVon(STUETZ.wald, rahmen(raum.welt.meta)); return { x: m.x, z: m.z, text: 'Im Wald (Ausweichstellung Pkt ' + STUETZ.wald + ')' }; }   // 0.96.1
  return null;
}
// freier Platz 25–45 m um den Punkt (nicht in Häusern, nicht blockiert); Winkel zuerst zur bisherigen Position des Spielers (er bleibt „dahinter“)
// 0.99.53 Gregor: „Knöpfe, um mich in die großen Hallen zu versetzen – alle Orte einbinden“. Testmenü „Zeit und Orte“: ort:art:nummer
// art gross (0 Werkstatthalle BW, 1 Depot der Feindseite, 2 große Lagerhalle), gewerbe (Gewerbehallen von West nach Ost), safehouse
export const GROSS_REIHE = ['werkstatt', 'waffen', 'lager'], GROSS_NAME = { werkstatt: 'Werkstatthalle der Bundeswehr', waffen: 'Depot der Feindseite', lager: 'Große Lagerhalle' };
export function orte(innen) {
  const hs = innen?.haeuser ?? [], mitteX = h => (h.plan.bbox[0] + h.plan.bbox[2]) / 2;
  return {
    gross: GROSS_REIHE.map(a => hs.find(h => h.plan.gross === a)).filter(Boolean),
    gewerbe: hs.filter(h => h.plan.halle === 'gewerbe' && !h.plan.gross).sort((a, b) => mitteX(a) - mitteX(b)),
    safehouse: hs.filter(h => h.plan.lager),
  };
}
// freier Platz drinnen im Erdgeschoss, vom Eingang aus gesucht
export function platzDrinnen(raum, h) {
  const k = raum.welt.kollision, inn = raum.welt.innen, p = h.plan, e = p.eingang ?? [(p.bbox[0] + p.bbox[2]) / 2, (p.bbox[1] + p.bbox[3]) / 2];
  for (let r = 1; r <= 30; r += 1) for (let i = 0; i < 16; i++) {
    const w = i / 16 * Math.PI * 2, x = e[0] + Math.sin(w) * r, z = e[1] + Math.cos(w) * r;
    if (inn.hausAn(x, z) === h.k && !k.blockiert(x, z, 0.5, 0)) return { x, z };
  }
  return null;
}
export function offenerPlatz(raum, ort, l, [r0, r1, dr] = ort?.nah ? [4, 24, 4] : [25, 45, 5], eb = 0) {   // 14.12. ort.nah: dicht daneben (Mitspieler, Geschütze, Schießstand)
  const k = raum.welt.kollision, w0 = Math.atan2(l.x - ort.x, l.z - ort.z);
  for (let r = r0; r <= r1; r += dr) for (let i = 0; i < 16; i++) {
    const w = w0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) / 16 * Math.PI * 2, x = ort.x + Math.sin(w) * r, z = ort.z + Math.cos(w) * r;
    if (eb ? k.blockiert(x, z, 0.6, eb) : (k.blockiert(x, z, 0.6) || (raum.welt.innen?.hausAn(x, z) ?? -1) >= 0)) continue;
    return { x, z };
  }
  return null;
}
export function befehl(raum, client, m) {
  const id = client.sessionId, l = raum.lauf.get(id);   // 24.12. id fehlte seit 0.88.0: „Drohnen“ und „Aufklärungsdrohne“ brachen mit einem Fehler ab
  if (!(l?.su || raum.stand) || !m || typeof m !== 'object') return null;
  const b = String(m.befehl ?? '');
  if (raum.stand ? !STAND_BEFEHLE.includes(b) : !SU_BEFEHLE.includes(b)) return raum.stand ? 'Gibt es in der Gefechtsausbildung nicht' : 'Unbekannter Befehl';
  if (b === 'status') return null;   // nur Zustand abfragen (der Raum schickt ihn nach jedem Befehl)
  console.log(`[${raum.stand ? 'Gefechtsausbildung' : 'Superuser'}] ${l.name ?? client.sessionId}: ${b}`);
  const krieg = raum.einst.spielart === 'gefecht';
  if (krieg ? ['horde', 'boss', 'zombies_weg'].includes(b) : ['einschlag', 'trupp', 'drohne', 'ziel', 'aufklaerung', 'verstaerkung', 'kolonne', 'grossangriff', 'einbruch', 'einbruchlkw', 'a400', 'gegenstoss', 'vorstoss', 'haeuserkampf', 'fahrzeugwache', 'streife', 'auftrag'].includes(b)) return 'Das gibt es in dieser Spielart nicht';
  if (raum.stand) { const nein = standGrenze(raum, b); if (nein) return nein; }
  switch (b) {
    case 'aufraeumen': {   // 11.12. Schießstand: alle Zombies, Soldaten und Zielpanzer weg (standZieleWeg)
      const n = [...raum.zombies.liste.values()].filter(z => !z.tot).length; raum.zombies.liste.clear(); raum.gegner.trupps = []; if (raum.stand) standSchuetzenWeg(raum);   // 12.12. Gregor: auch die Schützen samt Nachschub
      const p = raum.stand ? standZieleWeg(raum) : 0;   // 11.12. auch die Zielpanzer
      return n || p ? `${n ? n + ' Gegner' : ''}${n && p ? ' und ' : ''}${p ? p + ' Zielpanzer' : ''} entfernt` : 'Nichts zum Aufräumen';
    }
    case 'standziel': return standZiel(raum, l, m);   // 11.12. Zielpanzer auf der Schussbahn (server/schiessstand.mjs)
    case 'standschuetzen': return standSchuetzen(raum, l, m);   // 12.12. Gregor: feindliche Schützen 100–400 m, stehen/gehen/laufen
    case 'standfeuer': return standFeuerUmschalten(raum);
    case 'standwind': return standWindSetzen(raum, m.wert);   // 11.12. Wind des Stands für alle
    case 'wrackweg': return standWracksWeg(raum);
    case 'parade': return raum.stand ? paradeUmschalten(raum) : 'Die Parade gibt es nur in der Gefechtsausbildung';   // 14.12. Gregor: Parade auf der B11   // 11.12. Schießstand: alle Wracks entfernen
    case 'einschlag': {   // 0.69.0: Einschlag in Blickrichtung (zum Ausprobieren), groesse 1–3
      const s = [1, 2, 3].includes(Number(m.groesse)) ? Number(m.groesse) : 2, p = raum.einschlaege.zielPunkt(l, s, Number(m.abstand) > 0 ? Math.min(60, Number(m.abstand)) : null);
      raum.einschlaege.ausloesen(p[0], p[1], p[2], s);
      return null;
    }
    case 'trupp': {   // 0.70.0: feindlichen Trupp 45 m entfernt rufen (zum Testen)
      const seite = l.seite === 'n' ? 'bw' : 'n', da = raum.gegner.spieler(seite); raum.gegner.ohneGrenze = true; const n = raum.gegner.trupp(da.size ? da : new Map([[client.sessionId, l]]), raum.einst.truppen.trupp, 45, false, false, seite); raum.gegner.ohneGrenze = false;   // 0.77.0 ein Trupp der anderen Seite
      return n ? `Feindlicher Trupp: ${n} Mann` : 'Kein Platz für einen Trupp gefunden';
    }
    case 'kolonne': {   // 0.82.0 Panzerkolonne der anderen Seite, 250–550 m Anfahrt
      const K = raum.kolonnen.starten(l.seite === 'n' ? 'bw' : 'n', l, [250, 550]); return K ? 'Feindliche Panzerkolonne im Anmarsch' : 'Keine Anfahrt gefunden';
    }
    case 'einbruch': {   // 13.12. Einbruch weit weg an der Front, dazu der NH90 aufs Safehouse-Dach (server/hubschrauber.mjs)
      raum.grossangriff.lauf = null; raum.heli.neuStart(); raum.lkw.neuStart(); const n = raum.grossangriff.starten(null, { weit: true, mittel: 'heli' }), L = raum.grossangriff.lauf;
      return n ? `Einbruch bei ${L.pkt} an ${n} Stellen${raum.heli.h ? ' – NH90 im Anflug aufs Dach' : ' – kein Landeplatz für den Hubschrauber'}` : 'Kein Angriffsweg gefunden';
    }
    case 'a400': {   // 19.12. A400M sofort anfliegen lassen (server/transportflug.mjs)
      const T = raum.transportflug, e = T.rufen(); return e === 'fliegt' ? `A400M im Anflug auf ${T.bahn.ort ?? 'die Wiese'} (${T.f.pkt})` : e ? 'Feindpanzer an der Landebahn: Der A400M wartet, bis der Panzerabwehrtrupp ihn weggeräumt hat' : 'In diesem Level gibt es keine Landebahn für den A400M';
    }
    case 'einbruchlkw': {   // 13.12. dasselbe mit dem Transport-Lkw (server/lkwtransport.mjs)
      raum.grossangriff.lauf = null; raum.heli.neuStart(); raum.lkw.neuStart(); const n = raum.grossangriff.starten(null, { weit: true, mittel: 'lkw' }), L = raum.grossangriff.lauf;
      return n ? `Einbruch bei ${L.pkt} an ${n} Stellen${raum.lkw.t ? ' – Transport-Lkw auf dem Weg zum Haupteingang' : ' – kein Straßenweg für den Lkw'}` : 'Kein Angriffsweg gefunden';
    }
    case 'grossangriff': {   // 0.89.0 Großangriff der Seite N um den Spieler herum
      if (raum.linie?.an) { raum.grossangriff.lauf = null; raum.linie.vorb = null; return raum.linie.vorbereiten() ? `Feuervorbereitung auf die Stützpunkte, danach Angriff an ${raum.linie.vorb.gassen.length} Gassen` : 'Keine Gasse gefunden'; }   // 20.12. LVL2 Stufe 5 (server/linie.mjs)
      raum.grossangriff.lauf = null; const n = raum.grossangriff.starten(l); return n ? `Großangriff an ${n} Stellen` : 'Kein Angriffsweg gefunden';
    }
    case 'auftrag': {   // 0.94.0 Auftrag sofort starten (zerstoeren, halten, abholen, gefangene, halle; Paket 4: beschuetzen, konvoi) oder 'erledigen' (alle offenen gelten als erfüllt)
      const A = raum.aufgaben; if ((l.seite ?? 'bw') === 'n') return 'Aufträge gibt es nur für die Bundeswehr';
      if (m.art === 'erledigen') { const n = A.erledigen(); return n ? `${n === 1 ? 'Auftrag' : n + ' Aufträge'} erledigt` : 'Kein Auftrag offen'; }
      if (!AUFTRAG_ARTEN.includes(m.art)) return 'Unbekannter Auftrag';
      A.platzMachen(m.art); const a = A.ziehen(m.art); if (!a) return m.art === 'halle' ? 'Keine Großhalle in der Nähe' : 'Auftrag nicht möglich (kein Ziel gefunden)';
      A.t = 1; return null;
    }
    case 'gegenstoss': {   // 0.89.0 Gegenstoß der Bundeswehr (gegen den laufenden Großangriff, sonst auf die Linie vor dem Spieler)
      const G = raum.grossangriff, f = raum.gegner.front, q = frontQuer(f, l), s = G.lauf?.stellen?.[0] ?? { q, auf: frontPunkt(f, linieAn(f, q), q) };
      const g = G.gegenstoss(G.lauf ? null : s); if (g && G.lauf) G.lauf.gegen = g; return g ? `Gegenstoß: ${g.K ? 'Leopard und Marder, ' : ''}${g.m} Mann` : 'Kein Weg für den Gegenstoß';
    }
    case 'vorstoss': {   // 0.97.0 Panzer mit Infanterie rückt vor: je einer der Bundeswehr (Infanterie im Gänsemarsch dahinter) und der Seite N (Infanterie sitzt auf) auf den Spieler zu
      const V = raum.vorruecken, a = V.starten('bw', l), b = V.starten('n', l, { mit: true });
      return a || b ? `Vorstoß: ${a ? 'Bundeswehr' : ''}${a && b ? ' und ' : ''}${b ? 'Seite N' : ''}` : 'Keine Anfahrt gefunden';
    }
    case 'haeuserkampf': {   // 0.99.0 Sturm auf das nächste besetzte Haus in Sichtweite (angreifen lässt die Seite, die das Haus nicht hält)
      return raum.haeuserkampf.vonSpieler(l);
    }
    case 'fahrzeugwache': {   // 0.99.0 das nächste verlassene Militärfahrzeug im Umkreis von 150 m wird sofort von der Gegenseite bewacht
      return raum.fahrzeugwache.vonSpieler(l);
    }
    case 'streife': {   // 0.99.0 Zwei-Mann-Streife auf einem Rundweg um den Spieler (Seite des Gebiets, in dem er steht), sofort aufgestellt
      return raum.streifen.vonSpieler(l);
    }
    case 'verstaerkung': {   // 0.81.0 Trupp der eigenen Seite 25 m hinter dem Spieler; er geht auf die Soldaten der anderen Seite los
      const seite = l.seite === 'n' ? 'n' : 'bw', n = raum.gegner.verstaerkung(l, seite, raum.einst.truppen.trupp);
      return n ? `Eigener Trupp: ${n} Mann` : 'Kein Platz für einen Trupp gefunden';
    }
    case 'aufklaerung': {   // 0.80.0 feindliche Aufklärungsdrohne rufen
      const d = raum.aufklaerung.starten(l.seite === 'n' ? 'bw' : 'n'); if (d) d.ziel = id; return d ? 'Feindliche Aufklärungsdrohne im Anflug' : 'Kein Ziel';
    }
    case 'drohne': {   // 0.88.0 art: fpv (2), abfang (2), beob (1)
      const art = ['fpv', 'abfang', 'beob'].includes(m.art) ? m.art : 'fpv', D = raum.drohnen; D.setzen(l, art, D.stand(l, art) + (art === 'beob' ? 1 : 2)); D.vorrat(id, l);
      return art === 'fpv' ? null : (art === 'beob' ? 'Beobachtungsdrohne (Taste O)' : 'Abfangdrohnen (Taste J)');
    }
    case 'ziel': {   // 0.72.0: ein feindliches Fahrzeug in die Nähe stellen
      const art = ZIELARTEN[m.ziel] ?? 't80'; return raum.einst.spielart === 'gefecht' && raum.drohnen.zielSetzen(art, l) ? null : 'Kein Platz oder alle schon aufgestellt';
    }
    case 'bueffel': return testBefehl(raum, l, String(m.art ?? ''));   // 22.12. Bergepanzer: aufstellen, anhängen, lösen, Schild, Kran, liegenbleiben, instand setzen
    case 'fahrzeug': {   // 0.87.0 eigenes oder ziviles Fahrzeug (Art) in die Nähe stellen: ein freies vom Posten, sonst ein abgestelltes weit weg
      const art = String(m.art ?? ''), F = FAHRZEUGE[art]; if (!F || (F.ziel && !FAHRKLASSE[art])) return 'Unbekanntes Fahrzeug';   // 0.89.0 Puma, Skyranger: Ziele, aber fahrbar
      const fern = g => [...raum.lauf.values()].every(p => Math.hypot(p.x - g.x, p.z - g.z) > 150);
      const f = raum.fahr.liste.find(g => g.art === art && g.nr !== undefined && !g.schema && !g.platt) ?? raum.fahr.liste.find(g => g.art === art && !g.platt && !g.insassen?.length && !g.kolonne && fern(g));
      return f && raum.drohnen.zielSetzen(art, l, f) ? null : 'Kein freies Fahrzeug oder kein Platz';
    }
    case 'waffe': {   // 23.12. gilt als selbst gewählt: sonst holte die Waffenautomatik (server/autowaffen.mjs) sofort die bisherige zurück
      if (!SU_WAFFEN.includes(m.art)) return 'Unbekannte Waffe';
      const text = waffeGeben(l, m.art, raum.einst.westen?.haltbarkeit); l.w.handwahl = m.art; merken(l); return text;
    }
    case 'munition': {   // je Art bis zu vier Magazine (was nicht ins Inventar passt, verfällt)
      for (const art of MUNITIONSARTEN) l.w.munition[art] = Math.max(l.w.munition[art], vorrat(art));
      l.w.aenderung = true;
      return MUNITIONSARTEN.every(art => l.w.munition[art] >= vorrat(art)) ? 'Munition für alle Waffen erhalten' : 'Munition erhalten – Inventar voll, nicht alles passt';
    }
    case 'gedanken':   // 0.99.18 Gregor: über jedem Bot steht, was er gerade tut (server/bots.mjs sendet 'bg')
      l.suGedanken = !l.suGedanken; return l.suGedanken ? 'Bot-Gedanken: an' : 'Bot-Gedanken: aus';
    case 'unsichtbar':   // 0.95.0 Gregor: Feinde, Zombies, Drohnen und Panzer sehen und beschießen den Spieler nicht (Flag suUnsichtbar, an den Zielwahlen der KI abgefragt)
      l.suUnsichtbar = !l.suUnsichtbar; return l.suUnsichtbar ? 'Unsichtbar: an' : 'Unsichtbar: aus';
    case 'springen': {   // 0.95.0 art: gross_n, gross_bw, angriff_n, angriff_bw – 25 m daneben/dahinter an einen offenen Platz
      if (l.fz != null || imHeli(raum, id, l)) return 'Erst aussteigen';
      if (!krieg && !SPRUNG_ZOMBIES.includes(m.art)) return 'Das gibt es in dieser Spielart nicht';   // 14.12. Zombies: nur Horde, Boss, Evakuierung, Mitspieler
      const ort = sprungZiel(raum, l, m.art); if (!ort) return 'Nichts aktiv';
      const p = offenerPlatz(raum, ort, l); if (!p) return 'Kein freier Platz dort';
      vomFlug(raum, id, l); l.x = p.x; l.z = p.z; l.ebene = 0; l.queue.length = 0; l.versteckt = false;
      { const w = blickZu(p, ort); if (w != null) raum.clientSenden?.(id, 'sprungblick', w); }
      return ort.text;
    }
    case 'sprungliste': raum.clientSenden(id, 'sprungliste', sprungListe(raum, l)); return null;   // 24.12. Sprungpunkte dieses Levels fürs Menü (server/sprungorte.mjs)
    case 'punkt': {   // 24.12. zu einem Punkt der Liste oder „Pkt 1008“
      if (l.fz != null || imHeli(raum, id, l)) return 'Erst aussteigen';
      const s = sprungPunkt(raum, l, String(m.art ?? '').slice(0, 20)); if (typeof s === 'string') return s;
      vomFlug(raum, id, l); l.x = s.p.x; l.z = s.p.z; l.ebene = s.eb; l.queue.length = 0; l.versteckt = false; if (s.blick != null) raum.clientSenden(id, 'sprungblick', s.blick);
      return s.text;
    }
    case 'ort': {   // 0.99.53 in eine Halle bzw. ins Safehouse (drinnen, Erdgeschoss)
      if (l.fz != null || imHeli(raum, id, l)) return 'Erst aussteigen';
      if (FEST_ORTE.includes(m.art)) {   // 14.12. feste Freiflächen (Schießstand-Wiese, Tiefgarage, Sanitätsstelle, Baustelle)
        const ort = festOrt(raum, m.art); if (!ort) return 'Diesen Ort gibt es nicht';
        const p = offenerPlatz(raum, ort, l, ort.nah ? [3, 20, 3] : undefined, ort.eb); if (!p) return 'Kein freier Platz dort';
        vomFlug(raum, id, l); l.x = p.x; l.z = p.z; l.ebene = ort.eb ?? 0; l.queue.length = 0; l.versteckt = false;
        return ort.text;
      }
      const h = orte(raum.welt.innen)[m.art]?.[Number(m.ziel) || 0]; if (!h) return 'Diesen Ort gibt es nicht';
      const p = platzDrinnen(raum, h); if (!p) return 'Kein freier Platz dort';
      vomFlug(raum, id, l); l.x = p.x; l.z = p.z; l.ebene = 0; l.queue.length = 0; l.versteckt = false;
      const name = m.art === 'gross' ? GROSS_NAME[h.plan.gross] : m.art === 'safehouse' ? 'Safehouse' : `Gewerbehalle ${(Number(m.ziel) || 0) + 1}`;
      return `${name} (${pktText(p.x, p.z, rahmen(raum.welt.meta))})`;
    }
    case 'unsterblich':
      l.suUnsterblich = !l.suUnsterblich;
      if (l.suUnsterblich && l.unten) { aufstehenLassen(l); raum.clientSenden(client.sessionId, 'belebt'); return 'Unverwundbar: an – wieder auf den Beinen'; }   // 0.84.1 wer am Boden liegt, steht auf
      return l.suUnsterblich ? 'Unverwundbar: an' : 'Unverwundbar: aus';
    case 'auffuellen': {
      l.lp = SPIELER_LP; l.durst = 100; l.hunger = 100;
      for (const p of l.w.plaetze.flatMap(q => (q?.werfer ? [q, q.werfer] : [q]))) {
        const wd = p && WAFFEN[p.art]; if (!wd) continue;
        p.mag = wd.magazin;
        if (MUNITIONSARTEN.includes(wd.munition)) l.w.munition[wd.munition] = Math.max(l.w.munition[wd.munition], wd.magazin * 4);   // Vorrat = Gegenstände im Inventar (was nicht passt, verfällt)
      }
      l.w.nachladenT = 0; l.w.aenderung = true;
      return 'Leben, Durst, Hunger und Munition aufgefüllt';
    }
    case 'horde': {
      const n = [10, 25, 50].includes(Number(m.groesse)) ? Number(m.groesse) : 10;
      const lebende = new Map([...raum.lauf].filter(([, q]) => !q.unten));
      const zs = raum.zombies, k = zs.horde(lebende, n, true);
      if (zs.gedeckelt) return `${k ? `Horde mit ${k} Zombies gestartet` : 'Keine Horde'} – Obergrenze von ${zs.deckel} Zombies erreicht`;
      return k ? `Horde mit ${k} Zombies gestartet` : 'Kein Platz für eine Horde gefunden';
    }
    case 'boss': {   // 0.65.0: einen Boss 25 m entfernt rufen (zum Testen); art 0 Brocken, 1 Dämon
      if (raum.boss.lebt()) return 'Es ist schon ein Boss unterwegs';
      const k = raum.welt.kollision;
      for (let r = 25; r <= 45; r += 5) for (let i = 0; i < 16; i++) {
        const w = l.blick + i / 16 * Math.PI * 2, x = l.x + Math.sin(w) * r, z = l.z + Math.cos(w) * r;
        if (k.blockiert(x, z, 1) || (raum.welt.innen?.hausAn(x, z) ?? -1) >= 0) continue;
        raum.boss.rufen(BOSS_ARTEN[Number(m.ziel)] ?? null, { x, z }); return 'Boss gerufen';
      }
      return 'Kein Platz für einen Boss gefunden';
    }
    case 'schluessel':   // Autoschlüssel zum Testen der Pkw (0.16.0)
      if (l.inv.zaehle('autoschluessel')) return 'Du hast schon einen Autoschlüssel';
      return l.inv.hinzu('autoschluessel', 1) ? 'Autoschlüssel erhalten' : 'Kein Platz im Inventar';
    case 'bundeswehr': {   // 0.51.3: zum Bundeswehrposten springen (Index wie welt/grenze.json posten: 0 Böhmerwaldstraße, 1 B 11 Süd, 2 B 11 Nord)
      const p = raum.welt.grenze?.posten?.[Number(m.ziel)]; if (!p) return 'Diesen Posten gibt es nicht';
      if (l.fz != null) return 'Erst aussteigen';
      const k = raum.welt.kollision;
      for (let r = 6; r <= 30; r += 3) for (let i = 0; i < 16; i++) {
        const w = i / 16 * Math.PI * 2, x = p.x + Math.sin(w) * r, z = p.z + Math.cos(w) * r;
        if (k.blockiert(x, z, 0.6) || (raum.welt.innen?.hausAn(x, z) ?? -1) >= 0) continue;
        l.x = x; l.z = z; l.ebene = 0; l.queue.length = 0; l.versteckt = false;
        return `Am Bundeswehrposten ${p.name}`;
      }
      return 'Kein freier Platz am Posten';
    }
    case 'uhrzeit': {   // 0.58.0: Spieluhr stellen (gilt für alle)
      const h = Number(m.ziel); if (![2, 7, 12, 17, 20, 23].includes(h)) return 'Diese Uhrzeit gibt es nicht';
      raum.zeit.stellen(h); raum.broadcast('zeit', raum.zeit.nachricht());
      return `Es ist jetzt ${h}:00 Uhr`;
    }
    case 'wetterlage': {   // 0.98.0 Gregor: Wetter für alle festlegen (echt = Verlauf) oder Schauer jetzt
      const art = String(m.art ?? 'echt'); if (!['echt', 'klar', 'bedeckt', 'trueb', 'schauer'].includes(art)) return 'Unbekannte Wetterlage';
      if (art === 'schauer') raum.zeit.schauerJetzt(); else raum.zeit.wetterLage(art);
      raum.broadcast('zeit', raum.zeit.nachricht());
      return art === 'schauer' ? 'Schauer jetzt (2 Minuten)' : `Wetterlage: ${art === 'echt' ? 'echt (Verlauf)' : art === 'trueb' ? 'trüb' : art}`;
    }
    case 'zombies_weg': {
      const n = raum.zombies.liste.size; raum.zombies.liste.clear();
      return `${n} Zombies entfernt`;
    }
  }
  return null;
}
