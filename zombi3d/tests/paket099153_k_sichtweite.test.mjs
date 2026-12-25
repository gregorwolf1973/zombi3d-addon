// 0.99.153 Paket K (Gregor 11.12.): „Ein Panzer beschießt mich, obwohl ich ihn wegen Nebel, Nacht oder Sichtweite gar nicht sehen kann.“
// Kampfentfernung an die Sichtweite gekoppelt: Weltsicht des Servers (Nacht, Regen, Nebel – dieselbe Formel wie der Fernnebel der Clients, gemeinsam/sichtweite.mjs)
// und die vom Gerät gemeldete Sichtweite des Spielers (Nachricht 'sichtw').
import { test } from 'node:test';
import { licht as nachtLicht } from '../gemeinsam/tageszeit.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SICHT_BESTE, ERKENNBAR, VERFOLGEN, nebelFern, nebelNah, nebelFaktor, bewoelkungF, weltSicht, kampfGrenze, geraetSicht, fahrzeugSicht } from '../gemeinsam/sichtweite.mjs';
import { AUTO_STUFEN } from '../client/qualitaetsregler.mjs';
import { licht, zeitCfg } from '../gemeinsam/tageszeit.mjs';
import { nebel as morgennebel, wetterZustand } from '../gemeinsam/wetter.mjs';
import { Tageszeit } from '../server/tageszeit.mjs';
import { KolonnenSystem, KOLONNE, BORD } from '../server/kolonne.mjs';
import { feuern, sichtGrenze, panzerSichtweite, PANZER_WAHR } from '../server/gegner_ki.mjs';
import { GEGNER_WAFFEN } from '../gemeinsam/gegner.mjs';
import { lage } from '../server/botkampf.mjs';
import { welt, offenerPlatz } from './hilfe.mjs';

const lies = d => fs.readFileSync(new URL(d, import.meta.url), 'utf8');
const uhr = () => { const u = { t: 1000 }; u.jetzt = () => u.t; return u; };
const zeit = (h, lageW = 'klar', einst = {}) => { const u = uhr(), z = new Tageszeit({ zeit: { anhalten: true, ...einst.zeit }, wetter: einst.wetter }, u.jetzt); z.stellen(h); z.wetterLage(lageW); z.uhr = u; return z; };

test('Formel Client = Server: der Client zeichnet den Nebel mit gemeinsam/sichtweite.mjs, der Server rechnet mit der besten Grafikstufe', () => {
  assert.equal(SICHT_BESTE, Math.max(...AUTO_STUFEN.map(s => s.sicht)), 'SICHT_BESTE = weiteste Stufe des Clients');
  const sz = lies('../client/szene.mjs');
  assert.match(sz, /s\.nebelFern = nebelFern\(q\.sicht, s\); scene\.fog\.far = s\.nebelFern \* \(1 \+ FERN_KLAR/, 'gemeldete Sichtweite aus der gemeinsamen Rechnung; gezeichnet wird bei klarem Wetter weiter (25.12.)');
  assert.match(sz, /nah = nebelNah\(q\.sicht, s\)/);
  assert.match(sz, /s\.fb = fb|const fb = bewoelkungF\(s\.bew, l\.dunkel\)/, 'Bewölkungsfaktor aus der gemeinsamen Rechnung');
  assert.ok(!/0\.82 \* s\.nebel/.test(sz), 'keine zweite Formel im Client');
  // alte Client-Formel (bis 0.99.152) als Vergleich
  for (const s of [{ nebelF: 1, fb: 1, regen: 0, nebel: 0 }, { nebelF: 0.4, fb: 1, regen: 0.7, nebel: 0 }, { nebelF: 0.8, fb: 0.6, regen: 0.2, nebel: 0.9 }]) {
    const f = s.nebelF * s.fb * (1 - 0.35 * s.regen) * (1 - 0.82 * s.nebel);
    assert.ok(Math.abs(nebelFern(480, s) - 480 * f) < 1e-9); assert.ok(Math.abs(nebelNah(480, s) - 480 * 0.4 * f * (1 - 0.8 * s.nebel) * (0.5 + 0.5 * s.fb)) < 1e-9);
  }
  // Server: Weltsicht = ERKENNBAR × Nebel-fern der besten Stufe, mit Licht und Wetter des Raums
  const z = zeit(13), l = licht(13, zeitCfg()), w = wetterZustand(z.absStunde(), { saat: z.saat, trueb: 0.2, schauer: 'normal', tagMinuten: 45, lage: 'klar' });
  const soll = ERKENNBAR * nebelFern(SICHT_BESTE, { nebelF: l.nebelF, fb: bewoelkungF(w.b, l.dunkel), regen: w.regen, nebel: w.nebel });
  assert.ok(Math.abs(z.weltSicht() - soll) < 1e-6, `${z.weltSicht()} = ${soll}`);
  assert.match(lies('../client/spiel.mjs'), /netz\.senden2\('sichtw', neu\)/, 'der Client meldet seine Sichtweite');
  assert.match(lies('../server/raum.mjs'), /onMessage\('sichtw'/);
});

test('Nacht, Regen, Bewölkung und Nebel verkürzen die Weltsicht', () => {
  const ohneNebel = h => { for (let s = 0; s < 500; s++) { const z = zeit(h); z.saat = s; z._wsT = -1e9; if (z.wetter().nebel === 0) return z; } throw new Error('keine Saat'); };
  const zn = ohneNebel(1), tag = ohneNebel(13).weltSicht(), nacht = zn.weltSicht();
  assert.ok(tag > 600 && tag <= SICHT_BESTE * ERKENNBAR, `klarer Tag ${tag.toFixed(0)} m`);
  // 0.99.261: nachts wirkt die Bewölkung mit (klar heller/weiter, bedeckt dunkler/kürzer) – Faktor 0,4 bei mittlerer Bewölkung
  const nf = nachtLicht(1, zn.cfg, zn.wetter().b, zn.absStunde()).nebelF;   // 0.99.291 (18.12.): die Nachttiefe wechselt von Nacht zu Nacht, darum mit derselben Spielstunde wie der Server
  assert.ok(nf > 0.3 && nf < 0.5 && Math.abs(nacht - SICHT_BESTE * ERKENNBAR * nf * bewoelkungF(zn.wetter().b, 1)) < 1, `volle Nacht (Dunkelheit 100 %) ${nacht.toFixed(0)} m`);
  const hell = zeit(1, 'klar', { zeit: { nachtDunkel: 0 } }); hell.saat = ohneNebel(1).saat;
  assert.ok(hell.weltSicht() > nacht, 'helle Nacht: weiter');
  const trueb = zeit(13, 'trueb').weltSicht();
  assert.ok(trueb < tag * 0.6, `trüber Tag ${trueb.toFixed(0)} m`);
  // Schauer jetzt: nach 40 s regnet es voll
  const r = zeit(13); r.schauerJetzt(); r.uhr.t += 40000;
  assert.ok(r.wetter().regen > 0.9); assert.ok(r.weltSicht() < trueb, `Regen ${r.weltSicht().toFixed(0)} m`);
  // Morgennebel: Saat suchen, bei der es um 6:30 neblig ist
  let saat = -1; for (let s = 0; s < 200 && saat < 0; s++) if (morgennebel(6.5, 0.08, s) > 0.9) saat = s;
  assert.ok(saat >= 0);
  const n = zeit(6.5); n.saat = saat; n._wsT = -1e9;
  assert.ok(n.wetter().nebel > 0.9); assert.ok(n.weltSicht() < 130, `Morgennebel ${n.weltSicht().toFixed(0)} m`);
  assert.ok(n.weltSicht() < KOLONNE.sicht, 'kürzer als die Sicht der Kolonnenfahrzeuge');
});

test('Kampfgrenze: Weltsicht, Gerät des Ziels, Aufschlag für laufende Ziele; gemeldete Werte werden begrenzt', () => {
  assert.equal(kampfGrenze(500, undefined), 500);
  assert.equal(kampfGrenze(500, 200), 200 * ERKENNBAR);
  assert.equal(kampfGrenze(100, 200), 100);
  assert.equal(kampfGrenze(100, 200, true), 100 * VERFOLGEN);
  assert.equal(kampfGrenze(undefined, undefined), Infinity);
  assert.equal(geraetSicht(NaN), undefined); assert.equal(geraetSicht(-5), undefined); assert.equal(geraetSicht(1), 30); assert.equal(geraetSicht(1e9), 2000); assert.equal(geraetSicht(288), 288);
  assert.equal(fahrzeugSicht(new Map([['a', { geraetSicht: 400 }], ['b', { geraetSicht: 200 }], ['c', {}]]), { insassen: ['a', 'b', 'c'] }), 200, 'kleinste Sichtweite an Bord');
  assert.equal(fahrzeugSicht(new Map([['c', {}]]), { insassen: ['c'] }), undefined);
  assert.ok(nebelFaktor({}) === 1);
});

// ---- Kolonnenfahrzeug (Bordwaffe) ----
const raum = (spielerListe, sicht = Infinity) => {
  const treffer = [], explosionen = [];
  return {
    treffer, explosionen, lauf: new Map(spielerListe), zombies: { zeit: 10, liste: new Map(), merkeLaerm() {} }, fahr: { aktiv: [], liste: [] }, zeit: { weltSicht: () => sicht },
    welt: { kollision: { strahl: () => 1, baumStrahl: () => 1, baeume: [], bewege: (x, z, nx, nz) => [nx, nz], sichtfrei: () => true }, gelaende: { terrainAn: () => 0 } },
    einschlaege: { sprengen: (x, z, s) => explosionen.push({ x, z, s }) }, menschen: { schuss() {} },
    kriegswaffen: { fahrzeuge: () => [] }, broadcast() {},
    spielerGetroffen: (sid, menge) => treffer.push({ sid, menge }),
  };
};
const mensch = (x, z, extra = {}) => ({ seite: 'bw', x, z, ebene: 0, w: { plaetze: [] }, inv: { plaetze: [] }, ...extra });
// BTR-82 (Maschinenkanone; die Panzerkanone des T-80 schießt nur auf Fahrzeuge und Gruppen) der Seite N bei (0,0), Turm schon auf das Ziel gerichtet; dauer s lang die Bordwaffe laufen lassen → Zahl der Einschläge
function panzerFeuert(r, dauer = 12, art = 'btr82') {
  const ks = new KolonnenSystem(r); ks.rnd = () => 0.5; ks.boden = () => 0; ks.imTotwinkel = () => false; ks.eigeneImWeg = () => false;
  const g = { art, x: 0, z: 0, turm: 0, rohr: 0, k: 3 }, K = { seite: 'n', glieder: [g] };
  for (let t = 0; t < dauer; t += 0.1) ks.bordwaffe(K, g, ks.feinde('n'), 0.1);
  return { n: r.explosionen.length, ks, g, K };
}

test('Panzer feuert nicht auf einen Spieler jenseits der gemeldeten Sichtweite seines Geräts (Bots betrifft das nicht)', () => {
  assert.ok(BORD.t80 && BORD.btr82);
  // 200 m entfernt, Kolonnensicht 240 m: ohne Meldung und mit weiter Sicht wird geschossen
  assert.ok(panzerFeuert(raum([['a', mensch(0, 200)]])).n > 0, 'ohne Meldung: Feuer (wie bisher)');
  assert.ok(panzerFeuert(raum([['a', mensch(0, 200, { geraetSicht: 480 })]])).n > 0, 'Gerät zeichnet 480 m: Feuer');
  // niedrigste Grafikstufe (200 m Nebel-fern → erkennbar bis 180 m): kein Feuer auf 200 m, auf 150 m schon
  assert.equal(panzerFeuert(raum([['a', mensch(0, 200, { geraetSicht: 200 })]])).n, 0, 'Gerät zeichnet 200 m: kein Feuer auf 200 m');
  assert.ok(panzerFeuert(raum([['a', mensch(0, 150, { geraetSicht: 200 })]])).n > 0, 'derselbe Spieler auf 150 m: Feuer');
  // Nacht am mittleren Gerät: 480 × 0,4 = 192 m
  assert.equal(panzerFeuert(raum([['a', mensch(0, 200, { geraetSicht: 192 })]])).n, 0);
  // ein Bot daneben (meldet nichts) wird weiter bekämpft; der Mensch dahinter nicht
  const r = raum([['a', mensch(30, 200, { geraetSicht: 200 })], ['b', mensch(0, 200, { bot: {} })]]), p = panzerFeuert(r);
  assert.ok(p.n > 0); assert.equal(p.g.kz.ziel?.sid, 'b', 'Ziel ist der Bot');
  // im Fahrzeug: die Sichtweite des Menschen an Bord gilt für das Fahrzeug
  const rf = raum([['a', mensch(0, 200, { geraetSicht: 200, fz: 0 })]]); rf.fahr.liste = [{ x: 0, z: 200, insassen: ['a'], art: 'leopard' }];
  assert.equal(panzerFeuert(rf, 2, 't80').g.kz.ziel, null, 'Fahrzeug eines Spielers mit kurzer Sicht: kein Ziel');
  const rf2 = raum([['a', mensch(0, 200, { geraetSicht: 480, fz: 0 })]]); rf2.fahr.liste = [{ x: 0, z: 200, insassen: ['a'], art: 'leopard' }];
  assert.equal(panzerFeuert(rf2, 2, 't80').g.kz.ziel?.sid, 'a', 'T-80 nimmt das Fahrzeug mit weiter Sicht als Ziel');
});

test('Kolonnenfahrzeuge: Weltsicht begrenzt Sicht und Feuer, ein laufendes Ziel wird bis ×1,1 verfolgt', () => {
  assert.equal(panzerFeuert(raum([['a', mensch(0, 200)]], 150)).n, 0, 'Weltsicht 150 m (Nebel/Nacht): kein Feuer auf 200 m');
  assert.ok(panzerFeuert(raum([['a', mensch(0, 140)]], 150)).n > 0, 'auf 140 m schon');
  const l = mensch(0, 140), r = raum([['a', l]], 150), { ks, g, K } = panzerFeuert(r, 3);
  assert.equal(g.kz.ziel?.sid, 'a');
  l.z = 160; g.kz.suchT = 0; ks.bordwaffe(K, g, ks.feinde('n'), 0.1);
  assert.equal(g.kz.ziel?.sid, 'a', 'laufendes Ziel auf 160 m (< 165) bleibt');
  l.z = 170; g.kz.suchT = 0; ks.bordwaffe(K, g, ks.feinde('n'), 0.1);
  assert.equal(g.kz.ziel, null, 'auf 170 m verloren');
  l.z = 160; g.kz.suchT = 0; ks.bordwaffe(K, g, ks.feinde('n'), 0.1);
  assert.equal(g.kz.ziel, null, 'ein neues Ziel auf 160 m wird nicht aufgenommen');
});

// ---- Soldaten ----
test('Soldaten: Sichtgrenze aus Weltsicht und Gerät; kein Feuer jenseits davon; Panzer werden nicht weiter gesehen', () => {
  assert.equal(sichtGrenze({ weltSicht: 300 }, { geraetSicht: 200 }), 180);
  assert.equal(sichtGrenze({ tageszeit: { weltSicht: () => 120 } }, {}), 120);
  assert.equal(sichtGrenze({}, {}), Infinity, 'ohne Angaben (alte Tests) unbegrenzt');
  assert.equal(panzerSichtweite({}, { tageszeit: { dunkel: () => 0 } }), PANZER_WAHR.tag);
  assert.equal(panzerSichtweite({}, { tageszeit: { dunkel: () => 0, weltSicht: () => 117 } }), 117, 'Nebel: Panzer nur bis zur Weltsicht gesehen');
  assert.equal(panzerSichtweite({ geraetSicht: 200 }, { tageszeit: { dunkel: () => 0 }, weltSicht: 648 }), 180, 'Panzer eines Spielers mit kurzer Sicht');
  // Schütze und Ziel 10 m auseinander auf freiem Platz
  const o = offenerPlatz(12), schuesse = [], ziel = { x: o.x, z: o.z + 10, ebene: 0 };
  const ctx = w => ({ weltSicht: w, zeit: 5, rnd: () => 0.99, einst: { truppen: { genau: 100, schaden: 100 } }, kollision: welt.kollision, gelaende: welt.gelaende, schuesse, schaden() {}, spieler: new Map([['a', ziel]]) });
  const z = { id: '7', x: o.x, z: o.z, ebene: 0, soldat: 'g_s1', ziel: 'a', s: { reak: 0, pause: 0, rest: 0, schussT: 0, druck: 0 } };
  for (let i = 0; i < 20; i++) feuern(z, ziel, 10, GEGNER_WAFFEN.ak, ctx(500), 0.1);
  assert.ok(schuesse.length > 0, 'bei guter Sicht wird geschossen');
  schuesse.length = 0; Object.assign(z.s, { reak: 0, pause: 0, rest: 0, schussT: 0 });
  for (let i = 0; i < 20; i++) assert.equal(feuern(z, ziel, 10, GEGNER_WAFFEN.ak, ctx(8), 0.1), false);
  assert.equal(schuesse.length, 0, 'Ziel jenseits der Sicht (dichter Nebel): kein Schuss');
  schuesse.length = 0; Object.assign(z.s, { reak: 0, pause: 0, rest: 0, schussT: 0 }); ziel.geraetSicht = 30;   // erkennbar bis 27 m
  for (let i = 0; i < 20; i++) feuern(z, ziel, 40, GEGNER_WAFFEN.ak, ctx(500), 0.1);
  assert.equal(schuesse.length, 0, 'Spieler jenseits der Sichtweite seines Geräts: kein Schuss');
});

test('Bots im Krieg sehen Feindsoldaten nicht weiter als die Weltsicht', () => {
  const soldat = { id: '1', x: 0, z: 100, ebene: 0, soldat: 'g_s1', seite: 'n' };
  const r = w => ({ einst: { spielart: 'gefecht' }, zeit: { weltSicht: () => w }, lauf: new Map(), zombies: { liste: new Map([['1', soldat]]) }, welt: { kollision: { sichtfrei: () => true }, innen: null, gelaende: {} } });
  const bot = { x: 0, z: 0, ebene: 0, seite: 'bw' };
  assert.equal(lage(r(600), bot).length, 1, 'klarer Tag: 100 m gesehen');
  assert.equal(lage(r(80), bot).length, 0, 'Nebel 80 m: nicht gesehen');
});
