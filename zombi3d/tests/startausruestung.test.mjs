// Ausrüstungswahl beim Start im Krieg: Regeln (gemeinsam/startausruestung.mjs) und Ausgabe (server/startausruestung.mjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import { START_PLAETZE, START_KATALOG, startVorgabe, startPruefen, startHindernis, startBelegt, startDinge, startAngebot } from '../gemeinsam/startausruestung.mjs';
import { GEGENSTAENDE } from '../gemeinsam/gegenstaende.mjs';
import { WAFFEN } from '../gemeinsam/waffen.mjs';
import { Lauf } from '../server/spieler.mjs';
import { startAusgeben, startBeitritt, startNeu } from '../server/startausruestung.mjs';
import { ausraeumen } from '../server/buendel.mjs';

const KRIEG = { spielart: 'gefecht', startwahl: { an: true, neu: true, aus: [] } };
const lauf = (seite = 'bw') => { const l = new Lauf({ x: 0, z: 0, blick: 0 }, 2, 8); l.seite = seite; return l; };

test('Katalog: jeder Eintrag ist ein Gegenstand, schwere Waffen 2 Plätze, jede Seite hat Sturmgewehr, MG und Panzerabwehr', () => {
  for (const e of START_KATALOG) assert.ok(e.id === 'munition' || GEGENSTAENDE[e.id], e.id);
  for (const id of ['mg3', 'pkm', 'scharf', 'panzerfaust', 'rpg7']) assert.equal(START_KATALOG.find(e => e.id === id).p, 2, id);
  const bw = startAngebot('bw').map(e => e.id), n = startAngebot('n').map(e => e.id);
  assert.ok(bw.includes('gewehr') && bw.includes('mg3') && bw.includes('panzerfaust') && !bw.includes('ak') && !bw.includes('rpg7'));
  assert.ok(n.includes('ak') && n.includes('pkm') && n.includes('rpg7') && !n.includes('gewehr') && !n.includes('mg3'));
});
test('Vorgabe und Prüfung: 4 Plätze, eine Waffe je Waffenplatz, eine Weste, fremde Seite und Unsinn fallen weg', () => {
  assert.deepEqual(startVorgabe('bw'), ['gewehr', 'kampfheadset', 'splitterweste', 'helm']); assert.ok(startVorgabe('n').includes('kampfheadset'), '0.99.261 Headset vorausgewählt'); assert.deepEqual(startVorgabe('n')[0], 'ak');
  assert.deepEqual(startPruefen(undefined, 'bw'), startVorgabe('bw')); assert.deepEqual(startPruefen([], 'bw'), [], 'leer bleibt leer');
  assert.deepEqual(startPruefen(['ak', 'gewehr', 'mg3', 'helm', 'helm', 42, 'quatsch', 'schutzweste', 'splitterweste', 'verband', 'verband'], 'bw'), ['gewehr', 'helm', 'schutzweste', 'verband']);
  assert.deepEqual(startPruefen(['mg3', 'panzerfaust', 'helm'], 'bw'), ['mg3', 'panzerfaust'], 'zwei schwere Waffen füllen alles'); assert.equal(startBelegt(['mg3', 'panzerfaust']), START_PLAETZE);
  assert.match(startHindernis(['pistole'], 'panzerfaust', 'bw'), /Pistole oder Panzerabwehr/); assert.match(startHindernis(['gewehr'], 'scharf', 'bw'), /Langwaffe/);
  assert.match(startHindernis(['gewehr', 'helm', 'verband'], 'mg3', 'bw'), /2 freie/); assert.equal(startHindernis(['verband'], 'verband', 'bw'), '', 'Verbände mehrfach');
  assert.deepEqual(startPruefen(['gewehr', 'helm'], 'bw', ['helm']), ['gewehr'], 'in der Verwaltung abgewählt'); assert.deepEqual(startVorgabe('bw', ['gewehr', 'helm']), ['kampfheadset', 'splitterweste']);
});
test('Dinge: Waffe geladen mit Reserve, „Munition“ gibt für jede Waffe dazu, Rucksack zuerst', () => {
  assert.deepEqual(startDinge(['gewehr', 'munition', 'splitterweste', 'helm']), [{ id: 'gewehr', n: 1, mag: 30 }, { id: 'splitterweste', n: 1 }, { id: 'helm', n: 1 }, { id: 'mun_gewehr', n: 120 }]);
  assert.deepEqual(startDinge(['helm', 'rucksack'])[0], { id: 'rucksack', n: 1 });
  const d = startDinge(['mg3', 'panzerfaust']); assert.deepEqual(d.find(x => x.id === 'mun_rakete'), { id: 'mun_rakete', n: 2 }); assert.deepEqual(d.find(x => x.id === 'mun_gewehr'), { id: 'mun_gewehr', n: 120 }, 'MG mit einem Gurt Reserve (21.12.)'); assert.deepEqual(startDinge(['mg5']), [{ id: 'mg5', n: 1, mag: 100 }, { id: 'mun_gewehr', n: 100 }]);
  assert.deepEqual(startDinge(['mg3', 'munition', 'munition']).find(x => x.id === 'mun_gewehr'), { id: 'mun_gewehr', n: 360 });
  assert.deepEqual(startDinge(['granate', 'granate']).filter(x => x.id === 'granate').reduce((s, x) => s + x.n, 0), 4);
  for (const e of START_KATALOG) for (const x of startDinge([e.id])) assert.ok(GEGENSTAENDE[x.id] && x.n <= GEGENSTAENDE[x.id].stapel * 2, x.id);
});
test('Ausgabe: Vorgabe ersetzt die Pistole – G95 in der Hand, Weste an, Helm auf, 60 Schuss Reserve, Headset (0.99.261 statt Munition)', () => {
  const l = lauf(); assert.equal(startBeitritt(KRIEG, l, undefined, false), '');
  assert.deepEqual(l.w.plaetze, [null, { art: 'gewehr', mag: 30 }]); assert.equal(l.w.aktiv, 2); assert.equal(l.w.weste?.id, 'splitterweste'); assert.equal(l.w.helm?.id, 'helm');
  assert.equal(l.w.munition.gewehr, 60); assert.equal(l.w.munition.pistole, 0); assert.deepEqual(l.inv.plaetze.map(p => p.id).sort(), ['kampfheadset', 'mun_gewehr']);   // 0.99.261 Headset aus der Vorgabe
});
test('Ausgabe: MG3 + Panzerfaust, Seite N bekommt ihre Waffen, Rucksack wird angelegt', () => {
  const a = lauf(); startBeitritt(KRIEG, a, ['mg3', 'panzerfaust'], false);
  assert.deepEqual(a.w.plaetze, [{ art: 'panzerfaust', mag: 1 }, { art: 'mg3', mag: WAFFEN.mg3.magazin }]); assert.equal(a.w.aktiv, 2); assert.equal(a.w.munition.rakete, 2);
  const n = lauf('n'); startBeitritt(KRIEG, n, ['gewehr', 'ak', 'rucksack', 'verband', 'granate'], false);
  assert.deepEqual(n.startwahl, ['ak', 'rucksack', 'verband', 'granate']); assert.equal(n.w.plaetze[1].art, 'ak'); assert.equal(n.inv.rucksack, true); assert.equal(n.inv.zaehle('verband'), 3); assert.equal(n.inv.zaehle('granate'), 2);
});
test('Rückkehrer behalten ihre Ausrüstung; Zombie-Spielart und ausgeschaltet: unverändert; Bots bekommen die Vorgabe', () => {
  const r = lauf(), vorher = JSON.stringify([r.w.plaetze, r.inv.plaetze]);
  assert.match(startBeitritt(KRIEG, r, ['mg3'], true), /schon im Spiel/); assert.equal(JSON.stringify([r.w.plaetze, r.inv.plaetze]), vorher); assert.deepEqual(r.startwahl, ['mg3'], 'die Wahl gilt ab dem nächsten Neustart');
  for (const einst of [{ spielart: 'zombies', startwahl: { an: true } }, { spielart: 'gefecht', startwahl: { an: false } }, { spielart: 'gefecht' }]) {
    const l = lauf(); assert.equal(startBeitritt(einst, l, ['mg3'], false), ''); assert.equal(l.w.plaetze[0].art, 'pistole'); assert.equal(l.startwahl, undefined);
  }
  const b = lauf(); b.bot = {}; delete b.seite; startBeitritt(KRIEG, b, ['mg3'], false); assert.equal(b.w.plaetze[1]?.art, 'gewehr', 'Bots: Vorgabe statt Pistole'); assert.equal(b.w.helm?.id, 'helm');
  ausraeumen(b); startNeu(KRIEG, b, true); assert.equal(b.w.plaetze[1]?.art, 'gewehr', 'Bot nach dem Tod wieder mit Gewehr');
});
test('Neustart nach dem Tod: dieselbe Wahl noch einmal – nur wenn in der Verwaltung an; neues Spiel immer', () => {
  const l = lauf(); startBeitritt(KRIEG, l, ['gewehr', 'helm'], false); l.w.plaetze[1].mag = 3;
  l.unten = true; ausraeumen(l); assert.deepEqual(l.w.plaetze, [null, null]);
  startNeu({ ...KRIEG, startwahl: { ...KRIEG.startwahl, neu: false } }, l, true); assert.deepEqual(l.w.plaetze, [null, null], 'ausgeschaltet: leere Hände');
  startNeu(KRIEG, l, true); assert.deepEqual(l.w.plaetze[1], { art: 'gewehr', mag: 30 }); assert.equal(l.w.helm?.id, 'helm'); assert.equal(l.unten, true, 'Zustand unberührt');
  ausraeumen(l); startNeu({ ...KRIEG, startwahl: { ...KRIEG.startwahl, neu: false } }, l, false); assert.equal(l.w.plaetze[1]?.art, 'gewehr', 'neues Spiel');
  startAusgeben(l, []); assert.deepEqual(l.w.plaetze, [null, null]); assert.deepEqual(l.inv.plaetze.map(p => p.id), [], 'leere Wahl: nichts, auch kein Headset (0.99.261)');
});

test('0.99.79 Bots im Gefecht: Rucksack, Sturmgewehr + 80 Schuss, Panzerfaust/RPG + 2 Geschosse, großes Medikit, Weste, Helm; Abgewähltes fehlt', async () => {
  const { botStartDinge, BOT_START } = await import('../gemeinsam/startausruestung.mjs');
  const { willNehmen } = await import('../server/botkampf.mjs');
  for (const [seite, g, pz] of [['bw', 'gewehr', 'panzerfaust'], ['n', 'ak', 'rpg7']]) {
    const b = lauf(seite); b.bot = {}; startBeitritt(KRIEG, b, undefined, false);
    assert.equal(b.inv.rucksack, true, seite + ': Rucksack angelegt');
    assert.equal(b.w.plaetze[1]?.art, g); assert.equal(b.w.plaetze[0]?.art, pz, seite + ': Panzerabwehr auf Platz 1');
    assert.equal(b.inv.zaehle('mun_' + WAFFEN[g].munition), BOT_START.reserve); assert.equal(b.inv.zaehle('mun_rakete'), BOT_START.geschosse);
    assert.equal(b.inv.zaehle('medikit'), 1); assert.ok(b.w.weste && b.w.helm);
    ausraeumen(b); startNeu(KRIEG, b, true); assert.equal(b.inv.zaehle('medikit'), 1, seite + ': nach dem Tod wieder (Verwaltung „neu“ an)');
  }
  assert.ok(!botStartDinge('bw', ['panzerfaust', 'medikit']).some(d => ['panzerfaust', 'medikit', 'mun_rakete'].includes(d.id)), 'in der Verwaltung abgewählt');
  const mensch = lauf(); startBeitritt(KRIEG, mensch, ['pistole'], false); assert.equal(mensch.inv.zaehle('medikit'), 0); assert.equal(mensch.w.plaetze[0]?.art, 'pistole');
  // Nachschub: Gewehrmunition bis 80, Medikit bis 2, Rucksack, wenn noch keiner
  const raum = { einst: { spielart: 'gefecht', barrikaden: {} }, lauf: new Map(), behaelter: null };
  const b = lauf(); b.bot = {}; startBeitritt(KRIEG, b, undefined, false);
  b.inv.entferne('mun_gewehr', 50); assert.equal(willNehmen(raum, b, 'mun_gewehr', 'boden'), 50, 'füllt bis 80 auf');
  assert.equal(willNehmen(raum, b, 'medikit', 'boden'), 1, 'nimmt ein zweites Medikit');
  const ohne = lauf(); ohne.bot = {}; assert.equal(willNehmen(raum, ohne, 'rucksack', 'boden'), 1, 'ohne Rucksack: nimmt einen');
  assert.equal(willNehmen(raum, b, 'rucksack', 'boden'), 0, 'mit Rucksack: keinen zweiten');
});

test('0.99.79 Lukas (bw_a2) und Soldat: unter Zivil, nie Bot, nie KI-Soldat der Bundeswehr', async () => {
  const R = await import('../gemeinsam/regeln.mjs'), { GEGNER } = await import('../gemeinsam/gegner.mjs');
  for (const n of ['bw_a2', 'soldat']) {
    assert.ok(!R.HELDEN_BW.includes(n) && R.HELDEN_ZIVIL.includes(n) && R.HELDEN_NIE_BOT.includes(n), n);
    assert.equal(R.HELDEN_KRIEG_GRUPPEN.find(g => g.passt(n)).id, 'zivil', n + ' im Reiter Zivil');
    assert.ok(!Object.values(GEGNER).some(g => g.figur === n), n + ' keine KI-Figur');
  }
  assert.equal(new Set(R.HELDEN_KRIEG).size, R.HELDEN_KRIEG.length, 'jeder Held einmal');
});
