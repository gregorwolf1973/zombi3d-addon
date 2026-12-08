// Regie (P6): Phasen je nach Zustand der Gruppe; schwache Gruppe bekommt Erholung, starke und nachts mehr; steuert Nachschub und Horden statt sie zu ersetzen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Regie, gruppenLage, SCHWACH } from '../server/regie.mjs';
import { offenerPlatz, sys, spieler, lauf } from './ki_hilfe.mjs';

const w = (mag, res) => ({ plaetze: [{ art: 'pistole', mag }, null], munition: { pistole: res } });
const stark = gruppenLage([{ lp: 100, w: w(15, 60) }, { lp: 100, w: w(15, 60) }]), schwach = gruppenLage([{ lp: 20, w: w(0, 0) }, { lp: 30, w: w(2, 0) }]);
const folge = (lage, sek, opt = { ki: { staerke: 'normal' } }, r = new Regie()) => { const f = []; for (let t = 0; t < sek; t++) { const v = r.schritt(1, lage, opt); if (f.at(-1)?.[0] !== v.phase) f.push([v.phase, t]); } return { f, r }; };

test('Lage der Gruppe: Leben, Munition, Verletzte, Liegende; Bots zählen halb', () => {
  assert.ok(stark.kraft > 0.9); assert.ok(schwach.kraft < SCHWACH);
  const l = gruppenLage([{ lp: 100, w: w(15, 60) }, { lp: 0, unten: true, w: w(15, 60), bot: {} }]);
  assert.ok(l.unten > 0.3 && l.unten < 0.4, 'Bot halb: ' + l.unten);
  assert.equal(gruppenLage([]).kraft, 1);
});

test('Starke Gruppe: Ruhe → Aufbau → Welle → Erholung → Ruhe; nachts und schwer früher', () => {
  const { f } = folge(stark, 240);
  assert.deepEqual(f.slice(0, 5).map(e => e[0]), ['ruhe', 'aufbau', 'welle', 'erholen', 'ruhe']);
  const welle = o => folge(stark, 240, o).f.find(e => e[0] === 'welle')[1];
  assert.ok(welle({ ki: { staerke: 'normal' }, dunkel: 1 }) < welle({ ki: { staerke: 'normal' } }));
  assert.ok(welle({ ki: { staerke: 'schwer' } }) < welle({ ki: { staerke: 'leicht' } }));
});

test('Schwache Gruppe: keine Welle; Welle bricht ab, wenn jemand liegt; Erholung senkt Nachschub und hält Horden an', () => {
  assert.ok(!folge(schwach, 400).f.some(e => e[0] === 'welle'));
  const { r } = folge(stark, 55); while (r.phase !== 'welle') r.schritt(1, stark, { ki: {} });
  for (let i = 0; i < 9; i++) r.schritt(1, schwach, { ki: {} });
  assert.equal(r.phase, 'erholen'); assert.equal(r.werte.hordeRate, 0); assert.ok(r.werte.spawn < 0.7);
});

test('Im Spiel: die Horde kommt in Aufbau oder Welle, ihre Größe folgt dem Zustand; schwache Gruppe bekommt sie viel später', () => {
  const o = offenerPlatz(20);
  const spiel = (figur, sek) => {
    const s = sys({ regie: true }, 5, { horde_je_spieler: 6, horde_start: 20, horde_abstand: 120 });
    const sp = spieler({ x: o.x, z: o.z, ...figur }); let erste = null, groesse = 0, phase = null;
    lauf(s, sp, sek, () => {}, t => { if (erste === null && s.meldung) { erste = t; phase = s.regieWerte.phase; groesse = [...s.liste.values()].filter(z => z.horde).length; } for (const z of s.liste.values()) { z.ziel = null; } });
    return { erste, groesse, phase };
  };
  const a = spiel({ lp: 100, w: w(15, 90) }, 130), b = spiel({ lp: 20, w: w(0, 0) }, 130);
  assert.ok(a.erste !== null && ['aufbau', 'welle'].includes(a.phase), `starke Gruppe: Horde nach ${a.erste} s in ${a.phase}`);
  assert.ok(a.erste >= 20, 'nicht vor der Horden-Uhr'); assert.ok(a.groesse >= 4, 'Größe ' + a.groesse);
  assert.equal(b.erste, null, 'schwache Gruppe: noch keine Horde');
});

test('Welle zieht Untätige zum letzten Lärm; Nachschub wird gesenkt, ohne dass jemand verschwindet; abgeschaltet wie früher', () => {
  const o = offenerPlatz(20), s = sys({ regie: true }), sp = spieler({ x: o.x, z: o.z });
  const z = s.spawn(o.x + 40, o.z); s.merkeLaerm(o.x, o.z); assert.equal(s.wellenZug(sp, 3), 1); assert.ok(z.punkt && Math.hypot(z.punkt.x - o.x, z.punkt.z - o.z) < 10);
  const s2 = sys({ regie: true }, 3, { zombies_grund: 10, zombies_je_spieler: 0 }); s2.nachschubAn = true; s2.erste = false;
  for (let i = 0; i < 10; i++) s2.spawn(o.x + 60 + i, o.z);
  s2.regieWerte = { spawn: 0.5 }; s2.nachschub(1, sp); assert.equal(s2.lebend, 10);
  s2.regieWerte = { spawn: 1.5 }; s2.nachspawn = 0; s2.nachschub(1, sp); assert.equal(s2.lebend, 11);
  const s3 = sys({ regie: false }, 5, { horde_je_spieler: 5, horde_start: 10 }); lauf(s3, sp, 10.2); assert.ok(s3.meldung, 'ohne Regie: Horde nach der Uhr'); assert.equal(s3.regieWerte, null);
});

test('Regie ohne Werte (neues Spiel, wieder eingeschaltet): kein Absturz, sofort neu berechnet', () => {
  const o = offenerPlatz(20), s = sys({ regie: true }, 5, { horde_je_spieler: 5, horde_start: 100 }), sp = spieler({ x: o.x, z: o.z });
  const takt = () => s.hordenSchritt(0.05, sp);
  takt(); takt(); assert.ok(s.regieT > 0, 'mitten im Regie-Takt');
  s.neuStart(); takt(); assert.ok(s.regieWerte, 'nach neuem Spiel');
  s.einst.ki.regie = false; s.kiBereinigen(); takt(); assert.equal(s.regieWerte, null);
  s.einst.ki.regie = true; s.kiBereinigen(); takt(); assert.ok(s.regieWerte, 'nach dem Wiedereinschalten');
});
