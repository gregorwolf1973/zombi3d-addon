// Paket C (0.41.0): Über niedrige Möbel (bis 0,8 m) steigen – Spieler/Bots nach 0,3 s Drücken (halbes Tempo), Zombies ohne Warten (langsamer);
// hohe Möbel, Wände und Safehouse-Fenster sperren weiter.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Kollision, UEBER_STAEMME } from '../gemeinsam/kollision.mjs';
import { Innen } from '../gemeinsam/innenwelt.mjs';
import { moebelStueck, STEIG_MAX_H } from '../gemeinsam/innenstuecke.mjs';
import { bewegeSpieler, STEIG_ZEIT, STEIG_TEMPO } from '../gemeinsam/bewegung.mjs';
import { TEMPO_GEHEN } from '../gemeinsam/regeln.mjs';
import { zombieGehen } from '../server/zombie_ki.mjs';
import { welt } from './hilfe.mjs';

// Kleine Welt: ein „Haus“ nur mit den übergebenen Möbeln (Art, x, z, Drehung w; Blickrichtung +z bei w = 0, Breite entlang x)
function miniWelt(moebel) {
  const innen = Object.create(Innen.prototype);
  const haus = { wand: [], wand1: [], moebel: moebel.map(([art, x, z, w = 0]) => moebelStueck({ art, x, z, w })).filter(Boolean), moebel1: [] };
  innen.nahe = () => [haus]; innen.ebeneNach = () => 0;
  const k = Object.create(Kollision.prototype);
  Object.assign(k, { innen, staemme: [], turmKreise: new Map(), blockiert: (x, z, r, eb, hopt) => innen.blockiert(x, z, r, eb, hopt), kreiseBei: () => [] });
  return k;
}
const lauf = (k, z, dx, dz, sek, s = 0) => { for (let t = 0; t < sek - 1e-9; t += 0.05) bewegeSpieler(z, { dx, dz, s, b: 0, d: 0.05 }, k); return z; };

test('Höhengrenze: Bett, Couchtisch, Fernsehschrank niedrig; Sofa, Schrank, Regal, Kühlschrank nicht', () => {
  for (const a of ['bett', 'einzelbett', 'couchtisch', 'fernsehschrank', 'feldbett']) assert.ok(moebelStueck({ art: a, x: 0, z: 0, w: 0 }).steig <= STEIG_MAX_H, a);
  for (const a of ['sofa', 'kleiderschrank', 'regal', 'kuehlschrank', 'buecherschrank']) assert.equal(moebelStueck({ art: a, x: 0, z: 0, w: 0 }).steig, undefined, a);
});

test('Spieler läuft gegen ein Bett: erst Drücken (STEIG_ZEIT), dann steigt er hinüber, etwas langsamer (STEIG_TEMPO) und angehoben', () => {
  const k = miniWelt([['bett', 0, 3, 0]]);   // Bett 1,6 (x) × 2,05 (z): von z = 1,975 bis 4,025
  const z = { x: 0, z: 0, blick: 0, anim: 'stehen', ebene: 0 };
  lauf(k, z, 0, 1, 1.0);
  const vorRand = 1.975 - 0.3;
  assert.ok(z.z > vorRand - 0.2 && z.z < vorRand + 0.15, 'bis zum Bett frei, dann gebremst: ' + z.z);   // Gehen 1,5 m/s? bis zum Rand
  const ts = [];   // Zeitpunkt des ersten Weiterkommens nach dem Anstoßen
  const z2 = { x: 0, z: vorRand - 0.01, blick: 0, anim: 'stehen', ebene: 0 };
  let t = 0; while (!k.steigAuf(z2.x, z2.z, 0.3, 0) && t < 3) { bewegeSpieler(z2, { dx: 0, dz: 1, s: 0, b: 0, d: 0.05 }, k); t += 0.05; ts.push(z2.z); }
  assert.ok(t >= STEIG_ZEIT - 0.01 && t <= STEIG_ZEIT + 0.4, 'Steigen nach kurzem Drücken: ' + t);
  assert.ok(k.moebelHub(z2.x, z2.z, 0) > 0, 'angehoben');
  // über das ganze Bett: drüben ankommen, Tempo auf dem Bett = STEIG_TEMPO
  const z3 = { x: 0, z: 0, blick: 0, anim: 'stehen', ebene: 0 }; let auf = 0, strecke = 0;
  for (let i = 0; i < 400 && z3.z < 4.8; i++) { const v0 = z3.z, wasAuf = k.steigAuf(z3.x, z3.z, 0.3, 0); bewegeSpieler(z3, { dx: 0, dz: 1, s: 0, b: 0, d: 0.05 }, k); if (wasAuf) { auf += 0.05; strecke += z3.z - v0; } }
  assert.ok(z3.z >= 4.8, 'drüben angekommen: ' + z3.z);
  assert.ok(Math.abs(strecke / auf / TEMPO_GEHEN - STEIG_TEMPO) < 0.08, 'Tempo auf dem Bett: ' + strecke / auf / TEMPO_GEHEN);
  assert.equal(k.moebelHub(z3.x, z3.z, 0), 0, 'wieder am Boden');
});

test('Schrank (2 m), Sofa (0,85 m) und Kühlschrank blockieren weiter, auch nach langem Drücken', () => {
  for (const art of ['kleiderschrank', 'sofa', 'kuehlschrank', 'regal']) {
    const k = miniWelt([[art, 0, 3, 0]]), z = { x: 0, z: 0, blick: 0, anim: 'stehen', ebene: 0 };
    lauf(k, z, 0, 1, 6);
    assert.ok(z.z < 3 && !k.steigAuf(z.x, z.z, 0.3, 0), art + ' bleibt davor: ' + z.z);
  }
});

test('Vorbeigleiten an einem Bett löst kein Steigen aus', () => {
  const k = miniWelt([['bett', 0, 3, 0]]), z = { x: 1.2, z: 0, blick: 0, anim: 'stehen', ebene: 0 };   // Bettrand x = 0,8, Spieler streift ihn
  lauf(k, z, -0.1, 1, 4, 1);
  assert.ok(z.z > 4.5 && !k.steigAuf(z.x, z.z, 0.3, 0), 'läuft vorbei');
});

test('Zombie steigt ohne Warten über einen Couchtisch, auf ihm langsamer; Schrank hält ihn', () => {
  const ctx = k => ({ kollision: k });
  const k = miniWelt([['couchtisch', 0, 3, 0]]);
  const z = { x: 0, z: 1.0, ebene: 0, umgehT: 0 }; let ma = 0;
  for (let i = 0; i < 200 && z.z < 4.2; i++) { const v0 = z.z, wasAuf = k.steigAuf(z.x, z.z, 0.3, 0); zombieGehen(z, 0, 0.05, ctx(k)); if (wasAuf) ma += (z.z - v0) / 0.05; }
  assert.ok(z.z >= 4.2, 'Zombie drüben: ' + z.z);
  const frei = { x: 0, z: 0, ebene: 0 }; zombieGehen(frei, 0, 0.05, ctx(miniWelt([]))); assert.ok(Math.abs(frei.z - 0.05) < 1e-9);
  assert.ok(ma > 0, 'war auf dem Tisch');
  const k2 = miniWelt([['kleiderschrank', 0, 3, 0]]), z2 = { x: 0, z: 1.0, ebene: 0, umgehT: 0 };
  for (let i = 0; i < 200; i++) { zombieGehen(z2, 0, 0.05, ctx(k2)); assert.ok(!k2.steigAuf(z2.x, z2.z, 0.3, 0) && !k2.blockiert(z2.x, z2.z, 0.1, 0, UEBER_STAEMME), 'nie im Schrank'); }
  assert.ok(UEBER_STAEMME.steig === 2);
});

test('Safehouse-Fenster: über ein Bett vor dem Fenster kommt man nicht durch das (geschlossene) Fenster', () => {
  const innen = welt.innen, kol = welt.kollision;
  assert.ok(innen.fensterListe.length > 0, 'Fenster vorhanden');
  let geprueft = 0;
  for (const d of innen.fensterListe) {
    const h = innen.haeuser[d.hk], ht = 1.025, tx = -d.nz, tz = d.nx;
    const bett = moebelStueck({ art: 'einzelbett', x: d.x - d.nx * (ht + 0.1), z: d.z - d.nz * (ht + 0.1), w: Math.atan2(0, 0) });
    // Bett längs der Wandnormalen drehen: Längsachse (Dicke ht entlang u) – selbst setzen
    Object.assign(bett, { cx: d.x - d.nx * (ht + 0.1), cz: d.z - d.nz * (ht + 0.1), ux: tx, uz: tz, hl: 0.5, ht });
    const start = [d.x - d.nx * (2 * ht + 1.3), d.z - d.nz * (2 * ht + 1.3)];
    h.moebel.push(bett);
    try {
      if (kol.blockiert(start[0], start[1], 0.4, 0)) continue;
      const z = { x: start[0], z: start[1], blick: 0, anim: 'stehen', ebene: 0 }; let drauf = false;
      for (let i = 0; i < 160; i++) { bewegeSpieler(z, { dx: d.nx, dz: d.nz, s: 0, b: 0, d: 0.05 }, kol); drauf ||= innen.steigAuf(z.x, z.z, 0.3, 0); }
      if (!drauf) continue;   // anderes Hindernis davor: nächstes Fenster
      geprueft++;
      assert.ok((z.x - d.x) * d.nx + (z.z - d.z) * d.nz < 0, 'nicht durchs Fenster: ' + d.id);
      if (geprueft >= 2) break;
    } finally { h.moebel.pop(); }
  }
  assert.ok(geprueft > 0, 'mindestens ein Fenster geprüft');
});

// ---- Zusatz: Zombie nach dem Einstieg durchs Fenster (server/ki_klettern.mjs)
import { ZombieSystem } from '../server/zombies.mjs';
import { TuerSystem } from '../server/tueren.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { mulberry32 } from '../server/fundtabellen.mjs';

test('Zombie steigt durchs offene Fenster ein und läuft dann ohne Umweg an der Wand direkt zum Helden (Abstand sinkt stetig)', () => {
  const inn = welt.innen; let ok = 0;
  for (const d of inn.fensterListe) {
    const hero = { x: d.x - d.nx * 4.2, z: d.z - d.nz * 4.2 }, start = { x: d.x + d.nx * 2.2, z: d.z + d.nz * 2.2 };
    d.offen = true; d.kaputt = false; d.barr = 0;
    if (welt.kollision.blockiert(hero.x, hero.z, 0.5, 0) || welt.kollision.blockiert(start.x, start.z, 0.5, 0) || !welt.kollision.sichtfrei(d.x - d.nx * 0.3, d.z - d.nz * 0.3, hero.x, hero.z, 0)) { d.offen = false; continue; }
    const s = new ZombieSystem({ welt, einst: ausOptionen({}), rnd: mulberry32(5) }); s.nachschubAn = false;
    const raum = { welt, lauf: new Map(), zombies: s, clients: [], clientSenden() {} }; s.tueren = new TuerSystem(raum);
    const z = s.spawn(start.x, start.z, 0); z.ziel = 's0'; z.reakT = 0; z.umwegT = 6; z.umwegN = 2; z.pfZwang = 3;   // typischer Zustand nach Klemmen vor dem Fenster
    const sp = new Map([['s0', { anim: 'stehen', x: hero.x, z: hero.z }]]); let nach = false, warK = false, dMin = 1e9, rueck = 0, beisst = 0, t = 0;
    for (; t < 14 / 0.05 && !beisst; t++) {
      s.schritt(0.05, sp, () => { beisst++; });
      const dist = Math.hypot(z.x - hero.x, z.z - hero.z);
      if (warK && !z.kletter) { assert.ok(z.umwegT === 0 && z.pfZwang === 0 && !z.gang && !z.platz, 'alter Weg-Zustand nach dem Einstieg verworfen'); assert.ok(Math.abs(Math.sin(z.blick - Math.atan2(hero.x - z.x, hero.z - z.z))) < 0.2, 'Blick zum Helden'); }
      warK = !!z.kletter;
      if (!z.kletter && (z.x - d.x) * d.nx + (z.z - d.z) * d.nz < -0.4) nach = true;
      if (nach) { if (dist > dMin + 0.15) rueck++; dMin = Math.min(dMin, dist); }
    }
    d.offen = false;
    if (!nach) continue;
    ok++;
    assert.ok(beisst, 'Zombie ist nach wenigen Sekunden beim Helden (t=' + t * 0.05 + ' s)'); assert.equal(rueck, 0, 'Abstand nimmt nach dem Einstieg stetig ab');
    if (ok >= 2) break;
  }
  assert.ok(ok > 0, 'mindestens ein Fenster geprüft');
});
