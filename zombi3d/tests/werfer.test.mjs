// Werfende Zombies: Abstand halten und zurückweichen, Wurftakt, nur bei Sichtlinie, Flugbahn/Treffer/Ausweichen, Fahrzeuginsassen, Einstellungen (alte Dateien laden weiter).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ZombieSystem } from '../server/zombies.mjs';
import { ausOptionen, grundwerte, bereinige, werferVorgabe, beschreibung, WERFER_FELDER, EinstellungsDatei } from '../server/einstellungen.mjs';
import { ZOMBIE_TYPEN, ZOMBIE_NORMAL } from '../gemeinsam/regeln.mjs';
import { WURF_STANDARD, wurfGeschwindigkeit, wurfSchritt, WURF_TEMPO } from '../gemeinsam/wurf.mjs';
import { LEVEL_KATALOG } from '../gemeinsam/levelkatalog.mjs';
import { welt, offenerPlatz } from './hilfe.mjs';

const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const TYP = ZOMBIE_TYPEN.indexOf('zc_mann2');
const werfer = (mehr = {}) => ({ zc_mann2: { an: true, abstand: 11, takt: 1, schaden: 9, geschoss: 'stein', genau: 100, ...mehr } });
const sys = (w = werfer(), seed = 5) => { const z = new ZombieSystem({ welt, einst: ausOptionen({ zombies_grund: 0, zombies_je_spieler: 0, horde_je_spieler: 0, zombie_werfer: w, zombie_arten: { zc_mann2: true } }), rnd: mulberry(seed) }); z.nachschubAn = false; return z; };
const spieler = (x, z) => new Map([['s0', { x, z, ebene: 0, anim: 'stehen' }]]);
const lauf = (s, sp, sek, schaden = () => {}) => { for (let t = 0; t < sek / 0.05; t++) s.schritt(0.05, sp, schaden); };
const entf = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Zwei Punkte im Abstand d mit Wand dazwischen (Haus), beide frei
function hinterWand(d = 10) {
  const k = welt.kollision;
  for (let i = -200; i <= 200; i += 3) for (let j = -200; j <= 200; j += 3) for (let a = 0; a < 8; a++) {
    const w = a * Math.PI / 4, x1 = i + Math.sin(w) * d, z1 = j + Math.cos(w) * d;
    if (!k.blockiert(i, j, 0.6) && !k.blockiert(x1, z1, 0.6) && !k.sichtfrei(i, j, x1, z1) && welt.innen?.hausAn(i, j) < 0 && welt.innen?.hausAn(x1, z1) < 0) return { a: { x: i, z: j }, b: { x: x1, z: z1 } };
  }
  throw new Error('keine Wand gefunden');
}

test('Flugbahn: die Parabel endet genau am Ziel, Flugzeit = Entfernung / Wurftempo', () => {
  const v = wurfGeschwindigkeit(0, 1.55, 0, 8, 1.0, 6), o = { x: 0, y: 1.55, z: 0, ...v };
  assert.ok(Math.abs(v.t - 10 / WURF_TEMPO) < 1e-9);
  for (let i = 0; i < 1000; i++) wurfSchritt(o, v.t / 1000);
  assert.ok(Math.hypot(o.x - 8, o.z - 6) < 0.05 && Math.abs(o.y - 1.0) < 0.05, `Ziel ${o.x.toFixed(2)} ${o.y.toFixed(2)} ${o.z.toFixed(2)}`);
});

test('Werfer hält Abstand: kommt nicht in den Nahkampf, wirft in seinem Takt; Nahkämpfer derselben Art-Einstellung aus kommen heran', () => {
  const o = offenerPlatz(20), s = sys(), sp = spieler(o.x, o.z), z = s.spawn(o.x + 18, o.z, TYP);
  z.ziel = 's0'; z.reakT = 0;
  let min = Infinity; const wf = [];
  for (let t = 0; t < 20 / 0.05; t++) { s.schritt(0.05, sp, () => {}); min = Math.min(min, entf(z, o)); wf.push(...s.wuerfe.ereignisse.splice(0).filter(e => e[0] === 'wf')); }
  assert.ok(min > 11 * 0.55 - 0.5, 'Mindestabstand ' + min.toFixed(1));
  assert.ok(entf(z, o) > 6 && entf(z, o) < 14, 'hält ungefähr den Wurfabstand: ' + entf(z, o).toFixed(1));
  assert.ok(wf.length >= 6 && wf.length <= 18, 'Würfe in 20 s bei Takt 1 s: ' + wf.length);
  // aus: normaler Nahkämpfer
  const s2 = sys(werfer({ an: false })), z2 = s2.spawn(o.x + 18, o.z, TYP); z2.ziel = 's0'; z2.reakT = 0;
  lauf(s2, sp, 20); assert.ok(entf(z2, o) < 2, 'Nahkämpfer steht beim Spieler: ' + entf(z2, o).toFixed(1)); assert.equal(s2.wuerfe.ereignisse.filter(e => e[0] === 'wf').length, 0);
});

test('Spieler läuft auf den Werfer zu: er weicht zurück und wirft weiter', () => {
  const o = offenerPlatz(20), s = sys(werfer({ takt: 3 })), z = s.spawn(o.x + 11, o.z, TYP);
  z.ziel = 's0'; z.reakT = 0; z.wurfPause = 99;
  const sp = spieler(o.x + 3, o.z);                     // Spieler 8 m vor ihm
  const v0 = entf(z, sp.get('s0'));
  for (let t = 0; t < 4 / 0.05; t++) { const p = sp.get('s0'); p.x += 0.05 * 4; s.schritt(0.05, sp, () => {}); }   // 4 m/s auf ihn zu
  assert.ok(z.x > o.x + 11 + 3, 'er ist zurückgewichen: ' + (z.x - o.x - 11).toFixed(1));
  assert.ok(entf(z, sp.get('s0')) > 3, 'Spieler holt ihn nicht ein, Abstand ' + entf(z, sp.get('s0')).toFixed(1) + ' (vorher ' + v0.toFixed(1) + ')');
});

test('Sichtlinie: hinter einer Wand wirft er nicht', () => {
  const { a, b } = hinterWand(10), s = sys(), z = s.spawn(b.x, b.z, TYP), sp = spieler(a.x, a.z);
  z.ziel = 's0'; z.reakT = 0; z.wurfPause = 0;
  lauf(s, sp, 0.6);                                       // 0,6 s: genug für Ausholen, falls er (fälschlich) werfen wollte
  assert.equal(s.wuerfe.ereignisse.filter(e => e[0] === 'wf').length, 0, 'kein Wurf durch die Wand'); assert.equal(s.wuerfe.liste.length, 0);
  // Geschoss, das direkt auf die Wand fliegt, prallt davor auf
  const o = s.wuerfe.abwerfen({ x: b.x, z: b.z, id: '9', ebene: 0 }, { x: a.x, z: a.z, ebene: 0 }, { schaden: 9, geschoss: 'stein', genau: 100 });
  let treffer = 0; for (let t = 0; t < 60; t++) s.wuerfe.schritt(0.05, sp, () => treffer++, []);
  assert.equal(treffer, 0, 'Wand schützt'); assert.equal(s.wuerfe.liste.length, 0, 'Geschoss ist am Ende'); assert.ok(o.t < 1.5);
  assert.ok(s.wuerfe.ereignisse.some(e => e[0] === 'wi'), 'Aufprall gemeldet');
});

test('Treffer: stehender Spieler wird getroffen (Schaden, Aufprall-Ereignis, Lärm lockt andere Zombies); Läufer weicht aus', () => {
  const o = offenerPlatz(20), s = sys();
  const sp = spieler(o.x, o.z), w = { schaden: 9, geschoss: 'dose', genau: 100 }, quelle = { x: o.x + 11, z: o.z, id: '1', ebene: 0 };
  const andere = s.spawn(o.x + 3, o.z + 8, 0); andere.steht = true; andere.wechsel = 99;
  let schaden = 0; s.wuerfe.abwerfen(quelle, sp.get('s0'), w);
  for (let t = 0; t < 40; t++) s.wuerfe.schritt(0.05, sp, (id, m) => { assert.equal(id, 's0'); schaden += m; }, [andere]);
  assert.equal(schaden, 9, 'ein Treffer mit 9 Schaden');
  const wi = s.wuerfe.ereignisse.find(e => e[0] === 'wi'); assert.ok(wi && wi[1][4] === 1 && wi[1][3] === 1, 'Aufprall mit Treffer, Art Dose');
  assert.ok(andere.punkt, 'Lärm: der Zombie in der Nähe geht zur Aufprallstelle');
  // Läufer: nach dem Abwurf quer 4 m/s → Geschoss geht daneben
  s.wuerfe.ereignisse.length = 0; schaden = 0; s.wuerfe.abwerfen(quelle, sp.get('s0'), w);
  for (let t = 0; t < 40; t++) { sp.get('s0').z += 0.05 * 4; s.wuerfe.schritt(0.05, sp, (id, m) => { schaden += m; }, []); }
  assert.equal(schaden, 0, 'ausgewichen');
  const miss = s.wuerfe.ereignisse.find(e => e[0] === 'wi'); assert.ok(miss && miss[1][4] === 0, 'Aufprall ohne Treffer');
});

test('Treffgenauigkeit: 0 % trifft einen stehenden Spieler selten, 100 % immer', () => {
  const o = offenerPlatz(20), rate = genau => {
    const s = sys(werfer(), 11), sp = spieler(o.x, o.z); let t = 0;
    for (let i = 0; i < 60; i++) { s.wuerfe.abwerfen({ x: o.x + 11, z: o.z, id: '1', ebene: 0 }, sp.get('s0'), { schaden: 1, geschoss: 'stein', genau }); for (let k = 0; k < 40; k++) s.wuerfe.schritt(0.05, sp, () => t++, []); }
    return t / 60;
  };
  assert.equal(rate(100), 1); assert.ok(rate(0) < 0.5, 'bei 0 % streut es breit: ' + rate(0));
});

test('Fahrzeuginsassen und Spieler am Boden sind nicht Ziel (kommen nicht in `spieler`) und nehmen keinen Schaden', () => {
  const o = offenerPlatz(20), s = sys(), z = s.spawn(o.x + 11, o.z, TYP); z.ziel = 's0'; z.reakT = 0; z.wurfPause = 0;
  let schaden = 0; lauf(s, new Map(), 3, () => schaden++);     // der Raum filtert Insassen/Liegende heraus: leere Map
  assert.equal(schaden, 0); assert.equal(s.wuerfe.ereignisse.length, 0, 'ohne Ziel kein Wurf');
});

test('Einstellungen: Vorgabe = zwei realistische und zwei Comic-Arten werfen, Werte begrenzt, alte Datei ohne werfer lädt, Laufzeit nur für erzeugte Werfer', () => {
  const g = grundwerte(), id = LEVEL_KATALOG[0].id, lv = g.zombies.level[id];
  assert.deepEqual(ZOMBIE_NORMAL.filter(n => lv.werfer[n].an).sort(), [...WURF_STANDARD].sort());
  assert.equal(WURF_STANDARD.length, 4); assert.deepEqual(WURF_STANDARD.map(n => n.slice(0, 3)).sort(), ['zc_', 'zc_', 'zr_', 'zr_'], 'je zwei Comic- und realistische Arten');
  const b = bereinige({ zombies: { level: { [id]: { werfer: { zc_mann1: { an: true, abstand: 999, takt: -4, schaden: 'x', geschoss: 'bombe', genau: 150 } } } } } }, g).zombies.level[id].werfer.zc_mann1;
  assert.deepEqual(b, { an: true, abstand: 30, takt: 0.8, schaden: 8, geschoss: 'zufall', genau: 100 });
  const alt = JSON.parse(JSON.stringify(g)); for (const l of Object.values(alt.zombies.level)) delete l.werfer;   // Datei aus der Zeit vor den Werfern
  assert.deepEqual(bereinige(alt).zombies.level[id].werfer, lv.werfer, 'fehlendes werfer → Vorgabe');
  const lz = ausOptionen({}); assert.deepEqual(Object.keys(lz.zombieWerfer).sort(), WURF_STANDARD.filter(n => n.startsWith('zr_')).map(n => String(ZOMBIE_TYPEN.indexOf(n))).sort(), 'erzeugt wird standardmäßig nur der realistische Teil');
  const e = new EinstellungsDatei(null), lvl = e.werte.level; e.aendern({ zombies: { level: { [lvl]: { arten: { zc_mann2: false, zc_dicker: true }, werfer: { zc_dicker: { an: true, abstand: 15 } } } } } });
  const l2 = ausOptionen({}), zr = ZOMBIE_TYPEN.indexOf('zc_dicker'); assert.ok(e.werte.zombies.level[lvl].werfer.zc_dicker.an && e.werte.zombies.level[lvl].werfer.zc_dicker.abstand === 15);
  assert.ok(l2.zombieWerfer[zr] === undefined, 'ausOptionen nutzt Vorgaben, nicht die Datei');
  assert.equal(beschreibung().werferFelder, WERFER_FELDER); assert.ok(beschreibung().werferVorgabe.zc_mann2.an && !beschreibung().werferVorgabe.zc_mann1.an);
  assert.equal(werferVorgabe('zc_anzug').an, true);
});
