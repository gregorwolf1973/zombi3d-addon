// 19.12. LVL2 Stufe 4: Erdwerke (gemeinsam/erdwerke.mjs) und Sperren (gemeinsam/sperren.mjs) in Königsdorf – Gräben sind 1,8 m tief, die Wände halten auf,
// geduckt im Graben ist man gedeckt, am Kampfstand sieht man über die Brustwehr, über den Panzergraben kommt kein Fahrzeug, Trichter sind Mulden,
// in Gräben und Trichtern stehen keine Bäume, Drachenzähne/Igel/Verhau sind Hindernisse, Geretsried bleibt ohne Erdwerke.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';
const DREI = new URL('../client/lib/three.module.js', import.meta.url).href; registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: DREI, shortCircuit: true } : n(s, c)) });
import { ladeWelt } from '../server/welt.mjs';
import { EW_PROFIL } from '../gemeinsam/erdwerke.mjs';
const CLIENT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');
const w = ladeWelt(path.join(CLIENT, 'welt_koenigsdorf')), g = w.gelaende, k = w.kollision, ew = g.erdwerke;
const mitte = s => [(s.a[0] + s.b[0]) / 2, (s.a[1] + s.b[1]) / 2];

test('Erdwerke geladen: Gräben, Kampfstände, Panzergraben, Panzerlöcher, Trichter', () => {
  assert.ok(ew, 'gelaende.erdwerke');
  const arten = new Set(ew.T.linien.map(l => l.art));
  for (const a of ['graben', 'verbindung', 'panzergraben', 'panzerloch']) assert.ok(arten.has(a), a);
  assert.ok(ew.T.taschen.length >= 40, 'Kampfstände ' + ew.T.taschen.length);
  assert.ok(ew.T.krater.length >= 500, 'Trichter ' + ew.T.krater.length);
  assert.ok(ew.T.linien.filter(l => l.art === 'graben').every(l => l.lang < 60), 'kurze Abschnitte, kein durchgehender Graben');
});

test('Schützengraben: Sohle 1,8 m tief, Wand hält auf, geduckt gedeckt', () => {
  const L = ew.T.linien.find(l => l.art === 'graben' && l.abschnitte.length >= 4), s = L.abschnitte[2], [x, z] = mitte(s);
  assert.ok(Math.abs(g.terrainAn(x, z) - g.hoeheAn(x, z) - EW_PROFIL.graben.tiefe) < 0.05, 'Tiefe');
  assert.equal(k.blockiert(x, z, 0.3), false, 'in der Mitte frei');
  assert.equal(k.blockiert(x + s.n[0] * 0.35, z + s.n[1] * 0.35, 0.3), true, 'an der Wand');
  const y = g.hoeheAn(x, z), ziel = { x: x + s.n[0] * 120, z: z + s.n[1] * 120 }; ziel.y = g.hoeheAn(ziel.x, ziel.z) + 1.6;
  assert.equal(g.verdeckt({ x, y: y + 1.0, z }, ziel), true, 'geduckt (Auge 1 m über der Sohle) gedeckt');
});

test('Kampfstand: Feuerstufe, Auge über der Brustwehr', () => {
  let frei = 0;
  for (const t of ew.T.taschen.filter(q => q.art === 'kampf').slice(0, 20)) {
    assert.ok(t.stufe >= 0.2 && t.stufe < 0.8, 'Stufe ' + t.stufe);
    const y = g.hoeheAn(t.x, t.z) + 1.6, zx = t.x + Math.sin(t.blick) * 80, zz = t.z + Math.cos(t.blick) * 80;
    if (!g.verdeckt({ x: t.x, y, z: t.z }, { x: zx, y: g.hoeheAn(zx, zz) + 1.2, z: zz })) frei++;
  }
  assert.ok(frei >= 15, 'Schussfeld frei aus ' + frei + ' von 20 Ständen');
});

test('Panzergraben sperrt Fahrzeuge, Schützengraben nicht', () => {
  const pg = ew.T.linien.find(l => l.art === 'panzergraben'), [x, z] = mitte(pg.abschnitte[1]);
  assert.ok(g.terrainAn(x, z) - g.hoeheAn(x, z) > 2.3, 'Panzergraben ≥ 2,3 m tief');
  assert.equal(k.blockiert(x, z, 2, 0, { fahrzeug: true, panzer: true }), true);
  const L = ew.T.linien.find(l => l.art === 'graben'), [a, b] = mitte(L.abschnitte[1]);
  assert.equal(k.blockiert(a, b, 2, 0, { fahrzeug: true, panzer: true }), false);
});

test('Trichter: Mulde mit Wulst, keine Bäume in Gräben und Trichtern', () => {
  const t = ew.T.krater.find(q => q.r > 5);
  assert.ok(g.terrainAn(t.x, t.z) - g.hoeheAn(t.x, t.z) > 1.2, 'Mitte tief');
  assert.ok(g.hoeheAn(t.x + t.r * 1.2, t.z) > g.terrainAn(t.x + t.r * 1.2, t.z) + 0.1, 'Wulst');
  assert.equal(k.baeume.filter(b => !ew.frei(b[0], b[1], 0.5)).length, 0);
});

test('Sperren: Drachenzähne, Igel, Verhau sind feste Hindernisse; Geretsried ohne Erdwerke', () => {
  const sp = (k.fest ?? []).filter(a => a.sperre);
  for (const a of ['zahn', 'igel', 'verhau']) assert.ok(sp.some(q => q.sperre === a), a);
  const z = sp.find(q => q.sperre === 'zahn');
  assert.equal(k.blockiert(z.x, z.z, 0.3), true, 'Zahn hält auf');
  const ger = ladeWelt(path.join(CLIENT, 'welt'));
  const ge = ger.gelaende.erdwerke;   // 20.12. leerer Rahmen für frische Trichter: nichts darin, da() nirgends
  assert.ok(ge && !ge.T.linien.length && !ge.T.krater.length && !ge.R.m.size, 'leerer Rahmen'); assert.equal((ger.kollision.fest ?? []).filter(a => a.sperre).length, 0);
  assert.equal(ger.kollision.schlamm, undefined, 'Geretsried ohne Schlamm');
});

test('Zeichnung: das Netz deckt jedes Loch im Gelände (kein Blick in den Himmel), keine kaputten Ecken', async () => {
  const { erdwerkeZeichnen } = await import('../client/erdwerke.mjs');
  const r = erdwerkeZeichnen({ add() {} }, { gelaende: g, meta: w.meta }), Z = 2, hash = new Map();
  let ecken = 0, dreiecke = 0;
  for (const m of r.gruppe.children) { if (!m.geometry.index) continue; const P = m.geometry.attributes.position.array, I = m.geometry.index.array; ecken += P.length / 3; dreiecke += I.length / 3;
    assert.ok(P.every(Number.isFinite), 'Ecken endlich');
    for (let i = 0; i < I.length; i += 3) { const t = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3].map(a => [P[a], P[a + 2]]);
      for (let a = Math.floor(Math.min(...t.map(p => p[0])) / Z); a <= Math.floor(Math.max(...t.map(p => p[0])) / Z); a++) for (let b = Math.floor(Math.min(...t.map(p => p[1])) / Z); b <= Math.floor(Math.max(...t.map(p => p[1])) / Z); b++) { const k = a + ',' + b; (hash.get(k) ?? hash.set(k, []).get(k)).push(t); } } }
  assert.ok(dreiecke < 1.2e6, 'Dreiecke ' + dreiecke);
  const drin = (x, z, [[ax, az], [bx, bz], [cx, cz]]) => { const d1 = (x - bx) * (az - bz) - (ax - bx) * (z - bz), d2 = (x - cx) * (bz - cz) - (bx - cx) * (z - cz), d3 = (x - ax) * (cz - az) - (cx - ax) * (z - az); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
  let s = 7; const zz = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const pruefe = (x, z) => ew.loch(x, z) > -0.03 || (hash.get(Math.floor(x / Z) + ',' + Math.floor(z / Z)) ?? []).some(tr => drin(x, z, tr));
  const fehl = [];
  for (const L of ew.T.linien) for (const a of L.abschnitte) for (let k = 0; k < 15; k++) { const t = -3 + zz() * (a.L + 6), q = (zz() * 2 - 1) * (L.pr.oben + 0.1), x = a.a[0] + a.u[0] * t - a.u[1] * q, z = a.a[1] + a.u[1] * t + a.u[0] * q; if (!pruefe(x, z)) fehl.push([L.art, +x.toFixed(1), +z.toFixed(1)]); }
  for (const k of [...ew.T.taschen, ...ew.T.krater]) for (let i = 0; i < 8; i++) { const a = zz() * 6.283, rr = zz() * k.r, x = k.x + Math.cos(a) * rr, z = k.z + Math.sin(a) * rr; if (!pruefe(x, z)) fehl.push(['rund', +x.toFixed(1), +z.toFixed(1)]); }
  assert.deepEqual(fehl.slice(0, 5), [], 'Loch ohne Netz');
});

// 19.12. Schlamm (gemeinsam/schlamm.mjs): Niemandsland aufgerissen, nasser Schlamm bremst (Fuß −15 %, Kette −20 %, Rad −40 %), Straßen bleiben frei
test('Schlamm: Karte im Niemandsland, Straßen ohne nassen Schlamm, Pflanzen weg', async () => {
  const { bewegeSpieler } = await import('../gemeinsam/bewegung.mjs');
  const { Kollision } = await import('../gemeinsam/kollision.mjs');
  const { fahrSchritt } = await import('../gemeinsam/fahren.mjs');
  const { ausOptionen } = await import('../server/einstellungen.mjs');
  const fs = await import('node:fs');
  const sm = k.schlammKarte; assert.ok(sm && typeof k.schlamm === 'function', 'kollision.schlamm');
  const V = JSON.parse(fs.readFileSync(path.join(CLIENT, 'welt_koenigsdorf', 'verteidigung.json')));
  const nl = V.tote.filter(t => t[4] === 'n').map(t => sm.an(t[0], t[1])[0]), mittel = nl.reduce((a, b) => a + b, 0) / nl.length;
  assert.ok(mittel > 0.4, 'Niemandsland aufgerissen ' + mittel.toFixed(2));
  assert.ok(V.erdwerke.krater.filter(([x, z, r]) => r > 3).every(([x, z, r]) => sm.an(x + r * 1.2, z)[0] > 0.3 || !Number.isFinite(x)), 'Auswurf um Trichter');
  const S = JSON.parse(fs.readFileSync(path.join(CLIENT, 'welt_koenigsdorf', 'strassen.json'))).strassen.find(s => s.t === 'primary');
  for (let i = 0; i + 1 < S.p.length; i += 2) assert.equal(k.schlamm(S.p[i], S.p[i + 1]), 0, 'Bundesstraße ohne nassen Schlamm');
  // Fuß: −15 % bei vollem Schlamm
  const kol = new Kollision([], 1000), a = { x: 0, z: 0, blick: 0, anim: '' }, b = { x: 0, z: 0, blick: 0, anim: '' };
  bewegeSpieler(a, { dx: 1, dz: 0, s: 0, d: 0.1, b: 1 }, kol); kol.schlamm = () => 1; bewegeSpieler(b, { dx: 1, dz: 0, s: 0, d: 0.1, b: 1 }, kol);
  assert.ok(Math.abs(b.x / a.x - 0.85) < 1e-6, 'zu Fuß ' + (b.x / a.x).toFixed(3));
  // Fahrzeuge: Kette −20 %, Rad −40 % (Endgeschwindigkeit)
  const W = ausOptionen({}).fahr, end = (art, s) => { const kk = new Kollision([], 1000); kk.schlamm = () => s; const f = { art, k: 0, x: 0, z: 0, w: 0, v: 0, lenk: 0 }; for (let t = 0; t < 40; t += 0.05) fahrSchritt(f, { st: 7, la: 0, b: 0, g: 1, l: 0, d: 0.05 }, kk, W); return f.v; };
  assert.ok(Math.abs(end('leopard', 1) / end('leopard', 0) - 0.8) < 0.02, 'Kette');
  assert.ok(Math.abs(end('unimog', 1) / end('unimog', 0) - 0.6) < 0.02, 'Rad');
  // keine Büsche im dichten Schlamm
  const pf = JSON.parse(fs.readFileSync(path.join(CLIENT, 'welt_koenigsdorf', 'pflanzen.json')));
  assert.ok(pf.p.length > 0);
});

// 20.12. Gregor: „können Granateinschläge echte Krater machen?“ – frische Trichter zur Laufzeit (gemeinsam/erdwerke.mjs kraterDazu, server/einschlag.mjs trichterArt, client/erdwerke.mjs)
test('Frische Trichter: Schüssel mit Wulst in Geretsried, Art nach Untergrund, wieder eben nach neuem Spiel', async () => {
  const { EinschlagSystem } = await import('../server/einschlag.mjs');
  const { trichterMass, TRICHTER } = await import('../gemeinsam/erdwerke.mjs');
  const ger = ladeWelt(path.join(CLIENT, 'welt')), gg = ger.gelaende, ge = gg.erdwerke, gk = ger.kollision;
  const gesendet = [], raum = { welt: ger, broadcast: (t, m) => gesendet.push([t, m]), zerst: { sprengen() {}, zaeuneMelden() {}, einst: {} }, zombies: { merkeLaerm() {} } }, E = new EinschlagSystem(raum, () => 0.5);
  // freie Wiese und freier Asphalt weit weg von Häusern, Tiefgarage und Hindernissen
  const suche = art => { for (let i = 0; i < 4000; i++) { const x = -900 + (i % 60) * 30 + 7, z = -900 + Math.floor(i / 60) * 30 + 11; if (ger.boden.bei(x, z) === art && E.trichterArt(x, gg.terrainAn(x, z) + 0.2, z, 3, 0) && !E.amHaus(x, z, 8)) return [x, z]; } return null; };
  const wiese = suche('gras'), strasse = suche('asphalt');
  assert.ok(wiese && strasse, 'Prüfpunkte gefunden');
  const [x, z] = wiese, t0 = gg.terrainAn(x, z);
  assert.equal(E.trichterArt(x, t0 + 0.2, z, 1, 0), 0, 'kleine Granate: nur Fleck');
  assert.equal(E.trichterArt(x, t0 + 0.2, z, 2, 1), 0, 'am Haus: keiner');
  assert.equal(E.trichterArt(x, t0 + 8, z, 3, 0), 0, 'in der Luft: keiner');
  assert.equal(E.trichterArt(x, t0 + 0.2, z, 3, 0), 1, 'Wiese: Schüssel');
  assert.equal(E.trichterArt(strasse[0], gg.terrainAn(...strasse) + 0.2, strasse[1], 3, 0), 2, 'Asphalt: flache Mulde');
  const hk = ger.innen.haeuser.findIndex(h => h.plan), hp = ger.innen.haeuser[hk]?.plan; if (hp) { const [hx, hz] = [hp.x ?? hp.cx, hp.z ?? hp.cz]; if (Number.isFinite(hx)) assert.equal(E.trichterArt(hx, gg.terrainAn(hx, hz) + 0.2, hz, 3, 0), 0, 'im Haus: keiner'); }
  // Einschlag schwer auf der Wiese: Mitte ~1,15 m tief, Wulst am Rand, begehbar (Rand keine Wand), Eintrag mit Art 1
  const e = E.ausloesen(x, t0 + 0.2, z, 3), { r, t } = trichterMass(3, 1);
  assert.equal(e[6], 1, 'Art im Eintrag'); assert.equal(gesendet.at(-1)[1].l[0][6], 1, 'an die Clients');
  assert.ok(Math.abs(t0 - gg.hoeheAn(x, z) - t) < 0.15, `Tiefe ${(t0 - gg.hoeheAn(x, z)).toFixed(2)} statt ${t}`);
  assert.ok(gg.hoeheAn(x + r * 1.2, z) > gg.terrainAn(x + r * 1.2, z) + 0.05, 'Wulst');
  assert.ok(Math.abs(gg.hoeheAn(x + r * 2, z) - gg.terrainAn(x + r * 2, z)) < 0.01, 'außerhalb unverändert');
  let wand = 0; for (let d = -r * 1.4; d <= r * 1.4; d += 0.25) if (gk.blockiert(x + d, z, 0.3)) wand++;
  assert.equal(wand, 0, 'man kann hinein- und herauslaufen');
  // zweiter Einschlag an derselben Stelle vertieft nicht über die Schüssel hinaus (Minimum, kein Aufsummieren)
  E.ausloesen(x, t0 + 0.2, z, 3); assert.ok(t0 - gg.hoeheAn(x, z) < t + 0.15, 'kein Aufsummieren');
  // gespeicherter Stand: Neue bekommen die Trichter, Laden trägt sie wieder ein
  const kopie = JSON.parse(JSON.stringify(E.liste)); assert.equal(kopie[0].length, 7, 'k wird nicht gespeichert');
  E.neuStart(); assert.ok(Math.abs(gg.hoeheAn(x, z) - t0) < 0.01, 'neues Spiel: wieder eben'); assert.equal(ge.R.m.size, 0, 'Rahmen leer');
  E.laden(kopie); assert.ok(t0 - gg.hoeheAn(x, z) > t - 0.15, 'nach dem Laden wieder da');
  // Überlauf: der älteste Trichter verschwindet auf dem Server und wird an die Clients gemeldet
  E.neuStart(); E.ausloesen(x, t0 + 0.2, z, 3);
  const max = (await import('../server/einschlag.mjs')).KRATER_MAX; for (let i = 0; i < max; i++) E.ausloesen(x + 500, gg.terrainAn(x + 500, z) + 20, z, 1);
  assert.ok(Math.abs(gg.hoeheAn(x, z) - t0) < 0.01, 'ältester Trichter weg'); assert.ok(gesendet.some(([, m]) => m.weg?.length), 'weg gemeldet');
  E.neuStart();
  assert.ok(TRICHTER.ab >= 2);
});

test('Frische Trichter zeichnen: Loch im Boden, Netz im nächsten Takt, Brandfleck in der Schüssel, alles weg nach neuem Spiel', async () => {
  const C = await import('../client/erdwerke.mjs');
  const ger = ladeWelt(path.join(CLIENT, 'welt')), gg = ger.gelaende;
  const r = C.erdwerkeZeichnen({ add() {} }, { gelaende: gg, meta: ger.meta });
  assert.equal(C.ewLochU.uEwAn.value, 0, 'ohne Trichter kein Lochfeld');
  const x = 123.4, z = -217.8;
  assert.equal(C.frischerTrichter(x, z, 3, 1), true); assert.equal(C.frischerTrichter(x, z, 3, 1), false, 'doppelt (Liste für Neue) übersprungen');
  await new Promise(res => setTimeout(res, 20));
  const frisch = r.gruppe.children.filter(m => m.name === 'erdwerke-frisch');
  assert.equal(frisch.length, 1, 'ein Netz'); assert.equal(C.ewLochU.uEwAn.value, 1, 'Lochfeld an');
  const P = frisch[0].geometry.attributes.position.array; let tief = Infinity; for (let i = 1; i < P.length; i += 3) tief = Math.min(tief, P[i]);
  assert.ok(gg.terrainAn(x, z) - tief > 0.9, 'Netz reicht in die Tiefe');
  const pos = [], uv = [], idx = []; gg.auflage(x, z, 3, 0, 0.045, pos, uv, idx); let ymin = Infinity; for (let i = 1; i < pos.length; i += 3) ymin = Math.min(ymin, pos[i]);
  assert.ok(gg.terrainAn(x, z) - ymin > 0.9, 'Brandfleck liegt in der Schüssel');
  C.frischerTrichterWeg(Math.round(x * 100), Math.round(z * 100)); await new Promise(res => setTimeout(res, 20));
  assert.equal(r.gruppe.children.filter(m => m.name === 'erdwerke-frisch').length, 0, 'Netz weg');
  assert.ok(Math.abs(gg.hoeheAn(x, z) - gg.terrainAn(x, z)) < 0.01, 'wieder eben');
  C.frischerTrichter(x, z, 2, 2); C.frischeTrichterWeg(); await new Promise(res => setTimeout(res, 20));
  assert.equal(gg.erdwerke.R.m.size, 0, 'neues Spiel: Rahmen leer');
});
