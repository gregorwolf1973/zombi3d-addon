// 12.12. Ausbildung 3d: Schießlehrer – Klappscheiben über die echte Flugbahn, Übungen, Fragen (gemeinsam/schiesslehrer.mjs)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { durchScheibe, scheibeGetroffen, scheibenAufstellung, slAufstellung, lektionNeu, uebungStarten, uebungSchuss, uebungSchritt, antworten, LEKTIONEN, UEBUNGEN, SCHEIBE } from '../gemeinsam/schiesslehrer.mjs';
import { kugelFall } from '../gemeinsam/ballistik.mjs';

// Bahn nach −z (ux 0, uz −1): Scheibe auf 300 m, Schütze liegend im Ursprung
const sch = (ab) => ({ x: 0, z: -ab, w: 0, y: SCHEIBE.mitte });
const schuss = (ab, hoch = 0, quer = 0) => { const o = [0, SCHEIBE.mitte, 0], d = [quer / ab, hoch / ab, -1], l = Math.hypot(...d); return { o, d: d.map(c => c / l), auge: o }; };

test('Klappscheibe: gerade drauf trifft, das G22 auf 300 m fällt drunter, mit Haltemarke trifft es', () => {
  assert.ok(scheibeGetroffen(durchScheibe(sch(100), schuss(100), 'pistole', null)));
  const tief = durchScheibe(sch(300), schuss(300), 'scharf', [0, 0]);
  assert.ok(tief.dy < -SCHEIBE.h / 2 && !scheibeGetroffen(tief), 'ohne Vorhalt zu tief: ' + tief.dy.toFixed(2));
  const halte = kugelFall('scharf', 300);   // so viel höher halten (Haltemarke 300 m)
  assert.ok(scheibeGetroffen(durchScheibe(sch(300), schuss(300, halte), 'scharf', [0, 0])));
  // Wind 10 m/s von links nach rechts: auf 400 m mehr als eine halbe Scheibenbreite nach rechts
  const w = durchScheibe(sch(400), schuss(400, kugelFall('scharf', 400)), 'scharf', [10, 0]);
  assert.ok(w.dx > SCHEIBE.b / 2, 'Abdrift ' + w.dx.toFixed(2));
});

test('Aufstellung: sechs Scheiben die Bahn hinauf (50–400 m), Station mit Tafel, Sandsäcken und Busch', () => {
  const s = scheibenAufstellung({ x: 0, z: 0 }, 0, -1);
  assert.equal(s.length, 6, 'eine Bahn mit sechs Scheiben');
  assert.deepEqual(s.map(q => Math.round(-q.z)), [50, 100, 150, 200, 300, 400]);
  const p = slAufstellung({ x: 0, z: 0 }, 0, -1, () => true);
  assert.ok(p.tafel && p.sand && p.liegen && p.busch && p.nah && p.lehrer);
  assert.ok(Math.hypot(p.nah.x - p.liegen.x, p.nah.z - p.liegen.z) > 20, 'Nahscheibe 25 m vor der Stellung');
});

test('Übung Anschlag: nur liegend mit dem MG zählt, 5 Treffer bestehen', () => {
  const u = uebungStarten(lektionNeu('anschlag'), 0);
  uebungSchuss(u, { w: 'mg3', liegt: false, scheibe: 100 }); assert.equal(u.schuss, 0); assert.equal(u.hinweis, 'liegen');
  uebungSchuss(u, { w: 'gewehr', liegt: true, scheibe: 100 }); assert.equal(u.hinweis, 'waffe');
  for (let i = 0; i < 4; i++) uebungSchuss(u, { w: 'mg3', liegt: true, scheibe: 100 });
  uebungSchuss(u, { w: 'mg3', liegt: true, scheibe: 200 }); assert.equal(u.treffer, 4, 'falsche Scheibe zählt nicht');
  uebungSchuss(u, { w: 'mg3', liegt: true, scheibe: 100 }); assert.equal(u.phase, 'fragen'); assert.ok(u.bestanden);
  const v = uebungStarten(lektionNeu('anschlag'), 0);
  for (let i = 0; i < 10; i++) uebungSchuss(v, { w: 'mg3', liegt: true, scheibe: null });
  assert.equal(v.phase, 'nochmal');
});

test('Übungen Tarnen (Stellungswechsel), Bewegen (Sprünge) und Deckung', () => {
  const t = uebungStarten(lektionNeu('tarnen'), 0), l = { x: 0, z: 0, anim: 'liegen' };
  uebungSchuss(t, { w: 'gewehr', ort: l, zeit: 10 });
  l.x = 3; uebungSchritt(t, l, null, 15, 1); assert.equal(t.phase, 'uebung');
  l.x = 6; uebungSchritt(t, l, null, 18, 1); assert.equal(t.phase, 'fragen');

  const b = uebungStarten(lektionNeu('bewegen'), 0), p = { x: 0, z: 0, anim: 'liegen' };
  let zeit = 0; const schritt = (anim, x, dt = 1) => { p.anim = anim; p.x = x; zeit += dt; uebungSchritt(b, p, null, zeit, dt); };
  for (let i = 0; i < 3; i++) { schritt('liegen', i * 10); schritt('rennen', i * 10 + 4, 3); schritt('liegen', i * 10 + 8); }
  assert.equal(b.phase, 'fragen');
  const c = uebungStarten(lektionNeu('bewegen'), 0); zeit = 0; p.x = 0;
  const s2 = (anim, x, dt) => { p.anim = anim; p.x = x; zeit += dt; uebungSchritt(c, p, null, zeit, dt); };
  s2('liegen', 0, 1); s2('rennen', 3, 2); s2('rennen', 6, 2); s2('rennen', 9, 2); s2('rennen', 10, 2); s2('liegen', 11, 1);
  assert.equal(c.spruenge, 0, 'mehr als 5 s aufrecht zählt nicht');

  const platz = slAufstellung({ x: 0, z: 0 }, 0, -1, () => true), d = uebungStarten(lektionNeu('deckung'), 0);
  uebungSchritt(d, { ...platz.liegen, anim: 'liegen' }, platz, 1, 1); assert.equal(d.phase, 'uebung', 'erst zuschauen');
  uebungSchritt(d, { ...platz.liegen, anim: 'liegen' }, platz, 5, 4); assert.equal(d.phase, 'fragen');
});

test('Texte: jede Lektion hat Erklärung, Übungstexte und drei Fragen mit gültiger Lösung', () => {
  const D = JSON.parse(fs.readFileSync(new URL('../client/schiesslehrer/lektionen.json', import.meta.url)));
  assert.deepEqual(D.lektionen.map(l => l.id), LEKTIONEN);
  for (const L of D.lektionen) {
    assert.ok(L.erklaerung.length >= 5, L.id);
    assert.equal(!!L.uebung, !!UEBUNGEN[L.id], L.id + ': Übung');
    assert.equal(L.fragen.length, 3);
    for (const f of L.fragen) assert.ok(f.richtig >= 0 && f.richtig < f.antworten.length && f.antworten_en?.length === f.antworten.length);
  }
  const u = lektionNeu('haeuserkampf'); uebungStarten(u, 0); assert.equal(u.phase, 'fragen');
  const F = D.lektionen.at(-1).fragen; antworten(u, F[0].richtig, F); antworten(u, (F[1].richtig + 1) % 3, F); antworten(u, F[2].richtig, F);
  assert.equal(u.phase, 'ende'); assert.equal(u.richtig, 2); assert.equal(u.fragenOk, true);
});

test('Server: Schuss auf die 100-m-Scheibe klappt sie um und zählt in der Übung Anschlag', async () => {
  const { SchiesslehrerSystem } = await import('../server/schiesslehrer.mjs');
  const gesendet = [], an = {}, l = { x: 0, z: 0, anim: 'liegen' };
  const raum = { onMessage: (art, f) => { an[art] = f; }, lauf: new Map([['a', l]]), state: { spieler: new Map([['a', { name: 'Test' }]]) }, clientSenden: (sid, art, d) => gesendet.push([art, d]), broadcast: (art, d) => gesendet.push([art, d]),
    welt: { gelaende: { terrainAn: () => 0 }, standScheiben: scheibenAufstellung({ x: 0, z: 0 }, 0, -1), standSl: slAufstellung({ x: 0, z: 0 }, 0, -1, () => true) } };
  const S = new SchiesslehrerSystem(raum, null);
  l.x = raum.welt.standSl.tafel.x; l.z = raum.welt.standSl.tafel.z; an.slStart({ sessionId: 'a' }, 'anschlag'); an.slUebung({ sessionId: 'a' });
  l.x = 0; l.z = 0;
  const sch = raum.welt.standScheiben.find(q => q.ab === 100), o = [0, SCHEIBE.mitte, 0], d = [sch.x / 100, 0, -1], n = Math.hypot(...d), flug = { sa: { o, d: d.map(c => c / n), auge: o }, art: 'mg3', wind: [0, 0] };
  const m = S.schuss('a', o, { art: 'nichts', punkt: [0, 0, -500] }, flug);
  assert.match(m.text, /Scheibe 100 m · Treffer/); assert.equal(S.u.get('a').treffer, 1);
  assert.ok(gesendet.some(([art, ids]) => art === 'scheiben' && ids.includes(sch.id)));
  const blockiert = S.schuss('a', o, { art: 'boden', punkt: [0, 0, -50] }, flug);   // Boden davor (die Scheibe liegt ohnehin noch)
  assert.equal(S.u.get('a').schuss, 2); assert.equal(S.u.get('a').treffer, 1); assert.ok(!blockiert || !blockiert.ok);
});

test('Prüfung: Pirsch – im Blick und zu nah wird man gesehen, still liegend kommt man auf 30 m heran; Schützenschnur-Stufen', async () => {
  const { pruefungNeu, pirschSchritt, pruefSchuss, pruefStufe, postenBlick, PRUEF } = await import('../gemeinsam/schiesslehrer.mjs');
  const posten = { x: 0, z: 0, grund: 0 };   // schaut nach +z
  const u = pruefungNeu();
  pirschSchritt(u, { x: 0, z: 35 }, posten, 29, true, 0.01);   // liegend still im Gras: 29 m Sicht, er schaut genau her
  assert.equal(u.phase, 'pirsch'); assert.equal(u.schaut, true, 'Auge warnt');
  const v = pruefungNeu(); pirschSchritt(v, { x: 0, z: 80 }, posten, 82, true, 0.01); assert.equal(v.phase, 'gesehen', 'stehend auf 80 m');
  const w = pruefungNeu(); pirschSchritt(w, { x: 0, z: 80 }, posten, 82, false, 0.01); assert.equal(w.phase, 'pirsch', 'Sicht verdeckt');
  // er schwenkt: eine Viertelrunde später schaut er 60° zur Seite – dann sieht er auch Stehende in der Mitte nicht
  assert.ok(Math.abs(postenBlick(posten, PRUEF.periode / 4) - Math.PI / 3) < 1e-9);
  const x = pruefungNeu(); x.t = PRUEF.periode / 4 - 0.01; pirschSchritt(x, { x: 0, z: 60 }, posten, 82, true, 0.01); assert.equal(x.phase, 'pirsch');
  pirschSchritt(u, { x: 0, z: 29.5 }, posten, 29, true, 0.01); assert.equal(u.phase, 'schiessen');
  for (let i = 0; i < 10; i++) pruefSchuss(u, { w: 'gewehr', scheibe: i < 4 ? 300 : i < 9 ? 100 : null });
  assert.equal(u.phase, 'ende'); assert.equal(u.treffer, 9); assert.equal(u.stufe, 3);
  assert.equal(pruefStufe(10, 3), 4); assert.equal(pruefStufe(10, 2), 3); assert.equal(pruefStufe(4, 0), 0); assert.equal(pruefStufe(5, 0), 1);
});

test('Eine Bahn (13.12.): alle Schützen auf Bahn 1', async () => {
  const { bahnWaehlen, BAHNEN } = await import('../gemeinsam/schiesslehrer.mjs');
  assert.equal(BAHNEN.length, 1); assert.equal(bahnWaehlen([]), 1); assert.equal(bahnWaehlen([1, 1]), 1);
  const alle = scheibenAufstellung({ x: 0, z: 0 }, 0, -1);
  assert.equal(alle.length, 6); assert.ok(alle.every(s => s.bahn === 1 && s.schild));
});

test('Scheiben als Fächer (14.12.): 50 m ganz rechts, je weiter weg desto weiter links; vom Liegeplatz überdeckt sich nichts (Scheibe, Kugelfang, Schild), alle zugleich im Bild', async () => {
  const { VERSATZ, AUFBAU_BREIT, BAHNEN, bahnQ, SCHILD } = await import('../gemeinsam/schiesslehrer.mjs');
  const { HUEGEL } = await import('../gemeinsam/standbuehne.mjs');
  const alle = scheibenAufstellung({ x: 0, z: 0 }, 0, 1);   // ux 0, uz 1: e = z, q = x (links +)
  assert.equal(Object.keys(VERSATZ).length, 6);
  for (const b of BAHNEN) {
    const auge = { e: HUEGEL.e, q: bahnQ(b.nr) }, eigene = alle.filter(s => s.bahn === b.nr).sort((a, c) => a.ab - c.ab);
    const winkel = (q, d) => Math.atan2(q - auge.q, d);   // + = links
    for (let i = 1; i < eigene.length; i++) assert.ok(winkel(eigene[i].x, eigene[i].z - auge.e) > winkel(eigene[i - 1].x, eigene[i - 1].z - auge.e) + 0.01, `${eigene[i].ab} m steht weiter links als ${eigene[i - 1].ab} m`);
    const spannen = eigene.flatMap(s => { const d = s.z - auge.e, sq = s.x - SCHILD.x;
      return [{ ab: s.ab, was: 'Scheibe', von: winkel(s.x - AUFBAU_BREIT / 2, d), bis: winkel(s.x + AUFBAU_BREIT / 2, d) }, { ab: s.ab, was: 'Schild', von: winkel(sq - SCHILD.b / 2, d), bis: winkel(sq + SCHILD.b / 2, d) }]; });
    for (const a of spannen) for (const f of spannen) if (a !== f && (a.ab !== f.ab)) assert.ok(a.bis + 0.002 <= f.von || f.bis + 0.002 <= a.von, `${a.ab} m ${a.was} überdeckt ${f.ab} m ${f.was}`);
    const breite = Math.max(...spannen.map(s => s.bis)) - Math.min(...spannen.map(s => s.von));
    assert.ok(breite < 30 * Math.PI / 180, `Fächer ${(breite * 180 / Math.PI).toFixed(1)}° passt liegend ins Bild`);
    for (const s of eigene) assert.ok(s.x + AUFBAU_BREIT / 2 < -2.5, `${s.ab} m: weg von den Zielpanzern (q ≥ 0)`);
    for (const s of eigene) assert.ok(s.x - SCHILD.x - SCHILD.b / 2 > -40, `${s.ab} m: Schild auf der freien Fläche`);
  }
});
