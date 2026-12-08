// Rollen (P6): Anteile aus der Verwaltung; Schleicher kommt geduckt von hinten; Kreischer ruft andere und hält Abstand; Brecher zäh, rammt Türen auf;
// Lauerer liegt still und steht auf, wenn man nahe ist (oder getroffen); Netz-Merkmal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rolleWaehlen, BRECHER } from '../server/ki_rollen.mjs';
import { ausOptionen } from '../server/einstellungen.mjs';
import { TuerSystem } from '../server/tueren.mjs';
import { ROLLE, ZA, ZOMBIE_TYPEN, zombieMerkmal, zombieRolle } from '../gemeinsam/regeln.mjs';
import { welt, offenerPlatz, sys, spieler, lauf, jaeger, entf, mulberry } from './ki_hilfe.mjs';

const TYP = ZOMBIE_TYPEN.indexOf('zc_mann1'), KI = { rollen: true, schleicher: 10, kreischer: 5, brecher: 6, lauerer: 6 };
const mit = (s, rolle, x, z) => { const o = s.spawn(x, z, TYP, 0, {}, rolle); return o; };

test('Anteile: ungefähr wie eingestellt; abgeschaltet, Werfer und Kriecher bekommen keine Rolle; drinnen mehr Lauerer', () => {
  const einst = ausOptionen({ gegner: KI }), rnd = mulberry(1), zahl = [0, 0, 0, 0, 0];
  for (let i = 0; i < 20000; i++) zahl[rolleWaehlen(einst, TYP, rnd)]++;
  for (const [r, p] of [[ROLLE.schleicher, 0.1], [ROLLE.kreischer, 0.05], [ROLLE.brecher, 0.06], [ROLLE.lauerer, 0.06]]) assert.ok(Math.abs(zahl[r] / 20000 - p) < 0.012, r + ': ' + zahl[r] / 20000);
  let drin = 0; for (let i = 0; i < 20000; i++) if (rolleWaehlen(einst, TYP, rnd, { drinnen: true }) === ROLLE.lauerer) drin++; assert.ok(drin / 20000 > 0.14);
  for (let i = 0; i < 500; i++) { assert.equal(rolleWaehlen({ ...einst, ki: { ...einst.ki, rollen: false } }, TYP, rnd), 0); assert.equal(rolleWaehlen(einst, ZOMBIE_TYPEN.indexOf('zc_kriecher'), rnd), 0); assert.equal(rolleWaehlen({ ...einst, zombieWerfer: { [TYP]: {} } }, TYP, rnd), 0); assert.notEqual(rolleWaehlen(einst, TYP, rnd, { horde: true }), ROLLE.lauerer); }
  const alle = { ...einst, ki: { ...einst.ki, schleicher: 100, kreischer: 100, brecher: 100, lauerer: 100 } }; let normal = 0; for (let i = 0; i < 4000; i++) if (!rolleWaehlen(alle, TYP, rnd)) normal++; assert.ok(normal > 250, 'auch bei vollen Reglern bleiben ein paar gewöhnlich');
});

test('Lauerer: liegt still, sieht und hört nichts; nahe heran: steht auf und jagt; Trefferzone flach; Merkmal im Netz', () => {
  const o = offenerPlatz(20), s = sys(KI), z = mit(s, ROLLE.lauerer, o.x, o.z + 12), sp = spieler({ x: o.x, z: o.z, anim: 'rennen' });
  assert.equal(zombieRolle(zombieMerkmal(z)), ROLLE.lauerer);
  lauf(s, sp, 4); assert.equal(z.anim, ZA.liegen); assert.equal(z.ziel, null); assert.ok(entf(z, { x: o.x, z: o.z + 12 }) < 0.01);
  sp.get('s0').z = o.z + 7.5; lauf(s, sp, 1); assert.equal(z.anim, ZA.liegen, '4,5 m: noch außerhalb');
  sp.get('s0').z = o.z + 8.5; lauf(s, sp, 0.1); assert.equal(z.anim, ZA.aufstehen); assert.equal(z.ziel, 's0');
  let schaden = 0; lauf(s, sp, 1, () => schaden++); assert.equal(schaden, 0, 'erst aufstehen');
  lauf(s, sp, 3, () => schaden++); assert.ok(schaden > 0);
  const z2 = mit(s, ROLLE.lauerer, o.x + 10, o.z); s.treffer(z2, 10, o.x, o.z, 's0'); assert.equal(z2.anim, ZA.aufstehen); assert.equal(z2.ziel, 's0');
});

test('Kreischer: schreit sichtbar, ruft Untätige und Lauerer herbei, hält Abstand; ein Treffer beim Schrei verhindert den Ruf', () => {
  const o = offenerPlatz(20), s = sys(KI), sp = spieler({ x: o.x, z: o.z }), k = mit(s, ROLLE.kreischer, o.x, o.z + 12);
  k.ziel = 's0'; k.reakT = 0;
  const fern = jaeger(s, o.x + 30, o.z + 12, null, TYP); fern.blick = Math.PI / 2; fern.steht = true; fern.wechsel = 99; fern.rolle = 0;
  const weit = jaeger(s, o.x + 70, o.z + 12, null, TYP); weit.rolle = 0;
  const lauer = mit(s, ROLLE.lauerer, o.x - 14, o.z + 12);
  lauf(s, sp, 0.5); assert.equal(k.anim, ZA.schrei); assert.equal(fern.punkt, null); assert.equal(lauer.anim, ZA.liegen);
  lauf(s, sp, 1.2);
  assert.ok(fern.punkt || fern.ziel, 'gerufen'); assert.ok(lauer.anim !== ZA.liegen, 'Lauerer geweckt'); assert.equal(weit.punkt, null, 'zu weit weg');
  lauf(s, sp, 5); assert.ok(entf(k, o) > 6, 'hält Abstand ' + entf(k, o).toFixed(1)); assert.ok(entf(fern, o) < 22, 'der Gerufene kommt');
  const s2 = sys(KI), k2 = mit(s2, ROLLE.kreischer, o.x, o.z + 12), f2 = s2.spawn(o.x + 30, o.z + 12, TYP, 0, {}, 0); k2.ziel = 's0'; k2.reakT = 0; f2.blick = Math.PI / 2; f2.steht = true; f2.wechsel = 99;
  lauf(s2, sp, 0.5); s2.treffer(k2, 10, o.x, o.z, 's0'); lauf(s2, sp, 2.5); assert.equal(f2.punkt, null, 'abgebrochener Schrei ruft niemanden');
});

test('Schleicher: kommt geduckt und leise in den Rücken eines wegschauenden Spielers; angesehen stürmt er', () => {
  const o = offenerPlatz(20), s = sys(KI), z = mit(s, ROLLE.schleicher, o.x, o.z + 13), sp = spieler({ x: o.x, z: o.z, blick: 0 });   // Spieler blickt zum Schleicher
  z.ziel = 's0'; z.reakT = 0; lauf(s, sp, 0.5); assert.ok(!z.geduckt, 'angesehen: stürmt');
  const s2 = sys(KI), z2 = mit(s2, ROLLE.schleicher, o.x + 1, o.z + 13); z2.ziel = 's0'; z2.reakT = 0;
  const q = spieler({ x: o.x, z: o.z, blick: Math.PI * 0.5 });   // blickt nach +x
  let geduckt = 0, angriffAus = null;
  lauf(s2, q, 8, () => { angriffAus ??= Math.atan2(z2.x - o.x, z2.z - o.z); }, () => { if (z2.geduckt) { geduckt++; assert.equal(z2.anim <= ZA.gehen, true); } });
  assert.ok(geduckt > 20, 'schleicht ' + geduckt);
  assert.ok(angriffAus !== null, 'greift an');
  const ab = Math.abs(Math.atan2(Math.sin(angriffAus - Math.PI / 2), Math.cos(angriffAus - Math.PI / 2)));
  assert.ok(ab > 1.6, 'Angriff von hinten/seitlich, Winkel zur Blickrichtung ' + (ab * 180 / Math.PI).toFixed(0) + '°');
});

test('Brecher: mehr Leben und Schaden, leichte Treffer lassen ihn nicht taumeln, Haustür in wenigen Sekunden aufgerammt', () => {
  const o = offenerPlatz(20), s = sys(KI), z = mit(s, ROLLE.brecher, o.x, o.z + 5), n = mit(s, 0, o.x + 6, o.z);
  assert.ok(z.lpMax >= 2 * n.lpMax); s.treffer(z, 34, o.x, o.z, 's0'); assert.ok(!(z.taumelT > 0) && !z.liegt); s.treffer(n, 34, o.x, o.z, 's0'); assert.ok(n.taumelT > 0);
  let schaden = 0; lauf(s, spieler({ x: o.x, z: o.z }), 4, (id, m) => { schaden = Math.max(schaden, m); }); assert.ok(schaden >= s.einst.zombieSchaden * BRECHER.schaden - 0.01);
  // Tür
  const dauer = rolle => {
    const t = [...welt.innen.tueren.values()].find(d => d.haus && !welt.kollision.blockiert(d.x + d.nx * 1.5, d.z + d.nz * 1.5, 0.4));
    const s3 = sys(KI), raum = { welt, zombies: s3, lauf: new Map(), clients: [], clientSenden() {} }; s3.tueren = new TuerSystem(raum);
    welt.innen.setzeTuer(t.id, 0); t.hp = 100;
    const b = mit(s3, rolle, t.x + t.nx * 1.5, t.z + t.nz * 1.5), sp = spieler({ x: t.x - t.nx * 1.5, z: t.z - t.nz * 1.5 }); b.ziel = 's0'; b.reakT = 0;
    let sek = null; for (let i = 0; i < 900 && sek === null; i++) { s3.schritt(0.05, sp, () => {}); if (t.kaputt) sek = i * 0.05; }
    welt.innen.setzeTuer(t.id, 0); t.hp = 100; t.kaputt = false; t.offen = false; return sek;
  };
  const brecher = dauer(ROLLE.brecher), normal = dauer(0);
  assert.ok(brecher !== null && brecher < 8, 'Brecher braucht ' + brecher); assert.ok(normal === null || normal > brecher * 3, `normal ${normal}, Brecher ${brecher}`);
});

test('Rollen abschalten: liegende Lauerer stehen auf, Rollen entfallen', () => {
  const o = offenerPlatz(20), s = sys(KI), a = mit(s, ROLLE.lauerer, o.x, o.z + 12), b = mit(s, ROLLE.brecher, o.x + 5, o.z);
  s.einst.ki.rollen = false; s.kiBereinigen(); assert.ok(!a.liegt); assert.equal(a.rolle, 0); assert.equal(b.rolle, 0);
});
