// 0.99.152 Paket F (Gregor 11.12.): zerstörbare Hallen – nur Panzerkanone und Artillerie; Wandloch (begehbar, höher in Großhallen), Dachloch (wächst), Rauch/Feuer-Einträge,
// Besatzung auf der Galerie wird getroffen, Läden/Safehouse/normale Häuser bleiben, Stand für Nachzügler und dauerhafter Stand (daten/laden), Zurückstellen.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { welt } from './hilfe.mjs';
import { ZerstoerSystem } from '../server/zerstoerung.mjs';
import { HALLE } from '../server/hallenschaden.mjs';
import { lochPlanen, hallePlan, HALLE_LOCH_HOEHE, LOCH_HOEHE, lochOeffnungen } from '../gemeinsam/wandloch.mjs';
import { imHof } from '../gemeinsam/grosshalle.mjs';

const innen = welt.innen, kol = welt.kollision;
function raumAttrappe() {
  const gesendet = [], treffer = [];
  const r = { welt, einst: { fahr: { zerst: { baeume: true, loecher: true, lochBreite: 2.5 } } }, broadcast: (t, m) => gesendet.push([t, m]), clientSenden() {},
    zombies: { liste: new Map(), treffer: (z, n) => { treffer.push(['z', z.id, n]); return false; } }, lauf: new Map(), spielerGetroffen: (id, n) => treffer.push(['s', id, n]), behaelter: null, tueren: null };
  return { r, gesendet, treffer };
}
const gross = innen.haeuser.find(h => h.plan.gross === 'werkstatt'), laden = innen.haeuser.find(h => h.plan.halle === 'gewerbe' && h.plan.thema), safe = innen.haeuser.find(h => h.plan.lager);
const wohn = innen.haeuser.find(h => !h.plan.halle && !h.plan.lager && h.haustuer && h.plan.waende.some(w => w.aus && Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) > 6));
// Mitte einer langen Außenwand ohne Öffnung: Punkt knapp davor (außen), Richtung nach innen
function wandMitte(h) {
  for (const w of h.plan.waende) {
    if (!w.aus) continue; const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); if (L < 14 || (w.oe ?? []).some(o => o[0] < L / 2 + 3 && o[1] > L / 2 - 3)) continue;
    const ux = (w.b[0] - w.a[0]) / L, uz = (w.b[1] - w.a[1]) / L, mx = (w.a[0] + w.b[0]) / 2, mz = (w.a[1] + w.b[1]) / 2;
    for (const s of [1, -1]) { const nx = -uz * s, nz = ux * s; if (innen.hausAn(mx + nx * 0.6, mz + nz * 0.6) < 0 && !kol.hausBlock(mx + nx * 0.6, mz + nz * 0.6, h.plan.nr)) return { x: mx + nx * 0.05, z: mz + nz * 0.05, d: [-nx, 0, -nz], nx, nz }; }
  }
  return null;
}
let Z = null;
after(() => Z?.zurueck());

test('Hallen: Wandlöcher nur auf Wunsch (Kanone/Artillerie), nie in Läden oder im Safehouse', () => {
  assert.ok(gross && laden && safe && wohn, 'Werkstatthalle, Laden, Safehouse und Wohnhaus gefunden');
  assert.ok(hallePlan(gross.plan) && !hallePlan(laden.plan) && !hallePlan(safe.plan));
  const p = wandMitte(gross); assert.ok(p, 'freie Wand der Halle');
  assert.equal(lochPlanen(innen, p.x, p.z, 3), null, 'ohne opt.halle kein Loch (Granaten, Raketen, Bordkanone)');
  assert.ok(lochPlanen(innen, p.x, p.z, 3, { halle: true })?.u1 > 0, 'mit opt.halle ein Loch');
  const q = wandMitte(safe); if (q) assert.equal(lochPlanen(innen, q.x, q.z, 3, { halle: true }), null, 'Safehouse bleibt heil');
});

test('Kanone: Wandtreffer reißt ein begehbares, hohes Loch; hoch oben bzw. aufs Dach ein Dachloch, das mit Folgetreffern wächst', () => {
  const { r, gesendet } = raumAttrappe(); Z = new ZerstoerSystem(r); r.zerst = Z;
  const p = wandMitte(gross), y = gross.plan.yf + 1.5;
  assert.ok(kol.blockiert(p.x + p.d[0] * 0.6, p.z + p.d[2] * 0.6, 0.3), 'vorher ist die Wand zu');
  const e = Z.einschlag({ art: 'haus', punkt: [p.x, y, p.z] }, 'kanone', p.d);
  assert.equal(e.l.length, 1, 'Wandloch gemeldet'); assert.equal(Z.loecher.length, 1); assert.equal(e.d?.length, 1, 'Rauch-Eintrag gemeldet');
  assert.equal(e.d[0][3], 0, 'Wandtreffer: Radius 0'); assert.ok(Math.abs(e.d[0][8]) + Math.abs(e.d[0][9]) > 50, 'Richtung nach draußen');
  const o = lochOeffnungen(gross)[0]; assert.ok(Math.abs(o.h - HALLE_LOCH_HOEHE) < 0.01, `Großhalle: Loch ${o.h} m hoch`); assert.ok(o.u1 - o.u0 >= HALLE.wandK - 0.05, 'so breit wie eingestellt');
  assert.ok(!kol.blockiert(o.x, o.z, 0.3), 'Loch begehbar'); assert.ok(gesendet.some(([t, m]) => t === 'wz' && m.d), 'an alle gesendet');
  // hoch oben in der Wand: Dachloch am Rand
  const q = { ...p, x: p.x + (wandMitte(gross).x - p.x) }, e2 = Z.einschlag({ art: 'haus', punkt: [q.x, gross.plan.yf + 8, q.z] }, 'kanone', p.d);
  assert.equal(e2.l.length, 0); assert.equal(e2.d[0][3], Math.round(HALLE.dach.kanone * 10), 'Dachloch mit dem Kanonen-Radius');
  assert.ok(innen.hausAn(e2.d[0][1] / 100, e2.d[0][2] / 100) === gross.k, 'Dachloch liegt in der Halle');
  const e3 = Z.einschlag({ art: 'haus', punkt: [q.x, gross.plan.yf + 8, q.z] }, 'kanone', p.d);
  assert.ok(e3.d[0][3] > e2.d[0][3], 'zweiter Treffer daneben: Loch wächst'); assert.equal(Z.hallen.liste.filter(q2 => q2.r > 0).length, 1, 'kein zweites Loch');
  // normales Wohnhaus: wie bisher (kein Hallen-Eintrag)
  const w = wandMitte(wohn); if (w) { const n = Z.hallen.liste.length; Z.einschlag({ art: 'haus', punkt: [w.x, wohn.plan.yf + 1, w.z] }, 'kanone', w.d); assert.equal(Z.hallen.liste.length, n, 'Wohnhaus: kein Hallenschaden'); }
  Z.zurueck(); assert.equal(Z.hallen.liste.length, 0, 'zurückgestellt'); assert.equal(lochOeffnungen(gross).length, 0, 'Loch geschlossen');
});

test('Artillerie: Dachloch in der Halle (schwer = größer, brennt), an der Wand auch Wandloch, Galerie-Besatzung wird getroffen; Stand und Dauer-Stand', () => {
  const { r, gesendet, treffer } = raumAttrappe(); Z = new ZerstoerSystem(r); r.zerst = Z;
  const hof = gross.plan.galerie.hof, mx = hof.reduce((a, q) => a + q[0], 0) / 4, mz = hof.reduce((a, q) => a + q[1], 0) / 4;
  // Einschlag am Rand des Lichthofs, ein Soldat 2,5 m daneben oben auf der Galerie, einer unten (unten wirkt schon einschlag.mjs sprengen)
  const em = [(hof[0][0] + hof[1][0]) / 2, (hof[0][1] + hof[1][1]) / 2], el = Math.hypot(mx - em[0], mz - em[1]), ein = [(mx - em[0]) / el, (mz - em[1]) / el];
  const ix = em[0] + ein[0], iz = em[1] + ein[1], gal = { x: em[0] - ein[0] * 1.5, z: em[1] - ein[1] * 1.5 };
  assert.ok(imHof(gross.plan, ix, iz) && !imHof(gross.plan, gal.x, gal.z) && innen.hausAn(gal.x, gal.z) === gross.k, 'Einschlag im Lichthof, Soldat auf der Galerie');
  r.zombies.liste.set('o1', { id: 'o1', x: gal.x, z: gal.z, ebene: 1, lp: 100 }); r.zombies.liste.set('u1', { id: 'u1', x: gal.x, z: gal.z, ebene: 0, lp: 100 });
  const a = Z.hallen.artillerie(ix, iz, 2);
  assert.ok(a?.d, 'Dachloch'); assert.equal(a.d.r, HALLE.dach.art[1]); assert.equal(a.d.s, 1, 'schwerer Treffer brennt');
  assert.ok(treffer.some(t => t[1] === 'o1') && !treffer.some(t => t[1] === 'u1'), 'Galerie getroffen, unten nicht doppelt');
  const m = gesendet.find(([t, q]) => t === 'wz' && q.d); assert.ok(m && m[1].neu === 1);
  // nahe an der Außenwand (drinnen): auch ein Wandloch
  const p = wandMitte(gross), drin = { x: p.x + p.d[0] * 2, z: p.z + p.d[2] * 2 };
  const b = Z.hallen.artillerie(drin.x, drin.z, 1); assert.ok(b?.w?.loch, 'Wandloch neben dem Einschlag'); assert.equal(Z.loecher.length, 1);
  // außerhalb jeder Halle: nichts
  assert.equal(Z.hallen.artillerie(p.x + p.nx * 30, p.z + p.nz * 30, 2), null);
  // Stand für Nachzügler und dauerhafter Stand
  const st = Z.stand(); assert.equal(st.d.length, Z.hallen.liste.length); assert.equal(st.d[0].length, 10);
  const daten = JSON.parse(JSON.stringify(Z.hallen.daten())); Z.hallen.leeren(); Z.hallen.laden(daten);
  assert.equal(Z.hallen.liste.length, daten.length); assert.equal(Z.hallen.liste[0].hk, gross.k, 'Haus-Index aus der Nummer');
  Z.zurueck();
});

test('Lager- und Werkstatthallen (Gregor 11.12.): Kanone und Artillerie reißen dort ebenso 3,6 m hohe Wandlöcher und Dachlöcher; andere Waffen nicht, Läden/Safehouse nie', () => {
  const lager = innen.haeuser.filter(h => hallePlan(h.plan) && !h.plan.gross && wandMitte(h));
  assert.ok(lager.length >= 2, 'Lagerhallen gefunden: ' + lager.length);
  const { r } = raumAttrappe(); Z = new ZerstoerSystem(r); r.zerst = Z;
  for (const h of lager.slice(0, 2)) {
    const p = wandMitte(h);
    assert.equal(lochPlanen(innen, p.x, p.z, 3), null, 'andere Waffen: kein Loch in der Halle');
    const e = Z.einschlag({ art: 'haus', punkt: [p.x, h.plan.yf + 1.5, p.z] }, 'kanone', p.d);
    assert.equal(e.l.length, 1, h.nr + ': Wandloch'); const o = lochOeffnungen(h)[0];
    assert.ok(Math.abs(o.h - HALLE_LOCH_HOEHE) < 0.01, `${h.nr}: Loch ${o.h} m hoch (nicht ${LOCH_HOEHE})`); assert.ok(!kol.blockiert(o.x, o.z, 0.3), 'begehbar');
    const a = Z.hallen.artillerie(p.x + p.d[0] * 8, p.z + p.d[2] * 8, 2); assert.ok(a?.d?.r > 0, h.nr + ': Dachloch durch Artillerie');
    assert.ok(a.d.y < h.plan.yf + 2.6, 'Dachloch reicht durch die Hallendecke');
  }
  // Brandwand (Halle 1353 steht Wand an Wand mit Haus 1351): dort kein Loch ins Mauerwerk des Nachbarn
  const brand = lager.length && innen.haeuser[innen.nachNr.get(1353)], bw = brand.plan.waende[5], bx = (bw.a[0] + bw.b[0]) / 2, bz = (bw.a[1] + bw.b[1]) / 2, vorher = Z.loecher.length;
  assert.equal(Z.lochReissen(bx, brand.plan.yf + 1.5, bz, 3, { halle: true }), null, 'Brandwand bleibt zu'); assert.equal(Z.loecher.length, vorher);
  // Wohnhaus: Kanone wie bisher mit dem normalen 2,2-m-Loch
  const w = wandMitte(wohn); if (w) { Z.einschlag({ art: 'haus', punkt: [w.x, wohn.plan.yf + 1, w.z] }, 'kanone', w.d); const o = lochOeffnungen(wohn)[0]; if (o) assert.ok(Math.abs(o.h - LOCH_HOEHE) < 0.01, 'Wohnhaus: ' + o.h); }
  const q = wandMitte(laden); if (q) { const n = Z.loecher.length; Z.einschlag({ art: 'haus', punkt: [q.x, laden.plan.yf + 1.5, q.z] }, 'kanone', q.d); assert.equal(Z.loecher.length, n, 'Laden bleibt heil'); assert.equal(Z.hallen.artillerie(q.x + q.d[0] * 4, q.z + q.d[2] * 4, 2), null, 'Laden: kein Dachloch'); }
  Z.zurueck();
});
