// 25.12. Bordkanonen im Vergleich (Gregor: „ja, Kanonen ändern“): Panzerkanone gegen Panzer nach Panzerung und Seite, 20-mm- schwächer als 30-mm-Kanone, Skyranger schneller, alte Vorgaben einmalig umgestellt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { KANONE_WUCHT, MK_TREFFER, MK_BW, mkAnzahl, raketenAnteil } from '../gemeinsam/panzertreffer.mjs';
import { PANZERUNG, HINTEN, KriegsWaffen } from '../server/kriegswaffen.mjs';
import { turmPause } from '../gemeinsam/kanone.mjs';
import { kanoneUmstellen, grundwerte, laufzeit } from '../server/einstellungen.mjs';

const schuesse = (art, anteil) => Math.ceil(PANZERUNG[art].lp / (KANONE_WUCHT * anteil) - 1e-9);
test('Panzerkanone: von vorn T-90 zwei, Leopard drei Treffer, Schützenpanzer einer; Seite und Heck immer einer', () => {
  assert.deepEqual(['t80', 'leopard', 'puma', 'btr82', 'marder', 'pzh'].map(a => schuesse(a, PANZERUNG[a].vorn)), [2, 3, 2, 1, 1, 1]);
  for (const a of Object.keys(PANZERUNG)) { assert.equal(schuesse(a, 1), 1, a); assert.equal(schuesse(a, HINTEN), 1, a); }
  const q = fs.readFileSync(new URL('../server/kolonne.mjs', import.meta.url), 'utf8');
  for (const a of ['t80', 'leopard']) assert.match(q, new RegExp(`  ${a}: \\{ hoch: [^}]*waffe: 'kanone'[^}]*radius: 10[^}]*wucht: KANONE_WUCHT`), 'KI-' + a + ' rechnet wie der Spieler');
});
test('Maschinenkanone: BTR hält mindestens 30 Treffer aus (Gregor 25.12.), T-90 40, Marder braucht 40 und ist gegen den T-90 wirkungslos', () => {
  assert.equal(mkAnzahl('btr82', 'puma'), 30); for (const s of ['marder', 'puma', 'boxer', 'skyranger']) assert.ok(mkAnzahl('btr82', s) >= 30, s); assert.equal(mkAnzahl('t80', 'puma'), 40); assert.equal(mkAnzahl('btr82', 'marder'), 40); assert.equal(mkAnzahl('t80', 'marder'), Infinity);
  for (const z of Object.keys(MK_TREFFER)) assert.ok(mkAnzahl(z, 'marder') > MK_TREFFER[z], z);
  assert.ok(Math.abs(raketenAnteil('mk', 40, 'btr82') - 1 / 40) < 1e-12); assert.equal(raketenAnteil('mk', 0, 'leopard'), 0);
  // Marder auf T-90: kein Schaden, ein Hinweis (nicht bei jedem Schuss)
  const post = [], raum = { clientSenden: (...a) => post.push(a), fahr: { liste: [] }, einst: {}, zeitMs: 1e6 }, kw = Object.create(KriegsWaffen.prototype); kw.raum = raum; kw.schaden = new Map(); kw.fahrzeuge = () => [{ g: ziel, f: ziel }];
  const ziel = { art: 't80', x: 10, z: 0, w: 0, l: 7, b: 3.4 };
  for (let i = 0; i < 50; i++) assert.equal(kw.mkTreffer(10, 0, [1, 0, 0], 'a', { art: 'marder' }), null);
  assert.equal(kw.schaden.size, 0); assert.equal(post.length, 1); assert.match(post[0][2], /durchschlägt diesen Panzer nicht/);
});
test('Takt: der Skyranger feuert dreimal so schnell wie der Puma, nie unter 0,05 s', () => {
  assert.ok(Math.abs(turmPause('skyranger', 0.3) - 0.1) < 1e-9); assert.equal(turmPause('puma', 0.3), 0.3); assert.equal(turmPause('skyranger', 0.12), 0.05);
});
test('gespeicherte alte Vorgaben der Leopard-Kanone einmalig umgestellt, eigene Werte bleiben', () => {
  const a = kanoneUmstellen({ fahrzeuge: { kanoneSchaden: 400, kanoneRadius: 5, mkPause: 0.15 } }); assert.deepEqual(a.fahrzeuge, { kanoneSchaden: 500, kanoneRadius: 10, mkPause: 0.15 }); assert.equal(kanoneUmstellen(a), a);
  assert.deepEqual(kanoneUmstellen({ fahrzeuge: { kanoneSchaden: 700, kanoneRadius: 7 } }).fahrzeuge, { kanoneSchaden: 700, kanoneRadius: 7 });
  const k = laufzeit(grundwerte()).fahr.kanone; assert.equal(k.schaden, 500); assert.equal(k.radius, 10);
});

// ---------- 25.12. „Der Marder hat gerade zwei BTR mit wenigen Schüssen zerstört, es sollte min. 30 Schüsse brauchen und der BTR sollte zurückschießen“ ----------
import { KolonnenSystem, BORD } from '../server/kolonne.mjs';
const mkArten = Object.keys(BORD).filter(a => BORD[a].waffe === 'mk');
function schiessRaum(ziel) {
  const post = [], raum = { lauf: new Map(), zombies: { zeit: 100, liste: new Map() }, einst: { spielart: 'gefecht' }, broadcast: (...a) => post.push(a), clientSenden: (...a) => post.push(a), einschlaege: { sprengen() {} },
    fahr: { liste: [ziel], plattmachen(g) { g.platt = true; return true; }, mkLoch() {}, mkAufAuto(von, x, z) { const g = this.liste.find(q => q !== von && !PANZERUNG[q.art]); if (g) g.mk = (g.mk ?? 0) + 1; } },
    welt: { gelaende: { terrainAn: () => 0, hoeheAn: () => 0 }, kollision: { sichtfrei: () => true } } };
  raum.kriegswaffen = Object.assign(Object.create(KriegsWaffen.prototype), { raum, schaden: new Map(), rpgMap: new Map(), rnd: () => 0.5 }); raum.kolonnen = new KolonnenSystem(raum, () => 0.5); return raum;
}
const fahrzeug = (art, k, x, z, w = 0) => ({ k, art, x, z, w, l: 7, b: 3, turm: w, rohr: 0, v: 0, insassen: [] });
test('KI-Maschinenkanonen: gleiche Trefferzahl wie beim Spieler, von jeder Seite', () => {
  assert.deepEqual(mkArten.sort(), ['boxer', 'btr82', 'lynx', 'marder', 'puma']); for (const a of mkArten) assert.equal(BORD[a].wucht, undefined, a + ' rechnet nicht mehr mit Wucht');
  for (const [von, auf] of [['marder', 'btr82'], ['puma', 'btr82'], ['btr82', 'marder'], ['btr82', 'puma'], ['btr82', 'leopard']]) for (const w of [0, Math.PI / 2, Math.PI]) {
    const ziel = fahrzeug(auf, 2, 0, 60, w), r = schiessRaum(ziel), n = mkAnzahl(auf, von, true); assert.ok(n >= 30 && n < 100, `${von} → ${auf}: ${n}`);
    for (let i = 1; i <= n; i++) { r.kriegswaffen.panzerTreffer({ g: ziel, f: ziel }, 0, [0, 0, 1], null, false, 'mk', false, n); assert.equal(!!ziel.platt, i === n, `${von} → ${auf} Treffer ${i}/${n}`); }
  }
  assert.equal(mkAnzahl('leopard', 'marder', true), Infinity); assert.equal(mkAnzahl('marder', 'puma'), Infinity, 'der Spieler beschädigt eigene Fahrzeuge nicht'); for (const a of Object.keys(PANZERUNG)) assert.ok(MK_TREFFER[a] || MK_BW[a], a + ' fehlt in der Tabelle');
});
test('Bordkanone eines Spielers verrät ihn: der BTR dreht den Turm und schießt zurück', () => {
  const btr = fahrzeug('btr82', 2, 0, 60, 0), r = schiessRaum(btr), puma = fahrzeug('puma', 1, 0, -40); r.fahr.liste.push(puma); r.lauf.set('a', { fz: 1, x: 0, z: -40, seite: 'bw' }); r.fahr.liste = Object.assign([undefined, puma, btr].filter(Boolean), { 1: puma, 2: btr }); r.fahr.liste[0] = fahrzeug('golf', 0, 5e6, 0);
  r.kriegswaffen.fahrzeuge = () => [{ g: btr, f: btr }]; const Ko = r.kolonnen, schuesse = []; Ko.schuss = (K, g) => { schuesse.push(g.art); return null; };
  assert.equal(btr.kolonne, undefined); r.kriegswaffen.mkTreffer(0, 57, [0, 0, 1], 'a', puma); assert.ok(btr.kolonne, 'bemannt'); assert.ok(btr.kz.droht, 'kennt den Schützen');
  for (let t = 0; t < 9; t += 0.05) { r.zombies.zeit += 0.05; Ko.bordwaffe(btr.kolonne.K, btr, Ko.feinde('n'), 0.05); } assert.ok(schuesse.length >= 4, 'schießt zurück: ' + schuesse.length); assert.ok(Math.abs(Math.abs(btr.turm) - Math.PI) < 0.1, 'Turm nach hinten');
});
test('Weitere Treffer kürzen die Ladezeit nicht: ein T-90 im Dauerfeuer schießt nicht schneller', () => {
  const zaehl = beschuss => { const t = fahrzeug('t80', 2, 0, 60, Math.PI), r = schiessRaum(t), puma = fahrzeug('puma', 1, 0, -40); r.fahr.liste = [fahrzeug('golf', 0, 5e6, 0), puma, t]; const Ko = r.kolonnen; Ko.bemannen(puma, 'bw', true); Ko.bemannen(t, 'n', true); let n = 0; Ko.schuss = (K, g, B) => { if (B === BORD.t80) n++; return null; };
    for (let s = 0; s < 60; s += 0.05) { r.zombies.zeit += 0.05; if (beschuss) Ko.beschossen(t, { x: 0, z: -40, fz: puma }); Ko.bordwaffe(t.kolonne.K, t, Ko.feinde('n'), 0.05); } return n; };
  const ohne = zaehl(false), mit = zaehl(true); assert.ok(ohne >= 5 && ohne <= 8, 'ohne ' + ohne); assert.ok(mit <= ohne + 1, `mit ${mit}, ohne ${ohne}`);
});
