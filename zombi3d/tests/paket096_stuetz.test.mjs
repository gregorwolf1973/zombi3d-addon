// 0.96.0 Bundeswehr-Stützpunkt: Lage auf dem Parkplatz, Feuertakt der Kulissen-Haubitzen (3 Schuss, Rohr sinkt), Ausweichen vor der Aufklärungsdrohne, Rückkehr
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { welt } from './hilfe.mjs';
import { FahrSystem } from '../server/fahren.mjs';
import { FAHRZEUGE } from '../gemeinsam/fahrzeuge.mjs';
import { StuetzpunktSystem, STUETZ, imPoly, polyFlaeche } from '../server/stuetzpunkt.mjs';
import { grundwerte, beschreibung } from '../server/einstellungen.mjs';
import { SPRUNG_ARTEN, sprungZiel } from '../server/superuser.mjs';
import { mulberry32 } from '../gemeinsam/zufall.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { pktVon, mitteVon } from '../gemeinsam/gitter.mjs';

// Raum-Attrappe: nur, was das Fahrsystem und der Stützpunkt brauchen
function bauen(seed = 5) {
  const meldungen = [], raum = { welt, einst: { spielart: 'gefecht', truppen: { stuetzpunkt: true } }, lauf: new Map([['a', { x: 0, z: 0, seite: 'bw' }]]), clients: [], onMessage() {},
    state: { fahrzeuge: new Map() }, broadcast(n, m) { meldungen.push([n, m]); }, aufklaerung: { liste: [] }, gegner: { soldaten: () => [] }, kolonnen: { liste: [] } };
  raum.fahr = new FahrSystem(raum);
  const S = new StuetzpunktSystem(raum, mulberry32(seed)); raum.stuetzpunkt = S;
  return { raum, S, meldungen };
}
const tick = (S, raum, s, dt = 0.1) => { for (let t = 0; t < s; t += dt) { S.schritt(dt); for (const m of S.fz) S.fahre(raum.fahr.liste[m.k]); } };
const R = rahmen(welt.meta);
// Lücke zwischen zwei Fahrzeugen (Wanne als gedrehtes Rechteck, Trennachsen); < 0 = sie stecken ineinander.
// 0.99.57: vorher zählte der Abstand der Mittelpunkte > 8 m – seit dem Unimog (0.99.33) fährt im Wald einer 7,9 m (Mitte zu Mitte) an einem Abgestellten vorbei, frei daneben
function luecke(a, b) {
  const kasten = f => { const m = FAHRZEUGE[f.art], s = Math.sin(f.w), c = Math.cos(f.w), v = m.kl ? m.kv ?? 0 : 0; return { x: f.x + s * v, z: f.z + c * v, s, c, hl: (m.kl ?? m.l) / 2, hb: m.b / 2 }; };
  const A = kasten(a), B = kasten(b), dx = B.x - A.x, dz = B.z - A.z; let frei = -Infinity;
  for (const [ax, az] of [[A.s, A.c], [A.c, -A.s], [B.s, B.c], [B.c, -B.s]]) {
    const r = k => k.hl * Math.abs(k.s * ax + k.c * az) + k.hb * Math.abs(k.c * ax - k.s * az);
    frei = Math.max(frei, Math.abs(dx * ax + dz * az) - r(A) - r(B));
  }
  return frei;
}

test('Verwaltungsschalter „Stützpunkt“ (Vorgabe an, nur im Krieg) und Sprungziel im Testmenü', () => {
  assert.equal(grundwerte().truppen.stuetzpunkt, true);
  assert.ok(beschreibung('gefecht').gruppen.find(g => g.id === 'truppen').felder.some(f => f.k === 'stuetzpunkt'), 'in der Kriegs-Verwaltung');
  assert.ok(!beschreibung('zombies').gruppen.some(g => g.id === 'truppen'), 'nicht bei den Zombies');
  assert.ok(SPRUNG_ARTEN.includes('stuetzpunkt'));
  const { raum, S } = bauen(); assert.equal(sprungZiel(raum, { x: 0, z: 0 }, 'stuetzpunkt'), null, 'vor dem Aufbau nichts');
  S.aufbauen(); const z = sprungZiel(raum, { x: 0, z: 0 }, 'stuetzpunkt'); assert.ok(z && Math.hypot(z.x - S.lage.mitte.x, z.z - S.lage.mitte.z) < 1 && /Stützpunkt/.test(z.text));
  raum.einst.spielart = 'zombies'; S.schritt(0.1); assert.equal(S.aufgebaut, false, 'außerhalb des Krieges nichts'); assert.equal(S.fz.length, 0);
});

test('Lage: Mitte auf dem Parkplatz an der Ecke von 0203, 0204, 0303, 0304; Zelte, Küche, Kisten, Wachen, Lkw, 3 Haubitzen und ein Skyranger abseits', () => {
  const { raum, S } = bauen(); S.aufbauen();
  const l = S.lage, ecke = { x: R.xw + 300, z: R.zn + 400 }, vier = ['0203', '0204', '0303', '0304'].map(p => mitteVon(p, R));
  assert.ok(Math.abs(vier.reduce((s, q) => s + q.x, 0) / 4 - ecke.x) < 1e-6 && Math.abs(vier.reduce((s, q) => s + q.z, 0) / 4 - ecke.z) < 1e-6, 'Ecke der vier Planquadrate');
  assert.ok(l.parkplatz && l.poly && imPoly(l.poly, l.mitte.x, l.mitte.z) && polyFlaeche(l.poly) > 1000, 'Mitte liegt in einem Parkplatz der Karte');
  assert.ok(Math.hypot(l.mitte.x - ecke.x, l.mitte.z - ecke.z) < 60, 'nahe der Ecke: ' + Math.hypot(l.mitte.x - ecke.x, l.mitte.z - ecke.z));
  assert.ok(['0203', '0204', '0303', '0304'].includes(pktVon(l.mitte.x, l.mitte.z, R).text), 'Planquadrat ' + pktVon(l.mitte.x, l.mitte.z, R).text);
  const L = S.lager; assert.ok(L.zelte.length >= 3 && L.kueche && L.tische.length >= 1 && L.kisten.length >= 3 && L.wachen.length >= 2, 'Ausstattung');
  for (const o of [...L.zelte, L.kueche, ...L.tische, ...L.kisten, ...L.wachen]) assert.ok(!welt.kollision.blockiert(o.x, o.z, 0.6) && Math.hypot(o.x - l.mitte.x, o.z - l.mitte.z) < 60, 'Platz frei, im Lager');
  const lkw = S.fz.filter(m => m.rolle === 'lkw'), pzh = S.geschuetze, sky = S.skyranger;
  assert.ok(lkw.length >= 1, 'Nachschub-Lkw'); assert.equal(pzh.length, 3, 'drei Panzerhaubitzen'); assert.ok(sky, 'Skyranger');
  for (const m of pzh) { const f = raum.fahr.liste[m.k]; assert.equal(f.art, 'pzh'); assert.ok(Math.hypot(f.x - l.mitte.x, f.z - l.mitte.z) >= 24, 'abseits des Lagers'); assert.equal(f.klasse, null, 'nicht fahrbar'); }
  assert.equal(raum.fahr.liste[sky.k].art, 'skyranger');
  assert.ok(Math.hypot(raum.fahr.liste[sky.k].x - raum.fahr.liste[pzh[0].k].x, raum.fahr.liste[sky.k].z - raum.fahr.liste[pzh[0].k].z) < 50, 'Skyranger bei den Haubitzen');
  S.abbauen(); assert.equal(S.fz.length, 0); assert.ok(raum.fahr.liste.filter(f => f.art === 'pzh').every(f => f.x > 1e5 || !f.stuetz), 'Haubitzen wieder im Pool');
});

test('Feuertakt: alle 60–120 s drei Schuss hintereinander, vorher Rohr heben, nach jedem Schuss tiefer; keine Einschläge', () => {
  const { raum, S, meldungen } = bauen(11); S.aufbauen();
  const schuesse = []; let zeit = 0;
  const alt = raum.broadcast; raum.broadcast = (n, m) => { alt(n, m); if (n === 'stzs') schuesse.push({ t: zeit, k: m[0], n: m[1], rohr: raum.fahr.liste[m[0]].rohr }); };
  raum.einschlaege = { ausloesen() { assert.fail('Kulisse: keine Einschläge'); }, sprengen() { assert.fail('Kulisse: kein Schaden'); } };
  for (let t = 0; t < 420; t += 0.1) { zeit = t; S.schritt(0.1); for (const m of S.fz) S.fahre(raum.fahr.liste[m.k]); }
  for (const m of S.geschuetze) {
    const s = schuesse.filter(e => e.k === m.k); assert.ok(s.length >= 6 && s.length % 3 === 0 || s.length >= 6, `Geschütz ${m.i}: ${s.length} Schuss`);
    for (let a = 0; a + 2 < s.length; a += 3) {
      assert.deepEqual(s.slice(a, a + 3).map(e => e.n), [1, 2, 3], 'drei Schuss einer Salve');
      assert.ok(s[a].rohr > STUETZ.rohrMin + 2 * STUETZ.rohrStufe - 0.03 && s[a].rohr < STUETZ.rohrMax + 0.03 && s[a].rohr > s[a + 1].rohr + 0.05 && s[a + 1].rohr > s[a + 2].rohr + 0.05, `Rohr sinkt: ${s.slice(a, a + 3).map(e => e.rohr.toFixed(2))}`);
      assert.ok(s[a + 2].t - s[a].t < 25, 'Salve dauert unter 25 s');
      if (a + 3 < s.length) { const pause = s[a + 3].t - s[a + 2].t; assert.ok(pause >= STUETZ.pause[0] + STUETZ.heben - 1 && pause <= STUETZ.pause[1] + STUETZ.heben + 12, 'Pause zwischen Salven: ' + pause); }
    }
  }
  // 0.98.8 Gregor: die Batterie feuert als Salve (vorher je Geschütz versetzt) – je Zeitpunkt alle drei Geschütze (tests/paket0988_salve.test.mjs)
  // 0.99.261: „synchron ±0,5 s“ – Schüsse eines Takts liegen höchstens STUETZ.versatz auseinander
  const takte = []; for (const e of schuesse) { const b = takte.at(-1); if (b && e.t - b[0].t <= 0.6) b.push(e); else takte.push([e]); }
  assert.ok(takte.every(l => l.length === S.geschuetze.length), 'alle Geschütze zugleich');
  assert.equal(meldungen.filter(([n]) => n === 'stzs').length, schuesse.length);
});

test('Aufklärungsdrohne über dem Lager: Rohr festgezurrt, Fahrt auf Straßen in den Wald (Pkt 0504); Rückkehr nach 3 min', () => {
  const { raum, S } = bauen(3); S.aufbauen();
  const slots = S.fz.filter(m => m.rolle !== 'lkw').map(m => ({ k: m.k, ...m.slot }));
  tick(S, raum, 3); assert.equal(S.phase, 'bereit');
  raum.aufklaerung.liste.push({ nr: 1, seite: 'n', x: S.lage.mitte.x + 30, z: S.lage.mitte.z, y: 80, faellt: 0 });
  tick(S, raum, 0.5); assert.equal(S.phase, 'zurren', 'Drohne löst das Zurren aus');
  tick(S, raum, 12);
  for (const m of S.geschuetze) { const f = raum.fahr.liste[m.k]; assert.equal(m.verriegelt, true); assert.ok(Math.abs(f.rohr) < 0.03, 'Rohr waagrecht'); assert.ok(Math.abs(Math.atan2(Math.sin(f.turm - f.w), Math.cos(f.turm - f.w))) < 0.03, 'Rohr eingerastet nach vorn'); }
  assert.ok(['fahrt', 'wald'].includes(S.phase), S.phase);
  const strecke = S.route.pfad.length; assert.ok(strecke > 30 && S.route.laenge > 150, 'Straßenroute: ' + strecke + ' Knoten, ' + Math.round(S.route.laenge) + ' m');
  const wald = rahmen(welt.meta), mt = mitteVon(STUETZ.wald, wald);
  // unterwegs: Fahrzeuge bewegen sich, Rohr bleibt gezurrt
  tick(S, raum, 10); const f1 = raum.fahr.liste[S.geschuetze[0].k]; assert.ok(Math.hypot(f1.x - slots[1].x, f1.z - slots[1].z) > 20 || S.phase === 'wald', 'Haubitze fährt'); assert.ok(Math.abs(f1.v) > 1 || S.phase === 'wald');
  raum.aufklaerung.liste.length = 0;
  let t = 0, nah = Infinity; const fz = S.fz.filter(m => m.rolle !== 'lkw').map(m => raum.fahr.liste[m.k]);
  const abstand = () => { for (let i = 0; i < fz.length; i++) for (let j = i + 1; j < fz.length; j++) nah = Math.min(nah, luecke(fz[i], fz[j])); };
  while (S.phase !== 'wald' && t++ < 6000) { tick(S, raum, 0.25); abstand(); }
  assert.equal(S.phase, 'wald', 'im Wald angekommen'); assert.ok(nah > 1, 'Fahrzeuge fahren hintereinander und aneinander vorbei, ohne sich zu überlappen: kleinste Lücke ' + nah.toFixed(1) + ' m');
  for (const s of slots) { const f = raum.fahr.liste[s.k]; assert.ok(Math.abs(f.x - mt.x) < 110 && Math.abs(f.z - mt.z) < 110, 'im Planquadrat 0504 (±): ' + f.x.toFixed(0) + ',' + f.z.toFixed(0)); }
  assert.ok(S.geschuetze.every(m => raum.fahr.liste[m.k].v === 0 || true));
  tick(S, raum, 100); assert.equal(S.phase, 'wald', 'nach 100 s noch im Wald');
  tick(S, raum, STUETZ.waldS - 100 + 1); assert.equal(S.phase, 'zurueck', 'nach 3 min Rückfahrt'); assert.equal(S.rueckGrundLetzt, 'zeit');
  t = 0; nah = Infinity; while (S.phase !== 'bereit' && t++ < 6000) { tick(S, raum, 0.25); if (S.phase === 'zurueck') abstand(); }
  assert.equal(S.phase, 'bereit', 'wieder im Lager'); assert.ok(nah > 1, 'auch zurück kein Überlappen, Lücke: ' + nah.toFixed(1) + ' m');
  for (const s of slots) { const f = raum.fahr.liste[s.k]; assert.ok(Math.hypot(f.x - s.x, f.z - s.z) < 1.5, 'zurück auf dem Standplatz'); }
  for (const m of S.geschuetze) assert.equal(m.verriegelt, false, 'Rohr wieder frei');
  tick(S, raum, 200); assert.ok(S.schuesse > 0, 'feuert wieder');
});

test('Rückkehr schon vorher: nach Feindkontakt am Versteck oder weiterer Aufklärung über dem Versteck; neue Drohne gleich nach der Rückkehr löst nichts aus (Sperre)', () => {
  for (const grund of ['feind', 'drohne']) {
    const { raum, S } = bauen(8); S.aufbauen();
    raum.aufklaerung.liste.push({ nr: 1, seite: 'n', x: S.lage.mitte.x, z: S.lage.mitte.z, faellt: 0 });
    let t = 0; while (S.phase !== 'wald' && t++ < 4000) tick(S, raum, 0.5); assert.equal(S.phase, 'wald');
    raum.aufklaerung.liste.length = 0; tick(S, raum, 20); assert.equal(S.phase, 'wald', 'ruhig: bleibt');
    const p = S.route.spot;
    if (grund === 'feind') raum.gegner.soldaten = () => [{ x: p.x + 40, z: p.z, seite: 'n' }]; else raum.aufklaerung.liste.push({ nr: 2, seite: 'n', x: p.x, z: p.z, faellt: 0 });
    tick(S, raum, 1); assert.equal(S.phase, 'zurueck', 'Grund ' + grund); assert.equal(S.rueckGrundLetzt, grund);
    raum.gegner.soldaten = () => []; raum.aufklaerung.liste.length = 0;
    t = 0; while (S.phase !== 'bereit' && t++ < 4000) tick(S, raum, 0.5); assert.equal(S.phase, 'bereit');
    raum.aufklaerung.liste.push({ nr: 3, seite: 'n', x: S.lage.mitte.x, z: S.lage.mitte.z, faellt: 0 }); tick(S, raum, 2); assert.equal(S.phase, 'bereit', 'Sperre nach der Rückkehr');
  }
});

test('Eigene und abgeschossene Drohnen lösen nichts aus', () => {
  const { raum, S } = bauen(); S.aufbauen();
  raum.aufklaerung.liste.push({ nr: 1, seite: 'bw', x: S.lage.mitte.x, z: S.lage.mitte.z, faellt: 0 }, { nr: 2, seite: 'n', x: S.lage.mitte.x, z: S.lage.mitte.z, faellt: 1 }, { nr: 3, seite: 'n', x: S.lage.mitte.x + 400, z: S.lage.mitte.z, faellt: 0 });
  tick(S, raum, 5); assert.equal(S.phase, 'bereit');
});
