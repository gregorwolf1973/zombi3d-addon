// 0.36.0 Weltkacheln: Aufteilung, Planer (Laden/Freigeben nach Abstand), Daten je Kachel, Karten je Kachel wie am Stück, keine fest verdrahtete Kartengröße.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { kachelZahl, kachelListe, kachelNr, abstandKachel, kachelRadien, KachelPlan } from '../gemeinsam/kacheln.mjs';
import { binLesen, instanzenVon, jeKachel } from '../gemeinsam/binaer.mjs';
import { Raster } from '../gemeinsam/raster.mjs';
import { wegeKarte, flaechenKarte, bodenKachel, abstandBei, K_ASPHALT } from '../gemeinsam/bodenkarte.mjs';
import { lichtKarte, hausMaske, lichtKachelSchritte, fensterHaeuser, fensterPlan, fensterQuellen, zugangQuellen } from '../gemeinsam/nachtlicht.mjs';
import { laternenOrte, laternenZustand, laternenQuellen } from '../gemeinsam/laternen.mjs';
import { Gelaende } from '../gemeinsam/gelaende.mjs';
import { Kollision, randNah, randAbstand } from '../gemeinsam/kollision.mjs';
import { schiesse } from '../gemeinsam/schuss.mjs';
import { Wegfeld } from '../server/wegfeld.mjs';
import { rahmen } from '../gemeinsam/karte.mjs';
import { fahrNetz } from '../server/strassennetz.mjs';
import { welt, WELT_ORDNER } from './hilfe.mjs';
import { luecken, ergaenzt, schliessen } from '../../tools/wandluecken_schliessen.mjs';

const lies = n => fs.readFileSync(new URL('../client/welt/' + n, import.meta.url));
const puffer = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const meta = JSON.parse(lies('meta.json')), grund = JSON.parse(lies('haeuser_grund.json')), strassen = JSON.parse(lies('strassen.json'));
const GROSS = { groesse: 1500, kachel: 250 };
const FENSTER = { groesse: 500, kachel: 250 };   // 0.37.0: Die Karte ist 1,5 km groß; die Vergleiche „Kachel gleich Karte am Stück“ laufen auf einem 500-m-Ausschnitt um den Ursprung (wie die frühere Karte)
const ausschnitt500 = boden => { const n = Math.sqrt(boden.length), r = rahmen(meta), aus = new Uint8Array(500 * 500), i0 = Math.round(-250 + r.ox), j0 = Math.round(-250 + r.oz); for (let j = 0; j < 500; j++) aus.set(boden.subarray((j0 + j) * n + i0, (j0 + j) * n + i0 + 500), j * 500); return aus; };

test('Kacheln: Lage, Nummer und Abstand – für jede Kartengröße', () => {
  for (const m of [meta, GROSS, { groesse: 4000, kachel: 250 }]) {
    const n = kachelZahl(m), l = kachelListe(m), R = rahmen(m);
    assert.equal(l.length, n * n);
    for (const t of l) {
      assert.equal(kachelNr(m, (t.x0 + t.x1) / 2, (t.z0 + t.z1) / 2), t.k);
      assert.ok(t.x0 >= R.xw - 1e-6 && t.x1 <= R.xe + 1e-6 && t.z0 >= R.zn - 1e-6 && t.z1 <= R.zs + 1e-6);
    }
    // i von Westen, j von Süden (wie die Dateinamen)
    const sw = l[kachelNr(m, R.xw + 1, R.zs - 1)], no = l[kachelNr(m, R.xe - 1, R.zn + 1)];
    assert.deepEqual([sw.i, sw.j, no.i, no.j], [0, 0, n - 1, n - 1]);
    assert.equal(kachelNr(m, 1e9, 1e9), l[(n - 1) * n].k, 'außerhalb: Randkachel');
  }
  const t = kachelListe(meta)[0];
  assert.equal(abstandKachel(t, t.x0 + 3, t.z0 + 3), 0);
  assert.equal(abstandKachel(t, t.x1 + 30, t.z0 - 40), 50);
});

test('Ladebereiche: je weiter die Sicht, desto weiter – Gelände nie kleiner als die Häuser; die 500-m-Karte ist ab Stufe „mittel“ ganz geladen', () => {
  let vor = null;
  for (const sicht of [200, 260, 330, 400, 480, 720]) {
    const r = kachelRadien({ sicht });
    assert.ok(r.boden >= r.welt && r.welt >= sicht * 1.2, 'über den Nebel hinaus');
    assert.ok(r.fein <= r.welt && r.nah <= r.welt);
    if (vor) for (const k of Object.keys(r)) assert.ok(r[k] >= vor[k], k);
    vor = r;
  }
  assert.ok(kachelRadien({ sicht: 260 }).welt >= Math.hypot(250, 250), 'von jedem Ort der heutigen Karte jede Kachel');
});

// Planer mit Handuhr und von Hand erfüllten Abrufen
function planer({ gleichzeitig = 4 } = {}) {
  const log = [], offen = []; let t = 0;
  const p = new KachelPlan(kachelListe(GROSS), { gleichzeitig, uhr: () => t });
  const ebene = (name, radius, mehr = {}) => p.ebene({ name, radius: () => radius, luft: 60, holen: k => new Promise((ok, fehl) => offen.push({ name, k: k.k, ok, fehl })), bauen: (k, d) => { log.push(['bau', name, k.k]); return { name, k: k.k, d }; }, entladen: i => log.push(['frei', i.name, i.k]), ...mehr });
  const tick = () => new Promise(r => setImmediate(r));
  const erfuellen = async () => { await tick(); for (const o of offen.splice(0)) o.ok('daten ' + o.k); await tick(); };
  const planen = async o => { p.planen(o); await tick(); };   // Abrufe beginnen einen Schritt später
  return { p, log, offen, ebene, erfuellen, planen, tick, uhr: v => { t = v; } };
}

test('Planer: lädt das Nächste zuerst, nur begrenzt viele zugleich, baut und gibt mit Hysterese frei', async () => {
  const { p, log, offen, ebene, erfuellen, planen } = planer({ gleichzeitig: 3 });
  ebene('haus', 300);
  const mitte = [{ x: -600, z: 600 }];   // Südwestecke
  await planen(mitte);
  assert.equal(offen.length, 3); assert.equal(offen[0].k, kachelNr(GROSS, -600, 600), 'die eigene zuerst');
  for (let i = 0; i < 6; i++) { await erfuellen(); await planen(mitte); p.arbeiten(100); }
  const soll = kachelListe(GROSS).filter(t => abstandKachel(t, -600, 600) <= 300).map(t => t.k);
  assert.deepEqual(p.stehende('haus').map(e => e[1].k).sort((a, b) => a - b), soll.sort((a, b) => a - b));
  assert.equal(p.fehlt(-600, 600), false);
  assert.deepEqual(p.fortschritt(), { da: soll.length, soll: soll.length });
  // ein Stück weiter (innerhalb der Hysterese): nichts wird frei
  log.length = 0; p.planen([{ x: -560, z: 560 }]); assert.equal(log.filter(l => l[0] === 'frei').length, 0);
  // weit weg: alles frei, nichts bleibt
  p.planen([{ x: 600, z: -600 }]);
  assert.deepEqual(log.filter(l => l[0] === 'frei').map(l => l[2]).sort((a, b) => a - b), soll);
  assert.equal(p.stand().haus, 0); assert.equal(p.fehlt(600, -600), true);
});

test('Planer: abhängige Ebene baut erst nach ihrer Grundlage und wird zuerst freigegeben; überholte Abrufe verfallen; Fehler werden wiederholt', async () => {
  const { p, log, offen, ebene, erfuellen, planen, tick } = planer({ gleichzeitig: 8 });
  ebene('boden', 100); ebene('fein', 50, { braucht: 'boden', weich: true });
  assert.throws(() => ebene('x', 10, { braucht: 'gibtsnicht' }), /gibtsnicht/);
  const o = [{ x: -625, z: 625 }];
  await planen(o);
  const fein = offen.find(a => a.name === 'fein'), boden = offen.find(a => a.name === 'boden');
  fein.ok('f'); await tick(); p.arbeiten(100);
  assert.deepEqual(log, [], 'ohne Grundlage nicht gebaut');
  boden.ok('b'); await tick(); p.arbeiten(100);
  assert.deepEqual(log.map(l => l.slice(0, 2).join(' ')), ['bau boden', 'bau fein']);
  assert.equal(p.fehlt(-625, 625, 40), false);
  offen.length = 0; log.length = 0; await planen([{ x: 0, z: 0 }]);
  assert.deepEqual(log.map(l => l.slice(0, 2).join(' ')), ['frei fein', 'frei boden'], 'oben zuerst');
  // Abruf läuft, der Betrachter ist schon wieder weg: das Ergebnis verfällt
  const alt = offen.splice(0); assert.ok(alt.length); await planen([{ x: 625, z: -625 }]); for (const a of alt) a.ok('alt'); await tick(); await planen([{ x: 625, z: -625 }]); await erfuellen(); p.arbeiten(100);
  assert.ok(p.stehende('boden').length); for (const [i] of p.stehende('boden')) assert.notEqual(i.d, 'daten alt'); assert.ok(p.stehende('boden').every(([, t]) => abstandKachel(t, 625, -625) <= 100));
  // Fehler: erst nach der Sperrzeit wieder
  const f = planer(); f.ebene('boden', 10); await f.planen(o); const leise = console.warn; console.warn = () => {};
  try { f.offen.splice(0)[0].fehl(new Error('Netz')); await f.tick(); } finally { console.warn = leise; }
  await f.planen(o); assert.equal(f.offen.length, 0); f.uhr(5000); await f.planen(o); assert.equal(f.offen.length, 1);
});

test('Planer: Bauen in Häppchen (Generator) – erst fertig gilt als da; wird die Kachel vorher frei, geschieht nichts mehr', () => {
  let uhr = 0; const log = [];
  const p = new KachelPlan(kachelListe(GROSS), { uhr: () => uhr });
  p.ebene({ name: 'a', radius: () => 10, bauen: function* (t) { log.push('eins'); uhr += 10; yield; log.push('zwei'); uhr += 10; yield; return 'fertig ' + t.k; }, entladen: i => log.push('frei ' + i) });
  const o = [{ x: -625, z: 625 }], k = kachelNr(GROSS, -625, 625);
  p.planen(o); p.arbeiten(1); assert.deepEqual(log, ['eins']); assert.equal(p.inhalt('a', k), null); assert.equal(p.fehlt(-625, 625), true);
  p.arbeiten(1); p.arbeiten(1); assert.equal(p.inhalt('a', k), 'fertig ' + k); assert.equal(p.fehlt(-625, 625), false);
  p.planen([{ x: 625, z: -625 }]); assert.equal(log.at(-1), 'frei fertig ' + k);
  log.length = 0; p.planen(o); p.arbeiten(1); p.planen([{ x: 625, z: -625 }]); for (let i = 0; i < 5; i++) p.arbeiten(100);
  assert.ok(!log.includes('frei undefined') && p.inhalt('a', k) === null);
});

test('Planer: alles() lädt und baut den ganzen Bereich und meldet den Stand', async () => {
  const p = new KachelPlan(kachelListe(GROSS));
  p.ebene({ name: 'a', radius: () => 400, holen: async t => t.k, bauen: (t, d) => d });
  p.ebene({ name: 'b', radius: () => 200, braucht: 'a', bauen: t => t.k });
  const staende = [];
  assert.equal(await p.alles([{ x: 0, z: 0 }], { beiStand: s => staende.push(s) }), true);
  assert.deepEqual(staende.at(-1).da, staende.at(-1).soll); assert.equal(p.fehlt(0, 0), false);
  // mit Deckel (Start): nur die Nähe; danach gilt der volle Bereich wieder
  const q = new KachelPlan(kachelListe(GROSS)); q.ebene({ name: 'a', radius: () => 700, holen: async t => t.k, bauen: (t, d) => d });
  assert.equal(await q.alles([{ x: -625, z: 625 }], { radius: 100 }), true); assert.equal(q.stand().a, 1, 'nur die eigene Kachel');
  assert.equal(q.fehlt(-625, 625), true, 'der volle Bereich fehlt noch'); assert.equal(q.deckel, Infinity);
});

test('Weltdaten je Kachel: eine Häuserdatei je Kachel, Netze und Instanzen liegen an ihrem Platz, zusammen alle Häuser', () => {
  const kacheln = kachelListe(meta), inst = binLesen(puffer(lies('haeuser_inst.bin')));
  assert.ok(!fs.existsSync(new URL('../client/welt/haeuser.bin', import.meta.url)), 'keine Datei der ganzen Welt mehr');
  let dreiecke = 0;
  for (const t of kacheln) {
    const bin = binLesen(puffer(lies(`kacheln/h_${t.i}_${t.j}.bin`)));
    for (const name of ['wand', 'dach', 'flach', 'holz', 'metall']) {
      if (!bin.kopf[name + '_idx']) continue;
      const p = bin.feld(name + '_pos'), i = bin.feld(name + '_idx'); dreiecke += i.length / 3;
      assert.ok(i.reduce((m, v) => Math.max(m, v), 0) < p.length / 3);
      for (let k = 0; k < p.length; k += 3) assert.ok(abstandKachel(t, p[k], p[k + 2]) < 90, `${name} gehört in Kachel ${t.i}/${t.j}`);   // große Hallen ragen hinaus
    }
    for (const f of ['luftbild_%.jpg', 'luftbild_%_klein.jpg']) assert.ok(fs.existsSync(new URL('../client/welt/' + f.replace('%', `${t.i}_${t.j}`), import.meta.url)));
  }
  assert.equal(dreiecke, meta.dreiecke);
  for (const art of ['fenster', 'laden', 'tuer', 'tor']) {
    const l = instanzenVon(inst, art); assert.ok(l.n > 0); assert.equal(l.kachel.length, l.n);
    for (let i = 0; i < l.n; i++) assert.ok(abstandKachel(kacheln[l.kachel[i]], l.a[i * l.st], l.a[i * l.st + 2]) < 90, art);
    assert.equal([...jeKachel(l.kachel).values()].reduce((s, v) => s + v.length, 0), l.n);
  }
});

test('Bodenkarten je Kachel gleichen den Karten am Stück', () => {
  const halb = 250, boden = ausschnitt500(new Uint8Array(lies('boden.bin'))), wege = wegeKarte(strassen, halb), fl = flaechenKarte(boden, wege, halb), bn = Math.sqrt(boden.length);
  for (const t of kachelListe(FENSTER)) {
    const k = bodenKachel({ strassen, boden, halb, t, n: 512 });
    let wMax = 0, fMax = 0;
    const w = k.wege.fenster, wi = Math.round((w.x0 + halb) / w.px), wj = Math.round((w.z0 + halb) / w.px);
    for (let j = 1; j < w.n - 1; j += 3) for (let i = 1; i < w.n - 1; i += 3) for (let c = 0; c < 3; c++) wMax = Math.max(wMax, Math.abs(k.wege.daten[(j * w.n + i) * 4 + c] - wege[((wj + j) * 1024 + wi + i) * 4 + c]));
    const f = k.flaechen.fenster, fi = Math.round(f.x0 + halb), fj = Math.round(f.z0 + halb);
    for (let j = 2; j < f.n - 2; j++) for (let i = 2; i < f.n - 2; i++) for (let c = 0; c < 3; c++) fMax = Math.max(fMax, Math.abs(k.flaechen.daten[(j * f.n + i) * 4 + c] - fl[((fj + j) * bn + fi + i) * 4 + c]));
    assert.ok(wMax <= 1, `Wege ${t.i}/${t.j}: ${wMax}`); assert.ok(fMax <= 6, `Flächen ${t.i}/${t.j}: ${fMax}`);
    // Abstände aus dem Kachelfenster wie aus der ganzen Karte
    const x = t.x0 + 100.3, z = t.z0 + 40.7;
    assert.ok(Math.abs(abstandBei(k.wege.daten, 0, x, z, K_ASPHALT, w.n, w) - abstandBei(wege, halb, x, z, K_ASPHALT)) < 0.05);
  }
});

test('Lichtkarte je Kachel gleicht der Karte am Stück', () => {
  const halb = 250, inst = instanzenVon(binLesen(puffer(lies('haeuser_inst.bin'))), 'fenster'), fenster = [];
  for (let o = 0; o < inst.a.length; o += inst.st) fenster.push({ x: inst.a[o], y: inst.a[o + 1], z: inst.a[o + 2], yaw: inst.a[o + 3], sx: inst.a[o + 4], sy: inst.a[o + 5], klein: !!inst.a[o + 9] });
  const gel = new Gelaende(new Float32Array(puffer(lies('hoehe.bin'))), meta);
  const plan = fensterPlan({ fenster, haus: fensterHaeuser(fenster, grund), boden: (x, z) => gel.terrainAn(x, z) });
  const zust = laternenZustand(laternenOrte({ strassen, ringe: grund, halb }));
  const quellen = [...fensterQuellen(fenster, plan), ...zugangQuellen(welt.innen), ...laternenQuellen(zust)];
  const ganz = lichtKarte({ quellen, maske: hausMaske(grund, 1024, halb), N: 1024, halb, M: 512 });
  for (const t of kachelListe(FENSTER)) {
    const g = lichtKachelSchritte({ t, quellen, ringe: grund }); let s; do { s = g.next(); } while (!s.done);
    const { karte, phasen } = s.value, i0 = t.i * 512, j0 = (1 - t.j) * 512;
    let anders = 0, hell = 0;
    for (let j = 0; j < 512; j++) for (let i = 0; i < 512; i++) for (let c = 0; c < 4; c++) { const a = karte[(j * 512 + i) * 4 + c], b = ganz.karte[((j0 + j) * 1024 + i0 + i) * 4 + c]; if (Math.abs(a - b) > 1) anders++; if (c < 3 && b) hell++; }
    assert.ok(hell > 1000, 'hier leuchtet etwas');
    assert.ok(anders < 40, `Kachel ${t.i}/${t.j}: ${anders} Werte anders`);
    let ph = 0; for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) if (Math.abs(phasen[j * 256 + i] - ganz.phasen[(j0 / 2 + j) * 512 + i0 / 2 + i]) > 1) ph++;
    assert.ok(ph < 40, `Phasen ${t.i}/${t.j}: ${ph}`);
  }
});

test('Ortsraster und schnelle Randprüfung', () => {
  const r = Raster.vonPunkten([[0, 0], [100, 100], [-40, 3]], p => p, 16);
  assert.deepEqual(r.bereich(-50, -5, 5, 5).sort((a, b) => a[0] - b[0]), [[-40, 3], [0, 0]]);
  assert.deepEqual(r.bei(101, 101), [[100, 100]]); assert.equal(r.bei(500, 500).length, 0);
  const ring = grund[3];
  for (let i = 0; i < 400; i++) { const x = ring[0][0] + (i % 20) * 0.3 - 3, z = ring[0][1] + Math.floor(i / 20) * 0.3 - 3; assert.equal(randNah(ring, x, z, 0.5), randAbstand(ring, x, z) < 0.5); }
});

test('Wegfeld: nur Zellen nahe an Hindernissen geprüft – Ergebnis wie bei jeder Zelle', () => {
  const k = welt.kollision, halb = meta.groesse / 2, schnell = new Wegfeld(k, rahmen(meta)), voll = Object.create(Wegfeld.prototype), n = schnell.n;
  Object.assign(voll, { k, halb, ox: schnell.ox, oz: schnell.oz, n, gesperrt: new Uint8Array(n * n), kante: new Uint8Array(n * n), stamm: new Uint8Array(n * n), haus: schnell.haus, nach: new Uint8Array(n * n) });
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) voll.zellePruefen(i, j);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) voll.kantePruefen(i, j);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) voll.nachPruefen(i, j);
  for (const f of ['gesperrt', 'kante', 'nach']) assert.ok(Buffer.from(schnell[f].buffer).equals(Buffer.from(voll[f].buffer)), f);
  assert.equal(schnell.speicher(), schnell.speicher(), 'ein Arbeitsspeicher für alle Wegsuchen');
});

test('Kartengröße nirgends fest: Schüsse, Kollision, Wegfeld und Fahrnetz auf einer 1,5-km-Ebene', () => {
  const m = { groesse: 1500, nh: 751, raster: 2, zref: 0, kachel: 250 }, gel = new Gelaende(new Float32Array(751 * 751), m), k = new Kollision([], 750);
  const s = schiesse({ o: [600, 2, 600], d: [0.995, -0.0999, 0], auge: [600, 2, 600], reichweite: 60, kollision: k, gelaende: gel });
  assert.equal(s.art, 'boden'); assert.ok(s.punkt[0] > 615, 'Boden weit außerhalb der alten ±250 m: ' + s.punkt[0]);
  assert.equal(k.blockiert(600, -600), false); assert.equal(k.blockiert(749, 0), true);
  const netz = fahrNetz({ meta: m, strassen: [{ t: 'residential', b: 5, p: [-700, 400, 700, 400] }, { t: 'residential', b: 5, p: [500, 402, 500, 700] }] });
  assert.ok(netz.knoten.some(a => a.x > 600) && netz.knoten.some(a => [...a.nach.keys()].some(j => netz.knoten[j].s !== a.s)), 'Netz weit außen, an der Einmündung verbunden');
});

test('Quelltext: keine feste Kartengröße in Server, gemeinsamem Code, Client und Weltwerkzeugen', () => {
  const dateien = [...['server', 'gemeinsam', 'client'].flatMap(o => fs.readdirSync(new URL('../' + o, import.meta.url)).filter(f => f.endsWith('.mjs')).map(f => `../${o}/${f}`)),
    ...['welt_vorbereiten.py', 'haeuser.py', 'behaelter_vorbereiten.py', 'boden_vorbereiten.py', 'innen_vorbereiten.mjs', 'pflanzen_platzieren.mjs'].map(f => '../../tools/' + f)];
  const muster = [/\b250 - KARTEN_RAND/, /range\(2\)/, /i < 2; i\+\+\) for \(let j = 0; j < 2/, /HALB = 250/, /> 246\.5/, /luftbild_0_0/, /'684_5304\.gml'/];
  // Stand 23.12.: client/reihengaerten.mjs wegBild() zeichnet ein Plattenmuster 2 × 2 auf eine Textur – das sind keine Weltkacheln; nur diese Funktion wird ausgenommen
  for (const d of dateien) { const s = fs.readFileSync(new URL(d, import.meta.url), 'utf8').replace(d.endsWith('/reihengaerten.mjs') ? /^function wegBild\(\)[\s\S]*?^}/m : /(?!)/, ''); for (const r of muster) assert.ok(!r.test(s), `${d}: ${r}`); }
  assert.ok(fs.existsSync(WELT_ORDNER + '/meta.json'));
});

test('Hauswände ohne Spalt (16.12. Gregor): kein kurzes Wandstück fehlt, und das Werkzeug ergänzt ein herausgenommenes wieder', () => {
  const kacheln = new Map(); for (const t of kachelListe(meta)) kacheln.set(`h_${t.i}_${t.j}.bin`, puffer(lies(`kacheln/h_${t.i}_${t.j}.bin`)));
  const { zahl, offen } = schliessen(kacheln, grund); assert.equal(zahl, 0, 'nach haeuser.py tools/wandluecken_schliessen.mjs laufen lassen'); assert.ok(offen <= 1, `${offen} ohne Nachbarwand`);
  // ein Haus mit 10 cm Versatz, dem dieses Stück fehlt: zwei Wände, darüber nur der Dachrand
  const w = [[0, 0, 5, 0, 0, 3], [5, 0.1, 9, 0.1, 0, 3], [5, 0, 5, 0.1, 3, 3.5]], pos = [], nrm = [], uv = [], col = [], ex = [], idx = [];
  for (const [x0, z0, x1, z1, u, o] of w) { const k = pos.length / 3, seit = x0 === x1; pos.push(x0, u, z0, x1, u, z1, x1, o, z1, x0, o, z0); for (let i = 0; i < 4; i++) { nrm.push(seit ? 127 : 0, 0, seit ? 0 : -127); col.push(200, 190, 180); ex.push(0, 5, 3, 0); } uv.push(0, u, 5, u, 5, o, 0, o); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  const teile = { wand_idx: ['u4', new Uint32Array(idx)], wand_pos: ['f4', new Float32Array(pos)], wand_nrm: ['i1', new Int8Array(nrm)], wand_uv: ['f4', new Float32Array(uv)], wand_col: ['u1', new Uint8Array(col)], wand_ex: ['f4', new Float32Array(ex)] };
  const kopf = {}, daten = []; let off = 0; for (const [k, [typ, a]] of Object.entries(teile)) { kopf[k] = [typ, off, a.byteLength]; daten.push(Buffer.from(a.buffer)); off += a.byteLength; }
  let h = Buffer.from(JSON.stringify(kopf)); h = Buffer.concat([h, Buffer.alloc((4 - h.length % 4) % 4, 32)]); const l = Buffer.alloc(4); l.writeUInt32LE(h.length);
  const buf = puffer(Buffer.concat([l, h, ...daten])), ring = [[[0, 0], [5, 0], [5, 0.1], [9, 0.1], [9, 6], [0, 6]]], fehlt = luecken(binLesen(buf), ring);
  assert.equal(fehlt.length, 1); assert.deepEqual(fehlt[0].oben, [3, 3], 'bis unter den Dachrand'); const neu = ergaenzt(buf, fehlt); assert.equal(neu.zahl, 1); assert.equal(luecken(binLesen(puffer(neu.daten)), ring).length, 0);
});
