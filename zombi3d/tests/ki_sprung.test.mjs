// Sprungangriff (P6): sichtbarer Ansatz, dann Sprung auf die zuletzt gemerkte Stelle: wer stehen bleibt, wird getroffen, wer zur Seite geht, nicht.
// Treffer beim Ansatz bricht ab; Abstand zwischen Sprüngen; abschaltbar; schwer = kürzere Ankündigung.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SPRUNG_FLUG } from '../server/ki_sprung.mjs';
import { wert } from '../server/ki_staerke.mjs';
import { ZA } from '../gemeinsam/regeln.mjs';
import { offenerPlatz, sys, spieler, jaeger, entf } from './ki_hilfe.mjs';

// läuft, bis der Zombie ansetzt; liefert { s, z, sp, o, schaden: [] }
function bisAnsatz(gegner = { sprung: true }, seed = 1) {
  if (seed > 12) throw new Error('kein Ansatz');
  const o = offenerPlatz(20), s = sys(gegner, seed), sp = spieler({ x: o.x, z: o.z }), z = jaeger(s, o.x, o.z + 10), schaden = [];
  for (let t = 0; t < 200 && z.anim !== ZA.ansatz; t++) s.schritt(0.05, sp, (id, m) => schaden.push({ id, m, t: s.zeit }));
  return z.anim === ZA.ansatz ? { s, z, sp, o, schaden } : bisAnsatz(gegner, seed + 1);   // fester Zufall: der erste Startwert, bei dem er ansetzt
}
function bisEnde(f, bewegung = () => {}) {
  let vorlauf = 0, flug = 0;
  for (let t = 0; t < 60 && (f.z.sprung || t === 0); t++) { bewegung(f.sp.get('s0'), f.z); f.s.schritt(0.05, f.sp, (id, m) => f.schaden.push({ id, m })); if (f.z.anim === ZA.ansatz) vorlauf += 0.05; if (f.z.anim === ZA.sprung) flug += 0.05; }
  return { vorlauf, flug };
}

test('Ansatz ist angekündigt (steht geduckt, Blick zum Ziel), Sprung trifft den Stehenden mit mehr Schaden', () => {
  const f = bisAnsatz(); assert.equal(f.z.anim, ZA.ansatz);
  const d0 = entf(f.z, f.o); assert.ok(d0 > 2 && d0 < 5, 'Sprungweite ' + d0.toFixed(1));
  const p0 = { x: f.z.x, z: f.z.z }; f.s.schritt(0.05, f.sp, () => {}); assert.ok(entf(f.z, p0) < 0.05, 'steht beim Ansatz');
  const r = bisEnde(f);
  assert.ok(r.vorlauf >= wert(f.s.einst.ki, 'sprungVorlauf') - 0.16, 'Ankündigung ' + r.vorlauf.toFixed(2) + ' s');
  assert.ok(r.flug > 0.2 && r.flug <= SPRUNG_FLUG + 0.05);
  assert.equal(f.schaden.length, 1); assert.ok(f.schaden[0].m > f.s.einst.zombieSchaden);
});

test('Ausweichen: wer beim Ansatz zur Seite geht (1,8 m/s), wird verfehlt; der Zombie strauchelt', () => {
  const f = bisAnsatz(); bisEnde(f, p => { p.x += 1.8 * 0.05; });
  assert.equal(f.schaden.length, 0, 'verfehlt'); assert.ok(f.z.taumelT > 0.3, 'strauchelt');
});

test('Treffer beim Ansatz bricht den Sprung ab; danach Pause', () => {
  const f = bisAnsatz(); f.s.treffer(f.z, 10, f.o.x, f.o.z);
  assert.equal(f.z.sprung, null); assert.ok(f.z.sprungPause > 3);
});

test('Je Ziel beginnt nicht gleichzeitig ein zweiter Sprung', () => {
  const o = offenerPlatz(20), s = sys({ sprung: true, staerke: 'schwer' }), sp = spieler({ x: o.x, z: o.z });
  const zs = [0, 1, 2, 3].map(i => jaeger(s, o.x + (i - 1.5) * 1.2, o.z + 9));
  const beginn = []; const vorher = new Set();
  for (let t = 0; t < 300; t++) { s.schritt(0.05, sp, () => {}); for (const z of zs) { if (z.sprung && !vorher.has(z.sprung)) { vorher.add(z.sprung); beginn.push(s.zeit); } } }
  assert.ok(beginn.length >= 1);
  let quote = 0; for (let seed = 1; seed <= 40; seed++) { const t = sys({ sprung: true }, seed), q = spieler({ x: o.x, z: o.z }), z = jaeger(t, o.x, o.z + 10); for (let i = 0; i < 80 && !z.sprung; i++) t.schritt(0.05, q, () => {}); if (z.sprung) quote++; }
  assert.ok(quote > 18 && quote < 38, 'bei normaler Stärke setzt gut die Hälfte an, nicht jeder: ' + quote + ' von 40');
  for (let i = 1; i < beginn.length; i++) assert.ok(beginn[i] - beginn[i - 1] >= wert(s.einst.ki, 'sprungFolge') - 0.05, 'Abstand ' + (beginn[i] - beginn[i - 1]).toFixed(2));
});

test('Abschaltbar; Stärke: schwer kündigt kürzer an als leicht', () => {
  const o = offenerPlatz(20), s = sys({ sprung: false }), sp = spieler({ x: o.x, z: o.z }), z = jaeger(s, o.x, o.z + 10);
  for (let t = 0; t < 200; t++) { s.schritt(0.05, sp, () => {}); assert.ok(z.anim !== ZA.ansatz && z.anim !== ZA.sprung); }
  assert.ok(wert({ staerke: 'schwer' }, 'sprungVorlauf') < wert({ staerke: 'leicht' }, 'sprungVorlauf'));
  assert.ok(wert({ staerke: 'schwer' }, 'sprungVorlauf') >= 0.55, 'auch schwer bleibt die Ankündigung erkennbar');
});
