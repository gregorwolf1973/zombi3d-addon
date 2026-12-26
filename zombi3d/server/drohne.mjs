// 0.72.0 FPV-Drohne und feindliche Fahrzeuge als Ziele (nur Krieg).
// Client → Server: 'drohneStart', 'dr' [x, y, z in cm], 'drohneZuenden', 'drohneAbbruch'.
// Server → Client: 'dstart' [x, y, z in cm, übrig, Art] an den Piloten, 'dende' [grund], 'dstand' übrig (FPV), 'dvorrat' [fpv, abfang, beob], 'drp' [[sid, x, y, z in cm, Art], …] an alle.
// 0.88.0 Arten (gemeinsam/drohne.mjs DROHNEN_ARTEN): 'drohneStart' Art-Index; Abfangdrohne mit Annäherungszünder gegen Drohnen der anderen Seite;
// Beobachtungsdrohne: 'dmark' [x, z, r in cm] markiert Feinde (BEOB.marke s), 'dfeuer' [x, z in cm] fordert Artillerie an. Markierte gehen als 'mk' [[x, z in cm, Typ, Rest s]] an die eigene Seite.
import { vt } from '../gemeinsam/vorteile.mjs';   // 14.12. Vorteile aus der Ausbildung
import { funkSenden } from './funksenden.mjs';
import { FeindDrohnen } from './feinddrohnen.mjs';
import { jenseits } from '../gemeinsam/front.mjs';
import { DROHNE, DROHNEN, DROHNEN_ARTEN, DROHNEN_NAME, ABFANG, BEOB } from '../gemeinsam/drohne.mjs';
const LANCET_WEIT = 75;   // m: so weit schießen Bots und Soldaten auf Feinddrohnen vom Rechner (Flughöhe 55 m)
import { SEITE } from '../gemeinsam/front.mjs';
import { ZIELARTEN, FAHRNAME, zielSeite, zielAktiv, NUR_POOL } from '../gemeinsam/fahrzeuge.mjs';
import { schussBahn } from '../gemeinsam/kanone.mjs';
import { amPosten } from '../gemeinsam/postenpanzer.mjs';
import { abstandZurHuelle } from './fahren.mjs';
import { fahrzeugFrei } from '../gemeinsam/fahren.mjs';
import { UG } from '../gemeinsam/tiefgarage.mjs';

const POSTEN_NAHE = 25, SEND_TAKT = 0.1, ZIEL_NAH = 120, ZIEL_FERN = 320;
const POSTEN_FZ = ['puma', 'skyranger'];   // 0.89.0 stehen an den Bundeswehrposten bereit
const cm = v => Math.round(v * 100);

const zeitText = s => { const t = Math.ceil(s); return t >= 60 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} min` : `${t} s`; };   // 0.99.20

export class DrohnenSystem {
  constructor(raum, rnd = Math.random) {
    this.ki = new FeindDrohnen(raum, rnd);   // 0.99.114 Feinddrohnen auf Fahrzeuge
    this.raum = raum; this.rnd = rnd; this.sendT = 0; this.aufgestellt = false; this.gesendet = 0;
    raum.onMessage('drohneStart', (c, a) => this.start(c.sessionId, DROHNEN_ARTEN[Number(a)] ?? 'fpv'));
    raum.onMessage('dmark', (c, a) => this.markieren(c.sessionId, a));
    raum.onMessage('dfeuer', (c, a) => this.feuerAnfordern(c.sessionId, a));
    this.marken = new Map(); this.mkT = 0;
    raum.onMessage('dr', (c, a) => this.bewegung(c.sessionId, a));
    raum.onMessage('drohneZuenden', c => this.zuenden(c.sessionId));
    raum.onMessage('drohneAbbruch', c => this.ende(c.sessionId, 'abbruch'));
  }
  get krieg() { return this.raum.einst.spielart === 'gefecht'; }
  boden(x, z) { return this.raum.welt.gelaende.terrainAn(x, z); }
  get terrain() { return this._terrain ??= (x, z) => this.raum.welt.gelaende.terrainAn(x, z); }
  fuss(o) { return (o.ebene ?? 0) === 0 ? this.boden(o.x, o.z) : this.raum.welt.gelaende.hoeheAn(o.x, o.z, o.ebene); }   // 13.12. Boden unter einer Figur (Tiefgarage)
  stand(l, art = 'fpv') { return art === 'abfang' ? l.abfangD ?? ABFANG.jeLeben : art === 'beob' ? l.beobD ?? BEOB.jeLeben : l.drohnen ?? DROHNE.jeLeben; }
  setzen(l, art, n) { if (art === 'abfang') l.abfangD = n; else if (art === 'beob') l.beobD = n; else l.drohnen = n; }
  vorrat(sid, l) { this.raum.clientSenden(sid, 'dstand', this.stand(l)); this.raum.clientSenden(sid, 'dvorrat', DROHNEN_ARTEN.map(a => this.stand(l, a))); }
  start(sid, art = 'fpv') {
    const r = this.raum, l = r.lauf.get(sid), W = DROHNEN[art];
    if (!this.krieg || !l || !W || l.drohne || l.unten || l.fz != null || l.anBord || l.versteckt) return false;
    const tg = r.welt.gelaende.tg, tief = !!tg && (l.ebene === UG || !!tg.drohneHier(l.x, r.welt.gelaende.hoeheAn(l.x, l.z, l.ebene ?? 0) + 1.4, l.z, this.terrain));   // 13.12. Tiefgarage
    if (tief && art !== 'fpv') { r.clientSenden(sid, 'meldung', 'Unter der Erde fliegt nur die FPV-Drohne'); return false; }
    if (!tief && (r.welt.innen?.hausAn(l.x, l.z) ?? -1) >= 0) { r.clientSenden(sid, 'meldung', 'Drohne nur im Freien starten'); return false; }
    if (!tief && r.zeit?.stuermt?.()) { r.clientSenden(sid, 'meldung', 'Im Schneesturm hebt keine Drohne ab'); return false; }
    if (this.stand(l, art) <= 0) { r.clientSenden(sid, 'meldung', `Keine ${DROHNEN_NAME[art]} mehr – Nachschub an einem Bundeswehrposten`); return false; }
    this.setzen(l, art, this.stand(l, art) - 1);
    l.drohne = { art, x: l.x, y: tief ? r.welt.gelaende.hoeheAn(l.x, l.z, l.ebene ?? 0) + 1.4 : this.boden(l.x, l.z) + DROHNE.startHoehe, z: l.z, t: 0, seit: performance.now() };
    r.clientSenden(sid, 'dstart', [cm(l.drohne.x), cm(l.drohne.y), cm(l.drohne.z), this.stand(l, art), DROHNEN_ARTEN.indexOf(art)]);
    if (art === 'beob') this.artBereitSenden(sid);   // 0.99.20 Countdown bis die Artillerie wieder schießt (Drohnenanzeige)
    this.vorrat(sid, l);
    return true;
  }
  // neue Lage vom Piloten: Tempo und Reichweite begrenzen, den Weg dorthin auf Aufprall prüfen
  bewegung(sid, a) {
    const l = this.raum.lauf.get(sid), d = l?.drohne; if (!d || !Array.isArray(a)) return;
    let [x, y, z] = a.slice(0, 3).map(v => Number(v) / 100); if (![x, y, z].every(Number.isFinite)) return;
    const jetzt = performance.now(), dt = Math.min(1, (jetzt - d.seit) / 1000); d.seit = jetzt;
    const W = DROHNEN[d.art] ?? DROHNE, vf = 1 + vt(l.vt, 'dr', 'akku'), max = (W.schnell + W.steig) * dt + 2, weg = Math.hypot(x - d.x, y - d.y, z - d.z);
    if (weg > max) { const k = max / weg; x = d.x + (x - d.x) * k; y = d.y + (y - d.y) * k; z = d.z + (z - d.z) * k; }
    const fern = Math.hypot(x - l.x, z - l.z); if (fern > W.reichweite * vf) { x = l.x + (x - l.x) * W.reichweite * vf / fern; z = l.z + (z - l.z) * W.reichweite * vf / fern; }   // 14.12. Ausbildung Drohnen
    d.v = Math.hypot(x - d.x, y - d.y, z - d.z) / Math.max(dt, 0.02);   // Tempo für die Abwehr (schnell = schwer zu treffen)
    const treffer = this.aufprall(d, { x, y, z }, W.nah);
    Object.assign(d, treffer ?? { x, y, z });
    if (treffer) { if (d.art === 'beob') this.ende(sid, 'absturz'); else this.zuenden(sid); }
  }
  // 0.75.0 Soldaten schießen auf die Drohne: wer sie in Reichweite (Raumabstand) und frei (mit Höhe, durch Fenster) sieht; Rückgabe: der Schütze, der trifft, oder null
  abwehr(d, dt, seite = 'bw') {   // seite: die des Piloten – nur die andere Seite schießt (0.77.0)
    const r = this.raum, k = r.welt.kollision, g = r.welt.gelaende, boden = (x, z) => g.terrainAn(x, z), hoch = d.y - this.boden(d.x, d.z);
    const f = (d.v ?? 0) / DROHNE.schnell, tempoF = 1 - (1 - DROHNE.schnellF) * Math.min(1, f), hochF = hoch > DROHNE.hochAb && !d.lancet ? DROHNE.hochF : 1, reich = d.lancet ? LANCET_WEIT : DROHNE.abschussWeit;   // 24.12. Feinddrohnen fliegen höher, sollen für Bots aber nicht unerreichbar sein
    const kand = [];
    for (const z of r.zombies.liste.values()) {
      if (z.tot || !z.soldat || z.seite === seite) continue;
      const auge = g.hoeheAn(z.x, z.z, z.ebene ?? 0) + 1.55, w = Math.hypot(z.x - d.x, auge - d.y, z.z - d.z); if (w > reich) continue;
      const p = DROHNE.abschuss * (1 - w / reich) * tempoF * hochF; if (p <= 0) continue;
      kand.push({ z, p, auge });
    }
    for (const b of r.lauf.values()) {   // 0.88.0 Bots schießen auch
      if (!b.bot || b.unten || b.fz != null || (b.seite ?? SEITE.BW) === seite) continue;
      const auge = g.hoeheAn(b.x, b.z, b.ebene ?? 0) + 1.55, w = Math.hypot(b.x - d.x, auge - d.y, b.z - d.z); if (w > reich) continue;
      const p = DROHNE.abschuss * (1 - w / reich) * tempoF * hochF; if (p > 0) kand.push({ z: b, p, auge, bot: true });
    }
    if (!kand.length) return null;
    const summe = kand.reduce((s, c) => s + c.p, 0), faktor = Math.min(1, DROHNE.abschussMax / summe);
    for (const c of kand) {
      if (this.rnd() >= c.p * faktor * dt) continue;
      if (!k.durchsicht({ x: c.z.x, y: c.auge, z: c.z.z }, { x: d.x, y: d.y, z: d.z }, boden)) continue;
      return c.z;
    }
    return null;
  }
  // erster Aufprall auf dem Weg a → b (Boden, Haus, Baum, Fahrzeug, Soldat) oder null
  aufprall(a, b, nah = DROHNE.nah) {
    const r = this.raum, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz); if (L < 0.02) return null;
    for (const z of r.zombies.liste.values()) {   // dicht an einem Soldaten
      if (z.tot) continue;
      if (Math.abs(z.x - a.x) > L + 3 || Math.abs(z.z - a.z) > L + 3) continue; const fy = this.fuss(z);
      const t = Math.max(0, Math.min(1, ((z.x - a.x) * dx + (fy + 1.1 - a.y) * dy + (z.z - a.z) * dz) / (L * L)));
      const p = { x: a.x + dx * t, y: a.y + dy * t, z: a.z + dz * t };
      if (Math.hypot(p.x - z.x, p.y - fy - 1.1, p.z - z.z) < nah) return p;
    }
    const tb = r.welt.gelaende.tg?.drohneBahn(a, b, this.terrain); if (tb !== undefined) return tb;   // 13.12. im Hohlraum der Tiefgarage: Wände, Decke, Stützen, Autos
    const s = schussBahn({ m: [a.x, a.y, a.z], d: [dx / L, dy / L, dz / L], reichweite: L, kollision: r.welt.kollision, gelaende: r.welt.gelaende });
    return s.art === 'luft' ? null : { x: s.punkt[0], y: s.punkt[1], z: s.punkt[2] };
  }
  zuenden(sid) {
    const r = this.raum, l = r.lauf.get(sid), d = l?.drohne; if (!d) return false;
    if (d.art === 'beob') return false;   // trägt keine Ladung
    const { x, y, z } = d, hoch = y - this.boden(x, z);
    if (d.art === 'abfang') {   // 0.99.196 Gregor: die Abfangdrohne richtet am Boden keinen Schaden an (Panzer, Soldaten, Spieler, Bäume, Zäune)
      if (hoch < ABFANG.luft) { this.ende(sid, 'absturz'); return true; }   // gegen Fahrzeug, Haus oder Boden: sie zerschellt nur
      this.ende(sid, 'boom'); this.abfangWirkung(sid, l, x, y, z);
      r.broadcast('bum', { l: [[Math.round(x * 100), Math.round(y * 100), Math.round(z * 100), 1, Math.floor(Math.random() * 1e6), 0]], neu: 1 });   // nur das Bild der Luftdetonation, ohne Krater-Merkliste und Zerstörung
      return true;
    }
    this.ende(sid, 'boom');
    const unten = r.welt.gelaende.tg?.drohneHier(x, y, z, this.terrain), eb = unten?.eb ?? 0, hz = unten ? y - unten.lo + 0.3 : hoch;   // 13.12. Tiefgarage: nur Bild und Lärm, kein Krater; Wirkung im selben Geschoss
    if (unten) { r.broadcast('bum', { l: [[Math.round(x * 100), Math.round(y * 100), Math.round(z * 100), 2, Math.floor(Math.random() * 1e6), 0]], neu: 1 }); r.zombies.merkeLaerm(x, z); }
    else r.einschlaege.ausloesen(x, y, z, 2);
    if (hz < 6) r.einschlaege.sprengen(x, z, { radius: DROHNE.radius, soldat: DROHNE.soldat, spieler: DROHNE.spieler, eb }, sid, 'Drohne (FPV)');
    for (const g of r.fahr.liste) {
      if (g.platt || g.klasse === 'panzer' || g.art === 'leopard' || g.art === 'marder' || (g.eb ?? 0) !== eb) continue;
      if (abstandZurHuelle(g, x, z) > 2.5 || hz > g.h + 2.5) continue;
      if (r.fahr.plattmachen(g, 2) && ZIELARTEN.includes(g.art)) { r.broadcast('meldung', `💥 ${l.name ?? 'Eine Drohne'}: ${FAHRNAME[g.art]} zerstört!`); if ((g.kolonne?.K?.seite ?? zielSeite(g.art)) !== (l.seite ?? 'bw')) r.punkte?.fahrzeug(sid); }   // 0.99.81
    }
    return true;
  }
  // Drohnen der anderen Seite als `seite`: Spielerdrohnen und Aufklärungsdrohnen ({ d: Lage, sid | a })
  feindDrohnen(seite) {
    const r = this.raum, aus = [];
    for (const [sid, l] of r.lauf) if (l.drohne && (l.seite ?? SEITE.BW) !== seite) aus.push({ d: l.drohne, sid });
    for (const q of r.aufklaerung?.liste ?? []) if (!q.faellt && q.seite !== seite) aus.push({ d: q, a: q });
    if (seite !== SEITE.N) for (const q of this.ki.fliegend()) aus.push({ d: q.d, sid: q.sid });
    return aus;
  }
  // Abfangdrohne zündet bei (x, y, z): Drohnen der anderen Seite im Umkreis ABFANG.wirkung fallen
  abfangWirkung(sid, l, x, y, z) {
    const r = this.raum; let n = 0;
    for (const q of this.feindDrohnen(l?.seite ?? SEITE.BW)) {
      if (Math.hypot(q.d.x - x, q.d.y - y, q.d.z - z) > ABFANG.wirkung) continue;
      n++; if (q.sid !== undefined) this.ende(q.sid, 'abgeschossen'); else { q.a.faellt = 0.01; q.a.phase = 'faellt'; }
    }
    if (n) r.clientSenden(sid, 'meldung', n > 1 ? `💥 ${n} Drohnen abgefangen!` : '💥 Drohne abgefangen!');
    return n;
  }
  // 0.88.0 Beobachtungsdrohne: Feinde am Punkt (x, z) im Umkreis r markieren
  markieren(sid, a) {
    const r = this.raum, l = r.lauf.get(sid), d = l?.drohne; if (d?.art !== 'beob' || !Array.isArray(a)) return 0;
    const [x, z, rr] = a.slice(0, 3).map(v => Number(v) / 100); if (![x, z, rr].every(Number.isFinite)) return 0;
    const hoch = d.y - this.boden(d.x, d.z); if (Math.hypot(x - d.x, z - d.z) > hoch * 1.6 + 60) return 0;   // nur, was die Kamera sehen kann
    const R = Math.max(BEOB.markR[0], Math.min(BEOB.markR[1], rr)), seite = l.seite ?? SEITE.BW, bis = BEOB.marke;
    let n = 0;
    const merke = (schluessel, ref, typ) => { const alt = this.marken.get(schluessel); if (!alt) n++; this.marken.set(schluessel, { seite, ref, typ, bis, von: sid }); };
    for (const z2 of r.zombies.liste.values()) if (z2.soldat && !z2.tot && z2.seite !== seite && Math.hypot(z2.x - x, z2.z - z) < R) merke('z' + z2.id, z2, 0);
    for (const g of r.fahr?.liste ?? []) if (!g.platt && g.x < 1e5 && (g.kolonne ? g.kolonne.K.seite !== seite : g.nr !== undefined && (g.art === 'leopard' || g.art === 'marder' ? SEITE.BW : (g.seite ?? (['boxer', 'pzh', 'lynx'].includes(g.art) ? SEITE.BW : SEITE.N))) !== seite) && abstandZurHuelle(g, x, z) < R) merke('f' + g.k, g, 1);
    for (const [s2, q] of r.lauf) if (!q.unten && (q.seite ?? SEITE.BW) !== seite && Math.hypot(q.x - x, q.z - z) < R && (r.welt.innen?.hausAn(q.x, q.z) ?? -1) < 0) merke('l' + s2, q, 2);
    r.clientSenden(sid, 'meldung', n ? `🎯 ${n} Ziel${n > 1 ? 'e' : ''} markiert (${bis} s)` : 'Keine Feinde an dieser Stelle');
    this.mkT = 0; return n;
  }
  // markierte Feinde für die Seite `seite` (server/kolonne.mjs aufgeklaert)
  markierte(seite) {
    const aus = [];
    for (const m of this.marken.values()) if (m.seite === seite) aus.push({ x: m.ref.x, z: m.ref.z, y: 1, markiert: true, fz: m.typ === 1 ? m.ref : undefined });
    return aus;
  }
  markenSchritt(dt) {
    const r = this.raum;
    // 0.99.150 Gregor 11.12.: die Markierung endet mit der Beobachtungsdrohne (weg, abgeschossen, Akku leer, Spieler fort)
    for (const [k, m] of this.marken) if ((m.bis -= dt) <= 0 || r.lauf.get(m.von)?.drohne?.art !== 'beob' || m.ref.tot || m.ref.platt || m.ref.unten || m.ref.x > 1e5 || (m.typ === 0 && !r.zombies.liste.has(m.ref.id))) this.marken.delete(k);
    if ((this.mkT -= dt) > 0) return; this.mkT = 0.5;
    for (const seite of [SEITE.BW, SEITE.N]) {
      const liste = []; for (const m of this.marken.values()) if (m.seite === seite) liste.push([cm(m.ref.x), cm(m.ref.z), m.typ, Math.ceil(m.bis)]);
      const schluessel = 'mk' + seite, leer = !liste.length; if (leer && this[schluessel]) continue; this[schluessel] = leer;
      for (const c of r.clients ?? []) if ((r.lauf.get(c.sessionId)?.seite ?? SEITE.BW) === seite) c.send('mk', liste);
    }
  }
  // 0.99.20 Sekunden bis die Artillerie der Seite wieder schießt (persönliche Pause und Magazin/Schonzeit), an die Drohnenanzeige des Beobachters
  artBereitSenden(sid) {
    const r = this.raum, l = r.lauf.get(sid); if (!l) return;
    const jetzt = r.uhrzeit?.() ?? Date.now() / 1000, s = Math.max(0, (l.beobFeuerBis ?? 0) - jetzt, r.aufklaerung?.frei(l.seite ?? SEITE.BW) ?? 0);
    r.clientSenden(sid, 'artBereit', Math.ceil(s));
  }
  // Artillerie auf den Punkt (x, z) anfordern (liegt ein markiertes Ziel nahe, auf dieses)
  feuerAnfordern(sid, a) {
    const r = this.raum, l = r.lauf.get(sid), d = l?.drohne; if (d?.art !== 'beob' || !Array.isArray(a)) return false;
    let [x, z] = a.slice(0, 2).map(v => Number(v) / 100); if (![x, z].every(Number.isFinite)) return false;
    const jetzt = r.uhrzeit?.() ?? Date.now() / 1000;
    if ((l.beobFeuerBis ?? 0) > jetzt) { r.clientSenden(sid, 'meldung', `Artillerie lädt nach – noch ${Math.ceil(l.beobFeuerBis - jetzt)} s`); this.artBereitSenden(sid); return false; }
    if (Math.hypot(x - d.x, z - d.z) > BEOB.feuerWeit) { r.clientSenden(sid, 'meldung', 'Zu weit von der Drohne'); return false; }
    const seite = l.seite ?? SEITE.BW, m = this.markierte(seite).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0];
    if (m && Math.hypot(m.x - x, m.z - z) < 40) { x = m.x; z = m.z; }
    if ([...r.lauf.values()].some(q => (q.seite ?? SEITE.BW) === seite && !q.unten && Math.hypot(q.x - x, q.z - z) < 40)) { r.clientSenden(sid, 'meldung', 'Eigene Leute zu nah am Ziel – kein Feuer'); return false; }
    const frei = r.aufklaerung?.frei(seite) ?? 0;   // 0.90.0 ein Schlag je 5 min
    if (frei > 0) {   // 0.99.20 mit Grund: die ersten 3 min Stellungsbezug, sonst Nachladen nach 2 Salven
      const schon = (r.aufklaerung?.schonRest?.() ?? 0) >= frei - 0.5;
      r.clientSenden(sid, 'meldung', schon ? `📻 Artillerie: „Noch im Stellungsbezug – feuerbereit in ${zeitText(frei)}.“` : `📻 Artillerie: „Lade nach – feuerbereit in ${zeitText(frei)}.“`);
      this.artBereitSenden(sid); return false;
    }
    // 9.12. die Artillerieregel (nur gegen Überzahl, nie auf eigene Fahrzeuge) kann ablehnen: dann kein „Feuer!“ und keine Pause
    if (r.aufklaerung && !r.aufklaerung.auftrag({ drohne: null, seite, x, z, t: -10, n: 0, walze: 8, walzeS: 9, streu: 16, ohneEinschiessen: false })) {
      r.clientSenden(sid, 'meldung', '📻 Artillerie: „Kein Feuer – dort ist der Feind nicht in der Überzahl oder eigene Fahrzeuge stehen im Wirkbereich.“'); this.artBereitSenden(sid); return false;
    }
    l.beobFeuerBis = jetzt + BEOB.feuerPause;
    const rest = r.aufklaerung?.salvenRest(seite) ?? 0;
    r.clientSenden(sid, 'meldung', `📻 Artillerie: „Feuer! Einschießen in 10 Sekunden, dann Wirkungsfeuer, 20 Schuss.“ ${rest ? `Noch ${rest} ${rest === 1 ? 'Salve' : 'Salven'}, dann 5 Minuten Nachladen.` : 'Letzte Salve – jetzt 5 Minuten Nachladen.'}`);
    // 0.99.20 an die eigene Seite (gegner.funk schickt an die andere Seite – der Spruch landete beim Feind)
    for (const c of r.clients ?? []) if (c.sessionId !== sid && (r.lauf.get(c.sessionId)?.seite ?? SEITE.BW) === seite) funkSenden(c, `📻 Funk: „Artillerie schießt auf Anforderung von ${l.name ?? 'Beobachter'}.“`, null, 'eigen', r);
    this.artBereitSenden(sid);
    return true;
  }
  ende(sid, grund) {
    if (String(sid).startsWith('ki')) return this.ki.weg(sid);
    const l = this.raum.lauf.get(sid); if (!l?.drohne) return;
    l.drohne = null; this.raum.clientSenden(sid, 'dende', grund);
  }
  schritt(dt) {
    if (!this.krieg) return;
    const r = this.raum;
    if (!this.aufgestellt && r.lauf.size) { this.aufgestellt = true; if (r.einst.truppen.ziele) { this.zieleAufstellen('n'); this.pzhAufstellen(); } this.postenFahrzeuge(); }
    if (!this.bwAufgestellt && [...r.lauf.values()].some(l => l.seite === 'n')) { this.bwAufgestellt = true; if (r.einst.truppen.ziele) this.zieleAufstellen('bw'); }   // 0.78.0 erst mit Spielern der Seite N
    let fliegt = 0;
    for (const [sid, l] of r.lauf) {
      const d = l.drohne;
      if (!d) {
        if (!l.unten && DROHNEN_ARTEN.some(a => this.stand(l, a) < DROHNEN[a].jeLeben) && (l.seite === 'n' ? r.gegner?.amStartN(l) : amPosten(r.welt.grenze, l.x, l.z, POSTEN_NAHE, r.militaer?.gefallen))) { for (const a of DROHNEN_ARTEN) this.setzen(l, a, Math.max(this.stand(l, a), DROHNEN[a].jeLeben)); this.vorrat(sid, l); r.clientSenden(sid, 'meldung', `Bundeswehr: Drohnen aufgefüllt (${DROHNEN_ARTEN.map(a => DROHNEN[a].jeLeben + ' ' + DROHNEN_NAME[a]).join(', ')})`); }
        continue;
      }
      fliegt++;
      if (l.unten || l.fz != null) { this.ende(sid, 'verloren'); continue; }
      if ((d.t += dt) > (DROHNEN[d.art] ?? DROHNE).akku * (1 + vt(l.vt, 'dr', 'akku'))) { if (d.art === 'beob') { this.ende(sid, 'akku'); continue; } d.y = this.boden(d.x, d.z) + 0.2; this.zuenden(sid); continue; }   // Akku leer: sie stürzt ab
      const schuetze = this.abwehr(d, dt, l.seite);
      if (schuetze) { if (!schuetze.bot) r.zombies.schuesse.push([Number(schuetze.id), cm(d.x), cm(d.z), 0]); r.einschlaege.ausloesen(d.x, d.y, d.z, 1); this.ende(sid, 'abgeschossen'); continue; }
      if (d.art === 'abfang' && this.feindDrohnen(l.seite ?? SEITE.BW).some(q => Math.hypot(q.d.x - d.x, q.d.y - d.y, q.d.z - d.z) < ABFANG.zuender)) this.zuenden(sid);   // Annäherungszünder
    }
    this.markenSchritt(dt);
    this.ki.schritt(dt);
    if ((this.sendT -= dt) > 0) return;
    this.sendT = SEND_TAKT;
    const alle = []; for (const [sid, l] of r.lauf) if (l.drohne) alle.push([sid, cm(l.drohne.x), cm(l.drohne.y), cm(l.drohne.z), DROHNEN_ARTEN.indexOf(l.drohne.art ?? 'fpv')]);
    alle.push(...this.ki.netz(), ...(r.vorposten?.hx2.netz() ?? []));
    if (alle.length || this.gesendet) r.broadcast('drp', alle);
    this.gesendet = alle.length;
  }
  // je ein T-72, BTR-82 und eine Buk auf einer Straße abseits des Startplatzes
  zieleAufstellen(seite = 'n') { for (const art of ZIELARTEN) if (zielSeite(art) === seite && zielAktiv(art) && !NUR_POOL[art] && !(art === 'pzh' && this.pzhSteht())) this.zielSetzen(art); }
  // 0.92.1 Gregor: „Warum schießt die PzH 2000 noch nicht?“ – sie stand nur, wenn jemand auf Seite N spielt; jetzt steht immer eine im Hinterland der Bundeswehr,
  // bemannt: sie schießt auf aufgeklärte Feinde (server/kolonne.mjs artillerie) und feuert die Schläge der Beobachtungsdrohne (server/aufklaerung.mjs abfeuern)
  pzhSteht() { return this.raum.fahr.liste.some(g => g.art === 'pzh' && !g.platt && g.x < 1e5 && !g.stuetz); }   // 0.96.0 die Kulissen-Haubitzen des Stützpunkts zählen nicht
  pzhAufstellen() { if (zielAktiv('pzh') && !this.pzhSteht()) this.zielSetzen('pzh'); }
  // 0.89.0 je Bundeswehrposten ein Puma und ein Skyranger, fahrbar, auf einer Straße 15–70 m vom Posten (je Art bleibt ein Fahrzeug als Ziel für die Seite N übrig)
  postenFahrzeuge() {
    const r = this.raum, kol = r.welt.kollision, netz = r.verkehr.netz, posten = r.welt.grenze?.posten ?? [];
    let n = 0;
    for (const art of POSTEN_FZ) {
      const frei = r.fahr.liste.filter(g => g.art === art && g.nr !== undefined && !g.schema);
      for (const [i, p] of posten.entries()) {
        if (frei.length <= 1 || r.militaer?.gefallen?.has(i)) break;
        const knoten = netz.knoten.filter(k => { const d = Math.hypot(k.x - p.x, k.z - p.z); return d >= 15 && d <= 70; }).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
        const f = frei[0];
        for (const k of knoten) {
          const nb = netz.knoten[[...k.nach.keys()][0]], w = nb ? Math.atan2(nb.x - k.x, nb.z - k.z) : 0;
          if (!fahrzeugFrei(kol, art, f.k, k.x, k.z, w, false, 0, true) || r.fahr.liste.some(g => g !== f && g.x < 1e5 && Math.hypot(g.x - k.x, g.z - k.z) < 9)) continue;
          if (r.fahr.postenFreigeben(f.nr, k.x, k.z, w, w)) { frei.shift(); n++; }
          break;
        }
      }
    }
    return n;
  }
  // 0.87.0 fz: dieses Fahrzeug (Testmenü: auch eigene und zivile, client/index.html #menu-su)
  zielSetzen(art, nahe = null, fz = null) {
    const r = this.raum, f = fz ?? r.fahr.liste.find(g => g.art === art && g.nr !== undefined && !g.auftragPool && !g.schema); if (!f) return null;
    const kol = r.welt.kollision, netz = r.verkehr.netz, s = nahe ?? r.welt.start[0], [min, max] = nahe ? [14, 90] : [ZIEL_NAH, ZIEL_FERN];
    const front = r.gegner.front;   // von selbst aufgestellte Ziele stehen jenseits der Demarkationslinie
    const knoten = netz.knoten.filter(k => { const d = Math.hypot(k.x - s.x, k.z - s.z); return nahe ? d >= min && d <= max : zielSeite(art) === 'bw' ? jenseits(front, k) < -30 && jenseits(front, k) > -250 : jenseits(front, k) > 30 && d <= front.d + 300; });   // Bundeswehr diesseits
    for (let v = 0; v < 240 && knoten.length; v++) {   // 0.78.0 lange Fahrzeuge (Smerch, Iskander) brauchen mehr Versuche
      const k = knoten[Math.floor(this.rnd() * knoten.length)], nb = netz.knoten[[...k.nach.keys()][v % Math.max(1, k.nach.size)]], w = v % 3 && nb ? Math.atan2(nb.x - k.x, nb.z - k.z) + (v % 2) * Math.PI : this.rnd() * Math.PI * 2;   // meist längs der Straße
      if (!fahrzeugFrei(kol, art, f.k, k.x, k.z, w, false, 0, true) || [...r.lauf.values()].some(p => Math.hypot(p.x - k.x, p.z - k.z) < 9)) continue;
      if (fz) { const g = r.fahr.hinstellen(f, k.x, k.z, w); if (g && (g.art === 'leopard' || g.art === 'marder')) r.kolonnen?.bemannen(g, SEITE.BW, false); return g; }
      const g = r.fahr.postenFreigeben(f.nr, k.x, k.z, w, w) && Object.assign(f, { klasse: null });
      if (g) r.kolonnen?.bemannen(g, zielSeite(art), !nahe);   // 0.88.0 bemannt: im Hinterland hält es die Stellung, hingestellt rückt es vor
      return g;
    }
    return null;
  }
  neuStart() { this.marken?.clear(); this.ki.liste = []; this.aufgestellt = false; this.bwAufgestellt = false; this.raum.fahr.postenZurueck(f => ZIELARTEN.includes(f.art) || f.art === 'bueffel'); for (const l of this.raum.lauf.values()) { l.drohne = null; l.drohnen = undefined; } }
}
